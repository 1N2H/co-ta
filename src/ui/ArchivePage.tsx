import { useMemo, useState } from 'react';
import { deleteGame, listGames, rebuild, type SavedGame } from './archive';
import type { GameState, Side } from '../engine';
import type { Lang } from './i18n';
import type { IconSets } from './PieceSvg';
import { ReplayView } from './ReplayView';
import { resultText } from './scoresheet';

const S = {
  vi: {
    title: 'Ván đã chơi',
    hint: 'Các ván chơi với máy và hai người cùng máy được lưu trên thiết bị này; khi chơi xong, nước đi được gửi lên máy chủ (không kèm tên) để máy học. Ván online xem trong Hồ sơ → Lịch sử.',
    empty: 'Chưa có ván nào. Chơi một ván rồi quay lại đây nhé.',
    open: 'Xem lại',
    del: 'Xoá',
    confirm: 'Xoá ván này khỏi thiết bị?',
    plies: (n: number) => `${n} nước`,
    back: '← Menu',
    list: '← Danh sách',
  },
  en: {
    title: 'Played games',
    hint: 'Games against the computer and two-player games on this device are saved here; when they end, their moves go to the server (no names) so the computer can learn. Online games are under Profile → History.',
    empty: 'No games yet. Play one and come back.',
    open: 'Replay',
    del: 'Delete',
    confirm: 'Delete this game from this device?',
    plies: (n: number) => `${n} plies`,
    back: '← Menu',
    list: '← All games',
  },
};

/** The side of the person against the computer; two people sharing a device are both "somebody". */
const mySide = (g: SavedGame): Side | undefined => (['Bạn', 'You'].includes(g.meta[g.view]) ? g.view : undefined);

interface Props {
  lang: Lang;
  iconSets: IconSets;
  onBack: () => void;
  /** Open this game at once and let the computer review it (just played). */
  id?: string;
  onPlayFrom: (s: GameState, side: Side) => void;
}

export function ArchivePage({ lang, iconSets, onBack, id, onPlayFrom }: Props) {
  const s = S[lang];
  const [games, setGames] = useState<SavedGame[]>(listGames);
  const [open, setOpen] = useState<SavedGame | null>(() => games.find((g) => g.id === id) ?? null);
  const final = useMemo(() => {
    if (!open) return null;
    try {
      return rebuild(open);
    } catch {
      return null;
    }
  }, [open]);

  if (open && final)
    return (
      <ReplayView
        final={final}
        result={open.result}
        meta={open.meta}
        lang={lang}
        iconSets={iconSets}
        initialFlip={open.view === 'green'}
        backLabel={s.list}
        onBack={() => setOpen(null)}
        mine={mySide(open)}
        review={open.id === id}
        onPlayFrom={onPlayFrom}
      />
    );

  const date = (ms: number) => new Date(ms).toLocaleString(lang === 'vi' ? 'vi-VN' : 'en-GB', { dateStyle: 'short', timeStyle: 'short' });
  return (
    <div className="online-page archive">
      <button className="ghost back" onClick={onBack}>
        {s.back}
      </button>
      <h1>{s.title}</h1>
      <p className="muted">{s.hint}</p>
      {games.length === 0 && <div className="card">{s.empty}</div>}
      <ul className="archive-list">
        {games.map((g) => (
          <li key={g.id} className="card">
            <div className="archive-main">
              <b>{g.meta.event}</b>
              <span className="muted small">
                {date(g.meta.date)} · {s.plies(g.history.length)}
              </span>
              <span>
                <span className="dot-side red" /> {g.meta.red} · <span className="dot-side green" /> {g.meta.green}
              </span>
              <span className={g.result ? '' : 'muted'}>{resultText(g.result, lang)}</span>
            </div>
            <div className="archive-btns">
              <button className="primary" onClick={() => setOpen(g)}>
                {s.open}
              </button>
              <button
                onClick={() => {
                  if (!confirm(s.confirm)) return;
                  deleteGame(g.id);
                  setGames(listGames());
                }}
              >
                {s.del}
              </button>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
