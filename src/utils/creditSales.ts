import type { CreditPayment, Sale } from '../types';
import { isLiveSale } from './saleStatus';

// A debt is a debt whether it was typed into the credit book or rung up at the
// till as "Credit / Book". Close day used to read only the book, so a shop with
// unpaid credit sales was told its books were clear.

/** How a customer paid a debt back. Cash lands in the drawer; the others do not. */
export type DebtPaymentMethod = 'Cash' | 'MTN MoMo' | 'Airtel Money';
export const DEBT_PAYMENT_METHODS: DebtPaymentMethod[] = ['Cash', 'MTN MoMo', 'Airtel Money'];

export interface OpenCreditSale {
  sale: Sale;
  customerName: string;
  paid: number;
  due: number;
}

/** What is still owed on one credit sale. Never negative. */
export function creditSaleBalance(sale: Sale, payments: CreditPayment[] = []): number {
  if (!isLiveSale(sale) || sale.paymentMethod !== 'Credit / Book') return 0;
  const local = payments.reduce((sum, p) => (p.saleId === sale.id ? sum + (Number(p.amount) || 0) : sum), 0);
  // The server's figure and this phone's rows can describe the same payment, so
  // take the larger instead of adding them.
  const paid = Math.max(Number(sale.paidAmount) || 0, local);
  const fromTotal = Math.max(0, (Number(sale.total) || 0) - paid);
  return sale.outstandingAmount == null
    ? fromTotal
    : Math.min(fromTotal, Math.max(0, Number(sale.outstandingAmount) || 0));
}

/** Unpaid credit sales, oldest debt first. */
export function openCreditSales(sales: Sale[], payments: CreditPayment[] = []): OpenCreditSale[] {
  return sales
    .map(sale => {
      const due = creditSaleBalance(sale, payments);
      return { sale, customerName: sale.customerName || 'No name', due, paid: Math.max(0, (Number(sale.total) || 0) - due) };
    })
    .filter(r => r.due > 0)
    .sort((a, b) => (Date.parse(a.sale.timestamp) || 0) - (Date.parse(b.sale.timestamp) || 0));
}

export function creditSalesTotal(sales: Sale[], payments: CreditPayment[] = []): number {
  return openCreditSales(sales, payments).reduce((sum, r) => sum + r.due, 0);
}
