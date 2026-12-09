/* shell.js — the clam in the bottom-left corner of the lesson.

   It sits on the sand and now and then peeks out (eyes left, right, a happy squint, a bubble).
   When a rule is told, it wiggles, cracks open with a glow, and the rule card flies out of its
   mouth to its place on the board, trailing bubbles; then it snaps shut. When a pearl is won it
   opens and sends the pearl up to the pearl bar. Tap it and it peeks out shyly.

   Shell.deliver(ruleEl) stands in for UI.popIn(ruleEl) and returns a gsap timeline (awaitable).
   Shell.givePearl(i) stands in for HUD.fillPearl(i, from) and resolves when the pearl lands.
   It shows itself on the lesson screen and hides elsewhere. */
(function () {
  'use strict';
  const G = window.G, Flow = G.Flow, S = G.Sprites;
  const reduced = () => G.opts.reduced;
  const screen = () => (G.Game && G.Game.state ? G.Game.state.screen : 'boot');

  /* idle peeks (shellIdle): eyes out, look left, look right, a happy squint, shut, a bubble */
  const PEEK = [[0, 120], [3, 520, 'peek'], [4, 460], [5, 460], [6, 420], [7, 380, 'bubble'], [0, 100]];
  const WIGGLE = [[1, 150], [2, 130], [1, 120], [2, 110], [0, 100]];

  const Shell = (G.Shell = {
    X: 156, Y: 1074, SC: 0.62,     // where it sits (its foot on the sand), and its size
    on: false, busy: false,

    _ensure() {
      if (this.s && this.s.hold.isConnected) return true;
      if (!S.ok || !S.ready('shellIdle') || !S.ready('shellOpen')) return false;
      this.s = S.strip('shellIdle', S.critters(), this.SC, 'shell');
      this.s.el.classList.add('critter-hit');
      this.s.el.addEventListener('pointerdown', () => this.tapped());
      gsap.set(this.s.hold, { x: this.X, y: this.Y + 200, autoAlpha: 0 });
      return true;
    },
    /* the mouth, in stage px (where cards and pearls come out) */
    mouth() {
      const sh = S.sheet('shellOpen');
      return { x: this.X + (205 - sh.ax) * this.SC, y: this.Y + (200 - sh.ay) * this.SC };
    },

    show(tries) {
      if (this.on || reduced()) return;
      if (!this._ensure()) {        // its pictures are still loading: try again shortly
        tries = tries || 0;
        if (S.ok && tries < 30) gsap.delayedCall(0.5, () => { if (screen() === 'game') this.show(tries + 1); });
        return;
      }
      this.on = true;
      this.s.use('shellIdle'); this.s.frame(0);
      gsap.killTweensOf(this.s.hold);
      gsap.timeline()
        .set(this.s.hold, { autoAlpha: 1 })
        .fromTo(this.s.hold, { y: this.Y + 200 }, { y: this.Y, duration: 0.55, ease: 'back.out(1.4)' })
        .call(() => { G.Fx.sand(this.X, this.Y - 14, 12); G.Audio.sandPuff({ x: this.X }); }, null, 0.3);
      this._idleNext();
    },
    hide(instant) {
      if (this._idleT) { this._idleT.kill(); this._idleT = null; }
      if (this.tl) { this.tl.kill(); this.tl = null; }
      this.busy = false;
      if (!this.on) return;
      this.on = false;
      if (!this.s) return;
      gsap.killTweensOf(this.s.hold);
      if (instant) gsap.set(this.s.hold, { autoAlpha: 0, y: this.Y + 200 });
      else gsap.to(this.s.hold, { y: this.Y + 200, duration: 0.35, ease: 'power2.in', onComplete: () => gsap.set(this.s.hold, { autoAlpha: 0 }) });
    },

    /* ---------- idle ---------- */
    _idleNext() {
      if (this._idleT) this._idleT.kill();
      this._idleT = gsap.delayedCall(G.rand(9, 15), () => this._idle());
    },
    _idle() {
      this._idleT = null;
      if (!this.on) return;
      if (this.busy || (G.K && G.K.speaking) || document.hidden) { this._idleNext(); return; }
      this._playIdle(Math.random() < 0.65 ? PEEK : WIGGLE);
    },
    _playIdle(steps) {
      this.busy = true;
      this.s.use('shellIdle');
      const au = { x: this.X };
      this.tl = S.frames(this.s, steps, (c) => {
        if (c === 'peek') G.Audio.shellPeek(au);
        if (c === 'bubble') { G.Fx.bubbles(this.X + 40, this.Y - 120, 2, 8); G.Audio.bubble(1.3, au); }
      }, { onComplete: () => { this.tl = null; this.busy = false; this._idleNext(); } });
    },
    tapped() {
      if (!this.on || this.busy) return;
      G.Audio.unlock();
      if (this._idleT) this._idleT.kill();
      this._playIdle(PEEK);
    },

    /* ---------- opening and closing ---------- */
    _cut() { if (this.tl) { this.tl.kill(); this.tl = null; } if (this._idleT) { this._idleT.kill(); this._idleT = null; } },
    /* wiggle, crack, open (with the glow): a timeline of about 0.5 s */
    _open(tl, at, glow) {
      const s = this.s, m = this.mouth(), au = { x: this.X };
      tl.call(() => { s.use('shellOpen'); s.frame(1); }, null, at)
        .call(() => s.frame(2), null, at + 0.08)
        .call(() => { s.frame(3); G.Audio.shellOpen(au); }, null, at + 0.16)
        .call(() => { s.frame(4); if (glow) G.Fx.sprite('glow', m.x, m.y - 6, { scale: 0.68, alpha: 0.85 }); G.Fx.bubbles(m.x + 30, m.y - 30, 4, 18); }, null, at + 0.27)
        .call(() => s.frame(5), null, at + 0.38)
        .call(() => s.frame(6), null, at + 0.52);
      return tl;
    },
    /* shut with a soft clop, then back to sitting */
    _close(tl, at) {
      const s = this.s;
      tl.call(() => s.frame(7), null, at)
        .call(() => s.frame(4), null, at + 0.09)
        .call(() => s.frame(3), null, at + 0.16)
        .call(() => { s.frame(0); G.Audio.shellClap({ x: this.X }); }, null, at + 0.23)
        .fromTo(s.hold, { scaleY: 0.92, scaleX: 1.05 }, { scaleY: 1, scaleX: 1, duration: 0.3, ease: 'back.out(3)' }, at + 0.23)
        .call(() => { s.use('shellIdle'); s.frame(0); }, null, at + 0.4);
      return tl;
    },

    /* a rule card comes out of its mouth; returns a timeline (or the plain pop-in without a shell) */
    deliver(el) {
      if (!this.on || reduced() || !this.s) return G.UI.popIn(el, 0, { from: 0.6 });
      this._cut();
      this.busy = true;
      const tl = (this.tl = gsap.timeline({ onComplete: () => { this.tl = null; this.busy = false; this._idleNext(); } }));
      this._open(tl, 0, true);
      /* the card: from the mouth to its place, along an arc, growing, turning straight */
      const end = G.Stage.box(el), m = this.mouth();
      const bs = (G.UI.board && el.parentNode === G.UI.board && gsap.getProperty(G.UI.board, 'scaleX')) || 1;   // the camera may have the board zoomed
      const sx = (m.x - end.cx) / bs, sy = (m.y - end.cy) / bs;
      const cx = sx * 0.5, cy = Math.min(sy, 0) - 240;
      const pr = { u: 0 };
      let lastB = 0;
      tl.set(el, { autoAlpha: 1, x: sx, y: sy, scale: 0.12, rotation: -6, transformOrigin: '50% 50%' }, 0.36)
        .to(pr, { u: 1, duration: 0.66, ease: 'power2.out', onUpdate: () => {
          const u = pr.u, a = (1 - u) * (1 - u), b = 2 * u * (1 - u), c = u * u;
          const x = a * sx + b * cx, y = a * sy + b * cy;
          gsap.set(el, { x, y, scale: 0.12 + 0.88 * u, rotation: -6 * (1 - u) });
          if (u - lastB > 0.08 && u < 0.85) { lastB = u; G.Fx.bubbles(end.cx + x * bs, end.cy + (y + 30) * bs, 1, 30); }
        } }, 0.36)
        .to(el, { scale: 1.05, duration: 0.09, ease: 'power1.out' })
        .to(el, { scale: 1, duration: 0.3, ease: 'back.out(3)' })
        .call(() => G.Audio.flip({ x: end.cx }), null, '<');
      this._close(tl, 1.25);
      return tl;
    },

    /* a pearl comes out of the shell and flies to the pearl bar */
    async givePearl(i) {
      if (!this.on || reduced() || !this.s) return G.HUD.fillPearl(i, null);
      this._cut();
      this.busy = true;
      const tl = (this.tl = gsap.timeline());
      this._open(tl, 0, false);
      tl.call(() => G.Fx.sparkle(this.mouth().x, this.mouth().y - 10, { scale: 0.42, ring: false }), null, 0.32);
      await Flow.wait(380);
      const m = this.mouth();
      const fly = G.HUD.fillPearl(i, { x: m.x, y: m.y - 10 });
      this._close(tl, tl.time() + 0.45);
      tl.eventCallback('onComplete', () => { if (this.tl === tl) { this.tl = null; this.busy = false; this._idleNext(); } });
      return fly;
    }
  });

  /* it lives on the lesson screen: up when the lesson shows, away when it doesn't */
  let last = null, upT = null;
  gsap.ticker.add(() => {
    const sc = screen();
    if (sc === last) return;
    last = sc;
    if (upT) { upT.kill(); upT = null; }
    if (sc === 'game') upT = gsap.delayedCall(0.9, () => { upT = null; if (screen() === 'game') Shell.show(); });
    else Shell.hide();
  });
  G.bus.on('halt', () => { if (Shell.tl) { Shell.tl.kill(); Shell.tl = null; } Shell.busy = false; if (Shell.s && Shell.on) { Shell.s.use('shellIdle'); Shell.s.frame(0); gsap.set(Shell.s.hold, { scaleX: 1, scaleY: 1 }); } });
})();
