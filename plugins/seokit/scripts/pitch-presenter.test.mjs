// 발표자 화면(PT-15~19) — 대본 도우미 · 청중 화면 열기 · 창 동기화 · 고친 대본은 pitch.json 에(0004)
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import vm from 'node:vm';
import { renderSlides, renderAll, checkPitch, deckChannel, fitSha } from './pitch.mjs';
import { presenterBook, renderPresenter, searchBook } from './pitch-presenter.mjs';
import { createPitchServer } from './pitch-serve.mjs';

const dec = (id) => ({ id, kind: 'judgment', status: 'done', question: `${id} 언제 막나`, choice: '발주 직전', why: '발주 파일이 나간 뒤에는 되돌릴 수 없다.', evidenceIds: ['00002'] });
const num = { type: 'number', items: [{ label: '하루 수작업', text: '6', unit: '시간', source: '00002' }] };
const mk = (over = {}) => ({
  schema: 'fde-pitch/4', frame: 'customer', project: '주문 통합', title: '하루 6시간을 돌려드립니다', company: '예시상사', audience: '운영팀장',
  sources: { '00002': '운영팀 인터뷰 — 9채널 주문을 매일 6시간 손으로 합친다' },
  slides: [
    { kind: 'problem', title: '아침마다 6시간을 손으로 합친다', visual: num, notes: { say: '매일 아침 이 일을 합니다', qa: ['왜 6시간인가 → 인터뷰'] } },
    { kind: 'solution', title: '주문을 한 번에 모아 드립니다', visual: { type: 'change', steps: [{ name: '주문 자동 수집', before: '채널마다 엑셀 받기', after: '한 화면에 모임' }, { name: '중복 자동 차단', before: '눈으로 대조', after: '발주 전에 막힘' }] }, notes: { say: '바뀌는 것은 두 가지입니다' } },
    { kind: 'demo', title: '중복 주문은 발주에서 빠집니다', steps: [1, 2, 3, 4].map((k) => ({ do: `${k}번 일을 한다`, see: `${k}번 결과가 보인다` })), notes: { say: '직접 눌러 보겠습니다' } },
    { kind: 'closing', title: '다음 주에 실제 주문으로 돌려 봅니다', notes: { say: '감사합니다' } },
  ],
  ...over,
});
const ctxOf = () => ({ decisions: { decisions: [dec('D0001')] }, readFile: () => null });

function project(p = mk()) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pitch-pres-'));
  fs.mkdirSync(path.join(dir, '.fde'));
  fs.writeFileSync(path.join(dir, '.fde/decisions.json'), JSON.stringify({ decisions: [dec('D0001')] }));
  fs.writeFileSync(path.join(dir, '.fde/pitch.json'), JSON.stringify(p, null, 2));
  assert.deepEqual(renderAll(dir), []);
  const html = fs.readFileSync(path.join(dir, 'pitch/index.html'), 'utf8');
  fs.writeFileSync(path.join(dir, '.fde/pitch-fit.json'), JSON.stringify({ sha: fitSha(html), errors: [] }));
  return dir;
}
const readJson = (dir, f) => JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'));

// ── PT-15 ──────────────────────────────────────────────────────────────
test('PT-15 렌더하면 pitch/presenter.html 도 생기고, 없거나 손으로 고치면 check 실패', () => {
  const dir = project();
  const pp = path.join(dir, 'pitch/presenter.html');
  assert.ok(fs.existsSync(pp));
  assert.ok(fs.existsSync(path.join(dir, 'pitch/script.md')));
  assert.equal(checkPitch(dir).join('\n'), '');
  fs.writeFileSync(pp, fs.readFileSync(pp, 'utf8').replace('대본 도우미', '대본'));
  assert.match(checkPitch(dir).join('\n'), /presenter\.html.*다시 렌더/);
  fs.rmSync(pp);
  assert.match(checkPitch(dir).join('\n'), /presenter\.html 없음/);
  fs.rmSync(dir, { recursive: true });
});

// ── PT-16: 덱 스크립트를 가짜 창에서 돌려 본다 ─────────────────────────────
function runDeck(html, { search = '', hash = '', embed = false, channels } = {}) {
  const script = html.match(/<script>([\s\S]*?)<\/script>/)[1];
  const n = (html.match(/<section class="slide/g) ?? []).length;
  const cls = () => { const set = new Set(); return { set, add: (c) => set.add(c), toggle: (c, v) => (v ?? !set.has(c) ? set.add(c) : set.delete(c)), contains: (c) => set.has(c) }; };
  const slides = Array.from({ length: n }, () => ({ classList: cls() }));
  const listeners = {};
  const toParent = [];
  const win = {
    innerWidth: 1280, innerHeight: 720, setTimeout, clearTimeout, Date, JSON, URLSearchParams, parseInt, Math, Number, String,
    location: { search, hash },
    history: { replaceState: (_, __, u) => { win.location.hash = u.slice(u.indexOf('#')); } },
    localStorage: { setItem() {}, getItem: () => null },
    print() {},
    addEventListener: (t, f) => (listeners[t] ??= []).push(f),
    document: {
      querySelector: () => ({ style: {} }),
      querySelectorAll: () => slides,
      documentElement: { classList: cls() },
      body: { classList: cls() },
    },
    BroadcastChannel: class extends BroadcastChannel { constructor(name) { super(name); channels.push(this); } },
  };
  win.window = win;
  const parent = embed ? { postMessage: (m) => toParent.push(m) } : win;
  win.parent = parent;
  vm.runInNewContext(script, win);
  const fire = (t, e) => (listeners[t] ?? []).forEach((f) => f({ preventDefault() {}, ...e }));
  return {
    cur: () => slides.findIndex((s) => s.classList.contains('on')),
    key: (key) => fire('keydown', { key, code: '' }),
    fromParent: (data) => fire('message', { source: parent, data }),
    toParent,
    embedClass: () => win.document.documentElement.classList.contains('embed'),
  };
}
const tick = () => new Promise((r) => setTimeout(r, 30));
const plainOf = (o) => JSON.parse(JSON.stringify(o)); // vm 안에서 만든 객체는 프로토타입이 달라 그대로 비교하지 않는다

test('PT-16 같은 과제의 덱 창끼리 같은 화면으로 넘어간다', async (t) => {
  const channels = [];
  t.after(() => channels.forEach((x) => x.close()));
  const html = renderSlides(mk(), ctxOf());
  const a = runDeck(html, { channels });
  const b = runDeck(html, { channels });
  await tick();
  a.key('ArrowRight');
  a.key('ArrowRight');
  await tick();
  assert.equal(a.cur(), 2);
  assert.equal(b.cur(), 2);
  b.key('ArrowLeft');
  await tick();
  assert.equal(a.cur(), 1);
  // 새로 연 창(#1)은 이미 열린 창의 위치를 따라간다
  const c = runDeck(html, { channels, hash: '#1' });
  await tick();
  assert.equal(c.cur(), 1);
});

test('PT-16 채널·청중 창 이름은 과제마다 다르다 — 다른 과제 덱은 따라 넘어가지 않는다', async (t) => {
  const one = deckChannel(mk());
  const two = deckChannel(mk({ title: '다른 과제의 발표입니다', project: '정산 자동화' }));
  assert.notEqual(one.channel, two.channel);
  assert.notEqual(one.win, two.win);
  assert.doesNotMatch(one.channel + one.win, /cntv/i);
  const channels = [];
  t.after(() => channels.forEach((x) => x.close()));
  const a = runDeck(renderSlides(mk(), ctxOf()), { channels });
  const b = runDeck(renderSlides(mk({ title: '다른 과제의 발표입니다', project: '정산 자동화' }), ctxOf()), { channels });
  await tick();
  a.key('ArrowRight');
  await tick();
  assert.equal(b.cur(), 0);
});

test('PT-16 ?embed 로 열면 embed 표시, 부모에게 화면 위치를 알리고 부모가 보낸 키·이동을 따른다', async (t) => {
  const channels = [];
  t.after(() => channels.forEach((x) => x.close()));
  const d = runDeck(renderSlides(mk(), ctxOf()), { channels, search: '?embed', embed: true });
  assert.ok(d.embedClass());
  assert.deepEqual(plainOf(d.toParent.at(-1)), { type: 'deck-state', cur: 0, total: 8 });
  d.fromParent({ type: 'deck-key', key: 'ArrowRight' });
  assert.equal(d.cur(), 1);
  assert.equal(d.toParent.at(-1).cur, 1);
  d.fromParent({ type: 'deck-go', cur: 3 });
  assert.equal(d.cur(), 3);
  // 덱이 모르는 키(O·/ 등)는 부모(발표자 화면)에게 넘긴다
  d.key('o');
  assert.deepEqual(plainOf(d.toParent.at(-1)), { type: 'deck-passkey', key: 'o' });
});

// ── PT-17 ──────────────────────────────────────────────────────────────
test('PT-17 발표자 대본은 화면마다 쪽·말할 것·질문 대비·근거·원천 위치를 안다', () => {
  const book = presenterBook(mk(), ctxOf());
  const html = renderSlides(mk(), ctxOf());
  assert.equal(book.length, (html.match(/<section class="slide/g) ?? []).length, '화면 수와 같다');
  // 표지는 자동 장 → notesFor.cover
  assert.deepEqual([book[0].page, book[0].key], [0, 'notesFor.cover']);
  const prob = book[1];
  assert.equal(prob.key, 'slides.0');
  assert.equal(prob.say, '매일 아침 이 일을 합니다');
  assert.deepEqual(prob.qa, ['왜 6시간인가 → 인터뷰']);
  assert.match(prob.basis.join('\n'), /00002 — 운영팀 인터뷰/);
  // 클릭 단계(change: 2단계 + 전체)는 같은 쪽, 같은 대본
  const sol = book.filter((x) => x.key === 'slides.1');
  assert.equal(sol.length, 3);
  assert.equal(new Set(sol.map((x) => x.page)).size, 1);
  // 3개씩 나뉜 시연의 뒤쪽은 자기 대본이 없어 고칠 수 없다
  const demo = book.filter((x) => x.title === '중복 주문은 발주에서 빠집니다');
  assert.equal(demo.length, 2);
  assert.equal(demo[0].key, 'slides.2');
  assert.equal(demo[1].key, null);
  assert.equal(book.at(-1).pages, book.at(-1).page + 1);
});

test('PT-17 발표자 화면: 덱을 ?embed 로 품고, 청중 화면은 과제 이름의 창으로 열며, 대본 자료를 싣는다', () => {
  const p = mk();
  const html = renderPresenter(p, ctxOf());
  assert.match(html, /<iframe[^>]+src="index\.html\?embed"/);
  const cfg = JSON.parse(html.match(/<script type="application\/json" id="pres">([\s\S]*?)<\/script>/)[1].replaceAll('<\\/', '</'));
  assert.equal(cfg.win, deckChannel(p).win);
  assert.equal(cfg.title, '하루 6시간을 돌려드립니다');
  assert.deepEqual(cfg.book, JSON.parse(JSON.stringify(presenterBook(p, ctxOf()))));
  assert.match(html, /청중 화면 열기/);
  assert.match(html, /대본 도우미/);
  assert.match(html, /이 장 질문 대비/);
  // 대본 속 </script> 가 페이지를 깨지 않는다
  const bad = mk();
  bad.slides[0].notes.say = '닫는 </script> 태그';
  assert.equal(renderPresenter(bad, ctxOf()).match(/<\/script>/g).length, html.match(/<\/script>/g).length);
});

test('PT-17 낱말 찾기: Claude 없이 대본·질문 대비에서 겹치는 문장을 찾고, 질문 대비를 앞세운다', () => {
  const book = presenterBook(mk(), ctxOf());
  const hits = searchBook(book, '6시간은 어디서 나왔나요?');
  assert.ok(hits.length > 0);
  assert.equal(hits[0].kind, '질문 대비');
  assert.match(hits[0].s, /6시간/);
  assert.deepEqual(searchBook(book, '가'), []);
  assert.deepEqual(searchBook(book, '우주 정거장'), []);
});

// ── PT-18 · PT-19: 서버 ─────────────────────────────────────────────────
function req(port, method, url, { headers = {}, body } = {}) {
  return new Promise((resolve, reject) => {
    const r = http.request({ host: '127.0.0.1', port, method, path: url, headers: { host: `127.0.0.1:${port}`, ...(body != null ? { 'content-type': 'application/json' } : {}), ...headers } }, (res) => {
      let s = '';
      res.on('data', (d) => (s += d));
      res.on('end', () => resolve({ status: res.statusCode, text: s, json: () => JSON.parse(s) }));
    });
    r.on('error', reject);
    r.end(body == null ? undefined : typeof body === 'string' ? body : JSON.stringify(body));
  });
}
// 단언이 실패해도 서버가 남아 테스트가 끝나지 않는 일이 없게, 끝에서 모두 닫는다
const servers = [];
const stop = (srv) => { srv.closeAllConnections(); if (srv.listening) srv.close(); };
after(() => servers.forEach(stop));
async function serve(dir, opt) {
  const srv = createPitchServer(dir, opt);
  servers.push(srv);
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  return { srv, port: srv.address().port };
}
function fakeClaude() {
  const f = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'fake-claude-')), 'claude.mjs');
  fs.writeFileSync(f, `#!/usr/bin/env node\nlet s='';process.stdin.on('data',d=>s+=d).on('end',()=>process.stdout.write(JSON.stringify({args:process.argv.slice(2),cwd:process.cwd(),prompt:s,key:process.env.ANTHROPIC_API_KEY??null})));\n`);
  fs.chmodSync(f, 0o755);
  return f;
}

test('PT-18 이 컴퓨터 주소로 연 화면만: 다른 Host·Origin, JSON 아닌 요청은 거부한다', async () => {
  const dir = project();
  const { srv, port } = await serve(dir, { claudeBin: fakeClaude() });
  const body = { question: '6시간 근거?', page: 0 };
  assert.equal((await req(port, 'POST', '/api/ask', { body, headers: { host: `evil.example:${port}` } })).status, 403);
  assert.equal((await req(port, 'POST', '/api/ask', { body, headers: { origin: 'https://evil.example' } })).status, 403);
  assert.equal((await req(port, 'POST', '/api/ask', { body: JSON.stringify(body), headers: { 'content-type': 'text/plain' } })).status, 415);
  assert.equal((await req(port, 'POST', '/api/ask', { body, headers: { origin: `http://localhost:${port}` } })).status, 200);
  stop(srv);
  fs.rmSync(dir, { recursive: true });
});

test('PT-18 정적 파일은 pitch/ 안만 — pitch.json·상위 폴더는 내주지 않는다', async () => {
  const dir = project();
  const { srv, port } = await serve(dir, {});
  const root = await req(port, 'GET', '/');
  assert.equal(root.status, 200);
  assert.match(root.text, /대본 도우미/);
  assert.equal((await req(port, 'GET', '/index.html')).status, 200);
  for (const u of ['/../.fde/pitch.json', '/%2e%2e/.fde/pitch.json', '/..%2f.fde%2fpitch.json', '/.fde/pitch.json']) assert.equal((await req(port, 'GET', u)).status, 404, u);
  stop(srv);
  fs.rmSync(dir, { recursive: true });
});

test('PT-18 질문은 로그인된 claude CLI 로 — 도구·MCP·세션 저장 없이 임시 폴더에서, API 키 없이, 대본 원천은 서버가 pitch.json 에서 읽는다', async () => {
  const dir = project();
  process.env.ANTHROPIC_API_KEY = 'sk-should-not-pass';
  const { srv, port } = await serve(dir, { claudeBin: fakeClaude() });
  const r = await req(port, 'POST', '/api/ask', { body: { question: '6시간 근거?', page: 1, book: [{ say: '지어낸 대본' }] } });
  delete process.env.ANTHROPIC_API_KEY;
  assert.equal(r.status, 200);
  const got = JSON.parse(r.json().answer);
  for (const a of ['-p', '--strict-mcp-config', '--no-session-persistence']) assert.ok(got.args.includes(a), a);
  assert.equal(got.args[got.args.indexOf('--tools') + 1], '');
  assert.match(got.args[got.args.indexOf('--system-prompt') + 1], /대본에 없습니다/);
  assert.equal(fs.realpathSync(got.cwd), fs.realpathSync(os.tmpdir()));
  assert.equal(got.key, null);
  assert.match(got.prompt, /매일 아침 이 일을 합니다/);
  assert.match(got.prompt, /왜 6시간인가/);
  assert.doesNotMatch(got.prompt, /지어낸 대본/);
  stop(srv);
  fs.rmSync(dir, { recursive: true });
});

test('PT-18 claude CLI 가 없으면 503 — 화면은 낱말 찾기로 대신한다', async () => {
  const dir = project();
  const { srv, port } = await serve(dir, { claudeBin: path.join(dir, 'no-such-claude') });
  const r = await req(port, 'POST', '/api/ask', { body: { question: '6시간 근거?', page: 0 } });
  assert.equal(r.status, 503);
  assert.match(r.json().error, /claude/);
  stop(srv);
  fs.rmSync(dir, { recursive: true });
});

test('PT-19 고친 대본은 pitch.json 의 그 장 notes 에 저장되고, 다시 그려도 check 가 통과한다(넘침 기록은 그대로)', async () => {
  const dir = project();
  const { srv, port } = await serve(dir, {});
  const r = await req(port, 'PUT', '/api/notes', { body: { key: 'slides.0', before: { say: '매일 아침 이 일을 합니다', qa: ['왜 6시간인가 → 인터뷰'] }, say: '매일 아침 6시간을 씁니다', qa: ['왜 6시간인가 → 인터뷰', '', '누가 하나 → 운영팀 2명'] } });
  assert.equal(r.status, 200, r.text);
  const p = readJson(dir, '.fde/pitch.json');
  assert.deepEqual(p.slides[0].notes, { say: '매일 아침 6시간을 씁니다', qa: ['왜 6시간인가 → 인터뷰', '누가 하나 → 운영팀 2명'] });
  assert.match(fs.readFileSync(path.join(dir, 'pitch/script.md'), 'utf8'), /매일 아침 6시간을 씁니다/);
  assert.match(fs.readFileSync(path.join(dir, 'pitch/presenter.html'), 'utf8'), /매일 아침 6시간을 씁니다/);
  assert.equal(checkPitch(dir).join('\n'), '');
  // 자동 장(표지)은 notesFor 로
  const c = await req(port, 'PUT', '/api/notes', { body: { key: 'notesFor.cover', before: { say: '', qa: [] }, say: '안녕하세요', qa: [] } });
  assert.equal(c.status, 200, c.text);
  assert.deepEqual(readJson(dir, '.fde/pitch.json').notesFor, { cover: { say: '안녕하세요' } });
  stop(srv);
  fs.rmSync(dir, { recursive: true });
});

test('PT-19 검사에 걸리는 대본(말할 것에 내부 번호·빈 말할 것)과, 그사이 바뀐 원천은 저장하지 않는다', async () => {
  const dir = project();
  const before0 = fs.readFileSync(path.join(dir, '.fde/pitch.json'), 'utf8');
  const { srv, port } = await serve(dir, {});
  const base = { key: 'slides.0', before: { say: '매일 아침 이 일을 합니다', qa: ['왜 6시간인가 → 인터뷰'] }, qa: [] };
  const id = await req(port, 'PUT', '/api/notes', { body: { ...base, say: 'D0001 에 따라 막습니다' } });
  assert.equal(id.status, 400);
  assert.match(id.json().error, /내부 번호 D0001/);
  assert.equal((await req(port, 'PUT', '/api/notes', { body: { ...base, say: '  ' } })).status, 400);
  const stale = await req(port, 'PUT', '/api/notes', { body: { ...base, before: { say: '옛 문장', qa: [] }, say: '새 문장' } });
  assert.equal(stale.status, 409);
  assert.equal((await req(port, 'PUT', '/api/notes', { body: { ...base, key: 'slides.9', say: '새 문장' } })).status, 400);
  assert.equal((await req(port, 'PUT', '/api/notes', { body: { ...base, key: 'notesFor.__proto__', say: '새 문장' } })).status, 400);
  assert.equal(fs.readFileSync(path.join(dir, '.fde/pitch.json'), 'utf8'), before0);
  stop(srv);
  fs.rmSync(dir, { recursive: true });
});

test('PT-19 넘침 기록의 sha 는 대본(notes)을 빼고 잰다 — 화면 글이 바뀌면 다시 검사해야 한다', () => {
  const a = renderSlides(mk(), ctxOf());
  const p = mk();
  p.slides[0].notes.say = '전혀 다른 말';
  assert.equal(fitSha(renderSlides(p, ctxOf())), fitSha(a));
  p.slides[0].title = '아침마다 7시간을 손으로 합친다';
  assert.notEqual(fitSha(renderSlides(p, ctxOf())), fitSha(a));
});
