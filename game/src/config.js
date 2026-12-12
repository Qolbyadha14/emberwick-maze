// Emberwick tuning: five depths that grow, darken and bite harder, each
// with its own palette so a screenshot names the depth at a glance.

export const VIEW = { width: 1280, height: 720, mazeWidth: 884, cell: 52 };

export const KEY_KINDS = [
  { id: 'brass', label: 'Brass', color: '#e8b64c', dark: '#8a6420' },
  { id: 'tide', label: 'Tide', color: '#4cc9d8', dark: '#1f6f7d' },
  { id: 'ember', label: 'Ember', color: '#f0714a', dark: '#8f3a22' },
  { id: 'violet', label: 'Violet', color: '#b78bf0', dark: '#5f4390' },
];

export const DEPTHS = [
  {
    name: 'The Moss Steps', cols: 17, rows: 13, gates: 1, wardens: 0,
    relics: 2, flasks: 2, thorns: 3, braid: 0.05, oilDrain: 0.38, par: 75,
    palette: { floorA: '#3a5540', floorB: '#334c38', wall: '#4d7a4a', wallTop: '#6fae63',
      wallDark: '#2c4a2e', fog: '#0a120d', accent: '#e8b64c', glow: '#ffd97a' },
    lesson: 'Find the brass key. Open the gate. Reach the Sun Gate.',
  },
  {
    name: 'The Flooded Arcade', cols: 21, rows: 15, gates: 2, wardens: 1,
    relics: 3, flasks: 3, thorns: 5, braid: 0.04, oilDrain: 0.45, par: 110,
    palette: { floorA: '#2a4a54', floorB: '#24424c', wall: '#2f6b74', wallTop: '#4b9aa4',
      wallDark: '#173e46', fog: '#071014', accent: '#4cc9d8', glow: '#a8ecf5' },
    lesson: 'A Hollow Warden patrols here. Its touch spills your oil.',
  },
  {
    name: 'The Ember Vaults', cols: 25, rows: 17, gates: 2, wardens: 2,
    relics: 4, flasks: 3, thorns: 8, braid: 0.04, oilDrain: 0.52, par: 150,
    palette: { floorA: '#54382c', floorB: '#4a3228', wall: '#8a5138', wallTop: '#c07a4e',
      wallDark: '#4c2c1e', fog: '#120a07', accent: '#f0714a', glow: '#ffb37a' },
    lesson: 'Thorn beds slow you and spill oil. Sprint only with a plan.',
  },
  {
    name: 'The Violet Deep', cols: 27, rows: 17, gates: 3, wardens: 2,
    relics: 5, flasks: 4, thorns: 10, braid: 0.03, oilDrain: 0.60, par: 195,
    palette: { floorA: '#443a5e', floorB: '#3c3354', wall: '#5d4a8a', wallTop: '#8a6fc4',
      wallDark: '#342754', fog: '#0c0916', accent: '#b78bf0', glow: '#ddc4ff' },
    lesson: 'Three gates, three keys. Chalk your dead ends (C).',
  },
  {
    name: 'The Sunken Crown', cols: 31, rows: 19, gates: 3, wardens: 3,
    relics: 6, flasks: 5, thorns: 13, braid: 0.03, oilDrain: 0.68, par: 245,
    palette: { floorA: '#4d483e', floorB: '#443f36', wall: '#8a7a5c', wallTop: '#c4ab7d',
      wallDark: '#4d4232', fog: '#100e0a', accent: '#ffd97a', glow: '#fff0b8' },
    lesson: 'The last Sun Gate. Map it, then run it clean.',
  },
];

export const TUNING = {
  startOil: 100,
  flaskOil: 42,
  wardenOilLoss: 18,
  thornOilLoss: 5,
  stepSeconds: 0.155,
  sprintSeconds: 0.105,
  sprintOilPerSecond: 2.6,
  wardenStepSeconds: 0.52,
  sightRadius: 3.6,
  chalkLimit: 24,
  relicScore: 250,
  depthScore: 1000,
};
