// scaffold · trace · pitch · next 검증기 단위 테스트
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkScaffoldWith, piiHits, planFiles } from './scaffold.mjs';
import { validateTrace, parseTap, rowStatus } from './trace.mjs';
import { validatePitch } from './pitch.mjs';
import { nextStep } from './fde-ledger.mjs';

const decisions = { decisions: [
  { id: 'D1', kind: 'judgment', status: 'done', question: 'q1', choice: 'A', why: '내 문장 그대로', evidenceIds: ['00002'], invariant: '불변식1', verify: 'v1' },
  { id: 'D3', kind: 'policy', status: 'provisional', question: 'q3', provisional: { reason: 'r', unblockBy: 'u', assumeNow: 'a' } },
] };
const brief = { meta: { practiceId: '00017' }, evidence: [{ id: '00002' }, { id: '00003' }], modules: [{ no: 1, name: 'm1' }], dod: [{ no: 1 }] };

const scaffoldFiles = (over = {}) => {
  const base = {
    'seed/fixtures.json': JSON.stringify({ schema: 'fde-fixtures/1', rows: [
      { id: 'F1', table: 't', proves: ['D1'], why: '101 경계', row: { v: 101 }, expect: { D1: 0 } },
      { id: 'F2', table: 't', proves: ['D1'], why: '102 경계', row: { v: 102 }, expect: { D1: 102 } },
    ] }),
    'app/data/seed.json': JSON.stringify({ meta: { synthetic: true, seed: 17 }, tables: { t: [{ _fixture: 'F1' }, { _fixture: 'F2' }] } }),
    'tests/invariants.test.mjs': "test(\"D1 불변식1\", () => {})",
    'app/src/rules/index.js': 'export function d1(row) {}',
  };
  const all = { ...base, ...over };
  // 내용 검사 대상이 아닌 필수 파일은 있다고 본다
  return { exists: (f) => f in all || !(f in base), read: (f) => all[f] ?? null };
};

test('scaffold: 결정마다 경계값 2개 이상·기대값·RED 테스트·규칙 함수가 있으면 통과', () => {
  assert.deepEqual(checkScaffoldWith(scaffoldFiles(), decisions, '00017'), []);
});

test('scaffold: 경계값 1개, expect 누락, 개인정보 형태, seed 불일치는 실패', () => {
  const fx = { schema: 'fde-fixtures/1', rows: [{ id: 'F1', table: 't', proves: ['D1'], why: 'w', row: { tel: '010-1234-5678' } }] };
  const e = checkScaffoldWith(scaffoldFiles({ 'seed/fixtures.json': JSON.stringify(fx), 'app/data/seed.json': JSON.stringify({ meta: { synthetic: true, seed: 22 }, tables: {} }) }), decisions, '00017').join('\n');
  assert.match(e, /expect\.D1/);
  assert.match(e, /최소 2개/);
  assert.match(e, /개인정보 형태/);
  assert.match(e, /실습번호 17/);
  assert.deepEqual(piiHits('관리번호 90001, 금액 -102'), []);
});

test('scaffold: 배포 폴더가 빌드 결과가 아니거나 규칙이 화면 코드를 import 하면 실패', () => {
  const e = checkScaffoldWith(scaffoldFiles({
    'wrangler.jsonc': '{ "assets": { "directory": "./app" } }',
    'app/src/rules/index.js': "import React from 'react';\nexport function d1(row) {}",
  }), decisions, '00017').join('\n');
  assert.match(e, /\.\/dist/);
  assert.match(e, /순수 함수/);
});

test('scaffold: 생성 계획은 React 화면 + 순수 JS 규칙이고, 필수 파일을 모두 만든다', () => {
  const b = { meta: { practiceId: '00017', company: 'c', title: 't', oneLiner: 'o' }, modules: [{ no: 1, name: 'm1', plain: 'p', logic: 'l' }] };
  const plan = new Map(planFiles(b, decisions, 'x').map((f) => [f.rel, f.content]));
  const made = { 'app/data/seed.json': '{"meta":{"synthetic":true,"seed":17},"tables":{}}' }; // npm run seed 가 만든다
  const missing = checkScaffoldWith({ exists: (f) => plan.has(f) || f in made, read: (f) => plan.get(f) ?? made[f] ?? null }, decisions, '00017')
    .filter((x) => !/fixture/.test(x));
  assert.deepEqual(missing, []);
  const pkg = JSON.parse(plan.get('package.json'));
  assert.match(pkg.packageManager, /^pnpm@/);
  // vite 와 vitest 를 Vite+ 한 벌로 고정하지 않으면 테스트와 플러그인이 다른 사본을 쓴다
  assert.match(plan.get('pnpm-workspace.yaml'), /vite@\*: npm:@voidzero-dev\/vite-plus-core@[\d.]+\n  vitest@\*: [\d.]+/);
  assert.ok(![...plan.values()].some((c) => /npm (run|test)\b/.test(c.replaceAll('pnpm ', ''))));
  for (const dep of ['react', 'react-dom', '@base-ui/react']) assert.ok(pkg.dependencies[dep], dep);
  assert.ok(plan.has('app/src/modules/m1.tsx'));
  assert.ok(!/react|\.tsx/.test(plan.get('app/src/rules/index.js').replace(/^\/\/.*$/gm, '')));
});

test('trace: TAP 파싱 — 통과·실패·TODO', () => {
  const r = parseTap('ok 1 - D1 a\nnot ok 2 - D2 b\n  ok 3 - D3 c # TODO later\n');
  assert.deepEqual(r, { 'D1 a': 'pass', 'D2 b': 'fail', 'D3 c': 'todo' });
  // Vitest tap-flat: 파일 경로와 시간이 붙어도 테스트 이름으로 읽는다
  assert.deepEqual(parseTap('ok 1 - tests/invariants.test.mjs > D1 a # time=1.20ms\nnot ok 2 - tests/invariants.test.mjs > D2 b > c # time=3ms\n'), { 'D1 a': 'pass', 'D2 b > c': 'fail' });
  assert.equal(rowStatus({ tests: ['t::D2 b'] }, r), 'fail');
  assert.equal(rowStatus({ tests: ['t::없는 테스트'] }, r), 'fail');
  assert.equal(rowStatus({ tests: [] }, r), 'untested');
});

test('trace: DoD·모듈·judgment 결정이 빠지거나 코드 심볼이 없으면 실패', () => {
  const read = (f) => ({ 'app/r.js': 'export function d1() {}', 't.test.mjs': "test('D1 x')" })[f] ?? null;
  const ok = { schema: 'fde-trace/1', rows: [{ id: 'T1', req: { decision: 'D1', dod: 1 }, module: 1, code: ['app/r.js#d1'], tests: ['t.test.mjs::D1 x'], screen: { route: '#/m1', what: 'w' } }] };
  assert.deepEqual(validateTrace(ok, { brief, decisions, read }), []);
  const bad = { schema: 'fde-trace/1', rows: [{ id: 'T1', req: { evidence: '00002' }, code: ['app/r.js#d9'], tests: [] }] };
  const e = validateTrace(bad, { brief, decisions, read }).join('\n');
  for (const re of [/d9 없음/, /noTestWhy/, /DoD 1/, /모듈 1/, /judgment 결정 D1/]) assert.match(e, re);
});

test('trace: req.rule 은 스펙 규칙 표에 있는 ID 만 받는다', () => {
  const read = (f) => ({ 'app/r.js': 'export function m1_2() {}', 't.test.mjs': "test('M1-2 x')" })[f] ?? null;
  const rules = new Map([['M1-2', 'spec/module-1-a.md']]);
  const row = (rule) => ({ schema: 'fde-trace/1', rows: [{ id: 'T1', req: { rule }, module: 1, code: ['app/r.js#m1_2'], tests: ['t.test.mjs::M1-2 x'] }] });
  assert.doesNotMatch(validateTrace(row('M1-2'), { brief, decisions, rules, read }).join('\n'), /M1-2|req 없음/);
  assert.match(validateTrace(row('M1-9'), { brief, decisions, rules, read }).join('\n'), /스펙 규칙 표에 없는 M1-9/);
});

const pitch = () => ({
  schema: 'fde-pitch/1', title: 't', audience: '재경팀장',
  slides: [
    { kind: 'problem', title: 'p', points: [{ text: 'x', source: '00002' }] },
    { kind: 'evidence', title: 'e', points: [{ text: 'x', source: 'DOD1' }] },
    { kind: 'decision', title: 'd', quotes: [{ decision: 'D1', text: '내 문장 그대로' }] },
    { kind: 'demo', title: 'm', demo: { steps: [{ route: '#/m1', do: 'a', see: 'b' }, { route: '#/m1', do: 'c', see: 'd' }] } },
    { kind: 'verify', title: 'v' },
    { kind: 'risk', title: 'r' },
    { kind: 'ask', title: 'a', asks: [{ what: 'w', who: '재경팀장', deadline: '12-02' }] },
  ],
  memo: { subject: 's', background: 'b', proposal: 'p', effects: [{ text: 'e', source: 'T1' }], ask: [{ what: 'w', who: 'x', deadline: 'd' }] },
});
const pctx = { brief, decisions, trace: { rows: [{ id: 'T1', screen: { route: '#/m1' } }] } };

test('pitch: 순서·출처·인용이 맞으면 통과', () => {
  assert.deepEqual(validatePitch(pitch(), pctx), []);
});

test('pitch: 학습자 문장을 고쳐 인용, 출처 없는 요점, 순서 위반, 임시 결정 인용은 실패', () => {
  const p = pitch();
  p.slides[2].quotes = [{ decision: 'D1', text: '내 문장을 다듬음' }, { decision: 'D3', text: 'x' }];
  p.slides[0].points[0].source = '';
  [p.slides[0], p.slides[1]] = [p.slides[1], p.slides[0]];
  const e = validatePitch(p, pctx).join('\n');
  for (const re of [/사용자 문장/, /출처 ""/, /순서 위반/, /임시 결정/]) assert.match(e, re);
});

test('next: 막지 않고, 아직 done 이 아닌 첫 단계를 권한다', () => {
  const l = { stages: { brief: { status: 'done' }, scaffold: { status: 'pending' }, trace: { status: 'pending' }, pitch: { status: 'pending' } } };
  assert.equal(nextStep(l).stage, 'scaffold');
  l.stages.scaffold = l.stages.trace = { status: 'done' };
  assert.equal(nextStep(l).stage, 'pitch');
  l.stages.pitch = { status: 'done' };
  assert.equal(nextStep(l).hint, '모든 단계 완료');
  // 옛 장부(checkin·decide 등)가 남아 있어도 무시한다
  assert.equal(nextStep({ stages: { decide: { status: 'pending' } } }).stage, 'brief');
});
