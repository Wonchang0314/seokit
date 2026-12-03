import type { Mailer, OrderRepo, PaymentGateway, PointLedger } from './ports';
import { payableAmount } from './pricing';

export class CancelError extends Error {
  constructor(public readonly code: 'NOT_FOUND' | 'ALREADY_SHIPPED' | 'ALREADY_CANCELLED' | 'REFUND_FAILED') {
    super(code);
    this.name = 'CancelError';
  }
}

export interface CancelDeps {
  orders: OrderRepo;
  gateway: PaymentGateway;
  ledger: PointLedger;
  mailer: Mailer;
  now: () => Date;
}

/**
 * 주문을 취소한다.
 * - 카드로 결제한 금액은 결제 대행사에 환불을 요청한다. 카드 결제액이 0원이면 요청하지 않는다.
 * - 결제에 쓴 포인트는 돌려준다.
 * - 환불이 실패하면 주문을 바꾸지 않고 REFUND_FAILED 를 던진다.
 * - 끝나면 주문을 cancelled 로 저장하고 취소 메일을 보낸다.
 */
export async function cancelOrder(orderId: string, deps: CancelDeps): Promise<void> {
  const order = await deps.orders.get(orderId);
  if (!order) throw new CancelError('NOT_FOUND');
  if (order.status === 'shipped') throw new CancelError('ALREADY_SHIPPED');
  if (order.status === 'cancelled') throw new CancelError('ALREADY_CANCELLED');

  const refundAmount = payableAmount(order);

  if (refundAmount > 0) {
    const refund = await deps.gateway.refund(order.paymentId, refundAmount);
    if (refund.status !== 'succeeded') throw new CancelError('REFUND_FAILED');
  }

  if (refundAmount > 0 && order.pointsUsed > 0) {
    await deps.ledger.restore(order.userId, order.pointsUsed);
  }

  await deps.orders.save({ ...order, status: 'cancelled', cancelledAt: deps.now().toISOString() });
  await deps.mailer.send(order.userId, 'order-cancelled', { orderId: order.id, refundAmount });
}
