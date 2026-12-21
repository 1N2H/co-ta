/**
 * "HURRAH!!" detection from the microphone.
 *
 * Requirement (req doc, Regular tier): the shout must reach 0 dBFS. A signal
 * that clips sits just under full scale, so the check uses a small margin.
 * Higher tiers will lower the threshold (-10, -20, -30 dBFS) once accounts exist.
 *
 * Without a microphone (none present, or access refused) the shout counts as
 * -99 dBFS, so it fails and the charge is spent (author's ruling). The player is
 * warned before starting and may still cancel then.
 */
// Was -1 dBFS; the author's phone (Xiaomi Note 14 Pro) peaks at -2.5 dBFS on a full shout, so -3.
export const HURRAH_THRESHOLD_DBFS = -3;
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

export interface HurrahOptions {
  /** Number of distinct shouts needed: 1 for a single charge, 3 for a triple. */
  shouts: number;
  thresholdDb?: number;
  timeoutMs?: number;
  /** Live level in dBFS and shouts counted so far, for the meter. */
  onLevel?: (db: number, counted: number) => void;
  signal?: AbortSignal;
}

/** Peak level (dBFS) of one block of samples. */
function peakDb(buf: Float32Array): number {
  let peak = 0;
  for (const v of buf) peak = Math.max(peak, Math.abs(v));
  return peak > 0 ? 20 * Math.log10(peak) : -100;
}

/**
 * Microphone test: reports the live level and the loudest peak until stopped, so a
 * player can see whether their device can reach the HURRAH threshold. Resolves with
 * the loudest peak, or null without a usable microphone.
 */
export async function micTest(onLevel: (db: number, max: number) => void, signal: AbortSignal): Promise<number | null> {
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
  if (ctx.state === 'suspended') await ctx.resume().catch(() => {});
  const buf = new Float32Array(analyser.fftSize);
  let max = -100;
  return new Promise((resolve) => {
    const tick = () => {
      if (signal.aborted) {
        stream.getTracks().forEach((t) => t.stop());
        void ctx.close();
        resolve(max);
        return;
      }
      analyser.getFloatTimeDomainData(buf);
      const db = peakDb(buf);
      max = Math.max(max, db);
      onLevel(db, max);
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
}

export async function listenForHurrah(o: HurrahOptions): Promise<HurrahResult> {
  const threshold = o.thresholdDb ?? HURRAH_THRESHOLD_DBFS;
  const timeout = o.timeoutMs ?? (o.shouts > 1 ? TRIPLE_MS : SINGLE_MS);
  let stream: MediaStream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false },
    });
  } catch {
    o.onLevel?.(NO_MIC_DBFS, 0);
    return 'no-mic';
  }
  if (o.signal?.aborted) {
    stream.getTracks().forEach((t) => t.stop());
    return 'cancelled';
  }
  const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  const ctx = new Ctx();
  const src = ctx.createMediaStreamSource(stream);
  const analyser = ctx.createAnalyser();
  analyser.fftSize = 2048;
  src.connect(analyser);
  const buf = new Float32Array(analyser.fftSize);
  // Some browsers create the context suspended; the clock starts once audio flows,
  // i.e. after the player has pressed "Allow" on a first-time permission prompt.
  if (ctx.state === 'suspended') await ctx.resume().catch(() => {});

  const stop = () => {
    stream.getTracks().forEach((t) => t.stop());
    void ctx.close();
  };

  return new Promise<HurrahResult>((resolve) => {
    let counted = 0;
    let armed = true; // the voice must drop for a moment between two shouts
    let lastLoud = 0;
    const start = performance.now();
    const tick = () => {
      if (o.signal?.aborted) {
        stop();
        resolve('cancelled');
        return;
      }
      analyser.getFloatTimeDomainData(buf);
      const db = peakDb(buf);
      const now = performance.now();
      if (db >= threshold) {
        if (armed) {
          counted++;
          armed = false;
        }
        lastLoud = now;
      } else if (db >= threshold - 12) {
        lastLoud = now;
      } else if (!armed && now - lastLoud > 250) {
        armed = true;
      }
      o.onLevel?.(db, counted);
      if (counted >= o.shouts) {
        stop();
        resolve('ok');
      } else if (now - start > timeout) {
        stop();
        resolve('quiet');
      } else requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
}
