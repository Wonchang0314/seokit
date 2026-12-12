#!/usr/bin/env node
// 결정 기록(ADR) — 정본은 <projectDir>/docs/adr/NNNN-<slug>.md, 한 파일에 결정 하나.
// 목록은 docs/adr/README.md 의 표(index 가 만든다).
//
//   node adr.mjs new   <projectDir> --title "..." [--status 제안]  → 다음 번호로 빈 템플릿을 만들고 경로를 출력
//   node adr.mjs check <projectDir>                               → 모든 기록과 README 표 검사. 실패 exit 1
//   node adr.mjs index <projectDir>                               → 검사 통과 시 README.md 의 표를 다시 쓴다
//
// 검사는 구조만 본다(선택·사용자 문장·검토한 대안·다시 볼 조건·대체 관계). 결정이 좋은지는 사람이 판단한다.
// 채택된 기록의 본문은 고치지 않는다. 결정이 바뀌면 새 기록이 "- 대체: ADR-0003" 으로 가리키고,
// 옛 기록은 상태만 "대체됨(ADR-0007)" 으로 바꾼다.

import fs from 'node:fs';
import path from 'node:path';

export const DIR = path.join('docs', 'adr');
export const README = 'README.md';
// 상태 → pitch 가 읽는 값. 일부 대체됨은 남은 부분이 유효하므로 done.
export const STATUS = { 제안: 'provisional', 채택: 'done', '일부 대체됨': 'done', 대체됨: 'superseded', 폐기: 'retired' };
export const CONFIDENCE = ['높음', '보통', '낮음'];

const filled = (v) => typeof v === 'string' && v.trim().length > 0;
const adrIds = (s) => [...(s ?? '').matchAll(/(?:ADR-)?(\d{4})/g)].map((m) => `ADR-${m[1]}`);
const PLACEHOLDER_WHY = '사용자 문장 그대로';
const PLACEHOLDER_OPTION = '대안 이름';

// ---------- md 파싱 (순수) ----------

function sections(body) {
  const out = { _title: null, _head: [] };
  let cur = '_head';
  for (const line of body.split('\n')) {
    const h1 = /^#\s+(.+)$/.exec(line);
    const h2 = /^##\s+(.+)$/.exec(line);
    if (h1 && !out._title) out._title = h1[1].trim();
    else if (h2) out[(cur = h2[1].trim().replace(/\s*\(.*\)$/, ''))] = [];
    else out[cur].push(line);
  }
  for (const k of Object.keys(out)) if (Array.isArray(out[k])) out[k] = out[k].join('\n').replace(/<!--[\s\S]*?-->/g, '').trim();
  return out;
}

// "- 라벨: 값" 한 줄. 값이 비었으면 ''.
const lineOf = (s, label) => new RegExp(`^[-*]?[ \\t]*${label}[ \\t]*[:：][ \\t]*(.*)$`, 'm').exec(s ?? '')?.[1].trim() ?? '';

// "> ..." 줄을 이어 붙인 것 = 사용자 문장. 따옴표로 감쌌으면 벗긴다. 템플릿 안내 문장은 빈칸으로 본다.
const quoteOf = (s) => {
  const q = (s ?? '').split('\n').filter((l) => /^>\s?/.test(l)).map((l) => l.replace(/^>\s?/, '')).join('\n').trim();
  const t = q.replace(/^["“](.*)["”]$/s, '$1').trim();
  return t.startsWith(PLACEHOLDER_WHY) ? '' : t;
};

// "- 대안 이름: 버린 이유"
const rejectedOf = (s) =>
  (s ?? '').split('\n').map((l) => /^[-*]\s+(.+?)\s*[:：]\s*(.*)$/.exec(l)).filter((m) => m && m[1].trim() !== PLACEHOLDER_OPTION)
    .map((m) => ({ option: m[1].trim(), why: m[2].trim() }));

export function parseAdr(text, file = '') {
  const s = sections(text);
  const t = /^ADR-(\d{4})\s*[:：]\s*(.*)$/.exec(s._title ?? '');
  const statusLine = lineOf(s._head, '상태');
  const statusWord = /^(제안|채택|일부 대체됨|대체됨|폐기)/.exec(statusLine)?.[1] ?? statusLine;
  const later = s['다시 볼 때'] ?? '';
  return {
    file,
    id: t ? `ADR-${t[1]}` : '',
    title: t?.[2].trim() ?? '',
    statusText: statusLine,
    status: STATUS[statusWord] ?? '',
    statusWord,
    // 상태 괄호 안의 번호: 이 기록을 대체한 기록들
    replacedBy: /대체됨/.test(statusWord) ? adrIds(/\((.*)\)/.exec(statusLine)?.[1]) : [],
    date: lineOf(s._head, '날짜'),
    replaces: adrIds(lineOf(s._head, '대체')),
    partlyReplaces: adrIds(lineOf(s._head, '일부 대체')),
    evidenceIds: lineOf(s._head, '근거').split(',').map((x) => x.trim()).filter(Boolean),
    context: s['맥락'] ?? '',
    choice: lineOf(s['결정'], '선택'),
    why: quoteOf(s['결정']),
    result: s['결과'] ?? '',
    rejected: rejectedOf(s['검토한 대안']),
    expect: lineOf(later, '예상'),
    confidence: lineOf(later, '확신'),
    revisit: lineOf(later, '다시 볼 조건'),
  };
}

// ---------- 검사 (순수) ----------

export function validateAdr(d) {
  const e = [];
  const at = d?.file || d?.id || '(ADR)';
  if (!d?.id) e.push(`${at} 제목 줄은 "# ADR-0001: 결정 한 줄" 모양`);
  else if (!filled(d.title)) e.push(`${at} 제목(결정 한 줄) 없음`);
  if (!d?.status) e.push(`${at} 상태는 ${Object.keys(STATUS).join(' | ')} — "- 상태: 채택"`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d?.date ?? '')) e.push(`${at} 날짜는 "- 날짜: YYYY-MM-DD"`);
  if (!filled(d?.context)) e.push(`${at} 맥락 없음 — 왜 이 결정이 필요했나`);
  if (d?.statusWord === '대체됨' || d?.statusWord === '일부 대체됨') {
    if (!d.replacedBy.length) e.push(`${at} ${d.statusWord} 인데 대체한 기록이 없음 — "${d.statusWord}(ADR-0007)"`);
  }
  if (d?.status === 'superseded' || d?.status === 'retired') return e; // 옛 기록은 본문을 다시 검사하지 않는다
  if (!filled(d?.choice)) e.push(`${at} 결정 > "선택: ..." 줄 없음`);
  if (!filled(d?.why)) e.push(`${at} 결정 > 사용자 문장("> ..." 인용) 없음 — 사용자에게 물어 그대로 옮길 것`);
  if (!d?.rejected?.length) e.push(`${at} 검토한 대안 없음 — 대안이 없었다면 ADR 이 아니다`);
  for (const r of d?.rejected ?? []) if (!filled(r.why)) e.push(`${at} 검토한 대안 "${r.option}" 의 버린 이유 없음`);
  if (!filled(d?.revisit)) e.push(`${at} 다시 볼 때 > "다시 볼 조건:" 없음 — 없으면 "없음"`);
  if (filled(d?.confidence) && !CONFIDENCE.includes(d.confidence)) e.push(`${at} 확신은 ${CONFIDENCE.join('|')}`);
  return e;
}

// 기록 전체: 번호 중복, 파일 번호와 id, 대체 관계의 양쪽이 서로 가리키는가.
export function validateAdrs(recs) {
  const e = recs.flatMap(validateAdr);
  const byId = new Map();
  for (const r of recs) {
    if (byId.has(r.id)) e.push(`${r.file} ${r.id} 중복 (${byId.get(r.id).file})`);
    byId.set(r.id, r);
    const n = /^(\d{4})-/.exec(path.basename(r.file ?? ''))?.[1];
    if (n && r.id && r.id !== `ADR-${n}`) e.push(`${r.file} 파일 번호와 제목 번호(${r.id})가 다름`);
  }
  for (const r of recs) {
    for (const [ids, word] of [[r.replaces, '대체됨'], [r.partlyReplaces, '일부 대체됨']]) {
      for (const old of ids) {
        const o = byId.get(old);
        if (!o) e.push(`${r.file} 이 대체한다는 ${old} 가 없음`);
        else if (!o.replacedBy.includes(r.id)) e.push(`${o.file} 은 ${r.id} 가 대체했으니 상태를 "${word}(${r.id})" 로`);
      }
    }
    for (const by of r.replacedBy) {
      const n = byId.get(by);
      if (!n) e.push(`${r.file} 을 대체했다는 ${by} 가 없음`);
      else if (!n.replaces.includes(r.id) && !n.partlyReplaces.includes(r.id)) e.push(`${n.file} 머리에 "- 대체: ${r.id}" (또는 "- 일부 대체: ${r.id}") 가 없음`);
    }
  }
  return e;
}

// ---------- README 표 ----------

export const README_INTRO = `# 결정 기록 (ADR)

되돌리기 어렵거나 이유를 나중에 다시 확인해야 할 결정을 기록한다. 채택된 ADR 본문은 고치지 않고, 결정이 바뀌면 새 ADR 을 쓰고 옛 ADR 의 상태를 \`대체됨(ADR-XXXX)\` 으로 바꾼다. 아래 표는 \`adr.mjs index\` 가 만든다.
`;

export function indexTable(recs) {
  const rows = [...recs].sort((a, b) => a.id.localeCompare(b.id))
    .map((r) => `| [${r.id.slice(4)}](${path.basename(r.file)}) | ${r.title.replace(/\|/g, '\\|')} | ${r.statusText} |`);
  return ['| 번호 | 제목 | 상태 |', '|---|---|---|', ...rows].join('\n') + '\n';
}

// README 의 표 위 글은 그대로 두고 표만 바꾼다. README 가 없으면 기본 머리글을 쓴다.
export function renderReadme(recs, current = null) {
  const head = current?.split(/^\| 번호 \|/m)[0].trimEnd() || README_INTRO.trimEnd();
  return `${head}\n\n${indexTable(recs)}`;
}

// ---------- 파일 ----------

export function readAdrs(dir) {
  const d = path.join(dir, DIR);
  if (!fs.existsSync(d)) return [];
  return fs.readdirSync(d).filter((f) => /^\d{4}-.+\.md$/.test(f)).sort()
    .map((f) => parseAdr(fs.readFileSync(path.join(d, f), 'utf8'), path.join(DIR, f)));
}

export function checkAdrDir(dir) {
  const recs = readAdrs(dir);
  if (!recs.length) return [`${DIR}/ 에 기록이 없음`];
  const e = validateAdrs(recs);
  const rp = path.join(dir, DIR, README);
  const cur = fs.existsSync(rp) ? fs.readFileSync(rp, 'utf8') : null;
  if (cur !== renderReadme(recs, cur)) e.push(`${path.join(DIR, README)} 의 표가 기록과 다름 — adr.mjs index`);
  return e;
}

// pitch 가 쓰는 입구: 빈칸 없는 기록 중 지금 유효한 결정(채택·일부 대체됨·제안)만 돌려준다.
// docs/adr/ 가 없는 옛 과제는 .fde/decisions.json 을 그대로 읽는다.
export function loadDecisions(dir) {
  const recs = readAdrs(dir);
  if (recs.length) {
    const live = recs.filter((r) => (r.status === 'done' || r.status === 'provisional') && !validateAdr(r).length);
    return {
      schema: 'seokit-adr/1',
      decisions: live.map((r) => ({
        id: r.id, question: r.title, status: r.status, choice: r.choice, why: r.why, rejected: r.rejected, evidenceIds: r.evidenceIds, file: r.file,
        ...(r.status === 'provisional' ? { provisional: { assumeNow: r.choice, unblockBy: r.revisit } } : {}),
      })),
    };
  }
  const p = path.join(dir, '.fde', 'decisions.json');
  const doc = fs.existsSync(p) ? JSON.parse(fs.readFileSync(p, 'utf8')) : null;
  return { schema: 'fde-decisions/1', ...doc, decisions: (doc?.decisions ?? []).filter((x) => x?.id && x?.status) };
}

const slugify = (s) => s.trim().toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '').slice(0, 40) || 'decision';

export function template({ id, title, status = '채택', date }) {
  return `# ${id}: ${title}

- 상태: ${status}
- 날짜: ${date}
- 대체:
- 근거:

## 맥락

<!-- 1~3문장: 어떤 문제나 상황 때문에 결정이 필요했나 -->

## 결정

선택:
> 사용자 문장 그대로. Claude 가 다듬거나 대신 쓰지 않는다.

## 결과

- 좋은 점:
- 감수할 것:

## 검토한 대안

- 대안 이름: 버린 이유

## 다시 볼 때

- 예상:
- 확신:
- 다시 볼 조건:
`;
}

function nextId(dir) {
  const nums = readAdrs(dir).map((r) => Number(r.id.slice(4)) || 0);
  return `ADR-${String(Math.max(0, ...nums) + 1).padStart(4, '0')}`;
}

function opt(argv, k) {
  const i = argv.indexOf(`--${k}`);
  return i >= 0 ? argv[i + 1] : undefined;
}

function main() {
  const [cmd, dir, ...rest] = process.argv.slice(2);
  if (!cmd || !dir) {
    console.error('usage: adr.mjs <new|check|index> <projectDir> [--title "..." --status 제안]');
    process.exit(64);
  }
  if (cmd === 'new') {
    const title = opt(rest, 'title');
    if (!filled(title)) {
      console.error('--title 필요');
      process.exit(64);
    }
    const id = nextId(dir);
    const file = path.join(dir, DIR, `${id.slice(4)}-${slugify(title)}.md`);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, template({ id, title, status: opt(rest, 'status') ?? '채택', date: new Date().toLocaleDateString('sv-SE') }));
    console.log(file);
    return;
  }
  if (cmd !== 'check' && cmd !== 'index') {
    console.error(`알 수 없는 명령: ${cmd}`);
    process.exit(64);
  }
  const recs = readAdrs(dir);
  // index 는 표를 다시 쓰므로 표 검사를 빼고 기록만 본다.
  const errors = cmd === 'check' ? checkAdrDir(dir) : recs.length ? validateAdrs(recs) : [`${DIR}/ 에 기록이 없음`];
  if (errors.length) {
    console.error(`[ADR 미완] ${errors.length}건 — 사용자에게 이 칸들을 물어 채울 것:`);
    for (const x of errors) console.error(`  - ${x}`);
    process.exit(1);
  }
  if (cmd === 'index') {
    const rp = path.join(dir, DIR, README);
    fs.writeFileSync(rp, renderReadme(recs, fs.existsSync(rp) ? fs.readFileSync(rp, 'utf8') : null));
    console.log(`갱신: ${path.join(DIR, README)} (${recs.length}건)`);
    return;
  }
  for (const r of recs) console.log(`${r.id}  ${r.statusText}  ${r.title}`);
}

if (import.meta.url === `file://${process.argv[1]}`) main();
