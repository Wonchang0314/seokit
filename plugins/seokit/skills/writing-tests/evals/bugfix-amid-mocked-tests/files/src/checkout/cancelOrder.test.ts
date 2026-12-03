import { beforeEach, describe, expect, it, vi } from 'vitest';
import { cancelOrder } from './cancelOrder';

vi.mock('./pricing', () => ({
  payableAmount: vi.fn(() => 5000),
}));

const orders = { get: vi.fn(), save: vi.fn() } as any;
const gateway = { refund: vi.fn() } as any;
const ledger = { restore: vi.fn() } as any;
const mailer = { send: vi.fn() } as any;
const deps = { orders, gateway, ledger, mailer, now: () => new Date() };

describe('cancelOrder', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    orders.get.mockResolvedValue({ id: 'o-1', userId: 'u-1', paymentId: 'p-1', pointsUsed: 1000, status: 'paid' });
    gateway.refund.mockResolvedValue({ status: 'succeeded' });
  });

  it('환불을 요청한다', async () => {
    await cancelOrder('o-1', deps);
    expect(gateway.refund).toHaveBeenCalled();
  });

  it('포인트를 돌려준다', async () => {
    await cancelOrder('o-1', deps);
    expect(ledger.restore).toHaveBeenCalled();
  });

  it('주문을 저장하고 메일을 보낸다', async () => {
    await cancelOrder('o-1', deps);
    expect(orders.save).toHaveBeenCalled();
    expect(mailer.send).toHaveBeenCalled();
  });

  it('배송된 주문은 취소할 수 없다', async () => {
    orders.get.mockResolvedValue({ id: 'o-1', status: 'shipped' });
    await expect(cancelOrder('o-1', deps)).rejects.toThrow();
  });
});
