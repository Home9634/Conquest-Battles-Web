import { CityState, PlayerBattleState, RelicId, TowerId, TowerInstance } from '@conquest/shared';
import { countDestroyedMainCities, getTotalPlayerDefence } from './modifiers.js';

export interface AttackContext {
  attacker: PlayerBattleState;
  defender?: PlayerBattleState;
  tower: TowerInstance;
  targetCity?: CityState;
  isSelfReflection: boolean;
  includeChargeBuffs?: boolean;
}

export interface RelicBehavior {
  id: RelicId;
  modifyCostDiscountPercent?: (towerId: TowerId, buyer: PlayerBattleState) => number;
  onTowerPurchased?: (tower: TowerInstance, buyer: PlayerBattleState) => void;
  modifyMaxBoosters?: (currentMax: number) => number;
  modifyCityIncomePercent?: (city: CityState, owner: PlayerBattleState, day: number) => number;
  modifyIdr?: (owner: PlayerBattleState, opponent: PlayerBattleState) => number;
  modifyAttackDamagePercent?: (ctx: AttackContext) => number;
  modifyBonusDamagePercent?: (ctx: AttackContext) => number;
  modifySelfReflectPercent?: (attacker: PlayerBattleState) => number;
  afterAttack?: (ctx: AttackContext) => void;
}

export const RELIC_BEHAVIORS: Record<RelicId, RelicBehavior> = {
  darkness: {
    id: 'darkness',
    modifyAttackDamagePercent: ({ tower }) => (tower.towerId === 'axe' ? 20 : 0),
    modifyBonusDamagePercent: ({ tower, targetCity }) =>
      tower.towerId === 'axe' && targetCity && targetCity.health < targetCity.maxHealth / 2
        ? 30
        : 0,
  },

  tranquility: {
    id: 'tranquility',
    modifyIdr: (_owner, opponent) => {
      const kills = countDestroyedMainCities(opponent);
      return Math.max(0, 10 - kills);
    },
  },

  wonder: {
    id: 'wonder',
    modifyCityIncomePercent: (city, _owner, day) => {
      if (day <= 1) return 0;
      const hasGenerator = city.towers.some((t) => t.towerId === 'generator');
      return hasGenerator ? 20 : 10;
    },
  },

  corruption: {
    id: 'corruption',
    afterAttack: ({ attacker, defender, tower, targetCity }) => {
      if (!defender || !targetCity) return;
      if (tower.towerId !== 'gun' && tower.towerId !== 'axe') return;

      const count = attacker.relicCounters.corruption ?? 0;
      if (count % 2 === 1) {
        const extraDamage = 17 + Math.ceil(targetCity.health * 0.07);
        targetCity.health -= extraDamage;
        if (targetCity.health < 0) targetCity.health = 0;
      }
      attacker.relicCounters.corruption = count + 1;
    }
  },

  smoke: {
    id: 'smoke',
    modifyCostDiscountPercent: (towerId) => (towerId === 'cannon' ? 12 : 0),
    modifyAttackDamagePercent: ({ attacker, tower, includeChargeBuffs }) => {
      if (tower.towerId !== 'cannon' || !includeChargeBuffs) return 0;
      return (attacker.relicCounters.smoke ?? 0) === 2 ? 25 : 0;
    },
    afterAttack: ({ attacker, tower }) => {
      if (tower.towerId !== 'cannon') return;
      const current = attacker.relicCounters.smoke ?? 0;
      attacker.relicCounters.smoke = current >= 2 ? 0 : current + 1;
    },
  },

  winter: {
    id: 'winter',
    onTowerPurchased: (tower) => {
      if (tower.towerId === 'wall') {
        tower.modifiers.push({
          source: 'winter',
          stat: 'defence',
          mode: 'percent',
          value: 20,
        });
      }
    },
    modifyAttackDamagePercent: ({ attacker, isSelfReflection }) => {
      if (isSelfReflection) return 0;
      const totalDef = getTotalPlayerDefence(attacker);
      return Math.min(40, Math.ceil(totalDef * 0.02));
    },
  },

  magic: {
    id: 'magic',
    modifyAttackDamagePercent: ({ tower, defender }) => {
      if (tower.towerId !== 'orb' || !defender) return 0;
      const totalVulnerable = defender.cities
        .filter((c) => c.health > 0)
        .reduce((sum, c) => sum + c.effects.vulnerable, 0);
      return totalVulnerable * 5;
    },
  },

  growth: {
    id: 'growth',
  },

  ruin: {
    id: 'ruin',
    modifyMaxBoosters: () => 4,
    onTowerPurchased: (tower, buyer) => {
      if (tower.towerId === 'booster') {
        const count = buyer.relicCounters.ruin ?? 0;
        if (count < 8) {
          buyer.relicCounters.ruin = count + 1;
        }
      }
    },
    modifyAttackDamagePercent: ({ attacker, tower, isSelfReflection }) => {
      if (tower.towerId !== 'gun' || isSelfReflection) return 0;
      return (attacker.relicCounters.ruin ?? 0) * 10;
    },
    modifySelfReflectPercent: (attacker) => {
      return (attacker.relicCounters.ruin ?? 0) * 4;
    },
  },

  cleansing: {
    id: 'cleansing',
  },

  glitching: {
    id: 'glitching',
  },

  delirium: {
    id: 'delirium',
    modifyCostDiscountPercent: (_towerId, buyer) => {
      const used = buyer.relicCounters.delirium ?? 0;
      return Math.min(20, used * 2);
    },
  },

  colours: {
    id: 'colours'
  },

  victory: {
    id: 'victory',
  },

  stories: {
    id: 'stories',
  },
};