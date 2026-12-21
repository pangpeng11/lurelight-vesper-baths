// keeper-player.js — Keeper controls, lamp/crank, sanity, flares, interactions.
import { POOL_KINDS, updateLampPool, spawnFlarePool, emitNoiseEvent, isPositionInFixedLight } from './light-pools.js';
const { sin, cos, min, max, abs, hypot } = Math;
const WHISPERS = ['DO NOT SHINE IT BEHIND YOU', 'THE WATER REMEMBERS THE LAMP', 'CRANK AGAIN AND IT WILL COME', 'WALK DARK PAST THE ARCH', 'THE BREAKERS ARE WRONG'];
const dist2 = (a, b) => hypot(a.x - b.x, a.z - b.z);
export function createKeeperPlayer(nightConfig, ledgerStore, spawn) {
  const eq = new Set(ledgerStore.equippedUpgrades || []), hid = nightConfig.haunting.id;
  const maxBattery = hid === 'short_battery' ? 65 : 100, maxFlares = max(1, (hid === 'double_flares' ? 6 : 3) - (eq.has('long_flares') ? 1 : 0));
  return {
    x: spawn.x, y: 1.68, z: spawn.z, yaw: spawn.yaw ?? 0, pitch: -.04,
    crouching: false, sprinting: false, lampOn: true, cranking: false, crankAngle: 0, crankSoundTimer: 0, stepTimer: 0, bobPhase: 0,
    battery: maxBattery, maxBattery, sanity: 100, composure: 100, flares: maxFlares, maxFlares, flareCooldown: 0, shockCooldown: 0,
    whisperTimer: 4, activeWhisper: '', damageFlash: 0, bellTimer: 14, mirroredSigns: false, lens: nightConfig.lens, upgrades: eq, activeFlares: [],
    lampHit: { x: spawn.x, y: 1.2, z: spawn.z - 8, dist: 8, hitSurface: 'air', nx: 0, ny: 0, nz: 1 },
    promptText: 'AIM THE POOL PAST IT — THEN WALK DARK', interactTarget: null, dead: false, escaped: false, causeOfDeath: '',
    stats: { routeTrail: [], elapsedSec: 0, breakersRestored: 0, breakersTotal: nightConfig.wing.breakers, mothsCollected: 0, mothsTotal: nightConfig.wing.moths, closestApproachM: 99, poolsUsedAsBait: 0, flaresThrown: 0, cranksUsed: 0, damageTaken: 0 },
  };
}
export function lockPointerRaw(canvas) {
  try { const r = canvas.requestPointerLock({ unadjustedMovement: true }); r?.catch?.(() => { try { canvas.requestPointerLock()?.catch?.(() => {}); } catch {} }); }
  catch { try { canvas.requestPointerLock()?.catch?.(() => {}); } catch {} }
}
export function createInputController(canvas, cb) {
  const keys = new Set(), state = { keys, lookDx: 0, lookDy: 0, pointerLocked: false, dragging: false, lastX: 0, lastY: 0 };
  const onKeyDown = (e) => {
    if (e.repeat) { if (e.code === 'Tab') e.preventDefault(); return; }
    if (e.code === 'Tab') { e.preventDefault(); return cb.onToggleLedger?.(); }
    if (e.code === 'Escape') return cb.onTogglePause?.();
    if (e.code === 'KeyM') return cb.onToggleMute?.();
    if (keys.has(e.code)) return;
    keys.add(e.code); ({ KeyF: cb.onToggleLamp, KeyQ: cb.onThrowFlare, KeyE: cb.onInteract, KeyC: cb.onToggleCrouch })[e.code]?.();
  };
  const onMove = (e) => {
    if (state.pointerLocked) { state.lookDx += e.movementX || 0; state.lookDy += e.movementY || 0; }
    else if (state.dragging) { state.lookDx += (e.clientX - state.lastX) * 1.3; state.lookDy += (e.clientY - state.lastY) * 1.3; state.lastX = e.clientX; state.lastY = e.clientY; }
  };
  const onDown = (e) => {
    if (e.target !== canvas) return;
    state.dragging = true; state.lastX = e.clientX; state.lastY = e.clientY;
    if (cb.canPointerLock?.() && canvas.requestPointerLock) lockPointerRaw(canvas);
  };
  const evs = [['keydown', onKeyDown], ['keyup', (e) => keys.delete(e.code)], ['mousemove', onMove], ['mousedown', onDown], ['mouseup', () => { state.dragging = false; }], ['blur', () => { keys.clear(); state.dragging = false; }]];
  const onLock = () => { state.pointerLocked = document.pointerLockElement === canvas; };
  evs.forEach(([n, fn]) => window.addEventListener(n, fn)); document.addEventListener('pointerlockchange', onLock);
  return { state, dispose() { evs.forEach(([n, fn]) => window.removeEventListener(n, fn)); document.removeEventListener('pointerlockchange', onLock); } };
}
export function throwFlare(p, registry, cfg, audio) {
  if (p.dead || p.escaped || p.flares <= 0 || p.flareCooldown > 0) return false;
  p.flares -= 1; p.flareCooldown = .55; p.stats.flaresThrown += 1; p.stats.routeTrail.push('FLARE DECOY');
  const dbl = cfg.haunting.id === 'double_flares', dur = (dbl ? 9.5 : 16) * (p.upgrades.has('long_flares') ? 1.45 : 1);
  const dx = -sin(p.yaw) * cos(p.pitch), dy = sin(p.pitch) + .18, dz = -cos(p.yaw) * cos(p.pitch);
  const sx = p.x + dx * .65, sy = max(.5, p.y - .15), sz = p.z + dz * .65;
  const pool = spawnFlarePool(registry, sx, sy, sz, dur, dbl ? 1.9 : 1.65, 5.6, 0xffb94a);
  p.activeFlares.push({ poolId: pool.id, x: sx, y: sy, z: sz, vx: dx * 10.5, vy: dy * 10.5, vz: dz * 10.5, landed: false });
  emitNoiseEvent(registry, sx, sz, 9, .45, 'A FLARE STRIKE', true); audio?.playFlareThrow(); return true;
}
export function triggerInteraction(p, baths, registry, cfg, audio, onEscape) {
  if (p.dead || p.escaped) return false;
  if (baths.lift.unlocked && dist2(p, baths.lift) < 2.9) { p.escaped = true; p.stats.routeTrail.push('SERVICE LIFT'); audio?.playLiftEscape(); onEscape?.(); return true; }
  for (const br of baths.breakers) {
    if (br.restored || dist2(p, br) >= 2.6) continue;
    br.restored = true; p.stats.breakersRestored += 1; p.stats.routeTrail.push(`BREAKER #${br.code}`);
    const pool = registry.pools.find((x) => x.id === br.poolId);
    if (pool) Object.assign(pool, { kind: POOL_KINDS.BREAKER_RESTORED, brightness: 1.05, radius: 4.6, color: 0xffc66b, flicker: .03, fixed: true });
    emitNoiseEvent(registry, br.x, br.z, 15, .85, 'THE BREAKER CLUNK', true);
    if (cfg.haunting.id === 'blackout') {
      const deadEm = baths.emergencies.find((em) => !em.lit);
      if (deadEm) { deadEm.lit = true; const ep = registry.pools.find((x) => x.id === deadEm.poolId); if (ep) ep.active = true; }
    }
    const allDone = p.stats.breakersRestored >= p.stats.breakersTotal;
    if (allDone && !baths.lift.unlocked) { baths.lift.unlocked = true; const lp = registry.pools.find((x) => x.id === baths.lift.poolId); if (lp) Object.assign(lp, { active: true, brightness: 1.5, color: 0xffd782 }); }
    audio?.playBreakerClunk(allDone); return true;
  }
  for (const v of baths.valves) if (v.cooldown <= 0 && dist2(p, v) < 2.5) { v.cooldown = 18; p.stats.routeTrail.push('STEAM VALVE'); emitNoiseEvent(registry, v.x, v.z, 24, 1.35, 'THE STEAM VALVE', false); audio?.playValveHiss(); return true; }
  for (const m of baths.moths) if (!m.collected && dist2(p, m) < 2.2) { m.collected = true; p.stats.mothsCollected += 1; audio?.playMothChime(); return true; }
  return false;
}
export function stepPlayer(p, inp, dt, baths, registry, keeper, cfg, audio, cb) {
  if (p.dead || p.escaped) return;
  const st = p.stats, hid = cfg.haunting.id, lens = cfg.lens, has = (k) => inp.keys.has(k);
  st.elapsedSec += dt; p.flareCooldown = max(0, p.flareCooldown - dt); p.shockCooldown = max(0, p.shockCooldown - dt); p.damageFlash = max(0, p.damageFlash - dt * 1.9);
  const lookX = inp.lookDx * .72, lookY = inp.lookDy * .72;
  inp.lookDx -= lookX; inp.lookDy -= lookY;
  if (abs(inp.lookDx) < .05) inp.lookDx = 0;
  if (abs(inp.lookDy) < .05) inp.lookDy = 0;
  p.yaw -= lookX * .0023 - ((has('ArrowLeft') ? 1 : 0) - (has('ArrowRight') ? 1 : 0)) * 2 * dt;
  p.pitch = max(-1.12, min(1.05, p.pitch - lookY * .0021 + ((has('ArrowUp') ? 1 : 0) - (has('ArrowDown') ? 1 : 0)) * 1.4 * dt));
  const fwd = (has('KeyW') ? 1 : 0) - (has('KeyS') ? 1 : 0), strafe = (has('KeyD') ? 1 : 0) - (has('KeyA') ? 1 : 0), moving = fwd !== 0 || strafe !== 0;
  p.sprinting = moving && !p.crouching && (has('ShiftLeft') || has('ShiftRight'));
  const { gx, gz } = baths.worldToGrid(p.x, p.z), tile = baths.getTile(gx, gz), inWater = tile === 1 || tile === 4, onGlass = tile === 5;
  let speed = p.crouching ? 2.15 : p.sprinting ? 5.15 : 3.45;
  if (inWater) speed *= cfg.flood.speedMult;
  if (p.sprinting && p.upgrades.has('steadier_hand')) speed *= .88;
  if (p.cranking) speed *= .55;
  if (moving) {
    const len = hypot(fwd, strafe) || 1, res = baths.resolveCircle(p.x + (-sin(p.yaw) * (fwd / len) + cos(p.yaw) * (strafe / len)) * speed * dt, p.z + (-cos(p.yaw) * (fwd / len) - sin(p.yaw) * (strafe / len)) * speed * dt, .4);
    p.x = res.x; p.z = res.z; p.bobPhase += dt * (p.sprinting ? 11.5 : p.crouching ? 5.2 : 7.8);
    if ((p.stepTimer -= dt) <= 0) {
      p.stepTimer = p.sprinting ? .34 : p.crouching ? .68 : .48; const bn = p.upgrades.has('insulated_boots') ? 1.2 : 1;
      if (onGlass && !p.crouching) { emitNoiseEvent(registry, p.x, p.z, 19 * bn, 1.15, 'BROKEN GLASS', true); audio?.playGlassCrunch(); }
      else if (p.sprinting) { emitNoiseEvent(registry, p.x, p.z, (inWater ? cfg.flood.splashNoise : 12.5) * bn, inWater ? 1.05 : .82, 'YOUR STEPS', true); audio?.playFootstep(inWater, true); }
      else { if (inWater && !p.crouching && cfg.flood.depth > .45) emitNoiseEvent(registry, p.x, p.z, 8.5 * bn, .42, 'WADING WATER', true); audio?.playFootstep(inWater, false); }
    }
  }
  p.y += ((p.crouching ? 1.12 : 1.68) - p.y) * min(1, dt * 10);
  p.cranking = has('KeyR');
  if (p.cranking && p.battery < p.maxBattery - .01) {
    const silent = hid === 'silent_crank';
    p.battery = min(p.maxBattery, p.battery + (silent ? 14.5 : 24) * (p.upgrades.has('muffled_crank') ? .78 : 1) * dt);
    p.crankAngle += dt * 12; if (silent) p.sanity = max(0, p.sanity - 4.2 * dt);
    if ((p.crankSoundTimer -= dt) <= 0) { p.crankSoundTimer = .42; st.cranksUsed += 1; if (!silent) emitNoiseEvent(registry, p.x, p.z, p.upgrades.has('muffled_crank') ? 10.5 : 19.5, 1.08, 'THE CRANK', true); audio?.playCrankTick(silent); }
  }
  if (p.lampOn) { p.battery = max(0, p.battery - 2.65 * lens.batteryMult * dt); if (p.battery <= .01) { p.lampOn = false; audio?.playLampClick(false); } }
  const dx = -sin(p.yaw) * cos(p.pitch), dy = sin(p.pitch), dz = -cos(p.yaw) * cos(p.pitch);
  p.lampHit = baths.castLampRay(p.x, p.y - .08, p.z, dx, dy, dz, lens.throwDist * (hid === 'moth_swarm' ? .75 : 1));
  const lf = p.battery < 16 ? (.45 + .55 * abs(sin(st.elapsedSec * 21))) : 1, cs = lens.id === 'cracked' && sin(st.elapsedSec * 9.3) > .92 ? .35 : 1;
  const bright = p.lampOn && p.battery > 0 ? 1.38 * lens.attraction * lf * cs : 0;
  updateLampPool(registry, p.lampHit, bright, lens.poolRadius * (hid === 'moth_swarm' ? 1.25 : 1), lens.color, p.lampOn && bright > .05);
  for (let i = p.activeFlares.length - 1; i >= 0; i--) {
    const fl = p.activeFlares[i], pool = registry.pools.find((x) => x.id === fl.poolId);
    if (!pool) { p.activeFlares.splice(i, 1); continue; }
    if (!fl.landed) {
      fl.vy -= 14.5 * dt;
      if (baths.isWallAt(fl.x + fl.vx * dt, fl.z)) fl.vx *= -.45; else fl.x += fl.vx * dt;
      if (baths.isWallAt(fl.x, fl.z + fl.vz * dt)) fl.vz *= -.45; else fl.z += fl.vz * dt;
      fl.y += fl.vy * dt;
      if (fl.y <= baths.waterY + .08) { fl.y = baths.waterY + .08; fl.vx *= .25; fl.vz *= .25; fl.vy = 0; fl.landed = true; }
      pool.x = fl.x; pool.y = fl.y; pool.z = fl.z;
    }
  }
  for (const v of baths.valves) v.cooldown = max(0, v.cooldown - dt);
  for (const m of baths.moths) if (!m.collected && dist2(p, m) < 1.35) { m.collected = true; st.mothsCollected += 1; audio?.playMothChime(); }
  if ((tile === 4 || (inWater && baths.liveTiles.some((lt) => dist2(p, lt) <= cfg.flood.shockRadius))) && p.shockCooldown <= 0) {
    const dmg = p.upgrades.has('insulated_boots') ? 9 : 20; p.composure = max(0, p.composure - dmg); st.damageTaken += dmg; p.shockCooldown = 1.05; p.damageFlash = .85; audio?.playElectricShock();
    if (p.composure <= 0) { p.dead = true; p.causeOfDeath = 'SHOCKED IN LIVE FLOODWATER'; cb?.onDeath?.(p.causeOfDeath); return; }
  }
  if (hid === 'counting_bells' && (p.bellTimer -= dt) <= 0) { p.bellTimer = 16; const pt = baths.pickPatrolPoint(p.x, p.z); emitNoiseEvent(registry, pt.x, pt.z, 34, 1.5, 'THE COUNTING BELL', false); audio?.playBellToll(); }
  const fixedLight = isPositionInFixedLight(registry, p.x, p.z), dk = dist2(p, keeper), thin = hid === 'thin_sanity' ? 1.55 : 1, steady = p.upgrades.has('steadier_hand') ? .7 : 1;
  const lured = !p.lampOn && (keeper.state === 'SEARCH_LAST_POOL' || (keeper.state === 'STALK_POOL' && keeper.targetPoolKind === 'flare'));
  if (fixedLight) p.sanity = min(100, p.sanity + (hid === 'ember_emergency' ? 2.4 : 5.4) * dt);
  else if (!p.lampOn) p.sanity = max(0, p.sanity - 3.6 * thin * steady * lens.sanityMult * (lured ? .4 : 1) * dt);
  else p.sanity = max(0, p.sanity - .35 * (lens.sanityMult - .85) * dt);
  if (dk < 6.5) p.sanity = max(0, p.sanity - (1 - dk / 6.5) * 4.8 * thin * (lured ? .45 : 1) * dt);
  p.mirroredSigns = hid === 'mirrored_signs' && p.sanity < 60;
  if ((p.whisperTimer -= dt) <= 0 && p.sanity < (hid === 'thin_sanity' ? 68 : 48)) { p.activeWhisper = p.mirroredSigns ? 'THE NUMBERS READ BACKWARDS' : WHISPERS[Math.floor(st.elapsedSec) % WHISPERS.length]; p.whisperTimer = 6.5; }
  else if (p.whisperTimer < 3.6) p.activeWhisper = '';
  if (p.sanity <= 0) { p.dead = true; p.causeOfDeath = 'LOST TO THE DARK'; cb?.onDeath?.(p.causeOfDeath); return; }
  p.interactTarget = null;
  if (baths.lift.unlocked && dist2(p, baths.lift) < 2.9) { p.interactTarget = 'lift'; p.promptText = '[E] BOARD SERVICE LIFT — ESCAPE TO DAWN'; return; }
  const nearBr = baths.breakers.find((b) => !b.restored && dist2(p, b) < 2.6), nearV = baths.valves.find((v) => v.cooldown <= 0 && dist2(p, v) < 2.5);
  if (nearBr) { p.interactTarget = nearBr.id; p.promptText = `[E] RESTORE BREAKER #${p.mirroredSigns ? nearBr.code.split('').reverse().join('') : nearBr.code} (${st.breakersRestored}/${st.breakersTotal})`; }
  else if (nearV) { p.interactTarget = nearV.id; p.promptText = '[E] OPEN STEAM VALVE — DECOY NOISE'; }
  else if (baths.lift.unlocked) p.promptText = 'ALL BREAKERS LIVE — REACH THE SERVICE LIFT';
  else if (p.cranking && p.battery >= p.maxBattery - .01) p.promptText = 'BATTERY FULL — CRANKING ONLY CALLS IT';
  else if (p.battery < 18) p.promptText = 'BATTERY CRITICAL — HOLD [R] TO CRANK (LOUD)';
  else if (dk < 9.5 && p.lampOn) p.promptText = 'AIM THE POOL PAST IT — THEN WALK DARK';
  else if (!p.lampOn && dk < 9.5) p.promptText = 'WALK DARK — [R] CRANK CALLS IT BACK';
  else if (!p.lampOn) p.promptText = 'WALKING DARK — SANITY DRAINING · [F] LAMP · [Q] FLARE';
  else p.promptText = `RESTORE BREAKERS (${st.breakersRestored}/${st.breakersTotal}) · [Q] FLARE DECOY`;
}
