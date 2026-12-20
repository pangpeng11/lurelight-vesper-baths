// main.js — LURELIGHT game orchestrator.
// Static import order puts signature systems first for clear outline & architecture:
// poolkeeper-ai -> light-pools -> night-matrix -> vesper-baths -> keeper-player -> dread-audio -> UI -> renderer.

import { createPoolkeeper, stepPoolkeeper, POOLKEEPER_STATES } from './poolkeeper-ai.js';
import { createLightPoolRegistry, registerPool, stepPoolsAndNoise, isPositionInFixedLight, POOL_KINDS } from './light-pools.js';
import { buildNightConfig, computeNightIndex, decodeNightIndex, loadLedgerStore, saveLedgerStore, recordNightOutcome, toggleBenchUpgrade, MATRIX_DIMENSIONS } from './night-matrix.js';
import { generateVesperWing } from './vesper-baths.js';
import { createKeeperPlayer, createInputController, stepPlayer, throwFlare, triggerInteraction } from './keeper-player.js';
import { createDreadAudio } from './dread-audio.js';
import { createNightLedgerUI } from './night-ledger-ui.js';
import { createBathsRenderer } from './baths-renderer.js';
import { parseShotQuery, stagePillarShot } from './shot-director.js';

export function createLurelightGame() {
  const canvas = document.getElementById('baths-canvas'), store = loadLedgerStore(), audio = createDreadAudio(), renderer = createBathsRenderer(canvas), query = parseShotQuery();
  const state = { mode: 'cover', returnMode: 'cover', seedSalt: query.seedSalt, nightConfig: null, baths: null, registry: null, player: null, keeper: null, escapeStage: null, clockSec: 0, frozenShot: Boolean(query.shot) };

  function seedWorldLightPools(baths, registry, cfg) {
    for (const br of baths.breakers) br.poolId = registerPool(registry, { kind: POOL_KINDS.BREAKER_SPARK, x: br.x, y: 1.6, z: br.z, brightness: 0.62, radius: 3.1, color: 0xe69b38, flicker: 0.35 }).id;
    const emColor = cfg.haunting.id === 'ember_emergency' ? 0xd98022 : 0xe8a440;
    for (const em of baths.emergencies) em.poolId = registerPool(registry, { kind: POOL_KINDS.EMERGENCY, x: em.x, y: 2.2, z: em.z, brightness: 0.92, radius: 4.5, color: emColor, active: em.lit, fixed: true }).id;
    baths.lift.poolId = registerPool(registry, { kind: POOL_KINDS.LIFT_LAMP, x: baths.lift.x, y: 2.3, z: baths.lift.z + 0.9, brightness: 0.35, radius: 4.8, color: 0xffe49c, active: false, fixed: true }).id;
  }

  function setupNight(params, seedSalt = query.seedSalt) {
    state.seedSalt = seedSalt;
    const nightConfig = buildNightConfig(params, seedSalt), baths = generateVesperWing(nightConfig), registry = createLightPoolRegistry();
    seedWorldLightPools(baths, registry, nightConfig);
    Object.assign(state, { nightConfig, baths, registry, player: createKeeperPlayer(nightConfig, store, baths.playerSpawn), keeper: createPoolkeeper(nightConfig, baths.keeperSpawn), escapeStage: null });
    renderer.loadWing(baths, nightConfig);
  }

  const lockPointer = () => { if (canvas.requestPointerLock) try { canvas.requestPointerLock()?.catch?.(() => {}); } catch {} };

  function setMode(next) {
    state.mode = next; ui.setScreen(next);
    if (next !== 'play' && document.pointerLockElement === canvas) try { document.exitPointerLock(); } catch {}
    audio.setDucked(next !== 'play');
    if (next === 'ledger') ui.renderLedger(store, state.seedSalt);
    if (next === 'pause') ui.renderPause(state.nightConfig, audio.isMuted());
  }

  // Ledger/pause always hand you back to the screen you came from (pause,
  // death and escape keep their run); only a fresh cover return goes to cover.
  function closeLedger() {
    const back = state.returnMode || 'cover';
    setMode(back);
    if (back === 'play') { lockPointer(); ui.updateHud(state.player, state.keeper, state.nightConfig, audio.isMuted()); }
  }

  function startPlay() {
    state.frozenShot = false; audio.unlock();
    if (state.mode === 'cover' || !state.player || state.player.dead || state.player.escaped) setupNight(store.selected);
    setMode('play'); lockPointer();
    ui.updateHud(state.player, state.keeper, state.nightConfig, audio.isMuted());
  }

  function restartNight() {
    state.frozenShot = false; audio.unlock(); setupNight(store.selected); setMode('play'); lockPointer();
    ui.updateHud(state.player, state.keeper, state.nightConfig, audio.isMuted());
  }

  function triggerDeath(cause) {
    const p = state.player; p.dead = true; p.causeOfDeath = cause || 'TAKEN IN THE LIGHT';
    recordNightOutcome(store, state.nightConfig.nightIndex, { escaped: false, ...p.stats });
    audio.playDeathSting(); setMode('death'); ui.renderDeath(p, state.nightConfig, state.keeper);
  }

  function triggerEscape() {
    const p = state.player, { x: lx, z: lz } = state.baths.lift; p.escaped = true;
    const earnedNow = recordNightOutcome(store, state.nightConfig.nightIndex, { escaped: true, ...p.stats });
    Object.assign(state.keeper, { x: lx + 0.28, z: lz + 1.88, yaw: Math.PI - 0.58, reachAmount: 0.88, headTilt: 0.16 });
    state.escapeStage = { camX: lx - 0.68, camY: 1.62, camZ: lz - 1.38, yaw: Math.PI - 0.22, pitch: 0.02, doorClosed: 0.64, handInGap: true };
    setMode('escape'); ui.renderEscape(p, state.nightConfig, earnedNow, state.keeper);
  }

  const toggleMute = () => {
    audio.toggleMute();
    if (state.mode === 'pause') ui.renderPause(state.nightConfig, audio.isMuted());
    if (state.mode === 'play') ui.updateHud(state.player, state.keeper, state.nightConfig, audio.isMuted());
  };

  const ui = createNightLedgerUI({
    onStartNight: startPlay,
    onOpenLedger: () => { if (state.mode !== 'ledger') state.returnMode = state.mode; setMode('ledger'); },
    onCloseLedger: closeLedger,
    onLaunchSelectedNight: () => { saveLedgerStore(store); restartNight(); },
    onSelectParam: (axis, idx) => { store.selected = { ...store.selected, [axis]: idx }; saveLedgerStore(store); ui.renderLedger(store, state.seedSalt); },
    onRandomNight: () => { store.selected = decodeNightIndex((computeNightIndex(store.selected) + 419 + Math.floor(Math.random() * 1300)) % MATRIX_DIMENSIONS.totalNights); saveLedgerStore(store); ui.renderLedger(store, state.seedSalt); },
    onToggleUpgrade: (id) => { toggleBenchUpgrade(store, id); ui.renderLedger(store, state.seedSalt); },
    onResume: () => { setMode('play'); lockPointer(); }, onRestartNight: restartNight, onToggleMute: toggleMute,
    onNextNight: () => { store.selected = decodeNightIndex((state.nightConfig.nightIndex + 1) % MATRIX_DIMENSIONS.totalNights); saveLedgerStore(store); restartNight(); },
  });

  const input = createInputController(canvas, {
    canPointerLock: () => state.mode === 'play',
    onToggleLamp: () => { if (state.mode !== 'play' || state.player.dead) return; audio.unlock(); if (!state.player.lampOn && state.player.battery <= 0.5) return audio.playLampClick(false); state.player.lampOn = !state.player.lampOn; audio.playLampClick(state.player.lampOn); },
    onThrowFlare: () => { if (state.mode === 'play') { audio.unlock(); throwFlare(state.player, state.registry, state.nightConfig, audio); } },
    onInteract: () => { if (state.mode === 'play') { audio.unlock(); triggerInteraction(state.player, state.baths, state.registry, state.nightConfig, audio, triggerEscape); } },
    onToggleCrouch: () => { if (state.mode === 'play') state.player.crouching = !state.player.crouching; },
    onToggleLedger: () => { if (state.mode === 'ledger') closeLedger(); else { state.returnMode = state.mode; setMode('ledger'); } },
    onTogglePause: () => { if (state.mode === 'play') setMode('pause'); else if (state.mode === 'pause') { setMode('play'); lockPointer(); } else if (state.mode === 'ledger') closeLedger(); },
    onToggleMute: toggleMute,
  });

  function stepSimulation(dt) {
    if (state.mode !== 'play' || state.frozenShot) return;
    stepPoolsAndNoise(state.registry, dt, state.nightConfig.haunting);
    stepPlayer(state.player, input.state, dt, state.baths, state.registry, state.keeper, state.nightConfig, audio, { onDeath: triggerDeath });
    if (state.player.dead || state.player.escaped) return;
    const aiStep = stepPoolkeeper(state.keeper, dt, state.registry, state.player, state.baths, state.nightConfig, {
      onStateChange: (n) => { if (n === POOLKEEPER_STATES.LUNGE_PLAYER) audio.playPoolkeeperGroan(true); else if (n === POOLKEEPER_STATES.STALK_POOL) audio.playPoolkeeperGroan(false); },
      onStrikePlayer: (k) => {
        const p = state.player; p.composure = Math.max(0, p.composure - 40); p.stats.damageTaken += 40; p.damageFlash = 0.95;
        const dx = p.x - k.x, dz = p.z - k.z, len = Math.hypot(dx, dz) || 1, pushed = state.baths.resolveCircle(p.x + (dx / len) * 1.6, p.z + (dz / len) * 1.6, 0.4);
        p.x = pushed.x; p.z = pushed.z; audio.playPoolkeeperGroan(true);
        if (p.composure <= 0) triggerDeath('TAKEN IN THE LIGHT');
      },
    });
    audio.stepAmbient(dt, aiStep.distPlayer, Boolean(isPositionInFixedLight(state.registry, state.player.x, state.player.z) || state.player.lampOn), true);
    ui.updateHud(state.player, state.keeper, state.nightConfig, audio.isMuted());
  }

  const game = {
    state, store, renderer, ui, audio, input, setupNight, setMode, startPlay, restartNight, triggerDeath, triggerEscape, stepSimulation,
    computeSelectedIndex: () => computeNightIndex(store.selected),
    throwFlareNow: () => throwFlare(state.player, state.registry, state.nightConfig, audio),
    interactNow: () => triggerInteraction(state.player, state.baths, state.registry, state.nightConfig, audio, triggerEscape),
  };

  if (query.shot) {
    stagePillarShot(query.shot, game); renderer.renderFrame(state, 1.8);
    window.addEventListener('resize', () => { renderer.resize(); renderer.renderFrame(state, 1.8); });
  } else {
    stagePillarShot('1', game, { ...store.selected }); state.frozenShot = false;
    window.addEventListener('resize', () => renderer.resize());
    let lastTs = performance.now();
    renderer.renderer.setAnimationLoop((now) => {
      const dt = Math.min(0.1, Math.max(0.001, (now - lastTs) / 1000)); lastTs = now; state.clockSec += dt;
      if (state.mode === 'cover') state.player.yaw = -0.36 + Math.sin(state.clockSec * 0.28) * 0.035;
      stepSimulation(dt); renderer.renderFrame(state, state.clockSec);
    });
  }
  window.__LURELIGHT__ = game;
  return game;
}

createLurelightGame();
