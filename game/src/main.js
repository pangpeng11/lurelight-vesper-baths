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
  const canvas = document.getElementById('baths-canvas');
  const store = loadLedgerStore();
  const audio = createDreadAudio();
  const renderer = createBathsRenderer(canvas);
  const query = parseShotQuery();

  const state = { mode: 'cover', returnMode: 'cover', nightConfig: null, baths: null, registry: null, player: null, keeper: null, escapeStage: null, clockSec: 0, frozenShot: Boolean(query.shot) };

  function seedWorldLightPools(baths, registry, nightConfig) {
    for (const br of baths.breakers) {
      br.poolId = registerPool(registry, { kind: POOL_KINDS.BREAKER_SPARK, x: br.x, y: 1.6, z: br.z, brightness: 0.62, radius: 3.1, color: 0xff5a36, flicker: 0.35 }).id;
    }
    const emColor = nightConfig.haunting.id === 'red_emergency' ? 0xe63946 : 0xf05252;
    for (const em of baths.emergencies) {
      em.poolId = registerPool(registry, { kind: POOL_KINDS.EMERGENCY, x: em.x, y: 2.2, z: em.z, brightness: 0.92, radius: 4.5, color: emColor, active: em.lit, fixed: true }).id;
    }
    baths.lift.poolId = registerPool(registry, { kind: POOL_KINDS.LIFT_LAMP, x: baths.lift.x, y: 2.3, z: baths.lift.z + 0.9, brightness: 0.35, radius: 4.8, color: 0xffd782, active: false, fixed: true }).id;
  }

  function setupNight(params, seedSalt = query.seedSalt) {
    const nightConfig = buildNightConfig(params, seedSalt);
    const baths = generateVesperWing(nightConfig);
    const registry = createLightPoolRegistry();
    seedWorldLightPools(baths, registry, nightConfig);
    Object.assign(state, { nightConfig, baths, registry, player: createKeeperPlayer(nightConfig, store, baths.playerSpawn), keeper: createPoolkeeper(nightConfig, baths.keeperSpawn), escapeStage: null });
    renderer.loadWing(baths, nightConfig);
  }

  function setMode(nextMode) {
    state.mode = nextMode;
    ui.setScreen(nextMode);
    if (nextMode !== 'play' && document.pointerLockElement === canvas) try { document.exitPointerLock(); } catch {}
    if (nextMode === 'ledger') ui.renderLedger(store);
    if (nextMode === 'pause') ui.renderPause(state.nightConfig, audio.isMuted());
  }

  function startPlay() {
    state.frozenShot = false;
    audio.unlock();
    if (state.mode === 'cover' || !state.player || state.player.dead || state.player.escaped) setupNight(store.selected);
    setMode('play');
    ui.updateHud(state.player, state.keeper, state.nightConfig, audio.isMuted());
  }

  function restartNight() {
    state.frozenShot = false;
    audio.unlock();
    setupNight(store.selected);
    setMode('play');
    ui.updateHud(state.player, state.keeper, state.nightConfig, audio.isMuted());
  }

  function triggerDeath(cause) {
    state.player.dead = true;
    state.player.causeOfDeath = cause || 'TAKEN IN THE LIGHT';
    recordNightOutcome(store, state.nightConfig.nightIndex, { escaped: false, mothsCollected: state.player.stats.mothsCollected, mothsTotal: state.player.stats.mothsTotal, damageTaken: state.player.stats.damageTaken });
    audio.playDeathSting();
    setMode('death');
    ui.renderDeath(state.player, state.nightConfig);
  }

  function triggerEscape() {
    state.player.escaped = true;
    const earnedNow = recordNightOutcome(store, state.nightConfig.nightIndex, { escaped: true, mothsCollected: state.player.stats.mothsCollected, mothsTotal: state.player.stats.mothsTotal, damageTaken: state.player.stats.damageTaken });
    const { x: lx, z: lz } = state.baths.lift;
    Object.assign(state.keeper, { x: lx - 0.06, z: lz + 2.02, yaw: Math.PI - 0.14, reachAmount: 0.4 });
    state.escapeStage = { camX: lx - 0.78, camY: 1.66, camZ: lz - 1.28, yaw: Math.PI - 0.22, pitch: 0.02, doorClosed: 0.64, handInGap: true };
    setMode('escape');
    ui.renderEscape(state.player, state.nightConfig, earnedNow);
  }

  const toggleMute = () => {
    audio.toggleMute();
    if (state.mode === 'pause') ui.renderPause(state.nightConfig, audio.isMuted());
    if (state.mode === 'play') ui.updateHud(state.player, state.keeper, state.nightConfig, audio.isMuted());
  };

  const ui = createNightLedgerUI({
    onStartNight: startPlay,
    onOpenLedger: () => { state.returnMode = state.mode === 'ledger' ? state.returnMode : state.mode; setMode('ledger'); },
    onCloseLedger: () => setMode(state.returnMode === 'play' ? 'play' : 'cover'),
    onLaunchSelectedNight: () => { saveLedgerStore(store); restartNight(); },
    onSelectParam: (axis, idx) => { store.selected = { ...store.selected, [axis]: idx }; saveLedgerStore(store); ui.renderLedger(store); },
    onRandomNight: () => { store.selected = decodeNightIndex((computeNightIndex(store.selected) + 419 + Math.floor(Math.random() * 1300)) % MATRIX_DIMENSIONS.totalNights); saveLedgerStore(store); ui.renderLedger(store); },
    onToggleUpgrade: (id) => { toggleBenchUpgrade(store, id); ui.renderLedger(store); },
    onResume: () => setMode('play'),
    onRestartNight: restartNight,
    onToggleMute: toggleMute,
    onNextNight: () => { store.selected = decodeNightIndex((state.nightConfig.nightIndex + 1) % MATRIX_DIMENSIONS.totalNights); saveLedgerStore(store); restartNight(); },
  });

  const input = createInputController(canvas, {
    canPointerLock: () => state.mode === 'play',
    onToggleLamp: () => {
      if (state.mode !== 'play' || state.player.dead) return;
      audio.unlock();
      if (!state.player.lampOn && state.player.battery <= 0.5) { audio.playLampClick(false); return; }
      state.player.lampOn = !state.player.lampOn;
      audio.playLampClick(state.player.lampOn);
    },
    onThrowFlare: () => { if (state.mode === 'play') { audio.unlock(); throwFlare(state.player, state.registry, state.nightConfig, audio); } },
    onInteract: () => { if (state.mode === 'play') { audio.unlock(); triggerInteraction(state.player, state.baths, state.registry, state.nightConfig, audio, triggerEscape); } },
    onToggleCrouch: () => { if (state.mode === 'play') state.player.crouching = !state.player.crouching; },
    onToggleLedger: () => { if (state.mode === 'ledger') setMode(state.returnMode === 'play' ? 'play' : 'cover'); else { state.returnMode = state.mode; setMode('ledger'); } },
    onTogglePause: () => { if (state.mode === 'play') setMode('pause'); else if (state.mode === 'pause') setMode('play'); else if (state.mode === 'ledger') setMode(state.returnMode === 'play' ? 'play' : 'cover'); },
    onToggleMute: toggleMute,
  });

  function stepSimulation(dt) {
    if (state.mode !== 'play' || state.frozenShot) return;
    stepPoolsAndNoise(state.registry, dt, state.nightConfig.haunting);
    stepPlayer(state.player, input.state, dt, state.baths, state.registry, state.keeper, state.nightConfig, audio, { onDeath: triggerDeath });
    if (state.player.dead || state.player.escaped) return;

    const aiStep = stepPoolkeeper(state.keeper, dt, state.registry, state.player, state.baths, state.nightConfig, {
      onStateChange: (next) => { if (next === POOLKEEPER_STATES.LUNGE_PLAYER) audio.playPoolkeeperGroan(true); else if (next === POOLKEEPER_STATES.STALK_POOL) audio.playPoolkeeperGroan(false); },
      onStrikePlayer: (k) => {
        state.player.composure = Math.max(0, state.player.composure - 40);
        state.player.stats.damageTaken += 40; state.player.damageFlash = 0.95;
        const dx = state.player.x - k.x, dz = state.player.z - k.z, len = Math.hypot(dx, dz) || 1;
        const pushed = state.baths.resolveCircle(state.player.x + (dx / len) * 1.6, state.player.z + (dz / len) * 1.6, 0.4);
        state.player.x = pushed.x; state.player.z = pushed.z;
        audio.playPoolkeeperGroan(true);
        if (state.player.composure <= 0) triggerDeath('TAKEN IN THE LIGHT');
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
    stagePillarShot(query.shot, game);
    renderer.renderFrame(state, 1.8);
    window.addEventListener('resize', () => { renderer.resize(); renderer.renderFrame(state, 1.8); });
  } else {
    stagePillarShot('1', game);
    state.frozenShot = false;
    window.addEventListener('resize', () => renderer.resize());
    let lastTs = performance.now();
    renderer.renderer.setAnimationLoop((now) => {
      const dt = Math.min(0.1, Math.max(0.001, (now - lastTs) / 1000));
      lastTs = now; state.clockSec += dt;
      if (state.mode === 'cover') state.player.yaw = -0.38 + Math.sin(state.clockSec * 0.28) * 0.04;
      stepSimulation(dt);
      renderer.renderFrame(state, state.clockSec);
    });
  }
  window.__LURELIGHT__ = game;
  return game;
}

createLurelightGame();
