// Camera behaviour: selecting worlds, following them along their orbits, and zooming to the surface.
import * as THREE from 'three';
import { UI, emit, planetById } from '../core/state.js';
import { objs } from './planet.js';
import { camera, controls, selRing } from './scene.js';

let wantDist = null;   // distance the camera is easing toward, or null
let goingHome = false;
let following = null;
const prev = new THREE.Vector3();

controls.addEventListener('start', () => { wantDist = null; }); // the user grabbed the camera

export function select(id) {
  UI.sel = id;
  UI.expanded = null;
  goingHome = !id;
  if (id && id !== 'star') {
    const p = planetById(id);
    wantDist = p.size * (p.rings ? 7 : 6) + 6;
    controls.minDistance = p.size * 1.12;
  } else {
    controls.minDistance = 4;
    wantDist = id === 'star' ? 60 : null;
  }
  emit('select', id);
}

/** Dive down to the surface of the selected world to see creatures and cities. */
export function zoomSurface(id = UI.sel) {
  const p = planetById(id);
  if (!p) return;
  if (UI.sel !== id) select(id);
  wantDist = p.size * 1.9;
}

export function orbitView(id = UI.sel) {
  const p = planetById(id);
  if (p) wantDist = p.size * (p.rings ? 7 : 6) + 6;
}

/** Swing the camera over a point on the surface (given as a local-space unit normal) and dive in. */
export function viewSurfacePoint(id, localNormal) {
  const o = objs[id], p = planetById(id);
  if (!o || !p) return;
  if (UI.sel !== id) select(id);
  const n = localNormal.clone().applyQuaternion(o.mesh.getWorldQuaternion(new THREE.Quaternion()));
  const dist = camera.position.distanceTo(controls.target);
  camera.position.copy(o.group.position).addScaledVector(n.add(new THREE.Vector3(0, 0.35, 0)).normalize(), dist);
  wantDist = p.size * 1.7;
}

/** Camera distance to a planet's centre. */
export const distTo = (o) => camera.position.distanceTo(o.group.position);

const _d = new THREE.Vector3(), _goal = new THREE.Vector3();
export function updateCamera() {
  const o = UI.sel && UI.sel !== 'star' ? objs[UI.sel] : null;
  if (o) {
    const pos = o.group.position;
    if (following !== UI.sel) { following = UI.sel; prev.copy(pos); }
    // ride along with the orbit, then ease the focus onto the planet
    _d.subVectors(pos, prev); prev.copy(pos);
    controls.target.add(_d); camera.position.add(_d);
    _d.subVectors(pos, controls.target).multiplyScalar(0.08);
    controls.target.add(_d); camera.position.add(_d);

    const p = planetById(UI.sel);
    selRing.visible = distTo(o) > p.size * 4;
    selRing.position.copy(pos);
    selRing.scale.setScalar(p.size * (p.rings ? 1.9 : 1.15));
    selRing.quaternion.copy(camera.quaternion);
  } else {
    following = null;
    selRing.visible = false;
    if (goingHome || UI.sel === 'star') {
      controls.target.lerp(_goal.set(0, 0, 0), 0.08);
      if (controls.target.length() < 0.05) goingHome = false;
    }
  }

  if (wantDist != null) {
    _d.subVectors(camera.position, controls.target);
    const cur = _d.length();
    _goal.copy(controls.target).addScaledVector(_d.normalize(), wantDist);
    camera.position.lerp(_goal, 0.07);
    if (Math.abs(cur - wantDist) < wantDist * 0.01) wantDist = null;
  }
  controls.update();
}
