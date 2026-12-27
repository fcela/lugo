// Canvas-drawn sheets (used for windows, doors and shopfronts) and the table of building materials.
import * as THREE from 'three';
import { surface } from './assets.js';
let s = 11; const R = () => ((s = (s * 16807) % 2147483647) / 2147483647);
const mk = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c.getContext('2d', { willReadFrequently: true }); };
const tex = (ctx, srgb, rx = 1, ry = rx) => { const t = new THREE.CanvasTexture(ctx.canvas); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; t.repeat.set(rx, ry); if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t; };
const hex = (r, g, b) => `rgb(${r | 0},${g | 0},${b | 0})`;
let noise; const grain = (ctx, amt) => { // tiles one 256 px noise image over the canvas
  if (!noise) { noise = mk(256, 256); const d = noise.createImageData(256, 256); for (let i = 0; i < d.data.length; i += 4) { d.data[i] = d.data[i + 1] = d.data[i + 2] = Math.random() * 255; d.data[i + 3] = 255; } noise.putImageData(d, 0, 0); }
  ctx.save(); ctx.globalCompositeOperation = 'soft-light'; ctx.globalAlpha = Math.min(1, amt / 45); ctx.fillStyle = ctx.createPattern(noise.canvas, 'repeat'); ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height); ctx.restore(); };
const blotch = (ctx, n, a, col = '0,0,0') => { const { width: w, height: h } = ctx.canvas; for (let i = 0; i < n; i++) { const x = R() * w, y = R() * h, r = 20 + R() * w / 5; for (const [ox, oy] of [[0, 0], [w, 0], [-w, 0], [0, h], [0, -h]]) { const g = ctx.createRadialGradient(x + ox, y + oy, 0, x + ox, y + oy, r); g.addColorStop(0, `rgba(${col},${a * R()})`); g.addColorStop(1, `rgba(${col},0)`); ctx.fillStyle = g; ctx.fillRect(x + ox - r, y + oy - r, 2 * r, 2 * r); } } };
const half = c => { const h = mk(c.canvas.width >> 1, c.canvas.height >> 1); h.drawImage(c.canvas, 0, 0, h.canvas.width, h.canvas.height); return h; };
function normalMap(hc, k) {
  const { width: w, height: h } = hc.canvas, a = hc.getImageData(0, 0, w, h).data, o = mk(w, h), d = o.createImageData(w, h);
  const H = (x, y) => a[(((y + h) % h) * w + (x + w) % w) * 4] / 255;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const dx = (H(x - 1, y) - H(x + 1, y)) * k, dy = (H(x, y + 1) - H(x, y - 1)) * k, l = Math.hypot(dx, dy, 1), i = (y * w + x) * 4; d.data[i] = (dx / l * .5 + .5) * 255; d.data[i + 1] = (dy / l * .5 + .5) * 255; d.data[i + 2] = (1 / l * .5 + .5) * 255; d.data[i + 3] = 255; }
  o.putImageData(d, 0, 0); return o;
}
// A surface has colour, height (for normals), roughness and window-light canvases.
export class Surf {
  constructor(w, h, base, hgt = 128, rough = 235) { this.w = w; this.h = h; this.c = mk(w, h); this.H = mk(w, h); this.r = mk(w, h); this.e = mk(w, h); this.box(0, 0, w, h, base, hgt, rough); this.e.fillStyle = '#000'; this.e.fillRect(0, 0, w, h); }
  box(x, y, w, h, col, hgt, rough) { this.c.fillStyle = col; this.c.fillRect(x, y, w, h); if (hgt != null) { this.H.fillStyle = hex(hgt, hgt, hgt); this.H.fillRect(x, y, w, h); } if (rough != null) { this.r.fillStyle = hex(255, rough, 0); this.r.fillRect(x, y, w, h); } }
  glass(x, y, w, h, lit = .3) { this.box(x, y, w, h, '#26313a', 70, 25); const g = this.c.createLinearGradient(x, y, x + w * .4, y + h); g.addColorStop(0, '#5d6f7c'); g.addColorStop(1, '#1e272e'); this.c.fillStyle = g; this.c.fillRect(x, y, w, h); if (R() < .55) { this.c.fillStyle = 'rgba(225,220,205,.55)'; this.c.fillRect(x, y, w, h * (.2 + R() * .5)); } if (R() < lit) { this.e.fillStyle = R() < .5 ? '#ffc777' : '#ffdca8'; this.e.fillRect(x, y, w, h); } }
  window(x, y, w, h, frame = '#e9e6de') { this.box(x, y, w, h, frame, 95, 160); const m = (w - 15) / 2; this.glass(x + 5, y + 5, m, h - 10); this.glass(x + 10 + m, y + 5, m, h - 10); this.box(x, y + h * .3, w, 4, frame, 95); }
  stones(x, y, w, h, rh, avg, tone, spread, mortar) { this.box(x, y, w, h, mortar, 100, 250); for (let v = y; v < y + h - 1; v += rh) for (let u = x - R() * avg; u < x + w;) { const l = avg * (.6 + R() * .8), a = Math.max(u, x), b = Math.min(u + l, x + w), t = (R() - .5) * spread; if (b - a > 2) this.box(a + 1, v + 1, b - a - 2, rh - 2, hex(tone[0] + t, tone[1] + t, tone[2] + t * 1.1), 135 + R() * 60, 215 + R() * 35); u += l; } }
  done(o = {}) {
    if (o.blotch) blotch(this.c, 26, o.blotch); grain(this.c, o.grain ?? 14); grain(this.H, o.hgrain ?? 16);
    const m = new THREE.MeshStandardMaterial({ map: tex(this.c, true), normalMap: tex(normalMap(half(this.H), (o.bump ?? 2) * .8)), roughnessMap: tex(this.r), vertexColors: o.vertexColors ?? true, side: o.side ?? THREE.FrontSide, envMapIntensity: .8 });
    if (o.lit) { m.emissiveMap = tex(this.e, true); m.emissive = new THREE.Color(1, 1, 1); m.emissiveIntensity = 0; m.userData.lit = 1; }
    return m;
  }
}
// Units: metres covered by one UV unit in the geometry that uses each material.
export function makeMaterials() {
  const D = { side: THREE.DoubleSide };
  return { rubble: surface('rubble'), plaster: surface('plaster', { bump: .7 }), brick: surface('brick'), blank: surface('plain', { unit: 6, bump: .7 }), ashlar: surface('ashlar', { unit: 4, ...D }), wall: surface('wall', { unit: 5, bump: 1.5, ...D }), slate: surface('slate', { unit: 5, ...D }), clay: surface('clay', { unit: 5, ...D }), flat: surface('gravel', { unit: 8, tint: '#a6b2c8' }), ware: surface('plain', { unit: 6, tint: '#c9c9c5' }), sand: surface('gravel', { unit: 6, ...D }) };
}
