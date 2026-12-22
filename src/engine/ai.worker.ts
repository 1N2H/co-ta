/// <reference lib="webworker" />
// Runs the computer's search off the main thread so the board stays responsive.
import { chooseBotMove, type BotLevel } from './ai';
import type { Weights } from './search';
import type { GameState } from './types';

self.onmessage = (e: MessageEvent<{ id: number; state: GameState; level: BotLevel; weights?: Weights }>) => {
  const { id, state, level, weights } = e.data;
  const move = chooseBotMove(state, level, weights);
  (self as unknown as DedicatedWorkerGlobalScope).postMessage({ id, move });
};
