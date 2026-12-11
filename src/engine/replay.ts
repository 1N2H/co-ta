import { applyMove } from './apply';
import { initialState } from './board';
import { chooseResurrected, chooseTiles, completeSacrifice, startSacrifice } from './sacrifice';
import type { GameState, HistoryEntry, Side } from './types';

/** Columns of each side's Rangers, read from any state of the game (piece ids never change). */
export function rangersOf(s: GameState): Record<Side, number[]> {
  const start = initialState({ variant: s.variant });
  const out: Record<Side, number[]> = { red: [], green: [] };
  for (const p of s.pieces) {
    if (!p.ranger) continue;
    const at = start.pieces[p.id];
    if (at.type === 'T' && at.pos !== null) out[at.side].push(at.pos % 9);
  }
  return out;
}

/** Apply one recorded history entry (used to replay a finished game). */
export function replayEntry(s: GameState, h: HistoryEntry): GameState {
  const m = h.move;
  if (m.kind === 'sacrifice' && m.sacrifice) {
    const sac = m.sacrifice;
    let st = startSacrifice(s, sac.sacrificed);
    st = sac.mode === 'pieces' ? chooseResurrected(st, sac.placements.map((x) => x.piece)) : chooseTiles(st, sac.tiles ?? sac.placements.map((x) => x.tile));
    return completeSacrifice(st, sac.placements);
  }
  return applyMove(s, m, h.morph ? { morph: h.morph } : {}).state;
}

/**
 * Every position of a game, from the start (index 0) to after the last ply.
 * Charges forfeited by a weak "HURRAH!!" leave no history entry, so the charge
 * counters of a replay can differ slightly; the pieces are exact.
 */
export function replayStates(final: GameState): GameState[] {
  let s = initialState({ rangers: rangersOf(final), variant: final.variant });
  const out = [s];
  for (const h of final.history) {
    s = replayEntry(s, h);
    out.push(s);
  }
  return out;
}
