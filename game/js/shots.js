// Screenshot scenes: each one stages a real mid-run state from the seeded sector, so
// the frame is what a genuine expedition looks like at that moment and the same seed
// always paints the same frame. ?shot=cover|surface|refit|abyssal (alias ?demo=).
import { DISCOVERIES } from './content.js';
import { buildSurface } from './surface.js';
import { addLog } from './scanner.js';

/** Fixed yields for staged sites: constants, so staging never touches the rng stream. */
function stagedYields(site, index) {
  const def = DISCOVERIES[site.discovery];
  return {
    data: def.data[0] + ((index * 37) % (def.data[1] - def.data[0])),
    alloy: def.alloy[0] + ((index * 13) % Math.max(1, def.alloy[1] - def.alloy[0])),
    fuel: def.fuel[0] + ((index * 7) % Math.max(1, def.fuel[1] - def.fuel[0])),
  };
}

/** Mark sites scanned and write their log entries, in a fixed order. */
function chartSites(state, codes) {
  codes.forEach((code, i) => {
    const site = state.sector.sites.find((s) => s.code === code);
    if (!site) return;
    site.scanned = true;
    site.hidden = false;
    site.yields = stagedYields(site, i + 2);
    site.visited = true;
    addLog(state, site, DISCOVERIES[site.discovery].label, site.logLine, 0, site.yields.alloy, site.yields.data);
  });
}

function siteByCode(state, code) {
  return state.sector.sites.find((s) => s.code === code);
}

/** Cover: mid-expedition in the Mid Shoals, thrusting past Ossa Prime under a scan wave. */
function stageCover(state) {
  state.screen = 'play';
  state.fuel = 46.5;
  state.hull = 92;
  state.alloy = 145;
  state.data = 1280;
  state.cycle = 28.4;
  chartSites(state, ['SH-01', 'SH-03', 'SH-05', 'SH-07', 'SH-08']);
  const ossa = siteByCode(state, 'SH-07');
  const glacier = siteByCode(state, 'SH-06');
  if (glacier) glacier.scanned = true;
  state.ship.x = ossa.x - 170;
  state.ship.y = ossa.y + 90;
  state.ship.vx = 42;
  state.ship.vy = -18;
  state.ship.angle = Math.atan2(-18, 42);
  state.ship.thrusting = true;
  // Exhaust ticks behind the ship, laid deterministically.
  state.exhaust = [];
  for (let i = 0; i < 14; i += 1) {
    state.exhaust.push({
      x: state.ship.x - Math.cos(state.ship.angle) * (22 + i * 9),
      y: state.ship.y - Math.sin(state.ship.angle) * (22 + i * 9),
      life: 0.9 - i * 0.05,
    });
  }
  state.scan = { x: state.ship.x, y: state.ship.y, radius: 300, max: 420, revealed: ['SH-07', 'SH-08'] };
  state.nearSite = ossa;
  state.waypoint = null;
  // Banner matches the staged Ossa Prime yields on this very frame (+105 sU).
  state.banner = { text: `DISCOVERY LOGGED — CRYO-BRINE PLUME | +${ossa.yields.data} sU`, kind: 'good' };
  state.bannerUntil = 4;
  state.ringName = 'MID SHOALS';
  state.camera = { x: state.ship.x, y: state.ship.y, zoom: 0.85 };
}

/** Surface: the skiff landed on Ossa Prime, drilling the cryo-brine vent. */
function stageSurface(state) {
  state.screen = 'surface';
  state.fuel = 61.2;
  state.hull = 88;
  state.alloy = 132;
  state.data = 1140;
  state.cycle = 31.6;
  chartSites(state, ['SH-01', 'SH-03', 'SH-07']);
  const ossa = siteByCode(state, 'SH-07');
  state.surface = buildSurface(ossa);
  state.surface.selected = 0;
  state.surface.drilling = true;
  state.surface.progress = 0.55;
  state.surface.lastResult = { spot: state.surface.spots[0], data: 210, alloy: 24, fuel: 22, deep: false, hullHit: 0 };
  state.ship.x = ossa.x;
  state.ship.y = ossa.y;
  state.nearSite = ossa;
  state.banner = { text: 'LANDED — OSSA PRIME [SH-07] · SKIFF TETHERED', kind: 'good' };
  state.bannerUntil = 4;
}

/** Refit: docked at Anchorage Zero with the upgrade table open. */
function stageRefit(state) {
  state.screen = 'play';
  state.docked = true;
  state.fuel = 82.0;
  state.hull = 96;
  state.alloy = 145;
  state.data = 1280;
  state.cycle = 34.2;
  state.upgrades = { drive: 1, tank: 1, scanner: 1, skiff: 0, hull: 1 };
  state.upgradesInstalled = 4;
  chartSites(state, ['SH-01', 'SH-02', 'SH-04', 'SH-07']);
  state.ship.x = state.sector.home.x + 60;
  state.ship.y = state.sector.home.y + 30;
  state.ship.vx = 0;
  state.ship.vy = 0;
  state.waypoint = 'SH-14';
  state.modal = 'refit';
  // Fuel is staged at 82.0 / 140.0 t, so the banner must not claim TANKS FULL.
  state.banner = { text: 'DOCKED — ANCHORAGE ZERO · REFIT & RESUPPLY', kind: 'good' };
  state.bannerUntil = 4;
  state.camera = { x: state.ship.x, y: state.ship.y, zoom: 0.85 };
}

/** Abyssal: deep in the Outer Reach at cycle 07.8, flare sweeping, two nodes lit. */
function stageAbyssal(state) {
  state.screen = 'play';
  state.fuel = 22.4;
  state.hull = 71;
  state.alloy = 210;
  state.data = 2140;
  state.cycle = 7.8;
  state.resonance = 2;
  chartSites(state, ['SH-01', 'SH-03', 'SH-07', 'SH-08', 'SH-10', 'SH-11', 'SH-12', 'SH-13', 'SH-14', 'SH-16', 'SH-17']);
  const spire = siteByCode(state, 'SH-13');
  state.ship.x = spire.x - 190;
  state.ship.y = spire.y + 120;
  state.ship.vx = 26;
  state.ship.vy = -12;
  state.ship.angle = Math.atan2(-12, 26);
  state.ship.thrusting = true;
  state.exhaust = [];
  for (let i = 0; i < 10; i += 1) {
    state.exhaust.push({
      x: state.ship.x - Math.cos(state.ship.angle) * (22 + i * 9),
      y: state.ship.y - Math.sin(state.ship.angle) * (22 + i * 9),
      life: 0.9 - i * 0.06,
    });
  }
  state.sector.flare.active = true;
  state.sector.flare.angle = Math.atan2(state.ship.y, state.ship.x) + 0.3;
  state.nearSite = spire;
  state.banner = { text: 'RESONANCE NODE 2 / 3 LOCKED — ECLIPSE SPIRE', kind: 'good' };
  state.bannerUntil = 4;
  state.ringName = 'ABYSSAL REACH';
  state.camera = { x: state.ship.x, y: state.ship.y, zoom: 0.8 };
}

/** Stage the named scene on a fresh state; unknown names fall back to cover. */
export function stageShot(name, state) {
  if (name === 'surface') stageSurface(state);
  else if (name === 'refit') stageRefit(state);
  else if (name === 'abyssal') stageAbyssal(state);
  else stageCover(state);
  return state;
}
