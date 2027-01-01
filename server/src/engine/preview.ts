import { EFFECTS, TOWERS } from '@conquest/shared';
import {
  CityPreviewDelta,
  CityState,
  EffectId,
  GameState,
  InventoryTowerPreviewDelta,
  TargetPreview,
  UseTarget,
} from '@conquest/shared';
import { applyGameAction } from './actions.js';
import { getTowerStat } from './modifiers.js';

function totalCityDefence(city: CityState): number {
  return city.towers.reduce((sum, t) => sum + (t.currentDefence ?? 0), 0);
}

function diffCities(
  beforeCities: CityState[],
  afterCities: CityState[],
  owner: 'you' | 'opponent'
): CityPreviewDelta[] {
  const deltas: CityPreviewDelta[] = [];

  for (let i = 0; i < beforeCities.length; i++) {
    const before = beforeCities[i];
    const after = afterCities[i];
    if (!after) continue;

    const defenceBefore = totalCityDefence(before);
    const defenceAfter = totalCityDefence(after);

    const afterIds = new Set(after.towers.map((t) => t.id));
    const shieldsBroken = before.towers
      .filter((t) => (t.currentDefence ?? 0) > 0 && !afterIds.has(t.id))
      .map((t) => TOWERS[t.towerId].name);

    const effectsAdded: string[] = [];
    for (const effectId of Object.keys(before.effects) as EffectId[]) {
      const diff = after.effects[effectId] - before.effects[effectId];
      if (diff > 0) {
        effectsAdded.push(`+${diff} ${EFFECTS[effectId].name}`);
      }
    }

    const changed =
      before.health !== after.health ||
      defenceBefore !== defenceAfter ||
      before.income !== after.income ||
      shieldsBroken.length > 0 ||
      effectsAdded.length > 0;

    if (changed) {
      deltas.push({
        owner,
        cityId: before.id,
        cityName: before.name,
        healthBefore: before.health,
        healthAfter: after.health,
        defenceBefore,
        defenceAfter,
        incomeBefore: before.income,
        incomeAfter: after.income,
        shieldsBroken,
        effectsAdded,
        customNotes: []
      });
    }
  }

  return deltas;
}

export function previewTowerTargets(
  state: GameState,
  playerId: string,
  towerInstanceId: string
): TargetPreview[] {
  if (state.winnerId || state.turnPlayerId !== playerId) {
    return [];
  }

  const player = state.players[playerId];
  const opponentId = state.playerOrder[0] === playerId ? state.playerOrder[1] : state.playerOrder[0];
  const opponent = state.players[opponentId];
  if (!player || !opponent) return [];

  const tower = player.inventory.find((t) => t.id === towerInstanceId);
  if (!tower) return [];

  const def = TOWERS[tower.towerId];
  const targets: UseTarget[] = [];

  if (def.targetType === 'enemy_city') {
    for (const city of opponent.cities) {
      if (city.health > 0) {
        targets.push({ kind: 'enemy_city', cityId: city.id });
      }
    }
  } else if (def.targetType === 'friendly_city') {
    for (const city of player.cities) {
      if (city.health > 0) {
        targets.push({ kind: 'friendly_city', cityId: city.id });
      }
    }
  } else if (def.targetType === 'inventory_offence') {
    for (const invTower of player.inventory) {
      if (invTower.id !== towerInstanceId && TOWERS[invTower.towerId].category === 'offence') {
        targets.push({ kind: 'inventory_tower', towerInstanceId: invTower.id });
      }
    }
  } else if (def.targetType === 'self') {
    targets.push({ kind: 'self' });
  }

  return targets.map((target) => {
    const cloned = structuredClone(state);
    // 0.9999 avoids triggering random Crit or Beanstalk deflect in baseline preview
    const res = applyGameAction(
      cloned,
      playerId,
      { type: 'USE_TOWER', towerInstanceId, target },
      () => 0.9999
    );

    if (!res.ok) {
      return {
        target,
        ok: false,
        error: res.error,
        cityDeltas: [],
        idrBefore: player.idr,
        idrAfter: player.idr,
        peBefore: player.peaceEnergy,
        peAfter: player.peaceEnergy,
        maxHealingBefore: player.maxHealing,
        maxHealingAfter: player.maxHealing,
        rngNotes: [],
      };
    }

    const afterPlayer = cloned.players[playerId];
    const afterOpponent = cloned.players[opponentId];

    const cityDeltas = [
      ...diffCities(opponent.cities, afterOpponent.cities, 'opponent'),
      ...diffCities(player.cities, afterPlayer.cities, 'you'),
    ];

    let inventoryDelta: InventoryTowerPreviewDelta | undefined;
    if (target.kind === 'inventory_tower') {
      const targetId = target.towerInstanceId;
      const beforeInv = player.inventory.find((t) => t.id === targetId);
      const afterInv = afterPlayer.inventory.find((t) => t.id === targetId);
      if (beforeInv && afterInv) {
        inventoryDelta = {
          towerInstanceId: targetId,
          towerName: TOWERS[beforeInv.towerId].name,
          damageBefore: getTowerStat(beforeInv, 'damage'),
          damageAfter: getTowerStat(afterInv, 'damage'),
        };
      }
    }

    const rngNotes: string[] = [];
    if (def.category === 'offence') {
      if (player.critRate > 0) rngNotes.push(`${player.critRate}% Crit (+${player.critDamage}%)`);
      if (player.superCritRate > 0) {
        rngNotes.push(`${player.superCritRate}% Super Crit (+${player.superCritDamage}%)`);
      }

      const affectedOpponentCities =
        tower.towerId === 'cannon'
          ? opponent.cities.filter((c) => c.health > 0)
          : opponent.cities.filter((c) => target.kind === 'enemy_city' && c.id === target.cityId);

      const hasBeanstalk = affectedOpponentCities.some((c) =>
        c.towers.some((t) => t.towerId === 'beanstalk' && (t.currentDefence ?? 0) > 0)
      );
      if (hasBeanstalk && !opponent.relics.includes('growth')) {
        rngNotes.push('50% Beanstalk deflect (10%)');
      }
    }
    if (tower.towerId === 'orb' && player.relics.includes('magic')) {
      rngNotes.push('50% x2 Vulnerable');
    }

    if (tower.towerId === 'mirage' && target.kind === 'friendly_city') {
      const minClone = structuredClone(state);
      const maxClone = structuredClone(state);

      const minRes = applyGameAction(minClone, playerId, { type: 'USE_TOWER', towerInstanceId, target }, () => 0);
      if (!minRes.ok) {
        return {
          target,
          ok: false,
          error: minRes.error,
          cityDeltas: [],
          idrBefore: player.idr,
          idrAfter: player.idr,
          peBefore: player.peaceEnergy,
          peAfter: player.peaceEnergy,
          maxHealingBefore: player.maxHealing,
          maxHealingAfter: player.maxHealing,
          rngNotes: [],
        };
      }

      applyGameAction(maxClone, playerId, { type: 'USE_TOWER', towerInstanceId, target }, () => 0.9999);

      const targetId = target.cityId;
      const beforeCity = player.cities.find((c) => c.id === targetId)!;
      const minCity = minClone.players[playerId].cities.find((c) => c.id === targetId)!;
      const maxCity = maxClone.players[playerId].cities.find((c) => c.id === targetId)!;

      const minHp = minCity.health - beforeCity.health;
      const maxHp = maxCity.health - beforeCity.health;
      const minInc = minCity.income - beforeCity.income;
      const maxInc = maxCity.income - beforeCity.income;

      const beforeDef = totalCityDefence(beforeCity);

      return {
        target,
        ok: true,
        cityDeltas: [
          {
            owner: 'you',
            cityId: beforeCity.id,
            cityName: beforeCity.name,
            healthBefore: beforeCity.health,
            healthAfter: beforeCity.health,
            defenceBefore: beforeDef,
            defenceAfter: beforeDef,
            incomeBefore: beforeCity.income,
            incomeAfter: beforeCity.income,
            shieldsBroken: [],
            effectsAdded: [],
            customNotes: [
              `Base HP: +[${minHp}–${maxHp}H]`,
              `Income: +[$${minInc}–$${maxInc}/d]`,
            ],
          },
        ],
        idrBefore: player.idr,
        idrAfter: player.idr,
        peBefore: player.peaceEnergy,
        peAfter: player.peaceEnergy,
        maxHealingBefore: player.maxHealing,
        maxHealingAfter: player.maxHealing,
        rngNotes: [],
      };
    }

    return {
      target,
      ok: true,
      cityDeltas,
      inventoryDelta,
      idrBefore: player.idr,
      idrAfter: afterPlayer.idr,
      peBefore: player.peaceEnergy,
      peAfter: afterPlayer.peaceEnergy,
      maxHealingBefore: player.maxHealing,
      maxHealingAfter: afterPlayer.maxHealing,
      rngNotes,
    };
  });
}