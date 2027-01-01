import { CITIES, TOWERS, DEFAULT_MATCH_CONFIG, createEmptyEffects, MatchConfig } from '@conquest/shared';
import {
  CityState,
  GameAction,
  GameState,
  PlayerBattleState,
  RelicId,
  StarterCityColour,
  TowerId,
  TowerInstance,
} from '../../../shared/src/types/game.js';
import { resolveHit } from './battle.js';
import { progressDay } from './day.js';
import { getTowerStat } from './modifiers.js';
import { RELIC_BEHAVIORS } from './relics.js';
import { recalculateAllStats } from './stats.js';
import { TOWER_BEHAVIORS } from './towers.js';

export interface CreatePlayerDraftInput {
  userId: string;
  username: string;
  cities: StarterCityColour[];
  kitTowers: TowerId[];
  relics: RelicId[];
}

export interface ActionResult {
  ok: boolean;
  error?: string;
}

function makeId(rng: () => number): string {
  return Math.floor(rng() * 1e12).toString(36) + Date.now().toString(36);
}

function buildCity(colour: StarterCityColour): CityState {
  const def = CITIES[colour];
  return {
    id: colour,
    name: def.name,
    health: def.baseHealth,
    maxHealth: def.baseHealth,
    healthBuff: 0,
    baseIncome: def.baseIncome,
    income: def.baseIncome,
    incomeBoost: 0,
    countsForElimination: true,
    effectsImmune: false,
    towers: [],
    effects: createEmptyEffects(),
  };
}

export function createGame(
  gameId: string,
  p1: CreatePlayerDraftInput,
  p2: CreatePlayerDraftInput,
  rng: () => number = Math.random,
  config: Partial<MatchConfig> = {}
): GameState {
  const makePlayer = (input: CreatePlayerDraftInput): PlayerBattleState => {
    const cities = input.cities.map(buildCity);
    const startingMoney = cities.reduce((sum, c) => sum + c.baseIncome, 0);
    return {
      userId: input.userId,
      username: input.username,
      cities,
      kitTowers: [...input.kitTowers],
      relics: [...input.relics],
      relicCounters: {},
      money: startingMoney,
      inventory: [],
      stash: {},
      healing: 0,
      maxHealing: 0,
      peaceEnergy: 0,
      idr: 0,
      critRate: 0,
      critDamage: 40,
      superCritRate: 0,
      superCritDamage: 80,
      dailyPurchases: {},
      dailyUses: {},
      endedDay: false,
    };
  };

  const firstTurn = rng() < 0.5 ? p1.userId : p2.userId;

  const state: GameState = {
    id: gameId,
    day: 1,
    config: { ...DEFAULT_MATCH_CONFIG, ...config },
    turnPlayerId: firstTurn,
    firstToEndPlayerId: null,
    players: {
      [p1.userId]: makePlayer(p1),
      [p2.userId]: makePlayer(p2),
    },
    playerOrder: [p1.userId, p2.userId],
    winnerId: null,
    winReason: null,
    log: [{ text: `Day 1 started. ${firstTurn === p1.userId ? p1.username : p2.username} goes first.` }],
  };

  recalculateAllStats(state);
  return state;
}

export function getTowerCost(player: PlayerBattleState, towerId: TowerId): number {
  const baseCost = TOWERS[towerId].cost;
  let discountPercent = 0;
  for (const relicId of player.relics) {
    const hook = RELIC_BEHAVIORS[relicId].modifyCostDiscountPercent;
    if (hook) discountPercent += hook(towerId, player);
  }
  return Math.max(0, Math.ceil(baseCost * (1 - discountPercent / 100) - 1e-9));
}

function getOpponentId(state: GameState, playerId: string): string {
  return state.playerOrder[0] === playerId ? state.playerOrder[1] : state.playerOrder[0];
}

function checkWinner(state: GameState): void {
  for (const playerId of state.playerOrder) {
    const player = state.players[playerId];
    const mainHealth = player.cities
      .filter((c) => c.countsForElimination)
      .reduce((sum, c) => sum + c.health, 0);

    if (mainHealth <= 0) {
      state.winnerId = getOpponentId(state, playerId);
      state.winReason = 'eliminated';
      state.log.push({ text: `${state.players[state.winnerId].username} wins!` });
      return;
    }
  }
}

function advanceTurn(state: GameState): void {
  const currentId = state.turnPlayerId;
  const otherId = getOpponentId(state, currentId);
  const current = state.players[currentId];
  const other = state.players[otherId];

  if (current.endedDay && other.endedDay) {
    progressDay(state);
    state.turnPlayerId = state.firstToEndPlayerId ?? otherId;
    state.firstToEndPlayerId = null;
    return;
  }

  if (!other.endedDay) {
    state.turnPlayerId = otherId;
  }
}

export function applyGameAction(
  state: GameState,
  playerId: string,
  action: GameAction,
  rng: () => number = Math.random
): ActionResult {
  if (state.winnerId) {
    return { ok: false, error: 'Game has already ended.' };
  }

  const player = state.players[playerId];
  if (!player) {
    return { ok: false, error: 'Player not in this game.' };
  }

  const opponent = state.players[getOpponentId(state, playerId)];

  if (action.type === 'RESIGN') {
    state.winnerId = opponent.userId;
    state.winReason = 'resign';
    state.log.push({ text: `${player.username} resigned. ${opponent.username} wins!` });
    return { ok: true };
  }

  if (state.turnPlayerId !== playerId) {
    return { ok: false, error: 'It is not your turn.' };
  }

  if (action.type === 'BUY_TOWER') {
    const { towerId } = action;
    const amount = Math.max(1, Math.floor(action.amount ?? 1));
    const def = TOWERS[towerId];

    if (!def || def.buyable === false) {
      return { ok: false, error: 'Tower cannot be purchased.' };
    }
    if (!player.kitTowers.includes(towerId)) {
      return { ok: false, error: 'Tower is not in your kit.' };
    }

    if (def.dailyPurchaseLimit !== undefined) {
      const boughtToday = player.dailyPurchases[towerId] ?? 0;
      if (boughtToday + amount > def.dailyPurchaseLimit) {
        return {
          ok: false,
          error: `Daily purchase limit (${def.dailyPurchaseLimit}) exceeded for ${def.name}.`,
        };
      }
    }

    const unitCost = getTowerCost(player, towerId);
    const totalCost = unitCost * amount;
    if (player.money < totalCost) {
      return { ok: false, error: `Not enough money (need $${totalCost}).` };
    }

    player.money -= totalCost;
    if (def.dailyPurchaseLimit !== undefined) {
      player.dailyPurchases[towerId] = (player.dailyPurchases[towerId] ?? 0) + amount;
    }

    for (let i = 0; i < amount; i++) {
      if (def.stashed) {
        player.stash[towerId] = (player.stash[towerId] ?? 0) + 1;
      } else {
        const instance: TowerInstance = {
          id: makeId(rng),
          towerId,
          modifiers: [],
        };
        for (const relicId of player.relics) {
          RELIC_BEHAVIORS[relicId].onTowerPurchased?.(instance, player);
        }
        player.inventory.push(instance);
      }
    }

    state.log.push({ text: `${player.username} bought ${amount}x ${def.name} ($${totalCost}).`, privateTo: playerId });
    return { ok: true };
  }

  if (action.type === 'USE_TOWER') {
    const idx = player.inventory.findIndex((t) => t.id === action.towerInstanceId);
    if (idx === -1) {
      return { ok: false, error: 'Tower not found in inventory.' };
    }

    const tower = player.inventory[idx];
    const def = TOWERS[tower.towerId];

    if (def.category === 'offence' && state.day === 1) {
      return { ok: false, error: 'You cannot attack enemy cities on Day 1.' };
    }

    if (def.dailyUseLimit !== undefined) {
      const usedToday = player.dailyUses[tower.towerId] ?? 0;
      if (usedToday >= def.dailyUseLimit) {
        return { ok: false, error: `Daily use limit (${def.dailyUseLimit}) reached for ${def.name}.` };
      }
    }

    const behavior = TOWER_BEHAVIORS[tower.towerId];
    const result = behavior.onUse({
      state,
      player,
      opponent,
      tower,
      target: action.target,
      rng,
      resolveHit: (hitParams) => resolveHit(state, hitParams, rng),
    });

    if (!result.ok) {
      return result;
    }

    // Consume tower from inventory
    const updatedIdx = player.inventory.findIndex((t) => t.id === tower.id);
    if (updatedIdx !== -1) {
      player.inventory.splice(updatedIdx, 1);
    }

    if (def.dailyUseLimit !== undefined) {
      player.dailyUses[tower.towerId] = (player.dailyUses[tower.towerId] ?? 0) + 1;
    }

    if (result.logMessage) {
      state.log.push({
        text: result.logMessage,
        privateTo: result.private ? playerId : undefined,
      });
    }

    recalculateAllStats(state);
    checkWinner(state);

    if (!state.winnerId && !def.quickUse) {
      advanceTurn(state);
    }

    return { ok: true };
  }

  if (action.type === 'SELL_TOWER') {
    if (!state.config.allowSellTowers) {
      return { ok: false, error: 'Selling towers is disabled in this match.' };
    }
    const idx = player.inventory.findIndex((t) => t.id === action.towerInstanceId);
    if (idx === -1) {
      return { ok: false, error: 'Tower not found in inventory.' };
    }

    const [removed] = player.inventory.splice(idx, 1);
    const worth = getTowerStat(removed, 'worth');
    player.money += worth;
    state.log.push({ text: `${player.username} sold ${TOWERS[removed.towerId].name} for $${worth}.`, privateTo: playerId });
    recalculateAllStats(state);
    return { ok: true };
  }

  if (action.type === 'END_TURN') {
    player.endedDay = true;
    if (state.firstToEndPlayerId === null) {
      state.firstToEndPlayerId = playerId;
    }
    state.log.push({ text: `${player.username} ended their day.` });
    advanceTurn(state);
    return { ok: true };
  }

  return { ok: false, error: 'Unknown action.' };
}