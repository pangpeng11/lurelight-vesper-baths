// shot-director.js — Deterministic ?shot=1..4 pillar staging via real game actions.
import { POOL_KINDS, updateLampPool, spawnFlarePool, emitNoiseEvent, createLightPoolRegistry } from './light-pools.js';
import { POOLKEEPER_STATES, stepPoolkeeper, getHonestThreatLine } from './poolkeeper-ai.js';
import { TILE } from './vesper-baths.js';
import { triggerInteraction } from './keeper-player.js';
const { PI, atan2, hypot, max } = Math;
export function parseShotQuery() {
  if (typeof window === 'undefined') return { shot: null, seedSalt: 0 };
  const q = new URLSearchParams(window.location.search), raw = (q.get('shot') || '').trim().toLowerCase();
  const map = { '1': '1', cover: '1', start: '1', '2': '2', play: '2', gameplay: '2', '3': '3', death: '3', '4': '4', escape: '4', end: '4', ledger: 'ledger' };
  return { shot: map[raw] || null, seedSalt: Number(q.get('seed')) || 0 };
}
function teachHabits(game, { flares = 0, beams = 0, cranks = 0 }) {
  const { keeper, player, baths, nightConfig: cfg } = game.state;
  const home = { x: keeper.x, z: keeper.z, yaw: keeper.yaw };
  const hide = { x: player.x, z: player.z, lampOn: false, lens: cfg.lens, stats: player.stats };
  const episode = (setup) => {
    const reg = createLightPoolRegistry();
    keeper.x = hide.x + 6; keeper.z = hide.z; keeper.sweepTimer = 0; keeper.lampMemoryTimer = 0;
    keeper.lastLurePoolId = null; keeper.habits.lastNoiseId = null;
    setup(reg);
    for (let i = 0; i < 4; i++) stepPoolkeeper(keeper, .1, reg, hide, baths, cfg);
    return reg;
  };
  for (let i = 0; i < flares; i++) { player.stats.routeTrail.push('FLARE DECOY'); episode((reg) => spawnFlarePool(reg, keeper.x + 2.4, .4, keeper.z, 16)); }
  for (let i = 0; i < beams; i++) {
    hide.lampOn = true;
    const reg = episode((r) => updateLampPool(r, { x: keeper.x + 2.4, y: 1.6, z: keeper.z }, 1.9, 4, 0xffc460, true));
    updateLampPool(reg, { x: keeper.x + 2.4, y: 1.6, z: keeper.z }, 0, 4, 0xffc460, false);
    stepPoolkeeper(keeper, .1, reg, hide, baths, cfg);
  }
  hide.lampOn = false;
  for (let i = 0; i < cranks; i++) episode((reg) => emitNoiseEvent(reg, keeper.x + 2, keeper.z, 19.5, 1.08, 'THE CRANK', true));
  player.stats.flaresThrown = flares; player.stats.cranksUsed = cranks; player.flares = max(0, 3 - flares);
  Object.assign(keeper, home, { sweepTimer: 0, lampMemoryTimer: 0, speedNow: 0 });
}
const setG = (b, pts, t) => pts.forEach(([gx, gz]) => { b.grid[gz * b.size + gx] = t; });
const mkProps = (rows) => rows.map(([kind, x, z, ry]) => ({ kind, x, z, ry }));
function stageBathRoom(game) {
  const { baths } = game.state, mid = baths.mid;
  setG(baths, [[mid + 2, mid - 1], [mid + 2, mid]], TILE.WALL);
  setG(baths, [[mid - 1, mid - 2], [mid + 2, mid - 2], [mid - 2, mid + 1], [mid + 2, mid + 1]], TILE.PILLAR);
  for (let z = mid - 1; z <= mid + 3; z++) for (let x = mid - 1; x <= mid + 1; x++) baths.grid[z * baths.size + x] = TILE.WATER;
  setG(baths, [[mid - 1, mid + 1], [mid + 1, mid + 2]], TILE.WALKWAY);
  baths.liveTiles = [];
  const w = baths.tileCenter(mid + 2, mid - 1), cam = baths.tileCenter(mid, mid + 2), lc = baths.tileCenter(mid - 1, mid + 1), rc = baths.tileCenter(mid + 1, mid + 2);
  baths.props = (baths.props || []).filter((p) => hypot(p.x - cam.x, p.z - cam.z + 1) > 7);
  return { w, cam, lc, rc, poolX: w.x - 1.42, poolZ: w.z + .55 };
}
const honest = (keeper, player) => { const t = getHonestThreatLine(keeper, player); keeper.honestState = t.text; keeper.honestLevel = t.level; };
// Counters come from the real interaction system, never direct assignment.
function earnCounters(game, breakers, moths) {
  const { player, baths, registry, nightConfig } = game.state, px = player.x, pz = player.z;
  for (const br of baths.breakers.slice(0, breakers)) { player.x = br.x; player.z = br.z; triggerInteraction(player, baths, registry, nightConfig, null, null); }
  for (const m of baths.moths) {
    if (player.stats.mothsCollected >= moths) break;
    if (hypot(baths.lift.x - m.x, baths.lift.z - m.z) < 3) continue;
    if (baths.breakers.some((b) => !b.restored && hypot(b.x - m.x, b.z - m.z) < 2.7)) continue;
    if (baths.valves.some((v) => v.cooldown <= 0 && hypot(v.x - m.x, v.z - m.z) < 2.6)) continue;
    player.x = m.x; player.z = m.z; triggerInteraction(player, baths, registry, nightConfig, null, null);
  }
  player.x = px; player.z = pz;
}
export function stagePillarShot(shotId, game, selectedOverride = null) {
  const { store } = game;
  const clearPropsNear = (baths, x, z, r) => { baths.props = (baths.props || []).filter((p) => hypot(p.x - x, p.z - z) > r); };
  if (shotId === '1') {
    store.selected = selectedOverride || { wing: 0, haunting: 1, lens: 5, flood: 2, temperament: 0 };
    game.setupNight(store.selected, 1);
    const { player, keeper, baths, registry } = game.state, mid = baths.mid;
    const { w, cam, lc, rc, poolX, poolZ } = stageBathRoom(game);
    if (baths.emergencies[0]) { const e = baths.tileCenter(mid - 2, mid - 3); Object.assign(baths.emergencies[0], { x: e.x + 1, z: e.z, lit: true }); }
    baths.props = [...baths.props, ...mkProps([
      ['locker', lc.x - .85, lc.z - .85, PI * .44], ['bench', lc.x + .05, lc.z + .25, .3], ['shoe', lc.x + .82, lc.z + .72, .75],
      ['bucket', rc.x + 1.25, rc.z + .65, -.4], ['tiles', rc.x + .55, rc.z - .15, .3], ['duckboard', cam.x - 2.9, cam.z - .9, .25],
      ['sign', w.x - 1.44, w.z + 2.25, -PI * .5], ['clock', w.x - 1.44, w.z + 2.25, -PI * .5],
    ])];
    game.renderer.loadWing(baths, game.state.nightConfig);
    Object.assign(player, { x: cam.x - .52, y: 1.65, z: cam.z + 1.25, pitch: -.02, lampOn: true, battery: 88, sanity: 86, flares: 1 });
    player.yaw = atan2(-(poolX - player.x), -(poolZ - player.z));
    player.stats.flaresThrown = 2;
    teachHabits(game, { flares: 2, beams: 2, cranks: 1 });
    player.lampHit = { x: poolX, y: 1.72, z: poolZ, dist: 7.7, hitSurface: 'wall', nx: -1, ny: 0, nz: 0 };
    updateLampPool(registry, player.lampHit, 2.0, 4.3, 0xffc662, true);
    // One hard pool on the far wall; keeper half-hidden at its dark edge,
    // body near-black, mask and one reaching hand caught by the rim.
    const kx = poolX - 1.25, kz = poolZ + 2.0;
    Object.assign(keeper, { x: kx, z: kz, yaw: atan2(player.x - kx, player.z - kz) + .55, headYaw: -.35, state: POOLKEEPER_STATES.STALK_POOL, targetPoolKind: POOL_KINDS.LAMP_SPOT, reachAmount: 1, headTilt: .18 });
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
    baths.liveTiles = [{ gx: mid, gz: mid - 1, x: live.x - 1.55, z: live.z + .25, phase: .9 }];
    if (baths.emergencies[0]) { const e = baths.tileCenter(mid, mid - 4); Object.assign(baths.emergencies[0], { x: e.x - .6, z: e.z, lit: true }); }
    clearPropsNear(baths, arch.x, arch.z + 1, 6.5);
    baths.props = [...baths.props, ...mkProps([
      ['sign', rw.x - .12, rw.z + 1.44, 0], ['clock', rw.x - .12, rw.z + 1.44, 0], ['bucket', ls.x - .55, ls.z + .75, .4],
      ['shoe', ls.x + .72, ls.z + .78, -.5], ['tiles', ls.x + .48, ls.z + .12, .2], ['duckboard', live.x + 1.15, live.z + 1.5, .3],
      ['bench', arch.x - .42, arch.z - 2.2, .1], ['locker', arch.x + 1.05, arch.z - 2.6, -PI * .5],
    ])];
    game.renderer.loadWing(baths, game.state.nightConfig);
    const cam = baths.tileCenter(mid, mid + 1);
    // Dilemma frame: lamp ON, cone painted on the wall past the Poolkeeper.
    // It stands half-seen at the doorway's left jamb, in profile, reaching
    // across the cone toward the lit pool beyond it, while the player is
    // about to cut the beam and walk dark past it.
    const poolX = rw.x - 1.42, poolZ = rw.z + 1.15, kx = arch.x - .55, kz = arch.z + 1.75;
    Object.assign(player, { x: cam.x - .55, y: 1.64, z: cam.z - .45, pitch: -.04, lampOn: true, battery: 61, sanity: 68, composure: 80, flares: 1, promptText: 'CUT THE BEAM — WALK DARK' });
    player.yaw = atan2(-(poolX - player.x), -(poolZ - player.z));
    teachHabits(game, { flares: 2, beams: 1, cranks: 2 });
    earnCounters(game, 2, 3);
    player.stats.poolsUsedAsBait = keeper.luredCount;
    player.lampHit = { x: poolX, y: 1.6, z: poolZ, dist: 7.1, hitSurface: 'wall', nx: -1, ny: 0, nz: 0 };
    updateLampPool(registry, player.lampHit, 2.0, 4.3, 0xffc662, true);
    Object.assign(keeper, { x: kx, z: kz, yaw: atan2(poolX - kx, poolZ - kz), headYaw: .08, state: POOLKEEPER_STATES.STALK_POOL, targetPoolKind: POOL_KINDS.LAMP_SPOT, reachAmount: .72, headTilt: .1 });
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
      ['locker', lc.x - .85, lc.z - .85, PI * .44], ['bench', lc.x + .05, lc.z + .25, .3],
      ['sign', w.x - 1.44, w.z + 2.25, -PI * .5], ['clock', w.x - 1.44, w.z + 2.25, -PI * .5],
    ])];
    game.renderer.loadWing(baths, game.state.nightConfig);
    Object.assign(player, { x: cam.x - .52, y: 1.65, z: cam.z + 1.25, yaw: -.3, pitch: -.02, lampOn: true, battery: 23, sanity: 34, composure: 0, flares: 0 });
    teachHabits(game, { flares: 2, beams: 2, cranks: 3 });
    earnCounters(game, 1, 2);
    Object.assign(player.stats, { elapsedSec: 148, poolsUsedAsBait: keeper.luredCount, damageTaken: 100 });
    player.lampHit = { x: poolX, y: 1.72, z: poolZ, dist: 7.7, hitSurface: 'wall', nx: -1, ny: 0, nz: 0 };
    updateLampPool(registry, player.lampHit, .75, 4.3, 0xffc662, true);
    keeper.x = player.x + .9; keeper.z = player.z;
    stepPoolkeeper(keeper, .05, createLightPoolRegistry(), player, baths, game.state.nightConfig);
    const kx = cam.x + 2.35, kz = cam.z - 1.75;
    Object.assign(keeper, { x: kx, z: kz, yaw: atan2(player.x - kx, player.z - kz), headYaw: .3, state: POOLKEEPER_STATES.LUNGE_PLAYER, reachAmount: .6, headTilt: -.18 });
    honest(keeper, player);
    game.state.escapeStage = null;
    game.triggerDeath('TAKEN IN THE LIGHT');
    return;
  }
  if (shotId === '4') {
    store.selected = { wing: 0, haunting: 0, lens: 5, flood: 1, temperament: 0 };
    game.setupNight(store.selected, 1);
    const { player, keeper, baths, registry } = game.state, { x: lx, z: lz } = baths.lift;
    teachHabits(game, { flares: 2, beams: 2, cranks: 1 });
    earnCounters(game, baths.breakers.length, baths.moths.length);
    Object.assign(player.stats, { elapsedSec: 264, closestApproachM: 1.6, poolsUsedAsBait: keeper.luredCount, damageTaken: 0 });
    player.x = lx; player.z = lz + 1.2;
    game.interactNow();
  }
}
