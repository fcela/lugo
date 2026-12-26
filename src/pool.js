// Draws the copies of one object that are near the camera from a single instanced mesh. The copies are kept in grid cells;
// when the camera has moved three metres or turned ten degrees, the cells in range and roughly in view are copied into the mesh.
import * as THREE from 'three';
import { quality } from './quality.js';
import { draft } from './draft.js';
export const lod = { f: [], cam: null, dir: new THREE.Vector3(0, 0, 0), update(p) { if (this.cam) this.cam.getWorldDirection(this.dir); for (const f of this.f) f(p, this.dir); } };
const O = new THREE.Object3D();
export class Pool {
  // list of [x, y, z, rot, scale, height scale, tilt]; colour(item) is optional; copies further away than `cast` metres throw no shadow (0: none do)
  constructor(scene, geo, mat, list, { cell = 48, dist, cast = 0, colour }) {
    this.cell = cell; this.dist = dist; this.cast = cast; this.cells = new Map(); this.x = this.z = 1e9; this.dx = this.dz = 0; const by = new Map(), tint = new THREE.Color();
    for (const i of list) { const k = this.key(Math.floor(i[0] / cell), Math.floor(i[2] / cell)); (by.get(k) || by.set(k, []).get(k)).push(i); }
    this.m = new Float32Array(list.length * 16); this.c = colour ? new Float32Array(list.length * 3) : null; let n = 0;
    for (const [k, l] of by) { l.sort((a, b) => !!a.est - !!b.est); this.cells.set(k, [n, l.length, l.filter(i => !i.est).length]); // copies on estimated buildings come last, so that they can be left out
       for (const i of l) { O.position.set(i[0], i[1], i[2]); O.rotation.set(i[6] || 0, i[3], 0, 'YXZ'); O.scale.set(1, i[5] || 1, i[4]); O.updateMatrix(); O.matrix.toArray(this.m, n * 16); if (colour) tint.set(colour(i)).toArray(this.c, n * 3); n++; } }
    const mesh = shadow => { const o = new THREE.InstancedMesh(geo, mat, 16); if (colour) o.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(48), 3); o.castShadow = shadow; o.receiveShadow = true; o.frustumCulled = false; o.matrixAutoUpdate = false; o.count = 0; o.visible = false; scene.add(o); return o; };
    this.near = cast ? mesh(true) : null; this.far = cast < dist ? mesh(false) : null; lod.f.push((p, d) => this.update(p, d));
  }
  key(i, j) { return (i + 4096) * 8192 + j + 4096; }
  update(p, d) {
    if (Math.abs(p.x - this.x) + Math.abs(p.z - this.z) < 3 && d.x * this.dx + d.z * this.dz > .985 * (d.x * d.x + d.z * d.z)) return; this.x = p.x; this.z = p.z; const h = Math.hypot(d.x, d.z) || 1; this.dx = d.x / h; this.dz = d.z / h;
    const C = this.cell, r = C * .71, D = this.dist * quality.near, n = Math.ceil((D + r) / C), ci = Math.floor(p.x / C), cj = Math.floor(p.z / C), A = [], B = [];
    for (let i = ci - n; i <= ci + n; i++) for (let j = cj - n; j <= cj + n; j++) { const s = this.cells.get(this.key(i, j)); if (!s || !(draft.on ? s[2] : s[1])) continue; const ex = (i + .5) * C - p.x, ez = (j + .5) * C - p.z, q = Math.hypot(ex, ez); if (q > D + r) continue;
      if (h > .3 && q > r + 25) { const f = ex * this.dx + ez * this.dz, side = Math.abs(ex * this.dz - ez * this.dx); if (f < -r || side > Math.max(f, 0) * 1.9 + r * 2.2) continue; } (this.near && (!this.far || q < this.cast + r) ? A : B).push(draft.on ? [s[0], s[2]] : s); }
    this.fill(this.near, A); this.fill(this.far, B);
  }
  fill(o, l) {
    if (!o) return; let n = 0; for (const s of l) n += s[1]; if (n > o.instanceMatrix.count) { o.dispose(); const cap = Math.ceil(n * 1.4); o.instanceMatrix = new THREE.InstancedBufferAttribute(new Float32Array(cap * 16), 16); if (this.c) o.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3), 3); }
    let k = 0; for (const [a, c] of l) { o.instanceMatrix.array.set(this.m.subarray(a * 16, (a + c) * 16), k * 16); if (this.c) o.instanceColor.array.set(this.c.subarray(a * 3, (a + c) * 3), k * 3); k += c; }
    o.count = n; o.visible = n > 0; if (n) for (const [b, w] of [[o.instanceMatrix, 16], [o.instanceColor, 3]]) if (b) { b.clearUpdateRanges(); b.addUpdateRange(0, n * w); b.needsUpdate = true; }
  }
}
export const nearInstances = (scene, geo, mat, list, cell, dist, shadow = false) => { if (list.length) new Pool(scene, geo, mat, list, { cell: Math.min(cell, 48), dist, cast: shadow ? Math.min(dist, 45) : 0 }); };
