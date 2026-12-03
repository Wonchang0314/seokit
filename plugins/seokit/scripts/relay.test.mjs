import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import {
  SCHEMA_FILE,
  validateReviewResult,
  validateHandoffDoc,
  validateBrief,
  reviewPacket,
  upsertBlock,
  agentsBlock,
} from './relay.mjs';

const finding = (over = {}) => ({
  severity: '중대',
  file: 'src/returns.ts',
  line: 42,
  rule: 'M3-2',
  claim: '원주문이 없으면 환불액이 0으로 접수된다',
  failure: '주문번호가 틀린 반품 → 환불액 0원으로 접수 완료',
  evidence: 'findOrder 가 null 이면 amount 를 0 으로 둔다(42행)',
  ...over,
});
const result = (over = {}) => ({ schema: 'seokit-review/1', verdict: '고칠 것 있음', findings: [finding()], not_checked: [], ...over });

// ── 리뷰 결과(JSON) ──

test('리뷰 결과: 형식에 맞으면 오류 없음', () => {
  assert.deepEqual(validateReviewResult(result()), []);
});

test('리뷰 결과: 고장 시나리오가 비면 잡는다 — "이상해 보인다" 수준의 지적을 막는다', () => {
  const e = validateReviewResult(result({ findings: [finding({ failure: '' })] }));
  assert.ok(e.some((x) => x.includes('failure')), e.join('\n'));
});

test('리뷰 결과: 심각도 순서가 아니면 잡는다', () => {
  const e = validateReviewResult(result({ findings: [finding({ severity: '사소' }), finding({ severity: '중대' })] }));
  assert.ok(e.some((x) => x.includes('순서')), e.join('\n'));
});

test('리뷰 결과: 중대 지적이 있는데 통과라고 하면 잡는다', () => {
  const e = validateReviewResult(result({ verdict: '통과' }));
  assert.ok(e.some((x) => x.includes('통과')), e.join('\n'));
});

test('리뷰 결과: 정해지지 않은 칸·값을 잡는다', () => {
  const e = validateReviewResult({ ...result(), extra: 1, findings: [{ ...finding(), severity: 'high' }] });
  assert.ok(e.some((x) => x.includes('extra')), e.join('\n'));
  assert.ok(e.some((x) => x.includes('severity')), e.join('\n'));
});

test('리뷰 결과: 지적 없이 고칠 것 있음이면 잡는다', () => {
  const e = validateReviewResult(result({ findings: [] }));
  assert.ok(e.some((x) => x.includes('고칠 것 있음')), e.join('\n'));
});

test('스키마 파일: --output-schema 엄격 모드 조건(모든 칸 required, 추가 칸 금지)과 검사기의 값이 같다', () => {
  const s = JSON.parse(fs.readFileSync(SCHEMA_FILE, 'utf8'));
  const walk = (node) => {
    if (node.type === 'object') {
      assert.equal(node.additionalProperties, false);
      assert.deepEqual([...node.required].sort(), Object.keys(node.properties).sort());
      Object.values(node.properties).forEach(walk);
    }
    if (node.type === 'array') walk(node.items);
  };
  walk(s);
  assert.deepEqual(s.properties.findings.items.properties.severity.enum, ['중대', '보통', '사소']);
  assert.deepEqual(s.properties.verdict.enum, ['통과', '고칠 것 있음', '판단 못 함']);
});

// ── 넘김 문서·작업 끝 브리핑(md) ──

const HANDOFF = `# 넘김 — 반품 모듈 구현

## 목적
반품 접수 모듈을 스펙대로 구현한다.

## 끝난 모습
- spec.mjs tests 통과

## 지금 상태
- 없음

## 먼저 읽을 파일
1. FRAME.md

## 추천 스킬
- 없음

## 하지 말 것
- 자동 연결(D0001 에서 버림)
`;

test('넘김 문서: 여섯 칸이 순서대로 있으면 통과', () => {
  assert.deepEqual(validateHandoffDoc(HANDOFF), []);
});

test('넘김 문서: 칸이 빠지거나 순서가 바뀌면 잡는다', () => {
  assert.ok(validateHandoffDoc(HANDOFF.replace('## 하지 말 것', '## 기타')).some((x) => x.includes('하지 말 것')));
  const swapped = HANDOFF.replace('## 목적', '## TMP').replace('## 끝난 모습', '## 목적').replace('## TMP', '## 끝난 모습');
  assert.ok(validateHandoffDoc(swapped).some((x) => x.includes('순서')));
});

test('넘김 문서: 빈 칸은 잡고 "없음"은 허용한다', () => {
  assert.ok(validateHandoffDoc(HANDOFF.replace('- 없음\n\n## 먼저', '\n## 먼저')).some((x) => x.includes('지금 상태')));
});

const BRIEF = `## 한 줄 결과
반품 접수 시 원주문이 없으면 소명 대기열로 간다. 예: 주문번호 오타 → 대기열 1건.

## 스스로 정한 것과 가정
- 없음

## 증거
\`\`\`
tests 12 passed
\`\`\`

## 먼저 볼 곳
- src/returns.ts:42

## 하지 않은 것
- 없음

## 다음 한 걸음
- Claude 쪽 교차 리뷰
`;

test('작업 끝 브리핑: rules.md 의 여섯 칸이 순서대로 있으면 통과', () => {
  assert.deepEqual(validateBrief(BRIEF), []);
});

test('작업 끝 브리핑: 증거 칸이 비면 잡는다 — 돌리지 않은 검사를 통과라 하지 않게', () => {
  const e = validateBrief(BRIEF.replace(/## 증거\n[\s\S]*?(?=## 먼저 볼 곳)/, '## 증거\n\n'));
  assert.ok(e.some((x) => x.includes('증거')), e.join('\n'));
});

// ── 리뷰 꾸러미 ──

test('리뷰 꾸러미: FRAME·스펙·diff 만 담고, 쓴 쪽의 결론(HANDOFF·메모)은 담지 않는다', () => {
  const p = reviewPacket({
    frame: '# FRAME\n원칙 1: 잘못된 환불 방지가 처리 속도보다 우선',
    specs: [{ path: 'spec/module-3-returns.md', text: '| M3-2 | 원주문 없으면 대기열 |' }],
    diff: 'diff --git a/src/returns.ts b/src/returns.ts\n+amount = 0',
  });
  assert.match(p, /원칙 1/);
  assert.match(p, /M3-2/);
  assert.match(p, /\+amount = 0/);
  assert.match(p, /파일을 고치지 않는다/);
  assert.match(p, /seokit-review\/1/);
  assert.doesNotMatch(p, /HANDOFF/);
});

test('리뷰 꾸러미: diff 가 비면 만들지 않는다', () => {
  assert.throws(() => reviewPacket({ frame: '', specs: [], diff: '  \n' }), /diff/);
});

// ── AGENTS.md 블록 ──

test('AGENTS.md: 블록이 없으면 끝에 붙이고, 있으면 그 자리만 바꾸며, 두 번 돌려도 같다', () => {
  const block = agentsBlock({ rules: '# 규칙 A', contract: '# 계약 A' });
  const once = upsertBlock('# 우리 레포\n사람이 쓴 줄\n', block);
  assert.match(once, /사람이 쓴 줄/);
  assert.match(once, /규칙 A/);
  assert.equal(upsertBlock(once, block), once);
  const next = upsertBlock(once, agentsBlock({ rules: '# 규칙 B', contract: '# 계약 A' }));
  assert.match(next, /규칙 B/);
  assert.doesNotMatch(next, /규칙 A/);
  assert.match(next, /사람이 쓴 줄/);
});

test('AGENTS.md: 빈 파일에도 블록을 쓴다', () => {
  assert.match(upsertBlock('', agentsBlock({ rules: 'R', contract: 'C' })), /seokit:begin[\s\S]*R[\s\S]*C[\s\S]*seokit:end/);
});

test('CLI: 사용법 없이 부르면 64 로 끝난다', async () => {
  const { spawnSync } = await import('node:child_process');
  const r = spawnSync(process.execPath, [fileURLToPath(new URL('./relay.mjs', import.meta.url))]);
  assert.equal(r.status, 64);
});
