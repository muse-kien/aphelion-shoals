// Canvas renderer for the flight map: parallax starfield, polar astrometric grid, the
// binary star, multi-layer lit planets, shear corridors, flare front, scan waves, the
// S.V. Cassini-9 cutter, drift arc and return vector. All drawing is deterministic:
// the same state paints the same pixels.
import { RING_NAMES, RING_RADII } from './content.js';
import { biomeOf, distance, findSite } from './galaxy.js';
import { returnFuelEstimate, sampleTrajectory, shipSpeed } from './physics.js';

const GRID = '#1B2433';
const ACCENT = '#4C9AFF';
const WARN = '#E5A038';
const CRIT = '#D96B43';
const INK = '#E8EDF5';

/** Renderer handle: one canvas, one draw entry point. */
export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  return {
    draw(state, cam) {
      drawSpace(ctx, state, cam);
    },
  };
}

/** Draw the flight map into `ctx` for `state`, with camera {cx, cy, zoom, w, h}. */
export function drawSpace(ctx, state, cam) {
  const { w, h } = cam;
  ctx.fillStyle = '#0B0E14';
  ctx.fillRect(0, 0, w, h);
  const toX = (x) => (x - cam.cx) * cam.zoom + w / 2;
  const toY = (y) => (y - cam.cy) * cam.zoom + h / 2;
  drawStars(ctx, state, cam, toX, toY);
  drawGrid(ctx, state, cam, toX, toY);
  drawCorridors(ctx, state, toX, toY, cam.zoom);
  drawFlare(ctx, state, cam, toX, toY);
  drawHome(ctx, state, toX, toY, cam.zoom);
  for (const site of state.sector.sites) drawSite(ctx, state, site, toX, toY, cam.zoom);
  drawExhaust(ctx, state, toX, toY);
  drawTrajectory(ctx, state, cam, toX, toY, cam.zoom);
  drawShip(ctx, state, toX, toY, cam.zoom);
  drawScan(ctx, state, toX, toY, cam.zoom);
  drawWaypoint(ctx, state, toX, toY, cam.zoom);
  drawScale(ctx, cam);
}

function drawStars(ctx, state, cam, toX, toY) {
  for (const star of state.sector.stars) {
    const par = 1 - star.layer * 0.18;
    const x = toX(star.x * par);
    const y = toY(star.y * par);
    if (x < -4 || y < -4 || x > cam.w + 4 || y > cam.h + 4) continue;
    ctx.globalAlpha = star.alpha;
    ctx.fillStyle = star.warm ? '#E8DCC8' : '#AEB9CC';
    ctx.fillRect(x, y, star.size, star.size);
  }
  ctx.globalAlpha = 1;
}

function drawGrid(ctx, state, cam, toX, toY) {
  ctx.strokeStyle = GRID;
  ctx.lineWidth = 1;
  ctx.setLineDash([4, 6]);
  for (let i = 0; i < 3; i += 1) {
    ctx.beginPath();
    ctx.arc(toX(0), toY(0), RING_RADII[i] * cam.zoom, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = '#8492A6';
    ctx.font = '500 10px "SFMono-Regular", Consolas, monospace';
    ctx.textAlign = 'left';
    ctx.fillText(RING_NAMES[i], toX(0) + 6, toY(0) - RING_RADII[i] * cam.zoom + 14);
    ctx.setLineDash([4, 6]);
  }
  ctx.setLineDash([]);
  // 30-degree azimuth hairlines.
  ctx.globalAlpha = 0.12;
  for (let i = 0; i < 12; i += 1) {
    const a = (i * Math.PI) / 6;
    ctx.beginPath();
    ctx.moveTo(toX(0), toY(0));
    ctx.lineTo(toX(Math.cos(a) * 1250), toY(Math.sin(a) * 1250));
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
  // Central binary star: warm amber + pale blue-white discs inside the exclusion ring.
  ctx.strokeStyle = '#3B4B66';
  ctx.beginPath();
  ctx.arc(toX(0), toY(0), 150 * cam.zoom, 0, Math.PI * 2);
  ctx.stroke();
  const t = state.animTime;
  const bx = Math.cos(t * 0.35) * 26;
  const by = Math.sin(t * 0.35) * 26;
  // Soft corona glow so the binary reads as a star even at thumbnail scale.
  const glow = ctx.createRadialGradient(toX(0), toY(0), 4, toX(0), toY(0), 64 * cam.zoom);
  glow.addColorStop(0, 'rgba(229,160,56,0.22)');
  glow.addColorStop(1, 'rgba(229,160,56,0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(toX(0), toY(0), 64 * cam.zoom, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#E5A038';
  ctx.beginPath();
  ctx.arc(toX(bx), toY(by), 22 * cam.zoom, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#DCE3EE';
  ctx.beginPath();
  ctx.arc(toX(-bx), toY(-by), 15 * cam.zoom, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#8492A6';
  ctx.font = '500 10px "SFMono-Regular", Consolas, monospace';
  ctx.textAlign = 'center';
  ctx.fillText('APHELION BINARY', toX(0), toY(0) + 172 * cam.zoom);
}

function drawCorridors(ctx, state, toX, toY, zoom) {
  ctx.strokeStyle = 'rgba(76,154,255,0.45)';
  ctx.lineWidth = 1;
  ctx.setLineDash([10, 7]);
  for (const c of state.sector.corridors) {
    ctx.beginPath();
    ctx.moveTo(toX(c.x1), toY(c.y1));
    ctx.lineTo(toX(c.x2), toY(c.y2));
    ctx.stroke();
  }
  ctx.setLineDash([]);
  ctx.fillStyle = 'rgba(76,154,255,0.8)';
  ctx.font = '500 10px "SFMono-Regular", Consolas, monospace';
  ctx.textAlign = 'left';
  const c0 = state.sector.corridors[0];
  if (c0) ctx.fillText('SHEAR LANE', toX((c0.x1 + c0.x2) / 2), toY((c0.y1 + c0.y2) / 2) - 8);
}

function drawFlare(ctx, state, cam, toX, toY) {
  const flare = state.sector.flare;
  if (!flare.active) return;
  const a = flare.angle;
  const x1 = Math.cos(a - flare.width / 2);
  const y1 = Math.sin(a - flare.width / 2);
  const x2 = Math.cos(a + flare.width / 2);
  const y2 = Math.sin(a + flare.width / 2);
  ctx.fillStyle = 'rgba(229,160,56,0.10)';
  ctx.beginPath();
  ctx.moveTo(toX(0), toY(0));
  ctx.lineTo(toX(x1 * 1250), toY(y1 * 1250));
  ctx.lineTo(toX(x2 * 1250), toY(y2 * 1250));
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(229,160,56,0.65)';
  ctx.setLineDash([6, 5]);
  ctx.beginPath();
  ctx.moveTo(toX(x1 * 1250), toY(y1 * 1250));
  ctx.lineTo(toX(0), toY(0));
  ctx.lineTo(toX(x2 * 1250), toY(y2 * 1250));
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.fillStyle = WARN;
  ctx.font = '600 11px "SFMono-Regular", Consolas, monospace';
  ctx.textAlign = 'center';
  ctx.fillText('SOLAR FLARE FRONT — SHELTER IN A SHADOW CONE', toX(Math.cos(a) * 1080), toY(Math.sin(a) * 1080));
}

function drawHome(ctx, state, toX, toY, zoom) {
  const home = state.sector.home;
  const x = toX(home.x);
  const y = toY(home.y);
  const r = home.size * zoom;
  ctx.strokeStyle = ACCENT;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(x, y, r + 10, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#19202E';
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#3B4B66';
  ctx.stroke();
  // Drydock arms.
  ctx.strokeStyle = '#4F5D75';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(x - r - 12, y);
  ctx.lineTo(x + r + 12, y);
  ctx.stroke();
  ctx.fillStyle = INK;
  ctx.font = '600 11px "SFMono-Regular", Consolas, monospace';
  ctx.textAlign = 'center';
  ctx.fillText('ANCHORAGE ZERO', x, y - r - 18);
  ctx.fillStyle = '#9AA6B8';
  ctx.font = '500 10px "SFMono-Regular", Consolas, monospace';
  ctx.fillText('HOME DRYDOCK — REFUEL · REFIT', x, y + r + 24);
}

/** One planet/site: five procedural layers, terminator, rings, capture ring, callout. */
function drawSite(ctx, state, site, toX, toY, zoom) {
  const x = toX(site.x);
  const y = toY(site.y);
  const r = Math.max(6, site.size * zoom);
  const biome = biomeOf(site);
  const sunAngle = Math.atan2(-site.y, -site.x); // light comes from the binary star

  if (site.hidden && !site.scanned) {
    // Uncharted microlens: only a dashed ghost ring until a scan finds it.
    ctx.strokeStyle = 'rgba(132,146,166,0.5)';
    ctx.setLineDash([3, 4]);
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    return;
  }

  // Capture ring when the ship is in landing range.
  const near = state.nearSite === site;
  ctx.strokeStyle = near ? ACCENT : 'rgba(59,75,102,0.7)';
  ctx.lineWidth = near ? 1.5 : 1;
  ctx.beginPath();
  ctx.arc(x, y, r + 8, 0, Math.PI * 2);
  ctx.stroke();

  // Layer 1: base mineral disc with biome bands.
  ctx.save();
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.clip();
  ctx.fillStyle = biome.base;
  ctx.fillRect(x - r, y - r, r * 2, r * 2);
  drawBiomeBands(ctx, biome, x, y, r, state.animTime);
  // Layer 2: directional terminator — night hemisphere toward the star's far side.
  const grad = ctx.createLinearGradient(
    x + Math.cos(sunAngle) * r, y + Math.sin(sunAngle) * r,
    x - Math.cos(sunAngle) * r, y - Math.sin(sunAngle) * r,
  );
  grad.addColorStop(0, 'rgba(11,14,20,0)');
  grad.addColorStop(0.55, 'rgba(11,14,20,0.12)');
  grad.addColorStop(1, 'rgba(11,14,20,0.72)');
  ctx.fillStyle = grad;
  ctx.fillRect(x - r, y - r, r * 2, r * 2);
  // Layer 3: atmospheric rim on the sunlit limb.
  ctx.strokeStyle = biome.atmo;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(x, y, r - 0.75, sunAngle - 1.1, sunAngle + 1.1);
  ctx.stroke();
  ctx.restore();

  // Layer 4: rings for the gas giant, jagged profile for wrecks and comets.
  if (site.kind === 'giant') {
    ctx.strokeStyle = 'rgba(220,227,238,0.55)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(x, y, r * 1.9, r * 0.42, -0.35, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(220,227,238,0.28)';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.ellipse(x, y, r * 1.7, r * 0.36, -0.35, 0, Math.PI * 2);
    ctx.stroke();
  }
  if (site.kind === 'derelict' || site.kind === 'comet' || site.kind === 'reef') {
    drawJagged(ctx, x, y, r, site.surfaceSeed);
  }
  // Layer 5: callout bracket with code, name and distance.
  const scanned = site.scanned;
  ctx.strokeStyle = scanned ? '#3B4B66' : 'rgba(132,146,166,0.7)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(x + r * 0.7, y - r * 0.7);
  ctx.lineTo(x + r + 14, y - r - 14);
  ctx.lineTo(x + r + 46, y - r - 14);
  ctx.stroke();
  ctx.fillStyle = scanned ? INK : '#8492A6';
  ctx.font = '600 11px "SFMono-Regular", Consolas, monospace';
  ctx.textAlign = 'left';
  const d = Math.round(distance(state.ship.x, state.ship.y, site.x, site.y));
  ctx.fillText(`${site.code} ${scanned ? site.name.toUpperCase() : 'UNCHARTED'}`, x + r + 48, y - r - 18);
  ctx.fillStyle = '#9AA6B8';
  ctx.font = '500 10px "SFMono-Regular", Consolas, monospace';
  ctx.fillText(scanned ? `${biome.label.toUpperCase()} · ${d} u` : `${d} u — SCAN TO REVEAL`, x + r + 48, y - r - 4);
  if (!scanned) {
    ctx.strokeStyle = 'rgba(132,146,166,0.6)';
    ctx.setLineDash([3, 4]);
    ctx.beginPath();
    ctx.arc(x, y, r + 3, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
  }
  if (site.resonance && site.scanned) {
    ctx.fillStyle = state.resonance > 0 && site.visited ? ACCENT : WARN;
    ctx.font = '600 10px "SFMono-Regular", Consolas, monospace';
    ctx.fillText('◆ RESONANCE NODE', x + r + 48, y - r + 10);
  }
}

function drawBiomeBands(ctx, biome, x, y, r, t) {
  ctx.save();
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.clip();
  ctx.strokeStyle = biome.band;
  ctx.globalAlpha = 0.55;
  ctx.lineWidth = Math.max(1, r * 0.08);
  if (biome.style === 'bands') {
    for (let i = -3; i <= 3; i += 1) {
      ctx.beginPath();
      ctx.moveTo(x - r, y + i * r * 0.32 + Math.sin(t * 0.1 + i) * 2);
      ctx.bezierCurveTo(x - r * 0.3, y + i * r * 0.32 - r * 0.12, x + r * 0.3, y + i * r * 0.32 + r * 0.12, x + r, y + i * r * 0.32);
      ctx.stroke();
    }
  } else if (biome.style === 'fracture') {
    for (let i = 0; i < 5; i += 1) {
      const a = (i / 5) * Math.PI * 2 + 0.4;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
      ctx.stroke();
    }
    ctx.fillStyle = biome.light;
    ctx.globalAlpha = 0.5;
    ctx.beginPath();
    ctx.ellipse(x - r * 0.25, y - r * 0.45, r * 0.55, r * 0.28, -0.4, 0, Math.PI * 2);
    ctx.fill();
  } else if (biome.style === 'cracks') {
    ctx.lineWidth = 1;
    for (let i = 0; i < 6; i += 1) {
      const a = (i / 6) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(x + Math.cos(a) * r * 0.3, y + Math.sin(a) * r * 0.3);
      ctx.lineTo(x + Math.cos(a + 0.5) * r * 0.9, y + Math.sin(a + 0.5) * r * 0.9);
      ctx.stroke();
    }
    ctx.fillStyle = biome.light;
    ctx.globalAlpha = 0.6;
    ctx.beginPath();
    ctx.arc(x + r * 0.3, y - r * 0.2, r * 0.16, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(x - r * 0.35, y + r * 0.3, r * 0.11, 0, Math.PI * 2);
    ctx.fill();
  } else if (biome.style === 'crater') {
    ctx.fillStyle = biome.dark;
    for (let i = 0; i < 5; i += 1) {
      const a = (i / 5) * Math.PI * 2 + 0.7;
      ctx.beginPath();
      ctx.arc(x + Math.cos(a) * r * 0.5, y + Math.sin(a) * r * 0.5, r * 0.16, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (biome.style === 'basin') {
    ctx.fillStyle = biome.light;
    ctx.globalAlpha = 0.4;
    for (let i = 0; i < 4; i += 1) {
      ctx.beginPath();
      ctx.ellipse(x - r * 0.4 + i * r * 0.28, y + r * 0.25, r * 0.2, r * 0.1, 0.3, 0, Math.PI * 2);
      ctx.fill();
    }
  } else {
    // strata: curved sedimentary arcs
    for (let i = -2; i <= 2; i += 1) {
      ctx.beginPath();
      ctx.arc(x, y + i * r * 0.34, r * 0.9, Math.PI * 1.15, Math.PI * 1.85);
      ctx.stroke();
    }
  }
  ctx.restore();
}

function drawJagged(ctx, x, y, r, seed) {
  let s = seed;
  const rnd = () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
  ctx.strokeStyle = '#4F5D75';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  const points = 9;
  for (let i = 0; i <= points; i += 1) {
    const a = (i / points) * Math.PI * 2;
    const rr = r * (0.82 + rnd() * 0.36);
    const px = x + Math.cos(a) * rr;
    const py = y + Math.sin(a) * rr;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.stroke();
}

function drawExhaust(ctx, state, toX, toY) {
  for (const tick of state.exhaust) {
    ctx.globalAlpha = Math.max(0, tick.life);
    ctx.fillStyle = '#E5A038';
    ctx.fillRect(toX(tick.x) - 1, toY(tick.y) - 1, 2, 2);
  }
  ctx.globalAlpha = 1;
}

function drawTrajectory(ctx, state, cam, toX, toY, zoom) {
  const stats = state.stats;
  const need = returnFuelEstimate(state, stats);
  const margin = state.fuel - need;
  const color = margin >= need * 0.15 ? ACCENT : margin >= 0 ? WARN : CRIT;
  // Drift prediction arc, 6 seconds ahead.
  const pts = sampleTrajectory(state, 6);
  ctx.strokeStyle = color;
  ctx.lineWidth = 1.5;
  ctx.setLineDash([2, 5]);
  ctx.beginPath();
  pts.forEach((p, i) => {
    if (i === 0) ctx.moveTo(toX(p.x), toY(p.y));
    else ctx.lineTo(toX(p.x), toY(p.y));
  });
  ctx.stroke();
  ctx.setLineDash([]);
  // Dashed return vector to Anchorage Zero.
  ctx.strokeStyle = color;
  ctx.globalAlpha = 0.75;
  ctx.setLineDash([8, 6]);
  ctx.beginPath();
  ctx.moveTo(toX(state.ship.x), toY(state.ship.y));
  ctx.lineTo(toX(state.sector.home.x), toY(state.sector.home.y));
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.globalAlpha = 1;
  // Return-fuel readout at the arc's midpoint, clamped inside the viewport.
  const mx = Math.min(Math.max(toX((state.ship.x + state.sector.home.x) / 2), 90), cam.w - 90);
  const my = Math.min(Math.max(toY((state.ship.y + state.sector.home.y) / 2), 72), cam.h - 24);
  ctx.fillStyle = color;
  ctx.font = '600 11px "SFMono-Regular", Consolas, monospace';
  ctx.textAlign = 'center';
  ctx.fillText(`RETURN ${need.toFixed(1)} t · MARGIN ${margin >= 0 ? '+' : ''}${margin.toFixed(1)} t`, mx, my - 8);
  // Velocity readout by the ship.
  ctx.fillStyle = '#9AA6B8';
  ctx.font = '500 10px "SFMono-Regular", Consolas, monospace';
  ctx.fillText(`${shipSpeed(state).toFixed(1)} u/s`, toX(state.ship.x), toY(state.ship.y) + 34);
}

function drawShip(ctx, state, toX, toY, zoom) {
  const ship = state.ship;
  const x = toX(ship.x);
  const y = toY(ship.y);
  const scale = Math.max(0.8, zoom);
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(ship.angle);
  // Thruster plumes while thrusting.
  if (ship.thrusting) {
    ctx.fillStyle = '#E5A038';
    ctx.beginPath();
    ctx.moveTo(-14 * scale, -5 * scale);
    ctx.lineTo(-30 * scale, 0);
    ctx.lineTo(-14 * scale, 5 * scale);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#E8EDF5';
    ctx.beginPath();
    ctx.moveTo(-14 * scale, -2.5 * scale);
    ctx.lineTo(-24 * scale, 0);
    ctx.lineTo(-14 * scale, 2.5 * scale);
    ctx.closePath();
    ctx.fill();
  }
  // Twin sensor booms.
  ctx.strokeStyle = '#4F5D75';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(2 * scale, -6 * scale);
  ctx.lineTo(16 * scale, -6 * scale);
  ctx.moveTo(2 * scale, 6 * scale);
  ctx.lineTo(16 * scale, 6 * scale);
  ctx.stroke();
  // Brass dish between the booms.
  ctx.fillStyle = '#C9B458';
  ctx.beginPath();
  ctx.arc(12 * scale, 0, 3.5 * scale, 0, Math.PI * 2);
  ctx.fill();
  // Faceted hexagonal crew hull.
  ctx.fillStyle = '#DCE3EE';
  ctx.beginPath();
  ctx.moveTo(10 * scale, 0);
  ctx.lineTo(2 * scale, -7 * scale);
  ctx.lineTo(-10 * scale, -7 * scale);
  ctx.lineTo(-14 * scale, 0);
  ctx.lineTo(-10 * scale, 7 * scale);
  ctx.lineTo(2 * scale, 7 * scale);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#4F5D75';
  ctx.lineWidth = 1;
  ctx.stroke();
  // Cerulean cockpit slit.
  ctx.fillStyle = ACCENT;
  ctx.fillRect(2 * scale, -1 * scale, 6 * scale, 2 * scale);
  // Aft vernier bells.
  ctx.fillStyle = '#4F5D75';
  ctx.fillRect(-16 * scale, -5 * scale, 3 * scale, 3 * scale);
  ctx.fillRect(-16 * scale, 2 * scale, 3 * scale, 3 * scale);
  // Bow aim tick.
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(16 * scale, 0);
  ctx.lineTo(21 * scale, 0);
  ctx.stroke();
  ctx.restore();
  // Ship label.
  ctx.fillStyle = INK;
  ctx.font = '600 11px "SFMono-Regular", Consolas, monospace';
  ctx.textAlign = 'center';
  ctx.fillText('S.V. CASSINI-9', x, y - 26);
}

function drawScan(ctx, state, toX, toY, zoom) {
  const scan = state.scan;
  if (!scan) return;
  const x = toX(scan.x);
  const y = toY(scan.y);
  const r = scan.radius * zoom;
  ctx.strokeStyle = ACCENT;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(76,154,255,0.35)';
  ctx.beginPath();
  ctx.arc(x, y, r * 0.66, 0, Math.PI * 2);
  ctx.stroke();
  // Range ticks.
  for (let i = 0; i < 12; i += 1) {
    const a = (i / 12) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(x + Math.cos(a) * (r - 6), y + Math.sin(a) * (r - 6));
    ctx.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
    ctx.stroke();
  }
  // Lock-on reticles on newly revealed sites.
  for (const code of scan.revealed) {
    const site = state.sector.sites.find((s) => s.code === code);
    if (!site) continue;
    const sx = toX(site.x);
    const sy = toY(site.y);
    const sr = site.size * zoom + 12;
    ctx.strokeStyle = ACCENT;
    ctx.lineWidth = 2;
    for (let c = 0; c < 4; c += 1) {
      const a0 = (c * Math.PI) / 2 + Math.PI / 4;
      ctx.beginPath();
      ctx.arc(sx, sy, sr, a0, a0 + Math.PI / 5);
      ctx.stroke();
    }
  }
}

function drawWaypoint(ctx, state, toX, toY, zoom) {
  if (!state.waypoint) return;
  // findSite covers sector.home (AZ-00) as well as the 18 sites, and a waypoint
  // stays drawn on a scanned target — LOCATE / PLOT COURSE must remain visible.
  const site = findSite(state.sector, state.waypoint);
  if (!site) return;
  const x = toX(site.x);
  const y = toY(site.y);
  ctx.strokeStyle = WARN;
  ctx.lineWidth = 1.5;
  ctx.setLineDash([4, 4]);
  ctx.beginPath();
  ctx.arc(x, y, (site.size + 18) * zoom, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.fillStyle = WARN;
  ctx.font = '600 10px "SFMono-Regular", Consolas, monospace';
  ctx.textAlign = 'center';
  ctx.fillText('WAYPOINT ◇', x, y - (site.size + 24) * zoom);
}

function drawScale(ctx, cam) {
  ctx.fillStyle = '#8492A6';
  ctx.font = '500 10px "SFMono-Regular", Consolas, monospace';
  ctx.textAlign = 'right';
  ctx.fillText('CHART SCALE 100 u', cam.w - 12, cam.h - 12);
  ctx.strokeStyle = '#3B4B66';
  ctx.beginPath();
  ctx.moveTo(cam.w - 12 - 100 * cam.zoom, cam.h - 22);
  ctx.lineTo(cam.w - 12, cam.h - 22);
  ctx.stroke();
}
