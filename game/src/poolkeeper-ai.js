// poolkeeper-ai.js — Signature AI: hunts the brightest pool, not the player.
import { findBrightestPool, computePlayerIllumination } from './light-pools.js';
const { PI, atan2, hypot, max, min, sin } = Math;
export const POOLKEEPER_STATES = Object.freeze({ STALK_POOL: 'STALK_POOL', INVESTIGATE_NOISE: 'INVESTIGATE_NOISE', SEARCH_LAST_POOL: 'SEARCH_LAST_POOL', SWEEP_DARK: 'SWEEP_DARK', LUNGE_PLAYER: 'LUNGE_PLAYER', DORMANT_PATROL: 'DORMANT_PATROL' });
export const HABIT_THRESHOLDS = Object.freeze({ flare: 2, beam: 2, crank: 3 });
export function createHabitMemory() {
  return { flareLures: 0, beamLures: 0, crankNoises: 0, learnedFlare: false, learnedBeam: false, learnedCrank: false, hideX: null, hideZ: null, checkedPoolId: null, lastNoiseId: null, wasStalkingLamp: false };
}
export function recordLureHabit(keeper, kind, player) {
  const h = keeper.habits, key = { flare: 'flareLures', beam: 'beamLures', crank: 'crankNoises' }[kind];
  if (!key) return h;
  h[key] += 1;
  h.learnedFlare = h.flareLures >= HABIT_THRESHOLDS.flare; h.learnedBeam = h.beamLures >= HABIT_THRESHOLDS.beam; h.learnedCrank = h.crankNoises >= HABIT_THRESHOLDS.crank;
  if (player && kind !== 'crank') { h.hideX = player.x; h.hideZ = player.z; }
  keeper.habitsLine = learnedHabitsLine(keeper);
  return h;
}
export function learnedHabitCount(keeper) {
  const h = keeper.habits; return (h.learnedFlare ? 1 : 0) + (h.learnedBeam ? 1 : 0) + (h.learnedCrank ? 1 : 0);
}
export function learnedHabitsLine(keeper) {
  const h = keeper.habits;
  if (!h.flareLures && !h.beamLures && !h.crankNoises) return '';
  return `HABITS LEARNED ${learnedHabitCount(keeper)}/3 · FLARES ×${h.flareLures} · BEAM ×${h.beamLures} · CRANK ×${h.crankNoises}`;
}
export function habitDiscountForPool(keeper, pool) {
  if (pool.kind === 'flare' && keeper.habits.learnedFlare) return .45;
  if (pool.kind === 'lamp_spot' && keeper.habits.learnedBeam) return .85;
  return 1;
}
const S = POOLKEEPER_STATES;
export function createPoolkeeper(nightConfig, spawn) {
  return {
    x: spawn.x, z: spawn.z, yaw: spawn.yaw ?? 0, state: S.DORMANT_PATROL,
    targetX: spawn.x, targetZ: spawn.z, targetPoolId: null, targetPoolKind: null, noiseLabel: null,
    lastPoolX: spawn.x, lastPoolZ: spawn.z, lastPoolTimer: 0, searchDuration: nightConfig.temperament.searchSec,
    noiseTimer: 0, lungeTimer: 0, attackCooldown: 0, path: [], pathTimer: 0, patrolTimer: 0,
    reachAmount: 0, headTilt: 0, stridePhase: 0, speedNow: 0, closestPlayerDist: Infinity,
    luredCount: 0, lastLurePoolId: null, honestState: 'WALK DARK', honestLevel: 'dark',
    habits: createHabitMemory(), habitsLine: '', lampMemoryTimer: 0,
    sweepTimer: 0, sweepX: spawn.x, sweepZ: spawn.z, sweepReason: null,
  };
}
export function scoreNoiseAttraction(noise, kx, kz, temp) {
  const maxR = noise.radius * temp.noiseSense, dist = hypot(noise.x - kx, noise.z - kz);
  return dist > maxR ? 0 : noise.strength * max(.12, 1 - dist / (maxR + .001)) * temp.noiseWeight;
}
export function selectWinningTarget(keeper, registry, player, baths, nightConfig) {
  const k = keeper, temp = nightConfig.temperament, haunting = nightConfig.haunting;
  const distPlayer = hypot(player.x - k.x, player.z - k.z);
  const playerLit = computePlayerIllumination(registry, player.x, player.z, player.lampOn, player.lens);
  const litRange = temp.litLungeRange * (haunting.id === 'steam_surge' ? .85 : 1);
  const hasLOS = baths?.hasLineOfSight ? baths.hasLineOfSight(k.x, k.z, player.x, player.z) : true;
  const mk = (state, x, z, reason, poolId = null, poolKind = null, noiseLabel = null, score) => ({ state, x, z, reason, poolId, poolKind, noiseLabel, ...(score !== undefined ? { score } : {}) });
  if (distPlayer <= 1.45) return mk(S.LUNGE_PLAYER, player.x, player.z, 'contact');
  if (distPlayer <= litRange && playerLit >= .48 && hasLOS) return mk(S.LUNGE_PLAYER, player.x, player.z, 'lit_close');
  const h = k.habits;
  let bestNoise = null, bestNoiseScore = 0;
  for (const n of registry.noises) {
    const learned = h.learnedCrank && n.label === 'THE CRANK' ? 1.7 : 1;
    const sc = scoreNoiseAttraction(n, k.x, k.z, temp) * learned;
    if (sc > bestNoiseScore) { bestNoiseScore = sc; bestNoise = n; }
  }
  if (bestNoise?.fromPlayer && distPlayer <= temp.noiseLungeRange && bestNoise.strength >= .75) return mk(S.LUNGE_PLAYER, bestNoise.x, bestNoise.z, 'noise_close', null, null, bestNoise.label);
  if (k.sweepTimer > 0) return mk(S.SWEEP_DARK, k.sweepX, k.sweepZ, k.sweepReason || 'sweep');
  const bestPool = findBrightestPool(registry, k.x, k.z, temp, haunting, (p) => habitDiscountForPool(keeper, p)), poolScore = bestPool ? bestPool.score : 0;
  const crankOverride = h.learnedCrank && bestNoise?.label === 'THE CRANK';
  if (bestNoise && bestNoiseScore >= .28 && (bestNoiseScore > poolScore * .92 || crankOverride)) return mk(S.INVESTIGATE_NOISE, bestNoise.x, bestNoise.z, 'noise', null, null, bestNoise.label, bestNoiseScore);
  const fixedKind = bestPool && ['emergency', 'breaker_spark', 'breaker_restored'].includes(bestPool.pool.kind);
  if (k.lampMemoryTimer > 0 && k.lastPoolTimer > 0 && (!bestPool || fixedKind)) {
    if (h.learnedBeam && h.hideX !== null) return mk(S.SWEEP_DARK, h.hideX, h.hideZ, 'learned_beam');
    return mk(S.SEARCH_LAST_POOL, k.lastPoolX, k.lastPoolZ, 'last_pool');
  }
  if (bestPool && poolScore >= .08) {
    let tx = bestPool.pool.x, tz = bestPool.pool.z;
    if (bestPool.pool.kind === 'lamp_spot' && h.learnedBeam && h.hideX !== null) { tx += (h.hideX - tx) * .35; tz += (h.hideZ - tz) * .35; }
    return mk(S.STALK_POOL, tx, tz, 'pool', bestPool.pool.id, bestPool.pool.kind, null, poolScore);
  }
  if (k.lastPoolTimer > 0) {
    if (h.learnedBeam && h.hideX !== null) return mk(S.SWEEP_DARK, h.hideX, h.hideZ, 'learned_beam');
    return mk(S.SEARCH_LAST_POOL, k.lastPoolX, k.lastPoolZ, 'last_pool');
  }
  return mk(S.DORMANT_PATROL, k.targetX, k.targetZ, 'patrol');
}
export function getHonestThreatLine(k, player) {
  const h = k.habits;
  if (k.state === S.LUNGE_PLAYER) return { text: 'LUNGE — CUT LIGHT & BREAK AWAY', level: 'danger' };
  if (k.state === S.SWEEP_DARK) return { text: k.sweepReason === 'learned_beam' ? 'IT LEARNED YOUR BEAM — IT COMES FOR YOU' : 'IT CHECKED YOUR FLARE — SWEEPS THE DARK', level: 'danger' };
  if (k.state === S.INVESTIGATE_NOISE) return { text: h.learnedCrank && k.noiseLabel === 'THE CRANK' ? 'IT KNOWS THE CRANK — IT COMES FOR THE SOUND' : `IT HEARD ${k.noiseLabel || 'SOUND'}`, level: 'danger' };
  if (k.state === S.STALK_POOL) {
    const kind = k.targetPoolKind;
    if (kind === 'lamp_spot') return h.learnedBeam ? { text: 'IT LEARNED YOUR BEAM — IT CUTS TOWARD YOU', level: 'danger' } : { text: 'IT IS WATCHING YOUR POOL', level: 'watch' };
    if (kind === 'flare') return h.learnedFlare ? { text: 'IT LEARNED YOUR FLARES — CHECKS, THEN SWEEPS', level: 'danger' } : { text: 'LURED TO YOUR FLARE — WALK DARK', level: 'lured' };
    if (kind === 'emergency' || kind === 'breaker_restored') return { text: 'PINNED TO FIXED LIGHT', level: 'lured' };
    if (kind === 'lift_lamp') return { text: 'DRAWN TO THE SERVICE LIFT', level: 'watch' };
    return { text: 'STALKING SPARKING BREAKER', level: 'watch' };
  }
  if (k.state === S.SEARCH_LAST_POOL) return { text: 'SEARCHING LAST POOL — WALK DARK', level: 'dark' };
  return { text: player.lampOn ? 'PATROLLING THE FLOODED HALLS' : 'WALK DARK', level: 'dark' };
}
function turnToward(cur, des, rate) {
  let d = des - cur; while (d > PI) d -= PI * 2; while (d < -PI) d += PI * 2;
  return cur + d * rate;
}
export function stepPoolkeeper(keeper, dt, registry, player, baths, nightConfig, events) {
  const k = keeper;
  dt = max(0, min(.25, Number(dt) || 0));
  const temp = nightConfig.temperament;
  k.attackCooldown = max(0, k.attackCooldown - dt);
  k.lastPoolTimer = max(0, k.lastPoolTimer - dt);
  k.noiseTimer = max(0, k.noiseTimer - dt);
  k.lungeTimer = max(0, k.lungeTimer - dt);
  k.lampMemoryTimer = max(0, k.lampMemoryTimer - dt); k.sweepTimer = max(0, k.sweepTimer - dt);
  const prevPoolKind = k.targetPoolKind, choice = selectWinningTarget(keeper, registry, player, baths, nightConfig);
  const h = k.habits;
  if (choice.state === S.STALK_POOL) {
    k.lastPoolX = choice.x; k.lastPoolZ = choice.z; k.lastPoolTimer = temp.searchSec;
    if (choice.poolKind === 'flare' || choice.poolKind === 'lamp_spot') k.lampMemoryTimer = 2.2;
    if (choice.poolKind === 'flare' && choice.poolId !== k.lastLurePoolId) {
      k.lastLurePoolId = choice.poolId; k.luredCount += 1; if (player.stats) player.stats.poolsUsedAsBait += 1;
      recordLureHabit(keeper, 'flare', player);
    }
    if (choice.poolKind === 'lamp_spot' && !h.wasStalkingLamp) {
      k.luredCount += 1; if (player.stats) player.stats.poolsUsedAsBait += 1;
      recordLureHabit(keeper, 'beam', player);
    }
    if (choice.poolKind === 'flare' && h.learnedFlare && h.checkedPoolId !== choice.poolId
      && hypot(choice.x - k.x, choice.z - k.z) < 1.7 && h.hideX !== null) {
      h.checkedPoolId = choice.poolId;
      k.sweepTimer = 3.4; k.sweepX = h.hideX; k.sweepZ = h.hideZ; k.sweepReason = 'learned_flare';
      events?.onHabitSweep?.(k);
    }
  } else if (choice.state === S.SWEEP_DARK) { k.sweepReason = choice.reason; }
  else if (choice.state === S.INVESTIGATE_NOISE) {
    k.noiseTimer = max(k.noiseTimer, 3.2); k.noiseLabel = choice.noiseLabel;
    const noise = registry.noises.find((n) => n.label === choice.noiseLabel && hypot(n.x - choice.x, n.z - choice.z) < .01);
    if (choice.noiseLabel === 'THE CRANK' && noise && h.lastNoiseId !== noise.id) { h.lastNoiseId = noise.id; recordLureHabit(keeper, 'crank', player); }
  }
  else if (choice.state === S.LUNGE_PLAYER) { k.lungeTimer = 1.4; k.noiseLabel = choice.noiseLabel; }
  else if (choice.state === S.DORMANT_PATROL) {
    k.patrolTimer -= dt;
    if ((k.patrolTimer <= 0 || hypot(k.targetX - k.x, k.targetZ - k.z) < 1.3) && baths?.pickPatrolPoint) {
      const pt = baths.pickPatrolPoint(k.x, k.z); choice.x = pt.x; choice.z = pt.z; k.patrolTimer = 7 + (pt.seedOffset ?? 0) * 4;
    }
  }
  h.wasStalkingLamp = choice.state === S.STALK_POOL && choice.poolKind === 'lamp_spot';
  const prevState = k.state;
  Object.assign(k, { state: choice.state, targetX: choice.x, targetZ: choice.z, targetPoolId: choice.poolId, targetPoolKind: choice.poolKind });
  if (prevState !== k.state) events?.onStateChange?.(k.state, prevState, prevPoolKind);
  if ((k.pathTimer -= dt) <= 0 && baths?.findPath) { k.path = baths.findPath(k.x, k.z, k.targetX, k.targetZ); k.pathTimer = k.state === S.LUNGE_PLAYER ? .18 : .42; }
  const speed = k.state === S.STALK_POOL ? temp.stalkSpeed : k.state === S.INVESTIGATE_NOISE ? temp.stalkSpeed * 1.12 : k.state === S.SEARCH_LAST_POOL ? temp.patrolSpeed * .85 : k.state === S.SWEEP_DARK ? temp.stalkSpeed * 1.05 : k.state === S.LUNGE_PLAYER ? temp.lungeSpeed : temp.patrolSpeed;
  let wx = k.targetX, wz = k.targetZ;
  if (k.path?.length) { if (hypot(k.path[0].x - k.x, k.path[0].z - k.z) < .75 && k.path.length > 1) k.path.shift(); wx = k.path[0].x; wz = k.path[0].z; }
  const dx = wx - k.x, dz = wz - k.z, distGoal = hypot(k.targetX - k.x, k.targetZ - k.z), distWp = hypot(dx, dz), stopRad = k.state === S.STALK_POOL ? 1.15 : .45;
  if (distGoal > stopRad && distWp > .05) {
    const step = min(distWp, speed * dt), nx = k.x + (dx / distWp) * step, nz = k.z + (dz / distWp) * step;
    const res = baths?.resolveCircle ? baths.resolveCircle(nx, nz, .46) : { x: nx, z: nz };
    k.x = res.x; k.z = res.z; k.speedNow = step / max(dt, .0001);
    k.yaw = turnToward(k.yaw, atan2(dx, dz), min(1, dt * 6.5)); k.stridePhase += dt * (2.6 + k.speedNow * 1.1);
  } else {
    k.speedNow = 0; const fx = k.targetX - k.x, fz = k.targetZ - k.z;
    if (hypot(fx, fz) > .08) k.yaw = turnToward(k.yaw, atan2(fx, fz), min(1, dt * 4));
  }
  const wantReach = (k.state === S.STALK_POOL && distGoal < 4.5) || k.state === S.LUNGE_PLAYER || k.state === S.SWEEP_DARK ? 1 : 0;
  k.reachAmount += (wantReach - k.reachAmount) * min(1, dt * 4.5);
  const tTilt = k.state === S.SEARCH_LAST_POOL || k.state === S.SWEEP_DARK ? sin(k.stridePhase * .7 + k.lastPoolTimer * 2.2) * .32 : k.state === S.LUNGE_PLAYER ? -.22 : .12;
  k.headTilt += (tTilt - k.headTilt) * min(1, dt * 5);
  const distPlayer = hypot(player.x - k.x, player.z - k.z);
  if (distPlayer < k.closestPlayerDist) { k.closestPlayerDist = distPlayer; if (player.stats) player.stats.closestApproachM = min(player.stats.closestApproachM, distPlayer); }
  let struckPlayer = false;
  if (distPlayer < 1.28 && k.attackCooldown <= 0) { k.attackCooldown = 2.4; struckPlayer = true; events?.onStrikePlayer?.(k, distPlayer); }
  const threat = getHonestThreatLine(k, player);
  k.honestState = threat.text; k.honestLevel = threat.level;
  return { struckPlayer, distPlayer, state: k.state };
}
