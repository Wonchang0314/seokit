#!/usr/bin/env node
// FDE 과제 장부(.fde/ledger.json) — 단계 상태 기록 + 기록 전 재검사.
// 단계 순서를 강제하는 게이트는 없다. 단계는 아무 때나 시작할 수 있고, done 으로 기록할 때만
// 장부가 산출물을 직접 다시 검사한다(HARD_CHECKS). 진행 중 작업·다음 한 걸음은 HANDOFF.md 가 맡는다.
//
//   init    <projectDir> --id 00017 --title "..." --source <실습.md>
//   set     <projectDir> <stage> <status> [--file <path>]... [--note "..."]
//   status  <projectDir>
//   path    <projectDir> <stage>     # 해당 단계 산출물 기본 경로 출력
//   next    <projectDir>             # 아직 done 이 아닌 첫 단계 (권고일 뿐, 막지 않음)

import fs from 'node:fs';
import path from 'node:path';
import { loadDecisions, decisionsStatus } from './decisions.mjs';
import { validateBrief } from './render.mjs';
import { checkScaffold } from './scaffold.mjs';
import { validateTrace, loadTraceCtx } from './trace.mjs';
import { checkPitch } from './pitch.mjs';

export const STAGES = ['brief', 'scaffold', 'trace', 'pitch'];
export const STATUSES = ['pending', 'draft', 'done'];

export function ledgerPath(dir) {
  return path.join(dir, '.fde', 'ledger.json');
}

export function load(dir) {
  const p = ledgerPath(dir);
  if (!fs.existsSync(p)) throw new Error(`장부 없음: ${p} — 먼저 fde-brief(init)를 실행하세요.`);
  return JSON.parse(fs.readFileSync(p, 'utf8'));
}

function save(dir, ledger) {
  fs.writeFileSync(ledgerPath(dir), JSON.stringify(ledger, null, 2) + '\n');
}

export function stageRecord(ledger, stage) {
  return ledger.stages?.[stage] ?? { status: 'pending' };
}

const readIf = (p) => (fs.existsSync(p) ? JSON.parse(fs.readFileSync(p, 'utf8')) : null);
const fdeFile = (dir, name) => path.join(dir, '.fde', name);

// 단계별 재검사: set <stage> done 을 기록하기 전에 장부가 산출물을 직접 다시 검사한다.
// 모델이 상태만 바꿔 다음 단계로 넘어갈 수 없다. 빈 배열 = 통과.
export const HARD_CHECKS = {
  brief: (dir) => {
    const b = readIf(fdeFile(dir, 'brief.json'));
    return b ? validateBrief(b) : ['.fde/brief.json 없음'];
  },
  scaffold: (dir) => checkScaffold(dir),
  trace: (dir) => {
    const t = readIf(fdeFile(dir, 'trace.json'));
    if (!t) return ['.fde/trace.json 없음'];
    const errs = validateTrace(t, loadTraceCtx(dir));
    if (!t.run) errs.push('테스트 실행 기록(run) 없음 — trace.mjs 를 --no-run 없이 실행할 것');
    if (!fs.existsSync(path.join(dir, 'analysis.md'))) errs.push('analysis.md 없음');
    return errs;
  },
  pitch: (dir) => checkPitch(dir),
};

const HINT = {
  brief: '실습 문서를 요약하고 장부를 연다',
  scaffold: 'React 뼈대·경계값 fixture·faker 시드·RED 테스트를 만든다',
  trace: '요구→모듈→코드→테스트→화면을 잇고 테스트를 실제로 돌린다',
  pitch: '1쪽 품의서와 HTML 슬라이드를 만든다 (제출일)',
};

// 순수 함수: 아직 done 이 아닌 첫 단계. 막지 않는 권고다.
export function nextStep(ledger) {
  for (const s of STAGES) {
    const rec = stageRecord(ledger, s);
    if (rec.status !== 'done') return { stage: s, hint: HINT[s], status: rec.status };
  }
  return { stage: null, hint: '모든 단계 완료' };
}

export function defaultPath(stage) {
  return { brief: '.fde/brief.html', scaffold: 'app/', trace: 'analysis.md', pitch: 'pitch/index.html' }[stage];
}

function parseArgs(argv) {
  const pos = [];
  const opt = { file: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith('--')) {
      const k = a.slice(2);
      const v = argv[++i];
      if (k === 'file') opt.file.push(v);
      else opt[k] = v;
    } else pos.push(a);
  }
  return { pos, opt };
}

function main() {
  const [cmd, ...rest] = process.argv.slice(2);
  const { pos, opt } = parseArgs(rest);
  const dir = pos[0];
  if (!cmd || !dir) {
    console.error('usage: fde-ledger.mjs <init|set|status|path|next> <projectDir> ...');
    process.exit(64);
  }

  if (cmd === 'init') {
    fs.mkdirSync(path.join(dir, '.fde'), { recursive: true });
    if (opt.source) fs.copyFileSync(opt.source, path.join(dir, '.fde', 'source.md'));
    const p = ledgerPath(dir);
    if (fs.existsSync(p)) {
      console.log(`이미 있음: ${p} (덮어쓰지 않음)`);
      return;
    }
    save(dir, {
      schema: 'fde-ledger/2',
      practiceId: opt.id ?? null,
      title: opt.title ?? null,
      createdAt: new Date().toISOString(),
      stages: Object.fromEntries(STAGES.map((s) => [s, { status: 'pending' }])),
    });
    console.log(`생성: ${p}`);
    return;
  }

  const ledger = load(dir);

  if (cmd === 'set') {
    const [, stage, status] = pos;
    if (!STAGES.includes(stage)) throw new Error(`알 수 없는 단계: ${stage} (${STAGES.join('|')})`);
    if (!STATUSES.includes(status)) throw new Error(`알 수 없는 상태: ${status} (${STATUSES.join('|')})`);
    if (status === 'done') {
      // 산출물을 장부가 직접 다시 검사한다. 모델이 상태만 바꿔 넘어갈 수 없다.
      const errs = HARD_CHECKS[stage](dir);
      if (errs.length) {
        console.error(`[기록 거부] ${stage} 를 done 으로 기록할 수 없습니다:`);
        for (const r of errs) console.error(`  - ${r}`);
        process.exit(2);
      }
    }
    const rec = { status, at: new Date().toISOString(), files: opt.file };
    if (opt.note) rec.note = opt.note;
    ledger.stages ??= {};
    ledger.stages[stage] = rec;
    save(dir, ledger);
    console.log(`${stage} → ${status}`);
    return;
  }

  if (cmd === 'next') {
    const n = nextStep(ledger);
    console.log(n.stage ? `next=${n.stage}\n/fde-${n.stage} — ${n.hint}${n.status !== 'pending' ? ` (현재 ${n.status})` : ''}` : `next=none\n${n.hint}`);
    const doc = loadDecisions(dir, readIf(fdeFile(dir, 'brief.json')));
    if (decisionsStatus(doc) === 'provisional') {
      const ids = doc.decisions.filter((d) => d.status === 'provisional').map((d) => d.id);
      console.log(`주의: 임시 결정 ${ids.join(', ')} — trace·pitch 에 그대로 노출된다`);
    }
    return;
  }

  if (cmd === 'path') {
    console.log(defaultPath(pos[1]));
    return;
  }

  if (cmd === 'status') {
    console.log(`과제 ${ledger.practiceId ?? '?'} · ${ledger.title ?? ''}`);
    for (const s of STAGES) console.log(`  ${s.padEnd(9)} ${stageRecord(ledger, s).status}`);
    return;
  }

  console.error(`알 수 없는 명령: ${cmd}`);
  process.exit(64);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  try {
    main();
  } catch (e) {
    console.error(e.message);
    process.exit(1);
  }
}
