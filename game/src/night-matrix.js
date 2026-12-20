// night-matrix.js — Orthogonal 7,776-night generator, 23,328 stamps & lamp bench tradeoffs.
// 9 wings x 12 hauntings x 6 lamp lenses x 4 flood levels x 3 temperaments = 7,776 nights.

export const WINGS = Object.freeze([
  { id: 'tepidarium', code: 'W1', name: 'Tepidarium', breakers: 3, moths: 4, gridSize: 17, archetype: 'nave', wallTint: 0x163138, desc: 'Wide sunken bath nave flanked by mosaic alcoves.' },
  { id: 'cold_plunge', code: 'W2', name: 'Cold Plunge', breakers: 3, moths: 5, gridSize: 17, archetype: 'channels', wallTint: 0x122b36, desc: 'Twin flooded plunge channels linked by narrow catwalks.' },
  { id: 'steam_cloister', code: 'W3', name: 'Steam Cloister', breakers: 4, moths: 5, gridSize: 19, archetype: 'cloister', wallTint: 0x193337, desc: 'Colonnaded steam gallery with repeating stone arches.' },
  { id: 'laundry_cistern', code: 'W4', name: 'Laundry Cistern', breakers: 4, moths: 6, gridSize: 19, archetype: 'lanes', wallTint: 0x152e31, desc: 'Service aisles and sluice bays choked with dripping pipes.' },
  { id: 'mosaic_gallery', code: 'W5', name: 'Mosaic Gallery', breakers: 5, moths: 6, gridSize: 19, archetype: 'gallery', wallTint: 0x17353d, desc: 'Symmetrical tiled chambers beneath cracked skylights.' },
  { id: 'boiler_annex', code: 'W6', name: 'Boiler Annex', breakers: 5, moths: 6, gridSize: 21, archetype: 'annex', wallTint: 0x1b2f30, desc: 'Intersecting iron pipe halls with pressure valves.' },
  { id: 'hydrotherapy_ward', code: 'W7', name: 'Hydrotherapy Ward', breakers: 6, moths: 7, gridSize: 21, archetype: 'ward', wallTint: 0x142c33, desc: 'Treatment stalls opening onto a dark central basin.' },
  { id: 'filter_vault', code: 'W8', name: 'Filter Vault', breakers: 6, moths: 7, gridSize: 21, archetype: 'vault', wallTint: 0x11272e, desc: 'Baffled concrete chambers threaded with live conduits.' },
  { id: 'deep_basin', code: 'W9', name: 'Deep Basin', breakers: 7, moths: 8, gridSize: 23, archetype: 'rotunda', wallTint: 0x10252d, desc: 'Grand submerged rotunda with seven perimeter breakers.' },
]);

export const HAUNTINGS = Object.freeze([
  { id: 'blackout', name: 'Blackout', rule: 'Emergency fixtures start dead until breakers are restored.' },
  { id: 'moth_swarm', name: 'Moth Swarm', rule: 'Dense moths scatter the lamp beam (-25% throw, wider spill).' },
  { id: 'steam_surge', name: 'Steam Surge', rule: 'Thick mist diffuses light pools wider with softer peak lure.' },
  { id: 'mirrored_signs', name: 'Mirrored Signs', rule: 'Breaker codes and signs mirror when sanity drops under 60%.' },
  { id: 'counting_bells', name: 'Counting Bells', rule: 'Service bells toll every 16s in random rooms, yanking the entity.' },
  { id: 'live_flood', name: 'Live Flood', rule: 'Doubled electric cable tiles pulse lethal voltage through water.' },
  { id: 'glass_floors', name: 'Glass Floors', rule: 'Skylight shards coat walkways; walking uncrouched crunches loud.' },
  { id: 'short_battery', name: 'Short Battery', rule: 'Lamp cell holds 65% capacity, forcing earlier dynamo cranks.' },
  { id: 'thin_sanity', name: 'Thin Sanity', rule: 'Total darkness drains sanity 1.55x faster and whispers earlier.' },
  { id: 'double_flares', name: 'Double Flares', rule: 'Carry 2x flares, but each burns 40% shorter and hotter.' },
  { id: 'silent_crank', name: 'Silent Crank', rule: 'Dynamo crank makes almost no noise, charges 40% slower, costs sanity.' },
  { id: 'red_emergency', name: 'Red Emergency', rule: 'Crimson safety bulbs pull the Poolkeeper 1.32x harder, heal slower.' },
]);

export const LAMP_LENSES = Object.freeze([
  { id: 'narrow', name: 'Narrow Beam', throwDist: 23, poolRadius: 3.1, attraction: 1.38, batteryMult: 0.92, sanityMult: 1.0, spotAngle: 0.34, color: 0xffc86b, tradeoff: 'Long throw & strong lure / tight peripheral view' },
  { id: 'wide', name: 'Wide Flood', throwDist: 14, poolRadius: 5.4, attraction: 0.78, batteryMult: 1.36, sanityMult: 0.85, spotAngle: 0.64, color: 0xffd584, tradeoff: 'Wide room view & calmer sanity / high battery drain' },
  { id: 'red', name: 'Red Filter', throwDist: 13.5, poolRadius: 3.6, attraction: 0.56, batteryMult: 0.9, sanityMult: 1.22, spotAngle: 0.44, color: 0xe84855, tradeoff: '44% less entity attraction / short throw & sanity strain' },
  { id: 'moth_jar', name: 'Moth Jar', throwDist: 10.5, poolRadius: 4.5, attraction: 0.95, batteryMult: 0.25, sanityMult: 0.92, spotAngle: 0.72, color: 0xf4c977, tradeoff: 'Near-zero battery drain / close aura exposes body' },
  { id: 'cracked', name: 'Cracked Optic', throwDist: 20, poolRadius: 3.9, attraction: 1.46, batteryMult: 1.05, sanityMult: 1.15, spotAngle: 0.48, color: 0xffe09c, tradeoff: 'Strongest decoy hotspot / intermittent beam stutter' },
  { id: 'keepers', name: "Keeper's Lens", throwDist: 18, poolRadius: 4.0, attraction: 1.08, batteryMult: 1.0, sanityMult: 1.0, spotAngle: 0.46, color: 0xffbe55, tradeoff: 'Balanced brass Fresnel optic / crisp pool boundary' },
]);

export const FLOOD_LEVELS = Object.freeze([
  { id: 'ankle', name: 'Ankle Tide', depth: 0.14, speedMult: 1.0, splashNoise: 7.5, liveRatio: 0.05, reflectBoost: 0.85 },
  { id: 'knee', name: 'Knee Tide', depth: 0.32, speedMult: 0.93, splashNoise: 11.5, liveRatio: 0.08, reflectBoost: 1.0 },
  { id: 'waist', name: 'Waist Tide', depth: 0.54, speedMult: 0.84, splashNoise: 15.5, liveRatio: 0.11, reflectBoost: 1.15 },
  { id: 'surge', name: 'Surge Tide', depth: 0.74, speedMult: 0.78, splashNoise: 19.0, liveRatio: 0.14, reflectBoost: 1.28 },
]);

export const TEMPERAMENTS = Object.freeze([
  { id: 'patient', name: 'Patient', patrolSpeed: 2.05, stalkSpeed: 2.95, lungeSpeed: 4.65, searchSec: 7.5, lightRange: 30, flareBias: 1.32, noiseSense: 1.0, noiseWeight: 0.95, litLungeRange: 4.4, noiseLungeRange: 4.8, desc: 'Slow silent stalker; lingers long at faded pools.' },
  { id: 'hungry', name: 'Hungry', patrolSpeed: 2.4, stalkSpeed: 3.85, lungeSpeed: 5.35, searchSec: 4.8, lightRange: 34, flareBias: 1.58, noiseSense: 0.92, noiseWeight: 0.88, litLungeRange: 5.2, noiseLungeRange: 4.4, desc: 'Surges rapidly toward fresh beams and burning flares.' },
  { id: 'wary', name: 'Wary', patrolSpeed: 2.25, stalkSpeed: 3.3, lungeSpeed: 5.1, searchSec: 6.0, lightRange: 27, flareBias: 1.18, noiseSense: 1.28, noiseWeight: 1.28, litLungeRange: 5.8, noiseLungeRange: 6.2, desc: 'Sharp ear for cranks and steps; lunges fast if lit close.' },
]);

export const BENCH_UPGRADES = Object.freeze([
  { id: 'muffled_crank', name: 'Muffled Crank', cost: 4, pro: '45% quieter crank radius', con: '22% slower dynamo recharge' },
  { id: 'long_flares', name: 'Long-Burn Flares', cost: 5, pro: '45% longer flare burn time', con: '1 fewer max flare carried' },
  { id: 'insulated_boots', name: 'Insulated Boots', cost: 6, pro: '55% less live flood shock', con: '20% louder wet footsteps' },
  { id: 'steadier_hand', name: 'Steadier Hand', cost: 5, pro: '30% less dark sanity drain', con: '12% slower sprint speed' },
]);

export const STAMPS = Object.freeze(['escape', 'untouched', 'allMoths']);

export const MATRIX_DIMENSIONS = Object.freeze({
  wings: WINGS.length, hauntings: HAUNTINGS.length, lenses: LAMP_LENSES.length, floods: FLOOD_LEVELS.length, temperaments: TEMPERAMENTS.length, stampsPerNight: STAMPS.length,
  totalNights: WINGS.length * HAUNTINGS.length * LAMP_LENSES.length * FLOOD_LEVELS.length * TEMPERAMENTS.length,
  totalStamps: WINGS.length * HAUNTINGS.length * LAMP_LENSES.length * FLOOD_LEVELS.length * TEMPERAMENTS.length * STAMPS.length,
});

export function clampNightParams(p = {}) {
  const c = (v, m) => Math.max(0, Math.min(m - 1, Math.floor(Number(v) || 0)));
  return { wing: c(p.wing ?? 0, WINGS.length), haunting: c(p.haunting ?? 0, HAUNTINGS.length), lens: c(p.lens ?? 5, LAMP_LENSES.length), flood: c(p.flood ?? 1, FLOOD_LEVELS.length), temperament: c(p.temperament ?? 0, TEMPERAMENTS.length) };
}

export function computeNightIndex(params) {
  const p = clampNightParams(params);
  return ((((p.wing * HAUNTINGS.length + p.haunting) * LAMP_LENSES.length + p.lens) * FLOOD_LEVELS.length + p.flood) * TEMPERAMENTS.length + p.temperament);
}

export function decodeNightIndex(index) {
  const total = MATRIX_DIMENSIONS.totalNights;
  let r = ((Math.floor(Number(index) || 0) % total) + total) % total;
  const temperament = r % TEMPERAMENTS.length; r = Math.floor(r / TEMPERAMENTS.length);
  const flood = r % FLOOD_LEVELS.length; r = Math.floor(r / FLOOD_LEVELS.length);
  const lens = r % LAMP_LENSES.length; r = Math.floor(r / LAMP_LENSES.length);
  const haunting = r % HAUNTINGS.length;
  return { wing: Math.floor(r / HAUNTINGS.length), haunting, lens, flood, temperament };
}

export function deriveNightSeed(params, salt = 0) {
  let h = (computeNightIndex(params) + 1) * 0x9e3779b1 ^ ((salt >>> 0) * 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d);
  h = Math.imul(h ^ (h >>> 12), 0x297a2d39);
  return (h ^ (h >>> 15)) >>> 0;
}

export function buildNightConfig(params, salt = 0) {
  const p = clampNightParams(params);
  const nightIndex = computeNightIndex(p);
  return { params: p, nightIndex, nightNumber: nightIndex + 1, seed: deriveNightSeed(p, salt), wing: WINGS[p.wing], haunting: HAUNTINGS[p.haunting], lens: LAMP_LENSES[p.lens], flood: FLOOD_LEVELS[p.flood], temperament: TEMPERAMENTS[p.temperament] };
}

const STORAGE_KEY = 'lurelight_vesper_ledger_v1';

export function createDefaultLedgerStore() {
  return { selected: { wing: 0, haunting: 0, lens: 5, flood: 1, temperament: 0 }, mothsBank: 0, ownedUpgrades: [], equippedUpgrades: [], stampsByNight: {}, runsCompleted: 0, escapes: 0 };
}

export function loadLedgerStore() {
  const fb = createDefaultLedgerStore();
  if (typeof localStorage === 'undefined') return fb;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return fb;
    const p = JSON.parse(raw);
    return { ...fb, ...p, selected: clampNightParams(p.selected ?? fb.selected), ownedUpgrades: Array.isArray(p.ownedUpgrades) ? p.ownedUpgrades : [], equippedUpgrades: Array.isArray(p.equippedUpgrades) ? p.equippedUpgrades : [], stampsByNight: p.stampsByNight && typeof p.stampsByNight === 'object' ? p.stampsByNight : {} };
  } catch { return fb; }
}

export function saveLedgerStore(store) {
  if (typeof localStorage === 'undefined') return;
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(store)); } catch {}
}

export function countEarnedStamps(store) {
  return Object.values(store.stampsByNight || {}).reduce((n, list) => n + (Array.isArray(list) ? list.length : 0), 0);
}

export function recordNightOutcome(store, nightIndex, outcome) {
  store.runsCompleted += 1;
  store.mothsBank += outcome.mothsCollected || 0;
  const earnedNow = [];
  if (outcome.escaped) {
    store.escapes += 1;
    const key = String(nightIndex), prev = new Set(store.stampsByNight[key] || []);
    const add = (id) => { if (!prev.has(id)) earnedNow.push(id); prev.add(id); };
    add('escape');
    if (outcome.damageTaken <= 0) add('untouched');
    if (outcome.mothsCollected >= outcome.mothsTotal) add('allMoths');
    store.stampsByNight[key] = [...prev];
  }
  saveLedgerStore(store);
  return earnedNow;
}

export function toggleBenchUpgrade(store, upgradeId) {
  const spec = BENCH_UPGRADES.find((u) => u.id === upgradeId);
  if (!spec) return { ok: false, reason: 'unknown' };
  if (!store.ownedUpgrades.includes(upgradeId)) {
    if (store.mothsBank < spec.cost) return { ok: false, reason: 'need_moths' };
    store.mothsBank -= spec.cost; store.ownedUpgrades.push(upgradeId); store.equippedUpgrades.push(upgradeId);
    saveLedgerStore(store);
    return { ok: true, action: 'bought' };
  }
  const idx = store.equippedUpgrades.indexOf(upgradeId);
  if (idx >= 0) store.equippedUpgrades.splice(idx, 1); else store.equippedUpgrades.push(upgradeId);
  saveLedgerStore(store);
  return { ok: true, action: idx >= 0 ? 'unequipped' : 'equipped' };
}
