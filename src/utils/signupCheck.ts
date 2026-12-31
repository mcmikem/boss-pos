// Sign-up mistakes, said in the language on the screen before anything is sent.

/** The same numbers the server takes: 07…, 2567… or +2567…, spaces allowed. */
export function phoneProblem(phone: string, luganda: boolean): string {
  const digits = phone.replace(/\D/g, '').replace(/^256/, '0');
  if (/^0?[2-9]\d{8}$/.test(digits)) return '';
  return luganda ? 'Wandiika ennamba y’essimu entuufu, nga 0772 123456.' : 'Type a full phone number, like 0772 123456.';
}

/** A PIN anyone would try first does not keep a shop shut. */
export function pinProblem(pin: string, luganda: boolean): string {
  if (!/^\d{4}$/.test(pin)) return luganda ? 'PIN erina okuba namba 4.' : 'The PIN must be 4 numbers.';
  if (/^(\d)\1{3}$/.test(pin) || pin === '1234' || pin === '4321') {
    return luganda ? 'PIN eyo nnyangu nnyo okuteebereza. Londa endala.' : 'That PIN is too easy to guess. Choose another.';
  }
  return '';
}

const LUGANDA: Array<[RegExp, string]> = [
  [/too many sign-ups/i, 'Abeewandiisizza okuva wano leero bangi nnyo. Gezaako enkya.'],
  [/too many attempts/i, 'Ogezezzaako emirundi mingi. Linda eddakiika 15 ogezeeko nate.'],
  [/already has an account/i, 'Ennamba eyo erina akawunti. Koona “Nnina akawunti”.'],
  [/wrong phone number or password/i, 'Ennamba y’essimu oba ekigambo eky’ekyama kikyamu.'],
  [/ugandan phone number/i, 'Wandiika ennamba y’essimu entuufu, nga 0772 123456.'],
  [/wrong pin/i, 'PIN nkyamu. Gezaako nate.'],
  [/no internet/i, 'Tewali yintaneeti. Yungako ogezeeko nate.'],
];

/** What the server said, in Luganda where the screen is in Luganda. */
export function serverMessage(message: string, luganda: boolean): string {
  if (!luganda) return message.replace('Log in instead.', 'Tap “I already have an account”.');
  return LUGANDA.find(([said]) => said.test(message))?.[1] ?? 'Tekisobose. Gezaako nate.';
}
