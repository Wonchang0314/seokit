import { useMemo } from 'react';

// 금액을 원 단위 문자열로
export function formatPrice(n: number) {
  var s = '' + n;
  var out = '';
  var cnt = 0;
  for (var i = s.length - 1; i >= 0; i--) {
    out = s[i] + out;
    cnt++;
    if (cnt % 3 == 0 && i != 0) out = ',' + out;
  }
  return out + '원';
}

export function statusLabel(status: string) {
  if (status == 'paid') return '결제완료';
  else if (status == 'shipping') return '배송중';
  else if (status == 'delivered') return '배송완료';
  else return status;
}
