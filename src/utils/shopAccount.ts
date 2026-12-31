/**
 * The shop this phone is signed in to, when one server holds many shops.
 * A single-shop install stores nothing here and none of this does anything.
 */
const SHOP_KEY = 'boss_pos_shop';
const ACCESS_KEY = 'boss_pos_access_until';
export const PAYMENT_EVENT = 'boss:payment-required';

const read = (key: string) => { try { return localStorage.getItem(key) || ''; } catch { return ''; } };
const write = (key: string, value: string) => {
  try { if (value) localStorage.setItem(key, value); else localStorage.removeItem(key); } catch {}
};

export const shopId = () => read(SHOP_KEY);
export const saveShop = (id: string) => write(SHOP_KEY, id);
export const rememberAccessUntil = (iso: string) => write(ACCESS_KEY, iso);
export const accessUntil = () => Date.parse(read(ACCESS_KEY)) || 0;

/** Whole days left, counting today. Zero means it has ended. */
export const daysLeft = (until: number, now = Date.now()) => Math.max(0, Math.ceil((until - now) / 86_400_000));

/** Names the shop on every API call and reports when the server asks for payment. */
export function installShopFetch(): void {
  const plain = window.fetch.bind(window);
  window.fetch = async (input, init) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
    const id = shopId();
    if (!id || !new URL(url, window.location.href).pathname.startsWith('/api/')) return plain(input, init);
    const headers = new Headers(init?.headers || (input instanceof Request ? input.headers : undefined));
    headers.set('X-Shop', id);
    const res = await plain(input, { ...init, headers });
    if (res.status === 402) window.dispatchEvent(new Event(PAYMENT_EVENT));
    return res;
  };
}

/** Read by AccountGate: 'off' means this phone opens straight on the till. */
export const MODE_KEY = 'boss_pos_signup';

/**
 * A phone signed in without a shop id is on the shop that was here before
 * sign-ups. It must keep opening on its PIN screen after they are switched on.
 */
export const rememberMainShop = () => { if (!shopId()) write(MODE_KEY, 'off'); };
