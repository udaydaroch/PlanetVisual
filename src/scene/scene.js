// Renderer, camera, controls, lights, starfield and the central star.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { star } from '../core/sim.js';
import { rnd } from '../core/utils.js';

export const canvas = document.getElementById('c');
export const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;

export const scene = new THREE.Scene();
export const camera = new THREE.PerspectiveCamera(50, innerWidth / innerHeight, 0.02, 5000);
camera.position.set(0, 95, 165);

export const controls = new OrbitControls(camera, canvas);
controls.enableDamping = true;
controls.dampingFactor = 0.08;
controls.minDistance = 4;
controls.maxDistance = 600;

scene.add(new THREE.AmbientLight(0x404a70, 0.55));
export const sunLight = new THREE.PointLight(0xffffff, 3.2, 0, 0);
scene.add(sunLight);

addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
});

// ---- sprite textures -------------------------------------------------------
function radialTex(stops) {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const x = c.getContext('2d');
  const gr = x.createRadialGradient(64, 64, 0, 64, 64, 64);
  stops.forEach(([o, col]) => gr.addColorStop(o, col));
  x.fillStyle = gr;
  x.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
export const dotTex = radialTex([[0, 'rgba(255,255,255,1)'], [0.35, 'rgba(255,255,255,.9)'], [1, 'rgba(255,255,255,0)']]);
export const glowTex = radialTex([[0, 'rgba(255,255,255,1)'], [0.15, 'rgba(255,255,255,.55)'], [0.4, 'rgba(255,255,255,.12)'], [1, 'rgba(255,255,255,0)']]);

// ---- starfield -------------------------------------------------------------
{
  const n = 4000, pos = new Float32Array(n * 3), col = new Float32Array(n * 3);
  const v = new THREE.Vector3(), c = new THREE.Color();
  for (let i = 0; i < n; i++) {
    v.randomDirection().multiplyScalar(rnd(900, 2000));
    pos.set([v.x, v.y, v.z], i * 3);
    c.setHSL(rnd(0.55, 0.7), rnd(0, 0.5), rnd(0.6, 1));
    col.set([c.r, c.g, c.b], i * 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  scene.add(new THREE.Points(g, new THREE.PointsMaterial({ size: 1.6, vertexColors: true, sizeAttenuation: false, transparent: true, opacity: 0.85 })));
}

// ---- star ------------------------------------------------------------------
export const starMesh = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 32), new THREE.MeshBasicMaterial({ color: 0xffffff }));
starMesh.userData.kind = 'star';
scene.add(starMesh);
const starGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
scene.add(starGlow);

export function applyStar() {
  const st = star();
  const c = new THREE.Color(st.color);
  starMesh.material.color.copy(c).multiplyScalar(1.2);
  starMesh.scale.setScalar(st.size);
  starGlow.material.color.copy(c);
  starGlow.scale.setScalar(st.size * 9);
  sunLight.color.copy(c).lerp(new THREE.Color(1, 1, 1), 0.5);
  sunLight.intensity = 2.4 + st.lum * 0.4;
}

// ---- selection ring --------------------------------------------------------
export const selRing = new THREE.Mesh(
  new THREE.RingGeometry(1.32, 1.4, 64),
  new THREE.MeshBasicMaterial({ color: 0x9fb4ff, transparent: true, opacity: 0.8, side: THREE.DoubleSide, depthWrite: false }),
);
selRing.visible = false;
scene.add(selRing);
