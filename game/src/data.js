/**
 * Starfall Surge — Ships, Meta-Upgrades, In-Run Upgrade Pool, and Enemy Definitions
 */

export const SHIPS = [
  {
    id: 'vanguard',
    name: 'Vanguard MK-I',
    role: 'Twin-Pulse Interceptor · Balanced Agility',
    colorPrimary: '#00f0ff',
    colorAccent: '#ffb800',
    cost: 0,
    stats: {
      maxHp: 110,
      speed: 285,
      damage: 18,
      fireInterval: 0.22,
      bulletSpeed: 740,
      projectiles: 2,
      spread: 0.08,
      pierce: 1,
      critChance: 0.08,
      dashCooldown: 2.2,
      magnetRadius: 115
    }
  },
  {
    id: 'nova',
    name: 'Nova Striker',
    role: 'Scatter-Burst Frigate · Wide Crowd Control',
    colorPrimary: '#ff52a8',
    colorAccent: '#ffd166',
    cost: 120,
    stats: {
      maxHp: 130,
      speed: 268,
      damage: 15,
      fireInterval: 0.29,
      bulletSpeed: 680,
      projectiles: 4,
      spread: 0.34,
      pierce: 1,
      critChance: 0.1,
      dashCooldown: 2.5,
      magnetRadius: 145
    }
  },
  {
    id: 'phantom',
    name: 'Phantom Lance',
    role: 'Piercing Rail-Fighter · Lethal Precision',
    colorPrimary: '#a855f7',
    colorAccent: '#00f0ff',
    cost: 280,
    stats: {
      maxHp: 95,
      speed: 318,
      damage: 32,
      fireInterval: 0.31,
      bulletSpeed: 980,
      projectiles: 1,
      spread: 0.02,
      pierce: 3,
      critChance: 0.22,
      dashCooldown: 1.85,
      magnetRadius: 125
    }
  }
];

export const META_UPGRADES = [
  { id: 'hull', name: 'Reinforced Hull', desc: '+15 Max Hull HP per rank', maxLevel: 5, baseCost: 25, stepCost: 25 },
  { id: 'damage', name: 'Plasma Core', desc: '+10% Weapon Damage per rank', maxLevel: 5, baseCost: 30, stepCost: 30 },
  { id: 'speed', name: 'Ion Thrusters', desc: '+6% Flight Speed per rank', maxLevel: 5, baseCost: 25, stepCost: 25 },
  { id: 'magnet', name: 'Tractor Array', desc: '+24px Gem Magnet Radius per rank', maxLevel: 5, baseCost: 20, stepCost: 20 },
  { id: 'crit', name: 'Targeting Matrix', desc: '+4% Critical Strike Chance per rank', maxLevel: 5, baseCost: 35, stepCost: 35 },
  { id: 'greed', name: 'Shard Extractor', desc: '+15% Star Shards & XP Gain per rank', maxLevel: 5, baseCost: 30, stepCost: 30 }
];

export const IN_RUN_UPGRADES = [
  {
    id: 'multishot',
    title: 'Multi-Barrel Array',
    icon: '✦',
    rarity: 'epic',
    tag: 'WEAPON',
    maxStack: 4,
    desc: '+1 Plasma Stream per shot & +10% damage',
    apply(p) {
      p.projectiles += 1;
      p.spread = Math.min(0.65, p.spread + 0.05);
      p.damage *= 1.1;
    }
  },
  {
    id: 'firerate',
    title: 'Overclocked Capacitor',
    icon: '⚡',
    rarity: 'rare',
    tag: 'WEAPON',
    maxStack: 6,
    desc: '+18% Fire Rate for all primary cannons',
    apply(p) {
      p.fireInterval *= 0.84;
    }
  },
  {
    id: 'damage_up',
    title: 'Solar-Charged Bolts',
    icon: '🔥',
    rarity: 'common',
    tag: 'POWER',
    maxStack: 8,
    desc: '+24% Primary Weapon Damage & +10% Bolt Size',
    apply(p) {
      p.damage *= 1.24;
      p.bulletScale *= 1.1;
    }
  },
  {
    id: 'pierce_up',
    title: 'Railgun Penetrator',
    icon: '⇶',
    rarity: 'rare',
    tag: 'WEAPON',
    maxStack: 3,
    desc: 'Bolts pierce +1 additional enemy & travel +18% faster',
    apply(p) {
      p.pierce += 1;
      p.bulletSpeed *= 1.18;
    }
  },
  {
    id: 'orbit_blades',
    title: 'Orbital Sawblades',
    icon: '✺',
    rarity: 'epic',
    tag: 'ORBITAL',
    maxStack: 4,
    desc: 'Summon +1 spinning energy blade orbiting your hull',
    apply(p) {
      p.orbitBlades += 1;
      p.orbitDamage += 12;
    }
  },
  {
    id: 'chain_arc',
    title: 'Tesla Chain Arc',
    icon: '🌩',
    rarity: 'epic',
    tag: 'TECH',
    maxStack: 4,
    desc: 'Periodic lightning arcs jump across up to 4 hostiles',
    apply(p) {
      p.chainLevel += 1;
    }
  },
  {
    id: 'seekers',
    title: 'Homing Micro-Missiles',
    icon: '🚀',
    rarity: 'rare',
    tag: 'ORDNANCE',
    maxStack: 4,
    desc: 'Launch +2 heat-seeking missiles automatically',
    apply(p) {
      p.seekerCount += 2;
    }
  },
  {
    id: 'nova_pulse',
    title: 'Nova Shockwave',
    icon: '💥',
    rarity: 'rare',
    tag: 'AURA',
    maxStack: 4,
    desc: 'Emit a damaging kinetic blast ring every few seconds',
    apply(p) {
      p.novaLevel += 1;
    }
  },
  {
    id: 'cryo_aura',
    title: 'Cryo Stasis Field',
    icon: '❄',
    rarity: 'common',
    tag: 'AURA',
    maxStack: 3,
    desc: 'Slow nearby enemies inside a freezing aura by 28%',
    apply(p) {
      p.cryoLevel += 1;
    }
  },
  {
    id: 'crit_surge',
    title: 'Lethal Calibration',
    icon: '🎯',
    rarity: 'common',
    tag: 'CRIT',
    maxStack: 5,
    desc: '+10% Critical Chance & +35% Critical Damage',
    apply(p) {
      p.critChance = Math.min(0.85, p.critChance + 0.1);
      p.critMult += 0.35;
    }
  },
  {
    id: 'thrusters',
    title: 'Hyper Thrusters',
    icon: '💨',
    rarity: 'common',
    tag: 'MOBILITY',
    maxStack: 4,
    desc: '+14% Flight Speed & +15% faster Dash recharge',
    apply(p) {
      p.speed *= 1.14;
      p.dashCooldown *= 0.85;
    }
  },
  {
    id: 'phase_wake',
    title: 'Plasma Dash Wake',
    icon: '✨',
    rarity: 'rare',
    tag: 'MOBILITY',
    maxStack: 3,
    desc: 'Hyper-Dash releases explosive plasma bombs along your trail',
    apply(p) {
      p.dashBombLevel += 1;
    }
  },
  {
    id: 'hull_repair',
    title: 'Nanite Hull Repair',
    icon: '🛡',
    rarity: 'common',
    tag: 'SURVIVAL',
    maxStack: 6,
    desc: '+25 Max Hull HP & restore 45 Hull HP immediately',
    apply(p) {
      p.maxHp += 25;
      p.hp = Math.min(p.maxHp, p.hp + 45);
    }
  },
  {
    id: 'vampiric',
    title: 'Siphon Reactor',
    icon: '❤',
    rarity: 'rare',
    tag: 'SURVIVAL',
    maxStack: 3,
    desc: 'Chance on kill to siphon +2 Hull HP back to your ship',
    apply(p) {
      p.siphonChance += 0.05;
    }
  },
  {
    id: 'magnet_up',
    title: 'Singularity Magnet',
    icon: '🧲',
    rarity: 'common',
    tag: 'UTILITY',
    maxStack: 4,
    desc: '+55% Gem & Star Shard vacuum pickup range',
    apply(p) {
      p.magnetRadius *= 1.55;
    }
  },
  {
    id: 'xp_greed',
    title: 'Starlight Amplifier',
    icon: '💎',
    rarity: 'common',
    tag: 'UTILITY',
    maxStack: 4,
    desc: '+22% XP Gain & +20% Star Shard drop value',
    apply(p) {
      p.xpMult *= 1.22;
      p.shardMult *= 1.2;
    }
  }
];

export const EVOLUTION_UPGRADES = [
  {
    id: 'vortex_buzzsaw',
    title: 'VORTEX BUZZSAW',
    icon: '⚙',
    rarity: 'evolution',
    tag: 'EVOLUTION',
    maxStack: 1,
    requires: { orbit_blades: 2, firerate: 1 },
    desc: 'Fuses Sawblades + Capacitor into 5 giant hyper-spinning plasma blades!',
    apply(p) {
      p.orbitBlades = Math.max(5, p.orbitBlades + 2);
      p.orbitDamage = Math.round(p.orbitDamage * 1.85);
      p.orbitRadius = 96;
      p.vortexEvolution = true;
    }
  },
  {
    id: 'storm_singularity',
    title: 'STORM SINGULARITY',
    icon: '🌀',
    rarity: 'evolution',
    tag: 'EVOLUTION',
    maxStack: 1,
    requires: { chain_arc: 2, magnet_up: 1 },
    desc: 'Fuses Tesla Arc + Magnet: lightning strikes 2× faster across 8 targets with shock blasts!',
    apply(p) {
      p.chainLevel += 2;
      p.stormEvolution = true;
    }
  },
  {
    id: 'meteor_barrage',
    title: 'METEOR BARRAGE',
    icon: '☄',
    rarity: 'evolution',
    tag: 'EVOLUTION',
    maxStack: 1,
    requires: { seekers: 1, damage_up: 2 },
    desc: 'Fuses Micro-Missiles + Solar Bolts into 6 explosive AoE homing warheads!',
    apply(p) {
      p.seekerCount += 4;
      p.meteorEvolution = true;
    }
  }
];

export const GAME_MODES = [
  {
    id: 'arcade',
    name: 'Arcade Survival',
    tag: 'CLASSIC',
    desc: 'Balanced escalation · Bosses every 55s',
    xpMult: 1.0,
    spawnMult: 1.0,
    enemySpeedMult: 1.0,
    shardMult: 1.0,
    scoreMult: 1.0,
    bossInterval: 55
  },
  {
    id: 'blitz',
    name: 'Blitz Rush',
    tag: 'TURBO XP',
    desc: '1.65× XP & faster waves · Bosses every 38s',
    xpMult: 1.65,
    spawnMult: 1.35,
    enemySpeedMult: 1.12,
    shardMult: 1.25,
    scoreMult: 1.2,
    bossInterval: 38
  },
  {
    id: 'overdrive',
    name: 'Void Overdrive',
    tag: 'HIGH RISK',
    desc: 'Aggressive swarms & elites · 1.5× Shards & Score',
    xpMult: 1.3,
    spawnMult: 1.45,
    enemySpeedMult: 1.24,
    shardMult: 1.5,
    scoreMult: 1.5,
    bossInterval: 45
  }
];

export const ACHIEVEMENTS = [
  { id: 'slayer_50', title: 'Starlight Ace', desc: 'Clear 50 hostiles in a single run', reward: 15 },
  { id: 'boss_1', title: 'Leviathan Breaker', desc: 'Defeat any Wave Boss', reward: 25 },
  { id: 'surge_3', title: 'Solar Conduit', desc: 'Activate Starfall Surge 3 times total', reward: 20 },
  { id: 'beacon_2', title: 'Signal Hunter', desc: 'Secure 2 Orbital Supply Beacons total', reward: 20 },
  { id: 'evolve_1', title: 'Apex Evolution', desc: 'Unlock any Weapon Evolution in combat', reward: 30 },
  { id: 'wave_4', title: 'Void Survivor', desc: 'Survive to Wave 4 in one run', reward: 25 },
  { id: 'fleet_2', title: 'Squadron Leader', desc: 'Unlock a 2nd Starfighter in Hangar', reward: 35 },
  { id: 'score_25k', title: 'Cosmic Legend', desc: 'Reach 25,000 Score in a single run', reward: 50 }
];

export const BOSS_NAMES = [
  'SOLAR WARDEN',
  'VOID LEVIATHAN',
  'CRIMSON SINGULARITY',
  'OBSIDIAN ARCHON'
];

export const DEFAULT_SAVE = {
  shards: 0,
  bestScore: 0,
  bestTime: 0,
  unlockedShips: ['vanguard'],
  selectedShip: 'vanguard',
  selectedMode: 'arcade',
  metaLevels: {
    hull: 0,
    damage: 0,
    speed: 0,
    magnet: 0,
    crit: 0,
    greed: 0
  },
  achievements: [],
  careerStats: {
    totalSurges: 0,
    totalBeacons: 0,
    totalKills: 0
  },
  muted: false,
  autoAim: true,
  screenShake: true
};
