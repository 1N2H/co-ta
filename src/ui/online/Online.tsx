import { useCallback, useEffect, useState } from 'react';
import { onAuthStateChanged, signOut, type User } from 'firebase/auth';
import { doc, onSnapshot } from 'firebase/firestore';
import { call, errorCode, fb } from '../../firebase/client';
import type { UserProfile } from '../../online/protocol';
import type { Lang } from '../i18n';
import type { IconSets } from '../PieceSvg';
import { EXPIRY_KEY, SignIn, UsernameForm } from './Account';
import { Lobby } from './Lobby';
import { OnlineGame } from './OnlineGame';
import { errorText, onlineStrings } from './strings';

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
        <UsernameForm s={s} onSignOut={out} />
      </div>
    );
  if (gameId) return <OnlineGame gameId={gameId} uid={user.uid} lang={lang} iconSets={iconSets} onExit={() => setGameId(null)} />;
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
  return (
    <div className="online-page">
      <Lobby s={s} uid={user.uid} profile={profile} onOpen={open} onSignOut={out} onBack={onExit} />
    </div>
  );
}
