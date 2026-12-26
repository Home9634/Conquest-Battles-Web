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
};

export const ALL_RELIC_IDS: RelicId[] = Object.keys(RELICS) as RelicId[];