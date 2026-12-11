[![make.fun](https://make.fun/badge/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890.svg)](https://make.fun/bounty/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890)
[![rank](https://make.fun/badge/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890/ruofanliu2027-cyber/makefun-roguelike/rank.svg)](https://make.fun/bounty/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890)
[![reward](https://make.fun/badge/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890/ruofanliu2027-cyber/makefun-roguelike/reward.svg)](https://make.fun/bounty/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890)

# When the Mountain Calls — an ASCII roguelike

An original desktop-browser roguelike drawn entirely in ASCII. A seeded
mountain pass of **nine connected regions** holds one adventurer (`@`) on
keyboard turns. Each seed sets exactly one quest — recover the Dawn Relic,
break the Hush Curse, or drive out the Pass Beast — with a true clue on a
weathered tablet, gear found in the pass that gates real danger (crampons
for the icefall, rope for the chasm, a gale cloak for the wind wall), and a
pass that **changes on the way back**: rockfall seals the old trail,
meltwater floods low ground, and fresh tracks mean new foes. Death ends the
run, and every run reports its outcome.

Ordinary encounters are a tactical choice, not a dice roll: every foe
telegraphs its intent (stalk / wind-up / strike / guard), and you answer
with **[1] strike, [2] brace** for Focus, **[3] a gear trick** (lantern
flare, rope snare, salt, pike thrust), or **[4] retreat onto terrain** —
pine cover, scree and meltwater each change what the foe's next move does.

## Play

Open `game/index.html` in a desktop browser (no network, no build step), or
serve the folder with any static server. Arrows / hjkl move, bump foes to
fight, `.` waits, `N` starts a new seed, `?seed=MOUNTAIN-7` shares a pass.

## Structure

- `game/src/rng.js` — deterministic seeded randomness; a seed is a pass.
- `game/src/world.js` — nine regions, quest, clue, gear, changed pass.
- `game/src/combat.js` — telegraphed intents and the four tactical answers.
- `game/src/render.js` — ASCII map and the seed/region/quest/clue/gear panel.
- `game/src/main.js` — keyboard turns, pickups, gating, run outcomes.
- `main.ts` — copies `game/` + `screenshots/` to `/output` and writes
  `dossier.json` with the vendored make.fun library (`vendor/makefun-game.ts`).

Credits: original ASCII art and code; no external assets or libraries.
MIT licensed.
