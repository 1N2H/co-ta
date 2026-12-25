import { applyMove, other, surroundLevel, tileAfter, tileName, type GameState, type Move, type Piece, type Side } from '../engine';
import { lookOf, type PieceLook } from './PieceSvg';

/** A piece lost on the last move, other than the obvious one on the attacked tile. */
export interface Loss {
  id: number;
  /** Where it was lost, and where it came from when it moved there itself. */
  tile: number;
  from: number | null;
  look: PieceLook;
  captured: boolean;
  /** By a surround (captured or destroyed), not by the attack. */
  surround: boolean;
}

/** The graveyard on `side`'s dais: the enemy pieces that died, first to last. */
export function graveOf(s: GameState, side: Side): Piece[] {
  return s.pieces
    .filter((p) => p.zone === 'dead' && (p.diedAs ?? p.side) === other(side))
    .sort((a, b) => (a.diedAt ?? 0) - (b.diedAt ?? 0));
}

/** What the move from `prev` to `game` cost: pieces that left the board or changed side. */
export function lossesOf(prev: GameState | null | undefined, game: GameState, secretSide: Side | null): Loss[] {
  const last = game.history.at(-1);
  if (!prev || !last || game.history.length !== prev.history.length + 1) return [];
  const { move: m, san } = last;
  const out: Loss[] = [];
  for (const p of prev.pieces) {
    const now = game.pieces[p.id];
    const moved = p.id === m.piece || p.id === m.express?.piece;
    if (!now || !(p.zone === 'board' || (p.zone === 'dais' && moved)) || (now.zone === 'board' && now.side === p.side)) continue;
    if (now.zone === 'dais') continue;
    const tile = tileAfter(prev, m, p.id);
    if (tile === null || tile < 0) continue;
    if (!moved && now.zone !== 'board' && (p.pos === m.to || p.pos === m.express?.to)) continue; // a plain kill
    const captured = now.zone === 'board';
    // A piece that revealed itself or morphed on its last move is shown as what it became.
    const look = lookOf({ ...p, type: now.type, revealed: now.revealed }, secretSide === p.side, false);
    out.push({ id: p.id, tile, from: moved && p.pos !== tile ? p.pos : null, look, captured, surround: captured || san.includes(`{${tileName(tile)}}`) });
  }
  return out;
}

/** Would this move put the moving piece, or lose another of our own, in a surround ("surround warning")? */
export function walksIntoSurround(s: GameState, m: Move): boolean {
  if (m.kind === 'skip') return false;
  const { state, events } = applyMove(s, m, { quiet: true });
  const lost = [...events.destroyed, ...events.captured].some((id) => s.pieces[id].side === s.turn);
  const mover = state.pieces[m.piece];
  return lost || (state.turn === other(s.turn) && mover.zone === 'board' && surroundLevel(state, mover) === 3);
}
