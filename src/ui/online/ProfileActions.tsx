import { useEffect, useState } from 'react';
import { doc, onSnapshot } from 'firebase/firestore';
import { call, errorCode, fb } from '../../firebase/client';
import { REPORT_REASONS } from '../../online/community';
import { CLOCK_PRESETS } from '../../online/protocol';
import { cErr, type CommunityStrings } from './communityStrings';
import { errorText, type OnlineStrings } from './strings';

function useExists(path: string[]) {
  const [v, setV] = useState(false);
  const key = path.join('/');
  useEffect(() => {
    const [first, ...rest] = path;
    return onSnapshot(
      doc(fb().db, first, ...rest),
      (d) => setV(d.exists()),
      () => setV(false),
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return v;
}

interface Props {
  me: string;
  uid: string;
  name: string;
  /** One of the two has no account: they can only be reported. */
  limited: boolean;
  c: CommunityStrings;
  s: OnlineStrings;
  onMessage: (uid: string) => void;
}

/** Buttons on another player's profile: friend, follow, message, challenge, report. */
export function ProfileActions({ me, uid, name, limited, c, s, onMessage }: Props) {
  const friend = useExists(['users', me, 'friends', uid]);
  const requested = useExists(['friendRequests', `${me}_${uid}`]);
  const following = useExists(['users', me, 'following', uid]);
  const blocked = useExists(['users', me, 'blocked', uid]);
  const [dialog, setDialog] = useState<'challenge' | 'report' | 'block' | null>(null);
  const [msg, setMsg] = useState<{ text: string; ok?: boolean } | null>(null);
  const [busy, setBusy] = useState(false);

  const run = (p: Promise<unknown>, okText?: string) => {
    setBusy(true);
    setMsg(null);
    p.then(() => okText && setMsg({ text: okText, ok: true }))
      .catch((e) => setMsg({ text: cErr(c, (code) => errorText(s, code), errorCode(e)) }))
      .finally(() => setBusy(false));
  };

  return (
    <div className="card profile-actions">
      {blocked && (
        <div className="acts-row">
          <span className="muted">🚫 {c.youBlocked}</span>
          <button disabled={busy} onClick={() => run(call('block', { uid, block: false }))}>
            {c.unblock}
          </button>
          <button className="ghost danger" onClick={() => setDialog('report')}>
            ⚑ {c.report}
          </button>
        </div>
      )}
      <div className="acts-row" hidden={blocked}>
        {!limited && (
          <>
            {friend ? (
              <button disabled={busy} onClick={() => run(call('removeFriend', { uid }))}>
                ✓ {c.friends} · {c.unfriend}
              </button>
            ) : (
              <button className="primary" disabled={busy || requested} onClick={() => run(call('friendRequest', { to: uid }))}>
                {requested ? c.requested : `＋ ${c.addFriend}`}
              </button>
            )}
            <button disabled={busy} onClick={() => run(call('follow', { uid, follow: !following }))}>
              {following ? c.unfollow : `★ ${c.follow}`}
            </button>
            <button onClick={() => onMessage(uid)}>✉ {c.message}</button>
            <button onClick={() => setDialog('challenge')}>⚔ {c.challenge}</button>
          </>
        )}
        <button className="ghost danger" onClick={() => setDialog('report')}>
          ⚑ {c.report}
        </button>
        {!limited && (
          <button className="ghost danger" onClick={() => setDialog('block')}>
            🚫 {c.block}
          </button>
        )}
      </div>
      {dialog === 'block' && (
        <div className="modal-bg" onClick={() => setDialog(null)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <h3>🚫 {c.block}</h3>
            <p>{c.blockConfirm(name)}</p>
            <button
              className="primary"
              onClick={() => {
                setDialog(null);
                run(call('block', { uid, block: true }));
              }}
            >
              {c.block}
            </button>
            <button className="ghost" onClick={() => setDialog(null)}>
              {c.cancel}
            </button>
          </div>
        </div>
      )}
      {msg && <p className={msg.ok ? 'ok' : 'warn'}>{msg.text}</p>}
      {dialog === 'challenge' && (
        <ChallengeDialog
          c={c}
          s={s}
          onClose={() => setDialog(null)}
          onSend={(preset) => {
            setDialog(null);
            run(call('challenge', { to: uid, preset }), c.challenged);
          }}
        />
      )}
      {dialog === 'report' && <ReportDialog c={c} name={name} onClose={() => setDialog(null)} onSend={(r) => { setDialog(null); run(call('reportUser', { uid, ...r }), c.reported); }} />}
    </div>
  );
}

function ChallengeDialog({ c, s, onClose, onSend }: { c: CommunityStrings; s: OnlineStrings; onClose: () => void; onSend: (preset: string) => void }) {
  const [preset, setPreset] = useState('m10');
  return (
    <div className="modal-bg" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <h3>⚔ {c.challengeTitle}</h3>
        <p className="muted">{c.challengeHint}</p>
        <select value={preset} onChange={(e) => setPreset(e.target.value)}>
          {CLOCK_PRESETS.map((p) => (
            <option key={p.id} value={p.id}>
              {s.presets[p.id]}
            </option>
          ))}
        </select>
        <button className="primary" onClick={() => onSend(preset)}>
          {c.sendChallenge}
        </button>
        <button className="ghost" onClick={onClose}>
          {c.cancel}
        </button>
      </div>
    </div>
  );
}

/** Reason, date & time of the behaviour, then a second confirmation (requirement doc). */
function ReportDialog({ c, name, onClose, onSend }: { c: CommunityStrings; name: string; onClose: () => void; onSend: (r: { reason: string; when: string; note: string }) => void }) {
  const local = () => {
    const d = new Date(Date.now() - new Date().getTimezoneOffset() * 60_000);
    return d.toISOString().slice(0, 16);
  };
  const [reason, setReason] = useState<string>('abuse');
  const [when, setWhen] = useState(local);
  const [note, setNote] = useState('');
  const [step, setStep] = useState<1 | 2>(1);
  return (
    <div className="modal-bg" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <h3>⚑ {c.reportTitle}</h3>
        {step === 1 ? (
          <>
            <label>
              {c.reason}
              <select value={reason} onChange={(e) => setReason(e.target.value)}>
                {REPORT_REASONS.map((r) => (
                  <option key={r} value={r}>
                    {c.reasons[r]}
                  </option>
                ))}
              </select>
            </label>
            <label>
              {c.when}
              <input type="datetime-local" value={when} max={local()} onChange={(e) => setWhen(e.target.value)} />
            </label>
            <label>
              {c.note}
              <textarea rows={3} maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} />
            </label>
            <button className="primary" onClick={() => setStep(2)}>
              {c.confirm1}
            </button>
          </>
        ) : (
          <>
            <p className="warn">{c.confirm2(name)}</p>
            <button className="primary" onClick={() => onSend({ reason, when: new Date(when).toISOString(), note })}>
              {c.confirmSend}
            </button>
          </>
        )}
        <button className="ghost" onClick={onClose}>
          {c.cancel}
        </button>
      </div>
    </div>
  );
}
