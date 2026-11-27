// Genesis Forge — entry point: boots the world, runs the render & simulation loops, wires input.
import './styles.css';
import * as THREE from 'three';
import { SPEEDS } from './core/constants.js';
import { S, UI, freshState, load, on, save } from './core/state.js';
import { clearInFlight, simTick } from './core/sim.js';
import { distTo, orbitView, select, updateCamera, zoomSurface } from './scene/camera.js';
import { syncCiv, updateCiv } from './scene/civ.js';
import { clearEffects, updateEffects } from './scene/effects.js';
import { syncLife, updateLife } from './scene/life.js';
import { buildPlanet, disposePlanet, objs, refreshTexture } from './scene/planet.js';
import { applyStar, camera, canvas, renderer, scene, starMesh } from './scene/scene.js';
import { renderLog, updateLabelText, updateLabels } from './ui/hud.js';
import { closeModal, isModalOpen, openAddPlanet, openHelp, openIdeologies } from './ui/modals.js';
import { refreshPanel, renderPanel } from './ui/panel.js';

// ---- world setup -----------------------------------------------------------
function buildWorld() {
  applyStar();
  for (const p of S.planets) buildPlanet(p);
  for (const p of S.planets) { syncLife(p, objs[p.id]); syncCiv(p, objs[p.id]); }
  renderPanel();
  renderLog(true);
  updateLabelText();
}

function resetWorld() {
  if (!confirm('Erase this system and begin a new one?')) return;
  for (const id of Object.keys(objs)) disposePlanet(id);
  clearEffects();
  clearInFlight();
  freshState();
  buildWorld();
  select(null);
}

on('seeded', (s) => { UI.tab = 'life'; UI.expanded = s.id; renderPanel(); });
on('renamed', updateLabelText);

// ---- render loop -----------------------------------------------------------
const clock = new THREE.Clock();
let time = 0;

function frame() {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, clock.getDelta());
  const simFactor = UI.paused ? 0 : Math.sqrt(UI.speed);
  time += dt;

  starMesh.rotation.y += dt * 0.05;
  for (const p of S.planets) {
    const o = objs[p.id];
    if (!o) continue;
    p.angle += (dt * simFactor * 0.22) / Math.pow(p.orbit / 40, 1.5);
    o.group.position.set(Math.cos(p.angle) * p.orbit, 0, Math.sin(p.angle) * p.orbit);
    o.mesh.rotation.y += dt * (0.02 + simFactor * 0.03);
    o.clouds.rotation.y += dt * (0.03 + simFactor * 0.04);

    // level of detail: dots from afar, bodies & buildings up close
    const d = distTo(o);
    const near = d < p.size * 4.5, mid = d < p.size * 10;
    o.clouds.material.opacity = (o.cloudBase ?? 0.4) * (near ? Math.max(0.15, (d / (p.size * 4.5)) ** 2) : 1);
    updateLife(p, o, UI.paused ? dt * 0.15 : dt, time, near);
    updateCiv(p, o, time, mid, near);
  }
  updateEffects(dt, simFactor);
  updateCamera();
  renderer.render(scene, camera);
  updateLabels();
}

// ---- picking ---------------------------------------------------------------
const ray = new THREE.Raycaster(), mouse = new THREE.Vector2();
let downAt = null;
const pickables = () => [starMesh, ...Object.values(objs).map((o) => o.mesh)];
const pickAt = (e) => {
  mouse.set((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1);
  ray.setFromCamera(mouse, camera);
  return ray.intersectObjects(pickables(), false)[0];
};
canvas.addEventListener('pointerdown', (e) => { downAt = [e.clientX, e.clientY]; });
canvas.addEventListener('pointerup', (e) => {
  if (!downAt || Math.hypot(e.clientX - downAt[0], e.clientY - downAt[1]) > 5) return;
  const hit = pickAt(e);
  if (hit && hit.object.userData.id !== UI.sel) select(hit.object.userData.kind === 'star' ? 'star' : hit.object.userData.id);
});
canvas.addEventListener('dblclick', (e) => { if (!pickAt(e)) select(null); });
canvas.addEventListener('pointermove', (e) => { canvas.style.cursor = pickAt(e) ? 'pointer' : 'default'; });

// ---- top bar & keyboard ----------------------------------------------------
const speedsEl = document.getElementById('speeds');
const pauseBtn = document.getElementById('pause');
function drawSpeeds() {
  speedsEl.innerHTML = SPEEDS.map((s, i) => `<button class="sm ${UI.speed === s ? 'on' : ''}" data-s="${s}" title="Key ${i + 1}">${s}×</button>`).join('');
}
function setPaused(v) {
  UI.paused = v;
  pauseBtn.textContent = v ? '▶ Play' : '⏸ Pause';
  pauseBtn.classList.toggle('on', v);
}
speedsEl.addEventListener('click', (e) => { const s = e.target.dataset.s; if (s) { UI.speed = +s; drawSpeeds(); } });
pauseBtn.onclick = () => setPaused(!UI.paused);
document.getElementById('addPlanet').onclick = openAddPlanet;
document.getElementById('ideoBtn').onclick = openIdeologies;
document.getElementById('helpBtn').onclick = openHelp;
document.getElementById('resetBtn').onclick = resetWorld;

addEventListener('keydown', (e) => {
  if (e.target.matches('input,select,textarea')) return;
  if (e.code === 'Space') { e.preventDefault(); setPaused(!UI.paused); }
  if (e.key === 'Escape') { if (isModalOpen()) closeModal(); else select(null); }
  if (isModalOpen()) return;
  const i = ['1', '2', '3', '4'].indexOf(e.key);
  if (i >= 0) { UI.speed = SPEEDS[i]; drawSpeeds(); }
  if (e.key === 'f' || e.key === 'F') zoomSurface();
  if (e.key === 'o' || e.key === 'O') orbitView();
});

// ---- boot ------------------------------------------------------------------
const firstRun = !load();
if (firstRun) freshState();
drawSpeeds();
buildWorld();
frame();
if (firstRun) openHelp();

// simulation: 10 steps per second × speed
setInterval(() => { if (!UI.paused) for (let i = 0; i < UI.speed; i++) simTick(); }, 100);

// UI + scene sync a few times a second
let texCursor = 0;
setInterval(() => {
  refreshPanel();
  renderLog();
  updateLabelText();
  for (const p of S.planets) { const o = objs[p.id]; if (o) { syncLife(p, o); syncCiv(p, o); } }
  // repaint at most one planet surface per refresh to keep the frame rate smooth
  for (let k = 0; k < S.planets.length; k++) {
    const p = S.planets[(texCursor + k) % S.planets.length];
    if (objs[p.id] && refreshTexture(p)) { texCursor = (texCursor + k + 1) % S.planets.length; break; }
  }
}, 300);

setInterval(save, 5000);
addEventListener('beforeunload', save);
