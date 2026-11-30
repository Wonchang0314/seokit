#!/usr/bin/env node
// FDE 과제 장부(.fde/ledger.json) 관리 + 단계 게이트.
// 게이트는 모델 판단이 아니라 이 스크립트의 exit code로 결정한다 (결정성).
//
//   init    <projectDir> --id 00017 --title "..." --source <실습.md>
//   set     <projectDir> <stage> <status> [--file <path>]... [--date YYYY-MM-DD] [--note "..."]
//   require <projectDir> <stage> [--date YYYY-MM-DD]   # 통과 exit 0, 막힘 exit 2 + 이유
//   status  <projectDir>
//   path    <projectDir> <stage> [--date YYYY-MM-DD]   # 해당 단계 산출물 기본 경로 출력
//   next    <projectDir> [--date YYYY-MM-DD]           # 지금 할 단계와 이유 (fde 안내 스킬용)

import fs from 'node:fs';
import path from 'node:path';
import { validateDecisions, decisionsStatus } from './decisions.mjs';
import { validateBrief, validateCheckin, validateCheckout } from './render.mjs';
import { checkScaffold } from './scaffold.mjs';
import { validateTrace, loadTraceCtx } from './trace.mjs';
import { validateDefend } from './defend.mjs';
import { checkPitch } from './pitch.mjs';

export const STAGES = ['brief', 'checkin', 'decide', 'scaffold', 'trace', 'checkout', 'defend', 'pitch'];
export const STATUSES = ['pending', 'draft', 'provisional', 'done'];
// 하루 단위로 다시 쓰는 단계: days[date][stage] 에 기록한다.
export const DAILY = new Set(['checkin', 'checkout', 'defend']);

// 각 단계를 시작하기 전에 충족해야 할 선행 조건.
// decide 는 선택 단계다. 학습자가 직접 부를 때만 하고, 다음 단계를 막지 않는다(defend 만 공격할 결정이 있어야 열린다).
// 임시 결정(provisional)이 기록돼 있으면 이후 산출물에 반드시 노출된다.
export const OPTIONAL = new Set(['decide']);
export const GATES = {
  brief: [],
  checkin: [{ stage: 'brief', ok: ['done'] }],
  decide: [{ stage: 'checkin', ok: ['done'], today: true }],
  scaffold: [{ stage: 'brief', ok: ['done'] }],
  trace: [{ stage: 'scaffold', ok: ['done'] }],
  checkout: [{ stage: 'checkin', ok: ['done'], today: true }],
  defend: [{ stage: 'decide', ok: ['done', 'provisional'] }],
  pitch: [
    { stage: 'trace', ok: ['done'] },
    { stage: 'checkout', ok: ['done'], today: true },
  ],
};

const today = () => new Date().toLocaleDateString('sv-SE'); // YYYY-MM-DD, 로컬 기준
const compact = (d) => d.replaceAll('-', '');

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

export function stageRecord(ledger, stage, date) {
  if (DAILY.has(stage)) return ledger.days?.[date]?.[stage] ?? { status: 'pending' };
  return ledger.stages?.[stage] ?? { status: 'pending' };
}

// 순수 함수: 테스트 대상. 막힌 이유 목록을 돌려준다(빈 배열 = 통과).
export function checkGate(ledger, stage, date) {
  if (!GATES[stage]) return [`알 수 없는 단계: ${stage}`];
  const reasons = [];
  for (const g of GATES[stage]) {
    const rec = stageRecord(ledger, g.stage, date); // DAILY 단계는 stageRecord가 date로 조회
    if (!g.ok.includes(rec.status)) {
      const when = g.today && DAILY.has(g.stage) ? ` (${date})` : '';
      reasons.push(`${g.stage}${when} 상태가 '${rec.status}' — 필요: ${g.ok.join(' | ')}`);
    }
  }
  return reasons;
}

export function checkDecideRecord(dir, wanted) {
  const p = path.join(dir, '.fde', 'decisions.json');
  if (!fs.existsSync(p)) return [`${p} 없음`];
  const doc = JSON.parse(fs.readFileSync(p, 'utf8'));
  const bp = path.join(dir, '.fde', 'brief.json');
  const brief = fs.existsSync(bp) ? JSON.parse(fs.readFileSync(bp, 'utf8')) : null;
  const errs = validateDecisions(doc, brief);
  if (!errs.length && decisionsStatus(doc) !== wanted) {
    errs.push(`결정 기록상 상태는 '${decisionsStatus(doc)}' — '${wanted}' 로 기록할 수 없음 (임시 결정을 숨기지 않는다)`);
  }
  return errs;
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
  checkin: (dir, date) => {
    const c = readIf(fdeFile(dir, `checkin-${compact(date)}.json`));
    return c ? validateCheckin(c, readIf(fdeFile(dir, 'brief.json'))) : [`.fde/checkin-${compact(date)}.json 없음`];
  },
  decide: (dir, _date, status) => checkDecideRecord(dir, status),
  scaffold: (dir) => checkScaffold(dir),
  trace: (dir) => {
    const t = readIf(fdeFile(dir, 'trace.json'));
    if (!t) return ['.fde/trace.json 없음'];
    const errs = validateTrace(t, loadTraceCtx(dir));
    if (!t.run) errs.push('테스트 실행 기록(run) 없음 — trace.mjs 를 --no-run 없이 실행할 것');
    if (!fs.existsSync(path.join(dir, 'analysis.md'))) errs.push('analysis.md 없음');
    return errs;
  },
  checkout: (dir, date) => {
    const c = readIf(fdeFile(dir, `checkout-${compact(date)}.json`));
    if (!c) return [`.fde/checkout-${compact(date)}.json 없음`];
    return validateCheckout(c, readIf(fdeFile(dir, `checkin-${compact(date)}.json`)), readIf(fdeFile(dir, 'decisions.json')));
  },
  defend: (dir, date) => {
    const d = readIf(fdeFile(dir, `defend-${compact(date)}.json`));
    return d ? validateDefend(d, readIf(fdeFile(dir, 'decisions.json')), readIf(fdeFile(dir, 'brief.json'))) : [`.fde/defend-${compact(date)}.json 없음`];
  },
  pitch: (dir, date) => checkPitch(dir, date),
};

const passed = (stage, rec) => (stage === 'decide' ? ['done', 'provisional'] : ['done']).includes(rec.status);

const HINT = {
  brief: '실습 문서를 요약하고 장부를 연다',
  checkin: '오늘의 약속(받을 사람·완료 조건·기한·보류)을 쓴다',
  decide: '(선택) 설계 갈림길마다 선택·근거·버린 안·반증 조건을 먼저 쓰고 반박을 견딘다',
  scaffold: 'React 뼈대·경계값 fixture·faker 시드·RED 테스트를 만든다',
  trace: '요구→모듈→코드→테스트→화면을 잇고 테스트를 실제로 돌린다',
  checkout: '아침 약속과 실제 결과를 대조하고 재합의·학습을 남긴다',
  defend: '고객 실무 책임자·선임 FDE 질문에 내 말로 답한다',
  pitch: '1쪽 품의서와 HTML 슬라이드를 만든다 (제출일)',
};

// 순수 함수: 다음에 할 단계. 하루 흐름 순서대로, 아직 안 끝났고 게이트가 열린 첫 단계.
export function nextStep(ledger, date) {
  const open = [];
  for (const s of STAGES) {
    const rec = stageRecord(ledger, s, date);
    if (passed(s, rec) || OPTIONAL.has(s)) continue;
    // 하지 않은 선택 단계에 기대는 단계(defend)는 권하지 않는다.
    if (GATES[s].some((g) => OPTIONAL.has(g.stage) && !g.ok.includes(stageRecord(ledger, g.stage, date).status))) continue;
    const blocked = checkGate(ledger, s, date);
    if (!blocked.length) return { stage: s, hint: HINT[s], status: rec.status };
    open.push({ stage: s, blocked });
  }
  return open.length ? { stage: null, hint: '열린 단계 없음 — 막힌 단계의 선행 조건을 먼저', blockedBy: open } : { stage: null, hint: '모든 단계 완료' };
}

export function defaultPath(stage, date) {
  const d = compact(date);
  const map = {
    brief: '.fde/brief.html',
    checkin: `.fde/checkin-${d}.html`,
    decide: '.fde/decisions.md',
    trace: 'analysis.md',
    checkout: `.fde/checkout-${d}.html`,
    defend: `.fde/defend-${d}.md`,
    pitch: 'pitch/index.html',
    scaffold: 'app/',
  };
  return map[stage];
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
    console.error('usage: fde-ledger.mjs <init|set|require|status|path|next> <projectDir> ...');
    process.exit(64);
  }
  const date = opt.date ?? today();

  if (cmd === 'init') {
    fs.mkdirSync(path.join(dir, '.fde'), { recursive: true });
    if (opt.source) fs.copyFileSync(opt.source, path.join(dir, '.fde', 'source.md'));
    const p = ledgerPath(dir);
    if (fs.existsSync(p)) {
      console.log(`이미 있음: ${p} (덮어쓰지 않음)`);
      return;
    }
    const stages = Object.fromEntries(
      STAGES.filter((s) => !DAILY.has(s)).map((s) => [s, { status: 'pending' }]),
    );
    save(dir, {
      schema: 'fde-ledger/1',
      practiceId: opt.id ?? null,
      title: opt.title ?? null,
      createdAt: new Date().toISOString(),
      stages,
      days: {},
    });
    console.log(`생성: ${p}`);
    return;
  }

  const ledger = load(dir);

  if (cmd === 'set') {
    const [, stage, status] = pos;
    if (!STAGES.includes(stage)) throw new Error(`알 수 없는 단계: ${stage}`);
    if (!STATUSES.includes(status)) throw new Error(`알 수 없는 상태: ${status}`);
    if (status === 'provisional' && stage !== 'decide') throw new Error('provisional 은 decide 전용 상태');
    if (status === 'done' || status === 'provisional') {
      // 하드 게이트: 산출물을 장부가 직접 다시 검사한다. 모델이 상태만 바꿔 넘어갈 수 없다.
      const errs = HARD_CHECKS[stage](dir, date, status);
      if (errs.length) {
        console.error(`[게이트 차단] ${stage} 를 '${status}' 로 기록할 수 없습니다:`);
        for (const r of errs) console.error(`  - ${r}`);
        process.exit(2);
      }
    }
    const rec = { status, at: new Date().toISOString(), files: opt.file };
    if (opt.note) rec.note = opt.note;
    if (DAILY.has(stage)) {
      ledger.days[date] ??= {};
      ledger.days[date][stage] = rec;
    } else ledger.stages[stage] = rec;
    save(dir, ledger);
    console.log(`${stage}${DAILY.has(stage) ? ` (${date})` : ''} → ${status}`);
    return;
  }

  if (cmd === 'require') {
    const stage = pos[1];
    const reasons = checkGate(ledger, stage, date);
    if (reasons.length) {
      console.error(`[게이트 차단] ${stage} 를 시작할 수 없습니다:`);
      for (const r of reasons) console.error(`  - ${r}`);
      process.exit(2);
    }
    console.log(`[게이트 통과] ${stage}`);
    return;
  }

  if (cmd === 'next') {
    const n = nextStep(ledger, date);
    if (n.stage) console.log(`next=${n.stage}\n/fde-${n.stage} — ${n.hint}${n.status !== 'pending' ? ` (현재 ${n.status})` : ''}`);
    else {
      console.log(`next=none\n${n.hint}`);
      for (const b of n.blockedBy ?? []) console.log(`  ${b.stage}: ${b.blocked.join('; ')}`);
    }
    const prov = ledger.stages?.decide?.status === 'provisional';
    if (prov) console.log('주의: decide 가 임시 결정(provisional) — checkout·pitch 에 그대로 노출된다');
    return;
  }

  if (cmd === 'path') {
    console.log(defaultPath(pos[1], date));
    return;
  }

  if (cmd === 'status') {
    console.log(`과제 ${ledger.practiceId ?? '?'} · ${ledger.title ?? ''}`);
    for (const s of STAGES) {
      const rec = stageRecord(ledger, s, date);
      const blocked = checkGate(ledger, s, date).length ? ' (선행 미충족)' : OPTIONAL.has(s) ? ' (선택)' : '';
      console.log(`  ${s.padEnd(9)} ${rec.status.padEnd(11)}${DAILY.has(s) ? ` [${date}]` : ''}${blocked}`);
    }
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
