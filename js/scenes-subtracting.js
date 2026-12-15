/* scenes-subtracting.js — Subtracting · Worked example (storyboard p42–52),
   Subtracting · Practice (p53–64) and the Wrap-up (p65). */
(function () {
  'use strict';
  const G = window.G, K = G.K, UI = G.UI, T = G.T, M = G.M, P = G.P, Flow = G.Flow;
  const Tank = G.Tank, Pour = G.Pour;
  const sfx = () => G.Audio;
  const alive = (t) => !!(t && t.el && t.el.isConnected);
  const pop = (el, d) => UI.popIn(el, d || 0);
  const burstAt = (el, n) => { const c = K.at(el); G.Fx.burst(c.x, c.y, { n: n || 12, spread: 150 }); };

  /* worked-example tanks: the same big glasses as in Adding, filling the work area to the left of
     the keypad's place (K.KP) */
  const SW = 300, SH = 480, STOP = 330;
  const SLY = STOP + SH + 80;                      // 890: fraction labels under the tanks
  const SFY = STOP + SH + 115;                     // 925: answer boxes under a tank
  const SRC = { x: 340 }, SRCC = SRC.x + SW / 2;   // the 10⁄11 tank, centre x 490
  const RCV = { x: 830 }, RCVC = RCV.x + SW / 2;   // the tank the water goes into, centre x 980
  /* what was taken out steps back: only a little further right, smaller, faded and a touch soft */
  const RBS = 0.8, RBASE = STOP + SH - 30;
  const RB = { x: 940, y: RBASE - SH * RBS }, RBC = RB.x + SW * RBS / 2;    // centre x 1060
  const X2 = { a: 140, b: 590, c: 1040 };          // s2 line-up: 10⁄11 − 4⁄11 = 6⁄11
  const cx2 = (k) => X2[k] + SW / 2;               // 290 · 740 · 1190
  const S = {};                                    // the worked example's board

  /* a label to the right of a point, an arrow pointing back at it: outlined lettering, no panel */
  function sideTag(key, color, p) {
    return UI.pointer(key, { x: p.x - 14, y: p.y, kind: color === 'green' ? 'num' : 'den' });
  }

  /* one part per tap: between taps the tank waits just beside the receiver, not inside it */
  async function pourStep(src, dst, first, scale) {
    const mouth = Pour.mouthPose(src, dst, 1);
    if (!first) await K.anim(gsap.to(src.pose, { x: mouth.x, y: mouth.y, duration: M.dur(0.28), ease: 'power2.out', onUpdate: () => src.apply() }));
    await Pour.run(src, dst, 1, { stay: true, skipTravel: !first, scale });
    const aside = dst.g.x0 + 24 + (src.w - src.lipLocal()[0]) * scale + 18;
    await K.anim(gsap.to(src.pose, { x: mouth.x - aside, y: mouth.y - 12, duration: M.dur(0.3), ease: 'power2.inOut', onUpdate: () => src.apply() }));
  }

  /* ============================================================
     s1 · Take 4⁄11 out of 10⁄11, one part at a time (p42–47)
     ============================================================ */
  K.scene({ id: 's1', sec: 'subW', async run() {
    await K.fresh();
    const src = new Tank({ parts: 11, w: SW, h: SH, x: SRC.x, y: STOP, layers: [{ n: 10, c: 'teal' }], hidden: true });
    const lbl = UI.frac(10, 11, { color: 'teal', size: 'sm', x: SRCC, y: SLY, hidden: true });
    const recv = new Tank({ parts: 11, w: SW, h: SH, x: RCV.x, y: STOP, layers: [], hidden: true });
    recv.ghost(true);
    Object.assign(S, { src, recv, lbl, lbl4: null, kp: null, fin: null });

    await K.say('s1Intro', { on: {
      '10/11 tank': () => gsap.timeline().add(K.rise(src)).add(pop(lbl.el), 0.25),
      'water out': () => gsap.fromTo(recv.el, { autoAlpha: 0, y: 30 }, { autoAlpha: 1, y: 0, duration: M.dur(0.5), ease: 'power2.out' })
    } });

    /* 4⁄11 is heard, not written in the bubble: it shows in the tank it is going into. On the
       word, the empty tank firms up, its bottom 4 parts light faintly one by one and 4⁄11 comes
       in under it. The hand (not a written "tap") shows the tap on "tap the tank". */
    const lbl4 = UI.frac(4, 11, { color: 'coral', size: 'sm', x: RCVC, y: SLY, hidden: true });
    S.lbl4 = lbl4;
    const hint = K.hint(() => src.el);
    await K.say('s1Tap', { on: {
      '4/11': () => { recv.ghost(false); return gsap.timeline().add(recv.markParts(4, 'coral'), 0.15).add(pop(lbl4.el), 0.75); },
      'tap the tank': () => { src.glow(true); hint.start(); }
    } });
    for (let k = 0; k < 4; k++) {
      await K.tapTank([src], { autoDelay: 600, hint: k === 0 ? hint : null });
      await pourStep(src, recv, k === 0, 0.72);
      if (k === 0) await K.say('s1Keep');
    }
    src.glow(false);
    recv.setMemory(null);                          // the water now fills the 4 marked parts
    await Pour.home(src);

    await K.say('s1Out', { on: { '4/11': () => { recv.pulseWater(); return K.swell(lbl4.el, 1.2); } } });

    /* what was taken out steps back with its label (a little to the right, smaller, faded), so
       the eye stays on the question: what is left in the first tank */
    const fin = UI.fin({ x: SRCC, y: SFY }); K.hide(fin.el);
    const kp = K.keypad();
    Object.assign(S, { kp, fin });
    await K.say('s1Ask', { on: { left: () => gsap.timeline()
      .add(K.stepBack(recv, RB.x, RB.y, { s: RBS, with: [{ el: lbl4.el, x: RBC, y: RBASE + 64 }] }), 0)
      .add(K.fade(lbl.el), 0)
      .add(() => src.glow(true), 0.3) } });
    await K.anim(gsap.timeline().add(pop(fin.el)).add(pop(kp.el), 0.1));
    await K.askFraction(fin, kp, { n: 6, d: 11 });
    src.glow(false);
    await K.right('s1Right', { on: { '6 of the 11': () => src.rippleParts(6) } });
    await K.handOver();
  } });

  /* ============================================================
     s2 · Write it as a subtraction (p48–52)
     ============================================================ */
  async function ensureS1() {
    if (alive(S.src) && alive(S.recv)) return;
    await K.fresh();
    S.src = new Tank({ parts: 11, w: SW, h: SH, x: SRC.x, y: STOP, layers: [{ n: 6, c: 'teal' }] });
    S.recv = new Tank({ parts: 11, w: SW, h: SH, x: RCV.x, y: STOP, layers: [{ n: 4, c: 'teal' }] });
    K.placeTank(S.recv, RB.x, RB.y, RBS);
    gsap.set(S.recv.el, { opacity: K.BACK.alpha, filter: K.BACK.filter });   // as K.stepBack leaves it
    S.lbl = UI.frac(10, 11, { color: 'teal', size: 'sm', x: SRCC, y: SLY, hidden: true });
    S.lbl4 = UI.frac(4, 11, { color: 'coral', size: 'sm', x: RBC, y: RBASE + 64 });
    gsap.set(S.lbl4.el, { scale: RBS * 1.05, opacity: K.BACK.alpha });
    S.kp = null; S.fin = null;
  }
  K.scene({ id: 's2', sec: 'subW', async run() {
    await ensureS1();
    const { src, recv } = S;
    const away = [S.lbl4.el];
    if (S.kp) away.push(S.kp.el);
    if (S.fin) away.push(S.fin.el);
    await K.anim(K.fade(away));

    const hl = UI.hlBox(SRCC - 80, SLY - 80, 160, 160); K.hide(hl);
    const rewind = async () => {
      await Pour.rewind([{ tank: src, to: [{ n: 10, c: 'teal' }] }, { tank: recv, to: [] }], 1.0);
      recv.ghost(true);
      await K.anim(pop(S.lbl.el));
    };
    await K.say('s2Intro', { on: {
      'what just happened': rewind,
      subtraction: () => UI.popIn(hl, 0, { from: 0.92 })
    } });
    await K.say('s2Start', { on: { '10/11': () => { src.pulseWater(); return K.swell(S.lbl.el, 1.2); } } });

    /* make room: the tank slides left, the empty receiver leaves */
    await K.anim(gsap.timeline()
      .add(K.fade([hl, recv.el]), 0)
      .add(K.glide(src, X2.a, STOP, 1, 0.8), 0.1)
      .add(K.shiftTo(S.lbl.el, cx2('a'), SLY, 1, 0.8), 0.1));
    K.bake(src);

    /* the line-up 10⁄11 − 4⁄11 = 6⁄11: each operator in the middle of the gap between two glasses */
    const mid = STOP + SH / 2, g1 = (X2.a + SW + X2.b) / 2, g2 = (X2.b + SW + X2.c) / 2;
    const t2 = new Tank({ parts: 11, w: SW, h: SH, x: X2.b, y: STOP, layers: [{ n: 4, c: 'teal' }], hidden: true });
    const minusT = UI.op('−', { x: g1, y: mid, hidden: true });
    const minusL = UI.op('−', { size: 'sm', x: g1, y: SLY, hidden: true });
    const l4 = UI.frac(4, 11, { color: 'coral', size: 'sm', x: cx2('b'), y: SLY, hidden: true });
    await K.say('s2Took', { on: { '4/11': () => gsap.timeline()
      .add(src.tweenLayers([{ n: 6, c: 'teal' }, { n: 4, c: 'teal', faded: true }], 0.5), 0)
      .add(K.rise(t2), 0.35)
      .add(K.popAll([minusT, minusL, l4.el], 0.1), 0.55) } });

    const t3 = new Tank({ parts: 11, w: SW, h: SH, x: X2.c, y: STOP, layers: [{ n: 6, c: 'teal' }], hidden: true });
    const eqT = UI.op('=', { x: g2, y: mid, hidden: true });
    const eqL = UI.op('=', { size: 'sm', x: g2, y: SLY, hidden: true });
    const res = UI.frac('10 − 4', null, { color: 'navy', size: 'sm', x: cx2('c'), y: SLY, hidden: true });
    await K.say('s2Leaves', { on: {
      leaves: () => gsap.timeline().add(pop(eqT)).add(K.rise(t3), 0.1).add(pop(eqL), 0.3),
      '10 - 4': () => pop(res.el),
      '11 parts': () => t3.showNumbers(),
      'stays 11': () => { res.setD(11); sfx().pop(); return K.swell(res.dEl, 1.35); }
    } });

    const eq2 = UI.op('=', { size: 'sm', x: cx2('c') + 140, y: SLY, hidden: true });
    const r6 = UI.frac(6, 11, { color: 'green', size: 'sm', x: cx2('c') + 235, y: SLY, hidden: true });
    r6.el.classList.add('is-boxed');
    /* the rule is said, not put up on a card: the subtraction on the board is what it describes */
    await K.say('s2Rule', { on: {
      '10/11': () => K.swell(S.lbl.el, 1.2),
      '4/11': () => K.swell(l4.el, 1.2),
      '6/11': () => {
        t3.hideNumbers();
        return gsap.timeline().add(pop(eq2)).add(pop(r6.el), 0.15).add(() => { sfx().right(); burstAt(r6.el); }, 0.35);
      },
      numerators: () => K.swell([S.lbl.nEl, l4.nEl, r6.nEl], 1.25),
      'keep the denominator': () => K.swell([S.lbl.dEl, l4.dEl, r6.dEl], 1.25)
    } });
    await K.handOver();
  } });

  /* ============================================================
     sp1 · Start with 7⁄8, take out 4⁄8: show what's left (p53–54)
     ============================================================ */
  K.scene({ id: 'sp1', sec: 'subP', pearl: 0, async run() {
    await K.fresh();
    /* big glasses across the work area, all standing on one line (y 810); the one to fill is the
       biggest. Check sits in the answer column, where the keypad's Check is on other pages. */
    const LY = 880;
    const s1 = new Tank({ parts: 8, w: 210, h: 450, x: 235, y: 360, layers: [{ n: 7, c: 'teal' }], hidden: true });
    const s2 = new Tank({ parts: 8, w: 210, h: 450, x: 575, y: 360, layers: [{ n: 4, c: 'teal' }], hidden: true });
    const Tk = new Tank({ parts: 8, w: 290, h: 520, x: 965, y: 290, layers: [], hidden: true });
    const l1 = UI.frac(7, 8, { color: 'teal', size: 'sm', x: 340, y: LY, hidden: true });
    const mi = UI.op('−', { size: 'sm', x: 510, y: LY, hidden: true });
    const l2 = UI.frac(4, 8, { color: 'coral', size: 'sm', x: 680, y: LY, hidden: true });
    const eq = UI.op('=', { size: 'sm', x: 895, y: LY, hidden: true });
    const q = UI.qbox({ x: 1110, y: LY, hidden: true });
    const chk = UI.checkBtn(K.CHECK); K.hide(chk.el);

    await K.say('sp1Ask', { on: {
      '7/8': () => gsap.timeline().add(K.rise(s1)).add(pop(l1.el), 0.2),
      '4/8': () => gsap.timeline().add(pop(mi)).add(K.rise(s2), 0.1).add(pop(l2.el), 0.3),
      'whats left': () => gsap.timeline().add(pop(eq)).add(K.rise(Tk), 0.1).add(pop(q), 0.3)
    } });
    await K.anim(pop(chk.el));
    await K.fillTask(Tk, 3, { check: chk, hintNow: true });   // the hand shows the tap on a part
    const r = UI.frac(3, 8, { color: 'green', size: 'sm', x: 1110, y: LY, hidden: true });
    await K.right('sp1Right', { on: {
      '7 - 4': () => K.swell([l1.nEl, l2.nEl], 1.3),
      '3/8': () => K.swap(q, r.el)
    } });
    await K.pearl(0, Tk.el);
    await K.handOver();
  } });

  /* ============================================================
     sp2 · What is 8⁄9 − 3⁄9? (p55–56)
     ============================================================ */
  K.scene({ id: 'sp2', sec: 'subP', pearl: 1, async run() {
    await K.fresh();
    const Y = 560;
    const X = (i) => K.WORK.cx + (i - 2) * 140;    // the subtraction, centred in the work area
    const f1 = UI.frac(8, 9, { color: 'teal', size: 'big', x: X(0), y: Y, hidden: true });
    const mi = UI.op('−', { size: 'big', x: X(1), y: Y, hidden: true });
    const f2 = UI.frac(3, 9, { color: 'coral', size: 'big', x: X(2), y: Y, hidden: true });
    const eq = UI.op('=', { size: 'big', x: X(3), y: Y, hidden: true });
    const fin = UI.fin({ x: X(4), y: Y }); K.hide(fin.el);
    const kp = K.keypad();

    await K.say('sp2Ask', { on: { '8/9': () => pop(f1.el), '3/9': () => K.popAll([mi, f2.el], 0.12) } });
    await K.anim(gsap.timeline().add(K.popAll([eq, fin.el], 0.12)).add(pop(kp.el), 0.2));
    await K.askFraction(fin, kp, { n: 5, d: 9 });
    await K.right('sp2Right', { on: {
      '8 - 3': () => K.swell([f1.nEl, f2.nEl], 1.25),
      '5/9': () => UI.pulse(fin.el, 1.1)
    } });
    await K.pearl(1, fin.el);
    await K.handOver();
  } });

  /* ============================================================
     sp3 · Pour out water until it reaches the line (p57–58)
     ============================================================ */
  K.scene({ id: 'sp3', sec: 'subP', pearl: 2, async run() {
    await K.fresh();
    const src = new Tank({ parts: 10, w: 270, h: 480, x: 300, y: 330, layers: [{ n: 9, c: 'teal' }], hidden: true });
    src.setLine(3); gsap.set(src.lineG, { opacity: 0 });
    const ll = K.lineLabel(src, 3);
    const recv = new Tank({ parts: 10, w: 270, h: 480, x: 820, y: 330, layers: [], hidden: true });
    const tag = sideTag('takenAway', 'lav', { x: recv.x + recv.w + 22, y: recv.y + recv.h * 0.7 });
    const EY = 915, C = src.x + src.w / 2;         // the subtraction under the first glass (centre 435)
    const f1 = UI.frac(9, 10, { color: 'teal', size: 'sm', x: C - 100, y: EY, hidden: true });
    const mi = UI.op('−', { size: 'sm', x: C, y: EY, hidden: true });
    const fin = UI.fin({ x: C + 105, y: EY }); K.hide(fin.el);
    fin.enable(false);
    const eq = UI.op('=', { size: 'sm', x: C + 215, y: EY, hidden: true });
    const f2 = UI.frac(3, 10, { color: 'navy', size: 'sm', x: C + 310, y: EY, hidden: true });
    const kp = K.keypad();

    await K.say('sp3Ask', { on: {
      '9/10': () => gsap.timeline().add(K.rise(src)).add(pop(f1.el), 0.25),
      'pour out': () => gsap.timeline().add(K.rise(recv)).add(pop(tag), 0.25),
      line: () => gsap.timeline().add(src.showLine(true)).add(pop(ll), 0.1)
        .add(K.popAll([mi, fin.el, eq, f2.el], 0.08), 0.25)
    } });

    /* tap: one part at a time, until the water reaches the line */
    /* the hand shows the tap (no written "tap") */
    const hint = K.hint(() => src.el);
    src.glow(true);
    let k = 0;
    while (src.total() > 3.001) {
      await K.tapTank([src], { autoDelay: 600, hint: k === 0 ? hint : null });
      if (k === 0) K.fade(ll, 0.2);
      await pourStep(src, recv, k === 0, 0.72);
      k++;
    }
    src.glow(false);
    await Pour.home(src);
    pop(ll);
    src.flashLine('#5ef0a6');
    sfx().sparkle();
    recv.tweenLayers([{ n: 6, c: 'teal', faded: true }], 0.6);

    await K.anim(pop(kp.el));
    await K.askFraction(fin, kp, { n: 6, d: 10 });
    await K.right('sp3Right', { on: {
      '6/10': () => recv.pulseWater(),
      '9 - 6 = 3': () => K.swell([f1.nEl, fin.el, f2.nEl], 1.15)
    } });
    await K.pearl(2, fin.el);
    await K.handOver();
  } });

  /* ============================================================
     sp4 · How much to take away from 11⁄12 to leave 5⁄12? (p59–60)
     ============================================================ */
  K.scene({ id: 'sp4', sec: 'subP', pearl: 3, async run() {
    await K.fresh();
    const Y = 560;
    const C = K.WORK.cx;                           // the sum, centred in the work area
    const f1 = UI.frac(11, 12, { color: 'teal', size: 'big', x: C - 280, y: Y, hidden: true });
    const mi = UI.op('−', { size: 'big', x: C - 130, y: Y, hidden: true });
    const fin = UI.fin({ x: C, y: Y }); K.hide(fin.el);
    const eq = UI.op('=', { size: 'big', x: C + 130, y: Y, hidden: true });
    const f2 = UI.frac(5, 12, { color: 'navy', size: 'big', x: C + 270, y: Y, hidden: true });
    const kp = K.keypad();

    await K.say('sp4Ask', { on: {
      '11/12': () => pop(f1.el),
      'take away': () => K.popAll([mi, fin.el], 0.12),
      '5/12': () => K.popAll([eq, f2.el], 0.12)
    } });
    await K.anim(pop(kp.el));
    await K.askFraction(fin, kp, { n: 6, d: 12 });
    await K.right('sp4Right', { on: {
      '11 - 6 = 5': () => K.swell([f1.nEl, fin.el, f2.nEl], 1.15),
      '6/12': () => UI.pulse(fin.el, 1.1)
    } });
    await K.pearl(3, fin.el);
    await K.handOver();
  } });

  /* ============================================================
     sp5 · Bring the water to the line: pour in or take out? (p61–64)
     ============================================================ */
  K.scene({ id: 'sp5', sec: 'subP', pearl: 4, async run() {
    await K.fresh();
    const Tk = new Tank({ parts: 9, w: 270, h: 500, x: 250, y: 310, layers: [{ n: 5, c: 'teal' }], hidden: true });
    Tk.setLine(3); gsap.set(Tk.lineG, { opacity: 0 });
    const ll = K.lineLabel(Tk, 3);
    const EY = 620, FX = 1085;                     // the sum and the two buttons, right of the glass
    const fA = UI.frac(5, 9, { color: 'teal', size: 'sm', x: FX - 250, y: EY, hidden: true });
    const slot = UI.qbox({ x: FX - 125, y: EY, cls: 'op-slot', hidden: true });
    let fin = UI.fin({ x: FX, y: EY }); K.hide(fin.el); fin.enable(false);
    const eq = UI.op('=', { size: 'sm', x: FX + 115, y: EY, hidden: true });
    const fB = UI.frac(3, 9, { color: 'navy', size: 'sm', x: FX + 210, y: EY, hidden: true });
    const mkOp = (sym, key, x) => {
      const b = UI.add('button', 'opbtn', '<span class="sym">' + sym + '</span><span class="lbl">' + T(key) + '</span>');
      b.type = 'button';
      b.setAttribute('aria-label', T(key));
      UI.place(b, x, 860);
      K.hide(b);
      return b;
    };
    const bIn = mkOp('+', 'pourIn', FX - 125), bOut = mkOp('−', 'takeOut', FX + 105);
    const btns = [bIn, bOut];
    const kp = K.keypad();

    const pickOp = async (rightIdx) => {
      btns.forEach((b) => {
        b.disabled = false;
        b.classList.remove('is-right', 'is-spent', 'is-done', 'is-wrong');
        const bd = b.querySelector(':scope > .badge'); if (bd) bd.remove();
      });
      let tried = false;
      const nudge = UI.Hand.arm(() => { const a = K.at(bIn), b = K.at(bOut); return { x: (a.x + b.x) / 2, y: a.y }; }, { delay: P.NUDGE });
      try {
        for (;;) {
          const i = await K.waitClick(btns, () => {
            if (G.opts.auto === 'wrong' && !tried) { tried = true; return 1 - rightIdx; }
            return rightIdx;
          });
          if (i === rightIdx) {
            UI.markRight(btns[i]);
            btns.forEach((b) => { b.disabled = true; });
            btns[i].classList.add('is-done');
            return;
          }
          K.spend(btns[i]);
          await K.wrong();
        }
      } finally { nudge.stop(); }
    };
    const fillSlot = (sym) => { slot.textContent = sym; slot.classList.add('is-filled'); sfx().pop(); return UI.pulse(slot, 1.3); };

    /* --- first: 5⁄9 down to the line at 3⁄9 --- */
    await K.say('sp5Ask1', { on: {
      water: () => gsap.timeline().add(K.rise(Tk)).add(pop(fA.el), 0.3),
      line: () => gsap.timeline().add(Tk.showLine(true)).add(pop(ll), 0.1).add(K.popAll([slot, fin.el, eq, fB.el], 0.08), 0.25),
      'pour in': () => pop(bIn),
      'take out': () => pop(bOut)
    } });
    await K.anim(pop(kp.el));
    await pickOp(1);
    await K.anim(fillSlot('−'));
    await K.askFraction(fin, kp, { n: 2, d: 9 });
    await K.right('sp5Right1', { on: { '5/9': async () => {
      await K.anim(K.fade(ll, 0.2));
      await Pour.pourOut(Tk, 2, { side: 1, scale: 0.8 });
      Tk.flashLine('#5ef0a6');
      sfx().sparkle();
      await K.anim(pop(ll));
    } } });
    await K.wait(P.BEAT);

    /* --- then: 2⁄9 up to a higher line at 6⁄9 --- */
    await K.anim(gsap.timeline()
      .add(K.fade([fin.el, slot]), 0)
      .add(Tk.tweenLayers([{ n: 2, c: 'teal' }], 0.6), 0)
      .add(() => { fA.setN(2); }, 0.25)
      .add(K.swell(fA.el, 1.2), 0.3));
    fin.el.remove();
    fin = UI.fin({ x: FX, y: EY }); K.hide(fin.el); fin.enable(false);
    slot.textContent = '?';
    slot.classList.remove('is-filled');
    btns.forEach((b) => {
      b.disabled = false;
      b.classList.remove('is-right', 'is-spent', 'is-done', 'is-wrong');
      const bd = b.querySelector(':scope > .badge'); if (bd) bd.remove();
    });
    const dy = Tk.levelY(6) - Tk.levelY(3);
    await K.say('sp5Ask2', { on: {
      'line is higher': () => gsap.timeline()
        .add(() => { Tk.lineG.children[1].setAttribute('stroke', '#ffd23a'); sfx().swoosh(); })
        .to([Tk.lineG, ll], { y: '+=' + dy, duration: M.dur(0.7), ease: 'power2.inOut' })
        .add(() => { fB.setN(6); ll.innerHTML = '<span>' + T('lineWord') + ':</span> ' + UI.fracHTML(6, 9); }, 0.35)
        .add(K.swell(fB.el, 1.2), 0.4)
        .add(K.popAll([slot, fin.el], 0.1), 0.55),
      'pour in': () => K.swell(bIn, 1.1),
      'take out': () => K.swell(bOut, 1.1)
    } });
    await pickOp(0);
    await K.anim(fillSlot('+'));
    await K.askFraction(fin, kp, { n: 4, d: 9 });
    await K.right('sp5Right2', { on: { '2/9': async () => {
      await Pour.pourIn(Tk, 4, 'teal', { scale: 0.55 });
      Tk.flashLine('#5ef0a6');
      sfx().sparkle();
    } } });
    /* the last answer of the set: praise */
    await K.praise();
    await K.pearl(4, Tk.el);
    await K.handOver();
  } });

  /* ============================================================
     wrap · What we learned (p65)
     ============================================================ */
  K.scene({ id: 'wrap', sec: 'wrap', async run() {
    await K.fresh();
    const mkCard = (cx, key) => {
      const el = UI.add('div', 'wcard');
      UI.place(el, cx, 600);
      G.olText(G.h('div', 'wc-title', el), T(key));
      K.hide(el);
      return el;
    };
    const cA = mkCard(520, 'adding'), cS = mkCard(1400, 'subtracting');
    const tw = 84, th = 200, ty = 112, xs = [190, 410, 630];
    const fill = (card, specs, ops, lbls) => {
      specs.forEach((L, i) => new Tank({ parts: 11, w: tw, h: th, x: xs[i] - tw / 2, y: ty, layers: L, parent: card }));
      ops.forEach((o, i) => {
        UI.op(o, { size: 'sm', x: 300 + i * 220, y: ty + th / 2, parent: card });
        UI.op(o, { size: 'sm', x: 300 + i * 220, y: 420, parent: card });
      });
      return lbls.map((l, i) => UI.frac(l[0], l[1], { color: l[2], size: 'sm', x: xs[i], y: 420, parent: card }));
    };
    const fa = fill(cA, [[{ n: 3, c: 'teal' }], [{ n: 5, c: 'blue' }], [{ n: 3, c: 'teal' }, { n: 5, c: 'blue' }]], ['+', '='],
      [[3, 11, 'teal'], [5, 11, 'blue'], [8, 11, 'green']]);
    const fs = fill(cS, [[{ n: 10, c: 'teal' }], [{ n: 4, c: 'teal' }], [{ n: 6, c: 'teal' }]], ['−', '='],
      [[10, 11, 'teal'], [4, 11, 'coral'], [6, 11, 'green']]);
    const all = fa.concat(fs);
    const dens = all.map((f) => f.dEl), nums = all.map((f) => f.nEl);

    const play = UI.add('button', 'pill-btn green lets',
      '<span class="pill"><span class="shine"></span></span><span class="lbl"><span class="ol" data-t="' + T('letsPlay') + '">' + T('letsPlay') +
      '</span><svg viewBox="0 0 40 40" aria-hidden="true"><path d="M12 7l22 13-22 13z"/></svg></span>');
    play.type = 'button';
    play.setAttribute('aria-label', T('letsPlay'));
    UI.place(play, 1590, 962);
    K.hide(play);

    await K.say('wrap', { on: {
      'like fractions': () => gsap.timeline().add(UI.riseIn(cA)).add(UI.riseIn(cS), 0.15),
      denominator: () => K.swell(dens, 1.3),
      numerators: () => K.swell(nums, 1.3),
      'keep the denominator': () => K.swell(dens, 1.3),
      'lets play': () => UI.popIn(play, 0, { from: 0.4 })
    } });

    const shine = play.querySelector('.shine');
    const loop = gsap.timeline({ repeat: -1, repeatDelay: 1.1 });
    loop.fromTo(shine, { x: 0 }, { x: 720, duration: 0.9, ease: 'power2.inOut' });
    loop.__motionEndless = true;
    const breathe = gsap.to(play, { scale: 1.05, duration: 0.8, yoyo: true, repeat: -1, ease: 'sine.inOut' });
    breathe.__motionEndless = true;
    const nudge = UI.Hand.arm(() => play, { delay: 4000 });
    if (G.opts.auto) G.autoDelay(900).then(() => { if (play.isConnected) play.click(); });
    try { await Flow.once(play, 'click'); } finally { nudge.stop(); loop.kill(); breathe.kill(); }
    sfx().startPress();
    G.bus.emit('touch');
    await K.anim(gsap.to(play, { scale: 0.92, duration: 0.1, yoyo: true, repeat: 1 }));
  } });
})();
