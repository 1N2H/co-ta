import { checkResult, letterOf, resolveSurrounds, type ApplyEvents } from './apply';
import { LIVES, cloneState, inCastle, other, rankOf, tileName } from './board';
import { advisorUnlocked } from './rules';
import type { GameState, Move, Piece, PieceType, Placement, SacrificeMode, Side } from './types';

/**
 * Sacrifice (rule book): a side that still has its Kite and/or Pigeon alive
 * (deployed or on the dais) and fewer than 10 living pieces in all may sacrifice
 * the Kite and/or Pigeon, plus any other pieces, to bring back dead pieces.
 * Lives: soldier 1, officer 2, commander 3; lives resurrected = sacrificed - 1.
 * The opponent first chooses either WHICH dead pieces return or WHERE they go;
 * the sacrificing player then makes the other choice, and the ply ends.
 * The types sacrificed cannot be among the types resurrected.
 *
 * Interpretation (see docs/cau-hoi-luat.md): the pieces returned must add up to
 * the largest total that can be reached without exceeding the allowance, so the
 * choosing side cannot shortchange the other.
 */

export const livesOf = (t: PieceType) => LIVES[rankOf(t)];

const alive = (p: Piece) => p.zone === 'board' || p.zone === 'dais';

/** Allowed with a Kite or Pigeon alive and fewer than 10 living pieces in all (author-confirmed). */
export const SACRIFICE_MAX_ALIVE = 10;

export function sacrificeEligible(s: GameState, side: Side): boolean {
  if (s.result || s.pending || s.turn !== side) return false;
  // The basic (beginner) variant has a Kite but no sacrifice (author).
  if (s.variant === 'beginner') return false;
  const mine = s.pieces.filter((p) => p.side === side && alive(p));
  return mine.some((p) => p.type === 'K' || p.type === 'P') && mine.length < SACRIFICE_MAX_ALIVE;
}

/** Own living pieces that may be offered (the Lord never). */
export function sacrificeable(s: GameState, side: Side): Piece[] {
  return s.pieces.filter((p) => p.side === side && alive(p) && p.type !== 'L');
}

/** Dead pieces of `side` that may come back, given the sacrificed types. */
export function resurrectPool(s: GameState, side: Side, sacrificedTypes: PieceType[]): Piece[] {
  return s.pieces.filter(
    (p) => p.zone === 'dead' && (p.diedAs ?? p.side) === side && p.type !== 'L' && !sacrificedTypes.includes(p.type),
  );
}

/** Largest sum of lives <= target reachable with at most maxCount pieces of the pool. */
export function bestLives(pool: Piece[], target: number, maxCount = Infinity): number {
  const cap = Math.min(maxCount, pool.length);
  // reach[c][v]: can pick c pieces with total v
  const reach: boolean[][] = Array.from({ length: cap + 1 }, () => new Array(target + 1).fill(false));
  reach[0][0] = true;
  for (const p of pool) {
    const w = livesOf(p.type);
    for (let c = cap - 1; c >= 0; c--) {
      for (let v = target - w; v >= 0; v--) if (reach[c][v]) reach[c + 1][v + w] = true;
    }
  }
  for (let v = target; v >= 0; v--) for (let c = 0; c <= cap; c++) if (reach[c][v]) return v;
  return 0;
}

const typesOf = (s: GameState, ids: number[]) => ids.map((id) => s.pieces[id].type);

/** Returns an error key, or null when the offered pieces can start a sacrifice. */
export function checkOffer(s: GameState, ids: number[]): string | null {
  const side = s.turn;
  if (!sacrificeEligible(s, side)) return 'not-eligible';
  const ok = new Set(sacrificeable(s, side).map((p) => p.id));
  if (ids.length === 0 || new Set(ids).size !== ids.length || ids.some((id) => !ok.has(id))) return 'bad-piece';
  if (!ids.some((id) => ['K', 'P'].includes(s.pieces[id].type))) return 'need-kite-or-pigeon';
  const lives = ids.reduce((a, id) => a + livesOf(s.pieces[id].type), 0);
  const pool = resurrectPool(s, side, typesOf(s, ids));
  if (bestLives(pool, lives - 1) === 0) return 'nothing-to-resurrect';
  return null;
}

export function startSacrifice(prev: GameState, ids: number[]): GameState {
  const err = checkOffer(prev, ids);
  if (err) throw new Error(err);
  const s = cloneState(prev);
  for (const id of ids) {
    const p = s.pieces[id];
    if (p.pos !== null) s.board[p.pos] = null;
    p.pos = null;
    p.zone = 'dead';
    p.diedAs = p.side;
    p.diedAt = s.ply;
  }
  const lives = ids.reduce((a, id) => a + livesOf(s.pieces[id].type), 0);
  s.pending = { side: s.turn, sacrificed: ids.slice(), lives, target: lives - 1, stage: 'opponent', mode: null, pieces: [], tiles: [], placed: [], goal: 0 };
  return s;
}

/** Dead pieces that may still come back in this sacrifice. */
export function pendingPool(s: GameState): Piece[] {
  const p = s.pending!;
  return resurrectPool(s, p.side, typesOf(s, p.sacrificed));
}

/**
 * An Advisor may come back outside its castle only if it has already met the
 * condition for leaving it (author-confirmed). The condition is judged with
 * the pieces being resurrected counted as alive again.
 */
export function placementAllowed(s: GameState, piece: number, tile: number, placements: Placement[] = []): boolean {
  const pend = s.pending;
  if (!pend || s.board[tile] !== null) return false;
  if (s.pieces[piece].type !== 'A' || inCastle(pend.side, tile)) return true;
  // Mode 'pieces': all the chosen pieces come back together, whichever is put down first.
  const back = new Set([...placements.map((x) => x.piece), piece, ...pend.pieces]);
  const after = { ...s, pieces: s.pieces.map((p) => (back.has(p.id) ? { ...p, zone: 'board' as const } : p)) };
  return advisorUnlocked(after, pend.side);
}

/** How many lives must come back (for the given number of tiles, in 'tiles' mode). */
export function requiredLives(s: GameState, maxCount = Infinity): number {
  return bestLives(pendingPool(s), s.pending!.target, maxCount);
}

export const vacantTiles = (s: GameState) => s.board.flatMap((v, t) => (v === null ? [t] : []));

const sumLives = (s: GameState, ids: number[]) => ids.reduce((a, id) => a + livesOf(s.pieces[id].type), 0);

function checkPieces(s: GameState, ids: number[], maxCount = Infinity): string | null {
  const pool = new Set(pendingPool(s).map((p) => p.id));
  if (ids.length === 0 || new Set(ids).size !== ids.length || ids.some((id) => !pool.has(id))) return 'bad-piece';
  if (ids.length > maxCount) return 'too-many';
  if (sumLives(s, ids) !== requiredLives(s, maxCount)) return 'wrong-total';
  return null;
}

/** Opponent's first choice: which dead pieces come back. */
export function chooseResurrected(prev: GameState, ids: number[]): GameState {
  const pend = prev.pending;
  if (!pend || pend.stage !== 'opponent') throw new Error('not-choosing');
  const err = checkPieces(prev, ids);
  if (err) throw new Error(err);
  const s = cloneState(prev);
  s.pending = { ...s.pending!, stage: 'player', mode: 'pieces', pieces: ids.slice() };
  return s;
}

// ---------------------------------------------------------------------------
// Mode 'tiles' (author-confirmed): the two sides take turns. The opponent picks
// one vacant tile, the sacrificing player puts one piece on it, and so on until
// the lives are used. The total must still be the best reachable one, so each
// piece offered keeps that total reachable.
// ---------------------------------------------------------------------------

const livedSum = (s: GameState, placed: Placement[]) => placed.reduce((a, x) => a + livesOf(s.pieces[x.piece].type), 0);

/** Lives still to bring back in mode 'tiles'. */
export function livesLeft(s: GameState): number {
  const p = s.pending!;
  const goal = p.mode === 'tiles' ? p.goal : requiredLives(s);
  return goal - livedSum(s, p.placed);
}

/** Pieces the sacrificing player may put on `tile` now. */
export function piecesForTile(s: GameState, tile: number): Piece[] {
  const left = livesLeft(s);
  const pool = pendingPool(s);
  return pool.filter((p) => {
    const w = livesOf(p.type);
    if (w > left || !placementAllowed(s, p.id, tile, s.pending!.placed)) return false;
    // Taking this piece must keep the best total reachable.
    return w + bestLives(pool.filter((q) => q.id !== p.id), left - w) === left;
  });
}

/** Vacant tiles the opponent may choose now (some piece must be able to go there). */
export function tileChoices(s: GameState): number[] {
  return vacantTiles(s).filter((t) => tileOpen(s, t) && piecesForTile(s, t).length > 0);
}

/** Rule book v2: the choosing opponent may not pick tiles in its own castle. */
function tileOpen(s: GameState, tile: number): boolean {
  return !inCastle(other(s.pending!.side), tile);
}

/** Opponent: pick the next tile (this also chooses mode 'tiles' on the first pick). */
export function chooseTile(prev: GameState, tile: number): GameState {
  const pend = prev.pending;
  if (!pend || pend.stage !== 'opponent' || pend.mode === 'pieces') throw new Error('not-choosing');
  const s = cloneState(prev);
  const p = s.pending!;
  if (p.mode !== 'tiles') {
    p.mode = 'tiles';
    p.goal = requiredLives(s);
  }
  if (prev.board[tile] !== null || !tileOpen(s, tile) || piecesForTile(s, tile).length === 0) throw new Error('bad-tile');
  p.tiles.push(tile);
  p.stage = 'player';
  return s;
}

/** Sacrificing player: put a piece on the tile the opponent just picked. */
export function placeOnTile(prev: GameState, piece: number): GameState {
  const pend = prev.pending;
  if (!pend || pend.stage !== 'player' || pend.mode !== 'tiles') throw new Error('not-placing');
  const tile = pend.tiles[pend.tiles.length - 1];
  if (!piecesForTile(prev, tile).some((p) => p.id === piece)) throw new Error('bad-piece');
  const s = cloneState(prev);
  revive(s, piece, tile, pend.side);
  const p = s.pending!;
  p.placed.push({ piece, tile });
  // More lives to bring back and somewhere to put them: the opponent picks again.
  if (livesLeft(s) > 0 && tileChoices(s).length > 0) {
    p.stage = 'opponent';
    return s;
  }
  return finishSacrifice(s, prev, p.placed);
}

function revive(s: GameState, piece: number, tile: number, side: Side) {
  const p = s.pieces[piece];
  p.zone = 'board';
  p.pos = tile;
  p.side = side;
  p.stunUntil = 0;
  p.veteran = false;
  if (p.ranger) p.revealed = true;
  delete p.diedAs;
  delete p.diedAt;
  s.board[tile] = p.id;
}

export function checkPlacements(s: GameState, placements: Placement[]): string | null {
  const pend = s.pending;
  if (!pend || pend.stage !== 'player') return 'not-placing';
  const pieces = placements.map((x) => x.piece);
  const tiles = placements.map((x) => x.tile);
  if (new Set(tiles).size !== tiles.length || new Set(pieces).size !== pieces.length) return 'duplicate';
  if (tiles.some((t) => s.board[t] !== null)) return 'bad-tile';
  if (placements.some((x) => !placementAllowed(s, x.piece, x.tile, placements))) return 'advisor-castle';
  if (pend.mode !== 'pieces') return 'not-placing';
  const want = new Set(pend.pieces);
  if (pieces.length !== want.size || pieces.some((id) => !want.has(id))) return 'incomplete';
  return null;
}

/** Mode 'pieces': the sacrificing player places all the chosen pieces; ends the ply. */
export function completeSacrifice(prev: GameState, placements: Placement[]): GameState {
  const err = checkPlacements(prev, placements);
  if (err) throw new Error(err);
  const pend = prev.pending!;
  const s = cloneState(prev);
  for (const { piece, tile } of placements) revive(s, piece, tile, pend.side);
  return finishSacrifice(s, prev, placements);
}

/** Close the sacrifice: surrounds, result, notation; the ply ends. */
function finishSacrifice(s: GameState, prev: GameState, placements: Placement[]): GameState {
  const pend = prev.pending!;
  const ev: ApplyEvents = { killed: [], stunned: [], captured: [], destroyed: [] };
  s.pending = null;
  s.consecutiveSkips = 0;
  s.skipStreak![pend.side] = 0;
  resolveSurrounds(s, ev);
  checkResult(s, pend.side);

  const mode: SacrificeMode = pend.mode!;
  const move: Move = {
    kind: 'sacrifice',
    piece: -1,
    from: null,
    to: placements[0]?.tile ?? -1,
    path: [],
    kills: [],
    charge: 0,
    reveal: false,
    canMorph: false,
    sacrifice: { sacrificed: pend.sacrificed.slice(), mode, placements: placements.slice(), ...(mode === 'tiles' ? { tiles: pend.tiles.slice() } : {}) },
  };
  const offered = pend.sacrificed.map((id) => letterOf(prev.pieces[id])).join('');
  const back = placements.map(({ piece, tile }) => `${letterOf(s.pieces[piece])}${tileName(tile)}`).join('-');
  // A piece may come back into a surround, or complete one.
  const where = (id: number) => tileName((placements.find((x) => x.piece === id)?.tile ?? prev.pieces[id].pos)!);
  const marks = ev.captured.map((id) => `[${where(id)}]`).join('') + ev.destroyed.map((id) => `{${where(id)}}`).join('');
  const san = `${offered}${mode === 'tiles' ? '\\' : '/'}${back}${marks}`;
  s.history.push({ ply: s.ply, side: pend.side, move, san });
  s.ply++;
  s.turn = other(pend.side);
  return s;
}

/**
 * Bot helper for the opponent's choice: return the pieces that reach the
 * required total with the least material value (so the bot gives back as
 * little strength as the rules allow).
 */
export function cheapestResurrection(s: GameState, value: (t: PieceType) => number): number[] {
  const pool = pendingPool(s);
  const need = requiredLives(s);
  // dp[v] = [cost, ids]
  const dp: ([number, number[]] | null)[] = new Array(need + 1).fill(null);
  dp[0] = [0, []];
  for (const p of pool) {
    const w = livesOf(p.type);
    for (let v = need - w; v >= 0; v--) {
      const cur = dp[v];
      if (!cur) continue;
      const cand: [number, number[]] = [cur[0] + value(p.type), [...cur[1], p.id]];
      const prev = dp[v + w];
      if (!prev || cand[0] < prev[0]) dp[v + w] = cand;
    }
  }
  return dp[need]?.[1] ?? [];
}
