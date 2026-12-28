// ============================================================
// SUBWAY RUNNER v2 — Persistent Save System
// Migrates legacy `subwayRunner2026` saves seamlessly
// ============================================================

const STORAGE_KEY = 'subwayRunnerV2';
const LEGACY_KEY = 'subwayRunner2026';

export function defaultSave() {
  return {
    highScore: 0,
    totalCoins: 200, // Friendly starter purse so players can explore the shop
    multiplierLevel: 1,
    selectedChar: 'jake',
    unlockedChars: ['jake'],
    selectedBoard: 'aero',
    unlockedBoards: ['aero'],
    selectedTheme: 'city',
    hoverboards: 3,
    upgrades: {
      magnet: 1,
      jetpack: 1,
      sneakers: 1,
      x2: 1,
    },
    missionSet: null,
    missionProgress: [0, 0, 0],
    wordHuntDate: '',
    wordHuntIndices: [], // Track collected letter POSITIONS so duplicate letters work!
    reduceMotion: false,
    muted: false,
    runsPlayed: 0,
    bestDistance: 0,
  };
}

export function loadSave() {
  const def = defaultSave();
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const d = JSON.parse(raw);
      return {
        ...def,
        ...d,
        unlockedChars: Array.isArray(d.unlockedChars) && d.unlockedChars.length ? d.unlockedChars : ['jake'],
        unlockedBoards: Array.isArray(d.unlockedBoards) && d.unlockedBoards.length ? d.unlockedBoards : ['aero'],
        upgrades: { ...def.upgrades, ...(d.upgrades || {}) },
        missionProgress: Array.isArray(d.missionProgress) ? d.missionProgress : [0, 0, 0],
        wordHuntIndices: Array.isArray(d.wordHuntIndices) ? d.wordHuntIndices : [],
      };
    }
    // Migrate from v1 if present
    const legacyRaw = localStorage.getItem(LEGACY_KEY);
    if (legacyRaw) {
      const l = JSON.parse(legacyRaw);
      const migrated = {
        ...def,
        highScore: l.highScore || 0,
        totalCoins: Math.max(def.totalCoins, l.totalCoins || 0),
        multiplierLevel: l.multiplierLevel || 1,
        selectedTheme: l.selectedTheme || 'city',
        hoverboards: l.hoverboards ?? 3,
        reduceMotion: Boolean(l.reduceMotion),
      };
      saveSave(migrated);
      return migrated;
    }
  } catch (err) {
    console.warn('Storage unavailable, using in-memory defaults:', err?.message);
  }
  return def;
}

export function saveSave(data) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch (err) {
    console.warn('Failed to persist save:', err?.message);
  }
}
