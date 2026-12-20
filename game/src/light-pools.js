// light-pools.js — Central registry of every light pool and acoustic event in Vesper Baths.
// Lamp spot, thrown flares, emergency bulbs, sparking/restored breakers and lift lamp register pools
// scored by brightness over distance so the Poolkeeper hunts the brightest light, not the player.

export const POOL_KINDS = Object.freeze({
  LAMP_SPOT: 'lamp_spot',
  FLARE: 'flare',
  EMERGENCY: 'emergency',
  BREAKER_SPARK: 'breaker_spark',
  BREAKER_RESTORED: 'breaker_restored',
  LIFT_LAMP: 'lift_lamp',
});

export function createLightPoolRegistry() {
  return { nextId: 1, pools: [], noises: [], lampPoolId: null, clock: 0 };
}

export function registerPool(registry, spec) {
  const pool = {
    id: spec.id ?? `pool_${registry.nextId++}`, kind: spec.kind,
    x: spec.x, y: spec.y ?? 0.4, z: spec.z,
    brightness: spec.brightness ?? 1.0, radius: spec.radius ?? 4.0, color: spec.color ?? 0xffbe55,
    active: spec.active !== false, ttl: spec.ttl ?? Infinity, maxTtl: spec.ttl ?? Infinity,
    flicker: spec.flicker ?? 0, phase: spec.phase ?? registry.nextId * 1.37, fixed: Boolean(spec.fixed),
  };
  registry.pools.push(pool);
  return pool;
}

export function updateLampPool(registry, hit, brightness, radius, color, active) {
  let pool = registry.lampPoolId ? registry.pools.find((p) => p.id === registry.lampPoolId) : null;
  if (!pool) {
    pool = registerPool(registry, { id: 'player_lamp_pool', kind: POOL_KINDS.LAMP_SPOT, x: hit.x, y: hit.y, z: hit.z, brightness, radius, color, active });
    registry.lampPoolId = pool.id;
    return pool;
  }
  return Object.assign(pool, { x: hit.x, y: hit.y, z: hit.z, brightness, radius, color, active });
}

export function spawnFlarePool(registry, x, y, z, duration, brightness = 1.65, radius = 5.4, color = 0xff7042) {
  return registerPool(registry, { kind: POOL_KINDS.FLARE, x, y, z, brightness, radius, color, active: true, ttl: duration, flicker: 0.22 });
}

export function emitNoiseEvent(registry, x, z, radius, strength, label, fromPlayer = true) {
  const noise = { id: `noise_${registry.nextId++}`, x, z, radius, strength, label, fromPlayer, ttl: 2.4, maxTtl: 2.4 };
  registry.noises.push(noise);
  return noise;
}

export function stepPoolsAndNoise(registry, dt, haunting) {
  const t = (registry.clock += dt);
  for (let i = registry.pools.length - 1; i >= 0; i--) {
    const p = registry.pools[i];
    if (Number.isFinite(p.ttl)) {
      if ((p.ttl -= dt) <= 0) { registry.pools.splice(i, 1); continue; }
      if (p.kind === POOL_KINDS.FLARE) {
        const fade = Math.min(1, p.ttl / 3);
        p.effectiveBrightness = p.brightness * (0.35 + 0.65 * fade) * (1 + Math.sin(t * 23 + p.phase) * p.flicker);
      }
    } else {
      p.effectiveBrightness = p.brightness * (p.flicker > 0 ? 1 + Math.sin(t * 14 + p.phase) * p.flicker : 1);
    }
    p.effectiveRadius = p.radius * (haunting?.id === 'steam_surge' ? 1.28 : 1);
  }
  for (let i = registry.noises.length - 1; i >= 0; i--) {
    if ((registry.noises[i].ttl -= dt) <= 0) registry.noises.splice(i, 1);
  }
}

export function scorePoolAttraction(pool, fromX, fromZ, temp, haunting) {
  if (!pool.active) return 0;
  const bright = pool.effectiveBrightness ?? pool.brightness;
  if (bright <= 0.02) return 0;
  const dist = Math.hypot(pool.x - fromX, pool.z - fromZ);
  if (dist > (temp ? temp.lightRange : 28)) return 0;

  let mult = 1.0;
  if (pool.kind === POOL_KINDS.FLARE) mult = temp ? temp.flareBias : 1.35;
  else if (pool.kind === POOL_KINDS.LAMP_SPOT) mult = 1.15;
  else if (pool.kind === POOL_KINDS.EMERGENCY) mult = haunting?.id === 'red_emergency' ? 1.32 : 0.78;
  else if (pool.kind === POOL_KINDS.BREAKER_SPARK) mult = 0.52;
  else if (pool.kind === POOL_KINDS.BREAKER_RESTORED) mult = 0.72;
  else if (pool.kind === POOL_KINDS.LIFT_LAMP) mult = 1.18;
  return (bright * mult * (haunting?.id === 'steam_surge' ? 0.82 : 1)) / (1 + dist * 0.14);
}

export function findBrightestPool(registry, fromX, fromZ, temp, haunting) {
  let winner = null, bestScore = 0;
  for (const pool of registry.pools) {
    const score = scorePoolAttraction(pool, fromX, fromZ, temp, haunting);
    if (score > bestScore) { bestScore = score; winner = pool; }
  }
  return winner ? { pool: winner, score: bestScore } : null;
}

export function computePlayerIllumination(registry, px, pz, lampOn, lens) {
  let light = lampOn ? (lens?.id === 'moth_jar' ? 0.82 : 0.56) : 0;
  for (const p of registry.pools) {
    if (!p.active) continue;
    const rad = (p.effectiveRadius ?? p.radius) * 0.9;
    const d = Math.hypot(p.x - px, p.z - pz);
    if (d < rad) light += (p.effectiveBrightness ?? p.brightness) * (1 - d / rad) * 0.65;
  }
  return Math.min(1.5, light);
}

export function isPositionInFixedLight(registry, px, pz) {
  return registry.pools.find((p) => p.active && p.fixed && Math.hypot(p.x - px, p.z - pz) <= (p.effectiveRadius ?? p.radius) * 1.05) || null;
}
