#!/usr/bin/env node
// 이어받기 — 두 가지.
//   1) 게시판: <projectDir>/HANDOFF.md. 여러 세션이 함께 보는 "지금" 한 장. 진행 중 작업·다음 한 걸음·막힌 것만.
//      결정·사용자 문장·작업 일지는 적지 않고 경로로 가리킨다(결정은 decisions/, 정의는 spec/, 지난 일은 HANDOFF-log.md).
//   2) 세션 넘김: 한 번 쓰고 버리는 문서. OS 임시 폴더에 쓴다(과제 폴더에 쌓이지 않게).
//
//   node handoff.mjs init    <projectDir> --title "..."   → HANDOFF.md 템플릿(덮어쓰지 않음)
//   node handoff.mjs check   <projectDir>                 → 게시판 검사. 실패 exit 1
//   node handoff.mjs session <projectDir> --slug <이름>   → 세션 넘김 문서를 쓸 경로 출력

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { readRecords } from './decisions.mjs';

export const FILE = 'HANDOFF.md';
export const MAX_LINES = 60;
export const MAX_LINE = 200;
export const HEADINGS = ['진행 중', '다음 한 걸음', '막힌 것', '고객 확인 대기', '읽을 곳'];

// 본문에 적힌 상대 경로(spec/…, plans/…, decisions/… 등). 백틱 안이든 밖이든.
const PATH_RE = /(?:^|[\s(`[])((?:\.\/)?(?:[\w.-]+\/)+[\w.-]+\.(?:md|json|html|mjs|ts|tsx|js))(?=$|[\s)`\]#:,])/gm;

// 순수 함수. exists(rel) → boolean, records: decisions.mjs 의 readRecords 결과.
export function validateHandoff(text, { exists = () => true, records = [] } = {}) {
  const e = [];
  const lines = text.split('\n');
  if (lines.length > MAX_LINES) e.push(`${lines.length}줄 > ${MAX_LINES}줄 — 끝난 일은 HANDOFF-log.md 로, 결정은 decisions/ 로 옮길 것`);
  lines.forEach((l, i) => {
    if ([...l].length > MAX_LINE) e.push(`${i + 1}행 ${[...l].length}자 > ${MAX_LINE}자 — 설명 대신 경로를 가리킬 것`);
    if (/^>\s?/.test(l)) e.push(`${i + 1}행 인용(>) — 사용자 문장은 결정 기록(decisions/)에 둔다`);
  });
  if (!/^갱신\s*[:：]\s*\d{4}-\d{2}-\d{2}/m.test(text)) e.push('"갱신: YYYY-MM-DD HH:MM · 세션" 줄 없음');
  const heads = new Set(lines.map((l) => /^##\s+(.+?)\s*$/.exec(l)?.[1]).filter(Boolean));
  for (const h of HEADINGS) if (!heads.has(h)) e.push(`"## ${h}" 절 없음`);
  // 절마다 내용이 한 줄은 있어야 한다. 할 일이 없으면 "- 없음" 이라고 쓴다(빈 칸과 "없음"을 구분).
  const body = text.replace(/<!--[\s\S]*?-->/g, '');
  for (const h of HEADINGS) {
    const m = new RegExp(`^##\\s+${h}\\s*\\n([\\s\\S]*?)(?=^##\\s|(?![\\s\\S]))`, 'm').exec(body);
    if (m && !m[1].split('\n').some((l) => /^[-*]\s+\S/.test(l) || /^[^\s-*].+/.test(l))) e.push(`"## ${h}" 이 비어 있음 — 없으면 "- 없음"`);
  }
  for (const m of text.matchAll(PATH_RE)) if (!exists(m[1])) e.push(`가리키는 파일이 없음: ${m[1]}`);
  if (records.length) {
    const byId = new Map(records.map((r) => [r.id, r]));
    // "(D0003 대체)" 처럼 대체 관계를 밝히는 언급은 허용한다. 대체된 결정을 지금 규칙처럼 가리키는 것만 막는다.
    const asReplaced = new Set([...text.matchAll(/\b(D\d{4})\s*대체/g)].map((m) => m[1]));
    for (const d of new Set(text.match(/\bD\d{4}\b/g) ?? [])) {
      const r = byId.get(d);
      if (!r) e.push(`결정 ${d} 가 decisions/ 에 없음`);
      else if (r.status === 'superseded' && !asReplaced.has(d)) e.push(`대체된 결정 ${d} — ${r.supersededBy} 를 가리킬 것 ("${r.supersededBy} … (${d} 대체)" 형식은 허용)`);
    }
  }
  return e;
}

export function template(title, date) {
  return `# 이어받기 — ${title}

갱신: ${date} · (세션 이름)
나침반: FRAME.md v1 — (고객 문제 한 줄. FRAME 이 없으면 "없음")

## 진행 중
<!-- 한 줄에 작업 하나: 무엇 — 계획 파일 — 단계(설계|구현|확인) — 맡은 세션 -->
-

## 다음 한 걸음
<!-- 새 세션이 바로 할 일 하나. 질문이면 질문 그대로 -->
-

## 막힌 것
- 없음

## 고객 확인 대기
<!-- 질문 한 줄 + 지금의 가정. 자세한 내용은 스펙의 "고객 확인 대기" 절 -->
- 없음

## 최근 결정
<!-- id 와 제목만. 이유는 결정 기록에 -->
- 없음

## 읽을 곳
- 정의: spec/ · 결정: decisions/ · 지난 일: HANDOFF-log.md
`;
}

export function sessionPath(slug, now = new Date()) {
  const stamp = now.toLocaleString('sv-SE').slice(0, 16).replace(/[-: ]/g, ''); // 로컬 시각
  const safe = String(slug ?? 'session').replace(/[^\p{L}\p{N}-]+/gu, '-').slice(0, 40);
  return path.join(process.env.TMPDIR || os.tmpdir(), `fde-handoff-${safe}-${stamp}.md`);
}

function opt(argv, k) {
  const i = argv.indexOf(`--${k}`);
  return i >= 0 ? argv[i + 1] : undefined;
}

function main() {
  const [cmd, dir, ...rest] = process.argv.slice(2);
  if (!cmd || !dir) {
    console.error('usage: handoff.mjs <init|check|session> <projectDir> [--title ... | --slug ...]');
    process.exit(64);
  }
  const file = path.join(dir, FILE);
  if (cmd === 'init') {
    if (fs.existsSync(file)) {
      console.log(`이미 있음: ${file} (덮어쓰지 않음)`);
      return;
    }
    fs.writeFileSync(file, template(opt(rest, 'title') ?? path.basename(path.resolve(dir)), new Date().toLocaleString('sv-SE').slice(0, 16)));
    console.log(file);
    return;
  }
  if (cmd === 'check') {
    if (!fs.existsSync(file)) {
      console.error(`${file} 없음 — handoff.mjs init 먼저`);
      process.exit(1);
    }
    const errors = validateHandoff(fs.readFileSync(file, 'utf8'), {
      exists: (rel) => fs.existsSync(path.join(dir, rel)),
      records: readRecords(dir),
    });
    if (errors.length) {
      console.error(`[HANDOFF 검사 실패] ${errors.length}건:`);
      for (const x of errors) console.error(`  - ${x}`);
      process.exit(1);
    }
    console.log('HANDOFF 검사 통과');
    return;
  }
  if (cmd === 'session') {
    console.log(sessionPath(opt(rest, 'slug')));
    return;
  }
  console.error(`알 수 없는 명령: ${cmd}`);
  process.exit(64);
}

if (import.meta.url === `file://${process.argv[1]}`) main();
