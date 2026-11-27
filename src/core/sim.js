// The simulation: climate, ecology, evolution, technology, war and colonisation.
import { CHEM, DIET, MAX_SPECIES, MAX_SPECIES_PER_PLANET, RESMAP, STAGES, STARS } from './constants.js';
import { S, addLog, emit, ideo, newSpecies, planetById, spOn } from './state.js';
import { clamp, cityName, hslHex, mutateName, pick, rnd } from './utils.js';

// ---- environment -----------------------------------------------------------
export const star = () => STARS[S.star];
export const au = (p) => p.orbit / 40;

export function planetTemp(p) {
  const r = p.res;
  return 278 * Math.pow(star().lum, 0.25) / Math.sqrt(au(p)) - 273
    + r.carbon * 0.7 + r.plasma * 2.2 - r.ice * 0.6 + r.uranium * 0.3;
}
export const light = (p) => star().lum / (au(p) * au(p));
export const baseCapacity = (p) => 6000 * Math.pow(p.size / 2.5, 2);
export const sizeFactor = (g) => 0.3 + g.size / 40;
export const stageOf = (tech) => STAGES.reduce((s, st, i) => (tech >= st.t ? i : s), 0);
export const isCiv = (s) => s.stage >= 1;

export function preyPop(p, selfId) {
  let t = 0;
  for (const s of S.species) if (s.planetId === p.id && s.id !== selfId && s.g.diet !== 'carn') t += s.pop;
  return t;
}

/** How well a genome fits a planet. Returns fitness (0..1), food (0..1.2), temperature and human-readable problems. */
export function assess(g, p, selfId) {
  const T = planetTemp(p), L = light(p), r = p.res, reasons = [];
  let need = 1;
  for (const [k, v] of Object.entries(CHEM[g.chem].needs)) {
    const f = clamp(r[k] / v, 0, 1);
    if (f < 1) reasons.push(`Needs more ${RESMAP[k].name} (${Math.round(r[k])} / ${v})`);
    need *= f;
  }
  need = Math.pow(need, 0.7);

  const tol = g.tol * (1 + g.resilience / 150);
  const d = Math.max(0, Math.abs(T - g.temp) - tol);
  const tf = Math.exp(-d / (tol * 0.5 + 15));
  if (tf < 0.6) reasons.push(`Planet is ${Math.round(T)}°C — comfort zone ${Math.round(g.temp - tol)}…${Math.round(g.temp + tol)}°C`);

  let hf = 1;
  switch (g.habitat) {
    case 'aquatic': hf = clamp((r.water - 15) / 35, 0, 1); if (hf < 0.6) reasons.push('Aquatic life needs oceans — add Water'); break;
    case 'terrestrial': hf = p.type === 'gas' ? 0.05 : r.water > 92 ? 0.3 : 1; if (hf < 0.6) reasons.push(p.type === 'gas' ? 'No solid ground on a gas giant' : 'Hardly any land above the oceans'); break;
    case 'aerial': hf = clamp((r.carbon + r.water * 0.3 + r.plasma * 0.4 + (p.type === 'gas' ? 40 : 0)) / 35, 0, 1); if (hf < 0.6) reasons.push('Atmosphere too thin to fly — add Carbon'); break;
    case 'subterranean': hf = p.type === 'gas' ? 0.05 : clamp((r.iron + r.silicon) / 45, 0, 1); if (hf < 0.6) reasons.push('Needs a thick rocky crust (Iron / Silicon)'); break;
  }

  let food = 1;
  switch (g.diet) {
    case 'photo': food = clamp(L, 0, 1.2) * (r.carbon > 3 ? 1 : 0.3); if (food < 0.4) reasons.push('Too little starlight / carbon to photosynthesise'); break;
    case 'herb': food = clamp(p.biomass / 50, 0, 1.2); if (food < 0.4) reasons.push('Little biomass to graze — seed photosynthesisers first'); break;
    case 'carn': food = clamp(preyPop(p, selfId) / 2000, 0, 1.2); if (food < 0.4) reasons.push('Not enough prey on this world'); break;
    case 'litho': food = clamp((r.iron + r.silicon) / 70, 0, 1.2); if (food < 0.4) reasons.push('Not enough rock to eat (Iron / Silicon)'); break;
    case 'energy': food = clamp((r.plasma + r.uranium) / 45, 0, 1.2); if (food < 0.4) reasons.push('Not enough energy (Plasma / Uranium)'); break;
  }

  const fit = need * tf * hf * (0.7 + 0.3 * g.resilience / 100);
  return { fit, food, T, reasons };
}

// ---- descriptive helpers (used by the UI) ---------------------------------
export const oceanCover = (p) => (p.type === 'gas' || planetTemp(p) > 110 || p.res.water < 3 ? 0 : Math.round(Math.min(95, p.res.water)));

export function atmosphere(p) {
  const r = p.res;
  const parts = [
    ['N₂/CO₂', r.carbon, '#b08a6e'], ['H₂O', r.water * 0.3, '#3fa9f5'], ['Ionised', r.plasma * 0.6, '#ff7a2f'],
    ['NH₃/CH₄', r.ice * 0.3, '#dff6ff'], ['H₂/He', p.type === 'gas' ? 60 : 0, '#e6d3a8'],
  ].filter((x) => x[1] > 0.5);
  const total = parts.reduce((t, x) => t + x[1], 0);
  const pressure = p.type === 'gas' ? 'Crushing' : total > 70 ? 'Thick' : total > 30 ? 'Moderate' : total > 8 ? 'Thin' : 'Trace';
  return { parts: parts.map(([n, v, c]) => ({ n, pct: total ? (v / total) * 100 : 0, c })), pressure };
}

/** Best possible fitness for any carbon-style life — a quick "is this world nice?" figure. */
export function habitability(p) {
  const T = planetTemp(p), r = p.res;
  const t = Math.exp(-Math.max(0, Math.abs(T - 18) - 30) / 30);
  const w = clamp(r.water / 30, 0, 1), c = clamp(r.carbon / 15, 0, 1);
  return Math.round(t * Math.sqrt(w * c) * (p.type === 'gas' ? 0.3 : 1) * 100);
}

export function describePlanet(p) {
  const T = planetTemp(p), r = p.res;
  const temp = T > 300 ? 'molten' : T > 120 ? 'scorching' : T > 45 ? 'hot' : T > 5 ? 'temperate' : T > -50 ? 'cold' : 'frozen';
  let kind;
  if (p.type === 'gas') kind = 'gas giant of swirling storms';
  else if (r.plasma > 30 && T > 200) kind = 'world of lava seas';
  else if (r.water > 75 && T < 110) kind = T < -25 ? 'world sealed under ocean ice' : 'ocean world';
  else if (r.ice > 55) kind = 'ice world';
  else if (r.crystal > 45) kind = 'world of crystal spires';
  else if (r.water < 10) kind = 'desert world';
  else kind = 'rocky world';
  const atmo = atmosphere(p).pressure.toLowerCase();
  const life = p.biomass > 40 ? ' Its continents are lush with life.' : p.biomass > 10 ? ' Patches of life cling to its surface.' : '';
  const civs = spOn(p).filter(isCiv);
  const civTxt = civs.length ? ` ${civs.length === 1 ? 'One civilisation' : civs.length + ' civilisations'} call it home.` : '';
  return `A ${temp} ${kind} with a ${atmo} atmosphere.${life}${civTxt}`;
}

/** Number of visible cities a civilisation has. */
export function cityCount(s) {
  if (s.stage < 1) return 0;
  const base = [0, 1, 2, 3, 5, 7, 9][s.stage];
  return clamp(base + Math.floor(Math.max(0, Math.log10(s.pop + 1) - 3)), 1, 12);
}

// ---- simulation step -------------------------------------------------------
const inFlight = []; // { to, lineage } colony ships currently travelling

export function simTick() {
  S.year += 10;
  for (const p of S.planets) tickPlanet(p);
  // extinctions
  for (let i = S.species.length - 1; i >= 0; i--) {
    const s = S.species[i];
    if (s.pop < 1) {
      const p = planetById(s.planetId);
      addLog(`✝ ${s.name} have gone extinct${p ? ' on ' + p.name : ''}.`, '#8e95c6');
      S.species.splice(i, 1);
    }
  }
}

function tickPlanet(p) {
  const sps = spOn(p), r = p.res, T = planetTemp(p), k0 = baseCapacity(p);

  // biomass: producers (photosynthesisers) grow it, grazers eat it
  const hab = T > -40 && T < 80 ? 1 : T > -70 && T < 120 ? 0.35 : 0;
  const cap = Math.min(100, r.water * 0.7 + r.carbon * 0.9) * hab * (p.type === 'gas' ? 0.2 : 1);
  let photo = 0, herb = 0;
  for (const s of sps) {
    if (s.g.diet === 'photo') photo += s.pop;
    if (s.g.diet === 'herb') herb += s.pop * sizeFactor(s.g);
  }
  const target = cap * (0.12 + 0.88 * Math.min(1, photo / (k0 * 0.3)));
  p.biomass += (target - p.biomass) * 0.04;
  p.biomass = Math.max(0, p.biomass - (herb / k0) * 0.8);

  for (const s of sps) {
    if (!s.ideology && s.g.intelligence >= 30) {
      s.ideology = pick(S.ideologies).id;
      addLog(`⚑ ${s.name} awaken to sapience and adopt ${ideo(s.ideology).name}.`, ideo(s.ideology).color, [s]);
    }
    const g = s.g, a = assess(g, p, s.id), sf = sizeFactor(g), I = ideo(s.ideology);
    s.fit = a.fit;

    // population (logistic growth toward carrying capacity K)
    let K = (k0 * a.fit * a.food) / sf;
    if (g.diet === 'carn') K = Math.min((k0 * a.fit) / sf, preyPop(p, s.id) * 0.3);
    if (s.stage >= 2) K *= 1 + s.stage * 0.6; // farms & cities raise capacity
    s.K = K;
    const growth = (0.04 + (g.fertility / 100) * 0.22) * (I ? 0.85 + I.harm / 300 : 1);
    if (K < 1) s.pop -= s.pop * 0.12;
    else s.pop += Math.max(-0.4 * s.pop, growth * s.pop * (1 - s.pop / K));

    // predation
    if (g.diet === 'carn' && s.pop > 0) {
      const prey = sps.filter((o) => o.id !== s.id && o.g.diet !== 'carn');
      const tot = prey.reduce((t, o) => t + o.pop, 0);
      if (tot > 0) {
        const kill = Math.min(tot * 0.1, s.pop * 0.02 * (0.5 + g.aggression / 100));
        for (const o of prey) o.pop -= (kill * o.pop) / tot;
      }
    }

    // technology
    const eInt = g.intelligence * (1 + r.crystal / 200);
    if (eInt >= 30 && s.pop > 150) {
      const sci = I ? 0.4 + I.sci / 80 : 1;
      s.tech += 0.05 * Math.pow(eInt / 50, 2) * sci * (0.5 + (r.iron + r.silicon + r.gold * 2 + r.crystal) / 150) * (Math.log10(s.pop) / 3);
    }
    const st = stageOf(s.tech);
    if (st > s.stage) {
      s.stage = st;
      if (!s.capital) s.capital = cityName();
      addLog(`${STAGES[st].icon} ${s.name} of ${p.name} enter the ${STAGES[st].n} age.`, g.color, [s]);
    }

    // industry consumes the crust and pollutes the air
    if (s.stage >= 3) {
      const h = I ? I.harm / 100 : 0.5;
      r.iron = Math.max(0, r.iron - 0.004 * s.stage * (1.2 - h));
      r.silicon = Math.max(0, r.silicon - 0.004 * s.stage * (1.2 - h));
      r.carbon = Math.min(100, r.carbon + 0.004 * s.stage * (1 - h));
    }
    if (s.stage >= 4 && r.uranium > 5 && I && Math.random() < (0.0006 * I.mil) / 50) {
      s.pop *= 0.35; r.uranium = Math.max(0, r.uranium - 5); r.carbon += 3;
      addLog(`☢ Nuclear catastrophe! ${s.name} on ${p.name} devastate themselves (${I.name}).`, '#7dff6a', [s]);
    }

    // evolution
    const mutP = 0.0015 * (g.mutability / 50) * (1 + r.uranium / 30);
    if (s.pop > 30 && Math.random() < mutP && S.species.length < MAX_SPECIES && sps.length < MAX_SPECIES_PER_PLANET) speciate(s, p);

    // colonisation
    if (s.stage >= 5 && I && Math.random() < 0.004 * (I.exp / 50)) tryColonise(s, p);
  }

  // wars between civilisations sharing a world
  const civs = sps.filter((s) => s.stage >= 1 && s.pop > 10);
  for (let i = 0; i < civs.length; i++) {
    for (let j = i + 1; j < civs.length; j++) {
      const A = civs[i], B = civs[j];
      if (A.lineage === B.lineage && A.ideology === B.ideology) continue;
      const IA = ideo(A.ideology), IB = ideo(B.ideology);
      const mil = ((IA?.mil ?? 50) + (IB?.mil ?? 50)) / 100;
      const harm = ((IA?.harm ?? 50) + (IB?.harm ?? 50)) / 200;
      const diff = A.ideology === B.ideology ? 0.4 : 1;
      if (Math.random() < 0.003 * mil * (1.3 - harm) * diff * ((A.g.aggression + B.g.aggression) / 100 + 0.3)) {
        const power = (s) => s.pop * (1 + s.tech / 20) * (0.5 + s.g.aggression / 100) * rnd(0.6, 1.4);
        const [W, L] = power(A) > power(B) ? [A, B] : [B, A];
        L.pop *= 0.68; W.pop *= 0.92; W.wars++; L.wars++;
        addLog(`⚔ War on ${p.name}: ${W.name} defeat ${L.name}.`, '#ff6b7d', [W, L]);
      }
    }
  }
}

export function speciate(s, p) {
  const g = { ...s.g };
  for (const k of ['size', 'intelligence', 'aggression', 'fertility', 'resilience', 'mutability']) g[k] = clamp(Math.round(g[k] + rnd(-12, 12)), 0, 100);
  g.temp = Math.round(g.temp + rnd(-15, 15));
  g.tol = clamp(Math.round(g.tol + rnd(-10, 10)), 10, 400);
  if (Math.random() < 0.12) g.habitat = pick(['aquatic', 'terrestrial', 'aerial', 'subterranean']);
  if (Math.random() < 0.08) g.diet = pick(Object.keys(DIET));
  g.color = shiftHue(g.color);
  const tech = s.tech * 0.5;
  const child = newSpecies({
    name: mutateName(s.name), planetId: p.id, pop: s.pop * 0.12, tech, stage: stageOf(tech),
    ideology: s.ideology, g, gen: s.gen + 1, capital: stageOf(tech) >= 1 ? cityName() : null,
  });
  s.pop *= 0.88;
  S.species.push(child);
  addLog(`🧬 ${child.name} evolved from ${s.name} on ${p.name}.`, g.color, [s, child]);
  return child;
}

function shiftHue(hex) {
  const n = parseInt(hex.slice(1), 16);
  const r = ((n >> 16) & 255) / 255, gg = ((n >> 8) & 255) / 255, b = (n & 255) / 255;
  const max = Math.max(r, gg, b), min = Math.min(r, gg, b), l = (max + min) / 2, d = max - min;
  let h = 0, sat = 0;
  if (d) {
    sat = d / (1 - Math.abs(2 * l - 1));
    h = max === r ? ((gg - b) / d) % 6 : max === gg ? (b - r) / d + 2 : (r - gg) / d + 4;
    h /= 6;
  }
  return hslHex((h + rnd(-0.08, 0.08) + 1) % 1, clamp(sat, 0.4, 0.9), clamp(l + rnd(-0.1, 0.1), 0.4, 0.75));
}

function tryColonise(s, p) {
  const minFit = s.stage >= 6 ? 0.15 : 0.25;
  let best = null, bf = minFit;
  for (const q of S.planets) {
    if (q.id === p.id) continue;
    if (S.species.some((o) => o.planetId === q.id && o.lineage === s.lineage)) continue;
    if (inFlight.some((f) => f.to === q.id && f.lineage === s.lineage)) continue;
    const f = assess(s.g, q, null).fit * (s.stage >= 6 ? 1.5 : 1);
    if (f > bf) { bf = f; best = q; }
  }
  if (!best) return;
  inFlight.push({ to: best.id, lineage: s.lineage });
  emit('launch', s, p, best);
  addLog(`🚀 ${s.name} launch a colony ship from ${p.name} toward ${best.name}.`, s.g.color, [s]);
}

/** Called by the ship effect when a colony ship reaches its target (or is lost). */
export function colonyArrived(snapshot, toId) {
  const i = inFlight.findIndex((f) => f.to === toId && f.lineage === snapshot.lineage);
  if (i >= 0) inFlight.splice(i, 1);
  const q = planetById(toId);
  if (!q) return;
  const tech = snapshot.tech * 0.7;
  const c = newSpecies({
    name: snapshot.name, planetId: q.id, pop: 60, tech, stage: stageOf(tech), ideology: snapshot.ideology,
    g: { ...snapshot.g }, gen: snapshot.gen, lineage: snapshot.lineage, capital: cityName(),
  });
  S.species.push(c);
  addLog(`🌍 ${snapshot.name} found the colony of ${c.capital} on ${q.name}.`, snapshot.g.color, [c]);
}
export const clearInFlight = () => { inFlight.length = 0; };
