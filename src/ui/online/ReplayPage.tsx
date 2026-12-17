import { useEffect, useMemo, useState } from 'react';
import { doc, getDoc } from 'firebase/firestore';
import { analyze, other, replayStates, type GameState, type Side } from '../../engine';
import { decodeState, type PublicGame } from '../../online/protocol';
import { fb } from '../../firebase/client';
import { Board } from '../Board';
import { strings, type Lang } from '../i18n';
import { IconDefs, PieceSvg, lookOf, type IconSets } from '../PieceSvg';
import type { ProfileStrings } from './profileStrings';
import { BoardZoom } from '../BoardZoom';

interface Props {
  gameId: string;
  me: string;
  lang: Lang;
  iconSets: IconSets;
  p: ProfileStrings;
  onBack: () => void;
  onProfile: (uid: string) => void;
}

export function ReplayPage({ gameId, me, lang, iconSets, p, onBack, onProfile }: Props) {
  const t = strings(lang);
  const [pub, setPub] = useState<PublicGame | null | undefined>(undefined);
  const [i, setI] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [flipped, setFlipped] = useState(false);

  useEffect(() => {
    getDoc(doc(fb().db, 'games', gameId))
      .then((snap) => {
        const g = snap.exists() ? (snap.data() as PublicGame) : null;
        setPub(g);
        if (g?.players.green?.uid === me) setFlipped(true);
      })
      .catch(() => setPub(null));
  }, [gameId, me]);

  const states: GameState[] = useMemo(() => {
    if (!pub) return [];
    try {
      return replayStates(decodeState(pub.state));
    } catch {
      return [decodeState(pub.state)];
    }
  }, [pub]);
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

  const state = states[i];
  const analysis = useMemo(() => (state ? analyze(state) : null), [state]);

  if (pub === undefined) return <div className="card">…</div>;
  if (!pub || !state || !analysis) return <div className="card">{p.notFound}</div>;

  const final = states[n];
  const h = final.history;
  const last = i > 0 ? h[i - 1].move : null;
  const lastMove = last && last.kind !== 'skip' ? { from: last.from, to: last.to, extra: last.express?.to } : null;
  const sideName = (s: Side) => (s === 'red' ? t.red : t.green);
  const result = pub.result
    ? pub.result.winner
      ? `${t.winner(sideName(pub.result.winner))} — ${t.reasons[pub.result.reason]}`
      : `${t.draw} — ${t.reasons[pub.result.reason]}`
    : '';

  const grave = (side: Side) =>
    state.pieces
      .filter((x) => x.zone === 'dead' && (x.diedAs ?? x.side) === other(side))
      .map((x) => (
        <svg key={x.id} viewBox="-0.5 -0.5 1 1" className="grave-piece">
          <IconDefs set={iconSets[x.diedAs ?? x.side]} />
          <PieceSvg look={{ ...lookOf(x, true, false), side: x.diedAs ?? x.side }} set={iconSets[x.diedAs ?? x.side]} />
        </svg>
      ));

  const player = (side: Side) => {
    const pl = pub.players[side];
    const d = pub.ratingDelta?.[side];
    return (
      <div className={`player ${side}`}>
        <span className="pname">
          {pl ? (
            <button className="linkish light" onClick={() => onProfile(pl.uid)}>
              {pl.name}
            </button>
          ) : (
            '—'
          )}
        </span>
        <span className="prating">{pl?.rating}</span>
        {d !== undefined && <span className={`pdelta ${d >= 0 ? 'up' : 'down'}`}>{d >= 0 ? `+${d}` : d}</span>}
        <span className="grave inline-grave">{grave(side)}</span>
      </div>
    );
  };

  return (
    <div className="game replay">
      <header className="game-head">
        <button className="ghost" onClick={onBack}>
          {p.back}
        </button>
        <div className="status over">{result || p.replayTitle}</div>
        <button className="ghost" onClick={() => setFlipped((f) => !f)}>
          ⟲ {t.flip}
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
            secretSide={null}
            onTileClick={() => {}}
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
              <button onClick={() => setPlaying((x) => !x)} className="primary play" title={playing ? p.pause : p.play}>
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
            <ol className="movelist replay-list">
              {h.map((e, k) => (
                <li key={k} className={k === i - 1 ? 'cur' : ''}>
                  <button className={`mv ${e.side}`} onClick={() => setI(k + 1)}>
                    {e.side === 'red' ? `${Math.floor(e.ply / 2) + 1}. ` : `${Math.floor(e.ply / 2) + 1}… `}
                    {e.san}
                  </button>
                </li>
              ))}
            </ol>
          </div>
        </aside>
      </div>
    </div>
  );
}
