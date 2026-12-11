import { useState } from 'react';
import { doc, getDoc } from 'firebase/firestore';
import { fb } from '../../firebase/client';
import type { ProfileStrings } from './profileStrings';

export function SearchPlayers({ p, onProfile }: { p: ProfileStrings; onProfile: (uid: string) => void }) {
  const [q, setQ] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const find = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr(null);
    const name = q.trim().toLowerCase();
    if (!name) return;
    const snap = await getDoc(doc(fb().db, 'usernames', name)).catch(() => null);
    const uid = snap?.exists() ? (snap.data().uid as string) : null;
    if (uid) onProfile(uid);
    else setErr(p.notFound);
  };
  return (
    <div className="card">
      <h3>{p.tabs.search}</h3>
      <form className="row" onSubmit={find}>
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={p.searchHint} />
        <button className="primary" type="submit">
          {p.search}
        </button>
      </form>
      {err && <p className="warn">{err}</p>}
    </div>
  );
}
