// night-ledger-ui.js — HUD state readout, 7,776-night matrix ledger, lamp bench & run summaries.
// Renders honest AI telemetry, parameter selectors, stamp counts, upgrade tradeoffs, pause & end screens.

import { WINGS, HAUNTINGS, LAMP_LENSES, FLOOD_LEVELS, TEMPERAMENTS, BENCH_UPGRADES, MATRIX_DIMENSIONS, buildNightConfig, countEarnedStamps } from './night-matrix.js';

const fmtTime = (sec) => `${String(Math.floor(Math.max(0, sec) / 60)).padStart(2, '0')}:${String(Math.floor(Math.max(0, sec)) % 60).padStart(2, '0')}`;
const fmtNight = (num) => `#${String(num).padStart(4, '0')} / ${MATRIX_DIMENSIONS.totalNights.toLocaleString('en-US')}`;

export function createNightLedgerUI(handlers) {
  const $ = (id) => document.getElementById(id);
  const screens = { cover: $('cover-overlay'), hud: $('hud-overlay'), ledger: $('ledger-overlay'), pause: $('pause-overlay'), death: $('death-overlay'), escape: $('escape-overlay') };
  const els = {
    sanityVeil: $('sanity-veil'), damageFlash: $('damage-flash'), wingName: $('hud-wing-name'), nightMeta: $('hud-night-meta'),
    threatLine: $('hud-threat-line'), breakers: $('hud-breakers'), moths: $('hud-moths'), audioTag: $('hud-audio-tag'),
    crosshair: $('hud-crosshair'), whisper: $('hud-whisper'), prompt: $('hud-prompt'),
    barBattery: $('bar-battery'), valBattery: $('val-battery'), barSanity: $('bar-sanity'), valSanity: $('val-sanity'),
    barComposure: $('bar-composure'), valComposure: $('val-composure'), flares: $('hud-flares'), stance: $('hud-stance'), srStatus: $('sr-status'),
  };

  $('btn-enter-baths')?.addEventListener('click', () => handlers.onStartNight?.());
  $('btn-open-ledger')?.addEventListener('click', () => handlers.onOpenLedger?.());

  const bind = (root, map) => Object.entries(map).forEach(([sel, fn]) => root.querySelector(sel)?.addEventListener('click', fn));
  const setScreen = (mode) => Object.entries(screens).forEach(([k, el]) => el.classList.toggle('hidden', k !== (mode === 'play' ? 'hud' : mode)));

  const updateHud = (player, keeper, cfg, muted) => {
    els.wingName.textContent = `${cfg.wing.code} · ${cfg.wing.name.toUpperCase()}`;
    els.nightMeta.textContent = `NIGHT ${fmtNight(cfg.nightNumber)} · ${cfg.haunting.name.toUpperCase()} · ${cfg.lens.name.toUpperCase()}`;
    els.threatLine.textContent = keeper.honestState;
    els.threatLine.dataset.level = keeper.honestLevel;
    els.breakers.textContent = `BREAKERS ${player.stats.breakersRestored}/${player.stats.breakersTotal}`;
    els.moths.textContent = `MOTHS ${player.stats.mothsCollected}/${player.stats.mothsTotal}`;
    els.audioTag.textContent = muted ? '[M] MUTED' : '[M] SOUND ON';

    const setBar = (bar, val, pct) => { bar.style.width = `${pct}%`; val.textContent = `${pct}%`; };
    setBar(els.barBattery, els.valBattery, Math.round((player.battery / player.maxBattery) * 100));
    setBar(els.barSanity, els.valSanity, Math.round(player.sanity));
    setBar(els.barComposure, els.valComposure, Math.round(player.composure));

    els.flares.textContent = `FLARES: ${'●'.repeat(player.flares)}${'○'.repeat(Math.max(0, player.maxFlares - player.flares))} [Q]`;
    const stance = player.cranking ? 'CRANKING (LOUD)' : player.crouching ? 'CROUCH (QUIET)' : player.sprinting ? 'SPRINT (LOUD)' : 'WALK';
    els.stance.textContent = `${stance} · ${player.lampOn ? 'LAMP ON [F]' : 'DARK [F]'} · [R] CRANK`;
    els.prompt.textContent = player.promptText;
    els.crosshair.classList.toggle('interactable', Boolean(player.interactTarget));
    els.whisper.textContent = player.activeWhisper || '';
    els.whisper.style.opacity = player.activeWhisper ? '0.82' : '0';
    els.sanityVeil.style.opacity = String((Math.max(0, (55 - player.sanity) / 55) * 0.92).toFixed(2));
    els.damageFlash.style.opacity = String(player.damageFlash.toFixed(2));
  };

  const renderLedger = (store) => {
    const cfg = buildNightConfig(store.selected);
    const earned = new Set(store.stampsByNight[String(cfg.nightIndex)] || []);
    const d = MATRIX_DIMENSIONS;
    const axis = (title, key, list, sel, fn) => `<div class="axis-block"><div class="axis-title"><span>${title}</span><span>${sel + 1} / ${list.length}</span></div><div class="axis-chips">${list.map((it, i) => `<button type="button" class="chip-btn ${i === sel ? 'active' : ''}" data-axis="${key}" data-idx="${i}">${fn(it)}</button>`).join('')}</div></div>`;

    screens.ledger.innerHTML = `<div class="ledger-shell">
      <div class="ledger-head">
        <div><h2 class="ledger-title">VESPER NIGHT LEDGER &amp; LAMP BENCH</h2><p class="ledger-formula">${d.wings} WINGS × ${d.hauntings} HAUNTINGS × ${d.lenses} LENSES × ${d.floods} FLOODS × ${d.temperaments} TEMPERAMENTS = ${d.totalNights.toLocaleString('en-US')} NIGHTS · ${d.totalStamps.toLocaleString('en-US')} STAMPS</p></div>
        <div class="ledger-index-box"><div class="ledger-night-num" id="ledger-night-index">NIGHT ${fmtNight(cfg.nightNumber)}</div><div class="ledger-stamp-totals">SEED 0x${cfg.seed.toString(16).toUpperCase().padStart(8, '0')} · STAMPS ${countEarnedStamps(store).toLocaleString('en-US')} / ${d.totalStamps.toLocaleString('en-US')}</div></div>
      </div>
      <div class="ledger-body">
        <div>
          ${axis('WING (BREAKERS & ARCHITECTURE)', 'wing', WINGS, cfg.params.wing, (w) => `${w.code} ${w.name} (${w.breakers}B)`)}
          ${axis('HAUNTING (RULE MODIFIER)', 'haunting', HAUNTINGS, cfg.params.haunting, (h) => h.name)}
          ${axis('LAMP LENS (POOL & TRADEOFF)', 'lens', LAMP_LENSES, cfg.params.lens, (l) => l.name)}
          ${axis('FLOOD LEVEL', 'flood', FLOOD_LEVELS, cfg.params.flood, (f) => f.name)}
          ${axis('POOLKEEPER TEMPERAMENT', 'temperament', TEMPERAMENTS, cfg.params.temperament, (t) => t.name)}
          <div class="axis-desc"><strong>${cfg.wing.name}:</strong> ${cfg.wing.desc}<br><strong>${cfg.haunting.name}:</strong> ${cfg.haunting.rule}<br><strong>${cfg.lens.name}:</strong> ${cfg.lens.tradeoff} · <strong>${cfg.temperament.name}:</strong> ${cfg.temperament.desc}</div>
        </div>
        <div class="bench-col">
          <div class="bench-header"><span>NIGHT #${cfg.nightNumber} STAMPS</span><span>3 PER NIGHT</span></div>
          <div class="stamp-row">
            <div class="stamp-pill ${earned.has('escape') ? 'earned' : ''}">${earned.has('escape') ? '★ ' : ''}ESCAPE</div>
            <div class="stamp-pill ${earned.has('untouched') ? 'earned' : ''}">${earned.has('untouched') ? '★ ' : ''}UNTOUCHED</div>
            <div class="stamp-pill ${earned.has('allMoths') ? 'earned' : ''}">${earned.has('allMoths') ? '★ ' : ''}ALL MOTHS</div>
          </div>
          <div class="bench-header" style="margin-top:4px;"><span>LAMP BENCH TRADEOFFS</span><span>BRASS MOTHS: ${store.mothsBank}</span></div>
          ${BENCH_UPGRADES.map((u) => {
            const owned = store.ownedUpgrades.includes(u.id), eq = store.equippedUpgrades.includes(u.id);
            return `<div class="upgrade-card ${eq ? 'equipped' : ''}"><div class="upgrade-top"><span>${u.name}</span><button type="button" class="chip-btn ${eq ? 'active' : ''}" data-upgrade="${u.id}">${eq ? 'EQUIPPED' : owned ? 'EQUIP' : `FORGE (${u.cost} MOTHS)`}</button></div><div class="upgrade-pro">+ ${u.pro}</div><div class="upgrade-con">- ${u.con}</div></div>`;
          }).join('')}
        </div>
      </div>
      <div class="ledger-foot">
        <button type="button" class="btn-secondary" id="btn-ledger-random">RANDOMIZE NIGHT</button>
        <div class="cover-actions">
          <button type="button" class="btn-secondary" id="btn-ledger-close">CLOSE [TAB]</button>
          <button type="button" class="btn-primary" id="btn-ledger-launch">DESCEND INTO NIGHT #${cfg.nightNumber}</button>
        </div>
      </div>
    </div>`;

    screens.ledger.querySelectorAll('[data-axis]').forEach((b) => b.addEventListener('click', () => handlers.onSelectParam?.(b.dataset.axis, Number(b.dataset.idx))));
    screens.ledger.querySelectorAll('[data-upgrade]').forEach((b) => b.addEventListener('click', () => handlers.onToggleUpgrade?.(b.dataset.upgrade)));
    bind(screens.ledger, { '#btn-ledger-random': () => handlers.onRandomNight?.(), '#btn-ledger-close': () => handlers.onCloseLedger?.(), '#btn-ledger-launch': () => handlers.onLaunchSelectedNight?.() });
  };

  const renderPause = (cfg, muted) => {
    screens.pause.innerHTML = `<div class="summary-card"><p class="summary-kicker">VESPER BATHS · PAUSED</p><h2 class="summary-title">${cfg.wing.code} · ${cfg.wing.name.toUpperCase()}</h2><p class="summary-sub">NIGHT ${fmtNight(cfg.nightNumber)} · ${cfg.haunting.name} · ${cfg.lens.name}<br>WASD move · Mouse aim pool · F lamp · Q flare · R crank · E interact · Shift sprint · C crouch</p><div class="summary-actions"><button type="button" class="btn-primary" id="btn-pause-resume">RESUME [ESC]</button><button type="button" class="btn-secondary" id="btn-pause-restart">RESTART NIGHT</button><button type="button" class="btn-secondary" id="btn-pause-ledger">NIGHT LEDGER</button><button type="button" class="btn-secondary" id="btn-pause-mute">${muted ? 'UNMUTE [M]' : 'MUTE [M]'}</button></div></div>`;
    bind(screens.pause, { '#btn-pause-resume': () => handlers.onResume?.(), '#btn-pause-restart': () => handlers.onRestartNight?.(), '#btn-pause-ledger': () => handlers.onOpenLedger?.(), '#btn-pause-mute': () => handlers.onToggleMute?.() });
  };

  const statCell = (k, v) => `<div class="stat-cell"><div class="stat-key">${k}</div><div class="stat-num">${v}</div></div>`;
  const summaryGrid = (s) => `<div class="summary-grid">${statCell('TIME IN DARK', fmtTime(s.elapsedSec))}${statCell('BREAKERS RESTORED', `${s.breakersRestored} / ${s.breakersTotal}`)}${statCell('BRASS MOTHS', `${s.mothsCollected} / ${s.mothsTotal}`)}${statCell('CLOSEST APPROACH', s.closestApproachM < 90 ? `${s.closestApproachM.toFixed(1)} m` : '—')}${statCell('POOLS USED AS BAIT', s.poolsUsedAsBait)}${statCell('FLARES / CRANKS', `${s.flaresThrown} / ${s.cranksUsed}`)}</div>`;

  const renderDeath = (player, cfg) => {
    screens.death.innerHTML = `<div class="summary-card death-card"><p class="summary-kicker">NIGHT ${fmtNight(cfg.nightNumber)} · ${cfg.wing.name.toUpperCase()}</p><h2 class="summary-title">${player.causeOfDeath || 'TAKEN IN THE LIGHT'}</h2><p class="summary-sub">The Poolkeeper followed the glow into the water. Next descent, paint the far wall and cut the beam before it turns.</p>${summaryGrid(player.stats)}<div class="summary-actions"><button type="button" class="btn-primary" id="btn-death-retry">TRY NIGHT AGAIN</button><button type="button" class="btn-secondary" id="btn-death-ledger">NIGHT LEDGER</button></div></div>`;
    bind(screens.death, { '#btn-death-retry': () => handlers.onRestartNight?.(), '#btn-death-ledger': () => handlers.onOpenLedger?.() });
    els.srStatus.textContent = `Death: ${player.causeOfDeath}`;
  };

  const renderEscape = (player, cfg, earnedNow) => {
    const st = new Set(['escape', ...(earnedNow || [])]);
    if (player.stats.damageTaken <= 0) st.add('untouched');
    if (player.stats.mothsCollected >= player.stats.mothsTotal) st.add('allMoths');
    screens.escape.innerHTML = `<div class="summary-card"><p class="summary-kicker">SERVICE LIFT RISING · NIGHT ${fmtNight(cfg.nightNumber)}</p><h2 class="summary-title">DAWN REACHED</h2><p class="summary-sub">${cfg.wing.code} ${cfg.wing.name} cleared under ${cfg.haunting.name} with ${cfg.lens.name}. The iron doors closed a finger-width ahead of it.</p><div class="stamp-row" style="margin-bottom:12px;"><div class="stamp-pill ${st.has('escape') ? 'earned' : ''}">★ ESCAPE</div><div class="stamp-pill ${st.has('untouched') ? 'earned' : ''}">${st.has('untouched') ? '★ ' : ''}UNTOUCHED</div><div class="stamp-pill ${st.has('allMoths') ? 'earned' : ''}">${st.has('allMoths') ? '★ ' : ''}ALL MOTHS</div></div>${summaryGrid(player.stats)}<div class="summary-actions"><button type="button" class="btn-primary" id="btn-escape-next">NEXT NIGHT</button><button type="button" class="btn-secondary" id="btn-escape-ledger">NIGHT LEDGER</button><button type="button" class="btn-secondary" id="btn-escape-replay">REPLAY WING</button></div></div>`;
    bind(screens.escape, { '#btn-escape-next': () => handlers.onNextNight?.(), '#btn-escape-ledger': () => handlers.onOpenLedger?.(), '#btn-escape-replay': () => handlers.onRestartNight?.() });
    els.srStatus.textContent = `Escaped ${cfg.wing.name}`;
  };

  return { setScreen, updateHud, renderLedger, renderPause, renderDeath, renderEscape };
}
