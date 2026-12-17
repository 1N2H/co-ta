import type { GameState, Move, PieceType, Placement, Side } from '../engine';

export type CtrlPhase = { kind: 'setup'; side: Side } | { kind: 'wait'; text: string } | { kind: 'play' };

/**
 * Everything the game screen needs from "whoever runs the game": a local game
 * (two players on one device, or against the computer) or an online game.
 */
export interface Controller {
  game: GameState;
  phase: CtrlPhase;
  /** Whether this screen may act for the given side. */
  controls: (side: Side) => boolean;
  /** Side whose hidden Rangers are shown on this screen. */
  secretSide: Side | null;
  /** Side we are waiting on elsewhere (the computer or the remote player). */
  remote: Side | null;
  remoteLabel: string;
  /** An action is on its way to the server. */
  busy: boolean;
  canUndo: boolean;
  lastExtra?: number;
  error: string | null;
  /** Two players share the screen (show "look away" during setup). */
  shared: boolean;
  initialFlip: boolean;

  move(m: Move, morph?: PieceType): void;
  skip(): void;
  resign(): void;
  forfeit(n: 1 | 3): void;
  undo(): void;
  sacStart(ids: number[]): void;
  sacPieces(ids: number[]): void;
  /** Opponent picks the next tile (tiles mode: the sides take turns). */
  sacTile(tile: number): void;
  /** Sacrificing player puts a piece on the tile just picked. */
  sacPlace(piece: number): void;
  sacComplete(placements: Placement[]): void;
  finishSetup(cols: number[]): void;
}

export function randomRangerCols(): number[] {
  const cols = [0, 2, 3, 4, 5, 6, 8];
  const a = cols.splice(Math.floor(Math.random() * cols.length), 1)[0];
  const b = cols[Math.floor(Math.random() * cols.length)];
  return [a, b];
}
