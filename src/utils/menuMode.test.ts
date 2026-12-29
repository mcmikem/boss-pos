import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { menuModeFor } from './menuMode';

describe('menu layout', () => {
  it('follows the owner on every device', () => {
    expect(menuModeFor('simple', 500, 'full')).toBe('simple');
    expect(menuModeFor('full', 0, 'simple')).toBe('full');
  });
  it('gives a busy shop the full menu and a new one the device choice', () => {
    expect(menuModeFor(undefined, 20, 'simple')).toBe('full');
    expect(menuModeFor(undefined, 3, 'simple')).toBe('simple');
  });

  it('is sent to the server with the other shop settings', () => {
    const app = readFileSync('src/App.tsx', 'utf8');
    const synced = app.slice(app.indexOf('const SETTINGS_SYNC_KEYS'), app.indexOf('function serializeSettings'));
    expect(synced).toContain("'menuMode'");
  });
});
