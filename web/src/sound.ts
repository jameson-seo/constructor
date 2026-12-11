// Sound effects, synthesised with the Web Audio API (no audio files). Muted state is remembered.
// Browsers only start audio after a click or key press, so the context is created lazily.

const KEY = "constructor.muted";
let ctx: AudioContext | null = null;
let muted = (() => { try { return localStorage.getItem(KEY) === "1"; } catch { return false; } })();

export const isMuted = (): boolean => muted;
export function setMuted(m: boolean): void {
  muted = m;
  try { localStorage.setItem(KEY, m ? "1" : "0"); } catch { /* private window */ }
}

function audio(): AudioContext | null {
  if (muted) return null;
  try {
    ctx ??= new AudioContext();
    if (ctx.state === "suspended") void ctx.resume();
    return ctx;
  } catch { return null; }
}

/** one enveloped oscillator note */
function tone(freq: number, start: number, dur: number, type: OscillatorType = "sine", vol = 0.12, slideTo?: number): void {
  const c = audio();
  if (!c) return;
  const t0 = c.currentTime + start;
  const o = c.createOscillator(), g = c.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t0);
  if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(vol, t0 + 0.012);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  o.connect(g).connect(c.destination);
  o.start(t0);
  o.stop(t0 + dur + 0.02);
}

/** a short burst of filtered noise (dice rattle, thuds) */
function noise(start: number, dur: number, freq: number, vol = 0.1, q = 1.2): void {
  const c = audio();
  if (!c) return;
  const t0 = c.currentTime + start;
  const buf = c.createBuffer(1, Math.max(1, Math.floor(c.sampleRate * dur)), c.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length);
  const src = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
  src.buffer = buf;
  f.type = "bandpass"; f.frequency.value = freq; f.Q.value = q;
  g.gain.value = vol;
  src.connect(f).connect(g).connect(c.destination);
  src.start(t0);
}

export const sfx = {
  /** dice clattering, matching the 0.9 s toss */
  roll(): void { for (const [t, f] of [[0, 1800], [0.07, 2400], [0.15, 1500], [0.26, 2100], [0.4, 1700], [0.56, 2300], [0.74, 1900]] as const) noise(t, 0.05, f, 0.12, 2); },
  /** the dice settle */
  land(): void { tone(180, 0, 0.12, "triangle", 0.14, 90); noise(0, 0.08, 500, 0.12); },
  /** a piece goes down */
  build(): void { tone(120, 0, 0.16, "square", 0.1, 60); noise(0, 0.09, 350, 0.18, 0.8); tone(660, 0.07, 0.1, "triangle", 0.06); },
  /** a road */
  road(): void { noise(0, 0.07, 900, 0.14, 1.5); tone(220, 0, 0.09, "square", 0.06, 150); },
  /** a card arrives in a hand */
  card(): void { tone(880, 0, 0.14, "sine", 0.09); tone(1320, 0.07, 0.18, "sine", 0.07); },
  /** the Inspector arrives: low rumble and a sting */
  inspector(): void { tone(90, 0, 0.45, "sawtooth", 0.1, 55); noise(0, 0.4, 200, 0.15, 0.7); tone(330, 0.18, 0.2, "square", 0.05, 220); },
  /** a trade or bank swap */
  trade(): void { tone(523, 0, 0.1, "triangle", 0.09); tone(784, 0.09, 0.14, "triangle", 0.09); },
  /** something went wrong */
  error(): void { tone(200, 0, 0.18, "sawtooth", 0.07, 140); },
  /** your turn */
  turn(): void { tone(660, 0, 0.1, "sine", 0.08); tone(990, 0.1, 0.16, "sine", 0.08); },
  /** game over */
  win(): void { [523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, i * 0.11, 0.35, "triangle", 0.1)); tone(1047, 0.6, 0.7, "sine", 0.08); },
  click(): void { tone(500, 0, 0.04, "square", 0.04); },
};
