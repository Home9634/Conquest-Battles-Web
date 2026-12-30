import { CityState, GameState, PlayerBattleState, TowerInstance, TOWERS } from '@conquest/shared';
import { getTowerBaseStat, getTowerStat } from './modifiers.js';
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
  } = input;

  const baseDamage = baseDamageOverride ?? (tower ? getTowerBaseStat(tower, 'damage') : 0);
  let damagePercent = 0;

  if (!isSelfReflection && hitKind !== 'effect' && defender) {
    damagePercent -= defender.idr;
  }

  if (tower && !isSelfReflection) {
    for (const mod of tower.modifiers) {
      if (mod.stat === 'damage' && mod.mode === 'percent') {
        damagePercent += mod.value;
      }
    }

    if (tower.towerId === 'orb' && targetCity && !targetCity.effectsImmune) {
      damagePercent += 15 * targetCity.effects.vulnerable;
    }

    for (const relicId of attacker.relics) {
      const hook = RELIC_BEHAVIORS[relicId].modifyAttackDamagePercent;
      if (hook) {
        damagePercent += hook({ attacker, defender, tower, targetCity, isSelfReflection });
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
    baseDamage: number;
    hitKind: HitKind;
    tower?: TowerInstance;
    allowCrit?: boolean;
  },
  rng: () => number
): { rawDamage: number; crit: 'none' | 'crit' | 'supercrit' } {
  const { attacker, defender, targetCity, baseDamage, hitKind, tower, allowCrit = false } = params;
  const isSelfReflection = hitKind === 'reflection';
  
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
  if (allowCrit && !isSelfReflection && hitKind !== 'effect') {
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
  let negated = false;

  for (const defTower of defenceTowers) {
    if (damage <= 0 || negated) {
      survivingDefences.push(defTower);
      continue;
    }

    const behavior = TOWER_BEHAVIORS[defTower.towerId];
    if (behavior.onIncomingHit) {
      const res = behavior.onIncomingHit({
        state,
        attacker,
        defender,
        city: targetCity,
        defenceTower: defTower,
        damage,
        hitKind,
        rng,
        resolveHit: (sub) => resolveHit(state, sub, rng),
      });
      damage = res.remainingDamage;
      if (res.negateOverflow) negated = true;
    } else {
      const hp = defTower.currentDefence ?? 0;
      const absorbed = Math.min(hp, damage);
      defTower.currentDefence = hp - absorbed;
      damage -= absorbed;
    }

    if ((defTower.currentDefence ?? 0) > 0) {
      survivingDefences.push(defTower);
    } else {
      behavior.onDestroyed?.({ city: targetCity, defenceTower: defTower, owner: defender, state });
    }
  }

  targetCity.towers = [...nonDefenceTowers, ...survivingDefences];

  // Apply remaining damage to City Base Health
  if (damage > 0 && !negated) {
    targetCity.health = Math.max(0, targetCity.health - damage);
    if (targetCity.health === 0) {
      targetCity.income = 0;
      targetCity.towers = [];
      targetCity.effects = { vulnerable: 0, purified: 0, shattered: 0, pulse: 0 };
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