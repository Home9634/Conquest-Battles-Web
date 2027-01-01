import assert from 'node:assert/strict';
import test from 'node:test';
import { applyGameAction } from '../../actions.js';
import { buyTower, endBothDays, getCity, makeGame, NO_RNG, passTurnTo } from '../helpers.js';

test('Flag pays full $340 on first payout, then decays to $204 and $123', () => {
  const state = makeGame({
    p1Kit: ['flag'],
    p1Cities: ['red', 'green', 'yellow'], // base income: 400 + 450 + 500 = 1350
    money: 1000,
  });

  const flag = buyTower(state, 'p1', 'flag'); // -450 -> 550
  applyGameAction(state, 'p1', {
    type: 'USE_TOWER',
    towerInstanceId: flag.id,
    target: { kind: 'friendly_city', cityId: 'red' },
  });
  assert.equal(getCity(state, 'p1', 'red').income, 400 + 340);

  // Day 1 -> Day 2: pays 1350 + 340 = 1690, THEN decays flag to ceil(340 * 0.6) = 204
  endBothDays(state);
  assert.equal(state.players.p1.money, 550 + 1350 + 340);
  assert.equal(getCity(state, 'p1', 'red').income, 400 + 204);

  // Day 2 -> Day 3: pays 1350 + 204 = 1554, THEN decays flag to ceil(204 * 0.6) = 123
  endBothDays(state);
  assert.equal(state.players.p1.money, 550 + 1690 + 1350 + 204);
  assert.equal(getCity(state, 'p1', 'red').income, 400 + 123);
});

test('Relic of Victory grants +20% on Day 1 with 2+ Flags and resets decay on city kill', () => {
  const state = makeGame({
    p1Kit: ['flag', 'sunburst'],
    p1Relics: ['victory'],
    p2Cities: ['blue', 'green', 'red'],
    money: 5000,
  });

  const f1 = buyTower(state, 'p1', 'flag');
  applyGameAction(state, 'p1', {
    type: 'USE_TOWER',
    towerInstanceId: f1.id,
    target: { kind: 'friendly_city', cityId: 'red' },
  });
  assert.equal(getCity(state, 'p1', 'red').income, 400 + 340); // only 1 flag

  passTurnTo(state, 'p1');
  const f2 = buyTower(state, 'p1', 'flag');
  applyGameAction(state, 'p1', {
    type: 'USE_TOWER',
    towerInstanceId: f2.id,
    target: { kind: 'friendly_city', cityId: 'red' },
  });
  // 2 fresh flags: each gets +20% -> ceil(340 * 1.2) = 408 each
  assert.equal(getCity(state, 'p1', 'red').income, 400 + 408 + 408);

  // Advance to Day 2: bonus expires & flags decay to 204 each
  endBothDays(state);
  assert.equal(getCity(state, 'p1', 'red').income, 400 + 204 + 204);

  // Kill Bob's Blue (600 HP) with Sunburst (840) -> Victory resets both flags back to Day 1 (+20%!)
  passTurnTo(state, 'p1');
  const sb = buyTower(state, 'p1', 'sunburst');
  applyGameAction(state, 'p1', {
    type: 'USE_TOWER',
    towerInstanceId: sb.id,
    target: { kind: 'enemy_city', cityId: 'blue' },
  }, NO_RNG);

  assert.equal(getCity(state, 'p2', 'blue').health, 0);
  assert.equal(getCity(state, 'p1', 'red').income, 400 + 408 + 408);
});