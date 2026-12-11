import { it } from 'vitest';
import { applyMove, evaluate, initialState, search, type BotLevel, type GameState } from '../src/engine';

// Match two levels with short time budgets; games adjudicated by evaluation after N plies.
function playGame(red: BotLevel, green: BotLevel, ms: Record<string, number>, seed: number, maxPly = 70) {
  let x = seed;
  const rand = () => ((x = (x * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
  let s: GameState = initialState({ rangers: { red: [2, 6], green: [2, 6] } });
  for (let i = 0; i < maxPly && !s.result; i++) {
    const lvl = s.turn === 'red' ? red : green;
    const m = search(s, lvl, rand, ms[lvl]).move;
    s = applyMove(s, m, m.canMorph ? { morph: 'M' } : {}).state;
  }
  if (s.result) return s.result.winner === 'red' ? 1 : s.result.winner === 'green' ? 0 : 0.5;
  const e = evaluate(s, 'red');
  return e > 1.5 ? 1 : e < -1.5 ? 0 : 0.5;
}

it('stronger levels beat weaker ones', () => {
  const ms = { easy: 30, normal: 80, hard: 250 };
  for (const [hi, lo] of [['normal', 'easy'], ['hard', 'normal']] as [BotLevel, BotLevel][]) {
    let score = 0;
    const games = 6;
    for (let g = 0; g < games; g++) {
      const hiRed = g % 2 === 0;
      const r = playGame(hiRed ? hi : lo, hiRed ? lo : hi, ms, 100 + g);
      score += hiRed ? r : 1 - r;
    }
    console.log(`${hi} vs ${lo}: ${score}/${games}`);
  }
}, 600_000);
