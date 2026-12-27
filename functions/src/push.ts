// Sends notifications to players' devices through Firebase Cloud Messaging.
import { createHash } from 'node:crypto';
import { getMessaging } from 'firebase-admin/messaging';
import { onCall } from 'firebase-functions/v2/https';
import { GameError } from '../../src/online/server';
import { pushData, type Notice, type PushLang } from '../../src/online/push';
import { db, guard, uidOf } from './common';

/** One document per device, named after its token: a device belongs to whoever signed in last. */
const devices = db.collection('pushDevices');
const MAX_DEVICES = 10;
const emulated = process.env.FUNCTIONS_EMULATOR === 'true';

interface Device {
  uid: string;
  token: string;
  lang: PushLang;
  at: number;
}

const GONE = ['messaging/registration-token-not-registered', 'messaging/invalid-registration-token', 'messaging/invalid-argument'];

/** Returns how many devices were reached. Never fails: a game must not suffer from a notification. */
export async function notify(notices: Notice[]): Promise<number> {
  try {
    const sent = await Promise.all(
      notices.map(async (n) => {
        const found = await devices.where('uid', '==', n.uid).limit(MAX_DEVICES).get();
        if (found.empty) return 0;
        const messages = found.docs.map((d) => {
          const { token, lang } = d.data() as Device;
          return { token, data: { ...pushData(n, lang) }, webpush: { headers: { Urgency: 'high', TTL: '86400' } } };
        });
        if (emulated) {
          // There is no emulator for messages: keep them where the tests can look.
          await Promise.all(messages.map((m) => db.collection('pushLog').add({ uid: n.uid, kind: n.kind, at: Date.now(), ...m.data })));
          return messages.length;
        }
        const res = await getMessaging().sendEach(messages);
        await Promise.all(
          res.responses.map((r, i) => {
            if (r.success) return;
            if (GONE.includes(r.error?.code ?? '')) return found.docs[i].ref.delete();
            console.error('push failed', r.error?.code, r.error?.message);
          }),
        );
        return res.successCount;
      }),
    );
    return sent.reduce((a, b) => a + b, 0);
  } catch (e) {
    console.error('push failed', e);
    return 0;
  }
}

/** Turn notifications on or off for one device. */
export const savePush = onCall(async (req) =>
  guard(async () => {
    const uid = uidOf(req);
    const token = req.data?.token;
    if (typeof token !== 'string' || !/^[\w:-]{20,1000}$/.test(token)) throw new GameError('bad-token');
    const ref = devices.doc(createHash('sha256').update(token).digest('hex'));
    if (!req.data?.on) {
      await ref.delete();
      return { ok: true };
    }
    const lang: PushLang = req.data?.lang === 'en' ? 'en' : 'vi';
    const mine = await devices.where('uid', '==', uid).get();
    // Too many: the ones that have been quiet the longest go.
    const extra = mine.docs
      .filter((d) => d.id !== ref.id)
      .sort((a, b) => (b.data() as Device).at - (a.data() as Device).at)
      .slice(MAX_DEVICES - 1);
    await Promise.all(extra.map((d) => d.ref.delete()));
    await ref.set({ uid, token, lang, at: Date.now() } satisfies Device);
    if (!req.data?.first) return { ok: true };
    // The first one says that it works, and shows that it does.
    return { ok: true, sent: await notifyDevice(token, lang) };
  }),
);

async function notifyDevice(token: string, lang: PushLang): Promise<boolean> {
  if (emulated) return true;
  try {
    await getMessaging().send({ token, data: { ...pushData({ uid: '', kind: 'on' }, lang) }, webpush: { headers: { Urgency: 'high', TTL: '600' } } });
    return true;
  } catch (e) {
    console.error('push failed', e);
    return false;
  }
}

/** May this server send at all? Asked without sending: a made-up device is refused only after the server's own rights are checked. */
let able: Promise<string> | null = null;
export const canPush = (): Promise<string> =>
  (able ??= emulated
    ? Promise.resolve('emulated')
    : getMessaging()
        .send({ token: 'nobody', data: {} }, true)
        .then(
          () => 'yes',
          (e: { code?: string }) => (GONE.includes(e.code ?? '') ? 'yes' : (e.code ?? 'no')),
        ));
