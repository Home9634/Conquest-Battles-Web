import {
  CityState,
  GameState,
  PlayerBattleState,
  TowerId,
  TowerInstance,
  UseTarget,
  EFFECTS,
  TOWERS,
} from '@conquest/shared';
import { countModifierSource, getTowerStat, getTowerBaseStat, isCityEffectsImmune } from './modifiers.js';
import { RELIC_BEHAVIORS } from './relics.js';

export type HitKind = 'direct' | 'splash' | 'effect' | 'reflection';

export interface UseTowerContext {
  state: GameState;
  player: PlayerBattleState;
  opponent: PlayerBattleState;
  tower: TowerInstance;
  target: UseTarget;
  rng: () => number;
  resolveHit: (params: {
    attacker: PlayerBattleState;
    defender: PlayerBattleState;
    targetCity: CityState;
    baseDamage?: number;
    hitKind: HitKind;
    tower?: TowerInstance;
    allowCrit?: boolean;
  }) => { rawDamage: number; crit: 'none' | 'crit' | 'supercrit' };
}

export interface UseTowerResult {
  ok: boolean;
  error?: string;
  logMessage?: string;
  private?: boolean;
}

export interface IncomingHitContext {
  state: GameState;
  attacker: PlayerBattleState;
  defender: PlayerBattleState;
  city: CityState;
  defenceTower: TowerInstance;
  damage: number;
  hitKind: HitKind;
  rng: () => number;
  resolveHit: UseTowerContext['resolveHit'];
}

export interface IncomingHitResult {
  remainingDamage: number;
  negateOverflow?: boolean;
}

export interface DestroyedTowerContext {
  city: CityState;
  defenceTower: TowerInstance;
  owner: PlayerBattleState;
  state: GameState;
  brokenThisHit: TowerId[];
}

export interface TowerBehavior {
  id: TowerId;
  onUse: (ctx: UseTowerContext) => UseTowerResult;
  onIncomingHit?: (ctx: IncomingHitContext) => IncomingHitResult;
  onDestroyed?: (ctx: DestroyedTowerContext) => void;
}

function findCity(player: PlayerBattleState, cityId: string): CityState | undefined {
  return player.cities.find((c) => c.id === cityId);
}

function placeFriendlyTower(ctx: UseTowerContext, expectedCategory: 'defence' | 'income'): UseTowerResult {
  if (ctx.target.kind !== 'friendly_city') {
    return { ok: false, error: 'Target must be a friendly city.' };
  }
  const city = findCity(ctx.player, ctx.target.cityId);
  if (!city || city.health <= 0) {
    return { ok: false, error: 'Invalid or destroyed target city.' };
  }

  const def = TOWERS[ctx.tower.towerId];
  if (def.maxPerCity) {
    const existing = city.towers.filter((t) => t.towerId === ctx.tower.towerId).length;
    if (existing >= def.maxPerCity) {
      return { ok: false, error: `Maximum ${def.maxPerCity} ${def.name} allowed per city.` };
    }
  }

  if (expectedCategory === 'defence') {
    ctx.tower.currentDefence = getTowerStat(ctx.tower, 'defence');
  }

  city.towers.push(ctx.tower);

  if (def.stats.peaceEnergy) {
    ctx.player.peaceEnergy += def.stats.peaceEnergy;
  }

  return {
    ok: true,
    logMessage: `${ctx.player.username} placed ${def.name} on ${city.name}.`,
  };
}

function singleTargetAttack(ctx: UseTowerContext): UseTowerResult {
  if (ctx.target.kind !== 'enemy_city') {
    return { ok: false, error: 'Target must be an enemy city.' };
  }
  const city = findCity(ctx.opponent, ctx.target.cityId);
  if (!city || city.health <= 0) {
    return { ok: false, error: 'Invalid or destroyed enemy city.' };
  }

  // const baseDamage = getTowerBaseStat(ctx.tower, 'damage');
  const res = ctx.resolveHit({
    attacker: ctx.player,
    defender: ctx.opponent,
    targetCity: city,
    // baseDamage, Omit base damage to allow for custom damage overrides (e.g. Spear)
    hitKind: 'direct',
    tower: ctx.tower,
    allowCrit: true,
  });

  const critText = res.crit === 'supercrit' ? ' [SUPER CRIT]' : res.crit === 'crit' ? ' [CRIT]' : '';
  return {
    ok: true,
    logMessage: `${ctx.player.username} used ${TOWERS[ctx.tower.towerId].name} on ${city.name} for ${res.rawDamage} damage${critText}.`,
  };
}

export const TOWER_BEHAVIORS: Record<TowerId, TowerBehavior> = {
  booster: {
    id: 'booster',
    onUse: (ctx) => {
      if (ctx.target.kind !== 'inventory_tower') {
        return { ok: false, error: 'Booster must target an Offence tower in your inventory.' };
      }

      const targetTowerId = ctx.target.towerInstanceId;
      if (targetTowerId === ctx.tower.id) {
        return { ok: false, error: 'Cannot target itself.' };
      }

      const targetTower = ctx.player.inventory.find((t) => t.id === targetTowerId);
      if (!targetTower) {
        return { ok: false, error: 'Target tower not found in inventory.' };
      }
      if (TOWERS[targetTower.towerId].category !== 'offence') {
        return { ok: false, error: 'Booster can only target Offence towers.' };
      }

      let maxBoosters = 3;
      for (const relicId of ctx.player.relics) {
        const hook = RELIC_BEHAVIORS[relicId].modifyMaxBoosters;
        if (hook) maxBoosters = hook(maxBoosters);
      }

      const currentCount = countModifierSource(targetTower, 'booster');
      if (currentCount >= maxBoosters) {
        return { ok: false, error: `That tower already has the max (${maxBoosters}) Boosters.` };
      }

      targetTower.modifiers.push({
        source: 'booster',
        stat: 'damage',
        mode: 'percent',
        value: TOWERS.booster.stats.boost ?? 15,
      });

      return {
        ok: true,
        private: true,
        logMessage: `${ctx.player.username} boosted ${TOWERS[targetTower.towerId].name} (${currentCount + 1}/${maxBoosters}).`,
      };
    },
  },

  gun: {
    id: 'gun',
    onUse: (ctx) => {
      const result = singleTargetAttack(ctx);
      if (!result.ok) return result;

      // Gun self-damage hits highest-HP living friendly city (ignores crit)
      const livingFriendly = ctx.player.cities.filter((c) => c.health > 0);
      if (livingFriendly.length > 0) {
        livingFriendly.sort((a, b) => b.health - a.health);
        const selfTarget = livingFriendly[0];

        let selfReflectPercent = 0;
        for (const relicId of ctx.player.relics) {
          const hook = RELIC_BEHAVIORS[relicId].modifySelfReflectPercent;
          if (hook) selfReflectPercent += hook(ctx.player);
        }

        const selfBase = TOWERS.gun.stats.reflectDamage ?? 30;
        const selfDamage = Math.ceil(selfBase * (1 + selfReflectPercent / 100));

        ctx.resolveHit({
          attacker: ctx.player,
          defender: ctx.player,
          targetCity: selfTarget,
          baseDamage: selfDamage,
          hitKind: 'reflection',
          tower: ctx.tower,
          allowCrit: false,
        });
      }

      return result;
    },
  },

  cannon: {
    id: 'cannon',
    onUse: (ctx) => {
      if (ctx.target.kind !== 'enemy_city') {
        return { ok: false, error: 'Target must be an enemy city.' };
      }
      const livingEnemyCities = ctx.opponent.cities.filter((c) => c.health > 0);
      if (livingEnemyCities.length === 0) {
        return { ok: false, error: 'No living enemy cities.' };
      }

      const splitBase = Math.ceil(getTowerBaseStat(ctx.tower, 'damage') / livingEnemyCities.length);
      let totalRaw = 0;

      // Note: Cannon smoke charge increments once per Cannon use, not per city hit
      for (const enemyCity of livingEnemyCities) {
        const res = ctx.resolveHit({
          attacker: ctx.player,
          defender: ctx.opponent,
          targetCity: enemyCity,
          baseDamage: splitBase,
          hitKind: enemyCity.id === ctx.target.cityId ? 'direct' : 'splash',
          tower: ctx.tower,
          allowCrit: true,
        });
        totalRaw += res.rawDamage;
      }

      for (const relicId of ctx.player.relics) {
        RELIC_BEHAVIORS[relicId].afterAttack?.({
          attacker: ctx.player,
          defender: ctx.opponent,
          tower: ctx.tower,
          targetCity: livingEnemyCities[0],
          isSelfReflection: false,
        });
      }

      return {
        ok: true,
        logMessage: `${ctx.player.username} fired Cannon across ${livingEnemyCities.length} cities (~${totalRaw} total raw damage).`,
      };
    },
  },

  axe: {
    id: 'axe',
    onUse: (ctx) => singleTargetAttack(ctx),
  },

  orb: {
    id: 'orb',
    onUse: (ctx) => {
      if (ctx.target.kind !== 'enemy_city') {
        return { ok: false, error: 'Target must be an enemy city.' };
      }
      const city = findCity(ctx.opponent, ctx.target.cityId);
      if (!city || city.health <= 0) {
        return { ok: false, error: 'Invalid or destroyed enemy city.' };
      }

      const result = singleTargetAttack(ctx);
      if (result.ok && city.health > 0 && !isCityEffectsImmune(city)) {
        const stacks = ctx.player.relics.includes('magic') && ctx.rng() < 0.5 ? 2 : 1;
        city.effects.vulnerable = Math.min(
          EFFECTS.vulnerable.maxStacks,
          city.effects.vulnerable + stacks
        );
      }
      return result;
    },
  },

  forcefield: {
    id: 'forcefield',
    onUse: (ctx) => placeFriendlyTower(ctx, 'defence'),
    onIncomingHit: ({ defenceTower, damage, hitKind, defender, rng }) => {
      if (hitKind === 'splash' || hitKind === 'effect') {
        return { remainingDamage: 0, negateOverflow: true };
      }

      let breaks = true;
      if (defender.relics.includes('glitching')) {
        if (!defenceTower.custom) {
          defenceTower.custom = { kind: 'forcefield', glitchProtected: false };
        }
        if (defenceTower.custom.kind === 'forcefield' && !defenceTower.custom.glitchProtected) {
          let chance = 30;
          if (rng() * 100 < chance) {
            defenceTower.custom.glitchProtected = true;
            breaks = false;
          }
        }
      }

      if (breaks) {
        defenceTower.currentDefence = 0;
      }
      return { remainingDamage: 0, negateOverflow: true };
    },
    onDestroyed: ({ city, owner }) => {
      if (owner.relics.includes('glitching') && !city.effectsImmune) {
        city.effects.pulse = Math.min(EFFECTS.pulse.maxStacks, city.effects.pulse + 1);
      }
    }
  },

  wall: {
    id: 'wall',
    onUse: (ctx) => placeFriendlyTower(ctx, 'defence'),
    onDestroyed: ({ city }) => {
      if (!city.effectsImmune) {
        city.effects.shattered = Math.min(EFFECTS.shattered.maxStacks, city.effects.shattered + 1);
      }
    },
  },

  beanstalk: {
    id: 'beanstalk',
    onUse: (ctx) => placeFriendlyTower(ctx, 'defence'),
    onIncomingHit: ({ attacker, defender, defenceTower, damage, hitKind, rng, resolveHit }) => {
      let remaining = damage;

      if (hitKind !== 'reflection' && damage > 0) {
        let chance = TOWERS.beanstalk.stats.chance ?? 50;
        const reflectionPct = TOWERS.beanstalk.stats.reflection ?? 10;

        if (defender.relics.includes('growth')) {
          chance = 100;
        }

        if (rng() * 100 < chance) {
          const reflected = Math.ceil((damage * reflectionPct) / 100);
          remaining = Math.max(0, remaining - reflected);

          const attackerCities = attacker.cities.filter((c) => c.health > 0);
          for (const enemyCity of attackerCities) {
            resolveHit({
              attacker: defender,
              defender: attacker,
              targetCity: enemyCity,
              baseDamage: reflected,
              hitKind: 'reflection',
              allowCrit: false,
            });
          }
        }
      }

      const hp = defenceTower.currentDefence ?? 0;
      const absorbed = Math.min(hp, remaining);
      defenceTower.currentDefence = hp - absorbed;
      return { remainingDamage: remaining - absorbed };
    },
  },

  generator: {
    id: 'generator',
    onUse: (ctx) => placeFriendlyTower(ctx, 'income'),
  },

  garden: {
    id: 'garden',
    onUse: (ctx) => placeFriendlyTower(ctx, 'income'),
  },

  purifier: {
    id: 'purifier',
    onUse: (ctx) => {
      if (ctx.target.kind !== 'friendly_city') {
        return { ok: false, error: 'Purifier must target a friendly city.' };
      }
      const city = findCity(ctx.player, ctx.target.cityId);
      if (!city || city.health <= 0) {
        return { ok: false, error: 'Invalid or destroyed target city.' };
      }

      const heal = TOWERS.purifier.stats.instantHealing ?? 200;
      city.health = Math.min(city.maxHealth, city.health + heal);

      if (!city.effectsImmune) {
        city.effects.vulnerable = 0;
        city.effects.purified = EFFECTS.purified.maxStacks;
      }

      ctx.player.peaceEnergy += TOWERS.purifier.stats.peaceEnergy ?? 4;

      return {
        ok: true,
        logMessage: `${ctx.player.username} purified ${city.name} (+${heal} HP, +4 PE).`,
      };
    },
  },

  spear: {
    id: 'spear',
    onUse: (ctx) => {
      const result = singleTargetAttack(ctx);
      if (result.ok) {
        ctx.player.peaceEnergy += TOWERS.spear.stats.peaceEnergy ?? 3;
      }
      return result;
    },
  },

  mirage: {
    id: 'mirage',
    onUse: (ctx) => {
      if (ctx.target.kind !== 'friendly_city') {
        return { ok: false, error: 'Mirage must target a friendly city.' };
      }
      const city = findCity(ctx.player, ctx.target.cityId);
      if (!city || city.health <= 0) {
        return { ok: false, error: 'Invalid or destroyed target city.' };
      }

      let hpBoost = Math.floor(ctx.rng() * (80 - 40 + 1)) + 40; // Random between 40 and 80
      let incomeBoost = Math.floor(ctx.rng() * (120 - 60 + 1)) + 60; // Random between 60 and 120

      if (ctx.player.relics.includes('delirium')) {
        const used = ctx.player.relicCounters.delirium ?? 0;
        ctx.player.relicCounters.delirium = Math.min(10, used + 1);

        hpBoost = Math.floor(hpBoost * 1.3);
        incomeBoost = Math.floor(incomeBoost * 1.3);
      }

      const newMaxHealth = city.maxHealth + hpBoost;
      city.maxHealth = newMaxHealth;
      city.health = Math.min(city.health + hpBoost, newMaxHealth);
      city.baseIncome += incomeBoost;
      city.income += incomeBoost;

      return {
        ok: true,
        logMessage: `${ctx.player.username} played Mirage on ${city.name}, increasing Base HP by ${hpBoost}H and base Income by $${incomeBoost}.`,
      }
    }
  },

  flicker: {
    id: 'flicker',
    onUse: () => ({ ok: false, error: 'Flicker is a passive stash tower.' }),
  },

  sunburst: {
    id: 'sunburst',
    onUse: (ctx) => singleTargetAttack(ctx),
  },

  paintball: {
    id: 'paintball',
    onUse: (ctx) => {
      if (ctx.target.kind !== 'self') {
        return { ok: false, error: 'Paintball must target yourself.' };
      }
      ctx.player.critRate = Math.min(100, ctx.player.critRate + 5);
      if (ctx.player.relics.includes('colours')) {
        ctx.player.superCritRate = Math.min(50, ctx.player.superCritRate + 2);
      }
      return {
        ok: true,
        logMessage: `${ctx.player.username} used Paintball (+5% Crit Rate).`,
      };
    },
  },
  castle: {
    id: 'castle',
    onUse: (ctx) => placeFriendlyTower(ctx, 'defence'),
    onDestroyed: ({ city }) => {
      city.towers.push({
        id: `dam-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        towerId: 'dam',
        modifiers: [],
        currentDefence: TOWERS.dam.stats.defence,
      });
    },
  },

  dam: {
    id: 'dam',
    onUse: () => ({ ok: false, error: 'Dam is spawned automatically by Castle.' }),
    onDestroyed: ({ owner, city }) => {
      if (owner.relics.includes('stories')) {
        city.towers.push({
          id: `bridge-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          towerId: 'bridge',
          modifiers: [],
          currentDefence: TOWERS.bridge.stats.defence,
        });
      }
    },
  },

  bridge: {
    id: 'bridge',
    onUse: () => ({ ok: false, error: 'Bridge is spawned automatically by Dam.' }),
    onDestroyed: ({ owner, brokenThisHit }) => {
      const brokeCastle = brokenThisHit.includes('castle');
      const brokeDam = brokenThisHit.includes('dam');
      if (brokeCastle && brokeDam) owner.money += 200;
      else if (brokeDam) owner.money += 100;
      else owner.money += 50;
    },
  },

  flag: {
    id: 'flag',
    onUse: (ctx) => placeFriendlyTower(ctx, 'income'),
  },
};  