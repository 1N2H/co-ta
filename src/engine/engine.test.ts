import { describe, expect, it } from 'vitest';
import {
  fairView,
  search,
  applyMove,
  analyze,
  botAnswerSacrifice,
  checkOffer,
  checkPlacements,
  chooseResurrected,
  chooseTile,
  livesLeft,
  piecesForTile,
  placeOnTile,
  tileChoices,
  completeSacrifice,
  initialState,
  evaluate,
  legalMoves,
  lordThreats,
  movesForPiece,
  parseTile,
  pendingPool,
  placementAllowed,
  replayEntry,
  replayStates,
  sacrificeEligible,
  skipMove,
  startSacrifice,
  isWhiteTile,
  surroundLevel,
  tileName,
} from './index';
import type { GameState, Move, PieceType, Side } from './index';

/** Empty board with both Lords placed, so the game is not over. */
function empty(turn: Side = 'red'): GameState {
  const s = initialState();
  s.board.fill(null);
  for (const p of s.pieces) {
    p.zone = 'dead';
    p.pos = null;
  }
  s.pieces = [];
  s.turn = turn;
  s.ply = turn === 'red' ? 0 : 1;
  place(s, 'L', 'red', 'e1');
  place(s, 'L', 'green', 'e10');
  return s;
}

function place(s: GameState, type: PieceType, side: Side, tile: string, extra: Partial<{ ranger: boolean; revealed: boolean; veteran: boolean }> = {}) {
  const t = parseTile(tile);
  const id = s.pieces.length;
  s.pieces.push({ id, type, side, zone: 'board', pos: t, ranger: false, revealed: false, veteran: false, stunUntil: 0, ...extra });
  s.board[t] = id;
  return id;
}

const dests = (s: GameState, id: number, filter: (m: ReturnType<typeof movesForPiece>[number]) => boolean = () => true) =>
  [...new Set(movesForPiece(s, id).filter(filter).map((m) => tileName(m.to)))].sort();

describe('setup', () => {
  it('places 18 pieces per side on board and 3 on the dais', () => {
    const s = initialState();
    for (const side of ['red', 'green'] as Side[]) {
      expect(s.pieces.filter((p) => p.side === side && p.zone === 'board')).toHaveLength(18);
      expect(s.pieces.filter((p) => p.side === side && p.zone === 'dais')).toHaveLength(3);
    }
    const at = (t: string) => s.pieces[s.board[parseTile(t)]!];
    expect(at('e1').type).toBe('L');
    expect(at('d1').type).toBe('A');
    expect(at('f1').type).toBe('M');
    expect(at('c1').type).toBe('K');
    expect(at('g1').type).toBe('E');
    expect(at('e10').type).toBe('L');
    expect(at('f10').type).toBe('A');
    expect(at('d10').type).toBe('M');
    expect(at('g10').type).toBe('K');
    expect(at('c10').type).toBe('E');
    expect(at('b3').type).toBe('G');
    expect(at('h8').type).toBe('G');
    expect(s.board[parseTile('b4')]).toBeNull();
  });

  it('has legal moves for Red at the start', () => {
    expect(legalMoves(initialState()).length).toBeGreaterThan(20);
  });
});

describe('river law', () => {
  it('chariot pays 2 steps to cross the river', () => {
    const s = empty();
    const c = place(s, 'C', 'red', 'a1');
    // a1 -> a5 costs 4 steps, crossing to a6 costs 2 more (6), then a7 (7).
    expect(dests(s, c).filter((t) => t.startsWith('a'))).toEqual(['a2', 'a3', 'a4', 'a5', 'a6', 'a7'].sort());
  });

  it('with one step left a common piece may cross only onto a vacant tile', () => {
    const s = empty();
    const c = place(s, 'C', 'red', 'a2'); // a2->a5 = 3 steps, 4 left; a6 costs 2 -> 2 left; a7, a8
    expect(dests(s, c).filter((t) => t.startsWith('a'))).toContain('a8');
    const s2 = empty();
    const c2 = place(s2, 'C', 'red', 'a1');
    place(s2, 'T', 'green', 'a7'); // a1..a5 4 steps, a6 6 steps, a7 kill = 7
    expect(dests(s2, c2)).toContain('a7');
  });

  it('troop crosses the river diagonally and cannot kill when crossing with its last step', () => {
    const s = empty();
    const t = place(s, 'T', 'red', 'c5');
    expect(dests(s, t, (m) => m.charge === 0)).toEqual(['b6', 'd6']);
    place(s, 'T', 'green', 'b6');
    expect(dests(s, t, (m) => m.charge === 0)).toEqual(['d6']);
  });

  it('troop moves sideways only on enemy soil', () => {
    const s = empty();
    const t = place(s, 'T', 'red', 'c4');
    expect(dests(s, t, (m) => m.charge === 0)).toEqual(['c5']);
    const s2 = empty();
    const t2 = place(s2, 'T', 'red', 'c7');
    expect(dests(s2, t2, (m) => m.charge === 0)).toEqual(['b7', 'c8', 'd7']);
  });

  it('a charged troop moves one extra step', () => {
    const s = empty();
    const t = place(s, 'T', 'red', 'c3');
    expect(dests(s, t, (m) => m.charge === 1)).toEqual(['c5']);
    expect(dests(s, t, (m) => m.charge === 3)).toEqual(['b6', 'd6']);
  });
});

describe('pieces', () => {
  it('lord stays in its castle', () => {
    const s = empty();
    expect(dests(s, 0)).toEqual(['d1', 'e2', 'f1']);
  });

  it('lord and advisor can swap, but not on consecutive plies', () => {
    const s = empty();
    const a = place(s, 'A', 'red', 'd2');
    const swap = movesForPiece(s, 0).find((m) => m.kind === 'swap')!;
    expect(swap).toBeTruthy();
    let st = applyMove(s, swap).state;
    expect(tileName(st.pieces[0].pos!)).toBe('d2');
    expect(tileName(st.pieces[a].pos!)).toBe('e1');
    st = applyMove(st, legalMoves(st).find((m) => m.kind === 'skip')!).state;
    expect(movesForPiece(st, 0).some((m) => m.kind === 'swap')).toBe(false);
  });

  it('horse moves in 1x2 and 2x3 shapes and is blocked', () => {
    const s = empty();
    const h = place(s, 'H', 'red', 'e5');
    const d = dests(s, h);
    expect(d).toContain('f3'); // (1,-2) via diag then orth
    expect(d).toContain('g2'); // (2,-3)
    expect(d).not.toContain('e4');
    place(s, 'T', 'red', 'f4'); // blocks the diagonal first step to the lower right
    const d2 = dests(s, h);
    expect(d2).not.toContain('f3');
    expect(d2).not.toContain('g2');
  });

  it('elephant pierces up to two pieces, last one an enemy', () => {
    const s = empty();
    const e = place(s, 'E', 'red', 'c3');
    const ally = place(s, 'T', 'red', 'd4');
    const enemy = place(s, 'T', 'green', 'e5');
    const ms = movesForPiece(s, e).filter((m) => m.kills.length > 0);
    const through = ms.find((m) => tileName(m.to) === 'f6');
    expect(through?.kills.map(tileName)).toEqual(['d4', 'e5']);
    // Stopping on the ally alone is not allowed (last killed must be an enemy).
    expect(ms.find((m) => tileName(m.to) === 'd4')).toBeUndefined();
    const st = applyMove(s, through!).state;
    expect(st.pieces[ally].zone).toBe('dead');
    expect(st.pieces[enemy].zone).toBe('dead');
  });

  it('gun fires over exactly one piece and deals fan collateral', () => {
    const s = empty();
    const g = place(s, 'G', 'red', 'b3');
    place(s, 'T', 'red', 'b5'); // screen
    const target = place(s, 'H', 'green', 'b8');
    const soldier = place(s, 'T', 'green', 'b9'); // forward collateral -> dies
    const officer = place(s, 'C', 'green', 'a9'); // side collateral -> stunned
    const fire = movesForPiece(s, g).find((m) => m.kind === 'fire')!;
    expect(tileName(fire.to)).toBe('b8');
    const { state } = applyMove(s, fire);
    expect(state.pieces[target].zone).toBe('dead');
    expect(state.pieces[soldier].zone).toBe('dead');
    expect(state.pieces[officer].zone).toBe('board');
    expect(analyze(state).stunned[officer]).toBe(true);
    expect(state.history[0].san).toBe('G××b8');
  });

  it('gun normal move cannot kill', () => {
    const s = empty();
    const g = place(s, 'G', 'red', 'b3');
    place(s, 'T', 'green', 'b4');
    expect(dests(s, g)).not.toContain('b4');
  });

  it('kite flies the controller distance in other directions', () => {
    const s = empty();
    const k = place(s, 'K', 'red', 'e5');
    place(s, 'T', 'red', 'e3'); // controller at distance 2 (south)
    const d = dests(s, k);
    expect(d).toEqual(['c3', 'c5', 'c7', 'e7', 'g3', 'g5', 'g7'].sort());
  });

  it('a stunned piece does not control the Kite, and still blocks its view', () => {
    const s = empty();
    const k = place(s, 'K', 'red', 'e5');
    const near = place(s, 'H', 'red', 'e4');
    place(s, 'C', 'red', 'e2');
    expect(dests(s, k)).toContain('e6');
    s.pieces[near].stunUntil = 5;
    expect(dests(s, k)).toEqual([]);
    place(s, 'M', 'red', 'g5');
    expect(dests(s, k)).toEqual(['c3', 'c5', 'c7', 'e3', 'e7', 'g3', 'g7']); // over the stunned Horse
    delete s.rules; // a game begun before the author added this
    expect(dests(s, k)).toContain('e6');
  });

  it('spy must zigzag', () => {
    const s = empty();
    const sp = place(s, 'S', 'red', 'e4');
    const d = dests(s, sp);
    expect(d).not.toContain('g6'); // straight diagonal is not allowed
    expect(d).toContain('e6'); // NE then NW
  });

  it('band boosts allies and weakens enemies', () => {
    const s = empty();
    place(s, 'B', 'red', 'b3');
    const t = place(s, 'T', 'red', 'c3');
    expect(analyze(s).bandBonus[t]).toBe(1);
    expect(dests(s, t, (m) => m.charge === 0)).toEqual(['c4', 'c5']);
    const enemy = place(s, 'C', 'green', 'a4');
    expect(analyze(s).bandBonus[enemy]).toBe(-1);
  });

  it('pigeon flies over a piece and expresses an ally the opposite way', () => {
    const s = empty();
    const pg = place(s, 'P', 'red', 'a3');
    place(s, 'T', 'green', 'b3'); // jumped piece
    const c = place(s, 'C', 'red', 'd4'); // ally next to landing tile c3
    const ms = movesForPiece(s, pg).filter((m) => tileName(m.to) === 'c3');
    const ex = ms.find((m) => m.express?.piece === c);
    expect(ex).toBeTruthy();
    expect(tileName(ex!.express!.to)).toBe('b4');
  });

  it('deploying from the dais ends the ply', () => {
    const s = initialState();
    const band = s.pieces.find((p) => p.type === 'B' && p.side === 'red')!;
    // Rule book v2: a Band deploys on its lower 4 rows only.
    const m = movesForPiece(s, band.id).find((x) => tileName(x.to) === 'b4')!;
    expect(m).toBeTruthy();
    expect(movesForPiece(s, band.id).some((x) => tileName(x.to) === 'b5')).toBe(false);
    const st = applyMove(s, m).state;
    expect(st.turn).toBe('green');
  });
});

describe('surround and winning', () => {
  it('captures a piece surrounded at distance 1', () => {
    const s = empty();
    const victim = place(s, 'H', 'green', 'e5');
    place(s, 'T', 'red', 'e4');
    place(s, 'C', 'red', 'd5');
    place(s, 'C', 'red', 'f5');
    const c = place(s, 'C', 'red', 'e8');
    const m = movesForPiece(s, c).find((x) => tileName(x.to) === 'e6')!;
    const { state, events } = applyMove(s, m);
    expect(events.captured).toContain(victim);
    expect(state.pieces[victim].side).toBe('red');
  });

  it('killing the enemy lord wins', () => {
    const s = empty();
    const c = place(s, 'C', 'red', 'e8');
    const m = movesForPiece(s, c).find((x) => tileName(x.to) === 'e10')!;
    const { state } = applyMove(s, m);
    expect(state.result).toEqual({ winner: 'red', reason: 'lord-killed' });
    expect(state.history[0].san).toBe('C×e10W');
  });

  it('four consecutive skips draw', () => {
    let s = empty();
    for (let i = 0; i < 4; i++) s = applyMove(s, legalMoves(s).find((m) => m.kind === 'skip')!).state;
    expect(s.result).toEqual({ winner: null, reason: 'skips' });
  });
});

describe('random play', () => {
  it('keeps board and pieces consistent over many random games', () => {
    let seed = 12345;
    const rand = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
    let finished = 0;
    for (let g = 0; g < 60; g++) {
      let s = initialState({ rangers: { red: [0, 4], green: [2, 6] } });
      for (let i = 0; i < 250 && !s.result; i++) {
        const ms = legalMoves(s);
        const nonSkip = ms.filter((m) => m.kind !== 'skip');
        const pool = nonSkip.length && rand() > 0.02 ? nonSkip : ms;
        const m = pool[Math.floor(rand() * pool.length)];
        s = applyMove(s, m, m.canMorph ? { morph: 'C' } : {}).state;
        for (const p of s.pieces) {
          if (p.zone === 'board') expect(s.board[p.pos!]).toBe(p.id);
          else expect(p.pos).toBeNull();
        }
        expect(s.board.filter((x) => x !== null).length).toBe(s.pieces.filter((p) => p.zone === 'board').length);
      }
      if (s.result) finished++;
    }
    expect(finished).toBeGreaterThan(0);
  }, 60_000);
});

describe('sacrifice', () => {
  /** Red: Lord, Kite, Spy, 2 Troops; dead red Marshall, Chariot, Troop. Green: Lord + Chariot. */
  function sacrificePosition() {
    const s = empty();
    const kite = place(s, 'K', 'red', 'c1');
    const spy = place(s, 'S', 'red', 'd2');
    place(s, 'T', 'red', 'a4');
    place(s, 'T', 'red', 'c4');
    const deadM = place(s, 'M', 'red', 'f1');
    const deadC = place(s, 'C', 'red', 'a1');
    const deadT = place(s, 'T', 'red', 'i4');
    for (const id of [deadM, deadC, deadT]) {
      const p = s.pieces[id];
      s.board[p.pos!] = null;
      p.pos = null;
      p.zone = 'dead';
      p.diedAs = 'red';
    }
    place(s, 'C', 'green', 'h9');
    return { s, kite, spy, deadM, deadC, deadT };
  }

  it('is available with a Kite or Pigeon and fewer than 10 living pieces', () => {
    const { s } = sacrificePosition();
    expect(sacrificeEligible(s, 'red')).toBe(true);
    expect(sacrificeEligible(initialState(), 'red')).toBe(false);
  });

  it('requires a Kite or Pigeon among the offered pieces', () => {
    const { s, spy } = sacrificePosition();
    expect(checkOffer(s, [spy])).toBe('need-kite-or-pigeon');
  });

  it('Kite + Spy (4 lives) brings back 3 lives, opponent picks pieces, player places them', () => {
    const { s, kite, spy, deadM, deadC, deadT } = sacrificePosition();
    let st = startSacrifice(s, [kite, spy]);
    expect(st.pending?.target).toBe(3);
    expect(st.pieces[kite].zone).toBe('dead');
    expect(legalMoves(st)).toHaveLength(0);
    // Only exact best totals are accepted: Marshall (3) or Chariot + Troop (2 + 1).
    expect(() => chooseResurrected(st, [deadT])).toThrow('wrong-total');
    st = chooseResurrected(st, [deadC, deadT]);
    expect(st.pending?.stage).toBe('player');
    expect(checkPlacements(st, [{ piece: deadC, tile: parseTile('e2') }])).toBe('incomplete');
    st = completeSacrifice(st, [
      { piece: deadC, tile: parseTile('e2') },
      { piece: deadT, tile: parseTile('g4') },
    ]);
    expect(st.pending).toBeNull();
    expect(st.turn).toBe('green');
    expect(st.pieces[deadC].zone).toBe('board');
    expect(st.pieces[deadM].zone).toBe('dead');
    expect(st.history.at(-1)!.san).toBe('KS/Ce2-Tg4');
  });

  it('opponent may choose tiles instead; the player then picks a piece for each', () => {
    const { s, kite, spy, deadM } = sacrificePosition();
    let st = startSacrifice(s, [kite, spy]);
    st = chooseTile(st, parseTile('g10'));
    expect(st.pending?.stage).toBe('player');
    expect(livesLeft(st)).toBe(3);
    st = placeOnTile(st, deadM);
    expect(st.pending).toBeNull();
    expect(st.history.at(-1)!.san).toBe('KS\\Mg10');
  });

  it('tiles mode alternates: one tile, one piece, until the lives are used up', () => {
    const { s, kite, spy, deadC, deadT } = sacrificePosition();
    let st = startSacrifice(s, [kite, spy]);
    st = chooseTile(st, parseTile('e2'));
    st = placeOnTile(st, deadC);
    // Chariot = 2 lives, one left: the opponent picks the next tile.
    expect(st.pending?.stage).toBe('opponent');
    expect(livesLeft(st)).toBe(1);
    expect(st.pieces[deadC].pos).toBe(parseTile('e2'));
    const tile = parseTile('g4');
    expect(tileChoices(st)).toContain(tile);
    st = chooseTile(st, tile);
    expect(piecesForTile(st, tile).map((p) => p.id)).toEqual([deadT]);
    st = placeOnTile(st, deadT);
    expect(st.pending).toBeNull();
    expect(st.turn).toBe('green');
    const again = replayEntry(s, st.history.at(-1)!);
    expect(again.board).toEqual(st.board);
  });

  it('tiles mode refuses an occupied tile and a piece worth more than the lives left', () => {
    const { s, kite, spy, deadM, deadC } = sacrificePosition();
    let st = startSacrifice(s, [kite, spy]);
    const occupied = st.board.findIndex((v) => v !== null);
    expect(() => chooseTile(st, occupied)).toThrow();
    st = placeOnTile(chooseTile(st, parseTile('e2')), deadC);
    st = chooseTile(st, parseTile('g4'));
    expect(piecesForTile(st, parseTile('g4')).some((p) => p.id === deadM)).toBe(false);
    expect(() => placeOnTile(st, deadM)).toThrow();
  });

  it('sacrificed types cannot come back', () => {
    const { s, kite } = sacrificePosition();
    const deadK = place(s, 'K', 'red', 'h1');
    s.board[parseTile('h1')] = null;
    Object.assign(s.pieces[deadK], { pos: null, zone: 'dead', diedAs: 'red' });
    const st = startSacrifice(s, [kite]);
    expect(pendingPool(st).some((p) => p.type === 'K')).toBe(false);
  });

  it('the bot answers with the cheapest valid set', () => {
    const { s, kite, spy, deadM } = sacrificePosition();
    // Marshall (value 9) costs the bot less than Chariot + Troop (8 + 1.2).
    const st = botAnswerSacrifice(startSacrifice(s, [kite, spy]));
    expect(st.pending?.pieces).toEqual([deadM]);
  });
});

describe('author-confirmed rules', () => {
  it('a1 is a black tile; diagonal neighbours share the colour', () => {
    expect(isWhiteTile(parseTile('a1'))).toBe(false);
    expect(isWhiteTile(parseTile('a2'))).toBe(true);
    expect(isWhiteTile(parseTile('b2'))).toBe(false);
  });

  it('surround also works with the four diagonal corners', () => {
    const s = empty();
    const victim = place(s, 'H', 'green', 'e5');
    place(s, 'T', 'red', 'd4');
    place(s, 'T', 'red', 'f4');
    place(s, 'C', 'red', 'd6');
    const c = place(s, 'C', 'red', 'f8');
    expect(surroundLevel(s, s.pieces[victim])).toBe(0);
    const m = movesForPiece(s, c).find((x) => tileName(x.to) === 'f6')!;
    const { state, events } = applyMove(s, m);
    expect(events.captured).toContain(victim);
    expect(state.pieces[victim].side).toBe('red');
  });

  it('diagonal surround at distance 2 destroys; a blocked diagonal does not count', () => {
    const s = empty();
    const victim = place(s, 'H', 'green', 'e6');
    for (const t of ['c4', 'g4', 'c8', 'g8']) place(s, 'C', 'red', t);
    expect(surroundLevel(s, s.pieces[victim])).toBe(2);
    place(s, 'T', 'green', 'd7');
    expect(surroundLevel(s, s.pieces[victim])).toBe(0);
  });

  it('a tilted square surrounds too (feedback 1: Tc6-f7-g4-Hd3, d8-h6-Lf2-b4)', () => {
    const at = (tiles: string[], rules = true) => {
      const s = empty();
      s.pieces = [];
      s.board.fill(null);
      if (!rules) delete s.rules;
      const victim = place(s, 'H', 'green', 'e5');
      for (const t of tiles) place(s, 'C', 'red', t);
      return { s, lvl: surroundLevel(s, s.pieces[victim]) };
    };
    expect(at(['c6', 'f7', 'g4', 'd3']).lvl).toBe(2);
    expect(at(['d7', 'g6', 'f3', 'c4']).lvl).toBe(2);
    expect(at(['d8', 'h6', 'f2', 'b4']).lvl).toBe(3);
    expect(at(['c8', 'h7', 'g2', 'b3']).lvl).toBe(3);
    expect(at(['c6', 'f7', 'g4']).lvl).toBe(0);
    expect(at(['c6', 'f7', 'g4', 'd2']).lvl).toBe(0);
    // The nearest of two squares counts, and nothing between the lines can block.
    expect(at(['d8', 'h6', 'f2', 'b4', 'c6', 'f7', 'g4', 'd3']).lvl).toBe(2);
    const { s } = at(['c6', 'f7', 'g4', 'd3']);
    place(s, 'T', 'green', 'd5');
    place(s, 'T', 'green', 'd6');
    expect(surroundLevel(s, s.pieces[0])).toBe(2);
    // Games begun before are played on, and replayed, as they were.
    expect(at(['c6', 'f7', 'g4', 'd3'], false).lvl).toBe(0);
  });

  it('on the edge only the orthogonal formation applies (3 pieces)', () => {
    const s = empty();
    const victim = place(s, 'H', 'green', 'a5');
    place(s, 'C', 'red', 'b4');
    place(s, 'C', 'red', 'b6');
    expect(surroundLevel(s, s.pieces[victim])).toBe(0);
    place(s, 'C', 'red', 'a4');
    place(s, 'C', 'red', 'a6');
    place(s, 'C', 'red', 'b5');
    expect(surroundLevel(s, s.pieces[victim])).toBe(1);
  });

  it('lord and advisor may swap unless both are stunned', () => {
    const s = empty();
    const a = place(s, 'A', 'red', 'd2');
    s.pieces[a].stunUntil = 5;
    expect(movesForPiece(s, 0).some((m) => m.kind === 'swap')).toBe(true);
    s.pieces[0].stunUntil = 5;
    expect(movesForPiece(s, 0).some((m) => m.kind === 'swap')).toBe(false);
    expect(movesForPiece(s, a).some((m) => m.kind === 'swap')).toBe(false);
  });

  it('an expressed Elephant keeps piercing (last kill an enemy)', () => {
    const s = empty();
    const pg = place(s, 'P', 'red', 'a3');
    place(s, 'T', 'green', 'b3'); // jumped by the Pigeon
    const el = place(s, 'E', 'red', 'd4'); // next to landing tile c3
    // Pigeon flies a3 -> c3 (+2 cols): Elephant expresses d4 -> b4 (-2 cols).
    place(s, 'T', 'red', 'c4'); // ally on the path
    place(s, 'T', 'green', 'b4'); // enemy at the destination
    const ex = movesForPiece(s, pg).find((m) => m.express?.piece === el && tileName(m.express.to) === 'b4');
    expect(ex?.express?.kills.map(tileName)).toEqual(['c4', 'b4']);
  });

  it('a resurrected Advisor stays in its castle unless it may already leave', () => {
    const s = empty();
    const kite = place(s, 'K', 'red', 'c1');
    const spy = place(s, 'S', 'red', 'g2');
    const adv = place(s, 'A', 'red', 'd2');
    s.board[parseTile('d2')] = null;
    Object.assign(s.pieces[adv], { pos: null, zone: 'dead', diedAs: 'red' });
    const st = chooseResurrected(startSacrifice(s, [kite, spy]), [adv]);
    expect(placementAllowed(st, adv, parseTile('e5'))).toBe(false);
    expect(placementAllowed(st, adv, parseTile('d2'))).toBe(true);
    expect(checkPlacements(st, [{ piece: adv, tile: parseTile('e5') }])).toBe('advisor-castle');
  });
});

describe('author report: Spy next to an enemy Band', () => {
  it('an enemy Band discourages even an invisible Spy: {2-3} becomes {2-2} (author, round 4)', () => {
    // Position from the author's screenshot: red Spy e8, green Band e9.
    const s = empty();
    // move the green Lord off e10 so e10 is vacant, as in the screenshot
    const gl = s.pieces.find((p) => p.type === 'L' && p.side === 'green')!;
    s.board[gl.pos!] = null;
    gl.pos = parseTile('d10');
    s.board[gl.pos] = gl.id;
    place(s, 'E', 'green', 'c10');
    place(s, 'A', 'green', 'f10');
    place(s, 'K', 'green', 'g10');
    place(s, 'B', 'green', 'e9');
    place(s, 'T', 'green', 'd7');
    place(s, 'G', 'red', 'f7');
    const spy = place(s, 'S', 'red', 'e8');
    const a = analyze(s);
    expect(a.bandBonus[spy]).toBe(-1);
    // The Band is tied by the Spy next to it (cannot kill) but its aura stays.
    const band = s.board[parseTile('e9')]!;
    expect(a.tied[band]).toBe(true);
    expect(dests(s, spy)).toEqual(['c8', 'e10', 'g8']);
  });

  it('an allied Band still boosts the Spy to {2-4}', () => {
    const s = empty();
    place(s, 'B', 'red', 'e3');
    const spy = place(s, 'S', 'red', 'e2');
    expect(analyze(s).bandBonus[spy]).toBe(1);
  });
});

describe('replay', () => {
  it('reproduces random games exactly from their history', () => {
    let seed = 777;
    const rand = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
    for (let g = 0; g < 15; g++) {
      let s = initialState({ rangers: { red: [2, 8], green: [0, 5] } });
      for (let i = 0; i < 120 && !s.result; i++) {
        const ms = legalMoves(s).filter((m) => m.kind !== 'skip');
        const m = ms[Math.floor(rand() * ms.length)];
        s = applyMove(s, m, m.canMorph ? { morph: 'K' } : {}).state;
      }
      const states = replayStates(s);
      const last = states.at(-1)!;
      expect(states).toHaveLength(s.history.length + 1);
      expect(last.board).toEqual(s.board);
      expect(last.pieces).toEqual(s.pieces);
      expect(last.result).toEqual(s.result);
    }
  }, 60_000);

  it('replays a sacrifice in both modes', () => {
    const s = initialState({ rangers: { red: [0, 2], green: [3, 5] } });
    // Kill most of Red's army so a sacrifice is allowed.
    let killed = 0;
    for (const p of s.pieces) {
      if (p.side === 'red' && p.zone === 'board' && ['H', 'C', 'G', 'E', 'T', 'M'].includes(p.type) && killed < 13) {
        s.board[p.pos!] = null;
        p.pos = null;
        p.zone = 'dead';
        p.diedAs = 'red';
        killed++;
      }
    }
    const kite = s.pieces.find((p) => p.type === 'K' && p.side === 'red')!.id;
    const spy = s.pieces.find((p) => p.type === 'S' && p.side === 'red')!.id;
    let st = startSacrifice(s, [kite, spy]);
    while (st.pending) {
      st = chooseTile(st, tileChoices(st)[0]);
      st = placeOnTile(st, piecesForTile(st, st.pending!.tiles.at(-1)!)[0].id);
    }
    const again = replayEntry(s, st.history.at(-1)!);
    expect(again.board).toEqual(st.board);
  });
});

describe('beginner variant', () => {
  it('basic layout (author): Kite in, no Spy/Band/Pigeon/Rangers, right Horse and Chariot and left Gun out', () => {
    const s = initialState({ variant: 'beginner', rangers: { red: [0, 2], green: [0, 2, 4] } });
    expect(s.variant).toBe('beginner');
    expect(s.pieces.some((p) => ['S', 'B', 'P'].includes(p.type))).toBe(false);
    expect(s.pieces.some((p) => p.ranger)).toBe(false);
    expect(s.pieces.every((p, i) => p.id === i && (p.pos === null || s.board[p.pos] === i))).toBe(true);
    expect(s.pieces.filter((p) => p.side === 'red')).toHaveLength(15);
    const at = (t: string) => (s.board[parseTile(t)] === null ? null : s.pieces[s.board[parseTile(t)]!].type);
    expect([at('c1'), at('g10')]).toEqual(['K', 'K']);
    // Red's right (h1, i1) and Green's right (b10, a10) are empty; the left Guns (b3, h8) are gone.
    expect([at('h1'), at('i1'), at('b3'), at('h3')]).toEqual([null, null, null, 'G']);
    expect([at('b10'), at('a10'), at('h8'), at('b8')]).toEqual([null, null, null, 'G']);
    expect(sacrificeEligible(s, 'red')).toBe(false);
  });

  it('basic layout: no forced Lord kill by the second Red move', () => {
    const s = initialState({ variant: 'beginner' });
    const killsLord = (st: GameState) => legalMoves(st).some((m) => m.kills.some((t) => st.board[t] !== null && st.pieces[st.board[t]!].type === 'L'));
    for (const m1 of legalMoves(s)) {
      const s1 = applyMove(s, m1).state;
      expect(killsLord(s1)).toBe(false);
      const replies = legalMoves(s1).map((m2) => applyMove(s1, m2).state);
      expect(replies.every((s2) => killsLord(s2))).toBe(false);
    }
  });

  it('replays beginner games', () => {
    let s = initialState({ variant: 'beginner' });
    for (let i = 0; i < 40 && !s.result; i++) {
      const ms = legalMoves(s).filter((m) => m.kind !== 'skip');
      s = applyMove(s, ms[(i * 7) % ms.length]).state;
    }
    expect(replayStates(s).at(-1)!.board).toEqual(s.board);
  });
});

describe('beginner opening safety', () => {
  it('no early Lord kill that Red cannot prevent', () => {
    const s0 = initialState({ variant: 'beginner' });
    const lordKill = (s: ReturnType<typeof initialState>) =>
      legalMoves(s).some((m) => m.kills.some((t) => s.pieces[s.board[t]!]?.type === 'L'));
    for (const r1 of legalMoves(s0).filter((m) => m.kind !== 'skip')) {
      const s1 = applyMove(s0, r1).state;
      expect(lordKill(s1)).toBe(false);
      for (const g1 of legalMoves(s1).filter((m) => m.kills.length > 0)) {
        const s2 = applyMove(s1, g1).state;
        if (s2.result) throw new Error('lost already');
        // Red always has some reply after which the Lord is safe.
        const defended = legalMoves(s2).some((r2) => !lordKill(applyMove(s2, r2).state));
        expect(defended).toBe(true);
      }
    }
  }, 120_000);
});

describe('author answers, round 3', () => {
  it('a boosted Gun moves up to 4 and fires diagonally, but its range stays 9', () => {
    const s = empty();
    const g = place(s, 'G', 'red', 'a1');
    place(s, 'B', 'red', 'b1'); // ally Band next to the Gun, off the diagonal
    const normal = dests(s, g, (m) => m.kind === 'step');
    expect(normal).toContain('a5'); // 4 steps up the a-file (the red Lord blocks rank 1 at e1)
    place(s, 'T', 'red', 'c3'); // screen on the diagonal
    place(s, 'C', 'green', 'e5'); // target 4 diagonal steps away
    expect(movesForPiece(s, g).some((m) => m.kind === 'fire' && tileName(m.to) === 'e5')).toBe(true);
    // Straight up the a-file: screen a5, target 10 tiles away would need range 10.
    const s2 = empty();
    const g2 = place(s2, 'G', 'red', 'a1');
    place(s2, 'B', 'red', 'b1');
    place(s2, 'T', 'red', 'a5');
    place(s2, 'C', 'green', 'a10'); // 9 tiles: allowed
    expect(movesForPiece(s2, g2).some((m) => m.kind === 'fire' && tileName(m.to) === 'a10')).toBe(true);
    const s3 = empty();
    const g3 = place(s3, 'G', 'red', 'a1');
    place(s3, 'B', 'red', 'b1');
    place(s3, 'T', 'red', 'a5');
    place(s3, 'C', 'green', 'i1'); // other direction: 8 tiles along rank 1, screen needed
    expect(movesForPiece(s3, g3).filter((m) => m.kind === 'fire')).toHaveLength(0);
  });

  it('a captured hidden Ranger stays hidden and changes owner', () => {
    const s = empty();
    const r = place(s, 'T', 'green', 'e5', { ranger: true });
    place(s, 'T', 'red', 'e4');
    place(s, 'C', 'red', 'd5');
    place(s, 'C', 'red', 'f5');
    const c = place(s, 'C', 'red', 'e8');
    const m = movesForPiece(s, c).find((x) => tileName(x.to) === 'e6')!;
    const { state } = applyMove(s, m);
    expect(state.pieces[r].side).toBe('red');
    expect(state.pieces[r].ranger).toBe(true);
    expect(state.pieces[r].revealed).toBe(false);
  });

  it('the Advisor cannot morph into itself (it may still refuse)', () => {
    const s = empty();
    const a = place(s, 'A', 'red', 'd9');
    s.pieces[a].type = 'A';
    const m = { ...blankMoveLike(a, 'd9', 'e8'), canMorph: true };
    const after = applyMove(s, m, { morph: 'A' }).state;
    expect(after.pieces[a].type).toBe('A');
    expect(applyMove(s, m, { morph: 'C' }).state.pieces[a].type).toBe('C');
  });

  it('sacrifice needs fewer than 10 living pieces in all', () => {
    const s = empty();
    place(s, 'K', 'red', 'c1');
    for (const t of ['a4', 'b4', 'c4', 'd4', 'f4', 'g4', 'h4']) place(s, 'T', 'red', t);
    // Lord + Kite + 7 Troops = 9 pieces
    expect(sacrificeEligible(s, 'red')).toBe(true);
    place(s, 'T', 'red', 'i4');
    expect(sacrificeEligible(s, 'red')).toBe(false);
  });
});

function blankMoveLike(piece: number, from: string, to: string) {
  return {
    kind: 'step' as const,
    piece,
    from: parseTile(from),
    to: parseTile(to),
    path: [parseTile(to)],
    kills: [],
    charge: 0 as const,
    reveal: false,
    canMorph: false,
  };
}

describe('author feedback, round 4', () => {
  it('a charging Ranger may turn after crossing the river and take the Kite (Tb5 x d6)', () => {
    const s = empty();
    const tr = place(s, 'T', 'red', 'b5', { ranger: true, revealed: true });
    place(s, 'K', 'green', 'd6');
    place(s, 'T', 'green', 'd8');
    const kills = movesForPiece(s, tr).filter((m) => m.kills.length > 0);
    expect(kills.map((m) => [tileName(m.to), m.charge])).toEqual([['d6', 1]]);
    // Without a charge it only gets across.
    expect(dests(s, tr, (m) => m.charge === 0)).toEqual(['a6', 'c6']);
  });

  it('a plain Troop also moves like normal after crossing: sideways is fine once across', () => {
    const s = empty();
    const tr = place(s, 'T', 'red', 'e5');
    // River Law: crossing costs 2, so a Troop needs a triple charge (max 3) to cross and step aside.
    expect(dests(s, tr, (m) => m.charge === 3)).toEqual(expect.arrayContaining(['c6', 'd7', 'f7', 'g6']));
  });


  it('tiles option: the opponent may not pick a tile in its own castle', () => {
    const { s, kite, spy } = sacrificePositionR4();
    const st = startSacrifice(s, [kite, spy]);
    expect(tileChoices(st)).not.toContain(parseTile('e9'));
    expect(tileChoices(st)).toContain(parseTile('e6'));
    expect(() => chooseTile(st, parseTile('e9'))).toThrow('bad-tile');
  });

  it('Band, Pigeon and Spy deploy on their lower 4, 6 and 8 rows', () => {
    const s = initialState();
    const rows = (type: PieceType, side: Side) => {
      const p = s.pieces.find((q) => q.type === type && q.side === side)!;
      const st = { ...s, turn: side };
      return [...new Set(movesForPiece(st, p.id).map((m) => Number(tileName(m.to).slice(1))))].sort((a, b) => a - b);
    };
    expect(rows('B', 'red')).toEqual([2, 3, 4]);
    expect(rows('P', 'red')).toEqual([2, 3, 4, 5, 6]);
    expect(rows('S', 'red')).toEqual([2, 3, 4, 5, 6, 7, 8]);
    expect(rows('B', 'green')).toEqual([7, 8, 9]);
  });

  it('Red hides 2 Rangers, Green 3', () => {
    const s = initialState({ rangers: { red: [0, 8], green: [2, 4, 6] } });
    expect(s.pieces.filter((p) => p.ranger && p.side === 'red')).toHaveLength(2);
    expect(s.pieces.filter((p) => p.ranger && p.side === 'green')).toHaveLength(3);
  });

  it('a side may not skip a third ply in a row', () => {
    let s = initialState();
    const skip = () => (s = applyMove(s, skipMove()).state);
    const move = () => {
      const m = legalMoves(s).find((x) => x.kind !== 'skip')!;
      s = applyMove(s, m).state;
    };
    skip(); // red 1
    move(); // green
    skip(); // red 2
    move(); // green
    expect(legalMoves(s).some((m) => m.kind === 'skip')).toBe(false);
    move(); // red moves instead
    move(); // green
    expect(legalMoves(s).some((m) => m.kind === 'skip')).toBe(true);
  });
});

function sacrificePositionR4() {
  const s = empty();
  const kite = place(s, 'K', 'red', 'c1');
  const spy = place(s, 'S', 'red', 'd2');
  const dead = place(s, 'C', 'red', 'a1');
  const q = s.pieces[dead];
  s.board[q.pos!] = null;
  q.pos = null;
  q.zone = 'dead';
  q.diedAs = 'red';
  return { s, kite, spy };
}

describe('author answers, round 5', () => {
  it('a charge makes up for an enemy Band: Tc7 may take the Band on c6', () => {
    const s = empty('green');
    const tr = place(s, 'T', 'green', 'c7');
    place(s, 'B', 'red', 'c6');
    const ms = movesForPiece(s, tr);
    expect(ms.some((m) => m.charge === 0 && m.kills.length > 0)).toBe(false); // discouraged: tied
    const take = ms.find((m) => tileName(m.to) === 'c6' && m.kills.length > 0)!;
    expect(take.charge).toBe(1);
  });

  it('with an allied Band a charged Troop gets {1-3}', () => {
    const s = empty();
    const tr = place(s, 'T', 'red', 'e2');
    place(s, 'B', 'red', 'd2');
    expect(dests(s, tr, (m) => m.charge === 1)).toEqual(['e5']);
  });

  it('the Gun may also turn after the river crossing', () => {
    const s = empty();
    const g = place(s, 'G', 'red', 'e5');
    // e5 -> d6/f6 (2 steps, River Law), then one more: up, or to either side.
    expect(dests(s, g).filter((t) => t.endsWith('6') || t.endsWith('7'))).toEqual(['c6', 'd6', 'd7', 'e6', 'f6', 'f7', 'g6']);
  });
});


describe('notation, author answers round 6', () => {
  it('a drop from the dais is written like a move: Sd8', () => {
    const s = empty();
    const spy = s.pieces.length;
    s.pieces.push({ id: spy, type: 'S', side: 'red', zone: 'dais', pos: null, ranger: false, revealed: false, veteran: false, stunUntil: 0 });
    const m = movesForPiece(s, spy).find((x) => tileName(x.to) === 'd8')!;
    expect(applyMove(s, m).state.history.at(-1)!.san).toBe('Sd8');
  });

  it('two Troops that can reach the same tile: the file tells them apart (Tef6)', () => {
    const s = empty();
    const a = place(s, 'T', 'red', 'e6');
    place(s, 'T', 'red', 'g6');
    const m = movesForPiece(s, a).find((x) => tileName(x.to) === 'f6' && x.charge === 0)!;
    expect(applyMove(s, m).state.history.at(-1)!.san).toBe('Tef6');
  });

  it('a Pigeon on the board and one on the dais both able to reach d5: P8d5 and P@d5', () => {
    const s = empty();
    const board = place(s, 'P', 'red', 'd8');
    place(s, 'T', 'green', 'd7'); // the Pigeon flies over a piece...
    place(s, 'T', 'red', 'c5'); // ...to land next to an ally
    const dais = s.pieces.length;
    s.pieces.push({ id: dais, type: 'P', side: 'red', zone: 'dais', pos: null, ranger: false, revealed: false, veteran: false, stunUntil: 0 });
    const fly = movesForPiece(s, board).find((x) => tileName(x.to) === 'd5' && !x.express)!;
    expect(applyMove(s, fly).state.history.at(-1)!.san).toBe('P8d5');
    const drop = movesForPiece(s, dais).find((x) => tileName(x.to) === 'd5')!;
    expect(applyMove(s, drop).state.history.at(-1)!.san).toBe('P@d5');
  });

  it('no sacrifice in the basic variant, even with the Kite and few pieces', () => {
    const s = initialState({ variant: 'beginner' });
    for (const p of s.pieces) {
      if (p.side === 'red' && p.type === 'T' && p.pos !== null) {
        s.board[p.pos] = null;
        Object.assign(p, { pos: null, zone: 'dead', diedAs: 'red' });
      }
    }
    expect(s.pieces.filter((p) => p.side === 'red' && p.zone === 'board').length).toBeLessThan(10);
    expect(sacrificeEligible(s, 'red')).toBe(false);
  });
});

describe('Spy powers only on enemy soil (author, round 7)', () => {
  it('at home a Spy neither ties, stuns nor hides (position from the author)', () => {
    const s = empty('green');
    const spy = place(s, 'S', 'red', 'd5');
    const chariot = place(s, 'C', 'green', 'e5');
    const horse = place(s, 'H', 'green', 'c4');
    const troop = place(s, 'T', 'green', 'd4');
    const enemySpy = place(s, 'S', 'green', 'b4');
    const redHorse = place(s, 'H', 'red', 'a3');
    const redTroop = place(s, 'T', 'red', 'a4');
    const a = analyze(s);
    expect([a.tied[chariot], a.tied[horse], a.stunned[troop], a.invisible[spy]]).toEqual([false, false, false, false]);
    expect(movesForPiece(s, chariot).some((m) => m.kills.includes(parseTile('d5')))).toBe(true);
    // The green Spy is on enemy soil: it keeps its powers.
    expect([a.tied[redHorse], a.stunned[redTroop], a.invisible[enemySpy]]).toEqual([true, true, true]);
  });

  it('a home Spy exposes the enemy Spy next to it: no hiding, no sabotage', () => {
    const s = empty();
    place(s, 'S', 'red', 'd4');
    const enemy = place(s, 'S', 'green', 'c4');
    const horse = place(s, 'H', 'red', 'b4');
    const chariot = place(s, 'C', 'red', 'c1');
    const a = analyze(s);
    expect([a.invisible[enemy], a.tied[horse]]).toEqual([false, false]);
    expect(movesForPiece(s, chariot).some((m) => m.kills.includes(parseTile('c4')))).toBe(true);
    // A stunned Spy exposes nobody.
    s.pieces[s.board[parseTile('d4')]!].stunUntil = 5;
    expect(analyze(s).invisible[enemy]).toBe(true);
  });
});

describe('hidden Rangers stay hidden', () => {
  it('a move that any Troop could make never uncovers a Ranger (author: Ri4-i5)', () => {
    let s = initialState({ rangers: { red: [8, 4], green: [0, 2, 4] } });
    const ranger = s.board[parseTile('i4')]!;
    const to = (t: string) => movesForPiece(s, ranger).filter((m) => m.to === parseTile(t));
    expect(to('i5').map((m) => m.reveal)).toEqual([false]);
    expect(to('h5').some((m) => m.reveal && m.charge === 0)).toBe(true); // only a Ranger goes diagonally at home
    // The same in whole games, for every hidden Ranger.
    let seed = 5;
    for (let i = 0; i < 400; i++) {
      if (s.result) s = initialState({ rangers: { red: [0, 6], green: [2, 4, 8] } });
      const ms = legalMoves(s);
      for (const m of ms.filter((x) => x.reveal))
        expect(ms.some((q) => !q.reveal && q.piece === m.piece && q.to === m.to && q.charge <= m.charge && q.kills.join() === m.kills.join())).toBe(false);
      seed = (seed * 1103515245 + 12345) & 0x7fffffff;
      s = applyMove(s, ms[seed % ms.length]).state;
    }
  });

  it('the evaluation gives no reward for uncovering a Ranger', () => {
    const s = initialState({ rangers: { red: [8, 4], green: [0, 2, 4] } });
    const shown = structuredClone(s);
    shown.pieces[shown.board[parseTile('i4')]!].revealed = true;
    expect(evaluate(s, 'red')).toBeGreaterThan(evaluate(shown, 'red'));
  });

  it('the notation does not give away that the Troop next door is a Ranger', () => {
    const s = empty();
    const t = place(s, 'T', 'red', 'f3');
    place(s, 'T', 'red', 'e3', { ranger: true });
    const m = movesForPiece(s, t).find((x) => tileName(x.to) === 'f4')!;
    expect(applyMove(s, m).state.history.at(-1)!.san).toBe('Tf4');
  });

  it('the computer does not see the opponent’s hidden Rangers, only its own', () => {
    const s = initialState({ rangers: { red: [0, 8], green: [2, 4, 6] } });
    const seen = fairView(s).pieces.filter((p) => p.ranger);
    expect(seen).toHaveLength(2);
    expect(seen.every((p) => p.side === 'red')).toBe(true);
  });
});

describe('computer search', () => {
  it('does not mistake losing its own Lord for a win', () => {
    // Moving the Marshall off d1 opens the line for a surround of the red Lord.
    const s = empty();
    place(s, 'M', 'red', 'd1');
    place(s, 'C', 'green', 'c1');
    place(s, 'C', 'green', 'g1');
    place(s, 'H', 'green', 'e3');
    const loses = (m: Move) => applyMove(s, m).state.result?.winner === 'green';
    expect(legalMoves(s).some(loses)).toBe(true);
    expect(loses(search(s, 'normal', () => 0.5, 2000).move)).toBe(false);
  });

  it('moves never change the position they start from', () => {
    let s = initialState();
    for (let i = 0; i < 40 && !s.result; i++) {
      const before = JSON.stringify(s);
      const ms = legalMoves(s);
      const m = ms[(i * 37) % ms.length];
      const quiet = applyMove(s, m, { quiet: true }).state;
      const next = applyMove(s, m).state;
      expect(JSON.stringify(s)).toBe(before);
      expect({ ...quiet, history: [] }).toEqual({ ...next, history: [] });
      s = next;
    }
  });
});

describe('Lord in danger', () => {
  it('names the attackers, but never a hidden Ranger that would have to reveal itself', () => {
    const s = empty();
    place(s, 'C', 'green', 'e6');
    place(s, 'T', 'green', 'd2', { ranger: true });
    expect(lordThreats(s, 'red').map(tileName)).toEqual(['e6']);
    expect(lordThreats(s, 'green')).toEqual([]);
    s.pieces.at(-1)!.revealed = true;
    expect(lordThreats(s, 'red').map(tileName)).toEqual(['e6', 'd2']);
  });
});

describe('sacrifice: Advisor coming back with other pieces', () => {
  it('judges leaving the castle with all of them alive, whatever the order of placing', () => {
    // Dead: C, G, H and M, E, S + the Kite and Pigeon offered: the Advisor may leave, unless the Horse returns with it.
    const s = empty();
    const offer = [place(s, 'K', 'red', 'c1'), place(s, 'P', 'red', 'c2'), place(s, 'B', 'red', 'c3')];
    const dead: Partial<Record<PieceType, number>> = {};
    for (const [type, tile] of [['A', 'a1'], ['C', 'a2'], ['G', 'a3'], ['H', 'a4'], ['M', 'a5'], ['E', 'b1'], ['S', 'b2']] as [PieceType, string][]) {
      const id = place(s, type, 'red', tile);
      s.board[s.pieces[id].pos!] = null;
      Object.assign(s.pieces[id], { pos: null, zone: 'dead', diedAs: 'red' });
      dead[type] = id;
    }
    const st = chooseResurrected(startSacrifice(s, offer), [dead.A!, dead.H!]);
    expect(placementAllowed(st, dead.A!, parseTile('e5'))).toBe(false);
    expect(placementAllowed(st, dead.A!, parseTile('d2'))).toBe(true);
    const ok = [{ piece: dead.A!, tile: parseTile('d2') }, { piece: dead.H!, tile: parseTile('e5') }];
    expect(checkPlacements(st, ok)).toBeNull();
  });
});


describe('author feedback, round 7', () => {
  it('a soldier already on the move keeps its direction across the river (Rg4 from i7 is not possible)', () => {
    const s = empty('green');
    const r = place(s, 'T', 'green', 'i7', { ranger: true, revealed: true });
    place(s, 'T', 'red', 'g4');
    const to = dests(s, r);
    expect(to).not.toContain('g4');
    expect(to).toContain('h4'); // i6, over to h5, and straight on
    expect(to).toContain('f4'); // or diagonally all the way
    // Straight up to the river and across: no stepping aside, for a Troop or a Gun with a Band.
    const s2 = empty();
    const t = place(s2, 'T', 'red', 'e4', { ranger: true, revealed: true });
    expect(dests(s2, t)).not.toContain('e6'); // e5, d6 and back to the side
    expect(dests(s2, t)).toContain('d7');
    const s3 = empty();
    const g = place(s3, 'G', 'red', 'e4');
    place(s3, 'B', 'red', 'd3');
    expect(dests(s3, g).filter((x) => /[67]$/.test(x))).toEqual(['d6', 'd7', 'f6', 'f7']);
  });

  it('remembers when a piece died, and forgets it when the piece comes back', () => {
    const s = empty();
    place(s, 'C', 'red', 'a1');
    const v = place(s, 'H', 'green', 'a4');
    const m = movesForPiece(s, s.board[parseTile('a1')]!).find((x) => x.kills.length > 0)!;
    expect(applyMove(s, m).state.pieces[v].diedAt).toBe(s.ply);
  });
});

describe('author answers, round 9: only the Horse and the Spy turn', () => {
  it('every other piece keeps its direction, apart from the forced diagonal step across the river', () => {
    let x = 7;
    const rnd = (n: number) => (x = (x * 16807) % 2147483647) % n;
    const xy = (t: number) => [t % 9, Math.floor(t / 9)];
    let moves = 0;
    let across = 0;
    for (let g = 0; g < 25; g++) {
      let s = initialState({ rangers: { red: [0, 4], green: [2, 4, 6] } });
      for (let i = 0; i < 80 && !s.result; i++) {
        const ms = legalMoves(s);
        for (const m of ms) {
          if (m.kind !== 'step' || m.from === null || ['H', 'S', 'B'].includes(s.pieces[m.piece].type)) continue;
          moves++;
          const at = [m.from, ...m.path].map(xy);
          const steps = m.path.map((_, k) => ({ d: `${at[k + 1][0] - at[k][0]},${at[k + 1][1] - at[k][1]}`, river: Math.min(at[k][1], at[k + 1][1]) === 4 && Math.max(at[k][1], at[k + 1][1]) === 5 }));
          if (steps.some((q) => q.river)) across++;
          const own = new Set(steps.filter((q) => !q.river).map((q) => q.d));
          expect(own.size, `${s.pieces[m.piece].type} ${tileName(m.from)} ${m.path.map(tileName)}`).toBeLessThanOrEqual(1);
        }
        s = applyMove(s, ms[rnd(ms.length)]).state;
      }
    }
    expect(moves).toBeGreaterThan(10000);
    expect(across).toBeGreaterThan(500);
  });
});
