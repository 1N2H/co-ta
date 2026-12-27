import { memo, type CSSProperties, type MouseEvent } from 'react';
import { COLS, FILES, ROWS, colOf, idx, isWhiteTile, rowOf } from '../engine';
import type { Analysis } from '../engine/rules';
import type { GameState, Side } from '../engine';
import { PieceSvg, lookOf, type IconSets, type PieceLook } from './PieceSvg';

/** 'move' covers kills too: the author wants every tile a piece can go to shown the same way. */
export type TargetKind = 'move' | 'charge' | 'reveal' | 'deploy' | 'chosen' | 'express';

interface Props {
  state: GameState;
  analysis: Analysis;
  sets: IconSets;
  flipped: boolean;
  selectedTile: number | null;
  targets: Map<number, TargetKind>;
  /** Side of the piece whose targets are shown (its colour, lighter); the side to move by default. */
  targetSide?: Side;
  /** Tutorial: step numbers on empty tiles, in the colour of `targetSide`. */
  labels?: Map<number, string>;
  lastMove: { from: number | null; to: number; extra?: number } | null;
  secretSide: Side | null;
  setupPick?: Set<number>;
  /** Pieces highlighted for a sacrifice offer. */
  marked?: Set<number>;
  /** Semi-transparent pieces drawn on tiles (sacrifice placements). */
  ghosts?: { tile: number; look: PieceLook }[];
  /** Pieces lost on the last move (killed, destroyed by a surround, or captured), shown where they stood. */
  fallen?: { tile: number; from: number | null; look: PieceLook; captured: boolean }[];
  /** Targets where the moving piece would be surrounded. */
  traps?: Set<number>;
  /** Tiles of the Troops that may charge (HURRAH button). */
  ready?: Set<number>;
  /** Enemy pieces that could kill the Lord of the side to move: they and the Lord are marked. */
  danger?: number[];
  /** Tutorial: darken everything except these tiles. */
  spotlight?: number[];
  /** Piece being dragged: only a faint copy stays on its tile. */
  lifted?: number | null;
  /** Piece just dropped, or a Pigeon that has landed but not yet expressed: drawn on this tile, at once unless `slide`. */
  held?: { piece: number; tile: number; slide?: boolean } | null;
  onTileClick?: (tile: number) => void;
}

/** Possible moves: a lighter red or green, by the piece's own side. The outline keeps them visible on any piece. */
const TARGET_COLOR: Record<Side, { fill: string; line: string }> = {
  red: { fill: '#ff8f86', line: '#a3151b' },
  green: { fill: '#7fe39a', line: '#11602a' },
};

const M = 0.62; // margin for coordinates
const W = COLS + 2 * M;
const H = ROWS + 2 * M;

export function tileXY(t: number, flipped: boolean): [number, number] {
  const c = colOf(t);
  const r = rowOf(t);
  const x = flipped ? COLS - 1 - c : c;
  const y = flipped ? r : ROWS - 1 - r;
  return [M + x + 0.5, M + y + 0.5];
}

/** The tile under a point of the screen, or null outside the tiles. */
export function tileAt(svg: Element, clientX: number, clientY: number, flipped: boolean): number | null {
  const box = svg.getBoundingClientRect();
  const x = Math.floor(((clientX - box.left) / box.width) * W - M);
  const y = Math.floor(((clientY - box.top) / box.height) * H - M);
  if (!(x >= 0 && x < COLS && y >= 0 && y < ROWS)) return null;
  return idx(flipped ? COLS - 1 - x : x, flipped ? y : ROWS - 1 - y);
}

/** Width of a tile as a share of the board's width. */
export const TILE = 1 / W;

/** Wood, river, lines, castles and coordinates: only change when the board is turned. */
const Ground = memo(function Ground({ flipped }: { flipped: boolean }) {
  const xy = (t: number) => tileXY(t, flipped);
  const lineColor = '#f1d34a';
  // River sits between ranks 5 and 6 (centre line is the same when flipped).
  const riverY = M + 5;
  const castle = (side: Side) => {
    const corner = side === 'red' ? idx(3, 0) : idx(3, 7);
    const other = side === 'red' ? idx(5, 2) : idx(5, 9);
    const [x1, y1] = xy(corner);
    const [x2, y2] = xy(other);
    const x = Math.min(x1, x2) - 0.5;
    const y = Math.min(y1, y2) - 0.5;
    return (
      <rect
        key={side}
        x={x + 0.04}
        y={y + 0.04}
        width={3 - 0.08}
        height={3 - 0.08}
        fill="none"
        stroke={side === 'red' ? '#d8232a' : '#17702f'}
        strokeWidth={0.08}
      />
    );
  };

  const lines = [];
  for (let c = 0; c < COLS; c++) {
    // vertical lines per half (they stop at the river)
    for (const [r0, r1] of [
      [0, 4],
      [5, 9],
    ]) {
      const [x, ya] = xy(idx(c, r0));
      const [, yb] = xy(idx(c, r1));
      lines.push(<line key={`v${c}-${r0}`} x1={x} y1={ya} x2={x} y2={yb} stroke={lineColor} strokeWidth={0.05} />);
    }
  }
  for (let r = 0; r < ROWS; r++) {
    const [xa, y] = xy(idx(0, r));
    const [xb] = xy(idx(COLS - 1, r));
    lines.push(<line key={`h${r}`} x1={xa} y1={y} x2={xb} y2={y} stroke={lineColor} strokeWidth={0.05} />);
  }

  const coords = [];
  for (let c = 0; c < COLS; c++) {
    const [x] = xy(idx(c, 0));
    coords.push(
      <text key={`fb${c}`} x={x} y={H - 0.18} className="coord">
        {FILES[c]}
      </text>,
      <text key={`ft${c}`} x={x} y={0.42} className="coord">
        {FILES[c]}
      </text>,
    );
  }
  for (let r = 0; r < ROWS; r++) {
    const [, y] = xy(idx(0, r));
    coords.push(
      <text key={`rl${r}`} x={0.3} y={y + 0.1} className="coord">
        {r + 1}
      </text>,
      <text key={`rr${r}`} x={W - 0.3} y={y + 0.1} className="coord">
        {r + 1}
      </text>,
    );
  }

  return (
    <>
      <rect x={0} y={0} width={W} height={H} rx={0.2} fill="#e9d8b4" />
      <rect x={M - 0.1} y={M - 0.1} width={COLS + 0.2} height={ROWS + 0.2} fill="#c9935a" stroke="#8d6136" strokeWidth={0.05} />
      <rect x={M - 0.1} y={riverY - 0.3} width={COLS + 0.2} height={0.6} fill="#1666d6" />
      <rect x={M - 0.1} y={riverY - 0.07} width={COLS + 0.2} height={0.14} fill="#0c4fb3" opacity={0.6} />
      {lines}
      {castle('red')}
      {castle('green')}
      {coords}
    </>
  );
});

const Tiles = memo(function Tiles({ flipped }: { flipped: boolean }) {
  const tiles = [];
  for (let t = 0; t < COLS * ROWS; t++) {
    const [x, y] = tileXY(t, flipped);
    tiles.push(
      <circle key={`t${t}`} cx={x} cy={y} r={0.2} fill={isWhiteTile(t) ? '#f4f4f4' : '#1d1d1d'} stroke="#00000033" strokeWidth={0.015} />,
    );
  }
  return <>{tiles}</>;
});

/** Drawn again only when something on it changes: callers keep their maps, sets and lists stable. */
export const Board = memo(function Board({ state, analysis, sets, flipped, selectedTile, targets, targetSide = state.turn, labels, lastMove, secretSide, setupPick, marked, ghosts, fallen, traps, ready, danger, spotlight, lifted, held, onTileClick }: Props) {
  const xy = (t: number) => tileXY(t, flipped);
  const click = (e: MouseEvent<SVGRectElement>) => {
    const t = tileAt(e.currentTarget.ownerSVGElement!, e.clientX, e.clientY, flipped);
    if (t !== null) onTileClick?.(t);
  };
  const highlight = [];
  if (lastMove) {
    for (const t of [lastMove.from, lastMove.to, lastMove.extra]) {
      if (t === null || t === undefined || t < 0) continue;
      const [x, y] = xy(t);
      highlight.push(<rect key={`lm${t}`} x={x - 0.47} y={y - 0.47} width={0.94} height={0.94} rx={0.12} fill="#ffe36e" opacity={0.35} />);
    }
  }
  if (selectedTile !== null) {
    const [x, y] = xy(selectedTile);
    highlight.push(<rect key="sel" x={x - 0.48} y={y - 0.48} width={0.96} height={0.96} rx={0.14} fill="#5ad1ff" opacity={0.45} />);
  }

  const pieces = state.pieces
    .filter((p) => p.zone === 'board' && p.pos !== null)
    .map((p) => {
      const placed = held?.piece === p.id;
      const [x, y] = xy(placed ? held.tile : p.pos!);
      const look = lookOf(p, secretSide === p.side, analysis.stunned[p.id], analysis.fx[p.id]);
      const picked = setupPick?.has(p.id);
      return (
        <g key={p.id} className={`piece ${placed && !held.slide ? 'placed' : ''} ${lifted === p.id ? 'lifted' : ''}`} style={{ transform: `translate(${x}px, ${y}px)` }}>
          {marked?.has(p.id) && <rect x={-0.48} y={-0.48} width={0.96} height={0.96} rx={0.14} fill="#ff3b30" opacity={0.55} />}
          <PieceSvg look={{ ...look, secretRanger: look.secretRanger || picked }} set={sets[p.side]} />
        </g>
      );
    });

  const marks = [...targets.entries()].map(([t, kind]) => {
    const [x, y] = xy(t);
    if (kind === 'chosen')
      return <rect key={`m${t}`} x={x - 0.4} y={y - 0.4} width={0.8} height={0.8} rx={0.12} fill="none" stroke="#ff9f0a" strokeWidth={0.08} className="mark" />;
    const own = TARGET_COLOR[targetSide];
    const fill = kind === 'charge' ? '#ff9f0a' : kind === 'reveal' ? '#f2e85a' : kind === 'deploy' || kind === 'express' ? '#5ad1ff' : own.fill;
    return (
      <circle
        key={`m${t}`}
        cx={x}
        cy={y}
        // Over a tile the dot covers it; over an enemy it leaves the piece recognisable.
        r={state.board[t] === null ? 0.21 : 0.15}
        fill={fill}
        stroke={kind === 'move' ? own.line : '#00000066'}
        strokeWidth={kind === 'move' ? 0.035 : 0.02}
        className="mark"
      />
    );
  });

  return (
    <svg className="board" viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Cota board">
      <Ground flipped={flipped} />
      {highlight}
      <Tiles flipped={flipped} />
      {/* Turning the board is a cut (with a short fade), not 39 pieces sliding across each other. */}
      <g key={flipped ? 'green' : 'red'} className="pieces">
        {pieces}
      </g>
      {fallen?.map((f) => {
        const [x, y] = xy(f.tile);
        // It died by its own move: it first slides there, like any other piece.
        const [fx, fy] = f.from === null ? [x, y] : xy(f.from);
        const slide = { '--fx': `${fx - x}px`, '--fy': `${fy - y}px` } as CSSProperties;
        // Captured pieces stay on the board (now the enemy's): just ring them. Dead ones: faded ghost with a red cross.
        return f.captured ? (
          <circle key={`f${f.tile}-${state.history.length}`} cx={x} cy={y} r={0.46} fill="none" stroke="#ff3b30" strokeWidth={0.06} strokeDasharray="0.12 0.08" className="mark fallen fall-ring" />
        ) : (
          // Keyed by the move so the effect replays each time: the piece stays while the mover
          // slides in, then dies (author: only after the moving piece has settled).
          <g key={`f${f.tile}-${state.history.length}`} transform={`translate(${x} ${y})`} className="mark fallen">
            <g className={f.from === null ? undefined : 'fall-slide'} style={slide}>
              <g className="fall-body">
                <PieceSvg look={f.look} set={sets[f.look.side]} />
              </g>
            </g>
            <path className="fall-x" d="M -0.26 -0.26 L 0.26 0.26 M 0.26 -0.26 L -0.26 0.26" stroke="#ff3b30" strokeWidth={0.09} strokeLinecap="round" />
          </g>
        );
      })}
      {ghosts?.map((g) => {
        const [x, y] = xy(g.tile);
        return (
          <g key={`g${g.tile}`} transform={`translate(${x} ${y})`} opacity={0.75} className="mark">
            <PieceSvg look={g.look} set={sets[g.look.side]} />
          </g>
        );
      })}
      {spotlight && spotlight.length > 0 && (
        <g className="spotlight" pointerEvents="none">
          <mask id="spot-mask" maskUnits="userSpaceOnUse" x={0} y={0} width={W} height={H}>
            <rect x={0} y={0} width={W} height={H} fill="#fff" />
            {spotlight.map((t) => {
              const [x, y] = xy(t);
              return <rect key={t} x={x - 0.505} y={y - 0.505} width={1.01} height={1.01} fill="#000" />;
            })}
          </mask>
          <rect x={0} y={0} width={W} height={H} fill="#000" opacity={0.6} mask="url(#spot-mask)" />
        </g>
      )}
      {danger && danger.length > 0 &&
        [...danger, ...state.pieces.filter((p) => p.type === 'L' && p.side === state.turn && p.zone === 'board').map((p) => p.pos!)].map((t) => {
          const [x, y] = xy(t);
          const lord = !danger.includes(t);
          return (
            <rect key={`dg${t}`} x={x - 0.46} y={y - 0.46} width={0.92} height={0.92} rx={0.16} fill="none" stroke="#ff3b30" strokeWidth={lord ? 0.08 : 0.035} strokeDasharray={lord ? undefined : '0.12 0.08'} className={`mark ${lord ? 'danger' : ''}`} />
          );
        })}
      {ready && [...ready].map((t) => {
        const [x, y] = xy(t);
        return <rect key={`r${t}`} x={x - 0.45} y={y - 0.45} width={0.9} height={0.9} rx={0.14} fill="none" stroke="#ff9f0a" strokeWidth={0.07} className="mark ready" />;
      })}
      {marks}
      {labels && [...labels].map(([t, text]) => {
        const [x, y] = xy(t);
        const own = TARGET_COLOR[targetSide];
        return (
          <g key={`n${t}`} transform={`translate(${x} ${y})`} className="mark">
            <circle r={0.24} fill={own.fill} stroke={own.line} strokeWidth={0.035} />
            <text y={0.115} textAnchor="middle" fontSize={0.33} fontWeight={800} fill="#2b2118">
              {text}
            </text>
          </g>
        );
      })}
      {traps && [...traps].map((t) => {
        const [x, y] = xy(t);
        return (
          <g key={`t${t}`} transform={`translate(${x + 0.3} ${y - 0.3})`} className="mark trap">
            <circle r={0.15} fill="#d8232a" stroke="#fff" strokeWidth={0.03} />
            <path d="M 0 -0.08 L 0 0.02 M 0 0.075 L 0 0.08" stroke="#fff" strokeWidth={0.045} strokeLinecap="round" />
          </g>
        );
      })}
      {onTileClick && <rect className="clicks" x={M} y={M} width={COLS} height={ROWS} fill="transparent" onClick={click} />}
    </svg>
  );
});
