// Floating labels (planets + civ capitals), the chronicle, and the surface-view banner.
import * as THREE from 'three';
import { STAGES } from '../core/constants.js';
import { S, ideo, on, speciesById, spOn } from '../core/state.js';
import { esc } from '../core/utils.js';
import { distTo } from '../scene/camera.js';
import { objs } from '../scene/planet.js';
import { camera } from '../scene/scene.js';

const labelsEl = document.getElementById('labels');
const logEl = document.getElementById('logList');
const zoomHud = document.getElementById('zoomhud');

// ---- chronicle -------------------------------------------------------------
let logDirty = true;
on('log', () => { logDirty = true; });
export function renderLog(force = false) {
  if (!logDirty && !force) return;
  logDirty = false;
  logEl.innerHTML = S.log.slice(0, 60)
    .map((e) => `<div class="e"><span class="y">${e.y.toLocaleString()}</span><span style="color:${e.color}">${esc(e.text)}</span></div>`)
    .join('');
}

// ---- label text (cheap; refreshed a few times a second) --------------------
export function updateLabelText() {
  for (const p of S.planets) {
    const o = objs[p.id];
    if (!o) continue;
    const n = spOn(p);
    const civ = n.reduce((m, s) => Math.max(m, s.stage), 0);
    const sub = n.length ? `${n.length} species${civ >= 1 ? ' · ' + STAGES[civ].icon + ' ' + STAGES[civ].n : ''}` : '';
    const html = `${esc(p.name)}<small>${sub}</small>`;
    if (o.label.innerHTML !== html) o.label.innerHTML = html;
  }
}

// ---- capital labels (pooled divs) ------------------------------------------
const capPool = [];
function capLabel(i) {
  if (!capPool[i]) {
    const d = document.createElement('div');
    d.className = 'label cap';
    labelsEl.appendChild(d);
    capPool[i] = d;
  }
  return capPool[i];
}

const _v = new THREE.Vector3(), _w = new THREE.Vector3(), _toCam = new THREE.Vector3();
function place(el, world) {
  _v.copy(world).project(camera);
  if (_v.z > 1) { el.style.display = 'none'; return false; }
  el.style.display = 'block';
  el.style.left = ((_v.x + 1) / 2) * innerWidth + 'px';
  el.style.top = ((1 - _v.y) / 2) * innerHeight + 'px';
  return true;
}

/** Per-frame: position planet labels and, for the planet you're close to, its capitals. */
export function updateLabels() {
  let used = 0, surfaceOf = null;
  for (const p of S.planets) {
    const o = objs[p.id];
    if (!o) continue;
    const d = distTo(o);
    _w.copy(o.group.position); _w.y += p.size * 1.35 + 0.6;
    // hide the planet's own label once you're down at the surface
    if (d < p.size * 3.2) o.label.style.display = 'none';
    else place(o.label, _w);

    if (d < p.size * 9) {
      if (d < p.size * 4.5) surfaceOf = p;
      for (const c of o.civ.capitals) {
        _w.copy(c.pos);
        o.mesh.localToWorld(_w);
        _toCam.subVectors(camera.position, _w);
        const facing = _toCam.dot(_v.subVectors(_w, o.group.position)) > 0;
        const s = speciesById(c.sid);
        const el = capLabel(used++);
        if (!facing || !s) { el.style.display = 'none'; continue; }
        const I = ideo(s.ideology);
        const html = `🏛 ${esc(c.name)}<small>${esc(s.name)} · ${STAGES[s.stage].n}${I ? ` · <span style="color:${I.color}">${esc(I.name)}</span>` : ''}</small>`;
        if (el.innerHTML !== html) el.innerHTML = html;
        place(el, _w);
      }
    }
  }
  for (let i = used; i < capPool.length; i++) capPool[i].style.display = 'none';

  if (surfaceOf) {
    const n = spOn(surfaceOf).length;
    const txt = `🔭 Surface of <b>${esc(surfaceOf.name)}</b> · ${n} species · ${spOn(surfaceOf).filter((s) => s.stage >= 1).length} civilisations — scroll out or press <kbd>O</kbd> for orbit view`;
    if (zoomHud.innerHTML !== txt) zoomHud.innerHTML = txt;
    zoomHud.classList.add('show');
  } else zoomHud.classList.remove('show');
}
