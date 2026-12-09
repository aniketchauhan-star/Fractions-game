/* ui.js — fx canvas, HUD (header, pearls, narrator + typer), board widgets, hand nudge. */
(function () {
  'use strict';
  const G = window.G, T = G.T, M = G.M, P = G.P, Flow = G.Flow;
  const sfx = () => G.Audio;

  /* ============================================================
     FX canvas: sparks, confetti, droplets, bubbles, the curtain
     ============================================================ */
  const Fx = (G.Fx = {
    parts: [], running: false, q: 1,
    init() {
      this.cv = document.getElementById('fx');
      this.ctx = this.cv.getContext('2d');
      this.resize();
      G.bus.on('resize', () => this.resize());
    },
    resize() {
      this.q = G.clamp(G.Stage.scale * (window.devicePixelRatio || 1), 0.5, 2);
      this.cv.width = Math.round(1920 * this.q);
      this.cv.height = Math.round(1080 * this.q);
    },
    add(p) { this.parts.push(p); if (!this.running) this._run(); return p; },
    _run() {
      this.running = true;
      let last = performance.now();
      const step = (now) => {
        const dt = Math.min(0.05, (now - last) / 1000); last = now;
        this._update(dt); this._draw();
        if (this.parts.length) requestAnimationFrame(step);
        else { this.running = false; this.ctx.setTransform(1, 0, 0, 1, 0, 0); this.ctx.clearRect(0, 0, this.cv.width, this.cv.height); }
      };
      requestAnimationFrame(step);
    },
    _update(dt) {
      const ps = this.parts;
      for (let i = ps.length - 1; i >= 0; i--) {
        const p = ps[i];
        p.t += dt;
        if (p.update) p.update(p, dt);
        else {
          p.vy += (p.g || 0) * dt;
          const dr = Math.pow(p.drag || 1, dt * 60);
          p.vx *= dr; p.vy *= dr;
          p.x += p.vx * dt; p.y += p.vy * dt;
          if (p.spin) p.rot += p.spin * dt;
        }
        if (p.t >= p.life) ps.splice(i, 1);
      }
    },
    _draw() {
      const c = this.ctx, q = this.q;
      c.setTransform(q, 0, 0, q, 0, 0);
      c.clearRect(0, 0, 1920, 1080);
      this.parts.forEach((p) => { c.save(); p.draw(c, p); c.restore(); });
    },
    star(c, r) {
      c.beginPath();
      for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? r * 0.45 : r; c.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); }
      c.closePath();
    },
    burst(x, y, o) {
      o = o || {};
      const n = o.n || 14, colors = o.colors || ['#ffe066', '#ffffff', '#7ff5e3', '#ffb3c7'];
      const spread = o.spread || 220;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2 + G.rand(-0.2, 0.2), sp = G.rand(0.45, 1) * spread * 2.2;
        this.add({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, g: 300, drag: 0.9, t: 0, life: G.rand(0.55, 0.85), r: G.rand(7, 13), rot: G.rand(0, 6), spin: G.rand(-6, 6), col: G.pick(colors),
          draw(c, p) { const k = 1 - p.t / p.life; c.globalAlpha = Math.min(1, k * 1.6); c.translate(p.x, p.y); c.rotate(p.rot); c.fillStyle = p.col; Fx.star(c, p.r * (0.6 + 0.4 * k)); c.fill(); } });
      }
      if (o.ring !== false) this.ring(x, y, o.ringR || 90, o.ringCol || 'rgba(255,255,255,0.95)');
    },
    ring(x, y, R, col) {
      this.add({ x, y, t: 0, life: 0.5, update() {}, draw(c, p) { const k = p.t / p.life; c.globalAlpha = 1 - k; c.strokeStyle = col; c.lineWidth = 8 * (1 - k) + 1; c.beginPath(); c.arc(p.x, p.y, R * (0.3 + k), 0, 6.283); c.stroke(); } });
    },
    droplets(x, y, col, n) {
      for (let i = 0; i < (n || 3); i++) {
        this.add({ x: x + G.rand(-6, 6), y, vx: G.rand(-160, 160), vy: G.rand(-340, -140), g: 1500, t: 0, life: G.rand(0.3, 0.5), r: G.rand(3, 7), col,
          draw(c, p) { c.globalAlpha = 0.9 * (1 - p.t / p.life); c.fillStyle = p.col; c.beginPath(); c.arc(p.x, p.y, p.r, 0, 6.283); c.fill(); c.fillStyle = 'rgba(255,255,255,.7)'; c.beginPath(); c.arc(p.x - p.r * 0.3, p.y - p.r * 0.3, p.r * 0.35, 0, 6.283); c.fill(); } });
      }
    },
    bubbles(x, y, n, spread) {
      for (let i = 0; i < (n || 8); i++) {
        this.add({ x: x + G.rand(-1, 1) * (spread || 40), y: y + G.rand(-10, 10), vx: G.rand(-30, 30), vy: G.rand(-260, -120), g: -60, drag: 0.99, t: 0, life: G.rand(0.8, 1.4), r: G.rand(5, 14), ph: Math.random() * 6,
          draw(c, p) { const k = p.t / p.life; c.globalAlpha = (1 - k) * 0.9; c.translate(p.x + Math.sin(p.ph + p.t * 9) * 5, p.y); Fx.bubbleShape(c, p.r); } });
      }
    },
    bubbleShape(c, r) {
      const g = c.createRadialGradient(-r * 0.3, -r * 0.35, r * 0.05, 0, 0, r);
      g.addColorStop(0, 'rgba(255,255,255,0.95)'); g.addColorStop(0.25, 'rgba(255,255,255,0.25)'); g.addColorStop(0.75, 'rgba(190,240,255,0.18)'); g.addColorStop(1, 'rgba(255,255,255,0.75)');
      c.fillStyle = g; c.beginPath(); c.arc(0, 0, r, 0, 6.283); c.fill();
    },
    trail(x, y, col) {
      this.add({ x, y, vx: G.rand(-30, 30), vy: G.rand(-30, 30), g: 0, t: 0, life: 0.45, r: G.rand(4, 8), col: col || '#fff7c2',
        draw(c, p) { c.globalAlpha = 1 - p.t / p.life; c.translate(p.x, p.y); c.fillStyle = p.col; Fx.star(c, p.r); c.fill(); } });
    },
    confetti(o) {
      o = o || {};
      const cols = ['#ff5a7a', '#ffd23a', '#3fd2ff', '#7cf25a', '#b57bff', '#ff9a3a', '#ffffff', '#21e3c1'];
      const n = o.n || 170;
      for (let i = 0; i < n; i++) {
        const fromLeft = i % 2 === 0;
        const cannon = o.cannons !== false && i < n * 0.6;
        const x = cannon ? (fromLeft ? -20 : 1940) : G.rand(0, 1920);
        const y = cannon ? G.rand(760, 1000) : G.rand(-300, -20);
        const a = cannon ? (fromLeft ? G.rand(-1.35, -0.75) : Math.PI - G.rand(-1.35, -0.75)) : Math.PI / 2;
        const sp = cannon ? G.rand(900, 1500) : G.rand(60, 160);
        this.add({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, g: 900, drag: 0.975, t: 0, life: G.rand(2.6, 3.8),
          w: G.rand(10, 18), h: G.rand(6, 10), rot: G.rand(0, 6), spin: G.rand(-10, 10), ph: Math.random() * 6, col: G.pick(cols), shape: Math.random() < 0.25 ? 'c' : Math.random() < 0.15 ? 's' : 'r',
          update(p, dt) {
            p.vy += p.g * dt; const dr = Math.pow(p.drag, dt * 60); p.vx *= dr; p.vy *= dr;
            if (p.vy > 240) p.vy = 240;
            p.x += (p.vx + Math.sin(p.ph + p.t * 6) * 60) * dt; p.y += p.vy * dt; p.rot += p.spin * dt;
          },
          draw(c, p) {
            c.globalAlpha = Math.min(1, (p.life - p.t) * 2);
            c.translate(p.x, p.y); c.rotate(p.rot);
            c.fillStyle = p.col;
            if (p.shape === 'c') { c.beginPath(); c.arc(0, 0, p.h * 0.6, 0, 6.283); c.fill(); }
            else if (p.shape === 's') { Fx.star(c, p.w * 0.7); c.fill(); }
            else { c.scale(1, Math.cos(p.t * 9 + p.ph)); c.fillRect(-p.w / 2, -p.h / 2, p.w, p.h); }
          } });
      }
      this.bubbles(960, 1000, 18, 700);
      if (this.oceanPieces) this.oceanPieces({ n: Math.round(n * 0.27) });   // shells, starfish, pearls (js/sprites.js)
    },
    /* a rising curtain of foam and bubbles; resolves when the screen is covered */
    curtain() {
      return new Promise((resolve) => {
        const H = 1900;
        const edge = []; for (let i = 0; i < 26; i++) edge.push({ x: i * 80 + G.rand(-20, 20), r: G.rand(60, 120), o: G.rand(-30, 30) });
        const edgeB = []; for (let i = 0; i < 26; i++) edgeB.push({ x: i * 80 + G.rand(-20, 20), r: G.rand(60, 120), o: G.rand(-30, 30) });
        const dots = []; for (let i = 0; i < 70; i++) dots.push({ x: G.rand(0, 1920), y: G.rand(80, H - 80), r: G.rand(10, 46) });
        let fired = false;
        const dur = 1.25 / Math.max(1, Flow.speed * 0.5);
        this.add({ t: 0, life: dur, top: 1180,
          update(p) { const u = p.t / p.life; const e = u < 0.5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2; p.top = 1180 - e * (1180 + H + 200);
            if (!fired && p.top < -60) { fired = true; resolve(); } },
          draw(c, p) {
            const top = p.top;
            const g = c.createLinearGradient(0, top, 0, top + H);
            g.addColorStop(0, '#c8f6ff'); g.addColorStop(0.12, '#6fdcfb'); g.addColorStop(0.5, '#1fb0ec'); g.addColorStop(0.88, '#6fdcfb'); g.addColorStop(1, '#c8f6ff');
            c.fillStyle = g;
            c.fillRect(0, top, 1920, H);
            c.fillStyle = '#c8f6ff';
            edge.forEach((b) => { c.beginPath(); c.arc(b.x, top + b.o, b.r, 0, 6.283); c.fill(); });
            edgeB.forEach((b) => { c.beginPath(); c.arc(b.x, top + H + b.o, b.r, 0, 6.283); c.fill(); });
            dots.forEach((d) => { c.save(); c.translate(d.x, top + d.y); c.globalAlpha = 0.8; Fx.bubbleShape(c, d.r); c.restore(); });
          } });
        setTimeout(() => { if (!fired) { fired = true; resolve(); } }, dur * 1000 + 200);
      });
    }
  });

  /* ============================================================
     HUD
     ============================================================ */
  const HUD = (G.HUD = {
    init() {
      this.pearlBox = document.getElementById('pearls');
      this.narr = document.getElementById('narrator');
      /* no speaker icon: the bubble itself plays the line again when tapped */
      this.speaker = this.narr;
      this.narr.setAttribute('aria-label', T('hearAgain'));
      const again = () => { sfx().tap(); G.bus.emit('replay'); };
      this.narr.addEventListener('click', again);
      this.narr.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.stopPropagation(); again(); } });
      gsap.set([this.pearlBox, this.narr], { autoAlpha: 0 });
      this.pearlN = 0; this.pearlsFilled = 0;
      /* the row under the bubble (pearls, music/sound) keeps a fixed gap below it,
         so a longer line that grows the bubble pushes the row down instead of covering it */
      this.stage = document.getElementById('stage');
      const fitRow = () => {
        const v = Math.round(this.narr.offsetTop + this.narr.offsetHeight + 17) + 'px';
        if (this.stage.style.getPropertyValue('--hud-row') !== v) this.stage.style.setProperty('--hud-row', v);
      };
      if (window.ResizeObserver) new ResizeObserver(fitRow).observe(this.narr);
      fitRow();
    },
    /* in the lesson the music/sound buttons sit in the row under the bubble; elsewhere at the top */
    dock(on) { this.stage.classList.toggle('hud-on', !!on); },
    async enter() {
      this.dock(true);
      /* the bubble drops in at the top */
      return gsap.fromTo(this.narr, { autoAlpha: 0, y: -30, scaleX: 0.85 }, { autoAlpha: 1, y: 0, scaleX: 1, duration: M.dur(0.5), ease: 'back.out(1.4)' });
    },
    pearls(n, filled) {
      filled = filled || 0;
      this.pearlN = n; this.pearlsFilled = filled;
      if (!n) { gsap.to(this.pearlBox, { autoAlpha: 0, scale: 0.7, duration: M.dur(0.3) }); return; }
      this.pearlBox.innerHTML = '';
      this.pearlEls = [];
      for (let i = 0; i < n; i++) {
        const p = G.h('div', 'pearl', this.pearlBox);
        const f = G.h('div', 'fill', p);
        if (i < filled) gsap.set(f, { scale: 1 });
        this.pearlEls.push(p);
      }
      this.pearlBox.setAttribute('aria-label', filled + ' / ' + n);
      gsap.fromTo(this.pearlBox, { autoAlpha: 0, scale: 0.6 }, { autoAlpha: 1, scale: 1, duration: M.dur(0.45), ease: 'back.out(1.6)' });
      gsap.fromTo(this.pearlEls, { scale: 0 }, { scale: 1, duration: M.dur(0.3), ease: 'back.out(2)', stagger: 0.06, delay: 0.15 });
    },
    /* the same row, now showing `filled` pearls (Back/Next inside a section): no pop-in, a pearl still flying is dropped */
    setPearls(filled) {
      if (this._fly) { this._fly.kill(); this._fly = null; }
      this.pearlsFilled = filled;
      (this.pearlEls || []).forEach((p, i) => {
        const f = p.querySelector('.fill');
        gsap.killTweensOf(f);
        gsap.to(f, { scale: i < filled ? 1 : 0, duration: M.dur(0.25), ease: i < filled ? 'back.out(2)' : 'power2.in' });
      });
      this.pearlBox.setAttribute('aria-label', filled + ' / ' + this.pearlN);
    },
    /* a pearl flies from a stage point into slot i */
    async fillPearl(i, from) {
      if (!this.pearlEls || !this.pearlEls[i]) return;
      const slot = this.pearlEls[i];
      const b = G.Stage.box(slot);
      const host = document.getElementById('stage');
      const fly = G.h('div', 'pearl', host);
      const ff = G.h('div', 'fill', fly);
      gsap.set(ff, { scale: 1 });
      Object.assign(fly.style, { position: 'absolute', left: '0px', top: '0px', zIndex: 58 });
      const sx = from ? from.x : 960, sy = from ? from.y : 600;
      const cx = (sx + b.cx) / 2 + 80, cy = Math.min(sy, b.cy) - 220;
      const pr = { u: 0 };
      gsap.set(fly, { x: sx - 27, y: sy - 27, scale: 0.2 });
      sfx().sparkle(0, { x: sx });
      const tw = (this._fly = gsap.timeline())
        .to(fly, { scale: 1.5, duration: M.dur(0.25), ease: 'back.out(2)' })
        .to(pr, { u: 1, duration: M.dur(0.85), ease: 'power2.inOut', onUpdate: () => {
          const u = pr.u, a = (1 - u) * (1 - u), bb = 2 * u * (1 - u), cc = u * u;
          const x = a * sx + bb * cx + cc * b.cx, y = a * sy + bb * cy + cc * b.cy;
          gsap.set(fly, { x: x - 27, y: y - 27, scale: 1.5 - 0.5 * u });
          if (Math.random() < 0.8) Fx.trail(x + G.rand(-10, 10), y + G.rand(-10, 10));
        } })
        .add(() => {
          fly.remove();
          gsap.fromTo(slot.querySelector('.fill'), { scale: 0 }, { scale: 1, duration: M.dur(0.45), ease: 'back.out(2.2)' });
          Fx.burst(b.cx, b.cy, { n: 10, spread: 110, ringR: 60 });
          sfx().pearl(i, { x: b.cx });          // each pearl of a set rings a step higher
        });
      this.pearlsFilled = Math.max(this.pearlsFilled, i + 1);
      this.pearlBox.setAttribute('aria-label', this.pearlsFilled + ' / ' + this.pearlN);
      return Flow.anim(tw);
    }
  });

  /* ============================================================
     Typer: the narrator line, one piece at a time, word by word
     ============================================================ */
  const Typer = (G.Typer = {
    init() { this.el = document.getElementById('narr-text'); this.words = []; },
    clear() { this.el.innerHTML = ''; this.words = []; },
    /* render a display word (fractions stood up) */
    _wordHTML(w) {
      const m = w.match(G.FRAC_RE);
      const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
      if (m) return esc(m[1]) + '<span class="frac"><span>' + m[2] + '</span><span class="bar"></span><span>' + m[3] + '</span></span>' + esc(m[4]);
      return esc(w);
    },
    show(piece) {
      this.clear();
      const toks = G.wordsOf(piece);
      let speech = '', shown = '';
      const words = [];
      toks.forEach((tok, i) => {
        /* a {braced} word is heard but not written (or written as its stand-in) */
        const t = G.splitWord(tok), w = t.said;
        const sp = G.speechWord(w);
        const start = speech.length;
        speech += (i ? ' ' : '') + sp;
        const el = G.h('span', 'w', null, this._wordHTML(t.shown));
        /* no space before a word with nothing written, or one that is only its full stop */
        if (shown && t.shown && !/^[.,!?;:]/.test(t.shown)) { this.el.appendChild(document.createTextNode(' ')); shown += ' '; }
        shown += t.shown;
        this.el.appendChild(el);
        words.push({ el, w, start: start + (i ? 1 : 0), norm: G.norm(w) });
      });
      this.el.classList.toggle('small', shown.length > 56);
      this.words = words;
      this.shown = -1;
      return { words, speech };
    },
    reveal(i) {
      for (let k = this.shown + 1; k <= i && k < this.words.length; k++) this.words[k].el.classList.add('on');
      this.shown = Math.max(this.shown, Math.min(i, this.words.length - 1));
    },
    revealAll() { this.reveal(this.words.length - 1); },
    /* index of the word containing speech char c */
    wordAt(c) {
      let idx = 0;
      for (let i = 0; i < this.words.length; i++) if (this.words[i].start <= c) idx = i;
      return idx;
    }
  });

  /* ============================================================
     Board widgets
     ============================================================ */
  const UI = (G.UI = {
    init() {
      this.board = document.getElementById('board');
      this.game = document.getElementById('game');
      this.stage = document.getElementById('stage');
      /* overlay svg for pour streams */
      this.fxsvg = G.s('svg', { width: 1920, height: 1080, viewBox: '0 0 1920 1080', style: 'position:absolute;left:0;top:0;pointer-events:none;overflow:visible;z-index:30' });
      this.game.appendChild(this.fxsvg);
      document.addEventListener('keydown', (e) => this._key(e));
    },
    /* place: centre at (x, y) unless corner:true */
    place(el, x, y, corner) {
      el.style.left = x + 'px'; el.style.top = y + 'px';
      if (!corner) gsap.set(el, { xPercent: -50, yPercent: -50 });
      return el;
    },
    add(tag, cls, html) { return G.h(tag, cls, this.board, html); },
    popIn(el, delay, o) {
      o = o || {};
      return gsap.fromTo(el, { scale: o.from == null ? 0.3 : o.from, autoAlpha: 0, y: o.y || 0 }, { scale: 1, autoAlpha: 1, y: 0, duration: M.dur(o.dur || 0.42), ease: o.ease || 'back.out(1.7)', delay: delay || 0 });
    },
    riseIn(el, delay) {
      return gsap.fromTo(el, { y: 70, autoAlpha: 0 }, { y: 0, autoAlpha: 1, duration: M.dur(0.55), ease: 'back.out(1.3)', delay: delay || 0 });
    },
    fadeOut(el, d) { return gsap.to(el, { autoAlpha: 0, scale: 0.85, duration: M.dur(d || 0.3), ease: 'power2.in', onComplete: () => el.remove() }); },
    pulse(el, s) { return gsap.fromTo(el, { scale: 1 }, { scale: s || 1.14, duration: M.dur(0.18), ease: 'power2.out', yoyo: true, repeat: 1 }); },
    breathe(el, on) {
      if (el._breathe) { el._breathe.kill(); el._breathe = null; gsap.set(el, { scale: 1 }); }
      if (on) { el._breathe = gsap.to(el, { scale: 1.07, duration: 0.7, ease: 'sine.inOut', yoyo: true, repeat: -1 }); el._breathe.__motionEndless = true; }
    },
    shake(el) {
      return gsap.timeline().to(el, { x: -16, duration: 0.06 }).to(el, { x: 14, duration: 0.07 }).to(el, { x: -10, duration: 0.07 }).to(el, { x: 7, duration: 0.07 }).to(el, { x: 0, duration: 0.08 });
    },
    center(el) { const b = G.Stage.box(el); return { x: b.cx, y: b.cy }; },
    badge(el, ok) {
      const old = el.querySelector(':scope > .badge'); if (old) old.remove();
      /* right: a green tick on its own (no circle, no white); wrong: the red cross badge */
      const b = G.h('span', 'badge ' + (ok ? 'ok' : 'no'), el, ok
        ? '<svg viewBox="0 0 40 40"><g fill="none" stroke-linecap="round" stroke-linejoin="round">'
          + '<path d="M8 21l8.5 8.5L33 11" stroke="#0e7a4a" stroke-width="10.5"/>'
          + '<path d="M8 21l8.5 8.5L33 11" stroke="#22b573" stroke-width="5.5"/></g></svg>'
        : '<svg viewBox="0 0 32 32"><path d="M9 9l14 14M23 9L9 23" fill="none" stroke="#fff" stroke-width="5" stroke-linecap="round"/></svg>');
      if (ok) { b.style.right = '-26px'; b.style.top = '-30px'; } else { b.style.right = '-20px'; b.style.top = '-20px'; }
      gsap.fromTo(b, { scale: 0, rotation: -40 }, { scale: 1, rotation: 0, duration: M.dur(0.35), ease: 'back.out(2.2)' });
      return b;
    },
    markRight(el, opts) {
      opts = opts || {};
      el.classList.remove('is-wrong'); el.classList.add('is-right');
      if (opts.badge !== false) this.badge(el, true);
      this.pulse(el, 1.1);
      const c = this.center(el);
      Fx.sparkle(c.x, c.y, { scale: 0.75 });
      if (opts.sound !== false) sfx().right({ x: c.x });
    },
    markWrong(el, opts) {
      opts = opts || {};
      el.classList.add('is-wrong');
      const b = opts.badge === false ? null : this.badge(el, false);
      this.shake(el);
      sfx().wrong({ el });
      setTimeout(() => {
        if (opts.keep) return;
        el.classList.remove('is-wrong');
        if (b) gsap.to(b, { scale: 0, duration: 0.2, onComplete: () => b.remove() });
      }, (opts.hold || 1100) / Flow.speed);
    },

    /* ---------- fractions ---------- */
    frac(n, d, o) {
      o = o || {};
      const el = G.h('div', 'bfrac c-' + (o.color || 'navy') + (o.size ? ' ' + o.size : ''), o.parent || this.board);
      const nEl = G.olText(G.h('span', 'n', el), String(n));
      G.h('span', 'bar', el);
      const dEl = G.h('span', 'd', el);
      if (d === null) dEl.innerHTML = '<span class="blankd"></span>'; else G.olText(dEl, String(d));
      if (o.x != null) this.place(el, o.x, o.y);
      if (o.hidden) gsap.set(el, { autoAlpha: 0 });
      return {
        el, nEl, dEl,
        setN(v) { G.olText(nEl, String(v)); },
        setD(v) { if (v === null) { dEl.classList.remove('ol'); dEl.removeAttribute('data-t'); dEl.innerHTML = '<span class="blankd"></span>'; } else G.olText(dEl, String(v)); },
        color(c) { el.className = el.className.replace(/\bc-\w+/, 'c-' + c); }
      };
    },
    op(sym, o) {
      o = o || {};
      const el = G.olText(G.h('div', 'op' + (o.size ? ' ' + o.size : ''), o.parent || this.board), sym);
      if (o.x != null) this.place(el, o.x, o.y);
      if (o.hidden) gsap.set(el, { autoAlpha: 0 });
      return el;
    },
    qbox(o) {
      o = o || {};
      const el = G.h('div', 'qbox' + (o.cls ? ' ' + o.cls : ''), o.parent || this.board, '?');
      if (o.x != null) this.place(el, o.x, o.y);
      if (o.hidden) gsap.set(el, { autoAlpha: 0 });
      return el;
    },
    hlBox(x, y, w, h) {
      const el = G.h('div', 'hl-box', this.board);
      Object.assign(el.style, { left: x + 'px', top: y + 'px', width: w + 'px', height: h + 'px' });
      return el;
    },

    /* ---------- fraction input (two boxes) ---------- */
    fin(o) {
      o = o || {};
      const el = G.h('div', 'fin', o.parent || this.board);
      const nB = G.h('button', 'fbox', el); nB.type = 'button'; nB.setAttribute('aria-label', T('numeratorBox'));
      G.h('div', 'fbar', el);
      const dB = G.h('button', 'fbox', el); dB.type = 'button'; dB.setAttribute('aria-label', T('denominatorBox'));
      if (o.x != null) this.place(el, o.x, o.y);
      const f = {
        el, boxes: { n: nB, d: dB }, n: '', d: '', active: 'n', enabled: true, onChange: null,
        setActive(k) {
          this.active = k;
          nB.classList.toggle('is-active', this.enabled && k === 'n');
          dB.classList.toggle('is-active', this.enabled && k === 'd');
        },
        render() { nB.textContent = this.n; dB.textContent = this.d; if (this.onChange) this.onChange(); },
        type(ch) {
          if (!this.enabled) return;
          const k = this.active, b = this.boxes[k];
          /* typing into a box just marked wrong replaces its value */
          if (b.classList.contains('is-wrong')) { b.classList.remove('is-wrong'); this[k] = ''; }
          if (this[k].length >= 2) { UI.shake(b); return; }
          this[k] = this[k] + ch; this.render();
          gsap.fromTo(b, { scale: 1.12 }, { scale: 1, duration: 0.2, ease: 'power2.out' });
        },
        back() {
          if (!this.enabled) return;
          if (this[this.active] === '' && this.active === 'd') { this.setActive('n'); }
          this.boxes[this.active].classList.remove('is-wrong');
          this[this.active] = this[this.active].slice(0, -1); this.render();
        },
        filled() { return this.n !== '' && this.d !== ''; },
        enable(on) { this.enabled = on; el.classList.toggle('is-done', !on); this.setActive(this.active); },
        asking(on) { el.classList.toggle('is-asking', on); },
        right() {
          this.enable(false); this.asking(false);
          [nB, dB].forEach((b) => { b.classList.remove('is-wrong'); b.classList.add('is-right'); });
          UI.badge(el, true);
          UI.pulse(el, 1.08);
          const c = UI.center(el); Fx.sparkle(c.x, c.y, { scale: 0.75 });
          sfx().right({ x: c.x });
        },
        wrong(nBad, dBad) {
          const bad = [];
          if (nBad) bad.push(nB); if (dBad) bad.push(dB);
          bad.forEach((b) => b.classList.add('is-wrong'));
          UI.shake(el); sfx().wrong({ el });
          this.setActive(nBad ? 'n' : 'd');
          /* a moment later the wrong part clears, unless the learner has already typed over it */
          setTimeout(() => {
            let reset = false;
            if (nBad && nB.classList.contains('is-wrong')) { this.n = ''; reset = true; }
            if (dBad && dB.classList.contains('is-wrong')) { this.d = ''; reset = true; }
            bad.forEach((b) => b.classList.remove('is-wrong'));
            if (reset) this.render();
          }, 1100 / Flow.speed);
        },
        fill(n, d) { this.n = String(n); this.d = String(d); this.render(); }
      };
      nB.addEventListener('click', () => { if (f.enabled) { sfx().tap(); f.setActive('n'); } });
      dB.addEventListener('click', () => { if (f.enabled) { sfx().tap(); f.setActive('d'); } });
      f.setActive('n');
      return f;
    },

    /* ---------- keypad ---------- */
    keypad(o) {
      o = o || {};
      const el = G.h('div', 'keypad', o.parent || this.board);
      const keys = {};
      ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'back', '0'].forEach((k) => {
        const b = G.h('button', 'kp-key', el);
        b.type = 'button';
        if (k === 'back') { b.innerHTML = '<svg viewBox="0 0 52 52"><path d="M19 12h22a5 5 0 015 5v18a5 5 0 01-5 5H19L6 26z" fill="none" stroke="#15306a" stroke-width="4.5" stroke-linejoin="round"/><path d="M24 20l12 12M36 20L24 32" stroke="#15306a" stroke-width="4.5" stroke-linecap="round"/></svg>'; b.setAttribute('aria-label', T('backspace')); }
        else b.textContent = k;
        keys[k] = b;
        b.addEventListener('click', () => kp.press(k));
      });
      G.h('div', '', el);
      const chk = G.h('button', 'kp-check', el);
      chk.type = 'button';
      chk.innerHTML = '<span class="ol" data-t="' + T('check') + '">' + T('check') + '</span><svg viewBox="0 0 42 42"><path d="M9 22l8 8L33 12" fill="none" stroke="#fff" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/></svg>';
      chk.setAttribute('aria-label', T('check'));
      if (o.x != null) this.place(el, o.x, o.y, true);
      const kp = {
        el, keys, chk, fin: null, on: true, _waiter: null,
        attach(fin) {
          this.fin = fin; fin.onChange = () => this.sync(); this.sync();
          UI.activeKeypad = this;
        },
        enable(on) { this.on = on; el.classList.toggle('is-off', !on); this.sync(); if (on) UI.activeKeypad = this; },
        sync() { chk.disabled = !(this.on && this.fin && this.fin.filled()); },
        press(k) {
          if (!this.on || !this.fin || !this.fin.enabled) return;
          const b = keys[k]; if (b) { b.classList.add('is-press'); setTimeout(() => b.classList.remove('is-press'), 110); }
          sfx().key();
          G.bus.emit('touch');
          if (k === 'back') this.fin.back(); else this.fin.type(k);
        },
        check() {
          if (!this.on || !this.fin) return;
          G.bus.emit('touch');
          if (!this.fin.filled()) {
            const k = this.fin.n === '' ? 'n' : 'd';
            this.fin.setActive(k); UI.shake(this.fin.boxes[k]); sfx().tap();
            return;
          }
          sfx().tap();
          if (this._waiter) { const w = this._waiter; this._waiter = null; w({ n: +this.fin.n, d: +this.fin.d }); }
        },
        waitCheck() { return Flow.until(new Promise((r) => { this._waiter = r; })); },
        /* testing: type an answer with real presses */
        async autoType(n, d) {
          await G.autoDelay(500);
          for (const [k, v] of [['n', n], ['d', d]]) {
            this.fin.setActive(k);
            for (let g = 0; g < 4 && this.fin[k] !== '' && this.on && this.fin.enabled; g++) { this.press('back'); await G.autoDelay(90); }
            for (const ch of String(v)) { this.press(ch); await G.autoDelay(180); }
            await G.autoDelay(150);
          }
          await G.autoDelay(100);
          this.check();
        }
      };
      chk.addEventListener('click', () => kp.check());
      kp.sync();
      return kp;
    },
    _key(e) {
      const kp = this.activeKeypad;
      if (kp && kp.on && kp.fin && kp.fin.enabled && document.body.contains(kp.el)) {
        if (/^[0-9]$/.test(e.key)) { kp.press(e.key); e.preventDefault(); return; }
        if (e.key === 'Backspace') { kp.press('back'); e.preventDefault(); return; }
        if (e.key === 'Enter') { kp.check(); e.preventDefault(); return; }
        if (e.key === 'ArrowDown' || e.key === 'ArrowUp' || e.key === 'Tab') {
          if (e.key === 'Tab' && !document.activeElement.classList.contains('fbox')) return;
          kp.fin.setActive(kp.fin.active === 'n' ? 'd' : 'n'); e.preventDefault();
        }
      }
    },

    /* standalone Check button */
    checkBtn(o) {
      const b = G.h('button', 'kp-check check-solo', o.parent || this.board);
      b.type = 'button';
      b.innerHTML = '<span class="ol" data-t="' + T('check') + '">' + T('check') + '</span><svg viewBox="0 0 42 42"><path d="M9 22l8 8L33 12" fill="none" stroke="#fff" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/></svg>';
      b.setAttribute('aria-label', T('check'));
      this.place(b, o.x, o.y);
      b.disabled = true;
      return {
        el: b,
        enable(on) { b.disabled = !on; },
        wait() { return Flow.once(b, 'click').then(() => { sfx().tap(); G.bus.emit('touch'); }); }
      };
    },

    /* ---------- choices ---------- */
    choices(items, o) {
      o = o || {};
      const kind = o.kind || 'frac';
      const w = o.w || (kind === 'word' ? 260 : 170), gap = o.gap || 56;
      const total = items.length * w + (items.length - 1) * gap;
      let x = (o.cx || 960) - total / 2 + w / 2;
      const els = items.map((it, i) => {
        const b = G.h('button', 'choice' + (kind === 'word' ? ' word' : ''), o.parent || this.board, it.html);
        b.type = 'button';
        b.setAttribute('aria-label', it.aria || b.textContent);
        if (o.w) b.style.minWidth = w + 'px';
        this.place(b, x, o.y);
        x += w + gap;
        gsap.set(b, { autoAlpha: 0 });
        return b;
      });
      const ch = {
        els, items, triedWrong: false,
        show(delay) { return gsap.fromTo(els, { autoAlpha: 0, scale: 0.4, y: 30 }, { autoAlpha: 1, scale: 1, y: 0, duration: M.dur(0.42), ease: 'back.out(1.7)', stagger: 0.09, delay: delay || 0 }); },
        pick() {
          const live = els.filter((b) => !b.classList.contains('is-spent') && !b.classList.contains('is-done'));
          if (G.opts.auto) {
            const wrongs = items.map((it, i) => (!it.right && live.includes(els[i]) ? i : -1)).filter((i) => i >= 0);
            const rights = items.map((it, i) => (it.right && live.includes(els[i]) && !els[i].classList.contains('is-right') ? i : -1)).filter((i) => i >= 0);
            const choice = G.opts.auto === 'wrong' && !this.triedWrong && wrongs.length ? wrongs[0] : rights[0];
            this.triedWrong = true;
            G.autoDelay(900).then(() => els[choice] && els[choice].click());
          }
          return new Promise((res, rej) => {
            const gen = Flow.gen;
            const handlers = [];
            const done = (i) => { handlers.forEach(([b, f]) => b.removeEventListener('click', f)); Flow._done(rec); gen === Flow.gen ? res(i) : rej(G.CANCEL); };
            const rec = Flow._hold({ rej: (e) => { handlers.forEach(([b, f]) => b.removeEventListener('click', f)); rej(e); } });
            live.forEach((b) => { const i = els.indexOf(b); const f = () => { sfx().tap(); G.bus.emit('touch'); done(i); }; b.addEventListener('click', f); handlers.push([b, f]); });
          });
        },
        right(i) { UI.markRight(els[i]); els[i].classList.add('is-done'); },
        wrong(i, spend) {
          UI.markWrong(els[i], { keep: spend });
          if (spend) setTimeout(() => { els[i].classList.remove('is-wrong'); const bd = els[i].querySelector('.badge'); if (bd) bd.remove(); els[i].classList.add('is-spent'); }, 900 / Flow.speed);
        },
        done() { els.forEach((b) => b.classList.add('is-done')); }
      };
      return ch;
    },
    fracHTML(n, d) { return '<span class="frac"><span>' + n + '</span><span class="bar"></span><span>' + d + '</span></span>'; },

    /* ---------- a glass of water marked in equal parts (warm-up) ----------
       o: parts, shaded (parts of water), x, y (centre), w, h, color */
    bar(o) {
      const parts = o.parts, w = o.w, h = o.h, x = o.x - w / 2, y = o.y - h / 2;
      const t = new G.Tank({ parts, w, h, x, y, layers: [{ n: o.shaded, c: o.color || 'teal' }], parent: o.parent || this.board });
      t.el.classList.add('glass');
      t.el.setAttribute('aria-label', T('ariaGlass').replace('{n}', o.shaded).replace('{d}', parts));
      return {
        el: t.el, tank: t, w, h, x, y,
        /* centre of part i (0 = the bottom part) */
        partCenter(i) { return t.partPoint(i + 1); },
        /* the glass rises in; its water sloshes as it lands */
        drawIn() {
          return gsap.timeline()
            .fromTo(t.el, { autoAlpha: 0, y: 70 }, { autoAlpha: 1, y: 0, duration: M.dur(0.55), ease: 'back.out(1.3)' })
            .add(() => { t.agit = 1.2; sfx().bubbles(4, { x: o.x }); }, M.dur(0.34));
        },
        /* the filled parts light up one by one, bottom first */
        pulseShaded() { t.agit = Math.max(t.agit, 0.6); return t.rippleParts(o.shaded); },
        /* the glass glows and every part lights up */
        glowAll() {
          t.glow(true);
          return gsap.timeline().add(t.rippleParts(parts), 0.1).add(() => t.glow(false), 1.5);
        }
      };
    },

    /* ---------- labels ---------- */
    tag(key, o) {
      const el = G.h('div', 'tag ' + (o.color || 'green'), o.parent || this.board, T(key));
      this.place(el, o.x, o.y);
      gsap.set(el, { autoAlpha: 0 });
      return el;
    },
    /* a teaching label hung beside a brace's point (x, y): the word (numerator, denominator),
       the number it stands for, and what that number counts. Written in the game's outlined
       lettering with no box, flush against the brace: side -1 hangs it to the left, 1 to the
       right. Everything starts hidden; showTerm() and showValue() bring it in on their words. */
    callout(o) {
      const side = o.side < 0 ? -1 : 1;
      const el = G.h('div', 'callout ' + (o.kind || 'num') + (side < 0 ? ' l' : ' r') + (o.arrow ? ' pointer' : ''), o.parent || this.board);
      /* with arrow: true an arrow points back at (x, y), beside the words; the number and the
         meaning are optional */
      let arw = o.arrow && side > 0 ? this._arrow(el, side) : null;
      const box = o.arrow ? G.h('div', 'co-text', el) : el;
      const term = G.olText(G.h('div', 'co-term', box), o.term);
      const val = o.value == null ? null : G.olText(G.h('div', 'co-val', box), String(o.value));
      const cap = o.cap ? G.olText(G.h('div', 'co-cap', box), o.cap) : null;
      if (o.arrow && side < 0) arw = this._arrow(el, side);
      el.style.left = (o.x + side * (o.gap == null ? 16 : o.gap)) + 'px';
      el.style.top = o.y + 'px';
      gsap.set(el, { xPercent: side < 0 ? -100 : 0, yPercent: -50 });
      gsap.set([arw, term, val, cap].filter(Boolean), { autoAlpha: 0 });
      return {
        el, arw, term, val, cap,
        /* the word (and its arrow) slides out from the brace's point */
        showTerm() {
          return gsap.fromTo([arw, term].filter(Boolean), { autoAlpha: 0, x: -side * 34, scale: 0.75 },
            { autoAlpha: 1, x: 0, scale: 1, duration: M.dur(0.45), ease: 'back.out(1.5)', transformOrigin: side < 0 ? '100% 50%' : '0% 50%' });
        },
        /* its number lands, then what that number counts */
        showValue() {
          const tl = gsap.timeline();
          if (val) tl.fromTo(val, { autoAlpha: 0, scale: 0.25 }, { autoAlpha: 1, scale: 1, duration: M.dur(0.45), ease: 'back.out(2)', transformOrigin: side < 0 ? '100% 50%' : '0% 50%' });
          if (cap) tl.fromTo(cap, { autoAlpha: 0, y: -12 }, { autoAlpha: 1, y: 0, duration: M.dur(0.35), ease: 'power2.out' }, val ? '-=0.12' : 0);
          return tl;
        }
      };
    },
    /* a chunky arrow in the label's colours, pointing back at what it labels */
    _arrow(parent, side) {
      const s = G.s('svg', { class: 'co-arw', viewBox: '0 0 48 36', 'aria-hidden': 'true' }, parent);
      G.s('path', { d: 'M5 18L21 4v8h22v12H21v8z', transform: side < 0 ? 'translate(48 0) scale(-1 1)' : null }, s);
      return s;
    },
    /* a label beside what it names (a box, a glass), with an arrow pointing back at it: the word
       in its colour and, under it, what it means. A "word: meaning" line is split at the colon,
       so the storyboard's wording stays as written. Hidden as a whole: popIn() brings it in. */
    pointer(key, o) {
      const parts = T(key).split(/:\s*/);
      const c = this.callout({ side: o.side || 1, x: o.x, y: o.y, gap: o.gap == null ? 0 : o.gap, kind: o.kind || 'num',
        term: parts[0], cap: parts[1] || null, arrow: true, parent: o.parent });
      gsap.set([c.arw, c.term, c.cap].filter(Boolean), { autoAlpha: 1 });
      /* it grows out of its arrow's tip, from the thing it names */
      gsap.set(c.el, { autoAlpha: 0, transformOrigin: (o.side || 1) < 0 ? '100% 50%' : '0% 50%' });
      c.el.setAttribute('role', 'note');
      return c.el;
    },
    rule(key, o) {
      const el = G.h('div', 'rule', o.parent || this.board);
      el.innerHTML = '<svg class="ico" viewBox="0 0 64 64"><circle cx="32" cy="32" r="28" fill="#ffd23a" stroke="#fff" stroke-width="4"/><path d="M32 16v4M32 44v4M16 32h4M44 32h4" stroke="#7a4a00" stroke-width="4" stroke-linecap="round"/><path d="M26 34a7 7 0 1112 0c-2 2-3 4-3 6h-6c0-2-1-4-3-6z" fill="#fff8d6" stroke="#7a4a00" stroke-width="3"/></svg>' + G.T(key);
      this.place(el, o.x, o.y);
      gsap.set(el, { autoAlpha: 0 });
      return el;
    },
    label(text, o) {
      const el = G.h('div', 'tlabel', o.parent || this.board, text);
      this.place(el, o.x, o.y);
      return el;
    },
    /* the game's one pointing hand (assets/img/hand.webp): white hand, yellow outline,
       tap ring drawn round the fingertip */
    handImg(cls) {
      return '<img' + (cls ? ' class="' + cls + '"' : '') + ' src="assets/img/hand.webp" alt="" draggable="false">';
    },

    /* ---------- Next (hand-over) ---------- */
    async next() {
      const b = G.h('button', 'btn-next', this.game);
      b.type = 'button';
      b.setAttribute('aria-label', T('next'));
      /* a round, glossy yellow button made in CSS (no image), a white play arrow on it */
      b.innerHTML = '<span class="nb-ico" aria-hidden="true"></span><span class="ring"></span>';
      const ring = b.querySelector('.ring');
      gsap.fromTo(b, { scale: 0, rotation: -90 }, { scale: 1, rotation: 0, duration: M.dur(0.5), ease: 'back.out(1.8)' });
      const pulse = gsap.timeline({ repeat: -1, delay: 0.6 });
      pulse.fromTo(ring, { scale: 1, opacity: 0.9 }, { scale: 1.45, opacity: 0, duration: 1.1, ease: 'power2.out' })
        .to(b, { scale: 1.08, duration: 0.25, yoyo: true, repeat: 1, ease: 'sine.inOut' }, 0);
      pulse.__motionEndless = true;
      try { b.focus({ preventScroll: true }); } catch (e) { /* noop */ }
      const nudge = UI.Hand.arm(() => b, { delay: 6500 });
      if (G.opts.auto) G.autoDelay(700).then(() => b.isConnected && b.click());
      try {
        await Flow.once(b, 'click');
      } finally {
        nudge.stop(); pulse.kill();
      }
      sfx().next();
      G.bus.emit('touch');
      gsap.to(b, { scale: 0, rotation: 90, duration: M.dur(0.3), ease: 'power2.in', onComplete: () => b.remove() });
    }
  });

  /* ============================================================
     The pointing hand: shows the gesture after a pause, stops on touch
     ============================================================ */
  UI.Hand = {
    el: null,
    /* fingertip (the centre of the image's tap ring) inside the 132 x 186 .hand box;
       hand.webp is 254 x 358 with the ring centred at (95.5, 95.5) */
    HX: 50, HY: 50,
    _ensure() {
      if (this.el) return;
      const host = document.getElementById('stage');
      this.el = G.h('div', 'hand', host, UI.handImg());
      this.ringEl = G.h('div', 'tap-ring', host);
      gsap.set(this.el, { autoAlpha: 0 });
      const stop = () => G.bus.emit('touch');
      host.addEventListener('pointerdown', stop, true);
    },
    _target(t) {
      if (!t) return null;
      if (t.nodeType === 1 || t instanceof SVGElement) { if (!t.isConnected) return null; const b = G.Stage.box(t); return { x: b.cx, y: b.cy }; }
      return t;
    },
    arm(getTarget, o) {
      o = o || {};
      this._ensure();
      const self = this, HX = this.HX, HY = this.HY;
      let timer = null, tl = null, alive = true;
      const delay = (o.delay || P.NUDGE) / Math.max(1, Flow.speed * 0.5);
      const hide = () => { if (tl) { tl.kill(); tl = null; } gsap.to(self.el, { autoAlpha: 0, duration: 0.2 }); gsap.set(self.ringEl, { opacity: 0 }); };
      const play = () => {
        if (!alive || G.opts.reduced) return;
        const raw = getTarget();
        if (raw && raw.from) {
          const a = self._target(raw.from), b = self._target(raw.to);
          if (!a || !b) { schedule(); return; }
          tl = gsap.timeline({ onComplete: () => { hide(); schedule(1.5); } });
          tl.set(self.el, { x: a.x - HX + 30, y: a.y - HY + 40, autoAlpha: 0, scale: 1, rotation: 0 })
            .to(self.el, { autoAlpha: 1, x: a.x - HX, y: a.y - HY, duration: 0.35, ease: 'power2.out' })
            .to(self.el, { scale: 0.9, duration: 0.15 })
            .to(self.el, { x: b.x - HX, y: b.y - HY, duration: 1.0, ease: 'power2.inOut' })
            .to(self.el, { scale: 1, duration: 0.15 })
            .to(self.el, { autoAlpha: 0, duration: 0.3 }, '+=0.3')
            .set(self.el, { x: a.x - HX, y: a.y - HY })
            .to(self.el, { autoAlpha: 1, duration: 0.2 })
            .to(self.el, { scale: 0.9, duration: 0.15 })
            .to(self.el, { x: b.x - HX, y: b.y - HY, duration: 1.0, ease: 'power2.inOut' })
            .to(self.el, { scale: 1, duration: 0.15 });
          return;
        }
        const p = self._target(raw);
        if (!p) { schedule(); return; }
        tl = gsap.timeline({ onComplete: () => { hide(); schedule(1.6); } });
        tl.set(self.el, { x: p.x - HX + 60, y: p.y - HY + 70, autoAlpha: 0, scale: 1, rotation: -8 })
          .to(self.el, { autoAlpha: 1, x: p.x - HX + 14, y: p.y - HY + 18, rotation: 0, duration: 0.45, ease: 'power2.out' });
        for (let i = 0; i < 3; i++) {
          tl.to(self.el, { x: p.x - HX, y: p.y - HY, scale: 0.92, duration: 0.16, ease: 'power2.in' })
            .add(() => { gsap.set(self.ringEl, { left: p.x + 'px', top: p.y + 'px' }); gsap.fromTo(self.ringEl, { scale: 0.3, opacity: 1 }, { scale: 1.4, opacity: 0, duration: 0.5, ease: 'power2.out' }); })
            .to(self.el, { x: p.x - HX + 14, y: p.y - HY + 18, scale: 1, duration: 0.24, ease: 'power2.out' })
            .to({}, { duration: 0.25 });
        }
        tl.to(self.el, { autoAlpha: 0, duration: 0.3 });
      };
      const schedule = (mul) => { clearTimeout(timer); if (alive) timer = setTimeout(play, delay * (mul || 1)); };
      const onTouch = () => { hide(); schedule(1.3); };
      G.bus.on('touch', onTouch);
      G.bus.emit('await', true);            // the game waits on the learner (the fish may think, then doze off)
      /* o.first: the first showing comes after this many ms (a hint shown as the line asks) */
      if (o.first != null) { timer = setTimeout(play, Math.max(0, o.first) / Math.max(1, Flow.speed * 0.5)); }
      else schedule();
      return {
        stop() { if (!alive) return; alive = false; clearTimeout(timer); hide(); G.bus.off('touch', onTouch); G.bus.emit('await', false); },
        poke() { onTouch(); }
      };
    }
  };
})();
