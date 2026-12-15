import { describe, expect, it } from 'vitest';
import type { Product, Sale } from '../types';
import { holdPendingProducts, holdPendingSales } from './pendingWrites';

const sale = (id: string, total = 1000): Sale => ({
  id,
  orderNumber: `Order #${id}`,
  timestamp: '2026-11-24T06:41:00.000Z',
  items: [{ productId: 'p-1', productName: 'Demo', qty: 1, unitPrice: total, unitCost: 600, lineTotal: total }],
  subtotal: total,
  tax: 0,
  total,
  paymentMethod: 'Credit / Book',
  customerName: 'Demo Customer',
});

const product = (id: string, stockQty: number): Product => ({
  id, name: id, category: 'Electronics', cost: 600, price: 1000, stockQty, lowStockThreshold: 2,
});

const queuedSale = (value: Sale) => ({
  path: '/api/sales', method: 'POST', body: JSON.stringify(value), status: 'queued',
});

describe('holdPendingSales', () => {
  it('keeps an acknowledged queued credit sale visible through a stale boot', () => {
    const local = sale('s-new');
    expect(holdPendingSales([], [queuedSale(local)]).map((row) => row.id)).toEqual(['s-new']);
  });

  it('does not duplicate a sale the server has already received', () => {
    const local = sale('s-new');
    const server = { ...local, orderNumber: 'Order #9278' };
    expect(holdPendingSales([server], [queuedSale(local)])).toEqual([server]);
  });

  it('drops synced, failed and malformed queue rows', () => {
    expect(holdPendingSales([], [
      { ...queuedSale(sale('s-1')), status: 'synced' },
      { ...queuedSale(sale('s-2')), status: 'failed' },
      { path: '/api/sales', method: 'POST', body: '{bad', status: 'queued' },
    ])).toEqual([]);
  });
});

describe('holdPendingProducts', () => {
  it('keeps a queued restock on screen when the boot still has the old quantity', () => {
    const local = product('p-1', 12);
    const rows = holdPendingProducts([product('p-1', 10)], [{
      path: '/api/products/p-1', method: 'PUT', body: JSON.stringify(local), status: 'queued',
    }]);
    expect(rows[0].stockQty).toBe(12);
  });

  it('adds a queued product create and then lets server truth resume after sync', () => {
    const local = product('p-new', 10);
    const entry = { path: '/api/products', method: 'POST', body: JSON.stringify(local), status: 'queued' };
    expect(holdPendingProducts([], [entry]).map((row) => row.id)).toEqual(['p-new']);
    expect(holdPendingProducts([], [{ ...entry, status: 'synced' }])).toEqual([]);
  });
});
