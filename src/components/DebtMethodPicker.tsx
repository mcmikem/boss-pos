import { DEBT_PAYMENT_METHODS, type DebtPaymentMethod } from '../utils/creditSales';

/** Cash goes in the drawer, phone money does not. Without asking, a MoMo
 *  repayment was booked as cash and the drawer came up short at close. */
export function DebtMethodPicker({ value, onChange }: { value: DebtPaymentMethod; onChange: (m: DebtPaymentMethod) => void }) {
  return (
    <div className="grid grid-cols-3 gap-2 mb-4" role="group" aria-label="How they paid">
      {DEBT_PAYMENT_METHODS.map(m => (
        <button key={m} type="button" onClick={() => onChange(m)} aria-pressed={value === m}
          className={`h-11 rounded-xl border text-xs font-bold cursor-pointer ${value === m ? 'border-gold-brand bg-gold-brand/10 text-gold-brand' : 'border-white/10 bg-[#0A0A0A] text-zinc-400'}`}>
          {m === 'MTN MoMo' ? 'MTN' : m === 'Airtel Money' ? 'Airtel' : 'Cash'}
        </button>
      ))}
    </div>
  );
}
