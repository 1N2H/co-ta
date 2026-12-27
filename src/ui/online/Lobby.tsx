import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { collection, doc, limit, onSnapshot, orderBy, query, where } from 'firebase/firestore';
import { call, errorCode, fb } from '../../firebase/client';
import { CLOCK_PRESETS, decodeState, presetById, type PublicGame, type UserProfile } from '../../online/protocol';
import { actorOf } from './useOnlineController';
import { errorText, type OnlineStrings } from './strings';
import { ErrorsCard } from './ErrorsCard';
import { Game, type GameConfig } from '../Game';
import { loadCurrent, type CurrentGame } from '../archive';
import { NotifyRow } from './NotifyRow';
import type { IconSets } from '../PieceSvg';
import { play } from '../sound';
import type { BotLevel } from '../../engine';

interface Props {
  s: OnlineStrings;
  iconSets: IconSets;
  uid: string;
  profile: UserProfile;
  onOpen: (gameId: string) => void;
  onSignOut: () => void;
  /** A guest wants an account. */
  onSignUp: () => void;
}

interface Pastime {
  config: GameConfig;
  resume?: CurrentGame;
  key: number;
}

/** A game against the computer to pass the time: the unfinished one, or a new one at the usual level. */
function pastime(): Pastime {
  const kept = loadCurrent();
  if (kept?.config.mode === 'bot') return { config: kept.config, resume: kept, key: 0 };
  let level: BotLevel = 'normal';
  try {
    level = (JSON.parse(localStorage.getItem('cota.level') || 'null') as BotLevel | null) ?? level;
  } catch {
    /* storage unavailable */
  }
  return { config: { mode: 'bot', humanSide: 'red', level }, key: 0 };
}

export function Lobby({ s, iconSets, uid, profile, onOpen: open, onSignOut, onSignUp }: Props) {
  const [preset, setPreset] = useState('m10');
  const [invitePreset, setInvitePreset] = useState('m10');
  const [rated, setRated] = useState(false);
  const [searching, setSearching] = useState(false);
  const [queuedSlow, setQueuedSlow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [games, setGames] = useState<{ id: string; g: PublicGame }[]>([]);
  const [meanwhile, setMeanwhile] = useState<Pastime | null>(null);
  const poll = useRef<ReturnType<typeof setInterval> | null>(null);

  const onOpen = useCallback(
    (id: string) => {
      setMeanwhile(null);
      open(id);
    },
    [open],
  );
  /** An opponent has turned up: say so, the player may be looking elsewhere. */
  const found = useCallback(
    (id: string) => {
      play('notice');
      onOpen(id);
    },
    [onOpen],
  );

  // Your games
  useEffect(() => {
    const { db } = fb();
    const q = query(collection(db, 'games'), where('uids', 'array-contains', uid), orderBy('updatedAt', 'desc'), limit(15));
    return onSnapshot(
      q,
      (snap) => setGames(snap.docs.map((d) => ({ id: d.id, g: d.data() as PublicGame }))),
      () => setGames([]),
    );
  }, [uid]);

  // While searching, a match found by the other player shows up in our queue entry.
  useEffect(() => {
    if (!searching) return;
    const { db } = fb();
    return onSnapshot(doc(db, 'queue', uid), (snap) => {
      const gameId = snap.data()?.gameId as string | undefined;
      if (gameId) {
        setSearching(false);
        found(gameId);
      }
    });
  }, [searching, uid, found]);

  const stopPolling = () => {
    if (poll.current) clearInterval(poll.current);
    poll.current = null;
  };
  useEffect(() => stopPolling, []);

  const find = async () => {
    setErr(null);
    setSearching(true);
    const once = async () => {
      try {
        const r = await call<{ gameId?: string; queued?: boolean }>('findMatch', { preset });
        if (r.gameId) {
          stopPolling();
          setSearching(false);
          found(r.gameId);
        }
      } catch (e) {
        stopPolling();
        setSearching(false);
        setErr(errorText(s, errorCode(e)));
      }
    };
    await once();
    stopPolling();
    if (presetById(preset)?.clock.kind === 'corr') {
      // Slow games: no need to wait here; the match shows up in "Your games".
      setSearching(false);
      setQueuedSlow(true);
      return;
    }
    // Polling doubles as a heartbeat and widens the rating window after a while.
    poll.current = setInterval(once, 5000);
  };

  const cancel = () => {
    stopPolling();
    setSearching(false);
    call('cancelMatch', {}).catch(() => {});
  };

  // Games waiting for your move first (decoded once per snapshot, not on every render).
  const sortedGames = useMemo(
    () =>
      games
        .map((x) => ({ ...x, mine: x.g.status === 'active' && actorOf(decodeState(x.g.state), x.g.clock.takeover) === (x.g.players.red?.uid === uid ? 'red' : 'green') }))
        .sort((a, b) => Number(b.mine) - Number(a.mine)),
    [games, uid],
  );

  const create = () => {
    setBusy(true);
    setErr(null);
    call<{ gameId: string }>('createGame', { preset: invitePreset, rated })
      .then((r) => onOpen(r.gameId))
      .catch((e) => setErr(errorText(s, errorCode(e))))
      .finally(() => setBusy(false));
  };

  const guest = !!profile.guest;
  const presetSelect = (value: string, set: (v: string) => void) => (
    <select value={value} onChange={(e) => set(e.target.value)} disabled={searching}>
      {CLOCK_PRESETS.map((p) => (
        <option key={p.id} value={p.id}>
          {s.presets[p.id]}
        </option>
      ))}
    </select>
  );

  if (meanwhile)
    return (
      <div className="meanwhile">
        <Game
          key={meanwhile.key}
          config={meanwhile.config}
          resume={meanwhile.resume}
          lang={s.lang}
          iconSets={iconSets}
          onExit={() => setMeanwhile(null)}
          onNew={(level) => setMeanwhile({ config: { ...meanwhile.config, level: level ?? meanwhile.config.level }, resume: undefined, key: meanwhile.key + 1 })}
          top={
            <div className="online-top">
              {searching ? (
                <div className="waiting-note" role="status">
                  <span className="spinner" /> {s.meanwhileNote}
                </div>
              ) : (
                err && <p className="warn">{err}</p>
              )}
            </div>
          }
        />
      </div>
    );

  return (
    <div className="lobby">
      <div className="card profile">
        <div>
          <div className="uname">{profile.username}</div>
          <div className="muted">{s.record(profile.wins, profile.losses, profile.draws)}</div>
        </div>
        {guest ? (
          <button className="primary" onClick={onSignUp}>
            {s.guestUp}
          </button>
        ) : (
          <>
            <div className="big-rating">
              <small>{s.rating}</small>
              {Math.round(profile.rating)}
            </div>
            <button className="ghost small" onClick={onSignOut}>
              {s.signOut}
            </button>
          </>
        )}
        {guest && <p className="muted small guest-note">{s.guestNote}</p>}
      </div>

      <div className="card">
        <h3>{guest ? s.findCasual : s.findMatch}</h3>
        <label>
          {s.timeControl} {presetSelect(preset, setPreset)}
        </label>
        {searching ? (
          <>
            <div className="searching">
              <span className="spinner" /> {s.searching}
              <button onClick={cancel}>{s.cancel}</button>
            </div>
            <button className="primary" onClick={() => setMeanwhile(pastime())}>
              {s.meanwhile}
            </button>
          </>
        ) : (
          <button className="primary big" onClick={find}>
            {guest ? s.findCasual : s.findMatch}
          </button>
        )}
      </div>

      <div className="card">
        <h3>{s.invite}</h3>
        <label>
          {s.timeControl} {presetSelect(invitePreset, setInvitePreset)}
        </label>
        {!guest && (
          <label className="check">
            <input type="checkbox" checked={rated} onChange={(e) => setRated(e.target.checked)} /> {s.rated}
          </label>
        )}
        {rated && <p className="muted small">{s.ratedHint}</p>}
        <button className="primary" onClick={create} disabled={busy}>
          {s.create}
        </button>
      </div>

      {queuedSlow && <p className="card ok">{s.queuedSlow}</p>}
      {err && <p className="warn">{err}</p>}

      <div className="card">
        <h3>{s.myGames}</h3>
        <NotifyRow s={s} uid={uid} />
        {games.length === 0 && <p className="muted">{s.noGames}</p>}
        <ul className="game-list">
          {sortedGames.map(({ id, g, mine }) => {
            const opp = g.players.red?.uid === uid ? g.players.green : g.players.red;
            const res = g.result;
            const mySide = g.players.red?.uid === uid ? 'red' : 'green';
            const outcome = res ? (res.winner === null ? '½' : res.winner === mySide ? '✓' : '✗') : '';
            return (
              <li key={id}>
                <span className={`dot-side ${mySide}`} />
                <span className="gname">
                  {s.vs} {opp ? opp.name : '—'} {outcome}
                </span>
                <span className="muted">
                  {s.presets[CLOCK_PRESETS.find((p) => JSON.stringify(p.clock) === JSON.stringify(g.clock.config))?.id ?? ''] ?? ''} ·{' '}
                  {g.status === 'active' ? (mine ? <b className="your-turn">⏳ {s.yourTurn}</b> : s.theirTurn) : s.status[g.status]}
                </span>
                <button onClick={() => onOpen(id)}>{s.open}</button>
              </li>
            );
          })}
        </ul>
      </div>
      {(profile as { role?: string }).role === 'admin' && <ErrorsCard lang={s.lang} />}
    </div>
  );
}
