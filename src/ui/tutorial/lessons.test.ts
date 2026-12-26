import { describe, expect, it } from 'vitest';
import { analyze, parseTile } from '../../engine';
import book from '../../../docs/rule-book.txt?raw';
import { CHAPTERS, LESSONS, type Lesson } from './lessons';
import { lessonFrames, lessonMoves, lessonState, pieceAt } from './play';

const byId = Object.fromEntries(LESSONS.map((l) => [l.id, l]));
const last = (id: string) => lessonFrames(byId[id]).at(-1)!;
/** The piece of this type and side in a lesson's last picture. */
const end = (id: string, type: string, side: string) => last(id).state.pieces.find((p) => p.type === type && p.side === side);
const start = (l: Lesson) => lessonState(l.pieces);
const reach = (id: string) => lessonMoves(start(byId[id]), pieceAt(start(byId[id]), byId[id].showMoves!)!).filter((m) => !m.charge).map((m) => m.to);

describe('tutorial lessons', () => {
  it.each(LESSONS.map((l) => [l.id, l] as const))('%s: everything it shows is legal', (_, l) => {
    expect(lessonFrames(l)).toHaveLength(1 + (l.demo?.length ?? 0) + (l.then ? 1 : 0));
    if (l.showMoves) expect(lessonMoves(start(l), pieceAt(start(l), l.showMoves)!).length).toBeGreaterThan(0);
    for (const t of [...(l.spotlight ?? []), ...(l.labels ?? []).map((x) => x.split(':')[0])]) expect(() => parseTile(t)).not.toThrow();
  });

  it('is the rule book, word for word and in its order', () => {
    // A bold sentence that is spread over two pages has two pairs of stars instead of one.
    const words = (s: string) => s.replaceAll('**', '').split(/\s+/).filter(Boolean);
    const pages = LESSONS.filter((l) => l.id !== 'done').map((l) => l.text.en);
    expect(words(pages.join(' '))).toEqual(words(book));
    expect(LESSONS.at(-1)!.id).toBe('done');
    expect(CHAPTERS.map((c) => c.icon).filter((x) => x.length === 1).join('')).toBe('LAMBSECHKGPTR');
  });

  it('has the same key words, ranges and examples in both languages', () => {
    expect(new Set(LESSONS.map((l) => l.id)).size).toBe(LESSONS.length);
    for (const { id, text } of LESSONS) {
      const count = (s: string, what: RegExp) => s.match(what)?.length ?? 0;
      for (const what of [/\n/g, /(?<!\*)\*(?!\*)/g, /\*\*/g]) expect(count(text.vi, what), `${id} ${what}`).toBe(count(text.en, what));
      expect(text.vi.match(/\{\d.?\d?\}/g), id).toEqual(text.en.match(/\{\d.?\d?\}/g));
      const example = (s: string) => s.split(/Example: |examples: |Ví dụ: |ví dụ: /)[1]?.replace(/, (or|hoặc) /g, ' ');
      if (id.startsWith('notation')) expect(example(text.vi), id).toBe(example(text.en));
    }
  });

  it('numbers the steps up to where the piece ends', () => {
    for (const l of LESSONS.filter((x) => x.labels)) expect([l.demo![0].to, undefined], l.id).toContain(l.id === 'spy' ? undefined : l.labels!.at(-1)!.split(':')[0]);
  });

  it('shows what the text says', () => {
    for (const id of ['goal', 'notation-win', 'points-kill', 'points-capture']) expect(last(id).state.result?.winner, id).toBe('red');
    const now = (id: string) => analyze(start(byId[id]));
    const stunned = (id: string, type: string, side = 'green') => analyze(last(id).state).stunned[end(id, type, side)!.id];
    // Effects that are simply there.
    expect(now('stunned').stunned[3]).toBe(true);
    expect(now('tied').tied[3]).toBe(true);
    expect(now('band').tied[2]).toBe(true);
    expect([now('sabotage').tied[3], now('sabotage').stunned[4]]).toEqual([true, true]);
    expect(now('surround').stunned[2]).toBe(true);
    expect([now('morale').fx[3].boost, now('morale').fx[4].discourage]).toEqual([1, 1]);
    for (const i of [3, 4, 5]) expect([now('morale-not').fx[i].boost, now('morale-not').fx[i].discourage]).toEqual([0, 0]);
    expect(reach('morale-tied')).not.toContain(parseTile('d4'));
    expect([now('bands').fx[4].boost, now('bands').fx[5].discourage]).toEqual([0, 0]);
    const bands = analyze(last('bands-stunned').state);
    expect([stunned('bands-stunned', 'B'), bands.fx[end('bands-stunned', 'C', 'red')!.id].boost]).toEqual([true, 1]);
    expect(now('bands-many').fx[4].discourage).toBe(2);
    expect(lessonMoves(start(byId['bands-many']), 4)).toEqual([]);
    expect(now('spies').tied[4]).toBe(false);
    expect(now('spy-circle').fx[2].boost).toBe(1);
    expect(reach('spy-circle')).not.toContain(parseTile('c3'));
    // Tiles that cannot be reached.
    expect(reach('band')).not.toContain(parseTile('c6'));
    expect(reach('tied')).not.toContain(parseTile('f7'));
    expect(reach('invisible')).toContain(parseTile('c8'));
    expect(reach('invisible')).not.toContain(parseTile('c7'));
    expect(reach('horse-block')).not.toContain(parseTile('d5'));
    expect(reach('ranger-rules')).not.toContain(parseTile('b6'));
    for (const id of ['express-block', 'express-castle']) {
      const s = start(byId[id]);
      const { from, to } = byId[id].demo![0];
      expect(lessonMoves(s, pieceAt(s, from)!).filter((m) => m.to === parseTile(to) && m.express), id).toEqual([]);
    }
    // Collateral, and the wall that stops it.
    for (const id of ['collateral', 'collateral-ranks', 'shrapnel']) {
      expect(end(id, 'H', 'green')!.zone).toBe('dead');
      expect(end(id, 'T', 'green')!.zone).toBe('dead');
      expect(stunned(id, 'C')).toBe(true);
    }
    expect(end('wall', 'T', 'green')!.zone).toBe('dead');
    expect(stunned('wall', 'A')).toBe(false);
    expect(end('kite-kill', 'T', 'green')!.zone).toBe('dead');
    expect(stunned('kite-kill', 'H')).toBe(true);
    expect(last('notation').state.pieces.filter((p) => p.zone === 'dead')).toHaveLength(4);
    // Surrounds.
    expect(end('captured', 'H', 'red')!.zone).toBe('board');
    expect(end('destroyed', 'H', 'green')!.zone).toBe('dead');
    expect(end('notation-surround', 'H', 'red')!.zone).toBe('dead');
    expect(stunned('far', 'H')).toBe(true);
    expect(end('edge', 'H', 'green')).toBeUndefined();
    expect(last('edge').state.pieces.filter((p) => p.side === 'green').map((p) => p.type)).toEqual(['L']);
    expect(end('trap', 'M', 'green')!.zone).toBe('board');
    // The rest.
    expect(last('morph').state.pieces.some((p) => p.type === 'C' && p.pos === parseTile('f8'))).toBe(true);
    expect(last('pierce').state.pieces.filter((p) => p.zone === 'dead')).toHaveLength(2);
    expect(end('express', 'C', 'red')!.pos).toBe(parseTile('b4'));
    expect(end('express-gun', 'H', 'green')!.zone).toBe('dead');
    expect(end('veteran', 'T', 'red')!.veteran).toBe(true);
    expect(end('ranger-show', 'T', 'red')!.revealed).toBe(true);
    expect(last('hurrah3').state.charges.red).toBe(0);
  });
});
