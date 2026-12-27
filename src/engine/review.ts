// After the game: how good was each ply? The computer looks for its own best move in the same
// position and compares, both judged at the same depth. (Like a game review in chess apps.)

import { fairView, judge } from './search';
import type { GameState, HistoryEntry, Move, Side } from './types';
import type { Weights } from './search';
import { replayEntry } from './replay';

export interface PlyReview {
  side: Side;
  /** The computer's choice, when it is not the move that was played. */
  best?: Move;
  /** The mover's chance of winning (0–1) with the best move, and with the move played. */
  could: number;
  did: number;
}

/** Scores are counted in Troops. Fitted to the results of computer games: a Chariot more (8) wins about 7 in 10. */
const SLOPE = 0.1;
export const winChance = (score: number): number => 1 / (1 + Math.exp(-SLOPE * score));

/** The ply `h`, played in position `s`. Null for a sacrifice: both sides choose there, so it is nobody's single move. */
export function reviewPly(s: GameState, h: HistoryEntry, timeMs: number, weights?: Weights): PlyReview | null {
  if (h.move.kind === 'sacrifice' || s.pending || s.result) return null;
  const view = fairView(s);
  let j;
  try {
    j = judge(view, h.move, replayEntry(view, h), timeMs, weights);
  } catch {
    return null; // a move from before a change of the rules
  }
  if (!j) return null;
  const did = winChance(j.played);
  return { side: s.turn, best: j.better, could: j.better ? winChance(j.best) : did, did };
}

export type Verdict = 'mistake' | 'blunder' | null;

/** Chances thrown away: the same steps as in chess apps (10 and 20 points out of 100). */
export function verdict(r: PlyReview | null | undefined): Verdict {
  const lost = r ? r.could - r.did : 0;
  return lost >= 0.2 ? 'blunder' : lost >= 0.1 ? 'mistake' : null;
}

/** 0–100: how close a side's moves came to the computer's, or null when it has none that were judged. */
export function accuracy(reviews: (PlyReview | null | undefined)[], side: Side): number | null {
  const mine = reviews.filter((r): r is PlyReview => r?.side === side);
  if (mine.length === 0) return null;
  // The curve Lichess uses: small losses cost little, big ones a lot.
  const one = (r: PlyReview) => Math.min(100, Math.max(0, 103.1668 * Math.exp(-4.354 * (r.could - r.did)) - 3.1669));
  return mine.reduce((n, r) => n + one(r), 0) / mine.length;
}
