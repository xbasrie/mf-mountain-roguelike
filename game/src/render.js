// render.js — ASCII map + panels. Everything the brief asks for is on
// screen at once, readable at a glance: seed, region (1-9), quest, true
// clue, gear, the nearest creature's telegraphed intent and your options,
// weather forecast, and the run's outcome when it ends.
import { W, H, idx, regionAt, REGIONS, GEAR } from './world.js';
import { tileAt, creatureAt, nearestThreat, sightRadius } from './engine.js';
import { CREATURES } from './creatures.js';

const TILE_STYLE = {
  '#': ['#', '#4a5f75'], '.': ['.', '#a8bfd4'], ',': [',', '#8fc48a'],
  'T': ['T', '#3f9e63'], '~': ['~', '#4db8e8'], '=': ['=', '#bfe9f7'],
  '%': ['%', '#c9a86a'], ':': [':', '#e8b34d'], '*': ['*', '#ffd94d'],
  '+': ['+', '#7fd4c1'],
};
const CREATURE_COLOR = { marmot: '#d9a05b', goat: '#e8e3d9', wolf: '#ff7a59',
  raven: '#b48ce8', leopard: '#ffd94d', beast: '#ff4040' };

export function render(s, els) {
  const p = s.player, region = regionAt(p.x, p.y);
  els.seedline.innerHTML =
    `seed <b>${esc(s.seed)}</b> · turn <b>${s.turn}</b> · region <b>${region}/9 ${REGIONS[region].name}</b>` +
    ` · ${REGIONS[region].alt} m · weather <b>${s.weather.kind}</b>` +
    (s.weather.forecast === 'wind' && s.weather.gust
      ? ` · <b style="color:#ffb59d">gust forecast!</b>` : ` · next: ${s.weather.forecast}`);
  els.banner.style.display = s.banner ? 'block' : 'none';
  els.banner.textContent = s.banner;
  els.map.innerHTML = mapHtml(s);
  els.quest.innerHTML = questHtml(s);
  els.encounter.innerHTML = encounterHtml(s);
  els.status.innerHTML = statusHtml(s);
  els.regions.innerHTML = regionsHtml(s);
  const lines = s.log.slice(-3);
  els.log.innerHTML = lines.map((l, i) =>
    `<div class="${i === lines.length - 1 ? 'new' : 'old'}">${esc(l)}</div>`).join('');
  els.keys.innerHTML =
    '<b>arrows/hjkl/yubn</b> move &amp; attack · <b>.</b> rest · <b>B</b> brace · ' +
    '<b>F</b> throw ration · <b>E</b> eat · <b>Q</b> tonic · <b>Enter</b> quest · ' +
    '<b>shift+N</b> new seed · art: original ASCII, drawn in code';
  if (s.over) showOutcome(s, els);
}

function mapHtml(s) {
  const p = s.player, q = s.world.quest;
  const itemAt = new Map(s.world.items.map((it) => [idx(it.x, it.y), it]));
  const rows = [];
  for (let y = 0; y < H; y++) {
    let row = '';
    for (let x = 0; x < W; x++) {
      const i = idx(x, y);
      if (!s.seen.has(i)) { row += '<span style="color:#16222f"> </span>'; continue; }
      const dim = !s.visible.has(i);
      let glyph, color;
      const foe = s.visible.has(i) ? creatureAt(s, x, y) : null;
      if (x === p.x && y === p.y) { glyph = '@'; color = '#ffffff'; }
      else if (foe) { glyph = foe.glyph; color = CREATURE_COLOR[foe.kind]; }
      else if (x === s.world.home.x && y === s.world.home.y) { glyph = '⌂'; color = '#57cc99'; }
      else if (q.kind === 'relic' && !p.carrying && x === q.target.x && y === q.target.y) { glyph = '◆'; color = '#ffd94d'; }
      else if (itemAt.has(i) && s.visible.has(i)) {
        const it = itemAt.get(i);
        glyph = it.glyph; color = it.gear ? '#ffe9a8' : '#a8e063';
      } else {
        [glyph, color] = TILE_STYLE[tileAt(s, x, y)] || ['?', '#f0f'];
        // Region borders: faint ticks where regions meet, so 1-9 reads.
        if ((x % 19 === 0 || y % 11 === 0) && glyph === '.') color = '#46617c';
      }
      row += `<span style="color:${dim ? shade(color) : color}${x === p.x && y === p.y ? ';background:#8a6d1f;border-radius:2px' : ''}">${glyph}</span>`;
    }
    rows.push(row);
  }
  return rows.join('\n');
}

function questHtml(s) {
  const q = s.world.quest, p = s.player;
  const stage = s.questDone
    ? (q.kind === 'relic' && p.carrying ? '◆ Relic carried — RETURN to the trailhead ⌂ in region 1, through the changed pass!'
       : 'Quest done — RETURN to the trailhead ⌂ in region 1, through the changed pass!')
    : q.verb;
  return `<h2>QUEST · SEED ${esc(s.seed)} · ONE QUEST PER SEED</h2>
    <div class="goal">${q.title} — target region ${q.targetRegion}/9 (${REGIONS[q.targetRegion].name})</div>
    <div>${stage}</div>
    <div class="clue">🔎 ${esc(q.clueText)}</div>`;
}

function encounterHtml(s) {
  const foe = nearestThreat(s);
  if (!foe) return `<h2>ENCOUNTER</h2><div>No creature near. The pass is quiet — for now.
    Creatures telegraph their next move here, one turn ahead.</div>`;
  const def = CREATURES[foe.kind];
  const p = s.player;
  const opts = [];
  if (foe.intent.kind === 'charge') {
    opts.push('<b>step sideways</b> out of its line — it crashes past, stunned');
    opts.push('<b>B brace</b> — half damage, no knockback');
    if (['wolf', 'beast'].includes(foe.kind)) opts.push(`<b>F throw ration</b> (${p.rations} left) — it stops to eat 3 turns`);
    opts.push('<b>move onto it</b> — strike first' + (p.gear.axe ? ' with the ice axe' : ''));
  } else if (foe.intent.kind === 'attack') {
    opts.push('<b>B brace</b>', '<b>step away</b>', '<b>strike it</b> (move onto it)');
    if (['wolf', 'marmot'].includes(foe.kind)) opts.push('<b>F throw ration</b> to distract it');
  } else {
    opts.push('<b>keep distance</b>', '<b>strike first</b>', '<b>B brace</b> if it closes in');
  }
  return `<h2>ENCOUNTER — IT MOVES NEXT, YOU CHOOSE NOW</h2>
    <div class="intent">${foe.glyph} ${esc(foe.intent.text)} <span style="color:#9fb4c7">(${foe.hp}/${foe.maxHp} hp)</span></div>
    <div>${esc(def.blurb)}</div>
    <div class="opts">Your move: ${opts.join(' · ')}</div>`;
}

function statusHtml(s) {
  const p = s.player;
  const bar = (id, v, max) => `<span class="bar" id="${id}"><i style="width:${Math.max(0, Math.round(100 * v / max))}%"></i></span> ${Math.max(0, v)}/${max}`;
  const gear = Object.entries(GEAR).map(([kind, g]) =>
    `<span class="${p.gear[kind] ? 'gear-on' : 'gear-off'}">${g.glyph} ${g.name}${p.gear[kind] ? ' ✓' : ''}</span>`).join(' · ');
  return `<h2>ADVENTURER @ · SIGHT ${sightRadius(s)}${regionAt(p.x, p.y) === 6 && !p.gear.lantern ? ' (dark cave!)' : ''}</h2>
    <div>HP ${bar('hp', p.hp, p.maxHp)}&nbsp; stamina ${bar('stam', p.stamina, p.maxStamina)}&nbsp; warmth ${bar('warm', p.warmth, p.maxWarmth)}</div>
    <div>rations o ×${p.rations} · tonics ! ×${p.tonics}${p.carrying ? ' · <b style="color:#ffd94d">carrying ◆ Sun Relic</b>' : ''}</div>
    <div>Gear gates danger: ${gear}</div>`;
}

function regionsHtml(s) {
  const here = regionAt(s.player.x, s.player.y);
  return [7, 8, 9, 4, 5, 6, 1, 2, 3].map((n) =>
    `<div class="${n === here ? 'here' : s.visitedRegions.has(n) ? 'seen' : ''}">${n} ${REGIONS[n].name}${n === s.world.quest.targetRegion ? ' ◆' : ''}${n === here ? ' @' : ''}</div>`).join('');
}

function showOutcome(s, els) {
  const q = s.world.quest, p = s.player;
  els.overlay.style.display = 'flex';
  els.overlayCard.innerHTML = `
    <h2>${s.over.win ? '🏔 THE MOUNTAIN LETS YOU GO' : '💀 THE PASS KEEPS YOU'}</h2>
    <pre>        /\\        /\\
       /  \\  /\\  /  \\     seed ${esc(s.seed)}
      / /\\ \\/  \\/ /\\ \\    ${q.title}
     /_/  \\_\\  /_/  \\_\\</pre>
    <div>${esc(s.over.text)}</div>
    <div>Outcome: <b>${s.over.win ? 'QUEST COMPLETE — returned home' : 'DIED — run over'}</b> ·
      turns ${s.turn} · regions visited ${s.visitedRegions.size}/9 ·
      creatures driven off ${s.kills} · hp left ${Math.max(0, p.hp)}/${p.maxHp}</div>
    <div>Gear carried: ${Object.keys(GEAR).filter((k) => p.gear[k]).map((k) => GEAR[k].name).join(', ') || 'none'} ·
      pass changed on the way back: ${s.world.changed ? 'yes — avalanche, risen river, storm' : 'never reached'}</div>
    <div style="color:#9fb4c7">Press <b>N</b> for a new seed, or reload with ?seed=yourword.
      Art: original ASCII drawn in code — no asset packs, nothing borrowed.</div>`;
}

function shade(hex) { // remembered tiles: dimmer, still legible
  const n = parseInt(hex.slice(1), 16);
  const r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
  return `rgb(${Math.round(r * 0.62)},${Math.round(g * 0.62)},${Math.round(b * 0.62)})`;
}
export const esc = (t) => String(t).replace(/[&<>"]/g, (c) =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
