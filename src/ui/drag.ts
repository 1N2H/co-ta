import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { TILE, tileAt } from './Board';

/** What the game screen tells the drag: asked at the moment it matters, so always up to date. */
export interface DragApi {
  flipped: boolean;
  pieceAt(tile: number): number | null;
  canDrag(piece: number): boolean;
  isTarget(tile: number): boolean;
  /** The piece has really left its place (not just a tap). */
  start(piece: number): void;
  /** Let go over a tile, or over a dais box (`onDais`), or anywhere else (both empty). */
  drop(piece: number, tile: number | null, onDais: boolean): void;
}

interface Grab {
  piece: number;
  pointer: number;
  x0: number;
  y0: number;
  x: number;
  y: number;
  moving: boolean;
}

/**
 * Moving pieces by dragging, next to clicking (requirement doc, "Moving pieces: both").
 * The piece under the finger is moved directly on the page: React draws only when a drag
 * starts and ends, so it keeps up with the finger on slow phones too.
 */
export function useDrag(api: DragApi) {
  const now = useRef(api);
  useLayoutEffect(() => {
    now.current = api;
  });
  const root = useRef<HTMLDivElement>(null);
  const ghost = useRef<SVGSVGElement>(null);
  const over = useRef<HTMLDivElement>(null);
  const grab = useRef<Grab | null>(null);
  const [piece, setPiece] = useState<number | null>(null);

  const place = useCallback(() => {
    const g = grab.current;
    const board = root.current?.querySelector('.board');
    if (!g || !board || !ghost.current || !over.current) return;
    const box = board.getBoundingClientRect();
    const size = box.width * TILE;
    ghost.current.style.width = ghost.current.style.height = `${size}px`;
    ghost.current.style.transform = `translate(${g.x - size / 2}px, ${g.y - size / 2}px) scale(1.25)`;
    const tile = tileAt(board, g.x, g.y, now.current.flipped);
    const lit = tile !== null && now.current.isTarget(tile);
    over.current.style.opacity = lit ? '1' : '0';
    if (lit) {
      // The tile under the finger, found again from the point itself: no need to know the board's margins here.
      const col = Math.round((g.x - box.left) / size - box.width / size / 2);
      const row = Math.round((g.y - box.top) / size - box.height / size / 2 - 0.5);
      over.current.style.width = over.current.style.height = `${size}px`;
      over.current.style.transform = `translate(${box.left + box.width / 2 + (col - 0.5) * size}px, ${box.top + box.height / 2 + row * size}px)`;
    }
  }, []);

  // The floating piece appears under the finger already in its first frame.
  useLayoutEffect(place, [piece, place]);

  const cancel = useCallback(() => {
    grab.current = null;
    setPiece(null);
  }, []);

  useEffect(() => {
    const el = root.current;
    if (!el) return;
    let justDropped = false;

    const down = (e: PointerEvent) => {
      justDropped = false;
      if (e.button !== 0 || !e.isPrimary || !(e.target instanceof Element)) return;
      const onBoard = e.target.closest('.clicks');
      const slot = e.target.closest<HTMLElement>('[data-piece]');
      const tile = onBoard ? tileAt(onBoard.closest('svg')!, e.clientX, e.clientY, now.current.flipped) : null;
      const id = slot ? Number(slot.dataset.piece) : tile !== null ? now.current.pieceAt(tile) : null;
      if (id === null || !now.current.canDrag(id)) return;
      grab.current = { piece: id, pointer: e.pointerId, x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY, moving: false };
    };
    const move = (e: PointerEvent) => {
      const g = grab.current;
      if (!g || e.pointerId !== g.pointer) return;
      g.x = e.clientX;
      g.y = e.clientY;
      if (!g.moving) {
        if (Math.hypot(g.x - g.x0, g.y - g.y0) < (e.pointerType === 'mouse' ? 5 : 10)) return;
        g.moving = true;
        now.current.start(g.piece);
        setPiece(g.piece);
      }
      place();
    };
    const up = (e: PointerEvent) => {
      const g = grab.current;
      if (!g || e.pointerId !== g.pointer) return;
      cancel();
      if (!g.moving) return; // a tap: the click does the work
      justDropped = true;
      const board = el.querySelector('.board');
      const under = document.elementFromPoint(e.clientX, e.clientY);
      const onDais = !!under?.closest('.dais');
      now.current.drop(g.piece, board && !onDais ? tileAt(board, e.clientX, e.clientY, now.current.flipped) : null, onDais);
    };
    // Letting go also makes a click on whatever is there; it is not one.
    const click = (e: MouseEvent) => {
      if (!justDropped) return;
      justDropped = false;
      e.stopPropagation();
      e.preventDefault();
    };
    const key = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || !grab.current?.moving) return;
      justDropped = true;
      cancel();
    };
    // A finger on a piece that can move drags it instead of scrolling the page.
    const still = (e: TouchEvent) => {
      if (grab.current && e.cancelable) e.preventDefault();
    };
    const touched = [...el.querySelectorAll<HTMLElement | SVGElement>('.board, .dais-slots')];
    touched.forEach((x) => x.addEventListener('touchmove', still as EventListener, { passive: false }));
    el.addEventListener('pointerdown', down);
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', cancel);
    window.addEventListener('blur', cancel);
    window.addEventListener('keydown', key);
    window.addEventListener('click', click, true);
    return () => {
      touched.forEach((x) => x.removeEventListener('touchmove', still as EventListener));
      el.removeEventListener('pointerdown', down);
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', cancel);
      window.removeEventListener('blur', cancel);
      window.removeEventListener('keydown', key);
      window.removeEventListener('click', click, true);
    };
  }, [cancel, place]);

  return { root, ghost, over, piece, cancel };
}
