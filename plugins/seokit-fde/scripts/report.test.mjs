import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { parseCard, validateCard, validateMemo, validateReview, numbersIn, splitHead, cardTemplate, memoTemplate, checkReport, readerPacket } from './report.mjs';

const card = (over = {}) => {
  const o = { structure: '혼합', pages: 1, lenses: 'P3, P6', ...over };
  return `---
schema: fde-report/1
structure: ${o.structure}
pages: ${o.pages}
---
# 반품 접수 방식

## 청중
- 누구: 재경팀장
- 이미 아는 것: 환불은 재경팀이 승인한다
- 모르는 것: 반품 접수 화면의 흐름

## 의도
- 목적: 이 글을 읽은 뒤 독자가 소명 대기열 운영을 승인한다
- 정할 것: 소명 담당 부서
- 구조 선택 이유: 배경을 모르지만 이번 주에 정해야 한다
- 이번에 볼 관점: ${o.lenses}
`;
};

const memo = (sections, sources = '- 00001: 반품 접수의 12%는 주문번호가 틀려 원주문을 못 찾는다') => `---
version: 1
---
# 원주문을 못 찾은 반품은 소명 대기열로 보낸다

${sections}
## 출처
${sources}
`;

const MIXED = `## 결론 — 원주문 없는 반품은 소명 뒤에 접수한다
원주문을 못 찾은 반품은 바로 접수하지 않고 소명 대기열에 둡니다.

## 배경 — 접수 단계에서 원주문을 찾아야 환불액이 정해진다
환불 금액은 원주문의 결제 금액에서 나옵니다.

## 근거 — 반품 12%가 원주문을 못 찾는다
- 반품 접수의 12%는 원주문을 못 찾는다 [00001]
- 자동 연결은 버렸다 [D0001]

## 확인하지 못한 것 — 몰 B 의 회수 확인 조건이 미정이다
- 몰 B 도 회수 확인을 기다려야 하는지 모른다

## 대안과 조건 — 비슷한 주문 자동 연결은 쓰지 않는다
- 다른 사람 주문에 붙으면 잘못 환불된다

## 요청 — 소명 담당 부서를 이번 주에 정한다
- 소명 담당 부서 지정 · 재경팀장 · 12/10
`;

const rec = (over = {}) => ({ id: 'D0001', status: 'done', question: '원주문을 못 찾은 반품은 소명 대기열', context: '반품 접수의 12%', why: '사람이 소명하게 하자', rejected: [], ...over });
const mixedCard = parseCard(card());

test('카드: 빈칸·구조·관점 개수를 잡는다', () => {
  assert.deepEqual(validateCard(mixedCard), []);
  assert.ok(validateCard(parseCard(card({ structure: '귀납식' }))).some((x) => x.includes('structure')));
  assert.ok(validateCard(parseCard(card({ lenses: 'P1, P2, P3' }))).some((x) => x.includes('1~2개')));
  assert.ok(validateCard(parseCard(cardTemplate({ title: 't', structure: '두괄식' }))).length >= 6);
});

test('메모: 혼합형의 올바른 예는 통과', () => {
  assert.deepEqual(validateMemo(memo(MIXED), { card: mixedCard, records: [rec()] }), []);
});

test('제목: 주장 없음·이름표로 끝나는 제목을 거부', () => {
  const noClaim = MIXED.replace('## 근거 — 반품 12%가 원주문을 못 찾는다', '## 근거');
  assert.ok(validateMemo(memo(noClaim), { card: mixedCard, records: [rec()] }).some((x) => x.includes('주장이 없음')));
  const label = MIXED.replace('## 근거 — 반품 12%가 원주문을 못 찾는다', '## 근거 — 반품 접수 현황');
  assert.ok(validateMemo(memo(label), { card: mixedCard, records: [rec()] }).some((x) => x.includes('이름표')));
  assert.deepEqual(splitHead('확인하지 못한 것 — 조건이 미정이다'), { role: '확인하지 못한 것', claim: '조건이 미정이다' });
});

test('숫자: 출처 없는 숫자, 출처에 없는 숫자를 거부하고 (추정) 은 허용', () => {
  const noCite = MIXED.replace('원주문을 못 찾는다 [00001]', '원주문을 못 찾는다');
  assert.ok(validateMemo(memo(noCite), { card: mixedCard, records: [rec()] }).some((x) => x.includes('[출처] 나 (추정)')));
  const wrong = MIXED.replace('반품 접수의 12%는', '반품 접수의 30%는');
  assert.ok(validateMemo(memo(wrong), { card: mixedCard, records: [rec()] }).some((x) => x.includes('숫자 30')));
  const est = MIXED.replace('반품 접수의 12%는 원주문을 못 찾는다 [00001]', '하루 40건쯤 된다 (추정)');
  assert.ok(!validateMemo(memo(est), { card: mixedCard, records: [rec()] }).some((x) => x.includes('40')));
  const headWrong = MIXED.replace('## 근거 — 반품 12%가', '## 근거 — 반품 20%가');
  assert.ok(validateMemo(memo(headWrong), { card: mixedCard, records: [rec()] }).some((x) => x.includes('제목의 숫자 20')));
  assert.deepEqual([...numbersIn('D0001 P3 v2 M1-2 [00001] 1,200원')], ['1200']);
});

test('출처: 없는 키·대체된 결정을 거부', () => {
  const unknown = MIXED.replace('[D0001]', '[D0009]');
  assert.ok(validateMemo(memo(unknown), { card: mixedCard, records: [rec()] }).some((x) => x.includes('[D0009]')));
  assert.ok(validateMemo(memo(MIXED), { card: mixedCard, records: [rec({ status: 'superseded', supersededBy: 'D0002' })] }).some((x) => x.includes('대체된 결정')));
});

test('구조: 카드에서 고른 순서를 지킨다', () => {
  const twoCard = parseCard(card({ structure: '두괄식' }));
  const bgFirst = MIXED.replace(/## 결론[\s\S]*?(?=## 배경)/, '').replace('## 근거', '## 결론 — 원주문 없는 반품은 소명 뒤에 접수한다\n원주문을 못 찾은 반품은 소명 대기열에 둡니다.\n\n## 근거');
  assert.ok(validateMemo(memo(bgFirst), { card: twoCard, records: [rec()] }).some((x) => x.includes('두괄식')));
  assert.ok(validateMemo(memo(bgFirst), { card: mixedCard, records: [rec()] }).some((x) => x.includes('혼합형')));
  const inductive = parseCard(card({ structure: '미괄식' }));
  assert.ok(validateMemo(memo(MIXED), { card: inductive, records: [rec()] }).some((x) => x.includes('미괄식')));
  const noBg = MIXED.replace(/## 배경[\s\S]*?(?=## 근거)/, '');
  assert.ok(validateMemo(memo(noBg), { card: mixedCard, records: [rec()] }).some((x) => x.includes('배경')));
});

test('요청은 무엇 · 누구 · 기한, 임시 결정은 확인하지 못한 것에', () => {
  const vague = MIXED.replace('- 소명 담당 부서 지정 · 재경팀장 · 12/10', '- 검토 부탁드립니다');
  assert.ok(validateMemo(memo(vague), { card: mixedCard, records: [rec()] }).some((x) => x.includes('세 칸')));
  const prov = rec({ id: 'D0002', status: 'provisional', question: '몰 B 회수 확인' });
  assert.ok(validateMemo(memo(MIXED), { card: mixedCard, records: [rec(), prov] }).some((x) => x.includes('임시 결정 D0002')));
  const shown = MIXED.replace('- 몰 B 도 회수 확인을', '- D0002: 몰 B 도 회수 확인을');
  assert.deepEqual(validateMemo(memo(shown), { card: mixedCard, records: [rec(), prov] }), []);
});

test('분량: 1쪽 2,000자를 넘으면 거부, 출처 절은 세지 않음', () => {
  const long = MIXED.replace('환불 금액은 원주문의 결제 금액에서 나옵니다.', '환불 금액은 원주문의 결제 금액에서 나옵니다. '.repeat(90));
  assert.ok(validateMemo(memo(long), { card: mixedCard, records: [rec()] }).some((x) => x.includes('1쪽')));
  assert.ok(!validateMemo(memo(long), { card: parseCard(card({ pages: 3 })), records: [rec()] }).some((x) => x.includes('쪽)')));
});

test('리뷰: 차이·고칠 것은 하나, 다음 버전이 있으면 고친 결과 필수', () => {
  const r = (extra = '', result = '') => `---\nversion: 1\n---\n# 리뷰\n\n## 관점\nP3\n\n## 되말하기\n결론은 …\n\n## 차이\n- 12%를 전체 반품으로 읽음${extra}\n\n## 고칠 것\n- 분모를 밝힌다\n\n## 고친 결과\n${result}\n`;
  assert.deepEqual(validateReview(r()), []);
  assert.ok(validateReview(r('\n- 두 번째 차이')).some((x) => x.includes('하나만')));
  assert.ok(validateReview(r(), { revised: true }).some((x) => x.includes('고친 결과')));
  assert.deepEqual(validateReview(r('', 'v2 에서 분모를 썼고 다시 되말하기에서 사라짐'), { revised: true }), []);
});

test('파일: new → 독자 꾸러미에는 의도가 없고, 리뷰 없이 v2 를 만들면 check 실패', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fde-report-'));
  const S = path.dirname(fileURLToPath(import.meta.url));
  execFileSync('node', [path.join(S, 'report.mjs'), 'new', dir, '--slug', 'refund', '--title', '반품 접수 방식', '--structure', '혼합'], { stdio: 'pipe' });
  const rdir = path.join(dir, 'report', 'refund');
  assert.ok(memoTemplate('미괄식').indexOf('## 배경') < memoTemplate('미괄식').indexOf('## 결론'));
  fs.writeFileSync(path.join(rdir, 'card.md'), card());
  fs.writeFileSync(path.join(rdir, 'v1.md'), memo(MIXED.replace(' [D0001]', '')));
  assert.deepEqual(checkReport(dir, 'refund').errors, []);
  const packet = readerPacket(dir, 'refund');
  assert.ok(packet.includes('재경팀장') && packet.includes('소명 대기열'));
  assert.ok(!packet.includes('구조 선택 이유') && !packet.includes('정할 것') && !packet.includes('version:'));
  fs.copyFileSync(path.join(rdir, 'v1.md'), path.join(rdir, 'v2.md'));
  assert.ok(checkReport(dir, 'refund').errors.some((x) => x.includes('review-1.md')));
  assert.throws(() => execFileSync('node', [path.join(S, 'report.mjs'), 'next', dir, 'refund'], { stdio: 'pipe' }));
});

test('eval 에서 나온 것: 혼합형 별칭 · 다시 읽기 전 check 통과 · 멈춤 기록이 next 를 막음', () => {
  assert.equal(parseCard(card({ structure: '혼합형' })).structure, '혼합');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fde-report-'));
  const S = path.dirname(fileURLToPath(import.meta.url));
  const run = (...a) => execFileSync('node', [path.join(S, 'report.mjs'), ...a], { stdio: 'pipe' }).toString();
  run('new', dir, '--slug', 'r', '--title', 't', '--structure', '혼합형');
  const rdir = path.join(dir, 'report', 'r');
  fs.writeFileSync(path.join(rdir, 'card.md'), card());
  fs.writeFileSync(path.join(rdir, 'v1.md'), memo(MIXED.replace(' [D0001]', '')));
  const review = (v, fix) => `---\nversion: ${v}\n---\n# 리뷰\n\n## 관점\nP3\n\n## 되말하기\n결론은 …\n\n## 차이\n- 차이 하나\n\n## 고칠 것\n- ${fix}\n\n## 고친 결과\n`;
  fs.writeFileSync(path.join(rdir, 'review-1.md'), review(1, '분모를 밝힌다'));
  run('next', dir, 'r');
  assert.deepEqual(checkReport(dir, 'r').errors, []); // 고친 결과는 다시 읽기 전이라 비어도 된다
  fs.writeFileSync(path.join(rdir, 'review-2.md'), review(2, '없음 — 다음 후보 P4'));
  assert.ok(checkReport(dir, 'r').errors.some((x) => x.includes('review-1.md') && x.includes('고친 결과')));
  fs.appendFileSync(path.join(rdir, 'review-1.md'), '- v2 에서 분모를 썼고 차이가 사라짐\n');
  const res = checkReport(dir, 'r');
  assert.deepEqual(res.errors, []);
  assert.ok(res.status.includes('멈춤'));
  assert.throws(() => run('next', dir, 'r'));
  assert.ok(!fs.existsSync(path.join(rdir, 'v3.md')));
});
