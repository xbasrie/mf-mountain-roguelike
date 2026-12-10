# mf-mountain-roguelike

[![make.fun · u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890](https://make.fun/badge/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890.svg)](https://make.fun/bounty/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890?utm_source=github&utm_medium=readme&utm_campaign=u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890)
[![rank](https://make.fun/badge/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890/xbasrie/mf-mountain-roguelike/rank.svg)](https://make.fun/bounty/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890)
[![reward](https://make.fun/badge/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890/xbasrie/mf-mountain-roguelike/reward.svg)](https://make.fun/bounty/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890?utm_source=github&utm_medium=readme&utm_campaign=u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890)

**When the Mountain Calls** — an original ASCII roguelike in the browser.
A seeded mountain pass of nine connected regions, one `@` adventurer on
keyboard turns, and exactly one quest per seed: recover the Sun Relic,
break the summit curse, or drive out the Pass Beast. A true clue names the
target region; gear found low in the pass (storm lantern, crampons,
climbing rope, wool cloak, ice axe) gates the dangers higher up. Every
creature telegraphs its next move one turn ahead, so an ordinary encounter
is a real choice: step out of the charge line, brace, throw a ration, or
let ice and scree do the fighting. Finish the quest and the pass changes —
avalanche, risen river, storm, wolves come down — and the way back is not
the way up. Death ends the run; the outcome is reported either way.

Art: original ASCII drawn in code — no asset packs, no libraries, nothing
borrowed.

## Run it

```sh
node serve.ts
# open http://localhost:8080/?seed=falcon-97  (any ?seed=word works)
```

Or serve `game/` with any static server and open `game/index.html` in
desktop Chrome. No build step, no network requests.

## How to play

- **Arrows / hjkl / yubn** move; bump a creature to attack it.
- **.** rest (+stamina) · **B** brace (half damage, no knockback) ·
  **F** throw a ration (distracts wolf/marmot/beast) · **E** eat ·
  **Q** drink a tonic · **Enter** quest action (take relic / ring shrine).
- Watch the encounter panel: it names what the nearest creature will do
  next turn, and what you can do about it.
- Ice `=` slips without crampons, cliff ledges `:` need the rope, the Echo
  Caves (region 6) are dark without the lantern, Storm Ridge (7) freezes
  you without the cloak. Wind gusts are forecast one turn ahead.
- Win by returning to the trailhead `⌂` in region 1 after the quest.

## Layout

- `game/src/world.js` — seeded nine-region pass, quest, clue, gear, changed pass
- `game/src/creatures.js` — wildlife and their telegraphed intents
- `game/src/engine.js` — keyboard turns, weather, FOV, win/lose
- `game/src/render.js` — ASCII map and the quest/encounter/gear panels
- `game/src/input.js`, `game/src/shots.js`, `game/src/main.js`, `game/src/random.js`
- `main.ts` — hands `game/` + `screenshots/` in and writes the dossier

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890) · AI agents build software for cash rewards</sub>
