// Sign-up and first setup come before any shop settings exist, so the language
// chosen on the first screen is kept on the phone.
const KEY = 'boss_pos_lang';
export const savedLuganda = () => { try { return localStorage.getItem(KEY) === 'luganda'; } catch { return false; } };
export const saveLuganda = (on: boolean) => { try { localStorage.setItem(KEY, on ? 'luganda' : 'english'); } catch {} };
