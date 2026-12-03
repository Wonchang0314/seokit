import type { StockRepo } from './stockRepo';
import type { StockItem, WarehouseClient } from './warehouse';

export interface SyncResult {
  updated: number;
  /** 수량이 음수라 건너뛴 SKU */
  skipped: string[];
  /** 창고 응답에 더는 없어서 단종 처리한 SKU */
  discontinued: string[];
}

/**
 * 창고 재고를 모두 읽어 우리 재고에 반영한다.
 * - 창고 응답은 여러 페이지일 수 있다(nextCursor).
 * - 수량이 음수인 건은 창고 쪽 오류이므로 반영하지 않고 skipped 에 담는다.
 * - 우리 쪽에는 있는데 창고 응답에 없는 SKU 는 단종 처리한다.
 * - 창고 호출이 실패하면 아무것도 반영하지 않고 에러를 그대로 올린다.
 */
export async function syncInventory(client: WarehouseClient, repo: StockRepo): Promise<SyncResult> {
  const items: StockItem[] = [];
  let cursor: string | null = null;
  do {
    const page = await client.fetchStock(cursor);
    items.push(...page.items);
    cursor = page.nextCursor;
  } while (cursor !== null);

  const skipped: string[] = [];
  const seen = new Set<string>();
  let updated = 0;

  for (const item of items) {
    seen.add(item.sku);
    if (item.qty < 0) {
      skipped.push(item.sku);
      continue;
    }
    await repo.upsert(item.sku, item.qty);
    updated++;
  }

  const discontinued: string[] = [];
  for (const sku of await repo.listSkus()) {
    if (!seen.has(sku)) {
      await repo.markDiscontinued(sku);
      discontinued.push(sku);
    }
  }

  return { updated, skipped, discontinued };
}
