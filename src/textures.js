// Procedural facade and ground textures, drawn once at start-up on canvases.
import * as THREE from 'three';
let s = 11; const R = () => ((s = (s * 16807) % 2147483647) / 2147483647);
const mk = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c.getContext('2d', { willReadFrequently: true }); };
const tex = (ctx, srgb, rx = 1, ry = rx) => { const t = new THREE.CanvasTexture(ctx.canvas); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; t.repeat.set(rx, ry); if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t; };
const hex = (r, g, b) => `rgb(${r | 0},${g | 0},${b | 0})`;
const grain = (ctx, amt) => { const { width: w, height: h } = ctx.canvas, d = ctx.getImageData(0, 0, w, h), a = d.data; for (let i = 0; i < a.length; i += 4) { const n = (Math.random() - .5) * amt; a[i] += n; a[i + 1] += n; a[i + 2] += n; } ctx.putImageData(d, 0, 0); };
const blotch = (ctx, n, a, col = '0,0,0') => { const { width: w, height: h } = ctx.canvas; for (let i = 0; i < n; i++) { const x = R() * w, y = R() * h, r = 20 + R() * w / 5; for (const [ox, oy] of [[0, 0], [w, 0], [-w, 0], [0, h], [0, -h]]) { const g = ctx.createRadialGradient(x + ox, y + oy, 0, x + ox, y + oy, r); g.addColorStop(0, `rgba(${col},${a * R()})`); g.addColorStop(1, `rgba(${col},0)`); ctx.fillStyle = g; ctx.fillRect(x + ox - r, y + oy - r, 2 * r, 2 * r); } } };
function normalMap(hc, k) {
  const { width: w, height: h } = hc.canvas, a = hc.getImageData(0, 0, w, h).data, o = mk(w, h), d = o.createImageData(w, h);
  const H = (x, y) => a[(((y + h) % h) * w + (x + w) % w) * 4] / 255;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const dx = (H(x - 1, y) - H(x + 1, y)) * k, dy = (H(x, y + 1) - H(x, y - 1)) * k, l = Math.hypot(dx, dy, 1), i = (y * w + x) * 4; d.data[i] = (dx / l * .5 + .5) * 255; d.data[i + 1] = (dy / l * .5 + .5) * 255; d.data[i + 2] = (1 / l * .5 + .5) * 255; d.data[i + 3] = 255; }
  o.putImageData(d, 0, 0); return o;
}
// A surface has colour, height (for normals), roughness and window-light canvases.
class Surf {
  constructor(w, h, base, hgt = 128, rough = 235) { this.w = w; this.h = h; this.c = mk(w, h); this.H = mk(w, h); this.r = mk(w, h); this.e = mk(w, h); this.box(0, 0, w, h, base, hgt, rough); this.e.fillStyle = '#000'; this.e.fillRect(0, 0, w, h); }
  box(x, y, w, h, col, hgt, rough) { this.c.fillStyle = col; this.c.fillRect(x, y, w, h); if (hgt != null) { this.H.fillStyle = hex(hgt, hgt, hgt); this.H.fillRect(x, y, w, h); } if (rough != null) { this.r.fillStyle = hex(255, rough, 0); this.r.fillRect(x, y, w, h); } }
  glass(x, y, w, h, lit = .3) { this.box(x, y, w, h, '#26313a', 70, 25); const g = this.c.createLinearGradient(x, y, x + w * .4, y + h); g.addColorStop(0, '#5d6f7c'); g.addColorStop(1, '#1e272e'); this.c.fillStyle = g; this.c.fillRect(x, y, w, h); if (R() < .55) { this.c.fillStyle = 'rgba(225,220,205,.55)'; this.c.fillRect(x, y, w, h * (.2 + R() * .5)); } if (R() < lit) { this.e.fillStyle = R() < .5 ? '#ffc777' : '#ffdca8'; this.e.fillRect(x, y, w, h); } }
  window(x, y, w, h, frame = '#e9e6de') { this.box(x, y, w, h, frame, 95, 160); const m = (w - 15) / 2; this.glass(x + 5, y + 5, m, h - 10); this.glass(x + 10 + m, y + 5, m, h - 10); this.box(x, y + h * .3, w, 4, frame, 95); }
  stones(x, y, w, h, rh, avg, tone, spread, mortar) { this.box(x, y, w, h, mortar, 100, 250); for (let v = y; v < y + h - 1; v += rh) for (let u = x - R() * avg; u < x + w;) { const l = avg * (.6 + R() * .8), a = Math.max(u, x), b = Math.min(u + l, x + w), t = (R() - .5) * spread; if (b - a > 2) this.box(a + 1, v + 1, b - a - 2, rh - 2, hex(tone[0] + t, tone[1] + t, tone[2] + t * 1.1), 135 + R() * 60, 215 + R() * 35); u += l; } }
  done(o = {}) {
    if (o.blotch) blotch(this.c, 26, o.blotch); grain(this.c, o.grain ?? 14); grain(this.H, o.hgrain ?? 16);
    const m = new THREE.MeshStandardMaterial({ map: tex(this.c, true), normalMap: tex(normalMap(this.H, o.bump ?? 2)), roughnessMap: tex(this.r), vertexColors: true, side: o.side ?? THREE.FrontSide, envMapIntensity: .8 });
    if (o.lit) { m.emissiveMap = tex(this.e, true); m.emissive = new THREE.Color(1, 1, 1); m.emissiveIntensity = 0; m.userData.lit = 1; }
    return m;
  }
}
const GRAN = [158, 153, 144];
// Facade sheets hold 4 bays x 2 floors (12 m x 6.2 m).
function facade(kind) {
  const W = 1024, H = 512, bw = 256, fh = 256;
  const f = kind === 'stone' ? new Surf(W, H, '#999') : new Surf(W, H, kind === 'brick' ? '#a0583f' : '#efece4');
  if (kind === 'stone') f.stones(0, 0, W, H, 32, 80, GRAN, 34, '#7d786f');
  if (kind === 'brick') f.stones(0, 0, W, H, 8, 22, [158, 88, 64], 34, '#b8a898');
  for (let j = 0; j < 2; j++) for (let i = 0; i < 4; i++) {
    const x = i * bw, y = j * fh;
    if (kind === 'gallery') { // glazed white timber gallery
      f.box(x, y + 18, bw, fh - 22, '#f4f2ec', 190, 150);
      for (let k = 0; k < 4; k++) { for (let q = 0; q < 3; q++) f.glass(x + 8 + k * 62, y + 30 + q * 48, 54, 42, .22); f.box(x + 10 + k * 62, y + 182, 50, 56, '#e2dfd6', 165); }
      f.box(x, y + 4, bw, 14, '#dcd8ce', 225);
    } else if (kind === 'modern' || kind === 'brick') {
      if (i % 2) { f.box(x + 28, y + 40, 200, 196, '#d9d6cf', 80); f.glass(x + 36, y + 46, 90, 186); f.glass(x + 132, y + 46, 88, 186); f.box(x + 14, y + 150, 228, 8, '#3b3f42', 235, 120); for (let k = 0; k < 19; k++) f.box(x + 16 + k * 12, y + 158, 3, 74, '#3b3f42', 225, 120); f.box(x + 8, y + 232, 240, 14, '#c9c5bc', 240); }
      else { f.box(x + 58, y + 58, 140, 134, '#cfcbc2', 150); f.window(x + 66, y + 64, 124, 120, '#d8d8d6'); }
      f.box(x, y + 250, bw, 6, kind === 'brick' ? '#cbbfae' : '#d5d1c8', 170);
    } else { // tall window or balcony door with granite surround
      const door = (i + j) % 2 === 0, wy = door ? 44 : 60, wh = door ? 188 : 128;
      f.stones(x + 62, y + wy - 18, 132, wh + 30, 30, 70, [165, 160, 150], 20, '#8a857b');
      f.window(x + 80, y + wy, 96, wh, kind === 'stone' ? '#ece8dd' : ['#ece8dd', '#5d3f2c', '#e9e6de', '#2f4a3c'][i]);
      if (door) { f.box(x + 44, y + 234, 168, 12, '#a29d93', 240); for (let k = 0; k < 16; k++) f.box(x + 48 + k * 10.4, y + 154, 3, 80, '#24272a', 215, 110); f.box(x + 44, y + 150, 168, 6, '#24272a', 230, 110); }
    }
  }
  return f.done({ lit: 1, blotch: kind === 'stone' ? .16 : .07 });
}
// Ground-floor sheets hold 8 bays (24 m) of one 3.4 m floor.
const SIGNS = ['PANADERÍA', 'LIBRARÍA', 'CAFÉ BAR', 'FARMACIA', 'FROITARÍA', 'TABERNA', 'ZAPATARÍA', 'FERRAXARÍA'];
function ground(shop) {
  const W = 2048, H = 256, f = new Surf(W, H, '#b5b0a6'); f.stones(0, 0, W, H, 32, 90, [166, 161, 152], 24, '#8a857b');
  const cols = ['#5a2f22', '#1f3d4a', '#2e2a28', '#1c6b3f', '#35582f', '#6a1f22', '#3a3550', '#444a4e'];
  for (let i = 0; i < 8; i++) {
    const x = i * 256;
    if (shop) {
      f.box(x + 14, 30, 228, 44, cols[i], 200, 150); f.c.fillStyle = '#f3ead6'; f.c.font = '600 28px Georgia, serif'; f.c.textAlign = 'center'; f.c.textBaseline = 'middle'; f.c.fillText(SIGNS[i], x + 128, 53, 210);
      f.box(x + 14, 74, 228, 182, cols[i], 120, 150); f.glass(x + 24, 84, 132, 132, 1); f.glass(x + 168, 84, 64, 166, 1);
      for (let k = 0; k < 7; k++) { f.c.fillStyle = `hsl(${R() * 360},35%,${35 + R() * 30}%)`; const h = 14 + R() * 36; f.c.fillRect(x + 30 + k * 18, 214 - h, 13, h); }
    } else if (i % 4 === 0) { f.box(x + 66, 40, 124, 216, ['#4b2f20', '#2f4a3c'][i >> 2], 90, 150); for (let k = 0; k < 2; k++) for (let q = 0; q < 3; q++) f.box(x + 76 + k * 56, 54 + q * 66, 48, 54, ['#5c3b29', '#3a5a4a'][i >> 2], 120, 150); }
    else if (i === 3) { f.box(x + 24, 50, 208, 206, '#8d8f8d', 90, 130); for (let k = 0; k < 14; k++) f.box(x + 24, 52 + k * 15, 208, 3, '#747674', 60); }
    else { f.box(x + 70, 62, 116, 124, '#a9a498', 160); f.window(x + 80, 70, 96, 108); for (let k = 0; k < 7; k++) f.box(x + 84 + k * 14, 70, 3, 108, '#24272a', 180, 110); }
  }
  return f.done({ lit: 1, blotch: .1 });
}
export function makeMaterials() {
  const m = {};
  for (const k of ['stone', 'render', 'gallery', 'modern', 'brick']) m[k] = facade(k);
  m.ground = ground(false); m.shop = ground(true);
  let f = new Surf(512, 512, '#efece4'); for (let i = 0; i < 260; i++) { f.c.fillStyle = `rgba(70,66,56,${R() * .02})`; f.c.fillRect(R() * 512, 0, 1 + R() * 14, 512); } m.blank = f.done({ blotch: .035, grain: 18 });
  f = new Surf(512, 512, '#999'); f.stones(0, 0, 512, 512, 43, 110, GRAN, 26, '#837e74'); m.ashlar = f.done({ blotch: .16, side: THREE.DoubleSide });
  f = new Surf(1024, 1024, '#777'); f.stones(0, 0, 1024, 1024, 13, 52, [139, 116, 90], 56, '#5f5140'); blotch(f.c, 26, .3, '120,74,44'); blotch(f.c, 22, .2, '84,98,52'); m.wall = f.done({ bump: 3.2, blotch: .2, side: THREE.DoubleSide });
  f = new Surf(512, 512, '#50565c'); for (let v = 0; v < 512; v += 16) for (let u = -(v / 16 % 2) * 14; u < 512; u += 28) { const t = (R() - .5) * 26; f.box(u + 1, v + 1, 26, 15, hex(84 + t, 90 + t, 97 + t), 90 + R() * 40, 150 + R() * 60); f.box(u, v + 14, 28, 2, '#33383c', 40); } m.slate = f.done({ blotch: .12, side: THREE.DoubleSide });
  f = new Surf(512, 512, '#8b8a85'); m.flat = f.done({ blotch: .2, grain: 24 });
  f = new Surf(512, 512, '#b9b9b4'); for (let k = 0; k < 32; k++) f.box(k * 16, 0, 8, 512, '#adada8', 170); m.ware = f.done({ blotch: .1 });
  f = new Surf(512, 512, '#bdb3a0'); m.sand = f.done({ blotch: .07, grain: 34, hgrain: 34, side: THREE.DoubleSide });
  return m;
}
export function groundTextures() {
  const noise = (base, amt, bl, col) => { const c = mk(512, 512); c.fillStyle = base; c.fillRect(0, 0, 512, 512); blotch(c, 40, bl, col); grain(c, amt); return c; };
  const asphalt = noise('#66635e', 34, .16), dirt = noise('#a39c8b', 30, .2, '80,90,50'), grass = noise('#61783a', 26, .3, '40,58,18');
  for (let i = 0; i < 9000; i++) { grass.strokeStyle = `hsla(${70 + R() * 35},${30 + R() * 25}%,${20 + R() * 28}%,.6)`; const x = R() * 512, y = R() * 512; grass.beginPath(); grass.moveTo(x, y); grass.lineTo(x + (R() - .5) * 6, y - 3 - R() * 7); grass.stroke(); }
  const f = new Surf(512, 512, '#999'); f.stones(0, 0, 512, 512, 64, 128, [160, 156, 148], 24, '#7f7b72'); grain(f.c, 22); blotch(f.c, 20, .12);
  return { asphalt: tex(asphalt, true), dirt: tex(dirt, true), grass: tex(grass, true), pave: tex(f.c, true) };
}
export function leafTexture() {
  const c = mk(256, 256); for (let i = 0; i < 420; i++) { const a = R() * 6.283, r = Math.sqrt(R()) * 108, l = 25 + R() * 26; c.save(); c.translate(128 + Math.cos(a) * r, 128 + Math.sin(a) * r); c.rotate(R() * 6.283); c.fillStyle = `hsl(${75 + R() * 30},${32 + R() * 18}%,${l}%)`; c.beginPath(); c.ellipse(0, 0, 11, 5.5, 0, 0, 6.3); c.fill(); c.restore(); }
  const t = tex(c, true); t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; return t;
}
