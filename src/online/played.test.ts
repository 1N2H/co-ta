import { describe, expect, it } from 'vitest';
import { MAX_IDS, MIN_PLIES, newIds, unreported } from './played';

const id = (n: number) => `mjg0a1b2-${(100000 + n).toString(36)}`;
const game = (n: number, plies: number, result: unknown = { winner: 'red' }) => ({ id: id(n), result, history: Array.from({ length: plies }) });

describe('counting games played on a device', () => {
  it('counts finished games once, and not those that were only tried out', () => {
    const games = [game(1, 40), game(2, 40, null), game(3, MIN_PLIES - 1), game(4, MIN_PLIES), game(5, 80)];
    expect(unreported(games, []).map((g) => g.id)).toEqual([id(1), id(4), id(5)]);
    expect(unreported(games, [id(1), id(5)]).map((g) => g.id)).toEqual([id(4)]);
  });

  it('accepts only what the app sends', () => {
    expect(newIds([id(1), id(1), id(2)])).toEqual([id(1), id(2)]);
    for (const bad of [null, 'x', [], [5], ['a/b'], ['../games/x-y'], [id(1), {}], Array.from({ length: MAX_IDS + 1 }, (_, i) => id(i))]) expect(newIds(bad)).toBeNull();
    // Games played on from a position of another game are not games of their own.
    expect(newIds([`from-${Date.now().toString(36)}`])).toBeNull();
    // The ids made for local games fit the pattern.
    for (let i = 0; i < 200; i++) expect(newIds([`${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`])).not.toBeNull();
  });
});
