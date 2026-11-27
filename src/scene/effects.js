// Transient effects: colony ships flying between worlds, and pulses when you act on a planet.
import * as THREE from 'three';
import { colonyArrived } from '../core/sim.js';
import { on, planetById } from '../core/state.js';
import { objs } from './planet.js';
import { glowTex, scene } from './scene.js';

const ships = [];
const pulses = [];
const shipGeo = new THREE.ConeGeometry(0.35, 1.2, 8).rotateX(Math.PI / 2);

on('launch', (s, from, to) => {
  const m = new THREE.Mesh(shipGeo, new THREE.MeshBasicMaterial({ color: s.g.color }));
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: s.g.color, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
  glow.scale.setScalar(4);
  m.add(glow);
  scene.add(m);
  ships.push({ mesh: m, to: to.id, start: objs[from.id].group.position.clone(), t: 0, snapshot: JSON.parse(JSON.stringify(s)) });
});

export function pulse(p, color) {
  const o = objs[p.id];
  if (!o) return;
  const m = new THREE.Mesh(
    new THREE.SphereGeometry(p.size, 32, 16),
    new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.6, depthWrite: false, blending: THREE.AdditiveBlending }),
  );
  o.group.add(m);
  pulses.push({ m, o, t: 0 });
}

export function clearEffects() {
  for (const s of ships) { scene.remove(s.mesh); s.mesh.material.dispose(); }
  ships.length = 0;
}

const _pos = new THREE.Vector3();
export function updateEffects(dt, simFactor) {
  for (let i = ships.length - 1; i >= 0; i--) {
    const sh = ships[i], q = planetById(sh.to);
    if (!q || !objs[q.id]) { scene.remove(sh.mesh); ships.splice(i, 1); colonyArrived(sh.snapshot, sh.to); continue; }
    const end = objs[q.id].group.position, dist = sh.start.distanceTo(end);
    sh.t += (dt * simFactor * 6) / Math.max(10, dist);
    const t = Math.min(1, sh.t);
    _pos.lerpVectors(sh.start, end, t);
    _pos.y += Math.sin(t * Math.PI) * dist * 0.18;
    sh.mesh.lookAt(_pos);
    sh.mesh.position.copy(_pos);
    if (sh.t >= 1) { scene.remove(sh.mesh); sh.mesh.material.dispose(); ships.splice(i, 1); colonyArrived(sh.snapshot, sh.to); }
  }
  for (let i = pulses.length - 1; i >= 0; i--) {
    const pu = pulses[i];
    pu.t += dt;
    pu.m.scale.setScalar(1 + pu.t * 1.6);
    pu.m.material.opacity = 0.6 * (1 - pu.t / 0.9);
    if (pu.t >= 0.9) { pu.o.group.remove(pu.m); pu.m.geometry.dispose(); pu.m.material.dispose(); pulses.splice(i, 1); }
  }
}
