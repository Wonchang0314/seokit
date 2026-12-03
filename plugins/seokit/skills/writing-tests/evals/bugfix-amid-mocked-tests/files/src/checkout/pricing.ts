import type { Order } from './types';

/** 카드로 실제 결제한 금액. 상품 금액에서 쿠폰과 포인트를 뺀다. */
export function payableAmount(order: Pick<Order, 'total' | 'couponDiscount' | 'pointsUsed'>): number {
  return Math.max(0, order.total - order.couponDiscount - order.pointsUsed);
}
