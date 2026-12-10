// shots.js — deterministic staging for the entry screenshots. Each shot is
// a real state of the real game (same engine, same render), set up so the
// four frames show: the seeded pass and quest, an ordinary encounter with
// its tactical choice, the changed pass on the way back, and the outcome.
import { idx, regionAt, changeThePass } from './world.js';
import { Rng } from './random.js';
import { log, refreshState } from './engine.js';

export function stageShot(state, shot) {
  const p = state.player;
  // Reveal the whole pass for the cover so all nine regions read at once;
  // in play, sight is limited and the cave is dark without a lantern.
  if (shot === 'cover') {
    revealAll(state);
    for (const i of state.seen) state.visible.add(i);
    giveGear(state, ['lantern']);
    log(state, 'You found the storm lantern ( — the Echo Caves (6) will not be dark.');
    return;
  }
  if (shot === 'encounter') {
    // A wolf, two tiles west on the ice of region 5, about to lunge east.
    // Crampons on your feet, a ration in hand: step aside, brace, feed it,
    // or let it slip on the ice — an ordinary encounter, a real choice.
    giveGear(state, ['lantern', 'crampons']);
    place(state, 28, 16);
    const wolf = state.creatures.find((c) => c.kind === 'wolf') || state.creatures[0];
    wolf.x = 26; wolf.y = 16; wolf.hp = wolf.maxHp;
    for (const c of state.creatures) if (c !== wolf) { c.x = 2; c.y = 2; }
    revealAround(state, 14);
    log(state, 'Ice underfoot — your crampons grip. The wolf\'s do not.');
    refresh(state);
    return;
  }
  if (shot === 'return') {
    // Quest done, relic carried, avalanche across region 5, storm up,
    // wolves migrated low: the way back is not the way up.
    giveGear(state, ['lantern', 'crampons', 'rope', 'cloak', 'axe']);
    p.carrying = state.world.quest.kind === 'relic';
    state.questDone = true;
    changeThePass(state.world, new Rng('return:' + state.seed));
    place(state, 30, 13);
    revealAll(state);
    state.banner = '⚠ THE PASS HAS CHANGED — avalanche across region 5, the ford drowned, storm rising. Return to ⌂.';
    log(state, 'An avalanche buried the Frozen Lake trail. The ford is under meltwater.');
    log(state, 'Wolves have come down to the low regions. The lake ice is now the bridge.');
    refresh(state);
    return;
  }
  if (shot === 'end') {
    giveGear(state, ['lantern', 'crampons', 'rope', 'cloak']);
    p.carrying = state.world.quest.kind === 'relic';
    state.questDone = true;
    state.world.changed = true;
    state.turn = 214;
    state.visitedRegions = new Set([1, 2, 3, 4, 5, 6, 7, 8, 9]);
    state.kills = 5;
    p.hp = 9; p.rations = 1;
    place(state, state.world.home.x, state.world.home.y);
    revealAll(state);
    state.over = { win: true, text: 'You walk into the trailhead as the storm breaks. The mountain lets you go — this time.' };
    log(state, 'Home. The relic is warm, your boots are full of meltwater, and the pass is already forgetting you.');
  }
}

function giveGear(state, kinds) {
  for (const k of kinds) state.player.gear[k] = true;
  state.world.items = state.world.items.filter((it) => !kinds.includes(it.kind));
}
function place(state, x, y) {
  state.player.x = x; state.player.y = y;
  state.visitedRegions.add(regionAt(x, y));
}
function revealAll(state) {
  for (let y = 0; y < 33; y++) for (let x = 0; x < 57; x++) state.seen.add(idx(x, y));
}
function revealAround(state, r) {
  const p = state.player;
  for (let y = p.y - r; y <= p.y + r; y++)
    for (let x = p.x - r; x <= p.x + r; x++)
      if (x >= 0 && y >= 0 && x < 57 && y < 33) state.seen.add(idx(x, y));
}
function refresh(state) {
  // Recompute intents and FOV so the staged frame is the engine's own.
  refreshState(state);
}
