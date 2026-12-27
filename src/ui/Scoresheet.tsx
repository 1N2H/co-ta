import { useEffect, useState } from 'react';
import { createPortal, flushSync } from 'react-dom';
import type { GameResult, HistoryEntry } from '../engine';
import { strings, type Lang } from './i18n';
import { resultText, sheetFileName, sheetRows, sheetText, type SheetMeta } from './scoresheet';

const S = {
  vi: { copy: '📋 Sao chép', copied: '✓ Đã chép', download: '⬇ Tải về', print: '🖨 In biên bản', sign: 'Chữ ký', date: 'Ngày', event: 'Hình thức', result: 'Kết quả', note: 'Ký hiệu theo sách luật Cờ Ta. Ví dụ: T—b5 (xung phong), ×(ăn), [ô] bắt sống, {ô} hạ bằng vây, ⇋ chuyển quân, W hạ Chúa. Thả quân từ hậu cứ ghi như nước thường (Sd8); khi hai quân cùng loại cùng tới được một ô thì ghi thêm hàng/cột của quân trên bàn (P8d5), hoặc @ cho quân thả từ hậu cứ (P@d5).' },
  en: { copy: '📋 Copy', copied: '✓ Copied', download: '⬇ Download', print: '🖨 Print sheet', sign: 'Signature', date: 'Date', event: 'Event', result: 'Result', note: 'Notation as in the Cờ Ta rule book, e.g. T—b5 (charge), × kill, [tile] capture, {tile} destroyed by surround, ⇋ express, W Lord killed. A drop from the dais is written like a move (Sd8); when two pieces of the same kind could reach the tile, add the file/rank of the one on the board (P8d5), or @ for the one from the dais (P@d5).' },
};

interface Props {
  meta: SheetMeta;
  history: HistoryEntry[];
  result: GameResult | null;
  lang: Lang;
}

/** Copy / download / print the score sheet of a game (like the paper sheet of chess). */
export function ScoresheetActions({ meta, history, result, lang }: Props) {
  const s = S[lang];
  const [copied, setCopied] = useState(false);
  // The printed page is made only when someone prints (this button or the browser's own menu):
  // keeping it up to date after every move was the slowest part of a move.
  const [printed, setPrinted] = useState(false);
  useEffect(() => {
    const make = () => flushSync(() => setPrinted(true));
    window.addEventListener('beforeprint', make);
    return () => window.removeEventListener('beforeprint', make);
  }, []);
  const text = () => sheetText(meta, history, result, lang);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text());
    } catch {
      // Older browsers: fall back to a temporary text area.
      const ta = document.createElement('textarea');
      ta.value = text();
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      ta.remove();
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  const download = () => {
    const url = URL.createObjectURL(new Blob([text()], { type: 'text/plain;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = sheetFileName(meta);
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  return (
    <div className="sheet-actions">
      <button onClick={() => void copy()} disabled={history.length === 0}>
        {copied ? s.copied : s.copy}
      </button>
      <button onClick={download} disabled={history.length === 0}>
        {s.download}
      </button>
      <button onClick={() => {
          flushSync(() => setPrinted(true));
          window.print();
        }} disabled={history.length === 0}>
        {s.print}
      </button>
      {printed && createPortal(<PrintSheet meta={meta} history={history} result={result} lang={lang} />, document.body)}
    </div>
  );
}

/** Only visible when printing (see @media print in index.css). */
function PrintSheet({ meta, history, result, lang }: Props) {
  const s = S[lang];
  const t = strings(lang);
  const rows = sheetRows(history);
  return (
    <section className="print-sheet" aria-hidden="true">
      <h1>{lang === 'vi' ? 'Cờ Ta — Biên bản ván đấu' : 'Cờ Ta — Game score sheet'}</h1>
      <table className="print-meta">
        <tbody>
          <tr>
            <th>{t.red}</th>
            <td>{meta.red}</td>
            <th>{s.date}</th>
            <td>{new Date(meta.date).toLocaleString(lang === 'vi' ? 'vi-VN' : 'en-GB', { dateStyle: 'short', timeStyle: 'short' })}</td>
          </tr>
          <tr>
            <th>{t.green}</th>
            <td>{meta.green}</td>
            <th>{s.event}</th>
            <td>{meta.event}</td>
          </tr>
          <tr>
            <th>{s.result}</th>
            <td colSpan={3}>{resultText(result, lang)}</td>
          </tr>
        </tbody>
      </table>
      <table className="print-moves">
        <thead>
          <tr>
            <th>#</th>
            <th>{t.red}</th>
            <th>{t.green}</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.n}>
              <td>{r.n}</td>
              <td>{r.red ?? '…'}</td>
              <td>{r.green ?? ''}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="print-note">{s.note}</p>
      <div className="print-sign">
        <div>
          {s.sign} {t.red}: ______________________
        </div>
        <div>
          {s.sign} {t.green}: ______________________
        </div>
      </div>
    </section>
  );
}
