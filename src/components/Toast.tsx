import { useEffect, useRef } from 'react';
import { CheckCircle, AlertTriangle, Info, X } from 'lucide-react';

export interface ToastAction {
  label: string;
  onClick: () => void;
}

export type TriggerToast = (message: string, type: 'success' | 'error' | 'info', action?: ToastAction) => void;

interface ToastProps {
  message: string;
  type: 'success' | 'error' | 'info';
  action?: ToastAction;
  onClose: () => void;
}

export default function Toast({ message, type, action, onClose }: ToastProps) {
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const actionRef = useRef(action);
  actionRef.current = action;

  // Keyed on the message, and the empty deps were the bug: every later message
  // reused this same mounted Toast, so it inherited whatever was LEFT of the
  // previous message's four seconds. Ring six items in six seconds and the last
  // confirmation could be gone before she looked up from the till.
  useEffect(() => {
    // Action toasts linger so there's time to read and tap.
    const timer = setTimeout(() => {
      onCloseRef.current();
    }, actionRef.current ? 6000 : 4000);
    return () => clearTimeout(timer);
  }, [message]);

  const bgStyles = {
    success: 'bg-emerald-950 border border-emerald-500/30 text-emerald-300',
    error: 'bg-rose-950 border border-rose-500/30 text-rose-300',
    info: 'bg-amber-950 border border-amber-500/30 text-amber-300',
  };

  const icons = {
    success: <CheckCircle className="w-5 h-5 text-emerald-400" aria-hidden="true" />,
    error: <AlertTriangle className="w-5 h-5 text-rose-400" aria-hidden="true" />,
    info: <Info className="w-5 h-5 text-amber-400" aria-hidden="true" />,
  };

  return (
    <div
      role={type === 'error' ? 'alert' : 'status'}
      aria-live={type === 'error' ? 'assertive' : 'polite'}
      aria-atomic="true"
      // Under the header. Anywhere near the bottom it covered Undo, the receipt
      // buttons or the total, which are what the seller needs next.
      className={`fixed top-[calc(env(safe-area-inset-top)+4rem)] inset-x-4 mx-auto w-fit z-[3000] flex items-center gap-3 px-4 py-3 rounded-xl shadow-2xl animate-slide-up max-w-md ${bgStyles[type]}`}
    >
      {icons[type]}
      <span className="text-sm font-medium tracking-wide">{message}</span>
      {action && (
        <button
          type="button"
          onClick={() => { action.onClick(); onClose(); }}
          className="ml-1 shrink-0 h-9 px-3 bg-gold-brand text-black font-black text-[11px] rounded-lg uppercase tracking-wider cursor-pointer active:scale-95"
        >
          {action.label}
        </button>
      )}
      <button
        type="button"
        onClick={onClose}
        aria-label="Dismiss notification"
        className="ml-2 hover:opacity-80 active:scale-90 transition-all"
        id="close-toast-btn"
      >
        <X className="w-4 h-4" aria-hidden="true" />
      </button>
    </div>
  );
}