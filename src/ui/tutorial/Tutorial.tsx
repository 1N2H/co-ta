import { useEffect, useMemo, useRef, useState } from 'react';
import { analyze, parseTile, type GameState, type Move } from '../../engine';
import { Board, type TargetKind } from '../Board';
import { PIECE_NAMES, type Lang } from '../i18n';
import { FxIcon, PieceSvg, type Glyph, type IconSets } from '../PieceSvg';
import { lossesOf, walksIntoSurround } from '../losses';
import { CHAPTERS, LESSONS, type Icon } from './lessons';
import { demoMove, lessonFrames, lessonMoves, pieceAt, type Frame } from './play';
import { ChapterIcon, PieceIcon } from './ChapterIcon';
import { BoardZoom } from '../BoardZoom';

/** Where the player stopped: the id of a lesson (the first tutorial stored a number under another name). */
const PROGRESS_KEY = 'cota.tutorialAt';
export const SEEN_KEY = 'cota.tutorialSeen';

const store = {
  get: (k: string) => {
    try {
      return localStorage.getItem(k);
    } catch {
      return null;
    }
  },
  set: (k: string, v: string) => {
    try {
      localStorage.setItem(k, v);
    } catch {
      /* storage unavailable */
    }
  },
};

const T = {
  vi: { prev: '‹ Trước', next: 'Tiếp ›', finish: 'Bắt đầu chơi', skip: 'Bỏ qua hướng dẫn', wellDone: 'Chính xác! Giỏi lắm.', tryAgain: 'Chưa đúng, thử lại nhé.', topics: 'Các chủ đề', language: 'Ngôn ngữ' },
  en: { prev: '‹ Back', next: 'Next ›', finish: 'Start playing', skip: 'Skip tutorial', wellDone: 'Correct! Well done.', tryAgain: 'Not quite, try again.', topics: 'Topics', language: 'Language' },
};

const FX_NAMES: Record<Lang, Record<Glyph, string>> = {
  vi: { stun: 'choáng', tied: 'trói', boost: '+1 bước', discourage: '−1 bước' },
  en: { stun: 'stunned', tied: 'tied', boost: '+1 step', discourage: '−1 step' },
};

/** Pause on the first picture, between moves, and on the last picture before the loop starts again. */
const FIRST_MS = 1800;
const STEP_MS = 1500;
const LAST_MS = 2600;

interface Props {
  lang: Lang;
  setLang: (l: Lang) => void;
  iconSets: IconSets;
  /** Open on this lesson (from the help assistant) instead of where the player stopped. */
  at?: string;
  onExit: () => void;
}

/** What is going on in a lesson. The demo is a film: picture `at` of showing number `loop`. */
interface Show {
  id: string;
  loop: number;
  at: number;
  /** Tasks: the picked piece, the solved position, and whether the last try was wrong. */
  selected: number | null;
  answer: Frame | null;
  wrong: boolean;
}
const opening = (id: string): Show => ({ id, loop: 0, at: 0, selected: null, answer: null, wrong: false });

export function Tutorial({ lang, setLang, iconSets, at: asked, onExit }: Props) {
  const t = T[lang];
  const [i, setI] = useState(() => Math.max(0, LESSONS.findIndex((l) => l.id === (asked ?? store.get(PROGRESS_KEY)))));
  const lesson = LESSONS[i];
  const chapter = CHAPTERS[lesson.chapter];
  const [stored, setShow] = useState(() => opening(lesson.id));
  // Another lesson starts from its first picture, already in this very render.
  const show = stored.id === lesson.id ? stored : opening(lesson.id);
  if (show !== stored) setShow(show);
  const { loop, at, selected, answer, wrong } = show;
  const frames = useMemo(() => lessonFrames(lesson), [lesson]);

  const topics = useRef<HTMLElement>(null);
  useEffect(() => {
    if (lesson.id !== asked) store.set(PROGRESS_KEY, lesson.id);
    window.scrollTo(0, 0); // on a phone the player may have scrolled down to a long text
    // On a phone the topics are one row to swipe: keep the current one in the middle.
    const row = topics.current;
    const here = row?.children[lesson.chapter] as HTMLElement | undefined;
    if (row && here) row.scrollTo({ left: here.offsetLeft - row.offsetLeft - (row.clientWidth - here.clientWidth) / 2, behavior: 'smooth' });
  }, [lesson, asked]);

  useEffect(() => {
    if (frames.length < 2) return;
    const lastPicture = at === frames.length - 1;
    const wait = lastPicture ? LAST_MS : at === 0 ? FIRST_MS : STEP_MS;
    const timer = setTimeout(() => setShow((s) => (lastPicture ? { ...s, loop: s.loop + 1, at: 0 } : { ...s, at: s.at + 1 })), wait);
    return () => clearTimeout(timer);
  }, [frames, loop, at]);

  const { state, move } = answer ?? frames[at];
  const before = answer ? frames[0].state : at > 0 ? frames[at - 1].state : null;
  const analysis = useMemo(() => analyze(state), [state]);
  const fallen = useMemo(() => (move ? lossesOf(before, state, null) : []), [before, state, move]);

  // Where a piece can go: the lesson's piece before the film starts, or the one picked in a task.
  const waiting = at === 0 && !answer;
  const shown = lesson.task ? selected : lesson.showMoves && waiting ? pieceAt(state, lesson.showMoves) : null;
  const moves = useMemo(() => (shown === null ? [] : lessonMoves(state, shown)), [state, shown]);
  const charging = !!lesson.demo?.some((d) => d.charge);
  const targets = useMemo(() => {
    const m = new Map<number, TargetKind>();
    for (const mv of moves) if (!mv.charge) m.set(mv.to, 'move');
    // Tiles that need a shout are left out until the lesson about it.
    if (charging) for (const mv of moves) if (!m.has(mv.to)) m.set(mv.to, 'charge');
    return m;
  }, [moves, charging]);
  const traps = useMemo(() => new Set(moves.filter((m) => walksIntoSurround(turnTo(state, m), m)).map((m) => m.to)), [moves, state]);
  const labels = useMemo(() => {
    const all = lesson.labels?.map((l) => l.split(':')).map(([tile, n]): [number, string] => [parseTile(tile), n]) ?? [];
    return new Map(all.filter(([tile]) => state.board[tile] === null));
  }, [lesson, state]);

  const onTile = (tile: number) => {
    const { task } = lesson;
    if (!task || answer) return;
    if (selected !== null && targets.has(tile)) {
      const right = selected === pieceAt(state, task.from) && tile === parseTile(task.to);
      setShow({ ...show, selected: null, wrong: !right, answer: right ? demoMove(state, task) : null });
      return;
    }
    const id = state.board[tile];
    const own = id !== null && state.pieces[id].side === 'red';
    setShow({ ...show, selected: own ? id : null, wrong: !own && selected === null });
  };

  const leave = () => {
    store.set(SEEN_KEY, '1');
    onExit();
  };
  const go = (n: number) => {
    if (n < LESSONS.length) return setI(Math.max(0, n));
    store.set(PROGRESS_KEY, LESSONS[0].id);
    leave();
  };
  const firstOf = (c: number) => LESSONS.findIndex((l) => l.chapter === c);
  const place = (k: number, here: number) => (k === here ? 'on' : k < here ? 'done' : '');
  const dais = lesson.pieces === 'full' ? [] : state.pieces.filter((p) => p.zone === 'dais');

  return (
    <div className="game tutorial">
      <header className="game-head">
        <button className="ghost" onClick={leave}>
          ✕ {t.skip}
        </button>
        <div className="lang-switch" role="group" aria-label={t.language}>
          {(['en', 'vi'] as Lang[]).map((l) => (
            <button key={l} className={l === lang ? 'on' : ''} aria-pressed={l === lang} onClick={() => setLang(l)}>
              {l === 'en' ? 'English' : 'Tiếng Việt'}
            </button>
          ))}
        </div>
      </header>
      <div className="tutorial-body">
        <main className="board-wrap">
          <Board
            // Another lesson, a new showing or another set of pieces is a hard cut: no piece slides back.
            key={`${lesson.id}-${loop}-${lesson.then ? at : ''}`}
            state={state}
            analysis={analysis}
            sets={iconSets}
            flipped={false}
            selectedTile={shown !== null ? state.pieces[shown].pos : null}
            targets={targets}
            targetSide={shown !== null ? state.pieces[shown].side : 'red'}
            labels={labels}
            lastMove={move ? { from: move.from, to: move.to, extra: move.express?.to } : null}
            secretSide={lesson.secret ? 'red' : null}
            fallen={fallen}
            traps={traps}
            spotlight={lesson.spotlight?.map(parseTile)}
            onTileClick={onTile}
          />
          <BoardZoom lang={lang} />
        </main>
        <aside className="lesson">
          <nav className="chapters" ref={topics} aria-label={t.topics}>
            {CHAPTERS.map((c, k) => (
              <button key={c.id} className={place(k, lesson.chapter)} onClick={() => setI(firstOf(k))} aria-label={c.title[lang]} aria-current={k === lesson.chapter ? 'true' : undefined} title={c.title[lang]}>
                <ChapterIcon icon={c.icon} set={iconSets.red} />
              </button>
            ))}
          </nav>
          <div className="chapter-line">
            <b>{chapter.title[lang]}</b>
            <span className="parts">
              {chapter.lessons.map((l, k) => (
                <button key={l.id} className={place(k, lesson.part)} onClick={() => setI(firstOf(lesson.chapter) + k)} aria-label={l.title[lang]} aria-current={k === lesson.part ? 'step' : undefined} title={l.title[lang]} />
              ))}
            </span>
          </div>
          <div className="lesson-text">
            <h2>{lesson.title[lang]}</h2>
            <p className="narration">{lesson.text[lang]}</p>
            {dais.length > 0 && (
              <div className="lesson-dais">
                {dais.map((p) => (
                  <svg key={p.id} viewBox="-0.5 -0.5 1 1" width={48} height={48}>
                    <PieceSvg look={{ type: p.type, side: p.side }} set={iconSets[p.side]} />
                  </svg>
                ))}
              </div>
            )}
            {lesson.show?.map((row, k) => (
              <div key={k} className="icon-group">
                {row.label && <b>{row.label[lang]}</b>}
                <Icons icons={row.icons} lang={lang} iconSets={iconSets} />
              </div>
            ))}
            {lesson.trade && (
              <div className="trade">
                <Icons icons={lesson.trade.give} lang={lang} iconSets={iconSets} />
                <span aria-hidden="true">➜</span>
                <Icons icons={lesson.trade.get} lang={lang} iconSets={iconSets} />
              </div>
            )}
            {lesson.effects && (
              <div className="legend fx-legend">
                {lesson.effects.map((g) => (
                  <span key={g}>
                    <FxIcon glyph={g} /> {FX_NAMES[lang][g]}
                  </span>
                ))}
              </div>
            )}
            {lesson.task && (
              <p className={`task ${answer ? 'ok' : wrong ? 'no' : ''}`} aria-live="polite">
                {answer ? t.wellDone : `${wrong ? `${t.tryAgain} ` : ''}${lesson.task.hint[lang]}`}
              </p>
            )}
          </div>
          <div className="lesson-nav">
            <button onClick={() => go(i - 1)} disabled={i === 0}>
              {t.prev}
            </button>
            <button className="primary" onClick={() => go(i + 1)} disabled={!!lesson.task && !answer}>
              {i === LESSONS.length - 1 ? t.finish : t.next}
            </button>
          </div>
        </aside>
      </div>
    </div>
  );
}

const turnTo = (s: GameState, m: Move): GameState => ({ ...s, turn: s.pieces[m.piece].side, result: null });

function Icons({ icons, lang, iconSets }: { icons: Icon[]; lang: Lang; iconSets: IconSets }) {
  return (
    <div className="icon-row">
      {icons.map((p) => (
        <span key={p}>
          <PieceIcon icon={p} set={iconSets.red} size={36} />
          {PIECE_NAMES[lang][p]}
        </span>
      ))}
    </div>
  );
}
