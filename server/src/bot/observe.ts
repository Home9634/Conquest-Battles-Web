import {
  ALL_CITY_COLOURS,
  ALL_RELIC_IDS,
  ClientCityView,
  ClientGameView,
  EFFECTS,
  EffectId,
  TOWERS,
} from '@conquest/shared';
import { BOT_TOWERS, MAX_BOT_DAYS, MAX_HAND_SLOTS } from './spec.js';

const EFFECT_IDS = Object.keys(EFFECTS) as EffectId[];

function encodeCities(cities: ClientCityView[], out: number[]): void {
  for (const colour of ALL_CITY_COLOURS) {
    const city = cities.find((c) => c.id === colour);
    if (!city || city.health <= 0) {
      // Dead or undrafted city -> all zeros (10 base slots + effects)
      out.push(0, 0, 0, 0, 0, 0, 0, 0, 0, 0);
      for (let i = 0; i < EFFECT_IDS.length; i++) out.push(0);
      continue;
    }

    const totalDef = city.towers.reduce((s, t) => s + (t.currentDefence ?? 0), 0);
    const hasForcefield = city.towers.some(
      (t) => t.towerId === 'forcefield' && (t.currentDefence ?? 0) > 0
    )
      ? 1
      : 0;
    const beanstalkDef = city.towers
      .filter((t) => t.towerId === 'beanstalk')
      .reduce((s, t) => s + (t.currentDefence ?? 0), 0);
    const wallDef = city.towers
      .filter((t) => t.towerId === 'wall')
      .reduce((s, t) => s + (t.currentDefence ?? 0), 0);

    const generators = city.towers.filter((t) => t.towerId === 'generator').length;
    const gardens = city.towers.filter((t) => t.towerId === 'garden').length;

    out.push(
      1,
      city.health / 1500,
      city.maxHealth / 1500,
      totalDef / 1500,
      hasForcefield,
      beanstalkDef / 1500,
      wallDef / 1500,
      city.income / 2500,
      generators / 5,
      gardens / 5
    );

    for (const eff of EFFECT_IDS) {
      const max = EFFECTS[eff].maxStacks || 1;
      out.push((city.effects[eff] ?? 0) / max);
    }
  }
}

/**
 * Turns ClientGameView into a fixed-length float array (~0..1 values)
 * that any neural network or bot can read consistently.
 */
export function encodeObservation(view: ClientGameView): number[] {
  const out: number[] = [];

  // Global
  out.push(
    Math.min(1, view.day / MAX_BOT_DAYS),
    view.day === 1 ? 1 : 0,
    view.turnPlayerId === view.you.userId ? 1 : 0
  );

  // You summary
  out.push(
    Math.min(1, view.you.money / 5000),
    Math.min(1, view.you.peaceEnergy / 20),
    Math.min(1, view.you.idr / 50),
    Math.min(1, view.you.healing / 1000),
    Math.min(1, view.you.maxHealing / 1000),
    view.you.critRate / 100,
    view.you.superCritRate / 50,
    Math.min(1, (view.you.stash.flicker ?? 0) / 10),
    view.you.endedDay ? 1 : 0
  );

  // Opponent summary
  out.push(
    Math.min(1, view.opponent.money / 5000),
    Math.min(1, view.opponent.peaceEnergy / 20),
    Math.min(1, view.opponent.idr / 50),
    Math.min(1, view.opponent.healing / 1000),
    Math.min(1, view.opponent.maxHealing / 1000),
    Math.min(1, view.opponent.inventoryCount / MAX_HAND_SLOTS),
    view.opponent.superCritRate / 50,
    Math.min(1, (view.opponent.stash.flicker ?? 0) / 10),
    view.opponent.endedDay ? 1 : 0
  );

  // Cities (5 yours + 5 opponent)
  encodeCities(view.you.cities, out);
  encodeCities(view.opponent.cities, out);

  // Drafted kits (which towers are unlocked this match)
  for (const tid of BOT_TOWERS) {
    out.push(view.you.kitTowers.includes(tid) ? 1 : 0);
  }
  for (const tid of BOT_TOWERS) {
    out.push(view.opponent.kitTowers.includes(tid) ? 1 : 0);
  }

  // Relics (yours + opponent + visible counters)
  for (const rid of ALL_RELIC_IDS) {
    out.push(view.you.relics.includes(rid) ? 1 : 0);
    out.push((view.you.relicCounters[rid] ?? 0) / 10);
  }
  for (const rid of ALL_RELIC_IDS) {
    out.push(view.opponent.relics.includes(rid) ? 1 : 0);
    out.push((view.opponent.relicCounters[rid] ?? 0) / 10);
  }

  // Hand Slots (0..MAX_HAND_SLOTS - 1)
  for (let slot = 0; slot < MAX_HAND_SLOTS; slot++) {
    const t = view.you.inventory[slot];
    if (!t) {
      for (let k = 0; k < BOT_TOWERS.length + 5; k++) out.push(0);
      continue;
    }

    for (const tid of BOT_TOWERS) {
      out.push(t.towerId === tid ? 1 : 0);
    }

    const def = TOWERS[t.towerId];
    out.push(
      1,
      (t.computedDamage ?? 0) / 1000,
      (t.computedBonusDamage ?? 0) / 200,
      (t.computedDefence ?? def.stats.defence ?? 0) / 1000,
      (t.computedIncome ?? def.stats.income ?? 0) / 1000
    );
  }

  return out;
}