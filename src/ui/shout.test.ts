import { describe, expect, it } from 'vitest';
import { ShoutCounter, isVoice, peakDb } from './shout';

const RATE = 48000;
const BLOCK = 2048;

/** Repeatable noise between -1 and 1. */
function noise() {
  let s = 1;
  return () => ((s = (s * 16807) % 2147483647) / 2147483647) * 2 - 1;
}
/** Rings at the frequencies of an open mouth ("ah"). */
function mouth(source: (i: number) => number, n: number): Float32Array {
  const out = new Float32Array(n);
  for (const [f, bw] of [[750, 90], [1200, 110], [2600, 160]]) {
    const r = Math.exp((-Math.PI * bw) / RATE);
    const c = 2 * r * Math.cos((2 * Math.PI * f) / RATE);
    let y1 = 0;
    let y2 = 0;
    for (let i = 0; i < n; i++) {
      const y = source(i) + c * y1 - r * r * y2;
      y2 = y1;
      y1 = y;
      out[i] += y;
    }
  }
  return out;
}
const voice = (pitch: number, ms: number) => {
  const period = Math.round(RATE / pitch);
  return mouth((i) => (i % period === 0 ? 1 : 0), (RATE * ms) / 1000);
};
const whisper = (ms: number) => mouth(noise(), (RATE * ms) / 1000);
const silence = (ms: number) => new Float32Array((RATE * ms) / 1000);
const tap = () => {
  const x = silence(400);
  const r = noise();
  for (let i = 0; i < 1500; i++) x[i] = r() * Math.exp(-i / 200);
  return x;
};
const loud = (x: Float32Array, db: number) => {
  const g = 10 ** ((db - peakDb(x)) / 20);
  return x.map((v) => v * g);
};

/** Plays the sounds one after the other through the counter, as the page does (60 blocks a second). */
function count(...sounds: Float32Array[]): number {
  const all = new Float32Array([...sounds, silence(300)].flatMap((x) => [...x]));
  const c = new ShoutCounter(-10);
  for (let end = 0; end < all.length; end += RATE / 60) {
    const buf = new Float32Array(BLOCK);
    const from = Math.max(0, end - BLOCK);
    buf.set(all.subarray(from, end));
    c.feed(peakDb(buf), isVoice(buf, RATE), (end / RATE) * 1000);
  }
  return c.count;
}

describe('HURRAH', () => {
  it.each([90, 140, 220, 350, 600])('counts a loud, long voice at %d Hz', (pitch) => {
    expect(count(loud(voice(pitch, 500), -3))).toBe(1);
  });

  it('does not count a voice below the threshold', () => {
    expect(count(loud(voice(220, 1000), -11))).toBe(0);
  });

  it('does not count a whisper, however close to the microphone', () => {
    expect(count(loud(whisper(1500), -1))).toBe(0);
  });

  it('does not count taps on the microphone', () => {
    expect(count(...Array.from({ length: 6 }, () => loud(tap(), 0)))).toBe(0);
  });

  it('does not count a very short yelp', () => {
    expect(count(loud(voice(300, 120), -1))).toBe(0);
  });

  it('counts three shouts with pauses as three, and one long shout as one', () => {
    const shout = loud(voice(250, 500), -3);
    expect(count(shout, silence(400), shout, silence(400), shout)).toBe(3);
    expect(count(loud(voice(250, 3000), -3))).toBe(1);
  });
});
