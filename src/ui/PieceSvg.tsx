import type { Piece, PieceType, Side } from '../engine';

export type IconSet = 'vn' | 'intl';
/** Each side may use its own symbol set (Asian vs European version); only colour marks the side. */
export type IconSets = Record<Side, IconSet>;

export const SIDE_COLOR: Record<Side, string> = { red: '#d8232a', green: '#1d8a3c' };

const ICON_TYPES: (PieceType | 'R')[] = ['L', 'A', 'M', 'S', 'B', 'P', 'E', 'K', 'H', 'G', 'C', 'T', 'R'];

const base = import.meta.env.BASE_URL;

/** Shared <defs>: one alpha mask per icon so icons can be tinted with any colour. */
export function IconDefs({ set }: { set: IconSet }) {
  return (
    <defs>
      {ICON_TYPES.map((t) => (
        <mask key={t} id={`ico-${set}-${t}`} maskContentUnits="userSpaceOnUse" style={{ maskType: 'alpha' }}>
          <image href={`${base}pieces/${set}/${t}.png`} x={-0.3} y={-0.31} width={0.6} height={0.6} />
        </mask>
      ))}
      <filter id="piece-shadow" x="-30%" y="-30%" width="160%" height="170%">
        <feDropShadow dx="0.03" dy="0.06" stdDeviation="0.04" floodColor="#000" floodOpacity="0.45" />
      </filter>
    </defs>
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
}

export function lookOf(p: Piece, showSecret: boolean, stunned: boolean): PieceLook {
  return {
    type: p.type,
    side: p.side,
    ranger: p.type === 'T' && p.ranger && p.revealed,
    secretRanger: p.type === 'T' && p.ranger && !p.revealed && showSecret,
    stunned,
  };
}

export function PieceSvg({ look, set }: { look: PieceLook; set: IconSet }) {
  const icon = look.ranger ? 'R' : look.type;
  const commander = look.type === 'L' || look.type === 'A' || look.type === 'M';
  const soldier = look.type === 'T';
  const scale = commander ? 1.04 : soldier ? 0.9 : 1;
  return (
    <g transform={`scale(${scale})`} opacity={look.dim ? 0.45 : 1}>
      <path
        d={TOKEN}
        fill="#fbf8ea"
        stroke="#fbf8ea"
        strokeWidth={0.12}
        strokeLinejoin="round"
        filter="url(#piece-shadow)"
      />
      <path d={TOKEN} fill="none" stroke={commander ? '#8a7b52' : '#c9c0a0'} strokeWidth={commander ? 0.03 : 0.015} strokeLinejoin="round" />
      <rect x={-0.4} y={-0.4} width={0.8} height={0.8} fill={SIDE_COLOR[look.side]} mask={`url(#ico-${set}-${icon})`} />
      {look.ranger && <circle cx={0} cy={0.22} r={0.06} fill="#f2e85a" stroke="#9c8f00" strokeWidth={0.012} />}
      {look.secretRanger && (
        <circle cx={0.27} cy={-0.27} r={0.075} fill="#f2e85a" stroke="#9c8f00" strokeWidth={0.015} strokeDasharray="0.03 0.02" />
      )}
      {look.stunned && (
        <g>
          <path d={TOKEN} fill="#5b5b7a" opacity={0.45} />
          <text x={0} y={-0.32} fontSize={0.28} textAnchor="middle">
            💫
          </text>
        </g>
      )}
    </g>
  );
}
