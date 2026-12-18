// The owner who has just signed up is let into the till without retyping the
// PIN. Read once: a later visit asks for it as usual.
export const FRESH_KEY = 'boss_pos_fresh_signin';

export interface FreshPerson { id: string; name: string; role: 'manager' | 'cashier'; token: string }

let taken: FreshPerson | null | undefined;

export function takeFreshSignIn(): FreshPerson | null {
  if (taken !== undefined) return taken;
  try {
    taken = JSON.parse(sessionStorage.getItem(FRESH_KEY) || 'null') as FreshPerson | null;
    sessionStorage.removeItem(FRESH_KEY);
  } catch {
    taken = null;
  }
  // React starts effects twice in development, so both starts get the same
  // answer; after that it is gone.
  setTimeout(() => { taken = null; }, 3000);
  return taken;
}
