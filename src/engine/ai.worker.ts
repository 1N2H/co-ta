/// <reference lib="webworker" />
// Runs the computer's search off the main thread so the board stays responsive.
import { chooseBotMove, type BotLevel } from './ai';
import type { GameState } from './types';

self.onmessage = (e: MessageEvent<{ id: number; state: GameState; level: BotLevel }>) => {
  const { id, state, level } = e.data;
  const move = chooseBotMove(state, level);
  (self as unknown as DedicatedWorkerGlobalScope).postMessage({ id, move });
};
