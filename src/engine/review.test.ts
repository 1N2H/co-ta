import { describe, expect, it } from 'vitest';
import { accuracy, applyMove, initialState, legalMoves, reviewPly, search, verdict, winChance, type GameState, type PlyReview } from '.';

/** Red to move; the pieces given stand on the board, everything else is dead. */
function position(on: Record<string, number>): GameState {
  const s = initialState({ rangers: { red: [2, 6], green: [2, 6] } });
  const board: (number | null)[] = Array(90).fill(null);
  const used = new Set<number>();
  const pieces = s.pieces.map((p) => ({ ...p, zone: 'dead' as const, pos: null as number | null }));
  for (const [key, tile] of Object.entries(on)) {
    const p = pieces.find((q) => q.side === (key[0] === 'r' ? 'red' : 'green') && q.type === key[1] && !used.has(q.id))!;
    used.add(p.id);
    Object.assign(p, { zone: 'board', pos: tile });
    board[tile] = p.id;
  }
  return { ...s, pieces, board };
}
const at = (file: string, rank: number) => 'abcdefghi'.indexOf(file) + 9 * (rank - 1);

describe('review of a game', () => {
  // The red Chariot on a5 can take the green one on a9.
  const s = position({ rL: at('e', 1), gL: at('e', 10), rC: at('a', 5), gC: at('a', 9), rT: at('i', 4), gT: at('i', 7) });

  it('calls a missed Chariot a mistake and names the better move', () => {
    const quiet = legalMoves(s).find((m) => s.pieces[m.piece]?.type === 'T' && !m.charge)!;
    const r = reviewPly(s, applyMove(s, quiet).state.history[0], 200)!;
    expect(verdict(r)).not.toBeNull();
    expect(r.best).toMatchObject({ from: at('a', 5), to: at('a', 9) });
    expect(r.could).toBeGreaterThan(r.did);
  });

  it('has nothing to say about the best move', () => {
    const { move } = search(s, 'hard', () => 0, 400);
    const r = reviewPly(s, applyMove(s, move).state.history[0], 200)!;
    expect(verdict(r)).toBeNull();
  });

  it('leaves the position alone', () => {
    const copy = structuredClone(s);
    reviewPly(s, applyMove(s, legalMoves(s)[0]).state.history[0], 50);
    expect(s).toEqual(copy);
  });

  it('scores a side from 0 to 100', () => {
    const ply = (could: number, did: number): PlyReview => ({ side: 'red', could, did });
    expect(accuracy([ply(0.6, 0.6)], 'red')).toBeCloseTo(100, 0);
    expect(accuracy([ply(0.9, 0.1)], 'red')).toBeLessThan(10);
    expect(accuracy([ply(0.6, 0.6), null, undefined], 'green')).toBeNull();
    expect(winChance(0)).toBe(0.5);
    expect([ply(0.5, 0.45), ply(0.5, 0.38), ply(0.5, 0.2)].map(verdict)).toEqual([null, 'mistake', 'blunder']);
  });
});
