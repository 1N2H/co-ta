import { cheapestResurrection, chooseResurrected } from './sacrifice';
import { search, type BotLevel, type Weights } from './search';
import type { GameState, Move, PieceType } from './types';

const VALUE: Record<PieceType, number> = {
  L: 1000,
  A: 6,
  M: 9,
  S: 4,
  B: 4,
  P: 4,
  E: 7,
  K: 7,
  H: 5,
  G: 6,
  C: 8,
  T: 1.2,
};

export type { BotLevel } from './search';

/** The computer's move at the given level (see search.ts). */
export function chooseBotMove(s: GameState, level: BotLevel = 'normal', weights?: Weights, rand: () => number = Math.random): Move {
  return search(s, level, rand, undefined, weights).move;
}

/** When the human sacrifices, the bot (as opponent) chooses which pieces return: the cheapest set. */
export function botAnswerSacrifice(s: GameState): GameState {
  return chooseResurrected(s, cheapestResurrection(s, (t) => VALUE[t]));
}
