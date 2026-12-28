// ============================================================
// SUBWAY RUNNER v2 — Game Data & Constants
// ============================================================

export const LANE_WIDTH = 3.6;
export const LANES = [-LANE_WIDTH, 0, LANE_WIDTH];
export const TRACK_SEG_LEN = 36;
export const TRACK_SEGS = 9;
export const TRAIN_HEIGHT = 3.35; // Tuned so normal jump (or ramp) reaches rooftops cleanly!
export const TRAIN_LEN = 16;
export const PLAYER_HALF_W = 0.55;

// Physics constants (carefully tuned for crisp Subway Surfers feel)
export const PHYSICS = {
  gravity: -44,
  jumpVel: 16.5,           // Max height = v^2 / (2g) = 3.09m; super sneakers reach 5.6m!
  sneakerJumpMult: 1.38,
  doubleJumpVel: 13.8,
  fastFallVel: -26,
  rollDuration: 0.68,
  laneSwitchBase: 10.5,
  stumbleDuration: 6.0,    // Inspector stays close for 6s after a side graze
  boardDuration: 30,
  jetpackHeight: 7.4,      // Flies cleanly beneath high overhead gantries (y=11.5)
  coyoteTime: 0.09,        // Grace window when running off a train roof
  inputBufferTime: 0.14,   // Queues jump/roll/lane switch pressed slightly early
};

export const SPEED_TIERS = [
  { name: 'CRUISING', speed: 24, threshold: 0,   color: '#22c55e' },
  { name: 'FAST',     speed: 31, threshold: 20,  color: '#facc15' },
  { name: 'TURBO',    speed: 39, threshold: 48,  color: '#fb923c' },
  { name: 'HYPER',    speed: 47, threshold: 85,  color: '#f43f5e' },
  { name: 'INSANE',   speed: 55, threshold: 130, color: '#e879f9' },
];

// ============================================================
// PLAYABLE CHARACTERS (all genuinely unlockable with coins!)
// ============================================================
export const CHARACTERS = [
  {
    id: 'jake',
    name: 'Jake',
    color: 0xff6b2b,
    secondary: 0x1d4ed8,
    accent: 0xffd700,
    hatColor: 0xe11d48,
    skinColor: 0xffcfa3,
    hairColor: 0x3b2314,
    bodyStyle: 'cap',
    cost: 0,
    perkLabel: 'All-Rounder',
    perkDesc: 'Balanced speed & agile turns',
    badge: 'J',
  },
  {
    id: 'tricky',
    name: 'Tricky',
    color: 0xec4899,
    secondary: 0x3b0764,
    accent: 0x22d3ee,
    hatColor: 0xbe185d,
    skinColor: 0xf4c39c,
    hairColor: 0xfbbf24,
    bodyStyle: 'beanie',
    cost: 350,
    perkLabel: 'Double Jump',
    perkDesc: 'Mid-air jump + 25% faster lane snap',
    badge: 'T',
  },
  {
    id: 'fresh',
    name: 'Fresh',
    color: 0x06b6d4,
    secondary: 0x0f172a,
    accent: 0xa3e635,
    hatColor: 0x0e7490,
    skinColor: 0x9c623d,
    hairColor: 0x18181b,
    bodyStyle: 'visor',
    cost: 500,
    perkLabel: 'Super Magnet',
    perkDesc: '+45% coin pull range & +10% coin bonus',
    badge: 'F',
  },
  {
    id: 'spike',
    name: 'Spike',
    color: 0xf97316,
    secondary: 0x1e1b4b,
    accent: 0xf43f5e,
    hatColor: 0x991b1b,
    skinColor: 0xf1c29b,
    hairColor: 0xef4444,
    bodyStyle: 'mohawk',
    cost: 750,
    perkLabel: 'Start Shield',
    perkDesc: 'Begins every run with a free shield surge',
    badge: 'S',
  },
];

// ============================================================
// HOVERBOARD STYLES
// ============================================================
export const BOARDS = [
  { id: 'aero',   name: 'Aero',   color: 0x00e5ff, trim: 0x0f172a, glow: 0x22d3ee, cost: 0,   perk: 'Standard shield' },
  { id: 'blaze',  name: 'Blaze',  color: 0xff6b00, trim: 0x450a0a, glow: 0xfbbf24, cost: 250, perk: 'Higher jump on board' },
  { id: 'matrix', name: 'Volt',   color: 0x84cc16, trim: 0x14532d, glow: 0xd9f99d, cost: 400, perk: 'Faster lane snap' },
];

export const BOARD_PACK_COST = 120; // 3 hoverboards

// ============================================================
// POWER-UPS & UPGRADE LEVELS
// ============================================================
export const POWERUP_TYPES = [
  { id: 'magnet',   label: 'Coin Magnet',   short: 'MAGNET',   icon: '🧲', color: 0x3b82f6, css: 'magnet',   ringColor: '#3b82f6', baseDuration: 10 },
  { id: 'jetpack',  label: 'Jetpack Flight',short: 'JETPACK',  icon: '🚀', color: 0xf97316, css: 'jetpack',  ringColor: '#f97316', baseDuration: 7.5 },
  { id: 'sneakers', label: 'Super Sneakers',short: 'SNEAKERS', icon: '👟', color: 0x10b981, css: 'sneakers', ringColor: '#10b981', baseDuration: 11 },
  { id: 'x2',       label: '2× Multiplier', short: '2× SCORE', icon: '⭐', color: 0xa855f7, css: 'x2mult',   ringColor: '#c084fc', baseDuration: 14 },
];

export const UPGRADE_MAX_LEVEL = 5;
export const UPGRADE_STEP_SEC = 2.5;
export const UPGRADE_COSTS = [0, 150, 300, 550, 900]; // Index = current level (1..4)

// ============================================================
// WORLD THEMES — high-contrast functional color zoning
// ============================================================
export const THEMES = [
  {
    id: 'city',
    name: 'SUNNY CITY',
    subtitle: 'Daylight Metro',
    skyTop: '#1d72b8',
    skyMid: '#5bb4e5',
    skyBot: '#d9f0ff',
    sunColor: '#fff6c2',
    sunPos: { x: 0.25, y: 0.72 },
    fogColor: 0xb9e2fa,
    fogNear: 75,
    fogFar: 185,
    trackColor: 0xcabca1,
    ballastAccent: '#b0a082',
    tieColor: 0x6b4c2f,
    railColor: 0xb8c0c8,
    laneLineColor: 0xfff8e1,
    trainPrimary: '#f59e0b',
    trainStripe: '#1e3a8a',
    trainRoof: 0x475569,
    trainLabel: 'CITY EXP',
    trainWindows: '#bae6fd',
    oncomingColor: '#dc2626',
    oncomingStripe: '#fef08a',
    wallColor: 0xd96b3b,
    archColor: 0xc2542b,
    groundColor: 0x65a34e,
    groundStripe: 0x558f40,
    buildingPalette: ['#e2e8f0', '#fcd34d', '#f59e0b', '#fb923c', '#93c5fd', '#fca5a5'],
    windowLit: '#e0f2fe',
    windowDark: '#334155',
    ambientColor: 0xfff4df,
    ambientIntensity: 1.05,
    hemiSky: 0x93d5ff,
    hemiGround: 0x6b8f4c,
    hemiIntensity: 0.65,
    dirColor: 0xfff5db,
    dirIntensity: 1.65,
    fillColor: 0xffd08a,
    fillIntensity: 0.45,
    propType: 'tree',
    isNight: false,
    swatch: 'linear-gradient(135deg, #2563eb 0%, #60a5fa 50%, #f59e0b 100%)',
  },
  {
    id: 'tokyo',
    name: 'TOKYO NIGHT',
    subtitle: 'Neon Express',
    skyTop: '#09091f',
    skyMid: '#1f1147',
    skyBot: '#5b1e63',
    sunColor: '#ffe0f4',
    sunPos: { x: 0.72, y: 0.74 },
    fogColor: 0x261247,
    fogNear: 68,
    fogFar: 175,
    trackColor: 0x64607a,
    ballastAccent: '#4f4a63',
    tieColor: 0x2d1f47,
    railColor: 0xd8b4fe,
    laneLineColor: 0x38bdf8,
    trainPrimary: '#e11d48',
    trainStripe: '#ffffff',
    trainRoof: 0x334155,
    trainLabel: 'SHINKANSEN',
    trainWindows: '#67e8f9',
    oncomingColor: '#06b6d4',
    oncomingStripe: '#facc15',
    wallColor: 0x312e81,
    archColor: 0xbe185d,
    groundColor: 0x1e1b4b,
    groundStripe: 0x2e1065,
    buildingPalette: ['#1e1b4b', '#312e81', '#172554', '#3b0764', '#0f172a'],
    windowLit: '#fde047',
    windowDark: '#0f172a',
    ambientColor: 0xc4b5fd,
    ambientIntensity: 0.9,
    hemiSky: 0x818cf8,
    hemiGround: 0x312e81,
    hemiIntensity: 0.6,
    dirColor: 0xf9a8d4,
    dirIntensity: 1.5,
    fillColor: 0x38bdf8,
    fillIntensity: 0.65,
    propType: 'lantern',
    isNight: true,
    swatch: 'linear-gradient(135deg, #0f172a 0%, #7e22ce 55%, #ec4899 100%)',
  },
  {
    id: 'paris',
    name: 'PARIS GOLD',
    subtitle: 'Sunset Boulevard',
    skyTop: '#3b4d82',
    skyMid: '#d97757',
    skyBot: '#fcd59a',
    sunColor: '#fff0b3',
    sunPos: { x: 0.5, y: 0.52 },
    fogColor: 0xf2b97e,
    fogNear: 72,
    fogFar: 180,
    trackColor: 0xd8c8a8,
    ballastAccent: '#bfb090',
    tieColor: 0x6e4e2d,
    railColor: 0xd6c3a5,
    laneLineColor: 0xfef3c7,
    trainPrimary: '#15803d',
    trainStripe: '#facc15',
    trainRoof: 0x3f4f44,
    trainLabel: 'MÉTRO 06',
    trainWindows: '#fef08a',
    oncomingColor: '#1d4ed8',
    oncomingStripe: '#fef3c7',
    wallColor: 0xb08968,
    archColor: 0x8c6239,
    groundColor: 0x7ca95c,
    groundStripe: 0x6b944e,
    buildingPalette: ['#f3e5cc', '#e8d5b5', '#e2c9a6', '#d6b992', '#f7ead4'],
    windowLit: '#fde68a',
    windowDark: '#524034',
    ambientColor: 0xffe4b5,
    ambientIntensity: 1.1,
    hemiSky: 0xffc88a,
    hemiGround: 0x7a8a52,
    hemiIntensity: 0.7,
    dirColor: 0xffe2a8,
    dirIntensity: 1.85,
    fillColor: 0xf59e0b,
    fillIntensity: 0.5,
    propType: 'lamp',
    isNight: false,
    swatch: 'linear-gradient(135deg, #b45309 0%, #f59e0b 52%, #fef08a 100%)',
  },
];

// ============================================================
// MISSIONS & DAILY WORDS
// ============================================================
export const MISSION_POOL = [
  { type: 'coins',    target: 60,   text: 'Collect {n} coins' },
  { type: 'coins',    target: 140,  text: 'Collect {n} coins' },
  { type: 'distance', target: 400,  text: 'Run {n} meters' },
  { type: 'distance', target: 850,  text: 'Run {n} meters' },
  { type: 'powerups', target: 2,    text: 'Grab {n} power-ups' },
  { type: 'powerups', target: 4,    text: 'Grab {n} power-ups' },
  { type: 'rolls',    target: 4,    text: 'Roll under {n} high barriers' },
  { type: 'jumps',    target: 5,    text: 'Jump over {n} barriers' },
  { type: 'nearmiss', target: 4,    text: 'Score {n} near misses' },
  { type: 'board',    target: 1,    text: 'Surf on a hoverboard' },
  { type: 'survive',  target: 40,   text: 'Survive {n} seconds' },
];

export const DAILY_WORDS = [
  'SUBWAY', 'SPRINT', 'GRAVEL', 'ESCAPE', 'BLAZER', 'TURBO', 'ROCKET', 'COMETS',
];
