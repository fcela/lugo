// Evergreen garden plants, placed from street photographs: yews clipped into columns, clipped mounds, and palms.
// Each is [x, z, kind, height, radius] in world.json `evergreens`; kind 0 is a yew, 1 a mound, 2 a palm.
import * as THREE from 'three';
import { models, surface } from './assets.js';
import { tintLeaf } from './dressing.js';
import { style } from './style.js';

const random = seed => () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; }; // the same plant every time
// Outline: radius (0 to 1) at height t (0 to 1).
const YEW = t => Math.min(1, .55 + t * 2.2) * (t < .55 ? 1 : Math.sqrt(Math.max(0, 1 - ((t - .55) / .45) ** 2.6))), MOUND = t => Math.sqrt(Math.max(0, 1 - (.12 + t * .88) ** 2.4));

function dense(k, h, r, R) { // a dark solid body with leaf cards standing out of its surface
  const lump = (a, y) => 1 + .09 * Math.sin(a * 3 + y * 1.3 + k) + .06 * Math.sin(a * 7 - y * 2.1), out = k === 1 ? MOUND : YEW, body = new THREE.CylinderGeometry(1, 1, 1, 22, 16), q = body.attributes.position;
  for (let i = 0; i < q.count; i++) { const t = q.getY(i) + .5, a = Math.atan2(q.getZ(i), q.getX(i)), l = Math.hypot(q.getX(i), q.getZ(i)), s = l * r * out(t) * lump(a, t * h) * .93; q.setXYZ(i, Math.cos(a) * s, t * h * .985, Math.sin(a) * s); } body.computeVertexNormals();
  const P = [], N = [], U = [], v = new THREE.Vector3(), e = new THREE.Quaternion(), c = new THREE.Vector3(), nn = new THREE.Vector3(), n = Math.min(2600, Math.round(r * h * 95 + 160));
  for (let i = 0; i < n; i++) { const t = 1 - R() ** .8, a = R() * 6.283, s = r * out(t) * lump(a, t * h) * (.93 + R() * .1), z = .17 + R() * .14; c.set(Math.cos(a) * s, t * h, Math.sin(a) * s); nn.set(Math.cos(a), k === 1 ? .3 + t : .25 + Math.max(0, t - .75) * 3, Math.sin(a)).normalize(); e.setFromEuler(new THREE.Euler(R() * 6, R() * 6, R() * 6)); for (const [A, B] of [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]]) { v.set(A * z, B * z, 0).applyQuaternion(e).add(c); P.push(v.x, v.y, v.z); N.push(nn.x, nn.y, nn.z); U.push(A * .5 + .5, B * .5 + .5); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); return [body, g];
}
function palm(h, r, R) { // arching fronds, each a rib with two rows of leaflets
  const P = [], tri = (...p) => p.forEach(a => P.push(a.x, a.y, a.z)); for (let i = 0; i < 46; i++) { const a = i * 2.4, up = 1.25 - i / 46 * 1.75, L = r * (.85 + R() * .25), side = new THREE.Vector3(-Math.sin(a), 0, Math.cos(a)), at = t => new THREE.Vector3(Math.cos(a) * L * t * Math.cos(up * (1 - t * .5)), h + L * (Math.sin(up) * t - .75 * t * t), Math.sin(a) * L * t * Math.cos(up * (1 - t * .5)));
    for (let j = 1; j < 15; j++) { const t = j / 15, p = at(t), q = at(t + .035), l = .62 * Math.sin(Math.PI * (.12 + t * .84)); for (const s of [-1, 1]) { const tip = at(Math.min(1.12, t + .13)).addScaledVector(side, s * l); tip.y -= l * .45; tri(p, q, tip); } } const w = side.clone().multiplyScalar(.03); for (let j = 0; j < 6; j++) { const p = at(j / 6), q = at((j + 1) / 6); tri(p.clone().add(w), p.clone().sub(w), q); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.computeVertexNormals(); return g;
}
export function evergreens(scene, w, d) {
  const R = random(77), solid = c => new THREE.MeshStandardMaterial({ color: c, roughness: .95 }), leaf = c => tintLeaf(new THREE.MeshStandardMaterial({ map: models.trees[0].map, color: c, alphaTest: .35, side: THREE.DoubleSide, roughness: .85 }));
  const M = [[solid('#17200f'), leaf('#33441f')], [solid('#26361a'), leaf('#4b6a2c')]], frond = new THREE.MeshStandardMaterial({ color: '#5f7434', side: THREE.DoubleSide, roughness: .7 }), bark = surface('bark', { vertexColors: false, unit: 2 }), cards = [];
  const add = (g, m, x, y, z) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; scene.add(o); return o; };
  for (const [x, z, k, h, r] of d.evergreens || []) { const y = w.terrain(x, z) - .1; if (k === 2) { const t = new THREE.CylinderGeometry(.24, .3, h, 10); t.translate(0, h / 2, 0); add(t, bark, x, y, z); add(palm(h, r, R), frond, x, y, z); } else { const [b, g] = dense(k, h, r, R); add(b, M[k][0], x, y, z); cards.push(add(g, M[k][1], x, y, z)); }
    const c = k === 2 ? .35 : r * .85; for (let a = -c; a <= c; a += .3) for (let b = -c; b <= c; b += .3) if (Math.hypot(a, b) <= c) w.block(w.px(x + a, z + b)); }
  const art = on => { for (const o of cards) o.visible = !on; M[0][0].color.set(on ? '#3f5a30' : '#17200f'); M[1][0].color.set(on ? '#6f8f45' : '#26361a'); }; art(style.id === 'art'); return art;
}
