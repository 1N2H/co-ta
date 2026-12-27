// Shared between the web client and Cloud Functions: how online games are stored
// and how a player's action is described on the wire.

import type { GameResult, GameState, Move, PieceType, Placement, Side } from '../engine';

// ---------------------------------------------------------------------------
// Time controls (requirement doc §7A2). Regular tier: whole match 5–15 min
// (Quick, Normal) or per turn 15 / 30 s (Swift, Typical). Higher tiers later.
// ---------------------------------------------------------------------------

export type ClockConfig =
  | { kind: 'match'; minutes: number; increment: number }
  | { kind: 'turn'; seconds: number }
  /** Correspondence ("slow") play: days per move; running out loses the game. */
  | { kind: 'corr'; days: number };

export interface ClockPreset {
  id: string;
  clock: ClockConfig;
}

export const CLOCK_PRESETS: ClockPreset[] = [
  { id: 'm5', clock: { kind: 'match', minutes: 5, increment: 0 } },
  { id: 'm10', clock: { kind: 'match', minutes: 10, increment: 0 } },
  { id: 'm15', clock: { kind: 'match', minutes: 15, increment: 0 } },
  { id: 't15', clock: { kind: 'turn', seconds: 15 } },
  { id: 't30', clock: { kind: 'turn', seconds: 30 } },
  { id: 'c1', clock: { kind: 'corr', days: 1 } },
  { id: 'c3', clock: { kind: 'corr', days: 3 } },
];

export const isCorr = (c: ClockConfig) => c.kind === 'corr';

/** Time allowed for the current decision (ms), or null for whole-match clocks. */
export function moveLimitMs(c: ClockConfig): number | null {
  if (c.kind === 'turn') return c.seconds * 1000;
  if (c.kind === 'corr') return c.days * 86_400_000;
  return null;
}

export const presetById = (id: string) => CLOCK_PRESETS.find((p) => p.id === id);

export interface ClockState {
  config: ClockConfig;
  /** Milliseconds left per side (whole-match clocks). */
  remaining: Record<Side, number>;
  /** Server time (ms) when the current decision started. */
  turnStartedAt: number;
  // --- Per-move clocks and sacrifices (author's ruling). All optional: older games lack them. ---
  /** Time allowed for the current decision (ms); the per-move limit when absent. */
  limit?: number;
  /** Time each side had left at the end of its last ply; spent first if it must choose during the opponent's sacrifice. */
  bank?: Record<Side, number>;
  /** Time a side borrowed from its next ply while choosing during the opponent's sacrifice. */
  debt?: Record<Side, number>;
  /** What is left of the sacrificing side's own ply while the opponent chooses. */
  plyLeft?: number;
  /** After a timeout during a sacrifice, this side makes all the remaining choices. */
  takeover?: Side | null;
}

/** Whose decision it is: during a sacrifice the opponent chooses first, unless one side has taken over. */
export function actorOf(s: GameState, takeover?: Side | null): Side {
  if (s.pending) return takeover ?? (s.pending.stage === 'opponent' ? (s.pending.side === 'red' ? 'green' : 'red') : s.pending.side);
  return s.turn;
}

// ---------------------------------------------------------------------------
// Actions a player sends to the server
// ---------------------------------------------------------------------------

/** Identifies one legal move without trusting anything else the client sends. */
export interface MoveKey {
  kind: Move['kind'];
  piece: number;
  to: number;
  charge: 0 | 1 | 3;
  reveal: boolean;
  swapWith?: number;
  express?: { piece: number; to: number };
}

export type Action =
  | { type: 'move'; key: MoveKey; morph?: PieceType }
  | { type: 'skip' }
  | { type: 'resign' }
  | { type: 'forfeit'; charge: 1 | 3 }
  | { type: 'sacStart'; ids: number[] }
  | { type: 'sacPieces'; ids: number[] }
  | { type: 'sacTile'; tile: number }
  | { type: 'sacPlace'; piece: number }
  | { type: 'sacComplete'; placements: Placement[] }
  | { type: 'claimTimeout' }
  | { type: 'offerDraw' }
  | { type: 'answerDraw'; accept: boolean };

/** Actions that do not depend on the exact position, so a move on its way does not make them stale. */
export const ANYTIME: Action['type'][] = ['claimTimeout', 'offerDraw', 'answerDraw'];

/** Plies to wait before the same side may offer a draw again. */
export const DRAW_WAIT = 10;

export const moveKey = (m: Move): MoveKey => ({
  kind: m.kind,
  piece: m.piece,
  to: m.to,
  charge: m.charge,
  reveal: m.reveal,
  ...(m.swapWith !== undefined ? { swapWith: m.swapWith } : {}),
  ...(m.express ? { express: { piece: m.express.piece, to: m.express.to } } : {}),
});

export function sameKey(a: MoveKey, b: MoveKey): boolean {
  return (
    a.kind === b.kind &&
    a.piece === b.piece &&
    a.to === b.to &&
    a.charge === b.charge &&
    a.reveal === b.reveal &&
    (a.swapWith ?? -1) === (b.swapWith ?? -1) &&
    (a.express?.piece ?? -1) === (b.express?.piece ?? -1) &&
    (a.express?.to ?? -1) === (b.express?.to ?? -1)
  );
}

// ---------------------------------------------------------------------------
// Stored documents
// ---------------------------------------------------------------------------

export interface PlayerInfo {
  uid: string;
  name: string;
  rating: number;
  /** Plays without an account. */
  guest?: true;
}

export type GameStatus = 'waiting' | 'setup' | 'active' | 'finished';

/** games/{id}: readable by everyone signed in. Hidden Rangers are masked. */
export interface PublicGame {
  status: GameStatus;
  players: Partial<Record<Side, PlayerInfo>>;
  /** uids for security rules and queries */
  uids: string[];
  /** Sides that have chosen their Rangers. */
  ready: Side[];
  rated: boolean;
  /** Started from a challenge: rating changes count double. */
  challenge?: boolean;
  clock: ClockState;
  /** JSON of the masked GameState (Firestore cannot store nested arrays). */
  state: string;
  /** Incremented on every accepted action; clients send it back to avoid double submits. */
  version: number;
  result: GameResult | null;
  /** When the player to decide runs out of time, or an unstarted game lapses (server ms). Used by the hourly sweep. */
  deadline?: number | null;
  /** The deadline the player was reminded of (slow games). */
  reminded?: number;
  /** A draw offer waiting for an answer; it lapses when the other side moves instead. */
  drawOffer?: Side | null;
  /** Ply at which each side last offered a draw. */
  drawAsked?: Partial<Record<Side, number>>;
  /** After the game: sides that want another one, and the new game once both do. */
  rematch?: Side[];
  nextGame?: string;
  /** Rating change per side once a rated game ends. */
  ratingDelta?: Partial<Record<Side, number>>;
  createdAt: number;
  updatedAt: number;
}

/** games/{id}/private/state: server only. */
export interface PrivateGame {
  state: string;
  rangers: Partial<Record<Side, number[]>>;
}

/** games/{id}/secret/{uid}: only that player can read it. */
export interface SecretDoc {
  side: Side;
  /** Piece ids of this player's hidden Rangers. */
  rangerIds: number[];
}

export interface UserProfile {
  username: string;
  usernameLower: string;
  rating: number;
  rd: number;
  vol: number;
  games: number;
  wins: number;
  losses: number;
  draws: number;
  createdAt: number;
  /** Default avatar id, e.g. "K-blue" (see profile.ts). */
  avatar?: string;
  /** ISO country code, fixed after registration (Regular tier). */
  country?: string;
  bio?: string;
  /** Firestore Timestamp written by the client every minute (presence). */
  lastSeen?: { toMillis(): number };
  /** Highest rating reached. */
  peak?: number;
  /** Plays without an account: unrated games only, no community. Removed on signing up. */
  guest?: true;
}

/** users/{uid}/ratings/{gameId}: one point of the rating graph per rated game. */
export interface RatingPoint {
  at: number;
  rating: number;
  delta: number;
  opponent: string;
  result: 'win' | 'loss' | 'draw';
}

export const NEW_PLAYER = { rating: 1500, rd: 350, vol: 0.06 };

export const USERNAME_RE = /^[A-Za-z0-9_.]{3,20}$/;
/** Names given to guests; nobody can choose one. */
export const GUEST_NAME = { vi: 'Khach', en: 'Guest' };
export const GUEST_RE = /^(khach|guest)_\d+$/i;

// ---------------------------------------------------------------------------
// Hidden information
// ---------------------------------------------------------------------------

/** What everybody may see: unrevealed Rangers on the board or dais look like Troops. */
export function publicView(s: GameState): GameState {
  return {
    ...s,
    pieces: s.pieces.map((p) => (p.ranger && !p.revealed && p.zone !== 'dead' ? { ...p, ranger: false } : p)),
  };
}

/** Client side: put this player's own secret Rangers back into the public state. */
export function withSecrets(s: GameState, secret: SecretDoc | null): GameState {
  if (!secret) return s;
  const ids = new Set(secret.rangerIds);
  return { ...s, pieces: s.pieces.map((p) => (ids.has(p.id) && p.side === secret.side && !p.revealed ? { ...p, ranger: true } : p)) };
}

export const encodeState = (s: GameState) => JSON.stringify(s);
export const decodeState = (json: string) => JSON.parse(json) as GameState;
