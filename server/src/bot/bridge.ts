import readline from 'node:readline';
import {
  ALL_CITY_COLOURS,
  ALL_RELIC_IDS,
  GameState,
  RelicId,
  StarterCityColour,
  TowerId,
  TOWERS,
} from '@conquest/shared';
import { applyGameAction, createGame } from '../engine/actions.js';
import { toPlayerView } from '../engine/sanitize.js';
import { encodeObservation } from './observe.js';
import {
  BOT_TOWERS,
  getLegalActionMask,
  indexToAction,
  MAX_BOT_DAYS,
} from './spec.js';

function pickRandomCities(count = 3): StarterCityColour[] {
  const pool = [...ALL_CITY_COLOURS];
  const picked: StarterCityColour[] = [];
  while (picked.length < count && pool.length > 0) {
    const idx = Math.floor(Math.random() * pool.length);
    picked.push(pool.splice(idx, 1)[0]);
  }
  return picked;
}

function getMainHp(state: GameState, playerId: string): number {
  return state.players[playerId].cities
    .filter((c) => c.countsForElimination)
    .reduce((sum, c) => sum + c.health, 0);
}

function pickRandomLegalIndex(mask: boolean[]): number {
  const legal: number[] = [];
  for (let i = 0; i < mask.length; i++) {
    if (mask[i]) legal.push(i);
  }
  return legal[Math.floor(Math.random() * legal.length)];
}

function pickRandomBalancedKit(): TowerId[] {
  const categories = ['offence', 'defence', 'income', 'support'] as const;
  const kit: TowerId[] = [];

  for (const cat of categories) {
    const pool = BOT_TOWERS.filter((id) => TOWERS[id].category === cat && !kit.includes(id));
    if (pool.length > 0) {
      kit.push(pool[Math.floor(Math.random() * pool.length)]);
    }
  }

  const remaining = BOT_TOWERS.filter((id) => !kit.includes(id));
  if (remaining.length > 0) {
    kit.push(remaining[Math.floor(Math.random() * remaining.length)]);
  }

  return kit;
}

function pickRandomRelics(count = 3): RelicId[] {
  const pool = [...ALL_RELIC_IDS];
  const picked: RelicId[] = [];
  while (picked.length < count && pool.length > 0) {
    const idx = Math.floor(Math.random() * pool.length);
    picked.push(pool.splice(idx, 1)[0]);
  }
  return picked;
}

function runOpponentTurns(state: GameState): void {
  let guard = 0;
  while (!state.winnerId && state.day <= MAX_BOT_DAYS && state.turnPlayerId === 'p2') {
    const view = toPlayerView(state, 'p2');
    const mask = getLegalActionMask(view);
    const idx = pickRandomLegalIndex(mask);
    const action = indexToAction(idx, view);
    if (!action) break;

    const res = applyGameAction(state, 'p2', action);
    if (!res.ok) break;

    guard++;
    if (guard > 200) break;
  }
}

function resolveMatchWinner(state: GameState, hitStepCap: boolean): string | null {
  if (state.winnerId) return state.winnerId;
  if (state.day > MAX_BOT_DAYS || hitStepCap) {
    const hp1 = getMainHp(state, 'p1');
    const hp2 = getMainHp(state, 'p2');
    if (hp1 > hp2) return 'p1';
    if (hp2 > hp1) return 'p2';
  }
  return null;
}

function formatBoardSummary(state: GameState) {
  const summarize = (pid: string) => {
    const p = state.players[pid];
    const cities = p.cities
      .map((c) => {
        const def = c.towers.reduce((s, t) => s + (t.currentDefence ?? 0), 0);
        return `${c.name}:${c.health}H/${def}D/$${c.income}`;
      })
      .join(' | ');
    return `$${p.money} | ${cities}`;
  };
  return { p1: summarize('p1'), p2: summarize('p2') };
}

async function main() {
  let state: GameState | null = null;
  let mode: 'single' | 'two_player' = 'single';
  let keepLog = false;
  let gameCount = 0;
  let stepsThisGame = 0;

  const rl = readline.createInterface({
    input: process.stdin,
    crlfDelay: Infinity,
  });

  for await (const line of rl) {
    const trimmed = line.trim();
    if (!trimmed) continue;

    let msg: {
      cmd: 'reset' | 'step';
      action?: number;
      mode?: 'single' | 'two_player';
      keepLog?: boolean;
    };
    try {
      msg = JSON.parse(trimmed);
    } catch {
      process.stdout.write(JSON.stringify({ error: 'Invalid JSON' }) + '\n');
      continue;
    }

    if (msg.cmd === 'reset') {
      gameCount++;
      stepsThisGame = 0;
      mode = msg.mode === 'two_player' ? 'two_player' : 'single';
      keepLog = Boolean(msg.keepLog);

      state = createGame(
        `rl-${gameCount}`,
        {
          userId: 'p1',
          username: 'Bot_1',
          cities: pickRandomCities(3),
          kitTowers: pickRandomBalancedKit(),
          relics: pickRandomRelics(3),
        },
        {
          userId: 'p2',
          username: 'Bot_2',
          cities: pickRandomCities(3),
          kitTowers: pickRandomBalancedKit(),
          relics: pickRandomRelics(3),
        }
      );

      if (mode === 'single') {
        runOpponentTurns(state);
      }

      const activePlayer = state.turnPlayerId;
      const events = keepLog ? state.log.map((e) => e.text) : [];
      if (!keepLog) state.log = [];

      const view = toPlayerView(state, activePlayer);
      process.stdout.write(
        JSON.stringify({
          obs: encodeObservation(view),
          mask: getLegalActionMask(view),
          reward: 0,
          done: Boolean(state.winnerId || state.day > MAX_BOT_DAYS),
          activePlayer,
          day: state.day,
          hp: { p1: getMainHp(state, 'p1'), p2: getMainHp(state, 'p2') },
          botTowers: BOT_TOWERS,
          events,
          board: keepLog ? formatBoardSummary(state) : undefined,
        }) + '\n'
      );
      continue;
    }

    if (msg.cmd === 'step') {
      if (!state || state.winnerId || state.day > MAX_BOT_DAYS) {
        process.stdout.write(JSON.stringify({ error: 'Episode already finished. Send reset.' }) + '\n');
        continue;
      }

      const actingPlayer = mode === 'single' ? 'p1' : state.turnPlayerId;
      const logBefore = state.log.length;
      const myHpBefore = getMainHp(state, 'p1');
      const oppHpBefore = getMainHp(state, 'p2');

      const viewBefore = toPlayerView(state, actingPlayer);
      const action = indexToAction(msg.action ?? -1, viewBefore);
      if (!action) {
        process.stdout.write(JSON.stringify({ error: `Invalid action index: ${msg.action}` }) + '\n');
        continue;
      }

      const res = applyGameAction(state, actingPlayer, action);
      if (!res.ok) {
        process.stdout.write(JSON.stringify({ error: res.error }) + '\n');
        continue;
      }

      if (mode === 'single') {
        runOpponentTurns(state);
      }

      const events = keepLog ? state.log.map((e) => e.text) : [];
      if (!keepLog) state.log = [];

      stepsThisGame++;
      const hitStepCap = stepsThisGame >= 500;

      const myHpAfter = getMainHp(state, 'p1');
      const oppHpAfter = getMainHp(state, 'p2');
      const winner = resolveMatchWinner(state, hitStepCap);
      const done = Boolean(state.winnerId || state.day > MAX_BOT_DAYS || hitStepCap);

      let reward = 0;
      if (mode === 'single') {
        reward = (oppHpBefore - oppHpAfter - (myHpBefore - myHpAfter)) * 0.0003;
        if (done) {
          if (winner === 'p1') reward += 1.0;
          else if (winner === 'p2') reward -= 1.0;
        }
      }

      const nextPlayer = state.turnPlayerId;
      const viewAfter = toPlayerView(state, nextPlayer);

      process.stdout.write(
        JSON.stringify({
          obs: encodeObservation(viewAfter),
          mask: getLegalActionMask(viewAfter),
          reward,
          done,
          winner,
          activePlayer: nextPlayer,
          day: state.day,
          hp: { p1: myHpAfter, p2: oppHpAfter },
          events,
          board: keepLog ? formatBoardSummary(state) : undefined,
        }) + '\n'
      );
    }
  }
}

void main();