import {
  ALL_CITY_COLOURS,
  ALL_TOWER_IDS,
  ClientGameView,
  GameAction,
  TOWERS,
  TowerId,
} from '@conquest/shared';

export const BOT_TOWERS: TowerId[] = [...ALL_TOWER_IDS];
export const MAX_HAND_SLOTS = 8;
export const MAX_BOT_DAYS = 40;

const NUM_CITIES = ALL_CITY_COLOURS.length; // 5

// Layout of the fixed discrete button menu:
// [0 .. B-1]                     Buy <tower>
// [B .. B + H*C - 1]             Use Hand Slot h on Enemy City c
// [B + H*C .. B + 2*H*C - 1]     Use Hand Slot h on Friendly City c
// [B + 2*H*C .. B + 2*H*C + H*H - 1] Use Hand Slot h on Hand Slot t (Booster)
// [last]                         End Turn
const BUY_OFFSET = 0;
const ENEMY_USE_OFFSET = BUY_OFFSET + BOT_TOWERS.length;
const FRIENDLY_USE_OFFSET = ENEMY_USE_OFFSET + MAX_HAND_SLOTS * NUM_CITIES;
const HAND_USE_OFFSET = FRIENDLY_USE_OFFSET + MAX_HAND_SLOTS * NUM_CITIES;
const SELF_USE_OFFSET = HAND_USE_OFFSET + MAX_HAND_SLOTS * MAX_HAND_SLOTS;
export const END_TURN_INDEX = SELF_USE_OFFSET + MAX_HAND_SLOTS;
export const TOTAL_ACTIONS = END_TURN_INDEX + 1;

export function indexToAction(index: number, view: ClientGameView): GameAction | null {
  if (index === END_TURN_INDEX) {
    return { type: 'END_TURN' };
  }

  if (index >= BUY_OFFSET && index < ENEMY_USE_OFFSET) {
    const towerId = BOT_TOWERS[index - BUY_OFFSET];
    return towerId ? { type: 'BUY_TOWER', towerId } : null;
  }

  if (index >= ENEMY_USE_OFFSET && index < FRIENDLY_USE_OFFSET) {
    const rel = index - ENEMY_USE_OFFSET;
    const slot = Math.floor(rel / NUM_CITIES);
    const cityIdx = rel % NUM_CITIES;
    const tower = view.you.inventory[slot];
    const cityId = ALL_CITY_COLOURS[cityIdx];
    if (!tower || !cityId) return null;
    return {
      type: 'USE_TOWER',
      towerInstanceId: tower.id,
      target: { kind: 'enemy_city', cityId },
    };
  }

  if (index >= FRIENDLY_USE_OFFSET && index < HAND_USE_OFFSET) {
    const rel = index - FRIENDLY_USE_OFFSET;
    const slot = Math.floor(rel / NUM_CITIES);
    const cityIdx = rel % NUM_CITIES;
    const tower = view.you.inventory[slot];
    const cityId = ALL_CITY_COLOURS[cityIdx];
    if (!tower || !cityId) return null;
    return {
      type: 'USE_TOWER',
      towerInstanceId: tower.id,
      target: { kind: 'friendly_city', cityId },
    };
  }

  if (index >= HAND_USE_OFFSET && index < SELF_USE_OFFSET) {
    const rel = index - HAND_USE_OFFSET;
    const slot = Math.floor(rel / MAX_HAND_SLOTS);
    const targetSlot = rel % MAX_HAND_SLOTS;
    const tower = view.you.inventory[slot];
    const targetTower = view.you.inventory[targetSlot];
    if (!tower || !targetTower) return null;
    return {
      type: 'USE_TOWER',
      towerInstanceId: tower.id,
      target: { kind: 'inventory_tower', towerInstanceId: targetTower.id },
    };
  }

  if (index >= SELF_USE_OFFSET && index < END_TURN_INDEX) {
    const slot = index - SELF_USE_OFFSET;
    const tower = view.you.inventory[slot];
    if (!tower) return null;
    return {
      type: 'USE_TOWER',
      towerInstanceId: tower.id,
      target: { kind: 'self' },
    };
  }

  return null;
}

/**
 * Returns a boolean array of length TOTAL_ACTIONS:
 * true = button is legal to press right now; false = disabled/greyed out.
 */
export function getLegalActionMask(view: ClientGameView): boolean[] {
  const mask = new Array<boolean>(TOTAL_ACTIONS).fill(false);

  if (view.winnerId || view.turnPlayerId !== view.you.userId) {
    return mask;
  }

  // 1. Buy buttons
  if (view.you.inventory.length < MAX_HAND_SLOTS) {
    for (let i = 0; i < BOT_TOWERS.length; i++) {
      const towerId = BOT_TOWERS[i];
      if (!view.you.kitTowers.includes(towerId)) continue;

      const def = TOWERS[towerId];
      const cost = view.you.kitCosts[towerId] ?? def.cost;
      if (view.you.money < cost) continue;

      if (def.dailyPurchaseLimit !== undefined) {
        const bought = view.you.dailyPurchases[towerId] ?? 0;
        if (bought >= def.dailyPurchaseLimit) continue;
      }

      mask[BUY_OFFSET + i] = true;
    }
  }

  // 2. Use buttons (for each occupied Hand Slot)
  const invCount = Math.min(view.you.inventory.length, MAX_HAND_SLOTS);
  const maxBoosters = view.you.relics.includes('ruin') ? 4 : 3;

  for (let slot = 0; slot < invCount; slot++) {
    const tower = view.you.inventory[slot];
    const def = TOWERS[tower.towerId];

    if (def.category === 'offence' && view.day === 1) continue;
    if (def.dailyUseLimit !== undefined && (view.you.dailyUses[tower.towerId] ?? 0) >= def.dailyUseLimit) {
      continue;
    }

    if (def.targetType === 'enemy_city') {
      for (let cIdx = 0; cIdx < NUM_CITIES; cIdx++) {
        const city = view.opponent.cities.find((c) => c.id === ALL_CITY_COLOURS[cIdx]);
        if (city && city.health > 0) {
          mask[ENEMY_USE_OFFSET + slot * NUM_CITIES + cIdx] = true;
        }
      }
    } else if (def.targetType === 'friendly_city') {
      for (let cIdx = 0; cIdx < NUM_CITIES; cIdx++) {
        const city = view.you.cities.find((c) => c.id === ALL_CITY_COLOURS[cIdx]);
        if (!city || city.health <= 0) continue;

        if (def.maxPerCity) {
          const existing = city.towers.filter((t) => t.towerId === tower.towerId).length;
          if (existing >= def.maxPerCity) continue;
        }
        mask[FRIENDLY_USE_OFFSET + slot * NUM_CITIES + cIdx] = true;
      }
    } else if (def.targetType === 'inventory_offence') {
      for (let tSlot = 0; tSlot < invCount; tSlot++) {
        if (tSlot === slot) continue;
        const target = view.you.inventory[tSlot];
        if (TOWERS[target.towerId].category !== 'offence') continue;
        const boosters = target.modifiers.filter((m) => m.source === 'booster').length;
        if (boosters >= maxBoosters) continue;

        mask[HAND_USE_OFFSET + slot * MAX_HAND_SLOTS + tSlot] = true;
      }
    } else if (def.targetType === 'self') {
      mask[SELF_USE_OFFSET + slot] = true;
    }
  }

  // 3. End Turn is always legal on your turn
  mask[END_TURN_INDEX] = true;

  return mask;
}