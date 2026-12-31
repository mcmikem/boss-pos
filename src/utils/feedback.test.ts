import { describe, it, expect, vi, afterEach } from 'vitest';
import { messageSignal, setSound, setVibrate, signal, soundOn, vibrateOn } from './feedback';

const none = { name: 'key' as const, at: 0 };
const T = 100_000;

describe('messageSignal', () => {
  it('stays quiet when nobody touched the phone', () => {
    expect(messageSignal('success', T, T - 9000, none)).toBeNull();
    expect(messageSignal('error', T, T - 9000, none)).toBeNull();
  });
  it('sounds for what the person just did', () => {
    expect(messageSignal('success', T, T - 500, none)).toBe('good');
    expect(messageSignal('error', T, T - 500, none)).toBe('error');
    expect(messageSignal('info', T, T - 500, none)).toBeNull();
  });
  it('does not say the same thing twice', () => {
    expect(messageSignal('success', T, T, { name: 'sale', at: T - 2000 })).toBeNull();
    expect(messageSignal('error', T, T, { name: 'error', at: T - 10 })).toBeNull();
  });
  it('lets an error through after a sale sound', () => {
    expect(messageSignal('error', T, T, { name: 'sale', at: T - 100 })).toBe('error');
  });
});

describe('sound and vibration switches', () => {
  afterEach(() => vi.unstubAllGlobals());
  const phone = (saved: Record<string, string> = {}) => {
    const store = new Map(Object.entries(saved));
    const vibrate = vi.fn();
    vi.stubGlobal('localStorage', { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => store.set(k, v) });
    vi.stubGlobal('navigator', { vibrate });
    vi.stubGlobal('window', {});
    return vibrate;
  };
  it('starts with both on', () => { phone(); expect([soundOn(), vibrateOn()]).toEqual([true, true]); });
  it('keeps a phone that was silenced silent', () => {
    const vibrate = phone({ boss_pos_charge_sound: '0' });
    signal('error');
    expect(vibrate).not.toHaveBeenCalled();
  });
  it('switches one without the other', () => {
    const vibrate = phone();
    setSound(false);
    expect([soundOn(), vibrateOn()]).toEqual([false, true]);
    signal('tick');
    expect(vibrate).toHaveBeenCalledWith(20);
    setSound(true);
    setVibrate(false);
    expect([soundOn(), vibrateOn()]).toEqual([true, false]);
  });
  it('turning sound back on does not bring back vibration', () => {
    phone({ boss_pos_charge_sound: '0' });
    setSound(true);
    expect([soundOn(), vibrateOn()]).toEqual([true, false]);
  });
});
