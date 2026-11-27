// Small, dependency-free helpers.

export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const uid = () => Math.random().toString(36).slice(2, 9);
export const rnd = (a, b) => a + Math.random() * (b - a);
export const pick = (a) => a[Math.floor(Math.random() * a.length)];
export const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ESC[c]);

export function fmtPop(n) {
  if (n >= 1e9) return (n / 1e9).toFixed(2) + 'B';
  if (n >= 1e6) return (n / 1e6).toFixed(2) + 'M';
  if (n >= 1e3) return (n / 1e3).toFixed(1) + 'k';
  return Math.round(n) + '';
}

/** FNV-1a string hash → uint32. */
export function hashStr(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}

/** Seeded PRNG (mulberry32). Returns () => [0,1). */
export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function hslHex(h, s, l) {
  const f = (n) => {
    const k = (n + h * 12) % 12;
    const a = s * Math.min(l, 1 - l);
    const c = l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1));
    return Math.round(c * 255).toString(16).padStart(2, '0');
  };
  return '#' + f(0) + f(8) + f(4);
}
export const randColor = () => hslHex(Math.random(), 0.75, 0.62);

const SYL = ['ka','zor','vel','thi','mu','ra','ix','on','dra','ve','lu','qua','sen','tor','yl','ae','ny','gor','shi','ul','em','bar','ki','os','pha','rin','tel','xa'];
export function genName(n) {
  n = n || 2 + Math.floor(Math.random() * 2);
  let s = '';
  for (let i = 0; i < n; i++) s += pick(SYL);
  return s[0].toUpperCase() + s.slice(1);
}
export function mutateName(n) {
  const words = n.replace(/^(Neo|Proto)/, '').split(' ');
  const base = words[words.length - 1] || n;
  if (Math.random() < 0.5) return base.slice(0, Math.max(3, base.length - 2)) + pick(SYL);
  const pre = pick(['Neo', 'Proto', 'Greater ', 'Lesser ', 'Deep ', 'Pale ', 'Swift ', 'Crowned ']);
  return pre + base.toLowerCase().replace(/^./, (c) => c.toUpperCase());
}
export const cityName = () => genName(2) + pick([' Prime', 'holm', 'gard', ' Hollow', ' Spire', 'heim', ' Reach', 'polis']);
