// 판정 규칙 — 순수 함수
export function d0001(row) {
  return row.orderFound ? '접수' : '소명';
}
export function m1_2(seen, row) {
  return seen.has(row.returnNo) ? '건너뜀' : '새 반품';
}
export function m2_1(row) {
  throw new Error('미구현: M2-1');
}
