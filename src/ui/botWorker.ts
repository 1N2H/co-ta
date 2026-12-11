import { chooseBotMove, type BotLevel, type GameState, type Move } from '../engine';

let worker: Worker | null | undefined;
let seq = 0;
const waiting = new Map<number, (m: Move) => void>();

function getWorker(): Worker | null {
  if (worker !== undefined) return worker;
  try {
    worker = new Worker(new URL('../engine/ai.worker.ts', import.meta.url), { type: 'module' });
    worker.onmessage = (e: MessageEvent<{ id: number; move: Move }>) => {
      waiting.get(e.data.id)?.(e.data.move);
      waiting.delete(e.data.id);
    };
  } catch {
    worker = null; // fall back to the main thread
  }
  return worker;
}

/** The computer's move, computed in a Web Worker when available. */
export function botMove(state: GameState, level: BotLevel): Promise<Move> {
  const w = getWorker();
  if (!w) return new Promise((resolve) => setTimeout(() => resolve(chooseBotMove(state, level)), 0));
  const id = ++seq;
  return new Promise((resolve) => {
    waiting.set(id, resolve);
    w.postMessage({ id, state, level });
  });
}
