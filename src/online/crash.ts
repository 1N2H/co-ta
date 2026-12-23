// Error reports from the app (shared by the app and the server): what went wrong and where
// in the code, never who it happened to.

export interface Crash {
  message: string;
  stack: string;
  /** How it surfaced: page, promise, render or worker. */
  kind: string;
  /** The main script's file name, which tells the version of the app. */
  build: string;
  /** Browser and system. */
  agent: string;
}

/** Not our errors, or nothing to fix: other people's scripts, no connection, a closed sign-in window. */
const NOISE = /ResizeObserver loop|^Script error|-extension:\/\/|Failed to fetch|NetworkError|Load failed|network-request-failed|client is offline|popup-closed|cancelled-popup|AbortError|NotAllowedError/i;
export const isNoise = (c: Pick<Crash, 'message' | 'stack'>) => !c.message || NOISE.test(c.message) || /-extension:\/\//.test(c.stack);

/** Addresses lose what comes after "?" (an invitation's game id), and e-mail addresses go. */
const scrub = (v: unknown, max: number) =>
  (typeof v === 'string' ? v : '')
    .slice(0, max * 2)
    .replace(/[^\s@<>()"']+@[^\s@<>()"']+\.[^\s@<>()"':]+/g, '[email]')
    .replace(/(https?:\/\/[^\s?#)]+)[?#][^\s):]*/g, '$1')
    .slice(0, max)
    .trim();

export function cleanCrash(raw: unknown): Crash | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const r = raw as Partial<Record<keyof Crash, unknown>>;
  const c = { message: scrub(r.message, 300), stack: scrub(r.stack, 2000), kind: scrub(r.kind, 20), build: scrub(r.build, 60), agent: scrub(r.agent, 200) };
  return isNoise(c) ? null : c;
}

/** The same fault gives the same text, whatever numbers are in its message. */
export const sameFault = (c: Crash) => [c.message.replace(/\d+/g, '#'), c.stack.split('\n').find((l) => /:\d+:\d+/.test(l))?.trim() ?? '', c.build].join('\n');
