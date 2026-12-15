/* ocean.js — the living background.
   Ocean: a WebGL shader (procedural: no textures, so it runs from file://).
   Decor: a 2D canvas with the reef sprites — seaweed bends, coral sways,
   bubbles rise, plankton drifts and distant fish swim by.
   In the lesson the sea goes still behind the work: the fish, the bubbles, the plankton and the
   shell fade away (Decor.calm) and only the reef stays. They come back on the other screens. */
(function () {
  'use strict';
  const G = window.G;

  /* ===================== WATER SHADER ===================== */
  const VERT = 'attribute vec2 aPos; varying vec2 vUv; void main(){ vUv = aPos * 0.5 + 0.5; gl_Position = vec4(aPos, 0.0, 1.0); }';
  const FRAG = [
    'precision mediump float;',
    'uniform vec2 uRes; uniform float uTime; uniform float uMode; varying vec2 vUv;',
    'float h1(float n){ return fract(sin(n) * 43758.5453123); }',
    'vec2 h2(vec2 p){ p = vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3))); return fract(sin(p) * 43758.5453); }',
    'float n1(float x){ float i = floor(x); float f = fract(x); float u = f * f * (3.0 - 2.0 * f); return mix(h1(i), h1(i + 1.0), u); }',
    'float vn(vec2 p){ vec2 i = floor(p); vec2 f = fract(p); vec2 u = f * f * (3.0 - 2.0 * f);',
    '  float a = h1(dot(i, vec2(1.0, 57.0))); float b = h1(dot(i + vec2(1.0, 0.0), vec2(1.0, 57.0)));',
    '  float c = h1(dot(i + vec2(0.0, 1.0), vec2(1.0, 57.0))); float d = h1(dot(i + vec2(1.0, 1.0), vec2(1.0, 57.0)));',
    '  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y); }',
    /* distance to the nearest cell border of an animated Voronoi field */
    'float edge(vec2 x, float t){ vec2 n = floor(x); vec2 f = fract(x); float f1 = 8.0; float f2 = 8.0;',
    '  for (int j = -1; j <= 1; j++) { for (int i = -1; i <= 1; i++) {',
    '    vec2 g = vec2(float(i), float(j)); vec2 o = h2(n + g); o = 0.5 + 0.42 * sin(t + 6.2831 * o);',
    '    vec2 r = g + o - f; float d = dot(r, r);',
    '    if (d < f1) { f2 = f1; f1 = d; } else if (d < f2) { f2 = d; } } }',
    '  return sqrt(f2) - sqrt(f1); }',
    'float caus(vec2 p, float t){ vec2 w = p + 0.16 * vec2(sin(p.y * 1.7 + t * 0.6), cos(p.x * 1.9 - t * 0.5));',
    '  float a = 1.0 - smoothstep(0.0, 0.24, edge(w, t * 0.8));',
    '  float b = 1.0 - smoothstep(0.0, 0.2, edge(w * 1.37 + vec2(4.1, 1.7), -t * 0.65));',
    '  return a * a * 0.55 + b * b * 0.45; }',
    'float caus1(vec2 p, float t){ vec2 w = p + 0.16 * vec2(sin(p.y * 1.7 + t * 0.6), cos(p.x * 1.9 - t * 0.5));',
    '  float a = 1.0 - smoothstep(0.0, 0.26, edge(w, t * 0.7)); return a * a; }',
    'void main(){',
    '  vec2 uv = vUv; float y = 1.0 - uv.y; float asp = uRes.x / uRes.y; float t = uTime;',
    '  vec2 p = vec2(uv.x * asp, y);',
    '  float m = uMode;',
    /* depth gradient sampled from the mockups */
    '  vec3 col = mix(vec3(0.27, 0.92, 0.99), vec3(0.0, 0.78, 0.98), smoothstep(0.0, 0.11, y));',
    '  col = mix(col, vec3(0.01, 0.62, 0.88), smoothstep(0.08, 0.36, y));',
    '  col = mix(col, vec3(0.0, 0.53, 0.81), smoothstep(0.3, 0.62, y));',
    '  col = mix(col, vec3(0.0, 0.46, 0.74), smoothstep(0.58, 0.88, y));',
    /* sides deeper (stronger on the start screen) */
    '  float side = smoothstep(0.3, 0.0, uv.x) + smoothstep(0.7, 1.0, uv.x);',
    '  col = mix(col, vec3(0.0, 0.34, 0.68), side * mix(0.62, 0.34, m) * smoothstep(0.05, 0.55, y));',
    /* far reef silhouettes, fogged */
    '  float mk = smoothstep(0.34, 0.02, uv.x) + smoothstep(0.66, 0.98, uv.x);',
    '  float yf = 0.70 - mk * 0.26 - 0.05 * n1(uv.x * 7.0 + 2.0) - 0.035 * n1(uv.x * 19.0 + 7.0) + 0.02 * sin(uv.x * 40.0);',
    '  float far = smoothstep(yf, yf + 0.006, y);',
    '  col = mix(col, mix(col, vec3(0.03, 0.42, 0.74), 0.55), far * (0.75 - 0.2 * m));',
    '  float mk2 = smoothstep(0.22, 0.0, uv.x) + smoothstep(0.8, 1.0, uv.x);',
    '  float yn = 0.82 - mk2 * 0.3 - 0.06 * n1(uv.x * 11.0 + 9.0) - 0.03 * n1(uv.x * 31.0);',
    '  float near = smoothstep(yn, yn + 0.005, y);',
    '  col = mix(col, vec3(0.01, 0.3, 0.6), near * 0.55 * (1.0 - 0.25 * m));',
    /* god rays fanning from the surface */
    '  float rays = 0.0;',
    '  for (int i = 0; i < 7; i++) { float fi = float(i);',
    '    float x0 = 0.06 + fi * 0.15 + 0.035 * sin(t * 0.11 + fi * 1.7);',
    '    float sl = (x0 - 0.5) * 0.55 + 0.04 * sin(t * 0.07 + fi * 2.3);',
    '    float cx = x0 + sl * y;',
    '    float w = 0.016 + 0.028 * h1(fi * 7.3) + 0.05 * y;',
    '    float d = abs(uv.x - cx) * asp;',
    '    float fl = 0.55 + 0.45 * sin(t * (0.45 + 0.35 * h1(fi * 1.9)) + fi * 2.0);',
    '    rays += exp(-d * d / (w * w)) * fl * (0.45 + 0.55 * h1(fi * 3.1)); }',
    '  rays *= pow(max(1.0 - y, 0.0), 1.7) * smoothstep(0.0, 0.04, y);',
    '  col += vec3(0.72, 0.97, 1.0) * rays * mix(0.36, 0.24, m);',
    /* sand floor */
    '  float ys = 0.915 + 0.012 * sin(uv.x * 7.0 + 0.6) + 0.008 * sin(uv.x * 17.0 + 2.0);',
    '  if (y < 0.13) {',
    '    float s = caus(vec2(p.x * 2.2, p.y * 6.0) + vec2(t * 0.05, 0.0), t * 0.9);',
    '    float band = 1.0 - smoothstep(0.0, 0.13, y);',
    '    col = mix(col, vec3(0.62, 0.98, 1.0), band * band * 0.45);',
    '    col += vec3(0.85, 1.0, 1.0) * s * band * 0.55;',
    '  } else if (y > ys - 0.06) {',
    '    float sa = smoothstep(ys, ys + 0.05, y);',
    '    float rip = 0.5 + 0.5 * sin(p.x * 46.0 + 7.0 * vn(p * 4.0) + p.y * 30.0);',
    '    vec3 sand = mix(vec3(0.97, 0.86, 0.62), vec3(0.88, 0.72, 0.47), rip * 0.55 + 0.25 * vn(p * 14.0));',
    '    sand = mix(sand, vec3(0.2, 0.62, 0.82), 0.32 * (1.0 - smoothstep(ys, ys + 0.09, y)));',
    '    float sc = caus(vec2(p.x * 4.5, p.y * 9.0), t * 0.8);',
    '    sand += vec3(1.0, 0.98, 0.85) * sc * 0.28;',
    '    col = mix(col, sand, sa * 0.92);',
    '    col += vec3(0.6, 0.95, 1.0) * sc * 0.06 * (1.0 - sa);',
    '  } else {',
    '    float c = caus1(p * 3.0 + vec2(0.0, t * 0.02), t * 0.7);',
    '    col += vec3(0.55, 0.92, 1.0) * c * 0.07 * (1.0 - y * 0.6);',
    '  }',
    /* gentle vignette + dither */
    '  float v = length((uv - 0.5) * vec2(1.05, 0.95));',
    '  col *= mix(1.0, 0.78, smoothstep(0.38, 0.95, v));',
    '  col += (h1(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) - 0.5) / 255.0;',
    '  gl_FragColor = vec4(col, 1.0);',
    '}'
  ].join('\n');

  const Ocean = (G.Ocean = {
    mode: 0,
    init() {
      const cv = (this.cv = document.getElementById('ocean'));
      let gl = null;
      try { gl = cv.getContext('webgl', { antialias: false, alpha: false, depth: false, stencil: false, preserveDrawingBuffer: false, powerPreference: 'low-power' }); } catch (e) { gl = null; }
      this.gl = gl;
      if (gl && this._build()) { this.ok = true; } else { this.ok = false; this._fallback(); }
      this.resize();
      G.bus.on('resize', () => this.resize());
    },
    _build() {
      const gl = this.gl;
      const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) { console.warn(gl.getShaderInfoLog(s)); return null; } return s; };
      const vs = sh(gl.VERTEX_SHADER, VERT), fs = sh(gl.FRAGMENT_SHADER, FRAG);
      if (!vs || !fs) return false;
      const pr = gl.createProgram(); gl.attachShader(pr, vs); gl.attachShader(pr, fs); gl.linkProgram(pr);
      if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) { console.warn(gl.getProgramInfoLog(pr)); return false; }
      gl.useProgram(pr);
      const buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
      const loc = gl.getAttribLocation(pr, 'aPos'); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
      this.u = { res: gl.getUniformLocation(pr, 'uRes'), time: gl.getUniformLocation(pr, 'uTime'), mode: gl.getUniformLocation(pr, 'uMode') };
      return true;
    },
    resize() {
      const w = window.innerWidth, h = window.innerHeight;
      const q = Math.min(window.devicePixelRatio || 1, 1.25) * 0.62;
      this.cv.width = Math.max(320, Math.round(w * q));
      this.cv.height = Math.max(180, Math.round(h * q));
      if (this.ok) this.gl.viewport(0, 0, this.cv.width, this.cv.height);
      else this._fallback();
    },
    _fallback() {
      const c = this.cv.getContext && this.cv.getContext('2d');
      if (!c) return;
      const g = c.createLinearGradient(0, 0, 0, this.cv.height);
      g.addColorStop(0, '#3feafd'); g.addColorStop(0.12, '#00c6fb'); g.addColorStop(0.4, '#029fe1'); g.addColorStop(0.75, '#0178bd'); g.addColorStop(0.92, '#0a86c2'); g.addColorStop(1, '#e9cf93');
      c.fillStyle = g; c.fillRect(0, 0, this.cv.width, this.cv.height);
    },
    draw(time) {
      if (!this.ok) return;
      const gl = this.gl;
      gl.uniform2f(this.u.res, this.cv.width, this.cv.height);
      gl.uniform1f(this.u.time, time);
      gl.uniform1f(this.u.mode, this.mode);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }
  });

  /* ===================== REEF DECOR ===================== */
  const IMG = {};
  const screen = () => (G.Game && G.Game.state ? G.Game.state.screen : 'boot');
  const CALM_FADE = 1.2;   // seconds for the sea to settle (or come back to life)
  const load = (n) => new Promise((res) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => res(null); i.src = 'assets/img/' + n + '.png'; IMG[n] = i; });

  const Decor = (G.Decor = {
    mode: 0,               // 0 start, 1 game
    calm: 0,               // 0 a living sea; 1 the lesson: no fish, bubbles, plankton or shell
    bubbles: [], fish: [], dust: [], pops: [],
    t: 0,
    ready: false,
    async init() {
      this.cv = document.getElementById('decor');
      this.ctx = this.cv.getContext('2d');
      await Promise.all(['seaweed-tall', 'seaweed-short', 'coral-pink', 'coral-tube', 'rocks', 'shell', 'starfish', 'sand', 'bubble-sm', 'bubble-md', 'bubble-lg'].map(load));
      this.resize();
      G.bus.on('resize', () => this.resize());
      for (let i = 0; i < 80; i++) this.dust.push(this._mkDust(true));
      for (let i = 0; i < 14; i++) this._spawnBubble(true);
      this._spawnSchool(true);
      this.nextSchool = 9;
      this.nextBubble = 0;
      this.ready = true;
    },
    resize() {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      this.dpr = dpr;
      this.W = window.innerWidth; this.H = window.innerHeight;
      this.cv.width = Math.round(this.W * dpr); this.cv.height = Math.round(this.H * dpr);
      /* stage px → css px */
      this.k = Math.max(0.35, G.Stage.scale);
    },
    _mkDust(anywhere) {
      return { x: Math.random() * this.W, y: anywhere ? Math.random() * this.H : this.H + 10, r: G.rand(0.8, 2.6), a: G.rand(0.12, 0.45), vx: G.rand(-6, 6), vy: G.rand(-10, -3), ph: Math.random() * 6.28 };
    },
    _spawnBubble(anywhere, x0, y0, small) {
      const k = this.k;
      const r = (small ? G.rand(5, 11) : G.rand(7, 26)) * k * 1.25;
      const x = x0 != null ? x0 : (Math.random() < 0.55 ? (Math.random() < 0.5 ? G.rand(0, this.W * 0.2) : G.rand(this.W * 0.8, this.W)) : G.rand(0, this.W));
      this.bubbles.push({
        x, bx: x, y: y0 != null ? y0 : (anywhere ? G.rand(this.H * 0.2, this.H) : this.H + r * 2),
        r, vy: G.rand(55, 120) * k * (r < 10 * k ? 0.8 : 1.1), wob: G.rand(4, 14) * k, wf: G.rand(1.2, 2.8), ph: Math.random() * 6.28,
        front: Math.random() < 0.35, a: 0
      });
    },
    _spawnSchool(first) {
      const k = this.k;
      const dir = Math.random() < 0.5 ? 1 : -1;
      const n = G.randInt(4, 8);
      const y = G.rand(this.H * 0.22, this.H * 0.62);
      const size = G.rand(14, 24) * k;
      const sp = G.rand(26, 46) * k;
      const x0 = first ? G.rand(this.W * 0.1, this.W * 0.5) : (dir > 0 ? -120 * k : this.W + 120 * k);
      for (let i = 0; i < n; i++) {
        this.fish.push({ x: x0 - dir * G.rand(0, 160) * k, y: y + G.rand(-50, 50) * k, s: size * G.rand(0.8, 1.15), dir, sp: sp * G.rand(0.9, 1.1), ph: Math.random() * 6.28, a: G.rand(0.16, 0.28) });
      }
    },
    burstBubbles(xStage, yStage, n) {
      const c = G.Stage.toClient(xStage, yStage);
      for (let i = 0; i < (n || 8); i++) this._spawnBubble(false, c.x + G.rand(-30, 30) * this.k, c.y + G.rand(-10, 10) * this.k, true);
    },

    /* sprite with horizontal-slice bending: anchor = bottom-centre */
    _sway(img, x, y, w, h, amp, ph, sp) {
      if (!img) return;
      const c = this.ctx, n = 22, sh = img.height / n, dh = h / n, t = this.t;
      for (let i = 0; i < n; i++) {
        const k = 1 - (i + 0.5) / n;
        const off = amp * k * k * Math.sin(t * sp + ph + k * 1.9) + amp * 0.25 * k * Math.sin(t * sp * 2.1 + ph * 1.7);
        c.drawImage(img, 0, i * sh, img.width, sh, x - w / 2 + off, y - h + i * dh, w, dh + 0.7);
      }
    },
    _rot(img, x, y, w, h, ang, flip) {
      if (!img) return;
      const c = this.ctx;
      c.save(); c.translate(x, y); c.rotate(ang); if (flip) c.scale(-1, 1);
      c.drawImage(img, -w / 2, -h, w, h);
      c.restore();
    },
    _clusters() {
      const W = this.W, H = this.H;
      const s = this.k * G.lerp(1.08, 0.82, this.mode);
      const t = this.t;
      const dy = G.lerp(0, 26, this.mode) * this.k;
      const I = IMG;
      const sz = (img, f) => [img.width * f * s, img.height * f * s];
      let w, h;
      /* ---- left ---- */
      [w, h] = sz(I['seaweed-tall'], 1.35); this._sway(I['seaweed-tall'], 250 * s, H + 10 * s + dy, w, h, 14 * s, 0.4, 1.0);
      [w, h] = sz(I['coral-pink'], 1.25); this._rot(I['coral-pink'], 95 * s, H - 70 * s + dy, w, h, 0.03 * Math.sin(t * 0.9));
      [w, h] = sz(I.rocks, 1.25); this._rot(I.rocks, 110 * s, H + 22 * s + dy, w, h, 0);
      [w, h] = sz(I['seaweed-short'], 1.05); this._sway(I['seaweed-short'], 330 * s, H + 14 * s + dy, w, h, 9 * s, 2.1, 1.3);
      /* the shell with its pearl glint (not in the lesson) */
      const shA = 1 - this.calm;
      if (shA > 0) {
        this.ctx.globalAlpha = shA;
        [w, h] = sz(I.shell, 0.95); this._rot(I.shell, 175 * s, H + 4 * s + dy, w, h, 0);
        this.ctx.globalAlpha = 1;
        const gl = Math.max(0, Math.sin(t * 1.3) - 0.85) / 0.15;
        if (gl > 0 && I.shell) this._glint(175 * s + 2 * s, H - 52 * s + dy, 26 * s * gl, shA);
      }
      [w, h] = sz(I['seaweed-short'], 0.85); this._sway(I['seaweed-short'], 20 * s, H + 10 * s + dy, w, h, 8 * s, 4.0, 1.15);
      /* ---- right ---- */
      [w, h] = sz(I['seaweed-tall'], 1.5); this._sway(I['seaweed-tall'], W - 60 * s, H + 12 * s + dy, w, h, 16 * s, 1.3, 0.9);
      [w, h] = sz(I['coral-tube'], 1.25); this._rot(I['coral-tube'], W - 245 * s, H - 64 * s + dy, w, h, 0.025 * Math.sin(t * 0.8 + 1));
      [w, h] = sz(I.rocks, 1.4); this._rot(I.rocks, W - 150 * s, H + 26 * s + dy, w, h, 0, true);
      [w, h] = sz(I['seaweed-short'], 1.0); this._sway(I['seaweed-short'], W - 380 * s, H + 14 * s + dy, w, h, 9 * s, 3.3, 1.25);
      [w, h] = sz(I.starfish, 0.72); this._rot(I.starfish, W - 120 * s, H - 8 * s + dy, w, h, 0.12 + 0.05 * Math.sin(t * 0.7));
    },
    _glint(x, y, r, a) {
      const c = this.ctx;
      c.save(); c.translate(x, y); c.globalAlpha = 0.9 * (a == null ? 1 : a); c.fillStyle = '#fff';
      c.beginPath();
      for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4, rr = i % 2 ? r * 0.18 : r; c.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); }
      c.closePath(); c.fill(); c.restore();
    },
    _drawBubble(b) {
      const c = this.ctx;
      const img = b.r > 17 * this.k ? IMG['bubble-lg'] : b.r > 9 * this.k ? IMG['bubble-md'] : IMG['bubble-sm'];
      if (!img) return;
      c.globalAlpha = b.a * (1 - this.calm);
      const d = b.r * 2;
      c.drawImage(img, b.x - b.r, b.y - b.r, d, d);
      c.globalAlpha = 1;
    },
    update(dt) {
      if (!this.ready) return;
      this.t += dt;
      const W = this.W, H = this.H, k = this.k;
      /* the lesson stills the sea: nothing new comes, and what is there fades out */
      const still = screen() === 'game';
      this.calm = still ? Math.min(1, this.calm + dt / CALM_FADE) : Math.max(0, this.calm - dt / CALM_FADE);
      if (still) {
        if (this.calm >= 1 && (this.bubbles.length || this.fish.length || this.pops.length)) { this.bubbles = []; this.fish = []; this.pops = []; }
      } else if (this.calm > 0 && !this.bubbles.length && !this.fish.length) {
        /* back from the lesson: the sea fills again as it fades in */
        for (let i = 0; i < 14; i++) this._spawnBubble(true);
        this._spawnSchool(true);
        this.nextSchool = G.rand(9, 14);
      }
      /* bubbles */
      this.nextBubble -= dt;
      if (this.nextBubble <= 0 && !still) {
        if (Math.random() < 0.22) { const x = G.rand(0, W); for (let i = 0; i < G.randInt(5, 9); i++) this._spawnBubble(false, x + G.rand(-4, 4), H + 20 + i * 26 * k, true); }
        else this._spawnBubble(false);
        this.nextBubble = G.rand(0.18, 0.55);
      }
      for (let i = this.bubbles.length - 1; i >= 0; i--) {
        const b = this.bubbles[i];
        b.y -= b.vy * dt; b.ph += b.wf * dt;
        b.x = b.bx + Math.sin(b.ph) * b.wob;
        const top = H * 0.04;
        b.a = Math.min(1, b.a + dt * 2) * G.clamp((b.y - top) / (H * 0.12), 0, 1) * 0.85;
        if (b.y < top) { this.pops.push({ x: b.x, y: b.y, r: b.r, t: 0 }); this.bubbles.splice(i, 1); }
      }
      for (let i = this.pops.length - 1; i >= 0; i--) { this.pops[i].t += dt; if (this.pops[i].t > 0.3) this.pops.splice(i, 1); }
      /* fish */
      this.nextSchool -= dt;
      if (this.nextSchool <= 0 && !still) { this._spawnSchool(false); this.nextSchool = G.rand(14, 24); }
      for (let i = this.fish.length - 1; i >= 0; i--) {
        const f = this.fish[i];
        f.x += f.dir * f.sp * dt; f.ph += dt * 7;
        f.y += Math.sin(this.t * 0.6 + f.ph * 0.05) * 4 * k * dt;
        if ((f.dir > 0 && f.x > W + 200 * k) || (f.dir < 0 && f.x < -200 * k)) this.fish.splice(i, 1);
      }
      /* plankton */
      this.dust.forEach((d, i) => {
        d.x += d.vx * dt * k; d.y += d.vy * dt * k; d.ph += dt;
        if (d.y < -10 || d.x < -10 || d.x > W + 10) this.dust[i] = this._mkDust(false);
      });
    },
    draw() {
      if (!this.ready) return;
      const c = this.ctx, dpr = this.dpr;
      c.setTransform(dpr, 0, 0, dpr, 0, 0);
      c.clearRect(0, 0, this.W, this.H);
      const live = 1 - this.calm;
      /* distant fish */
      c.fillStyle = '#04427f';
      this.fish.forEach((f) => {
        c.save(); c.globalAlpha = f.a * live; c.translate(f.x, f.y); c.scale(f.dir, 1);
        const s = f.s, wig = Math.sin(f.ph) * 0.35;
        c.beginPath(); c.ellipse(0, 0, s, s * 0.42, 0, 0, Math.PI * 2); c.fill();
        c.beginPath(); c.moveTo(-s * 0.8, 0); c.lineTo(-s * 1.55, -s * (0.45 + wig * 0.3)); c.lineTo(-s * 1.45, s * (0.45 - wig * 0.3)); c.closePath(); c.fill();
        c.restore();
      });
      /* plankton */
      if (live > 0) this.dust.forEach((d) => {
        c.globalAlpha = d.a * (0.6 + 0.4 * Math.sin(d.ph * 2.3)) * live;
        c.fillStyle = '#e8fdff';
        c.beginPath(); c.arc(d.x, d.y, d.r, 0, 6.283); c.fill();
      });
      c.globalAlpha = 1;
      this.bubbles.forEach((b) => { if (!b.front) this._drawBubble(b); });
      this._clusters();
      this.bubbles.forEach((b) => { if (b.front) this._drawBubble(b); });
      /* pops */
      this.pops.forEach((p) => {
        const q = p.t / 0.3;
        c.globalAlpha = (1 - q) * 0.8 * live; c.strokeStyle = '#ffffff'; c.lineWidth = 2;
        c.beginPath(); c.arc(p.x, p.y, p.r * (1 + q * 1.2), 0, 6.283); c.stroke();
      });
      c.globalAlpha = 1;
    }
  });

  /* one loop for the whole ocean */
  G.OceanLoop = {
    start() {
      let last = performance.now();
      const tick = (now) => {
        const dt = Math.min(0.05, (now - last) / 1000); last = now;
        if (!document.hidden) {
          Ocean.draw(now / 1000);
          Decor.update(dt);
          Decor.draw();
        }
        requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    },
    setMode(m, dur) {
      if (window.gsap) {
        gsap.to(Ocean, { mode: m, duration: dur == null ? 1.6 : dur, ease: 'power2.inOut', overwrite: true });
        gsap.to(Decor, { mode: m, duration: dur == null ? 1.6 : dur, ease: 'power2.inOut', overwrite: true });
      } else { Ocean.mode = m; Decor.mode = m; }
    }
  };
})();
