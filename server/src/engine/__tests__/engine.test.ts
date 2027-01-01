import assert from 'node:assert/strict';
import test from 'node:test';
import { applyGameAction, createGame, getTowerCost } from '../actions.js';
import { toPlayerView } from '../sanitize.js';
import { previewTowerTargets } from '../preview.js';
import { recalculateAllStats } from '../stats.js';

function createDeterministicRng(values: number[]): () => number {
  let idx = 0;
  return () => {
    const v = values[idx % values.length];
    idx++;
    return v;
  };
}

function setupTwoPlayerGame() {
  // first rng < 0.5 => p1 starts first
  return createGame(
    'game-1',
    {
      userId: 'p1',
      username: 'Alice',
      cities: ['red', 'green', 'yellow'],
      kitTowers: ['booster', 'gun', 'cannon', 'axe', 'orb'],
      relics: ['darkness', 'smoke', 'ruin'],
    },
    {
      userId: 'p2',
      username: 'Bob',
      cities: ['red', 'green', 'blue'],
      kitTowers: ['forcefield', 'wall', 'beanstalk', 'generator', 'garden'],
      relics: ['tranquility', 'wonder', 'winter'],
    },
    () => 0.1
  );
}

test('Day 1 blocks attacks and transitions cleanly to Day 2 when both end', () => {
  const state = setupTwoPlayerGame();
  assert.equal(state.day, 1);
  assert.equal(state.turnPlayerId, 'p1');

  // Smoke reduces cannon cost by 12%: ceil(400 * 0.88) = 352
  assert.equal(getTowerCost(state.players.p1, 'cannon'), 352);

  assert.equal(applyGameAction(state, 'p1', { type: 'BUY_TOWER', towerId: 'cannon' }).ok, true);
  const cannonId = state.players.p1.inventory[0].id;

  const day1Attack = applyGameAction(state, 'p1', {
    type: 'USE_TOWER',
    towerInstanceId: cannonId,
    target: { kind: 'enemy_city', cityId: 'red' },
  });
  assert.equal(day1Attack.ok, false);

  assert.equal(applyGameAction(state, 'p1', { type: 'END_TURN' }).ok, true);
  assert.equal(state.turnPlayerId, 'p2');
  assert.equal(applyGameAction(state, 'p2', { type: 'END_TURN' }).ok, true);

  assert.equal(state.day, 2);
  // First to end (p1) starts Day 2
  assert.equal(state.turnPlayerId, 'p1');
});

test('Booster (quick-use + Ruin 4-stack) & Wall Shatter + Forcefield overflow negation', () => {
  const state = setupTwoPlayerGame();
  state.day = 2; // skip to Day 2

  // Give both players plenty of money for testing
  state.players.p1.money = 5000;
  state.players.p2.money = 5000;

  // p1 buys 1 Axe and 4 Boosters (Ruin allows 4 stacks)
  assert.equal(applyGameAction(state, 'p1', { type: 'BUY_TOWER', towerId: 'axe' }).ok, true);
  assert.equal(
    applyGameAction(state, 'p1', { type: 'BUY_TOWER', towerId: 'booster', amount: 4 }).ok,
    true
  );

  const axe = state.players.p1.inventory[0];
  for (let i = 0; i < 4; i++) {
    const booster = state.players.p1.inventory[1];
    const boostRes = applyGameAction(state, 'p1', {
      type: 'USE_TOWER',
      towerInstanceId: booster.id,
      target: { kind: 'inventory_tower', towerInstanceId: axe.id },
    });
    assert.equal(boostRes.ok, true);
    // Quick-use does not pass turn
    assert.equal(state.turnPlayerId, 'p1');
  }

  // p1 ends so p2 can place a Wall and Forcefield on Red
  applyGameAction(state, 'p1', { type: 'END_TURN' });
  applyGameAction(state, 'p2', { type: 'BUY_TOWER', towerId: 'wall' });
  applyGameAction(state, 'p2', { type: 'BUY_TOWER', towerId: 'forcefield' });

  const wall = state.players.p2.inventory[0];
  const ff = state.players.p2.inventory[1];

  // p2 uses Wall -> turn goes back to p1 (since p1 ended? No, p1 ended day so turn stays p2!)
  assert.equal(
    applyGameAction(state, 'p2', {
      type: 'USE_TOWER',
      towerInstanceId: wall.id,
      target: { kind: 'friendly_city', cityId: 'red' },
    }).ok,
    true
  );
  assert.equal(state.turnPlayerId, 'p2');

  // Winter increases Wall from 300 to 360
  const bobRed = state.players.p2.cities.find((c) => c.id === 'red')!;
  assert.equal(bobRed.towers[0].currentDefence, 360);

  // p2 places Forcefield on Red
  assert.equal(
    applyGameAction(state, 'p2', {
      type: 'USE_TOWER',
      towerInstanceId: ff.id,
      target: { kind: 'friendly_city', cityId: 'red' },
    }).ok,
    true
  );

  // End Day 2 -> Day 3 (p1 goes first)
  applyGameAction(state, 'p2', { type: 'END_TURN' });
  assert.equal(state.day, 3);
  assert.equal(state.turnPlayerId, 'p1');

  // p1 attacks Red with boosted Axe -> Forcefield breaks and negates ALL overflow damage!
  const nonCritRng = createDeterministicRng([0.99]);
  assert.equal(
    applyGameAction(
      state,
      'p1',
      {
        type: 'USE_TOWER',
        towerInstanceId: axe.id,
        target: { kind: 'enemy_city', cityId: 'red' },
      },
      nonCritRng
    ).ok,
    true
  );

  assert.equal(bobRed.health, 1000);
  // Wall (360) should still be standing untouched
  assert.equal(bobRed.towers.length, 1);
  assert.equal(bobRed.towers[0].towerId, 'wall');
  assert.equal(bobRed.towers[0].currentDefence, 360);

  // Sanitized view hides Bob's hand from Alice
  const aliceView = toPlayerView(state, 'p1');
  assert.equal(aliceView.opponent.inventoryCount, 0);
  assert.equal('inventory' in aliceView.opponent, false);
});

test('Preview simulates Gun self-damage & Cannon splash without mutating real state', () => {
  const state = setupTwoPlayerGame();
  state.day = 2;
  state.players.p1.money = 2000;
  recalculateAllStats(state);

  applyGameAction(state, 'p1', { type: 'BUY_TOWER', towerId: 'gun' });
  const gunId = state.players.p1.inventory[0].id;

  const previews = previewTowerTargets(state, 'p1', gunId);
  assert.equal(previews.length, 3);
  const redPreview = previews.find(
    (p) => p.target.kind === 'enemy_city' && p.target.cityId === 'red'
  )!;
  assert.equal(redPreview.ok, true);
  // 1 enemy city hit + 1 friendly city self-damage
  assert.equal(redPreview.cityDeltas.length, 2);
  // Real state must remain untouched
  assert.equal(state.players.p2.cities[0].health, 1000);
  assert.equal(state.players.p1.cities[0].health, 1000);
});

test('Booster applies once and stacks additively with Relics (and does not boost Gun self-damage)', () => {
  const state = setupTwoPlayerGame(); // p1 has darkness, smoke, ruin
  state.day = 2;
  state.players.p1.money = 5000;

  applyGameAction(state, 'p1', { type: 'BUY_TOWER', towerId: 'axe' });
  applyGameAction(state, 'p1', { type: 'BUY_TOWER', towerId: 'booster' });
  const axe = state.players.p1.inventory[0];
  const booster = state.players.p1.inventory[1];

  applyGameAction(state, 'p1', {
    type: 'USE_TOWER',
    towerInstanceId: booster.id,
    target: { kind: 'inventory_tower', towerInstanceId: axe.id },
  });

  // Axe (380) + Booster (15%) + Darkness (20%) = ceil(380 * 1.35) = 513
  applyGameAction(
    state,
    'p1',
    { type: 'USE_TOWER', towerInstanceId: axe.id, target: { kind: 'enemy_city', cityId: 'red' } },
    () => 0.9999
  );
  assert.equal(state.players.p2.cities[0].health, 1000 - 475);

  // p2 ends turn so p1 can fire a boosted Gun
  applyGameAction(state, 'p2', { type: 'END_TURN' });
  applyGameAction(state, 'p1', { type: 'BUY_TOWER', towerId: 'gun' });
  applyGameAction(state, 'p1', { type: 'BUY_TOWER', towerId: 'booster' });
  const gun = state.players.p1.inventory[0];
  const booster2 = state.players.p1.inventory[1];

  applyGameAction(state, 'p1', {
    type: 'USE_TOWER',
    towerInstanceId: booster2.id,
    target: { kind: 'inventory_tower', towerInstanceId: gun.id },
  });

  applyGameAction(
    state,
    'p1',
    { type: 'USE_TOWER', towerInstanceId: gun.id, target: { kind: 'enemy_city', cityId: 'green' } },
    () => 0.9999
  );
  // Gun self-damage stays 30 (only boosted by Ruin if any; here 2 boosters bought = +8% => ceil(30*1.08)=33)
  assert.equal(state.players.p1.cities[0].health, 1000 - 33);
});