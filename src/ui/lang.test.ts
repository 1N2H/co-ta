import { afterEach, describe, expect, it, vi } from 'vitest';
import { storeLang, storedLang } from './lang';

function device(items: Record<string, string>) {
  const m = new Map(Object.entries(items));
  vi.stubGlobal('localStorage', { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) });
  return m;
}
afterEach(() => vi.unstubAllGlobals());

describe('interface language', () => {
  it('is English on a new device, and stays so after the tutorial', () => {
    const m = device({});
    expect(storedLang()).toBe('en');
    m.set('cota.tutorialSeen', '1');
    expect(storedLang()).toBe('en');
  });
  it('stays Vietnamese for players from before English became the default', () => {
    device({ 'cota.tutorialSeen': '1' });
    expect(storedLang()).toBe('vi');
  });
  it('keeps a stored choice, and survives blocked storage', () => {
    device({ 'cota.lang': '"vi"' });
    expect(storedLang()).toBe('vi');
    storeLang('en');
    expect(storedLang()).toBe('en');
    vi.stubGlobal('localStorage', undefined);
    expect(storedLang()).toBe('en');
  });
});
