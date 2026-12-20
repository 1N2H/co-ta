import type { GameResult, HistoryEntry, Side } from '../engine';
import type { ClockConfig } from '../online/protocol';
import { strings, type Lang } from './i18n';

/** Who played and what kind of game it was, for the score sheet. */
export interface SheetMeta {
  red: string;
  green: string;
  /** e.g. "Chơi với máy (Khó)" or "Online · 10 phút". */
  event: string;
  /** When the game was played (ms). */
  date: number;
}

export interface SheetRow {
  n: number;
  red?: string;
  green?: string;
}

/** One row per turn: Red's ply, then Green's (rule book: a turn is the two plies). */
export function sheetRows(history: HistoryEntry[]): SheetRow[] {
  const rows: SheetRow[] = [];
  for (const h of history) {
    const n = Math.floor(h.ply / 2) + 1;
    let row = rows.at(-1);
    if (!row || row.n !== n) rows.push((row = { n }));
    row[h.side] = h.san;
  }
  return rows;
}

const fmtDate = (ms: number, lang: Lang) =>
  new Date(ms).toLocaleString(lang === 'vi' ? 'vi-VN' : 'en-GB', { dateStyle: 'short', timeStyle: 'short' });

export function resultText(result: GameResult | null, lang: Lang): string {
  const t = strings(lang);
  if (!result) return lang === 'vi' ? 'Chưa kết thúc' : 'Unfinished';
  const side = (s: Side) => (s === 'red' ? t.red : t.green);
  return result.winner ? `${t.winner(side(result.winner))} — ${t.reasons[result.reason]}` : `${t.draw} — ${t.reasons[result.reason]}`;
}

/** Plain-text score sheet, ready to paste or save as .txt. */
export function sheetText(meta: SheetMeta, history: HistoryEntry[], result: GameResult | null, lang: Lang): string {
  const t = strings(lang);
  const L = lang === 'vi'
    ? { title: 'CỜ TA — BIÊN BẢN VÁN ĐẤU', date: 'Ngày', event: 'Hình thức', result: 'Kết quả', plies: 'Số nước' }
    : { title: 'CỜ TA — GAME SCORE SHEET', date: 'Date', event: 'Event', result: 'Result', plies: 'Plies' };
  const rows = sheetRows(history);
  const w = Math.max(10, ...rows.map((r) => (r.red ?? '').length + 2));
  const lines = [
    L.title,
    '',
    `${L.date}: ${fmtDate(meta.date, lang)}`,
    `${L.event}: ${meta.event}`,
    `${t.red}: ${meta.red}`,
    `${t.green}: ${meta.green}`,
    `${L.result}: ${resultText(result, lang)}`,
    `${L.plies}: ${history.length}`,
    '',
    ...rows.map((r) => `${String(r.n).padStart(3)}. ${(r.red ?? '…').padEnd(w)}${r.green ?? ''}`.trimEnd()),
    '',
  ];
  return lines.join('\n');
}

export function sheetFileName(meta: SheetMeta): string {
  const d = new Date(meta.date);
  const p = (x: number) => String(x).padStart(2, '0');
  return `co-ta-${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}.txt`;
}

/** "Online · 10 min" and the like, for the score sheet. */
export function clockLabel(c: ClockConfig, rated: boolean, lang: Lang): string {
  const vi = lang === 'vi';
  const time =
    c.kind === 'match' ? (vi ? `${c.minutes} phút` : `${c.minutes} min`) : c.kind === 'turn' ? (vi ? `${c.seconds} giây/nước` : `${c.seconds} s/move`) : vi ? `${c.days} ngày/nước` : `${c.days} days/move`;
  return `Online · ${time}${rated ? (vi ? ' · tính điểm' : ' · rated') : ''}`;
}
