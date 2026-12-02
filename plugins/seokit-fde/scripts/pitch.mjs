#!/usr/bin/env node
// 발표 슬라이드 프레임: .fde/pitch.json → pitch/index.html
//
//   node pitch.mjs init  <projectDir>   # 빈 틀(.fde/pitch.json) 만들기 — 있으면 덮어쓰지 않음
//   node pitch.mjs       <projectDir>   # 검사 → pitch/index.html
//   node pitch.mjs check <projectDir>   # 지금 원천으로 다시 그린 HTML 과 같고 넘침 검사를 통과했나
//
// 어떤 과제든 같은 모양이 나온다: 1280×720 고정 무대, 순서 고정(문제 → 근거 → 결정 → 데모 → 검증 → 위험 → 요청),
// 5초 기준(한 장 = 결론 제목 1개 + 시각 요소 1개 + 본문 40자 이내). 넘으면 렌더를 거부한다.
// 모델이 쓰는 것: 문제·근거·데모·검증·요청 장의 문장과 시각 요소, 출처 목록(sources), 남은 위험(risks).
// 렌더러가 직접 만드는 것(모델이 쓰거나 뺄 수 없음):
//   - 결정 장: decisions/*.md 의 사용자 문장(> 인용)을 한 글자도 바꾸지 않고 결정당 1장
//   - 위험 장: 임시 결정 전부 + risks
//   - CSV 수치: 파일·열·집계만 받아 pitch-data.mjs 가 계산

import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { loadDecisions } from './decisions.mjs';
import { compute, fmt, isScale } from './pitch-data.mjs';

export const SCHEMA = 'fde-pitch/3';
export const SLIDE_ORDER = ['problem', 'evidence', 'decision', 'demo', 'verify', 'risk', 'ask'];
const KIND_LABEL = { problem: '문제', evidence: '근거', decision: '결정', demo: '데모', verify: '검증', risk: '위험', ask: '요청' };
const AUTHORED = ['problem', 'evidence', 'demo', 'verify', 'ask'];
const REQUIRED = ['problem', 'ask'];
export const BODY_SLIDE_MAX = 15;
export const BODY_MAX = 40;
export const TITLE_MIN = 8;
export const TITLE_MAX = 32;
export const RISK_MAX = 60;
export const VISUALS = ['number', 'bar', 'line', 'flow'];
export const TODO = '(채울 것)';
const PER_SLIDE = 3;
const QUOTE_MAX = 170; // 28px 여섯 줄에 들어가는 원문 글자 수

const esc = (s) => String(s ?? '').replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
// `코드` 표기만 <code> 로 바꾼다(그 외 마크업 불허).
const inline = (s) => esc(s).replace(/`([^`]+)`/g, '<code>$1</code>');
const filled = (v) => typeof v === 'string' && v.trim().length > 0;
const len = (s) => [...String(s ?? '')].length;
const chunk = (arr, n) => Array.from({ length: Math.ceil(arr.length / n) }, (_, i) => arr.slice(i * n, i * n + n));
export const sha = (s) => createHash('sha256').update(s).digest('hex');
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
const SRC_HINT = 'sources 에 등록한 키(예: 00002)·결정 ID(D0001)·추정';

function todos(v, at = '', acc = []) {
  if (typeof v === 'string') { if (v.includes(TODO)) acc.push(at || '(최상위)'); }
  else if (Array.isArray(v)) v.forEach((x, i) => todos(x, `${at}[${i}]`, acc));
  else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) todos(x, at ? `${at}.${k}` : k, acc);
  return acc;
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
  if (v.type === 'number') {
    const items = v.items ?? [];
    if (items.length < 1 || items.length > 3) e.push(`${at} 큰 숫자는 1~3개`);
    items.forEach((it, i) => {
      const w = `${at}.items[${i}]`;
      if (!filled(it?.label) || len(it.label) > 12) e.push(`${w} label 은 1~12자`);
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
    });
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
  if (p?.company != null && (!filled(p.company) || len(p.company) > 12)) e.push('company 는 1~12자');

  for (const [k, t] of Object.entries(p?.sources ?? {})) {
    if (!filled(t)) e.push(`sources.${k} 비어 있음 — 그 자료가 말하는 사실을 한 줄로`);
    if (/^D\d+$/.test(k)) e.push(`sources.${k} — D 로 시작하는 키는 결정 기록 ID 와 겹친다`);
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
    const k = SLIDE_ORDER.indexOf(s?.kind);
    if (k < 0) e.push(`${at} kind 는 ${AUTHORED.join('|')}`);
    else if (k < last) e.push(`${at} 순서 위반 — ${SLIDE_ORDER.map((x) => KIND_LABEL[x]).join(' → ')}`);
    else last = k;
    const t = len(s?.title);
    if (!filled(s?.title)) e.push(`${at} title 없음`);
    else if (t < TITLE_MIN) e.push(`${at} 제목 "${s.title}" — 이름표가 아니라 결론 문장으로 (${TITLE_MIN}자 이상)`);
    else if (t > TITLE_MAX) e.push(`${at} 제목 ${t}자 > ${TITLE_MAX}자`);
    if (s?.points) e.push(`${at} 글머리표(points)는 쓰지 않음 — 시각 요소 하나와 본문 한 줄로`);
    if (s?.body) {
      if (!filled(s.body.text)) e.push(`${at} 본문 text 없음`);
      if (len(s.body.text) > BODY_MAX) e.push(`${at} 본문 ${len(s.body.text)}자 > ${BODY_MAX}자 — 장을 나누거나 notes 로`);
      if (!okSource(s.body.source)) e.push(`${at} 본문 출처 "${s.body.source ?? ''}" 를 찾을 수 없음 — ${SRC_HINT}`);
    }
    if (['problem', 'evidence', 'verify'].includes(s?.kind)) {
      if (!s.visual) e.push(`${at} visual 없음 — ${VISUALS.join('|')} 중 하나`);
      else e.push(...checkVisual(s.visual, at, ctx, book));
    } else if (s?.visual) e.push(`${at} ${KIND_LABEL[s.kind] ?? s.kind} 장은 정해진 모양을 쓴다 — visual 을 빼고 장을 나눌 것`);
    if (s?.kind === 'demo') {
      const steps = s.steps ?? [];
      if (steps.length < 2) e.push(`${at} steps 2개 이상 — 청중이 따라 할 시나리오`);
      steps.forEach((st, j) => {
        for (const f of ['do', 'see']) if (!filled(st?.[f]) || len(st[f]) > 18) e.push(`${at}.steps[${j}].${f} 는 1~18자`);
        if (st?.route != null && (!filled(st.route) || len(st.route) > 24)) e.push(`${at}.steps[${j}].route 는 1~24자`);
      });
    }
    if (s?.kind === 'ask') {
      const asks = s.asks ?? [];
      if (!asks.length) e.push(`${at} asks 없음 — 청중에게 받을 결정·자료`);
      asks.forEach((a, j) => {
        for (const [f, n] of [['what', 24], ['who', 14], ['deadline', 12]]) if (!filled(a?.[f]) || len(a[f]) > n) e.push(`${at}.asks[${j}].${f} 는 1~${n}자`);
      });
    }
  });
  for (const k of REQUIRED) if (!slides.some((s) => s?.kind === k)) e.push(`${KIND_LABEL[k]}(${k}) 슬라이드 없음`);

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
  const noteIds = new Set([...dMap.keys(), 'risk']);
  for (const id of Object.keys(p?.notesFor ?? {})) if (!noteIds.has(id)) e.push(`notesFor.${id} — 결정 ID·risk 만`);

  if (brand) {
    if (!filled(brand.name) || len(brand.name) > 12) e.push('brand.name 은 1~12자');
    for (const k of ['color', 'accent', 'blocked']) {
      if (brand[k] == null && k !== 'color') continue;
      if (!HEX.test(brand[k] ?? '')) e.push(`brand.${k} 는 #RRGGBB`);
      else if (contrastOnWhite(brand[k]) < 4.5) e.push(`brand.${k} ${brand[k]} 흰 바탕 대비 ${contrastOnWhite(brand[k]).toFixed(2)}:1 < 4.5:1`);
    }
    if (brand.logo != null) {
      if (!insideProject(brand.logo) || !/\.(svg|png)$/i.test(brand.logo)) e.push('brand.logo 는 과제 폴더 안의 svg·png 상대 경로');
      else if (!ctx.readFile?.(brand.logo)) e.push(`brand.logo 파일 없음: ${brand.logo}`);
    }
  }

  if (!e.length) {
    const d = buildDeck(p, ctx);
    if (p.featured?.length && !d.needFeatured) e.push(`featured 가 필요 없음 — 확정 결정이 모두 본문 ${BODY_SLIDE_MAX}장 안에 들어간다 (결정을 부록으로 빼지 않는다)`);
    if (d.needFeatured && !p.featured?.length) e.push(`본문 ${d.body.length}장 > ${BODY_SLIDE_MAX}장 — 사용자가 대표 결정을 골라 featured 에 적을 것 (나머지는 부록에 자동 배치)`);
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

// p + ctx → 실제 장 목록. { body, appendix, needFeatured }
export function buildDeck(p, ctx) {
  const notesFor = p.notesFor ?? {};
  const of = (k) => (p.slides ?? []).filter((s) => s.kind === k);
  const visual = (s) => ({ ...s, view: 'visual' });
  const split = (s, key, view) => chunk(s[key] ?? [], PER_SLIDE).map((part, i, all) => ({ ...s, view, [key]: part, from: i * PER_SLIDE, part: all.length > 1 ? `${i + 1}/${all.length}` : '', ...(i ? { notes: undefined } : {}) }));

  const decs = ctx.decisions?.decisions ?? [];
  const confirmed = decs.filter((d) => d.status === 'done');
  const provCount = decs.filter((d) => d.status === 'provisional').length;
  const decSlides = (d) => splitVerbatim(d.why).map((quote, i, all) => ({ kind: 'decision', view: 'decision', id: d.id, title: d.question, choice: d.choice, quote, part: all.length > 1 ? `${i + 1}/${all.length}` : '', evidenceIds: d.evidenceIds ?? [], notes: i ? undefined : notesFor[d.id] }));
  const none = [{ kind: 'decision', view: 'no-decision', title: '아직 확정한 결정이 없다', provisional: provCount }];

  const items = riskItems(p, ctx);
  const head = [...of('problem').map(visual), ...of('evidence').map(visual)];
  const tail = [
    ...of('demo').flatMap((s) => split(s, 'steps', 'steps')),
    ...of('verify').map(visual),
    { kind: 'risk', view: 'risk-summary', title: items.length ? `정하지 못했거나 남은 위험이 ${items.length}건이다` : '임시 결정과 남은 위험은 없다', provisional: provCount, other: (p.risks ?? []).length, notes: notesFor.risk },
    ...packRisks(items).map((part, i, all) => ({ kind: 'risk', view: 'risk-items', title: '아래 항목이 남아 있다', items: part, part: all.length > 1 ? `${i + 1}/${all.length}` : '' })),
    ...of('ask').flatMap((s) => split(s, 'asks', 'ask')),
  ];
  const all = confirmed.flatMap(decSlides);
  const needFeatured = head.length + tail.length + Math.max(1, all.length) > BODY_SLIDE_MAX && confirmed.length > 1;
  const feat = needFeatured && p.featured?.length ? new Set(p.featured) : null;
  const shown = feat ? confirmed.filter((d) => feat.has(d.id)) : confirmed;
  const hidden = feat ? confirmed.filter((d) => !feat.has(d.id)) : [];
  const ds = confirmed.length ? shown.flatMap(decSlides) : none;
  if (hidden.length && ds.length) ds[ds.length - 1] = { ...ds[ds.length - 1], more: hidden.length };
  return { body: [...head, ...ds, ...tail], appendix: hidden.flatMap(decSlides).map((s) => ({ ...s, appendix: true })), needFeatured };
}

// ── 그리기: 1280×720 고정 무대. 화면 크기에는 통째로 맞춰 늘리고 줄인다 ──────────
const css = (b) => `
:root{--ink:#1F1C1C;--sub:#575252;--line:#E2DFDF;--soft:#F6F5F5;--mute:#B9B3B3;--brand:${b.color};--accent:${b.accent};--blocked:${b.blocked};--blocked-soft:#FCEFEE}
*{box-sizing:border-box}html,body{margin:0;height:100%;background:#EBE8E8}
body{color:var(--ink);font:400 26px/1.4 "Pretendard","Apple SD Gothic Neo","Noto Sans KR","Malgun Gothic",system-ui,sans-serif;word-break:keep-all;overflow-wrap:anywhere;overflow:hidden}
.deck{position:absolute;left:50%;top:50%;width:1280px;height:720px;transform-origin:0 0}
.slide{display:none;position:relative;width:1280px;height:720px;background:#fff;padding:36px 72px 28px;overflow:hidden;flex-direction:column}
.slide.on{display:flex}
.top,.foot{display:flex;justify-content:space-between;align-items:center;gap:24px;flex:none}
.small{font-size:16px;line-height:1.35;color:var(--sub)}
.top{height:32px}.brand{font-weight:700;color:var(--brand);font-size:20px}.brand img{height:30px;display:block}
.slide h1{font-size:40px;line-height:1.25;font-weight:700;letter-spacing:-.01em;margin:14px 0 0;flex:none}
.slide h1.long{font-size:32px}
.main{flex:1;min-height:0;display:flex;flex-direction:column;justify-content:center;gap:28px;padding:16px 0}
.body{font-size:28px;color:var(--sub);margin:0}
.foot{min-height:24px}.foot .src{flex:1}
.nums{display:grid;grid-auto-flow:column;grid-auto-columns:1fr;gap:40px;align-items:end}
.num b{display:block;font-size:120px;line-height:1.05;font-weight:700;letter-spacing:-.03em;white-space:nowrap}
.nums.n3 .num b{font-size:96px}.num b.m{font-size:72px!important}.num b.l{font-size:56px!important}
.num b i{font-style:normal;font-size:.4em;letter-spacing:0;margin-left:.12em}
.num span{display:block;margin-top:14px;font-size:28px;color:var(--sub)}
.num .est{display:inline-block;font-size:24px;border:2px dashed var(--sub);border-radius:8px;padding:0 10px;margin-left:12px;color:var(--ink)}
.num.bad b{color:var(--blocked)}
.bars{display:grid;grid-template-columns:max-content 1fr;column-gap:24px;row-gap:22px;align-items:center}
.bars .k{font-size:26px;text-align:right}.bars .r{display:flex;align-items:center;gap:14px;border-left:1px solid var(--mute);min-height:40px}
.bars .b{height:24px;background:var(--mute);border-radius:0 4px 4px 0;flex:none}.bars .hi .b{background:var(--accent)}
.bars .v{font-size:26px;white-space:nowrap}.bars .hi .v,.bars .k.hi{font-weight:700}
svg{display:block;width:1136px;height:400px}svg text{font:400 24px "Pretendard","Apple SD Gothic Neo","Noto Sans KR","Malgun Gothic",sans-serif;fill:var(--ink)}svg text.ax{fill:var(--sub)}
.flow{display:grid;align-items:center;row-gap:20px}
.node{border:2px solid var(--ink);border-radius:12px;min-height:128px;display:grid;place-items:center;text-align:center;font-size:28px;font-weight:700;padding:8px;line-height:1.25}
.node.off{border:2px dashed var(--mute);color:var(--sub);font-weight:400}
.arr{text-align:center;font-size:32px;color:var(--sub)}.arr.x{color:var(--blocked);font-weight:700;font-size:44px;line-height:1}
.why{text-align:center;justify-self:center;background:var(--blocked-soft);color:var(--blocked);font-weight:700;font-size:28px;border-radius:10px;padding:8px 20px}
.choice{font-size:60px;font-weight:700;line-height:1.2;letter-spacing:-.02em}.choice.mid{font-size:44px}.choice.long{font-size:32px}
blockquote{margin:0;font-size:28px;line-height:1.5;white-space:pre-wrap;background:var(--soft);border-radius:12px;padding:20px 28px}
.more{font-size:26px;font-weight:700}
.steps,.rows{display:grid;gap:24px}
.step{display:grid;grid-template-columns:48px 1fr 48px 1fr;gap:20px;align-items:center;border-bottom:1px solid var(--line);padding-bottom:24px}
.step .no{font-size:40px;font-weight:700}.step .do{font-size:30px}.step .see{font-size:30px;font-weight:700}.step .ar{text-align:center;font-size:32px;color:var(--sub)}
.ask{display:grid;grid-template-columns:1fr auto;gap:32px;align-items:baseline;border-bottom:1px solid var(--line);padding-bottom:22px}
.ask b{font-size:38px}.ask span{font-size:28px;color:var(--sub);white-space:nowrap}
.risk{display:grid;grid-template-columns:150px 1fr;gap:20px;align-items:start}
.tag{display:inline-block;font-size:24px;font-weight:700;border:2px solid var(--ink);border-radius:8px;padding:0 10px;white-space:nowrap}.tag.bad{border-color:var(--blocked);color:var(--blocked)}
.risk p{margin:0;font-size:26px}.risk p.t{font-weight:700}.risk p.s{font-size:24px;color:var(--sub)}
.notes{display:none;position:absolute;inset:auto 0 0 0;background:var(--ink);color:#fff;font-size:20px;padding:20px 72px;max-height:60%;overflow:auto;white-space:pre-wrap}
body.show-notes .notes{display:block}
.hud{position:fixed;left:0;right:0;bottom:8px;text-align:center;font-size:13px;color:var(--sub);pointer-events:none;animation:hud 5s forwards}@keyframes hud{0%,80%{opacity:1}100%{opacity:0}}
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
      } else src.push(it.source);
      return `<div class="num"><b${numClass(val, it.unit, v.items.length)}>${esc(val)}${it.unit ? `<i>${esc(it.unit)}</i>` : ''}</b><span>${esc(it.label)}</span>${it.source === '추정' ? '<em class="est" style="font-style:normal">추정</em>' : ''}</div>`;
    }).join('')}</div>`;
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
  return `<div class="flow" style="grid-template-columns:${cols}">${v.nodes.map((x, i) => `${i ? (b && i === b.after + 1 ? '<div class="arr x">✕</div>' : '<div class="arr">→</div>') : ''}<div class="node${b && i > b.after ? ' off' : ''}">${esc(x.label)}</div>`).join('')}${b ? `<div class="why" style="grid-row:2;grid-column:${col - reach} / ${col + reach + 1}">차단: ${esc(b.reason)}</div>` : ''}</div>`;
}

// 칸 너비에 맞춰 글자 크기를 고른다(한글은 숫자보다 넓다).
const numClass = (val, unit, n) => {
  const w = [...String(val)].reduce((a, c) => a + (/[0-9.,−\s-]/.test(c) ? 0.6 : 1), 0) + len(unit) * 0.45;
  const room = 1136 / n - 40;
  return w * (n === 3 ? 96 : 120) <= room ? '' : w * 72 <= room ? ' class="m"' : ' class="l"';
};
const bigNums = (xs) => `<div class="nums n${xs.length}">${xs.map(([val, label, bad]) => `<div class="num${bad ? ' bad' : ''}"><b${numClass(val, '', xs.length)}>${esc(val)}</b><span>${esc(label)}</span></div>`).join('')}</div>`;

function renderSlide(s, i, label, ctx, brandHtml) {
  const src = [];
  let main = '';
  if (s.view === 'visual') main = renderVisual(s.visual, ctx, src);
  if (s.view === 'decision') {
    const n = len(s.choice);
    main = `<div class="choice${n > 34 ? ' long' : n > 18 ? ' mid' : ''}">${esc(s.choice)}</div><blockquote>${esc(s.quote)}</blockquote>${s.more ? `<div class="more">외 ${s.more}건은 부록에 있다</div>` : ''}`;
    src.push(s.id, ...s.evidenceIds);
  }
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
    main = `<div class="rows">${s.items.map((x) => `<div class="risk"><div><span class="tag${x.tag === '임시' ? ' bad' : ''}">${x.tag} ${esc(x.id)}</span></div><div><p class="t">${esc(x.text)}</p>${x.sub ? `<p class="s">${esc(x.sub)}</p>` : ''}${x.plan ? `<p class="s">대안: ${inline(x.plan)}</p>` : ''}</div></div>`).join('')}</div>`;
    src.push('자동 — 발표자가 뺄 수 없다');
  }
  if (s.view === 'ask') main = `<div class="rows">${s.asks.map((a) => `<div class="ask"><b>${inline(a.what)}</b><span>${esc(a.who)} · ${esc(a.deadline)}까지</span></div>`).join('')}</div>`;
  if (s.body) {
    main += `<p class="body">${inline(s.body.text)}</p>`;
    src.push(s.body.source);
  }
  const uniq = [...new Set(src.filter(Boolean))];
  return `<section class="slide${i === 0 ? ' on' : ''}" data-i="${i}">
<div class="top small"><span>${s.appendix ? '부록 · ' : ''}${KIND_LABEL[s.kind]}${s.part ? ` ${s.part}` : ''}</span>${brandHtml}</div>
<h1${len(s.title) > 28 ? ' class="long"' : ''}>${inline(s.title)}</h1>
<div class="main">${main}</div>
<div class="foot small"><span class="src">${uniq.length ? `출처 ${esc(uniq.join(', '))}` : ''}</span><span>${label}</span></div>
${s.notes ? `<div class="notes">${inline(s.notes)}</div>` : ''}
</section>`;
}

export function renderSlides(p, ctx) {
  const b = { color: '#1F1C1C', accent: '#1F1C1C', blocked: '#BD2226', name: p.company ?? '', ...(ctx.brand ?? {}) };
  const logo = b.logo ? ctx.readFile?.(b.logo) : null;
  const brandHtml = `<span class="brand">${logo ? `<img alt="${esc(b.name)}" src="data:image/${/\.svg$/i.test(b.logo) ? 'svg+xml' : 'png'};base64,${logo.toString('base64')}">` : esc(b.name)}</span>`;
  const d = buildDeck(p, ctx);
  const html = [
    ...d.body.map((s, i) => renderSlide(s, i, `${i + 1} / ${d.body.length}`, ctx, brandHtml)),
    ...d.appendix.map((s, i) => renderSlide(s, d.body.length + i, `부록 ${i + 1} / ${d.appendix.length}`, ctx, brandHtml)),
  ].join('\n');
  return `<!doctype html>
<html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(p.title)}</title><style>${css(b)}</style></head>
<body><main class="deck">
${html}
</main>
<div class="hud">←/→ 이동 · N 발표자 메모 · P 인쇄</div>
<script>
(() => {
  const deck = document.querySelector('.deck');
  const s = [...document.querySelectorAll('.slide')];
  const fit = () => { const k = Math.min(innerWidth / 1280, innerHeight / 720); deck.style.transform = 'scale(' + k + ') translate(-50%,-50%)'; };
  addEventListener('resize', fit); fit();
  let i = Math.max(0, Math.min(s.length - 1, (parseInt(location.hash.slice(1), 10) || 1) - 1));
  const show = (n) => { i = Math.max(0, Math.min(s.length - 1, n)); s.forEach((el, k) => el.classList.toggle('on', k === i)); try { history.replaceState(null, '', '#' + (i + 1)); } catch {} };
  addEventListener('keydown', (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    if (['ArrowRight', 'PageDown', ' '].includes(e.key)) { e.preventDefault(); show(i + 1); }
    if (['ArrowLeft', 'PageUp'].includes(e.key)) { e.preventDefault(); show(i - 1); }
    if (e.key === 'Home') show(0); if (e.key === 'End') show(s.length - 1);
    if (e.key === 'n' || e.key === 'N') document.body.classList.toggle('show-notes');
    if (e.key === 'p' || e.key === 'P') print();
  });
  let x0 = null;
  addEventListener('touchstart', (e) => { x0 = e.touches[0].clientX; }, { passive: true });
  addEventListener('touchend', (e) => { if (x0 == null) return; const dx = e.changedTouches[0].clientX - x0; if (Math.abs(dx) > 40) show(i + (dx < 0 ? 1 : -1)); x0 = null; });
  addEventListener('hashchange', () => { const n = (parseInt(location.hash.slice(1), 10) || 1) - 1; if (n !== i) show(n); });
  show(i);
})();
</script></body></html>
`;
}


// ── 빈 틀 ─────────────────────────────────────────────────────────────
// 모든 칸이 "(채울 것)" 이라 그대로는 렌더되지 않는다. 쓰지 않을 장(근거·데모·검증)은 지운다.
export function skeleton() {
  const T = TODO;
  return {
    schema: SCHEMA,
    title: `${T} 발표 제목`,
    company: `${T} 고객 이름`,
    audience: `${T} 청중 (예: 운영팀장)`,
    date: `${T} YYYY-MM-DD`,
    sources: { '00001': `${T} 그 자료가 말하는 사실 한 줄 (숫자를 쓰면 여기 있는 숫자만 쓸 수 있다)` },
    slides: [
      { kind: 'problem', title: `${T} 결론 한 문장`, visual: { type: 'number', items: [{ label: `${T} 이름`, text: '0', unit: '건', source: '00001' }] }, body: { text: `${T} 40자 이내 한 줄`, source: '00001' }, notes: `${T} 발표자 메모` },
      { kind: 'evidence', title: `${T} 결론 한 문장`, visual: { type: 'flow', nodes: [{ label: `${T}` }, { label: `${T}` }, { label: `${T}` }] } },
      { kind: 'demo', title: `${T} 결론 한 문장`, steps: [{ do: `${T} 하는 일`, see: `${T} 보이는 것` }, { do: `${T} 하는 일`, see: `${T} 보이는 것` }] },
      { kind: 'verify', title: `${T} 결론 한 문장`, visual: { type: 'number', items: [{ label: `${T} 이름`, text: '0', unit: '개', source: '00001' }] } },
      { kind: 'ask', title: `${T} 결론 한 문장`, asks: [{ what: `${T} 무엇`, who: `${T} 누구`, deadline: `${T} 기한` }] },
    ],
    risks: [],
    mitigations: {},
    notesFor: {},
  };
}

function loadCtx(dir) {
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
  if (fit.sha !== sha(html)) return ['넘침 검사 기록이 지금 HTML 의 것이 아님 — pitch-fit.mjs 로 다시 검사'];
  return fit.errors ?? ['넘침 검사 기록에 errors 없음 — pitch-fit.mjs 로 다시 검사'];
}

function main() {
  const args = process.argv.slice(2);
  const cmd = ['init', 'check'].includes(args[0]) ? args.shift() : 'render';
  const dir = args[0];
  if (!dir) {
    console.error('usage: pitch.mjs [init|check] <projectDir>');
    process.exit(64);
  }
  const pp = path.join(dir, '.fde', 'pitch.json');
  if (cmd === 'init') {
    if (fs.existsSync(pp)) {
      console.log(`이미 있음: ${pp} (덮어쓰지 않음)`);
      return;
    }
    fs.mkdirSync(path.dirname(pp), { recursive: true });
    fs.writeFileSync(pp, JSON.stringify(skeleton(), null, 2) + '\n');
    console.log(`생성: ${pp} — "${TODO}" 칸을 모두 채우고, 쓰지 않을 장은 지운다`);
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
    return;
  }
  if (!fs.existsSync(pp)) {
    console.error(`${pp} 없음 — node pitch.mjs init ${dir} 로 빈 틀부터`);
    process.exit(1);
  }
  const p = JSON.parse(fs.readFileSync(pp, 'utf8'));
  const ctx = loadCtx(dir);
  const errors = validatePitch(p, ctx);
  if (errors.length) {
    console.error(`[PT 검증 실패] ${errors.length}건:`);
    for (const x of errors) console.error(`  - ${x}`);
    process.exit(1);
  }
  fs.mkdirSync(path.join(dir, 'pitch'), { recursive: true });
  fs.writeFileSync(path.join(dir, 'pitch', 'index.html'), renderSlides(p, ctx));
  console.log(`렌더 완료: ${path.join(dir, 'pitch', 'index.html')}`);
  console.log(`다음: node pitch-fit.mjs ${dir} (넘침 검사)`);
}

if (import.meta.url === `file://${process.argv[1]}`) main();
