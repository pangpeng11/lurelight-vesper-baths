// dread-audio.js — Procedural WebAudio horror soundscape: drone, drips, wet steps, heartbeat & lift bell.
export function createDreadAudio() {
  let ctx = null, master = null, humGain = null, droneGain = null, noiseBuf = null, muted = false, ready = false, dripT = 1.6, heartT = 0.8, fltT = 0.5;
  const timers = [], later = (fn, ms) => { timers.push(setTimeout(fn, ms)); };
  function unlock() {
    if (ready) { if (ctx?.state === 'suspended') ctx.resume().catch(() => {}); return; }
    const C = typeof window !== 'undefined' && (window.AudioContext || window.webkitAudioContext); if (!C) return;
    try {
      ctx = new C(); master = ctx.createGain(); master.gain.value = muted ? 0 : 0.42; master.connect(ctx.destination);
      noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 1.5, ctx.sampleRate); const d = noiseBuf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      const dg = droneGain = ctx.createGain(), flt = ctx.createBiquadFilter(); dg.gain.value = 0.16; flt.type = 'lowpass'; flt.frequency.value = 165; dg.connect(flt); flt.connect(master);
      for (const f of [51.5, 77.2]) { const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f; o.connect(dg); o.start(); }
      humGain = ctx.createGain(); humGain.gain.value = 0.025; const hum = ctx.createOscillator(); hum.type = 'triangle'; hum.frequency.value = 120; hum.connect(humGain); humGain.connect(master); hum.start();
      ready = true;
    } catch { ready = false; }
  }
  const setMuted = (n) => { muted = Boolean(n); if (master && ctx) master.gain.setTargetAtTime(muted ? 0 : 0.42, ctx.currentTime, 0.03); return muted; };
  const noise = (dur, freq, q, gv, type = 'bandpass') => {
    if (!ready || muted || !ctx) return;
    const t = ctx.currentTime, src = ctx.createBufferSource(), flt = ctx.createBiquadFilter(), g = ctx.createGain();
    src.buffer = noiseBuf; flt.type = type; flt.frequency.setValueAtTime(freq, t); flt.Q.value = q;
    g.gain.setValueAtTime(gv, t); g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
    src.connect(flt); flt.connect(g); g.connect(master); src.start(t); src.stop(t + dur + 0.02);
  };
  const tone = (f0, f1, dur, gv, type = 'sine') => {
    if (!ready || muted || !ctx) return;
    const t = ctx.currentTime, o = ctx.createOscillator(), g = ctx.createGain(); o.type = type;
    o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    g.gain.setValueAtTime(gv, t); g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
    o.connect(g); g.connect(master); o.start(t); o.stop(t + dur + 0.02);
  };
  function stepAmbient(dt, dist, nearLight, inPlay) {
    if (!ready || muted || !inPlay) return;
    if (humGain && ctx) humGain.gain.setTargetAtTime(nearLight ? 0.055 : 0.015, ctx.currentTime, 0.2);
    if ((dripT -= dt) <= 0) { dripT = 1.4 + Math.random() * 3.2; const f = 780 + Math.random() * 520; tone(f, f * 1.68, 0.09, 0.08); }
    if (dist < 13 && (heartT -= dt) <= 0) { const p = Math.max(0, Math.min(1, 1 - dist / 13)), v = 0.14 + p * 0.34; heartT = 0.95 - p * 0.56; tone(68, 36, 0.11, v); later(() => tone(56, 30, 0.14, v * 0.72), 135); }
    if (nearLight && (fltT -= dt) <= 0) { fltT = 0.28 + Math.random() * 0.35; noise(0.07, 2600, 3.2, 0.035); }
  }
  // Pause/ledger/death/escape: the room tone ducks under the card and any
  // delayed chime still in flight is cancelled instead of firing over it.
  function setDucked(ducked) {
    if (ducked) { timers.forEach(clearTimeout); timers.length = 0; }
    if (!ready || !ctx) return;
    if (droneGain) droneGain.gain.setTargetAtTime(ducked ? 0.015 : 0.16, ctx.currentTime, 0.12);
    if (humGain) humGain.gain.setTargetAtTime(ducked ? 0.004 : 0.025, ctx.currentTime, 0.12);
  }
  return {
    unlock, setMuted, setDucked, toggleMute: () => setMuted(!muted), isMuted: () => muted, stepAmbient,
    playFootstep: (w, s) => w ? noise(s ? 0.17 : 0.12, s ? 920 : 620, 1.4, s ? 0.24 : 0.12) : noise(0.08, 320, 1.2, s ? 0.16 : 0.08, 'lowpass'),
    playGlassCrunch: () => { noise(0.18, 4200, 2.5, 0.28, 'highpass'); noise(0.11, 2100, 4, 0.18); },
    playLampClick: (on) => tone(on ? 1100 : 720, on ? 1600 : 420, 0.045, 0.14, 'square'),
    playCrankTick: (s) => { noise(0.055, 1600, 5, s ? 0.03 : 0.18); tone(220, 340, 0.06, s ? 0.02 : 0.09, 'sawtooth'); },
    playFlareThrow: () => { noise(0.32, 1850, 1.8, 0.24); tone(460, 140, 0.16, 0.12, 'triangle'); },
    playBreakerClunk: (done) => { tone(135, 58, 0.16, 0.28, 'square'); noise(0.12, 900, 2, 0.2); if (done) later(() => tone(523, 520, 0.9, 0.18), 160); },
    playValveHiss: () => noise(0.85, 2400, 0.9, 0.26),
    playMothChime: () => { tone(880, 1320, 0.22, 0.11); later(() => tone(1320, 1760, 0.26, 0.09), 90); },
    playElectricShock: () => { noise(0.24, 3100, 1.6, 0.3); tone(120, 62, 0.22, 0.25, 'sawtooth'); },
    playPoolkeeperGroan: (l) => tone(l ? 165 : 108, l ? 62 : 74, l ? 0.45 : 0.65, l ? 0.26 : 0.14, 'sawtooth'),
    playBellToll: () => { tone(418, 412, 1.4, 0.18); tone(836, 828, 0.9, 0.09, 'triangle'); },
    playLiftEscape: () => { tone(587, 584, 1.2, 0.2); tone(880, 876, 1, 0.12); noise(0.7, 280, 1.5, 0.16, 'lowpass'); },
    playDeathSting: () => { tone(92, 34, 0.85, 0.34, 'sawtooth'); noise(0.55, 650, 1.2, 0.28); },
  };
}
