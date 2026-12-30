import { initialState, type GameResult, type GameState, type HistoryEntry, type Side, type Variant } from '../engine';
import { replayEntry, rangersOf } from '../engine/replay';
import type { SheetMeta } from './scoresheet';
import type { GameConfig } from './useLocalController';

/**
 * Games played on this device (against the computer, or two people sharing it),
 * kept in the browser so they can be replayed and their score sheet printed.
 * Only what is needed to rebuild the game is stored: the Ranger setup and the moves.
 */
export interface SavedGame {
  id: string;
  meta: SheetMeta;
  variant?: Variant;
  rules?: number;
  rangers: Record<Side, number[]>;
  history: HistoryEntry[];
  result: GameResult | null;
  /** Side whose view the board starts from when replaying. */
  view: Side;
  updatedAt: number;
}

// One entry per game plus a small index, so saving a move writes that game only.
const INDEX = 'cota.games';
const ITEM = 'cota.game.';
/** Until December 2026 all games were stored together under this key. */
const OLD_KEY = 'cota.savedGames';
const MAX = 100;

/** Newest first. */
type Index = { id: string; updatedAt: number }[];

function parse<T>(key: string): T | null {
  try {
    return JSON.parse(localStorage.getItem(key) || 'null') as T | null;
  } catch {
    return null;
  }
}

function readIndex(): Index {
  const old = parse<SavedGame[]>(OLD_KEY);
  if (Array.isArray(old)) {
    // Move the games over; the old copy goes first, or both may not fit.
    localStorage.removeItem(OLD_KEY);
    for (const g of old.sort((a, b) => a.updatedAt - b.updatedAt)) put(g);
  }
  const ix = parse<Index>(INDEX);
  return Array.isArray(ix) ? ix : [];
}

function put(g: SavedGame) {
  const stored = parse<Index>(INDEX);
  let ix: Index = [{ id: g.id, updatedAt: g.updatedAt }, ...(Array.isArray(stored) ? stored : []).filter((x) => x.id !== g.id)];
  while (ix.length > MAX) localStorage.removeItem(ITEM + ix.pop()!.id);
  for (;;) {
    try {
      localStorage.setItem(ITEM + g.id, JSON.stringify(g));
      localStorage.setItem(INDEX, JSON.stringify(ix));
      return;
    } catch {
      // Storage is full: drop the oldest game and try again.
      if (ix.length <= 1) return;
      localStorage.removeItem(ITEM + ix.at(-1)!.id);
      ix = ix.slice(0, -1);
    }
  }
}

export function listGames(): SavedGame[] {
  try {
    return readIndex()
      .map((x) => parse<SavedGame>(ITEM + x.id))
      .filter((g): g is SavedGame => g !== null);
  } catch {
    return [];
  }
}

/** Save (or update) a game in progress or finished. Games with no move yet are not kept. */
export function saveGame(id: string, state: GameState, meta: SheetMeta, view: Side) {
  if (state.history.length === 0) return;
  try {
    readIndex();
    put({
      id,
      meta,
      variant: state.variant,
      rules: state.rules,
      rangers: rangersOf(state),
      history: state.history,
      result: state.result,
      view,
      updatedAt: Date.now(),
    });
  } catch {
    /* storage unavailable: the game goes on without being saved */
  }
}

export function deleteGame(id: string) {
  const ix = readIndex().filter((x) => x.id !== id);
  localStorage.removeItem(ITEM + id);
  localStorage.setItem(INDEX, JSON.stringify(ix));
}

// ---------------------------------------------------------------------------
// The game in progress, complete enough to go on with it after closing the app
// ---------------------------------------------------------------------------

const CURRENT = 'cota.current';

export interface CurrentGame {
  id: string;
  startedAt: number;
  config: GameConfig;
  state: GameState;
}

/** Remember an unfinished game; a finished one (or null) clears it. */
export function saveCurrent(g: CurrentGame | null) {
  try {
    if (g && !g.state.result && g.state.history.length > 0) localStorage.setItem(CURRENT, JSON.stringify(g));
    else if (!g || g.state.result) localStorage.removeItem(CURRENT);
  } catch {
    /* storage unavailable */
  }
}

export function loadCurrent(): CurrentGame | null {
  const g = parse<CurrentGame>(CURRENT);
  return g?.config && Array.isArray(g.state?.pieces) && Array.isArray(g.state.board) && !g.state.result ? g : null;
}

/** Rebuild the last position of a saved game (pieces and history), for the replay viewer. */
export function rebuild(g: SavedGame): GameState {
  let s = initialState({ rangers: g.rangers, variant: g.variant, rules: g.rules });
  for (const h of g.history) s = replayEntry(s, h);
  return { ...s, history: g.history, result: g.result ?? s.result };
}
