// What counts as a HURRAH: a voice, loud, held for a moment. The author wants players to
// really shout, so tapping the microphone, blowing on it, whispering or a short word do not count.

/** Voice needed in one shout, in ms ("HURRAAAH!!" easily lasts twice as long). */
export const SHOUT_MS = 250;
/** Once the peak is reached, the voice may be this much weaker for the rest of the shout, dB. */
const BODY_DB = 6;
/** How fast loud noise without a voice undoes a shout: a rough voice has gaps, a whisper is all gaps. */
const NOT_VOICE = 0.25;
/** Silence that ends a shout, ms: before it is long enough (knocks are not added up), and after. */
const BREAK_MS = 70;
const GAP_MS = 250;
/** Longest time one block of sound can stand for, ms (the page may have been held up). */
const MAX_BLOCK_MS = 60;

/** Peak level (dBFS) of one block of samples. */
export function peakDb(buf: Float32Array): number {
  let peak = 0;
  for (const v of buf) peak = Math.max(peak, Math.abs(v));
  return peak > 0 ? 20 * Math.log10(peak) : -100;
}

/**
 * Is this block a voice? The vocal cords repeat the same wave 70 to 1000 times a second;
 * a whisper, a breath, wind or a tap repeats nothing. Compares the block with itself
 * 5 to 15 ms later, where every voice has repeated at least once.
 */
export function isVoice(buf: Float32Array, sampleRate: number): boolean {
  const step = Math.max(1, Math.round(sampleRate / 12000));
  const rate = sampleRate / step;
  const n = Math.floor(buf.length / step);
  const x = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    let sum = 0;
    for (let j = 0; j < step; j++) sum += buf[i * step + j];
    x[i] = sum / step;
  }
  // Remove the rumble of wind and breath (below about 150 Hz).
  const keep = Math.exp((-2 * Math.PI * 150) / rate);
  for (let pass = 0; pass < 2; pass++) {
    let last = x[0];
    let out = 0;
    for (let i = 0; i < n; i++) {
      const v = x[i];
      out = keep * (out + v - last);
      last = v;
      x[i] = out;
    }
  }
  for (let lag = Math.round(rate * 0.005); lag <= rate * 0.015; lag++) {
    let same = 0;
    let a = 0;
    let b = 0;
    for (let i = 0; i + lag < n; i++) {
      same += x[i] * x[i + lag];
      a += x[i] * x[i];
      b += x[i + lag] * x[i + lag];
    }
    if (same > 0.42 * Math.sqrt(a * b) && a > 0) return true;
  }
  return false;
}

/** Counts shouts, block by block. */
export class ShoutCounter {
  count = 0;
  /** How much of the current shout is done, 0 to 1. */
  progress = 0;
  private readonly threshold: number;
  private held = 0;
  private reached = false;
  private counted = false;
  private lastLoud = -Infinity;
  private last: number | null = null;

  constructor(threshold: number) {
    this.threshold = threshold;
  }

  /** One block: its peak, whether it is a voice, and the time in ms. */
  feed(db: number, voice: boolean, now: number): void {
    const dt = this.last === null ? 0 : Math.min(MAX_BLOCK_MS, now - this.last);
    this.last = now;
    if (db >= this.threshold - BODY_DB && voice) {
      this.held += dt;
      this.lastLoud = now;
      if (db >= this.threshold) this.reached = true;
    } else if (!this.counted && db >= this.threshold - BODY_DB) {
      this.held = Math.max(0, this.held - dt * NOT_VOICE); // loud, but no voice
    } else if (this.counted && db >= this.threshold - 2 * BODY_DB) {
      this.lastLoud = now; // still dying away: not a new shout
    } else if (now - this.lastLoud > (this.counted ? GAP_MS : BREAK_MS)) {
      this.held = 0;
      this.reached = false;
      this.counted = false;
    }
    if (!this.counted && this.reached && this.held >= SHOUT_MS) {
      this.count++;
      this.counted = true;
    }
    this.progress = this.counted ? 1 : Math.min(1, this.held / SHOUT_MS);
  }
}
