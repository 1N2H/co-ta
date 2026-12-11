import { Suspense, lazy, useState } from 'react';
import { Game, type GameConfig } from './ui/Game';
import { Rules } from './ui/Rules';
import { strings, type Lang } from './ui/i18n';
import { IconDefs, PieceSvg, type IconSet, type IconSets } from './ui/PieceSvg';
import type { Side } from './engine';

type Screen = { kind: 'menu' } | { kind: 'rules' } | { kind: 'online' } | { kind: 'game'; config: GameConfig; key: number };

const Online = lazy(() => import('./ui/online/Online'));

/** Online play is shown only in builds whose backend is deployed (CI sets VITE_ONLINE). */
const ONLINE = import.meta.env.VITE_ONLINE === '1' || import.meta.env.VITE_EMULATORS === '1';

/** Invite links look like https://…/?game=<id> */
const inviteId = () => (ONLINE ? new URLSearchParams(location.search).get('game') : null);

const load = <T,>(k: string, d: T): T => {
  try {
    const v = localStorage.getItem(k);
    return v ? (JSON.parse(v) as T) : d;
  } catch {
    return d;
  }
};

export default function App() {
  const [joinId, setJoinId] = useState<string | null>(inviteId);
  const [screen, setScreen] = useState<Screen>(() => (inviteId() ? { kind: 'online' } : { kind: 'menu' }));
  const [lang, setLangState] = useState<Lang>(() => load('cota.lang', 'vi'));
  const [iconSets, setIconSetsState] = useState<IconSets>(() => {
    const old = load<IconSet>('cota.icons', 'vn');
    return load<IconSets>('cota.iconSets', { red: old, green: old });
  });
  const [humanSide, setHumanSide] = useState<Side>('red');
  const [level, setLevel] = useState<'easy' | 'normal'>('normal');
  const t = strings(lang);

  const setLang = (l: Lang) => {
    setLangState(l);
    try {
      localStorage.setItem('cota.lang', JSON.stringify(l));
    } catch {
      /* storage unavailable */
    }
  };
  const setIconSet = (side: Side, s: IconSet) => {
    const next = { ...iconSets, [side]: s };
    setIconSetsState(next);
    try {
      localStorage.setItem('cota.iconSets', JSON.stringify(next));
    } catch {
      /* storage unavailable */
    }
  };

  if (screen.kind === 'game')
    return <Game key={screen.key} config={screen.config} lang={lang} iconSets={iconSets} onExit={() => setScreen({ kind: 'menu' })} />;
  if (screen.kind === 'online')
    return (
      <Suspense fallback={<div className="online-page loading">…</div>}>
        <Online
          lang={lang}
          iconSets={iconSets}
          joinId={joinId}
          onJoined={() => {
            setJoinId(null);
            history.replaceState(null, '', location.pathname);
          }}
          onExit={() => {
            setJoinId(null);
            history.replaceState(null, '', location.pathname);
            setScreen({ kind: 'menu' });
          }}
        />
      </Suspense>
    );
  if (screen.kind === 'rules') return <Rules lang={lang} iconSet={iconSets.red} onBack={() => setScreen({ kind: 'menu' })} />;

  const start = (config: GameConfig) => setScreen({ kind: 'game', config, key: Date.now() });

  return (
    <div className="menu">
      <div className="logo">
        {(['L', 'M', 'K'] as const).map((p, i) => (
          <svg key={p} viewBox="-0.5 -0.5 1 1" width={72} height={72}>
            <IconDefs set={iconSets[i === 1 ? 'green' : 'red']} />
            <PieceSvg look={{ type: p, side: i === 1 ? 'green' : 'red' }} set={iconSets[i === 1 ? 'green' : 'red']} />
          </svg>
        ))}
      </div>
      <h1>{t.title}</h1>
      <p className="subtitle">{t.subtitle}</p>

      <div className="menu-buttons">
        {ONLINE && (
          <button className="primary big online-btn" onClick={() => setScreen({ kind: 'online' })}>
            🌐 {lang === 'vi' ? 'Chơi online' : 'Play online'}
          </button>
        )}
        <button className="primary big" onClick={() => start({ mode: 'pvp', humanSide: 'red', level })}>
          {t.passPlay}
        </button>
        <div className="bot-row">
          <button className="primary big" onClick={() => start({ mode: 'bot', humanSide, level })}>
            {t.vsBot}
          </button>
          <div className="opts">
            <label>
              {t.youPlay}
              <select value={humanSide} onChange={(e) => setHumanSide(e.target.value as Side)}>
                <option value="red">{t.red}</option>
                <option value="green">{t.green}</option>
              </select>
            </label>
            <label>
              {t.level}
              <select value={level} onChange={(e) => setLevel(e.target.value as 'easy' | 'normal')}>
                <option value="easy">{t.easy}</option>
                <option value="normal">{t.normal}</option>
              </select>
            </label>
          </div>
        </div>
        <button className="big" onClick={() => setScreen({ kind: 'rules' })}>
          {t.rules}
        </button>
      </div>

      <div className="settings">
        {(['red', 'green'] as Side[]).map((side) => (
          <label key={side}>
            {t.iconSet} · {side === 'red' ? t.red : t.green}
            <select value={iconSets[side]} onChange={(e) => setIconSet(side, e.target.value as IconSet)}>
              <option value="vn">{t.iconVn}</option>
              <option value="intl">{t.iconIntl}</option>
            </select>
          </label>
        ))}
        <label>
          {t.language}
          <select value={lang} onChange={(e) => setLang(e.target.value as Lang)}>
            <option value="vi">Tiếng Việt</option>
            <option value="en">English</option>
          </select>
        </label>
      </div>
      <p className="muted small">{t.prototype}</p>
    </div>
  );
}
