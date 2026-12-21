// main.js — LURELIGHT game orchestrator.
import { createPoolkeeper, stepPoolkeeper, POOLKEEPER_STATES } from './poolkeeper-ai.js';
import { createLightPoolRegistry, registerPool, stepPoolsAndNoise, isPositionInFixedLight, POOL_KINDS } from './light-pools.js';
import { buildNightConfig, computeNightIndex, decodeNightIndex, loadLedgerStore, saveLedgerStore, recordNightOutcome, toggleBenchUpgrade, MATRIX_DIMENSIONS } from './night-matrix.js';
import { generateVesperWing } from './vesper-baths.js';
import { createKeeperPlayer, createInputController, stepPlayer, throwFlare, triggerInteraction, lockPointerRaw } from './keeper-player.js';
import { createDreadAudio } from './dread-audio.js';
import { createNightLedgerUI } from './night-ledger-ui.js';
import { createBathsRenderer } from './baths-renderer.js';
import { parseShotQuery, stagePillarShot } from './shot-director.js';
const { PI, floor, hypot, max, min, random, sin } = Math;
export function createLurelightGame() {
  const canvas = document.getElementById('baths-canvas'), store = loadLedgerStore(), audio = createDreadAudio(), renderer = createBathsRenderer(canvas), query = parseShotQuery();
  const state = { mode: 'cover', returnMode: 'cover', seedSalt: query.seedSalt, nightConfig: null, baths: null, registry: null, player: null, keeper: null, escapeStage: null, clockSec: 0, frozenShot: Boolean(query.shot) };
  const st = state;
  function seedWorldLightPools(baths, registry, cfg) {
    const reg = (o, spec) => { o.poolId = registerPool(registry, spec).id; };
    for (const br of baths.breakers) reg(br, { kind: POOL_KINDS.BREAKER_SPARK, x: br.x, y: 1.6, z: br.z, brightness: .62, radius: 3.1, color: 0xe69b38, flicker: .35 });
    const emColor = cfg.haunting.id === 'ember_emergency' ? 0xd98022 : 0xe8a440;
    for (const em of baths.emergencies) reg(em, { kind: POOL_KINDS.EMERGENCY, x: em.x, y: 2.2, z: em.z, brightness: .92, radius: 4.5, color: emColor, active: em.lit, fixed: true });
    reg(baths.lift, { kind: POOL_KINDS.LIFT_LAMP, x: baths.lift.x, y: 2.3, z: baths.lift.z + .9, brightness: .35, radius: 4.8, color: 0xffe49c, active: false, fixed: true });
  }
  function setupNight(params, seedSalt = query.seedSalt) {
    st.seedSalt = seedSalt;
    const nightConfig = buildNightConfig(params, seedSalt), baths = generateVesperWing(nightConfig), registry = createLightPoolRegistry();
    seedWorldLightPools(baths, registry, nightConfig);
    Object.assign(state, { nightConfig, baths, registry, player: createKeeperPlayer(nightConfig, store, baths.playerSpawn), keeper: createPoolkeeper(nightConfig, baths.keeperSpawn), escapeStage: null });
    renderer.loadWing(baths, nightConfig);
  }
  const lockPointer = () => { if (canvas.requestPointerLock) lockPointerRaw(canvas); };
  function setMode(next) {
    st.mode = next; ui.setScreen(next);
    if (next !== 'play' && document.pointerLockElement === canvas) try { document.exitPointerLock(); } catch {}
    audio.setDucked(next !== 'play');
    if (next === 'ledger') ui.renderLedger(store, st.seedSalt);
    if (next === 'pause') ui.renderPause(st.nightConfig, audio.isMuted());
  }
  function closeLedger() {
    const back = st.returnMode || 'cover';
    setMode(back);
    if (back === 'play') { lockPointer(); ui.updateHud(st.player, st.keeper, st.nightConfig, audio.isMuted()); }
  }
  function startPlay() {
    st.frozenShot = false; audio.unlock();
    if (st.mode === 'cover' || !st.player || st.player.dead || st.player.escaped) setupNight(store.selected);
    setMode('play'); lockPointer();
    ui.updateHud(st.player, st.keeper, st.nightConfig, audio.isMuted());
  }
  function restartNight() {
    st.frozenShot = false; audio.unlock(); setupNight(store.selected); setMode('play'); lockPointer();
    ui.updateHud(st.player, st.keeper, st.nightConfig, audio.isMuted());
  }
  function triggerDeath(cause) {
    const p = st.player; p.dead = true; p.causeOfDeath = cause || 'TAKEN IN THE LIGHT';
    recordNightOutcome(store, st.nightConfig.nightIndex, { escaped: false, ...p.stats });
    audio.playDeathSting(); setMode('death'); ui.renderDeath(p, st.nightConfig, st.keeper);
  }
  function triggerEscape() {
    const p = st.player, { x: lx, z: lz } = st.baths.lift; p.escaped = true;
    const earnedNow = recordNightOutcome(store, st.nightConfig.nightIndex, { escaped: true, ...p.stats });
    Object.assign(st.keeper, { x: lx + .02, z: lz + 1.88, yaw: PI - .34, reachAmount: .88, headTilt: .16 });
    st.escapeStage = { camX: lx - .68, camY: 1.62, camZ: lz - 1.38, yaw: PI - .22, pitch: .02, doorClosed: .64, handInGap: true };
    setMode('escape'); ui.renderEscape(p, st.nightConfig, earnedNow, st.keeper);
  }
  const toggleMute = () => {
    audio.toggleMute();
    if (st.mode === 'pause') ui.renderPause(st.nightConfig, audio.isMuted());
    if (st.mode === 'play') ui.updateHud(st.player, st.keeper, st.nightConfig, audio.isMuted());
  };
  const ui = createNightLedgerUI({
    onStartNight: startPlay,
    onOpenLedger: () => { if (st.mode !== 'ledger') st.returnMode = st.mode; setMode('ledger'); },
    onCloseLedger: closeLedger,
    onLaunchSelectedNight: () => { saveLedgerStore(store); restartNight(); },
    onSelectParam: (axis, idx) => { store.selected = { ...store.selected, [axis]: idx }; saveLedgerStore(store); ui.renderLedger(store, st.seedSalt); },
    onRandomNight: () => { store.selected = decodeNightIndex((computeNightIndex(store.selected) + 419 + floor(random() * 1300)) % MATRIX_DIMENSIONS.totalNights); saveLedgerStore(store); ui.renderLedger(store, st.seedSalt); },
    onToggleUpgrade: (id) => { toggleBenchUpgrade(store, id); ui.renderLedger(store, st.seedSalt); },
    onResume: () => { setMode('play'); lockPointer(); }, onRestartNight: restartNight, onToggleMute: toggleMute,
    onNextNight: () => { store.selected = decodeNightIndex((st.nightConfig.nightIndex + 1) % MATRIX_DIMENSIONS.totalNights); saveLedgerStore(store); restartNight(); },
  });
  const input = createInputController(canvas, {
    canPointerLock: () => st.mode === 'play',
    onToggleLamp: () => { if (st.mode !== 'play' || st.player.dead) return; audio.unlock(); if (!st.player.lampOn && st.player.battery <= .5) return audio.playLampClick(false); st.player.lampOn = !st.player.lampOn; audio.playLampClick(st.player.lampOn); },
    onThrowFlare: () => { if (st.mode === 'play') { audio.unlock(); throwFlare(st.player, st.registry, st.nightConfig, audio); } },
    onInteract: () => { if (st.mode === 'play') { audio.unlock(); triggerInteraction(st.player, st.baths, st.registry, st.nightConfig, audio, triggerEscape); } },
    onToggleCrouch: () => { if (st.mode === 'play') st.player.crouching = !st.player.crouching; },
    onToggleLedger: () => { if (st.mode === 'ledger') closeLedger(); else { st.returnMode = st.mode; setMode('ledger'); } },
    onTogglePause: () => { if (st.mode === 'play') setMode('pause'); else if (st.mode === 'pause') { setMode('play'); lockPointer(); } else if (st.mode === 'ledger') closeLedger(); },
    onToggleMute: toggleMute,
  });
  function stepSimulation(dt) {
    if (st.mode !== 'play' || st.frozenShot) return;
    stepPoolsAndNoise(st.registry, dt, st.nightConfig.haunting);
    stepPlayer(st.player, input.state, dt, st.baths, st.registry, st.keeper, st.nightConfig, audio, { onDeath: triggerDeath });
    if (st.player.dead || st.player.escaped) return;
    const aiStep = stepPoolkeeper(st.keeper, dt, st.registry, st.player, st.baths, st.nightConfig, {
      onStateChange: (n) => { if (n === POOLKEEPER_STATES.LUNGE_PLAYER) audio.playPoolkeeperGroan(true); else if (n === POOLKEEPER_STATES.STALK_POOL) audio.playPoolkeeperGroan(false); },
      onStrikePlayer: (k) => {
        const p = st.player; p.composure = max(0, p.composure - 40); p.stats.damageTaken += 40; p.damageFlash = .95;
        const dx = p.x - k.x, dz = p.z - k.z, len = hypot(dx, dz) || 1, pushed = st.baths.resolveCircle(p.x + (dx / len) * 1.6, p.z + (dz / len) * 1.6, .4);
        p.x = pushed.x; p.z = pushed.z; audio.playPoolkeeperGroan(true);
        if (p.composure <= 0) triggerDeath('TAKEN IN THE LIGHT');
      },
    });
    audio.stepAmbient(dt, aiStep.distPlayer, Boolean(isPositionInFixedLight(st.registry, st.player.x, st.player.z) || st.player.lampOn), true);
    ui.updateHud(st.player, st.keeper, st.nightConfig, audio.isMuted());
  }
  const game = {
    state, store, renderer, ui, audio, input, setupNight, setMode, startPlay, restartNight, triggerDeath, triggerEscape, stepSimulation,
    computeSelectedIndex: () => computeNightIndex(store.selected),
    throwFlareNow: () => throwFlare(st.player, st.registry, st.nightConfig, audio),
    interactNow: () => triggerInteraction(st.player, st.baths, st.registry, st.nightConfig, audio, triggerEscape),
  };
  if (query.shot) {
    stagePillarShot(query.shot, game); renderer.renderFrame(state, 1.8);
    window.addEventListener('resize', () => { renderer.resize(); renderer.renderFrame(state, 1.8); });
  } else {
    stagePillarShot('1', game, { ...store.selected }); st.frozenShot = false;
    window.addEventListener('resize', () => renderer.resize());
    let lastTs = performance.now();
    renderer.renderer.setAnimationLoop((now) => {
      const dt = min(.1, max(.001, (now - lastTs) / 1000)); lastTs = now; st.clockSec += dt;
      if (st.mode === 'cover') st.player.yaw = -.36 + sin(st.clockSec * .28) * .035;
      stepSimulation(dt); renderer.renderFrame(state, st.clockSec);
    });
  }
  window.__LURELIGHT__ = game;
  return game;
}
createLurelightGame();
