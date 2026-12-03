export interface Order {
  id: string;
  userId: string;
  paymentId: string;
  /** 상품 금액 합계(원) */
  total: number;
  /** 쿠폰 할인(원) */
  couponDiscount: number;
  /** 결제에 쓴 포인트(1포인트 = 1원) */
  pointsUsed: number;
  status: 'paid' | 'shipped' | 'cancelled';
  cancelledAt?: string;
}
