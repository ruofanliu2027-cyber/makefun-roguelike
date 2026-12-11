// world.js — builds the seeded mountain pass: nine connected regions in a
// 3x3 grid, ridge walls with gates between them, one quest per seed, a true
// clue tablet, gear that gates danger, and the changed pass on the way back.

import { makeRng, questForSeed } from './rng.js';

export const W = 57;
export const H = 27;
export const REGION_W = 19;
export const REGION_H = 9;

export const REGION_NAMES = [
  'Ember Gate', 'Pine Shoulder', 'Tablet Hollow',
  'Meltwater Steps', 'Scree Bowl', 'Gale Notch',
  'Ashen Terraces', 'Icefall Gallery', 'The Listening Summit',
];

export const QUESTS = {
  relic: {
    title: 'Recover the Dawn Relic',
    goal: 'Take the Dawn Relic (*) on the summit, then carry it back to Ember Gate.',
    gear: 'crampons',
    hazard: '%',
    hazardName: 'icefall',
  },
  curse: {
    title: 'Break the Hush Curse',
    goal: 'Reach the summit shrine (&) with the Salt Charm, channel 3 turns, then return to Ember Gate.',
    gear: 'salt',
    hazard: '"',
    hazardName: 'gale wall',
  },
  beast: {
    title: 'Drive Out the Pass Beast',
    goal: 'Cross the chasm to the summit, defeat the Pass Beast (B), then return to Ember Gate.',
    gear: 'rope',
    hazard: '_',
    hazardName: 'chasm',
  },
};

export const GEAR = {
  lantern: { glyph: '!', name: 'Storm Lantern', use: 'flare: blind a foe, it misses and is exposed' },
  crampons: { glyph: 'i', name: 'Crampons', use: 'cross icefall %; firm footing on scree' },
  rope: { glyph: 'r', name: 'Climbing Rope', use: 'cross chasm _; snare a foe for a turn' },
  cloak: { glyph: 'k', name: 'Gale Cloak', use: 'cross gale wall "; shrug off wind strikes' },
  pike: { glyph: 'p', name: 'Iron Pike', use: '+3 strike damage, +5 against the Beast' },
  salt: { glyph: 's', name: 'Salt Charm', use: 'break the curse; burn wights for 4' },
};

export function regionIndexAt(x, y) {
  const col = Math.min(2, Math.floor(x / REGION_W));
  const row = Math.min(2, Math.floor(y / REGION_H));
  return row * 3 + col;
}

export function regionCenter(index) {
  return {
    x: (index % 3) * REGION_W + 9,
    y: Math.floor(index / 3) * REGION_H + 4,
  };
}

const ENEMY_KINDS = [
  { glyph: 'h', name: 'rockhound', hp: 7, dmg: 2, note: 'lunges after a wind-up; scree makes it slip' },
  { glyph: 'c', name: 'ash crow', hp: 5, dmg: 2, note: 'guards, then dives; pine cover blunts it' },
  { glyph: 'w', name: 'toll-wight', hp: 10, dmg: 3, note: 'slow heavy toll; salt burns it' },
  { glyph: 'g', name: 'slope goat', hp: 6, dmg: 3, note: 'charges in a line; meltwater slows it' },
];

export function buildWorld(seedText) {
  const rng = makeRng(seedText);
  const questKind = questForSeed(seedText);
  const quest = QUESTS[questKind];
  const tiles = [];
  for (let y = 0; y < H; y++) {
    const row = [];
    for (let x = 0; x < W; x++) {
      let t = '.';
      if (x === 0 || y === 0 || x === W - 1 || y === H - 1) t = '^';
      else if (x % REGION_W === 0 || y % REGION_H === 0) t = '^';
      else {
        const r = rng.next();
        if (r < 0.10) t = 'T';
        else if (r < 0.16) t = '#';
        else if (r < 0.23) t = ':';
        else if (r < 0.27) t = '~';
      }
      row.push(t);
    }
    tiles.push(row);
  }

  // Gates through every ridge, so all nine regions connect.
  const gates = [];
  for (let band = 0; band < 3; band++) {
    for (const gx of [REGION_W, REGION_W * 2]) {
      const gy = band * REGION_H + rng.int(2, REGION_H - 3);
      tiles[gy][gx] = '=';
      gates.push({ x: gx, y: gy });
    }
    for (const gy of [REGION_H, REGION_H * 2]) {
      const gx = band * REGION_W + rng.int(2, REGION_W - 3);
      tiles[gy][gx] = '=';
      gates.push({ x: gx, y: gy });
    }
  }

  // A legible trail linking region centres through the gates.
  const carve = (x0, y0, x1, y1) => {
    let x = x0, y = y0;
    while (x !== x1) { if (tiles[y][x] !== '^') tiles[y][x] = '='; x += Math.sign(x1 - x); }
    while (y !== y1) { if (tiles[y][x] !== '^') tiles[y][x] = '='; y += Math.sign(y1 - y); }
    if (tiles[y][x] !== '^') tiles[y][x] = '=';
  };
  const centres = REGION_NAMES.map((_, i) => regionCenter(i));
  for (let i = 0; i < 9; i++) {
    if (i % 3 < 2) carve(centres[i].x, centres[i].y, centres[i + 1].x, centres[i + 1].y);
    if (i < 6) carve(centres[i].x, centres[i].y, centres[i + 3].x, centres[i + 3].y);
  }
  for (const g of gates) {
    tiles[g.y][g.x] = '=';
    // Keep every gate mouth clear so no region can be sealed by rubble.
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const t = tiles[g.y + dy]?.[g.x + dx];
      if (t && t !== '^') tiles[g.y + dy][g.x + dx] = '=';
    }
  }

  // Gear found in the pass, placed before the danger it gates.
  const items = [];
  const gearPlan = [
    ['lantern', 0], ['crampons', 1], ['rope', 3],
    ['cloak', 4], ['pike', 5], ['salt', 6],
  ];
  for (const [kind, region] of gearPlan) {
    const c = centres[region];
    const spot = findFloor(tiles, c.x + rng.int(-5, 5), c.y + rng.int(-2, 2));
    items.push({ kind, x: spot.x, y: spot.y, taken: false });
  }

  // The true clue: a weathered tablet in region 3, always accurate.
  const tabletSpot = findFloor(tiles, centres[2].x, centres[2].y);
  tiles[tabletSpot.y][tabletSpot.x] = '?';
  const clue = questKind === 'relic'
    ? 'Tablet: "The Dawn Relic (*) waits behind the icefall % on the Listening Summit. Crampons (i) in Pine Shoulder bite that ice. The way home will not be the way you came."'
    : questKind === 'curse'
      ? 'Tablet: "The Hush Curse coils at the summit shrine (&) behind a gale wall. Bring the Salt Charm (s) from the Ashen Terraces and channel 3 turns. The way home will not be the way you came."'
      : 'Tablet: "The Pass Beast (B) dens beyond the summit chasm _. The Climbing Rope (r) in the Meltwater Steps crosses it; the Iron Pike (p) wounds it deepest. The way home will not be the way you came."';

  // Quest target on the summit, ringed by the hazard its gear gates.
  const summit = centres[8];
  for (let dy = -2; dy <= 2; dy++) {
    for (let dx = -3; dx <= 3; dx++) {
      const edge = Math.abs(dx) === 3 || Math.abs(dy) === 2;
      tiles[summit.y + dy][summit.x + dx] = edge ? quest.hazard : '.';
    }
  }
  tiles[summit.y][summit.x] = questKind === 'relic' ? '*' : questKind === 'curse' ? '&' : '.';

  // Ordinary foes, tougher deeper into the pass.
  const enemies = [];
  for (let region = 1; region < 9; region++) {
    const count = region === 8 ? 1 : rng.int(1, 2);
    for (let n = 0; n < count; n++) {
      const c = centres[region];
      const spot = findFloor(tiles, c.x + rng.int(-7, 7), c.y + rng.int(-3, 3));
      const kind = ENEMY_KINDS[rng.int(0, ENEMY_KINDS.length - 1)];
      const depth = Math.floor(region / 3);
      enemies.push({
        ...kind, x: spot.x, y: spot.y,
        hp: kind.hp + depth * 2, maxHp: kind.hp + depth * 2,
        dmg: kind.dmg + depth, intent: 'stalk', intentTurns: rng.int(0, 2),
        blind: 0, snared: 0, alive: true, region,
      });
    }
  }
  if (questKind === 'beast') {
    enemies.push({
      glyph: 'B', name: 'Pass Beast', hp: 26, maxHp: 26, dmg: 5,
      note: 'winds up a mauling blow; pike and brace answer it',
      x: summit.x, y: summit.y, intent: 'stalk', intentTurns: 0,
      blind: 0, snared: 0, alive: true, region: 8, boss: true,
    });
  }

  return {
    seedText, questKind, quest, tiles, items, enemies, clue,
    tablet: tabletSpot, summit, start: { x: 2, y: centres[0].y },
    changed: false, changedRegions: new Set(), changeLog: [],
  };
}

function findFloor(tiles, x, y) {
  for (let r = 0; r < 12; r++) {
    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        const nx = x + dx, ny = y + dy;
        if (nx > 0 && ny > 0 && nx < W - 1 && ny < H - 1) {
          const t = tiles[ny][nx];
          if (t === '.' || t === '=' || t === ':') return { x: nx, y: ny };
        }
      }
    }
  }
  return { x: 2, y: 2 };
}

// The pass changes once the quest turns for home: rockfall seals old trail,
// meltwater floods low ground, and fresh tracks mean new foes behind you.
export function changeThePass(world) {
  if (world.changed) return;
  world.changed = true;
  const rng = makeRng(world.seedText + ':changed');
  let rockfalls = 0, floods = 0;
  for (let y = 1; y < H - 1; y++) {
    for (let x = 1; x < W - 1; x++) {
      const region = regionIndexAt(x, y);
      if (region === 8) continue;
      if (world.tiles[y][x] === '=' && rng.chance(0.05) && rockfalls < 14) {
        world.tiles[y][x] = 'R';
        world.changedRegions.add(region);
        rockfalls++;
      } else if (world.tiles[y][x] === '.' && rng.chance(0.03) && floods < 16) {
        world.tiles[y][x] = '~';
        world.changedRegions.add(region);
        floods++;
      }
    }
  }
  // Fresh tracks: two new foes now hunt the return route.
  for (const region of [4, 6]) {
    const c = regionCenter(region);
    const spot = findFloor(world.tiles, c.x + rng.int(-6, 6), c.y + rng.int(-2, 2));
    const kind = ENEMY_KINDS[rng.int(0, ENEMY_KINDS.length - 1)];
    world.enemies.push({
      ...kind, x: spot.x, y: spot.y, hp: kind.hp + 4, maxHp: kind.hp + 4,
      dmg: kind.dmg + 1, intent: 'stalk', intentTurns: 0,
      blind: 0, snared: 0, alive: true, region, freshTracks: true,
    });
    world.changedRegions.add(region);
  }
  world.changeLog = [
    'ROCKFALL (R) seals stretches of the old trail',
    'FLOOD: meltwater (~) spreads over low ground',
    'FRESH TRACKS: new foes hunt the return route',
  ];
}
