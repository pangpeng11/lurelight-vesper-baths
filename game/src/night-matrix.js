// night-matrix.js — 7,776-night matrix, 23,328 stamps, bench tradeoffs.
const { floor, imul, max, min } = Math;
const mapRows = (keys, rows) => Object.freeze(rows.map((r) => Object.fromEntries(keys.map((k, i) => [k, r[i]]))));
export const WINGS = mapRows(['id', 'code', 'name', 'breakers', 'moths', 'gridSize', 'archetype', 'wallTint', 'desc'], [
  ['tepidarium', 'W1', 'Tepidarium', 3, 4, 17, 'nave', 0x262627, 'Sunken bath nave, tiled alcoves.'],
  ['cold_plunge', 'W2', 'Cold Plunge', 3, 5, 17, 'channels', 0x222324, 'Twin plunge channels, narrow catwalks.'],
  ['steam_cloister', 'W3', 'Steam Cloister', 4, 5, 19, 'cloister', 0x282726, 'Steam gallery, repeating stone arches.'],
  ['laundry_cistern', 'W4', 'Laundry Cistern', 4, 6, 19, 'lanes', 0x252524, 'Service aisles, sluice bays, dripping pipes.'],
  ['mosaic_gallery', 'W5', 'Mosaic Gallery', 5, 6, 19, 'gallery', 0x29292a, 'Dry tile island in a flooded colonnade.'],
  ['boiler_annex', 'W6', 'Boiler Annex', 5, 6, 21, 'annex', 0x2b2927, 'Iron pipe halls, pressure valves.'],
  ['hydrotherapy_ward', 'W7', 'Hydrotherapy Ward', 6, 7, 21, 'ward', 0x242425, 'Treatment stalls round a dark basin.'],
  ['filter_vault', 'W8', 'Filter Vault', 6, 7, 21, 'vault', 0x212122, 'Concrete chambers, live conduits.'],
  ['deep_basin', 'W9', 'Deep Basin', 7, 8, 23, 'rotunda', 0x1f2021, 'Submerged rotunda, seven breakers.'],
]);
export const HAUNTINGS = mapRows(['id', 'name', 'rule'], [
  ['blackout', 'Blackout', 'Emergency lights dead until breakers live.'],
  ['moth_swarm', 'Moth Swarm', 'Moths scatter the beam (-25% throw).'],
  ['steam_surge', 'Steam Surge', 'Mist spreads pools wider, softer lure.'],
  ['mirrored_signs', 'Mirrored Signs', 'Codes mirror under 60% sanity.'],
  ['counting_bells', 'Counting Bells', 'Bells toll every 16s, yanking it.'],
  ['live_flood', 'Live Flood', 'Doubled live cables in the water.'],
  ['glass_floors', 'Glass Floors', 'Glass shards; uncrouched steps crunch.'],
  ['short_battery', 'Short Battery', 'Lamp cell at 65%; crank sooner.'],
  ['thin_sanity', 'Thin Sanity', 'Dark drains sanity 1.55x faster.'],
  ['double_flares', 'Double Flares', '2x flares, 40% shorter burn.'],
  ['silent_crank', 'Silent Crank', 'Near-silent crank, slower, costs sanity.'],
  ['ember_emergency', 'Ember Emergency', 'Ember bulbs pull it 1.32x harder.'],
]);
export const LAMP_LENSES = mapRows(['id', 'name', 'throwDist', 'poolRadius', 'attraction', 'batteryMult', 'sanityMult', 'spotAngle', 'color', 'tradeoff'], [
  ['narrow', 'Narrow Beam', 23, 3.1, 1.38, .92, 1.0, .34, 0xffc86b, 'Long throw, strong lure / tight view'],
  ['wide', 'Wide Flood', 14, 5.4, .78, 1.36, .85, .64, 0xffd584, 'Wide view, calmer / high drain'],
  ['ember', 'Ember Filter', 13.5, 3.6, .56, .9, 1.22, .44, 0xc97b24, '44% less lure / short throw'],
  ['moth_jar', 'Moth Jar', 10.5, 4.5, .95, .25, .92, .72, 0xf4c977, 'Near-zero drain / aura exposes you'],
  ['cracked', 'Cracked Optic', 20, 3.9, 1.46, 1.05, 1.15, .48, 0xffe09c, 'Strongest decoy / beam stutters'],
  ['keepers', "Keeper's Lens", 18, 4.0, 1.08, 1.0, 1.0, .46, 0xffbe55, 'Balanced optic, crisp pool edge'],
]);
export const FLOOD_LEVELS = mapRows(['id', 'name', 'depth', 'speedMult', 'splashNoise', 'liveRatio', 'shockRadius', 'reflectBoost'], [
  ['ankle', 'Ankle Tide', .14, 1.0, 7.5, .05, .95, .85],
  ['knee', 'Knee Tide', .32, .93, 11.5, .08, 1.12, 1.0],
  ['waist', 'Waist Tide', .54, .84, 15.5, .11, 1.32, 1.15],
  ['surge', 'Surge Tide', .74, .78, 19.0, .14, 1.55, 1.28],
]);
export const TEMPERAMENTS = mapRows(['id', 'name', 'patrolSpeed', 'stalkSpeed', 'lungeSpeed', 'searchSec', 'lightRange', 'flareBias', 'noiseSense', 'noiseWeight', 'litLungeRange', 'noiseLungeRange', 'desc'], [
  ['patient', 'Patient', 2.05, 2.95, 4.65, 7.5, 30, 1.32, 1.0, .95, 4.4, 4.8, 'Slow, silent; lingers at dead pools.'],
  ['hungry', 'Hungry', 2.4, 3.85, 5.35, 4.8, 34, 1.58, .92, .88, 5.2, 4.4, 'Surges at fresh beams and flares.'],
  ['wary', 'Wary', 2.25, 3.3, 5.1, 6.0, 27, 1.18, 1.28, 1.28, 5.8, 6.2, 'Sharp ear; lunges if lit close.'],
]);
export const BENCH_UPGRADES = mapRows(['id', 'name', 'cost', 'pro', 'con'], [
  ['muffled_crank', 'Muffled Crank', 4, '45% quieter crank', '22% slower charge'],
  ['long_flares', 'Long-Burn Flares', 5, '45% longer flare burn', '1 fewer max flare'],
  ['insulated_boots', 'Insulated Boots', 6, '55% less flood shock', '20% louder wet steps'],
  ['steadier_hand', 'Steadier Hand', 5, '30% less dark drain', '12% slower sprint'],
]);
export const STAMPS = Object.freeze(['escape', 'untouched', 'allMoths']);
export const MATRIX_DIMENSIONS = Object.freeze({
  wings: WINGS.length, hauntings: HAUNTINGS.length, lenses: LAMP_LENSES.length, floods: FLOOD_LEVELS.length, temperaments: TEMPERAMENTS.length, stampsPerNight: STAMPS.length,
  totalNights: WINGS.length * HAUNTINGS.length * LAMP_LENSES.length * FLOOD_LEVELS.length * TEMPERAMENTS.length,
  totalStamps: WINGS.length * HAUNTINGS.length * LAMP_LENSES.length * FLOOD_LEVELS.length * TEMPERAMENTS.length * STAMPS.length,
});
export function clampNightParams(p = {}) {
  const c = (v, m) => max(0, min(m - 1, floor(Number(v) || 0)));
  return { wing: c(p.wing ?? 0, WINGS.length), haunting: c(p.haunting ?? 0, HAUNTINGS.length), lens: c(p.lens ?? 5, LAMP_LENSES.length), flood: c(p.flood ?? 1, FLOOD_LEVELS.length), temperament: c(p.temperament ?? 0, TEMPERAMENTS.length) };
}
export function computeNightIndex(params) {
  const p = clampNightParams(params);
  return ((((p.wing * HAUNTINGS.length + p.haunting) * LAMP_LENSES.length + p.lens) * FLOOD_LEVELS.length + p.flood) * TEMPERAMENTS.length + p.temperament);
}
export function decodeNightIndex(index) {
  const total = MATRIX_DIMENSIONS.totalNights;
  let r = ((floor(Number(index) || 0) % total) + total) % total;
  const temperament = r % TEMPERAMENTS.length; r = floor(r / TEMPERAMENTS.length);
  const flood = r % FLOOD_LEVELS.length; r = floor(r / FLOOD_LEVELS.length);
  const lens = r % LAMP_LENSES.length; r = floor(r / LAMP_LENSES.length);
  return { wing: floor(r / HAUNTINGS.length), haunting: r % HAUNTINGS.length, lens, flood, temperament };
}
export function deriveNightSeed(params, salt = 0) {
  let h = (computeNightIndex(params) + 1) * 0x9e3779b1 ^ ((salt >>> 0) * 0x85ebca6b);
  h = imul(h ^ (h >>> 15), 0x2c1b3c6d); h = imul(h ^ (h >>> 12), 0x297a2d39);
  return (h ^ (h >>> 15)) >>> 0;
}
export function buildNightConfig(params, salt = 0) {
  const p = clampNightParams(params), nightIndex = computeNightIndex(p);
  return { params: p, nightIndex, nightNumber: nightIndex + 1, seed: deriveNightSeed(p, salt), wing: WINGS[p.wing], haunting: HAUNTINGS[p.haunting], lens: LAMP_LENSES[p.lens], flood: FLOOD_LEVELS[p.flood], temperament: TEMPERAMENTS[p.temperament] };
}
const STORAGE_KEY = 'lurelight_vesper_ledger_v1';
export const createDefaultLedgerStore = () => ({ selected: { wing: 0, haunting: 0, lens: 5, flood: 1, temperament: 0 }, mothsBank: 0, ownedUpgrades: [], equippedUpgrades: [], stampsByNight: {}, runsCompleted: 0, escapes: 0 });
export function loadLedgerStore() {
  const fb = createDefaultLedgerStore();
  if (typeof localStorage === 'undefined') return fb;
  try {
    const raw = localStorage.getItem(STORAGE_KEY); if (!raw) return fb;
    const p = JSON.parse(raw);
    return { ...fb, ...p, selected: clampNightParams(p.selected ?? fb.selected), ownedUpgrades: Array.isArray(p.ownedUpgrades) ? p.ownedUpgrades : [], equippedUpgrades: Array.isArray(p.equippedUpgrades) ? p.equippedUpgrades : [], stampsByNight: p.stampsByNight && typeof p.stampsByNight === 'object' ? p.stampsByNight : {} };
  } catch { return fb; }
}
export function saveLedgerStore(store) { if (typeof localStorage !== 'undefined') try { localStorage.setItem(STORAGE_KEY, JSON.stringify(store)); } catch {} }
export const countEarnedStamps = (store) => Object.values(store.stampsByNight || {}).reduce((n, l) => n + (Array.isArray(l) ? l.length : 0), 0);
export function recordNightOutcome(store, nightIndex, outcome) {
  store.runsCompleted += 1; store.mothsBank += outcome.mothsCollected || 0;
  const earnedNow = [];
  if (outcome.escaped) {
    store.escapes += 1; const key = String(nightIndex), prev = new Set(store.stampsByNight[key] || []);
    const add = (id) => { if (!prev.has(id)) earnedNow.push(id); prev.add(id); };
    add('escape'); if (outcome.damageTaken <= 0) add('untouched'); if (outcome.mothsCollected >= outcome.mothsTotal) add('allMoths');
    store.stampsByNight[key] = [...prev];
  }
  saveLedgerStore(store); return earnedNow;
}
export function toggleBenchUpgrade(store, upgradeId) {
  const spec = BENCH_UPGRADES.find((u) => u.id === upgradeId);
  if (!spec) return { ok: false, reason: 'unknown' };
  if (!store.ownedUpgrades.includes(upgradeId)) {
    if (store.mothsBank < spec.cost) return { ok: false, reason: 'need_moths' };
    store.mothsBank -= spec.cost; store.ownedUpgrades.push(upgradeId); store.equippedUpgrades.push(upgradeId);
    saveLedgerStore(store); return { ok: true, action: 'bought' };
  }
  const idx = store.equippedUpgrades.indexOf(upgradeId);
  if (idx >= 0) store.equippedUpgrades.splice(idx, 1); else store.equippedUpgrades.push(upgradeId);
  saveLedgerStore(store); return { ok: true, action: idx >= 0 ? 'unequipped' : 'equipped' };
}
