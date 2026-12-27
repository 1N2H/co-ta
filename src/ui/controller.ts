import type { SheetMeta } from './scoresheet';
import { RANGER_COUNT, TROOP_COLS, type GameState, type Move, type PieceType, type Placement, type Side } from '../engine';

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
  /** Names, kind of game and date for the score sheet. */
  sheet?: SheetMeta;
  /** Who decides now, when the controller knows better than the game state (online: a side that took over a sacrifice). */
  actor?: Side;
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

  /** Against the computer: a suggested move. */
  hint?(): Promise<Move>;
  /** Start another game with the same settings (on this device). */
  newGame?(): void;
  /** Against the computer: another go at a level that suits the player better. */
  otherLevel?: { name: string; harder: boolean; play(): void };
  /** After the game: go over it with the computer. */
  review?(): void;
  /** Online: draw offers. */
  draw?: { offeredBy: Side | null; canOffer: boolean; offer(): void; answer(accept: boolean): void };
  /** Online, after the game: ask for another one. */
  rematch?: { asked: boolean; opponentAsked: boolean; ask(): void };
}

export function randomRangerCols(side: Side): number[] {
  const cols = [...TROOP_COLS];
  const out: number[] = [];
  while (out.length < RANGER_COUNT[side]) out.push(cols.splice(Math.floor(Math.random() * cols.length), 1)[0]);
  return out.sort((a, b) => a - b);
}
