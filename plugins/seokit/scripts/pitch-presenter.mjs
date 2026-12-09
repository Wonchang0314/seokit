// 발표자 화면 pitch/presenter.html (PT-15·17)
// 왼쪽: 덱(index.html?embed)을 액자에 품고 키를 넘긴다. "청중 화면 열기"(O)는 과제 이름의 창 하나를 다시 쓴다.
// 오른쪽: 대본 도우미 — 장을 넘기면 그 장 대본(말할 것·질문 대비·근거)이 올라오고, 바로 고치면 pitch.json 에 저장된다(PT-19, 0004).
// 질문은 pitch-serve.mjs 가 로그인된 claude CLI 로 대본 안에서만 답하고, 안 되면 이 페이지 안의 낱말 찾기로 대신한다.
import { buildDeck, scriptParts, plain, deckChannel, framesOf, brandOf, withBook } from './pitch.mjs';

const esc = (s) => String(s ?? '').replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');

// 화면(클릭 단계 포함)마다 한 줄. 같은 쪽의 화면은 같은 대본. key = 대본의 원천 위치(slides.N | notesFor.X), 없으면 고칠 수 없다
export function presenterBook(p, ctx) {
  ctx = withBook(p, ctx);
  const d = buildDeck(p, ctx);
  return d.body
    .flatMap((s, page) => {
      const sp = scriptParts(s, ctx);
      const one = { page, pages: d.body.length, title: plain(s.title), key: s.noteKey ?? null, say: sp.say, qa: [...sp.qa], basis: [...sp.basis] };
      return framesOf(s, ctx).map(() => one);
    })
    .map((x, n) => ({ n, ...x, qa: [...x.qa], basis: [...x.basis] }));
}

// 낱말 찾기 — Claude 없이 대본에서 질문과 낱말이 많이 겹치는 문장. 질문 대비를 앞세운다.
// 페이지 안에서도 같은 함수를 쓰므로(toString) 바깥 이름을 쓰지 않는다.
export function searchBook(book, q) {
  const STOP = /(은|는|이|가|을|를|에|에서|의|로|으로|와|과|도|만|요|까요|나요|어요|해요|인가요|이에요|예요|죠)$/;
  const ws = [...new Set(String(q).toLowerCase().split(/[\s,.?!·()→]+/).map((w) => w.replace(STOP, '')).filter((w) => w.length >= 2))];
  if (!ws.length) return [];
  const seen = new Set();
  const hits = [];
  for (const p of book) {
    if (seen.has(p.page)) continue;
    seen.add(p.page);
    for (const [kind, list] of [['질문 대비', p.qa], ['말할 것', [p.say]], ['근거', p.basis]]) {
      for (const text of list) {
        for (const s of String(text ?? '').split(/(?<=[.?!다요])\s+/).map((x) => x.trim()).filter(Boolean)) {
          const low = s.toLowerCase();
          const score = ws.reduce((a, w) => a + (low.includes(w) ? w.length : 0), 0);
          if (score >= 2) hits.push({ page: p.page, title: p.title, kind, s, ws, score: score + (kind === '질문 대비' ? 0.5 : 0) });
        }
      }
    }
  }
  return hits.sort((a, b) => b.score - a.score).slice(0, 4);
}

// ── 페이지 안에서 도는 코드 ───────────────────────────────────────────
function presenterApp(searchBook) {
  const cfg = JSON.parse(document.getElementById('pres').textContent);
  const book = cfg.book;
  const $ = (id) => document.getElementById(id);
  const frame = $('deck');
  const log = $('log');
  const NAV = ['ArrowRight', 'ArrowLeft', 'PageDown', 'PageUp', ' ', 'Home', 'End'];
  const talk = []; // Claude 와 주고받은 질문·답(앞 맥락)
  let cur = -1;
  let page = -1;

  const el = (tag, cls, text) => {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  };
  const push = (node) => {
    log.appendChild(node);
    log.scrollTop = log.scrollHeight;
  };
  const botMsg = (cls, who) => {
    const m = el('div', `msg bot ${cls}`);
    m.appendChild(el('span', 'who', who));
    const b = el('div', 'bubble');
    m.appendChild(b);
    return [m, b];
  };
  const pageOf = (pg) => book.filter((x) => x.page === pg);
  const firstScreen = (pg) => book.findIndex((x) => x.page === pg);
  const go = (pg) => frame.contentWindow?.postMessage({ type: 'deck-go', cur: firstScreen(pg) }, '*');

  function onState(m) {
    cur = m.cur;
    const x = book[cur];
    if (!x) return;
    $('where').textContent = `${x.page + 1} / ${x.pages} · ${x.title}`;
    const frames = pageOf(x.page);
    $('sub').textContent = frames.length > 1 ? `클릭 ${frames.indexOf(x) + 1} / ${frames.length}` : '';
    const nx = book.find((b) => b.page === x.page + 1);
    $('next').textContent = nx ? nx.title : '끝';
    if (x.page === page) return;
    page = x.page;
    log.querySelector('.bubble.wait')?.closest('.msg')?.remove();
    log.querySelectorAll('.msg.script.now').forEach((e) => e.classList.replace('now', 'old'));
    const [msg, b] = botMsg('script now', `${x.page + 1}장 · ${x.title}`);
    scriptBubble(b, x);
    push(msg);
  }

  // 대본 말풍선 = 고칠 수 있는 칸. 멈추고 0.6초 뒤 pitch.json 에 저장(pitch-serve 로 연 화면에서만)
  function scriptBubble(b, x) {
    b.dataset.page = String(x.page);
    if (!x.key) {
      b.appendChild(el('div', 'note', '앞 화면에서 이어지는 쪽입니다 — 이 쪽만의 대본은 없습니다.'));
      return;
    }
    const sayBox = el('textarea', 'edit');
    sayBox.value = x.say;
    sayBox.placeholder = '(말할 것이 없습니다 — 눌러서 쓰기)';
    sayBox.setAttribute('aria-label', `${x.page + 1}장 말할 것`);
    b.appendChild(sayBox);
    const prep = el('details', 'prep');
    const sum = el('summary', '', '');
    prep.appendChild(sum);
    const qaBox = el('textarea', 'edit');
    qaBox.value = x.qa.join('\n');
    qaBox.placeholder = '(질문 대비 없음 — 한 줄에 하나씩 쓰기)';
    qaBox.setAttribute('aria-label', `${x.page + 1}장 질문 대비`);
    prep.appendChild(qaBox);
    b.appendChild(prep);
    if (x.basis.length) {
      const bd = el('details', 'prep basis');
      bd.appendChild(el('summary', '', `근거 ${x.basis.length}개 · 렌더러가 채움`));
      x.basis.forEach((t) => bd.appendChild(el('div', '', `· ${t}`)));
      b.appendChild(bd);
    }
    const bar = el('div', 'editbar');
    const state = el('span', '', '눌러서 고치면 pitch.json 에 저장됩니다');
    bar.appendChild(state);
    b.appendChild(bar);
    const paintSum = () => (sum.textContent = `질문 대비 ${qaBox.value.split('\n').filter((l) => l.trim()).length}개 · 소리 내지 않음`);
    paintSum();

    let timer = 0;
    let chain = Promise.resolve();
    const lines = () => qaBox.value.split('\n').map((l) => l.replace(/^\s*[·\-]\s*/, '').trim()).filter(Boolean);
    async function save() {
      const now = pageOf(x.page)[0];
      const body = { key: x.key, before: { say: now.say, qa: now.qa }, say: sayBox.value, qa: lines() };
      if (body.say === body.before.say && JSON.stringify(body.qa) === JSON.stringify(body.before.qa)) return paint('저장됨');
      paint('저장 중…');
      try {
        const r = await fetch('/api/notes', { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
        const d = await r.json().catch(() => ({}));
        if (r.status === 409) throw new Error('다른 곳에서 대본이 바뀌었습니다 — 새로고침하세요');
        if (!r.ok) throw new Error(d.error || `응답 ${r.status}`);
        pageOf(x.page).forEach((y) => ((y.say = d.notes.say), (y.qa = d.notes.qa)));
        paint(`저장됨 ${new Date().toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit' })}${d.warning ? ` · ${d.warning}` : ''}`, !!d.warning);
        log.querySelectorAll(`.bubble[data-page="${x.page}"]`).forEach((o) => o !== b && o._fill?.());
      } catch (err) {
        const msg = err instanceof TypeError ? 'pitch-serve.mjs 로 연 화면에서만 고칠 수 있습니다' : String(err.message || err);
        paint(`저장 못 함 — ${msg.slice(0, 120)}`, true);
      }
    }
    function paint(t, bad) {
      state.textContent = t;
      state.className = bad ? 'bad' : '';
    }
    const changed = () => {
      paintSum();
      clearTimeout(timer);
      paint('고치는 중…');
      timer = setTimeout(() => (chain = chain.then(save)), 600);
    };
    sayBox.addEventListener('input', changed);
    qaBox.addEventListener('input', changed);
    b._fill = () => {
      const y = pageOf(x.page)[0];
      if (document.activeElement !== sayBox) sayBox.value = y.say;
      if (document.activeElement !== qaBox) qaBox.value = y.qa.join('\n');
      paintSum();
    };
  }

  function marked(text, ws) {
    const box = el('div');
    if (!ws.length) return (box.textContent = text), box;
    const re = new RegExp(`(${ws.map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})`, 'gi');
    text.split(re).forEach((part, i) => box.appendChild(i % 2 ? el('mark', '', part) : document.createTextNode(part)));
    return box;
  }
  function hitNode(pg, title, kind, body) {
    const h = el('div', 'hit');
    const src = el('div', 'src', `${pg + 1}장 · ${title} · ${kind}`);
    if (pg !== page) {
      const b = el('button', '', '이 장으로');
      b.type = 'button';
      b.addEventListener('click', () => go(pg));
      src.appendChild(b);
    }
    h.append(src, body);
    return h;
  }
  function hitsInto(box, q) {
    const hits = searchBook(book, q);
    if (!hits.length) box.appendChild(el('div', '', '대본에서 맞는 문장을 찾지 못했습니다.'));
    hits.forEach((h) => box.appendChild(hitNode(h.page, h.title, h.kind, marked(h.s, h.ws))));
  }
  const pages = () => book.filter((x, i) => i === firstScreen(x.page));

  function ask(q) {
    q = q.trim();
    if (!q) return;
    const me = el('div', 'msg me');
    me.append(el('span', 'who', '나'), el('div', 'bubble', q));
    push(me);
    const [msg, b] = botMsg('reply', '대본 도우미');
    const here = book[cur];
    if (q === '이 장 질문 대비') {
      const qa = here ? pageOf(here.page)[0].qa : [];
      b.appendChild(qa.length ? hitNode(here.page, here.title, '질문 대비', el('div', 'lines', qa.map((t) => `· ${t}`).join('\n'))) : el('div', '', '이 장에는 질문 대비가 없습니다.'));
    } else if (q === '다음 장 대본') {
      const nx = here && book.find((x) => x.page === here.page + 1);
      b.appendChild(nx ? hitNode(nx.page, nx.title, '말할 것', el('div', '', nx.say || '(대본 없음)')) : el('div', '', '마지막 장입니다.'));
    } else if (q === '전체 장 목록') {
      pages().forEach((x) => b.appendChild(hitNode(x.page, x.title, x.qa.length ? `질문 대비 ${x.qa.length}개` : '말할 것', el('div', '', x.say.length > 60 ? `${x.say.slice(0, 60)}…` : x.say || '(대본 없음)'))));
    } else {
      push(msg);
      return askClaude(q, b);
    }
    push(msg);
  }
  // Claude(로그인된 claude CLI)는 서버가 pitch.json 에서 읽은 대본 안에서만 답한다. 실패하면 낱말 찾기
  async function askClaude(q, b) {
    const wait = el('div', 'thinking', 'Claude 가 대본을 읽는 중…');
    b.appendChild(wait);
    const t0 = Date.now();
    const tick = setInterval(() => (wait.textContent = `Claude 가 대본을 읽는 중… ${Math.round((Date.now() - t0) / 1000)}초`), 1000);
    try {
      const r = await fetch('/api/ask', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ question: q, page, history: talk.slice(-4) }) });
      const d = await r.json().catch(() => ({}));
      if (!r.ok || !d.answer) throw new Error(d.error || `응답 ${r.status}`);
      wait.remove();
      const ans = el('div', 'answer');
      d.answer.split(/\*\*(.+?)\*\*/g).forEach((part, i) => ans.appendChild(i % 2 ? el('b', '', part) : document.createTextNode(part)));
      b.appendChild(ans);
      talk.push({ q, a: d.answer });
      const ref = el('details', 'ref');
      ref.appendChild(el('summary', '', '대본에서 찾은 문장 보기'));
      hitsInto(ref, q);
      b.appendChild(ref);
    } catch (err) {
      wait.remove();
      const why = err instanceof TypeError ? 'pitch-serve.mjs 로 열지 않음' : String(err.message || err).slice(0, 80);
      b.appendChild(el('div', 'note', `Claude 답을 받지 못해 낱말로 찾았습니다 (${why})`));
      hitsInto(b, q);
    } finally {
      clearInterval(tick);
      log.scrollTop = log.scrollHeight;
    }
  }

  ['이 장 질문 대비', '다음 장 대본', '전체 장 목록'].forEach((t) => {
    const c = el('button', '', t);
    c.type = 'button';
    c.addEventListener('click', () => ask(t));
    $('chips').appendChild(c);
  });

  function openAudience() {
    // 같은 이름의 창을 다시 쓰면 이미 열린 청중 화면으로 돌아간다
    window.open(`index.html#${Math.max(cur, 0) + 1}`, cfg.win, 'popup,width=1280,height=760')?.focus();
  }
  function zoom(d) {
    const now = parseInt(getComputedStyle(document.documentElement).getPropertyValue('--script'), 10) || 19;
    document.documentElement.style.setProperty('--script', `${Math.min(40, Math.max(14, now + d))}px`);
  }
  function local(k) {
    if (k === 'o' || k === 'O') openAudience();
    else if (k === '+' || k === '=') zoom(2);
    else if (k === '-') zoom(-2);
    else if (k === '/') $('q').focus();
  }
  window.addEventListener('message', (e) => {
    if (e.source !== frame.contentWindow || !e.data) return;
    if (e.data.type === 'deck-state') onState(e.data);
    else if (e.data.type === 'deck-passkey') local(e.data.key);
  });
  frame.addEventListener('load', () => frame.contentWindow.postMessage({ type: 'deck-ask' }, '*'));
  document.addEventListener('keydown', (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.target.closest?.('input, textarea')) {
      if (e.key === 'Escape') e.target.blur();
      return; // 쓰는 동안은 장을 넘기지 않는다
    }
    if (NAV.includes(e.key)) {
      e.preventDefault();
      frame.contentWindow?.postMessage({ type: 'deck-key', key: e.key }, '*');
    } else if (e.key === '/') {
      e.preventDefault();
      local('/');
    } else local(/^Key[A-Z]$/.test(e.code) ? e.code.slice(3).toLowerCase() : e.key); // 한글 입력 상태에서도 O 가 듣게
  });
  $('open').addEventListener('click', openAudience);
  $('zin').addEventListener('click', () => zoom(2));
  $('zout').addEventListener('click', () => zoom(-2));
  $('ask').addEventListener('submit', (e) => {
    e.preventDefault();
    ask($('q').value);
    $('q').value = '';
    $('q').blur(); // 바로 → 키로 장을 넘길 수 있게
  });
}

const css = (accent) => `
:root{--ink:#1F1C1C;--sub:#575252;--line:#E2DFDF;--soft:#F6F5F5;--accent:${accent};--script:19px;font-family:"Pretendard","Apple SD Gothic Neo","Noto Sans KR","Malgun Gothic",system-ui,sans-serif;color:var(--ink)}
*{box-sizing:border-box}html,body{margin:0;height:100%;background:#EBE8E8}
body{display:grid;grid-template-columns:minmax(0,1fr) clamp(380px,34vw,560px);gap:14px;padding:12px 14px 14px 18px;word-break:keep-all}
.stage{display:grid;grid-template-rows:auto minmax(0,1fr) auto;gap:12px;min-width:0;min-height:0}
.bar{display:flex;align-items:center;gap:14px;font-size:15px;color:var(--sub);font-variant-numeric:tabular-nums}
.bar .where{color:var(--ink);font-weight:700;font-size:18px;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.bar .sub{border:1px solid var(--line);background:#fff;border-radius:999px;padding:3px 10px;font-weight:700;min-width:96px;text-align:center}.bar .sub:empty{visibility:hidden}
button{font:inherit;font-size:14px;border:1px solid var(--line);background:#fff;border-radius:8px;padding:6px 12px;cursor:pointer;color:var(--ink)}
button.main{background:var(--ink);color:#fff;border-color:var(--ink)}
.view{display:flex;justify-content:center;align-items:flex-start;min-height:0}
.view iframe{width:100%;max-height:100%;aspect-ratio:16/9;border:0;border-radius:10px;background:#fff;box-shadow:0 10px 30px rgba(10,10,14,.14)}
.foot{display:flex;gap:22px;font-size:14px;color:var(--sub)}.foot b{color:var(--ink)}
.chat{display:grid;grid-template-rows:auto minmax(0,1fr) auto;background:#fff;border-radius:12px;box-shadow:0 4px 18px rgba(10,10,14,.08);min-height:0;overflow:hidden}
.chat header{display:flex;align-items:center;gap:10px;padding:12px 16px;border-bottom:1px solid var(--line)}
.chat header .dot{width:28px;height:28px;border-radius:50%;background:var(--accent);color:#fff;display:grid;place-items:center;font-weight:800;font-size:14px;flex:none}
.chat header h3{margin:0;font-size:16px}.chat header small{display:block;color:var(--sub);font-size:12px;font-weight:400}
.chat header .zoom{margin-left:auto;display:flex;gap:4px}.chat header .zoom button{padding:2px 9px}
.log{overflow-y:auto;padding:16px 16px 8px;display:flex;flex-direction:column;gap:14px;background:var(--soft)}
.msg{display:flex;flex-direction:column;gap:6px}.msg .who{font-size:12px;color:var(--sub);font-weight:700}
.bubble{background:#fff;border:1px solid var(--line);border-radius:4px 14px 14px 14px;padding:12px 15px;line-height:1.65;font-size:15px}
.msg.script .bubble{font-size:var(--script)}.msg.script.old{opacity:.5}.msg.script.old .bubble{font-size:15px}
.msg.script.now .bubble{border-color:var(--ink);box-shadow:0 0 0 1px var(--ink)}
.msg.me{align-self:flex-end;max-width:85%}.msg.me .who{text-align:right}
.msg.me .bubble{background:var(--ink);color:#fff;border-color:var(--ink);border-radius:14px 4px 14px 14px}
.answer{white-space:pre-line;font-size:16px;margin-bottom:4px}.thinking,.note{color:var(--sub)}.note{font-size:13px;margin-bottom:8px}.lines{white-space:pre-line}
details.ref summary{cursor:pointer;font-size:12px;color:var(--sub);margin:8px 0 6px}
details.prep{font-size:14px;color:var(--sub);border-top:1px dashed var(--line);margin-top:10px;padding-top:8px}
details.prep summary{cursor:pointer;color:var(--ink);font-weight:700;font-size:13px}details.basis div{margin-top:4px;line-height:1.5}
textarea.edit{display:block;font:inherit;color:inherit;line-height:inherit;background:transparent;border:1px solid transparent;border-radius:6px;padding:4px 6px;margin:-4px -6px;width:calc(100% + 12px);resize:none;overflow:hidden;field-sizing:content;min-height:2em}
textarea.edit:hover{border-color:var(--line)}textarea.edit:focus{outline:none;border-color:var(--ink);background:#fff}
details.prep textarea.edit{margin-top:6px}
.editbar{min-height:20px;margin-top:8px;font-size:12px;color:var(--sub)}.editbar .bad{color:#B42318;font-weight:700}
.hit{border-top:1px solid var(--line);padding-top:8px;margin-top:8px}.hit:first-child{border-top:0;padding-top:0;margin-top:0}
.hit .src{display:flex;align-items:center;gap:8px;font-size:12px;color:var(--sub);font-weight:700;margin-bottom:2px}
.hit .src button{font-size:12px;padding:1px 8px;margin-left:auto}
mark{background:#FFF1B8;color:inherit;border-radius:3px}
.chips{display:flex;flex-wrap:wrap;gap:6px;padding:8px 16px 0}.chips button{font-size:13px;padding:4px 10px;border-radius:999px;color:var(--sub)}
form.ask{display:flex;gap:8px;padding:10px 16px 14px}
form.ask input{flex:1;min-width:0;font:inherit;font-size:15px;border:1px solid var(--line);border-radius:10px;padding:9px 12px}
form.ask input:focus{outline:2px solid var(--ink);outline-offset:-1px}
`;

export function renderPresenter(p, ctx) {
  ctx = withBook(p, ctx);
  const title = plain(p.title);
  const cfg = { title, win: deckChannel(p).win, book: presenterBook(p, ctx) };
  // 대본 속 "</script>" 가 페이지를 깨지 않게
  const data = JSON.stringify(cfg).replaceAll('</', '<\\/');
  return `<!doctype html>
<html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>발표자 화면 · ${esc(title)}</title><style>${css(brandOf(p, ctx).accent)}</style></head>
<body>
<main class="stage">
  <div class="bar"><span class="where" id="where">덱을 여는 중…</span><span class="sub" id="sub"></span><button id="open" class="main" title="O" style="margin-left:auto">청중 화면 열기</button></div>
  <div class="view"><iframe id="deck" src="index.html?embed" title="발표 슬라이드"></iframe></div>
  <div class="foot"><span>다음 장 <b id="next">—</b></span><span style="margin-left:auto">→ · Space 다음 / ← 이전 · O 청중 화면 · + − 글자 크기 · / 질문 입력</span></div>
</main>
<aside class="chat" aria-label="대본 도우미">
  <header><span class="dot">대</span><h3>대본 도우미<small>장을 넘기면 대본이 올라옵니다 · 질문은 Claude 가 대본 안에서 답합니다</small></h3>
    <div class="zoom"><button id="zout" title="글자 작게 (−)">가−</button><button id="zin" title="글자 크게 (+)">가+</button></div></header>
  <div class="log" id="log" aria-live="polite"><div class="msg bot"><span class="who">대본 도우미</span><div class="bubble wait">덱을 여는 중…</div></div></div>
  <div><div class="chips" id="chips"></div>
    <form class="ask" id="ask"><input id="q" placeholder="예: 이 숫자는 어디서 나왔나요?" autocomplete="off"><button class="main" type="submit">묻기</button></form></div>
</aside>
<script type="application/json" id="pres">${data}</script>
<script>(${presenterApp})(${searchBook});</script>
</body></html>
`;
}
