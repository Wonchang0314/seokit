import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { parseAdr, validateAdrs, renderReadme, checkAdrDir, loadDecisions, template } from './adr.mjs';

const adr = (o = {}) => {
  const v = { n: '0001', status: '채택', replaces: '', partly: '', ...o };
  return `# ADR-${v.n}: 바꿀 수 없는 행만 보류한다

- 상태: ${v.status}
- 날짜: 2026-12-02
- 대체: ${v.replaces}
${v.partly ? `- 일부 대체: ${v.partly}\n` : ''}- 근거: oms.md#L12, 00002

## 맥락

엑셀에 틀린 행이 섞여 온다.

## 결정

선택: 그 행만 보류
> "개발 소요보다 이력이 남는게 더 중요해"

## 결과

- 좋은 점: 정상 주문은 멈추지 않는다
- 감수할 것: 보류 행을 따로 봐야 한다

## 검토한 대안

- 파일 전체 보류: 정상 주문까지 멈춘다

## 다시 볼 때

- 예상: 보류 행이 하루 10건 아래
- 확신: 보통
- 다시 볼 조건: 고객이 파일 단위 승인을 쓴다면
`;
};
const rec = (text, file = 'docs/adr/0001-a.md') => parseAdr(text, file);

test('ADR: 제목 번호·상태·사용자 문장·대안·다시 볼 조건을 읽고, 채운 기록은 통과', () => {
  const r = rec(adr());
  assert.equal(r.id, 'ADR-0001');
  assert.equal(r.title, '바꿀 수 없는 행만 보류한다');
  assert.equal(r.status, 'done');
  assert.equal(r.choice, '그 행만 보류');
  assert.equal(r.why, '개발 소요보다 이력이 남는게 더 중요해');
  assert.deepEqual(r.rejected, [{ option: '파일 전체 보류', why: '정상 주문까지 멈춘다' }]);
  assert.deepEqual(r.evidenceIds, ['oms.md#L12', '00002']);
  assert.equal(r.revisit, '고객이 파일 단위 승인을 쓴다면');
  assert.deepEqual(validateAdrs([r]), []);
});

test('ADR: 템플릿을 채우지 않으면 통과하지 않는다 (안내 문장은 빈칸으로 본다)', () => {
  const t = template({ id: 'ADR-0002', title: '빈 결정', date: '2026-12-02' });
  const e = validateAdrs([rec(t, 'docs/adr/0002-x.md')]).join('\n');
  for (const re of [/맥락 없음/, /선택: \.\.\./, /사용자 문장/, /검토한 대안 없음/, /다시 볼 조건/]) assert.match(e, re);
});

test('ADR: 확신은 높음·보통·낮음만, 상태는 정해진 낱말만', () => {
  assert.match(validateAdrs([rec(adr().replace('확신: 보통', '확신: 80%'))]).join(), /확신은/);
  assert.match(validateAdrs([rec(adr({ status: '확정' }))]).join(), /상태는/);
});

test('ADR: 결정이 바뀌면 새 기록이 "대체:" 로, 옛 기록은 상태 "대체됨(ADR-…)" 으로 서로 가리킨다', () => {
  const neu = rec(adr({ n: '0002', replaces: 'ADR-0001' }), 'docs/adr/0002-b.md');
  assert.match(validateAdrs([rec(adr()), neu]).join(), /대체됨\(ADR-0002\)/);
  const old = rec(adr({ status: '대체됨(ADR-0002)' }));
  assert.deepEqual(validateAdrs([old, neu]), []);
  assert.match(validateAdrs([old, rec(adr({ n: '0002' }), 'docs/adr/0002-b.md')]).join(), /대체: ADR-0001/);
});

test('ADR: 일부 대체도 양쪽이 가리키고, 대체된 옛 기록은 본문을 다시 검사하지 않는다', () => {
  const part = rec(adr({ n: '0003', partly: 'ADR-0001' }), 'docs/adr/0003-c.md');
  const old = rec(adr({ status: '일부 대체됨(ADR-0003)' }));
  assert.deepEqual(validateAdrs([old, part]), []);
  assert.equal(old.status, 'done', '일부 대체됨은 남은 부분이 유효하다');
  const gone = rec(adr({ status: '대체됨(ADR-0003)' }).replace(/## 검토한 대안[\s\S]*$/, ''));
  assert.deepEqual(validateAdrs([gone, rec(adr({ n: '0003', replaces: 'ADR-0001' }), 'docs/adr/0003-c.md')]), []);
});

test('ADR: 파일 번호와 제목 번호가 다르거나 번호가 겹치면 실패', () => {
  const e = validateAdrs([rec(adr(), 'docs/adr/0007-a.md'), rec(adr(), 'docs/adr/0001-b.md')]).join('\n');
  assert.match(e, /파일 번호와 제목 번호/);
  assert.match(e, /중복/);
});

test('ADR README: 표 위 글은 두고 표만 다시 쓰며, 표가 기록과 다르면 check 가 실패', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'adr-'));
  const d = path.join(dir, 'docs', 'adr');
  fs.mkdirSync(d, { recursive: true });
  fs.writeFileSync(path.join(d, '0001-a.md'), adr());
  assert.match(checkAdrDir(dir).join(), /README\.md 의 표가 기록과 다름/);
  const recs = [rec(adr())];
  const readme = renderReadme(recs, '# 우리 결정\n\n손으로 쓴 소개.\n\n| 번호 | 제목 | 상태 |\n|---|---|---|\n| 옛 줄 |\n');
  assert.match(readme, /^# 우리 결정\n\n손으로 쓴 소개\.\n\n\| 번호/);
  assert.match(readme, /\| \[0001\]\(0001-a\.md\) \| 바꿀 수 없는 행만 보류한다 \| 채택 \|/);
  assert.ok(!readme.includes('옛 줄'));
  fs.writeFileSync(path.join(d, 'README.md'), renderReadme(recs));
  assert.deepEqual(checkAdrDir(dir), []);
  fs.rmSync(dir, { recursive: true });
});

test('loadDecisions(pitch 입구): 유효한 결정만, 제안은 임시로 넘기고, docs/adr 가 없으면 옛 .fde/decisions.json', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'adr-'));
  fs.mkdirSync(path.join(dir, '.fde'));
  fs.writeFileSync(path.join(dir, '.fde', 'decisions.json'), JSON.stringify({ decisions: [{ id: 'D1', status: 'done', why: 'w' }] }));
  assert.deepEqual(loadDecisions(dir).decisions.map((x) => x.id), ['D1']);
  const d = path.join(dir, 'docs', 'adr');
  fs.mkdirSync(d, { recursive: true });
  fs.writeFileSync(path.join(d, '0001-a.md'), adr({ status: '대체됨(ADR-0002)' }));
  fs.writeFileSync(path.join(d, '0002-b.md'), adr({ n: '0002', replaces: 'ADR-0001' }));
  fs.writeFileSync(path.join(d, '0003-c.md'), adr({ n: '0003', status: '제안' }));
  fs.writeFileSync(path.join(d, '0004-d.md'), template({ id: 'ADR-0004', title: '쓰다 만', date: '2026-12-02' }));
  const ds = loadDecisions(dir).decisions;
  assert.deepEqual(ds.map((x) => x.id), ['ADR-0002', 'ADR-0003'], '대체된 기록·쓰다 만 기록은 넘기지 않는다');
  assert.equal(ds[0].why, '개발 소요보다 이력이 남는게 더 중요해');
  assert.equal(ds[0].question, '바꿀 수 없는 행만 보류한다');
  assert.deepEqual(ds[1].provisional, { assumeNow: '그 행만 보류', unblockBy: '고객이 파일 단위 승인을 쓴다면' });
  fs.rmSync(dir, { recursive: true });
});
