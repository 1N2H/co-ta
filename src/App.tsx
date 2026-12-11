import { useState } from 'react';
import { Game, type GameConfig } from './ui/Game';
import { Rules } from './ui/Rules';
import { strings, type Lang } from './ui/i18n';
import { IconDefs, PieceSvg, type IconSet } from './ui/PieceSvg';
import type { Side } from './engine';

type Screen = { kind: 'menu' } | { kind: 'rules' } | { kind: 'game'; config: GameConfig; key: number };

const load = <T,>(k: string, d: T): T => {
  try {
    const v = localStorage.getItem(k);
    return v ? (JSON.parse(v) as T) : d;
  } catch {
    return d;
  }
};

export default function App() {
  const [screen, setScreen] = useState<Screen>({ kind: 'menu' });
  const [lang, setLangState] = useState<Lang>(() => load('cota.lang', 'vi'));
  const [iconSet, setIconSetState] = useState<IconSet>(() => load('cota.icons', 'vn'));
  const [humanSide, setHumanSide] = useState<Side>('red');
  const [level, setLevel] = useState<'easy' | 'normal'>('normal');
  const t = strings(lang);

  const setLang = (l: Lang) => {
    setLangState(l);
    localStorage.setItem('cota.lang', JSON.stringify(l));
  };
  const setIconSet = (s: IconSet) => {
    setIconSetState(s);
    localStorage.setItem('cota.icons', JSON.stringify(s));
  };

  if (screen.kind === 'game')
    return <Game key={screen.key} config={screen.config} lang={lang} iconSet={iconSet} onExit={() => setScreen({ kind: 'menu' })} />;
  if (screen.kind === 'rules') return <Rules lang={lang} iconSet={iconSet} onBack={() => setScreen({ kind: 'menu' })} />;

  const start = (config: GameConfig) => setScreen({ kind: 'game', config, key: Date.now() });

  return (
    <div className="menu">
      <div className="logo">
        {(['L', 'M', 'K'] as const).map((p, i) => (
          <svg key={p} viewBox="-0.5 -0.5 1 1" width={72} height={72}>
            <IconDefs set={iconSet} />
            <PieceSvg look={{ type: p, side: i === 1 ? 'green' : 'red' }} set={iconSet} />
          </svg>
        ))}
      </div>
      <h1>{t.title}</h1>
      <p className="subtitle">{t.subtitle}</p>

      <div className="menu-buttons">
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
        <label>
          {t.iconSet}
          <select value={iconSet} onChange={(e) => setIconSet(e.target.value as IconSet)}>
            <option value="vn">{t.iconVn}</option>
            <option value="intl">{t.iconIntl}</option>
          </select>
        </label>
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
