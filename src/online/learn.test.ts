import { describe, expect, it } from 'vitest';
import { DEFAULT_WEIGHTS, applyMove, evaluate, initialState, legalMoves, resign, type GameState, type Weights } from '../engine';
import { LEARN_FROM, cleanTrial, cleanUpgrades, cleanWeights, freshAi, infoOf, judge, nudge, playPair, reserve, samplesOf, study, suggest, tune, type Candidate } from './learn';

const random = (seed: number) => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

/** A quick random game that the side with more material by `truth` wins. */
function game(seed: number, truth: Weights): GameState {
  const rand = random(seed);
  let s = initialState();
  while (!s.result && s.ply < 60) {
    const ms = legalMoves(s).filter((m) => m.kind !== 'skip' && !m.kills.some((t) => s.pieces[s.board[t]!]?.type === 'L'));
    const kills = ms.filter((m) => m.kills.length);
    const from = kills.length && rand() < 0.5 ? kills : ms;
    const next = applyMove(s, from[Math.floor(rand() * from.length)]).state;
    if (next.result) break;
    s = next;
  }
  return resign(s, evaluate(s, 'red', undefined, truth) > 0 ? 'green' : 'red');
}

const candidate = (games: number, points: number): Candidate => ({ weights: DEFAULT_WEIGHTS, source: 'random', games, points });

describe('the computer never plays itself more than people have played', () => {
  it('whatever the numbers of games, the limits and the crashes', () => {
    const rand = random(4);
    let ai = freshAi();
    let logged = 0;
    for (let night = 0; night < 3000; night++) {
      logged += Math.floor(rand() * rand() * 30);
      const allowed = reserve(ai, logged, 60);
      expect(allowed % 2).toBe(0);
      ai = { ...ai, selfPlayed: ai.selfPlayed + allowed }; // stored before playing
      expect(ai.selfPlayed).toBeLessThanOrEqual(logged);
      // Sometimes the session crashes, sometimes it runs out of time and gives games back.
      if (rand() < 0.8) ai = { ...ai, selfPlayed: ai.selfPlayed - 2 * Math.floor((rand() * allowed) / 2) };
      expect(ai.selfPlayed).toBeLessThanOrEqual(logged);
    }
  });

  it('plays nothing without logged games, and never more than it was allowed', () => {
    expect(reserve(freshAi(), 0, 60)).toBe(0);
    expect(reserve(freshAi(), 1, 60)).toBe(0);
    expect(reserve({ selfPlayed: 10 }, 7, 60)).toBe(0); // games deleted since
    const r = study(freshAi(), [], 6, random(1), () => false, 40);
    expect(r.games).toBe(6);
    expect(r.ai.candidate).toMatchObject({ source: 'random', games: 6 });
    expect(study(freshAi(), [], 3, random(1), () => false, 40).games).toBe(2);
    expect(study(freshAi(), [], 6, random(1), () => true, 40).games).toBe(0);
  }, 60_000);
});

describe('learning', () => {
  it('finds numbers that explain who won better than before', () => {
    const truth: Weights = { ...DEFAULT_WEIGHTS, pieces: { ...DEFAULT_WEIGHTS.pieces, C: 14, H: 3 } };
    const games = Array.from({ length: 200 }, (_, i) => game(i + 1, truth));
    const { samples, games: n } = samplesOf(games, 2500);
    expect(n).toBeGreaterThan(150);
    const w = tune(DEFAULT_WEIGHTS, samples, n);
    expect(w.pieces.C).toBeGreaterThan(DEFAULT_WEIGHTS.pieces.C);
    expect(w.pieces.C / w.pieces.H).toBeGreaterThan(DEFAULT_WEIGHTS.pieces.C / DEFAULT_WEIGHTS.pieces.H);
    expect(suggest(freshAi(), games, random(2)).source).toBe('games');
    expect(suggest(freshAi(), games.slice(0, LEARN_FROM - 1), random(2)).source).toBe('random'); // too few to follow
  }, 60_000);

  it('learns nothing from very short games or losses on time', () => {
    const s = initialState();
    const long = game(3, DEFAULT_WEIGHTS);
    expect(samplesOf([resign(s, 'red'), { ...long, result: { winner: 'red', reason: 'timeout' } }]).games).toBe(0);
    expect(samplesOf([long]).games).toBe(1);
  });

  it('accepts a new version only on clear evidence', () => {
    expect(judge(candidate(38, 38))).toBe('more');
    expect(judge(candidate(16, 4))).toBe('reject');
    expect(judge(candidate(40, 20))).toBe('reject');
    expect(judge(candidate(40, 23))).toBe('more');
    expect(judge(candidate(40, 27))).toBe('accept');
    expect(judge(candidate(42, 30))).toBe('more');
    expect(judge(candidate(240, 126))).toBe('reject');
  });

  it('writes down every new version, and what came of the others', () => {
    // One pair short of the first look: whatever these two games bring, the verdict is certain.
    const start = { ...freshAi(), logged: 120, selfPlayed: 70, tried: 2 };
    const up = study({ ...start, candidate: { ...candidate(38, 34), source: 'games' as const } }, [], 2, random(5), () => false, 40).ai;
    expect(up.version).toBe(2);
    expect(up.upgrades).toHaveLength(1);
    expect(up.upgrades[0]).toMatchObject({ version: 2, logged: 120, selfPlayed: 72, games: 40, source: 'games' });
    expect(up.upgrades[0].points).toBeGreaterThanOrEqual(34);
    expect(infoOf(up, 121, 130)).toMatchObject({ version: 2, logged: 121, played: 130, trial: null, rejected: 2 });
    const down = study({ ...up, candidate: candidate(38, 14) }, [], 2, random(5), () => false, 40).ai;
    expect(down.upgrades).toEqual(up.upgrades);
    expect(infoOf(down, 121, 130)).toMatchObject({ version: 2, rejected: 3 });
    expect(infoOf({ ...up, candidate: candidate(12, 7) }, 1, 1).trial).toEqual({ games: 12, points: 7 });
  }, 60_000);

  it('the app shows only a sound history', () => {
    const u = { version: 2, at: 1, logged: 120, selfPlayed: 72, games: 40, points: 28, source: 'games' };
    expect(cleanUpgrades([u, null, 5, {}, { ...u, games: 0 }, { ...u, points: 'x' }])).toEqual([u]);
    for (const x of [undefined, null, 'x', {}]) expect([cleanUpgrades(x), cleanTrial(x)]).toEqual([[], null]);
    expect(cleanTrial({ games: 0, points: 0 })).toBeNull();
  });

  it('a much better player wins the match, so matches do tell', () => {
    const silly: Weights = { ...DEFAULT_WEIGHTS, pieces: { ...DEFAULT_WEIGHTS.pieces, C: 0.1, M: 0.1, E: 0.1, G: 0.1, H: 0.1, K: 0.1, T: 9 } };
    let points = 0;
    for (let i = 0; i < 6; i++) points += playPair(DEFAULT_WEIGHTS, silly, random(i + 1), 150);
    expect(points).toBeGreaterThan(8); // of 12
  }, 60_000);

  it('keeps every number within reason', () => {
    expect(cleanWeights(null)).toEqual(DEFAULT_WEIGHTS);
    expect(cleanWeights({ pieces: { C: 1e9, H: 'x', G: NaN }, dais: 5, near: -1 })).toEqual({
      ...DEFAULT_WEIGHTS, dais: 1, near: 0.05, pieces: { ...DEFAULT_WEIGHTS.pieces, C: 16 },
    });
    const rand = random(9);
    let w = DEFAULT_WEIGHTS;
    for (let i = 0; i < 200; i++) w = nudge(w, rand);
    expect(cleanWeights(w)).toEqual(w);
  });
});
