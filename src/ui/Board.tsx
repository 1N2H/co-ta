import { memo, useLayoutEffect, useRef, type CSSProperties, type MouseEvent } from 'react';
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
  /** `path`: the tiles on the way, for a piece that turns (Horse, Spy, crossing the river). */
  lastMove: { from: number | null; to: number; path?: number[]; extra?: number } | null;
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
  /** Tutorial: the same for the walls, the castles or the river. */
  area?: 'walls' | 'castles' | 'river';
  /** Tutorial: the last move is not allowed; a cross is drawn through it, over this tile. */
  crossed?: number;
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
const LAND = 4.72; // depth of each side's land: it ends just past the tiles of its last row, so that diagonals over the river stay straight
const RIVER = ROWS - 2 * LAND; // open water between rows 5 and 6
const W = COLS + 2 * MX;
const H = ROWS + 2 * MY;

export function tileXY(t: number, flipped: boolean): [number, number] {
  const c = colOf(t);
  const r = rowOf(t);
  const x = flipped ? COLS - 1 - c : c;
  const y = flipped ? r : ROWS - 1 - r;
  return [MX + x + 0.5, MY + y + 0.5];
}

/** The tile under a point of the screen, or null outside the board. */
export function tileAt(svg: Element, clientX: number, clientY: number, flipped: boolean): number | null {
  const box = svg.getBoundingClientRect();
  const x = Math.floor(((clientX - box.left) / box.width) * W - MX);
  const y = Math.floor(((clientY - box.top) / box.height) * H - MY);
  if (!(x >= 0 && x < COLS && y >= 0 && y < ROWS)) return null;
  return idx(flipped ? COLS - 1 - x : x, flipped ? y : ROWS - 1 - y);
}

/** The river's upper bank and width, as shares of the board's height. */
export const RIVER_AT = { at: (MY + LAND) / H, depth: RIVER / H };
/** Size of the drawing, in tiles. */
export const FIELD = { w: W, h: H };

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
      height={LAND + 2 * BLEED}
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
      <rect x={MX} y={MY} width={COLS} height={LAND} fill="url(#wood)" />
      <rect x={MX} y={H - MY - LAND} width={COLS} height={LAND} fill="url(#wood)" />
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

/** Outline of a castle's wall, bastions included (drawn in scripts/art/draw.js), around its middle tile. */
const wall = (cy: number) => {
  const cx = MX + 4.5;
  const r = 1.433;
  return `M${cx - r} ${cy - r}h${r - 0.35}v-0.117h0.7v0.117h${r - 0.35}v${r - 0.35}h0.117v0.7h-0.117v${r - 0.35}h${0.35 - r}v0.117h-0.7v-0.117h${0.35 - r}v${0.35 - r}h-0.117v-0.7h0.117Z`;
};

type LastMove = Props['lastMove'];

/** Where a move starts, turns and ends. */
export function route(from: number, m: { to: number; path?: number[] }): number[] {
  const all = [from, ...(m.path?.length ? m.path : [m.to])];
  const way = (i: number) => `${Math.sign(colOf(all[i + 1]) - colOf(all[i]))},${Math.sign(rowOf(all[i + 1]) - rowOf(all[i]))}`;
  return all.filter((_, i) => i === 0 || i === all.length - 1 || way(i - 1) !== way(i));
}

/** A slide takes this long (index.css), and a little more for every turn on the way. */
const SLIDE_MS = 280;
const slideMs = (m: LastMove) => SLIDE_MS + (m && m.from !== null && m.from >= 0 ? (route(m.from, m).length - 2) * 130 : 0);

/**
 * A piece that turns on its way is shown going that way (author): a Horse diagonally, straight,
 * diagonally. Other pieces just slide (index.css). Nothing happens when the piece is there
 * already, dropped by hand.
 */
function useTurns(svg: { current: SVGSVGElement | null }, state: GameState, held: Props['held'], lastMove: LastMove, flipped: boolean) {
  const seen = useRef<{ at: Map<number, number>; move: LastMove }>({ at: new Map(), move: null });
  const film = useRef<Animation[]>([]);
  useLayoutEffect(() => {
    const was = seen.current;
    const at = new Map(state.pieces.filter((p) => p.zone === 'board').map((p) => [p.id, held?.piece === p.id ? held.tile : p.pos!]));
    seen.current = { at, move: lastMove };
    if (was.move === lastMove) return;
    for (const a of film.current) a.finish();
    film.current = [];
    if (!lastMove || lastMove.from === null || lastMove.from < 0 || !svg.current?.animate || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const way = route(lastMove.from, lastMove);
    if (way.length < 3) return;
    const steps = way.slice(1).map((t, i) => Math.max(Math.abs(colOf(t) - colOf(way[i])), Math.abs(rowOf(t) - rowOf(way[i]))));
    const total = steps.reduce((a, b) => a + b, 0);
    const go = (el: SVGElement | null, x0: number, y0: number) => {
      if (!el) return;
      let gone = 0;
      const frames = way.map((t, i) => {
        gone += i ? steps[i - 1] : 0;
        const [x, y] = tileXY(t, flipped);
        return { transform: `translate(${x - x0}px, ${y - y0}px)`, offset: gone / total };
      });
      el.style.transition = 'none';
      const a = el.animate(frames, { duration: slideMs(lastMove), easing: 'ease-in-out' });
      a.onfinish = () => (el.style.transition = '');
      film.current.push(a);
    };
    const piece = state.board[lastMove.to];
    if (piece !== null && was.at.get(piece) === lastMove.from) go(svg.current.querySelector(`[data-piece="${piece}"]`), 0, 0);
    // It walked into a surround: what is seen going is the piece about to die.
    else go(svg.current.querySelector(`[data-from="${lastMove.from}"]`), ...tileXY(lastMove.to, flipped));
  });
}

/** Drawn again only when something on it changes: callers keep their maps, sets and lists stable. */
export const Board = memo(function Board({ state, analysis, sets, flipped, selectedTile, targets, targetSide = state.turn, labels, lastMove, secretSide, setupPick, marked, ghosts, fallen, traps, ready, danger, spotlight, lifted, held, area, crossed, onTileClick }: Props) {
  const xy = (t: number) => tileXY(t, flipped);
  const svg = useRef<SVGSVGElement>(null);
  useTurns(svg, state, held, lastMove, flipped);
  const click = (e: MouseEvent<SVGRectElement>) => {
    const t = tileAt(e.currentTarget.ownerSVGElement!, e.clientX, e.clientY, flipped);
    if (t !== null) onTileClick?.(t);
  };
  const highlight = [];
  if (lastMove) {
    // A stripe of ink from where the piece stood to where it is now.
    if (lastMove.from !== null && lastMove.from >= 0) {
      const way = route(lastMove.from, lastMove).map(xy);
      highlight.push(<path key="trail" d={`M${way.map(([x, y]) => `${x} ${y}`).join('L')}`} fill="none" strokeLinejoin="round" stroke={GOLD} strokeWidth={0.3} strokeLinecap="round" />);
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
        <g key={p.id} data-piece={p.id} className={`piece ${placed && !held.slide ? 'placed' : ''} ${lifted === p.id ? 'lifted' : ''}`} style={{ transform: `translate(${x}px, ${y}px)` }}>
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
    <svg className="board" ref={svg} viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Cota board" style={{ '--wait': `${(slideMs(lastMove) - SLIDE_MS) / 1000}s` } as CSSProperties}>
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
            <g className={f.from === null ? undefined : 'fall-slide'} data-from={f.from ?? undefined} style={slide}>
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
      {((spotlight && spotlight.length > 0) || area) && (
        <g className="spotlight" pointerEvents="none">
          <mask id="spot-mask" maskUnits="userSpaceOnUse" x={0} y={0} width={W} height={H}>
            <rect x={0} y={0} width={W} height={H} fill="#fff" />
            {area === 'river' && <rect x={0} y={MY + LAND} width={W} height={RIVER} fill="#000" />}
            {(area === 'walls' || area === 'castles') && [MY + 1.5, H - MY - 1.5].map((y) => <path key={y} d={wall(y)} fill={area === 'castles' ? '#000' : 'none'} stroke="#000" strokeWidth={0.22} />)}
            {spotlight?.map((t) => {
              const [x, y] = xy(t);
              return <rect key={t} x={x - 0.505} y={y - 0.505} width={1.01} height={1.01} fill="#000" />;
            })}
          </mask>
          <rect x={MX - 0.05} y={MY - 0.05} width={COLS + 0.1} height={ROWS + 0.1} fill={INK} opacity={0.66} mask="url(#spot-mask)" />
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
      {crossed !== undefined && lastMove && (
        <g transform={`translate(${xy(crossed).join(' ')})`} className="mark fallen">
          <path key={state.history.length} className="fall-x" d="M -0.7 -0.7 L 0.7 0.7 M 0.7 -0.7 L -0.7 0.7" stroke={DANGER} strokeWidth={0.2} strokeLinecap="round" />
        </g>
      )}
      {traps && [...traps].map((t) => {
        const [x, y] = xy(t);
        return (
          <g key={`t${t}`} transform={`translate(${x + 0.3} ${y - 0.3})`} className="mark trap">
            <circle r={0.15} fill="#c23b27" stroke={PAPER} strokeWidth={0.03} />
            <path d="M 0 -0.08 L 0 0.02 M 0 0.075 L 0 0.08" stroke="#fff" strokeWidth={0.045} strokeLinecap="round" />
          </g>
        );
      })}
      {onTileClick && <rect className="clicks" x={MX} y={MY} width={COLS} height={ROWS} fill="transparent" onClick={click} />}
    </svg>
    <Land top={flipped ? 'red' : 'green'} {...RIVER_AT} />
    </>
  );
});
