/* mascot.js — the fish narrator, drawn only from the user's own sprite sheets
   (cut by tools/build_sprites.py into assets/img/sprites/*.webp, described by js/sprite-data.js):
   · rest: the resting face. It blinks, and glances back, up or down: at the pointer, at a thing
     named with lookAt, or now and then on its own.
   · talk: eight mouth shapes, picked from the voice's rhythm while a line is spoken.
   · swim: a tail-sweep loop while it travels across the screen.
   Bigger feelings (happy hop, oops, thinking, dizzy…) are whole acts in js/sprites.js (FishActs).
   Every strip is registered to one 944 × 613 box (SPRITE_DATA.rig), so the live strip, the acts,
   the sticker eyes and the tap target all line up, and moving the box moves the whole fish. */
(function () {
  'use strict';
  const G = window.G;
  const SD = () => window.SPRITE_DATA || {};

  /* the fish's box; pos.s scales it, pos.face flips it */
  const F = { w: 944, h: 613 };

  const SLOTS = {
    offL: { x: -380, y: 430, s: 0.48 },
    start: { x: 292, y: 404, s: 0.48 },
    hud: { x: 190, y: 94, s: 0.28 },           // top left: snout at the question bubble's tail
    end: { x: 1500, y: 650, s: 0.46 },
    center: { x: 960, y: 560, s: 0.5 }
  };

  /* art-source/fish/resting.png: 0 ahead, 1-3 a blink (half, shut, half), 4 back, 5 up, 6 down, 7 curious */
  const REST = { ahead: 0, back: 4, up: 5, down: 6, curious: 7 };
  /* art-source/fish/talking.png: 0 closed smile, 1 slightly open, 2 half open, 3 wide "ah", 4 "oo", 5 "ee",
     6 "oh", 7 lips pressed. By how open the voice has the mouth: closed … wide (a pick among each) */
  const VISEME = [[0], [1, 1, 4], [2, 2, 6], [5, 6, 2], [3]];
  const OPEN_AT = [0.22, 0.34, 0.47, 0.6];
  /* a mouth a tap face can hold (FishActs.face) */
  const MOUTH = { smile: 0, closed: 0, open: 2, laugh: 3, oo: 4, grin: 5, tongue: 5, oh: 6, wavy: 7 };
  /* a mood with no act playing shows one still frame of the act sheets */
  const MOOD_LOOK = { happy: ['happy', 1], celebrating: ['celebrate', 7], confused: ['oops', 1] };
  const SWIM_FPS = 13;
  const TALKING = { talking: 1, happyTalk: 1, confusedTalk: 1 };

  const M = (G.Mascot = {
    F, SLOTS, MOUTH,
    pos: { x: SLOTS.offL.x, y: SLOTS.offL.y, s: SLOTS.offL.s, face: 1 },
    talking: false, mood: 'idle', _kick: 0, open: 0,
    lookTarget: null, _pointer: null, _pointerT: 0,
    glance: 'ahead', _wander: 'ahead', _wanderT: 0, _wantG: null, _wantT: 0,
    _band: -1, _vis: 0, _visT: 0,
    _blinkReq: 0, _blinkT0: null,
    _swimTw: null, _swimPh: 0,
    _moodLook: null, _faceLook: null, _mouthHold: null, eyesCovered: false,

    build() {
      const host = document.getElementById('mascot-host');
      const el = (this.el = G.h('div', 'fish', host));
      Object.assign(el.style, { position: 'absolute', left: '0px', top: '0px', width: F.w + 'px', height: F.h + 'px', transformOrigin: '50% 50%' });
      const react = (this.react = G.h('div', 'fish-react', el));
      const bob = (this.bob = G.h('div', 'fish-bob', react));
      [react, bob].forEach((d) => Object.assign(d.style, { position: 'absolute', left: '0', top: '0', width: F.w + 'px', height: F.h + 'px', transformOrigin: '50% 50%' }));
      const D = SD(), R = D.rig || { cx: 467, cy: 329, size: 508.6 };
      this.faceBox = D.face || { L: [517, 235, 631, 358], R: [700, 233, 775, 347], mouth: [632, 365, 720, 400], head: [650, 300] };
      /* the live fish: a layer per sheet (rest, talk, swim; 'look' takes any other sheet's still),
         all kept in the page so switching never waits on an image; one shows at a time */
      const live = (this.live = G.h('div', 'fish-live', bob));
      Object.assign(live.style, { position: 'absolute', left: '0', top: '0', width: F.w + 'px', height: F.h + 'px' });
      this.strips = {};
      ['rest', 'talk', 'swim', 'look'].forEach((k) => {
        const key = k === 'look' ? 'rest' : D.sheets[k] ? k : 'rest';
        const st = (this.strips[k] = G.Sprites.strip(key, live, R.size / D.sheets[key].size, 'fish-base'));
        st.at(R.cx, R.cy);
        st.hold.style.visibility = k === 'rest' ? 'visible' : 'hidden';
      });
      this._shown = 'rest';
      /* over it: the sticker eyes of a tap face and the tap target (js/sprites.js) */
      this.svg = G.s('svg', { width: F.w, height: F.h, viewBox: '0 0 ' + F.w + ' ' + F.h, style: 'position:absolute;left:0;top:0;overflow:visible' }, bob);
      this.apply();
      this._idleLoops();
      this._scheduleBlink();
      if (G.FishActs) G.FishActs.attach(this);     // the acts and the tap faces (js/sprites.js)
      gsap.ticker.add(() => this._tick());
      window.addEventListener('pointermove', (e) => { this._pointer = G.Stage.toStage(e.clientX, e.clientY); this._pointerT = performance.now(); }, { passive: true });
    },

    /* the whole fish drifts: a slow bob, a slight tilt and a breath */
    _idleLoops() {
      this.bobTw = gsap.fromTo(this.bob, { y: -9 }, { y: 9, duration: 1.7, ease: 'sine.inOut', yoyo: true, repeat: -1 });
      this.tiltTw = gsap.fromTo(this.bob, { rotation: -2.2 }, { rotation: 2.2, duration: 2.4, ease: 'sine.inOut', yoyo: true, repeat: -1 });
      this.breathTw = gsap.fromTo(this.bob, { scaleX: 1.006, scaleY: 0.994 }, { scaleX: 0.994, scaleY: 1.008, duration: 1.15, ease: 'sine.inOut', yoyo: true, repeat: -1 });
      [this.bobTw, this.tiltTw, this.breathTw].forEach((t) => { t.__motionEndless = true; });
    },
    /* kept for callers: how lively the fish is (the swim loop's pace) */
    finSpeed(k) { this._finK = k; },

    _scheduleBlink() {
      const go = () => {
        this.blink();
        if (Math.random() < 0.22) setTimeout(() => this.blink(), 330);
        this._bt = setTimeout(go, G.rand(2200, 5200));
      };
      this._bt = setTimeout(go, 1600);
    },
    /* asks for a blink; it plays when the face allows (while talking: when the mouth closes) */
    blink() { this._blinkReq = performance.now(); },

    /* gaze: in stage px; null = follow pointer / wander */
    lookAt(x, y) { this.lookTarget = x == null ? null : { x, y }; },
    lookAtEl(el) { if (!el) { this.lookTarget = null; return; } const b = G.Stage.box(el); this.lookTarget = { x: b.cx, y: b.cy }; },

    _tick() {
      const now = performance.now();
      const dt = Math.min(0.05, gsap.ticker.deltaRatio() / 60);
      this._gaze(now);
      if (this.talking) {
        const t = now / 1000;
        const base = 0.18 + 0.5 * Math.abs(Math.sin(t * 12.5 + 0.7 * Math.sin(t * 4.1)));
        this._kick *= Math.pow(0.02, dt);
        this.open = Math.min(1, base * (0.65 + 0.35 * Math.sin(t * 3.3)) + this._kick);
      } else this.open = 0;
      this._swimPh += dt * SWIM_FPS * (this._finK > 2 ? 1.15 : 1);
      this._draw(now);
    },
    kick() { this._kick = 0.5; },

    /* where it looks, as one of the resting sheet's glances */
    _gaze(now) {
      let want;
      const tgt = this.lookTarget || (this._pointer && now - this._pointerT < 4000 ? this._pointer : null);
      if (this.eyesCovered) want = 'ahead';
      else if (tgt) {
        const e = this._eyeWorld();
        const dx = (tgt.x - e.x) * this.pos.face, dy = tgt.y - e.y;
        const d = Math.max(260, Math.hypot(dx, dy));
        const tx = dx / d, ty = dy / d;
        want = ty < -0.6 ? 'up' : ty > 0.55 ? 'down' : tx < -0.5 ? 'back' : 'ahead';
      } else {
        if (now > this._wanderT) {
          const r = Math.random();
          this._wander = this._wander !== 'ahead' ? 'ahead' : r < 0.4 ? 'down' : r < 0.65 ? 'up' : r < 0.9 ? 'back' : 'curious';
          this._wanderT = now + (this._wander === 'ahead' ? G.rand(2600, 5200) : G.rand(700, 1400));
        }
        want = this._wander;
      }
      /* a new glance must hold a moment first, so a passing pointer does not flicker the eyes */
      if (want === this.glance) { this._wantG = null; return; }
      if (this._wantG !== want) { this._wantG = want; this._wantT = now; }
      else if (now - this._wantT > 120) { this.glance = want; this._wantG = null; }
    },

    /* the mouth shape for how open the voice has it; a shape holds at least 70 ms */
    _viseme(now) {
      if (now < this._visT) return this._vis;
      const o = this.open;
      let band = 0;
      while (band < OPEN_AT.length && o >= OPEN_AT[band]) band++;
      if (band !== this._band) {
        this._band = band;
        const opts = VISEME[band];
        this._vis = band === 0 && this.mood === 'confusedTalk' ? 7 : opts[Math.floor(Math.random() * opts.length)];
        this._visT = now + 70;
      }
      return this._vis;
    },

    _blinkFrame(now) {
      if (this._blinkT0 == null) return null;
      const e = now - this._blinkT0;
      if (e < 55) return 1;
      if (e < 135) return 2;
      if (e < 195) return 3;
      this._blinkT0 = null;
      return null;
    },

    /* pick this moment's frame */
    _draw(now) {
      const S = G.Sprites;
      const hold = this._faceLook || this._moodLook;
      let sheet = 'rest', f = REST[this.glance] || 0;
      const swimming = this._swimTw && this._swimTw.isActive() && !G.opts.reduced && S.ready('swim');
      if (hold && S.ready(hold[0])) { sheet = hold[0]; f = hold[1]; }
      else if (swimming) { sheet = 'swim'; f = Math.floor(this._swimPh) % 8; }
      else {
        if (this.talking) { sheet = 'talk'; f = this._viseme(now); }
        else if (this._mouthHold != null) { sheet = 'talk'; f = this._mouthHold; }
        /* a blink waits for a closed mouth; stale asks lapse */
        if (this._blinkReq && now - this._blinkReq > 2500) this._blinkReq = 0;
        if (this._blinkReq && !this.eyesCovered && this._mouthHold == null && (sheet === 'rest' || f === 0)) {
          this._blinkReq = 0; this._blinkT0 = now;
        }
        const b = this._blinkFrame(now);
        if (b != null) { sheet = 'rest'; f = b; }
        if (!S.ready(sheet)) { sheet = 'rest'; f = 0; }
      }
      const layer = this.strips[sheet] && sheet !== 'look' ? sheet : 'look';
      const st = this.strips[layer];
      if (layer === 'look') st.use(sheet);
      st.frame(f);
      if (layer !== this._shown) {
        st.hold.style.visibility = 'visible';
        this.strips[this._shown].hold.style.visibility = 'hidden';
        this._shown = layer;
      }
    },

    _eyeWorld() {
      const p = this.pos, L = this.faceBox.L;
      return { x: p.x + ((L[0] + L[2]) / 2 - F.w / 2) * p.s * p.face, y: p.y + ((L[1] + L[3]) / 2 - F.h / 2) * p.s };
    },

    apply() {
      const p = this.pos;
      gsap.set(this.el, { x: p.x - F.w / 2, y: p.y - F.h / 2, scaleX: p.s * p.face, scaleY: p.s });
    },

    /* place instantly or swim along a gentle curve (the tail loop plays on the way) */
    async swimTo(slot, opts) {
      opts = opts || {};
      const to = typeof slot === 'string' ? SLOTS[slot] : slot;
      const from = { x: this.pos.x, y: this.pos.y, s: this.pos.s };
      if (opts.instant) { Object.assign(this.pos, { x: to.x, y: to.y, s: to.s, face: to.face || 1 }); this.apply(); return; }
      const dur = opts.dur || 1.3;
      const dx = to.x - from.x, dy = to.y - from.y;
      const lift = opts.arc == null ? -Math.min(160, Math.hypot(dx, dy) * 0.25) : opts.arc;
      const pr = { u: 0 };
      this.finSpeed(3);
      let lastX = from.x;
      const tw = gsap.to(pr, {
        u: 1, duration: dur, ease: 'power2.inOut',
        onUpdate: () => {
          const u = pr.u;
          const x = from.x + dx * u;
          const y = from.y + dy * u + Math.sin(u * Math.PI) * lift + Math.sin(u * Math.PI * 4) * 10 * (1 - u);
          const s = from.s + (to.s - from.s) * u;
          const vx = x - lastX; lastX = x;
          if (Math.abs(vx) > 0.6 && !opts.keepFace) this.pos.face = vx > 0 ? 1 : -1;
          Object.assign(this.pos, { x, y, s });
          this.apply();
          gsap.set(this.react, { rotation: G.clamp(vx * 0.9, -14, 14) * this.pos.face });
        },
        onComplete: () => {
          this.finSpeed(1);
          this.pos.face = to.face || 1;
          this.apply();
          gsap.to(this.react, { rotation: 0, duration: 0.4, ease: 'power2.out' });
        }
      });
      this._swimTw = tw;
      return G.Flow.anim(tw);
    },

    setMood(m) {
      if (this.mood === m) return;
      this.mood = m;
      this.talking = !!TALKING[m];
      this._band = -1; this._visT = 0;
      this._moodLook = MOOD_LOOK[m] || null;
      this.finSpeed(m === 'celebrating' ? 2.6 : m === 'happy' ? 1.8 : 1);
    },

    /* a tap face (FishActs.face): a whole frame [sheet, i], or a mouth from the talking sheet
       held under sticker eyes; null clears it */
    showFace(o) {
      o = o || {};
      this._faceLook = o.look || null;
      this._mouthHold = o.mouth == null ? null : o.mouth;
      this.eyesCovered = !!o.eyesCovered;
      this._draw(performance.now());
    },

    /* reactions (on the react layer, so they never fight the slot or idle bob) */
    hop() {
      const tl = gsap.timeline();
      tl.to(this.react, { y: -46, scaleX: 0.94, scaleY: 1.07, duration: 0.24, ease: 'power2.out' })
        .to(this.react, { y: 0, scaleX: 1, scaleY: 1, duration: 0.32, ease: 'power2.in' })
        .to(this.react, { scaleX: 1.06, scaleY: 0.95, duration: 0.08 })
        .to(this.react, { scaleX: 1, scaleY: 1, duration: 0.16, ease: 'power2.out' });
      return tl;
    },
    spin() {
      return gsap.timeline()
        .to(this.react, { y: -40, duration: 0.25, ease: 'power2.out' })
        .to(this.react, { rotation: '+=360', duration: 0.7, ease: 'power2.inOut' }, 0.05)
        .to(this.react, { y: 0, duration: 0.3, ease: 'power2.in' }, 0.5)
        .set(this.react, { rotation: 0 });
    },
    wiggle() {
      return gsap.timeline()
        .to(this.react, { rotation: -11, duration: 0.14, ease: 'power2.out' })
        .to(this.react, { rotation: 8, duration: 0.18, ease: 'power2.inOut' })
        .to(this.react, { rotation: -5, duration: 0.16, ease: 'power2.inOut' })
        .to(this.react, { rotation: 0, duration: 0.2, ease: 'power2.out' });
    },
    happy() {
      this.setMood('happy');
      if (Math.random() < 0.45) this.spin(); else this.hop();
      const b = this.headBox();
      if (G.Fx) G.Fx.burst(b.x, b.y - 30, { n: 10, colors: ['#ffe066', '#ffffff', '#7ff5e3'], spread: 120 });
    },
    confused() {
      this.setMood('confused');
      this.wiggle();
      this.think('?');
    },
    celebrate() {
      this.setMood('celebrating');
      const tl = gsap.timeline();
      tl.add(this.spin()).add(this.hop(), '+=0.05').add(this.spin(), '+=0.05');
      return tl;
    },
    think(ch) {
      const host = document.getElementById('mascot-host');
      const b = this.headBox();
      const t = G.h('div', 'think', host, ch);
      gsap.set(t, { left: b.x + 40 * this.pos.face + 'px', top: b.y - 150 * this.pos.s * 2 + 'px', xPercent: -50, yPercent: -50 });
      gsap.fromTo(t, { scale: 0, opacity: 0, y: 20 }, { scale: 1, opacity: 1, y: 0, duration: 0.35, ease: 'back.out(1.8)' });
      gsap.to(t, { y: -18, duration: 0.9, ease: 'sine.inOut', yoyo: true, repeat: 1, delay: 0.35 });
      gsap.to(t, { opacity: 0, scale: 0.6, duration: 0.3, delay: 2.0, onComplete: () => t.remove() });
    },
    /* the middle of the face, in stage px (for sounds' pan and sparkles) */
    headBox() {
      const p = this.pos, h = this.faceBox ? this.faceBox.head : [650, 300];
      return { x: p.x + (h[0] - F.w / 2) * p.s * p.face, y: p.y + (h[1] - F.h / 2) * p.s, s: p.s };
    }
  });
})();
