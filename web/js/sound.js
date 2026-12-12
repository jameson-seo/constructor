// Sound effects, synthesised with the Web Audio API (no audio files). Muted state is remembered.
// Browsers only start audio after a click or key press, so the context is created lazily.
const KEY = "constructor.muted";
let ctx = null;
let muted = (() => { try {
    return localStorage.getItem(KEY) === "1";
}
catch {
    return false;
} })();
const listeners = new Set();
/** called whenever sound is switched on or off, from any button */
export const onMutedChange = (f) => { listeners.add(f); };
export const isMuted = () => muted;
export function setMuted(m) {
    muted = m;
    try {
        localStorage.setItem(KEY, m ? "1" : "0");
    }
    catch { /* private window */ }
    listeners.forEach((f) => f());
}
function audio() {
    if (muted)
        return null;
    try {
        ctx ??= new AudioContext();
        if (ctx.state === "suspended")
            void ctx.resume();
        return ctx;
    }
    catch {
        return null;
    }
}
/** one enveloped oscillator note */
function tone(freq, start, dur, type = "sine", vol = 0.12, slideTo) {
    const c = audio();
    if (!c)
        return;
    const t0 = c.currentTime + start;
    const o = c.createOscillator(), g = c.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t0);
    if (slideTo)
        o.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(vol, t0 + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g).connect(c.destination);
    o.start(t0);
    o.stop(t0 + dur + 0.02);
}
/** a short burst of filtered noise (dice rattle, thuds) */
function noise(start, dur, freq, vol = 0.1, q = 1.2) {
    const c = audio();
    if (!c)
        return;
    const t0 = c.currentTime + start;
    const buf = c.createBuffer(1, Math.max(1, Math.floor(c.sampleRate * dur)), c.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++)
        d[i] = (Math.random() * 2 - 1) * (1 - i / d.length);
    const src = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    src.buffer = buf;
    f.type = "bandpass";
    f.frequency.value = freq;
    f.Q.value = q;
    g.gain.value = vol;
    src.connect(f).connect(g).connect(c.destination);
    src.start(t0);
}
export const sfx = {
    /** dice clattering, matching the 0.9 s toss */
    roll() { for (const [t, f] of [[0, 1800], [0.07, 2400], [0.15, 1500], [0.26, 2100], [0.4, 1700], [0.56, 2300], [0.74, 1900]])
        noise(t, 0.05, f, 0.12, 2); },
    /** the dice settle */
    land() { tone(180, 0, 0.12, "triangle", 0.14, 90); noise(0, 0.08, 500, 0.12); },
    /** a piece goes down */
    build() { tone(120, 0, 0.16, "square", 0.1, 60); noise(0, 0.09, 350, 0.18, 0.8); tone(660, 0.07, 0.1, "triangle", 0.06); },
    /** a road */
    road() { noise(0, 0.07, 900, 0.14, 1.5); tone(220, 0, 0.09, "square", 0.06, 150); },
    /** a card arrives in a hand */
    card() { tone(880, 0, 0.14, "sine", 0.09); tone(1320, 0.07, 0.18, "sine", 0.07); },
    /** the Inspector arrives: low rumble and a sting */
    inspector() { tone(90, 0, 0.45, "sawtooth", 0.1, 55); noise(0, 0.4, 200, 0.15, 0.7); tone(330, 0.18, 0.2, "square", 0.05, 220); },
    /** a trade or bank swap */
    trade() { tone(523, 0, 0.1, "triangle", 0.09); tone(784, 0.09, 0.14, "triangle", 0.09); },
    /** something went wrong */
    error() { tone(200, 0, 0.18, "sawtooth", 0.07, 140); },
    /** your turn */
    turn() { tone(660, 0, 0.1, "sine", 0.08); tone(990, 0.1, 0.16, "sine", 0.08); },
    /** game over */
    win() { [523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, i * 0.11, 0.35, "triangle", 0.1)); tone(1047, 0.6, 0.7, "sine", 0.08); },
    click() { tone(500, 0, 0.04, "square", 0.04); },
    /** home screen: a tile gives up a card (soft marimba pluck) */
    pluck() { const f = [392, 440, 523, 587, 659][Math.floor(Math.random() * 5)]; tone(f, 0, 0.35, "triangle", 0.07); tone(f * 2, 0, 0.18, "sine", 0.025); },
    /** home screen: the Inspector hops to another tile */
    hop() { tone(330, 0, 0.12, "triangle", 0.08, 520); tone(247, 0.42, 0.16, "square", 0.045, 196); noise(0.42, 0.06, 700, 0.08, 1.5); },
    /** home screen: the badge spins */
    spin() { tone(300, 0, 0.7, "sine", 0.05, 900); },
};
/**
 * A very quiet generative bed for the home screen: sparse soft notes from a pentatonic scale through a little echo,
 * plus a low note now and then. It fades in, never repeats exactly, and stops when a game starts.
 */
const SCALE = [261.63, 293.66, 329.63, 392, 440, 523.25, 587.33, 659.25];
let bed = null;
export const ambient = {
    start() {
        if (bed)
            return;
        const c = audio();
        if (!c)
            return;
        const master = c.createGain();
        master.gain.setValueAtTime(0.0001, c.currentTime);
        master.gain.exponentialRampToValueAtTime(1, c.currentTime + 3);
        const lp = c.createBiquadFilter();
        lp.type = "lowpass";
        lp.frequency.value = 1700;
        const echo = c.createDelay(1);
        echo.delayTime.value = 0.38;
        const fb = c.createGain();
        fb.gain.value = 0.35;
        const wet = c.createGain();
        wet.gain.value = 0.45;
        lp.connect(master);
        lp.connect(echo);
        echo.connect(fb).connect(echo);
        echo.connect(wet).connect(master);
        master.connect(c.destination);
        let step = 3;
        const note = (f, dur, vol, type = "triangle") => {
            const t0 = c.currentTime + 0.02;
            const o = c.createOscillator(), g = c.createGain();
            o.type = type;
            o.frequency.value = f;
            g.gain.setValueAtTime(0.0001, t0);
            g.gain.exponentialRampToValueAtTime(vol, t0 + 0.04);
            g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
            o.connect(g).connect(lp);
            o.start(t0);
            o.stop(t0 + dur + 0.05);
        };
        let beats = 0;
        const tick = () => {
            if (!bed)
                return;
            step = Math.max(0, Math.min(SCALE.length - 1, step + [-2, -1, -1, 1, 1, 2][Math.floor(Math.random() * 6)]));
            note(SCALE[step], 2.2, 0.022);
            if (Math.random() < 0.3)
                note(SCALE[Math.max(0, step - 2)] / 2, 2.6, 0.016);
            if (beats++ % 5 === 0)
                note(Math.random() < 0.5 ? 65.41 : 98, 3.5, 0.03, "sine");
            bed.timer = window.setTimeout(tick, 1300 + Math.random() * 1700);
        };
        bed = { master, timer: 0 };
        tick();
    },
    stop() {
        if (!bed || !ctx) {
            bed = null;
            return;
        }
        const { master, timer } = bed;
        bed = null;
        window.clearTimeout(timer);
        master.gain.cancelScheduledValues(ctx.currentTime);
        master.gain.setValueAtTime(Math.max(master.gain.value, 0.0001), ctx.currentTime);
        master.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.8);
        window.setTimeout(() => master.disconnect(), 1000);
    },
};
