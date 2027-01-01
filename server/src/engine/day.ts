import { GameState, TowerInstance, TOWERS } from '@conquest/shared';
import { distributeHealingPool, recalculateAllStats } from './stats.js';

function addPermanentDamagePercent(tower: TowerInstance, source: string, value: number): void {
  if (value === 0) return;
  const existing = tower.modifiers.find(
    (m) => m.source === source && m.stat === 'damage' && m.mode === 'percent' && m.expiresOnDay === undefined
  );
  if (existing) {
    existing.value += value;
  } else {
    tower.modifiers.push({ source, stat: 'damage', mode: 'percent', value });
  }
}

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

    const flickers = player.stash.flicker ?? 0;

    for (const tower of player.inventory) {
      if (TOWERS[tower.towerId].category !== 'offence') continue;

      const isSunburst = tower.towerId === 'sunburst';
      const mult = isSunburst && flickers > 0 ? 2 : 1;

      if (flickers > 0) {
        addPermanentDamagePercent(tower, 'flicker', flickers * 5 * mult);
      }
      if (isSunburst) {
        addPermanentDamagePercent(tower, 'sunburst', 15 * mult);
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

  let decayedAnyFlag = false;
  for (const playerId of state.playerOrder) {
    for (const city of state.players[playerId].cities) {
      if (city.health <= 0) continue;
      for (const tower of city.towers) {
        if (tower.towerId !== 'flag') continue;
        const existing = tower.modifiers.find((m) => m.source === 'flag_decay');
        if (existing) {
          existing.value *= 0.6;
        } else {
          tower.modifiers.push({
            source: 'flag_decay',
            stat: 'income',
            mode: 'mult',
            value: 0.6,
          });
        }
        decayedAnyFlag = true;
      }
    }
  }

  if (decayedAnyFlag) {
    recalculateAllStats(state);
  }

  state.log.push({ text: `--- Day ${state.day} began ---` });
}