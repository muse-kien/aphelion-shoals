// Pulse-Scan: the expanding wave that reveals uncharted bodies, logs discoveries and
// unlocks black-box coordinates. Scan yields are dealt from the sector's seeded rng
// stream, so a seed always scans the same numbers.
import { DISCOVERIES } from './content.js';
import { distance } from './galaxy.js';
import { SCAN_BURN } from './physics.js';
import { rangeInt } from './prng.js';

export const SCAN_SPEED = 900; // world units per second of wave travel

/** Fire a pulse-scan from the ship. Costs fuel and half a cycle. Returns false when broke. */
export function fireScan(state, stats) {
  if (state.scan || state.fuel < SCAN_BURN || state.screen !== 'play') return false;
  state.fuel = Math.max(0, state.fuel - SCAN_BURN);
  state.cycle = Math.max(0, state.cycle - 0.5);
  state.scan = { x: state.ship.x, y: state.ship.y, radius: 0, max: stats.scanRadius, revealed: [] };
  state.scanCooldown = 1.2;
  return true;
}

/** Grow the active scan wave one step; reveal every site the wave front crosses. */
export function stepScan(state, dt) {
  const scan = state.scan;
  if (!scan) return;
  scan.radius += SCAN_SPEED * dt;
  for (const site of state.sector.sites) {
    if (site.scanned || site.hidden) continue;
    const d = distance(scan.x, scan.y, site.x, site.y);
    if (d <= scan.radius && !scan.revealed.includes(site.code)) {
      scan.revealed.push(site.code);
      revealSite(state, site);
    }
  }
  // Hidden microlens anomalies only answer a tier-2 scanner or better.
  if (state.upgrades.scanner >= 1) {
    for (const site of state.sector.sites) {
      if (!site.hidden || site.scanned) continue;
      const d = distance(scan.x, scan.y, site.x, site.y);
      if (d <= scan.radius && !scan.revealed.includes(site.code)) {
        scan.revealed.push(site.code);
        site.hidden = false;
        revealSite(state, site);
      }
    }
  }
  if (scan.radius >= scan.max) {
    state.scan = null;
    state.banner = state.banner ?? null;
  }
}

/** Reveal a site: deal its yields from the seeded stream and write the log entry. */
export function revealSite(state, site) {
  site.scanned = true;
  const def = DISCOVERIES[site.discovery];
  const rng = state.rng;
  site.yields = {
    data: rangeInt(rng, def.data[0], def.data[1]),
    alloy: rangeInt(rng, def.alloy[0], def.alloy[1]),
    fuel: rangeInt(rng, def.fuel[0], def.fuel[1]),
  };
  addLog(state, site, def.label, site.logLine, 0, 0, site.yields.data);
  // The scan yield is real survey data: credit it to the HUD the moment it is logged.
  state.data += site.yields.data;
  if (site.discovery === 'blackbox') {
    // The black-box banner survives: only fall back to the generic banner when
    // there is no hidden wreck left to point at.
    if (!unlockBlackBox(state)) {
      state.banner = { text: `DISCOVERY LOGGED — ${def.label.toUpperCase()} | +${site.yields.data} sU`, kind: 'good' };
    }
  } else if (site.discovery === 'resonance') {
    state.resonance += 1;
    state.banner = { text: `RESONANCE NODE ${state.resonance} / 3 LOCKED — ${site.name}`, kind: 'good' };
  } else {
    state.banner = { text: `DISCOVERY LOGGED — ${def.label.toUpperCase()} | +${site.yields.data} sU`, kind: 'good' };
  }
  state.bannerUntil = 4;
}

/** A black-box reveals the coordinates of a hidden Outer Reach wreck.
 * Returns true when it set the waypoint banner. */
export function unlockBlackBox(state) {
  const hidden = state.sector.sites.find((s) => s.code === 'SH-14' && !s.scanned);
  if (hidden) {
    state.waypoint = hidden.code;
    state.banner = { text: 'BLACK-BOX COORDINATES — WAYPOINT SET: WRECK OF THE MERIDIAN [SH-14]', kind: 'good' };
    return true;
  }
  return false;
}

/** Append a discovery entry to the log (newest first). */
export function addLog(state, site, title, detail, dFuel, dAlloy, dData) {
  const line = state.sector.logDeck[state.sector.logCursor % state.sector.logDeck.length];
  state.sector.logCursor += 1;
  state.log.unshift({
    cycle: state.cycle,
    code: site.code,
    site: site.name,
    title,
    detail: detail || line,
    dFuel, dAlloy, dData,
  });
  if (state.log.length > 60) state.log.length = 60;
}

/** Nearest unscanned site inside the current scan radius, for the reticle. */
export function nearestUnscanned(state) {
  let best = null;
  let bestD = Infinity;
  for (const site of state.sector.sites) {
    if (site.scanned || site.hidden) continue;
    const d = distance(state.ship.x, state.ship.y, site.x, site.y);
    if (d < bestD) {
      bestD = d;
      best = site;
    }
  }
  return best;
}
