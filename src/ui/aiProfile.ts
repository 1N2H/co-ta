import { useEffect, useSyncExternalStore } from 'react';
import { DEFAULT_WEIGHTS, type Weights } from '../engine';
import { onProductionHost } from '../firebase/config';
import { cleanWeights, type AiInfo } from '../online/learn';
import { uncounted } from '../online/played';
import { listGames } from './archive';

/**
 * What the computer opponent has learned on the server, kept on the device so that it also
 * plays that way offline. Refreshed at most once a day; a plain request, without Firebase.
 */
const KEY = 'cota.ai';
const DAY = 86_400_000;
const SERVER = import.meta.env.VITE_EMULATORS === '1' ? 'http://127.0.0.1:5001/demo-cota/asia-southeast1' : 'https://asia-southeast1-co-ta-65320.cloudfunctions.net';
const available = import.meta.env.VITE_EMULATORS === '1' || (import.meta.env.VITE_ONLINE === '1' && onProductionHost());

const count = (v: unknown) => (typeof v === 'number' && Number.isInteger(v) && v >= 0 ? v : 0);
const clean = (x: Partial<AiInfo>): AiInfo => ({ version: Math.max(1, count(x.version)), weights: cleanWeights(x.weights), logged: count(x.logged), selfPlayed: count(x.selfPlayed), played: Math.max(count(x.played), count(x.logged)) });

let info: AiInfo | null = null;
let fetchedAt = 0;
const listeners = new Set<() => void>();
try {
  const v = JSON.parse(localStorage.getItem(KEY) || 'null') as { at: number; info: AiInfo } | null;
  if (v) [info, fetchedAt] = [clean(v.info), v.at];
} catch {
  /* nothing kept yet */
}

export const learnedWeights = (): Weights => info?.weights ?? DEFAULT_WEIGHTS;

function keep(next: AiInfo) {
  info = next;
  listeners.forEach((l) => l());
  try {
    localStorage.setItem(KEY, JSON.stringify({ at: fetchedAt, info }));
  } catch {
    /* storage unavailable */
  }
}

export async function refreshAi(maxAge = DAY): Promise<AiInfo | null> {
  if (!available || !navigator.onLine || Date.now() - fetchedAt < maxAge) return info;
  try {
    const res = await fetch(`${SERVER}/aiInfo`);
    if (!res.ok) return info;
    const next = clean((await res.json()) as Partial<AiInfo>);
    fetchedAt = Date.now();
    // The server's answer may be some minutes old: never count backwards.
    keep({ ...next, played: Math.max(next.played, info?.played ?? 0) });
  } catch {
    /* offline or not deployed yet: keep what we have */
  }
  return info;
}

const COUNTED = 'cota.counted';
let reporting = false;

/** Tell the server about games finished on this device, once each (also those from before, or played offline). */
export async function reportGames(): Promise<void> {
  if (!available || !navigator.onLine || reporting) return;
  reporting = true;
  try {
    const games = listGames();
    const done = JSON.parse(localStorage.getItem(COUNTED) || '[]') as string[];
    const ids = uncounted(games, done);
    if (ids.length === 0) return;
    const res = await fetch(`${SERVER}/countGames`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ ids }) });
    if (!res.ok) return;
    const here = new Set(games.map((g) => g.id));
    localStorage.setItem(COUNTED, JSON.stringify([...done.filter((id) => here.has(id)), ...ids]));
    const played = count(((await res.json()) as Partial<AiInfo>).played);
    keep({ ...(info ?? clean({})), played: Math.max(played, info?.played ?? 0) });
  } catch {
    /* offline or not deployed yet: next time */
  } finally {
    reporting = false;
  }
}

/** The public numbers, no older than a few minutes. */
export function useAiInfo(): AiInfo | null {
  useEffect(() => {
    void refreshAi(2 * 60_000);
  }, []);
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => void listeners.delete(l);
    },
    () => info,
  );
}
