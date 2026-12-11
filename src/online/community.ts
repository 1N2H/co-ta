// Community rules shared by the client and Cloud Functions (requirement doc §5 "Social & community").

import { hasProfanity } from './profile';

export type Tier = 'regular' | 'silver' | 'pearl' | 'gold';

/** Daily allowances per tier. Infinity = unlimited. Only 'regular' exists until paid tiers launch. */
export const LIMITS: Record<Tier, { friend: number; fan: number; chatWith: number; comment: number; voteWeight: number }> = {
  regular: { friend: 1, fan: 2, chatWith: 5, comment: 4, voteWeight: 1 },
  silver: { friend: 3, fan: 6, chatWith: 15, comment: 10, voteWeight: 2 },
  pearl: { friend: 10, fan: 20, chatWith: 50, comment: 15, voteWeight: 6 },
  gold: { friend: Infinity, fan: Infinity, chatWith: Infinity, comment: 25, voteWeight: 24 },
};

export const tierOf = (p: { tier?: string } | undefined): Tier =>
  p?.tier === 'silver' || p?.tier === 'pearl' || p?.tier === 'gold' ? p.tier : 'regular';

/** Calendar day in Vietnam (UTC+7), used for daily allowances. */
export const dayKey = (now: number) => new Date(now + 7 * 3600_000).toISOString().slice(0, 10);

export interface Usage {
  friend: number;
  fan: number;
  comment: number;
  /** Accounts messaged today. */
  chatWith: string[];
}

export const emptyUsage = (): Usage => ({ friend: 0, fan: 0, comment: 0, chatWith: [] });

export class LimitError extends Error {
  code: string;
  constructor(code: string) {
    super(code);
    this.code = code;
  }
}

/** Spend one action of a kind; throws `limit-<kind>` when today's allowance is used up. */
export function spend(u: Usage, kind: 'friend' | 'fan' | 'comment', tier: Tier): Usage {
  if (u[kind] >= LIMITS[tier][kind]) throw new LimitError(`limit-${kind}`);
  return { ...u, [kind]: u[kind] + 1 };
}

/** Messaging someone new today counts against the daily number of chat partners. */
export function spendChat(u: Usage, other: string, tier: Tier): Usage {
  if (u.chatWith.includes(other)) return u;
  if (u.chatWith.length >= LIMITS[tier].chatWith) throw new LimitError('limit-chat');
  return { ...u, chatWith: [...u.chatWith, other] };
}

export const chatIdOf = (a: string, b: string) => (a < b ? `${a}_${b}` : `${b}_${a}`);

export const MAX_MESSAGE = 500;
export const MAX_NICKNAME = 20;
export const MAX_COMMENT = 500;

export function checkText(text: string, max: number): string | null {
  const t = text.trim();
  if (!t) return 'empty';
  if (t.length > max) return 'too-long';
  return hasProfanity(t) ? 'inappropriate' : null;
}

export const REPORT_REASONS = ['cheating', 'abuse', 'spam', 'inappropriate-profile', 'stalling', 'other'] as const;
export type ReportReason = (typeof REPORT_REASONS)[number];

export type Role = 'admin' | 'mod' | 'guide';
export const isStaff = (role: string | undefined): role is Role => role === 'admin' || role === 'mod' || role === 'guide';

export const NEWS_SECTIONS = ['news', 'guide', 'event', 'update'] as const;

/** Challenges count double (requirement doc §7B). */
export const CHALLENGE_MULTIPLIER = 2;
