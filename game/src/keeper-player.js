// keeper-player.js — First-person keeper controls, lamp battery/crank, sanity, flares & interactions.
// Manages movement, crouch/sprint acoustics, flare throw physics, breaker restoration and lift escape.

import { POOL_KINDS, updateLampPool, spawnFlarePool, emitNoiseEvent, isPositionInFixedLight } from './light-pools.js';

const WHISPERS = [
  'DO NOT SHINE IT BEHIND YOU',
  'THE WATER REMEMBERS THE LAMP',
  'CRANK AGAIN AND IT WILL COME',
  'WALK DARK PAST THE ARCH',
  'THE BREAKERS ARE WRONG',
];

export function createKeeperPlayer(nightConfig, ledgerStore, spawn) {
  const eq = new Set(ledgerStore.equippedUpgrades || []);
  const haunting = nightConfig.haunting.id;
  const maxBattery = haunting === 'short_battery' ? 65 : 100;
  const maxFlares = Math.max(1, (haunting === 'double_flares' ? 6 : 3) - (eq.has('long_flares') ? 1 : 0));

  return {
    x: spawn.x, y: 1.68, z: spawn.z, yaw: spawn.yaw ?? 0, pitch: -0.04,
    crouching: false, sprinting: false, lampOn: true, cranking: false,
    crankAngle: 0, crankSoundTimer: 0, stepTimer: 0, bobPhase: 0,
    battery: maxBattery, maxBattery, sanity: 100, composure: 100,
    flares: maxFlares, maxFlares, flareCooldown: 0, shockCooldown: 0,
    whisperTimer: 4, activeWhisper: '', damageFlash: 0, bellTimer: 14,
    lens: nightConfig.lens, upgrades: eq, activeFlares: [],
    lampHit: { x: spawn.x, y: 1.2, z: spawn.z - 8, dist: 8, hitSurface: 'air', nx: 0, ny: 0, nz: 1 },
    promptText: 'AIM THE POOL PAST IT — THEN WALK DARK',
    interactTarget: null, dead: false, escaped: false, causeOfDeath: '',
    stats: {
      elapsedSec: 0, breakersRestored: 0, breakersTotal: nightConfig.wing.breakers,
      mothsCollected: 0, mothsTotal: nightConfig.wing.moths, closestApproachM: 99,
      poolsUsedAsBait: 0, flaresThrown: 0, cranksUsed: 0, damageTaken: 0,
    },
  };
}

export function createInputController(canvas, cb) {
  const keys = new Set();
  const state = { keys, lookDx: 0, lookDy: 0, pointerLocked: false, dragging: false, lastX: 0, lastY: 0 };

  const onKeyDown = (e) => {
    if (e.code === 'Tab') { e.preventDefault(); return cb.onToggleLedger?.(); }
    if (e.code === 'Escape') return cb.onTogglePause?.();
    if (e.code === 'KeyM') return cb.onToggleMute?.();
    if (keys.has(e.code)) return;
    keys.add(e.code);
    ({ KeyF: cb.onToggleLamp, KeyQ: cb.onThrowFlare, KeyE: cb.onInteract, KeyC: cb.onToggleCrouch })[e.code]?.();
  };
  const onKeyUp = (e) => keys.delete(e.code);
  const onMove = (e) => {
    if (state.pointerLocked) { state.lookDx += e.movementX || 0; state.lookDy += e.movementY || 0; }
    else if (state.dragging) { state.lookDx += (e.clientX - state.lastX) * 1.3; state.lookDy += (e.clientY - state.lastY) * 1.3; state.lastX = e.clientX; state.lastY = e.clientY; }
  };
  const onDown = (e) => {
    if (e.target !== canvas) return;
    state.dragging = true; state.lastX = e.clientX; state.lastY = e.clientY;
    if (cb.canPointerLock?.() && canvas.requestPointerLock) try { canvas.requestPointerLock(); } catch {}
  };
  const onUp = () => { state.dragging = false; }, onLock = () => { state.pointerLocked = document.pointerLockElement === canvas; }, onBlur = () => { keys.clear(); state.dragging = false; };
  const evs = [['keydown', onKeyDown], ['keyup', onKeyUp], ['mousemove', onMove], ['mousedown', onDown], ['mouseup', onUp], ['blur', onBlur]];
  evs.forEach(([n, fn]) => window.addEventListener(n, fn));
  document.addEventListener('pointerlockchange', onLock);
  return { state, dispose() { evs.forEach(([n, fn]) => window.removeEventListener(n, fn)); document.removeEventListener('pointerlockchange', onLock); } };
}

export function throwFlare(player, registry, nightConfig, audio) {
  if (player.dead || player.escaped || player.flares <= 0 || player.flareCooldown > 0) return false;
  player.flares -= 1;
  player.flareCooldown = 0.55;
  player.stats.flaresThrown += 1;

  const dbl = nightConfig.haunting.id === 'double_flares';
  const dur = (dbl ? 9.5 : 16.0) * (player.upgrades.has('long_flares') ? 1.45 : 1);
  const dx = -Math.sin(player.yaw) * Math.cos(player.pitch);
  const dy = Math.sin(player.pitch) + 0.18;
  const dz = -Math.cos(player.yaw) * Math.cos(player.pitch);
  const sx = player.x + dx * 0.65, sy = Math.max(0.5, player.y - 0.15), sz = player.z + dz * 0.65;

  const pool = spawnFlarePool(registry, sx, sy, sz, dur, dbl ? 1.9 : 1.65, 5.6, 0xff6d3b);
  player.activeFlares.push({ poolId: pool.id, x: sx, y: sy, z: sz, vx: dx * 10.5, vy: dy * 10.5, vz: dz * 10.5, landed: false });
  emitNoiseEvent(registry, sx, sz, 9.0, 0.45, 'A FLARE STRIKE', true);
  audio?.playFlareThrow();
  return true;
}

export function triggerInteraction(player, baths, registry, nightConfig, audio, onEscape) {
  if (player.dead || player.escaped) return false;
  if (baths.lift.unlocked && Math.hypot(player.x - baths.lift.x, player.z - baths.lift.z) < 2.9) {
    player.escaped = true;
    audio?.playLiftEscape();
    onEscape?.();
    return true;
  }
  for (const br of baths.breakers) {
    if (br.restored || Math.hypot(player.x - br.x, player.z - br.z) >= 2.6) continue;
    br.restored = true;
    player.stats.breakersRestored += 1;
    const p = registry.pools.find((x) => x.id === br.poolId);
    if (p) Object.assign(p, { kind: POOL_KINDS.BREAKER_RESTORED, brightness: 1.05, radius: 4.6, color: 0xffc66b, flicker: 0.03, fixed: true });
    emitNoiseEvent(registry, br.x, br.z, 15.0, 0.85, 'THE BREAKER CLUNK', true);
    if (nightConfig.haunting.id === 'blackout') {
      const deadEm = baths.emergencies.find((em) => !em.lit);
      if (deadEm) {
        deadEm.lit = true;
        const emPool = registry.pools.find((x) => x.id === deadEm.poolId);
        if (emPool) emPool.active = true;
      }
    }
    const allDone = player.stats.breakersRestored >= player.stats.breakersTotal;
    if (allDone && !baths.lift.unlocked) {
      baths.lift.unlocked = true;
      const lp = registry.pools.find((x) => x.id === baths.lift.poolId);
      if (lp) Object.assign(lp, { active: true, brightness: 1.5, color: 0xffd782 });
    }
    audio?.playBreakerClunk(allDone);
    return true;
  }
  for (const v of baths.valves) {
    if (v.cooldown > 0 || Math.hypot(player.x - v.x, player.z - v.z) >= 2.5) continue;
    v.cooldown = 18;
    emitNoiseEvent(registry, v.x, v.z, 24.0, 1.35, 'THE STEAM VALVE', false);
    audio?.playValveHiss();
    return true;
  }
  for (const m of baths.moths) {
    if (m.collected || Math.hypot(player.x - m.x, player.z - m.z) >= 2.2) continue;
    m.collected = true;
    player.stats.mothsCollected += 1;
    audio?.playMothChime();
    return true;
  }
  return false;
}

export function stepPlayer(player, inputState, dt, baths, registry, keeper, nightConfig, audio, callbacks) {
  if (player.dead || player.escaped) return;
  player.stats.elapsedSec += dt;
  player.flareCooldown = Math.max(0, player.flareCooldown - dt);
  player.shockCooldown = Math.max(0, player.shockCooldown - dt);
  player.damageFlash = Math.max(0, player.damageFlash - dt * 1.9);

  const keys = inputState.keys;
  player.yaw -= inputState.lookDx * 0.0023 - ((keys.has('ArrowLeft') ? 1 : 0) - (keys.has('ArrowRight') ? 1 : 0)) * 2.0 * dt;
  player.pitch = Math.max(-1.12, Math.min(1.05, player.pitch - inputState.lookDy * 0.0021 + ((keys.has('ArrowUp') ? 1 : 0) - (keys.has('ArrowDown') ? 1 : 0)) * 1.4 * dt));
  inputState.lookDx = inputState.lookDy = 0;

  const fwd = (keys.has('KeyW') ? 1 : 0) - (keys.has('KeyS') ? 1 : 0);
  const strafe = (keys.has('KeyD') ? 1 : 0) - (keys.has('KeyA') ? 1 : 0);
  const moving = fwd !== 0 || strafe !== 0;
  player.sprinting = moving && !player.crouching && (keys.has('ShiftLeft') || keys.has('ShiftRight'));

  const { gx, gz } = baths.worldToGrid(player.x, player.z);
  const underTile = baths.getTile(gx, gz);
  const inWater = underTile === 1 || underTile === 4;
  const onGlass = underTile === 5;

  let speed = player.crouching ? 2.15 : player.sprinting ? 5.15 : 3.45;
  if (inWater) speed *= nightConfig.flood.speedMult;
  if (player.sprinting && player.upgrades.has('steadier_hand')) speed *= 0.88;
  if (player.cranking) speed *= 0.55;

  if (moving) {
    const len = Math.hypot(fwd, strafe) || 1;
    const vx = (-Math.sin(player.yaw) * (fwd / len) + Math.cos(player.yaw) * (strafe / len)) * speed;
    const vz = (-Math.cos(player.yaw) * (fwd / len) - Math.sin(player.yaw) * (strafe / len)) * speed;
    const res = baths.resolveCircle(player.x + vx * dt, player.z + vz * dt, 0.4);
    player.x = res.x; player.z = res.z;
    player.bobPhase += dt * (player.sprinting ? 11.5 : player.crouching ? 5.2 : 7.8);
    player.stepTimer -= dt;
    if (player.stepTimer <= 0) {
      player.stepTimer = player.sprinting ? 0.34 : player.crouching ? 0.68 : 0.48;
      const bootNoise = player.upgrades.has('insulated_boots') ? 1.2 : 1.0;
      if (onGlass && !player.crouching) {
        emitNoiseEvent(registry, player.x, player.z, 19 * bootNoise, 1.15, 'BROKEN GLASS', true);
        audio?.playGlassCrunch();
      } else if (player.sprinting) {
        emitNoiseEvent(registry, player.x, player.z, (inWater ? nightConfig.flood.splashNoise : 12.5) * bootNoise, inWater ? 1.05 : 0.82, 'YOUR STEPS', true);
        audio?.playFootstep(inWater, true);
      } else {
        if (inWater && !player.crouching && nightConfig.flood.depth > 0.45) emitNoiseEvent(registry, player.x, player.z, 8.5 * bootNoise, 0.42, 'WADING WATER', true);
        audio?.playFootstep(inWater, false);
      }
    }
  }
  player.y += ((player.crouching ? 1.12 : 1.68) - player.y) * Math.min(1, dt * 10);

  // Dynamo crank [R]: charges battery, emits noise unless Silent Crank haunting.
  player.cranking = keys.has('KeyR');
  if (player.cranking) {
    const silent = nightConfig.haunting.id === 'silent_crank';
    const rate = (silent ? 14.5 : 24.0) * (player.upgrades.has('muffled_crank') ? 0.78 : 1.0);
    player.battery = Math.min(player.maxBattery, player.battery + rate * dt);
    player.crankAngle += dt * 12;
    if (silent) player.sanity = Math.max(0, player.sanity - 4.2 * dt);
    player.crankSoundTimer -= dt;
    if (player.crankSoundTimer <= 0) {
      player.crankSoundTimer = 0.42;
      player.stats.cranksUsed += 1;
      if (!silent) emitNoiseEvent(registry, player.x, player.z, player.upgrades.has('muffled_crank') ? 10.5 : 19.5, 1.08, 'THE CRANK', true);
      audio?.playCrankTick(silent);
    }
  }

  const lens = nightConfig.lens;
  if (player.lampOn) {
    player.battery = Math.max(0, player.battery - 2.65 * lens.batteryMult * dt);
    if (player.battery <= 0.01) { player.lampOn = false; audio?.playLampClick(false); }
  }

  const dx = -Math.sin(player.yaw) * Math.cos(player.pitch), dy = Math.sin(player.pitch), dz = -Math.cos(player.yaw) * Math.cos(player.pitch);
  const throwDist = lens.throwDist * (nightConfig.haunting.id === 'moth_swarm' ? 0.75 : 1.0);
  player.lampHit = baths.castLampRay(player.x, player.y - 0.08, player.z, dx, dy, dz, throwDist);

  let bright = 0;
  if (player.lampOn && player.battery > 0) {
    const lowFlk = player.battery < 16 ? (0.45 + 0.55 * Math.abs(Math.sin(player.stats.elapsedSec * 21))) : 1.0;
    const crkStut = lens.id === 'cracked' && Math.sin(player.stats.elapsedSec * 9.3) > 0.92 ? 0.35 : 1.0;
    bright = 1.38 * lens.attraction * lowFlk * crkStut;
  }
  updateLampPool(registry, player.lampHit, bright, lens.poolRadius * (nightConfig.haunting.id === 'moth_swarm' ? 1.25 : 1.0), lens.color, player.lampOn && bright > 0.05);

  for (let i = player.activeFlares.length - 1; i >= 0; i--) {
    const fl = player.activeFlares[i], pool = registry.pools.find((p) => p.id === fl.poolId);
    if (!pool) { player.activeFlares.splice(i, 1); continue; }
    if (!fl.landed) {
      fl.vy -= 14.5 * dt;
      if (baths.isWallAt(fl.x + fl.vx * dt, fl.z)) fl.vx *= -0.45; else fl.x += fl.vx * dt;
      if (baths.isWallAt(fl.x, fl.z + fl.vz * dt)) fl.vz *= -0.45; else fl.z += fl.vz * dt;
      fl.y += fl.vy * dt;
      if (fl.y <= baths.waterY + 0.08) { fl.y = baths.waterY + 0.08; fl.vx *= 0.25; fl.vz *= 0.25; fl.vy = 0; fl.landed = true; }
      pool.x = fl.x; pool.y = fl.y; pool.z = fl.z;
    }
  }

  for (const v of baths.valves) v.cooldown = Math.max(0, v.cooldown - dt);
  for (const m of baths.moths) {
    if (!m.collected && Math.hypot(player.x - m.x, player.z - m.z) < 1.35) {
      m.collected = true; player.stats.mothsCollected += 1; audio?.playMothChime();
    }
  }

  if (underTile === 4 && player.shockCooldown <= 0) {
    const dmg = player.upgrades.has('insulated_boots') ? 9 : 20;
    player.composure = Math.max(0, player.composure - dmg);
    player.stats.damageTaken += dmg; player.shockCooldown = 1.05; player.damageFlash = 0.85;
    audio?.playElectricShock();
    if (player.composure <= 0) { player.dead = true; player.causeOfDeath = 'SHOCKED IN LIVE FLOODWATER'; callbacks?.onDeath?.(player.causeOfDeath); return; }
  }
  if (nightConfig.haunting.id === 'counting_bells' && (player.bellTimer -= dt) <= 0) {
    player.bellTimer = 16;
    const pt = baths.pickPatrolPoint(player.x, player.z);
    emitNoiseEvent(registry, pt.x, pt.z, 34, 1.5, 'THE COUNTING BELL', false);
    audio?.playBellToll();
  }
  const fixedLight = isPositionInFixedLight(registry, player.x, player.z), distKeeper = Math.hypot(player.x - keeper.x, player.z - keeper.z);
  const thinMult = nightConfig.haunting.id === 'thin_sanity' ? 1.55 : 1, steadyMult = player.upgrades.has('steadier_hand') ? 0.7 : 1;
  if (fixedLight) player.sanity = Math.min(100, player.sanity + (nightConfig.haunting.id === 'red_emergency' ? 2.4 : 5.4) * dt);
  else if (!player.lampOn) player.sanity = Math.max(0, player.sanity - 3.6 * thinMult * steadyMult * lens.sanityMult * dt);
  else player.sanity = Math.max(0, player.sanity - 0.35 * (lens.sanityMult - 0.85) * dt);
  if (distKeeper < 6.5) player.sanity = Math.max(0, player.sanity - (1 - distKeeper / 6.5) * 4.8 * thinMult * dt);
  if ((player.whisperTimer -= dt) <= 0 && player.sanity < (nightConfig.haunting.id === 'thin_sanity' ? 68 : 48)) {
    player.activeWhisper = WHISPERS[Math.floor(player.stats.elapsedSec) % WHISPERS.length]; player.whisperTimer = 6.5;
  } else if (player.whisperTimer < 3.6) player.activeWhisper = '';
  if (player.sanity <= 0) { player.dead = true; player.causeOfDeath = 'LOST TO THE DARK'; callbacks?.onDeath?.(player.causeOfDeath); return; }

  player.interactTarget = null;
  const mirror = nightConfig.haunting.id === 'mirrored_signs' && player.sanity < 60;
  if (baths.lift.unlocked && Math.hypot(player.x - baths.lift.x, player.z - baths.lift.z) < 2.9) {
    player.interactTarget = 'lift';
    player.promptText = '[E] BOARD SERVICE LIFT — ESCAPE TO DAWN';
  } else {
    const nearBr = baths.breakers.find((b) => !b.restored && Math.hypot(player.x - b.x, player.z - b.z) < 2.6);
    const nearV = baths.valves.find((v) => v.cooldown <= 0 && Math.hypot(player.x - v.x, player.z - v.z) < 2.5);
    if (nearBr) {
      player.interactTarget = nearBr.id;
      const code = mirror ? nearBr.code.split('').reverse().join('') : nearBr.code;
      player.promptText = `[E] RESTORE BREAKER #${code} (${player.stats.breakersRestored}/${player.stats.breakersTotal})`;
    } else if (nearV) {
      player.interactTarget = nearV.id;
      player.promptText = '[E] OPEN STEAM VALVE — DECOY NOISE';
    } else if (baths.lift.unlocked) player.promptText = 'ALL BREAKERS LIVE — REACH THE SERVICE LIFT';
    else if (player.battery < 18) player.promptText = 'BATTERY CRITICAL — HOLD [R] TO CRANK (LOUD)';
    else if (distKeeper < 9.5 && player.lampOn) player.promptText = 'AIM THE POOL PAST IT — THEN WALK DARK';
    else if (!player.lampOn) player.promptText = 'WALKING DARK — SANITY DRAINING · [F] LAMP · [Q] FLARE';
    else player.promptText = `RESTORE BREAKERS (${player.stats.breakersRestored}/${player.stats.breakersTotal}) · [Q] FLARE DECOY`;
  }
}
