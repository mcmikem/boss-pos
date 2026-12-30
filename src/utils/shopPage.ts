export interface PublicProduct { name: string; category: string; price: number; from: boolean; photo: string }
export interface PublicShop {
  name: string; phone: string; call: boolean; place: string; logo: string;
  opens: string; closes: string; products: PublicProduct[];
}
export interface ShopPageState { buy?: boolean; buyOpen?: boolean; on: boolean; slug: string; phone: string; place: string; call: boolean; items: string[] }

/** 0772…, +256772… and 256772… all become the form wa.me wants. */
export function shopWhatsApp(phone: string): string {
  const digits = phone.replace(/\D/g, '');
  const local = digits.startsWith('256') ? digits.slice(3) : digits.replace(/^0/, '');
  return /^[2-9]\d{8}$/.test(local) ? `256${local}` : '';
}

export function orderLink(number: string, shopName: string, product: { name: string; price: number }): string {
  const text = `Hello ${shopName}, I want to order: ${product.name} (USh ${product.price.toLocaleString('en-US')}). Is it available?`;
  return `https://wa.me/${number}?text=${encodeURIComponent(text)}`;
}
