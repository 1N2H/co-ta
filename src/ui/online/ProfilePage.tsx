import { useMemo, useState } from 'react';
import { call, errorCode } from '../../firebase/client';
import { AVATARS, BIO_LIMITS, COUNTRIES, checkBio, flagOf, presenceOf, wordCount } from '../../online/profile';
import type { Lang } from '../i18n';
import { Avatar } from './Avatar';
import { openingStats, useGames, useProfile, useRatingPoints } from './data';
import { RatingChart } from './RatingChart';
import { GameList } from './HistoryPage';
import type { ProfileStrings } from './profileStrings';
import { errorText, type OnlineStrings } from './strings';
import { ProfileActions } from './ProfileActions';
import { communityStrings } from './communityStrings';

export const countryName = (code: string | undefined, lang: Lang) => {
  if (!code) return '';
  try {
    return new Intl.DisplayNames([lang], { type: 'region' }).of(code) ?? code;
  } catch {
    return code;
  }
};

interface Props {
  uid: string;
  me: string;
  /** The visitor plays without an account. */
  guest: boolean;
  lang: Lang;
  p: ProfileStrings;
  s: OnlineStrings;
  onReplay: (gameId: string) => void;
  onProfile: (uid: string) => void;
  onMessage: (uid: string) => void;
}

export function ProfilePage({ uid, me, guest, lang, p, s, onReplay, onProfile, onMessage }: Props) {
  const prof = useProfile(uid);
  const points = useRatingPoints(uid);
  const games = useGames(uid, 50);
  const [editing, setEditing] = useState(false);
  const finished = useMemo(() => (games ?? []).filter((r) => r.outcome), [games]);
  const openings = useMemo(() => openingStats(finished), [finished]);

  if (prof === undefined) return <div className="card">…</div>;
  if (prof === null) return <div className="card">{p.notFound}</div>;

  const presence = presenceOf(prof.lastSeen?.toMillis(), Date.now());
  const winRate = prof.games ? Math.round((100 * (prof.wins + prof.draws / 2)) / prof.games) : 0;

  return (
    <>
      <div className="card profile-head">
        <Avatar id={prof.avatar} size={84} />
        <div className="who">
          <div className="uname">
            {prof.username} <span className={`presence ${presence}`} title={p.presence[presence]} />
          </div>
          <div className="muted">
            {prof.country ? `${flagOf(prof.country)} ${countryName(prof.country, lang)} · ` : ''}
            {p.presence[presence]} · {p.memberSince(new Date(prof.createdAt).toLocaleDateString(lang))}
            {` · ★ ${(prof as { fans?: number }).fans ?? 0} ${communityStrings(lang).fans.toLowerCase()}`}
          </div>
          <p className="bio">{prof.bio || <span className="muted">{p.noBio}</span>}</p>
        </div>
        {uid === me && !guest && !editing && (
          <button className="small" onClick={() => setEditing(true)}>
            {p.edit}
          </button>
        )}
      </div>

      {editing && <EditProfile prof={prof} lang={lang} p={p} s={s} onDone={() => setEditing(false)} />}
      {uid !== me && <ProfileActions me={me} limited={guest || !!prof.guest} uid={uid} name={prof.username} c={communityStrings(lang)} s={s} onMessage={onMessage} />}

      <div className="card">
        <h3>{p.stats}</h3>
        <div className="tiles">
          <div className="tile">
            <small>{p.rating}</small>
            <b>{Math.round(prof.rating)}</b>
          </div>
          <div className="tile">
            <small>{p.peak}</small>
            <b>{Math.round(prof.peak ?? prof.rating)}</b>
          </div>
          <div className="tile">
            <small>{p.games}</small>
            <b>{prof.games}</b>
          </div>
          <div className="tile">
            <small>{p.winRate}</small>
            <b>{winRate}%</b>
          </div>
        </div>
        <div className="wdl">
          <span className="w" style={{ flexGrow: prof.games ? prof.wins : 1 }}>
            {prof.wins} {p.wins}
          </span>
          <span className="d" style={{ flexGrow: prof.games ? prof.draws : 1 }}>
            {prof.draws} {p.draws}
          </span>
          <span className="l" style={{ flexGrow: prof.games ? prof.losses : 1 }}>
            {prof.losses} {p.losses}
          </span>
        </div>
      </div>

      <div className="card">
        <h3>{p.ratingGraph}</h3>
        {points.length ? <RatingChart points={points} start={prof.createdAt} lang={lang} /> : <p className="muted">{p.noRated}</p>}
      </div>

      <div className="card">
        <h3>{p.openings}</h3>
        <p className="muted small">{p.openingHint}</p>
        {openings.length === 0 ? (
          <p className="muted">{p.noGames}</p>
        ) : (
          <table className="openings">
            <thead>
              <tr>
                <th>{p.opening}</th>
                <th>{p.games}</th>
                <th>{p.wins}</th>
                <th>{p.draws}</th>
                <th>{p.losses}</th>
                <th>{p.score}</th>
              </tr>
            </thead>
            <tbody>
              {openings.map((o) => (
                <tr key={o.san}>
                  <td className="mono">{o.san}</td>
                  <td>{o.games}</td>
                  <td>{o.win}</td>
                  <td>{o.draw}</td>
                  <td>{o.loss}</td>
                  <td>{Math.round((100 * (o.win + o.draw / 2)) / o.games)}%</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      <div className="card">
        <h3>{p.recent}</h3>
        <GameList rows={finished.slice(0, 10)} lang={lang} p={p} s={s} onReplay={onReplay} onProfile={onProfile} />
      </div>
    </>
  );
}

function EditProfile({ prof, lang, p, s, onDone }: { prof: NonNullable<ReturnType<typeof useProfile>>; lang: Lang; p: ProfileStrings; s: OnlineStrings; onDone: () => void }) {
  const [avatar, setAvatar] = useState(prof.avatar ?? 'L-red');
  const [bio, setBio] = useState(prof.bio ?? '');
  const [country, setCountry] = useState(prof.country ?? '');
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const bioErr = checkBio(bio.trim());

  const save = () => {
    setBusy(true);
    setErr(null);
    const data: Record<string, string> = { avatar, bio: bio.trim() };
    if (!prof.country && country) data.country = country;
    call('updateProfile', data)
      .then(onDone)
      .catch((e) => {
        const code = errorCode(e);
        setErr(p.errors[code] ?? errorText(s, code));
      })
      .finally(() => setBusy(false));
  };

  return (
    <div className="card edit-profile">
      <h3>{p.edit}</h3>
      <div>
        <b>{p.avatar}</b> <span className="muted small">{p.avatarHint}</span>
        <div className="avatar-grid">
          {AVATARS.map((id) => (
            <button key={id} className={`avatar-pick ${id === avatar ? 'on' : ''}`} onClick={() => setAvatar(id)} aria-label={id}>
              <Avatar id={id} size={36} />
            </button>
          ))}
        </div>
      </div>
      <label>
        {p.bio}
        <textarea value={bio} maxLength={BIO_LIMITS.chars + 20} rows={3} onChange={(e) => setBio(e.target.value)} />
        <span className={`small ${bioErr ? 'warn' : 'muted'}`}>
          {bioErr ? p.errors[bioErr] : p.bioCount(wordCount(bio), bio.trim().length)}
        </span>
      </label>
      <label>
        {p.country}
        {prof.country ? (
          <span>
            {flagOf(prof.country)} {countryName(prof.country, lang)} · <span className="muted">{p.countryFixed}</span>
          </span>
        ) : (
          <>
            <CountrySelect value={country} onChange={setCountry} lang={lang} />
            <span className="muted small">{p.countryHint}</span>
          </>
        )}
      </label>
      {err && <p className="warn">{err}</p>}
      <div className="row">
        <button onClick={onDone}>{p.cancel}</button>
        <button className="primary" disabled={busy || !!bioErr} onClick={save}>
          {p.save}
        </button>
      </div>
    </div>
  );
}

export function CountrySelect({ value, onChange, lang }: { value: string; onChange: (v: string) => void; lang: Lang }) {
  const list = useMemo(
    () => COUNTRIES.map((c) => ({ c, name: countryName(c, lang) })).sort((a, b) => (a.c === 'VN' ? -1 : b.c === 'VN' ? 1 : a.name.localeCompare(b.name, lang))),
    [lang],
  );
  return (
    <select value={value} onChange={(e) => onChange(e.target.value)}>
      <option value="">—</option>
      {list.map(({ c, name }) => (
        <option key={c} value={c}>
          {flagOf(c)} {name}
        </option>
      ))}
    </select>
  );
}
