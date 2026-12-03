#!/usr/bin/env node
// 다른 모델(Codex 등)과 주고받기 — 내용은 모델이, 모양은 이 스크립트가 정한다.
// 형식 계약: references/agent-output.md · 리뷰 결과 스키마: references/review.schema.json
// 띄우고 전달하는 일은 Paseo(paseo run / send / wait)가 한다. 이 스크립트는 무엇을 건네고 무엇을 받을지만 맡는다.
//
//   node relay.mjs packet review <projectDir> [--base <ref>] [--module N] [--out <file>]
//        → 리뷰 꾸러미(FRAME · 스펙 · diff 만, 쓴 쪽의 결론은 넣지 않음)를 쓰고 경로 출력
//   node relay.mjs check review|handoff|brief <file>   → 형식 검사. 실패 exit 1
//   node relay.mjs agents <projectDir> [--check]       → AGENTS.md 의 seokit 블록(rules.md + 형식 계약) 갱신/검사
//   node relay.mjs schema                              → 리뷰 결과 스키마 경로 출력(paseo run --output-schema 용)

import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
export const SCHEMA_FILE = path.join(ROOT, 'references', 'review.schema.json');
export const CONTRACT_FILE = path.join(ROOT, 'references', 'agent-output.md');
export const RULES_FILE = path.join(ROOT, 'rules.md');
export const REVIEW_SCHEMA = 'seokit-review/1';

const SEVERITIES = ['중대', '보통', '사소'];
const VERDICTS = ['통과', '고칠 것 있음', '판단 못 함'];
const FINDING_KEYS = ['severity', 'file', 'line', 'rule', 'claim', 'failure', 'evidence'];
const RESULT_KEYS = ['schema', 'verdict', 'findings', 'not_checked'];
export const HANDOFF_HEADINGS = ['목적', '끝난 모습', '지금 상태', '먼저 읽을 파일', '추천 스킬', '하지 말 것'];
export const BRIEF_HEADINGS = ['한 줄 결과', '스스로 정한 것과 가정', '증거', '먼저 볼 곳', '하지 않은 것', '다음 한 걸음'];

// ── 1. 리뷰 결과 ──

function keysError(obj, allowed, where) {
  const e = [];
  for (const k of Object.keys(obj)) if (!allowed.includes(k)) e.push(`${where}: 정해지지 않은 칸 "${k}"`);
  for (const k of allowed) if (!(k in obj)) e.push(`${where}: "${k}" 칸 없음`);
  return e;
}

export function validateReviewResult(r) {
  if (!r || typeof r !== 'object' || Array.isArray(r)) return ['JSON 객체가 아님'];
  const e = keysError(r, RESULT_KEYS, '결과');
  if (r.schema !== REVIEW_SCHEMA) e.push(`schema 가 "${REVIEW_SCHEMA}" 가 아님`);
  if (!VERDICTS.includes(r.verdict)) e.push(`verdict "${r.verdict}" — ${VERDICTS.join(' | ')} 중 하나`);
  if (!Array.isArray(r.not_checked) || r.not_checked.some((x) => typeof x !== 'string')) e.push('not_checked 는 문자열 배열');
  if (!Array.isArray(r.findings)) return [...e, 'findings 는 배열'];

  r.findings.forEach((f, i) => {
    const at = `findings[${i}]`;
    if (!f || typeof f !== 'object') return e.push(`${at}: 객체가 아님`);
    e.push(...keysError(f, FINDING_KEYS, at));
    if (!SEVERITIES.includes(f.severity)) e.push(`${at}.severity "${f.severity}" — ${SEVERITIES.join(' | ')} 중 하나`);
    if (!Number.isInteger(f.line) || f.line < 0) e.push(`${at}.line 은 0 이상 정수`);
    for (const k of ['file', 'claim', 'failure', 'evidence']) {
      if (typeof f[k] !== 'string' || !f[k].trim()) e.push(`${at}.${k} 가 비어 있음${k === 'failure' ? ' — 입력·상태 → 잘못된 결과를 못 쓰면 not_checked 로' : ''}`);
    }
    if (typeof f.rule !== 'string') e.push(`${at}.rule 은 문자열(없으면 "")`);
    if (typeof f.claim === 'string' && [...f.claim].length > 60) e.push(`${at}.claim ${[...f.claim].length}자 > 60자`);
  });

  const ranks = r.findings.map((f) => SEVERITIES.indexOf(f?.severity));
  if (ranks.some((x, i) => i > 0 && x >= 0 && ranks[i - 1] > x)) e.push('findings 가 심각도 순서(중대 → 보통 → 사소)가 아님');
  if (r.verdict === '통과' && r.findings.some((f) => f?.severity === '중대')) e.push('중대 지적이 있는데 verdict 가 통과');
  if (r.verdict === '고칠 것 있음' && r.findings.length === 0) e.push('지적이 없는데 verdict 가 고칠 것 있음');
  return e;
}

// ── 2·3. md 여섯 칸 ──

function sections(text) {
  const body = text.replace(/<!--[\s\S]*?-->/g, '').replace(/```[\s\S]*?```/g, (m) => m.replace(/^#/gm, '\\#'));
  const out = [];
  let cur = null;
  for (const line of body.split('\n')) {
    const h = /^##\s+(.+?)\s*$/.exec(line);
    if (h) out.push((cur = { name: h[1], lines: [] }));
    else if (cur) cur.lines.push(line);
  }
  return out.map((s) => ({ name: s.name, empty: !s.lines.some((l) => l.trim()) }));
}

function validateHeadings(text, required, label) {
  const e = [];
  const found = sections(text);
  const names = found.map((s) => s.name);
  for (const h of required) if (!names.includes(h)) e.push(`${label}: "## ${h}" 절 없음`);
  for (const n of names) if (!required.includes(n)) e.push(`${label}: 정해지지 않은 절 "## ${n}" — 형식 계약에 없는 칸을 만들지 않는다`);
  const order = names.filter((n) => required.includes(n)).map((n) => required.indexOf(n));
  if (order.some((x, i) => i > 0 && order[i - 1] > x)) e.push(`${label}: 절 순서가 다름 — ${required.join(' → ')}`);
  for (const s of found) if (required.includes(s.name) && s.empty) e.push(`${label}: "## ${s.name}" 이 비어 있음 — 없으면 "- 없음"`);
  return e;
}

export const validateHandoffDoc = (text) => validateHeadings(text, HANDOFF_HEADINGS, '넘김 문서');
export const validateBrief = (text) => validateHeadings(text, BRIEF_HEADINGS, '작업 끝 브리핑');

// ── 리뷰 꾸러미 ──
// 맥락 없는 리뷰어에게 건넬 것만 담는다. 만든 쪽의 결론·진행 기록은 넣지 않는다(확인 편향을 막는다).

export function reviewPacket({ frame = '', specs = [], diff = '' }) {
  if (!diff.trim()) throw new Error('diff 가 비어 있음 — 볼 변경이 없다 (--base 를 확인)');
  const specText = specs.length
    ? specs.map((s) => `### ${s.path}\n\n${s.text.trim()}`).join('\n\n')
    : '(없음 — 규칙 ID 대신 FRAME 원칙과 코드 자체로 판단한다)';
  return `# 리뷰 꾸러미 — 이 변경과 아래 기준만 받는다

## 당신의 일
- 아래 diff 를 처음 보는 리뷰어로서 본다. 만든 사람의 설명은 일부러 주지 않았다.
- 판단 기준은 이 꾸러미의 FRAME(원칙·범위)과 스펙(규칙 ID)뿐이다. 레포의 다른 파일은 근거를 확인하려고 읽어도 된다.
- 파일을 고치지 않는다. 만들거나 지우지도 않는다. 고칠 방법은 쓰지 않고 무엇이 틀렸는지만 쓴다.
- 결과는 JSON ${REVIEW_SCHEMA} 하나로만 낸다(형식 계약 references/agent-output.md §1, AGENTS.md 의 seokit 블록).
  - 지적마다 failure(구체적 입력·상태 → 잘못된 결과)를 쓴다. 쓰지 못하면 지적하지 말고 not_checked 에 쓴다.
  - 심각도 순서: 중대 → 보통 → 사소. 중대가 있으면 verdict 는 통과가 아니다.

## FRAME
${frame.trim() || '(없음)'}

## 스펙
${specText}

## 변경 (diff)
\`\`\`diff
${diff.trim()}
\`\`\`
`;
}

function gitDiff(dir, base) {
  const run = (args) => execFileSync('git', ['-C', dir, ...args], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  let out = run(['diff', base, '--']);
  // 새로 만든(추적 안 된) 파일도 변경이다. .fde/ 는 생성물(지난 꾸러미 포함)이라 뺀다.
  const untracked = run(['ls-files', '--others', '--exclude-standard']).split('\n').filter((f) => f && !f.startsWith('.fde/'));
  for (const f of untracked) {
    try {
      execFileSync('git', ['-C', dir, 'diff', '--no-index', '--', '/dev/null', f], { encoding: 'utf8' });
    } catch (err) {
      out += err.stdout ?? ''; // --no-index 는 차이가 있으면 exit 1
    }
  }
  return out;
}

function readSpecs(dir, mod) {
  const sdir = path.join(dir, 'spec');
  if (!fs.existsSync(sdir)) return [];
  return fs
    .readdirSync(sdir)
    .filter((f) => /^module-\d+.*\.md$/.test(f) && (mod == null || f.startsWith(`module-${mod}-`)))
    .sort()
    .map((f) => ({ path: `spec/${f}`, text: fs.readFileSync(path.join(sdir, f), 'utf8') }));
}

// ── AGENTS.md (Codex 가 매 세션 읽는 파일) ──

const BEGIN = '<!-- seokit:begin';
const END = '<!-- seokit:end -->';

export function agentsBlock({ rules, contract }) {
  return `${BEGIN} — relay.mjs agents 가 생성. 여기를 고치지 말고 seokit 의 rules.md · references/agent-output.md 를 고친다 -->
# seokit 작업 규칙

이 블록은 Claude 세션에 들어가는 규칙과 같은 내용이다. 두 모델이 같은 규칙과 같은 산출물 형식을 쓰기 위해 둔다.
\`/fde\` 같은 슬래시 명령은 Claude 쪽 도구다. 명령 대신 같은 이름의 파일(FRAME.md · spec/ · decisions/ · HANDOFF.md)을 직접 읽는다.

${rules.trim()}

${contract.trim()}
${END}`;
}

export function upsertBlock(existing, block) {
  const re = new RegExp(`${BEGIN.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}[\\s\\S]*?${END}`);
  if (re.test(existing)) return existing.replace(re, () => block);
  const head = existing.replace(/\s*$/, '');
  return `${head ? `${head}\n\n` : ''}${block}\n`;
}

// ── CLI ──

function opt(argv, k) {
  const i = argv.indexOf(`--${k}`);
  return i >= 0 ? argv[i + 1] : undefined;
}

function usage() {
  console.error(`usage:
  relay.mjs packet review <projectDir> [--base <ref>] [--module N] [--out <file>]
  relay.mjs check review|handoff|brief <file>
  relay.mjs agents <projectDir> [--check]
  relay.mjs schema`);
  process.exit(64);
}

function report(errors, okMsg) {
  if (errors.length) {
    for (const x of errors) console.error(`✖ ${x}`);
    process.exit(1);
  }
  console.log(`✔ ${okMsg}`);
}

function main() {
  const [cmd, a, b, ...rest] = process.argv.slice(2);
  if (cmd === 'schema') return console.log(SCHEMA_FILE);

  if (cmd === 'packet') {
    if (a !== 'review' || !b) usage();
    const dir = path.resolve(b);
    const frameFile = path.join(dir, 'FRAME.md');
    const text = reviewPacket({
      frame: fs.existsSync(frameFile) ? fs.readFileSync(frameFile, 'utf8') : '',
      specs: readSpecs(dir, opt(rest, 'module')),
      diff: gitDiff(dir, opt(rest, 'base') ?? 'HEAD'),
    });
    const stamp = new Date().toLocaleString('sv-SE').slice(0, 16).replace(/[-: ]/g, '');
    const out = opt(rest, 'out') ?? path.join(dir, '.fde', 'relay', `review-${stamp}.md`);
    fs.mkdirSync(path.dirname(out), { recursive: true });
    fs.writeFileSync(out, text);
    return console.log(out);
  }

  if (cmd === 'check') {
    if (!b) usage();
    const text = fs.readFileSync(b, 'utf8');
    if (a === 'review') {
      let json;
      try {
        json = JSON.parse(text);
      } catch (err) {
        return report([`JSON 이 아님: ${err.message}`]);
      }
      return report(validateReviewResult(json), `${REVIEW_SCHEMA} 형식 — 중대 ${json.findings.filter((f) => f.severity === '중대').length}건, verdict ${json.verdict}`);
    }
    if (a === 'handoff') return report(validateHandoffDoc(text), '넘김 문서 형식');
    if (a === 'brief') return report(validateBrief(text), '작업 끝 브리핑 형식');
    usage();
  }

  if (cmd === 'agents') {
    if (!a) usage();
    const file = path.join(a, 'AGENTS.md');
    const now = fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : '';
    const next = upsertBlock(now, agentsBlock({ rules: fs.readFileSync(RULES_FILE, 'utf8'), contract: fs.readFileSync(CONTRACT_FILE, 'utf8') }));
    if ([b, ...rest].includes('--check')) return report(now === next ? [] : ['AGENTS.md 의 seokit 블록이 낡았거나 없음 — relay.mjs agents 로 갱신'], 'AGENTS.md 블록 최신');
    if (now === next) return console.log(`변경 없음: ${file}`);
    fs.writeFileSync(file, next);
    return console.log(`갱신: ${file}`);
  }

  usage();
}

if (import.meta.url === `file://${process.argv[1]}`) main();
