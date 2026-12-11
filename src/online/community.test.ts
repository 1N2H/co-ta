import { describe, expect, it } from 'vitest';
import { LIMITS, chatIdOf, checkText, dayKey, emptyUsage, spend, spendChat } from './community';
import { ratingUpdate } from './server';

describe('community allowances (Regular tier)', () => {
  const R = LIMITS.regular;
  const spendN = (kind: 'friend' | 'fan' | 'comment', n: number) => {
    let u = emptyUsage();
    for (let i = 0; i < n; i++) u = spend(u, kind, 'regular');
    return u;
  };

  it('allows the Regular number of friend and fan actions per day', () => {
    expect(() => spend(spendN('friend', R.friend), 'friend', 'regular')).toThrow('limit-friend');
    expect(() => spend(spendN('fan', R.fan), 'fan', 'regular')).toThrow('limit-fan');
    expect(LIMITS.gold.friend).toBe(Infinity);
    expect(R.friend).toBeGreaterThanOrEqual(10);
  });

  it('counts distinct chat partners per day', () => {
    let u = emptyUsage();
    for (let i = 0; i < R.chatWith; i++) u = spendChat(u, `p${i}`, 'regular');
    expect(spendChat(u, 'p0', 'regular')).toBe(u); // same person again is free
    expect(() => spendChat(u, 'new', 'regular')).toThrow('limit-chat');
  });

  it('limits comments per day', () => {
    expect(() => spend(spendN('comment', R.comment), 'comment', 'regular')).toThrow('limit-comment');
  });

  it('uses Vietnam days and stable chat ids', () => {
    expect(dayKey(Date.UTC(2026, 11, 11, 18, 0))).toBe('2026-12-12'); // 01:00 in Vietnam
    expect(chatIdOf('b', 'a')).toBe(chatIdOf('a', 'b'));
  });

  it('checks message text', () => {
    expect(checkText('Chơi ván nữa không?', 500)).toBeNull();
    expect(checkText('   ', 500)).toBe('empty');
    expect(checkText('x'.repeat(501), 500)).toBe('too-long');
    expect(checkText('một câu rất dài '.repeat(10) + ' vcl', 500)).toBe('inappropriate');
  });

  it('doubles the rating change of challenge games', () => {
    const p = { rating: 1500, rd: 100, vol: 0.06 };
    const res = { winner: 'red' as const, reason: 'lord-killed' as const };
    const normal = ratingUpdate(p, p, res);
    const double = ratingUpdate(p, p, res, 2);
    expect(Math.round(double.red.rating - 1500)).toBe(Math.round(2 * (normal.red.rating - 1500)));
  });
});
