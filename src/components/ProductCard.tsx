import { memo } from 'react';
import { Plus, Star } from 'lucide-react';
import { Product, SaleItem } from '../types';
import { CATEGORY_VISUALS, DEFAULT_CATEGORY_VISUAL } from '../data/categoryVisuals';
import { effectiveCost } from '../utils/recipe';

interface ProductCardProps {
  /** Sellers do not see buying prices or margins. */
  hideCost?: boolean;
  product: Product;
  cart?: SaleItem[];
  formatCurrency: (val: number) => string;
  onAddToCart: (product: Product) => void;
  onAdjustQty?: (productId: string, delta: number) => void;
  onOutOfStock?: (product: Product) => void;
  compact?: boolean;
  pinned?: boolean;
  onTogglePin?: (productId: string) => void;
  simple?: boolean;
}

/**
 * What margin a card may honestly claim.
 *
 * A card with sizes shows a price RANGE, so one margin taken from the base
 * price is a lie: a size can be selling below cost while the card says +40%.
 * Returns the headline margin, the worst margin across the sizes, and the
 * price that worst one is.
 */
export function marginForDisplay(input: {
  basePrice: number;
  cost: number;
  variantPrices: number[];
  applies: boolean;
}): { marginPct: number | null; worstMargin: number | null; worstPrice: number | null } {
  const { basePrice, cost, variantPrices, applies } = input;
  if (!applies || !(cost > 0) || !(basePrice > 0)) return { marginPct: null, worstMargin: null, worstPrice: null };
  const at = (p: number) => (p > 0 ? ((p - cost) / p) * 100 : null);
  const marginPct = at(basePrice);
  const priced = variantPrices.filter((p) => p > 0).map((p) => ({ p, m: at(p)! }));
  const worst = priced.length ? priced.reduce((a, b) => (b.m < a.m ? b : a)) : undefined;
  return { marginPct, worstMargin: worst ? worst.m : null, worstPrice: worst ? worst.p : null };
}

const ProductCard = memo(function ProductCard({ product, cart, formatCurrency, onAddToCart, onAdjustQty, onOutOfStock, compact, pinned, onTogglePin, simple, hideCost }: ProductCardProps) {
  const isLowStock = product.stockQty <= product.lowStockThreshold && !product.isService;
  const isOutOfStock = product.stockQty <= 0 && !product.isService;
  const hasVariants = !!product.variants && product.variants.length > 0;
  const variantPrices = hasVariants
    ? (product.variants as { price: number }[]).map(v => Number(v.price) || 0)
    : [];
  const minPrice = hasVariants ? Math.min(...variantPrices) : product.price;
  const maxPrice = hasVariants ? Math.max(...variantPrices) : product.price;
  // "500+" told the seller nothing about what was behind the tap. A range does,
  // and when every option costs the same it reads as a plain price — which is
  // the truth, and means the card looks like any other.
  const priceLabel = !hasVariants
    ? formatCurrency(minPrice)
    : maxPrice > minPrice
      ? `${formatCurrency(minPrice)}–${formatCurrency(maxPrice)}`
      : formatCurrency(minPrice);
  // Variant-aware in-cart state: ANY line for this product counts (a chapati
  // "Single" line must still light up the card), not just variant-less lines.
  const cartLines = cart?.filter(item => item.productId === product.id) || [];
  const cartQty = cartLines.reduce((s, i) => s + i.qty, 0);
  const cartQtyLabel = Number.isInteger(cartQty) ? String(cartQty) : String(Math.round(cartQty * 1000) / 1000);
  const cartItem = cartLines.find(item => !item.variantId);
  const inCart = cartQty > 0;
  const catVis = CATEGORY_VISUALS[product.category] || DEFAULT_CATEGORY_VISUAL;
  const isEatery = product.category === 'Eatery' || product.category === 'Drinks';
  const effCost = isEatery ? effectiveCost(product) : product.cost;
  // A range of prices needs a range of margins. Using the base price alone
  // meant a card could read "+40%" while the biggest size sold below cost.
  const { marginPct, worstMargin: worstVariantMargin, worstPrice } = marginForDisplay({
    basePrice: product.price, cost: effCost, variantPrices, applies: isEatery,
  });
  const marginLabel = worstVariantMargin == null
    ? null
    : marginPct == null || Math.abs(worstVariantMargin - marginPct) < 0.5
      ? `${Math.round(worstVariantMargin)}%`
      : `${Math.round(marginPct)}% (down to ${Math.round(worstVariantMargin)}%)`;
  const handleClick = () => {
    if (isOutOfStock) {
      if (onOutOfStock) onOutOfStock(product);
      return;
    }
    onAddToCart(product);
  };

  // Without a photo the star shares the footer row, so the card stays short.
  const pinButton = onTogglePin && (
            <button onClick={(e) => { e.stopPropagation(); onTogglePin(product.id); }}
              onKeyDown={(e) => e.stopPropagation()}
              aria-label={pinned ? 'Unpin from fast sellers' : 'Pin as fast seller'}
              aria-pressed={!!pinned}
              title={pinned ? 'Unpin from fast sellers' : 'Pin as fast seller'}
              className={`shrink-0 w-9 h-9 -mt-0.5 -mr-0.5 rounded-lg border flex items-center justify-center transition-all active:scale-90 cursor-pointer ${
                pinned ? 'bg-gold-brand border-black/20 text-black' : 'bg-white/5 border-white/10 text-zinc-500 hover:text-gold-brand'
              }`}>
              <Star className={`w-4 h-4 ${pinned ? 'fill-black' : ''}`} />
            </button>
  );

  if (compact) {
    return (
      <button
        onClick={handleClick}
        disabled={isOutOfStock && !onOutOfStock}
        aria-label={isOutOfStock ? `${product.name}, sold out${onOutOfStock ? ', open recovery options' : ''}` : `Add ${product.name} to cart, ${formatCurrency(product.price)}${inCart ? `, ${cartQtyLabel} already in cart` : ''}`}
        className={`w-full flex items-center justify-between bg-zinc-900 border border-zinc-800 hover:border-gold-brand/40 p-4 rounded-xl transition-all text-left cursor-pointer active:scale-[0.98] min-h-[76px] ${
          isOutOfStock ? (onOutOfStock ? 'opacity-70' : 'opacity-30') : ''
        } ${inCart ? 'border-gold-brand/40 bg-gold-brand/5' : ''}`}
      >
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold text-zinc-100 truncate leading-snug">{product.name}</p>
          <p className="text-[11px] text-zinc-500 font-medium mt-0.5 truncate tracking-wide">
            {product.category} • {formatCurrency(product.price)}
            {!product.isService && ` • ${product.stockQty} left`}
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0 ml-3">
          {inCart && <span className="text-xs font-bold text-gold-brand tabular-nums">×{cartQtyLabel}</span>}
          <div className={`w-11 h-11 rounded-xl flex items-center justify-center font-black text-lg ${isOutOfStock ? 'bg-rose-950/60 text-rose-300 text-[9px] uppercase tracking-wider' : 'bg-gold-brand text-black'}`} aria-hidden="true">{isOutOfStock ? (onOutOfStock ? 'Fix' : '×') : '+'}</div>
        </div>
      </button>
    );
  }

  // Simple mode (#7): beginners get exactly ONE obvious tap target — the whole
  // card is a single button. No pin star, no stepper, no nested buttons.
  // Tapping adds one; variants still open their picker via onAddToCart.
  if (simple) {
    return (
      <button
        onClick={handleClick}
        disabled={isOutOfStock && !onOutOfStock}
        aria-label={isOutOfStock ? `${product.name}, sold out${onOutOfStock ? ', open recovery options' : ''}` : `Add ${product.name} to cart, ${priceLabel}${inCart ? `, ${cartQtyLabel} already in cart` : ''}`}
        className={`bg-[#141414] border rounded-2xl overflow-hidden cursor-pointer active:scale-[0.97] transition-all flex flex-col text-left focus-visible:outline-2 focus-visible:outline-gold-brand w-full min-h-[76px] ${
          isOutOfStock
            ? 'opacity-40 border-dashed border-rose-800/40'
            : inCart
            ? 'border-gold-brand shadow-[0_0_15px_rgba(255,204,0,0.12)]'
            : 'border-white/5 hover:border-gold-brand/30'
        }`}
      >
        <div className="relative w-full" style={product.imageUrl ? { paddingTop: '82%' } : { height: 44 }}>
          {product.imageUrl ? (
            <img referrerPolicy="no-referrer" src={product.imageUrl} alt=""
              className="absolute inset-0 w-full h-full object-cover"
              onError={(e) => { (e.target as HTMLElement).style.display = 'none'; }} />
          ) : (
            <div className={`absolute inset-0 w-full h-full bg-gradient-to-br ${catVis.gradient} flex items-center justify-center`}></div>
          )}
          {isOutOfStock ? (
            <div className="photo-badge absolute top-2 right-2 bg-black/70 backdrop-blur-md text-rose-300 text-[10px] font-bold px-2.5 py-1 rounded-lg border border-white/15 shadow-md uppercase tracking-[0.08em] leading-none">Sold out</div>
          ) : inCart ? (
            <div className="absolute top-2 right-2 bg-gold-brand text-black text-[10px] font-bold px-2.5 py-1 rounded-lg border border-black/20 shadow-md tracking-[0.08em] leading-none tabular-nums">{cartQtyLabel} in cart</div>
          ) : !product.isService ? (
            <div className="photo-badge absolute top-2 right-2 bg-black/70 backdrop-blur-md text-zinc-200 text-[10px] font-semibold px-2.5 py-1 rounded-lg border border-white/15 shadow-md tracking-[0.08em] leading-none">{product.stockQty}</div>
          ) : null}
          {/* Price lives on the photo (bottom-left) so the + / Choose button can
              never squeeze it out on narrow phones. Solid chip, always legible. */}
          {!isOutOfStock && (
            <div className="photo-badge absolute bottom-2 left-2 bg-black/75 backdrop-blur-md text-gold-brand text-xs font-black px-2.5 py-1 rounded-lg border border-white/15 shadow-md tabular-nums leading-none">
              {priceLabel}
            </div>
          )}
        </div>
        <div className="p-2 flex flex-col gap-0.5 flex-1 min-h-0 w-full">
          <span className="text-sm font-bold text-zinc-100 leading-snug line-clamp-2">
            {product.name}
          </span>
          <span className="flex items-center justify-end mt-auto gap-2">
            <span className="shrink-0 h-10 px-4 bg-gold-brand text-black rounded-xl flex items-center justify-center font-black text-xs uppercase tracking-wider" aria-hidden="true">
              {hasVariants ? 'Choose' : <Plus className="w-5 h-5" />}
            </span>
          </span>
        </div>
      </button>
    );
  }

  return (
    <div
      role="button"
      tabIndex={isOutOfStock && !onOutOfStock ? -1 : 0}
      aria-label={isOutOfStock ? `${product.name}, sold out${onOutOfStock ? ', open recovery options' : ''}` : `${product.name}, ${priceLabel}${hasVariants ? ', choose an option' : ''}${!product.isService ? `, ${product.stockQty} in stock` : ''}${inCart ? `, ${cartQtyLabel} in cart` : ''}. Activate to ${hasVariants ? 'choose options' : 'add to cart'}.`}
      aria-disabled={isOutOfStock && !onOutOfStock}
      onClick={handleClick}
      onKeyDown={(e) => {
        if (isOutOfStock) {
          if (onOutOfStock && (e.key === 'Enter' || e.key === ' ')) {
            e.preventDefault();
            onOutOfStock(product);
          }
          return;
        }
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onAddToCart(product); }
      }}
      className={`bg-[#141414] border rounded-2xl overflow-hidden cursor-pointer active:scale-[0.97] transition-all flex flex-col focus-visible:outline-2 focus-visible:outline-gold-brand ${
        isOutOfStock
          ? 'opacity-40 border-dashed border-rose-800/40'
          : inCart
          ? 'border-gold-brand shadow-[0_0_15px_rgba(255,204,0,0.12)]'
          : 'border-white/5 hover:border-gold-brand/30'
      }`}
    >
      {/* 4:3 photo (not square): price already lives on the image, so a
          shorter card fits more items per screen and survives big keyboards. */}
      <div className="relative w-full" style={{ ...(product.imageUrl ? { paddingTop: '82%' } : { height: 44 }), backgroundImage: `linear-gradient(to bottom right, ${catVis.gradient.replace(/from-|via-|to-|\/.*/g, '').trim()})` }}>
        {product.imageUrl ? (
          <img referrerPolicy="no-referrer" src={product.imageUrl} alt={product.name}
            className="absolute inset-0 w-full h-full object-cover"
            onError={(e) => { (e.target as HTMLElement).style.display = 'none'; }} />
        ) : (
          <div className={`absolute inset-0 w-full h-full bg-gradient-to-br ${catVis.gradient} flex items-center justify-center`}></div>
        )}
        {/* Mistake 1 fix: badges sit on ANY product photo (dark, bright, busy), so
            they get a solid container + outline + shadow — never bare text/icons
            on the image. See video "icons lost in the image". */}
        {isOutOfStock ? (
          <div className="photo-badge absolute top-2 right-2 bg-black/70 backdrop-blur-md text-rose-300 text-[10px] font-bold px-2.5 py-1 rounded-lg border border-white/15 shadow-md uppercase tracking-[0.08em] leading-none">Sold out</div>
        ) : inCart && !product.isService ? (
          <div className="absolute top-2 right-2 bg-gold-brand text-black text-[10px] font-bold px-2.5 py-1 rounded-lg border border-black/20 shadow-md tracking-[0.08em] leading-none tabular-nums">{cartQtyLabel} in cart</div>
        ) : isLowStock ? (
          <div className="photo-badge absolute top-2 right-2 bg-black/70 backdrop-blur-md text-amber-300 text-[10px] font-bold px-2.5 py-1 rounded-lg border border-white/15 shadow-md tracking-[0.08em] leading-none">Only {product.stockQty} left</div>
        ) : (
          !product.isService && (
            <div className="photo-badge absolute top-2 right-2 bg-black/70 backdrop-blur-md text-zinc-200 text-[10px] font-semibold px-2.5 py-1 rounded-lg border border-white/15 shadow-md tracking-[0.08em] leading-none">{product.stockQty}</div>
          )
        )}
        {/* Price lives on the photo (bottom-left) so the + / stepper can never
            squeeze it out on narrow phones. Solid chip, always legible. */}
        {!isOutOfStock && (
          <div className="photo-badge absolute bottom-2 left-2 bg-black/75 backdrop-blur-md text-gold-brand text-xs sm:text-[13px] font-black font-display px-2.5 py-1 rounded-lg border border-white/15 shadow-md tabular-nums leading-none">
            {priceLabel}{product.saleUnit ? <span className="text-[10px] font-semibold"> / {product.saleUnit}</span> : null}
          </div>
        )}
      </div>

      <div className="p-2.5 flex flex-col gap-0.5 flex-1 min-h-0">
        {/* Mistake 7 fix: title stands out without shouting — sentence case,
            semibold (not black/uppercase), tight leading for easy scanning. */}
        {/* Names first (scanning), price second: new users look for the item,
            not the number. */}
        <div className="flex items-start gap-1">
          <h3 className="flex-1 min-w-0 text-[14px] sm:text-base font-semibold text-zinc-100 leading-snug line-clamp-2">
            {product.name}
          </h3>
          {/* Pin lives in the footer, not on the photo. On the photo it was a
              32px target inside the card's add-to-cart area: a near-miss rang
              the item up, and a thumb reaching for the top-left corner of a
              phone is exactly where it was. */}
          {product.imageUrl && pinButton}
        </div>
        {/* Price is on the photo now — this row keeps only the trust signal
            (stock / margin / cost) + the tap target, so nothing truncates. */}
        <div className="flex items-center justify-between mt-auto gap-1">
          {!product.imageUrl && pinButton}
          <div className="min-w-0 flex-1">
            {isLowStock && !isOutOfStock && !product.isService ? (
              <p className="text-[11px] font-semibold text-amber-400/90 mt-0.5 truncate">Only {product.stockQty} left</p>
            ) : !hideCost && marginLabel !== null && marginPct !== null ? (
              <p className={`text-[11px] font-bold mt-0.5 break-words ${worstVariantMargin != null && worstVariantMargin <= 0 ? 'text-rose-400' : marginPct <= 0 ? 'text-rose-400' : marginPct < 20 ? 'text-amber-400' : 'text-emerald-400'}`}>
                {marginPct <= 0 ? 'Loss' : `+${marginLabel}`}
                {worstVariantMargin != null && worstVariantMargin <= 0 && marginPct > 0 && worstPrice != null && ` at ${formatCurrency(worstPrice)}`}
              </p>
            ) : (
              !hideCost && product.cost > 0 ? (
                <p className="text-[11px] text-zinc-500 font-medium mt-0.5 truncate tabular-nums">{formatCurrency(product.cost)}</p>
              ) : (
                !product.isService && <p className="text-[11px] text-zinc-500 font-medium mt-0.5 truncate">{product.stockQty} in stock</p>
              )
            )}
          </div>
          {isOutOfStock ? (
            <button
              type="button"
              disabled={!onOutOfStock}
              onClick={(e) => { e.stopPropagation(); onOutOfStock?.(product); }}
              onKeyDown={(e) => e.stopPropagation()}
              aria-label={`${product.name} is sold out, open recovery options`}
              className="touch-target rounded-xl flex items-center justify-center px-2 text-[9px] font-black uppercase tracking-wider bg-rose-950/50 text-rose-300 hover:bg-rose-900/60 disabled:opacity-40 disabled:cursor-not-allowed"
            >
              Recover
            </button>
          ) : hasVariants ? (
            <span className="text-[10px] text-amber-300/90 font-semibold tracking-[0.06em] border border-white/10 bg-white/5 rounded-lg px-2 py-1.5">
              Options
            </span>
          ) : cartItem && onAdjustQty ? (
            <div className="flex items-center gap-1" onClick={(e) => e.stopPropagation()} onKeyDown={(e) => e.stopPropagation()}>
              <button onClick={() => onAdjustQty(product.id, -1)} aria-label={`Remove one ${product.name} from cart`} className="touch-target rounded-xl bg-zinc-800 hover:bg-zinc-700 text-white text-lg font-bold flex items-center justify-center transition-all active:scale-90">-</button>
              <span className="text-sm font-black text-white px-1 min-w-[20px] text-center font-mono tabular-nums" aria-live="polite">{cartItem.qty}</span>
              <button onClick={() => onAdjustQty(product.id, 1)} aria-label={`Add one more ${product.name} to cart`} className="touch-target rounded-xl bg-gold-brand hover:bg-gold-medium text-black text-lg font-black flex items-center justify-center transition-all active:scale-90">+</button>
            </div>
          ) : (
            <button
              type="button"
              onClick={(e) => { e.stopPropagation(); onAddToCart(product); }}
              aria-label={`Add ${product.name} to cart`}
              className="touch-target rounded-xl flex items-center justify-center transition-all active:scale-90 bg-zinc-800 hover:bg-gold-brand text-zinc-400 hover:text-black"
            >
              <Plus className="w-5 h-5" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
});

export default ProductCard;
