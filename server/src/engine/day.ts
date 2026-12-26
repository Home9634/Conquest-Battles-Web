import { GameState } from '@conquest/shared';
import { distributeHealingPool, recalculateAllStats } from './stats.js';

export function progressDay(state: GameState): void {
  state.day += 1;

  for (const playerId of state.playerOrder) {
    const player = state.players[playerId];

    // Reset daily limits & end-of-day flag
    player.dailyPurchases = {};
    player.dailyUses = {};
    player.endedDay = false;

    // Strip expired modifiers from inventory & placed towers
    for (const tower of player.inventory) {
      tower.modifiers = tower.modifiers.filter(
        (m) => m.expiresOnDay === undefined || m.expiresOnDay > state.day
      );
    }

    for (const city of player.cities) {
      for (const tower of city.towers) {
        tower.modifiers = tower.modifiers.filter(
          (m) => m.expiresOnDay === undefined || m.expiresOnDay > state.day
        );
      }

      // Decay temporary daily status effects
      if (city.effects.shattered > 0) {
        city.effects.shattered -= 1;
      }
    }
  }

  // Recalculate incomes/healing with Day N rules (e.g. Wonder turns on Day 2) before payout
  recalculateAllStats(state);

  for (const playerId of state.playerOrder) {
    const player = state.players[playerId];

    // Grant daily income
    for (const city of player.cities) {
      if (city.health > 0) {
        player.money += city.income;
      }
    }

    // Refill and distribute healing pool
    player.healing = player.maxHealing;
    distributeHealingPool(player);
  }

  state.log.push(`--- Day ${state.day} began ---`);
}