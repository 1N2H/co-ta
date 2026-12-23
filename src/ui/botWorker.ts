import { chooseBotMove, type BotLevel, type GameState, type Move } from '../engine';
import { reportCrash } from '../crash';
import { learnedWeights } from './aiProfile';

interface Request {
  state: GameState;
  level: BotLevel;
  resolve: (m: Move) => void;
}

let worker: Worker | null | undefined;
let seq = 0;
const waiting = new Map<number, Request>();

/** Without a worker the page itself thinks (it freezes for a moment, but the game goes on). */
const thinkHere = (r: Request) => setTimeout(() => r.resolve(chooseBotMove(r.state, r.level, learnedWeights())), 0);

/** The worker could not start or crashed: answer what it still owed, and do without it. */
function giveUp() {
  worker?.terminate();
  worker = null;
  const owed = [...waiting.values()];
  waiting.clear();
  owed.forEach(thinkHere);
}

function getWorker(): Worker | null {
  if (worker !== undefined) return worker;
  try {
    worker = new Worker(new URL('../engine/ai.worker.ts', import.meta.url), { type: 'module' });
    worker.onmessage = (e: MessageEvent<{ id: number; move: Move }>) => {
      waiting.get(e.data.id)?.resolve(e.data.move);
      waiting.delete(e.data.id);
    };
    worker.onerror = (e) => {
      reportCrash(e.error ?? `Worker: ${e.message ?? 'did not start'}`, 'worker');
      giveUp();
    };
    worker.onmessageerror = giveUp;
  } catch {
    worker = null;
  }
  return worker;
}

/** The computer's move, computed in a Web Worker when available. */
export function botMove(state: GameState, level: BotLevel): Promise<Move> {
  return new Promise((resolve) => {
    const r = { state, level, resolve };
    const w = getWorker();
    if (!w) return void thinkHere(r);
    const id = ++seq;
    waiting.set(id, r);
    w.postMessage({ id, state, level, weights: learnedWeights() });
  });
}
