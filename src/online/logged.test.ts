import { describe, expect, it } from 'vitest';
import { applyMove, initialState, legalMoves, rangersOf, replayStates, resign, type GameState } from '../engine';
import { samplesOf } from './learn';
import { checkReport, pack, reportOf, unpack, type Report } from './logged';
import { randomGame } from './testgame';

const ID = 'mjg0a1b2-aaaaaa';
const report = (s: GameState) => JSON.parse(JSON.stringify(reportOf({ id: ID, variant: s.variant, rules: s.rules, rangers: rangersOf(s), history: s.history, result: s.result }))) as Report;
const games = [...Array.from({ length: 60 }, (_, i) => randomGame(i)), ...Array.from({ length: 15 }, (_, i) => randomGame(i, 'beginner'))];

describe('games reported by a device', () => {
  it('the server plays them again to the very same end', () => {
    const kinds = new Set<string>();
    for (const g of games) {
      const s = checkReport(report(g))!;
      expect(s).not.toBeNull();
      expect(s.result).toEqual(g.result);
      expect(s.history).toEqual(g.history);
      expect(s.pieces).toEqual(g.pieces);
      for (const h of g.history) kinds.add(h.move.sacrifice ? `sacrifice ${h.move.sacrifice.mode}` : h.morph ? 'morph' : h.move.express ? 'express' : h.move.charge ? 'charge' : h.move.kind);
      kinds.add(g.result!.reason);
    }
    for (const k of ['step', 'fire', 'deploy', 'swap', 'pigeon', 'express', 'charge', 'morph', 'sacrifice pieces', 'sacrifice tiles', 'resign', 'lord-killed']) expect([...kinds]).toContain(k);
  });

  it('what is kept is enough to learn from, and small', () => {
    for (const g of games) {
      const json = pack(checkReport(report(g))!, rangersOf(g));
      expect(json.length).toBeLessThan(400 * g.history.length + 500);
      const back = unpack(json);
      expect(back.result).toEqual(g.result);
      expect(replayStates(back).at(-1)!.pieces).toEqual(g.pieces);
      expect(samplesOf([back])).toEqual(samplesOf([{ ...g, result: g.result }]));
    }
    expect(samplesOf(games.map((g) => unpack(pack(g, rangersOf(g))))).games).toBe(games.length);
  });

  it('refuses whatever is not a finished game within the rules', () => {
    const g = games.find((x) => x.result!.reason === 'resign' && x.history.length > 40)!;
    const won = games.find((x) => x.result!.reason === 'lord-killed')!;
    const change = (f: (r: Report) => void, from = g) => {
      const r = report(from);
      f(r);
      return r;
    };
    const bad: unknown[] = [
      null, 5, 'x', {}, { id: ID }, { ...report(g), moves: 'all' }, { ...report(g), moves: [null] },
      change((r) => (r.winner = null)), // not over
      change((r) => (r.winner = 'blue' as never)),
      change((r) => (r.moves.length = 9)),
      change((r) => r.moves.splice(3, 1)),
      change((r) => (r.moves[4].key!.to = 200)),
      change((r) => (r.moves[4].key!.piece = -1)),
      change((r) => (r.moves[4] = {})),
      change((r) => (r.moves[4] = { sacrifice: { sacrificed: [0], mode: 'tiles', placements: [{ piece: 1, tile: 40 }] } })),
      change((r) => (r.moves[4] = { sacrifice: { sacrificed: 'x', mode: 'pieces', placements: [] } as never })),
      change((r) => (r.rangers.red = [0, 1])),
      change((r) => (r.rangers.red = [0, 0])),
      change((r) => (r.rangers.green = [0, 2, 3, 4])),
      change((r) => delete (r as Partial<Report>).rangers),
      change((r) => r.moves.push(r.moves[0]), won), // on after the end
      { ...report(g), moves: Array.from({ length: 1001 }, () => report(g).moves[0]) },
    ];
    bad.forEach((r, i) => expect(checkReport(r), `case ${i}`).toBeNull());
    // A result that the board decides cannot be claimed otherwise.
    expect(checkReport(change((r) => (r.winner = won.result!.winner === 'red' ? 'green' : 'red'), won))!.result).toEqual(won.result);
  });

  it('accepts games from when a Ranger could uncover itself on an ordinary move', () => {
    let s = initialState({ rangers: { red: [0, 8], green: [2, 4, 6] } });
    const ranger = s.pieces.find((p) => p.side === 'red' && p.ranger)!.id;
    const plain = legalMoves(s).find((m) => m.piece === ranger && !m.charge && !m.reveal)!;
    s = applyMove(s, { ...plain, reveal: true }).state;
    while (s.ply < 12) s = applyMove(s, legalMoves(s).find((m) => m.kind === 'step' && !m.kills.length && !m.charge)!).state;
    const r = report(resign(s, 'red'));
    expect(checkReport(r)!.pieces[ranger].revealed).toBe(true);
    // Only a Ranger has something to uncover.
    r.rangers.red = [2, 8];
    expect(checkReport(r)).toBeNull();
  });
});
