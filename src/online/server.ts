// Pure game service used by Cloud Functions: no Firestore here, so it can be unit-tested.

import {
  RANGER_COUNT,
  TROOP_COLS,
  applyMove,
  chooseResurrected,
  chooseTile,
  completeSacrifice,
  livesOf,
  pendingPool,
  requiredLives,
  forfeitCharges,
  initialState,
  legalMoves,
  movesForPiece,
  other,
  piecesForTile,
  placeOnTile,
  placementAllowed,
  tileChoices,
  resign,
  skipMove,
  startSacrifice,
  vacantTiles,
  type GameResult,
  type GameState,
  type PieceType,
  type Placement,
  type Side,
} from '../engine';
import { glicko2, type Rating } from './glicko';
import {
  DRAW_WAIT,
  actorOf,
  decodeState,
  encodeState,
  moveKey,
  moveLimitMs,
  publicView,
  sameKey,
  type Action,
  type ClockPreset,
  type ClockState,
  type MoveKey,
  type PlayerInfo,
  type PrivateGame,
  type PublicGame,
  type SecretDoc,
} from './protocol';

export class GameError extends Error {
  code: string;
  constructor(code: string) {
    super(code);
    this.code = code;
  }
}


export interface Docs {
  pub: PublicGame;
  priv: PrivateGame;
}

/** An invitation nobody accepts, and a game whose players do not pick their Rangers, are removed after this long. */
export const ROOM_MS = 7 * 86_400_000;
export const SETUP_MS = 86_400_000;

/** A game that has not started may be called off by anyone in it. */
export function canCancel(pub: PublicGame, uid: string): boolean {
  return (pub.status === 'waiting' || pub.status === 'setup') && sideOf(pub, uid) !== null;
}

export function newGame(host: PlayerInfo, preset: ClockPreset, rated: boolean, now: number): Docs {
  const state = initialState();
  const ms = preset.clock.kind === 'match' ? preset.clock.minutes * 60_000 : 0;
  return {
    pub: {
      status: 'waiting',
      players: { red: host },
      uids: [host.uid],
      ready: [],
      rated,
      clock: { config: preset.clock, remaining: { red: ms, green: ms }, turnStartedAt: now },
      state: encodeState(publicView(state)),
      deadline: now + ROOM_MS,
      version: 0,
      result: null,
      createdAt: now,
      updatedAt: now,
    },
    priv: { state: encodeState(state), rangers: {} },
  };
}

/** Second player arrives; sides are drawn at random. */
export function joinGame(d: Docs, joiner: PlayerInfo, now: number, rand: () => number = Math.random): Docs {
  const { pub } = d;
  if (pub.status !== 'waiting') throw new GameError('not-open');
  const host = pub.players.red!;
  if (host.uid === joiner.uid) throw new GameError('own-game');
  const hostRed = rand() < 0.5;
  return {
    pub: {
      ...pub,
      status: 'setup',
      players: hostRed ? { red: host, green: joiner } : { red: joiner, green: host },
      uids: [host.uid, joiner.uid],
      deadline: now + SETUP_MS,
      version: pub.version + 1,
      updatedAt: now,
    },
    priv: d.priv,
  };
}

/**
 * After a finished game a player asks for another one. Once both have, the new game is
 * returned: same clock and rating terms, sides swapped, straight to choosing Rangers.
 */
export function askRematch(pub: PublicGame, uid: string, now: number): { rematch: Side[]; game: Docs | null } {
  const side = sideOf(pub, uid);
  if (!side) throw new GameError('not-player');
  if (pub.status !== 'finished') throw new GameError('not-finished');
  const rematch = [...new Set([...(pub.rematch ?? []), side])];
  if (rematch.length < 2) return { rematch, game: null };
  const fresh = newGame(pub.players.green!, { id: '', clock: pub.clock.config }, pub.rated, now);
  return { rematch, game: joinGame(fresh, pub.players.red!, now, () => 0) };
}

export function sideOf(pub: PublicGame, uid: string): Side | null {
  if (pub.players.red?.uid === uid) return 'red';
  if (pub.players.green?.uid === uid) return 'green';
  return null;
}

/** A player secretly picks the Troops (by column) that are Rangers: 2 for Red, 3 for Green. */
export function setRangers(d: Docs, uid: string, cols: number[], now: number): Docs & { secret: SecretDoc } {
  const { pub, priv } = d;
  if (pub.status !== 'setup') throw new GameError('not-setup');
  const side = sideOf(pub, uid);
  if (!side) throw new GameError('not-player');
  if (pub.ready.includes(side)) throw new GameError('already-ready');
  if (cols.length !== RANGER_COUNT[side] || new Set(cols).size !== cols.length || !cols.every((c) => TROOP_COLS.includes(c))) throw new GameError('bad-rangers');

  const rangers = { ...priv.rangers, [side]: cols.slice() };
  const ready = [...pub.ready, side];
  // Piece ids do not depend on the Ranger choice, so the secret is known now.
  const probe = initialState({ rangers: { red: rangers.red ?? [], green: rangers.green ?? [] } });
  const rangerIds = probe.pieces.filter((p) => p.side === side && p.ranger).map((p) => p.id);
  const secret: SecretDoc = { side, rangerIds };

  if (ready.length < 2) {
    return { pub: { ...pub, ready, version: pub.version + 1, updatedAt: now }, priv: { ...priv, rangers }, secret };
  }
  const state = initialState({ rangers: { red: rangers.red!, green: rangers.green! } });
  return {
    pub: {
      ...pub,
      ready,
      status: 'active',
      state: encodeState(publicView(state)),
      clock: { ...pub.clock, turnStartedAt: now },
      deadline: deadlineOf({ ...pub.clock, turnStartedAt: now }, 'red'),
      version: pub.version + 1,
      updatedAt: now,
    },
    priv: { state: encodeState(state), rangers },
    secret,
  };
}

/**
 * Each side's hidden Rangers (piece ids). A captured hidden Ranger changes owner
 * and stays hidden, so the secret moves to the capturer.
 */
export function secretsOf(state: GameState): Record<Side, number[]> {
  const out: Record<Side, number[]> = { red: [], green: [] };
  for (const p of state.pieces) if (p.ranger && !p.revealed && p.zone !== 'dead') out[p.side].push(p.id);
  return out;
}

export { actorOf };

const pick = <T,>(xs: T[], rand: () => number): T => xs[Math.floor(rand() * xs.length)];

/** Random pieces (from the dead) worth exactly the lives due: the "random, but legal" choice. */
function randomResurrection(s: GameState, rand: () => number): number[] {
  const need = requiredLives(s);
  const pool = pendingPool(s);
  for (let attempt = 0; attempt < 200; attempt++) {
    const order = [...pool].sort(() => rand() - 0.5);
    const chosen: number[] = [];
    let sum = 0;
    for (const p of order) {
      const l = livesOf(p.type);
      if (sum + l <= need) {
        chosen.push(p.id);
        sum += l;
      }
    }
    if (sum === need) return chosen;
  }
  throw new GameError('illegal');
}

/** One sacrifice decision made by the app, at random within the rules (both sides out of time). */
function randomSacrificeStep(s: GameState, rand: () => number): GameState {
  const p = s.pending!;
  if (p.stage === 'opponent') {
    const tiles = tileChoices(s);
    // Either option is legal; in tiles mode keep going with tiles.
    if (p.mode === 'tiles' || (p.mode === null && tiles.length > 0 && rand() < 0.5)) return chooseTile(s, pick(tiles, rand));
    return chooseResurrected(s, randomResurrection(s, rand));
  }
  if (p.mode === 'tiles') return placeOnTile(s, pick(piecesForTile(s, p.tiles[p.tiles.length - 1]), rand).id);
  const placements: Placement[] = [];
  for (const piece of p.pieces) {
    const free = vacantTiles(s).filter((t) => !placements.some((x) => x.tile === t) && placementAllowed(s, piece, t, placements));
    placements.push({ piece, tile: pick(free, rand) });
  }
  return completeSacrifice(s, placements);
}

/**
 * Per-move clock bookkeeping after `actor` finished a decision that took `used` ms.
 * A sacrificing side works within its own ply. The opponent, when it has to choose,
 * first spends the time it had left over from its previous ply, then borrows from
 * its next ply (author: 4.5 s spare + 10 s; using 7.1 s leaves 7.4 s for the next ply).
 */
function turnBook(clock: ClockState, before: GameState, after: GameState, actor: Side, used: number, L: number) {
  const bank = { red: clock.bank?.red ?? 0, green: clock.bank?.green ?? 0 };
  const debt = { red: clock.debt?.red ?? 0, green: clock.debt?.green ?? 0 };
  let plyLeft = clock.plyLeft ?? 0;
  const lim = clock.limit ?? L;
  const owner = !before.pending || before.pending.side === actor;
  if (owner) {
    const rem = Math.max(0, lim - used);
    if (after.pending && !after.result) plyLeft = rem;
    else {
      bank[actor] = rem;
      plyLeft = 0;
    }
  } else {
    const fromBank = Math.min(used, bank[actor]);
    bank[actor] -= fromBank;
    debt[actor] = Math.min(L, debt[actor] + used - fromBank);
  }
  if (!after.pending) clock.takeover = null;
  const next = actorOf(after, clock.takeover);
  let limit: number;
  if (after.pending) limit = next === after.pending.side ? plyLeft : bank[next] + L - debt[next];
  else {
    // A new ply: it starts short by whatever was borrowed from it.
    limit = Math.max(0, L - debt[next]);
    debt[next] = 0;
    bank[next] = 0;
  }
  Object.assign(clock, { bank, debt, plyLeft, limit });
}

/** When the side to decide runs out of time (server ms). */
function deadlineOf(clock: ClockState, actor: Side): number {
  const cfg = clock.config;
  if (cfg.kind === 'match') return clock.turnStartedAt + clock.remaining[actor];
  return clock.turnStartedAt + (cfg.kind === 'turn' ? (clock.limit ?? moveLimitMs(cfg)!) : moveLimitMs(cfg)!);
}

function finish(pub: PublicGame, result: GameResult): PublicGame {
  return { ...pub, status: 'finished', result };
}

const isInt = (v: unknown, min: number, max: number): v is number => typeof v === 'number' && Number.isInteger(v) && v >= min && v <= max;
const isPiece = (v: unknown): v is number => isInt(v, 0, 99);
const isTile = (v: unknown): v is number => isInt(v, 0, 89);
/** What an Advisor may turn into. */
const MORPHS: PieceType[] = ['M', 'S', 'B', 'P', 'E', 'K', 'H', 'G', 'C', 'T'];

/**
 * Whatever a client sends, reduced to a well-formed action. The types only hold for our own
 * app: anybody can call the server with other values (a negative charge would add charges).
 */
export function readAction(raw: unknown): Action {
  const bad = () => new GameError('bad-action');
  if (typeof raw !== 'object' || raw === null) throw bad();
  const a = raw as Record<string, unknown>;
  const pieces = (v: unknown): number[] => {
    if (!Array.isArray(v) || v.length > 48 || !v.every(isPiece)) throw bad();
    return v.slice();
  };
  switch (a.type) {
    case 'skip':
    case 'resign':
    case 'claimTimeout':
    case 'offerDraw':
      return { type: a.type };
    case 'answerDraw':
      return { type: 'answerDraw', accept: a.accept === true };
    case 'forfeit':
      if (a.charge !== 1 && a.charge !== 3) throw bad();
      return { type: 'forfeit', charge: a.charge };
    case 'sacStart':
    case 'sacPieces':
      return { type: a.type, ids: pieces(a.ids) };
    case 'sacTile':
      if (!isTile(a.tile)) throw bad();
      return { type: 'sacTile', tile: a.tile };
    case 'sacPlace':
      if (!isPiece(a.piece)) throw bad();
      return { type: 'sacPlace', piece: a.piece };
    case 'sacComplete': {
      if (!Array.isArray(a.placements) || a.placements.length > 48) throw bad();
      const placements = a.placements.map((x: unknown) => {
        const { piece, tile } = (x ?? {}) as Record<string, unknown>;
        if (!isPiece(piece) || !isTile(tile)) throw bad();
        return { piece, tile };
      });
      return { type: 'sacComplete', placements };
    }
    case 'move': {
      // The key is only ever compared with the legal moves, never used itself.
      const key = a.key as MoveKey | null | undefined;
      if (typeof key !== 'object' || key === null || !isPiece(key.piece)) throw bad();
      const morph = MORPHS.find((m) => m === a.morph);
      return { type: 'move', key, ...(morph ? { morph } : {}) };
    }
    default:
      throw bad();
  }
}

export interface ActResult extends Docs {
  finished: boolean;
}

export function act(d: Docs, uid: string, raw: Action, now: number, rand: () => number = Math.random): ActResult {
  const action = readAction(raw);
  let { pub } = d;
  if (pub.status !== 'active') throw new GameError('not-active');
  const side = sideOf(pub, uid);
  if (!side) throw new GameError('not-player');
  let s = decodeState(d.priv.state);
  if (s.result) throw new GameError('finished');
  const ply0 = s.ply;

  const clock = { ...pub.clock, remaining: { ...pub.clock.remaining } };
  const cfg = clock.config;
  const actor = actorOf(s, clock.takeover);
  const elapsed = Math.max(0, now - clock.turnStartedAt);
  const limitNow = cfg.kind === 'turn' ? (clock.limit ?? moveLimitMs(cfg)!) : moveLimitMs(cfg);
  const out = (state: GameState, p: PublicGame): ActResult => {
    // Playing on instead of answering declines a draw offer.
    const lapsed = !!state.result || (p.drawOffer === other(actor) && state.ply > ply0);
    const next: PublicGame = {
      ...p,
      ...(p.drawOffer && lapsed ? { drawOffer: null } : {}),
      clock,
      // A finished game is public in full (Rangers included) so it can be replayed.
      state: encodeState(state.result ? state : publicView(state)),
      version: pub.version + 1,
      updatedAt: now,
    };
    next.deadline = state.result ? null : deadlineOf(clock, actorOf(state, clock.takeover));
    const done = state.result ? finish(next, state.result) : next;
    return { pub: done, priv: { ...d.priv, state: encodeState(state) }, finished: !!state.result };
  };

  if (action.type === 'resign') {
    return out(resign(s, side), pub);
  }

  if (action.type === 'offerDraw') {
    if (pub.drawOffer === other(side)) return out({ ...s, result: { winner: null, reason: 'agreement' } }, pub);
    const last = pub.drawAsked?.[side];
    if (pub.drawOffer === side || (last !== undefined && s.ply - last < DRAW_WAIT)) throw new GameError('draw-wait');
    // The position is unchanged, so the version stays too: a move being sent right now is still good.
    return { pub: { ...pub, drawOffer: side, drawAsked: { ...pub.drawAsked, [side]: s.ply }, updatedAt: now }, priv: d.priv, finished: false };
  }
  if (action.type === 'answerDraw') {
    if (pub.drawOffer !== other(side)) throw new GameError('no-draw-offer');
    if (action.accept) return out({ ...s, result: { winner: null, reason: 'agreement' } }, pub);
    return { pub: { ...pub, drawOffer: null, updatedAt: now }, priv: d.priv, finished: false };
  }

  if (action.type === 'claimTimeout') {
    if (cfg.kind === 'match') {
      if (clock.remaining[actor] - elapsed > 0) throw new GameError('not-timeout');
      clock.remaining[actor] = 0;
      return out({ ...s, result: { winner: other(actor), reason: 'timeout' } }, pub);
    }
    if (elapsed <= limitNow!) throw new GameError('not-timeout');
    // Correspondence: running out of days loses the game.
    if (cfg.kind === 'corr') return out({ ...s, result: { winner: other(actor), reason: 'timeout' } }, pub);
    // Per-move clock. Outside a sacrifice, a player who cannot move in time skips the ply.
    // In a sacrifice (author): what was chosen stays, the side with time left makes the
    // remaining choices, and if it runs out too the app finishes at random within the rules.
    const before = s;
    if (!s.pending) s = applyMove(s, skipMove()).state;
    else if (!clock.takeover) clock.takeover = other(actor);
    else while (s.pending && !s.result) s = randomSacrificeStep(s, rand);
    turnBook(clock, before, s, actor, limitNow!, moveLimitMs(cfg)!);
    clock.turnStartedAt = now;
    return out(s, pub);
  }

  if (side !== actor) throw new GameError('not-your-turn');

  // Charge the time used so far.
  if (cfg.kind === 'match') {
    clock.remaining[actor] -= elapsed;
    if (clock.remaining[actor] <= 0) {
      clock.remaining[actor] = 0;
      return out({ ...s, result: { winner: other(actor), reason: 'timeout' } }, pub);
    }
    clock.turnStartedAt = now;
  } else if (elapsed > limitNow! + 1500) {
    throw new GameError('timeout');
  }
  const before = s;

  try {
    switch (action.type) {
      case 'move': {
        const m = movesForPiece(s, action.key.piece).find((x) => sameKey(action.key, moveKey(x)));
        if (!m) throw new GameError('illegal');
        const morph = m.canMorph ? action.morph : undefined;
        s = applyMove(s, m, morph ? { morph } : {}).state;
        break;
      }
      case 'skip':
        if (s.pending || !legalMoves(s).some((m) => m.kind === 'skip')) throw new GameError('illegal');
        s = applyMove(s, skipMove()).state;
        break;
      case 'forfeit':
        if (s.pending || s.charges[side] < action.charge) throw new GameError('illegal');
        s = forfeitCharges(s, action.charge);
        break;
      case 'sacStart':
        s = startSacrifice(s, action.ids);
        break;
      case 'sacPieces':
        s = chooseResurrected(s, action.ids);
        break;
      case 'sacTile':
        s = chooseTile(s, action.tile);
        break;
      case 'sacPlace':
        s = placeOnTile(s, action.piece);
        break;
      case 'sacComplete':
        s = completeSacrifice(s, action.placements);
        break;
      default:
        throw new GameError('bad-action');
    }
  } catch (e) {
    if (e instanceof GameError) throw e;
    throw new GameError('illegal');
  }

  if (cfg.kind === 'turn') {
    // Every completed decision (a ply, or one sacrifice step) starts the next timer.
    if (action.type !== 'forfeit' && !s.result) {
      turnBook(clock, before, s, actor, elapsed, moveLimitMs(cfg)!);
      clock.turnStartedAt = now;
    }
    return out(s, pub);
  }
  const nextActor = s.result ? actor : actorOf(s, clock.takeover);
  if (nextActor !== actor) {
    // A ply (or a sacrifice step) was completed: the other side's timer starts.
    if (cfg.kind === 'match' && s.turn !== side && !s.pending) clock.remaining[side] += cfg.increment * 1000;
    clock.turnStartedAt = now;
  }
  return out(s, pub);
}

// ---------------------------------------------------------------------------
// Ratings
// ---------------------------------------------------------------------------

/** Glicko-2 for both players; `multiplier` scales the rating change (challenges count double). */
export function ratingUpdate(red: Rating, green: Rating, result: GameResult, multiplier = 1): { red: Rating; green: Rating } {
  const score = result.winner === 'red' ? 1 : result.winner === 'green' ? 0 : 0.5;
  const r = glicko2(red, green, score);
  const g = glicko2(green, red, 1 - score);
  const scale = (before: Rating, after: Rating): Rating => ({
    ...after,
    rating: Math.round((before.rating + (after.rating - before.rating) * multiplier) * 10) / 10,
  });
  return { red: scale(red, r), green: scale(green, g) };
}
