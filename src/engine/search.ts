// Computer opponent: iterative-deepening principal-variation search (negamax) with a
// transposition table, null-move pruning, late-move reductions, a capture search at the
// leaves and a time budget.

import { applyMove } from './apply';
import { chebyshev, isHomeSoil, other, rowOf } from './board';
import { analyze, deployMove, deployTiles, movesForPiece, skipAllowed, skipMove, legalMoves, type Analysis } from './rules';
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

/** What the evaluation believes; the server may learn better numbers (see src/online/learn.ts). */
export interface Weights {
  pieces: Record<PieceType, number>;
  /** Share of its value a piece keeps while waiting on the dais. */
  dais: number;
  /** Share of its value a stunned piece keeps. */
  stunned: number;
  /** Troops: per row advanced, once across the river, as a veteran, as a revealed Ranger. */
  advance: number;
  crossed: number;
  veteran: number;
  ranger: number;
  /** Being within 2, or 4, tiles of the enemy Lord. */
  close: number;
  near: number;
  /** An unused HURRAH charge. */
  charge: number;
}

export const DEFAULT_WEIGHTS: Weights = {
  pieces: PIECE_VALUE,
  dais: 0.85,
  stunned: 0.85,
  advance: 0.08,
  crossed: 0.5,
  veteran: 0.3,
  ranger: 0.4,
  close: 0.35,
  near: 0.1,
  charge: 0.25,
};

/** A Ranger the enemy does not know about is worth more than an uncovered one: no revealing without a reason. */
const HIDDEN_RANGER = 1.75;

/** Static evaluation from `side`'s point of view. */
export function evaluate(s: GameState, side: Side, a: Analysis = analyze(s, false), w: Weights = DEFAULT_WEIGHTS): number {
  if (s.result) return s.result.winner === null ? 0 : s.result.winner === side ? WIN : -WIN;
  let score = 0;
  const lords: Partial<Record<Side, number>> = {};
  for (const p of s.pieces) if (p.type === 'L' && p.zone === 'board' && p.pos !== null) lords[p.side] = p.pos;
  for (const p of s.pieces) {
    if (p.zone === 'dead') continue;
    const sign = p.side === side ? 1 : -1;
    let v = w.pieces[p.type] * (p.zone === 'dais' ? w.dais : 1);
    if (p.zone === 'board' && p.pos !== null) {
      const r = rowOf(p.pos);
      if (p.type === 'T') {
        // Soldiers grow stronger as they advance; crossing the river matters most.
        const progress = p.side === 'red' ? r : 9 - r;
        v += progress * w.advance + (isHomeSoil(p.side, r) ? 0 : w.crossed) + (p.veteran ? w.veteran : 0) + (p.ranger ? (p.revealed ? w.ranger : w.ranger * HIDDEN_RANGER) : 0);
      }
      if (a.stunned[p.id]) v *= w.stunned;
      // Pressure on the enemy Lord.
      const enemyLord = lords[other(p.side)];
      if (enemyLord !== undefined && p.type !== 'L' && p.type !== 'B' && p.type !== 'P') {
        const d = chebyshev(p.pos, enemyLord);
        if (d <= 2) v += w.close;
        else if (d <= 4) v += w.near;
      }
    }
    score += sign * v;
  }
  score += w.charge * (s.charges[side] - s.charges[other(side)]);
  return score;
}

/**
 * What the side to move may fairly know: the opponent's hidden Rangers look like plain
 * Troops, so the computer does not peek at a human's secret.
 */
export function fairView(s: GameState): GameState {
  if (!s.pieces.some((p) => p.ranger && !p.revealed && p.side !== s.turn && p.zone !== 'dead')) return s;
  return { ...s, pieces: s.pieces.map((p) => (p.ranger && !p.revealed && p.side !== s.turn && p.zone !== 'dead' ? { ...p, ranger: false } : p)) };
}

const isCapture = (m: Move) => m.kills.length > 0 || (m.express !== undefined && m.express.kills.length > 0);

// ---------------------------------------------------------------------------
// Transposition table: positions already searched, keyed by a 53-bit hash
// ---------------------------------------------------------------------------

const TYPES: PieceType[] = ['L', 'A', 'M', 'S', 'B', 'P', 'E', 'K', 'H', 'G', 'C', 'T'];
const TYPE_INDEX = Object.fromEntries(TYPES.map((t, i) => [t, i])) as Record<PieceType, number>;

/** Mix one feature into 32 pseudo-random bits. */
function mix(n: number, seed: number): number {
  let h = Math.imul(n ^ seed, 0x9e3779b1);
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return h ^ (h >>> 16);
}

export function hashState(s: GameState): number {
  let a = 0;
  let b = 0;
  const add = (n: number) => {
    a ^= mix(n, 0x1b873593);
    b ^= mix(n, 0x2545f491);
  };
  for (const p of s.pieces) {
    // Dead pieces matter too: they decide when the Advisor may leave its castle.
    const side = p.zone === 'dead' ? (p.diedAs ?? p.side) : p.side;
    const place = p.zone === 'board' ? p.pos! : p.zone === 'dais' ? 90 : 91;
    const stun = Math.min(3, Math.max(0, p.stunUntil - s.ply));
    const flags = (p.ranger ? 1 : 0) + (p.revealed ? 2 : 0) + (p.veteran ? 4 : 0) + stun * 8;
    // Dead and waiting pieces of one kind are counted by id: two of them must not cancel out.
    const which = p.zone === 'board' ? 0 : p.id + 1;
    add(1 + place + 92 * (TYPE_INDEX[p.type] + 12 * ((side === 'red' ? 0 : 1) + 2 * (flags + 32 * which))));
  }
  add(-1 - (s.turn === 'red' ? 0 : 1) - 2 * (s.charges.red + 4 * (s.charges.green + 4 * s.consecutiveSkips)));
  for (const [i, side] of (['red', 'green'] as Side[]).entries()) {
    if (s.lastSwapPly[side] >= s.ply - 2) add(-1000 - i - 2 * (s.ply - s.lastSwapPly[side]));
    const streak = s.skipStreak?.[side] ?? 0;
    if (streak) add(-2000 - i - 2 * streak);
  }
  return (a >>> 0) * 0x200000 + (b >>> 11);
}

const EXACT = 0;
const LOWER = 1;
const UPPER = 2;

interface Entry {
  depth: number;
  score: number;
  /** EXACT, or only a LOWER / UPPER bound (the search was cut off). */
  bound: number;
  best: number;
}

/** A move as one number, unique within a position. */
function moveId(m: Move): number {
  const ex = m.express ? 1 + m.express.piece * 90 + m.express.to : 0;
  return (m.to + 1) + 92 * (m.piece + 1 + 64 * (m.charge + 4 * ((m.reveal ? 1 : 0) + 2 * ((m.kind === 'fire' ? 1 : m.kind === 'swap' ? 2 : 0) + 3 * ex))));
}

const MAX_TABLE = 400_000;

interface Ctx {
  weights: Weights;
  /** Stop after this many positions (instead of a time limit, for fair matches on any machine). */
  maxNodes: number;
  deadline: number;
  nodes: number;
  table: Map<number, Entry>;
  /** Two quiet moves per ply that recently caused a cutoff. */
  killers: number[][];
  /** How often a quiet move (piece, tile) caused a cutoff, weighted by depth. */
  history: Map<number, number>;
}

const newCtx = (deadline: number, weights = DEFAULT_WEIGHTS, maxNodes = Infinity): Ctx => ({ weights, maxNodes, deadline, nodes: 0, table: new Map(), killers: [], history: new Map() });

class Timeout extends Error {}

function tick(ctx: Ctx) {
  if (++ctx.nodes % 128 === 0 && (ctx.nodes > ctx.maxNodes || performance.now() > ctx.deadline)) throw new Timeout();
}

// ---------------------------------------------------------------------------
// Moves worth searching, best first
// ---------------------------------------------------------------------------

/**
 * Legal moves for the search. Below the root only a few tiles per dais piece are tried
 * (closest to the enemy Lord, then the centre): placements are most of the branching.
 */
function searchMoves(s: GameState, a: Analysis, capturesOnly: boolean): Move[] {
  const out: Move[] = [];
  let enemyLord = -1;
  for (const p of s.pieces) {
    if (p.side !== s.turn || p.zone === 'dead') continue;
    if (p.zone === 'dais') {
      if (capturesOnly) continue;
      if (enemyLord < 0) enemyLord = s.pieces.find((q) => q.type === 'L' && q.side !== s.turn && q.pos !== null)?.pos ?? 40;
      const near = (t: number) => chebyshev(t, enemyLord) * 2 + Math.abs((t % 9) - 4);
      for (const t of deployTiles(s, p).sort((x, y) => near(x) - near(y)).slice(0, 3)) out.push(deployMove(p, t));
      continue;
    }
    if (capturesOnly) {
      if (p.type === 'B') continue; // never kills
      for (const m of movesForPiece(s, p.id, a)) if (isCapture(m) && !m.charge) out.push(m);
    } else out.push(...movesForPiece(s, p.id, a));
  }
  if (!capturesOnly && (out.length === 0 || skipAllowed(s))) out.push(skipMove(s));
  return out;
}

/** Captures first (most valuable victim, cheapest attacker), then quiet moves; skip last. */
function captureScore(s: GameState, m: Move): number {
  if (m.kind === 'skip') return -1000;
  let sc = 0;
  const count = (t: number) => {
    const id = s.board[t];
    if (id === null) return;
    const q = s.pieces[id];
    if (q.type === 'L' && q.side !== s.turn) sc += 10_000;
    else sc += q.side === s.turn ? -PIECE_VALUE[q.type] : 10 * PIECE_VALUE[q.type] + 1;
  };
  m.kills.forEach(count);
  m.express?.kills.forEach(count);
  if (m.piece >= 0) sc -= PIECE_VALUE[s.pieces[m.piece].type] / 10;
  if (m.kind === 'fire') sc += 2;
  if (m.charge) sc -= m.charge; // charges are a resource
  return sc;
}

/** Most material a capture can win, counting soldiers a Gun or Kite may hit around the target. */
function captureGain(s: GameState, m: Move): number {
  let gain = 0;
  for (const t of m.express ? [...m.kills, ...m.express.kills] : m.kills) {
    const id = s.board[t];
    if (id === null || s.pieces[id].side === s.turn) continue;
    if (s.pieces[id].type === 'L') return Infinity;
    gain += PIECE_VALUE[s.pieces[id].type];
  }
  return gain;
}

function ordered(s: GameState, moves: Move[], ctx?: Ctx, hashMove = -1, ply = 0): Move[] {
  const killers = ctx?.killers[ply];
  const keyed = moves.map((m) => {
    let k = captureScore(s, m);
    if (ctx) {
      const id = moveId(m);
      if (id === hashMove) k += 1e6;
      else if (!isCapture(m) && m.kind !== 'skip') {
        if (killers?.includes(id)) k += 5;
        k += Math.min(4, (ctx.history.get(m.piece * 90 + m.to) ?? 0) / 50);
      }
    }
    return { m, k };
  });
  return keyed.sort((x, y) => y.k - x.k).map((x) => x.m);
}

const play = (s: GameState, m: Move) => applyMove(s, m, m.canMorph ? { morph: 'M', quiet: true } : { quiet: true }).state;

/** A finished game, for the side to move. Usually it has just lost, but its opponent may have undone itself. */
function resultScore(s: GameState, ply: number): number {
  const w = s.result!.winner;
  return w === null ? 0 : w === s.turn ? WIN - ply : -(WIN - ply);
}

const isWin = (v: number) => Math.abs(v) > WIN / 2;

/** Play out captures so the evaluation is not taken in the middle of an exchange. */
function quiesce(s: GameState, alpha: number, beta: number, depth: number, ply: number, ctx: Ctx): number {
  tick(ctx);
  if (s.result) return resultScore(s, ply);
  const a = analyze(s, false);
  const stand = evaluate(s, s.turn, a, ctx.weights);
  if (depth === 0 || stand >= beta) return stand;
  if (stand > alpha) alpha = stand;
  let best = stand;
  for (const m of ordered(s, searchMoves(s, a, true))) {
    // Not even winning these pieces (plus some positional gain) would matter: leave it.
    if (stand + captureGain(s, m) + 2 <= alpha) continue;
    const v = -quiesce(play(s, m), -beta, -alpha, depth - 1, ply + 1, ctx);
    if (v > best) best = v;
    if (v > alpha) alpha = v;
    if (alpha >= beta) break;
  }
  return best;
}

function negamax(s: GameState, depth: number, alpha: number, beta: number, ply: number, ctx: Ctx, qdepth: number, canNull = true): number {
  if (s.result) return resultScore(s, ply);
  if (depth <= 0) return quiesce(s, alpha, beta, qdepth, ply, ctx);
  tick(ctx);
  const alpha0 = alpha;
  const key = hashState(s);
  const hit = ctx.table.get(key);
  if (hit && hit.depth >= depth) {
    // Win scores are stored relative to the position, not to the root.
    const v = isWin(hit.score) ? hit.score - Math.sign(hit.score) * ply : hit.score;
    if (hit.bound === EXACT || (hit.bound === LOWER && v >= beta) || (hit.bound === UPPER && v <= alpha)) return v;
  }

  // Skipping is legal here, so if even a skip is good enough, a real move will be too.
  if (canNull && depth >= 3 && s.consecutiveSkips === 0 && !isWin(beta) && beta - alpha < 1 && skipAllowed(s)) {
    const v = -negamax(play(s, skipMove(s)), depth - 3, -beta, -beta + WINDOW, ply + 1, ctx, qdepth, false);
    if (v >= beta && !isWin(v)) return v;
  }

  const a = analyze(s, false);
  let best = -Infinity;
  let bestId = -1;
  let n = 0;
  for (const m of ordered(s, searchMoves(s, a, false), ctx, hit?.best, ply)) {
    const next = play(s, m);
    const quiet = !isCapture(m);
    let v: number;
    if (n === 0) v = -negamax(next, depth - 1, -beta, -alpha, ply + 1, ctx, qdepth);
    else {
      // Later moves are expected to be worse: look with a closed window, quiet ones less deeply.
      const cut = quiet && depth >= 3 && n >= 6 ? (n >= 20 ? 2 : 1) : 0;
      v = -negamax(next, depth - 1 - cut, -alpha - WINDOW, -alpha, ply + 1, ctx, qdepth);
      if (v > alpha && (cut > 0 || v < beta)) v = -negamax(next, depth - 1, -beta, -alpha, ply + 1, ctx, qdepth);
    }
    n++;
    if (v > best) {
      best = v;
      bestId = moveId(m);
    }
    if (v > alpha) alpha = v;
    if (alpha >= beta) {
      if (quiet && m.piece >= 0) {
        const k = (ctx.killers[ply] ??= []);
        if (k[0] !== bestId) ctx.killers[ply] = [bestId, k[0] ?? -1];
        const hk = m.piece * 90 + m.to;
        ctx.history.set(hk, (ctx.history.get(hk) ?? 0) + depth * depth);
      }
      break;
    }
  }
  if (ctx.table.size >= MAX_TABLE) ctx.table.clear();
  ctx.table.set(key, {
    depth,
    score: isWin(best) ? best + Math.sign(best) * ply : best,
    bound: best <= alpha0 ? UPPER : best >= beta ? LOWER : EXACT,
    best: bestId,
  });
  return best;
}

/** Width of a closed window (scores are fractions of a Troop). */
const WINDOW = 0.01;

export type BotLevel = 'easy' | 'normal' | 'hard' | 'expert';

export const LEVELS: Record<BotLevel, { maxDepth: number; timeMs: number; noise: number; qdepth: number }> = {
  easy: { maxDepth: 1, timeMs: 200, noise: 2.5, qdepth: 0 },
  normal: { maxDepth: 2, timeMs: 500, noise: 0.4, qdepth: 2 },
  hard: { maxDepth: 4, timeMs: 1500, noise: 0.1, qdepth: 4 },
  expert: { maxDepth: 12, timeMs: 3500, noise: 0, qdepth: 6 },
};

export interface SearchResult {
  move: Move;
  score: number;
  depth: number;
  nodes: number;
}

/** Best move for the side to move within the level's time budget. */
export function search(state: GameState, level: BotLevel, rand: () => number = Math.random, timeMs?: number, weights?: Weights, maxNodes?: number): SearchResult {
  const cfg = LEVELS[level];
  const s = fairView(state);
  const ctx = newCtx(performance.now() + (timeMs ?? cfg.timeMs), weights, maxNodes);
  const moves = ordered(s, legalMoves(s));
  const real = moves.filter((m) => m.kind !== 'skip');
  if (real.length === 0) return { move: moves[0], score: 0, depth: 0, nodes: 0 };

  // Root scores from the deepest iteration (plus noise for weaker levels).
  let best: { move: Move; score: number } = { move: real[0], score: -Infinity };
  let doneDepth = 0;
  let rootOrder = real;
  for (let depth = 1; depth <= cfg.maxDepth; depth++) {
    const scored: { move: Move; score: number }[] = [];
    const byScore = (x: { score: number }, y: { score: number }) => y.score - x.score;
    try {
      let alpha = -Infinity;
      for (const m of rootOrder) {
        const next = play(s, m);
        // Anything that could still win with the noise added needs an exact score.
        const low = alpha - cfg.noise;
        let v: number;
        if (scored.length === 0) v = -negamax(next, depth - 1, -Infinity, Infinity, 1, ctx, cfg.qdepth);
        else {
          v = -negamax(next, depth - 1, -low - WINDOW, -low, 1, ctx, cfg.qdepth);
          if (v > low) v = -negamax(next, depth - 1, -Infinity, -low, 1, ctx, cfg.qdepth);
        }
        const noisy = v + rand() * cfg.noise;
        scored.push({ move: m, score: noisy });
        if (noisy > alpha) alpha = noisy;
      }
    } catch (e) {
      if (!(e instanceof Timeout)) throw e;
      // Out of time: the previous best was searched first, so anything that beat it is real.
      if (scored.length > 1) best = scored.sort(byScore)[0];
      break;
    }
    scored.sort(byScore);
    best = scored[0];
    doneDepth = depth;
    rootOrder = scored.map((x) => x.move); // search the best moves first next time
    if (isWin(best.score)) break; // forced win or loss found
  }
  return { move: best.move, score: best.score, depth: doneDepth, nodes: ctx.nodes };
}

/** Score every legal move at a fixed depth (used to verify that puzzles have one clear solution). */
export function scoreMoves(s: GameState, depth: number, qdepth = 4): { move: Move; score: number }[] {
  const ctx = newCtx(Infinity);
  return legalMoves(s)
    .filter((m) => m.kind !== 'skip')
    .map((m) => ({ move: m, score: -negamax(play(s, m), depth - 1, -Infinity, Infinity, 1, ctx, qdepth) }))
    .sort((a, b) => b.score - a.score);
}

/**
 * The move that was played against the best one there was, both searched to the same depth.
 * `better` is missing when nothing beats the move played. At least two plies deep, however slow the device.
 */
export function judge(s: GameState, played: Move, after: GameState, timeMs: number, weights?: Weights): { played: number; best: number; better?: Move } | null {
  const cfg = { maxDepth: 4, minDepth: 2, qdepth: 4 };
  const start = performance.now();
  const ctx = newCtx(Infinity, weights);
  const mine = moveId(played);
  let order = ordered(s, legalMoves(s)).filter((m) => moveId(m) !== mine);
  let out: { played: number; best: number; better?: Move } | null = null;
  for (let depth = 1; depth <= cfg.maxDepth; depth++) {
    if (depth > cfg.minDepth) ctx.deadline = start + timeMs;
    try {
      const own = -negamax(after, depth - 1, -Infinity, Infinity, 1, ctx, cfg.qdepth);
      let best = own;
      let better: Move | undefined;
      const beaten: Move[] = [];
      for (const m of order) {
        const next = play(s, m);
        let v = -negamax(next, depth - 1, -best - WINDOW, -best, 1, ctx, cfg.qdepth);
        if (v > best) v = -negamax(next, depth - 1, -Infinity, -best, 1, ctx, cfg.qdepth);
        if (v > best) {
          best = v;
          better = m;
          beaten.unshift(m);
        }
      }
      out = { played: own, best, better };
      if (beaten.length) order = [...beaten, ...order.filter((m) => !beaten.includes(m))];
      if (isWin(own)) break; // decided whatever is played
    } catch (e) {
      if (!(e instanceof Timeout)) throw e;
      break;
    }
  }
  return out;
}
