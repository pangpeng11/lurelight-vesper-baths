// dread-audio.js — 100% procedural WebAudio horror soundscape for Vesper Baths.
// Generates subterranean drone, drips, ballast hum, wet footsteps, glass crunch, crank ratchet,
// flare hiss, proximity heartbeat, breaker clunk, steam valve hiss and service lift bell.

export function createDreadAudio() {
  let ctx = null, master = null, humGain = null, noiseBuf = null;
  let muted = false, ready = false, dripTimer = 1.6, heartTimer = 0.8, flutterTimer = 0.5;

  function unlock() {
    if (ready) { if (ctx?.state === 'suspended') ctx.resume().catch(() => {}); return; }
    const Ctor = typeof window !== 'undefined' && (window.AudioContext || window.webkitAudioContext);
    if (!Ctor) return;
    try {
      ctx = new Ctor();
      master = ctx.createGain(); master.gain.value = muted ? 0 : 0.42; master.connect(ctx.destination);
      noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 1.5, ctx.sampleRate);
      const d = noiseBuf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;

      const droneGain = ctx.createGain(); droneGain.gain.value = 0.16;
      const flt = ctx.createBiquadFilter(); flt.type = 'lowpass'; flt.frequency.value = 165;
      droneGain.connect(flt); flt.connect(master);
      for (const f of [51.5, 77.2]) { const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f; o.connect(droneGain); o.start(); }

      humGain = ctx.createGain(); humGain.gain.value = 0.025;
      const hum = ctx.createOscillator(); hum.type = 'triangle'; hum.frequency.value = 120; hum.connect(humGain); humGain.connect(master); hum.start();
      ready = true;
    } catch { ready = false; }
  }

  const setMuted = (next) => { muted = Boolean(next); if (master && ctx) master.gain.setTargetAtTime(muted ? 0 : 0.42, ctx.currentTime, 0.03); return muted; };
  const noise = (dur, freq, q, gainVal, type = 'bandpass') => {
    if (!ready || muted || !ctx) return;
    const t = ctx.currentTime, src = ctx.createBufferSource(); src.buffer = noiseBuf;
    const flt = ctx.createBiquadFilter(); flt.type = type; flt.frequency.setValueAtTime(freq, t); flt.Q.value = q;
    const g = ctx.createGain(); g.gain.setValueAtTime(gainVal, t); g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
    src.connect(flt); flt.connect(g); g.connect(master); src.start(t); src.stop(t + dur + 0.02);
  };
  const tone = (f0, f1, dur, gainVal, type = 'sine') => {
    if (!ready || muted || !ctx) return;
    const t = ctx.currentTime, o = ctx.createOscillator(); o.type = type;
    o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    const g = ctx.createGain(); g.gain.setValueAtTime(gainVal, t); g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
    o.connect(g); g.connect(master); o.start(t); o.stop(t + dur + 0.02);
  };

  function stepAmbient(dt, keeperDist, nearLight, inPlay) {
    if (!ready || muted || !inPlay) return;
    if (humGain && ctx) humGain.gain.setTargetAtTime(nearLight ? 0.055 : 0.015, ctx.currentTime, 0.2);
    if ((dripTimer -= dt) <= 0) { dripTimer = 1.4 + Math.random() * 3.2; const f = 780 + Math.random() * 520; tone(f, f * 1.68, 0.09, 0.08); }
    if (keeperDist < 13 && (heartTimer -= dt) <= 0) {
      const p = Math.max(0, Math.min(1, 1 - keeperDist / 13)); heartTimer = 0.95 - p * 0.56;
      const v = 0.14 + p * 0.34; tone(68, 36, 0.11, v); setTimeout(() => tone(56, 30, 0.14, v * 0.72), 135);
    }
    if (nearLight && (flutterTimer -= dt) <= 0) { flutterTimer = 0.28 + Math.random() * 0.35; noise(0.07, 2600, 3.2, 0.035); }
  }

  return {
    unlock, setMuted, toggleMute: () => setMuted(!muted), isMuted: () => muted, stepAmbient,
    playFootstep: (wet, s) => wet ? noise(s ? 0.17 : 0.12, s ? 920 : 620, 1.4, s ? 0.24 : 0.12) : noise(0.08, 320, 1.2, s ? 0.16 : 0.08, 'lowpass'),
    playGlassCrunch: () => { noise(0.18, 4200, 2.5, 0.28, 'highpass'); noise(0.11, 2100, 4.0, 0.18); },
    playLampClick: (on) => tone(on ? 1100 : 720, on ? 1600 : 420, 0.045, 0.14, 'square'),
    playCrankTick: (s) => { noise(0.055, 1600, 5.0, s ? 0.03 : 0.18); tone(220, 340, 0.06, s ? 0.02 : 0.09, 'sawtooth'); },
    playFlareThrow: () => { noise(0.32, 1850, 1.8, 0.24); tone(460, 140, 0.16, 0.12, 'triangle'); },
    playBreakerClunk: (done) => { tone(135, 58, 0.16, 0.28, 'square'); noise(0.12, 900, 2, 0.2); if (done) setTimeout(() => tone(523, 520, 0.9, 0.18), 160); },
    playValveHiss: () => noise(0.85, 2400, 0.9, 0.26),
    playMothChime: () => { tone(880, 1320, 0.22, 0.11); setTimeout(() => tone(1320, 1760, 0.26, 0.09), 90); },
    playElectricShock: () => { noise(0.24, 3100, 1.6, 0.3); tone(120, 62, 0.22, 0.25, 'sawtooth'); },
    playPoolkeeperGroan: (l) => tone(l ? 165 : 108, l ? 62 : 74, l ? 0.45 : 0.65, l ? 0.26 : 0.14, 'sawtooth'),
    playBellToll: () => { tone(418, 412, 1.4, 0.18); tone(836, 828, 0.9, 0.09, 'triangle'); },
    playLiftEscape: () => { tone(587, 584, 1.2, 0.2); tone(880, 876, 1.0, 0.12); noise(0.7, 280, 1.5, 0.16, 'lowpass'); },
    playDeathSting: () => { tone(92, 34, 0.85, 0.34, 'sawtooth'); noise(0.55, 650, 1.2, 0.28); },
  };
}
