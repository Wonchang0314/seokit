#!/usr/bin/env node
// 보고 메모와 리뷰 루프 — <projectDir>/report/<slug>/
//
//   card.md       청중(독자에게 건넴) + 의도(독자에게 숨김) + 구조 선택
//   v1.md, v2.md  메모 버전. 고친 글은 새 버전으로 쓰고 옛 버전을 지우지 않는다
//   review-N.md   vN 을 맥락 없는 독자가 되말한 기록 — 차이 하나, 고칠 것 하나, 고친 결과
//
//   node report.mjs new    <projectDir> --slug <이름> --title "..." [--structure 두괄식|미괄식|혼합] [--pages 1|3]
//   node report.mjs check  <projectDir> [slug]            → 카드·최신 버전·리뷰 사슬 검사. 실패 exit 1
//   node report.mjs reader <projectDir> <slug> [--version N]  → 독자 꾸러미(청중 + 본문)만 출력. 의도·결정 기록은 빼고
//   node report.mjs reader <projectDir> --pitch           → 슬라이드 제목 순서 + 청중만 출력(제목만 읽고 통하나)
//   node report.mjs review <projectDir> <slug>            → 최신 버전의 리뷰 기록 틀(review-N.md)
//   node report.mjs next   <projectDir> <slug>            → 리뷰를 마친 vN 을 vN+1 로 복사
//
// 이 스크립트는 형식만 본다(기준: references/report-standard.md). 논리는 되말하기로 확인한다.

import fs from 'node:fs';
import path from 'node:path';
import { readRecords, loadDecisions } from './decisions.mjs';

export const SCHEMA = 'fde-report/1';
export const DIR = 'report';
export const TODO = '(채울 것)';
export const STRUCTURES = ['두괄식', '미괄식', '혼합'];
export const ROLES = ['결론', '배경', '근거', '확인하지 못한 것', '대안과 조건', '요청'];
export const REQUIRED = ['결론', '근거', '확인하지 못한 것', '대안과 조건', '요청'];
export const LENSES = ['P1', 'P2', 'P3', 'P4', 'P5', 'P6'];
export const CHARS_PER_PAGE = 2000;
export const CLAIM_MIN = 6;
export const CLAIM_MAX = 40;
// 이 낱말로 끝나는 제목은 주장이 아니라 이름표다("진행 현황", "검토 결과").
export const LABEL_END = ['현황', '개요', '내용', '정리', '검토', '결과', '요약', '소개', '보고', '방안', '사항', '안내', '분석'];
const SOURCES = '출처';

// 사용자는 "혼합형" 이라고 말한다. 둘 다 받는다.
export const normStructure = (s) => (s === '혼합형' ? '혼합' : s ?? '');
const filled = (v) => typeof v === 'string' && v.trim().length > 0 && !v.includes(TODO);
const len = (s) => [...String(s ?? '')].length;
const stripComments = (s) => String(s ?? '').replace(/<!--[\s\S]*?-->/g, '');

export function frontmatter(text) {
  const m = /^---\n([\s\S]*?)\n---\n?/.exec(text);
  if (!m) return { fm: null, body: text };
  const fm = {};
  for (const l of m[1].split('\n')) {
    const kv = /^([\w-]+)\s*:\s*(.*?)\s*(?:#.*)?$/.exec(l);
    if (kv) fm[kv[1]] = kv[2];
  }
  return { fm, body: text.slice(m[0].length) };
}

// "## 제목" 단위로 나눈다. { title(# 줄), parts: [{ head, text, line }] }
export function sectionsOf(body) {
  const lines = body.split('\n');
  const parts = [];
  let title = null;
  let cur = null;
  lines.forEach((l, i) => {
    const h1 = /^#\s+(.+?)\s*$/.exec(l);
    const h2 = /^##\s+(.+?)\s*$/.exec(l);
    if (h1 && title === null && !cur) { title = h1[1]; return; }
    if (h2) { cur = { head: h2[1], text: '', line: i + 1 }; parts.push(cur); return; }
    if (cur) cur.text += `${l}\n`;
  });
  return { title, parts };
}

// "확인하지 못한 것 — 회수 확인 조건이 미정이다" → { role, claim }
export function splitHead(head) {
  const m = /^(.+?)\s+[—–]\s+(.+)$/.exec(head);
  return m ? { role: m[1].trim(), claim: m[2].trim() } : { role: head.trim(), claim: '' };
}

const contentLines = (text) => stripComments(text).split('\n').map((l) => l.trim()).filter(Boolean);
const CITE_RE = /\[([^\]\s]+)\]/g;
const citesIn = (s) => [...String(s).matchAll(CITE_RE)].map((m) => m[1]);
// 출처 표시·결정 ID·관점·버전·규칙 ID 는 숫자로 세지 않는다.
export function numbersIn(s) {
  const t = String(s ?? '')
    .replace(CITE_RE, ' ')
    .replace(/\(추정\)/g, ' ')
    .replace(/\b(?:D\d{4}|P[1-6]|v\d+|M\d+(?:-\d+)?|R\d+)\b/g, ' ');
  return new Set((t.match(/\d[\d,]*(?:\.\d+)?/g) ?? []).map((n) => n.replaceAll(',', '')));
}
const isEstimate = (s) => /\(추정\)/.test(s);

function sourceTextOf(rec) {
  return [rec.question, rec.context, rec.choice, rec.why, rec.falsifier, rec.invariant, rec.verify,
    ...(rec.rejected ?? []).map((r) => `${r.option} ${r.why}`)].join(' ');
}

// ── 카드 ─────────────────────────────────────────────────────────────
const lineOf = (s, label) => new RegExp(`^[-*]?[ \\t]*${label}[ \\t]*[:：][ \\t]*(.+)$`, 'm').exec(stripComments(s ?? ''))?.[1].trim() ?? '';
export const AUDIENCE_FIELDS = ['누구', '이미 아는 것', '모르는 것'];
export const INTENT_FIELDS = ['목적', '정할 것', '구조 선택 이유', '이번에 볼 관점'];

export function parseCard(text) {
  const { fm, body } = frontmatter(text);
  const { title, parts } = sectionsOf(body);
  const sec = (h) => parts.find((p) => p.head === h)?.text ?? '';
  const audience = sec('청중');
  const intent = sec('의도');
  return {
    fm, title,
    audienceText: audience,
    audience: Object.fromEntries(AUDIENCE_FIELDS.map((k) => [k, lineOf(audience, k)])),
    intent: Object.fromEntries(INTENT_FIELDS.map((k) => [k, lineOf(intent, k)])),
    structure: normStructure(fm?.structure),
    pages: Number(fm?.pages ?? 1),
  };
}

export function validateCard(card) {
  const e = [];
  if (card.fm?.schema !== SCHEMA) e.push(`card.md frontmatter schema 는 ${SCHEMA}`);
  if (!STRUCTURES.includes(card.structure)) e.push(`card.md structure 는 ${STRUCTURES.join('|')} — 청중의 배경과 결론이 필요한 속도로 고른다`);
  if (![1, 3].includes(card.pages)) e.push('card.md pages 는 1 또는 3');
  if (!filled(card.title)) e.push('card.md "# 제목" 없음');
  for (const k of AUDIENCE_FIELDS) if (!filled(card.audience[k])) e.push(`card.md ## 청중 > ${k} 없음`);
  for (const k of INTENT_FIELDS) if (!filled(card.intent[k])) e.push(`card.md ## 의도 > ${k} 없음`);
  const lenses = card.intent['이번에 볼 관점'].match(/P[1-6]/g) ?? [];
  if (filled(card.intent['이번에 볼 관점']) && (lenses.length < 1 || lenses.length > 2)) e.push('card.md 이번에 볼 관점은 P1~P6 중 1~2개');
  return e;
}

// ── 메모 ─────────────────────────────────────────────────────────────
// 순수 함수. records: decisions.mjs readRecords 결과.
export function validateMemo(text, { card, records = [], file = 'memo' } = {}) {
  const e = [];
  const at = (s) => `${file} ${s}`;
  if (text.includes(TODO)) e.push(at(`"${TODO}" 칸이 남아 있음`));
  const { fm, body } = frontmatter(text);
  if (!fm || !/^\d+$/.test(fm.version ?? '')) e.push(at('frontmatter version: N 없음'));
  const { title, parts } = sectionsOf(body);
  if (!filled(title)) e.push(at('"# 제목" 없음 — 이 메모가 권하는 판단 한 문장'));

  const src = parts.find((p) => p.head === SOURCES);
  const book = new Map();
  for (const l of contentLines(src?.text ?? '')) {
    const m = /^[-*]\s+([^:：\s]+)\s*[:：]\s*(.+)$/.exec(l);
    if (m) {
      if (/^D\d{4}$/.test(m[1])) e.push(at(`## 출처 의 키 ${m[1]} 는 결정 ID 와 겹침 — 결정은 [D0001] 로 바로 가리킨다`));
      else book.set(m[1], m[2]);
    }
  }
  const byId = new Map(records.map((r) => [r.id, r]));
  const sourceText = (k) => (book.has(k) ? book.get(k) : byId.has(k) ? sourceTextOf(byId.get(k)) : null);

  const secs = [];
  for (const p of parts) {
    if (p.head === SOURCES) continue;
    const { role, claim } = splitHead(p.head);
    if (!ROLES.includes(role)) { e.push(at(`${p.line}행 "## ${p.head}" — 절 이름은 "역할 — 주장" 꼴, 역할은 ${ROLES.join('·')}`)); continue; }
    secs.push({ ...p, role, claim });
    if (!claim) e.push(at(`${p.line}행 "## ${role}" 에 주장이 없음 — "## ${role} — <이 절이 믿게 할 한 문장>"`));
    else {
      if (len(claim) < CLAIM_MIN || len(claim) > CLAIM_MAX) e.push(at(`${p.line}행 제목 주장 ${len(claim)}자 — ${CLAIM_MIN}~${CLAIM_MAX}자`));
      const end = LABEL_END.find((w) => claim.replace(/[.\s]+$/, '').endsWith(w));
      if (end) e.push(at(`${p.line}행 "${claim}" 은 이름표("…${end}")로 끝남 — 판단을 쓴다`));
    }
    if (!contentLines(p.text).length) e.push(at(`${p.line}행 "## ${role}" 이 비어 있음`));
  }
  const roles = secs.map((s) => s.role);
  for (const r of REQUIRED) if (!roles.includes(r)) e.push(at(`"## ${r} — …" 절 없음`));
  if (roles.filter((r) => r === '결론').length > 1) e.push(at('결론 절은 하나'));

  // 구조: 카드에서 고른 순서를 지켰나
  const structure = card?.structure;
  const iC = roles.indexOf('결론');
  if (structure && iC >= 0) {
    if ((structure === '미괄식' || structure === '혼합') && !roles.includes('배경')) e.push(at(`${structure}: 청중이 모르는 배경을 "## 배경 — …" 절로 쓴다`));
    if (structure === '두괄식' && iC !== 0) e.push(at('두괄식: 결론 절이 맨 앞'));
    if (structure === '혼합') {
      if (iC !== 0) e.push(at('혼합형: 결론 절이 맨 앞'));
      else if (roles[1] !== '배경') e.push(at('혼합형: 결론 바로 다음이 배경 절'));
      const conc = contentLines(secs[iC].text).join(' ');
      if ((conc.match(/[.!?。다요]\s*(?:\[[^\]]+\]\s*)?(?=\s|$)/g) ?? []).length > 2 || len(conc) > 120) e.push(at('혼합형: 앞의 결론은 한두 문장(120자 이내) — 설명은 뒤 절로'));
    }
    if (structure === '미괄식') {
      const lastBefore = Math.max(roles.lastIndexOf('배경'), roles.lastIndexOf('근거'));
      if (iC < lastBefore) e.push(at('미괄식: 결론 절이 배경·근거 절보다 뒤'));
    }
  }

  // 숫자와 출처: 숫자가 있는 줄은 [키] 나 (추정) 을 달고, 그 숫자가 출처 문장에 있어야 한다. 요청(기한)은 뺀다.
  for (const s of secs) {
    if (s.role === '요청') continue;
    const lines = contentLines(s.text);
    const sectionCites = new Set(lines.flatMap(citesIn));
    for (const l of lines) {
      for (const k of citesIn(l)) {
        if (sourceText(k) === null) e.push(at(`[${k}] — ## 출처 에도 decisions/ 에도 없음`));
        else if (byId.get(k)?.status === 'superseded') e.push(at(`[${k}] 는 대체된 결정 — ${byId.get(k).supersededBy} 를 가리킨다`));
      }
      const nums = numbersIn(l);
      if (!nums.size || isEstimate(l)) continue;
      const cites = citesIn(l);
      if (!cites.length) { e.push(at(`"${l.slice(0, 40)}" — 숫자가 있는데 [출처] 나 (추정) 이 없음`)); continue; }
      const have = new Set(cites.flatMap((k) => [...numbersIn(sourceText(k) ?? '')]));
      for (const n of nums) if (!have.has(n)) e.push(at(`"${l.slice(0, 40)}" — 숫자 ${n} 이 출처 ${cites.join(',')} 에 없음 (없으면 (추정))`));
    }
    const hn = numbersIn(s.claim);
    if (hn.size && !isEstimate(s.claim) && !lines.some(isEstimate)) {
      const have = new Set([...sectionCites].flatMap((k) => [...numbersIn(sourceText(k) ?? '')]));
      for (const n of hn) if (!have.has(n)) e.push(at(`${s.line}행 제목의 숫자 ${n} 이 이 절이 가리킨 출처에 없음`));
    }
  }

  // 요청: 무엇 · 누구 · 기한
  const ask = secs.find((s) => s.role === '요청');
  if (ask) {
    const items = contentLines(ask.text).filter((l) => /^[-*]\s+/.test(l));
    if (!items.length) e.push(at('## 요청 에 "- 무엇 · 누구 · 기한" 항목이 없음'));
    for (const l of items) {
      const p = l.replace(/^[-*]\s+/, '').split(/\s+·\s+/);
      if (p.length !== 3 || p.some((x) => !x.trim())) e.push(at(`요청 "${l.slice(2, 42)}" — "무엇 · 누구 · 기한" 세 칸`));
    }
  }

  // 임시 결정은 "확인하지 못한 것" 에서 숨길 수 없다
  const unk = secs.find((s) => s.role === '확인하지 못한 것');
  for (const r of records.filter((x) => x.status === 'provisional')) {
    if (!unk || !unk.text.includes(r.id)) e.push(at(`임시 결정 ${r.id} 가 "## 확인하지 못한 것" 에 없음`));
  }

  // 분량: 출처 절·주석·frontmatter 를 뺀 글자 수
  const pages = card?.pages ?? 1;
  const chars = len(stripComments(parts.filter((p) => p.head !== SOURCES).map((p) => `${p.head}\n${p.text}`).join('\n')).replace(/\n/g, ''));
  if (chars > CHARS_PER_PAGE * pages) e.push(at(`${chars}자 > ${CHARS_PER_PAGE * pages}자(${pages}쪽) — 덜 중요한 근거를 빼거나 card.md pages 를 바꾼다`));
  return e;
}

// ── 리뷰 기록 ─────────────────────────────────────────────────────────
// "## 고칠 것" 이 "- 없음" 으로 시작하면 그 관점의 루프를 멈춘 기록이다.
export const isStop = (text) => /^[-*]\s*없음/m.test(stripComments(sectionsOf(frontmatter(text).body).parts.find((p) => p.head === '고칠 것')?.text ?? ''));
export const REVIEW_HEADS = ['관점', '되말하기', '차이', '고칠 것', '고친 결과'];
export function validateReview(text, { file = 'review', revised = false } = {}) {
  const e = [];
  const { parts } = sectionsOf(frontmatter(text).body);
  const sec = (h) => stripComments(parts.find((p) => p.head === h)?.text ?? '').trim();
  for (const h of REVIEW_HEADS.slice(0, 4)) if (!filled(sec(h))) e.push(`${file} ## ${h} 이 비어 있음`);
  const lenses = sec('관점').match(/P[1-6]/g) ?? [];
  if (filled(sec('관점')) && (lenses.length < 1 || lenses.length > 2)) e.push(`${file} 관점은 P1~P6 중 1~2개`);
  // 하나만: 차이·고칠 것은 항목 하나
  for (const h of ['차이', '고칠 것']) if (contentLines(sec(h)).filter((l) => /^[-*]\s+/.test(l)).length > 1) e.push(`${file} ## ${h} 은 하나만 — 가장 큰 것 하나`);
  if (revised && !filled(sec('고친 결과'))) e.push(`${file} ## 고친 결과 가 비어 있음 — 다음 버전에서 무엇을 고쳤고 다시 되말하기에서 차이가 사라졌나`);
  return e;
}

// ── 파일 ─────────────────────────────────────────────────────────────
export function versionsOf(rdir) {
  if (!fs.existsSync(rdir)) return [];
  return fs.readdirSync(rdir).map((f) => /^v(\d+)\.md$/.exec(f)?.[1]).filter(Boolean).map(Number).sort((a, b) => a - b);
}
export const slugs = (dir) => {
  const d = path.join(dir, DIR);
  return fs.existsSync(d) ? fs.readdirSync(d).filter((f) => fs.existsSync(path.join(d, f, 'card.md'))).sort() : [];
};

export function checkReport(dir, slug) {
  const rdir = path.join(dir, DIR, slug);
  const rel = (f) => `${DIR}/${slug}/${f}`;
  const cardPath = path.join(rdir, 'card.md');
  if (!fs.existsSync(cardPath)) return { errors: [`${rel('card.md')} 없음 — report.mjs new 먼저`], status: '' };
  const card = parseCard(fs.readFileSync(cardPath, 'utf8'));
  const errors = validateCard(card).map((x) => `${rel('')}${x}`);
  const vs = versionsOf(rdir);
  if (!vs.length) return { errors: [...errors, `${rel('v1.md')} 없음`], status: '' };
  if (vs[0] !== 1 || vs.some((v, i) => v !== i + 1)) errors.push(`${rel('')} 버전이 v1 부터 이어지지 않음 (${vs.map((v) => `v${v}`).join(', ')}) — 옛 버전을 지우지 않는다`);
  const latest = vs.at(-1);
  errors.push(...validateMemo(fs.readFileSync(path.join(rdir, `v${latest}.md`), 'utf8'), { card, records: readRecords(dir), file: rel(`v${latest}.md`) }));
  // v(N+1) 이 있으면 review-N 이 있어야 하고 고친 결과까지 채워져 있어야 한다
  let reviewed = 0;
  for (const v of vs) {
    const rp = path.join(rdir, `review-${v}.md`);
    const revised = v < latest;
    const reread = fs.existsSync(path.join(rdir, `review-${v + 1}.md`));
    if (!fs.existsSync(rp)) { if (revised) errors.push(`${rel(`v${v + 1}.md`)} 가 있는데 ${rel(`review-${v}.md`)} 가 없음 — 되말하기 없이 고치지 않는다`); continue; }
    errors.push(...validateReview(fs.readFileSync(rp, 'utf8'), { file: rel(`review-${v}.md`), revised: reread }));
    reviewed++;
  }
  const lp = path.join(rdir, `review-${latest}.md`);
  const next = fs.existsSync(lp)
    ? (isStop(fs.readFileSync(lp, 'utf8')) ? '멈춤 — 이 관점에서 새 어긋남 없음. 다른 관점은 card.md 를 고쳐 새 회차' : `review-${latest} 의 "고칠 것"을 반영 (report.mjs next)`)
    : latest > 1 ? `v${latest} 를 새 독자에게 다시 읽히고 review-${latest - 1} 의 "고친 결과"를 채운다 (report.mjs reader → review)`
    : 'v1 을 맥락 없는 독자에게 (report.mjs reader → review)';
  return { errors, status: `${slug}: ${card.structure} · v${latest} · 리뷰 ${reviewed}회 · 다음: ${next}` };
}

export function readerPacket(dir, slug, version) {
  const rdir = path.join(dir, DIR, slug);
  const card = parseCard(fs.readFileSync(path.join(rdir, 'card.md'), 'utf8'));
  const v = version ?? versionsOf(rdir).at(-1);
  const memo = frontmatter(fs.readFileSync(path.join(rdir, `v${v}.md`), 'utf8')).body;
  return `# 독자 꾸러미 — 이 글과 아래 청중 설명만 받는다

## 당신(독자)
${stripComments(card.audienceText).trim()}

## 읽을 글
${stripComments(memo).trim()}
`;
}

export async function pitchPacket(dir) {
  const pp = path.join(dir, '.fde', 'pitch.json');
  if (!fs.existsSync(pp)) throw new Error(`${pp} 없음`);
  const p = JSON.parse(fs.readFileSync(pp, 'utf8'));
  const { buildDeck } = await import('./pitch.mjs');
  const { body } = buildDeck(p, { decisions: loadDecisions(dir) });
  const lines = body.flatMap((s, i) => [
    `${i + 1}. ${s.title}`,
    ...(s.view === 'ask' ? (s.asks ?? []).map((a) => `   - ${a.what} · ${a.who} · ${a.deadline}`) : []),
  ]);
  return `# 독자 꾸러미 — 발표 슬라이드의 제목만 순서대로 받는다

## 당신(청중)
- 누구: ${p.audience ?? '(미상)'}

## 슬라이드 제목
${lines.join('\n')}
`;
}

export function cardTemplate({ title, structure = TODO, pages = 1 }) {
  return `---
schema: ${SCHEMA}
structure: ${structure}            # 두괄식 | 미괄식 | 혼합 — references/report-standard.md §2
pages: ${pages}                    # 1 | 3
---
# ${title}

## 청중
<!-- 이 절만 독자에게 건넨다. 직급으로 동기·권한을 추측하지 않는다 -->
- 누구: ${TODO}
- 이미 아는 것: ${TODO}
- 모르는 것: ${TODO}

## 의도
<!-- 독자에게 건네지 않는다. 되말하기와 비교할 기준 -->
- 목적: 이 글을 읽은 뒤 독자가 ${TODO}
- 정할 것: ${TODO}
- 구조 선택 이유: ${TODO}
- 이번에 볼 관점: ${TODO}
`;
}

export function memoTemplate(structure) {
  const S = {
    conc: `## 결론 — ${TODO}\n${TODO}\n`,
    bg: `## 배경 — ${TODO}\n${TODO}\n`,
    ev: `## 근거 — ${TODO}\n- ${TODO} [00001]\n`,
    rest: `## 확인하지 못한 것 — ${TODO}\n- ${TODO}\n\n## 대안과 조건 — ${TODO}\n- ${TODO}\n\n## 요청 — ${TODO}\n- 무엇 · 누구 · 기한\n`,
  };
  const order = structure === '미괄식' ? [S.bg, S.ev, S.conc, S.rest] : structure === '혼합' ? [S.conc, S.bg, S.ev, S.rest] : [S.conc, S.ev, S.rest];
  return `---
version: 1
---
# ${TODO}

${order.join('\n')}
## 출처
<!-- 키: 그 자료가 말하는 사실 한 줄. 본문의 숫자는 여기 있는 숫자만 쓸 수 있다. 결정은 [D0001] 로 바로 가리킨다 -->
- 00001: ${TODO}
`;
}

export function reviewTemplate(v, lenses) {
  return `---
version: ${v}
---
# 리뷰 — v${v}

## 관점
${lenses || TODO}

## 되말하기
<!-- 맥락 없는 독자의 답을 그대로 붙인다. 다듬지 않는다 -->
${TODO}

## 차이
<!-- card.md 의 의도와 되말하기를 비교해 가장 크게 어긋난 점 하나 -->
- ${TODO}

## 고칠 것
<!-- 다음 버전에서 고칠 한 가지. 고쳐 쓴 문장이 아니라 무엇을 바꿀지 -->
- ${TODO}

## 고친 결과
<!-- report.mjs next 뒤에 채운다: v${v + 1} 에서 무엇을 고쳤나 · 다시 되말하기에서 차이가 사라졌나 -->
`;
}

function opt(argv, k) {
  const i = argv.indexOf(`--${k}`);
  return i >= 0 ? argv[i + 1] : undefined;
}

async function main() {
  const [cmd, dir, ...rest] = process.argv.slice(2);
  if (!cmd || !dir) {
    console.error('usage: report.mjs <new|check|reader|review|next> <projectDir> [slug] [...]');
    process.exit(64);
  }
  const slugArg = rest[0] && !rest[0].startsWith('--') ? rest[0] : undefined;
  const fail = (msg) => { console.error(msg); process.exit(1); };

  if (cmd === 'new') {
    const slug = opt(rest, 'slug');
    const title = opt(rest, 'title');
    if (!slug || !title) fail('new 에는 --slug 와 --title 이 필요');
    const structure = opt(rest, 'structure') && normStructure(opt(rest, 'structure'));
    if (structure && !STRUCTURES.includes(structure)) fail(`--structure 는 ${STRUCTURES.join('|')}`);
    const rdir = path.join(dir, DIR, slug);
    if (fs.existsSync(path.join(rdir, 'card.md'))) { console.log(`이미 있음: ${rdir} (덮어쓰지 않음)`); return; }
    fs.mkdirSync(rdir, { recursive: true });
    fs.writeFileSync(path.join(rdir, 'card.md'), cardTemplate({ title, structure, pages: Number(opt(rest, 'pages') ?? 1) }));
    fs.writeFileSync(path.join(rdir, 'v1.md'), memoTemplate(structure));
    console.log(`생성: ${rdir}/card.md, v1.md — "${TODO}" 칸을 채운다. 구조를 바꾸면 v1.md 의 절 순서도 바꾼다`);
    return;
  }

  if (cmd === 'check') {
    const list = slugArg ? [slugArg] : slugs(dir);
    if (!list.length) fail(`${DIR}/ 에 메모가 없음 — report.mjs new 먼저`);
    let bad = 0;
    for (const s of list) {
      const { errors, status } = checkReport(dir, s);
      if (status) console.log(status);
      if (errors.length) {
        bad += errors.length;
        console.error(`[보고 형식 검사 실패] ${errors.length}건:`);
        for (const x of errors) console.error(`  - ${x}`);
      }
    }
    if (bad) process.exit(1);
    console.log('보고 형식 검사 통과 — 형식만 본 것이다. 논리는 되말하기로 확인한다');
    return;
  }

  if (cmd === 'reader') {
    if (rest.includes('--pitch')) { process.stdout.write(await pitchPacket(dir)); return; }
    if (!slugArg) fail('reader 에는 slug 가 필요 (또는 --pitch)');
    const v = opt(rest, 'version');
    process.stdout.write(readerPacket(dir, slugArg, v ? Number(v) : undefined));
    return;
  }

  if (cmd === 'review' || cmd === 'next') {
    if (!slugArg) fail(`${cmd} 에는 slug 가 필요`);
    const rdir = path.join(dir, DIR, slugArg);
    const latest = versionsOf(rdir).at(-1);
    if (!latest) fail(`${rdir}/v1.md 없음`);
    const rp = path.join(rdir, `review-${latest}.md`);
    if (cmd === 'review') {
      if (fs.existsSync(rp)) { console.log(`이미 있음: ${rp} (덮어쓰지 않음)`); return; }
      const card = parseCard(fs.readFileSync(path.join(rdir, 'card.md'), 'utf8'));
      fs.writeFileSync(rp, reviewTemplate(latest, card.intent['이번에 볼 관점']));
      console.log(`생성: ${rp}`);
      return;
    }
    if (!fs.existsSync(rp)) fail(`${rp} 없음 — 되말하기 없이 새 버전을 만들지 않는다 (report.mjs review)`);
    const errs = validateReview(fs.readFileSync(rp, 'utf8'), { file: `review-${latest}.md` });
    if (errs.length) fail(`[리뷰 기록 미완] ${errs.join(' / ')}`);
    if (isStop(fs.readFileSync(rp, 'utf8'))) fail(`review-${latest}.md 의 고칠 것이 "없음" — 이 관점은 멈췄다. 다른 관점으로 이어 가려면 card.md 의 "이번에 볼 관점"과 review-${latest}.md 의 고칠 것을 고친다`);
    const src = fs.readFileSync(path.join(rdir, `v${latest}.md`), 'utf8');
    const out = path.join(rdir, `v${latest + 1}.md`);
    fs.writeFileSync(out, src.replace(/^(---\n[\s\S]*?^version:\s*)\d+/m, `$1${latest + 1}`));
    console.log(`생성: ${out} — review-${latest}.md 의 "고칠 것" 한 가지만 고친 뒤, review-${latest}.md 의 "고친 결과" 를 채운다`);
    return;
  }

  fail(`모르는 명령: ${cmd}`);
}

if (import.meta.url === `file://${process.argv[1]}`) main();
