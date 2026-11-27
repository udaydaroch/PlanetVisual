// Geometry helpers for placing things on a planet's surface (in the planet mesh's local space).
import * as THREE from 'three';
import { TEX_H, TEX_W } from './texture.js';

/** Unit direction for a latitude/longitude. */
export function dirFromLatLon(lat, lon, out = new THREE.Vector3()) {
  const cl = Math.cos(lat);
  return out.set(cl * Math.cos(lon), Math.sin(lat), cl * Math.sin(lon));
}

/** Tangent frame (east, north) at a unit direction. */
export function tangentFrame(n, east = new THREE.Vector3(), north = new THREE.Vector3()) {
  east.set(-n.z, 0, n.x);
  if (east.lengthSq() < 1e-6) east.set(1, 0, 0);
  east.normalize();
  north.crossVectors(n, east).normalize();
  return { east, north };
}

/**
 * What lies under a unit direction on this planet's painted surface.
 * Uses the same UV mapping as THREE.SphereGeometry so it matches what you see.
 */
export function terrainAt(o, d) {
  if (!o.height || o.gas) return { h: 0.5, land: true, sea: false, lava: false };
  const theta = Math.acos(Math.max(-1, Math.min(1, d.y)));
  let phi = Math.atan2(d.z, -d.x);
  if (phi < 0) phi += Math.PI * 2;
  const px = Math.min(TEX_W - 1, Math.floor((phi / (Math.PI * 2)) * TEX_W));
  const py = Math.min(TEX_H - 1, Math.floor((theta / Math.PI) * TEX_H));
  const h = o.height[py * TEX_W + px];
  const lava = o.lava > 0 && h < o.lava;
  const sea = !lava && o.sea > 0 && h < o.sea;
  return { h, land: !sea && !lava, sea, lava };
}

const _m = new THREE.Matrix4(), _x = new THREE.Vector3(), _f = new THREE.Vector3(), _s = new THREE.Vector3();

/**
 * Builds a matrix that stands an object upright on the surface.
 * @param up    unit surface normal
 * @param fwd   unit tangent the object faces
 * @param pos   position
 * @param sx,sy,sz scale
 */
export function surfaceMatrix(up, fwd, pos, sx, sy = sx, sz = sx, out = _m) {
  _x.crossVectors(up, fwd).normalize();
  _f.crossVectors(_x, up).normalize();
  out.makeBasis(_x, up, _f);
  out.scale(_s.set(sx, sy, sz));
  out.setPosition(pos);
  return out;
}
