// World queries: terrain height, wall-walk height, ramps, collision masks and street names.
export const HALF = 2; // mask pixels per metre
export class World {
  constructor(d) {
    this.humps = []; // speed humps, asked in the axes of their street
    this.pits = []; // floors below the ground: (x, z) => height, or null outside
    this.decks = []; // raised floors: { x, z, r reach, c, s cosine and sine of the turn, y(u, v) height in the floor's own axes }
    const { terrain: T, ...rest } = d; Object.assign(this, rest); this.grid = T;
    this.hs = Float32Array.from(T.h, v => v / 100);
    this.rampSegs = d.ramps.map(r => {
      const P = []; let L = 0; for (let i = 0; i < r.p.length; i += 2) { if (i) L += Math.hypot(r.p[i] - r.p[i - 2], r.p[i + 1] - r.p[i - 1]); P.push([r.p[i], r.p[i + 1], L]); }
      const a = this.terrain(P[0][0], P[0][1]), b = this.wallTop(P.at(-1)[0], P.at(-1)[1]);
      return { ...r, len: L, pts: P.map(([x, z, l]) => [x, z, a + (b - a) * l / L]) };
    });
    this.squares = [...d.areas, ...d.roads.filter(r => r.p.length > 6 && Math.hypot(r.p[0] - r.p.at(-2), r.p[1] - r.p.at(-1)) < 2)].filter(a => /^(Praza|Plaza|Parque|Campo)/.test(a.n || ''));
    this.streetGrid = new Map();
    for (const r of d.roads) if (r.n) for (let i = 0; i < r.p.length - 2; i += 2) {
      const s = { n: r.n, a: [r.p[i], r.p[i + 1]], b: [r.p[i + 2], r.p[i + 3]], r };
      const n = Math.ceil(Math.hypot(s.b[0] - s.a[0], s.b[1] - s.a[1]) / 20) + 1, seen = new Set();
      for (let k = 0; k <= n; k++) { const key = this.cell(s.a[0] + (s.b[0] - s.a[0]) * k / n, s.a[1] + (s.b[1] - s.a[1]) * k / n); if (!seen.has(key)) { seen.add(key); (this.streetGrid.get(key) || this.streetGrid.set(key, []).get(key)).push(s); } }
    }
  }
  cell(x, z) { return ((x + 4000) / 40 | 0) * 1000 + ((z + 4000) / 40 | 0); }
  terrain(x, z) { for (const f of this.pits) { const h = f(x, z); if (h !== null) return h; } let y = this.road(x, z); if (this.lift) { const p = this.px(x, z); if (p >= 0) y += this.lift[p >> 2] / 1000; } for (const k of this.decks) { const dx = x - k.x, dz = z - k.z; if (dx * dx + dz * dz > k.r * k.r) continue; const h = k.y(dx * k.c - dz * k.s, dx * k.s + dz * k.c); if (h > y) y = h; } return y; }
  road(x, z) { let y = this.ground(x, z); for (const h of this.humps) { const dx = x - h.x, dz = z - h.z; if (Math.abs(dx) > 12 || Math.abs(dz) > 12) continue; const v = dz * h.dx - dx * h.dz; if (v > h.a && v < h.b) y += h.y(dx * h.dx + dz * h.dz); } return y; } // the carriageway with its speed humps
  ground(x, z) { // matches the triangulation of the terrain mesh
    const T = this.grid, u = Math.max(0, Math.min(T.nx - 1.001, (x - T.x0) / T.step)), v = Math.max(0, Math.min(T.nz - 1.001, (z - T.z0) / T.step));
    const i = u | 0, j = v | 0, fx = u - i, fz = v - j, h = this.hs, k = j * T.nx + i, a = h[k], b = h[k + 1], c = h[k + T.nx], d = h[k + T.nx + 1];
    return fx + fz <= 1 ? a + fx * (b - a) + fz * (c - a) : d + (1 - fx) * (c - d) + (1 - fz) * (b - d);
  }
  wallTop(x, z) { // smooth average of nearby wall-walk heights, so towers and bends stay level
    const L = this.wall.loop; let s = 0, t = 0, near = 1e12, nh = 0;
    for (let i = 0; i < L.length; i++) { const d = (L[i][0] - x) ** 2 + (L[i][1] - z) ** 2; if (d < near) { near = d; nh = L[i][2]; } if (d < 2500) { const g = Math.exp(-d / 220); s += L[i][2] * g; t += g; } }
    return t > 1e-6 ? s / t : nh;
  }
  px(x, z) { const B = this.bounds, i = (x - B.x0) * HALF | 0, j = (z - B.z0) * HALF | 0, n = B.size * HALF; return i < 0 || j < 0 || i >= n || j >= n ? -1 : (j * n + i) * 4; }
  block(p) { if (p >= 0) this.mask[p >> 2] |= 1; } // p comes from px()
  open(p) { if (p >= 0) this.mask[p >> 2] &= ~1; }
  building(x, z) { const p = this.px(x, z); return p < 0 || (this.mask[p >> 2] & 1) > 0; }
  wallSolid(x, z) { const p = this.px(x, z); return p >= 0 && (this.mask[p >> 2] & 2) > 0; }
  onWallArea(x, z) { const p = this.px(x, z); return p >= 0 && (this.mask[p >> 2] & 4) > 0; }
  // Height a bike at ground height y would have at (x,z), or null when the move is blocked.
  surface(x, z, y) {
    const B = this.bounds; if (x < B.x0 + 12 || z < B.z0 + 12 || x > B.x0 + B.size - 12 || z > 1050) return null;
    const up = y + .7; let best = null, high = false, under = false;
    if (this.onWallArea(x, z)) { const h = this.wallTop(x, z); if (h <= up) { best = h; high = true; } }
    if (!high) for (const r of this.rampSegs) for (let i = 1; i < r.pts.length; i++) {
      const [ax, az, ah] = r.pts[i - 1], [bx, bz, bh] = r.pts[i], dx = bx - ax, dz = bz - az, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)));
      if (Math.hypot(ax + dx * t - x, az + dz * t - z) < r.w / 2) { const h = ah + (bh - ah) * t; if (h > up) under = h < y + 2.2 || under; else if (best === null || h > best) best = h; }
    }
    if (!(under && best === null) && !this.wallSolid(x, z) && !this.building(x, z)) { const h = this.terrain(x, z); if (h <= up && (best === null || h > best)) best = h; }
    if (best === null || best < y - 1) return null; // solid, or a drop behind a parapet
    return best;
  }
  square(x, z) { return this.squares.find(s => { const p = s.p; let c = false; for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) if ((p[i + 1] > z) !== (p[j + 1] > z) && x < (p[j] - p[i]) * (z - p[i + 1]) / (p[j + 1] - p[i + 1]) + p[i]) c = !c; return c; })?.n; }
  // Nearest named street within `reach` metres. `not`: a name to leave out.
  street(x, z, reach = 26, not) {
    let best = null, bd = reach;
    for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) for (const s of this.streetGrid.get(this.cell(x + i * 40, z + j * 40)) || []) { if (s.n === not) continue; const dx = s.b[0] - s.a[0], dz = s.b[1] - s.a[1], t = Math.max(0, Math.min(1, ((x - s.a[0]) * dx + (z - s.a[1]) * dz) / (dx * dx + dz * dz || 1))), d = Math.hypot(s.a[0] + dx * t - x, s.a[1] + dz * t - z); if (d < bd) { bd = d; best = { name: s.n, x: s.a[0] + dx * t, z: s.a[1] + dz * t, dir: Math.atan2(dx, dz), d }; } }
    return best;
  }
}
const path = (c, B, p, s = HALF) => { for (let i = 0; i < p.length; i += 2) c[i ? 'lineTo' : 'moveTo']((p[i] - B.x0) * s, (p[i + 1] - B.z0) * s); };
export const gateRect = (g, w, d) => [[-1, -1], [1, -1], [1, 1], [-1, 1]].flatMap(([s, t]) => [g.x - g.vz * w / 2 * s + g.vx * d / 2 * t, g.z + g.vx * w / 2 * s + g.vz * d / 2 * t]);
const canvas = n => { const c = document.createElement('canvas'); c.width = c.height = n; return c.getContext('2d', { willReadFrequently: true }); };
export const isCar = k => /trunk|primary|secondary|tertiary|residential|living/.test(k);
export const PASSAGE = { w: 3.4, h: 3.3 };
export const longer = (p, e) => { const q = p.slice(), n = q.length, a = Math.hypot(p[0] - p[2], p[1] - p[3]) || 1, b = Math.hypot(p[n - 2] - p[n - 4], p[n - 1] - p[n - 3]) || 1; q[0] += (p[0] - p[2]) / a * e; q[1] += (p[1] - p[3]) / a * e; q[n - 2] += (p[n - 2] - p[n - 4]) / b * e; q[n - 1] += (p[n - 1] - p[n - 3]) / b * e; return q; };
// Collision: R building, G wall at street level, B wall walk.
export function collisionMask(d) {
  const B = d.bounds, n = B.size * HALF, c = canvas(n); c.fillStyle = '#000'; c.fillRect(0, 0, n, n); c.globalCompositeOperation = 'lighter';
  const fill = (rs, col) => { c.beginPath(); for (const r of rs) { path(c, B, r); c.closePath(); } c.fillStyle = col; c.fill('evenodd'); };
  for (const b of d.buildings) if (b.k !== 'r' && !b.up) fill(b.r, '#f00'); // one can walk under roofs and overhangs
  for (const p of d.wall.polys) fill(p, '#00ff00');
  for (const g of d.gates) for (const s of [-1, 1]) { const o = (g.w + d.wall.pier) / 2 * s; fill([gateRect({ ...g, x: g.x - g.vz * o, z: g.z + g.vx * o }, d.wall.pier, g.d)], '#0f0'); }
  // the mapped buildings narrow this street to nothing at one point
  c.globalCompositeOperation = 'source-over'; c.lineWidth = 3.2 * HALF; c.strokeStyle = '#000'; for (const r of d.roads) if (r.n === 'Rúa Vía Romana') { c.beginPath(); path(c, B, r.p); c.stroke(); } c.globalCompositeOperation = 'lighter';
  // passages through buildings, a little longer than the building at each end
  c.globalCompositeOperation = 'source-over'; c.lineWidth = PASSAGE.w * HALF; for (const p of d.passages) { c.beginPath(); path(c, B, longer(p, 1.2)); c.stroke(); } c.globalCompositeOperation = 'lighter';
  fill([d.wall.outer, d.wall.inner], '#00f');
  // one byte per pixel: 1 building, 2 wall at street level, 4 wall walk
  const m = new Uint8Array(n * n); for (let y = 0; y < n; y += 256) { const h = Math.min(256, n - y), a = c.getImageData(0, y, n, h).data; for (let i = 0, k = y * n; i < a.length; i += 4, k++) m[k] = (a[i] > 127) | (a[i + 1] > 127) << 1 | (a[i + 2] > 127) << 2; } return m;
}
// Distance from a street's centreline to its kerb on the left (s = -1) or right (s = 1).
export const kerb = (r, s) => r.h ? r.h[s < 0 ? 0 : 1] : r.w / 2;
// Places where a street for cars ends at a pedestrian street: there the paving of the pedestrian street runs on and the asphalt stops at its edge.
export function mouths(d) {
  const at = new Map(), key = (x, z) => x + ',' + z; for (const r of d.roads) { const car = isCar(r.k); if (!car && r.k !== 'pedestrian') continue; for (let i = 0; i < r.p.length; i += 2) { const k = key(r.p[i], r.p[i + 1]), n = at.get(k) || at.set(k, { x: r.p[i], z: r.p[i + 1], cars: 0, ends: 0, walk: [] }).get(k); if (!car) n.walk.push(r); else { n.cars++; if (i === 0 || i === r.p.length - 2) n.ends++; } } }
  return [...at.values()].filter(n => n.cars === 1 && n.ends === 1 && n.walk.length).map(n => ({ x: n.x, z: n.z, walk: n.walk, r: Math.max(...n.walk.map(r => Math.max(...(r.e || [r.w / 2])))) + 3 }));
}
// Ground cover: R asphalt, G granite slabs, B grass, R+B concrete, G+B small setts, black bare ground.
export function coverMap(d) {
  const B = d.bounds, n = B.size * HALF, c = canvas(n); c.fillStyle = '#000'; c.fillRect(0, 0, n, n); c.lineJoin = c.lineCap = 'round';
  const poly = (p, col) => { c.beginPath(); path(c, B, p); c.closePath(); c.fillStyle = col; c.fill(); };
  const stroke = (r, w, col) => { c.beginPath(); path(c, B, r.p); c.lineWidth = w * HALF; c.strokeStyle = col; c.stroke(); };
  const sides = (r, [a, b], col) => { const p = r.p, o = (b - a) / 2; c.strokeStyle = col; c.lineWidth = (a + b) * HALF; c.beginPath(); for (let i = 2; i < p.length; i += 2) { const L = Math.hypot(p[i] - p[i - 2], p[i + 1] - p[i - 1]); if (L < .05) continue; const x = -(p[i + 1] - p[i - 1]) / L * o, z = (p[i] - p[i - 2]) / L * o; path(c, B, [p[i - 2] + x, p[i - 1] + z, p[i] + x, p[i + 1] + z]); } c.stroke(); };
  for (const r of d.roads) if (r.g) sides(r, r.g, '#0f0');
  c.beginPath(); path(c, B, d.wall.outer); c.closePath(); c.lineWidth = 22 * HALF; c.strokeStyle = '#00f'; c.stroke(); // lawn at the foot of the wall
  poly(d.wall.outer, '#0f0');
  for (const a of d.areas) if (a.k === 'earth') poly(a.p, '#000');
  for (const a of d.areas) if (a.k === 'grass' || a.k === 'wood' || a.k === 'pitch') poly(a.p, '#00f');
  for (const a of d.areas) if (a.k === 'pave') poly(a.p, '#0f0'); else if (/park|court|yard/.test(a.k)) poly(a.p, '#f00');
  const soft = r => /sand|compacted|gravel|dirt|ground|unpaved/.test(r.s) || r.k === 'track' || r.k === 'path', sett = r => /sett|cobble|pebble/.test(r.s), top = r => sett(r) ? '#0ff' : /paving/.test(r.s) ? '#0f0' : /concrete/.test(r.s) ? '#f0f' : '#f00';
  for (const r of d.roads) if (r.e) sides(r, r.e, r.k === 'pedestrian' && sett(r) ? '#0ff' : '#0f0');
  for (const r of d.roads) if (!isCar(r.k) && r.k !== 'service' && !(r.e && !soft(r))) stroke(r, r.w, soft(r) ? '#000' : sett(r) ? '#0ff' : '#0f0');
  for (const r of d.roads) if (r.h) sides(r, r.h, top(r)); else if (r.k === 'service') stroke(r, r.w, top(r));
  for (const m of mouths(d)) { c.save(); c.beginPath(); c.arc((m.x - B.x0) * HALF, (m.z - B.z0) * HALF, m.r * HALF, 0, 7); c.clip(); c.lineCap = 'butt'; for (const r of m.walk) sides(r, r.e || [r.w / 2, r.w / 2], sett(r) ? '#0ff' : '#0f0'); c.restore(); }
  for (const a of d.areas) if (a.top) poly(a.p, '#0f0'); // paving that the paths marked across it do not interrupt
  return c.canvas;
}
