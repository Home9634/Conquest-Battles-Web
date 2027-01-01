import assert from 'node:assert/strict';
import test from 'node:test';
import { applyGameAction, createGame } from '../actions.js';
import { toPlayerView } from '../sanitize.js';
import { encodeObservation } from '../../bot/observe.js';
import { BOT_TOWERS, getLegalActionMask, indexToAction, MAX_BOT_DAYS, TOTAL_ACTIONS } from '../../bot/spec.js';

function pickRandomTrueIndex(mask: boolean[]): number {
  const legal: number[] = [];
  for (let i = 0; i < mask.length; i++) {
    if (mask[i]) legal.push(i);
  }
  return legal[Math.floor(Math.random() * legal.length)];
}

test('Random legal bot completes 200 full sandbox matches with zero illegal actions', () => {
  let obsLength: number | null = null;
  let p1Wins = 0;
  let p2Wins = 0;
  let tiebreakers = 0;
  let totalSteps = 0;

  for (let g = 0; g < 200; g++) {
    const state = createGame(
      `sim-${g}`,
      {
        userId: 'p1',
        username: 'Bot1',
        cities: ['red', 'green', 'yellow'],
        kitTowers: [...BOT_TOWERS],
        relics: [],
      },
      {
        userId: 'p2',
        username: 'Bot2',
        cities: ['red', 'green', 'blue'],
        kitTowers: [...BOT_TOWERS],
        relics: [],
      }
    );

    let steps = 0;
    while (!state.winnerId && state.day <= MAX_BOT_DAYS) {
      const currentId = state.turnPlayerId;
      const view = toPlayerView(state, currentId);
      const obs = encodeObservation(view);

      if (obsLength === null) obsLength = obs.length;
      assert.equal(obs.length, obsLength);

      const mask = getLegalActionMask(view);
      assert.equal(mask.length, TOTAL_ACTIONS);

      const actionIdx = pickRandomTrueIndex(mask);
      const action = indexToAction(actionIdx, view);
      assert.ok(action, `indexToAction returned null for legal index ${actionIdx}`);

      const res = applyGameAction(state, currentId, action);
      assert.equal(res.ok, true, `Legal action failed: ${res.error}`);

      steps++;
      assert.ok(steps < 2000, 'Match exceeded safety step cap');
    }

    totalSteps += steps;
    if (state.winnerId === 'p1') p1Wins++;
    else if (state.winnerId === 'p2') p2Wins++;
    else tiebreakers++;
  }

  console.log(
    `200 sandbox games finished | avg steps: ${(totalSteps / 200).toFixed(1)} | p1: ${p1Wins}, p2: ${p2Wins}, day-cap: ${tiebreakers} | obsSize: ${obsLength} | actions: ${TOTAL_ACTIONS}`
  );
  assert.ok(p1Wins + p2Wins > 0);
});