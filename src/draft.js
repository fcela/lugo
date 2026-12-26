// Buildings that no photograph describes are drawn from general rules. They can be shown as plain marked blocks instead, so that it is clear which ones still have to be done.
import * as THREE from 'three';
import { stylizeMaterial } from './style.js';
export const draft = { on: false, list: [], total: 0, real: new THREE.Group(), blocks: null }; // list: [building, height of its top]; real: the estimated versions
const TILE = 6; // metres covered by one copy of the pattern
function material(text) {
  const c = document.createElement('canvas'), N = c.width = c.height = 1024, x = c.getContext('2d'), m = N / TILE; x.fillStyle = '#ccd3d8'; x.fillRect(0, 0, N, N);
  x.fillStyle = '#aab5bd'; for (let i = 0; i < TILE; i++) { x.fillRect(i * m, 0, 4, N); x.fillRect(0, i * m, N, 4); }
  if (text) { const X = .6 * m, W = 4.8 * m, Y = 2.05 * m; x.fillStyle = '#ccd3d8'; x.fillRect(X, Y, W, 1.5 * m); x.save(); x.beginPath(); x.rect(X, Y + 1.12 * m, W, .26 * m); x.clip(); x.fillStyle = '#e39a2d'; x.fillRect(X, Y, W, 2 * m); x.strokeStyle = '#4b555c'; x.lineWidth = .17 * m; for (let i = -1; i < 16; i++) { x.beginPath(); x.moveTo(X + i * .4 * m, Y + 1.5 * m); x.lineTo(X + (i * .4 + .6) * m, Y + m); x.stroke(); } x.restore();
    x.fillStyle = '#4b555c'; x.textAlign = 'center'; x.font = `700 ${.5 * m}px Helvetica, Arial, sans-serif`; x.fillText('IN PROGRESS', N / 2, Y + .55 * m, W); x.font = `400 ${.31 * m}px Helvetica, Arial, sans-serif`; x.fillText('no photograph used yet', N / 2, Y + .95 * m, W); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; const s = new THREE.MeshStandardMaterial({ map: t, vertexColors: true, roughness: .95 }); stylizeMaterial(s); return s;
}
// `walls` is the Batch of the real buildings: its passages through buildings are kept open.
export function setDraft(on, scene, walls, w) {
  draft.on = on; draft.real.visible = !on;
  if (on && !draft.blocks) { const g = draft.blocks = new THREE.Group(), bt = new walls.constructor({ side: material(true), top: material(false) }); bt.cuts = walls.cuts; bt.w = walls.w;
    for (const [b, top] of draft.list) { for (const r of b.r) for (let i = 0; i < r.length; i += 2) { const j = (i + 2) % r.length, L = Math.hypot(r[j] - r[i], r[j + 1] - r[i + 1]); if (L < .05) continue; const ya = w.terrain(r[i], r[i + 1]) - .4, yb = w.terrain(r[j], r[j + 1]) - .4, u = L / TILE / 2; bt.wall('side', r[i], r[i + 1], r[j], r[j + 1], ya, yb, top, top, .5 + u, .5 - u, 0, (top - ya) / TILE, [.72, .74, .76], .8); }
      bt.cap('top', b.r, () => top, [.62, .64, .66], 1 / TILE); }
    bt.build(g); scene.add(g); }
  if (draft.blocks) draft.blocks.visible = on;
}
