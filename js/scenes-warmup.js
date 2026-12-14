/* scenes-warmup.js — Warm-up (storyboard pages 2–13).
   w1 which fraction a glass of water shows · w2 everything showing 1⁄4 · w3 like or unlike ·
   w4 sort pairs into bins · w5 flip cards to find the like pairs. */
(function () {
  'use strict';
  const G = window.G, K = G.K, UI = G.UI, T = G.T, M = G.M, P = G.P, Flow = G.Flow;
  const sfx = () => G.Audio;
  const F = (n, d) => UI.fracHTML(n, d);

  /* ============================================================
     w1 · Which fraction does this glass show? (p2–4)
     After the right answer the camera moves in on the glass and 3⁄8 is taken apart one idea
     at a time: count the filled parts · the numerator gathers them · count all the parts ·
     the denominator gathers them. Then the camera moves back out; the labels stay.
     ============================================================ */
  K.scene({ id: 'w1', sec: 'warmup', pearl: 0, async run() {
    await K.fresh();
    const GW = 220, GX = 960;
    const bar = UI.bar({ parts: 8, shaded: 3, x: GX, y: 500, w: GW, h: 440 });
    const tk = bar.tank;
    gsap.set(bar.el, { autoAlpha: 0 });
    const ch = UI.choices([
      { html: F(5, 8), aria: '5/8' }, { html: F(3, 8), aria: '3/8', right: true },
      { html: F(8, 3), aria: '8/3' }, { html: F(3, 5), aria: '3/5' }
    ], { y: 850 });

    await K.say('w1Ask', { on: { glass: () => bar.drawIn() } });
    await K.anim(ch.show());
    const i = await K.pickRight(ch, {
      wrongKey: 'w1Wrong',
      wrongOpts: { on: { 'filled parts': () => bar.pulseShaded(), 'all the parts': () => bar.glowAll() } }
    });

    /* the marks of the explanation, each hidden until the word that names it: a counting coin
       in the middle of every part (clear of the lines), a brace on each side, a label on each brace */
    const coins = [];
    for (let k = 1; k <= 8; k++) coins.push(tk.coin(k));
    const braceN = tk.brace(-1, 0, 3, 'num');
    const braceD = tk.brace(1, 0, 8, 'den');
    const lblN = UI.callout({ side: -1, x: braceN.point.x, y: braceN.point.y, kind: 'num',
      term: T('lblNumerator'), value: 3, cap: T('capFilledParts') });
    const lblD = UI.callout({ side: 1, x: braceD.point.x, y: braceD.point.y, kind: 'den',
      term: T('lblDenominator'), value: 8, cap: T('capAllEqualParts') });

    /* count parts a…b: each coin pops in on its own beat, the pops climbing a scale */
    const countIn = (a, b, gap) => {
      const tl = gsap.timeline();
      for (let k = a; k <= b; k++) {
        const at = M.dur((k - a) * (gap || 0.5));
        tl.add(() => sfx().count(k - 1, { x: GX }), at)
          .fromTo(coins[k - 1], { autoAlpha: 0, scale: 0 }, { autoAlpha: 1, scale: 1, duration: M.dur(0.32), ease: 'back.out(2.2)' }, at);
      }
      return tl;
    };
    /* count coins a…b again: each one swells in turn */
    const recount = (a, b, gap) => {
      const tl = gsap.timeline();
      for (let k = a; k <= b; k++) {
        const at = M.dur((k - a) * (gap || 0.34));
        tl.add(() => sfx().count(k - 1, { x: GX }), at)
          .to(coins[k - 1], { scale: 1.2, duration: M.dur(0.13), ease: 'power2.out' }, at)
          .to(coins[k - 1], { scale: 1, duration: M.dur(0.2), ease: 'power2.inOut' }, at + M.dur(0.13));
      }
      return tl;
    };
    /* the camera moves in on the glass and its two labels; the answer cards step aside */
    const zoomIn = () => {
      sfx().whoosh(0.9, { from: GX, to: GX, v: 0.4 });
      return gsap.timeline()
        .to(ch.els, { autoAlpha: 0, y: 36, duration: M.dur(0.4), ease: 'power2.in', stagger: 0.04 }, 0)
        .add(G.Cam.frame([bar.el, lblN.el, lblD.el], { max: 1.32 }), 0.1);
    };
    const zoomOut = () => {
      sfx().whoosh(0.8, { from: GX, to: GX, v: 0.3 });
      return gsap.timeline()
        .add(G.Cam.home(), 0)
        .to(ch.els, { autoAlpha: 1, y: 0, duration: M.dur(0.45), ease: 'power2.out', stagger: 0.05 }, 0.55);
    };

    /* 1 · "Yes, 3⁄8! 3 of the 8 parts are filled." in on the glass; the filled parts counted */
    await K.right('w1Right', { on: {
      yes: zoomIn,
      '3 of': () => countIn(1, 3),
      filled: () => bar.pulseShaded()
    } });
    await K.wait(P.BEAT);

    /* 2 · the numerator: its brace gathers the filled parts, they are counted, its number lands */
    await K.say('w1Num', { on: {
      numerator: () => { sfx().swoosh(); return gsap.timeline().add(braceN.draw(0.6)).add(lblN.showTerm(), 0.3); },
      'filled parts': () => gsap.timeline().add(bar.pulseShaded()).add(recount(1, 3, 0.28), 0.25).add(lblN.showValue(), '+=0.05')
    } });
    await K.wait(P.LOOK);

    /* 3 · the denominator: its brace gathers every part, all eight are counted, its number lands */
    await K.say('w1Den', { on: {
      denominator: () => { sfx().swoosh(); return gsap.timeline().add(braceD.draw(0.75)).add(lblD.showTerm(), 0.35); },
      /* brisk, so the 8 lands while "all the equal parts" is still in the air; 4…8 are new, so
         each pop (0.32 s) ends before the next starts: a count, not a ripple */
      'all the': () => gsap.timeline().add(recount(1, 3, 0.2)).add(countIn(4, 8, 0.34), '+=0.02')
        .add(() => bar.glowAll(), '+=0.1').add(lblD.showValue(), '+=0.15')
    } });
    await K.wait(P.LOOK);

    /* 4 · back out to the whole board; the coins, braces and labels stay beside the glass */
    await K.anim(zoomOut());
    await K.pearl(0, ch.els[i]);
    await K.handOver();
  } });

  /* ============================================================
     w2 · Find everything that shows 1⁄4 (p5–6)
     No cards: each choice is the thing itself, standing on the board. The number is board
     lettering, the round one a thick glossy disc cut into four pieces, the glasses are the
     board's own glasses of water, the window a wooden window with four panes of glass.
     ============================================================ */
  /* shared paint for the disc and the window, made once */
  function paintObjects() {
    if (document.getElementById('poFace')) return;
    const lin = (id, x2, y2, stops) => '<linearGradient id="' + id + '" x1="0" y1="0" x2="' + x2 + '" y2="' + y2 + '">' +
      stops.map((t) => '<stop offset="' + t[0] + '" stop-color="' + t[1] + '"' + (t[2] == null ? '' : ' stop-opacity="' + t[2] + '"') + '/>').join('') + '</linearGradient>';
    const rad = (id, cx, cy, r, stops) => '<radialGradient id="' + id + '" gradientUnits="userSpaceOnUse" cx="' + cx + '" cy="' + cy + '" r="' + r + '">' +
      stops.map((t) => '<stop offset="' + t[0] + '" stop-color="' + t[1] + '"' + (t[2] == null ? '' : ' stop-opacity="' + t[2] + '"') + '/>').join('') + '</radialGradient>';
    document.body.insertAdjacentHTML('beforeend', '<svg width="0" height="0" style="position:absolute;left:0;top:0" aria-hidden="true" focusable="false"><defs>' +
      /* the disc (drawn in a 260 × 260 box, centre 130, 118, radius 108): lit from the top left */
      rad('poFace', 92, 70, 190, [[0, '#fffefa'], [0.5, '#fbf2dc'], [1, '#e9d6a8']]) +
      rad('poFaceTeal', 150, 40, 150, [[0, '#8ff7e6'], [0.45, '#2fd4bc'], [1, '#0c8d7e']]) +
      lin('poSide', 0, 1, [[0, '#e2cc98'], [1, '#a88647']]) +
      lin('poSideTeal', 0, 1, [[0, '#18a894'], [1, '#0a6a5f']]) +
      lin('poBevel', 1, 1, [[0, '#ffffff', 0.95], [0.4, '#ffffff', 0], [0.62, '#8a6224', 0], [1, '#8a6224', 0.42]]) +
      lin('poBevelTeal', 1, 1, [[0, '#ffffff', 0.8], [0.4, '#ffffff', 0], [0.62, '#04524a', 0], [1, '#04524a', 0.5]]) +
      '<radialGradient id="poGloss" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#ffffff" stop-opacity=".85"/><stop offset="1" stop-color="#ffffff" stop-opacity="0"/></radialGradient>' +
      /* the window: painted wood, clear panes with a little sky in them, one pane of teal glass */
      lin('poWood', 0, 1, [[0, '#e3a868'], [0.5, '#cf8d4f'], [1, '#b47237']]) +
      lin('poWoodBar', 0, 1, [[0, '#e8b47a'], [1, '#c4834a']]) +
      lin('poWoodBarV', 1, 0, [[0, '#e8b47a'], [1, '#c4834a']]) +
      lin('poSillTop', 0, 1, [[0, '#f0c085'], [1, '#d9a062']]) +
      lin('poSillFront', 0, 1, [[0, '#b97a3e'], [1, '#8f5520']]) +
      lin('poPane', 1, 1, [[0, '#f4fcff'], [0.45, '#d6f1fd'], [1, '#aedcf3']]) +
      lin('poPaneTeal', 1, 1, [[0, '#7ff3df'], [0.45, '#2cccb4'], [1, '#0e9785']]) +
      lin('poShadeT', 0, 1, [[0, '#5a2e08', 0.34], [1, '#5a2e08', 0]]) +
      lin('poShadeL', 1, 0, [[0, '#5a2e08', 0.26], [1, '#5a2e08', 0]]) +
      '</defs></svg>');
  }

  /* a round disc made of four chunky pieces, each with its own thickness, set together with
     hairline gaps; one piece is teal. Drawn back row first so the front pieces hide the back
     pieces' sides, except in the gap between them. */
  function discArt() {
    const id = G.uid('po'), cx = 130, cy = 112, R = 104, D = 3.6, T = 16;
    const r1 = (v) => Math.round(v * 10) / 10;
    /* the piece between angles a0 and a1 (degrees, clockwise from 3 o'clock), pushed out from
       the middle by D along its own bisector, and dropped by dy */
    const piece = (a0, a1, dy) => {
      const m = (a0 + a1) / 2 * Math.PI / 180, ox = cx + D * Math.cos(m), oy = cy + D * Math.sin(m) + dy;
      const p = (a) => [r1(ox + R * Math.cos(a * Math.PI / 180)), r1(oy + R * Math.sin(a * Math.PI / 180))];
      const A = p(a0), B = p(a1);
      return 'M' + r1(ox) + ' ' + r1(oy) + 'L' + A[0] + ' ' + A[1] + 'A' + R + ' ' + R + ' 0 0 1 ' + B[0] + ' ' + B[1] + 'Z';
    };
    const P = [[180, 270, false], [270, 360, true], [90, 180, false], [0, 90, false]];   // back left, back right (teal), front left, front right
    let s = '<svg viewBox="0 0 260 260" aria-hidden="true"><defs>';
    P.forEach((q, i) => { s += '<clipPath id="' + id + 'c' + i + '"><path d="' + piece(q[0], q[1], 0) + '"/></clipPath>'; });
    s += '<clipPath id="' + id + 'all">' + P.map((q) => '<path d="' + piece(q[0], q[1], 0) + '"/>').join('') + '</clipPath></defs>' +
      '<ellipse cx="' + cx + '" cy="' + (cy + R + T + 9) + '" rx="100" ry="11" fill="rgba(0,30,80,.32)" filter="url(#tinyBlur)"/>';
    P.forEach((q, i) => {
      const teal = q[2], ol = teal ? '#0a6157' : '#6b4d1c', face = piece(q[0], q[1], 0);
      /* its thickness, then its face; the face's edge is lit at the top left and shaded at the
         bottom right (an inner bevel), then outlined */
      s += '<path d="' + piece(q[0], q[1], T) + '" fill="url(#' + (teal ? 'poSideTeal' : 'poSide') + ')" stroke="' + ol + '" stroke-width="3.2" stroke-linejoin="round"/>' +
        '<path d="' + face + '" fill="url(#' + (teal ? 'poFaceTeal' : 'poFace') + ')"/>' +
        '<path d="' + face + '" fill="none" stroke="url(#' + (teal ? 'poBevelTeal' : 'poBevel') + ')" stroke-width="9" clip-path="url(#' + id + 'c' + i + ')"/>' +
        '<path d="' + face + '" fill="none" stroke="' + ol + '" stroke-width="3.2" stroke-linejoin="round"/>';
    });
    /* a glossy glare across the top of the pieces */
    s += '<g clip-path="url(#' + id + 'all)"><ellipse cx="' + (cx - 28) + '" cy="' + (cy - 56) + '" rx="74" ry="27" transform="rotate(-24 ' + (cx - 28) + ' ' + (cy - 56) + ')" fill="url(#poGloss)" opacity=".6"/>' +
      '<ellipse cx="' + (cx + 52) + '" cy="' + (cy - 60) + '" rx="26" ry="10" transform="rotate(38 ' + (cx + 52) + ' ' + (cy - 60) + ')" fill="url(#poGloss)" opacity=".55"/></g>' +
      '</svg>';
    return s;
  }

  /* a wooden window with four panes of glass; the bottom right pane is teal glass */
  function windowArt() {
    const id = G.uid('po');
    const X0 = 46, Y0 = 34, OW = 168, OH = 186, BAR = 14;           // the opening and the cross bars
    const pw = (OW - BAR) / 2, ph = (OH - BAR) / 2;
    const panes = [[X0, Y0, false], [X0 + pw + BAR, Y0, false], [X0, Y0 + ph + BAR, false], [X0 + pw + BAR, Y0 + ph + BAR, true]];
    let s = '<svg viewBox="0 0 260 290" aria-hidden="true"><defs>';
    panes.forEach((p, i) => { s += '<clipPath id="' + id + 'p' + i + '"><rect x="' + p[0] + '" y="' + p[1] + '" width="' + pw + '" height="' + ph + '"/></clipPath>'; });
    s += '</defs>' +
      '<ellipse cx="130" cy="276" rx="118" ry="10" fill="rgba(0,30,80,.3)" filter="url(#tinyBlur)"/>' +
      /* the frame */
      '<rect x="22" y="10" width="216" height="234" rx="9" fill="url(#poWood)" stroke="#6b3c17" stroke-width="4"/>' +
      '<path d="M27 238V18Q27 15 30 15H230" fill="none" stroke="#f6cd98" stroke-width="3" stroke-linecap="round" opacity=".9"/>' +
      /* a few lines of grain in the wood */
      '<g fill="none" stroke="#8d5121" stroke-opacity=".22" stroke-width="1.6" stroke-linecap="round">' +
      '<path d="M40 22Q90 19 130 23T222 21"/><path d="M60 27Q110 25 160 28T214 27"/>' +
      '<path d="M32 70Q35 120 31 170T34 228"/><path d="M226 60Q223 110 227 160T224 226"/></g>';
    /* the glass: clear panes with a little sky, the frame's shadow along the top and left, glare streaks */
    panes.forEach((p, i) => {
      const x = p[0], y = p[1], c = 'url(#' + id + 'p' + i + ')';
      s += '<rect x="' + x + '" y="' + y + '" width="' + pw + '" height="' + ph + '" fill="url(#' + (p[2] ? 'poPaneTeal' : 'poPane') + ')"/>' +
        '<g clip-path="' + c + '">' +
        '<path d="M' + (x + 34) + ' ' + y + 'h26l-150 150h-26z" fill="#ffffff" opacity="' + (p[2] ? 0.36 : 0.62) + '"/>' +
        '<path d="M' + (x + 72) + ' ' + y + 'h9l-150 150h-9z" fill="#ffffff" opacity="' + (p[2] ? 0.24 : 0.42) + '"/>' +
        '<rect x="' + x + '" y="' + y + '" width="' + pw + '" height="9" fill="url(#poShadeT)"/>' +
        '<rect x="' + x + '" y="' + y + '" width="8" height="' + ph + '" fill="url(#poShadeL)"/></g>';
    });
    s += '<rect x="' + X0 + '" y="' + Y0 + '" width="' + OW + '" height="' + OH + '" fill="none" stroke="#6b3c17" stroke-width="3.5"/>' +
      /* the cross bars, with a lit top and left edge */
      '<rect x="' + (X0 + pw) + '" y="' + Y0 + '" width="' + BAR + '" height="' + OH + '" fill="url(#poWoodBarV)" stroke="#6b3c17" stroke-width="2.5"/>' +
      '<rect x="' + X0 + '" y="' + (Y0 + ph) + '" width="' + OW + '" height="' + BAR + '" fill="url(#poWoodBar)" stroke="#6b3c17" stroke-width="2.5"/>' +
      '<path d="M' + (X0 + pw + 2.5) + ' ' + (Y0 + 2) + 'V' + (Y0 + ph) + 'M' + (X0 + pw + 2.5) + ' ' + (Y0 + ph + BAR) + 'V' + (Y0 + OH - 2) +
        'M' + (X0 + 2) + ' ' + (Y0 + ph + 2.5) + 'H' + (X0 + pw) + 'M' + (X0 + pw + BAR) + ' ' + (Y0 + ph + 2.5) + 'H' + (X0 + OW - 2) + '" stroke="#f6cd98" stroke-width="2" opacity=".85"/>' +
      /* the sill: a lit top and a shaded front */
      '<rect x="8" y="238" width="244" height="12" rx="4" fill="url(#poSillTop)" stroke="#6b3c17" stroke-width="3.5"/>' +
      '<rect x="12" y="249" width="236" height="14" rx="4" fill="url(#poSillFront)" stroke="#6b3c17" stroke-width="3.5"/>' +
      '<path d="M14 241H246" stroke="#fbe0b6" stroke-width="2" stroke-linecap="round" opacity=".9"/>' +
      '</svg>';
    return s;
  }

  /* one choice: a button holding the object itself (no card behind it). Returns the button. */
  function objectChoice(kind) {
    const b = UI.add('button', 'pobj po-' + kind.replace(/\d+$/, ''), '<span class="po-art"></span>');
    b.type = 'button';
    const art = b.firstChild;
    if (kind === 'num') {
      const f = UI.frac(1, 4, { size: 'big', parent: art });
      f.el.classList.add('po-frac');
    } else if (kind === 'disc') {
      art.innerHTML = discArt();
    } else if (kind === 'window') {
      art.innerHTML = windowArt();
    } else {
      const parts = kind === 'glass34' ? 4 : 5, shaded = kind === 'glass34' ? 3 : 1;
      const g = UI.bar({ parts, shaded, x: 80, y: 160, w: 160, h: 320, parent: art });
      g.el.setAttribute('aria-hidden', 'true');
      b._tank = g.tank;
    }
    return b;
  }
  const shadedAria = (n, d) => T('ariaShaded').replace('{n}', n).replace('{d}', d);
  const glassAria = (n, d) => T('ariaGlass').replace('{n}', n).replace('{d}', d);

  K.scene({ id: 'w2', sec: 'warmup', pearl: 1, async run() {
    await K.fresh();
    paintObjects();
    const kinds = ['num', 'disc', 'glass34', 'window', 'glass15'];
    const ok = [true, true, false, true, false];
    const arias = ['1/4', shadedAria(1, 4), glassAria(3, 4), shadedAria(1, 4), glassAria(1, 5)];
    /* centres, set so every object's shadow falls on one ground line (y 760) and the number
       sits level with the middle of the glasses */
    const xs = [345, 645, 960, 1275, 1590], ys = [605, 639, 600, 634, 600];
    const objs = kinds.map((k, i) => {
      const b = objectChoice(k);
      b.setAttribute('aria-label', arias[i]);
      UI.place(b, xs[i], ys[i]);
      gsap.set(b, { autoAlpha: 0 });
      return b;
    });

    /* one after another they rise into place; a glass's water rocks as it lands */
    const arrive = () => {
      const tl = gsap.timeline();
      objs.forEach((b, i) => {
        tl.fromTo(b, { autoAlpha: 0, scale: 0.55, y: 60 }, { autoAlpha: 1, scale: 1, y: 0, duration: M.dur(0.5), ease: 'back.out(1.5)' }, i * 0.11);
        if (b._tank) tl.add(() => { b._tank.agit = 1.1; }, i * 0.11 + M.dur(0.3));
      });
      return tl;
    };
    await K.say('w2Ask', { on: { everything: arrive } });

    const picked = new Set();
    let tried = false;
    /* "everything": after a pause the hand shows one still to find */
    const nudge = UI.Hand.arm(() => objs.find((c, i) => ok[i] && !picked.has(i)), { delay: P.NUDGE });
    try {
      while (picked.size < 3) {
        const i = await K.waitClick(objs, () => {
          if (G.opts.auto === 'wrong' && !tried) { tried = true; return 2; }
          return ok.findIndex((r, k) => r && !picked.has(k));
        });
        if (ok[i]) {
          picked.add(i);
          objs[i].disabled = true;
          UI.markRight(objs[i]);
          objs[i].classList.add('is-done');
        } else {
          K.spend(objs[i]);
          await K.wrong();
        }
      }
    } finally { nudge.stop(); }

    const rights = objs.filter((c, i) => ok[i]);
    await K.right('w2Right', { on: { 'all three': () => K.swell(rights, 1.1) } });
    await K.pearl(1, objs[3]);
    await K.handOver();
  } });

  /* ============================================================
     w3 · Are 3⁄11 and 5⁄11 like or unlike? (p7–8)
     After the right answer the two rules come one at a time, each in its own container in the
     middle of the board with its example below it:
       like   · both 11s are ringed, both glasses light their 11 parts, "Same denominator" comes
                in, then "→ like fractions".
       unlike · the like container fades and its glasses step back to the left half (a little
                smaller, faded, soft), then "Different denominators" comes in under the first
                one, 3⁄11 and 5⁄8 rise in below it on the right, 11 and 8 are ringed, then
                "→ unlike fractions".
       both   · the rule being said comes forward and the other one steps back, one and then
                the other; then both stay forward as the page turns.
     ============================================================ */
  K.scene({ id: 'w3', sec: 'warmup', pearl: 2, async run() {
    await K.fresh();
    /* two glasses, each with its fraction beside it */
    const Y = 598;
    const b1 = UI.bar({ parts: 11, shaded: 3, x: 615, y: Y, w: 170, h: 340 });
    const b2 = UI.bar({ parts: 11, shaded: 5, x: 1145, y: Y, w: 170, h: 340 });
    gsap.set([b1.el, b2.el], { autoAlpha: 0 });
    const f1 = UI.frac(3, 11, { color: 'teal', x: 805, y: Y, hidden: true });
    const f2 = UI.frac(5, 11, { color: 'teal', x: 1335, y: Y, hidden: true });
    const ch = UI.choices([{ html: T('like'), aria: T('like'), right: true }, { html: T('unlike'), aria: T('unlike') }],
      { kind: 'word', y: 850, w: 260, gap: 90 });

    /* ---- the explanation's marks, each hidden until the words that name it ---- */
    /* the two rule containers, one above the other in the middle of the board. Each is its own
       card. Their columns line up (each phrase ends at the same arrow, each meaning starts after
       it), and a card arrives snug round its phrase, opening out when its meaning is said. */
    const deck = UI.add('div', 'info-deck');
    const rule = (cls, kKey, vKey) => {
      const el = G.h('div', 'info', deck, '<div class="row ' + cls + '"><span class="k">' + T(kKey) +
        '</span><span class="arrow">→</span><span class="v">' + T(vKey) + '</span></div>');
      return { el, row: el.firstChild, k: el.querySelector('.k'), arrow: el.querySelector('.arrow'), v: el.querySelector('.v') };
    };
    const rL = rule('good', 'infoSame', 'infoLike'), rU = rule('bad', 'infoDiff', 'infoUnlike');
    const kw = Math.max(rL.k.offsetWidth, rU.k.offsetWidth), vw = Math.max(rL.v.offsetWidth, rU.v.offsetWidth);
    [rL, rU].forEach((r) => {
      const own = r.k.offsetWidth;
      r.k.style.minWidth = kw + 'px';
      r.v.style.minWidth = vw + 'px';
      r.full = r.el.offsetWidth;
      r.snug = r.full - r.row.offsetWidth + own;           // only the phrase, with the card's padding
      r.shift = own - kw;                                   // the phrase sits right in its column
      if (r.full && own) { gsap.set(r.el, { width: r.snug }); gsap.set(r.row, { x: r.shift }); }
    });
    UI.place(deck, 960, 282, true);
    gsap.set(deck, { xPercent: -50 });
    gsap.set([rL.el, rU.el, rL.arrow, rL.v, rU.arrow, rU.v], { autoAlpha: 0 });

    /* the unlike example: 3⁄11 and 5⁄8 on the right half. The numerators are the like pair's;
       only the second denominator changes. LX / UX: glass, fraction, glass, fraction centres
       of the like pair (on the left half once the unlike rule comes) and the unlike pair, both
       forward. A fraction sits close to its own glass (34px), further from the next glass (90px),
       and the pairs are further apart again (170px), so the board reads as two pairs. */
    const UY = 690, LX = [294, 455, 672, 833], UX = [1130, 1291, 1508, 1669];
    const u1 = UI.bar({ parts: 11, shaded: 3, x: UX[0], y: UY, w: 170, h: 340 });
    const u2 = UI.bar({ parts: 8, shaded: 5, x: UX[2], y: UY, w: 170, h: 340 });
    gsap.set([u1.el, u2.el], { autoAlpha: 0 });
    const g1 = UI.frac(3, 11, { color: 'teal', x: UX[1], y: UY, hidden: true });
    const g2 = UI.frac(5, 8, { color: 'teal', x: UX[3], y: UY, hidden: true });

    /* a ring round a denominator, inside its fraction so it moves and fades with it */
    const ring = (f, kind) => {
      const d = f.dEl, r = G.h('span', 'dring ' + kind, f.el);
      Object.assign(r.style, { left: (d.offsetLeft - 16) + 'px', top: (d.offsetTop - 6) + 'px',
        width: (d.offsetWidth + 32) + 'px', height: (d.offsetHeight + 12) + 'px' });
      gsap.set(r, { autoAlpha: 0 });
      return r;
    };
    const rf1 = ring(f1, 'same'), rf2 = ring(f2, 'same'), rg1 = ring(g1, 'diff'), rg2 = ring(g2, 'diff');
    /* it closes round the number with a bubble pop: one note twice for 11 and 11, two notes for 11 and 8 */
    const ringIn = (r, step, x) => gsap.timeline()
      .add(() => sfx().pop(step, { x }))
      .fromTo(r, { autoAlpha: 0, scale: 0.4 }, { autoAlpha: 1, scale: 1, duration: M.dur(0.42), ease: 'back.out(2.2)' }, 0);
    /* a glass lights every one of its parts, with a few bubbles */
    const lightParts = (b, x) => gsap.timeline().add(() => sfx().bubbles(3, { x })).add(b.glowAll(), 0);
    /* a rule container comes in */
    const ruleIn = (r) => gsap.timeline().add(() => sfx().swoosh()).add(UI.popIn(r.el, 0, { from: 0.8, y: 14 }), 0);
    /* the card opens out to its full width, its arrow slides out of the phrase and what it means
       lands, with a little chime */
    const meaningIn = (r) => gsap.timeline()
      .to(r.el, { width: r.full, duration: M.dur(0.5), ease: 'power2.inOut' }, 0)
      .to(r.row, { x: 0, duration: M.dur(0.5), ease: 'power2.inOut' }, 0)
      .fromTo(r.arrow, { autoAlpha: 0, x: -26 }, { autoAlpha: 1, x: 0, duration: M.dur(0.32), ease: 'power2.out' }, 0.2)
      .fromTo(r.v, { autoAlpha: 0, x: -14, scale: 0.7 }, { autoAlpha: 1, x: 0, scale: 1, duration: M.dur(0.45), ease: 'back.out(1.8)', transformOrigin: '0% 50%' }, 0.32)
      .add(() => {
        const b = G.Stage.box(r.v);
        sfx().sparkle(0, { x: b.cx });
        G.Fx.sparkle(b.x + b.w + 14, b.cy - 6, { scale: 0.45, ring: false });
      }, 0.55);
    /* a rule and its example step back, or come forward again. The card fades; the glasses go a
       little smaller, faded and soft (K.stepBack), drawing in toward their pair's middle so each
       pair keeps its own half, and each fraction goes with its glass. */
    const LIKE = { card: rL, gl: [b1, b2], fr: [f1, f2], X: LX }, UNLIKE = { card: rU, gl: [u1, u2], fr: [g1, g2], X: UX };
    const BACK = 0.8;
    const mid = (p) => (p.X[0] - p.gl[0].w / 2 + p.X[3] + p.fr[1].el.offsetWidth / 2) / 2;
    const stage = (p, back, dur) => {
      const c = mid(p), s = back ? BACK : 1, at = (x) => c + (x - c) * s;
      const tl = gsap.timeline().to(p.card.el, { autoAlpha: back ? 0.3 : 1, duration: M.dur(0.55), ease: 'power1.inOut' }, 0);
      p.gl.forEach((g, i) => {
        const x = at(p.X[2 * i]) - g.w * s / 2, y = UY - g.h * s / 2, w = [{ el: p.fr[i].el, x: at(p.X[2 * i + 1]), y: UY }];
        tl.add(back ? K.stepBack(g.tank, x, y, { s, dur, with: w }) : K.stepFront(g.tank, x, y, { dur, with: w }), 0.04 * i);
      });
      return tl;
    };
    /* "Now, ...": the like rule fades and its glasses step back to the left half, making room
       for the unlike pair */
    const likeAside = () => { sfx().whoosh(0.9, { from: 960, to: mid(LIKE), v: 0.35 }); return stage(LIKE, true, 0.95); };
    /* the recap's spotlight: the rule being said comes forward and the other one steps back */
    const spot = (lit, dim) => {
      sfx().whoosh(0.6, { from: dim ? mid(dim) : 960, to: mid(lit), v: 0.22 });
      const tl = gsap.timeline().add(stage(lit, false), 0);
      return dim ? tl.add(stage(dim, true), 0) : tl;
    };
    /* the answer buttons sink away once "Correct." has been heard: the board is the lesson's now */
    const buttonsAway = () => gsap.to(ch.els, { autoAlpha: 0, y: 40, duration: M.dur(0.45), ease: 'power2.in', stagger: 0.06, delay: M.dur(0.55) });

    const showPair = () => gsap.timeline()
      .add(b1.drawIn(), 0).add(UI.popIn(f1.el), 0.3)
      .add(b2.drawIn(), 0.45).add(UI.popIn(f2.el), 0.75);
    await K.say('w3Ask', { on: {
      fractions: showPair,
      '3/11': () => K.swell(f1.el, 1.15),
      '5/11': () => K.swell(f2.el, 1.15),
      /* each answer comes up as it is named */
      like: () => UI.popIn(ch.els[0], 0, { from: 0.4, y: 30 }),
      unlike: () => UI.popIn(ch.els[1], 0, { from: 0.4, y: 30 })
    } });
    await K.pickRight(ch);

    /* 1 · like: "The denominators of both fractions are the same. These are called like fractions." */
    await K.right('w3Right', { on: {
      correct: buttonsAway,
      denominators: () => gsap.timeline().add(ringIn(rf1, 2, 805), 0).add(ringIn(rf2, 2, 1335), 0.22),
      'both fractions': () => gsap.timeline().add(lightParts(b1, 615), 0).add(lightParts(b2, 1145), 0),
      'the same': () => ruleIn(rL),
      'like fractions': () => meaningIn(rL)
    } });
    await K.wait(P.LOOK);

    /* 2 · unlike: the like rule fades and its glasses step back; the unlike rule comes in under
       it, in the middle, then its example below: "...different? Look at 3⁄11 and 5⁄8. Their
       denominators, 11 and 8, are different. These are called unlike fractions." */
    await K.say('w3Unlike', { on: {
      now: likeAside,
      different: () => ruleIn(rU),
      '3/11': () => gsap.timeline().add(u1.drawIn(), 0).add(UI.popIn(g1.el), 0.3),
      '5/8': () => gsap.timeline().add(u2.drawIn(), 0).add(UI.popIn(g2.el), 0.3),
      '11': () => gsap.timeline().add(ringIn(rg1, 0, UX[1]), 0).add(lightParts(u1, UX[0]), 0.05),
      '8': () => gsap.timeline().add(ringIn(rg2, 3, UX[3]), 0).add(lightParts(u2, UX[2]), 0.05),
      'unlike fractions': () => meaningIn(rU)
    } });
    await K.wait(P.LOOK);

    /* 3 · both, one at a time: the rule being said comes forward, the other steps back; then both
       stay forward */
    await K.say('w3Sum', { on: {
      same: () => spot(LIKE, UNLIKE),
      'like fractions': () => K.swell(rL.el, 1.06),
      different: () => spot(UNLIKE, LIKE),
      'unlike fractions': () => K.swell(rU.el, 1.06)
    } });
    await K.anim(spot(LIKE));
    await K.pearl(2, rL.el);
    await K.handOver();
  } });

  /* ============================================================
     w4 · Sort these pairs: like or unlike? (p9–10)
     Drag a pair into a bin, or tap a pair and then a bin.
     ============================================================ */
  function makeSorter(pairs, bins) {
    let waiter = null, picked = null, drag = null;
    const hs = [];
    const on = (el, type, fn) => { el.addEventListener(type, fn); hs.push([el, type, fn]); };
    const clearPick = () => { if (picked) picked.el.classList.remove('is-picked'); picked = null; };
    const hover = (b) => bins.forEach((x) => x.el.classList.toggle('is-hover', x === b));
    const binAt = (pt) => bins.find((b) => {
      const r = G.Stage.box(b.el);
      return pt.x >= r.x && pt.x <= r.x + r.w && pt.y >= r.y && pt.y <= r.y + r.h;
    });
    const emit = (pair, bin) => {
      if (!waiter) return;
      const w = waiter; waiter = null;
      clearPick(); hover(null);
      w({ pair, bin });
    };
    pairs.forEach((p) => {
      on(p.el, 'pointerdown', (e) => {
        if (p.done || !waiter) return;
        e.preventDefault();
        try { p.el.setPointerCapture(e.pointerId); } catch (err) { /* noop */ }
        const s = G.Stage.toStage(e.clientX, e.clientY);
        drag = { p, id: e.pointerId, sx: s.x, sy: s.y, moved: false };
        G.bus.emit('touch');
      });
      on(p.el, 'pointermove', (e) => {
        if (!drag || drag.p !== p || e.pointerId !== drag.id) return;
        const s = G.Stage.toStage(e.clientX, e.clientY);
        const dx = s.x - drag.sx, dy = s.y - drag.sy;
        if (!drag.moved && Math.hypot(dx, dy) < 10) return;
        if (!drag.moved) {
          drag.moved = true;
          clearPick();
          p.el.classList.add('is-lifted');
          sfx().pop();
          gsap.killTweensOf(p.el);
        }
        gsap.set(p.el, { x: dx, y: dy, scale: 1.08, rotation: G.clamp(dx * 0.02, -6, 6) });
        hover(binAt(s));
      });
      const up = (e) => {
        if (!drag || drag.p !== p) return;
        const d = drag; drag = null;
        p.el.classList.remove('is-lifted');
        if (!d.moved) return;
        p.justDragged = true;
        setTimeout(() => { p.justDragged = false; }, 60);
        const b = binAt(G.Stage.toStage(e.clientX, e.clientY));
        hover(null);
        if (b && waiter) emit(p, b);
        else gsap.to(p.el, { x: 0, y: 0, scale: 1, rotation: 0, duration: M.dur(0.4), ease: 'power2.inOut' });
      };
      on(p.el, 'pointerup', up);
      on(p.el, 'pointercancel', up);
      on(p.el, 'click', () => {
        if (p.done || p.justDragged || !waiter) return;
        sfx().tap(); G.bus.emit('touch');
        if (picked === p) { clearPick(); return; }
        clearPick();
        picked = p;
        p.el.classList.add('is-picked');
        gsap.fromTo(p.el, { scale: 1 }, { scale: 1.06, duration: 0.14, yoyo: true, repeat: 1 });
      });
    });
    bins.forEach((b) => on(b.el, 'click', () => {
      if (!picked || !waiter) return;
      sfx().tap(); G.bus.emit('touch');
      emit(picked, b);
    }));
    return {
      next() { return Flow.until(new Promise((r) => { waiter = r; })); },
      autoDrop(p, b) {
        G.autoDelay(900).then(() => {
          if (!waiter || !p.el.isConnected) return;
          p.el.click();
          return G.autoDelay(450).then(() => { if (b.el.isConnected) b.el.click(); });
        });
      },
      stop() { hs.forEach(([el, t, f]) => el.removeEventListener(t, f)); waiter = null; }
    };
  }

  K.scene({ id: 'w4', sec: 'warmup', pearl: 3, async run() {
    await K.fresh();
    const data = [[3, 5, 3, 8, false], [2, 9, 5, 9, true], [4, 7, 4, 9, false], [1, 10, 9, 10, true]];
    /* bins first, so pairs dropped in them sit on top */
    const bins = [
      { like: true, x: 620, n: 0, el: UI.add('button', 'bin like', '<span class="bin-lbl">' + T('likeFractions') + '</span>') },
      { like: false, x: 1300, n: 0, el: UI.add('button', 'bin unlike', '<span class="bin-lbl">' + T('unlikeFractions') + '</span>') }
    ];
    bins.forEach((b) => {
      b.el.type = 'button';
      b.el.setAttribute('aria-label', b.el.textContent);
      UI.place(b.el, b.x, 770);
      gsap.set(b.el, { autoAlpha: 0 });
    });
    const xs = [450, 790, 1130, 1470];
    const pairs = data.map((d, i) => {
      const el = UI.add('button', 'pair', F(d[0], d[1]) + F(d[2], d[3]));
      el.type = 'button';
      el.setAttribute('aria-label', d[0] + '/' + d[1] + ', ' + d[2] + '/' + d[3]);
      UI.place(el, xs[i], 400);
      gsap.set(el, { autoAlpha: 0 });
      return { el, like: d[4], home: { x: xs[i], y: 400 }, done: false };
    });

    await K.say('w4Ask', { on: {
      pairs: () => gsap.fromTo(pairs.map((p) => p.el), { autoAlpha: 0, scale: 0.4, y: -30 },
        { autoAlpha: 1, scale: 1, y: 0, duration: M.dur(0.42), ease: 'back.out(1.7)', stagger: 0.1 }),
      unlike: () => gsap.fromTo(bins.map((b) => b.el), { autoAlpha: 0, y: 80 },
        { autoAlpha: 1, y: 0, duration: M.dur(0.5), ease: 'back.out(1.3)', stagger: 0.12 })
    } });

    const dock = async (p, bin) => {
      p.done = true;
      p.el.disabled = true;
      p.el.classList.remove('is-picked', 'is-lifted');
      p.el.classList.add('is-right', 'is-done');
      const slot = { x: bin.x + (bin.n === 0 ? -148 : 148), y: 738 };
      bin.n++;
      sfx().right();
      await K.anim(gsap.to(p.el, { x: slot.x - p.home.x, y: slot.y - p.home.y, scale: 0.86, rotation: 0, duration: M.dur(0.45), ease: 'back.out(1.4)' }));
      const c = K.at(p.el);
      G.Fx.burst(c.x, c.y, { n: 10, spread: 130 });
      UI.badge(p.el, true);
    };
    const bounce = async (p) => {
      p.el.classList.remove('is-picked');
      p.el.classList.add('is-wrong');
      const bd = UI.badge(p.el, false);
      sfx().wrong();
      await K.anim(gsap.timeline()
        .to(p.el, { rotation: -8, duration: 0.08 })
        .to(p.el, { rotation: 7, duration: 0.09 })
        .to(p.el, { rotation: -4, duration: 0.08 })
        .to(p.el, { x: 0, y: 0, scale: 1, rotation: 0, duration: M.dur(0.45), ease: 'power2.inOut' }));
      setTimeout(() => { p.el.classList.remove('is-wrong'); bd.remove(); }, 600 / Flow.speed);
    };

    const sorter = makeSorter(pairs, bins);
    const nudge = UI.Hand.arm(() => {
      const p = pairs.find((q) => !q.done);
      return p ? { from: p.el, to: { x: 960, y: 760 } } : null;
    }, { delay: P.NUDGE });
    let tried = false;
    try {
      while (pairs.some((p) => !p.done)) {
        if (G.opts.auto) {
          const p = pairs.find((q) => !q.done);
          const wrongFirst = G.opts.auto === 'wrong' && !tried;
          tried = true;
          sorter.autoDrop(p, bins.find((b) => (b.like === p.like) !== wrongFirst));
        }
        const a = await sorter.next();
        if (a.bin.like === a.pair.like) await dock(a.pair, a.bin);
        else { await bounce(a.pair); await K.wrong(); }
      }
    } finally { nudge.stop(); sorter.stop(); }

    await K.right('w4Right', { on: {
      'well done': () => bins.forEach((b) => { const c = K.at(b.el); G.Fx.burst(c.x, c.y - 40, { n: 12, spread: 220 }); })
    } });
    await K.pearl(3, bins[0].el);
    await K.handOver();
  } });

  /* ============================================================
     w5 · A memory game: flip two cards at a time, find the like pairs (p11–13)
     A real memory game, so it gives no hints: no hand pointing at a card, no spoken clue, nothing
     lit on the cards. The cards are dealt in a new order every game. A pair that isn't like stays
     face up a moment, so it can be remembered, then turns back over; a like pair turns green.
     ============================================================ */
  K.scene({ id: 'w5', sec: 'warmup', pearl: 4, async run() {
    await K.fresh();
    const vals = [[1, 12], [3, 8], [2, 5], [4, 5], [7, 8], [1, 3], [5, 12], [2, 3]];
    const pairs = [[0, 6], [1, 4], [2, 3], [5, 7]];          // the like pairs, by index in vals
    const pos = [[636, 430], [852, 430], [1068, 430], [1284, 430], [636, 690], [852, 690], [1068, 690], [1284, 690]];
    /* the deal: which value lies in each place (cards are built in reading order, for the keyboard) */
    const deal = G.shuffle(vals.map((v, i) => i));
    const cards = pos.map((at, k) => {
      const vi = deal[k], v = vals[vi];
      const el = UI.add('button', 'mcard', '<div class="mc-in"><div class="mc-b">?</div><div class="mc-f">' + F(v[0], v[1]) + '</div></div>');
      el.type = 'button';
      el.setAttribute('aria-label', T('cardHidden'));
      UI.place(el, at[0], at[1]);
      gsap.set(el, { autoAlpha: 0 });
      return { el, inner: el.querySelector('.mc-in'), at, vi, n: v[0], d: v[1], up: false, done: false };
    });
    const els = cards.map((c) => c.el);
    const flip = (c, up) => {
      c.up = up;
      sfx().flip({ el: c.el });
      c.el.setAttribute('aria-label', up ? c.n + '/' + c.d : T('cardHidden'));
      return gsap.to(c.inner, { rotationY: up ? 180 : 0, duration: M.dur(0.45), ease: 'power2.inOut' });
    };

    await K.say('w5Ask', { on: {
      cards: () => gsap.fromTo(els, { autoAlpha: 0, scale: 0.3, rotation: -12 },
        { autoAlpha: 1, scale: 1, rotation: 0, duration: M.dur(0.45), ease: 'back.out(1.6)', stagger: { each: 0.06, from: 'random' } })
    } });

    let misses = 0, matched = 0;
    const autoPick = (first) => () => {
      if (!first) return cards.findIndex((c) => !c.done && !c.up);
      const missTry = G.opts.auto === 'wrong' && misses === 0;
      return cards.findIndex((c) => !c.done && !c.up && (missTry ? c.d !== first.d : c.d === first.d));
    };
    G.bus.emit('await', true);                     // the game waits on the learner: the fish may think, then doze
    try {
      while (matched < 4) {
        const a = cards[await K.waitClick(els, autoPick(null))];
        a.el.disabled = true;
        await K.anim(flip(a, true));
        const b = cards[await K.waitClick(els, autoPick(a))];
        b.el.disabled = true;
        await K.anim(flip(b, true));
        if (a.d === b.d) {
          a.done = b.done = true;
          matched++;
          [a, b].forEach((c) => c.el.classList.add('is-right', 'is-done'));
          sfx().right();
          [a, b].forEach((c) => { const p = K.at(c.el); G.Fx.burst(p.x, p.y, { n: 8, spread: 120 }); });
          K.swell([a.el, b.el], 1.08);
        } else {
          /* not a like pair, and that's all: a soft "not these two", both stay up a moment to be
             remembered, then turn back over. No red, no shake, no spoken clue. */
          misses++;
          sfx().miss({ el: b.el });
          await K.wait(P.PEEK);
          await K.anim(gsap.timeline().add(flip(a, false), 0).add(flip(b, false), 0.05));
          a.el.disabled = false; b.el.disabled = false;
        }
      }
    } finally { G.bus.emit('await', false); }

    /* the pairs gather into four green holders */
    const gx = [450, 790, 1130, 1470];
    const card = (vi) => cards.find((c) => c.vi === vi);
    const holders = pairs.map((g, k) => {
      const el = UI.add('div', 'mpair', F(vals[g[0]][0], vals[g[0]][1]) + F(vals[g[1]][0], vals[g[1]][1]));
      UI.place(el, gx[k], 600);
      gsap.set(el, { autoAlpha: 0 });
      return el;
    });
    const tl = gsap.timeline();
    tl.add(() => sfx().swoosh(), 0);
    pairs.forEach((g, k) => g.forEach((vi, j) => {
      const c = card(vi);
      tl.to(c.el, { x: gx[k] + (j ? 62 : -62) - c.at[0], y: 600 - c.at[1], scale: 0.82, duration: M.dur(0.6), ease: 'power2.inOut' }, k * 0.1);
    }));
    tl.to(els, { autoAlpha: 0, duration: M.dur(0.25) }, '>-0.05');
    tl.fromTo(holders, { autoAlpha: 0, scale: 0.9 }, { autoAlpha: 1, scale: 1, duration: M.dur(0.35), ease: 'back.out(2)', stagger: 0.06 }, '<');
    await K.anim(tl);

    /* the end of the warm-up: praise, then the line */
    await K.praise();
    await K.say('w5Right', { mood: 'happy' });
    await K.pearl(4, holders[1]);
    await K.handOver();
  } });
})();
