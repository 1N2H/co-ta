// Errors the app runs into on players' devices: one document per fault with a counter,
// listed for admins in the lobby. No names, no account, no address.

import { createHash } from 'node:crypto';
import { FieldValue } from 'firebase-admin/firestore';
import { onCall, onRequest, type CallableRequest } from 'firebase-functions/v2/https';
import { cleanCrash, sameFault } from '../../src/online/crash';
import { dayKey } from '../../src/online/community';
import type { UserProfile } from '../../src/online/protocol';
import { GameError } from '../../src/online/server';
import { db, guard, idOf, perHour, uidOf, users } from './common';

const errors = db.collection('errors');
/** New faults kept per day: far more than a healthy app has, and a limit for nonsense. */
const NEW_PER_DAY = 100;
const allowed = perHour(30);

export const reportError = onRequest({ cors: true, maxInstances: 2 }, async (req, res) => {
  const crash = req.method === 'POST' ? cleanCrash(req.body) : null;
  if (!crash) return void res.status(400).json({ error: 'bad-request' });
  if (!allowed(req.ip, 1)) return void res.status(429).json({ error: 'too-many' });
  const now = Date.now();
  const ref = errors.doc(createHash('sha256').update(sameFault(crash)).digest('hex').slice(0, 24));
  const day = db.collection('errorUsage').doc(dayKey(now));
  await db.runTransaction(async (tx) => {
    const [old, used] = await Promise.all([tx.get(ref), tx.get(day)]);
    if (old.exists) return void tx.update(ref, { count: FieldValue.increment(1), last: now, agent: crash.agent });
    if (((used.data()?.n as number | undefined) ?? 0) >= NEW_PER_DAY) return;
    tx.set(ref, { ...crash, count: 1, first: now, last: now });
    tx.set(day, { n: FieldValue.increment(1) }, { merge: true });
  });
  res.json({ ok: true });
});

async function admin(req: CallableRequest) {
  const me = (await users.doc(uidOf(req)).get()).data() as (UserProfile & { role?: string }) | undefined;
  if (me?.role !== 'admin') throw new GameError('not-admin');
}

export const listErrors = onCall(async (req) =>
  guard(async () => {
    await admin(req);
    const snap = await errors.orderBy('last', 'desc').limit(50).get();
    return { errors: snap.docs.map((d) => ({ id: d.id, ...d.data() })) };
  }),
);

/** Dealt with: take it off the list (it comes back if it happens again). */
export const clearError = onCall(async (req) =>
  guard(async () => {
    await admin(req);
    await errors.doc(idOf(req.data?.id)).delete();
    return { ok: true };
  }),
);
