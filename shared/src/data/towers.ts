import { TowerCategory, TowerId } from '../types/game.js';

export interface TowerDefinition {
  id: TowerId;
  name: string;
  category: TowerCategory;
  cost: number;
  buyable?: boolean; // defaults to true; false for spawned tokens like Dam/Bridge
  stashed?: boolean; // true for Flicker/Daffodils
  targetType: 'enemy_city' | 'friendly_city' | 'inventory_offence';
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
};

export const ALL_TOWER_IDS: TowerId[] = (Object.keys(TOWERS) as TowerId[]).sort(
  (a, b) => TOWERS[a].cost - TOWERS[b].cost
);