// The square on the Ronda da Muralla by Cortiña da Cerca: rusted steel planters for small olive trees along the kerb and three flagpoles, placed from street photographs.
import * as THREE from 'three';
import { merged } from './city.js';
import { surface } from './assets.js';
// s metres along the street towards the south-east, n metres from its middle line towards the square
const at = (s, n) => [63.4 + .74 * s + .672 * n, -338.1 + .672 * s - .74 * n], TURN = Math.atan2(-.672, .74);
export function square(scene, w) {
  const B = (a, b, c, x, y, z) => new THREE.BoxGeometry(a, b, c).translate(x, y, z), C = (r, q, h, y) => new THREE.CylinderGeometry(r, q, h, 10).translate(0, y, 0), G = new THREE.Group(); G.name = 'Square by Cortiña da Cerca'; scene.add(G);
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .8 }), put = (g, [x, z], m = mat) => { const o = new THREE.Mesh(g, m); o.position.set(x, w.terrain(x, z), z); o.rotation.y = TURN; o.castShadow = o.receiveShadow = true; G.add(o); };
  const rust = '#5b2f22', box = merged([[B(1.5, .78, .06, 0, .47, .5), rust], [B(1.5, .78, .06, 0, .47, -.5), rust], [B(.06, .78, 1, .72, .47, 0), rust], [B(.06, .78, 1, -.72, .47, 0), rust], [B(1.4, .1, .95, 0, .74, 0), '#3f3324'], [B(1.3, .1, .8, 0, .05, 0), '#2a211c']]);
  for (const s of [15, 20, 25.5, 31]) { const p = at(s, 6); put(box, p); for (let a = -.7; a <= .7; a += .35) for (let b = -.5; b <= .5; b += .25) w.block(w.px(p[0] + a * .74 + b * .672, p[1] + a * .672 - b * .74)); }
  const pole = merged([[C(.05, .09, 9.5, 4.75), '#e9e9e6'], [C(.2, .2, .06, .03), '#c9c9c4']]);
  // Each flag hangs folded from the top of its pole; the folds deepen towards the free edge.
  const cloth = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .9, side: THREE.DoubleSide }), flag = pick => { const g = new THREE.PlaneGeometry(1, 1, 28, 40), P = g.attributes.position, col = []; for (let i = 0; i < P.count; i++) { const u = P.getX(i) + .5, v = .5 - P.getY(i), c = new THREE.Color(pick(u, v)); col.push(c.r, c.g, c.b); P.setXYZ(i, .06 + u * .8, 9.35 - v * 1.3 - u * .7, Math.sin(u * 11 + v * 1.5) * .1 * (.2 + u)); } g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.computeVertexNormals(); return g; };
  [(u, v) => Math.abs(u - v) < .17 ? '#5b9fd0' : '#f1f1ee', (u, v) => v > .25 && v < .75 ? '#e6b325' : '#b3202a', () => '#24409a'].forEach((pick, i) => { const p = at(29 + i * 2.6, 10); put(pole, p); put(flag(pick), p, cloth); w.block(w.px(...p)); });
  // Office tower on the Ronda, over the two-storey wing: its body, flat roof and glazed courtyard, from the PNOA aerial photo. The windows are in data/fronts.json.
  const P = [[168.4, -256.1], [184.5, -241.3], [204.9, -264.4], [188.6, -279.5]], mid = P.reduce((a, p) => [a[0] + p[0] / 4, a[1] + p[1] / 4], [0, 0]), y0 = Math.min(w.terrain(163, -258.8), w.terrain(173.2, -249.6), w.terrain(188.6, -235.7)) + 13.6;
  const slab = (k, h, y, m) => { const s = new THREE.Shape(P.map(([x, z]) => new THREE.Vector2(mid[0] + (x - mid[0]) * k, -(mid[1] + (z - mid[1]) * k)))), o = new THREE.Mesh(new THREE.ExtrudeGeometry(s, { depth: h, bevelEnabled: false }).rotateX(-Math.PI / 2), m); o.position.y = y; o.castShadow = o.receiveShadow = true; G.add(o); };
  slab(.975, 12.3, y0, surface('plaster', { vertexColors: false, tint: '#b9b6ae' })); slab(.42, .9, y0 + 12.3, new THREE.MeshStandardMaterial({ color: '#aebcc2', roughness: .25, metalness: .2 }));
  // Rooftop room of the glazed corner building at the south end of the Ronda's east side; its windows are in data/fronts.json.
  const Q = [[380.5, 42.26], [381.45, 46.55], [386.45, 45.14], [385.5, 40.84]], top = Math.min(...[[377.1, 31.5], [380.7, 47.8], [389.9, 45.2], [394, 38.7]].map(p => w.terrain(...p))) + 18.7, cx = Q.reduce((a, p) => a + p[0] / 4, 0), cz = Q.reduce((a, p) => a + p[1] / 4, 0);
  for (const [k, h, y, m] of [[.985, 2.7, top, surface('plaster', { vertexColors: false, tint: '#d9c8a2' })], [1.42, .18, top + 2.7, new THREE.MeshStandardMaterial({ color: '#4a4a4b', roughness: .9 })]]) { const o = new THREE.Mesh(new THREE.ExtrudeGeometry(new THREE.Shape(Q.map(([x, z]) => new THREE.Vector2(cx + (x - cx) * k, -(cz + (z - cz) * k)))), { depth: h, bevelEnabled: false }).rotateX(-Math.PI / 2), m); o.position.y = y; o.castShadow = o.receiveShadow = true; G.add(o); }
}
