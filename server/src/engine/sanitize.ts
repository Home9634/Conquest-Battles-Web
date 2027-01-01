import {
  CityState,
  ClientCityView,
  ClientGameView,
  ClientTowerView,
  GameState,
  PlayerBattleState,
  TowerInstance,
  TOWERS,
  TowerId
} from '@conquest/shared';
import { getTowerStat, getTotalCityIncomeBoostPercent, computeTowerHealing, computeTowerIncome } from './modifiers.js';
import { getTowerCost } from './actions.js'
import { RELIC_BEHAVIORS } from './relics.js';
import { computeAttackDamage } from './battle.js';
import { getCityIncomeBoostPercent } from './stats.js';

function toTowerView(
  tower: TowerInstance,
  owner: PlayerBattleState,
  cityBoostPercent = 0,
  purifiedPercent = 0
): ClientTowerView {
  const def = TOWERS[tower.towerId];
  return {
    id: tower.id,
    towerId: tower.towerId,
    worth: getTowerStat(tower, 'worth'),
    modifiers: [...tower.modifiers],
    computedDamage:
      def.stats.baseDamage !== undefined
        ? owner
          ? computeAttackDamage({ tower, attacker: owner })
          : getTowerStat(tower, 'damage')
        : undefined,
    computedBonusDamage:
      def.stats.bonusDamage !== undefined ? getTowerStat(tower, 'bonusDamage') : undefined,
    computedDefence: def.stats.defence !== undefined ? getTowerStat(tower, 'defence') : undefined,
    currentDefence: tower.currentDefence,
    computedIncome:
      def.stats.income !== undefined ? computeTowerIncome(tower, owner, cityBoostPercent) : undefined,
    computedHealing:
      def.stats.healing !== undefined ? computeTowerHealing(tower, owner, purifiedPercent) : undefined,
  };
}

function toCityView(
  city: CityState,
  owner: PlayerBattleState,
  day: number
): ClientCityView {
  let cityBoostPercent = getCityIncomeBoostPercent(city, owner, day);
  for (const relicId of owner.relics) {
    const hook = RELIC_BEHAVIORS[relicId].modifyCityIncomePercent;
    if (hook) cityBoostPercent += hook(city, owner, day);
  }
  const purifiedPercent = city.effects.purified > 0 ? 20 * city.effects.purified : 0;

  return {
    id: city.id,
    name: city.name,
    health: city.health,
    maxHealth: city.maxHealth,
    baseIncome: city.baseIncome,
    income: city.income,
    countsForElimination: city.countsForElimination,
    effectsImmune: city.effectsImmune,
    towers: city.towers.map((t) => toTowerView(t, owner, cityBoostPercent, purifiedPercent)),
    effects: { ...city.effects },
  };
}

export function toPlayerView(state: GameState, playerId: string): ClientGameView {
  const opponentId = state.playerOrder[0] === playerId ? state.playerOrder[1] : state.playerOrder[0];
  const you = state.players[playerId];
  const opp = state.players[opponentId];
  const {
    players: _players,
    playerOrder: _playerOrder,
    firstToEndPlayerId: _firstToEnd,
    ...publicState
  } = state;

  const kitCosts: Partial<Record<TowerId, number>> = {};
  for (const towerId of you.kitTowers) {
    kitCosts[towerId] = getTowerCost(you, towerId);
  }

  const kitDamage: Partial<Record<TowerId, number>> = {};
  for (const towerId of you.kitTowers) {
    if (TOWERS[towerId].category === 'offence') {
      kitDamage[towerId] = computeAttackDamage({
        tower: { id: 'preview', towerId, modifiers: [] },
        attacker: you,
        includeChargeBuffs: false,
      });
    }
  }

  return {
    ...publicState,
    log: state.log
      .filter((entry) => !entry.privateTo || entry.privateTo === playerId)
      .slice(-25)
      .map((entry) => entry.text),
    you: {
      userId: you.userId,
      username: you.username,
      cities: you.cities.map((c) => toCityView(c, you, state.day)),
      kitTowers: [...you.kitTowers],
      relics: [...you.relics],
      relicCounters: { ...you.relicCounters },
      money: you.money,
      inventory: you.inventory.map((t) => toTowerView(t, you)),
      stash: { ...you.stash },
      healing: you.healing,
      maxHealing: you.maxHealing,
      peaceEnergy: you.peaceEnergy,
      idr: you.idr,
      critRate: you.critRate,
      superCritRate: you.superCritRate,
      endedDay: you.endedDay,
      dailyPurchases: { ...you.dailyPurchases },
      dailyUses: { ...you.dailyUses },
      kitCosts,
      kitDamage,
    },
    opponent: {
      userId: opp.userId,
      username: opp.username,
      cities: opp.cities.map((c) => toCityView(c, opp, state.day)),
      kitTowers: [...opp.kitTowers],
      relics: [...opp.relics],
      relicCounters: { ...opp.relicCounters },
      money: opp.money,
      inventoryCount: opp.inventory.length,
      stash: { ...opp.stash },
      healing: opp.healing,
      maxHealing: opp.maxHealing,
      peaceEnergy: opp.peaceEnergy,
      idr: opp.idr,
      critRate: opp.critRate,
      superCritRate: opp.superCritRate,
      endedDay: opp.endedDay,
    }
  };
}