#!/usr/bin/env node
// 고정 스택 뼈대 생성기: 정적 SPA + 브라우저 저장(localStorage) + Workers 정적 배포 + faker 시드.
//
//   node scaffold.mjs gen   <projectDir>   # .fde/brief.json + decisions.json → app/ seed/ tests/ verify.mjs ...
//   node scaffold.mjs check <projectDir>   # 뼈대·시드·RED 목록이 결정 기록과 맞는지 검사 (exit 1 = 미완)
//
// 원칙
// - 이미 있는 파일은 덮어쓰지 않는다. 예외: GENERATED 표시 파일(app/src/decisions.js)은 decisions.json 에서 다시 만든다.
// - 판정 규칙은 화면과 분리된 순수 함수(app/src/rules/). judgment 결정 하나 = 함수 하나 = RED 테스트 하나.
// - 경계값은 손으로 쓴 seed/fixtures.json 에만 있다. 행마다 proves(증명하는 결정)·why·expect(기대 판정)를 단다.
//   대량 행은 seed/generate.mjs 가 faker.seed(<실습번호>) + 고정 기준일로 만든다 → 실행마다 같은 숫자.

import fs from 'node:fs';
import path from 'node:path';

const readJson = (p) => JSON.parse(fs.readFileSync(p, 'utf8'));
const fnName = (id) => String(id).toLowerCase().replace(/[^a-z0-9_]/g, '_');
const js = (v) => JSON.stringify(v, null, 2);
const plain = (s) => String(s ?? '').replaceAll('`', '');
const oneLine = (s) => String(s ?? '').replace(/\s+/g, ' ').replaceAll('*/', '* /');

export function judgmentDecisions(decisions) {
  return (decisions?.decisions ?? []).filter((d) => d.kind === 'judgment' && d.status === 'done');
}

// 공개 배포 시드에 들어가면 안 되는 모양 (실연락처·이메일·주민번호·계좌 형태).
export const PII_PATTERNS = [
  [/01[016789]-?\d{3,4}-?\d{4}/, '휴대전화 번호 형태'],
  [/[\w.+-]+@[\w-]+\.[\w.]+/, '이메일 형태'],
  [/\d{6}-[1-4]\d{6}/, '주민등록번호 형태'],
  [/\d{3,6}-\d{2,6}-\d{4,8}/, '계좌번호 형태'],
];

export function piiHits(text) {
  return PII_PATTERNS.filter(([re]) => re.test(text)).map(([, label]) => label);
}

// ---------- check (순수 부분) ----------
// files: { exists(rel) → bool, read(rel) → string|null }
export function checkScaffoldWith(files, decisions, practiceId) {
  const e = [];
  const REQUIRED = [
    'package.json', 'wrangler.jsonc', 'verify.mjs', 'runbook.md',
    'app/index.html', 'app/styles.css', 'app/src/main.js', 'app/src/store.js', 'app/src/ui.js',
    'app/src/decisions.js', 'app/src/rules/index.js', 'app/src/modules/index.js',
    'seed/fixtures.json', 'seed/generate.mjs', 'tests/invariants.test.mjs', 'app/data/seed.json',
  ];
  for (const f of REQUIRED) if (!files.exists(f)) e.push(`${f} 없음${f === 'app/data/seed.json' ? ' — npm run seed' : ''}`);

  const judg = judgmentDecisions(decisions);
  const allIds = new Set((decisions?.decisions ?? []).map((d) => d.id));

  const fxText = files.read('seed/fixtures.json');
  let fx = null;
  if (fxText) {
    try { fx = JSON.parse(fxText); } catch { e.push('seed/fixtures.json 이 JSON 이 아님'); }
  }
  if (fx) {
    if (fx.schema !== 'fde-fixtures/1') e.push(`fixtures.schema 는 'fde-fixtures/1'`);
    const rows = fx.rows ?? [];
    if (!rows.length) e.push('fixtures.rows 가 비어 있음 — 판정이 갈리는 경계·예외 행을 손으로 쓸 것');
    const seen = new Set();
    rows.forEach((r, i) => {
      const at = r?.id ?? `rows[${i}]`;
      if (!r?.id) e.push(`fixtures.rows[${i}].id 없음`);
      else if (seen.has(r.id)) e.push(`fixture ${r.id} id 중복`);
      seen.add(r?.id);
      if (!r?.table) e.push(`fixture ${at} table 없음`);
      if (!String(r?.why ?? '').trim()) e.push(`fixture ${at} why 없음 — 이 행이 무엇을 증명하나`);
      if (!r?.row || typeof r.row !== 'object') e.push(`fixture ${at} row 없음`);
      const proves = r?.proves ?? [];
      if (!proves.length) e.push(`fixture ${at} proves 없음 — 어느 결정을 증명하나`);
      for (const id of proves) {
        if (!allIds.has(id)) e.push(`fixture ${at} 가 결정 기록에 없는 ${id} 를 증명한다고 함`);
        if (!r?.expect || !(id in r.expect)) e.push(`fixture ${at} expect.${id} 없음 — 기대 판정을 써야 테스트가 된다`);
      }
    });
    for (const d of judg) {
      const n = rows.filter((r) => (r.proves ?? []).includes(d.id)).length;
      if (n < 2) e.push(`${d.id} 경계값 fixture 가 ${n}개 — 판정이 갈리는 양쪽을 최소 2개`);
    }
    const hits = piiHits(fxText);
    if (hits.length) e.push(`fixtures 에 개인정보 형태가 있음(${hits.join(', ')}) — 비식별 합성값으로 바꿀 것`);
  }

  const seedText = files.read('app/data/seed.json');
  if (seedText) {
    try {
      const seed = JSON.parse(seedText);
      if (seed.meta?.synthetic !== true) e.push('seed.json meta.synthetic 이 true 가 아님');
      if (practiceId && seed.meta?.seed !== Number(practiceId)) e.push(`seed.json meta.seed 가 실습번호 ${Number(practiceId)} 가 아님`);
      const inSeed = new Set(Object.values(seed.tables ?? {}).flat().map((r) => r._fixture).filter(Boolean));
      for (const r of fx?.rows ?? []) if (!inSeed.has(r.id)) e.push(`seed.json 에 fixture ${r.id} 가 없음 — npm run seed 다시`);
    } catch { e.push('app/data/seed.json 이 JSON 이 아님'); }
  }

  const testText = files.read('tests/invariants.test.mjs') ?? '';
  const rulesText = files.read('app/src/rules/index.js') ?? '';
  for (const d of judg) {
    if (!new RegExp(`test\\(\\s*['"\`]${d.id} `).test(testText)) e.push(`tests/invariants.test.mjs 에 '${d.id} ...' 테스트 없음 (RED 목록)`);
    if (!new RegExp(`export function ${fnName(d.id)}\\b`).test(rulesText)) e.push(`rules/index.js 에 ${fnName(d.id)}() 없음`);
  }
  return e;
}

export function checkScaffold(dir) {
  const files = {
    exists: (rel) => fs.existsSync(path.join(dir, rel)),
    read: (rel) => (fs.existsSync(path.join(dir, rel)) ? fs.readFileSync(path.join(dir, rel), 'utf8') : null),
  };
  const dp = path.join(dir, '.fde', 'decisions.json');
  const bp = path.join(dir, '.fde', 'brief.json');
  if (!fs.existsSync(dp)) return ['.fde/decisions.json 없음 — fde-decide 먼저'];
  const brief = fs.existsSync(bp) ? readJson(bp) : null;
  return checkScaffoldWith(files, readJson(dp), brief?.meta?.practiceId);
}

// ---------- templates ----------
const T = {};

T.packageJson = (id, slug) => js({
  name: `fde-${id}-${slug}`.toLowerCase().replace(/[^a-z0-9-]/g, '-'),
  private: true,
  type: 'module',
  scripts: {
    seed: 'node seed/generate.mjs',
    test: "node --test 'tests/**/*.test.mjs'",
    verify: 'node verify.mjs',
    dev: 'wrangler dev',
    deploy: 'wrangler deploy',
  },
  devDependencies: { '@faker-js/faker': '^9.0.0', wrangler: '^4.0.0' },
}) + '\n';

T.wrangler = (id, slug) => `{
  // 정적 SPA 를 Workers 정적 자산으로 배포한다. 서버 코드·DB 없음 — 데이터는 브라우저(localStorage)에만 남는다.
  "name": "${`fde-${id}-${slug}`.toLowerCase().replace(/[^a-z0-9-]/g, '-').slice(0, 60)}",
  "compatibility_date": "2026-11-01",
  "assets": { "directory": "./app", "not_found_handling": "single-page-application" }
}
`;

T.indexHtml = (brief) => `<!doctype html>
<html lang="ko">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${brief.meta.company} · ${brief.meta.practiceId}</title>
<link rel="stylesheet" href="./styles.css">
</head>
<body>
<div id="app"><p class="boot">불러오는 중…</p></div>
<script type="module" src="./src/main.js"></script>
</body>
</html>
`;

T.styles = () => `:root{--bg:#f6f7f9;--panel:#fff;--ink:#16181d;--sub:#5d6470;--line:#e3e6eb;--accent:#2457d6;--accent-soft:#e7eefc;
--ok:#18794e;--ok-soft:#e2f4ea;--warn:#9a5b00;--warn-soft:#fdf0d8;--bad:#b42318;--bad-soft:#fde8e6;--mono:ui-monospace,SFMono-Regular,Menlo,monospace}
@media (prefers-color-scheme:dark){:root:not([data-theme=light]){--bg:#121418;--panel:#1b1e24;--ink:#e9ebef;--sub:#a0a7b4;--line:#2c313a;
--accent:#89a7ff;--accent-soft:#1d2741;--ok:#5fd29a;--ok-soft:#14301f;--warn:#f0b061;--warn-soft:#33260f;--bad:#ff8a80;--bad-soft:#3a1715}}
:root[data-theme=dark]{--bg:#121418;--panel:#1b1e24;--ink:#e9ebef;--sub:#a0a7b4;--line:#2c313a;--accent:#89a7ff;--accent-soft:#1d2741;
--ok:#5fd29a;--ok-soft:#14301f;--warn:#f0b061;--warn-soft:#33260f;--bad:#ff8a80;--bad-soft:#3a1715}
*{box-sizing:border-box}html{-webkit-text-size-adjust:100%}
body{margin:0;background:var(--bg);color:var(--ink);font:14px/1.6 "Pretendard","Apple SD Gothic Neo","Noto Sans KR",system-ui,sans-serif;word-break:keep-all}
.boot{padding:40px;color:var(--sub)}
.shell{display:grid;grid-template-columns:240px 1fr;min-height:100vh}
.side{background:var(--panel);border-right:1px solid var(--line);padding:18px 14px;position:sticky;top:0;height:100vh;overflow:auto}
.brand{font-weight:700;font-size:15px;margin:0 0 2px}.brand-sub{font:12px var(--mono);color:var(--sub);margin:0 0 18px}
.nav a{display:block;padding:8px 10px;border-radius:8px;color:var(--ink);text-decoration:none;margin-bottom:2px}
.nav a:hover{background:var(--bg)}.nav a[aria-current=page]{background:var(--accent-soft);color:var(--accent);font-weight:600}
.nav .no{font:12px var(--mono);color:var(--sub);margin-right:6px}
.main{padding:24px 28px 60px;min-width:0}
.topbar{display:flex;flex-wrap:wrap;gap:8px;align-items:center;justify-content:space-between;margin-bottom:16px}
.banner{border:1px solid var(--warn);background:var(--warn-soft);color:var(--ink);border-radius:10px;padding:10px 14px;margin-bottom:16px}
.banner b{color:var(--warn)}
.card{background:var(--panel);border:1px solid var(--line);border-radius:12px;padding:18px;margin-bottom:14px}
h1{font-size:20px;margin:0 0 4px}h2{font-size:16px;margin:0 0 10px}.muted{color:var(--sub)}
.pill{display:inline-block;font:600 11px/1.7 var(--mono);padding:0 8px;border-radius:6px;white-space:nowrap}
.ok{background:var(--ok-soft);color:var(--ok)}.warn{background:var(--warn-soft);color:var(--warn)}.bad{background:var(--bad-soft);color:var(--bad)}.info{background:var(--accent-soft);color:var(--accent)}
.tbl{overflow-x:auto}table{width:100%;border-collapse:collapse;font-size:13px}
th,td{text-align:left;padding:8px 10px;border-bottom:1px solid var(--line);vertical-align:top}th{color:var(--sub);font-weight:600;font-size:12px;position:sticky;top:0;background:var(--panel)}
td.num{text-align:right;font-variant-numeric:tabular-nums}tr.fixture td:first-child{box-shadow:inset 3px 0 0 var(--warn)}
button{font:inherit;border:1px solid var(--line);background:var(--panel);color:var(--ink);border-radius:8px;padding:6px 12px;cursor:pointer}
button:hover{border-color:var(--accent)}button.primary{background:var(--accent);border-color:var(--accent);color:#fff}
code{font:12px var(--mono);background:var(--accent-soft);color:var(--accent);padding:1px 5px;border-radius:4px}
.foot{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin-top:24px;font-size:12px;color:var(--sub)}
@media (max-width:760px){.shell{grid-template-columns:1fr}.side{position:static;height:auto;border-right:0;border-bottom:1px solid var(--line)}
.nav{display:flex;gap:4px;overflow-x:auto}.nav a{white-space:nowrap}.main{padding:16px}}
@media print{.side,.foot,button{display:none}.shell{display:block}}
`;

T.store = (id) => `// 브라우저 저장소. 서버·DB 없음 — 데이터는 이 브라우저에만 남는다.
// 저장이 막힌 환경(사생활 보호 창 등)에서도 화면은 시드로 동작해야 하므로 모든 접근을 try/catch 로 감싼다.
const KEY = 'fde-${id}-v1';

export async function loadSeed() {
  const res = await fetch('./data/seed.json', { cache: 'no-store' });
  if (!res.ok) throw new Error('data/seed.json 없음 — npm run seed');
  return res.json();
}

function read() {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function write(state) {
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
    return true;
  } catch {
    return false;
  }
}

export async function open() {
  const saved = read();
  if (saved) return { state: saved, persisted: true };
  const seed = await loadSeed();
  const state = { version: 1, seedMeta: seed.meta, tables: seed.tables, log: [] };
  return { state, persisted: write(state) };
}

export function save(state) {
  return write(state);
}

export async function reset() {
  try {
    localStorage.removeItem(KEY);
  } catch {
    /* 저장소가 막혀 있으면 지울 것도 없다 */
  }
  return open();
}

export function download(filename, text, type = 'application/json') {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = Object.assign(document.createElement('a'), { href: url, download: filename });
  a.click();
  URL.revokeObjectURL(url);
}

export function toCsv(rows) {
  if (!rows.length) return '';
  const cols = Object.keys(rows[0]).filter((k) => !k.startsWith('_'));
  const cell = (v) => '"' + String(v ?? '').replaceAll('"', '""') + '"';
  return '\\ufeff' + [cols.map(cell).join(','), ...rows.map((r) => cols.map((c) => cell(r[c])).join(','))].join('\\n');
}
`;

T.ui = () => `// 작은 DOM 도우미. 프레임워크 없음 — 정적 배포·인계를 단순하게 유지한다.
export function h(tag, attrs = {}, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs ?? {})) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'class') el.className = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const c of children.flat()) if (c != null && c !== false) el.append(c instanceof Node ? c : String(c));
  return el;
}

export const pill = (text, tone = 'info') => h('span', { class: 'pill ' + tone }, text);

const fmt = new Intl.NumberFormat('ko-KR');
export const won = (n) => (n == null || Number.isNaN(Number(n)) ? '—' : fmt.format(Number(n)));

// columns: [{ key, label, num?: bool, render?: (row) => Node|string }]
export function table(rows, columns, { limit = 200 } = {}) {
  const head = h('tr', {}, columns.map((c) => h('th', {}, c.label ?? c.key)));
  const body = rows.slice(0, limit).map((r) =>
    h('tr', { class: r._fixture ? 'fixture' : null, title: r._fixture ? '경계값 fixture ' + r._fixture : null },
      columns.map((c) => h('td', { class: c.num ? 'num' : null }, c.render ? c.render(r) : c.num ? won(r[c.key]) : r[c.key] ?? '—'))));
  const more = rows.length > limit ? h('p', { class: 'muted' }, '외 ' + (rows.length - limit) + '행') : null;
  return h('div', { class: 'tbl' }, h('table', {}, h('thead', {}, head), h('tbody', {}, body)), more);
}

// 아직 구현 전인 모듈 화면. 무엇을 만들어야 하는지(brief 의 로직·검증)를 그대로 보여 준다.
export function placeholder(meta) {
  return h('div', { class: 'card' },
    h('h2', {}, meta.name, ' ', pill('구현 전', 'warn')),
    h('p', {}, meta.plain),
    h('p', { class: 'muted' }, '지켜야 할 로직: ', meta.logic),
    meta.checks?.length ? h('ul', {}, meta.checks.map((c) => h('li', {}, c))) : null,
    meta.evidenceIds?.length ? h('p', { class: 'muted' }, '근거 자료: ', meta.evidenceIds.join(', ')) : null);
}
`;

T.decisionsJs = (brief, decisions) => `// GENERATED by seokit-fde scaffold.mjs from .fde/decisions.json — 손으로 고치지 말 것 (다시 생성된다).
export const PRACTICE = ${js({ id: brief.meta.practiceId, company: brief.meta.company, title: plain(brief.meta.title), oneLiner: plain(brief.meta.oneLiner) })};

export const DECISIONS = ${js((decisions.decisions ?? []).map((d) => ({
  id: d.id, kind: d.kind, question: d.question, status: d.status, choice: d.choice ?? null,
  invariant: d.invariant ?? null, assumeNow: d.provisional?.assumeNow ?? null, unblockBy: d.provisional?.unblockBy ?? null,
})))};
`;

T.rules = (decisions) => `// 판정 규칙 — 화면과 분리된 순수 함수. judgment 결정 하나 = 함수 하나.
// 입력은 seed/fixtures.json 의 row 와 같은 모양, 출력은 fixture 의 expect.<결정ID> 와 같은 모양.
// 구현은 tests/invariants.test.mjs 를 RED → GREEN 으로 만드는 순서로 한다 (tdd 스킬).
${judgmentDecisions(decisions).map((d) => `
/**
 * ${d.id}. ${oneLine(d.question)}
 * 선택: ${oneLine(d.choice)}
 * 불변식: ${oneLine(d.invariant)}
 * 검증: ${oneLine(d.verify)}
 */
export function ${fnName(d.id)}(row) {
  throw new Error('미구현: ${d.id}');
}
`).join('')}`;

T.moduleFile = (m) => `import { placeholder } from '../ui.js';

export const meta = ${js({ no: m.no, name: plain(m.name), plain: plain(m.plain), logic: plain(m.logic), checks: (m.checks ?? []).map(plain), evidenceIds: m.evidenceIds ?? [] })};

// ctx: { state, save(), rules, ui } — state.tables.<테이블> 이 시드/저장 데이터다.
export function render(root, ctx) {
  root.append(placeholder(meta));
}
`;

T.modulesIndex = (modules) => `${modules.map((m) => `import * as m${m.no} from './m${m.no}.js';`).join('\n')}

// 화면 순서 = brief 의 모듈 순서. 새 화면은 여기 추가한다.
export const MODULES = [${modules.map((m) => `m${m.no}`).join(', ')}];
`;

T.main = () => `import { PRACTICE, DECISIONS } from './decisions.js';
import { MODULES } from './modules/index.js';
import * as rules from './rules/index.js';
import * as store from './store.js';
import * as ui from './ui.js';

const { h, pill } = ui;
const root = document.getElementById('app');
let session = null;

const rowCount = (tables) => Object.values(tables ?? {}).reduce((n, rows) => n + rows.length, 0);

function provisionalBanner() {
  const prov = DECISIONS.filter((d) => d.status === 'provisional');
  if (!prov.length) return null;
  return h('div', { class: 'banner', role: 'status' },
    h('b', {}, '임시 결정 ' + prov.length + '건 위에서 동작합니다. '),
    prov.map((d) => h('div', {}, d.id + ' · ' + d.question + ' → 지금 가정: ' + d.assumeNow + ' (확정 조건: ' + d.unblockBy + ')')));
}

function layout(current) {
  const { state, persisted } = session;
  const meta = state.seedMeta ?? {};
  const nav = h('nav', { class: 'nav' }, MODULES.map((m) =>
    h('a', { href: '#/m' + m.meta.no, 'aria-current': m === current ? 'page' : null }, h('span', { class: 'no' }, String(m.meta.no).padStart(2, '0')), m.meta.name)));
  const view = h('div', {});
  const ctx = { state, save: () => store.save(state), rules, ui };
  try {
    current.render(view, ctx);
  } catch (err) {
    view.append(h('div', { class: 'card' }, pill('오류', 'bad'), ' ', err.message));
  }
  return h('div', { class: 'shell' },
    h('aside', { class: 'side' }, h('p', { class: 'brand' }, PRACTICE.company), h('p', { class: 'brand-sub' }, '실습 ' + PRACTICE.id), nav),
    h('main', { class: 'main' },
      h('div', { class: 'topbar' },
        h('div', {}, h('h1', {}, current.meta.name), h('div', { class: 'muted' }, PRACTICE.oneLiner)),
        h('div', {}, pill('합성 데이터 · seed ' + meta.seed + ' · ' + rowCount(state.tables) + '행', 'info'), ' ', persisted ? null : pill('저장 안 됨 — 이 창을 닫으면 사라집니다', 'warn'))),
      provisionalBanner(),
      view,
      h('div', { class: 'foot' },
        h('button', { onclick: async () => { session = await store.reset(); route(); } }, '시드로 초기화'),
        h('button', { onclick: () => store.download('fde-' + PRACTICE.id + '-data.json', JSON.stringify(state, null, 2)) }, '데이터 내보내기'),
        h('span', {}, '실제 고객 데이터가 아닌 비식별 합성 데이터입니다. 입력값은 이 브라우저에만 저장됩니다.'))));
}

function route() {
  const no = Number((location.hash.match(/^#\\/m(\\d+)/) ?? [])[1]);
  const current = MODULES.find((m) => m.meta.no === no) ?? MODULES[0];
  root.replaceChildren(layout(current));
}

async function boot() {
  try {
    session = await store.open();
    window.addEventListener('hashchange', route);
    route();
  } catch (err) {
    root.replaceChildren(h('p', { class: 'boot' }, '시작 실패: ' + err.message));
  }
}

boot();
`;

T.fixtures = (id, decisions) => js({
  schema: 'fde-fixtures/1',
  note: '판정이 갈리는 경계·예외 행만 손으로 쓴다. 대량 행은 generate.mjs(faker). 실제 고객 성명·연락처·계좌·거래 원문 금지.',
  practiceId: id,
  rows: [],
  _example: judgmentDecisions(decisions).slice(0, 1).map((d) => ({
    id: 'F01', table: 'records', proves: [d.id], why: '판정이 갈리는 바로 그 값 (예: 허용 한계 +1)',
    row: { '...': '입력 행' }, expect: { [d.id]: '이 행에 대한 기대 판정' },
  })),
}) + '\n';

T.generate = (id) => `// 시드 생성기 — 실행할 때마다 같은 결과가 나와야 한다 (v1/v2 비교·전일 대비 설명을 위해).
//   node seed/generate.mjs [--out app/data/seed.json]
// 두 층: ① seed/fixtures.json 의 경계값 행(손으로 씀, 판정을 증명) ② 아래 TABLES 의 대량 행(faker, seed 고정).
import fs from 'node:fs';
import { fakerKO as faker } from '@faker-js/faker';

const PRACTICE = '${id}';
const SEED = Number(PRACTICE);
const REF_DATE = '2026-01-01T00:00:00.000Z'; // 날짜도 고정 — 기본값(현재 시각)을 쓰면 실행마다 달라진다
faker.seed(SEED);
faker.setDefaultRefDate(REF_DATE);

// ── 대량 행: brief 의 엔티티에 맞춰 채운다. 경계값은 여기서 만들지 않는다(우연에 기대지 않는다). ──
// 이름은 faker 로 만든 가상값만 쓴다. 실제 거래처·지점·상호를 넣지 않는다.
const TABLES = {
  // records: {
  //   count: 200,
  //   make: (i) => ({ id: 'R' + String(i + 1).padStart(4, '0'), name: faker.company.name(), amount: faker.number.int({ min: 1_000, max: 5_000_000 }) }),
  // },
};

const fixtures = JSON.parse(fs.readFileSync(new URL('./fixtures.json', import.meta.url), 'utf8'));
const tables = {};
for (const [name, spec] of Object.entries(TABLES)) {
  tables[name] = Array.from({ length: spec.count }, (_, i) => spec.make(i));
}
for (const f of fixtures.rows) {
  (tables[f.table] ??= []).push({ ...f.row, _fixture: f.id });
}
if (!Object.keys(tables).length) {
  console.error('TABLES 와 fixtures.rows 가 모두 비어 있음 — 시드를 정의할 것');
  process.exit(1);
}

const out = { meta: { practiceId: PRACTICE, seed: SEED, refDate: REF_DATE, synthetic: true, generatedWith: '@faker-js/faker (ko)',
  counts: Object.fromEntries(Object.entries(tables).map(([k, v]) => [k, v.length])), fixtures: fixtures.rows.map((f) => f.id) }, tables };

const i = process.argv.indexOf('--out');
const target = i >= 0 ? process.argv[i + 1] : new URL('../app/data/seed.json', import.meta.url);
fs.mkdirSync(new URL('../app/data/', import.meta.url), { recursive: true });
fs.writeFileSync(target, JSON.stringify(out, null, 2) + '\\n');
console.log('seed ' + SEED + ' · ' + Object.entries(out.meta.counts).map(([k, v]) => k + ' ' + v).join(' · ') + ' · fixtures ' + fixtures.rows.length);
`;

T.tests = (decisions) => `// RED 목록 — fde-decide 의 judgment 결정마다 테스트 하나. 기대값은 seed/fixtures.json 의 expect 에 있다.
// 테스트 이름은 결정 ID 로 시작한다: fde-trace 가 이 이름으로 요구 → 코드 → 테스트를 잇는다.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as rules from '../app/src/rules/index.js';

const fixtures = JSON.parse(fs.readFileSync(new URL('../seed/fixtures.json', import.meta.url), 'utf8'));
const proving = (id) => fixtures.rows.filter((f) => f.proves.includes(id));
${judgmentDecisions(decisions).map((d) => `
test(${JSON.stringify(`${d.id} ${d.invariant}`)}, () => {
  // 검증: ${oneLine(d.verify)}
  const rows = proving('${d.id}');
  assert.ok(rows.length >= 2, '${d.id} 경계값 fixture 가 2개 미만');
  for (const f of rows) assert.deepEqual(rules.${fnName(d.id)}(f.row), f.expect['${d.id}'], f.id + ': ' + f.why);
});
`).join('')}`;

T.verify = () => `// 제출 전 한 번에 확인: ① fixture 모양 ② 시드 재현성(같은 seed → 같은 바이트) ③ 테스트.
//   node verify.mjs
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
import os from 'node:os';
import path from 'node:path';

let failed = 0;
const ok = (m) => console.log('  ✓ ' + m);
const bad = (m) => { failed++; console.log('  ✗ ' + m); };

console.log('1. fixture');
const fx = JSON.parse(fs.readFileSync('seed/fixtures.json', 'utf8'));
for (const f of fx.rows) {
  if (!f.why || !f.proves?.length || !f.expect) bad(f.id + ' 에 why·proves·expect 중 빠진 것이 있음');
}
if (fx.rows.length) ok(fx.rows.length + '개 경계값 행'); else bad('경계값 행 없음');

console.log('2. 시드 재현성');
const tmp = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'seed-')), 'seed.json');
execFileSync(process.execPath, ['seed/generate.mjs', '--out', tmp], { stdio: 'ignore' });
if (!fs.existsSync('app/data/seed.json')) bad('app/data/seed.json 없음 — npm run seed');
else if (fs.readFileSync(tmp, 'utf8') === fs.readFileSync('app/data/seed.json', 'utf8')) ok('다시 생성해도 app/data/seed.json 과 같다');
else bad('다시 생성한 시드가 app/data/seed.json 과 다르다 — npm run seed 후 커밋했나, 생성기에 고정 안 된 값이 있나');

console.log('3. 테스트');
try {
  execFileSync(process.execPath, ['--test', 'tests/**/*.test.mjs'], { stdio: 'inherit' });
  ok('전부 통과');
} catch {
  bad('실패한 테스트가 있음');
}

console.log(failed ? '\\n미통과 ' + failed + '건' : '\\n모두 통과');
process.exit(failed ? 1 : 0);
`;

T.runbook = (brief) => `# 실행·인계 안내 — 실습 ${brief.meta.practiceId}

${brief.meta.oneLiner}

## 실행

\`\`\`bash
npm install          # @faker-js/faker, wrangler (개발 도구만)
npm run seed         # app/data/seed.json 생성 (seed ${Number(brief.meta.practiceId)} 고정 → 항상 같은 데이터)
npm test             # 판정 규칙 테스트
npm run verify       # fixture · 시드 재현성 · 테스트 한 번에
npm run dev          # 로컬 미리보기 (wrangler dev)
npm run deploy       # Workers 정적 배포
\`\`\`

## 데이터

- 화면의 데이터는 **비식별 합성 데이터**다. 경계값 행은 \`seed/fixtures.json\` (행마다 무엇을 증명하는지 \`why\`), 나머지는 faker 로 만든다.
- 사용자가 고친 값은 그 브라우저의 localStorage 에만 남는다. 다른 기기·사람과 공유되지 않는다. "시드로 초기화" 로 되돌린다.

## 임시 결정

화면 상단 노란 띠가 아직 확정되지 않은 결정과 지금 적용 중인 가정이다. 확정되면 \`.fde/decisions.json\` 을 고치고 \`scaffold.mjs gen\` 으로 \`app/src/decisions.js\` 를 다시 만든다.
`;

// ---------- gen ----------
export function planFiles(brief, decisions, slug) {
  const id = brief.meta.practiceId;
  const files = [
    ['package.json', T.packageJson(id, slug)],
    ['wrangler.jsonc', T.wrangler(id, slug)],
    ['runbook.md', T.runbook(brief)],
    ['verify.mjs', T.verify()],
    ['app/index.html', T.indexHtml(brief)],
    ['app/styles.css', T.styles()],
    ['app/src/main.js', T.main()],
    ['app/src/store.js', T.store(id)],
    ['app/src/ui.js', T.ui()],
    ['app/src/decisions.js', T.decisionsJs(brief, decisions), { generated: true }],
    ['app/src/rules/index.js', T.rules(decisions)],
    ['app/src/modules/index.js', T.modulesIndex(brief.modules)],
    ...brief.modules.map((m) => [`app/src/modules/m${m.no}.js`, T.moduleFile(m)]),
    ['seed/fixtures.json', T.fixtures(id, decisions)],
    ['seed/generate.mjs', T.generate(id)],
    ['tests/invariants.test.mjs', T.tests(decisions)],
  ];
  return files.map(([rel, content, o]) => ({ rel, content, generated: !!o?.generated }));
}

function gen(dir) {
  const bp = path.join(dir, '.fde', 'brief.json');
  const dp = path.join(dir, '.fde', 'decisions.json');
  if (!fs.existsSync(bp) || !fs.existsSync(dp)) {
    console.error('.fde/brief.json 과 .fde/decisions.json 이 필요 — fde-brief, fde-decide 먼저');
    process.exit(2);
  }
  const brief = readJson(bp);
  const decisions = readJson(dp);
  const slug = path.basename(path.resolve(dir)).replace(/^\d{5}-?/, '') || 'app';
  const written = [];
  const kept = [];
  for (const f of planFiles(brief, decisions, slug)) {
    const abs = path.join(dir, f.rel);
    if (fs.existsSync(abs) && !f.generated) {
      kept.push(f.rel);
      continue;
    }
    fs.mkdirSync(path.dirname(abs), { recursive: true });
    fs.writeFileSync(abs, f.content);
    written.push(f.rel);
  }
  console.log(`작성 ${written.length}개${written.length ? ':\n  ' + written.join('\n  ') : ''}`);
  if (kept.length) console.log(`기존 유지 ${kept.length}개 (덮어쓰지 않음):\n  ${kept.join('\n  ')}`);
  console.log(`\nRED 목록 (judgment 결정 ${judgmentDecisions(decisions).length}개):`);
  for (const d of judgmentDecisions(decisions)) console.log(`  ${d.id} ${d.invariant}`);
}

function main() {
  const [cmd, dir] = process.argv.slice(2);
  if (!['gen', 'check'].includes(cmd) || !dir) {
    console.error('usage: scaffold.mjs <gen|check> <projectDir>');
    process.exit(64);
  }
  if (cmd === 'gen') return gen(dir);
  const errs = checkScaffold(dir);
  if (errs.length) {
    console.error(`[뼈대 미완] ${errs.length}건:`);
    for (const x of errs) console.error(`  - ${x}`);
    process.exit(1);
  }
  console.log('[뼈대 통과] 파일·경계값 fixture·시드·RED 목록이 결정 기록과 맞습니다.');
}

if (import.meta.url === `file://${process.argv[1]}`) main();
