#!/usr/bin/env node
// FDE 산출물 JSON → 자립형 HTML 렌더러. 모델은 JSON만 쓰고, 모양은 항상 이 파일이 정한다.
//
//   node render.mjs brief   <brief.json>   <out.html>
//   node render.mjs checkin <checkin.json> <out.html> [--brief <brief.json>]
//   node render.mjs checkout <checkout.json> <out.html> --checkin <checkin.json> [--decisions <decisions.json>] [--dir <projectDir>]
//
// 검증 실패(필수 칸 누락·참조 불일치·길이 초과) 시 exit 1 + 고칠 목록을 stderr 로 낸다.
// 체크인은 "짧고 간소하게"가 규칙이므로 문장 길이 초과도 실패로 처리한다.

import fs from 'node:fs';

export const CHECKIN_MAX = 50; // 체크인 한 칸 최대 글자 수 (memo 제외)
export const SOURCE_STATUS = ['확인', '접근 가능', '미확인'];
export const VERDICTS = ['원본 일치', '원본과 다름', '원본 없음'];
export const CHECKOUT_MAX = 80; // 체크아웃 서술 칸 최대 글자 수 (원래 약속 사본·증거 경로 제외)
export const RESULT_STATUS = ['충족', '부분', '미충족'];
export const ACCEPTANCE = ['수용', '제안 상태', '응답 없음', '반려'];
export const EVIDENCE_KINDS = ['file', 'test', 'url', 'screen', 'command'];

// ---------- 공통 ----------
const esc = (s) =>
  String(s ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
// `코드` 표기를 <code> 로만 바꾼다(그 외 마크업 불허).
const inline = (s) => esc(s).replace(/`([^`]+)`/g, '<code>$1</code>');
const list = (arr, f) => (arr ?? []).map(f).join('');

function need(errors, obj, keys, where) {
  for (const k of keys) {
    const v = obj?.[k];
    const empty = v == null || (typeof v === 'string' && !v.trim()) || (Array.isArray(v) && !v.length);
    if (empty) errors.push(`${where}.${k} 비어 있음`);
  }
}

const CSS = `
:root{--bg:#f7f6f3;--panel:#fff;--ink:#1d1d1f;--sub:#5b5b63;--line:#e4e2dc;--accent:#2d5bd7;--accent-soft:#e8eefc;
--ok:#1f7a4d;--ok-soft:#e3f3ea;--warn:#a5560b;--warn-soft:#fbefdf;--bad:#b42318;--bad-soft:#fde8e6;--mono:ui-monospace,SFMono-Regular,Menlo,monospace}
@media (prefers-color-scheme:dark){:root:not([data-theme=light]){--bg:#141416;--panel:#1d1d20;--ink:#ececf0;--sub:#a1a1aa;--line:#2e2e33;
--accent:#8aa8ff;--accent-soft:#1f2740;--ok:#5fd29a;--ok-soft:#163026;--warn:#f0b061;--warn-soft:#33260f;--bad:#ff8a80;--bad-soft:#3a1715}}
:root[data-theme=dark]{--bg:#141416;--panel:#1d1d20;--ink:#ececf0;--sub:#a1a1aa;--line:#2e2e33;--accent:#8aa8ff;--accent-soft:#1f2740;
--ok:#5fd29a;--ok-soft:#163026;--warn:#f0b061;--warn-soft:#33260f;--bad:#ff8a80;--bad-soft:#3a1715}
*{box-sizing:border-box}html{-webkit-text-size-adjust:100%}
body{margin:0;background:var(--bg);color:var(--ink);font:15px/1.65 "Pretendard","Apple SD Gothic Neo","Noto Sans KR",system-ui,sans-serif;word-break:keep-all}
.wrap{max-width:980px;margin:0 auto;padding:32px 16px 80px}
header.top{margin-bottom:28px}.eyebrow{font:600 12px/1 var(--mono);letter-spacing:.08em;color:var(--accent);text-transform:uppercase}
h1{font-size:26px;line-height:1.35;margin:10px 0 8px}h2{font-size:18px;margin:0 0 14px;display:flex;gap:10px;align-items:baseline}
h2 .n{font:600 12px var(--mono);color:var(--sub)}h3{font-size:15px;margin:0 0 6px}
.lede{font-size:17px;color:var(--sub);margin:0}
section{background:var(--panel);border:1px solid var(--line);border-radius:14px;padding:22px;margin:16px 0}
.grid{display:grid;gap:12px;grid-template-columns:repeat(auto-fit,minmax(240px,1fr))}
.card{border:1px solid var(--line);border-radius:10px;padding:14px;background:var(--bg)}
.tag{display:inline-block;font-size:12px;padding:2px 8px;border-radius:99px;background:var(--accent-soft);color:var(--accent);margin:0 6px 6px 0}
.pill{display:inline-block;font:600 11px/1.6 var(--mono);padding:1px 7px;border-radius:6px;white-space:nowrap}
.ok{background:var(--ok-soft);color:var(--ok)}.warn{background:var(--warn-soft);color:var(--warn)}.bad{background:var(--bad-soft);color:var(--bad)}
.muted{color:var(--sub)}code{font:13px var(--mono);background:var(--accent-soft);color:var(--accent);padding:1px 5px;border-radius:5px}
table{width:100%;border-collapse:collapse;font-size:14px}th,td{text-align:left;vertical-align:top;padding:9px 10px;border-bottom:1px solid var(--line)}
th{font-size:12px;color:var(--sub);font-weight:600}.tbl{overflow-x:auto}
.flow{display:flex;flex-wrap:wrap;gap:8px;align-items:stretch}.flow .step{flex:1 1 150px;border:1px solid var(--line);border-radius:10px;padding:10px 12px;background:var(--bg);position:relative}
.flow .step b{display:block}.flow .step span{font-size:13px;color:var(--sub)}
.story p{margin:0 0 10px}.story .k{font-weight:700;color:var(--accent);margin-right:6px}
ul.clean{margin:0;padding-left:18px}ul.clean li{margin:4px 0}
.vs{display:grid;grid-template-columns:1fr 1fr;gap:10px}.vs>div{border-radius:10px;padding:12px}.vs .b{background:var(--bad-soft)}.vs .g{background:var(--ok-soft)}
details{border:1px dashed var(--warn);border-radius:10px;padding:12px 14px;background:var(--warn-soft)}summary{cursor:pointer;font-weight:600;color:var(--warn)}
nav.toc{display:flex;flex-wrap:wrap;gap:6px;margin-top:14px}nav.toc a{font-size:13px;color:var(--sub);text-decoration:none;border:1px solid var(--line);border-radius:99px;padding:3px 10px;background:var(--panel)}
.promise{font-size:20px;font-weight:700;line-height:1.45;margin:6px 0 0}
.kv{display:grid;grid-template-columns:110px 1fr;gap:6px 14px;font-size:15px}.kv dt{color:var(--sub)}.kv dd{margin:0}
footer{margin-top:30px;font-size:12px;color:var(--sub)}
@media (max-width:600px){h1{font-size:22px}.vs{grid-template-columns:1fr}.kv{grid-template-columns:1fr}.kv dt{margin-top:6px}}
@media print{body{background:#fff}section{break-inside:avoid}}
`;

const page = (title, body) => `<!doctype html>
<html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)}</title><style>${CSS}</style></head>
<body><div class="wrap">${body}</div></body></html>
`;

const statusPill = (s) => {
  const cls = s === '확인' ? 'ok' : s === '접근 가능' ? 'warn' : 'bad';
  return `<span class="pill ${cls}">${esc(s)}</span>`;
};

// ---------- brief ----------
export function validateBrief(b) {
  const e = [];
  if (b?.schema !== 'fde-brief/1') e.push(`schema 는 'fde-brief/1' 이어야 함`);
  need(e, b, ['meta', 'story', 'glossary', 'evidence', 'modules', 'dod', 'sources', 'decision', 'openQuestions'], 'brief');
  need(e, b?.meta, ['practiceId', 'company', 'title', 'oneLiner'], 'meta');
  if (b?.meta?.practiceId && !/^\d{5}$/.test(b.meta.practiceId)) e.push('meta.practiceId 는 5자리 숫자 문자열');
  need(e, b?.story, ['situation', 'problem', 'goal', 'whyHard'], 'story');
  const ids = new Set((b?.evidence ?? []).map((x) => x.id));
  (b?.evidence ?? []).forEach((x, i) => need(e, x, ['id', 'fact', 'source'], `evidence[${i}]`));
  (b?.modules ?? []).forEach((m, i) => {
    need(e, m, ['no', 'name', 'plain', 'logic'], `modules[${i}]`);
    for (const id of m.evidenceIds ?? []) if (!ids.has(id)) e.push(`modules[${i}].evidenceIds 에 없는 자료번호 ${id}`);
  });
  (b?.dod ?? []).forEach((d, i) => need(e, d, ['no', 'text', 'howToCheck'], `dod[${i}]`));
  (b?.sources ?? []).forEach((s, i) => {
    need(e, s, ['kind', 'label', 'location', 'status', 'whyRead'], `sources[${i}]`);
    if (s.status && !SOURCE_STATUS.includes(s.status)) e.push(`sources[${i}].status 는 ${SOURCE_STATUS.join('|')}`);
  });
  need(e, b?.decision, ['question', 'options'], 'decision');
  (b?.openQuestions ?? []).forEach((q, i) => need(e, q, ['q', 'whyNow', 'hold'], `openQuestions[${i}]`));

  // 원본 대조 (원천 자료를 실제로 읽었을 때만). '확인' 자료가 하나라도 있으면 근거마다 대조 결과가 있어야 한다.
  const readAny = (b?.sources ?? []).some((s) => s.status === '확인');
  (b?.evidence ?? []).forEach((x, i) => {
    if (x.verdict == null) {
      if (readAny) e.push(`evidence[${i}].verdict 없음 — 원천 자료를 읽었으면 근거마다 원본 대조 결과를 남길 것`);
      return;
    }
    if (!VERDICTS.includes(x.verdict)) e.push(`evidence[${i}].verdict 는 ${VERDICTS.join('|')}`);
    if (x.verdict !== '원본 없음' && !(x.refs ?? []).length) e.push(`evidence[${i}].refs 없음 — 원본 어디서 확인했나(file·loc)`);
    (x.refs ?? []).forEach((r, j) => need(e, r, ['file', 'loc'], `evidence[${i}].refs[${j}]`));
  });
  (b?.conflicts ?? []).forEach((c, i) => need(e, c, ['topic', 'mdSays', 'sourceSays', 'file', 'loc', 'impact'], `conflicts[${i}]`));
  (b?.findings ?? []).forEach((f, i) => need(e, f, ['finding', 'file', 'loc', 'why'], `findings[${i}]`));
  for (const k of ['conflicts', 'findings']) {
    if ((b?.[k] ?? []).length && !readAny) e.push(`${k} 가 있는데 '확인' 원천 자료가 없음 — 읽은 자료만 근거로 쓸 것`);
  }
  return e;
}

export function renderBrief(b) {
  const m = b.meta;
  const toc = [
    ['story', '무슨 일'], ['terms', '용어'], ['flow', '흐름'], ['modules', '만들 것'], ['dod', '완료 기준'],
    ['evidence', '근거 자료'], ['decision', '판단 갈림길'], ['traps', '함정'], ['sources', '원천 자료'],
    ['questions', '고객 질문'],
  ];
  const sec = (id, n, title, inner) => `<section id="${id}"><h2><span class="n">${n}</span>${esc(title)}</h2>${inner}</section>`;
  const hasVerdict = (b.evidence ?? []).some((x) => x.verdict);
  const verdictPill = (v) => `<span class="pill ${v === '원본 일치' ? 'ok' : v === '원본과 다름' ? 'warn' : 'bad'}">${esc(v)}</span>`;
  const shortFile = (f) => String(f).split('/').slice(-2).join('/');
  if (b.conflicts?.length || b.findings?.length) toc.splice(6, 0, ['original', '원본 대조']);

  const body = `
<header class="top">
  <div class="eyebrow">실습 ${esc(m.practiceId)} · ${esc(m.company)} · 한눈 요약</div>
  <h1>${inline(m.title)}</h1>
  <p class="lede">${inline(m.oneLiner)}</p>
  <div style="margin-top:12px">${list(m.tags, (t) => `<span class="tag">${esc(t)}</span>`)}</div>
  <nav class="toc">${toc.map(([id, t]) => `<a href="#${id}">${t}</a>`).join('')}</nav>
</header>

${sec('story', '01', '무슨 일이 벌어졌나', `<div class="story">
  <p><span class="k">상황</span>${inline(b.story.situation)}</p>
  <p><span class="k">문제</span>${inline(b.story.problem)}</p>
  <p><span class="k">목표</span>${inline(b.story.goal)}</p>
  <h3 style="margin-top:14px">왜 어려운가</h3><ul class="clean">${list(b.story.whyHard, (x) => `<li>${inline(x)}</li>`)}</ul></div>`)}

${sec('terms', '02', '먼저 알아둘 용어', `<div class="grid">${list(b.glossary, (g) => `<div class="card"><h3>${esc(g.term)}</h3><div>${inline(g.plain)}</div>${g.example ? `<div class="muted" style="font-size:13px;margin-top:6px">예) ${inline(g.example)}</div>` : ''}</div>`)}</div>`)}

${b.flow?.length ? sec('flow', '03', '데이터가 흐르는 길', `<div class="flow">${list(b.flow, (f, i) => `<div class="step"><span class="pill ok">${i + 1}</span> <b>${esc(f.step)}</b><span>${inline(f.note)}</span></div>`)}</div>`) : ''}

${sec('modules', '04', '만들어야 할 것 (모듈)', `<div class="tbl"><table><thead><tr><th>#</th><th>모듈</th><th>쉬운 말로</th><th>지켜야 할 로직</th><th>근거</th></tr></thead><tbody>
${list(b.modules, (x) => `<tr><td>${esc(x.no)}</td><td><b>${inline(x.name)}</b></td><td>${inline(x.plain)}</td><td>${inline(x.logic)}${x.checks?.length ? `<ul class="clean muted">${list(x.checks, (c) => `<li>${inline(c)}</li>`)}</ul>` : ''}</td><td>${list(x.evidenceIds, (id) => `<a class="tag" href="#ev-${esc(id)}">${esc(id)}</a>`)}</td></tr>`)}
</tbody></table></div>`)}

${sec('dod', '05', '완료 기준 (이걸 보여줘야 끝)', `<div class="tbl"><table><thead><tr><th>#</th><th>기준</th><th>어떻게 확인하나</th></tr></thead><tbody>
${list(b.dod, (d) => `<tr><td>${esc(d.no)}</td><td>${inline(d.text)}</td><td>${inline(d.howToCheck)}</td></tr>`)}</tbody></table></div>
${b.deliverables?.length ? `<h3 style="margin-top:16px">제출 폴더</h3><div class="tbl"><table><tbody>${list(b.deliverables, (d) => `<tr><td><code>${esc(d.path)}</code></td><td>${inline(d.what)}</td></tr>`)}</tbody></table></div>` : ''}
${b.schedule?.length ? `<h3 style="margin-top:16px">어느 날 무엇을</h3><div class="tbl"><table><thead><tr><th>날</th><th>역할</th><th>남길 것</th></tr></thead><tbody>${list(b.schedule, (s) => `<tr><td><b>${esc(s.day)}</b><div class="muted" style="font-size:12px">${esc(s.lectures ?? '')}</div></td><td>${inline(s.role)}</td><td>${inline(s.output)}</td></tr>`)}</tbody></table></div>` : ''}`)}

${sec('evidence', '06', '근거 자료 (인터뷰·회의에서 확인된 사실)', `<div class="tbl"><table><thead><tr><th>번호</th><th>확인된 사실</th><th>출처</th><th>구현 시 주의</th>${hasVerdict ? '<th>원본 대조</th>' : ''}</tr></thead><tbody>
${list(b.evidence, (x) => `<tr id="ev-${esc(x.id)}"><td><code>${esc(x.id)}</code></td><td>${inline(x.fact)}</td><td class="muted">${inline(x.source)}</td><td>${inline(x.caution)}</td>${hasVerdict ? `<td>${verdictPill(x.verdict)}${list(x.refs, (r) => `<div class="muted" style="font-size:12px;margin-top:4px"><code>${esc(shortFile(r.file))}</code> ${esc(r.loc)}${r.note ? ` — ${inline(r.note)}` : ''}</div>`)}</td>` : ''}</tr>`)}</tbody></table></div>`)}

${b.conflicts?.length || b.findings?.length ? sec('original', '06+', '원본을 읽고 알게 된 것', `
${b.conflicts?.length ? `<h3>요약(실습 문서)과 원본이 다른 곳</h3><div class="tbl"><table><thead><tr><th>주제</th><th>실습 문서</th><th>원본</th><th>영향</th></tr></thead><tbody>${list(b.conflicts, (c) => `<tr><td><b>${inline(c.topic)}</b></td><td>${inline(c.mdSays)}</td><td>${inline(c.sourceSays)}<div class="muted" style="font-size:12px"><code>${esc(shortFile(c.file))}</code> ${esc(c.loc)}</div></td><td>${inline(c.impact)}</td></tr>`)}</tbody></table></div>` : ''}
${b.findings?.length ? `<h3 style="margin-top:16px">실습 문서에 없고 원본에만 있는 사실</h3><div class="tbl"><table><thead><tr><th>사실</th><th>왜 중요한가</th><th>위치</th></tr></thead><tbody>${list(b.findings, (f) => `<tr><td>${inline(f.finding)}</td><td>${inline(f.why)}</td><td class="muted" style="font-size:12px"><code>${esc(shortFile(f.file))}</code> ${esc(f.loc)}</td></tr>`)}</tbody></table></div>` : ''}`) : ''}

${sec('decision', '07', '답을 고르기 전에 부딪힐 질문', `<p style="font-weight:600;margin-top:0">${inline(b.decision.question)}</p>
<div class="grid">${list(b.decision.options, (o, i) => `<div class="card"><h3>${String.fromCharCode(65 + i)}. ${inline(o.label)}</h3><div><span class="pill ok">얻는 것</span> ${inline(o.gain)}</div><div style="margin-top:6px"><span class="pill bad">감수</span> ${inline(o.cost)}</div></div>`)}</div>
${b.decision.note ? `<p class="muted" style="margin-bottom:0">${inline(b.decision.note)}</p>` : ''}
${b.instructorQuestion ? `<div class="card" style="margin-top:14px"><h3>강사의 첫 질문</h3>${inline(b.instructorQuestion)}</div>` : ''}`)}

${b.traps?.length ? sec('traps', '08', '흔한 함정 → 이렇게 해야', list(b.traps, (t) => `<div class="vs" style="margin-bottom:8px"><div class="b"><span class="pill bad">부족</span> ${inline(t.bad)}</div><div class="g"><span class="pill ok">근거로 남길 것</span> ${inline(t.good)}</div></div>`)) : ''}

${sec('sources', '09', '원천 자료와 접근 상태', `<div class="tbl"><table><thead><tr><th>상태</th><th>자료</th><th>위치</th><th>열면 무엇을 확인하나</th></tr></thead><tbody>
${list(b.sources, (s) => `<tr><td>${statusPill(s.status)}</td><td><b>${inline(s.label)}</b><div class="muted" style="font-size:12px">${esc(s.kind)}</div></td><td><code>${esc(s.location)}</code></td><td>${inline(s.whyRead)}</td></tr>`)}</tbody></table></div>
${b.dataRequests?.length ? `<h3 style="margin-top:16px">자료 요청 목록</h3><div class="tbl"><table><thead><tr><th>요청</th><th>왜</th><th>없으면 막히는 것</th></tr></thead><tbody>${list(b.dataRequests, (r) => `<tr><td>${inline(r.what)}</td><td>${inline(r.why)}</td><td>${inline(r.blocks)}</td></tr>`)}</tbody></table></div>` : ''}`)}

${sec('questions', '10', '고객·다음 담당자에게 물을 것', `<div class="tbl"><table><thead><tr><th>질문</th><th>왜 지금</th><th>답 전까지 보류(Hold)</th></tr></thead><tbody>
${list(b.openQuestions, (q) => `<tr><td><b>${inline(q.q)}</b></td><td>${inline(q.whyNow)}</td><td><span class="pill warn">Hold</span> ${inline(q.hold)}</td></tr>`)}</tbody></table></div>`)}

${b.activities?.length ? sec('activities', '11', '판단을 깊게 만드는 활동', `<div class="grid">${list(b.activities, (a) => `<div class="card"><h3>${inline(a.title)}</h3>${inline(a.do)}</div>`)}</div>`) : ''}

${b.later ? `<section><details><summary>스포일러 — 1차 버전 커밋·배포 후에 여세요</summary><p>${inline(b.later.summary)}</p><p><b>변경 과제:</b> ${inline(b.later.task)}</p></details></section>` : ''}

<footer>원본: <code>.fde/source.md</code> · 생성 ${esc(m.generatedAt ?? '')} · '확인' 자료만 원본 대조에 쓰였고, '미확인' 자료는 반영되지 않았습니다.</footer>`;
  return page(`${m.practiceId} 요약`, body);
}

// ---------- checkin ----------
export function validateCheckin(c, brief) {
  const e = [];
  if (c?.schema !== 'fde-checkin/1') e.push(`schema 는 'fde-checkin/1' 이어야 함`);
  need(e, c, ['practiceId', 'date', 'memo', 'promise', 'receiver', 'use', 'deadline', 'done', 'first', 'hold', 'risks'], 'checkin');
  if (c?.date && !/^\d{4}-\d{2}-\d{2}$/.test(c.date)) e.push('date 는 YYYY-MM-DD');
  need(e, c?.first, ['item', 'why'], 'first');
  (c?.hold ?? []).forEach((h, i) => need(e, h, ['item', 'reason', 'until'], `hold[${i}]`));
  (c?.risks ?? []).forEach((r, i) => need(e, r, ['if', 'then'], `risks[${i}]`));
  (c?.assumptions ?? []).forEach((a, i) => {
    if (!['확인', '미확인'].includes(a.status)) e.push(`assumptions[${i}].status 는 확인|미확인`);
  });
  // 완료 조건은 "확인 가능한" 형태여야 한다: 활동 동사로 끝나면 거절.
  (c?.done ?? []).forEach((d, i) => {
    if (/(하기|진행|검토|분석|조사|공부|파악)$/.test(String(d).trim())) e.push(`done[${i}] "${d}" 는 활동이다 — 확인 가능한 결과로 바꿀 것`);
  });
  if (brief) {
    const ids = new Set((brief.evidence ?? []).map((x) => x.id));
    (c?.today ?? []).forEach((t, i) => {
      for (const id of t.evidenceIds ?? []) if (!ids.has(id)) e.push(`today[${i}] 에 요약에 없는 자료번호 ${id}`);
    });
    if (c?.practiceId && brief.meta?.practiceId !== c.practiceId) e.push('practiceId 가 요약과 다름');
  }
  // 길이 규칙 (memo 는 원문 보존이므로 제외)
  const walk = (v, p) => {
    if (typeof v === 'string') {
      if (!p.startsWith('memo') && [...v].length > CHECKIN_MAX) e.push(`${p} ${[...v].length}자 > ${CHECKIN_MAX}자 — 줄일 것: "${v}"`);
    } else if (Array.isArray(v)) v.forEach((x, i) => walk(x, `${p}[${i}]`));
    else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) walk(x, p ? `${p}.${k}` : k);
  };
  walk({ ...c, schema: undefined }, '');
  return e;
}

export function renderCheckin(c) {
  const row = (cls, label, inner) => `<tr><td><span class="pill ${cls}">${label}</span></td><td>${inner}</td></tr>`;
  const body = `
<header class="top">
  <div class="eyebrow">체크인 · 실습 ${esc(c.practiceId)}${c.day ? ` · ${esc(c.day)}` : ''} · ${esc(c.date)}</div>
  <p class="promise">${inline(c.promise)}</p>
</header>

<section><h2><span class="n">01</span>약속</h2>
<dl class="kv">
  <dt>받을 사람</dt><dd>${inline(c.receiver)}</dd>
  <dt>받으면 할 수 있는 일</dt><dd>${inline(c.use)}</dd>
  <dt>기한</dt><dd><b>${inline(c.deadline)}</b></dd>
  <dt>가장 먼저</dt><dd>${inline(c.first.item)} <span class="muted">— ${inline(c.first.why)}</span></dd>
</dl></section>

<section><h2><span class="n">02</span>완료 조건</h2>
<ul class="clean">${list(c.done, (d) => `<li>☐ ${inline(d)}</li>`)}</ul></section>

${c.today?.length ? `<section><h2><span class="n">03</span>오늘 할 것</h2><div class="tbl"><table><tbody>${list(c.today, (t) => `<tr><td>${inline(t.item)}</td><td style="width:1%;white-space:nowrap">${list(t.evidenceIds, (id) => `<span class="tag">${esc(id)}</span>`)}</td></tr>`)}</tbody></table></div></section>` : ''}

<section><h2><span class="n">04</span>범위 밖 · 보류</h2><div class="tbl"><table><tbody>
${list(c.hold, (h) => row('warn', 'Hold', `${inline(h.item)} <span class="muted">— ${inline(h.reason)} · 풀리는 조건: ${inline(h.until)}</span>`))}
${list(c.notToday, (n) => row('bad', '안 함', `${inline(n.item)} <span class="muted">— ${inline(n.why)}</span>`))}
</tbody></table></div></section>

<section><h2><span class="n">05</span>위험 · 가정</h2><div class="tbl"><table><tbody>
${list(c.risks, (r) => row('bad', '만약', `${inline(r.if)} → <b>${inline(r.then)}</b>${r.decideBy ? ` <span class="muted">(결정 ${inline(r.decideBy)})</span>` : ''}`))}
${list(c.assumptions, (a) => row(a.status === '확인' ? 'ok' : 'warn', esc(a.status), inline(a.text)))}
</tbody></table></div></section>

${c.support?.length || c.plan?.length ? `<section><h2><span class="n">06</span>지원 · 시간</h2><div class="grid">
${c.support?.length ? `<div class="card"><h3>필요한 지원</h3><ul class="clean">${list(c.support, (s) => `<li>${inline(s.need)} <span class="muted">← ${inline(s.from)}${s.by ? ` · ${inline(s.by)}` : ''}</span></li>`)}</ul></div>` : ''}
${c.plan?.length ? `<div class="card"><h3>시간 계획</h3><ul class="clean">${list(c.plan, (p) => `<li><code>${esc(p.time)}</code> ${inline(p.work)}</li>`)}</ul></div>` : ''}
</div></section>` : ''}

<section><details><summary>원래 메모 (수정 전 그대로)</summary><p style="white-space:pre-wrap">${esc(c.memo)}</p></details></section>
<footer>이 약속은 저녁 체크아웃에서 그대로 대조합니다. 바꿀 때는 지우지 말고 체크아웃에 재합의로 남깁니다.</footer>`;
  return page(`체크인 ${c.date}`, body);
}


// ---------- checkout ----------
// 원칙: 원래 약속은 지우지 않는다 · 완료 조건마다 결과 링크 · 제출/수용/사용 분리(침묵은 수용이 아니다)
//       · 미충족이면 마감 전 재합의(원래 약속·영향·선택지·추천·결정 기한) · AI 완료 선언은 실제 결과와 대조
//       · 새로 안 사실은 "달라진 다음 판단"과 짝 · 임시 결정은 숨기지 않는다.
const SILENCE = /(응답\s*없|무응답|침묵|읽음|확인\s*안)/;

export function provisionalIds(decisions) {
  return (decisions?.decisions ?? []).filter((d) => d.status === 'provisional').map((d) => d.id);
}

export function validateCheckout(c, checkin, decisions) {
  const e = [];
  if (c?.schema !== 'fde-checkout/1') e.push(`schema 는 'fde-checkout/1' 이어야 함`);
  need(e, c, ['practiceId', 'date', 'endTime', 'promise', 'results', 'delivery', 'learned'], 'checkout');
  if (c?.date && !/^\d{4}-\d{2}-\d{2}$/.test(c.date)) e.push('date 는 YYYY-MM-DD');
  if (c?.endTime && !/^\d{2}:\d{2}$/.test(c.endTime)) e.push('endTime 은 실제 종료 시각 HH:MM');

  if (!checkin) e.push('체크인 없이 체크아웃을 쓸 수 없음 — --checkin 필요');
  else {
    if (checkin.date !== c?.date) e.push(`체크인 날짜(${checkin.date})와 체크아웃 날짜(${c?.date})가 다름`);
    if (c?.promise !== checkin.promise) e.push('promise 는 체크인 약속을 한 글자도 바꾸지 않고 옮길 것 (원래 약속 보존)');
    const want = checkin.done ?? [];
    const got = (c?.results ?? []).map((r) => r.done);
    want.forEach((d) => {
      const n = got.filter((g) => g === d).length;
      if (n === 0) e.push(`완료 조건 "${d}" 의 결과가 없음 — 못 했어도 '미충족' 으로 남길 것`);
      if (n > 1) e.push(`완료 조건 "${d}" 가 ${n}번 나옴`);
    });
    got.forEach((g) => {
      if (!want.includes(g)) e.push(`"${g}" 는 아침 약속에 없던 완료 조건 — 바뀐 약속은 renegotiation 으로`);
    });
  }

  (c?.results ?? []).forEach((r, i) => {
    if (!RESULT_STATUS.includes(r.status)) e.push(`results[${i}].status 는 ${RESULT_STATUS.join('|')}`);
    if (r.status !== '미충족' && !(r.evidence ?? []).length) e.push(`results[${i}] "${r.done}" 증거 없음 — 확인할 결과 링크(파일·테스트·화면)를 붙일 것`);
    if (r.status !== '충족' && !String(r.gap ?? '').trim()) e.push(`results[${i}] 무엇이 모자란지(gap) 없음`);
    (r.evidence ?? []).forEach((v, j) => {
      need(e, v, ['kind', 'ref'], `results[${i}].evidence[${j}]`);
      if (v.kind && !EVIDENCE_KINDS.includes(v.kind)) e.push(`results[${i}].evidence[${j}].kind 는 ${EVIDENCE_KINDS.join('|')}`);
    });
  });

  const dl = c?.delivery ?? {};
  need(e, dl, ['submittedTo', 'acceptance'], 'delivery');
  if (dl.acceptance && !ACCEPTANCE.includes(dl.acceptance)) e.push(`delivery.acceptance 는 ${ACCEPTANCE.join('|')}`);
  if (dl.acceptance === '수용') {
    if (!String(dl.acceptedBy ?? '').trim() || !String(dl.acceptanceEvidence ?? '').trim()) e.push('수용으로 쓰려면 acceptedBy 와 acceptanceEvidence(받은 사람의 실제 답) 필요');
    else if (SILENCE.test(dl.acceptanceEvidence)) e.push('응답이 없는 것은 수용이 아님 — acceptance 를 "응답 없음" 으로');
  }
  if (dl.acceptance !== '수용' && dl.used === '사용됨') e.push('수용되지 않은 결과를 "사용됨" 으로 쓸 수 없음');

  const short = (c?.results ?? []).some((r) => r.status !== '충족');
  const rn = c?.renegotiation;
  if (short && !rn) e.push('미충족·부분 결과가 있으면 renegotiation(재합의) 필요 — 원래 약속·영향·선택지·추천·결정 기한');
  if (rn) {
    need(e, rn, ['original', 'impact', 'options', 'recommend', 'decideBy', 'state'], 'renegotiation');
    if (checkin && rn.original !== checkin.promise) e.push('renegotiation.original 은 체크인 약속 원문 그대로');
    if ((rn.options ?? []).length < 2) e.push('renegotiation.options 는 2개 이상 (유지·축소·연기·중단 중)');
    if (rn.state && !['제안', '합의'].includes(rn.state)) e.push('renegotiation.state 는 제안|합의 — 받는 사람이 동의하기 전까지는 제안');
    if (rn.state === '합의' && !String(rn.agreedBy ?? '').trim()) e.push('합의로 쓰려면 agreedBy 필요');
  }

  (c?.aiClaims ?? []).forEach((a, i) => {
    need(e, a, ['claim', 'actual'], `aiClaims[${i}]`);
    if (typeof a.match !== 'boolean') e.push(`aiClaims[${i}].match 는 true|false`);
    if (a.match === false && !String(a.fix ?? '').trim()) e.push(`aiClaims[${i}] 선언과 실제가 다른데 고친 경계·관찰(fix) 없음`);
  });

  const prov = provisionalIds(decisions);
  const shown = new Set((c?.provisional ?? []).map((p) => p.id));
  for (const id of prov) if (!shown.has(id)) e.push(`임시 결정 ${id} 가 체크아웃에 없음 — 임시 결정은 숨기지 않는다`);

  (c?.learned ?? []).forEach((l, i) => need(e, l, ['fact', 'changes'], `learned[${i}]`));

  // 길이 규칙: 서술 칸만. 원래 약속 사본(promise·done·original)과 증거 경로(ref)는 제외.
  const SKIP = new Set(['promise', 'done', 'original', 'ref', 'schema']);
  const walk = (v, p, k) => {
    if (SKIP.has(k)) return;
    if (typeof v === 'string') {
      if ([...v].length > CHECKOUT_MAX) e.push(`${p} ${[...v].length}자 > ${CHECKOUT_MAX}자 — 줄일 것`);
    } else if (Array.isArray(v)) v.forEach((x, i) => walk(x, `${p}[${i}]`, k));
    else if (v && typeof v === 'object') for (const [kk, x] of Object.entries(v)) walk(x, p ? `${p}.${kk}` : kk, kk);
  };
  walk(c ?? {}, '', '');
  return e;
}

export function renderCheckout(c) {
  const mark = { 충족: ['ok', '☑'], 부분: ['warn', '◐'], 미충족: ['bad', '☐'] };
  const met = c.results.filter((r) => r.status === '충족').length;
  const accCls = c.delivery.acceptance === '수용' ? 'ok' : c.delivery.acceptance === '반려' ? 'bad' : 'warn';
  const ev = (v) => `<div class="muted" style="font-size:12px;margin-top:3px"><span class="pill ok">${esc(v.kind)}</span> <code>${esc(v.ref)}</code>${v.note ? ` — ${inline(v.note)}` : ''}</div>`;
  const body = `
<header class="top">
  <div class="eyebrow">체크아웃 · 실습 ${esc(c.practiceId)}${c.day ? ` · ${esc(c.day)}` : ''} · ${esc(c.date)} · 종료 ${esc(c.endTime)}</div>
  <p class="muted" style="margin:10px 0 0">아침 약속</p>
  <p class="promise">${inline(c.promise)}</p>
  <div style="margin-top:12px"><span class="tag">완료 조건 ${met}/${c.results.length} 충족</span></div>
</header>

${c.provisional?.length ? `<section style="border-color:var(--warn)"><h2><span class="n">!</span>임시 결정 위에서 한 일</h2><div class="tbl"><table><tbody>${list(c.provisional, (p) => `<tr><td><span class="pill warn">${esc(p.id)}</span></td><td>${inline(p.assumeNow)}<div class="muted" style="font-size:13px">확정 조건: ${inline(p.unblockBy)}</div></td></tr>`)}</tbody></table></div></section>` : ''}

<section><h2><span class="n">01</span>완료 조건 대조</h2><div class="tbl"><table><thead><tr><th></th><th>아침에 정한 완료 조건</th><th>결과와 증거</th></tr></thead><tbody>
${list(c.results, (r) => `<tr><td><span class="pill ${mark[r.status][0]}">${mark[r.status][1]} ${esc(r.status)}</span></td><td>${inline(r.done)}</td><td>${r.gap ? `<div>${inline(r.gap)}</div>` : ''}${list(r.evidence, ev)}</td></tr>`)}
</tbody></table></div></section>

<section><h2><span class="n">02</span>전달 상태 — 제출 · 수용 · 사용은 다르다</h2>
<div class="grid">
  <div class="card"><h3>제출</h3>${inline(c.delivery.submittedTo)}${c.delivery.submittedAt ? ` <span class="muted">· ${esc(c.delivery.submittedAt)}</span>` : ''}</div>
  <div class="card"><h3>수용</h3><span class="pill ${accCls}">${esc(c.delivery.acceptance)}</span>${c.delivery.acceptedBy ? ` ${inline(c.delivery.acceptedBy)}` : ''}${c.delivery.acceptanceEvidence ? `<div class="muted" style="font-size:13px">${inline(c.delivery.acceptanceEvidence)}</div>` : ''}</div>
  <div class="card"><h3>사용</h3>${inline(c.delivery.used ?? '관찰 전')}</div>
</div></section>

${c.renegotiation ? `<section><h2><span class="n">03</span>재합의 <span class="pill ${c.renegotiation.state === '합의' ? 'ok' : 'warn'}">${esc(c.renegotiation.state)}</span></h2>
<dl class="kv">
  <dt>원래 약속</dt><dd><s class="muted">${inline(c.renegotiation.original)}</s></dd>
  <dt>영향</dt><dd>${inline(c.renegotiation.impact)}</dd>
  <dt>선택지</dt><dd><ul class="clean">${list(c.renegotiation.options, (o) => `<li><b>${inline(o.label ?? o)}</b>${o.effect ? ` — ${inline(o.effect)}` : ''}</li>`)}</ul></dd>
  <dt>추천</dt><dd><b>${inline(c.renegotiation.recommend)}</b></dd>
  <dt>결정 기한</dt><dd>${inline(c.renegotiation.decideBy)}${c.renegotiation.agreedBy ? ` · 합의: ${inline(c.renegotiation.agreedBy)}` : ''}</dd>
</dl></section>` : ''}

${c.aiClaims?.length ? `<section><h2><span class="n">04</span>AI 완료 선언 대조</h2><div class="tbl"><table><thead><tr><th></th><th>AI 가 말한 것</th><th>실제</th><th>고친 경계·관찰</th></tr></thead><tbody>
${list(c.aiClaims, (a) => `<tr><td><span class="pill ${a.match ? 'ok' : 'bad'}">${a.match ? '일치' : '불일치'}</span></td><td>${inline(a.claim)}</td><td>${inline(a.actual)}</td><td>${inline(a.fix ?? '')}</td></tr>`)}</tbody></table></div></section>` : ''}

<section><h2><span class="n">05</span>새로 안 것 → 달라진 다음 판단</h2><div class="tbl"><table><tbody>
${list(c.learned, (l) => `<tr><td>${inline(l.fact)}</td><td>→ <b>${inline(l.changes)}</b></td></tr>`)}</tbody></table></div>
${c.tomorrow ? `<div class="card" style="margin-top:12px"><h3>다음 첫 약속 후보</h3>${inline(c.tomorrow.first)} <span class="muted">— ${inline(c.tomorrow.why)}</span></div>` : ''}
${c.note ? `<p class="muted">${inline(c.note)}</p>` : ''}</section>
<footer>아침 약속은 고치지 않았습니다. 바뀐 내용은 재합의에만 있고, 받는 사람이 동의하기 전까지는 제안 상태입니다.</footer>`;
  return page(`체크아웃 ${c.date}`, body);
}

export { esc, inline, list, need, page, CSS };

// ---------- CLI ----------
const readJson = (p) => JSON.parse(fs.readFileSync(p, 'utf8'));
const optOf = (rest, k) => {
  const i = rest.indexOf(`--${k}`);
  return i >= 0 ? rest[i + 1] : null;
};

function main() {
  const [kind, inPath, outPath, ...rest] = process.argv.slice(2);
  if (!['brief', 'checkin', 'checkout'].includes(kind) || !inPath || !outPath) {
    console.error('usage: render.mjs <brief|checkin|checkout> <in.json> <out.html> [--brief b.json] [--checkin c.json --decisions d.json --dir projectDir]');
    process.exit(64);
  }
  const data = readJson(inPath);
  let errors;
  let html;
  if (kind === 'brief') {
    errors = validateBrief(data);
    if (!errors.length) html = renderBrief(data);
  } else if (kind === 'checkin') {
    const bp = optOf(rest, 'brief');
    errors = validateCheckin(data, bp ? readJson(bp) : null);
    if (!errors.length) html = renderCheckin(data);
  } else {
    const cp = optOf(rest, 'checkin');
    const dp = optOf(rest, 'decisions');
    errors = validateCheckout(data, cp ? readJson(cp) : null, dp && fs.existsSync(dp) ? readJson(dp) : null);
    const dir = optOf(rest, 'dir');
    if (dir) {
      // 파일·테스트 증거는 실제로 있어야 한다 (링크만 제출하고 끝내지 않는다).
      for (const r of data.results ?? []) for (const v of r.evidence ?? []) {
        if (v.kind === 'file' && !fs.existsSync(`${dir}/${String(v.ref).split('#')[0]}`)) errors.push(`증거 파일 없음: ${v.ref}`);
      }
    }
    if (!errors.length) html = renderCheckout(data);
  }
  if (errors.length) {
    console.error(`[검증 실패] ${errors.length}건 — JSON 을 고친 뒤 다시 렌더하세요:`);
    for (const x of errors) console.error(`  - ${x}`);
    process.exit(1);
  }
  fs.writeFileSync(outPath, html);
  console.log(`렌더 완료: ${outPath}`);
}

if (import.meta.url === `file://${process.argv[1]}`) main();
