/* intro-art.js: the opening film's painted art.

   Everything the film shows is painted here once, while the game loads, into offscreen
   canvases: the island (forested hills under a hazy peak, a beach with rocks and flowers,
   palm trunks, fronds and coconuts),
   fluffy clouds, a dolphin, a whale, gulls, a sailboat, jellyfish, an octopus, a seahorse
   and clownfish. They follow the style of the game's own creature sprites: soft shading,
   glossy light and cute faces, with outlines in a dark shade of each creature's own colour.
   The crab, pufferfish, turtle and small fish are the game's own sprite sheets
   (window.SPRITE_DATA).

   Fog: each picture also gets silhouettes in the water's two colours (and in the sky's
   haze), so the film can tint every creature toward the water by exactly its own distance,
   with no steps and no outlines left floating in the blue.

   G.IntroArt.load(base) loads the sheets; paint(imgs) paints everything (about 20 ms,
   some 30 MB of canvases); release() frees it after the film. intro.js sets FOG before
   drawing each thing. */
(function () {
  'use strict';
  const G = window.G || (window.G = {});
  const TAU = Math.PI * 2;
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  function rng(a) {
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  const hex = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
  const rgb = (c) => (typeof c === 'string' ? hex(c) : c);
  const rgba = (c, a) => { const v = rgb(c); return 'rgba(' + (v[0] | 0) + ',' + (v[1] | 0) + ',' + (v[2] | 0) + ',' + (a == null ? 1 : +(+a).toFixed(3)) + ')'; };
  const mix = (a, b, t) => { a = rgb(a); b = rgb(b); return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; };

  /* the film's fog colours (intro.js reads them from here) */
  const WATER_TOP = [26, 182, 238], WATER_DEEP = [3, 116, 194], HAZE = [214, 242, 255];

  /* the fog state the film sets before drawing each thing: mode 0 none, 1 under water, 2 sky haze */
  const FOG = { f: 0, mode: 0, t: 0, col: WATER_TOP };
  /* a colour (or a style string) tinted by the fog, for things drawn live */
  const fz = (col) => (FOG.mode && FOG.f > 0.005 ? mix(col, FOG.col, FOG.f) : col);
  const fc = (col, a) => rgba(fz(col), a);

  /* ============================================================
     Painting kit
     ============================================================ */
  function canvas(w, h) { const c = document.createElement('canvas'); c.width = Math.max(1, Math.ceil(w)); c.height = Math.max(1, Math.ceil(h)); return c; }
  /* a picture in local units: bounds [x0,x1] × [y0,y1], dens canvas px per unit */
  function sprite(x0, y0, x1, y1, dens, paint) {
    const cv = canvas((x1 - x0) * dens, (y1 - y0) * dens);
    const c = cv.getContext('2d');
    c.setTransform(dens, 0, 0, dens, -x0 * dens, -y0 * dens);
    c.lineJoin = 'round'; c.lineCap = 'round';
    paint(c);
    return { cv, x0, y0, w: x1 - x0, h: y1 - y0 };
  }
  function lgr(c, x0, y0, x1, y1, st) { const g = c.createLinearGradient(x0, y0, x1, y1); st.forEach((s) => g.addColorStop(s[0], typeof s[1] === 'string' && s[1][0] !== '#' ? s[1] : rgba(s[1], s[2]))); return g; }
  /* radial gradient with the light point at (hx, hy) inside the circle (x, y, r) */
  function rgr(c, hx, hy, x, y, r, st) { const g = c.createRadialGradient(hx, hy, 0, x, y, r); st.forEach((s) => g.addColorStop(s[0], typeof s[1] === 'string' && s[1][0] !== '#' ? s[1] : rgba(s[1], s[2]))); return g; }
  function within(c, path, fn) { c.save(); c.clip(path); fn(); c.restore(); }
  function stroke(c, path, lw, col) { c.save(); c.lineWidth = lw; c.strokeStyle = col; c.lineJoin = 'round'; c.lineCap = 'round'; c.stroke(path); c.restore(); }
  /* a soft round light or shadow */
  function spot(c, x, y, rx, ry, rot, col, a) {
    if (rx <= 0 || ry <= 0) return;
    c.save(); c.translate(x, y); if (rot) c.rotate(rot); c.scale(1, ry / rx);
    const g = c.createRadialGradient(0, 0, 0, 0, 0, rx);
    g.addColorStop(0, rgba(col, a)); g.addColorStop(1, rgba(col, 0));
    c.fillStyle = g; c.beginPath(); c.arc(0, 0, rx, 0, TAU); c.fill(); c.restore();
  }
  /* a cute eye, the same build as the game's sprites: lx, ly look (−1..1), blink 1 open … 0 shut */
  function eye(c, x, y, r, lx, ly, lw, ink, blink) {
    c.save(); c.translate(x, y);
    const b = blink == null ? 1 : Math.max(0.08, blink);
    if (b < 1) c.scale(1, b);
    c.beginPath(); c.ellipse(0, 0, r, r * 1.12, 0, 0, TAU);
    c.fillStyle = rgr(c, -r * 0.3, -r * 0.45, 0, 0, r * 1.15, [[0, fz('#ffffff')], [0.7, fz('#fbfdff')], [1, fz('#d9e4f1')]]); c.fill();
    c.lineWidth = lw; c.strokeStyle = fc(ink); c.stroke();
    const ir = r * 0.66, ix = lx * r * 0.24, iy = ly * r * 0.22 + r * 0.06;
    c.beginPath(); c.ellipse(ix, iy, ir, ir * 1.1, 0, 0, TAU);
    c.fillStyle = rgr(c, ix - ir * 0.25, iy - ir * 0.4, ix, iy, ir * 1.1, [[0, fz('#4d7fae')], [0.45, fz('#163f6c')], [1, fz('#05172e')]]); c.fill();
    c.beginPath(); c.ellipse(ix + ir * 0.04, iy + ir * 0.1, ir * 0.52, ir * 0.58, 0, 0, TAU); c.fillStyle = fc('#020a17'); c.fill();
    c.fillStyle = fc('#ffffff');
    c.beginPath(); c.ellipse(ix - ir * 0.33, iy - ir * 0.38, ir * 0.34, ir * 0.3, -0.5, 0, TAU); c.fill();
    c.beginPath(); c.arc(ix + ir * 0.36, iy + ir * 0.38, ir * 0.15, 0, TAU); c.fill();
    c.restore();
  }
  function smile(c, x, y, w, open, lw, ink) {
    c.beginPath();
    if (open > 0.05) {
      const p = () => { c.moveTo(x - w / 2, y); c.quadraticCurveTo(x, y + w * 0.12, x + w / 2, y); c.quadraticCurveTo(x, y + w * (0.25 + 0.6 * open), x - w / 2, y); c.closePath(); };
      p(); c.fillStyle = fc('#8a1d1a'); c.fill();
      c.save(); c.clip();
      c.beginPath(); c.ellipse(x, y + w * (0.22 + 0.45 * open), w * 0.28, w * 0.18, 0, 0, TAU); c.fillStyle = fc('#ff7383'); c.fill();
      c.restore();
      c.beginPath(); p(); c.lineWidth = lw; c.strokeStyle = fc(ink); c.stroke();
    } else {
      c.moveTo(x - w / 2, y); c.quadraticCurveTo(x, y + w * 0.38, x + w / 2, y);
      c.lineWidth = lw; c.strokeStyle = fc(ink); c.lineCap = 'round'; c.stroke();
    }
  }

  /* ============================================================
     Fog: silhouettes in the fog colours, blended by exactly the creature's distance
     ============================================================ */
  function silhouette(src, col, k) {
    const m = canvas((src.width || src.naturalWidth) * k, (src.height || src.naturalHeight) * k), c = m.getContext('2d');
    if (k < 1) {
      /* a smaller mask is grown by a hair, so its softer edge still covers the picture's own edge: no rim */
      const d = 0.6;
      [[0, 0], [d, 0], [-d, 0], [0, d], [0, -d]].forEach((o) => c.drawImage(src, o[0], o[1], m.width, m.height));
    } else c.drawImage(src, 0, 0, m.width, m.height);
    c.globalCompositeOperation = 'source-in';
    c.fillStyle = rgba(col); c.fillRect(0, 0, m.width, m.height);
    return m;
  }
  function masks(s, src, kind, k) {
    const im = src || s.cv;
    k = k || 0.5;
    if (kind === 'air') s.mH = silhouette(im, HAZE, k);
    else { s.mA = silhouette(im, WATER_TOP, k); s.mB = silhouette(im, WATER_DEEP, k); }
    s.mk = (s.mA || s.mH).width / (im.width || im.naturalWidth);
    return s;
  }
  /* lay the fog over what was just drawn from s (source rect in s px → dest rect) */
  function fogOver(c, s, sx, sy, sw, sh, dx, dy, dw, dh) {
    const f = FOG.f;
    if (f < 0.005 || !FOG.mode) return;
    const ga = c.globalAlpha, k = s.mk || 0.5;
    if (FOG.mode === 2) {
      if (s.mH) { c.globalAlpha = ga * f; c.drawImage(s.mH, sx * k, sy * k, sw * k, sh * k, dx, dy, dw, dh); }
    } else if (s.mA) {
      /* the fog colour is a mix of two: A at a1 then B at a2 gives exactly mix(A, B, t) at f */
      const a2 = f * FOG.t, a1 = f * (1 - FOG.t) / (1 - a2);
      if (a1 > 0.004) { c.globalAlpha = ga * a1; c.drawImage(s.mA, sx * k, sy * k, sw * k, sh * k, dx, dy, dw, dh); }
      if (a2 > 0.004) { c.globalAlpha = ga * a2; c.drawImage(s.mB, sx * k, sy * k, sw * k, sh * k, dx, dy, dw, dh); }
    }
    c.globalAlpha = ga;
  }
  /* draw a painted picture at its own local place (the caller has set the transform) */
  function put(c, s) {
    if (!s) return;
    c.drawImage(s.cv, s.x0, s.y0, s.w, s.h);
    fogOver(c, s, 0, 0, s.cv.width, s.cv.height, s.x0, s.y0, s.w, s.h);
  }
  /* draw frame i of a sheet with its anchor at the origin; ppu = sheet px per local unit */
  function frame(c, sh, i, ppu) {
    if (!sh || !sh.img) return;
    i = ((i % sh.n) + sh.n) % sh.n;
    const dw = sh.w / ppu, dh = sh.h / ppu, dx = -sh.ax / ppu, dy = -sh.ay / ppu;
    c.drawImage(sh.img, i * sh.w, 0, sh.w, sh.h, dx, dy, dw, dh);
    fogOver(c, sh, i * sh.w, 0, sh.w, sh.h, dx, dy, dw, dh);
  }

  /* ============================================================
     The painted pictures
     ============================================================ */
  const S = {};

  /* ---------- a bottlenose dolphin, facing +x, ~250 units nose to flukes ---------- */
  function paintDolphin() {
    const INK = '#1b3658', LW = 3.3;
    const body = new Path2D('M 124 8 C 118 3 108 1 98 0 C 92 -16 82 -24 66 -27 C 44 -33 14 -36 -20 -31 C -52 -26 -82 -14 -112 -4 L -112 4 C -84 12 -56 24 -20 30 C 14 35 52 31 80 20 C 92 15 104 14 112 13 C 118 12 123 10 124 8 Z');
    const dorsal = new Path2D('M 12 -33 C 4 -50 -12 -64 -38 -72 C -27 -57 -24 -42 -30 -28 Z');
    const finFar = new Path2D('M 40 21 C 34 37 22 47 6 52 C 15 40 19 30 24 21 Z');
    const finNear = new Path2D('M 52 17 C 48 38 35 52 14 59 C 23 45 28 31 30 19 Z');
    S.dolphin = sprite(-118, -78, 130, 64, 2.8, (c) => {
      c.fillStyle = lgr(c, 0, 20, 0, 52, [[0, '#4a7cad'], [1, '#2c5a8b']]); c.fill(finFar); stroke(c, finFar, LW, INK);
      c.fillStyle = lgr(c, 0, -72, 0, -28, [[0, '#30598a'], [1, '#4a7db0']]); c.fill(dorsal);
      within(c, dorsal, () => { spot(c, -12, -56, 16, 5, -0.7, '#a7cdee', 0.55); spot(c, -30, -36, 10, 14, 0, '#1d4776', 0.35); });
      stroke(c, dorsal, LW, INK);
      /* counter-shaded: slate back, silver flank, white belly */
      c.fillStyle = lgr(c, 0, -36, 0, 34, [[0, '#2f5a8a'], [0.28, '#4a80b6'], [0.48, '#7db0dc'], [0.6, '#c6e3f6'], [1, '#f4fbff']]);
      c.fill(body);
      within(c, body, () => {
        spot(c, 34, 6, 62, 13, 0.1, '#ffffff', 0.32);             // the pale blaze along the flank
        spot(c, 8, -27, 66, 6, -0.04, '#ffffff', 0.55);           // wet shine on the back
        spot(c, 80, -17, 14, 6, -0.55, '#ffffff', 0.65);          // light on the melon
        spot(c, 108, 4, 12, 4, 0, '#ffffff', 0.5);                // on the beak
        spot(c, -96, 1, 42, 14, 0, '#163d68', 0.38);              // the tail stock in shade
        spot(c, 12, 34, 84, 6, 0, '#9fcdee', 0.65);               // blue light off the water on the belly
        [[40, -30, 4], [-6, -31, 3], [-40, -24, 2.5], [60, -26, 2]].forEach((g) => spot(c, g[0], g[1], g[2] * 2.2, g[2] * 0.7, -0.08, '#ffffff', 0.85));
      });
      stroke(c, body, LW, INK);
      c.beginPath(); c.moveTo(43, -32.6); c.quadraticCurveTo(48, -29.4, 53, -32); c.lineWidth = 1.8; c.strokeStyle = INK; c.stroke();   // blowhole
      c.beginPath(); c.moveTo(111, 11.6); c.bezierCurveTo(100, 13.4, 88, 13.2, 80, 10.4); c.quadraticCurveTo(75.5, 8.6, 75, 5.2); c.lineWidth = 2.3; c.strokeStyle = INK; c.stroke();
      spot(c, 84, 3.5, 8.5, 4.5, 0, '#ff8fb0', 0.5);
      eye(c, 70, -7, 7.4, 0.55, -0.05, 2, INK);
      c.fillStyle = lgr(c, 0, 17, 0, 59, [[0, '#5b8fc2'], [1, '#356597']]); c.fill(finNear);
      within(c, finNear, () => { spot(c, 38, 28, 12, 3.2, 1.05, '#d5eafa', 0.65); spot(c, 18, 54, 8, 5, 0, '#1d4776', 0.3); });
      stroke(c, finNear, LW, INK);
    });
    const fl = new Path2D('M -102 -3 C -114 -9 -128 -22 -147 -31 C -139 -15 -139 -5 -133 0 C -139 5 -139 15 -147 31 C -128 22 -114 9 -102 3 Z');
    S.dolphinFlukes = sprite(-152, -36, -96, 36, 2.8, (c) => {
      c.fillStyle = lgr(c, -150, 0, -100, 0, [[0, '#2a5585'], [1, '#4677aa']]); c.fill(fl);
      within(c, fl, () => { spot(c, -128, -15, 13, 3, -0.62, '#a9d0ef', 0.55); spot(c, -128, 15, 13, 3, 0.62, '#1c4673', 0.35); });
      stroke(c, fl, LW, INK);
    });
  }

  /* ---------- a big friendly whale (humpback-like), facing +x, ~520 long ---------- */
  function paintWhale() {
    const INK = '#173a66', LW = 3;
    const body = new Path2D('M 232 2 C 232 -26 214 -46 182 -54 C 130 -68 60 -76 -10 -66 C -80 -56 -150 -32 -212 -8 L -212 6 C -150 26 -80 52 0 66 C 70 74 150 70 196 46 C 216 36 230 22 232 2 Z');
    const hump = new Path2D('M -84 -44 C -98 -66 -118 -74 -140 -72 C -130 -60 -130 -48 -132 -34 Z');
    const belly = new Path2D('M 231 11 C 200 30 150 37 100 37 C 40 40 -40 34 -120 20 L -214 7 L -214 90 L 240 90 Z');
    S.whale = sprite(-218, -84, 238, 78, 1.5, (c) => {
      c.fillStyle = lgr(c, 0, -78, 0, -46, [[0, '#244f86'], [1, '#3266a2']]); c.fill(hump);
      within(c, hump, () => spot(c, -116, -66, 14, 4, -0.4, '#8db8e2', 0.5));
      stroke(c, hump, LW, INK);
      c.fillStyle = lgr(c, 0, -76, 0, 70, [[0, '#204a80'], [0.32, '#3267a4'], [0.52, '#4d85c1'], [1, '#6ea2d4']]);
      c.fill(body);
      within(c, body, () => {
        c.fillStyle = lgr(c, 0, 18, 0, 72, [[0, '#b7d6ee'], [1, '#e4f1fb']]); c.fill(belly);   // pale grooved throat and belly
        c.strokeStyle = 'rgba(104,146,190,0.6)'; c.lineWidth = 1.9;
        for (let i = 0; i < 8; i++) { c.beginPath(); c.moveTo(220 - i * 5, 22 + i * 6); c.bezierCurveTo(150, 40 + i * 5.5, 40, 47 + i * 4.6, -90, 30 + i * 3.4); c.stroke(); }
        const r = rng(7);
        for (let i = 0; i < 34; i++) { const rx = 3 + r() * 8; spot(c, -190 + r() * 400, -62 + r() * 54, rx, rx * 0.75, 0, '#b4d4f0', 0.3); }   // mottled back
        spot(c, 40, -60, 150, 9, -0.05, '#ffffff', 0.36);
        spot(c, 196, -30, 28, 12, -0.6, '#ffffff', 0.38);
        spot(c, -172, 4, 74, 26, 0, '#123663', 0.42);
        spot(c, 60, 66, 160, 10, 0, '#ffffff', 0.35);
        [[214, 30, 3.4], [206, 37, 2.6], [221, 22, 2.2], [197, 41, 2.1], [226, 13, 1.8]].forEach((b) => {
          c.beginPath(); c.arc(b[0], b[1], b[2], 0, TAU); c.fillStyle = '#e8eef3'; c.fill(); c.lineWidth = 0.9; c.strokeStyle = '#7d93a9'; c.stroke();
        });
      });
      stroke(c, body, LW, INK);
      c.beginPath(); c.moveTo(229, 13); c.bezierCurveTo(200, 28, 160, 32, 132, 28); c.quadraticCurveTo(123, 27, 121, 20.5); c.lineWidth = 2.5; c.strokeStyle = INK; c.stroke();
      spot(c, 142, 18, 11, 5, 0, '#ff8fb0', 0.45);
      eye(c, 153, 3, 7.2, 0.55, 0, 2, INK);
    });
    const fin = new Path2D('M 122 42 C 96 72 46 98 -22 106 C 18 90 56 68 82 42 Z');
    S.whaleFin = sprite(-30, 34, 130, 112, 1.5, (c) => {
      c.fillStyle = lgr(c, 0, 40, 0, 106, [[0, '#4a80bd'], [1, '#2c5d97']]); c.fill(fin);
      within(c, fin, () => {
        spot(c, 54, 76, 66, 7, 0.42, '#dcecf9', 0.6);
        [[96, 58], [74, 72], [50, 84], [24, 94]].forEach((k) => spot(c, k[0], k[1], 4, 3, 0, '#e8f2fb', 0.7));   // the knobbly edge
      });
      stroke(c, fin, LW, INK);
    });
    const fl = new Path2D('M -204 -5 C -230 -16 -254 -42 -286 -60 C -272 -32 -272 -12 -264 0 C -272 12 -272 32 -286 60 C -254 42 -230 16 -204 5 Z');
    S.whaleFlukes = sprite(-292, -66, -198, 66, 1.5, (c) => {
      c.fillStyle = lgr(c, -290, 0, -200, 0, [[0, '#22487b'], [1, '#3a6eaa']]); c.fill(fl);
      within(c, fl, () => { spot(c, -250, -30, 22, 4, -0.7, '#9cc3e8', 0.5); spot(c, -250, 30, 22, 5, 0.7, '#12325c', 0.35); });
      stroke(c, fl, LW, INK);
    });
  }

  /* ---------- a gull: body and wings (the wings flap by squashing) ---------- */
  function paintGull() {
    const INK = '#4c5a69';
    const body = new Path2D('M 33 -3 C 30 -11 22 -13 14 -10 C 2 -11 -14 -9 -26 -5 L -38 -7 L -33 1 L -38 8 C -24 8 -8 9 6 8 C 18 9 28 6 33 -3 Z');
    S.gull = sprite(-42, -16, 48, 13, 4, (c) => {
      c.fillStyle = lgr(c, 0, -13, 0, 9, [[0, '#ffffff'], [0.6, '#f1f5f8'], [1, '#c6d2dd']]); c.fill(body);
      within(c, body, () => { spot(c, -6, -9.5, 28, 4, 0, '#aebdcb', 0.75); spot(c, 20, -8, 9, 4, 0, '#ffffff', 0.9); });
      stroke(c, body, 1.5, INK);
      const bk = new Path2D('M 31 -5 L 45 -2 L 31 1.6 Z');
      c.fillStyle = lgr(c, 31, -5, 31, 2, [[0, '#ffd75a'], [1, '#f0a81e']]); c.fill(bk); stroke(c, bk, 1.1, '#8a6510');
      c.beginPath(); c.arc(40.5, -0.6, 1.1, 0, TAU); c.fillStyle = '#e8483a'; c.fill();
      c.beginPath(); c.arc(25, -6, 1.9, 0, TAU); c.fillStyle = '#1b2430'; c.fill();
      c.beginPath(); c.arc(25.5, -6.7, 0.65, 0, TAU); c.fillStyle = '#ffffff'; c.fill();
    });
    const wingShape = 'M 6 1 C 2 -14 -14 -30 -45 -41 C -34 -28 -24 -15 -13 3 Z';
    const wing = (dark) => sprite(-50, -46, 10, 7, 4, (c) => {
      const p = new Path2D(wingShape);
      c.fillStyle = lgr(c, 4, 0, -44, -40, [[0, dark ? '#b6c2ce' : '#e3eaf0'], [1, dark ? '#98a6b4' : '#c5d0db']]); c.fill(p);
      within(c, p, () => {
        c.save(); c.rotate(Math.atan2(-41, -45)); c.fillStyle = '#20282f'; c.fillRect(42, -30, 40, 60); c.restore();   // black wingtip
        spot(c, -38, -36, 3.2, 2, -0.7, '#ffffff', 0.95);                                                         // the white mirror
        c.beginPath(); c.moveTo(5, -1); c.bezierCurveTo(1, -14, -14, -29, -40, -39); c.lineWidth = 2.4; c.strokeStyle = 'rgba(255,255,255,0.75)'; c.stroke();
      });
      stroke(c, p, 1.3, INK);
    });
    S.gullWing = wing(false); S.gullWingFar = wing(true);
  }

  /* ---------- a little sailboat on the horizon ---------- */
  function paintBoat() {
    S.boat = sprite(-48, -80, 48, 12, 3, (c) => {
      const hull = new Path2D('M -42 -8 L 42 -8 C 38 0 32 8 26 9 L -28 9 C -34 6 -38 0 -42 -8 Z');
      c.fillStyle = lgr(c, 0, -8, 0, 9, [[0, '#ffffff'], [0.45, '#f1f4f7'], [0.46, '#d9483a'], [1, '#a92f25']]); c.fill(hull); stroke(c, hull, 1.8, '#3a2a2a');
      c.fillStyle = '#8a5a34'; c.fillRect(-1.6, -72, 3.2, 64);
      const sail = new Path2D('M 3 -70 C 18 -50 30 -30 36 -12 L 3 -12 Z');
      c.fillStyle = lgr(c, 3, -70, 36, -12, [[0, '#ffffff'], [1, '#e6edf3']]); c.fill(sail);
      within(c, sail, () => spot(c, 26, -16, 18, 8, 0, '#b9c6d2', 0.5));
      stroke(c, sail, 1.6, '#55606b');
      const jib = new Path2D('M -3 -64 C -14 -44 -22 -28 -27 -12 L -3 -12 Z');
      c.fillStyle = lgr(c, -3, -64, -27, -12, [[0, '#fffaf0'], [1, '#e9e2d2']]); c.fill(jib); stroke(c, jib, 1.6, '#55606b');
    });
  }

  /* ---------- clouds: soft cumulus, lit from the upper left, no outlines ---------- */
  function paintCloud(seed, W, H) {
    const r = rng(seed);
    const prof = (x) => Math.pow(Math.max(0, 1 - Math.pow(x / W, 2)), 0.55);   // 1 mid-cloud … 0 at the ends
    const puffs = [];
    /* the base: overlapping puffs, each a little past the last, smaller toward the tapered ends */
    for (let x = -W; x <= W;) {
      const k = prof(x), rr = 8 + 18 * k;
      puffs.push({ x, y: 14 - rr * 0.6, r: rr });
      x += rr * 0.7;
    }
    /* billows along the dome */
    const nt = 3 + Math.round(W / 34);
    for (let i = 0; i < nt; i++) {
      const u = ((i + 0.5) / nt) * 2 - 1, x = u * W * 0.66 + (r() - 0.5) * W * 0.1, k = prof(x);
      const rr = H * (0.26 + 0.24 * k) * (0.85 + r() * 0.3);
      puffs.push({ x, y: 12 - H * 0.5 * k - rr * 0.3, r: rr });
    }
    /* the crown: two big lobes on top, off-centre */
    puffs.push({ x: (r() - 0.7) * W * 0.32, y: -H * 0.6, r: H * 0.44 });
    puffs.push({ x: (r() + 0.1) * W * 0.3, y: -H * 0.42, r: H * 0.36 });
    const x0 = -W - 30, x1 = W + 30, y0 = -H * 1.25 - 14, y1 = 34;
    return sprite(x0, y0, x1, y1, 1.8, (c) => {
      puffs.forEach((p) => {
        c.beginPath(); c.arc(p.x, p.y, p.r, 0, TAU);
        c.fillStyle = rgr(c, p.x, p.y, p.x, p.y, p.r, [[0, '#ffffff'], [0.92, '#ffffff'], [1, 'rgba(255,255,255,0)']]);
        c.fill();
      });
      c.globalCompositeOperation = 'source-atop';
      /* cool shade underneath, warm light on top */
      c.fillStyle = lgr(c, 0, y0, 0, y1, [[0, '#fbfdff'], [0.4, '#eef4fb'], [0.75, '#d3e0ef'], [1, '#bccfe4']]);
      c.fillRect(x0, y0, x1 - x0, y1 - y0);
      /* every lobe rounds into the light, lowest first so the upper ones sit in front */
      puffs.slice().sort((a, b) => b.y - a.y).forEach((p) => {
        spot(c, p.x + p.r * 0.25, p.y + p.r * 0.45, p.r * 0.9, p.r * 0.45, 0, '#9fb6d2', 0.22);
        spot(c, p.x - p.r * 0.2, p.y - p.r * 0.32, p.r * 0.92, p.r * 0.8, 0, '#ffffff', 0.92);
      });
      spot(c, -W * 0.25, -H * 0.85, W * 0.7, H * 0.5, 0, '#fffbea', 0.5);
      /* a soft flat base */
      c.globalCompositeOperation = 'destination-out';
      c.fillStyle = lgr(c, 0, 17, 0, 30, [[0, 'rgba(0,0,0,0)'], [1, 'rgba(0,0,0,1)']]);
      c.fillRect(x0, 17, x1 - x0, 20);
      c.globalCompositeOperation = 'source-over';
    });
  }

  /* ---------- the island ---------- */
  /* stamps: painted tree crowns (lumpy, lit from the upper left, casting a soft shadow
     down onto whatever grows behind), pressed across the hills by the hundred */
  const GREENS = [
    ['#bde873', '#76c046', '#3d8a37'],   // sunlit yellow-green
    ['#a3dd6b', '#58ad45', '#2f7a39'],   // green
    ['#8fd36a', '#43994a', '#256639'],   // deep green
    ['#92d6a0', '#3f9a66', '#215f43']    // blue-green
  ];
  function crownStamp(r, R, pal, nl) {
    const D = 2, w = R * 3.4, h = R * 3.1, oy = R * 1.5;
    const cv = canvas(w * D, h * D), c = cv.getContext('2d');
    c.scale(D, D); c.translate(w / 2, oy);
    spot(c, R * 0.2, R * 0.6, R * 1.4, R * 0.85, 0, '#08361b', 0.5);   // its shadow on the trees behind
    const lumps = [];
    for (let i = 0; i < nl; i++) {
      const a = Math.PI * (1.04 + (0.92 * i) / (nl - 1));
      lumps.push({ x: Math.cos(a) * R * 0.68, y: Math.sin(a) * R * 0.5 + R * 0.16, r: R * (0.38 + r() * 0.14) });
    }
    lumps.push({ x: (r() - 0.5) * R * 0.3, y: -R * 0.44, r: R * 0.5 });
    lumps.push({ x: -R * 0.32, y: R * 0.24, r: R * 0.54 });
    lumps.push({ x: R * 0.3, y: R * 0.3, r: R * 0.5 });
    lumps.sort((a, b) => a.y - b.y);
    lumps.forEach((b) => {
      c.beginPath(); c.arc(b.x, b.y, b.r, 0, TAU);
      c.fillStyle = rgr(c, b.x - b.r * 0.4, b.y - b.r * 0.5, b.x, b.y, b.r * 1.05, [[0, pal[0]], [0.55, pal[1]], [1, pal[2]]]);
      c.fill();
      for (let k = 0; k < 6; k++) {   // leaves catching the light
        const a = Math.PI * (0.95 + r() * 0.85), d = b.r * (0.3 + r() * 0.55);
        c.beginPath(); c.ellipse(b.x + Math.cos(a) * d, b.y + Math.sin(a) * d, b.r * 0.19, b.r * 0.09, a + Math.PI / 2, 0, TAU);
        c.fillStyle = 'rgba(240,255,190,0.3)'; c.fill();
      }
      spot(c, b.x + b.r * 0.25, b.y + b.r * 0.5, b.r * 0.75, b.r * 0.4, 0, pal[2], 0.35);
    });
    return { cv, w, h, ox: w / 2, oy };
  }
  function paintIsland() {
    const r = rng(2024);
    const ridgeY = (x) => -Math.max(
      250 * Math.exp(-Math.pow((x + 175) / 150, 2)),
      276 * Math.exp(-Math.pow((x - 250) / 165, 2)),
      182 * Math.exp(-Math.pow((x - 30) / 250, 2)),
      70 * Math.exp(-Math.pow(x / 470, 6)));
    /* the hills (filled dark, so the gaps between crowns read as shade) */
    const hill = new Path2D();
    hill.moveTo(-470, -16);
    for (let x = -470; x <= 470; x += 10) hill.lineTo(x, ridgeY(x) + 12);
    hill.lineTo(470, -16); hill.closePath();
    /* a far peak, hazy blue, rising between the two hills */
    const farY = (x) => -300 * Math.exp(-Math.pow((x - 40) / 140, 2)) - 10;
    const far = new Path2D();
    far.moveTo(-180, -20);
    for (let x = -180; x <= 260; x += 9) { const y = farY(x) + 6; far.lineTo(x, y); far.quadraticCurveTo(x + 4.5, y - 5 - (x * 7 % 3), x + 9, farY(x + 9) + 6); }
    far.lineTo(260, -20); far.closePath();
    const nz = (x, y) => Math.sin(x * 0.013 + 1.7) * Math.sin(y * 0.024 - 0.6) + 0.55 * Math.sin(x * 0.034 + y * 0.019 + 2.1);
    const crowns = [];
    GREENS.forEach((pal) => { for (let v = 0; v < 4; v++) crowns.push(crownStamp(r, 22, pal, 5 + (v % 2))); });
    const bushes = [];
    for (let v = 0; v < 6; v++) bushes.push(crownStamp(r, 20, GREENS[v % 3], 7));
    const press = (c, st, x, y, k) => c.drawImage(st.cv, x - st.ox * k, y - st.oy * k, st.w * k, st.h * k);
    const pick = (x, y) => { const n = nz(x, y) + (r() - 0.5) * 0.5; return crowns[(n > 0.7 ? 0 : n > 0.05 ? 1 : n > -0.6 ? 2 : 3) * 4 + Math.floor(r() * 4)]; };
    const beach = new Path2D('M -545 6 C -470 -48 -300 -60 -40 -60 C 200 -60 430 -58 548 6 C 520 10 300 8 0 8 C -300 8 -500 10 -545 6 Z');
    const trunks = [
      { x: 0, y: 2, h: 300, lean: -0.32 }, { x: -210, y: -42, h: 260, lean: -0.36 },
      { x: 60, y: -58, h: 330, lean: 0.18 }, { x: 270, y: -46, h: 240, lean: 0.4 }
    ];
    S.palms = trunks.map((t, i) => ({ x: t.x + t.lean * t.h, y: t.y - t.h, ph: i * 1.3 + 0.4, s: 0.95 + (i % 2) * 0.1 }));
    S.island = sprite(-560, -425, 562, 30, 1.6, (c) => {
      /* the far peak */
      c.fillStyle = lgr(c, 0, -310, 0, -20, [[0, '#a9d6cc'], [0.5, '#8fc3b6'], [1, '#79b0a4']]); c.fill(far);
      within(c, far, () => {
        spot(c, -10, -250, 90, 60, -0.4, '#e4f6ee', 0.5);    // sunlit flank
        spot(c, 120, -200, 80, 90, 0, '#5c9389', 0.35);      // the shaded side
        for (let k = 0; k < 26; k++) { const x = -120 + r() * 320, y = farY(x) + 20 + r() * 150; spot(c, x, y, 10 + r() * 8, 6 + r() * 4, 0, r() < 0.5 ? '#c4e6dc' : '#6fa498', 0.35); }
      });
      /* the main hills */
      c.fillStyle = lgr(c, 0, -290, 0, -20, [[0, '#4f9a45'], [0.55, '#2f7838'], [1, '#1f5a2e']]); c.fill(hill);
      /* the treeline: crowns along the ridge make the skyline */
      for (let x = -456; x <= 456; x += 17 + r() * 6) press(c, pick(x, ridgeY(x)), x, ridgeY(x) + 10 + r() * 3, 0.62 + r() * 0.2);
      /* then row on row down the slopes, each row nearer and a little larger */
      for (let y = -300; y <= -16; y += 13) {
        let x = -466 + r() * 14;
        while (x <= 466) {
          const depth = clamp((y + 290) / 280, 0, 1), k = 0.6 + depth * 0.45 + r() * 0.18;
          if (y >= ridgeY(x) + 12) press(c, pick(x, y), x + (r() - 0.5) * 6, y + (r() - 0.5) * 5, k);
          x += 22 * k * (0.7 + r() * 0.3);
        }
      }
      /* sunlight from the upper left, shade to the right, haze on the far tops, shade at the foot */
      c.save(); c.globalCompositeOperation = 'source-atop';
      spot(c, -260, -220, 280, 150, -0.3, '#fff3a8', 0.3);
      spot(c, 130, -220, 220, 120, 0, '#fff3a8', 0.18);
      spot(c, 430, -110, 210, 160, 0, '#0b4422', 0.3);
      c.fillStyle = lgr(c, 0, -300, 0, -170, [[0, 'rgba(200,238,232,0.3)'], [1, 'rgba(200,238,232,0)']]); c.fillRect(-560, -320, 1120, 160);
      c.fillStyle = lgr(c, 0, -70, 0, -16, [[0, 'rgba(10,50,25,0)'], [1, 'rgba(10,50,25,0.4)']]); c.fillRect(-560, -70, 1120, 60);
      c.restore();
      /* the beach */
      c.fillStyle = lgr(c, 0, -60, 0, 8, [[0, '#fff1c4'], [0.5, '#f9dd98'], [0.82, '#efc77c'], [0.83, '#dcb26c'], [1, '#c99f5c']]);
      c.fill(beach);
      within(c, beach, () => {
        for (let k = 0; k < 520; k++) { const x = -520 + r() * 1050, y = -56 + r() * 60; c.beginPath(); c.arc(x, y, 0.7 + r() * 1.3, 0, TAU); c.fillStyle = r() < 0.5 ? 'rgba(170,120,60,0.35)' : 'rgba(255,255,240,0.55)'; c.fill(); }
        c.beginPath(); c.moveTo(-540, -3); c.bezierCurveTo(-300, -6, 300, -6, 545, -3); c.lineWidth = 2; c.strokeStyle = 'rgba(255,250,230,0.7)'; c.stroke();   // the wet line
        spot(c, -150, -40, 220, 18, 0, '#ffffff', 0.35);
      });
      /* undergrowth along the back of the beach */
      for (let x = -472; x <= 480; x += 15 + r() * 9) {
        const y = -58 + Math.pow(Math.abs(x) / 540, 3) * 40 + (r() - 0.5) * 4;
        press(c, bushes[Math.floor(r() * bushes.length)], x, y - 6, 0.55 + r() * 0.3);
      }
      /* tropical flowers */
      for (let k = 0; k < 46; k++) {
        const x = -440 + r() * 900, y = -72 + r() * 18 + Math.pow(Math.abs(x) / 540, 3) * 40;
        const col = ['#ff5a7a', '#ffd23a', '#ff8a3a', '#ffffff', '#ff73c8'][k % 5];
        for (let p = 0; p < 5; p++) { const a = p * TAU / 5; c.beginPath(); c.arc(x + Math.cos(a) * 2.2, y + Math.sin(a) * 2.2, 1.9, 0, TAU); c.fillStyle = col; c.fill(); }
        c.beginPath(); c.arc(x, y, 1.2, 0, TAU); c.fillStyle = '#fff3a0'; c.fill();
      }
      /* palm trunks: ringed, lit from the left */
      trunks.forEach((t) => {
        const n = 16, pt = (u) => [t.x + t.lean * t.h * u * u, t.y - t.h * u];
        c.beginPath(); c.ellipse(t.x, t.y + 1, 22, 5, 0, 0, TAU); c.fillStyle = 'rgba(120,80,30,0.25)'; c.fill();
        for (let i = 0; i < n; i++) {
          const a = pt(i / n), b = pt((i + 1) / n), w0 = 15 - i * 0.55 + (i === 0 ? 4 : 0), w1 = 15 - (i + 1) * 0.55;
          const seg = new Path2D(); seg.moveTo(a[0] - w0, a[1]); seg.lineTo(b[0] - w1 - 1.5, b[1]); seg.lineTo(b[0] + w1 + 1.5, b[1]); seg.lineTo(a[0] + w0, a[1]); seg.closePath();
          c.fillStyle = lgr(c, a[0] - w0, 0, a[0] + w0, 0, [[0, '#d9a066'], [0.35, '#bd8148'], [1, '#7d5129']]); c.fill(seg);
          c.beginPath(); c.moveTo(b[0] - w1 - 1.5, b[1]); c.quadraticCurveTo(b[0], b[1] + 4, b[0] + w1 + 1.5, b[1]); c.lineWidth = 2.2; c.strokeStyle = 'rgba(90,55,25,0.85)'; c.stroke();
          stroke(c, seg, 1.6, 'rgba(80,48,22,0.9)');
        }
      });
      /* boulders at both ends of the beach */
      const rock = (x, y, rx, ry, seed) => {
        const rr = rng(seed);
        const p = new Path2D(); p.moveTo(x - rx, y);
        for (let i = 0; i <= 10; i++) { const a = Math.PI + (i / 10) * Math.PI, k = 0.88 + rr() * 0.18; p.lineTo(x + Math.cos(a) * rx * k, y + Math.sin(a) * ry * k); }
        p.closePath();
        c.fillStyle = lgr(c, 0, y - ry, 0, y, [[0, '#d2dce6'], [0.5, '#9cabbd'], [1, '#68798f']]); c.fill(p);
        within(c, p, () => {
          spot(c, x - rx * 0.35, y - ry * 0.7, rx * 0.55, ry * 0.3, -0.3, '#ffffff', 0.55);
          spot(c, x + rx * 0.45, y - ry * 0.2, rx * 0.5, ry * 0.6, 0, '#3e4d61', 0.35);
          spot(c, x - rx * 0.1, y - ry * 0.95, rx * 0.4, ry * 0.18, 0, '#6fb14e', 0.6);   // moss
          c.fillStyle = 'rgba(40,55,75,0.35)'; c.fillRect(x - rx, y - ry * 0.14, rx * 2, ry * 0.2);   // wet foot
          c.strokeStyle = 'rgba(60,72,90,0.5)'; c.lineWidth = 1.3;
          c.beginPath(); c.moveTo(x - rx * 0.2, y - ry * 0.8); c.lineTo(x - rx * 0.05, y - ry * 0.4); c.lineTo(x + rx * 0.12, y - ry * 0.3); c.stroke();
        });
        stroke(c, p, 1.6, '#4b5b70');
      };
      rock(-440, 4, 44, 34, 3); rock(-392, 6, 24, 18, 5); rock(-480, 7, 18, 12, 9); rock(424, 6, 38, 30, 7); rock(470, 8, 18, 13, 11);
      /* grass tufts and a small starfish */
      for (let k = 0; k < 18; k++) {
        const x = -420 + r() * 860, y = -50 + r() * 12 + Math.pow(Math.abs(x) / 540, 3) * 40;
        c.strokeStyle = r() < 0.5 ? '#4faa3c' : '#3b8f35'; c.lineWidth = 1.6;
        for (let b = 0; b < 5; b++) { c.beginPath(); c.moveTo(x + b * 1.6 - 3, y); c.quadraticCurveTo(x + b * 2 - 4, y - 7, x + (b - 2) * 4, y - 10 - r() * 5); c.stroke(); }
      }
      c.save(); c.translate(160, -14); c.rotate(0.3);
      c.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? 3 : 7; c.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); } c.closePath();
      c.fillStyle = '#ff8a3a'; c.fill(); c.lineWidth = 1; c.strokeStyle = '#b5521a'; c.stroke(); c.restore();
    });
    /* fronds: a long drooping leaf of broad leaflets; drawn live so the wind can move them */
    const frond = (len, droop, seed) => {
      const rr = rng(seed);
      const pt = (u) => [len * u, -len * 0.17 * Math.sin(Math.PI * u * 0.85) + droop * len * u * u];
      const N = 13, lf = [];
      for (let i = 0; i < N; i++) {
        const u0 = 0.05 + 0.95 * i / N, u1 = 0.05 + 0.95 * (i + 1) / N, p0 = pt(u0), p1 = pt(u1);
        const a = Math.atan2(p1[1] - p0[1], p1[0] - p0[0]);
        const L = len * 0.34 * Math.pow(Math.sin(Math.PI * Math.min(1, (u0 + u1) * 0.5 * 1.04)), 0.6) * (0.9 + rr() * 0.2) + 3;
        lf.push({ p0, p1, a, L, tb: [p1[0] + Math.cos(a + 0.95) * L, p1[1] + Math.sin(a + 0.95) * L], tt: [p1[0] + Math.cos(a - 0.7) * L * 0.5, p1[1] + Math.sin(a - 0.7) * L * 0.5] });
      }
      const end = pt(1);
      return sprite(-8, -len * 0.4, len + 14, droop * len + len * 0.42, 1.6, (c) => {
        const path = new Path2D();
        path.moveTo(0, 0);
        lf.forEach((l) => { path.lineTo(l.p0[0], l.p0[1] - 1.2); path.quadraticCurveTo((l.p0[0] + l.tt[0]) / 2, (l.p0[1] + l.tt[1]) / 2 - 2, l.tt[0], l.tt[1]); });
        path.lineTo(end[0] + 6, end[1] + 2);
        for (let i = N - 1; i >= 0; i--) { const l = lf[i]; path.lineTo(l.tb[0], l.tb[1]); path.quadraticCurveTo((l.p0[0] + l.tb[0]) / 2 - 3, (l.p0[1] + l.tb[1]) / 2 - 3, l.p0[0], l.p0[1] + 1.5); }
        path.closePath();
        c.fillStyle = lgr(c, 0, -len * 0.2, 0, droop * len + len * 0.3, [[0, '#a9e872'], [0.45, '#66c04a'], [1, '#2f8634']]); c.fill(path);
        within(c, path, () => {
          c.strokeStyle = 'rgba(30,95,40,0.55)'; c.lineWidth = 1.1;
          lf.forEach((l) => { c.beginPath(); c.moveTo(l.p0[0], l.p0[1]); c.lineTo(l.tb[0], l.tb[1]); c.stroke(); c.beginPath(); c.moveTo(l.p0[0], l.p0[1]); c.lineTo(l.tt[0], l.tt[1]); c.stroke(); });
          lf.forEach((l, i) => { if (i % 2 === 0) spot(c, (l.p0[0] + l.tb[0]) / 2, (l.p0[1] + l.tb[1]) / 2 - 2, l.L * 0.25, l.L * 0.08, l.a + 0.95, '#ffffff', 0.25); });
        });
        c.lineWidth = 1.2; c.strokeStyle = '#2a6c2c'; c.lineJoin = 'round'; c.stroke(path);
        c.beginPath(); c.moveTo(0, 0); for (let i = 1; i <= 30; i++) { const p = pt(i / 30); c.lineTo(p[0], p[1]); }
        c.lineWidth = 2.4; c.strokeStyle = '#c3c95a'; c.stroke();
      });
    };
    S.fronds = [frond(158, 0.62, 1), frond(136, 0.5, 2), frond(108, 0.3, 3)];
    S.coconuts = sprite(-20, -6, 20, 28, 1.6, (c) => {
      [[-8, 8], [8, 9], [0, 17]].forEach((q) => {
        c.beginPath(); c.arc(q[0], q[1], 8.6, 0, TAU);
        c.fillStyle = rgr(c, q[0] - 3, q[1] - 3.5, q[0], q[1], 8.6, [[0, '#a8763f'], [0.6, '#6e4520'], [1, '#4a2c12']]); c.fill();
        c.lineWidth = 1.4; c.strokeStyle = '#2e1a0a'; c.stroke();
        spot(c, q[0] - 3, q[1] - 3.4, 3, 1.8, -0.5, '#ffffff', 0.5);
      });
    });
  }

  /* ---------- jellyfish bells (pink, lilac); tentacles are drawn live ---------- */
  const JELLY = [
    { hi: '#ffe0f1', mid: '#ff9fd2', deep: '#e85fae', ink: '#a8326f', frill: '#ffd0ea', tent: '#ff9ccf' },
    { hi: '#ece3ff', mid: '#c4a6ff', deep: '#8f66ea', ink: '#5b3aa8', frill: '#e2d6ff', tent: '#bba0ff' }
  ];
  function paintJelly(pal) {
    const bp = new Path2D();
    bp.moveTo(-50, 8); bp.bezierCurveTo(-52, -40, -26, -60, 0, -60); bp.bezierCurveTo(26, -60, 52, -40, 50, 8);
    for (let i = 0; i < 6; i++) { const x1 = 50 - i * 100 / 6; bp.quadraticCurveTo(x1 - 100 / 12, 17, x1 - 100 / 6, 8); }
    bp.closePath();
    return sprite(-56, -66, 56, 22, 2.4, (c) => {
      c.save(); c.globalAlpha = 0.9;
      c.fillStyle = rgr(c, -16, -42, 0, -18, 72, [[0, pal.hi], [0.5, pal.mid], [1, pal.deep]]); c.fill(bp);
      c.restore();
      within(c, bp, () => {
        spot(c, 0, -6, 44, 18, 0, '#ffffff', 0.2);
        [-24, -8, 8, 24].forEach((gx) => spot(c, gx, -30, 9, 13, gx * 0.012, pal.deep, 0.22));
        c.lineWidth = 5; c.strokeStyle = rgba(pal.frill, 0.55);
        c.beginPath(); c.moveTo(-50, 4); c.bezierCurveTo(-30, 0, 30, 0, 50, 4); c.stroke();
        const r = rng(3);
        for (let i = 0; i < 16; i++) spot(c, -40 + r() * 80, -52 + r() * 50, 2.2, 2.2, 0, '#ffffff', 0.5);
        spot(c, -22, -42, 17, 8, -0.6, '#ffffff', 0.8);
        spot(c, -36, -22, 5, 3.5, -0.4, '#ffffff', 0.7);
        spot(c, 27, -32, 9, 4, 0.6, '#ffffff', 0.28);
      });
      stroke(c, bp, 2.5, pal.ink);
      c.fillStyle = '#2a1030';
      [[-13, -18], [13, -18]].forEach((e) => { c.beginPath(); c.ellipse(e[0], e[1], 4.4, 5.8, 0, 0, TAU); c.fill(); });
      c.fillStyle = '#ffffff';
      [[-14.6, -20.4], [11.4, -20.4]].forEach((e) => { c.beginPath(); c.arc(e[0], e[1], 1.8, 0, TAU); c.fill(); });
      c.beginPath(); c.moveTo(-6, -8); c.quadraticCurveTo(0, -2.6, 6, -8); c.lineWidth = 2.3; c.strokeStyle = '#2a1030'; c.stroke();
      spot(c, -22, -9, 6, 3.6, 0, '#ff5f95', 0.5); spot(c, 22, -9, 6, 3.6, 0, '#ff5f95', 0.5);
    });
  }

  /* ---------- the octopus's head (arms, eyes and mouth are drawn live) ---------- */
  function paintOcto() {
    const hd = new Path2D('M 0 -108 C 34 -108 54 -82 54 -54 C 54 -30 42 -12 30 -4 C 14 2 -14 2 -30 -4 C -42 -12 -54 -30 -54 -54 C -54 -82 -34 -108 0 -108 Z');
    S.octo = sprite(-60, -114, 60, 6, 2.4, (c) => {
      c.fillStyle = rgr(c, -18, -84, 0, -54, 76, [[0, '#e4bcff'], [0.45, '#ac66f2'], [1, '#6a33bf']]); c.fill(hd);
      within(c, hd, () => {
        const r = rng(17);
        for (let i = 0; i < 18; i++) { const x = -40 + r() * 80, y = -100 + r() * 60; spot(c, x, y, 3 + r() * 5, 3 + r() * 4, 0, r() < 0.5 ? '#e6c4ff' : '#7f43d0', 0.5); }
        spot(c, -20, -86, 20, 10, -0.5, '#ffffff', 0.62);
        spot(c, 24, -92, 6, 3, 0.5, '#ffffff', 0.5);
        spot(c, 30, -30, 30, 26, 0, '#4b1f94', 0.35);
        spot(c, 0, 0, 40, 10, 0, '#3e1680', 0.35);
      });
      stroke(c, hd, 3, '#43198a');
    });
  }

  /* ---------- a seahorse, ~140 tall; its back fin flutters live ---------- */
  function paintSeahorse() {
    const INK = '#8a4410';
    const sp = new Path2D('M 20 -51 L 33 -52 Q 39.5 -52.5 40 -47.5 Q 40 -42.5 34 -42.6 L 21 -43 Q 15 -40 14 -34 Q 18 -24 18 -6 Q 18 12 4 26 Q -2 34 0 36 Q 8 44 4 50 Q -4 48 -6 56 Q -6 66 8 64 Q 20 58 10 46 Q -4 34 -10 16 Q -14 4 -16 -16 Q -20 -30 -17 -50 Q -14 -65 0 -66.5 Q 14 -66 20 -51 Z');
    S.seahorse = sprite(-26, -84, 50, 70, 2.6, (c) => {
      c.beginPath(); c.moveTo(-8, -64); c.lineTo(-6, -78); c.lineTo(-1, -66); c.lineTo(2, -80); c.lineTo(6, -65); c.lineTo(10, -74); c.lineTo(12, -62); c.closePath();   // crown
      c.fillStyle = lgr(c, 0, -80, 0, -62, [[0, '#ffe07a'], [1, '#ffb43a']]); c.fill(); c.lineWidth = 2; c.strokeStyle = INK; c.stroke();
      c.fillStyle = lgr(c, -20, -66, 20, 66, [[0, '#ffd85e'], [0.5, '#ffa63a'], [1, '#f07a1c']]); c.fill(sp);
      within(c, sp, () => {
        c.fillStyle = 'rgba(255,236,170,0.75)';
        c.beginPath(); c.moveTo(16, -34); c.quadraticCurveTo(22, -14, 14, 8); c.quadraticCurveTo(10, 18, 2, 26); c.lineTo(-30, 26); c.lineTo(-30, -34); c.closePath();
        c.globalCompositeOperation = 'source-atop';
        c.restore(); c.save(); c.clip(sp);
        c.beginPath(); c.ellipse(16, -8, 7, 30, 0.05, 0, TAU); c.fillStyle = 'rgba(255,236,170,0.8)'; c.fill();   // the paler belly plates
        c.strokeStyle = 'rgba(176,82,18,0.42)'; c.lineWidth = 1.3;
        for (let i = 0; i < 7; i++) { const y = -38 + i * 9; c.beginPath(); c.moveTo(-18, y - 2); c.quadraticCurveTo(0, y + 4, 20, y - 1); c.stroke(); }
        for (let i = 0; i < 5; i++) { const y = 30 + i * 6; c.beginPath(); c.moveTo(-8 + i, y); c.lineTo(8 - i * 0.5, y + 2); c.stroke(); }
        const r = rng(23);
        for (let i = 0; i < 14; i++) spot(c, -12 + r() * 26, -50 + r() * 76, 1.6, 1.6, 0, '#ffffff', 0.85);
        spot(c, -6, -58, 9, 4, -0.4, '#ffffff', 0.65);
        spot(c, -12, -20, 7, 22, 0, '#ffffff', 0.25);
        spot(c, 12, 30, 14, 16, 0, '#a8460e', 0.3);
      });
      stroke(c, sp, 2.5, INK);
      for (let i = 0; i < 8; i++) { const y = -46 + i * 8; c.beginPath(); c.arc(-17.5 + Math.abs(i - 3) * 0.6, y, 1.7, 0, TAU); c.fillStyle = '#ffcf6a'; c.fill(); c.lineWidth = 1.2; c.strokeStyle = INK; c.stroke(); }   // knobs down the back
      eye(c, 5, -54, 6.4, 0.65, 0, 1.8, INK);
      spot(c, 11, -42, 5, 3, 0, '#ff6f8f', 0.55);
      c.beginPath(); c.moveTo(37, -46); c.quadraticCurveTo(38.5, -44, 37.5, -43); c.lineWidth = 1.3; c.strokeStyle = INK; c.stroke();
    });
    const fin = new Path2D('M 0 -16 C -18 -12 -26 4 -20 18 C -12 10 -4 8 2 8 Z');
    S.seahorseFin = sprite(-30, -20, 6, 22, 2.6, (c) => {
      c.fillStyle = 'rgba(255,236,160,0.85)'; c.fill(fin);
      c.strokeStyle = 'rgba(230,150,60,0.8)'; c.lineWidth = 1;
      for (let i = 0; i < 6; i++) { const a = -2.4 + i * 0.32; c.beginPath(); c.moveTo(0, 0); c.lineTo(Math.cos(a) * 22, Math.sin(a) * 18 + 2); c.stroke(); }
      stroke(c, fin, 1.6, '#c0701e');
    });
  }

  /* ---------- a clownfish, ~95 long; its tail wags live ---------- */
  function paintClown() {
    const INK = '#4a1c06', BLACK = '#17110c';
    const body = new Path2D('M 40 0 C 40 -14 28 -22 12 -22 C -8 -22 -26 -16 -34 -4 C -36 0 -36 4 -34 6 C -26 18 -8 22 12 22 C 28 22 40 14 40 0 Z');
    const dorsal = new Path2D('M 20 -19 C 12 -34 -10 -34 -28 -12 L -10 -16 Z');
    const anal = new Path2D('M 6 19 C -2 30 -16 29 -24 13 Z');
    const pelvic = new Path2D('M 20 16 C 18 26 10 30 6 30 C 8 24 10 20 12 16 Z');
    const fins = (c, p) => { c.fillStyle = lgr(c, 0, -34, 0, 30, [[0, '#ffa040'], [1, '#ff7a1a']]); c.fill(p); within(c, p, () => { c.lineWidth = 5; c.strokeStyle = BLACK; c.stroke(p); }); stroke(c, p, 1.6, INK); };
    S.clown = sprite(-38, -36, 46, 34, 3, (c) => {
      fins(c, dorsal); fins(c, anal); fins(c, pelvic);
      c.fillStyle = lgr(c, 0, -22, 0, 22, [[0, '#ffae4a'], [0.5, '#ff8320'], [1, '#e8600e']]); c.fill(body);
      within(c, body, () => {
        [[23, 6.2, 26, 0.12], [1, 7.4, 28, -0.05], [-25, 4.6, 22, 0]].forEach((b) => {
          c.beginPath(); c.ellipse(b[0], 0, b[1], b[2], b[3], 0, TAU); c.fillStyle = '#ffffff'; c.fill();
          c.lineWidth = 2.3; c.strokeStyle = BLACK; c.stroke();
          spot(c, b[0] - 1, -8, b[1] * 0.9, 6, 0, '#ffffff', 0.9);
        });
        spot(c, 8, -14, 22, 5, -0.05, '#ffffff', 0.55);
        spot(c, 4, 20, 34, 6, 0, '#b94308', 0.4);
      });
      stroke(c, body, 2.2, INK);
      c.beginPath(); c.ellipse(10, 6, 8.5, 4.2, 0.55, 0, TAU); c.fillStyle = '#ff9c3e'; c.fill(); c.lineWidth = 1.5; c.strokeStyle = INK; c.stroke();
      eye(c, 30, -5, 5.4, 0.6, 0, 1.5, INK);
      c.beginPath(); c.moveTo(38.5, 5.5); c.quadraticCurveTo(35, 8.6, 31, 7); c.lineWidth = 1.5; c.strokeStyle = INK; c.stroke();
      spot(c, 33, 2, 4, 2.4, 0, '#ff5f6f', 0.45);
    });
    const tail = new Path2D('M -31 0 C -41 -16 -50 -19 -55 -16 C -51 -6 -51 6 -55 16 C -50 19 -41 16 -31 0 Z');
    S.clownTail = sprite(-58, -21, -28, 21, 3, (c) => {
      c.fillStyle = lgr(c, -55, 0, -31, 0, [[0, '#ff7a1a'], [1, '#ffa040']]); c.fill(tail);
      within(c, tail, () => { c.lineWidth = 5; c.strokeStyle = BLACK; c.stroke(tail); });
      stroke(c, tail, 1.6, INK);
    });
  }

  /* ============================================================
     Live drawing (local art, facing +x; the film sets the transform and FOG)
     ============================================================ */
  const A = (G.IntroArt = {
    WATER_TOP, WATER_DEEP, HAZE, FOG, S,
    ready: false, sheets: {},
    put, frame, fc, eye, smile, spot,

    /* load the game's creature sheets; resolves when they are in (or missing) */
    load(base) {
      base = base || '';
      const D = (window.SPRITE_DATA && window.SPRITE_DATA.sheets) || {};
      const want = ['crab', 'puffer', 'turtle', 'school', 'guppy'];
      return Promise.all(want.map((k) => new Promise((res) => {
        const d = D[k];
        if (!d) { res(); return; }
        const im = new Image();
        im.onload = () => { this.sheets[k] = { img: im, n: d.n, w: d.w, h: d.h, ax: d.ax, ay: d.ay }; res(); };
        im.onerror = () => res();
        im.src = base + d.src;
      })));
    },
    /* paint every picture and its fog silhouettes; imgs = the reef props by name */
    paint(imgs) {
      if (this.ready) return;
      FOG.f = 0; FOG.mode = 0;
      paintDolphin(); paintWhale(); paintGull(); paintBoat(); paintIsland();
      S.clouds = [paintCloud(11, 78, 52), paintCloud(23, 96, 60), paintCloud(37, 66, 46), paintCloud(51, 120, 58)];
      S.jelly = JELLY.map(paintJelly);
      paintOcto(); paintSeahorse(); paintClown();
      /* the creatures get full-size silhouettes (exact edges); the island (only lightly hazed), the sheets
         and the props get half-size ones, grown a hair */
      ['dolphin', 'dolphinFlukes', 'gull', 'gullWing', 'gullWingFar', 'boat', 'coconuts'].forEach((k) => masks(S[k], null, 'air', 1));
      masks(S.island, null, 'air', 0.5);
      S.fronds.forEach((f) => masks(f, null, 'air', 1));
      ['whale', 'whaleFin', 'whaleFlukes', 'octo', 'seahorse', 'seahorseFin', 'clown', 'clownTail'].forEach((k) => masks(S[k], null, 'water', 1));
      S.jelly.forEach((j) => masks(j, null, 'water', 1));
      Object.values(this.sheets).forEach((sh) => masks(sh, sh.img, 'water'));
      this.props = {};
      Object.keys(imgs || {}).forEach((k) => { if (imgs[k] && !/^fish-/.test(k)) this.props[k] = masks({}, imgs[k], 'water'); });
      this.ready = true;
    },
    release() {
      const free = (s) => { if (!s) return; ['cv', 'mA', 'mB', 'mH'].forEach((k) => { if (s[k]) { s[k].width = 1; s[k].height = 1; } }); };
      Object.values(S).forEach((v) => (Array.isArray(v) ? v.forEach(free) : free(v)));
      Object.values(this.sheets).forEach((sh) => { ['mA', 'mB'].forEach((k) => { if (sh[k]) { sh[k].width = 1; sh[k].height = 1; sh[k] = null; } }); });
      Object.values(this.props || {}).forEach(free);
      Object.keys(S).forEach((k) => delete S[k]);
      this.props = {};
      this.ready = false;
    },
    /* fog for a reef prop slice (the film draws props in swaying slices) */
    propFog(c, name, img, sx, sy, sw, sh, dx, dy, dw, dh) {
      const m = this.props && this.props[name];
      if (m) fogOver(c, m, sx, sy, sw, sh, dx, dy, dw, dh);
    },

    dolphin(c, t) {
      c.save(); c.translate(-106, 0); c.rotate(Math.sin(t * 9) * 0.16); c.translate(106, 0); put(c, S.dolphinFlukes); c.restore();
      put(c, S.dolphin);
    },
    whale(c, t) {
      c.save(); c.translate(-206, 0); c.rotate(Math.sin(t * 1.6) * 0.2); c.translate(206, 0); put(c, S.whaleFlukes); c.restore();
      put(c, S.whale);
      c.save(); c.translate(104, 44); c.rotate(Math.sin(t * 1.6 + 1) * 0.09); c.translate(-104, -44); put(c, S.whaleFin); c.restore();
    },
    gull(c, t, ph) {
      const f = Math.sin(t * 8.5 + ph);          // 1 wings up … −1 down
      c.save(); c.translate(-2, -7); c.scale(1, 0.85 * f + 0.12); put(c, S.gullWingFar); c.restore();
      put(c, S.gull);
      c.save(); c.translate(3, -3); c.scale(1, f + 0.08); put(c, S.gullWing); c.restore();
    },
    boat(c, t) { c.rotate(Math.sin(t * 1.4) * 0.05); put(c, S.boat); },
    cloud(c, i) { const s = S.clouds && S.clouds[i % S.clouds.length]; if (s) c.drawImage(s.cv, s.x0, s.y0, s.w, s.h); },
    /* the island with its palms swaying in the breeze */
    island(c, t) {
      put(c, S.island);
      S.palms.forEach((p) => this.crown(c, p.x, p.y, t, p.ph, p.s));
    },
    crown(c, x, y, t, ph, s) {
      const ang = [-3.02, -2.66, -2.3, -1.98, -1.62, -1.26, -0.92, -0.56, -0.18];
      const kind = [0, 0, 1, 2, 2, 2, 1, 0, 0];
      c.save(); c.translate(x, y); c.scale(s, s); c.rotate(Math.sin(t * 1.3 + ph) * 0.03);
      ang.forEach((a0, i) => {
        const a = a0 + Math.sin(t * 1.9 + ph + i * 0.55) * 0.055 + Math.sin(t * 3.1 + i) * 0.015;
        c.save();
        if (Math.cos(a) < 0) { c.scale(-1, 1); c.rotate(Math.PI - a); } else c.rotate(a);
        put(c, S.fronds[kind[i]]);
        c.restore();
      });
      put(c, S.coconuts);
      c.restore();
    },
    /* a jellyfish: the bell pulses; tentacles and frilly arms trail and wave */
    jelly(c, t, ph, hue) {
      const pal = JELLY[hue ? 1 : 0];
      const p = Math.sin(t * 3.6 + ph), con = Math.max(0, p);
      const sx = 1 + 0.12 * con - 0.04 * (1 - con), sy = 1 - 0.12 * con;
      c.save(); c.lineCap = 'round';
      for (let j = 0; j < 9; j++) {
        const x0 = -40 + j * 10;
        c.beginPath(); c.moveTo(x0 * sx, 9);
        let x = x0 * sx;
        for (let k = 1; k <= 12; k++) { const y = 9 + k * 10; x = x0 * sx * (1 - k * 0.025) + Math.sin(t * 4 + j * 1.3 + k * 0.6 + ph) * (1.5 + k * 1.1); c.lineTo(x, y); }
        const g = c.createLinearGradient(0, 9, 0, 130);
        g.addColorStop(0, fc(pal.tent, 0.85)); g.addColorStop(1, fc(pal.tent, 0));
        c.lineWidth = 1.8; c.strokeStyle = g; c.stroke();
      }
      for (let j = 0; j < 3; j++) {   /* frilly oral arms */
        const x0 = -14 + j * 14, L = [], R = [];
        for (let k = 0; k <= 9; k++) {
          const y = 6 + k * 8.5, cx = x0 + Math.sin(t * 2.8 + j * 2 + k * 0.7 + ph) * (3 + k * 0.9), w = (6 - k * 0.45) * (1 + 0.35 * Math.sin(k * 2.2 + t * 6 + j));
          L.push([cx - w, y]); R.push([cx + w, y]);
        }
        c.beginPath(); c.moveTo(L[0][0], L[0][1]); L.forEach((q) => c.lineTo(q[0], q[1])); for (let k = R.length - 1; k >= 0; k--) c.lineTo(R[k][0], R[k][1]); c.closePath();
        c.fillStyle = fc(pal.mid, 0.55); c.fill();
        c.lineWidth = 1.4; c.strokeStyle = fc(pal.frill, 0.8); c.stroke();
      }
      c.restore();
      c.save(); c.scale(sx, sy); put(c, S.jelly[hue ? 1 : 0]); c.restore();
    },
    /* the octopus on its rock: eight arms, two juggling; eyes follow the bubbles */
    octopus(c, t, juggle) {
      const arms = [];
      for (let j = 0; j < 8; j++) {
        const side = j < 4 ? -1 : 1, jj = j < 4 ? j : 7 - j;
        const raised = jj === 0 && juggle;
        let x = side * (10 + jj * 11), y = -10;
        let ang = side > 0 ? 0.35 + jj * 0.28 : Math.PI - 0.35 - jj * 0.28;
        if (raised) { x = side * 38; y = -30; ang = side > 0 ? -0.95 + Math.sin(t * 6.4) * 0.3 : Math.PI + 0.95 - Math.sin(t * 6.4 + Math.PI) * 0.3; }
        const pts = [], n = 17;
        for (let k = 0; k < n; k++) {
          pts.push([x, y]);
          const curl = raised ? (side > 0 ? 0.05 : -0.05) * Math.sin(t * 6.4 + k * 0.3) : side * (0.06 + 0.13 * (k / n) + 0.07 * Math.sin(t * 2.2 + j * 0.8 + k * 0.4));
          ang += curl;
          x += Math.cos(ang) * 5; y += Math.sin(ang) * 5;
        }
        arms.push({ pts, back: (jj >= 2 && !raised) || raised, raised });
      }
      const arm = (a) => {
        const pts = a.pts, n = pts.length, L = [], R = [], suck = [];
        for (let i = 0; i < n; i++) {
          const p = pts[i], q0 = pts[Math.max(0, i - 1)], q1 = pts[Math.min(n - 1, i + 1)];
          let tx = q1[0] - q0[0], ty = q1[1] - q0[1]; const tl = Math.hypot(tx, ty) || 1; tx /= tl; ty /= tl;
          const rr = 12.5 * Math.pow(1 - i / n, 0.85) + 2.6;
          L.push([p[0] - ty * rr, p[1] + tx * rr]); R.push([p[0] + ty * rr, p[1] - tx * rr]);
          if (i > 1 && i % 2 === 0) suck.push([p[0] - ty * rr * 0.5, p[1] + tx * rr * 0.5, rr * 0.34]);
        }
        const e = pts[n - 1], ex = L[n - 1][0] - e[0], ey = L[n - 1][1] - e[1], aL = Math.atan2(ey, ex);
        const path = new Path2D();
        path.moveTo(L[0][0], L[0][1]);
        for (let i = 1; i < n; i++) path.lineTo(L[i][0], L[i][1]);
        path.arc(e[0], e[1], Math.hypot(ex, ey), aL, aL - Math.PI, true);
        for (let i = n - 1; i >= 0; i--) path.lineTo(R[i][0], R[i][1]);
        path.closePath();
        c.fillStyle = fc(a.back ? '#9450dc' : '#a862f2'); c.fill(path);
        c.save(); c.clip(path);
        c.beginPath(); c.moveTo(R[0][0], R[0][1]); for (let i = 1; i < n; i++) c.lineTo(R[i][0], R[i][1]);
        c.lineWidth = 5; c.strokeStyle = fc('#d7a8ff', 0.55); c.stroke();
        c.restore();
        suck.forEach((s) => { c.beginPath(); c.arc(s[0], s[1], s[2], 0, TAU); c.fillStyle = fc('#f6e2ff'); c.fill(); c.lineWidth = 0.9; c.strokeStyle = fc('#c38df0'); c.stroke(); });
        c.lineWidth = 2.4; c.strokeStyle = fc('#43198a'); c.lineJoin = 'round'; c.stroke(path);
      };
      arms.filter((a) => a.back).forEach(arm);
      put(c, S.octo);
      arms.filter((a) => !a.back).forEach(arm);
      const blink = (t % 2.7) < 0.12 ? 0.12 : 1;
      const lk = juggle ? Math.sin(t * 3.2) * 0.5 : 0.2;
      eye(c, -18, -46, 13, lk, -0.6, 2.8, '#2b1258', blink);
      eye(c, 18, -46, 13, lk, -0.6, 2.8, '#2b1258', blink);
      smile(c, 0, -22, 24, 0.5, 2.6, '#2b1258');
      spot(c, -33, -26, 8, 5, 0, fz('#ff6f9a'), 0.5); spot(c, 33, -26, 8, 5, 0, fz('#ff6f9a'), 0.5);
    },
    seahorse(c, t) {
      c.save(); c.translate(-14, -2); c.scale(1 + Math.sin(t * 22) * 0.18, 1); put(c, S.seahorseFin); c.restore();
      put(c, S.seahorse);
    },
    clown(c, t, ph) {
      c.save(); c.translate(-31, 0); c.rotate(Math.sin(t * 13 + ph) * 0.28); c.translate(31, 0); put(c, S.clownTail); c.restore();
      put(c, S.clown);
    },
    /* the game's sheets */
    crab(c, t, ph) {
      /* a little dance to the clicks: a new step every 0.27 s */
      const beat = Math.floor((t - 6.0) / 0.27 + (ph > 1 ? 2 : 0));
      const steps = [4, 6, 4, 7, 5, 6];
      frame(c, this.sheets.crab, t < 5.9 ? 0 : steps[((beat % steps.length) + steps.length) % steps.length], 3.1);
    },
    /* the pufferfish gag, in the sheet's own frames */
    puffer(c, t) {
      const f = t < 6.8 ? 0 : t < 6.98 ? 1 : t < 7.12 ? 2 : t < 7.32 ? 3 : t < 7.5 ? 4 : t < 7.86 ? 5 : 6;
      frame(c, this.sheets.puffer, f, 3.3);
    },
    /* the turtle's stroke lands on its sounds (5.2 s, 5.75 s): one cycle per 0.55 s */
    turtle(c, t) {
      const sh = this.sheets.turtle;
      if (!sh) return;
      const u = (t - 5.2) / 0.55 + 0.5;
      frame(c, sh, Math.floor((u - Math.floor(u)) * sh.n), 1.74);
    },
    fish(c, t, ph, kind) {
      const sh = kind ? this.sheets.guppy : this.sheets.school;
      if (!sh) return;
      frame(c, sh, Math.floor(t * 11 + ph * 3), kind ? 4.3 : 3.6);
    }
  });
})();
