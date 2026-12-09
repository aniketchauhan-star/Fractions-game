/* voice.js — the fish's voice.
   Recorded clips (assets/audio/vo/<key>.mp3, listed in LOCALE.voiceOver.en.recorded) win;
   otherwise the browser's speech synthesis speaks each piece, with word-boundary events
   driving the typer. With no voice available, a timed fallback keeps the same pace.

   Keeping the picture on the word: everything a line shows is armed on the word that names it
   (K.say's `on`), so the clock that says which word is being heard must be the voice's own.
   - Speech synthesis: word-boundary events when the engine sends them. When it doesn't, the
     typer is paced from the moment speech really starts (onStart), not from when it was asked
     for, at a speaking rate measured from the lines already spoken (pace).
   - Recorded clips: the clip's own playback time (time()), never a timer started beside it.
     Word start times per line can be given in assets/audio/vo/timings.js as
       window.VO_TIMINGS = { a1Ask: [0, 180, 420, ...], ... }
     one number (ms from the clip's start) per word of the line as written in locales.js
     (split at spaces). Without them, words are placed in proportion to their length. */
(function () {
  'use strict';
  const G = window.G;
  const synth = window.speechSynthesis || null;

  const V = (G.Voice = {
    voice: null,
    enabled: true,
    clips: {},
    _cur: null,
    /* measured speaking time / estimated speaking time, learnt from finished utterances */
    pace: 1,

    init() {
      const vo = (window.LOCALE.voiceOver || {}).en || {};
      const rec = vo.recorded || [];
      const keys = rec === '*' ? vo.files || [] : rec;
      keys.forEach((k) => {
        const a = new Audio();
        a.preload = 'auto';
        a.src = (vo.dir || '') + k + (vo.ext || '.mp3');
        a.addEventListener('canplaythrough', () => { this.clips[k] = a; }, { once: true });
      });
      /* word timings for the clips (a script, so it also loads from file://) */
      if (keys.length && !window.VO_TIMINGS) {
        const s = document.createElement('script');
        s.src = (vo.dir || '') + 'timings.js';
        s.onerror = () => s.remove();
        document.head.appendChild(s);
      }
      if (!synth) return;
      const pick = () => {
        const vs = synth.getVoices();
        if (!vs || !vs.length) return;
        const prefs = [/Samantha/i, /Google US English/i, /Aria.*Natural/i, /Jenny.*Natural/i, /Ana.*Natural/i,
          /Michelle.*Natural/i, /Microsoft Zira/i, /Karen/i, /Moira/i, /Tessa/i, /Serena/i, /Google UK English Female/i];
        let best = null;
        for (const re of prefs) { best = vs.find((v) => re.test(v.name) && /^en/i.test(v.lang)); if (best) break; }
        if (!best) best = vs.find((v) => /^en-US/i.test(v.lang)) || vs.find((v) => /^en/i.test(v.lang)) || null;
        if (best !== this.voice) this.pace = 1;
        this.voice = best;
      };
      pick();
      if (synth.addEventListener) synth.addEventListener('voiceschanged', pick);
      else synth.onvoiceschanged = pick;
    },

    hasClip(key) { return !!this.clips[key]; },
    canSpeak() { return this.enabled && G.Audio.sfxOn && !G.opts.mute && !!synth; },

    /* estimated speaking time (ms, before speed) for a speech string, at the measured pace */
    estimate(text) { return (260 + text.length * 66) * this.pace; },
    _learn(text, ms) {
      const raw = 260 + text.length * 66;
      if (text.length < 12 || ms < 300) return;          // too short to measure
      const k = G.clamp(ms / raw, 0.55, 1.8);
      this.pace = G.clamp(this.pace * 0.6 + k * 0.4, 0.55, 1.8);
    },

    /* word start times (ms from the clip's start) for each piece of a recorded line, or null */
    wordTimes(key, pieces) {
      const all = window.VO_TIMINGS && window.VO_TIMINGS[key];
      if (!all) return null;
      const out = [];
      let i = 0;
      for (const p of pieces) {
        const n = G.wordsOf(p).length;
        out.push(all.slice(i, i + n));
        i += n;
      }
      if (i !== all.length) { console.warn('[voice] timings for', key, 'have', all.length, 'words; the line has', i); return null; }
      return out;
    },

    /* Speak one piece. opts.onStart(paced) when the words begin to be heard (paced: true when no
       voice is speaking and time stands in for it); opts.onWord(charIndex) on each word boundary.
       Returns { done: Promise, cancel() }. Always resolves. */
    speak(text, opts) {
      opts = opts || {};
      this.stop();
      const est = this.estimate(text);
      let finished = false, resolveFn;
      const done = new Promise((r) => { resolveFn = r; });
      const finish = () => { if (finished) return; finished = true; clearTimeout(wd); this._cur = null; resolveFn(); };
      let wd = null, began = false;
      const begin = (paced) => { if (began) return; began = true; if (opts.onStart) opts.onStart(paced); };
      /* time stands in for the voice: the words are paced from now */
      const byTime = (ms) => { clearTimeout(wd); begin(true); wd = setTimeout(finish, ms); };
      const handle = { done, cancel: () => { if (synth && this.canSpeak()) synth.cancel(); finish(); } };
      this._cur = handle;

      if (!this.canSpeak() || G.Flow.speed > 2.5) {
        /* timed fallback: words at estimated pace */
        byTime(est / G.Flow.speed);
        return handle;
      }
      const u = new SpeechSynthesisUtterance(text);
      if (this.voice) u.voice = this.voice;
      u.lang = (this.voice && this.voice.lang) || 'en-US';
      u.rate = 0.96;
      u.pitch = 1.12;
      u.volume = 1;
      let started = false, t0 = 0;
      u.onstart = () => { started = true; t0 = performance.now(); begin(false); };
      u.onboundary = (e) => {
        if (!started) { started = true; t0 = performance.now(); begin(false); }
        if (opts.onWord && (e.name === 'word' || !e.name)) opts.onWord(e.charIndex);
      };
      u.onend = () => { if (started && !finished) this._learn(text, performance.now() - t0); finish(); };
      /* blocked before it began (no gesture yet): keep the line's pace instead of skipping it */
      u.onerror = () => { if (started || finished) { finish(); return; } byTime(est); };
      /* watchdog: some engines never fire onend */
      wd = setTimeout(finish, est * 2.4 + 2500);
      /* if speech never starts (no voices / blocked), fall back to time */
      setTimeout(() => { if (!started && !finished) { try { synth.cancel(); } catch (e) { /* noop */ } byTime(est); } }, 900);
      try { synth.speak(u); } catch (e) { byTime(est); }
      return handle;
    },

    /* play a recorded clip for a whole line; resolves at its end.
       handle.time() is where the clip is now (ms), on the clip's own clock. */
    playClip(key) {
      this.stop();
      const a = this.clips[key];
      let resolveFn, finished = false, silentAt = 0;
      const done = new Promise((r) => { resolveFn = r; });
      const finish = () => { if (finished) return; finished = true; a.onended = null; this._cur = null; resolveFn(); };
      const handle = {
        done, duration: (a.duration || 2) * 1000,
        cancel: () => { a.pause(); finish(); },
        /* silent or blocked: the clip's length passes on a wall clock instead */
        time: () => (finished ? Infinity : silentAt ? performance.now() - silentAt : a.currentTime * 1000)
      };
      this._cur = handle;
      const silent = () => { if (silentAt || finished) return; silentAt = performance.now() - a.currentTime * 1000; setTimeout(finish, handle.duration - a.currentTime * 1000); };
      a.currentTime = 0;
      if (!G.Audio.sfxOn) { silent(); return handle; }
      a.onended = finish;
      a.play().catch(silent);
      setTimeout(finish, handle.duration + 1500);
      return handle;
    },

    stop() {
      if (this._cur) { const c = this._cur; this._cur = null; c.cancel(); }
      if (synth) { try { synth.cancel(); } catch (e) { /* noop */ } }
    }
  });
})();
