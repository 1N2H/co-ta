import { rangersOf, type Variant } from '../src/engine';
import { reportOf } from '../src/online/logged';
import { randomGame } from '../src/online/testgame';
import { describe, expect, it, beforeAll } from 'vitest';
import { initializeApp, type FirebaseApp } from 'firebase/app';
import { EmailAuthProvider, connectAuthEmulator, createUserWithEmailAndPassword, getAuth, linkWithCredential, signInAnonymously } from 'firebase/auth';
import { collection, connectFirestoreEmulator, doc, getDoc, getDocs, getFirestore, serverTimestamp, updateDoc, query, where } from 'firebase/firestore';
import { connectFunctionsEmulator, getFunctions, httpsCallable } from 'firebase/functions';
import { movesForPiece, parseTile, tileName } from '../src/engine';
import { decodeState, moveKey, withSecrets, type PublicGame, type SecretDoc, type UserProfile } from '../src/online/protocol';

function client(name: string) {
  const app: FirebaseApp = initializeApp({ projectId: 'demo-cota', apiKey: 'demo-key', authDomain: 'demo-cota.firebaseapp.com' }, name);
  const auth = getAuth(app);
  connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
  const fs = getFirestore(app);
  connectFirestoreEmulator(fs, '127.0.0.1', 8080);
  const fn = getFunctions(app, 'asia-southeast1');
  connectFunctionsEmulator(fn, '127.0.0.1', 5001);
  const call = <T = unknown>(n: string, data: unknown) => httpsCallable(fn, n)(data).then((r) => r.data as T);
  return { auth, fs, call };
}

const alice = client('alice');
const bob = client('bob');
const stamp = Date.now() % 100000;

async function game(c: typeof alice, id: string) {
  const snap = await getDoc(doc(c.fs, 'games', id));
  return snap.data() as PublicGame;
}

describe('online play through the emulators', () => {
  let gameId = '';
  let aliceSide: 'red' | 'green' = 'red';

  beforeAll(async () => {
    await createUserWithEmailAndPassword(alice.auth, `alice${stamp}@test.dev`, 'secret123');
    await createUserWithEmailAndPassword(bob.auth, `bob${stamp}@test.dev`, 'secret123');
  });

  it('requires a unique username', async () => {
    await alice.call('setUsername', { username: `alice${stamp}` });
    await expect(bob.call('setUsername', { username: `ALICE${stamp}` })).rejects.toThrow(/username-taken/);
    await expect(bob.call('setUsername', { username: 'x' })).rejects.toThrow(/bad-username/);
    await bob.call('setUsername', { username: `bob${stamp}` });
  });

  it('accepts help questions and validates them', async () => {
    await alice.call('submitInquiry', { text: 'Làm sao để đổi tên người chơi?', email: '', lang: 'vi' });
    await expect(alice.call('submitInquiry', { text: 'hi' })).rejects.toThrow(/bad-text/);
    await expect(alice.call('submitInquiry', { text: 'Một câu hỏi đủ dài', email: 'not-an-email' })).rejects.toThrow(/bad-email/);
    await expect(getDocs(collection(alice.fs, 'inquiries'))).rejects.toThrow(/permission|false for 'list'|No matching allow/i);
  });

  it('creates, joins and sets up a rated game', async () => {
    ({ gameId } = await alice.call<{ gameId: string }>('createGame', { preset: 'm10', rated: true }));
    expect((await game(alice, gameId)).status).toBe('waiting');
    await bob.call('joinGame', { gameId });
    const g = await game(bob, gameId);
    expect(g.status).toBe('setup');
    aliceSide = g.players.red!.name.startsWith('alice') ? 'red' : 'green';
    // Red picks 2 Rangers, Green 3.
    await alice.call('chooseRangers', { gameId, cols: aliceSide === 'red' ? [0, 4] : [0, 4, 8] });
    await bob.call('chooseRangers', { gameId, cols: aliceSide === 'red' ? [2, 6, 8] : [2, 6] });
    expect((await game(alice, gameId)).status).toBe('active');
  });

  it('keeps hidden Rangers secret', async () => {
    const mine = (await getDoc(doc(alice.fs, 'games', gameId, 'secret', alice.auth.currentUser!.uid))).data() as SecretDoc;
    const n = aliceSide === 'red' ? 2 : 3; // Red hides 2 Rangers, Green 3
    expect(mine.rangerIds).toHaveLength(n);
    await expect(getDoc(doc(bob.fs, 'games', gameId, 'secret', alice.auth.currentUser!.uid))).rejects.toThrow(/permission|false for 'get'/i);
    await expect(getDoc(doc(alice.fs, 'games', gameId, 'private', 'state'))).rejects.toThrow(/permission|false for 'get'/i);
    const pub = decodeState((await game(bob, gameId)).state);
    expect(pub.pieces.some((p) => p.ranger)).toBe(false);
    expect(withSecrets(pub, mine).pieces.filter((p) => p.ranger)).toHaveLength(n);
  });

  it('accepts legal moves in turn and rejects the rest', async () => {
    const red = aliceSide === 'red' ? alice : bob;
    const green = aliceSide === 'red' ? bob : alice;
    let g = await game(red, gameId);
    const s = decodeState(g.state);
    const m = movesForPiece(s, s.board[parseTile('a1')]!).find((x) => tileName(x.to) === 'a3')!;
    await expect(green.call('play', { gameId, version: g.version, action: { type: 'move', key: moveKey(m) } })).rejects.toThrow(/not-your-turn/);
    await red.call('play', { gameId, version: g.version, action: { type: 'move', key: moveKey(m) } });
    await expect(red.call('play', { gameId, version: g.version, action: { type: 'move', key: moveKey(m) } })).rejects.toThrow(/stale/);
    g = await game(red, gameId);
    expect(decodeState(g.state).turn).toBe('green');
    await expect(
      red.call('play', { gameId, version: g.version, action: { type: 'move', key: { ...moveKey(m), to: parseTile('a9') } } }),
    ).rejects.toThrow(/not-your-turn|illegal/);
  });

  it('lets players edit their profile within the Regular limits', async () => {
    const me = alice.auth.currentUser!.uid;
    await alice.call('updateProfile', { avatar: 'K-blue', bio: 'Thích chơi cờ Ta', country: 'VN' });
    const p = (await getDoc(doc(alice.fs, 'users', me))).data()!;
    expect(p.avatar).toBe('K-blue');
    expect(p.country).toBe('VN');
    await expect(alice.call('updateProfile', { country: 'US' })).rejects.toThrow(/country-fixed/);
    await expect(alice.call('updateProfile', { bio: 'đồ vcl' })).rejects.toThrow(/bio-inappropriate/);
    await expect(alice.call('updateProfile', { avatar: 'Z-red' })).rejects.toThrow(/bad-avatar/);
    // Presence: only lastSeen, only with the server time, only on your own profile.
    await updateDoc(doc(alice.fs, 'users', me), { lastSeen: serverTimestamp() });
    await expect(updateDoc(doc(alice.fs, 'users', me), { rating: 3000 })).rejects.toThrow(/permission|false for 'update'/i);
    await expect(updateDoc(doc(bob.fs, 'users', me), { lastSeen: serverTimestamp() })).rejects.toThrow(/permission|false for 'update'/i);
  });

  it('updates ratings when a rated game ends', async () => {
    const g = await game(bob, gameId);
    await bob.call('play', { gameId, version: g.version, action: { type: 'resign' } });
    const done = await game(alice, gameId);
    expect(done.status).toBe('finished');
    const a = (await getDoc(doc(alice.fs, 'users', alice.auth.currentUser!.uid))).data()!;
    expect(a.games).toBe(1);
    expect(a.wins).toBe(1);
    expect(a.rating).toBeGreaterThan(1500);
    expect(a.peak).toBe(a.rating);
    const points = await getDocs(collection(alice.fs, 'users', alice.auth.currentUser!.uid, 'ratings'));
    expect(points.docs.map((d) => d.data().result)).toEqual(['win']);
    // The finished game is public in full, so both players can replay it.
    const finished = decodeState((await game(bob, gameId)).state);
    expect(finished.pieces.filter((p) => p.ranger)).toHaveLength(5);
  });

  it('pairs two new players through automatch, but not far-apart ratings at once', async () => {
    // alice won and bob lost the rated game above: their ratings are now > 50 apart.
    expect((await alice.call<{ queued?: boolean }>('findMatch', { preset: 'm5' })).queued).toBe(true);
    expect((await bob.call<{ queued?: boolean }>('findMatch', { preset: 'm5' })).queued).toBe(true);
    await alice.call('cancelMatch', {});
    await bob.call('cancelMatch', {});

    const carol = client('carol');
    const dave = client('dave');
    await createUserWithEmailAndPassword(carol.auth, `carol${stamp}@test.dev`, 'secret123');
    await createUserWithEmailAndPassword(dave.auth, `dave${stamp}@test.dev`, 'secret123');
    await carol.call('setUsername', { username: `carol${stamp}` });
    await dave.call('setUsername', { username: `dave${stamp}` });
    const first = await carol.call<{ queued?: boolean; gameId?: string }>('findMatch', { preset: 'm5' });
    expect(first.queued).toBe(true);
    const second = await dave.call<{ gameId?: string }>('findMatch', { preset: 'm5' });
    expect(second.gameId).toBeTruthy();
    const again = await carol.call<{ gameId?: string }>('findMatch', { preset: 'm5' });
    expect(again.gameId).toBe(second.gameId);
    expect((await game(carol, second.gameId!)).status).toBe('setup');
  });

  it('draw by agreement, then a rematch with the sides swapped', async () => {
    const { gameId: id } = await alice.call<{ gameId: string }>('createGame', { preset: 'm5', rated: false });
    await bob.call('joinGame', { gameId: id });
    const red = (await game(alice, id)).players.red!;
    const aliceRed = red.name.startsWith('alice');
    await alice.call('chooseRangers', { gameId: id, cols: aliceRed ? [0, 2] : [0, 2, 4] });
    const { at } = await bob.call<{ at: number }>('chooseRangers', { gameId: id, cols: aliceRed ? [0, 2, 4] : [0, 2] });
    expect(Math.abs(at - Date.now())).toBeLessThan(5000);
    await alice.call('play', { gameId: id, version: -1, action: { type: 'offerDraw' } });
    expect((await game(bob, id)).drawOffer).toBe(aliceRed ? 'red' : 'green');
    await expect(alice.call('rematch', { gameId: id })).rejects.toThrow(/not-finished/);
    await bob.call('play', { gameId: id, version: -1, action: { type: 'answerDraw', accept: true } });
    expect((await game(bob, id)).result).toEqual({ winner: null, reason: 'agreement' });

    expect(await alice.call('rematch', { gameId: id })).toEqual({ gameId: null });
    const stranger = client('stranger');
    await createUserWithEmailAndPassword(stranger.auth, `stranger${stamp}@test.dev`, 'secret123');
    await expect(stranger.call('rematch', { gameId: id })).rejects.toThrow(/not-player/);
    const { gameId: next } = await bob.call<{ gameId: string }>('rematch', { gameId: id });
    expect((await game(alice, id)).nextGame).toBe(next);
    expect(await alice.call('rematch', { gameId: id })).toEqual({ gameId: next });
    const g = await game(alice, next);
    expect(g.status).toBe('setup');
    expect(g.players.green!.uid).toBe(red.uid);
  });

  it('a game may be called off before it starts, and forgotten ones are removed', async () => {
    const make = async () => {
      const { gameId: id } = await alice.call<{ gameId: string }>('createGame', { preset: 'm5', rated: true });
      await bob.call('joinGame', { gameId: id });
      return id;
    };
    const exists = async (id: string) => (await getDoc(doc(alice.fs, 'games', id))).exists();
    const a = await make();
    await bob.call('cancelGame', { gameId: a });
    expect(await exists(a)).toBe(false);
    // A path instead of an id must not reach other documents.
    await expect(alice.call('cancelGame', { gameId: `${gameId}/private/state` })).rejects.toThrow(/bad-id/);
    await expect(alice.call('play', { gameId, version: 0, action: { type: 'forfeit', charge: -5 } })).rejects.toThrow(/bad-action/);
    await alice.call('cancelGame', { gameId: a }); // already gone: fine
    await expect(alice.call('cancelGame', { gameId })).rejects.toThrow(/already-started/);
    const b = await make();
    const at = (path: string, fields: object) =>
      fetch(`http://127.0.0.1:8080/v1/projects/demo-cota/databases/(default)/documents/${path}?${Object.keys(fields).map((f) => `updateMask.fieldPaths=${f}`).join('&')}`, {
        method: 'PATCH', headers: { Authorization: 'Bearer owner', 'Content-Type': 'application/json' }, body: JSON.stringify({ fields }),
      });
    await at(`games/${b}`, { deadline: { integerValue: '1000' } });
    await at(`users/${alice.auth.currentUser!.uid}`, { role: { stringValue: 'admin' } });
    await alice.call('sweepNow', {});
    expect(await exists(b)).toBe(false);
  });

  it('limits questions from one visitor to five a day', async () => {
    const visitor = client('visitor'); // not signed in
    const send = () => visitor.call('submitInquiry', { text: 'A question about the river law', lang: 'en' });
    for (let i = 0; i < 5; i++) await send();
    await expect(send()).rejects.toThrow(/inquiry-limit/);
  });

  it.each([['c1', 23 * 3600_000], ['m5', 4 * 60_000]] as const)('the hourly sweep ends an abandoned %s game', async (preset, atLeast) => {
    const { gameId: id } = await alice.call<{ gameId: string }>('createGame', { preset, rated: false });
    await bob.call('joinGame', { gameId: id });
    const aliceRed = (await game(alice, id)).players.red!.name.startsWith('alice');
    await alice.call('chooseRangers', { gameId: id, cols: aliceRed ? [0, 2] : [0, 2, 4] });
    await bob.call('chooseRangers', { gameId: id, cols: aliceRed ? [0, 2, 4] : [0, 2] });
    const g = await game(alice, id);
    expect(g.deadline).toBeGreaterThan(Date.now() + atLeast);
    // Pretend the player to move has been away for two days (emulator admin write).
    const past = Date.now() - 2 * 86_400_000;
    const url = (path: string, fields: string[]) =>
      `http://127.0.0.1:8080/v1/projects/demo-cota/databases/(default)/documents/${path}?${fields.map((f) => `updateMask.fieldPaths=${f}`).join('&')}`;
    const patch = (path: string, fields: string[], body: object) =>
      fetch(url(path, fields), { method: 'PATCH', headers: { Authorization: 'Bearer owner', 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    await patch(`games/${id}`, ['deadline', 'clock.turnStartedAt'], {
      fields: { deadline: { integerValue: String(past + 86_400_000) }, clock: { mapValue: { fields: { turnStartedAt: { integerValue: String(past) } } } } },
    });
    await patch(`users/${alice.auth.currentUser!.uid}`, ['role'], { fields: { role: { stringValue: 'admin' } } });
    const r = await alice.call<{ ended: number }>('sweepNow', {});
    expect(r.ended).toBeGreaterThanOrEqual(1);
    const done = await game(bob, id);
    expect(done.status).toBe('finished');
    expect(done.result?.reason).toBe('timeout');
    expect(done.result?.winner).toBe('green'); // Red was to move
  });

  it('the computer studies within its budget: never more self-play than logged games', async () => {
    await expect(bob.call('learnNow', {})).rejects.toThrow(/not-admin/);
    const logged = (await getDocs(query(collection(alice.fs, 'games'), where('status', '==', 'finished')))).size;
    expect(logged).toBeGreaterThan(1);
    for (let i = 0; i < 3; i++) {
      const r = await alice.call<{ logged: number; selfPlayed: number; played: number }>('learnNow', { nodes: 60 });
      expect(r.logged).toBe(logged);
      expect(r.selfPlayed).toBe(Math.floor(logged / 2) * 2);
      expect(r.selfPlayed).toBeLessThanOrEqual(r.logged);
      expect(r.played).toBe(i === 0 ? r.selfPlayed : 0); // nothing left to play until people do
    }
    const info = (await (await fetch('http://127.0.0.1:5001/demo-cota/asia-southeast1/aiInfo')).json()) as { version: number; logged: number; selfPlayed: number };
    expect(info).toMatchObject({ version: 1, logged, selfPlayed: Math.floor(logged / 2) * 2, upgrades: [], rejected: 0, trial: { games: Math.floor(logged / 2) * 2 } });
    await expect(getDoc(doc(alice.fs, 'ai', 'state'))).rejects.toThrow(/permission|false for 'get'|No matching allow/i);
  });

  it('the main page counter: every local game once, plus the online ones', async () => {
    const report = async (body: unknown) => {
      const r = await fetch('http://127.0.0.1:5001/demo-cota/asia-southeast1/countGames', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
      return { status: r.status, played: ((await r.json()) as { played?: number }).played };
    };
    const online = (await getDocs(query(collection(alice.fs, 'games'), where('status', '==', 'finished')))).size;
    expect(await report({ ids: ['mjg0a1b2-aaaaaa', 'mjg0a1b2-bbbbbb'] })).toEqual({ status: 200, played: online + 2 });
    expect(await report({ ids: ['mjg0a1b2-bbbbbb', 'mjg0a1b2-cccccc'] })).toEqual({ status: 200, played: online + 3 });
    // Two devices at the same moment, and nonsense.
    await Promise.all([report({ ids: ['mjg0a1b2-dddddd'] }), report({ ids: ['mjg0a1b2-dddddd'] }), report({ ids: ['mjg0a1b2-eeeeee'] })]);
    expect((await report({ ids: ['mjg0a1b2-aaaaaa'] })).played).toBe(online + 5);
    for (const bad of [{}, { ids: 'x' }, { ids: ['games/x'] }, { ids: [] }]) expect((await report(bad)).status).toBe(400);
    await expect(getDoc(doc(alice.fs, 'stats', 'played'))).rejects.toThrow();
  });

  it('games on a device count towards self-play too, once the server has replayed them', async () => {
    type Info = { logged: number; selfPlayed: number; played: number };
    const report = async (games: unknown[]) => (await fetch('http://127.0.0.1:5001/demo-cota/asia-southeast1/countGames', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ games }) })).status;
    const learn = () => alice.call<Info>('learnNow', { nodes: 60 });
    const local = (id: string, seed: number, variant?: Variant) => {
      const g = randomGame(seed, variant);
      return reportOf({ id, variant: g.variant, rangers: rangersOf(g), history: g.history, result: g.result });
    };
    const before = await learn();
    // mjg0a1b2-aaaaaa was counted earlier by its id alone; the last one breaks the rules.
    const good = [local('mjg0a1b2-aaaaaa', 1), local('mjg0a1b2-ffffff', 2), local('mjg0a1b2-gggggg', 3, 'beginner'), local('mjg0a1b2-hhhhhh', 4)];
    const broken = { ...local('mjg0a1b2-iiiiii', 5), rangers: { red: [1, 7], green: [1, 7, 9] } };
    const total = async () => ((await (await fetch('http://127.0.0.1:5001/demo-cota/asia-southeast1/countGames', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ ids: ['mjg0a1b2-aaaaaa'] }) })).json()) as Info).played;
    const count = await total();
    expect(await Promise.all([report([...good, broken]), report(good)])).toEqual([200, 200]);
    expect(await report(good)).toBe(200);
    expect(await total()).toBe(count + 4); // all but the one already counted
    const after = await learn();
    expect(after.logged).toBe(before.logged + 4); // all but the broken one
    expect(after.selfPlayed).toBe(Math.floor(after.logged / 2) * 2);
    expect(after.played).toBe(after.selfPlayed - before.selfPlayed);
    for (const bad of [[], [null], [{ id: 'games/x' }], Array.from({ length: 11 }, (_, i) => local(`mjg0a1b2-j${i}`, 1))]) expect(await report(bad)).toBe(400);
    await expect(getDoc(doc(alice.fs, 'localGames', 'mjg0a1b2-ffffff'))).rejects.toThrow();
  });

  it('guests play without an account: unrated, no community, and they keep their games on signing up', async () => {
    const guest = client('guest');
    await signInAnonymously(guest.auth);
    const uid = guest.auth.currentUser!.uid;
    const me = async () => (await getDoc(doc(guest.fs, 'users', uid))).data() as UserProfile;
    await expect(guest.call('createGame', { preset: 'm10' })).rejects.toThrow(/no-username/);
    await expect(guest.call('setUsername', { username: `sneaky${stamp}` })).rejects.toThrow(/members-only/);
    await expect(alice.call('startGuest', {})).rejects.toThrow(/not-guest/);
    await Promise.all([guest.call('startGuest', { lang: 'vi' }), guest.call('startGuest', { lang: 'vi' })]);
    const name = (await me()).username;
    expect(name).toMatch(/^Khach_\d{5,6}$/);
    expect((await me()).guest).toBe(true);
    await expect(alice.call('setUsername', { username: 'khach_123456' })).rejects.toThrow(/username-taken/);

    // Joining a rated invitation makes it unrated; so does the matchmaker.
    const { gameId: id } = await alice.call<{ gameId: string }>('createGame', { preset: 'm10', rated: true });
    await guest.call('joinGame', { gameId: id });
    const g = await game(guest, id);
    expect([g.rated, g.uids.includes(uid)]).toEqual([false, true]);
    expect(Object.values(g.players).find((p) => p.uid === uid)).toMatchObject({ name, guest: true });
    const { gameId: own } = await guest.call<{ gameId: string }>('createGame', { preset: 'm10', rated: true });
    expect((await game(guest, own)).rated).toBe(false);
    expect(await alice.call('findMatch', { preset: 't30' })).toEqual({ queued: true });
    const m = await guest.call<{ gameId: string }>('findMatch', { preset: 't30' });
    expect((await game(guest, m.gameId)).rated).toBe(false);

    const to = alice.auth.currentUser!.uid;
    const social: [string, object][] = [['friendRequest', { to }], ['follow', { uid: to }], ['sendMessage', { to, text: 'hello' }], ['challenge', { to, preset: 'm10' }], ['commentNews', { newsId: 'x', text: 'hello' }], ['updateProfile', { bio: 'hello' }], ['postNews', { title: 'hello', body: 'x' }]];
    for (const [fn, data] of social) await expect(guest.call(fn, data), fn).rejects.toThrow(/members-only/);
    for (const [fn, data] of [['friendRequest', { to: uid }], ['sendMessage', { to: uid, text: 'hello' }], ['challenge', { to: uid, preset: 'm10' }]] as [string, object][]) await expect(alice.call(fn, data), fn).rejects.toThrow(/members-only/);
    await expect(getDoc(doc(guest.fs, 'games', id, 'private', 'state'))).rejects.toThrow();

    // Signing up: same player, same games, a name of their own.
    await linkWithCredential(guest.auth.currentUser!, EmailAuthProvider.credential(`guest${stamp}@test.dev`, 'secret123'));
    await guest.auth.currentUser!.getIdToken(true);
    await guest.call('setUsername', { username: `lan${stamp}`, country: 'VN' });
    const now = await me();
    expect(guest.auth.currentUser!.uid).toBe(uid);
    expect([now.username, now.guest, now.country]).toEqual([`lan${stamp}`, undefined, 'VN']);
    expect((await getDoc(doc(guest.fs, 'usernames', name.toLowerCase()))).exists()).toBe(false);
    await guest.call('friendRequest', { to });
    expect((await game(guest, (await guest.call<{ gameId: string }>('createGame', { preset: 'm10', rated: true })).gameId)).rated).toBe(true);
  });

  it('errors on players\' devices: counted per fault, for admins only', async () => {
    const send = async (body: unknown) => (await fetch('http://127.0.0.1:5001/demo-cota/asia-southeast1/reportError', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })).status;
    const crash = { message: `TypeError: test ${stamp}`, stack: 'at f (https://x.dev/a.js:1:2)', kind: 'page', build: 'a.js', agent: 'test' };
    expect(await Promise.all([send(crash), send(crash), send({ ...crash, build: 'b.js' })])).toEqual([200, 200, 200]);
    for (const bad of [{}, { message: 'Failed to fetch' }, 'x']) expect(await send(bad)).toBe(400);
    await expect(bob.call('listErrors', {})).rejects.toThrow(/not-admin/);
    await expect(bob.call('clearError', { id: 'x' })).rejects.toThrow(/not-admin/);
    await expect(getDocs(collection(alice.fs, 'errors'))).rejects.toThrow();
    const list = async () => (await alice.call<{ errors: { id: string; build: string; count: number }[] }>('listErrors', {})).errors;
    expect((await list()).map((e) => [e.build, e.count]).sort()).toEqual([['a.js', 2], ['b.js', 1]]);
    await alice.call('clearError', { id: (await list()).find((e) => e.build === 'a.js')!.id });
    expect((await list()).map((e) => e.build)).toEqual(['b.js']);
  });

  it('tells players on their devices when a slow game waits for them', async () => {
    const [a, b] = [alice, bob].map((c) => c.auth.currentUser!.uid);
    /** Everything sent so far, oldest first (kept by the functions instead of being sent). */
    const log = async () => {
      const res = await fetch('http://127.0.0.1:8080/v1/projects/demo-cota/databases/(default)/documents/pushLog?pageSize=300', { headers: { Authorization: 'Bearer owner' } });
      const { documents = [] } = (await res.json()) as { documents?: { fields: Record<string, { stringValue?: string; integerValue?: string }> }[] };
      return documents
        .map(({ fields: f }) => ({ uid: f.uid.stringValue, kind: f.kind.stringValue, open: f.open.stringValue, body: f.body.stringValue, at: Number(f.at.integerValue) }))
        .sort((x, y) => x.at - y.at);
    };
    const tokenA = `alice-device-${stamp}-0123456789`;
    const tokenB = `bob-device-${stamp}-0123456789`;
    expect(await alice.call('savePush', { token: tokenA, lang: 'vi', on: true, first: true })).toEqual({ ok: true, sent: true });
    await bob.call('savePush', { token: tokenB, lang: 'en', on: true });
    await expect(bob.call('savePush', { token: 'no spaces allowed in here', on: true })).rejects.toThrow(/bad-token/);
    await expect(getDocs(collection(alice.fs, 'pushDevices'))).rejects.toThrow(/permission|false for 'list'|No matching allow/i);

    const { gameId: id } = await alice.call<{ gameId: string }>('createGame', { preset: 'c1', rated: false });
    await bob.call('joinGame', { gameId: id });
    const g = await game(alice, id);
    const aliceRed = g.players.red!.uid === a;
    const [red, green] = aliceRed ? [alice, bob] : [bob, alice];
    await red.call('chooseRangers', { gameId: id, cols: [0, 4] });
    await green.call('chooseRangers', { gameId: id, cols: [0, 4, 8] });
    const s = decodeState((await game(red, id)).state);
    const m = movesForPiece(s, s.board[parseTile('a1')]!).find((x) => tileName(x.to) === 'a3')!;
    await red.call('play', { gameId: id, version: (await game(red, id)).version, action: { type: 'move', key: moveKey(m) } });
    // Five hours left: one reminder, however often the sweep comes by.
    await alice.call('sweepNow', { aheadMs: 19 * 3600_000 });
    await alice.call('sweepNow', { aheadMs: 19 * 3600_000 });
    // Bob wants no more of it.
    await bob.call('savePush', { token: tokenB, on: false });
    await alice.call('play', { gameId: id, version: (await game(alice, id)).version, action: { type: 'resign' } });

    const [redUid, greenUid] = aliceRed ? [a, b] : [b, a];
    const sent = (await log()).filter((x) => x.open === id);
    expect(sent.map((x) => [x.uid, x.kind])).toEqual([
      [a, 'joined'],
      [redUid, 'turn'],
      [greenUid, 'turn'],
      [greenUid, 'hurry'],
    ]);
    expect(sent.find((x) => x.uid === b)!.body).toMatch(/turn|left/);
  });
});
