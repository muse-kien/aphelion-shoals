// Newtonian flight: thrust, drift, gravity slingshots, fuel and cycle burn, and the
// return-to-Anchorage margin solver. Pure arithmetic over the game state; the loop feeds
// it fixed 1/60 s steps, so a seeded run is reproducible step for step.
import { distance } from './galaxy.js';

export const STEP = 1 / 60;
export const THRUST_ACCEL = 74; // world units per second squared
export const TURN_RATE = 2.6; // radians per second
export const DRAG = 0.12; // per second, gentle so drift still reads
export const THRUST_BURN = 2.4; // fuel tonnes per thrust-second at tier 0
export const LAND_BURN = 3.0; // fuel tonnes for a landing burn
export const SCAN_BURN = 1.0; // fuel tonnes per pulse-scan
export const CYCLE_RATE = 0.1; // cycles per real second of flight
export const CYCLE_THRUST_EXTRA = 0.02; // extra cycles per thrust-second

/**
 * Advance the ship one fixed step. `input` is {thrust, turn, brake}; `stats` carries the
 * derived ship numbers (burn multiplier, max fuel). Returns burn applied this step.
 */
export function stepShip(state, input, stats, dt) {
  const ship = state.ship;
  let burn = 0;
  if (input.turn !== 0) ship.angle += input.turn * TURN_RATE * dt;
  if (input.thrust && state.fuel > 0) {
    const accel = THRUST_ACCEL;
    ship.vx += Math.cos(ship.angle) * accel * dt;
    ship.vy += Math.sin(ship.angle) * accel * dt;
    burn = THRUST_BURN * stats.burnMult * dt;
    state.fuel = Math.max(0, state.fuel - burn);
    state.cycle = Math.max(0, state.cycle - CYCLE_THRUST_EXTRA * dt);
    ship.thrusting = true;
    pushExhaust(state);
  } else {
    ship.thrusting = false;
  }
  if (input.brake) {
    ship.vx *= Math.max(0, 1 - 2.4 * dt);
    ship.vy *= Math.max(0, 1 - 2.4 * dt);
  }
  // Gentle gravity from nearby bodies: slingshots, not traps.
  for (const site of state.sector.sites) {
    const d = distance(ship.x, ship.y, site.x, site.y);
    const pullRadius = site.size + 190;
    if (d > site.size + 8 && d < pullRadius) {
      const strength = 26 * (site.size / 34) * (1 - d / pullRadius);
      ship.vx += ((site.x - ship.x) / d) * strength * dt;
      ship.vy += ((site.y - ship.y) / d) * strength * dt;
    }
  }
  // The binary star pushes ships out of its exclusion ring.
  const dc = distance(ship.x, ship.y, 0, 0);
  if (dc < 150 && dc > 1) {
    ship.vx += (ship.x / dc) * 60 * dt;
    ship.vy += (ship.y / dc) * 60 * dt;
  }
  const drag = Math.max(0, 1 - DRAG * dt);
  ship.vx *= drag;
  ship.vy *= drag;
  ship.x += ship.vx * dt;
  ship.y += ship.vy * dt;
  // Soft world edge: the shoals end at 1250 units.
  const r = Math.hypot(ship.x, ship.y);
  if (r > 1250) {
    ship.x *= 1250 / r;
    ship.y *= 1250 / r;
    ship.vx *= 0.5;
    ship.vy *= 0.5;
  }
  return burn;
}

/** Leave a fading exhaust tick behind the ship while it thrusts. */
function pushExhaust(state) {
  const ship = state.ship;
  const bx = ship.x - Math.cos(ship.angle) * 20;
  const by = ship.y - Math.sin(ship.angle) * 20;
  state.exhaust.push({ x: bx, y: by, life: 0.9 });
  if (state.exhaust.length > 90) state.exhaust.shift();
}

/** Ship speed in u/s. */
export function shipSpeed(state) {
  return Math.hypot(state.ship.vx, state.ship.vy);
}

/**
 * Fuel needed to burn home from the ship's current state: distance over thrust
 * efficiency, plus a small braking reserve. Docking at Anchorage Zero itself is
 * free (and refuels), so no landing burn is charged here.
 */
export function returnFuelEstimate(state, stats) {
  const d = distance(state.ship.x, state.ship.y, state.sector.home.x, state.sector.home.y);
  const cruise = (d / 340) * THRUST_BURN * stats.burnMult * 2.2;
  return cruise + 0.5;
}

/**
 * Sample the drift trajectory `seconds` ahead at 12 Hz, with gravity, for the
 * prediction arc. Returns an array of {x, y} world points.
 */
export function sampleTrajectory(state, seconds) {
  const points = [];
  let { x, y, vx, vy } = state.ship;
  const dt = 1 / 12;
  for (let t = 0; t < seconds; t += dt) {
    for (const site of state.sector.sites) {
      const d = distance(x, y, site.x, site.y);
      const pullRadius = site.size + 190;
      if (d > site.size + 8 && d < pullRadius) {
        const strength = 26 * (site.size / 34) * (1 - d / pullRadius);
        vx += ((site.x - x) / d) * strength * dt;
        vy += ((site.y - y) / d) * strength * dt;
      }
    }
    const drag = Math.max(0, 1 - DRAG * dt);
    vx *= drag;
    vy *= drag;
    x += vx * dt;
    y += vy * dt;
    points.push({ x, y });
  }
  return points;
}
