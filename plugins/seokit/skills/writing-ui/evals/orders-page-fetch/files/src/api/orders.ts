import type { Order, OrderStatus } from '../types';

export const PAGE_SIZE = 10;

export interface OrdersResponse {
  items: Order[];
  total: number;
}

/** 실패하면(4xx·5xx·네트워크) Error 를 던진다. 보통 300ms~2s 걸린다. */
export async function fetchOrders(status: OrderStatus | null, signal?: AbortSignal): Promise<OrdersResponse> {
  const qs = new URLSearchParams({ limit: String(PAGE_SIZE) });
  if (status) qs.set('status', status);
  const res = await fetch(`/api/orders?${qs}`, { signal });
  if (!res.ok) throw new Error(`주문을 불러오지 못했습니다 (${res.status})`);
  return res.json();
}
