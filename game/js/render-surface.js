// Canvas renderer for the Planet Surface View: atmospheric horizon, stratified
// geological cross-section, three survey-site beacons, the tether-skiff and its
// drill beam. Deterministic per surface seed.
import { biomeOf } from './galaxy.js';

/** Draw the landed world's surface into `ctx` for `state.surface`. */
export function drawSurface(ctx, state, w, h) {
  const surface = state.surface;
  if (!surface) return;
  const site = surface.site;
  const biome = biomeOf(site);
  // Sky: deep space above, biome-tinted atmosphere band at the horizon.
  const sky = ctx.createLinearGradient(0, 0, 0, h * 0.55);
  sky.addColorStop(0, '#0B0E14');
  sky.addColorStop(1, '#141A26');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, h * 0.55);
  ctx.fillStyle = biome.atmo;
  ctx.fillRect(0, h * 0.48, w, h * 0.07);
  // Stars above the horizon.
  let s = site.surfaceSeed;
  const rnd = () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
  ctx.fillStyle = '#AEB9CC';
  for (let i = 0; i < 60; i += 1) {
    ctx.globalAlpha = 0.2 + rnd() * 0.5;
    ctx.fillRect(rnd() * w, rnd() * h * 0.42, 1.5, 1.5);
  }
  ctx.globalAlpha = 1;
  // The binary star, low on the horizon.
  ctx.fillStyle = '#E5A038';
  ctx.beginPath();
  ctx.arc(w * 0.82, h * 0.4, 14, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#DCE3EE';
  ctx.beginPath();
  ctx.arc(w * 0.82 + 26, h * 0.4 - 8, 8, 0, Math.PI * 2);
  ctx.fill();

  // Geological cross-section: ridged surface line over stratified bands.
  const horizon = h * 0.55;
  const ridges = surface.ridges;
  ctx.beginPath();
  ctx.moveTo(0, horizon + (1 - ridges[0]) * 40);
  for (let i = 1; i < ridges.length; i += 1) {
    ctx.lineTo((i / (ridges.length - 1)) * w, horizon + (1 - ridges[i]) * 40);
  }
  ctx.lineTo(w, h);
  ctx.lineTo(0, h);
  ctx.closePath();
  const strata = ctx.createLinearGradient(0, horizon, 0, h);
  strata.addColorStop(0, biome.base);
  strata.addColorStop(0.35, biome.dark);
  strata.addColorStop(0.7, biome.band);
  strata.addColorStop(1, '#0B0E14');
  ctx.fillStyle = strata;
  ctx.fill();
  // Strata seams.
  ctx.strokeStyle = 'rgba(11,14,20,0.5)';
  ctx.lineWidth = 1;
  for (let i = 1; i <= 4; i += 1) {
    const y = horizon + ((h - horizon) * i) / 5;
    ctx.beginPath();
    ctx.moveTo(0, y);
    for (let x = 0; x <= w; x += 40) {
      ctx.lineTo(x, y + Math.sin(x * 0.01 + i) * 6);
    }
    ctx.stroke();
  }
  // Surface ridge line.
  ctx.strokeStyle = biome.light;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, horizon + (1 - ridges[0]) * 40);
  for (let i = 1; i < ridges.length; i += 1) {
    ctx.lineTo((i / (ridges.length - 1)) * w, horizon + (1 - ridges[i]) * 40);
  }
  ctx.stroke();

  // Survey site beacons with 1px callout leaders.
  surface.spots.forEach((spot) => {
    const x = spot.fx * w;
    const ridgeIndex = Math.round(spot.fx * (ridges.length - 1));
    const y = horizon + (1 - ridges[ridgeIndex]) * 40;
    const selected = surface.selected === spot.index;
    const done = surface.done[spot.index];
    ctx.strokeStyle = selected ? '#4C9AFF' : '#9AA6B8';
    ctx.lineWidth = selected ? 2 : 1;
    ctx.beginPath();
    ctx.arc(x, y - 8, 9, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = done ? '#6D9B7E' : selected ? '#4C9AFF' : '#E8EDF5';
    ctx.beginPath();
    ctx.arc(x, y - 8, done ? 5 : 3.5, 0, Math.PI * 2);
    ctx.fill();
    // Leader to the label.
    ctx.strokeStyle = 'rgba(154,166,184,0.8)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(x, y - 18);
    ctx.lineTo(x, y - 46);
    ctx.stroke();
    ctx.fillStyle = selected ? '#E8EDF5' : '#9AA6B8';
    ctx.font = '600 12px "SFMono-Regular", Consolas, monospace';
    ctx.textAlign = 'center';
    ctx.fillText(`[${spot.index + 1}] ${spot.name.toUpperCase()}`, x, y - 52);
    ctx.fillStyle = '#8492A6';
    ctx.font = '500 10px "SFMono-Regular", Consolas, monospace';
    const risk = spot.risk === 'HIGH' ? '#D96B43' : spot.risk === 'MED' ? '#E5A038' : '#6D9B7E';
    ctx.fillStyle = risk;
    ctx.fillText(done ? 'EXTRACTED ✓' : `RISK ${spot.risk} · ${spot.fuelCost} t · ${spot.cycleCost.toFixed(1)} cy`, x, y - 38);
  });

  drawSkiff(ctx, surface, w, h, horizon, ridges);
  drawDrill(ctx, surface, w, h, horizon, ridges);
  // World label.
  ctx.fillStyle = '#E8EDF5';
  ctx.font = '600 14px "SFMono-Regular", Consolas, monospace';
  ctx.textAlign = 'left';
  ctx.fillText(`${site.code} — ${site.name.toUpperCase()}`, 16, 28);
  ctx.fillStyle = '#9AA6B8';
  ctx.font = '500 11px "SFMono-Regular", Consolas, monospace';
  ctx.fillText(`${biome.label.toUpperCase()} · SURFACE SURVEY · SKIFF TETHERED`, 16, 46);
}

/** The tether-skiff: squat three-legged lander with a drill mast, at the selected site. */
function drawSkiff(ctx, surface, w, h, horizon, ridges) {
  const spot = surface.spots[surface.selected];
  const x = spot.fx * w;
  const ridgeIndex = Math.round(spot.fx * (ridges.length - 1));
  const groundY = horizon + (1 - ridges[ridgeIndex]) * 40;
  const y = groundY - 8;
  ctx.save();
  ctx.translate(x, y);
  // Legs.
  ctx.strokeStyle = '#4F5D75';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(-14, -6);
  ctx.lineTo(-22, 8);
  ctx.moveTo(14, -6);
  ctx.lineTo(22, 8);
  ctx.moveTo(0, -6);
  ctx.lineTo(0, 8);
  ctx.stroke();
  // Hull.
  ctx.fillStyle = '#DCE3EE';
  ctx.beginPath();
  ctx.moveTo(-16, -6);
  ctx.lineTo(16, -6);
  ctx.lineTo(12, -22);
  ctx.lineTo(-12, -22);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#4F5D75';
  ctx.lineWidth = 1;
  ctx.stroke();
  // Drill mast.
  ctx.strokeStyle = '#C9B458';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, -22);
  ctx.lineTo(0, -34);
  ctx.stroke();
  // Cockpit slit.
  ctx.fillStyle = '#4C9AFF';
  ctx.fillRect(-6, -18, 12, 3);
  ctx.restore();
  // Tether line up to the cutter in orbit.
  ctx.strokeStyle = 'rgba(76,154,255,0.5)';
  ctx.setLineDash([3, 5]);
  ctx.beginPath();
  ctx.moveTo(x, y - 34);
  ctx.lineTo(x, 60);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.fillStyle = '#9AA6B8';
  ctx.font = '500 10px "SFMono-Regular", Consolas, monospace';
  ctx.textAlign = 'left';
  ctx.fillText('TETHER TO S.V. CASSINI-9', x + 8, 66);
}

/** Extraction beam while the drill runs, with a progress bar. */
function drawDrill(ctx, surface, w, h, horizon, ridges) {
  if (!surface.drilling) return;
  const spot = surface.spots[surface.selected];
  const x = spot.fx * w;
  const ridgeIndex = Math.round(spot.fx * (ridges.length - 1));
  const groundY = horizon + (1 - ridges[ridgeIndex]) * 40;
  const beam = ctx.createLinearGradient(0, groundY - 42, 0, groundY + 90);
  beam.addColorStop(0, 'rgba(76,154,255,0.85)');
  beam.addColorStop(1, 'rgba(76,154,255,0.05)');
  ctx.fillStyle = beam;
  ctx.fillRect(x - 3, groundY - 42, 6, 132);
  // Progress bar, kept above the Surface Operations card.
  const bw = 220;
  const bx = x - bw / 2;
  const by = groundY + 64;
  ctx.fillStyle = '#0E131B';
  ctx.fillRect(bx, by, bw, 8);
  ctx.fillStyle = '#4C9AFF';
  ctx.fillRect(bx, by, bw * Math.min(1, surface.progress), 8);
  ctx.strokeStyle = '#242E3F';
  ctx.strokeRect(bx, by, bw, 8);
  ctx.fillStyle = '#E8EDF5';
  ctx.font = '600 11px "SFMono-Regular", Consolas, monospace';
  ctx.textAlign = 'center';
  ctx.fillText(`DRILLING… ${Math.round(surface.progress * 100)}%`, x, by + 24);
}
