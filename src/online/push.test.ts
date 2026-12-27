import { describe, expect, it } from 'vitest';
import { initialState, resign } from '../engine';
import { encodeState, type PublicGame } from './protocol';
import { HURRY_MS, noticesAfter, pushData, reminder, type NoticeKind } from './push';

const NOW = 1_000_000_000;
const start = initialState({ rangers: { red: [2, 6], green: [2, 6] } });
const game = (over: Partial<PublicGame> = {}, turn: 'red' | 'green' = 'red'): PublicGame => ({
  status: 'active',
  players: { red: { uid: 'r', name: 'An', rating: 1500 }, green: { uid: 'g', name: 'Bi', rating: 1500 } },
  uids: ['r', 'g'],
  ready: ['red', 'green'],
  rated: false,
  clock: { config: { kind: 'corr', days: 1 }, remaining: { red: 0, green: 0 }, turnStartedAt: NOW } as PublicGame['clock'],
  state: encodeState({ ...start, turn }),
  version: 1,
  result: null,
  deadline: NOW + 86_400_000,
  createdAt: NOW,
  updatedAt: NOW,
  ...over,
});

describe('notifications', () => {
  it('tells the other player when the turn passes, once', () => {
    expect(noticesAfter('x', game(), game({}, 'green'), 'r')).toEqual([{ uid: 'g', kind: 'turn', who: 'An', gameId: 'x' }]);
    expect(noticesAfter('x', game(), game(), 'r')).toEqual([]);
  });

  it('tells Red when the game starts, unless Red has just started it', () => {
    const setup = game({ status: 'setup' });
    expect(noticesAfter('x', setup, game(), 'g').map((n) => n.uid)).toEqual(['r']);
    expect(noticesAfter('x', setup, game(), 'r')).toEqual([]);
  });

  it('keeps quiet in fast games: the players are at the board', () => {
    const clock = { ...game().clock, config: { kind: 'match', minutes: 10 } } as unknown as PublicGame['clock'];
    expect(noticesAfter('x', game({ clock }), game({ clock }, 'green'), 'r')).toEqual([]);
    expect(reminder('x', game({ clock, deadline: NOW + 1000 }), NOW)).toBeNull();
  });

  it('tells the result to whoever did not cause it, or to both when time ran out', () => {
    const result = resign(start, 'red').result!;
    const over = game({ status: 'finished', result });
    expect(noticesAfter('x', game(), over, 'r').map((n) => [n.uid, n.kind])).toEqual([['g', 'won']]);
    expect(noticesAfter('x', game(), over, null).map((n) => [n.uid, n.kind])).toEqual([['r', 'lost'], ['g', 'won']]);
    expect(noticesAfter('x', over, over, null)).toEqual([]);
  });

  it('reminds once in the last hours', () => {
    const late = game({ deadline: NOW + HURRY_MS - 1 });
    expect(reminder('x', late, NOW)).toMatchObject({ uid: 'r', kind: 'hurry', who: 'Bi' });
    expect(reminder('x', { ...late, reminded: late.deadline! }, NOW)).toBeNull();
    expect(reminder('x', game(), NOW)).toBeNull();
    expect(reminder('x', game({ deadline: NOW - 1 }), NOW)).toBeNull();
  });

  it('writes strings only, in both languages', () => {
    for (const kind of ['on', 'found', 'joined', 'turn', 'hurry', 'won', 'lost', 'drawn', 'challenge', 'accepted', 'rematch'] as NoticeKind[])
      for (const lang of ['vi', 'en'] as const) {
        const d = pushData({ uid: 'r', kind, who: 'An' }, lang);
        expect(Object.values(d).every((v) => typeof v === 'string')).toBe(true);
        expect(d.title && d.body).toBeTruthy();
      }
  });
});
