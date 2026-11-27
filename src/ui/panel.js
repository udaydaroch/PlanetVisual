// The right-hand panel: system overview, or a planet with Overview / Elements / Life / Civilisations tabs.
import { CHEM, DIET, HABITAT, PRESETS, RES, RESMAP, ROLE, STAGES, STARS } from '../core/constants.js';
import {
  S, UI, addLog, emit, ideo, on, planetById, selectedPlanet, speciesById, spOn,
} from '../core/state.js';
import {
  assess, atmosphere, au, cityCount, describePlanet, habitability, light, oceanCover, planetTemp, speciate, star,
} from '../core/sim.js';
import { clamp, esc, fmtPop, rnd } from '../core/utils.js';
import { select, viewSurfacePoint, zoomSurface } from '../scene/camera.js';
import { pulse } from '../scene/effects.js';
import { disposePlanet, objs, refreshTexture } from '../scene/planet.js';
import { applyStar } from '../scene/scene.js';
import { genomeHTML, openAddPlanet, openDesigner } from './modals.js';

const panel = document.getElementById('panel');
let sig = '';

on('select', () => { UI.tab = 'overview'; renderPanel(); });

// ---- structure signature: rebuild only when the layout would change --------
function signature() {
  const p = selectedPlanet();
  if (!p) return `sys|${S.planets.map((q) => q.id + q.name).join(',')}|${S.star}|${S.species.filter((s) => s.stage >= 1).map((s) => s.id + s.stage).join(',')}`;
  return `p|${p.id}|${UI.tab}|${spOn(p).map((s) => `${s.id}:${s.stage}:${s.ideology}:${s.history?.length}`).join(',')}|${UI.expanded}|${S.ideologies.length}`;
}

export function renderPanel() {
  sig = signature();
  const p = selectedPlanet();
  if (UI.sel && UI.sel !== 'star' && !p) UI.sel = null;
  panel.innerHTML = p ? planetHTML(p) : systemHTML();
  liveUpdate();
}

/** Called a few times a second: rebuild if needed, otherwise just refresh numbers. */
export function refreshPanel() {
  const ae = document.activeElement;
  const typing = panel.contains(ae) && ae.matches('input,select');
  if (signature() !== sig && !typing) renderPanel();
  else liveUpdate();
}

// ---- shared bits -----------------------------------------------------------
const stat = (k, v, live) => `<div class="stat"><div class="k">${k}</div><div class="v"${live ? ` data-live="${live}"` : ''}>${v}</div></div>`;
const ideoTag = (I) => (I ? `<span class="tag" style="border-color:${I.color}66;color:${I.color}">⚑ ${esc(I.name)}</span>` : '<span class="tag">Instinct</span>');

function planetDot(p) {
  const r = p.res;
  const g = (a, b) => `radial-gradient(circle at 35% 35%,${a},${b})`;
  if (p.type === 'gas') return g('#f3d9a8', '#a97a4f');
  if (r.plasma > 30) return g('#ffb070', '#7a2a12');
  if (r.ice > 50) return g('#fff', '#8fb8d8');
  if (r.crystal > 40) return g('#e0c0ff', '#5a3a8a');
  if (r.water > 40) return g('#7fd0ff', '#1d4f8a');
  return g('#e0c090', '#7a5a3a');
}

// ---- system overview -------------------------------------------------------
function systemHTML() {
  const civs = S.species.filter((s) => s.stage >= 1).sort((a, b) => b.tech - a.tech);
  return `
  <input type="text" class="nameinput" data-field="sysname" value="${esc(S.systemName)}">
  <div class="sub">Your solar system — click a world to shape it</div>
  <div class="grid">
    ${stat('Worlds', S.planets.length)}${stat('Species', '', 'nsp')}${stat('Civs', '', 'ncivs')}
  </div>
  <div class="stat" style="margin-top:6px"><div class="k">Total population</div><div class="v" data-live="totpop"></div></div>

  <h3>Star</h3>
  <select data-field="star" class="wide">${Object.entries(STARS).map(([k, v]) => `<option value="${k}" ${k === S.star ? 'selected' : ''}>${v.label} — luminosity ×${v.lum}</option>`).join('')}</select>
  <div class="sub" style="margin-top:4px">Brighter stars warm every world; dimmer ones freeze the outer system.</div>

  <h3>Worlds <span class="sp"></span><button class="sm" data-act="addplanet">＋ Add</button></h3>
  ${S.planets.slice().sort((a, b) => a.orbit - b.orbit).map((p) => `
    <div class="card" data-act="sel" data-id="${p.id}"><div class="row">
      <span class="dot big" style="background:${planetDot(p)}"></span>
      <span class="nm">${esc(p.name)}</span>
      <span class="tag" data-live="ptemp:${p.id}"></span><span class="tag" data-live="plife:${p.id}"></span>
    </div></div>`).join('')}

  <h3>Civilisations</h3>
  ${civs.length ? civs.slice(0, 10).map((s) => {
    const p = planetById(s.planetId);
    return `<div class="card" data-act="gociv" data-id="${s.id}"><div class="row">
      <span class="dot" style="background:${s.g.color}"></span><span class="nm">${esc(s.name)} <span class="sub">· ${esc(p?.name)}</span></span>
      <span class="tag">${STAGES[s.stage].icon} ${STAGES[s.stage].n}</span></div></div>`;
  }).join('') : '<div class="empty">No civilisations yet. Give a species intelligence 30+ and let it grow.</div>'}`;
}

// ---- planet view -----------------------------------------------------------
const TABS = [['overview', 'Overview'], ['elements', 'Elements'], ['life', 'Life'], ['civs', 'Civs']];

function planetHTML(p) {
  const nCiv = spOn(p).filter((s) => s.stage >= 1).length;
  return `
  <div class="row"><button class="sm" data-act="back">← System</button><span class="sub">${PRESETS[p.preset]?.label || ''} · ${p.type === 'gas' ? 'Gas giant' : 'Rocky world'}</span></div>
  <input type="text" class="nameinput" data-field="pname" value="${esc(p.name)}">
  <div class="tabs">${TABS.map(([k, l]) => `<button class="tab ${UI.tab === k ? 'on' : ''}" data-act="tab" data-tab="${k}">${l}${k === 'life' ? ` <i>${spOn(p).length}</i>` : k === 'civs' && nCiv ? ` <i>${nCiv}</i>` : ''}</button>`).join('')}</div>
  ${{ overview: overviewTab, elements: elementsTab, life: lifeTab, civs: civsTab }[UI.tab](p)}`;
}

function overviewTab(p) {
  const atm = atmosphere(p);
  return `
  <p class="desc" data-live="desc"></p>
  <button class="pri wide" data-act="surface">🔭 Surface view — see creatures & cities</button>
  <div class="grid" style="margin-top:10px">
    ${stat('Temp', '', 'temp')}${stat('Orbit', au(p).toFixed(2) + ' AU')}${stat('Radius', (p.size / 2.4).toFixed(2) + ' ⊕')}
    ${stat('Light', '', 'light')}${stat('Oceans', '', 'ocean')}${stat('Biomass', '', 'bio')}
    ${stat('Gravity', (p.size / 2.4 * (p.type === 'gas' ? 0.5 : 1)).toFixed(2) + ' g')}${stat('Species', '', 'nsp')}${stat('Population', '', 'ppop')}
  </div>
  <h3>Habitability</h3>
  <div class="row"><div class="bar thick" style="flex:1"><i data-bar="hab"></i></div><b data-live="hab" style="width:40px;text-align:right"></b></div>
  <div class="sub">How welcoming this world is to carbon-based life like us.</div>
  <h3>Atmosphere <span class="sp"></span><span class="tag">${atm.pressure}</span></h3>
  <div class="stack">${atm.parts.map((x) => `<i style="width:${x.pct}%;background:${x.c}" title="${x.n}"></i>`).join('')}</div>
  <div class="legend">${atm.parts.map((x) => `<span><span class="dot" style="background:${x.c}"></span>${x.n} ${Math.round(x.pct)}%</span>`).join('')}</div>
  <h3>Cosmic powers</h3>
  <div class="actions">
    <button data-act="comet">☄ Comet <span class="sub">water + ice</span></button>
    <button data-act="asteroid">🪨 Asteroid <span class="sub">metals</span></button>
    <button data-act="flare">🔥 Solar flare <span class="sub">mutations</span></button>
    <button data-act="ice-age">❄ Ice age</button>
    <button data-act="delplanet" class="danger">✖ Destroy world</button>
  </div>`;
}

function elementsTab() {
  return `
  <div class="sub" style="margin:10px 0 6px">Elements reshape climate, terrain and which life can thrive. Shift-click for ×5.</div>
  ${RES.map((r) => `<div class="res" title="${r.desc}">
    <span class="dot" style="background:${r.color}"></span>
    <span><b>${r.name}</b><small>${r.desc}</small></span>
    <span class="num" data-live="res:${r.k}"></span>
    <span class="pm"><button data-act="res-" data-k="${r.k}">−</button><button data-act="res+" data-k="${r.k}">+</button></span>
    <div class="bar" style="grid-column:2/5"><i data-bar="res:${r.k}" style="background:${r.color}"></i></div>
  </div>`).join('')}`;
}

function lifeTab(p) {
  const sps = spOn(p).sort((a, b) => b.pop - a.pop);
  const roles = {};
  for (const s of sps) (roles[s.g.diet] ??= []).push(s);
  return `
  <div class="row" style="margin-top:12px"><button class="pri" data-act="design" style="flex:1">🧬 Design a species</button><button data-act="surface" title="Surface view">🔭</button></div>
  ${sps.length ? `<h3>Food web</h3><div class="web">${Object.keys(DIET).filter((k) => roles[k]).map((k) => `
      <div><span class="k">${ROLE[k]}</span>${roles[k].map((s) => `<span class="chip" style="--c:${s.g.color}">${esc(s.name)}</span>`).join('')}</div>`).join('')}</div>` : ''}
  <h3>Species</h3>
  ${sps.length ? sps.map((s) => speciesCard(s)).join('') : '<div class="empty">This world is lifeless. Design a genome and seed it.<br>Tip: photosynthesisers create the biomass herbivores need.</div>'}`;
}

function speciesCard(s) {
  const ex = UI.expanded === s.id, g = s.g;
  return `<div class="card ${ex ? 'open' : ''}" data-act="expand" data-id="${s.id}">
    <div class="row"><span class="dot" style="background:${g.color};box-shadow:0 0 8px ${g.color}"></span><span class="nm">${esc(s.name)}</span>
      <span class="tag">${STAGES[s.stage].icon} ${STAGES[s.stage].n}</span><span class="num" data-live="pop:${s.id}" style="min-width:52px"></span></div>
    <div class="row mini"><span class="sub">Fitness</span><div class="bar" style="flex:1"><i data-bar="fit:${s.id}"></i></div></div>
    ${ex ? `
      <div class="sub" style="margin-top:8px">${CHEM[g.chem].label} · ${HABITAT[g.habitat]} · ${DIET[g.diet]} · Generation ${s.gen}</div>
      <div class="genome">${genomeHTML(g)}</div>
      <div class="traits">
        <div><span>Size</span> ${g.size}</div><div><span>Intelligence</span> ${g.intelligence}</div>
        <div><span>Aggression</span> ${g.aggression}</div><div><span>Fertility</span> ${g.fertility}</div>
        <div><span>Resilience</span> ${g.resilience}</div><div><span>Mutability</span> ${g.mutability}</div>
        <div><span>Comfort</span> ${g.temp}°C ±${g.tol}</div><div><span>Capacity</span> <b data-live="K:${s.id}"></b></div>
      </div>
      <div class="warn" data-live="why:${s.id}"></div>
      <div class="actions">
        <button class="sm" data-act="bless" data-id="${s.id}">✨ Bless</button>
        <button class="sm" data-act="uplift" data-id="${s.id}">🧠 Uplift</button>
        <button class="sm" data-act="mutate" data-id="${s.id}">🧬 Mutate</button>
        <button class="sm danger" data-act="smite" data-id="${s.id}">⚡ Smite</button>
      </div>` : ''}
  </div>`;
}

function civsTab(p) {
  const civs = spOn(p).filter((s) => s.stage >= 1).sort((a, b) => b.tech - a.tech);
  const sapient = spOn(p).filter((s) => s.stage === 0 && s.g.intelligence >= 30);
  return `
  ${civs.length ? civs.map((s) => civCard(s, p)).join('') : `<div class="empty" style="margin-top:12px">No civilisations here yet.${sapient.length ? `<br>${sapient.map((s) => esc(s.name)).join(', ')} ${sapient.length > 1 ? 'are' : 'is'} sapient and will found one soon.` : '<br>Design or uplift a species to intelligence 30+.'}</div>`}`;
}

function civCard(s, p) {
  const I = ideo(s.ideology), st = STAGES[s.stage];
  const colonies = S.species.filter((o) => o.lineage === s.lineage && o.id !== s.id).map((o) => planetById(o.planetId)?.name).filter(Boolean);
  return `<div class="civ" style="--c:${s.g.color}">
    <div class="row"><span class="age">${st.icon}</span>
      <div style="flex:1;min-width:0"><div class="nm">${esc(s.name)}</div><div class="sub">Capital: <b>${esc(s.capital || '—')}</b></div></div>
      <button class="sm" data-act="visit" data-id="${s.id}" title="Fly to the capital">🏛 Visit</button></div>
    <div class="row" style="margin-top:8px;gap:6px;flex-wrap:wrap">${ideoTag(I)}<span class="tag">${st.n} age</span></div>
    <div class="sub" style="margin-top:6px"><i>${st.desc}</i>${I ? ` “${esc(I.desc)}”` : ''}</div>
    <div class="grid" style="margin-top:8px">
      ${stat('Population', '', 'pop:' + s.id)}${stat('Cities', '', 'cities:' + s.id)}${stat('Wars', '', 'wars:' + s.id)}
    </div>
    <div class="row mini" style="margin-top:8px"><span class="sub">To ${STAGES[Math.min(6, s.stage + 1)].n}</span><div class="bar" style="flex:1"><i data-bar="tech:${s.id}" style="background:#7c9cff"></i></div></div>
    ${colonies.length ? `<div class="sub" style="margin-top:6px">🌍 Colonies: ${colonies.map(esc).join(', ')}</div>` : ''}
    <div class="field" style="margin-top:8px"><label>Ideology</label>
      <select data-field="sp-ideo" data-id="${s.id}">${S.ideologies.map((i) => `<option value="${i.id}" ${i.id === s.ideology ? 'selected' : ''}>${esc(i.name)}</option>`).join('')}</select></div>
    ${s.history?.length ? `<details><summary>History</summary><ul class="hist">${s.history.map((h) => `<li><span>${h.y.toLocaleString()}</span>${esc(h.text)}</li>`).join('')}</ul></details>` : ''}
  </div>`;
}

// ---- live values -----------------------------------------------------------
function liveValue(k, id, p) {
  switch (k) {
    case 'nsp': return p ? spOn(p).length : S.species.length;
    case 'ncivs': return S.species.filter((s) => s.stage >= 1).length;
    case 'totpop': return fmtPop(S.species.reduce((t, s) => t + s.pop, 0));
    case 'ptemp': { const q = planetById(id); return q ? Math.round(planetTemp(q)) + '°C' : ''; }
    case 'plife': { const q = planetById(id); const n = q ? spOn(q).length : 0; return n ? n + ' species' : 'lifeless'; }
    case 'desc': return describePlanet(p);
    case 'temp': return Math.round(planetTemp(p)) + '°C';
    case 'bio': return Math.round(p.biomass);
    case 'light': return '×' + light(p).toFixed(2);
    case 'ocean': return oceanCover(p) + '%';
    case 'hab': return habitability(p) + '%';
    case 'ppop': return fmtPop(spOn(p).reduce((t, s) => t + s.pop, 0));
    case 'res': return Math.round(p.res[id]);
  }
  const s = speciesById(id);
  if (!s) return '';
  switch (k) {
    case 'pop': return fmtPop(s.pop);
    case 'K': return fmtPop(s.K);
    case 'cities': return cityCount(s);
    case 'wars': return s.wars || 0;
    case 'why': return assess(s.g, p, s.id).reasons.join(' · ');
  }
  return '';
}

function liveUpdate() {
  document.getElementById('year').textContent = S.year.toLocaleString();
  const p = selectedPlanet();
  for (const el of panel.querySelectorAll('[data-live]')) {
    const [k, id] = el.dataset.live.split(':');
    const v = String(liveValue(k, id, p));
    if (el.textContent !== v) el.textContent = v;
  }
  for (const el of panel.querySelectorAll('[data-bar]')) {
    const [k, id] = el.dataset.bar.split(':');
    let w = 0, col = null;
    if (k === 'res') w = p.res[id];
    else if (k === 'hab') { w = habitability(p); col = w > 60 ? '#6be3a4' : w > 25 ? '#ffc65c' : '#ff6b7d'; }
    else {
      const s = speciesById(id);
      if (!s) continue;
      if (k === 'fit') { w = s.fit * 100; col = s.fit > 0.6 ? '#6be3a4' : s.fit > 0.3 ? '#ffc65c' : '#ff6b7d'; }
      if (k === 'tech') { const lo = STAGES[s.stage].t, hi = STAGES[Math.min(6, s.stage + 1)].t; w = s.stage >= 6 ? 100 : ((s.tech - lo) / (hi - lo)) * 100; }
    }
    el.style.width = clamp(w, 0, 100) + '%';
    if (col) el.style.background = col;
  }
}

// ---- events ----------------------------------------------------------------
const bump = (p, k, d) => { p.res[k] = clamp(p.res[k] + d, 0, 100); };

panel.addEventListener('click', (e) => {
  if (e.target.closest('select,input,details')) return;
  const b = e.target.closest('[data-act]');
  if (!b) return;
  const act = b.dataset.act, p = selectedPlanet();
  const sp = b.dataset.id ? speciesById(b.dataset.id) : null;
  const k = b.dataset.k;

  switch (act) {
    case 'sel': select(b.dataset.id); break;
    case 'back': select(null); break;
    case 'tab': UI.tab = b.dataset.tab; renderPanel(); break;
    case 'addplanet': openAddPlanet(); break;
    case 'surface': zoomSurface(p.id); break;
    case 'gociv': if (sp) { select(sp.planetId); UI.tab = 'civs'; renderPanel(); } break;
    case 'visit': {
      const cap = objs[sp.planetId]?.civ.capitals.find((c) => c.sid === sp.id);
      if (cap) viewSurfacePoint(sp.planetId, cap.n); else zoomSurface(sp.planetId);
      break;
    }
    case 'res+': case 'res-': {
      const d = (act === 'res+' ? 10 : -10) * (e.shiftKey ? 5 : 1);
      bump(p, k, d);
      if (d > 0) pulse(p, RESMAP[k].color);
      refreshTexture(p); liveUpdate();
      break;
    }
    case 'design': openDesigner(p); break;
    case 'expand': UI.expanded = UI.expanded === b.dataset.id ? null : b.dataset.id; renderPanel(); break;
    case 'bless': sp.pop = sp.pop * 1.5 + 50; pulse(p, '#fff6c0'); addLog(`✨ The heavens bless ${sp.name}.`, '#fff6c0', [sp]); break;
    case 'uplift':
      sp.g.intelligence = Math.min(100, sp.g.intelligence + 15);
      addLog(`🧠 ${sp.name} are uplifted (intelligence ${sp.g.intelligence}).`, '#7c9cff', [sp]);
      renderPanel();
      break;
    case 'mutate': speciate(sp, p); break;
    case 'smite':
      S.species.splice(S.species.indexOf(sp), 1);
      pulse(p, '#ff6b7d');
      addLog(`⚡ ${sp.name} are struck from existence.`, '#ff6b7d');
      renderPanel();
      break;
    case 'comet':
      bump(p, 'water', 15); bump(p, 'ice', 10); bump(p, 'carbon', 4);
      for (const s of spOn(p)) s.pop *= rnd(0.6, 0.9);
      pulse(p, '#bfefff'); addLog(`☄ A comet strikes ${p.name}, bringing water and ice.`, '#bfefff'); refreshTexture(p);
      break;
    case 'asteroid':
      bump(p, 'iron', 15); bump(p, 'gold', 8); bump(p, 'uranium', 5);
      for (const s of spOn(p)) s.pop *= rnd(0.3, 0.7);
      pulse(p, '#d0613f'); addLog(`🪨 An asteroid devastates ${p.name} but enriches its crust.`, '#d0613f'); refreshTexture(p);
      break;
    case 'flare':
      bump(p, 'plasma', 8); bump(p, 'ice', -10);
      for (const s of spOn(p)) { s.pop *= s.g.chem === 'plasma' ? 1.5 : rnd(0.5, 0.85); if (Math.random() < 0.6) speciate(s, p); }
      pulse(p, '#ffb070'); addLog(`🔥 A solar flare scorches ${p.name}; radiation triggers mutations.`, '#ffb070'); refreshTexture(p);
      break;
    case 'ice-age':
      bump(p, 'ice', 25); bump(p, 'carbon', -10);
      for (const s of spOn(p)) s.pop *= s.g.chem === 'cryo' ? 1.4 : rnd(0.4, 0.8);
      pulse(p, '#dff6ff'); addLog(`❄ An ice age grips ${p.name}.`, '#dff6ff'); refreshTexture(p);
      break;
    case 'delplanet':
      if (!confirm(`Destroy ${p.name} and all life on it?`)) break;
      addLog(`💥 ${p.name} is shattered.`, '#ff6b7d');
      S.species = S.species.filter((s) => s.planetId !== p.id);
      S.planets = S.planets.filter((q) => q.id !== p.id);
      disposePlanet(p.id);
      select(null);
      break;
  }
});

panel.addEventListener('change', (e) => {
  const f = e.target.dataset.field;
  if (f === 'star') {
    S.star = e.target.value;
    applyStar();
    addLog(`✦ The star transforms into a ${star().label}.`, star().color);
    renderPanel();
  }
  if (f === 'sp-ideo') {
    const s = speciesById(e.target.dataset.id), I = ideo(e.target.value);
    if (s && I) { s.ideology = I.id; addLog(`⚑ ${s.name} embrace ${I.name}.`, I.color, [s]); e.target.blur(); renderPanel(); }
  }
});

panel.addEventListener('input', (e) => {
  const f = e.target.dataset.field;
  if (f === 'sysname') S.systemName = e.target.value;
  if (f === 'pname') { const p = selectedPlanet(); if (p) { p.name = e.target.value; emit('renamed'); } }
});
