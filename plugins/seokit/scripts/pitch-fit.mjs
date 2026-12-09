#!/usr/bin/env node
// 넘침 검사: pitch/index.html 을 headless Chrome 으로 실제로 그려 장마다 잰다.
//   node pitch-fit.mjs <projectDir> [--lines]   → .fde/pitch-fit.json (sha + errors + wrap). 넘치면 exit 1.
//   줄바꿈 점검(wrap)은 알리기만 한다. --lines 는 여러 줄인 글을 줄마다 출력한다.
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
  // 줄 재기(PT-14): 글 상자(인라인이 아닌 요소)마다, 그 상자가 "주인"인 글자(사이에 다른 상자가 없는 글자)를
  // 한 글자씩 재어 줄로 나눈다. 줄은 글자 상자가 세로로 겹치는지로 묶는다 — 같은 줄의 작은 글자는 top 이 달라서
  // top 값으로 묶으면 다른 줄로 잘못 잡힌다(실측). 숨긴 글자와 대본(.notes)·SVG 안 글자는 뺀다.
  const lineBlocks = (slide, k) => {
    const blocks = new Map();
    const owner = (el) => {
      let x = el;
      while (x && x !== slide && getComputedStyle(x).display.startsWith('inline') && x.tagName !== 'svg') x = x.parentElement;
      return x;
    };
    const hidden = (el) => {
      for (let x = el; x && x !== slide.parentElement; x = x.parentElement) {
        const cs = getComputedStyle(x);
        if (cs.display === 'none' || cs.visibility === 'hidden' || parseFloat(cs.opacity) < 0.05) return true;
      }
      return false;
    };
    const tw = document.createTreeWalker(slide, NodeFilter.SHOW_TEXT);
    while (tw.nextNode()) {
      const t = tw.currentNode;
      const el = t.parentElement;
      if (!t.textContent.trim() || el.closest('.notes') || el.closest('svg') || hidden(el)) continue;
      const box = owner(el);
      if (!blocks.has(box)) blocks.set(box, []);
      const chars = blocks.get(box);
      const r = document.createRange();
      const s = t.textContent;
      for (let i = 0; i < s.length; i++) {
        r.setStart(t, i);
        r.setEnd(t, i + 1);
        const b = [...r.getClientRects()].find((x) => x.width > 0 && x.height > 0);
        if (/\s/.test(s[i])) chars.push({ c: ' ' });
        else if (b) chars.push({ c: s[i], top: b.top, bottom: b.bottom, left: b.left, right: b.right });
      }
    }
    const res = [];
    for (const [box, chars] of blocks) {
      const lines = [];
      let cur = null;
      for (const ch of chars) {
        if (ch.c === ' ') { if (cur) cur.t += ' '; continue; }
        const ov = cur ? Math.min(cur.bottom, ch.bottom) - Math.max(cur.top, ch.top) : -1;
        if (!cur || ov < Math.min(cur.bottom - cur.top, ch.bottom - ch.top) * 0.5) {
          cur = { t: '', top: ch.top, bottom: ch.bottom, left: ch.left, right: ch.right };
          lines.push(cur);
        }
        cur.t += ch.c;
        cur.top = Math.min(cur.top, ch.top);
        cur.bottom = Math.max(cur.bottom, ch.bottom);
        cur.left = Math.min(cur.left, ch.left);
        cur.right = Math.max(cur.right, ch.right);
      }
      if (lines.length < 2) continue;
      res.push({
        tag: box.tagName, cls: box.className, align: getComputedStyle(box).textAlign,
        lines: lines.map((l) => ({ t: l.t.replace(/\s+/g, ' ').trim(), w: Math.round((l.right - l.left) * k) })),
      });
    }
    return res;
  };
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
      wrap: lineBlocks(s, k),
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

// ── 한국어 줄바꿈 품질(PT-14) ────────────────────────────────────────
// 기준: W3C klreq(https://www.w3.org/TR/klreq/) 7.1.2/7.1.3 금칙, WebKit·Chrome 의 text-wrap 글,
// Butterick Practical Typography(가운데 정렬). 아래 수치(25%·3음절·0.6·3줄)는 출처 없는 경험값이다.
export const RUNT_RATIO = 0.25; // 경험값: 마지막 줄이 가장 긴 줄의 25% 미만이면 자투리
export const RUNT_SYLLABLES = 3; // 경험값: 마지막 줄의 한글이 3음절 이하면 자투리
export const BALANCE_RATIO = 0.6; // 경험값: 2~3줄 제목에서 가장 짧은 줄 < 가장 긴 줄 × 0.6 이면 경고
export const CENTER_LINES = 3; // 경험값: 가운데 정렬 글이 3줄 이상이면 경고
const NO_START = /^[·•∙‧→←↓↑⇒)\]}〉》」』】〕,.!?:;%…]/; // 줄 맨 앞 금지
const NO_END = /[(\[{〈《「『【〔]$/; // 줄 맨 끝 금지

// blocks: [{ n, tag, cls, align, lines: [{ t, w }] }] → [{ n, level: '위반'|'경고', rule, msg }]
export function judgeWrap(blocks) {
  const out = [];
  for (const b of blocks) {
    const L = b.lines;
    const max = Math.max(...L.map((l) => l.w));
    const where = `${b.n}장 ${b.tag.toLowerCase()}${b.cls ? `.${String(b.cls).split(' ')[0]}` : ''}`;
    const shown = L.map((l) => l.t).join(' ⏎ ');
    const add = (level, rule, why) => out.push({ n: b.n, level, rule, msg: `${where} [${rule}] ${why}: "${shown}"` });
    const last = L.at(-1);
    const hangul = (last.t.match(/[가-힣]/g) ?? []).length;
    const oneWord = !/\s/.test(last.t);
    if (oneWord || (hangul > 0 && hangul <= RUNT_SYLLABLES) || last.w < max * RUNT_RATIO) {
      add('위반', '자투리 줄', `마지막 줄이 ${oneWord ? '한 어절' : hangul <= RUNT_SYLLABLES && hangul > 0 ? `${hangul}음절` : `가장 긴 줄의 ${Math.round((last.w / max) * 100)}%`}(${last.t})`);
    }
    for (let i = 1; i < L.length; i++) {
      const [a, c] = [L[i - 1].t, L[i].t];
      if (/\d[\d,.]*$/.test(a) && /^[가-힣]/.test(c)) add('위반', '숫자 떨어짐', `숫자와 뒤 말이 다른 줄(${a.split(' ').at(-1)} ⏎ ${c.split(' ')[0]})`);
      if (NO_START.test(c)) add('위반', '금칙', `줄 맨 앞에 ${c[0]}`);
      if (NO_END.test(a)) add('위반', '금칙', `줄 맨 끝에 ${a.at(-1)}`);
    }
    const min = Math.min(...L.map((l) => l.w));
    if (b.tag === 'H1' && L.length <= 3 && min < max * BALANCE_RATIO) add('경고', '줄 길이', `가장 짧은 줄이 가장 긴 줄의 ${Math.round((min / max) * 100)}%`);
    if (b.align === 'center' && L.length >= CENTER_LINES) add('경고', '가운데 정렬', `가운데 정렬 ${L.length}줄 — 짧은 제목에만 쓴다`);
  }
  return out;
}

// 여러 줄인 글 상자마다 줄과 (줄 폭 / 가장 긴 줄 폭)을 보여 준다. 뜻 덩어리가 갈렸는지는 이걸 보고 사람이 판단한다
export function formatLines(blocks) {
  return blocks.map((b) => {
    const max = Math.max(...b.lines.map((l) => l.w));
    return `${b.n}장 ${b.tag.toLowerCase()}${b.cls ? `.${String(b.cls).split(' ')[0]}` : ''}\n${b.lines.map((l) => `    ${String(Math.round((l.w / max) * 100)).padStart(3)}%  ${l.t}`).join('\n')}`;
  }).join('\n');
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
    console.error('usage: pitch-fit.mjs <projectDir> [--lines]');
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
  const blocks = slides.flatMap((s) => s.wrap.map((b) => ({ n: s.n, ...b })));
  const wrap = judgeWrap(blocks);
  const rec = { schema: 'fde-pitch-fit/1', sha: createHash('sha256').update(html).digest('hex'), at: new Date().toISOString(), slides: slides.length, errors, wrap: wrap.map((x) => x.msg) };
  fs.writeFileSync(path.join(dir, '.fde', 'pitch-fit.json'), JSON.stringify(rec, null, 2) + '\n');
  // 줄바꿈 품질은 판정이 경험값이라 막지 않고 알린다(PT-14). 뜻 덩어리(예: "매출 전표 / 생성")는 --lines 로 보고 사람이 판단한다
  if (process.argv.includes('--lines')) console.log(`[여러 줄인 글 — 화면 번호, 가장 긴 줄 대비 폭]\n${formatLines(blocks) || '(없음)'}`);
  if (wrap.length) {
    console.log(`[줄바꿈 점검] 위반 ${wrap.filter((x) => x.level === '위반').length} · 경고 ${wrap.filter((x) => x.level === '경고').length}:`);
    for (const x of wrap) console.log(`  - ${x.level} ${x.msg}`);
  } else console.log('줄바꿈 점검: 위반·경고 없음');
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
