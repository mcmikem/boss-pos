import { signal } from '../utils/feedback';
import { useEffect, useState } from 'react';
import { Moon, X } from 'lucide-react';
import { closeReminderState, formatMinutesLeft, type ShopHours } from '../utils/dates';
import { localDayKey } from '../utils/dates';

const DISMISSED_KEY = 'boss_pos_close_reminder_dismissed';

export const BEEP_KEY = 'boss_pos_close_beep_day';

interface CloseReminderBarProps {
  hours: ShopHours;
  leadMinutes?: number;
  soundOn?: boolean;
  onStartClose: () => void;
  onDismiss: () => void;
}

export default function CloseReminderBar({
  hours, leadMinutes, soundOn, onStartClose, onDismiss,
}: CloseReminderBarProps) {
  const [now, setNow] = useState(() => new Date());
  // Dismissal is for TODAY, as the button says. It stored a bare '1', which
  // meant one tap silenced the closing reminder for good.
  const [dismissedDay, setDismissedDay] = useState<string>(() => {
    try { return localStorage.getItem(DISMISSED_KEY) || ''; } catch { return ''; }
  });
  const todayKey = localDayKey(now.toISOString());
  const dismissed = dismissedDay === todayKey;

  useEffect(() => {
    const tick = () => setNow(new Date());
    const iv = window.setInterval(tick, 30_000);
    document.addEventListener('visibilitychange', tick);
    return () => { window.clearInterval(iv); document.removeEventListener('visibilitychange', tick); };
  }, []);

  const state = closeReminderState(hours, leadMinutes, now);

  // One short beep when the reminder first appears, once a day, not each time
  // this screen opens.
  const showing = !!state && !dismissed;
  useEffect(() => {
    if (!showing || !soundOn) return;
    try {
      if (localStorage.getItem(BEEP_KEY) === todayKey) return;
      localStorage.setItem(BEEP_KEY, todayKey);
    } catch {}
    signal('remind');
  }, [showing, soundOn, todayKey]);

  // Every hook above runs on every render. The early return belongs here.
  if (!state || dismissed) return null;

  const urgent = state.minutesLeft <= 15;
  const label = state.minutesLeft <= 0
    ? 'Closing time has passed'
    : `${formatMinutesLeft(state.minutesLeft)} to close`;

  return (
    <div
      role="status"
      aria-live="polite"
      className={`rounded-2xl border px-4 py-3 mb-4 flex items-center gap-3 ${
        urgent ? 'bg-rose-950/40 border-rose-600/50' : 'bg-amber-950/30 border-amber-500/40'
      }`}
    >
      <span
        aria-hidden="true"
        className={`w-2 h-2 rounded-full shrink-0 ${urgent ? 'bg-rose-400 animate-pulse' : 'bg-amber-400'}`}
      />
      <div className="flex-1 min-w-0">
        <p className={`text-xs font-black uppercase tracking-wider ${urgent ? 'text-rose-200' : 'text-amber-200'}`}>
          <Moon className="w-3.5 h-3.5 inline mr-1.5 -mt-0.5" />
          {label}
        </p>
        <p className="text-[11px] font-bold text-zinc-400 mt-0.5">
          Count the drawer and finish the books before you lock up.
        </p>
      </div>
      <button
        onClick={onStartClose}
        className="shrink-0 h-11 px-4 rounded-xl bg-gold-brand text-black text-[11px] font-black uppercase tracking-wider active:scale-95 transition-all cursor-pointer"
      >
        Close day
      </button>
      <button
        onClick={() => { setDismissedDay(todayKey); onDismiss(); try { localStorage.setItem(DISMISSED_KEY, todayKey); } catch {} }}
        aria-label="Dismiss closing reminder for today"
        className="shrink-0 p-2 text-zinc-500 hover:text-white rounded-lg hover:bg-white/5 cursor-pointer"
      >
        <X className="w-4 h-4" />
      </button>
    </div>
  );
}
