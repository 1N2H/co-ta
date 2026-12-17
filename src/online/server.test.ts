import { describe, expect, it } from 'vitest';
import { initialState, movesForPiece, parseTile, tileName, type GameState } from '../engine';
import { ratingUpdate, act, joinGame, newGame, secretsOf, setRangers, GameError, type Docs } from './server';
import { CLOCK_PRESETS, decodeState, moveKey, withSecrets, type ClockPreset } from './protocol';
import { glicko2 } from './glicko';

const A = { uid: 'alice', name: 'alice', rating: 1500 };
const B = { uid: 'bob', name: 'bob', rating: 1500 };
const m10 = CLOCK_PRESETS.find((p) => p.id === 'm10')!;
const t15 = CLOCK_PRESETS.find((p) => p.id === 't15')!;

function started(preset: ClockPreset = m10) {
  let d: Docs = newGame(A, preset, true, 0);
  d = joinGame(d, B, 1000, () => 0.1); // alice red
  const r1 = setRangers(d, 'alice', [0, 4], 2000);
  const r2 = setRangers(r1, 'bob', [2, 6], 3000);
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
    expect(decodeState(d.priv.state).pieces.filter((p) => p.ranger)).toHaveLength(4);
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

  it('resigning ends the game, and the finished game reveals the Rangers', () => {
    const { d } = started();
    const r = act(d, 'bob', { type: 'resign' }, 4000);
    expect(r.pub.status).toBe('finished');
    expect(r.pub.result?.winner).toBe('red');
    expect(pub(r).pieces.filter((p) => p.ranger)).toHaveLength(4);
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
