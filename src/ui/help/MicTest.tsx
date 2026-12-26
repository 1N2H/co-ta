import { useEffect, useRef, useState } from 'react';
import { HURRAH_THRESHOLD_DBFS, micTest } from '../hurrah';
import type { Lang } from '../i18n';

const S = {
  vi: {
    title: '🎤 Thử micro (HURRAH)',
    hint: 'Bấm Bắt đầu rồi hét “HURRAAAH!!” thật to như khi chơi. Phải là tiếng hét thật, kéo dài một chút: thì thầm, gõ hay thổi vào micro không được tính. Vạch đậm là ngưỡng cần đạt, vạch đỏ là mức to nhất. Con số “to nhất” cho biết máy bạn ghi được tới đâu; gửi con số này cho đội làm game nếu hét hết cỡ mà vẫn không qua.',
    start: 'Bắt đầu',
    stop: 'Dừng',
    now: 'Hiện tại',
    max: 'To nhất',
    pass: (n: number) => `Được tính: ${n} tiếng HURRAH.`,
    short: 'Đủ to rồi, nhưng chưa phải tiếng hét: hãy hét dài “HURRAAAH!!”',
    fail: 'Chưa tới ngưỡng.',
    noMic: 'Không dùng được micro (không có micro hoặc chưa cho phép).',
  },
  en: {
    title: '🎤 Test microphone (HURRAH)',
    hint: 'Press Start and shout “HURRAAAH!!” as you would in a game. It must be a real shout, held for a moment: whispering, tapping or blowing does not count. The dark mark is the threshold, the red one your loudest. “Loudest” shows what your device records; send that number to the game team if your loudest shout still fails.',
    start: 'Start',
    stop: 'Stop',
    now: 'Now',
    max: 'Loudest',
    pass: (n: number) => (n === 1 ? '1 HURRAH counted.' : `${n} HURRAHs counted.`),
    short: 'Loud enough, but not a real shout yet: hold a long “HURRAAAH!!”',
    fail: 'Below the threshold.',
    noMic: 'No microphone could be used (none present or access refused).',
  },
};

export function MicTest({ lang }: { lang: Lang }) {
  const t = S[lang];
  const [running, setRunning] = useState(false);
  const [level, setLevel] = useState(-100);
  const [max, setMax] = useState<number | null>(null);
  const [counted, setCounted] = useState(0);
  const [noMic, setNoMic] = useState(false);
  const abort = useRef<AbortController | null>(null);
  useEffect(() => () => abort.current?.abort(), []);

  const start = async () => {
    abort.current = new AbortController();
    setRunning(true);
    setNoMic(false);
    setMax(-100);
    setCounted(0);
    const usable = await micTest((db, n) => {
      setLevel(db);
      setMax((m) => Math.max(m ?? -100, db));
      setCounted(n);
    }, abort.current.signal);
    setRunning(false);
    setNoMic(!usable);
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
      {max !== null && max > -100 && <p className={counted ? 'ok' : 'warn'}>{counted ? t.pass(counted) : max >= HURRAH_THRESHOLD_DBFS ? t.short : t.fail}</p>}
      {noMic && <p className="warn">{t.noMic}</p>}
      {running ? <button onClick={() => abort.current?.abort()}>{t.stop}</button> : <button className="primary" onClick={() => void start()}>{t.start}</button>}
    </div>
  );
}
