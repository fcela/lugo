// Building fronts made from street photographs (Panoramax, CC BY-SA 4.0): the straightened photo on the wall's outline, with windows and doors set back and balcony slabs set forward.
import * as THREE from 'three';
import list from '../data/fronts.json';
const near = (a, x, z) => Math.hypot(a[0] - x, a[1] - z) < .35;
// Is this wall, from (ax, az) to (bx, bz), covered by a photographed front?
export const photographed = (ax, az, bx, bz) => list.some(({ line: l }) => l.some((p, i) => i && (near(l[i - 1], ax, az) && near(p, bx, bz) || near(l[i - 1], bx, bz) && near(p, ax, az))));
export function fronts(scene, w) {
  for (const f of list) {
    const l = f.line, len = [0]; for (let i = 1; i < l.length; i++) len.push(len[i - 1] + Math.hypot(l[i][0] - l[i - 1][0], l[i][1] - l[i - 1][1]));
    const [W, H] = f.size, L = len.at(-1), ground = Math.min(...l.map(p => w.terrain(...p))), top = f.top ?? ground + f.height, P = [], U = [], N = [];
    const sorted = a => [...new Set(a)].sort((p, q) => p - q), us = sorted([0, W, ...len.map(v => v / L * W), ...f.relief.flatMap(r => [r[0], r[2]])]), vs = sorted([0, H, ...f.relief.flatMap(r => [r[1], r[3]])]);
    const depth = (i, j) => { const u = (us[i] + us[i + 1]) / 2, v = (vs[j] + vs[j + 1]) / 2; for (const r of f.relief) if (u > r[0] && u < r[2] && v > r[1] && v < r[3]) return r[4]; return 0; };
    // a point of the photo, d metres in front of the wall; `s` picks the stretch of wall it belongs to
    const at = (u, v, d, s) => { const t = u / W * L; let k = 1; while (k < l.length - 1 && len[k] < s / W * L) k++; const a = l[k - 1], b = l[k], e = len[k] - len[k - 1], c = (t - len[k - 1]) / e, dx = (b[0] - a[0]) / e, dz = (b[1] - a[1]) / e; return [a[0] + dx * e * c - dz * (d + .3), top - v / H * f.height, a[1] + dz * e * c + dx * (d + .3), -dz, dx, dx, dz]; };
    const quad = (a, b, c, d, n, uv) => { for (const i of [0, 1, 2, 0, 2, 3]) { const p = [a, b, c, d][i]; P.push(p[0], p[1], p[2]); N.push(...n); U.push(uv[i][0] / W, 1 - uv[i][1] / H); } };
    for (let i = 0; i < us.length - 1; i++) for (let j = 0; j < vs.length - 1; j++) {
      const s = (us[i] + us[i + 1]) / 2, D = depth(i, j), [a, b, c, e] = [at(us[i], vs[j + 1], D, s), at(us[i + 1], vs[j + 1], D, s), at(us[i + 1], vs[j], D, s), at(us[i], vs[j], D, s)], q = [[us[i], vs[j + 1]], [us[i + 1], vs[j + 1]], [us[i + 1], vs[j]], [us[i], vs[j]]];
      quad(a, b, c, e, [a[3], 0, a[4]], q);
      // the sides of a recess or slab take the photo's colour just outside or inside the edge
      if (i) { const E = depth(i - 1, j), u = us[i] + (E > D ? -3 : 3); if (E !== D) quad(at(us[i], vs[j + 1], E, s), a, e, at(us[i], vs[j], E, s), E > D ? [a[5], 0, a[6]] : [-a[5], 0, -a[6]], [[u, vs[j + 1]], [u, vs[j + 1]], [u, vs[j]], [u, vs[j]]]); }
      if (j) { const E = depth(i, j - 1), v = vs[j] + (E > D ? -3 : 3); if (E !== D) quad(e, c, at(us[i + 1], vs[j], E, s), at(us[i], vs[j], E, s), [0, E > D ? -1 : 1, 0], [[us[i], v], [us[i + 1], v], [us[i + 1], v], [us[i], v]]); }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
    const map = new THREE.TextureLoader().load('fronts/' + f.file); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8;
    const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map, roughness: .85, side: THREE.DoubleSide, color: new THREE.Color().setScalar(f.light ?? 1) })); m.castShadow = m.receiveShadow = true; m.name = 'front ' + f.file; scene.add(m);
  }
}
