import { useState } from 'react';
import {
  EmailAuthProvider,
  GoogleAuthProvider,
  browserLocalPersistence,
  browserSessionPersistence,
  createUserWithEmailAndPassword,
  linkWithCredential,
  linkWithPopup,
  sendPasswordResetEmail,
  setPersistence,
  signInAnonymously,
  signInWithCredential,
  signInWithEmailAndPassword,
  signInWithPopup,
  type AuthError,
} from 'firebase/auth';
import { call, errorCode, fb } from '../../firebase/client';
import { USERNAME_RE } from '../../online/protocol';
import { errorText, type OnlineStrings } from './strings';
import { CountrySelect } from './ProfilePage';
import type { Lang } from '../i18n';

type Remember = 'session' | 'd4' | 'w4' | 'forever';
const DURATION: Record<Remember, number> = { session: 0, d4: 4 * 864e5, w4: 28 * 864e5, forever: 0 };
export const EXPIRY_KEY = 'cota.authExpiry';

/** "Remember me" (requirement doc): 4 days, 4 weeks or forever; otherwise this browser session only. */
async function applyRemember(r: Remember) {
  const { auth } = fb();
  await setPersistence(auth, r === 'session' ? browserSessionPersistence : browserLocalPersistence);
  try {
    if (r === 'd4' || r === 'w4') localStorage.setItem(EXPIRY_KEY, String(Date.now() + DURATION[r]));
    else localStorage.removeItem(EXPIRY_KEY);
  } catch {
    /* storage unavailable */
  }
}

interface SignInProps {
  s: OnlineStrings;
  onBack: () => void;
  /** Opened by a guest: signing up keeps the guest's games. */
  guest?: boolean;
  /** A guest now has an account (the same user, so nothing else announces it). */
  onLinked?: () => void;
  /** Came with an invitation link. */
  invited?: boolean;
  /** Play without an account. */
  onGuest?: () => void;
}

/** Give a guest's account a way to sign in; the games stay with it. */
async function keepGuest(email: string, password: string) {
  const user = fb().auth.currentUser!;
  await linkWithCredential(user, EmailAuthProvider.credential(email, password));
  await user.getIdToken(true); // the server must see that this is no guest any more
}

/** Returns false when that Google account already plays here: it is signed in to instead. */
async function keepGuestWithGoogle(): Promise<boolean> {
  const { auth } = fb();
  try {
    await linkWithPopup(auth.currentUser!, new GoogleAuthProvider());
    await auth.currentUser!.getIdToken(true);
    return true;
  } catch (e) {
    const known = (e as AuthError).code === 'auth/credential-already-in-use' ? GoogleAuthProvider.credentialFromError(e as AuthError) : null;
    if (!known) throw e;
    await signInWithCredential(auth, known);
    return false;
  }
}

export function SignIn({ s, onBack, guest = false, onLinked, invited = false, onGuest }: SignInProps) {
  const [mode, setMode] = useState<'in' | 'up'>(guest ? 'up' : 'in');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [remember, setRemember] = useState<Remember>('w4');
  const [msg, setMsg] = useState<{ text: string; ok?: boolean } | null>(null);
  const [busy, setBusy] = useState(false);

  const run = async (fn: () => Promise<unknown>, keep: Remember = remember) => {
    setBusy(true);
    setMsg(null);
    try {
      await applyRemember(keep);
      await fn();
    } catch (e) {
      setMsg({ text: errorText(s, errorCode(e)) });
    } finally {
      setBusy(false);
    }
  };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const { auth } = fb();
    if (mode === 'in') void run(() => signInWithEmailAndPassword(auth, email, password));
    else if (guest) void run(() => keepGuest(email, password).then(onLinked));
    else void run(() => createUserWithEmailAndPassword(auth, email, password));
  };

  return (
    <div className="card auth">
      <button className="ghost back" onClick={onBack}>
        {s.back}
      </button>
      {invited && <h2>{s.joinPrompt}</h2>}
      {onGuest && (
        <>
          <button
            className="primary big play-now"
            disabled={busy}
            onClick={() =>
              void run(async () => {
                await signInAnonymously(fb().auth);
                onGuest();
              }, 'forever')
            }
          >
            {s.playNow}
          </button>
          <p className="muted small">{s.playNowHint}</p>
          {msg && !msg.ok && <p className="warn">{msg.text}</p>}
          <div className="or">{s.or}</div>
        </>
      )}
      {guest && <p className="muted small">{s.keepGames}</p>}
      <div className="tabs">
        <button className={mode === 'in' ? 'on' : ''} onClick={() => setMode('in')}>
          {s.signIn}
        </button>
        <button className={mode === 'up' ? 'on' : ''} onClick={() => setMode('up')}>
          {s.signUp}
        </button>
      </div>
      <button className="google" disabled={busy} onClick={() => run(() => (guest ? keepGuestWithGoogle().then((kept) => kept && onLinked?.()) : signInWithPopup(fb().auth, new GoogleAuthProvider())))}>
        <span className="g">G</span> {s.google}
      </button>
      <div className="or">{s.or}</div>
      <form onSubmit={submit}>
        <label>
          {s.email}
          <input type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
        </label>
        <label>
          {s.password}
          <input
            type="password"
            autoComplete={mode === 'in' ? 'current-password' : 'new-password'}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
            minLength={6}
          />
        </label>
        <label>
          {s.remember}
          <select value={remember} onChange={(e) => setRemember(e.target.value as Remember)}>
            {(Object.keys(s.rememberOpts) as Remember[]).map((k) => (
              <option key={k} value={k}>
                {s.rememberOpts[k]}
              </option>
            ))}
          </select>
        </label>
        <button className="primary" type="submit" disabled={busy}>
          {mode === 'in' ? s.signIn : s.signUp}
        </button>
      </form>
      {mode === 'in' && (
        <button
          className="ghost small"
          disabled={busy || !email}
          onClick={() =>
            sendPasswordResetEmail(fb().auth, email)
              .then(() => setMsg({ text: s.resetSent, ok: true }))
              .catch((e) => setMsg({ text: errorText(s, errorCode(e)) }))
          }
        >
          {s.forgot}
        </button>
      )}
      {msg && (msg.ok || !onGuest) && <p className={msg.ok ? 'ok' : 'warn'}>{msg.text}</p>}
    </div>
  );
}

export function UsernameForm({ s, lang, onSignOut }: { s: OnlineStrings; lang: Lang; onSignOut: () => void }) {
  const [name, setName] = useState('');
  // Country is fixed after registration (Regular tier); guess it from the browser.
  const [country, setCountry] = useState(() => (navigator.language.split('-')[1] ?? (lang === 'vi' ? 'VN' : '')).toUpperCase());
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const valid = USERNAME_RE.test(name);
  return (
    <div className="card auth">
      <h2>{s.pickUsername}</h2>
      <p className="muted">{s.usernameHint}</p>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          setBusy(true);
          setErr(null);
          call('setUsername', { username: name, country })
            .catch((x) => setErr(errorText(s, errorCode(x))))
            .finally(() => setBusy(false));
        }}
      >
        <input aria-label={s.pickUsername} value={name} onChange={(e) => setName(e.target.value.trim())} maxLength={20} autoFocus />
        <label>
          {lang === 'vi' ? 'Quốc gia (không đổi được sau này)' : 'Country (cannot be changed later)'}
          <CountrySelect value={country} onChange={setCountry} lang={lang} />
        </label>
        <button className="primary" type="submit" disabled={!valid || busy}>
          {s.save}
        </button>
      </form>
      {err && <p className="warn">{err}</p>}
      <button className="ghost small" onClick={onSignOut}>
        {s.signOut}
      </button>
    </div>
  );
}
