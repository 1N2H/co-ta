import { useState } from 'react';
import { CLOCK_PRESETS } from '../../online/protocol';
import type { Lang } from '../i18n';
import { useGames, type GameRow } from './data';
import type { ProfileStrings } from './profileStrings';
import type { OnlineStrings } from './strings';

const presetName = (s: OnlineStrings, g: GameRow['g']) => {
  const id = CLOCK_PRESETS.find((p) => JSON.stringify(p.clock) === JSON.stringify(g.clock.config))?.id;
  return id ? s.presets[id] : '';
};

export function GameList({
  rows,
  lang,
  p,
  s,
  onReplay,
  onProfile,
}: {
  rows: GameRow[];
  lang: Lang;
  p: ProfileStrings;
  s: OnlineStrings;
  onReplay: (id: string) => void;
  onProfile: (uid: string) => void;
}) {
  if (rows.length === 0) return <p className="muted">{p.noGames}</p>;
  return (
    <ul className="history">
      {rows.map((r) => {
        const delta = r.g.ratingDelta?.[r.side];
        return (
          <li key={r.id}>
            <span className={`res ${r.outcome}`}>{r.outcome ? p[r.outcome] : ''}</span>
            <span className="h-main">
              <span className={`dot-side ${r.side}`} />{' '}
              {r.opponent ? (
                <button className="linkish" onClick={() => onProfile(r.opponent!.uid)}>
                  {r.opponent.name}
                </button>
              ) : (
                '—'
              )}{' '}
              <span className="muted">({r.opponent?.rating ?? ''})</span>
              <span className="muted small h-meta">
                {new Date(r.g.updatedAt).toLocaleDateString(lang)} · {presetName(s, r.g)} · {r.g.rated ? p.ratedTag : p.unratedTag}
                {delta !== undefined ? ` · ${delta >= 0 ? '+' : ''}${delta}` : ''}
              </span>
            </span>
            <button className="small" onClick={() => onReplay(r.id)}>
              {p.replay}
            </button>
          </li>
        );
      })}
    </ul>
  );
}

const FILTERS: Record<string, (r: GameRow) => boolean> = {
  all: () => true,
  rated: (r) => r.g.rated,
  unrated: (r) => !r.g.rated,
  win: (r) => r.outcome === 'win',
  loss: (r) => r.outcome === 'loss',
  draw: (r) => r.outcome === 'draw',
  red: (r) => r.side === 'red',
  green: (r) => r.side === 'green',
};

/** Past games, newest first; Regular accounts apply one filter at a time. */
export function HistoryPage({ uid, lang, p, s, onReplay, onProfile }: { uid: string; lang: Lang; p: ProfileStrings; s: OnlineStrings; onReplay: (id: string) => void; onProfile: (uid: string) => void }) {
  const games = useGames(uid);
  const [filter, setFilter] = useState('all');
  const rows = (games ?? []).filter((r) => r.outcome).filter(FILTERS[filter]);
  return (
    <div className="card">
      <h3>{p.history}</h3>
      <label className="inline">
        {p.filter}
        <select value={filter} onChange={(e) => setFilter(e.target.value)}>
          {Object.keys(FILTERS).map((k) => (
            <option key={k} value={k}>
              {p.filters[k]}
            </option>
          ))}
        </select>
        <span className="muted small">{p.filterTier}</span>
      </label>
      {games === null ? <p>…</p> : <GameList rows={rows} lang={lang} p={p} s={s} onReplay={onReplay} onProfile={onProfile} />}
    </div>
  );
}
