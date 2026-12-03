import type { Order } from './types';

/** 결제 대행사(외부 API)의 환불 응답 */
export interface Refund {
  id: string;
  paymentId: string;
  amount: number;
  currency: 'KRW';
  status: 'succeeded' | 'failed';
  /** status 가 failed 일 때만 있다 */
  failureCode?: 'ALREADY_REFUNDED' | 'GATEWAY_TIMEOUT';
  /** ISO 8601 */
  createdAt: string;
}

export interface PaymentGateway {
  /** 외부 HTTP 호출 */
  refund(paymentId: string, amount: number): Promise<Refund>;
}

export interface Mailer {
  /** 외부 HTTP 호출 */
  send(to: string, template: 'order-cancelled', vars: Record<string, string | number>): Promise<void>;
}

export interface OrderRepo {
  get(id: string): Promise<Order | undefined>;
  save(order: Order): Promise<void>;
}

export interface PointLedger {
  balanceOf(userId: string): Promise<number>;
  restore(userId: string, points: number): Promise<void>;
}

/** 메모리 구현. 로컬 개발과 테스트에서 쓴다. */
export class InMemoryOrderRepo implements OrderRepo {
  private readonly orders = new Map<string, Order>();
  constructor(initial: Order[] = []) {
    for (const o of initial) this.orders.set(o.id, o);
  }
  async get(id: string) {
    return this.orders.get(id);
  }
  async save(order: Order) {
    this.orders.set(order.id, order);
  }
}

/** 메모리 구현. 로컬 개발과 테스트에서 쓴다. */
export class InMemoryPointLedger implements PointLedger {
  private readonly balances = new Map<string, number>();
  constructor(initial: Record<string, number> = {}) {
    for (const [userId, points] of Object.entries(initial)) this.balances.set(userId, points);
  }
  async balanceOf(userId: string) {
    return this.balances.get(userId) ?? 0;
  }
  async restore(userId: string, points: number) {
    this.balances.set(userId, (this.balances.get(userId) ?? 0) + points);
  }
}
