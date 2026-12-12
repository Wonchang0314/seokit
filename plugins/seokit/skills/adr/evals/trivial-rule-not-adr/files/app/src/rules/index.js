// 판정 규칙 — 순수 함수
export function intake(row) {
  return row.orderFound ? '접수' : '소명'; // ADR-0001
}
export function dedupe(seen, row) {
  return seen.has(row.returnNo) ? '건너뜀' : '새 반품';
}
export function refundQueue(row) {
  throw new Error('미구현: refundQueue');
}
