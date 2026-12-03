import { useState } from 'react';
import { ProductEdit } from './ProductEdit';
import type { Product } from './types';

interface Props {
  products: Product[];
  onSave: (product: Product) => void;
}

export function ProductPage({ products, onSave }: Props) {
  const [selectedId, setSelectedId] = useState(products[0]?.id);
  const selected = products.find((p) => p.id === selectedId);

  return (
    <div className="product-page">
      <ul className="product-list">
        {products.map((p) => (
          <li key={p.id}>
            <button type="button" aria-pressed={p.id === selectedId} onClick={() => setSelectedId(p.id)}>
              {p.name}
            </button>
          </li>
        ))}
      </ul>
      {selected ? <ProductEdit product={selected} onSave={onSave} /> : <p>상품을 선택하세요.</p>}
    </div>
  );
}
