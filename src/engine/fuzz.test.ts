// Random games, sacrifices included, checked after every ply for what must always hold.
// Found bugs that hand-written cases missed; failures print the seed to reproduce them.
import { describe, expect, it } from 'vitest';
import {
  RANGER_COUNT,
  TROOP_COLS,
  analyze,
  applyMove,
  cheapestResurrection,
  checkOffer,
  checkPlacements,
  chooseResurrected,
  chooseTile,
  completeSacrifice,
  inCastle,
  initialState,
  legalMoves,
  piecesForTile,
  placeOnTile,
  placementAllowed,
  replayStates,
  sacrificeEligible,
  sacrificeable,
  startSacrifice,
  tileChoices,
  vacantTiles,
  type GameState,
  type Placement,
  type Side,
} from './index';
import { publicView } from '../online/protocol';

const random = (seed: number) => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

function consistent(s: GameState) {
  const on = s.pieces.filter((p) => p.zone === 'board');
  for (const p of on) if (p.pos === null || s.board[p.pos] !== p.id) return `piece ${p.id} is not where it says`;
  if (s.board.filter((x) => x !== null).length !== on.length) return 'a piece on the board is not in play';
  if (s.pieces.some((p) => p.zone !== 'board' && p.pos !== null)) return 'a piece out of play has a position';
  if (on.some((p) => p.type === 'L' && !inCastle(p.side, p.pos!)) && !s.result) return 'a Lord left its castle';
  if (!s.result && (['red', 'green'] as Side[]).some((x) => !on.some((p) => p.type === 'L' && p.side === x))) return 'a Lord is gone but the game goes on';
  return null;
}

/** A whole random sacrifice, by either of the opponent's two options. */
function sacrifice(s: GameState, ids: number[], rand: () => number): GameState {
  const pick = <T,>(xs: T[]) => xs[Math.floor(rand() * xs.length)];
  let st = startSacrifice(s, ids);
  if (rand() < 0.5) {
    while (st.pending) {
      st = chooseTile(st, pick(tileChoices(st)));
      st = placeOnTile(st, pick(piecesForTile(st, st.pending!.tiles.at(-1)!)).id);
    }
    return st;
  }
  st = chooseResurrected(st, cheapestResurrection(st, () => 1 + rand()));
  const placements: Placement[] = [];
  for (const piece of st.pending!.pieces) {
    placements.push({ piece, tile: pick(vacantTiles(st).filter((t) => !placements.some((x) => x.tile === t) && placementAllowed(st, piece, t, placements))) });
  }
  expect(checkPlacements(st, placements)).toBeNull(); // each step was allowed, so the whole must be
  return completeSacrifice(st, placements);
}

describe('random games', () => {
  it.each(Array.from({ length: 60 }, (_, i) => i))('game %i', (seed) => {
    const rand = random(seed * 7919 + 17);
    const pick = <T,>(xs: T[]) => xs[Math.floor(rand() * xs.length)];
    const cols = (side: Side) => [...TROOP_COLS].sort(() => rand() - 0.5).slice(0, RANGER_COUNT[side]);
    const basic = seed % 6 === 5;
    let s = initialState(basic ? { variant: 'beginner' } : { rangers: { red: cols('red'), green: cols('green') } });
    for (let i = 0; i < 200 && !s.result; i++) {
      if (sacrificeEligible(s, s.turn) && rand() < 0.35) {
        const mine = sacrificeable(s, s.turn);
        const ids = [...new Set([pick(mine.filter((p) => p.type === 'K' || p.type === 'P')).id, ...mine.filter(() => rand() < 0.25).map((p) => p.id)])];
        if (checkOffer(s, ids) === null) {
          s = sacrifice(s, ids, rand);
          expect(consistent(s)).toBeNull();
          continue;
        }
      }
      const ms = legalMoves(s);
      const kills = ms.filter((m) => m.kills.length > 0);
      const m = kills.length && rand() < 0.3 ? pick(kills) : pick(ms);
      if (m.piece >= 0 && m.kind !== 'swap') expect(analyze(s).stunned[m.piece]).toBe(false);
      const opts = m.canMorph ? { morph: 'C' as const } : {};
      const next = applyMove(s, m, opts).state;
      expect(consistent(next)).toBeNull();
      if (!m.reveal && !next.pieces.some((p, k) => p.zone === 'dead' && s.pieces[k].zone !== 'dead' && p.ranger && !p.revealed)) {
        // What everybody sees must come out the same whether or not Rangers are hiding.
        expect(publicView(next)).toEqual(publicView(applyMove(publicView(s), m, opts).state));
      }
      s = next;
    }
    const again = replayStates(s).at(-1)!;
    expect(again.board).toEqual(s.board);
    expect(again.pieces).toEqual(s.pieces);
  });
});
