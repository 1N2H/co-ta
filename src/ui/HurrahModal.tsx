import { useEffect, useRef, useState } from 'react';
import { HURRAH_THRESHOLD_DBFS, hasMicrophone, listenForHurrah } from './hurrah';
import type { Strings } from './i18n';

interface Props {
  t: Strings;
  /** Charges used: 1 (+1 step, one shout) or 3 (+2 steps, three shouts). */
  charge: 1 | 3;
  extra?: string;
  onSuccess: () => void;
  /** The shout was too weak: the charges are lost and the move does not happen. */
  onFail: () => void;
  onCancel: () => void;
}

type Stage = 'ready' | 'listening' | 'no-mic' | 'quiet';

export function HurrahModal({ t, charge, extra, onSuccess, onFail, onCancel }: Props) {
  const [stage, setStage] = useState<Stage>('ready');
  const [level, setLevel] = useState(-100);
  const [count, setCount] = useState(0);
  const [best, setBest] = useState(-100);
  const abort = useRef<AbortController | null>(null);
  const [mic, setMic] = useState<boolean | null>(null);
  const shouts = charge === 3 ? 3 : 1;

  useEffect(() => () => abort.current?.abort(), []);
  useEffect(() => {
    void hasMicrophone().then(setMic);
  }, []);

  const listen = async () => {
    abort.current = new AbortController();
    setStage('listening');
    setCount(0);
    setBest(-100);
    const r = await listenForHurrah({
      shouts,
      signal: abort.current.signal,
      onLevel: (db, c) => {
        setLevel(db);
        setBest((b) => Math.max(b, db));
        setCount(c);
      },
    });
    if (r === 'ok') onSuccess();
    else if (r === 'no-mic') setStage('no-mic');
    else if (r === 'quiet') setStage('quiet');
  };

  // Meter: -60 dBFS .. 0 dBFS
  const pct = Math.max(0, Math.min(100, ((level + 60) / 60) * 100));
  const goal = ((HURRAH_THRESHOLD_DBFS + 60) / 60) * 100;

  return (
    <>
      <h3 className="hurrah">{t.hurrah}</h3>
      <p>
        {charge === 3 ? t.hurrahTriple : t.hurrahSingle}
        {extra ? ` · ${extra}` : ''}
      </p>
      {stage === 'ready' && (
        <>
          <p className="muted">{shouts === 3 ? t.hurrahMic3 : t.hurrahMic1}</p>
          {mic === false ? <p className="warn">{t.hurrahNoMicWarn}</p> : <p className="muted small">{t.hurrahAllowNote}</p>}
          <button className="primary big" onClick={listen}>
            🎤 {t.hurrahStart}
          </button>
        </>
      )}
      {stage === 'listening' && (
        <>
          <div className="meter" role="meter" aria-label="volume" aria-valuemin={-60} aria-valuemax={0} aria-valuenow={Math.round(Math.max(-60, Math.min(0, level)))}>
            <div className="meter-fill" style={{ width: `${pct}%` }} />
            <div className="meter-goal" style={{ left: `${goal}%` }} />
          </div>
          <p className="shout-count">
            {t.hurrahShout} {count}/{shouts}
          </p>
        </>
      )}
      {stage === 'quiet' && (
        <>
          <p className="warn">{t.hurrahQuiet}</p>
          <p className="muted small">{best >= HURRAH_THRESHOLD_DBFS ? t.hurrahShort : t.hurrahPeak(best, HURRAH_THRESHOLD_DBFS)}</p>
          <button className="primary" onClick={onFail}>
            {t.ok}
          </button>
        </>
      )}
      {stage === 'no-mic' && (
        <>
          <p className="warn">{t.hurrahNoMic}</p>
          <button className="primary" onClick={onFail}>
            {t.ok}
          </button>
        </>
      )}
      {stage === 'ready' && (
        <button
          className="ghost"
          onClick={() => {
            abort.current?.abort();
            onCancel();
          }}
        >
          {t.cancel}
        </button>
      )}
    </>
  );
}
