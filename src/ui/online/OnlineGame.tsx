import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import type { PendingSacrifice, Side } from '../../engine';
import { moveLimitMs, type PublicGame } from '../../online/protocol';
import { GameView } from '../Game';
import type { Lang } from '../i18n';
import type { IconSets } from '../PieceSvg';
import { play } from '../sound';
import { serverNow } from '../../firebase/client';
import { onlineStrings, type OnlineStrings } from './strings';
import { useOnlineController, type OnlineCtrl } from './useOnlineController';

interface Props {
  gameId: string;
  uid: string;
  lang: Lang;
  iconSets: IconSets;
  onExit: () => void;
  /** Go to another game (a rematch that has just been agreed). */
  onOpen: (gameId: string) => void;
  /** After the game: go over it with the computer. */
  onReview: () => void;
}

/** mm:ss for short clocks; days and hours for correspondence games. */
export const fmt = (ms: number, lang: Lang = 'vi') => {
  const total = Math.max(0, Math.ceil(ms / 1000));
  if (total >= 3600) {
    const d = Math.floor(total / 86400);
    const h = Math.floor((total % 86400) / 3600);
    const m = Math.floor((total % 3600) / 60);
    const [dd, hh, mm] = lang === 'vi' ? ['ngày', 'giờ', 'phút'] : ['d', 'h', 'm'];
    return d > 0 ? `${d} ${dd} ${h} ${hh}` : `${h} ${hh} ${m} ${mm}`;
  }
  const m = Math.floor(total / 60);
  const sec = total % 60;
  return `${m}:${sec.toString().padStart(2, '0')}`;
};

/** Time left for each side as of `now` (client clock; the server decides timeouts). */
export function timeLeft(pub: PublicGame, actor: Side, now: number): Record<Side, number> {
  const c = pub.clock;
  const running = pub.status === 'active' && !pub.result;
  const elapsed = running ? now - c.turnStartedAt : 0;
  if (c.config.kind === 'match') {
    return {
      red: c.remaining.red - (actor === 'red' ? elapsed : 0),
      green: c.remaining.green - (actor === 'green' ? elapsed : 0),
    };
  }
  const per = moveLimitMs(c.config)!;
  const lim = c.config.kind === 'turn' ? (c.limit ?? per) : per;
  return { red: actor === 'red' ? lim - elapsed : per, green: actor === 'green' ? lim - elapsed : per };
}

/** Per-move clock while choosing in the opponent's sacrifice: spare time from the last ply + next ply's time. */
export function splitLeft(pub: PublicGame, pending: PendingSacrifice | null, actor: Side, now: number): [number, number] | null {
  const c = pub.clock;
  if (c.config.kind !== 'turn' || !pending || actor === pending.side || !c.bank || pub.status !== 'active') return null;
  const elapsed = now - c.turnStartedAt;
  const spare = Math.max(0, c.bank[actor] - elapsed);
  const total = (c.limit ?? moveLimitMs(c.config)!) - elapsed;
  return [spare, Math.max(0, total - spare)];
}

/** A player's name, rating and running clock. Ticks on its own, so the board is not redrawn. */
function Seat({ side, c, lang, s }: { side: Side; c: OnlineCtrl; lang: Lang; s: OnlineStrings }) {
  const [now, setNow] = useState(serverNow);
  const claimed = useRef({ version: -1, at: 0 });
  useEffect(() => {
    const id = setInterval(() => setNow(serverNow()), 250);
    return () => clearInterval(id);
  }, []);

  const pub = c.pub;
  const actor = c.actor ?? c.game.turn;
  const left = pub ? timeLeft(pub, actor, now) : { red: 0, green: 0 };

  // Ask the server to rule on an expired clock (it checks with its own time); ask again if it disagreed.
  useEffect(() => {
    // (the seat of the side whose clock it is does so)
    if (side !== actor || !pub || pub.status !== 'active' || pub.result || left[actor] >= -1500) return;
    if (claimed.current.version === pub.version && now - claimed.current.at < 4000) return;
    claimed.current = { version: pub.version, at: now };
    c.claimTimeout();
  }, [pub, left, actor, side, c, now]);

  // The last seconds are heard as well as seen, once per turn.
  const warnAt = pub?.clock.config.kind === 'turn' ? 5000 : 10_000;
  const hurry = side === c.mySide && side === actor && pub?.status === 'active' && !pub.result && pub.clock.config.kind !== 'corr' && left[side] < warnAt && left[side] > 0;
  useEffect(() => {
    if (hurry) play('hurry');
  }, [hurry]);

  const p = pub?.players[side];
  const active = pub?.status === 'active' && !pub.result && actor === side;
  const delta = pub?.ratingDelta?.[side];
  const split = active && pub ? splitLeft(pub, c.game.pending, side, now) : null;
  return (
    <div className={`player ${side} ${active ? 'active' : ''}`}>
      <span className="pname">
        {p ? p.name : '…'}
        {c.mySide === side ? ` (${s.you})` : ''}
      </span>
      <span className="prating">{p ? (p.guest ? s.guestTag : p.rating) : ''}</span>
      {delta !== undefined && <span className={`pdelta ${delta >= 0 ? 'up' : 'down'}`}>{delta >= 0 ? `+${delta}` : delta}</span>}
      <span className={`clock ${left[side] < 10_000 && active ? 'low' : ''}`}>
        {pub && pub.clock.config.kind !== 'match' && !active
          ? `${fmt(moveLimitMs(pub.clock.config)!, lang)} ${s.perTurn}`
          : split && split[0] > 0
            ? `${fmt(split[0], lang)} + ${fmt(split[1], lang)}`
            : fmt(left[side], lang)}
      </span>
    </div>
  );
}

/** Whether the device has a connection. */
function useOnline(): boolean {
  return useSyncExternalStore(
    (f: () => void) => {
      window.addEventListener('online', f);
      window.addEventListener('offline', f);
      return () => {
        window.removeEventListener('online', f);
        window.removeEventListener('offline', f);
      };
    },
    () => navigator.onLine,
  );
}

export function OnlineGame({ gameId, uid, lang, iconSets, onExit, onOpen, onReview }: Props) {
  const s = onlineStrings(lang);
  const c = useOnlineController(gameId, uid, s, s.oppThinking);
  const [copied, setCopied] = useState(false);
  const pub = c.pub;
  const online = useOnline();

  // A rematch agreed while we are here (not one found in an old game that was opened again).
  const known = useRef<string | null | undefined>(undefined);
  useEffect(() => {
    if (!pub) return;
    const next = pub.nextGame ?? null;
    if (known.current === null && next) onOpen(next);
    known.current = next;
  }, [pub, onOpen]);

  // Say so in the browser tab when it is our move.
  const mine = pub?.status === 'active' && !pub.result && c.mySide !== null && c.actor === c.mySide;
  useEffect(() => {
    if (!mine) return;
    const title = document.title;
    document.title = `● ${s.yourTurn} — ${title}`;
    return () => {
      document.title = title;
    };
  }, [mine, s]);

  const link = `${location.origin}${location.pathname}?game=${gameId}`;

  const top = (pub?.status === 'waiting' || c.cancel) && (
    <div className="online-top">
      {pub?.status === 'waiting' && (
        <div className="invite">
          <div>{s.inviteTitle}</div>
          <div className="invite-row">
            <input readOnly aria-label={s.inviteTitle} value={link} onFocus={(e) => e.target.select()} />
            <button
              className="primary"
              onClick={() => {
                navigator.clipboard
                  .writeText(link)
                  .then(() => setCopied(true))
                  .catch(() => {});
              }}
            >
              {copied ? s.copied : s.copy}
            </button>
          </div>
        </div>
      )}
      {c.cancel && (
        <button className="small cancel-game" onClick={c.cancel}>
          {s.cancelGame}
        </button>
      )}
    </div>
  );

  if (c.gone)
    return (
      <div className="online-page">
        <div className="card auth">
          <h2>{s.gameGone}</h2>
          <button className="primary big" onClick={onExit}>
            {s.back}
          </button>
        </div>
      </div>
    );
  const shown = {
    ...c,
    error: online || pub?.status === 'finished' ? c.error : s.offline,
    review: pub?.status === 'finished' && c.game.history.length >= 4 ? onReview : undefined,
  };
  return <GameView c={shown} lang={lang} iconSets={iconSets} onExit={onExit} top={top} seat={(side) => <Seat side={side} c={c} lang={lang} s={s} />} />;
}
