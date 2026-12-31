// Sound and vibration for the whole app, in one place, so the same thing always
// feels the same: a tick for a tap that counts, one note for saved, two rising
// notes for a finished sale, a low double buzz for "that did not work".
// Sound and vibration are chosen separately on each phone. iPhones do not let
// a web app vibrate, so there the sound carries it alone.
const SOUND_KEY = 'boss_pos_charge_sound';
const VIBRATE_KEY = 'boss_pos_vibrate';

const read = (key: string) => { try { return localStorage.getItem(key); } catch { return null; } };
const write = (key: string, on: boolean) => { try { localStorage.setItem(key, on ? '1' : '0'); } catch {} };

export const soundOn = () => read(SOUND_KEY) !== '0';
// One switch used to cover both, so a phone that turned it off stays quiet.
export const vibrateOn = () => (read(VIBRATE_KEY) ?? read(SOUND_KEY)) !== '0';
export const canVibrate = () => typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function';
export const setSound = (on: boolean) => {
  // Keep the vibration choice where it was before sound had its own switch.
  write(VIBRATE_KEY, vibrateOn());
  write(SOUND_KEY, on);
};
export const setVibrate = (on: boolean) => write(VIBRATE_KEY, on);

type Note = [freq: number, delay: number, length: number, volume: number];
interface Signal { buzz: number | number[]; notes: Note[] }

const SIGNALS = {
  key: { buzz: 12, notes: [] },
  tick: { buzz: 20, notes: [[660, 0, 0.06, 0.12]] },
  good: { buzz: 35, notes: [[784, 0, 0.12, 0.14]] },
  sale: { buzz: [40, 50, 70], notes: [[880, 0, 0.12, 0.2], [1174, 0.14, 0.18, 0.2]] },
  error: { buzz: [80, 60, 80], notes: [[220, 0, 0.12, 0.24], [175, 0.15, 0.18, 0.24]] },
  remind: { buzz: [60, 80, 60], notes: [[660, 0, 0.12, 0.12], [880, 0.18, 0.14, 0.12]] },
} satisfies Record<string, Signal>;
export type SignalName = keyof typeof SIGNALS;

// One audio context for the app. A new one per beep runs out on cheap phones,
// and on an iPhone only one that was woken by a tap may play.
let audio: AudioContext | null = null;
function context(): AudioContext | null {
  if (audio) return audio;
  const w = window as unknown as { AudioContext?: typeof AudioContext; webkitAudioContext?: typeof AudioContext };
  const AC = w.AudioContext || w.webkitAudioContext;
  audio = AC ? new AC() : null;
  return audio;
}

function sing(notes: readonly Note[]) {
  const ctx = context();
  if (!ctx) return;
  const start = () => {
    for (const [freq, delay, length, volume] of notes) {
      const at = ctx.currentTime + delay;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(volume, at);
      gain.gain.exponentialRampToValueAtTime(0.001, at + length);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(at);
      osc.stop(at + length + 0.01);
    }
  };
  if (ctx.state === 'running') start();
  else void ctx.resume().then(start).catch(() => {});
}

export function signal(name: SignalName): void {
  const { buzz, notes } = SIGNALS[name] as Signal;
  try { if (vibrateOn() && canVibrate()) navigator.vibrate(buzz); } catch {}
  try { if (notes.length && soundOn()) sing(notes); } catch {}
  if (name !== 'key') last = { name, at: Date.now() };
}

let last: { name: SignalName; at: number } = { name: 'key', at: 0 };
let touchedAt = 0;

/** Which signal a message on screen deserves, if any. Exported for its tests. */
export function messageSignal(type: 'success' | 'error' | 'info', now: number, touched: number, before: { name: SignalName; at: number }): SignalName | null {
  if (type === 'info') return null;
  // A sync that finishes by itself must not make a phone on the counter beep.
  if (now - touched > 8000) return null;
  const since = now - before.at;
  if (type === 'error') return before.name === 'error' && since < 600 ? null : 'error';
  // The sale already sang; "Sale saved" is the same news.
  if (before.name === 'sale' && since < 4000) return null;
  return since < 600 ? null : 'good';
}

export function signalMessage(type: 'success' | 'error' | 'info'): void {
  if (typeof document !== 'undefined' && document.hidden) return;
  const name = messageSignal(type, Date.now(), touchedAt, last);
  if (name) signal(name);
}

/** Notes when the person last touched the app, and wakes the sound on that touch. */
export function listenForTouch(): void {
  const touched = () => {
    touchedAt = Date.now();
    try { if (soundOn() && audio && audio.state === 'suspended') void audio.resume(); else if (soundOn()) context(); } catch {}
  };
  for (const event of ['pointerdown', 'keydown'] as const) window.addEventListener(event, touched, { capture: true, passive: true });
}
