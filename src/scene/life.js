// Creatures on a planet's surface.
// Far away they render as coloured dots; up close each one becomes a little 3D body
// whose shape comes from its genome (walker, swimmer, flyer, burrower, plant, crystal, plasma).
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { spOn } from '../core/state.js';
import { rnd } from '../core/utils.js';
import { dotTex } from './scene.js';
import { dirFromLatLon, surfaceMatrix, tangentFrame, terrainAt } from './surface.js';

const MAX_DOTS = 700;
const MAX_PER_BODY = 320;

// ---- body plans ------------------------------------------------------------
function part(geo, { p = [0, 0, 0], s = [1, 1, 1], r = [0, 0, 0] } = {}) {
  let g = geo.index ? geo.toNonIndexed() : geo;
  g.deleteAttribute('uv');
  g.scale(...s); g.rotateX(r[0]); g.rotateY(r[1]); g.rotateZ(r[2]); g.translate(...p);
  return g;
}
const S = (r, w = 12, h = 8) => new THREE.SphereGeometry(r, w, h);
const CY = (a, b, h) => new THREE.CylinderGeometry(a, b, h, 6);
const CO = (r, h) => new THREE.ConeGeometry(r, h, 8);
const BX = (x, y, z) => new THREE.BoxGeometry(x, y, z);

// All bodies: origin on the ground, +Y up, +Z forward, roughly 1 unit tall/long.
const BODIES = {
  walker: mergeGeometries([
    part(S(0.5), { p: [0, 0.75, 0], s: [0.8, 0.6, 1.1] }),
    part(S(0.28), { p: [0, 1.0, 0.62] }),
    part(S(0.07, 6, 4), { p: [0.12, 1.08, 0.86] }), part(S(0.07, 6, 4), { p: [-0.12, 1.08, 0.86] }),
    ...[[0.28, 0.32], [-0.28, 0.32], [0.28, -0.32], [-0.28, -0.32]].map(([x, z]) => part(CY(0.07, 0.06, 0.55), { p: [x, 0.28, z] })),
    part(CO(0.09, 0.5), { p: [0, 0.8, -0.65], r: [-Math.PI / 2 - 0.4, 0, 0] }),
  ]),
  swimmer: mergeGeometries([
    part(S(0.5), { p: [0, 0.12, 0], s: [0.5, 0.38, 1.2] }),
    part(CO(0.32, 0.5), { p: [0, 0.12, -0.75], s: [0.25, 1, 1], r: [-Math.PI / 2, 0, 0] }),
    part(CO(0.15, 0.35), { p: [0, 0.38, 0], s: [0.2, 1, 1] }),
  ]),
  flyer: mergeGeometries([
    part(S(0.3), { s: [0.8, 0.7, 1.5] }),
    part(BX(2.2, 0.04, 0.5), { p: [0, 0.05, 0] }),
    part(CO(0.18, 0.4), { p: [0, 0, -0.55], s: [1, 0.3, 1], r: [-Math.PI / 2, 0, 0] }),
    part(S(0.16), { p: [0, 0.08, 0.45] }),
  ]),
  burrower: mergeGeometries([
    part(new THREE.SphereGeometry(0.6, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2), { s: [1, 0.7, 1.1] }),
    part(CO(0.08, 0.35), { p: [0.15, 0.48, 0.1] }), part(CO(0.08, 0.3), { p: [-0.18, 0.42, -0.1] }), part(CO(0.07, 0.3), { p: [0, 0.45, -0.3] }),
    part(S(0.12, 8, 6), { p: [0, 0.2, 0.62] }),
  ]),
  plant: mergeGeometries([
    part(CY(0.06, 0.1, 0.8), { p: [0, 0.4, 0] }),
    part(S(0.42, 10, 7), { p: [0, 1.0, 0], s: [1, 0.85, 1] }),
    part(S(0.28, 8, 6), { p: [0.25, 0.75, 0.1] }),
  ]),
  crystal: mergeGeometries([
    part(new THREE.OctahedronGeometry(0.5), { p: [0, 0.7, 0], s: [0.45, 1.4, 0.45] }),
    part(new THREE.OctahedronGeometry(0.3), { p: [0.3, 0.4, 0.1], s: [0.4, 1.2, 0.4], r: [0, 0, -0.5] }),
    part(new THREE.OctahedronGeometry(0.3), { p: [-0.25, 0.35, -0.1], s: [0.4, 1.1, 0.4], r: [0, 0, 0.6] }),
  ]),
  plasma: mergeGeometries([
    part(new THREE.IcosahedronGeometry(0.42, 1), { p: [0, 0.9, 0] }),
    part(new THREE.IcosahedronGeometry(0.16, 0), { p: [0.45, 1.2, 0] }),
    part(new THREE.IcosahedronGeometry(0.12, 0), { p: [-0.4, 0.7, 0.2] }),
  ]),
};
for (const g of Object.values(BODIES)) g.computeVertexNormals();

const MATS = {
  walker: new THREE.MeshStandardMaterial({ roughness: 0.6 }),
  swimmer: new THREE.MeshStandardMaterial({ roughness: 0.35, metalness: 0.1 }),
  flyer: new THREE.MeshStandardMaterial({ roughness: 0.6, side: THREE.DoubleSide }),
  burrower: new THREE.MeshStandardMaterial({ roughness: 0.8 }),
  plant: new THREE.MeshStandardMaterial({ roughness: 0.9 }),
  crystal: new THREE.MeshStandardMaterial({ roughness: 0.15, metalness: 0.4, emissive: 0x2a1048 }),
  plasma: new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false }),
};

export function bodyOf(g) {
  if (g.chem === 'plasma') return 'plasma';
  if (g.chem === 'crystal') return 'crystal';
  if (g.diet === 'photo') return 'plant';
  return { aquatic: 'swimmer', aerial: 'flyer', subterranean: 'burrower' }[g.habitat] || 'walker';
}

// ---- per-planet layer ------------------------------------------------------
export function createLifeLayer(o, p) {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(MAX_DOTS * 3), 3));
  geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(MAX_DOTS * 3), 3));
  geo.setDrawRange(0, 0);
  const dots = new THREE.Points(geo, new THREE.PointsMaterial({
    size: 0.05 * p.size + 0.09, map: dotTex, vertexColors: true, transparent: true, depthWrite: false,
  }));
  dots.frustumCulled = false;
  o.mesh.add(dots);

  const bodies = {};
  for (const [k, g] of Object.entries(BODIES)) {
    const im = new THREE.InstancedMesh(g, MATS[k], MAX_PER_BODY);
    im.userData.shared = true; // geometry & material are shared between planets
    im.count = 0;
    im.frustumCulled = false;
    im.setColorAt(0, new THREE.Color());
    im.visible = false;
    o.mesh.add(im);
    bodies[k] = im;
  }
  o.life = { dots, bodies, parts: [] };
}

function okAt(o, part, d) {
  if (o.gas || part.free) return true;
  const t = terrainAt(o, d);
  if (part.water) return o.sea > 0 ? t.sea : true;
  return part.lavaOk ? !t.sea : t.land;
}

const _d = new THREE.Vector3();
function spawn(o, s) {
  const g = s.g, body = bodyOf(g);
  const part = {
    sid: s.id, body, h: rnd(0, Math.PI * 2), phase: rnd(0, 10), lat: 0, lon: 0,
    sp: body === 'plant' || body === 'crystal' ? 0 : rnd(0.02, 0.1) * (body === 'flyer' ? 2.5 : body === 'burrower' ? 0.4 : 1),
    alt: body === 'flyer' ? 1.04 + rnd(0, 0.03) : body === 'plasma' ? 1.0 : 1.0,
    scale: 0.6 + g.size / 70 + rnd(-0.1, 0.1),
    free: body === 'flyer' || body === 'plasma',
    water: g.habitat === 'aquatic',
    lavaOk: g.chem === 'plasma' || g.chem === 'silicon',
  };
  for (let tries = 0; tries < 14; tries++) {
    part.lat = Math.asin(rnd(-0.95, 0.95));
    part.lon = rnd(0, Math.PI * 2);
    if (okAt(o, part, dirFromLatLon(part.lat, part.lon, _d))) break;
  }
  return part;
}

/** Re-allocates individuals to match each species' population (log-scaled). */
export function syncLife(p, o) {
  const L = o.life, sps = spOn(p);
  const want = new Map();
  let tot = 0;
  for (const s of sps) {
    const n = Math.round(Math.min(170, Math.log10(s.pop + 1) * 32));
    want.set(s.id, n); tot += n;
  }
  if (tot > MAX_DOTS) for (const [k, v] of want) want.set(k, Math.floor((v * MAX_DOTS) / tot));

  const have = new Map(), keep = [];
  const byId = Object.fromEntries(sps.map((s) => [s.id, s]));
  for (const pt of L.parts) {
    const s = byId[pt.sid];
    if (!s) continue;
    const c = have.get(pt.sid) || 0;
    if (c < (want.get(pt.sid) || 0)) {
      have.set(pt.sid, c + 1);
      pt.body = bodyOf(s.g);
      keep.push(pt);
    }
  }
  for (const s of sps) for (let i = (have.get(s.id) || 0); i < (want.get(s.id) || 0); i++) keep.push(spawn(o, s));

  // re-validate positions when the terrain was repainted (e.g. oceans rose)
  if (o.texChanged) {
    o.texChanged = false;
    for (let i = 0; i < keep.length; i++) {
      if (!okAt(o, keep[i], dirFromLatLon(keep[i].lat, keep[i].lon, _d))) {
        const s = byId[keep[i].sid];
        const fresh = spawn(o, s);
        Object.assign(keep[i], { lat: fresh.lat, lon: fresh.lon });
      }
    }
  }
  L.parts = keep;

  const col = L.dots.geometry.attributes.color, c = new THREE.Color();
  keep.forEach((pt, i) => { c.set(byId[pt.sid].g.color); col.setXYZ(i, c.r, c.g, c.b); pt.color = byId[pt.sid].g.color; });
  col.needsUpdate = true;
  L.dots.geometry.setDrawRange(0, keep.length);
}

// ---- per-frame -------------------------------------------------------------
const _n = new THREE.Vector3(), _e = new THREE.Vector3(), _no = new THREE.Vector3(), _fw = new THREE.Vector3(), _pos = new THREE.Vector3();
const _col = new THREE.Color(), _try = new THREE.Vector3();

/**
 * Moves creatures and renders them either as dots (far) or 3D bodies (near).
 * @param detail  true when the camera is close enough to see individual creatures
 */
export function updateLife(p, o, dt, time, detail) {
  const L = o.life, R = p.size, parts = L.parts;
  const pa = L.dots.geometry.attributes.position;
  const counts = {};
  for (const k in L.bodies) counts[k] = 0;

  for (let i = 0; i < parts.length; i++) {
    const q = parts[i];
    if (q.sp && dt) {
      q.h += rnd(-0.35, 0.35);
      const cl = Math.max(0.3, Math.cos(q.lat));
      const nlat = q.lat + Math.sin(q.h) * q.sp * dt;
      const nlon = q.lon + (Math.cos(q.h) * q.sp * dt) / cl;
      if (Math.abs(nlat) < 1.35 && okAt(o, q, dirFromLatLon(nlat, nlon, _try))) { q.lat = nlat; q.lon = nlon; }
      else q.h += Math.PI * rnd(0.6, 1.4);
    }
    dirFromLatLon(q.lat, q.lon, _n);

    if (!detail) {
      const r = R * (q.body === 'flyer' ? 1.05 : 1.012);
      pa.setXYZ(i, _n.x * r, _n.y * r, _n.z * r);
      continue;
    }

    const im = L.bodies[q.body];
    const idx = counts[q.body];
    if (idx >= MAX_PER_BODY) continue;
    counts[q.body]++;

    tangentFrame(_n, _e, _no);
    _fw.copy(_e).multiplyScalar(Math.cos(q.h)).addScaledVector(_no, Math.sin(q.h)).normalize();
    const s = R * 0.022 * q.scale;
    let lift = 0;
    if (q.body === 'walker') lift = Math.abs(Math.sin(time * 9 + q.phase)) * 0.12;
    else if (q.body === 'flyer') lift = Math.sin(time * 2 + q.phase) * 0.4;
    else if (q.body === 'swimmer') lift = -0.05 + Math.sin(time * 3 + q.phase) * 0.05;
    else if (q.body === 'plasma') lift = Math.sin(time * 1.5 + q.phase) * 0.3;
    _pos.copy(_n).multiplyScalar(R * q.alt + lift * s);
    im.setMatrixAt(idx, surfaceMatrix(_n, _fw, _pos, s));
    im.setColorAt(idx, _col.set(q.color || '#ffffff'));
  }

  L.dots.visible = !detail;
  if (!detail) { pa.needsUpdate = true; }
  for (const [k, im] of Object.entries(L.bodies)) {
    im.visible = detail && counts[k] > 0;
    im.count = detail ? counts[k] : 0;
    if (im.visible) { im.instanceMatrix.needsUpdate = true; im.instanceColor.needsUpdate = true; }
  }
}
