/* audio.js — the game's sound world, made entirely in code (no audio files to load).

   Sounds are modelled on how they happen in nature rather than played as beeps:
   · a bubble rings at its Minnaert resonance and chirps upward as it rises (van den Doel);
   · a pour is a stream of such bubbles, a splashing hiss, and the hollow note of the air left
     in the tank, which climbs as the tank fills (like filling a bottle at the tap);
   · the instruments are modelled too: plucked nylon guitar and bass (Karplus–Strong), wooden
     marimba, kalimba, glass and shell chimes, steel pan, and a bead shaker (Cook's PhISEM).

   The music is composed, not random: an underwater lullaby in C (intro, verse, chorus and a
   quiet "breath") for the lesson, the same tune on kalimba for the title screen and a calypso
   for the celebration. Screens cross-fade into each other; the end music waits for the
   fanfare. An ocean bed (swell, hush, distant bubbles, a far-off whale on the title and end
   screens) runs underneath, and the music dips while the fish talks.
   Every sound can be placed left-to-right where it happens on the stage ({ x } or { el }).

   Buses: sfx (sounds + a small dark underwater room) and music (song + ocean ambience). */
(function () {
  'use strict';
  const G = window.G;
  const TAU = Math.PI * 2;
  const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);
  const rnd = (a, b) => a + Math.random() * (b - a);
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

  /* ============================================================
     DSP — pure renderers into Float32Arrays
     ============================================================ */
  const DSP = {
    /* one bubble: f0 = Minnaert resonance, d = its damping, xi = how fast it chirps up */
    bubble(SR, f0, xi) {
      const d = 0.043 * f0 + 0.0014 * Math.pow(f0, 1.5);
      const sig = xi * d;
      const n = Math.ceil(Math.min(1.2, 7.5 / d + 0.004) * SR);
      const out = new Float32Array(n);
      const att = Math.max(6, Math.round(SR * 0.0006));
      const k = Math.exp(-d / SR), fmax = SR * 0.45;
      let ph = 0, env = 1;
      for (let i = 0; i < n; i++) {
        ph += TAU * Math.min(fmax, f0 * (1 + sig * i / SR)) / SR;
        out[i] = Math.sin(ph) * env * (i < att ? i / att : 1);
        env *= k;
      }
      return out;
    },

    /* a struck bar, tine or bell: decaying partials and a short contact click */
    modal(SR, f, sp) {
      const scale = Math.pow(440 / f, sp.tilt || 0);
      const n = Math.ceil(sp.dur * clamp(scale, 0.5, 1.8) * SR);
      const out = new Float32Array(n);
      sp.modes.forEach((md) => {
        const fm = f * md[0] * (1 + (Math.random() - 0.5) * 0.002);
        if (fm > SR * 0.45) return;
        const amp = md[1] / (1 + Math.pow(fm / sp.bright, 2));
        const t60 = md[2] * scale;
        const m = Math.min(n, Math.ceil(t60 * 1.3 * SR));
        const k = Math.exp(-6.91 / (t60 * SR));
        const w = TAU * fm / SR, cs = Math.cos(w), sn = Math.sin(w);
        const att = Math.max(1, (md[3] || 0.0008) * SR);
        let re = 1, im = 0, env = amp;
        for (let i = 0; i < m; i++) {
          const r2 = re * cs - im * sn; im = re * sn + im * cs; re = r2;
          out[i] += im * env * (i < att ? i / att : 1);
          env *= k;
        }
      });
      if (sp.click) {
        const cl = Math.round(SR * (sp.clickLen || 0.003));
        const a = 1 - Math.exp(-TAU * sp.clickLP / SR);
        let lp = 0;
        for (let i = 0; i < cl && i < n; i++) { lp += a * ((Math.random() * 2 - 1) - lp); out[i] += lp * sp.click * (1 - i / cl); }
      }
      DSP.fadeOut(out, SR, 0.04);
      return DSP.norm(out, 0.8);
    },

    /* a plucked string (extended Karplus–Strong): a noise burst shaped by where it is plucked,
       an averaging loss filter, and an all-pass for exact tuning */
    ks(SR, f, o) {
      const n = Math.ceil(o.dur * SR), out = new Float32Array(n);
      const D = SR / f - 0.5;
      let N = Math.floor(D), frac = D - N;
      if (frac < 0.2) { N -= 1; frac += 1; }
      const C = (1 - frac) / (1 + frac);
      const line = new Float32Array(N), ex = new Float32Array(N);
      let lp = 0, mean = 0;
      for (let k = 0; k < N; k++) { lp += o.bright * ((Math.random() * 2 - 1) - lp); ex[k] = lp; mean += lp; }
      mean /= N;
      for (let k = 0; k < N; k++) ex[k] -= mean;
      const pp = Math.max(1, Math.round(o.pos * N));
      let pk = 1e-9;
      for (let k = 0; k < N; k++) { line[k] = ex[k] - (k >= pp ? ex[k - pp] : 0); pk = Math.max(pk, Math.abs(line[k])); }
      for (let k = 0; k < N; k++) line[k] /= pk;
      const g = Math.pow(0.001, 1 / (f * o.t60));
      let idx = 0, prev = 0, ax = 0, ay = 0;
      for (let i = 0; i < n; i++) {
        const x = line[idx];
        const avg = 0.5 * (x + prev) * g; prev = x;
        const y = C * avg + ax - C * ay; ax = avg; ay = y;
        line[idx] = y;
        if (++idx === N) idx = 0;
        out[i] = x;
      }
      return out;
    },

    /* nylon guitar: string + the wooden body's low resonances, warm top end */
    guitar(SR, f) {
      const s = DSP.ks(SR, f, { dur: 2.1, t60: 2.6 * Math.pow(196 / f, 0.3), bright: 0.5, pos: 0.17 });
      const b1 = DSP.bp(s, SR, 102, 2.5), b2 = DSP.bp(s, SR, 204, 3), b3 = DSP.bp(s, SR, 390, 2.5);
      for (let i = 0; i < s.length; i++) s[i] = s[i] * 0.7 + b1[i] * 0.6 + b2[i] * 0.35 + b3[i] * 0.25;
      DSP.lp(s, SR, 3800); DSP.hp(s, SR, 60);
      DSP.fadeOut(s, SR, 0.3);
      return DSP.norm(s, 0.8);
    },
    /* plucked upright bass: a dull string with a round fundamental under it */
    bass(SR, f) {
      const s = DSP.ks(SR, f, { dur: 1.8, t60: 1.6, bright: 0.32, pos: 0.22 });
      const k = Math.exp(-6.91 / (1.3 * SR)), w = TAU * f / SR, a = 0.006 * SR;
      let env = 0.6;
      for (let i = 0; i < s.length; i++) { s[i] += Math.sin(w * i) * env * Math.min(1, i / a); env *= k; }
      DSP.lp(s, SR, 1600); DSP.hp(s, SR, 30);
      DSP.fadeOut(s, SR, 0.3);
      return DSP.norm(s, 0.85);
    },
    /* a bead shaker (PhISEM): beads click at random while the shake's energy dies away,
       each click rung through the gourd's resonance */
    shaker(SR, len) {
      const n = Math.ceil(len * SR), out = new Float32Array(n);
      const sysK = Math.pow(0.001, 1 / (len * 0.8 * SR));
      const sndK = Math.pow(0.001, 1 / (0.0035 * SR));
      const fr = 4300 * rnd(0.93, 1.07), r = Math.pow(0.955, 44100 / SR);
      const c1 = 2 * r * Math.cos(TAU * fr / SR), c2 = -r * r;
      const p = 0.035 * 44100 / SR;
      let E = 1, lvl = 0, y1 = 0, y2 = 0;
      for (let i = 0; i < n; i++) {
        E *= sysK;
        if (Math.random() < p) lvl += E * rnd(0.4, 1);
        lvl *= sndK;
        const y = lvl * (Math.random() * 2 - 1) + c1 * y1 + c2 * y2;
        out[i] = y - y2; y2 = y1; y1 = y;
      }
      DSP.fadeIn(out, SR, 0.001); DSP.fadeOut(out, SR, 0.02);
      return DSP.norm(out, 0.7);
    },

    /* RBJ band-pass with 0 dB peak: a body or shell resonance */
    bp(x, SR, fc, Q) {
      const w = TAU * fc / SR, al = Math.sin(w) / (2 * Q), a0 = 1 + al;
      const b0 = al / a0, b2 = -al / a0, a1 = -2 * Math.cos(w) / a0, a2 = (1 - al) / a0;
      const y = new Float32Array(x.length);
      let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
      for (let i = 0; i < x.length; i++) {
        const v = b0 * x[i] + b2 * x2 - a1 * y1 - a2 * y2;
        x2 = x1; x1 = x[i]; y2 = y1; y1 = v; y[i] = v;
      }
      return y;
    },
    lp(x, SR, fc) { const a = 1 - Math.exp(-TAU * fc / SR); let s = 0; for (let i = 0; i < x.length; i++) { s += a * (x[i] - s); x[i] = s; } return x; },
    hp(x, SR, fc) { const a = Math.exp(-TAU * fc / SR); let px = 0, py = 0; for (let i = 0; i < x.length; i++) { const v = a * (py + x[i] - px); px = x[i]; py = v; x[i] = v; } return x; },
    fadeIn(x, SR, sec) { const m = Math.min(x.length, Math.round(sec * SR)); for (let i = 0; i < m; i++) x[i] *= i / m; return x; },
    fadeOut(x, SR, sec) { const m = Math.min(x.length, Math.round(sec * SR)); for (let i = 0; i < m; i++) x[x.length - 1 - i] *= i / m; return x; },
    norm(x, peak) { let p = 1e-9; for (let i = 0; i < x.length; i++) p = Math.max(p, Math.abs(x[i])); const k = peak / p; for (let i = 0; i < x.length; i++) x[i] *= k; return x; },
    mix(dst, src, at, g) { for (let i = 0; i < src.length && at + i < dst.length; i++) if (at + i >= 0) dst[at + i] += src[i] * g; }
  };

  /* instruments: modes are [frequency ratio, amplitude, seconds to fade 60 dB, attack] */
  const SPEC = {
    marimba: { modes: [[1, 1, 1.15, 0.0012], [3.99, 0.3, 0.32], [10.65, 0.08, 0.09]], dur: 1.6, tilt: 0.45, bright: 6000, click: 0.12, clickLP: 2800 },
    muted:   { modes: [[1, 1, 0.34, 0.002], [3.99, 0.2, 0.1], [10.65, 0.04, 0.03]], dur: 0.55, tilt: 0.3, bright: 2600, click: 0.16, clickLP: 1500 },
    kalimba: { modes: [[1, 1, 1.9, 0.0008], [5.93, 0.17, 0.3], [16.3, 0.05, 0.07]], dur: 2.2, tilt: 0.3, bright: 9000, click: 0.2, clickLP: 6000, clickLen: 0.002 },
    glass:   { modes: [[1, 1, 2.6, 0.0005], [2.756, 0.5, 1.4], [5.404, 0.26, 0.7], [8.933, 0.13, 0.4], [13.344, 0.06, 0.22]], dur: 2.8, tilt: 0.2, bright: 14000, click: 0.05, clickLP: 9000, clickLen: 0.0015 },
    pan:     { modes: [[1, 1, 1.5, 0.003], [2.004, 0.6, 1.1, 0.025], [3.006, 0.28, 0.6, 0.015], [4.012, 0.12, 0.35, 0.01]], dur: 1.9, tilt: 0.3, bright: 7000, click: 0.06, clickLP: 2500 },
    wood:    { modes: [[1, 1, 0.07, 0.0004], [2.32, 0.4, 0.04], [4.08, 0.15, 0.02]], dur: 0.16, tilt: 0, bright: 9000, click: 0.35, clickLP: 5000, clickLen: 0.0015 }
  };

  /* bubble bank: log-spaced resonances; xi = rise chirp (slow, natural, lively, drip) */
  const BUB_N = 72, BUB_LO = 120, BUB_HI = 9000;
  const BUB_F = Array.from({ length: BUB_N }, (_, i) => BUB_LO * Math.pow(BUB_HI / BUB_LO, i / (BUB_N - 1)));
  const XI = [0.04, 0.1, 0.22, 0.4];

  /* ============================================================
     The score
     ============================================================ */
  /* chord voicings: b = bass root, g = guitar (thumb root, thumb fifth, two fingers), p = pad */
  const CH = {
    C:  { b: 36, g: [48, 55, 60, 64], p: [60, 64, 67, 71] },
    Am: { b: 45, g: [45, 52, 57, 60], p: [57, 60, 64, 67] },
    F:  { b: 41, g: [41, 48, 53, 57], p: [53, 57, 60, 64] },
    G:  { b: 43, g: [43, 50, 55, 59], p: [55, 59, 62, 67] },
    Dm: { b: 38, g: [50, 57, 62, 65], p: [57, 60, 62, 65] },
    Em: { b: 40, g: [40, 47, 52, 55], p: [55, 59, 62, 64] }
  };
  /* tunes, one bar of eighth notes per row (0 = rest) */
  const MEL = {
    A: [ /* the lullaby */
      [76, 0, 79, 0, 81, 79, 76, 0],
      [72, 0, 0, 0, 76, 0, 74, 0],
      [72, 0, 74, 0, 76, 0, 77, 0],
      [74, 0, 0, 0, 0, 0, 0, 0],
      [76, 0, 79, 0, 84, 0, 83, 81],
      [81, 0, 79, 0, 76, 0, 0, 0],
      [77, 0, 76, 0, 74, 0, 72, 0],
      [74, 0, 0, 0, 71, 0, 0, 0]
    ],
    B: [ /* its answer */
      [81, 0, 0, 84, 0, 0, 81, 0],
      [83, 0, 0, 86, 0, 0, 83, 0],
      [79, 0, 0, 83, 0, 0, 79, 0],
      [81, 0, 0, 0, 76, 0, 0, 0],
      [77, 0, 81, 0, 84, 0, 81, 0],
      [79, 0, 83, 0, 86, 0, 83, 0],
      [84, 0, 79, 0, 76, 0, 79, 0],
      [72, 0, 0, 0, 0, 0, 0, 0]
    ],
    E: [ /* the calypso */
      [79, 0, 76, 79, 0, 81, 79, 0],
      [77, 0, 81, 0, 84, 0, 81, 0],
      [83, 0, 79, 83, 0, 86, 83, 0],
      [84, 0, 79, 0, 76, 0, 72, 0],
      [76, 0, 81, 0, 84, 83, 81, 0],
      [77, 0, 81, 0, 84, 0, 86, 0],
      [86, 0, 84, 0, 83, 0, 79, 0],
      [84, 0, 0, 0, 72, 0, 0, 0]
    ]
  };
  const A_CH = ['C', 'Am', 'F', 'G', 'C', 'Am', 'Dm', 'G'];
  const CAL_CH = ['C', 'F', 'G', 'C', 'Am', 'F', 'G', 'C'];
  const SEC = {
    intro:  { ch: ['C', 'Am', 'F', 'G'], gtr: 0.85, pad: 1 },
    A:      { ch: A_CH, gtr: 1, pad: 1, bass: 1, mel: 'A', inst: 'marimba', alt: 'kalimba', shk: 1 },
    B:      { ch: ['F', 'G', 'Em', 'Am', 'F', 'G', 'C', 'C'], gtr: 1, pad: 1, bass: 1, mel: 'B', inst: 'kalimba', alt: 'marimba', shk: 1 },
    A2:     { ch: A_CH, gtr: 1, pad: 1, bass: 1, mel: 'A', inst: 'kalimba', dbl: 'glass', shk: 1 },
    breath: { ch: ['C', 'F', 'C', 'G'], gtr: 0.7, pad: 1, chimes: 1 },
    title:  { ch: A_CH, gtr: 0.75, pad: 1, mel: 'A', inst: 'kalimba', dbl: 'glass', melV: 0.9 },
    calA:   { ch: CAL_CH, strum: 1, bass: 'calypso', mel: 'E', inst: 'pan', shk: 'calypso' },
    calB:   { ch: CAL_CH, strum: 1, bass: 'calypso', shk: 'calypso', chimes: 1, pad: 0.6 }
  };
  /* one arrangement per screen */
  const MODES = {
    start:  { bpm: 80, order: ['title', 'breath'], loopFrom: 0, gain: 0.55, whale: true },
    lesson: { bpm: 80, order: ['intro', 'A', 'B', 'A2', 'breath', 'B', 'A', 'breath'], loopFrom: 1, gain: 0.45 },
    end:    { bpm: 100, order: ['calA', 'calA', 'calB'], loopFrom: 0, gain: 0.58, delay: 3.2, fadeOld: 0.6, whale: true }
  };
  const GPAT = [0, 2, 3, 2, 1, 2, 3, 2];                      // finger-picking: thumb on 1 and 3
  const STRUM = [1, 0, 0.6, -0.5, 0, -0.5, 0.8, -0.5];       // calypso strum (− = upstroke)
  const CALY = [0, null, null, 7, 12, null, 7, null];         // calypso bass
  const SHK_SOFT = [0.05, 0.11, 0.05, 0.12, 0.05, 0.11, 0.05, 0.12];
  const SHK_CALY = [0.12, 0.07, 0.15, 0.08, 0.12, 0.07, 0.15, 0.1];
  const CHIME = [96, 98, 100, 103, 105];                      // high pentatonic, for glints of light
  const PEARL = [84, 86, 88, 91, 93, 96, 98, 100, 103, 105];  // pearls climb as they are won

  /* ============================================================
     The engine
     ============================================================ */
  const A = (G.Audio = {
    ctx: null,
    sfxOn: !G.opts.mute,
    musicOn: !G.opts.mute,          // background music + ocean bed play from the first touch; only ?mute (testing) starts them off
    _musicWanted: false,
    _mode: null,
    _song: null,
    _amb: null,
    _ducked: false,
    _cache: {},
    _bub: {},
    _q: [],
    DSP,

    unlock() {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      if (this.ctx) { if (this.ctx.state === 'suspended' && !document.hidden) this.ctx.resume(); return; }
      try { this.ctx = new AC({ latencyHint: 'interactive' }); } catch (e) { try { this.ctx = new AC(); } catch (e2) { return; } }
      this._build();
      if (this.ctx.state === 'suspended') this.ctx.resume();
      /* a hidden tab goes quiet (and stops spending CPU) until it is back */
      document.addEventListener('visibilitychange', () => {
        if (!this.ctx) return;
        if (document.hidden) this.ctx.suspend(); else this.ctx.resume();
      });
      this._warm();
    },

    _build() {
      const ctx = this.ctx;
      this.SR = ctx.sampleRate;
      /* safety limiter: clean below −3 dB, rounding off gently above. A stateless curve rather
         than a compressor, which would swallow the very first sounds while it settles. */
      const lim = ctx.createWaveShaper();
      const K = 0.7, curve = new Float32Array(8193);
      for (let i = 0; i < curve.length; i++) {
        const v = (i / (curve.length - 1)) * 4 - 2, a = Math.abs(v);
        curve[i] = Math.sign(v) * (a < K ? a : K + (1 - K) * Math.tanh((a - K) / (1 - K)));
      }
      lim.curve = curve; lim.oversample = '2x';
      const pre = ctx.createGain(); pre.gain.value = 0.5;               // the curve spans ±2
      pre.connect(lim); lim.connect(ctx.destination);
      this.master = ctx.createGain(); this.master.gain.value = 1; this.master.connect(pre);

      /* sounds: dry → on/off → master, plus a small dark underwater room on a send */
      this.sfx = ctx.createGain(); this.sfx.gain.value = this.sfxOn ? 1 : 0; this.sfx.connect(this.master);
      this.sfxIn = ctx.createGain(); this.sfxIn.connect(this.sfx);
      const sv = ctx.createConvolver(); sv.buffer = this._ir(1.5, 2.8, 1300);
      const svg = ctx.createGain(); svg.gain.value = 0.3; sv.connect(svg); svg.connect(this.sfx);
      this.fxSend = ctx.createGain(); this.fxSend.connect(sv);

      /* music: on/off → master; the song dips under speech, the sea a little less */
      this.music = ctx.createGain(); this.music.gain.value = this.musicOn ? 1 : 0; this.music.connect(this.master);
      this.duck = ctx.createGain(); this.duck.connect(this.music);
      const mv = (this.musicVerb = ctx.createConvolver()); mv.buffer = this._ir(2.8, 2.4, 2400);
      const mvg = ctx.createGain(); mvg.gain.value = 0.42; mv.connect(mvg); mvg.connect(this.duck);
      this.ambDuck = ctx.createGain(); this.ambDuck.connect(this.music);
      this.ambBus = ctx.createGain(); this.ambBus.connect(this.ambDuck);
      this.ambSend = ctx.createGain(); this.ambSend.connect(mv);

      this.noise = this._noiseBuf(2.5);
      this.brown = this._brownBuf(6);
      this.shakers = [];
      for (let i = 0; i < 6; i++) this.shakers.push(this._buf(DSP.shaker(this.SR, rnd(0.08, 0.13))));
    },

    /* a room impulse: noise that darkens as it dies, with a few early reflections off the reef */
    _ir(sec, decay, damp) {
      const SR = this.SR, len = Math.floor(SR * sec), pre = Math.floor(SR * 0.012);
      const b = this.ctx.createBuffer(2, len, SR);
      for (let c = 0; c < 2; c++) {
        const d = b.getChannelData(c);
        let s = 0;
        for (let i = pre; i < len; i++) {
          const u = (i - pre) / (len - pre);
          const fc = damp + (9000 - damp) * Math.pow(1 - u, 3);
          s += (1 - Math.exp(-TAU * fc / SR)) * ((Math.random() * 2 - 1) - s);
          d[i] = s * Math.pow(1 - u, decay);
        }
        for (let k = 0; k < 6; k++) d[pre + Math.floor(SR * rnd(0.004, 0.05))] += rnd(0.3, 0.6) * (Math.random() < 0.5 ? -1 : 1);
      }
      return b;
    },
    _buf(data) {
      const b = this.ctx.createBuffer(1, data.length, this.SR);
      b.getChannelData(0).set(data);
      return b;
    },
    _noiseBuf(sec) {
      const d = new Float32Array(Math.floor(this.SR * sec));
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      return this._buf(d);
    },
    /* brown noise that loops without a seam (its tail is cross-faded into its head) */
    _brownBuf(sec) {
      const n = Math.floor(this.SR * sec), X = Math.floor(this.SR * 0.5);
      const raw = new Float32Array(n + X);
      let last = 0;
      for (let i = 0; i < raw.length; i++) { last = (last + 0.02 * (Math.random() * 2 - 1)) / 1.02; raw[i] = last * 3.2; }
      const d = raw.slice(0, n);
      for (let i = 0; i < X; i++) { const u = i / X; d[i] = raw[i] * u + raw[n + i] * (1 - u); }
      return this._buf(d);
    },

    /* render instrument notes ahead of time, a few per frame */
    _warm() {
      const L = [['wood', 88], ['wood', 86], ['wood', 64], ['wood', 71], ['muted', 64], ['muted', 60],
        ['marimba', 79], ['marimba', 84], ['marimba', 88], ['marimba', 91], ['marimba', 96], ['marimba', 60], ['marimba', 64], ['marimba', 67], ['marimba', 72],
        ['kalimba', 79], ['kalimba', 84], ['kalimba', 88], ['kalimba', 91], ['kalimba', 96],
        ['pan', 72], ['pan', 76], ['pan', 79], ['pan', 84], ['pan', 88], ['pan', 91]];
      PEARL.forEach((m) => { L.push(['glass', m]); L.push(['glass', m + 12]); L.push(['kalimba', m - 12]); });
      CHIME.forEach((m) => L.push(['glass', m]));
      L.push(['glass', 108]);
      this._queue(L);
    },
    _queue(list) {
      this._q.push.apply(this._q, list);
      if (!this._qt) this._qt = setTimeout(() => this._drain(), 30);
    },
    _drain() {
      this._qt = null;
      let k = 0;
      while (this._q.length && k < 3) {
        const it = this._q.shift();
        if (!this._cache[it[0] + '|' + it[1].toFixed(2)]) { this._note(it[0], it[1]); k++; }
      }
      if (this._q.length) this._qt = setTimeout(() => this._drain(), 24);
    },
    _note(inst, m) {
      const key = inst + '|' + m.toFixed(2);
      const hit = this._cache[key];
      if (hit) return hit;
      const f = mtof(m), SR = this.SR;
      const data = inst === 'guitar' ? DSP.guitar(SR, f) : inst === 'bass' ? DSP.bass(SR, f) : DSP.modal(SR, f, SPEC[inst]);
      return (this._cache[key] = this._buf(data));
    },

    setSfx(on) { this.sfxOn = on; if (this.sfx) this.sfx.gain.setTargetAtTime(on ? 1 : 0, this.ctx.currentTime, 0.05); },
    setMusic(on) {
      this.musicOn = on;
      if (!this.ctx) return;
      this.music.gain.setTargetAtTime(on ? 1 : 0, this.ctx.currentTime, 0.2);
      clearTimeout(this._offT);
      if (on) { if (this._musicWanted) this.startMusic(); return; }
      /* once it has faded, stop playing notes nobody hears */
      this._offT = setTimeout(() => { if (!this.musicOn) { this._songStop(0.1); this._ambStop(); } }, 900);
    },
    duckFor(on) {
      this._ducked = on;
      if (!this.duck) return;
      const t = this.ctx.currentTime;
      this.duck.gain.setTargetAtTime(on ? 0.32 : 1, t, on ? 0.09 : 0.6);
      this.ambDuck.gain.setTargetAtTime(on ? 0.6 : 1, t, on ? 0.12 : 0.8);
    },

    /* ---------- building blocks ---------- */
    _ok() { return !!this.ctx && this.ctx.state !== 'closed' && this.sfxOn; },
    _pan(o) {
      if (!o) return 0;
      if (o.pan != null) return o.pan;
      let x = o.x;
      if (x == null && o.el && G.Stage && G.Stage.box) { try { x = G.Stage.box(o.el).cx; } catch (e) { x = null; } }
      return x == null ? 0 : this._panX(x);
    },
    _panX(x) { return clamp((x - 960) / 960, -1, 1) * 0.55; },
    _hold(p, t) {
      if (p.cancelAndHoldAtTime) p.cancelAndHoldAtTime(t);
      else { const v = p.value; p.cancelScheduledValues(t); p.setValueAtTime(v, t); }
    },
    /* connect a voice: optional pan (or a pan sweep), dry to its bus, wet to its room */
    _route(n, o) {
      const ctx = this.ctx;
      if ((o.pan || o.pan2 != null) && ctx.createStereoPanner) {
        const p = ctx.createStereoPanner(), t = o.t != null ? o.t : ctx.currentTime;
        p.pan.setValueAtTime(clamp(o.pan || 0, -1, 1), t);
        if (o.pan2 != null) p.pan.linearRampToValueAtTime(clamp(o.pan2, -1, 1), t + (o.dur || 0.3));
        n.connect(p); n = p;
      }
      let dry, wet;
      if (o.bus === 'song') { dry = o.S.bus; wet = o.S.send; }
      else if (o.bus === 'amb') { dry = this.ambBus; wet = this.ambSend; }
      else { dry = this.sfxIn; wet = this.fxSend; }
      n.connect(dry);
      if (o.wet) { const s = ctx.createGain(); s.gain.value = o.wet; n.connect(s); s.connect(wet); }
    },
    /* play a rendered buffer. o: t (absolute) | at (from now), v, rate, pan, wet, lp, bus */
    _play(buf, o) {
      const ctx = this.ctx;
      const t = o.t != null ? Math.max(o.t, ctx.currentTime) : ctx.currentTime + (o.at || 0);
      const src = ctx.createBufferSource(); src.buffer = buf;
      if (o.rate && o.rate !== 1) src.playbackRate.value = o.rate;
      const g = ctx.createGain(); g.gain.value = o.v == null ? 0.3 : o.v;
      src.connect(g);
      let n = g;
      if (o.lp) { const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = o.lp; g.connect(f); n = f; }
      this._route(n, Object.assign({}, o, { t }));
      src.start(t);
      return src;
    },
    /* an instrument note (MIDI m); o.detune in semitones; a hair of natural pitch drift */
    _hit(inst, m, o) {
      o = o || {};
      const r = Math.pow(2, ((o.detune || 0) + rnd(-0.02, 0.02)) / 12);
      return this._play(this._note(inst, m), Object.assign({}, o, { rate: r }));
    },
    /* one bubble at f Hz; o.xi picks the chirp (0 slow … 3 drip) */
    _bubbleAt(f, o) {
      o = o || {};
      f = clamp(f, BUB_LO, BUB_HI);
      const i = Math.round(Math.log(f / BUB_LO) / Math.log(BUB_HI / BUB_LO) * (BUB_N - 1));
      const xi = o.xi == null ? 1 : o.xi, key = i + '|' + xi;
      const b = this._bub[key] || (this._bub[key] = this._buf(DSP.bubble(this.SR, BUB_F[i], XI[xi])));
      return this._play(b, Object.assign({}, o, { rate: f / BUB_F[i] }));
    },
    /* filtered noise with an envelope: water rushing, swishes, clicks */
    _noise(o) {
      const ctx = this.ctx, t = o.t != null ? o.t : ctx.currentTime + (o.at || 0);
      const d = o.dur || 0.2, a = Math.min(o.a || 0.005, d * 0.8), gl = o.glide || d;
      const src = ctx.createBufferSource(); src.buffer = o.brown ? this.brown : this.noise; src.loop = true;
      const f = ctx.createBiquadFilter(); f.type = o.type || 'bandpass'; f.Q.value = o.q || 0.8;
      f.frequency.setValueAtTime(o.f || 1000, t);
      if (o.f2) f.frequency.exponentialRampToValueAtTime(o.f2, t + gl);
      if (o.f3 && gl < d) f.frequency.exponentialRampToValueAtTime(o.f3, t + d);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(Math.max(0.0002, o.v || 0.2), t + a);
      g.gain.exponentialRampToValueAtTime(0.0001, t + d);
      src.connect(f);
      let n = f;
      if (o.lp) { const l = ctx.createBiquadFilter(); l.type = 'lowpass'; l.frequency.value = o.lp; n.connect(l); n = l; }
      n.connect(g);
      this._route(g, { pan: o.pan, pan2: o.pan2, t, dur: d, wet: o.wet, bus: o.bus });
      src.start(t, Math.random() * 1.5); src.stop(t + d + 0.05);
      return src;
    },
    _shake(at, v) { this._play(G.pick(this.shakers), { at, v, pan: 0.25, wet: 0.15 }); },

    /* kept for older callers: a plain tone, and filtered noise */
    tone(o) {
      if (!this._ok()) return;
      const ctx = this.ctx, t = ctx.currentTime + (o.at || 0), d = o.dur || 0.2;
      const osc = ctx.createOscillator(), g = ctx.createGain();
      osc.type = o.type || 'sine';
      osc.frequency.setValueAtTime(o.f, t);
      if (o.f2) osc.frequency.exponentialRampToValueAtTime(o.f2, t + (o.glide || d));
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(Math.max(0.0002, o.v || 0.3), t + (o.a || 0.005));
      g.gain.exponentialRampToValueAtTime(0.0001, t + (o.a || 0.005) + d);
      osc.connect(g);
      this._route(g, { wet: o.wet });
      osc.start(t); osc.stop(t + (o.a || 0.005) + d + 0.05);
    },
    hiss(o) { if (this._ok()) this._noise(Object.assign({ type: o.ft }, o)); },

    /* ============================================================
       The sound palette. Optional o: { x } stage x or { el } to place it, { at } to delay it.
       ============================================================ */
    bubble(pitch, o) {
      if (!this._ok()) return;
      o = o || {};
      this._bubbleAt(900 * (pitch || 1) * rnd(0.85, 1.2), { xi: 1, v: 0.2, at: o.at, pan: this._pan(o), wet: 0.35 });
    },
    /* a little group of bubbles breaking free, each a touch smaller than the last */
    bubbles(n, o) {
      if (!this._ok()) return;
      o = o || {};
      const pan = this._pan(o), k = o.v || 1;
      let at = o.at || 0;
      for (let i = 0; i < (n || 4); i++) {
        this._bubbleAt(rnd(650, 1500) * (1 + i * 0.06), { xi: 1, v: rnd(0.1, 0.18) * k, at, pan: pan + rnd(-0.15, 0.15), wet: 0.35 });
        at += rnd(0.04, 0.09);
      }
    },
    /* a touch: a soft water "plip" on a little wooden knock */
    tap(o) {
      if (!this._ok()) return;
      const pan = this._pan(o);
      this._bubbleAt(rnd(1150, 1450), { xi: 2, v: 0.2, pan, wet: 0.2 });
      this._hit('wood', 86, { v: 0.08, pan, detune: rnd(-0.4, 0.4) });
    },
    /* a keypad key: a pebble-on-shell tock */
    key(o) {
      if (!this._ok()) return;
      const pan = this._pan(o);
      this._hit('wood', 88, { v: 0.24, pan, detune: rnd(-0.5, 0.5) });
      this._hit('wood', 64, { v: 0.07, pan });
    },
    /* a bubble popping; pop(step) climbs a chord, so counting 1, 2, 3 goes up */
    pop(step, o) {
      if (!this._ok()) return;
      if (step && typeof step === 'object') { o = step; step = null; }
      const pan = this._pan(o);
      const f = step == null ? rnd(1000, 1250) : 950 * Math.pow(2, [0, 4, 7, 12, 16, 19][step % 6] / 12);
      this._bubbleAt(f, { xi: 2, v: 0.2, pan, wet: 0.25 });
      this._noise({ type: 'highpass', f: 2800, dur: 0.012, a: 0.001, v: 0.05, pan });
    },
    /* counting parts: one bubble pop per part, stepping up a major scale, so counting a glass of
       eight parts lands on the octave; step 0 is the first part */
    count(step, o) {
      if (!this._ok()) return;
      const pan = this._pan(o);
      const f = 900 * Math.pow(2, [0, 2, 4, 5, 7, 9, 11, 12][step % 8] / 12);
      this._bubbleAt(f, { xi: 2, v: 0.21, pan, wet: 0.25 });
      this._noise({ type: 'highpass', f: 2800, dur: 0.012, a: 0.001, v: 0.05, pan });
    },
    /* right: a short wooden or tine chime (three variations, never the same twice running),
       then a few happy bubbles rise after it */
    right(o) {
      if (!this._ok()) return;
      const pan = this._pan(o);
      const V = [
        [['marimba', [84, 88, 91]], ['glass', [96]]],
        [['kalimba', [79, 84, 88, 91]], ['glass', [100]]],
        [['marimba', [88, 91, 96]], ['kalimba', [96]]]
      ];
      let k = G.randInt(0, V.length - 1);
      if (k === this._lastRight) k = (k + 1) % V.length;
      this._lastRight = k;
      const lead = V[k][0], top = V[k][1];
      lead[1].forEach((m, i) => this._hit(lead[0], m, { at: i * 0.075, v: 0.3, pan: pan + (i - 1) * 0.08, wet: 0.35 }));
      const tEnd = lead[1].length * 0.075;
      top[1].forEach((m) => this._hit(top[0], m, { at: tEnd, v: 0.12, pan, wet: 0.5 }));
      this.bubbles(3, { at: tEnd + 0.05, pan, v: 0.55 });
    },
    /* not quite: a gentle, muted "uh-oh" on wood and a low sorry blub, never harsh */
    wrong(o) {
      if (!this._ok()) return;
      const pan = this._pan(o);
      this._hit('muted', 64, { v: 0.34, pan, wet: 0.2 });
      this._hit('muted', 60, { at: 0.16, v: 0.34, pan, wet: 0.2 });
      this._bubbleAt(210, { xi: 0, v: 0.18, at: 0.08, pan, wet: 0.3 });
    },
    /* the memory game's two cards don't match: two soft bubbles stepping down, a little shrug
       that only says "not these two", never the "uh-oh" of a wrong answer */
    miss(o) {
      if (!this._ok()) return;
      const pan = this._pan(o);
      this._bubbleAt(rnd(620, 690), { xi: 1, v: 0.15, pan, wet: 0.3 });
      this._bubbleAt(rnd(450, 500), { xi: 1, v: 0.14, at: 0.14, pan, wet: 0.3 });
    },
    /* something moving through water: the pushed water swells and passes (left to right, or
       o.from → o.to in stage x), then a few bubbles shake loose behind it */
    whoosh(len, o) {
      if (!this._ok()) return;
      o = o || {};
      const d = len || 0.5, at = o.at || 0, k = o.v || 1;
      const p0 = o.from != null ? this._panX(o.from) : -0.35, p1 = o.to != null ? this._panX(o.to) : 0.35;
      this._noise({ type: 'bandpass', f: 230, f2: 950, f3: 320, glide: d * 0.45, q: 0.9, dur: d, a: d * 0.4, v: 0.6 * k, pan: p0, pan2: p1, wet: 0.35, lp: 1900, at });
      this._noise({ brown: true, type: 'lowpass', f: 170, dur: d * 0.75, a: d * 0.3, v: 0.65 * k, pan: (p0 + p1) / 2, at });
      this.bubbles(G.randInt(2, 4), { at: at + d * 0.6, pan: p1, v: 0.55 * k });
    },
    /* a quick, brighter swish */
    swoosh(o) {
      if (!this._ok()) return;
      o = o || {};
      const at = o.at || 0;
      this._noise({ type: 'bandpass', f: 500, f2: 2400, f3: 900, glide: 0.12, q: 1.2, dur: 0.24, a: 0.05, v: 0.36, pan: -0.2, pan2: 0.3, wet: 0.3, lp: 4000, at });
      this.bubbles(2, { at: at + 0.15, v: 0.5, pan: 0.3 });
    },
    /* a card turning over: a flick of air, then it lands */
    flip(o) {
      if (!this._ok()) return;
      const pan = this._pan(o);
      this._noise({ type: 'bandpass', f: 2600, f2: 4200, glide: 0.03, q: 1.4, dur: 0.045, a: 0.002, v: 0.26, pan });
      this._noise({ type: 'bandpass', f: 1200, q: 1, dur: 0.03, a: 0.001, v: 0.15, at: 0.06, pan });
      this._hit('wood', 71, { at: 0.065, v: 0.09, pan });
    },
    /* something small dropping into water: the classic plunk */
    drop(o) {
      if (!this._ok()) return;
      const pan = this._pan(o);
      this._bubbleAt(rnd(380, 450), { xi: 2, v: 0.32, pan, wet: 0.35 });
      this._noise({ type: 'lowpass', f: 1400, dur: 0.07, a: 0.002, v: 0.08, pan });
    },
    /* a splash: the hit, a burst of bubbles under it, then a couple of drops falling back */
    splash(o) {
      if (!this._ok()) return;
      const pan = this._pan(o);
      this._noise({ type: 'lowpass', f: 6000, f2: 700, glide: 0.28, q: 0.5, dur: 0.32, a: 0.004, v: 0.22, pan, wet: 0.35 });
      this._noise({ brown: true, type: 'lowpass', f: 300, dur: 0.2, a: 0.005, v: 0.2, pan });
      for (let i = 0; i < 8; i++) this._bubbleAt(rnd(500, 2600), { xi: 1, v: rnd(0.06, 0.14), at: 0.03 + rnd(0, 0.3), pan: pan + rnd(-0.2, 0.2), wet: 0.35 });
      this._bubbleAt(rnd(1900, 2600), { xi: 3, v: 0.07, at: rnd(0.35, 0.45), pan });
      this._bubbleAt(rnd(2100, 2900), { xi: 3, v: 0.05, at: rnd(0.55, 0.7), pan });
    },
    /* water going into a tank in gulps; o.level (0–1) raises the pitch as it fills,
       o.down makes each gulp lower (emptying) */
    glug(n, o) {
      if (!this._ok()) return;
      o = o || {};
      const pan = this._pan(o), lvl = o.level == null ? 0.4 : clamp(o.level, 0, 1);
      const base = 230 * Math.pow(2, lvl * 1.3);
      let at = o.at || 0;
      for (let i = 0; i < (n || 1); i++) {
        const f = base * Math.pow(o.down ? 0.92 : 1.07, i) * rnd(0.94, 1.06);
        this._bubbleAt(f, { xi: 1, v: 0.25, at, pan, wet: 0.3 });
        this._bubbleAt(f * rnd(1.9, 2.4), { xi: 1, v: 0.07, at: at + 0.02, pan });
        this._noise({ type: 'bandpass', f: f * 1.5, q: 2, dur: 0.07, a: 0.01, v: 0.05, at, pan });
        at += rnd(0.09, 0.14);
      }
    },
    /* a tank emptying: gurgles that sink lower and lower */
    drain(o) {
      if (!this._ok()) return;
      const pan = this._pan(o);
      let at = (o && o.at) || 0;
      for (let i = 0; i < 6; i++) {
        const f = 620 * Math.pow(0.86, i) * rnd(0.94, 1.06);
        this._bubbleAt(f, { xi: 0, v: 0.24 - i * 0.025, at, pan, wet: 0.3 });
        this._noise({ type: 'bandpass', f: f * 1.4, q: 2.2, dur: 0.08, a: 0.01, v: 0.05, at, pan });
        at += rnd(0.07, 0.11);
      }
    },
    /* a pearl lands: a glass-and-shell "ting"; pearl(i) climbs the scale as pearls are won */
    pearl(i, o) {
      if (!this._ok()) return;
      if (i && typeof i === 'object') { o = i; i = null; }
      const pan = this._pan(o);
      const m = i == null ? G.pick(PEARL.slice(0, 5)) : PEARL[clamp(i, 0, PEARL.length - 1)];
      this._hit('glass', m, { v: 0.26, pan, wet: 0.55 });
      this._hit('glass', m + 12, { at: 0.06, v: 0.07, pan, wet: 0.6 });
      this._hit('kalimba', m - 12, { v: 0.1, pan, wet: 0.3 });
    },
    /* glints of light: a few wind-chime notes */
    sparkle(at, o) {
      if (!this._ok()) return;
      let t = at || 0;
      const p = this._pan(o);
      for (let i = 0; i < 5; i++) {
        this._hit('glass', G.pick(CHIME), { at: t, v: rnd(0.06, 0.11), pan: clamp(p + rnd(-0.5, 0.5), -0.8, 0.8), wet: 0.6 });
        t += rnd(0.035, 0.07);
      }
    },
    /* the celebration: a steel-pan run up, a ringing chord with marimba and strummed guitar,
       shaker on every note, a burst of bubbles and chimes */
    fanfare() {
      if (!this._ok()) return;
      [72, 76, 79, 84].forEach((m, i) => {
        this._hit('pan', m, { at: i * 0.1, v: 0.3, pan: -0.3 + i * 0.2, wet: 0.3 });
        this._shake(i * 0.1, i === 3 ? 0.12 : 0.07);
      });
      const t = 0.46;
      [84, 88, 91].forEach((m) => this._hit('pan', m, { at: t, v: 0.22, wet: 0.4 }));
      [60, 64, 67, 72].forEach((m, i) => this._hit('marimba', m, { at: t + i * 0.012, v: 0.16, wet: 0.35 }));
      [48, 55, 60, 64].forEach((m, i) => this._hit('guitar', m, { at: t + i * 0.014, v: 0.16, pan: -0.2, wet: 0.25 }));
      this._shake(t, 0.16);
      this.bubbles(8, { at: t + 0.05, v: 0.7 });
      this.sparkle(t + 0.15);
    },
    /* the magic rewind: chimes and bubbles played backwards, so they swell in, then a glint */
    rewind(o) {
      if (!this._ok()) return;
      if (!this._revB) this._revB = this._renderRewind();
      this._play(this._revB, { v: 0.55, wet: 0.4, pan: this._pan(o) });
      this.sparkle(0.78);
    },
    _renderRewind() {
      const SR = this.SR, x = new Float32Array(Math.ceil(0.9 * SR));
      [108, 105, 103, 100, 98, 96, 93].forEach((m, i) => DSP.mix(x, this._note('glass', m).getChannelData(0), Math.round((0.02 + i * 0.07) * SR), 0.35));
      for (let i = 0; i < 16; i++) DSP.mix(x, DSP.bubble(SR, rnd(500, 2600), 0.1), Math.round(rnd(0, 0.6) * SR), 0.25);
      x.reverse();
      DSP.fadeIn(x, SR, 0.15); DSP.fadeOut(x, SR, 0.01);
      return this._buf(DSP.norm(x, 0.8));
    },
    /* the big button: the press, the water rushing, the bubbles it stirred, a glint */
    startPress() {
      if (!this._ok()) return;
      this.pop();
      this.whoosh(0.9, { at: 0.05 });
      this.bubbles(7, { at: 0.3, v: 0.8 });
      this.sparkle(0.45);
    },
    /* the fish: a flick of its tail, or a few bubbles blown */
    swim(o) {
      if (!this._ok()) return;
      this._noise({ type: 'bandpass', f: 300, f2: 700, f3: 350, glide: 0.15, q: 1, dur: 0.35, a: 0.08, v: 0.18, pan: this._pan(o), lp: 1500 });
    },
    blub(o) {
      if (!this._ok()) return;
      const pan = this._pan(o);
      [900, 1100, 1350].forEach((f, i) => this._bubbleAt(f * rnd(0.92, 1.08), { xi: 2, v: 0.12 - i * 0.02, at: i * rnd(0.07, 0.09), pan, wet: 0.3 }));
    },

    /* Water pouring for `dur` seconds (or until stop()). Returns stop(), which also has
       stop.level(u): how full the receiving tank is (0–1), so the hollow note climbs, and
       stop.flow(r): how hard the stream runs (0–1). Pass o.x / o.el to place it. */
    pour(dur, o) {
      if (dur && typeof dur === 'object') { o = dur; dur = 0; }
      o = o || {};
      const noop = () => {};
      noop.level = noop.flow = noop.sched = () => {};
      if (!this._ok()) return noop;
      const ctx = this.ctx, t = ctx.currentTime, pan = this._pan(o), SR = this.SR;
      const out = ctx.createGain();
      out.gain.setValueAtTime(0.0001, t);
      out.gain.exponentialRampToValueAtTime(1, t + 0.07);
      this._route(out, { pan, wet: 0.3, t });
      const nodes = [];
      const loop = (buf) => { const s = ctx.createBufferSource(); s.buffer = buf; s.loop = true; s.start(t, rnd(0, 1.5)); nodes.push(s); return s; };
      const filt = (type, f, q) => { const b = ctx.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; return b; };
      const gain = (v) => { const g = ctx.createGain(); g.gain.value = v; return g; };
      /* the stream: a splashy hiss where it lands, wobbling as it falls */
      const hf = filt('bandpass', 2400, 0.7), hg = gain(0.08);
      loop(this.noise).connect(hf); hf.connect(hg); hg.connect(out);
      const wob = ctx.createOscillator(); wob.frequency.value = 6.5;
      const wg = gain(500); wob.connect(wg); wg.connect(hf.frequency); wob.start(t); nodes.push(wob);
      /* the hollow note of the air above the water: it climbs as the tank fills */
      const r1 = filt('bandpass', 300, 10), r3 = filt('bandpass', 900, 14), rg = gain(1.9), r3g = gain(0.5);
      const rs = loop(this.noise);
      rs.connect(r1); r1.connect(rg); rg.connect(out);
      rs.connect(r3); r3.connect(r3g); r3g.connect(out);
      /* the low churn of water hitting water */
      const bf = filt('lowpass', 420, 0.5), bg = gain(0.19);
      loop(this.brown).connect(bf); bf.connect(bg); bg.connect(out);

      let level = clamp(o.level || 0, 0, 1), flow = 1, alive = true, timer = null;
      const setRes = (at) => {
        const f = Math.min(1700, 300 / (1 - 0.8 * level));
        r1.frequency.setTargetAtTime(f, at, 0.04);
        r3.frequency.setTargetAtTime(Math.min(SR * 0.4, f * 3), at, 0.04);
      };
      setRes(t);
      /* first contact: a plunk as the stream breaks the surface */
      this._bubbleAt(rnd(330, 420), { xi: 2, v: 0.3, pan, wet: 0.3 });
      this._noise({ type: 'lowpass', f: 3000, f2: 900, dur: 0.12, a: 0.003, v: 0.1, pan });
      /* bubbles: many small, some middling, now and then a big gulp of air */
      let bt = t + 0.04;
      const sched = (until) => {
        while (bt < until) {
          bt += -Math.log(1 - Math.random()) / (18 + 70 * flow);
          const big = Math.random() < 0.06;
          const f = big ? rnd(260, 480) : 650 * Math.pow(7, Math.pow(Math.random(), 0.75));
          const v = (big ? 0.16 : 0.11 * Math.pow(650 / f, 0.35)) * (0.5 + 0.5 * flow);
          this._bubbleAt(f, { t: bt, v, xi: 1, pan: pan + rnd(-0.12, 0.12), wet: 0.25 });
        }
      };
      const tick = () => { if (!alive) return; sched(ctx.currentTime + 0.12); timer = setTimeout(tick, 50); };
      tick();
      const stop = () => {
        if (!alive) return;
        alive = false;
        clearTimeout(timer);
        const n = ctx.currentTime;
        this._hold(out.gain, n);
        out.gain.exponentialRampToValueAtTime(0.0001, n + 0.2);
        nodes.forEach((s) => { try { s.stop(n + 0.3); } catch (e) { /* noop */ } });
        /* the last drops fall from the lip */
        [[0.14, 0.12], [0.38, 0.08], [0.75, 0.05]].forEach((d) => this._bubbleAt(rnd(1700, 2600), { xi: 3, v: d[1], at: d[0], pan, wet: 0.35 }));
        setTimeout(() => { try { out.disconnect(); } catch (e) { /* noop */ } }, 1500);
      };
      stop.level = (u) => { level = clamp(u, 0, 1); if (alive) setRes(ctx.currentTime); };
      stop.flow = (r) => {
        flow = clamp(r, 0, 1);
        if (!alive) return;
        const at = ctx.currentTime;
        hg.gain.setTargetAtTime(0.025 + 0.08 * flow, at, 0.05);
        rg.gain.setTargetAtTime(0.5 + 1.6 * flow, at, 0.05);
        bg.gain.setTargetAtTime(0.05 + 0.16 * flow, at, 0.05);
      };
      stop.sched = sched;
      if (dur) setTimeout(stop, dur * 1000);
      return stop;
    },

    /* ============================================================
       Music. startMusic(mode): 'start' | 'lesson' | 'end' — or no mode to resume the last.
       It plays once the audio is unlocked and music is on.
       ============================================================ */
    startMusic(mode) {
      if (mode) this._mode = mode;
      if (!this._mode) this._mode = 'lesson';
      this._musicWanted = true;
      if (!this.ctx || !this.musicOn) return;
      clearTimeout(this._offT);
      this._ambStart();
      if (!this._song || this._song.mode !== this._mode) this._songStart(this._mode);
    },
    stopMusic() {
      this._musicWanted = false;
      if (!this.ctx) return;
      this._songStop(1.2);
      this._ambStop();
    },

    _songStart(mode) {
      const ctx = this.ctx, M = MODES[mode] || MODES.lesson, now = ctx.currentTime;
      const had = !!this._song;
      this._songStop(M.fadeOld || 1.4);
      const bus = ctx.createGain();
      const start = now + (M.delay != null ? M.delay : had ? 0.5 : 0.1);
      bus.gain.setValueAtTime(0.0001, now);
      bus.gain.setValueAtTime(0.0001, start);
      bus.gain.exponentialRampToValueAtTime(M.gain, start + (had ? 2 : 1));
      bus.connect(this.duck);
      const send = ctx.createGain(); send.connect(this.musicVerb);
      const S = { mode, M, bus, send, next: start, step: 0, secIdx: 0, bar: -1, cycle: 0, eighth: 30 / M.bpm };
      this._song = S;
      this._prerender(M);
      this._tick();
    },
    _songStop(fade) {
      const S = this._song;
      clearTimeout(this._mt);
      if (!S) return;
      this._song = null;
      const now = this.ctx.currentTime;
      this._hold(S.bus.gain, now);
      S.bus.gain.setTargetAtTime(0.0001, now, fade / 3);
      setTimeout(() => { try { S.bus.disconnect(); S.send.disconnect(); } catch (e) { /* noop */ } }, (fade * 2 + 2.5) * 1000);
    },
    _prerender(M) {
      const want = [];
      M.order.forEach((name) => {
        const sec = SEC[name];
        sec.ch.forEach((c) => {
          const ch = CH[c];
          if (sec.gtr || sec.strum) ch.g.forEach((m) => want.push(['guitar', m]));
          if (sec.bass) [0, 7, 12].forEach((d) => want.push(['bass', ch.b + d]));
        });
        if (sec.mel) MEL[sec.mel].forEach((bar) => bar.forEach((m) => {
          if (!m) return;
          want.push([sec.inst, m]);
          if (sec.alt) want.push([sec.alt, m]);
          if (sec.dbl) want.push([sec.dbl, m + 12]);
        }));
        if (sec.chimes) CHIME.forEach((m) => want.push(['glass', m]));
      });
      this._queue(want);
    },
    _tick() {
      const S = this._song;
      if (!S) return;
      this._sched(S, this.ctx.currentTime + 0.3);
      this._mt = setTimeout(() => this._tick(), 60);
    },
    _sched(S, until) {
      while (S.next < until) { this._step(S, S.next); S.next += S.eighth; S.step++; }
    },
    _bar(S, t) {
      const M = S.M;
      S.bar++;
      let sec = SEC[M.order[S.secIdx]];
      if (S.bar >= sec.ch.length) {
        S.bar = 0; S.secIdx++;
        if (S.secIdx >= M.order.length) { S.secIdx = M.loopFrom; S.cycle++; }
        sec = SEC[M.order[S.secIdx]];
      }
      S.sec = sec;
      S.chord = CH[sec.ch[S.bar]];
      if (sec.pad && t >= this.ctx.currentTime - 0.02) this._pad(S, S.chord.p, t, S.eighth * 8, sec.pad);
    },
    /* one eighth note of the arrangement */
    _step(S, t) {
      const e = S.step % 8;
      if (e === 0) this._bar(S, t);
      if (t < this.ctx.currentTime - 0.02) return;      // fell behind (a busy moment): keep the beat, skip the notes
      const sec = S.sec, ch = S.chord;
      const late = () => rnd(0, 0.014);                  // players are never exactly on the grid
      const on = (o) => Object.assign(o, { bus: 'song', S });
      if (sec.gtr) {
        const gi = GPAT[e];
        this._hit('guitar', ch.g[gi], on({ t: t + late(), v: (gi < 2 ? 0.26 : 0.17) * sec.gtr * rnd(0.85, 1.1), pan: gi < 2 ? -0.18 : 0.12, wet: 0.22 }));
      }
      if (sec.strum && STRUM[e]) {
        const s = STRUM[e], notes = s > 0 ? ch.g : ch.g.slice().reverse();
        notes.forEach((m, k) => this._hit('guitar', m, on({ t: t + k * 0.012 + late(), v: 0.11 * Math.abs(s) * rnd(0.85, 1.1), pan: -0.25, wet: 0.2 })));
      }
      if (sec.bass) {
        const off = sec.bass === 'calypso' ? CALY[e] : e === 0 ? 0 : e === 4 ? 7 : null;
        if (off != null) this._hit('bass', ch.b + off, on({ t: t + late() * 0.5, v: 0.36 * rnd(0.9, 1.05), wet: 0.08 }));
      }
      if (sec.mel) {
        const bars = MEL[sec.mel], m = bars[S.bar % bars.length][e];
        if (m) {
          const inst = sec.alt && S.cycle % 2 ? sec.alt : sec.inst;
          const v = (e === 0 || e === 4 ? 0.34 : 0.27) * (sec.melV || 1) * rnd(0.88, 1.08);
          this._hit(inst, m, on({ t: t + late(), v, pan: 0.15, wet: 0.38 }));
          if (sec.dbl && (e === 0 || e === 4)) this._hit(sec.dbl, m + 12, on({ t: t + 0.01, v: v * 0.18, pan: 0.3, wet: 0.6 }));
        }
      }
      if (sec.shk) {
        const v = (sec.shk === 'calypso' ? SHK_CALY : SHK_SOFT)[e];
        if (v) this._play(G.pick(this.shakers), on({ t: t + late() * 0.5, v: v * rnd(0.8, 1.1), pan: 0.38, wet: 0.15 }));
      }
      if (sec.chimes && e === 3 && Math.random() < 0.45) {
        this._hit('glass', G.pick(CHIME), on({ t: t + rnd(0, S.eighth * 3), v: rnd(0.035, 0.06), pan: rnd(-0.6, 0.6), wet: 0.75 }));
      }
    },
    /* a soft, breathing pad under each bar */
    _pad(S, notes, t, len, lvl) {
      const ctx = this.ctx, end = t + len;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(lvl, t + 0.9);
      g.gain.setValueAtTime(lvl, end - 0.1);
      g.gain.exponentialRampToValueAtTime(0.0001, end + 1.2);
      const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.Q.value = 0.5;
      lp.frequency.setValueAtTime(520, t);
      lp.frequency.linearRampToValueAtTime(980, t + len * 0.55);
      lp.frequency.linearRampToValueAtTime(620, end + 1.2);
      lp.connect(g); g.connect(S.bus);
      const s = ctx.createGain(); s.gain.value = 0.6; g.connect(s); s.connect(S.send);
      notes.forEach((m, i) => {
        const f = mtof(m), v = 0.017 * (1 - i * 0.1);
        [['triangle', -6], ['sine', 7]].forEach((tv) => {
          const o = ctx.createOscillator(); o.type = tv[0]; o.frequency.value = f; o.detune.value = tv[1] + rnd(-3, 3);
          const og = ctx.createGain(); og.gain.value = v;
          o.connect(og); og.connect(lp);
          o.start(t); o.stop(end + 1.3);
        });
      });
    },

    /* ---------- the ocean itself ---------- */
    _ambStart() {
      if (this._amb) return;
      const ctx = this.ctx, now = ctx.currentTime;
      const out = ctx.createGain();
      out.gain.setValueAtTime(0.0001, now);
      out.gain.exponentialRampToValueAtTime(1, now + 3.5);
      out.connect(this.ambBus);
      const nodes = [];
      const lfo = (hz, depth, param) => {
        const o = ctx.createOscillator(); o.frequency.value = hz;
        const g = ctx.createGain(); g.gain.value = depth;
        o.connect(g); g.connect(param); o.start(now); nodes.push(o);
      };
      /* the swell: deep water moving overhead, a little different in each ear */
      [[-0.55, 0.083, 0.051], [0.55, 0.067, 0.043]].forEach((c) => {
        const s = ctx.createBufferSource(); s.buffer = this.brown; s.loop = true;
        const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 360; f.Q.value = 0.4;
        const g = ctx.createGain(); g.gain.value = 0.075;
        lfo(c[1], 0.035, g.gain); lfo(c[2], 130, f.frequency);
        s.connect(f); f.connect(g);
        let n = g;
        if (ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = c[0]; g.connect(p); n = p; }
        n.connect(out);
        s.start(now, rnd(0, 5)); nodes.push(s);
      });
      /* the hush: fine moving water, very soft */
      const h = ctx.createBufferSource(); h.buffer = this.noise; h.loop = true;
      const hf = ctx.createBiquadFilter(); hf.type = 'bandpass'; hf.frequency.value = 950; hf.Q.value = 0.5;
      const hl = ctx.createBiquadFilter(); hl.type = 'lowpass'; hl.frequency.value = 2200;
      const hg = ctx.createGain(); hg.gain.value = 0.03;
      lfo(0.071, 0.015, hg.gain);
      h.connect(hf); hf.connect(hl); hl.connect(hg); hg.connect(out);
      h.start(now); nodes.push(h);
      this._amb = { out, nodes, nextBub: now + rnd(1.5, 3), nextWhale: now + rnd(9, 15) };
      this._ambTick();
    },
    _ambStop() {
      const a = this._amb;
      clearTimeout(this._at);
      if (!a) return;
      this._amb = null;
      const now = this.ctx.currentTime;
      this._hold(a.out.gain, now);
      a.out.gain.setTargetAtTime(0.0001, now, 0.4);
      a.nodes.forEach((n) => { try { n.stop(now + 2.5); } catch (e) { /* noop */ } });
      setTimeout(() => { try { a.out.disconnect(); } catch (e) { /* noop */ } }, 3000);
    },
    _ambTick() {
      const a = this._amb;
      if (!a) return;
      const now = this.ctx.currentTime, M = MODES[this._mode];
      if (now >= a.nextBub) { if (!this._ducked || Math.random() < 0.4) this._ambBubbles(now + 0.05); a.nextBub = now + rnd(2.5, 7.5); }
      if (M && M.whale && now >= a.nextWhale) { if (!this._ducked) this._whale(now + 0.1); a.nextWhale = now + rnd(38, 70); }
      this._at = setTimeout(() => this._ambTick(), 400);
    },
    /* a far-off stream of bubbles somewhere in the reef */
    _ambBubbles(t) {
      const n = G.randInt(3, 12), pan = rnd(-0.8, 0.8), base = rnd(500, 1600);
      for (let i = 0; i < n; i++) {
        this._bubbleAt(base * rnd(0.7, 1.6), { t, v: rnd(0.03, 0.07), pan: pan + rnd(-0.1, 0.1), wet: 0.7, bus: 'amb', lp: 2200, xi: 1 });
        t += rnd(0.03, 0.16);
      }
    },
    /* a whale, very far away */
    _whale(t) {
      const ctx = this.ctx, f0 = rnd(165, 235), d = rnd(2.6, 3.8);
      const o = ctx.createOscillator(); o.type = 'sawtooth';
      o.frequency.setValueAtTime(f0, t);
      o.frequency.exponentialRampToValueAtTime(f0 * rnd(1.45, 1.75), t + d * 0.38);
      o.frequency.exponentialRampToValueAtTime(f0 * rnd(1.1, 1.3), t + d * 0.78);
      o.frequency.exponentialRampToValueAtTime(f0 * 0.82, t + d);
      const vib = ctx.createOscillator(); vib.frequency.value = rnd(3.8, 5);
      const vg = ctx.createGain(); vg.gain.value = 16; vib.connect(vg); vg.connect(o.detune);
      const f1 = ctx.createBiquadFilter(); f1.type = 'bandpass'; f1.frequency.value = 620; f1.Q.value = 1.6;
      const f2 = ctx.createBiquadFilter(); f2.type = 'bandpass'; f2.frequency.value = 1450; f2.Q.value = 3;
      const f2g = ctx.createGain(); f2g.gain.value = 0.5;
      const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 1500;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.06, t + 0.7);
      g.gain.setValueAtTime(0.06, t + d - 0.9);
      g.gain.exponentialRampToValueAtTime(0.0001, t + d);
      o.connect(f1); o.connect(f2); f2.connect(f2g); f1.connect(lp); f2g.connect(lp); lp.connect(g);
      const dry = ctx.createGain(); dry.gain.value = 0.35; g.connect(dry);
      this._route(dry, { bus: 'amb', pan: rnd(-0.7, 0.7), t });
      g.connect(this.ambSend);
      o.start(t); vib.start(t); o.stop(t + d + 0.1); vib.stop(t + d + 0.1);
    }
  });

  /* expose a short alias */
  G.sfx = A;
})();
