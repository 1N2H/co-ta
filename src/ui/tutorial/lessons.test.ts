import { describe, expect, it } from 'vitest';
import { parseTile } from '../../engine';
import { LESSONS } from './lessons';
import { demoMove, lessonState } from './play';

describe('tutorial lessons', () => {
  it.each(LESSONS.map((l) => [l.id, l] as const))('%s: every demo move is legal and the task is possible', (_, l) => {
    let s = lessonState(l);
    for (const d of l.demo ?? []) {
      const r = demoMove(s, d);
      expect(r, `${l.id}: ${d.from}->${d.to}`).not.toBeNull();
      s = r!.state;
    }
    if (l.task) expect(demoMove(lessonState(l), { from: l.task.from, to: l.task.to })).not.toBeNull();
    for (const t of l.spotlight ?? []) expect(() => parseTile(t)).not.toThrow();
  });

  it('shows the expected outcomes', () => {
    const byId = Object.fromEntries(LESSONS.map((l) => [l.id, l]));
    // Surround: the green Horse is captured and turns red.
    const sur = demoMove(lessonState(byId.surround), byId.surround.demo![0])!;
    expect(sur.state.pieces.find((p) => p.type === 'H')!.side).toBe('red');
    // Gun: the Horse dies, the Chariot on a9 is stunned.
    const gun = demoMove(lessonState(byId.stun), byId.stun.demo![0])!;
    expect(gun.state.pieces.find((p) => p.type === 'H')!.zone).toBe('dead');
    // Win: killing the Lord ends the game.
    expect(demoMove(lessonState(byId.win), byId.win.demo![0])!.state.result?.winner).toBe('red');
    // Pigeon: the Chariot expresses to b4.
    const pg = demoMove(lessonState(byId.pigeon), byId.pigeon.demo![0])!;
    expect(pg.state.pieces.find((p) => p.type === 'C')!.pos).toBe(parseTile('b4'));
  });
});
