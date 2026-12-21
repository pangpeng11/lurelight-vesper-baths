// Node unit tests: matrix, Poolkeeper AI, habit learning, real-wing search, guards.
// Run: node --test tests/lurelight.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildNightConfig, computeNightIndex, decodeNightIndex, MATRIX_DIMENSIONS } from '../game/src/night-matrix.js';
import { generateVesperWing, TILE } from '../game/src/vesper-baths.js';
import { createLightPoolRegistry, registerPool, updateLampPool, spawnFlarePool, emitNoiseEvent, POOL_KINDS } from '../game/src/light-pools.js';
import { createPoolkeeper, stepPoolkeeper, selectWinningTarget, habitDiscountForPool, POOLKEEPER_STATES as S } from '../game/src/poolkeeper-ai.js';
import { createKeeperPlayer, stepPlayer } from '../game/src/keeper-player.js';

const cfg = (over = {}) => buildNightConfig({ wing: 0, haunting: 0, lens: 5, flood: 1, temperament: 0, ...over }, 1);
const darkPlayer = (x, z, c) => ({ x, z, lampOn: false, lens: c.lens, stats: { poolsUsedAsBait: 0, closestApproachM: 99 } });
const step = (k, reg, p, baths, c, n = 4) => { for (let i = 0; i < n; i++) stepPoolkeeper(k, 0.1, reg, p, baths, c); };

test('matrix: 9x12x6x4x3 = 7776 bijective nights', () => {
  assert.equal(MATRIX_DIMENSIONS.totalNights, 7776);
  const seen = new Set();
  for (let i = 0; i < 7776; i++) { assert.equal(computeNightIndex(decodeNightIndex(i)), i); seen.add(i); }
  assert.equal(seen.size, 7776);
});

test('AI: brightest pool wins, noise overrides, lit-close lunges, dark is safe', () => {
  const c = cfg(), baths = generateVesperWing(c);
  const reg = createLightPoolRegistry();
  registerPool(reg, { kind: POOL_KINDS.EMERGENCY, x: 3, z: 0, brightness: 0.92, radius: 4.5, fixed: true });
  spawnFlarePool(reg, -3, 0.4, 0, 16);
  const k = createPoolkeeper(c, { x: 0, z: 0 });
  assert.equal(selectWinningTarget(k, reg, darkPlayer(20, 20, c), baths, c).poolKind, 'flare');
  const reg2 = createLightPoolRegistry();
  registerPool(reg2, { kind: POOL_KINDS.EMERGENCY, x: 6, z: 0, brightness: 0.92, radius: 4.5, fixed: true });
  emitNoiseEvent(reg2, 1, 1, 19.5, 1.08, 'THE CRANK', true);
  assert.equal(selectWinningTarget(k, reg2, darkPlayer(20, 20, c), baths, c).state, S.INVESTIGATE_NOISE);
  const lit = { ...darkPlayer(3, 0, c), lampOn: true };
  assert.equal(selectWinningTarget(k, createLightPoolRegistry(), lit, baths, c).state, S.LUNGE_PLAYER);
  assert.notEqual(selectWinningTarget(k, createLightPoolRegistry(), darkPlayer(3, 0, c), baths, c).state, S.LUNGE_PLAYER);
});

function teachFlare(k, p, baths, c) {
  const reg = createLightPoolRegistry();
  k.x = p.x + 6; k.z = p.z; k.sweepTimer = 0; k.lastLurePoolId = null;
  spawnFlarePool(reg, k.x + 2.4, 0.4, k.z, 16);
  step(k, reg, p, baths, c);
}

test('adaptation: repeated flares are learned, discounted, checked then dark swept', () => {
  const c = cfg(), baths = generateVesperWing(c), p = darkPlayer(0, 0, c);
  const k = createPoolkeeper(c, { x: 6, z: 0 });
  teachFlare(k, p, baths, c);
  assert.equal(k.habits.flareLures, 1); assert.equal(k.habits.learnedFlare, false);
  teachFlare(k, p, baths, c);
  assert.equal(k.habits.flareLures, 2); assert.equal(k.habits.learnedFlare, true);
  assert.match(k.habitsLine, /HABITS LEARNED 1\/3 · FLARES ×2/);
  assert.equal(habitDiscountForPool(k, { kind: 'flare' }), 0.45);
  // Third decoy: it walks to the flare, checks it, then sweeps where you stood.
  const reg = createLightPoolRegistry();
  k.x = 8; k.z = 0; k.lastLurePoolId = null; k.habits.checkedPoolId = null; k.sweepTimer = 0;
  spawnFlarePool(reg, 9.2, 0.4, 0, 16);
  step(k, reg, p, baths, c, 2);
  assert.ok(k.sweepTimer > 0, 'sweep armed after checking learned flare');
  step(k, reg, p, baths, c, 1);
  assert.equal(k.state, S.SWEEP_DARK);
  assert.equal(k.targetX, p.x); assert.equal(k.targetZ, p.z);
  assert.match(k.honestState, /SWEEPS THE DARK/);
});

test('adaptation: learned beam cuts toward your hiding spot', () => {
  const c = cfg(), baths = generateVesperWing(c), p = { ...darkPlayer(0, 0, c), lampOn: true };
  const k = createPoolkeeper(c, { x: 6, z: 0 });
  for (let i = 0; i < 2; i++) {
    const reg = createLightPoolRegistry();
    k.x = 6; k.z = 0; k.sweepTimer = 0; k.lampMemoryTimer = 0;
    updateLampPool(reg, { x: 8.4, y: 1.6, z: 0 }, 1.9, 4, 0xffc460, true);
    step(k, reg, p, baths, c);
    updateLampPool(reg, { x: 8.4, y: 1.6, z: 0 }, 0, 4, 0xffc460, false);
    step(k, reg, p, baths, c, 1);
  }
  assert.equal(k.habits.beamLures, 2); assert.equal(k.habits.learnedBeam, true);
  const reg = createLightPoolRegistry();
  updateLampPool(reg, { x: 10, y: 1.6, z: 0 }, 1.9, 4, 0xffc460, true);
  k.x = 6; k.z = 0; k.sweepTimer = 0; k.lampMemoryTimer = 0;
  const choice = selectWinningTarget(k, reg, p, baths, c);
  assert.equal(choice.state, S.STALK_POOL);
  assert.ok(choice.x < 10 && choice.x > 6, `cut-off target ${choice.x} between pool and hide`);
});

test('adaptation: learned crank outranks a brighter pool', () => {
  const c = cfg(), baths = generateVesperWing(c), p = darkPlayer(20, 20, c);
  const k = createPoolkeeper(c, { x: 0, z: 0 });
  for (let i = 0; i < 3; i++) {
    const reg = createLightPoolRegistry();
    k.x = 0; k.z = 0; k.habits.lastNoiseId = null;
    emitNoiseEvent(reg, 2, 0, 19.5, 1.08, 'THE CRANK', true);
    step(k, reg, p, baths, c, 2);
  }
  assert.equal(k.habits.crankNoises, 3); assert.equal(k.habits.learnedCrank, true);
  const reg = createLightPoolRegistry();
  spawnFlarePool(reg, 2.5, 0.4, 0, 16); // bright decoy it would normally stalk
  emitNoiseEvent(reg, -3, 0, 19.5, 1.08, 'THE CRANK', true);
  k.x = 0; k.z = 0;
  const choice = selectWinningTarget(k, reg, p, baths, c);
  assert.equal(choice.state, S.INVESTIGATE_NOISE);
  assert.equal(choice.noiseLabel, 'THE CRANK');
});

// Seed fixed pools exactly as main.js seedWorldLightPools does.
function seedWorldPools(baths, c) {
  const reg = createLightPoolRegistry();
  for (const br of baths.breakers) registerPool(reg, { kind: POOL_KINDS.BREAKER_SPARK, x: br.x, y: 1.6, z: br.z, brightness: 0.62, radius: 3.1, flicker: 0.35 });
  for (const em of baths.emergencies) registerPool(reg, { kind: POOL_KINDS.EMERGENCY, x: em.x, y: 2.2, z: em.z, brightness: 0.92, radius: 4.5, active: em.lit, fixed: true });
  return reg;
}

test('SEARCH_LAST_POOL triggers in real generated wings after lamp cut', () => {
  let searched = 0;
  for (let wing = 0; wing < 9; wing++) {
    const c = cfg({ wing, haunting: 1 }); // moth_swarm: emergency bulbs lit
    const baths = generateVesperWing(c), reg = seedWorldPools(baths, c);
    const p = darkPlayer(baths.playerSpawn.x, baths.playerSpawn.z, c);
    const k = createPoolkeeper(c, baths.keeperSpawn);
    const poolAt = { x: k.x + 2.5, y: 1.6, z: k.z };
    updateLampPool(reg, poolAt, 1.9, 4, 0xffc460, true);
    step(k, reg, p, baths, c);
    assert.equal(k.state, S.STALK_POOL, `wing ${wing} stalks lamp pool`);
    updateLampPool(reg, poolAt, 0, 4, 0xffc460, false); // cut the lamp, walk dark
    step(k, reg, p, baths, c, 1);
    if (k.state === S.SEARCH_LAST_POOL) searched++;
  }
  assert.equal(searched, 9, 'every wing searches the dead pool before fixed light claims it');
});

test('crank at full battery: no noise, no sanity drain', () => {
  const c = cfg({ haunting: 10 }); // silent_crank drains sanity while cranking
  const baths = generateVesperWing(c);
  const store = { equippedUpgrades: [] };
  const p = createKeeperPlayer(c, store, baths.playerSpawn);
  p.battery = p.maxBattery; p.lampOn = false;
  const reg = createLightPoolRegistry();
  const inp = { keys: new Set(['KeyR']), lookDx: 0, lookDy: 0 };
  const keeperStub = { state: 'DORMANT_PATROL', targetPoolKind: null };
  for (let i = 0; i < 10; i++) stepPlayer(p, inp, 0.1, baths, reg, keeperStub, c, null, {});
  assert.equal(reg.noises.length, 0);
  assert.ok(p.sanity > 95, `only dark drain, no silent-crank drain: ${p.sanity}`);
  assert.equal(p.stats.cranksUsed, 0);
});

test('walk-dark prompt near keeper and smoothed look remainder decays', () => {
  const c = cfg(), baths = generateVesperWing(c);
  const p = createKeeperPlayer(c, { equippedUpgrades: [] }, baths.playerSpawn);
  p.lampOn = false;
  const keeperStub = { x: p.x + 5, z: p.z, state: 'SWEEP_DARK', targetPoolKind: null };
  const inp = { keys: new Set(), lookDx: 100, lookDy: 0 };
  const yaw0 = p.yaw;
  stepPlayer(p, inp, 0.016, baths, createLightPoolRegistry(), keeperStub, c, null, {});
  assert.equal(p.promptText, 'WALK DARK — [R] CRANK CALLS IT BACK');
  assert.ok(Math.abs(yaw0 - p.yaw) > 0.1 && Math.abs(yaw0 - p.yaw) < 0.23, 'first step applies most, not all, of the look delta');
  for (let i = 0; i < 30; i++) stepPlayer(p, inp, 0.016, baths, createLightPoolRegistry(), keeperStub, c, null, {});
  assert.equal(inp.lookDx, 0);
  assert.ok(Math.abs((yaw0 - p.yaw) - 100 * 0.0023) < 0.01, 'total look preserved after smoothing');
});

test('clock and duckboard spawn procedurally; valves stand on walkable tiles', () => {
  const kinds = new Set();
  for (let wing = 0; wing < 9; wing++) for (let salt = 0; salt < 4; salt++) {
    const c = buildNightConfig({ wing, haunting: salt, lens: 5, flood: 1, temperament: 0 }, salt);
    const baths = generateVesperWing(c);
    for (const prop of baths.props) kinds.add(prop.kind);
    for (const v of baths.valves) {
      const t = baths.getTile(v.gx, v.gz);
      assert.ok(t !== TILE.WALL && t !== TILE.PILLAR, `valve in wall wing ${wing}`);
    }
  }
  assert.ok(kinds.has('clock') && kinds.has('duckboard'), [...kinds].join(','));
});
