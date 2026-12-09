#!/usr/bin/env node
// 넘침 검사: pitch/index.html 을 headless Chrome 으로 실제로 그려 장마다 잰다.
//   node pitch-fit.mjs <projectDir>   → .fde/pitch-fit.json (sha + errors). 넘치면 exit 1.
// 글자 수 검사만으로는 잘림을 못 잡는다. pitch.mjs check 는 이 기록이 현재 HTML 과 맞을 때만 통과한다.

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { createHash } from 'node:crypto';

export const MIN_FONT = 24;

// 브라우저 안에서 실행된다. 출처·쪽번호(.small)는 보조 글자라 24px 기준에서 뺀다.
function measure() {
  const out = [];
  const all = [...document.querySelectorAll('.slide')];
  for (const s of all) {
    all.forEach((x) => x.classList.toggle('on', x === s));
    const k = 1280 / s.getBoundingClientRect().width;
    const box = s.getBoundingClientRect();
    const outside = [];
    const texts = [];
    let minFont = 999;
    const tw = document.createTreeWalker(s, NodeFilter.SHOW_TEXT);
    while (tw.nextNode()) {
      const t = tw.currentNode;
      const el = t.parentElement;
      if (!t.textContent.trim() || el.closest('.notes')) continue;
      const small = !!el.closest('.small');
      if (!small) minFont = Math.min(minFont, parseFloat(getComputedStyle(el).fontSize));
      const r = document.createRange();
      r.selectNodeContents(t);
      for (const b of r.getClientRects()) {
        const inX = b.left >= box.left - 1 && b.right <= box.right + 1;
        const inY = b.top >= box.top - 1 && b.bottom <= box.bottom + 1;
        if (!inX || !inY) outside.push(t.textContent.trim().slice(0, 20));
        texts.push({ b, el, t: t.textContent.trim().slice(0, 14) });
      }
    }
    // 글줄끼리 겹침: 서로 다른 요소의 글상자가 가로·세로 모두 6px 넘게 겹칠 때만 센다.
    const overlaps = [];
    for (let i = 0; i < texts.length; i++) {
      for (let j = i + 1; j < texts.length; j++) {
        const [a, c] = [texts[i], texts[j]];
        if (a.el === c.el || a.el.contains(c.el) || c.el.contains(a.el)) continue;
        const w = Math.min(a.b.right, c.b.right) - Math.max(a.b.left, c.b.left);
        const h = Math.min(a.b.bottom, c.b.bottom) - Math.max(a.b.top, c.b.top);
        if (w * k > 6 && h * k > 6) overlaps.push(`${a.t}|${c.t}`);
      }
    }
    // .main 은 가운데 정렬이라 scrollHeight 가 위쪽 넘침을 못 센다 — 안쪽 요소의 실제 상자를 본문 칸과 비교한다.
    const main = s.querySelector('.main').getBoundingClientRect();
    let w = 0;
    let h = 0;
    for (const el of s.querySelectorAll('.main *')) {
      if (el.closest('svg') && el.tagName !== 'svg') continue;
      const r = el.getBoundingClientRect();
      if (!r.width && !r.height) continue; // style·숨긴 요소
      w = Math.max(w, r.right - main.right, main.left - r.left);
      h = Math.max(h, r.bottom - main.bottom, main.top - r.top);
    }
    out.push({
      n: Number(s.dataset.i) + 1,
      w: Math.round(w * k), h: Math.round(h * k),
      minFont, outside: [...new Set(outside)], overlaps: [...new Set(overlaps)].slice(0, 3),
    });
  }
  return out;
}

export function judgeFit(slides, expected) {
  const e = [];
  if (slides.length !== expected) e.push(`측정한 장이 ${slides.length}장 — 덱은 ${expected}장`);
  for (const s of slides) {
    if (s.h > 1) e.push(`${s.n}장 세로 ${s.h}px 넘침`);
    if (s.w > 1) e.push(`${s.n}장 가로 ${s.w}px 넘침`);
    if (s.minFont < MIN_FONT) e.push(`${s.n}장 글자 ${s.minFont}px < ${MIN_FONT}px`);
    for (const t of s.outside) e.push(`${s.n}장 글자가 장 밖으로 나감: "${t}"`);
    for (const t of s.overlaps) e.push(`${s.n}장 글자 겹침: ${t}`);
  }
  return e;
}

export function findChrome() {
  const c = [
    process.env.CHROME_PATH,
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
    '/Applications/Chromium.app/Contents/MacOS/Chromium',
    '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser',
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  ].filter(Boolean);
  return c.find((p) => fs.existsSync(p)) ?? null;
}

// 결과가 나오는 즉시 브라우저를 끝낸다 (headless Chrome 은 dump 뒤에도 남아 있을 때가 있다).
function dumpDom(chrome, file, profile) {
  return new Promise((resolve, reject) => {
    const p = spawn(chrome, ['--headless=new', '--no-first-run', '--disable-gpu', `--user-data-dir=${profile}`, '--window-size=1280,720', '--hide-scrollbars', '--virtual-time-budget=3000', '--dump-dom', pathToFileURL(file).href], { stdio: ['ignore', 'pipe', 'ignore'] });
    let buf = '';
    let done = false;
    const finish = (fn, v) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      p.kill('SIGKILL');
      fn(v);
    };
    const timer = setTimeout(() => finish(reject, new Error('브라우저가 45초 안에 응답하지 않음')), 45000);
    p.stdout.on('data', (d) => {
      buf += d;
      if (buf.includes('</html>')) finish(resolve, buf);
    });
    p.on('error', (e) => finish(reject, e));
    p.on('exit', () => setTimeout(() => finish(resolve, buf), 200));
  });
}

export async function measureHtml(html, chrome = findChrome()) {
  if (!chrome) throw new Error('Chrome·Edge·Chromium 을 찾지 못함 — 설치하거나 CHROME_PATH 를 지정할 것');
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'pitch-fit-'));
  try {
    const f = path.join(tmp, 'm.html');
    const inject = `<script>addEventListener('load',()=>document.fonts.ready.then(()=>{const r=(${measure.toString()})();const p=document.createElement('pre');p.id='fit-result';p.textContent=JSON.stringify(r);document.body.append(p);}))</script>`;
    fs.writeFileSync(f, html.replace('</body>', () => inject + '</body>'));
    const dom = await dumpDom(chrome, f, path.join(tmp, 'prof'));
    const m = dom.match(/<pre id="fit-result">([\s\S]*?)<\/pre>/);
    if (!m) throw new Error('브라우저 측정 결과가 없음');
    return JSON.parse(m[1].replaceAll('&lt;', '<').replaceAll('&gt;', '>').replaceAll('&amp;', '&'));
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  }
}

async function main() {
  const dir = process.argv[2];
  if (!dir) {
    console.error('usage: pitch-fit.mjs <projectDir>');
    process.exit(64);
  }
  const hp = path.join(dir, 'pitch', 'index.html');
  if (!fs.existsSync(hp)) {
    console.error(`${hp} 없음 — pitch.mjs 로 먼저 렌더`);
    process.exit(1);
  }
  const html = fs.readFileSync(hp, 'utf8');
  const slides = await measureHtml(html);
  const errors = judgeFit(slides, (html.match(/<section class="slide/g) ?? []).length);
  const rec = { schema: 'fde-pitch-fit/1', sha: createHash('sha256').update(html).digest('hex'), at: new Date().toISOString(), slides: slides.length, errors };
  fs.writeFileSync(path.join(dir, '.fde', 'pitch-fit.json'), JSON.stringify(rec, null, 2) + '\n');
  if (errors.length) {
    console.error(`[넘침 검사 실패] ${errors.length}건:`);
    for (const x of errors) console.error(`  - ${x}`);
    process.exit(1);
  }
  console.log(`넘침 검사 통과: ${slides.length}장`);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  main().catch((e) => {
    console.error(`[넘침 검사 불가] ${e.message}`);
    process.exit(1);
  });
}
