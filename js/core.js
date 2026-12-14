/* core.js — namespace, utilities, stage fit, Flow (scene clock), Motion, pacing, words. */
(function () {
  'use strict';
  const G = (window.G = window.G || {});
  const qs = new URLSearchParams(location.search);
  const reduced = !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches) || qs.has('reduced');

  G.opts = {
    dev: qs.has('dev'),
    auto: qs.get('auto'),            // null | '1' (answer right) | 'wrong' (one wrong try, then right)
    speed: Math.max(0.25, Math.min(30, parseFloat(qs.get('speed') || '1') || 1)),
    mute: qs.has('mute'),
    scene: qs.get('scene'),
    reduced: reduced,
    skipStart: qs.has('go')
  };

  /* ---------- small utilities ---------- */
  G.clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  G.lerp = (a, b, t) => a + (b - a) * t;
  G.rand = (a, b) => a + Math.random() * (b - a);
  G.randInt = (a, b) => Math.floor(a + Math.random() * (b - a + 1));
  G.pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
  G.shuffle = (arr) => {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); const t = a[i]; a[i] = a[j]; a[j] = t; }
    return a;
  };
  G.$ = (s, r) => (r || document).querySelector(s);
  G.$$ = (s, r) => Array.from((r || document).querySelectorAll(s));

  /* h('div', 'a b', parent, html) */
  G.h = function (tag, cls, parent, html) {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (html != null) e.innerHTML = html;
    if (parent) parent.appendChild(e);
    return e;
  };
  const SVGNS = 'http://www.w3.org/2000/svg';
  G.SVGNS = SVGNS;
  G.s = function (tag, attrs, parent) {
    const e = document.createElementNS(SVGNS, tag);
    if (attrs) for (const k in attrs) { if (attrs[k] != null) e.setAttribute(k, attrs[k]); }
    if (parent) parent.appendChild(e);
    return e;
  };
  /* outlined display text: glyph copy behind, stroked (see .ol in css) */
  G.olText = function (el, text) {
    el.textContent = text;
    el.setAttribute('data-t', text);
    el.classList.add('ol');
    return el;
  };
  let _uid = 0;
  G.uid = (p) => (p || 'u') + (++_uid);

  /* ---------- tiny event bus ---------- */
  const handlers = {};
  G.bus = {
    on(n, f) { (handlers[n] = handlers[n] || []).push(f); },
    off(n, f) { const a = handlers[n]; if (a) { const i = a.indexOf(f); if (i >= 0) a.splice(i, 1); } },
    emit(n, d) { (handlers[n] || []).slice().forEach((f) => { try { f(d); } catch (e) { console.error(e); } }); }
  };

  /* ---------- words ---------- */
  G.T = function (key) {
    const s = window.LOCALE && window.LOCALE.en && window.LOCALE.en[key];
    if (s == null) { console.warn('[i18n] missing key', key); return key; }
    return s;
  };

  /* Split a line into pieces: at . ! ? and at clause commas (", and/but/so/or …"),
     each piece capitalised, never splitting a short tail or a sum. */
  const alphaWords = (s) => (s.match(/[A-Za-z’']+/g) || []).filter((w) => w.length > 1 || /[aI]/.test(w)).length;
  function splitClauses(p) {
    const re = /,\s+(?=(?:and|but|so|or)\b)/g;
    const pieces = [];
    let last = 0, m;
    while ((m = re.exec(p))) { pieces.push(p.slice(last, m.index + 1)); last = m.index + m[0].length; }
    pieces.push(p.slice(last));
    if (pieces.length === 1) return [p];
    const out = [];
    for (const piece of pieces) {
      if (out.length && (alphaWords(piece) < 3 || alphaWords(out[out.length - 1]) < 3)) out[out.length - 1] += ' ' + piece;
      else out.push(piece);
    }
    return out;
  }
  const cap = (s) => s.replace(/^([^A-Za-z0-9]*)([a-z])/, (m, a, b) => a + b.toUpperCase());
  G.sentencesOf = function (text) {
    const raw = text.match(/[^.!?]+(?:[.!?]+|$)/g) || [text];
    const out = [];
    raw.forEach((p) => { p = p.trim(); if (p) splitClauses(p).forEach((q) => out.push(cap(q.trim()))); });
    return out;
  };

  /* ---------- speech text ---------- */
  const ORD = { 2: ['half', 'halves'], 3: ['third', 'thirds'], 4: ['fourth', 'fourths'], 5: ['fifth', 'fifths'], 6: ['sixth', 'sixths'],
    7: ['seventh', 'sevenths'], 8: ['eighth', 'eighths'], 9: ['ninth', 'ninths'], 10: ['tenth', 'tenths'], 11: ['eleventh', 'elevenths'], 12: ['twelfth', 'twelfths'] };
  G.fracWords = function (n, d) {
    n = +n; d = +d;
    const o = ORD[d];
    if (!o) return n + ' over ' + d;
    return n + ' ' + (n === 1 ? o[0] : o[1]);
  };
  const FRAC_RE = /^([^0-9]*)(\d+)[⁄/](\d+)(.*)$/;
  G.FRAC_RE = FRAC_RE;
  /* speech for one displayed word */
  G.speechWord = function (w) {
    const m = w.match(FRAC_RE);
    if (m) return m[1] + G.fracWords(m[2], m[3]) + m[4];
    if (w === '+') return 'plus';
    if (w === '−' || w === '-') return 'minus';
    if (w === '=') return 'equals';
    if (w === '→') return 'means';
    if (w === '·') return ',';
    return w.replace(/’/g, "'");
  };
  /* Said, not shown. In a line, {4⁄11} is spoken ("four elevenths") but not written in the
     bubble; {4⁄11|this much} is spoken as 4⁄11 and written as "this much". The board shows
     the number instead, on that word. A braced token counts as one word (beats, timings). */
  G.wordsOf = (piece) => piece.match(/[^\s{]*\{[^}]*\}\S*|\S+/g) || [];
  G.splitWord = function (tok) {
    const m = tok.match(/^([^{]*)\{([^}|]*)(?:\|([^}]*))?\}(.*)$/);
    if (!m) return { said: tok, shown: tok };
    return { said: m[1] + m[2] + m[4], shown: (m[1] + (m[3] || '') + m[4]).trim() };
  };
  /* the whole line as heard (braces gone, the said side kept) */
  G.saidText = (text) => text.replace(/\{([^}|]*)(?:\|[^}]*)?\}/g, '$1');
  /* normalise for phrase matching */
  G.norm = (s) => s.toLowerCase().replace(/⁄/g, '/').replace(/[−–]/g, '-').replace(/[’']/g, '').replace(/[.,!?:;]/g, '').replace(/\s+/g, ' ').trim();

  /* ---------- stage fit ---------- */
  const Stage = (G.Stage = {
    W: 1920, H: 1080, scale: 1, ox: 0, oy: 0, el: null,
    init() {
      this.el = document.getElementById('stage');
      this.fit();
      window.addEventListener('resize', () => this.fit());
      window.addEventListener('orientationchange', () => setTimeout(() => this.fit(), 200));
    },
    fit() {
      const vw = window.innerWidth, vh = window.innerHeight;
      const s = Math.min(vw / this.W, vh / this.H);
      this.scale = s;
      this.ox = (vw - this.W * s) / 2;
      this.oy = (vh - this.H * s) / 2;
      this.el.style.transform = 'translate(' + this.ox + 'px,' + this.oy + 'px) scale(' + s + ')';
      G.bus.emit('resize', { vw, vh, s });
    },
    toStage(cx, cy) { return { x: (cx - this.ox) / this.scale, y: (cy - this.oy) / this.scale }; },
    toClient(x, y) { return { x: this.ox + x * this.scale, y: this.oy + y * this.scale }; },
    /* bounding box of an element in stage px */
    box(el) {
      const r = el.getBoundingClientRect();
      const a = this.toStage(r.left, r.top), b = this.toStage(r.right, r.bottom);
      return { x: a.x, y: a.y, w: b.x - a.x, h: b.y - a.y, cx: (a.x + b.x) / 2, cy: (a.y + b.y) / 2 };
    }
  });

  /* ---------- Flow: the scene clock. Every beat awaits through here. ---------- */
  const CANCEL = (G.CANCEL = { cancelled: true, toString() { return 'CANCEL'; } });
  G.isCancel = (e) => e === CANCEL;
  const Flow = (G.Flow = {
    gen: 0,
    speed: G.opts.speed,
    pending: new Set(),
    _hold(rec) { this.pending.add(rec); return rec; },
    _done(rec) { this.pending.delete(rec); },
    wait(ms) {
      const gen = this.gen;
      return new Promise((res, rej) => {
        const rec = this._hold({ rej });
        rec.t = setTimeout(() => { this._done(rec); gen === this.gen ? res() : rej(CANCEL); }, Math.max(0, ms / this.speed));
      });
    },
    /* wait for a gsap tween / timeline */
    anim(tw) {
      const gen = this.gen;
      if (!tw) return Promise.resolve();
      return new Promise((res, rej) => {
        const rec = this._hold({ rej });
        tw.then(() => { this._done(rec); gen === this.gen ? res() : rej(CANCEL); });
      });
    },
    /* wait for any promise, cancellable */
    until(p) {
      const gen = this.gen;
      return new Promise((res, rej) => {
        const rec = this._hold({ rej });
        Promise.resolve(p).then((v) => { this._done(rec); gen === this.gen ? res(v) : rej(CANCEL); },
          (e) => { this._done(rec); rej(e); });
      });
    },
    /* wait for a DOM event */
    once(target, type, filter) {
      const gen = this.gen;
      return new Promise((res, rej) => {
        const rec = this._hold({ rej });
        const fn = (e) => {
          if (filter && !filter(e)) return;
          target.removeEventListener(type, fn);
          this._done(rec);
          gen === this.gen ? res(e) : rej(CANCEL);
        };
        rec.off = () => target.removeEventListener(type, fn);
        target.addEventListener(type, fn);
      });
    },
    check(gen) { if (gen !== this.gen) throw CANCEL; },
    cancel() {
      this.gen++;
      const recs = Array.from(this.pending);
      this.pending.clear();
      recs.forEach((r) => { if (r.t) clearTimeout(r.t); if (r.off) r.off(); try { r.rej(CANCEL); } catch (e) { /* noop */ } });
    }
  });

  /* ---------- Motion ---------- */
  G.M = {
    FAST: 0.15, NORMAL: 0.25, SLOW: 0.4, REVEAL: 0.6,
    dur(d) { return G.opts.reduced ? Math.min(d, 0.01) : d; },
    gap(ms) { return G.opts.reduced ? Math.min(ms, 60) : ms; }
  };
  /* pacing holds (ms). TURN: the finished board, held after a right answer before the page turns
     by itself. PEEK: a memory-game pair that doesn't match stays face up this long. */
  G.P = { SHORT: 280, BEAT: 560, LOOK: 1400, TURN: 1300, AUTO_TURN: 2500, NUDGE: 5200, PEEK: 950 };

  /* auto-play helper (testing): a delay that scales with speed */
  G.autoDelay = (ms) => new Promise((r) => setTimeout(r, (ms || 700) / Flow.speed));
})();
