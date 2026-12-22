// How the computer opponent learns. Pure functions; the Cloud Function `learnNightly` runs them.
//
// 1. Finished games with a person in them (online or on one device) suggest new numbers for the evaluation (what each piece and
//    position is worth): those that best predict who won.
// 2. The suggestion plays the current version. The games it plays against itself may never
//    outnumber the games people have played (the author's condition): see `reserve`.
// 3. It replaces the current version only when it is clearly the stronger one.

import { DEFAULT_WEIGHTS, analyze, applyMove, evaluate, initialState, legalMoves, replayStates, search, type GameState, type PieceType, type Weights } from '../engine';

export interface Candidate {
  weights: Weights;
  /** Where the numbers came from: people's games, or a small random change. */
  source: 'games' | 'random';
  /** Games played against the current version, and points scored (win 1, draw ½). */
  games: number;
  points: number;
}

/** A version that beat the one before it. */
export interface Upgrade {
  version: number;
  at: number;
  /** Games of people, and games against itself, up to then. */
  logged: number;
  selfPlayed: number;
  /** The match against the version before: games, and points scored (win 1, draw ½). */
  games: number;
  points: number;
  source: Candidate['source'];
}

export interface AiState {
  version: number;
  weights: Weights;
  /** Finished games of people, online or reported by their devices, at the last count. */
  logged: number;
  /** Games the computer has played against itself, ever. Never more than `logged`. */
  selfPlayed: number;
  candidate: Candidate | null;
  /** Suggestions tried so far. */
  tried: number;
  /** Every new version since the first, oldest first. */
  upgrades: Upgrade[];
  updatedAt: number;
}

/** What the app is told. */
export interface AiInfo {
  version: number;
  weights: Weights;
  logged: number;
  selfPlayed: number;
  /** All games people have finished: online, against the computer, and two on one device. */
  played: number;
  upgrades: Upgrade[];
  /** The version on trial now, if any. */
  trial: { games: number; points: number } | null;
  /** Suggestions that were not good enough. */
  rejected: number;
}

/** The public part of the state. */
export const infoOf = (ai: AiState, logged: number, played: number): AiInfo => ({
  version: ai.version,
  weights: cleanWeights(ai.weights),
  logged,
  selfPlayed: ai.selfPlayed,
  played,
  upgrades: ai.upgrades,
  trial: ai.candidate && { games: ai.candidate.games, points: ai.candidate.points },
  rejected: Math.max(0, ai.tried - ai.upgrades.length),
});

const num = (v: unknown) => typeof v === 'number' && Number.isFinite(v) && v >= 0;
/** Only what can be shown, whatever came over the network or out of the browser's storage. */
export const cleanUpgrades = (raw: unknown): Upgrade[] =>
  Array.isArray(raw) ? (raw as Upgrade[]).filter((u) => u && [u.version, u.at, u.logged, u.selfPlayed, u.points].every(num) && num(u.games) && u.games > 0) : [];
export const cleanTrial = (raw: unknown): AiInfo['trial'] => {
  const c = raw as AiInfo['trial'] | undefined;
  return c && num(c.points) && num(c.games) && c.games > 0 ? { games: c.games, points: c.points } : null;
};

export const freshAi = (): AiState => ({ version: 1, weights: DEFAULT_WEIGHTS, logged: 0, selfPlayed: 0, candidate: null, tried: 0, upgrades: [], updatedAt: 0 });

const PIECES = Object.keys(DEFAULT_WEIGHTS.pieces).filter((t) => t !== 'L') as PieceType[];
const OTHERS = ['dais', 'stunned', 'advance', 'crossed', 'veteran', 'ranger', 'close', 'near', 'charge'] as const;
type Key = PieceType | (typeof OTHERS)[number];
const KEYS: Key[] = [...PIECES, ...OTHERS];
const isPiece = (k: Key): k is PieceType => (PIECES as string[]).includes(k);
const get = (w: Weights, k: Key) => (isPiece(k) ? w.pieces[k] : w[k]);
const set = (w: Weights, k: Key, v: number): Weights => (isPiece(k) ? { ...w, pieces: { ...w.pieces, [k]: v } } : { ...w, [k]: v });

/** Keep every number within reason: half to double what it started as. Unusable input gives the defaults. */
export function cleanWeights(raw: unknown): Weights {
  const r = (raw ?? {}) as Partial<Weights>;
  let w = DEFAULT_WEIGHTS;
  for (const k of KEYS) {
    const v = isPiece(k) ? r.pieces?.[k] : r[k];
    const base = get(DEFAULT_WEIGHTS, k);
    const max = k === 'dais' || k === 'stunned' ? 1 : base * 2;
    if (typeof v === 'number' && Number.isFinite(v)) w = set(w, k, Math.round(Math.min(max, Math.max(base / 2, v)) * 1000) / 1000);
  }
  return w;
}

/**
 * Self-play games allowed now, in pairs (each opening is played from both sides).
 * The caller must store selfPlayed + this number BEFORE playing, so that even a crash
 * cannot take the total past the number of logged games.
 */
export function reserve(ai: Pick<AiState, 'selfPlayed'>, logged: number, cap: number): number {
  return Math.max(0, Math.floor(Math.min(cap, logged - ai.selfPlayed) / 2) * 2);
}

// ---------------------------------------------------------------------------
// Learning from people's games
// ---------------------------------------------------------------------------

interface Sample {
  s: GameState;
  a: ReturnType<typeof analyze>;
  /** 1 Red won, 0 Green won, ½ draw. */
  outcome: number;
}

const MIN_PLIES = 16;

/** Calm positions from finished games. Very short games and losses on time teach nothing. */
export function samplesOf(games: GameState[], max = 6000): { samples: Sample[]; games: number } {
  const samples: Sample[] = [];
  let used = 0;
  for (const g of games) {
    if (!g.result || g.result.reason === 'timeout' || g.history.length < MIN_PLIES || samples.length >= max) continue;
    try {
      const outcome = g.result.winner === null ? 0.5 : g.result.winner === 'red' ? 1 : 0;
      replayStates(g).forEach((s, i) => {
        const last = g.history[i - 1]?.move;
        if (i < 8 || i % 3 !== 0 || s.result || s.pending || (last && last.kills.length > 0) || samples.length >= max) return;
        samples.push({ s, a: analyze(s, false), outcome });
      });
      used++;
    } catch {
      /* a game played under older rules that no longer replays */
    }
  }
  return { samples, games: used };
}

const SCALE = 6; // points of advantage that make a win fairly likely

function loss(w: Weights, samples: Sample[], games: number): number {
  let sum = 0;
  for (const x of samples) {
    const p = 1 / (1 + Math.exp(-evaluate(x.s, 'red', x.a, w) / SCALE));
    sum += (x.outcome - p) ** 2;
  }
  // Few games prove little: stay near the defaults until there are many.
  const drift = KEYS.reduce((d, k) => d + Math.log(get(w, k) / get(DEFAULT_WEIGHTS, k)) ** 2, 0);
  return sum / samples.length + drift / games;
}

/** Numbers that predict the winners of these games better than `from` does. */
export function tune(from: Weights, samples: Sample[], games: number, rounds = 2): Weights {
  let w = from;
  let best = loss(w, samples, games);
  for (let r = 0; r < rounds; r++) {
    const step = r === 0 ? 1.12 : 1.05;
    for (const k of KEYS) {
      for (const f of [step, 1 / step]) {
        const next = cleanWeights(set(w, k, get(w, k) * f));
        const l = loss(next, samples, games);
        if (l < best - 1e-7) {
          best = l;
          w = next;
          break;
        }
      }
    }
  }
  return w;
}

/** Change a few numbers at random by about a tenth. */
export function nudge(w: Weights, rand: () => number): Weights {
  let out = w;
  for (let i = 0; i < 4; i++) {
    const k = KEYS[Math.floor(rand() * KEYS.length)];
    out = set(out, k, get(out, k) * Math.exp((rand() - 0.5) * 0.4));
  }
  return cleanWeights(out);
}

/** Games needed before their results are worth following: with 60 the noise still wins, with 200 the trend is clear. */
export const LEARN_FROM = 100;

export function suggest(ai: AiState, played: GameState[], rand: () => number): Candidate {
  const { samples, games } = samplesOf(played);
  // Every other suggestion is a random one, so learning goes on when the games teach nothing new.
  if (games >= LEARN_FROM && ai.tried % 2 === 0) {
    const weights = tune(ai.weights, samples, games);
    if (JSON.stringify(weights) !== JSON.stringify(ai.weights)) return { weights, source: 'games', games: 0, points: 0 };
  }
  return { weights: nudge(ai.weights, rand), source: 'random', games: 0, points: 0 };
}

// ---------------------------------------------------------------------------
// Playing against itself
// ---------------------------------------------------------------------------

const NODES = 2500;
const MAX_PLIES = 160;

/** Points for `a` over two games from the same random opening, once with each side. */
export function playPair(a: Weights, b: Weights, rand: () => number, nodes = NODES): number {
  const cols = (n: number) => [0, 2, 3, 4, 5, 6, 8].map((c) => ({ c, k: rand() })).sort((x, y) => x.k - y.k).slice(0, n).map((x) => x.c);
  let opening = initialState({ rangers: { red: cols(2), green: cols(3) } });
  for (let i = 0; i < 6; i++) {
    const quiet = legalMoves(opening).filter((m) => m.kind !== 'skip' && m.kills.length === 0 && !m.charge);
    opening = applyMove(opening, quiet[Math.floor(rand() * quiet.length)], { quiet: true }).state;
    if (opening.result) return 1; // over before it began: a point each
  }
  let points = 0;
  for (const side of ['red', 'green'] as const) {
    let s = opening;
    while (!s.result && s.ply < MAX_PLIES) {
      const m = search(s, 'expert', rand, 60_000, s.turn === side ? a : b, nodes).move;
      s = applyMove(s, m, m.canMorph ? { morph: 'M', quiet: true } : { quiet: true }).state;
    }
    points += !s.result || s.result.winner === null ? 0.5 : s.result.winner === side ? 1 : 0;
  }
  return points;
}

/** Is the candidate good enough, not good enough, or do we need more games? */
export function judge(c: Candidate): 'accept' | 'reject' | 'more' {
  if (c.games >= 16 && c.points / c.games < 0.35) return 'reject';
  // Looking only every 40 games: with a look after each one, luck would sooner or later pass.
  if (c.games < 40 || c.games % 40 !== 0) return 'more';
  const p = c.points / c.games;
  // About 97 % sure it is stronger (a game's result is at most ½ away from its average).
  if ((p - 0.5) * Math.sqrt(c.games) >= 1.96 * 0.5) return 'accept';
  return p <= 0.5 || c.games >= 240 ? 'reject' : 'more';
}

/**
 * One study session: up to `allowed` games of self-play (already reserved), stopping early
 * when `out` says that time is up. Returns the new state and how many games were played.
 * `ai.selfPlayed` is the total before this session.
 */
export function study(ai: AiState, played: GameState[], allowed: number, rand: () => number, out: () => boolean, nodes?: number): { ai: AiState; games: number } {
  let state = ai;
  let games = 0;
  while (games + 2 <= allowed && !out()) {
    const c = state.candidate ?? suggest(state, played, rand);
    const next: Candidate = { ...c, games: c.games + 2, points: c.points + playPair(c.weights, state.weights, rand, nodes) };
    games += 2;
    const verdict = judge(next);
    if (verdict === 'accept') {
      const version = state.version + 1;
      const up: Upgrade = { version, at: Date.now(), logged: ai.logged, selfPlayed: ai.selfPlayed + games, games: next.games, points: next.points, source: next.source };
      state = { ...state, version, weights: next.weights, candidate: null, tried: state.tried + 1, upgrades: [...state.upgrades, up] };
    }
    else if (verdict === 'reject') state = { ...state, candidate: null, tried: state.tried + 1 };
    else state = { ...state, candidate: next };
  }
  return { ai: state, games };
}
