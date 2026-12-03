import { formatWon } from './money';
import type { CartLine } from './types';

interface Props {
  lines: CartLine[];
  onConfirm: (total: number) => void;
}

export function OrderConfirm({ lines, onConfirm }: Props) {
  let total = 0;
  for (const line of lines) {
    total += line.unitPrice * line.qty;
  }

  return (
    <section className="order-confirm">
      <h2>주문 확인</h2>
      <table>
        <tbody>
          {lines.map((line) => (
            <tr key={line.sku}>
              <td>{line.name}</td>
              <td>{line.qty}</td>
              <td>{formatWon(line.unitPrice * line.qty)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p>결제 금액 {formatWon(total)}</p>
      <button type="button" onClick={() => onConfirm(total)}>
        결제하기
      </button>
    </section>
  );
}
