import { describe, it, expect } from 'vitest';
import { accountPhone } from '../../api/shops.js';
import { phoneProblem, pinProblem, serverMessage } from './signupCheck';

describe('sign-up checks', () => {
  it('takes exactly the phone numbers the server takes', () => {
    for (const n of ['0772123456', '0772 123 456', '+256772123456', '256772123456', '772123456', '12345', '', '07721234567', '0412123456', '1772123456', '00772123456', '0112123456']) {
      expect([n, phoneProblem(n, false) === '']).toEqual([n, !!accountPhone(n)]);
    }
  });
  it('refuses PINs anyone would try first', () => {
    for (const pin of ['1234', '0000', '4321', '12', '']) expect(pinProblem(pin, false)).not.toBe('');
    expect(pinProblem('4826', false)).toBe('');
  });
  it('answers in the language on the screen', () => {
    expect(serverMessage('Wrong phone number or password', true)).toMatch(/kikyamu/);
    expect(serverMessage('Something new', true)).not.toMatch(/Something/);
    expect(serverMessage('Something new', false)).toBe('Something new');
  });
});
