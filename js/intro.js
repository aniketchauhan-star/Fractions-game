/* intro.js — the opening film: ten seconds between Start and the first lesson page.

   Story: a tropical island seen from over the sea, dolphins leaping, gulls passing.
   The camera tilts down and plunges through the surface, sinks past jellyfish, a turtle
   and a swirling school of fish, then glides along a reef where crabs dance, an octopus
   juggles bubbles and a pufferfish gets bumped and puffs up. The narrator fish zooms in,
   spins hello and swims up to its place in the lesson as the film fades into the game.

   The camera is a real 3D camera (position, yaw, pitch, roll, wide lens) on a smooth
   spline through key poses. Everything has a world position, is projected through it,
   sorted by depth and fogged by distance. Far layers are drawn at lower resolution and
   things right at the lens even lower, so they go soft as a real lens would.
   The island, clouds and creatures are painted once at load by intro-art.js (soft shading,
   glossy light, cute faces, outlines in each creature's own darker colour); the crab,
   pufferfish, turtle, little fish, reef props and the narrator fish are the game's own
   sprites. Fog is per creature: each is tinted toward the water (or the sky's haze) by
   exactly its own distance, so far animals fade evenly, with no outlines left floating.

   Dev: ?intro=5.2 shows the frame at 5.2 s (frozen); ?intro=play plays it on load. */
(function () {
  'use strict';
  const G = window.G;
  const TAU = Math.PI * 2;
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const lerp = (a, b, t) => a + (b - a) * t;
  const seg = (t, a, b) => clamp((t - a) / (b - a), 0, 1);
  const eio = (u) => (u < 0.5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2);
  const eout = (u) => 1 - Math.pow(1 - u, 3);
  const bell = (t, a, b, c) => (t <= a || t >= c ? 0 : t < b ? eout((t - a) / (b - a)) : 1 - eio((t - b) / (c - b)));
  const mix3 = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
  const css = (c, a) => 'rgba(' + (c[0] | 0) + ',' + (c[1] | 0) + ',' + (c[2] | 0) + ',' + (a == null ? 1 : +a.toFixed(3)) + ')';
  function rng(a) {
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  const qs = new URLSearchParams(location.search);
  const DEBUG = qs.has('intro') ? (qs.get('intro') || 'play') : null;

  /* ---------- the film's clock ---------- */
  const DUR = 10;          // seconds
  const HAND = 9.15;       // the narrator fish leaves the film and joins the lesson
  const FOC = 1050;        // focal length in frame px (a wide lens: about 85° across)
  const NEAR = 24;
  const FLOOR = 1400;      // sea floor depth (the surface is y = 0, down is +y)
  const ART = G.IntroArt;  // the painted island, clouds and creatures (intro-art.js)

  /* ============================================================
     The camera: key poses on a smooth spline (Catmull–Rom, timed)
     t, x, y, z, yaw (+ looks right), pitch (+ looks down), roll
     ============================================================ */
  const KEYS = [
    [0.0, -760, -470, -1560, 0.15, -0.10, -0.035],
    [1.2, -430, -350, -1080, 0.17, -0.03, 0.0],
    [2.25, 10, -210, -640, 0.09, 0.17, 0.03],
    [2.95, 190, -12, -390, 0.02, 0.48, 0.075],
    [3.55, 250, 250, -170, -0.05, 0.12, 0.03],
    [4.75, 140, 640, 250, -0.17, 0.12, -0.05],
    [6.05, -260, 950, 780, 0.28, 0.15, 0.035],
    [7.35, 660, 1000, 1000, -0.33, 0.13, -0.04],
    [8.5, 540, 958, 1060, 0.04, 0.035, 0.0],
    [10.0, 520, 940, 1150, 0.0, 0.0, 0.0]
  ];
  const cam = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, roll: 0, cyw: 1, syw: 0, cp: 1, sp: 0 };
  const shake = { x: 0, y: 0 };
  const KV = new Array(7);
  function camAt(t) {
    const K = KEYS, n = K.length;
    t = clamp(t, K[0][0], K[n - 1][0]);
    let i = 0;
    while (i < n - 2 && t > K[i + 1][0]) i++;
    const k0 = K[Math.max(0, i - 1)], k1 = K[i], k2 = K[i + 1], k3 = K[Math.min(n - 1, i + 2)];
    const t1 = k1[0], t2 = k2[0], h = t2 - t1, u = (t - t1) / h, u2 = u * u, u3 = u2 * u;
    const h00 = 2 * u3 - 3 * u2 + 1, h10 = u3 - 2 * u2 + u, h01 = -2 * u3 + 3 * u2, h11 = u3 - u2;
    for (let c = 1; c < 7; c++) {
      const m1 = k0 === k1 ? 0 : (k2[c] - k0[c]) / (t2 - k0[0]) * h;
      const m2 = k3 === k2 ? 0 : (k3[c] - k1[c]) / (k3[0] - t1) * h;
      KV[c] = h00 * k1[c] + h10 * m1 + h01 * k2[c] + h11 * m2;
    }
  }
  function setCam(T) {
    camAt(T);
    cam.x = KV[1]; cam.y = KV[2]; cam.z = KV[3]; cam.yaw = KV[4]; cam.pitch = KV[5]; cam.roll = KV[6];
    cam.cyw = Math.cos(cam.yaw); cam.syw = Math.sin(cam.yaw);
    cam.cp = Math.cos(cam.pitch); cam.sp = Math.sin(cam.pitch);
    /* a jolt as the lens hits the water */
    const s = bell(T, PLUNGE - 0.04, PLUNGE + 0.02, PLUNGE + 0.5) * 14;
    shake.x = s * Math.sin(T * 71); shake.y = s * Math.cos(T * 53);
  }
  /* world → screen (centre-relative frame px). Returns null behind the lens. */
  function pr(x, y, z) {
    const dx = x - cam.x, dy = y - cam.y, dz = z - cam.z;
    const x1 = dx * cam.cyw - dz * cam.syw;
    const z1 = dx * cam.syw + dz * cam.cyw;
    const y2 = dy * cam.cp - z1 * cam.sp;
    const z2 = dy * cam.sp + z1 * cam.cp;
    if (z2 < NEAR) return null;
    const k = FOC / z2;
    return { x: x1 * k, y: y2 * k, z: z2, k };
  }
  const horizonY = () => -FOC * Math.tan(cam.pitch);
  /* the camera depth at which a screen row meets the level plane y = Y (Infinity if never) */
  function rowDepth(sy, Y) {
    const dy = sy * cam.cp + FOC * cam.sp;
    const l = (Y - cam.y) / dy;
    return l > 0 ? l * FOC : Infinity;
  }

  /* ============================================================
     Canvas, lens buffers
     ============================================================ */
  let cv = null, ctx = null, W = 2, H = 2, Q = 1, CS = 1, OX = 0, OY = 0;
  const IMG = {};
  const BUF = {};
  function mkBuf(name, res) { const c = document.createElement('canvas'); BUF[name] = { cv: c, cx: c.getContext('2d'), res }; }
  function resize() {
    if (!cv) return;
    const vw = window.innerWidth, vh = window.innerHeight;
    Q = Math.min(window.devicePixelRatio || 1, 1.25);
    W = Math.max(2, Math.round(vw * Q)); H = Math.max(2, Math.round(vh * Q));
    if (Intro.running || Intro.frozen) { cv.width = W; cv.height = H; }
    CS = Math.max(vw / 1920, vh / 1080);            // cover: a film fills the window
    OX = (vw - 1920 * CS) / 2; OY = (vh - 1080 * CS) / 2;
    if (Intro.running || Intro.frozen) Object.values(BUF).forEach((b) => { b.cv.width = Math.max(2, Math.round(W * b.res)); b.cv.height = Math.max(2, Math.round(H * b.res)); });
  }
  function freeBuffers() {
    Object.values(BUF).forEach((b) => { b.cv.width = 1; b.cv.height = 1; });
    if (cv) { cv.width = 1; cv.height = 1; }
  }
  function xf(c, res) {
    const k = res * Q * CS;
    c.setTransform(k, 0, 0, k, res * Q * OX, res * Q * OY);
    c.translate(960 + shake.x, 540 + shake.y);
    c.rotate(cam.roll);
  }
  /* depth bands: far → near. Low res softens the far ones and the lens. Fog is per creature:
     each is tinted toward the water (or the sky's haze) by exactly its own distance */
  const BANDS_BELOW = [
    { zmin: 3000, buf: 'far' },
    { zmin: 1850, buf: 'mid' },
    { zmin: 330, direct: true },
    { zmin: -1e9, buf: 'lens', alpha: 0.92 }
  ];
  const BANDS_ABOVE = [
    { zmin: 330, direct: true },
    { zmin: -1e9, buf: 'lens', alpha: 0.92 }
  ];
  function drawItems(items, bands, fogAtZ) {
    items.sort((a, b) => b.z - a.z);
    const F = ART.FOG;
    const one = (c, it) => { F.f = it.fog != null ? it.fog : fogAtZ(it.z); c.save(); it.draw(c); c.restore(); };
    let idx = 0;
    for (const b of bands) {
      const start = idx;
      while (idx < items.length && items[idx].z >= b.zmin) idx++;
      if (idx === start) continue;
      if (b.direct) { for (let i = start; i < idx; i++) one(ctx, items[i]); continue; }
      const B = BUF[b.buf], c = B.cx;
      c.setTransform(1, 0, 0, 1, 0, 0);
      c.clearRect(0, 0, B.cv.width, B.cv.height);
      xf(c, B.res);
      for (let i = start; i < idx; i++) one(c, items[i]);
      ctx.save();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.globalAlpha = b.alpha || 1;
      ctx.drawImage(B.cv, 0, 0, W, H);
      ctx.restore();
    }
    F.f = 0;
  }

  /* ============================================================
     Drawing helpers (the island, clouds and creatures are painted in intro-art.js)
     ============================================================ */
  function lin(c, x0, y0, x1, y1, stops) { const g = c.createLinearGradient(x0, y0, x1, y1); stops.forEach((s) => g.addColorStop(s[0], s[1])); return g; }
  function rad(c, x, y, r, stops) { const g = c.createRadialGradient(x, y, r * 0.05, x, y, r); stops.forEach((s) => g.addColorStop(s[0], s[1])); return g; }
  function place(c, p, size, rot, flip) {
    c.translate(p.x, p.y);
    if (rot) c.rotate(rot);
    const s = p.k * size / 100;
    c.scale(s * (flip ? -1 : 1), s);
  }
  function star4(c, x, y, r) {
    c.beginPath();
    c.moveTo(x, y - r); c.quadraticCurveTo(x, y, x + r, y); c.quadraticCurveTo(x, y, x, y + r);
    c.quadraticCurveTo(x, y, x - r, y); c.quadraticCurveTo(x, y, x, y - r); c.closePath();
  }
  function star5(c, r) {
    c.beginPath();
    for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? r * 0.45 : r; c.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); }
    c.closePath();
  }

  /* the narrator fish, from the same sprite sheets as the lesson's fish (js/mascot.js): its swim
     loop on the way in, the Happy sheet's hello through the spin and, as it lands (sq), the beaming
     laugh that the lesson's fish starts on (Mascot.setMood('happy')). Drawn in the fish's 944 x 613
     box, centred, with each strip on the box's registration point (SPRITE_DATA.rig) */
  const NARR = {};
  function drawNarrator(c, t, open, fast, sq) {
    const D = window.SPRITE_DATA, F = G.Mascot && G.Mascot.F;
    if (!F || !D || !D.rig) return;
    let key = 'swim', i = Math.floor(t * (fast ? 16 : 11));
    if ((sq || 0) > 0.5) { key = 'happy'; i = 1; }
    else if (open > 0.05) { key = 'happy'; i = 0; }
    const sh = NARR[key];
    if (!sh) return;
    const R = D.rig, k = R.size / sh.size;
    i = ((i % sh.n) + sh.n) % sh.n;
    c.translate(-F.w / 2, -F.h / 2);
    c.drawImage(sh.img, i * sh.w, 0, sh.w, sh.h, R.cx - sh.ax * k, R.cy - sh.ay * k, sh.w * k, sh.h * k);
  }
  /* ============================================================
     The world
     ============================================================ */
  const PLUNGE = 2.97;
  /* dolphins: [exit time, entry time, exit point, entry point, peak height, size] */
  const DOLPHINS = [
    { t0: 0.82, t1: 1.95, a: [-560, 260], b: [100, 360], hgt: 300, s: 230 },
    { t0: 1.14, t1: 2.2, a: [140, 900], b: [720, 1000], hgt: 240, s: 200 }
  ];
  function dolphinAt(d, T) {
    if (T < d.t0 - 0.05 || T > d.t1 + 0.05) return null;
    const u = clamp((T - d.t0) / (d.t1 - d.t0), 0, 1);
    return { x: lerp(d.a[0], d.b[0], u), z: lerp(d.a[1], d.b[1], u), y: -4 * d.hgt * u * (1 - u) + 40 * (u < 0.04 || u > 0.96 ? 1 : 0), u };
  }
  /* splashes: when, where, how big */
  const SPLASHES = [];
  DOLPHINS.forEach((d) => { SPLASHES.push({ t: d.t0, x: d.a[0] + 20, z: d.a[1], s: d.s / 300 }); SPLASHES.push({ t: d.t1, x: d.b[0] - 20, z: d.b[1], s: d.s / 280 }); });
  SPLASHES.forEach((s, i) => {
    const r = rng(77 + i * 13);
    s.drops = [];
    for (let k = 0; k < 18; k++) s.drops.push({ a: r() * TAU, v: 160 + r() * 260, up: 380 + r() * 420, r: 5 + r() * 9 });
  });
  const GULLS = [
    { x0: -1700, y: -780, z: 900, v: 520, ph: 0, s: 120 },
    { x0: -1950, y: -700, z: 1200, v: 500, ph: 1.7, s: 110 },
    { x0: -1500, y: -860, z: 1500, v: 470, ph: 3.1, s: 110 }
  ];
  const CLOUDS = [];
  (function () {
    const r = rng(9);
    for (let i = 0; i < 8; i++) {
      const cl = { x: -19000 + i * 5600 + r() * 2400, y: -5600 - r() * 8000, z: 22000 + r() * 10000, s: 1900 + r() * 1100 };
      /* keep the sun clear: a cloud straight in front of it moves aside */
      const ux = (cl.x + 700) / (cl.z + 1500) + 0.225, uy = (cl.y + 400) / (cl.z + 1500) + 0.2875;
      if (Math.abs(ux) < 0.18 && Math.abs(uy) < 0.13) cl.x += (ux < 0 ? -0.3 : 0.3) * cl.z;
      CLOUDS.push(cl);
    }
  })();
  const WAVES = [];
  (function () {
    const r = rng(21);
    for (let i = 0; i < 260; i++) {
      const z = -900 + Math.pow(r(), 1.7) * 9000;
      WAVES.push({ x: -4200 + r() * 8400 + (z > 3000 ? (r() - 0.5) * 6000 : 0), z, ph: r() * TAU, w: 0.6 + r() * 0.8 });
    }
  })();

  /* under the sea */
  const SCHOOL = [];
  (function () {
    const r = rng(5);
    const cols = [['#ffd23a', '#ff9a1f'], ['#5fd0ff', '#2d8be0'], ['#ffd23a', '#ff9a1f'], ['#9df07a', '#3fb24f']];
    for (let i = 0; i < 64; i++) SCHOOL.push({ a: r() * TAU, rr: 0.75 + r() * 0.45, h: (r() - 0.5) * 260, ph: r() * TAU, sp: 0.9 + r() * 0.25, col: cols[i % 4] });
  })();
  const SCHOOL_C = { x: 400, y: 720, z: 860, R: 300 };
  const JELLIES = [
    { x: 700, y: 360, z: 980, s: 120, ph: 0, hue: 0 },
    { x: 1020, y: 560, z: 1500, s: 110, ph: 1.9, hue: 1 },
    { x: -280, y: 470, z: 1250, s: 100, ph: 3.3, hue: 0 },
    { x: 230, y: 300, z: 1700, s: 90, ph: 0.8, hue: 1 }
  ];
  const DUST = [];
  (function () {
    const r = rng(33);
    for (let i = 0; i < 280; i++) DUST.push({ x: -1500 + r() * 3400, y: 60 + r() * 1320, z: -300 + r() * 3600, r: 1.2 + r() * 2.4, ph: r() * TAU });
  })();
  const BUBBLE_COLS = [];
  (function () {
    const r = rng(41);
    [[-420, 2050], [880, 2300], [1460, 2600], [200, 3000], [-900, 2700], [600, 1750]].forEach((p, j) => {
      for (let k = 0; k < 7; k++) BUBBLE_COLS.push({ x: p[0], z: p[1], off: k / 7 + r() * 0.05, s: 14 + r() * 26, sp: 0.16 + r() * 0.05, ph: r() * TAU, j });
    });
  })();
  /* reef props: [sprite, x, z, height in world units, sway amp (0 = rigid), flip] */
  const REEF = [];
  (function () {
    const add = (img, x, z, h, sway, flip) => REEF.push({ img, x, z, h, sway: sway || 0, flip: !!flip, ph: (x * 0.013 + z * 0.007) % TAU });
    /* the two corner clusters the last shot settles on (as in the game's own backdrop) */
    add('seaweed-tall', -120, 2320, 300, 16); add('coral-pink', -360, 2300, 210); add('rocks', -330, 2380, 150);
    add('seaweed-short', -40, 2360, 170, 10); add('shell', -230, 2420, 100); add('seaweed-short', -560, 2340, 160, 9);
    add('seaweed-tall', 1460, 2320, 320, 17); add('coral-tube', 1240, 2300, 190); add('rocks', 1360, 2390, 160, 0, true);
    add('seaweed-short', 1080, 2360, 170, 10); add('starfish', 1400, 2440, 95);
    /* the reef the camera glides over */
    const r = rng(13);
    const kinds = ['seaweed-tall', 'seaweed-short', 'coral-pink', 'coral-tube', 'rocks', 'seaweed-short', 'coral-pink', 'seaweed-tall'];
    for (let i = 0; i < 34; i++) {
      const z = 1500 + r() * 3000, x = -1700 + r() * 4200;
      if (z < 2600 && ((x > -700 && x < 0) || (x > 1000 && x < 1600))) continue;   // keep the corners clear for the clusters
      const k = kinds[i % kinds.length];
      const h = k === 'rocks' ? 130 + r() * 80 : k.startsWith('seaweed') ? 180 + r() * 200 : 150 + r() * 110;
      add(k, x, z, h, k.startsWith('seaweed') ? 10 + r() * 8 : 0, r() < 0.5);
    }
    add('rocks', 930, 2150, 170);                 /* the octopus's rock */
    add('seaweed-tall', -430, 1180, 330, 18);     /* foreground, swept past by the orbit */
    add('seaweed-tall', 430, 1240, 300, 16, true);
    add('coral-pink', 150, 1120, 150);
    add('seaweed-short', 760, 1300, 200, 12);
    add('coral-pink', -520, 1860, 200);           /* the clownfish's coral */
    add('seaweed-tall', 1200, 1790, 280, 15);     /* the seahorse's seaweed */
  })();
  const FAR_REEF = [];
  (function () {
    const r = rng(61);
    const rb = rng(62);
    for (let i = 0; i < 9; i++) {
      const f = { x: -3200 + i * 900 + r() * 400, z: 4300 + r() * 1400, w: 700 + r() * 600, h: 260 + r() * 300, bumps: [] };
      for (let k = 1; k < 9; k++) {   /* coral heads along the ridge (on its bezier) */
        const u = k / 9, a = 1 - u, w = f.w, h = f.h;
        const bx = a * a * a * (-w / 2) + 3 * a * a * u * (-0.4 * w) + 3 * a * u * u * (0.1 * w) + u * u * u * (w / 2);
        const by = a * a * a * 40 + 3 * a * a * u * (-h) + 3 * a * u * u * (-1.1 * h) + u * u * u * 40;
        f.bumps.push([bx, by + 14, h * (0.09 + rb() * 0.08)]);
      }
      FAR_REEF.push(f);
    }
  })();

  /* the octopus juggles from 5.9 s; returns the bubbles' local positions */
  function juggle(t) {
    const out = [];
    for (let i = 0; i < 3; i++) {
      const th = t * 3.2 + i * TAU / 3, s = Math.sin(th), cth = Math.cos(th);
      out.push([cth * 74, -118 - 86 * Math.max(0, s) + 16 * Math.min(0, s)]);
    }
    return out;
  }
  /* the pufferfish gag: a small fish bumps it at 6.8 s, it puffs, then deflates spinning away */
  function puffState(T) {
    const p = T < 6.82 ? 0 : T < 7.12 ? eout((T - 6.82) / 0.3) : T < 7.5 ? 1 : T < 7.85 ? 1 - eio((T - 7.5) / 0.35) : 0;
    const spin = T < 7.5 ? 0 : T < 8.1 ? eout((T - 7.5) / 0.6) * TAU * 1.5 : TAU * 1.5;
    const wob = T > 7.0 && T < 7.5 ? Math.sin((T - 7) * 30) * 0.06 : 0;
    return { p, spin, wob };
  }
  /* where the narrator fish is (world) and what it is doing */
  function narratorAt(T) {
    if (T < 7.85) return null;
    const u = seg(T, 7.85, 8.6), e = eout(u);
    const x = lerp(1500, 560, e), z = lerp(1380, 1500, e);
    let y = lerp(1010, 905, e) + Math.sin(u * Math.PI) * -36 + Math.sin(T * 3.4) * 6;
    const spinU = seg(T, 8.62, 9.08);
    const hop = Math.sin(spinU * Math.PI) * 26;
    y -= hop;
    /* it lands from the spin beaming: eyes squint (back.out(1.6), as the rig's squint) */
    const su = seg(T, 8.96, 9.14), sq = su <= 0 ? 0 : 1 + 2.6 * Math.pow(su - 1, 3) + 1.6 * Math.pow(su - 1, 2);
    return { x, y, z, face: -1, spin: eio(spinU) * TAU, open: T > 8.55 ? 0.7 : 0, fast: u < 1, sq };
  }

  /* ============================================================
     Frame
     ============================================================ */
  const Intro = (G.Intro = {
    running: false, frozen: false, ready: false, T: 0,
    init() {
      cv = document.getElementById('intro');
      if (!cv) return;
      ctx = cv.getContext('2d');
      mkBuf('far', 0.5); mkBuf('mid', 0.7); mkBuf('lens', 0.3);
      G.bus.on('resize', () => resize());
      const names = ['coral-pink', 'coral-tube', 'seaweed-tall', 'seaweed-short', 'rocks', 'shell', 'starfish', 'bubble-sm', 'bubble-md', 'bubble-lg'];
      /* the narrator's own sheets (swim, happy) */
      const SD = (window.SPRITE_DATA && window.SPRITE_DATA.sheets) || {};
      const narr = ['swim', 'happy'].map((k) => new Promise((res) => {
        const d = SD[k];
        if (!d) { res(); return; }
        const im = new Image();
        im.onload = () => { NARR[k] = { img: im, n: d.n, w: d.w, h: d.h, ax: d.ax, ay: d.ay, size: d.size }; res(); };
        im.onerror = () => res();
        im.src = d.src;
      }));
      this.loaded = Promise.all(names.map((n) => new Promise((res) => {
        const im = new Image();
        im.onload = () => { IMG[n] = im; res(); };
        im.onerror = () => res();
        im.src = 'assets/img/' + n + '.png';
      })).concat(narr, [G.Audio.introClipsReady, ART.load('')])).then(() => {   /* + its recorded sounds and the creature sheets */
        try { ART.paint(IMG); this.ready = true; } catch (e) { console.warn('intro art', e); }   /* no art: the film is skipped */
      });
      this.skipBtn = document.getElementById('intro-skip');
      if (this.skipBtn) {
        this.skipBtn.setAttribute('aria-label', G.T('skip'));
        const lbl = this.skipBtn.querySelector('.lbl');
        if (lbl) lbl.textContent = G.T('skip');
        this.skipBtn.addEventListener('click', () => this.skip());
      }
    },
    enabled() { return !!ctx && this.ready && !G.opts.reduced; },

    /* play the film; o.onHandover(skipped) is called when the lesson should take over.
       Resolves when the film is gone. */
    play(o) {
      this.o = o || {};
      if (!ART.ready) ART.paint(IMG);      /* repainted if the film plays again */
      this.running = true; this.handed = false; this.skipped = false;
      cv.hidden = false;
      gsap.killTweensOf(cv);
      gsap.set(cv, { opacity: 1 });
      resize();
      this.t0 = performance.now();
      this.T = 0;
      this.perf = { n: 0, sum: 0, max: 0 };
      if (G.Mascot && G.Mascot.el) gsap.set(G.Mascot.el, { autoAlpha: 0 });
      if (G.Audio.introBegin) G.Audio.introBegin();
      if (this.skipBtn) {
        this.skipBtn.hidden = false;
        gsap.fromTo(this.skipBtn, { autoAlpha: 0, y: 20 }, { autoAlpha: 1, y: 0, duration: 0.4, delay: 1.2, ease: 'back.out(2)' });
      }
      return new Promise((res) => {
        this._res = res;
        const step = (now) => {
          if (!this.running) return;
          const T = (this.T = ((now - this.t0) / 1000) * G.Flow.speed);
          const r0 = performance.now();
          render(Math.min(T, DUR));
          const rd = performance.now() - r0, pf = this.perf;   /* frame cost, for tuning */
          pf.n++; pf.sum += rd; if (rd > pf.max) pf.max = rd;
          if (G.Audio.introUpdate && !this.skipped) G.Audio.introUpdate(T, G.Flow.speed);
          if (!this.handed && T >= HAND) this._handover(false);
          if (T >= DUR) { this._finish(); return; }
          requestAnimationFrame(step);
        };
        requestAnimationFrame(step);
      });
    },
    /* show one frame and hold it (dev: ?intro=5.2) */
    freeze(T) {
      this.frozen = true;
      cv.hidden = false;
      resize();
      if (G.Mascot && G.Mascot.el) gsap.set(G.Mascot.el, { autoAlpha: 0 });
      const draw = () => { render(T); };
      draw();
      G.bus.on('resize', draw);
      /* keep it alive so loading images appear */
      setTimeout(draw, 300); setTimeout(draw, 1200);
    },
    skip() {
      if (!this.running || this.handed) return;
      this.skipped = true;
      if (G.Audio.introCancel) G.Audio.introCancel();
      G.Audio.tap();
      this._handover(true);
    },
    stop() {
      if (!this.running) return;
      this.skipped = true;
      if (G.Audio.introCancel) G.Audio.introCancel();
      this.handed = true;
      this._finish();
    },
    _handover(skipped) {
      this.handed = true;
      if (this.skipBtn) gsap.to(this.skipBtn, { autoAlpha: 0, duration: 0.25, onComplete: () => { this.skipBtn.hidden = true; } });
      const M = G.Mascot;
      if (M && M.el) {
        const n = this.narr;
        if (!skipped && n) {
          /* the narrator steps out of the film exactly where it is drawn */
          const a = G.Stage.toStage(OX + n.fx * CS, OY + n.fy * CS);
          M.pos.x = a.x; M.pos.y = a.y; M.pos.s = n.wpx * CS / G.Stage.scale / M.F.w; M.pos.face = n.face;
          M.apply();
          gsap.set(M.react, { rotation: 0, y: 0 });
          /* start on the frame the film drew last: the Happy sheet's beaming laugh */
          M.setMood('happy');
          setTimeout(() => { if (M.mood === 'happy') M.setMood('idle'); }, 1300);
        } else {
          M.swimTo({ x: -240, y: M.SLOTS.hud.y, s: M.SLOTS.hud.s }, { instant: true });
        }
        gsap.set(M.el, { autoAlpha: 1 });
      }
      if (G.Audio.introHand) G.Audio.introHand(skipped);
      gsap.to(cv, { opacity: 0, duration: skipped ? 0.45 : 0.85, ease: 'power1.inOut' });
      if (skipped) setTimeout(() => this._finish(), 480 / G.Flow.speed);
      if (this.o.onHandover) this.o.onHandover(!skipped);
    },
    _finish() {
      if (!this.running) return;
      this.running = false;
      if (!this.handed) this._handover(true);
      cv.hidden = true;
      freeBuffers();
      ART.release();
      if (this.skipBtn) this.skipBtn.hidden = true;
      const r = this._res; this._res = null;
      if (r) r();
    }
  });

  /* the line where the water meets the lens as the camera breaks the surface */
  function lensLine() {
    const a = -95, b = 95;
    if (cam.y <= a) return Infinity;      // all above
    if (cam.y >= b) return -Infinity;     // all below
    return lerp(720, -720, eio((cam.y - a) / (b - a)));
  }

  function render(T) {
    setCam(T);
    const c = ctx;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.globalAlpha = 1; c.globalCompositeOperation = 'source-over';
    xf(c, 1);
    const ly = lensLine();
    /* after the handover the film no longer draws the fish: keep its last spot for the sparkles */
    if (!Intro.handed || Intro.skipped) Intro.narr = null;
    if (ly === Infinity) drawAbove(T);
    else if (ly === -Infinity) drawBelow(T);
    else {
      c.save(); c.beginPath(); c.rect(-1500, -1500, 3000, 1500 + ly); c.clip(); drawAbove(T); c.restore();
      c.save(); c.beginPath(); c.rect(-1500, ly, 3000, 1500); c.clip(); drawBelow(T); c.restore();
      meniscus(c, T, ly);
    }
    overlays(c, T);
  }

  /* ---------------- above the sea ---------------- */
  const HAZE = ART.HAZE;
  /* how much sky haze lies between the lens and a thing z away */
  const fogA = (z) => 0.35 * (1 - Math.exp(-Math.max(0, z - 1500) / 4000));
  function drawAbove(T) {
    const c = ctx, hy = horizonY();
    ART.FOG.mode = 2; ART.FOG.col = HAZE; ART.FOG.f = 0;
    const sky = c.createLinearGradient(0, hy - 1500, 0, hy);
    sky.addColorStop(0, '#1477d6'); sky.addColorStop(0.45, '#3aa7f0'); sky.addColorStop(0.8, '#8fd8ff'); sky.addColorStop(1, '#dff7ff');
    c.fillStyle = sky; c.fillRect(-1500, -1500, 3000, hy + 1500 + 2);
    /* sun */
    const sp = pr(cam.x - 9000, cam.y - 11500, cam.z + 40000);
    if (sp) {
      c.save(); c.globalCompositeOperation = 'lighter';
      c.fillStyle = rad(c, sp.x, sp.y, 520, [[0, 'rgba(255,250,215,0.6)'], [0.22, 'rgba(255,240,190,0.2)'], [1, 'rgba(255,240,190,0)']]);
      c.fillRect(sp.x - 520, sp.y - 520, 1040, 1040);
      c.translate(sp.x, sp.y); c.rotate(T * 0.08);
      c.fillStyle = 'rgba(255,248,210,0.07)';
      for (let i = 0; i < 12; i++) { c.rotate(TAU / 12); c.beginPath(); c.moveTo(0, -70); c.lineTo(16, -300); c.lineTo(-16, -300); c.closePath(); c.fill(); }
      c.restore();
      c.beginPath(); c.arc(sp.x, sp.y, 66, 0, TAU); c.fillStyle = rad(c, sp.x, sp.y, 66, [[0, '#ffffff'], [0.7, '#fff7cf'], [1, '#ffe98a']]); c.fill();
    }
    /* clouds, far away and drifting */
    CLOUDS.forEach((cl, i) => {
      const p = pr(cl.x + T * 260, cl.y, cl.z);
      if (!p || p.x < -1700 || p.x > 1700) return;
      c.save(); place(c, p, cl.s, 0, false); ART.cloud(c, i); c.restore();
    });
    /* distant islands on the horizon */
    farIsland(c, -9000, -3800, 16000, 1100, 1);
    farIsland(c, 5200, 9800, 18000, 800, 2);
    /* the sea, and the turquoise shallows round the island */
    seaPlane(c, T, hy);
    lagoon(c);
    /* objects */
    const items = [];
    const isl = pr(1350, 0, 3050);
    if (isl) items.push({ z: isl.z, draw: (g) => drawIslandItem(g, T) });
    const bt = pr(-2700, 0, 9200);
    if (bt) items.push({ z: bt.z, draw: (g) => { place(g, bt, 260, 0, false); ART.boat(g, T); } });
    DOLPHINS.forEach((d) => {
      const s = dolphinAt(d, T);
      if (!s || s.u <= 0 || s.u >= 1) return;
      const p = pr(s.x, s.y, s.z), q = dolphinAt(d, T + 0.02);
      if (!p || !q) return;
      const p2 = pr(q.x, q.y, q.z);
      const ang = p2 ? Math.atan2(p2.y - p.y, p2.x - p.x) : 0;
      items.push({ z: p.z, draw: (g) => {
        /* below the waterline the dolphin is hidden: clip to above the water plane at its distance */
        const wl = pr(s.x, 0, s.z);
        if (wl) { g.beginPath(); g.rect(-1500, -1500, 3000, 1500 + wl.y + 6 * wl.k); g.clip(); }
        place(g, p, d.s * 0.9, ang, false); ART.dolphin(g, T);
      } });
    });
    SPLASHES.forEach((s) => {
      const dt = T - s.t;
      if (dt < 0 || dt > 1.1) return;
      const p = pr(s.x, 0, s.z);
      if (!p) return;
      items.push({ z: p.z - 1, fog: 0, draw: (g) => splash(g, s, dt) });
    });
    GULLS.forEach((gl) => {
      const x = gl.x0 + gl.v * T, y = gl.y + Math.sin(T * 1.4 + gl.ph) * 30;
      const p = pr(x, y, gl.z);
      if (!p) return;
      items.push({ z: p.z, draw: (g) => { place(g, p, gl.s * 0.8, Math.sin(T * 1.4 + gl.ph) * 0.08, false); ART.gull(g, T, gl.ph); } });
    });
    drawItems(items, BANDS_ABOVE, fogA);
  }
  /* a ring on the water round the island (from, to: angles; grow: × the beach's size) */
  function shoreRing(c, from, to, grow) {
    const ix = 1350, iz = 3050, R = 2150;
    c.beginPath();
    let first = true;
    for (let i = 0; i <= 32; i++) {
      const a = from + (to - from) * (i / 32);
      const p = pr(ix + Math.cos(a) * R * grow, 0, iz + Math.sin(a) * R * 0.42 * grow);
      if (!p) continue;
      if (first) { c.moveTo(p.x, p.y); first = false; } else c.lineTo(p.x, p.y);
    }
  }
  function drawIslandItem(c, T) {
    const p = pr(1350, 0, 3050);
    if (!p) return;
    const k = p.k, pulse = 1 + 0.02 * Math.sin(T * 2.2);
    c.lineCap = 'round'; c.lineJoin = 'round';
    /* surf behind the island */
    shoreRing(c, 0, Math.PI, 0.86 * pulse); c.lineWidth = 16 * k; c.strokeStyle = 'rgba(255,255,255,0.3)'; c.stroke();
    c.save(); place(c, p, 360, 0, false); ART.island(c, T); c.restore();
    /* in front: the wet glow of the shallows, a broken line of foam washing in, a fainter ripple beyond */
    shoreRing(c, Math.PI, TAU, 0.86 * pulse);
    c.lineWidth = 44 * k; c.strokeStyle = 'rgba(200,255,245,0.22)'; c.stroke();
    c.setLineDash([64 * k, 22 * k, 36 * k, 15 * k, 92 * k, 28 * k, 48 * k, 19 * k]); c.lineDashOffset = -T * 46 * k;
    c.lineWidth = 15 * k; c.strokeStyle = 'rgba(255,255,255,0.88)'; c.stroke();
    c.setLineDash([]);
    shoreRing(c, Math.PI, TAU, 1.0 + 0.03 * Math.sin(T * 2.2 + 1));
    c.lineWidth = 8 * k; c.strokeStyle = 'rgba(255,255,255,0.3)'; c.stroke();
  }
  /* the shallows round the island: turquoise over sand, fading out into the deep blue */
  function lagoon(c) {
    const ix = 1350, iz = 3050, Rx = 2900, Rz = 1250;
    let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
    for (let i = 0; i < 36; i++) {
      const a = (i / 36) * TAU, p = pr(ix + Math.cos(a) * Rx, 0, iz + Math.sin(a) * Rz);
      if (!p) return;
      x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); y0 = Math.min(y0, p.y); y1 = Math.max(y1, p.y);
    }
    const rx = (x1 - x0) / 2, ry = Math.max(1, (y1 - y0) / 2);
    c.save();
    c.translate((x0 + x1) / 2, (y0 + y1) / 2); c.scale(1, ry / rx);
    const g = c.createRadialGradient(0, 0, 0, 0, 0, rx);
    g.addColorStop(0, 'rgba(126,238,226,0.8)'); g.addColorStop(0.42, 'rgba(92,222,220,0.5)'); g.addColorStop(0.78, 'rgba(60,192,216,0.16)'); g.addColorStop(1, 'rgba(60,192,216,0)');
    c.fillStyle = g; c.beginPath(); c.arc(0, 0, rx, 0, TAU); c.fill();
    c.restore();
  }
  /* a hazy island far off: a forested silhouette, no outline */
  function farIsland(c, x0, x1, z, hgt, seed) {
    const r = rng(seed * 101);
    const n = 30, pts = [];
    for (let i = 0; i <= n; i++) {
      const u = i / n, x = lerp(x0, x1, u);
      const p = pr(x, -hgt * Math.pow(Math.sin(u * Math.PI), 0.75) * (0.84 + 0.16 * r()), z);
      if (!p) return;
      pts.push(p);
    }
    const s = pr(x0, 0, z), e = pr(x1, 0, z);
    if (!s || !e) return;
    let top = s.y;
    pts.forEach((p) => { top = Math.min(top, p.y); });
    c.beginPath(); c.moveTo(s.x, s.y);
    pts.forEach((p, i) => {
      if (!i) { c.lineTo(p.x, p.y); return; }
      const q = pts[i - 1];
      c.quadraticCurveTo((p.x + q.x) / 2, Math.min(p.y, q.y) - Math.abs(p.x - q.x) * 0.45, p.x, p.y);   /* tree crowns */
    });
    c.lineTo(e.x, e.y); c.closePath();
    const g = c.createLinearGradient(0, top, 0, s.y);
    g.addColorStop(0, '#83c0c2'); g.addColorStop(1, '#b4dee1');
    c.fillStyle = g; c.fill();
  }
  function seaPlane(c, T, hy) {
    const near = [14, 150, 210], mid = [36, 184, 232], far = [176, 230, 246];
    const g = c.createLinearGradient(0, hy, 0, hy + 1500);
    [1, 4, 10, 24, 60, 140, 300, 600, 1000, 1500].forEach((d) => {
      const z = rowDepth(hy + d, 0);
      const f = 1 - Math.exp(-z / 6500);
      const col = f < 0.5 ? mix3(near, mid, f * 2) : mix3(mid, far, (f - 0.5) * 2);
      g.addColorStop(d / 1500, css(col));
    });
    c.fillStyle = g; c.fillRect(-1500, hy, 3000, 1500 + 1500);
    const sp = pr(cam.x - 9000, cam.y - 11500, cam.z + 40000);
    const sx = sp ? sp.x : -400;
    /* the sun's road across the water: a soft glow stretched toward the lens */
    c.save(); c.globalCompositeOperation = 'lighter';
    c.translate(sx, hy); c.scale(1, 2.6);
    const road = c.createRadialGradient(0, 0, 0, 0, 0, 300);
    road.addColorStop(0, 'rgba(255,248,215,0.34)'); road.addColorStop(0.3, 'rgba(255,248,215,0.13)'); road.addColorStop(1, 'rgba(255,248,215,0)');
    c.fillStyle = road; c.beginPath(); c.arc(0, 0, 300, 0, Math.PI); c.fill();
    c.restore();
    /* wavelets: a light crest over a darker trough, flatter toward the horizon (the water seen edge-on), glinting in the sun's road */
    c.save(); c.lineCap = 'round';
    WAVES.forEach((w) => {
      const p = pr(w.x + Math.sin(T * 0.9 + w.ph) * 40, 0, w.z + T * 30);
      if (!p || p.y < hy + 1 || p.x < -1300 || p.x > 1300 || p.y > 900) return;
      const L = 70 * w.w * p.k;
      if (L < 1.2) return;
      const v = Math.min(1, ((p.y - hy) / FOC) * 1.6) + 0.12;
      const fl = 0.5 + 0.5 * Math.sin(T * 3 + w.ph * 3);
      const lw = Math.max(1, 6 * p.k);
      c.beginPath(); c.moveTo(p.x - L, p.y + L * 0.1 * v); c.quadraticCurveTo(p.x, p.y + L * 0.55 * v, p.x + L, p.y + L * 0.1 * v);
      c.lineWidth = lw * 1.3; c.strokeStyle = 'rgba(6,84,150,' + (0.1 + 0.08 * fl).toFixed(3) + ')'; c.stroke();
      c.beginPath(); c.moveTo(p.x - L * 0.85, p.y); c.quadraticCurveTo(p.x, p.y - L * 0.32 * v, p.x + L * 0.85, p.y);
      c.lineWidth = lw; c.strokeStyle = 'rgba(255,255,255,' + (0.2 + 0.35 * fl).toFixed(3) + ')'; c.stroke();
      const inRoad = Math.abs(p.x - sx) < 220 + (p.y - hy) * 0.4;
      if (inRoad && fl > 0.7) {
        c.fillStyle = 'rgba(255,255,240,' + ((fl - 0.7) * 3).toFixed(3) + ')';
        star4(c, p.x, p.y - 2, Math.max(3, 16 * p.k)); c.fill();
      }
    });
    c.restore();
  }
  function splash(c, s, dt) {
    const ring = pr(s.x, 0, s.z);
    if (!ring) return;
    /* foam spreading on the water */
    const rr = (60 + dt * 260) * s.s;
    c.beginPath();
    for (let i = 0; i <= 24; i++) {
      const a = (i / 24) * TAU, p = pr(s.x + Math.cos(a) * rr, 0, s.z + Math.sin(a) * rr * 0.5);
      if (p) { if (i === 0) c.moveTo(p.x, p.y); else c.lineTo(p.x, p.y); }
    }
    c.closePath();
    c.fillStyle = 'rgba(225,252,255,' + (0.32 * (1 - dt)).toFixed(3) + ')'; c.fill();
    c.lineWidth = Math.max(1, 10 * ring.k * (1 - dt)); c.strokeStyle = 'rgba(255,255,255,' + (0.75 * (1 - dt)).toFixed(3) + ')'; c.stroke();
    /* the sheet of water thrown up at the start */
    if (dt < 0.4) {
      const k = 1 - dt / 0.4;
      c.save(); c.translate(ring.x, ring.y); c.scale(ring.k * s.s, ring.k * s.s);
      for (let i = -4; i <= 4; i++) {
        const h = 22 + (4 - Math.abs(i)) * 13 * (1 - k * 0.3);
        const g = c.createLinearGradient(0, -h * 1.9, 0, 0);
        g.addColorStop(0, 'rgba(255,255,255,' + (0.92 * k).toFixed(3) + ')'); g.addColorStop(1, 'rgba(185,238,255,' + (0.45 * k).toFixed(3) + ')');
        c.fillStyle = g;
        c.beginPath(); c.ellipse(i * 16, -h * 0.85, 9, h, i * 0.18, 0, TAU); c.fill();
      }
      c.restore();
    }
    /* drops: bright beads of water, no outlines */
    s.drops.forEach((d) => {
      const x = s.x + Math.cos(d.a) * d.v * dt * s.s, z = s.z + Math.sin(d.a) * d.v * dt * 0.5 * s.s;
      const y = -(d.up * dt - 0.5 * 1600 * dt * dt) * s.s;
      if (y > 0) return;
      const p = pr(x, y, z);
      if (!p) return;
      const r = Math.max(1.2, d.r * p.k * s.s);
      const g = c.createRadialGradient(p.x - r * 0.3, p.y - r * 0.35, 0, p.x, p.y, r);
      g.addColorStop(0, 'rgba(255,255,255,0.96)'); g.addColorStop(0.65, 'rgba(214,245,255,0.86)'); g.addColorStop(1, 'rgba(140,210,245,0.55)');
      c.beginPath(); c.arc(p.x, p.y, r, 0, TAU); c.fillStyle = g; c.fill();
    });
  }

  /* ---------------- under the sea ---------------- */
  const WATER_TOP = ART.WATER_TOP, WATER_DEEP = ART.WATER_DEEP;
  const fogColor = () => mix3(WATER_TOP, WATER_DEEP, clamp(cam.y / 1000, 0, 1));
  const fogAt = (z) => 1 - Math.exp(-Math.max(0, z - 240) / 1450);              /* the sand and the motes */
  const fogU = (z) => 0.88 * (1 - Math.exp(-Math.max(0, z - 800) / 2200));      /* the creatures and the reef */
  function drawBelow(T) {
    const c = ctx, hy = horizonY(), fogC = fogColor(), F = ART.FOG;
    F.mode = 1; F.t = clamp(cam.y / 1000, 0, 1); F.col = fogC; F.f = 0;
    c.fillStyle = css(fogC); c.fillRect(-1500, -1500, 3000, 3000);
    /* the surface from below: bright overhead, lost in the blue toward the horizon */
    const bright = [196, 246, 255];
    const g = c.createLinearGradient(0, hy, 0, hy - 1500);
    [1, 5, 15, 40, 100, 250, 500, 900, 1500].forEach((d) => {
      const z = rowDepth(hy - d, 0);
      const f = z === Infinity ? 0 : Math.exp(-z / 1900);
      g.addColorStop(d / 1500, css(mix3(fogC, bright, f * 0.85)));
    });
    c.fillStyle = g; c.fillRect(-1500, hy - 1500, 3000, 1500);
    ceilingRipples(c, T);
    /* the floor */
    const sand = [232, 214, 162];
    const fg = c.createLinearGradient(0, hy, 0, hy + 1500);
    let any = false;
    [1, 5, 15, 40, 100, 250, 500, 900, 1500].forEach((d) => {
      const z = rowDepth(hy + d, FLOOR);
      const f = z === Infinity ? 1 : fogAt(z);
      if (f < 0.99) any = true;
      fg.addColorStop(d / 1500, css(mix3(sand, fogC, f)));
    });
    if (any) { c.fillStyle = fg; c.fillRect(-1500, hy, 3000, 1500); floorDetail(c, T, fogC); }
    godRays(c, T, hy);
    /* dust far */
    dust(c, T, fogC, false);
    const items = [];
    /* the whale, far off */
    {
      const x = lerp(-2600, 1800, seg(T, 3.0, 10)), p = pr(x, 1000, 5600);
      if (p) items.push({ z: p.z, draw: (g2) => { place(g2, p, 440, Math.sin(T * 0.8) * 0.03, false); ART.whale(g2, T); } });
    }
    FAR_REEF.forEach((f) => {
      const p = pr(f.x, FLOOR, f.z);
      if (!p) return;
      items.push({ z: p.z, draw: (g2) => {
        g2.translate(p.x, p.y); g2.scale(p.k, p.k);
        g2.beginPath(); g2.moveTo(-f.w / 2, 40); g2.bezierCurveTo(-f.w * 0.4, -f.h, f.w * 0.1, -f.h * 1.1, f.w / 2, 40); g2.closePath();
        f.bumps.forEach((b) => { g2.moveTo(b[0] + b[2], b[1]); g2.arc(b[0], b[1], b[2], 0, TAU); });
        g2.fillStyle = css(mix3([28, 106, 168], fogC, F.f)); g2.fill();
      } });
    });
    REEF.forEach((r) => {
      const im = IMG[r.img];
      if (!im) return;
      const p = pr(r.x, FLOOR + 30, r.z);
      if (!p || p.x < -1600 || p.x > 1600) return;
      items.push({ z: p.z, draw: (g2) => prop(g2, im, p, r, T) });
    });
    BUBBLE_COLS.forEach((b) => {
      const u = (T * b.sp + b.off) % 1, y = FLOOR - 40 - u * 1350;
      const p = pr(b.x + Math.sin(T * 2 + b.ph) * 18, y, b.z);
      if (!p) return;
      items.push({ z: p.z, draw: (g2) => bubbleImg(g2, p.x, p.y, b.s * p.k, Math.min(1, u * 6) * 0.9 * (1 - F.f * 0.85)) });
    });
    /* jellyfish rising and pulsing */
    JELLIES.forEach((j) => {
      const y = j.y - T * 26 + Math.sin(T * 3.6 + j.ph - 0.6) * 10;
      const p = pr(j.x + Math.sin(T * 0.7 + j.ph) * 30, y, j.z);
      if (!p) return;
      items.push({ z: p.z, draw: (g2) => { place(g2, p, j.s, Math.sin(T * 0.9 + j.ph) * 0.12, false); ART.jelly(g2, T, j.ph, j.hue); } });
    });
    /* the turtle glides across */
    {
      const u = seg(T, 3.3, 6.9), x = lerp(-1250, 1100, u), y = 690 + Math.sin(T * 1.3) * 22;
      const p = pr(x, y, 1480);
      if (p) items.push({ z: p.z, draw: (g2) => { place(g2, p, 210, -0.06 + Math.sin(T * 1.3) * 0.05, false); ART.turtle(g2, T); } });
    }
    /* the school: a swirling ball of fish the camera sinks through */
    SCHOOL.forEach((f, i) => {
      const th = f.a + T * 1.15 * f.sp;
      const R = SCHOOL_C.R * f.rr;
      const x = SCHOOL_C.x + Math.cos(th) * R, z = SCHOOL_C.z + Math.sin(th) * R * 0.8, y = SCHOOL_C.y + f.h + Math.sin(T * 2 + f.ph) * 20;
      const p = pr(x, y, z);
      if (!p) return;
      const q = pr(SCHOOL_C.x + Math.cos(th + 0.05) * R, y, SCHOOL_C.z + Math.sin(th + 0.05) * R * 0.8);
      const flip = q ? q.x < p.x : false;
      items.push({ z: p.z, draw: (g2) => { place(g2, p, 140, 0, flip); ART.fish(g2, T, f.ph, i % 5 === 0 ? 1 : 0); } });
    });
    /* reef floor: crabs (they dance to their clicks, every 0.27 s from 6 s), octopus, puffer, clownfish, seahorse */
    [[-150, 1800, 0], [60, 1880, 1.7]].forEach((cr) => {
      const beat = T > 5.9 ? Math.abs(Math.sin((Math.PI * (T - 6)) / 0.27 + cr[2])) : 0;
      const x = cr[0] + Math.sin(T * 3 + cr[2]) * 26, hop = beat * 9;
      const p = pr(x, FLOOR + 8 - hop, cr[1]);
      if (p) items.push({ z: p.z, draw: (g2) => { place(g2, p, 140, Math.sin(T * 6 + cr[2]) * 0.05, false); ART.crab(g2, T, cr[2]); } });
    });
    {
      const p = pr(930, FLOOR - 150, 2150);
      const jug = T > 5.9;
      if (p) items.push({ z: p.z - 30, draw: (g2) => {
        place(g2, p, 190, 0, false); ART.octopus(g2, T, jug);
        if (jug) juggle(T).forEach((b) => bubbleImg(g2, b[0], b[1], 38, 0.95 * (1 - F.f * 0.85)));
      } });
    }
    {
      const st = puffState(T);
      const away = T > 7.55 ? Math.pow(T - 7.55, 1.6) : 0;
      const p = pr(320 + away * 900, 1150 - away * 420, 1700 - away * 200);
      if (p) items.push({ z: p.z, draw: (g2) => { place(g2, p, 120 * (1 + st.wob), Math.sin(T * 2) * 0.05 + st.spin, true); ART.puffer(g2, T); } });
      /* the cheeky little fish that bumps it */
      const u = seg(T, 6.25, 6.82), back = seg(T, 6.82, 7.4);
      const bx = lerp(-200, 240, eout(u)) - eout(back) * 520, by = 1150 + Math.sin(T * 5) * 8 - back * 80;
      const bp = pr(bx, by, 1700);
      if (bp && T > 6.0 && T < 7.6) items.push({ z: bp.z - 2, draw: (g2) => { place(g2, bp, 150, 0, back > 0); ART.fish(g2, T, 0.5, 1); } });
    }
    for (let i = 0; i < 2; i++) {
      const th = T * 2.4 + i * Math.PI;
      const x = -520 + Math.cos(th) * 170, z = 1860 + Math.sin(th) * 120, y = 1180 + Math.sin(th * 2) * 30;
      const p = pr(x, y, z), q = pr(-520 + Math.cos(th + 0.05) * 170, y, 1860 + Math.sin(th + 0.05) * 120);
      if (p) items.push({ z: p.z, draw: (g2) => { place(g2, p, 112, Math.cos(th) * 0.15, q ? q.x < p.x : false); ART.clown(g2, T, i * 2); } });
    }
    {
      const p = pr(1160, 1130 + Math.sin(T * 1.6) * 20, 1760);
      if (p) items.push({ z: p.z, draw: (g2) => { place(g2, p, 135, Math.sin(T * 1.6) * 0.08, true); ART.seahorse(g2, T); } });
    }
    /* the narrator fish (once it has stepped out into the game, only the DOM fish remains);
       never fogged: it is the one the lesson takes over, unchanged */
    const n = Intro.handed && !Intro.skipped ? null : narratorAt(T);
    if (n) {
      const p = pr(n.x, n.y, n.z);
      if (p) {
        const wworld = 200;
        Intro.narr = { fx: 960 + p.x, fy: 540 + p.y, wpx: wworld * p.k, face: n.face };
        items.push({ z: p.z, fog: 0, draw: (g2) => {
          g2.translate(p.x, p.y);
          g2.rotate(n.spin * n.face);
          const s = p.k * wworld / G.Mascot.F.w;
          g2.scale(s * n.face, s);
          drawNarrator(g2, T, n.open, n.fast, n.sq);
        } });
      }
    }
    drawItems(items, BANDS_BELOW, fogU);
    dust(c, T, fogC, true);
  }
  /* a reef prop; swaying ones are drawn in slices. Fog goes on each slice as it is laid */
  function prop(c, im, p, r, T) {
    const h = r.h * p.k, w = h * im.width / im.height, fog = ART.FOG.f > 0.005;
    c.translate(p.x, p.y);
    if (r.flip) c.scale(-1, 1);
    if (!r.sway) {
      c.drawImage(im, -w / 2, -h, w, h);
      if (fog) ART.propFog(c, r.img, im, 0, 0, im.width, im.height, -w / 2, -h, w, h);
      return;
    }
    const n = 16, sh = im.height / n, dh = h / n, amp = r.sway * p.k;
    for (let i = 0; i < n; i++) {
      const k = 1 - (i + 0.5) / n;
      const off = amp * k * k * Math.sin(T * 1.1 + r.ph + k * 1.9) + amp * 0.25 * k * Math.sin(T * 2.3 + r.ph * 1.7);
      c.drawImage(im, 0, i * sh, im.width, sh, -w / 2 + off, -h + i * dh, w, dh + 0.8);
      if (fog) ART.propFog(c, r.img, im, 0, i * sh, im.width, sh, -w / 2 + off, -h + i * dh, w, dh);
    }
  }
  function bubbleImg(c, x, y, d, a) {
    const im = d > 40 ? IMG['bubble-lg'] : d > 18 ? IMG['bubble-md'] : IMG['bubble-sm'];
    if (!im || d < 1) return;
    c.save(); c.globalAlpha *= a; c.drawImage(im, x - d / 2, y - d / 2, d, d); c.restore();
  }
  function ceilingRipples(c, T) {
    const fade = clamp(1 - cam.y / 900, 0, 1);
    if (fade <= 0) return;
    c.save(); c.lineCap = 'round'; c.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 18; i++) {
      const zr = -500 + i * 190;
      c.beginPath();
      let started = false, kk = 0;
      for (let j = 0; j <= 26; j++) {
        const x = cam.x - 2600 + j * 200;
        const p = pr(x, 0, zr + Math.sin(x * 0.0045 + T * 1.8 + i * 1.3) * 60);
        if (!p) { started = false; continue; }
        kk = p.k;
        if (!started) { c.moveTo(p.x, p.y); started = true; } else c.lineTo(p.x, p.y);
      }
      const z = zr - cam.z;
      const a = 0.22 * fade * Math.exp(-Math.max(0, z) / 2200);
      c.lineWidth = Math.max(1, 26 * kk); c.strokeStyle = 'rgba(220,255,255,' + a.toFixed(3) + ')'; c.stroke();
    }
    c.restore();
  }
  function floorDetail(c, T, fogC) {
    c.save(); c.lineCap = 'round';
    for (let i = 0; i < 22; i++) {
      const zr = 1250 + i * 140;
      const zc = zr - cam.z;
      const f = fogAt(zc);
      if (f > 0.95 || zc < 60) continue;
      c.beginPath();
      let started = false, kk = 0;
      for (let j = 0; j <= 22; j++) {
        const x = cam.x - 2400 + j * 220;
        const p = pr(x, FLOOR, zr + Math.sin(x * 0.01 + zr) * 22);
        if (!p) { started = false; continue; }
        kk = p.k;
        if (!started) { c.moveTo(p.x, p.y); started = true; } else c.lineTo(p.x, p.y);
      }
      c.lineWidth = Math.max(1, 7 * kk); c.strokeStyle = css(mix3([190, 160, 110], fogC, f), 0.55); c.stroke();
    }
    /* caustic light dancing on the sand: two families of wavy bright lines that cross into a net */
    c.globalCompositeOperation = 'lighter';
    const net = (alongX, i) => {
      c.beginPath();
      let started = false, kk = 0, zz = 0;
      for (let j = 0; j <= 18; j++) {
        let x, z;
        if (alongX) { x = cam.x - 1800 + j * 200; z = 1250 + i * 170 + Math.sin(x * 0.006 + T * 1.6 + i * 2.1) * 55; }
        else { const ix = Math.floor(cam.x / 220) - 8 + i; z = 1250 + j * 170; x = ix * 220 + Math.sin(z * 0.006 - T * 1.4 + ix * 1.7) * 60; }
        const p = pr(x, FLOOR, z);
        if (!p) { started = false; continue; }
        kk = p.k; zz = p.z;
        if (!started) { c.moveTo(p.x, p.y); started = true; } else c.lineTo(p.x, p.y);
      }
      const a = 0.09 * (1 - fogAt(zz * 0.8)) * (0.7 + 0.3 * Math.sin(T * 2 + i));
      if (a < 0.01) return;
      c.lineWidth = Math.max(1, 16 * kk); c.strokeStyle = 'rgba(255,255,225,' + a.toFixed(3) + ')'; c.stroke();
    };
    for (let i = 0; i < 14; i++) net(true, i);
    for (let i = 0; i < 17; i++) net(false, i);
    c.restore();
  }
  function godRays(c, T, hy) {
    const k = clamp(1.1 - cam.y / 1500, 0.35, 1);
    c.save(); c.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 7; i++) {
      const x0 = -1100 + i * 360 + Math.sin(T * 0.35 + i * 1.7) * 50 - cam.yaw * FOC * 0.6;
      const w0 = 40 + (i % 3) * 26, top = hy - 1100, bot = top + 2300;
      const sl = 0.22 + 0.04 * Math.sin(i * 2.3);
      const a = (0.1 + 0.06 * Math.sin(T * (0.8 + i * 0.13) + i * 2)) * k;
      c.fillStyle = lin(c, 0, top, 0, bot, [[0, 'rgba(225,255,255,' + a.toFixed(3) + ')'], [0.5, 'rgba(225,255,255,' + (a * 0.45).toFixed(3) + ')'], [1, 'rgba(225,255,255,0)']]);
      c.beginPath();
      c.moveTo(x0 - w0, top); c.lineTo(x0 + w0, top);
      c.lineTo(x0 + w0 * 3.4 + (bot - top) * sl, bot); c.lineTo(x0 - w0 * 1.2 + (bot - top) * sl, bot); c.closePath();
      c.fill();
    }
    c.restore();
  }
  function dust(c, T, fogC, front) {
    c.save();
    DUST.forEach((d) => {
      const p = pr(d.x + Math.sin(T * 0.5 + d.ph) * 20, d.y - T * 6, d.z);
      if (!p || (p.z < 700) !== front || p.z < 60) return;
      const r = d.r * p.k * 1.4;
      if (r < 0.5) return;
      const a = (1 - fogAt(p.z)) * (0.35 + 0.25 * Math.sin(T * 2 + d.ph)) * (front ? 0.6 : 0.8);
      if (a < 0.02) return;
      c.fillStyle = 'rgba(235,253,255,' + a.toFixed(3) + ')';
      c.beginPath(); c.arc(p.x, p.y, Math.min(r, 9), 0, TAU); c.fill();
    });
    c.restore();
  }

  /* ---------------- the plunge, and what sits on top ---------------- */
  function meniscus(c, T, ly) {
    c.save();
    c.beginPath();
    for (let x = -1500; x <= 1500; x += 30) {
      const y = ly + Math.sin(x * 0.012 + T * 9) * 18 + Math.sin(x * 0.031 - T * 6) * 8;
      if (x === -1500) c.moveTo(x, y); else c.lineTo(x, y);
    }
    c.lineWidth = 16; c.strokeStyle = 'rgba(235,255,255,0.85)'; c.stroke();
    c.lineWidth = 5; c.strokeStyle = 'rgba(40,150,210,0.6)'; c.stroke();
    c.restore();
  }
  const STORM = [];
  (function () {
    const r = rng(88);
    for (let i = 0; i < 46; i++) STORM.push({ x: (r() - 0.5) * 2000, y: 200 + r() * 600, vx: (r() - 0.5) * 300, vy: -(420 + r() * 800), d: 10 + Math.pow(r(), 2.4) * 110, ph: r() * TAU, t0: PLUNGE - 0.02 + r() * 0.25 });
  })();
  const SPARK = [];
  (function () {
    const r = rng(17);
    for (let i = 0; i < 16; i++) SPARK.push({ a: r() * TAU, v: 160 + r() * 260, r: 8 + r() * 12, c: ['#ffe066', '#ffffff', '#7ff5e3', '#ffb3c7'][i % 4] });
  })();
  function overlays(c, T) {
    /* foam flash as the lens goes under */
    const fl = bell(T, PLUNGE - 0.06, PLUNGE + 0.03, PLUNGE + 0.42);
    if (fl > 0) {
      c.save();
      c.fillStyle = 'rgba(225,250,255,' + (0.5 * fl) + ')'; c.fillRect(-1500, -1500, 3000, 3000);
      c.restore();
    }
    /* the storm of bubbles the dive stirs up, rushing past the lens */
    STORM.forEach((b) => {
      const dt = T - b.t0;
      if (dt < 0 || dt > 1.2) return;
      const x = b.x + b.vx * dt + Math.sin(dt * 7 + b.ph) * 14, y = b.y + b.vy * dt - 160 * dt * dt;
      const a = Math.min(1, dt * 8) * (1 - dt / 1.2);
      bubbleImg(c, x, y, b.d * (1 + dt * 0.3), a);
    });
    /* sparkles round the narrator's hello spin */
    if (Intro.narr && T > 8.62 && T < 9.6) {
      const dt = T - 8.62, nx = Intro.narr.fx - 960, ny = Intro.narr.fy - 540;
      SPARK.forEach((s) => {
        const k = dt / 0.9;
        if (k > 1) return;
        const x = nx + Math.cos(s.a) * s.v * eout(k) * 1.5, y = ny + Math.sin(s.a) * s.v * eout(k) * 1.2 - 40 * k;
        c.save(); c.globalAlpha = 1 - k; c.translate(x, y); c.rotate(dt * 4 + s.a); c.fillStyle = s.c; star5(c, s.r * (1 - k * 0.4)); c.fill(); c.restore();
      });
    }
    /* vignette and the film's letterbox, in window space */
    c.save();
    c.setTransform(1, 0, 0, 1, 0, 0);
    const under = cam.y > 0 ? 1 : 0.5;
    const vg = c.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.35, W / 2, H / 2, Math.hypot(W, H) * 0.56);
    vg.addColorStop(0, 'rgba(0,25,60,0)'); vg.addColorStop(1, 'rgba(0,25,60,' + (0.38 * under) + ')');
    c.fillStyle = vg; c.fillRect(0, 0, W, H);
    const bar = Math.round(H * 0.07 * eout(seg(T, 0, 0.6)) * (1 - eio(seg(T, 8.9, 9.6))));
    if (bar > 0) { c.fillStyle = '#030b18'; c.fillRect(0, 0, W, bar); c.fillRect(0, H - bar, W, bar); }
    c.restore();
  }

  /* boot hook: dev views */
  G.Intro.debug = DEBUG;
  G.bus.on('resize', () => {});
})();
