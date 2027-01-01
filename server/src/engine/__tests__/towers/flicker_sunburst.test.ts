import assert from 'node:assert/strict';
import test from 'node:test';
import { applyGameAction } from '../../actions.js';
import { toPlayerView } from '../../sanitize.js';
import { buyTower, endBothDays, makeGame } from '../helpers.js';

test('Flicker daily purchase limit is 3 and doubles Sunburst daily scaling', () => {
  const state = makeGame({
    p1Kit: ['flicker', 'sunburst', 'axe'],
    money: 5000,
  });

  // Can buy 3 flickers, 4th blocked
  assert.equal(applyGameAction(state, 'p1', { type: 'BUY_TOWER', towerId: 'flicker', amount: 3 }).ok, true);
  assert.equal(applyGameAction(state, 'p1', { type: 'BUY_TOWER', towerId: 'flicker' }).ok, false);

  const axe = buyTower(state, 'p1', 'axe');
  const sb = buyTower(state, 'p1', 'sunburst');

  // Day 1 -> Day 2:
  // Axe gets 3 * 5% = +15% -> ceil(380 * 1.15) = 437
  // Sunburst gets (15% + 3 * 5%) * 2 = +60% -> ceil(840 * 1.60) = 1344
  endBothDays(state);

  const view = toPlayerView(state, 'p1');
  const axeView = view.you.inventory.find((t) => t.id === axe.id)!;
  const sbView = view.you.inventory.find((t) => t.id === sb.id)!;

  assert.equal(axeView.computedDamage, 437);
  assert.equal(sbView.computedDamage, 1344);
});

test('Sunburst scales by +15% per day when no Flickers are owned', () => {
  const state = makeGame({
    p1Kit: ['sunburst'],
    money: 5000,
  });

  const sb = buyTower(state, 'p1', 'sunburst');
  endBothDays(state);

  const view = toPlayerView(state, 'p1');
  const sbView = view.you.inventory.find((t) => t.id === sb.id)!;
  assert.equal(sbView.computedDamage, Math.ceil(840 * 1.15));
});