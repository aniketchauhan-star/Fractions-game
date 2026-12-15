/* intro-audio.js — the opening film's sound, laid on the film's clock.

   Above the water it is open air: waves washing onto the island's beach, gulls, and two
   dolphins that each burst out of the sea, call at the top of the leap and dive back in.
   The camera dives through the wind. At the plunge the air sounds are cut off as if through
   water (a fast low-pass) and the sea takes over: the splash, the rush of bubbles heard from
   below, the sea itself, a whale far off, the school swishing past, the turtle's strokes,
   crabs clicking, the octopus's bubbles, the pufferfish gulping water and letting it out in
   a burst of bubbles, and the narrator fish swimming in. Each sound is placed where its
   cause is on screen.

   Sound effects follow the sound toggle. A short score (guitar, kalimba, marimba, bass, and
   the fish's hello on steel pan and chimes) plays under it on the music bus, so it is heard
   only when music is on.

   Every sound goes through the film's own buses, so Skip silences the film at once.
   The film calls introBegin(), introUpdate(T, speed) every frame, introHand(), introCancel().

   Natural sound: every effect in the film is a real recording (js/intro-sfx-data.js, cut by
   tools/fetch_intro_sfx.py from field and hydrophone recordings; assets/audio/sfx/SOURCES.md
   credits each one): the island's surf, gulls, dolphins calling, a real splash for each leap
   and dive, the wind of the dive, the plunge, the sea, a humpback whale, water swishing past
   for the school, turtle and fish, lobster clicks for the crabs, single bubbles for the
   jellyfish, the octopus and the puffer, a gulp and a burst of bubbles for the puffer.
   The musical flourishes (the kalimba run on the dive, the fish's hello) belong to the score.
   The synthesized sounds below are only a fallback for a clip that is missing or will not
   decode. */
(function () {
  'use strict';
  const G = window.G;
  const A = G.Audio;
  const rnd = (a, b) => a + Math.random() * (b - a);
  const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);
  const PLUNGE = 2.97;

  /* ---------- the recorded clips: decoded at page load, so they are ready at Start ---------- */
  const CLIPS = window.INTRO_SFX || {};
  A._clips = {};
  /* a loop's tail is cross-faded into its head, so it goes round without a seam */
  function seamless(buf, s0, s1, ctx) {
    const SR = buf.sampleRate, a = Math.floor(s0 * SR), b = Math.min(buf.length, Math.floor(s1 * SR));
    const X = Math.min(Math.floor(SR * 0.6), Math.floor((b - a) / 3)), L = b - a - X;
    if (L < SR * 0.5) return null;
    const out = ctx.createBuffer(buf.numberOfChannels, L, SR);
    for (let c = 0; c < buf.numberOfChannels; c++) {
      const src = buf.getChannelData(c), dst = out.getChannelData(c);
      for (let i = 0; i < L; i++) dst[i] = src[a + i];
      for (let i = 0; i < X; i++) { const u = i / X; dst[i] = src[a + i] * Math.sqrt(u) + src[a + L + i] * Math.sqrt(1 - u); }
    }
    return out;
  }
  A.introClipsReady = (function () {
    const names = Object.keys(CLIPS);
    const OAC = window.OfflineAudioContext || window.webkitOfflineAudioContext;
    if (!names.length || !OAC) return Promise.resolve();
    let oc;
    try { oc = new OAC(2, 1, 48000); } catch (e) { return Promise.resolve(); }
    const one = (name) => new Promise((res) => {
      const d = CLIPS[name];
      let bytes;
      try {
        const s = atob(d.b64);
        bytes = new Uint8Array(s.length);
        for (let i = 0; i < s.length; i++) bytes[i] = s.charCodeAt(i);
      } catch (e) { res(); return; }
      let done = false;
      const ok = (buf) => {
        if (done) return; done = true;
        try {
          const end = Math.min(d.end || buf.duration, buf.duration), start = Math.min(d.start || 0, end);
          const c = { buf, start, end, gain: d.gain || 1, hits: d.hits || [] };
          if (d.loop) { const lb = seamless(buf, start, end, oc); if (lb) Object.assign(c, { buf: lb, start: 0, end: lb.duration, loop: true }); }
          A._clips[name] = c;
        } catch (e) { /* keep the synthesized sound */ }
        res();
      };
      const bad = () => { if (!done) { done = true; console.warn('[intro audio] could not decode clip', name); res(); } };
      try {
        const p = oc.decodeAudioData(bytes.buffer, ok, bad);
        if (p && p.then) p.then(ok, bad);
      } catch (e) { bad(); }
    });
    /* never hold the game up: whatever is not ready in time keeps its synthesized sound */
    return Promise.race([Promise.all(names.map(one)), new Promise((r) => setTimeout(r, 4000))]);
  })();

  Object.assign(A, {
    /* ---------- buses ---------- */
    introBegin() {
      this._iEv = null;
      this.unlock();
      if (!this.ctx) return;
      const ctx = this.ctx, now = ctx.currentTime;
      this._iCancelBuses();
      /* sea: dry → sounds, wet → the underwater room */
      const iDry = ctx.createGain(), iWet = ctx.createGain();
      iDry.connect(this.sfxIn); iWet.connect(this.fxSend);
      /* air: through a low-pass that closes at the plunge, into the sea bus (no underwater room) */
      const aLP = ctx.createBiquadFilter(); aLP.type = 'lowpass'; aLP.frequency.value = 18000; aLP.Q.value = 0.7;
      const aDry = ctx.createGain(); aDry.connect(aLP); aLP.connect(iDry);
      /* an open-air slap-back for the gulls instead of the reef room */
      const aWet = ctx.createGain(); aWet.gain.value = 0.25;
      const dl = ctx.createDelay(0.5); dl.delayTime.value = 0.13;
      const fb = ctx.createGain(); fb.gain.value = 0.25;
      const dlp = ctx.createBiquadFilter(); dlp.type = 'lowpass'; dlp.frequency.value = 3500;
      aWet.connect(dl); dl.connect(dlp); dlp.connect(fb); fb.connect(dl); dlp.connect(aLP);
      /* the score: into the music chain (ducks and toggles with the music) */
      const mDry = ctx.createGain(), mWet = ctx.createGain();
      mDry.gain.setValueAtTime(0.0001, now); mDry.gain.exponentialRampToValueAtTime(0.5, now + 0.4);
      mWet.gain.value = 0.5;
      mDry.connect(this.duck); mWet.connect(this.musicVerb);
      this._iB = { iDry, iWet, aDry, aWet, aLP, mDry, mWet, nodes: [] };
      /* the title tune and the ocean bed step aside: we are above the water now */
      if (this._song) this._songStop(0.6);
      this._ambStop();
      this._mode = 'intro';
      this._iEv = this._introCue();
      this._iNext = 0;
    },
    _iCancelBuses(fade) {
      const B = this._iB;
      if (!B || !this.ctx) return;
      this._iB = null;
      const now = this.ctx.currentTime, f = fade == null ? 0.05 : fade;
      [B.iDry, B.iWet, B.aDry, B.aWet, B.mDry, B.mWet].forEach((g) => { this._hold(g.gain, now); g.gain.setTargetAtTime(0.0001, now, f / 3); });
      B.nodes.forEach((n) => { try { n.stop(now + f * 2 + 0.1); } catch (e) { /* noop */ } });
      setTimeout(() => { [B.iDry, B.iWet, B.aDry, B.aWet, B.mDry, B.mWet].forEach((g) => { try { g.disconnect(); } catch (e) { /* noop */ } }); }, (f * 3 + 1) * 1000);
    },
    /* run every event due within the next quarter second, timed exactly */
    introUpdate(T, speed) {
      const ev = this._iEv;
      if (!ev || !this.ctx || !this._iB) return;
      while (this._iNext < ev.length && ev[this._iNext][0] <= T + 0.25) {
        const e = ev[this._iNext++];
        const at = Math.max(0, (e[0] - T) / (speed || 1));
        if (e[0] < T - 0.3) continue;                 // long gone (a stall): skip, keep the rest in time
        try { e[1](at); } catch (err) { console.warn('[intro audio]', err); }
      }
    },
    introHand(skipped) {
      if (skipped) return;
      /* the sea bed fades as the lesson's own music and ocean take over */
      const B = this._iB;
      if (!B) return;
      const now = this.ctx.currentTime;
      if (B.bed) { this._hold(B.bed.gain, now); B.bed.gain.setTargetAtTime(0.0001, now, 0.5); }
      setTimeout(() => { if (this._iB === B) this._iCancelBuses(1.2); }, 2600);
    },
    introCancel() {
      this._iEv = null;
      this._iCancelBuses(0.12);
    },
    _iOn() { return !!this._iB && this._ok(); },
    _iMus() { return !!this._iB && this.ctx && this.musicOn; },

    /* route helper for the film's buses */
    _iRoute(n, o) {
      const B = this._iB, ctx = this.ctx;
      if (!B) return;
      const t = o.t != null ? o.t : ctx.currentTime;
      if ((o.pan || o.pan2 != null) && ctx.createStereoPanner) {
        const p = ctx.createStereoPanner();
        p.pan.setValueAtTime(Math.max(-1, Math.min(1, o.pan || 0)), t);
        if (o.pan2 != null) p.pan.linearRampToValueAtTime(Math.max(-1, Math.min(1, o.pan2)), t + (o.dur || 0.3));
        n.connect(p); n = p;
      }
      const air = o.air, mus = o.mus;
      n.connect(mus ? B.mDry : air ? B.aDry : B.iDry);
      if (o.wet) { const s = ctx.createGain(); s.gain.value = o.wet; n.connect(s); s.connect(mus ? B.mWet : air ? B.aWet : B.iWet); }
    },
    /* filtered noise on the film's buses (same shape as _noise) */
    _iNoise(o) {
      const ctx = this.ctx, t = ctx.currentTime + (o.at || 0);
      const d = o.dur || 0.2, a = Math.min(o.a || 0.005, d * 0.8), gl = o.glide || d;
      const src = ctx.createBufferSource(); src.buffer = o.brown ? this.brown : this.noise; src.loop = true;
      const f = ctx.createBiquadFilter(); f.type = o.type || 'bandpass'; f.Q.value = o.q || 0.8;
      f.frequency.setValueAtTime(o.f || 1000, t);
      if (o.f2) f.frequency.exponentialRampToValueAtTime(o.f2, t + gl);
      if (o.f3 && gl < d) f.frequency.exponentialRampToValueAtTime(o.f3, t + d);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(Math.max(0.0002, o.v || 0.2), t + a);
      if (o.hold) g.gain.setValueAtTime(Math.max(0.0002, o.v || 0.2), t + a + o.hold);
      g.gain.exponentialRampToValueAtTime(0.0001, t + d);
      src.connect(f);
      let n = f;
      if (o.lp) { const l = ctx.createBiquadFilter(); l.type = 'lowpass'; l.frequency.value = o.lp; n.connect(l); n = l; }
      if (o.am) {                                   /* a flutter (a raspberry, a gull's rasp) */
        const am = ctx.createGain(); am.gain.value = 1 - o.am.depth;
        const lfo = ctx.createOscillator(); lfo.frequency.value = o.am.hz;
        const lg = ctx.createGain(); lg.gain.value = o.am.depth;
        lfo.connect(lg); lg.connect(am.gain); lfo.start(t); lfo.stop(t + d + 0.05);
        n.connect(am); n = am;
      }
      n.connect(g);
      this._iRoute(g, { pan: o.pan, pan2: o.pan2, t, dur: d, wet: o.wet, air: o.air });
      src.start(t, Math.random() * 1.5); src.stop(t + d + 0.05);
    },
    _iBub(f, o) { this._bubbleAt(f, Object.assign({}, o, { bus: 'intro' })); },
    _iHit(inst, m, o) { this._hit(inst, m, Object.assign({}, o, { bus: o && o.mus ? 'imus' : 'intro' })); },
    /* a gliding tone (whistles, whumps, the puffer's "bwoop") */
    _iTone(o) {
      const ctx = this.ctx, t = ctx.currentTime + (o.at || 0), d = o.dur || 0.3;
      const osc = ctx.createOscillator(); osc.type = o.type || 'sine';
      osc.frequency.setValueAtTime(o.f, t);
      (o.path || []).forEach((p) => osc.frequency.exponentialRampToValueAtTime(p[1], t + p[0] * d));
      if (o.vib) { const v = ctx.createOscillator(); v.frequency.value = o.vib[0]; const vg = ctx.createGain(); vg.gain.value = o.vib[1]; v.connect(vg); vg.connect(osc.detune); v.start(t); v.stop(t + d + 0.05); }
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(o.v || 0.1, t + (o.a || 0.01));
      g.gain.setValueAtTime(o.v || 0.1, t + d * (o.hold || 0.5));
      g.gain.exponentialRampToValueAtTime(0.0001, t + d);
      let n = osc;
      if (o.bp) { const b = ctx.createBiquadFilter(); b.type = 'bandpass'; b.frequency.value = o.bp; b.Q.value = o.q || 1.5; osc.connect(b); n = b; }
      if (o.lp) { const l = ctx.createBiquadFilter(); l.type = 'lowpass'; l.frequency.value = o.lp; n.connect(l); n = l; }
      n.connect(g);
      this._iRoute(g, { pan: o.pan, pan2: o.pan2, t, dur: d, wet: o.wet, air: o.air, mus: o.mus });
      osc.start(t); osc.stop(t + d + 0.05);
    },
    /* is there a recording of this moment? */
    _iHas(name) { return !!this._clips[name]; },
    /* play a recorded clip on the film's buses, `at` seconds from now. Returns null when there
       is no recording (the caller then makes the sound itself), else { src, g }.
       o: v (level, on top of the clip's own levelling), rate, pan, pan2 (a sweep over the
       clip), air (above the water), wet, lp / hp (Hz), offset (s into the clip, else where the
       sound starts), dur (s), fadeIn, fadeOut, loop */
    _iClip(name, at, o) {
      const c = this._clips[name], B = this._iB;
      if (!c || !B) return null;
      o = o || {};
      const ctx = this.ctx, t = ctx.currentTime + Math.max(0, at || 0);
      const rate = o.rate || 1, off = o.offset != null ? o.offset : c.start;
      const len = Math.max(0.03, o.dur != null ? o.dur : (c.end - off) / rate);
      const src = ctx.createBufferSource(); src.buffer = c.buf;
      src.playbackRate.value = rate;
      const v = (o.v == null ? 1 : o.v) * c.gain;
      const g = ctx.createGain();
      const fi = Math.min(o.fadeIn || 0.006, len * 0.5);
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(v, t + fi);
      if (!o.loop) {
        const fo = Math.min(o.fadeOut != null ? o.fadeOut : 0.12, len * 0.5);
        g.gain.setValueAtTime(v, t + len - fo);
        g.gain.linearRampToValueAtTime(0, t + len);
      }
      src.connect(g);
      let n = g;
      if (o.hp) { const h = ctx.createBiquadFilter(); h.type = 'highpass'; h.frequency.value = o.hp; h.Q.value = 0.5; n.connect(h); n = h; }
      if (o.lp) { const l = ctx.createBiquadFilter(); l.type = 'lowpass'; l.frequency.value = o.lp; l.Q.value = 0.5; n.connect(l); n = l; }
      this._iRoute(n, { pan: o.pan, pan2: o.pan2, t, dur: o.loop ? 1 : len, wet: o.wet, air: o.air });
      if (o.loop && c.loop) { src.loop = true; src.loopStart = 0; src.loopEnd = c.end; src.start(t, off); }
      else { src.start(t, off); src.stop(t + len + 0.05); }
      B.nodes.push(src);
      return { src, g };
    },
    /* one crab click, cut from the recording (a different click each time) */
    _iCrabClip(at, pan, k) {
      const c = this._clips.crab;
      if (!c) return null;
      const hits = c.hits.length ? c.hits : [c.start];
      return this._iClip('crab', at, { offset: hits[k % hits.length], dur: 0.11, fadeIn: 0.002, fadeOut: 0.05, rate: rnd(0.94, 1.08), v: 0.5, pan, wet: 0.25 });
    },
    /* one real bubble, cut from the recording (the next one each time). A bigger bubble is a
       lower one, so `rate` sizes it: below 1 a big slow bubble, above 1 a small quick one. */
    _iBubClip(at, pan, o) {
      const c = this._clips.bubble;
      if (!c) return null;
      if (!c.singles) {
        /* the start of each separate bubble: a hit at least 0.25 s after the last one kept */
        c.singles = [];
        (c.hits.length ? c.hits : [c.start]).forEach((h) => { if (!c.singles.length || h - c.singles[c.singles.length - 1].t >= 0.25) c.singles.push({ t: h }); });
        c.singles.forEach((s, i) => { const nx = c.singles[i + 1]; s.d = Math.min(0.34, (nx ? nx.t : c.end) - s.t - 0.02); });
      }
      o = o || {};
      const s = c.singles[(this._bubK = ((this._bubK || 0) + 1) % c.singles.length)];
      const rate = (o.rate || 1) * rnd(0.96, 1.04);
      return this._iClip('bubble', at, { offset: Math.max(0, s.t - 0.008), dur: s.d / rate, rate, fadeIn: 0.004, fadeOut: 0.06, v: o.v == null ? 0.5 : o.v, pan, wet: o.wet == null ? 0.35 : o.wet });
    },

    /* ---------- the seaside ---------- */
    _iSeaside(at) {
      const B = this._iB, ctx = this.ctx, t = ctx.currentTime + at, end = t + PLUNGE + 0.3;
      /* rolling surf: deep brown-noise swells with a brighter wash on each break */
      const src = ctx.createBufferSource(); src.buffer = this.brown; src.loop = true;
      const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 700;
      const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t);
      src.connect(lp); lp.connect(g); this._iRoute(g, { air: true, t });
      let w = t;
      for (let i = 0; i < 3; i++) {
        const up = rnd(0.7, 0.9), down = rnd(0.9, 1.2), pk = rnd(0.28, 0.36);
        g.gain.exponentialRampToValueAtTime(pk, w + up);
        lp.frequency.setTargetAtTime(1300, w + up * 0.6, 0.15);
        g.gain.exponentialRampToValueAtTime(0.06, w + up + down);
        lp.frequency.setTargetAtTime(600, w + up + 0.1, 0.4);
        this._iNoise({ at: w - ctx.currentTime + up - 0.05, type: 'bandpass', f: 2600, f2: 1200, q: 0.6, dur: 1.0, a: 0.08, v: 0.09, pan: i % 2 ? 0.35 : -0.25, air: true });
        this._iNoise({ at: w - ctx.currentTime + up + 0.35, type: 'highpass', f: 3500, q: 0.5, dur: 1.1, a: 0.3, v: 0.03, pan: i % 2 ? -0.3 : 0.3, air: true });
        w += up + down * 0.85;
      }
      src.start(t); src.stop(end + 0.4); B.nodes.push(src);
      /* a soft sea breeze */
      this._iNoise({ at, type: 'bandpass', f: 520, f2: 760, f3: 480, glide: 1.6, q: 0.5, dur: PLUNGE + 0.2, a: 0.8, hold: 1.2, v: 0.045, pan: -0.2, pan2: 0.2, air: true });
    },
    /* a herring gull: a raspy rising "kyow", a few in a row */
    _iGull(at, pan, v, n) {
      const ctx = this.ctx;
      let t = ctx.currentTime + at;
      for (let i = 0; i < n; i++) {
        const d = rnd(0.2, 0.27), f0 = rnd(760, 880) * (i === n - 1 ? 0.9 : 1);
        const o = ctx.createOscillator(); o.type = 'sawtooth';
        o.frequency.setValueAtTime(f0 * 0.82, t);
        o.frequency.exponentialRampToValueAtTime(f0 * 1.6, t + d * 0.22);
        o.frequency.exponentialRampToValueAtTime(f0 * 1.05, t + d);
        const rasp = ctx.createGain(); rasp.gain.value = 0.6;
        const am = ctx.createOscillator(); am.frequency.value = rnd(40, 55);
        const amg = ctx.createGain(); amg.gain.value = 0.4; am.connect(amg); amg.connect(rasp.gain);
        const f1 = ctx.createBiquadFilter(); f1.type = 'bandpass'; f1.frequency.value = 1750; f1.Q.value = 2.5;
        const f2 = ctx.createBiquadFilter(); f2.type = 'bandpass'; f2.frequency.value = 3200; f2.Q.value = 3.5;
        const f2g = ctx.createGain(); f2g.gain.value = 0.55;
        const env = ctx.createGain();
        env.gain.setValueAtTime(0.0001, t);
        env.gain.exponentialRampToValueAtTime(v, t + 0.025);
        env.gain.setValueAtTime(v, t + d * 0.55);
        env.gain.exponentialRampToValueAtTime(0.0001, t + d);
        const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 450;
        o.connect(rasp); rasp.connect(f1); rasp.connect(f2); f1.connect(env); f2.connect(f2g); f2g.connect(env); env.connect(hp);
        this._iRoute(hp, { air: true, pan: pan + rnd(-0.05, 0.05), wet: 0.6, t });
        o.start(t); o.stop(t + d + 0.05); am.start(t); am.stop(t + d + 0.05);
        t += d + rnd(0.06, 0.11);
      }
    },
    /* ---------- the dolphins: out of the water, a call at the top of the leap, back in ----------
       Each leap is four sounds in the order they happen: the sea tearing open as it bursts out
       (with a puff from its blowhole and water streaming off it), its call at the very top of the
       arc, then the dive back in (a head-first "ploomp", the tail slapping down after it) and the
       spray it threw up pattering back onto the sea. */
    /* a dolphin's whistle: a near-pure tone that sweeps up and hooks down, with a quick warble */
    _iWhistle(at, pan, o) {
      const f = o.f || 3400, d = o.dur || 0.3;
      this._iTone({ at, f, path: [[0.55, f * 2], [1, f * 1.65]], dur: d, v: o.v || 0.024, a: 0.03, hold: 0.7, vib: [9, 35], pan, wet: 0.35, air: true });
      this._iTone({ at, f: f * 2, path: [[0.55, f * 4], [1, f * 3.3]], dur: d, v: (o.v || 0.024) * 0.14, a: 0.03, hold: 0.7, vib: [9, 35], pan, air: true });
    },
    /* its chatter (the "laugh"): short buzzy bursts of clicks, squeaky through the head's resonances */
    _iChatter(at, pan, o) {
      const ctx = this.ctx, n = o.n || 6, f = o.f || 3300, v0 = (o.v || 0.05) * 7;
      let t = ctx.currentTime + at;
      for (let i = 0; i < n; i++) {
        const d = rnd(0.032, 0.048), r = (o.r || 520) * (1 + i * 0.035) * rnd(0.94, 1.06);
        const osc = ctx.createOscillator(); osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(r * 0.9, t); osc.frequency.exponentialRampToValueAtTime(r * 1.12, t + d);
        const b1 = ctx.createBiquadFilter(); b1.type = 'bandpass'; b1.frequency.value = f * rnd(0.95, 1.05); b1.Q.value = 3;
        const b2 = ctx.createBiquadFilter(); b2.type = 'bandpass'; b2.frequency.value = f * 1.75; b2.Q.value = 4;
        const g2 = ctx.createGain(); g2.gain.value = 0.6;
        const v = v0 * (i === n - 1 ? 0.75 : 1);
        const env = ctx.createGain();
        env.gain.setValueAtTime(0.0001, t); env.gain.exponentialRampToValueAtTime(v, t + 0.006);
        env.gain.setValueAtTime(v, t + d * 0.6); env.gain.exponentialRampToValueAtTime(0.0001, t + d);
        const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 1100;
        osc.connect(b1); osc.connect(b2); b2.connect(g2); b1.connect(env); g2.connect(env); env.connect(hp);
        this._iRoute(hp, { air: true, pan, wet: 0.3, t });
        osc.start(t); osc.stop(t + d + 0.02);
        t += d + rnd(0.018, 0.03);
      }
    },
    /* the call at the top of the leap: a rising whistle as it peaks ("wheee"), chattering as it tips over.
       `at` is the moment of the peak. */
    _iDolphinCall(at, pan, o) {
      this._iWhistle(at - 0.15, pan, { f: o.f, v: o.v * 0.5 });
      this._iChatter(at + 0.06, pan, { n: o.n, r: o.r, f: o.f * 0.97, v: o.v });
    },
    /* spray thrown up, pattering back down onto the sea: tiny drips and ticks, densest mid-way */
    _iSpray(at, pan, s, from, to, n) {
      for (let i = 0; i < n; i++) {
        const u = (i + Math.random()) / n, when = at + from + (to - from) * (0.5 - 0.5 * Math.cos(Math.PI * u));
        const p = pan + rnd(-0.18, 0.18), lv = rnd(0.5, 1) * s;
        this._bubbleAt(rnd(1800, 4200), { xi: 3, v: 0.045 * lv, at: when, pan: p, bus: 'air' });
        if (Math.random() < 0.6) this._iNoise({ at: when - 0.004, type: 'highpass', f: 4500, q: 0.6, dur: 0.012, a: 0.001, v: 0.03 * lv, pan: p, air: true });
      }
    },
    /* the dolphin bursting out: the sea tearing open, a low "whump", water streaming off its body,
       a puff from its blowhole, and the spray falling back */
    _iBreach(at, pan, s, pan2) {
      this._iNoise({ at, type: 'lowpass', f: 9000, f2: 1400, glide: 0.25, q: 0.4, dur: 0.45, a: 0.003, v: 0.21 * s, pan, air: true });
      this._iNoise({ at: at + 0.02, type: 'bandpass', f: 1100, f2: 2800, f3: 900, glide: 0.18, q: 0.7, dur: 0.5, a: 0.04, v: 0.07 * s, pan, air: true });
      this._iNoise({ at, brown: true, type: 'lowpass', f: 260, dur: 0.2, a: 0.004, v: 0.16 * s, pan, air: true });
      this._iNoise({ at: at + 0.06, type: 'highpass', f: 2600, q: 0.5, dur: 0.6, a: 0.1, v: 0.028 * s, pan, pan2: pan2 == null ? pan : pan2, air: true });
      this._iNoise({ at: at + 0.1, type: 'bandpass', f: 900, f2: 1500, q: 0.8, dur: 0.2, a: 0.012, v: 0.06 * s, pan, air: true });
      this._iSpray(at, pan, s, 0.3, 1.0, 14);
    },
    /* the dive back in: a crack of water, the "ploomp" of the hole it punches closing over, a deep
       thump, the tail slapping down a beat later, foam fizzing, spray falling back */
    _iEntry(at, pan, s) {
      this._iNoise({ at, type: 'lowpass', f: 6500, f2: 700, glide: 0.12, q: 0.5, dur: 0.32, a: 0.002, v: 0.2 * s, pan, air: true });
      this._bubbleAt(rnd(330, 400), { xi: 0, v: 0.2 * s, at: at + 0.03, pan, bus: 'air' });
      this._iNoise({ at, brown: true, type: 'lowpass', f: 220, dur: 0.26, a: 0.004, v: 0.18 * s, pan, air: true });
      this._iNoise({ at: at + 0.13, type: 'lowpass', f: 4200, f2: 800, glide: 0.1, q: 0.5, dur: 0.16, a: 0.002, v: 0.11 * s, pan: pan + 0.04, air: true });
      this._iNoise({ at: at + 0.08, type: 'bandpass', f: 2200, f2: 900, q: 0.7, dur: 0.6, a: 0.05, v: 0.035 * s, lp: 2600, pan, air: true });
      this._iSpray(at, pan, s * 0.8, 0.2, 0.75, 10);
    },

    /* ---------- the plunge ---------- */
    _iPlunge(at) {
      const B = this._iB, ctx = this.ctx, t = ctx.currentTime + at;
      /* the air goes muffled and away, as heard from under the water */
      B.aLP.frequency.setValueAtTime(18000, t);
      B.aLP.frequency.exponentialRampToValueAtTime(380, t + 0.12);
      this._hold(B.aDry.gain, t); B.aDry.gain.setTargetAtTime(0.0001, t + 0.05, 0.25);
      /* the dive itself: a real splash (a dive from a high board) and, under it, the same
         moment heard from below the water (a hydrophone): the hit, then the rush of bubbles */
      if (!this._iClip('plunge', Math.max(0, at - 0.04), { v: 0.95, wet: 0.3, fadeOut: 0.4 })) {
        /* the crash of breaking the surface, still in the air */
        this._iNoise({ at: at - 0.03, type: 'lowpass', f: 9000, f2: 1500, glide: 0.18, q: 0.4, dur: 0.3, a: 0.003, v: 0.32, air: true });
        /* the deep hit of the water closing over */
        this._iTone({ at, f: 95, path: [[1, 38]], dur: 0.5, v: 0.32, a: 0.006, hold: 0.1, wet: 0.4 });
        this._iNoise({ at, brown: true, type: 'lowpass', f: 260, dur: 0.6, a: 0.01, v: 0.42, wet: 0.4 });
        this._iNoise({ at, type: 'bandpass', f: 380, f2: 900, f3: 300, glide: 0.4, q: 0.7, dur: 1.1, a: 0.05, v: 0.22, lp: 1100, wet: 0.5 });
        /* the rush of bubbles the dive drags down, rising past the lens */
        for (let i = 0; i < 46; i++) {
          const u = Math.pow(Math.random(), 1.6);
          this._iBub(rnd(260, 2400) * (1 + u * 0.5), { xi: Math.random() < 0.7 ? 1 : 2, v: rnd(0.05, 0.15) * (1 - u * 0.6), at: at + 0.02 + u * 1.0, pan: rnd(-0.7, 0.7), wet: 0.45 });
        }
      }
      /* and then the sea itself, which stays until the lesson: the recording of the deep, or a
         slow swell of brown noise */
      const bed = this._iClip('underwater', at + 0.15, { loop: true, v: 0.3, fadeIn: 1.2, wet: 0.2 });
      if (bed) B.bed = bed.g;
      else {
        const src = ctx.createBufferSource(); src.buffer = this.brown; src.loop = true;
        const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 340; lp.Q.value = 0.4;
        const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(0.16, t + 0.9);
        const lfo = ctx.createOscillator(); lfo.frequency.value = 0.14; const lg = ctx.createGain(); lg.gain.value = 0.05;
        lfo.connect(lg); lg.connect(g.gain);
        src.connect(lp); lp.connect(g); this._iRoute(g, { t, wet: 0.3 });
        src.start(t); lfo.start(t); B.nodes.push(src, lfo);
        B.bed = g;
      }
      /* the music's own ocean bed comes back under the water */
      if (this.musicOn && this._musicWanted) setTimeout(() => { if (this._iB === B) this._ambStart(); }, at * 1000 + 400);
    },

    /* ---------- the reef ---------- */
    _iWhale(at) {
      const ctx = this.ctx, t = ctx.currentTime + at, f0 = rnd(180, 210), d = 2.6;
      const o = ctx.createOscillator(); o.type = 'sawtooth';
      o.frequency.setValueAtTime(f0, t);
      o.frequency.exponentialRampToValueAtTime(f0 * 1.6, t + d * 0.38);
      o.frequency.exponentialRampToValueAtTime(f0 * 1.2, t + d * 0.78);
      o.frequency.exponentialRampToValueAtTime(f0 * 0.85, t + d);
      const vib = ctx.createOscillator(); vib.frequency.value = 4.3;
      const vg = ctx.createGain(); vg.gain.value = 14; vib.connect(vg); vg.connect(o.detune);
      const f1 = ctx.createBiquadFilter(); f1.type = 'bandpass'; f1.frequency.value = 620; f1.Q.value = 1.6;
      const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 1400;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.05, t + 0.6);
      g.gain.setValueAtTime(0.05, t + d - 0.8); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
      o.connect(f1); f1.connect(lp); lp.connect(g);
      this._iRoute(g, { t, pan: -0.4, pan2: -0.15, dur: d, wet: 1.2 });
      o.start(t); vib.start(t); o.stop(t + d + 0.1); vib.stop(t + d + 0.1);
    },
    /* a jellyfish's bell squeezing shut: a soft, low push of water and one slow bubble */
    _iJelly(at, pan, s) {
      s = s || 1;
      if (this._iHas('bubble') && this._iHas('turtle')) {
        this._iClip('turtle', at, { v: 0.16 * s, rate: 0.8, lp: 900, wet: 0.5, pan, fadeOut: 0.25 });
        this._iBubClip(at + 0.05, pan, { v: 0.3 * s, rate: 0.82, wet: 0.6 });
        return;
      }
      this._iBub(rnd(240, 300), { xi: 0, v: 0.1 * s, at, pan, wet: 0.6 });
      this._iNoise({ at, type: 'lowpass', f: 500, dur: 0.25, a: 0.06, v: 0.05 * s, pan });
    },
    /* the school swirls past the lens, centre-right of the frame */
    _iSchool(at) {
      this._iNoise({ at, type: 'bandpass', f: 260, f2: 1200, f3: 380, glide: 0.45, q: 0.9, dur: 1.0, a: 0.35, v: 0.42, pan: -0.3, pan2: 0.9, wet: 0.35, lp: 2400 });
      this._iNoise({ at: at + 0.05, brown: true, type: 'lowpass', f: 200, dur: 0.8, a: 0.3, v: 0.4, pan: 0, pan2: 0.6 });
      for (let i = 0; i < 16; i++) {      /* a flurry of little tail flicks */
        const u = i / 16;
        this._iNoise({ at: at + 0.15 + u * 0.75 + rnd(0, 0.04), type: 'bandpass', f: rnd(1800, 3200), q: 2, dur: 0.05, a: 0.004, v: rnd(0.03, 0.06), pan: -0.3 + u * 1.2 });
      }
      for (let i = 0; i < 5; i++) this._iBub(rnd(900, 1700), { xi: 1, v: 0.08, at: at + 0.5 + i * 0.07, pan: 0.6 });
    },
    /* one stroke of the turtle's flippers: a soft, low push of water */
    _iTurtle(at, pan, s) {
      s = s || 1;
      this._iNoise({ at, type: 'bandpass', f: 240, f2: 620, f3: 300, glide: 0.2, q: 1, dur: 0.55, a: 0.15, v: 0.16 * s, pan, lp: 1200, wet: 0.3 });
    },
    /* a clownfish darting round its coral: a quick little swish (the swim-by, small and fast) */
    _iFlit(at, pan) {
      if (this._iClip('swim-by', at, { v: 0.22, rate: 1.6, wet: 0.3, pan, pan2: pan + 0.12, hp: 300 })) return;
      this._iNoise({ at, type: 'bandpass', f: 700, f2: 1800, f3: 900, glide: 0.08, q: 1.3, dur: 0.18, a: 0.03, v: 0.05, pan, pan2: pan + 0.12, lp: 2800, wet: 0.3 });
    },
    _iCrab(at, pan) {
      this._iHit('wood', G.pick([96, 98, 100]), { at, v: 0.13, pan, detune: rnd(-0.3, 0.3) });
      this._iNoise({ at, type: 'highpass', f: 4200, dur: 0.012, a: 0.001, v: 0.06, pan });
    },
    /* each bubble the octopus tosses: its tune is in the bubbles' sizes (a higher note, a smaller bubble) */
    _iToss(at, m, pan) {
      if (this._iBubClip(at, pan, { v: 0.34, rate: 1.15 * Math.pow(2, (m - 84) / 24), wet: 0.4 })) return;
      this._iBub(mtof(m), { xi: 2, v: 0.17, at, pan, wet: 0.4 });
    },
    /* the little fish bumps the puffer: a nudge of water and a bubble knocked loose */
    _iBump(at, pan) {
      if (this._iHas('bubble') && this._iHas('turtle')) {
        this._iClip('turtle', at, { v: 0.2, rate: 1.4, lp: 1500, wet: 0.3, pan, fadeOut: 0.15 });
        this._iBubClip(at + 0.02, pan, { v: 0.36, rate: 1.35, wet: 0.3 });
        return;
      }
      this._iHit('wood', 67, { at, v: 0.14, pan });
      this._iBub(700, { xi: 2, v: 0.08, at: at + 0.02, pan });
    },
    _iPuff(at, pan) {
      /* air drawn in: a rising "bwoop", then a soft round "pomf" as it's full */
      this._iTone({ at, f: 150, path: [[1, 520]], dur: 0.32, v: 0.13, a: 0.02, hold: 0.7, vib: [9, 30], pan, wet: 0.35, lp: 1800 });
      this._iNoise({ at, type: 'bandpass', f: 300, f2: 1100, q: 1.4, dur: 0.3, a: 0.05, v: 0.05, pan });
      this._iBub(210, { xi: 0, v: 0.18, at: at + 0.3, pan, wet: 0.3 });
      this._iHit('marimba', 60, { at: at + 0.3, v: 0.08, pan });
    },
    _iDeflate(at, pan) {
      /* the air rushing out: a fluttery raspberry that sinks, a falling whistle, bubbles */
      this._iNoise({ at, type: 'bandpass', f: 1000, f2: 320, q: 2.2, dur: 0.55, a: 0.02, v: 0.16, pan, pan2: pan + 0.6, am: { hz: 32, depth: 0.85 }, wet: 0.25 });
      this._iTone({ at, f: 520, path: [[1, 150]], dur: 0.5, v: 0.05, a: 0.02, pan, pan2: pan + 0.6 });
      for (let i = 0; i < 7; i++) this._iBub(rnd(700, 1500), { xi: 1, v: 0.08, at: at + 0.1 + i * 0.06, pan: pan + 0.1 + i * 0.08 });
    },
    _iZoom(at) {
      this._iNoise({ at, type: 'bandpass', f: 300, f2: 1400, f3: 450, glide: 0.35, q: 1, dur: 0.75, a: 0.25, v: 0.36, pan: 0.85, pan2: 0.05, wet: 0.3, lp: 2600 });
      this._iNoise({ at, brown: true, type: 'lowpass', f: 190, dur: 0.6, a: 0.25, v: 0.35, pan: 0.6, pan2: 0 });
      [1000, 1220, 1480].forEach((f, i) => this._iBub(f, { xi: 2, v: 0.11 - i * 0.02, at: at + 0.66 + i * 0.08, pan: 0.05, wet: 0.3 }));
    },
    _iHello(at) {
      /* the fish's happy spin, played by the score (music bus): a quick steel-pan run up, a
         ringing chord, chimes */
      [72, 76, 79, 84].forEach((m, i) => this._iHit('pan', m, { at: at + i * 0.07, v: 0.22, pan: -0.15 + i * 0.1, wet: 0.35, mus: true }));
      [84, 88, 91].forEach((m) => this._iHit('glass', m, { at: at + 0.3, v: 0.1, wet: 0.55, mus: true }));
      for (let i = 0; i < 5; i++) this._iHit('glass', G.pick([96, 98, 100, 103, 105]), { at: at + 0.35 + i * 0.05, v: rnd(0.05, 0.09), pan: rnd(-0.5, 0.5), wet: 0.6, mus: true });
    },
    _iHandover(at) {
      /* the fish swims up into the lesson: a swoosh up and left, bubbles, a glint */
      this._iNoise({ at, type: 'bandpass', f: 500, f2: 2000, f3: 800, glide: 0.2, q: 1.1, dur: 0.5, a: 0.08, v: 0.25, pan: 0, pan2: -0.6, wet: 0.3, lp: 3800 });
      for (let i = 0; i < 9; i++) this._iBub(rnd(700, 1800) * (1 + i * 0.05), { xi: 1, v: rnd(0.07, 0.13), at: at + 0.1 + i * 0.05, pan: -0.3 - i * 0.04, wet: 0.35 });
    },

    /* ---------- the score (music bus) ---------- */
    _iNote(at, inst, m, v, pan) { if (this._iMus()) this._iHit(inst, m, { at, v, pan: pan || 0, wet: 0.3, mus: true }); },

    /* the whole cue: [time, fn(at)] */
    _introCue() {
      const E = [];
      const ev = (t, fn) => E.push([t, fn]);
      const sfx = (t, fn) => ev(t, (at) => { if (this._iOn()) fn.call(this, at); });
      const mus = (t, inst, m, v, pan) => ev(t, (at) => this._iNote(at, inst, m, v, pan));
      /* a recording where there is one (o.air: above the water), else the synthesized sound */
      const rec = (name, o, synth) => (at) => { if (!this._iClip(name, at, o)) synth.call(this, at); };
      /* above the water: surf on the beach, the gulls (they stay on the left of the frame) */
      sfx(0.0, rec('surf', { v: 0.6, fadeIn: 0.35, air: true, pan: -0.1, pan2: 0.1 }, (at) => this._iSeaside(at)));
      sfx(0.3, rec('gulls', { v: 0.42, fadeIn: 0.1, air: true, wet: 0.5, pan: -0.6, pan2: -0.4 }, (at) => this._iGull(at, -0.55, 0.05, 3)));
      sfx(1.5, (at) => { if (!this._iHas('gulls')) this._iGull(at, -0.4, 0.035, 2); });
      sfx(2.05, (at) => { if (!this._iHas('gulls')) this._iGull(at, -0.65, 0.025, 1); });
      /* the two dolphins, each sound on its frame (intro.js DOLPHINS; pans from where each is
         on screen): out of the sea, the call at the very top of the arc, back in. The far one
         (the second) is quieter and its call higher.
         1st: out 0.82 (pan −0.19) · top 1.385 (−0.07) · in 1.95 (+0.07)
         2nd: out 1.14 (+0.13)     · top 1.675 (+0.23) · in 2.20 (+0.36) */
      sfx(0.82, rec('leap', { v: 0.7, air: true, pan: -0.19 }, (at) => this._iBreach(at, -0.19, 1, -0.1)));
      sfx(1.14, rec('leap', { v: 0.5, rate: 1.07, air: true, pan: 0.13 }, (at) => this._iBreach(at, 0.13, 0.7, 0.2)));
      sfx(1.385 - 0.15, rec('dolphin', { v: 0.45, air: true, wet: 0.3, pan: -0.08, pan2: 0 }, (at) => this._iDolphinCall(at + 0.15, -0.07, { f: 3400, r: 520, n: 6, v: 0.05 })));
      sfx(1.675 - 0.15, rec('dolphin-far', { v: 0.3, rate: 1.06, air: true, wet: 0.3, pan: 0.2, pan2: 0.28 }, (at) => this._iDolphinCall(at + 0.15, 0.23, { f: 3900, r: 600, n: 4, v: 0.035 })));
      sfx(1.95, rec('dive-in', { v: 0.75, air: true, pan: 0.07 }, (at) => this._iEntry(at, 0.07, 1.1)));
      sfx(2.2, rec('dive-in', { v: 0.42, rate: 1.08, air: true, pan: 0.36 }, (at) => this._iEntry(at, 0.36, 0.8)));
      /* the dive: the air rushing past (a real gust), a kalimba run in the score sweeping up, the plunge */
      sfx(2.3, rec('wind', { v: 0.3, fadeIn: 0.25, air: true, pan: -0.2, pan2: 0.2 }, (at) => this._iNoise({ at, type: 'bandpass', f: 400, f2: 1800, q: 0.8, dur: 0.75, a: 0.6, v: 0.16, pan: -0.2, pan2: 0.2, air: true })));
      [72, 74, 76, 79, 81, 84, 86, 88].forEach((m, i) => mus(2.42 + i * 0.055, 'kalimba', m, 0.12 + i * 0.012, -0.4 + i * 0.1));
      sfx(PLUNGE, (at) => this._iPlunge(at));
      /* the reef. Each creature sounds where it is in the frame and on its own motion:
         jellyfish as their bells squeeze shut, the turtle on each flipper stroke (every 0.55 s,
         intro-art.js), the clownfish as they dart past the front of their coral */
      sfx(3.7, (at) => this._iJelly(at, 0.08, 0.7));
      sfx(3.93, (at) => this._iJelly(at, 0.62, 1));
      sfx(4.0, rec('whale', { v: 0.4, fadeIn: 0.4, fadeOut: 0.8, wet: 1.0, lp: 1600, pan: -0.3, pan2: -0.15 }, (at) => this._iWhale(at)));
      sfx(4.35, rec('school', { v: 0.4, fadeIn: 0.05, wet: 0.3, pan: -0.3, pan2: 0.9 }, (at) => this._iSchool(at)));
      sfx(4.58, (at) => this._iFlit(at, -0.24));
      sfx(4.65, rec('turtle', { v: 0.27, rate: 1.05, wet: 0.3, lp: 2000, pan: -0.25 }, (at) => this._iTurtle(at, -0.25, 0.7)));
      sfx(4.76, (at) => this._iJelly(at, -0.28, 0.6));
      sfx(5.2, rec('turtle', { v: 0.38, wet: 0.3, lp: 2200, pan: 0.04 }, (at) => this._iTurtle(at, 0.04, 1)));
      sfx(5.75, rec('turtle', { v: 0.32, rate: 0.92, wet: 0.3, lp: 2200, pan: 0.49 }, (at) => this._iTurtle(at, 0.49, 0.9)));
      sfx(5.89, (at) => this._iFlit(at, -0.57));
      /* the crabs dance: a real claw click on every beat (the left crab, then the right), else a
         woodblock; the camera drifts right, so they drift left */
      for (let i = 0; i < 7; i++) {
        const tc = 6.0 + i * 0.27, cp = -0.09 - (tc - 6) * 0.25 + (i % 2 ? 0.1 : -0.1);
        sfx(tc, (at) => { if (!this._iCrabClip(at, cp, i)) this._iCrab(at, cp); });
      }
      /* the octopus's bubbles: each toss a real bubble, sized to a note of a little tune */
      const TUNE = [79, 84, 88, 84, 91, 88, 84];
      for (let n = 0, k = 0; n < 9; n++) {
        for (let i = 0; i < 3; i++) {
          const tt = (n * Math.PI * 2 - i * Math.PI * 2 / 3) / 3.2;
          const op = tt < 7.1 ? 0.5 + (tt - 6) * 0.19 : 0.71 - (tt - 7.1) * 0.22;
          if (tt > 6.0 && tt < 8.4) { const m = TUNE[k++ % TUNE.length]; sfx(tt, (at) => this._iToss(at, m, op)); }
        }
      }
      sfx(6.8, (at) => this._iBump(at, 0.15));
      sfx(6.82, (at) => {
        /* the puffer gulps water and swells (a real gulp, slowed a little: a big gulp), and a
           round bubble when it is full */
        if (!this._iClip('puff', at, { v: 0.5, rate: 0.75, wet: 0.3, lp: 3000, pan: 0.15 })) { this._iPuff(at, 0.15); return; }
        this._iBubClip(at + 0.3, 0.15, { v: 0.4, rate: 0.75, wet: 0.3 });
      });
      /* and lets it all out, spinning away to the right: a burst of real bubbles, muffled, as
         heard under the water */
      sfx(7.5, rec('deflate', { v: 0.3, wet: 0.25, lp: 2600, pan: -0.2, pan2: 0.45 }, (at) => this._iDeflate(at, -0.2)));
      sfx(7.85, (at) => {
        /* the narrator fish zooms in from the right; three little bubbles as it brakes */
        if (!this._iClip('swim-by', at + 0.05, { v: 0.45, wet: 0.3, pan: 0.85, pan2: 0.05 })) { this._iZoom(at); return; }
        [1.5, 1.7, 1.95].forEach((r, i) => this._iBubClip(at + 0.66 + i * 0.08, 0.05, { v: 0.3 - i * 0.05, rate: r, wet: 0.3 }));
      });
      /* its happy spin: a flourish in the score, so it is heard with the music */
      ev(8.62, (at) => { if (this._iMus()) this._iHello(at); });
      sfx(9.15, rec('swim-by', { v: 0.4, rate: 1.12, wet: 0.3, pan: 0, pan2: -0.6 }, (at) => this._iHandover(at)));

      /* the score: a sunny picking figure, the dive, then a bouncing reef groove that climbs home */
      const GP = [0, 2, 3, 2, 1, 2, 3, 2];
      const CHG = { C: [48, 55, 60, 64], F: [41, 48, 53, 57], G: [43, 50, 55, 59], Am: [45, 52, 57, 60] };
      const BASS = { C: 36, F: 41, G: 43, Am: 45 };
      for (let e = 0; e < 8; e++) mus(e * 0.3, 'guitar', CHG.C[GP[e]], e % 2 ? 0.14 : 0.2, -0.2);
      [[0.3, 79], [0.6, 84], [0.9, 83], [1.2, 79], [1.5, 76], [1.8, 79], [2.1, 81]].forEach((n) => mus(n[0], 'kalimba', n[1], 0.2, 0.2));
      for (let e = 0; e < 2; e++) mus(2.4 + e * 0.3, 'guitar', CHG.Am[GP[e]], 0.16, -0.2);
      mus(PLUNGE, 'bass', 36, 0.32); mus(PLUNGE, 'marimba', 60, 0.18);
      const PROG = [['F', [77, 81, 84, 81]], ['G', [79, 83, 86, 83]], ['Am', [81, 84, 88, 84]], ['F', [77, 81, 84, 86]], ['G', [83, 86, 88, 91]]];
      PROG.forEach((p, bi) => {
        const t0 = 3.3 + bi * 1.2;
        mus(t0, 'bass', BASS[p[0]], 0.3); mus(t0 + 0.6, 'bass', BASS[p[0]] + 7, 0.24);
        for (let e = 0; e < 4; e++) {
          mus(t0 + e * 0.3, 'marimba', p[1][e], e === 0 ? 0.24 : 0.18, 0.18);
          mus(t0 + e * 0.3 + 0.15, 'guitar', CHG[p[0]][2 + (e % 2)], 0.08, -0.25);
        }
      });
      /* home: a C chord rings out as the fish says hello */
      [[9.3, 'bass', 36, 0.3], [9.3, 'kalimba', 84, 0.22], [9.3, 'marimba', 72, 0.18], [9.3, 'marimba', 76, 0.15], [9.3, 'marimba', 79, 0.15], [9.32, 'glass', 96, 0.08]].forEach((n) => mus(n[0], n[1], n[2], n[3]));
      [48, 55, 60, 64, 67].forEach((m, i) => mus(9.3 + i * 0.02, 'guitar', m, 0.13, -0.2));
      E.sort((a, b) => a[0] - b[0]);
      return E;
    }
  });

  /* while the film runs it brings its own score: "resume the music" must not start a song */
  const startMusic0 = A.startMusic;
  A.startMusic = function (mode) {
    if ((mode || this._mode) === 'intro') { this._mode = 'intro'; this._musicWanted = true; return; }
    return startMusic0.call(this, mode);
  };

  /* the film's buses in the shared router: 'intro' (sea), 'air' (above water), 'imus' (score) */
  const route0 = A._route;
  A._route = function (n, o) {
    if ((o.bus === 'intro' || o.bus === 'air' || o.bus === 'imus') && this._iB) {
      return this._iRoute(n, Object.assign({}, o, { air: o.bus === 'air', mus: o.bus === 'imus' }));
    }
    if (o.bus === 'intro' || o.bus === 'air' || o.bus === 'imus') { try { n.disconnect(); } catch (e) { /* noop */ } return; }
    return route0.call(this, n, o);
  };
})();
