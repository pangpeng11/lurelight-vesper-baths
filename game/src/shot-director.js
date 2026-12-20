// shot-director.js — Deterministic ?shot=1..4 & ?seed= real-engine staging for the four pillars.
// Configures genuine live state (world, light pools, Poolkeeper pose, camera & UI) for each capture.

import { POOL_KINDS, updateLampPool, spawnFlarePool } from './light-pools.js';
import { POOLKEEPER_STATES } from './poolkeeper-ai.js';
import { TILE } from './vesper-baths.js';

export function parseShotQuery() {
  if (typeof window === 'undefined') return { shot: null, seedSalt: 0 };
  const q = new URLSearchParams(window.location.search);
  const raw = (q.get('shot') || '').trim().toLowerCase();
  const map = { '1': '1', cover: '1', start: '1', '2': '2', play: '2', gameplay: '2', '3': '3', ledger: '3', '4': '4', escape: '4', end: '4', death: 'death' };
  return { shot: map[raw] || null, seedSalt: Number(q.get('seed')) || 0 };
}

export function stagePillarShot(shotId, game) {
  const { store } = game;

  if (shotId === '1') {
    store.selected = { wing: 0, haunting: 1, lens: 5, flood: 2, temperament: 0 };
    game.setupNight(store.selected, 1);
    const { player, keeper, baths, registry } = game.state, mid = baths.mid;
    baths.grid[(mid - 1) * baths.size + mid + 2] = baths.grid[mid * baths.size + mid + 2] = TILE.WALL;
    for (const [gx, gz] of [[mid - 1, mid - 2], [mid + 2, mid - 2], [mid - 2, mid + 1], [mid + 2, mid + 1]]) baths.grid[gz * baths.size + gx] = TILE.PILLAR;
    for (let z = mid - 1; z <= mid + 3; z++) for (let x = mid - 1; x <= mid + 1; x++) baths.grid[z * baths.size + x] = TILE.WATER;
    baths.liveTiles = [];
    if (baths.emergencies[0]) { const e = baths.tileCenter(mid - 2, mid - 3); Object.assign(baths.emergencies[0], { x: e.x + 1.0, z: e.z, lit: true }); }
    game.renderer.loadWing(baths, game.state.nightConfig);

    const w = baths.tileCenter(mid + 2, mid - 1), cam = baths.tileCenter(mid, mid + 2);
    const poolX = w.x - 1.42, poolY = 1.78, poolZ = w.z + 0.65;
    Object.assign(player, { x: cam.x - 0.55, y: 1.65, z: cam.z + 1.35, yaw: -0.38, pitch: -0.01, lampOn: true, battery: 88, sanity: 86 });
    player.lampHit = { x: poolX, y: poolY, z: poolZ, dist: 7.9, hitSurface: 'wall', nx: -1, ny: 0, nz: 0 };
    updateLampPool(registry, player.lampHit, 2.05, 4.4, 0xffc662, true);
    Object.assign(keeper, { x: poolX - 1.48, z: poolZ + 0.85, yaw: Math.atan2(1.48, -0.85) - 0.44, state: POOLKEEPER_STATES.STALK_POOL, targetPoolKind: POOL_KINDS.LAMP_SPOT, reachAmount: 1.0, headTilt: 0.16 });
    game.setMode('cover');
    game.state.escapeStage = null;
    return;
  }

  if (shotId === '2') {
    store.selected = { wing: 2, haunting: 5, lens: 5, flood: 1, temperament: 1 };
    game.setupNight(store.selected, 1);
    const { player, keeper, baths, registry } = game.state, mid = baths.mid;
    baths.grid[(mid - 2) * baths.size + mid - 1] = baths.grid[(mid - 2) * baths.size + mid + 1] = TILE.WALL;
    baths.grid[(mid - 1) * baths.size + mid - 1] = TILE.WALKWAY;
    baths.grid[(mid - 1) * baths.size + mid] = TILE.LIVE_FLOOD;
    for (const [gx, gz] of [[mid, mid - 2], [mid + 1, mid - 1], [mid, mid], [mid, mid + 1]]) baths.grid[gz * baths.size + gx] = TILE.WATER;

    const live = baths.tileCenter(mid, mid - 1);
    baths.liveTiles = [{ gx: mid, gz: mid - 1, x: live.x - 1.52, z: live.z + 1.55, phase: 0.9 }];
    if (baths.emergencies[0]) { const e = baths.tileCenter(mid, mid - 4); Object.assign(baths.emergencies[0], { x: e.x - 0.7, z: e.z, lit: true }); }
    game.renderer.loadWing(baths, game.state.nightConfig);

    const cam = baths.tileCenter(mid, mid + 1), arch = baths.tileCenter(mid, mid - 2);
    Object.assign(player, { x: cam.x - 0.1, y: 1.64, z: cam.z + 0.55, yaw: -0.14, pitch: -0.05, lampOn: true, battery: 61, sanity: 68, composure: 80, flares: 2, promptText: 'AIM THE POOL PAST IT — THEN WALK DARK' });
    Object.assign(player.stats, { breakersRestored: 2, mothsCollected: 3, poolsUsedAsBait: 5 });
    const poolX = arch.x + 1.38, poolY = 1.72, poolZ = arch.z + 0.35;
    player.lampHit = { x: poolX, y: poolY, z: poolZ, dist: 8.5, hitSurface: 'wall', nx: -1, ny: 0, nz: 0 };
    updateLampPool(registry, player.lampHit, 1.9, 3.8, 0xffc460, true);
    spawnFlarePool(registry, arch.x - 3.4, baths.waterY + 0.12, arch.z - 2.4, 12, 1.45, 4.4, 0xff6b38);
    Object.assign(keeper, { x: arch.x - 0.58, z: arch.z + 0.25, yaw: 0.62, state: POOLKEEPER_STATES.STALK_POOL, targetPoolKind: POOL_KINDS.LAMP_SPOT, honestState: 'IT IS WATCHING YOUR POOL', honestLevel: 'watch', reachAmount: 0.94, headTilt: 0.2 });
    game.setMode('play');
    game.state.escapeStage = null;
    game.ui.updateHud(player, keeper, game.state.nightConfig, false);
    return;
  }

  if (shotId === '3') {
    store.selected = { wing: 2, haunting: 4, lens: 2, flood: 2, temperament: 1 };
    Object.assign(store, { mothsBank: 14, ownedUpgrades: ['muffled_crank', 'steadier_hand'], equippedUpgrades: ['muffled_crank'] });
    store.stampsByNight['0'] = ['escape', 'untouched'];
    store.stampsByNight[String(game.computeSelectedIndex())] = ['escape', 'allMoths'];
    game.setupNight(store.selected, 1);
    game.setMode('ledger');
    game.state.escapeStage = null;
    return;
  }

  if (shotId === '4') {
    store.selected = { wing: 0, haunting: 0, lens: 5, flood: 1, temperament: 0 };
    game.setupNight(store.selected, 1);
    const { player, keeper, baths } = game.state;
    baths.lift.unlocked = true; player.escaped = true;
    Object.assign(player.stats, { elapsedSec: 264, breakersRestored: player.stats.breakersTotal, mothsCollected: player.stats.mothsTotal, closestApproachM: 1.6, poolsUsedAsBait: 7, flaresThrown: 2, cranksUsed: 4, damageTaken: 0 });
    const { x: lx, z: lz } = baths.lift;
    Object.assign(keeper, { x: lx - 0.06, z: lz + 2.02, yaw: Math.PI - 0.14, reachAmount: 0.4, headTilt: 0.24 });
    game.state.escapeStage = { camX: lx - 0.78, camY: 1.66, camZ: lz - 1.28, yaw: Math.PI - 0.22, pitch: 0.02, doorClosed: 0.64, handInGap: true };
    game.setMode('escape');
    game.ui.renderEscape(player, game.state.nightConfig, ['escape', 'untouched', 'allMoths']);
    return;
  }

  if (shotId === 'death') {
    store.selected = { wing: 0, haunting: 0, lens: 5, flood: 1, temperament: 1 };
    game.setupNight(store.selected, 1);
    const { player } = game.state;
    Object.assign(player, { dead: true, composure: 0, causeOfDeath: 'TAKEN IN THE LIGHT' });
    Object.assign(player.stats, { elapsedSec: 148, breakersRestored: 2, mothsCollected: 2, closestApproachM: 0.8, poolsUsedAsBait: 4 });
    game.setMode('death');
    game.ui.renderDeath(player, game.state.nightConfig);
  }
}
