// Pure game service used by Cloud Functions: no Firestore here, so it can be unit-tested.

import {
  applyMove,
  cheapestResurrection,
  checkPlacements,
  chooseResurrected,
  chooseTiles,
  completeSacrifice,
  forfeitCharges,
  initialState,
  livesOf,
  movesForPiece,
  other,
  pendingPool,
  placementAllowed,
  requiredLives,
  resign,
  skipMove,
  startSacrifice,
  vacantTiles,
  type GameResult,
  type GameState,
  type Placement,
  type Side,
} from '../engine';
import { glicko2, type Rating } from './glicko';
import {
  decodeState,
  encodeState,
  moveKey,
  moveLimitMs,
  publicView,
  sameKey,
  type Action,
  type ClockPreset,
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

const TROOP_COLS = [0, 2, 3, 4, 5, 6, 8];

export interface Docs {
  pub: PublicGame;
  priv: PrivateGame;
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
      version: pub.version + 1,
      updatedAt: now,
    },
    priv: d.priv,
  };
}

export function sideOf(pub: PublicGame, uid: string): Side | null {
  if (pub.players.red?.uid === uid) return 'red';
  if (pub.players.green?.uid === uid) return 'green';
  return null;
}

/** A player secretly picks the two Troops (by column) that are Rangers. */
export function setRangers(d: Docs, uid: string, cols: number[], now: number): Docs & { secret: SecretDoc } {
  const { pub, priv } = d;
  if (pub.status !== 'setup') throw new GameError('not-setup');
  const side = sideOf(pub, uid);
  if (!side) throw new GameError('not-player');
  if (pub.ready.includes(side)) throw new GameError('already-ready');
  if (cols.length !== 2 || cols[0] === cols[1] || !cols.every((c) => TROOP_COLS.includes(c))) throw new GameError('bad-rangers');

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
      deadline: pub.clock.config.kind === 'corr' ? now + moveLimitMs(pub.clock.config)! : null,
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

/** Whose decision it is: during a sacrifice the opponent chooses first. */
export function actorOf(s: GameState): Side {
  if (s.pending) return s.pending.stage === 'opponent' ? other(s.pending.side) : s.pending.side;
  return s.turn;
}

/** Fill in an expired sacrifice decision automatically. */
function autoSacrifice(s: GameState): GameState {
  const p = s.pending!;
  if (p.stage === 'opponent') return chooseResurrected(s, cheapestResurrection(s, () => 1));
  // Player stage: place pieces on the first tiles that are allowed.
  const pieces = p.mode === 'pieces' ? p.pieces : pickForTiles(s);
  const tiles = p.mode === 'tiles' ? p.tiles : vacantTiles(s);
  const placements: Placement[] = [];
  for (const piece of pieces) {
    const tile = tiles.find((t) => !placements.some((x) => x.tile === t) && placementAllowed(s, piece, t, placements));
    if (tile !== undefined) placements.push({ piece, tile });
  }
  return checkPlacements(s, placements) === null ? completeSacrifice(s, placements) : { ...s, pending: null, turn: other(p.side), ply: s.ply + 1 };
}

function pickForTiles(s: GameState): number[] {
  const p = s.pending!;
  const need = requiredLives(s, p.tiles.length);
  const pool = pendingPool(s);
  // Any valid set will do for an automatic choice.
  for (let mask = 1; mask < 1 << Math.min(pool.length, 12); mask++) {
    const ids = pool.filter((_, i) => mask & (1 << i));
    if (ids.length > p.tiles.length) continue;
    if (ids.reduce((a, q) => a + livesOf(q.type), 0) === need) return ids.map((q) => q.id);
  }
  return [];
}

function finish(pub: PublicGame, result: GameResult): PublicGame {
  return { ...pub, status: 'finished', result };
}

export interface ActResult extends Docs {
  finished: boolean;
}

export function act(d: Docs, uid: string, action: Action, now: number): ActResult {
  let { pub } = d;
  if (pub.status !== 'active') throw new GameError('not-active');
  const side = sideOf(pub, uid);
  if (!side) throw new GameError('not-player');
  let s = decodeState(d.priv.state);
  if (s.result) throw new GameError('finished');

  const clock = { ...pub.clock, remaining: { ...pub.clock.remaining } };
  const cfg = clock.config;
  const actor = actorOf(s);
  const elapsed = Math.max(0, now - clock.turnStartedAt);
  const out = (state: GameState, p: PublicGame): ActResult => {
    const next: PublicGame = {
      ...p,
      clock,
      // A finished game is public in full (Rangers included) so it can be replayed.
      state: encodeState(state.result ? state : publicView(state)),
      version: pub.version + 1,
      updatedAt: now,
    };
    if (cfg.kind === 'corr') next.deadline = state.result ? null : clock.turnStartedAt + moveLimitMs(cfg)!;
    const done = state.result ? finish(next, state.result) : next;
    return { pub: done, priv: { ...d.priv, state: encodeState(state) }, finished: !!state.result };
  };

  if (action.type === 'resign') {
    return out(resign(s, side), pub);
  }

  if (action.type === 'claimTimeout') {
    if (cfg.kind === 'match') {
      if (clock.remaining[actor] - elapsed > 0) throw new GameError('not-timeout');
      clock.remaining[actor] = 0;
      return out({ ...s, result: { winner: other(actor), reason: 'timeout' } }, pub);
    }
    if (elapsed <= moveLimitMs(cfg)!) throw new GameError('not-timeout');
    // Correspondence: running out of days loses the game.
    if (cfg.kind === 'corr') return out({ ...s, result: { winner: other(actor), reason: 'timeout' } }, pub);
    // Per-turn clock: a player who cannot move in time skips the ply.
    s = s.pending ? autoSacrifice(s) : applyMove(s, skipMove()).state;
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
  } else if (elapsed > moveLimitMs(cfg)! + 1500) {
    throw new GameError('timeout');
  }

  try {
    switch (action.type) {
      case 'move': {
        const m = movesForPiece(s, action.key.piece).find((x) => sameKey(action.key, moveKey(x)));
        if (!m) throw new GameError('illegal');
        const morph = m.canMorph && action.morph && action.morph !== 'L' && action.morph !== 'A' ? action.morph : undefined;
        s = applyMove(s, m, morph ? { morph } : {}).state;
        break;
      }
      case 'skip':
        if (s.pending) throw new GameError('illegal');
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
      case 'sacTiles':
        s = chooseTiles(s, action.tiles);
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

  const nextActor = s.result ? actor : actorOf(s);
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
