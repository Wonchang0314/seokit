#!/usr/bin/env node
// 설계 결정 기록(.fde/decisions.json) 검증 + decisions.md 렌더 + 단계 상태 계산.
//
//   node decisions.mjs <decisions.json> <out.md> --brief <brief.json>
//     → 검증 실패: exit 1 + 빈칸 목록 / 통과: out.md 작성 후 "status=done|provisional" 출력
//
// 이 파일의 검사는 "구조"만 본다 (선택·근거 번호·버린 안 이유·반증 조건·검증 가능한 불변식이 있는가).
// 근거가 "좋은가"는 fde-decide 스킬의 반박 라운드(challenges)가 판단하고, 그 판정도 여기서 집계한다.

import fs from 'node:fs';

export const KINDS = ['judgment', 'policy', 'scope'];

const filled = (v) => typeof v === 'string' && v.trim().length > 0;

// 순수 함수. brief 는 자료번호 참조 검사용(없으면 생략).
export function validateDecisions(doc, brief) {
  const e = [];
  if (doc?.schema !== 'fde-decisions/1') e.push(`schema 는 'fde-decisions/1' 이어야 함`);
  const list = doc?.decisions ?? [];
  if (!list.length) e.push('decisions 가 비어 있음 — 갈림길이 하나도 없다면 과제를 다시 읽을 것');
  const ids = brief ? new Set((brief.evidence ?? []).map((x) => x.id)) : null;
  const seen = new Set();

  list.forEach((d, i) => {
    const at = `${d?.id ?? `decisions[${i}]`}`;
    if (!filled(d?.id)) e.push(`decisions[${i}].id 없음`);
    else if (seen.has(d.id)) e.push(`${at} id 중복`);
    seen.add(d?.id);
    if (!filled(d?.question)) e.push(`${at} 질문 없음`);
    if (!KINDS.includes(d?.kind)) e.push(`${at} kind 는 ${KINDS.join('|')}`);
    const labels = (d?.options ?? []).map((o) => o.label);
    if (labels.length < 2) e.push(`${at} 선택지가 2개 미만 — 비교 없는 결정은 결정이 아님`);

    if (d?.status === 'provisional') {
      // 임시 결정: 왜 지금 못 정하는지, 무엇이 오면 정하는지, 그동안 무엇을 가정하는지.
      if (!filled(d.provisional?.reason)) e.push(`${at} 임시 결정 사유 없음`);
      if (!filled(d.provisional?.unblockBy)) e.push(`${at} 임시 결정을 확정할 조건(누가·무엇) 없음`);
      if (!filled(d.provisional?.assumeNow)) e.push(`${at} 확정 전까지 적용할 가정 없음`);
      return;
    }
    if (d?.status !== 'done') e.push(`${at} status 는 done|provisional`);

    if (!labels.includes(d?.choice)) e.push(`${at} 선택(choice)이 선택지 중 하나가 아님`);
    if (!filled(d?.why)) e.push(`${at} 선택 이유(학습자 문장) 없음`);
    const ev = d?.evidenceIds ?? [];
    if (!ev.length) e.push(`${at} 근거 자료번호 없음 — 어느 인터뷰·자료에서 나온 판단인가`);
    if (ids) for (const id of ev) if (!ids.has(id)) e.push(`${at} 요약에 없는 자료번호 ${id}`);
    const rejected = new Map((d?.rejected ?? []).map((r) => [r.option, r.why]));
    for (const l of labels) {
      if (l !== d?.choice && !filled(rejected.get(l))) e.push(`${at} 버린 안 "${l}" 을 버린 이유 없음`);
    }
    if (!filled(d?.falsifier)) e.push(`${at} 반증 조건 없음 — 무엇이 확인되면 이 결정을 뒤집나`);
    if (d?.kind === 'judgment') {
      if (!filled(d?.invariant)) e.push(`${at} 불변식 없음 — 코드가 항상 지켜야 할 문장`);
      if (!filled(d?.verify)) e.push(`${at} 검증 방법 없음 — 어떤 입력으로 무엇을 확인하나`);
    }
    // 반박 라운드: 하나라도 weak 로 끝났으면 done 불가 (다시 쓰거나 provisional 로).
    const ch = d?.challenges ?? [];
    if (!ch.length) e.push(`${at} 반박 라운드 기록 없음 — fde-decide 의 질문을 거쳐야 함`);
    if (ch.length && ch.at(-1).verdict !== 'pass') e.push(`${at} 마지막 반박 판정이 '${ch.at(-1).verdict}' — 보강하거나 임시 결정으로`);
  });
  return e;
}

// decide 는 선택 단계라 decisions.json 이 없거나 쓰다 만 상태일 수 있다.
// 이후 단계는 빈칸 없이 완성된 결정만 쓴다. 완성된 임시 결정은 빠지지 않는다.
export function usableDecisions(doc, brief) {
  const decisions = (doc?.decisions ?? []).filter((d) => !validateDecisions({ schema: 'fde-decisions/1', decisions: [d] }, brief).length);
  return { ...doc, schema: 'fde-decisions/1', decisions };
}

export function loadDecisions(dir, brief) {
  const p = `${dir}/.fde/decisions.json`;
  return usableDecisions(fs.existsSync(p) ? JSON.parse(fs.readFileSync(p, 'utf8')) : null, brief);
}

export function decisionsStatus(doc) {
  return (doc.decisions ?? []).some((d) => d.status === 'provisional') ? 'provisional' : 'done';
}

const cell = (s) => String(s ?? '').replaceAll('|', '\\|').replaceAll('\n', ' ');

export function renderDecisionsMd(doc) {
  const out = [];
  const ds = doc.decisions;
  out.push(`# 설계 결정 기록 — 실습 ${doc.practiceId}`, '');
  out.push(`> 선택·이유·버린 안·반증 조건은 학습자가 직접 쓴 문장이다. 반박 라운드는 그 문장을 검증한 기록이다.`, '');
  out.push('| ID | 질문 | 선택 | 상태 | 근거 |', '|---|---|---|---|---|');
  for (const d of ds) {
    const st = d.status === 'provisional' ? '⚠ 임시 결정' : '확정';
    out.push(`| ${d.id} | ${cell(d.question)} | ${cell(d.choice ?? '—')} | ${st} | ${(d.evidenceIds ?? []).join(', ') || '—'} |`);
  }
  out.push('');
  for (const d of ds) {
    out.push(`## ${d.id}. ${d.question}`, '');
    out.push(`- 종류: ${d.kind}`, `- 선택지: ${d.options.map((o) => `**${o.label}**${o.note ? ` (${o.note})` : ''}`).join(' / ')}`);
    if (d.status === 'provisional') {
      out.push('', `> ⚠ **임시 결정** — ${d.provisional.reason}`, `> - 지금 적용할 가정: ${d.provisional.assumeNow}`, `> - 확정 조건: ${d.provisional.unblockBy}`, '');
      continue;
    }
    out.push(
      `- **선택: ${d.choice}**`,
      `- 이유: ${d.why}`,
      `- 근거 자료: ${d.evidenceIds.join(', ')}`,
      ...d.rejected.map((r) => `- 버린 안 「${r.option}」: ${r.why}`),
      `- 뒤집는 조건: ${d.falsifier}`,
    );
    if (d.invariant) out.push(`- 불변식: ${d.invariant}`);
    if (d.verify) out.push(`- 검증: ${d.verify}`);
    if (d.challenges?.length) {
      out.push('', '<details><summary>반박 라운드</summary>', '');
      d.challenges.forEach((c, i) => out.push(`${i + 1}. **Q.** ${c.q}`, `   **A.** ${c.answer}`, `   → ${c.verdict === 'pass' ? '통과' : '보강 필요'}${c.note ? ` — ${c.note}` : ''}`));
      out.push('', '</details>');
    }
    out.push('');
  }
  return out.join('\n') + '\n';
}

function main() {
  const [inPath, outPath, ...rest] = process.argv.slice(2);
  if (!inPath || !outPath) {
    console.error('usage: decisions.mjs <decisions.json> <out.md> [--brief <brief.json>]');
    process.exit(64);
  }
  const doc = JSON.parse(fs.readFileSync(inPath, 'utf8'));
  const bi = rest.indexOf('--brief');
  const brief = bi >= 0 ? JSON.parse(fs.readFileSync(rest[bi + 1], 'utf8')) : null;
  const errors = validateDecisions(doc, brief);
  if (errors.length) {
    console.error(`[결정 기록 미완] ${errors.length}건 — 학습자에게 이 칸들을 물어 채울 것:`);
    for (const x of errors) console.error(`  - ${x}`);
    process.exit(1);
  }
  fs.writeFileSync(outPath, renderDecisionsMd(doc));
  console.log(`렌더 완료: ${outPath}`);
  console.log(`status=${decisionsStatus(doc)}`);
}

if (import.meta.url === `file://${process.argv[1]}`) main();
