#!/usr/bin/env node
// 모듈 스펙(spec/module-N-<slug>.md) — "지금 이 모듈이 어떻게 동작하는가"의 정본.
// 결정의 이유·버린 안은 결정 기록(decisions/)에 두고, 스펙은 결과 규칙과 흐름도만 적는다.
//
//   node spec.mjs new   <projectDir> --no 1 --name 수집   → 템플릿 생성(덮어쓰지 않음)
//   node spec.mjs check <projectDir> [spec/module-1-수집.md]  → 검사. 실패 exit 1
//   node spec.mjs tests <projectDir> [spec/module-1-수집.md]  → 모듈 완료 검사: 위 검사 + 규칙마다 테스트가 있나. 실패 exit 1
//   node spec.mjs done  <projectDir> spec/module-1-수집.md    → tests 가 통과하면 제목 아래에 "완료: 날짜" 를 쓴다. 실패 exit 1
//
// 모듈 루프의 단계(moduleStates — fde 지휘자가 읽는다. 장부 없이 파일 상태에서 계산한다):
//   합의 — 스펙 검사 실패(규칙 표·흐름도가 아직 없음) / 구현 — 테스트 없는 규칙이 있음
//   검증 — 규칙마다 테스트가 있지만 "완료" 표시 전(typecheck·lint·test 를 돌려 통과시킨다) / 완료 — 표시 있음
//   "완료" 뒤에 규칙이 늘어 테스트가 빠지면 다시 구현으로 돌아간다.
//
// 검사(구조만):
//   - 목적·규칙·흐름 절이 있고, 흐름 절에 mermaid 그림이 있다
//   - 규칙 표의 규칙 ID(M1-2 모양)는 모두 흐름도에 나온다 → 그림이 규칙보다 낡으면 바로 드러난다
//   - 흐름도에 나오는 규칙 ID 는 규칙 표에 있다 → 지운 규칙이 그림에 남지 않는다
//   - 스펙이 가리키는 결정(D0001)은 있고, 대체된 결정이 아니다
// tests(모듈을 "완료"라고 하기 전에만. 설계 중에는 테스트가 없는 게 정상이라 check 에 넣지 않는다):
//   - 규칙 표의 규칙 ID 마다, 그 ID 를 담은 테스트 파일이 하나 이상 있다
//     → 테스트가 모두 통과해도 규칙 하나를 아예 안 만든 경우를 잡는다. 테스트 실행 자체는 프로젝트 명령으로 한다.

import fs from 'node:fs';
import path from 'node:path';
import { readRecords } from './decisions.mjs';

export const DIR = 'spec';
const RULE_ID = /\b(M\d+-\d+[a-z]?)\b/g;
const DEC_ID = /\bD\d{4}\b/g;

function sections(text) {
  const out = {};
  let cur = null;
  for (const line of text.split('\n')) {
    const h2 = /^##\s+(?:\d+\.\s*)?(.+?)\s*(\(.*\))?$/.exec(line);
    if (h2) out[(cur = h2[1].trim())] = [];
    else if (cur) out[cur].push(line);
  }
  for (const k of Object.keys(out)) out[k] = out[k].join('\n');
  return out;
}

const mermaidBlocks = (s) => [...(s ?? '').matchAll(/```mermaid\n([\s\S]*?)```/g)].map((m) => m[1]);
const ids = (s, re) => new Set([...(s ?? '').matchAll(re)].map((m) => m[1] ?? m[0]));

// 규칙 표 첫 칸의 ID 만 "정의된 규칙"으로 본다(본문에서 다른 모듈 규칙을 언급하는 것과 구분).
function ruleTableIds(s) {
  const out = new Set();
  for (const line of (s ?? '').split('\n')) {
    const m = /^\|\s*(M\d+-\d+[a-z]?)\s*\|/.exec(line);
    if (m) out.add(m[1]);
  }
  return out;
}

// 순수 함수. records: decisions.mjs 의 readRecords 결과.
export function validateSpec(text, file, records = []) {
  const e = [];
  const s = sections(text);
  for (const k of ['목적', '규칙', '흐름']) if (!(k in s)) e.push(`${file} "## ${k}" 절 없음`);
  const blocks = mermaidBlocks(s['흐름']);
  if ('흐름' in s && !blocks.length) e.push(`${file} 흐름 절에 \`\`\`mermaid 그림 없음 (flowchart 또는 stateDiagram)`);
  const rules = ruleTableIds(s['규칙']);
  if ('규칙' in s && !rules.size) e.push(`${file} 규칙 표에 규칙 ID 가 없음 — 첫 칸에 M1-1 모양`);
  const drawn = ids(blocks.join('\n'), RULE_ID);
  for (const r of rules) if (blocks.length && !drawn.has(r)) e.push(`${file} 규칙 ${r} 이 흐름도에 없음 — 분기 이름에 ${r} 를 넣을 것`);
  for (const r of drawn) if (!rules.has(r)) e.push(`${file} 흐름도의 ${r} 가 규칙 표에 없음 — 지운 규칙이면 그림에서도 지울 것`);
  if (records.length) {
    const byId = new Map(records.map((r) => [r.id, r]));
    for (const d of ids(text, DEC_ID)) {
      const r = byId.get(d);
      if (!r) e.push(`${file} 결정 ${d} 가 decisions/ 에 없음`);
      else if (r.status === 'superseded') e.push(`${file} 대체된 결정 ${d} 를 가리킴 — ${r.supersededBy} 로 바꾸고 규칙도 맞출 것`);
    }
  }
  return e;
}

const TEST_FILE = /\.(test|spec)\.[cm]?[jt]sx?$/;
const SKIP_DIRS = new Set(['node_modules', '.git', 'dist', 'build', 'coverage', '.fde', 'spec', 'decisions', 'report', 'pitch']);

// 과제 폴더 아래의 테스트 파일(*.test.* · *.spec.*, 또는 tests/ · __tests__/ 아래의 js·ts 파일)
export function testFiles(dir) {
  const out = [];
  const walk = (d, inTests) => {
    for (const ent of fs.readdirSync(d, { withFileTypes: true })) {
      if (ent.isDirectory()) {
        if (!SKIP_DIRS.has(ent.name)) walk(path.join(d, ent.name), inTests || ent.name === 'tests' || ent.name === '__tests__');
      } else if (TEST_FILE.test(ent.name) || (inTests && /\.[cm]?[jt]sx?$/.test(ent.name))) {
        out.push(path.join(d, ent.name));
      }
    }
  };
  if (fs.existsSync(dir)) walk(dir, false);
  return out.sort();
}

// 순수 함수. testTexts: [{ file, text }]
export function untestedRules(text, file, testTexts) {
  const rules = ruleTableIds(sections(text)['규칙']);
  const found = new Set();
  for (const t of testTexts) for (const r of ids(t.text, RULE_ID)) found.add(r);
  return [...rules].filter((r) => !found.has(r)).map((r) => `${file} 규칙 ${r} 의 테스트가 없음 — 테스트 이름에 ${r} 를 넣을 것`);
}

export function checkTests(dir, only) {
  const files = only ? [only] : specFiles(dir);
  const structure = checkSpecs(dir, only);
  const texts = testFiles(dir).map((f) => ({ file: f, text: fs.readFileSync(f, 'utf8') }));
  return [...structure, ...files.flatMap((f) => untestedRules(fs.readFileSync(path.join(dir, f), 'utf8'), f, texts))];
}

const DONE_RE = /^완료\s*[:：]\s*(\S.*)$/m;

export function doneOf(text) {
  return DONE_RE.exec(text)?.[1]?.trim() ?? null;
}

// 순수 함수. 제목(# …) 바로 아래에 "완료: 날짜" 를 넣거나 바꾼다.
export function markDone(text, date) {
  if (DONE_RE.test(text)) return text.replace(DONE_RE, `완료: ${date}`);
  return text.replace(/^(#\s+.*\n)/m, `$1\n완료: ${date}\n`);
}

export function moduleStates(dir) {
  const records = readRecords(dir);
  const texts = testFiles(dir).map((f) => ({ file: f, text: fs.readFileSync(f, 'utf8') }));
  return specFiles(dir).map((file) => {
    const text = fs.readFileSync(path.join(dir, file), 'utf8');
    const m = /module-(\d+)-(.+)\.md$/.exec(file);
    const rules = [...ruleTableIds(sections(text)['규칙'])];
    const structure = validateSpec(text, file, records);
    const untested = untestedRules(text, file, texts).map((x) => /규칙 (\S+) 의/.exec(x)[1]);
    const done = doneOf(text);
    const stage = structure.length ? '합의' : untested.length ? '구현' : done ? '완료' : '검증';
    return { file, no: m ? Number(m[1]) : null, name: m ? m[2] : file, rules, untested, structure, done, reopened: Boolean(done) && stage !== '완료', stage };
  }).sort((a, b) => (a.no ?? 1e9) - (b.no ?? 1e9));
}

export function specFiles(dir) {
  const d = path.join(dir, DIR);
  return fs.existsSync(d) ? fs.readdirSync(d).filter((f) => f.endsWith('.md')).sort().map((f) => `${DIR}/${f}`) : [];
}

export function checkSpecs(dir, only) {
  const files = only ? [only] : specFiles(dir);
  if (!files.length) return [`${DIR}/ 에 스펙이 없음`];
  const records = readRecords(dir);
  return files.flatMap((f) => validateSpec(fs.readFileSync(path.join(dir, f), 'utf8'), f, records));
}

export function template(no, name) {
  const M = `M${no}`;
  return `# 모듈 ${no} ${name}

<!-- 이 문서는 지금의 정의만 적는다. 왜 그렇게 정했는지·버린 안은 decisions/ 의 결정 기록에 두고 여기서는 D0001 처럼 가리킨다.
     결정이 바뀌면 이 문서를 고쳐 쓰고(옛 내용을 남기지 않는다) 새 결정 기록을 가리킨다. -->

## 목적
<!-- 한두 문장: 무엇을 받아 무엇을 내보내고, 사람은 어디서 개입하나 -->

## 규칙
| ID | 규칙 | 결정 |
|---|---|---|
| ${M}-1 | <!-- 결과만 한 줄. 예: 바꿀 수 없는 행만 보류하고 나머지는 등록 --> | D0001 |

## 흐름
<!-- 분기마다 규칙 ID 를 적는다. 테스트 이름에도 같은 ID 를 넣어 그림→코드→테스트를 같은 번호로 찾는다. -->
\`\`\`mermaid
flowchart TD
  A[입력] --> B{${M}-1 바꿀 수 있나?}
  B -- 예 --> C[등록]
  B -- 아니오 --> D[보류]
\`\`\`

## 화면
<!-- 화면 이름·탭·버튼과 누르면 일어나는 일 -->

## 서버·데이터
<!-- API·저장 모양. 없으면 지운다 -->

## 시험
<!-- 테스트 파일과, 규칙 ID 별로 어떤 경계값을 보나 -->

## 고객 확인 대기
<!-- 지금은 가정으로 둔 것. 질문과 지금의 가정 -->
`;
}

function opt(argv, k) {
  const i = argv.indexOf(`--${k}`);
  return i >= 0 ? argv[i + 1] : undefined;
}

function main() {
  const [cmd, dir, ...rest] = process.argv.slice(2);
  if (!cmd || !dir) {
    console.error('usage: spec.mjs <new|check|tests|done> <projectDir> [--no N --name 이름 | spec/파일.md]');
    process.exit(64);
  }
  if (cmd === 'new') {
    const no = opt(rest, 'no');
    const name = opt(rest, 'name');
    if (!no || !name) {
      console.error('--no 와 --name 필요');
      process.exit(64);
    }
    const file = path.join(dir, DIR, `module-${no}-${name.trim().replace(/\s+/g, '-')}.md`);
    if (fs.existsSync(file)) {
      console.log(`이미 있음: ${file} (덮어쓰지 않음)`);
      return;
    }
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, template(no, name));
    console.log(file);
    return;
  }
  if (cmd === 'check' || cmd === 'tests') {
    const only = rest.find((a) => a.endsWith('.md'));
    const errors = cmd === 'check' ? checkSpecs(dir, only) : checkTests(dir, only);
    const label = cmd === 'check' ? '스펙 검사' : '모듈 완료 검사';
    if (errors.length) {
      console.error(`[${label} 실패] ${errors.length}건:`);
      for (const x of errors) console.error(`  - ${x}`);
      process.exit(1);
    }
    console.log(`${label} 통과`);
    return;
  }
  if (cmd === 'done') {
    const only = rest.find((a) => a.endsWith('.md'));
    if (!only) {
      console.error('완료로 표시할 스펙 파일을 지정: spec/module-N-이름.md');
      process.exit(64);
    }
    const errors = checkTests(dir, only);
    if (errors.length) {
      console.error(`[완료 표시 안 함] 모듈 완료 검사 실패 ${errors.length}건:`);
      for (const x of errors) console.error(`  - ${x}`);
      process.exit(1);
    }
    const f = path.join(dir, only);
    fs.writeFileSync(f, markDone(fs.readFileSync(f, 'utf8'), new Date().toLocaleString('sv-SE').slice(0, 10)));
    console.log(`완료 표시: ${only}`);
    return;
  }
  console.error(`알 수 없는 명령: ${cmd}`);
  process.exit(64);
}

if (import.meta.url === `file://${process.argv[1]}`) main();
