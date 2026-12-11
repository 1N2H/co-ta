// Daily puzzle: the same puzzle for everybody on a given day (Vietnam time),
// plus the player's streak, kept in this browser.

import { parseTile, initialState, type GameState, type PieceType, type Side } from '../../engine';
import pool from './puzzles.json';

export interface Puzzle {
  id: number;
  kind: 'mate' | 'win';
  turn: Side;
  pieces: string[];
  solution: { from: string; to: string; express?: string };
}

export const PUZZLES = pool as Puzzle[];

const EPOCH = Date.UTC(2026, 11, 1); // puzzle #1 = 1 December 2026

/** Day number in Vietnam time (UTC+7), starting at 1. */
export function dayNumber(now = Date.now()): number {
  return Math.floor((now + 7 * 3600_000 - EPOCH) / 86_400_000) + 1;
}

export const puzzleOfDay = (day: number): Puzzle => PUZZLES[(((day - 1) % PUZZLES.length) + PUZZLES.length) % PUZZLES.length];

export function puzzleState(p: Puzzle): GameState {
  const s = initialState();
  s.board.fill(null);
  s.pieces = [];
  for (const spec of p.pieces) {
    const [code, where] = spec.split(' ');
    const side: Side = code[0] === 'r' ? 'red' : 'green';
    const ranger = code.endsWith('!');
    const pos = parseTile(where);
    const id = s.pieces.length;
    s.pieces.push({ id, type: code[1] as PieceType, side, zone: 'board', pos, ranger, revealed: ranger, veteran: false, stunUntil: 0 });
    s.board[pos] = id;
  }
  // Puzzles never need a charge or a dais piece.
  s.charges = { red: 0, green: 0 };
  s.turn = p.turn;
  s.ply = p.turn === 'red' ? 0 : 1;
  return s;
}

// ---------------------------------------------------------------------------
// Progress in this browser
// ---------------------------------------------------------------------------

export interface PuzzleStats {
  streak: number;
  best: number;
  lastSolved: number; // day number
  days: Record<number, { attempts: number; solved: boolean; hint: boolean }>;
}

const KEY = 'cota.puzzles';

export function loadStats(): PuzzleStats {
  try {
    const v = localStorage.getItem(KEY);
    if (v) return JSON.parse(v) as PuzzleStats;
  } catch {
    /* storage unavailable */
  }
  return { streak: 0, best: 0, lastSolved: 0, days: {} };
}

export function saveStats(s: PuzzleStats) {
  try {
    localStorage.setItem(KEY, JSON.stringify(s));
  } catch {
    /* storage unavailable */
  }
}

/** Record today's result; the streak continues only from yesterday. */
export function recordSolve(stats: PuzzleStats, day: number, attempts: number, hint: boolean): PuzzleStats {
  if (stats.days[day]?.solved) return stats;
  const streak = stats.lastSolved === day - 1 ? stats.streak + 1 : 1;
  return {
    streak,
    best: Math.max(stats.best, streak),
    lastSolved: day,
    days: { ...stats.days, [day]: { attempts, solved: true, hint } },
  };
}

/** Streak still alive today (solved today or yesterday). */
export const currentStreak = (s: PuzzleStats, today: number) => (s.lastSolved >= today - 1 ? s.streak : 0);

export function shareText(lang: 'vi' | 'en', day: number, attempts: number, hint: boolean, streak: number, url: string): string {
  const tries = '🟥'.repeat(Math.max(0, attempts - 1)) + '🟩';
  if (lang === 'vi')
    return `Cờ Ta · Đố hôm nay #${day}\n${tries} ${attempts === 1 ? 'giải ngay lần đầu!' : `${attempts} lần thử`}${hint ? ' (có gợi ý)' : ''}\n🔥 Chuỗi ${streak} ngày\n${url}`;
  return `Cota · Daily puzzle #${day}\n${tries} ${attempts === 1 ? 'first try!' : `${attempts} tries`}${hint ? ' (with hint)' : ''}\n🔥 ${streak}-day streak\n${url}`;
}
