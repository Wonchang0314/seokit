#!/usr/bin/env node
// 지휘자(/fde)가 읽는 "지금 어디, 다음 무엇". 읽기 전용이고, 장부 없이 파일 상태에서 계산한다.
//
//   node status.mjs <projectDir> [--json]
//
// 과제 시작: FRAME.md 가 있고 검사를 통과했나
// 모듈 루프: spec/module-N-*.md 마다 합의 → 구현 → 검증 → 완료 (spec.mjs moduleStates)
// 다음 한 걸음: FRAME 이 먼저, 그다음 번호가 가장 작은 끝나지 않은 모듈의 단계

import fs from 'node:fs';
import path from 'node:path';
import { readFrame, parseFrame, validateFrame } from './frame.mjs';
import { moduleStates } from './spec.mjs';
import { readRecords } from './decisions.mjs';

const section = (text, h) => new RegExp(`^##\\s+${h}\\s*\\n([\\s\\S]*?)(?=^##\\s|(?![\\s\\S]))`, 'm').exec(text.replace(/<!--[\s\S]*?-->/g, ''))?.[1] ?? '';
const bullets = (s) => s.split('\n').map((l) => /^[-*]\s+(.+)$/.exec(l.trim())?.[1]).filter((l) => l && l !== '없음');

// 순수 함수. 상태 → 다음 한 걸음 { skill, why }
export function nextStep({ frame, modules }) {
  if (!frame.exists) return { skill: '/fde-frame', why: 'FRAME.md 가 없음 — 고객 문제 한 줄·대체할 업무 흐름·완료 기준·범위 경계부터 (자료를 아직 안 읽었으면 /fde-brief 먼저)' };
  if (frame.errors.length) return { skill: '/fde-frame', why: `FRAME 빈칸 ${frame.errors.length}건 — ${frame.errors[0]}` };
  if (!modules.length) return { skill: '/fde-spec 1', why: 'FRAME 의 업무 흐름 첫 단계를 모듈 1 스펙으로 (규칙 표 + 흐름도)' };
  const m = modules.find((x) => x.stage !== '완료');
  if (!m) return { skill: '/fde-report → /fde-pitch', why: '스펙의 모든 모듈이 완료 — 범위 경계 안에 남은 업무가 있으면 /fde-spec 으로 다음 모듈, 없으면 보고·발표' };
  const label = `M${m.no ?? '?'} ${m.name}`;
  if (m.stage === '합의') return { skill: `/fde-spec ${m.no ?? ''}`.trim(), why: `${label} 스펙 — ${m.structure[0]}` };
  if (m.stage === '구현') return { skill: 'writing-tests', why: `${label} — 테스트 없는 규칙 ${m.untested.join(', ')} 부터 (테스트 이름에 규칙 ID)${m.reopened ? ' · 완료 뒤 규칙이 늘었음' : ''}` };
  return { skill: 'typecheck·lint·test', why: `${label} — 규칙마다 테스트 있음. 프로젝트의 typecheck·lint·test 를 통과시킨 뒤 spec.mjs done ${m.file}` };
}

export function collect(dir) {
  const ft = readFrame(dir);
  const pf = ft ? parseFrame(ft) : null;
  const frame = ft
    ? { exists: true, version: pf.version, updated: pf.updated, problem: pf.problem, errors: validateFrame(ft) }
    : { exists: false, version: null, updated: null, problem: '', errors: [] };
  const modules = moduleStates(dir);
  const hp = path.join(dir, 'HANDOFF.md');
  const ht = fs.existsSync(hp) ? fs.readFileSync(hp, 'utf8') : '';
  const handoff = { exists: Boolean(ht), inProgress: bullets(section(ht, '진행 중')).slice(0, 3), next: bullets(section(ht, '다음 한 걸음'))[0] ?? null, blocked: bullets(section(ht, '막힌 것')) };
  const provisional = readRecords(dir).filter((r) => r.status === 'provisional').map((r) => ({ id: r.id, title: r.question, unblockBy: r.provisional?.unblockBy ?? '' }));
  const title = pf?.title || /^#\s+(?:이어받기\s*[—-]\s*)?(.+)$/m.exec(ht)?.[1]?.trim() || path.basename(path.resolve(dir));
  const state = { dir, title, frame, modules, handoff, provisional };
  return { ...state, next: nextStep(state) };
}

const MARK = { 합의: '②합의', 구현: '③구현', 검증: '④검증', 완료: '✅완료' };

export function render(s) {
  const out = [];
  out.push(`${s.title}${s.frame.problem ? ` · 문제 v${s.frame.version}: "${s.frame.problem}"` : ''}`);
  out.push(s.frame.exists
    ? `과제 시작  ${s.frame.errors.length ? `⚠ FRAME v${s.frame.version} 빈칸 ${s.frame.errors.length}건` : `✅ FRAME v${s.frame.version} (${s.frame.updated})`}`
    : '과제 시작  ○ FRAME 없음');
  if (s.modules.length) {
    out.push(`모듈 루프  ${s.modules.map((m) => `M${m.no ?? '?'} ${m.name} ${MARK[m.stage]}`).join(' │ ')}`);
    for (const m of s.modules.filter((x) => x.stage === '구현')) out.push(`  M${m.no} 규칙 ${m.rules.length}개 중 테스트 있는 것 ${m.rules.length - m.untested.length}개 (없음: ${m.untested.join(', ')})`);
  } else out.push('모듈 루프  ○ 스펙 없음');
  if (s.handoff.inProgress.length) out.push(`진행 중    ${s.handoff.inProgress.join(' / ')}`);
  if (s.handoff.blocked.length) out.push(`막힌 것    ${s.handoff.blocked.join(' / ')}`);
  for (const p of s.provisional) out.push(`임시 결정  ${p.id} ${p.title}${p.unblockBy ? ` — 확정하려면 ${p.unblockBy}` : ''}`);
  out.push(`다음 한 걸음: ${s.next.skill} — ${s.next.why}`);
  if (s.handoff.next) out.push(`HANDOFF 의 다음 한 걸음: ${s.handoff.next}`);
  return out.join('\n');
}

function main() {
  const [dir, ...rest] = process.argv.slice(2);
  if (!dir) {
    console.error('usage: status.mjs <projectDir> [--json]');
    process.exit(64);
  }
  const s = collect(dir);
  console.log(rest.includes('--json') ? JSON.stringify(s, null, 2) : render(s));
}

if (import.meta.url === `file://${process.argv[1]}`) main();
