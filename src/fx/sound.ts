/**
 * Synthesized sound effects (Web Audio, no files). A small reverb bus gives the
 * glassy "ice cave" space. Everything is short, soft and rate-limited.
 */

let ctx: AudioContext | null = null;
let master: GainNode;
let dry: GainNode;
let wet: GainNode;
let noise: AudioBuffer;
let muted = false;
let lastDrip = 0;

type Osc = OscillatorType;

function impulse(c: AudioContext, seconds: number, decay: number): AudioBuffer {
  const len = Math.floor(c.sampleRate * seconds);
  const buf = c.createBuffer(2, len, c.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const d = buf.getChannelData(ch);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, decay);
  }
  return buf;
}

function init(): void {
  if (ctx) return;
  const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  if (!AC) return;
  ctx = new AC({ latencyHint: 'interactive' });
  const comp = ctx.createDynamicsCompressor();
  comp.threshold.value = -18;
  comp.ratio.value = 4;
  comp.connect(ctx.destination);
  master = ctx.createGain();
  master.gain.value = muted ? 0 : 0.7;
  master.connect(comp);
  dry = ctx.createGain();
  dry.connect(master);
  const verb = ctx.createConvolver();
  verb.buffer = impulse(ctx, 1.8, 3.2);
  wet = ctx.createGain();
  wet.gain.value = 0.32;
  wet.connect(verb);
  verb.connect(master);
  noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
  const d = noise.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
}

/** Browsers only allow audio after a gesture: unlock on the first one. */
export function installAudioUnlock(): void {
  const unlock = () => {
    init();
    void ctx?.resume();
  };
  window.addEventListener('pointerdown', unlock, { capture: true });
  window.addEventListener('keydown', unlock, { capture: true });
}

export function setMuted(m: boolean): void {
  muted = m;
  if (ctx) master.gain.setTargetAtTime(m ? 0 : 0.7, ctx.currentTime, 0.02);
}
export const isMuted = () => muted;

function ready(): AudioContext | null {
  if (muted) return null;
  init();
  if (!ctx || ctx.state !== 'running') {
    void ctx?.resume();
    if (!ctx || ctx.state !== 'running') return null;
  }
  return ctx;
}

interface ToneOpts {
  type?: Osc;
  f: number;
  f2?: number;
  dur: number;
  gain: number;
  delay?: number;
  attack?: number;
  verb?: number;
  pan?: number;
  detune?: number;
}

function tone(o: ToneOpts): void {
  const c = ready();
  if (!c) return;
  const t = c.currentTime + (o.delay ?? 0) + 0.005;
  const osc = c.createOscillator();
  osc.type = o.type ?? 'sine';
  osc.frequency.setValueAtTime(o.f, t);
  if (o.f2) osc.frequency.exponentialRampToValueAtTime(o.f2, t + o.dur * 0.9);
  if (o.detune) osc.detune.value = o.detune;
  const g = c.createGain();
  const a = o.attack ?? 0.004;
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(o.gain, t + a);
  g.gain.exponentialRampToValueAtTime(0.0001, t + o.dur);
  let node: AudioNode = g;
  if (o.pan !== undefined && c.createStereoPanner) {
    const p = c.createStereoPanner();
    p.pan.value = o.pan;
    g.connect(p);
    node = p;
  }
  osc.connect(g);
  node.connect(dry);
  if (o.verb) {
    const s = c.createGain();
    s.gain.value = o.verb;
    node.connect(s);
    s.connect(wet);
  }
  osc.start(t);
  osc.stop(t + o.dur + 0.05);
}

interface NoiseOpts {
  dur: number;
  gain: number;
  filter: BiquadFilterType;
  f: number;
  f2?: number;
  q?: number;
  delay?: number;
  attack?: number;
  verb?: number;
  pan?: number;
}

function hiss(o: NoiseOpts): void {
  const c = ready();
  if (!c) return;
  const t = c.currentTime + (o.delay ?? 0) + 0.005;
  const src = c.createBufferSource();
  src.buffer = noise;
  src.loop = true;
  const bq = c.createBiquadFilter();
  bq.type = o.filter;
  bq.frequency.setValueAtTime(o.f, t);
  if (o.f2) bq.frequency.exponentialRampToValueAtTime(o.f2, t + o.dur);
  bq.Q.value = o.q ?? 0.8;
  const g = c.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(o.gain, t + (o.attack ?? 0.005));
  g.gain.exponentialRampToValueAtTime(0.0001, t + o.dur);
  src.connect(bq);
  bq.connect(g);
  let node: AudioNode = g;
  if (o.pan !== undefined && c.createStereoPanner) {
    const p = c.createStereoPanner();
    p.pan.value = o.pan;
    g.connect(p);
    node = p;
  }
  node.connect(dry);
  if (o.verb) {
    const s = c.createGain();
    s.gain.value = o.verb;
    node.connect(s);
    s.connect(wet);
  }
  src.start(t, Math.random() * 0.5);
  src.stop(t + o.dur + 0.05);
}

const rnd = (a: number, b: number) => a + Math.random() * (b - a);

/** pan from -1..1 given a column fraction 0..1 */
const panOf = (x?: number) => (x === undefined ? undefined : Math.max(-0.6, Math.min(0.6, (x - 0.5) * 1.2)));

export const sfx = {
  tap(): void {
    tone({ f: 1500, f2: 1100, dur: 0.05, gain: 0.03 });
  },
  toggle(on: boolean): void {
    tone({ f: on ? 880 : 660, f2: on ? 1320 : 440, dur: 0.09, gain: 0.04, verb: 0.2 });
  },
  place(x?: number): void {
    const pan = panOf(x);
    tone({ f: 240, f2: 95, dur: 0.18, gain: 0.22, pan });
    hiss({ filter: 'bandpass', f: 2600, f2: 1400, q: 1.2, dur: 0.12, gain: 0.09, pan });
    for (let i = 0; i < 3; i++) hiss({ filter: 'highpass', f: 4500, dur: 0.025, gain: 0.05, delay: 0.04 + i * rnd(0.03, 0.07), pan });
    tone({ f: 1760, dur: 0.25, gain: 0.025, delay: 0.02, verb: 0.5, pan });
  },
  remove(x?: number): void {
    const pan = panOf(x);
    hiss({ filter: 'lowpass', f: 2200, f2: 260, dur: 0.26, gain: 0.1, attack: 0.02, pan });
    tone({ f: 320, f2: 170, dur: 0.12, gain: 0.06, pan });
  },
  probe(x?: number): void {
    const pan = panOf(x);
    tone({ f: 1568, dur: 0.7, gain: 0.07, verb: 0.6, pan });
    tone({ f: 2349, dur: 0.45, gain: 0.035, delay: 0.035, verb: 0.6, pan });
    tone({ f: 3136, dur: 0.25, gain: 0.015, delay: 0.07, verb: 0.6, pan });
  },
  ignite(): void {
    hiss({ filter: 'lowpass', f: 180, f2: 2600, dur: 0.5, gain: 0.2, attack: 0.06, verb: 0.3 });
    tone({ f: 72, f2: 44, dur: 0.45, gain: 0.32 });
    tone({ f: 523, f2: 784, dur: 0.3, gain: 0.02, verb: 0.4 });
  },
  drip(hour: number, x?: number): void {
    const c = ctx;
    if (!c) return;
    const now = c.currentTime;
    if (now - lastDrip < 0.032) return;
    lastDrip = now;
    const pan = panOf(x);
    const f = rnd(700, 1150) * Math.pow(0.94, hour);
    tone({ f, f2: f * 0.5, dur: 0.09, gain: 0.05, pan, verb: 0.35 });
    if (Math.random() < 0.35) hiss({ filter: 'highpass', f: 5200, dur: 0.08, gain: 0.018, pan });
  },
  hour(h: number): void {
    tone({ f: 392 * Math.pow(1.06, h), dur: 0.12, gain: 0.03, verb: 0.3, type: 'triangle' });
  },
  settle(): void {
    [2093, 2637, 3136, 4186].forEach((f, i) => tone({ f, dur: 0.5, gain: 0.014, delay: i * 0.045, verb: 0.8 }));
  },
  miss(): void {
    tone({ f: 330, f2: 247, dur: 0.3, gain: 0.07, type: 'triangle' });
    tone({ f: 196, dur: 0.5, gain: 0.05, delay: 0.05, verb: 0.5 });
  },
  invalid(): void {
    tone({ f: 150, f2: 110, dur: 0.11, gain: 0.08, type: 'triangle' });
  },
  whoosh(): void {
    hiss({ filter: 'bandpass', f: 380, f2: 1800, q: 0.7, dur: 0.32, gain: 0.05, attack: 0.08 });
  },
  win(): void {
    [523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((f, i) =>
      tone({ f, dur: 1.1, gain: 0.07, delay: i * 0.085, type: 'triangle', verb: 0.6, pan: (i - 2) * 0.15 }),
    );
    tone({ f: 261.63, dur: 1.8, gain: 0.05, attack: 0.08, verb: 0.5 });
    tone({ f: 392, dur: 1.8, gain: 0.04, attack: 0.08, verb: 0.5, detune: 4 });
    hiss({ filter: 'highpass', f: 6000, dur: 0.9, gain: 0.025, delay: 0.3, attack: 0.2, verb: 0.6 });
  },
  lose(): void {
    [659.25, 587.33, 493.88, 392].forEach((f, i) => tone({ f, dur: 0.9, gain: 0.05, delay: i * 0.17, verb: 0.7 }));
    hiss({ filter: 'bandpass', f: 700, f2: 260, q: 0.6, dur: 1.6, gain: 0.05, attack: 0.4, verb: 0.4 });
  },
  /** rising pentatonic chime: step 0, 1, 2 ... climbs the scale */
  cascade(step: number, x?: number): void {
    const scale = [0, 2, 4, 7, 9];
    const note = scale[step % 5]! + 12 * Math.floor(step / 5);
    const f = 523.25 * Math.pow(2, Math.min(note, 30) / 12);
    tone({ f, dur: 0.22, gain: 0.045, type: 'triangle', verb: 0.35, pan: panOf(x) });
    tone({ f: f * 2, dur: 0.12, gain: 0.015, verb: 0.3, pan: panOf(x) });
  },
  coin(i = 0): void {
    tone({ f: 988 * Math.pow(1.12, i), dur: 0.08, gain: 0.05, type: 'square', delay: 0 });
    tone({ f: 1319 * Math.pow(1.12, i), dur: 0.22, gain: 0.04, type: 'square', delay: 0.06 });
  },
  tick(): void {
    tone({ f: 2200, dur: 0.025, gain: 0.018, type: 'square' });
  },
  burst(): void {
    hiss({ filter: 'bandpass', f: 600, f2: 4000, q: 0.6, dur: 0.35, gain: 0.08, attack: 0.01 });
    tone({ f: 130, f2: 65, dur: 0.3, gain: 0.25 });
    [523.25, 783.99, 1046.5].forEach((f, i) => tone({ f, dur: 0.6, gain: 0.05, delay: 0.04 + i * 0.05, type: 'triangle', verb: 0.6 }));
  },
  levelUp(): void {
    [523.25, 659.25, 783.99, 1046.5, 1318.5, 1567.98].forEach((f, i) => tone({ f, dur: 0.5, gain: 0.06, delay: i * 0.07, type: 'square', verb: 0.5 }));
    hiss({ filter: 'highpass', f: 5000, dur: 0.8, gain: 0.03, delay: 0.3, verb: 0.6 });
  },
  combo(n: number): void {
    const f = 440 * Math.pow(1.122, Math.min(n, 10));
    tone({ f, f2: f * 1.5, dur: 0.25, gain: 0.06, type: 'sawtooth', verb: 0.3 });
    tone({ f: f * 1.5, dur: 0.4, gain: 0.04, delay: 0.08, type: 'triangle', verb: 0.5 });
  },
  comboBreak(): void {
    hiss({ filter: 'highpass', f: 2500, f2: 800, dur: 0.4, gain: 0.08 });
    [880, 740, 587, 440].forEach((f, i) => tone({ f, dur: 0.25, gain: 0.04, delay: i * 0.06, type: 'triangle', verb: 0.4 }));
  },
  close(): void {
    tone({ f: 660, f2: 990, dur: 0.18, gain: 0.05, type: 'triangle', verb: 0.4 });
    tone({ f: 990, dur: 0.3, gain: 0.03, delay: 0.1, verb: 0.5 });
  },
  reveal(x?: number): void {
    tone({ f: 98, f2: 60, dur: 0.3, gain: 0.18, pan: panOf(x) });
    hiss({ filter: 'lowpass', f: 300, f2: 1500, dur: 0.3, gain: 0.08, pan: panOf(x) });
  },
};

if (typeof location !== 'undefined' && location.search.includes('perf')) {
  Object.defineProperty(window, '__thawAudio', { get: () => ({ state: ctx?.state ?? 'none', muted }) });
}
