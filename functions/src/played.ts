// The counter on the main page: how many games people have finished. Online games are in the
// database already; games against the computer and on one shared device are reported by the
// app when they end (a random game id only: no player, no moves).

import { FieldValue } from 'firebase-admin/firestore';
import { onRequest } from 'firebase-functions/v2/https';
import { newIds } from '../../src/online/played';
import { db, games } from './common';

const total = db.collection('stats').doc('played');
const seen = db.collection('playedGames');

export const countLocal = async (): Promise<number> => ((await total.get()).data()?.local as number | undefined) ?? 0;

/** Nobody finishes hundreds of games an hour: at most this many from one address (per server instance). */
const PER_HOUR = 200;
let hour = 0;
const from = new Map<string, number>();

export const countGames = onRequest({ cors: true, maxInstances: 2 }, async (req, res) => {
  const ids = req.method === 'POST' ? newIds((req.body as { ids?: unknown } | undefined)?.ids) : null;
  if (!ids) return void res.status(400).json({ error: 'bad-request' });
  const now = Math.floor(Date.now() / 3600_000);
  if (now !== hour) {
    hour = now;
    from.clear();
  }
  const used = (from.get(req.ip ?? '') ?? 0) + ids.length;
  if (used > PER_HOUR) return void res.status(429).json({ error: 'too-many' });
  from.set(req.ip ?? '', used);

  // Each id counts once, however often it is sent.
  const local = await db.runTransaction(async (tx) => {
    const [sum, ...docs] = await tx.getAll(total, ...ids.map((id) => seen.doc(id)));
    const fresh = docs.filter((d) => !d.exists);
    for (const d of fresh) tx.create(d.ref, { at: FieldValue.serverTimestamp() });
    if (fresh.length) tx.set(total, { local: FieldValue.increment(fresh.length) }, { merge: true });
    return ((sum.data()?.local as number | undefined) ?? 0) + fresh.length;
  });
  const online = (await games.where('status', '==', 'finished').count().get()).data().count;
  res.json({ played: online + local });
});
