import assert from 'node:assert/strict';
import test from 'node:test';
import { applyGameAction, getTowerCost } from '../../actions.js';
import { previewTowerTargets } from '../../preview.js';
import { buyTower, makeGame, passTurnTo } from '../helpers.js';


test('Mirage preview shows min-max range, and Delirium boosts rolls + stacks additively with Smoke', () => {
  const state = makeGame({
    p1Kit: ['mirage', 'cannon', 'axe'],
    p1Relics: ['delirium', 'smoke'],
    money: 20000,
  });

  const mirage = buyTower(state, 'p1', 'mirage');
  const previews = previewTowerTargets(state, 'p1', mirage.id);
  const redPreview = previews.find((p) => p.target.kind === 'friendly_city' && p.target.cityId === 'red')!;
  assert.equal(redPreview.ok, true);
  assert.ok(redPreview.cityDeltas[0]?.customNotes?.length, 'Expected Mirage customNotes range');

  // Use 12 Mirages -> Delirium discount caps at -20%
  for (let i = 0; i < 12; i++) {
    passTurnTo(state, 'p1');
    const m = state.players.p1.inventory[0] ?? buyTower(state, 'p1', 'mirage');
    applyGameAction(state, 'p1', {
      type: 'USE_TOWER',
      towerInstanceId: m.id,
      target: { kind: 'friendly_city', cityId: 'red' },
    });
  }

  // Axe ($600) with -20% Delirium = $480
  assert.equal(getTowerCost(state.players.p1, 'axe'), 480);
  // Cannon ($400) with -12% Smoke + -20% Delirium = -32% additive = $272
  assert.equal(getTowerCost(state.players.p1, 'cannon'), 272);
});