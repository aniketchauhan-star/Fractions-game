/* sprites.js — the sprite-sheet art in play.

   · Sprites: loads the strips (assets/img/sprites/*.webp, described by window.SPRITE_DATA, which
     tools/build_sprites.py writes) and makes elements that show one frame of a strip.
   · FishActs: the narrator fish's expressions. Every fish strip is registered to the layered fish
     (same centre of mass, same size), so for a moment a strip can stand in for the rig — a happy
     hop, a sad droop, a big "ooh!", a flip and a dizzy wobble — and hand back without a jump.
     Speaking always wins: the live fish (js/mascot.js) comes back for lip-sync. While the game
     waits on the learner the fish thinks, and after a long wait it dozes off (a tap wakes it).
     Sticker eyes (stars, hearts, shocked, spiral) are fitted over the fish's own eyes, and the
     mouth under them comes from the talking sheet. Tap the fish for a funny face and a giggle.
   · Fx.sprite / Fx.sparkle: strips played on the fx canvas; ocean confetti pieces.
   · The little lives around the lesson: a crab that cheers, a pufferfish that puffs up when
     tapped, a guppy that leaps from a filled tank, a far-off school and a sea turtle, and the
     treasure chest and diver badge on the end screen.

   Reduced motion: acts show one still frame; critters and swimmers stay away. */
(function () {
  'use strict';
  const G = window.G, D = window.SPRITE_DATA;
  const reduced = () => G.opts.reduced;
  const screen = () => (G.Game && G.Game.state ? G.Game.state.screen : 'boot');
  const speaking = () => !!(G.K && G.K.speaking);

  /* ============================================================
     Strips
     ============================================================ */
  const IMGS = {}, READY = {};
  const Sprites = (G.Sprites = {
    ok: !!(D && D.sheets),
    data: D,
    sheet(k) { return D && D.sheets[k]; },
    img(k) { return READY[k] ? IMGS[k] : null; },
    ready(k) { return !!READY[k]; },
    /* start loading every strip at once (local files: quick); each one is usable once decoded */
    load() {
      if (!this.ok) return (this.loaded = Promise.resolve());
      const srcs = {};
      Object.keys(D.sheets).forEach((k) => { srcs[k] = D.sheets[k].src; });
      ['parts', 'confetti', 'badge'].forEach((k) => { if (D[k]) srcs[k] = D[k].src; });
      const ps = Object.keys(srcs).map((k) => new Promise((res) => {
        const im = (IMGS[k] = new Image());
        const done = () => { READY[k] = true; res(); };
        im.onload = () => (im.decode ? im.decode().then(done, done) : done());
        im.onerror = () => res();
        im.src = srcs[k];
      }));
      return (this.loaded = Promise.all(ps));
    },
    strip(key, parent, scale, cls) { return new Strip(key, parent, scale, cls); }
  });

  /* an element showing one frame of a strip; its holder sits on the sheet's anchor point,
     so moving, flipping or turning the holder works around the creature's own centre */
  function Strip(key, parent, scale, cls) {
    this.k = scale || 1;
    this.hold = G.h('div', 'spr-hold' + (cls ? ' ' + cls : ''), parent);
    this.el = G.h('div', 'spr', this.hold);
    this.hold.setAttribute('aria-hidden', 'true');
    this.key = null;
    this.use(key);
  }
  Strip.prototype.use = function (key) {
    if (this.key === key) return this;
    const s = D.sheets[key], k = this.k;
    this.key = key; this.s = s; this.i = -1;
    Object.assign(this.el.style, {
      left: -s.ax * k + 'px', top: -s.ay * k + 'px', width: s.w * k + 'px', height: s.h * k + 'px',
      backgroundImage: 'url("' + s.src + '")', backgroundSize: s.n * s.w * k + 'px ' + s.h * k + 'px'
    });
    this.frame(0);
    return this;
  };
  Strip.prototype.frame = function (i) {
    if (i === this.i) return;
    this.i = i;
    this.el.style.backgroundPosition = (-i * this.s.w * this.k).toFixed(2) + 'px 0px';
  };
  Strip.prototype.at = function (x, y) { gsap.set(this.hold, { x, y }); return this; };
  Strip.prototype.remove = function () { gsap.killTweensOf([this.hold, this.el]); this.hold.remove(); };

  /* frames on a timeline: steps [frame, ms, cue]; the cue (a name or a function) fires as the
     frame shows, so a sound lands on the picture that makes it */
  function frames(strip, steps, cue, o) {
    const tl = gsap.timeline(o || {});    // gsap.timeline(null) throws
    let t = 0;
    steps.forEach((st) => {
      const f = st[0], c = st[2];
      tl.call(() => { if (f != null) strip.frame(f); if (typeof c === 'function') c(); else if (c && cue) cue(c); }, null, t);
      t += st[1] / 1000;
    });
    tl.set({}, {}, t);                      // hold the last frame for its time too
    return tl;
  }
  Sprites.frames = frames;

  /* layers in the game screen for the critters (above the board, under the HUD's toasts) */
  let crit = null;
  function critters() {
    if (crit && crit.isConnected) return crit;
    crit = G.h('div', 'critters', document.getElementById('game'));
    crit.setAttribute('aria-hidden', 'true');
    return crit;
  }
  Sprites.critters = critters;

  /* ============================================================
     The fish's acts
     ============================================================ */
  /* steps: [frame, ms, cue]. still: the one frame shown under reduced motion. lead: how long
     a reaction plays before the line that follows starts. soft: gives way when speech starts. */
  const ACTS = {
    right:     { sheet: 'happy', still: 4, lead: 430, seq: [[1, 70, 'yay'], [2, 90], [3, 120, 'hop'], [4, 160], [5, 110], [6, 150], [7, 140]] },
    streak:    { sheet: 'wow', still: 6, lead: 470, seq: [[0, 60], [5, 110, 'yay'], [6, 150, 'hop'], [7, 200, 'giggle'], [6, 150], [7, 230]] },
    wrong:     { sheet: 'oops', still: 3, lead: 620, seq: [[0, 110, 'aww'], [1, 150], [2, 170], [3, 380], [4, 240]] },
    encourage: { sheet: 'oops', still: 7, soft: true, seq: [[5, 120, 'mmhm'], [6, 130], [7, 450]] },
    wow:       { sheet: 'wow', still: 3, lead: 540, seq: [[1, 80, 'ooh'], [2, 130], [3, 170], [4, 210, 'bubbles'], [0, 110]] },
    explain:   { sheet: 'explain', still: 2, seq: [[0, 80, 'swish'], [1, 120], [2, 150], [3, 230], [2, 130]] },
    hello:     { sheet: 'explain', still: 1, seq: [[0, 90], [1, 150], [4, 220], [5, 180], [6, 220], [7, 160]] },
    cheer:     { sheet: 'celebrate', still: 5, seq: [[0, 90, 'yay'], [1, 90], [2, 80], [3, 80], [4, 90], [5, 140, 'sparkle'], [6, 170, 'giggle'], [7, 220]] },
    dizzy:     { sheet: 'dizzy', still: 7, soft: true, seq: [[0, 110, 'whoa'], [1, 110], [2, 110], [1, 110], [2, 110], [3, 170], [4, 120], [5, 150], [6, 170, 'giggle'], [7, 280]] },
    think:     { sheet: 'think', still: 2, soft: true, seq: [[0, 300], [1, 380, 'hmm'], [2, 500], [3, 420], [4, 520, 'bubbles'], [3, 420], [4, 520], [5, 420], [6, 380], [7, 650]] },
    yawn:      { sheet: 'sleepy', still: 3, soft: true, seq: [[0, 450], [1, 650, 'yawn'], [2, 600], [3, 500]] },
    doze:      { sheet: 'sleepy', still: 3, soft: true, loop: true, seq: [[4, 1100, 'snore'], [3, 900], [4, 1100], [3, 1300]] },
    wake:      { sheet: 'sleepy', still: 7, soft: true, seq: [[5, 170, 'eep'], [6, 430, 'giggle'], [7, 360]] }
  };
  /* which lines get which look */
  const WOW_KEYS = /^(a3Intro|a3Both|a5Tap|s1Intro)$/;
  const EXPLAIN_KEYS = /(Ask|Intro|Rule|Tap|First|Then|Together|Start)\d*$|^wrap$/;
  const DETERMINED_KEYS = /^(ap1Ask|sp1Ask)$/;
  /* tap the fish: a funny face and a sound. look: a whole frame of a sheet; eyes: stickers over
     its own eyes; mouth: a shape from the talking sheet (Mascot.MOUTH) */
  const FACES = [
    { look: ['happy', 1], sound: 'fishGiggle' },
    { eyes: 'stars', mouth: 'laugh', sound: 'fishGiggle' },
    { eyes: 'shocked', mouth: 'oh', sound: 'fishEep' },
    { eyes: 'spiral', mouth: 'wavy', sound: 'fishWhoa' },
    { eyes: 'hearts', mouth: 'grin', sound: 'fishGiggle' }
  ];

  const Fish = (G.FishActs = {
    ready: false, act: null, tl: null, shown: false,
    waiting: 0, sleeping: false, streak: 0, last: {},

    /* called by the mascot once its layers exist */
    attach(M) {
      if (!Sprites.ok || !D.rig) return;
      this.M = M;
      const svg = M.svg, R = D.rig;
      this.rigG = M.live;          // the live fish (rest, talk, swim): it fades while an act plays
      this.stk = G.s('g', { class: 'stickers' }, svg);
      /* the strip stands on the rig's centre of mass, scaled to the rig's size */
      this.strip = new Strip('happy', M.bob, R.size / D.sheets.happy.size, 'fish-spr');
      this.strip.at(R.cx, R.cy);
      gsap.set(this.strip.hold, { autoAlpha: 0 });
      /* tap target: the body */
      const hit = G.s('ellipse', { cx: R.cx + 40, cy: R.cy, rx: 360, ry: 235, fill: 'transparent', class: 'fish-hit' }, svg);
      hit.addEventListener('pointerdown', () => this.tapped());
      G.bus.on('await', (on) => this._await(on));
      G.bus.on('touch', () => this._touch());
      G.bus.on('halt', () => { this.waiting = 0; this.streak = 0; this._idleArm(); this.stop(true); this.clearFace(); });
      this.ready = true;
    },

    _show(sheet) {
      this.strip.use(sheet);
      if (this.shown) return;
      this.shown = true;
      gsap.to(this.strip.hold, { autoAlpha: 1, duration: 0.07, overwrite: true });
      gsap.to([this.rigG, this.stk], { opacity: 0, duration: 0.07, overwrite: true });
    },
    toRig(fast) {
      if (!this.shown) return;
      this.shown = false;
      const d = fast ? 0 : 0.1;
      gsap.to(this.strip.hold, { autoAlpha: 0, duration: d, overwrite: true });
      gsap.to([this.rigG, this.stk], { opacity: 1, duration: d, overwrite: true });
    },
    stop(fast) {
      if (this.tl) { this.tl.kill(); this.tl = null; }
      const r = this._res; this._res = null;
      this.act = null;
      this.sleeping = false;
      this.toRig(fast);
      if (r) r(false);
    },
    /* play an act; resolves true when it ran to the end (false if cut short or not possible).
       o.keep: stay on the strip at the end (the next act follows straight on) */
    play(name, o) {
      o = o || {};
      const A = ACTS[name];
      if (!this.ready || !A || !Sprites.ready(A.sheet)) return Promise.resolve(false);
      if (this.tl) { this.tl.kill(); this.tl = null; }
      const prev = this._res; this._res = null;
      if (prev) prev(false);
      this.act = name;
      this.last[name] = performance.now();
      this._show(A.sheet);
      const steps = reduced() ? [[A.still, A.loop ? 1e6 : 900]] : A.seq;
      const tl = (this.tl = frames(this.strip, steps, (c) => this._cue(c), A.loop && !reduced() ? { repeat: -1 } : {}));
      return new Promise((res) => {
        this._res = res;
        tl.eventCallback('onComplete', () => {
          if (this.tl !== tl) return;
          this.tl = null; this.act = null; this._res = null;
          if (!o.keep) this.toRig();
          res(true);
        });
      });
    },
    _since(name) { return performance.now() - (this.last[name] || 0); },
    _cue(c) {
      if (typeof c === 'function') { c(); return; }
      const M = this.M, b = M.headBox(), at = { x: b.x }, Au = G.Audio;
      const motion = !reduced();
      switch (c) {
        case 'yay': Au.fishYay(at); break;
        case 'ooh': Au.fishOoh(at); break;
        case 'aww': Au.fishAww(at); break;
        case 'mmhm': Au.fishMmhm(at); break;
        case 'hmm': Au.fishHmm(at); break;
        case 'giggle': Au.fishGiggle(at); break;
        case 'eep': Au.fishEep(at); break;
        case 'whoa': Au.fishWhoa(at); break;
        case 'yawn': Au.fishYawn(at); break;
        case 'snore': Au.fishSnore(at); break;
        case 'swish': Au.swim(at); break;
        case 'hop': if (motion) M.hop(); break;
        case 'sparkle': G.Fx.sparkle(b.x, b.y - 30, { scale: 0.45, ring: false }); Au.sparkle(0, at); break;
        case 'bubbles': if (motion) G.Fx.bubbles(b.x + 70 * b.s * M.pos.face, b.y - 50 * b.s, 4, 16); break;
      }
    },

    /* ---------- reactions (the kit calls these) ---------- */
    /* 'right' | 'wrong' | 'encourage': plays the act and returns how long to let it lead the line
       (0 when it fell back to the drawn fish) */
    react(kind) {
      if (kind === 'right') {
        this.streak++;
        if (G.Crab) G.Crab.maybe();
        const star = this.streak >= 3 && this.streak % 3 === 0;
        const name = star && Sprites.ready('wow') ? 'streak' : 'right';
        if (!this._can(name)) { G.Mascot.happy(); return 0; }
        this.play(name);
        if (star) this._starsNext = true;
        return ACTS[name].lead;
      }
      if (kind === 'wrong') {
        this.streak = 0;
        if (!this._can('wrong')) { G.Mascot.confused(); return 0; }
        this.play('wrong');
        return ACTS.wrong.lead;
      }
      if (kind === 'encourage' && this._can('encourage') && !speaking()) this.play('encourage');
      return 0;
    },
    _can(name) { return this.ready && Sprites.ready(ACTS[name].sheet); },
    /* the end of a lesson section: a flip with sparkles, then a little dizzy */
    celebrate() {
      if (!this._can('cheer') || !this._can('dizzy')) { G.Mascot.celebrate(); return Promise.resolve(); }
      return this.play('cheer', { keep: true }).then((ok) => (ok ? this.play('dizzy') : false));
    },
    hello() { if (this._can('hello')) this.play('hello'); else G.Mascot.happy(); },

    /* K.say calls this first: a dozing fish wakes, a soft act gives way, and the line may want a
       look of its own. Returns ms to wait before speaking (a surprised "ooh!" goes first). */
    beforeSay(key, o) {
      if (!this.ready || (o && o.replay)) return 0;
      if (this.act && ACTS[this.act].soft) this.stop();
      this.sleeping = false;
      let lead = 0;
      if (!this.act && WOW_KEYS.test(key) && this._can('wow')) { this.play('wow'); lead = ACTS.wow.lead; }
      else if (!this.act && EXPLAIN_KEYS.test(key) && this._since('explain') > 6000 && this._can('explain')) this.play('explain');
      if (this._starsNext) { this._starsNext = false; this.face({ eyes: 'stars' }, 0, key); }
      else if (DETERMINED_KEYS.test(key)) this.face({ eyes: 'determined' }, 0, key);
      return lead;
    },
    afterSay(key) { if (this.ready && this.faceKey && this.faceKey === key) this.clearFace(); },

    /* ---------- a face of its own: a whole frame, or sticker eyes over its eyes ---------- */
    face(spec, ms, key) {
      if (!this.ready) return;
      this.clearFace();
      const P = D.parts, M = this.M, els = [];
      const E = spec.eyes && P && Sprites.ready('parts') ? P.eyes[spec.eyes] : null;
      const eyes = E && E.cover && E.L && E.R;         // only an eye that hides the fish's own
      const look = spec.look && Sprites.ready(spec.look[0]) ? spec.look : null;
      const mouth = spec.mouth != null && M.MOUTH[spec.mouth] != null ? M.MOUTH[spec.mouth] : null;
      if (!look && !eyes && mouth == null) return;
      if (eyes) {
        ['L', 'R'].forEach((k) => {
          const part = E[k];
          const s = G.s('svg', { x: part.rig[0], y: part.rig[1], width: part.rig[2], height: part.rig[3], viewBox: part.crop.join(' '), preserveAspectRatio: 'none' }, this.stk);
          G.s('image', { href: P.src, x: 0, y: 0, width: P.W, height: P.H }, s);
          els.push(s);
        });
      }
      M.showFace({ look: look, mouth: look ? null : mouth, eyesCovered: !!eyes });
      this.faceOn = true;
      this.faceEls = els;
      this.faceKey = key || null;
      if (ms) this._faceT = gsap.delayedCall(ms / 1000, () => this.clearFace());
    },
    clearFace() {
      if (this._faceT) { this._faceT.kill(); this._faceT = null; }
      if (!this.faceOn) return;
      (this.faceEls || []).forEach((e) => e.remove());
      this.faceEls = null; this.faceKey = null; this.faceOn = false;
      this.M.showFace(null);
    },

    /* tap the fish */
    tapped() {
      const now = performance.now();
      if (!this.ready || speaking() || now < (this._tapT || 0)) return;
      if (this.sleeping || this.act === 'doze' || this.act === 'yawn') { this._wake(true); return; }
      if (this.act) return;
      this._tapT = now + 1300;
      let k = Math.floor(Math.random() * FACES.length);
      if (k === this._lastFace) k = (k + 1) % FACES.length;
      this._lastFace = k;
      const F = FACES[k];
      this.face(F, 1100);
      G.Audio.unlock();
      G.Audio[F.sound]({ x: this.M.headBox().x });
      if (!reduced()) this.M.wiggle();
    },

    /* ---------- waiting on the learner: think, then doze ---------- */
    _await(on) {
      this.waiting = Math.max(0, this.waiting + (on ? 1 : -1));
      this._idleArm();
      if (!this.waiting) this._wake(false);
    },
    _touch() {
      this._idleArm();
      if (this.sleeping || this.act === 'doze' || this.act === 'yawn') this._wake(true);
    },
    _idleArm() {
      if (this._t1) { this._t1.kill(); this._t1 = null; }
      if (this._t2) { this._t2.kill(); this._t2 = null; }
      if (!this.waiting || reduced() || G.opts.auto) return;
      this._t1 = gsap.delayedCall(7.5, () => this._idle('think'));
      this._t2 = gsap.delayedCall(19, () => this._idle('sleep'));
    },
    _idle(kind) {
      if (!this.waiting || screen() !== 'game' || speaking() || document.hidden || this.act) {
        if (kind === 'sleep' && this.waiting) this._t2 = gsap.delayedCall(4, () => this._idle('sleep'));
        return;
      }
      if (kind === 'think') { this.play('think'); return; }
      this.sleeping = true;
      this.play('yawn', { keep: true }).then((done) => {
        if (done && this.sleeping && this.waiting) this.play('doze');
        else if (done) this.toRig();
      });
    },
    _wake(withSound) {
      const dozing = this.sleeping || this.act === 'doze' || this.act === 'yawn';
      this.sleeping = false;
      if (!dozing) return;
      if (withSound && !speaking()) this.play('wake');
      else this.stop();
    }
  });

  /* ============================================================
     The fx canvas: strips as particles, the sparkle, sand, ocean confetti
     ============================================================ */
  Object.assign(G.Fx, {
    /* play a strip once on the fx canvas with its anchor at (x, y) */
    sprite(key, x, y, o) {
      o = o || {};
      const im = Sprites.img(key), s = Sprites.sheet(key);
      if (!im || !s) return false;
      const k = o.scale || 1, fps = o.fps || 14;
      this.add({ x, y, t: 0, life: s.n / fps, update() {},
        draw(c, p) {
          const i = Math.min(s.n - 1, Math.floor(p.t * fps));
          if (o.alpha != null) c.globalAlpha = o.alpha;
          if (o.add) c.globalCompositeOperation = 'lighter';
          c.drawImage(im, i * s.w, 0, s.w, s.h, p.x - s.ax * k, p.y - s.ay * k, s.w * k, s.h * k);
        } });
      return true;
    },
    /* a right answer's sparkle burst (falls back to the star particles) */
    sparkle(x, y, o) {
      o = o || {};
      const sc = o.scale || 0.8;
      if (reduced() || !this.sprite('sparkle', x, y, { scale: sc, fps: 16 })) { this.burst(x, y, { n: o.n || 12, spread: o.spread || 170, ring: o.ring }); return; }
      if (o.ring !== false) this.ring(x, y, sc * 120, 'rgba(255,255,255,0.9)');
    },
    /* a puff of sand */
    sand(x, y, n) {
      for (let i = 0; i < (n || 10); i++) {
        this.add({ x: x + G.rand(-40, 40), y: y - G.rand(0, 10), vx: G.rand(-140, 140), vy: G.rand(-260, -80), g: 700, drag: 0.94, t: 0, life: G.rand(0.4, 0.7), r: G.rand(3, 7), col: G.pick(['#f6dfae', '#ecc98c', '#fff1cf']),
          draw(c, p) { c.globalAlpha = 0.9 * (1 - p.t / p.life); c.fillStyle = p.col; c.beginPath(); c.arc(p.x, p.y, p.r, 0, 6.283); c.fill(); } });
      }
    },
    /* the ocean confetti pieces (shells, starfish, pearls, stars, bubbles) as particles.
       o: { n, from: [{x, y, a0, a1, sp0, sp1}] or rain from the top } */
    oceanPieces(o) {
      o = o || {};
      const im = Sprites.img('confetti'), C = D && D.confetti;
      if (!im || !C) return;
      const n = o.n || 46, ROUND = { 2: 1, 4: 1, 8: 1, 10: 1 };
      for (let i = 0; i < n; i++) {
        const idx = Math.floor(Math.random() * C.n);
        let x, y, a, sp;
        if (o.at) { x = o.at.x + G.rand(-20, 20); y = o.at.y; a = -Math.PI / 2 + G.rand(-0.6, 0.6); sp = G.rand(500, 900); }
        else if (o.rain || i >= n * 0.6) { x = G.rand(0, 1920); y = G.rand(-300, -30); a = Math.PI / 2; sp = G.rand(60, 160); }
        else { const left = i % 2 === 0; x = left ? -20 : 1940; y = G.rand(760, 1000); a = left ? G.rand(-1.35, -0.75) : Math.PI - G.rand(-1.35, -0.75); sp = G.rand(900, 1500); }
        const sz = (o.size || 1) * G.rand(34, 54);
        this.add({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, g: 900, drag: 0.975, t: 0, life: o.life || G.rand(2.6, 3.8), rot: G.rand(0, 6), spin: G.rand(-3, 3), ph: Math.random() * 6, idx, sz, round: !!ROUND[idx],
          update(p, dt) {
            p.vy += p.g * dt; const dr = Math.pow(p.drag, dt * 60); p.vx *= dr; p.vy *= dr;
            if (p.vy > 220) p.vy = 220;
            p.x += (p.vx + Math.sin(p.ph + p.t * 5) * 50) * dt; p.y += p.vy * dt; p.rot += p.spin * dt;
          },
          draw(c, p) {
            c.globalAlpha = Math.min(1, (p.life - p.t) * 2);
            c.translate(p.x, p.y); c.rotate(p.rot);
            if (!p.round) c.scale(Math.cos(p.t * 6 + p.ph), 1);       // tumbling
            c.drawImage(im, p.idx * C.w, 0, C.w, C.h, -p.sz / 2, -p.sz / 2, p.sz, p.sz);
          } });
      }
    }
  });

  /* ============================================================
     The crab: pops up from the sand at the bottom right to cheer
     ============================================================ */
  const Crab = (G.Crab = {
    X: 1572, Y: 1080, S: 0.5,
    _ensure() {
      if (this.s && this.s.hold.isConnected) return;
      this.s = new Strip('crab', critters(), this.S, 'crab');
      gsap.set(this.s.hold, { x: this.X, y: this.Y + 260, autoAlpha: 0 });
    },
    /* after a right answer, now and then (never twice running) */
    maybe() {
      const now = performance.now();
      if (this.tl || now < (this._next || 0) || Math.random() > 0.45) return;
      this._next = now + 9000;
      this.cheer(false);
    },
    cheer(dance) {
      if (reduced() || !Sprites.ready('crab') || screen() !== 'game') return null;
      this._ensure();
      if (this.tl) this.tl.kill();
      const s = this.s, X = this.X, Y = this.Y, au = { x: X };
      const tl = (this.tl = gsap.timeline({ onComplete: () => { this.tl = null; } }));
      tl.set(s.hold, { autoAlpha: 1, x: X })
        .call(() => { s.frame(0); G.Audio.crabPop(au); G.Fx.sand(X, Y - 20, 10); })
        .fromTo(s.hold, { y: Y + 230 }, { y: Y, duration: 0.34, ease: 'back.out(1.5)' })
        .call(() => G.Audio.crabCheer(au), null, '-=0.12');
      const clap = [[1, 90, 'click'], [2, 90], [3, 90, 'click'], [0, 80]];
      let steps = [[0, 60]].concat(clap, clap);
      if (dance) steps = steps.concat([[4, 120], [5, 130], [6, 120], [7, 130], [4, 120], [5, 130], [6, 120], [7, 220]]);
      tl.add(frames(s, steps, (c) => { if (c === 'click') G.Audio.crabClick(au); }));
      tl.to(s.hold, { y: Y + 240, duration: 0.3, ease: 'power2.in' }, '+=0.25')
        .call(() => G.Audio.sandPuff(au), null, '-=0.15')
        .set(s.hold, { autoAlpha: 0 });
      return tl;
    },
    hide() { if (this.tl) { this.tl.kill(); this.tl = null; } if (this.s) gsap.set(this.s.hold, { autoAlpha: 0, y: this.Y + 260 }); }
  });

  /* ============================================================
     The pufferfish: drifts along the sand now and then; tap it and it puffs up
     ============================================================ */
  const Puffer = (G.Puffer = {
    Y: 1006, S: 0.4, on: false,
    init() { this._t = gsap.delayedCall(G.rand(32, 48), () => this._tick()); },
    _tick() {
      if (screen() === 'game' && !this.on && !reduced() && !document.hidden && Sprites.ready('puffer') && !document.querySelector('.sec-banner')) this.visit();
      this._t = gsap.delayedCall(G.rand(45, 80), () => this._tick());
    },
    _ensure() {
      if (this.s && this.s.hold.isConnected) return;
      this.s = new Strip('puffer', critters(), this.S, 'puffer');
      this.s.el.classList.add('critter-hit');
      this.s.el.addEventListener('pointerdown', () => this.tap());
      gsap.set(this.s.hold, { autoAlpha: 0 });
    },
    visit() {
      this._ensure();
      const s = this.s, dir = Math.random() < 0.5 ? 1 : -1;
      const x0 = dir > 0 ? -140 : 2060, x1 = dir > 0 ? 2060 : -140;
      s.frame(0);
      gsap.set(s.hold, { x: x0, y: this.Y, scaleX: dir, autoAlpha: 1 });
      this.on = true; this.busy = false;
      this.swim = gsap.to(s.hold, { x: x1, duration: G.rand(15, 19), ease: 'none', onComplete: () => this.hide() });
      this.bob = gsap.fromTo(s.el, { y: 6, rotation: -3 }, { y: -8, rotation: 3, duration: 1.1, ease: 'sine.inOut', yoyo: true, repeat: -1 });
    },
    tap() {
      if (!this.on || this.busy || reduced()) return;
      this.busy = true;
      G.Audio.unlock();
      this.swim.pause();
      const s = this.s, au = { x: gsap.getProperty(s.hold, 'x') };
      const tl = (this.tl = gsap.timeline({ onComplete: () => { this.busy = false; this.tl = null; if (this.swim) this.swim.timeScale(1.7).resume(); } }));
      tl.add(frames(s, [[1, 170, () => G.Audio.pufferEep(au)], [2, 200, () => G.Audio.pufferInflate(au)], [3, 380], [4, 650],
        [5, 520, () => { G.Audio.pufferDeflate(au); G.Fx.bubbles(au.x + 40 * gsap.getProperty(s.hold, 'scaleX'), this.Y - 20, 8, 30); }], [6, 620], [7, 420, () => G.Audio.pufferGiggle(au)], [0, 150]],
      () => {}));
      tl.fromTo(s.el, { scale: 0.85 }, { scale: 1, duration: 0.8, ease: 'elastic.out(1, 0.35)' }, 0.37);
    },
    hide() {
      if (this.swim) { this.swim.kill(); this.swim = null; }
      if (this.bob) { this.bob.kill(); this.bob = null; }
      if (this.tl) { this.tl.kill(); this.tl = null; }
      this.on = false; this.busy = false;
      if (this.s) gsap.set(this.s.hold, { autoAlpha: 0 });
    }
  });

  /* ============================================================
     The guppy: leaps out of a tank that was filled right, and dives back in
     ============================================================ */
  const WATER = { teal: '#46e4cd', blue: '#5a8bff', purple: '#a97dff', coral: '#ff8273' };
  G.Guppy = {
    jump(T, color) {
      if (reduced() || !Sprites.ready('guppy') || !T || !T.el || !T.el.isConnected) return;
      const s = new Strip('guppy', critters(), 0.42, 'guppy');
      const x0 = T.cx() - 30, y0 = T.surfaceWorldY() + 4, x1 = x0 + 66, top = Math.max(120, y0 - 200);
      const col = WATER[color] || WATER.teal;
      gsap.set(s.hold, { x: x0, y: y0, rotation: -70, scale: 0.3 });
      G.Audio.guppyJump({ x: x0 });
      G.Fx.droplets(x0, y0, col, 6);
      G.Fx.bubbles(x0, y0 + 14, 3, 16);
      const pr = { u: 0 };
      gsap.timeline({ onComplete: () => s.remove() })
        .to(pr, { u: 1, duration: 0.8, ease: 'none', onUpdate: () => {
          const u = pr.u, x = x0 + (x1 - x0) * u, y = y0 - 4 * (y0 - top) * u * (1 - u);
          const ang = Math.atan2(-4 * (y0 - top) * (1 - 2 * u), x1 - x0) * 180 / Math.PI;
          const sc = u < 0.15 ? 0.3 + (u / 0.15) * 0.7 : u > 0.85 ? 0.3 + ((1 - u) / 0.15) * 0.7 : 1;
          gsap.set(s.hold, { x, y, rotation: ang, scale: sc });
          s.frame(u > 0.4 && u < 0.62 ? 1 : [0, 2, 3][Math.floor(u * 14) % 3]);
        } })
        .call(() => { G.Fx.droplets(x1, y0, col, 5); G.Fx.bubbles(x1, y0 + 14, 3, 14); }, null, 0.78);
    }
  };

  /* ============================================================
     Far off, behind everything: a school of little fish, a sea turtle
     ============================================================ */
  const Swim = (G.Swimmers = {
    host() {
      if (this.el && this.el.isConnected) return this.el;
      const st = document.getElementById('stage');
      this.el = G.h('div', '', null);
      this.el.id = 'swimmers';
      this.el.setAttribute('aria-hidden', 'true');
      st.insertBefore(this.el, st.firstChild);
      if (screen() === 'intro') gsap.set(this.el, { autoAlpha: 0 });
      return this.el;
    },
    school(o) {
      if (reduced() || !Sprites.ready('school')) return;
      o = o || {};
      const host = this.host(), dir = o.dir || (Math.random() < 0.5 ? 1 : -1);
      const grp = G.h('div', 'school', host), n = o.n || G.randInt(6, 9), fish = [];
      for (let i = 0; i < n; i++) {
        const s = new Strip('school', grp, G.rand(0.34, 0.44));
        const ox = -i * G.rand(36, 60) - G.rand(0, 40), oy = G.rand(-75, 75);
        s.at(ox, oy);
        fish.push({ s, ph: Math.random() * 4, sp: G.rand(9, 12) });
        gsap.to(s.el, { y: G.rand(-10, 10), duration: G.rand(0.5, 0.8), ease: 'sine.inOut', yoyo: true, repeat: -1 });
      }
      const y = o.y || G.rand(330, 700), dur = o.dur || G.rand(8, 11);
      const x0 = dir > 0 ? -60 : 1980, x1 = dir > 0 ? 2440 : -520;
      gsap.set(grp, { x: x0, y, scaleX: dir });
      const tick = () => { const t = performance.now() / 1000; fish.forEach((f) => f.s.frame(Math.floor(t * f.sp + f.ph) % 4)); };
      gsap.ticker.add(tick);
      gsap.to(grp, { x: x1, y: y + G.rand(-60, 60), duration: dur, ease: 'none', onComplete: () => { gsap.ticker.remove(tick); fish.forEach((f) => gsap.killTweensOf(f.s.el)); grp.remove(); } });
      if (o.sound) G.Audio.schoolSwish({ from: x0, to: x1, dur: Math.min(2.5, dur * 0.4) });
    },
    turtle(o) {
      if (reduced() || !Sprites.ready('turtle') || (this.turtleEl && this.turtleEl.isConnected)) return;
      o = o || {};
      const host = this.host(), dir = o.dir || (Math.random() < 0.5 ? 1 : -1);
      const s = new Strip('turtle', host, o.scale || 0.5, 'turtle');
      this.turtleEl = s.hold;
      const y = o.y || G.rand(250, 430), x0 = dir > 0 ? -160 : 2080, x1 = dir > 0 ? 2080 : -160;
      gsap.set(s.hold, { x: x0, y, scaleX: dir });
      const ph = Math.random() * 8;
      const tick = () => s.frame(Math.floor(performance.now() / 1000 * 6 + ph) % s.s.n);
      gsap.ticker.add(tick);
      gsap.fromTo(s.el, { y: 8 }, { y: -12, duration: 2.2, ease: 'sine.inOut', yoyo: true, repeat: -1 });
      gsap.to(s.hold, { x: x1, y: y + G.rand(-50, 50), duration: o.dur || G.rand(24, 30), ease: 'none', onComplete: () => { gsap.ticker.remove(tick); s.remove(); } });
    },
    /* on the title and end screens, something passes by every now and then */
    init() {
      const loop = () => {
        const sc = screen();
        if ((sc === 'start' || sc === 'end') && !document.hidden) {
          this._n = (this._n || 0) + 1;
          if (this._n % 3 === 2) this.turtle(); else this.school({ y: G.rand(sc === 'start' ? 760 : 300, sc === 'start' ? 930 : 560) });
        }
        gsap.delayedCall(G.rand(11, 18), loop);
      };
      gsap.delayedCall(G.rand(4, 7), loop);
    }
  });

  /* ============================================================
     The end screen: a treasure chest bursting with pearls, the diver badge
     ============================================================ */
  G.EndFx = {
    play(host) {
      if (!Sprites.ok) return;
      if (Sprites.ready('chest')) this.chest(host);
      if (Sprites.ready('badge')) this.badge(host, 1.5);
    },
    chest(host) {
      const X = 300, Y = 1020, s = new Strip('chest', host, 0.62, 'chest');
      s.at(X, Y);
      if (reduced()) { s.frame(7); return; }
      const au = { x: X }, mouth = { x: X, y: Y - 160 };
      gsap.fromTo(s.hold, { y: Y + 70, autoAlpha: 0 }, { y: Y, autoAlpha: 1, duration: 0.5, ease: 'back.out(1.6)', delay: 0.6, onStart: () => G.Fx.sand(X, Y - 10, 12) });
      const tl = gsap.timeline({ delay: 2.0 });
      tl.add(frames(s, [
        [1, 110, () => G.Audio.chestRattle(au)], [0, 90], [1, 110], [0, 300],
        [2, 420, () => G.Audio.chestOpen(au)],
        [3, 260, () => G.Fx.sprite('glow', mouth.x, mouth.y, { scale: 1.1 })],
        [4, 320, () => { G.Audio.pearlSpill(au); G.Fx.oceanPieces({ at: mouth, n: 10, size: 0.8, life: 1.6 }); G.Fx.sparkle(mouth.x, mouth.y - 40, { scale: 0.7, ring: false }); }],
        [5, 260], [6, 340], [7, 300]
      ], () => {}));
      /* now and then a glint off the pearls */
      tl.call(() => {
        const glint = () => { if (!s.hold.isConnected) return; G.Fx.sparkle(X + G.rand(-60, 60), Y - G.rand(90, 150), { scale: 0.32, ring: false }); gsap.delayedCall(G.rand(2.5, 4.5), glint); };
        gsap.delayedCall(1.5, glint);
      });
    },
    badge(host, delay) {
      const B = D.badge, W = 188, H = W * B.h / B.w, cx = 1352, cy = 158;
      const b = G.h('img', 'end-badge', host);
      b.src = B.src; b.alt = '';
      Object.assign(b.style, { left: cx - W / 2 + 'px', top: cy - H / 2 + 'px', width: W + 'px', height: H + 'px' });
      if (reduced()) { gsap.set(b, { rotation: 9 }); return; }
      gsap.set(b, { autoAlpha: 0 });
      gsap.timeline({ delay })
        .fromTo(b, { scale: 2.4, rotation: -24, autoAlpha: 0 }, { scale: 1, rotation: 9, autoAlpha: 1, duration: 0.3, ease: 'power3.in' })
        .call(() => {
          G.Audio.badgeStamp({ x: cx });
          G.Fx.sparkle(cx, cy, { scale: 0.9 });
          const sign = host.querySelector('.e-sign');
          if (sign) gsap.fromTo(sign, { x: 0 }, { x: 5, duration: 0.05, yoyo: true, repeat: 3, clearProps: 'x' });
        })
        .fromTo(b, { scaleX: 1.12, scaleY: 0.88 }, { scaleX: 1, scaleY: 1, duration: 0.5, ease: 'elastic.out(1, 0.4)' })
        .to(b, { rotation: 5, duration: 1.6, ease: 'sine.inOut', yoyo: true, repeat: -1 });
    }
  };

  /* leaving the lesson (or a dev jump) sends the critters away */
  G.bus.on('halt', () => { Crab.hide(); Puffer.hide(); });
  let lastScreen = null;
  gsap.ticker.add(() => {
    const sc = screen();
    if (sc === lastScreen) return;
    if (lastScreen === 'game') { Crab.hide(); Puffer.hide(); }
    /* the opening film is drawn under the stage: passers-by step out of its way while it runs */
    if (Swim.el) gsap.to(Swim.el, { autoAlpha: sc === 'intro' ? 0 : 1, duration: sc === 'intro' ? 0.25 : 0.8, overwrite: true });
    lastScreen = sc;
    /* on the lesson screen (never during the film) the creature voices are rendered ahead, in idle time */
    if (sc === 'game' && G.Audio.ctx && G.Audio.warmVoices) G.Audio.warmVoices();
  });

  Sprites.load();
  Puffer.init();
  Swim.init();
})();
