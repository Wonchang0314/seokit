import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { parseDecisionMd, validateRecords, toDecisionsJson, loadDecisions, template as decisionTemplate } from './decisions.mjs';
import { validateSpec, untestedRules, checkTests, markDone, doneOf, moduleStates, template as specTemplate } from './spec.mjs';
import { validateFrame, parseFrame, bumpFrame, template as frameTemplate } from './frame.mjs';
import { nextStep, collect } from './status.mjs';
import { validateHandoff, template as handoffTemplate, MAX_LINES } from './handoff.mjs';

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

test('모듈 완료: 규칙 ID 를 담은 테스트가 없는 규칙만 실패로 잡는다 (다른 모듈·본문 언급은 세지 않음)', () => {
  const tests = [{ file: 'app/src/m1.test.ts', text: "test('M1-1 바꿀 수 없는 행은 보류', () => {})" }];
  assert.deepEqual(untestedRules(spec(), 'spec/m1.md', tests), ['spec/m1.md 규칙 M1-2 의 테스트가 없음 — 테스트 이름에 M1-2 를 넣을 것']);
  tests.push({ file: 'tests/m1.mjs', text: '// M1-2 같은 주문은 건너뜀' });
  assert.deepEqual(untestedRules(spec(), 'spec/m1.md', tests), []);
});

test('모듈 완료: 과제 폴더에서 *.test.* 와 tests/ 아래 파일을 찾고, node_modules 는 보지 않는다', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fde-tests-'));
  const put = (f, t) => { fs.mkdirSync(path.dirname(path.join(dir, f)), { recursive: true }); fs.writeFileSync(path.join(dir, f), t); };
  put('spec/module-1-수집.md', spec());
  put('app/src/collect.test.ts', "it('M1-1', () => {})");
  put('node_modules/x/m.test.js', "it('M1-2', () => {})");
  assert.match(checkTests(dir).join('\n'), /M1-2 의 테스트가 없음/);
  put('tests/invariants.mjs', '// M1-2');
  assert.deepEqual(checkTests(dir), []);
});

// ---------- FRAME ----------
const frame = (over = {}) => {
  let t = frameTemplate('00023 반품환불', '2026-12-03 10:00')
    .replace('## 고객 문제\n<!-- 한 줄: [누가]는 [무엇]이 필요하다. 왜냐하면 [인사이트]. 아래에 근거 인용 2~3개 -->\n-\n- > (인터뷰 문장) — (출처 위치)',
      '## 고객 문제\n- 물류팀은 반품 건의 원주문을 바로 찾아야 한다. 왜냐하면 손으로 찾느라 환불이 3일 밀린다\n- > 반품 하나에 원주문 찾는 데 20분 — 인터뷰 2 p.3')
    .replace('## 대체할 업무 흐름\n<!-- 고객이 지금 손으로 하는 업무를 순서대로. 이 도구로 처음부터 끝까지 처리할 흐름. 모듈은 보통 이 단계들이다 -->\n1.', '## 대체할 업무 흐름\n1. 반품 접수\n2. 원주문 대조\n3. 환불')
    .replace('### 다룬다\n-', '### 다룬다\n- 반품 접수부터 환불까지')
    .replace('### 다루지 않는다\n<!-- 3~5개. 다루는 범위 안은 가짜·목업 없이 동작한다 -->\n-', '### 다루지 않는다\n- 교환')
    .replace('## 원칙\n<!-- 2~4개. "A 가 B 보다 우선" 꼴. 에이전트가 되돌릴 수 있는 코드 분기를 스스로 정할 때 쓰는 기준 -->\n-', `## 원칙\n- ${over.principle ?? '이력이 남는 것이 처리 속도보다 우선'}`);
  return t;
};

test('FRAME: 템플릿 그대로는 빈칸으로 실패하고, 칸을 채우면 통과', () => {
  const e = validateFrame(frameTemplate('x', '2026-12-03 10:00')).join('\n');
  for (const re of [/고객 문제 한 줄이 비어/, /근거 인용이 없음/, /대체할 업무 흐름" 이 비어/, /원칙" 이 비어/, /다룬다" 이 비어/, /다루지 않는다" 이 비어/]) assert.match(e, re);
  assert.deepEqual(validateFrame(frame()), []);
  assert.equal(parseFrame(frame()).problem, '물류팀은 반품 건의 원주문을 바로 찾아야 한다. 왜냐하면 손으로 찾느라 환불이 3일 밀린다');
});

test('FRAME: 포기하는 것이 없는 원칙은 실패', () => {
  assert.match(validateFrame(frame({ principle: '사용자 경험을 중시한다' })).join(), /포기하는 것이 없음/);
});

test('FRAME: bump 는 버전을 올리고 변경 기록 맨 위에 이유를 넣으며, 이유 없이는 올리지 않는다', () => {
  const out = bumpFrame(frame(), '원주문 없는 반품이 30% — 가정 바꿈', '2026-12-04 09:30');
  assert.equal(parseFrame(out).version, 2);
  assert.match(out, /## 변경 기록\n- v2 \(2026-12-04 09:30\) 원주문 없는 반품이 30%/);
  assert.deepEqual(validateFrame(out), []);
  assert.throws(() => bumpFrame(frame(), '', 'x'), /reason/);
});

// ---------- 모듈 루프 · 지휘자 ----------
test('모듈 완료 표시: 제목 아래에 넣고, 다시 표시하면 날짜만 바뀐다', () => {
  const once = markDone(spec(), '2026-12-03');
  assert.equal(doneOf(once), '2026-12-03');
  assert.deepEqual(validateSpec(once, 'spec/m1.md'), []);
  assert.equal(doneOf(markDone(once, '2026-12-04')), '2026-12-04');
  assert.equal((markDone(once, '2026-12-04').match(/완료:/g) ?? []).length, 1);
});

test('지휘자: FRAME → 스펙 → 테스트 → 리뷰 → 완료 순서로 다음 한 걸음이 바뀐다', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fde-status-'));
  const put = (f, t) => { fs.mkdirSync(path.dirname(path.join(dir, f)), { recursive: true }); fs.writeFileSync(path.join(dir, f), t); };
  assert.equal(collect(dir).next.skill, '/fde-frame');
  put('FRAME.md', frameTemplate('x', '2026-12-03 10:00'));
  assert.match(collect(dir).next.why, /FRAME 빈칸/);
  put('FRAME.md', frame());
  assert.equal(collect(dir).next.skill, '/fde-spec 1');
  put('spec/module-1-수집.md', spec());
  assert.equal(collect(dir).modules[0].stage, '구현');
  assert.match(collect(dir).next.why, /M1-1, M1-2/);
  put('app/src/collect.test.ts', "it('M1-1', () => {}); it('M1-2', () => {})");
  assert.equal(collect(dir).next.skill, 'typecheck·lint·test');
  put('spec/module-1-수집.md', markDone(spec(), '2026-12-03'));
  assert.equal(moduleStates(dir)[0].stage, '완료');
  assert.match(collect(dir).next.skill, /fde-report/);
  put('spec/module-1-수집.md', markDone(spec().replace('| M1-2 | 같은 주문은 건너뜀 | — |', '| M1-2 | 같은 주문은 건너뜀 | — |\n| M1-3 | 새 규칙 | — |').replace('C{M1-2 같은 주문?}', 'C{M1-2 같은 주문?} --> E{M1-3 ?}'), '2026-12-03'));
  const m = moduleStates(dir)[0];
  assert.equal(m.stage, '구현');
  assert.ok(m.reopened);
});

test('지휘자: 다음 한 걸음은 번호가 가장 작은 끝나지 않은 모듈', () => {
  const base = { frame: { exists: true, errors: [] } };
  const mod = (no, stage) => ({ no, name: `m${no}`, stage, untested: ['M9-1'], structure: ['x'], file: `spec/module-${no}-m.md` });
  assert.equal(nextStep({ ...base, modules: [mod(1, '완료'), mod(2, '합의'), mod(3, '구현')] }).skill, '/fde-spec 2');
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
