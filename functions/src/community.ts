// Community Cloud Functions: friends, fans, private messages, challenges, reports, news.
// Daily allowances (Regular tier) are enforced here, per Vietnam calendar day.

import { FieldValue, type Transaction } from 'firebase-admin/firestore';
import { onCall } from 'firebase-functions/v2/https';
import {
  LIMITS,
  MAX_COMMENT,
  MAX_MESSAGE,
  MAX_NICKNAME,
  NEWS_SECTIONS,
  REPORT_REASONS,
  chatIdOf,
  checkText,
  dayKey,
  emptyUsage,
  isStaff,
  spend,
  spendChat,
  tierOf,
  type Usage,
} from '../../src/online/community';
import { presetById, type UserProfile } from '../../src/online/protocol';
import { GameError, joinGame, newGame } from '../../src/online/server';
import { notify } from './push';
import type { Notice } from '../../src/online/push';
import { db, guard, idOf, info, member, profile, saveGame, games, uidOf, users } from './common';

type Profile = UserProfile & { role?: string; tier?: string };

const requests = db.collection('friendRequests');
const chats = db.collection('chats');
const challenges = db.collection('challenges');
const reports = db.collection('reports');
const news = db.collection('news');

const usageRef = (uid: string, now: number) => users.doc(uid).collection('usage').doc(dayKey(now));

async function usage(tx: Transaction, uid: string, now: number): Promise<Usage> {
  const snap = await tx.get(usageRef(uid, now));
  return snap.exists ? { ...emptyUsage(), ...(snap.data() as Usage) } : emptyUsage();
}

const str = (v: unknown) => String(v ?? '').trim();

function text(v: unknown, max: number): string {
  const t = str(v);
  const err = checkText(t, max);
  if (err) throw new GameError(`text-${err}`);
  return t;
}

async function anyone(tx: Transaction, me: string, uid: string): Promise<Profile> {
  if (!uid || uid === me) throw new GameError('bad-user');
  return (await profile(tx, uid)) as Profile;
}

/** Another player with an account. */
async function other(tx: Transaction, me: string, uid: string): Promise<Profile> {
  const them = await anyone(tx, me, uid);
  if (them.guest) throw new GameError('members-only');
  return them;
}

const blockedRef = (owner: string, other: string) => users.doc(owner).collection('blocked').doc(other);

/** Nobody can befriend, follow, message or challenge across a block (either direction). */
async function assertNotBlocked(tx: Transaction, me: string, them: string) {
  const [theyBlocked, iBlocked] = await Promise.all([tx.get(blockedRef(them, me)), tx.get(blockedRef(me, them))]);
  if (theyBlocked.exists) throw new GameError('blocked');
  if (iBlocked.exists) throw new GameError('you-blocked');
}

// ---------------------------------------------------------------------------
// Friends: add (request + accept), remove, nickname — 1 action a day (Regular)
// ---------------------------------------------------------------------------

export const friendRequest = onCall(async (req) =>
  guard(async () => {
    const me = uidOf(req);
    const to = idOf(req.data?.to);
    return db.runTransaction(async (tx) => {
      const now = Date.now();
      const mine = (await member(tx, me)) as Profile;
      const them = await other(tx, me, to);
      await assertNotBlocked(tx, me, to);
      const [friend, mineReq, theirs, u] = await Promise.all([
        tx.get(users.doc(me).collection('friends').doc(to)),
        tx.get(requests.doc(`${me}_${to}`)),
        tx.get(requests.doc(`${to}_${me}`)),
        usage(tx, me, now),
      ]);
      if (friend.exists) throw new GameError('already-friends');
      if (mineReq.exists) throw new GameError('already-requested');
      tx.set(usageRef(me, now), spend(u, 'friend', tierOf(mine)));
      if (theirs.exists) {
        // They already asked us: this completes the friendship.
        tx.set(users.doc(me).collection('friends').doc(to), { uid: to, name: them.username, since: now });
        tx.set(users.doc(to).collection('friends').doc(me), { uid: me, name: mine.username, since: now });
        tx.delete(theirs.ref);
        return { friends: true };
      }
      tx.set(mineReq.ref, { from: me, fromName: mine.username, to, toName: them.username, createdAt: now });
      return { requested: true };
    });
  }),
);

export const answerFriend = onCall(async (req) =>
  guard(async () => {
    const me = uidOf(req);
    const from = idOf(req.data?.from);
    const accept = !!req.data?.accept;
    await db.runTransaction(async (tx) => {
      const r = await tx.get(requests.doc(`${from}_${me}`));
      if (!r.exists) throw new GameError('no-request');
      if (accept) {
        const now = Date.now();
        const [mine, them] = await Promise.all([member(tx, me), member(tx, from)]);
        tx.set(users.doc(me).collection('friends').doc(from), { uid: from, name: them.username, since: now });
        tx.set(users.doc(from).collection('friends').doc(me), { uid: me, name: mine.username, since: now });
      }
      tx.delete(r.ref);
    });
    return { ok: true };
  }),
);

export const removeFriend = onCall(async (req) =>
  guard(async () => {
    const me = uidOf(req);
    const uid = idOf(req.data?.uid);
    await db.runTransaction(async (tx) => {
      const now = Date.now();
      const mine = (await member(tx, me)) as Profile;
      const [f, u] = await Promise.all([tx.get(users.doc(me).collection('friends').doc(uid)), usage(tx, me, now)]);
      if (!f.exists) throw new GameError('not-friends');
      tx.set(usageRef(me, now), spend(u, 'friend', tierOf(mine)));
      tx.delete(f.ref);
      tx.delete(users.doc(uid).collection('friends').doc(me));
    });
    return { ok: true };
  }),
);

/** Nickname for a friend or for someone you follow (counts as that kind of action). */
export const setNickname = onCall(async (req) =>
  guard(async () => {
    const me = uidOf(req);
    const uid = idOf(req.data?.uid);
    const kind = req.data?.kind === 'fan' ? 'fan' : 'friend';
    const nickname = str(req.data?.nickname) ? text(req.data?.nickname, MAX_NICKNAME) : '';
    await db.runTransaction(async (tx) => {
      const now = Date.now();
      const mine = (await member(tx, me)) as Profile;
      const ref = users.doc(me).collection(kind === 'fan' ? 'following' : 'friends').doc(uid);
      const [d, u] = await Promise.all([tx.get(ref), usage(tx, me, now)]);
      if (!d.exists) throw new GameError(kind === 'fan' ? 'not-following' : 'not-friends');
      tx.set(usageRef(me, now), spend(u, kind, tierOf(mine)));
      tx.update(ref, { nickname });
    });
    return { ok: true };
  }),
);

// ---------------------------------------------------------------------------
// Fans: follow, unfollow — 2 actions a day (Regular)
// ---------------------------------------------------------------------------

export const follow = onCall(async (req) =>
  guard(async () => {
    const me = uidOf(req);
    const uid = idOf(req.data?.uid);
    const on = req.data?.follow !== false;
    await db.runTransaction(async (tx) => {
      const now = Date.now();
      const mine = (await member(tx, me)) as Profile;
      const them = await other(tx, me, uid);
      if (on) await assertNotBlocked(tx, me, uid);
      const ref = users.doc(me).collection('following').doc(uid);
      const [d, u] = await Promise.all([tx.get(ref), usage(tx, me, now)]);
      if (on === d.exists) throw new GameError(on ? 'already-following' : 'not-following');
      tx.set(usageRef(me, now), spend(u, 'fan', tierOf(mine)));
      const fanRef = users.doc(uid).collection('fans').doc(me);
      if (on) {
        tx.set(ref, { uid, name: them.username, since: now });
        tx.set(fanRef, { uid: me, name: mine.username, since: now });
      } else {
        tx.delete(ref);
        tx.delete(fanRef);
      }
      tx.update(users.doc(uid), { fans: FieldValue.increment(on ? 1 : -1) });
      tx.update(users.doc(me), { followingCount: FieldValue.increment(on ? 1 : -1) });
    });
    return { ok: true };
  }),
);

// ---------------------------------------------------------------------------
// Private messages — chat with up to 5 accounts a day (Regular)
// ---------------------------------------------------------------------------

export const sendMessage = onCall(async (req) =>
  guard(async () => {
    const me = uidOf(req);
    const to = idOf(req.data?.to);
    const body = text(req.data?.text, MAX_MESSAGE);
    const id = chatIdOf(me, to);
    await db.runTransaction(async (tx) => {
      const now = Date.now();
      const mine = (await member(tx, me)) as Profile;
      const them = await other(tx, me, to);
      await assertNotBlocked(tx, me, to);
      const u = await usage(tx, me, now);
      tx.set(usageRef(me, now), spendChat(u, to, tierOf(mine)));
      tx.set(
        chats.doc(id),
        {
          members: [me, to].sort(),
          names: { [me]: mine.username, [to]: them.username },
          avatars: { [me]: mine.avatar ?? null, [to]: them.avatar ?? null },
          lastText: body.slice(0, 120),
          lastFrom: me,
          lastAt: now,
          unread: { [to]: FieldValue.increment(1), [me]: 0 },
        },
        { merge: true },
      );
      tx.set(chats.doc(id).collection('messages').doc(), { from: me, text: body, at: now });
    });
    return { chatId: id };
  }),
);

export const markChatRead = onCall(async (req) =>
  guard(async () => {
    const me = uidOf(req);
    const id = idOf(req.data?.chatId);
    const snap = await chats.doc(id).get();
    if (!snap.exists || !(snap.data()!.members as string[]).includes(me)) throw new GameError('no-chat');
    await chats.doc(id).update({ [`unread.${me}`]: 0 });
    return { ok: true };
  }),
);

// ---------------------------------------------------------------------------
// Challenges — rating changes count double; Regular: the game starts at once
// ---------------------------------------------------------------------------

export const challenge = onCall(async (req) =>
  guard(async () => {
    const me = uidOf(req);
    const to = idOf(req.data?.to);
    const presetId = str(req.data?.preset);
    if (!presetById(presetId)) throw new GameError('bad-preset');
    const ref = challenges.doc(`${me}_${to}`);
    const who = await db.runTransaction(async (tx) => {
      const mine = await member(tx, me);
      const them = await other(tx, me, to);
      await assertNotBlocked(tx, me, to);
      const prev = await tx.get(ref);
      if (prev.exists && prev.data()!.status === 'pending') throw new GameError('already-challenged');
      tx.set(ref, { from: me, fromName: mine.username, fromRating: Math.round(mine.rating), to, toName: them.username, preset: presetId, status: 'pending', createdAt: Date.now() });
      return mine.username;
    });
    await notify([{ uid: to, kind: 'challenge', who }]);
    return { id: ref.id };
  }),
);

export const answerChallenge = onCall(async (req) =>
  guard(async () => {
    const me = uidOf(req);
    const id = idOf(req.data?.id);
    const accept = !!req.data?.accept;
    const { told, ...answer } = await db.runTransaction(async (tx): Promise<{ ok?: true; gameId?: string; told?: Notice }> => {
      const snap = await tx.get(challenges.doc(id));
      const c = snap.data();
      if (!snap.exists || !c || c.status !== 'pending') throw new GameError('no-challenge');
      if (req.data?.cancel) {
        if (c.from !== me) throw new GameError('no-challenge');
        tx.update(snap.ref, { status: 'cancelled' });
        return { ok: true };
      }
      if (c.to !== me) throw new GameError('no-challenge');
      if (!accept) {
        tx.update(snap.ref, { status: 'declined' });
        return { ok: true };
      }
      const [host, guest] = await Promise.all([member(tx, c.from), member(tx, me)]);
      const now = Date.now();
      const g = newGame(info(c.from, host), presetById(c.preset)!, true, now);
      g.pub.challenge = true;
      const ref = games.doc();
      saveGame(tx, ref.id, joinGame(g, info(me, guest), now));
      tx.update(snap.ref, { status: 'accepted', gameId: ref.id });
      return { gameId: ref.id, told: { uid: c.from, kind: 'accepted', who: guest.username, gameId: ref.id } };
    });
    if (told) await notify([told]);
    return answer;
  }),
);

// ---------------------------------------------------------------------------
// Reports: reason, date and time of the behaviour, confirmed twice on the client
// ---------------------------------------------------------------------------

export const reportUser = onCall(async (req) =>
  guard(async () => {
    const me = uidOf(req);
    const uid = idOf(req.data?.uid);
    const reason = str(req.data?.reason);
    const when = Date.parse(str(req.data?.when));
    const note = str(req.data?.note).slice(0, 500);
    if (!REPORT_REASONS.includes(reason as (typeof REPORT_REASONS)[number])) throw new GameError('bad-reason');
    if (!Number.isFinite(when) || when > Date.now() + 86_400_000) throw new GameError('bad-time');
    await db.runTransaction(async (tx) => {
      const them = await anyone(tx, me, uid);
      tx.set(reports.doc(), { reporter: me, target: uid, targetName: them.username, reason, when, note, status: 'open', createdAt: Date.now() });
    });
    return { ok: true };
  }),
);

// ---------------------------------------------------------------------------
// News & articles: written by admin / mod / guide; comments share the daily
// comment allowance; polls weigh votes by tier (Regular 1)
// ---------------------------------------------------------------------------

export const postNews = onCall(async (req) =>
  guard(async () => {
    const me = uidOf(req);
    const title = str(req.data?.title);
    const body = str(req.data?.body);
    const section = str(req.data?.section) || 'news';
    if (title.length < 3 || title.length > 120 || !body || body.length > 5000) throw new GameError('bad-news');
    if (!NEWS_SECTIONS.includes(section as (typeof NEWS_SECTIONS)[number])) throw new GameError('bad-section');
    const pollIn = req.data?.poll as { question?: string; options?: string[] } | undefined;
    let poll = null;
    if (pollIn?.question) {
      const options = (pollIn.options ?? []).map((o) => str(o)).filter(Boolean);
      if (options.length < 2 || options.length > 6 || options.some((o) => o.length > 80)) throw new GameError('bad-poll');
      poll = { question: str(pollIn.question).slice(0, 200), options: options.map((t) => ({ text: t, votes: 0 })) };
    }
    const ref = news.doc();
    await db.runTransaction(async (tx) => {
      const mine = (await member(tx, me)) as Profile;
      if (!isStaff(mine.role)) throw new GameError('not-staff');
      tx.set(ref, { title, body, section, pinned: !!req.data?.pinned, author: me, authorName: mine.username, authorRole: mine.role, poll, comments: 0, createdAt: Date.now() });
    });
    return { id: ref.id };
  }),
);

export const commentNews = onCall(async (req) =>
  guard(async () => {
    const me = uidOf(req);
    const id = idOf(req.data?.newsId);
    const body = text(req.data?.text, MAX_COMMENT);
    await db.runTransaction(async (tx) => {
      const now = Date.now();
      const mine = (await member(tx, me)) as Profile;
      const [n, u] = await Promise.all([tx.get(news.doc(id)), usage(tx, me, now)]);
      if (!n.exists) throw new GameError('no-news');
      tx.set(usageRef(me, now), spend(u, 'comment', tierOf(mine)));
      tx.set(news.doc(id).collection('comments').doc(), { uid: me, name: mine.username, avatar: mine.avatar ?? null, text: body, at: now });
      tx.update(n.ref, { comments: FieldValue.increment(1) });
    });
    return { ok: true };
  }),
);

export const voteNews = onCall(async (req) =>
  guard(async () => {
    const me = uidOf(req);
    const id = idOf(req.data?.newsId);
    const option = Number(req.data?.option);
    await db.runTransaction(async (tx) => {
      const mine = (await member(tx, me)) as Profile;
      const [n, v] = await Promise.all([tx.get(news.doc(id)), tx.get(news.doc(id).collection('votes').doc(me))]);
      const poll = n.data()?.poll as { question: string; options: { text: string; votes: number }[] } | null;
      if (!poll || !Number.isInteger(option) || option < 0 || option >= poll.options.length) throw new GameError('bad-vote');
      if (v.exists) throw new GameError('already-voted');
      const weight = LIMITS[tierOf(mine)].voteWeight;
      poll.options[option].votes += weight;
      tx.update(n.ref, { poll });
      tx.set(v.ref, { option, weight, at: Date.now() });
    });
    return { ok: true };
  }),
);

/** Admins appoint or remove mods and guides (the first admin is set in the Firebase console). */
export const setRole = onCall(async (req) =>
  guard(async () => {
    const me = uidOf(req);
    const uid = idOf(req.data?.uid);
    const role = str(req.data?.role);
    await db.runTransaction(async (tx) => {
      const mine = (await member(tx, me)) as Profile;
      if (mine.role !== 'admin') throw new GameError('not-admin');
      await other(tx, me, uid);
      tx.update(users.doc(uid), { role: role === 'mod' || role === 'guide' || role === 'admin' ? role : FieldValue.delete() });
    });
    return { ok: true };
  }),
);

// ---------------------------------------------------------------------------
// Blocking — available to every player (app stores require it for apps with
// chat and comments). Blocking also ends friendship, follows, pending requests
// and challenges between the two players.
// ---------------------------------------------------------------------------

export const block = onCall(async (req) =>
  guard(async () => {
    const me = uidOf(req);
    const uid = idOf(req.data?.uid);
    const on = req.data?.block !== false;
    await db.runTransaction(async (tx) => {
      const them = await anyone(tx, me, uid);
      const ref = blockedRef(me, uid);
      const [b, f1, fo1, fo2, r1, r2, c1, c2] = await Promise.all([
        tx.get(ref),
        tx.get(users.doc(me).collection('friends').doc(uid)),
        tx.get(users.doc(me).collection('following').doc(uid)),
        tx.get(users.doc(uid).collection('following').doc(me)),
        tx.get(requests.doc(`${me}_${uid}`)),
        tx.get(requests.doc(`${uid}_${me}`)),
        tx.get(challenges.doc(`${me}_${uid}`)),
        tx.get(challenges.doc(`${uid}_${me}`)),
      ]);
      if (!on) {
        if (b.exists) tx.delete(ref);
        return;
      }
      if (b.exists) return;
      tx.set(ref, { uid, name: them.username, since: Date.now() });
      if (f1.exists) {
        tx.delete(f1.ref);
        tx.delete(users.doc(uid).collection('friends').doc(me));
      }
      if (fo1.exists) {
        tx.delete(fo1.ref);
        tx.delete(users.doc(uid).collection('fans').doc(me));
        tx.update(users.doc(uid), { fans: FieldValue.increment(-1) });
        tx.update(users.doc(me), { followingCount: FieldValue.increment(-1) });
      }
      if (fo2.exists) {
        tx.delete(fo2.ref);
        tx.delete(users.doc(me).collection('fans').doc(uid));
        tx.update(users.doc(me), { fans: FieldValue.increment(-1) });
        tx.update(users.doc(uid), { followingCount: FieldValue.increment(-1) });
      }
      if (r1.exists) tx.delete(r1.ref);
      if (r2.exists) tx.delete(r2.ref);
      for (const c of [c1, c2]) if (c.exists && c.data()!.status === 'pending') tx.update(c.ref, { status: 'declined' });
    });
    return { ok: true };
  }),
);
