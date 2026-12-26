import {
  CityState,
  PlayerBattleState,
  StatModifier,
  StatType,
  TowerInstance,
  TOWERS
} from '@conquest/shared';

/**
 * Computes an additive stat value from a base number, StatModifier[], and optional extra percent.
 * Additive rule: (base + flat) * (1 + totalPercent / 100) * mult
 */
export function computeAdditiveStat(
  base: number,
  modifiers: StatModifier[],
  stat: StatType,
  extraPercent = 0
): number {
  let flat = 0;
  let percent = extraPercent;
  let mult = 1;

  for (const mod of modifiers) {
    if (mod.stat !== stat) continue;
    if (mod.mode === 'flat') flat += mod.value;
    else if (mod.mode === 'percent') percent += mod.value;
    else if (mod.mode === 'mult') mult *= mod.value;
  }

  const effectiveBase = base + flat;
  if (effectiveBase <= 0) return 0;

  const factor = Math.max(0, 1 + percent / 100) * mult;
  return Math.ceil(effectiveBase * factor);
}

export function getTowerBaseStat(tower: TowerInstance, stat: StatType): number {
  const def = TOWERS[tower.towerId];
  switch (stat) {
    case 'damage':
      return def.stats.baseDamage ?? 0;
    case 'bonusDamage':
      return def.stats.bonusDamage ?? 0;
    case 'defence':
      return def.stats.defence ?? 0;
    case 'income':
      return tower.custom?.kind === 'mirage' ? tower.custom.baseIncome : (def.stats.income ?? 0);
    case 'healing':
      return def.stats.healing ?? 0;
    case 'worth':
      return def.cost;
  }
}

export function getTowerStat(tower: TowerInstance, stat: StatType, extraPercent = 0): number {
  const base = getTowerBaseStat(tower, stat);
  return computeAdditiveStat(base, tower.modifiers, stat, extraPercent);
}

export function countModifierSource(tower: TowerInstance, source: string): number {
  return tower.modifiers.filter((m) => m.source === source).length;
}

export function getTotalPlayerDefence(player: PlayerBattleState): number {
  let total = 0;
  for (const city of player.cities) {
    if (city.health <= 0) continue;
    for (const tower of city.towers) {
      total += tower.currentDefence ?? 0;
    }
  }
  return total;
}

export function countDestroyedMainCities(player: PlayerBattleState): number {
  return player.cities.filter((c) => c.countsForElimination && c.health <= 0).length;
}

export function getTotalCityIncomeBoostPercent(city: CityState): number {
  let boost = 0;
  if (city.effects.purified > 0) boost += 20 * city.effects.purified;
  if (city.effects.shattered > 0) boost += 5;
  return boost;
}