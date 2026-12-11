// render.js — draws the ASCII pass and the side panel. The map reads at a
// glance: one glyph per tile, colour by meaning, and a panel that always
// names the seed, region x/9, quest, clue, gear and HP.

import { W, H, REGION_NAMES, GEAR, regionIndexAt } from './world.js';
import { TERRAIN, intentLabel, encounterOptions } from './combat.js';

const TILE_CLASS = {
  '^': 'ridge', '#': 'rock', 'T': 'pine', '~': 'water', ':': 'scree',
  '=': 'trail', '.': 'ground', '%': 'ice', '_': 'chasm', '"': 'gale',
  'R': 'rockfall', '?': 'clue', '*': 'relic', '&': 'shrine',
};

export function esc(text) {
  return String(text).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
}

export function mapHtml(state) {
  const { world, player } = state;
  const itemAt = new Map(world.items.filter((i) => !i.taken).map((i) => [`${i.x},${i.y}`, i]));
  const foeAt = new Map(world.enemies.filter((e) => e.alive).map((e) => [`${e.x},${e.y}`, e]));
  let html = '';
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const key = `${x},${y}`;
      if (player.x === x && player.y === y) {
        html += '<span class="hero">@</span>';
      } else if (foeAt.has(key)) {
        const foe = foeAt.get(key);
        html += `<span class="${foe.boss ? 'boss' : 'foe'}">${foe.glyph}</span>`;
      } else if (itemAt.has(key)) {
        html += `<span class="gear">${GEAR[itemAt.get(key).kind].glyph}</span>`;
      } else {
        const t = world.tiles[y][x];
        html += `<span class="${TILE_CLASS[t] || 'ground'}">${esc(t)}</span>`;
      }
    }
    html += '\n';
  }
  return html;
}

function hpBar(player) {
  const filled = Math.max(0, Math.round((player.hp / player.maxHp) * 16));
  return '█'.repeat(filled) + '░'.repeat(16 - filled);
}

export function panelHtml(state) {
  const { world, player } = state;
  const region = regionIndexAt(player.x, player.y);
  const ground = world.tiles[player.y][player.x];
  const gearList = [...player.gear].map((g) => `${GEAR[g].glyph} ${GEAR[g].name}`).join(' · ') || 'none yet';
  const changed = world.changed
    ? `<div class="changed">⚠ THE PASS HAS CHANGED<br>${world.changeLog.map(esc).join('<br>')}<br>Changed regions: ${[...world.changedRegions].sort().map((r) => r + 1).join(', ')}</div>`
    : '';
  const encounter = state.encounter && state.encounter.alive
    ? encounterHtml(state)
    : `<div class="box"><b>Ground:</b> ${esc(TERRAIN[ground]?.name || ground)}${TERRAIN[ground]?.note ? ` — ${esc(TERRAIN[ground].note)}` : ''}<br>
       <b>Move</b> arrows / hjkl · <b>.</b> wait · bump a foe to fight<br>
       <b>1–4</b> answer a foe's telegraphed intent<br>
       Death ends the run. <b>N</b> new seed.</div>`;
  return `
    <div class="seed">Seed <b>${esc(world.seedText)}</b> · Turn ${state.turn}</div>
    <div class="region">Region ${region + 1}/9 — ${esc(REGION_NAMES[region])}${world.changedRegions.has(region) ? ' <span class="changed-tag">CHANGED</span>' : ''}</div>
    <div class="visited">Regions visited: ${state.visited.size}/9 ${REGION_NAMES.map((_, i) => state.visited.has(i) ? '▣' : '▢').join(' ')}</div>
    <div class="hp">HP ${player.hp}/${player.maxHp} <span class="bar">${hpBar(player)}</span>${player.focus ? ' · FOCUS' : ''}</div>
    <div class="box quest"><b>QUEST — ${esc(world.quest.title)}</b><br>${esc(world.quest.goal)}${state.objectiveDone ? '<br><b>Objective done — get home to Ember Gate!</b>' : ''}</div>
    <div class="box clue"><b>CLUE</b><br>${state.clueKnown ? esc(world.clue) : 'A weathered tablet (?) in Tablet Hollow tells the truth of this seed.'}</div>
    <div class="box"><b>GEAR</b> ${esc(gearList)}</div>
    ${changed}
    ${encounter}
    <div class="log">${state.log.slice(-3).map(esc).join('<br>')}</div>
    <div class="legend">@ you · ^ ridge · = trail · T pine · : scree · ~ meltwater · % ice · _ chasm · " gale · R rockfall</div>`;
}

function encounterHtml(state) {
  const foe = state.encounter;
  const ground = state.world.tiles[state.player.y][state.player.x];
  const options = encounterOptions(state.player, foe, ground, state.retreatTile);
  return `<div class="box encounter">
    <b>ENCOUNTER — ${esc(foe.name)} (${foe.glyph}) HP ${foe.hp}/${foe.maxHp}</b><br>
    Intent: <b class="intent">${esc(intentLabel(foe))}</b><br>
    <i>${esc(foe.note)}</i><br>
    ${options.map((o) => `<b>[${o.key}] ${esc(o.name)}</b> — ${esc(o.detail)}`).join('<br>')}
  </div>`;
}

export function outcomeHtml(state) {
  const { world, player } = state;
  const won = state.outcome === 'victory';
  return `<div class="outcome">
    <div class="outcome-title">${won ? 'QUEST COMPLETE — THE MOUNTAIN LETS YOU PASS' : 'RUN ENDED — YOU FELL IN THE PASS'}</div>
    <div class="outcome-body">
      Outcome: <b>${won ? 'Victory' : 'Death'}</b> · Seed <b>${esc(world.seedText)}</b><br>
      Quest: ${esc(world.quest.title)} — ${state.objectiveDone || won ? 'objective done' : 'objective not reached'}<br>
      Turns ${state.turn} · Regions visited ${state.visited.size}/9 · Foes defeated ${state.kills}<br>
      Gear carried: ${[...player.gear].map((g) => GEAR[g].name).join(', ') || 'none'}<br>
      ${won ? 'You crossed nine regions, read the true clue, and came home through a changed pass.'
            : `Death ends the run: the pass keeps its secret this seed. Region ${regionIndexAt(player.x, player.y) + 1}/9, ${esc(REGION_NAMES[regionIndexAt(player.x, player.y)])}.`}
      <br><br>Press <b>N</b> for a new seed, <b>R</b> to retry this seed.
    </div>
    <div class="credits">Credits: When the Mountain Calls — original ASCII art &amp; code, no external assets. Built for make.fun.</div>
  </div>`;
}
