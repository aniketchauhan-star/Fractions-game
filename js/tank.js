/* tank.js — glass tanks with real-feeling water.
   A tank is seen straight from the front, the basic shape of the storyboard's fraction tanks:
   straight walls, a flat floor, a thin rim across the top and straight level lines, so every
   part is exactly the same size as every other (no rounded floor or rim ellipse to make the
   bottom or top part look bigger).
   Water is computed as polygons: the tank interior clipped by a world-horizontal
   surface whose height is solved from the volume, so water stays level when a
   tank tilts. Layers of different colours stack; pours move volume between tanks. */
(function () {
  'use strict';
  const G = window.G, M = G.M, Flow = G.Flow;

  /* fill: the water itself (index.html's gradients); mem: the same water paler, for what a tank
     held before (a memory, or a part taken away). It is opaque, so its colour holds over the blue
     sea instead of washing out to the same pale blue. solid / fade: flat versions of the two. */
  const COL = (G.WATER = {
    teal: { fill: 'url(#wTeal)', mem: 'url(#wTealFade)', solid: '#22cdb7', fade: '#7ae1d4' },
    blue: { fill: 'url(#wBlue)', mem: 'url(#wBlueFade)', solid: '#4a7cf6', fade: '#92b0fa' },
    purple: { fill: 'url(#wPurple)', mem: 'url(#wPurpleFade)', solid: '#9a66f2', fade: '#c2a3f7' },
    coral: { fill: 'url(#wCoral)', mem: 'url(#wCoralFade)', solid: '#f4675a', fade: '#f8a49c' }
  });
  /* how much white goes into faded water, and how strongly a memory shows */
  const FADE_MIX = 0.38, MEM_A = 0.92;

  /* shared paint for every glass: walls, floor, highlights and the water's depth */
  (function paint() {
    const host = G.s('svg', { width: 0, height: 0, style: 'position:absolute;left:0;top:0', 'aria-hidden': 'true', focusable: 'false' }, document.body);
    const defs = G.s('defs', null, host);
    const lin = (id, x2, y2, stops) => {
      const lg = G.s('linearGradient', { id, x1: 0, y1: 0, x2, y2 }, defs);
      stops.forEach((s) => G.s('stop', { offset: s[0], 'stop-color': s[1], 'stop-opacity': s[2] }, lg));
    };
    /* the back pane, seen through the front one: bright near the walls, clearer in the middle */
    lin('tkBack', 1, 0, [[0, '#ffffff', 0.66], [0.1, '#effbff', 0.4], [0.32, '#e2f7ff', 0.23], [0.62, '#e2f7ff', 0.19], [0.86, '#effbff', 0.32], [1, '#ffffff', 0.62]]);
    /* the walls seen end on: lit along their outer edge */
    lin('tkWallL', 1, 0, [[0, '#ffffff', 0.85], [1, '#e2f7ff', 0.32]]);
    lin('tkWallR', 1, 0, [[0, '#e2f7ff', 0.3], [1, '#ffffff', 0.8]]);
    lin('tkBase', 0, 1, [[0, '#ffffff', 0.85], [0.45, '#dcf5ff', 0.6], [1, '#b4e4fa', 0.75]]);
    /* water: a lit band under the surface, darker towards the floor */
    lin('tkDepth', 0, 1, [[0, '#ffffff', 0.2], [0.14, '#ffffff', 0], [0.55, '#062a6e', 0.05], [1, '#03205a', 0.32]]);
    lin('tkSheen', 0, 1, [[0, '#ffffff', 0], [0.1, '#ffffff', 0.95], [0.72, '#ffffff', 0.6], [1, '#ffffff', 0]]);
    lin('tkRim', 0, 1, [[0, '#ffffff', 0.95], [1, '#d6f4ff', 0.6]]);
    /* sunlight falling down through the water */
    lin('tkShaft', 0, 1, [[0, '#ffffff', 0.24], [0.5, '#ffffff', 0.08], [1, '#ffffff', 0]]);
    /* faded water: each water gradient in index.html again, with some white mixed into every stop */
    const pale = (hex) => {
      const v = parseInt(hex.replace('#', ''), 16);
      return '#' + [16, 8, 0].map((s) => Math.round(((v >> s) & 255) + (255 - ((v >> s) & 255)) * FADE_MIX).toString(16).padStart(2, '0')).join('');
    };
    ['Teal', 'Blue', 'Purple', 'Coral'].forEach((name) => {
      const src = document.getElementById('w' + name);
      if (!src) return;
      const lg = G.s('linearGradient', { id: 'w' + name + 'Fade', x1: 0, y1: 0, x2: 1, y2: 0 }, defs);
      src.querySelectorAll('stop').forEach((s) => G.s('stop', { offset: s.getAttribute('offset'), 'stop-color': pale(s.getAttribute('stop-color')) }, lg));
    });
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
  const f1 = (v) => Math.round(v * 10) / 10;
  const pts = (P) => P.map((p) => f1(p[0]) + ',' + f1(p[1])).join(' ');
  const line = (P) => 'M' + P.map((p) => f1(p[0]) + ' ' + f1(p[1])).join('L');
  /* a rectangle with round corners: radius rt at the top two, rb at the bottom two */
  const rrect = (l, t, r, b, rt, rb) => 'M' + f1(l + rt) + ' ' + f1(t) + 'H' + f1(r - rt) +
    'A' + f1(rt) + ' ' + f1(rt) + ' 0 0 1 ' + f1(r) + ' ' + f1(t + rt) + 'V' + f1(b - rb) +
    'A' + f1(rb) + ' ' + f1(rb) + ' 0 0 1 ' + f1(r - rb) + ' ' + f1(b) + 'H' + f1(l + rb) +
    'A' + f1(rb) + ' ' + f1(rb) + ' 0 0 1 ' + f1(l) + ' ' + f1(b - rb) + 'V' + f1(t + rt) +
    'A' + f1(rt) + ' ' + f1(rt) + ' 0 0 1 ' + f1(l + rt) + ' ' + f1(t) + 'Z';
  /* soft shafts of light in the water: where each sits across the tank, and how wide it is */
  const SHAFTS = [{ u: 0.22, w: 0.08 }, { u: 0.5, w: 0.05 }, { u: 0.75, w: 0.065 }];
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
      /* seen straight from the front: glass walls t thick, a thin rim across the top, a heavy
         floor. The inside is a plain rectangle from the rim down to the floor, cut into equal
         parts by straight lines: a full tank fills it to the rim. */
      const W = this.w, H = this.h;
      const t = Math.round(G.clamp(W * 0.042, 5, 10));       // the walls
      const rimH = Math.round(G.clamp(W * 0.032, 5, 8));     // the rim
      const baseT = Math.round(G.clamp(W * 0.07, 7, 16));    // the floor
      const g = (this.g = { t, rimH, baseT, x0: 3 + t, x1: W - 3 - t, yTop: 3, yBase: H - 9 });
      g.yRim = g.yTop + rimH;                      // the top of the inside, under the rim
      g.yBot = g.yBase - baseT;                    // the floor the water stands on
      g.inW = g.x1 - g.x0;
      g.rOut = Math.round(G.clamp(W * 0.1, 8, 24)); // the glass's outer corners at the foot
      g.rTop = Math.round(rimH * 0.6);             // the rim's rounded ends
      g.rIn = Math.min(4, t * 0.5);                // the inside corners at the floor (too small to change a part)
      g.partH = (g.yBot - g.yRim) / this.parts;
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
      const cx = W / 2, wide = { fill: 'none', 'stroke-linecap': 'round' }, flat = { fill: 'none', 'stroke-linecap': 'butt' };
      const body = this._body(0), cav = rrect(g.x0, g.yRim, g.x1, g.yBot, 0, g.rIn);
      /* the inside of the glass: straight walls down to a flat floor */
      const cp = G.s('clipPath', { id: id + 'c' }, defs);
      G.s('path', { d: cav }, cp);
      /* the glass's outline, so its walls and floor keep the round corners at the foot */
      const op = G.s('clipPath', { id: id + 'o' }, defs);
      G.s('path', { d: body }, op);
      /* the water itself (for the light falling through it) */
      const wc = G.s('clipPath', { id: id + 'w' }, defs);
      this.wClip = G.s('polygon', null, wc);

      /* its shadow on the sand, and the light thrown through the water onto it */
      const sRy = G.clamp(W * 0.034, 4, 8);
      this.shadow = G.s('ellipse', { cx, cy: f1(g.yBase + 2), rx: f1(W * 0.49), ry: f1(sRy), fill: 'rgba(0,30,80,.32)', filter: 'url(#tinyBlur)' }, svg);
      this.glowFloor = G.s('ellipse', { cx, cy: f1(g.yBase + 2), rx: f1(W * 0.34), ry: f1(sRy * 0.6), opacity: 0, filter: 'url(#tinyBlur)' }, svg);

      /* the back of the glass: the far pane seen through the near one, and a reflection on it */
      this.back = G.s('g', null, svg);
      G.s('path', { d: cav, fill: 'url(#tkBack)' }, this.back);
      G.s('rect', { x: f1(g.x1 - g.inW * 0.2), y: f1(g.yRim + 10), width: f1(Math.max(3, g.inW * 0.05)), height: f1(Math.max(10, (g.yBot - g.yRim) * 0.6)), rx: 2, fill: 'url(#tkSheen)', opacity: 0.3 }, this.back);

      this.memG = G.s('g', { opacity: MEM_A, 'clip-path': 'url(#' + id + 'c)' }, svg);
      this.waterG = G.s('g', { 'clip-path': 'url(#' + id + 'c)' }, svg);
      this.polyG = G.s('g', null, this.waterG);
      this.polys = [];
      this.depth = G.s('polygon', { fill: 'url(#tkDepth)' }, this.waterG);
      /* sunlight in soft shafts: they run down through the water, never across it, so they can't
         be taken for part lines */
      this.caus = G.s('g', { 'clip-path': 'url(#' + id + 'w)', fill: 'url(#tkShaft)' }, this.waterG);
      this.causEls = SHAFTS.map(() => G.s('polygon', null, this.caus));
      this.bubG = G.s('g', { fill: 'rgba(255,255,255,.32)', stroke: 'rgba(255,255,255,.85)', 'stroke-width': 1.3 }, this.waterG);
      /* the top of the water, seen from the side: a bright line where it meets the air (the
         meniscus), lit water just under it, a glint on it */
      this.surfG = G.s('g', null, this.waterG);
      this.surfSoft = G.s('path', Object.assign({ stroke: 'rgba(255,255,255,.26)', 'stroke-width': 8 }, wide), this.surfG);
      this.surf = G.s('path', Object.assign({ stroke: 'rgba(255,255,255,.95)', 'stroke-width': 3, 'stroke-linejoin': 'round' }, wide), this.surfG);
      this.glint = G.s('path', Object.assign({ stroke: '#ffffff', 'stroke-width': 4.2, opacity: 0.9 }, wide), this.surfG);
      this.flashG = G.s('g', { 'clip-path': 'url(#' + id + 'c)' }, svg);
      /* the part lines: straight across from wall to wall, each with a hairline shadow under it */
      this.linesG = G.s('g', flat, svg);
      for (let k = 1; k < this.parts; k++) {
        const d = 'M' + g.x0 + ' ' + f1(g.yBot - k * g.partH) + 'H' + g.x1;
        G.s('path', { d, stroke: 'rgba(8,48,110,.3)', 'stroke-width': 2.4, transform: 'translate(0 1.8)' }, this.linesG);
        G.s('path', { d, stroke: 'rgba(255,255,255,.93)', 'stroke-width': 2.6 }, this.linesG);
      }

      /* the front of the glass: its edge (first, so ghost() can find it), the walls' thickness,
         the heavy floor, the rim, highlights, the bright outline */
      this.front = G.s('g', null, svg);
      G.s('path', { d: body, fill: 'none', stroke: 'rgba(6,55,115,.42)', 'stroke-width': 7 }, this.front);
      const glass = G.s('g', { 'clip-path': 'url(#' + id + 'o)' }, this.front);
      this.walls = G.s('g', null, glass);
      G.s('rect', { x: 3, y: g.yRim, width: g.t, height: g.yBot - g.yRim, fill: 'url(#tkWallL)' }, this.walls);
      G.s('rect', { x: g.x1, y: g.yRim, width: g.t, height: g.yBot - g.yRim, fill: 'url(#tkWallR)' }, this.walls);
      /* the inner face of each wall: a fine line of light */
      G.s('path', Object.assign({ d: 'M' + f1(g.x0 + 0.6) + ' ' + g.yRim + 'V' + g.yBot + 'M' + f1(g.x1 - 0.6) + ' ' + g.yRim + 'V' + g.yBot,
        stroke: 'rgba(255,255,255,.55)', 'stroke-width': 1.4 }, flat), this.walls);
      this.base = G.s('g', null, glass);
      G.s('rect', { x: 3, y: g.yBot, width: W - 6, height: g.yBase + 2 - g.yBot, fill: 'url(#tkBase)' }, this.base);
      /* light along the floor's top edge, a glint low on its front */
      G.s('path', Object.assign({ d: 'M' + g.x0 + ' ' + f1(g.yBot + 1.2) + 'H' + g.x1, stroke: 'rgba(255,255,255,.85)', 'stroke-width': 2.2 }, flat), this.base);
      G.s('path', Object.assign({ d: 'M' + f1(3 + g.rOut * 0.85) + ' ' + f1(g.yBase - g.baseT * 0.32) + 'H' + f1(W * 0.42), stroke: '#ffffff', 'stroke-width': 2.4, opacity: 0.75 }, wide), this.base);
      /* the rim: a thin band of glass across the top, lit along its top edge, shaded under it */
      this.rim = G.s('g', null, this.front);
      G.s('path', { d: rrect(3, g.yTop, W - 3, g.yRim + 0.5, g.rTop, 0), fill: 'url(#tkRim)', opacity: 0.85 }, this.rim);
      G.s('path', Object.assign({ d: 'M' + g.x0 + ' ' + f1(g.yRim + 1) + 'H' + g.x1, stroke: 'rgba(6,55,115,.3)', 'stroke-width': 1.8 }, flat), this.rim);
      G.s('path', Object.assign({ d: 'M' + f1(3 + g.rTop) + ' ' + f1(g.yTop + 1.4) + 'H' + f1(W - 3 - g.rTop), stroke: '#ffffff', 'stroke-width': 2.6 }, wide), this.rim);
      /* reflections on the front pane: tall soft strips, down the glass */
      this.sheen = G.s('g', null, this.front);
      const sTop = g.yRim + 10, sH = Math.max(12, g.yBot - 8 - sTop), sw = Math.max(4, g.inW * 0.075);
      const sx = g.x0 + g.inW * 0.07;
      G.s('rect', { x: f1(sx), y: f1(sTop), width: f1(sw), height: f1(sH), rx: f1(sw / 2), fill: 'url(#tkSheen)', opacity: 0.88 }, this.sheen);
      G.s('rect', { x: f1(sx + sw + 4), y: f1(sTop + 12), width: f1(Math.max(2, sw * 0.32)), height: f1(sH * 0.66), rx: f1(sw * 0.16), fill: 'url(#tkSheen)', opacity: 0.6 }, this.sheen);
      G.s('rect', { x: f1(g.x1 - g.inW * 0.11), y: f1(sTop + sH * 0.12), width: f1(Math.max(2.5, sw * 0.42)), height: f1(sH * 0.5), rx: f1(sw * 0.21), fill: 'url(#tkSheen)', opacity: 0.45 }, this.sheen);
      this.outline = G.s('path', { d: body, fill: 'none', stroke: '#e9fbff', 'stroke-width': 3.6 }, this.front);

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
      gsap.set(this.memG, { opacity: 1 });
      const col = COL[c] || COL.teal, els = [];
      for (let k = 0; k < n; k++) els.push(G.s('path', { d: this._band(k + 1, k), fill: col.mem, 'fill-opacity': 0.8 }, this.memG));
      gsap.set(els, { opacity: 0 });
      const tl = gsap.timeline();
      els.forEach((e, i) => tl.to(e, { opacity: 1, duration: M.dur(0.25), ease: 'power2.out' }, i * 0.14));
      return tl;
    }
    /* what the tank held before, in faded water, layer on layer from the floor (null clears it) */
    setMemory(L) {
      gsap.killTweensOf(this.memG);                 // a fade still running is superseded
      gsap.set(this.memG, { opacity: MEM_A });      // gsap's inline opacity would beat the attribute
      this.memG.innerHTML = '';
      if (!L) return;
      let k = 0;
      L.forEach((l) => { G.s('path', { d: this._band(k + l.n, k), fill: COL[l.c].mem }, this.memG); k += l.n; });
    }
    /* the memory L fades in (returns the tween); memOut() fades it away and clears it */
    memIn(L, dur) {
      this.setMemory(L);
      return gsap.fromTo(this.memG, { opacity: 0 }, { opacity: MEM_A, duration: M.dur(dur == null ? 0.5 : dur) });
    }
    memOut(dur) {
      return gsap.to(this.memG, { opacity: 0, duration: M.dur(dur == null ? 0.4 : dur), onComplete: () => this.setMemory(null) });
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
      const S = [this.surf, this.surfSoft, this.glint];
      if (top < 0) {
        this.depth.setAttribute('points', ''); this.wClip.setAttribute('points', '');
        S.forEach((e) => e.setAttribute('d', ''));
        this.glowFloor.setAttribute('opacity', 0);
        this.causEls.forEach((e) => e.setAttribute('points', ''));
        return;
      }
      /* each layer is drawn as all the water up to its own top, the highest first; every lower
         layer goes over it, so the colours meet in level, straight lines. Only the very top
         ripples. */
      const rip = this._ripple(nx, ny, cs[top]);
      for (let j = 0; j <= top; j++) {
        const i = top - j, el = this.polys[j];
        const poly = i === top ? rip.poly : clipHalf(R, nx, ny, cs[i]);
        if (poly.length < 3) { el.setAttribute('points', ''); continue; }
        el.setAttribute('points', pts(poly));
        el.setAttribute('fill', L[i].faded ? COL[L[i].c].mem : COL[L[i].c].fill);
      }
      const whole = rip.poly.length >= 3 ? pts(rip.poly) : '';
      this.depth.setAttribute('points', whole);
      this.wClip.setAttribute('points', whole);
      /* the sand under the glass picks up the colour of the bottom layer (the glass floor stays
         clear, so the bottom part looks no bigger than the others) */
      const low = COL[L[0].c];
      this.glowFloor.setAttribute('fill', low.solid);
      this.glowFloor.setAttribute('opacity', L[0].faded ? 0.1 : 0.26);

      /* the surface: the meniscus along the top, lit water just under it, a glint on it */
      if (!rip.at) S.forEach((e) => e.setAttribute('d', ''));
      else {
        const lineP = [], under = [], gl = [];
        for (let k = 0; k <= 24; k++) { lineP.push(rip.at(k / 24, 0)); under.push(rip.at(k / 24, 3.5)); }
        for (let k = 0; k <= 6; k++) gl.push(rip.at(0.12 + 0.16 * k / 6, 0.6));
        this.surf.setAttribute('d', line(lineP));
        this.surfSoft.setAttribute('d', line(under));
        this.glint.setAttribute('d', line(gl));
      }

      /* light falling through the water in slow-swaying shafts (upright glasses only) */
      const upright = Math.abs(this.pose.rot) < 0.5;
      const yTop = g.yBot - this.total() * g.partH;
      if (!upright || g.yBot - yTop < g.partH * 0.8) this.causEls.forEach((e) => e.setAttribute('points', ''));
      else {
        const ph = this.wavePh * 0.3, lean = g.inW * 0.07;
        this.causEls.forEach((e, i) => {
          const x = g.x0 + g.inW * (SHAFTS[i].u + 0.045 * Math.sin(ph + i * 2.1));
          const w0 = g.inW * SHAFTS[i].w, w1 = w0 * 1.8;
          e.setAttribute('points', pts([[x - w0 / 2, yTop - 6], [x + w0 / 2, yTop - 6], [x + lean + w1 / 2, g.yBot], [x + lean - w1 / 2, g.yBot]]));
          e.setAttribute('opacity', (0.6 + 0.4 * Math.sin(ph * 1.4 + i * 1.7)).toFixed(2));
        });
      }
    }
    /* all the water up to level c (n·p = c), with its top edge rippling: { poly, at }. The
       ripple is pinned at both walls, so the water meets the glass exactly on its level line;
       it is a hair's breadth when still and grows while the water is stirred or tipped.
       at(u, d): the point on the surface at u (0 = left wall, 1 = right wall), d px down into
       the water; null when the water has no top in view. */
    _ripple(nx, ny, c) {
      const poly = clipHalf(this.R, nx, ny, c);
      const ch = poly.length >= 3 ? chordOf(poly, nx, ny, c) : null;
      if (!ch) return { poly, at: null };
      const a = ch.ab[0], b = ch.ab[1], len = Math.hypot(b[0] - a[0], b[1] - a[1]);
      const amp = (Math.abs(this.pose.rot) > 0.5 ? 2.4 : 0.5) + this.agit * 4.5, ph = this.wavePh;
      const at = (u, d) => {
        const s = u * len;
        const w = amp * Math.sqrt(Math.sin(Math.PI * u)) * (Math.sin(ph + s * 0.075) * 0.7 + Math.sin(ph * 1.7 + s * 0.17 + 1.3) * 0.3) - (d || 0);
        return [a[0] + (b[0] - a[0]) * u + nx * w, a[1] + (b[1] - a[1]) * u + ny * w];
      };
      const N = Math.max(8, Math.round(len / 6)), wavy = [];
      for (let k = 1; k < N; k++) wavy.push(at(k / N));
      /* the rippling edge goes in place of the flat one, in the polygon's own order */
      if (ch.ab[0] !== poly[ch.i]) wavy.reverse();
      return { poly: poly.slice(0, ch.i + 1).concat(wavy, poly.slice(ch.i + 1)), at };
    }
    /* outer outline of the glass (off widens it, for the glow) */
    _body(off) {
      const g = this.g;
      return rrect(3 - off, g.yTop - off, this.w - 3 + off, g.yBase + off, g.rTop + off * 0.6, g.rOut + off);
    }
    /* the band of the inside between levels kBot and kTop (in parts), kBot below kTop */
    _band(kTop, kBot) {
      const g = this.g, yT = f1(g.yBot - kTop * g.partH), yB = f1(g.yBot - kBot * g.partH);
      return 'M' + g.x0 + ' ' + yT + 'H' + g.x1 + 'V' + yB + 'H' + g.x0 + 'Z';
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
    /* an empty tank the water has left: a dashed outline round faint glass. Its part lines stay
       clear enough to count, so a memory shown in it reads as so many parts. */
    ghost(on) {
      this.isGhost = on;
      this.outline.setAttribute('stroke-dasharray', on ? '18 13' : '');
      this.outline.setAttribute('stroke', on ? 'rgba(255,255,255,.9)' : '#e9fbff');
      const d = M.dur(0.4);
      gsap.to([this.back, this.sheen, this.rim, this.walls, this.base], { opacity: on ? 0.25 : 1, duration: d });
      gsap.to(this.linesG, { opacity: on ? 0.5 : 1, duration: d });
      gsap.to([this.front.firstChild, this.shadow], { opacity: on ? 0 : 1, duration: d });
    }
    dim(on, v) { return gsap.to(this.el, { autoAlpha: on ? (v || 0.45) : 1, duration: M.dur(0.4) }); }
    setLine(k) {
      const g = this.g, W = this.w;
      this.lineG.innerHTML = '';
      const y = g.yBot - k * g.partH;
      this.lineK = k;
      /* straight across the glass on the level line, and a little past it on both sides */
      const d = 'M-26 ' + f1(y) + 'H' + (W + 26);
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
    /* the middle of part k (1 = the bottom part) on the glass's centre line, in the glass's px:
       halfway between its two level lines, clear of both */
    partMid(k) { return { x: this.w / 2, y: this.g.yBot - (k - 0.5) * this.g.partH }; }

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
