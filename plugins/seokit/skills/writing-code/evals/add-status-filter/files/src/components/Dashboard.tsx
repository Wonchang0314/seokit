import type { Order } from '../types';
import { OrderList } from './OrderList';

export function Dashboard(props: { orders: Order[]; userName: string }) {
  const orders = props.orders;
  const userName = props.userName;
  return (
    <main>
      <h1>{userName}님의 주문</h1>
      <OrderList orders={orders} />
    </main>
  );
}
