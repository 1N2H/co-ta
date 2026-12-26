import { ShoutCounter, isVoice, peakDb } from './shout';

/**
 * "HURRAH!!" detection from the microphone.
 *
 * The shout must be a voice that peaks at the threshold below and lasts a moment (see
 * shout.ts): whispering, tapping or blowing does not count. The first requirement was 0 dBFS
 * (with -10, -20 and -30 for higher tiers); the author now wants -10 dBFS for everyone.
 *
 * Without a microphone (none present, or access refused) the shout counts as
 * -99 dBFS, so it fails and the charge is spent (author's ruling). The player is
 * warned before starting and may still cancel then.
 */
// Was -1, then -3 (the author's phone peaks at -2.5 dBFS on a full shout); -10 since 26/12/2026 (author).
export const HURRAH_THRESHOLD_DBFS = -10;
export const NO_MIC_DBFS = -99;
/** Time allowed for one shout, and for three shouts (author: 7 seconds). */
export const SINGLE_MS = 3500;
export const TRIPLE_MS = 7000;

/** false when the device has no audio input at all; null when it cannot tell. */
export async function hasMicrophone(): Promise<boolean | null> {
  const md = typeof navigator !== 'undefined' ? navigator.mediaDevices : undefined;
  if (!md?.getUserMedia) return false;
  if (!md.enumerateDevices) return null;
  try {
    const list = await md.enumerateDevices();
    return list.some((d) => d.kind === 'audioinput');
  } catch {
    return null;
  }
}

export type HurrahResult = 'ok' | 'quiet' | 'no-mic' | 'cancelled';

/** Called for every block of sound: level in dBFS, shouts so far, and how much of the current one is done (0 to 1). */
type OnLevel = (db: number, counted: number, progress: number) => void;

export interface HurrahOptions {
  /** Number of distinct shouts needed: 1 for a single charge, 3 for a triple. */
  shouts: number;
  timeoutMs?: number;
  onLevel?: OnLevel;
  signal?: AbortSignal;
}

/**
 * Listens until `done` says so or the signal is aborted. Resolves with false when aborted
 * and null without a usable microphone.
 */
async function listen(onLevel: OnLevel, done: (counted: number, elapsed: number) => boolean, signal?: AbortSignal): Promise<boolean | null> {
  let stream: MediaStream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false },
    });
  } catch {
    return null;
  }
  const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  const ctx = new Ctx();
  const analyser = ctx.createAnalyser();
  analyser.fftSize = 2048;
  ctx.createMediaStreamSource(stream).connect(analyser);
  // Some browsers create the context suspended; the clock starts once audio flows,
  // i.e. after the player has pressed "Allow" on a first-time permission prompt.
  if (ctx.state === 'suspended') await ctx.resume().catch(() => {});
  const buf = new Float32Array(analyser.fftSize);
  const shouts = new ShoutCounter(HURRAH_THRESHOLD_DBFS);
  const start = performance.now();
  return new Promise((resolve) => {
    const end = (finished: boolean) => {
      stream.getTracks().forEach((t) => t.stop());
      void ctx.close();
      resolve(finished);
    };
    const tick = () => {
      if (signal?.aborted) return end(false);
      analyser.getFloatTimeDomainData(buf);
      const now = performance.now();
      const db = peakDb(buf);
      shouts.feed(db, isVoice(buf, ctx.sampleRate), now);
      onLevel(db, shouts.count, shouts.progress);
      if (done(shouts.count, now - start)) end(true);
      else requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
}

/**
 * Microphone test: reports the live level and the shouts that would count until stopped,
 * so a player can see whether their device can do it. Resolves with false without a
 * usable microphone.
 */
export const micTest = async (onLevel: OnLevel, signal: AbortSignal): Promise<boolean> => (await listen(onLevel, () => false, signal)) !== null;

export async function listenForHurrah(o: HurrahOptions): Promise<HurrahResult> {
  const timeout = o.timeoutMs ?? (o.shouts > 1 ? TRIPLE_MS : SINGLE_MS);
  let heard = 0;
  const finished = await listen(
    (db, counted, progress) => {
      heard = counted;
      o.onLevel?.(db, counted, progress);
    },
    (counted, elapsed) => counted >= o.shouts || elapsed > timeout,
    o.signal,
  );
  if (finished === null) {
    o.onLevel?.(NO_MIC_DBFS, 0, 0);
    return 'no-mic';
  }
  if (!finished) return 'cancelled';
  return heard >= o.shouts ? 'ok' : 'quiet';
}
