#!/usr/bin/env node
// 발표 때 띄우는 서버 (PT-18·19): node pitch-serve.mjs <projectDir> [port]
//   http://127.0.0.1:<port>/  → 발표자 화면(pitch/presenter.html). 청중 화면은 그 화면의 "청중 화면 열기"(O).
//   POST /api/ask   → 로그인된 claude CLI 가 pitch.json 의 대본 안에서만 답한다. API 키를 쓰지 않는다(환경에서도 뺀다).
//   PUT  /api/notes → 고친 대본을 pitch.json 의 그 장 notes 에 저장하고 다시 렌더한다(0004).
// 이 컴퓨터에서 연 화면만 부를 수 있다: 127.0.0.1 에서만 열고, Host·Origin 을 확인하고, JSON 요청만 받는다.
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { buildDeck, scriptParts, plain, withBook, loadCtx, validatePitch, checkNotes, renderAll } from './pitch.mjs';

export const SYSTEM = `너는 발표자 옆에서 대본을 찾아 주는 도우미다. 발표 중이라 답은 짧아야 한다.
- 아래 "대본"에 있는 내용(말할 것·질문 대비·근거)만 근거로 답한다. 없으면 "대본에 없습니다"라고 말하고 지어내지 않는다.
- 두괄식 한두 문장, 필요하면 불릿 3개 이하. 발표자가 소리 내어 말할 수 있는 쉬운 말로 쓴다.
- 근거가 된 장을 문장 끝에 (N장) 처럼 붙인다.
- 마크다운 제목·표는 쓰지 않는다.`;
const TIMEOUT = 90_000;
const MAX_BUSY = 2;
const TYPES = { '.html': 'text/html; charset=utf-8', '.md': 'text/markdown; charset=utf-8', '.png': 'image/png', '.svg': 'image/svg+xml', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8' };

class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

const json = (res, code, body) => res.writeHead(code, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' }).end(JSON.stringify(body));

async function readBody(req, max) {
  if (!/^application\/json\b/i.test(req.headers['content-type'] ?? '')) throw new HttpError(415, 'JSON 요청만 받습니다');
  let raw = '';
  for await (const c of req) {
    raw += c;
    if (raw.length > max) throw new HttpError(413, '너무 깁니다');
  }
  try {
    return JSON.parse(raw);
  } catch {
    throw new HttpError(400, '잘못된 JSON');
  }
}

// 대본 전체(서버가 pitch.json 에서 읽는다 — 화면이 보낸 대본은 믿지 않는다)
function scriptDoc(dir) {
  const p = JSON.parse(fs.readFileSync(path.join(dir, '.fde', 'pitch.json'), 'utf8'));
  const ctx = withBook(p, loadCtx(dir));
  return buildDeck(p, ctx)
    .body.map((s, i) => {
      const sp = scriptParts(s, ctx);
      return [`## ${i + 1}장 · ${plain(s.title)}`, `말할 것: ${sp.say || '(없음)'}`, ...sp.qa.map((x) => `질문 대비: ${x}`), ...sp.basis.map((x) => `근거: ${x}`)].join('\n');
    })
    .join('\n\n');
}

function askClaude(bin, prompt) {
  return new Promise((resolve, reject) => {
    // 도구 없음 · MCP 없음 · 세션 저장 안 함. 과제 폴더의 CLAUDE.md 를 읽지 않게 임시 폴더에서. API 키는 넘기지 않는다(구독 로그인)
    const env = { ...process.env };
    delete env.ANTHROPIC_API_KEY;
    delete env.ANTHROPIC_AUTH_TOKEN;
    const p = spawn(bin, ['-p', '--tools', '', '--strict-mcp-config', '--no-session-persistence', '--model', 'sonnet', '--system-prompt', SYSTEM], { cwd: os.tmpdir(), env });
    let out = '';
    let err = '';
    const timer = setTimeout(() => p.kill('SIGTERM'), TIMEOUT);
    p.stdout.on('data', (d) => (out += d));
    p.stderr.on('data', (d) => (err += d));
    p.on('error', (e) => {
      clearTimeout(timer);
      reject(e.code === 'ENOENT' ? new HttpError(503, `claude CLI 를 찾지 못했습니다(${bin}) — 낱말 찾기로 대신합니다`) : e);
    });
    p.on('close', (code) => {
      clearTimeout(timer);
      if (code === 0 && out.trim()) resolve(out.trim());
      else reject(new HttpError(502, err.trim().slice(-300) || `claude 종료 코드 ${code}`));
    });
    p.stdin.on('error', () => {});
    p.stdin.end(prompt);
  });
}

// key = "slides.N" | "notesFor.<결정 ID|cover|risk>" → 그 칸을 가리키는 [부모, 이름]
function locate(p, key) {
  const m = /^slides\.(\d+)$/.exec(key ?? '');
  if (m) {
    const s = p.slides?.[Number(m[1])];
    if (!s || typeof s !== 'object') throw new HttpError(400, `없는 장입니다: ${key}`);
    return [s, 'notes'];
  }
  const f = /^notesFor\.([A-Za-z0-9_-]+)$/.exec(key ?? '');
  if (f && !['__proto__', 'constructor', 'prototype'].includes(f[1])) {
    p.notesFor ??= {};
    return [p.notesFor, f[1]];
  }
  throw new HttpError(400, `대본 위치를 알 수 없습니다: ${key}`);
}
const strList = (v) => (Array.isArray(v) ? v.map((x) => String(x ?? '').trim()).filter(Boolean) : []);

// 고친 대본 저장(PT-19). 원천이 그사이 바뀌었으면 409, 검사에 걸리면 400 — 둘 다 파일을 건드리지 않는다
export function saveNotes(dir, e) {
  const pp = path.join(dir, '.fde', 'pitch.json');
  const p = JSON.parse(fs.readFileSync(pp, 'utf8'));
  const [parent, name] = locate(p, e?.key);
  const old = Object.hasOwn(parent, name) ? parent[name] : undefined;
  const oldSay = typeof old?.say === 'string' ? old.say : '';
  const oldQa = strList(old?.qa);
  if (String(e.before?.say ?? '') !== oldSay || JSON.stringify(strList(e.before?.qa)) !== JSON.stringify(oldQa)) throw new HttpError(409, '다른 곳에서 대본이 바뀌었습니다 — 새로고침하세요');
  const qa = strList(e.qa);
  const next = { ...(old && typeof old === 'object' ? old : {}), say: String(e.say ?? '').trim() };
  if (qa.length) next.qa = qa;
  else delete next.qa;
  const bad = checkNotes(next, `${e.key}`);
  if (bad.length) throw new HttpError(400, bad.join(' · '));
  parent[name] = next;
  // 대본 밖의 이유로 덱이 이미 검증에 걸려 있으면 저장은 하되 다시 그리지 못한 것을 알린다
  const before = validatePitch(JSON.parse(fs.readFileSync(pp, 'utf8')), loadCtx(dir));
  const tmp = `${pp}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(p, null, 2) + '\n');
  fs.renameSync(tmp, pp);
  const errors = renderAll(dir);
  const warning = errors.length ? `저장했지만 덱을 다시 그리지 못했습니다(${before.length ? '전부터 있던 ' : ''}검사 ${errors.length}건: ${errors[0]})` : undefined;
  return { notes: { say: next.say, qa }, ...(warning ? { warning } : {}) };
}

export function createPitchServer(dir, { claudeBin = process.env.FDE_PITCH_CLAUDE || 'claude' } = {}) {
  const root = fs.realpathSync(path.join(dir, 'pitch'));
  let busy = 0;
  let saving = Promise.resolve();
  const server = http.createServer(async (req, res) => {
    try {
      const port = server.address()?.port;
      const hosts = [`127.0.0.1:${port}`, `localhost:${port}`];
      // 다른 이름으로 들어온 요청(DNS 리바인딩)과 다른 사이트의 화면이 보낸 요청은 받지 않는다
      if (!hosts.includes(req.headers.host ?? '')) throw new HttpError(403, '이 컴퓨터 주소로만 열 수 있습니다');
      const origin = req.headers.origin;
      if (origin && !hosts.some((h) => origin === `http://${h}`)) throw new HttpError(403, '다른 사이트에서 온 요청입니다');
      const url = new URL(req.url, 'http://x');
      if (url.pathname === '/api/ask' && req.method === 'POST') {
        if (busy >= MAX_BUSY) throw new HttpError(429, '앞 질문에 답하는 중입니다');
        const q = await readBody(req, 20_000);
        busy++;
        try {
          const past = (Array.isArray(q.history) ? q.history.slice(-4) : []).map((h) => `발표자: ${String(h?.q ?? '')}\n도우미: ${String(h?.a ?? '')}`).join('\n\n');
          const prompt = `# 발표 대본 전체\n\n${scriptDoc(dir)}\n\n# 지금 화면\n${Number(q.page) + 1}장\n\n${past ? `# 앞선 대화\n${past}\n\n` : ''}# 질문\n${String(q.question ?? '').slice(0, 1000)}`;
          return json(res, 200, { answer: await askClaude(claudeBin, prompt) });
        } finally {
          busy--;
        }
      }
      if (url.pathname === '/api/notes' && req.method === 'PUT') {
        const e = await readBody(req, 100_000);
        // 한 번에 하나씩 쓴다(빠르게 여러 번 저장해도 서로 덮지 않게)
        const job = saving.then(() => saveNotes(dir, e));
        saving = job.catch(() => {});
        return json(res, 200, await job);
      }
      if (req.method !== 'GET' && req.method !== 'HEAD') throw new HttpError(405, '허용하지 않는 요청');
      // 정적 파일은 pitch/ 안의 일반 파일만
      let rel;
      try {
        rel = decodeURIComponent(url.pathname);
      } catch {
        throw new HttpError(404, 'not found');
      }
      if (rel === '/') rel = '/presenter.html';
      const f = path.resolve(root, `.${rel}`);
      const real = fs.existsSync(f) ? fs.realpathSync(f) : '';
      if (!real.startsWith(root + path.sep) || !fs.statSync(real).isFile()) throw new HttpError(404, 'not found');
      res.writeHead(200, { 'content-type': TYPES[path.extname(real)] ?? 'application/octet-stream', 'cache-control': 'no-store' });
      return res.end(req.method === 'HEAD' ? undefined : fs.readFileSync(real));
    } catch (err) {
      if (res.headersSent) return res.end();
      return json(res, err instanceof HttpError ? err.status : 500, { error: String(err.message || err) });
    }
  });
  return server;
}

function main() {
  const [dir, portArg] = process.argv.slice(2);
  if (!dir) {
    console.error('usage: pitch-serve.mjs <projectDir> [port]');
    process.exit(64);
  }
  if (!fs.existsSync(path.join(dir, 'pitch', 'presenter.html'))) {
    console.error(`${path.join(dir, 'pitch', 'presenter.html')} 없음 — node pitch.mjs ${dir} 로 먼저 렌더`);
    process.exit(1);
  }
  const port = Number(portArg ?? 8790);
  const srv = createPitchServer(dir);
  srv.on('error', (e) => {
    console.error(e.code === 'EADDRINUSE' ? `포트 ${port} 를 이미 쓰는 중 — 다른 번호를 주세요: pitch-serve.mjs ${dir} ${port + 1}` : String(e.message || e));
    process.exit(1);
  });
  srv.listen(port, '127.0.0.1', () => {
    console.log(`발표자 화면: http://127.0.0.1:${port}/   (청중 화면은 발표자 화면에서 O)`);
    console.log(`덱만:        http://127.0.0.1:${port}/index.html`);
  });
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) main();
