/* main.js — boot, the start screen, the scene runner, the end screen, toggles and the dev bar. */
(function () {
  'use strict';
  const G = window.G, T = G.T, M = G.M, Flow = G.Flow, K = G.K, UI = G.UI, HUD = G.HUD;
  const $ = (id) => document.getElementById(id);

  /* sections in lesson order: how many pearls each holds */
  const SECTIONS = {
    warmup: { pearls: 5, intro: false },   // no section flourish: the game opens straight into w1
    addW: { pearls: 0 },
    addP: { pearls: 4 },
    subW: { pearls: 0 },
    subP: { pearls: 5 },
    wrap: { pearls: 0 }
  };
  const TOTAL_PEARLS = Object.keys(SECTIONS).reduce((s, k) => s + SECTIONS[k].pearls, 0);

  const state = { screen: 'boot', run: 0, idx: -1, sec: null, starting: false };
  const loops = [];                                   // endless start/end-screen tweens
  const endless = (tw) => { tw.__motionEndless = true; loops.push(tw); return tw; };
  const killLoops = () => { loops.splice(0).forEach((t) => t.kill()); clearTimeout(state.fishT); };

  /* ============================================================
     Two-layer display titles: a stroked outline layer behind a fill layer,
     split into letters so they can bounce in (and wave) together.
     ============================================================ */
  function titleLayers(host, words) {
    const ol = G.h('div', 'lay ol-lay', host), fill = G.h('div', 'lay fill-lay', host);
    ol.setAttribute('aria-hidden', 'true'); fill.setAttribute('aria-hidden', 'true');
    const pairs = [];
    words.forEach((w) => {
      const cls = 'wd' + (w.small ? ' small' : '');
      const a = G.h('span', cls, ol), b = G.h('span', cls, fill);
      Array.from(w.t).forEach((ch) => {
        const sp = ch === ' ';
        const ca = G.h('span', 'ch' + (sp ? ' sp' : ''), a), cb = G.h('span', 'ch' + (sp ? ' sp' : ''), b);
        ca.textContent = cb.textContent = sp ? ' ' : ch;
        if (!sp) pairs.push([ca, cb]);
      });
    });
    return pairs;
  }
  const words = (s) => s.split(/\s+/).filter(Boolean).map((t) => ({ t }));
  const playIcon = '<svg viewBox="0 0 40 40" aria-hidden="true"><path d="M12 7l22 13-22 13z"/></svg>';

  /* a letter wave that runs across a title every few seconds */
  function letterWave(pairs, delay, gap) {
    const tl = gsap.timeline({ repeat: -1, repeatDelay: gap || 3.2, delay: delay || 0 });
    pairs.forEach((p, i) => {
      tl.to(p, { y: -16, scale: 1.08, duration: 0.18, ease: 'power2.out' }, i * 0.045)
        .to(p, { y: 0, scale: 1, duration: 0.42, ease: 'bounce.out' }, i * 0.045 + 0.18);
    });
    return endless(tl);
  }

  /* ============================================================
     START SCREEN
     ============================================================ */
  const S = {};
  function buildStart() {
    const root = $('start');
    root.innerHTML = '';
    /* the title panel is one piece of art: frame, shell, seaweed, ribbon and lettering */
    const sign = (S.sign = G.h('h1', 's-sign', root));
    const panel = G.h('img', 'panel', sign);
    panel.src = 'assets/img/title-panel.png';
    panel.alt = T('appTitle');

    const btn = (S.btn = G.h('button', 's-btn', root));
    btn.type = 'button';
    btn.setAttribute('aria-label', T('start'));
    /* a round play button: the orange disc art, a sweeping shine clipped to the disc, a pulse ring */
    btn.innerHTML = '<span class="ring"></span>' +
      '<img class="disc" src="assets/img/btn-play-orange.png" alt="">' +
      '<span class="face"><span class="shine"></span></span>';

    /* floating bubbles, placed as in the mockup */
    const B = [['md', 190, 150, 50], ['sm', 150, 236, 30], ['sm', 214, 276, 22], ['lg', 1790, 236, 72], ['sm', 1742, 330, 32],
      ['md', 1474, 498, 46], ['md', 468, 462, 44], ['sm', 1602, 706, 30], ['sm', 352, 640, 26]];
    S.bubs = B.map(([k, x, y, s]) => {
      const im = G.h('img', 's-bub', root);
      im.src = 'assets/img/bubble-' + k + '.png'; im.alt = '';
      Object.assign(im.style, { left: x - s / 2 + 'px', top: y - s / 2 + 'px', width: s + 'px', height: s + 'px' });
      return im;
    });

    gsap.set([sign, btn].concat(S.bubs), { autoAlpha: 0 });
    btn.addEventListener('click', onStart);
  }

  async function introStart() {
    state.screen = 'start';
    HUD.dock(false);
    G.Audio.startMusic('start');          // the title tune; it begins with the first touch
    const { sign, btn, bubs } = S;
    gsap.set(sign, { autoAlpha: 1, y: -820, rotation: -5 });
    gsap.set(btn, { autoAlpha: 0, scale: 0 });
    gsap.set(bubs, { autoAlpha: 0, y: 160, scale: 0.3 });

    G.Mascot.swimTo('offL', { instant: true });
    const tl = gsap.timeline();
    tl.to(sign, { y: 0, duration: M.dur(1.0), ease: 'back.out(1.25)' }, 0.1)
      .to(sign, { rotation: 0, duration: M.dur(1.6), ease: 'elastic.out(1, 0.45)' }, 0.25)
      .add(() => G.Mascot.swimTo('start', { dur: 1.6 }).then(() => { G.FishActs.hello(); setTimeout(() => G.Mascot.setMood('idle'), 1400); }).catch(() => {}), 0.35)
      .to(btn, { autoAlpha: 1, scale: 1, duration: M.dur(1.0), ease: 'elastic.out(1, 0.5)' }, 1.3)
      .to(bubs, { autoAlpha: 1, y: 0, scale: 1, duration: M.dur(1.2), ease: 'power2.out', stagger: 0.07 }, 0.9);
    await tl;
    if (state.screen === 'start' && !state.starting) startIdle();
  }

  function startIdle() {
    const { sign, btn, bubs } = S;
    if (G.opts.reduced) return;
    endless(gsap.to(sign, { y: -12, duration: 2.6, ease: 'sine.inOut', yoyo: true, repeat: -1 }));
    endless(gsap.fromTo(sign, { rotation: -0.7 }, { rotation: 0.7, duration: 3.4, ease: 'sine.inOut', yoyo: true, repeat: -1 }));
    endless(gsap.to(btn, { scale: 1.06, duration: 0.85, ease: 'sine.inOut', yoyo: true, repeat: -1 }));
    const shine = btn.querySelector('.shine'), ring = btn.querySelector('.ring');
    endless(gsap.timeline({ repeat: -1, repeatDelay: 1.6 }).fromTo(shine, { x: 0 }, { x: 440, duration: 0.9, ease: 'power2.inOut' }));
    endless(gsap.timeline({ repeat: -1, repeatDelay: 0.5 }).fromTo(ring, { scale: 1, opacity: 0.9 }, { scale: 1.5, opacity: 0, duration: 1.2, ease: 'power2.out' }));
    bubs.forEach((b, i) => {
      endless(gsap.to(b, { y: -G.rand(14, 26), duration: G.rand(1.8, 3), ease: 'sine.inOut', yoyo: true, repeat: -1, delay: i * 0.17 }));
      endless(gsap.to(b, { x: G.rand(-8, 8), duration: G.rand(2.2, 3.4), ease: 'sine.inOut', yoyo: true, repeat: -1 }));
    });
    /* the fish plays while it waits */
    const play = () => {
      if (state.screen !== 'start' || state.starting) return;
      const r = Math.random();
      const at = { x: G.Mascot.headBox().x };
      if (r < 0.34) { G.Mascot.hop(); G.Audio.blub(at); }
      else if (r < 0.6) { G.Mascot.wiggle(); G.Audio.swim(at); }
      else { G.Mascot.lookAtEl(btn); setTimeout(() => G.Mascot.lookAt(null), 1600); }
      state.fishT = setTimeout(play, G.rand(3800, 6500));
    };
    state.fishT = setTimeout(play, 2600);
  }

  /* speech engines want a gesture first: say nothing, quietly */
  function unlockSpeech() {
    try {
      const s = window.speechSynthesis;
      if (!s) return;
      const u = new SpeechSynthesisUtterance(' ');
      u.volume = 0;
      s.speak(u);
    } catch (e) { /* noop */ }
  }

  async function onStart() {
    if (state.starting || state.screen !== 'start') return;
    state.starting = true;
    G.Audio.unlock();
    unlockSpeech();
    G.Audio.startPress();
    G.bus.emit('touch');
    const btn = S.btn;
    btn.disabled = true;
    killLoops();
    const c = UI.center(btn);
    G.Decor.burstBubbles(c.x, c.y, 26);
    G.Fx.burst(c.x, c.y, { n: 18, spread: 260 });
    G.Mascot.lookAt(null);
    G.Mascot.spin();
    await gsap.timeline()
      .to(btn, { scale: 0.88, duration: 0.09, ease: 'power2.in' })
      .to(btn, { scale: 1.14, duration: 0.22, ease: 'back.out(3)' })
      .to(btn.querySelector('.ring'), { opacity: 0, duration: 0.15 }, 0);
    const my = state.run;
    await G.Fx.curtain();
    if (state.screen !== 'start' || my !== state.run) return;   // a jump took over meanwhile
    $('start').hidden = true;
    if (G.Intro && G.Intro.enabled()) {
      /* the opening film plays as the curtain rises off it, then hands over to the lesson */
      state.screen = 'intro';
      await G.Intro.play({ onHandover: (fromFilm) => { if (state.screen === 'intro' && my === state.run) enterGame(firstIndex(), { fromIntro: fromFilm }); } });
      return;
    }
    await enterGame(firstIndex());
  }

  /* ============================================================
     GAME
     ============================================================ */
  function firstIndex() {
    const i = G.opts.scene ? G.Scenes.findIndex((s) => s.id === G.opts.scene) : 0;
    return i < 0 ? 0 : i;
  }

  async function enterGame(i, o) {
    killLoops();
    const my = state.run;
    state.screen = 'game';
    $('game').hidden = false;
    $('end').hidden = true;
    G.OceanLoop.setMode(1, 0);
    G.Audio.startMusic('lesson');         // cross-fades from the title, film or end music
    gsap.set(G.Mascot.el, { autoAlpha: 1 });
    if (!(o && o.fromIntro)) {            // from the film, the fish swims on from where the film left it
      G.Mascot.setMood('idle');
      G.Mascot.swimTo({ x: -240, y: G.Mascot.SLOTS.hud.y, s: G.Mascot.SLOTS.hud.s }, { instant: true });
    }
    state.idx = i;                        // Back/Next count from here while the HUD comes in
    navMark();
    state.sec = null;
    G.Typer.clear();
    gsap.delayedCall(0.15, () => G.Mascot.swimTo('hud', { dur: 1.1 }).catch(() => {}));
    await HUD.enter();
    if (my === state.run) runFrom(i);
  }

  async function runFrom(i) {
    const my = ++state.run;
    for (; i < G.Scenes.length; i++) {
      if (my !== state.run) return;
      const sc = G.Scenes[i];
      state.idx = i;
      devMark();
      navMark();
      try {
        if (sc.sec !== state.sec) {
          const sec = SECTIONS[sc.sec] || { pearls: 0 };
          state.sec = sc.sec;
          G.Typer.clear();
          if (UI.board.children.length) await K.wipeBoard();
          HUD.pearls(sec.pearls, sc.pearl || 0);
          if (sec.intro !== false) await K.sectionIntro();
        }
        await sc.run();
      } catch (e) {
        if (G.isCancel(e) || my !== state.run) return;
        console.error('[scene ' + sc.id + ']', e);
        try { K.clearBoard(); } catch (e2) { /* noop */ }
      }
    }
    if (my === state.run) showEnd().catch((e) => { if (!G.isCancel(e)) console.error(e); });
  }

  /* stop whatever is running, everywhere */
  function halt() {
    state.run++;
    if (G.Intro) G.Intro.stop();
    Flow.cancel();
    K.token++;
    K.speaking = false;
    G.Voice.stop();
    HUD.speaker.classList.remove('is-speaking');
    G.Audio.duckFor(false);
    G.Mascot.setMood('idle');
    G.Pour.hideStream();
    document.querySelectorAll('.btn-next, .sec-banner, #stage > .pearl, .think').forEach((e) => e.remove());
    if (UI.Hand.el) gsap.set([UI.Hand.el, UI.Hand.ringEl], { autoAlpha: 0 });
    K.clearBoard();
    G.Typer.clear();
    G.bus.emit('halt');                   // the fish's acts, the shell and the critters stop too
  }

  /* dev bar, ?scene and Back/Next: open any scene directly.
     o.soft (Back/Next): the pearls refill in place instead of popping in */
  async function jump(i, o) {
    const soft = !!(o && o.soft);
    if (typeof i === 'string') i = G.Scenes.findIndex((s) => s.id === i);
    if (i < 0 || i >= G.Scenes.length) return;
    halt();
    killLoops();
    if (state.screen !== 'game') {
      gsap.set(G.Mascot.el, { autoAlpha: 1 });
      $('start').hidden = true;
      $('end').hidden = true;
      $('game').hidden = false;
      state.screen = 'game';
      G.OceanLoop.setMode(1, 0.6);
      G.Mascot.swimTo('hud', { dur: 0.8 }).catch(() => {});
      gsap.set(HUD.narr, { y: 0 });
      HUD.enter();
      G.Audio.startMusic('lesson');
    }
    const sc = G.Scenes[i], sec = SECTIONS[sc.sec];
    const sameRow = soft && state.sec === sc.sec && HUD.pearlN === sec.pearls;
    state.sec = sc.sec;
    if (sameRow) HUD.setPearls(sc.pearl || 0);
    else HUD.pearls(sec.pearls, sc.pearl || 0);
    runFrom(i);
  }

  /* straight to the end screen (Next on the last scene; the dev bar's "end") */
  function toEnd() {
    halt();
    killLoops();
    $('start').hidden = true;
    $('game').hidden = false;
    state.screen = 'game';
    G.OceanLoop.setMode(1, 0);
    showEnd().catch(() => {});
  }

  /* ============================================================
     END SCREEN
     ============================================================ */
  async function showEnd() {
    state.screen = 'end';
    state.idx = G.Scenes.length;
    devMark();
    await K.fresh();
    G.Typer.clear();
    const hudEls = [HUD.pearlBox, HUD.narr];
    HUD.dock(false);                      // music/sound go back up to the top corner
    await Flow.anim(gsap.to(hudEls, { autoAlpha: 0, y: -26, duration: M.dur(0.35), ease: 'power2.in', stagger: 0.05 }));
    gsap.set(hudEls, { y: 0 });

    const end = $('end');
    end.innerHTML = '';
    end.hidden = false;
    const sign = G.h('div', 'e-sign', end);
    const si = G.h('img', '', sign); si.src = 'assets/img/sign.png'; si.alt = '';
    const title = G.h('h1', 'e-title', end);
    title.setAttribute('aria-label', T('endTitle'));
    const tp = titleLayers(title, words(T('endTitle')));
    const sub = G.h('p', 'e-sub', end, T('endSub'));
    const pb = G.h('div', 'e-pearls', end);
    pb.setAttribute('aria-label', TOTAL_PEARLS + ' / ' + TOTAL_PEARLS);
    const pearls = [];
    for (let i = 0; i < TOTAL_PEARLS; i++) { const p = G.h('div', 'pearl', pb); G.h('div', 'fill', p); pearls.push(p); }
    const btn = G.h('button', 'pill-btn e-btn', end);
    btn.type = 'button';
    btn.setAttribute('aria-label', T('playAgain'));
    btn.innerHTML = '<span class="pill"><span class="shine"></span></span><span class="lbl"><span class="ol" data-t="' + T('playAgain') + '">' +
      T('playAgain') + '</span>' + playIcon + '</span>';

    gsap.set(sign, { y: -720, rotation: 4 });
    gsap.set(tp, { autoAlpha: 0, scale: 0.2, y: -40 });
    gsap.set(sub, { autoAlpha: 0, y: 26 });
    gsap.set(pearls, { scale: 0 });
    gsap.set(btn, { autoAlpha: 0, scale: 0 });

    /* "Well done!" is heard as the title lands (0.7 s in), the fish talking on its way over */
    const swim = G.Mascot.swimTo({ x: 1650, y: 600, s: 0.42, face: -1 }, { dur: 1.5 });
    swim.then(() => G.FishActs.face({ eyes: 'hearts' })).catch(() => {});                   // heart eyes
    Promise.all([swim, Flow.wait(700).then(() => speakKey('endTitle'))])
      .then(() => { G.FishActs.clearFace(); if (state.screen === 'end') G.FishActs.celebrate(); })
      .catch(() => {});
    G.EndFx.play(end);                    // a treasure chest on the sand, the diver badge stamped on the sign
    G.Audio.startMusic('end');            // the lesson music fades; the calypso waits for the fanfare
    G.Audio.whoosh(0.8, { from: 960, to: 960 });
    const tl = gsap.timeline();
    tl.to(sign, { y: 0, duration: M.dur(0.95), ease: 'back.out(1.3)' }, 0.1)
      .to(sign, { rotation: 0, duration: M.dur(1.4), ease: 'elastic.out(1, 0.45)' }, 0.25)
      .add(() => { G.Audio.fanfare(); G.Fx.confetti(); }, 0.7)
      .to(tp, { autoAlpha: 1, scale: 1, y: 0, duration: M.dur(0.5), ease: 'back.out(2.6)', stagger: 0.06 }, 0.7)
      .to(sub, { autoAlpha: 1, y: 0, duration: M.dur(0.5), ease: 'power2.out' }, 1.3)
      .to(pearls, { scale: 1, duration: M.dur(0.35), ease: 'back.out(2)', stagger: 0.05 }, 1.5);
    pearls.forEach((p, i) => tl.add(() => {
      gsap.fromTo(p.querySelector('.fill'), { scale: 0 }, { scale: 1, duration: M.dur(0.4), ease: 'back.out(2.2)' });
      if (i % 2 === 0) G.Audio.pearl(i >> 1, { el: p });   // each one a step higher
      const c = UI.center(p); G.Fx.burst(c.x, c.y, { n: 5, spread: 70, ring: false });
    }, 2.1 + i * 0.12));
    tl.to(btn, { autoAlpha: 1, scale: 1, duration: M.dur(0.9), ease: 'elastic.out(1, 0.5)' }, 2.3 + TOTAL_PEARLS * 0.12);
    await Flow.anim(tl);
    if (state.screen !== 'end') return;
    letterWave(tp, 0.3, 3.2);
    endless(gsap.to(btn, { scale: 1.05, duration: 0.85, ease: 'sine.inOut', yoyo: true, repeat: -1 }));
    endless(gsap.timeline({ repeat: -1, repeatDelay: 1.6 }).fromTo(btn.querySelector('.shine'), { x: 0 }, { x: 900, duration: 1.0, ease: 'power2.inOut' }));
    endless(gsap.to(sign, { y: -10, duration: 2.6, ease: 'sine.inOut', yoyo: true, repeat: -1 }));
    const nudge = UI.Hand.arm(() => btn, { delay: 6000 });
    try {
      await Flow.once(btn, 'click');
    } finally { nudge.stop(); }
    G.Audio.startPress();
    G.bus.emit('touch');
    await playAgain();
  }

  async function playAgain() {
    killLoops();
    const my = state.run;
    await G.Fx.curtain();
    if (my !== state.run) return;
    $('end').hidden = true;
    $('end').innerHTML = '';
    await enterGame(0);
  }

  /* a whole line, spoken without the narrator bubble (end screen); the fish talks along */
  function speakKey(key) {
    const h = G.Voice.hasClip(key) ? G.Voice.playClip(key) : G.Voice.speak(G.saidText(G.T(key)));
    G.Mascot.setMood('happyTalk');
    G.Audio.duckFor(true);                // the music steps back while the fish talks
    return h.done.then(() => { G.Audio.duckFor(false); G.Mascot.setMood('happy'); });
  }

  /* ============================================================
     Toggles, dev bar, loading
     ============================================================ */
  function initToggles() {
    const tm = $('tgl-music'), ts = $('tgl-sound');
    tm.setAttribute('aria-label', T('music'));
    ts.setAttribute('aria-label', T('sound'));
    const sync = () => {
      tm.setAttribute('aria-pressed', String(!!G.Audio.musicOn));
      ts.setAttribute('aria-pressed', String(!!G.Audio.sfxOn));
    };
    tm.addEventListener('click', () => {
      G.Audio.unlock();
      G.Audio.setMusic(!G.Audio.musicOn);
      if (G.Audio.musicOn) G.Audio.startMusic(state.screen === 'start' ? 'start' : state.screen === 'end' ? 'end' : state.screen === 'intro' ? 'intro' : 'lesson');
      G.Audio.tap(); sync(); bounce(tm);
    });
    ts.addEventListener('click', () => {
      G.Audio.unlock();
      const on = !G.Audio.sfxOn;
      if (!on) G.Voice.stop();
      G.Audio.setSfx(on);
      G.Audio.tap(); sync(); bounce(ts);
    });
    sync();
  }
  const bounce = (b) => gsap.fromTo(b, { scale: 0.8 }, { scale: 1, duration: 0.35, ease: 'back.out(3)', clearProps: 'transform' });

  /* Back / Next: step to the scene before or after this one. They sit beside music/sound in the
     lesson's top row (css: .tgl.nav); Back rests on the first scene, Next on the last opens the end screen. */
  function initNav() {
    const back = $('nav-back'), next = $('nav-next');
    back.setAttribute('aria-label', T('navBack'));
    next.setAttribute('aria-label', T('navNext'));
    back.addEventListener('click', () => step(-1, back));
    next.addEventListener('click', () => step(1, next));
    navMark();
  }
  function step(d, b) {
    if (state.screen !== 'game' || state.idx < 0) return;
    const i = state.idx + d;
    if (i < 0) return;
    G.Audio.unlock();
    G.Audio.tap({ el: b });
    bounce(b);
    if (i >= G.Scenes.length) toEnd();
    else jump(i, { soft: true });
  }
  function navMark() {
    const back = $('nav-back');
    if (back) back.disabled = state.idx <= 0;
  }

  function initDev() {
    if (!G.opts.dev) return;
    const bar = $('dev');
    bar.hidden = false;
    G.Scenes.forEach((sc, i) => {
      const b = G.h('button', '', bar, sc.id);
      b.type = 'button';
      b.addEventListener('click', () => jump(i));
    });
    const e = G.h('button', '', bar, 'end');
    e.type = 'button';
    e.addEventListener('click', toEnd);
  }
  function devMark() {
    if (!G.opts.dev) return;
    Array.from($('dev').children).forEach((b, i) => b.classList.toggle('cur', i === state.idx));
  }

  function preload(extra) {
    const imgs = ['title-panel', 'sign', 'banner', 'btn-play-orange', 'bubble-sm', 'bubble-md', 'bubble-lg', 'hand.webp'];
    const ps = imgs.map((n) => new Promise((r) => { const i = new Image(); i.onload = i.onerror = () => r(); i.src = 'assets/img/' + n + (n.includes('.') ? '' : '.png'); }));
    if (document.fonts && document.fonts.load) {
      ps.push(document.fonts.load('700 100px Fredoka').catch(() => {}));
      ps.push(document.fonts.load('600 40px Fredoka').catch(() => {}));
    }
    if (extra) ps.push(extra);
    return Promise.race([Promise.all(ps), new Promise((r) => setTimeout(r, 6000))]);
  }

  /* ============================================================
     Boot
     ============================================================ */
  async function boot() {
    G.Stage.init();
    gsap.globalTimeline.timeScale(G.opts.speed);
    G.Ocean.init();
    const decor = G.Decor.init();
    G.OceanLoop.start();
    G.Fx.init();
    HUD.init();
    G.Typer.init();
    UI.init();
    G.Voice.init();
    G.Mascot.build();
    G.Mascot.swimTo('offL', { instant: true });
    if (G.Intro) G.Intro.init();
    initToggles();
    initNav();
    initDev();
    G.bus.on('replay', () => K.replay());
    /* the first touch anywhere wakes the audio (and any music that was asked for) */
    document.addEventListener('pointerdown', () => {
      G.Audio.unlock();
      if (G.Audio._musicWanted && G.Audio.musicOn) G.Audio.startMusic();
    }, { capture: true });
    buildStart();

    await preload(Promise.all([decor, G.Intro && G.Intro.loaded, G.Sprites && G.Sprites.loaded].filter(Boolean)));   /* the fish is its sprite sheets */
    const ld = $('loading');
    ld.classList.add('out');
    setTimeout(() => ld.remove(), 700);

    if (G.Intro && G.Intro.debug != null) {
      $('start').hidden = true;
      const at = parseFloat(G.Intro.debug);
      if (!isNaN(at)) { G.Intro.freeze(at); return; }      // ?intro=5.2 : hold that frame
      state.screen = 'intro';                               // ?intro=play : run it, then the lesson
      await G.Intro.play({ onHandover: (fromFilm) => enterGame(firstIndex(), { fromIntro: fromFilm }) });
      return;
    }
    if (G.opts.skipStart || G.opts.scene) {
      $('start').hidden = true;
      G.Mascot.swimTo('hud', { instant: true });
      await enterGame(firstIndex());
      return;
    }
    await introStart();
    if (G.opts.auto) { await G.autoDelay(900); if (state.screen === 'start') S.btn.click(); }
  }

  G.Game = { jump, runFrom, showEnd, state, SECTIONS };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
