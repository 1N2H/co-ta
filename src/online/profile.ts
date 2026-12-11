// Profile rules shared by the client and Cloud Functions (requirement doc §5 "Edit profile", Regular tier).

import type { PieceType } from '../engine';

/** Default avatars (Regular tier: choose from defaults): a piece symbol on a coloured tile. */
export const AVATAR_PIECES: PieceType[] = ['L', 'A', 'M', 'C', 'H', 'E', 'G', 'K', 'S', 'B', 'P', 'T'];
export const AVATAR_COLORS: Record<string, string> = {
  red: '#d8232a',
  green: '#1d8a3c',
  blue: '#1f6fd1',
  gold: '#c98d1c',
  purple: '#7b3fb8',
  ink: '#2b2118',
};
export const AVATARS = AVATAR_PIECES.flatMap((p) => Object.keys(AVATAR_COLORS).map((c) => `${p}-${c}`));
export const DEFAULT_AVATAR = 'L-red';

export function parseAvatar(id: string | undefined): { piece: PieceType; color: string } {
  const [p, c] = (id && AVATARS.includes(id) ? id : DEFAULT_AVATAR).split('-');
  return { piece: p as PieceType, color: AVATAR_COLORS[c] };
}

/** ISO 3166-1 alpha-2 codes; names come from Intl.DisplayNames in the user's language. */
export const COUNTRIES =
  'VN US GB FR DE JP KR CN TW HK SG MY TH ID PH KH LA MM AU NZ CA IN RU IT ES PT NL BE CH AT SE NO DK FI PL CZ HU RO UA TR IL SA AE EG ZA NG KE MA BR AR MX CL CO PE VE IE GR BG HR RS SK SI LT LV EE IS LU MT CY BD PK LK NP MN KZ UZ IR IQ QA KW BH OM JO LB DZ TN GH ET UY PY BO EC CR PA DO CU JM'.split(
    ' ',
  );

export const flagOf = (code: string) =>
  code && code.length === 2 ? String.fromCodePoint(...[...code.toUpperCase()].map((ch) => 0x1f1e6 + ch.charCodeAt(0) - 65)) : '🌐';

// ---------------------------------------------------------------------------
// Bio (Regular: 20 words, 200 characters; scanned for inappropriate phrases)
// ---------------------------------------------------------------------------

export const BIO_LIMITS = { words: 20, chars: 200 };

/**
 * A short list of common profanity, matched as whole words with Vietnamese
 * diacritics intact (so "các", "lớn" are fine). Moderators and player reports
 * handle the rest.
 */
const BLOCKED = [
  'fuck', 'fucking', 'shit', 'bitch', 'cunt', 'asshole', 'motherfucker', 'dick', 'pussy', 'bastard',
  'địt', 'đụ', 'lồn', 'cặc', 'buồi', 'đéo', 'đĩ', 'đm', 'đcm', 'đmm', 'vcl', 'vkl', 'vl', 'clm', 'cmm', 'cl',
];

export const wordCount = (s: string) => s.trim().split(/\s+/).filter(Boolean).length;

/** null when acceptable, otherwise an error code. */
export function checkBio(bio: string): string | null {
  if (bio.length > BIO_LIMITS.chars) return 'bio-too-long';
  if (wordCount(bio) > BIO_LIMITS.words) return 'bio-too-many-words';
  if (hasProfanity(bio)) return 'bio-inappropriate';
  return null;
}

/** Whole-word match against the blocked list, diacritics intact. */
export function hasProfanity(text: string): boolean {
  const words = text.toLowerCase().normalize('NFC').split(/[^\p{L}\p{N}]+/u);
  return words.some((w) => BLOCKED.includes(w));
}

// ---------------------------------------------------------------------------
// Online status (Regular: shown as is — online, idle, offline)
// ---------------------------------------------------------------------------

export type Presence = 'online' | 'idle' | 'offline';

/** lastSeen is refreshed every minute while the app is open and visible. */
export function presenceOf(lastSeenMs: number | undefined, now: number): Presence {
  if (!lastSeenMs) return 'offline';
  const age = now - lastSeenMs;
  if (age < 2.5 * 60_000) return 'online';
  if (age < 15 * 60_000) return 'idle';
  return 'offline';
}
