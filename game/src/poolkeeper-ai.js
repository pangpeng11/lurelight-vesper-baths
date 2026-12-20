// poolkeeper-ai.js — Signature LURELIGHT AI: hunts the brightest pool of light, not the player.
// Stalks winning pools, investigates noise, searches fading pool sites, and only lunges at the
// player when lit at close range, making loud noise nearby, or on direct physical contact.

import { findBrightestPool, computePlayerIllumination } from './light-pools.js';

export const POOLKEEPER_STATES = Object.freeze({
  STALK_POOL: 'STALK_POOL',
  INVESTIGATE_NOISE: 'INVESTIGATE_NOISE',
  SEARCH_LAST_POOL: 'SEARCH_LAST_POOL',
  LUNGE_PLAYER: 'LUNGE_PLAYER',
  DORMANT_PATROL: 'DORMANT_PATROL',
});

export function createPoolkeeper(nightConfig, spawn) {
  return {
    x: spawn.x, z: spawn.z, yaw: spawn.yaw ?? 0,
    state: POOLKEEPER_STATES.DORMANT_PATROL,
    targetX: spawn.x, targetZ: spawn.z, targetPoolId: null, targetPoolKind: null,
    noiseLabel: null, lastPoolX: spawn.x, lastPoolZ: spawn.z, lastPoolTimer: 0,
    searchDuration: nightConfig.temperament.searchSec,
    noiseTimer: 0, lungeTimer: 0, attackCooldown: 0, path: [], pathTimer: 0, patrolTimer: 0,
    reachAmount: 0, headTilt: 0, stridePhase: 0, speedNow: 0,
    closestPlayerDist: Infinity, luredCount: 0, lastLurePoolId: null,
    honestState: 'WALK DARK', honestLevel: 'dark',
  };
}

export function scoreNoiseAttraction(noise, keeperX, keeperZ, temp) {
  const maxR = noise.radius * temp.noiseSense;
  const dist = Math.hypot(noise.x - keeperX, noise.z - keeperZ);
  if (dist > maxR) return 0;
  return noise.strength * Math.max(0.12, 1 - dist / (maxR + 0.001)) * temp.noiseWeight;
}

export function selectWinningTarget(keeper, registry, player, baths, nightConfig) {
  const temp = nightConfig.temperament;
  const haunting = nightConfig.haunting;
  const distToPlayer = Math.hypot(player.x - keeper.x, player.z - keeper.z);
  const playerLit = computePlayerIllumination(registry, player.x, player.z, player.lampOn, player.lens);
  const litRange = temp.litLungeRange * (haunting.id === 'steam_surge' ? 0.85 : 1.0);
  const hasLOS = baths?.hasLineOfSight ? baths.hasLineOfSight(keeper.x, keeper.z, player.x, player.z) : true;

  // 1. Only target player's body on direct contact, close lit exposure, or close loud noise.
  if (distToPlayer <= 1.45) {
    return { state: POOLKEEPER_STATES.LUNGE_PLAYER, x: player.x, z: player.z, reason: 'contact', poolId: null, poolKind: null, noiseLabel: null };
  }
  if (distToPlayer <= litRange && playerLit >= 0.48 && hasLOS) {
    return { state: POOLKEEPER_STATES.LUNGE_PLAYER, x: player.x, z: player.z, reason: 'lit_close', poolId: null, poolKind: null, noiseLabel: null };
  }

  let bestNoise = null, bestNoiseScore = 0;
  for (const n of registry.noises) {
    const sc = scoreNoiseAttraction(n, keeper.x, keeper.z, temp);
    if (sc > bestNoiseScore) { bestNoiseScore = sc; bestNoise = n; }
  }
  if (bestNoise?.fromPlayer && distToPlayer <= temp.noiseLungeRange && bestNoise.strength >= 0.75) {
    return { state: POOLKEEPER_STATES.LUNGE_PLAYER, x: bestNoise.x, z: bestNoise.z, reason: 'noise_close', poolId: null, poolKind: null, noiseLabel: bestNoise.label };
  }

  // 2. Compare brightest light pool against active noise events.
  const bestPool = findBrightestPool(registry, keeper.x, keeper.z, temp, haunting);
  const poolScore = bestPool ? bestPool.score : 0;

  if (bestNoise && bestNoiseScore > poolScore * 0.92 && bestNoiseScore >= 0.28) {
    return { state: POOLKEEPER_STATES.INVESTIGATE_NOISE, x: bestNoise.x, z: bestNoise.z, reason: 'noise', poolId: null, poolKind: null, noiseLabel: bestNoise.label, score: bestNoiseScore };
  }
  if (bestPool && poolScore >= 0.08) {
    return { state: POOLKEEPER_STATES.STALK_POOL, x: bestPool.pool.x, z: bestPool.pool.z, reason: 'pool', poolId: bestPool.pool.id, poolKind: bestPool.pool.kind, noiseLabel: null, score: poolScore };
  }
  if (keeper.lastPoolTimer > 0) {
    return { state: POOLKEEPER_STATES.SEARCH_LAST_POOL, x: keeper.lastPoolX, z: keeper.lastPoolZ, reason: 'last_pool', poolId: null, poolKind: null, noiseLabel: null };
  }
  return { state: POOLKEEPER_STATES.DORMANT_PATROL, x: keeper.targetX, z: keeper.targetZ, reason: 'patrol', poolId: null, poolKind: null, noiseLabel: null };
}

export function getHonestThreatLine(keeper, player) {
  if (keeper.state === POOLKEEPER_STATES.LUNGE_PLAYER) return { text: 'LUNGE — CUT LIGHT & BREAK AWAY', level: 'danger' };
  if (keeper.state === POOLKEEPER_STATES.INVESTIGATE_NOISE) return { text: `IT HEARD ${keeper.noiseLabel || 'SOUND'}`, level: 'danger' };
  if (keeper.state === POOLKEEPER_STATES.STALK_POOL) {
    if (keeper.targetPoolKind === 'lamp_spot') return { text: 'IT IS WATCHING YOUR POOL', level: 'watch' };
    if (keeper.targetPoolKind === 'flare') return { text: 'LURED TO YOUR FLARE — WALK DARK', level: 'lured' };
    if (keeper.targetPoolKind === 'emergency' || keeper.targetPoolKind === 'breaker_restored') return { text: 'PINNED TO FIXED LIGHT', level: 'lured' };
    if (keeper.targetPoolKind === 'lift_lamp') return { text: 'DRAWN TO THE SERVICE LIFT', level: 'watch' };
    return { text: 'STALKING SPARKING BREAKER', level: 'watch' };
  }
  if (keeper.state === POOLKEEPER_STATES.SEARCH_LAST_POOL) return { text: 'SEARCHING LAST POOL — WALK DARK', level: 'dark' };
  return { text: player.lampOn ? 'PATROLLING THE FLOODED HALLS' : 'WALK DARK', level: 'dark' };
}

function turnToward(current, desired, rate) {
  let diff = desired - current;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  return current + diff * rate;
}

export function stepPoolkeeper(keeper, dt, registry, player, baths, nightConfig, events) {
  const temp = nightConfig.temperament;
  keeper.attackCooldown = Math.max(0, keeper.attackCooldown - dt);
  keeper.lastPoolTimer = Math.max(0, keeper.lastPoolTimer - dt);
  keeper.noiseTimer = Math.max(0, keeper.noiseTimer - dt);
  keeper.lungeTimer = Math.max(0, keeper.lungeTimer - dt);

  const prevPoolKind = keeper.targetPoolKind;
  const choice = selectWinningTarget(keeper, registry, player, baths, nightConfig);

  if (choice.state === POOLKEEPER_STATES.STALK_POOL) {
    keeper.lastPoolX = choice.x;
    keeper.lastPoolZ = choice.z;
    keeper.lastPoolTimer = temp.searchSec;
    if ((choice.poolKind === 'flare' || choice.poolKind === 'lamp_spot') && choice.poolId !== keeper.lastLurePoolId) {
      keeper.lastLurePoolId = choice.poolId;
      keeper.luredCount += 1;
      if (player.stats) player.stats.poolsUsedAsBait += 1;
    }
  } else if (choice.state === POOLKEEPER_STATES.INVESTIGATE_NOISE) {
    keeper.noiseTimer = Math.max(keeper.noiseTimer, 3.2);
    keeper.noiseLabel = choice.noiseLabel;
  } else if (choice.state === POOLKEEPER_STATES.LUNGE_PLAYER) {
    keeper.lungeTimer = 1.4;
    keeper.noiseLabel = choice.noiseLabel;
  } else if (choice.state === POOLKEEPER_STATES.DORMANT_PATROL) {
    keeper.patrolTimer -= dt;
    if ((keeper.patrolTimer <= 0 || Math.hypot(keeper.targetX - keeper.x, keeper.targetZ - keeper.z) < 1.3) && baths?.pickPatrolPoint) {
      const pt = baths.pickPatrolPoint(keeper.x, keeper.z);
      choice.x = pt.x; choice.z = pt.z;
      keeper.patrolTimer = 7 + (pt.seedOffset ?? 0) * 4;
    }
  }

  const prevState = keeper.state;
  keeper.state = choice.state;
  keeper.targetX = choice.x;
  keeper.targetZ = choice.z;
  keeper.targetPoolId = choice.poolId;
  keeper.targetPoolKind = choice.poolKind;
  if (prevState !== keeper.state) events?.onStateChange?.(keeper.state, prevState, prevPoolKind);

  keeper.pathTimer -= dt;
  if (keeper.pathTimer <= 0 && baths?.findPath) {
    keeper.path = baths.findPath(keeper.x, keeper.z, keeper.targetX, keeper.targetZ);
    keeper.pathTimer = keeper.state === POOLKEEPER_STATES.LUNGE_PLAYER ? 0.18 : 0.42;
  }

  let speed = temp.patrolSpeed;
  if (keeper.state === POOLKEEPER_STATES.STALK_POOL) speed = temp.stalkSpeed;
  else if (keeper.state === POOLKEEPER_STATES.INVESTIGATE_NOISE) speed = temp.stalkSpeed * 1.12;
  else if (keeper.state === POOLKEEPER_STATES.SEARCH_LAST_POOL) speed = temp.patrolSpeed * 0.85;
  else if (keeper.state === POOLKEEPER_STATES.LUNGE_PLAYER) speed = temp.lungeSpeed;

  let wx = keeper.targetX, wz = keeper.targetZ;
  if (keeper.path?.length) {
    if (Math.hypot(keeper.path[0].x - keeper.x, keeper.path[0].z - keeper.z) < 0.75 && keeper.path.length > 1) keeper.path.shift();
    wx = keeper.path[0].x; wz = keeper.path[0].z;
  }

  const dx = wx - keeper.x, dz = wz - keeper.z;
  const distGoal = Math.hypot(keeper.targetX - keeper.x, keeper.targetZ - keeper.z);
  const distWp = Math.hypot(dx, dz);
  const stopRad = keeper.state === POOLKEEPER_STATES.STALK_POOL ? 1.15 : 0.45;

  if (distGoal > stopRad && distWp > 0.05) {
    const step = Math.min(distWp, speed * dt);
    const nx = keeper.x + (dx / distWp) * step, nz = keeper.z + (dz / distWp) * step;
    const res = baths?.resolveCircle ? baths.resolveCircle(nx, nz, 0.46) : { x: nx, z: nz };
    keeper.x = res.x; keeper.z = res.z;
    keeper.speedNow = step / Math.max(dt, 0.0001);
    keeper.yaw = turnToward(keeper.yaw, Math.atan2(dx, dz), Math.min(1, dt * 6.5));
    keeper.stridePhase += dt * (2.6 + keeper.speedNow * 1.1);
  } else {
    keeper.speedNow = 0;
    const fx = keeper.targetX - keeper.x, fz = keeper.targetZ - keeper.z;
    if (Math.hypot(fx, fz) > 0.08) keeper.yaw = turnToward(keeper.yaw, Math.atan2(fx, fz), Math.min(1, dt * 4));
  }

  const wantReach = (keeper.state === POOLKEEPER_STATES.STALK_POOL && distGoal < 4.5) || keeper.state === POOLKEEPER_STATES.LUNGE_PLAYER ? 1 : 0;
  keeper.reachAmount += (wantReach - keeper.reachAmount) * Math.min(1, dt * 4.5);
  const targetTilt = keeper.state === POOLKEEPER_STATES.SEARCH_LAST_POOL
    ? Math.sin(keeper.stridePhase * 0.7 + keeper.lastPoolTimer * 2.2) * 0.32
    : keeper.state === POOLKEEPER_STATES.LUNGE_PLAYER ? -0.22 : 0.12;
  keeper.headTilt += (targetTilt - keeper.headTilt) * Math.min(1, dt * 5);

  const distPlayer = Math.hypot(player.x - keeper.x, player.z - keeper.z);
  if (distPlayer < keeper.closestPlayerDist) {
    keeper.closestPlayerDist = distPlayer;
    if (player.stats) player.stats.closestApproachM = Math.min(player.stats.closestApproachM, distPlayer);
  }

  let struckPlayer = false;
  if (distPlayer < 1.28 && keeper.attackCooldown <= 0) {
    keeper.attackCooldown = 2.4;
    struckPlayer = true;
    events?.onStrikePlayer?.(keeper, distPlayer);
  }

  const threat = getHonestThreatLine(keeper, player);
  keeper.honestState = threat.text;
  keeper.honestLevel = threat.level;
  return { struckPlayer, distPlayer, state: keeper.state };
}
