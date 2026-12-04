// Planet Surface View: deterministic terrain for a landed world, three survey sites
// per world, and the extract / deep-bore risk-reward resolution.
import { createPrng, range, rangeInt } from './prng.js';

export const SURFACE_SITE_NAMES = [
  ['Thermal Fumarole', 'Derelict Probe', 'Deep Core Seam'],
  ['Cryo-Brine Vent', 'Derelict Survey Pod', 'Deep Basalt Seam'],
  ['Ice Fissure', 'Old Landing Struts', 'Sub-Ice Cavern'],
  ['Sulphur Vent', 'Glass Monolith Shard', 'Magma Tube'],
];

/**
 * Build the surface of `site`: a seeded ridge line, strata bands and three survey
 * sites with costs and yields. Deterministic per (site.surfaceSeed).
 */
export function buildSurface(site) {
  const rng = createPrng(site.surfaceSeed);
  const ridges = [];
  for (let i = 0; i <= 24; i += 1) {
    ridges.push(range(rng, 0.42, 0.78));
  }
  const names = SURFACE_SITE_NAMES[rangeInt(rng, 0, SURFACE_SITE_NAMES.length - 1)];
  // Outer rings pay more: data/alloy scale with ring (Ring 2 pays 1.8x Ring 0), and
  // fuel follows the discovery class, so a fuel cache actually yields cache fuel.
  const ringScale = 1 + site.ring * 0.4;
  const fuelRange = site.discovery === 'cryo' ? [12, 24]
    : site.discovery === 'cache' ? [18, 30]
    : site.discovery === 'cavern' ? [6, 14]
    : [0, 6];
  const spots = [0.22, 0.5, 0.78].map((fx, i) => ({
    index: i,
    name: names[i],
    fx,
    risk: ['LOW', 'MED', 'HIGH'][i],
    fuelCost: [2, 3, 5][i],
    cycleCost: [1.0, 1.5, 2.5][i],
    data: Math.round((rangeInt(rng, 60, 140) + i * 60) * ringScale),
    alloy: Math.round((rangeInt(rng, 8, 22) + i * 10) * ringScale),
    fuel: rangeInt(rng, fuelRange[0], fuelRange[1]),
  }));
  return { site, ridges, spots, selected: 0, drilling: false, progress: 0, done: [false, false, false] };
}

/**
 * Extract at the selected surface site. `deep` is the risky deep bore: double yield,
 * extra fuel and cycles, and a hull risk roll from the seeded stream.
 * Returns a result object the UI logs; null when the action is not available.
 */
export function extract(state, deep) {
  const surface = state.surface;
  if (!surface || surface.drilling) return null;
  const spot = surface.spots[surface.selected];
  if (surface.done[surface.selected]) return null;
  const fuelCost = spot.fuelCost + (deep ? 4 : 0);
  const cycleCost = spot.cycleCost * (deep ? 1.6 : 1) * (state.upgrades.skiff >= 1 ? 0.7 : 1);
  if (state.fuel < fuelCost) return { ok: false, reason: 'INSUFFICIENT FUEL FOR EXTRACTION' };
  state.fuel = Math.max(0, state.fuel - fuelCost);
  state.cycle = Math.max(0, state.cycle - cycleCost);
  const mult = deep ? 2 : 1;
  const data = Math.round(spot.data * mult * (state.upgrades.skiff >= 1 ? 1.15 : 1));
  const alloy = Math.round(spot.alloy * mult);
  const fuel = Math.round(spot.fuel * mult * (state.upgrades.tank >= 1 && state.surface.site.discovery === 'cryo' ? 1.3 : 1));
  state.data += data;
  state.alloy += alloy;
  state.fuel = Math.min(state.stats.maxFuel, state.fuel + fuel);
  surface.done[surface.selected] = true;
  surface.drilling = true;
  surface.progress = 0;
  surface.lastResult = { spot, data, alloy, fuel, deep };
  // Deep bore on a HIGH-risk spot can cave in: seeded 1-in-4 hull hit, waived by the T3 winch.
  let hullHit = 0;
  if (deep && spot.risk === 'HIGH' && state.upgrades.skiff < 2) {
    if (state.rng() < 0.25) {
      hullHit = 12;
      state.hull = Math.max(0, state.hull - hullHit);
    }
  }
  surface.lastResult.hullHit = hullHit;
  state.surface.site.visited = true;
  return surface.lastResult;
}

/** Advance the drill animation one step; returns true while drilling. */
export function stepSurface(state, dt) {
  const surface = state.surface;
  if (!surface || !surface.drilling) return false;
  surface.progress += dt / 1.4;
  if (surface.progress >= 1) {
    surface.drilling = false;
    surface.progress = 0;
    const r = surface.lastResult;
    if (r) {
      state.banner = {
        text: `EXTRACTED — ${r.spot.name.toUpperCase()} | +${r.data} sU | +${r.alloy} u ALLOY${r.fuel ? ` | +${r.fuel} t FUEL` : ''}${r.hullHit ? ` | HULL -${r.hullHit}%` : ''}`,
        kind: r.hullHit ? 'warn' : 'good',
      };
      state.bannerUntil = 4;
    }
  }
  return surface.drilling;
}
