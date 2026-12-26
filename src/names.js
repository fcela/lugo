// Real names in the streets: the mapped shops over their shopfronts, and street name plates on the walls at the corners.
import * as THREE from 'three';
import { quality } from './quality.js';
const COLS = 8;
const BOARD = [['#f3f1ea', '#1f2428'], ['#1f2326', '#f1ead8'], ['#5a1d20', '#f6ead0'], ['#1f3f5c', '#f4f4f0'], ['#2c4a38', '#f3ecd6'], ['#8d2a22', '#ffffff'], ['#d9d5ca', '#5b2a1c'], ['#3b2d23', '#ecd9ae']], FONT = ['600 38px Georgia, serif', '700 36px Helvetica, Arial, sans-serif', '500 38px "Gill Sans", "Trebuchet MS", sans-serif', 'italic 600 38px Georgia, serif'];
const hash = s => { let h = 7; for (const c of s) h = (h * 31 + c.codePointAt(0)) >>> 0; return h; };
export function names(scene, w, d, fc) {
  const W = quality.id === 'best' ? 512 : 256, H = W / 8, z0 = W / 512; // half-size lettering on the faster settings
  const quads = [], cells = [], index = new Map();
  const cell = (key, draw) => { if (!index.has(key)) { index.set(key, cells.length); cells.push(draw); } return index.get(key); };
  // ---- shops: each takes the closest free shopfront, or the closest street door
  const grid = new Map(), G = 16, used = new Set(); for (const k of ['shop', 'hdoor', 'arc']) for (const i of fc.l.get(k) || []) { const c = Math.floor(i[0] / G) + ',' + Math.floor(i[2] / G); (grid.get(c) || grid.set(c, []).get(c)).push([k, i]); }
  let placed = 0; for (const [x, z, type, name] of d.shops) {
    if (!name) continue; let best = null, bd = 11; const a = Math.floor(x / G), b = Math.floor(z / G);
    for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) for (const e of grid.get((a + i) + ',' + (b + j)) || []) { if (used.has(e[1])) continue; const D = Math.hypot(e[1][0] - x, e[1][2] - z) + (e[0] === 'shop' ? 0 : 4); if (D < bd) { bd = D; best = e; } }
    if (!best) continue; used.add(best[1]); placed++; const [k, [X, Y, Z, rot, , sy]] = best, h = hash(name), [bg, fg] = type === 1 ? ['#1c6b3f', '#ffffff'] : BOARD[h % BOARD.length], font = FONT[(h >>> 4) % FONT.length];
    const c = cell('s' + name + type, (x, u, v) => { x.fillStyle = bg; x.fillRect(u, v, W, H); x.fillStyle = fg; x.font = font.replace(/(\d+)px/, (_, n) => n * z0 + 'px'); x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(name, u + W / 2, v + H / 2 + 2, W - 28 * z0); });
    const wide = k === 'shop' ? 2.8 : 2.2, y = k === 'shop' ? 2.99 * sy : k === 'arc' ? 3.3 * sy : 3.12 * sy; quads.push([X, Y + y, Z, rot, wide, wide / 8 * (k === 'shop' ? 1.35 : 1), k === 'shop' ? .075 : k === 'arc' ? .34 : .32, c, 0]);
  }
  // ---- street name plates
  for (const [x, z, rot, n] of d.plates) { const name = d.plateNames[n], c = cell('p' + name, (x, u, v) => { x.fillStyle = '#f4f3ee'; x.fillRect(u, v, W, H); x.strokeStyle = '#23406e'; x.lineWidth = 4 * z0; x.strokeRect(u + 5 * z0, v + 5 * z0, W - 10 * z0, H - 10 * z0); x.fillStyle = '#1b3563'; x.font = `700 ${36 * z0}px Helvetica, Arial, sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(name, u + W / 2, v + H / 2 + 2, W - 36); }); quads.push([x, w.terrain(x, z) + 3.75, z, rot, 2.4, .3, .13, c, 1]); }
  const rows = Math.ceil(cells.length / COLS), cv = document.createElement('canvas'); cv.width = W * COLS; cv.height = H * rows; const x = cv.getContext('2d'); cells.forEach((draw, i) => { x.save(); x.beginPath(); x.rect(i % COLS * W, Math.floor(i / COLS) * H, W, H); x.clip(); draw(x, i % COLS * W, Math.floor(i / COLS) * H); x.restore(); });
  const map = new THREE.CanvasTexture(cv); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 16; const P = [], N = [], U = [], I = [];
  for (const [X, Y, Z, rot, a, b, off, c] of quads) { const s = Math.sin(rot), k = Math.cos(rot), n = P.length / 3, u = c % COLS, v = Math.floor(c / COLS); for (const [p, q] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { P.push(X + k * p * a / 2 + s * off, Y + q * b / 2, Z - s * p * a / 2 + k * off); N.push(s, 0, k); U.push((u + (p > 0 ? .995 : .005)) / COLS, 1 - (v + (q > 0 ? .03 : .97)) / rows); } I.push(n, n + 1, n + 2, n, n + 2, n + 3); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I);
  const m = new THREE.MeshStandardMaterial({ map, emissiveMap: map, emissive: '#ffffff', emissiveIntensity: 0, roughness: .55 }), mesh = new THREE.Mesh(g, m); mesh.receiveShadow = true; scene.add(mesh);
  return { shops: placed, plates: d.plates.length, night: v => { m.emissiveIntensity = v * .35; } };
}
