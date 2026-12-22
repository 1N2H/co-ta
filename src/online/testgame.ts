// Random finished games within the rules, for tests only.
import { applyMove, cheapestResurrection, checkOffer, chooseResurrected, chooseTile, completeSacrifice, forfeitCharges, initialState, legalMoves, piecesForTile, placeOnTile, placementAllowed, resign, sacrificeEligible, sacrificeable, startSacrifice, tileChoices, vacantTiles, type GameState, type Placement, type Variant } from '../engine';

export const random = (seed: number) => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

export function randomGame(seed: number, variant: Variant = 'standard', maxPlies = 120): GameState {
  const rand = random(seed);
  const pick = <T,>(xs: T[]) => xs[Math.floor(rand() * xs.length)];
  let s = variant === 'beginner' ? initialState({ variant }) : initialState({ rangers: { red: [0, 5], green: [2, 4, 8] } });
  while (!s.result && (s.ply < maxPlies || s.pending)) {
    const p = s.pending;
    if (p?.stage === 'opponent') s = p.mode !== 'tiles' && rand() < 0.5 ? chooseResurrected(s, cheapestResurrection(s, () => 1)) : chooseTile(s, pick(tileChoices(s)));
    else if (p?.mode === 'tiles') s = placeOnTile(s, pick(piecesForTile(s, p.tiles.at(-1)!)).id);
    else if (p) {
      const placements: Placement[] = [];
      for (const piece of p.pieces) placements.push({ piece, tile: pick(vacantTiles(s).filter((t) => !placements.some((x) => x.tile === t) && placementAllowed(s, piece, t, placements))) });
      s = completeSacrifice(s, placements);
    } else {
      const flyer = variant === 'standard' && sacrificeEligible(s, s.turn) ? sacrificeable(s, s.turn).find((q) => q.type === 'K' || q.type === 'P') : undefined;
      if (flyer && !checkOffer(s, [flyer.id])) {
        s = startSacrifice(s, [flyer.id]);
        continue;
      }
      // A weak shout loses the charge and leaves no trace in the history.
      if (s.charges[s.turn] > 0 && rand() < 0.02) s = forfeitCharges(s, 1);
      const ms = legalMoves(s).filter((m) => m.kind !== 'skip' && !m.kills.some((t) => s.pieces[s.board[t]!]?.type === 'L' && s.ply < maxPlies / 2));
      if (!ms.length) return resign(s, s.turn);
      const kills = ms.filter((m) => m.kills.length || m.express?.kills.length);
      const m = pick(kills.length && rand() < 0.6 ? kills : ms);
      s = applyMove(s, m, m.canMorph && rand() < 0.7 ? { morph: pick(['M', 'C', 'H'] as const) } : {}).state;
    }
  }
  return s.result ? s : resign(s, s.turn);
}
