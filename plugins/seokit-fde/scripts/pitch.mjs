#!/usr/bin/env node
// 제출 PT: .fde/pitch.json → pitch/index.html (HTML 슬라이드) + pitch/memo.html (1쪽 품의서)
//
//   node pitch.mjs <projectDir> [--date YYYY-MM-DD]
//
// 모델이 쓰는 것: 문장(points·memo)과 출처. 렌더러가 직접 넣는 것(모델이 뺄 수 없음):
//   - 검증 슬라이드의 추적 통계(analysis 의 통과/실패 수)
//   - 위험 슬라이드의 임시 결정·실패 테스트·전달 상태(제출/수용/사용)
// 결정 슬라이드의 인용은 decisions.json 의 학습자 문장(why)과 한 글자도 달라선 안 된다.

import fs from 'node:fs';
import path from 'node:path';
import { loadDecisions } from './decisions.mjs';
import { esc, inline } from './render.mjs';
import { traceSummary } from './trace.mjs';

export const SLIDE_ORDER = ['problem', 'evidence', 'decision', 'demo', 'verify', 'risk', 'ask'];
const KIND_LABEL = { problem: '문제', evidence: '근거', decision: '결정', demo: '데모', verify: '검증', risk: '위험', ask: '요청' };
export const POINT_MAX = 70;
export const MEMO_MAX = 140;
const filled = (v) => typeof v === 'string' && v.trim().length > 0;
const len = (s) => [...String(s ?? '')].length;

// ctx: { brief, decisions, trace, checkout }
export function validatePitch(p, ctx) {
  const e = [];
  const { brief, decisions, trace, checkout } = ctx;
  if (p?.schema !== 'fde-pitch/1') e.push(`schema 는 'fde-pitch/1'`);
  for (const k of ['title', 'audience']) if (!filled(p?.[k])) e.push(`${k} 없음`);
  if (!trace) e.push('.fde/trace.json 없음 — fde-trace 먼저');
  if (!checkout) e.push('오늘 체크아웃 JSON 없음 — fde-checkout 먼저');

  const evIds = new Set((brief?.evidence ?? []).map((x) => x.id));
  const dMap = new Map((decisions?.decisions ?? []).map((d) => [d.id, d]));
  const tIds = new Set((trace?.rows ?? []).map((r) => r.id));
  const dodNos = new Set((brief?.dod ?? []).map((d) => `DOD${d.no}`));
  const okSource = (s) => s === '추정' || evIds.has(s) || dMap.has(s) || tIds.has(s) || dodNos.has(s);
  const srcHint = '자료번호(00002)·결정(D1)·추적행(T1)·DOD1·추정';

  const slides = p?.slides ?? [];
  let last = -1;
  slides.forEach((s, i) => {
    const at = `slides[${i}](${s?.kind})`;
    const k = SLIDE_ORDER.indexOf(s?.kind);
    if (k < 0) e.push(`${at} kind 는 ${SLIDE_ORDER.join('|')}`);
    else if (k < last) e.push(`${at} 순서 위반 — ${SLIDE_ORDER.map((x) => KIND_LABEL[x]).join(' → ')}`);
    else last = k;
    if (!filled(s?.title)) e.push(`${at} title 없음`);
    if ((s?.points ?? []).length > 5) e.push(`${at} 요점이 ${s.points.length}개 — 5개 이하`);
    (s?.points ?? []).forEach((pt, j) => {
      if (!filled(pt?.text)) e.push(`${at}.points[${j}] text 없음`);
      if (len(pt?.text) > POINT_MAX) e.push(`${at}.points[${j}] ${len(pt.text)}자 > ${POINT_MAX}자`);
      if (!okSource(pt?.source)) e.push(`${at}.points[${j}] 출처 "${pt?.source ?? ''}" 를 찾을 수 없음 — ${srcHint}`);
    });
    for (const q of s?.quotes ?? []) {
      const d = dMap.get(q.decision);
      if (!d) e.push(`${at} 인용한 ${q.decision} 가 결정 기록에 없음`);
      else if (d.status !== 'done') e.push(`${at} ${q.decision} 는 임시 결정 — 인용 대신 위험 슬라이드에 자동 노출된다`);
      else if (q.text !== d.why) e.push(`${at} ${q.decision} 인용이 학습자 문장(decisions.json 의 why)과 다름 — 고쳐 쓰지 말고 그대로`);
    }
    if (s?.kind === 'demo') {
      const routes = new Set((trace?.rows ?? []).map((r) => r.screen?.route).filter(Boolean));
      const steps = s.demo?.steps ?? [];
      if (steps.length < 2) e.push(`${at} demo.steps 2개 이상 — 고객이 따라 할 시나리오`);
      steps.forEach((st, j) => {
        if (!filled(st?.do) || !filled(st?.see)) e.push(`${at}.demo.steps[${j}] do·see 필요`);
        if (st?.route && trace && !routes.has(st.route)) e.push(`${at}.demo.steps[${j}] 화면 ${st.route} 가 추적표에 없음`);
      });
    }
    if (s?.kind === 'ask') {
      const asks = s.asks ?? [];
      if (!asks.length) e.push(`${at} asks 없음 — 고객에게 받을 결정·자료`);
      asks.forEach((a, j) => {
        for (const f of ['what', 'who', 'deadline']) if (!filled(a?.[f])) e.push(`${at}.asks[${j}].${f} 없음`);
      });
    }
  });
  for (const k of SLIDE_ORDER) if (!slides.some((s) => s.kind === k)) e.push(`${KIND_LABEL[k]}(${k}) 슬라이드 없음`);
  const quoted = new Set(slides.flatMap((s) => (s.quotes ?? []).map((q) => q.decision)));
  for (const d of decisions?.decisions ?? []) {
    if (d.status === 'done' && !quoted.has(d.id)) e.push(`확정 결정 ${d.id} 가 결정 슬라이드에 인용되지 않음`);
  }

  const m = p?.memo ?? {};
  for (const f of ['subject', 'background', 'proposal']) {
    if (!filled(m[f])) e.push(`memo.${f} 없음`);
    else if (len(m[f]) > MEMO_MAX) e.push(`memo.${f} ${len(m[f])}자 > ${MEMO_MAX}자 — 1쪽 품의서`);
  }
  const effects = m.effects ?? [];
  if (!effects.length || effects.length > 4) e.push('memo.effects 는 1~4개');
  effects.forEach((x, i) => {
    if (!okSource(x?.source)) e.push(`memo.effects[${i}] 출처 "${x?.source ?? ''}" 를 찾을 수 없음 — ${srcHint}`);
    if (len(x?.text) > MEMO_MAX) e.push(`memo.effects[${i}] 너무 김`);
  });
  if ((m.risks ?? []).length > 4) e.push('memo.risks 는 4개 이하');
  if (!(m.ask ?? []).length) e.push('memo.ask 없음 — 품의서는 결정을 요청하는 문서');
  (m.ask ?? []).forEach((a, i) => {
    for (const f of ['what', 'who', 'deadline']) if (!filled(a?.[f])) e.push(`memo.ask[${i}].${f} 없음`);
  });
  return e;
}

// 렌더러가 직접 만드는 "숨길 수 없는" 칸
export function autoFacts(ctx) {
  const { decisions, trace, checkout } = ctx;
  const s = trace ? traceSummary(trace) : null;
  const prov = (decisions?.decisions ?? []).filter((d) => d.status === 'provisional');
  return {
    trace: s,
    run: trace?.run ?? null,
    provisional: prov.map((d) => ({ id: d.id, question: d.question, assumeNow: d.provisional.assumeNow, unblockBy: d.provisional.unblockBy })),
    failing: s?.failing ?? [],
    delivery: checkout?.delivery ?? null,
  };
}

const SLIDE_CSS = `
:root{--bg:#f4f5f7;--panel:#fff;--ink:#14161a;--sub:#5b6270;--line:#e1e4ea;--accent:#2457d6;--accent-soft:#e7eefc;--ok:#18794e;--ok-soft:#e2f4ea;--warn:#9a5b00;--warn-soft:#fdf0d8;--bad:#b42318;--bad-soft:#fde8e6;--mono:ui-monospace,SFMono-Regular,Menlo,monospace}
@media (prefers-color-scheme:dark){:root:not([data-theme=light]){--bg:#0f1114;--panel:#181b20;--ink:#eceef2;--sub:#a3aab6;--line:#2a2f37;--accent:#8aa8ff;--accent-soft:#1c2540;--ok:#5fd29a;--ok-soft:#13301f;--warn:#f0b061;--warn-soft:#33260f;--bad:#ff8a80;--bad-soft:#3a1715}}
:root[data-theme=dark]{--bg:#0f1114;--panel:#181b20;--ink:#eceef2;--sub:#a3aab6;--line:#2a2f37;--accent:#8aa8ff;--accent-soft:#1c2540;--ok:#5fd29a;--ok-soft:#13301f;--warn:#f0b061;--warn-soft:#33260f;--bad:#ff8a80;--bad-soft:#3a1715}
*{box-sizing:border-box}html,body{margin:0;height:100%}
body{background:var(--bg);color:var(--ink);font:16px/1.55 "Pretendard","Apple SD Gothic Neo","Noto Sans KR",system-ui,sans-serif;word-break:keep-all}
.deck{height:100%;display:grid;place-items:center;padding:16px}
.slide{display:none;width:min(1200px,100%);aspect-ratio:16/9;max-height:calc(100vh - 32px);background:var(--panel);border:1px solid var(--line);border-radius:18px;padding:clamp(20px,4vw,56px);overflow:auto;flex-direction:column}
.slide.on{display:flex}
.kicker{font:600 13px var(--mono);letter-spacing:.08em;color:var(--accent);text-transform:uppercase}
.slide h1{font-size:clamp(22px,3.4vw,40px);line-height:1.25;margin:8px 0 18px}
.slide h2{font-size:clamp(20px,2.6vw,30px);line-height:1.3;margin:8px 0 18px}
ul.pts{list-style:none;margin:0;padding:0;display:grid;gap:12px}
ul.pts li{font-size:clamp(15px,1.7vw,21px);padding-left:18px;position:relative}
ul.pts li:before{content:"";position:absolute;left:0;top:.62em;width:7px;height:7px;border-radius:2px;background:var(--accent)}
.src{font:12px var(--mono);color:var(--sub);margin-left:6px;white-space:nowrap}
blockquote{margin:0 0 14px;padding:14px 18px;border-left:4px solid var(--accent);background:var(--accent-soft);border-radius:0 10px 10px 0;font-size:clamp(15px,1.6vw,20px)}
blockquote .who{display:block;font:12px var(--mono);color:var(--sub);margin-top:6px}
.grid{display:grid;gap:12px;grid-template-columns:repeat(auto-fit,minmax(200px,1fr))}
.box{border:1px solid var(--line);border-radius:12px;padding:14px;background:var(--bg)}
.big{font-size:clamp(28px,4vw,48px);font-weight:700;line-height:1}
.pill{display:inline-block;font:600 12px/1.7 var(--mono);padding:0 8px;border-radius:6px}
.ok{background:var(--ok-soft);color:var(--ok)}.warn{background:var(--warn-soft);color:var(--warn)}.bad{background:var(--bad-soft);color:var(--bad)}
ol.steps{margin:0;padding-left:22px;display:grid;gap:10px;font-size:clamp(15px,1.6vw,20px)}
ol.steps code,code{font:13px var(--mono);background:var(--accent-soft);color:var(--accent);padding:1px 6px;border-radius:5px}
.auto{margin-top:auto;padding-top:14px;font-size:12px;color:var(--sub)}
.notes{display:none;margin-top:14px;border-top:1px dashed var(--line);padding-top:10px;color:var(--sub);font-size:14px}
body.show-notes .notes{display:block}
.hud{position:fixed;right:16px;bottom:12px;font:12px var(--mono);color:var(--sub)}
table{width:100%;border-collapse:collapse;font-size:15px}td,th{padding:8px 10px;border-bottom:1px solid var(--line);text-align:left;vertical-align:top}
@media (max-width:700px){.slide{aspect-ratio:auto;max-height:none;min-height:calc(100vh - 32px)}}
@media print{@page{size:1280px 720px;margin:0}body{background:#fff}.deck{display:block;padding:0}.slide{display:flex!important;width:1280px;height:720px;max-height:none;border:0;border-radius:0;break-after:page}.hud{display:none}}
`;

const srcTag = (s) => `<span class="src">[${esc(s)}]</span>`;
const pts = (points) => (points?.length ? `<ul class="pts">${points.map((p) => `<li>${inline(p.text)}${srcTag(p.source)}</li>`).join('')}</ul>` : '');

function renderSlide(s, i, total, ctx, auto) {
  const dMap = new Map((ctx.decisions?.decisions ?? []).map((d) => [d.id, d]));
  let extra = '';
  if (s.kind === 'decision') {
    extra = (s.quotes ?? []).map((q) => {
      const d = dMap.get(q.decision);
      return `<blockquote>${inline(q.text)}<span class="who">${esc(q.decision)} · ${esc(d.question)} → 선택: ${esc(d.choice)} · 근거 ${esc(d.evidenceIds.join(', '))}</span></blockquote>`;
    }).join('');
  }
  if (s.kind === 'demo') {
    extra = `<ol class="steps">${s.demo.steps.map((st) => `<li>${st.route ? `<code>${esc(st.route)}</code> ` : ''}${inline(st.do)} → <b>${inline(st.see)}</b></li>`).join('')}</ol>${s.demo.url ? `<p class="auto">데모 주소: <code>${esc(s.demo.url)}</code> · 합성 데이터(seed 고정)</p>` : ''}`;
  }
  if (s.kind === 'verify' && auto.trace) {
    const t = auto.trace;
    extra = `<div class="grid" style="margin-bottom:14px">
<div class="box"><div class="big">${t.rows}</div>추적 행 (요구→코드→테스트→화면)</div>
<div class="box"><div class="big" style="color:var(--ok)">${t.pass}</div>테스트 통과</div>
<div class="box"><div class="big" style="color:${t.fail ? 'var(--bad)' : 'var(--sub)'}">${t.fail}</div>실패</div>
<div class="box"><div class="big" style="color:var(--sub)">${t.untested + t.todo}</div>테스트 없음·보류</div></div>
<p class="auto">자동 집계: analysis.md · ${auto.run ? `실행 ${esc(auto.run.at)} · <code>${esc(auto.run.cmd)}</code>` : '테스트 미실행'}</p>`;
  }
  if (s.kind === 'risk') {
    const prov = auto.provisional.map((d) => `<tr><td><span class="pill warn">임시 ${esc(d.id)}</span></td><td>${esc(d.question)}<br><span style="color:var(--sub)">지금 가정: ${esc(d.assumeNow)} · 확정 조건: ${esc(d.unblockBy)}</span></td></tr>`).join('');
    const fail = auto.failing.map((id) => `<tr><td><span class="pill bad">실패 ${esc(id)}</span></td><td>추적표 ${esc(id)} 의 테스트가 통과하지 않음</td></tr>`).join('');
    const dl = auto.delivery;
    const dlRow = dl ? `<tr><td><span class="pill ${dl.acceptance === '수용' ? 'ok' : 'warn'}">${esc(dl.acceptance)}</span></td><td>제출: ${esc(dl.submittedTo)} · 사용: ${esc(dl.used ?? '관찰 전')}</td></tr>` : '';
    extra = `<table style="margin-top:12px">${prov}${fail}${dlRow}</table><p class="auto">이 표는 렌더러가 결정 기록·추적표·체크아웃에서 직접 넣는다 — 발표자가 뺄 수 없다.</p>`;
  }
  if (s.kind === 'ask') {
    extra = `<table style="margin-top:12px"><thead><tr><th>받을 결정·자료</th><th>누구</th><th>기한</th></tr></thead><tbody>${s.asks.map((a) => `<tr><td><b>${inline(a.what)}</b></td><td>${esc(a.who)}</td><td>${esc(a.deadline)}</td></tr>`).join('')}</tbody></table>`;
  }
  const Tag = i === 0 ? 'h1' : 'h2';
  return `<section class="slide${i === 0 ? ' on' : ''}" data-i="${i}">
<div class="kicker">${String(i + 1).padStart(2, '0')} / ${total} · ${KIND_LABEL[s.kind]}</div>
<${Tag}>${inline(s.title)}</${Tag}>
${pts(s.points)}${extra}
${s.notes ? `<div class="notes">${inline(s.notes)}</div>` : ''}
</section>`;
}

export function renderSlides(p, ctx) {
  const auto = autoFacts(ctx);
  const slides = p.slides.map((s, i) => renderSlide(s, i, p.slides.length, ctx, auto)).join('\n');
  return `<!doctype html>
<html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(p.title)}</title><style>${SLIDE_CSS}</style></head>
<body><main class="deck">
${slides}
</main>
<div class="hud"><span id="pos"></span> · ←/→ 이동 · N 발표자 메모 · P 인쇄</div>
<script>
(() => {
  const s = [...document.querySelectorAll('.slide')];
  let i = Math.max(0, Math.min(s.length - 1, (parseInt(location.hash.slice(1), 10) || 1) - 1));
  const show = (n) => { i = Math.max(0, Math.min(s.length - 1, n)); s.forEach((el, k) => el.classList.toggle('on', k === i)); document.getElementById('pos').textContent = (i + 1) + ' / ' + s.length; history.replaceState(null, '', '#' + (i + 1)); };
  addEventListener('keydown', (e) => {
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

const MEMO_CSS = `
:root{--ink:#16181d;--sub:#5d6470;--line:#d9dde3;--accent:#2457d6;--bg:#f4f5f7;--paper:#fff;--warn:#9a5b00}
@media (prefers-color-scheme:dark){:root:not([data-theme=light]){--ink:#eceef2;--sub:#a3aab6;--line:#2f343c;--accent:#8aa8ff;--bg:#0f1114;--paper:#181b20;--warn:#f0b061}}
:root[data-theme=dark]{--ink:#eceef2;--sub:#a3aab6;--line:#2f343c;--accent:#8aa8ff;--bg:#0f1114;--paper:#181b20;--warn:#f0b061}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--ink);font:14px/1.6 "Pretendard","Apple SD Gothic Neo","Noto Sans KR",system-ui,sans-serif;word-break:keep-all}
.paper{max-width:794px;margin:24px auto;background:var(--paper);border:1px solid var(--line);padding:44px 48px}
h1{font-size:22px;margin:0 0 4px}.meta{color:var(--sub);font-size:12px;margin-bottom:18px}
table{width:100%;border-collapse:collapse}th{width:110px;text-align:left;vertical-align:top;color:var(--sub);font-weight:600;padding:10px 12px 10px 0;border-top:1px solid var(--line)}
td{padding:10px 0;border-top:1px solid var(--line)}ul{margin:0;padding-left:18px}.src{font:11px ui-monospace,Menlo,monospace;color:var(--sub)}
.warn{color:var(--warn);font-weight:600}
@media (max-width:640px){.paper{margin:0;border:0;padding:24px 16px}th{width:84px}}
@media print{@page{size:A4;margin:16mm}body{background:#fff}.paper{border:0;margin:0;padding:0;max-width:none}}
`;

export function renderMemo(p, ctx) {
  const m = p.memo;
  const auto = autoFacts(ctx);
  const li = (arr, f) => `<ul>${arr.map(f).join('')}</ul>`;
  return `<!doctype html>
<html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>품의서 · ${esc(m.subject)}</title><style>${MEMO_CSS}</style></head>
<body><div class="paper">
<h1>${inline(m.subject)}</h1>
<div class="meta">실습 ${esc(ctx.brief.meta.practiceId)} · ${esc(ctx.brief.meta.company)} · 대상: ${esc(p.audience)}${p.date ? ` · ${esc(p.date)}` : ''}</div>
<table>
<tr><th>배경</th><td>${inline(m.background)}</td></tr>
<tr><th>제안</th><td><b>${inline(m.proposal)}</b></td></tr>
<tr><th>기대 효과</th><td>${li(m.effects, (x) => `<li>${inline(x.text)} <span class="src">[${esc(x.source)}]</span></li>`)}</td></tr>
${m.costs?.length ? `<tr><th>비용·전제</th><td>${li(m.costs, (x) => `<li>${inline(x)}</li>`)}</td></tr>` : ''}
<tr><th>위험</th><td>${li([...(m.risks ?? []).map((x) => inline(x)), ...auto.provisional.map((d) => `<span class="warn">임시 결정 ${esc(d.id)}</span>: ${esc(d.assumeNow)} (확정 조건: ${esc(d.unblockBy)})`), ...auto.failing.map((id) => `<span class="warn">검증 실패 ${esc(id)}</span>`)], (x) => `<li>${x}</li>`)}</td></tr>
<tr><th>검증</th><td>${auto.trace ? `추적 ${auto.trace.rows}행 · 통과 ${auto.trace.pass} · 실패 ${auto.trace.fail} · 테스트 없음 ${auto.trace.untested}` : '—'}</td></tr>
<tr><th>요청 결정</th><td>${li(m.ask, (a) => `<li><b>${inline(a.what)}</b> — ${esc(a.who)}, ${esc(a.deadline)}까지</li>`)}</td></tr>
</table>
</div></body></html>
`;
}

function loadCtx(dir, date) {
  const r = (rel) => {
    const p = path.join(dir, rel);
    return fs.existsSync(p) ? JSON.parse(fs.readFileSync(p, 'utf8')) : null;
  };
  const brief = r('.fde/brief.json');
  return {
    brief,
    decisions: loadDecisions(dir, brief),
    trace: r('.fde/trace.json'),
    checkout: r(`.fde/checkout-${date.replaceAll('-', '')}.json`),
  };
}

export function checkPitch(dir, date) {
  const p = path.join(dir, '.fde', 'pitch.json');
  if (!fs.existsSync(p)) return [`${p} 없음`];
  return validatePitch(JSON.parse(fs.readFileSync(p, 'utf8')), loadCtx(dir, date));
}

function main() {
  const [dir, ...rest] = process.argv.slice(2);
  if (!dir) {
    console.error('usage: pitch.mjs <projectDir> [--date YYYY-MM-DD]');
    process.exit(64);
  }
  const di = rest.indexOf('--date');
  const date = di >= 0 ? rest[di + 1] : new Date().toLocaleDateString('sv-SE');
  const pp = path.join(dir, '.fde', 'pitch.json');
  if (!fs.existsSync(pp)) {
    console.error(`${pp} 없음 — fde-pitch 스킬로 먼저 작성`);
    process.exit(1);
  }
  const p = JSON.parse(fs.readFileSync(pp, 'utf8'));
  const ctx = loadCtx(dir, date);
  const errors = validatePitch(p, ctx);
  if (errors.length) {
    console.error(`[PT 검증 실패] ${errors.length}건:`);
    for (const x of errors) console.error(`  - ${x}`);
    process.exit(1);
  }
  fs.mkdirSync(path.join(dir, 'pitch'), { recursive: true });
  fs.writeFileSync(path.join(dir, 'pitch', 'index.html'), renderSlides(p, ctx));
  fs.writeFileSync(path.join(dir, 'pitch', 'memo.html'), renderMemo(p, ctx));
  console.log(`렌더 완료: ${path.join(dir, 'pitch', 'index.html')} · ${path.join(dir, 'pitch', 'memo.html')}`);
}

if (import.meta.url === `file://${process.argv[1]}`) main();
