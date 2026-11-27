// Procedural planet surfaces, emissive (lava/crystal glow) maps and cloud layers.
import { fbm, hash3 } from '../core/noise.js';
import { clamp, mix } from '../core/utils.js';

export const TEX_W = 256;
export const TEX_H = 128;

/**
 * Paints a planet from its composition and temperature.
 * Returns the colour canvas, the emissive canvas and a height field (TEX_W×TEX_H)
 * plus sea/lava levels so creatures and cities can tell land from water.
 */
export function paintSurface(p, T) {
  const W = TEX_W, H = TEX_H;
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const ev = document.createElement('canvas'); ev.width = W; ev.height = H;
  const ctx = cv.getContext('2d'), ectx = ev.getContext('2d');
  const img = ctx.createImageData(W, H), eimg = ectx.createImageData(W, H);
  const height = new Float32Array(W * H);

  const r = p.res, s = p.seed % 1000;
  const sea = r.water > 2 && T < 110 ? 0.15 + 0.7 * Math.min(0.95, r.water / 100) : -1;
  const frozenSea = T < -25;
  const lava = T > 250 || r.plasma > 30 ? 0.25 + Math.min(0.35, r.plasma / 150) : -1;
  const iceCap = clamp(r.ice / 110 + (T < -10 ? (-10 - T) / 120 : 0) - (T > 35 ? (T - 35) / 80 : 0), 0, 1);
  const veg = clamp(p.biomass / 80, 0, 1) * (T > -30 && T < 70 ? 1 : 0.2);

  // rock tint is a weighted blend of the crust's minerals
  const wts = [[[110, 106, 100], 12], [[140, 70, 48], r.iron], [[165, 150, 122], r.silicon], [[70, 58, 50], r.carbon * 0.6], [[125, 90, 170], r.crystal * 0.6], [[170, 140, 60], r.gold * 0.5]];
  const rock = blend(wts);

  let g1 = [216, 199, 160], g2 = [150, 110, 80];
  if (p.type === 'gas') {
    g1 = blend([[[224, 136, 74], r.plasma], [[176, 138, 94], r.carbon], [[169, 216, 230], r.ice], [[111, 163, 216], r.water], [[216, 199, 160], 8]]);
    g2 = mix(g1, [90, 60, 50], 0.45);
  }

  for (let y = 0; y < H; y++) {
    const lat = (y / H - 0.5) * Math.PI, cl = Math.cos(lat), sl = Math.sin(lat);
    for (let x = 0; x < W; x++) {
      const lon = (x / W) * Math.PI * 2;
      const nx = cl * Math.cos(lon), ny = sl, nz = cl * Math.sin(lon);
      const i = (y * W + x) * 4;
      let col, em = [0, 0, 0], h = 0.5;

      if (p.type === 'gas') {
        const n = fbm(nx * 2 + s, ny * 2, nz * 2, s, 4);
        const band = Math.sin(lat * 10 + n * 7);
        col = mix(g1, g2, (band + 1) / 2);
        const d = fbm(nx * 6, ny * 6, nz * 6, s + 7, 3);
        col = col.map((v) => v * (0.82 + 0.36 * d));
        // great storm
        const sd = Math.hypot(lat + 0.35, ((lon - 2 + Math.PI * 3) % (Math.PI * 2)) - Math.PI) ;
        if (sd < 0.28) col = mix(col, [200, 90, 60], (1 - sd / 0.28) * 0.6);
        if (r.plasma > 25 && fbm(nx * 3 + 9, ny * 8, nz * 3, s + 3, 3) > 0.68) { col = mix(col, [255, 150, 70], 0.5); em = [90, 40, 10]; }
      } else {
        h = clamp((fbm(nx * 1.7 + s, ny * 1.7, nz * 1.7, s, 5) - 0.5) * 2.3 + 0.5, 0, 1);
        const d = fbm(nx * 7, ny * 7, nz * 7, s + 5, 3);
        if (lava > 0 && h < lava) {
          const k = (lava - h) / lava;
          col = mix([90, 25, 10], [255, 120, 30], clamp(k * 1.5 + d * 0.4, 0, 1));
          em = col.map((v) => v * 0.9);
        } else if (sea > 0 && h < sea) {
          const k = h / sea;
          col = frozenSea ? mix([170, 200, 225], [225, 240, 250], k) : mix([12, 40, 95], [40, 120, 180], k * k);
          if (!frozenSea && k > 0.93) col = mix(col, [90, 170, 200], (k - 0.93) * 10); // shallows
        } else {
          col = rock.map((v) => v * (0.75 + 0.5 * d));
          const hi = sea > 0 ? (h - sea) / (1 - sea) : h;
          if (veg > 0) col = mix(col, [48, 110, 52], clamp(veg * 1.6 - hi * 1.2 + (d - 0.5) * 0.6, 0, 1) * 0.9);
          if (r.water < 10 && T > 20) col = mix(col, [200, 165, 110], 0.35);
          if (r.crystal > 10 && d > 0.72 - r.crystal / 350) { col = mix(col, [200, 150, 255], 0.7); em = [50, 25, 80]; }
          if (r.gold > 15 && d > 0.82 - r.gold / 400) col = mix(col, [255, 215, 90], 0.6);
          if (hi > 0.75) col = mix(col, [235, 235, 240], clamp((hi - 0.75) * 4 * (T < 40 ? 1 : 0.2), 0, 1));
        }
        const pole = Math.abs(lat) / (Math.PI / 2) + (d - 0.5) * 0.15;
        if (iceCap > 0 && pole > 1 - iceCap * 0.85) col = mix(col, [235, 245, 252], 0.92);
      }

      height[y * W + x] = h;
      img.data[i] = col[0]; img.data[i + 1] = col[1]; img.data[i + 2] = col[2]; img.data[i + 3] = 255;
      eimg.data[i] = em[0]; eimg.data[i + 1] = em[1]; eimg.data[i + 2] = em[2]; eimg.data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  ectx.putImageData(eimg, 0, 0);
  return { color: cv, emissive: ev, height, sea: p.type === 'gas' ? -1 : sea, lava: p.type === 'gas' ? -1 : lava, gas: p.type === 'gas' };
}

/** White, alpha-mapped cloud cover. */
export function paintClouds(seed) {
  const W = 256, H = 128, c = document.createElement('canvas');
  c.width = W; c.height = H;
  const x = c.getContext('2d'), img = x.createImageData(W, H), s = (seed % 997) + 11;
  for (let y = 0; y < H; y++) {
    const lat = (y / H - 0.5) * Math.PI, cl = Math.cos(lat);
    for (let i = 0; i < W; i++) {
      const lon = (i / W) * Math.PI * 2;
      const n = fbm(cl * Math.cos(lon) * 2.4 + s, Math.sin(lat) * 4, cl * Math.sin(lon) * 2.4, s, 5);
      const a = clamp((n - 0.5) * 3.2, 0, 1);
      const k = (y * W + i) * 4;
      img.data[k] = img.data[k + 1] = img.data[k + 2] = 255;
      img.data[k + 3] = a * 235;
    }
  }
  x.putImageData(img, 0, 0);
  return c;
}

/** Banded ring strip for ringed worlds. */
export function paintRings(seed) {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 4;
  const x = c.getContext('2d');
  for (let i = 0; i < 256; i++) {
    const a = (Math.sin(i * 0.4) * 0.3 + 0.5) * (hash3(i, 1, 2, seed) * 0.6 + 0.4);
    x.fillStyle = `rgba(220,200,170,${a})`;
    x.fillRect(i, 0, 1, 4);
  }
  return c;
}

function blend(weighted) {
  let tw = 0, a = [0, 0, 0];
  for (const [c, w] of weighted) { tw += w; a = [a[0] + c[0] * w, a[1] + c[1] * w, a[2] + c[2] * w]; }
  return a.map((v) => v / tw);
}
