// DOM view binder: Top Telemetry Bar, Discovery Log rail, contextual dock, Surface
// Operations card, Refit / Archive / Dossier modals and the title screen. The canvas
// paints the world; this module paints the instruments around it.
import { UPGRADE_ROWS, WIN_DATA } from './content.js';
import { HULL_PATCH_COST, derivedStats, installReason, surveyRating } from './upgrades.js';
import { returnFuelEstimate, shipSpeed } from './physics.js';
import { isMuted, setMuted } from './audio.js';

function el(id) {
  return document.getElementById(id);
}

function fmt(n, decimals) {
  return n.toLocaleString('en-US', { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
}

// Render signatures: a fragment is only re-written when its signature changes.
// Rewriting innerHTML at 60 Hz detached the button under a real mouse click
// (mousedown lands, the node is replaced, mouseup finds no button), so the
// dock / log / modal fragments below re-render on state change only.
const renderSigs = {};
function renderUnchanged(key, sig) {
  if (renderSigs[key] === sig) return true;
  renderSigs[key] = sig;
  return false;
}

// Latest state seen by update(), so delegated dock clicks can plot a course.
let lastState = null;

/** Build the UI binder. `h` carries the gameplay callbacks from main.js. */
export function createUi(h) {
  const ui = {
    update(state) {
      lastState = state;
      updateTelemetry(state);
      renderLog(state);
      renderDock(state);
      renderSurfaceCard(state);
      renderBanner(state);
      el('title-screen').classList.toggle('hidden', state.screen !== 'title');
      el('surface-card').classList.toggle('hidden', state.screen !== 'surface');
      // The contextual dock yields to the Surface Operations card while landed.
      el('dock').classList.toggle('hidden', state.screen === 'surface');
      if (state.modal === 'refit') renderRefit(state);
      if (state.modal === 'log') renderArchive(state);
      if (state.modal === 'dossier') renderDossier(state);
      if (state.modal === 'help') renderHelp(state);
      el('modal-root').classList.toggle('hidden', !state.modal);
      // After the run ends the Dossier is the only panel: no tabs, no CLOSE.
      // Tabs are also hidden on the title screen: Help is the only panel there.
      el('btn-close-modal').classList.toggle('hidden', state.screen === 'over');
      el('modal-tabs').classList.toggle('hidden', state.screen === 'over' || state.screen === 'title');
    },
  };

  el('btn-start').addEventListener('click', h.onStart);
  el('btn-refit').addEventListener('click', () => h.onOpenModal('refit'));
  el('btn-log').addEventListener('click', () => h.onOpenModal('log'));
  el('btn-help').addEventListener('click', () => h.onOpenModal('help'));
  el('btn-mute').addEventListener('click', () => {
    setMuted(!isMuted());
    el('btn-mute').textContent = isMuted() ? 'SOUND OFF' : 'SOUND ON';
  });
  el('btn-close-modal').addEventListener('click', h.onCloseModal);
  el('modal-root').addEventListener('click', (e) => {
    if (e.target.id === 'modal-root') h.onCloseModal();
  });
  el('btn-scan').addEventListener('click', h.onScan);
  el('btn-land').addEventListener('click', h.onLand);
  el('btn-dock').addEventListener('click', h.onDock);
  el('btn-ascend').addEventListener('click', h.onAscend);
  el('btn-extract').addEventListener('click', () => h.onExtract(false));
  el('btn-bore').addEventListener('click', () => h.onExtract(true));
  el('btn-refuel').addEventListener('click', h.onRefuel);
  el('btn-patch').addEventListener('click', h.onPatchHull);
  // LAUNCH NEW SECTOR starts a fresh seed; REPLAY SEED re-flies this one.
  el('btn-restart').addEventListener('click', h.onRestartNew);
  el('btn-replay').addEventListener('click', h.onRestart);
  el('seed-input').addEventListener('change', (e) => h.onSeedChange(e.target.value));
  document.querySelectorAll('[data-tab]').forEach((tab) => {
    tab.addEventListener('click', () => h.onOpenModal(tab.dataset.tab));
  });
  // Event delegation on the persistent containers: the dock, log rail and modal
  // body survive re-renders, so one listener each drives every button inside —
  // clicks keep working even if a fragment re-renders mid-click.
  el('dock').addEventListener('click', (e) => {
    const btn = e.target.closest('button');
    if (!btn) return;
    if (btn.id === 'dock-land') h.onLand();
    else if (btn.id === 'dock-plot') {
      if (lastState && lastState.nearSite) lastState.waypoint = lastState.nearSite.code;
    }
    else if (btn.id === 'dock-refit') h.onOpenModal('refit');
    else if (btn.id === 'dock-log') h.onOpenModal('log');
    else if (btn.id === 'dock-scan') h.onScan();
    else if (btn.id === 'dock-center') document.dispatchEvent(new CustomEvent('center-ship'));
    else if (btn.id === 'dock-dock' || btn.id === 'dock-undock' || btn.id === 'dock-relay') h.onDock();
  });
  el('log-list').addEventListener('click', (e) => {
    if (e.target.closest('#log-empty-scan')) {
      el('btn-scan').click();
      return;
    }
    const card = e.target.closest('.log-card');
    if (card) document.dispatchEvent(new CustomEvent('locate-site', { detail: card.dataset.code }));
  });
  el('modal-body').addEventListener('click', (e) => {
    const up = e.target.closest('[data-upgrade]');
    if (up) {
      document.dispatchEvent(new CustomEvent('install-upgrade', { detail: up.dataset.upgrade }));
      return;
    }
    const loc = e.target.closest('[data-locate]');
    if (loc) {
      document.dispatchEvent(new CustomEvent('locate-site', { detail: loc.dataset.locate }));
      return;
    }
    if (e.target.closest('#modal-refuel')) el('btn-refuel').click();
    else if (e.target.closest('#modal-patch')) el('btn-patch').click();
    else if (e.target.closest('#dossier-new')) el('btn-restart').click();
    else if (e.target.closest('#dossier-replay')) el('btn-replay').click();
  });
  return ui;
}

function updateTelemetry(state) {
  const stats = state.stats;
  el('brand-seed').textContent = `SEED ${state.seed}`;
  const fuelEl = el('t-fuel');
  fuelEl.textContent = fmt(state.fuel, 1);
  el('fuel-bar-fill').style.width = `${Math.min(100, (state.fuel / stats.maxFuel) * 100)}%`;
  el('fuel-bar-fill').className = state.fuel < stats.maxFuel * 0.15 ? 'crit' : state.fuel < stats.maxFuel * 0.3 ? 'warn' : '';
  el('t-hull').textContent = `${Math.round(state.hull)}%`;
  el('t-alloy').textContent = fmt(state.alloy, 0);
  el('t-data').textContent = fmt(state.data, 0);
  const cycleEl = el('t-cycle');
  cycleEl.textContent = fmt(Math.max(0, state.cycle), 1);
  cycleEl.classList.toggle('warn-text', state.cycle < 15);
  el('t-resonance').textContent = `${state.resonance} / 3`;
  el('btn-refit').disabled = !state.docked;
  el('btn-refit').title = state.docked ? 'Open ship refit' : 'Dock at Anchorage Zero to refit';
}

function renderLog(state) {
  const list = el('log-list');
  // The badge counts charted sites, not log rows: extractions share a site's row.
  const charted = state.sector.sites.filter((s) => s.scanned).length;
  el('log-count').textContent = `${String(charted).padStart(2, '0')} / 18`;
  const sig = `${state.log.length}|${state.log.slice(0, 12).map((e) => `${e.code}:${e.dData}:${e.dAlloy}:${e.dFuel}`).join(',')}`;
  if (renderUnchanged('log', sig)) return;
  if (state.log.length === 0) {
    list.innerHTML = '<div class="log-empty">No survey records logged yet.<br><button class="btn primary" id="log-empty-scan">Fire Pulse-Scan [Space]</button></div>';
    return;
  }
  list.innerHTML = state.log.slice(0, 12).map((entry) => `
    <article class="log-card" data-code="${entry.code}">
      <div class="log-head"><span class="badge">CY ${fmt(entry.cycle, 1)}</span><span class="log-code">${entry.code}</span></div>
      <div class="log-title">${entry.title}</div>
      <div class="log-detail">${entry.detail}</div>
      <div class="log-yield">${entry.dData ? `+${entry.dData} sU` : ''}${entry.dAlloy ? ` · +${entry.dAlloy} u` : ''}${entry.dFuel ? ` · +${entry.dFuel} t` : ''}</div>
    </article>`).join('');
}

function renderDock(state) {
  const dock = el('dock');
  const ship = state.ship;
  if (state.screen === 'title') {
    if (renderUnchanged('dock', 'title')) return;
    dock.innerHTML = '<div class="dock-title">S.V. CASSINI-9 — SURVEY CUTTER</div><div class="dock-body">Press LAUNCH SURVEY CUTTER to begin the expedition.</div>';
    return;
  }
  if (state.screen === 'over') {
    if (renderUnchanged('dock', 'over')) return;
    dock.innerHTML = '<div class="dock-title">EXPEDITION OVER</div><div class="dock-body">Read the dossier to launch a new sector or replay this seed.</div>';
    return;
  }
  if (state.nearSite) {
    const site = state.nearSite;
    const scanned = site.scanned;
    const y = site.yields;
    const relayReady = site.code === 'SH-13' && state.resonance >= 3;
    if (renderUnchanged('dock', `near:${site.code}:${scanned}:${state.resonance}`)) return;
    dock.innerHTML = `
      <div class="dock-title">IN ORBIT: ${site.name.toUpperCase()} [${site.code}]</div>
      <div class="dock-body">
        ${scanned
          ? `${y ? `Detected: +${y.data} sU · +${y.alloy} u alloy${y.fuel ? ` · +${y.fuel} t fuel` : ''}` : 'Scanned.'}<br>Landing burn ${3.0} t.`
          : 'Uncharted body. Fire a Pulse-Scan [Space] to reveal it.'}
        ${relayReady ? '<br><span class="good-text">ALL 3 RESONANCE NODES LIT — THE ABYSSAL RELAY ANSWERS HERE.</span>' : ''}
      </div>
      <div class="dock-actions">
        ${relayReady
          ? '<button class="btn primary" id="dock-relay">ACTIVATE RELAY [E]</button>'
          : '<button class="btn primary" id="dock-land">DEPLOY SKIFF [E]</button>'}
        <button class="btn" id="dock-plot">PLOT COURSE</button>
      </div>`;
    return;
  }
  if (state.docked) {
    if (renderUnchanged('dock', `docked:${state.data}`)) return;
    dock.innerHTML = `
      <div class="dock-title">DOCKED — ANCHORAGE ZERO</div>
      <div class="dock-body">Tanks refuelled at the drydock. ${state.data >= WIN_DATA ? 'Survey quota met — expedition complete.' : `${fmt(WIN_DATA - state.data, 0)} sU to the ${fmt(WIN_DATA, 0)} sU survey quota.`}</div>
      <div class="dock-actions">
        <button class="btn primary" id="dock-refit">SHIP REFIT [U]</button>
        <button class="btn" id="dock-log">ARCHIVE LOG [L]</button>
        <button class="btn" id="dock-undock">UNDOCK [E]</button>
      </div>`;
    return;
  }
  const home = state.sector.home;
  const nearHome = Math.hypot(ship.x - home.x, ship.y - home.y) < home.size + 70;
  if (nearHome) {
    if (renderUnchanged('dock', 'home')) return;
    dock.innerHTML = `
      <div class="dock-title">APPROACHING ANCHORAGE ZERO</div>
      <div class="dock-body">Home drydock in range. Dock to refuel for free and open the refit bay.</div>
      <div class="dock-actions">
        <button class="btn primary" id="dock-dock">DOCK AT ANCHORAGE [E]</button>
        <button class="btn" id="dock-scan">PULSE-SCAN [Space]</button>
      </div>`;
    return;
  }
  // Open-space telemetry: the structure is static, only the numbers move, so
  // update them in place instead of rebuilding the buttons every frame.
  if (renderUnchanged('dock', 'tele')) {
    updateDockNumbers(state);
    return;
  }
  dock.innerHTML = `
    <div class="dock-title">NAVIGATION TELEMETRY</div>
    <div class="dock-body">
      <span class="num" id="dock-speed">0.0 u/s</span> · Ring <span id="dock-ring">${state.ringName}</span> · <span class="num" id="dock-dist">0</span> u from binary<br>
      Return burn <span class="num" id="dock-need">0.0 t</span> · Margin <span class="num" id="dock-margin">+0.0 t</span>
      <span id="dock-warn"></span>
    </div>
    <div class="dock-actions">
      <button class="btn primary" id="dock-scan">PULSE-SCAN [Space]</button>
      <button class="btn" id="dock-center">CENTER SHIP [M]</button>
    </div>`;
  updateDockNumbers(state);
}

/** Refresh the live telemetry numbers without touching the dock buttons. */
function updateDockNumbers(state) {
  const speedEl = el('dock-speed');
  if (!speedEl) return;
  const need = returnFuelEstimate(state, state.stats);
  const margin = state.fuel - need;
  const marginClass = margin >= need * 0.15 ? '' : margin >= 0 ? 'warn-text' : 'crit-text';
  speedEl.textContent = `${shipSpeed(state).toFixed(1)} u/s`;
  el('dock-ring').textContent = state.ringName;
  el('dock-dist').textContent = String(Math.round(Math.hypot(state.ship.x, state.ship.y)));
  el('dock-need').textContent = `${need.toFixed(1)} t`;
  const marginEl = el('dock-margin');
  marginEl.textContent = `${margin >= 0 ? '+' : ''}${margin.toFixed(1)} t`;
  marginEl.className = `num ${marginClass}`;
  el('dock-warn').innerHTML = margin < 0 ? '<br><span class="crit-text">INSUFFICIENT FUEL FOR RETURN BURN — SEEK A CRYO-BRINE WORLD</span>' : '';
}

function renderSurfaceCard(state) {
  const card = el('surface-card');
  if (state.screen !== 'surface' || !state.surface) return;
  const surface = state.surface;
  const spot = surface.spots[surface.selected];
  // Show the numbers the extraction actually pays: Skiff tier 1 cuts cycle cost
  // 30% and lifts data 15%; Tank tier 1 lifts cryo fuel 30%. Deep Bore runs
  // 1.6x cycle for +4 t fuel on top of the doubled yield.
  const cycleMult = state.upgrades.skiff >= 1 ? 0.7 : 1;
  const dataMult = state.upgrades.skiff >= 1 ? 1.15 : 1;
  const fuelMult = state.upgrades.tank >= 1 && surface.site.discovery === 'cryo' ? 1.3 : 1;
  const effCycle = spot.cycleCost * cycleMult;
  const effData = Math.round(spot.data * dataMult);
  const effFuel = Math.round(spot.fuel * fuelMult);
  el('surf-site').textContent = `[${spot.index + 1}] ${spot.name}`;
  el('surf-risk').textContent = spot.risk;
  el('surf-risk').className = `badge ${spot.risk === 'HIGH' ? 'crit' : spot.risk === 'MED' ? 'warn' : 'good'}`;
  el('surf-cost').textContent = `${spot.fuelCost} t fuel · ${effCycle.toFixed(1)} cycles · Bore 1.6× / +4 t`;
  el('surf-yield').textContent = `+${effData} sU · +${spot.alloy} u${effFuel ? ` · +${effFuel} t` : ''}`;
  el('surf-status').textContent = surface.done[spot.index]
    ? 'EXTRACTED — pick another site [1–3]'
    : surface.drilling ? 'DRILLING…' : 'READY TO EXTRACT';
  el('btn-extract').disabled = surface.done[spot.index] || surface.drilling;
  el('btn-bore').disabled = surface.done[spot.index] || surface.drilling;
}

function renderBanner(state) {
  const banner = el('banner');
  if (state.banner && state.bannerUntil > 0) {
    banner.textContent = state.banner.text;
    banner.className = `banner show ${state.banner.kind}`;
  } else {
    banner.className = 'banner';
  }
}

function renderRefit(state) {
  const stats = state.stats;
  // One shared 'modal' key for every modal view: all four views (refit, log,
  // dossier, help) write the same #modal-title / #modal-body, so the signature
  // must say WHICH modal is displayed — separate keys let a return trip
  // (Refit -> Archive -> Refit) skip the rewrite and leave stale HTML up.
  const sig = `modal:refit:${state.seed}:${Object.values(state.upgrades).join(',')}:${state.alloy}:${state.data}:${state.fuel}:${state.hull}:${state.docked}`;
  if (renderUnchanged('modal', sig)) return;
  el('modal-title').textContent = 'SHIP REFIT — ANCHORAGE ZERO';
  el('modal-body').innerHTML = `
    <div class="refit-budget">
      <span>ALLOY <b class="num">${fmt(state.alloy, 0)} u</b></span>
      <span>DATA <b class="num">${fmt(state.data, 0)} sU</b></span>
      <span>FUEL <b class="num">${fmt(state.fuel, 1)} t / ${stats.maxFuel.toFixed(1)}</b></span>
      <span>HULL <b class="num">${Math.round(state.hull)}% / ${stats.hullMax}%</b></span>
      <button class="btn" id="modal-refuel" ${state.docked ? '' : 'disabled title="Dock at Anchorage Zero to refuel"'}>REFUEL TANK — FREE AT ANCHORAGE</button>
      <button class="btn" id="modal-patch" ${state.docked ? '' : 'disabled title="Dock at Anchorage Zero to patch the hull"'}>PATCH HULL — ${HULL_PATCH_COST} ALLOY</button>
    </div>
    <table class="datatable">
      <thead><tr><th>SUBSYSTEM</th><th>INSTALLED</th><th>NEXT TIER</th><th>COST</th><th></th></tr></thead>
      <tbody>
        ${UPGRADE_ROWS.map((row) => {
          // Tier 0 is the base tier already installed; the next purchase is
          // tiers[tier + 1], and tier 2 is the max — there is no tier 3.
          const tier = state.upgrades[row.id];
          const next = tier < 2 ? row.tiers[tier + 1] : null;
          const reason = installReason(state, row.id);
          return `<tr>
            <td>${row.name}</td>
            <td>${row.tiers[tier].name}</td>
            <td>${next ? `${next.name} — ${next.effect}` : 'MAX TIER'}</td>
            <td class="num">${next ? `${next.cost[0]} u · ${next.cost[1]} sU` : '—'}</td>
            <td><button class="btn primary" data-upgrade="${row.id}" ${reason ? 'disabled' : ''} title="${reason ?? ''}">${next ? 'INSTALL' : 'MAX'}</button></td>
          </tr>`;
        }).join('')}
      </tbody>
    </table>
    <p class="hint">Refit requires docking at Anchorage Zero. Upgrades raise max fuel, cut burn, widen scans and open deep seams.</p>`;
}

function renderArchive(state) {
  const sig = `modal:log:${state.seed}:${state.log.length}|${state.log.map((e) => `${e.code}:${e.dData}:${e.dAlloy}:${e.dFuel}`).join(',')}|${state.resonance}`;
  if (renderUnchanged('modal', sig)) return;
  el('modal-title').textContent = 'ARCHIVE LOG — SURVEY RECORDS';
  const rows = state.log.map((entry) => `
    <tr>
      <td class="num">${fmt(entry.cycle, 1)}</td><td>${entry.code}</td><td>${entry.site}</td><td>${entry.title}</td>
      <td class="num">${entry.dData ? `+${entry.dData}` : '—'}</td>
      <td class="num">${entry.dAlloy ? `+${entry.dAlloy}` : '—'}</td>
      <td><button class="btn" data-locate="${entry.code}">LOCATE</button></td>
    </tr>`).join('');
  el('modal-body').innerHTML = `
    <table class="datatable">
      <thead><tr><th>CYCLE</th><th>CODE</th><th>SITE</th><th>DISCOVERY</th><th>DATA</th><th>ALLOY</th><th></th></tr></thead>
      <tbody>${rows || '<tr><td colspan="7">No survey records logged yet.</td></tr>'}</tbody>
    </table>
    <p class="hint">Totals: ${fmt(state.log.reduce((s, e) => s + (e.dData || 0), 0), 0)} sU logged · ${state.log.length} records · ${state.resonance} / 3 resonance nodes.</p>`;
}

/** Help panel, rendered through the same shared 'modal' signature as the
 * other three views: writing #modal-body directly (as openModal used to)
 * bypassed the dirty check and left stale HTML on the next tab switch. */
function renderHelp(state) {
  const sig = `modal:help:${state.seed}`;
  if (renderUnchanged('modal', sig)) return;
  el('modal-title').textContent = 'HOW TO FLY — S.V. CASSINI-9';
  el('modal-body').innerHTML = `
      <table class="datatable"><tbody>
        <tr><td>W / ↑</td><td>Main thrust (burns fuel)</td></tr>
        <tr><td>A / D or ← / →</td><td>Rotate the cutter</td></tr>
        <tr><td>Shift</td><td>Fine-drift brake</td></tr>
        <tr><td>Space</td><td>Fire Pulse-Scan — reveals uncharted bodies</td></tr>
        <tr><td>E</td><td>Land / dock / extract at a site in range</td></tr>
        <tr><td>1 – 3</td><td>Select a surface survey site</td></tr>
        <tr><td>L / U</td><td>Archive log / ship refit (docked)</td></tr>
        <tr><td>M</td><td>Re-center the camera on the ship</td></tr>
        <tr><td>Mouse</td><td>Drag to pan · wheel to zoom · click a site to plot course</td></tr>
        <tr><td>Esc</td><td>Ascend to orbit / close a panel</td></tr>
      </tbody></table>
      <p class="hint">Win: return to Anchorage Zero with 1,500 Data, or log all 3 Binary Resonance Nodes and dock at the Eclipse Spire. Lose: hull 0%, fuel 0% adrift, or cycle 00.0.</p>`;
}

function renderDossier(state) {
  const outcome = state.outcome;
  const sites = state.sector.sites.filter((s) => s.scanned).length;
  const sig = `modal:dossier:${state.seed}:${outcome ? outcome.kind : ''}:${state.data}:${sites}:${state.resonance}:${state.upgradesInstalled}:${state.cycle}`;
  if (renderUnchanged('modal', sig)) return;
  el('modal-title').textContent = outcome && outcome.kind === 'victory' ? 'SURVEY COMPLETE — VICTORY' : 'SIGNAL LOST — EXPEDITION OVER';
  el('modal-body').innerHTML = `
    <p class="dossier-line">${outcome ? outcome.line : ''}</p>
    <table class="datatable">
      <tbody>
        <tr><td>Total Data Logged</td><td class="num">${fmt(state.data, 0)} sU</td></tr>
        <tr><td>Sites Charted</td><td class="num">${sites} / 18</td></tr>
        <tr><td>Resonance Nodes</td><td class="num">${state.resonance} / 3</td></tr>
        <tr><td>Upgrades Installed</td><td class="num">${state.upgradesInstalled} / 10</td></tr>
        <tr><td>Cycles Remaining</td><td class="num">${fmt(Math.max(0, state.cycle), 1)}</td></tr>
        <tr><td>Final Survey Rating</td><td class="num">${surveyRating(state)}</td></tr>
      </tbody>
    </table>
    <div class="dock-actions">
      <button class="btn primary" id="dossier-new">LAUNCH NEW SECTOR</button>
      <button class="btn" id="dossier-replay">REPLAY SEED [N]</button>
    </div>`;
}
