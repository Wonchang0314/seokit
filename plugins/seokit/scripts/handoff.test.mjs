import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validateHandoff, template, MAX_LINES } from './handoff.mjs';

// 결정 기록은 adr.mjs 의 parseAdr 결과 중 handoff 가 보는 칸만.
const live = (id) => ({ id, status: 'done', replacedBy: [] });
const replaced = (id, by) => ({ id, status: 'superseded', replacedBy: [by] });

const board = () => template('주문 취합', '2026-12-02 14:30')
  .replace('<!-- 한 줄에 작업 하나: 무엇 — 계획 파일 — 단계(설계|구현|확인) — 맡은 세션 -->\n-\n', '- 업로드 없애기 — plans/no-upload.md — 구현 — 메인\n')
  .replace('<!-- 새 세션이 바로 할 일 하나. 질문이면 질문 그대로 -->\n-\n', '- 반품 접수 화면에서 엑셀 칸 지우기\n')
  .replace('## 최근 결정\n<!-- id 와 제목만. 이유는 결정 기록에 -->\n- 없음', '## 최근 결정\n- ADR-0001 바꿀 수 없는 행만 보류');

test('HANDOFF: 짧은 게시판은 통과', () => {
  assert.deepEqual(validateHandoff(board(), { exists: () => true, records: [live('ADR-0001')] }), []);
});

test('HANDOFF: 너무 길거나, 사용자 문장 인용, 없는 파일, 대체된 결정, 빠진 절은 실패', () => {
  const long = board() + '\n> "사용자 문장"\n' + 'x\n'.repeat(MAX_LINES) + '가'.repeat(201) + '\n';
  const e = validateHandoff(long.replace('## 막힌 것', '## 막힌것'), {
    exists: (f) => f !== 'plans/no-upload.md', records: [replaced('ADR-0001', 'ADR-0009')],
  }).join('\n');
  for (const re of [/줄 > 60줄/, /자 > 200자/, /인용\(>\)/, /파일이 없음: plans\/no-upload\.md/, /대체된 결정 ADR-0001 — ADR-0009/, /"## 막힌 것" 절 없음/]) assert.match(e, re);
});

test("HANDOFF: '(ADR-0001 대체)' 처럼 대체 관계를 밝히는 언급은 허용하고, 없는 결정은 실패", () => {
  const recs = [replaced('ADR-0001', 'ADR-0002'), live('ADR-0002')];
  const ok = board().replace('- ADR-0001 바꿀 수 없는 행만 보류', '- ADR-0002 새 방식 (ADR-0001 대체)');
  assert.deepEqual(validateHandoff(ok, { exists: () => true, records: recs }), []);
  const bare = board().replace('- ADR-0001 바꿀 수 없는 행만 보류', '- ADR-0001 옛 방식');
  assert.match(validateHandoff(bare, { exists: () => true, records: recs }).join('\n'), /대체된 결정 ADR-0001/);
  const missing = board().replace('ADR-0001', 'ADR-0042');
  assert.match(validateHandoff(missing, { exists: () => true, records: recs }).join('\n'), /ADR-0042 가 docs\/adr\/ 에 없음/);
});

test('HANDOFF: 템플릿에는 FDE 칸(나침반·고객 확인 대기)이 없다', () => {
  const t = template('x', '2026-12-02 14:30');
  assert.ok(!/나침반|FRAME|고객 확인 대기|spec\//.test(t));
});
