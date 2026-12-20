import { initialState, type GameResult, type GameState, type HistoryEntry, type Side, type Variant } from '../engine';
import { replayEntry, rangersOf } from '../engine/replay';
import type { SheetMeta } from './scoresheet';

/**
 * Games played on this device (against the computer, or two people sharing it),
 * kept in the browser so they can be replayed and their score sheet printed.
 * Only what is needed to rebuild the game is stored: the Ranger setup and the moves.
 */
export interface SavedGame {
  id: string;
  meta: SheetMeta;
  variant?: Variant;
  rangers: Record<Side, number[]>;
  history: HistoryEntry[];
  result: GameResult | null;
  /** Side whose view the board starts from when replaying. */
  view: Side;
  updatedAt: number;
}

const KEY = 'cota.savedGames';
const MAX = 100;

export function listGames(): SavedGame[] {
  try {
    const xs = JSON.parse(localStorage.getItem(KEY) || '[]') as SavedGame[];
    return Array.isArray(xs) ? xs.sort((a, b) => b.updatedAt - a.updatedAt) : [];
  } catch {
    return [];
  }
}

function write(games: SavedGame[]) {
  // Drop the oldest games if the browser's storage is full.
  for (let keep = games.length; keep >= 0; keep = Math.min(keep - 1, Math.floor(keep * 0.8))) {
    try {
      localStorage.setItem(KEY, JSON.stringify(games.slice(0, keep)));
      return;
    } catch {
      /* quota: try with fewer */
    }
  }
}

/** Save (or update) a game in progress or finished. Games with no move yet are not kept. */
export function saveGame(id: string, state: GameState, meta: SheetMeta, view: Side) {
  if (state.history.length === 0) return;
  const rec: SavedGame = {
    id,
    meta,
    variant: state.variant,
    rangers: rangersOf(state),
    history: state.history,
    result: state.result,
    view,
    updatedAt: Date.now(),
  };
  write([rec, ...listGames().filter((g) => g.id !== id)].slice(0, MAX));
}

export function deleteGame(id: string) {
  write(listGames().filter((g) => g.id !== id));
}

/** Rebuild the last position of a saved game (pieces and history), for the replay viewer. */
export function rebuild(g: SavedGame): GameState {
  let s = initialState({ rangers: g.rangers, variant: g.variant });
  for (const h of g.history) s = replayEntry(s, h);
  return { ...s, history: g.history, result: g.result ?? s.result };
}
