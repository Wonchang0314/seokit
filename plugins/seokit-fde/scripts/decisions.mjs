#!/usr/bin/env node
// 기획 결정 기록 — 정본은 <projectDir>/decisions/NNNN-<slug>.md (ADR 형식, 한 파일에 결정 하나).
// .fde/decisions.json 은 이 md 에서 만들어지는 생성물이다 (scaffold·trace·pitch 가 읽는 모양).
//
//   node decisions.mjs new   <projectDir> --title "..." [--kind judgment|policy|scope] [--module M1] [--status 확정|임시]
//                                          → 다음 번호로 빈 템플릿 파일을 만들고 경로를 출력
//   node decisions.mjs check <projectDir>  → 모든 기록 검사. 실패 exit 1 + 빈칸 목록
//   node decisions.mjs build <projectDir>  → 검사 통과 시 .fde/decisions.json 생성 + 목록 출력
//
// 검사는 "구조"만 본다(선택·사용자 문장·버린 안·근거·대체 관계). 결정이 "좋은가"는 사람이 판단한다.
// 옛 결정은 지우지 않는다: 새 기록이 supersedes 로 가리키고, 옛 기록은 status 를 대체됨으로 바꾼다.
// (과제 폴더는 git 저장소가 아닐 수 있어서 "지우고 git 에 맡기기"를 쓰지 않는다.)

import fs from 'node:fs';
import path from 'node:path';

export const KINDS = ['judgment', 'policy', 'scope'];
export const MD_STATUS = { 확정: 'done', 임시: 'provisional', 대체됨: 'superseded' };
export const DIR = 'decisions';

const filled = (v) => typeof v === 'string' && v.trim().length > 0;
const list = (v) => (filled(v) ? v.split(',').map((s) => s.trim()).filter(Boolean) : []);

// ---------- md 파싱 (순수) ----------

// frontmatter 는 "key: value" 한 줄씩만 쓴다(의존성 없이 읽으려고). 배열은 쉼표로 나눈다.
function frontmatter(text) {
  const m = /^---\n([\s\S]*?)\n---\n?/.exec(text);
  if (!m) return { fm: null, body: text };
  const fm = {};
  for (const line of m[1].split('\n')) {
    // 공백 뒤의 # 부터는 주석. 경로 안의 #L12 처럼 붙어 있는 # 는 값으로 둔다.
    const k = /^([A-Za-z_]+):(.*)$/.exec(line);
    if (k) fm[k[1]] = k[2].replace(/(^|\s)#.*$/, '').trim();
  }
  return { fm, body: text.slice(m[0].length) };
}

function sections(body) {
  const out = { _title: null };
  let cur = null;
  for (const line of body.split('\n')) {
    const h1 = /^#\s+(.+)$/.exec(line);
    const h2 = /^##\s+(.+)$/.exec(line);
    if (h1 && !out._title) out._title = h1[1].trim();
    else if (h2) out[(cur = h2[1].trim().replace(/\s*\(.*\)$/, ''))] = [];
    else if (cur) out[cur].push(line);
  }
  for (const k of Object.keys(out)) if (Array.isArray(out[k])) out[k] = out[k].join('\n').replace(/<!--[\s\S]*?-->/g, '').trim();
  return out;
}

// "> ..." 줄을 이어 붙인 것 = 사용자 문장. 따옴표로 감쌌으면 벗긴다.
const quoteOf = (s) => {
  const q = (s ?? '').split('\n').filter((l) => /^>\s?/.test(l)).map((l) => l.replace(/^>\s?/, '')).join('\n').trim();
  const t = q.replace(/^["“](.*)["”]$/s, '$1').trim();
  return t.startsWith(PLACEHOLDER_WHY) ? '' : t;
};
// 템플릿에 들어 있는 안내 문장. 채우지 않은 채로 검사를 통과하지 않게 빈칸으로 본다.
const PLACEHOLDER_WHY = '사용자 문장 그대로';
const PLACEHOLDER_OPTION = '안 이름';
const choiceOf = (s) => /^선택[ \t]*[:：][ \t]*(.+)$/m.exec(s ?? '')?.[1].trim() ?? '';
// "- 안 이름: 버린 이유"
const rejectedOf = (s) =>
  (s ?? '').split('\n').map((l) => /^[-*]\s+(.+?)\s*[:：]\s*(.+)$/.exec(l)).filter((m) => m && m[1].trim() !== PLACEHOLDER_OPTION).map((m) => ({ option: m[1].trim(), why: m[2].trim() }));
const lineOf = (s, label) => new RegExp(`^[-*]?[ \\t]*${label}[ \\t]*[:：][ \\t]*(.+)$`, 'm').exec(s ?? '')?.[1].trim() ?? '';

export function parseDecisionMd(text, file = '') {
  const { fm, body } = frontmatter(text);
  const s = sections(body);
  const rejected = rejectedOf(s['버린 안']);
  const choice = choiceOf(s['결정']);
  const rec = {
    file,
    id: fm?.id ?? '',
    mdStatus: fm?.status ?? '',
    status: MD_STATUS[fm?.status] ?? fm?.status ?? '',
    kind: fm?.kind ?? '',
    module: fm?.module || null,
    date: fm?.date || null,
    evidenceIds: list(fm?.evidence),
    supersedes: list(fm?.supersedes),
    supersededBy: fm?.superseded_by || null,
    question: s._title ?? '',
    context: s['맥락'] ?? '',
    choice,
    why: quoteOf(s['결정']),
    options: [choice, ...rejected.map((r) => r.option)].filter(Boolean).map((label) => ({ label })),
    rejected,
    falsifier: s['뒤집는 조건'] || '',
    invariant: s['불변식'] || '',
    verify: s['검증'] || '',
  };
  if (rec.status === 'provisional') {
    const p = s['확정 조건'] ?? '';
    rec.provisional = { reason: lineOf(p, '임시인 이유'), assumeNow: lineOf(p, '지금 가정'), unblockBy: lineOf(p, '확정하려면') };
  }
  return { fm, rec };
}

// ---------- 검사 (순수) ----------

// rec 하나. 확정 결정은 "되돌리기 어렵고, 맥락 없이 보면 이상하고, 실제 대안이 있었다"는 기준을 통과한 것만 기록한다.
// 그래서 버린 안이 최소 하나 있어야 한다(대안이 없었다면 결정 기록이 아니라 스펙의 한 줄이다).
export function validateRecord(d) {
  const e = [];
  const at = d?.file || d?.id || '(결정)';
  if (!/^D\d{4}$/.test(d?.id ?? '')) e.push(`${at} id 는 D0001 모양`);
  if (!['done', 'provisional', 'superseded'].includes(d?.status)) e.push(`${at} status 는 ${Object.keys(MD_STATUS).join('|')}`);
  if (!KINDS.includes(d?.kind)) e.push(`${at} kind 는 ${KINDS.join('|')}`);
  if (!filled(d?.question)) e.push(`${at} 제목(# 한 줄) 없음`);
  if (!filled(d?.context)) e.push(`${at} 맥락 없음 — 왜 이 결정이 필요했나`);
  if (d?.status === 'superseded') {
    if (!filled(d.supersededBy)) e.push(`${at} 대체됨인데 superseded_by 가 없음`);
    return e;
  }
  if (d?.status === 'provisional') {
    if (!filled(d.provisional?.reason)) e.push(`${at} 확정 조건 > 임시인 이유 없음`);
    if (!filled(d.provisional?.assumeNow)) e.push(`${at} 확정 조건 > 지금 가정 없음`);
    if (!filled(d.provisional?.unblockBy)) e.push(`${at} 확정 조건 > 확정하려면(누가·무엇) 없음`);
    return e;
  }
  if (!filled(d?.choice)) e.push(`${at} 결정 > "선택: ..." 줄 없음`);
  if (!filled(d?.why)) e.push(`${at} 결정 > 사용자 문장("> ..." 인용) 없음`);
  if (!d?.rejected?.length) e.push(`${at} 버린 안 없음 — 대안이 없었다면 결정 기록이 아니라 스펙의 한 줄`);
  for (const r of d?.rejected ?? []) if (!filled(r.why)) e.push(`${at} 버린 안 "${r.option}" 의 이유 없음`);
  if (!d?.evidenceIds?.length) e.push(`${at} evidence 없음 — 고객 문서·자료번호·회의록 경로`);
  if (d?.kind === 'judgment') {
    if (!filled(d?.invariant)) e.push(`${at} 불변식 없음 — 코드가 항상 지켜야 할 문장 (judgment)`);
    if (!filled(d?.verify)) e.push(`${at} 검증 없음 — 어떤 입력으로 무엇을 확인하나 (judgment)`);
  }
  return e;
}

// 기록 전체: id 중복, 파일 이름 번호와 id, 대체 관계의 양쪽이 맞는가.
export function validateRecords(recs) {
  const e = recs.flatMap(validateRecord);
  const byId = new Map();
  for (const r of recs) {
    if (byId.has(r.id)) e.push(`${r.file} id ${r.id} 중복 (${byId.get(r.id).file})`);
    byId.set(r.id, r);
    const n = /^(\d{4})-/.exec(path.basename(r.file ?? ''))?.[1];
    if (n && r.id && r.id !== `D${n}`) e.push(`${r.file} 파일 번호와 id(${r.id})가 다름`);
  }
  for (const r of recs) {
    for (const old of r.supersedes) {
      const o = byId.get(old);
      if (!o) e.push(`${r.file} supersedes ${old} 가 없음`);
      else if (o.status !== 'superseded' || o.supersededBy !== r.id) e.push(`${o.file} 는 ${r.id} 로 대체됐으니 status: 대체됨, superseded_by: ${r.id}`);
    }
    if (r.supersededBy && !byId.has(r.supersededBy)) e.push(`${r.file} superseded_by ${r.supersededBy} 가 없음`);
  }
  return e;
}

// 생성물 모양. 대체된 결정은 빠진다(지금 유효한 결정만 이후 단계가 쓴다).
export function toDecisionsJson(recs, practiceId = null) {
  const pick = ({ id, kind, module, question, status, choice, why, options, rejected, evidenceIds, falsifier, invariant, verify, provisional, file }) =>
    ({ id, kind, module, question, status, choice, why, options, rejected, evidenceIds, falsifier, invariant, verify, ...(provisional ? { provisional } : {}), file });
  return {
    schema: 'fde-decisions/1',
    generatedFrom: `${DIR}/*.md`,
    practiceId,
    decisions: recs.filter((r) => r.status !== 'superseded').map(pick),
  };
}

export function decisionsStatus(doc) {
  return (doc.decisions ?? []).some((d) => d.status === 'provisional') ? 'provisional' : 'done';
}

// ---------- 파일 ----------

export function readRecords(dir) {
  const d = path.join(dir, DIR);
  if (!fs.existsSync(d)) return [];
  return fs.readdirSync(d).filter((f) => /^\d{4}-.+\.md$/.test(f)).sort()
    .map((f) => parseDecisionMd(fs.readFileSync(path.join(d, f), 'utf8'), `${DIR}/${f}`).rec);
}

// scaffold·trace·pitch 가 쓰는 입구. 빈칸 있는 기록은 빼고 지금 유효한 결정만 돌려준다.
// decisions/ 가 없는 옛 과제는 .fde/decisions.json 을 그대로 읽는다(하위 호환).
export function loadDecisions(dir, brief) {
  const recs = readRecords(dir);
  if (recs.length) return toDecisionsJson(recs.filter((r) => !validateRecord(r).length), brief?.meta?.practiceId ?? null);
  const p = path.join(dir, '.fde', 'decisions.json');
  const doc = fs.existsSync(p) ? JSON.parse(fs.readFileSync(p, 'utf8')) : null;
  return { schema: 'fde-decisions/1', ...doc, decisions: (doc?.decisions ?? []).filter((x) => x?.id && x?.status) };
}

export function checkDecisionDir(dir) {
  const recs = readRecords(dir);
  return recs.length ? validateRecords(recs) : [`${DIR}/ 에 기록이 없음`];
}

const slugify = (s) => s.trim().toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '').slice(0, 40) || 'decision';

export function template({ id, title, kind = 'policy', module = '', status = '확정', date }) {
  const prov = status === '임시';
  return `---
id: ${id}
status: ${status}            # 확정 | 임시 | 대체됨
kind: ${kind}          # judgment(코드가 판정) | policy(업무 방식) | scope(범위)
module: ${module}
date: ${date}
evidence:                # 쉼표로: 고객 문서 경로#L12, 자료번호, 회의록
supersedes:              # 이 결정이 뒤집는 옛 결정 id
superseded_by:
---
# ${title}

## 맥락
<!-- 1~3문장: 무엇이 문제였고 왜 지금 정해야 했나. 근거는 원본·고객 문서 우선 -->

## 결정
선택: ${prov ? '(임시) ' : ''}
> 사용자 문장 그대로. Claude 가 다듬거나 대신 쓰지 않는다.

## 버린 안
- 안 이름: 버린 이유(사용자 문장 또는 확인된 사실)

## 뒤집는 조건 (선택)
<!-- 무엇이 확인되면 이 결정을 바꾸나. 고객 질문이 걸려 있으면 여기에 -->
${kind === 'judgment' ? `
## 불변식
<!-- 코드가 항상 지켜야 할 한 문장 -->

## 검증
<!-- 어떤 입력(경계값)으로 무엇을 확인하나. 테스트 이름에 ${id} 를 넣는다 -->
` : ''}${prov ? `
## 확정 조건
- 임시인 이유:
- 지금 가정:
- 확정하려면:
` : ''}`;
}

function nextId(dir) {
  const nums = readRecords(dir).map((r) => Number(/^D(\d{4})$/.exec(r.id)?.[1] ?? 0));
  return `D${String(Math.max(0, ...nums) + 1).padStart(4, '0')}`;
}

function opt(argv, k) {
  const i = argv.indexOf(`--${k}`);
  return i >= 0 ? argv[i + 1] : undefined;
}

function main() {
  const [cmd, dir, ...rest] = process.argv.slice(2);
  if (!cmd || !dir) {
    console.error('usage: decisions.mjs <new|check|build> <projectDir> [--title ... --kind ... --module ... --status 확정|임시]');
    process.exit(64);
  }
  if (cmd === 'new') {
    const title = opt(rest, 'title');
    if (!filled(title)) {
      console.error('--title 필요');
      process.exit(64);
    }
    const id = nextId(dir);
    const file = path.join(dir, DIR, `${id.slice(1)}-${slugify(title)}.md`);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, template({ id, title, kind: opt(rest, 'kind'), module: opt(rest, 'module') ?? '', status: opt(rest, 'status') ?? '확정', date: new Date().toLocaleDateString('sv-SE') }));
    console.log(file);
    return;
  }
  const recs = readRecords(dir);
  const errors = recs.length ? validateRecords(recs) : [`${DIR}/ 에 기록이 없음`];
  if (errors.length) {
    console.error(`[결정 기록 미완] ${errors.length}건 — 사용자에게 이 칸들을 물어 채울 것:`);
    for (const x of errors) console.error(`  - ${x}`);
    process.exit(1);
  }
  for (const r of recs) console.log(`${r.id}  ${r.mdStatus.padEnd(3)}  ${r.module ?? '-'}  ${r.question}${r.supersededBy ? `  → ${r.supersededBy}` : ''}`);
  if (cmd === 'build') {
    const bp = path.join(dir, '.fde', 'brief.json');
    const brief = fs.existsSync(bp) ? JSON.parse(fs.readFileSync(bp, 'utf8')) : null;
    const doc = toDecisionsJson(recs, brief?.meta?.practiceId ?? null);
    fs.mkdirSync(path.join(dir, '.fde'), { recursive: true });
    fs.writeFileSync(path.join(dir, '.fde', 'decisions.json'), JSON.stringify(doc, null, 2) + '\n');
    console.log(`생성: .fde/decisions.json (유효 ${doc.decisions.length}건) · status=${decisionsStatus(doc)}`);
  }
}

if (import.meta.url === `file://${process.argv[1]}`) main();
