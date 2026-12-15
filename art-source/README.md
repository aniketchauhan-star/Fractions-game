# art-source

The original artwork. The game never loads these files directly. `tools/build_sprites.py` cuts them into `assets/img/sprites/`.
To change a sheet, save the new image over the old file (same name, same grid), then run `python3 tools/build_sprites.py`.

| File | What it is | Becomes |
|---|---|---|
| `fish/resting.png` | narrator fish: blink, glances | `rest` |
| `fish/talking.png` | narrator fish: 8 mouth shapes | `talk` |
| `fish/swimming.png` | narrator fish: tail loop | `swim` |
| `fish/explaining.png` | explaining poses | `explain` |
| `fish/happy.png` | happy | `happy` |
| `fish/celebrating.png` | celebrating | `celebrate` |
| `fish/sad-then-encouraging.png` | sad, then encouraging | `oops` |
| `fish/thinking.png` | thinking | `think` |
| `fish/giggling.png` | (actually a surprised sheet) | `wow` |
| `fish/sleepy.png` | sleepy | `sleepy` |
| `fish/dizzy.png` | dizzy | `dizzy` |
| `fish/expression-parts.png` | sticker eyes and mouths | `face-parts` |
| `fish/fish-character.png` | the fish on its own (reference) | not used by the build |
| `creatures/crab-cheerleader.png` | crab | `crab` |
| `creatures/pufferfish.png` | pufferfish | `puffer` |
| `creatures/school-of-fish.png` | little fish | `school` |
| `creatures/sea-turtle.png` | sea turtle | `turtle` |
| `creatures/guppy.png` | guppy | `guppy` |
| `shell/shell-idle.png` | clam waiting in the corner | `shellIdle` |
| `shell/shell-opening.png` | clam opening | `shellOpen` |
| `shell/shell-panel.png` | the panel that came out (not used in the lesson since 2026-12-15) | `panel-frame`, `panel-star`, `panel-shell` |
| `effects/sparkle-burst.png` | sparkle | `sparkle` |
| `effects/glow-burst.png` | glow for the opening | `glow` |
| `effects/ocean-confetti.png` | confetti | `confetti` |
| `end-screen/treasure-chest.png` | treasure chest | `chest` |
| `end-screen/diver-badge.png` | diver badge | `badge` |
| `ui/game-asset-sheet.png` | buttons, sign, bubbles, coral, fish (reference) | not used by the build |
| `ui/title-panel.png` | start-screen title art (reference) | not used by the build |
