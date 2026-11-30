// checkout · scaffold · trace · defend · pitch · next 검증기 단위 테스트
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validateCheckout } from './render.mjs';
import { checkScaffoldWith, piiHits, planFiles } from './scaffold.mjs';
import { validateTrace, parseTap, rowStatus } from './trace.mjs';
import { validateDefend } from './defend.mjs';
import { validatePitch } from './pitch.mjs';
import { nextStep } from './fde-ledger.mjs';
import { usableDecisions } from './decisions.mjs';

const D = '2026-11-29';
const checkin = { date: D, promise: '18시까지 판정표 전달', done: ['경계값 6건 판정 통과', '요약 테스트 통과'] };
const decisions = { decisions: [
  { id: 'D1', kind: 'judgment', status: 'done', question: 'q1', choice: 'A', why: '내 문장 그대로', evidenceIds: ['00002'], invariant: '불변식1', verify: 'v1' },
  { id: 'D3', kind: 'policy', status: 'provisional', question: 'q3', provisional: { reason: 'r', unblockBy: 'u', assumeNow: 'a' } },
] };
const brief = { meta: { practiceId: '00017' }, evidence: [{ id: '00002' }, { id: '00003' }], modules: [{ no: 1, name: 'm1' }], dod: [{ no: 1 }] };

const goodCheckout = () => ({
  schema: 'fde-checkout/1', practiceId: '00017', date: D, endTime: '17:40', promise: checkin.promise,
  results: [
    { done: '경계값 6건 판정 통과', status: '충족', evidence: [{ kind: 'test', ref: 'tests/a.test.mjs' }] },
    { done: '요약 테스트 통과', status: '미충족', gap: '화면 미구현' },
  ],
  delivery: { submittedTo: '선임 FDE', acceptance: '응답 없음' },
  renegotiation: { original: checkin.promise, impact: '시연 축소', options: [{ label: '축소' }, { label: '연기' }], recommend: '축소', decideBy: '내일 09:30', state: '제안' },
  provisional: [{ id: 'D3', assumeNow: 'a', unblockBy: 'u' }],
  learned: [{ fact: '기준일 고정 필요', changes: 'verify 에 재현성 추가' }],
});

test('checkout: 정상 기록은 통과', () => {
  assert.deepEqual(validateCheckout(goodCheckout(), checkin, decisions), []);
});

test('checkout: 아침 약속을 고치거나 완료 조건을 빼면 실패 (원래 약속 보존)', () => {
  const c = goodCheckout();
  c.promise = '18시까지 판정표 일부 전달';
  c.results.pop();
  const e = validateCheckout(c, checkin, decisions).join('\n');
  assert.match(e, /한 글자도 바꾸지 않고/);
  assert.match(e, /요약 테스트 통과.*결과가 없음/);
});

test('checkout: 침묵을 수용으로 쓰면 실패, 수용 안 된 것을 사용됨으로 쓰면 실패', () => {
  const c = goodCheckout();
  c.delivery = { submittedTo: '선임', acceptance: '수용', acceptedBy: '선임', acceptanceEvidence: '메시지 읽음, 응답 없음', used: '사용됨' };
  assert.match(validateCheckout(c, checkin, decisions).join('\n'), /응답이 없는 것은 수용이 아님/);
  c.delivery = { submittedTo: '선임', acceptance: '제안 상태', used: '사용됨' };
  assert.match(validateCheckout(c, checkin, decisions).join('\n'), /사용됨/);
});

test('checkout: 미충족인데 재합의가 없거나, 임시 결정을 빼면 실패', () => {
  const c = goodCheckout();
  delete c.renegotiation;
  c.provisional = [];
  const e = validateCheckout(c, checkin, decisions).join('\n');
  assert.match(e, /renegotiation/);
  assert.match(e, /임시 결정 D3/);
});

test('checkout: 충족인데 증거 링크가 없으면 실패, AI 불일치엔 고친 경계 필요', () => {
  const c = goodCheckout();
  c.results[0].evidence = [];
  c.aiClaims = [{ claim: '완료', actual: '중복 합산', match: false }];
  const e = validateCheckout(c, checkin, decisions).join('\n');
  assert.match(e, /증거 없음/);
  assert.match(e, /fix/);
});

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

const rounds = (n) => Array.from({ length: n }, (_, i) => ({
  id: `Q${i + 1}`, role: i % 2 ? '선임 FDE' : '고객 실무 책임자', q: 'q', answer: 'a', verdict: 'pass',
  target: { decision: i === 0 ? 'D3' : 'D1' },
}));

test('defend: 두 역할·모든 결정·임시 결정은 고객 쪽 질문까지 있으면 통과', () => {
  assert.deepEqual(validateDefend({ schema: 'fde-defend/1', practiceId: '00017', date: D, rounds: rounds(6) }, decisions, brief), []);
});

test('defend: 질문 부족, 답 없음, weak 인데 보강 행동 없음은 실패', () => {
  const r = rounds(4);
  r[1].answer = '';
  r[2].verdict = 'weak';
  r[2].missing = '숫자 없음';
  r[0].role = '선임 FDE';
  const e = validateDefend({ schema: 'fde-defend/1', practiceId: '00017', date: D, rounds: r }, decisions, brief).join('\n');
  for (const re of [/최소 6개/, /학습자 답 없음/, /nextActions/, /임시 결정 D3/]) assert.match(e, re);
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
const pctx = { brief, decisions, trace: { rows: [{ id: 'T1', screen: { route: '#/m1' } }] }, checkout: {} };

test('pitch: 순서·출처·인용이 맞으면 통과', () => {
  assert.deepEqual(validatePitch(pitch(), pctx), []);
});

test('pitch: 학습자 문장을 고쳐 인용, 출처 없는 요점, 순서 위반, 임시 결정 인용은 실패', () => {
  const p = pitch();
  p.slides[2].quotes = [{ decision: 'D1', text: '내 문장을 다듬음' }, { decision: 'D3', text: 'x' }];
  p.slides[0].points[0].source = '';
  [p.slides[0], p.slides[1]] = [p.slides[1], p.slides[0]];
  const e = validatePitch(p, pctx).join('\n');
  for (const re of [/학습자 문장/, /출처 ""/, /순서 위반/, /임시 결정/]) assert.match(e, re);
});

test('next: 하루 흐름 순서대로 열린 첫 단계를 안내', () => {
  const l = { stages: { brief: { status: 'done' }, decide: { status: 'pending' }, scaffold: { status: 'pending' }, trace: { status: 'pending' }, pitch: { status: 'pending' } }, days: {} };
  assert.equal(nextStep(l, D).stage, 'checkin');
  l.days[D] = { checkin: { status: 'done' } };
  assert.equal(nextStep(l, D).stage, 'scaffold');
  l.stages.scaffold = l.stages.trace = { status: 'done' };
  l.days[D].checkout = { status: 'done' };
  assert.equal(nextStep(l, D).stage, 'pitch', 'decide 를 안 했으면 defend 를 권하지 않는다');
  l.stages.pitch = { status: 'done' };
  assert.equal(nextStep(l, D).hint, '모든 단계 완료');
  l.stages.decide = { status: 'provisional' };
  assert.equal(nextStep(l, D).stage, 'defend');
});

test('usableDecisions: 쓰다 만 결정만 빼고 완성된 확정·임시 결정은 남긴다', () => {
  assert.deepEqual(usableDecisions(null).decisions, []);
  const prov = { id: 'D8', question: 'q', kind: 'policy', options: [{ label: 'a' }, { label: 'b' }], status: 'provisional', provisional: { reason: 'r', unblockBy: 'u', assumeNow: 'n' } };
  const half = { ...prov, id: 'D9', status: 'done', choice: 'a' };
  assert.deepEqual(usableDecisions({ decisions: [prov, half] }).decisions.map((d) => d.id), ['D8']);
});
