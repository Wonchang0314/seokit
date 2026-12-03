import type { Order } from '../types';

export async function fetchOrders(): Promise<Order[]> {
  const res = await fetch('/api/orders');
  const body = await res.json();
  return body.items as Order[];
}
