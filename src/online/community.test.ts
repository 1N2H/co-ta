import { describe, expect, it } from 'vitest';
import { LIMITS, chatIdOf, checkText, dayKey, emptyUsage, spend, spendChat } from './community';
import { ratingUpdate } from './server';

describe('community allowances (Regular tier)', () => {
  it('allows 1 friend action and 2 fan actions per day', () => {
    let u = spend(emptyUsage(), 'friend', 'regular');
    expect(() => spend(u, 'friend', 'regular')).toThrow('limit-friend');
    u = spend(spend(u, 'fan', 'regular'), 'fan', 'regular');
    expect(() => spend(u, 'fan', 'regular')).toThrow('limit-fan');
    expect(LIMITS.gold.friend).toBe(Infinity);
  });

  it('counts distinct chat partners, up to 5 a day', () => {
    let u = emptyUsage();
    for (const x of ['a', 'b', 'c', 'd', 'e']) u = spendChat(u, x, 'regular');
    expect(spendChat(u, 'a', 'regular')).toBe(u); // same person again is free
    expect(() => spendChat(u, 'f', 'regular')).toThrow('limit-chat');
  });

  it('allows 4 comments a day', () => {
    let u = emptyUsage();
    for (let i = 0; i < 4; i++) u = spend(u, 'comment', 'regular');
    expect(() => spend(u, 'comment', 'regular')).toThrow('limit-comment');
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
