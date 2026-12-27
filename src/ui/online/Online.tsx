import { useCallback, useEffect, useRef, useState } from 'react';
import { onAuthStateChanged, signOut, type User } from 'firebase/auth';
import { doc, onSnapshot, serverTimestamp, updateDoc } from 'firebase/firestore';
import { call, errorCode, fb } from '../../firebase/client';
import type { UserProfile } from '../../online/protocol';
import type { GameState, Side } from '../../engine';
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
import { CommunityPage, type CommunityTab } from './CommunityPage';
import { communityStrings } from './communityStrings';
import { useBlocked, useChallenges, useChats, useRequests } from './useCommunity';
import { useYourMoves } from './data';
import { pushOff, pushRefresh } from './notifications';

type View = { kind: 'lobby' } | { kind: 'profile'; uid: string } | { kind: 'history' } | { kind: 'search' } | { kind: 'community' } | { kind: 'replay'; id: string; review?: boolean };

interface Props {
  lang: Lang;
  iconSets: IconSets;
  onExit: () => void;
  /** Go on against the computer from a position of a finished game. */
  onPlayFrom: (s: GameState, side: Side) => void;
  /** Game id from an invite link (?game=…). */
  joinId: string | null;
  onJoined: () => void;
  /** Game to open, from a notification ("lobby": just the lobby). */
  openId: string | null;
  onOpened: () => void;
}

/** Online section: sign-in, username, lobby and online games. Loaded on demand. */
export default function Online({ lang, iconSets, onExit, onPlayFrom, joinId, onJoined, openId, onOpened }: Props) {
  const s = onlineStrings(lang);
  const [view, setView] = useState<View>({ kind: 'lobby' });
  const [user, setUser] = useState<User | null | undefined>(undefined);
  const [profile, setProfile] = useState<UserProfile | null | undefined>(undefined);
  const [gameId, setGameId] = useState<string | null>(null);
  const [joinErr, setJoinErr] = useState<string | null>(null);
  /** A guest is signing up. */
  const [signUp, setSignUp] = useState(false);
  /** Pressed "Play now" on an invitation: go straight into the game. */
  const straightIn = useRef(false);
  /** The server has just made a guest's profile: look again, in case the news of it was missed. */
  const [named, setNamed] = useState(0);
  const [guestErr, setGuestErr] = useState<string | null>(null);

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
    setProfile(user === null ? null : undefined); // whoever was here before is not this user
    if (!user) return;
    return onSnapshot(
      doc(fb().db, 'users', user.uid),
      (snap) => setProfile(snap.exists() ? (snap.data() as UserProfile) : null),
      () => setProfile(null),
    );
  }, [user, named]);

  // Someone without an account gets a made-up name from the server.
  const nameless = !!user?.isAnonymous && profile === null;
  useEffect(() => {
    if (!nameless) return;
    // Named, and still nothing to read: do not go round in circles.
    if (named > 2) return setGuestErr(onlineStrings(lang).errors.unknown);
    setGuestErr(null);
    call('startGuest', { lang })
      .then(() => setNamed((n) => n + 1))
      .catch((e) => setGuestErr(errorText(onlineStrings(lang), errorCode(e))));
  }, [nameless, lang, named]);

  const open = useCallback((id: string) => setGameId(id), []);
  const hasProfile = !!profile;

  // Tapped a notification.
  useEffect(() => {
    if (!openId || !hasProfile) return;
    setGameId(openId === 'lobby' ? null : openId);
    setView({ kind: 'lobby' });
    onOpened();
  }, [openId, hasProfile, onOpened]);

  const uid = user?.uid;
  useEffect(() => {
    if (uid && hasProfile) void pushRefresh(uid, lang);
  }, [uid, hasProfile, lang]);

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

  useEffect(() => {
    if (!hasProfile || !straightIn.current) return;
    straightIn.current = false;
    join();
  }, [hasProfile]); // eslint-disable-line react-hooks/exhaustive-deps

  const out = () => {
    // While still signed in: this device gets no more of this player's notifications.
    void Promise.race([pushOff(), new Promise((r) => setTimeout(r, 2000))]).then(() => signOut(fb().auth));
    setGameId(null);
    setSignUp(false);
  };

  if (user === undefined || (user && profile === undefined)) return <div className="online-page loading">…</div>;
  if (nameless)
    return (
      <div className="online-page loading">
        {guestErr ? (
          <div className="card auth">
            <p className="warn">{guestErr}</p>
            <button onClick={out}>{s.back}</button>
          </div>
        ) : (
          '…'
        )}
      </div>
    );
  if (user && profile?.guest && !user.isAnonymous)
    return (
      <div className="online-page">
        <UsernameForm s={s} lang={lang} onSignOut={out} />
      </div>
    );
  if (user && profile?.guest && signUp)
    return (
      <div className="online-page">
        <SignIn s={s} guest onBack={() => setSignUp(false)} onLinked={() => setSignUp(false)} />
      </div>
    );
  if (user && profile)
    return (
      <SignedIn
        lang={lang}
        iconSets={iconSets}
        uid={user.uid}
        profile={profile}
        gameId={gameId}
        setGameId={setGameId}
        view={view}
        setView={setView}
        joinId={joinId}
        join={join}
        joinErr={joinErr}
        onJoined={onJoined}
        onExit={onExit}
        onPlayFrom={onPlayFrom}
        out={out}
        signUp={() => setSignUp(true)}
        open={open}
      />
    );
  if (!user)
    return (
      <div className="online-page">
        <SignIn s={s} onBack={onExit} invited={!!joinId} onGuest={() => (straightIn.current = !!joinId)} />
      </div>
    );
  if (!profile)
    return (
      <div className="online-page">
        <UsernameForm s={s} lang={lang} onSignOut={out} />
      </div>
    );
  return null;
}

interface SignedInProps {
  lang: Lang;
  iconSets: IconSets;
  uid: string;
  profile: UserProfile;
  gameId: string | null;
  setGameId: (id: string | null) => void;
  view: View;
  setView: (v: View) => void;
  joinId: string | null;
  join: () => void;
  joinErr: string | null;
  onJoined: () => void;
  onExit: () => void;
  /** Go on against the computer from a position of a finished game. */
  onPlayFrom: (s: GameState, side: Side) => void;
  out: () => void;
  signUp: () => void;
  open: (id: string) => void;
}

function SignedIn({ lang, iconSets, uid, profile, gameId, setGameId, view, setView, joinId, join, joinErr, onJoined, onExit, onPlayFrom, out, signUp, open }: SignedInProps) {
  const s = onlineStrings(lang);
  const p = profileStrings(lang);
  const c = communityStrings(lang);
  const user = { uid };
  const [ctab, setCtab] = useState<CommunityTab>('friends');
  const [chatWith, setChatWith] = useState<string | null>(null);
  const blockedIds = new Set(useBlocked(uid).map((b) => b.uid));
  const chats = useChats(uid).filter((ch) => !ch.members.some((m) => blockedIds.has(m)));
  const { incoming: requests } = useRequests(uid);
  const challenges = useChallenges(uid);
  const unread = chats.reduce((n, ch) => n + (ch.unread?.[uid] ?? 0), 0);
  const badge = unread + requests.length;
  const yourMove = useYourMoves(uid);
  const opened = useRef(new Set<string>());

  // A challenge we sent was accepted: go to the game.
  useEffect(() => {
    for (const ch of challenges.outgoing) {
      if (ch.status === 'accepted' && ch.gameId && !opened.current.has(ch.gameId) && Date.now() - ch.createdAt < 10 * 60_000) {
        opened.current.add(ch.gameId);
        if (!gameId) setGameId(ch.gameId);
      }
    }
  }, [challenges.outgoing, gameId, setGameId]);

  const incoming = !gameId ? challenges.incoming[0] : undefined;
  const challengePopup = incoming && (
    <div className="modal-bg challenge-pop">
      <div className="modal">
        <h3 className="hurrah">⚔</h3>
        <h3>{c.incoming(incoming.fromName)}</h3>
        <p>{c.incomingHint(s.presets[incoming.preset] ?? incoming.preset)}</p>
        <button
          className="primary big"
          onClick={() =>
            call<{ gameId: string }>('answerChallenge', { id: incoming.id, accept: true })
              .then((r) => setGameId(r.gameId))
              .catch(() => {})
          }
        >
          {c.accept}
        </button>
        <button onClick={() => call('answerChallenge', { id: incoming.id, accept: false }).catch(() => {})}>{c.decline}</button>
      </div>
    </div>
  );

  const toMessage = (other: string) => {
    setChatWith(other);
    setCtab('chats');
    setView({ kind: 'community' });
  };

  if (gameId) return <OnlineGame key={gameId} onOpen={open} gameId={gameId} uid={user.uid} lang={lang} iconSets={iconSets} onExit={() => setGameId(null)} onReview={() => {
          setView({ kind: 'replay', id: gameId, review: true });
          setGameId(null);
        }} />;
  const toProfile = (uid: string) => setView({ kind: 'profile', uid });
  const toReplay = (id: string) => setView({ kind: 'replay', id });
  if (view.kind === 'replay')
    return <ReplayPage gameId={view.id} me={user.uid} lang={lang} iconSets={iconSets} p={p} onBack={() => setView({ kind: 'history' })} onProfile={toProfile} review={view.review} onPlayFrom={onPlayFrom} />;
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
  const tab = (k: 'lobby' | 'profile' | 'history' | 'community' | 'search') => (
    <button
      key={k}
      className={view.kind === k && (k !== 'profile' || (view.kind === 'profile' && view.uid === user.uid)) ? 'on' : ''}
      onClick={() => setView(k === 'profile' ? { kind: 'profile', uid: user.uid } : ({ kind: k } as View))}
    >
      {k === 'community' ? c.tab : p.tabs[k]}
      {k === 'community' && badge > 0 && <span className="badge">{badge}</span>}
      {k === 'lobby' && yourMove > 0 && <span className="badge">{yourMove}</span>}
    </button>
  );
  return (
    <div className="online-page">
      <div className="online-nav">
        <button className="ghost back" onClick={onExit}>
          {s.back}
        </button>
        <button className="me" onClick={() => toProfile(user.uid)}>
          <Avatar id={profile.avatar} size={28} /> {profile.username} · {profile.guest ? s.guestTag : Math.round(profile.rating)}
        </button>
      </div>
      <nav className="tabs online-tabs">{(profile.guest ? (['lobby', 'profile', 'history'] as const) : (['lobby', 'profile', 'history', 'community', 'search'] as const)).map(tab)}</nav>
      {view.kind === 'lobby' && <Lobby s={s} iconSets={iconSets} uid={user.uid} profile={profile} onOpen={open} onSignOut={out} onSignUp={signUp} />}
      {view.kind === 'profile' && <ProfilePage key={view.uid} uid={view.uid} me={user.uid} guest={!!profile.guest} lang={lang} p={p} s={s} onReplay={toReplay} onProfile={toProfile} onMessage={toMessage} />}
      {view.kind === 'history' && <HistoryPage uid={user.uid} lang={lang} p={p} s={s} onReplay={toReplay} onProfile={toProfile} />}
      {view.kind === 'search' && <SearchPlayers p={p} onProfile={toProfile} />}
      {view.kind === 'community' && (
        <CommunityPage
          uid={user.uid}
          profile={profile}
          lang={lang}
          c={c}
          s={s}
          tab={ctab}
          setTab={setCtab}
          chatWith={chatWith}
          setChatWith={setChatWith}
          onProfile={toProfile}
        />
      )}
      {challengePopup}
    </div>
  );
}
