/**
 * "HURRAH!!" detection from the microphone.
 *
 * Requirement (req doc, Regular tier): the shout must reach 0 dBFS. A signal
 * that clips sits just under full scale, so the check uses a small margin.
 * Higher tiers will lower the threshold (-10, -20, -30 dBFS) once accounts exist.
 */
export const HURRAH_THRESHOLD_DBFS = -1;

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

export async function listenForHurrah(o: HurrahOptions): Promise<HurrahResult> {
  const threshold = o.thresholdDb ?? HURRAH_THRESHOLD_DBFS;
  const timeout = o.timeoutMs ?? (o.shouts > 1 ? 6000 : 3500);
  let stream: MediaStream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false },
    });
  } catch {
    return 'no-mic';
  }
  const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  const ctx = new Ctx();
  const src = ctx.createMediaStreamSource(stream);
  const analyser = ctx.createAnalyser();
  analyser.fftSize = 2048;
  src.connect(analyser);
  const buf = new Float32Array(analyser.fftSize);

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
      let peak = 0;
      for (const v of buf) peak = Math.max(peak, Math.abs(v));
      const db = peak > 0 ? 20 * Math.log10(peak) : -100;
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
