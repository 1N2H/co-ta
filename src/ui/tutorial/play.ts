import { applyMove, initialState, movesForPiece, parseTile, type GameState, type Move, type PieceType, type Side } from '../../engine';
import type { DemoMove, Lesson } from './lessons';

/** Build a lesson's position on an empty board. */
export function lessonState(pieces: Lesson['pieces']): GameState {
  if (pieces === 'full') return initialState();
  const s = initialState();
  s.board.fill(null);
  s.pieces = [];
  for (const spec of pieces) {
    const [code, where] = spec.split(' ');
    const side: Side = code[0] === 'r' ? 'red' : 'green';
    const type = code[1] as PieceType;
    const revealed = code.endsWith('!');
    const ranger = revealed || code.endsWith('?');
    const zone = where === 'dais' || where === 'dead' ? where : 'board';
    const pos = zone === 'board' ? parseTile(where) : null;
    const id = s.pieces.length;
    s.pieces.push({ id, type, side, zone, pos, ranger, revealed, veteran: false, stunUntil: 0, ...(zone === 'dead' ? { diedAs: side } : {}) });
    if (pos !== null) s.board[pos] = id;
  }
  return s;
}

/** The piece on a tile ("a1") or waiting on the dais ("dais:B"). */
export function pieceAt(s: GameState, from: string): number | null {
  if (!from.startsWith('dais:')) return s.board[parseTile(from)];
  return s.pieces.find((p) => p.zone === 'dais' && p.type === from.slice(5))?.id ?? null;
}

/** Every legal move of a piece, even when it is not its side's turn. */
export function lessonMoves(s: GameState, piece: number): Move[] {
  return movesForPiece({ ...s, turn: s.pieces[piece].side, result: null }, piece);
}

/** Find the engine move for a demo step (the moving side is given the turn). */
export function demoMove(s: GameState, d: DemoMove): { state: GameState; move: Move } | null {
  const pieceId = pieceAt(s, d.from);
  if (pieceId === null) return null;
  const to = parseTile(d.to);
  const move = lessonMoves(s, pieceId)
    .filter((m) => m.to === to && (!d.kind || m.kind === d.kind))
    .filter((m) => (d.express ? m.express?.to === parseTile(d.express) : !m.express))
    .filter((m) => (d.charge === undefined ? true : m.charge === d.charge))
    .filter((m) => !d.morph || m.canMorph)
    .filter((m) => !d.reveal || m.reveal)
    .sort((a, b) => a.charge - b.charge)[0];
  if (!move) return null;
  const st: GameState = { ...s, turn: s.pieces[pieceId].side, result: null };
  return { state: applyMove(st, move, d.morph ? { morph: d.morph } : {}).state, move };
}

export interface Frame {
  state: GameState;
  move: Pick<Move, 'from' | 'to' | 'path' | 'express'> | null;
  /** The piece whose moves are shown. */
  shown?: number;
  illegal?: true;
}

/** What a lesson shows, picture by picture: the start (once for each piece whose moves are shown), then the position after each demo move. */
export function lessonFrames(l: Lesson): Frame[] {
  const state = lessonState(l.pieces);
  const shown = [l.showMoves ?? []].flat();
  const frames: Frame[] = shown.length ? shown.map((from) => ({ state, move: null, shown: pieceAt(state, from)! })) : [{ state, move: null }];
  for (const d of l.demo ?? []) {
    const r = demoMove(frames.at(-1)!.state, d);
    if (!r) break;
    frames.push(r);
  }
  if (l.then) frames.push({ state: lessonState(l.then), move: null });
  if (l.illegal) {
    const path = l.illegal.path.map(parseTile);
    frames.push({ state, move: { from: path[0], to: path.at(-1)!, path: path.slice(1) }, illegal: true });
  }
  return frames;
}
