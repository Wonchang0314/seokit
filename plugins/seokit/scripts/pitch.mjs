#!/usr/bin/env node
// 발표 슬라이드 프레임: .fde/pitch.json → pitch/index.html
//
//   node pitch.mjs init  <projectDir>   # 빈 틀(.fde/pitch.json) 만들기 — 있으면 덮어쓰지 않음
//   node pitch.mjs       <projectDir>   # 검사 → pitch/index.html
//   node pitch.mjs check <projectDir>   # 지금 원천으로 다시 그린 HTML 과 같고 넘침 검사를 통과했나
//   node pitch.mjs reader <projectDir>  # 맥락 없는 독자에게 건넬 꾸러미(청중 + 장마다 제목·화면 글, 대본은 빼고)
//
// 어떤 과제든 같은 모양이 나온다: 1280×720 고정 무대, 청중별 고정 순서(frame — seokit docs/adr/0001)
//   customer: 표지 → 회사 → 문제 → 해결 → 시연 → 마무리 (부록 없음 — 결정·위험은 대본의 "발표 전 숙지" 칸)
//   internal: 문제 → 근거 → 결정 → 데모 → 검증 → 위험 → 요청
// 5초 기준(한 장 = 결론 제목 1개 + 시각 요소 1개, 설명 없음). 설명·출처·추정 표시는 대본(pitch/script.md)으로 간다.
// 모델이 쓰는 것: 문제·근거·데모·검증·요청 장의 문장과 시각 요소, 출처 목록(sources), 남은 위험(risks).
// 렌더러가 직접 만드는 것(모델이 쓰거나 뺄 수 없음):
//   - 결정 장: docs/adr/*.md 의 사용자 문장(> 인용)을 한 글자도 바꾸지 않고 결정당 1장
//   - 위험 장: 제안 상태(임시) 결정 전부 + risks
//   - CSV 수치: 파일·열·집계만 받아 pitch-data.mjs 가 계산

import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { loadDecisions } from './adr.mjs';
import { compute, fmt, isScale } from './pitch-data.mjs';
import { renderPresenter } from './pitch-presenter.mjs';

export const SCHEMA = 'fde-pitch/4';
// 청중에 따라 틀을 고른다(seokit docs/adr/0001). 장 종류 이름은 검사 안내에만 쓰고 화면에는 붙이지 않는다(기준 §2·§6).
const KIND_LABEL = { cover: '표지', company: '회사', problem: '문제', evidence: '근거', solution: '해결', decision: '결정', demo: '시연', verify: '검증', risk: '위험', ask: '요청', closing: '마무리' };
export const FRAMES = {
  // 고객사 청중: 표지(자동) → 회사 → 문제 → 해결 → 시연 → 마무리. 부록 없음 — 결정·위험은 대본의 "발표 전 숙지" 칸(seokit docs/adr/0002)
  customer: { name: '고객사용', order: ['company', 'problem', 'solution', 'demo', 'closing'], required: ['problem', 'closing'],
    wrong: { evidence: '근거는 회사·문제 장 대본(notes)과 질문 대비로', ask: '요청은 마무리(closing) 장의 asks 로', verify: '검증 결과는 그 장의 notes.qa(질문 대비)로' } },
  // 내부 검토: 문제 → 근거 → 결정(자동) → 데모 → 검증 → 위험(자동) → 요청
  internal: { name: '내부 검토용', order: ['problem', 'evidence', 'decision', 'demo', 'verify', 'risk', 'ask'], required: ['problem', 'ask'],
    wrong: { company: 'frame: customer 로 바꾸거나 이 장을 지울 것', solution: 'frame: customer 로 바꾸거나 근거(evidence) 장으로', closing: '요청(ask) 장으로' } },
};
export const SLIDE_ORDER = FRAMES.internal.order;
const VISUAL_KINDS = ['company', 'problem', 'evidence', 'solution', 'verify'];
export const PROJECT_MAX = 24;
export const SUBTITLE_MAX = 20;
export const BODY_SLIDE_MAX = 15;
export const BODY_MAX = 40;
export const TITLE_MIN = 8;
export const TITLE_MAX = 32;
export const RISK_MAX = 60;
export const VISUALS = ['number', 'bar', 'line', 'flow', 'pain', 'change', 'logos'];
export const STRIP_CELLS = 10;
export const TODO = '(채울 것)';
export const BODY_REASONS = ['그림 읽기', '정리 화면']; // 기준 §2: 설명은 기본으로 넣지 않는다. 이 둘일 때만
export const SECTION_MAX = 20;
const PER_SLIDE = 3;
const QUOTE_MAX = 170; // 28px 여섯 줄에 들어가는 원문 글자 수

const esc = (s) => String(s ?? '').replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
// `코드` 표기만 <code> 로 바꾼다(그 외 마크업 불허).
// 뜻 덩어리 묶기(PT-14): "{{매출 전표}}" → 한 줄에서 갈리지 않는 <span class="nw">. 줄바꿈은 CSS(keep-all·balance)가 맡고,
// CSS 가 모르는 뜻 덩어리만 문구에서 묶는다. 괄호는 화면·글자 수·대본에 나오지 않는다.
const NW = /\{\{([^{}]+?)\}\}/g;
const nw = (h) => h.replace(NW, '<span class="nw">$1</span>');
export const plain = (s) => String(s ?? '').replace(NW, '$1');
const text = (s) => nw(esc(s));
const inline = (s) => nw(esc(s).replace(/`([^`]+)`/g, '<code>$1</code>'));
const filled = (v) => typeof v === 'string' && v.trim().length > 0;
const len = (s) => [...plain(s)].length;
const chunk = (arr, n) => Array.from({ length: Math.ceil(arr.length / n) }, (_, i) => arr.slice(i * n, i * n + n));
export const sha = (s) => createHash('sha256').update(s).digest('hex');
// 넘침 기록의 sha: 대본(notes)은 화면에 그려지지 않으므로 빼고 잰다 — 발표자 화면에서 대본만 고쳐도 넘침 검사를 다시 할 필요가 없다(PT-19)
export const fitSha = (html) => sha(html.replace(/<aside class="notes">[\s\S]*?<\/aside>/g, ''));
// 창 동기화 채널·청중 창 이름(PT-16): 과제마다 달라야 두 발표를 함께 띄워도 섞이지 않는다
export function deckChannel(p) {
  const h = sha(JSON.stringify([p.project ?? '', p.company ?? '', plain(p.title)])).slice(0, 10);
  return { channel: `fde-pitch-${h}`, win: `fde-pitch-audience-${h}` };
}
const insideProject = (f) => filled(f) && !path.isAbsolute(f) && !/^[A-Za-z]:|^\\/.test(f) && !f.split(/[\\/]/).includes('..');

// ── 색 ────────────────────────────────────────────────────────────────
const HEX = /^#[0-9a-fA-F]{6}$/;
const lum = (h) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
export const contrastOnWhite = (h) => 1.05 / (lum(h) + 0.05);

// ── 사용자 원문 나누기: 이어 붙이면 원문과 똑같다 ─────────────────────────
export function splitVerbatim(text, max = QUOTE_MAX) {
  const cs = [...String(text ?? '')];
  const out = [];
  let i = 0;
  while (cs.length - i > max) {
    const win = cs.slice(i, i + max);
    let cut = -1;
    for (let k = win.length - 1; k >= max / 2; k--) if (/\s/.test(win[k]) && /[.!?。]/.test(win[k - 1] ?? '')) { cut = k + 1; break; }
    if (cut < 0) for (let k = win.length - 1; k >= max / 2; k--) if (/\s/.test(win[k])) { cut = k + 1; break; }
    if (cut < 0) cut = max;
    out.push(cs.slice(i, i + cut).join(''));
    i += cut;
  }
  out.push(cs.slice(i).join(''));
  return out;
}

// ── 출처: pitch.json 의 sources(키 → 그 자료가 말하는 사실 한 줄)와 결정 기록 ─────
const SKIP = new Set(['id', 'no', 'refs', 'source', 'loc', 'file', 'evidenceIds', 'evidence', 'module']);
function numbersIn(v, acc = new Set()) {
  if (typeof v === 'number') acc.add(String(v));
  else if (typeof v === 'string') for (const m of v.match(/\d[\d,]*(\.\d+)?/g) ?? []) acc.add(m.replaceAll(',', ''));
  else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) if (!SKIP.has(k)) numbersIn(x, acc);
  return acc;
}
function sourceBook(p, { decisions }) {
  return new Map([
    ...Object.entries(p?.sources ?? {}).map(([k, text]) => [k, { text }]),
    ...(decisions?.decisions ?? []).map((x) => [x.id, x]),
  ]);
}
const SRC_HINT = 'sources 에 등록한 키(예: 00002)·결정 ID(ADR-0001)·추정';

function strayBraces(v, at = '', acc = []) {
  if (typeof v === 'string') { if (/\{\{|\}\}/.test(v.replace(NW, ''))) acc.push(at || '(최상위)'); }
  else if (Array.isArray(v)) v.forEach((x, i) => strayBraces(x, `${at}[${i}]`, acc));
  else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) strayBraces(x, at ? `${at}.${k}` : k, acc);
  return acc;
}

function todos(v, at = '', acc = []) {
  if (typeof v === 'string') { if (v.includes(TODO)) acc.push(at || '(최상위)'); }
  else if (Array.isArray(v)) v.forEach((x, i) => todos(x, `${at}[${i}]`, acc));
  else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) todos(x, at ? `${at}.${k}` : k, acc);
  return acc;
}

// ── 로고: brand.json 의 회사 로고(logo)와 채널 로고 세트(channels). 확인한 로고만 쓴다(기준 §7) ─────
const logoSet = (brand) => new Map([
  ...(brand?.logo ? [[brand.name, { logo: brand.logo }]] : []),
  ...(brand?.channels ?? []).map((c) => [c?.name, c]),
]);
const imgSrc = (file, buf) => `data:image/${/\.svg$/i.test(file) ? 'svg+xml' : 'png'};base64,${buf.toString('base64')}`;

// ── 시연 캡처: 화면 전체를 그대로 보이고, 포커스 자리만 밝게 + 그 자리를 확대한 돋보기 카드(기준 §8) ─────
export const SHOT_MAX = 6;
export const FOCUS_MAX = 2;
export function pngSize(buf) {
  if (!buf || buf.length < 24 || buf.readUInt32BE(0) !== 0x89504e47 || buf.toString('latin1', 12, 16) !== 'IHDR') return null;
  return { w: buf.readUInt32BE(16), h: buf.readUInt32BE(20) };
}
function checkShots(shots, at, ctx) {
  const e = [];
  if (!Array.isArray(shots) || shots.length < 1 || shots.length > SHOT_MAX) return [`${at} shots 는 1~${SHOT_MAX}장 — 캡처마다 클릭 한 번`];
  shots.forEach((sh, i) => {
    const w = `${at}.shots[${i}]`;
    if (!insideProject(sh?.image) || !/\.png$/i.test(sh.image)) e.push(`${w}.image 는 과제 폴더 안의 png 상대 경로`);
    else if (!ctx.readFile?.(sh.image)) e.push(`${w} 캡처 파일 없음: ${sh.image}`);
    else if (!pngSize(ctx.readFile(sh.image))) e.push(`${w} png 로 읽을 수 없음: ${sh.image}`);
    const fs_ = sh?.focus ?? [];
    if (fs_.length < 1) e.push(`${w}.focus 1곳 이상 — 확대해 보여 줄 자리`);
    if (fs_.length > FOCUS_MAX) e.push(`${w}.focus ${fs_.length}곳 — 카드가 작아진다. 가장 중요한 자리만(${FOCUS_MAX}곳까지), 나머지는 캡처를 나눌 것`);
    fs_.forEach((r, j) => {
      const ok = ['x', 'y', 'w', 'h'].every((k) => typeof r?.[k] === 'number' && r[k] >= 0 && r[k] <= 1) && r.w > 0 && r.h > 0;
      if (!ok) e.push(`${w}.focus[${j}] 는 { x, y, w, h } — 화면 크기에 대한 비율(0~1)`);
      else if (r.x + r.w > 1.0001 || r.y + r.h > 1.0001) e.push(`${w}.focus[${j}] 가 화면 밖으로 나간다`);
    });
  });
  return e;
}
const SHOT_W = 1136;
const SHOT_H = 480;
const LENS_W = 400;
const LENS_H = 180;
function shotHtml(sh, ctx) {
  const buf = ctx.readFile(sh.image);
  const { w: iw, h: ih } = pngSize(buf);
  const k = Math.min(SHOT_W / iw, SHOT_H / ih);
  const [W, H] = [Math.round(iw * k), Math.round(ih * k)];
  const id = sha(sh.image).slice(0, 10);
  const holes = sh.focus.map((r) => `M${r.x} ${r.y}h${r.w}v${r.h}h${-r.w}z`).join('');
  const parts = sh.focus.map((r) => {
    const [fw, fh] = [r.w * W, r.h * H];
    let cw = Math.min(LENS_W, W - 32);
    let ch = (cw * fh) / fw;
    if (ch > LENS_H) { ch = LENS_H; cw = (ch * fw) / fh; }
    const z = cw / fw;
    const below = r.y + r.h / 2 < 0.5;
    const cx = (r.x + r.w / 2) * W;
    const left = Math.max(16, Math.min(W - cw - 16, cx - cw / 2));
    const top = below ? H - ch - 16 : 16;
    const [x1, y1] = [cx, below ? (r.y + r.h) * H : r.y * H];
    const [x2, y2] = [left + cw / 2, below ? top : top + ch];
    const n = (v) => v.toFixed(1);
    return {
      lens: `<div class="lens ${below ? 'below' : 'above'}" data-s="${id}" style="left:${n(left)}px;top:${n(top)}px;width:${n(cw)}px;height:${n(ch)}px;background-size:${n(W * z)}px ${n(H * z)}px;background-position:${n(-r.x * W * z)}px ${n(-r.y * H * z)}px"></div>`,
      line: `<line class="lead" x1="${n(x1)}" y1="${n(y1)}" x2="${n(x2)}" y2="${n(y2)}" stroke="#fff" stroke-width="3" stroke-dasharray="6 6"/>`,
      ring: `<rect x="${n(r.x * W)}" y="${n(r.y * H)}" width="${n(fw)}" height="${n(fh)}" fill="none" stroke="#fff" stroke-width="3" rx="4"/>`,
    };
  });
  return `<style>[data-s="${id}"]{background-image:url(${imgSrc(sh.image, buf)})}</style><div class="shot" style="width:${W}px;height:${H}px"><div class="shot-img" data-s="${id}" role="img" aria-label="시연 화면" style="background-size:100% 100%"></div><svg class="dimmer" viewBox="0 0 1 1" preserveAspectRatio="none"><path class="dim" fill-rule="evenodd" d="M0 0h1v1h-1z${holes}"/></svg><svg class="leads" viewBox="0 0 ${W} ${H}">${parts.map((x) => x.ring + x.line).join('')}</svg>${parts.map((x) => x.lens).join('')}</div>`;
}

// ── 대본 칸: { say: 말할 것, qa: [질문 대비], basis: [근거 덧붙임] } ──────────────
// 근거는 렌더러가 sources·CSV·결정 기록에서 채우고, basis 는 그 밖에 덧붙일 것만. 내부 번호는 질문 대비에서만(기준 §3).
const INTERNAL_ID = /(?<![A-Za-z0-9-])(ADR-\d{4,}|[DT]\d{4,})(?![0-9])/;
export function checkNotes(n, at) {
  if (n == null) return [];
  if (typeof n !== 'object' || Array.isArray(n)) return [`${at} notes 는 { say, qa, basis } — say: 말할 것, qa: 질문 대비 목록, basis: 근거 덧붙임 목록`];
  const e = [];
  if (!filled(n.say)) e.push(`${at} notes.say(말할 것) 없음`);
  else {
    const m = INTERNAL_ID.exec(n.say);
    if (m) e.push(`${at} notes.say 에 내부 번호 ${m[1]} — 말할 것은 청중의 말로("고객사 자료에 따르면"), 번호는 qa(질문 대비)에`);
  }
  for (const k of ['qa', 'basis']) if (n[k] != null && (!Array.isArray(n[k]) || !n[k].every(filled))) e.push(`${at} notes.${k} 는 문자열 목록`);
  return e;
}

// ── 시각 요소 검사 ─────────────────────────────────────────────────────
function checkVisual(v, at, ctx, book) {
  const e = [];
  const calc = (data, where) => {
    if (data?.file != null && !insideProject(data.file)) {
      e.push(`${where} 데이터 파일은 과제 폴더 안의 상대 경로여야 함: ${data.file}`);
      return null;
    }
    try {
      return compute(data, ctx.readFile ?? (() => null));
    } catch (x) {
      e.push(`${where} ${x.message}`);
      return null;
    }
  };
  if (!VISUALS.includes(v?.type)) return [`${at} visual.type 은 ${VISUALS.join('|')}`];
  if (!isScale(v.scale)) e.push(`${at} visual.scale 은 만|억`);
  if (len(v.unit) > 4) e.push(`${at} visual.unit 4자 이하`);
  // 큰 숫자 하나: CSV 계산(data) 또는 출처 문장에 있는 숫자(text + source). 출처가 없으면 source: '추정'
  const numItem = (it, w, { labelOptional = false } = {}) => {
    if (labelOptional ? it?.label != null && (!filled(it.label) || len(it.label) > 12) : !filled(it?.label) || len(it.label) > 12) e.push(`${w} label 은 1~12자`);
    if (len(it?.unit) > 4) e.push(`${w} unit 4자 이하`);
    if (!isScale(it?.scale)) e.push(`${w} scale 은 만|억`);
    if (it?.data && it.text != null) e.push(`${w} data 와 text 중 하나만`);
    else if (it?.data) {
      const r = calc(it.data, w);
      if (r?.rows) e.push(`${w} 큰 숫자에는 groupBy 를 쓰지 않음`);
    } else {
      if (!/\d/.test(it?.text ?? '') || len(it.text) > 8) e.push(`${w} text 는 숫자를 포함한 8자 이하`);
      if (it?.source === '추정') return;
      const rec = book.get(it?.source);
      if (!rec) e.push(`${w} 출처 "${it?.source ?? ''}" 를 찾을 수 없음 — ${SRC_HINT}`);
      else {
        const have = numbersIn(rec);
        for (const n of numbersIn(String(it.text ?? ''))) if (!have.has(n)) e.push(`${w} 숫자 "${n}" 이 출처 ${it.source} 의 기록에 없음`);
      }
    }
  };
  if (v.type === 'number') {
    const items = v.items ?? [];
    if (items.length < 1 || items.length > 3) e.push(`${at} 큰 숫자는 1~3개`);
    items.forEach((it, i) => numItem(it, `${at}.items[${i}]`));
  }
  if (v.type === 'logos') {
    const items = v.items ?? [];
    if (items.length < 1 || items.length > 12) e.push(`${at} 로고는 1~12개`);
    const set = logoSet(ctx.brand);
    for (const n of items) if (!set.has(n)) e.push(`${at} "${n}" — 확인한 로고가 없다. .fde/brand.json 의 channels 에 확인한 로고 파일을 넣거나 이 이름을 뺀다(지어내지 않는다)`);
  }
  if (v.type === 'change') {
    // 전후 비교: 클릭마다 한 단계, 마지막에 전체 흐름. 바뀐 것은 모양(취소선 → ↓)으로 보여 주고 "지금/이제" 라벨은 쓰지 않는다(기준 §5)
    const st = v.steps ?? [];
    if (st.length < 1 || st.length > 5) e.push(`${at} change 는 1~5단계`);
    st.forEach((x, i) => {
      for (const [f, n] of [['name', 10], ['before', 18], ['after', 18]]) {
        if (!filled(x?.[f]) || len(x[f]) > n) e.push(`${at}.steps[${i}].${f} 는 1~${n}자${f === 'name' ? ' — 할 일이 아니라 고객이 얻는 것으로(예: 주문 자동 수집)' : ''}`);
        else if (/^(지금|이제|전|후)\s*([:·]|$|\s)/.test(x[f])) e.push(`${at}.steps[${i}].${f} — 지금/이제 같은 라벨은 쓰지 않는다. 취소선과 ↓ 가 이미 말한다`);
      }
    });
  }
  if (v.type === 'pain') {
    // 큰 숫자 하나가 주인공, 단계 띠에서 아픈 칸만 강조색. 같은 크기 상자 + 화살표 + 번호의 흐름도는 진행처럼 읽혀 피한다(기준 §4)
    if (!v.number || typeof v.number !== 'object') e.push(`${at} number 하나 — { text, source } 또는 { data }`);
    else numItem(v.number, `${at}.number`, { labelOptional: true });
    const st = v.strip ?? [];
    if (st.length < 2 || st.length > 4) e.push(`${at} strip 은 2~4묶음 — 아프지 않은 단계와 아픈 단계를 나란히`);
    st.forEach((g, i) => {
      if (!filled(g?.label) || len(g.label) > 8) e.push(`${at}.strip[${i}] label 은 1~8자`);
      if (!Number.isInteger(g?.count) || g.count < 1) e.push(`${at}.strip[${i}] count 는 1 이상 정수 (칸 수)`);
    });
    const cells = st.reduce((a, g) => a + (Number.isInteger(g?.count) ? g.count : 0), 0);
    if (cells > STRIP_CELLS) e.push(`${at} strip 칸이 모두 ${cells}개 > ${STRIP_CELLS}칸`);
    if (st.length >= 2 && (!st.some((g) => g?.pain === true) || st.every((g) => g?.pain === true))) e.push(`${at} strip 에 pain: true 묶음과 아닌 묶음이 모두 있어야 — 강조색은 아픈 곳에만`);
  }
  if (v.type === 'bar' || v.type === 'line') {
    const r = calc(v.type === 'line' ? { ...v.data, order: 'key' } : v.data, at);
    if (r && !r.rows) e.push(`${at} ${v.type} 에는 data.groupBy 필요`);
    if (r?.rows) {
      if (v.type === 'bar') {
        if (r.rows.length < 2 || r.rows.length > 7) e.push(`${at} 막대는 2~7개 — 지금 ${r.rows.length}개 (data.top 으로 나머지를 '그 외'로 합칠 것)`);
        for (const x of r.rows) if (len(x.key) > 10) e.push(`${at} 막대 이름 "${x.key}" 10자 초과`);
        if (r.rows.some((x) => x.value < 0)) e.push(`${at} 음수는 막대로 그리지 않음 — line 또는 number`);
      } else {
        if (v.data?.top) e.push(`${at} line 에는 top 을 쓰지 않음`);
        if (r.rows.length < 3 || r.rows.length > 31) e.push(`${at} 선은 3~31점 — 지금 ${r.rows.length}점`);
        for (const x of r.rows) if (len(x.key) > 12) e.push(`${at} 점 이름 "${x.key}" 12자 초과`);
      }
      if (v.highlight != null && !r.rows.some((x) => x.key === v.highlight)) e.push(`${at} highlight "${v.highlight}" 가 데이터에 없음`);
    }
  }
  if (v.type === 'flow') {
    const ns = v.nodes ?? [];
    if (ns.length < 2 || ns.length > 6) e.push(`${at} 흐름도는 2~6칸`);
    ns.forEach((n, i) => {
      if (!filled(n?.label) || len(n.label) > 8) e.push(`${at}.nodes[${i}] label 은 1~8자`);
    });
    if (v.block) {
      if (!Number.isInteger(v.block.after) || v.block.after < 0 || v.block.after > ns.length - 2) e.push(`${at} block.after 는 0~${ns.length - 2} (몇 번째 칸 다음에서 막나)`);
      if (!filled(v.block.reason) || len(v.block.reason) > 14) e.push(`${at} block.reason 은 1~14자`);
    }
  }
  return e;
}

// ctx: { decisions, brand, readFile }
export function validatePitch(p, ctx) {
  const e = [];
  const { decisions, brand } = ctx;
  if (p?.schema !== SCHEMA) return [`schema 는 '${SCHEMA}' — 옛 규격(${p?.schema ?? '없음'})은 자동 변환하지 않는다. references/pitch-schema.md 를 보고 다시 작성`];
  const left = todos(p);
  if (left.length) return [`아직 채우지 않은 칸 ${left.length}개 ("${TODO}"): ${left.slice(0, 8).join(', ')}${left.length > 8 ? ' …' : ''}`];
  for (const k of ['title', 'audience']) if (!filled(p?.[k])) e.push(`${k} 없음`);
  for (const at of strayBraces(p)) e.push(`${at} — 뜻 덩어리 묶기 {{ }} 의 짝이 맞지 않음 (예: "{{매출 전표}} 생성")`);
  const F = FRAMES[p?.frame];
  if (!F) return [...e, `frame 은 customer|internal — 청중이 고객사면 customer(표지 → 회사 → 문제 → 해결 → 시연 → 마무리), 내부 검토면 internal`];
  if (p.frame === 'customer') {
    if (!filled(p.project) || len(p.project) > PROJECT_MAX) e.push(`project 는 1~${PROJECT_MAX}자 — 표지·마무리 상단의 프로젝트 이름(예: CNTV 플러스 OMS 구축)`);
    if (p.subtitle != null && (!filled(p.subtitle) || len(p.subtitle) > SUBTITLE_MAX)) e.push(`subtitle 은 1~${SUBTITLE_MAX}자 — 위에 이미 있는 말은 반복하지 않는다`);
    if (len(p.title) > TITLE_MAX) e.push(`title ${len(p.title)}자 > ${TITLE_MAX}자 (표지 제목)`);
  }
  if (p?.company != null && (!filled(p.company) || len(p.company) > 12)) e.push('company 는 1~12자');

  for (const [k, t] of Object.entries(p?.sources ?? {})) {
    if (!filled(t)) e.push(`sources.${k} 비어 있음 — 그 자료가 말하는 사실을 한 줄로`);
    if (/^(D|ADR-)\d+$/.test(k)) e.push(`sources.${k} — 결정 기록 ID(ADR-0001·D0001) 모양의 키는 결정과 겹친다`);
  }
  const book = sourceBook(p, ctx);
  const okSource = (s) => s === '추정' || book.has(s);
  const dMap = new Map((decisions?.decisions ?? []).map((d) => [d.id, d]));

  const slides = p?.slides ?? [];
  let last = -1;
  slides.forEach((s, i) => {
    const at = `slides[${i}](${s?.kind})`;
    if (s?.kind === 'decision' || s?.kind === 'risk') {
      e.push(`${at} ${s.kind} 장은 렌더러가 자동으로 만든다 — slides 에서 빼고 ${s.kind === 'risk' ? 'risks·mitigations' : 'notesFor'} 를 쓸 것`);
      return;
    }
    const k = F.order.indexOf(s?.kind);
    if (F.wrong[s?.kind]) e.push(`${at} ${s.kind} 장은 ${F.name} 틀에 없다 — ${F.wrong[s.kind]}`);
    else if (k < 0) e.push(`${at} kind 는 ${F.order.filter((x) => !['decision', 'risk'].includes(x)).join('|')}`);
    else if (k < last) e.push(`${at} 순서 위반 — ${F.order.map((x) => KIND_LABEL[x]).join(' → ')}`);
    else last = k;
    const t = len(s?.title);
    if (!filled(s?.title)) e.push(`${at} title 없음`);
    else if (t < TITLE_MIN) e.push(`${at} 제목 "${s.title}" — 이름표가 아니라 결론 문장으로 (${TITLE_MIN}자 이상)`);
    else if (t > TITLE_MAX) e.push(`${at} 제목 ${t}자 > ${TITLE_MAX}자`);
    e.push(...checkNotes(s?.notes, at));
    if (s?.points) e.push(`${at} 글머리표(points)는 쓰지 않음 — 시각 요소 하나와 본문 한 줄로`);
    if (s?.section != null && (!filled(s.section) || len(s.section) > SECTION_MAX)) e.push(`${at} section 은 1~${SECTION_MAX}자 (예: 01 회사와 문제)`);
    if (s?.body) {
      if (!BODY_REASONS.includes(s.body.reason)) e.push(`${at} body.reason 은 ${BODY_REASONS.join('|')} — 설명은 기본으로 넣지 않는다. 그 글이 없으면 그림을 읽을 수 없을 때만 body 를 쓰고, 아니면 notes 로`);
      if (!filled(s.body.text)) e.push(`${at} 본문 text 없음`);
      if (len(s.body.text) > BODY_MAX) e.push(`${at} 본문 ${len(s.body.text)}자 > ${BODY_MAX}자 — 장을 나누거나 notes 로`);
      if (!okSource(s.body.source)) e.push(`${at} 본문 출처 "${s.body.source ?? ''}" 를 찾을 수 없음 — ${SRC_HINT}`);
    }
    if (VISUAL_KINDS.includes(s?.kind)) {
      if (!s.visual) e.push(`${at} visual 없음 — ${VISUALS.join('|')} 중 하나`);
      else e.push(...checkVisual(s.visual, at, ctx, book));
    } else if (s?.visual) e.push(`${at} ${KIND_LABEL[s.kind] ?? s.kind} 장은 정해진 모양을 쓴다 — visual 을 빼고 장을 나눌 것`);
    if (s?.kind === 'demo' && s.shots != null) {
      if (s.steps != null) e.push(`${at} steps 와 shots 중 하나만 — 실제 화면이 있으면 shots`);
      e.push(...checkShots(s.shots, at, ctx));
    } else if (s?.kind === 'demo') {
      const steps = s.steps ?? [];
      if (steps.length < 2) e.push(`${at} steps 2개 이상 — 청중이 따라 할 시나리오`);
      steps.forEach((st, j) => {
        for (const f of ['do', 'see']) if (!filled(st?.[f]) || len(st[f]) > 18) e.push(`${at}.steps[${j}].${f} 는 1~18자`);
        if (st?.route != null && (!filled(st.route) || len(st.route) > 24)) e.push(`${at}.steps[${j}].route 는 1~24자`);
      });
    }
    if (s?.kind === 'ask' || s?.kind === 'closing') {
      const asks = s.asks ?? [];
      if (!asks.length && s.kind === 'ask') e.push(`${at} asks 없음 — 청중에게 받을 결정·자료`);
      asks.forEach((a, j) => {
        for (const [f, n] of [['what', 24], ['who', 14], ['deadline', 12]]) if (!filled(a?.[f]) || len(a[f]) > n) e.push(`${at}.asks[${j}].${f} 는 1~${n}자`);
      });
    }
  });
  for (const k of F.required) if (!slides.some((s) => s?.kind === k)) e.push(`${KIND_LABEL[k]}(${k}) 슬라이드 없음`);
  if (p.frame === 'customer' && p.featured != null) e.push('featured — 고객사용 틀은 확정 결정을 대본의 "발표 전 숙지" 칸에 전부 싣는다. featured 를 지울 것');

  for (const id of p?.featured ?? []) {
    const d = dMap.get(id);
    if (!d) e.push(`featured ${id} 가 결정 기록에 없음`);
    else if (d.status !== 'done') e.push(`featured ${id} 는 임시 결정 — 위험 장에 자동 노출된다`);
  }
  (p?.risks ?? []).forEach((r, i) => {
    if (!filled(r?.text) || len(r.text) > RISK_MAX) e.push(`risks[${i}].text 는 1~${RISK_MAX}자`);
    if (r?.plan != null && (!filled(r.plan) || len(r.plan) > BODY_MAX)) e.push(`risks[${i}].plan 은 1~${BODY_MAX}자`);
  });
  const prov = new Set((decisions?.decisions ?? []).filter((d) => d.status === 'provisional').map((d) => d.id));
  for (const [id, t] of Object.entries(p?.mitigations ?? {})) {
    if (!prov.has(id)) e.push(`mitigations.${id} — 임시 결정이 아님 (다른 위험은 risks[].plan 에)`);
    if (!filled(t) || len(t) > BODY_MAX) e.push(`mitigations.${id} 는 1~${BODY_MAX}자`);
  }
  const noteIds = new Set([...dMap.keys(), 'risk', ...(p.frame === 'customer' ? ['cover'] : [])]);
  for (const [id, n] of Object.entries(p?.notesFor ?? {})) {
    if (!noteIds.has(id)) e.push(`notesFor.${id} — 결정 ID·risk 만`);
    e.push(...checkNotes(n, `notesFor.${id}`).map((x) => x.replace(`notesFor.${id} notes`, `notesFor.${id}`)));
  }

  if (brand) {
    if (!filled(brand.name) || len(brand.name) > 12) e.push('brand.name 은 1~12자');
    if (brand.blocked != null) e.push('brand.blocked 는 쓰지 않는다 — 강조색은 고객 색 하나(accent, 없으면 color)');
    for (const k of ['color', 'accent']) {
      if (brand[k] == null && k !== 'color') continue;
      if (!HEX.test(brand[k] ?? '')) e.push(`brand.${k} 는 #RRGGBB`);
      else if (contrastOnWhite(brand[k]) < 4.5) e.push(`brand.${k} ${brand[k]} 흰 바탕 대비 ${contrastOnWhite(brand[k]).toFixed(2)}:1 < 4.5:1`);
    }
    (brand.channels ?? []).forEach((c, i) => {
      const w = `brand.channels[${i}]`;
      if (!filled(c?.name) || len(c.name) > 12) e.push(`${w}.name 은 1~12자`);
      if (c?.assumed != null && (!filled(c.assumed) || len(c.assumed) > 40)) e.push(`${w}.assumed 는 1~40자 — 확인되지 않은 대응(예: 카페24 로고로 가정)`);
      if (!insideProject(c?.logo) || !/\.(svg|png)$/i.test(c.logo)) e.push(`${w}.logo 는 과제 폴더 안의 svg·png 상대 경로`);
      else if (!ctx.readFile?.(c.logo)) e.push(`${w} 로고 파일 없음: ${c.logo}`);
    });
    if (brand.logo != null) {
      if (!insideProject(brand.logo) || !/\.(svg|png)$/i.test(brand.logo)) e.push('brand.logo 는 과제 폴더 안의 svg·png 상대 경로');
      else if (!ctx.readFile?.(brand.logo)) e.push(`brand.logo 파일 없음: ${brand.logo}`);
    }
  }

  if (!e.length) {
    const d = buildDeck(p, ctx);
    if (p.frame !== 'customer' && p.featured?.length && !d.needFeatured) e.push(`featured 가 필요 없음 — 확정 결정이 모두 본문 ${BODY_SLIDE_MAX}장 안에 들어간다 (결정을 화면에서 빼지 않는다)`);
    if (d.needFeatured && !p.featured?.length) e.push(`본문 ${d.body.length}장 > ${BODY_SLIDE_MAX}장 — 사용자가 대표 결정을 골라 featured 에 적을 것 (나머지는 대본의 "발표 전 숙지" 칸에 자동으로 실린다)`);
    else if (d.body.length > BODY_SLIDE_MAX) e.push(`본문 ${d.body.length}장 > ${BODY_SLIDE_MAX}장 — featured 나 직접 쓴 장을 줄일 것`);
  }
  return e;
}

// 렌더러가 직접 만드는 "숨길 수 없는" 위험 항목: 임시 결정 전부 + 직접 적은 위험
function riskItems(p, ctx) {
  const prov = (ctx.decisions?.decisions ?? []).filter((d) => d.status === 'provisional');
  return [
    ...prov.map((d) => ({ id: d.id, tag: '임시', text: d.question, sub: `지금 가정: ${d.provisional?.assumeNow ?? ''} · 확정 조건: ${d.provisional?.unblockBy ?? ''}`, plan: p.mitigations?.[d.id] })),
    ...(p.risks ?? []).map((r, i) => ({ id: `R${i + 1}`, tag: '위험', text: r.text, plan: r.plan })),
  ];
}

// 장당 3개 이하, 긴 항목이면 더 적게. 글을 줄이거나 자르지 않는다.
function packRisks(items) {
  const cost = (x) => 24 + 36 * (Math.ceil(len(x.text) / 34) + (x.sub ? Math.ceil(len(x.sub) / 38) : 0) + (x.plan ? Math.ceil((len(x.plan) + 4) / 38) : 0));
  const out = [];
  let used = 0;
  for (const x of items) {
    const c = cost(x);
    const cur = out.at(-1);
    if (cur && cur.length < PER_SLIDE && used + c <= 460) { cur.push(x); used += c; } else { out.push([x]); used = c; }
  }
  return out;
}

// p + ctx → 실제 장 목록. { body, needFeatured, brief? } — 어느 틀이든 부록은 없다(0002·0003). 화면에 없는 결정은 brief 로 대본에 간다
export function buildDeck(p, ctx) {
  const notesFor = p.notesFor ?? {};
  // noteKey = 이 장 대본의 원천 위치(발표자 화면이 고친 대본을 저장할 곳, PT-19). 나뉜 장의 뒤쪽은 자기 대본이 없다
  const of = (k) => (p.slides ?? []).map((s, i) => ({ ...s, noteKey: `slides.${i}` })).filter((s) => s.kind === k);
  const visual = (s) => ({ ...s, view: 'visual' });
  const demo = (s) => (s.shots ? [{ ...s, view: 'shots' }] : split(s, 'steps', 'steps'));
  const split = (s, key, view) => chunk(s[key] ?? [], PER_SLIDE).map((part, i, all) => ({ ...s, view, [key]: part, from: i * PER_SLIDE, part: all.length > 1 ? `${i + 1}/${all.length}` : '', ...(i ? { notes: undefined, noteKey: null } : {}) }));

  const decs = ctx.decisions?.decisions ?? [];
  const confirmed = decs.filter((d) => d.status === 'done');
  const provCount = decs.filter((d) => d.status === 'provisional').length;
  const decSlides = (d) => splitVerbatim(d.why).map((quote, i, all) => ({ kind: 'decision', view: 'decision', id: d.id, title: d.question, choice: d.choice, quote, part: all.length > 1 ? `${i + 1}/${all.length}` : '', evidenceIds: d.evidenceIds ?? [], notes: i ? undefined : notesFor[d.id], noteKey: i ? null : `notesFor.${d.id}` }));
  const none = [{ kind: 'decision', view: 'no-decision', title: '아직 확정한 결정이 없다', provisional: provCount }];

  const items = riskItems(p, ctx);
  const riskSlides = () => [
    { kind: 'risk', view: 'risk-summary', title: items.length ? `정하지 못했거나 남은 위험이 ${items.length}건이다` : '임시 결정과 남은 위험은 없다', provisional: provCount, other: (p.risks ?? []).length, notes: notesFor.risk, noteKey: 'notesFor.risk' },
    ...packRisks(items).map((part, i, all) => ({ kind: 'risk', view: 'risk-items', title: '아래 항목이 남아 있다', items: part, part: all.length > 1 ? `${i + 1}/${all.length}` : '' })),
  ];
  if (p.frame === 'customer') {
    const top = { project: p.project };
    const cover = { kind: 'cover', view: 'cover', title: p.title, subtitle: p.subtitle, date: p.date, notes: notesFor.cover, noteKey: 'notesFor.cover', ...top };
    const closing = of('closing').flatMap((s) => (s.asks?.length ? split(s, 'asks', 'ask') : [{ ...s, view: 'ask', asks: [] }]).map((x) => ({ ...x, ...top })));
    const body = [cover, ...of('company').map(visual), ...of('problem').map(visual), ...of('solution').map(visual), ...of('demo').flatMap(demo), ...closing];
    // 부록은 없다. 결정·위험은 화면 대신 대본 끝의 "발표 전 숙지" 칸으로(renderScript)
    return { body, needFeatured: false, brief: { decisions: confirmed, risks: items } };
  }
  const head = [...of('problem').map(visual), ...of('evidence').map(visual)];
  const tail = [
    ...of('demo').flatMap(demo),
    ...of('verify').map(visual),
    ...riskSlides(),
    ...of('ask').flatMap((s) => split(s, 'asks', 'ask')),
  ];
  const all = confirmed.flatMap(decSlides);
  const needFeatured = head.length + tail.length + Math.max(1, all.length) > BODY_SLIDE_MAX && confirmed.length > 1;
  const feat = needFeatured && p.featured?.length ? new Set(p.featured) : null;
  const shown = feat ? confirmed.filter((d) => feat.has(d.id)) : confirmed;
  const hidden = feat ? confirmed.filter((d) => !feat.has(d.id)) : [];
  const ds = confirmed.length ? shown.flatMap(decSlides) : none;
  if (hidden.length && ds.length) ds[ds.length - 1] = { ...ds[ds.length - 1], more: hidden.length };
  // 대표 결정 밖의 결정은 부록 대신 대본 끝 "발표 전 숙지" 칸으로(0003). 위험은 이 틀에서 화면(위험 장)에 있다
  return { body: [...head, ...ds, ...tail], needFeatured, ...(hidden.length ? { brief: { decisions: hidden } } : {}) };
}

// ── 그리기: 1280×720 고정 무대. 화면 크기에는 통째로 맞춰 늘리고 줄인다 ──────────
const css = (b) => `
:root{--ink:#1F1C1C;--sub:#575252;--line:#E2DFDF;--soft:#F6F5F5;--mute:#B9B3B3;--accent:${b.accent}}
*{box-sizing:border-box}html,body{margin:0;height:100%;background:#EBE8E8}
body{color:var(--ink);font:400 26px/1.4 "Pretendard","Apple SD Gothic Neo","Noto Sans KR","Malgun Gothic",system-ui,sans-serif;word-break:keep-all;overflow-wrap:anywhere;overflow:hidden}
.deck{position:absolute;left:50%;top:50%;width:1280px;height:720px;transform-origin:0 0}
.slide{display:none;position:relative;width:1280px;height:720px;background:#fff;padding:36px 72px 28px;overflow:hidden;flex-direction:column}
.slide.on{display:flex}
.top,.foot{display:flex;justify-content:space-between;align-items:center;gap:24px;flex:none}
.small{font-size:16px;line-height:1.35;color:var(--sub)}
.top{height:32px}.sec{color:var(--sub)}.brand{font-weight:700;color:var(--sub);font-size:20px}.brand img{height:30px;display:block}
.slide h1{font-size:40px;line-height:1.25;font-weight:700;letter-spacing:-.01em;margin:14px 0 0;flex:none;text-wrap:balance}
.slide h1.long{font-size:32px}.slide h1.cover{font-size:60px;margin-top:180px;letter-spacing:-.02em}
.proj{font-weight:700;color:var(--accent)}.subtitle{font-size:32px;color:var(--sub);margin:0}.date{font-size:24px;color:var(--sub);margin:0}
.main{flex:1;min-height:0;display:flex;flex-direction:column;justify-content:center;gap:28px;padding:16px 0}
.body{font-size:28px;color:var(--sub);margin:0}
.foot{min-height:24px;justify-content:flex-end}
.nums{display:grid;grid-auto-flow:column;grid-auto-columns:1fr;gap:40px;align-items:end}
.num b{display:block;font-size:120px;line-height:1.05;font-weight:700;letter-spacing:-.03em;white-space:nowrap}
.nums.n3 .num b{font-size:96px}.num b.m{font-size:72px!important}.num b.l{font-size:56px!important}
.num b i{font-style:normal;font-size:.4em;letter-spacing:0;margin-left:.12em}
.num span{display:block;margin-top:14px;font-size:28px;color:var(--sub)}
.num.bad b{color:var(--accent)}
.pain{display:flex;flex-direction:column;align-items:center;gap:40px}.pain .big{text-align:center}
.pain .big b{display:block;font-size:160px;line-height:1;font-weight:700;letter-spacing:-.03em;color:var(--accent);white-space:nowrap}.pain .big b i{font-style:normal;font-size:.35em;margin-left:.1em}
.pain .big span{display:block;margin-top:12px;font-size:28px;color:var(--sub)}
.strip{display:flex;gap:24px;width:100%}.grp{display:flex;flex-direction:column;gap:12px;min-width:0}
.cells{display:flex;gap:8px}.cell{flex:1;height:56px;border-radius:8px;background:var(--line)}.cell.hot{background:var(--accent)}
.gl{text-align:center;font-size:26px;color:var(--sub)}.grp.hot .gl{font-size:30px;font-weight:700;color:var(--ink)}
.chg{display:grid;justify-items:center;gap:16px;text-align:center}.cn{font-size:30px;font-weight:700;color:var(--sub)}
.cb{font-size:36px;color:var(--sub)}.cb s{text-decoration-thickness:3px}.cd{font-size:40px;color:var(--sub);line-height:1}.ca{font-size:48px;font-weight:700;letter-spacing:-.01em}
.chgall{display:grid;align-items:center;gap:12px}.chgall .ar{text-align:center;font-size:32px;color:var(--sub)}
.cs{border:2px solid var(--ink);border-radius:12px;padding:20px 12px;text-align:center;display:grid;gap:10px}.cs b{font-size:28px}.cs s{font-size:24px;color:var(--sub)}
.logos{display:flex;flex-wrap:wrap;justify-content:center;gap:24px}.tile{width:160px;height:160px;background:#fff;border:1px solid var(--line);border-radius:24px;display:grid;place-items:center;padding:28px}.tile img{max-width:100%;max-height:100%;display:block}
.shot{position:relative;align-self:center;flex:none}.shot-img,.dimmer,.leads{position:absolute;inset:0;width:100%;height:100%}.shot-img{border:1px solid var(--line);background-repeat:no-repeat}
.dim{fill:rgba(31,28,28,.55)}.lens{position:absolute;border:3px solid #fff;border-radius:12px;box-shadow:0 8px 24px rgba(0,0,0,.35);background-repeat:no-repeat;background-color:#fff}
.bars{display:grid;grid-template-columns:max-content 1fr;column-gap:24px;row-gap:22px;align-items:center}
.bars .k{font-size:26px;text-align:right}.bars .r{display:flex;align-items:center;gap:14px;border-left:1px solid var(--mute);min-height:40px}
.bars .b{height:24px;background:var(--mute);border-radius:0 4px 4px 0;flex:none}.bars .hi .b{background:var(--accent)}
.bars .v{font-size:26px;white-space:nowrap}.bars .hi .v,.bars .k.hi{font-weight:700}
svg{display:block;width:1136px;height:400px}svg text{font:400 24px "Pretendard","Apple SD Gothic Neo","Noto Sans KR","Malgun Gothic",sans-serif;fill:var(--ink)}svg text.ax{fill:var(--sub)}
.flow{display:grid;align-items:center;row-gap:20px}
.node{border:2px solid var(--ink);border-radius:12px;min-height:128px;display:grid;place-items:center;text-align:center;font-size:28px;font-weight:700;padding:8px;line-height:1.25}
.node.off{border:2px dashed var(--mute);color:var(--sub);font-weight:400}
.arr{text-align:center;font-size:32px;color:var(--sub)}.arr.x{color:var(--accent);font-weight:700;font-size:44px;line-height:1}
.why{text-align:center;justify-self:center;background:var(--soft);color:var(--accent);font-weight:700;font-size:28px;border-radius:10px;padding:8px 20px}
.choice{font-size:60px;font-weight:700;line-height:1.2;letter-spacing:-.02em}.choice.mid{font-size:44px}.choice.long{font-size:32px}
blockquote{margin:0;font-size:28px;line-height:1.5;white-space:pre-wrap;background:var(--soft);border-radius:12px;padding:20px 28px}
.more{font-size:26px;font-weight:700}
.steps,.rows{display:grid;gap:24px}
.step{display:grid;grid-template-columns:48px 1fr 48px 1fr;gap:20px;align-items:center;border-bottom:1px solid var(--line);padding-bottom:24px}
.step .no{font-size:40px;font-weight:700}.step .do{font-size:30px}.step .see{font-size:30px;font-weight:700}.step .ar{text-align:center;font-size:32px;color:var(--sub)}
.ask{display:grid;grid-template-columns:1fr auto;gap:32px;align-items:baseline;border-bottom:1px solid var(--line);padding-bottom:22px}
.ask b{font-size:38px}.ask span{font-size:28px;color:var(--sub);white-space:nowrap}
.risk{display:grid;grid-template-columns:150px 1fr;gap:20px;align-items:start}
.tag{display:inline-block;font-size:24px;font-weight:700;border:2px solid var(--ink);border-radius:8px;padding:0 10px;white-space:nowrap}.tag.bad{border-color:var(--accent);color:var(--accent)}
.risk p{margin:0;font-size:26px}.risk p.t{font-weight:700}.risk p.s{font-size:24px;color:var(--sub)}
.notes{display:none;position:absolute;inset:auto 0 0 0;background:var(--ink);color:#fff;font-size:20px;padding:20px 72px;max-height:60%;overflow:auto;white-space:pre-wrap}.notes h4{margin:12px 0 4px;font-size:16px;color:var(--mute)}.notes h4:first-child{margin-top:0}
body.show-notes .notes{display:block}
.embed .hud{display:none}.hud{position:fixed;left:0;right:0;bottom:8px;text-align:center;font-size:13px;color:var(--sub);pointer-events:none;animation:hud 5s forwards}@keyframes hud{0%,80%{opacity:1}100%{opacity:0}}
/* 줄바꿈(PT-14): keep-all 은 어절 중간을 막고, balance 는 자투리 줄을 줄인다. 뜻 덩어리는 문구의 {{ }} → .nw 로 */
.subtitle,.body,.num span,.pain .big span,.gl,.cn,.cb,.ca,.cs b,.cs s,.node,.why,.choice,.step .do,.step .see,.ask b,.risk p{text-wrap:balance}
blockquote{text-wrap-style:pretty}
.nw{white-space:nowrap}
@media print{@page{size:1280px 720px;margin:0}html,body{height:auto;background:#fff;overflow:visible;-webkit-print-color-adjust:exact;print-color-adjust:exact}.deck{position:static;transform:none!important;height:auto}.slide{display:flex!important;break-after:page}.slide:last-of-type{break-after:auto}.hud,.notes{display:none!important}}
`;

const opName = { count: '건수', sum: '합계', avg: '평균', min: '최솟값', max: '최댓값', distinct: '종류 수' };
const dataSrc = (spec, r) => `${spec.file} · ${spec.column ? `${spec.column} ` : ''}${opName[spec.op]} · ${r.used}행${r.empty ? ` · 빈 값 ${r.empty}개 제외` : ''}`;

function renderVisual(v, ctx, src) {
  if (v.type === 'number') {
    return `<div class="nums n${v.items.length}">${v.items.map((it) => {
      let val = it.text;
      if (it.data) {
        const r = compute(it.data, ctx.readFile);
        val = fmt(r.value, it.scale);
        src.push(dataSrc(it.data, r));
      } else src.push(it.source === '추정' ? `추정 — "${it.text}${it.unit ?? ''}"(${it.label}) 은 출처 문장에 없는 값. 말할 때 추정이라고 밝힌다` : it.source);
      return `<div class="num"><b${numClass(val, it.unit, v.items.length)}>${esc(val)}${it.unit ? `<i>${esc(it.unit)}</i>` : ''}</b><span>${text(it.label)}</span></div>`;
    }).join('')}</div>`;
  }
  if (v.type === 'change') return changeSummary(v);
  if (v.type === 'logos') {
    const set = logoSet(ctx.brand);
    for (const n of v.items) if (set.get(n)?.assumed) src.push(`${n} 로고 — ${set.get(n).assumed}`);
    return `<div class="logos">${v.items.map((n) => `<div class="tile"><img alt="${esc(n)}" title="${esc(n)}" src="${imgSrc(set.get(n).logo, ctx.readFile(set.get(n).logo))}"></div>`).join('')}</div>`;
  }
  if (v.type === 'pain') {
    const it = v.number;
    let val = it.text;
    if (it.data) {
      const r = compute(it.data, ctx.readFile);
      val = fmt(r.value, it.scale);
      src.push(dataSrc(it.data, r));
    } else src.push(it.source === '추정' ? `추정 — "${it.text}${it.unit ?? ''}" 은 출처 문장에 없는 값. 말할 때 추정이라고 밝힌다` : it.source);
    const groups = v.strip.map((g) => `<div class="grp${g.pain ? ' hot' : ''}" style="flex:${g.count}"><div class="cells">${Array.from({ length: g.count }, () => `<div class="cell${g.pain ? ' hot' : ''}"></div>`).join('')}</div><div class="gl">${text(g.label)}</div></div>`).join('');
    return `<div class="pain"><div class="big"><b>${esc(val)}${it.unit ? `<i>${esc(it.unit)}</i>` : ''}</b>${it.label ? `<span>${text(it.label)}</span>` : ''}</div><div class="strip">${groups}</div></div>`;
  }
  if (v.type === 'bar') {
    const r = compute(v.data, ctx.readFile);
    src.push(dataSrc(v.data, r));
    const max = Math.max(...r.rows.map((x) => x.value), 0) || 1;
    const hi = v.highlight ?? r.rows.find((x) => !x.rest)?.key;
    return `<div class="bars">${r.rows.map((x) => {
      const c = x.key === hi ? ' hi' : '';
      const val = `${fmt(x.value, v.scale)}${v.unit ?? ''}`;
      return `<div class="k${c}">${esc(x.key)}</div><div class="r${c}" title="${esc(`${x.key} ${val}`)}"><div class="b" style="width:${((x.value / max) * 72).toFixed(2)}%"></div><div class="v">${esc(val)}</div></div>`;
    }).join('')}</div>`;
  }
  if (v.type === 'line') {
    const r = compute({ ...v.data, order: 'key' }, ctx.readFile);
    src.push(dataSrc(v.data, r));
    const vs = r.rows.map((x) => x.value);
    const [lo, hiV] = [Math.min(0, ...vs), Math.max(0, ...vs)];
    const [L, R, T, B] = [90, 1046, 56, 344];
    const x = (i) => L + ((R - L) * i) / (vs.length - 1);
    const y = (n) => B - ((B - T) * (n - lo)) / (hiV - lo || 1);
    const f = (n) => `${fmt(n, v.scale)}${v.unit ?? ''}`;
    const pk = v.highlight != null ? r.rows.findIndex((o) => o.key === v.highlight) : vs.indexOf(Math.max(...vs));
    const ends = [0, vs.length - 1];
    const lab = (i) => `<text x="${x(i).toFixed(1)}" y="${(y(vs[i]) - 18).toFixed(1)}" text-anchor="middle"${i === pk ? ' style="font-weight:700"' : ''}>${esc(f(vs[i]))}</text>`;
    const far = ends.every((i) => i === pk || Math.abs(x(i) - x(pk)) > 170);
    const marks = far ? [...new Set([...ends, pk])] : [...new Set([pk, ...ends.filter((i) => Math.abs(x(i) - x(pk)) > 170)])];
    const pkX = !ends.includes(pk) && ends.every((i) => Math.abs(x(i) - x(pk)) > 210);
    return `<svg viewBox="0 0 1136 400" role="img" aria-label="${esc(r.rows.map((o) => `${o.key} ${f(o.value)}`).join(', '))}">
<line x1="${L}" x2="${R}" y1="${y(0)}" y2="${y(0)}" stroke="#B9B3B3"/>
<path d="${vs.map((n, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(n).toFixed(1)}`).join('')}" fill="none" stroke="var(--accent)" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"/>
${vs.map((n, i) => `<circle cx="${x(i).toFixed(1)}" cy="${y(n).toFixed(1)}" r="${marks.includes(i) ? 7 : 12}" fill="${marks.includes(i) ? 'var(--accent)' : 'transparent'}" stroke="${marks.includes(i) ? '#fff' : 'none'}" stroke-width="2"><title>${esc(`${r.rows[i].key} ${f(n)}`)}</title></circle>`).join('')}
${marks.map(lab).join('')}
${[...ends, ...(pkX ? [pk] : [])].map((i) => `<text class="ax" x="${x(i).toFixed(1)}" y="386" text-anchor="middle">${esc(r.rows[i].key)}</text>`).join('')}</svg>`;
  }
  const n = v.nodes.length;
  const b = v.block;
  const cols = v.nodes.map((_, i) => (i ? '56px 1fr' : '1fr')).join(' ');
  const col = b ? 2 * b.after + 2 : 0;
  const reach = b ? Math.min(col - 1, 2 * n - 1 - col, 2) : 0;
  return `<div class="flow" style="grid-template-columns:${cols}">${v.nodes.map((x, i) => `${i ? (b && i === b.after + 1 ? '<div class="arr x">✕</div>' : '<div class="arr">→</div>') : ''}<div class="node${b && i > b.after ? ' off' : ''}">${text(x.label)}</div>`).join('')}${b ? `<div class="why" style="grid-row:2;grid-column:${col - reach} / ${col + reach + 1}">차단: ${text(b.reason)}</div>` : ''}</div>`;
}

// 전후 비교: 단계 하나(클릭마다)와 전체 흐름(마지막). 전체 흐름의 회색 취소선은 정리 화면의 예외(기준 §2)
const changeStep = (x) => `<div class="chg"><div class="cn">${text(x.name)}</div><div class="cb"><s>${text(x.before)}</s></div><div class="cd">↓</div><div class="ca">${text(x.after)}</div></div>`;
const changeSummary = (v) => `<div class="chgall" style="grid-template-columns:${v.steps.map((_, i) => (i ? '40px 1fr' : '1fr')).join(' ')}">${v.steps.map((x, i) => `${i ? '<div class="ar">→</div>' : ''}<div class="cs"><b>${text(x.name)}</b><s>${text(x.before)}</s></div>`).join('')}</div>`;

// 칸 너비에 맞춰 글자 크기를 고른다(한글은 숫자보다 넓다).
const numClass = (val, unit, n) => {
  const w = [...String(val)].reduce((a, c) => a + (/[0-9.,−\s-]/.test(c) ? 0.6 : 1), 0) + len(unit) * 0.45;
  const room = 1136 / n - 40;
  return w * (n === 3 ? 96 : 120) <= room ? '' : w * 72 <= room ? ' class="m"' : ' class="l"';
};
const bigNums = (xs) => `<div class="nums n${xs.length}">${xs.map(([val, label, bad]) => `<div class="num${bad ? ' bad' : ''}"><b${numClass(val, '', xs.length)}>${esc(val)}</b><span>${esc(label)}</span></div>`).join('')}</div>`;

// 장 하나의 화면(main)과 근거 목록. 근거는 화면에 쓰지 않고 대본(notes·script.md)으로 보낸다(기준 §3).
function slideParts(s, ctx) {
  const src = [];
  let main = '';
  if (s.view === 'visual') main = renderVisual(s.visual, ctx, src);
  if (s.view === 'decision') {
    const n = len(s.choice);
    main = `<div class="choice${n > 34 ? ' long' : n > 18 ? ' mid' : ''}">${esc(s.choice)}</div><blockquote>${esc(s.quote)}</blockquote>${s.more ? `<div class="more">확정 결정 외 ${s.more}건</div>` : ''}`;
    src.push(s.id, ...s.evidenceIds);
  }
  if (s.view === 'shots') src.push(...s.shots.map((sh) => `시연 화면 ${sh.image}`));
  if (s.view === 'cover') main = `${s.subtitle ? `<p class="subtitle">${inline(s.subtitle)}</p>` : ''}${s.date ? `<p class="date">${esc(s.date)}</p>` : ''}`;
  if (s.view === 'no-decision') main = bigNums([[0, '확정 결정'], [s.provisional, '임시 결정']]);
  if (s.view === 'steps') {
    main = `<div class="steps">${s.steps.map((st, j) => `<div class="step"><div class="no">${s.from + j + 1}</div><div class="do">${inline(st.do)}</div><div class="ar">→</div><div class="see">${inline(st.see)}</div></div>`).join('')}</div>`;
    src.push(...new Set(s.steps.map((st) => st.route).filter(Boolean)), ...(s.url ? [s.url] : []));
  }
  if (s.view === 'risk-summary') {
    main = bigNums([[s.provisional, '임시 결정', s.provisional > 0], [s.other, '남은 위험', s.other > 0]]);
    src.push('결정 기록·risks 에서 자동 — 발표자가 뺄 수 없다');
  }
  if (s.view === 'risk-items') {
    main = `<div class="rows">${s.items.map((x) => `<div class="risk"><div><span class="tag${x.tag === '임시' ? ' bad' : ''}">${x.tag} ${esc(x.id)}</span></div><div><p class="t">${text(x.text)}</p>${x.sub ? `<p class="s">${esc(x.sub)}</p>` : ''}${x.plan ? `<p class="s">대안: ${inline(x.plan)}</p>` : ''}</div></div>`).join('')}</div>`;
    src.push('자동 — 발표자가 뺄 수 없다');
  }
  if (s.view === 'ask') main = `<div class="rows">${s.asks.map((a) => `<div class="ask"><b>${inline(a.what)}</b><span>${esc(a.who)} · ${esc(a.deadline)}까지</span></div>`).join('')}</div>`;
  if (s.body) {
    main += `<p class="body">${inline(s.body.text)}</p>`;
    src.push(s.body.source);
  }
  const book = ctx.book ?? new Map();
  const basis = [...new Set(src.filter(Boolean))].map((k) => {
    const r = book.get(k);
    if (!r) return k;
    return r.text != null ? `${k} — ${r.text}` : `${k} 결정 기록 — ${r.question ?? ''}${r.choice ? ` → ${r.choice}` : ''}`;
  });
  return { main, basis };
}

// 대본 칸: 말할 것 · 질문 대비 · 근거. 근거는 렌더러가 채운다.
export function scriptParts(s, ctx) {
  const n = s.notes;
  const say = typeof n === 'string' ? n : n?.say ?? '';
  const qa = typeof n === 'string' ? [] : n?.qa ?? [];
  const extra = typeof n === 'string' ? [] : n?.basis ?? [];
  return { say, qa, basis: [...slideParts(s, ctx).basis, ...extra] };
}

function notesHtml(sp) {
  const blocks = [['말할 것', sp.say ? [sp.say] : []], ['질문 대비', sp.qa], ['근거', sp.basis]].filter(([, xs]) => xs.length);
  return blocks.length ? `<aside class="notes">${blocks.map(([h, xs]) => `<h4>${h}</h4>${xs.map((x) => `<div>${xs.length > 1 || h !== '말할 것' ? '· ' : ''}${inline(x)}</div>`).join('')}`).join('')}</aside>` : '';
}

function renderSlide(s, i, label, ctx, brandHtml, mainOverride) {
  const [, style = '', main] = (mainOverride ?? slideParts(s, ctx).main).match(/^(<style>[\s\S]*?<\/style>)?([\s\S]*)$/);
  const sec = s.section ?? '';
  // 표지와 마무리 상단은 같게: 강조색 프로젝트 이름(기준 §6 의 예외)
  const lead = s.project ? `<span class="proj">${esc(s.project)}</span>` : `<span class="sec">${esc(sec)}</span>`;
  const h = s.kind === 'cover' ? ' class="cover"' : len(s.title) > 28 ? ' class="long"' : '';
  return `<section class="slide${i === 0 ? ' on' : ''}" data-i="${i}" data-kind="${s.kind}">
${style}<div class="top small">${lead}${brandHtml}</div>
<h1${h}>${inline(s.title)}</h1>
<div class="main">${main}</div>
<div class="foot small"><span>${label}</span></div>
${notesHtml(scriptParts(s, ctx))}
</section>`;
}

// 강조색은 고객 색 하나(기준 §6): accent 를 따로 적지 않으면 확인된 고객 색. 고객 색이 없으면 무채색.
const INK = '#1F1C1C';
export const brandOf = (p, ctx) => {
  const br = ctx.brand ?? {};
  return { name: br.name ?? p.company ?? '', logo: br.logo, accent: br.accent ?? br.color ?? INK };
};
export const withBook = (p, ctx) => (ctx.book ? ctx : { ...ctx, book: sourceBook(p, ctx) });

// 화면에 보이는 글(대본 제외). 맥락 없는 독자 점검용(pitch.mjs reader)
const unesc = (x) => x.replaceAll('&lt;', '<').replaceAll('&gt;', '>').replaceAll('&quot;', '"').replaceAll('&amp;', '&');
// 클릭 단계가 있는 장(change·shots)은 같은 쪽 번호의 화면 여러 장으로 그린다. undefined = 기본 화면
export const framesOf = (s, ctx) => (s.view === 'visual' && s.visual.type === 'change' ? [...s.visual.steps.map(changeStep), undefined] : s.view === 'shots' ? s.shots.map((sh) => shotHtml(sh, ctx)) : [undefined]);
export function screenText(s, ctx) {
  ctx = withBook({}, ctx);
  const html = framesOf(s, ctx).map((m) => m ?? slideParts(s, ctx).main).join('<br>')
    .replace(/<span class="nw">([^<]*)<\/span>/g, '$1')
    .replace(/<style>[\s\S]*?<\/style>|<title>[\s\S]*?<\/title>/g, '')
    .replace(/<img alt="([^"]*)"[^>]*>/g, ' · [로고 $1] · ').replace(/<s>([^<]*)<\/s>/g, ' · ~~$1~~ · ').replace(/<div class="shot"/g, ' · [시연 화면 캡처] · <div');
  return unesc(html.replace(/<\/?(i|code)>/g, '').replace(/<[^>]+>/g, ' · ')).split(' · ').map((x) => x.trim()).filter(Boolean).join(' · ');
}
export function deckScreen(p, ctx) {
  ctx = withBook(p, ctx);
  const d = buildDeck(p, ctx);
  return d.body.map((s, i) => ({ n: i + 1, title: plain(s.title), text: screenText(s, ctx) }));
}

// 화면에 없는 결정(과 고객사용 틀이면 위험)을 발표자가 숙지하고 말로 전하도록 대본 끝에 모은다. 뺄 수 없다
function briefLines({ decisions, risks }, notesFor) {
  const nl = (n) => (n ? [...(n.say ? [`- 말할 것: ${n.say}`] : []), ...(n.qa ?? []).map((x) => `- 질문 대비: ${x}`), ...(n.basis ?? []).map((x) => `- 근거: ${x}`)] : []);
  const out = ['## 발표 전 숙지 — 화면에 없는 결정과 위험 (말로 전한다)', ''];
  if (!decisions.length) out.push('확정한 결정: 없음', '');
  for (const x of decisions) {
    out.push(`### ${x.id} ${x.question} → ${x.choice ?? ''}`, '', ...String(x.why ?? '').split('\n').map((l) => `> ${l}`), '');
    const extra = [...nl(notesFor[x.id]), ...((x.evidenceIds ?? []).length ? [`- 근거: ${x.evidenceIds.join(', ')}`] : [])];
    if (extra.length) out.push(...extra, '');
  }
  if (!risks) return out; // 내부 검토용 틀: 위험은 화면(위험 장)에 있다
  out.push('### 임시 결정과 남은 위험', '');
  if (!risks.length) out.push('없음', '');
  else out.push(...risks.map((r) => `- ${r.tag} ${r.id} — ${r.text}${r.sub ? ` · ${r.sub}` : ''}${r.plan ? ` · 대안: ${r.plan}` : ''}`), '');
  const rn = nl(notesFor.risk);
  if (rn.length) out.push(...rn, '');
  return out;
}

// 대본(script.md): 장마다 말할 것 · 질문 대비 · 근거
export function renderScript(p, ctx) {
  ctx = withBook(p, ctx);
  const d = buildDeck(p, ctx);
  const all = d.body.map((s, i) => [`${i + 1}`, s]);
  const out = [`# 대본 — ${plain(p.title)}`, '', `청중: ${p.audience ?? ''}`, ''];
  for (const [n, s] of all) {
    const sp = scriptParts(s, ctx);
    out.push(`## ${n}. ${plain(s.title)}`, '', '### 말할 것', '', sp.say || '(없음)', '');
    if (sp.qa.length) out.push('### 질문 대비', '', ...sp.qa.map((x) => `- ${x}`), '');
    if (sp.basis.length) out.push('### 근거', '', ...sp.basis.map((x) => `- ${x}`), '');
  }
  if (d.brief) out.push(...briefLines(d.brief, p.notesFor ?? {}));
  return out.join('\n');
}

export function renderSlides(p, ctx) {
  ctx = withBook(p, ctx);
  const b = brandOf(p, ctx);
  const logo = b.logo ? ctx.readFile?.(b.logo) : null;
  const brandHtml = `<span class="brand">${logo ? `<img alt="${esc(b.name)}" title="${esc(b.name)}" src="data:image/${/\.svg$/i.test(b.logo) ? 'svg+xml' : 'png'};base64,${logo.toString('base64')}">` : esc(b.name)}</span>`;
  const d = buildDeck(p, ctx);
  // 클릭 단계가 있는 장(change)은 같은 쪽 번호의 화면 여러 장으로 그린다: 단계마다 하나 + 마지막에 전체 흐름
  const list = d.body.map((s, i) => [s, `${i + 1} / ${d.body.length}`]).flatMap(([s, label]) => framesOf(s, ctx).map((m) => [s, label, m]));
  const html = list.map(([s, label, m], i) => renderSlide(s, i, label, ctx, brandHtml, m)).join('\n');
  return `<!doctype html>
<html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(plain(p.title))}</title><style>${css(b)}</style></head>
<body><main class="deck">
${html}
</main>
<div class="hud">←/→ 이동 · N 발표자 메모 · P 인쇄</div>
<script>
(() => {
  // 창 동기화(PT-16): 같은 과제의 덱 창끼리 BroadcastChannel(없으면 localStorage)로 같은 화면. ?embed 면 발표자 화면(부모)과 postMessage
  const CH = ${JSON.stringify(deckChannel(p).channel)};
  const embed = new URLSearchParams(location.search).has('embed');
  if (embed) document.documentElement.classList.add('embed');
  const framed = embed && window.parent !== window;
  let bc = null;
  try { bc = new BroadcastChannel(CH); } catch {}
  let quiet = true;
  const deck = document.querySelector('.deck');
  const s = [...document.querySelectorAll('.slide')];
  const fit = () => { const k = Math.min(innerWidth / 1280, innerHeight / 720); deck.style.transform = 'scale(' + k + ') translate(-50%,-50%)'; };
  addEventListener('resize', fit); fit();
  let i = Math.max(0, Math.min(s.length - 1, (parseInt(location.hash.slice(1), 10) || 1) - 1));
  const state = () => ({ type: 'deck-state', cur: i, total: s.length });
  const emit = () => {
    const m = state();
    if (framed) window.parent.postMessage(m, '*');
    if (quiet) return;
    bc?.postMessage(m);
    try { localStorage.setItem(CH, JSON.stringify({ ...m, t: Date.now() })); } catch {}
  };
  const show = (n) => {
    i = Math.max(0, Math.min(s.length - 1, n));
    s.forEach((el, k) => el.classList.toggle('on', k === i));
    if (!embed) try { history.replaceState(null, '', '#' + (i + 1)); } catch {}
    emit();
  };
  const follow = (m) => { if (!m || m.type !== 'deck-state' || m.cur === i) return; quiet = true; show(m.cur); quiet = false; };
  if (bc) bc.onmessage = (e) => (e.data?.type === 'deck-hello' ? bc.postMessage(state()) : follow(e.data));
  addEventListener('storage', (e) => { if (e.key === CH && e.newValue) try { follow(JSON.parse(e.newValue)); } catch {} });
  const nav = (k) => {
    if (['ArrowRight', 'PageDown', ' '].includes(k)) show(i + 1);
    else if (['ArrowLeft', 'PageUp'].includes(k)) show(i - 1);
    else if (k === 'Home') show(0);
    else if (k === 'End') show(s.length - 1);
    else return false;
    return true;
  };
  addEventListener('message', (e) => {
    const d = e.data;
    if (!framed || !d || e.source !== window.parent) return;
    if (d.type === 'deck-key') nav(d.key);
    else if (d.type === 'deck-go') show(d.cur);
    else if (d.type === 'deck-ask') emit();
  });
  addEventListener('keydown', (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    if (nav(e.key)) { e.preventDefault(); return; }
    // 한글 입력 상태에서도 자판 위치(e.code)로 읽는다
    const k = /^Key[A-Z]$/.test(e.code ?? '') ? e.code.slice(3).toLowerCase() : e.key;
    if (framed) { window.parent.postMessage({ type: 'deck-passkey', key: k }, '*'); return; }
    if (k === 'n' || k === 'N') document.body.classList.toggle('show-notes');
    if (k === 'p' || k === 'P') print();
  });
  let x0 = null;
  addEventListener('touchstart', (e) => { x0 = e.touches[0].clientX; }, { passive: true });
  addEventListener('touchend', (e) => { if (x0 == null) return; const dx = e.changedTouches[0].clientX - x0; if (Math.abs(dx) > 40) show(i + (dx < 0 ? 1 : -1)); x0 = null; });
  addEventListener('hashchange', () => { const n = (parseInt(location.hash.slice(1), 10) || 1) - 1; if (n !== i) show(n); });
  show(i);
  quiet = false;
  bc?.postMessage({ type: 'deck-hello' });
})();
</script></body></html>
`;
}


// ── 빈 틀 ─────────────────────────────────────────────────────────────
// 모든 칸이 "(채울 것)" 이라 그대로는 렌더되지 않는다. 쓰지 않을 장(근거·데모·검증)은 지운다.
export function skeleton(frame = 'customer') {
  const T = TODO;
  const notes = { say: `${T} 말할 것 — 화면에서 뺀 설명·예시는 여기로`, qa: [`${T} 예상 질문 → 답할 근거`] };
  const big = (unit) => ({ type: 'number', items: [{ label: `${T} 이름`, text: '0', unit, source: '00001' }] });
  const head = {
    schema: SCHEMA,
    frame,
    title: `${T} 발표 제목`,
    ...(frame === 'customer' ? { project: `${T} 프로젝트 이름`, subtitle: `${T} 짧은 부제` } : {}),
    company: `${T} 고객 이름`,
    audience: `${T} 청중 (예: 운영팀장)`,
    date: `${T} YYYY-MM-DD`,
    sources: { '00001': `${T} 그 자료가 말하는 사실 한 줄 (숫자를 쓰면 여기 있는 숫자만 쓸 수 있다)` },
  };
  const slides = frame === 'customer'
    ? [
        { kind: 'company', section: `${T} 01 회사와 문제`, title: `${T} 결론 한 문장`, visual: big('개'), notes },
        { kind: 'problem', section: `${T} 01 회사와 문제`, title: `${T} 결론 한 문장`, visual: big('건'), notes },
        { kind: 'solution', section: `${T} 02 해결`, title: `${T} 결론 한 문장`, visual: { type: 'flow', nodes: [{ label: `${T}` }, { label: `${T}` }] }, notes },
        { kind: 'demo', section: `${T} 03 시연`, title: `${T} 결론 한 문장`, steps: [{ do: `${T} 하는 일`, see: `${T} 보이는 것` }, { do: `${T} 하는 일`, see: `${T} 보이는 것` }], notes },
        { kind: 'closing', title: `${T} 결론 한 문장`, asks: [{ what: `${T} 무엇`, who: `${T} 누구`, deadline: `${T} 기한` }], notes },
      ]
    : [
        { kind: 'problem', title: `${T} 결론 한 문장`, visual: big('건'), notes },
        { kind: 'evidence', title: `${T} 결론 한 문장`, visual: { type: 'flow', nodes: [{ label: `${T}` }, { label: `${T}` }, { label: `${T}` }] } },
        { kind: 'demo', title: `${T} 결론 한 문장`, steps: [{ do: `${T} 하는 일`, see: `${T} 보이는 것` }, { do: `${T} 하는 일`, see: `${T} 보이는 것` }] },
        { kind: 'verify', title: `${T} 결론 한 문장`, visual: big('개') },
        { kind: 'ask', title: `${T} 결론 한 문장`, asks: [{ what: `${T} 무엇`, who: `${T} 누구`, deadline: `${T} 기한` }] },
      ];
  return { ...head, slides, risks: [], mitigations: {}, notesFor: {} };
}

export function loadCtx(dir) {
  const root = fs.realpathSync(dir);
  const r = (rel) => {
    const p = path.join(dir, rel);
    return fs.existsSync(p) ? JSON.parse(fs.readFileSync(p, 'utf8')) : null;
  };
  // 과제 폴더 안의 일반 파일만 (심볼릭 링크로 밖을 읽는 것도 막는다)
  const readFile = (rel) => {
    if (!insideProject(rel)) return null;
    const f = path.join(root, rel);
    if (!fs.existsSync(f)) return null;
    const real = fs.realpathSync(f);
    if (!real.startsWith(root + path.sep) || !fs.statSync(real).isFile()) return null;
    return fs.readFileSync(real);
  };
  return { decisions: loadDecisions(dir), brand: r('.fde/brand.json'), readFile };
}

// 내용 + 지금 원천으로 다시 그린 HTML 과 일치 + 그 HTML 의 넘침 검사 통과. 빈 배열 = 통과.
export function checkPitch(dir) {
  const p = path.join(dir, '.fde', 'pitch.json');
  if (!fs.existsSync(p)) return [`${p} 없음`];
  const doc = JSON.parse(fs.readFileSync(p, 'utf8'));
  const ctx = loadCtx(dir);
  const errs = validatePitch(doc, ctx);
  if (errs.length) return errs;
  const hp = path.join(dir, 'pitch', 'index.html');
  if (!fs.existsSync(hp)) return ['pitch/index.html 없음 — pitch.mjs 로 렌더'];
  const html = fs.readFileSync(hp, 'utf8');
  if (html !== renderSlides(doc, ctx)) return ['pitch/index.html 을 그린 뒤 원천이 바뀜(또는 손으로 고침) — pitch.mjs 로 다시 렌더'];
  const fp = path.join(dir, '.fde', 'pitch-fit.json');
  if (!fs.existsSync(fp)) return ['넘침 검사 기록 없음 — pitch-fit.mjs 실행'];
  const fit = JSON.parse(fs.readFileSync(fp, 'utf8'));
  if (fit.sha !== fitSha(html)) return ['넘침 검사 기록이 지금 HTML 의 것이 아님 — pitch-fit.mjs 로 다시 검사'];
  if (!Array.isArray(fit.errors)) return ['넘침 검사 기록에 errors 없음 — pitch-fit.mjs 로 다시 검사'];
  if (fit.errors.length) return fit.errors;
  const sp = path.join(dir, 'pitch', 'script.md');
  if (!fs.existsSync(sp)) return ['pitch/script.md 없음 — pitch.mjs 로 다시 렌더'];
  if (fs.readFileSync(sp, 'utf8') !== renderScript(doc, ctx)) return ['pitch/script.md 를 그린 뒤 원천이 바뀜(또는 손으로 고침) — pitch.json 의 notes 를 고치고 pitch.mjs 로 다시 렌더'];
  const pr = path.join(dir, 'pitch', 'presenter.html');
  if (!fs.existsSync(pr)) return ['pitch/presenter.html 없음 — pitch.mjs 로 다시 렌더'];
  if (fs.readFileSync(pr, 'utf8') !== renderPresenter(doc, ctx)) return ['pitch/presenter.html 을 그린 뒤 원천이 바뀜(또는 손으로 고침) — pitch.mjs 로 다시 렌더'];
  return [];
}

// PT-12 맥락 없는 독자 꾸러미: 청중과 장마다 제목·화면 글만. 발표자가 말로 할 대본은 넣지 않는다.
export function pitchPacket(dir) {
  const pp = path.join(dir, '.fde', 'pitch.json');
  if (!fs.existsSync(pp)) throw new Error(`${pp} 없음`);
  const p = JSON.parse(fs.readFileSync(pp, 'utf8'));
  const lines = deckScreen(p, loadCtx(dir)).flatMap((s) => [`${s.n}. ${s.title}`, ...(s.text ? [`   화면: ${s.text}`] : [])]);
  return `# 독자 꾸러미 — 발표 슬라이드의 제목과 화면 글을 순서대로 받는다(발표자가 말로 할 대본은 받지 않는다)

## 당신(청중)
- 누구: ${p.audience ?? '(미상)'}

## 슬라이드
${lines.join('\n')}
`;
}

// pitch.json → pitch/index.html · script.md · presenter.html (PT-15). 검증 실패면 아무것도 쓰지 않고 오류 목록을 돌려준다
export function renderAll(dir) {
  const pp = path.join(dir, '.fde', 'pitch.json');
  if (!fs.existsSync(pp)) return [`${pp} 없음 — node pitch.mjs init ${dir} 로 빈 틀부터`];
  const p = JSON.parse(fs.readFileSync(pp, 'utf8'));
  const ctx = loadCtx(dir);
  const errors = validatePitch(p, ctx);
  if (errors.length) return errors;
  const out = path.join(dir, 'pitch');
  fs.mkdirSync(out, { recursive: true });
  fs.writeFileSync(path.join(out, 'index.html'), renderSlides(p, ctx));
  fs.writeFileSync(path.join(out, 'script.md'), renderScript(p, ctx));
  fs.writeFileSync(path.join(out, 'presenter.html'), renderPresenter(p, ctx));
  return [];
}

function main() {
  const args = process.argv.slice(2);
  const cmd = ['init', 'check', 'reader'].includes(args[0]) ? args.shift() : 'render';
  const dir = args[0];
  const frame = args[1] ?? 'customer';
  if (!dir || (cmd === 'init' && !FRAMES[frame])) {
    console.error('usage: pitch.mjs init <projectDir> [customer|internal] · pitch.mjs [check|reader] <projectDir>');
    process.exit(64);
  }
  const pp = path.join(dir, '.fde', 'pitch.json');
  if (cmd === 'init') {
    if (fs.existsSync(pp)) {
      console.log(`이미 있음: ${pp} (덮어쓰지 않음)`);
      return;
    }
    fs.mkdirSync(path.dirname(pp), { recursive: true });
    fs.writeFileSync(pp, JSON.stringify(skeleton(frame), null, 2) + '\n');
    console.log(`생성(${FRAMES[frame].name}): ${pp} — "${TODO}" 칸을 모두 채우고, 쓰지 않을 장은 지운다`);
    return;
  }
  if (cmd === 'reader') {
    process.stdout.write(pitchPacket(dir));
    return;
  }
  if (cmd === 'check') {
    const errs = checkPitch(dir);
    if (errs.length) {
      console.error(`[PT 확인 실패] ${errs.length}건:`);
      for (const x of errs) console.error(`  - ${x}`);
      process.exit(1);
    }
    console.log('PT 확인 통과: 지금 원천으로 그린 HTML 이고 넘침 검사도 통과했다');
    // 줄바꿈 점검은 막지 않고 알린다(PT-14) — 남은 것은 고치거나 사용자에게 이유를 말한다
    const wrap = JSON.parse(fs.readFileSync(path.join(dir, '.fde', 'pitch-fit.json'), 'utf8')).wrap ?? [];
    if (wrap.length) console.log(`줄바꿈 점검 남은 것 ${wrap.length}건 (막지 않음):\n${wrap.map((x) => `  - ${x}`).join('\n')}`);
    return;
  }
  const errors = renderAll(dir);
  if (errors.length) {
    console.error(`[PT 검증 실패] ${errors.length}건:`);
    for (const x of errors) console.error(`  - ${x}`);
    process.exit(1);
  }
  console.log(`렌더 완료: ${path.join(dir, 'pitch', 'index.html')} · 대본 ${path.join(dir, 'pitch', 'script.md')} · 발표자 화면 ${path.join(dir, 'pitch', 'presenter.html')}`);
  console.log(`다음: node pitch-fit.mjs ${dir} (넘침 검사) · 발표 때: node pitch-serve.mjs ${dir}`);
}

if (import.meta.url === `file://${process.argv[1]}`) main();
