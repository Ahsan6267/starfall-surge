import assert from 'node:assert/strict';
import {
  SHIPS,
  META_UPGRADES,
  IN_RUN_UPGRADES,
  EVOLUTION_UPGRADES,
  GAME_MODES,
  ACHIEVEMENTS,
  BOSS_NAMES,
  DEFAULT_SAVE
} from '../game/src/data.js';

// Verify ships, modes, achievements
assert.equal(SHIPS.length, 3);
assert.equal(SHIPS[0].cost, 0);
assert.equal(GAME_MODES.length, 3);
assert.equal(ACHIEVEMENTS.length, 8);
for (const ship of SHIPS) {
  assert.ok(ship.stats.maxHp > 0 && ship.stats.speed > 0 && ship.stats.damage > 0);
}

// Verify meta upgrades
assert.equal(META_UPGRADES.length, 6);
for (const up of META_UPGRADES) {
  assert.ok(up.id in DEFAULT_SAVE.metaLevels, `Missing metaLevels key: ${up.id}`);
}

// Verify in-run & evolution upgrades apply cleanly to a mock player
assert.ok(IN_RUN_UPGRADES.length >= 16);
assert.equal(EVOLUTION_UPGRADES.length, 3);
for (const up of [...IN_RUN_UPGRADES, ...EVOLUTION_UPGRADES]) {
  const mockPlayer = {
    ...SHIPS[0].stats,
    hp: SHIPS[0].stats.maxHp,
    bulletScale: 1,
    critMult: 1.75,
    orbitBlades: 0,
    orbitDamage: 16,
    orbitRadius: 74,
    vortexEvolution: false,
    chainLevel: 0,
    stormEvolution: false,
    seekerCount: 0,
    meteorEvolution: false,
    novaLevel: 0,
    cryoLevel: 0,
    dashBombLevel: 0,
    siphonChance: 0,
    xpMult: 1,
    shardMult: 1
  };
  up.apply(mockPlayer);
  assert.ok(Number.isFinite(mockPlayer.damage) && mockPlayer.damage > 0, `Invalid damage after ${up.id}`);
}

assert.ok(BOSS_NAMES.length >= 4);
console.log('Data, modes, achievements & evolution checks PASSED:', {
  ships: SHIPS.length,
  modes: GAME_MODES.length,
  achievements: ACHIEVEMENTS.length,
  inRunUpgrades: IN_RUN_UPGRADES.length,
  evolutions: EVOLUTION_UPGRADES.length
});
