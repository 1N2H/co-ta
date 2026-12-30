import { describe, expect, it } from 'vitest';
import { TILE, tileAt, tileXY } from './Board';

describe('from the screen to the board', () => {
  // A board 1000 px wide somewhere on the page (its drawing is 10 by 10.92 units).
  const svg = { getBoundingClientRect: () => ({ left: 30, top: -200, width: 1000, height: 1092 }) } as unknown as Element;

  it('finds the tile under a point, whichever way the board is turned', () => {
    for (const flipped of [false, true])
      for (let t = 0; t < 90; t++) {
        const [x, y] = tileXY(t, flipped);
        for (const [dx, dy] of [[0, 0], [-0.49, -0.49], [0.49, 0.49]]) expect(tileAt(svg, 30 + (x + dx) * 100, -200 + (y + dy) * 100, flipped)).toBe(t);
      }
  });

  it('finds nothing on the frame or outside', () => {
    for (const [x, y] of [[31, 0], [30 + 999, 0], [500, -199], [500, 891], [-50, 300]]) expect(tileAt(svg, x, y, false)).toBeNull();
    expect(1000 * TILE).toBeCloseTo(100);
  });
});
