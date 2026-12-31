// What is for sale on BOSS Buy, and how it is searched, sorted and dated.
export type Lang = 'en' | 'lu';
export interface BuyItem {
  kind: 'shop' | 'person'; id: string; name: string; price: number; from: boolean;
  photo: string; photos: string[]; place: string; seller: string; phone: string; call: boolean;
  details: string; shop: string; category: string; group?: string;
  condition: string; negotiable: boolean; posted: string; checked?: boolean;
}
export type Sort = 'new' | 'cheap' | 'dear';
export interface Look { q: string; cat: string; kind: 'all' | BuyItem['kind']; sort: Sort; area: string; min: number; max: number }
export const EVERYTHING: Look = { q: '', cat: '', kind: 'all', sort: 'new', area: '', min: 0, max: 0 };

// Shops never picked one of our categories, so theirs is read from the words.
const WORDS: [string, RegExp][] = [
  ['phones', /\b(phones?|iphone|samsung|tecno|infinix|itel|charger|earphones?|airtime|sim)\b/],
  ['school', /\b(pens?|pencils?|books?|ruler|eraser|paper|stationery|counter ?book|mathematical|school|envelopes?)\b/],
  ['services', /\b(services?|photocopy|printing|lamination|binding|scanning|repairs?|tailoring|haircut|braiding)\b/],
  ['electronics', /\b(tv|television|radio|fridge|freezer|laptop|computer|speaker|bulbs?|cable|battery|iron|kettle|electronics?)\b/],
  ['furniture', /\b(sofa|chairs?|tables?|beds?|mattress|wardrobe|cupboard|furniture|desk)\b/],
  ['clothes', /\b(shirts?|dress(es)?|shoes?|trousers?|jeans|gomesi|kanzu|clothes|fabric|uniforms?|bags?|suits?)\b/],
  ['cars', /\b(car|toyota|bajaj|boda|motorcycle|tyres?|bicycle|spare|vehicles?)\b/],
  ['food', /\b(food|eatery|chapati|rolex|soda|drinks?|water|rice|posho|beans|sugar|milk|bread|matooke|snacks?|juice|eggs?|meat)\b/],
  ['home', /\b(plates?|cups?|saucepans?|curtains?|bedsheets?|soap|bucket|basin|jerrycan|flask|home|household)\b/],
];
export function categoryOf(item: Pick<BuyItem, 'category' | 'name'> & { group?: string }): string {
  if (item.category) return item.category;
  const read = (text: string) => WORDS.find(([, words]) => words.test(text.toLowerCase()))?.[0];
  return read(item.name) || read(item.group || '') || 'other';
}

/** "Ntinda, Kampala" and "ntinda" are one area. */
export const areaOf = (item: Pick<BuyItem, 'place'>) => item.place.split(',')[0].trim().toLowerCase();

/** Every area with something in it, the busiest first. */
export function areasIn(items: BuyItem[]): { id: string; name: string; n: number }[] {
  const areas = new Map<string, { id: string; name: string; n: number }>();
  for (const item of items) {
    const id = areaOf(item);
    if (!id) continue;
    const area = areas.get(id) || { id, name: id.replace(/(^|\s)\S/g, (c) => c.toUpperCase()), n: 0 };
    area.n += 1;
    areas.set(id, area);
  }
  return [...areas.values()].sort((a, b) => b.n - a.n || a.name.localeCompare(b.name));
}

export function look(items: BuyItem[], { q, cat, kind, sort, area, min, max }: Look): BuyItem[] {
  const words = q.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const found = items.filter((item) => (kind === 'all' || item.kind === kind)
    && (!cat || categoryOf(item) === cat)
    && (!area || areaOf(item) === area)
    && ((!min && !max) || item.price > 0) && item.price >= min && (!max || item.price <= max)
    && words.every((w) => `${item.name} ${item.details} ${item.place} ${item.seller} ${item.group || ''}`.toLowerCase().includes(w)));
  // Work priced on asking (0) is not the cheapest; it goes last.
  if (sort === 'cheap') return [...found].sort((a, b) => (a.price || Infinity) - (b.price || Infinity) || 0);
  if (sort === 'dear') return [...found].sort((a, b) => b.price - a.price);
  return found;
}

/** People's new things first, a shop's after every two; things with no photo go last. */
export function mixed(items: BuyItem[]): BuyItem[] {
  const people = items.filter((i) => i.kind === 'person');
  const shops = items.filter((i) => i.kind === 'shop' && i.photo);
  const out: BuyItem[] = [];
  while (people.length || shops.length) out.push(...people.splice(0, 2), ...shops.splice(0, 1));
  return [...out, ...items.filter((i) => i.kind === 'shop' && !i.photo)];
}

export function shopsIn(items: BuyItem[]) {
  const shops = new Map<string, { link: string; name: string; place: string; items: BuyItem[] }>();
  for (const item of items) {
    if (!item.shop) continue;
    const shop = shops.get(item.shop) || { link: item.shop, name: item.seller, place: item.place, items: [] };
    shop.items.push(item);
    shops.set(item.shop, shop);
  }
  return [...shops.values()];
}

export function posted(iso: string, lang: Lang, now = Date.now()): string {
  if (!iso) return '';
  // Counted in Kampala days, so "today" turns at midnight there.
  const day = (ms: number) => Math.floor((ms + 3 * 3600000) / 86400000);
  const days = Math.max(0, day(now) - day(Date.parse(iso)));
  if (days === 0) return lang === 'lu' ? 'Leero' : 'Today';
  if (days === 1) return lang === 'lu' ? 'Jjo' : 'Yesterday';
  return lang === 'lu' ? `Ennaku ${days} eziyise` : `${days} days ago`;
}

export const money = (n: number) => `USh ${n.toLocaleString('en-US')}`;
export const priceText = (n: number, lang: Lang) => (n > 0 ? money(n) : lang === 'lu' ? 'Buuza ebbeeyi' : 'Ask the price');
export const itemPath = (item: Pick<BuyItem, 'id'>) => `/buy/item/${encodeURIComponent(item.id)}`;

export function askLink(number: string, item: BuyItem, lang: Lang, origin: string): string {
  const where = `${origin}${itemPath(item)}`;
  const text = lang === 'lu'
    ? `Nkulamusizza ${item.seller}. Ndabye ${item.name} (${priceText(item.price, lang)}) ku BOSS Buy. ${item.price > 0 ? 'Akyaliwo?' : 'Ssente mmeka?'}\n${where}`
    : item.price > 0
      ? `Hello ${item.seller}. I saw your ${item.name} (${money(item.price)}) on BOSS Buy. Is it still there?\n${where}`
      : `Hello ${item.seller}. I saw on BOSS Buy that you do ${item.name}. How much is it?\n${where}`;
  return `https://wa.me/${number}?text=${encodeURIComponent(text)}`;
}
