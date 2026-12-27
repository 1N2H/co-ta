// Cloud Functions: thin Firestore layer around the pure game service in src/online.
// Built with esbuild into functions/lib/index.js (see package.json "build:functions").

import { onCall } from 'firebase-functions/v2/https';
import { onSchedule } from 'firebase-functions/v2/scheduler';
import { FieldValue, type Transaction } from 'firebase-admin/firestore';
import { createHash } from 'node:crypto';
import {
  ANYTIME,
  GUEST_NAME,
  GUEST_RE,
  NEW_PLAYER,
  USERNAME_RE,
  presetById,
  type Action,
  type PublicGame,
  type RatingPoint,
  type UserProfile,
} from '../../src/online/protocol';
import { GameError, act, askRematch, canCancel, joinGame as joinDocs, newGame, ratingUpdate, readAction, secretsOf, setRangers } from '../../src/online/server';
import { decodeState } from '../../src/online/protocol';
import { AVATARS, COUNTRIES, DEFAULT_AVATAR, checkBio } from '../../src/online/profile';
import { CHALLENGE_MULTIPLIER, dayKey } from '../../src/online/community';
import { HURRY_MS, noticesAfter, reminder, type Notice } from '../../src/online/push';
import { notify } from './push';
import { db, games, guard, idOf, info, isAnonymous, loadGame, member, privRef, profile, queue, saveGame, secretRef, uidOf, usernames, users } from './common';

export * from './community';
export * from './ai';
export { countGames } from './played';
export * from './errors';
export { savePush } from './push';

// ---------------------------------------------------------------------------
// Accounts
// ---------------------------------------------------------------------------

const newProfile = (username: string, now: number): UserProfile => ({
  username,
  usernameLower: username.toLowerCase(),
  ...NEW_PLAYER,
  games: 0,
  wins: 0,
  losses: 0,
  draws: 0,
  createdAt: now,
  avatar: DEFAULT_AVATAR,
  bio: '',
  peak: NEW_PLAYER.rating,
});

/** Play without an account: a made-up name, unrated games only, no community. */
export const startGuest = onCall(async (req) =>
  guard(async () => {
    const uid = uidOf(req);
    if (!isAnonymous(req)) throw new GameError('not-guest');
    const word = GUEST_NAME[req.data?.lang === 'en' ? 'en' : 'vi'];
    await db.runTransaction(async (tx) => {
      const me = await tx.get(users.doc(uid));
      if (me.exists) return;
      const names = Array.from({ length: 8 }, () => `${word}_${Math.floor(10_000 + Math.random() * 990_000)}`);
      const taken = await tx.getAll(...names.map((n) => usernames.doc(n.toLowerCase())));
      const i = taken.findIndex((t) => !t.exists);
      if (i < 0) throw new GameError('busy');
      tx.set(users.doc(uid), { ...newProfile(names[i], Date.now()), guest: true });
      tx.set(taken[i].ref, { uid });
    });
    return { ok: true };
  }),
);

/** Choosing a name completes a new account; a guest who signs up keeps their games. */
export const setUsername = onCall(async (req) =>
  guard(async () => {
    const uid = uidOf(req);
    const username = String(req.data?.username ?? '').trim();
    if (!USERNAME_RE.test(username)) throw new GameError('bad-username');
    if (GUEST_RE.test(username)) throw new GameError('username-taken');
    if (isAnonymous(req)) throw new GameError('members-only');
    const lower = username.toLowerCase();
    const country = COUNTRIES.includes(String(req.data?.country)) ? String(req.data.country) : undefined;
    await db.runTransaction(async (tx) => {
      const [taken, me] = await Promise.all([tx.get(usernames.doc(lower)), tx.get(users.doc(uid))]);
      if (taken.exists && taken.data()!.uid !== uid) throw new GameError('username-taken');
      const now = Date.now();
      if (me.exists) {
        const { usernameLower: old, guest } = me.data() as UserProfile;
        if (old !== lower) tx.delete(usernames.doc(old));
        tx.update(users.doc(uid), { username, usernameLower: lower, ...(guest ? { guest: FieldValue.delete(), country } : {}) });
      } else {
        tx.set(users.doc(uid), { ...newProfile(username, now), country });
      }
      tx.set(usernames.doc(lower), { uid });
    });
    return { ok: true };
  }),
);

/** Regular tier: avatar from the defaults, a short bio, and the country once (fixed afterwards). */
export const updateProfile = onCall(async (req) =>
  guard(async () => {
    const uid = uidOf(req);
    const patch: Partial<UserProfile> = {};
    await db.runTransaction(async (tx) => {
      const me = await member(tx, uid);
      if (req.data?.avatar !== undefined) {
        if (!AVATARS.includes(String(req.data.avatar))) throw new GameError('bad-avatar');
        patch.avatar = String(req.data.avatar);
      }
      if (req.data?.bio !== undefined) {
        const bio = String(req.data.bio).trim();
        const err = checkBio(bio);
        if (err) throw new GameError(err);
        patch.bio = bio;
      }
      if (req.data?.country !== undefined) {
        if (me.country) throw new GameError('country-fixed');
        if (!COUNTRIES.includes(String(req.data.country))) throw new GameError('bad-country');
        patch.country = String(req.data.country);
      }
      tx.update(users.doc(uid), patch);
    });
    return { ok: true };
  }),
);

// ---------------------------------------------------------------------------
// Help: questions the FAQ assistant could not answer (signed in or not)
// ---------------------------------------------------------------------------

const INQUIRIES_PER_DAY = 5;

export const submitInquiry = onCall(async (req) =>
  guard(async () => {
    const text = String(req.data?.text ?? '').trim();
    const email = String(req.data?.email ?? '').trim();
    if (text.length < 10 || text.length > 2000) throw new GameError('bad-text');
    if (email && (email.length > 200 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))) throw new GameError('bad-email');
    // Open to visitors without an account, so limit how many one of them can send a day.
    const who = createHash('sha256').update(req.auth && !isAnonymous(req) ? req.auth.uid : `ip:${req.rawRequest.ip ?? ''}`).digest('hex').slice(0, 24);
    const used = db.collection('inquiryUsage').doc(`${dayKey(Date.now())}_${who}`);
    await db.runTransaction(async (tx) => {
      const n = ((await tx.get(used)).data()?.n as number | undefined) ?? 0;
      if (n >= INQUIRIES_PER_DAY) throw new GameError('inquiry-limit');
      tx.set(used, { n: n + 1 });
    });
    await db.collection('inquiries').add({
      text,
      email: email || null,
      uid: req.auth?.uid ?? null,
      lang: req.data?.lang === 'en' ? 'en' : 'vi',
      status: 'open',
      createdAt: Date.now(),
    });
    return { ok: true };
  }),
);

// ---------------------------------------------------------------------------
// Creating and joining games
// ---------------------------------------------------------------------------

export const createGame = onCall(async (req) =>
  guard(async () => {
    const uid = uidOf(req);
    const preset = presetById(String(req.data?.preset));
    if (!preset) throw new GameError('bad-preset');
    const rated = !!req.data?.rated;
    const ref = games.doc();
    await db.runTransaction(async (tx) => {
      const me = await profile(tx, uid);
      saveGame(tx, ref.id, newGame(info(uid, me), preset, rated && !me.guest, Date.now()));
    });
    return { gameId: ref.id };
  }),
);

export const joinGame = onCall(async (req) =>
  guard(async () => {
    const uid = uidOf(req);
    const gameId = idOf(req.data?.gameId);
    const host = await db.runTransaction(async (tx): Promise<Notice | null> => {
      const d = await loadGame(tx, gameId);
      if (d.pub.uids.includes(uid)) return null; // already in it
      const [owner] = d.pub.uids;
      const me = await profile(tx, uid);
      // A friend invited to a rated game may come without an account: it is then played unrated.
      if (me.guest) d.pub.rated = false;
      saveGame(tx, gameId, joinDocs(d, info(uid, me), Date.now()));
      return { uid: owner, kind: 'joined', who: me.username, gameId };
    });
    if (host) await notify([host]);
    return { gameId };
  }),
);

// ---------------------------------------------------------------------------
// Automatch: players waiting for the same time control are paired when at least
// one is within the other's rating window (±50 for Regular), or after 20 s of
// waiting with nobody closer.
// ---------------------------------------------------------------------------

const WINDOW = 50;
const WAIT_ANYONE_MS = 20_000;
const STALE_MS = 30_000;
const CORR_STALE_MS = 24 * 3600_000;

interface QueueEntry {
  uid: string;
  preset: string;
  rating: number;
  createdAt: number;
  heartbeat: number;
  gameId: string | null;
  guest?: true;
}

export const findMatch = onCall(async (req) =>
  guard(async () => {
    const uid = uidOf(req);
    const presetId = String(req.data?.preset);
    const preset = presetById(presetId);
    if (!preset) throw new GameError('bad-preset');
    const { waited, ...found } = await db.runTransaction(async (tx): Promise<{ gameId?: string; queued?: true; waited?: Notice }> => {
      const now = Date.now();
      const me = await profile(tx, uid);
      const mineSnap = await tx.get(queue.doc(uid));
      const mine = mineSnap.exists ? (mineSnap.data() as QueueEntry) : null;
      if (mine?.gameId) {
        tx.delete(queue.doc(uid));
        return { gameId: mine.gameId };
      }
      const waiting = await tx.get(queue.where('preset', '==', presetId).limit(50));
      const since = mine && mine.preset === presetId ? mine.createdAt : now;
      const candidates = waiting.docs
        .map((d) => d.data() as QueueEntry)
        .filter((e) => e.uid !== uid && !e.gameId && now - e.heartbeat < (preset.clock.kind === 'corr' ? CORR_STALE_MS : STALE_MS))
        .sort((a, b) => a.createdAt - b.createdAt);
      const pick = candidates.find(
        // A guest's rating says nothing, and the game is unrated: no need to look for a close one.
        (e) => me.guest || e.guest || Math.abs(e.rating - me.rating) <= WINDOW || now - e.createdAt > WAIT_ANYONE_MS || now - since > WAIT_ANYONE_MS,
      );
      if (!pick) {
        tx.set(queue.doc(uid), { uid, preset: presetId, rating: me.rating, createdAt: since, heartbeat: now, gameId: null, guest: me.guest });
        return { queued: true };
      }
      const other = await profile(tx, pick.uid);
      const ref = games.doc();
      const d = joinDocs(newGame(info(pick.uid, other), preset, !me.guest && !other.guest, now), info(uid, me), now);
      saveGame(tx, ref.id, d);
      tx.set(queue.doc(pick.uid), { ...pick, gameId: ref.id });
      if (mine) tx.delete(queue.doc(uid));
      // In a fast game the other player is looking at the screen.
      return { gameId: ref.id, waited: preset.clock.kind === 'corr' ? { uid: pick.uid, kind: 'found', who: me.username, gameId: ref.id } : undefined };
    });
    if (waited) await notify([waited]);
    return found;
  }),
);

export const cancelMatch = onCall(async (req) =>
  guard(async () => {
    const uid = uidOf(req);
    await db.runTransaction(async (tx) => {
      const snap = await tx.get(queue.doc(uid));
      if (snap.exists && !(snap.data() as QueueEntry).gameId) tx.delete(queue.doc(uid));
    });
    return { ok: true };
  }),
);

// ---------------------------------------------------------------------------
// Playing
// ---------------------------------------------------------------------------

export const chooseRangers = onCall(async (req) =>
  guard(async () => {
    const uid = uidOf(req);
    const gameId = idOf(req.data?.gameId);
    const cols = Array.isArray(req.data?.cols) ? req.data.cols.map(Number) : [];
    const notices = await db.runTransaction(async (tx) => {
      const d = await loadGame(tx, gameId);
      const before = { ...d.pub };
      const r = setRangers(d, uid, cols, Date.now());
      saveGame(tx, gameId, r);
      tx.set(secretRef(gameId, uid), r.secret);
      return noticesAfter(gameId, before, r.pub, uid);
    });
    await notify(notices);
    return { ok: true, at: Date.now() };
  }),
);

/**
 * Apply one action inside a transaction: validate it with the game service,
 * then update statistics and ratings when the game ends. Returns whom to notify once it is saved.
 */
async function applyAction(tx: Transaction, gameId: string, uid: string, action: Action, version: number | null, by: string | null = uid): Promise<Notice[]> {
  const d = await loadGame(tx, gameId);
  const before = { ...d.pub };
  if (d.pub.status !== 'active') throw new GameError('not-active');
  if (version !== null && version !== d.pub.version) throw new GameError('stale');
  // Read both profiles first: a transaction must do all reads before writes.
  const red = d.pub.players.red!.uid;
  const green = d.pub.players.green!.uid;
  const [pr, pg] = await Promise.all([tx.get(users.doc(red)), tx.get(users.doc(green))]);
  const r = act(d, uid, action, Date.now());
  if (r.finished && r.pub.result) {
    const res = r.pub.result;
    const a = pr.data() as UserProfile;
    const b = pg.data() as UserProfile;
    const stat = (p: UserProfile, side: 'red' | 'green') => ({
      games: p.games + 1,
      wins: p.wins + (res.winner === side ? 1 : 0),
      losses: p.losses + (res.winner && res.winner !== side ? 1 : 0),
      draws: p.draws + (res.winner ? 0 : 1),
    });
    let ra = {};
    let rb = {};
    if (d.pub.rated) {
      const u = ratingUpdate(a, b, res, d.pub.challenge ? CHALLENGE_MULTIPLIER : 1);
      const dr = Math.round(u.red.rating - a.rating);
      const dg = Math.round(u.green.rating - b.rating);
      ra = { ...u.red, peak: Math.max(a.peak ?? a.rating, u.red.rating) };
      rb = { ...u.green, peak: Math.max(b.peak ?? b.rating, u.green.rating) };
      r.pub.ratingDelta = { red: dr, green: dg };
      const now = Date.now();
      const outcome = (side: 'red' | 'green'): RatingPoint['result'] => (!res.winner ? 'draw' : res.winner === side ? 'win' : 'loss');
      const pt = (rating: number, delta: number, opponent: string, side: 'red' | 'green'): RatingPoint => ({
        at: now,
        rating: Math.round(rating),
        delta,
        opponent,
        result: outcome(side),
      });
      tx.set(users.doc(red).collection('ratings').doc(gameId), pt(u.red.rating, dr, b.username, 'red'));
      tx.set(users.doc(green).collection('ratings').doc(gameId), pt(u.green.rating, dg, a.username, 'green'));
    }
    tx.update(users.doc(red), { ...stat(a, 'red'), ...ra });
    tx.update(users.doc(green), { ...stat(b, 'green'), ...rb });
  }
  saveGame(tx, gameId, r);
  // Keep each player's view of their own hidden Rangers up to date (captures move them).
  const secrets = secretsOf(decodeState(r.priv.state));
  tx.set(secretRef(gameId, red), { side: 'red', rangerIds: secrets.red });
  tx.set(secretRef(gameId, green), { side: 'green', rangerIds: secrets.green });
  return noticesAfter(gameId, before, r.pub, by);
}

export const play = onCall(async (req) =>
  guard(async () => {
    const uid = uidOf(req);
    const gameId = idOf(req.data?.gameId);
    const version = Number(req.data?.version);
    const action = readAction(req.data?.action);
    await notify(await db.runTransaction((tx) => applyAction(tx, gameId, uid, action, ANYTIME.includes(action.type) ? null : version)));
    return { ok: true, at: Date.now() };
  }),
);

/** Remove a game that never started, with its private parts. */
function dropGame(tx: Transaction, gameId: string, pub: PublicGame) {
  tx.delete(games.doc(gameId));
  tx.delete(privRef(gameId));
  for (const uid of pub.uids) tx.delete(secretRef(gameId, uid));
}

/** Call off a game before it starts: an invitation, or an opponent who does not pick their Rangers. */
export const cancelGame = onCall(async (req) =>
  guard(async () => {
    const uid = uidOf(req);
    const gameId = idOf(req.data?.gameId);
    await db.runTransaction(async (tx) => {
      const snap = await tx.get(games.doc(gameId));
      if (!snap.exists) return; // the other player was quicker
      const pub = snap.data() as PublicGame;
      if (!canCancel(pub, uid)) throw new GameError('already-started');
      dropGame(tx, gameId, pub);
    });
    return { ok: true };
  }),
);

/** Another game against the same opponent: starts as soon as both have asked. */
export const rematch = onCall(async (req) =>
  guard(async () => {
    const uid = uidOf(req);
    const ref = games.doc(idOf(req.data?.gameId));
    const { told, ...answer } = await db.runTransaction(async (tx): Promise<{ gameId: string | null; told?: Notice }> => {
      const snap = await tx.get(ref);
      if (!snap.exists) throw new GameError('no-game');
      const pub = snap.data() as PublicGame;
      if (pub.nextGame && pub.uids.includes(uid)) return { gameId: pub.nextGame };
      const r = askRematch(pub, uid, Date.now());
      // In a slow game the other player has long left the board.
      const them = pub.uids.find((x) => x !== uid);
      const tell = (kind: 'rematch' | 'accepted', gameId: string): Notice | undefined =>
        them && pub.clock.config.kind === 'corr' ? { uid: them, kind, who: Object.values(pub.players).find((p) => p.uid === uid)?.name, gameId } : undefined;
      if (!r.game) {
        tx.update(ref, { rematch: r.rematch });
        return { gameId: null, told: pub.rematch?.length === r.rematch.length ? undefined : tell('rematch', ref.id) };
      }
      // Names and ratings as they are now.
      const { red, green } = r.game.pub.players;
      const [pr, pg] = await Promise.all([profile(tx, red!.uid), profile(tx, green!.uid)]);
      r.game.pub.players = { red: info(red!.uid, pr), green: info(green!.uid, pg) };
      const next = games.doc();
      saveGame(tx, next.id, r.game);
      tx.update(ref, { rematch: r.rematch, nextGame: next.id });
      return { gameId: next.id, told: tell('accepted', next.id) };
    });
    if (told) await notify([told]);
    return answer;
  }),
);

// ---------------------------------------------------------------------------
// Every hour, rule on the games whose player to move ran out of time while nobody was
// there to claim it: correspondence games, and faster ones that both players walked away from.
// ---------------------------------------------------------------------------

/** Slow games in their last hours: one reminder for each move. */
async function remind(now: number) {
  const soon = await games.where('status', '==', 'active').where('deadline', '>', now).where('deadline', '<=', now + HURRY_MS).limit(200).get();
  for (const g of soon.docs) {
    const notice = await db.runTransaction(async (tx) => {
      const pub = (await tx.get(g.ref)).data() as PublicGame | undefined;
      const r = pub && reminder(g.id, pub, now);
      if (r) tx.update(g.ref, { reminded: pub.deadline });
      return r;
    });
    if (notice) await notify([notice]);
  }
}

async function sweepExpired(now: number): Promise<number> {
  const due = await games.where('status', '==', 'active').where('deadline', '<=', now).limit(200).get();
  let n = 0;
  for (const g of due.docs) {
    const pub = g.data() as PublicGame;
    // In a fast game a player who is present claims within seconds: leave them a minute.
    if (pub.clock.config.kind !== 'corr' && pub.deadline! > now - 60_000) continue;
    const claimant = pub.players.red!.uid; // any participant may claim; the service checks the clock
    try {
      // Nobody was there: both sides are told.
      await notify(await db.runTransaction((tx) => applyAction(tx, g.id, claimant, { type: 'claimTimeout' }, null, null)));
      n++;
    } catch (e) {
      if (!(e instanceof GameError)) throw e;
    }
  }
  await remind(now);
  // Invitations and setups that led nowhere.
  for (const status of ['waiting', 'setup']) {
    const old = await games.where('status', '==', status).where('deadline', '<=', now).limit(200).get();
    for (const g of old.docs) {
      await db.runTransaction(async (tx) => {
        const pub = (await tx.get(g.ref)).data() as PublicGame | undefined;
        if (pub?.status === status && (pub.deadline ?? Infinity) <= now) {
          dropGame(tx, g.id, pub);
          n++;
        }
      });
    }
  }
  return n;
}

export const sweepTimeouts = onSchedule({ schedule: 'every 60 minutes', timeZone: 'Asia/Ho_Chi_Minh' }, async () => {
  await sweepExpired(Date.now());
});

/** Admins can run the sweep on demand (also used by the emulator tests). */
export const sweepNow = onCall(async (req) =>
  guard(async () => {
    const uid = uidOf(req);
    const me = (await users.doc(uid).get()).data() as (UserProfile & { role?: string }) | undefined;
    if (me?.role !== 'admin') throw new GameError('not-admin');
    return { ended: await sweepExpired(Date.now() + Number(req.data?.aheadMs ?? 0)) };
  }),
);
