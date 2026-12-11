import { useState } from 'react';
import {
  GoogleAuthProvider,
  browserLocalPersistence,
  browserSessionPersistence,
  createUserWithEmailAndPassword,
  sendPasswordResetEmail,
  setPersistence,
  signInWithEmailAndPassword,
  signInWithPopup,
} from 'firebase/auth';
import { call, errorCode, fb } from '../../firebase/client';
import { USERNAME_RE } from '../../online/protocol';
import { errorText, type OnlineStrings } from './strings';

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

export function SignIn({ s, onBack }: { s: OnlineStrings; onBack: () => void }) {
  const [mode, setMode] = useState<'in' | 'up'>('in');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [remember, setRemember] = useState<Remember>('w4');
  const [msg, setMsg] = useState<{ text: string; ok?: boolean } | null>(null);
  const [busy, setBusy] = useState(false);

  const run = async (fn: () => Promise<unknown>) => {
    setBusy(true);
    setMsg(null);
    try {
      await applyRemember(remember);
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
    void run(() => (mode === 'in' ? signInWithEmailAndPassword(auth, email, password) : createUserWithEmailAndPassword(auth, email, password)));
  };

  return (
    <div className="card auth">
      <button className="ghost back" onClick={onBack}>
        {s.back}
      </button>
      <div className="tabs">
        <button className={mode === 'in' ? 'on' : ''} onClick={() => setMode('in')}>
          {s.signIn}
        </button>
        <button className={mode === 'up' ? 'on' : ''} onClick={() => setMode('up')}>
          {s.signUp}
        </button>
      </div>
      <button className="google" disabled={busy} onClick={() => run(() => signInWithPopup(fb().auth, new GoogleAuthProvider()))}>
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
      {msg && <p className={msg.ok ? 'ok' : 'warn'}>{msg.text}</p>}
    </div>
  );
}

export function UsernameForm({ s, onSignOut }: { s: OnlineStrings; onSignOut: () => void }) {
  const [name, setName] = useState('');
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
          call('setUsername', { username: name })
            .catch((x) => setErr(errorText(s, errorCode(x))))
            .finally(() => setBusy(false));
        }}
      >
        <input value={name} onChange={(e) => setName(e.target.value.trim())} maxLength={20} autoFocus />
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
