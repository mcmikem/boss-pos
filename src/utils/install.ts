/**
 * The browser offers installing once, often before any screen is ready to show
 * a button, so it is caught here as soon as the app loads and kept.
 */
import { useSyncExternalStore } from 'react';

type InstallEvent = Event & { prompt: () => Promise<unknown>; userChoice?: Promise<{ outcome: string }> };

let waiting: InstallEvent | null = null;
const listeners = new Set<() => void>();
const set = (next: InstallEvent | null) => { waiting = next; listeners.forEach((l) => l()); };

export function listenForInstall(): void {
  window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); set(e as InstallEvent); });
  window.addEventListener('appinstalled', () => set(null));
}

/** Opens the device's own install box. True when the person accepted. */
export async function install(): Promise<boolean> {
  const event = waiting;
  if (!event) return false;
  set(null); // The browser allows each offer to be used once.
  try {
    await event.prompt();
    return (await event.userChoice)?.outcome === 'accepted';
  } catch {
    return false;
  }
}

const subscribe = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; };
export const useCanInstall = (): boolean => useSyncExternalStore(subscribe, () => !!waiting, () => false);
