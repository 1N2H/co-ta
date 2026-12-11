import { useEffect, useState } from 'react';
import { collection, doc, limit, onSnapshot, orderBy, query, where, type QueryConstraint } from 'firebase/firestore';
import { fb } from '../../firebase/client';
import { LIMITS, dayKey, emptyUsage, type Usage } from '../../online/community';

export interface Person {
  uid: string;
  name: string;
  since: number;
  nickname?: string;
}
export interface FriendRequest {
  id: string;
  from: string;
  fromName: string;
  to: string;
  toName: string;
  createdAt: number;
}
export interface Chat {
  id: string;
  members: string[];
  names: Record<string, string>;
  avatars?: Record<string, string | null>;
  lastText: string;
  lastFrom: string;
  lastAt: number;
  unread?: Record<string, number>;
}
export interface Challenge {
  id: string;
  from: string;
  fromName: string;
  fromRating?: number;
  to: string;
  toName: string;
  preset: string;
  status: 'pending' | 'accepted' | 'declined' | 'cancelled';
  gameId?: string;
  createdAt: number;
}

function useList<T>(path: string[] | null, ...constraints: QueryConstraint[]): T[] {
  const [rows, setRows] = useState<T[]>([]);
  const key = path ? path.join('/') + JSON.stringify(constraints.map((c) => c.type)) : '';
  useEffect(() => {
    if (!path) return;
    const [first, ...rest] = path;
    return onSnapshot(
      query(collection(fb().db, first, ...rest), ...constraints),
      (s) => setRows(s.docs.map((d) => ({ id: d.id, ...d.data() }) as T)),
      () => setRows([]),
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return rows;
}

export const useFriends = (uid: string) => useList<Person>(['users', uid, 'friends'], limit(200));
export const useFollowing = (uid: string) => useList<Person>(['users', uid, 'following'], limit(200));
export const useFans = (uid: string) => useList<Person>(['users', uid, 'fans'], limit(200));
export const useBlocked = (uid: string) => useList<Person>(['users', uid, 'blocked'], limit(500));

export function useRequests(uid: string) {
  const incoming = useList<FriendRequest>(['friendRequests'], where('to', '==', uid));
  const outgoing = useList<FriendRequest>(['friendRequests'], where('from', '==', uid));
  return { incoming, outgoing };
}

export const useChats = (uid: string) => useList<Chat>(['chats'], where('members', 'array-contains', uid), orderBy('lastAt', 'desc'), limit(50));

export function useChallenges(uid: string) {
  const incoming = useList<Challenge>(['challenges'], where('to', '==', uid), where('status', '==', 'pending'));
  const outgoing = useList<Challenge>(['challenges'], where('from', '==', uid), where('status', 'in', ['pending', 'accepted']));
  return { incoming, outgoing };
}

/** What is left of today's allowances (Regular tier). */
export function useAllowance(uid: string) {
  const [u, setU] = useState<Usage>(emptyUsage());
  const day = dayKey(Date.now());
  useEffect(
    () =>
      onSnapshot(
        doc(fb().db, 'users', uid, 'usage', day),
        (s) => setU(s.exists() ? { ...emptyUsage(), ...(s.data() as Usage) } : emptyUsage()),
        () => setU(emptyUsage()),
      ),
    [uid, day],
  );
  const L = LIMITS.regular;
  return {
    friend: Math.max(0, L.friend - u.friend),
    fan: Math.max(0, L.fan - u.fan),
    chat: Math.max(0, L.chatWith - u.chatWith.length),
    comment: Math.max(0, L.comment - u.comment),
    chatWith: u.chatWith,
  };
}
