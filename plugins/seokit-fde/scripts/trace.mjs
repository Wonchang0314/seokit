#!/usr/bin/env node
// 추적표: 요구(DoD·근거·결정) → 모듈 → 코드 → 테스트 → 화면. .fde/trace.json → analysis.md
//
//   node trace.mjs <projectDir> [--no-run]
//     - 코드 경로·심볼·테스트 이름이 실제로 있는지 디스크에서 확인한다.
//     - 기본으로 테스트를 실제 실행(vp test, 없으면 node --test)해 행마다 통과/실패를 붙인다. 결과는 trace.json 의 run 에 남는다.
//     - 실패한 테스트는 숨기지 않는다: analysis.md 와 pitch 에 그대로 노출된다.

import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { loadDecisions } from './decisions.mjs';
import { specRuleIds } from './spec.mjs';

const readJson = (p) => JSON.parse(fs.readFileSync(p, 'utf8'));
const filled = (v) => typeof v === 'string' && v.trim().length > 0;

// TAP(vp test 의 tap-flat 또는 node --test) → { name: 'pass'|'fail'|'todo'|'skip' }
export function parseTap(text) {
  const out = {};
  for (const line of String(text).split('\n')) {
    const m = line.match(/^\s*(not ok|ok) \d+ - (.*?)(\s+#\s*(TODO|SKIP)\b.*)?$/i);
    if (!m) continue;
    // Vitest 는 "파일 > 이름 # time=1ms" 로 적는다. 추적표는 테스트 이름만 쓴다.
    const name = m[2].replace(/\s+#\s*time=\S+\s*$/, '').replace(/^\S+\.test\.\w+ > /, '').trim();
    const st = m[4] ? m[4].toLowerCase() : m[1] === 'ok' ? 'pass' : 'fail';
    // 같은 이름이 여러 번이면 실패를 우선한다
    if (out[name] !== 'fail') out[name] = st;
  }
  return out;
}

const splitTest = (t) => {
  const i = String(t).indexOf('::');
  return i < 0 ? [null, t] : [t.slice(0, i), t.slice(i + 2)];
};

// ctx: { brief, decisions, rules: Map<규칙ID, spec 파일>, read(rel) → string|null }
export function validateTrace(doc, ctx) {
  const e = [];
  const { brief, decisions, read } = ctx;
  if (doc?.schema !== 'fde-trace/1') e.push(`schema 는 'fde-trace/1'`);
  const rows = doc?.rows ?? [];
  if (!rows.length) e.push('rows 비어 있음');
  const evIds = new Set((brief?.evidence ?? []).map((x) => x.id));
  const dIds = new Set((decisions?.decisions ?? []).map((d) => d.id));
  const modNos = new Set((brief?.modules ?? []).map((m) => m.no));
  const dodNos = new Set((brief?.dod ?? []).map((d) => d.no));
  const seen = new Set();

  rows.forEach((r, i) => {
    const at = r?.id ?? `rows[${i}]`;
    if (!filled(r?.id)) e.push(`rows[${i}].id 없음`);
    else if (seen.has(r.id)) e.push(`${at} id 중복`);
    seen.add(r?.id);
    const req = r?.req ?? {};
    const reqKeys = ['dod', 'evidence', 'decision', 'rule'].filter((k) => req[k] != null);
    if (!reqKeys.length) e.push(`${at} req 없음 — dod·evidence·decision·rule 중 무엇을 만족시키나`);
    if (req.dod != null && !dodNos.has(req.dod)) e.push(`${at} 요약에 없는 DoD ${req.dod}`);
    if (req.evidence != null && !evIds.has(req.evidence)) e.push(`${at} 요약에 없는 자료번호 ${req.evidence}`);
    if (req.decision != null && !dIds.has(req.decision)) e.push(`${at} 결정 기록에 없는 ${req.decision}`);
    if (req.rule != null && !(ctx.rules ?? new Map()).has(req.rule)) e.push(`${at} 스펙 규칙 표에 없는 ${req.rule} — spec/module-N-*.md 의 규칙 표 첫 칸`);
    if (r?.module != null && !modNos.has(r.module)) e.push(`${at} 요약에 없는 모듈 ${r.module}`);

    const code = r?.code ?? [];
    if (!code.length) e.push(`${at} code 없음 — 어느 파일·함수가 이 요구를 구현하나`);
    for (const c of code) {
      const [file, sym] = String(c).split('#');
      const text = read(file);
      if (text == null) e.push(`${at} 코드 파일 없음: ${file}`);
      else if (sym && !new RegExp(`\\b${sym.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`).test(text)) e.push(`${at} ${file} 안에 ${sym} 없음`);
    }
    const tests = r?.tests ?? [];
    if (!tests.length && !filled(r?.noTestWhy)) e.push(`${at} tests 없음 — 테스트가 없으면 noTestWhy 에 이유`);
    for (const t of tests) {
      const [file, name] = splitTest(t);
      if (!file) { e.push(`${at} 테스트는 "파일::이름" 형식: ${t}`); continue; }
      const text = read(file);
      if (text == null) e.push(`${at} 테스트 파일 없음: ${file}`);
      else if (!text.includes(name.split(' ')[0])) e.push(`${at} ${file} 에 "${name}" 테스트 없음`);
    }
    if (req.dod != null || r?.module != null) {
      if (!filled(r?.screen?.route)) e.push(`${at} screen.route 없음 — 고객이 어느 화면에서 이걸 보나 (예: #/m2)`);
      if (!filled(r?.screen?.what)) e.push(`${at} screen.what 없음 — 그 화면에서 무엇을 보면 되나`);
    }
  });

  // 덮개 검사: DoD·모듈·judgment 결정이 하나도 빠지지 않아야 한다.
  for (const n of dodNos) if (!rows.some((r) => r.req?.dod === n)) e.push(`DoD ${n} 을 만족시키는 행이 없음`);
  for (const n of modNos) if (!rows.some((r) => r.module === n)) e.push(`모듈 ${n} 이 어느 행에도 없음`);
  for (const d of decisions?.decisions ?? []) {
    if (d.kind === 'judgment' && d.status === 'done' && !rows.some((r) => r.req?.decision === d.id)) e.push(`judgment 결정 ${d.id} 를 구현·검증하는 행이 없음`);
  }
  return e;
}

export function rowStatus(r, results) {
  if (!(r.tests ?? []).length) return 'untested';
  const st = r.tests.map((t) => results?.[splitTest(t)[1]] ?? 'missing');
  if (st.includes('fail') || st.includes('missing')) return 'fail';
  if (st.every((s) => s === 'pass')) return 'pass';
  return 'todo';
}

const ICON = { pass: '✅ 통과', fail: '❌ 실패', todo: '⏳ 보류', untested: '— 테스트 없음' };
const cell = (s) => String(s ?? '').replaceAll('|', '\\|').replaceAll('\n', ' ');

export function renderTraceMd(doc, ctx) {
  const { brief, decisions } = ctx;
  const results = doc.run?.results ?? {};
  const stats = { pass: 0, fail: 0, todo: 0, untested: 0 };
  for (const r of doc.rows) stats[rowStatus(r, results)]++;
  const dById = new Map((decisions?.decisions ?? []).map((d) => [d.id, d]));
  const reqLabel = (q) => [
    q.dod != null ? `DoD ${q.dod}` : null,
    q.evidence ? `자료 ${q.evidence}` : null,
    q.rule ? `규칙 ${q.rule}` : null,
    q.decision ? `${q.decision}${dById.get(q.decision)?.status === 'provisional' ? ' ⚠임시' : ''}` : null,
  ].filter(Boolean).join(' · ');
  const out = [];
  out.push(`# 추적 분석 — 실습 ${brief.meta.practiceId}`, '');
  out.push(`> 요구 → 모듈 → 코드 → 테스트 → 화면. 테스트 결과는 ${doc.run ? `\`${doc.run.at}\` 실제 실행(통과 ${doc.run.pass} · 실패 ${doc.run.fail})` : '**실행하지 않음**'} 기준.`, '');
  out.push(`| 행 | 통과 | 실패 | 보류 | 테스트 없음 |`, '|---|---|---|---|---|', `| ${doc.rows.length} | ${stats.pass} | ${stats.fail} | ${stats.todo} | ${stats.untested} |`, '');
  out.push('| ID | 요구 | 모듈 | 코드 | 테스트 | 화면 | 상태 |', '|---|---|---|---|---|---|---|');
  for (const r of doc.rows) {
    const mod = brief.modules.find((m) => m.no === r.module);
    out.push(`| ${r.id} | ${cell(reqLabel(r.req))} | ${mod ? `${mod.no}. ${cell(mod.name)}` : '—'} | ${r.code.map((c) => `\`${c}\``).join('<br>')} | ${(r.tests ?? []).map((t) => `\`${cell(t.split('::')[1])}\``).join('<br>') || cell(r.noTestWhy)} | ${r.screen ? `\`${r.screen.route}\` ${cell(r.screen.what)}` : '—'} | ${ICON[rowStatus(r, results)]} |`);
  }
  out.push('');
  const fails = doc.rows.filter((r) => rowStatus(r, results) === 'fail');
  if (fails.length) {
    out.push('## 실패·누락 — 숨기지 않는다', '');
    for (const r of fails) out.push(`- **${r.id}** ${reqLabel(r.req)}: ${(r.tests ?? []).filter((t) => (results[t.split('::')[1]] ?? 'missing') !== 'pass').map((t) => `\`${t.split('::')[1]}\` (${results[t.split('::')[1]] ?? '실행 결과에 없음'})`).join(', ')}`);
    out.push('');
  }
  const prov = (decisions?.decisions ?? []).filter((d) => d.status === 'provisional');
  if (prov.length) {
    out.push('## 임시 결정 위에 서 있는 구현', '');
    for (const d of prov) out.push(`- **${d.id}** ${d.question} — 지금 가정: ${d.provisional.assumeNow} (확정 조건: ${d.provisional.unblockBy})`);
    out.push('');
  }
  const notes = doc.rows.filter((r) => filled(r.note));
  if (notes.length) {
    out.push('## 구현 메모', '');
    for (const r of notes) out.push(`- ${r.id}: ${r.note}`);
    out.push('');
  }
  return out.join('\n') + '\n';
}

export function traceSummary(doc) {
  const results = doc.run?.results ?? {};
  const s = { rows: doc.rows.length, pass: 0, fail: 0, todo: 0, untested: 0, failing: [] };
  for (const r of doc.rows) {
    const st = rowStatus(r, results);
    s[st]++;
    if (st === 'fail') s.failing.push(r.id);
  }
  return s;
}

export function loadTraceCtx(dir) {
  const read = (rel) => {
    const p = path.join(dir, rel);
    return fs.existsSync(p) && fs.statSync(p).isFile() ? fs.readFileSync(p, 'utf8') : null;
  };
  const brief = readJson(path.join(dir, '.fde', 'brief.json'));
  const decisions = loadDecisions(dir, brief);
  return { brief, decisions, rules: specRuleIds(dir), read };
}

const readText = (p) => (fs.existsSync(p) ? fs.readFileSync(p, 'utf8') : '');

function runTests(dir, doc) {
  const files = [...new Set(doc.rows.flatMap((r) => (r.tests ?? []).map((t) => splitTest(t)[0])).filter(Boolean))];
  if (!files.length) return null;
  // 과제가 Vite+ 를 쓰면 그 프로젝트에 고정된 vp 로, 아니면 node --test 로 돌린다.
  const win = process.platform === 'win32';
  const vp = path.join(path.resolve(dir), 'node_modules', '.bin', win ? 'vp.cmd' : 'vp');
  const usesVp = /"vite-plus"\s*:/.test(readText(path.join(dir, 'package.json')));
  if (usesVp && !fs.existsSync(vp)) throw new Error('node_modules 에 vp 가 없음 — pnpm install 먼저 (테스트를 실행하지 않고 결과를 적지 않는다)');
  const [cmd, args] = usesVp ? [vp, ['test', '--reporter=tap-flat', ...files]] : [process.execPath, ['--test', '--test-reporter=tap', ...files]];
  const res = spawnSync(cmd, args, { cwd: path.resolve(dir), encoding: 'utf8', shell: usesVp && win });
  const results = parseTap(res.stdout);
  const vals = Object.values(results);
  return { at: new Date().toISOString(), cmd: `${usesVp ? 'vp test' : 'node --test'} ${files.join(' ')}`, pass: vals.filter((v) => v === 'pass').length, fail: vals.filter((v) => v === 'fail').length, results };
}

function main() {
  const [dir, ...rest] = process.argv.slice(2);
  if (!dir) {
    console.error('usage: trace.mjs <projectDir> [--no-run]');
    process.exit(64);
  }
  const tp = path.join(dir, '.fde', 'trace.json');
  if (!fs.existsSync(tp)) {
    console.error(`${tp} 없음 — fde-trace 스킬로 먼저 작성`);
    process.exit(1);
  }
  const doc = readJson(tp);
  const ctx = loadTraceCtx(dir);
  const errors = validateTrace(doc, ctx);
  if (errors.length) {
    console.error(`[추적 미완] ${errors.length}건:`);
    for (const x of errors) console.error(`  - ${x}`);
    process.exit(1);
  }
  if (!rest.includes('--no-run')) {
    doc.run = runTests(dir, doc);
    fs.writeFileSync(tp, JSON.stringify(doc, null, 2) + '\n');
  }
  fs.writeFileSync(path.join(dir, 'analysis.md'), renderTraceMd(doc, ctx));
  const s = traceSummary(doc);
  console.log(`렌더 완료: ${path.join(dir, 'analysis.md')}`);
  console.log(`rows=${s.rows} pass=${s.pass} fail=${s.fail} todo=${s.todo} untested=${s.untested}${s.failing.length ? ` failing=${s.failing.join(',')}` : ''}`);
}

if (import.meta.url === `file://${process.argv[1]}`) main();
