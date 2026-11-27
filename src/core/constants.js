// Static game data: elements, biochemistries, ages, stars, world presets, ideologies.

export const RES = [
  { k: 'water',   name: 'Water',   color: '#3fa9f5', desc: 'Oceans; solvent for carbon life' },
  { k: 'carbon',  name: 'Carbon',  color: '#b08a6e', desc: 'Organics; thickens atmosphere (warms)' },
  { k: 'iron',    name: 'Iron',    color: '#d0613f', desc: 'Crust & industry' },
  { k: 'silicon', name: 'Silicon', color: '#cdbb92', desc: 'Rock, silicon life, computing' },
  { k: 'ice',     name: 'Ice',     color: '#dff6ff', desc: 'Frozen volatiles; cools; cryo life' },
  { k: 'plasma',  name: 'Plasma',  color: '#ff7a2f', desc: 'Raw energy; heats; plasma life' },
  { k: 'crystal', name: 'Crystal', color: '#b57bff', desc: 'Resonant lattices; boosts intellect' },
  { k: 'gold',    name: 'Gold',    color: '#ffd24a', desc: 'Rare metals; speeds technology' },
  { k: 'uranium', name: 'Uranium', color: '#7dff6a', desc: 'Radioactive; energy & mutation' },
];
export const RESMAP = Object.fromEntries(RES.map((r) => [r.k, r]));

export const CHEM = {
  carbon:  { label: 'Carbon-based',        needs: { water: 15, carbon: 10 }, temp: 20,   tol: 40 },
  silicon: { label: 'Silicon-based',       needs: { silicon: 20 },           temp: 220,  tol: 120 },
  plasma:  { label: 'Plasma-born',         needs: { plasma: 20 },            temp: 500,  tol: 300 },
  crystal: { label: 'Crystalline',         needs: { crystal: 15 },           temp: -40,  tol: 120 },
  cryo:    { label: 'Cryogenic (ammonia)', needs: { ice: 20 },               temp: -120, tol: 60 },
};

export const HABITAT = {
  aquatic: 'Aquatic',
  terrestrial: 'Terrestrial',
  aerial: 'Aerial',
  subterranean: 'Subterranean',
};

export const DIET = {
  photo: 'Photosynthetic',
  herb: 'Herbivore',
  carn: 'Carnivore',
  litho: 'Lithovore (eats rock)',
  energy: 'Energivore (eats energy)',
};

/** Food-web role used for summaries. */
export const ROLE = { photo: 'Producer', herb: 'Grazer', carn: 'Predator', litho: 'Mineral feeder', energy: 'Energy feeder' };

export const STAGES = [
  { n: 'Primordial',   t: 0,   icon: '🦠', desc: 'Instinct-driven life.' },
  { n: 'Tribal',       t: 2,   icon: '🔥', desc: 'Fire, language and the first huts.' },
  { n: 'Agrarian',     t: 10,  icon: '🌾', desc: 'Farms and villages spread.' },
  { n: 'Industrial',   t: 35,  icon: '🏭', desc: 'Factories, cities, pollution.' },
  { n: 'Atomic',       t: 80,  icon: '⚛️', desc: 'Reactors, towers and the bomb.' },
  { n: 'Spacefaring',  t: 150, icon: '🛰️', desc: 'Satellites and colony ships.' },
  { n: 'Interstellar', t: 300, icon: '💫', desc: 'Orbital rings; any world can be home.' },
];

export const STARS = {
  red:    { label: 'Red Dwarf',    color: '#ff6a3d', lum: 0.35, size: 4 },
  yellow: { label: 'Yellow Dwarf', color: '#ffd27a', lum: 1.0,  size: 6 },
  white:  { label: 'White Star',   color: '#f2f4ff', lum: 1.8,  size: 6.5 },
  blue:   { label: 'Blue Giant',   color: '#8fb8ff', lum: 4.5,  size: 9 },
};

export const PRESETS = {
  terran:  { label: 'Terran',        type: 'rocky', res: { water: 55, carbon: 30, iron: 30, silicon: 30, ice: 8,  plasma: 0,  crystal: 4,  gold: 5,  uranium: 4 } },
  ocean:   { label: 'Ocean world',   type: 'rocky', res: { water: 92, carbon: 25, iron: 15, silicon: 15, ice: 10, plasma: 0,  crystal: 2,  gold: 2,  uranium: 2 } },
  desert:  { label: 'Desert',        type: 'rocky', res: { water: 5,  carbon: 15, iron: 45, silicon: 60, ice: 0,  plasma: 3,  crystal: 3,  gold: 10, uranium: 8 } },
  lava:    { label: 'Volcanic',      type: 'rocky', res: { water: 0,  carbon: 20, iron: 60, silicon: 45, ice: 0,  plasma: 45, crystal: 2,  gold: 12, uranium: 15 } },
  ice:     { label: 'Ice world',     type: 'rocky', res: { water: 20, carbon: 8,  iron: 15, silicon: 20, ice: 85, plasma: 0,  crystal: 8,  gold: 3,  uranium: 2 } },
  crystal: { label: 'Crystal world', type: 'rocky', res: { water: 10, carbon: 5,  iron: 20, silicon: 35, ice: 20, plasma: 4,  crystal: 70, gold: 6,  uranium: 3 } },
  gas:     { label: 'Gas giant',     type: 'gas',   res: { water: 15, carbon: 45, iron: 0,  silicon: 0,  ice: 35, plasma: 20, crystal: 0,  gold: 0,  uranium: 0 } },
  barren:  { label: 'Barren rock',   type: 'rocky', res: { water: 0,  carbon: 2,  iron: 25, silicon: 35, ice: 2,  plasma: 0,  crystal: 2,  gold: 4,  uranium: 3 } },
};

export const DEFAULT_IDEOLOGIES = [
  { id: 'harmony',  name: 'Harmonism',        color: '#6be3a4', exp: 30, sci: 55, harm: 90, mil: 10, desc: 'Live in balance with the world and each other.' },
  { id: 'techno',   name: 'Technocracy',      color: '#7c9cff', exp: 50, sci: 95, harm: 50, mil: 30, desc: 'Knowledge is the only true power.' },
  { id: 'imperium', name: 'Imperium',         color: '#ff6b7d', exp: 90, sci: 60, harm: 20, mil: 85, desc: 'The stars belong to the strong.' },
  { id: 'hive',     name: 'Hive Mind',        color: '#ffc65c', exp: 70, sci: 45, harm: 80, mil: 60, desc: 'One will, a billion bodies.' },
  { id: 'zealot',   name: 'Stellar Zealotry', color: '#ff9f43', exp: 60, sci: 30, harm: 40, mil: 75, desc: 'Worship the star; convert the heretics.' },
  { id: 'nomad',    name: 'Wanderers',        color: '#4fd8e0', exp: 85, sci: 55, harm: 65, mil: 20, desc: 'Home is the journey between worlds.' },
];

export const SPEEDS = [1, 3, 10, 30];
export const MAX_PLANETS = 10;
export const MAX_SPECIES = 70;
export const MAX_SPECIES_PER_PLANET = 14;
