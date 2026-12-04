// Static catalog for Aphelion Shoals: biomes, the 18 reachable sites, the 12 discovery
// archetypes, 36 authored log lines and the 5 x 3 upgrade ladder. No code here reads the
// clock or an unseeded random source; everything is data the seeded generator consumes.

// Six muted geological palettes. Each biome carries its disc colours, band style and accent.
export const BIOMES = {
  ochre: {
    label: 'Ochre Basalt', base: '#C67D4B', dark: '#8A4F2C', light: '#E0A878',
    band: '#A86438', accent: '#C67D4B', atmo: 'rgba(198,125,75,0.35)', style: 'strata',
  },
  glacier: {
    label: 'Glacier Ice', base: '#7FAAC4', dark: '#4E748F', light: '#B9D6E6',
    band: '#5E8CA8', accent: '#7FAAC4', atmo: 'rgba(127,170,196,0.35)', style: 'fracture',
  },
  lichen: {
    label: 'Thermal Lichen', base: '#6D9B7E', dark: '#43664F', light: '#9CC3A6',
    band: '#557A63', accent: '#6D9B7E', atmo: 'rgba(109,155,126,0.30)', style: 'basin',
  },
  sulphur: {
    label: 'Sulphur Flats', base: '#C9B458', dark: '#8F7C33', light: '#E3D189',
    band: '#A8923F', accent: '#C9B458', atmo: 'rgba(201,180,88,0.30)', style: 'cracks',
  },
  obsidian: {
    label: 'Obsidian Glass', base: '#7B7396', dark: '#4C4763', light: '#A49CC0',
    band: '#5D5678', accent: '#7B7396', atmo: 'rgba(123,115,150,0.30)', style: 'crater',
  },
  amberGas: {
    label: 'Amber Gas Giant', base: '#B88B5A', dark: '#7A5A34', light: '#D9B98A',
    band: '#966F42', accent: '#B88B5A', atmo: 'rgba(184,139,90,0.40)', style: 'bands',
  },
};

// The 18 reachable sites of one sector, across the three rings. `kind` drives the icon and
// the surface view; `discovery` is the archetype a first scan logs; `resonance` marks the
// three Binary Resonance Nodes that open the Abyssal Relay win path.
export const SITE_TEMPLATES = [
  // Inner Ring (6)
  { code: 'SH-01', name: 'Vesta Cinder', ring: 0, biome: 'ochre', kind: 'planet', discovery: 'lithic', size: 34 },
  { code: 'SH-02', name: 'Halcyon Relay', ring: 0, biome: 'obsidian', kind: 'derelict', discovery: 'blackbox', size: 26 },
  { code: 'SH-03', name: 'Brine Comet Keth', ring: 0, biome: 'glacier', kind: 'comet', discovery: 'cryo', size: 22 },
  { code: 'SH-04', name: 'Depot Anvil', ring: 0, biome: 'ochre', kind: 'depot', discovery: 'cache', size: 24 },
  { code: 'SH-05', name: 'Rust Mesa', ring: 0, biome: 'ochre', kind: 'planet', discovery: 'monolith', size: 30 },
  { code: 'SH-06', name: 'Pale Drift', ring: 0, biome: 'glacier', kind: 'planet', discovery: 'cavern', size: 28 },
  // Mid Shoals (6)
  { code: 'SH-07', name: 'Ossa Prime', ring: 1, biome: 'amberGas', kind: 'giant', discovery: 'cryo', size: 52 },
  { code: 'SH-08', name: 'Lichen Basin', ring: 1, biome: 'lichen', kind: 'planet', discovery: 'cavern', size: 32 },
  { code: 'SH-09', name: 'Astrolabe Buoy', ring: 1, biome: 'obsidian', kind: 'derelict', discovery: 'drone', size: 22 },
  { code: 'SH-10', name: 'Debris Reef', ring: 1, biome: 'obsidian', kind: 'reef', discovery: 'reef', size: 30 },
  { code: 'SH-11', name: 'Sulphur Caldera', ring: 1, biome: 'sulphur', kind: 'planet', discovery: 'monolith', size: 36 },
  { code: 'SH-12', name: 'Shepherd Moon', ring: 1, biome: 'glacier', kind: 'planet', discovery: 'microlens', size: 24 },
  // Outer Abyssal Reach (6)
  { code: 'SH-13', name: 'Eclipse Spire', ring: 2, biome: 'obsidian', kind: 'spire', discovery: 'resonance', size: 30, resonance: true },
  { code: 'SH-14', name: 'Wreck of the Meridian', ring: 2, biome: 'obsidian', kind: 'derelict', discovery: 'blackbox', size: 34 },
  { code: 'SH-15', name: 'Void Monolith', ring: 2, biome: 'obsidian', kind: 'planet', discovery: 'resonance', size: 28, resonance: true },
  { code: 'SH-16', name: 'Cryo Abyss', ring: 2, biome: 'glacier', kind: 'planet', discovery: 'cryo', size: 38 },
  { code: 'SH-17', name: 'Sulphur Deep', ring: 2, biome: 'sulphur', kind: 'planet', discovery: 'shear', size: 32 },
  { code: 'SH-18', name: 'Far Relay Wreck', ring: 2, biome: 'obsidian', kind: 'derelict', discovery: 'resonance', size: 26, resonance: true },
];

export const RING_NAMES = ['INNER RING', 'MID SHOALS', 'ABYSSAL REACH'];
export const RING_RADII = [330, 660, 990];

// The 12 discovery archetypes: what a scan or an extraction finds, and what it pays.
export const DISCOVERIES = {
  lithic: { label: 'Lithic Core Strata', data: [90, 150], alloy: [18, 34], fuel: [0, 0], blurb: 'Banded core strata, rich in survey signal.' },
  cryo: { label: 'Cryo-Brine Plume', data: [70, 120], alloy: [6, 16], fuel: [15, 28], blurb: 'Brine plume vents; synthesised fuel on extraction.' },
  blackbox: { label: 'Derelict Black-Box', data: [140, 210], alloy: [22, 40], fuel: [0, 0], blurb: 'A dead surveyor\'s black-box. Its coordinates point outward.' },
  shear: { label: 'Gravity Shear Corridor', data: [60, 100], alloy: [0, 8], fuel: [0, 0], blurb: 'A shear lane cuts the return burn by two fifths.' },
  microlens: { label: 'Microlens Anomaly', data: [160, 240], alloy: [10, 20], fuel: [0, 0], blurb: 'A lensing flicker exposes a rogue planetoid.' },
  flare: { label: 'Solar Flare Front', data: [0, 0], alloy: [0, 0], fuel: [0, 0], blurb: 'Amber front sweeping the shoals. Shelter in a shadow cone.' },
  drone: { label: 'Stranded Survey Drone', data: [80, 130], alloy: [45, 45], fuel: [0, 0], blurb: 'A drone, dead on its tether. Salvage it, or repair it.' },
  monolith: { label: 'Mineral Monolith', data: [180, 260], alloy: [14, 26], fuel: [0, 0], blurb: 'A glass monolith. Scan it in the timing window for double data.' },
  cavern: { label: 'Sub-Ice Cavern', data: [110, 180], alloy: [20, 36], fuel: [4, 12], blurb: 'A cavern under the ice. Shallow scrape, or deep bore.' },
  cache: { label: 'Abandoned Fuel Cache', data: [40, 80], alloy: [8, 18], fuel: [20, 34], blurb: 'A cache, tagged and sealed. Siphon now, or beacon it.' },
  reef: { label: 'Orbital Debris Reef', data: [70, 110], alloy: [30, 55], fuel: [0, 0], blurb: 'Tangled wreckage. Drift under 35 u/s or take hull damage.' },
  resonance: { label: 'Binary Resonance Node', data: [220, 320], alloy: [16, 28], fuel: [0, 0], blurb: 'A node humming in tune with the binary. Three light the relay.' },
};

// 36 authored log lines, three per discovery archetype, dealt deterministically so a
// site's log detail always matches what was found there.
export const LOG_LINES_BY_DISCOVERY = {
  lithic: [
    'Strata read clean; the core sings at survey pitch.',
    'Ore vein struck. Alloy reads high, extraction clean.',
    'Ridge line walked. The survey laser never finds the far side.',
  ],
  cryo: [
    'Brine sampled. The skiff tanks taste of salt and cold.',
    'Ice shelf drilled. Core comes up blue and clear.',
    'Cache siphoned. Tanks read fuller than they have in cycles.',
  ],
  blackbox: [
    'Black-box recovered. Its last fix points past the Mid Shoals.',
    'Old landing struts found, half-buried. Someone was here first.',
    'Far relay found adrift. Its log ends mid-sentence.',
  ],
  shear: [
    'Shear lane plotted. Return burn falls by two fifths.',
    'Magnetic anomaly traced. Compass spins, then settles.',
    'Signal repeater repaired. The shoals feel smaller already.',
  ],
  microlens: [
    'Lensing flicker resolved into a solid body, uncharted until now.',
    'Crater chain measured. Impacts older than the binary.',
    'Sinkhole probed. The cable runs out before the bottom.',
  ],
  flare: [
    'Flare front logged. Shadow cones marked on the chart.',
    'Dust storm ridden out under the hull. No damage.',
    'Heat shimmer bends the horizon. Shelter holds.',
  ],
  drone: [
    'Drone winched aboard. Its optics are still warm.',
    'Relay buoy pinged. Its beacon still answers, faintly.',
    'Wreckage catalogued. Hull plates stamped with a dead yard.',
  ],
  monolith: [
    'Monolith scanned inside the window. Double data, clean read.',
    'Glass field walked. The monoliths throw no shadow here.',
    'Spire approached. Geometry too clean to be natural.',
  ],
  cavern: [
    'Cavern mapped to the third chamber. Ice holds, barely.',
    'Ice caves echo. The skiff lamp finds murals, or frost.',
    'Tidal pools sampled. Brine shrimp, or something like them.',
  ],
  cache: [
    'Cache siphoned. Tanks read fuller than they have in cycles.',
    'Dust plains surveyed; every dune reads the same old wind.',
    'Abyssal ice cored. Brine pockets hiss as they vent.',
  ],
  reef: [
    'Reef crossed slow. Hull untouched, alloy stowed.',
    'Fumarole field mapped. Heat shimmer bends the horizon.',
    'Deep sulphur vents logged. The drill comes back stained.',
  ],
  resonance: [
    'Resonance node locked. The binary answers in kind.',
    'Gas bands charted. The shepherd moon keeps its station.',
    'Survey complete for this body. Chart updated, log sealed.',
  ],
};

// Flat deck of all 36 lines, for the archive's deterministic deal order.
export const LOG_LINES = Object.values(LOG_LINES_BY_DISCOVERY).flat();

// The 5 x 3 upgrade ladder. Costs are Alloy / Data; effects are applied by upgrades.js.
export const UPGRADE_ROWS = [
  {
    id: 'drive', name: 'Drive Thrusters', tiers: [
      { name: 'Twin Vernier', cost: [0, 0], effect: 'Base thrust. -0% fuel burn.' },
      { name: 'Ion-Baffle Nozzle', cost: [60, 120], effect: '-25% fuel burn on thrust.' },
      { name: 'Magneto-Pulse Drive', cost: [140, 320], effect: '-40% fuel burn, longer drift arc.' },
    ],
  },
  {
    id: 'tank', name: 'Tankage & Scoop', tiers: [
      { name: '100 t Tank', cost: [0, 0], effect: 'Base tank. 100.0 t fuel.' },
      { name: '140 t Tank + Cryo Skimmer', cost: [70, 140], effect: '140.0 t tank. +30% fuel from ice sites.' },
      { name: '180 t Tank + Corona Trickle', cost: [160, 360], effect: '180.0 t tank. Slow fuel regen near the binary.' },
    ],
  },
  {
    id: 'scanner', name: 'Pulse Scanner', tiers: [
      { name: '260 px Scanner', cost: [0, 0], effect: '260 px scan radius. Class readout.' },
      { name: '420 px Scanner', cost: [55, 160], effect: '420 px scan. Reveals hidden anomalies and fuel yields.' },
      { name: '620 px Scanner', cost: [130, 380], effect: '620 px scan. Reveals shear lanes and black-box pings.' },
    ],
  },
  {
    id: 'skiff', name: 'Landing Skiff & Drill', tiers: [
      { name: 'Standard Clamp', cost: [0, 0], effect: '1 site action per cycle.' },
      { name: 'Cryo-Bore Rig', cost: [80, 200], effect: '-30% landing cycle cost. Dual Alloy+Fuel draw.' },
      { name: 'Deep-Core Winch', cost: [170, 420], effect: 'Abyssal deep seams, zero hull wear.' },
    ],
  },
  {
    id: 'hull', name: 'Hull & Heatshield', tiers: [
      { name: '100% Hull', cost: [0, 0], effect: 'Base hull. 100% integrity.' },
      { name: '130% Hull', cost: [65, 150], effect: '130% hull. Immune to debris grazes under 35 u/s.' },
      { name: '160% Hull + Eclipse Heatshield', cost: [150, 400], effect: '160% hull. +10 bonus cycles past 00.0.' },
    ],
  },
];

export const WIN_DATA = 1500;
export const START_CYCLES = 60;
export const START_FUEL = 100;
