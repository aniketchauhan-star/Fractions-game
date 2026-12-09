/* tank.js — glass tanks with real-feeling water.
   Water is computed as polygons: the tank interior clipped by a world-horizontal
   surface whose height is solved from the volume, so water stays level when a
   tank tilts. Layers of different colours stack; pours move volume between tanks. */
(function () {
  'use strict';
  const G = window.G, M = G.M, Flow = G.Flow;

  /* surf: the top of the water seen from a little above, a lighter tint of the body */
  const COL = (G.WATER = {
    teal: { fill: 'url(#wTeal)', solid: '#22cdb7', fade: '#bdf2e9', deep: '#0d9684', surf: '#93f3e3' },
    blue: { fill: 'url(#wBlue)', solid: '#4a7cf6', fade: '#cddbff', deep: '#1d40bd', surf: '#a7c2ff' },
    purple: { fill: 'url(#wPurple)', solid: '#9a66f2', fade: '#e3d4ff', deep: '#5d2fbd', surf: '#d0b6ff' },
    coral: { fill: 'url(#wCoral)', solid: '#f4675a', fade: '#ffd3cd', deep: '#cc3830', surf: '#ffb7ad' }
  });

  /* shared paint for every glass: walls, floor, highlights and the water's depth */
  (function paint() {
    const host = G.s('svg', { width: 0, height: 0, style: 'position:absolute;left:0;top:0', 'aria-hidden': 'true', focusable: 'false' }, document.body);
    const defs = G.s('defs', null, host);
    const lin = (id, x2, y2, stops) => {
      const lg = G.s('linearGradient', { id, x1: 0, y1: 0, x2, y2 }, defs);
      stops.forEach((s) => G.s('stop', { offset: s[0], 'stop-color': s[1], 'stop-opacity': s[2] }, lg));
    };
    /* the glass body: bright at the edges where light skims the curve, clearer in the middle */
    lin('tkBack', 1, 0, [[0, '#ffffff', 0.66], [0.1, '#effbff', 0.4], [0.32, '#e2f7ff', 0.23], [0.62, '#e2f7ff', 0.19], [0.86, '#effbff', 0.32], [1, '#ffffff', 0.62]]);
    lin('tkWallL', 1, 0, [[0, '#ffffff', 0.85], [1, '#e2f7ff', 0.32]]);
    lin('tkWallR', 1, 0, [[0, '#e2f7ff', 0.3], [1, '#ffffff', 0.8]]);
    lin('tkBase', 0, 1, [[0, '#ffffff', 0.85], [0.45, '#dcf5ff', 0.6], [1, '#b4e4fa', 0.75]]);
    lin('tkFloor', 0, 1, [[0, '#ffffff', 0.12], [1, '#ffffff', 0.35]]);
    /* water: a lit band under the surface, darker towards the floor */
    lin('tkDepth', 0, 1, [[0, '#ffffff', 0.2], [0.14, '#ffffff', 0], [0.55, '#062a6e', 0.05], [1, '#03205a', 0.32]]);
    lin('tkSheen', 0, 1, [[0, '#ffffff', 0], [0.1, '#ffffff', 0.95], [0.72, '#ffffff', 0.6], [1, '#ffffff', 0]]);
    lin('tkRim', 0, 1, [[0, '#ffffff', 0.95], [1, '#d6f4ff', 0.55]]);
    /* a counting coin: gold, lit from the top left */
    const coin = G.s('radialGradient', { id: 'tkCoin', cx: 0.38, cy: 0.3, r: 0.78 }, defs);
    [[0, '#fff7cc'], [0.42, '#ffd94d'], [1, '#f0a200']].forEach((s) => G.s('stop', { offset: s[0], 'stop-color': s[1] }, coin));
  })();

  /* braces beside a glass while a fraction is taken apart: the numerator's green, the denominator's purple */
  const MARK = {
    num: { ink: '#45ecb6', ol: '#0a5c3f' },
    den: { ink: '#bd9bff', ol: '#3d1a93' }
  };

  /* ---------- geometry ---------- */
  function clipHalf(poly, nx, ny, c) {
    const out = [];
    for (let i = 0; i < poly.length; i++) {
      const a = poly[i], b = poly[(i + 1) % poly.length];
      const da = nx * a[0] + ny * a[1] - c, db = nx * b[0] + ny * b[1] - c;
      if (da <= 0) out.push(a);
      if ((da <= 0) !== (db <= 0)) { const t = da / (da - db); out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); }
    }
    return out;
  }
  function area(p) {
    let s = 0;
    for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length]; s += a[0] * b[1] - b[0] * a[1]; }
    return Math.abs(s) / 2;
  }
  /* the edge of poly that lies on the cut line n·p = c, as [left, right] (or null) */
  function chordOf(poly, nx, ny, c) {
    for (let i = 0; i < poly.length; i++) {
      const a = poly[i], b = poly[(i + 1) % poly.length];
      if (Math.abs(nx * a[0] + ny * a[1] - c) < 0.6 && Math.abs(nx * b[0] + ny * b[1] - c) < 0.6 && Math.hypot(b[0] - a[0], b[1] - a[1]) > 2) {
        return { i, ab: (-ny * a[0] + nx * a[1]) <= (-ny * b[0] + nx * b[1]) ? [a, b] : [b, a] };
      }
    }
    return null;
  }
  /* bow the cut edge into the near half of a level ellipse (a boundary seen from a little above) */
  function bow(poly, nx, ny, c, ry) {
    const ch = chordOf(poly, nx, ny, c);
    if (!ch) return poly;
    const a = poly[ch.i], b = poly[(ch.i + 1) % poly.length];
    const K = 14, pts = [];
    for (let k = 1; k < K; k++) {
      const u = k / K, off = ry * 2 * Math.sqrt(u * (1 - u));
      pts.push([a[0] + (b[0] - a[0]) * u - nx * off, a[1] + (b[1] - a[1]) * u - ny * off]);
    }
    return poly.slice(0, ch.i + 1).concat(pts, poly.slice(ch.i + 1));
  }
  const f1 = (v) => Math.round(v * 10) / 10;
  const pts = (P) => P.map((p) => f1(p[0]) + ',' + f1(p[1])).join(' ');
  const line = (P) => 'M' + P.map((p) => f1(p[0]) + ' ' + f1(p[1])).join('L');
  /* half an ellipse from its left end to its right: 'front' bows down, 'back' bows up */
  const arc = (cx, cy, rx, ry, side) => 'M' + f1(cx - rx) + ' ' + f1(cy) + 'A' + f1(rx) + ' ' + f1(ry) + ' 0 0 ' + (side === 'front' ? 0 : 1) + ' ' + f1(cx + rx) + ' ' + f1(cy);
  const cloneL = (L) => L.map((l) => ({ n: l.n, c: l.c, faded: !!l.faded }));
  function removeTop(L, n) {
    const out = cloneL(L); let r = n;
    for (let i = out.length - 1; i >= 0 && r > 1e-6; i--) { const take = Math.min(out[i].n, r); out[i].n -= take; r -= take; }
    return out.filter((l) => l.n > 1e-4);
  }
  function addTop(L, n, c) {
    const out = cloneL(L); const top = out[out.length - 1];
    if (top && top.c === c && !top.faded) top.n += n; else out.push({ n, c, faded: false });
    return out;
  }
  G.layersRemoveTop = removeTop; G.layersAddTop = addTop;

  /* ============================================================ */
  class Tank {
    constructor(o) {
      this.parts = o.parts;
      this.w = o.w || 190; this.h = o.h || 420;
      this.x = o.x; this.y = o.y;
      this.layers = cloneL(o.layers || []);
      /* a round glass seen from a little above: the rim, every level line and the water's
         surface are ellipses with the same squash (ery : outer radius) */
      const t = 9, W = this.w, H = this.h;
      const ery = Math.max(5, Math.round(W * 0.07));
      const baseT = Math.round(G.clamp(W * 0.075, 6, 15));
      const g = (this.g = { t, ery, baseT, x0: t + 2, x1: W - t - 2, yRim: ery + 7, yBot: H - ery - baseT - 3 });
      g.inW = g.x1 - g.x0;
      g.orx = W / 2 - 3;
      g.irx = g.inW / 2;
      g.iry = ery * g.irx / g.orx;
      g.yB = g.yBot + baseT;                       // centre of the outer foot ellipse
      g.yFull = g.yRim + g.iry + 10;
      g.partH = (g.yBot - g.yFull) / this.parts;
      g.partA = g.inW * g.partH;
      this.R = [[g.x0, g.yRim], [g.x1, g.yRim], [g.x1, g.yBot], [g.x0, g.yBot]];
      this.pose = { x: 0, y: 0, rot: 0, s: 1 };
      this.dir = 1;
      this.wavePh = Math.random() * 6.28;
      this.agit = 0;
      this.bubs = [];
      this._build(o.parent || G.UI.board);
      this.setDir(1);
      this.render();
      if (o.hidden) gsap.set(this.el, { autoAlpha: 0 });
      Tank.live.add(this);
    }

    _build(parent) {
      const W = this.w, H = this.h, g = this.g, id = (this.id = G.uid('tk'));
      const el = (this.el = G.h('div', 'tank', parent));
      Object.assign(el.style, { left: this.x + 'px', top: this.y + 'px', width: W + 'px', height: H + 'px' });
      el.setAttribute('aria-label', G.T('tankLabel'));
      const svg = (this.svg = G.s('svg', { width: W, height: H, viewBox: '0 0 ' + W + ' ' + H, style: 'left:0;top:0' }, el));
      const defs = G.s('defs', null, svg);
      const cx = W / 2, wide = { fill: 'none', 'stroke-linecap': 'round' };
      /* inside the glass: straight walls down to the near half of the floor ellipse */
      const cp = G.s('clipPath', { id: id + 'c' }, defs);
      G.s('path', { d: 'M' + g.x0 + ' ' + f1(g.yRim - g.iry - 2) + 'H' + g.x1 + 'V' + g.yBot + 'A' + f1(g.irx) + ' ' + f1(g.iry) + ' 0 0 1 ' + g.x0 + ' ' + g.yBot + 'Z' }, cp);
      /* the water itself (for the light ripples) */
      const wc = G.s('clipPath', { id: id + 'w' }, defs);
      this.wClip = G.s('polygon', null, wc);
      const body = this._body(0);

      this.shadow = G.s('ellipse', { cx, cy: f1(g.yB + g.ery + 3), rx: f1(W * 0.5), ry: Math.max(7, g.ery), fill: 'rgba(0,30,80,.32)', filter: 'url(#tinyBlur)' }, svg);
      /* light thrown through the water onto the sand */
      this.glowFloor = G.s('ellipse', { cx, cy: f1(g.yB + g.ery + 2), rx: f1(W * 0.34), ry: Math.max(4, g.ery * 0.55), opacity: 0, filter: 'url(#tinyBlur)' }, svg);

      /* the back of the glass: the far wall, a reflection on it, the floor, the rim's far edge */
      this.back = G.s('g', null, svg);
      G.s('path', { d: body, fill: 'url(#tkBack)' }, this.back);
      G.s('rect', { x: f1(g.x1 - g.inW * 0.2), y: f1(g.yRim + g.iry + 10), width: f1(Math.max(3, g.inW * 0.05)), height: f1(Math.max(10, (g.yBot - g.yRim) * 0.6)), rx: 2, fill: 'url(#tkSheen)', opacity: 0.3 }, this.back);
      G.s('ellipse', { cx, cy: g.yBot, rx: f1(g.irx), ry: f1(g.iry), fill: 'url(#tkFloor)', stroke: 'rgba(255,255,255,.55)', 'stroke-width': 2 }, this.back);
      G.s('path', Object.assign({ d: arc(cx, g.yRim, g.irx, g.iry, 'back'), stroke: 'rgba(255,255,255,.65)', 'stroke-width': 2 }, wide), this.back);

      this.memG = G.s('g', { opacity: 0.42, 'clip-path': 'url(#' + id + 'c)' }, svg);
      this.waterG = G.s('g', { 'clip-path': 'url(#' + id + 'c)' }, svg);
      this.polyG = G.s('g', null, this.waterG);
      this.polys = [];
      this.depth = G.s('polygon', { fill: 'url(#tkDepth)' }, this.waterG);
      this.caus = G.s('g', Object.assign({ 'clip-path': 'url(#' + id + 'w)', stroke: '#ffffff', 'stroke-linejoin': 'round' }, wide), this.waterG);
      this.causEls = [];
      /* broken strokes, so the light reads as glints and never as extra part lines */
      for (let i = 0; i < 4; i++) this.causEls.push(G.s('path', { 'stroke-width': i < 2 ? 2.4 : 1.6, 'stroke-dasharray': i < 2 ? '9 15' : '5 19' }, this.caus));
      this.bubG = G.s('g', { fill: 'rgba(255,255,255,.32)', stroke: 'rgba(255,255,255,.85)', 'stroke-width': 1.3 }, this.waterG);
      /* the top of the water: a lit ellipse, a bright near edge (the meniscus), a glint */
      this.surfG = G.s('g', null, this.waterG);
      this.surfFill = G.s('polygon', { opacity: 0.94 }, this.surfG);
      this.surfBack = G.s('path', Object.assign({ stroke: 'rgba(255,255,255,.6)', 'stroke-width': 2 }, wide), this.surfG);
      this.surfSoft = G.s('path', Object.assign({ stroke: 'rgba(255,255,255,.3)', 'stroke-width': 8 }, wide), this.surfG);
      this.surf = G.s('path', Object.assign({ stroke: 'rgba(255,255,255,.95)', 'stroke-width': 3, 'stroke-linejoin': 'round' }, wide), this.surfG);
      this.glint = G.s('path', Object.assign({ stroke: '#ffffff', 'stroke-width': 3.4, opacity: 0.8 }, wide), this.surfG);
      this.flashG = G.s('g', { 'clip-path': 'url(#' + id + 'c)' }, svg);
      /* the part lines: the near half of each level ellipse, with a hairline shadow under it */
      this.linesG = G.s('g', wide, svg);
      for (let k = 1; k < this.parts; k++) {
        const d = arc(cx, g.yBot - k * g.partH, g.irx, g.iry, 'front');
        G.s('path', { d, stroke: 'rgba(8,48,110,.3)', 'stroke-width': 2.4, transform: 'translate(0 1.8)' }, this.linesG);
        G.s('path', { d, stroke: 'rgba(255,255,255,.93)', 'stroke-width': 2.6 }, this.linesG);
      }

      /* the front of the glass: its edge, the walls' thickness, the heavy foot, highlights, the lip */
      this.front = G.s('g', null, svg);
      G.s('path', { d: body, fill: 'none', stroke: 'rgba(6,55,115,.42)', 'stroke-width': 7 }, this.front);
      this.walls = G.s('g', null, this.front);
      G.s('rect', { x: 3, y: g.yRim, width: g.x0 - 3, height: g.yBot - g.yRim, fill: 'url(#tkWallL)' }, this.walls);
      G.s('rect', { x: g.x1, y: g.yRim, width: W - 3 - g.x1, height: g.yBot - g.yRim, fill: 'url(#tkWallR)' }, this.walls);
      const footD = 'M3 ' + g.yBot + 'H' + g.x0 + 'A' + f1(g.irx) + ' ' + f1(g.iry) + ' 0 0 0 ' + g.x1 + ' ' + g.yBot + 'H' + (W - 3) + 'V' + g.yB + 'A' + f1(g.orx) + ' ' + g.ery + ' 0 0 1 3 ' + g.yB + 'Z';
      this.base = G.s('g', null, this.front);
      G.s('path', { d: footD, fill: 'url(#tkBase)' }, this.base);
      this.footTint = G.s('path', { d: footD, opacity: 0 }, this.base);
      G.s('path', Object.assign({ d: arc(cx, g.yBot, g.irx, g.iry, 'front'), stroke: 'rgba(255,255,255,.8)', 'stroke-width': 2.2 }, wide), this.base);
      G.s('path', Object.assign({ d: 'M' + f1(cx - g.orx * 0.78) + ' ' + f1(g.yB + g.ery * 0.62) + 'Q' + f1(cx - g.orx * 0.45) + ' ' + f1(g.yB + g.ery * 1.02) + ' ' + f1(cx - g.orx * 0.12) + ' ' + f1(g.yB + g.ery * 1.02), stroke: '#ffffff', 'stroke-width': 2.6, opacity: 0.85 }, wide), this.base);
      this.outline = G.s('path', { d: body, fill: 'none', stroke: '#e9fbff', 'stroke-width': 3.6 }, this.front);
      this.sheen = G.s('g', null, this.front);
      const sTop = g.yRim + g.ery + 12, sH = Math.max(12, g.yBot - 8 - sTop), sw = Math.max(4, g.inW * 0.075);
      const sx = g.x0 + g.inW * 0.07;
      G.s('rect', { x: f1(sx), y: f1(sTop), width: f1(sw), height: f1(sH), rx: f1(sw / 2), fill: 'url(#tkSheen)', opacity: 0.88 }, this.sheen);
      G.s('rect', { x: f1(sx + sw + 4), y: f1(sTop + 12), width: f1(Math.max(2, sw * 0.32)), height: f1(sH * 0.66), rx: f1(sw * 0.16), fill: 'url(#tkSheen)', opacity: 0.6 }, this.sheen);
      G.s('rect', { x: f1(g.x1 - g.inW * 0.11), y: f1(sTop + sH * 0.12), width: f1(Math.max(2.5, sw * 0.42)), height: f1(sH * 0.5), rx: f1(sw * 0.21), fill: 'url(#tkSheen)', opacity: 0.45 }, this.sheen);
      /* the lip: a ring of glass between the outer and inner rim ellipses */
      this.rim = G.s('g', null, this.front);
      G.s('path', { d: 'M' + 3 + ' ' + g.yRim + 'a' + f1(g.orx) + ' ' + g.ery + ' 0 1 0 ' + f1(g.orx * 2) + ' 0a' + f1(g.orx) + ' ' + g.ery + ' 0 1 0 ' + f1(-g.orx * 2) + ' 0Z' +
        'M' + g.x0 + ' ' + g.yRim + 'a' + f1(g.irx) + ' ' + f1(g.iry) + ' 0 1 0 ' + f1(g.irx * 2) + ' 0a' + f1(g.irx) + ' ' + f1(g.iry) + ' 0 1 0 ' + f1(-g.irx * 2) + ' 0Z',
        fill: 'url(#tkRim)', 'fill-rule': 'evenodd', opacity: 0.75 }, this.rim);
      G.s('path', Object.assign({ d: arc(cx, g.yRim, g.irx, g.iry, 'front'), stroke: 'rgba(255,255,255,.75)', 'stroke-width': 2 }, wide), this.rim);
      G.s('path', Object.assign({ d: arc(cx, g.yRim, g.orx, g.ery, 'back'), stroke: '#ffffff', 'stroke-width': 3.4 }, wide), this.rim);
      G.s('path', Object.assign({ d: arc(cx, g.yRim, g.orx, g.ery, 'front'), stroke: 'rgba(6,55,115,.35)', 'stroke-width': 7 }, wide), this.rim);
      G.s('path', Object.assign({ d: arc(cx, g.yRim, g.orx, g.ery, 'front'), stroke: '#ffffff', 'stroke-width': 4.4 }, wide), this.rim);

      this.glowG = G.s('g', { opacity: 0 }, svg);
      G.s('path', { d: this._body(9), fill: 'none', stroke: '#ffd23a', 'stroke-width': 20, opacity: 0.5, filter: 'url(#softBlur)' }, this.glowG);
      G.s('path', { d: this._body(7), fill: 'none', stroke: '#ffd23a', 'stroke-width': 8 }, this.glowG);
      this.annoG = G.s('g', null, svg);            // braces beside the glass
      this.coinG = G.s('g', null, svg);            // counting coins, in front of the glass
      this.lineG = G.s('g', { opacity: 0 }, svg);
      this.numG = G.s('g', null, svg);
      this.hitG = G.s('g', null, svg);
    }

    /* ---------- state ---------- */
    total() { return this.layers.reduce((s, l) => s + l.n, 0); }
    cloneLayers() { return cloneL(this.layers); }
    topColor() { const L = this.layers.filter((l) => l.n > 1e-4 && !l.faded); return L.length ? L[L.length - 1].c : 'teal'; }
    setLayers(L) { this.layers = cloneL(L); this.render(); }
    tweenLayers(to, dur, ease) {
      const from = cloneL(this.layers);
      const n = Math.max(from.length, to.length);
      const pr = { u: 0 };
      return gsap.to(pr, {
        u: 1, duration: M.dur(dur == null ? 0.8 : dur), ease: ease || 'power2.inOut',
        onUpdate: () => {
          const L = [];
          for (let i = 0; i < n; i++) {
            const a = from[i] || { n: 0, c: (to[i] || {}).c }, b = to[i] || { n: 0, c: a.c, faded: a.faded };
            L.push({ n: a.n + (b.n - a.n) * pr.u, c: b.c || a.c, faded: b.faded != null ? b.faded : a.faded });
          }
          this.layers = L.filter((l) => l.n > 1e-4);
          this.agit = Math.max(this.agit, 0.45);
        }
      });
    }
    /* the parts a pour is about to fill, shown before it: faint bands in colour c that come in
       from the bottom up, one part at a time. The water covers them as it comes in; clear them
       with setMemory(null) once it has. */
    markParts(n, c) {
      this.setMemory(null);
      this.memG.setAttribute('opacity', 1);        // clearer than a memory: half-strength water colour
      const col = COL[c] || COL.teal, els = [];
      for (let k = 0; k < n; k++) els.push(G.s('path', { d: this._band(k + 1, k), fill: col.solid, 'fill-opacity': 0.5 }, this.memG));
      gsap.set(els, { opacity: 0 });
      const tl = gsap.timeline();
      els.forEach((e, i) => tl.to(e, { opacity: 1, duration: M.dur(0.25), ease: 'power2.out' }, i * 0.14));
      return tl;
    }
    setMemory(L) {
      this.memG.innerHTML = '';
      this.memG.setAttribute('opacity', 0.42);
      if (!L) return;
      let k = 0;
      L.forEach((l) => { G.s('path', { d: this._band(k + l.n, k), fill: COL[l.c].fade }, this.memG); k += l.n; });
    }

    /* ---------- pose ---------- */
    lipLocal() { return this.dir > 0 ? [this.g.x1, this.g.yRim] : [this.g.x0, this.g.yRim]; }
    setDir(d) {
      this.dir = d;
      const l = this.lipLocal();
      gsap.set(this.el, { transformOrigin: l[0] + 'px ' + l[1] + 'px' });
    }
    apply() { gsap.set(this.el, { x: this.pose.x, y: this.pose.y, rotation: this.pose.rot, scale: this.pose.s }); this.render(); }
    lipWorld() { const l = this.lipLocal(); return { x: this.x + l[0] + this.pose.x, y: this.y + l[1] + this.pose.y }; }
    surfaceWorldY() { return this.y + this.pose.y + this.g.yBot - this.total() * this.g.partH; }
    levelY(k) { return this.y + this.g.yBot - k * this.g.partH; }
    cx() { return this.x + this.w / 2; }
    spillAngle(V) {
      const lip = this.lipLocal(), R = this.R;
      const maxVol = (deg) => { const th = this.dir * deg * Math.PI / 180; const nx = -Math.sin(th), ny = -Math.cos(th); return area(clipHalf(R, nx, ny, nx * lip[0] + ny * lip[1])); };
      if (V >= maxVol(0)) return 0;
      let lo = 0, hi = 179;
      for (let i = 0; i < 24; i++) { const mid = (lo + hi) / 2; if (maxVol(mid) > V) lo = mid; else hi = mid; }
      return (lo + hi) / 2;
    }

    /* ---------- drawing ---------- */
    render() {
      const g = this.g, R = this.R;
      const th = this.pose.rot * Math.PI / 180;
      const nx = -Math.sin(th), ny = -Math.cos(th);
      const dots = R.map((p) => nx * p[0] + ny * p[1]);
      const cMin = Math.min.apply(null, dots), cMax = Math.max.apply(null, dots);
      const full = area(R);
      const solve = (V) => {
        if (V <= 0) return cMin; if (V >= full) return cMax;
        let lo = cMin, hi = cMax;
        for (let i = 0; i < 26; i++) { const mid = (lo + hi) / 2; if (area(clipHalf(R, nx, ny, mid)) < V) lo = mid; else hi = mid; }
        return (lo + hi) / 2;
      };
      const L = this.layers.filter((l) => l.n > 5e-4);
      while (this.polys.length < L.length) this.polys.push(G.s('polygon', null, this.polyG));
      for (let i = L.length; i < this.polys.length; i++) this.polys[i].setAttribute('points', '');
      const cs = [];
      let cum = 0;
      L.forEach((l) => { cum += l.n * g.partA; cs.push(solve(cum)); });
      const top = L.length - 1;
      /* each layer is drawn as all the water up to its own top, the highest first; every lower
         layer goes over it with its top bowed into the near half of a level ellipse */
      for (let j = 0; j <= top; j++) {
        const i = top - j, el = this.polys[j];
        let poly = clipHalf(R, nx, ny, cs[i]);
        if (poly.length < 3) { el.setAttribute('points', ''); continue; }
        if (i < top) poly = bow(poly, nx, ny, cs[i], g.iry);
        el.setAttribute('points', pts(this._sink(poly)));
        el.setAttribute('fill', L[i].faded ? COL[L[i].c].fade : COL[L[i].c].fill);
      }
      const S = [this.surfFill, this.surf, this.surfSoft, this.surfBack, this.glint];
      if (top < 0) {
        this.depth.setAttribute('points', ''); this.wClip.setAttribute('points', '');
        S.forEach((e) => e.setAttribute(e === this.surfFill ? 'points' : 'd', ''));
        this.footTint.setAttribute('opacity', 0); this.glowFloor.setAttribute('opacity', 0);
        this.causEls.forEach((e) => e.setAttribute('d', ''));
        return;
      }
      const whole = clipHalf(R, nx, ny, cs[top]);
      const sunk = pts(this._sink(whole));
      this.depth.setAttribute('points', sunk);
      this.wClip.setAttribute('points', sunk);
      /* the floor and the sand under it pick up the colour of the bottom layer */
      const low = COL[L[0].c];
      this.footTint.setAttribute('fill', L[0].faded ? low.fade : low.solid);
      this.footTint.setAttribute('opacity', L[0].faded ? 0.14 : 0.3);
      this.glowFloor.setAttribute('fill', low.solid);
      this.glowFloor.setAttribute('opacity', L[0].faded ? 0.12 : 0.32);

      /* the surface: an ellipse on the level chord, rippling */
      const ch = chordOf(whole, nx, ny, cs[top]);
      if (!ch) { S.forEach((e) => e.setAttribute(e === this.surfFill ? 'points' : 'd', '')); }
      else {
        const a = ch.ab[0], b = ch.ab[1];
        const mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2, hx = (b[0] - a[0]) / 2, hy = (b[1] - a[1]) / 2;
        const len = Math.hypot(hx, hy) * 2, ry = g.iry;
        const amp = (Math.abs(this.pose.rot) > 0.5 ? 2.6 : 1.5) + this.agit * 5, ph = this.wavePh;
        const at = (phi, sx, sy) => {
          const cu = Math.cos(phi), u = (cu + 1) / 2, s = u * len;
          const w = amp * (0.35 + 0.65 * Math.sin(Math.PI * u)) * (Math.sin(ph + s * 0.075) * 0.7 + Math.sin(ph * 1.7 + s * 0.17 + 1.3) * 0.3);
          const k = ry * (sy == null ? 1 : sy) * Math.sin(phi) + w;
          return [mx + hx * cu * (sx || 1) + nx * k, my + hy * cu * (sx || 1) + ny * k];
        };
        const N = 40, ring = [], nearP = [], farP = [];
        for (let k = 0; k < N; k++) ring.push(at(2 * Math.PI * k / N));
        for (let k = 0; k <= 20; k++) { nearP.push(at(Math.PI + Math.PI * k / 20)); farP.push(at(Math.PI * k / 20)); }
        const tl = L[top], c = COL[tl.c];
        this.surfFill.setAttribute('points', pts(ring));
        this.surfFill.setAttribute('fill', tl.faded ? c.fade : c.surf);
        const near = line(nearP);
        this.surf.setAttribute('d', near); this.surfSoft.setAttribute('d', near);
        this.surfBack.setAttribute('d', line(farP));
        const gl = [];
        for (let k = 0; k <= 6; k++) gl.push(at(Math.PI * (0.6 + 0.26 * k / 6), 0.8, 0.55));
        this.glint.setAttribute('d', line(gl));
      }

      /* light ripples playing just under the surface (upright glasses only) */
      const upright = Math.abs(this.pose.rot) < 0.5;
      const yTop = g.yBot - this.total() * g.partH, deep = g.yBot - yTop;
      if (!upright || deep < g.partH * 0.6) this.causEls.forEach((e) => e.setAttribute('d', ''));
      else {
        const gap = Math.min(g.partH * 0.42, 13), kx = 2 * Math.PI / Math.max(40, g.inW * 0.6), ph = this.wavePh * 0.55;
        this.causEls.forEach((e, i) => {
          const row = i % 2, dirn = i < 2 ? 1 : -1;
          const y0 = yTop + g.iry + 7 + row * gap + (i < 2 ? 0 : gap * 0.5);
          const P = [];
          for (let x = g.x0 - 4; x <= g.x1 + 4; x += 8) P.push([x, y0 + 2.6 * Math.sin(x * kx + dirn * ph * 2.2 + i * 1.9) + 1.3 * Math.sin(x * kx * 2.3 - dirn * ph * 1.3 + i)]);
          e.setAttribute('d', line(P));
          e.setAttribute('stroke-dashoffset', f1(dirn * ph * 14 + i * 7));
          e.setAttribute('stroke-opacity', (0.3 - row * 0.12).toFixed(2));
        });
      }
    }
    /* outer outline of the glass (off widens it, for the glow) */
    _body(off) {
      const g = this.g, l = 3 - off, r = this.w - 3 + off, rx = g.orx + off, ry = g.ery + off * 0.6;
      return 'M' + f1(l) + ' ' + g.yRim + 'A' + f1(rx) + ' ' + f1(ry) + ' 0 0 1 ' + f1(r) + ' ' + g.yRim + 'V' + g.yB + 'A' + f1(rx) + ' ' + f1(ry) + ' 0 0 1 ' + f1(l) + ' ' + g.yB + 'Z';
    }
    /* water down to the floor: the clip trims it to the near half of the floor ellipse */
    _sink(poly) {
      const yb = this.g.yBot, drop = yb + this.g.iry + 3;
      return poly.map((p) => (p[1] > yb - 0.05 ? [p[0], drop] : p));
    }
    /* a band between two level ellipses (near halves), kBot below kTop */
    _band(kTop, kBot) {
      const g = this.g, yT = f1(g.yBot - kTop * g.partH), yB = f1(g.yBot - kBot * g.partH), rx = f1(g.irx), ry = f1(g.iry);
      return 'M' + g.x0 + ' ' + yT + 'A' + rx + ' ' + ry + ' 0 0 0 ' + g.x1 + ' ' + yT + 'V' + yB + 'A' + rx + ' ' + ry + ' 0 0 1 ' + g.x0 + ' ' + yB + 'Z';
    }
    tick(dt) {
      this.wavePh += dt * (2.3 + this.agit * 5);
      this.agit *= Math.pow(0.18, dt);
      /* bubbles drift up while upright */
      const tot = this.total();
      const upright = Math.abs(this.pose.rot) < 0.5;
      if (upright && tot > 0.35 && !this._noBubbles) {
        const g = this.g, surfY = g.yBot - tot * g.partH;
        while (this.bubs.length < 4) this.bubs.push({ x: G.rand(g.x0 + 14, g.x1 - 14), y: G.rand(surfY + 10, g.yBot - 6), r: G.rand(2, 5), v: G.rand(18, 42), ph: Math.random() * 6, el: G.s('circle', null, this.bubG) });
        this.bubs.forEach((b) => {
          b.y -= b.v * dt; b.ph += dt * 3;
          if (b.y < surfY + 6) { b.y = g.yBot - G.rand(4, 20); b.x = G.rand(g.x0 + 14, g.x1 - 14); }
          b.el.setAttribute('cx', (b.x + Math.sin(b.ph) * 3).toFixed(1)); b.el.setAttribute('cy', b.y.toFixed(1)); b.el.setAttribute('r', b.r);
        });
      } else if (this.bubs.length) { this.bubs.forEach((b) => b.el.remove()); this.bubs = []; }
      this.render();
    }

    /* ---------- looks ---------- */
    glow(on) {
      if (this._glowTw) { this._glowTw.kill(); this._glowTw = null; }
      if (on) {
        gsap.to(this.glowG, { opacity: 1, duration: M.dur(0.3) });
        this._glowTw = gsap.to(this.glowG, { opacity: 0.55, duration: 0.8, ease: 'sine.inOut', yoyo: true, repeat: -1, delay: 0.3 });
        this._glowTw.__motionEndless = true;
      } else gsap.to(this.glowG, { opacity: 0, duration: M.dur(0.3) });
    }
    ghost(on) {
      this.isGhost = on;
      this.outline.setAttribute('stroke-dasharray', on ? '18 13' : '');
      this.outline.setAttribute('stroke', on ? 'rgba(255,255,255,.9)' : '#e9fbff');
      gsap.to(this.back, { opacity: on ? 0.25 : 1, duration: M.dur(0.4) });
      gsap.to([this.linesG, this.sheen, this.rim, this.walls, this.base], { opacity: on ? 0.25 : 1, duration: M.dur(0.4) });
      gsap.to(this.front.firstChild, { opacity: on ? 0 : 1, duration: M.dur(0.4) });
      gsap.to(this.shadow, { opacity: on ? 0 : 1, duration: M.dur(0.4) });
    }
    dim(on, v) { return gsap.to(this.el, { autoAlpha: on ? (v || 0.45) : 1, duration: M.dur(0.4) }); }
    setLine(k) {
      const g = this.g, W = this.w;
      this.lineG.innerHTML = '';
      const y = g.yBot - k * g.partH;
      this.lineK = k;
      /* straight outside the glass, following the near curve across it */
      const d = 'M-26 ' + f1(y) + 'H' + g.x0 + 'A' + f1(g.irx) + ' ' + f1(g.iry) + ' 0 0 0 ' + g.x1 + ' ' + f1(y) + 'H' + (W + 26);
      G.s('path', { d, fill: 'none', stroke: '#7a4c00', 'stroke-width': 12, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', opacity: 0.55 }, this.lineG);
      G.s('path', { d, fill: 'none', stroke: '#ffd23a', 'stroke-width': 7, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }, this.lineG);
      G.s('path', { d: 'M' + (W + 30) + ' ' + y + 'l22 -15v30z', fill: '#ffd23a', stroke: '#7a4c00', 'stroke-width': 3, 'stroke-linejoin': 'round' }, this.lineG);
      return this;
    }
    showLine(on) { return gsap.to(this.lineG, { opacity: on === false ? 0 : 1, duration: M.dur(0.35) }); }
    flashLine(col) {
      const l = this.lineG.children[1];
      if (col) l.setAttribute('stroke', col);
      return gsap.fromTo(this.lineG, { opacity: 1 }, { opacity: 0.25, duration: 0.2, yoyo: true, repeat: 5 });
    }
    rippleParts(upTo) {
      const g = this.g, n = upTo || this.parts;
      this.flashG.innerHTML = '';
      const tl = gsap.timeline({ onComplete: () => { this.flashG.innerHTML = ''; } });
      for (let k = 0; k < n; k++) {
        const r = G.s('path', { d: this._band(k + 1, k), fill: '#ffffff', opacity: 0 }, this.flashG);
        tl.to(r, { opacity: 0.55, duration: 0.09 }, k * 0.07).to(r, { opacity: 0, duration: 0.3 }, k * 0.07 + 0.09);
      }
      return tl;
    }
    showNumbers() {
      const g = this.g;
      this.numG.innerHTML = '';
      const els = [];
      for (let k = 1; k <= this.parts; k++) {
        const t = G.s('text', { x: this.w + 30, y: g.yBot - (k - 0.5) * g.partH + 9, 'text-anchor': 'middle', 'font-size': 26, 'font-weight': 700,
          fill: '#ffffff', stroke: '#3a1f9e', 'stroke-width': 7, 'paint-order': 'stroke', 'stroke-linejoin': 'round', style: 'font-family:Fredoka,sans-serif' }, this.numG);
        t.textContent = k;
        els.push(t);
      }
      const tl = gsap.timeline();
      els.forEach((t, i) => tl.fromTo(t, { opacity: 0, scale: 0.2, svgOrigin: (this.w + 30) + ' ' + (g.yBot - (i + 0.5) * g.partH) }, { opacity: 1, scale: 1, duration: 0.22, ease: 'back.out(2)' }, i * 0.11));
      return tl;
    }
    hideNumbers() { return gsap.to(this.numG.children, { opacity: 0, duration: 0.3 }); }
    pulseWater() {
      return gsap.fromTo(this.polyG, { opacity: 1 }, { opacity: 0.55, duration: 0.25, yoyo: true, repeat: 3, ease: 'sine.inOut' });
    }

    /* ---------- teaching marks ---------- */
    /* the middle of part k (1 = the bottom part) on the glass's centre line, in the glass's px.
       The level lines are the near halves of ellipses, so at the centre they sit iry lower than
       at the walls: this point is halfway between the two curves, clear of both. */
    partMid(k) { return { x: this.w / 2, y: this.g.yBot - (k - 0.5) * this.g.partH + this.g.iry }; }

    /* a numbered counting coin in the middle of part k, small enough to sit between its two
       lines with room to spare. It starts hidden (scale 0); scale the returned group to show it. */
    coin(k) {
      const g = this.g, p = this.partMid(k);
      const r = Math.min(17, g.partH * 0.33), e = Math.max(2, r * 0.15);   // face radius, edge below it
      /* centred on face + edge; nudged down half the 1.7 px shadow each line casts, so the gap
         above and below is the same */
      const at = G.s('g', { transform: 'translate(' + f1(p.x) + ' ' + f1(p.y - e / 2 + 0.85) + ')' }, this.coinG);
      const c = G.s('g', { class: 'tk-coin' }, at);
      G.s('circle', { cy: f1(e), r: f1(r), fill: '#ad7200' }, c);
      G.s('circle', { r: f1(r), fill: 'url(#tkCoin)', stroke: '#fff4c4', 'stroke-width': 1.8 }, c);
      const t = G.s('text', { y: f1(r * 0.43), 'text-anchor': 'middle', 'font-size': f1(r * 1.24), 'font-weight': 700, fill: '#5a3600',
        style: 'font-family:Fredoka,sans-serif' }, c);
      t.textContent = String(k);
      gsap.set(c, { autoAlpha: 0, scale: 0, transformOrigin: '50% 50%' });
      return c;
    }

    /* a curly brace beside the glass over parts k0+1 … k1, on the left (side -1) or the right
       (side 1). Its tips touch the parts' top and bottom at the wall; its point faces away, where
       a label hangs (point, in board px). Hidden until draw(), which pens it from the point out. */
    brace(side, k0, k1, kind) {
      const g = this.g, pal = MARK[kind] || MARK.num;
      const y0 = g.yBot - k1 * g.partH, y1 = g.yBot - k0 * g.partH, ym = (y0 + y1) / 2;
      const gap = 18, depth = 28;
      const xt = side < 0 ? -gap : this.w + gap;          // the tips, just off the wall
      const xs = xt + side * depth * 0.5;                 // the spine
      const xp = xt + side * depth;                       // the point
      const r = Math.min(depth * 0.5, (y1 - y0) / 4);
      /* one half, from the point to a tip: s -1 the upper half, 1 the lower */
      const half = (s) => {
        const ye = s < 0 ? y0 : y1;
        return 'M' + f1(xp) + ' ' + f1(ym) + 'Q' + f1(xs) + ' ' + f1(ym) + ' ' + f1(xs) + ' ' + f1(ym + s * r) +
          'V' + f1(ye - s * r) + 'Q' + f1(xs) + ' ' + f1(ye) + ' ' + f1(xt) + ' ' + f1(ye);
      };
      const grp = G.s('g', { fill: 'none', 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }, this.annoG);
      const paths = [];
      [-1, 1].forEach((s) => {
        const d = half(s);
        paths.push(G.s('path', { d, stroke: pal.ol, 'stroke-width': 12 }, grp));
        paths.push(G.s('path', { d, stroke: pal.ink, 'stroke-width': 6 }, grp));
      });
      gsap.set(grp, { autoAlpha: 0 });
      return {
        el: grp,
        point: { x: this.x + xp, y: this.y + ym },
        draw(dur) {
          const tl = gsap.timeline();
          paths.forEach((p) => {
            const L = p.getTotalLength();
            /* a gap longer than the path, so nothing shows until the pen moves */
            p.setAttribute('stroke-dasharray', f1(L) + ' ' + f1(L + 24));
            p.setAttribute('stroke-dashoffset', f1(L));
            tl.to(p, { attr: { 'stroke-dashoffset': 0 }, duration: M.dur(dur || 0.6), ease: 'power2.inOut' }, 0);
          });
          tl.set(grp, { autoAlpha: 1 }, 0);
          tl.add(() => paths.forEach((p) => { p.removeAttribute('stroke-dasharray'); p.removeAttribute('stroke-dashoffset'); }));
          return tl;
        }
      };
    }

    /* ---------- input ---------- */
    onTap(fn) {
      this.offTap();
      const el = this.el;
      el.classList.add('is-tappable');
      el.setAttribute('role', 'button'); el.tabIndex = 0;
      const hit = G.s('rect', { class: 'tk-hitall', x: -10, y: -10, width: this.w + 20, height: this.h + 20 }, this.hitG);
      const go = () => { G.Audio.tap({ x: this.cx() }); G.bus.emit('touch'); fn(); };
      const key = (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go(); } };
      el.addEventListener('click', go); el.addEventListener('keydown', key);
      this._tap = { go, key, hit };
    }
    offTap() {
      if (!this._tap) return;
      this.el.removeEventListener('click', this._tap.go); this.el.removeEventListener('keydown', this._tap.key);
      this._tap.hit.remove(); this._tap = null;
      this.el.classList.remove('is-tappable'); this.el.removeAttribute('role'); this.el.removeAttribute('tabindex');
    }
    tapFill(cb) {
      const g = this.g;
      this.hitG.innerHTML = '';
      const prev = G.s('path', { class: 'tk-preview', d: '', 'clip-path': 'url(#' + this.id + 'c)' }, this.hitG);
      const show = (k) => { prev.setAttribute('d', k ? this._band(k, 0) : ''); };
      for (let k = 1; k <= this.parts; k++) {
        const r = G.s('rect', { class: 'tk-part', x: g.x0 - 12, width: g.inW + 24, y: g.yBot - k * g.partH, height: g.partH }, this.hitG);
        r.addEventListener('pointerenter', () => show(k));
        r.addEventListener('pointerleave', () => show(0));
        r.addEventListener('click', (e) => { e.stopPropagation(); show(0); G.bus.emit('touch'); cb(k); });
      }
      const el = this.el;
      el.setAttribute('role', 'slider'); el.tabIndex = 0;
      el.setAttribute('aria-valuemin', 0); el.setAttribute('aria-valuemax', this.parts);
      const key = (e) => {
        const cur = Math.round(this.total());
        if (e.key === 'ArrowUp' || e.key === 'ArrowRight') { e.preventDefault(); G.bus.emit('touch'); cb(Math.min(this.parts, cur + 1)); }
        if (e.key === 'ArrowDown' || e.key === 'ArrowLeft') { e.preventDefault(); G.bus.emit('touch'); cb(Math.max(0, cur - 1)); }
      };
      el.addEventListener('keydown', key);
      this._fillKey = key;
    }
    offTapFill() {
      this.hitG.innerHTML = '';
      if (this._fillKey) this.el.removeEventListener('keydown', this._fillKey);
      this.el.removeAttribute('role'); this.el.removeAttribute('tabindex');
    }
    partPoint(k) { return { x: this.x + this.w / 2, y: this.y + this.g.yBot - (k - 0.5) * this.g.partH }; }

    destroy() { Tank.live.delete(this); this.offTap(); this.el.remove(); }
  }
  Tank.live = new Set();
  gsap.ticker.add(() => {
    const dt = Math.min(0.05, gsap.ticker.deltaRatio() / 60);
    Tank.live.forEach((t) => { if (!t.el.isConnected) { Tank.live.delete(t); return; } t.tick(dt); });
  });
  G.Tank = Tank;

  /* ============================================================
     Pouring
     ============================================================ */
  const Pour = (G.Pour = {
    _stream() {
      const svg = G.UI.fxsvg;
      if (!this.sEls) {
        const main = G.s('path', { fill: 'none', 'stroke-linecap': 'round', opacity: 0 }, svg);
        const hi = G.s('path', { fill: 'none', stroke: 'rgba(255,255,255,.6)', 'stroke-linecap': 'round', opacity: 0 }, svg);
        this.sEls = { main, hi };
      }
      return this.sEls;
    },
    drawStream(L, dir, sy, rate, color) {
      const s = this._stream();
      const w = 4 + 14 * rate;
      const ex = L.x + dir * (10 + 24 * rate);
      const ey = Math.max(sy, L.y + 24);
      const wob = Math.sin(performance.now() / 70) * 2.2;
      const d = 'M' + L.x.toFixed(1) + ' ' + L.y.toFixed(1) + 'C' + (L.x + dir * (12 + 16 * rate)).toFixed(1) + ' ' + (L.y + 2).toFixed(1) + ' ' +
        (ex + wob).toFixed(1) + ' ' + (L.y + (ey - L.y) * 0.32).toFixed(1) + ' ' + ex.toFixed(1) + ' ' + ey.toFixed(1);
      s.main.setAttribute('d', d); s.main.setAttribute('stroke-width', w.toFixed(1)); s.main.setAttribute('stroke', COL[color].solid); s.main.setAttribute('opacity', 1);
      s.hi.setAttribute('d', d); s.hi.setAttribute('stroke-width', (w * 0.3).toFixed(1)); s.hi.setAttribute('opacity', 1);
      return { x: ex, y: ey };
    },
    hideStream() { if (this.sEls) { this.sEls.main.setAttribute('opacity', 0); this.sEls.hi.setAttribute('opacity', 0); } },

    /* where src's lip must be to pour into dst */
    mouthPose(src, dst, dir, o) {
      o = o || {};
      const dg = dst.g, l = src.lipLocal();
      const mouthX = dir > 0 ? dst.x + dg.x0 + 24 + (o.inset || 0) : dst.x + dg.x1 - 24 - (o.inset || 0);
      return { x: mouthX - (src.x + l[0]), y: dst.y + dg.yRim - (o.lift == null ? 34 : o.lift) - (src.y + l[1]) };
    },

    /* Pour n parts from src into dst. opts: scale, stay, skipTravel, maxTilt, lift, inset */
    async run(src, dst, n, o) {
      o = o || {};
      const dir = o.dir || (src.cx() < dst.cx() ? 1 : -1);
      if (!o.skipTravel) src.setDir(dir);
      src.el.style.zIndex = 25;
      const color = src.topColor();
      if (!o.skipTravel) {
        const to = this.mouthPose(src, dst, dir, o);
        const tl = gsap.timeline({ onUpdate: () => src.apply() });
        tl.to(src.pose, { x: to.x, duration: M.dur(0.8), ease: 'power2.inOut' }, 0)
          .to(src.pose, { y: Math.min(to.y, 0) - 70, duration: M.dur(0.42), ease: 'power2.out' }, 0)
          .to(src.pose, { y: to.y, duration: M.dur(0.38), ease: 'power2.inOut' }, 0.42)
          .to(src.pose, { s: o.scale || 1, duration: M.dur(0.8), ease: 'power2.inOut' }, 0);
        G.Audio.whoosh(0.5, { from: src.cx(), to: dst.cx() });   // lifted through the water towards dst
        await Flow.anim(tl);
      }
      const A = src.g.partA;
      const th0 = src.spillAngle(src.total() * A);
      await Flow.anim(gsap.to(src.pose, { rot: dir * Math.max(6, th0 - 1), duration: M.dur(0.42), ease: 'power2.out', onUpdate: () => src.apply() }));
      const s0 = src.cloneLayers(), d0 = dst.cloneLayers();
      const pr = { u: 0 };
      /* the pour sounds where it lands; its hollow note climbs as dst fills */
      const stopSnd = G.Audio.pour({ x: dst.cx(), level: dst.total() / dst.parts });
      const maxT = o.maxTilt || 96;
      let last = null;
      const tw = gsap.to(pr, {
        u: 1, duration: M.dur(0.55 + 0.17 * n), ease: 'sine.inOut',
        onUpdate: () => {
          const moved = n * pr.u;
          src.layers = removeTop(s0, moved);
          dst.layers = addTop(d0, moved, color);
          src.pose.rot = dir * Math.min(maxT, src.spillAngle(src.total() * A) + 3);
          src.apply();
          dst.agit = Math.min(1.2, dst.agit + 0.12);
          const rate = Math.pow(Math.max(0, Math.sin(Math.PI * pr.u)), 0.35);
          stopSnd.flow(rate);
          stopSnd.level(dst.total() / dst.parts);
          last = this.drawStream(src.lipWorld(), dir, dst.surfaceWorldY(), Math.max(0.12, rate), color);
          if (Math.random() < 0.3) G.Fx.droplets(last.x, last.y, COL[color].solid, 1);
        }
      });
      /* a scene jump mid-pour must not leave the stream drawn or the water sound running */
      try { await Flow.anim(tw); } finally { tw.kill(); stopSnd(); this.hideStream(); }
      if (last) G.Fx.bubbles(last.x, last.y + 30, 5, 20);
      src.layers = removeTop(s0, n); dst.layers = addTop(d0, n, color);
      await Flow.anim(gsap.to(src.pose, { rot: 0, duration: M.dur(0.45), ease: 'power2.inOut', onUpdate: () => src.apply() }));
      if (o.stay) return;
      await this.home(src);
    },
    async home(src) {
      if (Math.abs(src.pose.x) > 40) G.Audio.whoosh(0.6, { from: src.cx() + src.pose.x, to: src.cx(), v: 0.45 });
      await Flow.anim(gsap.to(src.pose, { x: 0, y: 0, s: 1, rot: 0, duration: M.dur(0.7), ease: 'power2.inOut', onUpdate: () => src.apply() }));
      src.el.style.zIndex = '';
    },

    /* a jug appears above dst and pours n parts in */
    async pourIn(dst, n, color, o) {
      o = o || {};
      const jug = new Tank({ parts: dst.parts, w: dst.w, h: dst.h, x: dst.x - dst.w - 60, y: dst.y - 30, layers: [{ n, c: color }], parent: dst.el.parentNode });
      jug.setDir(1);
      const to = this.mouthPose(jug, dst, 1, { lift: 30 });
      Object.assign(jug.pose, { x: to.x, y: to.y, s: o.scale || 0.55 });
      jug.apply();
      jug.el.style.zIndex = 25;
      await Flow.anim(gsap.fromTo(jug.el, { autoAlpha: 0, y: '-=40' }, { autoAlpha: 1, y: '+=40', duration: M.dur(0.4), ease: 'power2.out' }));
      jug.pose.y = to.y;
      await this.run(jug, dst, n, { skipTravel: true, stay: true, dir: 1, maxTilt: o.maxTilt || 84 });
      await Flow.anim(gsap.to(jug.el, { autoAlpha: 0, duration: M.dur(0.35) }));
      jug.destroy();
    },
    /* src pours n parts out into a jug that appears beside it */
    async pourOut(src, n, o) {
      o = o || {};
      const side = o.side || 1;
      const jw = Math.round(src.w * 0.8), jh = Math.round(src.h * 0.8);
      const jx = side > 0 ? src.x + src.w + 150 : src.x - jw - 150;
      const jug = new Tank({ parts: src.parts, w: jw, h: jh, x: jx, y: src.y + src.h - jh + 10, layers: [], parent: src.el.parentNode });
      await Flow.anim(gsap.fromTo(jug.el, { autoAlpha: 0, scale: 0.6 }, { autoAlpha: 1, scale: 1, duration: M.dur(0.4), ease: 'back.out(1.6)' }));
      await this.run(src, jug, n, { dir: side, scale: o.scale || 0.8, lift: 40 });
      await Flow.anim(gsap.to(jug.el, { autoAlpha: 0, y: 40, duration: M.dur(0.4), ease: 'power2.in' }));
      jug.destroy();
    },
    /* magic rewind: tanks animate to their given layers together */
    async rewind(pairs, dur) {
      G.Audio.rewind();
      const tl = gsap.timeline();
      pairs.forEach((p) => tl.add(p.tank.tweenLayers(p.to, dur || 0.9), 0));
      if (pairs.length > 1) {
        const a = pairs[0].tank, b = pairs[pairs.length - 1].tank;
        for (let i = 0; i < 14; i++) setTimeout(() => G.Fx.trail(G.lerp(a.cx(), b.cx(), Math.random()), a.y + a.h * G.rand(0.4, 0.9), '#e9fbff'), i * 50);
      }
      await Flow.anim(tl);
    }
  });
})();
