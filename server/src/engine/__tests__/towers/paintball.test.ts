import assert from 'node:assert/strict';
import test from 'node:test';
import { applyGameAction } from '../../actions.js';
import { buyTower, makeGame, passTurnTo } from '../helpers.js';

test('Paintball limits to 3 buys/day and increases Crit Rate (+5%) & Colours Super Crit (+2%)', () => {
  const state = makeGame({
    p1Kit: ['paintball'],
    p1Relics: ['colours'],
    money: 5000,
  });

  assert.equal(applyGameAction(state, 'p1', { type: 'BUY_TOWER', towerId: 'paintball', amount: 3 }).ok, true);
  assert.equal(applyGameAction(state, 'p1', { type: 'BUY_TOWER', towerId: 'paintball' }).ok, false);

  for (let i = 0; i < 2; i++) {
    passTurnTo(state, 'p1');
    const pb = state.players.p1.inventory[0];
    applyGameAction(state, 'p1', {
      type: 'USE_TOWER',
      towerInstanceId: pb.id,
      target: { kind: 'self' }, // adjust if you used 'self'
    });
  }

  assert.equal(state.players.p1.critRate, 10);
  assert.equal(state.players.p1.superCritRate, 4);
});