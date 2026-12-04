// Boot, fixed-timestep loop, input router and screen state machine for Aphelion
// Shoals. The game runs from a fresh seeded state; ?shot=cover|surface|refit|abyssal
// stages a deterministic scene instead, paints it twice and sets window.__shotReady
// for screenshots. ?freeze=1 holds the staged frame static.
import { START_CYCLES, START_FUEL, WIN_DATA } from './content.js';
import { buildSector, findSite } from './galaxy.js';
import { createPrng, parseQuery } from './prng.js';
import { createRenderer } from './render-space.js';
import { drawSurface } from './render-surface.js';
import { derivedStats, checkLose, checkWin, installUpgrade, patchHull, refuel } from './upgrades.js';
import { addLog, fireScan, stepScan } from './scanner.js';
import { buildSurface, extract, stepSurface } from './surface.js';
import { CYCLE_RATE, LAND_BURN, STEP, stepShip } from './physics.js';
import { createUi } from './ui.js';
import { playDrill, playLockOn, playScanPing, playThrust, playWarning } from './audio.js';
import { stageShot } from './shots.js';

const MAX_FRAME = 0.25;
const query = parseQuery(window.location.search);
const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const status = document.getElementById('status');

/** A fresh expedition for `seed`. */
export function createGame(seed) {
  const rng = createPrng(seed);
  const sector = buildSector(seed, rng);
  return {
    seed,
    rng,
    sector,
    screen: 'title',
    modal: null,
    ship: { x: 120, y: -60, vx: 0, vy: 0, angle: -0.5, thrusting: false },
    fuel: START_FUEL,
    hull: 100,
    alloy: 0,
    data: 0,
    cycle: START_CYCLES,
    resonance: 0,
    upgrades: { drive: 0, tank: 0, scanner: 0, skiff: 0, hull: 0 },
    upgradesInstalled: 0,
    stats: derivedStats({ drive: 0, tank: 0, scanner: 0, skiff: 0, hull: 0 }),
    log: [],
    scan: null,
    scanCooldown: 0,
    surface: null,
    nearSite: null,
    docked: false,
    waypoint: null,
    banner: null,
    bannerUntil: 0,
    outcome: null,
    exhaust: [],
    animTime: 0,
    flareTick: 0,
    camera: { x: 120, y: -60, zoom: 0.85 },
    camOffset: { x: 0, y: 0 },
    ringName: 'INNER RING',
    steps: 0,
  };
}

let game = createGame(query.seed);

function announce(message) {
  status.textContent = message;
}

function resizeCanvas() {
  const rect = canvas.parentElement.getBoundingClientRect();
  canvas.width = Math.max(320, Math.floor(rect.width));
  canvas.height = Math.max(240, Math.floor(rect.height));
}
window.addEventListener('resize', resizeCanvas);
resizeCanvas();

// ---- input ----
const keys = new Set();
const input = { thrust: false, turn: 0, brake: false };
let mouseDown = null;

window.addEventListener('keydown', (e) => {
  if (e.repeat) return;
  keys.add(e.code);
  // Never swallow keys typed into the seed input (arrows/space edit the field);
  // handleKey also ignores flight hotkeys while an input has focus.
  if (!e.target || e.target.tagName !== 'INPUT') {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
  }
  handleKey(e.code, e);
});
window.addEventListener('keyup', (e) => keys.delete(e.code));

canvas.addEventListener('mousedown', (e) => {
  mouseDown = { x: e.clientX, y: e.clientY, moved: false };
});
window.addEventListener('mousemove', (e) => {
  if (!mouseDown) return;
  const dx = e.clientX - mouseDown.x;
  const dy = e.clientY - mouseDown.y;
  if (Math.abs(dx) + Math.abs(dy) > 4) mouseDown.moved = true;
  if (mouseDown.moved) {
    game.camOffset.x -= dx / game.camera.zoom;
    game.camOffset.y -= dy / game.camera.zoom;
    mouseDown.x = e.clientX;
    mouseDown.y = e.clientY;
  }
});
window.addEventListener('mouseup', (e) => {
  if (mouseDown && !mouseDown.moved) clickCanvas(e);
  mouseDown = null;
});
canvas.addEventListener('wheel', (e) => {
  e.preventDefault();
  game.camera.zoom = Math.min(1.5, Math.max(0.45, game.camera.zoom * (e.deltaY > 0 ? 0.9 : 1.1)));
}, { passive: false });

/** Click on the chart: set a waypoint on the nearest site within 80 screen px. */
function clickCanvas(e) {
  if (game.screen !== 'play') return;
  const rect = canvas.getBoundingClientRect();
  const sx = e.clientX - rect.left;
  const sy = e.clientY - rect.top;
  const cam = currentCamera();
  let best = null;
  let bestD = 80;
  const all = [game.sector.home, ...game.sector.sites];
  for (const site of all) {
    const px = (site.x - cam.cx) * cam.zoom + cam.w / 2;
    const py = (site.y - cam.cy) * cam.zoom + cam.h / 2;
    const d = Math.hypot(px - sx, py - sy);
    if (d < bestD) {
      bestD = d;
      best = site;
    }
  }
  if (best) {
    game.waypoint = best.code;
    game.banner = { text: `COURSE PLOTTED — ${best.name.toUpperCase()} [${best.code}]`, kind: 'good' };
    game.bannerUntil = 3;
  }
}

function currentCamera() {
  const cam = game.camera;
  // On the title screen the camera drifts on its slow orbital path (F5: the
  // drift state is real now — step() writes game.camera.x/y and this reads it).
  if (game.screen === 'title') {
    return { cx: cam.x, cy: cam.y, zoom: cam.zoom, w: canvas.width, h: canvas.height };
  }
  return {
    cx: game.ship.x + game.camOffset.x,
    cy: game.ship.y + game.camOffset.y,
    zoom: cam.zoom,
    w: canvas.width,
    h: canvas.height,
  };
}

function handleKey(code, e) {
  // Typing in the seed input: only Enter launches, every other key edits the field.
  if (e && e.target && e.target.tagName === 'INPUT') {
    if ((code === 'Enter' || code === 'NumpadEnter') && game.screen === 'title') startGame();
    return;
  }
  if (game.screen === 'title' && (code === 'Enter' || code === 'NumpadEnter' || code === 'Space')) {
    startGame();
    return;
  }
  if (code === 'Escape') {
    // The end-of-run Dossier cannot be closed: closing it strands the player on
    // a frozen 'over' screen with no restart path.
    if (game.screen === 'over') return;
    if (game.modal) {
      closeModal();
      return;
    }
    if (game.screen === 'surface') {
      ascend();
      return;
    }
    return;
  }
  // Replay lives above the modal guard: [N] must work while the Dossier is open.
  if (code === 'KeyN' && game.screen === 'over') {
    restart(false);
    return;
  }
  // Tab keys switch panels while a modal is open (except on the end screen,
  // where the Dossier must stay put).
  if (game.modal && game.screen !== 'over' && game.screen !== 'title') {
    if (code === 'KeyL') {
      openModal('log');
      return;
    }
    if (code === 'KeyU' && game.docked) {
      openModal('refit');
      return;
    }
  }
  if (game.modal) return;
  // No flight hotkeys on the title screen (L must not open the Archive over it).
  if (game.screen === 'title') return;
  if (code === 'KeyL') {
    openModal('log');
    return;
  }
  if (code === 'KeyU') {
    if (game.docked) openModal('refit');
    return;
  }
  if (code === 'KeyM') {
    game.camOffset.x = 0;
    game.camOffset.y = 0;
    return;
  }
  if (game.screen === 'play') {
    if (code === 'Space') doScan();
    else if (code === 'KeyE') doInteract();
  } else if (game.screen === 'surface') {
    if (code === 'KeyE') doExtract(false);
    else if (code === 'Digit1' || code === 'Numpad1') selectSite(0);
    else if (code === 'Digit2' || code === 'Numpad2') selectSite(1);
    else if (code === 'Digit3' || code === 'Numpad3') selectSite(2);
  }
}

function startGame() {
  // Read the seed field at launch: typing a seed then pressing Enter must use
  // the typed seed, not the one the run started with.
  const seedInput = document.getElementById('seed-input');
  const typed = Number.parseInt(seedInput.value, 10);
  if (Number.isInteger(typed) && typed > 0 && typed !== game.seed) {
    game = createGame(typed);
    resizeCanvas();
  }
  // Launching from the title screen closes any open panel (e.g. Help opened
  // there): leaving game.modal set would overlay the modal on the new run.
  game.modal = null;
  game.screen = 'play';
  announce('Playing. Survey the shoals and return with 1,500 data before cycle 00.0.');
}

function restart(newSeed) {
  const seed = newSeed ? (game.seed % 999983) + 1 : game.seed;
  game = createGame(seed);
  game.screen = 'play';
  resizeCanvas();
  announce('New expedition. Sector seed ' + seed + '.');
}

function openModal(name) {
  // After the run ends the Dossier is the only panel: tabbing away would strand
  // the player on a frozen screen with no restart path.
  if (game.screen === 'over' && name !== 'dossier') return;
  // Refit matches KeyU: it only opens while docked at Anchorage Zero. The
  // modal tabs bypassed this, opening a refit whose actions cannot run.
  if (name === 'refit' && !game.docked) return;
  // Help is rendered by ui.update under the shared 'modal' signature (see
  // ui.js renderHelp): writing #modal-body here bypassed the dirty check and
  // left stale HTML on the next tab switch.
  game.modal = name;
}

function closeModal() {
  // The end-of-run Dossier cannot be closed (see handleKey Escape branch).
  if (game.screen === 'over') return;
  game.modal = null;
}

function doScan() {
  if (game.scanCooldown > 0) return;
  if (fireScan(game, game.stats)) {
    playScanPing();
    announce('Pulse-scan fired.');
  }
}

function doInteract() {
  if (game.docked) {
    game.docked = false;
    announce('Undocked from Anchorage Zero.');
    return;
  }
  const home = game.sector.home;
  if (Math.hypot(game.ship.x - home.x, game.ship.y - home.y) < home.size + 70) {
    game.docked = true;
    game.ship.vx = 0;
    game.ship.vy = 0;
    game.fuel = game.stats.maxFuel;
    // Arriving home clears a plotted course to Anchorage Zero.
    if (game.waypoint === home.code) game.waypoint = null;
    announce('Docked at Anchorage Zero. Tanks refuelled.');
    const win = checkWin(game);
    if (win) endGame(win);
    return;
  }
  // Resonance win: with all 3 nodes logged, [E] at the Eclipse Spire activates
  // the Abyssal Relay instead of landing (docking only ever happens at home).
  if (game.nearSite && game.nearSite.code === 'SH-13' && game.resonance >= 3) {
    endGame({ kind: 'victory', line: 'ABYSSAL RELAY ACTIVATED — THREE RESONANCE NODES IN TUNE' });
    return;
  }
  if (game.nearSite) land(game.nearSite);
}

function land(site) {
  if (game.fuel < LAND_BURN) {
    game.banner = { text: 'INSUFFICIENT FUEL FOR LANDING BURN', kind: 'warn' };
    game.bannerUntil = 3;
    playWarning();
    return;
  }
  game.fuel -= LAND_BURN;
  game.cycle = Math.max(0, game.cycle - 1);
  game.surface = buildSurface(site);
  game.screen = 'surface';
  announce(`Landed on ${site.name}. Select a survey site, 1 to 3.`);
}

function ascend() {
  if (!game.surface) return;
  // A drill in progress keeps its yields only by finishing: leaving mid-drill
  // would bank the extraction while suppressing the cave-in warning.
  if (game.surface.drilling) return;
  game.surface = null;
  game.screen = 'play';
  game.ship.x = game.nearSite ? game.nearSite.x + game.nearSite.size + 40 : game.ship.x;
  game.ship.y = game.nearSite ? game.nearSite.y : game.ship.y;
  game.ship.vx = 0;
  game.ship.vy = 0;
  announce('Ascended to orbit.');
}

function selectSite(i) {
  if (game.surface) game.surface.selected = i;
}

function doExtract(deep) {
  const result = extract(game, deep);
  if (result && result.ok === false) {
    game.banner = { text: result.reason, kind: 'warn' };
    game.bannerUntil = 3;
    playWarning();
    return;
  }
  if (result) {
    playDrill();
    const site = game.surface.site;
    addLog(game, site, deep ? 'Deep-Core Extraction' : 'Surface Extraction', site.logLine, result.fuel, result.alloy, result.data);
  }
}

function endGame(outcome) {
  game.outcome = outcome;
  game.screen = 'over';
  game.modal = 'dossier';
  announce(outcome.line);
}

// ---- simulation step ----
function step() {
  game.steps += 1;
  game.animTime += STEP;
  if (game.bannerUntil > 0) {
    game.bannerUntil -= STEP;
    if (game.bannerUntil <= 0) game.banner = null;
  }
  if (game.scanCooldown > 0) game.scanCooldown -= STEP;
  for (const tick of game.exhaust) tick.life -= STEP * 1.1;
  game.exhaust = game.exhaust.filter((t) => t.life > 0);

  if (game.screen === 'title') {
    // Slow orbital drift behind the title card.
    game.camera.x = Math.cos(game.animTime * 0.05) * 500;
    game.camera.y = Math.sin(game.animTime * 0.05) * 500;
    return;
  }
  if (game.screen === 'over' || game.modal) return;

  if (game.screen === 'surface') {
    stepSurface(game, STEP);
    game.cycle = Math.max(0, game.cycle - STEP * 0.02);
    // The surface screen used to skip defeat checks: 0% hull or 0.0 cycles kept
    // drilling forever. Check now, after the surface step.
    const surfaceLose = checkLose(game);
    if (surfaceLose) endGame(surfaceLose);
    return;
  }

  // Flight: read held keys.
  input.thrust = keys.has('KeyW') || keys.has('ArrowUp');
  input.turn = (keys.has('KeyA') || keys.has('ArrowLeft') ? -1 : 0) + (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0);
  input.brake = keys.has('ShiftLeft') || keys.has('ShiftRight');
  if (game.docked) {
    input.thrust = false;
    input.turn = 0;
  }
  // Docked at Anchorage Zero the cutter is held fast: no drift, no binary
  // repulsion, no cycle drain while the drydock has her.
  if (!game.docked) {
    stepShip(game, input, game.stats, STEP);
    if (input.thrust && game.steps % 20 === 0) playThrust();
    game.cycle = Math.max(0, game.cycle - CYCLE_RATE * STEP);
  }
  stepScan(game, STEP);

  // Nearest site in capture range. Remember the previous tick's site: a
  // plotted waypoint clears only on NEWLY arriving at it. The old check wiped
  // the waypoint on the very next tick after PLOT COURSE / LOCATE, because the
  // button only exists while the ship is already in capture range of the site.
  const prevNear = game.nearSite;
  let near = null;
  let bestD = Infinity;
  for (const site of game.sector.sites) {
    const d = Math.hypot(game.ship.x - site.x, game.ship.y - site.y);
    if (d < site.size + 70 && d < bestD) {
      bestD = d;
      near = site;
    }
  }
  game.nearSite = near;

  // A plotted waypoint clears when the cutter newly arrives at it (docking at
  // home clears the AZ-00 waypoint in doInteract). Plotting a course while
  // already in orbit keeps the waypoint lit after departure, until the return.
  if (game.waypoint && near && near.code === game.waypoint && (!prevNear || prevNear.code !== near.code)) {
    game.waypoint = null;
  }

  // Ring readout.
  const r = Math.hypot(game.ship.x, game.ship.y);
  game.ringName = r < 480 ? 'INNER RING' : r < 810 ? 'MID SHOALS' : 'ABYSSAL REACH';

  // Flare front arrives once the eclipse nears.
  if (game.cycle < 30 && !game.sector.flare.active) {
    game.sector.flare.active = true;
    game.banner = { text: 'SOLAR FLARE FRONT INBOUND — SHELTER IN A PLANET SHADOW CONE', kind: 'warn' };
    game.bannerUntil = 5;
    playWarning();
  }
  if (game.sector.flare.active) {
    game.sector.flare.angle += game.sector.flare.speed * STEP;
    game.flareTick += STEP;
    if (game.flareTick >= 1) {
      game.flareTick = 0;
      const a = Math.atan2(game.ship.y, game.ship.x);
      let diff = Math.abs(a - game.sector.flare.angle) % (Math.PI * 2);
      if (diff > Math.PI) diff = Math.PI * 2 - diff;
      const inWedge = diff < game.sector.flare.width / 2 && r > 200;
      const sheltered = game.sector.sites.some((s) => Math.hypot(game.ship.x - s.x, game.ship.y - s.y) < s.size + 120);
      if (inWedge && !sheltered && !game.docked) {
        game.hull = Math.max(0, game.hull - 2);
        game.banner = { text: 'FLARE EXPOSURE — HULL -2%', kind: 'warn' };
        game.bannerUntil = 2;
      }
    }
  }

  // Lock-on chime when the scan reveals something new.
  if (game.scan && game.scan.revealed.length > 0 && !game._chimed) {
    game._chimed = true;
    playLockOn();
  }
  if (!game.scan) game._chimed = false;

  const win = checkWin(game);
  if (win) {
    endGame(win);
    return;
  }
  const lose = checkLose(game);
  if (lose) endGame(lose);
}

// ---- rendering ----
const renderer = createRenderer(canvas);

function draw() {
  const cam = currentCamera();
  if (game.screen === 'surface' && game.surface) {
    drawSurface(ctx, game, canvas.width, canvas.height);
  } else {
    renderer.draw(game, cam);
  }
}

// ---- UI wiring ----
const ui = createUi({
  onStart: () => startGame(),
  onRestart: () => restart(false),
  onRestartNew: () => restart(true),
  onOpenModal: (name) => openModal(name),
  onCloseModal: () => closeModal(),
  onScan: () => doScan(),
  onLand: () => {
    // At the Eclipse Spire with all 3 nodes lit, [E] activates the relay —
    // landing instead would burn 3.0 t for nothing (same routing as #dock-relay).
    if (game.nearSite && game.nearSite.code === 'SH-13' && game.resonance >= 3) {
      doInteract();
      return;
    }
    if (game.nearSite) land(game.nearSite);
  },
  onDock: () => doInteract(),
  onAscend: () => ascend(),
  onExtract: (deep) => doExtract(deep),
  onRefuel: () => {
    if (refuel(game)) announce('Tanks refuelled.');
  },
  onPatchHull: () => {
    if (patchHull(game)) announce('Hull patched.');
  },
  onSeedChange: (value) => {
    const seed = Number.parseInt(value, 10);
    if (Number.isInteger(seed) && seed > 0 && game.screen === 'title') {
      // Rebuild for the typed seed but stay on the title screen: changing the
      // field must not launch the run before the player clicks Launch. The
      // guard also matters because pressing Enter in the field fires `change`
      // right after the launch keydown — rebuilding then would throw the
      // just-started run back to the title screen.
      game = createGame(seed);
    }
  },
});
document.addEventListener('locate-site', (e) => {
  const site = findSite(game.sector, e.detail);
  if (!site) return;
  game.camOffset.x = site.x - game.ship.x;
  game.camOffset.y = site.y - game.ship.y;
  game.waypoint = site.code;
  closeModal();
});
document.addEventListener('install-upgrade', (e) => {
  if (installUpgrade(game, e.detail)) announce('Upgrade installed.');
});
document.addEventListener('center-ship', () => {
  game.camOffset.x = 0;
  game.camOffset.y = 0;
});
document.getElementById('seed-input').value = String(query.seed);

// ---- boot ----
if (query.shot) {
  // Deterministic staged scene: paint it twice, then signal readiness.
  stageShot(query.shot, game);
  game.stats = derivedStats(game.upgrades);
  let painted = 0;
  const paint = () => {
    ui.update(game);
    draw();
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  };
  requestAnimationFrame(paint);
  if (!query.freeze) {
    // After the staged frame, let the player take over from this exact state.
    const resume = () => {
      if (game._resumed) return;
      game._resumed = true;
      window.removeEventListener('keydown', resume);
      window.removeEventListener('mousedown', resume);
      requestAnimationFrame(frame);
    };
    window.addEventListener('keydown', resume);
    window.addEventListener('mousedown', resume);
  }
} else {
  announce('Aphelion Shoals. Press Enter or click Launch to begin the survey.');
  requestAnimationFrame(frame);
}

let last = 0;
let accumulator = 0;
function frame(now) {
  requestAnimationFrame(frame);
  if (!last) last = now;
  accumulator += Math.min((now - last) / 1000, MAX_FRAME);
  last = now;
  while (accumulator >= STEP) {
    step();
    accumulator -= STEP;
  }
  ui.update(game);
  draw();
}
