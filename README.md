# Add and Subtract Like Fractions

An underwater maths game about adding and subtracting fractions with the same denominator. A friendly fish guides the player through each step.
It starts with a short film: an island, dolphins, a dive into the sea. Then come the warm-up, adding, subtracting, the wrap-up and the end screen.

## Play it

Open `index.html` in a browser. It runs offline, with no install or server needed.

## Folders

```
index.html        the game (open this)
css/              styles
js/               game code (scenes, film, audio, sprites; vendor/ = GSAP)
assets/           what the game loads: fonts, images, sprite strips, audio
art-source/       the original artwork, by kind (fish, creatures, shell, effects, end-screen, ui)
docs/             the learning-section plan, layout options, reference boards
tools/            build scripts that turn art-source/ and audio into assets/
```

## Changing the art or sound

- **A character or effect sheet:** save the new image over its file in `art-source/` (same name), then run
  `python3 tools/build_sprites.py`. It rebuilds `assets/img/sprites/` and `js/sprite-data.js`.
- **Opening-film sound effects:** every one is a real recording (no synth, nothing AI-generated), credited in
  `assets/audio/sfx/SOURCES.md`. `python3 tools/fetch_intro_sfx.py` downloads the sources and cuts the clips;
  `python3 tools/build_intro_sfx.py` packs them into `js/intro-sfx-data.js`. To swap a sound, change its source
  or cut in `fetch_intro_sfx.py` (or drop your own take in `assets/audio/sfx/` under the same name), then run the second script.

## Handy URL options

Add these to the end of the address, for example `index.html?scene=a1`:

| Option | What it does |
|---|---|
| `?go` | skip the start screen |
| `?scene=a1` | jump to a scene: `w1`–`w5` warm-up, `a1`… adding, `s1`… subtracting |
| `?intro=5.2` | freeze the opening film at 5.2 s (`?intro=play` plays it) |
| `?dev` | show the developer bar |
| `?mute` | start with sound off (for testing) |
| `?reduced` | reduced motion (skips the film) |
