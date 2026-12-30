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
const shows = (l: Lesson) => [l.showMoves ?? []].flat();
const reach = (id: string, from = shows(byId[id])[0]) => lessonMoves(start(byId[id]), pieceAt(start(byId[id]), from)!).filter((m) => !m.charge).map((m) => m.to);

describe('tutorial lessons', () => {
  it.each(LESSONS.map((l) => [l.id, l] as const))('%s: everything it shows is legal', (_, l) => {
    expect(lessonFrames(l)).toHaveLength(Math.max(1, shows(l).length) + (l.demo?.length ?? 0) + (l.then ? 1 : 0) + (l.illegal ? 1 : 0));
    for (const from of shows(l)) expect(lessonMoves(start(l), pieceAt(start(l), from)!).length).toBeGreaterThan(0);
    if (l.exhibit) expect(l.pieces, 'a cleared board').toEqual([]);
    for (const t of [...(l.spotlight ?? []), ...(l.after ?? []), ...(l.illegal?.path ?? []), ...(l.labels ?? []).map((x) => x.split(':')[0])]) expect(() => parseTile(t)).not.toThrow();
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
    for (const l of LESSONS.filter((x) => x.labels && x.id !== 'spy' && x.id !== 'range')) expect(l.demo![0].to, l.id).toBe( l.labels!.at(-1)!.split(':')[0]);
    expect(byId.range.labels![5]).toBe(`${byId.range.demo![0].to}:6`);
  });

  it('shows what the text says', () => {
    for (const id of ['goal', 'notation-win', 'points-kill', 'points-capture']) expect(last(id).state.result?.winner, id).toBe('red');
    const now = (id: string) => analyze(start(byId[id]));
    const stunned = (id: string, type: string, side = 'green') => analyze(last(id).state).stunned[end(id, type, side)!.id];
    // Effects that are simply there.
    expect(now('stunned').stunned[3]).toBe(true);
    // The shot stuns the Band, and its Troop loses the boost.
    const shot = analyze(last('stunned').state);
    expect([now('stunned').fx[8].boost, shot.stunned[7], shot.fx[8].boost]).toEqual([1, true, 0]);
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
    // The same circle, shown as a move that is not allowed: four steps of a boosted Spy, back where it was.
    const { path } = byId.skip.illegal!;
    const spy = start(byId.skip);
    expect([path[0], path.length, analyze(spy).fx[0].boost]).toEqual([path.at(-1), 5, 1]);
    expect(lessonMoves(spy, pieceAt(spy, path[0])!).map((m) => m.to)).not.toContain(parseTile(path[0]));
    // Noncombatants: each enemy stands where one of them could go if the tile were empty.
    const field = start(byId.dais);
    for (const [from, enemies] of [['c4', ['c6', 'e5']], ['g3', ['g5', 'i3']], ['a2', ['a7']]] as const) {
      expect(reach('dais', from).length, from).toBeGreaterThan(0);
      for (const t of enemies) {
        const id = field.board[parseTile(t)]!;
        expect([field.pieces[id].side, reach('dais', from).includes(parseTile(t))], t).toEqual(['green', false]);
        const free = { ...field, board: field.board.map((x) => (x === id ? null : x)), pieces: field.pieces.map((p) => (p.id === id ? { ...p, zone: 'dead' as const, pos: null } : p)) };
        expect(lessonMoves(free, pieceAt(free, from)!).map((m) => m.to), `${from} to ${t}`).toContain(parseTile(t));
      }
    }
    // A surrounded Pigeon: Red has two, both still unique.
    expect(last('unique-more').state.pieces.filter((p) => p.type === 'P' && p.side === 'red' && p.zone === 'board')).toHaveLength(2);
    expect(last('common-one').state.pieces.filter((p) => p.type === 'C' && p.side === 'red' && p.zone === 'board')).toHaveLength(1);
    // The Troop that may not kill across the river goes the other way.
    const bank = lessonFrames(byId['river-last'])[1].state;
    expect(lessonMoves(bank, pieceAt(bank, 'h6')!).filter((m) => !m.charge).map((m) => m.to)).toEqual([parseTile('i5')]);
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
    const first = lessonFrames(byId.collateral)[1].state;
    const where = (t: string, s = first) => analyze(s).stunned[s.board[parseTile(t)]!];
    expect([first.board[parseTile('b9')], first.board[parseTile('c9')], where('a9')]).toEqual([null, null, true]); // an ally and an enemy soldier die
    expect([last('collateral').state.board[parseTile('h9')], where('g9', last('collateral').state)]).toEqual([null, true]); // an ally officer is stunned
    expect(end('shrapnel', 'H', 'green')!.zone).toBe('dead');
    expect(end('shrapnel', 'T', 'green')!.zone).toBe('dead');
    expect(stunned('shrapnel', 'C')).toBe(true);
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
    expect(end('edge', 'G', 'red')!.zone).toBe('board');
    expect(end('edge', 'H', 'green')!.zone).toBe('dead');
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
