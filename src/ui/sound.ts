/**
 * Short game sounds, synthesised on the spot (no audio files to download), plus a light
 * vibration on phones. The player's choice to mute is kept on the device.
 */
export type Sound = 'move' | 'kill' | 'check' | 'win' | 'lose' | 'draw' | 'notice' | 'hurry';

const KEY = 'cota.sound';
let on = (() => {
  try {
    return localStorage.getItem(KEY) !== 'off';
  } catch {
    return true;
  }
})();
let ctx: AudioContext | null = null;

// Starting the audio takes a moment on phones: do it right after the first tap, not during the first move.
if (typeof window !== 'undefined')
  window.addEventListener(
    'pointerup',
    () =>
      setTimeout(() => {
        try {
          if (on) ctx ??= new AudioContext();
        } catch {
          /* no audio on this device */
        }
      }, 50),
    { once: true },
  );

export const soundOn = () => on;
export function setSound(v: boolean) {
  on = v;
  try {
    localStorage.setItem(KEY, v ? 'on' : 'off');
  } catch {
    /* storage unavailable */
  }
  if (v) play('move');
}

function tone(c: AudioContext, freq: number, at: number, len: number, gain: number, type: OscillatorType = 'triangle', to = freq) {
  const osc = c.createOscillator();
  const g = c.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, at);
  osc.frequency.exponentialRampToValueAtTime(to, at + len);
  g.gain.setValueAtTime(0.0001, at);
  g.gain.exponentialRampToValueAtTime(gain, at + 0.008);
  g.gain.exponentialRampToValueAtTime(0.0001, at + len);
  osc.connect(g).connect(c.destination);
  osc.start(at);
  osc.stop(at + len + 0.02);
}

/** [frequency, delay, length, loudness, waveform, end frequency] */
type Note = [number, number, number, number, OscillatorType?, number?];
const SOUNDS: Record<Sound, Note[]> = {
  // A wooden knock.
  move: [[320, 0, 0.07, 0.25, 'triangle', 150], [900, 0, 0.02, 0.08, 'square', 500]],
  kill: [[220, 0, 0.14, 0.35, 'sawtooth', 60], [620, 0, 0.05, 0.12, 'square', 200]],
  check: [[660, 0, 0.12, 0.2], [660, 0.16, 0.16, 0.22]],
  notice: [[520, 0, 0.1, 0.16], [780, 0.1, 0.16, 0.16]],
  hurry: [[880, 0, 0.07, 0.2, 'square'], [880, 0.14, 0.07, 0.2, 'square'], [880, 0.28, 0.07, 0.2, 'square']],
  win: [[523, 0, 0.16, 0.2], [659, 0.14, 0.16, 0.2], [784, 0.28, 0.16, 0.2], [1047, 0.42, 0.36, 0.22]],
  lose: [[392, 0, 0.22, 0.18], [330, 0.2, 0.22, 0.18], [262, 0.4, 0.42, 0.18]],
  draw: [[440, 0, 0.2, 0.16], [440, 0.24, 0.3, 0.16]],
};
const BUZZ: Partial<Record<Sound, number[]>> = { kill: [30], check: [40, 60, 40], hurry: [40, 40, 40], win: [60, 50, 60], lose: [120] };

export function play(s: Sound) {
  if (!on || typeof window === 'undefined') return;
  try {
    // Browsers only allow sound after a tap; before that this stays silent.
    if (navigator.userActivation && !navigator.userActivation.hasBeenActive) return;
    ctx ??= new AudioContext();
    if (ctx.state === 'suspended') void ctx.resume();
    for (const [f, delay, len, gain, type, to] of SOUNDS[s]) tone(ctx, f, ctx.currentTime + 0.01 + delay, len, gain, type, to);
    if (BUZZ[s]) navigator.vibrate?.(BUZZ[s]);
  } catch {
    /* no audio on this device */
  }
}
