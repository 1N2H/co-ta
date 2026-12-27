import { memo, useLayoutEffect, useRef } from 'react';
import type { HistoryEntry } from '../engine';

/** The moves so far, one turn per line. The newest one is always in sight. */
export const MoveList = memo(function MoveList({ history }: { history: HistoryEntry[] }) {
  const list = useRef<HTMLOListElement>(null);
  useLayoutEffect(() => {
    if (list.current) list.current.scrollTop = list.current.scrollHeight;
  }, [history]);
  const turns: { n: number; red?: string; green?: string }[] = [];
  for (const h of history) {
    const n = Math.floor(h.ply / 2) + 1;
    if (!turns[n - 1]) turns[n - 1] = { n };
    turns[n - 1][h.side] = h.san;
  }
  return (
    <ol className="movelist" ref={list}>
      {turns.map((r) => (
        <li key={r.n}>
          <span className="n">{r.n}.</span>
          <span className="red">{r.red ?? ''}</span>
          <span className="green">{r.green ?? ''}</span>
        </li>
      ))}
    </ol>
  );
});
