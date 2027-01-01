import assert from 'node:assert/strict';
import test from 'node:test';
import { applyGameAction } from '../../actions.js';
import { buyTower, getCity, LOW_RNG, makeGame, NO_RNG, passTurnTo } from '../helpers.js';

test('Castle blocks crits and spawns Dam carrying over leftover damage', () => {
  const state = makeGame({
    p1Kit: ['sunburst'],
    p2Kit: ['castle'],
    money: 10000,
    startDay: 2,
  });

  state.players.p1.critRate = 100;
  passTurnTo(state, 'p2');
  const castle = buyTower(state, 'p2', 'castle');
  applyGameAction(state, 'p2', {
    type: 'USE_TOWER',
    towerInstanceId: castle.id,
    target: { kind: 'friendly_city', cityId: 'red' },
  });
  applyGameAction(state, 'p2', { type: 'END_TURN' });

  // p1 hits Castle (620 HP) with Sunburst (840 dmg, crit MUST be blocked -> no 1.4x)
  const sunburst = buyTower(state, 'p1', 'sunburst');
  const res = applyGameAction(
    state,
    'p1',
    {
      type: 'USE_TOWER',
      towerInstanceId: sunburst.id,
      target: { kind: 'enemy_city', cityId: 'red' },
    },
    LOW_RNG
  );
  assert.equal(res.ok, true);

  const bobRed = getCity(state, 'p2', 'red');
  assert.equal(bobRed.health, 1000);
  // Dam (310) takes leftover 840 - 620 = 220 -> 90 HP left
  assert.equal(bobRed.towers.length, 1);
  assert.equal(bobRed.towers[0].towerId, 'dam');
  assert.equal(bobRed.towers[0].currentDefence, 90);
});

test('Dam blocks Orb Vulnerable application', () => {
  const state = makeGame({
    p1Kit: ['orb', 'sunburst'],
    p2Kit: ['castle'],
    money: 10000,
    startDay: 2,
  });

  passTurnTo(state, 'p2');
  const castle = buyTower(state, 'p2', 'castle');
  applyGameAction(state, 'p2', {
    type: 'USE_TOWER',
    towerInstanceId: castle.id,
    target: { kind: 'friendly_city', cityId: 'red' },
  });
  applyGameAction(state, 'p2', { type: 'END_TURN' });

  // 580 Orb breaks? No, use Sunburst to leave Dam alive, then Orb into Dam
  const sb = buyTower(state, 'p1', 'sunburst');
  applyGameAction(state, 'p1', {
    type: 'USE_TOWER',
    towerInstanceId: sb.id,
    target: { kind: 'enemy_city', cityId: 'red' },
  }, NO_RNG);

  passTurnTo(state, 'p1');
  const orb = buyTower(state, 'p1', 'orb');
  applyGameAction(state, 'p1', {
    type: 'USE_TOWER',
    towerInstanceId: orb.id,
    target: { kind: 'enemy_city', cityId: 'red' },
  }, NO_RNG);

  // Dam survived? No, 580 broke 90 Dam -> wait: Orb breaks Dam, then hits city HP.
  // Check the case where Dam IS STILL ACTIVE after Orb:
  const state2 = makeGame({
    p1Kit: ['orb'],
    p2Kit: ['castle'],
    money: 10000,
    startDay: 2,
  });
  passTurnTo(state2, 'p2');
  const c2 = buyTower(state2, 'p2', 'castle');
  applyGameAction(state2, 'p2', {
    type: 'USE_TOWER',
    towerInstanceId: c2.id,
    target: { kind: 'friendly_city', cityId: 'red' },
  });
  applyGameAction(state2, 'p2', { type: 'END_TURN' });

  // Drop castle down to 500 HP so 580 Orb breaks Castle -> spawns Dam (310) -> Dam survives at 230 HP
  getCity(state2, 'p2', 'red').towers[0].currentDefence = 500;
  const orb2 = buyTower(state2, 'p1', 'orb');
  applyGameAction(state2, 'p1', {
    type: 'USE_TOWER',
    towerInstanceId: orb2.id,
    target: { kind: 'enemy_city', cityId: 'red' },
  }, NO_RNG);

  const red2 = getCity(state2, 'p2', 'red');
  assert.equal(red2.towers[0]?.towerId, 'dam');
  assert.equal(red2.effects.vulnerable, 0);
});

test('Relic of Stories spawns Bridge and refunds $200 / $100 / $50 properly', () => {
  const state = makeGame({
    p1Kit: ['sunburst', 'booster'],
    p2Kit: ['castle'],
    p2Relics: ['stories'],
    money: 10000,
    startDay: 2,
  });

  passTurnTo(state, 'p2');
  const castle = buyTower(state, 'p2', 'castle');
  applyGameAction(state, 'p2', {
    type: 'USE_TOWER',
    towerInstanceId: castle.id,
    target: { kind: 'friendly_city', cityId: 'red' },
  });
  applyGameAction(state, 'p2', { type: 'END_TURN' });

  const moneyBefore = state.players.p2.money;

  // Boost Sunburst x3 -> 840 * 1.45 = 1218 dmg (breaks Castle 620 + Dam 310 + Bridge 155 = 1085)
  const sb = buyTower(state, 'p1', 'sunburst');
  for (let i = 0; i < 3; i++) {
    const b = buyTower(state, 'p1', 'booster');
    applyGameAction(state, 'p1', {
      type: 'USE_TOWER',
      towerInstanceId: b.id,
      target: { kind: 'inventory_tower', towerInstanceId: sb.id },
    });
  }
  applyGameAction(state, 'p1', {
    type: 'USE_TOWER',
    towerInstanceId: sb.id,
    target: { kind: 'enemy_city', cityId: 'red' },
  }, NO_RNG);

  const bobRed = getCity(state, 'p2', 'red');
  assert.equal(bobRed.towers.length, 0);
  assert.equal(bobRed.health, 1000 - (1218 - 620 - 310 - 155));
  assert.equal(state.players.p2.money, moneyBefore + 200);
});