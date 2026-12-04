// Offline procedural sound: Web Audio oscillator blips only, no audio files, no
// network. The context is created lazily on the first user gesture; the HUD mute
// toggle silences it. Silent when the context cannot start.
let ctx = null;
let muted = false;

export function setMuted(value) {
  muted = value;
}

export function isMuted() {
  return muted;
}

function ensureContext() {
  if (ctx) return ctx;
  try {
    const AC = window.AudioContext ?? window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
  } catch {
    ctx = null;
  }
  return ctx;
}

/** One short tone: frequency, duration in seconds, gain, wave shape. */
export function blip(freq, duration, gain, type) {
  if (muted) return;
  const ac = ensureContext();
  if (!ac || ac.state === 'suspended') {
    if (ac) ac.resume().catch(() => {});
    return;
  }
  try {
    const osc = ac.createOscillator();
    const amp = ac.createGain();
    osc.type = type || 'sine';
    osc.frequency.value = freq;
    amp.gain.setValueAtTime(gain || 0.05, ac.currentTime);
    amp.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + duration);
    osc.connect(amp);
    amp.connect(ac.destination);
    osc.start();
    osc.stop(ac.currentTime + duration);
  } catch {
    // Audio is decoration; a failure never breaks the game.
  }
}

export function playScanPing() {
  blip(880, 0.5, 0.04, 'sine');
  blip(1320, 0.3, 0.02, 'sine');
}

export function playLockOn() {
  blip(660, 0.12, 0.05, 'triangle');
  blip(990, 0.18, 0.05, 'triangle');
}

export function playDrill() {
  blip(140, 0.4, 0.05, 'sawtooth');
}

export function playWarning() {
  blip(220, 0.3, 0.06, 'square');
}

export function playThrust() {
  blip(90, 0.12, 0.015, 'sawtooth');
}
