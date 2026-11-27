// Dialogs: genome designer, new-world forge, ideologies, help.
import { CHEM, DEFAULT_IDEOLOGIES, DIET, HABITAT, MAX_PLANETS, PRESETS } from '../core/constants.js';
import { S, addLog, defaultGenome, emit, makePlanet, newSpecies } from '../core/state.js';
import { assess, au, light, planetTemp } from '../core/sim.js';
import { clamp, esc, genName, pick, randColor, rnd, uid } from '../core/utils.js';
import { select } from '../scene/camera.js';
import { pulse } from '../scene/effects.js';
import { buildPlanet } from '../scene/planet.js';

const bg = document.getElementById('modalbg');
const modal = document.getElementById('modal');
const $ = (id) => document.getElementById(id);

export const isModalOpen = () => bg.classList.contains('show');
function openModal(html) { modal.innerHTML = html; bg.classList.add('show'); }
export function closeModal() { bg.classList.remove('show'); modal.innerHTML = ''; modal.onclick = modal.oninput = null; }
bg.addEventListener('pointerdown', (e) => { if (e.target === bg) closeModal(); });

const slider = (id, label, min, max, val, step = 1) =>
  `<div class="field"><label>${label}<b id="v_${id}">${val}</b></label><input type="range" id="${id}" min="${min}" max="${max}" step="${step}" value="${val}"></div>`;
const selectField = (id, label, opts, val) =>
  `<div class="field"><label>${label}</label><select id="${id}">${Object.entries(opts).map(([k, v]) => `<option value="${k}" ${k === val ? 'selected' : ''}>${typeof v === 'string' ? v : v.label}</option>`).join('')}</select></div>`;

/** Encodes a genome as coloured base-pairs: each trait → codons in A/C/G/T. */
export function genomeHTML(g) {
  const enc = (v) => { const n = clamp(Math.round((v / 100) * 63), 0, 63), B = 'ACGT'; return B[n >> 4] + B[(n >> 2) & 3] + B[n & 3]; };
  const genes = [
    ['CH', Object.keys(CHEM).indexOf(g.chem) * 20], ['HB', Object.keys(HABITAT).indexOf(g.habitat) * 30], ['DT', Object.keys(DIET).indexOf(g.diet) * 24],
    ['SZ', g.size], ['IQ', g.intelligence], ['AG', g.aggression], ['FT', g.fertility], ['RS', g.resilience], ['MU', g.mutability],
    ['TP', (g.temp + 250) / 12.5], ['TL', g.tol / 4], ['PG', parseInt(g.color.slice(1, 3), 16) / 2.55],
  ];
  return genes.map(([l, v]) => `<span class="lbl">${l}</span>` + [...(enc(v) + enc((v * 7) % 100))].map((b) => `<span class="${b}">${b}</span>`).join('')).join(' ');
}

// ---- genome designer -------------------------------------------------------
const TRAITS = ['size', 'intelligence', 'aggression', 'fertility', 'resilience', 'mutability', 'temp', 'tol'];

export function openDesigner(p) {
  let g = defaultGenome();
  const T = planetTemp(p);

  const draw = (name, ideology) => {
    openModal(`<h2>🧬 Genome Designer</h2>
    <div class="sub">Engineering life for <b>${esc(p.name)}</b> · ${Math.round(T)}°C · light ×${light(p).toFixed(2)} · biomass ${Math.round(p.biomass)}</div>
    <div class="form">
      <div class="field"><label>Species name</label><input type="text" id="d_name" value="${esc(name)}"></div>
      <div class="field"><label>Colour</label><input type="color" id="d_color" value="${g.color}"></div>
      ${selectField('d_chem', 'Biochemistry', CHEM, g.chem)}
      ${selectField('d_habitat', 'Habitat', HABITAT, g.habitat)}
      ${selectField('d_diet', 'Diet', DIET, g.diet)}
      <div class="field"><label>Ideology (if sapient)</label><select id="d_ideo">${S.ideologies.map((i) => `<option value="${i.id}" ${i.id === ideology ? 'selected' : ''}>${esc(i.name)}</option>`).join('')}</select></div>
      ${slider('d_size', 'Body size', 0, 100, g.size)}
      ${slider('d_intelligence', 'Intelligence', 0, 100, g.intelligence)}
      ${slider('d_aggression', 'Aggression', 0, 100, g.aggression)}
      ${slider('d_fertility', 'Fertility', 0, 100, g.fertility)}
      ${slider('d_resilience', 'Resilience', 0, 100, g.resilience)}
      ${slider('d_mutability', 'Mutability', 0, 100, g.mutability)}
      ${slider('d_temp', 'Preferred temperature °C', -250, 1000, g.temp, 5)}
      ${slider('d_tol', 'Temperature tolerance ±°C', 10, 400, g.tol, 5)}
    </div>
    <div class="genome" id="d_genome"></div>
    <div class="viab" id="d_viab"></div>
    <div class="mfoot"><button data-m="random">🎲 Randomise for this world</button><span style="flex:1"></span><button data-m="cancel">Cancel</button><button class="pri" data-m="create">Seed life</button></div>`);
    preview();
  };

  const read = () => {
    for (const k of TRAITS) { g[k] = +$('d_' + k).value; $('v_d_' + k).textContent = $('d_' + k).value; }
    g.chem = $('d_chem').value; g.habitat = $('d_habitat').value; g.diet = $('d_diet').value; g.color = $('d_color').value;
  };

  const preview = () => {
    read();
    $('d_genome').innerHTML = genomeHTML(g);
    const a = assess(g, p, null);
    const pct = Math.round(a.fit * Math.min(1, a.food) * 100);
    const col = pct > 55 ? 'var(--good)' : pct > 25 ? 'var(--warn)' : 'var(--bad)';
    $('d_viab').innerHTML = `
      <div class="row"><b>Predicted viability</b><div class="bar thick" style="flex:1"><i style="width:${pct}%;background:${col}"></i></div><b style="color:${col}">${pct}%</b></div>
      ${a.reasons.length ? `<ul>${a.reasons.map((r) => `<li>${esc(r)}</li>`).join('')}</ul>` : '<div class="sub" style="color:var(--good);margin-top:6px">This world suits them well.</div>'}
      <div class="sub" style="margin-top:6px">${g.intelligence >= 30 ? 'Intelligence ≥ 30 — they will develop technology, build cities and follow an ideology.' : 'Below intelligence 30 they live by instinct alone.'}</div>`;
  };

  const randomise = () => {
    const r = p.res;
    const chems = Object.entries(CHEM)
      .map(([k, c]) => [k, Object.entries(c.needs).reduce((f, [rk, v]) => f * clamp(r[rk] / v, 0, 1), 1) + Math.random() * 0.2])
      .sort((a, b) => b[1] - a[1]);
    const chem = chems[0][0];
    g = defaultGenome({
      chem, temp: Math.round(T / 5) * 5, tol: Math.max(30, (CHEM[chem].tol * 0.6) | 0),
      habitat: p.type === 'gas' ? 'aerial' : r.water > 45 && Math.random() < 0.5 ? 'aquatic' : pick(['terrestrial', 'terrestrial', 'subterranean', 'aerial']),
      diet: p.biomass > 20 ? pick(['herb', 'herb', 'carn']) : light(p) > 0.4 && r.carbon > 5 ? 'photo' : r.plasma + r.uranium > 25 ? 'energy' : 'litho',
      size: Math.round(rnd(5, 70)), intelligence: Math.round(rnd(0, 80)), aggression: Math.round(rnd(0, 80)),
      fertility: Math.round(rnd(30, 85)), resilience: Math.round(rnd(30, 80)), mutability: Math.round(rnd(15, 60)),
    });
    draw(genName(2), pick(S.ideologies).id);
  };

  draw(genName(2), 'harmony');
  modal.oninput = (e) => {
    if (e.target.id === 'd_chem') { const c = CHEM[e.target.value]; $('d_temp').value = c.temp; $('d_tol').value = c.tol; }
    if (e.target.id !== 'd_name') preview();
  };
  modal.onclick = (e) => {
    const m = e.target.closest('[data-m]')?.dataset.m;
    if (m === 'cancel') closeModal();
    if (m === 'random') randomise();
    if (m === 'create') {
      read();
      const name = $('d_name').value.trim() || genName(2);
      const s = newSpecies({ name, planetId: p.id, pop: 100, ideology: g.intelligence >= 30 ? $('d_ideo').value : null, g: { ...g } });
      S.species.push(s);
      pulse(p, g.color);
      addLog(`🧬 ${name} (${CHEM[g.chem].label}, ${HABITAT[g.habitat].toLowerCase()}) seeded on ${p.name}.`, g.color, [s]);
      closeModal();
      emit('seeded', s);
    }
  };
}

// ---- new world -------------------------------------------------------------
export function openAddPlanet() {
  if (S.planets.length >= MAX_PLANETS) { alert(`Your system can hold up to ${MAX_PLANETS} worlds.`); return; }
  const used = S.planets.map((p) => p.orbit);
  let orbit = 18;
  while (used.some((o) => Math.abs(o - orbit) < 8)) orbit += 6;

  openModal(`<h2>＋ Forge a new world</h2><div class="sub">Choose its starting composition — you can reshape it afterwards.</div>
   <div class="form">
    <div class="field"><label>Name</label><input type="text" id="a_name" value="${genName(2)}"></div>
    ${selectField('a_type', 'World type', PRESETS, 'terran')}
    ${slider('a_orbit', 'Orbit distance', 14, 140, Math.min(140, orbit))}
    ${slider('a_size', 'Size', 8, 60, 24)}
    <div class="field"><label>Rings</label><select id="a_rings"><option value="0">No rings</option><option value="1">Ringed</option></select></div>
    <div class="field"><label>Estimated temperature</label><div class="stat"><div class="v" id="a_temp"></div></div></div>
   </div>
   <div class="mfoot"><button data-m="cancel">Cancel</button><button class="pri" data-m="ok">Create world</button></div>`);

  const est = () => {
    const t = makePlanet('x', +$('a_orbit').value, +$('a_size').value / 10, $('a_type').value);
    $('v_a_orbit').textContent = au(t).toFixed(2) + ' AU';
    $('v_a_size').textContent = (+$('a_size').value / 24).toFixed(2) + ' ⊕';
    $('a_temp').textContent = Math.round(planetTemp(t)) + '°C';
  };
  est();
  modal.oninput = (e) => {
    if (e.target.id === 'a_type' && e.target.value === 'gas') { $('a_size').value = 48; $('a_rings').value = '1'; }
    est();
  };
  modal.onclick = (e) => {
    const m = e.target.closest('[data-m]')?.dataset.m;
    if (m === 'cancel') closeModal();
    if (m === 'ok') {
      const p = makePlanet($('a_name').value.trim() || genName(2), +$('a_orbit').value, +$('a_size').value / 10, $('a_type').value, { rings: $('a_rings').value === '1' });
      S.planets.push(p);
      buildPlanet(p);
      addLog(`🌑 ${p.name} coalesces at ${au(p).toFixed(2)} AU.`, '#9fb4ff');
      closeModal();
      select(p.id);
    }
  };
}

// ---- ideologies ------------------------------------------------------------
export function openIdeologies() {
  const axes = (i) => [['Expansion', i.exp, '#4fd8e0'], ['Science', i.sci, '#7c9cff'], ['Harmony', i.harm, '#6be3a4'], ['Militarism', i.mil, '#ff6b7d']];
  const draw = () => openModal(`<h2>⚑ Ideologies</h2>
    <div class="sub">Belief systems your sapient species follow. They shape how civilisations grow, research, fight and expand.</div>
    <div style="margin-top:12px">${S.ideologies.map((i) => {
      const n = S.species.filter((s) => s.ideology === i.id).length;
      const builtin = DEFAULT_IDEOLOGIES.some((d) => d.id === i.id);
      return `<div class="card static">
        <div class="row"><span class="dot" style="background:${i.color}"></span><span class="nm">${esc(i.name)}</span><span class="tag">${n} follower species</span>
        ${builtin ? '' : `<button class="sm danger" data-m="del" data-id="${i.id}">✖</button>`}</div>
        <div class="sub" style="margin-top:4px">${esc(i.desc)}</div>
        <div class="ideo">${axes(i).map(([l, v, c]) => `<div>${l}<div class="bar"><i style="width:${v}%;background:${c}"></i></div></div>`).join('')}</div>
      </div>`;
    }).join('')}</div>
    <h3>Found your own</h3>
    <div class="form">
      <div class="field"><label>Name</label><input type="text" id="i_name" placeholder="e.g. The Silent Choir"></div>
      <div class="field"><label>Colour</label><input type="color" id="i_color" value="${randColor()}"></div>
      <div class="field span2"><label>Creed</label><input type="text" id="i_desc" placeholder="What do they believe?"></div>
      ${slider('i_exp', 'Expansion — colonise other worlds', 0, 100, 50)}
      ${slider('i_sci', 'Science — speed of technology', 0, 100, 50)}
      ${slider('i_harm', 'Harmony — growth, peace, less pollution', 0, 100, 50)}
      ${slider('i_mil', 'Militarism — wars & nuclear risk', 0, 100, 50)}
    </div>
    <div class="mfoot"><button data-m="cancel">Close</button><button class="pri" data-m="add">Found ideology</button></div>`);

  draw();
  modal.oninput = (e) => { const v = $('v_' + e.target.id); if (v) v.textContent = e.target.value; };
  modal.onclick = (e) => {
    const btn = e.target.closest('[data-m]'), m = btn?.dataset.m;
    if (m === 'cancel') closeModal();
    if (m === 'del') {
      const id = btn.dataset.id;
      S.ideologies = S.ideologies.filter((i) => i.id !== id);
      for (const s of S.species) if (s.ideology === id) s.ideology = 'harmony';
      draw();
    }
    if (m === 'add') {
      const name = $('i_name').value.trim();
      if (!name) { $('i_name').focus(); return; }
      const I = { id: uid(), name, color: $('i_color').value, desc: $('i_desc').value.trim() || 'A new creed among the stars.', exp: +$('i_exp').value, sci: +$('i_sci').value, harm: +$('i_harm').value, mil: +$('i_mil').value };
      S.ideologies.push(I);
      addLog(`⚑ A new ideology is born: ${name}.`, I.color);
      draw();
    }
  };
}

// ---- help ------------------------------------------------------------------
export function openHelp() {
  openModal(`<h2>How to play god</h2><div class="help">
  <p><b>Shape worlds.</b> Click a planet and open <i>Elements</i>. Water makes oceans, Carbon thickens and warms the air, Ice cools, Plasma heats.
  Crystal sharpens minds, Gold speeds technology, Uranium powers reactors and causes mutations. The surface repaints as you go.</p>
  <p><b>Design life.</b> In <i>Life</i>, open the genome designer: pick a biochemistry, habitat, diet and traits. Viability tells you how they'll fare.
  Build food chains: <i>photosynthesisers → herbivores → carnivores</i>.</p>
  <p><b>Zoom in.</b> Press <i>🔭 Surface view</i> (or <kbd>F</kbd>) to dive to the surface. Every creature becomes a 3D body shaped by its genome —
  walkers, swimmers, flyers, burrowers, plants, crystals and plasma wisps — roaming land or sea as their habitat allows.</p>
  <p><b>Civilisations.</b> Species with intelligence 30+ climb through the ages: huts and fires → farms → factories → reactors and towers →
  satellites and colony ships → orbital rings. Capitals are labelled on the surface; the <i>Civilisations</i> tab shows their cities, wars, colonies and history.
  Their <b>ideology</b> decides whether they research, grow peacefully, wage war or spread across the stars.</p>
  <p><b>Controls.</b> Drag to orbit · scroll to zoom · click to select · double-click space to return to the star ·
  <kbd>Space</kbd> pause · <kbd>1</kbd>–<kbd>4</kbd> speed · <kbd>F</kbd> surface · <kbd>O</kbd> orbit · <kbd>Esc</kbd> back.</p>
  <p class="sub">Your system saves automatically in this browser.</p></div>
  <div class="mfoot"><button class="pri" data-m="cancel">Let there be light</button></div>`);
  modal.onclick = (e) => { if (e.target.closest('[data-m]')?.dataset.m === 'cancel') closeModal(); };
}
