// Notifications on a player's device: what is worth one, and what it says. Few on purpose:
// only when somebody waits for this player, never to call them back to the app.

import type { Side } from '../engine';
import { decodeState, type PublicGame } from './protocol';
import { actorOf } from './server';

export type PushLang = 'vi' | 'en';
export type NoticeKind = 'on' | 'found' | 'joined' | 'turn' | 'hurry' | 'won' | 'lost' | 'drawn' | 'challenge' | 'accepted' | 'rematch';

export interface Notice {
  uid: string;
  kind: NoticeKind;
  /** The other player's name. */
  who?: string;
  gameId?: string;
}

/** What the service worker receives (strings only). */
export interface PushData {
  title: string;
  body: string;
  /** A game to open; without it the lobby. */
  open: string;
  /** A newer notification with the same tag takes the place of the older one. */
  tag: string;
}

/** A slow game's last hours: the player is reminded once. */
export const HURRY_MS = 6 * 3600_000;

const TEXT: Record<PushLang, Record<NoticeKind, (who: string) => [string, string]>> = {
  vi: {
    on: () => ['Đã bật thông báo', 'Cờ Ta sẽ báo khi tới lượt bạn trong ván đánh chậm.'],
    found: (w) => ['Đã có đối thủ!', `Ván đánh chậm với ${w} chờ bạn chọn Biệt kích.`],
    joined: (w) => ['Có người vào phòng', `${w} đã vào ván của bạn.`],
    turn: (w) => ['Đến lượt bạn', `${w} đã đi. Mời bạn đi tiếp.`],
    hurry: (w) => ['Sắp hết giờ', `Ván với ${w} còn chưa tới 6 giờ cho nước của bạn.`],
    won: (w) => ['Bạn thắng!', `Ván với ${w} đã kết thúc.`],
    lost: (w) => ['Ván đã kết thúc', `${w} đã thắng ván này.`],
    drawn: (w) => ['Ván hoà', `Ván với ${w} đã kết thúc.`],
    challenge: (w) => ['Có lời thách đấu', `${w} thách đấu bạn.`],
    accepted: (w) => ['Ván mới đã mở', `${w} đã nhận lời. Mời bạn chọn Biệt kích.`],
    rematch: (w) => ['Đấu lại?', `${w} muốn đấu lại với bạn.`],
  },
  en: {
    on: () => ['Notifications are on', 'Cờ Ta will tell you when it is your move in a slow game.'],
    found: (w) => ['Opponent found!', `Your slow game with ${w} is waiting for you to choose your Rangers.`],
    joined: (w) => ['Someone joined your room', `${w} has joined your game.`],
    turn: (w) => ['Your move', `${w} has moved. It is your turn.`],
    hurry: (w) => ['Time is running out', `Less than 6 hours left for your move against ${w}.`],
    won: (w) => ['You won!', `Your game with ${w} is over.`],
    lost: (w) => ['Game over', `${w} won this game.`],
    drawn: (w) => ['A draw', `Your game with ${w} is over.`],
    challenge: (w) => ['You have been challenged', `${w} challenges you to a game.`],
    accepted: (w) => ['A new game is open', `${w} has accepted. Choose your Rangers.`],
    rematch: (w) => ['Another game?', `${w} would like a rematch.`],
  },
};

export function pushData(n: Notice, lang: PushLang): PushData {
  const [title, body] = TEXT[lang][n.kind](n.who ?? '—');
  return { title, body, open: n.gameId ?? '', tag: n.gameId ?? n.kind };
}

const isSlow = (g: PublicGame) => g.clock.config.kind === 'corr';
/** The side everybody waits for, once the game is on. */
const awaited = (g: PublicGame): Side | null => (g.status === 'active' && !g.result ? actorOf(decodeState(g.state), g.clock.takeover) : null);
const other = (s: Side): Side => (s === 'red' ? 'green' : 'red');

/** Whom to tell after a change to a slow game. `by` made the change and needs no telling (null: time ran out). */
export function noticesAfter(gameId: string, before: PublicGame, after: PublicGame, by: string | null): Notice[] {
  if (!isSlow(after)) return [];
  const to = (side: Side, kind: NoticeKind): Notice[] => {
    const uid = after.players[side]?.uid;
    return uid && uid !== by ? [{ uid, kind, who: after.players[other(side)]?.name, gameId }] : [];
  };
  if (after.result) {
    if (before.result) return [];
    const { winner } = after.result;
    return (['red', 'green'] as Side[]).flatMap((s) => to(s, winner === null ? 'drawn' : winner === s ? 'won' : 'lost'));
  }
  const now = awaited(after);
  return now && now !== awaited(before) ? to(now, 'turn') : [];
}

/** The player of a slow game to remind, or null. */
export function reminder(gameId: string, g: PublicGame, now: number): Notice | null {
  const side = awaited(g);
  if (!side || !isSlow(g) || !g.deadline || g.deadline <= now || g.deadline - now > HURRY_MS || g.reminded === g.deadline) return null;
  return { uid: g.players[side]!.uid, kind: 'hurry', who: g.players[other(side)]?.name, gameId };
}
