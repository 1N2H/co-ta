import { describe, expect, it } from 'vitest';
import { applyMove, legalMoves, movesForPiece, parseTile } from '../../engine';
import { PUZZLES, dayNumber, puzzleOfDay, puzzleState, recordSolve, shareText } from './daily';

describe('puzzle pool', () => {
  it.each(PUZZLES.map((p) => [p.id, p] as const))('#%i has a legal solution that does what it says', (_, p) => {
    const s = puzzleState(p);
    const from = s.board[parseTile(p.solution.from)];
    expect(from).not.toBeNull();
    const m = movesForPiece(s, from!).find(
      (x) => x.to === parseTile(p.solution.to) && (p.solution.express ? x.express?.to === parseTile(p.solution.express) : !x.express),
    );
    expect(m).toBeTruthy();
    expect(m!.charge).toBe(0);
    const after = applyMove(s, m!).state;
    if (p.kind === 'mate') {
      expect(after.result?.winner).toBe(p.turn);
      // The solution is the only move that kills the Lord.
      const killers = legalMoves(s).filter((x) => !x.charge && applyMove(s, x).state.result?.winner === p.turn);
      expect(new Set(killers.map((x) => `${x.from}-${x.to}-${x.express?.to ?? ''}`)).size).toBe(1);
      // And the defender could not have won first (the position makes sense).
      const def = { ...s, turn: p.turn === 'red' ? ('green' as const) : ('red' as const) };
      expect(legalMoves(def).some((x) => applyMove(def, x).state.result?.winner === def.turn)).toBe(false);
    }
    else expect(m!.kills.length + (m!.express?.kills.length ?? 0)).toBeGreaterThan(0);
  });

  it('has enough puzzles and picks one per day', () => {
    expect(PUZZLES.length).toBeGreaterThanOrEqual(40);
    expect(dayNumber(Date.UTC(2026, 11, 1, 0, 0))).toBe(1);
    expect(dayNumber(Date.UTC(2026, 10, 30, 18, 0))).toBe(2 - 1); // 01:00 on 1 Dec in Vietnam
    expect(puzzleOfDay(1).id).toBe(PUZZLES[0].id);
    expect(puzzleOfDay(PUZZLES.length + 1).id).toBe(PUZZLES[0].id);
  });

  it('keeps a streak only on consecutive days', () => {
    let s = { streak: 0, best: 0, lastSolved: 0, days: {} };
    s = recordSolve(s, 10, 1, false);
    s = recordSolve(s, 11, 2, false);
    expect(s.streak).toBe(2);
    s = recordSolve(s, 13, 1, true);
    expect(s.streak).toBe(1);
    expect(s.best).toBe(2);
    expect(shareText('vi', 13, 3, false, 1, 'https://x')).toContain('🟥🟥🟩');
  });
});
