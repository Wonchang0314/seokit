#!/usr/bin/env node
// 고정 스택 뼈대 생성기: React SPA(Vite+ + Base UI + Tailwind, pnpm) + 브라우저 저장(localStorage) + Workers 정적 배포 + faker 시드.
//
//   node scaffold.mjs gen   <projectDir>   # .fde/brief.json + decisions/*.md → app/ seed/ tests/ verify.mjs ...
//   node scaffold.mjs check <projectDir>   # 뼈대·시드·RED 목록이 결정 기록과 맞는지 검사 (exit 1 = 미완)
//
// 원칙
// - 이미 있는 파일은 덮어쓰지 않는다. 예외: GENERATED 표시 파일(app/src/decisions.js)은 결정 기록에서 다시 만든다.
// - 판정 규칙은 React 를 모르는 순수 JS 함수(app/src/rules/index.js). 테스트는 vp test(Vitest)로 규칙만 부른다.
//   judgment 결정 하나 = 함수 하나 = RED 테스트 하나.
// - 경계값은 손으로 쓴 seed/fixtures.json 에만 있다. 행마다 proves(증명하는 결정)·why·expect(기대 판정)를 단다.
//   대량 행은 seed/generate.mjs 가 faker.seed(<실습번호>) + 고정 기준일로 만든다 → 실행마다 같은 숫자.

import fs from 'node:fs';
import path from 'node:path';
import { loadDecisions } from './decisions.mjs';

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
    'package.json', 'pnpm-workspace.yaml', 'vite.config.ts', 'tsconfig.json', 'wrangler.jsonc', 'verify.mjs', 'runbook.md',
    'app/index.html', 'app/src/main.tsx', 'app/src/app.tsx', 'app/src/store.ts', 'app/src/ui.tsx',
    'app/src/ds/tokens.css', 'app/src/ds/ui/button.tsx',
    'app/src/decisions.js', 'app/src/rules/index.js', 'app/src/modules/index.ts',
    'seed/fixtures.json', 'seed/generate.mjs', 'tests/invariants.test.mjs', 'app/data/seed.json',
  ];
  for (const f of REQUIRED) if (!files.exists(f)) e.push(`${f} 없음${f === 'app/data/seed.json' ? ' — pnpm seed' : ''}`);

  const judg = judgmentDecisions(decisions);

  const fxText = files.read('seed/fixtures.json');
  let fx = null;
  if (fxText) {
    try { fx = JSON.parse(fxText); } catch { e.push('seed/fixtures.json 이 JSON 이 아님'); }
  }
  if (fx) {
    if (fx.schema !== 'fde-fixtures/1') e.push(`fixtures.schema 는 'fde-fixtures/1'`);
    const rows = fx.rows ?? [];
    if (!rows.length && judg.length) e.push('fixtures.rows 가 비어 있음 — 판정이 갈리는 경계·예외 행을 손으로 쓸 것');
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
      if (!proves.length) e.push(`fixture ${at} proves 없음 — 어느 결정·규칙을 증명하나`);
      for (const id of proves) {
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
      for (const r of fx?.rows ?? []) if (!inSeed.has(r.id)) e.push(`seed.json 에 fixture ${r.id} 가 없음 — pnpm seed 다시`);
    } catch { e.push('app/data/seed.json 이 JSON 이 아님'); }
  }

  // 배포되는 폴더가 빌드 결과가 아니면 소스(.tsx)가 그대로 올라가 빈 화면이 된다.
  const wranglerText = files.read('wrangler.jsonc');
  if (wranglerText && !/"directory"\s*:\s*"\.\/dist"/.test(wranglerText)) e.push('wrangler.jsonc assets.directory 가 ./dist 가 아님');

  const testText = files.read('tests/invariants.test.mjs') ?? '';
  const rulesText = files.read('app/src/rules/index.js') ?? '';
  if (/from\s+['"](react|react-dom|@base-ui)|\.tsx['"]/.test(rulesText)) e.push('rules/index.js 가 화면 코드를 import 함 — 규칙은 React 를 모르는 순수 함수여야 한다');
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
  const bp = path.join(dir, '.fde', 'brief.json');
  const brief = fs.existsSync(bp) ? readJson(bp) : null;
  return checkScaffoldWith(files, loadDecisions(dir, brief), brief?.meta?.practiceId);
}

// ---------- templates ----------
const T = {};

// Vite+ 는 vite 를 자체 코어로, vitest 를 한 벌로 고정해야 한다 → 세 버전은 함께 올린다.
//   확인: pnpm exec vp toolchain vite-plus-core · pnpm exec vp toolchain vitest
const PNPM = '12.23.0';
const VITE_PLUS = '1.8.0';
const VITE_PLUS_CORE = '8.3.8001';
const VITEST = '5.1.1';

T.packageJson = (id, slug) => js({
  name: `fde-${id}-${slug}`.toLowerCase().replace(/[^a-z0-9-]/g, '-'),
  private: true,
  type: 'module',
  packageManager: `pnpm@${PNPM}`,
  engines: { node: '^22.18.0 || ^24.11.0 || >=26.0.0' },
  scripts: {
    dev: 'vp dev',
    build: 'vp build',
    check: 'vp check',
    fix: 'vp check --fix',
    test: 'vp test',
    seed: 'node seed/generate.mjs',
    verify: 'node verify.mjs',
    preview: 'vp build && wrangler dev',
    deploy: 'node verify.mjs && wrangler deploy',
  },
  dependencies: { '@base-ui/react': '^1.9.0', react: '^19.3.0', 'react-dom': '^19.3.0' },
  devDependencies: {
    '@faker-js/faker': '^9.0.0',
    '@tailwindcss/vite': '^4.3.0',
    '@types/react': '^19.3.0',
    '@types/react-dom': '^19.3.0',
    '@vitejs/plugin-react': '^6.3.0',
    tailwindcss: '^4.3.0',
    'vite-plus': VITE_PLUS,
    wrangler: '^4.0.0',
  },
}) + '\n';

T.pnpmWorkspace = () => `# Vite+ 는 vite 를 자체 코어로, vitest 를 한 벌로 쓴다. vite-plus 를 올릴 때 함께 올린다.
overrides:
  vite@*: npm:@voidzero-dev/vite-plus-core@${VITE_PLUS_CORE}
  vitest@*: ${VITEST}

# 설치 스크립트는 실행하지 않는다 (공급망 위험). 실행이 꼭 필요한 패키지만 true 로 바꾼다.
allowBuilds:
  esbuild: false
  workerd: false
`;

T.wrangler = (id, slug) => `{
  // vp build 결과(dist)를 Workers 정적 자산으로 배포한다. 서버 코드·DB 없음 — 데이터는 브라우저(localStorage)에만 남는다.
  "name": "${`fde-${id}-${slug}`.toLowerCase().replace(/[^a-z0-9-]/g, '-').slice(0, 60)}",
  "compatibility_date": "2026-11-01",
  "assets": { "directory": "./dist", "not_found_handling": "single-page-application" }
}
`;

T.indexHtml = (brief) => `<!doctype html>
<html lang="ko">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${brief.meta.company} · ${brief.meta.practiceId}</title>
</head>
<body>
<div id="root"></div>
<script type="module" src="/src/main.tsx"></script>
</body>
</html>
`;

T.viteConfig = () => `import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite-plus';

export default defineConfig({
  root: 'app',
  plugins: [react(), tailwindcss()],
  build: { outDir: '../dist', emptyOutDir: true },
  // 테스트는 app 밖(tests/)에 있고 브라우저 없이 규칙만 부른다.
  test: { root: '.', include: ['tests/**/*.test.mjs'], environment: 'node' },
  fmt: {
    singleQuote: true,
    printWidth: 140,
    // 생성물과 기록은 손대지 않는다. 시드는 바이트까지 같아야 한다.
    ignorePatterns: ['.fde/**', 'pitch/**', 'dist/**', '**/*.md', 'app/data/**', 'app/src/decisions.js', 'pnpm-lock.yaml'],
  },
  lint: {
    ignorePatterns: ['dist/**', '.fde/**', 'pitch/**'],
    options: { typeAware: true, typeCheck: true },
  },
});
`;

T.tsconfig = () => js({
  compilerOptions: {
    target: 'ES2022', lib: ['ES2022', 'DOM', 'DOM.Iterable'], module: 'ESNext', moduleResolution: 'bundler', jsx: 'react-jsx',
    strict: true, skipLibCheck: true, noEmit: true, allowJs: true, checkJs: false, resolveJsonModule: true, types: ['vite-plus/client'],
  },
  include: ['app/src'],
}) + '\n';

T.gitignore = () => `node_modules
dist
.wrangler
`;

T.tokens = () => `/*
 * 디자인 토큰. 1층 원시값(--p-*)은 이 파일 안에서만, 화면은 2층 역할(--color-*)만 쓴다.
 * Tailwind 기본 팔레트는 initial 로 지운다 — bg-blue-500 같은 클래스는 생성되지 않는다.
 * 고객 브랜드가 정해지면 --p-brand 와 필요한 값만 바꾼다. 역할 이름은 바꾸지 않는다.
 */
@import "tailwindcss";

:root {
  --p-n0: #ffffff;
  --p-n50: #f6f6f6;
  --p-n100: #f0f0f0;
  --p-n200: #e9e9e9;
  --p-n300: #e0e0e0;
  --p-n500: #868686;
  --p-n600: #6a6a6a;
  --p-n700: #545454;
  --p-n800: #383838;
  --p-n900: #1e1e1e;
  --p-brand: #1e1e1e;
  --p-red-50: #fcefee;
  --p-red-600: #bd2226;
  --p-red-700: #9c1a1e;
  --p-amber-50: #fdf3dc;
  --p-amber-700: #855300;
}

@theme {
  --color-*: initial;
  --radius-*: initial;
  --shadow-*: initial;
  --text-*: initial;
  --font-*: initial;

  --color-transparent: transparent;
  --color-current: currentColor;
  --color-canvas: var(--p-n50);
  --color-surface: var(--p-n0);
  --color-sunken: var(--p-n100);
  --color-selected: var(--p-n200);
  --color-line: var(--p-n300);
  --color-line-strong: var(--p-n500);
  --color-ink: var(--p-n900);
  --color-ink-soft: var(--p-n700);
  --color-ink-faint: var(--p-n600);
  --color-action: var(--p-n900);
  --color-action-hover: var(--p-n800);
  --color-on-action: var(--p-n0);
  --color-focus: var(--p-n900);
  --color-brand: var(--p-brand); /* 셸에서만 */
  --color-blocked: var(--p-red-600); /* 콘텐츠의 차단·오류 */
  --color-blocked-hover: var(--p-red-700);
  --color-blocked-tint: var(--p-red-50);
  --color-hold: var(--p-amber-700); /* 보류·임시 결정 */
  --color-hold-tint: var(--p-amber-50);

  --radius-sm: 2px;
  --radius-md: 4px;
  --radius-lg: 6px;
  --radius-full: 9999px;
  --shadow-pop: 0 8px 24px -8px rgb(0 0 0 / 0.24);

  --font-sans: "Pretendard Variable", Pretendard, "Apple SD Gothic Neo", "Malgun Gothic", sans-serif;
  --text-xs: 12px;
  --text-xs--line-height: 16px;
  --text-sm: 13px;
  --text-sm--line-height: 20px;
  --text-base: 14px;
  --text-base--line-height: 20px;
  --text-lg: 16px;
  --text-lg--line-height: 24px;
  --text-xl: 20px;
  --text-xl--line-height: 28px;
}

@layer base {
  :root { color-scheme: light; }
  body {
    position: relative; /* Base UI: iOS 26 Safari 배경막 */
    background: var(--color-canvas);
    color: var(--color-ink);
    font-family: var(--font-sans);
    font-size: var(--text-base);
    line-height: var(--text-base--line-height);
    font-variant-numeric: tabular-nums;
    word-break: keep-all;
  }
  #root { isolation: isolate; } /* Base UI: 팝업 쌓임 맥락 분리 */
  :focus-visible { outline: 2px solid var(--color-focus); outline-offset: 1px; }
}

@media (prefers-reduced-motion: reduce) {
  *, ::before, ::after { transition-duration: 0.01ms !important; animation-duration: 0.01ms !important; }
}
`;

T.button = () => `import { Button as Base } from '@base-ui/react/button';
import type { ComponentProps } from 'react';

const base =
  'inline-flex shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-md font-medium select-none transition-colors duration-100 data-disabled:cursor-not-allowed data-disabled:border-line data-disabled:bg-sunken data-disabled:text-ink-faint';
const size = { sm: 'h-7 px-2.5 text-xs', md: 'h-8 px-3 text-sm' };
const variant = {
  primary: 'border border-action bg-action text-on-action hover:not-data-disabled:bg-action-hover',
  secondary: 'border border-line-strong bg-surface text-ink hover:not-data-disabled:bg-sunken',
  ghost: 'border border-transparent text-ink-soft hover:not-data-disabled:bg-sunken hover:not-data-disabled:text-ink',
  danger: 'border border-blocked bg-surface text-blocked hover:not-data-disabled:bg-blocked-tint',
};
type Props = Omit<ComponentProps<typeof Base>, 'className'> & { variant?: keyof typeof variant; size?: keyof typeof size };

/** 기본값은 secondary. primary 는 화면에 하나만 두기 위해 명시해야 한다. */
export function Button({ variant: v = 'secondary', size: s = 'md', ...props }: Props) {
  return <Base className={[base, size[s], variant[v]].join(' ')} {...props} />;
}
`;

T.store = (id) => `// 브라우저 저장소. 서버·DB 없음 — 데이터는 이 브라우저에만 남는다.
// 저장이 막힌 환경(사생활 보호 창 등)에서도 화면은 시드로 동작해야 하므로 모든 접근을 try/catch 로 감싼다.
export type Row = Record<string, any>;
export type SeedMeta = { seed: number; refDate: string; synthetic: boolean; counts: Record<string, number> };
export type State = { version: 1; seedMeta: SeedMeta; tables: Record<string, Row[]>; log: Row[] };
export type Session = { state: State; persisted: boolean };

const KEY = 'fde-${id}-v1';
// glob 으로 받으면 시드가 아직 없을 때 빌드가 깨지지 않고 아래에서 안내할 수 있다.
const SEEDS = import.meta.glob<{ meta: SeedMeta; tables: Record<string, Row[]> }>('../data/seed.json', { import: 'default' });

function read(): State | null {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function save(state: State): boolean {
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
    return true;
  } catch {
    return false;
  }
}

export async function open(): Promise<Session> {
  const saved = read();
  if (saved) return { state: saved, persisted: true };
  const load = SEEDS['../data/seed.json'];
  if (!load) throw new Error('app/data/seed.json 없음 — pnpm seed');
  const seed = await load();
  const state: State = { version: 1, seedMeta: seed.meta, tables: seed.tables, log: [] };
  return { state, persisted: save(state) };
}

export async function reset(): Promise<Session> {
  try {
    localStorage.removeItem(KEY);
  } catch {
    /* 저장소가 막혀 있으면 지울 것도 없다 */
  }
  return open();
}

export function download(filename: string, text: string, type = 'application/json') {
  const url = URL.createObjectURL(new Blob([text], { type }));
  Object.assign(document.createElement('a'), { href: url, download: filename }).click();
  URL.revokeObjectURL(url);
}

export function toCsv(rows: Row[]): string {
  if (!rows.length) return '';
  const cols = Object.keys(rows[0]).filter((k) => !k.startsWith('_'));
  const cell = (v: Row[string]) => '"' + String(v ?? '').replaceAll('"', '""') + '"';
  return '\\ufeff' + [cols.map(cell).join(','), ...rows.map((r) => cols.map((c) => cell(r[c])).join(','))].join('\\n');
}
`;

T.ui = () => `// 모든 모듈이 같이 쓰는 화면 조각. 색·크기는 ds/tokens.css 의 역할 이름만 쓴다.
import type { ComponentType, ReactNode } from 'react';
import type * as Rules from './rules/index.js';
import type { Row, State } from './store';

export type ModuleMeta = { no: number; name: string; plain: string; logic: string; checks: string[]; evidenceIds: string[] };
/** update 는 복사본을 고치게 하고, 저장과 다시 그리기를 함께 한다. state 를 직접 바꾸지 않는다. */
export type ModuleProps = { state: State; update: (change: (draft: State) => void) => void; rules: typeof Rules };
export type Module = { meta: ModuleMeta; View: ComponentType<ModuleProps> };

const TONE = {
  neutral: 'border-line text-ink-soft',
  hold: 'border-transparent bg-hold-tint text-hold',
  blocked: 'border-transparent bg-blocked-tint text-blocked',
};
export function Pill({ tone = 'neutral', children }: { tone?: keyof typeof TONE; children: ReactNode }) {
  return <span className={'inline-flex h-6 items-center rounded-sm border px-1.5 text-xs font-medium whitespace-nowrap ' + TONE[tone]}>{children}</span>;
}

export function Card({ children }: { children: ReactNode }) {
  return <section className="flex flex-col gap-2 rounded-md border border-line bg-surface p-4">{children}</section>;
}

const fmt = new Intl.NumberFormat('ko-KR');
export const won = (n: unknown) => (n == null || Number.isNaN(Number(n)) ? '—' : fmt.format(Number(n)));

export type Column = { key: string; label?: string; num?: boolean; render?: (row: Row) => ReactNode };
export function DataTable({ rows, columns, limit = 200 }: { rows: Row[]; columns: Column[]; limit?: number }) {
  return (
    <div className="overflow-x-auto rounded-md border border-line bg-surface">
      <table className="w-full border-collapse text-sm">
        <thead>
          <tr className="bg-sunken text-xs text-ink-soft">
            {columns.map((c) => <th key={c.key} className={'h-9 px-3 font-semibold ' + (c.num ? 'text-right' : 'text-left')}>{c.label ?? c.key}</th>)}
          </tr>
        </thead>
        <tbody>
          {rows.slice(0, limit).map((r, i) => (
            <tr key={r.id ?? i} className="border-t border-line hover:bg-canvas" title={r._fixture ? '경계값 fixture ' + r._fixture : undefined}>
              {columns.map((c, n) => (
                <td key={c.key} className={'h-9 px-3 ' + (c.num ? 'text-right ' : '') + (r._fixture && n === 0 ? 'shadow-[inset_3px_0_var(--color-hold)]' : '')}>
                  {c.render ? c.render(r) : c.num ? won(r[c.key]) : (r[c.key] ?? '—')}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      {rows.length > limit && <p className="p-3 text-sm text-ink-faint">외 {rows.length - limit}행</p>}
    </div>
  );
}

/** 아직 구현 전인 모듈 화면. 무엇을 만들어야 하는지(brief 의 로직·검증)를 그대로 보여 준다. */
export function Placeholder({ meta }: { meta: ModuleMeta }) {
  return (
    <Card>
      <h2 className="flex items-center gap-2 text-lg font-semibold">{meta.name} <Pill tone="hold">구현 전</Pill></h2>
      <p>{meta.plain}</p>
      <p className="text-ink-soft">지켜야 할 로직: {meta.logic}</p>
      {meta.checks.length > 0 && <ul className="list-disc pl-5 text-sm">{meta.checks.map((c) => <li key={c}>{c}</li>)}</ul>}
      {meta.evidenceIds.length > 0 && <p className="text-sm text-ink-faint">근거 자료: {meta.evidenceIds.join(', ')}</p>}
    </Card>
  );
}
`;

T.decisionsJs = (brief, decisions) => `// GENERATED by seokit-fde scaffold.mjs from decisions/*.md — 손으로 고치지 말 것 (다시 생성된다).
export const PRACTICE = ${js({ id: brief.meta.practiceId, company: brief.meta.company, title: plain(brief.meta.title), oneLiner: plain(brief.meta.oneLiner) })};

export const DECISIONS = ${js((decisions.decisions ?? []).map((d) => ({
  id: d.id, kind: d.kind, question: d.question, status: d.status, choice: d.choice ?? null,
  invariant: d.invariant ?? null, assumeNow: d.provisional?.assumeNow ?? null, unblockBy: d.provisional?.unblockBy ?? null,
})))};
`;

T.rules = (decisions) => `// 판정 규칙 — React 를 모르는 순수 함수. 화면 코드를 import 하지 않는다. judgment 결정 하나 = 함수 하나.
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
`).join('') || '\nexport {};\n'}`;

T.moduleFile = (m) => `import { Placeholder, type ModuleMeta, type ModuleProps } from '../ui';

export const meta: ModuleMeta = ${js({ no: m.no, name: plain(m.name), plain: plain(m.plain), logic: plain(m.logic), checks: (m.checks ?? []).map(plain), evidenceIds: m.evidenceIds ?? [] })};

// state.tables.<테이블> 이 시드/저장 데이터, rules.<결정ID> 가 판정 함수다.
export function View(_props: ModuleProps) {
  return <Placeholder meta={meta} />;
}
`;

T.modulesIndex = (modules) => `import type { Module } from '../ui';
${modules.map((m) => `import * as m${m.no} from './m${m.no}';`).join('\n')}

// 화면 순서 = brief 의 모듈 순서. 새 화면은 여기 추가한다. 라우트는 #/m<번호>.
export const MODULES: Module[] = [${modules.map((m) => `m${m.no}`).join(', ')}];
`;

T.main = () => `import { createRoot } from 'react-dom/client';
import './ds/tokens.css';
import { App } from './app';

createRoot(document.getElementById('root')!).render(<App />);
`;

T.app = () => `import { Component, useEffect, useState, useSyncExternalStore, type ReactNode } from 'react';
import { PRACTICE, DECISIONS } from './decisions.js';
import { Button } from './ds/ui/button';
import { MODULES } from './modules';
import * as rules from './rules/index.js';
import * as store from './store';
import { Card, Pill } from './ui';

// decisions.js 는 생성물이라 null 뿐인 열이 생긴다. 쓰는 모양을 여기서 고정한다.
const PROVISIONAL = (DECISIONS as { id: string; question: string; status: string; assumeNow: string | null; unblockBy: string | null }[]).filter((d) => d.status === 'provisional');

/** 한 모듈의 오류(미구현 규칙 포함)가 앱 전체를 비우지 않게 막는다. */
class ModuleBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  state = { error: null as Error | null };
  static getDerivedStateFromError(error: Error) {
    return { error };
  }
  render() {
    if (!this.state.error) return this.props.children;
    return <Card><div className="flex items-center gap-2"><Pill tone="blocked">오류</Pill> {this.state.error.message}</div></Card>;
  }
}

/** 확정되지 않은 결정은 숨길 수 없다. 이 띠를 지우지 않는다. */
function ProvisionalBanner() {
  if (!PROVISIONAL.length) return null;
  return (
    <div role="status" className="flex flex-col gap-1 rounded-md border border-hold bg-hold-tint px-3 py-2 text-sm">
      <b className="text-hold">임시 결정 {PROVISIONAL.length}건 위에서 동작합니다.</b>
      {PROVISIONAL.map((d) => <div key={d.id}>{d.id} · {d.question} → 지금 가정: {d.assumeNow} (확정 조건: {d.unblockBy})</div>)}
    </div>
  );
}

const subscribeHash = (cb: () => void) => {
  window.addEventListener('hashchange', cb);
  return () => window.removeEventListener('hashchange', cb);
};

export function App() {
  const hash = useSyncExternalStore(subscribeHash, () => location.hash);
  const [session, setSession] = useState<store.Session | null>(null);
  const [failed, setFailed] = useState('');
  useEffect(() => {
    store.open().then(setSession, (err: Error) => setFailed(err.message));
  }, []);

  if (failed) return <p className="p-10 text-blocked">시작 실패: {failed}</p>;
  if (!session) return <p className="p-10 text-ink-faint">불러오는 중…</p>;

  const { state, persisted } = session;
  const no = Number(hash.match(/^#\\/m(\\d+)/)?.[1]);
  const current = MODULES.find((m) => m.meta.no === no) ?? MODULES[0];
  const rowCount = Object.values(state.tables).reduce((n, rows) => n + rows.length, 0);
  const update = (change: (draft: store.State) => void) => {
    const draft = structuredClone(state);
    change(draft);
    setSession({ state: draft, persisted: store.save(draft) });
  };

  return (
    <div className="flex min-h-dvh flex-col md:flex-row">
      <aside className="shrink-0 border-line bg-surface max-md:border-b md:sticky md:top-0 md:h-dvh md:w-56 md:overflow-y-auto md:border-r">
        <div className="px-4 py-3">
          <p className="text-lg font-bold text-brand">{PRACTICE.company}</p>
          <p className="text-xs text-ink-faint">실습 {PRACTICE.id}</p>
        </div>
        <nav aria-label="업무" className="flex overflow-x-auto pb-2 md:flex-col">
          {MODULES.map(({ meta }) => {
            const on = meta.no === current.meta.no;
            return (
              <a key={meta.no} href={'#/m' + meta.no} aria-current={on ? 'page' : undefined}
                className={'flex min-h-9 items-center gap-2 px-4 py-2 text-sm max-md:whitespace-nowrap ' + (on ? 'bg-selected font-semibold shadow-[inset_3px_0_var(--color-brand)]' : 'text-ink-soft hover:bg-sunken')}>
                <span className="text-xs text-ink-faint">{String(meta.no).padStart(2, '0')}</span>{meta.name}
              </a>
            );
          })}
        </nav>
      </aside>
      <main className="flex min-w-0 flex-1 flex-col gap-4 p-5">
        <header className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0"><h1 className="text-xl font-semibold">{current.meta.name}</h1><p className="text-sm text-ink-faint">{PRACTICE.oneLiner}</p></div>
          <div className="flex flex-wrap gap-2">
            <Pill>합성 데이터 · seed {state.seedMeta.seed} · {rowCount}행</Pill>
            {!persisted && <Pill tone="hold">저장 안 됨 — 이 창을 닫으면 사라집니다</Pill>}
          </div>
        </header>
        <ProvisionalBanner />
        <ModuleBoundary key={current.meta.no}><current.View state={state} update={update} rules={rules} /></ModuleBoundary>
        <footer className="mt-auto flex flex-wrap items-center gap-2 pt-4 text-xs text-ink-faint">
          <Button size="sm" onClick={() => store.reset().then(setSession, (err: Error) => setFailed(err.message))}>시드로 초기화</Button>
          <Button size="sm" onClick={() => store.download('fde-' + PRACTICE.id + '-data.json', JSON.stringify(state, null, 2))}>데이터 내보내기</Button>
          <span>실제 고객 데이터가 아닌 비식별 합성 데이터입니다. 입력값은 이 브라우저에만 저장됩니다.</span>
        </footer>
      </main>
    </div>
  );
}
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

T.tests = (decisions) => !judgmentDecisions(decisions).length ? `// 기록된 judgment 결정이 없다. 규칙을 구현하기 전에 설계 기록을 보고 규칙마다 테스트를 쓴다.
import { test } from 'vite-plus/test';

test.todo('설계 기록의 규칙마다 테스트 추가');
` : `// RED 목록 — judgment 결정 기록(decisions/*.md)마다 테스트 하나. 기대값은 seed/fixtures.json 의 expect 에 있다.
// 테스트 이름은 결정 ID 로 시작한다: fde-trace 가 이 이름으로 요구 → 코드 → 테스트를 잇는다.
import fs from 'node:fs';
import { expect, test } from 'vite-plus/test';
import * as rules from '../app/src/rules/index.js';

const fixtures = JSON.parse(fs.readFileSync(new URL('../seed/fixtures.json', import.meta.url), 'utf8'));
const proving = (id) => fixtures.rows.filter((f) => f.proves.includes(id));
${judgmentDecisions(decisions).map((d) => `
test(${JSON.stringify(`${d.id} ${d.invariant}`)}, () => {
  // 검증: ${oneLine(d.verify)}
  const rows = proving('${d.id}');
  expect(rows.length, '${d.id} 경계값 fixture 가 2개 미만').toBeGreaterThanOrEqual(2);
  for (const f of rows) expect(rules.${fnName(d.id)}(f.row), f.id + ': ' + f.why).toEqual(f.expect['${d.id}']);
});
`).join('')}`;

T.verify = () => `// 제출 전 한 번에 확인: ① fixture 모양 ② 시드 재현성(같은 seed → 같은 바이트) ③ 테스트 ④ 검사(포맷·린트·타입) ⑤ 빌드.
//   pnpm verify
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
if (!fs.existsSync('app/data/seed.json')) bad('app/data/seed.json 없음 — pnpm seed');
else if (fs.readFileSync(tmp, 'utf8') === fs.readFileSync('app/data/seed.json', 'utf8')) ok('다시 생성해도 app/data/seed.json 과 같다');
else bad('다시 생성한 시드가 app/data/seed.json 과 다르다 — pnpm seed 후 커밋했나, 생성기에 고정 안 된 값이 있나');

// 전역 vp 가 아니라 이 프로젝트에 고정된 vp 를 쓴다.
const vp = path.join('node_modules', '.bin', process.platform === 'win32' ? 'vp.cmd' : 'vp');
const STEPS = [['3. 테스트', ['test']], ['4. 포맷·린트·타입', ['check']], ['5. 빌드', ['build']]];
for (const [label, args] of STEPS) {
  console.log(label);
  try {
    execFileSync(vp, args, { stdio: 'inherit', shell: process.platform === 'win32' });
    ok('vp ' + args.join(' '));
  } catch {
    bad('vp ' + args.join(' ') + ' 실패');
  }
}

console.log(failed ? '\\n미통과 ' + failed + '건' : '\\n모두 통과');
process.exit(failed ? 1 : 0);
`;

T.runbook = (brief) => `# 실행·인계 안내 — 실습 ${brief.meta.practiceId}

${brief.meta.oneLiner}

## 실행

\`\`\`bash
npm install -g pnpm  # 처음 한 번. Node ^22.18 · ^24.11 · 26 이상
pnpm install
pnpm seed            # app/data/seed.json 생성 (seed ${Number(brief.meta.practiceId)} 고정 → 항상 같은 데이터)
pnpm dev             # 개발 서버
pnpm test            # 판정 규칙 테스트
pnpm check           # 포맷 · 린트 · 타입 (고치기: pnpm fix)
pnpm verify          # fixture · 시드 재현성 · 테스트 · 검사 · 빌드 한 번에
pnpm preview         # 빌드 결과를 Workers 환경으로 미리보기
pnpm run deploy      # verify 통과 후 배포. run 을 빼면 pnpm 내장 명령이 돈다
\`\`\`

## 어디를 고치나

| 고칠 것 | 파일 |
|---|---|
| 판정 규칙 | \`app/src/rules/index.js\` (React 를 모르는 순수 함수) |
| 화면 | \`app/src/modules/m<번호>.tsx\` |
| 색·글자·크기 | \`app/src/ds/tokens.css\` |
| Base UI 래퍼 | \`app/src/ds/ui/\` |

## 데이터

- 화면의 데이터는 **비식별 합성 데이터**다. 경계값 행은 \`seed/fixtures.json\` (행마다 무엇을 증명하는지 \`why\`), 나머지는 faker 로 만든다.
- 사용자가 고친 값은 그 브라우저의 localStorage 에만 남는다. 다른 기기·사람과 공유되지 않는다. "시드로 초기화" 로 되돌린다.

## 임시 결정

화면 상단 호박색 띠가 아직 확정되지 않은 결정과 지금 적용 중인 가정이다. 확정되면 결정 기록(\`decisions/NNNN-*.md\`)의 status 를 확정으로 고치고 \`scaffold.mjs decisions\` 로 \`app/src/decisions.js\` 만 다시 만든다.
`;

// ---------- gen ----------
export function planFiles(brief, decisions, slug) {
  const id = brief.meta.practiceId;
  const files = [
    ['package.json', T.packageJson(id, slug)],
    ['wrangler.jsonc', T.wrangler(id, slug)],
    ['runbook.md', T.runbook(brief)],
    ['verify.mjs', T.verify()],
    ['pnpm-workspace.yaml', T.pnpmWorkspace()],
    ['vite.config.ts', T.viteConfig()],
    ['tsconfig.json', T.tsconfig()],
    ['.gitignore', T.gitignore()],
    ['app/index.html', T.indexHtml(brief)],
    ['app/src/main.tsx', T.main()],
    ['app/src/app.tsx', T.app()],
    ['app/src/store.ts', T.store(id)],
    ['app/src/ui.tsx', T.ui()],
    ['app/src/ds/tokens.css', T.tokens()],
    ['app/src/ds/ui/button.tsx', T.button()],
    ['app/src/decisions.js', T.decisionsJs(brief, decisions), { generated: true }],
    ['app/src/rules/index.js', T.rules(decisions)],
    ['app/src/modules/index.ts', T.modulesIndex(brief.modules)],
    ...brief.modules.map((m) => [`app/src/modules/m${m.no}.tsx`, T.moduleFile(m)]),
    ['seed/fixtures.json', T.fixtures(id, decisions)],
    ['seed/generate.mjs', T.generate(id)],
    ['tests/invariants.test.mjs', T.tests(decisions)],
  ];
  return files.map(([rel, content, o]) => ({ rel, content, generated: !!o?.generated }));
}

function gen(dir) {
  const bp = path.join(dir, '.fde', 'brief.json');
  if (!fs.existsSync(bp)) {
    console.error('.fde/brief.json 이 필요 — fde-brief 먼저');
    process.exit(2);
  }
  const brief = readJson(bp);
  const decisions = loadDecisions(dir, brief);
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

// 결정 기록이 바뀌었을 때 생성물(app/src/decisions.js)만 다시 만든다. 뼈대가 없으면 아무것도 만들지 않는다.
function regenDecisions(dir) {
  const rel = 'app/src/decisions.js';
  if (!fs.existsSync(path.join(dir, 'app', 'src'))) {
    console.log('app/src 없음 — 뼈대 전이라 건너뜀 (scaffold 때 함께 생성됨)');
    return;
  }
  const brief = readJson(path.join(dir, '.fde', 'brief.json'));
  const decisions = loadDecisions(dir, brief);
  const slug = path.basename(path.resolve(dir)).replace(/^\d{5}-?/, '') || 'app';
  const f = planFiles(brief, decisions, slug).find((x) => x.rel === rel);
  fs.writeFileSync(path.join(dir, rel), f.content);
  console.log(`작성: ${rel} (결정 ${(decisions?.decisions ?? []).length}개)`);
}

function main() {
  const [cmd, dir] = process.argv.slice(2);
  if (!['gen', 'check', 'decisions'].includes(cmd) || !dir) {
    console.error('usage: scaffold.mjs <gen|check|decisions> <projectDir>');
    process.exit(64);
  }
  if (cmd === 'gen') return gen(dir);
  if (cmd === 'decisions') return regenDecisions(dir);
  const errs = checkScaffold(dir);
  if (errs.length) {
    console.error(`[뼈대 미완] ${errs.length}건:`);
    for (const x of errs) console.error(`  - ${x}`);
    process.exit(1);
  }
  console.log('[뼈대 통과] 파일·경계값 fixture·시드·RED 목록이 결정 기록과 맞습니다.');
}

if (import.meta.url === `file://${process.argv[1]}`) main();
