// combat.js — ordinary encounters as a real tactical choice. Every foe
// telegraphs its intent (stalk / wind-up / strike / guard); the player
// answers with strike, brace, a gear trick, or a retreat onto terrain
// that changes what the foe's next move does.

export const TERRAIN = {
  '.': { name: 'open ground', cover: 0 },
  '=': { name: 'trail', cover: 0 },
  'T': { name: 'pine cover', cover: 2, note: 'pine cover: -2 damage taken' },
  ':': { name: 'scree', cover: 0, note: 'scree: lunging foes may slip and miss' },
  '~': { name: 'meltwater', cover: 1, note: 'meltwater: foes are slowed, -1 damage' },
  '#': { name: 'boulder', cover: 0 },
  '^': { name: 'ridge', cover: 0 },
  '%': { name: 'icefall', cover: 0, needs: 'crampons' },
  '_': { name: 'chasm', cover: 0, needs: 'rope' },
  '"': { name: 'gale wall', cover: 0, needs: 'cloak' },
  'R': { name: 'fresh rockfall', cover: 0 },
  '?': { name: 'clue tablet', cover: 0 },
  '*': { name: 'Dawn Relic', cover: 0 },
  '&': { name: 'curse shrine', cover: 0 },
};

export function intentLabel(enemy) {
  if (enemy.blind > 0) return 'BLINDED — will miss';
  if (enemy.snared > 0) return 'SNARED — cannot move';
  return {
    stalk: 'STALKING — closing in',
    windup: `WINDING UP — heavy blow next turn (${enemy.dmg + 3})`,
    strike: `STRIKING — ${enemy.dmg} damage this turn`,
    guard: 'GUARDING — strikes against it are halved',
  }[enemy.intent];
}

export function nextIntent(enemy) {
  enemy.intentTurns++;
  const cycle = enemy.glyph === 'c'
    ? ['stalk', 'guard', 'strike']
    : ['stalk', 'windup', 'strike', 'guard'];
  enemy.intent = cycle[enemy.intentTurns % cycle.length];
}

export function strikeDamage(player, enemy) {
  let dmg = 4 + (player.focus ? 3 : 0);
  if (player.gear.has('pike')) dmg += enemy.boss ? 5 : 3;
  if (enemy.intent === 'guard' && enemy.blind === 0) dmg = Math.ceil(dmg / 2);
  if (enemy.blind > 0) dmg += 2;
  return dmg;
}

export function incomingDamage(player, enemy, groundTile) {
  if (enemy.blind > 0 || enemy.snared > 0) return 0;
  let dmg = enemy.intent === 'windup' ? 0
    : enemy.intent === 'strike' ? enemy.dmg + (enemy.woundUp ? 3 : 0)
    : 0;
  if (dmg === 0) return 0;
  dmg -= (TERRAIN[groundTile]?.cover || 0);
  if (player.bracing) dmg = Math.ceil(dmg / 3);
  if (player.gear.has('cloak') && enemy.glyph === 'c') dmg -= 1;
  return Math.max(0, dmg);
}

// The four answers shown in the encounter panel, with honest previews so
// the choice — not luck — decides how an ordinary fight ends.
export function encounterOptions(player, enemy, groundTile, retreatTile) {
  const strike = strikeDamage(player, enemy);
  const incoming = enemy.intent === 'windup' ? enemy.dmg + 3 : incomingDamage(player, enemy, groundTile);
  const gear = gearTrick(player, enemy);
  return [
    { key: '1', name: 'Strike', detail: `deal ${strike}${enemy.intent === 'guard' ? ' (guarded)' : ''}; take up to ${incoming}` },
    { key: '2', name: 'Brace', detail: `take only ~${Math.ceil(incoming / 3)} of ${incoming}, gain Focus (+3 next strike)` },
    { key: '3', name: gear.name, detail: gear.detail },
    {
      key: '4', name: 'Retreat to terrain',
      detail: retreatTile
        ? `step onto ${TERRAIN[retreatTile].name}: ${TERRAIN[retreatTile].note || 'breaks the foe\'s line'}`
        : 'no cover tile beside you — a plain step back',
    },
  ];
}

export function gearTrick(player, enemy) {
  if (player.gear.has('salt') && enemy.glyph === 'w') {
    return { kind: 'salt', name: 'Use gear: Salt Charm', detail: 'burn the wight for 4, no reply' };
  }
  if (player.gear.has('lantern') && player.charges > 0) {
    return { kind: 'lantern', name: 'Use gear: Lantern flare', detail: `blind it: it misses, your next strike +2 (${player.charges} flares left)` };
  }
  if (player.gear.has('rope')) {
    return { kind: 'rope', name: 'Use gear: Rope snare', detail: 'snare it for a turn and step free' };
  }
  if (player.gear.has('pike')) {
    return { kind: 'pike', name: 'Use gear: Pike thrust', detail: `deal ${strikeDamage(player, enemy) + 2} from reach, take nothing` };
  }
  return { kind: 'none', name: 'Use gear', detail: 'no useful gear yet — find some in the pass' };
}
