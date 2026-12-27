import { useLayoutEffect, useRef } from 'react';
import boatGreen from '../art/boat-green.svg';
import boatRed from '../art/boat-red.svg';
import landGreen from '../art/land-green.svg';
import landRed from '../art/land-red.svg';
import type { Side } from '../engine';

/**
 * The country behind the board: the river of the board runs on to both edges of the screen, with
 * the land of each side above and below it. Rendered next to the board, but placed in the whole
 * `.game` screen; it follows the board wherever the layout puts it.
 */
export function Land({ top, at, depth }: { top: Side; /** The river's upper bank and its width, as shares of the board's height. */ at: number; depth: number }) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const land = ref.current;
    const game = land?.closest<HTMLElement>('.game');
    const board = land?.parentElement?.querySelector('.board');
    if (!land || !game || !board) return;
    const place = () => {
      const b = board.getBoundingClientRect();
      const g = game.getBoundingClientRect();
      game.style.setProperty('--river', `${b.top - g.top + b.height * at}px`);
      game.style.setProperty('--river-w', `${b.height * depth}px`);
      // Scenery only where the land is empty: a dais with names, clocks or a full graveyard needs the room.
      const daises = [...game.querySelectorAll('.dais')].map((d) => d.getBoundingClientRect());
      for (const img of land.querySelectorAll<HTMLElement>('.scenery')) {
        const s = img.getBoundingClientRect();
        img.style.visibility = daises.some((d) => d.top < s.bottom && s.top < d.bottom && d.left < s.right && s.left < d.right) ? 'hidden' : '';
      }
    };
    place();
    // The board moves when it, or anything that can stand above it, changes size.
    const watch = new ResizeObserver(place);
    for (const el of [board, game, ...game.querySelectorAll('.game-head, .board-wrap, .side-col, .dais, .online-top')]) watch.observe(el);
    return () => watch.disconnect();
  }, [at, depth]);

  const bottom = top === 'red' ? 'green' : 'red';
  const scenery = (side: Side) => <img src={side === 'red' ? landRed : landGreen} alt="" className="scenery" />;
  return (
    <div className="land" ref={ref} aria-hidden="true">
      <div className={`country top ${top}`}>{scenery(top)}</div>
      <div className={`country bottom ${bottom}`}>{scenery(bottom)}</div>
      <div className="river">
        <img src={boatGreen} alt="" />
        <img src={boatRed} alt="" />
      </div>
    </div>
  );
}
