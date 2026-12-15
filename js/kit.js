/* kit.js — K: the page kit scenes are written with.
   say(key, {on, along, mood}) speaks a line a piece at a time; beats armed with `on`
   land on the word that names them. handOver() ends a page: there is no Next button, the page
   turns by itself a moment after the right answer; autoTurn() holds a page that only shows a step. */
(function () {
  'use strict';
  const G = window.G, T = G.T, M = G.M, P = G.P, Flow = G.Flow;

  const K = (G.K = {
    current: null,
    speaking: false,
    token: 0,
    phrases: {},

    onPhrase(key, phrase, fn) { (this.phrases[key] = this.phrases[key] || []).push({ phrase, fn }); },

    async say(key, o) {
      o = o || {};
      const my = ++this.token;
      /* the fish may want a moment first (a surprised "ooh!") or a look for this line */
      const lead = G.FishActs.beforeSay(key, o);
      if (lead) { await Flow.wait(lead); if (my !== this.token) return; }
      const text = T(key);
      const pieces = G.sentencesOf(text);
      const hooks = o.replay ? [] : (this.phrases[key] || []).slice();
      delete this.phrases[key];
      if (o.on && !o.replay) Object.keys(o.on).forEach((ph) => hooks.push({ phrase: ph, fn: o.on[ph] }));
      hooks.forEach((h) => { h.norm = G.norm(h.phrase); h.fired = false; });
      const pending = [];
      const fire = (h) => {
        if (h.fired) return; h.fired = true;
        try { const r = h.fn(); if (r && typeof r.then === 'function') pending.push(Promise.resolve(r).catch((e) => { if (!G.isCancel(e)) console.error(e); })); }
        catch (e) { if (!G.isCancel(e)) console.error(e); }
      };
      this.current = key;
      this.speaking = true;
      const mood = o.mood || 'talking';
      G.Mascot.setMood(mood === 'happy' ? 'happyTalk' : mood === 'confused' ? 'confusedTalk' : 'talking');
      G.HUD.speaker.classList.add('is-speaking');
      G.Audio.duckFor(true);
      let along = null;
      if (o.along) along = Promise.resolve().then(o.along).catch((e) => { if (!G.isCancel(e)) console.error(e); });
      const timers = [];
      /* a recorded clip for the whole line, when there is one; pieces share its length */
      const clip = G.Voice.hasClip(key) && Flow.speed <= 2.5 ? G.Voice.playClip(key) : null;
      const lens = pieces.map((p) => Math.max(1, p.length)), lenSum = lens.reduce((a, b) => a + b, 0);
      const cum = [0]; lens.forEach((l, i) => cum.push(cum[i] + l));
      let clipTimes;
      try {
        for (let pi = 0; pi < pieces.length; pi++) {
          if (my !== this.token) break;
          const piece = pieces[pi];
          const shown = G.Typer.show(piece);
          const words = shown.words, speech = shown.speech;
          let revealed = -1;
          const revealTo = (i) => {
            if (i <= revealed || my !== this.token) return;
            G.Typer.reveal(i); revealed = i;
            G.Mascot.kick();
            /* whole words only: a beat on "3" waits for the word 3, not the 3 in "3⁄8" */
            const said = ' ' + words.slice(0, i + 1).map((w) => w.norm).join(' ') + ' ';
            hooks.forEach((h) => { if (!h.fired && said.indexOf(' ' + h.norm + ' ') >= 0) fire(h); });
          };
          revealTo(0);
          if (clip) {
            /* on the clip's own clock: each word (and its beats) when the clip reaches it, the
               next piece when the clip reaches that; exact times from VO_TIMINGS when given */
            if (clipTimes === undefined) clipTimes = G.Voice.wordTimes(key, pieces);
            const wt = clipTimes;
            const from = wt ? wt[pi][0] : clip.duration * cum[pi] / lenSum;
            const to = pi < pieces.length - 1 ? (wt ? wt[pi + 1][0] : clip.duration * cum[pi + 1] / lenSum) : Infinity;
            const share = clip.duration * lens[pi] / lenSum;
            const at = (i) => (wt ? wt[pi][i] : from + (words[i].start / Math.max(1, speech.length)) * share * 0.92);
            await Flow.until(new Promise((r) => {
              const tick = () => {
                if (my !== this.token) { r(); return; }
                const ms = clip.time();
                for (let i = revealed + 1; i < words.length && ms >= at(i); i++) revealTo(i);
                if (ms >= to) { r(); return; }
                timers.push(setTimeout(tick, 30));
              };
              tick();
            }));
            timers.splice(0).forEach(clearTimeout);
            revealTo(words.length - 1);
            continue;
          }
          let gotBoundary = false;
          /* no word events from this voice: pace the words by time from when it really began */
          const startTimer = (lag) => {
            const est = G.Voice.estimate(speech) / Flow.speed;
            words.forEach((w, i) => {
              const at = (w.start / Math.max(1, speech.length)) * est * 0.9 - (lag || 0);
              timers.push(setTimeout(() => { if (!gotBoundary) revealTo(i); }, Math.max(0, at)));
            });
          };
          const h = G.Voice.speak(speech, {
            onStart: (paced) => {
              if (paced) startTimer(0);
              else timers.push(setTimeout(() => { if (!gotBoundary) startTimer(220); }, 220));
            },
            onWord: (ci) => { gotBoundary = true; revealTo(G.Typer.wordAt(ci)); }
          });
          await Flow.until(h.done);
          timers.splice(0).forEach(clearTimeout);
          revealTo(words.length - 1);
          if (pi < pieces.length - 1) await Flow.wait(P.SHORT);
        }
        if (clip && my === this.token) await Flow.until(clip.done);
        hooks.forEach((h) => { if (!h.fired) { console.warn('[say] phrase not found:', key, '→', h.phrase); fire(h); } });
        if (pending.length) await Flow.until(Promise.all(pending));
        if (along) await Flow.until(along);
      } finally {
        timers.forEach(clearTimeout);
        if (my === this.token) {
          this.speaking = false;
          G.HUD.speaker.classList.remove('is-speaking');
          G.Audio.duckFor(false);
          if (!o.keepMood) G.Mascot.setMood('idle');
          G.FishActs.afterSay(key);
        }
      }
    },

    replay() {
      if (this.speaking || !this.current) return;
      this.say(this.current, { replay: true }).catch(() => {});
    },

    /* the right answer has been praised: hold the finished board a moment (ms; longer after a rule
       card, so it can be read), then the next page comes on its own, with no Next to press */
    async handOver(ms) { await Flow.wait(ms == null ? P.TURN : ms); },
    async autoTurn(ms) { await Flow.wait(ms || P.AUTO_TURN); },
    wait(ms) { return Flow.wait(ms); },
    anim(tw) { return Flow.anim(tw); },

    async wipeBoard() {
      const board = G.UI.board;
      const kids = Array.from(board.children);
      G.UI.activeKeypad = null;
      G.Pour.hideStream();
      if (kids.length) {
        await Flow.anim(gsap.to(kids, { autoAlpha: 0, scale: 0.9, y: '+=24', duration: M.dur(0.35), ease: 'power2.in', stagger: 0.02 }));
      }
      this.clearBoard();
    },
    clearBoard() {
      const board = G.UI.board;
      G.Tank.live.forEach((t) => { if (board.contains(t.el)) t.destroy(); });
      Array.from(board.children).forEach((k) => { gsap.killTweensOf(k); gsap.killTweensOf(k.querySelectorAll('*')); k.remove(); });
      G.Pour.hideStream();
      G.Cam.reset();
    },

    /* a new section: the fish does a happy spin while a school of little fish passes far behind.
       No section name is shown; the next scene starts as the fish lands. */
    async sectionIntro() {
      const spin = G.Mascot.spin();
      G.Swimmers.school({ y: G.rand(380, 640), sound: true });
      await Flow.anim(spin);
    },

    async praise() {
      G.Audio.fanfare();
      G.Fx.confetti();
      G.Crab.cheer(true);                  // the crab pops up from the sand to dance
      G.FishActs.celebrate();              // a flip with sparkles, then a little dizzy
      await Flow.wait(1200);
    },

    /* the fish reacts first (a hop and a cute "yay!", or a droop and an "aww"), then says the line */
    async right(key, o) {
      const lead = G.FishActs.react('right');
      if (lead) await Flow.wait(lead);
      await this.say(key, Object.assign({ mood: 'happy' }, o || {}));
    },
    async wrong(key, o) {
      const lead = G.FishActs.react('wrong');
      if (lead) await Flow.wait(lead);
      await this.say(key || 'fbNotQuite', Object.assign({ mood: 'confused' }, o || {}));
      G.FishActs.react('encourage');       // then chin up: "mm-hm!"
    },

    /* ask a fraction through keypad + boxes; loops until right (ask once, retry freely) */
    async askFraction(fin, kp, ans, o) {
      o = o || {};
      kp.attach(fin); kp.enable(true); fin.enable(true); fin.setActive('n'); fin.asking(true);
      const nudge = G.UI.Hand.arm(() => (fin.n === '' ? fin.boxes.n : fin.d === '' ? fin.boxes.d : kp.chk), { delay: P.NUDGE });
      let tries = 0;
      try {
        for (;;) {
          if (G.opts.auto) {
            const wrongFirst = G.opts.auto === 'wrong' && tries === 0;
            kp.autoType(wrongFirst ? ans.n + 1 : ans.n, ans.d);
          }
          const v = await kp.waitCheck();
          if (v.n === ans.n && v.d === ans.d) { fin.right(); break; }
          tries++;
          fin.wrong(v.n !== ans.n, v.d !== ans.d);
          await this.wrong(o.wrongKey);
        }
      } finally { nudge.stop(); }
      kp.enable(false);
      return tries;
    },

    /* wait for a tap on one of the tanks */
    waitTap(tanks, o) {
      o = o || {};
      return new Promise((res, rej) => {
        const gen = Flow.gen;
        const cleanup = () => tanks.forEach((t) => t.offTap());
        const rec = Flow._hold({ rej: (e) => { cleanup(); rej(e); } });
        tanks.forEach((t) => t.onTap(() => { cleanup(); Flow._done(rec); gen === Flow.gen ? res(t) : rej(G.CANCEL); }));
        if (G.opts.auto) G.autoDelay(o.autoDelay || 900).then(() => { const t = tanks[o.autoPick || 0]; if (t && t._tap) t._tap.go(); });
      });
    },

    /* a stage point for an element's centre */
    at(el) { return G.UI.center(el); }
  });

  /* ============================================================
     Scene helpers
     ============================================================ */
  G.Scenes = G.Scenes || [];
  const isEl = (o) => o && (o.nodeType === 1 || o instanceof SVGElement);

  Object.assign(K, {
    scene(def) { G.Scenes.push(def); return def; },

    /* open on a clean board */
    async fresh() { if (G.UI.board.children.length) await this.wipeBoard(); else this.clearBoard(); },

    /* a pearl flies from an element / point / widget into slot i */
    pearl(i, from) {
      if (G.Shell.on) return G.Shell.givePearl(i);      // the clam in the corner sends it up
      let p = null;
      if (isEl(from)) p = this.at(from);
      else if (from && isEl(from.el)) p = this.at(from.el);
      else if (from && from.x != null) p = from;
      return G.HUD.fillPearl(i, p);
    },

    /* wait for a click on one of els; auto() picks the index to click in auto mode */
    waitClick(els, auto) {
      if (G.opts.auto && auto) {
        G.autoDelay(900).then(() => { const i = auto(); const b = els[i]; if (b && b.isConnected && !b.disabled) b.click(); });
      }
      return new Promise((res, rej) => {
        const gen = Flow.gen, hs = [];
        const off = () => hs.forEach(([b, f]) => b.removeEventListener('click', f));
        const rec = Flow._hold({ rej: (e) => { off(); rej(e); } });
        els.forEach((b, i) => {
          const f = () => {
            if (b.disabled) return;
            off(); Flow._done(rec);
            G.Audio.tap(); G.bus.emit('touch');
            gen === Flow.gen ? res(i) : rej(G.CANCEL);
          };
          b.addEventListener('click', f); hs.push([b, f]);
        });
      });
    },

    /* a wrong option: shake, red, cross, then struck out and spent */
    spend(el) {
      el.disabled = true;
      G.UI.markWrong(el, { keep: true });
      setTimeout(() => {
        el.classList.remove('is-wrong');
        const b = el.querySelector(':scope > .badge'); if (b) b.remove();
        el.classList.add('is-spent');
      }, 900 / Flow.speed);
    },

    /* one right answer among choice pills; wrong ones are spent, the learner retries */
    async pickRight(ch, o) {
      o = o || {};
      const mid = () => {
        const live = ch.els.filter((b) => !b.classList.contains('is-spent'));
        const a = this.at(live[0]), b = this.at(live[live.length - 1]);
        return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
      };
      const nudge = G.UI.Hand.arm(o.nudgeAt || mid, { delay: P.NUDGE });
      try {
        for (;;) {
          const i = await ch.pick();
          if (ch.items[i].right) { ch.right(i); ch.done(); return i; }
          ch.els[i].disabled = true;
          ch.wrong(i, true);
          await this.wrong(o.wrongKey, o.wrongOpts);
        }
      } finally { nudge.stop(); }
    },

    /* the pointing hand shown AS a line asks for a tap (no "tap" label): call start() from the
       line's `on` beat for the word, then pass it to tapTank / fillTask as `hint`, which keep it
       going until the touch and then stop it. A page change stops it too. */
    hint(getTarget) {
      let h = null, done = false;
      const off = () => { G.bus.off('halt', off); done = true; if (h) { h.stop(); h = null; } };
      G.bus.on('halt', off);
      return {
        start() { if (!done && !h) h = G.UI.Hand.arm(getTarget, { delay: P.NUDGE, first: 350 }); },
        stop: off
      };
    },

    /* wait for a tap on one of the tanks, with the hand shown after a pause (o.hint: already showing) */
    async tapTank(tanks, o) {
      o = o || {};
      let nudge = o.hint;
      if (nudge) nudge.start();
      else nudge = G.UI.Hand.arm(() => (o.nudge ? o.nudge() : tanks[0].el), { delay: o.delay || P.NUDGE });
      try { return await this.waitTap(tanks, o); } finally { nudge.stop(); }
    },

    /* tanks: glide so the visual box's top-left lands at (x, y) at scale s */
    glide(t, x, y, s, dur, ease) {
      s = s == null ? 1 : s;
      const l = t.lipLocal();
      return gsap.to(t.pose, {
        x: x - t.x - l[0] * (1 - s), y: y - t.y - l[1] * (1 - s), s, rot: 0,
        duration: M.dur(dur == null ? 0.8 : dur), ease: ease || 'power2.inOut', onUpdate: () => t.apply()
      });
    },
    placeTank(t, x, y, s) {
      s = s == null ? 1 : s;
      const l = t.lipLocal();
      Object.assign(t.pose, { x: x - t.x - l[0] * (1 - s), y: y - t.y - l[1] * (1 - s), s, rot: 0 });
      t.apply();
    },
    /* fold a scale-1 pose into the tank's base position (so pours start from here) */
    bake(t) {
      t.x += t.pose.x; t.y += t.pose.y;
      t.pose.x = 0; t.pose.y = 0; t.pose.s = 1; t.pose.rot = 0;
      t.el.style.left = t.x + 'px'; t.el.style.top = t.y + 'px';
      t.apply();
    },
    /* a tank rises into view */
    rise(t, delay) { return G.UI.riseIn(t.el || t, delay); },

    /* how a tank the lesson has finished with looks once it has stepped back: smaller, a little
       faded and soft, but its water keeps enough colour to be read at a glance */
    BACK: { s: 0.8, alpha: 0.66, filter: 'saturate(0.9) blur(0.8px)' },

    /* a tank the lesson has finished with steps back: only a little aside, smaller, faded and a
       touch soft, so the eye goes to the tank in front of it. (x, y) is where its visual box's
       top-left lands. o.with: [{ el, x, y }] are things that go back with it (its label), each
       centred on its (x, y). stepFront() brings it forward again. */
    stepBack(t, x, y, o) {
      o = o || {};
      const B = this.BACK, s = o.s || B.s, a = o.alpha == null ? B.alpha : o.alpha, d = o.dur || 0.85;
      const tl = gsap.timeline();
      tl.add(this.glide(t, x, y, s, d), 0)
        .fromTo(t.el, { filter: 'saturate(1) blur(0px)' }, { autoAlpha: a, filter: B.filter, duration: M.dur(d * 0.8), ease: 'power1.inOut' }, d * 0.15);
      (o.with || []).forEach((w) => tl.add(this.shiftTo(w.el, w.x, w.y, w.s || s * 1.05, d, a), 0));
      return tl;
    },
    stepFront(t, x, y, o) {
      o = o || {};
      const d = o.dur || 0.9;
      const tl = gsap.timeline();
      tl.add(this.glide(t, x, y, 1, d), 0)
        .to(t.el, { autoAlpha: 1, filter: 'saturate(1) blur(0px)', duration: M.dur(d * 0.7), ease: 'power1.inOut', clearProps: 'filter' }, 0);
      (o.with || []).forEach((w) => tl.add(this.shiftTo(w.el, w.x, w.y, 1, d, 1), 0));
      return tl;
    },
    /* move an element so its centre lands on (x, y), at scale s (and opacity a, if given) */
    shiftTo(el, x, y, s, dur, a) {
      const c = this.at(el);
      const v = { x: '+=' + (x - c.x), y: '+=' + (y - c.y), scale: s == null ? 1 : s, duration: M.dur(dur == null ? 0.8 : dur), ease: 'power2.inOut' };
      if (a != null) v.autoAlpha = a;
      return gsap.to(el, v);
    },

    /* fraction label under a tank */
    tankLabel(t, n, d, color, o) {
      o = o || {};
      return G.UI.frac(n, d, { color: color || 'navy', size: o.size || 'sm', x: t.cx(), y: o.y || t.y + t.h + (o.dy || 80), hidden: o.hidden !== false });
    },

    /* "line: k⁄n" beside a tank's target line */
    lineLabel(t, k, o) {
      o = o || {};
      const el = G.UI.add('div', 'lnlbl', '<span>' + T('lineWord') + ':</span> ' + G.UI.fracHTML(k, t.parts));
      const y = t.levelY(k);
      if (o.left) { G.UI.place(el, t.x - 20, y, true); gsap.set(el, { xPercent: -100, yPercent: -50 }); }
      else { G.UI.place(el, t.x + t.w + 66, y, true); gsap.set(el, { yPercent: -50 }); }
      gsap.set(el, { autoAlpha: 0 });
      return el;
    },

    /* swap a "?" box (or anything) for a new element in place */
    swap(oldEl, newEl, delay) {
      const tl = gsap.timeline({ delay: delay || 0 });
      if (oldEl) tl.to(oldEl, { autoAlpha: 0, scale: 0.4, duration: M.dur(0.22), ease: 'power2.in' });
      tl.fromTo(newEl, { autoAlpha: 0, scale: 0.3 }, { autoAlpha: 1, scale: 1, duration: M.dur(0.42), ease: 'back.out(1.8)' }, oldEl ? '-=0.05' : 0);
      return tl;
    },

    /* pop a list of elements in, one after another */
    popAll(els, gap, delay) {
      const tl = gsap.timeline({ delay: delay || 0 });
      els.filter(Boolean).forEach((el, i) => tl.add(G.UI.popIn(el), i * (gap == null ? 0.12 : gap)));
      return tl;
    },

    /* a gentle swell on an element (numerator, denominator, label) */
    swell(els, s) {
      return gsap.fromTo(els, { scale: 1 }, { scale: s || 1.3, duration: M.dur(0.22), ease: 'power2.out', yoyo: true, repeat: 1, stagger: 0.12 });
    },

    /* the answer column: the keypad has one place on every page, on the right, its top level with
       the tanks' tops (KP, its top-left corner). A page that only needs a Check button puts it
       where the keypad's own Check sits (CHECK, its centre). Everything else is laid out in the
       work area to the left of it, centred on WORK.cx, and should fill it. */
    KP: { x: 1500, y: 330 },
    CHECK: { x: 1650, y: 700 },
    WORK: { x0: 40, x1: 1450, cx: 745 },

    /* a hidden keypad in its place, ready to pop in (off until a question attaches it). Compact
       (300 × 436), so the tanks stay the biggest things on the board. */
    keypad() {
      const kp = G.UI.keypad(this.KP);
      gsap.set(kp.el, { autoAlpha: 0 });
      kp.enable(false);
      return kp;
    },

    /* a practice tank: tap a part to fill up to it, then Check. Wrong drains it; retry until right. */
    async fillTask(Tk, goal, o) {
      o = o || {};
      const chk = o.check, color = o.color || 'teal';
      let level = 0;
      const setLevel = (k) => {
        const d = Math.abs(k - level), down = k < level;
        level = k;
        Tk.tweenLayers(k ? [{ n: k, c: color }] : [], 0.45, 'power2.out');
        /* gulps that rise in pitch as the tank fills (and sink as it empties) */
        G.Audio.glug(Math.max(1, Math.min(3, d)), { level: k / Tk.parts, down, x: Tk.cx() });
        chk.enable(k > 0);
      };
      Tk.tapFill(setLevel);
      Tk.glow(true);
      /* o.hintNow: the hand shows the tap on a part straight away (in place of a written tip) */
      const nudge = G.UI.Hand.arm(() => (level ? chk.el : Tk.partPoint(2)), { delay: P.NUDGE, first: o.hintNow ? 350 : null });
      let tries = 0;
      try {
        for (;;) {
          if (G.opts.auto) {
            const k = G.opts.auto === 'wrong' && tries === 0 ? goal + 1 : goal;
            G.autoDelay(800)
              .then(() => { if (Tk.el.isConnected) setLevel(k); return G.autoDelay(700); })
              .then(() => { if (chk.el.isConnected) chk.el.click(); });
          }
          await chk.wait();
          if (level === goal) break;
          tries++;
          chk.enable(false);
          G.Audio.wrong({ x: Tk.cx() });
          G.UI.shake(Tk.el);
          gsap.fromTo(Tk.el, { filter: 'drop-shadow(0 0 0px rgba(255,90,95,0))' },
            { filter: 'drop-shadow(0 0 22px rgba(255,90,95,1))', duration: 0.18, yoyo: true, repeat: 3, clearProps: 'filter' });
          G.Audio.drain({ x: Tk.cx(), at: 0.15 });
          await Flow.anim(Tk.tweenLayers([], 0.5));
          level = 0;
          await this.wrong();
        }
      } finally { nudge.stop(); Tk.offTapFill(); }
      Tk.glow(false);
      chk.enable(false);
      G.UI.badge(Tk.el, true);
      G.Audio.right({ x: Tk.cx() });
      const c = this.at(Tk.el);
      G.Fx.sparkle(c.x, c.y - 60, { scale: 0.95 });
      G.Guppy.jump(Tk, color);             // a guppy leaps out of the water for joy
      return tries;
    },

    hide(els) { gsap.set(els, { autoAlpha: 0 }); },
    fade(els, d) { return gsap.to(els, { autoAlpha: 0, duration: M.dur(d || 0.3), ease: 'power2.in' }); }
  });

  /* ============================================================
     Cam: the board's camera. It moves in on part of the board while something is explained
     there, and back out after; the header, the bubble and the fish stay where they are.
     It is for looking only: pours read board positions, so they run with the camera at rest.
     clearBoard() puts it back at rest, so a jump or a wipe never leaves the board zoomed.
     ============================================================ */
  const Cam = (G.Cam = {
    s: 1,
    /* an element's box in board px, wherever the camera is */
    box(el) {
      const b = G.Stage.box(el), bd = G.UI.board;
      const x = gsap.getProperty(bd, 'x') || 0, y = gsap.getProperty(bd, 'y') || 0, s = gsap.getProperty(bd, 'scaleX') || 1;
      return { x0: (b.x - x) / s, y0: (b.y - y) / s, x1: (b.x + b.w - x) / s, y1: (b.y + b.h - y) / s };
    },
    /* move in until els fill the view under the header and bubble, at most `max` times as big */
    frame(els, o) {
      o = o || {};
      const bs = els.map((e) => this.box(e));
      const x0 = Math.min.apply(null, bs.map((b) => b.x0)), x1 = Math.max.apply(null, bs.map((b) => b.x1));
      const y0 = Math.min.apply(null, bs.map((b) => b.y0)), y1 = Math.max.apply(null, bs.map((b) => b.y1));
      const v = o.view || { x0: 90, y0: 272, x1: 1830, y1: 1050 };
      const s = Math.min(o.max || 1.3, (v.x1 - v.x0) / (x1 - x0), (v.y1 - v.y0) / (y1 - y0));
      return this.focus((x0 + x1) / 2, (y0 + y1) / 2, s, { tx: (v.x0 + v.x1) / 2, ty: (v.y0 + v.y1) / 2, dur: o.dur });
    },
    /* bring board point (x, y) to stage point (tx, ty), s times as big */
    focus(x, y, s, o) {
      o = o || {};
      const tx = o.tx == null ? x : o.tx, ty = o.ty == null ? y : o.ty;
      this.s = s;
      return gsap.to(G.UI.board, { x: tx - x * s, y: ty - y * s, scale: s, transformOrigin: '0px 0px',
        duration: M.dur(o.dur || 1.1), ease: o.ease || 'power2.inOut' });
    },
    /* back to the whole board */
    home(o) {
      o = o || {};
      this.s = 1;
      return gsap.to(G.UI.board, { x: 0, y: 0, scale: 1, duration: M.dur(o.dur || 1.0), ease: o.ease || 'power2.inOut',
        onComplete: () => gsap.set(G.UI.board, { clearProps: 'transform' }) });
    },
    reset() {
      const bd = G.UI.board;
      if (!bd) return;
      gsap.killTweensOf(bd);
      gsap.set(bd, { clearProps: 'transform' });
      this.s = 1;
    }
  });
})();
