import { Suspense, lazy, useCallback, useEffect, useState } from 'react';
import boatGreen from './art/boat-green.svg';
import boatRed from './art/boat-red.svg';
import { Game, type GameConfig } from './ui/Game';
import { Rules } from './ui/Rules';
import { reportsGames } from './ui/aiProfile';
import { PlayedCounter } from './ui/PlayedCounter';
import { InstallButton, OfflineNote, useAutoUpdate, usePwa } from './ui/Pwa';
import { strings, type Lang } from './ui/i18n';
import { storeLang, storedLang } from './ui/lang';
import { rotates, setRotates } from './ui/rotate';
import { IconMasks, PieceSvg, type IconSet, type IconSets } from './ui/PieceSvg';
import { listGames, loadCurrent, type CurrentGame } from './ui/archive';
import { localSheet } from './ui/useLocalController';
import type { BotLevel, GameState, Side, Variant } from './engine';

type Screen =
  | { kind: 'menu' }
  | { kind: 'rules' }
  | { kind: 'help'; resume?: boolean }
  /** `at`: a lesson the help assistant pointed to; leaving it goes back to the conversation. */
  | { kind: 'tutorial'; at?: string }
  | { kind: 'puzzle' }
  | { kind: 'online' }
  /** `id`: a game that just ended, for the computer to review. */
  | { kind: 'archive'; id?: string }
  | { kind: 'game'; config: GameConfig; key: number; resume?: CurrentGame };

const Tutorial = lazy(() => import('./ui/tutorial/Tutorial').then((m) => ({ default: m.Tutorial })));
const HelpPage = lazy(() => import('./ui/help/HelpPage').then((m) => ({ default: m.HelpPage })));
const ArchivePage = lazy(() => import('./ui/ArchivePage').then((m) => ({ default: m.ArchivePage })));
const PuzzlePage = lazy(() => import('./ui/puzzle/PuzzlePage').then((m) => ({ default: m.PuzzlePage })));

/** Shared puzzle results link to https://…/?puzzle */
const puzzleLink = () => new URLSearchParams(location.search).has('puzzle');

/** Today's puzzle status for the menu button (read without loading the puzzle pool). */
function puzzleBadge(): { solved: boolean; streak: number } {
  try {
    const s = JSON.parse(localStorage.getItem('cota.puzzles') || 'null') as { lastSolved: number; streak: number } | null;
    const today = Math.floor((Date.now() + 7 * 3600_000 - Date.UTC(2026, 11, 1)) / 86_400_000) + 1;
    if (!s) return { solved: false, streak: 0 };
    return { solved: s.lastSolved === today, streak: s.lastSolved >= today - 1 ? s.streak : 0 };
  } catch {
    return { solved: false, streak: 0 };
  }
}

/** The tutorial opens by itself the first time the app runs (requirement doc, Help menu). */
const firstRun = () => {
  try {
    return !localStorage.getItem('cota.tutorialSeen');
  } catch {
    return false;
  }
};

const loadOnline = () => import('./ui/online/Online');
const Online = lazy(loadOnline);

/** Online play is shown only in builds whose backend is deployed (CI sets VITE_ONLINE). */
const ONLINE = import.meta.env.VITE_ONLINE === '1' || import.meta.env.VITE_EMULATORS === '1';

/** Invite links look like https://…/?game=<id> */
const inviteId = () => (ONLINE ? new URLSearchParams(location.search).get('game') : null);

/** Tapped notifications open https://…/?open=<game id> (or "lobby"). */
const isOpenId = (v: unknown): v is string => typeof v === 'string' && /^[A-Za-z0-9]{1,40}$/.test(v);
const openedId = () => {
  const v = ONLINE ? new URLSearchParams(location.search).get('open') : null;
  return isOpenId(v) ? v : null;
};

const load = <T,>(k: string, d: T): T => {
  try {
    const v = localStorage.getItem(k);
    return v ? (JSON.parse(v) as T) : d;
  } catch {
    return d;
  }
};

const save = (k: string, v: unknown) => {
  try {
    localStorage.setItem(k, JSON.stringify(v));
  } catch {
    /* storage unavailable */
  }
};

const someSide = (): Side => (Math.random() < 0.5 ? 'red' : 'green');

export default function App() {
  const [iconSets, setIconSets] = useState<IconSets>(() => {
    const old = load<IconSet>('cota.icons', 'vn');
    return load<IconSets>('cota.iconSets', { red: old, green: old });
  });
  return (
    <>
      <IconMasks sets={iconSets} />
      <Screens iconSets={iconSets} setIconSets={setIconSets} />
    </>
  );
}

function Screens({ iconSets, setIconSets }: { iconSets: IconSets; setIconSets: (s: IconSets) => void }) {
  const [joinId, setJoinId] = useState<string | null>(inviteId);
  const [openId, setOpenId] = useState<string | null>(openedId);
  const [screen, setScreen] = useState<Screen>(() =>
    inviteId() || openedId() ? { kind: 'online' } : puzzleLink() ? { kind: 'puzzle' } : firstRun() ? { kind: 'tutorial' } : { kind: 'menu' },
  );
  const [lang, setLangState] = useState<Lang>(storedLang);
  const pwaState = usePwa();
  // A notification tapped while the app is open: the service worker passes it on.
  useEffect(() => {
    if (!ONLINE || !('serviceWorker' in navigator)) return;
    const onMessage = (e: MessageEvent<{ open?: unknown } | null>) => {
      const id = e.data?.open;
      if (!isOpenId(id)) return;
      setOpenId(id);
      setScreen({ kind: 'online' });
    };
    navigator.serviceWorker.addEventListener('message', onMessage);
    return () => navigator.serviceWorker.removeEventListener('message', onMessage);
  }, []);
  const onOpened = useCallback(() => {
    setOpenId(null);
    history.replaceState(null, '', location.pathname);
  }, []);
  useAutoUpdate(screen.kind === 'menu');
  const [humanSide, setHumanSide] = useState<Side | 'random'>(() => load<Side | 'random'>('cota.side', 'red'));
  const [level, setLevel] = useState<BotLevel>(() => load<BotLevel>('cota.level', 'normal'));
  const [variant, setVariant] = useState<Variant>(() => load<Variant>('cota.variant', 'standard'));
  const [rotate, setRotate] = useState(rotates);
  const [dialog, setDialog] = useState<'bot' | 'pvp' | 'options' | null>(null);
  const t = strings(lang);
  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  const setLang = (l: Lang) => {
    setLangState(l);
    storeLang(l);
  };
  const setIconSet = (side: Side, s: IconSet) => {
    const next = { ...iconSets, [side]: s };
    setIconSets(next);
    save('cota.iconSets', next);
  };

  const start = (config: GameConfig) => {
    setDialog(null);
    setScreen({ kind: 'game', config, key: Date.now() });
  };
  const pickLevel = (v: BotLevel) => {
    setLevel(v);
    save('cota.level', v);
  };
  /** Go on from a position of an old game. */
  const playFrom = (state: GameState, side: Side) => {
    const config: GameConfig = { mode: 'bot', humanSide: side, level, variant: state.variant ?? 'standard' };
    // An id of this shape is never sent to the server: the game it started from has been counted.
    setScreen({ kind: 'game', config, key: Date.now(), resume: { id: `from-${Date.now().toString(36)}`, startedAt: Date.now(), config, state } });
  };

  if (screen.kind === 'game')
    return (
      <Game
        key={screen.key}
        config={screen.config}
        resume={screen.resume}
        lang={lang}
        iconSets={iconSets}
        onExit={() => setScreen({ kind: 'menu' })}
        onNew={(lv) => {
          if (lv) pickLevel(lv);
          setScreen({ kind: 'game', config: { ...screen.config, humanSide: screen.config.mode === 'bot' && humanSide === 'random' ? someSide() : screen.config.humanSide, level: lv ?? screen.config.level }, key: Date.now() });
        }}
        onReview={(id) => setScreen({ kind: 'archive', id })}
      />
    );
  if (screen.kind === 'online')
    return (
      <Suspense fallback={<div className="online-page loading">…</div>}>
        <Online
          lang={lang}
          iconSets={iconSets}
          joinId={joinId}
          openId={openId}
          onOpened={onOpened}
          onJoined={() => {
            setJoinId(null);
            history.replaceState(null, '', location.pathname);
          }}
          onPlayFrom={playFrom}
          onExit={() => {
            setJoinId(null);
            history.replaceState(null, '', location.pathname);
            setScreen({ kind: 'menu' });
          }}
        />
      </Suspense>
    );
  if (screen.kind === 'archive')
    return (
      <Suspense fallback={<div className="online-page loading">…</div>}>
        <ArchivePage lang={lang} iconSets={iconSets} id={screen.id} onPlayFrom={playFrom} onBack={() => setScreen({ kind: 'menu' })} />
      </Suspense>
    );
  if (screen.kind === 'tutorial' || screen.kind === 'help' || screen.kind === 'puzzle')
    return (
      <Suspense fallback={<div className="online-page loading">…</div>}>
        {screen.kind === 'puzzle' ? (
          <PuzzlePage
            lang={lang}
            iconSets={iconSets}
            onExit={() => {
              history.replaceState(null, '', location.pathname);
              setScreen({ kind: 'menu' });
            }}
          />
        ) : screen.kind === 'tutorial' ? (
          <Tutorial lang={lang} setLang={setLang} iconSets={iconSets} at={screen.at} onExit={(finished) => (screen.at ? setScreen({ kind: 'help', resume: true }) : finished && listGames().length === 0 ? start({ mode: 'bot', humanSide: 'red', level: 'easy', variant: 'standard' }) : setScreen({ kind: 'menu' }))} />
        ) : (
          <HelpPage
            lang={lang}
            onBack={() => setScreen({ kind: 'menu' })}
            resume={screen.resume}
            onTutorial={(at) => setScreen({ kind: 'tutorial', at })}
            onRules={() => setScreen({ kind: 'rules' })}
          />
        )}
      </Suspense>
    );
  if (screen.kind === 'rules') return <Rules lang={lang} iconSet={iconSets.red} onBack={() => setScreen({ kind: 'menu' })} />;

  const pz = puzzleBadge();
  const current = loadCurrent();
  const { online } = pwaState;

  const vi = lang === 'vi';
  const modeSelect = (
    <>
      <label>
        {vi ? 'Chế độ' : 'Mode'}
        <select
          value={variant}
          onChange={(e) => {
            const v = e.target.value as Variant;
            setVariant(v);
            save('cota.variant', v);
          }}
        >
          <option value="standard">{vi ? 'Tiêu chuẩn (đầy đủ luật)' : 'Standard (full rules)'}</option>
          <option value="beginner">{vi ? 'Nhập môn (ít quân, luật đơn giản)' : 'Beginner (fewer pieces, simpler rules)'}</option>
        </select>
      </label>
      {variant === 'beginner' && (
        <p className="muted small">
          {vi
            ? 'Không có Gián điệp, Quân nhạc, Bồ câu, Biệt kích và Hiến tế; mỗi bên bớt Ngựa, Xe bên phải và Pháo bên trái. Hợp cho người mới, nhất là người đã biết cờ tướng.'
            : 'No Spy, Band, Pigeon, Rangers or sacrifice, and each side plays without its right Horse and Chariot and left Gun. Good for newcomers, especially xiangqi players.'}
        </p>
      )}
    </>
  );
  const go = (
    <button className="primary big" onClick={() => start({ mode: dialog === 'bot' ? 'bot' : 'pvp', humanSide: dialog !== 'bot' ? 'red' : humanSide === 'random' ? someSide() : humanSide, level, variant })}>
      {vi ? 'Vào trận' : 'To battle'}
    </button>
  );

  return (
    <div className="menu">
      <div className="lang-switch" role="group" aria-label={t.language}>
        {(['en', 'vi'] as Lang[]).map((l) => (
          <button key={l} className={l === lang ? 'on' : ''} aria-pressed={l === lang} onClick={() => setLang(l)}>
            {l === 'en' ? 'English' : 'Tiếng Việt'}
          </button>
        ))}
      </div>
      {/* The two words of the name stand on the two banks of the river. */}
      <header className="masthead">
        <p className="subtitle">{t.subtitle}</p>
        <h1 aria-label={t.title}>
          <span>Cờ</span>
          <i className="water">
            <img src={boatGreen} alt="" />
            <img src={boatRed} alt="" />
          </i>
          <span>Ta</span>
        </h1>
      </header>

      <div className="menu-buttons">
        {current && (
          <button className="primary big resume-btn" onClick={() => setScreen({ kind: 'game', config: current.config, resume: current, key: Date.now() })}>
            {vi ? 'Chơi tiếp ván dở' : 'Continue your game'}
            <small>
              {localSheet(current.config, lang, current.startedAt).event} · {t.plies(current.state.history.length)}
            </small>
          </button>
        )}
        {ONLINE && (
          <button className={`big online-btn ${current ? '' : 'primary'}`} disabled={!online} onPointerEnter={() => void loadOnline().catch(() => {})} onClick={() => setScreen({ kind: 'online' })}>
            {vi ? 'Chơi online' : 'Play online'}
          </button>
        )}
        <div className="pair">
          <button className="big" onClick={() => setDialog('bot')}>
            {t.vsBot}
          </button>
          <button className="big" onClick={() => setDialog('pvp')}>
            {t.passPlay}
          </button>
        </div>
        <nav className="menu-links">
          <button className="ghost" onClick={() => setScreen({ kind: 'help' })}>
            {vi ? 'Học chơi' : 'Learn to play'}
          </button>
          <button className="ghost" onClick={() => setScreen({ kind: 'puzzle' })}>
            {vi ? 'Đố hôm nay' : 'Daily puzzle'}
            {pz.solved ? ' ✓' : ''}
            {pz.streak > 0 && <em title={vi ? `Chuỗi ${pz.streak} ngày` : `${pz.streak}-day streak`}>{pz.streak}</em>}
          </button>
          <button className="ghost" onClick={() => setScreen({ kind: 'archive' })}>
            {vi ? 'Ván đã chơi' : 'Played games'}
          </button>
          <button className="ghost" onClick={() => setDialog('options')}>
            {vi ? 'Tuỳ chọn' : 'Options'}
          </button>
          <InstallButton lang={lang} />
        </nav>
      </div>
      <OfflineNote lang={lang} />

      <footer>
        <PlayedCounter lang={lang} />
        {reportsGames && (
          <p>
            {vi
              ? 'Ván đấu với máy và ván hai người cùng máy, khi chơi xong, được gửi lên máy chủ để đếm và để máy học: chỉ có nước đi và kết quả, không có tên. Khi app gặp lỗi, nội dung lỗi cũng được gửi, không có tên.'
              : 'Games against the computer and on one shared device are sent to the server when they end, to be counted and for the computer to learn from: moves and result only, no names. If the app runs into an error, the error is sent too, without names.'}
          </p>
        )}
        <p>{t.prototype}</p>
      </footer>

      {dialog && (
        <div className="modal-bg" onClick={() => setDialog(null)}>
          <div className="modal" role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()}>
            <h3>{dialog === 'bot' ? t.vsBot : dialog === 'pvp' ? t.passPlay : vi ? 'Tuỳ chọn' : 'Options'}</h3>
            {dialog === 'bot' && (
              <>
                <label>
                  {t.youPlay}
                  <select value={humanSide} onChange={(e) => {
                      const v = e.target.value as Side | 'random';
                      setHumanSide(v);
                      save('cota.side', v);
                    }}
                  >
                    <option value="red">{t.red}</option>
                    <option value="green">{t.green}</option>
                    <option value="random">{t.random}</option>
                  </select>
                </label>
                <label>
                  {t.level}
                  <select
                    value={level}
                    onChange={(e) => pickLevel(e.target.value as BotLevel)}
                  >
                    <option value="easy">{t.easy}</option>
                    <option value="normal">{t.normal}</option>
                    <option value="hard">{vi ? 'Khó' : 'Hard'}</option>
                    <option value="expert">{vi ? 'Cao thủ' : 'Expert'}</option>
                  </select>
                </label>
                {modeSelect}
                {go}
              </>
            )}
            {dialog === 'pvp' && (
              <>
                <label>
                  {t.rotate}
                  <select
                    value={rotate ? 'on' : 'off'}
                    onChange={(e) => {
                      setRotate(e.target.value === 'on');
                      setRotates(e.target.value === 'on');
                    }}
                  >
                    <option value="off">{t.rotateOff}</option>
                    <option value="on">{t.rotateOn}</option>
                  </select>
                </label>
                {modeSelect}
                {go}
              </>
            )}
            {dialog === 'options' &&
              (['red', 'green'] as Side[]).map((side) => (
                <label key={side} className="icon-choice">
                  {t.iconSet} · {side === 'red' ? t.red : t.green}
                  <span className="logo">
                    {(['L', 'M', 'K', 'T'] as const).map((p) => (
                      <svg key={p} viewBox="-0.5 -0.5 1 1" width={48} height={48} aria-hidden="true">
                        <PieceSvg look={{ type: p, side }} set={iconSets[side]} />
                      </svg>
                    ))}
                  </span>
                  <select value={iconSets[side]} onChange={(e) => setIconSet(side, e.target.value as IconSet)}>
                    <option value="vn">{t.iconVn}</option>
                    <option value="intl">{t.iconIntl}</option>
                  </select>
                </label>
              ))}
            <button className="ghost" onClick={() => setDialog(null)}>
              {vi ? 'Đóng' : 'Close'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
