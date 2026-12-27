// Converts OpenStreetMap and IGN elevation data (data/raw) into public/world.json.
// Coordinates: metres from ORIGIN, x east, z south, y altitude above sea level.
import fs from 'node:fs';
import pc from 'polygon-clipping';
globalThis.window = globalThis.self = globalThis; // the straight-skeleton build only accepts a browser-like global
const { SkeletonBuilder } = (await import('straight-skeleton')).default;
await SkeletonBuilder.init();
const RAW = new URL('../data/raw/', import.meta.url);
const LAT0 = 43.0112, LON0 = -7.5575;
const KX = 111320 * Math.cos(LAT0 * Math.PI / 180), KZ = 111100;
const B = { x0: -920, z0: -920, size: 2048 };
const osm = JSON.parse(fs.readFileSync(new URL('osm.json', RAW))).elements;
const osm2 = JSON.parse(fs.readFileSync(new URL('osm2.json', RAW))).elements;
const osm4 = JSON.parse(fs.readFileSync(new URL('osm4.json', RAW))).elements; // street furniture; the query is in data/street.overpassql
const osm3 = JSON.parse(fs.readFileSync(new URL('osm3.json', RAW))).elements; // markets and public art
const pt = a => [(a.lon - LON0) * KX, -(a.lat - LAT0) * KZ];
const line = g => g.map(pt);
const r1 = v => Math.round(v * 10) / 10;
const flat = p => p.flatMap(q => [r1(q[0]), r1(q[1])]);
let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const same = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]) < 0.01;
const open = r => same(r[0], r.at(-1)) ? r.slice(0, -1) : r;
const area = r => { let s = 0; for (let i = 0; i < r.length; i++) { const a = r[i], b = r[(i + 1) % r.length]; s += a[0] * b[1] - b[0] * a[1]; } return s / 2; };
const inside = (p, r) => { let c = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const a = r[i], b = r[j]; if ((a[1] > p[1]) !== (b[1] > p[1]) && p[0] < (b[0] - a[0]) * (p[1] - a[1]) / (b[1] - a[1]) + a[0]) c = !c; } return c; };
const centroid = r => { let x = 0, z = 0; for (const p of r) { x += p[0]; z += p[1]; } return [x / r.length, z / r.length]; };
function rings(members, role) {
  const segs = members.filter(m => m.role === role && m.geometry).map(m => line(m.geometry)); const out = [];
  while (segs.length) {
    let cur = segs.shift();
    while (!same(cur[0], cur.at(-1))) {
      const i = segs.findIndex(s => same(s[0], cur.at(-1)) || same(s.at(-1), cur.at(-1)));
      if (i < 0) break;
      let s = segs.splice(i, 1)[0]; if (!same(s[0], cur.at(-1))) s = s.reverse();
      cur = cur.concat(s.slice(1));
    }
    if (same(cur[0], cur.at(-1)) && cur.length > 3) out.push(open(cur));
  }
  return out;
}

// ---- elevation
const asc = fs.readFileSync(new URL('dem.asc', RAW), 'latin1').split('\n');
const h0 = asc.findIndex(l => l.startsWith('ncols'));
const hd = Object.fromEntries(asc.slice(h0, h0 + 5).map(l => l.trim().split(/\s+/)).map(([k, v]) => [k, +v]));
let dem = Float32Array.from(asc.slice(h0 + 5, h0 + 5 + hd.nrows).flatMap(l => l.trim().split(/\s+/).map(Number)));
if (dem.length !== hd.ncols * hd.nrows) throw new Error('elevation grid size mismatch');
{ // the source is partly quantised to whole metres; a small blur removes the steps
  const W = hd.ncols, H = hd.nrows, k = [-4, -3, -2, -1, 0, 1, 2, 3, 4].map(i => Math.exp(-i * i / 6));
  for (const [dx, dy] of [[1, 0], [0, 1]]) {
    const o = new Float32Array(dem.length);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      let s = 0, w = 0;
      for (let i = -4; i <= 4; i++) { const X = x + dx * i, Y = y + dy * i; if (X < 0 || Y < 0 || X >= W || Y >= H) continue; s += dem[Y * W + X] * k[i + 4]; w += k[i + 4]; }
      o[y * W + x] = s / w;
    } dem = o;
  }
}
const demAt = (x, z) => {
  const u = (x / KX + LON0 - hd.xllcorner) / hd.cellsize - .5, v = hd.nrows - .5 - (LAT0 - z / KZ - hd.yllcorner) / hd.cellsize;
  const i = Math.max(0, Math.min(hd.ncols - 2, Math.floor(u))), j = Math.max(0, Math.min(hd.nrows - 2, Math.floor(v)));
  const a = Math.max(0, Math.min(1, u - i)), b = Math.max(0, Math.min(1, v - j)), W = hd.ncols;
  return (dem[j * W + i] * (1 - a) + dem[j * W + i + 1] * a) * (1 - b) + (dem[(j + 1) * W + i] * (1 - a) + dem[(j + 1) * W + i + 1] * a) * b;
};
const T = { x0: -1176, z0: -1144, step: 8, nx: 321, nz: 305 };
T.h = []; for (let j = 0; j < T.nz; j++) for (let i = 0; i < T.nx; i++) T.h.push(Math.round(demAt(T.x0 + i * 8, T.z0 + j * 8) * 100));

// ---- wall
const wallRel = osm.find(e => e.id === 1225220), loopWay = osm.find(e => e.id === 27067688);
const loop = open(line(loopWay.geometry));
const big = rs => rs.sort((a, b) => Math.abs(area(b)) - Math.abs(area(a)))[0];
const wOuter = big(rings(wallRel.members, 'outer')), wInner = big(rings(wallRel.members, 'inner'));
// Porta de San Pedro: the two round towers and the recess with the arch between them, from street photographs (the map draws the towers with few corners).
{ const near = p => Math.hypot(p[0] - 351, p[1] - 97) < 17 && p[1] < 107.5 && p[0] > 341 && p[1] > 85, i0 = wOuter.findIndex((p, i) => near(p) && !near(wOuter.at(i - 1))), n = wOuter.filter(near).length;
  const spline = q => q.slice(1, -2).flatMap((b, i) => { const a = q[i], c = q[i + 2], d = q[i + 3]; return [0, .25, .5, .75].map(t => [0, 1].map(k => .5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t * t + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t ** 3))); }).concat([q.at(-2)]), arc = q => spline([q[0], ...q, q.at(-1)]);
  const north = arc([[359.3, 86.2], [360.3, 87.9], [360.5, 89.8], [360, 91.5], [358.8, 93], [357.2, 94.1], [355.1, 94.8], [353.35, 94.6], [351.7, 94.1]]), south = arc([[349.1, 97.3], [350.1, 99], [350.6, 100.6], [350.5, 102.7], [349.8, 104.5], [348.6, 105.8], [347, 107], [345.1, 107.5], [343.3, 107.3], [341.3, 105.9]]), ring = [...north, ...south];
  if (i0 < 0 || !wOuter.slice(i0, i0 + n).every(near)) throw new Error('San Pedro: unexpected wall outline'); const first = wOuter[i0]; wOuter.splice(i0, n, ...(Math.hypot(first[0] - 359, first[1] - 86) < Math.hypot(first[0] - 342, first[1] - 106) ? ring : ring.reverse())); }
// Porta Miñá: the same from street photographs. The arch stands back between the towers.
{ const at = q => wOuter.reduce((m, p, i) => Math.hypot(p[0] - q[0], p[1] - q[1]) < Math.hypot(wOuter[m][0] - q[0], wOuter[m][1] - q[1]) ? i : m, 0), i = at([-244.1, 141.2]), j = at([-263.1, 117.7]);
  const soft = q => { const e = [q[0], ...q, q.at(-1)]; return e.slice(1, -2).flatMap((b, i) => { const a = e[i], c = e[i + 2], d = e[i + 3]; return [0, 1 / 3, 2 / 3].map(t => [0, 1].map(k => .5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t * t + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t ** 3))); }).concat([q.at(-1)]); };
  const ring = [...soft([[-244.1, 141.2], [-245.6, 141.1], [-247.4, 140.6], [-249.1, 139.5], [-250.4, 138], [-251.4, 135.9], [-251.6, 133.6], [-251.3, 131.6], [-250.4, 129.9], [-248.93, 128.1]]), ...soft([[-251.41, 125.63], [-252.5, 126.9], [-253.9, 128.1], [-255.9, 129], [-258.2, 129.3], [-260.7, 128.9], [-262.6, 127.8], [-263.9, 125.9], [-264.5, 123.6], [-264.4, 121.2], [-263.7, 118.9], [-262.9, 117.9]])];
  if (Math.abs(j - i) > 30 || Math.hypot(wOuter[i][0] + 244.1, wOuter[i][1] - 141.2) > .3 || Math.hypot(wOuter[j][0] + 263.1, wOuter[j][1] - 117.7) > .3) throw new Error('Porta Miñá: unexpected wall outline'); wOuter.splice(Math.min(i, j), Math.abs(j - i) + 1, ...(i < j ? ring : ring.reverse())); }
const WALL_H = 10;
const loopDense = []; // 4 m samples of the walk on top
for (let i = 0; i < loop.length; i++) { const a = loop[i], b = loop[(i + 1) % loop.length], n = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / 4)); for (let k = 0; k < n; k++) loopDense.push([a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n]); }
const base = loopDense.map(p => demAt(...p)), N = base.length;
const tops = base.map((_, i) => { let s = 0, w = 0; for (let k = -16; k <= 16; k++) { const g = Math.exp(-k * k / 100); s += base[(i + k + N) % N] * g; w += g; } return s / w + WALL_H; });
{ // Heights measured on photographs replace the rule above; between them the difference is interpolated along the walk.
  const along = [0]; for (let i = 0; i < N; i++) { const a = loopDense[i], b = loopDense[(i + 1) % N]; along.push(along[i] + Math.hypot(b[0] - a[0], b[1] - a[1])); }
  const T = along.pop(), M = fs.readFileSync(new URL('../data/wall.txt', import.meta.url), 'utf8').split('\n').filter(l => l && l[0] !== '#').map(l => { const [x, z, h] = l.split(' ').map(Number); let i = 0; loopDense.forEach((p, k) => { if (Math.hypot(p[0] - x, p[1] - z) < Math.hypot(loopDense[i][0] - x, loopDense[i][1] - z)) i = k; }); return [along[i], h - tops[i]]; }).sort((a, b) => a[0] - b[0]);
  for (let i = 0; i < N; i++) { let k = M.findIndex(m => m[0] > along[i]); if (k < 0) k = 0; const b = M[k], a = M[(k + M.length - 1) % M.length], L = (b[0] - a[0] + T) % T || T, t = ((along[i] - a[0] + T) % T) / L; tops[i] += a[1] + (b[1] - a[1]) * t; } }
const inWall = p => inside(p, wOuter) && !inside(p, wInner);
// Opening width and height in metres (and the rise of a flat arch) are visual estimates; positions and directions come from the map.
const SIZE = { 'Porta da Estación': [11, 7.6, 2.6], 'Porta de San Pedro': [3.6, 5.1], 'Porta Falsa': [3.4, 4.6], 'Porta do Bispo Izquierdo': [8, 6.2], 'Porta do Bispo Aguirre': [10, 8.15], 'Porta Miñá': [3.4, 5.4], 'Porta do Bispo Odoario': [13, 8.7, 6.5], 'Porta Nova': [5, 5.6], 'Porta de San Fernando': [9, 6.6], 'Porta de Santiago': [4.6, 4.7] };
const gates = osm.filter(e => e.tags?.historic === 'city_gate').map(e => {
  const p = e.geometry ? centroid(open(line(e.geometry))) : pt(e);
  let best, bd = 1e9;
  for (const w of osm) if (w.type === 'way' && w.tags?.tunnel === 'building_passage') { const g = line(w.geometry), d = Math.min(...g.map(q => Math.hypot(q[0] - p[0], q[1] - p[1]))); if (d < bd) { bd = d; best = g; } }
  let vx = best.at(-1)[0] - best[0][0], vz = best.at(-1)[1] - best[0][1]; const l = Math.hypot(vx, vz); vx /= l; vz /= l;
  const m = [(best[0][0] + best.at(-1)[0]) / 2, (best[0][1] + best.at(-1)[1]) / 2];
  const [w, h, rise] = SIZE[e.tags.name], pedro = e.tags.name === 'Porta de San Pedro'; let a = 0, b = 0; // extent of wall along the passage
  if (pedro) { vx = .85; vz = .5268; } const half = pedro || e.tags.name === 'Porta Miñá' ? w / 2 - .3 : w / 2 + 1; // its arch stands back between the towers
  for (let u = -half; u <= half; u += .5) for (let t = -14; t <= 14; t += .25) if (inWall([m[0] - vz * u + vx * t, m[1] + vx * u + vz * t])) { a = Math.min(a, t); b = Math.max(b, t); }
  a -= .35; b += .35;
  // Porta do Bispo Odoario crosses the street at a slant: both faces measured on the aerial photo, by the stone balls at the corners
  if (e.tags.name === 'Porta do Bispo Odoario') return { name: e.tags.name, x: -414.2, z: -61.6, vx: .988, vz: .1545, d: 7.1, w, h, rise, date: e.tags.start_date };
  return { name: e.tags.name, x: r1(m[0] + vx * (a + b) / 2), z: r1(m[1] + vz * (a + b) / 2), vx: +vx.toFixed(4), vz: +vz.toFixed(4), d: r1(b - a), w, h, rise, date: e.tags.start_date };
});
const rect = (g, w, d) => [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([s, t]) => [g.x - g.vz * w / 2 * s + g.vx * d / 2 * t, g.z + g.vx * w / 2 * s + g.vz * d / 2 * t]);
const PIER = 1.4;
const wallPolys = pc.difference([[wOuter, wInner]], ...gates.map(g => [rect(g, g.w + PIER * 2, g.d + 1)])).map(p => p.map(r => flat(open(r))));
const loopIds = new Set(loopWay.nodes);
const ramps = osm.filter(e => e.type === 'way' && e.tags?.highway && e.id !== 27067688 && e.id !== 453354485 && e.nodes.some(n => loopIds.has(n)) && (e.tags.highway === 'steps' || /ampa/.test(e.tags.name || '') || e.id === 453354486)).map(e => {
  let g = line(e.geometry); if (loopIds.has(e.nodes[0])) g = g.reverse();
  return { steps: e.tags.highway === 'steps' ? 1 : 0, p: flat(g), w: e.tags.highway === 'steps' ? 2.4 : 4 };
});

// ---- buildings
const cx = p => p[0] > B.x0 + 4 && p[0] < B.x0 + B.size - 4 && p[1] > B.z0 + 4 && p[1] < B.z0 + B.size - 4;
const raw = [], parts = [], places = [];
const HGT = { church: 11, cathedral: 13, chapel: 6, roof: 4, shed: 3, garage: 3, train_station: 8 };
for (const e of osm) {
  const t = e.tags || {}; if (!t.building && !t['building:part']) continue; if (e.id === 1225220 || t.building === 'ruins' || t.building === 'no') continue;
  const outs = e.type === 'way' ? [open(line(e.geometry))] : rings(e.members, 'outer'), ins = e.type === 'way' ? [] : rings(e.members, 'inner');
  for (const o of outs) {
    if (o.length < 3 || !cx(centroid(o)) || Math.abs(area(o)) < 4) continue;
    const lv = parseFloat(t['building:levels']) || 0; let h = parseFloat(t.height) || lv * 3;
    const sacred = /church|cathedral|chapel/.test(t.building || '') || t.amenity === 'place_of_worship';
    if (sacred) h = Math.max(h, Math.abs(area(o)) > 150 ? HGT.church : 5);
    if (e.id === 8010910) h = 12; if (e.id === 18129612) h = 9.6; if (e.id === 84660936) h = 8;
    if (t.name === 'Pazo Episcopal de Lugo') h = 8.6;
    { // Mercado Municipal: the street wall stands 3.2 m behind an arcade, which landmarks.js models along the mapped front
      const on = o.map(p => { const x = p[0] + 62.1, z = p[1] + 62.6, t = -.3128 * x - .9498 * z; return t > -.6 && t < 79.4 && Math.abs(.9498 * x - .3128 * z) < .5; });
      if (on.filter(Boolean).length > 1 && !(t.building === 'roof')) { o.forEach((p, i) => { if (on[i]) o[i] = [p[0] - .9498 * 3.2, p[1] + .3128 * 3.2]; }); h = Math.min(...o.map(p => p[1])) < -130 ? 13 : 10.2; } }
    if (!h) h = HGT[t.building] || (Math.abs(area(o)) < 25 ? 3 : 7);
    const k = sacred ? 'c' : e.id === 18129612 ? 't' : /warehouse|industrial|garage|shed|supermarket/.test(t.building || '') ? 'w' : t.building === 'roof' ? 'r' : 'h';
    const b = { h: k === 'w' || h < 4 ? Math.max(h, 3) : h + .8, k, o, ins: ins.filter(i => inside(i[0], o)), id: e.id, mat: t['building:material'], up: parseFloat(t.min_height) || (parseFloat(t['building:min_level']) || 0) * 3 }; // `up`: height at which an overhang or a room over a passage begins
    (t['building:part'] && !t.building ? parts : raw).push(b);
    if (t.name && t.name !== 'Caritas' && t.brand !== 'Caritas' && (sacred || t.historic || t.amenity === 'townhall')) places.push({ name: t.name, p: centroid(o), d: Math.sqrt(Math.abs(area(o))) * .6 + 12 });
  }
}
const grid = new Map(), key = (x, z) => (x >> 5) + ',' + (z >> 5);
parts.forEach(p => { const k = key(...centroid(p.o)); grid.has(k) ? grid.get(k).push(p) : grid.set(k, [p]); });
const buildings = []; let clipped = 0;
// `own`: not drawn as a building (the 1837 fort lies inside the Roman wall, the chapel is modelled in landmarks.js). `bare`: plain walls in one colour up to a common
// height above a reference point; landmarks.js adds the openings seen in photographs.
const OWN = new Set([1313552868, 1065939267, 372599256, 1579874101, 309312730, 309312731, 309312734, 309312747, 309312771, 379376309, 379376313, 379376353, 379376369, 379376376, 1393344230]), BARE = new Map([[372599251, { at: [-466.6, -32.9], h: 13, c: '#a9a69c' }], [372599337, { at: [-420.4, 2.1], h: 9.2, c: '#f3f1ea' }]]);
{ // the police station is mapped in three parts under one roof
  const ps = [372599251, 372599250, 372599244].map(i => parts.find(p => p.id === i)); const u = pc.union(...ps.map(p => [p.o])); if (u.length !== 1) throw new Error('police station parts do not join'); ps[0].o = open(u[0][0]); OWN.add(ps[1].id).add(ps[2].id);
}
let roofs = 0;
const thin = r => { // drop duplicate and collinear vertices
  let o = r.map(p => p.map(r1)), n;
  do { n = o.length; o = o.filter((p, i) => { if (o.length < 4) return true; const a = o[(i + o.length - 1) % o.length], b = o[(i + 1) % o.length]; if (Math.hypot(p[0] - a[0], p[1] - a[1]) < .3) return false; const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return Math.abs((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0])) / l > .12 || i % 2; }); } while (o.length < n);
  return o;
};
// `thin` removes every point of a finely rounded corner. Where that costs more than 3 m², one point per .5 m is kept first.
const tidy = r => { const t = thin(r); if (Math.abs(Math.abs(area(t)) - Math.abs(area(r))) < 3) return t; const o = []; for (const p of r) if (!o.length || Math.hypot(p[0] - o.at(-1)[0], p[1] - o.at(-1)[1]) >= .5) o.push(p); while (o.length > 3 && Math.hypot(o[0][0] - o.at(-1)[0], o[0][1] - o.at(-1)[1]) < .5) o.pop(); const u = thin(o); return Math.abs(Math.abs(area(u)) - Math.abs(area(r))) < Math.abs(Math.abs(area(t)) - Math.abs(area(r))) ? u : t; };
const wind = (r, ccw) => (area(r) > 0) === ccw ? r : r.slice().reverse();
const skeleton = (rs, max) => { // hipped roof: faces of the straight skeleton, third value is distance from the eave
  let s; try { s = SkeletonBuilder.buildFromPolygon(rs.map(r => [...r, r[0]])); } catch { return; }
  if (!s || !s.vertices.length) return; const t = Math.max(...s.vertices.map(v => v[2])); if (t > max || !(t > 0)) return;
  return { v: s.vertices.flatMap(v => v.map(r1)), p: s.polygons };
};
const late = []; // buildings the plain thinning would lose altogether; they go to the end of the list so that the numbers in data/facades.txt stay valid
const emit = (b, r, last) => {
  if (!last && !r.some(q => { const t = thin(q); return t.length > 2 && Math.abs(area(t)) > 1; })) { if (Math.abs(area(r[0])) > 12) late.push([b, r]); return; }
  r = r.map((q, i) => wind(tidy(q), i === 0)).filter(q => q.length > 2 && Math.abs(area(q)) > 1); if (!r.length) return;
  const roof = b.k !== 'r' && b.k !== 'w' && b.h > 3.5 && b.h < 26 && b.id !== 8010910 && b.id !== 84660936 ? skeleton(r, b.k !== 'h' ? 14 : inside(r[0][0], wInner) ? 22 : 9) : null;
  if (roof) roofs++;
  buildings.push({ h: r1(b.h), k: b.k, r: r.map(flat), ...(roof && { roof }), ...(b.id === 8010910 && { cat: 1 }), ...(b.id === 84660936 && { market: 1 }), ...(OWN.has(b.id) && { own: 1 }), ...(b.up >= 2.5 && b.h > b.up + 1.5 && { up: r1(Math.max(b.up, 3.2)) }), ...(BARE.has(b.id) && { bare: BARE.get(b.id) }) });
};
for (const b of raw) {
  const xs = b.o.map(p => p[0]), zs = b.o.map(p => p[1]), hit = [];
  for (let i = (Math.min(...xs) >> 5); i <= (Math.max(...xs) >> 5); i++) for (let j = (Math.min(...zs) >> 5); j <= (Math.max(...zs) >> 5); j++) for (const p of grid.get(i + ',' + j) || []) if (inside(centroid(p.o), b.o) && Math.abs(p.h - b.h) > .5) hit.push(p);
  if (!hit.length || b.id === 8010910 || b.id === 84660936) { emit(b, [b.o, ...b.ins]); continue; }
  try { for (const p of pc.difference([[b.o, ...b.ins]], ...hit.map(p => [p.o]))) if (Math.abs(area(open(p[0]))) > 3) emit(b, p.map(open)); clipped++; } catch { emit(b, [b.o, ...b.ins]); }
}
parts.forEach(p => emit({ ...p, k: 'h' }, [p.o, ...p.ins]));

{ // Círculo das Artes: the land register cuts it into four parts of different heights; landmarks.js models it as one building
  const o = wind(tidy(open(line(osm.find(e => e.id === 1323218518).geometry))), true), mine = buildings.filter(b => { const q = b.r[0], p = []; for (let i = 0; i < q.length; i += 2) p.push([q[i], q[i + 1]]); return b.k === 'h' && inside(centroid(p), o); }).sort((a, b) => Math.abs(area(open(b.r[0].reduce((l, v, i) => (i % 2 ? l.at(-1).push(v) : l.push([v]), l), [])))) - Math.abs(area(open(a.r[0].reduce((l, v, i) => (i % 2 ? l.at(-1).push(v) : l.push([v]), l), [])))));
  if (mine.length < 2) throw new Error('Círculo das Artes not found'); for (const b of mine) { delete b.roof; b.own = 1; } const b = mine[0]; delete b.own; b.r = [flat(o)]; b.h = 10.4; b.bare = { at: [58, 224], h: 10.4, c: '#b4c3b0', open: 1 }; }

// ---- streets and ground cover
const WID = { trunk: 11, trunk_link: 6, primary: 10, secondary: 9, tertiary: 7, tertiary_link: 5, residential: 6, living_street: 5, pedestrian: 5, service: 4, cycleway: 2.4, footway: 2, path: 1.6, track: 3, steps: 2.4 };
// The first area is the asphalt yard of the IES Xoán Montes (OSM way 309312707).
const roads = [], areas = [{ k: 'yard', p: [-405.4, -75.4, -389.7, -111.5, -376.7, -131.3, -354.0, -167.8, -315.7, -146.3, -311.3, -143.6, -316.6, -135.2, -324.0, -122.4, -325.4, -114.5, -325.7, -113.9, -326.1, -113.1, -326.9, -112.3, -327.8, -111.6, -328.8, -111.1, -328.7, -110.9, -328.6, -110.4, -328.5, -109.8, -328.6, -109.3, -328.9, -108.7, -329.2, -108.2, -329.7, -107.9, -330.4, -107.6, -335.2, -105.5, -353.6, -97.7, -365.9, -92.4, -384.1, -84.6, -389.0, -82.5, -389.2, -82.4, -389.5, -82.4, -389.9, -82.4, -390.2, -82.4, -390.6, -82.5, -390.7, -82.6, -391.0, -82.7, -391.0, -82.4, -391.0, -82.1, -391.2, -81.8, -391.4, -81.5, -391.6, -81.3, -398.2, -78.5] }], CAR = /trunk|primary|secondary|tertiary|residential|living/;
// Painted arrows: one string per direction, lanes separated by |, each lane any of l, s, r (left, straight on, right).
const arrows = v => v ? v.split('|').map(q => (/left/.test(q) ? 'l' : '') + (/through/.test(q) ? 's' : '') + (/right/.test(q) ? 'r' : '')).join('|') : '', turn = t => { const f = arrows(t['turn:lanes:forward'] || (t.oneway === 'yes' ? t['turn:lanes'] : '')), b = arrows(t['turn:lanes:backward']); return /[lsr]/.test(f + b) ? [f, b] : null; };
const near = p => p[0] > B.x0 - 60 && p[0] < B.x0 + B.size + 60 && p[1] > B.z0 - 60 && p[1] < B.z0 + B.size + 60;
for (const e of osm) {
  const t = e.tags || {}; if (e.type !== 'way' || !e.geometry) continue; const g = line(e.geometry); if (!g.some(near)) continue;
  const closed = same(g[0], g.at(-1));
  if (t.highway && !(closed && t.area === 'yes')) {
    if (e.id === 27067688 || (+t.layer >= 1 && t.highway === 'footway')) continue;
    if (+t.layer < 0 || t.tunnel === 'yes') continue;
    if (t.name === 'Rúa Dinán' && (t['parking:both'] || t['parking:right'])) { delete t['parking:both']; t['parking:right'] = 'diagonal'; t['parking:left'] = 'no_parking'; } // seen in 2025 street photos
    if (e.id === 372599254) { delete t['parking:both']; t['parking:right'] = 'parallel'; t.width = '8.3'; } // Rúa de Chantada: a row of parked cars by the police station in 2020 street photos
    const lanes = +t.lanes || 0;
    const side = (k, s) => t[`${k}:${s}`] ?? t[`${k}:both`], PARK = { parallel: 2.1, diagonal: 4.4, perpendicular: 4.8 }, known = ['left', 'right'].some(s => side('parking', s)), foot = s => t.sidewalk ? (t.sidewalk === 'both' || t.sidewalk === s ? 1 : 0) : side('sidewalk', s) === 'no' ? 0 : 1;
    // pk: width of the parking strip on the left and right of the way's direction; f: whether each side has a pavement
    roads.push({ ...(CAR.test(t.highway) ? { pk: ['left', 'right'].map(s => PARK[side('parking', s)] || 0), f: ['left', 'right'].map(foot) } : {}), k: t.highway, ...(CAR.test(t.highway) && parseFloat(t.width) > 1.5 ? { full: Math.min(24, parseFloat(t.width)) } : {}), ...(turn(t) ? { t: turn(t) } : {}), ...(+t['lanes:forward'] && +t['lanes:backward'] ? { lb: +t['lanes:backward'] } : {}), ...(['left', 'right'].some(s => side('parking', s) === 'no_parking') && ['left', 'right'].some(s => PARK[side('parking', s)]) ? { no: side('parking', 'left') === 'no_parking' ? 0 : 1 } : {}), w: known && lanes ? (lanes > 1 ? lanes * 3.3 : 3.6) : Math.max(WID[t.highway] || 3, lanes * 3.1), n: t.name || '', s: t.surface || '', o: t.oneway === 'yes' ? 1 : 0, ...(CAR.test(t.highway) && /shared_lane|^lane$/.test([t.cycleway, t['cycleway:both'], t['cycleway:right']].find(v => /lane/.test(v || '')) || '') ? { cy: t.oneway !== 'yes' && /lane/.test(t.cycleway || t['cycleway:both'] || '') ? 2 : 1 } : {}), l: lanes, p: flat(g) });
  } else if (closed) {
    const k = t.highway ? 'pave' : t.natural === 'water' || t.amenity === 'fountain' ? 'water' : /wood|scrub/.test(t.natural) || t.landuse === 'forest' ? 'wood' : /grass|meadow|orchard|farmland|greenfield/.test(t.landuse) || /park|garden|dog_park/.test(t.leisure) ? 'grass' : t.leisure === 'pitch' && (/basketball|multi|futsal|volleyball|skating/.test(t.sport) || /concrete|asphalt/.test(t.surface)) ? 'court' : t.leisure === 'pitch' || t.leisure === 'playground' ? 'pitch' : null;
    if (k && !t.building && !/chess/.test(t.sport)) areas.push({ k, p: flat(open(g)), ...(t.name ? { n: t.name } : {}) });
  }
}
// A park whose lawns are mapped one by one is compacted earth between them.
{ const mid = p => { let x = 0, z = 0; for (let i = 0; i < p.length; i += 2) { x += p[i]; z += p[i + 1]; } return [x * 2 / p.length, z * 2 / p.length]; }, within = (p, [x, z]) => { let c = false; for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) if ((p[i + 1] > z) !== (p[j + 1] > z) && x < (p[j] - p[i]) * (z - p[i + 1]) / (p[j + 1] - p[i + 1]) + p[i]) c = !c; return c; };
  const grass = areas.filter(a => a.k === 'grass'); let n = 0; for (const a of grass) if (grass.filter(b => b !== a && within(a.p, mid(b.p))).length >= 3) { a.k = 'earth'; n++; } console.log('parks with separate lawns', n); }
// In Praza Maior the earth ends at a kerb, measured on the PNOA aerial photo; between it and the town hall the ground is granite slabs.
{ const a = areas.find(a => a.k === 'earth' && a.n === 'Praza Maior'), kerb = [121.3, 169.1, 119.5, 164.4, 107.9, 127.2], i = a.p.indexOf(129.5), j = a.p.indexOf(116.5); if (i < 0 || j < i) throw new Error('Praza Maior has a new outline'); areas.push({ k: 'pave', top: 1, p: [107.9, 127.2, 119.5, 164.4, 121.3, 169.1, ...a.p.slice(i, j + 2)] }); a.p = [...a.p.slice(0, i), ...kerb, ...a.p.slice(j + 2)]; }
for (const e of osm2) if (e.type === 'way' && (e.tags.place === 'square' || e.tags.amenity === 'parking') && !e.tags.building && !/underground|multi/.test(e.tags.parking || '')) areas.push({ k: e.tags.place ? 'pave' : 'park', ...(e.tags.name ? { n: e.tags.name } : {}), p: flat(open(line(e.geometry))) });
const trees = osm.filter(e => e.type === 'node' && e.tags?.natural === 'tree').map(e => [...pt(e), 0]); for (const t of trees) if (t[0] > -388 && t[0] < -326 && Math.abs(t[1] + 79.8 + (t[0] + 386.6) * .43) < 2.5) t[2] = 3; // 3: young trees, planted when Rúa Montevideo and Rúa Bolaño Rivadeneira were repaved in 2025
for (let u = 9; u < 206; u += 13) if (u < 98 || u > 122) trees.push([-202.6 + .9183 * u - .396 * 3.3, -152.8 - .396 * u - .9183 * 3.3, 3]); // spacing estimated from one photograph
const footprints = new Map(); buildings.forEach(b => { const o = []; for (let i = 0; i < b.r[0].length; i += 2) o.push([b.r[0][i], b.r[0][i + 1]]); const k = key(...centroid(o)); footprints.has(k) ? footprints.get(k).push(o) : footprints.set(k, [o]); });
const built = p => { for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) for (const o of footprints.get(((p[0] >> 5) + i) + ',' + ((p[1] >> 5) + j)) || []) if (inside(p, o)) return true; return false; };
// Carriageway (h) and outer edge of the pavement (e) on each side in metres from the centreline, limited by the measured distance to the buildings.
for (const r of roads) if (r.pk || r.k === 'pedestrian') {
  const gaps = [[], []]; for (let i = 2; i < r.p.length; i += 2) { const ax = r.p[i - 2], az = r.p[i - 1], L = Math.hypot(r.p[i] - ax, r.p[i + 1] - az); if (L < 1) continue; const dx = (r.p[i] - ax) / L, dz = (r.p[i + 1] - az) / L; for (let m = Math.min(3, L / 2); m < L; m += 6) [-1, 1].forEach((s, k) => { let g = 1; while (g < 24 && !built([ax + dx * m - dz * g * s, az + dz * m + dx * g * s])) g += .4; gaps[k].push(g); }); }
  const q = (a, f) => a.length ? [...a].sort((x, y) => x - y)[Math.floor((a.length - 1) * f)] : 24;
  if (!r.pk) { const e = [0, 1].map(k => { const g = q(gaps[k], .7); return r1(g < 9 ? g + .8 : r.w / 2); }); if (e[0] > r.w / 2 || e[1] > r.w / 2) r.e = e; continue; } // pedestrian streets are paved up to the facades
  { const g = [0, 1].map(k => q(gaps[k], .7)); if (r.f[0] + r.f[1] && (g[0] < 15 || g[1] < 15)) r.g = [0, 1].map(k => r1(g[k] < 15 ? g[k] + .8 : 1)); } // paved ground up to buildings set further back, under any mapped lawn
  r.h = [0, 1].map(k => r1(Math.max(r.full ? 1 : 1.5, Math.min(r.full ? r.full / 2 : r.w / 2 + r.pk[k], q(gaps[k], .25) - (r.f[k] ? 1.3 : .3))))); r.e = [0, 1].map(k => { const g = q(gaps[k], .7); return r1(!r.f[k] ? r.h[k] : g < r.h[k] + 6.5 ? g + .8 : r.h[k] + 2.3); });
  r.pk = r.pk.map((v, k) => v && r.h[k] > v + 1.3 ? v : 0); delete r.f; delete r.full;
}
for (const a of areas.filter(a => a.k === 'wood')) {
  const o = []; for (let i = 0; i < a.p.length; i += 2) o.push([a.p[i], a.p[i + 1]]);
  const xs = o.map(p => p[0]), zs = o.map(p => p[1]);
  for (let x = Math.min(...xs); x < Math.max(...xs); x += 7) for (let z = Math.min(...zs); z < Math.max(...zs); z += 7) { const p = [x + rnd() * 5, z + rnd() * 5]; if (inside(p, o) && cx(p) && !built(p)) trees.push([...p, 1]); }
}
const nodes = f => [...osm, ...osm2].filter(e => e.type === 'node' && f(e.tags || {})).map(pt).filter(cx).map(p => p.map(r1));
const shops = osm2.filter(e => e.type === 'node' && (e.tags.shop || /cafe|bar|restaurant|pharmacy|bank/.test(e.tags.amenity || ''))).map(e => [...pt(e).map(r1), e.tags.amenity === 'pharmacy' ? 1 : /cafe|bar|restaurant/.test(e.tags.amenity || '') ? 2 : 0, e.tags.name || '']).filter(cx);
// Street name plates: on the wall nearest each end of a named street, a few metres from the corner, on both sides.
const plates = [], plateNames = []; {
  const G = 16, edges = new Map(), hang = new Map();
  for (const b of buildings) if (b.k !== 'r' && b.h > 4.5) { const p = b.r[0], n = p.length, hs = []; for (let i = 0; i < n; i += 2) hs.push(demAt(p[i], p[i + 1])); const band = Math.max(hs.reduce((a, c) => a + c, 0) / hs.length + 3.4, Math.max(...hs) + 2.7) + .3; /* just above the ground floor, below the first-floor windows */ for (let i = 0; i < n; i += 2) { const e = [p[i], p[i + 1], p[(i + 2) % n], p[(i + 3) % n], band], L = Math.hypot(e[2] - e[0], e[3] - e[1]); if (L < 3) continue; const seen = new Set(); for (let t = 0; t <= L; t += 4) { const k = Math.floor((e[0] + (e[2] - e[0]) * t / L) / G) + ',' + Math.floor((e[1] + (e[3] - e[1]) * t / L) / G); if (!seen.has(k)) { seen.add(k); (edges.get(k) || edges.set(k, []).get(k)).push(e); } } } }
  const wallAt = (x, z, dx, dz) => { let best = null, bd = 14; for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) for (const [ax, az, bx, bz, band] of edges.get((Math.floor(x / G) + i) + ',' + (Math.floor(z / G) + j)) || []) { const L = Math.hypot(bx - ax, bz - az), ux = (bx - ax) / L, uz = (bz - az) / L; if (uz * dx - ux * dz > -.75) continue; const t = Math.max(1.4, Math.min(L - 1.4, (x - ax) * ux + (z - az) * uz)), X = ax + ux * t, Z = az + uz * t, D = Math.hypot(X - x, Z - z), f = ((X - x) * dx + (Z - z) * dz) / D; if (D < bd && f > .75 && !built([X + uz * .8, Z - ux * .8])) { bd = D; best = [X, Z, Math.atan2(uz, -ux), band]; } } return best; };
  for (const r of roads) if (r.n && /residential|tertiary|secondary|primary|living|pedestrian/.test(r.k)) for (const rev of [0, 1]) {
    const q = []; for (let i = 0; i < r.p.length; i += 2) q.push([r.p[i], r.p[i + 1]]); if (rev) q.reverse(); let left = 8, at = null; for (let i = 1; i < q.length && !at; i++) { const L = Math.hypot(q[i][0] - q[i - 1][0], q[i][1] - q[i - 1][1]); if (L >= left) { const dx = (q[i][0] - q[i - 1][0]) / L, dz = (q[i][1] - q[i - 1][1]) / L; at = [q[i - 1][0] + dx * left, q[i - 1][1] + dz * left, dx, dz]; } left -= L; }
    if (at) for (const s of [-1, 1]) { const f = wallAt(at[0], at[1], -at[3] * s, at[2] * s), l = hang.get(r.n) || hang.set(r.n, []).get(r.n); if (!f || !cx(f) || l.some(p => Math.hypot(p[0] - f[0], p[1] - f[1]) < 28)) continue; l.push(f); let n = plateNames.indexOf(r.n); if (n < 0) n = plateNames.push(r.n) - 1; if (!plates.some(p => Math.hypot(p[0] - f[0], p[1] - f[1]) < 2.8)) plates.push([r1(f[0]), r1(f[1]), +f[2].toFixed(3), n, r1(f[3])]); }
  }
  console.log('plates', plates.length, 'street names', plateNames.length);
}

const restaurants = [...new Map([...osm, ...osm2].filter(e => e.tags?.amenity === 'restaurant' && e.tags.name && (e.type === 'node' || e.geometry)).map(e => [e.tags.name, { name: e.tags.name, p: e.type === 'node' ? pt(e) : centroid(open(line(e.geometry))) }])).values()].filter(e => cx(e.p)).map(e => ({ name: e.name, x: r1(e.p[0]), z: r1(e.p[1]) }));

// ---- monuments and street furniture at their mapped positions
const props = [];
for (const e of osm) {
  const t = e.tags || {}, c = e.type === 'node' ? pt(e) : e.geometry && e.type === 'way' ? centroid(open(line(e.geometry))) : null; if (!c || !cx(c) || c[1] > 1040) continue;
  const k = t.historic === 'wayside_cross' ? 'cross' : t.leisure === 'bandstand' ? 'bandstand' : t.amenity === 'fountain' ? 'fountain' : t.name === 'Unesco' ? 'obelisk' : t.memorial === 'statue' || t.memorial === 'bust' ? 'statue' : /stele|stone/.test(t.memorial || '') ? 'stele' : /Miliario/.test(t.description || '') ? 'stele' : null;
  if (k) props.push([k, ...c.map(r1), e.type === 'way' ? r1(Math.sqrt(Math.abs(area(open(line(e.geometry)))) / Math.PI)) : 0]);
}

const ART = { 296979760: ['eagle', 'Monumento ao Bimilenario'], 3255914454: ['augustus', 'Augusto e Paulo Fabio Máximo'], 3255914456: ['peludez', 'Familia Pelúdez'] };
for (const e of osm3) {
  if (e.type !== 'node' || e.tags?.tourism !== 'artwork' || !cx(pt(e))) continue; const p = pt(e), a = ART[e.id];
  if (a) { props.push([a[0], ...p.map(r1), 0]); places.push({ name: a[1], p, d: 12 }); }
  else if (!props.some(q => Math.hypot(q[1] - p[0], q[2] - p[1]) < 3)) props.push([/statue|bust/.test(e.tags.artwork_type || '') || /Romano|polbeira|Pimentel|Bimilenaria/.test(e.tags.name || '') ? 'statue' : 'stele', ...p.map(r1), 0]);
}
places.push({ name: 'Praza de Abastos', p: [-39, -81.5], d: 34 });

// ---- places to find
const seen = new Set();
for (const e of osm) if (/ruins|memorial/.test(e.tags?.historic) && /Romano|Romana|Unesco/.test(e.tags.name || '') && e.tags.memorial !== 'plaque') places.push({ name: e.tags.name === 'Unesco' ? 'Obelisco da UNESCO' : e.tags.name, p: e.geometry ? centroid(line(e.geometry)) : pt(e), d: 14 });
for (const e of osm2) if (/^Praza (do Campo|de Santa María|da Soidade)$/.test(e.tags?.name || '') && e.tags.place) places.push({ name: e.tags.name, p: centroid(open(line(e.geometry))), d: 16 });
const mz = roads.filter(r => r.n === 'Praza Maior'); if (mz.length) { const q = mz.flatMap(r => r.p); let x = 0, z = 0; for (let i = 0; i < q.length; i += 2) { x += q[i]; z += q[i + 1]; } places.push({ name: 'Praza Maior', p: [x / q.length * 2, z / q.length * 2], d: 30 }); }
const finds = places.filter(p => cx(p.p) && p.p[1] < 1060 && !seen.has(p.name) && seen.add(p.name)).map(p => ({ name: p.name, x: r1(p.p[0]), z: r1(p.p[1]), d: r1(p.d) }));

// ---- street furniture: [x, z, facing, flag]. Signs and lights stand at the right-hand kerb, facing the drivers they are meant for.
const street = {}; {
  const near = (p, ok, max = 12) => { let best = null, bd = max; for (const r of roads) if (ok(r)) for (let i = 2; i < r.p.length; i += 2) { const ax = r.p[i - 2], az = r.p[i - 1], ex = r.p[i] - ax, ez = r.p[i + 1] - az, l2 = ex * ex + ez * ez; if (!l2 || Math.min(Math.abs(ax - p[0]), Math.abs(r.p[i] - p[0])) > 150) continue; const t = Math.max(0, Math.min(1, ((p[0] - ax) * ex + (p[1] - az) * ez) / l2)), x = ax + ex * t, z = az + ez * t, D = Math.hypot(x - p[0], z - p[1]); if (D < bd) { const l = Math.sqrt(l2); bd = D; best = { r, x, z, dx: ex / l, dz: ez / l, D }; } } return best; };
  const car = r => !!r.pk, any = r => r.k !== 'steps' && r.k !== 'service', pick = f => osm4.filter(e => e.type === 'node' && f(e.tags || {})).map(e => ({ p: pt(e), t: e.tags })).filter(e => cx(e.p)), out = (x, z, a, f = 0) => [r1(x), r1(z), +a.toFixed(2), f];
  const kerbside = (list, both, flag = () => 0) => { const l = []; for (const { p, t } of list) { const n = near(p, car, 14); if (!n) continue; const dirs = n.r.o ? [1] : t.direction === 'backward' || t['traffic_signals:direction'] === 'backward' ? [-1] : t.direction === 'forward' || t['traffic_signals:direction'] === 'forward' ? [1] : both ? [1, -1] : [(p[0] - n.x) * -n.dz + (p[1] - n.z) * n.dx < 0 ? -1 : 1]; for (const s of dirs) { const o = n.r.h[s > 0 ? 1 : 0] + .55, x = n.x - n.dz * o * s, z = n.z + n.dx * o * s; if (!built([x, z]) && !l.some(q => Math.hypot(q[0] - x, q[1] - z) < 5)) l.push(out(x, z, Math.atan2(-n.dx * s, -n.dz * s), flag(n.r, t))); } } return l; };
  street.signals = kerbside(pick(t => t.highway === 'traffic_signals'), true, r => r.h[0] + r.h[1] > 6 ? 1 : 0); street.stop = kerbside(pick(t => t.highway === 'stop'), false); street.give = kerbside(pick(t => t.highway === 'give_way'), false);
  // stop and give-way nodes without a direction face the nearer end of their street, which is the junction
  street.bus = pick(t => t.highway === 'bus_stop').map(({ p, t }) => { const n = near(p, car, 20), a = n && n.D > .5 ? Math.atan2(n.x - p[0], n.z - p[1]) : 0; return out(...p, a, t.shelter === 'yes' ? 1 : 0); });
  const facing = f => pick(f).map(({ p }) => { const n = near(p, any, 15); return out(...p, n && n.D > .3 ? Math.atan2(n.x - p[0], n.z - p[1]) : 0); });
  street.bins = facing(t => t.amenity === 'waste_basket'); street.bikes = facing(t => t.amenity === 'bicycle_parking'); street.recycling = facing(t => t.amenity === 'recycling'); street.water = facing(t => t.amenity === 'drinking_water'); street.post = facing(t => t.amenity === 'post_box'); street.bollards = pick(t => t.barrier === 'bollard').map(({ p }) => out(...p, 0)); for (let t = 0; t < 48; t += 3.2) street.bollards.push(out(-516.4 + t * .919 + .8, -24.1 - t * .393 + 1.5, 0)); /* north side of Rúa de Chantada, from photographs */ street.benches = facing(t => t.amenity === 'bench');
  const lines = k => osm4.filter(e => e.type === 'way' && e.tags.barrier === k).map(e => [Math.min(3, parseFloat(e.tags.height) || 0), flat(line(e.geometry))]).filter(([, p]) => cx([p[0], p[1]])); street.hedges = lines('hedge'); street.walls = lines('wall'); street.fences = lines('fence');
  for (const e of osm4) if (e.type === 'way' && e.tags.natural === 'tree_row') { const g = line(e.geometry); let m = 0; for (let i = 1; i < g.length; i++) { const L = Math.hypot(g[i][0] - g[i - 1][0], g[i][1] - g[i - 1][1]); for (; m < L; m += 7) { const p = [g[i - 1][0] + (g[i][0] - g[i - 1][0]) * m / L, g[i - 1][1] + (g[i][1] - g[i - 1][1]) * m / L]; if (cx(p) && !built(p) && !trees.some(t => Math.hypot(t[0] - p[0], t[1] - p[1]) < 4)) trees.push([...p, 0]); } m -= L; } }
  console.log('street', Object.entries(street).map(([k, v]) => k + ' ' + v.length).join(', '));
}
const calming = [...osm, ...osm2].filter(e => e.type === 'node' && /bump|hump|table/.test(e.tags?.traffic_calming || '')).map(e => [pt(e), ['bump', 'hump', 'table'].findIndex(k => e.tags.traffic_calming.includes(k))]).filter(e => cx(e[0])).map(([p, k]) => [r1(p[0]), r1(p[1]), k]);
// Passages through buildings: the parts of each mapped way that lie inside a building, as lines. Those at the city gates are modelled with the wall.
const passages = []; { const boxes = buildings.filter(b => b.k !== 'r').map(b => { const r = b.r.map(q => { const o = []; for (let i = 0; i < q.length; i += 2) o.push([q[i], q[i + 1]]); return o; }), X = r[0].map(p => p[0]), Z = r[0].map(p => p[1]); return { r, x0: Math.min(...X), x1: Math.max(...X), z0: Math.min(...Z), z1: Math.max(...Z) }; }), covered = p => boxes.some(b => p[0] > b.x0 && p[0] < b.x1 && p[1] > b.z0 && p[1] < b.z1 && inside(p, b.r[0]) && !b.r.slice(1).some(h => inside(p, h)));
  for (const e of osm) if (e.type === 'way' && e.tags?.tunnel === 'building_passage' && e.geometry) { const g = line(e.geometry); if (!g.every(cx) || gates.some(q => g.some(p => Math.hypot(p[0] - q.x, p[1] - q.z) < 14))) continue;
    let run = null; const end = () => { if (run && run.length > 1 && Math.hypot(run.at(-1)[0] - run[0][0], run.at(-1)[1] - run[0][1]) > 1) passages.push(flat(run.filter((p, i) => !i || Math.hypot(p[0] - run[i - 1][0], p[1] - run[i - 1][1]) > .3)).map(r1)); run = null; };
    for (let i = 1; i < g.length; i++) { const [a, b] = [g[i - 1], g[i]], L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.ceil(L / .25)); let last = null; for (let k = 0; k <= n; k++) { const p = [a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n]; if (covered(p)) { if (!run) run = [p]; last = p; if (k === n) run.push(p); } else { if (run && last) run.push(last); end(); last = null; } } } end(); } }
console.log('passages', passages.length, JSON.stringify(passages));
for (const [b, r] of late) emit(b, r, true);
// Stairs beside Porta da Estación, missing from the map: position read off the aerial photo
ramps.push({ steps: 1, w: 2.4, p: [210.3, -176.9, 198.1, -188.6, 199.6, -190.2] });
// The map draws the inner parapet over Porta do Bispo Odoario as a sliver of wall across the passage; the gate has its own parapet, so those two corners are left out.
for (const p of wallPolys) for (const r of p) for (let i = r.length - 2; i >= 0; i -= 2) if (Math.hypot(r[i] + 408.6, r[i + 1] + 64.3) < .2 || Math.hypot(r[i] + 410.9, r[i + 1] + 56.2) < .2) r.splice(i, 2);
const world = { passages, calming, furniture: street, bounds: B, terrain: T, wall: { polys: wallPolys, inner: flat(wInner), outer: flat(wOuter), loop: loopDense.map((p, i) => [r1(p[0]), r1(p[1]), Math.round(tops[i] * 100) / 100]), pier: PIER }, gates, ramps, buildings, roads, areas, trees: trees.filter(cx).map(t => [r1(t[0]), r1(t[1]), t[2]]), crossings: nodes(t => t.highway === 'crossing' && t['crossing:markings'] !== 'no' && t.crossing !== 'unmarked'), lamps: nodes(t => t.highway === 'street_lamp'), benches: nodes(t => t.amenity === 'bench'), shops, plates, plateNames, restaurants, props, finds };
for (const [k, x, z] of props) if (k === 'bandstand') for (const b of buildings) if (Math.hypot(b.r[0][0] - x, b.r[0][1] - z) < 8) b.own = 1; // modelled in landmarks.js
// Pazo de San Marcos: the arcade in front of the entrance is open, so its footprint is taken out; landmarks.js models it. The yard walls of the old prison are modelled there too.
{ const b = world.buildings.find(b => Math.hypot(b.r[0][0] - 28.8, b.r[0][1] + 246.4) < .2), p = []; if (!b) throw new Error('Pazo de San Marcos not found'); for (let i = 0; i < b.r[0].length; i += 2) if (Math.hypot(b.r[0][i] - 55.8, b.r[0][i + 1] + 198.8) > .3 && Math.hypot(b.r[0][i] - 47, b.r[0][i + 1] + 213.3) > .3) p.push([b.r[0][i], b.r[0][i + 1]]); b.r = [flat(p)]; const roof = skeleton(p, 22); if (roof) b.roof = roof; else delete b.roof;
  const c = world.buildings.find(b => Math.hypot(b.r[0][0] - 203.1, b.r[0][1] - 332.2) < .2), e = world.buildings.find(b => Math.hypot(b.r[0][0] - 204.7, b.r[0][1] - 323.4) < .2); if (!c || !e) throw new Error('old prison not found'); c.own = e.own = 1; }
// Overhangs the map does not mark, measured on photographs: first corner, height at which they begin.
for (const [x, z, up] of [[72, 323.1, 6.9], [424.2, 197.3, 5.6], [-286.3, -124.6, 4.3], [-253.8, -138.3, 4.4], [-236.9, -144.6, 6.5], [-240.8, -130.8, 4.5]]) { const b = world.buildings.find(b => Math.hypot(b.r[0][0] - x, b.r[0][1] - z) < .2); if (!b) throw new Error('overhang not found'); b.up = up; }
// The old stone house on the Ronda stands forward of its neighbours over its whole width, measured on photographs; the map has only the balcony there.
{ const b = world.buildings.find(b => Math.hypot(b.r[0][0] + 51.9, b.r[0][1] - 345.3) < .2); if (!b) throw new Error('stone house on the Ronda not found'); b.r[0].splice(2, 12, -50.6, 332.6, -50.4, 331.3, -42.5, 330.6); }
// Two houses on the Ronda da Muralla that the map lacks: a blue-white one at the corner and the roofless ruin beside it, from the PNOA aerial photo and street photographs. They go at the end of the list.
world.buildings.push({ h: 16.9, k: 'h', r: [[286.3, -151.2, 299.6, -163.6, 305.6, -159, 291.7, -145.2]], roof: { v: [286.3, -151.2, 0, 299.6, -163.6, 0, 305.6, -159, 0, 291.7, -145.2, 0, 291.6, -150.7, 2.4, 302.6, -161.3, 2.4], p: [[0, 1, 5, 4], [1, 2, 5], [2, 3, 4, 5], [3, 0, 4]] } }, { h: 13, k: 'h', r: [[291.7, -145.2, 304.2, -156, 310.5, -148.4, 298.5, -137.9]] });
// By the Porta de San Pedro: the lane on the map is the ramp to the underground car park (src/carpark.js), with a paved walk along its east side; the plot behind is bare ground, not lawn.
{ const n = world.roads.findIndex(r => r.n === 'Carril das Flores' && r.p[0] === 366.2 && r.p[1] === 102.3), g = world.areas.findIndex(a => a.k === 'grass' && a.p[0] === 369.8 && a.p[1] === 105.3); if (n < 0 || g < 0) throw new Error('San Pedro: ramp or plot not found'); world.roads.splice(n, 1); world.areas.splice(g, 1); world.areas.push({ k: 'pave', p: [365.2, 104.5, 365.9, 100, 367.1, 96.1, 368.8, 92.2, 371.6, 98.2, 382.9, 82.1, 389.3, 72.5, 392.9, 65.8, 395.4, 69.4, 373.6, 104.3, 378, 107.3, 376, 110.1, 392.9, 121.4, 387, 126.5, 369.5, 110.9, 366.4, 107] }); }
// Opposite the Porta Falsa the map draws the front of three houses as one strip. From street photographs: a red and a blue house share the west part, a stone-clad building has the corner, and a white one follows on the side street.
{ const at = (x, z) => { const b = world.buildings.find(b => b.r[0][0] === x && b.r[0][1] === z); if (!b) throw new Error('houses at the Porta Falsa not found'); return b; }, strip = at(-4.7, -382.9), block = at(-4.5, -384.4), side = at(15.6, -377.8), draw = (b, p, ...holes) => { b.r = [p, ...holes]; const roof = skeleton([wind(p.reduce((q, v, i) => (i % 2 ? q[q.length - 1].push(v) : q.push([v]), q), []), true)], 22); if (roof) b.roof = roof; else delete b.roof; };
  draw(strip, [-4.7, -382.9, -4.5, -384.4, -3.6, -394, -3.1, -398.1, 8.4, -393.1, 8.3, -392.2, 9.6, -391.8, 9.4, -388.9, 8.9, -388.9, 8.7, -387, 7, -377, 5.1, -377.7, 1.5, -379.5, -.9, -380.6]);
  draw(block, [8.7, -387, 10.6, -386.9, 11, -388.8, 17.7, -388.3, 15.6, -377.8, 17.1, -377, 16.5, -373.5, 13.1, -374.8, 12.1, -375.2, 7, -377]); draw(side, [15.6, -377.8, 17.7, -388.3, 19.4, -388.2, 18.7, -384.6, 18.4, -383.2, 18.3, -382.2, 17.1, -377]); }
// Arcaded courtyard: its two wings are modelled in landmarks.js; about three in four of its slanted parking places are taken.
{ const at = (x, z, n) => { const b = world.buildings.find(b => b.r[0].length === n && Math.hypot(b.r[0][0] - x, b.r[0][1] - z) < .2); if (!b) throw new Error('building at ' + x + ',' + z + ' not found'); return b; };
  at(170.3, 271.9, 10).own = 1; world.furniture.hedges.push([1.9, [171.6, 271.8, 186.9, 314.6]]); // the strip in front of the long white building on Praza Mártires de Carral is a garden behind a hedge
  delete at(261.2, 243.2, 12).roof; } // gabled roof in landmarks.js
{ const b = world.buildings.find(b => Math.hypot(b.r[0][0] + 415.3, b.r[0][1] - 44.9) < .2); if (!b) throw new Error('lodge beside the Hogar de Santa María not found'); b.own = 1; } // modelled in landmarks.js
{ for (const [x, z] of [[101.9, 320.4], [136.3, 311.3]]) { const b = world.buildings.find(b => b.h < 4 && Math.hypot(b.r[0][0] - x, b.r[0][1] - z) < .2); if (!b) throw new Error('courtyard wing not found'); b.own = 1; }
  let s = 11; const R = () => (s = s * 16807 % 2147483647) / 2147483647; world.parked = []; for (const [x, z] of [[118.6, 330.5], [132.4, 325.5]]) for (const o of [-2.5, 2.5]) for (let i = 0; i < 10; i++) if (R() < .75) world.parked.push([r1(x + .39 * i * 3.2 + .92 * o), r1(z + .92 * i * 3.2 - .39 * o), o < 0 ? 1.37 : -1.77]); }
// Brown slate masonry of the building at the north end of Rúa Dinán, up to its eave (the rest is in data/fronts.json). Each piece: height, then its two ends.
for (const [h, ...p] of [[4.5, 402.5, 333, 399, 333.7], [4.3, 399, 333.7, 395.4, 334.5], [4, 395.4, 334.5, 391.8, 335.3], [3.8, 391.8, 335.3, 387.9, 336.1], [3.6, 387.8, 336.2, 384.5, 339.4], [3.6, 384.5, 339.4, 386, 348.9]]) world.furniture.walls.push([h, p, 1]);
// Walled garden on the Ronda da Muralla before the bend, from street photographs: the wall (its street side is in data/fronts.json), a willow and shrubs along the railings.
// Stone wall round the bus yard on Rúa Cidade de Vigo, from photographs and the aerial photo
world.areas.push({ k: 'yard', p: [290, 300, 343, 277.5, 359.5, 301, 360.6, 318, 359.5, 334, 358, 341.5, 314, 356, 303, 352.4, 297.5, 343.5, 291, 330, 289, 312] });
world.furniture.walls.push([2.2, [-301.7, -115.4, -290.6, -120.1]]); // garden wall on Rúa Montevideo
world.furniture.walls.push([3.5, [291.5, 299.6, 343.2, 276.9], 1], [2.6, [343.2, 276.9, 359.4, 301]]);
{ const at = (s, d) => [r1(316.7 + .56 * s + .829 * d), r1(-116.3 + .829 * s - .56 * d)]; world.furniture.walls.push([1.5, [...at(.2, .35), ...at(28, .35)]]); world.trees.push([...at(13.5, 4.5), 0]); }
{ const b = world.buildings.find(b => Math.hypot(b.r[0][0] - 482.2, b.r[0][1] - 1082.4) < .2); if (!b) throw new Error('San Francisco Xavier not found'); b.own = 1; } // modelled in landmarks.js
// On the glazed block of the Ronda da Muralla the map marks the gallery as a block of its own down to the ground; it starts 4.5 m up, so data/fronts.json models it and the block moves inside the house.
{ const b = world.buildings.find(b => b.r[0].length === 8 && Math.hypot(b.r[0][0] - 190.2, b.r[0][1] + 233) < .2); if (!b) throw new Error('gallery on the Ronda not found'); const move = v => v.map((x, i) => r1(x + (i % 2 ? -2.2 : 2))); b.r[0] = move(b.r[0]); if (b.roof) b.roof.v = b.roof.v.map((x, i) => i % 3 === 0 ? r1(x + 2) : i % 3 === 1 ? r1(x - 2.2) : x); }
// Rúa do Bispo Aguirre: the walking line runs in the clear lane west of the benches, and a tree stands in the hollow of each bench (see src/aguirre.js).
{ const at = (s, t) => [r1(65.2 + .278 * s + .961 * t), r1(312.75 + .961 * s - .278 * t)], r = world.roads.find(r => r.n === 'Rúa do Bispo Aguirre' && r.p.some((x, i) => i % 2 === 0 && Math.hypot(x - 63.1, r.p[i + 1] - 304) < .3) && r.p.some((x, i) => i % 2 === 0 && r.p[i + 1] > 400)); if (!r) throw new Error('Rúa do Bispo Aguirre not found');
  const i = r.p.findIndex((x, i) => i % 2 === 0 && Math.hypot(x - 63.1, r.p[i + 1] - 304) < .3), mid = [at(84, -2.3), at(-3, -2.3)]; r.p.splice(i, 0, ...(i && r.p[1] > r.p[i + 1] ? mid : mid.reverse()).flat()); r.e = [7, 8.4];
  for (let k = 0; k < 6; k++) world.trees.push([...at(k * 14.3, 0), 4]); }
// Garden beside San Roque: evergreens at the places measured from street photographs (see src/evergreens.js). They stand in for the mapped trees at the same places.
{ world.evergreens = [[427, 167, 0, 12.3, 2.5], [433.9, 181.5, 0, 13.3, 2.7], [440.2, 186.7, 0, 12.8, 2.4], [417, 152.5, 1, 2.6, 1.7], [421.5, 157.5, 1, 2.9, 2.3], [424.3, 161, 1, 2.8, 2.2], [438.3, 193.8, 1, 2.6, 1.6], [449.6, 217.5, 1, 3, 2], [451.6, 221.5, 1, 2.4, 1.6], [456.6, 212.4, 2, 9.5, 2.6], [457.8, 226.3, 2, 8.2, 2.6]];
  const gone = [[426.2, 163.6], [433.9, 179.1], [440.2, 186.7], [454.8, 214.2], [457.8, 226.3], [446.6, 195.1]], n = world.trees.length; world.trees = world.trees.filter(t => !gone.some(g => Math.hypot(t[0] - g[0], t[1] - g[1]) < .2)); if (n - world.trees.length !== gone.length) throw new Error('garden trees not found');
  // The tall conifer at the north end of Rúa Dinán.
  { const i = world.trees.findIndex(t => Math.hypot(t[0] - 375.8, t[1] - 364.1) < .2); if (i < 0) throw new Error('conifer in Rúa Dinán not found'); world.trees.splice(i, 1); world.evergreens.push([375.8, 364.1, 0, 14, 3.1]); }
  world.trees.push([442.7, 200.5, 4], [453.5, 224.2, 4]);
  // Rúa do Moucho: a dry-stone wall closes the north side of its first stretch, two more stand in front of roofless plots, and no tree stands in the lane.
  world.furniture.walls.push([3.7, [-222.3, 146.3, -204.1, 170.2]], [4.8, [-187.8, 184.9, -181.9, 192.1, -185.4, 195.5, -180.8, 200.8]], [5.8, [-190.4, 172.8, -192.5, 174.3, -197.6, 178.5, -192.8, 182.9]]); world.trees = world.trees.filter(t => Math.hypot(t[0] + 185.6, t[1] - 193.4) > .2);
  // The row along the wall on the Ronda beside Rúa do Moucho is cut into wide bowls.
  const row = t => t[0] > -235 && t[0] < -157 && t[1] > 151 && t[1] < 248 && Math.abs((t[0] + 158.3) * .78 - (t[1] - 247) * .625) < 3.5, cut = world.trees.filter(row); if (cut.length !== 17) throw new Error('17 trees expected on the Ronda, found ' + cut.length); world.trees = world.trees.filter(t => !row(t)); cut.forEach((t, i) => world.evergreens.push([t[0], t[1], 3, r1(4.7 + (i * 7 % 5) * .15), r1(2.7 + (i * 3 % 4) * .15)])); }
// Ronda da Muralla by Cortiña da Cerca: the square before the office building is paved, with a strip of lawn towards the houses, shrubs beside the garage and olive trees in planters (see src/square.js).
world.areas.push({ k: 'pave', p: [64.7, -341, 98, -310.8, 110, -341, 103.8, -346.3, 81, -365.9, 72.5, -371.5, 66.5, -363, 60.5, -354.5] }, { k: 'grass', p: [100, -313, 106, -307.6, 111.4, -306.9, 122.4, -320.4, 117.2, -334.8, 110, -341] });
world.evergreens.push(...[[68.5, -364.6], [70.2, -366.9], [72, -369.3], [74, -371.6], [76.2, -374]].map(([x, z], i) => [x, z, 1, 1.5 + i % 2 * .3, 1.35]), ...[[78.5, -332.5], [82.2, -329.1], [86.3, -325.4], [90.4, -321.7]].map(([x, z]) => [x, z, 4, 2.7, .8]));
// Shrubs behind the railings of the walled garden further along the Ronda.
for (const s of [2, 3.7, 5.4, 14.2, 22.2, 23.9, 25.8]) world.evergreens.push([r1(316.7 + .56 * s + 1.58), r1(-116.3 + .829 * s - 1.06), 1, 3.3, 1.25]);
// Rúa da Raíña: the mapped trees are a row of evergreen magnolias (street photographs).
{ const row = t => t[0] > 80 && t[0] < 140 && t[1] > -66 && t[1] < 105, cut = world.trees.filter(row); if (cut.length !== 18) throw new Error('18 trees expected in Rúa da Raíña, found ' + cut.length); world.trees = world.trees.filter(t => !row(t)); cut.forEach((t, i) => world.evergreens.push([t[0], t[1], 5, r1(5.6 + (i * 7 % 5) * .3), r1(1.7 + (i * 3 % 4) * .12)])); }
// Buildings that overlap the Roman wall on the map are cut back to its face. The list keeps its order: data/facades.txt refers to positions in it.
{ let cut = 0; const pairs = r => { const o = []; for (let i = 0; i < r.length; i += 2) o.push([r[i], r[i + 1]]); return o; }, polys = world.wall.polys.map(p => p.map(pairs)), box = polys.map(p => { const X = p[0].map(q => q[0]), Z = p[0].map(q => q[1]); return [Math.min(...X), Math.min(...Z), Math.max(...X), Math.max(...Z)]; });
  for (const b of world.buildings) { if (b.own || b.cat || b.market || b.bare) continue; const o = pairs(b.r[0]), near = polys.filter((_, i) => { const [x0, z0, x1, z1] = box[i]; return o.some(p => p[0] > x0 && p[0] < x1 && p[1] > z0 && p[1] < z1); }); if (!near.length || !near.some(p => o.some(q => inside(q, p[0]) && !p.slice(1).some(h => inside(q, h))))) continue;
    let left; try { left = pc.difference([o, ...b.r.slice(1).map(pairs)], ...near); } catch { continue; } left = left.map(p => p.map((r, i) => wind(tidy(open(r)), i === 0)).filter(r => r.length > 2 && Math.abs(area(r)) > 1)).filter(p => p.length).sort((p, q) => Math.abs(area(q[0])) - Math.abs(area(p[0])));
    cut++; if (!left.length || Math.abs(area(left[0][0])) < 6) { b.own = 1; continue; } b.r = left[0].map(flat); if (b.roof) { const roof = skeleton(left[0], 22); if (roof) b.roof = roof; else delete b.roof; } }
  console.log('buildings cut back to the Roman wall', cut); }
// The map data holds some buildings twice. The copy without a facade description is not drawn; it stays in the list because data/facades.txt refers to positions in it.
{ const told = new Set(fs.readFileSync(new URL('../data/facades.txt', import.meta.url), 'utf8').split('\n').map(l => parseInt(l)).filter(n => n >= 0)), seen = new Map(); let twice = 0;
  const shape = r => { let A = 0, x = 0, z = 0; for (let i = 0; i < r.length; i += 2) { const j = (i + 2) % r.length, c = (r[i] - r[0]) * (r[j + 1] - r[1]) - (r[j] - r[0]) * (r[i + 1] - r[1]); A += c / 2; x += (r[i] + r[j] - 2 * r[0]) * c / 6; z += (r[i + 1] + r[j + 1] - 2 * r[1]) * c / 6; } return { A: Math.abs(A), x: r[0] + x / A, z: r[1] + z / A }; };
  world.buildings.forEach((b, i) => { if (b.own) return; const q = { ...shape(b.r[0]), b, i }, X = Math.round(q.x), Z = Math.round(q.z); let old; for (let a = -1; a <= 1; a++) for (let c = -1; c <= 1; c++) for (const o of seen.get(X + a + ',' + (Z + c)) || []) if (!o.b.own && Math.hypot(o.x - q.x, o.z - q.z) < .5 && Math.abs(o.A - q.A) < .03 * q.A) old = o;
    if (old) { const worth = o => (o.b.bare || o.b.cat || o.b.market ? 4 : 0) + (told.has(o.i) ? 2 : 0) + (o.b.roof ? 1 : 0); (worth(q) > worth(old) ? old : q).b.own = 1; twice++; } const k = X + ',' + Z; (seen.get(k) || seen.set(k, []).get(k)).push(q); });
  console.log('buildings mapped twice', twice);
  // Wall-visible landmarks modelled in src/landmarks.js stay in world.buildings (preserving indices) with own=1.
  const WALL_OWN = [[126.7, -383.6, 4], [150.7, -386.7, 3], [139, -394.9, 3], [126.6, -403.4, 3], [236.8, 341.2, 4], [231.2, 334.7, 4], [-313.3, 129.1, 4], [472.3, 232.3, 5]];
  let wOwn = 0; world.buildings.forEach(b => { const q = shape(b.r[0]); if (WALL_OWN.some(([x, z, r]) => Math.hypot(q.x - x, q.z - z) < r && q.A > 150)) { b.own = 1; wOwn++; } });
{ const b = world.buildings.find(b => Math.hypot(b.r[0][0] + 64.5, b.r[0][1] - 186.9) < .2); if (!b) throw new Error('house steps on Praza de Santa María not found'); b.own = 1; } // steps to a door, modelled in landmarks.js
// Of the raised parts only shallow ones against a wall are drawn above the street. For the others the map has no ground floor of their own, so they are drawn down to the ground.
{ const ring = r => { const o = []; for (let i = 0; i < r.length; i += 2) o.push([r[i], r[i + 1]]); return o; }, low = world.buildings.filter(b => !b.up && !b.own && b.k !== 'r').map(b => ring(b.r[0])), box = low.map(r => [Math.min(...r.map(p => p[0])), Math.min(...r.map(p => p[1])), Math.max(...r.map(p => p[0])), Math.max(...r.map(p => p[1]))]);
  const solid = p => low.some((r, i) => p[0] >= box[i][0] && p[0] <= box[i][2] && p[1] >= box[i][1] && p[1] <= box[i][3] && inside(p, r)); let kept = 0;
  for (const b of world.buildings) { if (!b.up) continue; const r = ring(b.r[0]); let P = 0, held = 0; r.forEach((p, i) => { const q = r[(i + 1) % r.length], L = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1, nx = (q[1] - p[1]) / L, nz = -(q[0] - p[0]) / L; P += L; for (const t of [.1, .3, .5, .7, .9]) if (solid([p[0] + (q[0] - p[0]) * t + nx * .4, p[1] + (q[1] - p[1]) * t + nz * .4])) held += L / 5; });
    if (b.r.length > 1 || 2 * Math.abs(area(r)) / P > 1.8 || held < .33 * P) delete b.up; else kept++; }
  console.log('overhangs above the street', kept);
  // On Rúa Montevideo these two turn the corner, so the rule above leaves them out; street photographs show shops set back beneath them.
  for (const [x, z, up] of [[-230.8, -149.4, 4.2], [-226, -136.2, 4]]) { const b = world.buildings.find(b => Math.hypot(b.r[0][0] - x, b.r[0][1] - z) < .2 && b.h < 17); if (!b) throw new Error('overhang on Rúa Montevideo not found'); b.up = up; }
  const porch = world.buildings.find(b => Math.hypot(b.r[0][0] + 229.4, b.r[0][1] - 121.3) < .2); if (!porch) throw new Error('house on columns not found'); porch.up = 2.75; porch.h = 6.2;
  for (const [x, z] of [[-311.1, 99.9], [-313.6, 103.3]]) { const b = world.buildings.find(b => b.r[0][0] === x && b.r[0][1] === z); if (!b) throw new Error('old house on the Ronda not found'); b.own = 1; } // one gabled house, modelled in landmarks.js
  // Rúa do Carme: one surface of granite slabs from the Ronda past the chapel, the exhibition hall behind its fence, and ivy on the chapel's corner. From street photographs and the PNOA aerial photo.
  { const streets = world.roads.filter(r => r.n === 'Rúa do Carme' && r.s === 'asphalt'), hall = world.buildings.find(b => b.r[0][0] === -293.9 && b.r[0][1] === 151.1); if (!streets.length || !hall) throw new Error('Rúa do Carme not found'); for (const r of streets) r.s = 'paving_stones'; hall.own = 1;
    const lane = world.roads.find(r => r.n === 'Rúa do Vicedo' && r.p[0] === -302.4 && r.p[1] === 144.1), path = world.roads.find(r => r.k === 'footway' && r.p.length === 4 && r.p[0] === -291 && r.p[1] === 124.4); if (!lane || !path) throw new Error('streets at the chapel not found'); lane.p.splice(0, 4, -299.3, 149.8); path.p.splice(2, 2, -288, 128.4); // both end at the edge of the slabs
    world.areas.push({ k: 'pave', p: [-271.5, 121.5, -277.7, 121.7, -288.3, 128, -300.7, 134.3, -300.5, 136.9, -311, 143.9, -321.7, 151, -335, 158.3, -335, 168, -321.7, 160.3, -303, 149.4, -298, 148, -278, 138, -272.1, 135.3, -266.9, 133] });
    world.furniture.walls.push([4, [-278.2, 138.9, -280.6, 140.1]]); world.furniture.fences.push([1.6, [-280.8, 140.2, -296.6, 148.1, -283.2, 174.6]]); world.evergreens.push([-313.4, 142.9, 0, 7.6, 1.9], [-315.9, 144.7, 0, 6.3, 1.7]); }
  { const q = world.furniture.walls.find(w => w[1][0] === -322.6 && w[1][1] === 84.8); if (!q) throw new Error('plot wall on the Ronda not found'); q[0] = 1.95; }
  const front = world.buildings.find(b => b.r[0][0] === -233.4 && b.r[0][1] === 125.1 && b.r[0].length === 20), tall = world.buildings.find(b => b.r[0][0] === -232.6 && b.r[0][1] === 128.6 && b.r[0].length === 22); if (!front || !tall) throw new Error('house no. 15 not found'); // the map lets the tall house behind reach through no. 15 in a slot 1 m wide
  for (const b of [front, tall]) { const i = b.r[0].findIndex((v, k) => k % 2 === 0 && v === (b === front ? -230.4 : -231.4) && b.r[0][k + 1] === (b === front ? 124.2 : 124.7)); if (i < 0) throw new Error('slot not found'); b.r[0].splice(i, 4); delete b.roof; } } // inside the Porta Miñá, from street photographs
  console.log('wall-landmark own flags set', wOwn); }
// Walls and fences stop where a street or path crosses them and in front of the city gates. The walls around the cathedral's west doors are low.
{ let cuts = 0; const F = world.furniture, mouths = gates.map(g => ({ w: g.w + 2, p: [g.x - g.vx * 16, g.z - g.vz * 16, g.x + g.vx * 16, g.z + g.vz * 16] })); for (const k of ['walls', 'fences', 'hedges']) F[k] = F[k].flatMap(([h, p]) => { if (k === 'walls' && !h && Math.hypot(p[0] + 105, p[1] - 232) < 32) h = .5; const at = [0]; for (let i = 2; i < p.length; i += 2) at.push(at.at(-1) + Math.hypot(p[i] - p[i - 2], p[i + 1] - p[i - 1])); const gaps = [];
    for (const r of [...world.roads, ...mouths]) for (let j = 2; j < r.p.length; j += 2) { const [cx, cz, dx, dz] = r.p.slice(j - 2, j + 2); for (let i = 2; i < p.length; i += 2) { const [ax, az, bx, bz] = p.slice(i - 2, i + 2); if (Math.max(ax, bx) < Math.min(cx, dx) || Math.min(ax, bx) > Math.max(cx, dx) || Math.max(az, bz) < Math.min(cz, dz) || Math.min(az, bz) > Math.max(cz, dz)) continue;
        const ex = bx - ax, ez = bz - az, fx = dx - cx, fz = dz - cz, D = ex * fz - ez * fx; if (!D) continue; const s = ((cx - ax) * fz - (cz - az) * fx) / D, t = ((cx - ax) * ez - (cz - az) * ex) / D; if (s < 0 || s > 1 || t < 0 || t > 1) continue; const L = Math.hypot(ex, ez), half = Math.min(8, (r.w / 2 + .4) * L * Math.hypot(fx, fz) / Math.abs(D)), m = at[i / 2 - 1] + s * L; gaps.push([m - half, m + half]); } }
    if (!gaps.length) return [[h, p]]; gaps.sort((a, b) => a[0] - b[0]); cuts += gaps.length; const out = [], point = m => { let i = 1; while (i < at.length - 1 && at[i] < m) i++; const t = (m - at[i - 1]) / (at[i] - at[i - 1] || 1); return [p[i * 2 - 2] + (p[i * 2] - p[i * 2 - 2]) * t, p[i * 2 - 1] + (p[i * 2 + 1] - p[i * 2 - 1]) * t].map(v => Math.round(v * 10) / 10); }; let from = 0;
    for (const [a, b] of [...gaps, [at.at(-1), 0]]) { if (a - from > .6) { const q = [...point(from)]; at.forEach((m, i) => { if (m > from + .05 && m < a - .05) q.push(p[i * 2], p[i * 2 + 1]); }); out.push([h, [...q, ...point(a)]]); } from = Math.max(from, b); } return out; }); console.log('openings in walls and fences', cuts); }
for (const p of world.props) if (p[0] === 'cross' && Math.hypot(p[1] + 23, p[2] - 193.3) < 1) { p[1] = -21.9; p[2] = 189.5; } // photographs show the cross about 3 m clear of the cathedral's buttresses
fs.writeFileSync(new URL('../public/world.json', import.meta.url), JSON.stringify(world));
console.log({ buildings: buildings.length, clipped, roofs, roads: roads.length, areas: areas.length, trees: world.trees.length, wallPolys: wallPolys.length, crossings: world.crossings.length, lamps: world.lamps.length, benches: world.benches.length, props: props.length, shops: shops.length, MB: (fs.statSync(new URL('../public/world.json', import.meta.url)).size / 1e6).toFixed(2) });
console.log(gates.map(g => `${g.name} ${g.x},${g.z} depth ${g.d}`).join('\n')); console.log(finds.map(f => `${f.name} ${f.x},${f.z}`).join('\n')); console.log(ramps.map(r => r.steps + ' ' + r.p.join(',')).join('\n'));
console.log('Praza Maior ways', mz.map(r => r.p.map(Math.round).join(',')));
