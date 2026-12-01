// Web Audio ile sentezlenmiş ses efektleri (dosya gerektirmez, çevrimdışı çalışır).
// Tok ahşap "tak" sesi: kısa bir gövde vuruşu (üçgen dalga, düşen frekans) + bandpass filtreli klik gürültüsü.

type Ctx = AudioContext;

let ctx: Ctx | null = null;
let master: GainNode | null = null;
let noise: AudioBuffer | null = null;
let enabled = true;

function ensure(): Ctx | null {
  try {
    if (!ctx) {
      const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!Ctor) return null;
      ctx = new Ctor();
      master = ctx.createGain();
      master.gain.value = 0.9;
      master.connect(ctx.destination);
      noise = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 0.06), ctx.sampleRate);
      const d = noise.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length);
    }
    if (ctx.state === 'suspended') void ctx.resume();
    return ctx;
  } catch {
    return null;
  }
}

interface TokOpts {
  freq?: number;
  gain?: number;
  dur?: number;
  click?: number;
  bright?: number;
  at?: number;
}

function tok(c: Ctx, o: TokOpts = {}): void {
  const { freq = 200, gain = 0.4, dur = 0.1, click = 0.5, bright = 1500, at = 0 } = o;
  const t0 = c.currentTime + at;

  const osc = c.createOscillator();
  osc.type = 'triangle';
  osc.frequency.setValueAtTime(freq * 1.7, t0);
  osc.frequency.exponentialRampToValueAtTime(freq * 0.5, t0 + dur);
  const g = c.createGain();
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(gain, t0 + 0.004);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(g).connect(master!);
  osc.start(t0);
  osc.stop(t0 + dur + 0.02);

  if (noise && click > 0) {
    const n = c.createBufferSource();
    n.buffer = noise;
    const f = c.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.value = bright;
    f.Q.value = 1.1;
    const ng = c.createGain();
    ng.gain.setValueAtTime(click * gain * 2, t0);
    ng.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.045);
    n.connect(f).connect(ng).connect(master!);
    n.start(t0);
    n.stop(t0 + 0.06);
  }
}

function ping(c: Ctx, freq: number, at: number, gain = 0.18, dur = 0.22): void {
  const t0 = c.currentTime + at;
  const osc = c.createOscillator();
  osc.type = 'sine';
  osc.frequency.value = freq;
  const g = c.createGain();
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(gain, t0 + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(g).connect(master!);
  osc.start(t0);
  osc.stop(t0 + dur + 0.02);
}

export const sfx = {
  setEnabled(v: boolean): void {
    enabled = v;
  },
  /** Tarayıcılar sesi ilk kullanıcı dokunuşundan sonra açar. */
  unlock(): void {
    ensure();
  },
  move(): void {
    const c = enabled ? ensure() : null;
    if (c) tok(c, { freq: 210, gain: 0.38 });
  },
  capture(): void {
    const c = enabled ? ensure() : null;
    if (!c) return;
    tok(c, { freq: 150, gain: 0.55, dur: 0.13, click: 0.9, bright: 1100 });
    tok(c, { freq: 260, gain: 0.25, dur: 0.07, at: 0.035, bright: 2200 });
  },
  castle(): void {
    const c = enabled ? ensure() : null;
    if (!c) return;
    tok(c, { freq: 200, gain: 0.38 });
    tok(c, { freq: 175, gain: 0.34, at: 0.11 });
  },
  check(): void {
    const c = enabled ? ensure() : null;
    if (!c) return;
    ping(c, 880, 0.0, 0.16, 0.16);
    ping(c, 1320, 0.09, 0.14, 0.22);
  },
  promote(): void {
    const c = enabled ? ensure() : null;
    if (!c) return;
    [523, 659, 784, 1047].forEach((f, i) => ping(c, f, i * 0.07, 0.14, 0.25));
  },
  end(): void {
    const c = enabled ? ensure() : null;
    if (!c) return;
    [392, 494, 587].forEach((f) => ping(c, f, 0, 0.12, 0.9));
  },
  illegal(): void {
    const c = enabled ? ensure() : null;
    if (c) tok(c, { freq: 95, gain: 0.22, dur: 0.12, click: 0.2 });
  },
};
