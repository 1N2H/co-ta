import { beforeEach, describe, expect, it } from 'vitest';
import { applyMove, initialState, legalMoves, type GameState } from '../engine';
import { deleteGame, listGames, loadCurrent, rebuild, saveCurrent, saveGame } from './archive';
import { sheetFileName, sheetRows, sheetText, type SheetMeta } from './scoresheet';

function play(plies: number): GameState {
  let s = initialState({ rangers: { red: [0, 8], green: [2, 4, 6] } });
  let seed = 3;
  const rand = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
  for (let i = 0; i < plies && !s.result; i++) {
    const ms = legalMoves(s).filter((m) => m.kind !== 'skip');
    const m = ms[Math.floor(rand() * ms.length)];
    s = applyMove(s, m, m.canMorph ? { morph: 'K' } : {}).state;
  }
  return s;
}

const meta: SheetMeta = { red: 'Bạn', green: 'Máy (Khó)', event: 'Chơi với máy · Khó', date: Date.UTC(2026, 11, 20, 13, 5) };

beforeEach(() => {
  const store = new Map<string, string>();
  (globalThis as unknown as { localStorage: Storage }).localStorage = {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, v),
    removeItem: (k: string) => void store.delete(k),
    clear: () => store.clear(),
    key: () => null,
    length: 0,
  };
});

describe('score sheet', () => {
  it('puts Red and Green of each turn on one row', () => {
    const s = play(5);
    const rows = sheetRows(s.history);
    expect(rows.map((r) => r.n)).toEqual([1, 2, 3]);
    expect(rows[0].red).toBe(s.history[0].san);
    expect(rows[0].green).toBe(s.history[1].san);
    expect(rows[2].green).toBeUndefined();
  });

  it('writes a plain-text sheet with players, event, result and moves', () => {
    const s = play(4);
    const text = sheetText(meta, s.history, null, 'vi');
    expect(text).toContain('CỜ TA — BIÊN BẢN VÁN ĐẤU');
    expect(text).toContain('Đỏ (Trịnh): Bạn');
    expect(text).toContain('Xanh (Nguyễn): Máy (Khó)');
    expect(text).toContain('Kết quả: Chưa kết thúc');
    expect(text).toContain(`  1. ${s.history[0].san}`);
    expect(sheetFileName(meta)).toMatch(/^co-ta-2026-12-20-\d{4}\.txt$/);
  });
});

describe('saved games on this device', () => {
  it('saves a game as it goes, rebuilds it exactly, and deletes it', () => {
    const s = play(40);
    saveGame('g1', play(10), meta, 'red');
    saveGame('g1', s, meta, 'red'); // same game, later: replaces the first save
    expect(listGames()).toHaveLength(1);
    const back = rebuild(listGames()[0]);
    expect(back.board).toEqual(s.board);
    expect(back.history.map((h) => h.san)).toEqual(s.history.map((h) => h.san));
    deleteGame('g1');
    expect(listGames()).toHaveLength(0);
  });

  it('moves games saved by the older version to the new storage', () => {
    const s = play(8);
    saveGame('new', s, meta, 'red');
    const [rec] = listGames();
    localStorage.removeItem('cota.games');
    localStorage.setItem('cota.savedGames', JSON.stringify([{ ...rec, id: 'a', updatedAt: 5 }, { ...rec, id: 'b', updatedAt: 9 }]));
    expect(listGames().map((g) => g.id)).toEqual(['b', 'a']);
    expect(localStorage.getItem('cota.savedGames')).toBeNull();
    expect(rebuild(listGames()[0]).board).toEqual(s.board);
  });

  it('drops the oldest games when the storage is full', () => {
    const real = localStorage.setItem;
    let used = 0;
    localStorage.setItem = (k: string, v: string) => {
      if (k.startsWith('cota.game.') && ++used > 3) {
        used = 2; // room for one more once a game has been dropped
        throw new Error('QuotaExceededError');
      }
      real(k, v);
    };
    for (const id of ['g1', 'g2', 'g3', 'g4']) saveGame(id, play(4), meta, 'red');
    expect(listGames().map((g) => g.id)).toEqual(['g4', 'g3', 'g2']);
  });

  it('keeps the unfinished game to go on with, until it is over', () => {
    const base = { id: 'g', startedAt: 1, config: { mode: 'bot', humanSide: 'red', level: 'hard' } as const };
    saveCurrent({ ...base, state: initialState() });
    expect(loadCurrent()).toBeNull(); // nothing played yet
    const s = play(6);
    saveCurrent({ ...base, state: s });
    expect(loadCurrent()).toEqual({ ...base, state: s });
    saveCurrent({ ...base, state: { ...s, result: { winner: 'red', reason: 'resign' } } });
    expect(loadCurrent()).toBeNull();
  });

  it('does not keep a game before the first move', () => {
    saveGame('g2', initialState(), meta, 'red');
    expect(listGames()).toHaveLength(0);
  });
});
