#!/usr/bin/env node
// 나침반 — <projectDir>/FRAME.md. "무엇을 위해 하나"를 과제마다 한 장에.
// 스펙(지금 어떻게 동작하나)·결정(왜)·HANDOFF(지금 무엇을)가 이 한 장을 기준으로 삼는다.
// 사용자 문장으로 쓰고, 새 사실이 나오면 고쳐 쓰되 버전을 올리고 이유를 한 줄 남긴다.
//
//   node frame.mjs new   <projectDir> --title "..."   → 템플릿(덮어쓰지 않음)
//   node frame.mjs check <projectDir>                 → 빈칸 검사. 실패 exit 1
//   node frame.mjs bump  <projectDir> --reason "..."  → 버전 +1, 변경 기록 맨 위에 한 줄
//
// 검사는 모양만 본다(내용이 맞는지는 사람이 본다):
//   - 고객 문제 · 대체할 업무 흐름 · 완료 기준 · 범위 경계(다룬다/다루지 않는다) · 원칙 이 채워졌다
//   - 고객 문제에 근거 인용(> …)이 하나 이상 있다
//   - 원칙은 "A 가 B 보다 우선" 꼴 — 무엇을 포기하는지 없는 원칙은 판단에 쓸 수 없다
//   - 버전 줄이 있고, 변경 기록에 지금 버전이 있다

import fs from 'node:fs';
import path from 'node:path';

export const FILE = 'FRAME.md';
export const REQUIRED = ['고객 문제', '대체할 업무 흐름', '완료 기준', '범위 경계', '원칙'];

const stripComments = (s) => s.replace(/<!--[\s\S]*?-->/g, '');

function sections(text) {
  const out = {};
  let cur = null;
  for (const line of stripComments(text).split('\n')) {
    const h2 = /^##\s+(.+?)\s*$/.exec(line);
    if (h2) out[(cur = h2[1].trim())] = [];
    else if (cur) out[cur].push(line);
  }
  for (const k of Object.keys(out)) out[k] = out[k].join('\n');
  return out;
}

// 내용이 있는 줄: "-" 만 있거나 "1." 만 있는 빈 불렛, 소제목, "근거:" 같은 이름표는 세지 않는다.
const filled = (s) => (s ?? '').split('\n').map((l) => l.trim())
  .filter((l) => l && !/\((?:인터뷰 문장|출처 위치)\)/.test(l) && !/^(?:[-*]|\d+\.)\s*$/.test(l) && !/^#{3,}\s/.test(l) && !/^[^\s:]+:\s*$/.test(l) && !/^[-*]\s*>\s*$/.test(l));

function subsection(s, name) {
  const m = new RegExp(`^###\\s+${name}\\s*\\n([\\s\\S]*?)(?=^###\\s|(?![\\s\\S]))`, 'm').exec(s ?? '');
  return m ? m[1] : '';
}

export function parseFrame(text) {
  const s = sections(text);
  const v = /^버전\s*[:：]\s*v(\d+)\s*\(([^)]*)\)/m.exec(text);
  const problem = filled(s['고객 문제']).find((l) => !/^[-*]?\s*>/.test(l)) ?? '';
  return {
    title: /^#\s+(?:FRAME\s*[—-]\s*)?(.+)$/m.exec(text)?.[1]?.trim() ?? '',
    version: v ? Number(v[1]) : null,
    updated: v ? v[2].trim() : null,
    problem: problem.replace(/^[-*]\s+/, ''),
    sections: s,
  };
}

// 순수 함수.
export function validateFrame(text) {
  const e = [];
  const f = parseFrame(text);
  const s = f.sections;
  if (!f.version) e.push('"버전: v1 (YYYY-MM-DD HH:MM)" 줄 없음');
  for (const k of REQUIRED) {
    if (!(k in s)) e.push(`"## ${k}" 절 없음`);
  }
  if ('고객 문제' in s) {
    if (!f.problem) e.push('고객 문제 한 줄이 비어 있음 — "[누가]는 [무엇]이 필요하다. 왜냐하면 [인사이트]" 를 사용자 문장으로');
    if (!filled(s['고객 문제']).some((l) => /^[-*]?\s*>\s*\S/.test(l))) e.push('고객 문제에 근거 인용이 없음 — "- > 인터뷰 문장 — 출처 위치" 를 하나 이상');
  }
  for (const k of ['대체할 업무 흐름', '완료 기준', '원칙']) if (k in s && !filled(s[k]).length) e.push(`"## ${k}" 이 비어 있음`);
  if ('범위 경계' in s) {
    for (const sub of ['다룬다', '다루지 않는다']) if (!filled(subsection(s['범위 경계'], sub)).length) e.push(`범위 경계의 "### ${sub}" 이 비어 있음`);
  }
  for (const l of filled(s['원칙'])) {
    if (!/보다/.test(l)) e.push(`원칙 "${l.replace(/^[-*]\s+/, '').slice(0, 30)}" 에 포기하는 것이 없음 — "A 가 B 보다 우선" 꼴로`);
  }
  if (f.version && !new RegExp(`^[-*]\\s+v${f.version}\\b`, 'm').test(s['변경 기록'] ?? '')) e.push(`변경 기록에 v${f.version} 줄이 없음`);
  return e;
}

// 순수 함수. 버전을 올리고 변경 기록 맨 위에 한 줄을 넣는다.
export function bumpFrame(text, reason, date) {
  const f = parseFrame(text);
  if (!f.version) throw new Error('버전 줄이 없어 올릴 수 없음');
  if (!reason?.trim()) throw new Error('--reason 필요 — 무엇이 바뀌어 고쳤는지 한 줄');
  const next = f.version + 1;
  let out = text.replace(/^버전\s*[:：].*$/m, `버전: v${next} (${date})`);
  const line = `- v${next} (${date}) ${reason.trim()}`;
  if (/^##\s+변경 기록\s*$/m.test(out)) {
    out = out.replace(/^(##\s+변경 기록\s*\n(?:<!--[\s\S]*?-->\s*\n)?)/m, `$1${line}\n`);
  } else {
    out = `${out.trimEnd()}\n\n## 변경 기록\n${line}\n`;
  }
  return out;
}

export function template(title, date) {
  return `# FRAME — ${title}

버전: v1 (${date})

<!-- 이 과제가 "무엇을 위해" 하는지 한 장. 사용자 문장으로 쓴다(Claude 는 후보와 인용만 낸다).
     에이전트는 질문하기 전에 이 장의 원칙·범위 경계로 먼저 판단한다. 새 사실이 나오면 고쳐 쓰고 frame.mjs bump 로 버전을 올린다. -->

## 고객 문제
<!-- 한 줄: [누가]는 [무엇]이 필요하다. 왜냐하면 [인사이트]. 아래에 근거 인용 2~3개 -->
-
- > (인터뷰 문장) — (출처 위치)

## 대체할 업무 흐름
<!-- 고객이 지금 손으로 하는 업무를 순서대로. 이 도구로 처음부터 끝까지 처리할 흐름. 모듈은 보통 이 단계들이다 -->
1.

## 완료 기준
<!-- 무엇이 되면 끝인가. 데모는 범위 안의 모든 기능이 실제로 동작해야 한다 -->
- 고객의 실제 형태 데이터로 위 흐름 전체와 예외 규칙이 동작한다
- 모든 모듈 스펙의 규칙마다 테스트가 있고 통과한다 (spec.mjs tests)

## 범위 경계
### 다룬다
-
### 다루지 않는다
<!-- 3~5개. 다루는 범위 안은 가짜·목업 없이 동작한다 -->
-

## 원칙
<!-- 2~4개. "A 가 B 보다 우선" 꼴. 에이전트가 되돌릴 수 있는 코드 분기를 스스로 정할 때 쓰는 기준 -->
-

## 위험 질문
<!-- 고객만 답할 수 있는 것 1~3개. 질문 — 지금의 가정 -->
- 없음

## 용어
<!-- 10개 안팎. 고객이 쓰는 말 — 한 줄 풀이 — 예시. 같은 대상은 끝까지 같은 말로 -->
-

## 가정
<!-- 3~5개. 가정 — 이게 보이면 생각을 바꾼다 -->
- 없음

## 변경 기록
- v1 (${date}) 처음 작성
`;
}

const now = () => new Date().toLocaleString('sv-SE').slice(0, 16);

function opt(argv, k) {
  const i = argv.indexOf(`--${k}`);
  return i >= 0 ? argv[i + 1] : undefined;
}

export function readFrame(dir) {
  const p = path.join(dir, FILE);
  return fs.existsSync(p) ? fs.readFileSync(p, 'utf8') : null;
}

function main() {
  const [cmd, dir, ...rest] = process.argv.slice(2);
  if (!cmd || !dir) {
    console.error('usage: frame.mjs <new|check|bump> <projectDir> [--title ... | --reason ...]');
    process.exit(64);
  }
  const file = path.join(dir, FILE);
  if (cmd === 'new') {
    if (fs.existsSync(file)) {
      console.log(`이미 있음: ${file} (덮어쓰지 않음)`);
      return;
    }
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(file, template(opt(rest, 'title') ?? path.basename(path.resolve(dir)), now()));
    console.log(file);
    return;
  }
  const text = readFrame(dir);
  if (text == null) {
    console.error(`${file} 없음 — frame.mjs new 먼저`);
    process.exit(1);
  }
  if (cmd === 'check') {
    const errors = validateFrame(text);
    if (errors.length) {
      console.error(`[FRAME 검사 실패] ${errors.length}건:`);
      for (const x of errors) console.error(`  - ${x}`);
      process.exit(1);
    }
    console.log(`FRAME 검사 통과 (v${parseFrame(text).version})`);
    return;
  }
  if (cmd === 'bump') {
    try {
      const out = bumpFrame(text, opt(rest, 'reason'), now());
      fs.writeFileSync(file, out);
      console.log(`v${parseFrame(out).version}`);
    } catch (err) {
      console.error(err.message);
      process.exit(1);
    }
    return;
  }
  console.error(`알 수 없는 명령: ${cmd}`);
  process.exit(64);
}

if (import.meta.url === `file://${process.argv[1]}`) main();
