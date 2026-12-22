// The computer opponent studies every night, on a budget: it may play against itself only
// as many games in total as people have finished online (see src/online/learn.ts).

import { FieldPath } from 'firebase-admin/firestore';
import { onCall, onRequest } from 'firebase-functions/v2/https';
import { onSchedule } from 'firebase-functions/v2/scheduler';
import type { GameState } from '../../src/engine';
import { cleanWeights, freshAi, reserve, study, type AiInfo, type AiState } from '../../src/online/learn';
import { decodeState, type PublicGame, type UserProfile } from '../../src/online/protocol';
import { GameError } from '../../src/online/server';
import { db, games, guard, uidOf, users } from './common';
import { countLocal } from './played';

const ref = db.collection('ai').doc('state');
const read = (d: FirebaseFirestore.DocumentSnapshot): AiState => (d.exists ? { ...freshAi(), ...(d.data() as AiState) } : freshAi());

const countLogged = async () => (await games.where('status', '==', 'finished').count().get()).data().count;

/** Up to 300 finished games, from a random place in the collection. */
async function someGames(): Promise<GameState[]> {
  const finished = games.where('status', '==', 'finished').orderBy(FieldPath.documentId());
  const after = await finished.startAt(games.doc().id).limit(300).get();
  const before = after.size < 300 ? await finished.limit(300 - after.size).get() : null;
  const docs = new Map([...after.docs, ...(before?.docs ?? [])].map((d) => [d.id, d]));
  return [...docs.values()].map((d) => decodeState((d.data() as PublicGame).state));
}

async function learn(maxGames: number, maxMs: number, nodes?: number) {
  const until = Date.now() + maxMs;
  const logged = await countLogged();
  // Reserve the games first: whatever happens later, the total cannot pass the logged games.
  const { ai, allowed } = await db.runTransaction(async (tx) => {
    const ai = read(await tx.get(ref));
    const allowed = reserve(ai, logged, maxGames);
    tx.set(ref, { ...ai, logged, selfPlayed: ai.selfPlayed + allowed, updatedAt: Date.now() });
    return { ai, allowed };
  });
  if (allowed === 0) return { logged, selfPlayed: ai.selfPlayed, played: 0, version: ai.version };
  const r = study(ai, await someGames(), allowed, Math.random, () => Date.now() > until, nodes);
  const selfPlayed = await db.runTransaction(async (tx) => {
    const now = read(await tx.get(ref));
    const selfPlayed = now.selfPlayed - (allowed - r.games); // give back what was not played
    tx.set(ref, { ...r.ai, logged, selfPlayed, updatedAt: Date.now() });
    return selfPlayed;
  });
  return { logged, selfPlayed, played: r.games, version: r.ai.version };
}

export const learnNightly = onSchedule({ schedule: 'every day 03:20', timeZone: 'Asia/Ho_Chi_Minh', timeoutSeconds: 900, memory: '1GiB', maxInstances: 1, retryCount: 0 }, async () => {
  console.log('study session', await learn(60, 13 * 60_000));
});

/** Admins can start a short session (also used by the emulator tests). */
export const learnNow = onCall({ timeoutSeconds: 300, memory: '1GiB', maxInstances: 1 }, async (req) =>
  guard(async () => {
    const me = (await users.doc(uidOf(req)).get()).data() as (UserProfile & { role?: string }) | undefined;
    if (me?.role !== 'admin') throw new GameError('not-admin');
    const n = Number(req.data?.nodes);
    return learn(20, 4 * 60_000, Number.isInteger(n) && n > 0 ? n : undefined);
  }),
);

let cached: { at: number; info: AiInfo } | null = null;

/** Public: what the computer has learned, and how many games are behind it. */
export const aiInfo = onRequest({ cors: true, maxInstances: 2 }, async (_req, res) => {
  if (!cached || Date.now() - cached.at > 60_000) {
    const [snap, logged, local] = await Promise.all([ref.get(), countLogged(), countLocal()]);
    const ai = read(snap);
    cached = { at: Date.now(), info: { version: ai.version, weights: cleanWeights(ai.weights), logged, selfPlayed: ai.selfPlayed, played: logged + local } };
  }
  res.set('Cache-Control', 'public, max-age=60').json(cached.info);
});
