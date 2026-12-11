// Cloud Functions: thin Firestore layer around the pure game service in src/online.
// Built with esbuild into functions/lib/index.js (see package.json "build:functions").

import { initializeApp } from 'firebase-admin/app';
import { getFirestore, type Transaction } from 'firebase-admin/firestore';
import { setGlobalOptions } from 'firebase-functions/v2';
import { HttpsError, onCall, type CallableRequest } from 'firebase-functions/v2/https';
import {
  NEW_PLAYER,
  USERNAME_RE,
  presetById,
  type Action,
  type PlayerInfo,
  type PrivateGame,
  type PublicGame,
  type UserProfile,
} from '../../src/online/protocol';
import { GameError, act, joinGame as joinDocs, newGame, ratingUpdate, setRangers, type Docs } from '../../src/online/server';

initializeApp();
setGlobalOptions({ region: 'asia-southeast1', maxInstances: 10 });
const db = getFirestore();
db.settings({ ignoreUndefinedProperties: true });

const users = db.collection('users');
const usernames = db.collection('usernames');
const games = db.collection('games');
const queue = db.collection('queue');

const privRef = (id: string) => games.doc(id).collection('private').doc('state');
const secretRef = (id: string, uid: string) => games.doc(id).collection('secret').doc(uid);

function uidOf(req: CallableRequest): string {
  const uid = req.auth?.uid;
  if (!uid) throw new HttpsError('unauthenticated', 'sign-in-required');
  return uid;
}

/** Map game-rule errors to a client-visible code. */
async function guard<T>(fn: () => Promise<T>): Promise<T> {
  try {
    return await fn();
  } catch (e) {
    if (e instanceof GameError) throw new HttpsError('failed-precondition', e.code);
    throw e;
  }
}

async function profile(tx: Transaction, uid: string): Promise<UserProfile> {
  const snap = await tx.get(users.doc(uid));
  if (!snap.exists) throw new GameError('no-username');
  return snap.data() as UserProfile;
}

const info = (uid: string, p: UserProfile): PlayerInfo => ({ uid, name: p.username, rating: Math.round(p.rating) });

async function loadGame(tx: Transaction, gameId: string): Promise<Docs> {
  const [pub, priv] = await Promise.all([tx.get(games.doc(gameId)), tx.get(privRef(gameId))]);
  if (!pub.exists || !priv.exists) throw new GameError('no-game');
  return { pub: pub.data() as PublicGame, priv: priv.data() as PrivateGame };
}

function saveGame(tx: Transaction, gameId: string, d: Docs) {
  tx.set(games.doc(gameId), d.pub);
  tx.set(privRef(gameId), d.priv);
}

// ---------------------------------------------------------------------------
// Accounts
// ---------------------------------------------------------------------------

export const setUsername = onCall(async (req) =>
  guard(async () => {
    const uid = uidOf(req);
    const username = String(req.data?.username ?? '').trim();
    if (!USERNAME_RE.test(username)) throw new GameError('bad-username');
    const lower = username.toLowerCase();
    await db.runTransaction(async (tx) => {
      const [taken, me] = await Promise.all([tx.get(usernames.doc(lower)), tx.get(users.doc(uid))]);
      if (taken.exists && taken.data()!.uid !== uid) throw new GameError('username-taken');
      const now = Date.now();
      if (me.exists) {
        const old = (me.data() as UserProfile).usernameLower;
        if (old !== lower) tx.delete(usernames.doc(old));
        tx.update(users.doc(uid), { username, usernameLower: lower });
      } else {
        const p: UserProfile = { username, usernameLower: lower, ...NEW_PLAYER, games: 0, wins: 0, losses: 0, draws: 0, createdAt: now };
        tx.set(users.doc(uid), p);
      }
      tx.set(usernames.doc(lower), { uid });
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
      saveGame(tx, ref.id, newGame(info(uid, me), preset, rated, Date.now()));
    });
    return { gameId: ref.id };
  }),
);

export const joinGame = onCall(async (req) =>
  guard(async () => {
    const uid = uidOf(req);
    const gameId = String(req.data?.gameId ?? '');
    await db.runTransaction(async (tx) => {
      const d = await loadGame(tx, gameId);
      if (d.pub.uids.includes(uid)) return; // already in it
      const me = await profile(tx, uid);
      saveGame(tx, gameId, joinDocs(d, info(uid, me), Date.now()));
    });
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

interface QueueEntry {
  uid: string;
  preset: string;
  rating: number;
  createdAt: number;
  heartbeat: number;
  gameId: string | null;
}

export const findMatch = onCall(async (req) =>
  guard(async () => {
    const uid = uidOf(req);
    const presetId = String(req.data?.preset);
    const preset = presetById(presetId);
    if (!preset) throw new GameError('bad-preset');
    return db.runTransaction(async (tx) => {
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
        .filter((e) => e.uid !== uid && !e.gameId && now - e.heartbeat < STALE_MS)
        .sort((a, b) => a.createdAt - b.createdAt);
      const pick = candidates.find(
        (e) => Math.abs(e.rating - me.rating) <= WINDOW || now - e.createdAt > WAIT_ANYONE_MS || now - since > WAIT_ANYONE_MS,
      );
      if (!pick) {
        tx.set(queue.doc(uid), { uid, preset: presetId, rating: me.rating, createdAt: since, heartbeat: now, gameId: null });
        return { queued: true };
      }
      const other = await profile(tx, pick.uid);
      const ref = games.doc();
      const d = joinDocs(newGame(info(pick.uid, other), preset, true, now), info(uid, me), now);
      saveGame(tx, ref.id, d);
      tx.set(queue.doc(pick.uid), { ...pick, gameId: ref.id });
      if (mine) tx.delete(queue.doc(uid));
      return { gameId: ref.id };
    });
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
    const gameId = String(req.data?.gameId ?? '');
    const cols = Array.isArray(req.data?.cols) ? req.data.cols.map(Number) : [];
    await db.runTransaction(async (tx) => {
      const d = await loadGame(tx, gameId);
      const r = setRangers(d, uid, cols, Date.now());
      saveGame(tx, gameId, r);
      tx.set(secretRef(gameId, uid), r.secret);
    });
    return { ok: true };
  }),
);

export const play = onCall(async (req) =>
  guard(async () => {
    const uid = uidOf(req);
    const gameId = String(req.data?.gameId ?? '');
    const version = Number(req.data?.version);
    const action = req.data?.action as Action;
    if (!action || typeof action.type !== 'string') throw new GameError('bad-action');
    await db.runTransaction(async (tx) => {
      const d = await loadGame(tx, gameId);
      if (d.pub.status !== 'active') throw new GameError('not-active');
      if (action.type !== 'claimTimeout' && version !== d.pub.version) throw new GameError('stale');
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
          const u = ratingUpdate(a, b, res);
          ra = u.red;
          rb = u.green;
          r.pub.ratingDelta = { red: Math.round(u.red.rating - a.rating), green: Math.round(u.green.rating - b.rating) };
        }
        tx.update(users.doc(red), { ...stat(a, 'red'), ...ra });
        tx.update(users.doc(green), { ...stat(b, 'green'), ...rb });
      }
      saveGame(tx, gameId, r);
    });
    return { ok: true };
  }),
);
