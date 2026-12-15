import type { Product, Sale } from '../types';

/** The small slice of an outbox row needed to rebuild optimistic entities. */
export interface PendingWriteEntry {
  path: string;
  method: string;
  body: string;
  status: string;
}

function pending(entry: PendingWriteEntry): boolean {
  return entry.status !== 'synced' && entry.status !== 'failed';
}

function parseBody(entry: PendingWriteEntry): Record<string, unknown> | null {
  if (!pending(entry)) return null;
  try {
    const body = entry.body ? JSON.parse(entry.body) : null;
    return body && typeof body === 'object' && !Array.isArray(body) ? body as Record<string, unknown> : null;
  } catch {
    return null;
  }
}

/**
 * A queued sale exists only in the outbox until the server confirms it. A boot
 * payload pulled before that confirmation must not make an acknowledged credit
 * sale (including a repair/booking balance) disappear from Sales or Debts.
 */
export function holdPendingSales(server: Sale[] | undefined | null, entries: PendingWriteEntry[]): Sale[] {
  const rows = Array.isArray(server) ? server : [];
  const have = new Set(rows.map((sale) => sale.id));
  const missing: Sale[] = [];
  for (const entry of entries) {
    if (String(entry.method || 'POST').toUpperCase() !== 'POST' || entry.path !== '/api/sales') continue;
    const body = parseBody(entry);
    if (!body || typeof body.id !== 'string' || !body.id || have.has(body.id)) continue;
    // Keep only shapes that can safely render as a sale. The outbox writer
    // already validates checkout, but old/manual queue rows may be malformed.
    if (!Array.isArray(body.items) || typeof body.total !== 'number' || !Number.isFinite(body.total)) continue;
    missing.push(body as unknown as Sale);
    have.add(body.id);
  }
  return missing.length ? [...missing, ...rows] : rows;
}

/**
 * Queued product creates/edits stay visible until the server answers. When the
 * server already has the row, the queued local edit wins temporarily; once the
 * outbox entry is synced/failed it is dropped and server truth resumes.
 */
export function holdPendingProducts(server: Product[] | undefined | null, entries: PendingWriteEntry[]): Product[] {
  const rows = Array.isArray(server) ? server : [];
  const held = rows.map((row) => ({ ...row }));
  const index = new Map(held.map((row, i) => [row.id, i]));
  for (const entry of entries) {
    const method = String(entry.method || 'POST').toUpperCase();
    const match = method === 'POST' && entry.path === '/api/products'
      ? null
      : method === 'PUT' && /^\/api\/products\/[^/]+$/.test(entry.path)
        ? entry.path.split('/').pop()
        : null;
    if (method === 'POST' && entry.path !== '/api/products') continue;
    if (method === 'PUT' && !match) continue;
    const body = parseBody(entry);
    if (!body || typeof body.id !== 'string' || !body.id) continue;
    const at = index.get(body.id);
    if (at == null) {
      index.set(body.id, held.length);
      held.push(body as unknown as Product);
    } else {
      held[at] = { ...held[at], ...body } as Product;
    }
  }
  return held;
}
