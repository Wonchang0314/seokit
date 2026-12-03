export interface Product {
  id: string;
  name: string;
  price: number;
  /** 상품 사진. 서버가 항상 4:3 (800×600) 으로 잘라서 준다. CDN 이라 늦게 뜰 수 있다. */
  imageUrl: string;
}

/** 실패하면(검증 오류·5xx·네트워크) Error 를 던진다. 보통 500ms~3s 걸린다. */
export async function saveProduct(product: Pick<Product, 'id' | 'name' | 'price'>): Promise<Product> {
  const res = await fetch(`/api/products/${product.id}`, {
    method: 'PUT',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(product),
  });
  if (!res.ok) throw new Error(`저장하지 못했습니다 (${res.status})`);
  return res.json();
}
