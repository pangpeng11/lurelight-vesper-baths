// vesper-baths.js — Procedural flooded Vesper Baths wing generator, collision, raycast & pathfinding.
// Builds 9 distinct flooded bathhouse wing archetypes with columns, archways, sightlines,
// breakers, live flood cables, shattered glass walkways, brass moths and the service lift.

export const TILE_SIZE = 2.8;
export const WALL_HEIGHT = 4.2;
export const TILE = Object.freeze({ WALL: 0, WATER: 1, WALKWAY: 2, PILLAR: 3, LIVE_FLOOD: 4, GLASS: 5, LIFT: 6 });

export function createRng(seed) {
  let a = (seed >>> 0) || 1;
  return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

const isWalkable = (t) => t !== TILE.WALL && t !== TILE.PILLAR;

export function generateVesperWing(nightConfig) {
  const rng = createRng(nightConfig.seed ^ 0x51a7b0d3), size = nightConfig.wing.gridSize, mid = Math.floor(size / 2), arch = nightConfig.wing.archetype;
  const grid = new Uint8Array(size * size);
  const idxOf = (x, z) => z * size + x, set = (x, z, v) => { grid[z * size + x] = v; };
  const carve = (x0, z0, x1, z1, v) => { for (let z = Math.max(1, z0); z <= Math.min(size - 2, z1); z++) for (let x = Math.max(1, x0); x <= Math.min(size - 2, x1); x++) set(x, z, v); };

  carve(2, 2, size - 3, size - 3, TILE.WATER);
  for (let i = 2; i <= size - 3; i++) { set(i, 2, TILE.WALKWAY); set(i, size - 3, TILE.WALKWAY); set(2, i, TILE.WALKWAY); set(size - 3, i, TILE.WALKWAY); }

  const bands = (arch === 'channels' || arch === 'lanes') ? [Math.floor(size * 0.33), Math.floor(size * 0.66)] : (arch === 'gallery' || arch === 'rotunda') ? [] : [4, size - 5];
  for (const b of bands) for (let k = 3; k <= size - 4; k++) if (k !== mid && k !== mid - 1 && k !== 3 && k !== size - 4 && k % 4 !== 0) set((arch === 'channels' || arch === 'annex') ? b : k, (arch === 'channels' || arch === 'annex') ? k : b, TILE.WALL);

  if (arch === 'gallery') {
    carve(mid - 2, mid - 2, mid + 2, mid + 2, TILE.WALKWAY);
    for (const [ox, oz] of [[-2, -2], [2, -2], [-2, 2], [2, 2], [-5, -3], [5, -3], [-5, 3], [5, 3]]) set(mid + ox, mid + oz, TILE.PILLAR);
  } else if (arch === 'rotunda') {
    for (let z = 1; z < size - 1; z++) for (let x = 1; x < size - 1; x++) if (Math.abs(x - mid) + Math.abs(z - mid) > size - 6) set(x, z, TILE.WALL);
    for (const [ox, oz] of [[-5, -2], [5, -2], [-5, 2], [5, 2], [-2, -5], [2, -5], [-2, 5], [2, 5]]) set(mid + ox, mid + oz, TILE.PILLAR);
  } else if (arch === 'vault') {
    for (let z = 5; z <= size - 6; z += 3) { const s = z % 2 === 0 ? 3 : 6; for (let x = s; x <= size - 4 - (6 - s); x++) if (Math.abs(x - mid) > 1) set(x, z, TILE.WALL); }
  } else if (arch === 'cloister' || arch === 'ward') {
    for (let z = 5; z <= size - 6; z += 4) for (let x = 5; x <= size - 6; x += 4) {
      if (Math.abs(x - mid) <= 1 && Math.abs(z - mid) <= 1) continue;
      set(x, z, TILE.PILLAR);
      if (arch === 'ward') { const dx = (x + z) % 8 === 0 ? 1 : 0, dz = 1 - dx; if (x + dx < size - 4 && z + dz < size - 4) set(x + dx, z + dz, TILE.WALL); }
    }
  } else {
    for (let z = 5; z <= size - 6; z += 3) { set(Math.max(4, mid - 3), z, TILE.PILLAR); set(Math.min(size - 5, mid + 3), z, TILE.PILLAR); }
  }
  if (arch === 'annex') for (let x = 4; x <= size - 5; x += 4) { set(x, mid - 3, TILE.WALL); set(x, mid + 3, TILE.WALL); }

  carve(mid - 1, 2, mid + 1, size - 3, TILE.WATER);
  if (arch === 'gallery') carve(mid - 1, mid - 1, mid + 1, mid + 1, TILE.WALKWAY);
  set(mid, size - 3, TILE.WALKWAY); set(mid, size - 2, TILE.WALKWAY); set(mid, 2, TILE.WALKWAY); set(mid, 1, TILE.LIFT);
  if (arch === 'channels' || arch === 'nave' || arch === 'rotunda') for (let x = 3; x <= size - 4; x++) if (grid[idxOf(x, mid)] === TILE.WATER) set(x, mid, TILE.WALKWAY);

  const tileCenter = (gx, gz) => ({ x: (gx - mid) * TILE_SIZE, z: (gz - mid) * TILE_SIZE });
  const spawnTile = { gx: mid, gz: size - 3 }, liftTile = { gx: mid, gz: 1 };

  const reachable = [], vis = new Uint8Array(size * size), q = [idxOf(spawnTile.gx, spawnTile.gz)];
  vis[q[0]] = 1;
  for (let h = 0; h < q.length; h++) {
    const id = q[h], gx = id % size, gz = Math.floor(id / size);
    reachable.push({ gx, gz, tile: grid[id] });
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = gx + dx, nz = gz + dz, ni = idxOf(nx, nz);
      if (nx >= 1 && nz >= 1 && nx < size - 1 && nz < size - 1 && !vis[ni] && isWalkable(grid[ni])) { vis[ni] = 1; q.push(ni); }
    }
  }

  const liveRatio = nightConfig.flood.liveRatio * (nightConfig.haunting.id === 'live_flood' ? 2 : 1);
  const glassRatio = nightConfig.haunting.id === 'glass_floors' ? 0.36 : 0.09, liveTiles = [], glassTiles = [];
  for (const c of reachable) {
    if (Math.hypot(c.gx - spawnTile.gx, c.gz - spawnTile.gz) < 2.5 || Math.hypot(c.gx - liftTile.gx, c.gz - liftTile.gz) < 2.2) continue;
    const id = idxOf(c.gx, c.gz);
    if (grid[id] === TILE.WATER && rng() < liveRatio) { grid[id] = TILE.LIVE_FLOOD; liveTiles.push({ ...c, ...tileCenter(c.gx, c.gz), phase: rng() * Math.PI * 2 }); }
    else if (grid[id] === TILE.WALKWAY && rng() < glassRatio) { grid[id] = TILE.GLASS; glassTiles.push({ ...c, ...tileCenter(c.gx, c.gz) }); }
  }

  const used = [spawnTile, liftTile];
  const pickFar = (minD, preferWall = false) => {
    let best = null, bestSc = -1;
    for (const c of reachable) {
      const t = grid[idxOf(c.gx, c.gz)]; if (t === TILE.LIVE_FLOOD || t === TILE.LIFT) continue;
      let near = Infinity; for (const u of used) near = Math.min(near, Math.hypot(c.gx - u.gx, c.gz - u.gz));
      if (near < minD) continue;
      const bonus = preferWall && [grid[idxOf(c.gx, c.gz - 1)], grid[idxOf(c.gx, c.gz + 1)], grid[idxOf(c.gx - 1, c.gz)], grid[idxOf(c.gx + 1, c.gz)]].some((v) => !isWalkable(v)) ? 2 : 0;
      const sc = near + bonus + rng() * 2.4; if (sc > bestSc) { bestSc = sc; best = c; }
    }
    best ||= reachable[Math.floor(rng() * reachable.length)]; used.push(best); return best;
  };

  const breakers = Array.from({ length: nightConfig.wing.breakers }, (_, i) => { const c = pickFar(3.2, true); return { id: `breaker_${i + 1}`, index: i + 1, code: String(10 + Math.floor(rng() * 89)), gx: c.gx, gz: c.gz, ...tileCenter(c.gx, c.gz), restored: false, poolId: null }; });
  const emergencies = Array.from({ length: size >= 21 ? 4 : 3 }, (_, i) => { const c = pickFar(3.4); return { id: `emergency_${i + 1}`, gx: c.gx, gz: c.gz, ...tileCenter(c.gx, c.gz), lit: nightConfig.haunting.id !== 'blackout', poolId: null }; });
  const moths = Array.from({ length: nightConfig.wing.moths }, (_, i) => { const c = pickFar(2.2), p = tileCenter(c.gx, c.gz); return { id: `moth_${i + 1}`, x: p.x + (rng() - 0.5) * 0.6, y: 1.25 + rng() * 0.5, z: p.z + (rng() - 0.5) * 0.6, collected: false, phase: rng() * Math.PI * 2 }; });
  const valves = Array.from({ length: 2 }, (_, i) => { const vc = pickFar(3, true); return { id: `valve_${i + 1}`, gx: vc.gx, gz: vc.gz, ...tileCenter(vc.gx, vc.gz), cooldown: 0 }; });

  const propKinds = ['locker', 'bench', 'bucket', 'tiles', 'shoe', 'sign', 'clock', 'duckboard'], props = [];
  for (const c of reachable) {
    if (grid[idxOf(c.gx, c.gz)] !== TILE.WALKWAY || (c.gx === spawnTile.gx && c.gz === spawnTile.gz) || (c.gx === liftTile.gx && c.gz === liftTile.gz) || (c.gx * 7 + c.gz * 13) % 5 !== 0) continue;
    const p = tileCenter(c.gx, c.gz);
    const wallAdj = !isWalkable(grid[idxOf(c.gx - 1, c.gz)]) || !isWalkable(grid[idxOf(c.gx + 1, c.gz)]) || !isWalkable(grid[idxOf(c.gx, c.gz - 1)]) || !isWalkable(grid[idxOf(c.gx, c.gz + 1)]);
    let kind = propKinds[props.length % propKinds.length];
    if ((kind === 'clock' || kind === 'sign') && !wallAdj) kind = 'bench';
    let ry = Math.PI, ox = 0, oz = 1.05;
    if (!isWalkable(grid[idxOf(c.gx - 1, c.gz)])) { ry = Math.PI * 0.5; ox = -1.05; oz = 0; }
    else if (!isWalkable(grid[idxOf(c.gx + 1, c.gz)])) { ry = -Math.PI * 0.5; ox = 1.05; oz = 0; }
    else if (!isWalkable(grid[idxOf(c.gx, c.gz - 1)])) { ry = 0; oz = -1.05; }
    props.push({ kind, x: p.x + ox, z: p.z + oz, ry, label: `${nightConfig.wing.code} · 2.4M` });
  }

  const keeperCell = pickFar(5.5), keeperSpawn = { gx: keeperCell.gx, gz: keeperCell.gz, ...tileCenter(keeperCell.gx, keeperCell.gz), yaw: Math.PI };
  const playerSpawn = { ...tileCenter(spawnTile.gx, spawnTile.gz), yaw: 0 }, liftPos = tileCenter(liftTile.gx, liftTile.gz);
  const worldToGrid = (x, z) => ({ gx: Math.round(x / TILE_SIZE + mid), gz: Math.round(z / TILE_SIZE + mid) });
  const getTile = (gx, gz) => (gx < 0 || gz < 0 || gx >= size || gz >= size) ? TILE.WALL : grid[idxOf(gx, gz)];
  const isWallAt = (x, z) => !isWalkable(getTile(Math.round(x / TILE_SIZE + mid), Math.round(z / TILE_SIZE + mid)));

  const resolveCircle = (x, z, radius = 0.42) => {
    let rx = x, rz = z; const { gx, gz } = worldToGrid(rx, rz);
    for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
      const cx = gx + dx, cz = gz + dz, t = getTile(cx, cz); if (isWalkable(t)) continue;
      const half = t === TILE.PILLAR ? TILE_SIZE * 0.34 : TILE_SIZE * 0.5, c = tileCenter(cx, cz);
      const ox = rx - Math.max(c.x - half, Math.min(rx, c.x + half)), oz = rz - Math.max(c.z - half, Math.min(rz, c.z + half)), dSq = ox * ox + oz * oz;
      if (dSq < radius * radius) { const d = Math.sqrt(dSq) || 0.0001; rx += (ox / d) * (radius - d); rz += (oz / d) * (radius - d); }
    }
    return { x: rx, z: rz };
  };

  const castLampRay = (ox, oy, oz, dx, dy, dz, maxDist = 20) => {
    const step = 0.22, wy = nightConfig.flood.depth;
    for (let dist = step; dist <= maxDist; dist += step) {
      const px = ox + dx * dist, py = oy + dy * dist, pz = oz + dz * dist;
      if (py <= wy + 0.05) return { x: px, y: wy + 0.06, z: pz, dist, hitSurface: 'water', nx: 0, ny: 1, nz: 0 };
      if (py >= WALL_HEIGHT - 0.1) return { x: px, y: WALL_HEIGHT - 0.12, z: pz, dist, hitSurface: 'ceiling', nx: 0, ny: -1, nz: 0 };
      if (isWallAt(px, pz)) { const bx = ox + dx * (dist - step), bz = oz + dz * (dist - step); return { x: bx, y: py, z: bz, dist: dist - step, hitSurface: 'wall', nx: isWallAt(px, bz) ? -Math.sign(dx) : 0, ny: 0, nz: isWallAt(bx, pz) ? -Math.sign(dz) : 0 }; }
    }
    return { x: ox + dx * maxDist, y: Math.max(wy + 0.1, oy + dy * maxDist), z: oz + dz * maxDist, dist: maxDist, hitSurface: 'air', nx: -dx, ny: 0, nz: -dz };
  };

  const hasLineOfSight = (x1, z1, x2, z2) => {
    const steps = Math.ceil(Math.hypot(x2 - x1, z2 - z1) / 0.45);
    for (let i = 1; i < steps; i++) if (isWallAt(x1 + (x2 - x1) * (i / steps), z1 + (z2 - z1) * (i / steps))) return false;
    return true;
  };

  const findPath = (sx, sz, tx, tz) => {
    const s = worldToGrid(sx, sz), g = worldToGrid(tx, tz); if (s.gx === g.gx && s.gz === g.gz) return [{ x: tx, z: tz }];
    const cl = (v) => Math.max(0, Math.min(size - 1, v)), start = idxOf(cl(s.gx), cl(s.gz)), goal = idxOf(cl(g.gx), cl(g.gz));
    const prev = new Int32Array(size * size).fill(-1), seen = new Uint8Array(size * size), bfs = [start]; seen[start] = 1;
    let found = false;
    for (let h = 0; h < bfs.length; h++) {
      const cur = bfs[h]; if (cur === goal) { found = true; break; }
      const cx = cur % size, cz = Math.floor(cur / size);
      for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = cx + dx, nz = cz + dz, ni = idxOf(nx, nz);
        if (nx >= 1 && nz >= 1 && nx < size - 1 && nz < size - 1 && !seen[ni] && isWalkable(grid[ni])) { seen[ni] = 1; prev[ni] = cur; bfs.push(ni); }
      }
    }
    if (!found) return [{ x: tx, z: tz }];
    const out = []; for (let cur = goal; cur !== -1 && cur !== start; cur = prev[cur]) out.push(tileCenter(cur % size, Math.floor(cur / size)));
    out.reverse(); if (out.length) out[out.length - 1] = { x: tx, z: tz }; return out;
  };

  let patrolCursor = 0;
  const pickPatrolPoint = (fx, fz) => {
    for (let i = 0; i < 10; i++) { patrolCursor = (patrolCursor + 7) % reachable.length; const p = tileCenter(reachable[patrolCursor].gx, reachable[patrolCursor].gz); if (Math.hypot(p.x - fx, p.z - fz) > 6) return { ...p, seedOffset: (patrolCursor % 5) / 5 }; }
    return { ...tileCenter(reachable[0].gx, reachable[0].gz), seedOffset: 0.2 };
  };

  return { size, mid, grid, waterY: nightConfig.flood.depth, playerSpawn, keeperSpawn, lift: { gx: liftTile.gx, gz: liftTile.gz, ...liftPos, unlocked: false, doorClosed: 0, poolId: null }, breakers, emergencies, moths, valves, liveTiles, glassTiles, props, reachableCount: reachable.length, tileCenter, worldToGrid, getTile, isWallAt, resolveCircle, castLampRay, hasLineOfSight, findPath, pickPatrolPoint };
}
