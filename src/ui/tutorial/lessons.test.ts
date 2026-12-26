import { describe, expect, it } from 'vitest';
import { analyze, parseTile } from '../../engine';
import { CHAPTERS, LESSONS, MAX_TEXT, type Lesson } from './lessons';
import { demoMove, lessonFrames, lessonMoves, lessonState, pieceAt } from './play';

const byId = Object.fromEntries(LESSONS.map((l) => [l.id, l]));
const last = (id: string) => lessonFrames(byId[id]).at(-1)!;
/** The piece of this type and side in a lesson's last picture. */
const end = (id: string, type: string, side: string) => last(id).state.pieces.find((p) => p.type === type && p.side === side);
const start = (l: Lesson) => lessonState(l.pieces);

describe('tutorial lessons', () => {
  it.each(LESSONS.map((l) => [l.id, l] as const))('%s: everything it shows is legal', (_, l) => {
    expect(lessonFrames(l)).toHaveLength(1 + (l.demo?.length ?? 0) + (l.then ? 1 : 0));
    if (l.task) expect(demoMove(start(l), l.task)).not.toBeNull();
    if (l.showMoves) expect(lessonMoves(start(l), pieceAt(start(l), l.showMoves)!).length).toBeGreaterThan(0);
    for (const t of [...(l.spotlight ?? []), ...(l.labels ?? []).map((x) => x.split(':')[0])]) expect(() => parseTile(t)).not.toThrow();
  });

  it('is short, in both languages, with one name per lesson', () => {
    expect(new Set(LESSONS.map((l) => l.id)).size).toBe(LESSONS.length);
    for (const l of LESSONS)
      for (const lang of ['vi', 'en'] as const) {
        expect(l.title[lang].length, l.id).toBeGreaterThan(0);
        expect(l.title[lang].length, `${l.id} title ${lang}`).toBeLessThanOrEqual(36);
        expect(l.text[lang].length, l.id).toBeGreaterThan(0);
        if (l.id !== 'done') expect(l.text[lang].length, `${l.id} ${lang}`).toBeLessThanOrEqual(MAX_TEXT);
      }
  });

  it('presents the pieces in the order of the rule book, and ends with "You are ready!"', () => {
    expect(CHAPTERS.map((c) => c.icon).filter((x) => x.length === 1).join('')).toBe('LAMBSECHKGPTR');
    expect(LESSONS.at(-1)!.id).toBe('done');
  });

  it('numbers the steps up to where the piece ends', () => {
    for (const l of LESSONS.filter((x) => x.labels)) expect(l.labels!.at(-1)!.split(':')[0], l.id).toBe(l.demo![0].to);
  });

  it('shows what the text says', () => {
    expect(last('goal').state.result?.winner).toBe('red');
    const stunned = (id: string, type: string) => analyze(last(id).state).stunned[end(id, type, 'green')!.id];
    // Effects that are simply there.
    expect(analyze(start(byId.stunned)).stunned[3]).toBe(true);
    expect(analyze(start(byId.tied)).tied[3]).toBe(true);
    const sab = analyze(start(byId.sabotage));
    expect([sab.tied[3], sab.stunned[4]]).toEqual([true, true]);
    const morale = analyze(start(byId.morale)).fx;
    expect([morale[3].boost, morale[4].discourage]).toEqual([1, 1]);
    // The troop is safe from a tied Chariot, the invisible Spy from any Chariot.
    const reach = (l: Lesson) => lessonMoves(start(l), pieceAt(start(l), l.showMoves!)!).map((m) => m.to);
    expect(reach(byId.tied)).not.toContain(parseTile('f7'));
    expect(reach(byId.invisible)).toContain(parseTile('c8'));
    expect(reach(byId.invisible)).not.toContain(parseTile('c7'));
    expect(reach(byId['horse-block'])).not.toContain(parseTile('d5'));
    // Collateral, and the wall that stops it.
    for (const id of ['collateral', 'shrapnel']) {
      expect(end(id, 'H', 'green')!.zone).toBe('dead');
      expect(end(id, 'T', 'green')!.zone).toBe('dead');
      expect(stunned(id, 'C')).toBe(true);
    }
    expect(end('wall', 'T', 'green')!.zone).toBe('dead');
    expect(stunned('wall', 'A')).toBe(false);
    expect(end('kite-kill', 'T', 'green')!.zone).toBe('dead');
    expect(stunned('kite-kill', 'H')).toBe(true);
    // Surrounds.
    expect(end('captured', 'H', 'red')!.zone).toBe('board');
    expect(end('destroyed', 'H', 'green')!.zone).toBe('dead');
    expect(stunned('far', 'H')).toBe(true);
    expect(end('edge', 'H', 'green')).toBeUndefined();
    expect(last('edge').state.pieces.filter((p) => p.side === 'green').map((p) => p.type)).toEqual(['L']);
    expect(end('trap', 'M', 'green')!.zone).toBe('board');
    expect(demoMove(start(byId['try-surround']), byId['try-surround'].task!)!.state.pieces.find((p) => p.type === 'H')!.side).toBe('red');
    // The rest.
    expect(last('morph').state.pieces.some((p) => p.type === 'C' && p.pos === parseTile('f8'))).toBe(true);
    expect(last('pierce').state.pieces.filter((p) => p.zone === 'dead')).toHaveLength(2);
    expect(end('express', 'C', 'red')!.pos).toBe(parseTile('b4'));
    expect(end('veteran', 'T', 'red')!.veteran).toBe(true);
    expect(last('hurrah3').state.charges.red).toBe(0);
  });
});
