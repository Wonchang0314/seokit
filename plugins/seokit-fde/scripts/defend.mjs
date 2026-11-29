#!/usr/bin/env node
// 방어 연습 기록(.fde/defend-YYYYMMDD.json) 검증 + md 렌더.
//
//   node defend.mjs <defend.json> <out.md> --decisions <decisions.json> [--brief <brief.json>]
//
// 질문자는 둘: 고객 실무 책임자(업무 말로 "그래서 내 일이 어떻게 되나") · 선임 FDE(근거·경계·반증).
// 답은 학습자 문장이다. Claude 는 질문하고 판정할 뿐, 모범답안을 쓰지 않는다.

import fs from 'node:fs';

export const ROLES = ['고객 실무 책임자', '선임 FDE'];
export const MIN_ROUNDS = 6;
const filled = (v) => typeof v === 'string' && v.trim().length > 0;

export const finalVerdict = (r) => (r.retry?.verdict ?? r.verdict);

export function validateDefend(doc, decisions, brief) {
  const e = [];
  if (doc?.schema !== 'fde-defend/1') e.push(`schema 는 'fde-defend/1'`);
  if (!filled(doc?.practiceId)) e.push('practiceId 없음');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(doc?.date ?? '')) e.push('date 는 YYYY-MM-DD');
  const rounds = doc?.rounds ?? [];
  if (rounds.length < MIN_ROUNDS) e.push(`질문이 ${rounds.length}개 — 최소 ${MIN_ROUNDS}개`);
  for (const role of ROLES) {
    const n = rounds.filter((r) => r.role === role).length;
    if (n < 2) e.push(`${role} 질문이 ${n}개 — 역할마다 최소 2개`);
  }
  const dIds = new Set((decisions?.decisions ?? []).map((d) => d.id));
  const evIds = new Set((brief?.evidence ?? []).map((x) => x.id));
  rounds.forEach((r, i) => {
    const at = r?.id ?? `rounds[${i}]`;
    if (!ROLES.includes(r?.role)) e.push(`${at} role 은 ${ROLES.join('|')}`);
    if (!filled(r?.q)) e.push(`${at} 질문 없음`);
    if (!filled(r?.answer)) e.push(`${at} 학습자 답 없음 — 답은 학습자가 쓴다`);
    if (!['pass', 'weak'].includes(r?.verdict)) e.push(`${at} verdict 는 pass|weak`);
    if (r?.verdict === 'weak' && !filled(r?.missing)) e.push(`${at} weak 인데 무엇이 빠졌는지(missing) 없음`);
    if (r?.retry) {
      if (!filled(r.retry.answer)) e.push(`${at} 재답변 내용 없음`);
      if (!['pass', 'weak'].includes(r.retry.verdict)) e.push(`${at} retry.verdict 는 pass|weak`);
    }
    const t = r?.target ?? {};
    if (!t.decision && !t.evidence && !filled(t.topic)) e.push(`${at} target 없음 — 어느 결정·자료·주제를 겨냥한 질문인가`);
    if (t.decision && !dIds.has(t.decision)) e.push(`${at} 결정 기록에 없는 ${t.decision}`);
    if (t.evidence && brief && !evIds.has(t.evidence)) e.push(`${at} 요약에 없는 자료번호 ${t.evidence}`);
  });
  // 모든 결정이 한 번은 공격받아야 하고, 임시 결정은 고객 쪽에서도 물어야 한다(그 가정으로 업무가 어떻게 되나).
  for (const d of decisions?.decisions ?? []) {
    const hit = rounds.filter((r) => r.target?.decision === d.id);
    if (!hit.length) e.push(`${d.id} 를 겨냥한 질문이 없음`);
    if (d.status === 'provisional' && !hit.some((r) => r.role === '고객 실무 책임자')) e.push(`임시 결정 ${d.id} 를 고객 실무 책임자 입장에서 묻지 않음`);
  }
  const weak = rounds.filter((r) => finalVerdict(r) === 'weak');
  const actions = doc?.nextActions ?? [];
  if (weak.length && !actions.length) e.push(`끝까지 weak 인 답 ${weak.length}개 — nextActions(무엇을 보강하나)가 필요`);
  actions.forEach((a, i) => {
    if (!filled(a?.action) || !filled(a?.why)) e.push(`nextActions[${i}] action·why 필요`);
    if (a?.from && !rounds.some((r) => r.id === a.from)) e.push(`nextActions[${i}].from ${a.from} 질문이 없음`);
  });
  return e;
}

export function renderDefendMd(doc) {
  const rounds = doc.rounds;
  const pass = rounds.filter((r) => finalVerdict(r) === 'pass').length;
  const out = [];
  out.push(`# 방어 연습 — 실습 ${doc.practiceId} · ${doc.date}`, '');
  out.push(`> 질문자: ${ROLES.join(' · ')}. 답은 학습자 문장 그대로이며, 판정은 "질문에 자료번호·숫자·관찰 가능한 조건으로 직접 답했나" 기준이다.`, '');
  out.push(`**통과 ${pass} / ${rounds.length}**`, '');
  for (const role of ROLES) {
    out.push(`## ${role}`, '');
    for (const r of rounds.filter((x) => x.role === role)) {
      const tgt = [r.target?.decision, r.target?.evidence && `자료 ${r.target.evidence}`, r.target?.topic].filter(Boolean).join(' · ');
      out.push(`### ${r.id}. ${r.q}`, '', `- 겨냥: ${tgt}`, `- 답: ${r.answer}`, `- 판정: ${r.verdict === 'pass' ? '통과' : `보강 필요 — ${r.missing}`}`);
      if (r.retry) out.push(`- 재답변: ${r.retry.answer}`, `- 재판정: ${r.retry.verdict === 'pass' ? '통과' : `보강 필요${r.retry.missing ? ` — ${r.retry.missing}` : ''}`}`);
      out.push('');
    }
  }
  if (doc.nextActions?.length) {
    out.push('## 보강할 것', '');
    for (const a of doc.nextActions) out.push(`- [ ] ${a.action} — ${a.why}${a.from ? ` (${a.from})` : ''}`);
    out.push('');
  }
  return out.join('\n') + '\n';
}

function main() {
  const [inPath, outPath, ...rest] = process.argv.slice(2);
  if (!inPath || !outPath) {
    console.error('usage: defend.mjs <defend.json> <out.md> --decisions <decisions.json> [--brief <brief.json>]');
    process.exit(64);
  }
  const opt = (k) => {
    const i = rest.indexOf(`--${k}`);
    return i >= 0 ? JSON.parse(fs.readFileSync(rest[i + 1], 'utf8')) : null;
  };
  const doc = JSON.parse(fs.readFileSync(inPath, 'utf8'));
  const errors = validateDefend(doc, opt('decisions'), opt('brief'));
  if (errors.length) {
    console.error(`[방어 기록 미완] ${errors.length}건:`);
    for (const x of errors) console.error(`  - ${x}`);
    process.exit(1);
  }
  fs.writeFileSync(outPath, renderDefendMd(doc));
  console.log(`렌더 완료: ${outPath}`);
}

if (import.meta.url === `file://${process.argv[1]}`) main();
