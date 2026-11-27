// Planet meshes: surface, atmosphere, clouds, rings, orbit line and label, plus their life & civ layers.
import * as THREE from 'three';
import { RES } from '../core/constants.js';
import { planetTemp } from '../core/sim.js';
import { clamp, rnd } from '../core/utils.js';
import { createCivLayer, disposeCivLayer } from './civ.js';
import { createLifeLayer } from './life.js';
import { scene } from './scene.js';
import { paintClouds, paintRings, paintSurface } from './texture.js';

/** planet id → three.js objects and render caches */
export const objs = {};

const labelsEl = document.getElementById('labels');

const atmoMat = (color, strength) => new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  uniforms: { color: { value: new THREE.Color(color) }, strength: { value: strength } },
  vertexShader: `varying vec3 vN; varying vec3 vV;
    void main(){ vec4 mv = modelViewMatrix*vec4(position,1.); vN = normalize(normalMatrix*normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix*mv; }`,
  fragmentShader: `uniform vec3 color; uniform float strength; varying vec3 vN; varying vec3 vV;
    void main(){ float f = pow(1. - max(dot(vN,vV),0.), 2.5); gl_FragColor = vec4(color, f*strength); }`,
});

export function buildPlanet(p) {
  const group = new THREE.Group();
  const mesh = new THREE.Mesh(
    new THREE.SphereGeometry(p.size, 96, 64),
    new THREE.MeshStandardMaterial({ roughness: 0.85, metalness: 0.05, emissive: 0xffffff, emissiveIntensity: 0 }),
  );
  mesh.userData = { kind: 'planet', id: p.id };
  mesh.rotation.z = rnd(-0.3, 0.3);
  group.add(mesh);

  const clouds = new THREE.Mesh(
    new THREE.SphereGeometry(p.size * 1.022, 64, 40),
    new THREE.MeshStandardMaterial({ transparent: true, depthWrite: false, roughness: 1 }),
  );
  const ct = new THREE.CanvasTexture(paintClouds(p.seed));
  ct.colorSpace = THREE.SRGBColorSpace;
  clouds.material.map = ct;
  clouds.rotation.z = mesh.rotation.z;
  group.add(clouds);

  const atmo = new THREE.Mesh(new THREE.SphereGeometry(p.size * 1.08, 48, 32), atmoMat('#6fb0ff', 0.6));
  group.add(atmo);

  let rings = null;
  if (p.rings) {
    const rg = new THREE.RingGeometry(p.size * 1.4, p.size * 2.3, 96);
    const pos = rg.attributes.position, uv = rg.attributes.uv, v = new THREE.Vector3();
    for (let i = 0; i < pos.count; i++) { v.fromBufferAttribute(pos, i); uv.setXY(i, (v.length() - p.size * 1.4) / (p.size * 0.9), 0.5); }
    const tex = new THREE.CanvasTexture(paintRings(p.seed));
    tex.colorSpace = THREE.SRGBColorSpace;
    rings = new THREE.Mesh(rg, new THREE.MeshBasicMaterial({ map: tex, transparent: true, side: THREE.DoubleSide, depthWrite: false }));
    rings.rotation.x = -Math.PI / 2 + 0.35;
    group.add(rings);
  }

  const pts = Array.from({ length: 181 }, (_, i) => {
    const a = (i / 180) * Math.PI * 2;
    return new THREE.Vector3(Math.cos(a) * p.orbit, 0, Math.sin(a) * p.orbit);
  });
  const orbit = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: 0x6f7bd6, transparent: true, opacity: 0.18 }));
  scene.add(orbit, group);

  const label = document.createElement('div');
  label.className = 'label';
  labelsEl.appendChild(label);

  const o = { group, mesh, clouds, atmo, rings, orbit, label, texKey: '', height: null, sea: -1, lava: -1, gas: p.type === 'gas' };
  objs[p.id] = o;
  refreshTexture(p, true);
  createLifeLayer(o, p);
  createCivLayer(o, p);
  return o;
}

export function disposePlanet(id) {
  const o = objs[id];
  if (!o) return;
  disposeCivLayer(o);
  scene.remove(o.group, o.orbit);
  o.label.remove();
  const kill = (c) => {
    if (c.userData.shared) { c.dispose?.(); return; } // instanced meshes share geometry/material
    c.geometry?.dispose?.();
    if (c.material) {
      c.material.map?.dispose?.();
      c.material.emissiveMap?.dispose?.();
      c.material.dispose();
    }
  };
  o.group.traverse(kill);
  kill(o.orbit);
  delete objs[id];
}

/** Repaints the surface if composition/climate changed enough to matter. Returns true if repainted. */
export function refreshTexture(p, force = false) {
  const o = objs[p.id];
  const T = planetTemp(p);
  const key = RES.map((r) => Math.round(p.res[r.k] / 8)).join(',') + '|' + Math.round(p.biomass / 12) + '|' + Math.round(T / 35);
  if (!force && key === o.texKey) return false;
  o.texKey = key;

  const surf = paintSurface(p, T);
  Object.assign(o, { height: surf.height, sea: surf.sea, lava: surf.lava, gas: surf.gas });
  const m = o.mesh.material;
  m.map?.dispose();
  m.emissiveMap?.dispose();
  m.map = new THREE.CanvasTexture(surf.color);
  m.map.colorSpace = THREE.SRGBColorSpace;
  m.map.anisotropy = 4;
  m.emissiveMap = new THREE.CanvasTexture(surf.emissive);
  m.emissiveMap.colorSpace = THREE.SRGBColorSpace;
  m.emissiveIntensity = 1;
  m.needsUpdate = true;

  const r = p.res;
  const thick = (r.carbon + r.water * 0.3 + r.plasma * 0.5 + (p.type === 'gas' ? 30 : 0)) / 60;
  const ac = new THREE.Color('#6fb0ff').lerp(new THREE.Color('#ffa060'), clamp((r.carbon * 0.5 + r.plasma) / (r.water + r.carbon * 0.5 + r.plasma + 1), 0, 1));
  if (r.crystal > 40) ac.lerp(new THREE.Color('#c08bff'), 0.4);
  o.atmo.material.uniforms.color.value.copy(ac);
  o.atmo.material.uniforms.strength.value = clamp(thick, 0.05, 1.3);

  // clouds need water vapour (or a gas giant's haze), and boil away when it's too hot
  o.cloudBase = p.type === 'gas' ? 0.15 : clamp((r.water * 0.6 + r.carbon * 0.3) / 70, 0, 0.75) * (T > 150 ? 0.3 : 1);
  o.clouds.material.color.set(r.plasma > 30 ? '#ffd0b0' : r.carbon > 60 ? '#e6d2b8' : '#ffffff');
  o.texChanged = true;
  return true;
}
