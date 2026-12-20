// shot-director.js — Deterministic ?shot=1..4 & ?seed= real-engine staging for the four pillars.
import { POOL_KINDS, updateLampPool } from './light-pools.js';
import { POOLKEEPER_STATES } from './poolkeeper-ai.js';
import { TILE } from './vesper-baths.js';

export function parseShotQuery() {
  if (typeof window === 'undefined') return { shot: null, seedSalt: 0 };
  const q = new URLSearchParams(window.location.search), raw = (q.get('shot') || '').trim().toLowerCase();
  const map = { '1': '1', cover: '1', start: '1', '2': '2', play: '2', gameplay: '2', '3': '3', ledger: '3', '4': '4', escape: '4', end: '4', death: 'death' };
  return { shot: map[raw] || null, seedSalt: Number(q.get('seed')) || 0 };
}

export function stagePillarShot(shotId, game) {
  const { store } = game;
  const setG = (b, pts, t) => pts.forEach(([gx, gz]) => { b.grid[gz * b.size + gx] = t; });
  const mkProps = (rows) => rows.map(([kind, x, z, ry]) => ({ kind, x, z, ry }));

  if (shotId === '1') {
    store.selected = { wing: 0, haunting: 1, lens: 5, flood: 2, temperament: 0 };
    game.setupNight(store.selected, 1);
    const { player, keeper, baths, registry } = game.state, mid = baths.mid;
    setG(baths, [[mid + 2, mid - 1], [mid + 2, mid]], TILE.WALL);
    setG(baths, [[mid - 1, mid - 2], [mid + 2, mid - 2], [mid - 2, mid + 1], [mid + 2, mid + 1]], TILE.PILLAR);
    for (let z = mid - 1; z <= mid + 3; z++) for (let x = mid - 1; x <= mid + 1; x++) baths.grid[z * baths.size + x] = TILE.WATER;
    setG(baths, [[mid - 1, mid + 1], [mid + 1, mid + 2]], TILE.WALKWAY);
    baths.liveTiles = [];
    if (baths.emergencies[0]) { const e = baths.tileCenter(mid - 2, mid - 3); Object.assign(baths.emergencies[0], { x: e.x + 1, z: e.z, lit: true }); }

    const w = baths.tileCenter(mid + 2, mid - 1), cam = baths.tileCenter(mid, mid + 2), lc = baths.tileCenter(mid - 1, mid + 1), rc = baths.tileCenter(mid + 1, mid + 2);
    const poolX = w.x - 1.42, poolY = 1.72, poolZ = w.z + 0.55;
    baths.props = [...(baths.props || []), ...mkProps([
      ['locker', lc.x - 0.85, lc.z - 0.85, Math.PI * 0.44], ['bench', lc.x + 0.05, lc.z + 0.25, 0.3], ['shoe', lc.x + 0.82, lc.z + 0.72, 0.75],
      ['bucket', rc.x + 0.4, rc.z - 0.9, -0.4], ['tiles', rc.x - 0.25, rc.z - 0.45, 0.3], ['duckboard', cam.x + 0.35, cam.z - 1.7, 0.4],
      ['sign', w.x - 1.44, w.z + 2.25, -Math.PI * 0.5], ['clock', w.x - 1.44, w.z + 2.25, -Math.PI * 0.5],
    ])];
    game.renderer.loadWing(baths, game.state.nightConfig);

    Object.assign(player, { x: cam.x - 0.52, y: 1.65, z: cam.z + 1.25, yaw: -0.36, pitch: -0.02, lampOn: true, battery: 88, sanity: 86, flares: 3 });
    player.lampHit = { x: poolX, y: poolY, z: poolZ, dist: 7.7, hitSurface: 'wall', nx: -1, ny: 0, nz: 0 };
    updateLampPool(registry, player.lampHit, 2.0, 4.3, 0xffc662, true);
    const kx = poolX - 1.72, kz = poolZ + 0.96;
    Object.assign(keeper, { x: kx, z: kz, yaw: Math.atan2(poolX - kx, poolZ - kz), state: POOLKEEPER_STATES.STALK_POOL, targetPoolKind: POOL_KINDS.LAMP_SPOT, honestState: 'IT IS WATCHING YOUR POOL', reachAmount: 1, headTilt: 0.14 });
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
    baths.props = [...(baths.props || []), ...mkProps([
      ['sign', rw.x - 0.12, rw.z + 1.44, 0], ['clock', rw.x - 0.12, rw.z + 1.44, 0], ['bucket', ls.x + 0.05, ls.z + 0.45, 0.4],
      ['shoe', ls.x + 0.72, ls.z + 0.78, -0.5], ['tiles', ls.x + 0.48, ls.z + 0.12, 0.2], ['duckboard', live.x + 0.9, live.z + 1.35, 0.35],
      ['bench', arch.x - 0.42, arch.z - 2.2, 0.1], ['locker', arch.x + 1.05, arch.z - 2.6, -Math.PI * 0.5],
    ])];
    game.renderer.loadWing(baths, game.state.nightConfig);

    const cam = baths.tileCenter(mid, mid + 1);
    Object.assign(player, { x: cam.x - 0.14, y: 1.64, z: cam.z + 0.56, yaw: -0.14, pitch: -0.05, lampOn: true, battery: 61, sanity: 68, composure: 80, flares: 2, promptText: 'AIM THE POOL PAST IT — THEN WALK DARK' });
    Object.assign(player.stats, { breakersRestored: 2, mothsCollected: 3, poolsUsedAsBait: 5 });
    const poolX = arch.x + 1.38, poolY = 1.72, poolZ = arch.z - 0.05;
    player.lampHit = { x: poolX, y: poolY, z: poolZ, dist: 8.8, hitSurface: 'wall', nx: -1, ny: 0, nz: 0 };
    updateLampPool(registry, player.lampHit, 1.95, 3.7, 0xffc460, true);
    const kx = arch.x - 0.62, kz = arch.z + 0.42;
    Object.assign(keeper, { x: kx, z: kz, yaw: Math.atan2(poolX - kx, poolZ - kz), state: POOLKEEPER_STATES.STALK_POOL, targetPoolKind: POOL_KINDS.LAMP_SPOT, honestState: 'IT IS WATCHING YOUR POOL', honestLevel: 'watch', reachAmount: 0.98, headTilt: 0.14 });
    game.setMode('play'); game.state.escapeStage = null; game.ui.updateHud(player, keeper, game.state.nightConfig, false);
    return;
  }

  if (shotId === '3') {
    store.selected = { wing: 2, haunting: 4, lens: 2, flood: 2, temperament: 1 };
    Object.assign(store, { mothsBank: 14, ownedUpgrades: ['muffled_crank', 'steadier_hand'], equippedUpgrades: ['muffled_crank'] });
    store.stampsByNight['0'] = ['escape', 'untouched']; store.stampsByNight[String(game.computeSelectedIndex())] = ['escape', 'allMoths'];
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
    const { player, keeper, baths } = game.state, { x: lx, z: lz } = baths.lift;
    baths.lift.unlocked = true; player.escaped = true;
    Object.assign(player.stats, { elapsedSec: 264, breakersRestored: player.stats.breakersTotal, mothsCollected: player.stats.mothsTotal, closestApproachM: 1.6, poolsUsedAsBait: 7, flaresThrown: 2, cranksUsed: 4, damageTaken: 0 });
    Object.assign(keeper, { x: lx + 0.28, z: lz + 1.88, yaw: Math.PI - 0.58, reachAmount: 0.88, headTilt: 0.16 });
    game.state.escapeStage = { camX: lx - 0.68, camY: 1.62, camZ: lz - 1.38, yaw: Math.PI - 0.22, pitch: 0.02, doorClosed: 0.64, handInGap: true };
    game.setMode('escape'); game.ui.renderEscape(player, game.state.nightConfig, ['escape', 'untouched', 'allMoths']);
    return;
  }

  if (shotId === 'death') {
    store.selected = { wing: 0, haunting: 0, lens: 5, flood: 1, temperament: 1 };
    game.setupNight(store.selected, 1);
    const { player } = game.state;
    Object.assign(player, { dead: true, composure: 0, causeOfDeath: 'TAKEN IN THE LIGHT' });
    Object.assign(player.stats, { elapsedSec: 148, breakersRestored: 2, mothsCollected: 2, closestApproachM: 0.8, poolsUsedAsBait: 4 });
    game.setMode('death'); game.ui.renderDeath(player, game.state.nightConfig);
  }
}
