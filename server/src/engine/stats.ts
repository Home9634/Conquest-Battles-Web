import { GameState, PlayerBattleState } from '@conquest/shared';
import { getTowerStat, getTotalCityIncomeBoostPercent } from './modifiers.js';
import { RELIC_BEHAVIORS } from './relics.js';

export function distributeHealingPool(player: PlayerBattleState): void {
  const livingDamaged = () =>
    player.cities.filter(
      (c) => c.countsForElimination && c.health > 0 && c.health < c.maxHealth
    );

  while (player.healing > 0) {
    const candidates = livingDamaged();
    if (candidates.length === 0) break;

    let minHealth = Infinity;
    for (const c of candidates) {
      if (c.health < minHealth) minHealth = c.health;
    }

    const lowest = candidates.filter((c) => c.health === minHealth);
    for (const city of lowest) {
      if (player.healing <= 0) break;
      city.health += 1;
      player.healing -= 1;
    }
  }
}

export function recalculatePlayerStats(
  state: GameState,
  player: PlayerBattleState,
  opponent: PlayerBattleState
): void {
  // 1. Income per city (additive percent stacking)
  for (const city of player.cities) {
    if (city.health <= 0) {
      city.income = 0;
      continue;
    }

    let cityBoostPercent = getTotalCityIncomeBoostPercent(city);
    for (const relicId of player.relics) {
      const hook = RELIC_BEHAVIORS[relicId].modifyCityIncomePercent;
      if (hook) cityBoostPercent += hook(city, player, state.day);
    }

    city.incomeBoost = cityBoostPercent;
    let totalIncome = Math.ceil(city.baseIncome * (1 + cityBoostPercent / 100));

    for (const tower of city.towers) {
      const towerIncome = getTowerStat(tower, 'income', cityBoostPercent);
      totalIncome += towerIncome;
    }

    city.income = totalIncome;
  }

  // 2. Daily Healing capacity (from placed Gardens + Purified buff)
  let newMaxHealing = 0;
  for (const city of player.cities) {
    if (city.health <= 0 || !city.countsForElimination) continue;
    const purifiedPercent = city.effects.purified > 0 ? 20 * city.effects.purified : 0;

    for (const tower of city.towers) {
      if (tower.towerId === 'garden') {
        newMaxHealing += getTowerStat(tower, 'healing', purifiedPercent);
      }
    }
  }

  const addedHealing = Math.max(0, newMaxHealing - player.maxHealing);
  player.maxHealing = newMaxHealing;
  player.healing += addedHealing;

  distributeHealingPool(player);

  // 3. IDR (from Peace Energy + Relics)
  let idr = Math.min(40, Math.ceil(0.1 * Math.pow(player.peaceEnergy, 2)));
  for (const relicId of player.relics) {
    const hook = RELIC_BEHAVIORS[relicId].modifyIdr;
    if (hook) idr += hook(player, opponent);
  }
  player.idr = idr;
}

export function recalculateAllStats(state: GameState): void {
  const [p1Id, p2Id] = state.playerOrder;
  const p1 = state.players[p1Id];
  const p2 = state.players[p2Id];
  recalculatePlayerStats(state, p1, p2);
  recalculatePlayerStats(state, p2, p1);
}