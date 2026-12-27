import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { analyze, replayStates, type GameResult, type GameState, type Side } from '../engine';
import { Board } from './Board';
import { BoardZoom } from './BoardZoom';
import { strings, type Lang } from './i18n';
import { profileStrings } from './online/profileStrings';
import { TurnIcon } from './icons';
import { PieceSvg, lookOf, type IconSets } from './PieceSvg';
import { graveOf, lossesOf } from './losses';
import { ScoresheetActions } from './Scoresheet';
import { resultText, sheetRows, type SheetMeta } from './scoresheet';

interface Props {
  /** Last position of the game, with its full history. */
  final: GameState;
  result: GameResult | null;
  meta: SheetMeta;
  lang: Lang;
  iconSets: IconSets;
  initialFlip: boolean;
  backLabel: string;
  onBack: () => void;
  /** Name line for a side (online: link to the profile, rating change). */
  playerName?: (side: Side) => ReactNode;
}

/** Step through a finished (or saved) game: board, move list and score sheet. */
export function ReplayView({ final: last, result, meta, lang, iconSets, initialFlip, backLabel, onBack, playerName }: Props) {
  const t = strings(lang);
  const p = profileStrings(lang);
  const [i, setI] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [flipped, setFlipped] = useState(initialFlip);

  const states: GameState[] = useMemo(() => {
    try {
      return replayStates(last);
    } catch {
      return [last];
    }
  }, [last]);
  const n = states.length - 1;

  useEffect(() => setI(n > 0 ? n : 0), [n]);
  useEffect(() => {
    if (!playing) return;
    if (i >= n) {
      setPlaying(false);
      return;
    }
    const id = setTimeout(() => setI((x) => Math.min(n, x + 1)), 900);
    return () => clearTimeout(id);
  }, [playing, i, n]);

  // Arrow keys step through the game.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft') setI((x) => Math.max(0, x - 1));
      if (e.key === 'ArrowRight') setI((x) => Math.min(n, x + 1));
      if (e.key === 'Home') setI(0);
      if (e.key === 'End') setI(n);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [n]);

  // Keep the current move in sight, scrolling the list only and never the page.
  const list = useRef<HTMLOListElement>(null);
  useEffect(() => {
    const el = list.current;
    const cur = el?.querySelector('.cur');
    if (!el || !cur) return;
    const a = el.getBoundingClientRect();
    const b = cur.getBoundingClientRect();
    if (b.top < a.top) el.scrollTop -= a.top - b.top;
    else if (b.bottom > a.bottom) el.scrollTop += b.bottom - a.bottom;
  }, [i]);

  const state = states[i];
  const analysis = useMemo(() => (state ? analyze(state) : null), [state]);

  if (!state || !analysis) return null;

  // Written again by today's rules of notation: an old game may have been saved with older ones.
  const h = states.length > 1 ? states[n].history : last.history;
  const lastPly = i > 0 ? h[i - 1].move : null;
  const lastMove = lastPly && lastPly.kind !== 'skip' ? { from: lastPly.from, to: lastPly.to, extra: lastPly.express?.to } : null;

  const grave = (side: Side) =>
    graveOf(state, side).map((x) => (
      <svg key={x.id} viewBox="-0.5 -0.5 1 1" className="grave-piece">
        <PieceSvg look={{ ...lookOf(x, true, false), side: x.diedAs ?? x.side }} set={iconSets[x.diedAs ?? x.side]} />
      </svg>
    ));

  const player = (side: Side) => (
    <div className={`player ${side}`}>
      <span className="pname">{playerName ? playerName(side) : side === 'red' ? meta.red : meta.green}</span>
      <span className="grave inline-grave">{grave(side)}</span>
    </div>
  );

  return (
    <div className="game replay">
      <header className="game-head">
        <button className="ghost" onClick={onBack}>
          {backLabel}
        </button>
        <div className="status over">{result ? resultText(result, lang) : p.replayTitle}</div>
        <button className="ghost" onClick={() => setFlipped((f) => !f)}>
          <TurnIcon /> {t.flip}
        </button>
      </header>
      <div className="game-body replay-body">
        <main className="board-wrap">
          <div className="online-top">
            <div className="players">
              {player(flipped ? 'red' : 'green')}
              {player(flipped ? 'green' : 'red')}
            </div>
          </div>
          <Board
            state={state}
            analysis={analysis}
            sets={iconSets}
            flipped={flipped}
            selectedTile={null}
            targets={new Map()}
            lastMove={lastMove}
            fallen={lossesOf(states[i - 1], state, null)}
            secretSide={null}
          />
          <BoardZoom lang={lang} />
        </main>
        <aside className="side-col right">
          <div className="panel">
            <div className="replay-ctrl">
              <button onClick={() => setI(0)} aria-label={p.start} title={p.start}>
                ⏮
              </button>
              <button onClick={() => setI(Math.max(0, i - 1))} aria-label={p.prev} title={p.prev}>
                ‹
              </button>
              <button
                onClick={() => {
                  // From the last move, Play starts the game over.
                  if (!playing && i >= n) setI(0);
                  setPlaying(!playing);
                }}
                className="primary play" title={playing ? p.pause : p.play}>
                {playing ? `⏸ ${p.pause}` : `▶ ${p.play}`}
              </button>
              <button onClick={() => setI(Math.min(n, i + 1))} aria-label={p.next} title={p.next}>
                ›
              </button>
              <button onClick={() => setI(n)} aria-label={p.end} title={p.end}>
                ⏭
              </button>
            </div>
            <input type="range" min={0} max={n} value={i} onChange={(e) => setI(Number(e.target.value))} className="scrub" />
            <div className="muted small">{p.plyOf(i, n)}</div>
            <h3>{t.moves}</h3>
            <ol className="movelist replay-list" ref={list}>
              {sheetRows(h).map((r) => (
                <li key={r.n}>
                  <span className="n">{r.n}.</span>
                  {(['red', 'green'] as const).map((side, k) => {
                    const at = 2 * (r.n - 1) + k + 1;
                    return r[side] === undefined ? (
                      <span key={side} />
                    ) : (
                      <button key={side} className={`mv ${side} ${at === i ? 'cur' : ''}`} onClick={() => setI(at)}>
                        {r[side]}
                      </button>
                    );
                  })}
                </li>
              ))}
            </ol>
            <ScoresheetActions meta={meta} history={h} result={result} lang={lang} />
          </div>
        </aside>
      </div>
    </div>
  );
}
