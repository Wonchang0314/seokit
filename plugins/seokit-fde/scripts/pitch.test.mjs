// fde-pitch/3 — 공통 프레임 · 5초 기준 · 자동 장 · 15장 상한 · CSV 계산 · 넘침 기록 테스트
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { validatePitch, buildDeck, renderSlides, splitVerbatim, checkPitch, skeleton, sha, BODY_SLIDE_MAX } from './pitch.mjs';
import { parseCsv, compute } from './pitch-data.mjs';
import { judgeFit } from './pitch-fit.mjs';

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
  schema: 'fde-pitch/3', title: 't', company: '예시', audience: '운영팀장',
  sources: { '00002': '운영팀 인터뷰 — 9채널 주문을 매일 6시간 손으로 합친다' },
  slides: [
    { kind: 'problem', title: '아침마다 6시간을 손으로 합친다', visual: num(), body: { text: '9채널 엑셀을 매일 취합', source: '00002' } },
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

test('옛 규격 fde-pitch/2 는 다시 쓰라는 안내와 함께 거부', () => {
  assert.match(errs(mk({ schema: 'fde-pitch/2' })), /fde-pitch\/3.*다시 작성/);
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

test('15장을 넘으면 대표 결정이 필요하고, 나머지는 부록에 빠짐없이 남고 본문에 외 N건이 뜬다', () => {
  const c = mkctx(Array.from({ length: 12 }, (_, i) => dec(`D${String(i + 1).padStart(4, '0')}`)));
  assert.match(errs(mk(), c), /featured/);
  const p = mk({ featured: ['D0001', 'D0002'] });
  assert.equal(errs(p, c), '');
  const d = buildDeck(p, c);
  assert.ok(d.body.length <= BODY_SLIDE_MAX);
  assert.equal(d.appendix.length, 10);
  assert.match(renderSlides(p, c), /외 10건/);
});

test('다 들어가는데 featured 로 결정을 부록에 숨기거나, 임시·없는 결정을 고르면 실패', () => {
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
  assert.match(renderSlides(p, mkctx()), /추정/);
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
  w('.fde/pitch-fit.json', { sha: sha(html), errors: ['3장 넘침'] });
  assert.match(chk(), /3장 넘침/);
  w('.fde/pitch-fit.json', { sha: sha(html), errors: [] });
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
