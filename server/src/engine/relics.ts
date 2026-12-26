import { CityState, PlayerBattleState, RelicId, TowerId, TowerInstance } from '@conquest/shared';
import { countDestroyedMainCities, getTotalPlayerDefence } from './modifiers.js';

export interface AttackContext {
  attacker: PlayerBattleState;
  defender: PlayerBattleState;
  tower: TowerInstance;
  targetCity: CityState;
  isSelfReflection: boolean;
}

export interface RelicBehavior {
  id: RelicId;
  modifyCost?: (towerId: TowerId, cost: number, buyer: PlayerBattleState) => number;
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
      tower.towerId === 'axe' && targetCity.health < targetCity.maxHealth / 2 ? 30 : 0,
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

  smoke: {
    id: 'smoke',
    modifyCost: (towerId, cost) => (towerId === 'cannon' ? Math.ceil(cost * 0.88) : cost),
    modifyAttackDamagePercent: ({ attacker, tower }) => {
      if (tower.towerId !== 'cannon') return 0;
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
};