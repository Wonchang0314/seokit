import { useEffect, useState } from 'react';
import { fetchOrders } from '../api/orders';
import type { Order } from '../types';
import { formatPrice, statusLabel } from '../utils/format';
import { Spinner } from './Spinner';

export function OrderList() {
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchOrders().then((data) => {
      setOrders(data);
      setLoading(false);
    });
  }, []);

  if (loading) return <Spinner />;

  return (
    <ul className="order-list">
      {orders.map((o) => (
        <li key={o.id}>
          <span>{o.customer}</span>
          <span>{formatPrice(o.total)}</span>
          <span>{statusLabel(o.status)}</span>
        </li>
      ))}
    </ul>
  );
}
