import { describe, expect, it } from 'vitest';
import { cleanCrash, sameFault } from './crash';

const stack = 'TypeError: x is undefined\n    at move (https://co-ta-65320.web.app/assets/index-Ab12.js:1:2345)\n    at https://co-ta-65320.web.app/?game=SECRETgame:3:1';
const crash = { message: 'TypeError: piece 12 is undefined', stack, kind: 'page', build: 'index-Ab12.js', agent: 'Mozilla/5.0' };

describe('error reports', () => {
  it('carry the fault, not the person', () => {
    const c = cleanCrash({ ...crash, message: 'TypeError: no profile for an.nguyen@example.com', uid: 'abc', email: 'x@y.vn' })!;
    expect(Object.keys(c).sort()).toEqual(['agent', 'build', 'kind', 'message', 'stack']);
    expect(c.message).toBe('TypeError: no profile for [email]');
    expect(c.stack).toContain('index-Ab12.js:1:2345');
    expect(c.stack).not.toContain('SECRETgame');
  });

  it('leave out what is not ours to fix, and nonsense', () => {
    for (const message of ['Script error.', 'ResizeObserver loop limit exceeded', 'TypeError: Failed to fetch', 'Firebase: Error (auth/popup-closed-by-user).', '', 5]) expect(cleanCrash({ ...crash, message }), String(message)).toBeNull();
    expect(cleanCrash({ ...crash, stack: 'at chrome-extension://abc/x.js:1:1' })).toBeNull();
    for (const x of [null, undefined, 'x', 7, [], {}]) expect(cleanCrash(x)).toBeNull();
  });

  it('are short, and the same fault is recognised', () => {
    const c = cleanCrash({ ...crash, message: 'x'.repeat(9999), stack: 'y'.repeat(99999) })!;
    expect([c.message.length, c.stack.length]).toEqual([300, 2000]);
    const a = sameFault(cleanCrash(crash)!);
    expect(sameFault(cleanCrash({ ...crash, message: 'TypeError: piece 7 is undefined', agent: 'other' })!)).toBe(a);
    expect(sameFault(cleanCrash({ ...crash, build: 'index-Zz.js' })!)).not.toBe(a);
  });
});
