// Civilisations made visible: settlements that grow with each age, night-side city lights,
// satellites, and orbital rings for interstellar species.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { cityCount } from '../core/sim.js';
import { ideo, spOn } from '../core/state.js';
import { hashStr, rng } from '../core/utils.js';
import { dotTex } from './scene.js';
import { dirFromLatLon, surfaceMatrix, tangentFrame, terrainAt } from './surface.js';

const MAX = { bld: 2600, huts: 700, domes: 160, sats: 90, lights: 400 };

const boxGeo = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0);
const hutGeo = new THREE.ConeGeometry(0.5, 1, 6).translate(0, 0.5, 0);
const domeGeo = new THREE.SphereGeometry(0.5, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2);
const satGeo = mergeGeometries([
  new THREE.BoxGeometry(0.4, 0.4, 0.6),
  new THREE.BoxGeometry(2.2, 0.04, 0.5),
]);

const bldMat = new THREE.MeshStandardMaterial({ roughness: 0.55, metalness: 0.3, emissive: 0x15161f });
const hutMat = new THREE.MeshStandardMaterial({ roughness: 0.95 });
const domeMat = new THREE.MeshStandardMaterial({ roughness: 0.2, metalness: 0.5, emissive: 0x0c2a3a });
const satMat = new THREE.MeshStandardMaterial({ roughness: 0.3, metalness: 0.8, emissive: 0x202638 });

function instanced(geo, mat, n, parent) {
  const im = new THREE.InstancedMesh(geo, mat, n);
  im.userData.shared = true;
  im.count = 0;
  im.frustumCulled = false;
  im.setColorAt(0, new THREE.Color());
  parent.add(im);
  return im;
}

export function createCivLayer(o) {
  const lg = new THREE.BufferGeometry();
  lg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(MAX.lights * 3), 3));
  lg.setAttribute('color', new THREE.BufferAttribute(new Float32Array(MAX.lights * 3), 3));
  lg.setDrawRange(0, 0);
  const lights = new THREE.Points(lg, new THREE.PointsMaterial({
    size: 0.07 * o.mesh.geometry.parameters.radius + 0.16, map: dotTex, vertexColors: true,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  }));
  lights.frustumCulled = false;
  o.mesh.add(lights);

  const rings = new THREE.Group();
  o.group.add(rings);

  o.civ = {
    key: '',
    bld: instanced(boxGeo, bldMat, MAX.bld, o.mesh),
    huts: instanced(hutGeo, hutMat, MAX.huts, o.mesh),
    domes: instanced(domeGeo, domeMat, MAX.domes, o.mesh),
    sats: instanced(satGeo, satMat, MAX.sats, o.group),
    lights, rings, satList: [], capitals: [],
  };
}

export function disposeCivLayer(o) {
  for (const r of [...o.civ.rings.children]) { r.geometry.dispose(); r.material.dispose(); }
}

// ---- rebuild settlements when civilisations change -------------------------
const _n = new THREE.Vector3(), _e = new THREE.Vector3(), _no = new THREE.Vector3();
const _d = new THREE.Vector3(), _fw = new THREE.Vector3(), _pos = new THREE.Vector3(), _c = new THREE.Color();
const GRAY = new THREE.Color('#8a8f9c'), FIELD_A = new THREE.Color('#c9b35a'), FIELD_B = new THREE.Color('#5d9a45');

export function syncCiv(p, o) {
  const C = o.civ;
  const civs = spOn(p).filter((s) => s.stage >= 1);
  const key = civs.map((s) => `${s.id}:${s.stage}:${cityCount(s)}:${s.ideology}`).join('|') + '#' + o.texKey;
  if (key === C.key) return;
  C.key = key;

  const R = p.size;
  const cnt = { bld: 0, huts: 0, domes: 0, lights: 0 };
  const lp = C.lights.geometry.attributes.position, lc = C.lights.geometry.attributes.color;
  C.capitals = [];
  C.satList = [];
  for (const r of [...C.rings.children]) { C.rings.remove(r); r.geometry.dispose(); r.material.dispose(); }

  /** Places one structure at a tangent-plane offset (dx, dz) from the city centre. */
  const put = (kind, dx, dz, w, h, d, yaw, color, sink = 0.002) => {
    const im = C[kind];
    if (cnt[kind] >= MAX[kind]) return;
    _d.copy(_n).multiplyScalar(R).addScaledVector(_e, dx).addScaledVector(_no, dz).normalize();
    tangentFrame(_d, _fw, _pos); // reuse vectors: _fw=east, _pos=north
    const east = _fw.clone(), north = _pos.clone();
    const fwd = east.multiplyScalar(Math.cos(yaw)).addScaledVector(north, Math.sin(yaw)).normalize();
    const at = _d.clone().multiplyScalar(R * (1 - sink));
    im.setMatrixAt(cnt[kind], surfaceMatrix(_d, fwd, at, w, h, d));
    im.setColorAt(cnt[kind], color);
    cnt[kind]++;
  };
  const light = (dx, dz, color) => {
    if (cnt.lights >= MAX.lights) return;
    _d.copy(_n).multiplyScalar(R).addScaledVector(_e, dx).addScaledVector(_no, dz).normalize().multiplyScalar(R * 1.006);
    lp.setXYZ(cnt.lights, _d.x, _d.y, _d.z);
    lc.setXYZ(cnt.lights, color.r, color.g, color.b);
    cnt.lights++;
  };

  for (const s of civs) {
    const r = rng(hashStr(s.id));
    const I = ideo(s.ideology);
    const base = new THREE.Color(s.g.color).lerp(GRAY, 0.45);
    if (I) base.lerp(new THREE.Color(I.color), 0.2);
    const glow = new THREE.Color(s.g.color).lerp(new THREE.Color('#ffe9a8'), 0.55);
    const aquatic = s.g.habitat === 'aquatic';
    const n = cityCount(s), st = s.stage;

    for (let c = 0; c < n; c++) {
      // find a spot: land for most, open water for aquatic civs
      let lat = 0, lon = 0;
      for (let t = 0; t < 20; t++) {
        lat = Math.asin(r() * 1.6 - 0.8);
        lon = r() * Math.PI * 2;
        const ter = terrainAt(o, dirFromLatLon(lat, lon, _n));
        if (o.gas || (aquatic ? ter.sea || o.sea < 0 : ter.land)) break;
      }
      dirFromLatLon(lat, lon, _n);
      tangentFrame(_n, _e, _no);
      const cap = c === 0;
      const rad = R * (0.03 + 0.01 * st) * (cap ? 1.4 : 1);
      const u = R * 0.01; // base building unit
      const off = () => { const a = r() * Math.PI * 2, d = Math.sqrt(r()) * rad; return [Math.cos(a) * d, Math.sin(a) * d]; };
      const mul = cap ? 1.5 : 1;

      if (st <= 2) {
        // villages: huts, and farm fields from the Agrarian age
        const huts = Math.round((st === 1 ? 6 : 9) * mul);
        for (let i = 0; i < huts; i++) { const [x, z] = off(); put('huts', x * 0.6, z * 0.6, u * 1.1, u * 1.2, u * 1.1, r() * 6, _c.copy(base).lerp(new THREE.Color('#8a6a48'), 0.5)); }
        if (st === 2) for (let i = 0; i < 6 * mul; i++) { const [x, z] = off(); put('bld', x * 1.6, z * 1.6, u * (2 + r() * 2), u * 0.08, u * (2 + r() * 2), r() * 6, _c.copy(r() < 0.5 ? FIELD_A : FIELD_B), 0); }
      } else {
        // cities: factories → towers → megastructures
        const count = Math.round([0, 0, 0, 12, 16, 22, 28][st] * mul);
        for (let i = 0; i < count; i++) {
          const [x, z] = off();
          const centre = 1 - Math.hypot(x, z) / (rad + 1e-6);
          const tall = [0, 0, 0, 1.4, 2.6, 4.5, 7][st] * (0.4 + centre * 1.2) * (0.5 + r());
          const w = u * (0.8 + r() * 0.9);
          _c.copy(base).multiplyScalar(0.75 + r() * 0.5);
          put('bld', x, z, w, u * Math.max(0.6, tall), w, r() * 6, _c);
        }
        if (st === 3) for (let i = 0; i < 3 * mul; i++) { const [x, z] = off(); put('bld', x, z, u * 0.25, u * 3, u * 0.25, 0, _c.set('#3b3b42')); } // chimneys
        if (st >= 4) { const [x, z] = off(); put('domes', x, z, u * 3, u * 2, u * 3, 0, _c.set(I ? I.color : '#7fd0ff').lerp(GRAY, 0.3)); } // reactor
        if (st >= 5 && cap) put('domes', rad * 0.9, 0, u * 4, u * 0.5, u * 4, 0, _c.set('#d8dde8')); // launch pad
      }
      for (let i = 0; i < 2 + st * 2 * mul; i++) { const [x, z] = off(); light(x, z, glow); }
      if (cap) C.capitals.push({ sid: s.id, pos: _n.clone().multiplyScalar(R * 1.02), n: _n.clone(), name: s.capital || s.name });
    }

    // orbit: satellites from the Spacefaring age, a ring habitat when Interstellar
    if (st >= 5) {
      const nSat = 4 + (st - 5) * 6;
      for (let i = 0; i < nSat; i++) {
        C.satList.push({ r: R * (1.25 + r() * 0.5), inc: (r() - 0.5) * 2.2, node: r() * Math.PI * 2, ph: r() * Math.PI * 2, sp: 0.4 + r() * 0.5, color: base.clone().lerp(new THREE.Color('#ffffff'), 0.4) });
      }
    }
    if (st >= 6) {
      const tor = new THREE.Mesh(
        new THREE.TorusGeometry(R * 1.65, R * 0.012, 8, 160),
        new THREE.MeshStandardMaterial({ color: I ? I.color : s.g.color, emissive: I ? I.color : s.g.color, emissiveIntensity: 0.35, metalness: 0.6, roughness: 0.3 }),
      );
      tor.rotation.set(Math.PI / 2 + (r() - 0.5) * 0.6, 0, (r() - 0.5) * 0.6);
      C.rings.add(tor);
    }
  }

  for (const k of ['bld', 'huts', 'domes']) {
    C[k].count = cnt[k];
    C[k].instanceMatrix.needsUpdate = true;
    if (C[k].instanceColor) C[k].instanceColor.needsUpdate = true;
  }
  lp.needsUpdate = true; lc.needsUpdate = true;
  C.lights.geometry.setDrawRange(0, cnt.lights);
}

// ---- per-frame -------------------------------------------------------------
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _sv = new THREE.Vector3(), _sp = new THREE.Vector3();
export function updateCiv(p, o, time, detail, near) {
  const C = o.civ;
  C.bld.visible = C.huts.visible = C.domes.visible = detail;
  C.lights.visible = !near; // night-side glow reads well from orbit but swamps buildings up close
  const sats = C.satList;
  for (let i = 0; i < sats.length && i < MAX.sats; i++) {
    const s = sats[i], a = s.ph + time * s.sp;
    const x = Math.cos(a) * s.r, y = Math.sin(a) * s.r * Math.sin(s.inc), z = Math.sin(a) * s.r * Math.cos(s.inc);
    _sp.set(x * Math.cos(s.node) + z * Math.sin(s.node), y, -x * Math.sin(s.node) + z * Math.cos(s.node));
    _q.setFromAxisAngle(_sv.set(0, 1, 0), -a);
    _m.compose(_sp, _q, _sv.setScalar(p.size * 0.02));
    C.sats.setMatrixAt(i, _m);
    C.sats.setColorAt(i, s.color);
  }
  C.sats.count = Math.min(sats.length, MAX.sats);
  C.sats.instanceMatrix.needsUpdate = true;
  if (C.sats.instanceColor) C.sats.instanceColor.needsUpdate = true;
  for (const r of C.rings.children) r.rotation.z += 0.0008;
}
