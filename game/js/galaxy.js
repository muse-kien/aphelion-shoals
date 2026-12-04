// Seeded generation of one Aphelion Shoals sector: the 19 bodies, the shear corridors,
// the hidden microlens anomalies and the starfield. Pure function of the seed.
import { BIOMES, LOG_LINES, LOG_LINES_BY_DISCOVERY, RING_RADII, SITE_TEMPLATES } from './content.js';
import { pick, range, rangeInt, shuffle } from './prng.js';

/** Home drydock at the centre of the Inner Ring. */
export const HOME = { code: 'AZ-00', name: 'Anchorage Zero', ring: -1, biome: 'amberGas', kind: 'home', discovery: 'cache', size: 40, x: 0, y: -40 };

/**
 * Build the sector for `seed`. Sites sit on three rings at seeded angles with seeded
 * jitter; each carries its discovery yields, a log line and a surface seed.
 */
export function buildSector(seed, rng) {
  const usedAngles = [[], [], []];
  const sites = SITE_TEMPLATES.map((tpl, index) => {
    const ringRadius = RING_RADII[tpl.ring];
    let angle = (index * 2.39996) % (Math.PI * 2); // golden-angle spread
    angle += range(rng, -0.22, 0.22);
    // Keep neighbours on the same ring from crowding each other.
    let guard = 0;
    while (usedAngles[tpl.ring].some((a) => Math.abs(a - angle) < 0.5) && guard < 12) {
      angle += 0.35;
      guard += 1;
    }
    usedAngles[tpl.ring].push(angle);
    const radius = ringRadius + range(rng, -26, 26);
    const x = Math.cos(angle) * radius;
    const y = Math.sin(angle) * radius;
    const line = pick(rng, LOG_LINES_BY_DISCOVERY[tpl.discovery]);
    return {
      ...tpl,
      x, y, angle, radius,
      scanned: false,
      visited: false,
      hidden: tpl.discovery === 'microlens',
      surfaceSeed: rangeInt(rng, 1, 999983),
      logLine: line,
      yields: null, // filled on first scan from DISCOVERIES + this rng stream
    };
  });
  const home = { ...HOME, scanned: true, visited: true, hidden: false, surfaceSeed: 7, logLine: 'Home drydock. Tanks full, hull patched, chart waiting.', yields: null };

  // Two gravity shear corridors: dashed lanes between fixed ring points.
  const corridors = [];
  for (let i = 0; i < 2; i += 1) {
    const a = range(rng, 0, Math.PI * 2);
    const b = a + range(rng, 0.9, 1.6);
    corridors.push({
      x1: Math.cos(a) * 340, y1: Math.sin(a) * 340,
      x2: Math.cos(b) * 960, y2: Math.sin(b) * 960,
    });
  }

  // Solar flare front: a sweeping amber band, timed to arrive mid-expedition.
  const flare = { angle: range(rng, 0, Math.PI * 2), width: 0.55, speed: 0.011, progress: 0 };

  // Three parallax star layers, seeded so the chart is identical for a seed.
  const stars = [];
  for (let layer = 0; layer < 3; layer += 1) {
    const count = [150, 110, 70][layer];
    for (let i = 0; i < count; i += 1) {
      stars.push({
        x: range(rng, -1300, 1300), y: range(rng, -1300, 1300),
        size: layer === 0 ? 1 : 2, alpha: range(rng, 0.15, 0.7),
        warm: rng() < 0.3, layer,
      });
    }
  }

  // The order the log lines are dealt from, so replays read the same entries.
  const logDeck = shuffle(rng, LOG_LINES.slice());
  return { seed, sites, home, corridors, flare, stars, logDeck, logCursor: 0 };
}

/** A site by code, home included. */
export function findSite(sector, code) {
  if (code === HOME.code) return sector.home;
  return sector.sites.find((s) => s.code === code) ?? null;
}

/** Distance between two world points. */
export function distance(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

/** Biome palette for a site. */
export function biomeOf(site) {
  return BIOMES[site.biome];
}
