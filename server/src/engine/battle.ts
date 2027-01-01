import { CityState, EffectId, GameState, PlayerBattleState, TowerId, TowerInstance, TOWERS } from '@conquest/shared';
import { getTowerBaseStat, getTowerStat, isCityEffectsImmune } from './modifiers.js';
import { RELIC_BEHAVIORS } from './relics.js';
import { HitKind, TOWER_BEHAVIORS } from './towers.js';

export interface ComputeAttackDamageInput {
  tower?: TowerInstance;
  attacker: PlayerBattleState;
  defender?: PlayerBattleState;
  targetCity?: CityState;
  baseDamageOverride?: number;
  hitKind?: HitKind;
  isSelfReflection?: boolean;
  includeChargeBuffs?: boolean;
}

export function computeAttackDamage(input: ComputeAttackDamageInput): number {
  const {
    tower,
    attacker,
    defender,
    targetCity,
    baseDamageOverride,
    hitKind = 'direct',
    isSelfReflection = false,
    includeChargeBuffs = true,
  } = input;

  let baseDamage = baseDamageOverride ?? (tower ? getTowerBaseStat(tower, 'damage') : 0);
  let damagePercent = 0;

  if (baseDamageOverride === undefined && tower?.towerId === 'spear') {
    baseDamage = attacker.idr * (getTowerBaseStat(tower, 'idrDamageMultiplier') ?? 35); // 3500% of IDR (e.g. 10 IDR -> 350 dmg)
  }

  if (!isSelfReflection && hitKind !== 'effect' && defender) {
    damagePercent -= defender.idr;
  }

  if (tower && !isSelfReflection) {
    for (const mod of tower.modifiers) {
      if (mod.stat === 'damage' && mod.mode === 'percent') {
        damagePercent += mod.value;
      }
    }

    if (tower.towerId === 'orb' && targetCity && !isCityEffectsImmune(targetCity)) {
      damagePercent += 15 * targetCity.effects.vulnerable;
    }

    for (const relicId of attacker.relics) {
      const hook = RELIC_BEHAVIORS[relicId].modifyAttackDamagePercent;
      if (hook) {
        damagePercent += hook({ attacker, defender, tower, targetCity, isSelfReflection, includeChargeBuffs });
      }
    }
  }

  return Math.max(0, Math.ceil(baseDamage * Math.max(0, 1 + damagePercent / 100)));
}

export function resolveHit(
  state: GameState,
  params: {
    attacker: PlayerBattleState;
    defender: PlayerBattleState;
    targetCity: CityState;
    baseDamage?: number;
    hitKind: HitKind;
    tower?: TowerInstance;
    allowCrit?: boolean;
  },
  rng: () => number
): { rawDamage: number; crit: 'none' | 'crit' | 'supercrit' } {
  const { attacker, defender, targetCity, baseDamage, hitKind, tower, allowCrit = false } = params;
  const isSelfReflection = hitKind === 'reflection';

  if (hitKind === 'effect' && isCityEffectsImmune(targetCity)) {
    return { rawDamage: 0, crit: 'none' };
  }

  let damage = computeAttackDamage({
    tower,
    attacker,
    defender,
    targetCity,
    baseDamageOverride: baseDamage,
    hitKind,
    isSelfReflection,
  });

  // Critical hits
  let crit: 'none' | 'crit' | 'supercrit' = 'none';
  const hasActiveCastle = targetCity.towers.some(
    (t) => t.towerId === 'castle' && (t.currentDefence ?? 0) > 0
  );

  if (allowCrit && !isSelfReflection && hitKind !== 'effect' && !hasActiveCastle) {
    const rollSuper = rng() * 100;
    const rollCrit = rng() * 100;
    if (attacker.superCritRate > 0 && rollSuper < attacker.superCritRate) {
      crit = 'supercrit';
      damage = Math.ceil(damage * (1 + attacker.superCritDamage / 100));
    } else if (attacker.critRate > 0 && rollCrit < attacker.critRate) {
      crit = 'crit';
      damage = Math.ceil(damage * (1 + attacker.critDamage / 100));
    }
  }

  // Axe conditional bonus damage (< 50% maxHealth)
  if (tower && tower.towerId === 'axe' && targetCity.health < targetCity.maxHealth / 2) {
    let bonusExtraPercent = 0;
    for (const relicId of attacker.relics) {
      const hook = RELIC_BEHAVIORS[relicId].modifyBonusDamagePercent;
      if (hook) {
        bonusExtraPercent += hook({ attacker, defender, tower, targetCity, isSelfReflection });
      }
    }
    damage += getTowerStat(tower, 'bonusDamage', bonusExtraPercent);
  }

  const rawDamage = damage;

  // Apply damage through defence priority stack
  const defenceTowers = targetCity.towers
    .filter((t) => (t.currentDefence ?? 0) > 0)
    .sort(
      (a, b) =>
        (TOWERS[a.towerId].defencePriority ?? 999) -
        (TOWERS[b.towerId].defencePriority ?? 999)
    );

  const nonDefenceTowers = targetCity.towers.filter((t) => (t.currentDefence ?? 0) <= 0);
  const survivingDefences: TowerInstance[] = [];
  const brokenThisHit: TowerId[] = [];
  let negated = false;

  while (damage > 0 && !negated) {
    const nextDef = targetCity.towers
      .filter((t) => (t.currentDefence ?? 0) > 0)
      .sort(
        (a, b) =>
          (TOWERS[a.towerId].defencePriority ?? 999) -
          (TOWERS[b.towerId].defencePriority ?? 999)
      )[0];

    if (!nextDef) break;

    const behavior = TOWER_BEHAVIORS[nextDef.towerId];
    if (behavior.onIncomingHit) {
      const res = behavior.onIncomingHit({
        state,
        attacker,
        defender,
        city: targetCity,
        defenceTower: nextDef,
        damage,
        hitKind,
        rng,
        resolveHit: (sub) => resolveHit(state, sub, rng),
      });
      damage = res.remainingDamage;
      if (res.negateOverflow) negated = true;
    } else {
      const hp = nextDef.currentDefence ?? 0;
      const absorbed = Math.min(hp, damage);
      nextDef.currentDefence = hp - absorbed;
      damage -= absorbed;
    }

    if ((nextDef.currentDefence ?? 0) <= 0) {
      targetCity.towers = targetCity.towers.filter((t) => t.id !== nextDef.id);
      brokenThisHit.push(nextDef.towerId);
      behavior.onDestroyed?.({
        state,
        owner: defender,
        city: targetCity,
        defenceTower: nextDef,
        brokenThisHit,
      });
    }
  }

  // Apply remaining damage to City Base Health
  if (damage > 0 && !negated) {
    targetCity.health = Math.max(0, targetCity.health - damage);
    if (targetCity.health === 0) {
      targetCity.income = 0;
      targetCity.towers = [];
      for (const key of Object.keys(targetCity.effects) as EffectId[]) targetCity.effects[key] = 0;
      if (attacker.relics.includes('victory') && !isSelfReflection && targetCity.countsForElimination) {
        attacker.cities.forEach((c) => {
          for (const t of c.towers) {
            if (t.towerId === 'flag') {
              t.modifiers = t.modifiers.filter((m) => m.source !== 'flag_decay');
            }
          }
        })
      }
    }
  }

  // Note: Cannon calls afterAttack once per Cannon use, single-target attacks call it here
  if (tower && tower.towerId !== 'cannon' && !isSelfReflection) {
    for (const relicId of attacker.relics) {
      RELIC_BEHAVIORS[relicId].afterAttack?.({
        attacker,
        defender,
        tower,
        targetCity,
        isSelfReflection,
      });
    }
  }

  return { rawDamage, crit };
}