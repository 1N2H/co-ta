import { useEffect, useRef, useState } from 'react';
import { HURRAH_THRESHOLD_DBFS, micTest } from '../hurrah';
import type { Lang } from '../i18n';

const S = {
  vi: {
    title: '🎤 Thử micro (HURRAH)',
    hint: 'Bấm Bắt đầu rồi hô “HURRAH!!” thật to như khi chơi. Vạch đậm là ngưỡng cần đạt, vạch đỏ là mức to nhất. Con số “to nhất” cho biết máy bạn ghi được tới đâu; gửi con số này cho đội làm game nếu hô hết cỡ mà vẫn không qua.',
    start: 'Bắt đầu',
    stop: 'Dừng',
    now: 'Hiện tại',
    max: 'To nhất',
    pass: 'Đủ to: HURRAH sẽ được tính.',
    fail: 'Chưa tới ngưỡng.',
    noMic: 'Không dùng được micro (không có micro hoặc chưa cho phép).',
  },
  en: {
    title: '🎤 Test microphone (HURRAH)',
    hint: 'Press Start and shout “HURRAH!!” as loud as you would in a game. The dark mark is the threshold, the red one your loudest. “Loudest” shows what your device records; send that number to the game team if your loudest shout still fails.',
    start: 'Start',
    stop: 'Stop',
    now: 'Now',
    max: 'Loudest',
    pass: 'Loud enough: the HURRAH counts.',
    fail: 'Below the threshold.',
    noMic: 'No microphone could be used (none present or access refused).',
  },
};

export function MicTest({ lang }: { lang: Lang }) {
  const t = S[lang];
  const [running, setRunning] = useState(false);
  const [level, setLevel] = useState(-100);
  const [max, setMax] = useState<number | null>(null);
  const [noMic, setNoMic] = useState(false);
  const abort = useRef<AbortController | null>(null);
  useEffect(() => () => abort.current?.abort(), []);

  const start = async () => {
    abort.current = new AbortController();
    setRunning(true);
    setNoMic(false);
    setMax(-100);
    const r = await micTest((db, m) => {
      setLevel(db);
      setMax(m);
    }, abort.current.signal);
    setRunning(false);
    if (r === null) setNoMic(true);
  };

  const pct = (db: number) => Math.max(0, Math.min(100, ((db + 60) / 60) * 100));
  return (
    <div className="card mic-test">
      <h3>{t.title}</h3>
      <p className="muted small">{t.hint}</p>
      <div className="meter" role="meter" aria-label="volume" aria-valuemin={-60} aria-valuemax={0} aria-valuenow={Math.round(Math.max(-60, Math.min(0, (running ? level : -100))))}>
        <div className="meter-fill" style={{ width: `${pct(running ? level : -100)}%` }} />
        {max !== null && max > -100 && <div className="meter-max" style={{ left: `${Math.min(pct(max), 99.4)}%` }} />}
        <div className="meter-goal" style={{ left: `${pct(HURRAH_THRESHOLD_DBFS)}%` }} />
      </div>
      <p>
        {t.now}: <b>{running ? level.toFixed(1) : '—'} dBFS</b> · {t.max}: <b>{max !== null && max > -100 ? max.toFixed(1) : '—'} dBFS</b>
      </p>
      {max !== null && max > -100 && <p className={max >= HURRAH_THRESHOLD_DBFS ? 'ok' : 'warn'}>{max >= HURRAH_THRESHOLD_DBFS ? t.pass : t.fail}</p>}
      {noMic && <p className="warn">{t.noMic}</p>}
      {running ? <button onClick={() => abort.current?.abort()}>{t.stop}</button> : <button className="primary" onClick={() => void start()}>{t.start}</button>}
    </div>
  );
}
