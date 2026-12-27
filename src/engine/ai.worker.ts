/// <reference lib="webworker" />
// Runs the computer's search off the main thread so the board stays responsive.
import { chooseBotMove, type BotLevel } from './ai';
import type { Weights } from './search';
import { reviewPly } from './review';
import type { GameState, HistoryEntry } from './types';

self.onmessage = (e: MessageEvent<{ id: number; state: GameState; level: BotLevel; weights?: Weights; review?: { h: HistoryEntry; timeMs: number } }>) => {
  const { id, state, level, weights, review } = e.data;
  if (review) return (self as unknown as DedicatedWorkerGlobalScope).postMessage({ id, review: reviewPly(state, review.h, review.timeMs, weights) });
  const move = chooseBotMove(state, level, weights);
  (self as unknown as DedicatedWorkerGlobalScope).postMessage({ id, move });
};
