// Rúa do Bispo Aguirre: curved granite benches with a tree in the hollow of each, flat-topped lamps between them, measured on street photographs.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { merged } from './city.js';
import { surface } from './assets.js';
// Street coordinates: s metres along the street from the first tree, t metres to the east of the line of trees. Everything repeats every 14.3 m.
export const STEP = 14.3, AXIS = { x: 65.2, z: 312.75, u: .278, v: .961 };
const at = (s, t) => [AXIS.x + AXIS.u * s + AXIS.v * t, AXIS.z + AXIS.v * s - AXIS.u * t];
export const inStreet = (x, z) => { const a = x - AXIS.x, b = z - AXIS.z, s = a * AXIS.u + b * AXIS.v; return s > -29 && s < 84 && Math.abs(a * AXIS.v - b * AXIS.u) < 9; };
export function aguirre(scene, w) {
  const N = 6, HALF = 4.4, top = [], foot = [], G = new THREE.Group(); G.name = 'Rúa do Bispo Aguirre'; scene.add(G);
  // A slab bent along the arc, from t0 to t1 across and y0 to y1 above the paving.
  const arc = (c, half, t0, t1, y0, y1) => { const P = [], n = 18, edge = i => { const a = -half + 2 * half * i / n, bow = .95 * (1 - (a / HALF) ** 2); return [t0, t1].map(t => { const [x, z] = at(c + a, bow + t), y = w.terrain(...at(c, .5)); return [x, z, y]; }); };
    const quad = (a, b, c, d) => P.push(...a, ...b, ...c, ...a, ...c, ...d), V = (p, y) => [p[0], p[2] + y, p[1]];
    for (let i = 0; i < n; i++) { const [a, b] = edge(i), [c2, d] = edge(i + 1); quad(V(a, y1), V(c2, y1), V(d, y1), V(b, y1)); quad(V(a, y0), V(c2, y0), V(c2, y1), V(a, y1)); quad(V(d, y0), V(b, y0), V(b, y1), V(d, y1)); quad(V(b, y0), V(d, y0), V(c2, y0), V(a, y0)); if (!i) quad(V(b, y0), V(a, y0), V(a, y1), V(b, y1)); if (i === n - 1) quad(V(c2, y0), V(d, y0), V(d, y1), V(c2, y1)); }
    const g = new THREE.BufferGeometry(), U = []; g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.computeVertexNormals(); const nm = g.attributes.normal; for (let i = 0; i < nm.count; i++) U.push(...(Math.abs(nm.getY(i)) > .5 ? [P[i * 3], P[i * 3 + 2]] : [P[i * 3] + P[i * 3 + 2], P[i * 3 + 1]])); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); return g; };
  for (let k = 0; k < N; k++) { const c = k * STEP; if (w.building(...at(c, 1.2))) continue; top.push(arc(c, HALF, 0, .62, .4, .52)); foot.push(arc(c, HALF - .25, .1, .54, -.5, .4)); for (let a = -HALF; a <= HALF; a += .25) for (const t of [.1, .35, .6]) w.block(w.px(...at(c + a, .95 * (1 - (a / HALF) ** 2) + t))); }
  for (const [g, tint] of [[top, '#c9c5bb'], [foot, '#6d6a64']]) { const m = new THREE.Mesh(mergeGeometries(g), surface('plaster', { vertexColors: false, tint, side: THREE.DoubleSide })); m.castShadow = m.receiveShadow = true; G.add(m); }
  const B = (a, b, c, x, y, z, r = 0) => new THREE.BoxGeometry(a, b, c).rotateZ(r).translate(x, y, z), dark = '#25282b';
  const lamp = merged([[B(.16, 4.6, .16, 0, 2.3, 0), dark], [B(.12, .75, .12, .16, 4.85, 0, -.5), dark], [B(1.5, .1, .42, .35, 5.2, 0), dark], [B(1.2, .02, .3, .4, 5.14, 0), '#e9e6da'], [B(.34, .04, .34, 0, .02, 0), dark]]), lamps = new THREE.InstancedMesh(lamp, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .5, metalness: .3 }), N - 1), M = new THREE.Matrix4(); let n = 0;
  for (let k = 0; k < N - 1; k++) { const [x, z] = at(8.85 + (k + 1) * STEP - .5, .15); if (w.building(x, z)) continue; M.makeRotationY(Math.atan2(AXIS.u, AXIS.v)); M.setPosition(x, w.terrain(x, z), z); lamps.setMatrixAt(n++, M); w.block(w.px(x, z)); } lamps.count = n; lamps.castShadow = true; G.add(lamps);
}
