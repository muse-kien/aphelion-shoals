// Refit and victory: derived ship stats from the 5 x 3 upgrade ladder, install rules,
// and the win / lose conditions.
import { UPGRADE_ROWS, WIN_DATA } from './content.js';

export const HULL_PATCH_COST = 15; // alloy to patch the hull at Anchorage Zero

/** Derived numbers from the installed tiers. All pure functions of `upgrades`.
 * Tier values are 0..2: tier 0 IS the base tier (already installed), tier 2 is max. */
export function derivedStats(upgrades) {
  return {
    maxFuel: [100, 140, 180][upgrades.tank],
    burnMult: [1, 0.75, 0.6][upgrades.drive],
    scanRadius: [260, 420, 620][upgrades.scanner],
    hullMax: [100, 130, 160][upgrades.hull],
  };
}

/** Can the next tier of `rowId` be installed right now? Returns a reason or null.
 * Tier 0 is the base tier already installed; the next purchase is tiers[tier + 1],
 * and tier 2 is the max (no tier 3 exists). */
export function installReason(state, rowId) {
  const row = UPGRADE_ROWS.find((r) => r.id === rowId);
  if (!row) return 'UNKNOWN SUBSYSTEM';
  const tier = state.upgrades[rowId];
  if (tier >= 2) return 'MAX TIER INSTALLED';
  if (!state.docked) return 'DOCK AT ANCHORAGE ZERO TO REFIT';
  const cost = row.tiers[tier + 1].cost;
  if (state.alloy < cost[0]) return `NEEDS ${cost[0]} ALLOY`;
  if (state.data < cost[1]) return `NEEDS ${cost[1]} DATA`;
  return null;
}

/** Install the next tier of `rowId`. Returns true on success. */
export function installUpgrade(state, rowId) {
  if (installReason(state, rowId)) return false;
  const row = UPGRADE_ROWS.find((r) => r.id === rowId);
  const tier = state.upgrades[rowId];
  const cost = row.tiers[tier + 1].cost;
  state.alloy -= cost[0];
  state.data -= cost[1];
  state.upgrades[rowId] = tier + 1;
  state.stats = derivedStats(state.upgrades);
  state.upgradesInstalled += 1;
  // Eclipse Heatshield (hull tier 2) banks +10 cycles once, at install time.
  if (rowId === 'hull' && tier + 1 === 2) state.cycle += 10;
  state.banner = { text: `REFIT INSTALLED — ${row.name.toUpperCase()} ${row.tiers[tier + 1].name.toUpperCase()}`, kind: 'good' };
  state.bannerUntil = 4;
  return true;
}

/** Free refuel at Anchorage Zero. */
export function refuel(state) {
  if (!state.docked) return false;
  state.fuel = state.stats.maxFuel;
  return true;
}

/** Patch the hull for alloy at Anchorage Zero. */
export function patchHull(state) {
  if (!state.docked) return false;
  if (state.alloy < HULL_PATCH_COST) return false;
  if (state.hull >= state.stats.hullMax) return false;
  state.alloy -= HULL_PATCH_COST;
  state.hull = state.stats.hullMax;
  return true;
}

/** Victory: 1,500 Data home. The resonance win is triggered by doInteract() when
 * the cutter presses [E] at the Eclipse Spire with 3 nodes logged — it cannot be
 * checked here, because docking only happens at Anchorage Zero, ~990 u away. */
export function checkWin(state) {
  if (state.docked && state.data >= WIN_DATA) return { kind: 'victory', line: `RETURNED TO ANCHORAGE ZERO WITH ${state.data.toLocaleString('en-US')} sU OF SURVEY DATA` };
  return null;
}

/** Defeat conditions, checked after every step. The eclipse fires the moment the
 * cycle clock hits 0.0 — no static bonus pool can hold it off (hull tier 2 banks
 * its +10 cycles once, at install time, in installUpgrade). */
export function checkLose(state) {
  if (state.hull <= 0) return { kind: 'hull', line: 'HULL BREACH — S.V. CASSINI-9 LOST IN THE SHOALS' };
  if (state.fuel <= 0 && !state.docked && state.screen === 'play') return { kind: 'adrift', line: 'FUEL EXHAUSTED — ADRIFT BEYOND THE RETURN LANE' };
  if (state.cycle <= 0) return { kind: 'eclipse', line: 'ECLIPSE SEALED THE RETURN LANE — SIGNAL LOST' };
  return null;
}

/** Final survey rating from the expedition totals. */
export function surveyRating(state) {
  const sites = state.sector.sites.filter((s) => s.scanned).length;
  const score = state.data + sites * 40 + state.resonance * 200 + state.upgradesInstalled * 60;
  if (score >= 2600) return 'S';
  if (score >= 1900) return 'A';
  if (score >= 1200) return 'B';
  return 'C';
}
