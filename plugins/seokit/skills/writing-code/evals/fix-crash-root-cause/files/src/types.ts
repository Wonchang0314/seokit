export type OrderStatus = 'paid' | 'shipping' | 'delivered';

export interface Order {
  id: string;
  customer: string;
  total: number;
  status: OrderStatus;
}
