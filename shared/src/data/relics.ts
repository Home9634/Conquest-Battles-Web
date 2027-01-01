import { RelicId } from '../types/game.js';

export interface RelicDefinition {
  id: RelicId;
  name: string;
  region: string;
  description: string;
}

export const RELICS: Record<RelicId, RelicDefinition> = {
  darkness: {
    id: 'darkness',
    name: 'Relic of Darkness',
    region: 'Neoscity',
    description: 'Axes gain +20% Damage and +30% Bonus Damage when target is below half Base Health.',
  },
  tranquility: {
    id: 'tranquility',
    name: 'Relic of Tranquility',
    region: 'Avista',
    description: 'Cities gain +10% IDR. Decreases by 1% for every enemy city destroyed.',
  },
  wonder: {
    id: 'wonder',
    name: 'Relic of Wonder',
    region: 'Cloral',
    description: 'Starting Day 2, cities gain +10% Income (or +20% if the city has a Generator).',
  },
  smoke: {
    id: 'smoke',
    name: 'Relic of Smoke',
    region: 'Halu',
    description: 'Cannons cost 12% less. Every 3rd Cannon deals +25% Increased Damage.',
  },
  winter: {
    id: 'winter',
    name: 'Relic of Winter',
    region: 'Iraclia',
    description: 'Walls gain +20% Health. Offence towers gain +[2% of Total Defence]% Damage (max +40%).',
  },
  ruin: {
    id: 'ruin',
    name: 'Relic of Ruin',
    region: 'Wxchihn',
    description: 'Boosters stack up to 4 times. Each Booster owned (max 8) gives Guns +10% Damage and +4% Self-Damage.',
  },
  corruption: {
    id: 'corruption',
    name: 'Relic of Corruption',
    region: 'Seven',
    description: 'Every 2nd Gun and Axe attack deals an additional attack of [17 + 7% of the attacked City\'s Remaining Base Health] Damage to its Base Health, ignoring Defence and Incoming Damage Reduction, on the targeted city.'
  },
  magic: {
    id: 'magic',
    name: 'Relic of Magic',
    region: 'Everland',
    description: 'For every stack of "Vulnerable" on all Cities of an enemy, Orbs gain +5% Increased Damage to all Cities of the enemy. Additionally, after each Orb attack, amount of "Vulnerable" stacks obtained for that attack has a 50% chance to be doubled.'
  },
  growth: {
    id: 'growth',
    name: 'Relic of Growth',
    region: 'Green',
    description: 'Beanstalks have a 100% chance of deflecting Incoming Damage. For every Beanstalk owned, Gardens gain +[10 × Number of Beanstalks]% Increased Healing and Income. Caps at +50% Increased Healing and Income.'
  },
  cleansing: {
    id: 'cleansing',
    name: 'Relic of Cleansing',
    region: 'Koru',
    description: 'Each City gains +[3 x Peace Energy]% Increased Base Health. Caps at +60% Increased Base Health.'
  },
  glitching: {
    id: 'glitching',
    name: 'Relic of Glitching',
    region: 'XV',
    description: 'Forcefields have a 30% chance not to break. This effect can only work once a day. Each Forcefield can be protected in this effect only once. After breaking, gives "Pulse" effect to the City.'
  },
  delirium: {
    id: 'delirium',
    name: 'Relic of Delirium',
    region: 'Ardeen',
    description: 'All Mirages gain +30% Increased Base Health and Income. All towers purchased have -[2 × Number of Mirages used]% Decreased Price. Caps at -20% Decreased Price.'
  },
  colours: {
    id: 'colours',
    name: 'Relic of Colours',
    region: 'Lyrichia',
    description: '+[2 × Number of Paintballs used]% Super Crit Rate. Super Crits deal 80% more Damage.'
  },
  victory: {
    id: 'victory',
    name: 'Relic of Victory',
    region: 'Hykii',
    description: 'When there are at least 2 Flags on a City, they gain +20% Income only on the first day. Upon killing a City, all Flags reset their Income to their first day.'
  },
  stories: {
    id: 'stories',
    name: 'Relic of Stories',
    region: 'Teksten',
    description: 'After a Dam is destroyed, creates a Bridge. Bridges have 155 Health. Refunds $50 when destroyed individually, $100 when destroyed together with a Dam and $200 when destroyed together with a Dam and a Castle.'
  },
};

export const ALL_RELIC_IDS: RelicId[] = Object.keys(RELICS) as RelicId[];