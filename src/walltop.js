// The top of the Roman wall: grass inside the towers, steel gratings let into the path and small drains.
// Positions are metres along `wall.loop`, read from street photographs; stretches without photographs stay bare gravel.
import * as THREE from 'three';
import { surface } from './assets.js';
import { instances } from './city.js';
const GREEN = [[155, 198], [252, 302], [355, 474], [578, 692], [795, 1012], [1036, 1116], [1176, 1258], [1288, 1346], [1366, 1446], [1476, 1562]], DRY = [[742, 772], [1346, 1366], [1728, 1800]];
const GRATES = [729, 760, 823, 851, 1311, 1365, 1557, 1819, 2167]; // far end of each, in the loop's direction
const DRAINS = [121.4, 124.5, 126.6, 653.5, 657, 668], PATH = 2.4, CELL = .4; // PATH: width of the gravel on the outer side of the walk's centre line
const rand = (x, z) => { const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453; return s - Math.floor(s); };
const noise = (x, z) => { const i = Math.floor(x), j = Math.floor(z), u = x - i, v = z - j, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v); return (rand(i, j) * (1 - a) + rand(i + 1, j) * a) * (1 - b) + (rand(i, j + 1) * (1 - a) + rand(i + 1, j + 1) * a) * b; };

export function wallTop(scene, w, d) {
  const L = d.wall.loop, S = [0]; for (let i = 1; i < L.length; i++) S.push(S[i - 1] + Math.hypot(L[i][0] - L[i - 1][0], L[i][1] - L[i - 1][1]));
  const at = s => { let i = 1; while (i < L.length - 1 && S[i] < s) i++; const l = S[i] - S[i - 1] || 1, t = (s - S[i - 1]) / l, dx = (L[i][0] - L[i - 1][0]) / l, dz = (L[i][1] - L[i - 1][1]) / l; return { x: L[i - 1][0] + dx * l * t, z: L[i - 1][1] + dz * l * t, dx, dz }; }; // (dz, -dx) points to the city
  const heights = new Map(), knot = (i, j) => { const k = i * 100003 + j; let h = heights.get(k); if (h === undefined) heights.set(k, h = w.wallTop(i * 2, j * 2)); return h; };
  const top = (x, z) => { const i = Math.floor(x / 2), j = Math.floor(z / 2), u = x / 2 - i, v = z / 2 - j; return (knot(i, j) * (1 - u) + knot(i + 1, j) * u) * (1 - v) + (knot(i, j + 1) * (1 - u) + knot(i + 1, j + 1) * u) * v; };
  grass(); grates();

  function grass() {
    const P = [], U = [], C = [], tufts = [], seen = new Set(), values = new Map(), green = new THREE.Color(1, 1, 1), straw = new THREE.Color(1.75, 1.3, .95), c = new THREE.Color();
    const near = (x, z) => { let b = 1e9, s = 0, t = 0; for (let i = 1; i < L.length; i++) { const [ax, az] = L[i - 1], ex = L[i][0] - ax, ez = L[i][1] - az, l2 = ex * ex + ez * ez || 1, k = Math.max(0, Math.min(1, ((x - ax) * ex + (z - az) * ez) / l2)), q = (ax + ex * k - x) ** 2 + (az + ez * k - z) ** 2; if (q < b) { b = q; s = S[i - 1] + k * Math.sqrt(l2); t = Math.sqrt(q) * Math.sign((z - az) * ex - (x - ax) * ez); } } return [s, t]; };
    const inside = (l, s) => Math.max(-9, ...l.map(([a, b]) => Math.min(s - a, b - s)));
    const value = (i, j) => { const k = i * 100003 + j; let v = values.get(k); if (v) return v; const x = i * CELL, z = j * CELL, [s, t] = near(x, z), g = inside(GREEN, s), y = inside(DRY, s), dry = y > g, n = noise(x * .7, z * .7) * .9 + noise(x * 2.3, z * 2.3) * .7 + rand(i, j) * .35 - .95; v = [Math.min((t - PATH) * 1.25, Math.max(g, y) * .5) + n - (dry ? .5 + noise(x * .9 + 40, z * .9) * 1.1 : 0), 0]; v[1] = dry ? 1 : Math.max(0, .9 - v[0] * .9) + noise(x * .25, z * .25) * .25; values.set(k, v); return v; };
    const put = (x, z, dry) => { P.push(x, top(x, z) + .035, z); U.push(x / 4, z / 4); c.copy(green).lerp(straw, Math.min(1, dry)); C.push(c.r, c.g, c.b); };
    for (const [a, b] of [...GREEN, ...DRY]) for (let s = a; s <= b; s += CELL / 2) { const p = at(s); for (let o = 1; o < 11; o += CELL / 2) { // cells of the wall top on the outer side of the path
      const i = Math.floor((p.x - p.dz * o) / CELL), j = Math.floor((p.z + p.dx * o) / CELL), key = i * 100003 + j; if (seen.has(key)) continue; seen.add(key); if (!w.onWallArea((i + .5) * CELL, (j + .5) * CELL) || d.gates.some(g => Math.hypot(i * CELL - g.x, j * CELL - g.z) < g.w / 2 + 3.5)) continue;
      const q = [[i, j], [i, j + 1], [i + 1, j + 1], [i + 1, j]].map(([m, n]) => [m * CELL, n * CELL, ...value(m, n)]), poly = []; for (let k = 0; k < 4; k++) { const A = q[k], B = q[(k + 1) % 4]; if (A[2] > 0) poly.push([A[0], A[1], A[3]]); if (A[2] > 0 !== B[2] > 0) { const f = A[2] / (A[2] - B[2]); poly.push([A[0] + (B[0] - A[0]) * f, A[1] + (B[1] - A[1]) * f, A[3] + (B[3] - A[3]) * f]); } }
      const thin = Math.max(...q.map(v => v[2]));
      for (let k = 2; k < poly.length; k++) for (const v of [poly[0], poly[k - 1], poly[k]]) put(...v);
      if (thin > -.45 && rand(i, j) < (thin > 0 ? .28 : .16)) { const x = (i + rand(i + 9, j)) * CELL, z = (j + rand(i, j + 9)) * CELL, y = Math.min(1, q[0][3]); tufts.push([x, top(x, z) + .02, z, rand(j, i) * 6.3, .5 + rand(i + 3, j) * .7, new THREE.Color().setHSL(.21 - y * .07 + rand(i, j + 4) * .04, .42, .2 + y * .12 + rand(i + 5, j) * .08)]); } } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(P.map((_, i) => i % 3 === 1 ? 1 : 0), 3));
    const m = new THREE.Mesh(g, surface('grass', { unit: 4, side: THREE.DoubleSide })); m.receiveShadow = true; m.name = 'grass on the wall'; scene.add(m);
    const b = []; for (let i = 0; i < 14; i++) { const a = rand(i, 1) * 6.28, r = rand(i, 2) * .22, x = Math.cos(a) * r, z = Math.sin(a) * r, t = rand(i, 3) * 6.28, h = .07 + rand(i, 4) * .11; b.push(x - Math.cos(t) * .008, 0, z - Math.sin(t) * .008, x + Math.cos(t) * .008, 0, z + Math.sin(t) * .008, x + (rand(i, 5) - .5) * .1, h, z + (rand(i, 6) - .5) * .1); }
    const blade = new THREE.BufferGeometry(); blade.setAttribute('position', new THREE.Float32BufferAttribute(b, 3)); blade.setAttribute('normal', new THREE.Float32BufferAttribute(b.map((_, i) => i % 3 === 1 ? 1 : 0), 3)); instances(scene, blade, new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 1 }), tufts, false);
  }

  function grates() {
    const cv = document.createElement('canvas'); cv.width = cv.height = 256; const x = cv.getContext('2d'); x.fillStyle = '#0b0c0d'; x.fillRect(0, 0, 256, 256); // half a metre of grating: bearing bars 5 cm apart, cross rods between them
    for (let i = 0; i < 10; i++) { x.fillStyle = '#6d7276'; x.fillRect(i * 25.6, 0, 6, 256); x.fillStyle = '#4c5155'; x.fillRect(0, i * 25.6, 256, 4); }
    const t = new THREE.CanvasTexture(cv); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; t.colorSpace = THREE.SRGBColorSpace;
    const steel = { P: [], U: [] }, stone = { P: [], U: [] }, bars = { P: [], U: [] };
    const sheet = (o, m, a0, a1, b0, b1, up) => { const n = Math.max(1, Math.ceil((a1 - a0) / 1.5)), v = (a, b) => { const X = m.x + m.dx * a + m.dz * b, Z = m.z + m.dz * a - m.dx * b; o.P.push(X, top(X, Z) + up, Z); o.U.push(b, a); }; for (let i = 0; i < n; i++) { const p = a0 + (a1 - a0) * i / n, q = a0 + (a1 - a0) * (i + 1) / n; for (const [a, b] of [[p, b0], [q, b0], [q, b1], [p, b0], [q, b1], [p, b1]]) v(a, b); } }; // a along the path, b towards the city
    for (const s of GRATES) { const m = at(s - 4), W = .32; let r = 0; while (r < 9 && w.onWallArea(m.x + m.dz * r, m.z - m.dx * r)) r += .1; const b = r - .5, i = Math.max(.7, b - 1.9), o = i - 1.65; // main panel o…i, side arm i…b
      sheet(stone, m, -4 - W, 4 + W, o - W, i + W, .045); sheet(stone, m, -W, 3 + W, i, b + W, .046); sheet(steel, m, -4, 4, o, i, .06); sheet(steel, m, 0, 3, i, b, .06); for (let a = -3; a < 4; a++) sheet(bars, m, a - .02, a + .02, o, a > 0 && a < 3 ? b : i, .065); sheet(bars, m, 0, 3, i - .02, i + .02, .066); }
    for (const s of DRAINS) { const m = at(s); sheet(steel, m, -.17, .17, -.4, .4, .05); for (let b = -.4; b < .41; b += .1) sheet(bars, m, -.17, .17, b - .015, b + .015, .055); }
    for (const [o, mat] of [[steel, new THREE.MeshStandardMaterial({ map: t, roughness: .6, metalness: .3, side: THREE.DoubleSide })], [stone, surface('plain', { unit: 1, vertexColors: false, tint: '#bdb8ae', side: THREE.DoubleSide })], [bars, new THREE.MeshStandardMaterial({ color: '#34383b', roughness: .6, metalness: .3, side: THREE.DoubleSide })]]) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(o.P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(o === steel ? o.U.map(v => v * 2) : o.U, 2)); g.setAttribute('normal', new THREE.Float32BufferAttribute(o.P.map((_, i) => i % 3 === 1 ? 1 : 0), 3)); const q = new THREE.Mesh(g, mat); q.receiveShadow = true; scene.add(q); }
  }
}
