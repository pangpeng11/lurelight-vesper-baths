// dread-audio.js — Procedural WebAudio: drone, drips, steps, heartbeat, bell.
export function createDreadAudio() {
  let ctx = null, master = null, humGain = null, droneGain = null, noiseBuf = null, muted = false, ducked = false, ready = false, dripT = 1.6, heartT = .8, fltT = .5;
  const timers = [], later = (fn, ms) => { timers.push(setTimeout(fn, ms)); };
  function unlock() {
    if (ready) { if (ctx?.state === 'suspended') ctx.resume().catch(() => {}); return; }
    const C = typeof window !== 'undefined' && (window.AudioContext || window.webkitAudioContext); if (!C) return;
    try {
      ctx = new C(); master = ctx.createGain(); master.gain.value = muted ? 0 : .42; master.connect(ctx.destination);
      noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 1.5, ctx.sampleRate); const d = noiseBuf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      const dg = droneGain = ctx.createGain(), flt = ctx.createBiquadFilter(); dg.gain.value = .16; flt.type = 'lowpass'; flt.frequency.value = 165; dg.connect(flt); flt.connect(master);
      for (const f of [51.5, 77.2]) { const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f; o.connect(dg); o.start(); }
      humGain = ctx.createGain(); humGain.gain.value = .025; const hum = ctx.createOscillator(); hum.type = 'triangle'; hum.frequency.value = 120; hum.connect(humGain); humGain.connect(master); hum.start();
      ready = true;
    } catch { ready = false; }
  }
  const setMuted = (n) => { muted = Boolean(n); if (master && ctx) master.gain.setTargetAtTime(muted ? 0 : .42, ctx.currentTime, .03); return muted; };
  const noise = (dur, freq, q, gv, type = 'bandpass') => {
    if (!ready || muted || !ctx) return;
    const t = ctx.currentTime, src = ctx.createBufferSource(), flt = ctx.createBiquadFilter(), g = ctx.createGain();
    src.buffer = noiseBuf; flt.type = type; flt.frequency.setValueAtTime(freq, t); flt.Q.value = q;
    g.gain.setValueAtTime(gv, t); g.gain.exponentialRampToValueAtTime(.0008, t + dur);
    src.connect(flt); flt.connect(g); g.connect(master); src.start(t); src.stop(t + dur + .02);
  };
  const tone = (f0, f1, dur, gv, type = 'sine') => {
    if (!ready || muted || !ctx) return;
    const t = ctx.currentTime, o = ctx.createOscillator(), g = ctx.createGain(); o.type = type;
    o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    g.gain.setValueAtTime(gv, t); g.gain.exponentialRampToValueAtTime(.0008, t + dur);
    o.connect(g); g.connect(master); o.start(t); o.stop(t + dur + .02);
  };
  function stepAmbient(dt, dist, nearLight, inPlay) {
    if (!ready || muted || !inPlay) return;
    if (humGain && ctx) humGain.gain.setTargetAtTime(nearLight ? .055 : .015, ctx.currentTime, .2);
    if ((dripT -= dt) <= 0) { dripT = 1.4 + Math.random() * 3.2; const f = 780 + Math.random() * 520; tone(f, f * 1.68, .09, .08); }
    if (dist < 13 && (heartT -= dt) <= 0) { const p = Math.max(0, Math.min(1, 1 - dist / 13)), v = .14 + p * .34; heartT = .95 - p * .56; tone(68, 36, .11, v); later(() => tone(56, 30, .14, v * .72), 135); }
    if (nearLight && (fltT -= dt) <= 0) { fltT = .28 + Math.random() * .35; noise(.07, 2600, 3.2, .035); }
  }
  function setDucked(next) {
    ducked = Boolean(next);
    if (ducked) { timers.forEach(clearTimeout); timers.length = 0; }
    if (!ready || !ctx) return;
    if (droneGain) droneGain.gain.setTargetAtTime(ducked ? .015 : .16, ctx.currentTime, .12);
    if (humGain) humGain.gain.setTargetAtTime(ducked ? .004 : .025, ctx.currentTime, .12);
  }
  return {
    unlock, setMuted, setDucked, toggleMute: () => setMuted(!muted), isMuted: () => muted, isDucked: () => ducked, stepAmbient,
    playFootstep: (w, s) => w ? noise(s ? .17 : .12, s ? 920 : 620, 1.4, s ? .24 : .12) : noise(.08, 320, 1.2, s ? .16 : .08, 'lowpass'),
    playGlassCrunch: () => { noise(.18, 4200, 2.5, .28, 'highpass'); noise(.11, 2100, 4, .18); },
    playLampClick: (on) => tone(on ? 1100 : 720, on ? 1600 : 420, .045, .14, 'square'),
    playCrankTick: (s) => { noise(.055, 1600, 5, s ? .03 : .18); tone(220, 340, .06, s ? .02 : .09, 'sawtooth'); },
    playFlareThrow: () => { noise(.32, 1850, 1.8, .24); tone(460, 140, .16, .12, 'triangle'); },
    playBreakerClunk: (done) => { tone(135, 58, .16, .28, 'square'); noise(.12, 900, 2, .2); if (done) later(() => tone(523, 520, .9, .18), 160); },
    playValveHiss: () => noise(.85, 2400, .9, .26),
    playMothChime: () => { tone(880, 1320, .22, .11); later(() => tone(1320, 1760, .26, .09), 90); },
    playElectricShock: () => { noise(.24, 3100, 1.6, .3); tone(120, 62, .22, .25, 'sawtooth'); },
    playPoolkeeperGroan: (l) => tone(l ? 165 : 108, l ? 62 : 74, l ? .45 : .65, l ? .26 : .14, 'sawtooth'),
    playBellToll: () => { tone(418, 412, 1.4, .18); tone(836, 828, .9, .09, 'triangle'); },
    playLiftEscape: () => { tone(587, 584, 1.2, .2); tone(880, 876, 1, .12); noise(.7, 280, 1.5, .16, 'lowpass'); },
    playDeathSting: () => { tone(92, 34, .85, .34, 'sawtooth'); noise(.55, 650, 1.2, .28); },
  };
}
