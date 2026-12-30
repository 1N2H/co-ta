import {
  ALL_DIRS,
  COLS,
  DIAG,
  ORTHO,
  ROWS,
  crossesRiver,
  forward,
  inCastle,
  isHomeSoil,
  other,
  rankOf,
  rowOf,
  step,
} from './board';
import type { ExpressPart, GameState, Move, Piece, PieceType, Side } from './types';

// ---------------------------------------------------------------------------
// Board analysis: auras, stuns, ties, surround
// ---------------------------------------------------------------------------

export interface Analysis {
  /** Piece cannot move (timed stun, surround at distance 3, or Spy sabotage on soldiers). */
  stunned: boolean[];
  /** Piece cannot kill. */
  tied: boolean[];
  /** Change to max step limit from Bands (+ allies, - enemies). */
  bandBonus: number[];
  /** Spy is invisible (on enemy soil, not stunned, no opposing Spy next to it). */
  invisible: boolean[];
  /** Pending surround effect for each piece (1 capture, 2 destroy, 3 stun). */
  surround: (0 | 1 | 2 | 3)[];
  /** Who caused each effect, for the badges on the pieces (null: none, or innate). */
  fx: PieceFx[];
}

export interface PieceFx {
  /** Allied Bands adjacent (+1 step each). */
  boost: number;
  /** Enemy Bands adjacent (−1 step each). */
  discourage: number;
  /** Side that stunned the piece. */
  stunBy: Side | null;
  /** Side that tied the piece (enemy Spy, or an enemy Band on a 1-step piece); innate ties are not shown. */
  tiedBy: Side | null;
}

const at = (s: GameState, t: number): Piece | null => {
  const id = s.board[t];
  return id === null ? null : s.pieces[id];
};

/** RAYS[tile][direction]: tiles up to 3 steps away in each direction (ORTHO first, then DIAG). */
const RAYS: number[][][] = Array.from({ length: COLS * ROWS }, (_, t) =>
  ALL_DIRS.map(([dc, dr]) => [1, 2, 3].map((n) => step(t, dc, dr, n)).filter((x): x is number => x !== null)),
);
/**
 * SQUARES[tile]: the four corners of each tilted square around a tile (a knight's move away and
 * the like), with its distance: the longer of the two offsets. No tile lies exactly on the lines
 * from its centre to its corners, so nothing can stand in the way.
 */
const SQUARES: { ks: (2 | 3)[]; corners: number[] }[] = Array.from({ length: COLS * ROWS }, (_, t) => {
  const out: { ks: (2 | 3)[]; corners: number[] } = { ks: [], corners: [] };
  for (const [a, b] of [[1, 2], [2, 1], [1, 3], [3, 1], [2, 3], [3, 2]]) {
    const corners = [[a, b], [b, -a], [-a, -b], [-b, a]].map(([dc, dr]) => step(t, dc, dr)).filter((x): x is number => x !== null);
    if (corners.length < 4) continue;
    out.ks.push(Math.max(a, b) as 2 | 3);
    out.corners.push(...corners);
  }
  return out;
});
const NEIGHBOURS: number[][] = RAYS.map((rays) => rays.flatMap((r) => r.slice(0, 1)));
const neighbours = (t: number): number[] => NEIGHBOURS[t];

export function timedStun(s: GameState, p: Piece) {
  return s.ply < p.stunUntil;
}

/** Distance (1-3) of the first piece on a ray when it is an enemy of `side`, else 0. */
function enemyOnRay(s: GameState, ray: number[], side: Side): number {
  for (let i = 0; i < ray.length; i++) {
    const id = s.board[ray[i]];
    if (id !== null) return s.pieces[id].side === side ? 0 : i + 1;
  }
  return 0;
}

/**
 * Surround (author-confirmed): 4 enemies symmetric around the piece at the same
 * distance k (1, 2 or 3) with clear lines to it, either orthogonally
 * (up/down/left/right), diagonally (the four diagonal corners) or, since
 * feedback 1 (30 December 2026: "Tc6-f7-g4-Hd3" around e5), on any tilted square. On the board
 * edge only the orthogonal formation applies, and the edge replaces the missing
 * enemy (3 needed on an edge, 2 in a corner).
 * A clear line means the enemy is the first piece met on that ray, so all rays
 * must simply agree on one distance.
 */
function formationLevel(s: GameState, p: Piece): 0 | 1 | 2 | 3 {
  const rays = RAYS[p.pos!];
  const agree = (from: number, edgeCounts: boolean): number => {
    let k = 0;
    for (let d = from; d < from + 4; d++) {
      if (rays[d].length === 0) {
        if (edgeCounts) continue;
        return 0;
      }
      const n = enemyOnRay(s, rays[d], p.side);
      if (n === 0 || (k !== 0 && n !== k)) return 0;
      k = n;
    }
    return k;
  };
  const a = agree(0, true);
  const b = agree(4, false);
  let k = a && b ? Math.min(a, b) : a || b;
  if (k !== 1 && k !== 2 && s.rules) {
    // The squares at distance 2 come first. Written out: the computer asks this millions of times.
    const { board, pieces } = s;
    const { side } = p;
    const { ks, corners } = SQUARES[p.pos!];
    for (let i = 0, c = 0; i < ks.length; i++, c += 4) {
      let n = 0;
      while (n < 4) {
        const id = board[corners[c + n]];
        if (id === null || pieces[id].side === side) break;
        n++;
      }
      if (n < 4) continue;
      if (k === 0 || ks[i] < k) k = ks[i];
      break;
    }
  }
  return k as 0 | 1 | 2 | 3;
}

/**
 * A Spy's powers (invisibility and sabotage) work only on enemy soil (author, round 7),
 * and an opposing Spy next to it cancels them ("exposes" it), wherever that one stands.
 * A stunned Spy neither has powers nor exposes.
 */
function spyActive(s: GameState, p: Piece): boolean {
  if (isHomeSoil(p.side, rowOf(p.pos!)) || timedStun(s, p)) return false;
  for (const t of NEIGHBOURS[p.pos!]) {
    const q = at(s, t);
    if (q && q.type === 'S' && q.side !== p.side && !timedStun(s, q) && formationLevel(s, q) !== 3) return false;
  }
  return true;
}

/** The strongest surround affecting piece p (0 if none). */
export function surroundLevel(s: GameState, p: Piece): 0 | 1 | 2 | 3 {
  if (p.pos === null || p.zone !== 'board') return 0;
  const lvl = formationLevel(s, p);
  // Invisible Spies cannot be surrounded.
  if (lvl !== 0 && p.type === 'S' && spyActive(s, p)) return 0;
  return lvl;
}

const NO_FX: PieceFx[] = [];

/** `withFx`: also work out who caused each effect (for the badges); the computer's search leaves it out. */
export function analyze(s: GameState, withFx = true): Analysis {
  const n = s.pieces.length;
  const stunned = new Array<boolean>(n).fill(false);
  const tied = new Array<boolean>(n).fill(false);
  const bandBonus = new Array<number>(n).fill(0);
  const invisible = new Array<boolean>(n).fill(false);
  const surround = new Array<0 | 1 | 2 | 3>(n).fill(0);
  const fx: PieceFx[] = withFx ? Array.from({ length: n }, () => ({ boost: 0, discourage: 0, stunBy: null, tiedBy: null })) : NO_FX;

  const live = s.pieces.filter((p) => p.zone === 'board' && p.pos !== null);
  for (const p of live) {
    surround[p.id] = surroundLevel(s, p);
    if (timedStun(s, p)) {
      stunned[p.id] = true;
      if (withFx) fx[p.id].stunBy = p.stunBy ?? other(p.side);
    } else if (surround[p.id] === 3) {
      stunned[p.id] = true;
      if (withFx) fx[p.id].stunBy = other(p.side);
    }
  }

  // Aura holders: Bands and Spies. Two opposing ones side by side negate each other
  // (unless one of them is stunned). A Spy at home has no powers at all.
  const auraActive = (p: Piece) => {
    if (stunned[p.id]) return false;
    if (p.type === 'S') return spyActive(s, p);
    for (const t of neighbours(p.pos!)) {
      const q = at(s, t);
      if (q && q.type === p.type && q.side !== p.side && !stunned[q.id]) return false;
    }
    return true;
  };

  for (const p of live) {
    if (p.type === 'S' && !stunned[p.id] && spyActive(s, p)) invisible[p.id] = true;
  }

  for (const p of live) {
    if ((p.type !== 'B' && p.type !== 'S') || !auraActive(p)) continue;
    for (const t of neighbours(p.pos!)) {
      const q = at(s, t);
      if (!q) continue;
      if (p.type === 'B') {
        if (q.type === 'K' || q.type === 'P') continue;
        // The enemy Band discourages a Spy on home or enemy soil alike (author, round 4).
        // A Spy ties an adjacent enemy Band, but "tied" only means it cannot kill:
        // its aura still works.
        bandBonus[q.id] += q.side === p.side ? 1 : -1;
        if (!withFx) continue;
        if (q.side === p.side) fx[q.id].boost++;
        else fx[q.id].discourage++;
      } else if (q.side !== p.side) {
        // Spy sabotage: enemy officers tied, enemy soldiers stunned.
        const rk = rankOf(q.type);
        if (rk === 'officer') {
          tied[q.id] = true;
          if (withFx) fx[q.id].tiedBy = p.side;
        }
        if (rk === 'soldier') {
          stunned[q.id] = true;
          if (withFx) fx[q.id].stunBy ??= p.side;
        }
      }
    }
  }

  for (const p of s.pieces) {
    if (p.type === 'B' || p.type === 'P' || p.type === 'S') tied[p.id] = true;
  }
  // A 1-step piece cannot be slowed below 1 by an enemy Band: it is tied instead (rule book).
  if (withFx) for (const p of live) {
    if (bandBonus[p.id] >= 0) continue;
    const oneStep = p.type === 'T' || p.type === 'L' || (p.type === 'A' && !advisorUnlocked(s, p.side));
    if (oneStep && !fx[p.id].tiedBy) fx[p.id].tiedBy = other(p.side);
  }

  return { stunned, tied, bandBonus, invisible, surround, fx };
}

// ---------------------------------------------------------------------------
// Step limits
// ---------------------------------------------------------------------------

interface Range {
  min: number;
  max: number;
  /** Max was clamped up to 1 by enemy Bands: the piece is tied. */
  clamped: boolean;
}

function applyBonus(min: number, max: number, bonus: number): Range {
  const m = max + bonus;
  if (m < 1) return { min, max: 1, clamped: true };
  return { min, max: m, clamped: false };
}

export function advisorUnlocked(s: GameState, side: Side): boolean {
  const dead = s.pieces.filter((p) => p.zone === 'dead' && (p.diedAs ?? p.side) === side);
  const has = (t: PieceType) => dead.some((p) => p.type === t);
  if (!has('C') || !has('G') || !has('H')) return false;
  const others = dead.filter((p) => ['M', 'K', 'E', 'S', 'B', 'P'].includes(p.type)).length;
  return others >= 3;
}

// ---------------------------------------------------------------------------
// Helpers for kills
// ---------------------------------------------------------------------------

function canKill(s: GameState, a: Analysis, attacker: Piece, victim: Piece): boolean {
  if (victim.side === attacker.side) return false;
  if (attacker.type === 'S') return victim.type === 'S';
  if (a.tied[attacker.id]) return false;
  if (a.invisible[victim.id] && rankOf(attacker.type) !== 'commander') return false;
  void s;
  return true;
}

const blankMove = (p: Piece, kind: Move['kind'], to: number): Move => ({
  kind,
  piece: p.id,
  from: p.pos,
  to,
  path: [to],
  kills: [],
  charge: 0,
  reveal: false,
  canMorph: false,
});

// ---------------------------------------------------------------------------
// Walker along a straight line, with River Law and crossing maneuver
// ---------------------------------------------------------------------------

interface LineOpts {
  min: number;
  max: number;
  canKill: boolean;
  riverLaw: boolean;
  /** Troop/Gun must cross the river diagonally when moving orthogonally. */
  crossingManeuver: boolean;
  /** Restrict every tile on the path to this side's castle. */
  castle?: Side;
  /**
   * Soldiers and Guns: a move that starts with the crossing maneuver has no direction yet, so
   * the remaining steps "move like normal" from the landing tile and may take any direction the
   * piece has there (e.g. sideways on enemy soil), then go straight. A piece that was already
   * moving when it reached the river keeps its direction (author: Rg4 from i7 is a bug).
   */
  afterCrossing?: (landing: number, dr: number) => [number, number][];
}

interface LineResult {
  to: number;
  path: number[];
  kill: boolean;
}

function walkLine(s: GameState, a: Analysis, p: Piece, dc: number, dr: number, o: LineOpts): LineResult[] {
  const out: LineResult[] = [];
  const start = p.pos!;
  const rec = (pos: number, steps: number, budget: number, path: number[], dc: number, dr: number) => {
    if (budget <= 0) return;
    const r = rowOf(pos);
    let candidates: [number, number][] = [[dc, dr]];
    const verticalOrtho = dc === 0 && dr !== 0;
    const maneuver = o.crossingManeuver && verticalOrtho && crossesRiver(r, r + dr);
    if (maneuver) {
      candidates = [
        [-1, dr],
        [1, dr],
      ];
    }
    for (const [sc, sr] of candidates) {
      const t = step(pos, sc, sr);
      if (t === null || path.includes(t) || t === start) continue;
      if (o.castle && !inCastle(o.castle, t)) continue;
      const crossing = crossesRiver(r, rowOf(t));
      let cost = crossing && o.riverLaw ? 2 : 1;
      let finalOnly = false;
      if (cost > budget) {
        if (cost === 2 && budget === 1) {
          finalOnly = true;
          cost = 1;
        } else continue;
      }
      const q = at(s, t);
      const nsteps = steps + 1;
      if (q) {
        if (!finalOnly && o.canKill && canKill(s, a, p, q) && nsteps >= o.min) {
          out.push({ to: t, path: [...path, t], kill: true });
        }
        continue;
      }
      if (nsteps >= o.min) out.push({ to: t, path: [...path, t], kill: false });
      if (finalOnly) continue;
      const next: [number, number][] = maneuver && o.afterCrossing && steps === 0 ? o.afterCrossing(t, dr) : [[dc, dr]];
      for (const [nc, nr] of next) rec(t, nsteps, budget - cost, [...path, t], nc, nr);
    }
  };
  rec(start, 0, o.max, [], dc, dr);
  return out;
}

// ---------------------------------------------------------------------------
// Move generation per piece
// ---------------------------------------------------------------------------

function lineMoves(
  s: GameState,
  a: Analysis,
  p: Piece,
  dirs: [number, number][],
  o: LineOpts,
  extra: Partial<Move> = {},
): Move[] {
  const moves: Move[] = [];
  for (const [dc, dr] of dirs) {
    for (const r of walkLine(s, a, p, dc, dr, o)) {
      moves.push({ ...blankMove(p, 'step', r.to), path: r.path, kills: r.kill ? [r.to] : [], ...extra });
    }
  }
  return moves;
}

function lordMoves(s: GameState, a: Analysis, p: Piece): Move[] {
  const rg = applyBonus(1, 1, a.bandBonus[p.id]);
  const moves = lineMoves(s, a, p, ORTHO, {
    min: 1,
    max: rg.max,
    canKill: !rg.clamped,
    riverLaw: false,
    crossingManeuver: false,
    castle: p.side,
  });
  // Swap with an adjacent Advisor.
  if (s.lastSwapPly[p.side] !== s.ply - 2) {
    for (const t of neighbours(p.pos!)) {
      const q = at(s, t);
      if (q && q.side === p.side && q.type === 'A' && inCastle(p.side, t)) {
        // Forbidden only when both pieces are stunned (author-confirmed).
        if (a.stunned[p.id] && a.stunned[q.id]) continue;
        moves.push({ ...blankMove(p, 'swap', t), swapWith: q.id });
      }
    }
  }
  return moves;
}

function advisorMoves(s: GameState, a: Analysis, p: Piece): Move[] {
  const unlocked = advisorUnlocked(s, p.side);
  const rg = applyBonus(1, unlocked ? 2 : 1, a.bandBonus[p.id]);
  const moves = lineMoves(s, a, p, DIAG, {
    min: 1,
    max: rg.max,
    canKill: !rg.clamped,
    riverLaw: false,
    crossingManeuver: false,
    castle: unlocked ? undefined : p.side,
  });
  for (const m of moves) if (inCastle(other(p.side), m.to)) m.canMorph = true;
  moves.push(...advisorSwaps(s, a, p));
  return moves;
}

/** The Advisor can also initiate the swap with an adjacent Lord. */
function advisorSwaps(s: GameState, a: Analysis, p: Piece): Move[] {
  if (s.lastSwapPly[p.side] === s.ply - 2 || !inCastle(p.side, p.pos!)) return [];
  const out: Move[] = [];
  for (const t of neighbours(p.pos!)) {
    const q = at(s, t);
    if (q && q.side === p.side && q.type === 'L' && !(a.stunned[p.id] && a.stunned[q.id])) {
      out.push({ ...blankMove(p, 'swap', t), swapWith: q.id });
    }
  }
  return out;
}

function marshallMoves(s: GameState, a: Analysis, p: Piece): Move[] {
  const rg = applyBonus(1, 2, a.bandBonus[p.id]);
  return lineMoves(s, a, p, ALL_DIRS, {
    min: 1,
    max: rg.max,
    canKill: !rg.clamped,
    riverLaw: false,
    crossingManeuver: false,
  });
}

function chariotMoves(s: GameState, a: Analysis, p: Piece): Move[] {
  const rg = applyBonus(1, 7, a.bandBonus[p.id]);
  return lineMoves(s, a, p, ORTHO, {
    min: 1,
    max: rg.max,
    canKill: !rg.clamped,
    riverLaw: true,
    crossingManeuver: false,
  });
}

function elephantMoves(s: GameState, a: Analysis, p: Piece): Move[] {
  const moves: Move[] = [];
  const bonus = a.bandBonus[p.id];
  const diag = applyBonus(1, 3, bonus);
  const orth = applyBonus(1, 1, bonus);
  const f = forward(p.side);
  const sets: { dirs: [number, number][]; rg: Range }[] = [
    { dirs: DIAG, rg: diag },
    {
      dirs: [
        [0, f],
        [1, 0],
        [-1, 0],
      ],
      rg: orth,
    },
  ];
  for (const { dirs, rg } of sets) {
    const mayKill = !rg.clamped && !a.tied[p.id];
    for (const [dc, dr] of dirs) {
      // Piercing: up to 2 kills along the path, the last one must be an enemy.
      const kills: number[] = [];
      let lastEnemy = true;
      const path: number[] = [];
      let pos = p.pos!;
      for (let n = 1; n <= rg.max; n++) {
        const t = step(pos, dc, dr);
        if (t === null) break;
        pos = t;
        path.push(t);
        const q = at(s, t);
        if (q) {
          if (!mayKill || kills.length >= 2 || q.type === 'L' && q.side === p.side) break;
          if (q.side !== p.side && a.invisible[q.id]) break;
          kills.push(t);
          lastEnemy = q.side !== p.side;
        }
        if (n >= rg.min && (kills.length === 0 || lastEnemy)) {
          moves.push({ ...blankMove(p, 'step', t), path: path.slice(), kills: kills.slice() });
        }
      }
    }
  }
  return moves;
}

function horseMoves(s: GameState, a: Analysis, p: Piece): Move[] {
  const rg = applyBonus(2, 3, a.bandBonus[p.id]);
  const moves: Move[] = [];
  const mayKill = !rg.clamped;
  const seen = new Set<string>();
  for (const [dx, dy] of DIAG) {
    for (const orth of [
      [dx, 0],
      [0, dy],
    ] as [number, number][]) {
      let pos = p.pos!;
      let budget = rg.max;
      const path: number[] = [];
      for (let seg = 1; seg <= rg.max; seg++) {
        const [sc, sr] = seg % 2 === 1 ? [dx, dy] : orth;
        const t = step(pos, sc, sr);
        if (t === null) break;
        const crossing = crossesRiver(rowOf(pos), rowOf(t));
        let cost = crossing ? 2 : 1;
        let finalOnly = false;
        if (cost > budget) {
          if (cost === 2 && budget === 1) {
            finalOnly = true;
            cost = 1;
          } else break;
        }
        budget -= cost;
        pos = t;
        path.push(t);
        const q = at(s, t);
        const key = `${t}:${seg}`;
        if (q) {
          if (!finalOnly && seg >= rg.min && mayKill && canKill(s, a, p, q) && !seen.has(key)) {
            seen.add(key);
            moves.push({ ...blankMove(p, 'step', t), path: path.slice(), kills: [t] });
          }
          break;
        }
        if (seg >= rg.min && !seen.has(key)) {
          seen.add(key);
          moves.push({ ...blankMove(p, 'step', t), path: path.slice() });
        }
        if (finalOnly) break;
      }
    }
  }
  return dedupeByDest(moves);
}

/** Keep one move per destination/kill combination (paths only matter for animation). */
function dedupeByDest(moves: Move[]): Move[] {
  const seen = new Map<string, Move>();
  for (const m of moves) {
    const k = `${m.kind}:${m.to}:${m.kills.join(',')}:${m.charge}:${m.reveal}`;
    if (!seen.has(k)) seen.set(k, m);
  }
  return [...seen.values()];
}

function gunMoves(s: GameState, a: Analysis, p: Piece): Move[] {
  const bonus = a.bandBonus[p.id];
  const normal = applyBonus(1, 3, bonus);
  const moves = lineMoves(s, a, p, ORTHO, {
    min: 1,
    max: normal.max,
    canKill: false,
    riverLaw: true,
    crossingManeuver: true,
    // After the diagonal crossing the Gun moves like normal again: on, or to either side (author).
    afterCrossing: (_t, dr) => [
      [0, dr],
      [1, 0],
      [-1, 0],
    ],
  });
  // Firing range is always {2-9}; a Band only adds diagonal firing (author-confirmed).
  const fire = { min: 2, max: 9 };
  if (!normal.clamped && !a.tied[p.id]) {
    const dirs = bonus > 0 ? [...ORTHO, ...DIAG] : ORTHO;
    for (const [dc, dr] of dirs) {
      let screens = 0;
      for (let n = 1; n <= fire.max; n++) {
        const t = step(p.pos!, dc, dr, n);
        if (t === null) break;
        const q = at(s, t);
        if (!q) continue;
        if (screens === 0) {
          screens = 1;
          continue;
        }
        if (n >= fire.min && canKill(s, a, p, q)) {
          const path: number[] = [];
          for (let i = 1; i <= n; i++) path.push(step(p.pos!, dc, dr, i)!);
          moves.push({ ...blankMove(p, 'fire', t), path, kills: [t] });
        }
        break;
      }
    }
  }
  return dedupeByDest(moves);
}

function kiteMoves(s: GameState, a: Analysis, p: Piece): Move[] {
  const moves: Move[] = [];
  const distances = new Set<number>();
  for (const [dc, dr] of ALL_DIRS) {
    for (let n = 1; ; n++) {
      const t = step(p.pos!, dc, dr, n);
      if (t === null) break;
      const q = at(s, t);
      if (!q) continue;
      // A stunned piece cannot control the Kite, but still blocks the view (author).
      if (q.side === p.side && !(s.rules && a.stunned[q.id])) distances.add(n);
      break;
    }
  }
  const mayKill = !a.tied[p.id];
  const seen = new Set<number>();
  for (const d of distances) {
    for (const [dc, dr] of ALL_DIRS) {
      // In the controller's own direction the tile at distance d is the
      // controller itself, so it is skipped by the ally check below.
      const t = step(p.pos!, dc, dr, d);
      if (t === null || seen.has(t)) continue;
      const q = at(s, t);
      if (q) {
        if (q.side === p.side || !mayKill || !canKill(s, a, p, q)) continue;
        seen.add(t);
        moves.push({ ...blankMove(p, 'step', t), kills: [t] });
      } else {
        seen.add(t);
        moves.push(blankMove(p, 'step', t));
      }
    }
  }
  return moves;
}

function spyMoves(s: GameState, a: Analysis, p: Piece): Move[] {
  const rg = applyBonus(2, 3, a.bandBonus[p.id]);
  const moves = new Map<number, Move>();
  const start = p.pos!;
  const rec = (pos: number, path: number[], dirs: [number, number][], turned: boolean) => {
    if (path.length >= rg.max) return;
    for (const d of DIAG) {
      const last = dirs[dirs.length - 1];
      if (last && last[0] === -d[0] && last[1] === -d[1]) continue; // no U-turn
      const t = step(pos, d[0], d[1]);
      if (t === null || t === start || path.includes(t)) continue;
      const isTurn = !!last && (last[0] !== d[0] || last[1] !== d[1]);
      const nowTurned = turned || isTurn;
      const q = at(s, t);
      const len = path.length + 1;
      if (q) {
        if (q.type === 'S' && q.side !== p.side && nowTurned && len >= rg.min && !moves.has(t)) {
          moves.set(t, { ...blankMove(p, 'step', t), path: [...path, t], kills: [t] });
        }
        continue;
      }
      if (nowTurned && len >= rg.min && !moves.has(t)) {
        moves.set(t, { ...blankMove(p, 'step', t), path: [...path, t] });
      }
      rec(t, [...path, t], [...dirs, d], nowTurned);
    }
  };
  rec(start, [], [], false);
  return [...moves.values()];
}

function bandMoves(s: GameState, _a: Analysis, p: Piece): Move[] {
  const moves: Move[] = [];
  for (let dc = -2; dc <= 2; dc++) {
    for (let dr = -2; dr <= 2; dr++) {
      if (Math.max(Math.abs(dc), Math.abs(dr)) !== 2) continue;
      const t = step(p.pos!, dc, dr);
      if (t !== null && s.board[t] === null) moves.push(blankMove(p, 'step', t));
    }
  }
  return moves;
}

function soldierMoves(s: GameState, a: Analysis, p: Piece): Move[] {
  const out: Move[] = [];
  const f = forward(p.side);
  const chargeOpts: (0 | 1 | 3)[] = [0];
  if (s.charges[p.side] >= 1) chargeOpts.push(1);
  if (s.charges[p.side] >= 3) chargeOpts.push(3);
  const revealOpts = p.ranger && !p.revealed ? [false, true] : [p.ranger && p.revealed];
  for (const asRanger of revealOpts) {
    for (const charge of chargeOpts) {
      // The charge adds to the Troop's own {1-1} before the Bands count (author: a charge makes
      // up for an enemy Band's -1, so the Troop is no longer tied; with an allied Band it is {1-3}).
      const rg = applyBonus(1, 1 + (charge === 1 ? 1 : charge === 3 ? 2 : 0), a.bandBonus[p.id]);
      const max = rg.max;
      const dirsAt = (tile: number): [number, number][] => {
        const d: [number, number][] = [[0, f]];
        if (!isHomeSoil(p.side, rowOf(tile))) d.push([1, 0], [-1, 0]);
        if (p.veteran) d.push([0, -f]);
        if (asRanger) {
          d.push([1, f], [-1, f]);
          if (p.veteran) d.push([1, -f], [-1, -f]);
        }
        return d;
      };
      const dirs = dirsAt(p.pos!);
      const ms = lineMoves(
        s,
        a,
        p,
        dirs,
        {
          min: 1,
          max,
          canKill: !rg.clamped,
          riverLaw: !asRanger,
          crossingManeuver: true,
          afterCrossing: dirsAt,
        },
        { charge, reveal: asRanger && !p.revealed },
      );
      out.push(...ms);
    }
  }
  // Drop charged variants whose destination a smaller charge already reaches.
  const key = (m: Move) => `${m.to}:${m.reveal}:${m.kills.length}`;
  const c0 = new Set(out.filter((m) => m.charge === 0).map(key));
  const c1 = new Set(out.filter((m) => m.charge === 1).map(key));
  const kept = out.filter((m) => m.charge === 0 || (!c0.has(key(m)) && (m.charge === 1 || !c1.has(key(m)))));
  // A hidden Ranger is only uncovered for a move that an ordinary Troop could not make as cheaply
  // (author: seeing it after a plain step forward is a bug).
  const plain = kept.filter((m) => !m.reveal);
  return dedupeByDest(kept.filter((m) => !m.reveal || !plain.some((q) => q.to === m.to && q.charge <= m.charge && q.kills.join() === m.kills.join())));
}

function pigeonMoves(s: GameState, a: Analysis, p: Piece): Move[] {
  const moves: Move[] = [];
  for (const [dc, dr] of ALL_DIRS) {
    let jumped = 0;
    for (let n = 1; ; n++) {
      const t = step(p.pos!, dc, dr, n);
      if (t === null) break;
      if (s.board[t] !== null) {
        jumped++;
        continue;
      }
      if (n < 2 || jumped === 0) continue;
      const allies = neighbours(t)
        .map((x) => at(s, x))
        .filter((q): q is Piece => !!q && q.side === p.side && q.id !== p.id);
      if (allies.length === 0) continue;
      const base: Move = { ...blankMove(p, 'pigeon', t), path: pathTo(p.pos!, dc, dr, n) };
      moves.push(base);
      for (const ally of allies) {
        const ex = expressFor(s, a, p, t, ally, -dc, -dr, n);
        for (const e of ex) moves.push({ ...base, express: e });
      }
    }
  }
  return moves;
}

function pathTo(from: number, dc: number, dr: number, n: number) {
  const out: number[] = [];
  for (let i = 1; i <= n; i++) out.push(step(from, dc, dr, i)!);
  return out;
}

/** Express: the ally repeats the Pigeon's flight in the opposite direction. */
function expressFor(
  s: GameState,
  a: Analysis,
  pigeon: Piece,
  pigeonTo: number,
  ally: Piece,
  dc: number,
  dr: number,
  n: number,
): ExpressPart[] {
  if (a.stunned[ally.id]) return [];
  const from = ally.pos!;
  const to = step(from, dc, dr, n);
  if (to === null) return [];
  // Board as it is after the Pigeon has landed.
  const occ = (t: number) => {
    if (t === pigeon.pos) return null;
    if (t === pigeonTo) return pigeon;
    return at(s, t);
  };
  if ((ally.type === 'L' || (ally.type === 'A' && !advisorUnlocked(s, ally.side))) && !inCastle(ally.side, to)) return [];
  const path = pathTo(from, dc, dr, n);
  const between = path.slice(0, -1).map(occ).filter(Boolean).length;
  const target = occ(to);
  const flyer = ally.type === 'K' || ally.type === 'B';
  const res: ExpressPart[] = [];
  const kill = target && target.side !== ally.side && canKill(s, a, ally, target);

  if (ally.type === 'E') {
    // Elephant keeps its piercing when expressed: up to 2 kills on the path,
    // the last one an enemy, ending exactly on the express destination.
    if (a.tied[ally.id]) {
      if (between === 0 && !target) res.push({ piece: ally.id, from, to, path, kills: [], fire: false });
      return res;
    }
    const kills: number[] = [];
    let lastEnemy = true;
    for (const t of path) {
      const q = occ(t);
      if (!q) continue;
      if (kills.length >= 2 || q === pigeon || (q.type === 'L' && q.side === ally.side)) return res;
      if (q.side !== ally.side && a.invisible[q.id]) return res;
      kills.push(t);
      lastEnemy = q.side !== ally.side;
    }
    if (kills.length === 0 || lastEnemy) res.push({ piece: ally.id, from, to, path, kills, fire: false });
    return res;
  }
  if (ally.type === 'G') {
    if (between === 0 && !target) res.push({ piece: ally.id, from, to, path, kills: [], fire: false });
    if (between === 1 && target && kill && n >= 2) res.push({ piece: ally.id, from, to, path, kills: [to], fire: true });
    return res;
  }
  if (!flyer && between > 0) return [];
  if (!target) res.push({ piece: ally.id, from, to, path, kills: [], fire: false });
  else if (kill) res.push({ piece: ally.id, from, to, path, kills: [to], fire: false });
  return res;
}

export const DEPLOY_ROWS = { B: 4, P: 6, S: 8 } as const;

/** Vacant tiles a piece on the dais may be placed on. */
export function deployTiles(s: GameState, p: Piece): number[] {
  const out: number[] = [];
  for (let t = 0; t < COLS * ROWS; t++) {
    const r = rowOf(t);
    const rel = p.side === 'red' ? r : ROWS - 1 - r; // 0 = own back row
    // Rule book v2: Band on the lower 4 rows, Pigeon the lower 6, Spy the lower 8 (own point of view).
    if (s.board[t] === null && rel < DEPLOY_ROWS[p.type as 'B' | 'P' | 'S']) out.push(t);
  }
  return out;
}

export const deployMove = (p: Piece, to: number): Move => ({ ...blankMove(p, 'deploy', to), from: null });

const deployMoves = (s: GameState, p: Piece): Move[] => deployTiles(s, p).map((t) => deployMove(p, t));

export function movesForPiece(s: GameState, pieceId: number, a: Analysis = analyze(s)): Move[] {
  const p = s.pieces[pieceId];
  if (s.result || s.pending || p.side !== s.turn) return [];
  if (p.zone === 'dais') return deployMoves(s, p);
  if (p.zone !== 'board' || p.pos === null) return [];
  if (a.stunned[p.id]) {
    // A stunned Lord or Advisor may still swap with a partner that is not stunned.
    if (p.type === 'L') return lordMoves(s, a, p).filter((m) => m.kind === 'swap');
    if (p.type === 'A') return advisorSwaps(s, a, p);
    return [];
  }
  switch (p.type) {
    case 'L':
      return lordMoves(s, a, p);
    case 'A':
      return advisorMoves(s, a, p);
    case 'M':
      return marshallMoves(s, a, p);
    case 'C':
      return chariotMoves(s, a, p);
    case 'E':
      return elephantMoves(s, a, p);
    case 'H':
      return horseMoves(s, a, p);
    case 'G':
      return gunMoves(s, a, p);
    case 'K':
      return kiteMoves(s, a, p);
    case 'S':
      return spyMoves(s, a, p);
    case 'B':
      return bandMoves(s, a, p);
    case 'P':
      return pigeonMoves(s, a, p);
    case 'T':
      return soldierMoves(s, a, p);
  }
}

export function legalMoves(s: GameState): Move[] {
  if (s.result || s.pending) return [];
  const a = analyze(s);
  const out: Move[] = [];
  for (const p of s.pieces) {
    if (p.side !== s.turn || p.zone === 'dead') continue;
    out.push(...movesForPiece(s, p.id, a));
  }
  // Rule book v2: no third skip in a row, unless there is nothing else to do.
  if (out.length === 0 || skipAllowed(s)) out.push(skipMove(s));
  return out;
}

/**
 * Tiles of enemy pieces that could kill `side`'s Lord if it were their turn ("check").
 * A hidden Ranger that would have to reveal itself is not counted: the warning must not
 * give it away.
 */
export function lordThreats(s: GameState, side: Side): number[] {
  if (s.result || s.pending) return [];
  const st: GameState = { ...s, turn: other(side) };
  const a = analyze(st, false);
  const isLord = (t: number) => {
    const q = at(st, t);
    return q !== null && q.type === 'L' && q.side === side;
  };
  const out: number[] = [];
  for (const p of st.pieces) {
    if (p.side === side || p.zone !== 'board') continue;
    const hits = movesForPiece(st, p.id, a).some((m) => !m.reveal && (m.kills.some(isLord) || m.express?.kills.some(isLord)));
    if (hits) out.push(p.pos!);
  }
  return out;
}

/** A side may skip at most two of its plies in a row. */
export const MAX_SKIPS_IN_A_ROW = 2;
export function skipAllowed(s: GameState): boolean {
  return (s.skipStreak?.[s.turn] ?? 0) < MAX_SKIPS_IN_A_ROW;
}

export function skipMove(_s?: GameState): Move {
  return {
    kind: 'skip',
    piece: -1,
    from: null,
    to: -1,
    path: [],
    kills: [],
    charge: 0,
    reveal: false,
    canMorph: false,
  };
}

