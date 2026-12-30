// Games people finish on their own devices, written down for the server: the computer learns
// from them, and they count towards how often it may play itself (author: any game with a
// person in it counts). No names. The server plays every game again and trusts nothing else.

import { RANGER_COUNT, RULES, TROOP_COLS, applyMove, initialState, legalMoves, other, replayEntry, resign, type GameResult, type GameState, type HistoryEntry, type Move, type PieceType, type Placement, type Side, type Variant } from '../engine';
import { MIN_PLIES } from './played';
import { moveKey, sameKey, type MoveKey } from './protocol';

export interface Sacrifice {
  sacrificed: number[];
  mode: 'pieces' | 'tiles';
  placements: Placement[];
}

export interface Report {
  id: string;
  beginner?: true;
  rules?: number;
  rangers: Record<Side, number[]>;
  /** Needed when a side resigned; otherwise the last position tells. */
  winner: Side | null;
  moves: { key?: MoveKey; morph?: PieceType; sacrifice?: Sacrifice }[];
}

interface Finished {
  id: string;
  variant?: Variant;
  rules?: number;
  rangers: Record<Side, number[]>;
  history: HistoryEntry[];
  result: GameResult | null;
}

const MAX_PLIES = 1000;
/** Games in one request. */
export const BATCH = 10;

export function reportOf(g: Finished): Report {
  return {
    id: g.id,
    ...(g.variant === 'beginner' ? { beginner: true as const } : {}),
    ...(g.rules ? { rules: g.rules } : {}),
    rangers: g.rangers,
    winner: g.result?.winner ?? null,
    moves: g.history.map(({ move, morph }) => {
      if (move.sacrifice) {
        const { sacrificed, mode, placements } = move.sacrifice;
        return { sacrifice: { sacrificed, mode, placements } };
      }
      return { key: moveKey(move), ...(morph ? { morph } : {}) };
    }),
  };
}

const MORPHS: PieceType[] = ['M', 'S', 'B', 'P', 'E', 'K', 'H', 'G', 'C', 'T'];

function columns(raw: unknown, side: Side): number[] {
  const cols = raw as number[];
  if (!Array.isArray(cols) || cols.length !== RANGER_COUNT[side] || new Set(cols).size !== cols.length || !cols.every((c) => TROOP_COLS.includes(c))) throw new Error('rangers');
  return cols;
}

function findMove(s: GameState, key: MoveKey): Move {
  const ms = legalMoves(s);
  const m = ms.find((x) => sameKey(key, moveKey(x)));
  if (m) return m;
  // Until 22 December 2026 a Ranger could uncover itself on a move any Troop can make.
  const plain = key.reveal && ms.find((x) => sameKey({ ...key, reveal: false }, moveKey(x)));
  const p = plain && s.pieces[plain.piece];
  if (plain && p && p.ranger && !p.revealed) return { ...plain, reveal: true };
  throw new Error('illegal');
}

const ints = (v: unknown, max: number) => Array.isArray(v) && v.every((x) => Number.isInteger(x) && x >= 0 && x < max);

function sacrificeMove(s: GameState, raw: Sacrifice): Move {
  const { sacrificed, mode, placements } = raw;
  if (!ints(sacrificed, s.pieces.length) || !Array.isArray(placements) || !placements.length || !ints(placements.map((x) => x?.piece), s.pieces.length) || !ints(placements.map((x) => x?.tile), s.board.length)) throw new Error('sacrifice');
  const move = { kind: 'sacrifice', piece: -1, from: null, to: placements[0].tile, path: [], kills: [], charge: 0, reveal: false, canMorph: false } as const;
  return { ...move, path: [], kills: [], sacrifice: { sacrificed: [...sacrificed], mode: mode === 'pieces' ? 'pieces' : 'tiles', placements: placements.map(({ piece, tile }) => ({ piece, tile })) } };
}

/** The game as the server played it again, or null when it is not a finished game within the rules. */
export function checkReport(raw: unknown): GameState | null {
  try {
    const r = raw as Report;
    if (!Array.isArray(r.moves) || r.moves.length < MIN_PLIES || r.moves.length > MAX_PLIES) return null;
    const rules = r.rules === RULES ? RULES : undefined;
    let s = r.beginner === true ? initialState({ variant: 'beginner', rules }) : initialState({ rules, rangers: { red: columns(r.rangers?.red, 'red'), green: columns(r.rangers?.green, 'green') } });
    for (const x of r.moves) {
      if (s.result) return null; // it went on after the end
      const ply = s.ply;
      if (x.sacrifice) {
        s = replayEntry(s, { ply, side: s.turn, san: '', move: sacrificeMove(s, x.sacrifice) });
      } else {
        const m = findMove(s, x.key!);
        const morph = m.canMorph ? MORPHS.find((t) => t === x.morph) : undefined;
        s = applyMove(s, m, morph ? { morph } : {}).state;
      }
      if (s.pending || s.ply !== ply + 1) return null;
    }
    if (s.result) return s;
    return r.winner === 'red' || r.winner === 'green' ? resign(s, other(r.winner)) : null;
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------------------
// As kept in the database: the setup, the moves and the result
// ---------------------------------------------------------------------------

interface Kept {
  beginner?: true;
  rules?: number;
  rangers: Record<Side, number[]>;
  moves: { move: Move; morph?: PieceType }[];
  result: GameResult;
}

export function pack(s: GameState, rangers: Record<Side, number[]>): string {
  const k: Kept = { ...(s.variant === 'beginner' ? { beginner: true as const } : {}), ...(s.rules ? { rules: s.rules } : {}), rangers, moves: s.history.map(({ move, morph }) => ({ move, ...(morph ? { morph } : {}) })), result: s.result! };
  return JSON.stringify(k);
}

/** Enough of the game to replay it: the first position with the whole history and the result. */
export function unpack(json: string): GameState {
  const k = JSON.parse(json) as Kept;
  const s = initialState(k.beginner ? { variant: 'beginner', rules: k.rules } : { rangers: k.rangers, rules: k.rules });
  return { ...s, result: k.result, history: k.moves.map((x, ply) => ({ ...x, ply, side: ply % 2 ? 'green' : 'red', san: '' })) };
}
