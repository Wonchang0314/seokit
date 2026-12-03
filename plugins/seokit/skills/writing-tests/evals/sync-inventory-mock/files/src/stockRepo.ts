export interface StockRepo {
  listSkus(): Promise<string[]>;
  upsert(sku: string, qty: number): Promise<void>;
  markDiscontinued(sku: string): Promise<void>;
}

/** 메모리 구현. 로컬 개발과 테스트에서 쓴다. */
export class InMemoryStockRepo implements StockRepo {
  readonly stock = new Map<string, number>();
  readonly discontinued = new Set<string>();

  constructor(initial: Record<string, number> = {}) {
    for (const [sku, qty] of Object.entries(initial)) this.stock.set(sku, qty);
  }

  async listSkus() {
    return [...this.stock.keys()];
  }

  async upsert(sku: string, qty: number) {
    this.stock.set(sku, qty);
    this.discontinued.delete(sku);
  }

  async markDiscontinued(sku: string) {
    this.discontinued.add(sku);
  }
}
