import type { GameState, Piece, PieceType, Side, Variant } from './types';

export const COLS = 9;
export const ROWS = 10;
export const TILES = COLS * ROWS;

export const idx = (col: number, row: number) => row * COLS + col;
export const colOf = (t: number) => t % COLS;
export const rowOf = (t: number) => Math.floor(t / COLS);
export const onBoard = (col: number, row: number) => col >= 0 && col < COLS && row >= 0 && row < ROWS;

export const FILES = 'abcdefghi';
export const tileName = (t: number) => `${FILES[colOf(t)]}${rowOf(t) + 1}`;
export function parseTile(name: string): number {
  const col = FILES.indexOf(name[0]);
  const row = parseInt(name.slice(1), 10) - 1;
  if (col < 0 || !onBoard(col, row)) throw new Error(`bad tile ${name}`);
  return idx(col, row);
}

export const other = (s: Side): Side => (s === 'red' ? 'green' : 'red');
/** Row direction that counts as "forward" for a side. */
export const forward = (s: Side) => (s === 'red' ? 1 : -1);

/** Red home soil is rows 0..4 (ranks 1-5); Green home soil is rows 5..9. */
export const isHomeSoil = (s: Side, row: number) => (s === 'red' ? row <= 4 : row >= 5);
export const crossesRiver = (r1: number, r2: number) => (r1 <= 4) !== (r2 <= 4);
export const lastRowFor = (s: Side) => (s === 'red' ? ROWS - 1 : 0);

export function inCastle(s: Side, t: number): boolean {
  const c = colOf(t);
  const r = rowOf(t);
  if (c < 3 || c > 5) return false;
  return s === 'red' ? r <= 2 : r >= 7;
}
export const inAnyCastle = (t: number) => inCastle('red', t) || inCastle('green', t);
/** A castle wall lies between two adjacent tiles when exactly one is inside a castle. */
export const wallBetween = (a: number, b: number) => inAnyCastle(a) !== inAnyCastle(b);

/** Tile colour as printed on the board: a1 is black (author-confirmed). */
export const isWhiteTile = (t: number) => (colOf(t) + rowOf(t)) % 2 === 1;

export const ORTHO: [number, number][] = [
  [0, 1],
  [0, -1],
  [1, 0],
  [-1, 0],
];
export const DIAG: [number, number][] = [
  [1, 1],
  [1, -1],
  [-1, 1],
  [-1, -1],
];
export const ALL_DIRS: [number, number][] = [...ORTHO, ...DIAG];

export function step(t: number, dc: number, dr: number, n = 1): number | null {
  const c = colOf(t) + dc * n;
  const r = rowOf(t) + dr * n;
  return onBoard(c, r) ? idx(c, r) : null;
}

export function chebyshev(a: number, b: number) {
  return Math.max(Math.abs(colOf(a) - colOf(b)), Math.abs(rowOf(a) - rowOf(b)));
}

export const COMMANDERS: PieceType[] = ['L', 'A', 'M'];
export const SOLDIERS: PieceType[] = ['T'];
export const NONCOMBATANTS: PieceType[] = ['S', 'B', 'P'];
/** Common pieces obey the River Law. */
export const COMMON: PieceType[] = ['C', 'H', 'G', 'T'];

export type Rank = 'commander' | 'officer' | 'soldier';
export const rankOf = (t: PieceType): Rank =>
  COMMANDERS.includes(t) ? 'commander' : t === 'T' ? 'soldier' : 'officer';

export const LIVES: Record<Rank, number> = { soldier: 1, officer: 2, commander: 3 };

/** Back row from a1 to i1 for Red; Green mirrors it (180° rotation). */
const RED_BACK: PieceType[] = ['C', 'H', 'K', 'A', 'L', 'M', 'E', 'H', 'C'];
export const TROOP_COLS = [0, 2, 3, 4, 5, 6, 8];
/** Rangers per side (rule book v2: Red 2, Green 3, to balance the first move). */
export const RANGER_COUNT: Record<Side, number> = { red: 2, green: 3 };
const GUN_COLS = [1, 7];

export interface SetupOptions {
  /** Columns (0..8) of the Troops that are secretly Rangers, per side (see RANGER_COUNT). */
  rangers?: Record<Side, number[]>;
  variant?: Variant;
  /** For replaying a saved game: the rules it was played under. Today's when the key is left out. */
  rules?: number;
}

/** 2 (30 December 2026): a surround may be a tilted square, and a stunned piece cannot control a Kite. */
export const RULES = 2;

/** Pieces left out of the beginner variant (the dais pieces). */
export const BEGINNER_OMITS: PieceType[] = ['S', 'B', 'P'];

/**
 * Beginner ("basic") variant, as the author set it: the Kite stays, and each side
 * plays without the Horse and Chariot on its right and the Gun on its left (as
 * the player sees the board), so Red loses h1, i1, b3 and Green b10, a10, h8.
 * Columns are given for Red; Green's are mirrored.
 */
const BEGINNER_EMPTY_BACK = [7, 8];
const BEGINNER_EMPTY_GUN = 1;

export function initialState(opts: SetupOptions = {}): GameState {
  const pieces: Piece[] = [];
  const board: (number | null)[] = new Array(TILES).fill(null);
  const beginner = opts.variant === 'beginner';
  const rangers = beginner ? { red: [], green: [] } : (opts.rangers ?? { red: [3, 5], green: [2, 4, 6] });

  const add = (type: PieceType, side: Side, pos: number | null, ranger = false) => {
    if (beginner && BEGINNER_OMITS.includes(type)) return;
    const p: Piece = {
      id: pieces.length,
      type,
      side,
      zone: pos === null ? 'dais' : 'board',
      pos,
      ranger,
      revealed: false,
      veteran: false,
      stunUntil: 0,
    };
    pieces.push(p);
    if (pos !== null) board[pos] = p.id;
  };

  for (const side of ['red', 'green'] as Side[]) {
    const mirror = (c: number) => (side === 'red' ? c : COLS - 1 - c);
    const back = side === 'red' ? 0 : 9;
    const gunRow = side === 'red' ? 2 : 7;
    const troopRow = side === 'red' ? 3 : 6;
    RED_BACK.forEach((type, c) => {
      if (!(beginner && BEGINNER_EMPTY_BACK.includes(c))) add(type, side, idx(mirror(c), back));
    });
    GUN_COLS.forEach((c) => {
      if (!(beginner && c === mirror(BEGINNER_EMPTY_GUN))) add('G', side, idx(c, gunRow));
    });
    TROOP_COLS.forEach((c) => add('T', side, idx(c, troopRow), rangers[side].includes(c)));
    (['S', 'B', 'P'] as PieceType[]).forEach((type) => add(type, side, null));
  }

  return {
    pieces,
    board,
    ply: 0,
    turn: 'red',
    charges: { red: 3, green: 3 },
    lastSwapPly: { red: -10, green: -10 },
    consecutiveSkips: 0,
    skipStreak: { red: 0, green: 0 },
    result: null,
    history: [],
    pending: null,
    ...(beginner ? { variant: 'beginner' as const } : {}),
    ...('rules' in opts ? (opts.rules ? { rules: opts.rules } : {}) : { rules: RULES }),
  };
}

export function cloneState(s: GameState): GameState {
  return {
    ...s,
    pieces: s.pieces.map((p) => ({ ...p })),
    board: s.board.slice(),
    charges: { ...s.charges },
    lastSwapPly: { ...s.lastSwapPly },
    skipStreak: { red: s.skipStreak?.red ?? 0, green: s.skipStreak?.green ?? 0 },
    history: s.history.slice(),
    result: s.result ? { ...s.result } : null,
    pending: s.pending
      ? {
          ...s.pending,
          sacrificed: s.pending.sacrificed.slice(),
          pieces: s.pending.pieces.slice(),
          tiles: s.pending.tiles.slice(),
          placed: (s.pending.placed ?? []).slice(),
        }
      : null,
  };
}
