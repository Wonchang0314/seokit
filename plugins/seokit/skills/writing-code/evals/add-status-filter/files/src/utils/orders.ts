import type { Order, OrderStatus } from '../types';

export const ORDER_STATUS_LABELS: Record<OrderStatus, string> = {
  paid: '결제완료',
  shipping: '배송중',
  delivered: '배송완료',
};

export const ORDER_STATUSES = Object.keys(ORDER_STATUS_LABELS) as OrderStatus[];

export function isOrderStatus(value: string): value is OrderStatus {
  return value in ORDER_STATUS_LABELS;
}

/** status 가 null 이면 전체를 돌려준다. */
export function filterByStatus(orders: Order[], status: OrderStatus | null): Order[] {
  if (status === null) return orders;
  return orders.filter((o) => o.status === status);
}

export function formatPrice(n: number): string {
  return `${n.toLocaleString('ko-KR')}원`;
}
