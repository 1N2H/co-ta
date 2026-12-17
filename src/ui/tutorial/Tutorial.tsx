import { useEffect, useMemo, useRef, useState } from 'react';
import { analyze, movesForPiece, parseTile, type GameState, type Move } from '../../engine';
import { Board, type TargetKind } from '../Board';
import type { Lang } from '../i18n';
import { IconDefs, PieceSvg, type IconSets } from '../PieceSvg';
import { LESSONS } from './lessons';
import { demoMove, lessonState } from './play';
import { BoardZoom } from '../BoardZoom';

const PROGRESS_KEY = 'cota.tutorialStep';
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
  vi: { prev: '‹ Trước', next: 'Tiếp ›', finish: 'Bắt đầu chơi', skip: 'Bỏ qua hướng dẫn', speak: '🔊 Đọc to', mute: '🔇 Tắt đọc', step: (i: number, n: number) => `Bài ${i}/${n}`, wellDone: 'Chính xác! Giỏi lắm.', tryAgain: 'Chưa đúng, thử lại nhé.', replay: '↻ Xem lại' },
  en: { prev: '‹ Back', next: 'Next ›', finish: 'Start playing', skip: 'Skip tutorial', speak: '🔊 Read aloud', mute: '🔇 Stop reading', step: (i: number, n: number) => `Lesson ${i}/${n}`, wellDone: 'Correct! Well done.', tryAgain: 'Not quite, try again.', replay: '↻ Replay' },
};

export function Tutorial({ lang, iconSets, onExit }: { lang: Lang; iconSets: IconSets; onExit: () => void }) {
  const t = T[lang];
  const [i, setI] = useState(() => Math.min(LESSONS.length - 1, Number(store.get(PROGRESS_KEY) || 0)));
  const lesson = LESSONS[i];
  const [state, setState] = useState<GameState>(() => lessonState(lesson));
  const [last, setLast] = useState<Move | null>(null);
  const [speak, setSpeak] = useState(false);
  const [selected, setSelected] = useState<number | null>(null);
  const [feedback, setFeedback] = useState<'ok' | 'no' | null>(null);
  const [run, setRun] = useState(0); // restart counter for the demo loop
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);

  useEffect(() => store.set(PROGRESS_KEY, String(i)), [i]);

  // Animated demo: play the lesson's moves, pause, then start again.
  useEffect(() => {
    timers.current.forEach(clearTimeout);
    timers.current = [];
    const start = lessonState(lesson);
    setState(start);
    setLast(null);
    setSelected(null);
    setFeedback(null);
    if (!lesson.demo?.length) return;
    let s = start;
    const steps: { state: GameState; move: Move }[] = [];
    for (const d of lesson.demo) {
      const r = demoMove(s, d);
      if (!r) break;
      steps.push(r);
      s = r.state;
    }
    const at = (ms: number, fn: () => void) => timers.current.push(setTimeout(fn, ms));
    let tick = 1600;
    steps.forEach((r) => {
      at(tick, () => {
        setState(r.state);
        setLast(r.move);
      });
      tick += 1300;
    });
    at(tick + 1600, () => setRun((x) => x + 1));
    return () => timers.current.forEach(clearTimeout);
  }, [lesson, run]);

  // Narration with the device's speech synthesis.
  useEffect(() => {
    if (!('speechSynthesis' in window)) return;
    window.speechSynthesis.cancel();
    if (!speak) return;
    const u = new SpeechSynthesisUtterance(`${lesson.title[lang]}. ${lesson.text[lang]}`);
    u.lang = lang === 'vi' ? 'vi-VN' : 'en-US';
    u.rate = lang === 'vi' ? 1 : 1.02;
    window.speechSynthesis.speak(u);
    return () => window.speechSynthesis.cancel();
  }, [lesson, lang, speak]);

  const analysis = useMemo(() => analyze(state), [state]);

  // Legal-move dots: the lesson's highlighted piece, or the piece picked in a task.
  const targets = useMemo(() => {
    const m = new Map<number, TargetKind>();
    const from = lesson.task ? selected : lesson.showMoves && !last ? state.board[parseTile(lesson.showMoves)] : null;
    if (from === null || from === undefined) return m;
    const st = { ...state, turn: state.pieces[from].side };
    for (const mv of movesForPiece(st, from)) {
      const k: TargetKind = mv.charge ? 'charge' : mv.kills.length ? 'kill' : mv.kind === 'deploy' ? 'deploy' : 'move';
      if (!m.has(mv.to) || k === 'kill') m.set(mv.to, k);
    }
    return m;
  }, [lesson, state, last, selected]);

  const onTile = (tile: number) => {
    const task = lesson.task;
    if (!task || feedback === 'ok') return;
    const id = state.board[tile];
    if (selected !== null && targets.has(tile)) {
      if (state.pieces[selected].pos === parseTile(task.from) && tile === parseTile(task.to)) {
        const r = demoMove(state, { from: task.from, to: task.to });
        if (r) {
          setState(r.state);
          setLast(r.move);
        }
        setFeedback('ok');
      } else setFeedback('no');
      setSelected(null);
      return;
    }
    if (id !== null && state.pieces[id].side === 'red') {
      setSelected(id);
      setFeedback(null);
    } else setFeedback(selected === null ? 'no' : null);
  };

  const go = (n: number) => {
    if (n >= LESSONS.length) {
      store.set(SEEN_KEY, '1');
      store.set(PROGRESS_KEY, '0');
      onExit();
      return;
    }
    setI(Math.max(0, n));
  };

  const dais = state.pieces.filter((p) => p.zone === 'dais');
  const spotlight = lesson.spotlight?.map(parseTile);

  return (
    <div className="game tutorial">
      <header className="game-head">
        <button
          className="ghost"
          onClick={() => {
            store.set(SEEN_KEY, '1');
            onExit();
          }}
        >
          ✕ {t.skip}
        </button>
        <div className="status">{t.step(i + 1, LESSONS.length)}</div>
        <span />
      </header>
      <div className="tutorial-body">
        <main className="board-wrap">
          <Board
            state={state}
            analysis={analysis}
            sets={iconSets}
            flipped={false}
            selectedTile={selected !== null ? state.pieces[selected].pos : null}
            targets={targets}
            lastMove={last && last.kind !== 'skip' ? { from: last.from, to: last.to, extra: last.express?.to } : null}
            secretSide={null}
            spotlight={spotlight}
            onTileClick={onTile}
          />
          <BoardZoom lang={lang} />
        </main>
        <aside className="lesson">
          <div className="progress">
            {LESSONS.map((l, k) => (
              <button key={l.id} className={k === i ? 'on' : k < i ? 'done' : ''} onClick={() => setI(k)} aria-label={l.title[lang]} />
            ))}
          </div>
          <h2>{lesson.title[lang]}</h2>
          <p className="narration">{lesson.text[lang]}</p>
          {dais.length > 0 && (
            <div className="lesson-dais">
              {dais.map((p) => (
                <svg key={p.id} viewBox="-0.5 -0.5 1 1" width={48} height={48}>
                  <IconDefs set={iconSets[p.side]} />
                  <PieceSvg look={{ type: p.type, side: p.side }} set={iconSets[p.side]} />
                </svg>
              ))}
            </div>
          )}
          {lesson.task && (
            <p className={`task ${feedback ?? ''}`}>
              {feedback === 'ok' ? t.wellDone : feedback === 'no' ? `${t.tryAgain} ${lesson.task.hint[lang]}` : lesson.task.hint[lang]}
            </p>
          )}
          <div className="lesson-actions">
            {'speechSynthesis' in window && <button onClick={() => setSpeak((x) => !x)}>{speak ? t.mute : t.speak}</button>}
            {lesson.demo && <button onClick={() => setRun((x) => x + 1)}>{t.replay}</button>}
          </div>
          <div className="lesson-nav">
            <button onClick={() => go(i - 1)} disabled={i === 0}>
              {t.prev}
            </button>
            <button className="primary" onClick={() => go(i + 1)} disabled={!!lesson.task && feedback !== 'ok'}>
              {i === LESSONS.length - 1 ? t.finish : t.next}
            </button>
          </div>
        </aside>
      </div>
    </div>
  );
}
