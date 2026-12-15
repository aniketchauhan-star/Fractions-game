/* scenes-adding.js — Adding · Worked example (storyboard p14–33) and Adding · Practice (p34–41).
   Worked-example scenes carry one board forward (A); each opens with an ensure…() that writes
   the previous scene's end state in when the scene is opened directly (a jump). */
(function () {
  'use strict';
  const G = window.G, K = G.K, UI = G.UI, M = G.M, P = G.P;
  const Tank = G.Tank, Pour = G.Pour;
  const sfx = () => G.Audio;
  const alive = (t) => !!(t && t.el && t.el.isConnected);

  /* worked-example tanks: big glasses (the storyboard's proportions) are the main thing on the
     board. The keypad has its own place on the right (K.KP); the tanks fill the work area to its
     left, centred on K.WORK.cx (745). Everything below is in stage px (1920 × 1080). */
  const TW = 300, TH = 480, TOP = 330;
  const LY = TOP + TH + 80;                       // 890: fraction labels under the tanks
  const FY = TOP + TH + 115;                      // 925: answer boxes under a tank
  /* a1: the first tank stands alone in the middle of the work area */
  const A1 = { x: 595, y: TOP }, A1C = A1.x + TW / 2;             // centre x 745
  /* a2: the tank being asked about stands at F. The finished one steps back to B: only a little
     to the right, smaller, faded and a touch soft, standing a little higher (further back) */
  const F = { x: 410, y: TOP }, FC = F.x + TW / 2;                // centre x 560
  const BS = 0.8, BBASE = TOP + TH - 30;                          // scale and foot line at the back
  const B = { x: 850, y: BBASE - TH * BS }, BC = B.x + TW * BS / 2; // centre x 970
  const BLY = BBASE + 64;                                         // its label, under it
  /* a3–a4: the line-up t1 + t2 = T across the work area */
  const X3 = { t1: 140, t2: 590, T: 1040 };
  const cx3 = (k) => X3[k] + TW / 2;              // 290 · 740 · 1190
  /* a nearly empty glass tips almost flat to pour; carried small and low, it stays clear of the
     bubble above the board and of the middle glass */
  const POUR3 = { scale: 0.52, lift: 16 };
  const A = {};                                   // the worked example's board

  const pop = (el, d) => UI.popIn(el, d || 0);
  const burstAt = (el, n) => { const c = K.at(el); G.Fx.burst(c.x, c.y, { n: n || 12, spread: 150 }); };
  /* a label to the right of a point, an arrow pointing back at it: outlined lettering, no panel */
  function sideTag(key, color, p) {
    return UI.pointer(key, { x: p.x - 14, y: p.y, kind: color === 'green' ? 'num' : 'den' });
  }
  /* boxed result: "= n⁄d" landing at the end of a sum */
  function landResult(eq, fr) {
    return gsap.timeline()
      .add(pop(eq))
      .add(pop(fr.el), 0.15)
      .add(() => { sfx().right(); burstAt(fr.el); }, 0.35);
  }

  /* ============================================================
     a1 · This tank has 11 equal parts (p14–15)
     ============================================================ */
  K.scene({ id: 'a1', sec: 'addW', async run() {
    await K.fresh();
    const t1 = new Tank({ parts: 11, w: TW, h: TH, x: A1.x, y: A1.y, layers: [{ n: 3, c: 'teal' }], hidden: true });
    const fin = UI.fin({ x: A1C, y: FY }); K.hide(fin.el);
    const kp = K.keypad();
    Object.assign(A, { t1, kp, fin1: fin, t2: null, T: null, lbl1: null, lbl2: null });

    await K.say('a1Ask', { on: {
      tank: () => K.rise(t1),
      '11 equal parts': () => K.wait(320).then(() => t1.rippleParts()),
      filled: () => t1.pulseWater()
    } });
    await K.anim(gsap.timeline().add(pop(fin.el)).add(pop(kp.el), 0.1));
    await K.askFraction(fin, kp, { n: 3, d: 11 });
    await K.right('a1Right', { on: { '3/11': () => t1.pulseWater() } });
    await K.handOver();
  } });

  /* ============================================================
     a2 · A second tank (p16–17)
     ============================================================ */
  async function ensureA1() {
    if (alive(A.t1) && A.kp && A.kp.el.isConnected) return;
    await K.fresh();
    A.t1 = new Tank({ parts: 11, w: TW, h: TH, x: A1.x, y: A1.y, layers: [{ n: 3, c: 'teal' }] });
    A.kp = K.keypad();
    A.fin1 = null;
  }
  K.scene({ id: 'a2', sec: 'addW', async run() {
    await ensureA1();
    const { t1, kp } = A;
    /* the answer becomes the tank's label; then the two step back together, only a little to the
       right, smaller and faded, so the eye goes to the tank that comes next */
    const lbl1 = UI.frac(3, 11, { color: 'teal', size: 'sm', x: A1C, y: LY, hidden: true });
    const fin1 = A.fin1 && A.fin1.el.isConnected ? A.fin1.el : null;
    await K.anim(fin1 ? K.swap(fin1, lbl1.el) : pop(lbl1.el));
    if (fin1) fin1.remove();
    A.fin1 = null;
    await K.anim(K.stepBack(t1, B.x, B.y, { s: BS, with: [{ el: lbl1.el, x: BC, y: BLY }] }));

    const t2 = new Tank({ parts: 11, w: TW, h: TH, x: F.x, y: F.y, layers: [{ n: 5, c: 'blue' }], hidden: true });
    const fin = UI.fin({ x: FC, y: FY }); K.hide(fin.el);
    Object.assign(A, { t2, lbl1, fin2: fin });

    await K.say('a2Ask', { on: { 'second tank': () => K.rise(t2), filled: () => t2.pulseWater() } });
    const tl = gsap.timeline().add(pop(fin.el));
    if (gsap.getProperty(kp.el, 'autoAlpha') < 1) tl.add(pop(kp.el), 0.1);
    await K.anim(tl);
    await K.askFraction(fin, kp, { n: 5, d: 11 });
    await K.right('a2Right', { on: { '5/11': () => t2.pulseWater() } });
    await K.handOver();
  } });

  /* ============================================================
     a3 · Pour both into one tank (p18–23)
     ============================================================ */
  async function ensureA2() {
    if (alive(A.t1) && alive(A.t2) && A.kp && A.kp.el.isConnected) return;
    await K.fresh();
    A.t1 = new Tank({ parts: 11, w: TW, h: TH, x: F.x, y: F.y, layers: [{ n: 3, c: 'teal' }] });
    K.placeTank(A.t1, B.x, B.y, BS);
    gsap.set(A.t1.el, { opacity: K.BACK.alpha, filter: K.BACK.filter });   // as K.stepBack leaves it
    A.lbl1 = UI.frac(3, 11, { color: 'teal', size: 'sm', x: BC, y: BLY });
    gsap.set(A.lbl1.el, { scale: BS * 1.05, opacity: K.BACK.alpha });
    A.t2 = new Tank({ parts: 11, w: TW, h: TH, x: F.x, y: F.y, layers: [{ n: 5, c: 'blue' }] });
    A.kp = K.keypad();
    A.fin2 = null;
  }
  /* the line-up t1 + t2 = T: the empty tank, the operators and the "?" (built hidden) */
  function lineup3() {
    A.T = new Tank({ parts: 11, w: TW, h: TH, x: X3.T, y: TOP, layers: [], hidden: true });
    const mid = TOP + TH / 2, g1 = (X3.t1 + TW + X3.t2) / 2, g2 = (X3.t2 + TW + X3.T) / 2;
    A.plusT = UI.op('+', { x: g1, y: mid, hidden: true });
    A.plusL = UI.op('+', { size: 'sm', x: g1, y: LY, hidden: true });
    A.eqT = UI.op('=', { x: g2, y: mid, hidden: true });
    A.eqL = UI.op('=', { size: 'sm', x: g2, y: LY, hidden: true });
    A.q = UI.qbox({ x: cx3('T'), y: LY, hidden: true });
  }

  K.scene({ id: 'a3', sec: 'addW', async run() {
    await ensureA2();
    const { t1, t2, kp } = A;
    /* the keypad goes; the second answer becomes its tank's label */
    const lbl2 = (A.lbl2 = UI.frac(5, 11, { color: 'blue', size: 'sm', x: FC, y: LY, hidden: true }));
    const fin2 = A.fin2 && A.fin2.el.isConnected ? A.fin2.el : null;
    await K.anim(gsap.timeline().add(K.fade(kp.el), 0).add(fin2 ? K.swap(fin2, lbl2.el) : pop(lbl2.el), 0.05));
    if (fin2) fin2.remove();
    A.fin2 = null;
    lineup3();
    const T3 = A.T;
    /* the first tank comes forward again, passing behind the second, and the two line up side by
       side with their fractions under them. Its label dims while the two labels pass each other. */
    const l1 = A.lbl1.el, c1 = K.at(l1);
    await K.anim(gsap.timeline()
      .add(K.stepFront(t1, X3.t1, TOP, { dur: 1.0 }), 0)
      .add(K.glide(t2, X3.t2, TOP, 1, 0.9), 0.1)
      .add(K.shiftTo(lbl2.el, cx3('t2'), LY, 1, 0.9), 0.1)
      .to(l1, { x: '+=' + (cx3('t1') - c1.x), y: '+=' + (LY - c1.y), scale: 1, duration: M.dur(1.0), ease: 'power2.inOut' }, 0)
      .to(l1, { autoAlpha: 0, duration: M.dur(0.3), ease: 'power1.in' }, 0)
      .to(l1, { autoAlpha: 1, duration: M.dur(0.35), ease: 'power1.out' }, 0.65));
    K.bake(t1); K.bake(t2);

    await K.say('a3Intro', { on: { add: () => K.popAll([A.plusT, A.plusL], 0.1) } });

    /* no written "tap": the hand shows the tap on the word */
    const hint = K.hint(() => t1.el);
    await K.say('a3Tap', { on: {
      'empty tank': () => gsap.timeline().add(K.rise(T3)).add(K.popAll([A.eqT, A.eqL, A.q], 0.1), 0.2),
      'tap a tank': () => { t1.glow(true); t2.glow(true); hint.start(); }
    } });

    const pourAll = async (src) => {
      src.glow(false);
      await Pour.run(src, T3, Math.round(src.total()), POUR3);
      src.ghost(true);
    };
    const first = await K.tapTank([t1, t2], { autoPick: 0, hint });
    await pourAll(first);
    const other = first === t1 ? t2 : t1;
    await K.say('a3TapOther');
    await pourAll(await K.tapTank([other]));
    await K.say('a3Both', { on: { 'one tank': () => T3.pulseWater() } });
    await K.autoTurn();

    const fin = UI.fin({ x: cx3('T'), y: FY }); K.hide(fin.el);
    A.fin3 = fin;
    await K.say('a3Ask', { on: { filled: () => {
      t1.memIn([{ n: 3, c: 'teal' }]); t2.memIn([{ n: 5, c: 'blue' }]);   // each empty glass recalls its water
      return T3.pulseWater();
    } } });
    await K.anim(gsap.timeline().add(K.swap(A.q, fin.el)).add(pop(kp.el), 0.1));
    await K.askFraction(fin, kp, { n: 8, d: 11 });

    K.fade(kp.el);
    const pn = K.at(fin.boxes.n), pd = K.at(fin.boxes.d);
    const tagN = sideTag('tagNumFilled', 'green', { x: pn.x + 96, y: pn.y });
    const tagD = sideTag('tagDenAllParts', 'lav', { x: pd.x + 96, y: pd.y });
    A.tags = [tagN, tagD];
    await K.right('a3Right', { on: {
      '11 parts': () => { T3.rippleParts(); return pop(tagD); },
      filled: () => { T3.pulseWater(); return pop(tagN); }
    } });
    await K.handOver();
  } });

  /* ============================================================
     a4 · Write it as a sum (p24–28)
     ============================================================ */
  async function ensureA3() {
    if (alive(A.T) && alive(A.t1) && alive(A.t2)) return;
    await K.fresh();
    A.t1 = new Tank({ parts: 11, w: TW, h: TH, x: X3.t1, y: TOP, layers: [] });
    A.t2 = new Tank({ parts: 11, w: TW, h: TH, x: X3.t2, y: TOP, layers: [] });
    A.t1.ghost(true); A.t2.ghost(true);
    A.t1.setMemory([{ n: 3, c: 'teal' }]); A.t2.setMemory([{ n: 5, c: 'blue' }]);
    A.lbl1 = UI.frac(3, 11, { color: 'teal', size: 'sm', x: cx3('t1'), y: LY });
    A.lbl2 = UI.frac(5, 11, { color: 'blue', size: 'sm', x: cx3('t2'), y: LY });
    A.kp = K.keypad();
    lineup3();
    A.T.setLayers([{ n: 3, c: 'teal' }, { n: 5, c: 'blue' }]);
    gsap.set([A.T.el, A.plusT, A.plusL, A.eqT, A.eqL, A.q], { autoAlpha: 1 });
    A.fin3 = null; A.tags = null;
  }
  K.scene({ id: 'a4', sec: 'addW', async run() {
    await ensureA3();
    const { t1, t2, kp } = A, T3 = A.T;
    const away = [kp.el];
    if (A.fin3) away.push(A.fin3.el);
    if (A.tags) away.push.apply(away, A.tags);
    await K.anim(K.fade(away));
    if (gsap.getProperty(A.q, 'autoAlpha') < 1) await K.anim(pop(A.q));

    const hl = UI.hlBox(cx3('t1') - 100, LY - 80, cx3('T') - cx3('t1') + 185, 160); K.hide(hl);
    const rewind = async () => {
      t1.ghost(false); t2.ghost(false);
      t1.memOut(); t2.memOut();
      await Pour.rewind([{ tank: t1, to: [{ n: 3, c: 'teal' }] }, { tank: t2, to: [{ n: 5, c: 'blue' }] }, { tank: T3, to: [] }], 1.0);
    };
    await K.say('a4Intro', { on: {
      'what just happened': rewind,
      sum: () => UI.popIn(hl, 0, { from: 0.92 })
    } });

    const res = UI.frac(3, null, { color: 'navy', size: 'sm', x: cx3('T'), y: LY, hidden: true });
    const pourA = async (src, n, mem) => {
      await Pour.run(src, T3, n, POUR3);
      src.ghost(true);
      src.setMemory(mem);
    };
    await K.say('a4First', {
      along: async () => { K.fade(hl); await pourA(t1, 3, [{ n: 3, c: 'teal' }]); },
      on: { '3/11': () => K.swap(A.q, res.el) }
    });
    await K.say('a4Then', {
      along: () => pourA(t2, 5, [{ n: 5, c: 'blue' }]),
      on: { '5/11': () => { res.setN('3 + 5'); sfx().pop(); return UI.pulse(res.el, 1.15); } }
    });
    await K.say('a4Together', { on: {
      '3 + 5 parts': () => { T3.pulseWater(); return K.swell(res.nEl, 1.2); },
      '11 parts': () => T3.showNumbers(),
      'stays 11': () => { res.setD(11); sfx().pop(); return K.swell(res.dEl, 1.35); }
    } });

    const eq2 = UI.op('=', { size: 'sm', x: cx3('T') + 140, y: LY, hidden: true });
    const r8 = UI.frac(8, 11, { color: 'green', size: 'sm', x: cx3('T') + 235, y: LY, hidden: true });
    r8.el.classList.add('is-boxed');
    /* the rule is said, not put up on a card: the sum on the board is what it describes */
    await K.say('a4Rule', { on: {
      '3/11': () => K.swell(A.lbl1.el, 1.2),
      '5/11': () => K.swell(A.lbl2.el, 1.2),
      '8/11': () => { T3.hideNumbers(); return landResult(eq2, r8); },
      numerators: () => K.swell([A.lbl1.nEl, A.lbl2.nEl, r8.nEl], 1.25),
      'stays the same': () => K.swell([A.lbl1.dEl, A.lbl2.dEl, r8.dEl], 1.25)
    } });
    await K.handOver();
  } });

  /* ============================================================
     a5 · Three fractions (p29–33)
     ============================================================ */
  K.scene({ id: 'a5', sec: 'addW', async run() {
    await K.fresh();
    /* four big glasses across the board: 1⁄11 + 2⁄11 + 7⁄11 = ? */
    const W5 = 190, H5 = 440, TOP5 = 340, LY5 = TOP5 + H5 + 80, XT = 1090;
    const xs = [130, 450, 770];
    const TC = XT + W5 / 2;                       // 1185
    const spec = [[1, 'teal'], [2, 'blue'], [7, 'purple']];
    const src = spec.map((s, i) => new Tank({ parts: 11, w: W5, h: H5, x: xs[i], y: TOP5, layers: [{ n: s[0], c: s[1] }], hidden: true }));
    const T5 = new Tank({ parts: 11, w: W5, h: H5, x: XT, y: TOP5, layers: [], hidden: true });
    const lbls = spec.map((s, i) => UI.frac(s[0], 11, { color: s[1], size: 'sm', x: xs[i] + W5 / 2, y: LY5, hidden: true }));
    /* each operator sits in the middle of the gap after a glass (385 · 705 · 1025) */
    const mid5 = TOP5 + H5 / 2, gx = [0, 1, 2].map((i) => (xs[i] + W5 + (i < 2 ? xs[i + 1] : XT)) / 2);
    const ops = [
      UI.op('+', { x: gx[0], y: mid5, hidden: true }), UI.op('+', { size: 'sm', x: gx[0], y: LY5, hidden: true }),
      UI.op('+', { x: gx[1], y: mid5, hidden: true }), UI.op('+', { size: 'sm', x: gx[1], y: LY5, hidden: true }),
      UI.op('=', { x: gx[2], y: mid5, hidden: true }), UI.op('=', { size: 'sm', x: gx[2], y: LY5, hidden: true })
    ];
    const q = UI.qbox({ x: TC, y: LY5, hidden: true });
    let left = src.slice();
    const hint = K.hint(() => left[0].el);       // the hand, not a written "tap"
    const kp = K.keypad();

    const showAll = () => {
      const tl = gsap.timeline();
      src.forEach((t, i) => { tl.add(K.rise(t), i * 0.15); tl.add(pop(lbls[i].el), i * 0.15 + 0.25); });
      tl.add(K.popAll(ops, 0.06), 0.3);
      tl.add(K.rise(T5), 0.55);
      tl.add(pop(q), 0.8);
      return tl;
    };
    await K.say('a5Tap', { on: {
      'three fractions': showAll,
      'tap each tank': () => { src.forEach((t) => t.glow(true)); hint.start(); }
    } });

    for (let k = 0; k < 3; k++) {
      const t = await K.tapTank(left, { autoPick: 0, hint: k === 0 ? hint : null });
      left = left.filter((x) => x !== t);
      t.glow(false);
      await Pour.run(t, T5, Math.round(t.total()), { scale: 0.5, lift: 16 });
      t.ghost(true);
      if (k === 1) await K.say('a5OneMore');
    }

    const fin = UI.fin({ x: TC, y: LY5 + 35 }); K.hide(fin.el);
    await K.say('a5Ask', { on: { filled: () => {
      spec.forEach((s, i) => src[i].memIn([{ n: s[0], c: s[1] }]));   // each empty glass recalls its water
      return T5.pulseWater();
    } } });
    await K.anim(gsap.timeline().add(K.swap(q, fin.el)).add(pop(kp.el), 0.1));
    await K.askFraction(fin, kp, { n: 10, d: 11 });
    await K.right('a5Right', { on: { '10 of the 11': () => T5.rippleParts(10) } });

    /* the sum written out: (1 + 2 + 7)⁄11 = 10⁄11 */
    K.fade(kp.el);
    const res = UI.frac('1 + 2 + 7', null, { color: 'navy', size: 'sm', x: TC, y: LY5, hidden: true });
    const eq2 = UI.op('=', { size: 'sm', x: TC + 175, y: LY5, hidden: true });
    const r10 = UI.frac(10, null, { color: 'green', size: 'sm', x: TC + 280, y: LY5, hidden: true });
    /* every part of the line has its picture as it is said: the numerators swell on "numerators",
       the sum is written as it is read, the 10 lands on "= 10", the 11s on "stays 11" */
    await K.say('a5Rule', { on: {
      numerators: () => { K.fade(fin.el); return K.swell(lbls.map((l) => l.nEl), 1.35); },
      '1 + 2 + 7': () => pop(res.el),
      '= 10': () => K.popAll([eq2, r10.el], 0.12),
      'stays 11': () => { res.setD(11); r10.setD(11); sfx().pop(); return K.swell([res.dEl, r10.dEl], 1.35); },
      '1/11': () => K.swell(lbls[0].el, 1.2),
      '2/11': () => K.swell(lbls[1].el, 1.2),
      '7/11': () => K.swell(lbls[2].el, 1.2),
      '= 10/11': () => { r10.el.classList.add('is-boxed'); sfx().right(); burstAt(r10.el); return UI.pulse(r10.el, 1.15); }
    } });
    await K.handOver();
  } });

  /* ============================================================
     ap1 · Fill this tank to show 2⁄8 + 3⁄8 (p34–35)
     ============================================================ */
  K.scene({ id: 'ap1', sec: 'addP', pearl: 0, async run() {
    await K.fresh();
    /* big glasses across the work area, all standing on one line (y 810); the one to fill is the
       biggest. Check sits in the answer column, where the keypad's Check is on other pages. */
    const LY = 880;
    const s1 = new Tank({ parts: 8, w: 210, h: 450, x: 235, y: 360, layers: [{ n: 2, c: 'teal' }], hidden: true });
    const s2 = new Tank({ parts: 8, w: 210, h: 450, x: 575, y: 360, layers: [{ n: 3, c: 'blue' }], hidden: true });
    const Tk = new Tank({ parts: 8, w: 290, h: 520, x: 965, y: 290, layers: [], hidden: true });
    const l1 = UI.frac(2, 8, { color: 'teal', size: 'sm', x: 340, y: LY, hidden: true });
    const pl = UI.op('+', { size: 'sm', x: 510, y: LY, hidden: true });
    const l2 = UI.frac(3, 8, { color: 'blue', size: 'sm', x: 680, y: LY, hidden: true });
    const eq = UI.op('=', { size: 'sm', x: 895, y: LY, hidden: true });
    const q = UI.qbox({ x: 1110, y: LY, hidden: true });
    const chk = UI.checkBtn(K.CHECK); K.hide(chk.el);

    await K.say('ap1Ask', { on: {
      'this tank': () => K.rise(Tk),
      '2/8': () => gsap.timeline().add(K.rise(s1)).add(pop(l1.el), 0.2),
      '3/8': () => gsap.timeline().add(pop(pl)).add(K.rise(s2), 0.1).add(pop(l2.el), 0.3).add(K.popAll([eq, q], 0.1), 0.45)
    } });
    await K.anim(pop(chk.el));
    await K.fillTask(Tk, 5, { check: chk, hintNow: true });   // the hand shows the tap on a part
    const r = UI.frac(5, 8, { color: 'green', size: 'sm', x: 1110, y: LY, hidden: true });
    await K.right('ap1Right', { on: {
      '2 + 3': () => K.swell([l1.nEl, l2.nEl], 1.3),
      '5/8': () => K.swap(q, r.el)
    } });
    await K.pearl(0, Tk.el);
    await K.handOver();
  } });

  /* ============================================================
     ap2 · What is 1⁄12 + 2⁄12 + 4⁄12? (p36–37)
     ============================================================ */
  K.scene({ id: 'ap2', sec: 'addP', pearl: 1, async run() {
    await K.fresh();
    const Y = 560;
    const X = (i) => K.WORK.cx + (i - 3) * 140;    // the sum, centred in the work area
    const f1 = UI.frac(1, 12, { color: 'teal', size: 'big', x: X(0), y: Y, hidden: true });
    const p1 = UI.op('+', { size: 'big', x: X(1), y: Y, hidden: true });
    const f2 = UI.frac(2, 12, { color: 'blue', size: 'big', x: X(2), y: Y, hidden: true });
    const p2 = UI.op('+', { size: 'big', x: X(3), y: Y, hidden: true });
    const f3 = UI.frac(4, 12, { color: 'purple', size: 'big', x: X(4), y: Y, hidden: true });
    const eq = UI.op('=', { size: 'big', x: X(5), y: Y, hidden: true });
    const fin = UI.fin({ x: X(6), y: Y }); K.hide(fin.el);
    const kp = K.keypad();

    await K.say('ap2Ask', { on: {
      '1/12': () => pop(f1.el),
      '2/12': () => K.popAll([p1, f2.el], 0.12),
      '4/12': () => K.popAll([p2, f3.el], 0.12)
    } });
    await K.anim(gsap.timeline().add(K.popAll([eq, fin.el], 0.12)).add(pop(kp.el), 0.2));
    await K.askFraction(fin, kp, { n: 7, d: 12 });
    await K.right('ap2Right', { on: {
      '1 + 2 + 4': () => K.swell([f1.nEl, f2.nEl, f3.nEl], 1.25),
      '7/12': () => UI.pulse(fin.el, 1.1)
    } });
    await K.pearl(1, fin.el);
    await K.handOver();
  } });

  /* ============================================================
     ap3 · Which two tanks fill this tank up to the line? (p38–39)
     ============================================================ */
  K.scene({ id: 'ap3', sec: 'addP', pearl: 2, async run() {
    await K.fresh();
    /* four glasses to choose from on the left, the big one to fill on the right. There is no
       keypad on this page, so the glasses use the whole width, all standing on one line (y 810). */
    const xs = [250, 470, 690, 910], ns = [2, 3, 5, 6], CW = 180;
    const tanks = ns.map((n, i) => new Tank({ parts: 9, w: CW, h: 420, x: xs[i], y: 390, layers: [{ n, c: 'teal' }], hidden: true }));
    const lbls = ns.map((n, i) => UI.frac(n, 9, { color: 'teal', size: 'sm', x: xs[i] + CW / 2, y: 875, hidden: true }));
    const Tk = new Tank({ parts: 9, w: 280, h: 520, x: 1250, y: 290, layers: [], hidden: true });
    Tk.setLine(7); gsap.set(Tk.lineG, { opacity: 0 });
    const ll = K.lineLabel(Tk, 7);
    const TC = Tk.x + Tk.w / 2;                    // 1390
    const EY = 905, QX = [TC - 190, TC];           // the two "?" slots, under the big glass
    const q1 = UI.qbox({ x: QX[0], y: EY, hidden: true });
    const pl = UI.op('+', { size: 'sm', x: TC - 95, y: EY, hidden: true });
    const q2 = UI.qbox({ x: QX[1], y: EY, hidden: true });
    const eq = UI.op('=', { size: 'sm', x: TC + 95, y: EY, hidden: true });
    const goal = UI.frac(7, 9, { color: 'navy', size: 'sm', x: TC + 185, y: EY, hidden: true });

    await K.say('ap3Ask', { on: {
      'two tanks': () => {
        const tl = gsap.timeline();
        tanks.forEach((t, i) => { tl.add(K.rise(t), i * 0.1); tl.add(pop(lbls[i].el), i * 0.1 + 0.25); });
        return tl;
      },
      'this tank': () => K.rise(Tk),
      line: () => gsap.timeline().add(Tk.showLine(true)).add(pop(ll), 0.1).add(K.popAll([q1, pl, q2, eq, goal.el], 0.08), 0.25),
      'tap two': () => { tanks.forEach((t) => t.glow(true)); }
    } });

    const sel = [], slotFr = [];
    const select = (t, k) => {
      sel.push(t);
      gsap.to(t.pose, { y: -18, duration: M.dur(0.25), ease: 'back.out(2)', onUpdate: () => t.apply() });
      const n = Math.round(t.total());
      const f = UI.frac(n, 9, { color: 'teal', size: 'sm', x: QX[k ? 1 : 0], y: EY, hidden: true });
      slotFr.push(f);
      K.swap(k ? q2 : q1, f.el);
      const sum = sel.reduce((s, x) => s + Math.round(x.total()), 0);
      Tk.memIn([{ n: Math.min(9, sum), c: 'teal' }], 0.35);
    };
    const unselect = () => {
      sel.forEach((t) => gsap.to(t.pose, { y: 0, duration: M.dur(0.3), ease: 'power2.inOut', onUpdate: () => t.apply() }));
      sel.length = 0;
      slotFr.forEach((f) => UI.fadeOut(f.el));
      slotFr.length = 0;
      K.popAll([q1, q2], 0.08);
      Tk.setMemory(null);
    };

    let attempt = 0;
    for (;;) {
      const want = G.opts.auto === 'wrong' && attempt === 0 ? [1, 3] : [0, 2];
      for (let k = 0; k < 2; k++) {
        const live = tanks.filter((t) => !sel.includes(t));
        select(await K.tapTank(live, { autoPick: live.indexOf(tanks[want[k]]) }), k);
      }
      await K.wait(P.BEAT);
      const sum = sel.reduce((s, x) => s + Math.round(x.total()), 0);
      if (sum === 7) break;
      attempt++;
      sel.forEach((t) => UI.shake(t.el));
      sfx().wrong();
      Tk.flashLine('#ff5a5f');
      await K.wrong();
      Tk.lineG.children[1].setAttribute('stroke', '#ffd23a');
      unselect();
      await K.wait(P.SHORT);
    }

    /* the right pair pours in; the others step back */
    Tk.setMemory(null);
    tanks.forEach((t) => t.glow(false));
    tanks.forEach((t, i) => { if (!sel.includes(t)) { t.dim(true, 0.5); gsap.to(lbls[i].el, { autoAlpha: 0.45, duration: M.dur(0.4) }); } });
    for (const t of sel) {
      await Pour.run(t, Tk, Math.round(t.total()), { scale: 0.62 });
      t.ghost(true);
    }
    Tk.flashLine('#5ef0a6');
    sfx().right();
    UI.badge(Tk.el, true);
    burstAt(Tk.el, 14);
    const slotOf = (n) => slotFr.find((f) => f.nEl.getAttribute('data-t') === String(n));
    await K.right('ap3Right', { on: {
      '2/9': () => slotOf(2) && K.swell(slotOf(2).el, 1.2),
      '5/9': () => slotOf(5) && K.swell(slotOf(5).el, 1.2),
      '7/9': () => UI.pulse(goal.el, 1.2)
    } });
    await K.pearl(2, Tk.el);
    await K.handOver();
  } });

  /* ============================================================
     ap4 · This tank has 3⁄8. We need 7⁄8 (p40–41)
     ============================================================ */
  K.scene({ id: 'ap4', sec: 'addP', pearl: 3, async run() {
    await K.fresh();
    const C = K.WORK.cx;                           // the tank in the middle of the work area, the sum under it
    const Tk = new Tank({ parts: 8, w: 290, h: 520, x: C - 145, y: 290, layers: [{ n: 3, c: 'teal' }], hidden: true });
    Tk.setLine(7); gsap.set(Tk.lineG, { opacity: 0 });
    const ll = K.lineLabel(Tk, 7);
    const EY = 915;
    const f1 = UI.frac(3, 8, { color: 'teal', size: 'sm', x: C - 200, y: EY, hidden: true });
    const pl = UI.op('+', { size: 'sm', x: C - 110, y: EY, hidden: true });
    const fin = UI.fin({ x: C, y: EY }); K.hide(fin.el);
    const eq = UI.op('=', { size: 'sm', x: C + 110, y: EY, hidden: true });
    const f2 = UI.frac(7, 8, { color: 'navy', size: 'sm', x: C + 200, y: EY, hidden: true });
    const kp = K.keypad();

    await K.say('ap4Ask', { on: {
      'this tank': () => K.rise(Tk),
      '3/8': () => { Tk.pulseWater(); return pop(f1.el); },
      '7/8': () => gsap.timeline().add(Tk.showLine(true)).add(pop(ll), 0.1).add(K.popAll([eq, f2.el], 0.1), 0.2),
      'pour in': () => K.popAll([pl, fin.el], 0.1)
    } });
    await K.anim(pop(kp.el));
    await K.askFraction(fin, kp, { n: 4, d: 8 });
    await K.right('ap4Right', { on: {
      '3 + 4 = 7': () => K.swell([f1.nEl, fin.el, f2.nEl], 1.15),
      'pour in': async () => {
        await Pour.pourIn(Tk, 4, 'blue');
        Tk.flashLine('#5ef0a6');
        sfx().sparkle();
      }
    } });
    /* the last answer of the set: praise */
    await K.praise();
    await K.pearl(3, Tk.el);
    await K.handOver();
  } });
})();
