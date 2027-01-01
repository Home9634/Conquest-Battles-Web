import { CityState, GameState, PlayerBattleState } from '@conquest/shared';
import { getTowerStat, getTotalCityIncomeBoostPercent, computeTowerIncome } from './modifiers.js';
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

  // Base Health Scaling
  if (player.relics.includes('cleansing')) {
    const newBuffPercent = Math.min(60, player.peaceEnergy * 3);

    for (const city of player.cities) {
      if (city.health <= 0 || !city.countsForElimination) continue;
      if (city.healthBuff === newBuffPercent) continue;

      // Strip previous buff to recover original base HP, then apply new buff
      const originalMax = Math.round(city.maxHealth / (1 + city.healthBuff / 100));
      const newMax = Math.ceil(originalMax * (1 + newBuffPercent / 100));

      city.health += newMax - city.maxHealth;
      city.maxHealth = newMax;
      city.healthBuff = newBuffPercent;
    }
  }

  // Income per city (additive percent stacking)
  for (const city of player.cities) {
    if (city.health <= 0) {
      city.income = 0;
      continue;
    }

    let cityBoostPercent = getCityIncomeBoostPercent(city, player, state.day);

    city.incomeBoost = cityBoostPercent;
    let totalIncome = Math.ceil(city.baseIncome * (1 + cityBoostPercent / 100));

    for (const tower of city.towers) {
      const towerIncome = computeTowerIncome(tower, player, cityBoostPercent);
      totalIncome += towerIncome;
    }

    city.income = totalIncome;
  }

  // Daily Healing capacity (from placed Gardens + Purified buff)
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
  player.healing = Math.min(player.healing, player.maxHealing);

  distributeHealingPool(player);

  // IDR (from Peace Energy + Relics)
  let idr = Math.min(40, Math.ceil(0.1 * Math.pow(player.peaceEnergy, 2)));
  for (const relicId of player.relics) {
    const hook = RELIC_BEHAVIORS[relicId].modifyIdr;
    if (hook) idr += hook(player, opponent);
  }
  for (const city of player.cities) {
    if (city.effects.pulse > 0) idr += 5;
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

export function getCityIncomeBoostPercent(
  city: CityState,
  owner: PlayerBattleState,
  day: number
): number {
  let cityBoostPercent = getTotalCityIncomeBoostPercent(city);
  for (const relicId of owner.relics) {
    const hook = RELIC_BEHAVIORS[relicId].modifyCityIncomePercent;
    if (hook) cityBoostPercent += hook(city, owner, day);
  }
  return cityBoostPercent;
}