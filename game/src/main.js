// main.js — game state and keyboard turns. Movement, gear pickups, the
// clue tablet, hazard gating, encounter answers (1-4), the changed pass
// on the return journey, and death or victory ending the run.

import { buildWorld, changeThePass, regionIndexAt, GEAR, REGION_NAMES } from './world.js';
import { TERRAIN, nextIntent, strikeDamage, incomingDamage, gearTrick } from './combat.js';
import { mapHtml, panelHtml, outcomeHtml } from './render.js';

const params = new URLSearchParams(location.search);
const mapEl = document.getElementById('map');
const panelEl = document.getElementById('panel');
const bannerEl = document.getElementById('banner');

export function newRun(seedText) {
  const world = buildWorld(seedText);
  return {
    world,
    player: {
      x: world.start.x, y: world.start.y,
      hp: 24, maxHp: 24, gear: new Set(), charges: 3,
      focus: false, bracing: false,
    },
    turn: 0, visited: new Set([0]), clueKnown: false,
    objectiveDone: false, channel: 0, kills: 0,
    encounter: null, retreatTile: null, outcome: null,
    log: [`The mountain calls. Seed ${seedText}: ${world.quest.title}.`],
  };
}

let state = newRun(params.get('seed') || 'MOUNTAIN-7');

function say(text) {
  state.log.push(text);
  if (state.log.length > 30) state.log.shift();
}

function foeAt(x, y) {
  return state.world.enemies.find((e) => e.alive && e.x === x && e.y === y);
}

function passable(x, y) {
  const t = state.world.tiles[y]?.[x];
  if (!t || t === '^' || t === '#' || t === 'R') return false;
  const needs = TERRAIN[t]?.needs;
  if (needs && !state.player.gear.has(needs)) {
    say(`The ${TERRAIN[t].name} bars you — you need the ${GEAR[needs].name}. Gear gates danger here.`);
    return false;
  }
  return true;
}

function refreshEncounter() {
  const { player, world } = state;
  const adjacent = world.enemies.filter(
    (e) => e.alive && Math.abs(e.x - player.x) + Math.abs(e.y - player.y) === 1,
  );
  state.encounter = adjacent[0] || null;
  state.retreatTile = null;
  for (const [dx, dy] of [[0, -1], [0, 1], [-1, 0], [1, 0]]) {
    const t = world.tiles[player.y + dy]?.[player.x + dx];
    if ((t === 'T' || t === '~' || t === ':') && !foeAt(player.x + dx, player.y + dy)) {
      state.retreatTile = t;
      state.retreatTo = { x: player.x + dx, y: player.y + dy };
      break;
    }
  }
}

function draw() {
  mapEl.innerHTML = mapHtml(state);
  panelEl.innerHTML = state.outcome ? outcomeHtml(state) : panelHtml(state);
  bannerEl.textContent = state.outcome
    ? (state.outcome === 'victory' ? '★ QUEST COMPLETE ★' : '✚ RUN ENDED ✚')
    : state.world.changed && state.objectiveDone
      ? 'THE PASS HAS CHANGED — find your way home'
      : 'WHEN THE MOUNTAIN CALLS';
}

function endRun(outcome) {
  state.outcome = outcome;
  say(outcome === 'victory' ? 'You are home. The mountain lets you pass.' : 'You fall. Death ends the run.');
}

function completeObjective() {
  if (state.objectiveDone) return;
  state.objectiveDone = true;
  changeThePass(state.world);
  say('Objective done! Behind you, the pass changes: rockfall, flood, fresh tracks.');
}

function afterPlayerAction() {
  const { world, player } = state;
  state.turn++;
  state.visited.add(regionIndexAt(player.x, player.y));

  // Pickups and places.
  for (const item of world.items) {
    if (!item.taken && item.x === player.x && item.y === player.y) {
      item.taken = true;
      player.gear.add(item.kind);
      say(`Found ${GEAR[item.kind].glyph} ${GEAR[item.kind].name} — ${GEAR[item.kind].use}.`);
    }
  }
  const ground = world.tiles[player.y][player.x];
  if (ground === '?' && !state.clueKnown) {
    state.clueKnown = true;
    say('You read the tablet. The clue is true for this seed.');
  }
  if (ground === '*' && world.questKind === 'relic' && !state.objectiveDone) {
    world.tiles[player.y][player.x] = '.';
    completeObjective();
    say('You take the Dawn Relic. Now carry it home to Ember Gate.');
  }
  if (ground === '&' && world.questKind === 'curse' && !state.objectiveDone) {
    if (player.gear.has('salt')) {
      state.channel++;
      say(`Channelling at the shrine… ${state.channel}/3`);
      if (state.channel >= 3) {
        completeObjective();
        say('The Hush Curse breaks like thin ice. Get home!');
      }
    } else {
      say('The curse shrine repels you — bring the Salt Charm (s).');
    }
  }
  if (state.objectiveDone && player.x <= 2 && regionIndexAt(player.x, player.y) === 0) {
    endRun('victory');
    draw();
    return;
  }

  // Foes act on their telegraphed intent.
  for (const foe of world.enemies) {
    if (!foe.alive) continue;
    const dist = Math.abs(foe.x - player.x) + Math.abs(foe.y - player.y);
    if (dist > 7) continue;
    if (foe.blind > 0) foe.blind--;
    if (foe.snared > 0) { foe.snared--; nextIntent(foe); continue; }
    if (dist === 1) {
      const dmg = incomingDamage(player, foe, world.tiles[player.y][player.x]);
      if (foe.intent === 'strike') {
        const groundNow = world.tiles[player.y][player.x];
        if (groundNow === ':' && !player.gear.has('crampons') && (state.turn + foe.x) % 2 === 0) {
          say(`The ${foe.name} lunges — and slips on the scree! No damage.`);
        } else if (dmg > 0) {
          player.hp -= dmg;
          say(`The ${foe.name} hits you for ${dmg}${player.bracing ? ' (braced)' : ''}.`);
        } else {
          say(`The ${foe.name}'s blow glances off your ground and gear.`);
        }
        foe.woundUp = false;
      }
      if (foe.intent === 'windup') foe.woundUp = true;
      nextIntent(foe);
    } else if (foe.intent !== 'guard') {
      const slow = world.tiles[foe.y][foe.x] === '~';
      if (!(slow && state.turn % 2 === 0)) {
        const dx = Math.sign(player.x - foe.x);
        const dy = Math.sign(player.y - foe.y);
        const tries = Math.abs(player.x - foe.x) > Math.abs(player.y - foe.y)
          ? [[dx, 0], [0, dy]] : [[0, dy], [dx, 0]];
        for (const [mx, my] of tries) {
          const nx = foe.x + mx, ny = foe.y + my;
          const t = world.tiles[ny]?.[nx];
          if (t && t !== '^' && t !== '#' && t !== 'R' && !TERRAIN[t]?.needs
              && !foeAt(nx, ny) && !(nx === player.x && ny === player.y)) {
            foe.x = nx; foe.y = ny;
            break;
          }
        }
      }
      if (Math.abs(foe.x - player.x) + Math.abs(foe.y - player.y) === 1) nextIntent(foe);
    } else {
      nextIntent(foe);
    }
  }
  player.bracing = false;
  if (player.hp <= 0) {
    player.hp = 0;
    endRun('death');
  }
  refreshEncounter();
  draw();
}

function attack(foe, bonus = 0) {
  const dmg = strikeDamage(state.player, foe) + bonus;
  foe.hp -= dmg;
  state.player.focus = false;
  say(`You strike the ${foe.name} for ${dmg}.`);
  if (foe.hp <= 0) {
    foe.alive = false;
    state.kills++;
    say(`The ${foe.name} is defeated.`);
    if (foe.boss && state.world.questKind === 'beast') {
      completeObjective();
      say('The Pass Beast is driven out! Get home through the changed pass.');
    }
  }
}

function answerEncounter(choice) {
  const foe = state.encounter;
  if (!foe || !foe.alive) return;
  const player = state.player;
  if (choice === '1') {
    attack(foe);
  } else if (choice === '2') {
    player.bracing = true;
    player.focus = true;
    say('You brace behind your gear and gather Focus.');
  } else if (choice === '3') {
    const trick = gearTrick(player, foe);
    if (trick.kind === 'lantern') {
      player.charges--;
      foe.blind = 2;
      say('Lantern flare! The foe is blinded and exposed.');
    } else if (trick.kind === 'rope') {
      foe.snared = 2;
      say('Rope snare! The foe cannot move this turn.');
    } else if (trick.kind === 'salt') {
      foe.hp -= 4;
      say('Salt burns the wight for 4.');
      if (foe.hp <= 0) { foe.alive = false; state.kills++; say('The wight dissolves.'); }
    } else if (trick.kind === 'pike') {
      attack(foe, 2);
      say('Pike thrust from reach — it cannot reply.');
      state.turn++;
      refreshEncounter();
      draw();
      return;
    } else {
      say('No useful gear yet — the pass provides, if you search it.');
      draw();
      return;
    }
  } else if (choice === '4') {
    if (state.retreatTo) {
      player.x = state.retreatTo.x;
      player.y = state.retreatTo.y;
      say(`You retreat onto ${TERRAIN[state.retreatTile].name}. Terrain changes the fight.`);
    } else {
      say('No cover beside you — you step back and give ground.');
      player.x = Math.max(1, player.x - 1);
    }
  }
  afterPlayerAction();
}

function move(dx, dy) {
  const nx = state.player.x + dx;
  const ny = state.player.y + dy;
  const foe = foeAt(nx, ny);
  if (foe) {
    state.encounter = foe;
    attack(foe);
    afterPlayerAction();
    return;
  }
  if (!passable(nx, ny)) { draw(); return; }
  state.player.x = nx;
  state.player.y = ny;
  const region = regionIndexAt(nx, ny);
  if (!state.visited.has(region)) say(`Region ${region + 1}/9 — ${REGION_NAMES[region]}.`);
  afterPlayerAction();
}

document.addEventListener('keydown', (event) => {
  const key = event.key.toLowerCase();
  if (key === 'n') {
    const seed = 'PASS-' + Math.floor(Math.random() * 90000 + 10000);
    state = newRun(seed);
    refreshEncounter(); draw();
    return;
  }
  if (key === 'r' && state.outcome) {
    state = newRun(state.world.seedText);
    refreshEncounter(); draw();
    return;
  }
  if (state.outcome) return;
  const moves = {
    arrowup: [0, -1], k: [0, -1], arrowdown: [0, 1], j: [0, 1],
    arrowleft: [-1, 0], h: [-1, 0], arrowright: [1, 0], l: [1, 0],
  };
  if (moves[key]) {
    event.preventDefault();
    move(...moves[key]);
  } else if (key === '.' || key === ' ') {
    say('You wait, listening to the mountain.');
    afterPlayerAction();
  } else if (['1', '2', '3', '4'].includes(key)) {
    answerEncounter(key);
  }
});

// Deterministic staged scenes for screenshots (?scene=cover|encounter|
// changed|end): the same game code, arranged into a legible moment.
function stageScene(scene) {
  const { world, player } = state;
  if (scene === 'cover') {
    player.x = 45; player.y = 4;
    player.gear = new Set(['lantern', 'crampons']);
    state.clueKnown = true;
    state.visited = new Set([0, 1, 2]);
    state.turn = 41;
    say('Tablet read. Crampons bite the summit icefall.');
    say('Region 3/9 — Tablet Hollow. The summit waits beyond Gale Notch.');
  } else if (scene === 'encounter') {
    player.x = 28; player.y = 13;
    player.hp = 17;
    player.gear = new Set(['lantern', 'crampons', 'rope']);
    state.clueKnown = true;
    state.visited = new Set([0, 1, 3, 4]);
    state.turn = 63;
    world.tiles[13][27] = 'T';
    const foe = world.enemies.find((e) => e.alive);
    Object.assign(foe, {
      glyph: 'h', name: 'rockhound', x: 29, y: 13, hp: 9, maxHp: 11,
      dmg: 3, intent: 'windup', blind: 0, snared: 0,
      note: 'lunges after a wind-up; scree makes it slip, pine cover blunts it',
    });
    say('A rockhound winds up a heavy lunge — choose your answer.');
  } else if (scene === 'changed') {
    world.tiles[world.summit.y][world.summit.x] = '.';
    completeObjective();
    player.x = 28; player.y = 13;
    player.hp = 14;
    player.gear = new Set(['lantern', 'crampons', 'rope', 'cloak']);
    state.clueKnown = true;
    state.visited = new Set([0, 1, 2, 3, 4, 5, 6, 7, 8]);
    state.turn = 128;
    // Make the change unmissable around the player.
    world.tiles[12][24] = 'R'; world.tiles[12][25] = 'R'; world.tiles[12][26] = 'R';
    world.tiles[14][30] = '~'; world.tiles[14][31] = '~'; world.tiles[15][30] = '~';
    world.changedRegions.add(4);
    say('ROCKFALL (R) seals the old trail; FLOOD (~) covers low ground.');
    say('FRESH TRACKS behind you — the return journey is a new pass.');
  } else if (scene === 'end') {
    player.gear = new Set(['lantern', 'crampons', 'rope', 'cloak']);
    state.clueKnown = true;
    state.objectiveDone = true;
    state.visited = new Set([0, 1, 2, 3, 4, 5, 6, 7, 8]);
    state.turn = 171;
    state.kills = 6;
    player.hp = 9;
    changeThePass(world);
    endRun('victory');
  }
  refreshEncounter();
  draw();
}

const scene = params.get('scene');
if (scene) stageScene(scene);
else { refreshEncounter(); draw(); }
