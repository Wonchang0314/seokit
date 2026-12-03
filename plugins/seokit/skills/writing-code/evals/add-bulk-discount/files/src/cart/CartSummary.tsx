import { formatWon } from './money';
import type { CartLine } from './types';

export function CartSummary({ lines }: { lines: CartLine[] }) {
  const total = lines.reduce((sum, l) => sum + l.unitPrice * l.qty, 0);

  return (
    <section className="cart-summary">
      <h2>장바구니</h2>
      <ul>
        {lines.map((l) => (
          <li key={l.sku}>
            <span>{l.name}</span>
            <span>{l.qty}개</span>
            <span>{formatWon(l.unitPrice * l.qty)}</span>
          </li>
        ))}
      </ul>
      <p className="cart-total">합계 {formatWon(total)}</p>
    </section>
  );
}
