import { useEffect, useMemo, useRef, useState } from 'react';
import { accuracy, verdict, type PlyReview, type Side } from '../engine';
import type { Lang } from './i18n';
import type { Reviews } from './reviewer';

const S = {
  vi: {
    ask: 'Máy chấm ván này',
    askHint: (n: number) => `Máy xem lại từng nước, chỉ ra chỗ đi hớ và nước tốt hơn. Mất khoảng ${n} giây.`,
    working: 'Đang chấm…',
    accuracy: 'Độ chính xác',
    mistakes: (n: number) => `${n} nước hớ`,
    blunders: (n: number) => `${n} sai lầm lớn`,
    prev: '‹ Chỗ sai trước',
    next: 'Chỗ sai sau ›',
    clean: 'Máy không tìm thấy nước nào đi hớ. Chơi hay lắm!',
    chart: 'Cơ hội thắng của hai bên sau từng nước',
    red: 'Đỏ',
    green: 'Xanh',
    even: 'cân bằng',
    after: (san: string, red: number) => `${san}: Đỏ ${red}% · Xanh ${100 - red}%`,
    verdict: { mistake: 'Nước hớ', blunder: 'Sai lầm lớn' },
    better: 'Nước tốt hơn:',
    show: 'Xem trên bàn',
    back: 'Quay lại nước đã đi',
    fromTo: (a: number, b: number) => `Cơ hội thắng giảm từ ${a}% xuống ${b}%.`,
  },
  en: {
    ask: 'Let the computer review this game',
    askHint: (n: number) => `It goes over every move, points out mistakes and shows what was better. Takes about ${n} seconds.`,
    working: 'Reviewing…',
    accuracy: 'Accuracy',
    mistakes: (n: number) => (n === 1 ? '1 mistake' : `${n} mistakes`),
    blunders: (n: number) => (n === 1 ? '1 blunder' : `${n} blunders`),
    prev: '‹ Last mistake',
    next: 'Next mistake ›',
    clean: 'The computer found no mistakes. Well played!',
    chart: 'Each side’s chance of winning after every move',
    red: 'Red',
    green: 'Green',
    even: 'even',
    after: (san: string, red: number) => `${san}: Red ${red}% · Green ${100 - red}%`,
    verdict: { mistake: 'Mistake', blunder: 'Blunder' },
    better: 'Better was',
    show: 'Show on the board',
    back: 'Back to the move played',
    fromTo: (a: number, b: number) => `Chance of winning went from ${a}% to ${b}%.`,
  },
};

export const MARK = { mistake: '?', blunder: '??' } as const;
const pct = (x: number) => Math.round(x * 100);
const redChance = (r: PlyReview) => (r.side === 'red' ? r.did : 1 - r.did);

interface Props {
  lang: Lang;
  /** Undefined: nobody has asked for a review yet. */
  reviews: Reviews | undefined;
  /** Notation of every ply. */
  sans: string[];
  bestSan: (ply: number) => string;
  /** Plies played at the position shown. */
  at: number;
  go: (at: number) => void;
  /** Whose mistakes the buttons go through (both sides' when not known). */
  mine?: Side;
  showing: boolean;
  setShowing: (v: boolean) => void;
  start: () => void;
}

/** Below the replay's buttons: how well both sides played, and where it went wrong. */
export function ReviewCard({ lang, reviews, sans, bestSan, at, go, mine, showing, setShowing, start }: Props) {
  const s = S[lang];
  const n = sans.length;
  const wrong = useMemo(() => (reviews ?? []).flatMap((r, i) => (r && verdict(r) && (!mine || r.side === mine) ? [i + 1] : [])), [reviews, mine]);
  if (!reviews)
    return (
      <section className="review">
        <button className="primary" onClick={start}>
          {s.ask}
        </button>
        <p className="muted small">{s.askHint(Math.max(5, Math.round((n * 0.2) / 5) * 5))}</p>
      </section>
    );
  const done = reviews.filter((r) => r !== undefined).length;
  const over = done >= n;
  const now = at > 0 ? reviews[at - 1] : null;
  const bad = verdict(now);
  const count = (side: Side, v: 'mistake' | 'blunder') => reviews.filter((r) => r?.side === side && verdict(r) === v).length;
  const before = wrong.filter((x) => x < at).at(-1);
  const after = wrong.find((x) => x > at);

  return (
    <section className="review">
      {!over ? (
        <div role="status">
          <b>
            {s.working} {done}/{n}
          </b>
          <progress max={n} value={done} />
        </div>
      ) : (
        <div className="review-score">
          {(['red', 'green'] as Side[]).map((side) => {
            const a = accuracy(reviews, side);
            return (
              <div key={side}>
                <span>
                  <i className={`dot-side ${side}`} /> {s[side]}
                </span>
                <b>{a === null ? '—' : `${Math.round(a)}%`}</b>
                <small>
                  {s.accuracy}
                  <br />
                  {s.blunders(count(side, 'blunder'))}
                  <br />
                  {s.mistakes(count(side, 'mistake'))}
                </small>
              </div>
            );
          })}
        </div>
      )}
      <ChanceChart reviews={reviews} sans={sans} at={at} go={go} s={s} />
      {bad && now?.best && (
        <div className={`review-note ${bad}`} role="status">
          <b>
            {MARK[bad]} {s.verdict[bad]}: {sans[at - 1]}
          </b>
          <span>{s.fromTo(pct(now.could), pct(now.did))}</span>
          <span>
            {s.better} <b>{bestSan(at - 1)}</b>
          </span>
          <button onClick={() => setShowing(!showing)} aria-pressed={showing}>
            {showing ? s.back : s.show}
          </button>
        </div>
      )}
      {over && wrong.length === 0 && <p>{s.clean}</p>}
      {wrong.length > 0 && (
        <div className="review-nav">
          <button disabled={before === undefined} onClick={() => go(before!)}>
            {s.prev}
          </button>
          <button disabled={after === undefined} onClick={() => go(after!)}>
            {s.next}
          </button>
        </div>
      )}
    </section>
  );
}

const H = 92;
const RED = '#a32a19';
const GREEN = '#2f9a58';

/** Red's chance above the middle line, Green's below it. A tap goes to that move. */
function ChanceChart({ reviews, sans, at, go, s }: { reviews: Reviews; sans: string[]; at: number; go: (at: number) => void; s: (typeof S)['vi'] }) {
  const box = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(280);
  const [over, setOver] = useState<number | null>(null);
  useEffect(() => {
    const ro = new ResizeObserver(() => box.current && setW(box.current.clientWidth));
    if (box.current) ro.observe(box.current);
    return () => ro.disconnect();
  }, []);
  const n = reviews.length;
  const x = (ply: number) => (n === 0 ? 0 : (ply / n) * (w - 2) + 1);
  const y = (red: number) => 4 + (1 - red) * (H - 8);
  // A ply that was not judged leaves the chances as they were.
  const line = useMemo(() => {
    let last = 0.5;
    return [0.5, ...reviews.map((r) => (last = r ? redChance(r) : last))];
  }, [reviews]);
  const area = `M${x(0)},${y(0.5)} ${line.map((v, i) => `L${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(' ')} L${x(n)},${y(0.5)} Z`;
  const plyAt = (clientX: number) => {
    const b = box.current!.getBoundingClientRect();
    return Math.min(n, Math.max(0, Math.round(((clientX - b.left) / b.width) * n)));
  };
  const read = over ?? at;
  return (
    <div className="chance">
      <div className="chance-plot" ref={box} onPointerMove={(e) => setOver(plyAt(e.clientX))} onPointerLeave={() => setOver(null)} onClick={(e) => go(plyAt(e.clientX))}>
        <svg width={w} height={H} role="img" aria-label={s.chart}>
          <clipPath id="up">
            <rect x={0} y={0} width={w} height={y(0.5)} />
          </clipPath>
          <clipPath id="down">
            <rect x={0} y={y(0.5)} width={w} height={H} />
          </clipPath>
          <path d={area} fill={RED} clipPath="url(#up)" />
          <path d={area} fill={GREEN} clipPath="url(#down)" />
          <line x1={0} x2={w} y1={y(0.5)} y2={y(0.5)} stroke="var(--ink)" strokeWidth={1} />
          <line x1={x(read)} x2={x(read)} y1={0} y2={H} stroke="var(--ink)" strokeWidth={1.5} />
          {reviews.map((r, i) =>
            verdict(r) ? <circle key={i} cx={x(i + 1)} cy={y(line[i + 1])} r={verdict(r) === 'blunder' ? 5 : 4} fill="var(--gold)" stroke="var(--ink)" strokeWidth={1.5} /> : null,
          )}
        </svg>
        <span className="chance-top">{s.red} ▲</span>
        <span className="chance-bottom">{s.green} ▼</span>
      </div>
      <p className="muted small">{read > 0 ? s.after(sans[read - 1], pct(line[read])) : `${s.chart}.`}</p>
    </div>
  );
}
