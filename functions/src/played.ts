// Games people finish on their own devices (against the computer, or two people sharing it).
// The app reports each one when it ends: the moves, no names. Every one counts for the number
// on the main page; those that really follow the rules are kept for the computer to learn from.

import { FieldValue } from 'firebase-admin/firestore';
import { onRequest } from 'firebase-functions/v2/https';
import type { GameState } from '../../src/engine';
import { rangersOf } from '../../src/engine';
import { BATCH, checkReport, pack, unpack, type Report } from '../../src/online/logged';
import { newIds } from '../../src/online/played';
import { db, games } from './common';

const total = db.collection('stats').doc('played');
const seen = db.collection('playedGames');
const kept = db.collection('localGames');

export const countLocal = async (): Promise<number> => ((await total.get()).data()?.local as number | undefined) ?? 0;
export const countKept = async (): Promise<number> => (await kept.count().get()).data().count;

/** Up to `n` of the kept games, picked at random. */
export async function someLocalGames(n: number): Promise<GameState[]> {
  const at = Math.random();
  const after = await kept.where('pick', '>=', at).orderBy('pick').limit(n).get();
  const before = after.size < n ? await kept.where('pick', '<', at).orderBy('pick').limit(n - after.size).get() : null;
  return [...after.docs, ...(before?.docs ?? [])].map((d) => unpack(d.data().game as string));
}

/** Nobody finishes hundreds of games an hour: at most this many from one address (per server instance). */
const PER_HOUR = 200;
let hour = 0;
const from = new Map<string, number>();

export const countGames = onRequest({ cors: true, maxInstances: 2 }, async (req, res) => {
  // Versions of the app from before the computer learned from these games send `ids` only.
  const body = (req.method === 'POST' ? req.body : null) as { ids?: unknown; games?: unknown } | null | undefined;
  const reports = Array.isArray(body?.games) && body.games.length <= BATCH ? (body.games as (Report | null)[]) : null;
  const ids = newIds(reports ? reports.map((g) => g?.id) : body?.ids);
  if (!ids) return void res.status(400).json({ error: 'bad-request' });
  const now = Math.floor(Date.now() / 3600_000);
  if (now !== hour) {
    hour = now;
    from.clear();
  }
  const used = (from.get(req.ip ?? '') ?? 0) + ids.length;
  if (used > PER_HOUR) return void res.status(429).json({ error: 'too-many' });
  from.set(req.ip ?? '', used);

  const checked = new Map<string, string>();
  for (const g of reports ?? []) {
    const s = checkReport(g);
    if (s) checked.set(g!.id, pack(s, rangersOf(s)));
  }

  // Each id counts once, and is kept once, however often it is sent.
  const local = await db.runTransaction(async (tx) => {
    const [sum, ...docs] = await tx.getAll(total, ...ids.map((id) => seen.doc(id)), ...[...checked.keys()].map((id) => kept.doc(id)));
    const fresh = docs.slice(0, ids.length).filter((d) => !d.exists);
    for (const d of fresh) tx.create(d.ref, { at: FieldValue.serverTimestamp() });
    for (const d of docs.slice(ids.length)) if (!d.exists) tx.create(d.ref, { game: checked.get(d.id), pick: Math.random(), at: FieldValue.serverTimestamp() });
    if (fresh.length) tx.set(total, { local: FieldValue.increment(fresh.length) }, { merge: true });
    return ((sum.data()?.local as number | undefined) ?? 0) + fresh.length;
  });
  const online = (await games.where('status', '==', 'finished').count().get()).data().count;
  res.json({ played: online + local });
});
