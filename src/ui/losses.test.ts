import { describe, expect, it } from 'vitest';
import { applyMove, initialState, movesForPiece, type GameState, type Move, type PieceType, type Side } from '../engine';
import { parseTile } from '../engine/board';
import { lossesOf, walksIntoSurround } from './losses';

/** A position from the pieces listed, e.g. ['green', 'G', 'e9']; R is a revealed Ranger. */
function position(list: [Side, PieceType | 'R', string][], turn: Side): GameState {
  const s = structuredClone(initialState());
  s.board.fill(null);
  for (const p of s.pieces) Object.assign(p, { pos: null, zone: 'dead', diedAs: p.side, ranger: false, revealed: false });
  for (const [side, letter, at] of list) {
    const p = s.pieces.find((x) => x.side === side && x.zone === 'dead' && x.type === (letter === 'R' ? 'T' : letter))!;
    Object.assign(p, { pos: parseTile(at), zone: 'board', diedAs: undefined, ranger: letter === 'R', revealed: letter === 'R' });
    s.board[parseTile(at)] = p.id;
  }
  s.turn = turn;
  return s;
}
const find = (s: GameState, from: string, to: string): Move | undefined => movesForPiece(s, s.board[parseTile(from)]!).find((m) => m.to === parseTile(to));

// The author's video "pháo bắn qua 2 quân" (22/12/2026): Red blocks the Gun's line with a
// second piece, but e7 is in the middle of four Green pieces, so the blocker dies there.
const video = () =>
  position([
    ['green', 'L', 'f10'], ['green', 'G', 'e9'], ['green', 'T', 'c7'], ['green', 'T', 'g7'], ['green', 'T', 'e5'],
    ['red', 'L', 'e1'], ['red', 'R', 'd7'],
  ], 'red');

describe('walking into a surround', () => {
  it('the blocker dies on e7, and only then may the Gun fire over the one piece left', () => {
    const s = video();
    const m = find(s, 'd7', 'e7')!;
    const next = applyMove(s, m).state;
    expect(next.board[parseTile('e7')]).toBeNull();
    expect(next.history[0].san).toBe('Re7{e7}');
    expect(lossesOf(s, next, null)).toMatchObject([{ tile: parseTile('e7'), from: parseTile('d7'), captured: false, surround: true, look: { ranger: true } }]);
    expect(find(next, 'e9', 'e1')).toMatchObject({ kind: 'fire' });
  });

  it('the Gun cannot fire over two pieces', () => {
    const s = video();
    // Without the Troop on c7 nothing surrounds e7: the blocker lives and the shot is gone.
    s.pieces[s.board[parseTile('c7')]!].zone = 'dead';
    s.board[parseTile('c7')] = null;
    const next = applyMove(s, find(s, 'd7', 'e7')!).state;
    expect(next.board[parseTile('e7')]).not.toBeNull();
    expect(find(next, 'e9', 'e1')).toBeUndefined();
  });

  it('warns about that tile and not about the others', () => {
    const s = video();
    expect(walksIntoSurround(s, find(s, 'd7', 'e7')!)).toBe(true);
    expect(walksIntoSurround(s, find(s, 'd7', 'd8')!)).toBe(false);
    expect(walksIntoSurround(s, find(s, 'd7', 'c7')!)).toBe(false);
  });

  it('marks a capture where the piece went, and attack kills only with ×', () => {
    const s = position([
      ['green', 'L', 'f10'], ['green', 'T', 'c5'], ['green', 'T', 'e5'], ['green', 'T', 'd6'], ['green', 'T', 'd4'],
      ['red', 'L', 'e1'], ['red', 'H', 'c3'],
    ], 'red');
    const id = s.board[parseTile('c3')]!;
    // The Horse is put there directly: only the marks matter here.
    const m: Move = { kind: 'step', piece: id, from: parseTile('c3'), to: parseTile('d5'), path: [parseTile('d5')], kills: [], charge: 0, reveal: false, canMorph: false };
    const next = applyMove(s, m).state;
    expect(next.pieces[id].side).toBe('green');
    expect(next.history[0].san).toBe('Hd5[d5]');
    expect(lossesOf(s, next, null)).toMatchObject([{ tile: parseTile('d5'), from: parseTile('c3'), captured: true, surround: true }]);
  });

  it('a plain kill needs no extra mark', () => {
    const s = position([['green', 'L', 'f10'], ['green', 'T', 'c7'], ['red', 'L', 'e1'], ['red', 'R', 'd7']], 'red');
    const next = applyMove(s, find(s, 'd7', 'c7')!).state;
    expect(next.history[0].san).toBe('R×c7');
    expect(lossesOf(s, next, null)).toEqual([]);
  });
});
