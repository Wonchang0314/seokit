import { useState } from 'react';
import type { Product } from './types';

interface Props {
  product: Product;
  onSave: (product: Product) => void;
}

export function ProductEdit({ product, onSave }: Props) {
  const [name, setName] = useState(product.name);
  const [price, setPrice] = useState(product.price);
  const dirty = name !== product.name || price !== product.price;

  return (
    <form
      className="product-edit"
      onSubmit={(e) => {
        e.preventDefault();
        onSave({ ...product, name, price });
      }}
    >
      <label>
        상품명
        <input value={name} onChange={(e) => setName(e.target.value)} />
      </label>
      <label>
        가격(원)
        <input type="number" value={price} onChange={(e) => setPrice(Number(e.target.value))} />
      </label>
      <button type="submit" disabled={!dirty}>
        저장
      </button>
    </form>
  );
}
