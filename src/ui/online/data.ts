import { useEffect, useState } from 'react';
import { collection, doc, limit, onSnapshot, orderBy, query, where } from 'firebase/firestore';
import { actorOf, decodeState, type PublicGame, type RatingPoint, type UserProfile } from '../../online/protocol';
import { fb } from '../../firebase/client';
import type { Side } from '../../engine';

export function useProfile(uid: string | null) {
  const [p, setP] = useState<UserProfile | null | undefined>(undefined);
  useEffect(() => {
    if (!uid) return;
    return onSnapshot(
      doc(fb().db, 'users', uid),
      (s) => setP(s.exists() ? (s.data() as UserProfile) : null),
      () => setP(null),
    );
  }, [uid]);
  return p;
}

export function useRatingPoints(uid: string) {
  const [pts, setPts] = useState<RatingPoint[]>([]);
  useEffect(
    () =>
      onSnapshot(
        query(collection(fb().db, 'users', uid, 'ratings'), orderBy('at', 'asc'), limit(500)),
        (s) => setPts(s.docs.map((d) => d.data() as RatingPoint)),
        () => setPts([]),
      ),
    [uid],
  );
  return pts;
}

export interface GameRow {
  id: string;
  g: PublicGame;
  side: Side;
  outcome: 'win' | 'loss' | 'draw' | null;
  opponent?: { uid: string; name: string; rating: number };
  /** Active game waiting for this player's decision. */
  yourMove: boolean;
}

const myMove = (g: PublicGame, side: Side) => g.status === 'active' && actorOf(decodeState(g.state), g.clock.takeover) === side;

/**
 * How many games wait for this player's move (the badge on the lobby tab). Asks only for
 * games being played: the whole history would be downloaded on every sign-in otherwise.
 */
export function useYourMoves(uid: string): number {
  const [n, setN] = useState(0);
  useEffect(
    () =>
      onSnapshot(
        query(collection(fb().db, 'games'), where('uids', 'array-contains', uid), where('status', '==', 'active'), limit(50)),
        (s) =>
          setN(
            s.docs.filter((d) => {
              const g = d.data() as PublicGame;
              return myMove(g, g.players.red?.uid === uid ? 'red' : 'green');
            }).length,
          ),
        () => setN(0),
      ),
    [uid],
  );
  return n;
}

/** Latest games of a player (newest first). */
export function useGames(uid: string, max = 100) {
  const [rows, setRows] = useState<GameRow[] | null>(null);
  useEffect(
    () =>
      onSnapshot(
        query(collection(fb().db, 'games'), where('uids', 'array-contains', uid), orderBy('updatedAt', 'desc'), limit(max)),
        (s) =>
          setRows(
            s.docs.map((d) => {
              const g = d.data() as PublicGame;
              const side: Side = g.players.red?.uid === uid ? 'red' : 'green';
              const opp = side === 'red' ? g.players.green : g.players.red;
              const outcome = g.result ? (g.result.winner === null ? 'draw' : g.result.winner === side ? 'win' : 'loss') : null;
              const yourMove = myMove(g, side);
              return { id: d.id, g, side, outcome, opponent: opp, yourMove };
            }),
          ),
        () => setRows([]),
      ),
    [uid, max],
  );
  return rows;
}

export interface OpeningStat {
  san: string;
  games: number;
  win: number;
  draw: number;
  loss: number;
}

/** Group finished games by the player's own first move. */
export function openingStats(rows: GameRow[]): OpeningStat[] {
  const map = new Map<string, OpeningStat>();
  for (const r of rows) {
    if (!r.outcome) continue;
    const hist = decodeState(r.g.state).history;
    const first = hist.find((h) => h.side === r.side && h.move.kind !== 'skip');
    if (!first) continue;
    const st = map.get(first.san) ?? { san: first.san, games: 0, win: 0, draw: 0, loss: 0 };
    st.games++;
    st[r.outcome]++;
    map.set(first.san, st);
  }
  return [...map.values()].sort((a, b) => b.games - a.games).slice(0, 10);
}
