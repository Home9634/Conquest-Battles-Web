import { TowerCategory, TowerId } from '../types/game.js';

export interface TowerDefinition {
  id: TowerId;
  name: string;
  category: TowerCategory;
  cost: number;
  buyable?: boolean; // defaults to true; false for spawned tokens like Dam/Bridge
  stashed?: boolean; // true for Flicker/Daffodils
  targetType: 'enemy_city' | 'friendly_city' | 'inventory_offence' | 'none' | 'self';
  defencePriority?: number; // lower number = higher priority
  quickUse?: boolean; // Does not end turn (e.g. Booster)
  dailyPurchaseLimit?: number;
  dailyUseLimit?: number;
  maxPerCity?: number;
  description: string;
  stats: {
    baseDamage?: number;
    bonusDamage?: number;
    reflectDamage?: number;
    defence?: number;
    chance?: number;
    reflection?: number;
    income?: number;
    healing?: number;
    boost?: number;
    instantHealing?: number;
    peaceEnergy?: number;
    idrDamageMultiplier?: number;
  };
}

export const TOWERS: Record<TowerId, TowerDefinition> = {
  booster: {
    id: 'booster',
    name: 'Booster',
    category: 'support',
    cost: 70,
    targetType: 'inventory_offence',
    quickUse: true,
    description: '+15% Damage to an Offence tower in your inventory. Stacks up to 3 times.',
    stats: { boost: 15 },
  },
  gun: {
    id: 'gun',
    name: 'Gun',
    category: 'offence',
    cost: 240,
    targetType: 'enemy_city',
    description: '150 Damage to an enemy city, but removes 30 Health from your highest Base Health city.',
    stats: { baseDamage: 150, reflectDamage: 30 },
  },
  forcefield: {
    id: 'forcefield',
    name: 'Forcefield',
    category: 'defence',
    cost: 280,
    targetType: 'friendly_city',
    defencePriority: 10,
    dailyUseLimit: 2,
    maxPerCity: 1,
    description: '1 Health. Max 1 per city, 2 uses/day. Immune to Cannon splash; excess damage on break is negated.',
    stats: { defence: 1 },
  },
  cannon: {
    id: 'cannon',
    name: 'Cannon',
    category: 'offence',
    cost: 400,
    targetType: 'enemy_city',
    description: '260 Damage divided equally among all living enemy cities.',
    stats: { baseDamage: 260 },
  },
  wall: {
    id: 'wall',
    name: 'Wall',
    category: 'defence',
    cost: 540,
    targetType: 'friendly_city',
    defencePriority: 90,
    description: '300 Health. When destroyed, grants Shattered (+5% Income for 1 day).',
    stats: { defence: 300 },
  },
  axe: {
    id: 'axe',
    name: 'Axe',
    category: 'offence',
    cost: 600,
    targetType: 'enemy_city',
    description: '380 Damage, plus 60 Bonus Damage if the target is below half its max Base Health.',
    stats: { baseDamage: 380, bonusDamage: 60 },
  },
  beanstalk: {
    id: 'beanstalk',
    name: 'Beanstalk',
    category: 'defence',
    cost: 770,
    targetType: 'friendly_city',
    defencePriority: 80,
    description: '400 Health. 50% chance to deflect 10% of incoming damage to all living attacker cities.',
    stats: { defence: 400, chance: 50, reflection: 10 },
  },
  generator: {
    id: 'generator',
    name: 'Generator',
    category: 'income',
    cost: 800,
    targetType: 'friendly_city',
    description: '+$340 Income per day and +2 Peace Energy.',
    stats: { income: 340, peaceEnergy: 2 },
  },
  orb: {
    id: 'orb',
    name: 'Orb',
    category: 'offence',
    cost: 920,
    targetType: 'enemy_city',
    description: '580 Damage + applies Vulnerable (+15% Orb damage per stack, max 5).',
    stats: { baseDamage: 580 },
  },
  purifier: {
    id: 'purifier',
    name: 'Purifier',
    category: 'support',
    cost: 1320,
    targetType: 'friendly_city',
    description: '200 instant Healing, clears Vulnerable, applies Purified, and grants +4 Peace Energy.',
    stats: { instantHealing: 200, peaceEnergy: 4 },
  },
  garden: {
    id: 'garden',
    name: 'Garden',
    category: 'income',
    cost: 1410,
    targetType: 'friendly_city',
    description: '+$535 Income per day and +180 daily Healing.',
    stats: { income: 535, healing: 180 },
  },
  spear: {
    id: 'spear',
    name: 'Spear',
    category: 'offence',
    cost: 1200,
    targetType: 'enemy_city',
    description: '[3500% IDR] Damage to a single City. Provides 3 Peace Energy.',
    stats: { baseDamage: 0, peaceEnergy: 3, idrDamageMultiplier: 35 },
  },
  mirage: {
    id: 'mirage',
    name: 'Mirage',
    category: 'support',
    cost: 360,
    targetType: 'friendly_city',
    description: 'Increases Base Health by [Random Number between 40 and 80] Health and Base Income by $[Random Number Between 60 and 120]',
    stats: {},
  },
  flicker: {
    id: 'flicker',
    name: 'Flicker',
    category: 'support',
    cost: 50,
    stashed: true,
    dailyPurchaseLimit: 3,
    targetType: 'none',
    description:
      'While in stash, all Offence towers in your inventory gain +[5 × Flickers]% Damage per day. Max 3 purchases/day.',
    stats: {},
  },
  sunburst: {
    id: 'sunburst',
    name: 'Sunburst',
    category: 'offence',
    cost: 1360,
    targetType: 'enemy_city',
    description:
      '840 Damage to a single city. Gains +15% Damage per day while in inventory. While buffed by Flickers inside inventory, gains twice as much Increased Damage per day from all sources',
    stats: { baseDamage: 840 },
  },
  paintball: {
    id: 'paintball',
    name: 'Paintball',
    category: 'support',
    cost: 30,
    targetType: 'self',
    dailyPurchaseLimit: 3,
    description: '+5% Crit Rate. Can only be purchased 3 times a day.',
    stats: {},
  },
  castle: {
    id: 'castle',
    name: 'Castle',
    category: 'defence',
    cost: 1550,
    targetType: 'friendly_city',
    defencePriority: 70,
    description: '620 Health. Immune to Crit hits. When destroyed, spawns a Dam. Dams provide 310 Health to a single City, and are immune to negative status effects.',
    stats: { defence: 620 },
  },
  dam: {
    id: 'dam',
    name: 'Dam',
    category: 'defence',
    cost: 0,
    buyable: false,
    defencePriority: 60,
    targetType: 'none',
    description: '310 Health. Immune to negative status effects.',
    stats: { defence: 310 },
  },
  bridge: {
    id: 'bridge',
    name: 'Bridge',
    category: 'defence',
    cost: 0,
    buyable: false,
    defencePriority: 70,
    targetType: 'none',
    description: '155 Health. Refunds $50/$100/$200 on break.',
    stats: { defence: 155 },
  },
  flag: {
    id: 'flag',
    name: 'Flag',
    category: 'income',
    cost: 450,
    targetType: 'friendly_city',
    description:
      '$340 Income on the first day to a single City. Income decreases by 40% each day that passes.',
    stats: { income: 340 },
  },
};

export const ALL_TOWER_IDS: TowerId[] = (Object.keys(TOWERS) as TowerId[])
  .filter((id) => TOWERS[id].buyable !== false)
  .sort((a, b) => TOWERS[a].cost - TOWERS[b].cost);