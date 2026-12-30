import { CityEffects, EffectId } from '../types/game.js';

export interface EffectDefinition {
  id: EffectId;
  name: string;
  maxStacks: number;
  description: string;
}

export const EFFECTS: Record<EffectId, EffectDefinition> = {
  vulnerable: {
    id: 'vulnerable',
    name: 'Vulnerable',
    maxStacks: 5,
    description: 'Orbs deal +15% more damage per stack. Stacks up to 5 times.',
  },
  purified: {
    id: 'purified',
    name: 'Purified',
    maxStacks: 1,
    description: '+20% Income and +20% Garden Healing on this city.',
  },
  shattered: {
    id: 'shattered',
    name: 'Shattered',
    maxStacks: 1,
    description: '+5% Income to this city. Decays by 1 stack each day.',
  },
  pulse: {
    id: 'pulse',
    name: 'Pulse',
    maxStacks: 10,
    description: '+10% Income to a single city and +5% IDR. Stat boost can only stack once, while Effect decays by 1 everyday.'
  }
};

export function createEmptyEffects(): CityEffects {
  return {
    vulnerable: 0,
    purified: 0,
    shattered: 0,
    pulse: 0,
  };
}