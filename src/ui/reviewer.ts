import { reviewPly, type GameState, type HistoryEntry, type PlyReview } from '../engine';
import { learnedWeights } from './aiProfile';

/** Thinking time for each ply; a game of 60 plies takes about ten seconds on two workers. */
const PLY_MS = 350;

/** One entry per ply: undefined until judged, null when there is nothing to judge (a sacrifice). */
export type Reviews = (PlyReview | null | undefined)[];

/** Finished reviews, by game. */
export const reviewsKept = new Map<string, Reviews>();

/**
 * Judges every ply of a game, on workers of its own so that the page stays smooth.
 * `onPly` is called as each result comes in; the returned function stops the work.
 */
export function reviewGame(states: GameState[], history: HistoryEntry[], onPly: (ply: number, r: PlyReview | null) => void): () => void {
  let next = 0;
  let stopped = false;
  const workers: Worker[] = [];

  /** Without workers the page does it itself, one ply at a time. */
  const here = (ply: number) => {
    if (stopped || ply >= history.length) return;
    onPly(ply, reviewPly(states[ply], history[ply], PLY_MS, learnedWeights()));
    setTimeout(() => here(next++), 30);
  };

  const hire = () => {
    let w: Worker;
    try {
      w = new Worker(new URL('../engine/ai.worker.ts', import.meta.url), { type: 'module' });
    } catch {
      return here(next++);
    }
    workers.push(w);
    let ply = -1;
    const give = () => {
      ply = next++;
      if (ply < history.length) w.postMessage({ id: ply, state: states[ply], weights: learnedWeights(), review: { h: history[ply], timeMs: PLY_MS } });
      else w.terminate();
    };
    w.onmessage = (e: MessageEvent<{ review: PlyReview | null }>) => {
      if (stopped) return;
      onPly(ply, e.data.review);
      give();
    };
    w.onerror = () => {
      w.terminate();
      here(ply);
    };
    give();
  };
  for (let i = Math.min(2, (navigator.hardwareConcurrency || 2) - 1 || 1); i > 0; i--) hire();

  return () => {
    stopped = true;
    workers.forEach((w) => w.terminate());
  };
}
