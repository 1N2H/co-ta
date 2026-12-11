import { useCallback, useEffect, useState } from 'react';
import { onAuthStateChanged, signOut, type User } from 'firebase/auth';
import { doc, onSnapshot, serverTimestamp, updateDoc } from 'firebase/firestore';
import { call, errorCode, fb } from '../../firebase/client';
import type { UserProfile } from '../../online/protocol';
import type { Lang } from '../i18n';
import type { IconSets } from '../PieceSvg';
import { EXPIRY_KEY, SignIn, UsernameForm } from './Account';
import { Lobby } from './Lobby';
import { OnlineGame } from './OnlineGame';
import { errorText, onlineStrings } from './strings';
import { profileStrings } from './profileStrings';
import { ProfilePage } from './ProfilePage';
import { HistoryPage } from './HistoryPage';
import { ReplayPage } from './ReplayPage';
import { SearchPlayers } from './SearchPlayers';
import { Avatar } from './Avatar';

type View = { kind: 'lobby' } | { kind: 'profile'; uid: string } | { kind: 'history' } | { kind: 'search' } | { kind: 'replay'; id: string };

interface Props {
  lang: Lang;
  iconSets: IconSets;
  onExit: () => void;
  /** Game id from an invite link (?game=…). */
  joinId: string | null;
  onJoined: () => void;
}

/** Online section: sign-in, username, lobby and online games. Loaded on demand. */
export default function Online({ lang, iconSets, onExit, joinId, onJoined }: Props) {
  const s = onlineStrings(lang);
  const p = profileStrings(lang);
  const [view, setView] = useState<View>({ kind: 'lobby' });
  const [user, setUser] = useState<User | null | undefined>(undefined);
  const [profile, setProfile] = useState<UserProfile | null | undefined>(undefined);
  const [gameId, setGameId] = useState<string | null>(null);
  const [joinErr, setJoinErr] = useState<string | null>(null);

  useEffect(
    () =>
      onAuthStateChanged(fb().auth, (u) => {
        // "Remember me" for 4 days / 4 weeks: sign out once that time has passed.
        let expiry = 0;
        try {
          expiry = Number(localStorage.getItem(EXPIRY_KEY) || 0);
        } catch {
          /* storage unavailable */
        }
        if (u && expiry && Date.now() > expiry) {
          void signOut(fb().auth);
          return;
        }
        setUser(u);
      }),
    [],
  );

  useEffect(() => {
    if (!user) {
      setProfile(user === null ? null : undefined);
      return;
    }
    return onSnapshot(
      doc(fb().db, 'users', user.uid),
      (snap) => setProfile(snap.exists() ? (snap.data() as UserProfile) : null),
      () => setProfile(null),
    );
  }, [user]);

  const open = useCallback((id: string) => setGameId(id), []);
  const hasProfile = !!profile;

  // Presence (online / idle / offline): stamp lastSeen every minute while visible.
  useEffect(() => {
    if (!user || !hasProfile) return;
    const beat = () => {
      if (document.visibilityState !== 'visible') return;
      updateDoc(doc(fb().db, 'users', user.uid), { lastSeen: serverTimestamp() }).catch(() => {});
    };
    beat();
    const id = setInterval(beat, 60_000);
    document.addEventListener('visibilitychange', beat);
    return () => {
      clearInterval(id);
      document.removeEventListener('visibilitychange', beat);
    };
  }, [user, hasProfile]);

  const join = () => {
    if (!joinId) return;
    setJoinErr(null);
    call('joinGame', { gameId: joinId })
      .then(() => {
        setGameId(joinId);
        onJoined();
      })
      .catch((e) => {
        const code = errorCode(e);
        // Our own room, or a game we already play in: just open it.
        if (code.includes('own-game') || code.includes('not-open')) {
          setGameId(joinId);
          onJoined();
        } else setJoinErr(errorText(s, code));
      });
  };

  const out = () => {
    void signOut(fb().auth);
    setGameId(null);
  };

  if (user === undefined || (user && profile === undefined)) return <div className="online-page loading">…</div>;
  if (!user)
    return (
      <div className="online-page">
        <SignIn s={s} onBack={onExit} />
      </div>
    );
  if (!profile)
    return (
      <div className="online-page">
        <UsernameForm s={s} lang={lang} onSignOut={out} />
      </div>
    );
  if (gameId) return <OnlineGame gameId={gameId} uid={user.uid} lang={lang} iconSets={iconSets} onExit={() => setGameId(null)} />;
  const toProfile = (uid: string) => setView({ kind: 'profile', uid });
  const toReplay = (id: string) => setView({ kind: 'replay', id });
  if (view.kind === 'replay')
    return <ReplayPage gameId={view.id} me={user.uid} lang={lang} iconSets={iconSets} p={p} onBack={() => setView({ kind: 'history' })} onProfile={toProfile} />;
  if (joinId)
    return (
      <div className="online-page">
        <div className="card auth">
          <h2>{s.joinPrompt}</h2>
          <button className="primary big" onClick={join}>
            {s.join}
          </button>
          <button className="ghost" onClick={onJoined}>
            {s.back}
          </button>
          {joinErr && <p className="warn">{joinErr}</p>}
        </div>
      </div>
    );
  const tab = (k: 'lobby' | 'profile' | 'history' | 'search') => (
    <button
      key={k}
      className={view.kind === k && (k !== 'profile' || (view.kind === 'profile' && view.uid === user.uid)) ? 'on' : ''}
      onClick={() => setView(k === 'profile' ? { kind: 'profile', uid: user.uid } : ({ kind: k } as View))}
    >
      {p.tabs[k]}
    </button>
  );
  return (
    <div className="online-page">
      <div className="online-nav">
        <button className="ghost back" onClick={onExit}>
          {s.back}
        </button>
        <button className="me" onClick={() => toProfile(user.uid)}>
          <Avatar id={profile.avatar} size={28} /> {profile.username} · {Math.round(profile.rating)}
        </button>
      </div>
      <nav className="tabs online-tabs">{(['lobby', 'profile', 'history', 'search'] as const).map(tab)}</nav>
      {view.kind === 'lobby' && <Lobby s={s} uid={user.uid} profile={profile} onOpen={open} onSignOut={out} onBack={onExit} />}
      {view.kind === 'profile' && <ProfilePage key={view.uid} uid={view.uid} me={user.uid} lang={lang} p={p} s={s} onReplay={toReplay} onProfile={toProfile} />}
      {view.kind === 'history' && <HistoryPage uid={user.uid} lang={lang} p={p} s={s} onReplay={toReplay} onProfile={toProfile} />}
      {view.kind === 'search' && <SearchPlayers p={p} onProfile={toProfile} />}
    </div>
  );
}
