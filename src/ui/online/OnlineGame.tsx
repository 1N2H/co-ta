import { useEffect, useRef, useState } from 'react';
import type { Side } from '../../engine';
import { decodeState, moveLimitMs, type PublicGame } from '../../online/protocol';
import { GameView } from '../Game';
import type { Lang } from '../i18n';
import type { IconSets } from '../PieceSvg';
import { onlineStrings } from './strings';
import { actorOf, useOnlineController } from './useOnlineController';

interface Props {
  gameId: string;
  uid: string;
  lang: Lang;
  iconSets: IconSets;
  onExit: () => void;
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
export function splitLeft(pub: PublicGame, actor: Side, now: number): [number, number] | null {
  const c = pub.clock;
  const st = decodeState(pub.state);
  if (c.config.kind !== 'turn' || !st.pending || actor === st.pending.side || !c.bank || pub.status !== 'active') return null;
  const elapsed = now - c.turnStartedAt;
  const spare = Math.max(0, c.bank[actor] - elapsed);
  const total = (c.limit ?? moveLimitMs(c.config)!) - elapsed;
  return [spare, Math.max(0, total - spare)];
}

export function OnlineGame({ gameId, uid, lang, iconSets, onExit }: Props) {
  const s = onlineStrings(lang);
  const c = useOnlineController(gameId, uid, s, s.oppThinking);
  const [now, setNow] = useState(Date.now());
  const [copied, setCopied] = useState(false);
  const claimed = useRef(-1);

  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(id);
  }, []);

  const pub = c.pub;
  const actor = c.actor ?? actorOf(c.game);
  const left = pub ? timeLeft(pub, actor, now) : { red: 0, green: 0 };

  // Ask the server to rule on an expired clock (it checks with its own time).
  useEffect(() => {
    if (!pub || pub.status !== 'active' || pub.result) return;
    if (left[actor] < -1500 && claimed.current !== pub.version) {
      claimed.current = pub.version;
      c.claimTimeout();
    }
  }, [pub, left, actor, c]);

  const link = `${location.origin}${location.pathname}?game=${gameId}`;

  const player = (side: Side) => {
    const p = pub?.players[side];
    const active = pub?.status === 'active' && !pub.result && actor === side;
    const delta = pub?.ratingDelta?.[side];
    return (
      <div className={`player ${side} ${active ? 'active' : ''}`}>
        <span className="pname">
          {p ? p.name : '…'}
          {c.mySide === side ? ` (${s.you})` : ''}
        </span>
        <span className="prating">{p ? p.rating : ''}</span>
        {delta !== undefined && <span className={`pdelta ${delta >= 0 ? 'up' : 'down'}`}>{delta >= 0 ? `+${delta}` : delta}</span>}
        <span className={`clock ${left[side] < 10_000 && active ? 'low' : ''}`}>
          {pub && pub.clock.config.kind !== 'match' && !active
            ? `${fmt(moveLimitMs(pub.clock.config)!, lang)} ${s.perTurn}`
            : (() => {
                const split = pub && splitLeft(pub, side, now);
                return split && split[0] > 0 ? `${fmt(split[0], lang)} + ${fmt(split[1], lang)}` : fmt(left[side], lang);
              })()}
        </span>
      </div>
    );
  };

  const topSide: Side = c.mySide === 'green' ? 'red' : 'green';
  const top = (
    <div className="online-top">
      {pub?.status === 'waiting' && (
        <div className="invite">
          <div>{s.inviteTitle}</div>
          <div className="invite-row">
            <input readOnly value={link} onFocus={(e) => e.target.select()} />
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
      <div className="players">
        {player(topSide)}
        {player(topSide === 'red' ? 'green' : 'red')}
      </div>
    </div>
  );

  return <GameView c={c} lang={lang} iconSets={iconSets} onExit={onExit} top={top} />;
}
