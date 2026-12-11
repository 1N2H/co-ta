import { applyMove } from './apply';
import { other } from './board';
import { legalMoves } from './rules';
import { cheapestResurrection, chooseResurrected } from './sacrifice';
import type { GameState, Move, PieceType, Side } from './types';

const VALUE: Record<PieceType, number> = {
  L: 1000,
  A: 6,
  M: 9,
  S: 4,
  B: 4,
  P: 4,
  E: 7,
  K: 7,
  H: 5,
  G: 6,
  C: 8,
  T: 1.2,
};

function material(s: GameState, side: Side): number {
  let v = 0;
  for (const p of s.pieces) {
    if (p.zone === 'dead') continue;
    const val = VALUE[p.type] * (p.zone === 'dais' ? 0.8 : 1);
    v += p.side === side ? val : -val;
  }
  return v;
}

function evaluate(s: GameState, side: Side): number {
  if (s.result) {
    if (s.result.winner === side) return 1e6;
    if (s.result.winner === other(side)) return -1e6;
    return 0;
  }
  return material(s, side);
}

export type BotLevel = 'easy' | 'normal';

/**
 * Simple bot: plays the move that maximises material after the opponent's
 * best immediate reply. 'easy' adds noise so it makes mistakes.
 */
export function chooseBotMove(s: GameState, level: BotLevel = 'normal', rand: () => number = Math.random): Move {
  const me = s.turn;
  const moves = legalMoves(s);
  const candidates = moves.filter((m) => m.kind !== 'skip');
  if (candidates.length === 0) return moves[0];

  let best: Move = candidates[0];
  let bestScore = -Infinity;
  const noise = level === 'easy' ? 3 : 0.3;

  for (const m of candidates) {
    const after = applyMove(s, m, m.canMorph ? { morph: 'C' } : {}).state;
    let score = evaluate(after, me);
    if (!after.result) {
      // Opponent's best capturing reply.
      let worst = score;
      for (const r of legalMoves(after)) {
        const capturing = r.kills.length > 0 || (r.express?.kills.length ?? 0) > 0;
        if (!capturing) continue;
        const v = evaluate(applyMove(after, r).state, me);
        if (v < worst) worst = v;
      }
      score = worst;
    }
    // Small preferences: develop and advance.
    if (m.kind === 'deploy') score += 0.2;
    if (m.charge) score -= 0.4 * m.charge;
    score += rand() * noise;
    if (score > bestScore) {
      bestScore = score;
      best = m;
    }
  }
  return best;
}

/** When the human sacrifices, the bot (as opponent) chooses which pieces return: the cheapest set. */
export function botAnswerSacrifice(s: GameState): GameState {
  return chooseResurrected(s, cheapestResurrection(s, (t) => VALUE[t]));
}
