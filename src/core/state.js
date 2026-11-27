// World state, persistence, lookups and a tiny event bus.
import { DEFAULT_IDEOLOGIES, PRESETS, STARS } from './constants.js';
import { genName, randColor, uid } from './utils.js';

const SAVE_KEY = 'genesis-forge-v2';

/** The whole simulated world. Plain JSON so it can be saved. */
export let S = null;

/** Transient UI state (not saved). */
export const UI = { sel: null, expanded: null, speed: 1, paused: false, tab: 'overview' };

// ---- event bus -------------------------------------------------------------
const listeners = {};
export const on = (ev, fn) => (listeners[ev] ??= []).push(fn);
export const emit = (ev, ...args) => (listeners[ev] || []).forEach((fn) => fn(...args));

// ---- lookups ---------------------------------------------------------------
export const ideo = (id) => S.ideologies.find((i) => i.id === id);
export const planetById = (id) => S.planets.find((p) => p.id === id);
export const speciesById = (id) => S.species.find((s) => s.id === id);
export const spOn = (p) => S.species.filter((s) => s.planetId === p.id);
export const selectedPlanet = () => (UI.sel && UI.sel !== 'star' ? planetById(UI.sel) : null);

// ---- chronicle -------------------------------------------------------------
export function addLog(text, color = '#e8eaff', species = []) {
  if (!S) return;
  S.log.unshift({ y: S.year, text, color });
  if (S.log.length > 150) S.log.length = 150;
  for (const s of species) {
    if (!s) continue;
    (s.history ??= []).unshift({ y: S.year, text });
    if (s.history.length > 12) s.history.length = 12;
  }
  emit('log');
}

// ---- factories -------------------------------------------------------------
export function defaultGenome(over) {
  return {
    chem: 'carbon', habitat: 'terrestrial', diet: 'herb',
    size: 30, intelligence: 20, aggression: 30, fertility: 50, resilience: 40, mutability: 30,
    temp: 20, tol: 40, color: randColor(),
    ...over,
  };
}

export function newSpecies(o) {
  const s = {
    id: uid(), lineage: null, pop: 100, tech: 0, stage: 0, fit: 0, K: 0,
    born: S ? S.year : 0, gen: 1, ideology: 'harmony', capital: null, wars: 0, history: [],
    ...o,
  };
  s.lineage ??= s.id;
  return s;
}

export function makePlanet(name, orbit, size, presetKey, extra = {}) {
  const pr = PRESETS[presetKey];
  return {
    id: uid(), name, orbit, size, type: pr.type, preset: presetKey,
    angle: Math.random() * Math.PI * 2, seed: Math.floor(Math.random() * 1e6),
    res: { ...pr.res }, biomass: 0, rings: pr.type === 'gas', born: S ? S.year : 0,
    ...extra,
  };
}

export function freshState() {
  S = {
    systemName: 'The ' + genName(2) + ' System', year: 0, star: 'yellow',
    ideologies: DEFAULT_IDEOLOGIES.map((i) => ({ ...i })), planets: [], species: [], log: [],
  };
  const P = [
    makePlanet('Cinder', 18, 1.3, 'lava'),
    makePlanet('Veyra', 28, 1.9, 'desert'),
    makePlanet('Thalassa', 40, 2.4, 'terran', { biomass: 25 }),
    makePlanet('Rhodon', 54, 1.8, 'crystal'),
    makePlanet('Gargant', 74, 5, 'gas'),
    makePlanet('Nivalis', 94, 1.6, 'ice'),
  ];
  S.planets = P;
  S.species.push(
    newSpecies({ name: 'Glimmer Algae', planetId: P[2].id, pop: 800, ideology: null,
      g: defaultGenome({ habitat: 'aquatic', diet: 'photo', size: 8, intelligence: 0, aggression: 0, fertility: 80, resilience: 50, mutability: 30, color: '#58e07a' }) }),
    newSpecies({ name: 'Mossbloom', planetId: P[2].id, pop: 500, ideology: null,
      g: defaultGenome({ habitat: 'terrestrial', diet: 'photo', size: 25, intelligence: 0, aggression: 0, fertility: 60, resilience: 55, mutability: 20, color: '#8fd65a' }) }),
    newSpecies({ name: 'Rootgrazers', planetId: P[2].id, pop: 200, ideology: 'harmony',
      g: defaultGenome({ habitat: 'terrestrial', diet: 'herb', size: 35, intelligence: 62, aggression: 20, fertility: 45, color: '#ffcf6b' }) }),
    newSpecies({ name: 'Shardlings', planetId: P[3].id, pop: 120, ideology: 'techno',
      g: defaultGenome({ chem: 'crystal', habitat: 'subterranean', diet: 'litho', size: 20, intelligence: 55, aggression: 35, fertility: 35, temp: -40, tol: 120, color: '#c08bff' }) }),
  );
  addLog(`✦ The ${STARS.yellow.label} ignites. ${S.systemName} is born.`, '#ffd27a');
  addLog('🧬 Life stirs on Thalassa and Rhodon.', '#6be3a4');
  return S;
}

export function save() {
  try { localStorage.setItem(SAVE_KEY, JSON.stringify(S)); } catch { /* storage full or blocked */ }
}

export function load() {
  try {
    const s = JSON.parse(localStorage.getItem(SAVE_KEY));
    if (s && Array.isArray(s.planets)) {
      for (const sp of s.species) { sp.history ??= []; sp.wars ??= 0; }
      S = s;
      return true;
    }
  } catch { /* corrupt save */ }
  return false;
}
