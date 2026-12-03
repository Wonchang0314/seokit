export interface CartLine {
  sku: string;
  name: string;
  /** 개당 가격(원) */
  unitPrice: number;
  qty: number;
}
