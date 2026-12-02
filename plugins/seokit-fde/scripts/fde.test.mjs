import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { validateBrief } from './render.mjs';
import { parseDecisionMd, validateRecords, toDecisionsJson, loadDecisions, template as decisionTemplate } from './decisions.mjs';
import { validateSpec, template as specTemplate } from './spec.mjs';
import { validateHandoff, template as handoffTemplate, MAX_LINES } from './handoff.mjs';

test('brief: 모듈이 없는 근거 번호를 가리키면 실패', () => {
  const e = validateBrief({ schema: 'fde-brief/1', evidence: [{ id: '00001', fact: 'a', source: 'b' }], modules: [{ no: 1, name: 'm', plain: 'p', logic: 'l', evidenceIds: ['00007'] }] });
  assert.match(e.join(), /없는 자료번호 00007/);
});

// ---------- 결정 기록 (decisions/*.md) ----------
const md = (over = {}) => {
  const o = { id: 'D0001', status: '확정', kind: 'judgment', evidence: 'oms.md#L12, 00002', supersedes: '', superseded_by: '', ...over };
  return `---
id: ${o.id}
status: ${o.status}            # 확정 | 임시 | 대체됨
kind: ${o.kind}
module: M1
date: 2026-12-02
evidence: ${o.evidence}
supersedes: ${o.supersedes}
superseded_by: ${o.superseded_by}
---
# 바꿀 수 없는 행만 보류한다

## 맥락
엑셀에 틀린 행이 섞여 온다.

## 결정
선택: 그 행만 보류
> "개발 소요보다 이력이 남는게 더 중요해"

## 버린 안
- 파일 전체 보류: 정상 주문까지 멈춘다

## 뒤집는 조건 (선택)
고객이 파일 단위 승인을 쓴다면

## 불변식
틀린 행이 있어도 정상 행은 등록된다

## 검증
정상 2행 + 빈 상품명 1행 → 등록 2, 보류 1
`;
};
const rec = (text, file = 'decisions/0001-a.md') => parseDecisionMd(text, file).rec;

test('결정 md: 사용자 문장·선택·버린 안·근거를 읽고, # 뒤 주석과 경로의 #L 은 구분한다', () => {
  const r = rec(md());
  assert.equal(r.status, 'done');
  assert.equal(r.choice, '그 행만 보류');
  assert.equal(r.why, '개발 소요보다 이력이 남는게 더 중요해');
  assert.deepEqual(r.evidenceIds, ['oms.md#L12', '00002']);
  assert.deepEqual(r.options.map((o) => o.label), ['그 행만 보류', '파일 전체 보류']);
  assert.equal(r.falsifier, '고객이 파일 단위 승인을 쓴다면');
  assert.deepEqual(validateRecords([r]), []);
});

test('결정 md: 템플릿을 채우지 않으면 통과하지 않는다 (안내 문장은 빈칸으로 본다)', () => {
  const t = decisionTemplate({ id: 'D0002', title: '빈 결정', kind: 'judgment', date: '2026-12-02' });
  const e = validateRecords([rec(t, 'decisions/0002-x.md')]).join('\n');
  for (const re of [/맥락 없음/, /선택: \.\.\./, /사용자 문장/, /버린 안 없음/, /evidence 없음/, /불변식 없음/, /검증 없음/]) assert.match(e, re);
});

test('결정 md: 임시 결정은 이유·지금 가정·확정 조건이 필요하고, 빈 줄이 다음 줄을 끌어오지 않는다', () => {
  const t = decisionTemplate({ id: 'D0003', title: '임시', status: '임시', date: '2026-12-02' }).replace('<!-- 1~3문장', '고객 답 대기 <!--');
  const r = rec(t, 'decisions/0003-x.md');
  assert.equal(r.status, 'provisional');
  assert.equal(r.provisional.reason, '');
  assert.match(validateRecords([r]).join(), /임시인 이유 없음/);
  const ok = rec(t.replace('- 임시인 이유:', '- 임시인 이유: 고객 답 없음').replace('- 지금 가정:', '- 지금 가정: 입금확인만').replace('- 확정하려면:', '- 확정하려면: CS팀 회신'), 'decisions/0003-x.md');
  assert.deepEqual(validateRecords([ok]), []);
  assert.equal(toDecisionsJson([ok]).decisions[0].provisional.assumeNow, '입금확인만');
});

test('결정 md: 뒤집힌 결정은 지우지 않고 대체됨 — 양쪽이 서로 가리켜야 하고, 생성물에서는 빠진다', () => {
  const old = rec(md({ status: '확정' }));
  const neu = rec(md({ id: 'D0002', supersedes: 'D0001' }), 'decisions/0002-b.md');
  assert.match(validateRecords([old, neu]).join(), /status: 대체됨, superseded_by: D0002/);
  const old2 = rec(md({ status: '대체됨', superseded_by: 'D0002' }));
  assert.deepEqual(validateRecords([old2, neu]), []);
  assert.deepEqual(toDecisionsJson([old2, neu]).decisions.map((d) => d.id), ['D0002']);
});

test('결정 md: 파일 번호와 id 가 다르거나 id 가 겹치면 실패', () => {
  const e = validateRecords([rec(md(), 'decisions/0007-a.md'), rec(md(), 'decisions/0001-b.md')]).join('\n');
  assert.match(e, /파일 번호와 id/);
  assert.match(e, /중복/);
});

test('loadDecisions: decisions/ 가 있으면 md 를, 없으면 옛 .fde/decisions.json 을 읽는다', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fde-'));
  fs.mkdirSync(path.join(dir, '.fde'));
  fs.writeFileSync(path.join(dir, '.fde', 'decisions.json'), JSON.stringify({ decisions: [{ id: 'D1', status: 'done', why: 'w' }] }));
  assert.deepEqual(loadDecisions(dir).decisions.map((d) => d.id), ['D1']);
  fs.mkdirSync(path.join(dir, 'decisions'));
  fs.writeFileSync(path.join(dir, 'decisions', '0001-a.md'), md());
  fs.writeFileSync(path.join(dir, 'decisions', '0002-b.md'), decisionTemplate({ id: 'D0002', title: '쓰다 만', date: '2026-12-02' }));
  const ds = loadDecisions(dir).decisions;
  assert.deepEqual(ds.map((d) => d.id), ['D0001'], '쓰다 만 기록은 이후 단계에 넘기지 않는다');
  assert.equal(ds[0].why, '개발 소요보다 이력이 남는게 더 중요해');
});

// ---------- 스펙 ----------
const spec = (flow = 'B{M1-1 바꿀 수 있나?} --> C{M1-2 같은 주문?}') => `# 모듈 1 수집

## 1. 목적 (12/2)
수집한 주문을 표준 주문으로.

## 규칙
| ID | 규칙 | 결정 |
|---|---|---|
| M1-1 | 바꿀 수 없는 행만 보류 | D0001 |
| M1-2 | 같은 주문은 건너뜀 | — |

M2-1 은 다른 모듈 규칙이라 정의로 보지 않는다.

## 흐름
\`\`\`mermaid
flowchart TD
  A --> ${flow}
\`\`\`
`;

test('스펙: 규칙 표의 ID 가 모두 흐름도에 있으면 통과', () => {
  assert.deepEqual(validateSpec(spec(), 'spec/m1.md', [rec(md())]), []);
});

test('스펙: 그림에 없는 규칙, 표에 없는 그림 분기, 그림 없음, 대체된 결정 참조는 실패', () => {
  const e = validateSpec(spec('B{M1-1 ?} --> C{M1-9 ?}'), 'spec/m1.md', [rec(md({ status: '대체됨', superseded_by: 'D0002' }))]).join('\n');
  for (const re of [/M1-2 이 흐름도에 없음/, /M1-9 가 규칙 표에 없음/, /대체된 결정 D0001.*D0002/]) assert.match(e, re);
  assert.match(validateSpec('# x\n## 목적\na\n## 규칙\n| M1-1 | a |\n## 흐름\n그림 없음\n', 'spec/x.md').join(), /mermaid 그림 없음/);
});

test('스펙: 템플릿은 그대로 검사를 통과하는 모양이다', () => {
  assert.deepEqual(validateSpec(specTemplate(3, '발주'), 'spec/module-3-발주.md'), []);
});

// ---------- HANDOFF ----------
const board = () => handoffTemplate('00023', '2026-12-02 14:30')
  .replace('<!-- 한 줄에 작업 하나: 무엇 — 계획 파일 — 단계(설계|구현|확인) — 맡은 세션 -->\n-\n', '- 업로드 없애기 — plans/no-upload.md — 구현 — 메인\n')
  .replace('<!-- 새 세션이 바로 할 일 하나. 질문이면 질문 그대로 -->\n-\n', '- 모듈 5 반품 접수 화면에서 엑셀 칸 지우기\n')
  .replace('## 최근 결정\n<!-- id 와 제목만. 이유는 결정 기록에 -->\n- 없음', '## 최근 결정\n- D0001 바꿀 수 없는 행만 보류');

test('HANDOFF: 짧은 게시판은 통과', () => {
  assert.deepEqual(validateHandoff(board(), { exists: () => true, records: [rec(md())] }), []);
});

test('HANDOFF: 너무 길거나, 사용자 문장 인용, 없는 파일, 대체된 결정, 빠진 절은 실패', () => {
  const long = board() + '\n> "사용자 문장"\n' + 'x\n'.repeat(MAX_LINES) + '가'.repeat(201) + '\n';
  const e = validateHandoff(long.replace('## 막힌 것', '## 막힌것'), {
    exists: (f) => f !== 'plans/no-upload.md', records: [rec(md({ status: '대체됨', superseded_by: 'D0009' }))],
  }).join('\n');
  for (const re of [/줄 > 60줄/, /자 > 200자/, /인용\(>\)/, /파일이 없음: plans\/no-upload\.md/, /대체된 결정 D0001/, /"## 막힌 것" 절 없음/]) assert.match(e, re);
});

test("HANDOFF: '(D0001 대체)' 처럼 대체 관계를 밝히는 언급은 허용", () => {
  const recs = [rec(md({ status: '대체됨', superseded_by: 'D0002' })), rec(md({ id: 'D0002', supersedes: 'D0001' }), 'decisions/0002-x.md')];
  const ok = board().replace('- D0001 바꿀 수 없는 행만 보류', '- D0002 새 방식 (D0001 대체)');
  assert.deepEqual(validateHandoff(ok, { exists: () => true, records: recs }), []);
  const bare = board().replace('- D0001 바꿀 수 없는 행만 보류', '- D0001 옛 방식');
  assert.match(validateHandoff(bare, { exists: () => true, records: recs }).join('\n'), /대체된 결정 D0001/);
});

// ---------- brief 원본 대조 ----------
const minimalBrief = (over = {}) => ({
  schema: 'fde-brief/1', meta: { practiceId: '00022', company: 'c', title: 't', oneLiner: 'o' },
  story: { situation: 's', problem: 'p', goal: 'g', whyHard: ['w'] }, glossary: [{ term: 't', plain: 'p' }],
  evidence: [{ id: '00001', fact: 'f', source: 's' }], modules: [{ no: 1, name: 'm', plain: 'p', logic: 'l' }],
  dod: [{ no: 1, text: 't', howToCheck: 'h' }], decision: { question: 'q', options: [{ label: 'a' }] },
  openQuestions: [{ q: 'q', whyNow: 'w', hold: 'h' }],
  sources: [{ kind: 'file', label: 'l', location: 'x', status: '미확인', whyRead: 'w' }], ...over,
});

test('원천 자료를 하나도 안 읽었으면 원본 대조 없이 통과 (00017 하위 호환)', () => {
  assert.deepEqual(validateBrief(minimalBrief()), []);
});

test("'확인' 자료가 있으면 근거마다 verdict 와 refs 가 필수", () => {
  const read = [{ kind: 'file', label: 'l', location: 'x', status: '확인', whyRead: 'w' }];
  assert.match(validateBrief(minimalBrief({ sources: read })).join(), /verdict 없음/);
  const noRefs = minimalBrief({ sources: read, evidence: [{ id: '00001', fact: 'f', source: 's', verdict: '원본 일치' }] });
  assert.match(validateBrief(noRefs).join(), /refs 없음/);
  const ok = minimalBrief({ sources: read, evidence: [{ id: '00001', fact: 'f', source: 's', verdict: '원본 일치', refs: [{ file: 'a.md', loc: 'L10' }] }] });
  assert.deepEqual(validateBrief(ok), []);
});

test('읽은 자료 없이 conflicts 를 쓰면 실패', () => {
  const b = minimalBrief({ conflicts: [{ topic: 't', mdSays: 'a', sourceSays: 'b', file: 'f', loc: 'L1', impact: 'i' }] });
  assert.match(validateBrief(b).join(), /읽은 자료만/);
});
