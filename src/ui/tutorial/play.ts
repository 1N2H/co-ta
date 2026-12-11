import { applyMove, initialState, movesForPiece, parseTile, type GameState, type Move, type PieceType, type Side } from '../../engine';
import type { DemoMove, Lesson } from './lessons';

/** Build the lesson's position on an empty board. */
export function lessonState(l: Lesson): GameState {
  if (l.pieces === 'full') return initialState();
  const s = initialState();
  s.board.fill(null);
  s.pieces = [];
  for (const spec of l.pieces) {
    const [code, where] = spec.split(' ');
    const side: Side = code[0] === 'r' ? 'red' : 'green';
    const type = code[1] as PieceType;
    const ranger = code.endsWith('!');
    const pos = where === 'dais' ? null : parseTile(where);
    const id = s.pieces.length;
    s.pieces.push({ id, type, side, zone: pos === null ? 'dais' : 'board', pos, ranger, revealed: ranger, veteran: false, stunUntil: 0 });
    if (pos !== null) s.board[pos] = id;
  }
  return s;
}

/** Find the engine move for a demo step (the moving side is given the turn). */
export function demoMove(s: GameState, d: DemoMove): { state: GameState; move: Move } | null {
  let pieceId: number | null;
  if (d.from.startsWith('dais:')) {
    const t = d.from.slice(5);
    pieceId = s.pieces.find((p) => p.zone === 'dais' && p.type === t)?.id ?? null;
  } else pieceId = s.board[parseTile(d.from)];
  if (pieceId === null) return null;
  const st: GameState = { ...s, turn: s.pieces[pieceId].side, result: null };
  const to = parseTile(d.to);
  const ms = movesForPiece(st, pieceId)
    .filter((m) => m.to === to && (!d.kind || m.kind === d.kind))
    .filter((m) => (d.express ? m.express?.to === parseTile(d.express) : !m.express))
    .filter((m) => (d.charge === undefined ? true : m.charge === d.charge))
    .sort((a, b) => a.charge - b.charge);
  const move = ms[0];
  if (!move) return null;
  return { state: applyMove(st, move).state, move };
}

