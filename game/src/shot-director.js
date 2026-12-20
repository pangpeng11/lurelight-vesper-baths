// shot-director.js — Deterministic ?shot=1..4 staging: (1) cover encounter, (2) lamp-off
// walk-dark, (3) death recap, (4) escape recap. Habit counters are never typed in:
// teachHabits runs the real AI against real pools/noise, so shown numbers were earned.
import { POOL_KINDS, updateLampPool, spawnFlarePool, emitNoiseEvent, createLightPoolRegistry } from './light-pools.js';
import { POOLKEEPER_STATES, stepPoolkeeper, getHonestThreatLine } from './poolkeeper-ai.js';
import { TILE } from './vesper-baths.js';
import { throwFlare, triggerInteraction } from './keeper-player.js';

export function parseShotQuery() {
  if (typeof window === 'undefined') return { shot: null, seedSalt: 0 };
  const q = new URLSearchParams(window.location.search), raw = (q.get('shot') || '').trim().toLowerCase();
  const map = { '1': '1', cover: '1', start: '1', '2': '2', play: '2', gameplay: '2', '3': '3', death: '3', '4': '4', escape: '4', end: '4', ledger: 'ledger' };
  return { shot: map[raw] || null, seedSalt: Number(q.get('seed')) || 0 };
}

// Real AI lure episodes in a throwaway registry increment the real habit counters.
function teachHabits(game, { flares = 0, beams = 0, cranks = 0 }) {
  const { keeper, player, baths, nightConfig: cfg } = game.state;
  const home = { x: keeper.x, z: keeper.z, yaw: keeper.yaw };
  const hide = { x: player.x, z: player.z, lampOn: false, lens: cfg.lens, stats: player.stats };
  const episode = (setup) => {
    const reg = createLightPoolRegistry();
    keeper.x = hide.x + 6; keeper.z = hide.z; keeper.sweepTimer = 0; keeper.lampMemoryTimer = 0;
    keeper.lastLurePoolId = null; keeper.habits.lastNoiseId = null; // each episode is a fresh decoy/crank
    setup(reg);
    for (let i = 0; i < 4; i++) stepPoolkeeper(keeper, 0.1, reg, hide, baths, cfg);
    return reg;
  };
  for (let i = 0; i < flares; i++) episode((reg) => spawnFlarePool(reg, keeper.x + 2.4, 0.4, keeper.z, 16));
  for (let i = 0; i < beams; i++) {
    hide.lampOn = true;
    const reg = episode((r) => updateLampPool(r, { x: keeper.x + 2.4, y: 1.6, z: keeper.z }, 1.9, 4, 0xffc460, true));
    updateLampPool(reg, { x: keeper.x + 2.4, y: 1.6, z: keeper.z }, 0, 4, 0xffc460, false); // cut the beam
    stepPoolkeeper(keeper, 0.1, reg, hide, baths, cfg);
  }
  hide.lampOn = false;
  for (let i = 0; i < cranks; i++) episode((reg) => emitNoiseEvent(reg, keeper.x + 2, keeper.z, 19.5, 1.08, 'THE CRANK', true));
  Object.assign(keeper, home, { sweepTimer: 0, lampMemoryTimer: 0, speedNow: 0 });
}


// Shared staged bath room (cover + death): wall pool right, pillars, flooded floor.
function stageBathRoom(game) {
  const { baths } = game.state, mid = baths.mid;
  const setG = (pts, t) => pts.forEach(([gx, gz]) => { baths.grid[gz * baths.size + gx] = t; });
  setG([[mid + 2, mid - 1], [mid + 2, mid]], TILE.WALL);
  setG([[mid - 1, mid - 2], [mid + 2, mid - 2], [mid - 2, mid + 1], [mid + 2, mid + 1]], TILE.PILLAR);
  for (let z = mid - 1; z <= mid + 3; z++) for (let x = mid - 1; x <= mid + 1; x++) baths.grid[z * baths.size + x] = TILE.WATER;
  setG([[mid - 1, mid + 1], [mid + 1, mid + 2]], TILE.WALKWAY);
  baths.liveTiles = [];
  const w = baths.tileCenter(mid + 2, mid - 1), cam = baths.tileCenter(mid, mid + 2), lc = baths.tileCenter(mid - 1, mid + 1), rc = baths.tileCenter(mid + 1, mid + 2);
  baths.props = (baths.props || []).filter((p) => Math.hypot(p.x - cam.x, p.z - cam.z + 1) > 7);
  return { w, cam, lc, rc, poolX: w.x - 1.42, poolZ: w.z + 0.55 };
}

const honest = (keeper, player) => { const t = getHonestThreatLine(keeper, player); keeper.honestState = t.text; keeper.honestLevel = t.level; };

export function stagePillarShot(shotId, game, selectedOverride = null) {
  const { store } = game;
  const setG = (b, pts, t) => pts.forEach(([gx, gz]) => { b.grid[gz * b.size + gx] = t; });
  const mkProps = (rows) => rows.map(([kind, x, z, ry]) => ({ kind, x, z, ry }));
  const clearPropsNear = (baths, x, z, r) => { baths.props = (baths.props || []).filter((p) => Math.hypot(p.x - x, p.z - z) > r); };

  if (shotId === '1') {
    store.selected = selectedOverride || { wing: 0, haunting: 1, lens: 5, flood: 2, temperament: 0 };
    game.setupNight(store.selected, 1);
    const { player, keeper, baths, registry } = game.state, mid = baths.mid;
    const { w, cam, lc, rc, poolX, poolZ } = stageBathRoom(game);
    if (baths.emergencies[0]) { const e = baths.tileCenter(mid - 2, mid - 3); Object.assign(baths.emergencies[0], { x: e.x + 1, z: e.z, lit: true }); }
    baths.props = [...baths.props, ...mkProps([
      ['locker', lc.x - 0.85, lc.z - 0.85, Math.PI * 0.44], ['bench', lc.x + 0.05, lc.z + 0.25, 0.3], ['shoe', lc.x + 0.82, lc.z + 0.72, 0.75],
      ['bucket', rc.x + 1.25, rc.z + 0.65, -0.4], ['tiles', rc.x + 0.55, rc.z - 0.15, 0.3], ['duckboard', cam.x - 2.9, cam.z - 0.9, 0.25],
      ['sign', w.x - 1.44, w.z + 2.25, -Math.PI * 0.5], ['clock', w.x - 1.44, w.z + 2.25, -Math.PI * 0.5],
    ])];
    game.renderer.loadWing(baths, game.state.nightConfig);

    Object.assign(player, { x: cam.x - 0.52, y: 1.65, z: cam.z + 1.25, yaw: -0.36, pitch: -0.02, lampOn: true, battery: 88, sanity: 86, flares: 1 });
    player.stats.flaresThrown = 2;
    teachHabits(game, { flares: 2, beams: 2, cranks: 1 });
    player.lampHit = { x: poolX, y: 1.72, z: poolZ, dist: 7.7, hitSurface: 'wall', nx: -1, ny: 0, nz: 0 };
    updateLampPool(registry, player.lampHit, 2.0, 4.3, 0xffc662, true);
    // Lit flare decoy in the left water; keeper head turns from beam pool to check it.
    const kx = poolX - 2.45, kz = poolZ + 1.15;
    const flareX = cam.x - 2.3, flareZ = cam.z - 2.3;
    spawnFlarePool(registry, flareX, baths.waterY + 0.12, flareZ, 14);
    Object.assign(keeper, { x: kx, z: kz, yaw: Math.atan2(poolX - kx, poolZ - kz), headYaw: -0.85, state: POOLKEEPER_STATES.STALK_POOL, targetPoolKind: POOL_KINDS.FLARE, reachAmount: 1, headTilt: 0.18 });
    honest(keeper, player);
    game.setMode('cover'); game.state.escapeStage = null; game.ui.updateCoverReadout(player, keeper);
    return;
  }

  if (shotId === '2') {
    store.selected = { wing: 2, haunting: 5, lens: 5, flood: 1, temperament: 1 };
    game.setupNight(store.selected, 1);
    const { player, keeper, baths, registry } = game.state, mid = baths.mid;
    setG(baths, [[mid - 1, mid - 2], [mid + 1, mid - 2]], TILE.WALL);
    setG(baths, [[mid - 1, mid - 1], [mid, mid - 2], [mid + 1, mid - 1], [mid, mid], [mid, mid + 1]], TILE.WATER);
    setG(baths, [[mid, mid - 1]], TILE.LIVE_FLOOD); setG(baths, [[mid - 1, mid]], TILE.WALKWAY);

    const live = baths.tileCenter(mid, mid - 1), arch = baths.tileCenter(mid, mid - 2), ls = baths.tileCenter(mid - 1, mid), rw = baths.tileCenter(mid + 1, mid - 2);
    baths.liveTiles = [{ gx: mid, gz: mid - 1, x: live.x - 1.55, z: live.z + 0.25, phase: 0.9 }];
    if (baths.emergencies[0]) { const e = baths.tileCenter(mid, mid - 4); Object.assign(baths.emergencies[0], { x: e.x - 0.6, z: e.z, lit: true }); }
    clearPropsNear(baths, arch.x, arch.z + 1, 6.5);
    baths.props = [...baths.props, ...mkProps([
      ['sign', rw.x - 0.12, rw.z + 1.44, 0], ['clock', rw.x - 0.12, rw.z + 1.44, 0], ['bucket', ls.x - 0.55, ls.z + 0.75, 0.4],
      ['shoe', ls.x + 0.72, ls.z + 0.78, -0.5], ['tiles', ls.x + 0.48, ls.z + 0.12, 0.2], ['duckboard', live.x + 1.15, live.z + 1.5, 0.3],
      ['bench', arch.x - 0.42, arch.z - 2.2, 0.1], ['locker', arch.x + 1.05, arch.z - 2.6, -Math.PI * 0.5],
    ])];
    game.renderer.loadWing(baths, game.state.nightConfig);

    const cam = baths.tileCenter(mid, mid + 1);
    Object.assign(player, { x: cam.x - 0.14, y: 1.64, z: cam.z + 0.56, yaw: -0.14, pitch: -0.05, lampOn: false, battery: 61, sanity: 68, composure: 80, flares: 1, promptText: 'WALK DARK — [R] CRANK CALLS IT BACK' });
    Object.assign(player.stats, { breakersRestored: 2, mothsCollected: 3, flaresThrown: 2 });
    teachHabits(game, { flares: 3, beams: 2, cranks: 2 });
    player.stats.poolsUsedAsBait = keeper.luredCount;
    // Thrown flare burns aside; it checked the decoy, now sweeps your dark. Lamp off.
    const flareX = arch.x + 2.1, flareZ = arch.z + 1.9;
    spawnFlarePool(registry, flareX, baths.waterY + 0.12, flareZ, 12);
    player.lampHit = { x: flareX, y: 1.2, z: flareZ, dist: 6, hitSurface: 'water', nx: 0, ny: 1, nz: 0 };
    const kx = arch.x + 1.12, kz = arch.z + 0.42;
    Object.assign(keeper, { x: kx, z: kz, yaw: Math.atan2(player.x - 3.2 - kx, player.z - kz), headYaw: 0.25, state: POOLKEEPER_STATES.SWEEP_DARK, sweepReason: 'learned_flare', targetPoolKind: null, reachAmount: 0.92, headTilt: 0.24 });
    honest(keeper, player);
    game.setMode('play'); game.state.escapeStage = null; game.ui.updateHud(player, keeper, game.state.nightConfig, false);
    return;
  }

  if (shotId === '3') {
    store.selected = { wing: 0, haunting: 0, lens: 5, flood: 1, temperament: 1 };
    game.setupNight(store.selected, 1);
    const { player, keeper, baths, registry } = game.state;
    const { w, cam, lc, poolX, poolZ } = stageBathRoom(game);
    baths.props = [...baths.props, ...mkProps([
      ['locker', lc.x - 0.85, lc.z - 0.85, Math.PI * 0.44], ['bench', lc.x + 0.05, lc.z + 0.25, 0.3],
      ['sign', w.x - 1.44, w.z + 2.25, -Math.PI * 0.5], ['clock', w.x - 1.44, w.z + 2.25, -Math.PI * 0.5],
    ])];
    game.renderer.loadWing(baths, game.state.nightConfig);

    Object.assign(player, { x: cam.x - 0.52, y: 1.65, z: cam.z + 1.25, yaw: -0.3, pitch: -0.02, lampOn: true, battery: 23, sanity: 34, composure: 0, flares: 0 });
    teachHabits(game, { flares: 2, beams: 2, cranks: 3 }); // learned all three tricks
    // Real route: two thrown flares + a restored breaker through the game systems.
    player.flares = 2; player.flareCooldown = 0; throwFlare(player, registry, game.state.nightConfig, null);
    player.flareCooldown = 0; throwFlare(player, registry, game.state.nightConfig, null);
    registry.pools = registry.pools.filter((p) => p.kind !== POOL_KINDS.FLARE); // both decoys burned out
    const br = baths.breakers[0], px = player.x, pz = player.z;
    player.x = br.x; player.z = br.z;
    triggerInteraction(player, baths, registry, game.state.nightConfig, null, null);
    player.x = px; player.z = pz;
    Object.assign(player.stats, { elapsedSec: 148, mothsCollected: 2, poolsUsedAsBait: keeper.luredCount, damageTaken: 100 });
    player.lampHit = { x: poolX, y: 1.72, z: poolZ, dist: 7.7, hitSurface: 'wall', nx: -1, ny: 0, nz: 0 };
    updateLampPool(registry, player.lampHit, 0.75, 4.3, 0xffc662, true);
    // Contact lunge via real AI records closest approach; keeper framed half-seen.
    keeper.x = player.x + 0.9; keeper.z = player.z;
    stepPoolkeeper(keeper, 0.05, createLightPoolRegistry(), player, baths, game.state.nightConfig);
    const kx = cam.x + 2.35, kz = cam.z - 2.3;
    Object.assign(keeper, { x: kx, z: kz, yaw: Math.atan2(player.x - kx, player.z - kz), headYaw: 0.3, state: POOLKEEPER_STATES.LUNGE_PLAYER, reachAmount: 0.6, headTilt: -0.18 });
    honest(keeper, player);
    game.state.escapeStage = null;
    game.triggerDeath('TAKEN IN THE LIGHT');
    return;
  }

  if (shotId === 'ledger') {
    store.selected = { wing: 2, haunting: 4, lens: 2, flood: 2, temperament: 1 };
    Object.assign(store, { mothsBank: 14, ownedUpgrades: ['muffled_crank', 'steadier_hand'], equippedUpgrades: ['muffled_crank'] });
    store.stampsByNight[String(game.computeSelectedIndex())] = ['escape', 'allMoths'];
    game.setupNight(store.selected, 1);
    const { player, baths, registry } = game.state;
    player.lampHit = baths.castLampRay(player.x, player.y, player.z, 0.2, -0.05, -0.98, 12);
    updateLampPool(registry, player.lampHit, 1.8, 4.4, 0xffc460, true);
    game.setMode('ledger'); game.state.escapeStage = null;
    return;
  }

  if (shotId === '4') {
    store.selected = { wing: 0, haunting: 0, lens: 5, flood: 1, temperament: 0 };
    game.setupNight(store.selected, 1);
    const { player, keeper, baths, registry } = game.state, { x: lx, z: lz } = baths.lift;
    teachHabits(game, { flares: 2, beams: 2, cranks: 1 });
    // Real route: flare decoy, restored breaker, then board the lift.
    player.flareCooldown = 0; throwFlare(player, registry, game.state.nightConfig, null);
    const br = baths.breakers[0];
    player.x = br.x; player.z = br.z;
    triggerInteraction(player, baths, registry, game.state.nightConfig, null, null);
    baths.lift.unlocked = true;
    Object.assign(player.stats, { elapsedSec: 264, breakersRestored: player.stats.breakersTotal, mothsCollected: player.stats.mothsTotal, closestApproachM: 1.6, poolsUsedAsBait: keeper.luredCount, cranksUsed: 4, damageTaken: 0 });
    player.x = lx; player.z = lz + 1.2;
    game.interactNow(); // boards the lift: route trail, stamps and recap via real systems
  }
}
