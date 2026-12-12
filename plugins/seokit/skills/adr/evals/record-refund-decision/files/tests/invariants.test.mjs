import { test } from 'node:test';
import assert from 'node:assert/strict';
import { intake, dedupe } from '../app/src/rules/index.js';
test('ADR-0001 원주문을 찾지 못한 반품은 접수 상태가 되지 않는다', () => {
  assert.equal(intake({ orderFound: true }), '접수');
  assert.equal(intake({ orderFound: false }), '소명');
});
test('같은 반품 번호가 다시 오면 건너뜀', () => {
  assert.equal(dedupe(new Set(['R1']), { returnNo: 'R1' }), '건너뜀');
});
test('몰 B 는 입금 확인만으로 환불 대기열', () => {
  assert.fail('미구현');
});
