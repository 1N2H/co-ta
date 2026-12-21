// Computer opponent: iterative-deepening alpha-beta (negamax) with a capture
// search at the leaves, move ordering and a time budget.

import { applyMove } from './apply';
import { chebyshev, isHomeSoil, other, rowOf } from './board';
import { analyze, legalMoves } from './rules';
import type { GameState, Move, PieceType, Side } from './types';

export const PIECE_VALUE: Record<PieceType, number> = {
  L: 0, // the Lord is handled by the game result
  A: 5,
  M: 8,
  C: 8,
  H: 5,
  E: 6,
  G: 6,
  K: 6,
  S: 3.5,
  B: 3.5,
  P: 3.5,
  T: 1,
};

const WIN = 100_000;

/** Static evaluation from `side`'s point of view. */
export function evaluate(s: GameState, side: Side): number {
  if (s.result) return s.result.winner === null ? 0 : s.result.winner === side ? WIN : -WIN;
  const a = analyze(s);
  let score = 0;
  const lords: Partial<Record<Side, number>> = {};
  for (const p of s.pieces) if (p.type === 'L' && p.zone === 'board' && p.pos !== null) lords[p.side] = p.pos;
  for (const p of s.pieces) {
    if (p.zone === 'dead') continue;
    const sign = p.side === side ? 1 : -1;
    let v = PIECE_VALUE[p.type] * (p.zone === 'dais' ? 0.85 : 1);
    if (p.zone === 'board' && p.pos !== null) {
      const r = rowOf(p.pos);
      if (p.type === 'T') {
        // Soldiers grow stronger as they advance; crossing the river matters most.
        const progress = p.side === 'red' ? r : 9 - r;
        v += progress * 0.08 + (isHomeSoil(p.side, r) ? 0 : 0.5) + (p.veteran ? 0.3 : 0) + (p.ranger && p.revealed ? 0.4 : 0);
      }
      if (a.stunned[p.id]) v *= 0.85;
      // Pressure on the enemy Lord.
      const enemyLord = lords[other(p.side)];
      if (enemyLord !== undefined && p.type !== 'L' && p.type !== 'B' && p.type !== 'P') {
        const d = chebyshev(p.pos, enemyLord);
        if (d <= 2) v += 0.35;
        else if (d <= 4) v += 0.1;
      }
    }
    score += sign * v;
  }
  score += 0.25 * (s.charges[side] - s.charges[other(side)]);
  return score;
}

function moveKills(m: Move): number {
  return m.kills.length + (m.express?.kills.length ?? 0);
}

/** Captures first (most valuable victim, cheapest attacker), then quiet moves; skip last. */
function ordered(s: GameState, moves: Move[]): Move[] {
  const score = (m: Move) => {
    if (m.kind === 'skip') return -1000;
    let sc = 0;
    for (const t of [...m.kills, ...(m.express?.kills ?? [])]) {
      const id = s.board[t];
      if (id === null) continue;
      const q = s.pieces[id];
      if (q.type === 'L' && q.side !== s.turn) return 10_000;
      sc += q.side === s.turn ? -PIECE_VALUE[q.type] : 10 * PIECE_VALUE[q.type] + 1;
    }
    if (m.piece >= 0) sc -= PIECE_VALUE[s.pieces[m.piece].type] / 10;
    if (m.kind === 'fire') sc += 2;
    if (m.charge) sc -= m.charge; // charges are a resource
    return sc;
  };
  return moves.map((m) => ({ m, k: score(m) })).sort((a, b) => b.k - a.k).map((x) => x.m);
}

/**
 * Below the root, keep only a few deployment tiles per dais piece (closest to the
 * enemy Lord, then the centre): deployments are most of the branching factor.
 */
function prune(s: GameState, moves: Move[]): Move[] {
  const deploys = moves.filter((m) => m.kind === 'deploy');
  if (deploys.length <= 12) return moves;
  const enemyLord = s.pieces.find((p) => p.type === 'L' && p.side !== s.turn && p.pos !== null)?.pos ?? 40;
  const keep = new Set<Move>();
  const byPiece = new Map<number, Move[]>();
  for (const m of deploys) byPiece.set(m.piece, [...(byPiece.get(m.piece) ?? []), m]);
  for (const list of byPiece.values()) {
    list
      .map((m) => ({ m, d: chebyshev(m.to, enemyLord) * 2 + Math.abs((m.to % 9) - 4) }))
      .sort((a, b) => a.d - b.d)
      .slice(0, 3)
      .forEach((x) => keep.add(x.m));
  }
  return moves.filter((m) => m.kind !== 'deploy' || keep.has(m));
}

const play = (s: GameState, m: Move) => applyMove(s, m, m.canMorph ? { morph: 'M', quiet: true } : { quiet: true }).state;

class Timeout extends Error {}

interface Ctx {
  deadline: number;
  nodes: number;
}

function quiesce(s: GameState, alpha: number, beta: number, depth: number, ctx: Ctx): number {
  if (++ctx.nodes % 256 === 0 && performance.now() > ctx.deadline) throw new Timeout();
  const stand = evaluate(s, s.turn);
  if (s.result || depth === 0) return stand;
  if (stand >= beta) return stand;
  if (stand > alpha) alpha = stand;
  const caps = ordered(s, legalMoves(s).filter((m) => moveKills(m) > 0 && !m.charge));
  for (const m of caps) {
    const v = -quiesce(play(s, m), -beta, -alpha, depth - 1, ctx);
    if (v >= beta) return v;
    if (v > alpha) alpha = v;
  }
  return alpha;
}

function negamax(s: GameState, depth: number, alpha: number, beta: number, ply: number, ctx: Ctx, qdepth: number): number {
  if (++ctx.nodes % 256 === 0 && performance.now() > ctx.deadline) throw new Timeout();
  if (s.result) return s.result.winner === null ? 0 : -(WIN - ply); // the side to move has lost
  if (depth === 0) return qdepth > 0 ? quiesce(s, alpha, beta, qdepth, ctx) : evaluate(s, s.turn);
  let best = -Infinity;
  for (const m of ordered(s, prune(s, legalMoves(s)))) {
    const v = -negamax(play(s, m), depth - 1, -beta, -alpha, ply + 1, ctx, qdepth);
    if (v > best) best = v;
    if (v > alpha) alpha = v;
    if (alpha >= beta) break;
  }
  return best;
}

export type BotLevel = 'easy' | 'normal' | 'hard' | 'expert';

export const LEVELS: Record<BotLevel, { maxDepth: number; timeMs: number; noise: number; qdepth: number }> = {
  easy: { maxDepth: 1, timeMs: 200, noise: 2.5, qdepth: 0 },
  normal: { maxDepth: 2, timeMs: 500, noise: 0.4, qdepth: 2 },
  hard: { maxDepth: 3, timeMs: 1500, noise: 0.1, qdepth: 4 },
  expert: { maxDepth: 5, timeMs: 3500, noise: 0, qdepth: 6 },
};

export interface SearchResult {
  move: Move;
  score: number;
  depth: number;
  nodes: number;
}

/** Best move for the side to move within the level's time budget. */
export function search(s: GameState, level: BotLevel, rand: () => number = Math.random, timeMs?: number): SearchResult {
  const cfg = LEVELS[level];
  const ctx: Ctx = { deadline: performance.now() + (timeMs ?? cfg.timeMs), nodes: 0 };
  const moves = ordered(s, legalMoves(s));
  const real = moves.filter((m) => m.kind !== 'skip');
  if (real.length === 0) return { move: moves[0], score: 0, depth: 0, nodes: 0 };

  // Root scores from the deepest completed iteration (plus noise for weaker levels).
  let best: { move: Move; score: number } = { move: real[0], score: -Infinity };
  let doneDepth = 0;
  let rootOrder = real;
  for (let depth = 1; depth <= cfg.maxDepth; depth++) {
    try {
      const scored: { move: Move; score: number }[] = [];
      let alpha = -Infinity;
      for (const m of rootOrder) {
        const v = -negamax(play(s, m), depth - 1, -Infinity, -alpha + cfg.noise * 2, 1, ctx, cfg.qdepth);
        const noisy = v + rand() * cfg.noise;
        scored.push({ move: m, score: noisy });
        if (noisy > alpha) alpha = noisy;
      }
      scored.sort((a, b) => b.score - a.score);
      best = scored[0];
      doneDepth = depth;
      rootOrder = scored.map((x) => x.move); // search the best moves first next time
      if (Math.abs(best.score) > WIN / 2) break; // forced win or loss found
    } catch (e) {
      if (!(e instanceof Timeout)) throw e;
      break;
    }
  }
  return { move: best.move, score: best.score, depth: doneDepth, nodes: ctx.nodes };
}

/** Score every legal move at a fixed depth (used to verify that puzzles have one clear solution). */
export function scoreMoves(s: GameState, depth: number, qdepth = 4): { move: Move; score: number }[] {
  const ctx: Ctx = { deadline: Infinity, nodes: 0 };
  return legalMoves(s)
    .filter((m) => m.kind !== 'skip')
    .map((m) => ({ move: m, score: -negamax(play(s, m), depth - 1, -Infinity, Infinity, 1, ctx, qdepth) }))
    .sort((a, b) => b.score - a.score);
}
