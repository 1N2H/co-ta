import { useEffect, useState } from 'react';
import type { Lang } from './i18n';

const LABELS = {
  vi: { out: 'Thu nhỏ bàn cờ', in: 'Phóng to bàn cờ', fit: 'Vừa màn hình' },
  en: { out: 'Zoom out', in: 'Zoom in', fit: 'Fit to screen' },
};

/**
 * Zoom for the board. 100% = the largest size that fits the screen height
 * (so the whole board is visible on a landscape screen); the player can shrink
 * it or enlarge it (the board area then scrolls). Kept per device.
 */
const KEY = 'cota.boardZoom';
const STEPS = [0.5, 0.6, 0.7, 0.8, 0.9, 1, 1.15, 1.3, 1.5, 1.75, 2];

function load(): number {
  const v = Number(localStorage.getItem(KEY));
  return STEPS.includes(v) ? v : 1;
}

function apply(z: number) {
  document.documentElement.style.setProperty('--board-zoom', String(z));
}

if (typeof document !== 'undefined') apply(load());

export function BoardZoom({ lang }: { lang: Lang }) {
  const label = LABELS[lang];
  const [z, setZ] = useState(load);
  useEffect(() => {
    apply(z);
    localStorage.setItem(KEY, String(z));
  }, [z]);
  const i = STEPS.indexOf(z);
  return (
    <div className="board-zoom" role="group">
      <button className="ghost" aria-label={label.out} title={label.out} disabled={i <= 0} onClick={() => setZ(STEPS[i - 1])}>
        −
      </button>
      <button className="ghost" aria-label={label.fit} title={label.fit} onClick={() => setZ(1)}>
        {Math.round(z * 100)}%
      </button>
      <button className="ghost" aria-label={label.in} title={label.in} disabled={i >= STEPS.length - 1} onClick={() => setZ(STEPS[i + 1])}>
        +
      </button>
    </div>
  );
}
