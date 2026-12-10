// world.js — the seeded mountain pass: nine connected regions in a 3x3
// grid, one quest per seed (relic / curse / beast), a true clue, and gear
// placed low in the pass that gates the dangers higher up.
//
//   7 Storm Ridge    8 Goat Crags     9 Summit Shrine
//   4 Scree Slopes   5 Frozen Lake    6 Echo Caves
//   1 Trailhead      2 Shepherd Meadow 3 River Ford
//
// Terrain glyphs:  # rock   . trail   , grass/snow   T pine   ~ water
//                  = ice    % scree   : cliff ledge  * shrine  + ford
import { Rng } from './random.js';

export const W = 57, H = 33, RW = 19, RH = 11;

export const REGIONS = [
  null,
  { n: 1, name: 'Trailhead Pines',   alt: 1800, theme: 'pine'  },
  { n: 2, name: "Shepherd Meadow",   alt: 2100, theme: 'meadow'},
  { n: 3, name: 'River Ford',        alt: 2300, theme: 'river' },
  { n: 4, name: 'Scree Slopes',      alt: 2700, theme: 'scree' },
  { n: 5, name: 'Frozen Lake',       alt: 3000, theme: 'ice'   },
  { n: 6, name: 'Echo Caves',        alt: 3100, theme: 'cave'  },
  { n: 7, name: 'Storm Ridge',       alt: 3500, theme: 'storm' },
  { n: 8, name: 'Goat Crags',        alt: 3700, theme: 'crags' },
  { n: 9, name: 'Summit Shrine',     alt: 4100, theme: 'summit'},
];

export const GEAR = {
  lantern:  { glyph: '(', name: 'storm lantern',  gate: 'lights the Echo Caves (region 6)' },
  crampons: { glyph: '}', name: 'crampons',       gate: 'grip on ice = (region 5 and the summit)' },
  rope:     { glyph: '&', name: 'climbing rope',  gate: 'cross cliff ledges : (regions 8-9)' },
  cloak:    { glyph: ']', name: 'wool cloak',     gate: 'warmth on Storm Ridge (region 7)' },
  axe:      { glyph: '/', name: 'ice axe',        gate: 'hits harder; digs through scree %' },
};

const QUESTS = {
  relic: {
    title: 'Recover the Sun Relic',
    verb: 'Take the Sun Relic (◆) and carry it back to the trailhead (⌂).',
    clue: (r) => `True clue: the Sun Relic glints in region ${r}, past its worst ground. Gear found low in the pass opens the way.`,
  },
  curse: {
    title: 'Break the Summit Curse',
    verb: 'Reach the cursed shrine (*) and ring it silent, then return to the trailhead (⌂).',
    clue: (r) => `True clue: the curse is anchored at the shrine in region ${r}. It cannot be broken from below — you must stand before it.`,
  },
  beast: {
    title: 'Drive Out the Pass Beast',
    verb: 'Wound the Pass Beast (B) three times to drive it from the pass, then return to the trailhead (⌂).',
    clue: (r) => `True clue: the Pass Beast lairs in region ${r}. It lunges in a straight line — never stand where it is looking.`,
  },
};

export const regionAt = (x, y) => {
  const col = Math.min(2, Math.floor(x / RW));
  const row = Math.min(2, Math.floor(y / RH)); // row 0 = top = high
  return (2 - row) * 3 + col + 1;
};
export const regionBox = (n) => {
  const col = (n - 1) % 3, row = 2 - Math.floor((n - 1) / 3);
  return { x0: col * RW, y0: row * RH, x1: col * RW + RW - 1, y1: row * RH + RH - 1 };
};
export const idx = (x, y) => y * W + x;
export const inBounds = (x, y) => x >= 0 && y >= 0 && x < W && y < H;

export function generateWorld(seed) {
  const rng = new Rng('pass:' + seed);
  const tiles = new Array(W * H).fill('#');
  const set = (x, y, t) => { if (inBounds(x, y)) tiles[idx(x, y)] = t; };
  const get = (x, y) => (inBounds(x, y) ? tiles[idx(x, y)] : '#');

  // Carve each region: a themed floor with rock around the rim.
  for (const region of REGIONS.slice(1)) {
    const b = regionBox(region.n);
    for (let y = b.y0; y <= b.y1; y++)
      for (let x = b.x0; x <= b.x1; x++) {
        const rim = x === b.x0 || y === b.y0 || x === b.x1 || y === b.y1;
        set(x, y, rim && rng.chance(0.82) ? '#' : floorFor(region.theme, rng));
      }
  }
  // Connect region centres with winding trails so all nine regions join up.
  const centres = REGIONS.slice(1).map((r) => {
    const b = regionBox(r.n);
    return { x: b.x0 + 4 + rng.int(RW - 8), y: b.y0 + 3 + rng.int(RH - 6), n: r.n };
  });
  const links = [[1,2],[2,3],[1,4],[2,5],[3,6],[4,5],[5,6],[4,7],[5,8],[6,9],[7,8],[8,9]];
  const pathTiles = new Set();
  for (const [a, b] of links) carvePath(centres[a-1], centres[b-1], rng, set, pathTiles);

  // Theme features that gate progress.
  paintIce(rng, set, get, pathTiles);
  paintRiver(rng, set, get, pathTiles);
  paintCliffs(rng, set, get, pathTiles);
  scatter(rng, set, get, pathTiles);
  // The trails survive the painting: a path tile buried under rock, pine or
  // river is dug back out (as a ford in the river), while ice, scree and
  // cliff ledges on the trail stay — they are the gates gear opens.
  for (const i of pathTiles) {
    const t = tiles[i];
    if (t === '#' || t === 'T') tiles[i] = '.';
    else if (t === '~') tiles[i] = '+';
  }

  // Trailhead home and the quest target, high in the pass.
  const home = { x: 3, y: H - 3 };
  for (let dy = -1; dy <= 1; dy++)
    for (let dx = -1; dx <= 2; dx++) set(home.x + dx, home.y + dy, '.');
  const questKind = rng.pick(['relic', 'curse', 'beast']);
  const targetRegion = rng.pick([7, 8, 9, 9]);
  const tb = regionBox(targetRegion);
  let target = null;
  for (let tries = 0; tries < 400 && !target; tries++) {
    const x = tb.x0 + 2 + rng.int(RW - 4), y = tb.y0 + 2 + rng.int(RH - 4);
    if (get(x, y) !== '#') target = { x, y };
  }
  target = target || centres[targetRegion - 1];
  if (questKind === 'curse') set(target.x, target.y, '*');

  // Gear sits low, where a careful climber finds it before the gate it opens.
  const gearSpots = {
    lantern:  spotIn(rng, get, [1, 2]),
    crampons: spotIn(rng, get, [2, 4]),
    rope:     spotIn(rng, get, [3, 4]),
    cloak:    spotIn(rng, get, [4, 2]),
    axe:      spotIn(rng, get, [3, 5]),
  };
  const items = [];
  for (const [kind, spot] of Object.entries(gearSpots))
    if (spot) items.push({ kind, glyph: GEAR[kind].glyph, x: spot.x, y: spot.y, gear: true });
  for (let i = 0; i < 7; i++) {
    const s = spotIn(rng, get, [1,2,3,4,5,6,7,8]);
    if (s) items.push({ kind: rng.chance(0.55) ? 'ration' : 'tonic', glyph: rng.chance(0.5) ? '%' : '!', x: s.x, y: s.y });
  }
  for (const it of items) if (it.kind === 'ration') it.glyph = 'o'; else if (it.kind === 'tonic') it.glyph = '!';

  // Guarantee: with gear in hand, home reaches the quest target and every
  // piece of gear. Any pocket the scatter sealed off gets a dug-out trail.
  const world0 = { tiles, home };
  for (const spot of [target, ...items.filter((i) => i.gear)])
    if (!reachable(world0, spot)) carvePath(home, spot, rng, set, pathTiles);
  for (const i of pathTiles) if (tiles[i] === '#' || tiles[i] === 'T') tiles[i] = '.';
  if (questKind === 'curse') set(target.x, target.y, '*');

  return {
    seed, tiles, home, centres, items,
    quest: { kind: questKind, targetRegion, target, ...QUESTS[questKind],
             clueText: QUESTS[questKind].clue(targetRegion) },
    changed: false,
  };
}

function floorFor(theme, rng) {
  const table = {
    pine:   ['.', '.', ',', ',', 'T', 'T', '#'],
    meadow: [',', ',', '.', '.', 'T', ','],
    river:  ['.', ',', ',', '.', 'T'],
    scree:  ['%', '%', '.', ',', '#', '%'],
    ice:    ['=', '=', '=', '.', ','],
    cave:   ['.', '.', ',', '#', '#'],
    storm:  [',', '.', '#', '%', ','],
    crags:  ['%', '.', '#', ',', '%'],
    summit: [',', '=', '.', '#', ','],
  }[theme];
  return rng.pick(table);
}

function carvePath(a, b, rng, set, pathTiles) {
  let { x, y } = a;
  const step = () => { set(x, y, '.'); pathTiles.add(idx(x, y)); };
  step();
  while (x !== b.x || y !== b.y) {
    if (x !== b.x && (y === b.y || rng.chance(0.55))) x += Math.sign(b.x - x);
    else y += Math.sign(b.y - y);
    step();
    if (rng.chance(0.3)) { set(x + 1, y, '.'); pathTiles.add(idx(x + 1, y)); }
  }
}

function paintIce(rng, set, get, pathTiles) {
  // The frozen lake (5) and summit ice (9): a band of ice across the trail.
  for (const n of [5, 9]) {
    const b = regionBox(n);
    for (let y = b.y0 + 1; y < b.y1; y++)
      for (let x = b.x0 + 1; x < b.x1; x++)
        if (get(x, y) !== '#' && rng.chance(n === 5 ? 0.75 : 0.45)) set(x, y, '=');
  }
}
function paintRiver(rng, set, get, pathTiles) {
  const b = regionBox(3);
  const x = b.x0 + 6 + rng.int(6);
  for (let y = b.y0; y <= b.y1; y++) if (get(x, y) !== '#') set(x, y, '~');
  const fordY = b.y0 + 3 + rng.int(RH - 6);
  set(x, fordY, '+'); set(x, fordY + 1, '+'); // the ford: shallow, crossable
}
function paintCliffs(rng, set, get, pathTiles) {
  // Cliff ledges guard the high regions: rope, or find another way round.
  for (const n of [8, 9]) {
    const b = regionBox(n);
    const y = b.y0 + RH - 2;
    for (let x = b.x0 + 1; x < b.x1; x++)
      if (get(x, y) !== '#' && rng.chance(0.8)) set(x, y, ':');
  }
}
// Flood fill from home, assuming the climber holds the gear that opens
// gates (rope for ledges). Ice and scree are passable, just dangerous.
export function reachable(world, spot) {
  const seen = new Set([idx(world.home.x, world.home.y)]);
  const queue = [world.home];
  while (queue.length) {
    const { x, y } = queue.pop();
    if (x === spot.x && y === spot.y) return true;
    for (const [dx, dy] of [[1,0],[-1,0],[0,1],[0,-1],[1,1],[1,-1],[-1,1],[-1,-1]]) {
      const nx = x + dx, ny = y + dy;
      if (!inBounds(nx, ny)) continue;
      const t = world.tiles[idx(nx, ny)];
      if (t === '#' || t === 'T' || t === '~') continue;
      const i = idx(nx, ny);
      if (!seen.has(i)) { seen.add(i); queue.push({ x: nx, y: ny }); }
    }
  }
  return false;
}
function scatter(rng, set, get, pathTiles) {
  for (let i = 0; i < 90; i++) {
    const x = 1 + rng.int(W - 2), y = 1 + rng.int(H - 2);
    if (pathTiles.has(idx(x, y))) continue;
    const t = get(x, y);
    if (t === '.' || t === ',') set(x, y, rng.pick(['T', '#', '%', ',']));
  }
}
function spotIn(rng, get, regions) {
  for (let tries = 0; tries < 300; tries++) {
    const b = regionBox(rng.pick(regions));
    const x = b.x0 + 1 + rng.int(RW - 2), y = b.y0 + 1 + rng.int(RH - 2);
    if (['.', ',', '%'].includes(get(x, y))) return { x, y };
  }
  return null;
}

// The way back is not the way up: once the quest is done the pass changes.
export function changeThePass(world, rng) {
  world.changed = true;
  const set = (x, y, t) => { if (inBounds(x, y)) world.tiles[idx(x, y)] = t; };
  const get = (x, y) => world.tiles[idx(x, y)];
  // Avalanche buries the Frozen Lake trail (region 5 centre line).
  const b5 = regionBox(5);
  const ax = b5.x0 + 4 + rng.int(8);
  for (let y = b5.y0 + 1; y < b5.y1; y++) if (get(ax, y) !== '#') set(ax, y, '#');
  world.avalanche = { x: ax, y: b5.y0 + 5 };
  // The river rises: the ford drowns, but the lake ice thickens into a bridge.
  const b3 = regionBox(3);
  for (let y = b3.y0; y <= b3.y1; y++)
    for (let x = b3.x0; x <= b3.x1; x++) if (get(x, y) === '+') set(x, y, '~');
  const b2 = regionBox(2);
  for (let x = b2.x1 - 2; x <= b5.x0 + 2; x++) set(x, b5.y1 - 1, '=');
  // Fresh scree slides in region 4; pines fall across region 1's trail.
  for (let i = 0; i < 26; i++) {
    const b = regionBox(rng.pick([4, 1, 8]));
    const x = b.x0 + 1 + rng.int(RW - 2), y = b.y0 + 1 + rng.int(RH - 2);
    if (get(x, y) === '.' || get(x, y) === ',') set(x, y, rng.chance(0.6) ? '%' : 'T');
  }
  // Harder, never impossible: if the changes sealed the way home, the lake
  // ice thickens into a bridge a careful climber can still cross.
  if (!reachable(world, world.quest.target)) {
    const y = regionBox(5).y1 - 1;
    for (let x = regionBox(2).x0 + 2; x <= regionBox(6).x1 - 2; x++)
      if (get(x, y) === '#' || get(x, y) === '~' || get(x, y) === 'T') set(x, y, '=');
  }
  if (!reachable(world, world.quest.target)) {
    const sink = new Set();
    carvePath(world.home, world.quest.target, rng, set, sink);
    for (const i of sink) if (world.tiles[i] === '#' || world.tiles[i] === 'T') world.tiles[i] = '.';
  }
}
