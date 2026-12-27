import { pushOff, pushOn, usePush } from './notifications';
import type { OnlineStrings } from './strings';

/** The switch for notifications on this device, above the player's games. */
export function NotifyRow({ s, uid }: { s: OnlineStrings; uid: string }) {
  const st = usePush();
  if (st === 'none') return null;
  const note = st === 'install' ? s.push.install : st === 'denied' ? s.push.denied : st === 'failed' ? s.push.failed : s.push.what;
  return (
    <div className="notify">
      {st !== 'install' && (
        <label className="check">
          <input type="checkbox" checked={st === 'on' || st === 'busy'} disabled={st === 'busy' || st === 'denied'} onChange={(e) => void (e.target.checked ? pushOn(uid, s.lang) : pushOff())} /> {s.push.label}
        </label>
      )}
      <p className={st === 'failed' ? 'warn small' : 'muted small'}>{note}</p>
    </div>
  );
}
