// night-ledger-ui.js — HUD, 7,776-night ledger, lamp bench, summaries.
import { WINGS, HAUNTINGS, LAMP_LENSES, FLOOD_LEVELS, TEMPERAMENTS, BENCH_UPGRADES, MATRIX_DIMENSIONS, buildNightConfig, countEarnedStamps } from './night-matrix.js';
const { floor, max, round } = Math;
const fmtTime = (s) => `${String(floor(max(0, s) / 60)).padStart(2, '0')}:${String(floor(max(0, s)) % 60).padStart(2, '0')}`;
const fmtNight = (n) => `#${String(n).padStart(4, '0')} / ${MATRIX_DIMENSIONS.totalNights.toLocaleString('en-US')}`;
const btn = (id, cls, txt) => `<button type="button" class="${cls}" id="${id}">${txt}</button>`;
const stampsRow = (set, mb = '') => `<div class="stamp-row"${mb}>${[['escape', 'ESCAPE'], ['untouched', 'UNTOUCHED'], ['allMoths', 'ALL MOTHS']].map(([k, l]) => `<div class="stamp-pill ${set.has(k) ? 'earned' : ''}">${set.has(k) ? '★ ' : ''}${l}</div>`).join('')}</div>`;
export function createNightLedgerUI(handlers) {
  const $ = (id) => document.getElementById(id);
  const screens = { cover: $('cover-overlay'), hud: $('hud-overlay'), ledger: $('ledger-overlay'), pause: $('pause-overlay'), death: $('death-overlay'), escape: $('escape-overlay') };
  const els = Object.fromEntries('sanityVeil:sanity-veil damageFlash:damage-flash wingName:hud-wing-name nightMeta:hud-night-meta threatLine:hud-threat-line breakers:hud-breakers moths:hud-moths audioTag:hud-audio-tag crosshair:hud-crosshair whisper:hud-whisper prompt:hud-prompt barBattery:bar-battery valBattery:val-battery barSanity:bar-sanity valSanity:val-sanity barComposure:bar-composure valComposure:val-composure flares:hud-flares stance:hud-stance srStatus:sr-status crState:cr-state crBat:cr-bat crBatV:cr-bat-v crSan:cr-san crSanV:cr-san-v crMeta:cr-meta crHabits:cr-habits habits:hud-habits'.split(' ').map((e) => { const [k, id] = e.split(':'); return [k, $(id)]; }));
  $('btn-enter-baths')?.addEventListener('click', () => handlers.onStartNight?.());
  $('btn-open-ledger')?.addEventListener('click', () => handlers.onOpenLedger?.());
  const bind = (root, map) => Object.entries(map).forEach(([sel, fn]) => root.querySelector(sel)?.addEventListener('click', fn));
  const setScreen = (mode) => Object.entries(screens).forEach(([k, el]) => el.classList.toggle('hidden', k !== (mode === 'play' ? 'hud' : mode)));
  const setBar = (b, v, pct) => { b.style.width = `${pct}%`; v.textContent = `${pct}%`; };
  const updateCoverReadout = (p, k) => {
    if (!els.crBat || !p) return;
    setBar(els.crBat, els.crBatV, round((p.battery / p.maxBattery) * 100));
    setBar(els.crSan, els.crSanV, round(p.sanity));
    if (els.crState && k) els.crState.textContent = k.honestState || 'IT IS WATCHING YOUR POOL';
    if (els.crMeta) els.crMeta.textContent = `FLARES ${p.flares} · BREAKERS ${p.stats.breakersRestored}/${p.stats.breakersTotal}`;
    if (els.crHabits) els.crHabits.textContent = k?.habitsLine || '';
  };
  const updateHud = (p, k, cfg, muted) => {
    const s = p.stats;
    els.wingName.textContent = `${cfg.wing.code} · ${cfg.wing.name.toUpperCase()}`;
    els.nightMeta.textContent = `NIGHT ${fmtNight(cfg.nightNumber)} · ${cfg.haunting.name.toUpperCase()}`;
    els.threatLine.textContent = k.honestState; els.threatLine.dataset.level = k.honestLevel;
    if (els.habits) { els.habits.textContent = k.habitsLine || ''; els.habits.classList.toggle('hidden', !k.habitsLine); }
    els.breakers.textContent = `BREAKERS ${s.breakersRestored}/${s.breakersTotal}`;
    els.moths.textContent = `MOTHS ${s.mothsCollected}/${s.mothsTotal}`;
    els.audioTag.textContent = muted ? '[M] MUTED' : '[M] SOUND ON';
    setBar(els.barBattery, els.valBattery, round((p.battery / p.maxBattery) * 100));
    setBar(els.barSanity, els.valSanity, round(p.sanity));
    setBar(els.barComposure, els.valComposure, round(p.composure));
    els.flares.textContent = `FLARES: ${'●'.repeat(p.flares)}${'○'.repeat(max(0, p.maxFlares - p.flares))} [Q]`;
    const st = p.cranking && p.battery >= p.maxBattery - .01 ? 'BATTERY FULL' : p.cranking ? 'CRANKING (LOUD)' : p.crouching ? 'CROUCH (QUIET)' : p.sprinting ? 'SPRINT (LOUD)' : 'WALK';
    els.stance.textContent = `${st} · ${p.lampOn ? 'LAMP ON [F]' : 'DARK [F]'} · [R] CRANK`;
    els.prompt.textContent = p.promptText; els.crosshair.classList.toggle('interactable', Boolean(p.interactTarget));
    els.whisper.textContent = p.activeWhisper || ''; els.whisper.style.opacity = p.activeWhisper ? '0.82' : '0';
    els.sanityVeil.style.opacity = String((max(0, (55 - p.sanity) / 55) * .92).toFixed(2));
    els.damageFlash.style.opacity = String(p.damageFlash.toFixed(2));
  };
  const renderLedger = (store, seedSalt = 0) => {
    const cfg = buildNightConfig(store.selected, seedSalt), d = MATRIX_DIMENSIONS;
    const seedHex = `0x${cfg.seed.toString(16).toUpperCase().padStart(8, '0')}`;
    const earned = new Set(store.stampsByNight[String(cfg.nightIndex)] || []);
    const axis = (title, key, list, sel, fn) => `<div class="axis-block"><div class="axis-title"><span>${title}</span><span>${sel + 1}/${list.length}</span></div><div class="axis-chips">${list.map((it, i) => `<button type="button" class="chip-btn ${i === sel ? 'active' : ''}" data-axis="${key}" data-idx="${i}">${fn(it)}</button>`).join('')}</div></div>`;
    screens.ledger.innerHTML = `<div class="ledger-shell">
      <div class="ledger-head">
        <div><h2 class="ledger-title">NIGHT LEDGER &amp; LAMP BENCH</h2><p class="ledger-formula">${d.wings} WINGS × ${d.hauntings} HAUNTINGS × ${d.lenses} LENSES × ${d.floods} FLOODS × ${d.temperaments} TEMPERAMENTS</p></div>
        <div class="ledger-hero-box"><div class="ledger-giant">${d.totalNights.toLocaleString('en-US')}</div><div class="ledger-hero-meta"><div class="ledger-night-num" id="ledger-night-index">NIGHT #${String(cfg.nightNumber).padStart(4, '0')}</div><div class="ledger-stamp-totals" id="ledger-seed-val">SEED ${seedHex} · ${countEarnedStamps(store).toLocaleString('en-US')} / ${d.totalStamps.toLocaleString('en-US')} STAMPS</div></div></div>
      </div>
      <div class="ledger-body">
        <div>
          ${axis('WING', 'wing', WINGS, cfg.params.wing, (w) => `${w.code} ${w.name} (${w.breakers}B)`)}
          ${axis('HAUNTING', 'haunting', HAUNTINGS, cfg.params.haunting, (h) => h.name)}
          ${axis('LAMP LENS', 'lens', LAMP_LENSES, cfg.params.lens, (l) => l.name)}
          ${axis('FLOOD LEVEL', 'flood', FLOOD_LEVELS, cfg.params.flood, (f) => f.name)}
          ${axis('TEMPERAMENT', 'temperament', TEMPERAMENTS, cfg.params.temperament, (t) => t.name)}
          <div class="axis-desc"><div><strong>${cfg.wing.code} ${cfg.wing.name}:</strong> ${cfg.wing.desc}</div><div><strong>${cfg.haunting.name}:</strong> ${cfg.haunting.rule}</div><div><strong>${cfg.lens.name}:</strong> ${cfg.lens.tradeoff}</div><div><strong>${cfg.flood.name}:</strong> ${cfg.flood.depth}m deep · wading ×${cfg.flood.speedMult}</div><div><strong>${cfg.temperament.name}:</strong> ${cfg.temperament.desc}</div><div class="axis-learn"><strong>IT LEARNS:</strong> repeat a lure and it answers differently.</div></div>
        </div>
        <div class="bench-col">
          <div class="bench-header"><span>NIGHT #${cfg.nightNumber} STAMPS</span><span>3 / NIGHT</span></div>
          ${stampsRow(earned)}
          <div class="bench-header" style="margin-top:2px;"><span>BENCH TRADEOFFS</span><span>MOTHS: ${store.mothsBank}</span></div>
          ${BENCH_UPGRADES.map((u) => {
            const owned = store.ownedUpgrades.includes(u.id), eq = store.equippedUpgrades.includes(u.id);
            return `<div class="upgrade-card ${eq ? 'equipped' : ''}"><div class="upgrade-top"><span>${u.name}</span><button type="button" class="chip-btn ${eq ? 'active' : ''}" data-upgrade="${u.id}">${eq ? 'EQUIPPED' : owned ? 'EQUIP' : `FORGE (${u.cost})`}</button></div><div class="upgrade-deltas"><span class="delta-pro">+ ${u.pro}</span><span class="delta-con">− ${u.con}</span></div></div>`;
          }).join('')}
        </div>
      </div>
      <div class="ledger-foot">${btn('btn-ledger-random', 'btn-secondary', 'RANDOMIZE NIGHT')}<div class="cover-actions">${btn('btn-ledger-close', 'btn-secondary', 'CLOSE [TAB]')}${btn('btn-ledger-launch', 'btn-primary', `DESCEND · NIGHT #${cfg.nightNumber}`)}</div></div>
    </div>`;
    screens.ledger.querySelectorAll('[data-axis]').forEach((b) => b.addEventListener('click', () => handlers.onSelectParam?.(b.dataset.axis, Number(b.dataset.idx))));
    screens.ledger.querySelectorAll('[data-upgrade]').forEach((b) => b.addEventListener('click', () => handlers.onToggleUpgrade?.(b.dataset.upgrade)));
    bind(screens.ledger, { '#btn-ledger-random': () => handlers.onRandomNight?.(), '#btn-ledger-close': () => handlers.onCloseLedger?.(), '#btn-ledger-launch': () => handlers.onLaunchSelectedNight?.() });
  };
  const renderPause = (cfg, muted) => {
    screens.pause.innerHTML = `<div class="summary-card"><p class="summary-kicker">VESPER BATHS · PAUSED</p><h2 class="summary-title">${cfg.wing.code} · ${cfg.wing.name.toUpperCase()}</h2><p class="summary-sub">NIGHT ${fmtNight(cfg.nightNumber)} · ${cfg.haunting.name} · ${cfg.lens.name}<br>WASD move · Mouse aim · F lamp · Q flare · R crank · E interact · Shift sprint · C crouch</p><div class="summary-actions">${btn('btn-pause-resume', 'btn-primary', 'RESUME [ESC]')}${btn('btn-pause-restart', 'btn-secondary', 'RESTART NIGHT')}${btn('btn-pause-ledger', 'btn-secondary', 'NIGHT LEDGER')}${btn('btn-pause-mute', 'btn-secondary', muted ? 'UNMUTE [M]' : 'MUTE [M]')}</div></div>`;
    bind(screens.pause, { '#btn-pause-resume': () => handlers.onResume?.(), '#btn-pause-restart': () => handlers.onRestartNight?.(), '#btn-pause-ledger': () => handlers.onOpenLedger?.(), '#btn-pause-mute': () => handlers.onToggleMute?.() });
  };
  const summaryGrid = (s) => `<div class="summary-grid">${[['TIME IN DARK', fmtTime(s.elapsedSec)], ['BREAKERS', `${s.breakersRestored} / ${s.breakersTotal}`], ['BRASS MOTHS', `${s.mothsCollected} / ${s.mothsTotal}`], ['CLOSEST', s.closestApproachM < 90 ? `${s.closestApproachM.toFixed(1)} m` : '—'], ['BAIT POOLS', s.poolsUsedAsBait], ['FLARES / CRANKS', `${s.flaresThrown} / ${s.cranksUsed}`]].map(([k, v]) => `<div class="stat-cell"><div class="stat-key">${k}</div><div class="stat-num">${v}</div></div>`).join('')}</div>`;
  const learnedRecap = (keeper) => {
    if (!keeper?.habitsLine) return '';
    const h = keeper.habits, notes = [];
    if (h.learnedFlare) notes.push('it checked your flares, then swept the dark');
    if (h.learnedBeam) notes.push('it cut toward where you aimed from');
    if (h.learnedCrank) notes.push('it came for the crank sound');
    return `<div class="learned-recap"><div class="learned-head">IT LEARNED YOU — ${keeper.habitsLine}</div>${notes.length ? `<div>${notes.join(' · ')}</div>` : '<div>it was still learning your tricks</div>'}</div>`;
  };
  const routeTrace = (player) => player.stats.routeTrail?.length
    ? `<p class="route-trace">ROUTE · ${player.stats.routeTrail.join(' → ')}</p>` : '';
  // The matrix as a system, on the end cards: this night's five axes named,
  // its place in the full ledger, and the stamps this run actually earned.
  const ledgerStrip = (cfg, stamps) => {
    const d = MATRIX_DIMENSIONS, got = [['escape', 'ESCAPE'], ['untouched', 'UNTOUCHED'], ['allMoths', 'ALL MOTHS']].filter(([k]) => stamps.has(k)).map(([, l]) => `★ ${l}`);
    return `<div class="ledger-strip"><div class="ledger-strip-head">NIGHT LEDGER · #${String(cfg.nightNumber).padStart(4, '0')} OF ${d.totalNights.toLocaleString('en-US')} · ${d.wings}×${d.hauntings}×${d.lenses}×${d.floods}×${d.temperaments}</div><div>${cfg.wing.name} · ${cfg.haunting.name} · ${cfg.lens.name} · ${cfg.flood.name} · ${cfg.temperament.name}</div><div class="ledger-strip-stamps">${got.length ? `STAMPS: ${got.join(' · ')}` : 'NO STAMP — THE PAGE STAYS BLANK'} · ${d.totalStamps.toLocaleString('en-US')} IN LEDGER</div></div>`;
  };
  const renderDeath = (player, cfg, keeper) => {
    els.sanityVeil.style.opacity = '0'; els.damageFlash.style.opacity = '0';
    screens.death.innerHTML = `<div class="summary-card death-card"><p class="summary-kicker">NIGHT ${fmtNight(cfg.nightNumber)} · ${cfg.wing.name.toUpperCase()}</p><h2 class="death-title">${player.causeOfDeath || 'TAKEN IN THE LIGHT'}</h2><p class="summary-sub">Paint the far wall, cut the beam, and never teach it the same trick twice.</p>${learnedRecap(keeper)}${summaryGrid(player.stats)}${routeTrace(player)}${ledgerStrip(cfg, new Set())}<div class="summary-actions">${btn('btn-death-retry', 'btn-primary', 'TRY NIGHT AGAIN')}${btn('btn-death-ledger', 'btn-secondary', 'NIGHT LEDGER')}</div><p class="cover-controls">WASD MOVE · F LAMP · Q FLARE · R CRANK (LOUD) · E INTERACT</p></div>`;
    bind(screens.death, { '#btn-death-retry': () => handlers.onRestartNight?.(), '#btn-death-ledger': () => handlers.onOpenLedger?.() });
    els.srStatus.textContent = `Death: ${player.causeOfDeath}`;
  };
  const renderEscape = (player, cfg, earnedNow, keeper) => {
    const st = new Set(['escape', ...(earnedNow || [])]);
    if (player.stats.damageTaken <= 0) st.add('untouched');
    if (player.stats.mothsCollected >= player.stats.mothsTotal) st.add('allMoths');
    screens.escape.innerHTML = `<div class="summary-card"><p class="summary-kicker">SERVICE LIFT · NIGHT ${fmtNight(cfg.nightNumber)}</p><h2 class="escape-title">ESCAPED</h2><p class="summary-sub">${cfg.wing.code} ${cfg.wing.name} · ${cfg.haunting.name} · ${cfg.lens.name}</p>${stampsRow(st, ' style="margin-bottom:12px;"')}${learnedRecap(keeper)}${summaryGrid(player.stats)}${routeTrace(player)}${ledgerStrip(cfg, st)}<div class="summary-actions">${btn('btn-escape-next', 'btn-primary', 'NEXT NIGHT')}${btn('btn-escape-ledger', 'btn-secondary', 'NIGHT LEDGER')}${btn('btn-escape-replay', 'btn-secondary', 'REPLAY WING')}</div></div>`;
    bind(screens.escape, { '#btn-escape-next': () => handlers.onNextNight?.(), '#btn-escape-ledger': () => handlers.onOpenLedger?.(), '#btn-escape-replay': () => handlers.onRestartNight?.() });
    els.srStatus.textContent = `Escaped ${cfg.wing.name}`;
  };
  return { setScreen, updateCoverReadout, updateHud, renderLedger, renderPause, renderDeath, renderEscape };
}
