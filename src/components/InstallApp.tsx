// "Put the app on this phone." One tap where the browser allows it. iPhone
// allows no website to do that, so there it shows the two taps as pictures.
// Anywhere else with nothing to offer, it shows nothing.
import { Download, Share, SquarePlus, X } from 'lucide-react';
import { install, useCanInstall } from '../utils/install';

const installed = () => {
  try {
    return window.matchMedia('(display-mode: standalone)').matches || (navigator as unknown as { standalone?: boolean }).standalone === true;
  } catch { return false; }
};
const isIPhone = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

export default function InstallApp({ onClose }: { onClose?: () => void }) {
  const canInstall = useCanInstall();
  if (installed() || (!canInstall && !isIPhone())) return null;
  return (
    <div className="flex items-center gap-2 rounded-2xl border border-gold-brand/40 bg-gold-brand/5 p-3 mb-3">
      {canInstall ? (
        <button onClick={() => void install()}
          className="flex-1 h-12 flex items-center justify-center gap-2 rounded-xl bg-gold-brand text-black text-sm font-black">
          <Download className="w-5 h-5" aria-hidden="true" /> Install the app
        </button>
      ) : (
        <p className="flex-1 text-sm font-bold text-white leading-7">
          Install: tap <Share className="inline w-5 h-5 text-gold-brand" aria-label="the Share button" /> then{' '}
          <SquarePlus className="inline w-5 h-5 text-gold-brand" aria-hidden="true" /> Add to Home Screen
        </p>
      )}
      {onClose && (
        <button onClick={onClose} aria-label="Not now" className="h-10 w-10 flex items-center justify-center text-zinc-500">
          <X className="w-5 h-5" />
        </button>
      )}
    </div>
  );
}
