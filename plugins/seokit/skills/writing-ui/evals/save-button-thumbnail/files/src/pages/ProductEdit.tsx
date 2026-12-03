import { useState } from 'react';
import type { Product } from '../api/products';
import './product-edit.css';

export function ProductEdit({ product }: { product: Product }) {
  const [name, setName] = useState(product.name);
  const [price, setPrice] = useState(product.price);

  return (
    <form className="product-edit">
      <label>
        상품명
        <input value={name} onChange={(e) => setName(e.target.value)} />
      </label>
      <label>
        가격(원)
        <input type="number" value={price} onChange={(e) => setPrice(Number(e.target.value))} />
      </label>
      <button type="submit">저장</button>
    </form>
  );
}
