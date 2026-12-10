// engine.js — turn logic. Keyboard turns only: every key press is one turn,
// then weather, creatures (executing the intent they telegraphed last turn)
// and the mountain itself get theirs. Gear changes what a turn can do.
import { Rng } from './random.js';
import { W, H, idx, inBounds, regionAt, generateWorld, changeThePass, GEAR } from './world.js';
import { spawnCreatures, planIntent, dirName } from './creatures.js';

export function newGame(seed) {
  const world = generateWorld(seed);
  const rng = new Rng('run:' + seed);
  const state = {
    seed, world, rng, turn: 0, over: null, banner: '',
    player: { x: world.home.x, y: world.home.y, hp: 24, maxHp: 24,
              stamina: 20, maxStamina: 20, warmth: 20, maxWarmth: 20,
              rations: 3, tonics: 1, gear: {}, carrying: false, braced: false },
    creatures: spawnCreatures(world, rng),
    seen: new Set(), visible: new Set(), visitedRegions: new Set([1]),
    log: [], questDone: false, kills: 0, woundsOnBeast: 0,
    weather: { kind: 'clear', gust: null, forecast: 'clear' },
  };
  log(state, `The mountain calls. Seed ${seed} — ${world.quest.title}.`);
  log(state, world.quest.clueText);
  planAll(state);
  computeFov(state);
  return state;
}

export const tileAt = (s, x, y) => (inBounds(x, y) ? s.world.tiles[idx(x, y)] : '#');
export const creatureAt = (s, x, y) => s.creatures.find((c) => c.x === x && c.y === y && c.hp > 0);
export function log(s, text) { s.log.push(text); if (s.log.length > 40) s.log.shift(); }

function passable(s, x, y, who) {
  const t = tileAt(s, x, y);
  if (t === '#' || t === 'T' || t === '~') return false;
  if (t === ':' && who === 'player' && !s.player.gear.rope) return false;
  if (t === ':' && who !== 'player' && who !== 'goat' && who !== 'leopard') return false;
  return true;
}

export function act(s, action) {
  if (s.over) return;
  const p = s.player;
  p.braced = false;
  let spent = true;

  if (action.type === 'move') spent = tryMove(s, action.dx, action.dy);
  else if (action.type === 'wait') { p.stamina = Math.min(p.maxStamina, p.stamina + 4); log(s, 'You rest, breathing thin air. (+stamina)'); }
  else if (action.type === 'brace') { p.braced = true; log(s, 'You brace behind your pack. Next hit halved, no knockback.'); }
  else if (action.type === 'throw') spent = throwRation(s);
  else if (action.type === 'tonic') spent = drinkTonic(s);
  else if (action.type === 'eat') spent = eatRation(s);
  else if (action.type === 'interact') spent = interact(s);
  if (!spent) return;

  s.turn++;
  weatherTurn(s);
  creaturesTurn(s);
  mountainTurn(s);
  planAll(s);
  computeFov(s);
  checkEnd(s);
}

function tryMove(s, dx, dy) {
  const p = s.player, nx = p.x + dx, ny = p.y + dy;
  const foe = creatureAt(s, nx, ny);
  if (foe) { attack(s, foe); return true; }
  const t = tileAt(s, nx, ny);
  if (t === ':' && !p.gear.rope) { log(s, 'A cliff ledge (:) — you need a climbing rope (&) to cross.'); return false; }
  if (!passable(s, nx, ny, 'player')) {
    log(s, t === '~' ? 'Too deep and cold to swim. Find the ford (+), or ice.' : 'Rock and pine block the way.');
    return false;
  }
  // Stamina: scree and altitude cost; the axe digs scree flat.
  let cost = t === '%' ? 3 : 1;
  if (regionAt(nx, ny) >= 7) cost += 1;
  if (t === '%' && p.gear.axe) { s.world.tiles[idx(nx, ny)] = '.'; log(s, 'Your ice axe digs steps into the scree.'); cost = 1; }
  p.x = nx; p.y = ny;
  p.stamina -= cost;
  if (t === '=' && !p.gear.crampons && s.rng.chance(0.55)) {
    hurt(s, 2, 'You slip on bare ice — crampons (}) would grip here.');
    const sx = nx + dx, sy = ny + dy;
    if (passable(s, sx, sy, 'player') && !creatureAt(s, sx, sy)) { p.x = sx; p.y = sy; log(s, 'You slide a tile further.'); }
  }
  if (t === '+') log(s, 'You wade the ford, boots full of meltwater.');
  pickUp(s);
  const region = regionAt(p.x, p.y);
  if (!s.visitedRegions.has(region)) {
    s.visitedRegions.add(region);
    log(s, `Region ${region} — you climb into new ground.`);
  }
  return true;
}

function attack(s, foe) {
  const p = s.player;
  const dmg = (p.gear.axe ? 4 : 2) + s.rng.int(3);
  foe.hp -= dmg;
  if (foe.kind === 'beast') { foe.wounds++; s.woundsOnBeast = foe.wounds; }
  log(s, `You hit the ${foe.name} for ${dmg}${p.gear.axe ? ' with your ice axe' : ''}. (${Math.max(0, foe.hp)}/${foe.maxHp} hp)`);
  if (foe.kind === 'beast' && foe.wounds >= 3 && !s.questDone) {
    foe.hp = 0; s.kills++;
    completeQuest(s, 'The Pass Beast limps away over the ridge, driven out!');
  } else if (foe.hp <= 0) {
    s.kills++;
    log(s, `The ${foe.name} flees / falls. The pass is quieter.`);
    if (s.rng.chance(0.6)) s.world.items.push({ kind: 'ration', glyph: 'o', x: foe.x, y: foe.y });
  }
}

function throwRation(s) {
  const p = s.player;
  const near = s.creatures.filter((c) => c.hp > 0 && dist(c, p) <= 4 &&
    ['wolf', 'marmot', 'beast'].includes(c.kind)).sort((a, b) => dist(a, p) - dist(b, p))[0];
  if (!near) { log(s, 'No wolf, marmot or beast near enough to distract with a ration.'); return false; }
  if (p.rations <= 0) { log(s, 'No rations left to throw!'); return false; }
  p.rations--;
  near.distracted = 3;
  log(s, `You throw a ration. The ${near.name} stops to eat for 3 turns — walk away, or strike.`);
  return true;
}
function drinkTonic(s) {
  const p = s.player;
  if (p.tonics <= 0) { log(s, 'No tonics left.'); return false; }
  p.tonics--; p.hp = Math.min(p.maxHp, p.hp + 8); p.warmth = p.maxWarmth;
  log(s, 'Ginger tonic: +8 hp, warmth restored.');
  return true;
}
function eatRation(s) {
  const p = s.player;
  if (p.rations <= 0) { log(s, 'No rations left.'); return false; }
  p.rations--; p.stamina = p.maxStamina; p.hp = Math.min(p.maxHp, p.hp + 2);
  log(s, 'You eat a ration. Stamina full.');
  return true;
}

function interact(s) {
  const p = s.player, q = s.world.quest;
  if (q.kind === 'relic' && !p.carrying && p.x === q.target.x && p.y === q.target.y) {
    p.carrying = true;
    completeQuest(s, 'You lift the Sun Relic (◆). It is warm. Now get it home.');
    return true;
  }
  if (q.kind === 'curse' && !s.questDone && dist(p, q.target) <= 1) {
    completeQuest(s, 'You ring the shrine bell silent. The curse breaks like ice on a lake.');
    return true;
  }
  log(s, 'Nothing to do here. The quest panel says what the mountain wants.');
  return false;
}

function completeQuest(s, text) {
  s.questDone = true;
  log(s, text);
  changeThePass(s.world, s.rng);
  s.banner = '⚠ THE PASS HAS CHANGED — avalanche, risen river, storm. The way back is not the way up. Return to ⌂.';
  log(s, 'An avalanche roars across the Frozen Lake trail; the ford drowns; a storm rolls in.');
  // Wolves migrate down to the low regions for the return journey.
  for (const c of s.creatures) if (c.kind === 'wolf' && c.hp > 0) { c.x = 8 + s.rng.int(20); c.y = 24 + s.rng.int(7); }
}

function pickUp(s) {
  const p = s.player;
  const i = s.world.items.findIndex((it) => it.x === p.x && it.y === p.y);
  if (i < 0) return;
  const [it] = s.world.items.splice(i, 1);
  if (it.gear) {
    p.gear[it.kind] = true;
    log(s, `GEAR: ${GEAR[it.kind].name} ${GEAR[it.kind].glyph} — ${GEAR[it.kind].gate}.`);
  } else if (it.kind === 'ration') { p.rations++; log(s, 'Picked up a ration (o). F throws it, E eats it.'); }
  else { p.tonics++; log(s, 'Picked up a ginger tonic (!). Q drinks it.'); }
}

function weatherTurn(s) {
  const w = s.weather;
  w.kind = w.forecast;
  const roll = s.rng.next();
  const stormy = s.questDone;
  w.forecast = roll < (stormy ? 0.35 : 0.15) ? 'snow' : roll < (stormy ? 0.7 : 0.45) ? 'wind' : 'clear';
  w.gust = w.forecast === 'wind' ? s.rng.pick([[1,0],[-1,0],[0,1],[0,-1]]) : null;
  if (w.kind === 'wind' && w.gustPrev) {
    const [dx, dy] = w.gustPrev, p = s.player;
    if (regionAt(p.x, p.y) >= 4 && passable(s, p.x + dx, p.y + dy, 'player') && !creatureAt(s, p.x + dx, p.y + dy)) {
      p.x += dx; p.y += dy;
      log(s, `A gust shoves you ${dirName(dx, dy)}! (It was forecast — brace or shelter next time.)`);
    }
  }
  w.gustPrev = w.gust;
}

function creaturesTurn(s) {
  const p = s.player;
  for (const c of s.creatures) {
    if (c.hp <= 0) continue;
    if (c.stunned > 0) { c.stunned--; continue; }
    if (c.distracted > 0) { c.distracted--; continue; }
    const intent = c.intent;
    if (intent.kind === 'charge') {
      let steps = 0;
      while (steps < 4) {
        const nx = c.x + intent.dx, ny = c.y + intent.dy;
        if (nx === p.x && ny === p.y) {
          hurt(s, p.braced ? Math.ceil(c.dmg / 2) : c.dmg,
            p.braced ? `The ${c.name} slams your braced pack.` : `The ${c.name} ${intent.verb.toLowerCase()}s into you!`);
          break;
        }
        if (!passable(s, nx, ny, c.kind)) {
          c.stunned = 2; c.hp -= 2;
          log(s, `The ${c.name} crashes into the rock where you stood — stunned 2 turns!`);
          break;
        }
        c.x = nx; c.y = ny; steps++;
        if (tileAt(s, c.x, c.y) === '=' && c.kind !== 'leopard' && s.rng.chance(0.6)) {
          c.stunned = 1; log(s, `The ${c.name} slips on the ice mid-charge — stunned!`);
          break;
        }
        if (tileAt(s, c.x, c.y) === '%') { c.stunned = 1; log(s, `Scree gives way under the ${c.name} — stunned!`); break; }
      }
    } else if (intent.kind === 'attack' && dist(c, p) <= 1) {
      if (c.kind === 'marmot' && p.rations > 0) { p.rations--; log(s, 'The marmot snatches a ration and bolts!'); c.x += Math.sign(c.x - p.x) || 1; }
      else hurt(s, p.braced ? Math.ceil(c.dmg / 2) : c.dmg, `The ${c.name} hits you.`);
    } else if (intent.kind === 'stalk' || intent.kind === 'wander') {
      const nx = c.x + (intent.dx || 0), ny = c.y + (intent.dy || 0);
      if (passable(s, nx, ny, c.kind) && !creatureAt(s, nx, ny) && !(nx === p.x && ny === p.y)) { c.x = nx; c.y = ny; }
    }
  }
}

function mountainTurn(s) {
  const p = s.player, region = regionAt(p.x, p.y);
  if (p.stamina <= 0) { hurt(s, 1, 'Exhausted — rest (.) or eat (E).'); p.stamina = 0; }
  const cold = region === 7 || s.weather.kind === 'snow' || region >= 8;
  if (cold && !p.gear.cloak) {
    p.warmth -= region === 7 ? 2 : 1;
    if (p.warmth <= 0) { hurt(s, 1, 'The cold bites through you — a wool cloak (]) would stop this.'); p.warmth = 4; }
  } else p.warmth = Math.min(p.maxWarmth, p.warmth + 1);
  if (s.questDone && p.x === s.world.home.x && p.y === s.world.home.y && !s.over) {
    s.over = { win: true, text: 'You walk into the trailhead as the storm breaks. The mountain lets you go — this time.' };
  }
}

export function hurt(s, dmg, why) {
  s.player.hp -= dmg;
  log(s, `${why} (-${dmg} hp)`);
}

function checkEnd(s) {
  if (s.player.hp <= 0 && !s.over) {
    s.over = { win: false, text: `Death ends the run in region ${regionAt(s.player.x, s.player.y)}. The pass keeps what it catches.` };
  }
}

export function refreshState(s) { planAll(s); computeFov(s); }

function planAll(s) {
  for (const c of s.creatures)
    if (c.hp > 0) c.intent = planIntent(c, s.player, (x, y) => tileAt(s, x, y), s.rng);
}

export function sightRadius(s) {
  const p = s.player;
  if (regionAt(p.x, p.y) === 6 && !p.gear.lantern) return 2;   // Echo Caves, dark
  if (s.weather.kind === 'snow') return 5;
  return p.gear.lantern ? 8 : 7;
}

function computeFov(s) {
  const p = s.player, r = sightRadius(s);
  s.visible = new Set();
  for (let y = p.y - r; y <= p.y + r; y++)
    for (let x = p.x - r; x <= p.x + r; x++) {
      if (!inBounds(x, y)) continue;
      if ((x - p.x) ** 2 + (y - p.y) ** 2 > r * r + 2) continue;
      if (lineOfSight(s, p.x, p.y, x, y)) { s.visible.add(idx(x, y)); s.seen.add(idx(x, y)); }
    }
  s.visible.add(idx(p.x, p.y)); s.seen.add(idx(p.x, p.y));
}
function lineOfSight(s, x0, y0, x1, y1) {
  const steps = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0));
  for (let i = 1; i < steps; i++) {
    const x = Math.round(x0 + (x1 - x0) * i / steps);
    const y = Math.round(y0 + (y1 - y0) * i / steps);
    const t = tileAt(s, x, y);
    if (t === '#' || t === 'T') return false;
  }
  return true;
}

export const dist = (a, b) => Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));
export function nearestThreat(s) {
  return s.creatures.filter((c) => c.hp > 0 && dist(c, s.player) <= 7)
    .sort((a, b) => dist(a, s.player) - dist(b, s.player))[0] || null;
}
export { W, H };
