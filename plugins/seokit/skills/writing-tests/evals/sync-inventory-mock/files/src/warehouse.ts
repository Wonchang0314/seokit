/** 창고 시스템(외부 API)의 재고 응답 한 건 */
export interface StockItem {
  sku: string;
  qty: number;
  warehouse: 'ICN' | 'PUS';
  /** ISO 8601 */
  updatedAt: string;
}

export interface StockPage {
  items: StockItem[];
  /** 다음 페이지가 없으면 null */
  nextCursor: string | null;
}

export interface WarehouseClient {
  /** 외부 HTTP 호출. 실패하면 WarehouseError 를 던진다. */
  fetchStock(cursor: string | null): Promise<StockPage>;
}

export class WarehouseError extends Error {
  constructor(public readonly status: number) {
    super(`warehouse responded ${status}`);
    this.name = 'WarehouseError';
  }
}
