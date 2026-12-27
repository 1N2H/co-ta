import { memo } from 'react';
import type { Piece, PieceType, Side } from '../engine';
import type { PieceFx } from '../engine/rules';

export type IconSet = 'vn' | 'intl';
/** Each side may use its own symbol set (Asian vs European version); only colour marks the side. */
export type IconSets = Record<Side, IconSet>;

export const SIDE_COLOR: Record<Side, string> = { red: '#d8232a', green: '#1d8a3c' };

const ICON_TYPES: (PieceType | 'R')[] = ['L', 'A', 'M', 'S', 'B', 'P', 'E', 'K', 'H', 'G', 'C', 'T', 'R'];

const base = import.meta.env.BASE_URL;

/**
 * One alpha mask per icon, so icons can be tinted with any colour. Rendered once for the
 * whole page (App.tsx); every piece refers to these masks by id.
 */
export function IconMasks({ sets }: { sets: IconSets }) {
  // Avatars always use the Asian symbols; the other set is downloaded only when chosen.
  const used: IconSet[] = [...new Set<IconSet>(['vn', sets.red, sets.green])];
  return (
    <svg width={0} height={0} style={{ position: 'absolute' }} aria-hidden="true">
      <defs>
        {used.flatMap((set) =>
          ICON_TYPES.map((t) => (
            <mask key={`${set}-${t}`} id={`ico-${set}-${t}`} maskContentUnits="userSpaceOnUse" style={{ maskType: 'alpha' }}>
              <image href={`${base}pieces/${set}/${t}.png`} x={-0.3} y={-0.31} width={0.6} height={0.6} />
            </mask>
          )),
        )}
      </defs>
    </svg>
  );
}

// Trapezoid token, narrower at the top (see the piece outline artwork).
const TOKEN = 'M -0.30 -0.36 L 0.30 -0.36 L 0.40 0.34 L -0.40 0.34 Z';

export interface PieceLook {
  type: PieceType;
  side: Side;
  /** Revealed Ranger (shows the insignia on the face). */
  ranger?: boolean;
  /** Hidden Ranger visible only to its owner. */
  secretRanger?: boolean;
  stunned?: boolean;
  dim?: boolean;
  /** Effects on the piece, each coloured by the side that caused it (author's request). */
  fx?: Partial<Record<Glyph, Side>>;
}

export function lookOf(p: Piece, showSecret: boolean, stunned: boolean, fx?: PieceFx): PieceLook {
  const enemy: Side = p.side === 'red' ? 'green' : 'red';
  return {
    fx: fx && {
      boost: fx.boost > 0 ? p.side : undefined,
      discourage: fx.discourage > 0 ? enemy : undefined,
      stun: stunned ? (fx.stunBy ?? enemy) : undefined,
      tied: fx.tiedBy ?? undefined,
    },
    type: p.type,
    side: p.side,
    ranger: p.type === 'T' && p.ranger && p.revealed,
    secretRanger: p.type === 'T' && p.ranger && !p.revealed && showSecret,
    stunned,
  };
}

/** Same picture? Looks are made anew on every render, so they are compared by what they say. */
const sameLook = (a: PieceLook, b: PieceLook) =>
  a.type === b.type &&
  a.side === b.side &&
  !a.ranger === !b.ranger &&
  !a.secretRanger === !b.secretRanger &&
  !a.stunned === !b.stunned &&
  !a.dim === !b.dim &&
  FX_ORDER.every((g) => a.fx?.[g] === b.fx?.[g]);

export const PieceSvg = memo(function PieceSvg({ look, set }: { look: PieceLook; set: IconSet }) {
  const icon = look.ranger ? 'R' : look.type;
  const commander = look.type === 'L' || look.type === 'A' || look.type === 'M';
  const soldier = look.type === 'T';
  const scale = commander ? 1.04 : soldier ? 0.9 : 1;
  return (
    <g transform={`scale(${scale})`} opacity={look.dim ? 0.45 : 1}>
      {/* Drop shadow drawn as two plain shapes: an SVG blur filter on every piece is slow on phones. */}
      <path d={TOKEN} transform="translate(0.03 0.065)" stroke="#000" strokeWidth={0.14} strokeLinejoin="round" opacity={0.13} />
      <path d={TOKEN} transform="translate(0.02 0.04)" stroke="#000" strokeWidth={0.12} strokeLinejoin="round" opacity={0.22} />
      <path d={TOKEN} fill="#fbf8ea" stroke="#fbf8ea" strokeWidth={0.12} strokeLinejoin="round" />
      <path d={TOKEN} fill="none" stroke={commander ? '#8a7b52' : '#c9c0a0'} strokeWidth={commander ? 0.03 : 0.015} strokeLinejoin="round" />
      <rect x={-0.4} y={-0.4} width={0.8} height={0.8} fill={SIDE_COLOR[look.side]} mask={`url(#ico-${set}-${icon})`} />
      {look.ranger && <circle cx={0} cy={0.22} r={0.06} fill="#f2e85a" stroke="#9c8f00" strokeWidth={0.012} />}
      {look.secretRanger && (
        <circle cx={0} cy={0.22} r={0.06} fill="#f2e85a" stroke="#9c8f00" strokeWidth={0.015} strokeDasharray="0.03 0.02" />
      )}
      {look.stunned && <path d={TOKEN} fill="#5b5b7a" opacity={0.45} />}
      {look.fx && <FxBadges fx={look.fx} />}
    </g>
  );
}, (a, b) => a.set === b.set && sameLook(a.look, b.look));

export type Glyph = 'boost' | 'discourage' | 'stun' | 'tied';

/** From the bottom up: what stops the piece first, then what changes its reach. */
const FX_ORDER: Glyph[] = ['stun', 'tied', 'discourage', 'boost'];
const BADGE_R = 0.115;
/** The handcuffs need room between the two rings, or they look like binoculars. */
const badgeWidth = (g: Glyph) => (g === 'tied' ? 0.42 : 2 * BADGE_R);

/** All effects sit on the lower left edge of the piece, stacked upwards (author's request). */
function FxBadges({ fx }: { fx: NonNullable<PieceLook['fx']> }) {
  return FX_ORDER.filter((g) => fx[g]).map((g, i) => {
    const y = 0.29 - i * 0.235;
    const edge = -0.35 - (0.1 * (y + 0.36)) / 0.7; // the piece narrows towards the top
    return <FxBadge key={g} x={edge - 0.03 + badgeWidth(g) / 2} y={y} color={SIDE_COLOR[fx[g]!]} glyph={g} />;
  });
}

/** Small badge in the colour of the side that caused the effect. */
export function FxBadge({ x = 0, y = 0, color, glyph }: { x?: number; y?: number; color: string; glyph: Glyph }) {
  const w = badgeWidth(glyph);
  const line = { stroke: '#fff', strokeWidth: 0.034, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const, fill: 'none' };
  return (
    <g transform={`translate(${x} ${y})`} className={`fx fx-${glyph}`}>
      <rect x={-w / 2} y={-BADGE_R} width={w} height={2 * BADGE_R} rx={BADGE_R} fill={color} stroke="#fff" strokeWidth={0.022} />
      {glyph === 'boost' && <path d="M -0.06 0 H 0.06 M 0 -0.06 V 0.06" {...line} />}
      {glyph === 'discourage' && <path d="M -0.06 0 H 0.06" {...line} />}
      {glyph === 'stun' && <path d={SPIRAL} {...line} strokeWidth={0.026} />}
      {glyph === 'tied' && (
        <>
          <circle cx={-0.108} r={0.056} {...line} strokeWidth={0.03} />
          <circle cx={0.108} r={0.056} {...line} strokeWidth={0.03} />
          <ellipse cx={-0.026} rx={0.03} ry={0.02} {...line} strokeWidth={0.016} />
          <ellipse cx={0.026} rx={0.03} ry={0.02} {...line} strokeWidth={0.016} />
        </>
      )}
    </g>
  );
}

/** The same badge on its own, for the legend. */
export function FxIcon({ glyph }: { glyph: Glyph }) {
  const w = badgeWidth(glyph) + 0.03;
  const h = 2 * BADGE_R + 0.03;
  return (
    <svg className="fxicon" viewBox={`${-w / 2} ${-h / 2} ${w} ${h}`} width={(16 * w) / h} height={16} aria-hidden="true">
      <FxBadge color="#8a7b52" glyph={glyph} />
    </svg>
  );
}

/** Dizzy swirl of a stunned piece. */
const SPIRAL = 'M 0.006 0.000 L 0.007 0.003 L 0.008 0.006 L 0.006 0.010 L 0.003 0.014 L -0.002 0.016 L -0.008 0.017 L -0.014 0.015 L -0.020 0.010 L -0.024 0.003 L -0.026 -0.005 L -0.025 -0.014 L -0.020 -0.023 L -0.012 -0.030 L -0.001 -0.035 L 0.011 -0.035 L 0.023 -0.031 L 0.034 -0.023 L 0.041 -0.012 L 0.045 0.003 L 0.044 0.018 L 0.037 0.033 L 0.025 0.045 L 0.009 0.053 L -0.009 0.055 L -0.027 0.051 L -0.044 0.040 L -0.056 0.025 L -0.064 0.005 L -0.064 -0.017 L -0.056 -0.038 L -0.042 -0.056 L -0.022 -0.068';
