// light-pools.js — Central registry of every light pool and acoustic event in Vesper Baths.
// Lamp spot, thrown flares, emergency bulbs, sparking/restored breakers and lift lamp register pools
// scored by brightness over distance so the Poolkeeper hunts the brightest light, not the player.

export const POOL_KINDS = Object.freeze({ LAMP_SPOT: 'lamp_spot', FLARE: 'flare', EMERGENCY: 'emergency', BREAKER_SPARK: 'breaker_spark', BREAKER_RESTORED: 'breaker_restored', LIFT_LAMP: 'lift_lamp' });
const K = POOL_KINDS;
export const createLightPoolRegistry = () => ({ nextId: 1, pools: [], noises: [], lampPoolId: null, clock: 0 });
export function registerPool(reg, s) {
  const p = { id: s.id ?? `pool_${reg.nextId++}`, kind: s.kind, x: s.x, y: s.y ?? 0.4, z: s.z, brightness: s.brightness ?? 1, radius: s.radius ?? 4, color: s.color ?? 0xffbe55, active: s.active !== false, ttl: s.ttl ?? Infinity, maxTtl: s.ttl ?? Infinity, flicker: s.flicker ?? 0, phase: s.phase ?? reg.nextId * 1.37, fixed: Boolean(s.fixed) };
  reg.pools.push(p); return p;
}
export function updateLampPool(reg, hit, brightness, radius, color, active) {
  let p = reg.lampPoolId ? reg.pools.find((x) => x.id === reg.lampPoolId) : null;
  if (!p) { p = registerPool(reg, { id: 'player_lamp_pool', kind: K.LAMP_SPOT, x: hit.x, y: hit.y, z: hit.z, brightness, radius, color, active }); reg.lampPoolId = p.id; return p; }
  return Object.assign(p, { x: hit.x, y: hit.y, z: hit.z, brightness, radius, color, active });
}
export const spawnFlarePool = (reg, x, y, z, ttl, brightness = 1.65, radius = 5.4, color = 0xffb94a) => registerPool(reg, { kind: K.FLARE, x, y, z, brightness, radius, color, active: true, ttl, flicker: 0.22 });
export function emitNoiseEvent(reg, x, z, radius, strength, label, fromPlayer = true) {
  const n = { id: `noise_${reg.nextId++}`, x, z, radius, strength, label, fromPlayer, ttl: 2.4, maxTtl: 2.4 };
  reg.noises.push(n); return n;
}

export function stepPoolsAndNoise(registry, dt, haunting) {
  const step = Math.max(0, Number(dt) || 0);
  const t = (registry.clock += step);
  for (let i = registry.pools.length - 1; i >= 0; i--) {
    const p = registry.pools[i];
    if (Number.isFinite(p.ttl)) {
      if ((p.ttl -= step) <= 0) { registry.pools.splice(i, 1); continue; }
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
    if ((registry.noises[i].ttl -= step) <= 0) registry.noises.splice(i, 1);
  }
}

// Fixed pools are local anchors, not wing-wide beacons: a sparking breaker only
// pulls from its own room, so a dead lamp pool can really be searched in the dark.
const POOL_RANGE_CAP = { breaker_spark: 8.5, emergency: 13, breaker_restored: 12, lift_lamp: 20 };

export function scorePoolAttraction(pool, fromX, fromZ, temp, haunting, discount = 1) {
  if (!pool.active) return 0;
  const bright = pool.effectiveBrightness ?? pool.brightness;
  if (!(bright > 0.02)) return 0;
  const dist = Math.hypot(pool.x - fromX, pool.z - fromZ);
  const cap = Math.min(temp ? temp.lightRange : 28, POOL_RANGE_CAP[pool.kind] ?? Infinity);
  if (!Number.isFinite(dist) || dist > cap) return 0;

  let mult = 1.0;
  if (pool.kind === POOL_KINDS.FLARE) mult = temp ? temp.flareBias : 1.35;
  else if (pool.kind === POOL_KINDS.LAMP_SPOT) mult = 1.15;
  else if (pool.kind === POOL_KINDS.EMERGENCY) mult = haunting?.id === 'ember_emergency' ? 1.32 : 0.78;
  else if (pool.kind === POOL_KINDS.BREAKER_SPARK) mult = 0.4;
  else if (pool.kind === POOL_KINDS.BREAKER_RESTORED) mult = 0.72;
  else if (pool.kind === POOL_KINDS.LIFT_LAMP) mult = 1.18;
  return (bright * mult * discount * (haunting?.id === 'steam_surge' ? 0.82 : 1)) / (1 + dist * 0.14);
}

export function findBrightestPool(registry, fromX, fromZ, temp, haunting, discountFor = null) {
  let winner = null, bestScore = 0;
  for (const pool of registry.pools) {
    const score = scorePoolAttraction(pool, fromX, fromZ, temp, haunting, discountFor ? discountFor(pool) : 1);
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
