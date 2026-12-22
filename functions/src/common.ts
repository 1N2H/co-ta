// Shared Firestore handles and helpers for all Cloud Functions.
import { initializeApp } from 'firebase-admin/app';
import { getFirestore, type Transaction } from 'firebase-admin/firestore';
import { setGlobalOptions } from 'firebase-functions/v2';
import { HttpsError, type CallableRequest } from 'firebase-functions/v2/https';
import type { PlayerInfo, PrivateGame, PublicGame, UserProfile } from '../../src/online/protocol';
import { GameError, type Docs } from '../../src/online/server';
import { LimitError } from '../../src/online/community';

initializeApp();
setGlobalOptions({ region: 'asia-southeast1', maxInstances: 10 });
export const db = getFirestore();
db.settings({ ignoreUndefinedProperties: true });

export const users = db.collection('users');
export const usernames = db.collection('usernames');
export const games = db.collection('games');
export const queue = db.collection('queue');

export const privRef = (id: string) => games.doc(id).collection('private').doc('state');
export const secretRef = (id: string, uid: string) => games.doc(id).collection('secret').doc(uid);

/**
 * A document id sent by a client. A slash would point to a different document
 * (say, a game's private part), so only plain ids are let through.
 */
export function idOf(v: unknown): string {
  const id = String(v ?? '').trim();
  if (!/^[A-Za-z0-9_-]{1,260}$/.test(id)) throw new GameError('bad-id');
  return id;
}

export function uidOf(req: CallableRequest): string {
  const uid = req.auth?.uid;
  if (!uid) throw new HttpsError('unauthenticated', 'sign-in-required');
  return uid;
}

/** Map game-rule errors to a client-visible code. */
export async function guard<T>(fn: () => Promise<T>): Promise<T> {
  try {
    return await fn();
  } catch (e) {
    if (e instanceof GameError) throw new HttpsError('failed-precondition', e.code);
    if (e instanceof LimitError) throw new HttpsError('resource-exhausted', e.code);
    throw e;
  }
}

export async function profile(tx: Transaction, uid: string): Promise<UserProfile> {
  const snap = await tx.get(users.doc(uid));
  if (!snap.exists) throw new GameError('no-username');
  return snap.data() as UserProfile;
}

export const info = (uid: string, p: UserProfile): PlayerInfo => ({ uid, name: p.username, rating: Math.round(p.rating) });

export async function loadGame(tx: Transaction, gameId: string): Promise<Docs> {
  const [pub, priv] = await Promise.all([tx.get(games.doc(gameId)), tx.get(privRef(gameId))]);
  if (!pub.exists || !priv.exists) throw new GameError('no-game');
  return { pub: pub.data() as PublicGame, priv: priv.data() as PrivateGame };
}

export function saveGame(tx: Transaction, gameId: string, d: Docs) {
  tx.set(games.doc(gameId), d.pub);
  tx.set(privRef(gameId), d.priv);
}

