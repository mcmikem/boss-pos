import { describe, expect, it } from 'vitest';
import { accountPhone, allowedWhenLapsed, daysBought, extendedUntil, runInShop, shopAwareSql, shopDatabaseUrl } from '../../api/shops.js';

describe('accounts', () => {
  it('treats every way of writing a phone number as one', () => {
    for (const written of ['0772123456', '+256 772 123456', '256772123456']) expect(accountPhone(written)).toBe('256772123456');
    expect(accountPhone('12345')).toBe('');
  });
  it('sells time only for whole months or years', () => {
    expect(daysBought(19000, false)).toBe(0);
    expect(daysBought(20000, false)).toBe(30);
    expect(daysBought(12000, true)).toBe(30);
    expect(daysBought(185000, false)).toBe(365);
  });
  it('adds paid time after whatever is left', () => {
    const now = Date.parse('2026-12-18T00:00:00Z');
    expect(extendedUntil({ trial_ends_at: '2026-12-20T00:00:00Z' }, 20000, now)).toBe('2027-01-19T00:00:00.000Z');
    expect(extendedUntil({ trial_ends_at: '2026-01-01T00:00:00Z' }, 20000, now)).toBe('2027-01-17T00:00:00.000Z');
  });
  it('lets a locked shop pay and export but not sell', () => {
    expect(allowedWhenLapsed('/api/billing/claims')).toBe(true);
    expect(allowedWhenLapsed('/api/export')).toBe(true);
    expect(allowedWhenLapsed('/api/sales')).toBe(false);
    expect(allowedWhenLapsed('/api/boot')).toBe(false);
  });
});

describe('separate shop databases', () => {
  it('sends each query to the database of the shop being served', async () => {
    const client = (name) => Object.assign(() => name, { query: () => name });
    const sql = shopAwareSql(client('main'), (id) => client(id));
    expect(sql``).toBe('main');
    await runInShop('a'.repeat(16), async () => {
      await Promise.resolve();
      expect(sql``).toBe('a'.repeat(16));
      expect(sql.query()).toBe('a'.repeat(16));
    });
    expect(sql``).toBe('main');
  });
  it('refuses a shop id that could name another database', () => {
    expect(() => shopDatabaseUrl('postgresql://u:p@host/main', 'main')).toThrow();
  });
});
