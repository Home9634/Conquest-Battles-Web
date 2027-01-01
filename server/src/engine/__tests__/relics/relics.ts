import assert from 'node:assert/strict';
import test from 'node:test';
import { applyGameAction } from '../../actions.js';
import { buyTower, getCity, LOW_RNG, makeGame, NO_RNG, passTurnTo } from '../helpers.js';

test('Relic of Corruption adds 17 + 7% remaining HP bonus on every 2nd Axe attack', () => {
  const state = makeGame({
    p1Kit: ['axe'],
    p1Relics: ['corruption'],
    money: 5000,
    startDay: 2,
  });

  const a1 = buyTower(state, 'p1', 'axe');
  applyGameAction(state, 'p1', {
    type: 'USE_TOWER',
    towerInstanceId: a1.id,
    target: { kind: 'enemy_city', cityId: 'red' },
  }, NO_RNG);
  assert.equal(getCity(state, 'p2', 'red').health, 620); // 1st attack: no corruption

  passTurnTo(state, 'p1');
  const a2 = buyTower(state, 'p1', 'axe');
  applyGameAction(state, 'p1', {
    type: 'USE_TOWER',
    towerInstanceId: a2.id,
    target: { kind: 'enemy_city', cityId: 'red' },
  }, NO_RNG);

  // 2nd attack: 620 - 380 = 240 remaining, then 17 + ceil(0.07 * 240) = 34 -> 206 HP
  assert.equal(getCity(state, 'p2', 'red').health, 206);
});

test('Relic of Magic boosts Orb per Vulnerable across all enemy cities and doubles applied stacks', () => {
  const state = makeGame({
    p1Kit: ['orb'],
    p1Relics: ['magic'],
    money: 5000,
    startDay: 2,
  });

  getCity(state, 'p2', 'red').effects.vulnerable = 2;
  getCity(state, 'p2', 'green').effects.vulnerable = 1; // 3 total across enemy cities

  const orb = buyTower(state, 'p1', 'orb');
  applyGameAction(state, 'p1', {
    type: 'USE_TOWER',
    towerInstanceId: orb.id,
    target: { kind: 'enemy_city', cityId: 'green' },
  }, LOW_RNG);

  // Target green vuln: +15%, Magic total vuln (3): +15% -> +30% => ceil(580 * 1.30) = 754
  assert.equal(getCity(state, 'p2', 'green').health, 900 - 754);
  // LOW_RNG triggers 50% double stack: 1 + 2 = 3
  assert.equal(getCity(state, 'p2', 'green').effects.vulnerable, 3);
});

test('Relic of Growth forces 100% Beanstalk deflect and buffs Garden income/healing', () => {
  const state = makeGame({
    p1Kit: ['beanstalk', 'garden'],
    p1Relics: ['growth'],
    p2Kit: ['axe'],
    money: 10000,
    startDay: 2,
  });

  const b1 = buyTower(state, 'p1', 'beanstalk');
  applyGameAction(state, 'p1', {
    type: 'USE_TOWER',
    towerInstanceId: b1.id,
    target: { kind: 'friendly_city', cityId: 'red' },
  });
  buyTower(state, 'p1', 'beanstalk'); // 2nd owned in hand -> +20% Garden

  passTurnTo(state, 'p1');
  const garden = buyTower(state, 'p1', 'garden');
  applyGameAction(state, 'p1', {
    type: 'USE_TOWER',
    towerInstanceId: garden.id,
    target: { kind: 'friendly_city', cityId: 'red' },
  });

  assert.equal(getCity(state, 'p1', 'red').income, 400 + Math.ceil(535 * 1.2));
  assert.equal(state.players.p1.maxHealing, Math.ceil(180 * 1.2));

  // Even with NO_RNG (0.9999), Growth Beanstalk MUST deflect 10% (ceil(380 * 0.1) = 38) to all Bob cities
  passTurnTo(state, 'p2');
  const axe = buyTower(state, 'p2', 'axe');
  applyGameAction(state, 'p2', {
    type: 'USE_TOWER',
    towerInstanceId: axe.id,
    target: { kind: 'enemy_city', cityId: 'red' },
  }, NO_RNG);

  assert.equal(getCity(state, 'p2', 'red').health, 1000 - 38);
  assert.equal(getCity(state, 'p2', 'green').health, 900 - 38);
});

test('Relic of Cleansing scales city maxHealth with PE and caps at +60%', () => {
  const state = makeGame({
    p1Kit: ['generator'],
    p1Relics: ['cleansing'],
    money: 5000,
  });

  const gen = buyTower(state, 'p1', 'generator'); // +2 PE -> +6% max HP
  applyGameAction(state, 'p1', {
    type: 'USE_TOWER',
    towerInstanceId: gen.id,
    target: { kind: 'friendly_city', cityId: 'red' },
  });
  assert.equal(getCity(state, 'p1', 'red').maxHealth, 1060);
  assert.equal(getCity(state, 'p1', 'red').health, 1060);

  // Push PE to 25 (past 20 cap) -> caps at +60% (1600)
  state.players.p1.peaceEnergy = 25;
  passTurnTo(state, 'p1');
  const g2 = buyTower(state, 'p1', 'generator');
  applyGameAction(state, 'p1', {
    type: 'USE_TOWER',
    towerInstanceId: g2.id,
    target: { kind: 'friendly_city', cityId: 'red' },
  });
  assert.equal(getCity(state, 'p1', 'red').maxHealth, 1600);
});

test('Relic of Glitching saves Forcefield once per day and applies Pulse on break', () => {
  const state = makeGame({
    p1Kit: ['axe'],
    p2Kit: ['forcefield'],
    p2Relics: ['glitching'],
    money: 5000,
    startDay: 2,
  });

  passTurnTo(state, 'p2');
  const ff = buyTower(state, 'p2', 'forcefield');
  applyGameAction(state, 'p2', {
    type: 'USE_TOWER',
    towerInstanceId: ff.id,
    target: { kind: 'friendly_city', cityId: 'red' },
  });

  // 1st hit with LOW_RNG (< 30%): Forcefield survives!
  const a1 = buyTower(state, 'p1', 'axe');
  applyGameAction(state, 'p1', {
    type: 'USE_TOWER',
    towerInstanceId: a1.id,
    target: { kind: 'enemy_city', cityId: 'red' },
  }, LOW_RNG);
  assert.equal(getCity(state, 'p2', 'red').towers[0]?.towerId, 'forcefield');
  assert.equal(getCity(state, 'p2', 'red').effects.pulse, 0);

  // 2nd hit same day even with LOW_RNG: breaks & grants Pulse (+10% income, +5% IDR)
  passTurnTo(state, 'p1');
  const a2 = buyTower(state, 'p1', 'axe');
  applyGameAction(state, 'p1', {
    type: 'USE_TOWER',
    towerInstanceId: a2.id,
    target: { kind: 'enemy_city', cityId: 'red' },
  }, LOW_RNG);
  assert.equal(getCity(state, 'p2', 'red').towers.length, 0);
  assert.equal(getCity(state, 'p2', 'red').effects.pulse, 1);
  assert.equal(state.players.p2.idr, 5);
  assert.equal(getCity(state, 'p2', 'red').income, 440);
});