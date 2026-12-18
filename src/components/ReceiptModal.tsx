import { X, Printer, Share2, Copy, Check, Bluetooth, Image as ImageIcon } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { Sale, StoreSettings } from '../types';
import { buildReceiptLines, cashGiven, printReceiptContent, receiptText, receiptThermalText } from '../utils/receipt';
import { customerWhatsAppUrl } from '../utils/customers';
import { printViaBluetooth } from '../utils/bluetoothPrint';
import { renderReceiptPng } from '../utils/receiptImage';
import { downloadBlob } from '../utils/download';
import { efrisApi } from '../api';

interface ReceiptModalProps {
  sale: Sale;
  settings: StoreSettings;
  formatCurrency: (val: number) => string;
  onClose: () => void;
  triggerToast: (msg: string, type: 'success' | 'error' | 'info') => void;
  onFiscalUpdate?: (sale: Sale) => void;
  // Fresh receipts (just completed a sale) close by themselves so the next
  // customer never waits on an extra tap. Any touch or keypress means the
  // cashier is using it, and cancels the timer. Reprints pass nothing.
  autoCloseMs?: number;
  /** Extra actions under the receipt. The fresh receipt covers the screen for
   *  three seconds right after a sale -- the exact moment she notices she rang
   *  the wrong thing -- so Undo belongs here. */
  footer?: React.ReactNode;
  /** From Regulars, so WhatsApp opens their chat instead of a contact list. */
  customerPhone?: string;
}

export default function ReceiptModal({ sale, settings, formatCurrency, onClose, triggerToast, onFiscalUpdate, autoCloseMs, footer, customerPhone }: ReceiptModalProps) {
  const [copied, setCopied] = useState(false);
  const [renderingPng, setRenderingPng] = useState(false);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const interacted = useRef(false);
  // A thumb brushing the screen while reaching for change was enough to pin the
  // receipt open for good, with nothing saying why. It now takes a deliberate
  // drag, which no thumb produces by accident.
  const downAt = useRef<{ x: number; y: number } | null>(null);
  const cancelAutoClose = () => { interacted.current = true; };
  const change = cashGiven(sale);
  const changeDue = change?.change || 0;
  useEffect(() => {
    // Never while there is change to hand back: the figure must stay up.
    if (!autoCloseMs || autoCloseMs <= 0 || changeDue > 0) return;
    interacted.current = false;
    const timer = window.setTimeout(() => {
      if (!interacted.current) onCloseRef.current();
    }, autoCloseMs);
    return () => window.clearTimeout(timer);
  }, [sale.id, autoCloseMs, changeDue]);
  const [fiscal, setFiscal] = useState({
    status: sale.efrisStatus || 'none',
    fdn: sale.efrisFdn || '',
    verify: sale.efrisVerify || '',
    invoiceNo: sale.efrisInvoiceNo || '',
    error: sale.efrisError || '',
  });
  const [issuing, setIssuing] = useState(false);
  const efrisOn = !!settings.efris?.enabled && settings.efris.mode !== 'off';

  const handleIssueFiscal = async () => {
    setIssuing(true);
    try {
      const res = await efrisApi.issue(sale.id);
      const updated = res.sale;
      setFiscal({
        status: (updated.efrisStatus as typeof fiscal.status) || 'issued',
        fdn: updated.efrisFdn || '',
        verify: updated.efrisVerify || '',
        invoiceNo: updated.efrisInvoiceNo || '',
        error: updated.efrisError || '',
      });
      onFiscalUpdate?.(updated);
      triggerToast(updated.efrisFdn ? `Fiscal invoice filed: ${updated.efrisFdn}` : 'Fiscal invoice filed', 'success');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Fiscal filing failed';
      setFiscal(prev => ({ ...prev, status: 'failed', error: msg }));
      triggerToast(msg.slice(0, 110), 'error');
    } finally {
      setIssuing(false);
    }
  };

  const logoUrl = (settings.receiptLogoUrl || '').trim();
  // Filing a fiscal invoice happens on this screen, so its result is merged in.
  const shown: Sale = {
    ...sale,
    efrisStatus: fiscal.status,
    efrisFdn: fiscal.fdn,
    efrisInvoiceNo: fiscal.invoiceNo,
    efrisVerify: fiscal.verify,
  };
  const content = buildReceiptLines(shown, settings.shopName, formatCurrency, settings);
  const text = receiptText(content);

  const handlePrint = () => {
    if (printReceiptContent(content, logoUrl)) return;
    triggerToast('Popup blocked on this device — use Copy to share the receipt', 'error');
  };

  const handleWhatsApp = () => {
    // Straight to the customer when the shop has their number.
    const url = customerWhatsAppUrl(customerPhone, text) || `https://wa.me/?text=${encodeURIComponent(text)}`;
    const win = window.open(url, '_blank');
    if (!win) triggerToast('Could not open WhatsApp — receipt copied instead', 'info');
    try { navigator.clipboard?.writeText(text); } catch {}
  };

  const handleCopy = async () => {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
      } else {
        const ta = document.createElement('textarea');
        ta.value = text;
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
      }
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      triggerToast('Copy failed', 'error');
    }
  };

  const handleBluetooth = async () => {
    try {
      const ok = await printViaBluetooth(receiptThermalText(content));
      if (ok) triggerToast('Sent to Bluetooth printer', 'success');
      else triggerToast('Bluetooth printer not found', 'error');
    } catch (e) {
      triggerToast((e as Error).message || 'Bluetooth print failed', 'error');
    }
  };

  // Designed receipt as a PNG: layout, logo and totals baked into pixels, so
  // what the customer keeps can't be edited afterwards. Shares straight to
  // WhatsApp/gallery where supported, otherwise saves to the phone.
  const handlePng = async () => {
    setRenderingPng(true);
    try {
      const blob = await renderReceiptPng(shown, settings, formatCurrency);
      const filename = `receipt-${sale.orderNumber.replace(/[^A-Za-z0-9]+/g, '-').slice(0, 40) || sale.id}.png`;
      const nav = navigator as Navigator & {
        canShare?: (data: { files?: File[] }) => boolean;
        share?: (data: { files: File[]; title?: string }) => Promise<void>;
      };
      const file = new File([blob], filename, { type: 'image/png' });
      if (nav.canShare?.({ files: [file] })) {
        try {
          await nav.share({ files: [file], title: `Receipt ${sale.orderNumber}` });
          triggerToast('Receipt image shared', 'success');
          return;
        } catch { /* share sheet dismissed — fall through to download */ }
      }
      if (downloadBlob(blob, filename)) triggerToast('Receipt image saved', 'success');
      else triggerToast('Could not save the image on this device', 'error');
    } catch {
      triggerToast('Could not make the receipt image on this device', 'error');
    } finally {
      setRenderingPng(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/85 backdrop-blur-md z-[110] flex items-center justify-center p-4">
      <div
        className="bg-[#141414] border border-white/10 rounded-3xl w-full max-w-sm p-6 shadow-2xl max-h-[92vh] flex flex-col"
        onPointerDown={(e) => { downAt.current = { x: e.clientX, y: e.clientY }; }}
        onPointerUp={(e) => {
          const d = downAt.current;
          downAt.current = null;
          if (!d) return;
          const onReceipt = !!(e.target as HTMLElement).closest('[data-receipt]');
          if (!onReceipt && Math.abs(e.clientX - d.x) < 12 && Math.abs(e.clientY - d.y) < 12) return;
          cancelAutoClose();
        }}
        onKeyDown={cancelAutoClose}
      >
        <div className="flex justify-between items-center pb-4 border-b border-white/5 mb-4">
          <div>
            <h3 className="text-sm font-black text-white uppercase tracking-wider font-display">Receipt</h3>
            {autoCloseMs && changeDue <= 0 ? (
              <p role="status" className="text-[11px] text-zinc-400 font-bold uppercase mt-0.5 leading-snug">
                Closes by itself. Touch the receipt to keep it open.
              </p>
            ) : null}
          </div>
          <button onClick={onClose} aria-label="Close receipt" className="w-11 h-11 flex items-center justify-center shrink-0 text-zinc-500 hover:text-white rounded-lg hover:bg-white/5 transition-colors cursor-pointer">
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* The one number the seller needs right now is the money to hand back. */}
        {autoCloseMs && change && change.change > 0 ? (
          <div className="mb-3 rounded-xl border border-emerald-600/40 bg-emerald-950/30 px-4 py-3 flex items-center justify-between gap-3">
            <span className="text-sm font-bold text-emerald-300">Give change</span>
            <span className="text-2xl font-black text-emerald-300 font-display tabular-nums">{formatCurrency(change.change)}</span>
          </div>
        ) : null}
        <div data-receipt className="bg-white text-black font-mono rounded-xl p-4 overflow-y-auto flex-1 min-h-[120px]">
          <div className="text-center">
            {logoUrl ? (
              <img src={logoUrl} alt="" className="inline-block max-h-16 max-w-[190px] object-contain mb-1"
                onError={(e) => { (e.target as HTMLElement).style.display = 'none'; }} />
            ) : null}
            <h1 className="text-sm font-black uppercase">{content.shopName}</h1>
          </div>
          {content.lines.map((l, idx) => l.style === 'divider' ? (
            <div key={idx} className="border-t border-dashed border-zinc-400 my-2" />
          ) : l.right ? (
            <div key={idx} className={`flex justify-between gap-3 py-0.5 ${l.style === 'total' ? 'text-base font-black' : 'text-xs'}`}>
              <span className="min-w-0 break-words">{l.left}</span>
              <span className="whitespace-nowrap tabular-nums">{l.right}</span>
            </div>
          ) : (
            <p key={idx} className={`text-xs text-center break-words ${l.style === 'fiscal' ? 'font-black' : l.style === 'warning' ? 'font-black text-sm' : ''}`}>{l.left}</p>
          ))}
          {content.footer && <p className="text-xs text-center font-bold mt-1 break-words">{content.footer}</p>}
        </div>

        {efrisOn && fiscal.status !== 'issued' && (
          <button onClick={handleIssueFiscal} disabled={issuing}
            className="mt-3 w-full h-11 bg-gold-brand hover:bg-yellow-400 disabled:opacity-60 text-black font-bold text-xs rounded-xl transition-all active:scale-95 cursor-pointer">
            {issuing ? 'Filing…' : fiscal.status === 'failed' ? 'Retry fiscal filing' : 'File URA fiscal invoice'}
          </button>
        )}
        {fiscal.status === 'failed' && fiscal.error && (
          <p className="mt-2 text-[10px] text-rose-400 font-bold">Fiscal filing failed: {fiscal.error.slice(0, 120)}</p>
        )}

        <div className="grid grid-cols-3 gap-2 mt-4">
          <button onClick={handlePrint} title="Print, or save as PDF from the print dialog"
            className="h-11 bg-zinc-800 hover:bg-zinc-700 text-white font-bold text-xs rounded-xl transition-all active:scale-95 flex items-center justify-center gap-1.5 cursor-pointer">
            <Printer className="w-3.5 h-3.5" /> Print
          </button>
          <button onClick={handlePng} disabled={renderingPng} title="Save or share the receipt as a designed image"
            className="h-11 bg-violet-700 hover:bg-violet-600 disabled:opacity-60 text-white font-bold text-xs rounded-xl transition-all active:scale-95 flex items-center justify-center gap-1.5 cursor-pointer">
            <ImageIcon className="w-3.5 h-3.5" /> {renderingPng ? '…' : 'Picture'}
          </button>
          <button onClick={handleWhatsApp}
            className="h-11 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs rounded-xl transition-all active:scale-95 flex items-center justify-center gap-1.5 cursor-pointer">
            <Share2 className="w-3.5 h-3.5" /> WhatsApp
          </button>
          <button onClick={handleCopy}
            className="h-11 bg-zinc-800 hover:bg-zinc-700 text-white font-bold text-xs rounded-xl transition-all active:scale-95 flex items-center justify-center gap-1.5 cursor-pointer">
            {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />} {copied ? 'Copied' : 'Copy'}
          </button>
          <button onClick={handleBluetooth}
            className="h-11 bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs rounded-xl transition-all active:scale-95 flex items-center justify-center gap-1.5 cursor-pointer">
            <Bluetooth className="w-3.5 h-3.5" /> Printer
          </button>
        </div>
        {footer}
      </div>
    </div>
  );
}
