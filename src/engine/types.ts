// Core types for the Cota (Cờ Ta) rules engine.
// Board: 9 columns (a..i) x 10 rows (1..10). Tile index = row * 9 + col, row 0 = rank 1.

export type Side = 'red' | 'green';

/**
 * L Lord, A Advisor, M Marshall (commanders)
 * S Spy, B Band, P Pigeon, E Elephant, K Kite, H Horse, G Gun, C Chariot (officers)
 * T Troop (soldier; a Troop may secretly be a Ranger)
 */
export type PieceType = 'L' | 'A' | 'M' | 'S' | 'B' | 'P' | 'E' | 'K' | 'H' | 'G' | 'C' | 'T';

export type Zone = 'board' | 'dais' | 'dead';

export interface Piece {
  id: number;
  type: PieceType;
  side: Side;
  zone: Zone;
  pos: number | null;
  /** Secretly a Ranger (insignia underneath). */
  ranger: boolean;
  /** Ranger insignia has been revealed. */
  revealed: boolean;
  /** Soldier reached the enemy's last row. */
  veteran: boolean;
  /** Timed stun (collateral): stunned while state.ply < stunUntil. */
  stunUntil: number;
  /** Side whose Gun or Kite caused the timed stun (for showing who did it). */
  stunBy?: Side;
  /** Side whose army the piece belonged to when it died. */
  diedAs?: Side;
  /** Ply on which it died (the graveyard is kept in this order). */
  diedAt?: number;
}

export type MoveKind = 'step' | 'fire' | 'deploy' | 'swap' | 'pigeon' | 'skip' | 'sacrifice';

export interface ExpressPart {
  piece: number;
  from: number;
  to: number;
  path: number[];
  kills: number[];
  fire: boolean;
}

export interface Move {
  kind: MoveKind;
  piece: number;
  from: number | null;
  to: number;
  /** Tiles visited after leaving `from`, ending at `to` (for animation). */
  path: number[];
  /** Tiles whose occupants are killed directly by this move. */
  kills: number[];
  /** Soldier charge used: 0 none, 1 single (+1 step), 3 triple (+2 steps). */
  charge: 0 | 1 | 3;
  /** Hidden Ranger reveals itself to make this move. */
  reveal: boolean;
  /** Advisor entering the enemy castle may morph (chosen when applying). */
  canMorph: boolean;
  /** Lord/Advisor swap partner. */
  swapWith?: number;
  /** Pigeon express: the ally that moves after the Pigeon lands. */
  express?: ExpressPart;
  /** Completed sacrifice (history only). */
  sacrifice?: {
    sacrificed: number[];
    mode: SacrificeMode;
    placements: Placement[];
    /** Tiles the opponent offered (mode 'tiles'), needed to replay the game. */
    tiles?: number[];
  };
}

export type SacrificeMode = 'pieces' | 'tiles';

export interface Placement {
  piece: number;
  tile: number;
}

/**
 * A sacrifice in progress. The sacrificing side keeps the turn while the
 * opponent makes the first choice (which dead pieces return, or which vacant
 * tiles they go on) and the sacrificing player then makes the other one.
 */
export interface PendingSacrifice {
  side: Side;
  sacrificed: number[];
  /** Lives sacrificed (soldier 1, officer 2, commander 3). */
  lives: number;
  /** Lives that may be resurrected: lives - 1. */
  target: number;
  stage: 'opponent' | 'player';
  mode: SacrificeMode | null;
  /** Dead pieces chosen by the opponent (mode 'pieces'). */
  pieces: number[];
  /** Tiles chosen by the opponent so far (mode 'tiles'), in order. */
  tiles: number[];
  /** Mode 'tiles': pieces already put back, one per chosen tile (the two sides take turns). */
  placed: Placement[];
  /** Mode 'tiles': total lives that must come back (the best reachable total). */
  goal: number;
}

export type ResultReason = 'lord-killed' | 'lord-captured' | 'resign' | 'skips' | 'agreement' | 'timeout';

export interface GameResult {
  winner: Side | null;
  reason: ResultReason;
}

export interface SurroundEvent {
  piece: number;
  distance: 1 | 2;
}

export interface HistoryEntry {
  ply: number;
  side: Side;
  move: Move;
  morph?: PieceType;
  san: string;
}

export interface GameState {
  pieces: Piece[];
  /** board[tile] = piece id or null */
  board: (number | null)[];
  /** 0-based ply counter; even = Red to move. */
  ply: number;
  turn: Side;
  charges: Record<Side, number>;
  /** Ply index of each side's last Lord/Advisor swap. */
  lastSwapPly: Record<Side, number>;
  consecutiveSkips: number;
  /** Each side's own skips in a row (a side may not skip three plies running). Older saves lack it. */
  skipStreak?: Record<Side, number>;
  result: GameResult | null;
  history: HistoryEntry[];
  /** Sacrifice awaiting choices; no normal moves are legal meanwhile. */
  pending: PendingSacrifice | null;
  /** 'beginner' (basic): fewer pieces, no Spy, Band, Pigeon or Rangers, and no sacrifice. */
  variant?: Variant;
  /** Rules the game started under (see RULES in board.ts); older games lack it. They are replayed as they were played. */
  rules?: number;
}

export type Variant = 'standard' | 'beginner';
