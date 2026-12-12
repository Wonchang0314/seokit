// fde-pitch/4 — 공통 프레임 · 5초 기준 · 자동 장 · 15장 상한 · CSV 계산 · 넘침 기록 테스트
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { validatePitch, buildDeck, renderSlides, renderScript, splitVerbatim, checkPitch, skeleton, fitSha, BODY_SLIDE_MAX, TITLE_MAX as TITLE_MAX_FOR_TEST, pitchPacket, loadCtx } from './pitch.mjs';
import { parseCsv, compute } from './pitch-data.mjs';
import { judgeFit, judgeWrap, measureHtml, findChrome } from './pitch-fit.mjs';
import { renderPresenter } from './pitch-presenter.mjs';

const dec = (id, why = '발주 파일이 나간 뒤에는 되돌릴 수 없다.') => ({
  id, kind: 'judgment', status: 'done', question: `${id} 언제 막나`, choice: '발주 직전', why, evidenceIds: ['00002'],
});
const prov = (id) => ({ id, kind: 'policy', status: 'provisional', question: `${id} 쿠폰은 누가 부담하나`, provisional: { reason: 'r', unblockBy: '재경팀 회신', assumeNow: '판매자 부담' } });
const CSV = 'ch,qty,amt\nA,1,"1,000"\nB,2,500\nA,3,700\n';
const mkctx = (decisions = [dec('D0001')], over = {}) => ({
  decisions: { decisions },
  readFile: (f) => (f === 'seed/o.csv' ? Buffer.from(CSV) : null),
  ...over,
});
const flow = { type: 'flow', nodes: [{ label: '주문' }, { label: '검수' }, { label: '발주' }], block: { after: 1, reason: '중복 차단' } };
const num = (o = {}) => ({ type: 'number', items: [{ label: '하루 수작업', text: '6', unit: '시간', source: '00002', ...o }] });
const mk = (over = {}) => ({
  schema: 'fde-pitch/4', frame: 'internal', title: 't', company: '예시', audience: '운영팀장',
  sources: { '00002': '운영팀 인터뷰 — 9채널 주문을 매일 6시간 손으로 합친다' },
  slides: [
    { kind: 'problem', title: '아침마다 6시간을 손으로 합친다', visual: num(), body: { text: '9채널 엑셀을 매일 취합', reason: '그림 읽기', source: '00002' } },
    { kind: 'evidence', title: '주문의 절반이 A 채널에서 온다', visual: { type: 'bar', data: { file: 'seed/o.csv', op: 'sum', column: 'amt', groupBy: 'ch' } } },
    { kind: 'demo', title: '중복 주문은 발주에서 빠진다', steps: [{ route: '#/m1', do: '주문을 올린다', see: '중복이 막힌다' }, { route: '#/m1', do: '발주한다', see: '막힌 건이 빠진다' }] },
    { kind: 'ask', title: '쿠폰 부담 주체를 정해 주세요', asks: [{ what: '쿠폰 부담 주체', who: '재경팀장', deadline: '12/3' }] },
  ],
  ...over,
});
const errs = (p, c = mkctx()) => validatePitch(p, c).join('\n');

test('정상 덱은 통과하고 장 순서는 문제→근거→결정→데모→위험→요청', () => {
  assert.equal(errs(mk()), '');
  const d = buildDeck(mk(), mkctx());
  assert.deepEqual([...new Set(d.body.map((s) => s.kind))], ['problem', 'evidence', 'decision', 'demo', 'risk', 'ask']);
});

test('필수는 문제·요청뿐 — 근거·데모·검증 없이도 같은 틀로 그린다', () => {
  const p = mk();
  p.slides = p.slides.filter((s) => ['problem', 'ask'].includes(s.kind));
  assert.equal(errs(p), '');
  p.slides = p.slides.filter((s) => s.kind !== 'ask');
  assert.match(errs(p), /요청\(ask\) 슬라이드 없음/);
});

test('검증 장은 직접 쓰는 시각 장이고, 품의서·추적표·체크아웃은 요구하지 않는다', () => {
  const p = mk();
  p.slides.splice(3, 0, { kind: 'verify', title: '경계값 12개를 모두 통과했다', visual: num({ label: '통과한 시험', text: '12', unit: '개', source: '추정' }) });
  assert.equal(errs(p), '');
  assert.ok(buildDeck(p, mkctx()).body.some((s) => s.kind === 'verify'));
  assert.doesNotMatch(renderSlides(p, mkctx()), /품의서|analysis\.md|체크아웃/);
});

test('옛 규격 fde-pitch/3 은 다시 쓰라는 안내와 함께 거부', () => {
  assert.match(errs(mk({ schema: 'fde-pitch/3' })), /fde-pitch\/4.*다시 작성/);
});

test('빈 틀은 채우기 전에는 렌더되지 않는다', () => {
  assert.match(errs(skeleton()), /채우지 않은 칸/);
});

test('5초: 본문 40자 초과, 글머리표, 시각 요소 없음, 제목 길이·이름표 제목은 실패', () => {
  const p = mk();
  p.slides[0].body.text = '가'.repeat(41);
  p.slides[0].points = [{ text: 'x', source: '00002' }];
  delete p.slides[1].visual;
  p.slides[2].title = '가'.repeat(33);
  p.slides[3].title = '요청';
  const e = errs(p);
  for (const re of [/본문 41자/, /글머리표/, /visual 없음/, /제목 33자/, /결론 문장/]) assert.match(e, re);
});

test('결정·위험 장은 모델이 쓸 수 없고, 결정은 원문 그대로 1장씩 자동 생성', () => {
  const p = mk();
  p.slides.splice(2, 0, { kind: 'decision', title: '내가 다듬은 결정 문장이다', quotes: [] }, { kind: 'risk', title: '위험이 하나도 없는 상태다' });
  assert.match(errs(p), /decision.*자동/);
  assert.match(errs(p), /risk.*자동/);
  const html = renderSlides(mk(), mkctx([dec('D0001', '내 문장 <그대로> & 끝.'), dec('D0002')]));
  assert.ok(html.includes('내 문장 &lt;그대로&gt; &amp; 끝.'));
});

test('긴 원문은 이어지는 장으로 나누되 이어 붙이면 한 글자도 다르지 않다', () => {
  const why = '첫 문장은 이렇다. 둘째 문장도 길다! '.repeat(30) + '띄어쓰기없는'.repeat(80);
  const parts = splitVerbatim(why);
  assert.ok(parts.length > 1);
  assert.equal(parts.join(''), why);
  const d = buildDeck(mk(), mkctx([dec('D0001', why)]));
  assert.equal(d.body.filter((s) => s.kind === 'decision').length, parts.length);
});

test('확정 결정이 하나도 없으면 그 사실을 장으로 보여준다', () => {
  const d = buildDeck(mk(), mkctx([prov('D0003')]));
  assert.match(JSON.stringify(d.body.filter((s) => s.kind === 'decision')), /확정한 결정이 없다/);
});

test('PT-5 내부 검토용 틀: 15장을 넘으면 대표 결정이 필요하고, 부록은 없다 — 나머지 결정은 대본 "발표 전 숙지" 칸에 빠짐없이(0003)', () => {
  const c = mkctx(Array.from({ length: 12 }, (_, i) => dec(`D${String(i + 1).padStart(4, '0')}`)));
  const e = errs(mk(), c);
  assert.match(e, /featured/);
  assert.doesNotMatch(e, /부록/);
  const p = mk({ featured: ['D0001', 'D0002'] });
  assert.equal(errs(p, c), '');
  const d = buildDeck(p, c);
  assert.ok(d.body.length <= BODY_SLIDE_MAX);
  assert.equal(d.appendix, undefined, '부록 장 목록이 없다');
  const html = renderSlides(p, c);
  assert.doesNotMatch(screenOf(html), /부록/);
  assert.match(screenOf(html), /외 10건/);
  const md = renderScript(p, c);
  assert.doesNotMatch(md, /부록/);
  const brief = md.slice(md.indexOf('## 발표 전 숙지'));
  assert.ok(md.includes('## 발표 전 숙지'), '숙지 칸');
  const ids = (brief.match(/^### (D\d{4}) /gm) ?? []).map((x) => x.slice(4, 9));
  assert.deepEqual(ids, Array.from({ length: 10 }, (_, i) => `D${String(i + 3).padStart(4, '0')}`), '대표 결정 밖 10건만, 빠짐없이');
  assert.doesNotMatch(brief, /임시 결정과 남은 위험/, '내부 틀의 위험은 화면(위험 장)에 있다');
});

test('PT-5 내부 검토용 틀: 결정이 모두 본문에 들어가면 대본에 숙지 칸이 없다(0003)', () => {
  const c = mkctx([dec('D0001'), dec('D0002')]);
  assert.doesNotMatch(renderScript(mk(), c), /발표 전 숙지/);
});

test('다 들어가는데 featured 로 결정을 화면에서 빼거나, 임시·없는 결정을 고르면 실패', () => {
  assert.match(errs(mk({ featured: ['D0001'] }), mkctx([dec('D0001'), dec('D0002')])), /featured 가 필요 없음/);
  const c = mkctx([...Array.from({ length: 12 }, (_, i) => dec(`D${String(i + 1).padStart(4, '0')}`)), prov('D0099')]);
  assert.match(errs(mk({ featured: ['D0099', 'D0077'] }), c), /D0077/);
  assert.match(errs(mk({ featured: [] }), c), /featured/);
});

test('위험: 임시 결정 전부와 직접 적은 위험이 요약 1장 + 3개 이하씩 나뉘고 하나도 빠지지 않는다', () => {
  const ds = [dec('D0001'), ...['D0003', 'D0004', 'D0005', 'D0006'].map(prov)];
  const p = mk({ risks: [{ text: '쿠팡 주문 엑셀 양식이 바뀔 수 있다', plan: '양식 검사로 멈춘다' }] });
  const r = buildDeck(p, mkctx(ds)).body.filter((s) => s.kind === 'risk');
  assert.equal(r[0].view, 'risk-summary');
  const items = r.slice(1).flatMap((s) => { assert.ok(s.items.length <= 3); return s.items; });
  assert.deepEqual(items.map((i) => i.id), ['D0003', 'D0004', 'D0005', 'D0006', 'R1']);
  const html = renderSlides(p, mkctx(ds));
  for (const t of ['판매자 부담', '재경팀 회신', 'D0006', '양식 검사로 멈춘다']) assert.ok(html.includes(t), t);
});

test('위험: 하나도 없으면 없다고 한 장으로 보여준다', () => {
  assert.match(renderSlides(mk(), mkctx()), /임시 결정과 남은 위험은 없다/);
});

test('위험: 긴 항목은 장당 개수를 줄인다', () => {
  const long = { ...prov('D0003'), question: '가'.repeat(130) };
  const r = buildDeck(mk(), mkctx([dec('D0001'), long, { ...long, id: 'D0004' }, { ...long, id: 'D0005' }])).body.filter((s) => s.kind === 'risk');
  assert.ok(r.length > 2);
});

test('완화책은 임시 결정에만, 그 외 위험은 risks[].plan 에', () => {
  assert.match(errs(mk({ mitigations: { D0009: 'x' } })), /mitigations\.D0009/);
  assert.equal(errs(mk({ mitigations: { D0003: '판매자 부담으로 계산' } }), mkctx([dec('D0001'), prov('D0003')])), '');
  assert.match(errs(mk({ risks: [{ text: '가'.repeat(61) }] })), /risks\[0\]\.text/);
});

test('요청·데모는 3개씩 나뉜다', () => {
  const p = mk();
  p.slides[3].asks = Array.from({ length: 4 }, () => ({ what: 'w', who: 'x', deadline: '12/3' }));
  assert.equal(buildDeck(p, mkctx()).body.filter((s) => s.kind === 'ask').length, 2);
});

test('숫자: CSV 밖 값은 sources 에 적은 그 자료의 문장에 실제로 있어야 한다. 추정은 추정으로 표시', () => {
  const p = mk();
  p.slides[0].visual = num({ text: '8' });
  assert.match(errs(p), /8.*00002.*없음/);
  p.slides[0].visual = num({ text: '8', source: '추정' });
  assert.equal(errs(p), '');
  assert.match(renderScript(p, mkctx()), /추정/);
  p.slides[0].visual = num({ source: '00099' });
  assert.match(errs(p), /00099.*찾을 수 없음/);
});

test('숫자: 일부만 겹치는 값(6 과 16)은 통과시키지 않는다', () => {
  const p = mk({ sources: { '00002': '일 16시간, 1,600건' } });
  p.slides[0].body.source = '00002';
  assert.match(errs(p), /없음/);
  p.slides[0].visual = num({ text: '1600', unit: '건' });
  assert.equal(errs(p), '');
});

test('출처 키는 결정 ID 모양을 쓸 수 없다', () => {
  assert.match(errs(mk({ sources: { '00002': 'x 6', D0001: 'y' } })), /sources\.D0001/);
  assert.match(errs(mk({ sources: { '00002': 'x 6', 'ADR-0001': 'y' } })), /sources\.ADR-0001/);
});

test('결정 장은 docs/adr/ 의 ADR 에서 사용자 문장을 그대로 싣는다', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pitch-adr-'));
  fs.mkdirSync(path.join(dir, 'docs', 'adr'), { recursive: true });
  fs.writeFileSync(path.join(dir, 'docs', 'adr', '0001-a.md'), `# ADR-0001: 중복 주문은 발주 직전에 막는다

- 상태: 채택
- 날짜: 2026-12-02
- 근거: 00002

## 맥락

중복 주문이 발주까지 간다.

## 결정

선택: 발주 직전
> 발주 파일이 나간 뒤에는 되돌릴 수 없다.

## 검토한 대안

- 수집할 때 막기: 채널마다 늦게 들어오는 주문을 놓친다

## 다시 볼 때

- 다시 볼 조건: 없음
`);
  const ctx = { ...loadCtx(dir), readFile: mkctx().readFile };
  const html = renderSlides(mk(), ctx);
  for (const t of ['중복 주문은 발주 직전에 막는다', '발주 직전', '발주 파일이 나간 뒤에는 되돌릴 수 없다.']) assert.ok(html.includes(t), t);
  fs.rmSync(dir, { recursive: true });
});

test('흐름도: 이름표 길이·칸 수·차단 위치 검사', () => {
  const p = mk();
  p.slides[0].visual = { ...flow, nodes: [...flow.nodes, { label: '가'.repeat(9) }], block: { after: 9, reason: 'x' } };
  const e = errs(p);
  assert.match(e, /8자/); assert.match(e, /block\.after/);
  p.slides[0].visual = flow;
  assert.equal(errs(p), '');
});

test('고객 색은 흰 바탕 대비 4.5:1 이상이어야 하고, 이름은 company 가 기본값', () => {
  assert.match(errs(mk(), mkctx(undefined, { brand: { name: 'A', color: '#ED1B24' } })), /대비/);
  assert.equal(errs(mk(), mkctx(undefined, { brand: { name: 'CNTV', color: '#BD2226' } })), '');
  assert.match(renderSlides(mk(), mkctx()), /<span class="brand">예시<\/span>/);
});

test('csv: 따옴표·쉼표·줄바꿈·BOM·CRLF·EUC-KR', () => {
  assert.deepEqual(parseCsv(Buffer.from('﻿a,b\r\n"x,""y""\n z",2\r\n')), [{ a: 'x,"y"\n z', b: '2' }]);
  assert.deepEqual(parseCsv(Buffer.from([0xb0, 0xa1, 0x0a, 0x31, 0x0a])), [{ 가: '1' }]);
});

test('compute: 합계·건수·고유·조건·묶음', () => {
  const rf = (f) => (f === 'o.csv' ? Buffer.from(CSV) : null);
  const c = (s) => compute({ file: 'o.csv', ...s }, rf);
  assert.equal(c({ op: 'sum', column: 'amt' }).value, 2200);
  assert.equal(c({ op: 'count', where: [{ column: 'ch', eq: 'A' }] }).value, 2);
  assert.equal(c({ op: 'distinct', column: 'ch' }).value, 2);
  assert.equal(c({ op: 'max', column: 'qty', where: [{ column: 'qty', lt: 3 }] }).value, 2);
  assert.deepEqual(c({ op: 'sum', column: 'amt', groupBy: 'ch' }).rows, [{ key: 'A', value: 1700 }, { key: 'B', value: 500 }]);
});

test('compute: top 밖은 그 외로 합쳐 버리지 않는다', () => {
  const rf = () => Buffer.from('k,v\na,5\nb,4\nc,3\nd,2\n');
  assert.deepEqual(compute({ file: 'x', op: 'sum', column: 'v', groupBy: 'k', top: 2 }, rf).rows,
    [{ key: 'a', value: 5 }, { key: 'b', value: 4 }, { key: '그 외', value: 5, rest: true }]);
  assert.throws(() => compute({ file: 'x', op: 'avg', column: 'v', groupBy: 'k', top: 2 }, rf), /top/);
});

test('compute: 숫자가 아닌 값·없는 열·없는 파일은 조용히 넘기지 않는다', () => {
  const rf = (f) => (f === 'x' ? Buffer.from('k,v\na,1\nb,미정\nc,\n') : null);
  assert.throws(() => compute({ file: 'x', op: 'sum', column: 'v' }, rf), /숫자가 아님.*미정/);
  assert.throws(() => compute({ file: 'x', op: 'sum', column: 'zz' }, rf), /zz/);
  assert.throws(() => compute({ file: 'y', op: 'count' }, rf), /파일/);
  const r = compute({ file: 'x', op: 'sum', column: 'v', where: [{ column: 'k', ne: 'b' }] }, rf);
  assert.equal(r.value, 1); assert.equal(r.empty, 1);
});

test('fit: 넘침·작은 글자·겹침·장 수 불일치는 실패', () => {
  const ok = { n: 1, w: 0, h: 0, minFont: 24, outside: [], overlaps: [] };
  assert.deepEqual(judgeFit([ok], 1), []);
  const e = judgeFit([{ ...ok, h: 30, minFont: 18, outside: ['x'], overlaps: ['a|b'] }], 2).join('\n');
  for (const re of [/30px/, /18px/, /밖/, /겹침/, /1장.*2장/]) assert.match(e, re);
});

test('check: 렌더·넘침 기록이 없거나 옛것이면 실패, 원천이 바뀌어도 실패', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pitch-'));
  for (const d of ['.fde', 'pitch', 'seed', 'decisions']) fs.mkdirSync(path.join(dir, d));
  const w = (f, o) => fs.writeFileSync(path.join(dir, f), typeof o === 'string' ? o : JSON.stringify(o));
  w('seed/o.csv', CSV);
  w('.fde/decisions.json', { decisions: [dec('D0001')] });
  w('.fde/pitch.json', mk());
  const chk = () => checkPitch(dir).join('\n');
  assert.match(chk(), /index\.html 없음/);
  const html = renderSlides(mk(), mkctx());
  w('pitch/index.html', html);
  assert.match(chk(), /넘침 검사 기록 없음/);
  w('.fde/pitch-fit.json', { sha: 'old', errors: [] });
  assert.match(chk(), /다시 검사/);
  w('.fde/pitch-fit.json', { sha: fitSha(html), errors: ['3장 넘침'] });
  assert.match(chk(), /3장 넘침/);
  w('.fde/pitch-fit.json', { sha: fitSha(html), errors: [] });
  w('pitch/script.md', renderScript(mk(), mkctx()));
  assert.match(chk(), /presenter\.html 없음/);
  w('pitch/presenter.html', renderPresenter(mk(), mkctx()));
  assert.equal(chk(), '');
  w('seed/o.csv', CSV + 'C,1,9\n');
  assert.match(chk(), /원천이 바뀜/);
  fs.rmSync(dir, { recursive: true });
});

test('데이터 파일은 과제 폴더 밖을 읽지 못한다', () => {
  const p = mk();
  p.slides[1].visual.data.file = '../../etc/x.csv';
  assert.match(errs(p), /과제 폴더/);
});

// ── 기준 문서(발표자료-기준.md) 규칙: PT-1 ~ PT-13 ─────────────────────────
const screenOf = (html) => html.replace(/<aside class="notes">[\s\S]*?<\/aside>/g, '');
const topsOf = (html) => [...html.matchAll(/<div class="top[^"]*">([\s\S]*?)<\/div>/g)].map((m) => m[1]);

test('PT-1 본문은 예외 — reason(그림 읽기|정리 화면) 없는 body 는 거부하고, reason 은 화면에 나오지 않는다', () => {
  const p = mk();
  delete p.slides[0].body.reason;
  assert.match(errs(p), /body\.reason/);
  p.slides[0].body.reason = '설명';
  assert.match(errs(p), /그림 읽기\|정리 화면/);
  p.slides[0].body.reason = '그림 읽기';
  assert.equal(errs(p), '');
  assert.doesNotMatch(screenOf(renderSlides(p, mkctx())), /그림 읽기/);
});

test('PT-1 빈 틀은 본문 없이 시작한다', () => {
  for (const frame of ['customer', 'internal']) assert.ok(skeleton(frame).slides.every((s) => !s.body), frame);
});

test('PT-2 화면에는 출처 줄·추정 표시가 없고, 둘 다 대본의 근거로 간다', () => {
  const p = mk();
  p.slides[0].visual = num({ text: '8', source: '추정' });
  const html = renderSlides(p, mkctx());
  const screen = screenOf(html);
  assert.doesNotMatch(screen, /출처|추정|class="src"|운영팀 인터뷰|seed\/o\.csv/);
  const script = renderScript(p, mkctx());
  for (const t of ['추정', '운영팀 인터뷰 — 9채널', 'seed/o.csv']) assert.ok(script.includes(t), t);
});

test('PT-3 장 종류 라벨(문제·근거·결정…)을 붙이지 않고, section 은 회색 머리말로만 쓴다', () => {
  const p = mk();
  p.slides[0].section = '01 회사와 문제';
  const tops = topsOf(renderSlides(p, mkctx()));
  assert.ok(tops.length > 4);
  for (const t of tops) assert.doesNotMatch(t, />\s*(문제|근거|결정|데모|검증|위험|요청)( \d+\/\d+)?\s*</);
  assert.match(tops[0], /<span class="sec">01 회사와 문제<\/span>/);
  p.slides[0].section = '가'.repeat(21);
  assert.match(errs(p), /section 은 1~20자/);
});

test('PT-4 강조색은 고객 색 하나 — accent 가 없으면 color, blocked 는 거부, 기본 빨강 없음', () => {
  const rootCss = (brand) => renderSlides(mk(), mkctx(undefined, brand ? { brand } : {})).match(/:root\{[^}]*\}/)[0];
  assert.match(rootCss({ name: 'A', color: '#1D4ED8' }), /--accent:#1D4ED8/);
  assert.doesNotMatch(rootCss(), /#BD2226|--blocked/i);
  assert.match(errs(mk(), mkctx(undefined, { brand: { name: 'A', color: '#1D4ED8', blocked: '#BD2226' } })), /brand\.blocked/);
});

test('PT-4 제목 위 머리말에는 강조색·브랜드 색 글자가 없다', () => {
  const html = renderSlides(mk(), mkctx(undefined, { brand: { name: 'A', color: '#1D4ED8' } }));
  for (const sec of sectionsOf(html).filter((x) => !['cover', 'closing'].includes(x.kind))) for (const t of topsOf(sec.html)) for (const c of t.matchAll(/class="([^"]+)"/g)) assert.ok(['sec', 'brand', 'brand-logo'].includes(c[1]), c[1]);
  const style = html.match(/<style>([\s\S]*?)<\/style>/)[1];
  for (const rule of style.match(/[^{}]*\{[^{}]*\}/g)) {
    if (/\.(top|sec|brand)\b/.test(rule.split('{')[0])) assert.doesNotMatch(rule, /var\(--(accent|brand)\)/, rule);
  }
});

test('PT-13 notes 는 말할 것·질문 대비·근거로 나눈다 — 문자열 notes 는 거부', () => {
  const p = mk();
  p.slides[0].notes = '그냥 메모';
  assert.match(errs(p), /notes 는 \{ say, qa, basis \}/);
  p.slides[0].notes = { say: '매일 아침 이 일을 합니다', qa: ['왜 6시간인가 → 운영팀 인터뷰'] };
  assert.equal(errs(p), '');
  assert.match(errs(mk({ notesFor: { D0001: '문자열' } })), /notesFor\.D0001.*say/);
});

test('PT-13 말할 것에는 내부 번호(D0001·T500003)를 쓰지 않는다 — 질문 대비에서만', () => {
  const p = mk();
  p.slides[0].notes = { say: 'D0141 에 따라 이렇게 했습니다' };
  assert.match(errs(p), /내부 번호 D0141/);
  p.slides[0].notes = { say: 'ADR-0012 대로 막습니다' };
  assert.match(errs(p), /내부 번호 ADR-0012/);
  p.slides[0].notes = { say: '이렇게 정했습니다', qa: ['근거 결정 D0141 · ADR-0012 · 시험 T500003'] };
  assert.equal(errs(p), '');
});

test('PT-13 script.md: 장마다 말할 것·질문 대비·근거 칸, 렌더하면 생기고 다르면 check 실패', () => {
  const p = mk();
  p.slides[0].notes = { say: '매일 아침 이 일을 합니다', qa: ['왜 6시간인가 → 인터뷰'] };
  const md = renderScript(p, mkctx());
  assert.match(md, /## 1\. 아침마다 6시간을 손으로 합친다\n\n### 말할 것\n\n매일 아침 이 일을 합니다\n\n### 질문 대비\n\n- 왜 6시간인가 → 인터뷰\n\n### 근거\n\n- 00002 — 운영팀 인터뷰/);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pitch-'));
  for (const d of ['.fde', 'pitch', 'seed']) fs.mkdirSync(path.join(dir, d));
  fs.writeFileSync(path.join(dir, 'seed/o.csv'), CSV);
  fs.writeFileSync(path.join(dir, '.fde/decisions.json'), JSON.stringify({ decisions: [dec('D0001')] }));
  fs.writeFileSync(path.join(dir, '.fde/pitch.json'), JSON.stringify(p));
  const html = renderSlides(p, mkctx());
  fs.writeFileSync(path.join(dir, 'pitch/index.html'), html);
  fs.writeFileSync(path.join(dir, '.fde/pitch-fit.json'), JSON.stringify({ sha: fitSha(html), errors: [] }));
  assert.match(checkPitch(dir).join('\n'), /script\.md 없음/);
  fs.writeFileSync(path.join(dir, 'pitch/script.md'), md.replace('매일', '가끔'));
  assert.match(checkPitch(dir).join('\n'), /script\.md.*다시 렌더/);
  fs.writeFileSync(path.join(dir, 'pitch/script.md'), md);
  fs.writeFileSync(path.join(dir, 'pitch/presenter.html'), renderPresenter(p, mkctx()));
  assert.equal(checkPitch(dir).join('\n'), '');
  fs.rmSync(dir, { recursive: true });
});

test('PT-12 독자 꾸러미: 장마다 제목과 화면에 보이는 글을 주고, 대본은 주지 않는다', async () => {
  const p = mk();
  p.slides[0].notes = { say: '대본에만 있는 말', qa: ['질문 대비에만 있는 말'] };
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pitch-'));
  for (const d of ['.fde', 'seed']) fs.mkdirSync(path.join(dir, d));
  fs.writeFileSync(path.join(dir, 'seed/o.csv'), CSV);
  fs.writeFileSync(path.join(dir, '.fde/pitch.json'), JSON.stringify(p));
  const out = await pitchPacket(dir);
  for (const t of ['아침마다 6시간을 손으로 합친다', '하루 수작업', '6시간', '9채널 엑셀을 매일 취합', '주문을 올린다', '쿠폰 부담 주체 · 재경팀장']) assert.ok(out.includes(t), t);
  for (const t of ['대본에만 있는 말', '질문 대비에만', '운영팀 인터뷰']) assert.ok(!out.includes(t), t);
  fs.rmSync(dir, { recursive: true });
});

const cmk = (over = {}) => ({
  schema: 'fde-pitch/4', frame: 'customer', title: '주문 한 건, 다시 적지 않게', project: 'CNTV 플러스 OMS 구축', subtitle: '인턴 1기 중간 점검 PT',
  company: '예시', audience: '고객사 운영팀장',
  sources: { '00002': '운영팀 인터뷰 — 9채널 주문을 매일 6시간 손으로 합친다' },
  slides: [
    { kind: 'company', section: '01 회사와 문제', title: '9개 채널 주문을 한 팀이 받는다', visual: num({ label: '채널', text: '9', unit: '개' }) },
    { kind: 'problem', section: '01 회사와 문제', title: '아침마다 6시간을 손으로 합친다', visual: num() },
    { kind: 'solution', section: '02 해결', title: '같은 숫자를 다시 적지 않는다', visual: flow },
    { kind: 'demo', section: '03 시연', title: '중복 주문은 발주에서 빠진다', steps: [{ do: '주문을 올린다', see: '중복이 막힌다' }, { do: '발주한다', see: '막힌 건이 빠진다' }] },
    { kind: 'closing', title: '다음 점검까지 두 가지를 정해 주세요', asks: [{ what: '쿠폰 부담 주체', who: '재경팀장', deadline: '12/17' }] },
  ],
  ...over,
});
const sectionsOf = (html) => [...html.matchAll(/<section class="slide[^"]*" data-i="\d+" data-kind="([a-z-]+)"[^>]*>([\s\S]*?)<\/section>/g)].map((m) => ({ kind: m[1], html: m[2] }));

test('PT-5 frame 은 customer|internal 중 하나를 꼭 적는다', () => {
  assert.match(errs(mk({ frame: undefined })), /frame 은 customer\|internal/);
  assert.equal(errs(cmk()), '');
});

test('PT-5 고객사용 틀: 표지 → 회사 → 문제 → 해결 → 시연 → 마무리, 부록은 없다(0002)', () => {
  const ds = [dec('D0001'), prov('D0003')];
  const d = buildDeck(cmk(), mkctx(ds));
  assert.deepEqual([...new Set(d.body.map((s) => s.kind))], ['cover', 'company', 'problem', 'solution', 'demo', 'closing']);
  assert.equal(d.appendix, undefined);
  const html = renderSlides(cmk({ risks: [{ text: '채널 엑셀 양식이 바뀔 수 있다' }] }), mkctx(ds));
  assert.doesNotMatch(screenOf(html), /부록|data-kind="(decision|risk|verify)"|재경팀 회신|발주 파일이 나간 뒤/);
});

test('PT-5 고객사용 틀: 결정 원문·임시 결정·남은 위험은 대본 끝 "발표 전 숙지" 칸에 빠짐없이 실린다', () => {
  const ds = [dec('D0001', '내 문장 <그대로> & 끝.'), ...Array.from({ length: 11 }, (_, i) => dec(`D${String(i + 2).padStart(4, '0')}`)), prov('D0099')];
  const c = cmk({ risks: [{ text: '채널 엑셀 양식이 바뀔 수 있다', plan: '양식 검사로 멈춘다' }], notesFor: { D0001: { say: '되돌릴 수 없어서 발주 직전에 막습니다' } } });
  assert.equal(errs(c, mkctx(ds)), '');
  const md = renderScript(c, mkctx(ds));
  const brief = md.slice(md.indexOf('## 발표 전 숙지'));
  assert.ok(md.includes('## 발표 전 숙지'), '숙지 칸');
  assert.match(brief, /> 내 문장 <그대로> & 끝\./);
  assert.equal((brief.match(/^### D\d{4} /gm) ?? []).length, 12, '확정 결정 전부');
  for (const t of ['D0099', '판매자 부담', '재경팀 회신', 'R1', '채널 엑셀 양식이 바뀔 수 있다', '양식 검사로 멈춘다', '되돌릴 수 없어서 발주 직전에 막습니다']) assert.ok(brief.includes(t), t);
  assert.match(errs(cmk({ featured: ['D0001'] }), mkctx(ds)), /featured/);
});

test('PT-5 고객사용 틀에는 검증(verify) 장을 쓰지 않는다 — 검증 결과는 notes.qa 로', () => {
  const c = cmk();
  c.slides.splice(4, 0, { kind: 'verify', title: '경계값 12개를 모두 통과했다', visual: num({ text: '12', source: '추정' }) });
  assert.match(errs(c), /verify.*고객사용.*notes\.qa/);
});

test('PT-5 틀마다 쓸 수 있는 장이 다르다 — 고객사용에 근거·요청, 내부용에 회사·해결·마무리를 쓰면 안내와 함께 거부', () => {
  const c = cmk();
  c.slides.splice(1, 0, { kind: 'evidence', title: '주문의 절반이 A 채널에서 온다', visual: num() });
  c.slides.push({ kind: 'ask', title: '쿠폰 부담 주체를 정해 주세요', asks: [{ what: 'x', who: 'y', deadline: 'z' }] });
  const e = errs(c);
  assert.match(e, /evidence.*고객사용.*회사·문제 장 대본/);
  assert.match(e, /ask.*closing/);
  const p = mk();
  p.slides.unshift({ kind: 'company', title: '9개 채널 주문을 한 팀이 받는다', visual: num() });
  assert.match(errs(p), /company.*내부 검토용/);
});

test('PT-5 고객사용 틀은 project 가 필요하고, 표지·마무리 상단은 강조색 프로젝트 이름으로 같다', () => {
  assert.match(errs(cmk({ project: undefined })), /project/);
  assert.match(errs(cmk({ subtitle: '가'.repeat(21) })), /subtitle/);
  const html = renderSlides(cmk(), mkctx(undefined, { brand: { name: 'A', color: '#1D4ED8' } }));
  const ss = sectionsOf(html);
  const top = (k) => topsOf(ss.find((x) => x.kind === k).html)[0];
  assert.match(top('cover'), /<span class="proj">CNTV 플러스 OMS 구축<\/span>/);
  assert.equal(top('cover'), top('closing'));
  assert.match(html.match(/<style>([\s\S]*?)<\/style>/)[1], /\.proj\{[^}]*color:var\(--accent\)/);
  assert.match(ss[0].html, /인턴 1기 중간 점검 PT/);
});

test('PT-5 마무리 장은 요청 없이도 되고, 있으면 무엇·누구·기한', () => {
  const c = cmk();
  delete c.slides.at(-1).asks;
  assert.equal(errs(c), '');
  c.slides.at(-1).asks = [{ what: '', who: 'y', deadline: 'z' }];
  assert.match(errs(c), /asks\[0\]\.what/);
  const c2 = cmk();
  c2.slides = c2.slides.filter((s) => s.kind !== 'closing');
  assert.match(errs(c2), /마무리\(closing\)/);
});

const pain = (o = {}) => ({ type: 'pain', number: { text: '×6', source: '00002' }, strip: [{ label: '가져오기', count: 1 }, { label: '다시 적기', count: 5, pain: true }], ...o });
const visualOf = (html, kind = 'problem') => sectionsOf(html).find((x) => x.kind === kind).html.match(/<div class="main">([\s\S]*?)<\/div>\n<div class="foot/)[1];

test('PT-7 페인 포인트: 큰 숫자 하나 + 단계 띠, 아픈 칸만 강조색, 화살표·번호 없음', () => {
  const c = cmk();
  c.slides[1].visual = pain();
  assert.equal(errs(c), '');
  const v = visualOf(renderSlides(c, mkctx()));
  assert.equal((v.match(/class="cell hot"/g) ?? []).length, 5);
  assert.equal((v.match(/class="cell"/g) ?? []).length, 1);
  assert.equal((v.match(/class="big"/g) ?? []).length, 1);
  assert.doesNotMatch(v, /→|class="no"|class="arr/);
  const style = renderSlides(c, mkctx()).match(/<style>([\s\S]*?)<\/style>/)[1];
  assert.match(style, /\.cell\.hot\{[^}]*background:var\(--accent\)/);
  assert.match(style, /\.pain \.big b\{[^}]*color:var\(--accent\)/);
});

test('PT-7 페인 포인트 검사: 숫자 출처, 띠 2~4묶음·칸 10개 이하, 아픈 묶음과 아닌 묶음이 모두 있어야', () => {
  const at = (v) => { const c = cmk(); c.slides[1].visual = v; return errs(c); };
  assert.match(at(pain({ number: { text: '×8', source: '00002' } })), /8.*00002.*없음/);
  assert.match(at(pain({ strip: [{ label: '다시 적기', count: 5, pain: true }] })), /2~4묶음/);
  assert.match(at(pain({ strip: [{ label: '가져오기', count: 6 }, { label: '다시 적기', count: 5, pain: true }] })), /10칸/);
  assert.match(at(pain({ strip: [{ label: '가져오기', count: 1 }, { label: '다시 적기', count: 5 }] })), /pain/);
  assert.match(at(pain({ strip: [{ label: '가'.repeat(9), count: 1 }, { label: '다시 적기', count: 5, pain: true }] })), /label 은 1~8자/);
});

const change = (o = {}) => ({ type: 'change', steps: [
  { name: '주문 자동 수집', before: '채널마다 엑셀 내려받기', after: '한곳에 자동으로 모인다' },
  { name: '발주서 자동 작성', before: '공급처 양식에 옮겨 적기', after: '양식대로 바로 만들어진다' },
], ...o });

test('PT-8 전후 비교: 클릭마다 한 단계(예전 방식 취소선 → ↓ → 새 방식), 마지막에 전체 흐름', () => {
  const c = cmk();
  c.slides[2].visual = change();
  assert.equal(errs(c), '');
  const html = renderSlides(c, mkctx());
  const fr = sectionsOf(html).filter((x) => x.kind === 'solution');
  assert.equal(fr.length, 3);
  assert.match(fr[0].html, /주문 자동 수집/); assert.doesNotMatch(fr[0].html.replace(/<aside[\s\S]*<\/aside>/, ''), /발주서 자동 작성/);
  assert.match(fr[0].html, /<s>채널마다 엑셀 내려받기<\/s>[\s\S]*↓[\s\S]*한곳에 자동으로 모인다/);
  assert.match(fr[2].html, /주문 자동 수집[\s\S]*→[\s\S]*발주서 자동 작성/);
  const page = (h) => h.match(/<div class="foot small"><span>([^<]+)<\/span>/)[1];
  assert.ok(fr.every((x) => page(x.html) === page(fr[0].html)), '클릭 단계는 같은 쪽 번호');
  assert.equal(buildDeck(c, mkctx()).body.filter((s) => s.kind === 'solution').length, 1, '장 수는 한 장으로 센다');
  assert.equal(renderScript(c, mkctx()).match(/## \d+\. 같은 숫자를 다시 적지 않는다/g).length, 1);
});

test('PT-8 지금/이제 라벨 금지, 이름 10자·전후 18자, 1~5단계', () => {
  const at = (v) => { const c = cmk(); c.slides[2].visual = v; return errs(c); };
  assert.match(at(change({ steps: [{ name: '주문 자동 수집', before: '지금: 엑셀', after: '이제: 자동' }] })), /지금\/이제/);
  assert.match(at(change({ steps: [{ name: '가'.repeat(11), before: 'a', after: 'b' }] })), /name 는 1~10자/);
  assert.match(at(change({ steps: [{ name: 'a', before: '가'.repeat(19), after: 'b' }] })), /before 는 1~18자/);
  assert.match(at(change({ steps: [] })), /1~5단계/);
});

const SVG = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><rect width="10" height="10"/></svg>');
const logoCtx = (over = {}) => mkctx(undefined, {
  readFile: (f) => (f === 'seed/o.csv' ? Buffer.from(CSV) : /^design\/.*\.svg$/.test(f) ? SVG : null),
  brand: { name: 'CNTV', color: '#BD2226', logo: 'design/logo.svg', channels: [
    { name: '쿠팡', logo: 'design/coupang.svg' }, { name: '자사몰', logo: 'design/cafe24.svg', assumed: '카페24 로고로 가정' }] },
  ...over,
});

test('PT-9 로고 묶음: 이름 대신 같은 모양의 로고 타일, 마우스를 올리면 이름', () => {
  const c = cmk();
  c.slides[0].visual = { type: 'logos', items: ['쿠팡', '자사몰', 'CNTV'] };
  assert.equal(errs(c, logoCtx()), '');
  const v = visualOf(renderSlides(c, logoCtx()), 'company');
  const tiles = [...v.matchAll(/<div class="tile"><img alt="([^"]+)" title="([^"]+)" src="data:image\/svg\+xml;base64,/g)];
  assert.deepEqual(tiles.map((m) => [m[1], m[2]]), [['쿠팡', '쿠팡'], ['자사몰', '자사몰'], ['CNTV', 'CNTV']]);
  assert.doesNotMatch(v.replace(/<img[^>]*>/g, ''), /쿠팡|자사몰/);
  assert.match(renderScript(c, logoCtx()), /자사몰 로고 — 카페24 로고로 가정/);
  assert.match(renderSlides(c, logoCtx()), /<span class="brand"><img alt="CNTV" title="CNTV"/);
});

test('PT-9 확인 안 된 로고는 지어내지 않는다 — brand.channels 에 없거나 파일이 없으면 거부', () => {
  const c = cmk();
  c.slides[0].visual = { type: 'logos', items: ['쿠팡', '11번가'] };
  assert.match(errs(c, logoCtx()), /11번가.*확인한 로고가 없다/);
  assert.match(errs(c, mkctx()), /11번가.*확인한 로고가 없다/);
  const bad = logoCtx();
  bad.brand.channels.push({ name: '11번가', logo: 'design/none.png' });
  bad.readFile = (f) => (f === 'design/none.png' ? null : /\.svg$/.test(f) ? SVG : null);
  assert.match(errs(c, bad), /channels\[2\].*파일 없음/);
  c.slides[0].visual = { type: 'logos', items: [] };
  assert.match(errs(c, logoCtx()), /1~12개/);
});

const png = (w, h) => { const b = Buffer.alloc(33); Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]).copy(b); b.writeUInt32BE(13, 8); b.write('IHDR', 12); b.writeUInt32BE(w, 16); b.writeUInt32BE(h, 20); return b; };
const shotCtx = () => mkctx(undefined, { readFile: (f) => (f === 'seed/o.csv' ? Buffer.from(CSV) : f === 'shots/a.png' ? png(1600, 900) : f === 'shots/b.jpg' ? Buffer.from('x') : null) });
const shotDeck = (shots) => { const c = cmk(); c.slides[3] = { kind: 'demo', section: '03 시연', title: '주문 한 건이 발주까지 이어진다', shots }; return c; };

test('PT-10 시연: 캡처 전체를 보이고 포커스 자리만 밝게, 그 자리를 확대한 돋보기 카드를 점선으로 잇는다', () => {
  const c = shotDeck([{ image: 'shots/a.png', focus: [{ x: 0.1, y: 0.1, w: 0.2, h: 0.1 }] }, { image: 'shots/a.png', focus: [{ x: 0.5, y: 0.8, w: 0.3, h: 0.1 }] }]);
  assert.equal(errs(c, shotCtx()), '');
  const fr = sectionsOf(renderSlides(c, shotCtx())).filter((x) => x.kind === 'demo');
  assert.equal(fr.length, 2, '캡처마다 클릭 한 번');
  const [a, b] = fr.map((x) => x.html);
  const box = a.match(/<div class="shot" style="width:(\d+)px;height:(\d+)px">/);
  assert.ok(box && Number(box[1]) <= 1136 && Math.abs(Number(box[1]) / Number(box[2]) - 16 / 9) < 0.01, '화면 전체를 원래 비율로');
  assert.match(a, /<div class="shot-img"[^>]*background-size:100% 100%/, '전체 화면은 확대하지 않는다');
  assert.match(a, /<path class="dim" fill-rule="evenodd"/);
  assert.match(a, /<div class="lens below"/); assert.match(b, /<div class="lens above"/);
  assert.match(a, /<line class="lead"[^>]*stroke-dasharray/);
  assert.doesNotMatch(screenOf(a), /\.png|\.jpg/);
});

test('PT-10 시연 검사: png 만, 포커스 1~2곳(셋 이상이면 가장 중요한 자리만), 칸은 화면 안', () => {
  const e = (shots) => errs(shotDeck(shots), shotCtx());
  assert.match(e([{ image: 'shots/b.jpg', focus: [{ x: 0, y: 0, w: 0.1, h: 0.1 }] }]), /png/);
  assert.match(e([{ image: 'shots/none.png', focus: [{ x: 0, y: 0, w: 0.1, h: 0.1 }] }]), /파일 없음/);
  const f = { x: 0, y: 0, w: 0.1, h: 0.1 };
  assert.match(e([{ image: 'shots/a.png', focus: [f, f, f] }]), /가장 중요한 자리만/);
  assert.match(e([{ image: 'shots/a.png', focus: [{ x: 0.95, y: 0, w: 0.1, h: 0.1 }] }]), /화면 밖/);
  assert.match(e([]), /shots 는 1~6장/);
  const both = shotDeck([{ image: 'shots/a.png', focus: [f] }]);
  both.slides[3].steps = [{ do: 'a', see: 'b' }, { do: 'c', see: 'd' }];
  assert.match(errs(both, shotCtx()), /steps 와 shots 중 하나만/);
});

// ── PT-14 한국어 줄바꿈 품질 ───────────────────────────────────────────
// 줄 하나 = { t: 글자, w: 폭(px) }. 블록 = 여러 줄인 글 상자 하나
const blk = (lines, o = {}) => ({ n: 3, tag: 'H1', cls: '', align: 'start', lines: lines.map(([t, w]) => ({ t, w })), ...o });
const rules = (b) => judgeWrap([b]).map((x) => x.rule);

test('PT-14 기본 CSS: keep-all 유지, 제목·짧은 설명은 balance, 긴 인용은 pretty, .nw 는 nowrap', () => {
  const html = renderSlides(mk(), mkctx());
  assert.match(html, /word-break:keep-all/);
  assert.match(html, /\.slide h1[^{]*\{[^}]*text-wrap:balance/);
  for (const sel of ['.body', '.subtitle', '.num span', '.gl', '.ca', '.node', '.ask b']) assert.ok(html.match(/<style>[\s\S]*<\/style>/)[0].split('}').some((r) => r.includes(sel) && r.includes('text-wrap:balance')), `${sel} 에 balance 없음`);
  assert.match(html, /blockquote\{[^}]*text-wrap-style:pretty/);
  assert.match(html, /\.nw\{white-space:nowrap\}/);
});

test('PT-14 {{ }} 로 묶은 뜻 덩어리는 span.nw 로 그리고, 글자 수·대본·독자 꾸러미에는 괄호가 없다', () => {
  const p = mk();
  p.slides[0].title = '정산 금액 일치 시 {{매출 전표}} 생성';
  p.slides[2].steps[0].see = '{{관리번호 10003}} 부여';
  assert.equal(errs(p), '');
  const html = renderSlides(p, mkctx());
  assert.match(html, /<h1>정산 금액 일치 시 <span class="nw">매출 전표<\/span> 생성<\/h1>/);
  assert.match(html, /<span class="nw">관리번호 10003<\/span> 부여/);
  assert.doesNotMatch(renderScript(p, mkctx()), /\{\{|\}\}/);
  const t = '가'.repeat(TITLE_MAX_FOR_TEST - 4);
  p.slides[0].title = `{{${t.slice(0, 4)}}}${t.slice(4)}`; // 괄호 4자를 빼면 딱 상한
  assert.doesNotMatch(errs(p), /제목 \d+자/);
});

test('PT-14 {{ 와 }} 의 짝이 맞지 않으면 거부', () => {
  const p = mk();
  p.slides[0].title = '정산 금액 일치 시 {{매출 전표 생성';
  assert.match(errs(p), /\{\{ \}\}/);
});

test('PT-14 자투리 줄: 마지막 줄이 한 어절·한글 3음절 이하·가장 긴 줄의 25% 미만이면 위반', () => {
  assert.ok(rules(blk([['발주서는 공급처 양식으로 생성, 송장은 주문에 1회', 1000], ['입력', 60]])).includes('자투리 줄'));
  assert.ok(rules(blk([['원주문 이력: 수집부터 매출 전표까지', 900], ['기록', 60]])).includes('자투리 줄'));
  assert.ok(rules(blk([['아주 긴 첫 줄입니다 정말로 깁니다', 1000], ['짧은 둘째 줄', 200]])).includes('자투리 줄'));
  assert.deepEqual(rules(blk([['원주문 이력: 수집부터', 500], ['매출 전표까지 기록', 450]])), []);
});

test('PT-14 숫자와 그 뒤 말이 갈리면 위반 — "관리번호 10003 / 부여", "17 / 번"', () => {
  assert.ok(rules(blk([['쿠팡 주문번호 유지, 관리번호 10003', 900], ['부여', 60]])).includes('숫자 떨어짐'));
  assert.ok(rules(blk([['같은 숫자를 하루에 17', 600], ['번 다시 적습니다', 400]])).includes('숫자 떨어짐'));
  assert.ok(!rules(blk([['쿠팡 주문번호 유지,', 480], ['관리번호 10003 부여', 500]])).includes('숫자 떨어짐'));
});

test('PT-14 금칙: 가운뎃점·화살표·닫는 괄호는 줄 맨 앞, 여는 괄호는 줄 맨 끝에 오면 위반(klreq 7.1.2/7.1.3)', () => {
  for (const [a, b] of [['주문 수집', '· 상품 연결'], ['주문 수집', '→ 발주'], ['상품 연결 (처음 보는', ') 상품만'], ['상품 연결 (', '처음 보는 상품만']]) {
    assert.ok(rules(blk([[a, 500], [b, 480]])).includes('금칙'), `${a} / ${b}`);
  }
});

test('PT-14 2~3줄 제목은 가장 짧은 줄이 가장 긴 줄의 0.6 미만이면 경고, 3줄 이상 가운데 정렬도 경고', () => {
  const r = judgeWrap([blk([['채널 주문 자동 수집, 상품 연결은', 800], ['처음 보는 상품만', 400]])]);
  assert.deepEqual(r.map((x) => [x.rule, x.level]), [['줄 길이', '경고']]);
  assert.deepEqual(rules(blk([['채널 주문 자동 수집, 상품 연결은', 800], ['처음 보는 상품만', 400]], { tag: 'DIV' })), []); // 제목만
  const c = judgeWrap([blk([['첫 줄은 이만큼', 500], ['둘째 줄도 이만큼', 520], ['셋째 줄 이만큼', 480]], { tag: 'DIV', align: 'center' })]);
  assert.deepEqual(c.map((x) => [x.rule, x.level]), [['가운데 정렬', '경고']]);
});

test('PT-14 실측: 덱을 그려 줄을 나누고 위반을 낸다 — 같은 줄의 작은 글자는 한 줄로 센다', { skip: !findChrome() && 'Chrome 없음' }, async () => {
  const p = mk();
  // 렌더러는 검증 없이 그리므로 두 줄이 되도록 일부러 긴 제목을 쓴다
  p.slides[0].title = '담당자는 쿠팡 주문 한 건마다 같은 숫자를 엑셀과 송장과 정산표에 다시 적고 또 확인합니다';
  const html = renderSlides(p, mkctx()).replace('</h1>', ' <small style="font-size:16px">작게</small></h1>');
  const r = await measureHtml(html);
  const h1 = r.flatMap((s) => s.wrap).find((b) => b.tag === 'H1');
  assert.ok(h1, '여러 줄 제목을 찾지 못함');
  assert.ok(h1.lines.every((l) => l.w > 0));
  assert.ok(h1.lines.some((l) => l.t.includes('확인합니다') && l.t.includes('작게')), `작은 글자가 따로 한 줄로 잡혔다: ${JSON.stringify(h1.lines)}`);
  assert.equal(h1.lines.length, new Set(h1.lines.map((l) => l.t)).size);
});
