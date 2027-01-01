import assert from 'node:assert/strict';
import test from 'node:test';
import { applyGameAction, getTowerCost } from '../../actions.js';
import { previewTowerTargets } from '../../preview.js';
import { toPlayerView } from '../../sanitize.js';
import { buyTower, getCity, makeGame, NO_RNG, passTurnTo } from '../helpers.js';

test('Spear deals 3500% IDR using current IDR, shows live shop damage, and grants +3 PE after hit', () => {
  const state = makeGame({
    p1Kit: ['spear'],
    p1Relics: ['tranquility'], // +10 IDR -> Spear = 35 * 10 = 350 dmg
    money: 5000,
    startDay: 2,
  });

  const view = toPlayerView(state, 'p1');
  assert.equal(view.you.idr, 10);
  assert.equal(view.you.kitDamage?.spear, 350);

  const spear = buyTower(state, 'p1', 'spear');
  const peBefore = state.players.p1.peaceEnergy;

  applyGameAction(state, 'p1', {
    type: 'USE_TOWER',
    towerInstanceId: spear.id,
    target: { kind: 'enemy_city', cityId: 'red' },
  }, NO_RNG);

  assert.equal(getCity(state, 'p2', 'red').health, 1000 - 350);
  assert.equal(state.players.p1.peaceEnergy, peBefore + 3);
});