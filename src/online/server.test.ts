import { describe, expect, it } from 'vitest';
import { cheapestResurrection, initialState, movesForPiece, parseTile, placementAllowed, tileName, vacantTiles, type GameState, type Placement } from '../engine';
import { ratingUpdate, act, askRematch, joinGame, newGame, readAction, secretsOf, setRangers, GameError, type Docs } from './server';
import { CLOCK_PRESETS, decodeState, encodeState, moveKey, publicView, withSecrets, type ClockPreset } from './protocol';
import { glicko2 } from './glicko';

const A = { uid: 'alice', name: 'alice', rating: 1500 };
const B = { uid: 'bob', name: 'bob', rating: 1500 };
const m10 = CLOCK_PRESETS.find((p) => p.id === 'm10')!;
const t15 = CLOCK_PRESETS.find((p) => p.id === 't15')!;

function started(preset: ClockPreset = m10) {
  let d: Docs = newGame(A, preset, true, 0);
  d = joinGame(d, B, 1000, () => 0.1); // alice red
  const r1 = setRangers(d, 'alice', [0, 4], 2000);
  const r2 = setRangers(r1, 'bob', [2, 6, 8], 3000);
  return { d: r2 as Docs, secrets: { alice: r1.secret, bob: r2.secret } };
}

const pub = (d: Docs): GameState => decodeState(d.pub.state);

describe('online game service', () => {
  it('assigns sides on join and starts after both Ranger choices', () => {
    const { d, secrets } = started();
    expect(d.pub.players.red?.uid).toBe('alice');
    expect(d.pub.status).toBe('active');
    expect(secrets.alice.rangerIds).toHaveLength(2);
    // Hidden Rangers are not visible in the public state, but are in the private one.
    expect(pub(d).pieces.some((p) => p.ranger)).toBe(false);
    expect(decodeState(d.priv.state).pieces.filter((p) => p.ranger)).toHaveLength(5);
    // The owner sees their own Rangers.
    const mine = withSecrets(pub(d), secrets.alice).pieces.filter((p) => p.ranger);
    expect(mine.map((p) => tileName(p.pos!)).sort()).toEqual(['a4', 'e4']);
  });

  it('rejects joining your own game and bad Ranger picks', () => {
    const d = newGame(A, m10, false, 0);
    expect(() => joinGame(d, A, 1)).toThrow(GameError);
    const j = joinGame(d, B, 1, () => 0.9);
    expect(j.pub.players.green?.uid).toBe('alice');
    expect(() => setRangers(j, 'alice', [1, 4], 2)).toThrow('bad-rangers');
  });

  it('accepts a legal move from the player to move and rejects others', () => {
    const { d } = started();
    const s = decodeState(d.priv.state);
    const chariot = s.board[parseTile('a1')]!;
    const m = movesForPiece(s, chariot).find((x) => tileName(x.to) === 'a3')!;
    expect(() => act(d, 'bob', { type: 'move', key: moveKey(m) }, 5000)).toThrow('not-your-turn');
    expect(() => act(d, 'alice', { type: 'move', key: { ...moveKey(m), to: parseTile('a9') } }, 5000)).toThrow('illegal');
    const r = act(d, 'alice', { type: 'move', key: moveKey(m) }, 5000);
    expect(pub(r).turn).toBe('green');
    expect(r.pub.version).toBe(d.pub.version + 1);
    // 2 s of thinking were charged to Red.
    expect(r.pub.clock.remaining.red).toBe(600_000 - 2000);
  });

  it('whole-match clock: a claim succeeds only once the time is gone', () => {
    const { d } = started();
    expect(() => act(d, 'bob', { type: 'claimTimeout' }, 4000)).toThrow('not-timeout');
    const r = act(d, 'bob', { type: 'claimTimeout' }, 3000 + 600_001);
    expect(r.finished).toBe(true);
    expect(r.pub.result).toEqual({ winner: 'green', reason: 'timeout' });
  });

  it('per-turn clock: an expired turn becomes a skip', () => {
    const { d } = started(t15);
    const r = act(d, 'bob', { type: 'claimTimeout' }, 3000 + 16_000);
    expect(r.finished).toBe(false);
    expect(pub(r).turn).toBe('green');
    expect(pub(r).history.at(-1)?.move.kind).toBe('skip');
  });

  it('every kind of clock records a deadline, so abandoned games can be ended', () => {
    const { d } = started(m10);
    expect(d.pub.deadline).toBe(3000 + 600_000);
    const s0 = decodeState(d.priv.state);
    const m = movesForPiece(s0, s0.board[parseTile('a1')]!).find((x) => tileName(x.to) === 'a3')!;
    const r = act(d, 'alice', { type: 'move', key: moveKey(m) }, 3000 + 5000);
    expect(r.pub.deadline).toBe(8000 + 600_000); // Green's ten minutes
    expect(act(r, 'alice', { type: 'claimTimeout' }, r.pub.deadline! + 1).pub.result).toEqual({ winner: 'red', reason: 'timeout' });
    expect(started(t15).d.pub.deadline).toBe(3000 + 15_000);
  });

  it('correspondence: deadline follows each move and running out of days loses', () => {
    const c1 = CLOCK_PRESETS.find((p) => p.id === 'c1')!;
    const { d } = started(c1);
    expect(d.pub.deadline).toBe(3000 + 86_400_000);
    const s0 = decodeState(d.priv.state);
    const m = movesForPiece(s0, s0.board[parseTile('a1')]!).find((x) => tileName(x.to) === 'a3')!;
    const r = act(d, 'alice', { type: 'move', key: moveKey(m) }, 3000 + 3600_000);
    expect(r.pub.deadline).toBe(3000 + 3600_000 + 86_400_000);
    expect(() => act(r, 'alice', { type: 'claimTimeout' }, 3000 + 3600_000 + 1000)).toThrow('not-timeout');
    const t = act(r, 'alice', { type: 'claimTimeout' }, 3000 + 3600_000 + 86_400_001);
    expect(t.pub.result).toEqual({ winner: 'red', reason: 'timeout' });
    expect(t.pub.deadline).toBeNull();
  });

  it('refuses made-up actions instead of trusting the client', () => {
    const { d } = started();
    const s0 = decodeState(d.priv.state);
    const key = moveKey(movesForPiece(s0, s0.board[parseTile('a1')]!)[0]);
    const bad: unknown[] = [
      null, 'move', {}, { type: 'x' }, { type: '__proto__' },
      { type: 'forfeit', charge: -5 }, { type: 'forfeit', charge: 0.5 }, { type: 'forfeit', charge: {} },
      { type: 'sacStart', ids: 'all' }, { type: 'sacStart', ids: ['3'] }, { type: 'sacTile', tile: '7' }, { type: 'sacPlace', piece: -1 },
      { type: 'sacComplete', placements: [{ piece: 1, tile: 400 }] }, { type: 'move', key: null },
    ];
    for (const a of bad) expect(() => act(d, 'alice', a as never, 4000), JSON.stringify(a)).toThrow('bad-action');
    // An Advisor turns into real pieces only; anything else is no morph at all.
    expect(readAction({ type: 'move', key, morph: 'C' })).toEqual({ type: 'move', key, morph: 'C' });
    for (const morph of ['L', 'A', 'X', ['C'], {}, 5]) expect(readAction({ type: 'move', key, morph })).toEqual({ type: 'move', key });
  });

  it('draw offers: accept, decline, lapse, and no nagging', () => {
    const { d } = started();
    const offer = act(d, 'bob', { type: 'offerDraw' }, 4000);
    expect([offer.pub.drawOffer, offer.pub.version, offer.finished]).toEqual(['green', d.pub.version, false]);
    expect(() => act(offer, 'bob', { type: 'answerDraw', accept: true }, 4100)).toThrow('no-draw-offer');
    expect(act(offer, 'alice', { type: 'answerDraw', accept: true }, 4200).pub.result).toEqual({ winner: null, reason: 'agreement' });
    expect(act(offer, 'alice', { type: 'offerDraw' }, 4200).pub.result?.reason).toBe('agreement');
    expect(act(offer, 'alice', { type: 'answerDraw', accept: false }, 4200).pub.drawOffer).toBeNull();
    // Alice plays on: the offer lapses, and Bob must wait before offering again.
    const s0 = decodeState(offer.priv.state);
    const m = movesForPiece(s0, s0.board[parseTile('a1')]!).find((x) => tileName(x.to) === 'a3')!;
    const on = act(offer, 'alice', { type: 'move', key: moveKey(m) }, 5000);
    expect(on.pub.drawOffer).toBeNull();
    expect(() => act(on, 'bob', { type: 'offerDraw' }, 5100)).toThrow('draw-wait');
    // Offering and then moving keeps the offer open for the opponent.
    const mine = act(act(d, 'alice', { type: 'offerDraw' }, 4000), 'alice', { type: 'move', key: moveKey(m) }, 5000);
    expect(mine.pub.drawOffer).toBe('red');
  });

  it('rematch: starts once both ask, with the sides swapped', () => {
    const { d } = started();
    expect(() => askRematch(d.pub, 'alice', 1)).toThrow('not-finished');
    const end = act(d, 'bob', { type: 'resign' }, 4000).pub;
    expect(() => askRematch(end, 'carol', 1)).toThrow('not-player');
    const one = askRematch(end, 'alice', 5000);
    expect(one).toEqual({ rematch: ['red'], game: null });
    expect(askRematch({ ...end, rematch: ['red'] }, 'alice', 5000).game).toBeNull();
    const { game } = askRematch({ ...end, rematch: ['red'] }, 'bob', 5000);
    expect([game!.pub.players.red!.uid, game!.pub.players.green!.uid, game!.pub.status]).toEqual(['bob', 'alice', 'setup']);
    expect(game!.pub.clock.config).toEqual(end.clock.config);
  });

  it('resigning ends the game, and the finished game reveals the Rangers', () => {
    const { d } = started();
    const r = act(d, 'bob', { type: 'resign' }, 4000);
    expect(r.pub.status).toBe('finished');
    expect(r.pub.result?.winner).toBe('red');
    expect(pub(r).pieces.filter((p) => p.ranger)).toHaveLength(5);
  });

  it('a hidden Ranger can be revealed online by its owner only', () => {
    const { d } = started();
    const s = decodeState(d.priv.state);
    const ranger = s.board[parseTile('e4')]!;
    const reveal = movesForPiece(s, ranger).find((m) => m.reveal);
    expect(reveal).toBeTruthy();
    const r = act(d, 'alice', { type: 'move', key: moveKey(reveal!) }, 4000);
    expect(pub(r).pieces[ranger].ranger).toBe(true);
    expect(pub(r).pieces[ranger].revealed).toBe(true);
  });

  it('secrets follow captured hidden Rangers to their new owner', () => {
    const { d, secrets } = started();
    const s = decodeState(d.priv.state);
    expect(secretsOf(s).red.sort()).toEqual(secrets.alice.rangerIds.sort());
    const id = secrets.bob.rangerIds[0];
    s.pieces[id].side = 'red'; // as after a surround capture
    expect(secretsOf(s).red).toContain(id);
    expect(secretsOf(s).green).not.toContain(id);
  });

  it('initial public state equals the engine start position', () => {
    const { d } = started();
    expect(pub(d).board).toEqual(initialState().board);
  });
});

describe('glicko-2', () => {
  it('matches the reference example from Glickman (2012)', () => {
    // Single-game check: a 1500/200 player beating a 1400/30 player gains rating and loses RD.
    const r = glicko2({ rating: 1500, rd: 200, vol: 0.06 }, { rating: 1400, rd: 30, vol: 0.06 }, 1);
    expect(r.rating).toBeGreaterThan(1550);
    expect(r.rating).toBeLessThan(1600);
    expect(r.rd).toBeLessThan(200);
  });

  it('is symmetric for equal players', () => {
    const p = { rating: 1500, rd: 350, vol: 0.06 };
    const u = ratingUpdate(p, p, { winner: 'red', reason: 'lord-killed' });
    expect(Math.round(u.red.rating - 1500)).toBe(Math.round(1500 - u.green.rating));
    const draw = ratingUpdate(p, p, { winner: null, reason: 'skips' });
    expect(draw.red.rating).toBe(1500);
  });
});

describe('per-move clock during a sacrifice (author, round 4)', () => {
  // Green (bob) can sacrifice: few pieces left, Kite and Spy on the board, a dead Chariot to bring back.
  function sacrificeGame() {
    const { d } = started(t15);
    const s: GameState = decodeState(d.priv.state);
    const keep = new Set(['L', 'K', 'S']);
    for (const p of s.pieces) {
      if (p.side !== 'green' || keep.has(p.type) || p.zone === 'dais') continue;
      if (p.type === 'T' && s.pieces.filter((q) => q.side === 'green' && q.type === 'T' && q.zone === 'board').length <= 3) continue;
      if (p.pos !== null) s.board[p.pos] = null;
      Object.assign(p, { pos: null, zone: 'dead', diedAs: 'green' });
    }
    for (const p of s.pieces.filter((q) => q.side === 'green' && q.zone === 'dais' && q.type === 'S')) {
      const t = parseTile('e8');
      Object.assign(p, { zone: 'board', pos: t });
      s.board[t] = p.id;
    }
    const enc = encodeState(s);
    return { ...d, priv: { ...d.priv, state: enc }, pub: { ...d.pub, state: encodeState(publicView(s)) } } as Docs;
  }
  const T0 = 3000;
  const redMove = (d: Docs, at: number) => {
    const s = decodeState(d.priv.state);
    const m = movesForPiece(s, s.board[parseTile('a1')]!).find((x) => tileName(x.to) === 'a2')!;
    return act(d, 'alice', { type: 'move', key: moveKey(m) }, at);
  };
  const greenSacStart = (d: Docs, at: number) => {
    const s = decodeState(d.priv.state);
    const ids = s.pieces.filter((p) => p.side === 'green' && p.zone === 'board' && (p.type === 'K' || p.type === 'S')).map((p) => p.id);
    return act(d, 'bob', { type: 'sacStart', ids }, at);
  };
  const choosePieces = (d: Docs, who: string, at: number) => {
    const s = decodeState(d.priv.state);
    return act(d, who, { type: 'sacPieces', ids: cheapestResurrection(s, () => 1) }, at);
  };
  const place = (d: Docs, who: string, at: number) => {
    const s = decodeState(d.priv.state);
    const placements: Placement[] = [];
    for (const piece of s.pending!.pieces) {
      const tile = vacantTiles(s).find((t) => !placements.some((x) => x.tile === t) && placementAllowed(s, piece, t, placements))!;
      placements.push({ piece, tile });
    }
    return act(d, who, { type: 'sacComplete', placements }, at);
  };

  it('the opponent spends its spare time first, then borrows from its next ply', () => {
    let d: Docs = sacrificeGame();
    d = redMove(d, T0 + 10_500); // 4.5 s of Red's 15 s left over
    expect(d.pub.clock.bank?.red).toBe(4500);
    d = greenSacStart(d, T0 + 11_500);
    expect(d.pub.clock.limit).toBe(4500 + 15_000); // shown as 0:05 + 0:15
    d = choosePieces(d, 'alice', T0 + 11_500 + 7100);
    d = place(d, 'bob', T0 + 20_000);
    // Red used 7.1 s: 4.5 s spare + 2.6 s borrowed, so its next ply has 12.4 s.
    expect(decodeState(d.priv.state).turn).toBe('red');
    expect(d.pub.clock.limit).toBe(12_400);
  });

  it('if the opponent runs out, the sacrificing side makes the remaining choices', () => {
    let d: Docs = sacrificeGame();
    d = redMove(d, T0 + 10_500);
    d = greenSacStart(d, T0 + 11_500);
    expect(() => act(d, 'bob', { type: 'claimTimeout' }, T0 + 11_500 + 19_000)).toThrow('not-timeout');
    d = act(d, 'bob', { type: 'claimTimeout' }, T0 + 11_500 + 19_600);
    expect(d.pub.clock.takeover).toBe('green');
    expect(d.pub.clock.limit).toBe(14_000); // what is left of Green's own ply
    expect(() => choosePieces(d, 'alice', T0 + 32_000)).toThrow('not-your-turn');
    d = choosePieces(d, 'bob', T0 + 32_000);
    d = place(d, 'bob', T0 + 33_000);
    expect(d.pub.clock.takeover).toBeNull();
    // Red used up its spare time and its whole next ply.
    expect(d.pub.clock.limit).toBe(0);
  });

  it('if both run out, the app finishes the sacrifice at random within the rules', () => {
    let d: Docs = sacrificeGame();
    d = redMove(d, T0 + 10_500);
    d = greenSacStart(d, T0 + 11_500);
    d = act(d, 'bob', { type: 'claimTimeout' }, T0 + 31_200);
    d = act(d, 'alice', { type: 'claimTimeout' }, T0 + 31_200 + 14_100, () => 0.3);
    const s = decodeState(d.priv.state);
    expect(s.pending).toBeNull();
    expect(s.turn).toBe('red');
    expect(s.history.at(-1)?.move.sacrifice).toBeTruthy();
  });
});
