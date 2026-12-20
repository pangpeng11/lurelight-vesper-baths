// poolkeeper-ai.js — Signature LURELIGHT AI: hunts the brightest pool of light, not the player.
// Stalks winning pools, investigates noise, searches fading pool sites, and only lunges at the
// player when lit at close range, making loud noise nearby, or on direct physical contact.
// It also LEARNS your lure habits: repeated flares get checked, then your dark is swept;
// repeated beam lures make it cut toward you; repeated cranks teach it the dynamo sound.

import { findBrightestPool, computePlayerIllumination } from './light-pools.js';

export const POOLKEEPER_STATES = Object.freeze({ STALK_POOL: 'STALK_POOL', INVESTIGATE_NOISE: 'INVESTIGATE_NOISE', SEARCH_LAST_POOL: 'SEARCH_LAST_POOL', SWEEP_DARK: 'SWEEP_DARK', LUNGE_PLAYER: 'LUNGE_PLAYER', DORMANT_PATROL: 'DORMANT_PATROL' });

export const HABIT_THRESHOLDS = Object.freeze({ flare: 2, beam: 2, crank: 3 }); // lures before it adapts
export function createHabitMemory() {
  return { flareLures: 0, beamLures: 0, crankNoises: 0, learnedFlare: false, learnedBeam: false, learnedCrank: false, hideX: null, hideZ: null, checkedPoolId: null, lastNoiseId: null, wasStalkingLamp: false };
}
// One lure it took (or crank it investigated); the spot you lured from is the dark it later sweeps.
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

export function learnedHabitsLine(keeper) { // honest counter readout for HUD/recaps
  const h = keeper.habits;
  if (!h.flareLures && !h.beamLures && !h.crankNoises) return '';
  return `HABITS LEARNED ${learnedHabitCount(keeper)}/3 · FLARES ×${h.flareLures} · BEAM ×${h.beamLures} · CRANK ×${h.crankNoises}`;
}

export function habitDiscountForPool(keeper, pool) { // learned decoys read dimmer to it
  if (pool.kind === 'flare' && keeper.habits.learnedFlare) return 0.45;
  if (pool.kind === 'lamp_spot' && keeper.habits.learnedBeam) return 0.85;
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
  const maxR = noise.radius * temp.noiseSense, dist = Math.hypot(noise.x - kx, noise.z - kz);
  return dist > maxR ? 0 : noise.strength * Math.max(0.12, 1 - dist / (maxR + 0.001)) * temp.noiseWeight;
}

export function selectWinningTarget(keeper, registry, player, baths, nightConfig) {
  const temp = nightConfig.temperament, haunting = nightConfig.haunting;
  const distPlayer = Math.hypot(player.x - keeper.x, player.z - keeper.z);
  const playerLit = computePlayerIllumination(registry, player.x, player.z, player.lampOn, player.lens);
  const litRange = temp.litLungeRange * (haunting.id === 'steam_surge' ? 0.85 : 1);
  const hasLOS = baths?.hasLineOfSight ? baths.hasLineOfSight(keeper.x, keeper.z, player.x, player.z) : true;
  const mk = (state, x, z, reason, poolId = null, poolKind = null, noiseLabel = null, score) => ({ state, x, z, reason, poolId, poolKind, noiseLabel, ...(score !== undefined ? { score } : {}) });

  if (distPlayer <= 1.45) return mk(S.LUNGE_PLAYER, player.x, player.z, 'contact');
  if (distPlayer <= litRange && playerLit >= 0.48 && hasLOS) return mk(S.LUNGE_PLAYER, player.x, player.z, 'lit_close');

  const h = keeper.habits;
  let bestNoise = null, bestNoiseScore = 0;
  for (const n of registry.noises) {
    const learned = h.learnedCrank && n.label === 'THE CRANK' ? 1.7 : 1;
    const sc = scoreNoiseAttraction(n, keeper.x, keeper.z, temp) * learned;
    if (sc > bestNoiseScore) { bestNoiseScore = sc; bestNoise = n; }
  }
  if (bestNoise?.fromPlayer && distPlayer <= temp.noiseLungeRange && bestNoise.strength >= 0.75) return mk(S.LUNGE_PLAYER, bestNoise.x, bestNoise.z, 'noise_close', null, null, bestNoise.label);

  if (keeper.sweepTimer > 0) return mk(S.SWEEP_DARK, keeper.sweepX, keeper.sweepZ, keeper.sweepReason || 'sweep');

  const bestPool = findBrightestPool(registry, keeper.x, keeper.z, temp, haunting, (p) => habitDiscountForPool(keeper, p)), poolScore = bestPool ? bestPool.score : 0;
  const crankOverride = h.learnedCrank && bestNoise?.label === 'THE CRANK';
  if (bestNoise && bestNoiseScore >= 0.28 && (bestNoiseScore > poolScore * 0.92 || crankOverride)) return mk(S.INVESTIGATE_NOISE, bestNoise.x, bestNoise.z, 'noise', null, null, bestNoise.label, bestNoiseScore);
  // Lamp-pool memory: after your pool dies it searches there before fixed light claims it.
  const fixedKind = bestPool && ['emergency', 'breaker_spark', 'breaker_restored'].includes(bestPool.pool.kind);
  if (keeper.lampMemoryTimer > 0 && keeper.lastPoolTimer > 0 && (!bestPool || fixedKind)) {
    if (h.learnedBeam && h.hideX !== null) return mk(S.SWEEP_DARK, h.hideX, h.hideZ, 'learned_beam');
    return mk(S.SEARCH_LAST_POOL, keeper.lastPoolX, keeper.lastPoolZ, 'last_pool');
  }
  if (bestPool && poolScore >= 0.08) {
    let tx = bestPool.pool.x, tz = bestPool.pool.z;
    // Learned beam: cuts toward where you stood instead of walking to the pool.
    if (bestPool.pool.kind === 'lamp_spot' && h.learnedBeam && h.hideX !== null) { tx += (h.hideX - tx) * 0.35; tz += (h.hideZ - tz) * 0.35; }
    return mk(S.STALK_POOL, tx, tz, 'pool', bestPool.pool.id, bestPool.pool.kind, null, poolScore);
  }
  if (keeper.lastPoolTimer > 0) {
    if (h.learnedBeam && h.hideX !== null) return mk(S.SWEEP_DARK, h.hideX, h.hideZ, 'learned_beam');
    return mk(S.SEARCH_LAST_POOL, keeper.lastPoolX, keeper.lastPoolZ, 'last_pool');
  }
  return mk(S.DORMANT_PATROL, keeper.targetX, keeper.targetZ, 'patrol');
}

export function getHonestThreatLine(keeper, player) {
  const h = keeper.habits;
  if (keeper.state === S.LUNGE_PLAYER) return { text: 'LUNGE — CUT LIGHT & BREAK AWAY', level: 'danger' };
  if (keeper.state === S.SWEEP_DARK) {
    return keeper.sweepReason === 'learned_beam'
      ? { text: 'IT LEARNED YOUR BEAM — IT COMES FOR YOU', level: 'danger' }
      : { text: 'IT CHECKED YOUR FLARE — SWEEPS THE DARK', level: 'danger' };
  }
  if (keeper.state === S.INVESTIGATE_NOISE) {
    if (h.learnedCrank && keeper.noiseLabel === 'THE CRANK') return { text: 'IT KNOWS THE CRANK — IT COMES FOR THE SOUND', level: 'danger' };
    return { text: `IT HEARD ${keeper.noiseLabel || 'SOUND'}`, level: 'danger' };
  }
  if (keeper.state === S.STALK_POOL) {
    const k = keeper.targetPoolKind;
    if (k === 'lamp_spot') return h.learnedBeam
      ? { text: 'IT LEARNED YOUR BEAM — IT CUTS TOWARD YOU', level: 'danger' }
      : { text: 'IT IS WATCHING YOUR POOL', level: 'watch' };
    if (k === 'flare') return h.learnedFlare
      ? { text: 'IT LEARNED YOUR FLARES — CHECKS, THEN SWEEPS', level: 'danger' }
      : { text: 'LURED TO YOUR FLARE — WALK DARK', level: 'lured' };
    if (k === 'emergency' || k === 'breaker_restored') return { text: 'PINNED TO FIXED LIGHT', level: 'lured' };
    if (k === 'lift_lamp') return { text: 'DRAWN TO THE SERVICE LIFT', level: 'watch' };
    return { text: 'STALKING SPARKING BREAKER', level: 'watch' };
  }
  if (keeper.state === S.SEARCH_LAST_POOL) return { text: 'SEARCHING LAST POOL — WALK DARK', level: 'dark' };
  return { text: player.lampOn ? 'PATROLLING THE FLOODED HALLS' : 'WALK DARK', level: 'dark' };
}

function turnToward(cur, des, rate) {
  let d = des - cur; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2;
  return cur + d * rate;
}

export function stepPoolkeeper(keeper, dt, registry, player, baths, nightConfig, events) {
  dt = Math.max(0, Math.min(0.25, Number(dt) || 0));
  const temp = nightConfig.temperament;
  keeper.attackCooldown = Math.max(0, keeper.attackCooldown - dt);
  keeper.lastPoolTimer = Math.max(0, keeper.lastPoolTimer - dt);
  keeper.noiseTimer = Math.max(0, keeper.noiseTimer - dt);
  keeper.lungeTimer = Math.max(0, keeper.lungeTimer - dt);
  keeper.lampMemoryTimer = Math.max(0, keeper.lampMemoryTimer - dt); keeper.sweepTimer = Math.max(0, keeper.sweepTimer - dt);

  const prevPoolKind = keeper.targetPoolKind, choice = selectWinningTarget(keeper, registry, player, baths, nightConfig);
  const h = keeper.habits;
  if (choice.state === S.STALK_POOL) {
    keeper.lastPoolX = choice.x; keeper.lastPoolZ = choice.z; keeper.lastPoolTimer = temp.searchSec;
    if (choice.poolKind === 'flare' || choice.poolKind === 'lamp_spot') keeper.lampMemoryTimer = 2.2;
    if (choice.poolKind === 'flare' && choice.poolId !== keeper.lastLurePoolId) {
      keeper.lastLurePoolId = choice.poolId; keeper.luredCount += 1; if (player.stats) player.stats.poolsUsedAsBait += 1;
      recordLureHabit(keeper, 'flare', player);
    }
    // Beam lures count per episode (took your pool, you cut it, it took the next).
    if (choice.poolKind === 'lamp_spot' && !h.wasStalkingLamp) {
      keeper.luredCount += 1; if (player.stats) player.stats.poolsUsedAsBait += 1;
      recordLureHabit(keeper, 'beam', player);
    }
    // Learned flare: reached the decoy, found nothing, sweeps your dark side.
    if (choice.poolKind === 'flare' && h.learnedFlare && h.checkedPoolId !== choice.poolId
      && Math.hypot(choice.x - keeper.x, choice.z - keeper.z) < 1.7 && h.hideX !== null) {
      h.checkedPoolId = choice.poolId;
      keeper.sweepTimer = 3.4; keeper.sweepX = h.hideX; keeper.sweepZ = h.hideZ; keeper.sweepReason = 'learned_flare';
      events?.onHabitSweep?.(keeper);
    }
  } else if (choice.state === S.SWEEP_DARK) { keeper.sweepReason = choice.reason; }
  else if (choice.state === S.INVESTIGATE_NOISE) {
    keeper.noiseTimer = Math.max(keeper.noiseTimer, 3.2); keeper.noiseLabel = choice.noiseLabel;
    const noise = registry.noises.find((n) => n.label === choice.noiseLabel && Math.hypot(n.x - choice.x, n.z - choice.z) < 0.01);
    if (choice.noiseLabel === 'THE CRANK' && noise && h.lastNoiseId !== noise.id) { h.lastNoiseId = noise.id; recordLureHabit(keeper, 'crank', player); }
  }
  else if (choice.state === S.LUNGE_PLAYER) { keeper.lungeTimer = 1.4; keeper.noiseLabel = choice.noiseLabel; }
  else if (choice.state === S.DORMANT_PATROL) {
    keeper.patrolTimer -= dt;
    if ((keeper.patrolTimer <= 0 || Math.hypot(keeper.targetX - keeper.x, keeper.targetZ - keeper.z) < 1.3) && baths?.pickPatrolPoint) {
      const pt = baths.pickPatrolPoint(keeper.x, keeper.z); choice.x = pt.x; choice.z = pt.z; keeper.patrolTimer = 7 + (pt.seedOffset ?? 0) * 4;
    }
  }

  h.wasStalkingLamp = choice.state === S.STALK_POOL && choice.poolKind === 'lamp_spot';
  const prevState = keeper.state;
  Object.assign(keeper, { state: choice.state, targetX: choice.x, targetZ: choice.z, targetPoolId: choice.poolId, targetPoolKind: choice.poolKind });
  if (prevState !== keeper.state) events?.onStateChange?.(keeper.state, prevState, prevPoolKind);

  if ((keeper.pathTimer -= dt) <= 0 && baths?.findPath) { keeper.path = baths.findPath(keeper.x, keeper.z, keeper.targetX, keeper.targetZ); keeper.pathTimer = keeper.state === S.LUNGE_PLAYER ? 0.18 : 0.42; }
  const speed = keeper.state === S.STALK_POOL ? temp.stalkSpeed : keeper.state === S.INVESTIGATE_NOISE ? temp.stalkSpeed * 1.12 : keeper.state === S.SEARCH_LAST_POOL ? temp.patrolSpeed * 0.85 : keeper.state === S.SWEEP_DARK ? temp.stalkSpeed * 1.05 : keeper.state === S.LUNGE_PLAYER ? temp.lungeSpeed : temp.patrolSpeed;

  let wx = keeper.targetX, wz = keeper.targetZ;
  if (keeper.path?.length) { if (Math.hypot(keeper.path[0].x - keeper.x, keeper.path[0].z - keeper.z) < 0.75 && keeper.path.length > 1) keeper.path.shift(); wx = keeper.path[0].x; wz = keeper.path[0].z; }
  const dx = wx - keeper.x, dz = wz - keeper.z, distGoal = Math.hypot(keeper.targetX - keeper.x, keeper.targetZ - keeper.z), distWp = Math.hypot(dx, dz), stopRad = keeper.state === S.STALK_POOL ? 1.15 : 0.45;
  if (distGoal > stopRad && distWp > 0.05) {
    const step = Math.min(distWp, speed * dt), nx = keeper.x + (dx / distWp) * step, nz = keeper.z + (dz / distWp) * step;
    const res = baths?.resolveCircle ? baths.resolveCircle(nx, nz, 0.46) : { x: nx, z: nz };
    keeper.x = res.x; keeper.z = res.z; keeper.speedNow = step / Math.max(dt, 0.0001);
    keeper.yaw = turnToward(keeper.yaw, Math.atan2(dx, dz), Math.min(1, dt * 6.5)); keeper.stridePhase += dt * (2.6 + keeper.speedNow * 1.1);
  } else {
    keeper.speedNow = 0; const fx = keeper.targetX - keeper.x, fz = keeper.targetZ - keeper.z;
    if (Math.hypot(fx, fz) > 0.08) keeper.yaw = turnToward(keeper.yaw, Math.atan2(fx, fz), Math.min(1, dt * 4));
  }

  const wantReach = (keeper.state === S.STALK_POOL && distGoal < 4.5) || keeper.state === S.LUNGE_PLAYER || keeper.state === S.SWEEP_DARK ? 1 : 0;
  keeper.reachAmount += (wantReach - keeper.reachAmount) * Math.min(1, dt * 4.5);
  const tTilt = keeper.state === S.SEARCH_LAST_POOL || keeper.state === S.SWEEP_DARK ? Math.sin(keeper.stridePhase * 0.7 + keeper.lastPoolTimer * 2.2) * 0.32 : keeper.state === S.LUNGE_PLAYER ? -0.22 : 0.12;
  keeper.headTilt += (tTilt - keeper.headTilt) * Math.min(1, dt * 5);

  const distPlayer = Math.hypot(player.x - keeper.x, player.z - keeper.z);
  if (distPlayer < keeper.closestPlayerDist) { keeper.closestPlayerDist = distPlayer; if (player.stats) player.stats.closestApproachM = Math.min(player.stats.closestApproachM, distPlayer); }
  let struckPlayer = false;
  if (distPlayer < 1.28 && keeper.attackCooldown <= 0) { keeper.attackCooldown = 2.4; struckPlayer = true; events?.onStrikePlayer?.(keeper, distPlayer); }

  const threat = getHonestThreatLine(keeper, player);
  keeper.honestState = threat.text; keeper.honestLevel = threat.level;
  return { struckPlayer, distPlayer, state: keeper.state };
}
