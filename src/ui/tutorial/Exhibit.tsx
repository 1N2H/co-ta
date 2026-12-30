import { FIELD, RIVER_AT } from '../Board';
import { PIECE_NAMES, type Lang } from '../i18n';
import { Land } from '../Land';
import { PieceSvg, type IconSets } from '../PieceSvg';
import type { Side } from '../../engine';
import type { Icon, Lesson } from './lessons';

const INK = '#1b1512';
const PAPER = '#f6ecd4';
const WOOD = '#cc9a65';

/** The board cleared away: a few big pieces on each side's land, or how to put a piece on a tile. */
export function Exhibit({ show, lang, sets }: { show: NonNullable<Lesson['exhibit']>; lang: Lang; sets: IconSets }) {
  const { w, h } = FIELD;
  const bank = h * RIVER_AT.at;
  return (
    <>
      <svg className="board exhibit" viewBox={`0 0 ${w} ${h}`} role="img" aria-label="Cota">
        {show === 'placing' ? (
          <Placing sets={sets} bank={bank} />
        ) : (
          (['green', 'red'] as Side[]).map((side) => <Army key={side} icons={show[side]} side={side} y={side === 'green' ? 0 : h - bank} depth={bank} lang={lang} sets={sets} />)
        )}
      </svg>
      <Land top="green" {...RIVER_AT} />
    </>
  );
}

function Army({ icons, side, y, depth, lang, sets }: { icons: Icon[]; side: Side; y: number; depth: number; lang: Lang; sets: IconSets }) {
  // Soldiers: the Troops in one row, the Rangers in the other.
  const cut = icons.includes('R') ? icons.indexOf('R') : icons.length > 4 ? icons.length / 2 : 0;
  const rows = cut ? [icons.slice(0, cut), icons.slice(cut)] : [icons];
  const tall = depth / rows.length;
  const size = rows.length > 1 ? 1.62 : 2.2;
  return rows.flatMap((row, r) =>
    row.map((icon, c) => (
      <g key={`${r}${c}`} transform={`translate(${(FIELD.w * (c + 0.5)) / row.length} ${y + tall * (r + 0.46)})`}>
        <g transform={`scale(${size})`}>
          <PieceSvg look={{ type: icon === 'R' ? 'T' : icon, side, ranger: icon === 'R' }} set={sets[side]} />
        </g>
        <text y={size * 0.5 + 0.36} className="exhibit-name">
          {PIECE_NAMES[lang][icon]}
        </text>
      </g>
    )),
  );
}

/** Two good and two bad ways to put a piece down: on a corner of the board drawn large. */
function Placing({ sets, bank }: { sets: IconSets; bank: number }) {
  const cases: { dx: number; dy: number; side: Side }[] = [
    { dx: 0, dy: 0, side: 'green' },
    { dx: 0.5, dy: 0.5, side: 'green' },
    { dx: 0, dy: 0, side: 'red' },
    { dx: 0.34, dy: -0.1, side: 'red' },
  ];
  const zoom = 1.75;
  return cases.map(({ dx, dy, side }, i) => {
    const good = dx === 0;
    const at = [-1, 0, 1];
    return (
      <g key={i} transform={`translate(${FIELD.w * (i % 2 ? 0.75 : 0.25)} ${i < 2 ? bank * 0.52 : FIELD.h - bank * 0.52}) scale(${zoom})`}>
        <rect x={-1.2} y={-1.2} width={2.4} height={2.4} fill={WOOD} stroke={INK} strokeWidth={0.05} />
        {at.map((v) => (
          <path key={v} d={`M-1.2 ${v}H1.2M${v} -1.2V1.2`} stroke={INK} strokeWidth={0.03} opacity={0.6} />
        ))}
        {at.flatMap((x) => at.map((y) => <circle key={`${x}${y}`} cx={x} cy={y} r={0.175} fill={(x + y) % 2 ? PAPER : INK} stroke={INK} strokeWidth={0.03} />))}
        <g transform={`translate(${dx} ${dy})`}>
          <PieceSvg look={{ type: i % 2 ? 'H' : 'C', side }} set={sets[side]} />
        </g>
        <g transform="translate(1.02 -1.02)">
          <circle r={0.27} fill={good ? '#236846' : '#c23b27'} stroke={PAPER} strokeWidth={0.05} />
          <path d={good ? 'M-0.12 0.01L-0.03 0.1L0.13 -0.09' : 'M-0.1 -0.1L0.1 0.1M0.1 -0.1L-0.1 0.1'} fill="none" stroke="#fff" strokeWidth={0.07} strokeLinecap="round" strokeLinejoin="round" />
        </g>
      </g>
    );
  });
}
