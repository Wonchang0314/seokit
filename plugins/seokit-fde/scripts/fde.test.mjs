import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkGate } from './fde-ledger.mjs';
import { validateBrief, validateCheckin, CHECKIN_MAX } from './render.mjs';

const D = '2026-11-25';
const ledger = (stages = {}, days = {}) => ({
  stages: { brief: { status: 'pending' }, decide: { status: 'pending' }, scaffold: { status: 'pending' }, trace: { status: 'pending' }, pitch: { status: 'pending' }, ...stages },
  days,
});

test('checkin 은 brief done 전까지 막힌다', () => {
  assert.equal(checkGate(ledger(), 'checkin', D).length, 1);
  assert.deepEqual(checkGate(ledger({ brief: { status: 'done' } }), 'checkin', D), []);
});

test('decide 는 "오늘" 체크인이 있어야 열린다 — 어제 체크인은 무효', () => {
  const l = ledger({ brief: { status: 'done' } }, { '2026-11-24': { checkin: { status: 'done' } } });
  assert.equal(checkGate(l, 'decide', D).length, 1);
  l.days[D] = { checkin: { status: 'done' } };
  assert.deepEqual(checkGate(l, 'decide', D), []);
});

test('decide 는 선택 단계: scaffold·checkout 은 decide 없이 열리고 defend 는 막힌다', () => {
  const l = ledger({ brief: { status: 'done' } }, { [D]: { checkin: { status: 'done' } } });
  assert.deepEqual(checkGate(l, 'scaffold', D), []);
  assert.deepEqual(checkGate(l, 'checkout', D), []);
  assert.equal(checkGate(l, 'defend', D).length, 1);
  assert.equal(checkGate(ledger(), 'scaffold', D).length, 1);
});

test('pitch 는 trace·오늘 checkout 둘 다 필요', () => {
  assert.equal(checkGate(ledger(), 'pitch', D).length, 2);
});

const goodCheckin = {
  schema: 'fde-checkin/1', practiceId: '00017', date: D, memo: '아무 말이나 길게 써도 되는 원문 메모입니다. '.repeat(5),
  promise: '18시까지 선수금 경계값 6건 판정표를 선임에게 전달', receiver: '선임 FDE', use: '구버전 오류를 고객에게 설명',
  deadline: '18:00', done: ['경계값 6건 구·신 판정표 1장'], first: { item: '부호 조건 함수', why: '모든 집계의 기초' },
  hold: [{ item: '단수차이 계정', reason: '고객 답 없음', until: '재경팀 회신' }], risks: [{ if: '원장 구조 미확인', then: 'md 규격으로 가정 후 표시' }],
  assumptions: [{ text: '최종합계=수금-출고', status: '미확인' }],
};

test('정상 체크인은 통과', () => assert.deepEqual(validateCheckin(goodCheckin), []));

test(`체크인 한 칸이 ${CHECKIN_MAX}자를 넘으면 실패 (memo 는 예외)`, () => {
  const e = validateCheckin({ ...goodCheckin, promise: '가'.repeat(CHECKIN_MAX + 1) });
  assert.equal(e.length, 1);
  assert.match(e[0], /^promise /);
});

test('완료 조건이 활동형("~분석")이면 실패', () => {
  const e = validateCheckin({ ...goodCheckin, done: ['원장 구조 분석'] });
  assert.match(e.join(), /활동이다/);
});

test('요약에 없는 자료번호를 체크인이 인용하면 실패', () => {
  const brief = { meta: { practiceId: '00017' }, evidence: [{ id: '00002' }] };
  const e = validateCheckin({ ...goodCheckin, today: [{ item: 'x', evidenceIds: ['00009'] }] }, brief);
  assert.match(e.join(), /00009/);
});

test('brief: 모듈이 없는 근거 번호를 가리키면 실패', () => {
  const e = validateBrief({ schema: 'fde-brief/1', evidence: [{ id: '00001', fact: 'a', source: 'b' }], modules: [{ no: 1, name: 'm', plain: 'p', logic: 'l', evidenceIds: ['00007'] }] });
  assert.match(e.join(), /없는 자료번호 00007/);
});

// ---------- decisions ----------
import { validateDecisions, decisionsStatus } from './decisions.mjs';
import { checkDecideRecord } from './fde-ledger.mjs';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const brief17 = { meta: { practiceId: '00017' }, evidence: [{ id: '00002' }, { id: '00003' }] };
const goodDecision = () => ({
  id: 'D1', kind: 'judgment', question: '선수금 판정 조건', status: 'done',
  options: [{ label: '|합계| > 101' }, { label: '합계 > 101' }],
  choice: '합계 > 101', why: '음수는 못 받은 돈이라 부채가 아니다', evidenceIds: ['00002'],
  rejected: [{ option: '|합계| > 101', why: '-102 가 선수금이 된다' }],
  falsifier: '최종합계 정의가 출고-수금으로 확인되면 부호를 뒤집는다',
  invariant: '최종합계 ≤ 101 이면 선수금 0원', verify: '-500000,-102,-101,0,101,102 판정표',
  challenges: [{ q: '왜 101 초과인가?', answer: '단수차이 기준', verdict: 'pass' }],
});
const doc = (...ds) => ({ schema: 'fde-decisions/1', practiceId: '00017', decisions: ds });

test('완결된 결정은 통과하고 상태는 done', () => {
  assert.deepEqual(validateDecisions(doc(goodDecision()), brief17), []);
  assert.equal(decisionsStatus(doc(goodDecision())), 'done');
});

test('버린 안의 이유가 빠지면 실패', () => {
  const e = validateDecisions(doc({ ...goodDecision(), rejected: [] }), brief17);
  assert.match(e.join(), /버린 안 "\|합계\| > 101"/);
});

test('반증 조건·근거 자료번호가 없으면 실패, 요약에 없는 번호도 실패', () => {
  const e = validateDecisions(doc({ ...goodDecision(), falsifier: '', evidenceIds: ['00099'] }), brief17);
  assert.match(e.join(), /반증 조건 없음/);
  assert.match(e.join(), /요약에 없는 자료번호 00099/);
});

test('judgment 결정은 불변식과 검증 방법이 필수', () => {
  const e = validateDecisions(doc({ ...goodDecision(), invariant: '', verify: '' }), brief17);
  assert.equal(e.length, 2);
});

test('반박 라운드를 안 거쳤거나 마지막 판정이 weak 면 done 불가', () => {
  assert.match(validateDecisions(doc({ ...goodDecision(), challenges: [] })).join(), /반박 라운드 기록 없음/);
  const weak = { ...goodDecision(), challenges: [{ q: 'q', answer: 'a', verdict: 'weak' }] };
  assert.match(validateDecisions(doc(weak)).join(), /weak/);
});

test('임시 결정은 사유·확정 조건·당장의 가정만 있으면 통과, 전체 상태는 provisional', () => {
  const p = { id: 'D2', kind: 'policy', question: '단수차이 계정', status: 'provisional', options: [{ label: '잡이익' }, { label: '잡손실' }],
    provisional: { reason: '고객 답 없음', unblockBy: '재경팀 회신', assumeNow: '부호로 나눠 둘 다 표시' } };
  assert.deepEqual(validateDecisions(doc(goodDecision(), p), brief17), []);
  assert.equal(decisionsStatus(doc(goodDecision(), p)), 'provisional');
});

test('장부 하드 게이트: 임시 결정이 있는데 done 으로 기록하려 하면 거부', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fde-'));
  fs.mkdirSync(path.join(dir, '.fde'));
  const p = { ...goodDecision(), id: 'D2', status: 'provisional', provisional: { reason: 'r', unblockBy: 'u', assumeNow: 'a' } };
  fs.writeFileSync(path.join(dir, '.fde', 'decisions.json'), JSON.stringify(doc(goodDecision(), p)));
  assert.match(checkDecideRecord(dir, 'done').join(), /임시 결정을 숨기지 않는다/);
  assert.deepEqual(checkDecideRecord(dir, 'provisional'), []);
});

// ---------- brief 원본 대조 ----------
const minimalBrief = (over = {}) => ({
  schema: 'fde-brief/1', meta: { practiceId: '00022', company: 'c', title: 't', oneLiner: 'o' },
  story: { situation: 's', problem: 'p', goal: 'g', whyHard: ['w'] }, glossary: [{ term: 't', plain: 'p' }],
  evidence: [{ id: '00001', fact: 'f', source: 's' }], modules: [{ no: 1, name: 'm', plain: 'p', logic: 'l' }],
  dod: [{ no: 1, text: 't', howToCheck: 'h' }], decision: { question: 'q', options: [{ label: 'a' }] },
  openQuestions: [{ q: 'q', whyNow: 'w', hold: 'h' }],
  sources: [{ kind: 'file', label: 'l', location: 'x', status: '미확인', whyRead: 'w' }], ...over,
});

test('원천 자료를 하나도 안 읽었으면 원본 대조 없이 통과 (00017 하위 호환)', () => {
  assert.deepEqual(validateBrief(minimalBrief()), []);
});

test("'확인' 자료가 있으면 근거마다 verdict 와 refs 가 필수", () => {
  const read = [{ kind: 'file', label: 'l', location: 'x', status: '확인', whyRead: 'w' }];
  assert.match(validateBrief(minimalBrief({ sources: read })).join(), /verdict 없음/);
  const noRefs = minimalBrief({ sources: read, evidence: [{ id: '00001', fact: 'f', source: 's', verdict: '원본 일치' }] });
  assert.match(validateBrief(noRefs).join(), /refs 없음/);
  const ok = minimalBrief({ sources: read, evidence: [{ id: '00001', fact: 'f', source: 's', verdict: '원본 일치', refs: [{ file: 'a.md', loc: 'L10' }] }] });
  assert.deepEqual(validateBrief(ok), []);
});

test('읽은 자료 없이 conflicts 를 쓰면 실패', () => {
  const b = minimalBrief({ conflicts: [{ topic: 't', mdSays: 'a', sourceSays: 'b', file: 'f', loc: 'L1', impact: 'i' }] });
  assert.match(validateBrief(b).join(), /읽은 자료만/);
});
