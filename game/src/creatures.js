// creatures.js — the pass's wildlife. Every creature telegraphs its next
// move one turn ahead (its "intent"), so an ordinary encounter is a real
// tactical choice: step out of the line, brace, throw a ration, or use the
// ground (ice, scree, water) against it. No creature acts without warning.

export const CREATURES = {
  marmot: {
    glyph: 'm', name: 'marmot', hp: 3, dmg: 1, regions: [1, 2, 3, 4],
    blurb: 'Steals a ration and bolts. Feed it first (F) and it follows you, harmless.',
  },
  goat: {
    glyph: 'g', name: 'mountain goat', hp: 6, dmg: 2, regions: [4, 8, 7],
    blurb: 'Charges in a straight line. Sidestep and it crashes into rock or scree, stunned.',
  },
  wolf: {
    glyph: 'w', name: 'pass wolf', hp: 5, dmg: 2, regions: [2, 3, 5, 6],
    blurb: 'Lunges two tiles. A thrown ration (F) distracts it; ice makes it slip.',
  },
  raven: {
    glyph: 'r', name: 'storm raven', hp: 2, dmg: 1, regions: [6, 7, 9],
    blurb: 'Swoops at your eyes in wind. Brace (B) and it veers off.',
  },
  leopard: {
    glyph: 'L', name: 'snow leopard', hp: 9, dmg: 3, regions: [7, 8, 9],
    blurb: 'Pounces three tiles along its gaze. Break line of sight behind rock or pine.',
  },
  beast: {
    glyph: 'B', name: 'Pass Beast', hp: 16, dmg: 4, regions: [7, 8, 9],
    blurb: 'The quest beast. Three wounds drive it off. It lunges like a wolf, only harder.',
  },
};

const DIRS = [[1,0],[-1,0],[0,1],[0,-1],[1,1],[1,-1],[-1,1],[-1,-1]];
export const dirName = (dx, dy) =>
  ({ '1,0':'EAST','-1,0':'WEST','0,1':'SOUTH','0,-1':'NORTH',
     '1,1':'SOUTHEAST','1,-1':'NORTHEAST','-1,1':'SOUTHWEST','-1,-1':'NORTHWEST' })[dx + ',' + dy] || '';

// Decide what a creature will do NEXT turn, given where the player stands
// now. The intent is shown to the player before it happens.
export function planIntent(c, player, tileAt, rng) {
  if (c.stunned > 0) return { kind: 'stunned', text: `${c.name} is stunned and will miss its turn` };
  if (c.distracted > 0) return { kind: 'eat', text: `${c.name} is eating your ration, ignoring you` };
  const dx = Math.sign(player.x - c.x), dy = Math.sign(player.y - c.y);
  const dist = Math.max(Math.abs(player.x - c.x), Math.abs(player.y - c.y));
  const aligned = c.x === player.x || c.y === player.y ||
    Math.abs(player.x - c.x) === Math.abs(player.y - c.y);
  const reach = c.kind === 'leopard' ? 3 : c.kind === 'wolf' || c.kind === 'beast' ? 2 : 4;

  if ((c.kind === 'goat' || c.kind === 'wolf' || c.kind === 'beast' || c.kind === 'leopard')
      && aligned && dist <= reach && dist > 1 && clearLine(c, player, tileAt)) {
    const verb = c.kind === 'goat' ? 'CHARGE' : c.kind === 'leopard' ? 'POUNCE' : 'LUNGE';
    return { kind: 'charge', dx, dy, verb,
      text: `${c.name} will ${verb} ${dirName(dx, dy)} — you are in its line!` };
  }
  if (dist <= 1) {
    const verb = c.kind === 'marmot' ? 'snatch a ration' : c.kind === 'raven' ? 'swoop at your eyes' : 'bite';
    return { kind: 'attack', text: `${c.name} will ${verb} (${c.dmg} dmg)` };
  }
  if (dist <= 5) return { kind: 'stalk', dx, dy, text: `${c.name} is stalking closer` };
  const [wx, wy] = DIRS[rng.int(DIRS.length)];
  return { kind: 'wander', dx: wx, dy: wy, text: `${c.name} wanders the pass` };
}

function clearLine(c, player, tileAt) {
  let x = c.x, y = c.y;
  const dx = Math.sign(player.x - c.x), dy = Math.sign(player.y - c.y);
  while (x !== player.x || y !== player.y) {
    x += dx; y += dy;
    if (x === player.x && y === player.y) return true;
    const t = tileAt(x, y);
    if (t === '#' || t === 'T') return false;
  }
  return true;
}

export function spawnCreatures(world, rng) {
  const out = [];
  const { tiles, quest } = world;
  const tileAt = (x, y) => tiles[y * 57 + x];
  for (const [kind, def] of Object.entries(CREATURES)) {
    if (kind === 'beast') continue;
    const count = kind === 'marmot' ? 4 : kind === 'wolf' ? 4 : kind === 'goat' ? 3 : 2;
    for (let i = 0; i < count; i++) {
      const region = rng.pick(def.regions);
      const spot = findSpot(world, rng, region);
      if (spot) out.push(make(kind, def, spot));
    }
  }
  if (quest.kind === 'beast') {
    const spot = { x: quest.target.x, y: quest.target.y };
    out.push(make('beast', CREATURES.beast, spot));
  }
  return out;
}

function make(kind, def, spot) {
  return { kind, glyph: def.glyph, name: def.name, hp: def.hp, maxHp: def.hp,
           dmg: def.dmg, x: spot.x, y: spot.y, stunned: 0, distracted: 0,
           wounds: 0, intent: { kind: 'wander', text: '' } };
}

function findSpot(world, rng, region) {
  const col = (region - 1) % 3, row = 2 - Math.floor((region - 1) / 3);
  for (let tries = 0; tries < 200; tries++) {
    const x = col * 19 + 1 + rng.int(17), y = row * 11 + 1 + rng.int(9);
    const t = world.tiles[y * 57 + x];
    if (['.', ',', '%', '='].includes(t) && !(x < 8 && y > 26)) return { x, y };
  }
  return null;
}
