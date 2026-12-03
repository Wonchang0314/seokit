import { useState } from 'react';
import type { Order, OrderStatus } from '../types';
import './orders.css';

const TABS: { label: string; status: OrderStatus | null }[] = [
  { label: '전체', status: null },
  { label: '결제완료', status: 'paid' },
  { label: '배송중', status: 'shipping' },
  { label: '배송완료', status: 'delivered' },
];

const STATUS_LABEL: Record<OrderStatus, string> = { paid: '결제완료', shipping: '배송중', delivered: '배송완료' };

export function OrdersPage() {
  const [status, setStatus] = useState<OrderStatus | null>(null);

  // TODO: 서버에서 불러오기 (src/api/orders.ts 의 fetchOrders)
  const orders: Order[] = [];

  return (
    <section className="orders">
      <h1>주문</h1>
      <div className="orders-tabs">
        {TABS.map((t) => (
          <button key={t.label} aria-pressed={t.status === status} onClick={() => setStatus(t.status)}>
            {t.label}
          </button>
        ))}
      </div>
      <table className="orders-table">
        <thead>
          <tr>
            <th>주문번호</th>
            <th>고객</th>
            <th>금액</th>
            <th>상태</th>
          </tr>
        </thead>
        <tbody>
          {orders.map((o) => (
            <tr key={o.id}>
              <td>{o.id}</td>
              <td>{o.customer}</td>
              <td className="num">{o.total.toLocaleString('ko-KR')}원</td>
              <td>{STATUS_LABEL[o.status]}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}
