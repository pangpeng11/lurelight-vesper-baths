// vesper-baths.js — Procedural wing generator, collision, raycast, pathfinding.
const { PI, abs, ceil, floor, hypot, imul, max, min, round, sign, sqrt } = Math;
export const TILE_SIZE = 2.8;
export const WALL_HEIGHT = 4.2;
export const TILE = Object.freeze({ WALL: 0, WATER: 1, WALKWAY: 2, PILLAR: 3, LIVE_FLOOD: 4, GLASS: 5, LIFT: 6 });
export function createRng(seed) {
  let a = (seed >>> 0) || 1;
  return () => { a = (a + 0x6d2b79f5) | 0; let t = imul(a ^ (a >>> 15), 1 | a); t = (t + imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const isWalkable = (t) => t !== TILE.WALL && t !== TILE.PILLAR;
export function generateVesperWing(cfg) {
  const rng = createRng(cfg.seed ^ 0x51a7b0d3), size = cfg.wing.gridSize, mid = floor(size / 2), arch = cfg.wing.archetype;
  const grid = new Uint8Array(size * size);
  const idxOf = (x, z) => z * size + x, set = (x, z, v) => { grid[z * size + x] = v; };
  const carve = (x0, z0, x1, z1, v) => { for (let z = max(1, z0); z <= min(size - 2, z1); z++) for (let x = max(1, x0); x <= min(size - 2, x1); x++) set(x, z, v); };
  carve(2, 2, size - 3, size - 3, TILE.WATER);
  for (let i = 2; i <= size - 3; i++) { set(i, 2, TILE.WALKWAY); set(i, size - 3, TILE.WALKWAY); set(2, i, TILE.WALKWAY); set(size - 3, i, TILE.WALKWAY); }
  const bands = (arch === 'channels' || arch === 'lanes') ? [floor(size * .33), floor(size * .66)] : (arch === 'gallery' || arch === 'rotunda') ? [] : [4, size - 5];
  for (const b of bands) for (let k = 3; k <= size - 4; k++) if (k !== mid && k !== mid - 1 && k !== 3 && k !== size - 4 && k % 4 !== 0) set((arch === 'channels' || arch === 'annex') ? b : k, (arch === 'channels' || arch === 'annex') ? k : b, TILE.WALL);
  if (arch === 'gallery') {
    carve(mid - 2, mid - 2, mid + 2, mid + 2, TILE.WALKWAY);
    for (const [ox, oz] of [[-2, -2], [2, -2], [-2, 2], [2, 2], [-5, -3], [5, -3], [-5, 3], [5, 3]]) set(mid + ox, mid + oz, TILE.PILLAR);
  } else if (arch === 'rotunda') {
    for (let z = 1; z < size - 1; z++) for (let x = 1; x < size - 1; x++) if (abs(x - mid) + abs(z - mid) > size - 6) set(x, z, TILE.WALL);
    for (const [ox, oz] of [[-5, -2], [5, -2], [-5, 2], [5, 2], [-2, -5], [2, -5], [-2, 5], [2, 5]]) set(mid + ox, mid + oz, TILE.PILLAR);
  } else if (arch === 'vault') {
    for (let z = 5; z <= size - 6; z += 3) { const s = z % 2 === 0 ? 3 : 6; for (let x = s; x <= size - 4 - (6 - s); x++) if (abs(x - mid) > 1) set(x, z, TILE.WALL); }
  } else if (arch === 'cloister' || arch === 'ward') {
    for (let z = 5; z <= size - 6; z += 4) for (let x = 5; x <= size - 6; x += 4) {
      if (abs(x - mid) <= 1 && abs(z - mid) <= 1) continue;
      set(x, z, TILE.PILLAR);
      if (arch === 'ward') { const dx = (x + z) % 8 === 0 ? 1 : 0, dz = 1 - dx; if (x + dx < size - 4 && z + dz < size - 4) set(x + dx, z + dz, TILE.WALL); }
    }
  } else {
    for (let z = 5; z <= size - 6; z += 3) { set(max(4, mid - 3), z, TILE.PILLAR); set(min(size - 5, mid + 3), z, TILE.PILLAR); }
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
    const id = q[h], gx = id % size, gz = floor(id / size);
    reachable.push({ gx, gz, tile: grid[id] });
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = gx + dx, nz = gz + dz, ni = idxOf(nx, nz);
      if (nx >= 1 && nz >= 1 && nx < size - 1 && nz < size - 1 && !vis[ni] && isWalkable(grid[ni])) { vis[ni] = 1; q.push(ni); }
    }
  }
  const liveRatio = cfg.flood.liveRatio * (cfg.haunting.id === 'live_flood' ? 2 : 1);
  const glassRatio = cfg.haunting.id === 'glass_floors' ? .36 : .09, liveTiles = [], glassTiles = [];
  for (const c of reachable) {
    if (hypot(c.gx - spawnTile.gx, c.gz - spawnTile.gz) < 2.5 || hypot(c.gx - liftTile.gx, c.gz - liftTile.gz) < 2.2) continue;
    const id = idxOf(c.gx, c.gz);
    if (grid[id] === TILE.WATER && rng() < liveRatio) { grid[id] = TILE.LIVE_FLOOD; liveTiles.push({ ...c, ...tileCenter(c.gx, c.gz), phase: rng() * PI * 2 }); }
    else if (grid[id] === TILE.WALKWAY && rng() < glassRatio) { grid[id] = TILE.GLASS; glassTiles.push({ ...c, ...tileCenter(c.gx, c.gz) }); }
  }
  const used = [spawnTile, liftTile];
  const pickFar = (minD, preferWall = false) => {
    let best = null, bestSc = -1;
    for (const c of reachable) {
      const t = grid[idxOf(c.gx, c.gz)]; if (t === TILE.LIVE_FLOOD || t === TILE.LIFT) continue;
      let near = Infinity; for (const u of used) near = min(near, hypot(c.gx - u.gx, c.gz - u.gz));
      if (near < minD) continue;
      const bonus = preferWall && [grid[idxOf(c.gx, c.gz - 1)], grid[idxOf(c.gx, c.gz + 1)], grid[idxOf(c.gx - 1, c.gz)], grid[idxOf(c.gx + 1, c.gz)]].some((v) => !isWalkable(v)) ? 2 : 0;
      const sc = near + bonus + rng() * 2.4; if (sc > bestSc) { bestSc = sc; best = c; }
    }
    best ||= reachable[floor(rng() * reachable.length)]; used.push(best); return best;
  };
  const breakers = Array.from({ length: cfg.wing.breakers }, (_, i) => { const c = pickFar(3.2, true); return { id: `breaker_${i + 1}`, index: i + 1, code: String(10 + floor(rng() * 89)), gx: c.gx, gz: c.gz, ...tileCenter(c.gx, c.gz), restored: false, poolId: null }; });
  const emergencies = Array.from({ length: size >= 21 ? 4 : 3 }, (_, i) => { const c = pickFar(3.4); return { id: `emergency_${i + 1}`, gx: c.gx, gz: c.gz, ...tileCenter(c.gx, c.gz), lit: cfg.haunting.id !== 'blackout', poolId: null }; });
  const moths = Array.from({ length: cfg.wing.moths }, (_, i) => { const c = pickFar(2.2), p = tileCenter(c.gx, c.gz); return { id: `moth_${i + 1}`, x: p.x + (rng() - .5) * .6, y: 1.25 + rng() * .5, z: p.z + (rng() - .5) * .6, collected: false, phase: rng() * PI * 2 }; });
  const valves = Array.from({ length: 2 }, (_, i) => { const vc = pickFar(3, true); return { id: `valve_${i + 1}`, gx: vc.gx, gz: vc.gz, ...tileCenter(vc.gx, vc.gz), cooldown: 0 }; });
  const propKinds = ['locker', 'bench', 'bucket', 'tiles', 'shoe', 'sign', 'clock', 'duckboard'], props = [];
  for (const c of reachable) {
    if (grid[idxOf(c.gx, c.gz)] !== TILE.WALKWAY || (c.gx === spawnTile.gx && c.gz === spawnTile.gz) || (c.gx === liftTile.gx && c.gz === liftTile.gz) || (c.gx * 7 + c.gz * 13) % 5 !== 0) continue;
    const p = tileCenter(c.gx, c.gz);
    const wallAdj = !isWalkable(grid[idxOf(c.gx - 1, c.gz)]) || !isWalkable(grid[idxOf(c.gx + 1, c.gz)]) || !isWalkable(grid[idxOf(c.gx, c.gz - 1)]) || !isWalkable(grid[idxOf(c.gx, c.gz + 1)]);
    let kind = propKinds[props.length % propKinds.length];
    if ((kind === 'clock' || kind === 'sign') && !wallAdj) kind = 'bench';
    let ry = PI, ox = 0, oz = 1.05;
    if (!isWalkable(grid[idxOf(c.gx - 1, c.gz)])) { ry = PI * .5; ox = -1.05; oz = 0; }
    else if (!isWalkable(grid[idxOf(c.gx + 1, c.gz)])) { ry = -PI * .5; ox = 1.05; oz = 0; }
    else if (!isWalkable(grid[idxOf(c.gx, c.gz - 1)])) { ry = 0; oz = -1.05; }
    props.push({ kind, x: p.x + ox, z: p.z + oz, ry });
  }
  const keeperCell = pickFar(5.5), keeperSpawn = { gx: keeperCell.gx, gz: keeperCell.gz, ...tileCenter(keeperCell.gx, keeperCell.gz), yaw: PI };
  const playerSpawn = { ...tileCenter(spawnTile.gx, spawnTile.gz), yaw: 0 }, liftPos = tileCenter(liftTile.gx, liftTile.gz);
  const worldToGrid = (x, z) => ({ gx: round(x / TILE_SIZE + mid), gz: round(z / TILE_SIZE + mid) });
  const getTile = (gx, gz) => (gx < 0 || gz < 0 || gx >= size || gz >= size) ? TILE.WALL : grid[idxOf(gx, gz)];
  const isWallAt = (x, z) => !isWalkable(getTile(round(x / TILE_SIZE + mid), round(z / TILE_SIZE + mid)));
  const resolveCircle = (x, z, radius = .42) => {
    let rx = x, rz = z; const { gx, gz } = worldToGrid(rx, rz);
    for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
      const cx = gx + dx, cz = gz + dz, t = getTile(cx, cz); if (isWalkable(t)) continue;
      const half = t === TILE.PILLAR ? TILE_SIZE * .34 : TILE_SIZE * .5, c = tileCenter(cx, cz);
      const ox = rx - max(c.x - half, min(rx, c.x + half)), oz = rz - max(c.z - half, min(rz, c.z + half)), dSq = ox * ox + oz * oz;
      if (dSq < radius * radius) { const d = sqrt(dSq) || .0001; rx += (ox / d) * (radius - d); rz += (oz / d) * (radius - d); }
    }
    return { x: rx, z: rz };
  };
  const castLampRay = (ox, oy, oz, dx, dy, dz, maxDist = 20) => {
    const step = .22, wy = cfg.flood.depth;
    for (let dist = step; dist <= maxDist; dist += step) {
      const px = ox + dx * dist, py = oy + dy * dist, pz = oz + dz * dist;
      if (py <= wy + .05) return { x: px, y: wy + .06, z: pz, dist, hitSurface: 'water', nx: 0, ny: 1, nz: 0 };
      if (py >= WALL_HEIGHT - .1) return { x: px, y: WALL_HEIGHT - .12, z: pz, dist, hitSurface: 'ceiling', nx: 0, ny: -1, nz: 0 };
      if (isWallAt(px, pz)) { const bx = ox + dx * (dist - step), bz = oz + dz * (dist - step); return { x: bx, y: py, z: bz, dist: dist - step, hitSurface: 'wall', nx: isWallAt(px, bz) ? -sign(dx) : 0, ny: 0, nz: isWallAt(bx, pz) ? -sign(dz) : 0 }; }
    }
    return { x: ox + dx * maxDist, y: max(wy + .1, oy + dy * maxDist), z: oz + dz * maxDist, dist: maxDist, hitSurface: 'air', nx: -dx, ny: 0, nz: -dz };
  };
  const hasLineOfSight = (x1, z1, x2, z2) => {
    const steps = ceil(hypot(x2 - x1, z2 - z1) / .45);
    for (let i = 1; i < steps; i++) if (isWallAt(x1 + (x2 - x1) * (i / steps), z1 + (z2 - z1) * (i / steps))) return false;
    return true;
  };
  const findPath = (sx, sz, tx, tz) => {
    const s = worldToGrid(sx, sz), g = worldToGrid(tx, tz); if (s.gx === g.gx && s.gz === g.gz) return [{ x: tx, z: tz }];
    const cl = (v) => max(0, min(size - 1, v)), start = idxOf(cl(s.gx), cl(s.gz)), goal = idxOf(cl(g.gx), cl(g.gz));
    const prev = new Int32Array(size * size).fill(-1), seen = new Uint8Array(size * size), bfs = [start]; seen[start] = 1;
    let found = false;
    for (let h = 0; h < bfs.length; h++) {
      const cur = bfs[h]; if (cur === goal) { found = true; break; }
      const cx = cur % size, cz = floor(cur / size);
      for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = cx + dx, nz = cz + dz, ni = idxOf(nx, nz);
        if (nx >= 1 && nz >= 1 && nx < size - 1 && nz < size - 1 && !seen[ni] && isWalkable(grid[ni])) { seen[ni] = 1; prev[ni] = cur; bfs.push(ni); }
      }
    }
    if (!found) return [{ x: tx, z: tz }];
    const out = []; for (let cur = goal; cur !== -1 && cur !== start; cur = prev[cur]) out.push(tileCenter(cur % size, floor(cur / size)));
    out.reverse(); if (out.length) out[out.length - 1] = { x: tx, z: tz }; return out;
  };
  let patrolCursor = 0;
  const pickPatrolPoint = (fx, fz) => {
    for (let i = 0; i < 10; i++) { patrolCursor = (patrolCursor + 7) % reachable.length; const p = tileCenter(reachable[patrolCursor].gx, reachable[patrolCursor].gz); if (hypot(p.x - fx, p.z - fz) > 6) return { ...p, seedOffset: (patrolCursor % 5) / 5 }; }
    return { ...tileCenter(reachable[0].gx, reachable[0].gz), seedOffset: .2 };
  };
  return { size, mid, grid, waterY: cfg.flood.depth, playerSpawn, keeperSpawn, lift: { gx: liftTile.gx, gz: liftTile.gz, ...liftPos, unlocked: false, doorClosed: 0, poolId: null }, breakers, emergencies, moths, valves, liveTiles, glassTiles, props, tileCenter, worldToGrid, getTile, isWallAt, resolveCircle, castLampRay, hasLineOfSight, findPath, pickPatrolPoint };
}
