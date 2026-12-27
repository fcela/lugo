// Building fronts measured on street photographs (Panoramax, CC BY-SA 4.0). Each front is made twice from the same measurements:
// the photorealistic style shows the straightened photo, with windows and doors set back and balcony slabs set forward;
// the artistic style shows a model in the game's own materials, with every opening where the photo has it. Fronts without `file` are only modelled.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { surface } from './assets.js';
import { markPane, pane } from './glass.js';
import list from '../data/fronts.json';
const near = (a, x, z) => Math.hypot(a[0] - x, a[1] - z) < .35;
// Is this wall, from (ax, az) to (bx, bz), covered by a measured front?
export const photographed = (ax, az, bx, bz) => list.some(({ line: l }) => l.some((p, i) => i && (near(l[i - 1], ax, az) && near(p, bx, bz) || near(l[i - 1], bx, bz) && near(p, ax, az))));
const sorted = a => [...new Set(a)].sort((p, q) => p - q);
// Places points of a front: u to the right and v down in photo pixels, d metres in front of the wall.
function frame(f, w) {
  const l = f.line, len = [0]; for (let i = 1; i < l.length; i++) len.push(len[i - 1] + Math.hypot(l[i][0] - l[i - 1][0], l[i][1] - l[i - 1][1]));
  const [W, H] = f.size, L = len.at(-1), top = Math.min(...l.map(p => w.terrain(...p))) + f.height + (f.lift || 0), corners = len.map(v => v / L * W);
  const dir = s => { let k = 1; while (k < l.length - 1 && corners[k] < s) k++; const a = l[k - 1], b = l[k], e = len[k] - len[k - 1]; return [a, (b[0] - a[0]) / e, (b[1] - a[1]) / e, len[k - 1]]; }; // the stretch of wall that `s` lies on
  const mitre = l.map((p, k) => { if (!k || k === l.length - 1) return null; const n = [k - 1, k].map(i => { const e = len[i + 1] - len[i]; return [-(l[i + 1][1] - l[i][1]) / e, (l[i + 1][0] - l[i][0]) / e]; }), c = 1 + n[0][0] * n[1][0] + n[0][1] * n[1][1]; return c > .3 && [(n[0][0] + n[1][0]) / c, (n[0][1] + n[1][1]) / c]; }); // where two stretches meet, both end on the same line
  const at = (u, v, d, s = u) => { const k = corners.findIndex((c, i) => mitre[i] && Math.abs(c - u) < .01); if (k > 0) return [l[k][0] + mitre[k][0] * (d + .3), top - v / H * f.height, l[k][1] + mitre[k][1] * (d + .3)]; const [a, dx, dz, o] = dir(s), t = u / W * L - o; return [a[0] + dx * t - dz * (d + .3), top - v / H * f.height, a[1] + dz * t + dx * (d + .3)]; };
  return { W, H, L, corners, dir, at, mx: L / W, my: f.height / H };
}
// The wall as a grid of cells, each at its own depth. `uv` gives the texture position, `mat` the material's name.
function wall(F, rects, uv, mat, cuts = [], deep = false) { // cuts: heights where the wall changes material; deep: the texture runs on round the sides of a recess, where a photo repeats its edge
  const out = {}, us = sorted([0, F.W, ...F.corners, ...rects.flatMap(r => [r[0], r[2]])]), vs = sorted([0, F.H, ...cuts, ...rects.flatMap(r => [r[1], r[3]])]);
  const cell = (i, j) => { const u = (us[i] + us[i + 1]) / 2, v = (vs[j] + vs[j + 1]) / 2; return rects.find(r => u > r[0] && u < r[2] && v > r[1] && v < r[3]); }, depth = (i, j) => cell(i, j)?.[4] || 0;
  const quad = (m, p, n, t) => { const g = out[m] ??= { P: [], N: [], U: [] }; for (const i of [0, 1, 2, 0, 2, 3]) { g.P.push(...p[i]); g.N.push(...n); g.U.push(...uv(...t[i])); } };
  for (let i = 0; i < us.length - 1; i++) for (let j = 0; j < vs.length - 1; j++) {
    const [a, b, c, e] = [us[i], us[i + 1], vs[j], vs[j + 1]], s = (a + b) / 2, D = depth(i, j), [, dx, dz] = F.dir(s), P = (u, v, d) => F.at(u, v, d, s), m = mat(s, (c + e) / 2, cell(i, j));
    quad(m, [P(a, e, D), P(b, e, D), P(b, c, D), P(a, c, D)], [-dz, 0, dx], [[a, e], [b, e], [b, c], [a, c]]);
    // the sides of a recess or slab take the colour just outside or inside the edge
    if (i) { const E = depth(i - 1, j), u = a + (E > D ? -3 : 3); const r = deep ? (D - E) / F.mx : 0; if (E !== D) quad(mat(a + (E > D ? -.1 : .1), (c + e) / 2, null), [P(a, e, E), P(a, e, D), P(a, c, D), P(a, c, E)], E > D ? [dx, 0, dz] : [-dx, 0, -dz], [[u, e], [u + r, e], [u + r, c], [u, c]]); }
    if (j) { const E = depth(i, j - 1), v = c + (E > D ? -3 : 3); const r = deep ? (D - E) / F.my : 0; if (E !== D) quad(mat(s, c + (E > D ? -.1 : .1), null), [P(a, c, D), P(b, c, D), P(b, c, E), P(a, c, E)], [0, E > D ? -1 : 1, 0], [[a, v], [b, v], [b, v + r], [a, v + r]]); }
  }
  return Object.entries(out).map(([m, { P, N, U }]) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); return [m, g]; });
}
const GLASS = '#33424d', SHOP = '#a9b7b4', mats = new Map([[GLASS, pane(false)], [SHOP, pane(true)]]), paint = name => { // 'ashlar#d8d0c0' is a surface with a tint, '#2b5fa8' plain paint
  if (!mats.has(name)) { const [s, c] = name.split('#'); mats.set(name, s ? surface(s, { vertexColors: false, tint: '#' + c, side: THREE.DoubleSide }) : new THREE.MeshStandardMaterial({ color: '#' + c, roughness: .6, side: THREE.DoubleSide })); } return mats.get(name); };
function model(f, F) {
  const { mx, my } = F, M = f.model, parts = {}, add = (m, g) => (parts[m] ??= []).push(g.index ? g.toNonIndexed() : g);
  // a box between two photo points, from d0 to d1 metres in front of the wall
  const box = (m, u0, v0, u1, v1, d0, d1) => { const s = (u0 + u1) / 2, [, dx, dz] = F.dir(s), g = new THREE.BoxGeometry((u1 - u0) * mx, (v1 - v0) * my, d1 - d0), p = F.at(s, (v0 + v1) / 2, (d0 + d1) / 2); g.rotateY(Math.atan2(-dz, dx)); g.translate(...p); add(m, m === GLASS || m === SHOP ? markPane(g, (u1 - u0) * mx, (v1 - v0) * my, p[0], p[2], p[1]) : g); };
  const X = m => m / mx, Y = m => m / my, glass = GLASS, rects = [];
  const surround = (c, x0, y0, x1, y1, sill) => { const a = X(.16), b = Y(.18); box(c, x0 - a, y0 - b, x1 + a, y0, 0, .05); box(c, x0 - a, y0, x0, y1, 0, .05); box(c, x1, y0, x1 + a, y1, 0, .05); if (sill) box(c, x0 - a * 1.4, y1, x1 + a * 1.4, y1 + Y(.13), 0, .12); };
  const sash = (c, x0, y0, x1, y1, leaves, bars, d, pane = glass) => { const a = X(.07), b = Y(.07); box(pane, x0, y0, x1, y1, d, d + .02); for (const [p, q] of [[x0, x0 + a], [x1 - a, x1]]) box(c, p, y0, q, y1, d, d + .07); for (const [p, q] of [[y0, y0 + b], [y1 - b, y1]]) box(c, x0, p, x1, q, d, d + .07); for (let i = 1; i < leaves; i++) { const x = x0 + (x1 - x0) * i / leaves; box(c, x - a * .7, y0, x + a * .7, y1, d, d + .08); } for (let i = 1; i <= bars; i++) { const y = y0 + (y1 - y0) * i / (bars + 1); box(c, x0, y - b * .25, x1, y + b * .25, d, d + .05); } };
  for (const [kind, x0, y0, x1, y1, c, o = {}] of M.items) {
    if (kind === 'win') { rects.push([x0, y0, x1, y1, -.22]); if (o.frame) surround(o.frame, x0, y0, x1, y1, o.sill); sash(c, x0, y0, x1, y1, o.leaves ?? 2, o.bars ?? 2, -.2); if (o.shut) box('#e4dcc4', x0, y0, x1, y0 + (y1 - y0) * o.shut, -.14, -.1); }
    if (kind === 'door') { rects.push([x0, y0, x1, y1, -.25]); if (o.frame) surround(o.frame, x0, y0, x1, y1); /* pale doors on the upper floors are French windows */ if (o.glazed !== false && !o.planks && (f.size[1] - y1) * my + (f.lift || 0) > 1.4 && /^#[c-f].[c-f].[c-f]/i.test(c)) { sash(c, x0, y0, x1, y1, Math.min(2, o.leaves ?? 2), 2, -.22); box(c, x0, y1 - (y1 - y0) * .22, x1, y1, -.22, -.17); continue; } box(c, x0, y0, x1, y1, -.24, -.2); const n = o.leaves ?? 2, a = X(.1), b = Y(.12), W = (x1 - x0) / n; for (let i = 0; i < n; i++) { const l = x0 + W * i; if (o.planks) { box(o.dark ?? '#26352f', l - X(.012), y0, l + X(.012), y1, -.2, -.195); continue; } for (const [p, q] of [[.06, .3], [.34, .92]]) box(q > .5 && o.glazed ? glass : o.dark ?? c, l + a, y1 - (y1 - y0) * q, l + W - a, y1 - (y1 - y0) * p - b * .3, -.2, -.175); } }
    if (kind === 'slab') { const r = Y(.95), d = o.depth ?? .5, iron = o.iron ?? '#22262a', bar = (p, q, e0, e1) => box(iron, p, y0 - r, q, y0, e0, e1); box(c, x0, y0, x1, y1, 0, d + .06); for (const v of [y0 - r, y0 - Y(.1)]) { box(iron, x0, v, x1, v + Y(.035), d - .03, d); for (const u of [x0, x1 - X(.03)]) box(iron, u, v, u + X(.03), v + Y(.035), 0, d); } const n = Math.round((x1 - x0) * mx / .13); for (let i = 0; i <= n; i++) { const u = x0 + (x1 - x0 - X(.02)) * i / n; bar(u, u + X(.02), d - .025, d - .005); } for (const u of [x0, x1 - X(.02)]) for (const e of [.13, .27, .4]) if (e < d) bar(u, u + X(.02), e - .02, e); }
    if (kind === 'gallery') { // a glazed bay: white box, panes on the front, a panel below them
      const d = o.depth ?? .7, n = o.cols, W = (x1 - x0 - X(.16)) / n, y2 = y0 + (y1 - y0) * .76, t = y0 + Y(.14), a = X(.05), b = Y(.05); box(c, x0, y0, x1, y1, 0, d);
      for (let i = 0; i < n; i++) { const l = x0 + X(.08) + W * i; box(glass, l + a, t, l + W - a, y2, d, d + .012); for (const v of [.36, .68]) box(c, l + a, t + (y2 - t) * v - b / 2, l + W - a, t + (y2 - t) * v + b / 2, d, d + .03); box(c, l + W / 2 - a / 2, t, l + W / 2 + a / 2, y2, d, d + .03); box(o.panel ?? '#dcdad3', l + a * 1.6, y2 + Y(.12), l + W - a * 1.6, y1 - Y(.12), d, d + .02); } }
    if (kind === 'railing') { const e = o.depth ?? .04, n = Math.round((x1 - x0) * mx / .12); for (let i = 0; i <= n; i++) { const u = x0 + (x1 - x0 - X(.02)) * i / n; box(c, u, y0, u + X(.02), y1, e, e + .02); } for (const v of [y0, y1 - Y(.04)]) box(c, x0, v, x1, v + Y(.04), e - .01, e + .03); }
    if (kind === 'rail') for (let i = 0; i < 4; i++) box(c, x0, y0 + (y1 - y0) * i / 3, x1, y0 + (y1 - y0) * i / 3 + Y(.035), -.06, -.03);
    if (kind === 'grille') { rects.push([x0, y0, x1, y1, -.2]); box(glass, x0, y0, x1, y1, -.2, -.18); const n = Math.round((x1 - x0) * mx / .13); for (let i = 0; i <= n; i++) { const u = x0 + (x1 - x0 - X(.03)) * i / n; box(c, u, y0, u + X(.03), y1, -.08, -.05); } for (const v of [y0, (y0 + y1) / 2, y1 - Y(.05)]) box(c, x0, v, x1, v + Y(.05), -.08, -.04); }
    if (kind === 'shop') { rects.push([x0, y0, x1, y1, -.15]); sash(c, x0, y0, x1, y1, o.leaves ?? 1, 0, -.14, SHOP); }
    if (kind === 'arch') { // a wide opening under a segmental arch of granite, with moulded jambs
      rects.push([x0, y0, x1, y1, -.3]); const [, dx, dz] = F.dir((x0 + x1) / 2), W = (x1 - x0) * mx, H = (y1 - y0) * my, rise = W * (o.rise ?? .3), R = (W * W / 4 + rise * rise) / (2 * rise), A = Math.asin(W / 2 / R), P = F.at((x0 + x1) / 2, y1, -.26), S = new THREE.Shape([[-W / 2, H], [-W / 2, H - rise]].map(q => new THREE.Vector2(...q)));
      for (let i = 1; i <= 12; i++) { const a = -A + 2 * A * i / 12; S.lineTo(R * Math.sin(a), H - R + R * Math.cos(a)); } S.lineTo(W / 2, H); const put = (m, g) => { g.rotateY(Math.atan2(-dz, dx)); g.translate(...P); add(m, g); }; put(o.stone, new THREE.ExtrudeGeometry(S, { depth: .26, bevelEnabled: false }));
      const ring = new THREE.Shape(); ring.absarc(0, H - R, R + .16, Math.PI / 2 - A, Math.PI / 2 + A, false); ring.absarc(0, H - R, R, Math.PI / 2 + A, Math.PI / 2 - A, true); put(o.trim, new THREE.ExtrudeGeometry(ring, { depth: .34, bevelEnabled: false, curveSegments: 12 }));
      for (const u of [x0 - X(.16), x1]) { box(o.trim, u, y0 + Y(rise), u + X(.16), y1, 0, .08); box(o.trim, u - X(.05), y0 + Y(rise) - Y(.1), u + X(.21), y0 + Y(rise) + Y(.12), 0, .14); } sash(c, x0, y0, x1, y1, o.leaves ?? 1, 1, -.26); if (o.door) { box(c, x0, y0 + Y(rise + .5), x1, y1, -.24, -.18); box('#2a1f1a', (x0 + x1) / 2 - X(.012), y0 + Y(rise + .5), (x0 + x1) / 2 + X(.012), y1, -.18, -.17); } }
    if (kind === 'band') box(c, x0, y0, x1, y1, o.back ?? 0, o.depth ?? .06);
    if (kind === 'awning') { const [, dx, dz] = F.dir((x0 + x1) / 2), q = [], n = 7, d = o.depth ?? .7; for (let i = 0; i < n; i++) { const A = i / n * 1.571, B = (i + 1) / n * 1.571, p = [[x0, A], [x1, A], [x1, B], [x0, B]].map(([u, t]) => F.at(u, y1 - (y1 - y0) * Math.cos(t), d * Math.sin(t), (x0 + x1) / 2)); for (const k of [0, 2, 1, 0, 3, 2]) q.push(...p[k]); for (const u of [x0, x1]) q.push(...F.at(u, y1, 0, (x0 + x1) / 2), ...F.at(u, y1 - (y1 - y0) * Math.cos(A), d * Math.sin(A), (x0 + x1) / 2), ...F.at(u, y1 - (y1 - y0) * Math.cos(B), d * Math.sin(B), (x0 + x1) / 2)); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(q, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(q.length / 3 * 2), 2)); g.computeVertexNormals(); add(c, g); }
  }
  const signs = M.items.filter(i => i[0] === 'text').map(([, x0, y0, x1, y1, c, o]) => { // lettering painted on the wall or on a sign
    const w = (x1 - x0) * mx, h = (y1 - y0) * my, t = document.createElement('canvas'); t.width = Math.min(1024, Math.round(w * 110)); t.height = Math.round(t.width * h / w); const g = t.getContext('2d'); g.fillStyle = c; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `${o.font ?? 'bold'} ${t.height * .8}px ${o.face ?? 'Georgia, serif'}`; g.fillText(o.s, t.width / 2, t.height * .54, t.width);
    const s = (x0 + x1) / 2, [, dx, dz] = F.dir(s), q = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: new THREE.CanvasTexture(t), alphaTest: .35, roughness: .7 })); q.material.map.colorSpace = THREE.SRGBColorSpace; q.material.map.anisotropy = 8; q.rotation.y = Math.atan2(-dz, dx); q.position.set(...F.at(s, (y0 + y1) / 2, o.depth ?? .02)); return q; });
  const tone = v => M.walls.find(q => v < q[0])?.[1] ?? M.walls.at(-1)[1];
  for (const [m, g] of wall(F, rects, (u, v) => [u * mx, -v * my], (u, v) => tone(v), M.walls.map(q => q[0]).filter(v => v < F.H), true)) add(m, g);
  const G = new THREE.Group(); if (signs.length) G.add(...signs); for (const [m, gs] of Object.entries(parts)) { const q = new THREE.Mesh(mergeGeometries(gs), paint(m)); q.castShadow = q.receiveShadow = true; G.add(q); } return G;
}
export function fronts(scene, w) {
  const photos = new THREE.Group(), models = new THREE.Group(); photos.name = 'photographed fronts'; models.name = 'modelled fronts'; scene.add(photos, models);
  for (const f of list) {
    const F = frame(f, w); if (!f.file) { scene.add(model(f, F)); continue; } // no clear photograph: the model serves both styles
    const map = new THREE.TextureLoader().load('fronts/' + f.file); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8;
    const [[, g]] = wall(F, f.relief, (u, v) => [u / F.W, 1 - v / F.H], () => 'photo'), m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map, roughness: .85, side: THREE.DoubleSide, color: new THREE.Color().setScalar(f.light ?? 1) })); m.castShadow = m.receiveShadow = true; m.name = 'front ' + f.file; photos.add(m);
    models.add(model(f, F));
  }
  { // The ramp up to the Roman wall on Praza de Pío XII: pebble panels framed by granite slabs, composed from a street photograph.
    const r = w.rampSegs.find(q => !q.steps && Math.hypot(q.pts[0][0] + 125.5, q.pts[0][1] - 240) < 1), P = [], N = [], U = []; let run = 0;
    for (let i = 1; r && i < r.pts.length; i++) {
      const [ax, az, ah] = r.pts[i - 1], [bx, bz, bh] = r.pts[i], L = Math.hypot(bx - ax, bz - az), dx = (bx - ax) / L, dz = (bz - az) / L, k = r.w / 2, ex = k * .7, S = L + 2 * ex, m = Math.hypot(S, bh - ah), n = [-dx * (bh - ah) / m, S / m, -dz * (bh - ah) / m], end = i === r.pts.length - 1 ? .15 : 0, h = f => ah + (bh - end - ah) * (f + ex) / S + .015 + i * .004, q = Math.ceil(S / .5); // same slope as the stone below it
      for (let j = 0; j < q; j++) { const a = -ex + S * j / q, b = -ex + S * (j + 1) / q, c = (a + b) / 2; if (end && w.onWallArea(ax + dx * c, az + dz * c)) continue; /* the gravel of the walk begins here */ for (const [f, e] of [[a, -1], [a, 1], [b, 1], [a, -1], [b, 1], [b, -1]]) { P.push(ax + dx * f - dz * k * e, h(f), az + dz * f + dx * k * e); N.push(...n); U.push((run + f) / 2.4, (e + 1) / 2); } }
      run += L;
    }
    const load = n => { const t = new THREE.TextureLoader().load(`ground/${n}.webp`); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; return t; }, map = load('rampa'); map.colorSpace = THREE.SRGBColorSpace;
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
    const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map, normalMap: load('rampa-n'), roughness: .9, color: new THREE.Color().setScalar(.8), side: THREE.DoubleSide })); m.receiveShadow = true; m.name = 'ramp paving'; photos.add(m);
  }
  const set = art => { photos.visible = !art; models.visible = art; }; set(false); return set;
}
