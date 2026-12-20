import { beforeAll, describe, expect, it } from 'vitest';
import { initializeApp } from 'firebase/app';
import { connectAuthEmulator, createUserWithEmailAndPassword, getAuth } from 'firebase/auth';
import { collection, connectFirestoreEmulator, doc, getDoc, getDocs, getFirestore, query, where } from 'firebase/firestore';
import { connectFunctionsEmulator, getFunctions, httpsCallable } from 'firebase/functions';
import { LIMITS } from '../src/online/community';

const stamp = Date.now() % 100000;

function client(name: string) {
  const app = initializeApp({ projectId: 'demo-cota', apiKey: 'demo-key', authDomain: 'demo-cota.firebaseapp.com' }, `${name}-c`);
  const auth = getAuth(app);
  connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
  const fs = getFirestore(app);
  connectFirestoreEmulator(fs, '127.0.0.1', 8080);
  const fn = getFunctions(app, 'asia-southeast1');
  connectFunctionsEmulator(fn, '127.0.0.1', 5001);
  const call = <T = unknown>(n: string, data: unknown) => httpsCallable(fn, n)(data).then((r) => r.data as T);
  const uid = () => auth.currentUser!.uid;
  return { auth, fs, call, uid, name: `${name}${stamp}` };
}

const carol = client('carol');
const dave = client('dave');
const eve = client('eve');
const denied = /permission|false for|No matching allow|Property .* is undefined/i;

/** Emulator-only admin write (bypasses rules), used to appoint a staff member. */
async function setRoleDirect(uid: string, role: string) {
  const url = `http://127.0.0.1:8080/v1/projects/demo-cota/databases/(default)/documents/users/${uid}?updateMask.fieldPaths=role`;
  const res = await fetch(url, {
    method: 'PATCH',
    headers: { Authorization: 'Bearer owner', 'Content-Type': 'application/json' },
    body: JSON.stringify({ fields: { role: { stringValue: role } } }),
  });
  if (!res.ok) throw new Error(await res.text());
}

describe('community through the emulators', () => {
  beforeAll(async () => {
    for (const c of [carol, dave, eve]) {
      await createUserWithEmailAndPassword(c.auth, `${c.name}@test.dev`, 'secret123');
      await c.call('setUsername', { username: c.name, country: 'VN' });
    }
  });

  it('friends: request, accept, nickname', async () => {
    expect(await carol.call('friendRequest', { to: dave.uid() })).toEqual({ requested: true });
    const incoming = await getDocs(query(collection(dave.fs, 'friendRequests'), where('to', '==', dave.uid())));
    expect(incoming.docs.map((d) => d.data().fromName)).toEqual([carol.name]);
    await expect(getDocs(query(collection(eve.fs, 'friendRequests'), where('to', '==', dave.uid())))).rejects.toThrow(denied);
    await dave.call('answerFriend', { from: carol.uid(), accept: true });
    expect((await getDoc(doc(carol.fs, 'users', carol.uid(), 'friends', dave.uid()))).exists()).toBe(true);
    expect((await getDoc(doc(dave.fs, 'users', dave.uid(), 'friends', carol.uid()))).exists()).toBe(true);
    await carol.call('setNickname', { uid: dave.uid(), kind: 'friend', nickname: 'Đại ca' });
    await dave.call('setNickname', { uid: carol.uid(), kind: 'friend', nickname: 'Cô Ba' });
    const f = (await getDoc(doc(carol.fs, 'users', carol.uid(), 'friends', dave.uid()))).data()!;
    expect(f.nickname).toBe('Đại ca');
  });

  it('fans: follow and unfollow', async () => {
    await carol.call('follow', { uid: eve.uid() });
    expect((await getDoc(doc(eve.fs, 'users', eve.uid()))).data()!.fans).toBe(1);
    await carol.call('follow', { uid: eve.uid(), follow: false });
    expect((await getDoc(doc(eve.fs, 'users', eve.uid()))).data()!.fans).toBe(0);
    await expect(carol.call('follow', { uid: eve.uid(), follow: false })).rejects.toThrow(/not-following/);
    await expect(eve.call('follow', { uid: eve.uid() })).rejects.toThrow(/bad-user/);
  });

  it('private messages are readable by the two members only', async () => {
    const { chatId } = await carol.call<{ chatId: string }>('sendMessage', { to: dave.uid(), text: 'Đánh một ván không?' });
    await dave.call('sendMessage', { to: carol.uid(), text: 'Ok, thách đấu đi!' });
    const msgs = await getDocs(collection(dave.fs, 'chats', chatId, 'messages'));
    expect(msgs.size).toBe(2);
    expect((await getDoc(doc(carol.fs, 'chats', chatId))).data()!.unread[carol.uid()]).toBe(1);
    await carol.call('markChatRead', { chatId });
    expect((await getDoc(doc(carol.fs, 'chats', chatId))).data()!.unread[carol.uid()]).toBe(0);
    await expect(getDocs(collection(eve.fs, 'chats', chatId, 'messages'))).rejects.toThrow(denied);
    await expect(carol.call('sendMessage', { to: dave.uid(), text: 'đồ vcl' })).rejects.toThrow(/text-inappropriate/);
  });

  it('challenges start a rated game whose rating change counts double', async () => {
    const { id } = await carol.call<{ id: string }>('challenge', { to: dave.uid(), preset: 'm10' });
    await expect(carol.call('challenge', { to: dave.uid(), preset: 'm10' })).rejects.toThrow(/already-challenged/);
    const pending = await getDocs(query(collection(dave.fs, 'challenges'), where('to', '==', dave.uid()), where('status', '==', 'pending')));
    expect(pending.size).toBe(1);
    await expect(eve.call('answerChallenge', { id, accept: true })).rejects.toThrow(/no-challenge/);
    const { gameId } = await dave.call<{ gameId: string }>('answerChallenge', { id, accept: true });
    const g = (await getDoc(doc(dave.fs, 'games', gameId))).data()!;
    expect(g.challenge).toBe(true);
    expect(g.status).toBe('setup');
    const carolRed = g.players.red.uid === carol.uid();
    await carol.call('chooseRangers', { gameId, cols: carolRed ? [0, 2] : [0, 2, 4] });
    await dave.call('chooseRangers', { gameId, cols: carolRed ? [0, 2, 4] : [0, 2] });
    const live = (await getDoc(doc(dave.fs, 'games', gameId))).data()!;
    await dave.call('play', { gameId, version: live.version, action: { type: 'resign' } });
    const done = (await getDoc(doc(carol.fs, 'games', gameId))).data()!;
    const carolSide = done.players.red.uid === carol.uid() ? 'red' : 'green';
    // A first rated win normally gives about +160; a challenge doubles it.
    expect(done.ratingDelta[carolSide]).toBeGreaterThan(250);
  });

  it('reports need a valid reason and are private', async () => {
    await carol.call('reportUser', { uid: eve.uid(), reason: 'abuse', when: new Date().toISOString(), note: 'Chửi trong tin nhắn' });
    await expect(carol.call('reportUser', { uid: eve.uid(), reason: 'nope', when: new Date().toISOString() })).rejects.toThrow(/bad-reason/);
    await expect(getDocs(collection(carol.fs, 'reports'))).rejects.toThrow(denied);
  });

  it('news: staff post, players comment (daily limit) and vote once', async () => {
    await expect(carol.call('postNews', { title: 'Xin chào', body: 'Nội dung' })).rejects.toThrow(/not-staff/);
    await setRoleDirect(carol.uid(), 'admin');
    const { id } = await carol.call<{ id: string }>('postNews', {
      title: 'Giải đấu tháng 12',
      body: 'Đăng ký trước ngày 20.',
      section: 'event',
      poll: { question: 'Bạn thích thời gian nào?', options: ['5 phút', '10 phút'] },
    });
    for (let i = 0; i < LIMITS.regular.comment; i++) await dave.call('commentNews', { newsId: id, text: `Bình luận ${i + 1}` });
    await expect(dave.call('commentNews', { newsId: id, text: 'Thêm một' })).rejects.toThrow(/limit-comment/);
    await dave.call('voteNews', { newsId: id, option: 1 });
    await expect(dave.call('voteNews', { newsId: id, option: 0 })).rejects.toThrow(/already-voted/);
    const n = (await getDoc(doc(eve.fs, 'news', id))).data()!;
    expect(n.comments).toBe(LIMITS.regular.comment);
    expect(n.poll.options[1].votes).toBe(1);
    // Admins appoint guides; others cannot.
    await carol.call('setRole', { uid: eve.uid(), role: 'guide' });
    await expect(dave.call('setRole', { uid: dave.uid(), role: 'admin' })).rejects.toThrow(/not-admin/);
  });

  it('blocking stops messages, requests and challenges, and ends the friendship', async () => {
    // carol and dave are friends from the first test
    await dave.call('block', { uid: carol.uid() });
    expect((await getDoc(doc(dave.fs, 'users', dave.uid(), 'blocked', carol.uid()))).exists()).toBe(true);
    expect((await getDoc(doc(carol.fs, 'users', carol.uid(), 'friends', dave.uid()))).exists()).toBe(false);
    await expect(carol.call('sendMessage', { to: dave.uid(), text: 'Alo?' })).rejects.toThrow(/blocked/);
    await expect(carol.call('friendRequest', { to: dave.uid() })).rejects.toThrow(/blocked/);
    await expect(carol.call('challenge', { to: dave.uid(), preset: 'm10' })).rejects.toThrow(/blocked/);
    await expect(dave.call('sendMessage', { to: carol.uid(), text: 'Hi' })).rejects.toThrow(/you-blocked/);
    // The block list is private.
    await expect(getDoc(doc(carol.fs, 'users', dave.uid(), 'blocked', carol.uid()))).rejects.toThrow(denied);
    await dave.call('block', { uid: carol.uid(), block: false });
    await carol.call('sendMessage', { to: dave.uid(), text: 'Làm lành nhé' });
  });
});
