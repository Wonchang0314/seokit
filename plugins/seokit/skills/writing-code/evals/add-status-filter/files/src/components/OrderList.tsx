import type { Order } from '../types';
import { ORDER_STATUS_LABELS, formatPrice } from '../utils/orders';

interface Props {
  orders: Order[];
}

export function OrderList({ orders }: Props) {
  if (orders.length === 0) return <p className="empty">주문이 없습니다.</p>;

  return (
    <ul className="order-list">
      {orders.map((o) => (
        <li key={o.id}>
          <span>{o.customer}</span>
          <span>{formatPrice(o.total)}</span>
          <span>{ORDER_STATUS_LABELS[o.status]}</span>
        </li>
      ))}
    </ul>
  );
}
