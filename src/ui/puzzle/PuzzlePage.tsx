import { useEffect, useMemo, useState } from 'react';
import { analyze, applyMove, movesForPiece, parseTile, type GameState, type Move } from '../../engine';
import { Board, type TargetKind } from '../Board';
import type { Lang } from '../i18n';
import type { IconSets } from '../PieceSvg';
import { PUZZLES, currentStreak, dayNumber, loadStats, puzzleOfDay, puzzleState, recordSolve, saveStats, shareText, type Puzzle } from './daily';
import { BoardZoom } from '../BoardZoom';

const T = {
  vi: {
    daily: (n: number) => `Đố hôm nay #${n}`,
    practice: 'Luyện tập',
    mate: (side: string) => `${side} đi. Hạ Chúa đối phương chỉ trong 1 nước!`,
    win: (side: string) => `${side} đi. Tìm nước ăn quân lời nhất!`,
    red: 'Đỏ',
    green: 'Xanh',
    wrong: 'Chưa đúng, thử lại nhé.',
    solved: 'Chính xác! 🎉',
    attempts: (n: number) => `Lần thử: ${n}`,
    hint: 'Gợi ý',
    hintText: 'Quân cần đi đang được tô sáng.',
    reveal: 'Xem lời giải',
    share: 'Chia sẻ kết quả',
    copied: 'Đã chép, dán vào Zalo hoặc Facebook nhé!',
    next: 'Bài luyện tập khác',
    streak: (n: number, b: number) => `🔥 Chuỗi ${n} ngày · Kỷ lục ${b}`,
    tomorrow: 'Bài mới lúc 0 giờ mỗi ngày.',
    back: '← Menu',
    doneToday: 'Bạn đã giải bài hôm nay.',
  },
  en: {
    daily: (n: number) => `Daily puzzle #${n}`,
    practice: 'Practice',
    mate: (side: string) => `${side} to move. Kill the enemy Lord in one move!`,
    win: (side: string) => `${side} to move. Find the best capture!`,
    red: 'Red',
    green: 'Green',
    wrong: 'Not quite, try again.',
    solved: 'Correct! 🎉',
    attempts: (n: number) => `Attempts: ${n}`,
    hint: 'Hint',
    hintText: 'The piece to move is highlighted.',
    reveal: 'Show solution',
    share: 'Share result',
    copied: 'Copied — paste it anywhere!',
    next: 'Another practice puzzle',
    streak: (n: number, b: number) => `🔥 ${n}-day streak · Best ${b}`,
    tomorrow: 'A new puzzle every day at midnight (Vietnam time).',
    back: '← Menu',
    doneToday: 'You solved today’s puzzle.',
  },
};

const matches = (m: Move, p: Puzzle) =>
  m.from === parseTile(p.solution.from) &&
  m.to === parseTile(p.solution.to) &&
  (p.solution.express ? m.express?.to === parseTile(p.solution.express) : !m.express);

export function PuzzlePage({ lang, iconSets, onExit }: { lang: Lang; iconSets: IconSets; onExit: () => void }) {
  const t = T[lang];
  const today = dayNumber();
  const [mode, setMode] = useState<'daily' | number>('daily');
  const puzzle = mode === 'daily' ? puzzleOfDay(today) : PUZZLES[mode];
  const [state, setState] = useState<GameState>(() => puzzleState(puzzle));
  const [selected, setSelected] = useState<number | null>(null);
  const [attempts, setAttempts] = useState(0);
  const [hint, setHint] = useState(false);
  const [status, setStatus] = useState<'play' | 'wrong' | 'solved' | 'revealed'>('play');
  const [last, setLast] = useState<Move | null>(null);
  const [stats, setStats] = useState(loadStats);
  const [copied, setCopied] = useState(false);
  const doneToday = mode === 'daily' && !!stats.days[today]?.solved;

  useEffect(() => {
    setState(puzzleState(puzzle));
    setSelected(null);
    setAttempts(0);
    setHint(false);
    setLast(null);
    setCopied(false);
    setStatus(mode === 'daily' && loadStats().days[today]?.solved ? 'solved' : 'play');
  }, [puzzle, mode, today]);

  const analysis = useMemo(() => analyze(state), [state]);
  const moves = useMemo(() => (selected === null ? [] : movesForPiece(state, selected, analysis).filter((m) => !m.charge)), [selected, state, analysis]);
  const targets = useMemo(() => {
    const m = new Map<number, TargetKind>();
    // All reachable tiles look the same here: red capture rings would give the answer away.
    for (const mv of moves) m.set(mv.to, 'move');
    return m;
  }, [moves]);

  const solveWith = (m: Move) => {
    setState(applyMove(state, m).state);
    setLast(m);
    setSelected(null);
  };

  const onTile = (tile: number) => {
    if (status === 'solved' || status === 'revealed') return;
    if (selected !== null && targets.has(tile)) {
      const options = moves.filter((m) => m.to === tile);
      const right = options.find((m) => matches(m, puzzle));
      const n = attempts + 1;
      setAttempts(n);
      if (right) {
        solveWith(right);
        setStatus('solved');
        if (mode === 'daily') {
          const s = recordSolve(stats, today, n, hint);
          setStats(s);
          saveStats(s);
        }
      } else {
        setStatus('wrong');
        setSelected(null);
      }
      return;
    }
    const id = state.board[tile];
    if (id !== null && state.pieces[id].side === state.turn) {
      setSelected(id);
      if (status === 'wrong') setStatus('play');
    } else setSelected(null);
  };

  const reveal = () => {
    const from = state.board[parseTile(puzzle.solution.from)];
    if (from === null) return;
    const m = movesForPiece(state, from).find((x) => matches(x, puzzle));
    if (m) solveWith(m);
    setStatus('revealed');
  };

  const share = async () => {
    const day = stats.days[today];
    const text = shareText(lang, today, day?.attempts ?? attempts, day?.hint ?? hint, currentStreak(stats, today), `${location.origin}${location.pathname}?puzzle`);
    try {
      if (navigator.share) await navigator.share({ text });
      else {
        await navigator.clipboard.writeText(text);
        setCopied(true);
      }
    } catch {
      try {
        await navigator.clipboard.writeText(text);
        setCopied(true);
      } catch {
        /* sharing unavailable */
      }
    }
  };

  const side = puzzle.turn === 'red' ? t.red : t.green;
  const hintTile = hint ? parseTile(puzzle.solution.from) : null;

  return (
    <div className="game puzzle">
      <header className="game-head">
        <button className="ghost" onClick={onExit}>
          {t.back}
        </button>
        <div className="status">{mode === 'daily' ? t.daily(today) : `${t.practice} · #${puzzle.id}`}</div>
        <span />
      </header>
      <div className="tutorial-body">
        <main className="board-wrap">
          <Board
            state={state}
            analysis={analysis}
            sets={iconSets}
            flipped={puzzle.turn === 'green'}
            selectedTile={selected !== null ? state.pieces[selected].pos : hintTile}
            targets={targets}
            lastMove={last ? { from: last.from, to: last.to, extra: last.express?.to } : null}
            secretSide={null}
            spotlight={hint && status !== 'solved' ? [hintTile!] : undefined}
            onTileClick={onTile}
          />
          <BoardZoom lang={lang} />
        </main>
        <aside className="lesson">
          <h2>{puzzle.kind === 'mate' ? t.mate(side) : t.win(side)}</h2>
          {mode === 'daily' && <p className="muted">{t.streak(currentStreak(stats, today), stats.best)}</p>}
          {status === 'wrong' && <p className="task no">{t.wrong}</p>}
          {(status === 'solved' || status === 'revealed') && <p className="task ok">{status === 'solved' ? (doneToday && attempts === 0 ? t.doneToday : t.solved) : t.reveal}</p>}
          {status !== 'solved' && status !== 'revealed' && (
            <>
              <p className="muted small">{t.attempts(attempts)}</p>
              <div className="lesson-actions">
                <button onClick={() => setHint(true)} disabled={hint}>
                  💡 {t.hint}
                </button>
                {attempts >= 3 && <button onClick={reveal}>{t.reveal}</button>}
              </div>
              {hint && <p className="muted small">{t.hintText}</p>}
            </>
          )}
          {mode === 'daily' && stats.days[today]?.solved && (
            <>
              <button className="primary big" onClick={share}>
                📤 {t.share}
              </button>
              {copied && <p className="ok">{t.copied}</p>}
              <p className="muted small">{t.tomorrow}</p>
            </>
          )}
          <div className="lesson-nav">
            {mode !== 'daily' && <button onClick={() => setMode('daily')}>{t.daily(today)}</button>}
            <button onClick={() => setMode(Math.floor(Math.random() * PUZZLES.length))}>🧩 {t.next}</button>
          </div>
        </aside>
      </div>
    </div>
  );
}
