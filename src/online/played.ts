// Counting the games people finish on their own devices (shared by the app and the server).

/** Shorter games were only tried out, not played. */
export const MIN_PLIES = 10;
export const MAX_IDS = 100;

/** The game ids of a report, or null when it is not one the app would send. */
export function newIds(raw: unknown): string[] | null {
  if (!Array.isArray(raw) || raw.length === 0 || raw.length > MAX_IDS) return null;
  const ids = [...new Set(raw)];
  return ids.every((id): id is string => typeof id === 'string' && /^[a-z0-9]{7,10}-[a-z0-9]{1,8}$/.test(id)) ? ids : null;
}

/** Finished games on this device that have not been reported yet. */
export function unreported<G extends { id: string; result: unknown; history: unknown[] }>(games: G[], reported: string[]): G[] {
  const done = new Set(reported);
  return games.filter((g) => g.result && g.history.length >= MIN_PLIES && !done.has(g.id) && newIds([g.id]));
}
