export const FULL_REFUND_DAYS = 7;
export const PARTIAL_REFUND_DAYS = 30;
export const PARTIAL_RATE = 0.9;

export interface RefundInput {
  /** 결제 금액(원) */
  paid: number;
  /** 수령 후 지난 날 수 */
  daysSinceReceived: number;
  /** 쿠폰으로 할인받은 금액(원). 없으면 0 */
  couponDiscount: number;
}

export type RefundResult =
  | { kind: 'refund'; amount: number }
  | { kind: 'rejected'; amount: 0; reason: 'EXPIRED' };

export function calcRefund(input: RefundInput): RefundResult {
  const { paid, daysSinceReceived, couponDiscount } = input;

  if (daysSinceReceived > PARTIAL_REFUND_DAYS) {
    return { kind: 'rejected', amount: 0, reason: 'EXPIRED' };
  }

  const base = daysSinceReceived < FULL_REFUND_DAYS ? paid : Math.floor(paid * PARTIAL_RATE);
  const amount = Math.max(0, base - couponDiscount);
  return { kind: 'refund', amount };
}
