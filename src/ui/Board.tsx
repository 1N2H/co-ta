import { memo, type CSSProperties, type MouseEvent } from 'react';
import { COLS, FILES, ROWS, colOf, idx, isWhiteTile, rowOf } from '../engine';
import type { Analysis } from '../engine/rules';
import type { GameState, Side } from '../engine';
import grain from '../art/grain.png';
import halfGreen from '../art/half-green.svg';
import halfRed from '../art/half-red.svg';
import { Land } from './Land';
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

const INK = '#1b1512';
const PAPER = '#f6ecd4';
const GOLD = '#ffc53d';
const HURRAH = '#ff9f0a';
const DANGER = '#ff3b30';

/** Possible moves: a lighter red or green, by the piece's own side. */
const TARGET_COLOR: Record<Side, string> = { red: '#f0523d', green: '#35b56a' };

const MX = 0.5; // margins for the coordinates
const MY = 0.46;
const RIVER = 0.6; // open water between ranks 5 and 6
const W = COLS + 2 * MX;
const H = ROWS + RIVER + 2 * MY;

export function tileXY(t: number, flipped: boolean): [number, number] {
  const c = colOf(t);
  const r = rowOf(t);
  const x = flipped ? COLS - 1 - c : c;
  const y = flipped ? r : ROWS - 1 - r;
  return [MX + x + 0.5, MY + y + 0.5 + (y >= ROWS / 2 ? RIVER : 0)];
}

/** The tile under a point of the screen, or null outside the tiles (the river is not a tile). */
export function tileAt(svg: Element, clientX: number, clientY: number, flipped: boolean): number | null {
  const box = svg.getBoundingClientRect();
  const x = Math.floor(((clientX - box.left) / box.width) * W - MX);
  let v = ((clientY - box.top) / box.height) * H - MY;
  if (v >= ROWS / 2) {
    if (v < ROWS / 2 + RIVER) return null;
    v -= RIVER;
  }
  const y = Math.floor(v);
  if (!(x >= 0 && x < COLS && y >= 0 && y < ROWS)) return null;
  return idx(flipped ? COLS - 1 - x : x, flipped ? y : ROWS - 1 - y);
}

/** Width of a tile as a share of the board's width. */
export const TILE = 1 / W;

/** The walls stick out of the drawing of a half by this much (see scripts/art/draw.js). */
const BLEED = 0.15;

/** Both halves and the coordinates: only change when the board is turned. The river shows through from the land behind. */
const Ground = memo(function Ground({ flipped }: { flipped: boolean }) {
  const half = (href: string, atTop: boolean) => (
    <image
      href={href}
      x={MX - BLEED}
      y={MY - BLEED}
      width={COLS + 2 * BLEED}
      height={ROWS / 2 + 2 * BLEED}
      transform={atTop ? undefined : `rotate(180 ${W / 2} ${H / 2})`}
    />
  );
  const coords = [];
  for (let c = 0; c < COLS; c++) {
    const [x] = tileXY(idx(c, 0), flipped);
    for (const y of [H - 0.11, 0.31]) coords.push(<text key={`f${c}${y}`} x={x} y={y} className="coord">{FILES[c]}</text>);
  }
  for (let r = 0; r < ROWS; r++) {
    const [, y] = tileXY(idx(0, r), flipped);
    for (const x of [0.2, W - 0.2]) coords.push(<text key={`r${r}${x}`} x={x} y={y + 0.1} className="coord">{r + 1}</text>);
  }
  return (
    <>
      <defs>
        <pattern id="wood" patternUnits="userSpaceOnUse" width={4.2} height={4.2}>
          <image href={grain} width={4.2} height={4.2} />
        </pattern>
      </defs>
      {half(flipped ? halfRed : halfGreen, true)}
      {half(flipped ? halfGreen : halfRed, false)}
      <rect x={MX} y={MY} width={COLS} height={ROWS / 2} fill="url(#wood)" />
      <rect x={MX} y={H - MY - ROWS / 2} width={COLS} height={ROWS / 2} fill="url(#wood)" />
      {coords}
    </>
  );
});

const Tiles = memo(function Tiles({ flipped }: { flipped: boolean }) {
  const tiles = [];
  for (let t = 0; t < COLS * ROWS; t++) {
    const [x, y] = tileXY(t, flipped);
    tiles.push(
      <circle key={`t${t}`} cx={x} cy={y} r={0.175} fill={isWhiteTile(t) ? PAPER : INK} stroke={INK} strokeWidth={0.03} />,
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
    // A stripe of ink from where the piece stood to where it is now.
    const [x2, y2] = xy(lastMove.to);
    if (lastMove.from !== null && lastMove.from >= 0) {
      const [x1, y1] = xy(lastMove.from);
      highlight.push(<path key="trail" d={`M${x1} ${y1}L${x2} ${y2}`} stroke={GOLD} strokeWidth={0.3} strokeLinecap="round" />);
    }
    for (const t of [lastMove.to, lastMove.extra]) {
      if (t === undefined || t < 0) continue;
      const [x, y] = xy(t);
      highlight.push(<rect key={`lm${t}`} x={x - 0.47} y={y - 0.47} width={0.94} height={0.94} rx={0.08} fill={GOLD} opacity={0.75} />);
    }
  }
  if (selectedTile !== null) {
    const [x, y] = xy(selectedTile);
    highlight.push(<rect key="sel" x={x - 0.48} y={y - 0.48} width={0.96} height={0.96} rx={0.04} fill={GOLD} stroke={INK} strokeWidth={0.045} />);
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
          {marked?.has(p.id) && <rect x={-0.48} y={-0.48} width={0.96} height={0.96} rx={0.14} fill={DANGER} opacity={0.55} />}
          <PieceSvg look={{ ...look, secretRanger: look.secretRanger || picked }} set={sets[p.side]} />
        </g>
      );
    });

  const marks = [...targets.entries()].map(([t, kind]) => {
    const [x, y] = xy(t);
    if (kind === 'chosen')
      return <rect key={`m${t}`} x={x - 0.4} y={y - 0.4} width={0.8} height={0.8} rx={0.06} fill="none" stroke={HURRAH} strokeWidth={0.08} className="mark" />;
    const fill = kind === 'charge' ? HURRAH : kind === 'reveal' ? '#f2e85a' : kind === 'deploy' || kind === 'express' ? '#5ad1ff' : TARGET_COLOR[targetSide];
    // Over a tile the dot covers it; over an enemy it leaves the piece recognisable.
    const r = state.board[t] === null ? 0.225 : 0.145;
    return (
      <g key={`m${t}`} className="mark target">
        <circle cx={x} cy={y} r={r} fill={PAPER} stroke={INK} strokeWidth={0.035} />
        <circle cx={x} cy={y} r={r * 0.7} fill={fill} />
      </g>
    );
  });

  return (
    <>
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
          <circle key={`f${f.tile}-${state.history.length}`} cx={x} cy={y} r={0.46} fill="none" stroke={DANGER} strokeWidth={0.06} strokeDasharray="0.12 0.08" className="mark fallen fall-ring" />
        ) : (
          // Keyed by the move so the effect replays each time: the piece stays while the mover
          // slides in, then dies (author: only after the moving piece has settled).
          <g key={`f${f.tile}-${state.history.length}`} transform={`translate(${x} ${y})`} className="mark fallen">
            <g className={f.from === null ? undefined : 'fall-slide'} style={slide}>
              <g className="fall-body">
                <PieceSvg look={f.look} set={sets[f.look.side]} />
              </g>
            </g>
            <path className="fall-x" d="M -0.26 -0.26 L 0.26 0.26 M 0.26 -0.26 L -0.26 0.26" stroke={DANGER} strokeWidth={0.09} strokeLinecap="round" />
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
          <rect x={MX - 0.05} y={MY - 0.05} width={COLS + 0.1} height={ROWS + RIVER + 0.1} fill={INK} opacity={0.66} mask="url(#spot-mask)" />
        </g>
      )}
      {danger && danger.length > 0 &&
        [...danger, ...state.pieces.filter((p) => p.type === 'L' && p.side === state.turn && p.zone === 'board').map((p) => p.pos!)].map((t) => {
          const [x, y] = xy(t);
          const lord = !danger.includes(t);
          return (
            <rect key={`dg${t}`} x={x - 0.46} y={y - 0.46} width={0.92} height={0.92} rx={0.16} fill="none" stroke={DANGER} strokeWidth={lord ? 0.08 : 0.035} strokeDasharray={lord ? undefined : '0.12 0.08'} className={`mark ${lord ? 'danger' : ''}`} />
          );
        })}
      {ready && [...ready].map((t) => {
        const [x, y] = xy(t);
        return <rect key={`r${t}`} x={x - 0.45} y={y - 0.45} width={0.9} height={0.9} rx={0.14} fill="none" stroke={HURRAH} strokeWidth={0.07} className="mark ready" />;
      })}
      {marks}
      {labels && [...labels].map(([t, text]) => {
        const [x, y] = xy(t);
        return (
          <g key={`n${t}`} transform={`translate(${x} ${y})`} className="mark">
            <circle r={0.25} fill={PAPER} stroke={INK} strokeWidth={0.035} />
            <circle r={0.21} fill={TARGET_COLOR[targetSide]} />
            <text y={0.115} textAnchor="middle" fontSize={0.32} fontWeight={800} fill={INK}>
              {text}
            </text>
          </g>
        );
      })}
      {traps && [...traps].map((t) => {
        const [x, y] = xy(t);
        return (
          <g key={`t${t}`} transform={`translate(${x + 0.3} ${y - 0.3})`} className="mark trap">
            <circle r={0.15} fill="#c23b27" stroke={PAPER} strokeWidth={0.03} />
            <path d="M 0 -0.08 L 0 0.02 M 0 0.075 L 0 0.08" stroke="#fff" strokeWidth={0.045} strokeLinecap="round" />
          </g>
        );
      })}
      {onTileClick && <rect className="clicks" x={MX} y={MY} width={COLS} height={ROWS + RIVER} fill="transparent" onClick={click} />}
    </svg>
    <Land top={flipped ? 'red' : 'green'} at={(MY + ROWS / 2) / H} depth={RIVER / H} />
    </>
  );
});
