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
import { fireScan, stepScan } from './scanner.js';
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
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
  handleKey(e.code);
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
  return {
    cx: game.ship.x + game.camOffset.x,
    cy: game.ship.y + game.camOffset.y,
    zoom: cam.zoom,
    w: canvas.width,
    h: canvas.height,
  };
}

function handleKey(code) {
  if (game.screen === 'title' && (code === 'Enter' || code === 'Space')) {
    startGame();
    return;
  }
  if (code === 'Escape') {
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
  if (game.modal) return;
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
  if (code === 'KeyN' && game.screen === 'over') {
    restart();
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
  game.screen = 'play';
  announce('Playing. Survey the shoals and return with 1,500 data before cycle 00.0.');
}

function restart() {
  const seed = game.seed;
  game = createGame(seed);
  game.screen = 'play';
  resizeCanvas();
  announce('New expedition. Sector seed ' + seed + '.');
}

function openModal(name) {
  if (name === 'help') {
    document.getElementById('modal-title').textContent = 'HOW TO FLY — S.V. CASSINI-9';
    document.getElementById('modal-body').innerHTML = `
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
    game.modal = 'help';
    return;
  }
  game.modal = name;
}

function closeModal() {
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
    announce('Docked at Anchorage Zero. Tanks refuelled.');
    const win = checkWin(game);
    if (win) endGame(win);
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
  game.surface = null;
  game.screen = 'play';
  game.ship.x = game.nearSite ? game.nearSite.x + game.nearSite.size + 40 : game.ship.x;
  game.ship.y = game.nearSite ? game.nearSite.y : game.ship.y;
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
  stepShip(game, input, game.stats, STEP);
  if (input.thrust && game.steps % 20 === 0) playThrust();
  stepScan(game, STEP);
  game.cycle = Math.max(0, game.cycle - CYCLE_RATE * STEP);

  // Nearest site in capture range.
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
  onRestart: () => restart(),
  onOpenModal: (name) => openModal(name),
  onCloseModal: () => closeModal(),
  onScan: () => doScan(),
  onLand: () => {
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
    if (Number.isInteger(seed) && seed > 0) {
      game = createGame(seed);
      game.screen = 'play';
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
