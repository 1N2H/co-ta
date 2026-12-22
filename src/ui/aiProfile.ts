import { useEffect, useState } from 'react';
import { DEFAULT_WEIGHTS, type Weights } from '../engine';
import { onProductionHost } from '../firebase/config';
import { cleanWeights, type AiInfo } from '../online/learn';

/**
 * What the computer opponent has learned on the server, kept on the device so that it also
 * plays that way offline. Refreshed at most once a day; a plain request, without Firebase.
 */
const KEY = 'cota.ai';
const DAY = 86_400_000;
const URL_ =
  import.meta.env.VITE_EMULATORS === '1'
    ? 'http://127.0.0.1:5001/demo-cota/asia-southeast1/aiInfo'
    : 'https://asia-southeast1-co-ta-65320.cloudfunctions.net/aiInfo';
const available = import.meta.env.VITE_EMULATORS === '1' || (import.meta.env.VITE_ONLINE === '1' && onProductionHost());

const count = (v: unknown) => (typeof v === 'number' && Number.isInteger(v) && v >= 0 ? v : 0);
const clean = (x: Partial<AiInfo>): AiInfo => ({ version: Math.max(1, count(x.version)), weights: cleanWeights(x.weights), logged: count(x.logged), selfPlayed: count(x.selfPlayed) });

let info: AiInfo | null = null;
let fetchedAt = 0;
try {
  const v = JSON.parse(localStorage.getItem(KEY) || 'null') as { at: number; info: AiInfo } | null;
  if (v) [info, fetchedAt] = [clean(v.info), v.at];
} catch {
  /* nothing kept yet */
}

export const learnedWeights = (): Weights => info?.weights ?? DEFAULT_WEIGHTS;

export async function refreshAi(maxAge = DAY): Promise<AiInfo | null> {
  if (!available || !navigator.onLine || Date.now() - fetchedAt < maxAge) return info;
  try {
    const res = await fetch(URL_);
    if (!res.ok) return info;
    info = clean((await res.json()) as Partial<AiInfo>);
    fetchedAt = Date.now();
    localStorage.setItem(KEY, JSON.stringify({ at: fetchedAt, info }));
  } catch {
    /* offline or not deployed yet: keep what we have */
  }
  return info;
}

/** For the Help page: numbers no older than a few minutes. */
export function useAiInfo(): AiInfo | null {
  const [v, setV] = useState(info);
  useEffect(() => {
    void refreshAi(10 * 60_000).then(setV);
  }, []);
  return v;
}
