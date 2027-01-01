import { RelicId, StarterCityColour, TowerId } from '@conquest/shared';
import { applyGameAction, createGame } from '../actions.js';
import { GameState } from '@conquest/shared';

export const NO_RNG = () => 0.9999; // Never triggers crit, deflect, or 50%/30% rolls
export const LOW_RNG = () => 0;     // Always triggers crit, deflect, min-roll, or chance procs

export function makeGame(opts: {
  p1Cities?: StarterCityColour[];
  p2Cities?: StarterCityColour[];
  p1Kit: TowerId[];
  p2Kit?: TowerId[];
  p1Relics?: RelicId[];
  p2Relics?: RelicId[];
  money?: number;
  startDay?: number;
}): GameState {
  const state = createGame(
    'test',
    {
      userId: 'p1',
      username: 'Alice',
      cities: opts.p1Cities ?? ['red', 'green', 'yellow'],
      kitTowers: opts.p1Kit,
      relics: opts.p1Relics ?? [],
    },
    {
      userId: 'p2',
      username: 'Bob',
      cities: opts.p2Cities ?? ['red', 'green', 'blue'],
      kitTowers: opts.p2Kit ?? ['wall'],
      relics: opts.p2Relics ?? [],
    },
    () => 0.1 // p1 starts first
  );

  if (opts.money !== undefined) {
    state.players.p1.money = opts.money;
    state.players.p2.money = opts.money;
  }

  if (opts.startDay && opts.startDay > 1) {
    while (state.day < opts.startDay) {
      endBothDays(state);
    }
    if (opts.money !== undefined) {
      state.players.p1.money = opts.money;
      state.players.p2.money = opts.money;
    }
  }

  return state;
}

export function endBothDays(state: GameState): void {
  const first = state.turnPlayerId;
  applyGameAction(state, first, { type: 'END_TURN' });
  applyGameAction(state, state.turnPlayerId, { type: 'END_TURN' });
}

export function buyTower(state: GameState, playerId: string, towerId: TowerId, amount = 1) {
  const res = applyGameAction(state, playerId, { type: 'BUY_TOWER', towerId, amount });
  if (!res.ok) throw new Error(`buyTower(${towerId}) failed: ${res.error}`);
  const inv = state.players[playerId].inventory;
  return inv[inv.length - 1];
}

export function passTurnTo(state: GameState, targetPlayerId: string): void {
  if (state.turnPlayerId !== targetPlayerId) {
    applyGameAction(state, state.turnPlayerId, { type: 'END_TURN' });
  }
}

export function getCity(state: GameState, playerId: string, colour: StarterCityColour) {
  const city = state.players[playerId].cities.find((c) => c.id === colour);
  if (!city) throw new Error(`City ${colour} not found for ${playerId}`);
  return city;
}