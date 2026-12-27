import { PieceSvg, type IconSet } from '../PieceSvg';
import type { Chapter, Icon } from './lessons';

const RED = '#c23b27';
const GREEN = '#236846';

/** Drawings for the chapters that are not about one piece, on a 24×24 field. */
const DRAWINGS: Record<Exclude<Chapter['icon'], Icon>, React.ReactNode> = {
  welcome: (
    <>
      <path d="M5 3v18" stroke="#1b1512" strokeWidth={2} strokeLinecap="round" />
      <path d="M6 4h13l-3.5 4L19 12H6z" fill={RED} />
    </>
  ),
  board: (
    <>
      {[5, 12, 19].map((v) => (
        <path key={v} d={`M5 ${v}H19M${v} 5V19`} stroke="#1b1512" strokeWidth={1.4} />
      ))}
      {[5, 12, 19].flatMap((x, i) => [5, 12, 19].map((y, j) => <circle key={`${x}${y}`} cx={x} cy={y} r={2.5} fill={(i + j) % 2 ? '#fff' : '#1d1d1d'} stroke="#1d1d1d" strokeWidth={0.6} />))}
    </>
  ),
  pieces: (
    <>
      <path d="M4 6h7l1.4 11H2.6z" fill={RED} />
      <path d="M13 8h7l1.4 11h-9.8z" fill={GREEN} stroke="#fbf8ea" strokeWidth={1} />
    </>
  ),
  effects: <path d="M12 12c0-1.6 2.4-1.6 2.4.4 0 3-5 3.2-5-.8 0-4.6 7.8-5 7.8.8 0 6.4-10.8 6.8-10.8-.8 0-6 6-8 10-5.6" fill="none" stroke={RED} strokeWidth={2} strokeLinecap="round" />,
  surround: (
    <>
      {[
        [12, 4],
        [12, 20],
        [4, 12],
        [20, 12],
      ].map(([x, y]) => (
        <circle key={`${x}${y}`} cx={x} cy={y} r={3} fill={RED} />
      ))}
      <circle cx={12} cy={12} r={3.4} fill={GREEN} />
    </>
  ),
  turns: (
    <>
      <path d="M4 9h14M14 5l4 4-4 4" fill="none" stroke={RED} strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" />
      <path d="M20 16H6M10 12l-4 4 4 4" fill="none" stroke={GREEN} strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" />
    </>
  ),
  sacrifice: (
    <>
      <path d="M8 3v14M4 13l4 4 4-4" fill="none" stroke="#1b1512" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" />
      <path d="M16 21V7M12 11l4-4 4 4" fill="none" stroke={RED} strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" />
    </>
  ),
  notation: (
    <>
      <path d="M5 3h14v18H5z" fill="#fffaf0" stroke="#1b1512" strokeWidth={1.6} strokeLinejoin="round" />
      <path d="M8 8h3M8 12h3M8 16h3" stroke={RED} strokeWidth={1.8} strokeLinecap="round" />
      <path d="M13.5 8h3M13.5 12h3M13.5 16h3" stroke={GREEN} strokeWidth={1.8} strokeLinecap="round" />
    </>
  ),
  points: (
    <>
      <path d="M7 3h10v6a5 5 0 0 1-10 0z" fill="#f0b52e" stroke="#1b1512" strokeWidth={1.2} />
      <path d="M7 5H3.5c0 3 1.2 4.6 3.8 5M17 5h3.5c0 3-1.2 4.6-3.8 5M12 14v4M8 20h8" fill="none" stroke="#1b1512" strokeWidth={1.8} strokeLinecap="round" />
    </>
  ),
  ready: <path d="M12 2.5l2.9 6.2 6.8.8-5 4.7 1.3 6.7-6-3.3-6 3.3 1.3-6.7-5-4.7 6.8-.8z" fill="#f0b52e" stroke="#1b1512" strokeWidth={1} strokeLinejoin="round" />,
};

/** The drawing on a chapter's big circle. */
export function ChapterIcon({ icon, set }: { icon: Chapter['icon']; set: IconSet }) {
  if (icon.length === 1) return <PieceIcon icon={icon as Icon} set={set} size={30} />;
  return (
    <svg viewBox="0 0 24 24" width={24} height={24} aria-hidden="true">
      {DRAWINGS[icon as Exclude<Chapter['icon'], Icon>]}
    </svg>
  );
}

/** One red piece, outside the board. */
export function PieceIcon({ icon, set, size }: { icon: Icon; set: IconSet; size: number }) {
  return (
    <svg viewBox="-0.5 -0.5 1 1" width={size} height={size} aria-hidden="true">
      <PieceSvg look={{ type: icon === 'R' ? 'T' : icon, side: 'red', ranger: icon === 'R' }} set={set} />
    </svg>
  );
}
