/* creature-audio.js — the creatures' voices and noises, made in code like the rest of the game's
   sound (no audio files).

   A cute voice here is a tiny vocal tract: a buzzing source (every harmonic of the pitch, softer
   towards the top, with a little jitter) shaped into vowels by a cascade of resonances (Klatt's
   formant resonators), plus a breath of noise, vibrato, and a faint bubbly wobble because it is
   said under water. Small creatures have small throats, so their pitch is high and their
   resonances sit higher than ours. Each creature has its own voice: the narrator fish, the crab
   (squeakier), the pufferfish (rounder), the shy shell (breathy) and the guppy (tiny). The
   "words" are intonation only: yay, wheee, ooh, aww, mm-hm, hmm, a giggle, a yawn, a snore.

   Everything else is made the way it happens: a hinge creaks by stick-slip (a train of tiny
   clicks rung through the shell or the wooden lid), a puffed-up fish squeaks like a balloon,
   claws click like castanets, a badge lands with a thump and a ring.

   Each sound is rendered once and kept; every play nudges its pitch a hair, so repeats differ.
   All of it goes through the normal sound bus (the sound toggle mutes it). Place a sound with
   { x } (stage px) or { el }, delay it with { at } (seconds). */
(function () {
  'use strict';
  const G = window.G, A = G.Audio, DSP = A.DSP;
  const TAU = Math.PI * 2;
  const rnd = (a, b) => a + Math.random() * (b - a);
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

  /* ============================================================
     The voice
     ============================================================ */
  /* vowel resonances of an adult voice (Hz); B = bandwidth multipliers (a hum is muffled) */
  const VOW = {
    a: { F: [730, 1090, 2440] }, e: { F: [530, 1840, 2480] }, i: { F: [290, 2290, 3010] }, I: { F: [390, 1990, 2550] },
    o: { F: [570, 840, 2410] }, u: { F: [320, 870, 2240] }, ae: { F: [660, 1720, 2410] }, '@': { F: [500, 1500, 2500] },
    m: { F: [260, 1150, 2300], B: [1.9, 3.2, 3.2] }
  };
  /* who is speaking: pitch, throat size (resonance scale), breathiness, brightness (source tilt),
     resonance width, and the underwater wobble */
  const VOICES = {
    fish:   { f0: 520, scale: 1.42, breath: 0.14, tilt: 1.2, bw: 1.15, gurgle: 0.12 },
    crab:   { f0: 760, scale: 1.72, breath: 0.1, tilt: 1.0, bw: 1.0, gurgle: 0.0 },
    puffer: { f0: 400, scale: 1.25, breath: 0.18, tilt: 1.35, bw: 1.3, gurgle: 0.22 },
    shell:  { f0: 640, scale: 1.6, breath: 0.3, tilt: 1.35, bw: 1.35, gurgle: 0.08 },
    guppy:  { f0: 880, scale: 1.9, breath: 0.12, tilt: 1.05, bw: 1.05, gurgle: 0.05 }
  };

  /* a smooth random wobble (for jitter and the gurgle), in -1..1 */
  function wob(SR, rate) {
    let v = 0, t = 0, k = 0;
    const a = 1 - Math.exp(-TAU * rate / SR);
    return () => { if (--k <= 0) { t = Math.random() * 2 - 1; k = Math.round(SR / rate); } v += a * (t - v); return v; };
  }
  /* value of a track [[u, v], ...] at u (v numbers or vowel names) */
  function at(track, u) {
    if (!Array.isArray(track)) return track;
    if (u <= track[0][0]) return track[0][1];
    for (let k = 1; k < track.length; k++) {
      if (u <= track[k][0]) {
        const a = track[k - 1], b = track[k], w = (u - a[0]) / Math.max(1e-6, b[0] - a[0]);
        if (typeof a[1] === 'number') return a[1] + (b[1] - a[1]) * w;
        return [a[1], b[1], w];                      // vowel pair to blend
      }
    }
    return track[track.length - 1][1];
  }
  function vowelAt(track, u, V, out) {
    const r = at(track, u);
    let F, B;
    if (Array.isArray(r)) {
      const p = VOW[r[0]], q = VOW[r[1]], w = r[2];
      F = [0, 1, 2].map((k) => p.F[k] + (q.F[k] - p.F[k]) * w);
      B = [0, 1, 2].map((k) => (p.B ? p.B[k] : 1) + ((q.B ? q.B[k] : 1) - (p.B ? p.B[k] : 1)) * w);
    } else { const p = VOW[r]; F = p.F; B = p.B || [1, 1, 1]; }
    for (let k = 0; k < 3; k++) { out[k] = F[k] * V.scale; out[3 + k] = B[k]; }
  }

  /* Render a phrase: syllables { t start s, d length s, p [[u, semitones]], v vowel or [[u, vowel]],
     a loudness, h breathy onset s, br extra breath, vib vibrato semitones, vr vibrato rate,
     trill { f, depth } (lips flapping), att, rel }. o.pitch scales the whole voice. */
  DSP.voice = function (SR, V, syls, o) {
    o = o || {};
    const end = syls.reduce((m, s) => Math.max(m, (s.t || 0) + s.d), 0) + 0.08;
    const n = Math.ceil(end * SR);
    const src = new Float32Array(n);
    const FT = [new Float32Array(n), new Float32Array(n), new Float32Array(n)];
    const BT = [new Float32Array(n), new Float32Array(n), new Float32Array(n)];
    const HMAX = 64, amp = new Float32Array(HMAX + 1);
    for (let h = 1; h <= HMAX; h++) amp[h] = Math.pow(h, -V.tilt);
    const jit = wob(SR, 30), shim = wob(SR, 22), gur = wob(SR, 9);
    const fv = [0, 0, 0, 1, 1, 1];
    let lastF = null;
    let ph = 0, hp = 0, hpx = 0;
    syls.forEach((s) => {
      const i0 = Math.round((s.t || 0) * SR), len = Math.round(s.d * SR);
      const att = (s.att || 0.018) * SR, rel = (s.rel || 0.05) * SR, hOn = (s.h || 0) * SR;
      const breath = V.breath + (s.br || 0), vib = s.vib || 0.12, vr = s.vr || 5.6;
      const g0 = rnd(0, TAU);
      for (let j = 0; j < len && i0 + j < n; j++) {
        const i = i0 + j, u = j / len, t = j / SR;
        /* loudness: a raised-cosine rise and fall */
        let env = (s.a == null ? 1 : s.a);
        if (j < att) env *= 0.5 - 0.5 * Math.cos(Math.PI * j / att);
        if (len - j < rel) env *= 0.5 - 0.5 * Math.cos(Math.PI * (len - j) / rel);
        /* pitch: the contour, vibrato that grows in, a little jitter */
        const vibA = vib * Math.min(1, t / 0.12);
        const semi = at(s.p || 0, u) + vibA * Math.sin(TAU * vr * t) + jit() * 0.08;
        const f = V.f0 * (o.pitch || 1) * Math.pow(2, semi / 12);
        /* the bubbly wobble, and lips flapping for a raspberry */
        let am = 1 + shim() * 0.05;
        if (V.gurgle) am *= 1 - V.gurgle * (0.5 + 0.5 * Math.sin(TAU * (19 + 6 * gur()) * t + g0));
        if (s.trill) am *= 1 - s.trill.depth * (0.5 + 0.5 * Math.sin(TAU * s.trill.f * t));
        /* the voiced buzz: harmonics by the Chebyshev recurrence (band-limited) */
        ph += TAU * f / SR; if (ph > TAU) ph -= TAU;
        const H = Math.min(HMAX, Math.floor(0.45 * SR / f));
        const c2 = 2 * Math.cos(ph);
        let sp = 0, sc = Math.sin(ph), acc = 0;
        for (let h = 1; h <= H; h++) { acc += amp[h] * sc; const nx = c2 * sc - sp; sp = sc; sc = nx; }
        const voiced = j < hOn ? (j / hOn) * (j / hOn) : 1;
        /* breath: bright noise, pulsing with the buzz */
        const w = Math.random() * 2 - 1; hp = 0.82 * (hp + w - hpx); hpx = w;
        const br = hp * (breath * (0.6 + 0.4 * Math.max(0, Math.sin(ph))) + (j < hOn ? 0.9 * (1 - j / hOn) : 0));
        src[i] += (acc * 0.42 * voiced + br * 0.9) * env * am;
        vowelAt(s.v || '@', u, V, fv);
        for (let k = 0; k < 3; k++) { FT[k][i] = fv[k]; BT[k][i] = fv[3 + k]; }
      }
      lastF = fv.slice();
    });
    /* hold the resonances through the gaps (no jumps when the next syllable starts) */
    let hold = lastF || [500, 1500, 2500, 1, 1, 1];
    for (let i = 0; i < n; i++) {
      if (FT[0][i] === 0) { for (let k = 0; k < 3; k++) { FT[k][i] = hold[k]; BT[k][i] = hold[3 + k]; } }
      else hold = [FT[0][i], FT[1][i], FT[2][i], BT[0][i], BT[1][i], BT[2][i]];
    }
    /* the throat: four resonators in cascade (F4 fixed), coefficients eased every 8 samples */
    const out = new Float32Array(n), T = 1 / SR;
    const B0 = [70, 95, 140], F4 = 3400 * V.scale, B4 = 260;
    const ry1 = [0, 0, 0, 0], ry2 = [0, 0, 0, 0], ca = [0, 0, 0, 0], cb = [0, 0, 0, 0], cc = [0, 0, 0, 0];
    const coef = (k, F, Bw) => {
      F = Math.min(F, SR * 0.45);
      const C = -Math.exp(-TAU * Bw * T), Bc = 2 * Math.exp(-Math.PI * Bw * T) * Math.cos(TAU * F * T);
      ca[k] = 1 - Bc - C; cb[k] = Bc; cc[k] = C;
    };
    coef(3, F4, B4);
    for (let i = 0; i < n; i++) {
      if ((i & 7) === 0) for (let k = 0; k < 3; k++) coef(k, FT[k][i], B0[k] * V.bw * BT[k][i]);
      let x = src[i];
      for (let k = 0; k < 4; k++) { const y = ca[k] * x + cb[k] * ry1[k] + cc[k] * ry2[k]; ry2[k] = ry1[k]; ry1[k] = y; x = y; }
      out[i] = x;
    }
    DSP.hp(out, SR, 140); DSP.lp(out, SR, 9500);
    DSP.fadeIn(out, SR, 0.003); DSP.fadeOut(out, SR, 0.02);
    return DSP.norm(out, 0.8);
  };

  /* Stick-slip friction: clicks at a rate that rises and falls (r: [[u, per second]]), each one
     ringing the object's modes [[Hz, amp, seconds to fade]]. A hinge, a lid, a stretched skin. */
  DSP.creak = function (SR, o) {
    const n = Math.ceil((o.dur + 0.15) * SR), out = new Float32Array(n);
    const irN = Math.ceil(0.15 * SR), ir = new Float32Array(irN);
    o.modes.forEach((m) => {
      const k = Math.exp(-6.91 / (m[2] * SR)), w = TAU * m[0] / SR;
      let e = m[1];
      for (let i = 0; i < irN; i++) { ir[i] += Math.sin(w * i) * e; e *= k; }
    });
    let t = 0;
    while (t < o.dur) {
      const u = t / o.dur, r = at(o.r, u);
      const J = o.jit == null ? 0.27 : o.jit;      // how unevenly it slips (a squeak is nearly even, so it has a pitch)
      const i0 = Math.round(t * SR), g = (1 - J * 1.6 * Math.random()) * (0.25 + 0.75 * Math.sin(Math.PI * u));
      for (let i = 0; i < irN && i0 + i < n; i++) out[i0 + i] += ir[i] * g;
      t += (1 / r) * rnd(1 - J, 1 + J);
    }
    DSP.hp(out, SR, 90);
    DSP.fadeOut(out, SR, 0.05);
    return DSP.norm(out, 0.8);
  };

  /* ============================================================
     The phrase book: syllables per sound, a few ways to say each one
     ============================================================ */
  const S = (d, p, v, x) => Object.assign({ d, p, v }, x || {});
  const PH = {
    /* the fish */
    yay: [
      ['fish', [S(0.3, [[0, 0], [0.35, 7], [1, 5]], [[0, 'i'], [0.3, 'e'], [1, 'I']], { h: 0.02 })]],
      ['fish', [S(0.1, [[0, 2], [1, 4]], [[0, 'i'], [1, 'I']], { a: 0.8 }), S(0.3, [[0, 7], [0.5, 10], [1, 8]], 'i', { t: 0.15 })]],
      ['fish', [S(0.42, [[0, 0], [0.6, 12], [1, 10]], [[0, 'u'], [0.25, 'i'], [1, 'i']], { vib: 0.3 })]]
    ],
    ooh: [
      ['fish', [S(0.46, [[0, 0], [0.4, 8], [1, 5]], [[0, 'o'], [1, 'u']], { vib: 0.25 })]],
      ['fish', [S(0.38, [[0, 3], [0.5, 10], [1, 7]], [[0, 'u'], [0.3, 'o'], [1, 'u']], { h: 0.03 })]]
    ],
    aww: [
      ['fish', [S(0.56, [[0, 5], [0.3, 4], [1, -2]], [[0, 'a'], [1, 'o']], { br: 0.2, vib: 0.35, vr: 5 })]]
    ],
    mmhm: [
      ['fish', [S(0.15, [[0, 0], [1, -1]], 'm', { a: 0.75 }), S(0.27, [[0, 2], [1, 7]], [[0, 'm'], [0.5, '@'], [1, '@']], { t: 0.23 })]]
    ],
    hmm: [
      ['fish', [S(0.78, [[0, -2], [0.3, 1], [0.7, 0], [1, -3]], 'm', { a: 0.7, vib: 0.25, vr: 4.5 })]]
    ],
    giggle: [
      ['fish', [10, 8, 7, 5, 4].map((p, i) => S(0.075, [[0, p + 1], [1, p]], 'i', { t: i * 0.12, h: 0.022, br: 0.25, a: 1 - i * 0.1 }))],
      ['fish', [9, 9, 6, 5].map((p, i) => S(0.08, [[0, p], [1, p - 1]], [[0, 'I'], [1, 'i']], { t: i * 0.13, h: 0.025, br: 0.3 }))]
    ],
    eep: [
      ['fish', [S(0.12, [[0, 10], [1, 15]], 'i', { att: 0.006, rel: 0.03 })]]
    ],
    whoa: [
      ['fish', [S(0.95, [[0, 4], [1, -3]], [[0, 'u'], [0.2, 'o'], [1, 'a']], { a: 0.9, vib: 2.2, vr: 5 })]]
    ],
    yawn: [
      ['fish', [S(1.0, [[0, 6], [0.3, 8], [1, -4]], [[0, 'a'], [0.6, 'o'], [1, 'u']], { a: 0.8, h: 0.08, br: 0.35 }),
        S(0.16, [[0, -2], [1, -3]], 'm', { t: 1.08, a: 0.45 })]]
    ],
    snore: [
      ['fish', [S(0.55, [[0, -14], [1, -12]], 'm', { a: 0.55, br: 0.5, trill: { f: 24, depth: 0.8 } }),
        S(0.45, [[0, 5], [1, 9]], [[0, 'u'], [1, 'i']], { t: 0.72, a: 0.25, br: 0.9 })]]
    ],
    sigh: [
      ['fish', [S(0.5, [[0, 3], [1, -4]], [[0, 'a'], [1, '@']], { a: 0.5, h: 0.1, br: 0.85 })]]
    ],
    /* the crab */
    crabCheer: [
      ['crab', [S(0.18, [[0, 0], [0.4, 7], [1, 5]], [[0, 'i'], [0.4, 'e'], [1, 'I']]), S(0.26, [[0, 5], [0.4, 12], [1, 9]], [[0, 'i'], [0.4, 'e'], [1, 'I']], { t: 0.22 })]],
      ['crab', [S(0.34, [[0, 0], [0.6, 12], [1, 9]], [[0, 'u'], [0.25, 'i'], [1, 'i']])]]
    ],
    /* the pufferfish */
    pufEep: [
      ['puffer', [S(0.14, [[0, 9], [1, 14]], [[0, 'i'], [1, 'u']], { att: 0.006 })]]
    ],
    pufRasp: [
      ['puffer', [S(0.78, [[0, -2], [1, -9]], 'u', { a: 0.95, br: 0.4, trill: { f: 27, depth: 0.95 } })]]
    ],
    pufGiggle: [
      ['puffer', [9, 7, 6, 4].map((p, i) => S(0.08, [[0, p + 1], [1, p]], [[0, 'I'], [1, 'u']], { t: i * 0.12, h: 0.02, br: 0.2 }))]
    ],
    /* the shell, shyly */
    shellHm: [
      ['shell', [S(0.22, [[0, 0], [1, 5]], 'm', { a: 0.6 })]],
      ['shell', [S(0.12, [[0, 2], [1, 1]], 'm', { a: 0.5 }), S(0.16, [[0, 4], [1, 8]], 'm', { t: 0.17, a: 0.55 })]]
    ],
    /* the guppy */
    guppyWee: [
      ['guppy', [S(0.32, [[0, 0], [0.7, 9], [1, 7]], [[0, 'u'], [0.3, 'i'], [1, 'i']])]]
    ]
  };

  /* creaks and squeaks */
  const CREAK = {
    shell: { dur: 0.42, r: [[0, 34], [0.5, 70], [1, 40]], modes: [[620, 1, 0.03], [1450, 0.6, 0.02], [2900, 0.3, 0.012]] },
    shellShort: { dur: 0.2, r: [[0, 45], [1, 75]], modes: [[700, 1, 0.025], [1600, 0.6, 0.018], [3100, 0.3, 0.01]] },
    lid: { dur: 0.8, r: [[0, 18], [0.5, 32], [1, 22]], modes: [[240, 1, 0.05], [560, 0.7, 0.04], [1300, 0.4, 0.025]] },
    squeak: { dur: 0.32, jit: 0.02, r: [[0, 380], [0.6, 560], [1, 620]], modes: [[1800, 1, 0.012], [3600, 0.5, 0.006], [900, 0.3, 0.02]] }
  };

  /* ============================================================
     Playing them
     ============================================================ */
  const cache = {};
  const last = {};
  function phraseBuf(name, k) {
    const key = name + '#' + k;
    if (!cache[key]) {
      const [who, syls] = PH[name][k];
      cache[key] = A._buf(DSP.voice(A.SR, VOICES[who], syls));
    }
    return cache[key];
  }
  function creakBuf(name) {
    return cache['c:' + name] || (cache['c:' + name] = A._buf(DSP.creak(A.SR, CREAK[name])));
  }

  Object.assign(A, {
    /* a creature says something: name from the phrase book; o: { x | el, at, v, pitch } */
    voice(name, o) {
      if (!this._ok() || !PH[name]) return;
      o = o || {};
      const vs = PH[name];
      let k = Math.floor(Math.random() * vs.length);
      if (vs.length > 1 && k === last[name]) k = (k + 1) % vs.length;
      last[name] = k;
      this._play(phraseBuf(name, k), { at: o.at, v: o.v == null ? 0.3 : o.v, rate: (o.pitch || 1) * rnd(0.97, 1.03), pan: this._pan(o), wet: 0.3 });
    },
    /* render ahead (a few per idle moment), so the first "yay" is instant */
    warmVoices() {
      if (!this.ctx || this._vWarm) return;
      this._vWarm = true;
      const list = [];
      Object.keys(PH).forEach((n) => PH[n].forEach((_, k) => list.push(() => phraseBuf(n, k))));
      Object.keys(CREAK).forEach((n) => list.push(() => creakBuf(n)));
      const idle = window.requestIdleCallback ? (f) => window.requestIdleCallback(f, { timeout: 1500 }) : (f) => setTimeout(f, 60);
      const step = () => { const f = list.shift(); if (f) { f(); idle(step); } };
      setTimeout(() => idle(step), 600);
    },

    /* ---------- the fish ---------- */
    fishYay(o) { this.voice('yay', o); this.bubbles(3, Object.assign({}, o, { at: ((o && o.at) || 0) + 0.32, v: 0.5 })); },
    fishOoh(o) { this.voice('ooh', o); this.bubbles(2, Object.assign({}, o, { at: ((o && o.at) || 0) + 0.35, v: 0.5 })); },
    fishAww(o) { this.voice('aww', Object.assign({ v: 0.26 }, o)); },
    fishMmhm(o) { this.voice('mmhm', Object.assign({ v: 0.26 }, o)); },
    fishHmm(o) { this.voice('hmm', Object.assign({ v: 0.22 }, o)); this.bubbles(3, Object.assign({}, o, { at: ((o && o.at) || 0) + 0.5, v: 0.4 })); },
    fishGiggle(o) { this.voice('giggle', Object.assign({ v: 0.25 }, o)); },
    fishEep(o) { this.voice('eep', Object.assign({ v: 0.28 }, o)); this.bubble(1.4, o); },
    fishWhoa(o) {
      this.voice('whoa', Object.assign({ v: 0.26 }, o));
      if (this._ok()) this._noise({ type: 'bandpass', f: 300, f2: 800, f3: 300, glide: 0.4, q: 1, dur: 0.9, a: 0.3, v: 0.12, pan: -0.3, pan2: 0.3, lp: 1500, at: (o && o.at) || 0 });
    },
    fishYawn(o) { this.voice('yawn', Object.assign({ v: 0.24 }, o)); this.bubbles(2, Object.assign({}, o, { at: ((o && o.at) || 0) + 1.1, v: 0.4 })); },
    /* a sleepy snore: a little nasal rumble, a whistle out, and a bubble that floats up */
    fishSnore(o) {
      this.voice('snore', Object.assign({ v: 0.2 }, o));
      if (this._ok()) this._bubbleAt(rnd(500, 700), { xi: 0, v: 0.12, at: ((o && o.at) || 0) + 0.9, pan: this._pan(o), wet: 0.4 });
    },
    fishSigh(o) { this.voice('sigh', Object.assign({ v: 0.2 }, o)); },

    /* ---------- the shell ---------- */
    shellCreak(o) { if (this._ok()) this._play(creakBuf('shell'), { at: o && o.at, v: 0.2, rate: rnd(0.95, 1.06), pan: this._pan(o), wet: 0.35 }); },
    /* opening: the hinge creaks, the water inside rushes out, light swells with a glass glint */
    shellOpen(o) {
      if (!this._ok()) return;
      const at0 = (o && o.at) || 0, pan = this._pan(o);
      this._play(creakBuf('shell'), { at: at0, v: 0.22, rate: rnd(0.96, 1.04), pan, wet: 0.35 });
      this._noise({ type: 'bandpass', f: 400, f2: 1300, f3: 600, glide: 0.25, q: 0.9, dur: 0.5, a: 0.15, v: 0.2, pan, lp: 2500, at: at0 + 0.15, wet: 0.3 });
      [91, 96, 100, 103].forEach((m, i) => this._hit('glass', m, { at: at0 + 0.25 + i * 0.05, v: 0.07, pan, wet: 0.6 }));
      this.bubbles(4, { at: at0 + 0.3, pan, v: 0.6 });
    },
    /* shutting: a soft clop of shell on shell, a puff of water, two bubbles */
    shellClap(o) {
      if (!this._ok()) return;
      const at0 = (o && o.at) || 0, pan = this._pan(o);
      this._hit('wood', 60, { at: at0, v: 0.2, pan, wet: 0.2 });
      this._hit('wood', 67, { at: at0 + 0.004, v: 0.1, pan });
      this._noise({ type: 'lowpass', f: 900, dur: 0.09, a: 0.002, v: 0.16, pan, at: at0 });
      this.bubbles(2, { at: at0 + 0.08, pan, v: 0.45 });
    },
    /* peeking out: a little creak and a shy "mm?" */
    shellPeek(o) {
      if (!this._ok()) return;
      const at0 = (o && o.at) || 0;
      this._play(creakBuf('shellShort'), { at: at0, v: 0.14, rate: rnd(0.95, 1.08), pan: this._pan(o), wet: 0.3 });
      this.voice('shellHm', Object.assign({}, o, { at: at0 + 0.25, v: 0.17 }));
    },

    /* ---------- the crab ---------- */
    crabPop(o) {
      if (!this._ok()) return;
      const pan = this._pan(o), at0 = (o && o.at) || 0;
      this._noise({ type: 'bandpass', f: 2600, f2: 1400, glide: 0.12, q: 0.8, dur: 0.16, a: 0.01, v: 0.12, pan, at: at0 });
      this._bubbleAt(rnd(700, 900), { xi: 2, v: 0.12, at: at0 + 0.05, pan, wet: 0.3 });
    },
    /* claws snapping together: two hard little clicks, like castanets */
    crabClick(o) {
      if (!this._ok()) return;
      const pan = this._pan(o), at0 = (o && o.at) || 0;
      this._hit('wood', 96, { at: at0, v: 0.16, pan, detune: rnd(-0.3, 0.3) });
      this._hit('wood', 91, { at: at0 + 0.012, v: 0.1, pan });
      this._noise({ type: 'highpass', f: 4000, dur: 0.01, a: 0.001, v: 0.05, pan, at: at0 });
    },
    crabCheer(o) { this.voice('crabCheer', Object.assign({ v: 0.22 }, o)); },

    /* ---------- the pufferfish ---------- */
    pufferEep(o) { this.voice('pufEep', Object.assign({ v: 0.24 }, o)); },
    /* puffing up: water gulped in, rising, then the skin squeaks tight like a balloon */
    pufferInflate(o) {
      if (!this._ok()) return;
      const pan = this._pan(o), at0 = (o && o.at) || 0;
      this._noise({ type: 'bandpass', f: 250, f2: 1400, glide: 0.5, q: 1.4, dur: 0.55, a: 0.2, v: 0.24, pan, lp: 2200, at: at0, wet: 0.3 });
      this._noise({ brown: true, type: 'lowpass', f: 200, f2: 420, glide: 0.5, dur: 0.5, a: 0.2, v: 0.3, pan, at: at0 });
      this._play(creakBuf('squeak'), { at: at0 + 0.45, v: 0.13, rate: rnd(0.96, 1.05), pan, wet: 0.25 });
    },
    pufferDeflate(o) {
      if (!this._ok()) return;
      const pan = this._pan(o), at0 = (o && o.at) || 0;
      this.voice('pufRasp', Object.assign({}, o, { v: 0.24 }));
      for (let i = 0; i < 9; i++) this._bubbleAt(rnd(600, 1800), { xi: 1, v: rnd(0.05, 0.1), at: at0 + 0.05 + i * 0.08, pan: pan + rnd(-0.2, 0.2), wet: 0.35 });
    },
    pufferGiggle(o) { this.voice('pufGiggle', Object.assign({ v: 0.22 }, o)); },

    /* ---------- the treasure chest and the badge ---------- */
    chestRattle(o) {
      if (!this._ok()) return;
      const pan = this._pan(o), at0 = (o && o.at) || 0;
      [0, 0.09, 0.2, 0.28].forEach((t, i) => {
        this._hit('wood', i % 2 ? 57 : 60, { at: at0 + t, v: 0.14, pan, detune: rnd(-0.3, 0.3) });
        this._hit('glass', 103 + (i % 3), { at: at0 + t + 0.01, v: 0.025, pan, wet: 0.4 });
      });
    },
    chestOpen(o) {
      if (!this._ok()) return;
      const pan = this._pan(o), at0 = (o && o.at) || 0;
      this._play(creakBuf('lid'), { at: at0, v: 0.22, rate: rnd(0.96, 1.04), pan, wet: 0.3 });
      this._hit('wood', 52, { at: at0 + 0.75, v: 0.2, pan, wet: 0.2 });
      this._noise({ brown: true, type: 'lowpass', f: 180, dur: 0.22, a: 0.004, v: 0.35, pan, at: at0 + 0.75 });
      [72, 79, 84, 88, 91].forEach((m, i) => this._hit('glass', m + 12, { at: at0 + 0.5 + i * 0.06, v: 0.07, pan, wet: 0.6 }));
    },
    /* pearls tumbling out: little glassy ticks on wood, faster then slower, and bubbles */
    pearlSpill(o) {
      if (!this._ok()) return;
      const pan = this._pan(o);
      let t = (o && o.at) || 0;
      for (let i = 0; i < 14; i++) {
        this._hit('glass', G.pick([100, 103, 105, 108]), { at: t, v: rnd(0.025, 0.05), pan: pan + rnd(-0.2, 0.2), wet: 0.4 });
        this._hit('wood', G.pick([86, 88]), { at: t + 0.003, v: rnd(0.03, 0.06), pan });
        t += 0.03 + i * 0.008 + rnd(0, 0.03);
      }
      this.bubbles(5, { at: ((o && o.at) || 0) + 0.1, pan, v: 0.6 });
    },
    badgeStamp(o) {
      if (!this._ok()) return;
      const pan = this._pan(o), at0 = (o && o.at) || 0;
      this._noise({ brown: true, type: 'lowpass', f: 220, dur: 0.18, a: 0.003, v: 0.45, pan, at: at0 });
      this._hit('wood', 50, { at: at0, v: 0.24, pan, wet: 0.2 });
      this._hit('glass', 88, { at: at0 + 0.02, v: 0.12, pan, wet: 0.6 });
      this._hit('glass', 95, { at: at0 + 0.04, v: 0.06, pan, wet: 0.6 });
      this.sparkle(at0 + 0.1, o);
    },

    /* ---------- little lives ---------- */
    /* the guppy leaps out of the tank: a splash, (o.voice: a tiny "wheee"), and a plip as it dives back */
    guppyJump(o) {
      if (!this._ok()) return;
      const pan = this._pan(o), at0 = (o && o.at) || 0;
      this._noise({ type: 'lowpass', f: 5000, f2: 900, glide: 0.2, q: 0.5, dur: 0.22, a: 0.004, v: 0.12, pan, wet: 0.3, at: at0 });
      for (let i = 0; i < 4; i++) this._bubbleAt(rnd(900, 2400), { xi: 1, v: rnd(0.04, 0.08), at: at0 + 0.02 + rnd(0, 0.15), pan, wet: 0.35 });
      if (o && o.voice) this.voice('guppyWee', Object.assign({}, o, { at: at0 + 0.12, v: 0.17 }));
      this._bubbleAt(rnd(380, 440), { xi: 2, v: 0.18, at: at0 + 0.78, pan, wet: 0.35 });
    },
    /* a school flitting past: the soft flutter of many small tails */
    schoolSwish(o) {
      if (!this._ok()) return;
      o = o || {};
      const d = o.dur || 1.6;
      this._noise({ type: 'bandpass', f: 700, f2: 1200, f3: 800, glide: d * 0.5, q: 0.7, dur: d, a: d * 0.4, v: 0.05, pan: o.from != null ? this._panX(o.from) : -0.5, pan2: o.to != null ? this._panX(o.to) : 0.5, lp: 2000, at: o.at });
    },
    sandPuff(o) {
      if (!this._ok()) return;
      this._noise({ type: 'bandpass', f: 3000, f2: 1500, glide: 0.1, q: 0.7, dur: 0.14, a: 0.005, v: 0.08, pan: this._pan(o), at: (o && o.at) || 0 });
    },

    /* dev: the rendered samples of a phrase (for checking a sound's shape without playing it) */
    _creatureSamples(name, k) {
      if (!this.SR) this.SR = 48000;
      if (CREAK[name]) return DSP.creak(this.SR, CREAK[name]);
      const [who, syls] = PH[name][k || 0];
      return DSP.voice(this.SR, VOICES[who], syls);
    },
    _creatureNames() { return { phrases: Object.keys(PH), creaks: Object.keys(CREAK) }; }
  });
})();
