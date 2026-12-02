import { test } from 'node:test';
import assert from 'node:assert/strict';
import { d0001, m1_2 } from '../app/src/rules/index.js';
test('D0001 원주문을 찾지 못한 반품은 접수 상태가 되지 않는다', () => {
  assert.equal(d0001({ orderFound: true }), '접수');
  assert.equal(d0001({ orderFound: false }), '소명');
});
test('M1-2 같은 반품 번호가 다시 오면 건너뜀', () => {
  assert.equal(m1_2(new Set(['R1']), { returnNo: 'R1' }), '건너뜀');
});
test('M2-1 몰 B 는 입금 확인만으로 환불 대기열', () => {
  assert.fail('미구현');
});
