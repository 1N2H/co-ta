// Generates the daily puzzle pool: random sparse positions kept only when the
// side to move has exactly one winning idea.
//   npm run gen:puzzles
import { writeFileSync } from 'node:fs';
import {
  applyMove,
  chebyshev,
  evaluate,
  idx,
  inCastle,
  initialState,
  legalMoves,
  PIECE_VALUE,
  scoreMoves,
  tileName,
  type GameState,
  type Move,
  type PieceType,
  type Side,
} from '../src/engine';

export interface Puzzle {
  id: number;
  kind: 'mate' | 'win';
  turn: Side;
  pieces: string[]; // e.g. "rC a1", "gT! c7" (revealed Ranger)
  solution: { from: string; to: string; express?: string };
}

// mulberry32: integer arithmetic only (a float LCG loses precision and cycles early).
let seed = 20261211;
const rand = () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const pick = <T>(a: T[]) => a[Math.floor(rand() * a.length)];

const MAX_OF: Record<PieceType, number> = { L: 1, A: 1, M: 1, S: 1, B: 1, P: 1, E: 1, K: 1, H: 2, G: 2, C: 2, T: 7 };
const POOL: PieceType[] = ['M', 'C', 'C', 'H', 'H', 'E', 'G', 'G', 'K', 'T', 'T', 'T', 'T', 'A', 'P', 'B'];

function randomPosition(): { s: GameState; specs: string[] } {
  const s = initialState();
  s.board.fill(null);
  s.pieces = [];
  const specs: string[] = [];
  const put = (type: PieceType, side: Side, t: number, ranger = false) => {
    const id = s.pieces.length;
    s.pieces.push({ id, type, side, zone: 'board', pos: t, ranger, revealed: ranger, veteran: false, stunUntil: 0 });
    s.board[t] = id;
    specs.push(`${side[0]}${type}${ranger ? '!' : ''} ${tileName(t)}`);
  };
  const castleTiles = (side: Side) => Array.from({ length: 90 }, (_, t) => t).filter((t) => inCastle(side, t));
  for (const side of ['red', 'green'] as Side[]) {
    put('L', side, pick(castleTiles(side)));
    const n = 4 + Math.floor(rand() * 6);
    const used: Partial<Record<PieceType, number>> = { L: 1 };
    for (let i = 0; i < n; i++) {
      const type = pick(POOL);
      // Never more pieces of a kind than a real army has.
      if ((used[type] ?? 0) >= MAX_OF[type]) continue;
      used[type] = (used[type] ?? 0) + 1;
      let t: number;
      let tries = 0;
      do {
        t = type === 'A' ? pick(castleTiles(side)) : idx(Math.floor(rand() * 9), Math.floor(rand() * 10));
      } while (s.board[t] !== null && ++tries < 50);
      if (s.board[t] !== null) continue;
      put(type, side, t, type === 'T' && rand() < 0.2);
    }
  }
  s.turn = rand() < 0.6 ? 'red' : 'green';
  return { s, specs };
}

// Moves that win on the spot (killing or capturing the Lord, by any means).
// Puzzles never need a HURRAH!! charge (no microphone needed to solve them).
const lordKills = (s: GameState) =>
  legalMoves(s).filter((m) => !m.charge && m.kind !== 'skip' && applyMove(s, m).state.result?.winner === s.turn);

/** Lord kills by a piece standing right next to the Lord are too easy. */
const interesting = (s: GameState, m: Move) => {
  const lord = s.pieces.find((p) => p.type === 'L' && p.side !== s.turn)!.pos!;
  return m.kind === 'fire' || m.kind === 'pigeon' || (m.from !== null && chebyshev(m.from, lord) >= 2) || ['K', 'H', 'E'].includes(s.pieces[m.piece].type);
};

const key = (m: Move) => `${m.from}-${m.to}-${m.express?.to ?? ''}`;
const sol = (m: Move) => ({
  from: m.from === null ? '' : tileName(m.from),
  to: tileName(m.to),
  ...(m.express ? { express: tileName(m.express.to) } : {}),
});

const puzzles: Puzzle[] = [];
const seen = new Set<string>();
let tries = 0;
const count = (k: Puzzle['kind']) => puzzles.filter((p) => p.kind === k).length;
// Targets: WIN puzzles are slow to verify, so they are off by default (WIN=50 npm run gen:puzzles).
const MATE_TARGET = Number(process.env.MATE ?? 150);
const WIN_TARGET = Number(process.env.WIN ?? 0);
while ((count('mate') < MATE_TARGET || count('win') < WIN_TARGET) && tries < 3_000_000) {
  if (tries % 200_000 === 0) console.log(`tries ${tries}: ${count('mate')} mate, ${count('win')} win`);
  tries++;
  const { s, specs } = randomPosition();
  if (s.result) continue;
  // The defending side must not already be able to kill our Lord (no "who moves first" puzzles).
  if (lordKills({ ...s, turn: s.turn === 'red' ? 'green' : 'red' }).length) continue;
  const sig = specs.slice().sort().join('|') + s.turn;
  if (seen.has(sig)) continue;

  const wantMate = count('mate') < MATE_TARGET;
  const wantWin = count('win') < WIN_TARGET;
  const kills = lordKills(s);
  const uniq = new Map(kills.map((m) => [key(m), m]));
  if (wantMate && uniq.size === 1) {
    const m = [...uniq.values()][0];
    if (!interesting(s, m)) continue;
    seen.add(sig);
    puzzles.push({ id: puzzles.length + 1, kind: 'mate', turn: s.turn, pieces: specs, solution: sol(m) });
    continue;
  }
  // Cheap filter before the costly check: a valuable enemy piece must be capturable.
  const bigCapture = () =>
    legalMoves(s).some((m) => !m.charge && m.kills.some((t) => { const q = s.pieces[s.board[t] ?? -1]; return !!q && q.side !== s.turn && PIECE_VALUE[q.type] >= 5; }));
  if (wantWin && kills.length === 0 && bigCapture()) {
    // "Win material": one capture clearly better than everything else, counting
    // the opponent's best capture replies (quiescence after the move).
    const base = evaluate(s, s.turn);
    const ranked = scoreMoves(s, 1, 3);
    if (ranked.length < 2) continue;
    const [best, second] = ranked;
    if (best.move.charge || best.move.kills.length === 0 || best.score - base < 2.5 || best.score - second.score < 2) continue;
    if (applyMove(s, best.move).state.result) continue;
    seen.add(sig);
    puzzles.push({ id: puzzles.length + 1, kind: 'win', turn: s.turn, pieces: specs, solution: sol(best.move) });
  }
}

// Interleave kinds so consecutive days vary.
const mates = puzzles.filter((p) => p.kind === 'mate');
const wins = puzzles.filter((p) => p.kind === 'win');
const out: Puzzle[] = [];
while (mates.length || wins.length) {
  if (mates.length) out.push(mates.shift()!);
  if (mates.length) out.push(mates.shift()!);
  if (wins.length) out.push(wins.shift()!);
}
out.forEach((p, i) => (p.id = i + 1));
writeFileSync(process.argv[2] ?? 'src/ui/puzzle/puzzles.json', JSON.stringify(out));
console.log(`generated ${out.length} puzzles (${out.filter((p) => p.kind === 'mate').length} mate, ${out.filter((p) => p.kind === 'win').length} win) in ${tries} tries`);
