// Builds meshes for terrain, buildings, wall, gates, cathedral, vegetation and street objects.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { makeMaterials, groundTextures, leafTexture } from './textures.js';
import { landmarks } from './landmarks.js';
import { coverMap, isCar, HALF } from './world.js';
const CH = 256;
export class Batch { // merges faces per material and 256 m tile
  constructor(mats) { this.m = mats; this.b = new Map(); }
  get(mat, x, z) { const k = `${mat}|${Math.floor(x / CH)}|${Math.floor(z / CH)}`; let b = this.b.get(k); if (!b) this.b.set(k, b = { mat, p: [], n: [], u: [], c: [] }); return b; }
  tri(b, A, B, C, ua, ub, uc, col, n) {
    if (!n) { const x1 = B[0] - A[0], y1 = B[1] - A[1], z1 = B[2] - A[2], x2 = C[0] - A[0], y2 = C[1] - A[1], z2 = C[2] - A[2]; n = [y1 * z2 - z1 * y2, z1 * x2 - x1 * z2, x1 * y2 - y1 * x2]; const l = Math.hypot(...n) || 1; n = n.map(v => v / l); }
    b.p.push(A[0], A[1], A[2], B[0], B[1], B[2], C[0], C[1], C[2]); b.n.push(...n, ...n, ...n); b.u.push(...ua, ...ub, ...uc); for (const q of [A, B, C]) { const k = q[3] ?? 1; b.c.push(col[0] * k, col[1] * k, col[2] * k); }
  }
  // Vertical quad between (ax,az) and (bx,bz), facing the outside of a positively wound ring.
  wall(mat, ax, az, bx, bz, y0a, y0b, y1a, y1b, u0, u1, v0, v1, col, shade = 1) {
    const b = this.get(mat, ax, az), A = [ax, y0a, az, shade], B = [bx, y0b, bz, shade], C = [bx, y1b, bz], D = [ax, y1a, az];
    this.tri(b, A, D, C, [u0, v0], [u0, v1], [u1, v1], col); this.tri(b, A, C, B, [u0, v0], [u1, v1], [u1, v0], col);
  }
  cap(mat, rings, yAt, col, s = 1 / 8, n, max = 1e9) { // max: longest edge before a triangle is split, so sloping tops follow yAt
    const V = rings.map(r => { const o = []; for (let i = 0; i < r.length; i += 2) o.push(new THREE.Vector2(r[i], r[i + 1])); return o; });
    const all = V.flat(), b = this.get(mat, all[0].x, all[0].y);
    for (const t of THREE.ShapeUtils.triangulateShape(V[0], V.slice(1))) {
      let [p, q, r] = t.map(i => all[i]); if ((q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x) > 0) [q, r] = [r, q];
      const emit = (a, e, c) => {
        const l = [[a, e, c], [e, c, a], [c, a, e]].map(t => [Math.hypot(t[0].x - t[1].x, t[0].y - t[1].y), t]).sort((x, y) => y[0] - x[0])[0];
        if (l[0] > max) { const [i, j, k] = l[1], m = new THREE.Vector2((i.x + j.x) / 2, (i.y + j.y) / 2); emit(i, m, k); emit(m, j, k); return; }
        this.tri(b, ...[a, e, c].map(v => [v.x, yAt(v.x, v.y), v.y]), ...[a, e, c].map(v => [v.x * s, v.y * s]), col, n);
      }; emit(p, q, r);
    }
  }
  build(scene) {
    for (const b of this.b.values()) {
      const g = new THREE.BufferGeometry(); for (const [n, a, k] of [['position', b.p, 3], ['normal', b.n, 3], ['uv', b.u, 2], ['color', b.c, 3]]) g.setAttribute(n, new THREE.Float32BufferAttribute(a, k));
      const m = new THREE.Mesh(g, this.m[b.mat]); m.castShadow = m.receiveShadow = true; m.matrixAutoUpdate = false; scene.add(m);
    }
  }
}
let seed = 5; const R = () => ((seed = (seed * 48271) % 2147483647) / 2147483647);
const pick = a => a[R() * a.length | 0], WHITE = [1, 1, 1];
const lin = h => { const c = new THREE.Color(h); return [c.r, c.g, c.b]; };
const OLD = ['#ffffff', '#f6ecd2', '#f0dcae', '#efd3b4', '#e8e6df', '#f3e2c4', '#dfe5e0'].map(lin), NEW = ['#ffffff', '#efe8da', '#e3d6c0', '#dcdcd8', '#e9d9c6'].map(lin);

export const wet = { value: 0 };
function terrain(scene, w, d) {
  const T = w.grid, g = new THREE.BufferGeometry(), P = new Float32Array(T.nx * T.nz * 3), I = [];
  for (let j = 0; j < T.nz; j++) for (let i = 0; i < T.nx; i++) { const k = j * T.nx + i; P.set([T.x0 + i * T.step, w.hs[k], T.z0 + j * T.step], k * 3); if (i < T.nx - 1 && j < T.nz - 1) I.push(k, k + T.nx, k + 1, k + 1, k + T.nx, k + T.nx + 1); }
  g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setIndex(I); g.computeVertexNormals();
  const cover = new THREE.CanvasTexture(coverMap(d)); cover.flipY = false; cover.anisotropy = 8;
  const G = groundTextures(), B = d.bounds, mat = new THREE.MeshStandardMaterial({ roughness: .95, envMapIntensity: .5 });
  mat.onBeforeCompile = s => {
    Object.assign(s.uniforms, { cover: { value: cover }, tA: { value: G.asphalt }, tP: { value: G.pave }, tG: { value: G.grass }, tD: { value: G.dirt }, wet });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vW;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvW = position.xz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vW; uniform sampler2D cover,tA,tP,tG,tD; uniform float wet;')
      .replace('#include <map_fragment>', `
        vec3 m = texture2D(cover, (vW - vec2(${B.x0}.,${B.z0}.)) / ${B.size}.).rgb; float e = clamp(fwidth(vW.x)+fwidth(vW.y), .06, .5);
        float macro = .8 + .4 * texture2D(tD, vW / 71.).g * 1.5;
        vec3 col = texture2D(tD, vW / 5.).rgb;
        col = mix(col, texture2D(tG, vW / 3.7).rgb * (.7 + .6 * texture2D(tG, vW / 47.).g * 2.), smoothstep(.5-e, .5+e, m.b));
        col = mix(col, texture2D(tP, vW / 3.2).rgb, smoothstep(.5-e, .5+e, m.g + m.r));
        float kerb = smoothstep(.34-e, .34+e, m.r) * step(.05, m.g);
        col = mix(col, vec3(.42,.41,.385), kerb);
        col = mix(col, texture2D(tA, vW / 4.3).rgb, smoothstep(.5-e, .5+e, m.r));
        diffuseColor.rgb = col * macro * mix(1., .58, wet);`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(roughness, mix(.75, .12 + .5 * texture2D(tD, vW / 19.).g, smoothstep(.3, .7, m.g + m.r)), wet);');
  };
  const mesh = new THREE.Mesh(g, mat); mesh.receiveShadow = true; scene.add(mesh); return cover.image;
}

function buildings(bt, w, d) {
  const shopGrid = new Map(); for (const s of d.shops) { const k = (s[0] >> 4) + ',' + (s[1] >> 4); (shopGrid.get(k) || shopGrid.set(k, []).get(k)).push(s); }
  const shopNear = (x, z, r) => { for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) for (const s of shopGrid.get(((x >> 4) + i) + ',' + ((z >> 4) + j)) || []) if (Math.hypot(s[0] - x, s[1] - z) < r) return true; };
  for (const b of d.buildings) {
    const o = b.r[0], hs = []; for (let i = 0; i < o.length; i += 2) hs.push(w.terrain(o[i], o[i + 1]));
    const lo = Math.min(...hs), hi = Math.max(...hs), mean = hs.reduce((a, c) => a + c, 0) / hs.length, top = Math.max(mean + b.h, hi + 2.4), old = w.insideWall(o[0], o[1]);
    if (b.market) continue; // modelled in landmarks.js
    if (b.k === 'r') { bt.cap('flat', b.r, () => top, WHITE); continue; }
    let style, tint = WHITE; const r = R();
    if (b.k === 'c' || b.k === 't') style = 'ashlar'; else if (b.k === 'w' && !old) { style = 'ware'; tint = pick(NEW); }
    else if (old) { style = r < .3 ? 'stone' : r < .52 ? 'gallery' : 'render'; if (style !== 'stone') tint = pick(OLD); }
    else if (b.h > 9) { style = r < .3 ? 'brick' : r < .85 ? 'modern' : 'gallery'; if (style !== 'brick') tint = pick(NEW); } else { style = r < .25 ? 'stone' : 'render'; if (style !== 'stone') tint = pick(OLD); }
    const plain = b.k === 'c' || (b.k === 'w' && !old) || b.h < 2.8, gf = Math.max(mean + 3.4, hi + 2.7), single = top - gf < 2.2, gTop = single ? top : gf, floors = Math.max(1, Math.round((top - gTop) / 3.1)), off = R() * 4 | 0;
    for (const ring of b.r) for (let i = 0; i < ring.length; i += 2) {
      const ax = ring[i], az = ring[i + 1], bx = ring[(i + 2) % ring.length], bz = ring[(i + 3) % ring.length], L = Math.hypot(bx - ax, bz - az); if (L < .05) continue;
      const ya = w.terrain(ax, az) - .4, yb = w.terrain(bx, bz) - .4, mx = (ax + bx) / 2 + (bz - az) / L * .8, mz = (az + bz) / 2 - (bx - ax) / L * .8;
      const party = w.building(mx, mz) || w.wallSolid(mx, mz);
      if (plain) { const s = b.k === 'c' ? 4 : 6; bt.wall(style, ax, az, bx, bz, ya, yb, top, top, 0, L / s, 0, (top - ya) / s, tint, .6); continue; }
      if (party || L < 1.7) { bt.wall(style === 'ashlar' ? 'ashlar' : style === 'stone' ? 'stone' === style && L < 1.7 ? 'ashlar' : 'blank' : 'blank', ax, az, bx, bz, ya, yb, top, top, 0, L / 6, 0, (top - ya) / 6, tint, .7); continue; }
      const bays = Math.max(1, Math.round(L / 3)), run = (i0, i1, shop) => { const A = i0 / bays, Z = i1 / bays, g0 = (R() * 8 | 0) / 8, P = (a, b, t) => a + (b - a) * t; bt.wall(shop ? 'shop' : 'ground', P(ax, bx, A), P(az, bz, A), P(ax, bx, Z), P(az, bz, Z), P(ya, yb, A), P(ya, yb, Z), gTop, gTop, g0 + (i1 - i0) / 8, g0, 0, 1, WHITE, .72); };
      let from = 0, kind = null; for (let i = 0; i <= bays; i++) { const t = (i + .5) / bays, sh = i < bays ? !single && !!shopNear(ax + (bx - ax) * t, az + (bz - az) * t, 5.5) : null; if (kind !== null && sh !== kind) { run(from, i, kind); from = i; } kind = sh; }
      // Texture u runs right-to-left along the ring, so it is mirrored to keep signs readable.
      if (!single) bt.wall(style === 'ashlar' ? 'stone' : style, ax, az, bx, bz, gTop, gTop, top, top, off / 4 + bays / 4, off / 4, 0, floors / 2, tint);
    }
    if (!plain && b.h > 4) for (const ring of b.r) for (let i = 0; i < ring.length; i += 2) { // projecting cornice on open edges
      const q = (i + 2) % ring.length, ax = ring[i], az = ring[i + 1], bx = ring[q], bz = ring[q + 1], L = Math.hypot(bx - ax, bz - az); if (L < 1.7) continue; const nx = (bz - az) / L, nz = -(bx - ax) / L; if (w.building((ax + bx) / 2 + nx * .8, (az + bz) / 2 + nz * .8)) continue;
      const o1 = .38, h = .26, A = [ax + nx * o1, az + nz * o1], Z = [bx + nx * o1, bz + nz * o1], bb = bt.get('blank', ax, az); bt.wall('blank', ...A, ...Z, top - h, top - h, top + .03, top + .03, 0, L / 6, 0, .05, [.9, .88, .84]);
      bt.tri(bb, [ax, top - h, az], [A[0], top - h, A[1]], [Z[0], top - h, Z[1]], [0, 0], [0, .1], [1, .1], [.6, .6, .6]); bt.tri(bb, [ax, top - h, az], [Z[0], top - h, Z[1]], [bx, top - h, bz], [0, 0], [1, .1], [1, 0], [.6, .6, .6]);
      const sb = bt.get('slate', ax, az); bt.tri(sb, [ax, top + .06, az], [bx, top + .06, bz], [Z[0], top + .03, Z[1]], [0, 0], [L / 5, 0], [L / 5, .08], WHITE, [0, 1, 0]); bt.tri(sb, [ax, top + .06, az], [Z[0], top + .03, Z[1]], [A[0], top + .03, A[1]], [0, 0], [L / 5, .08], [0, .08], WHITE, [0, 1, 0]);
    }
    if (b.roof && b.k === 'h' && b.h > 5) { const V = b.roof.v, ks = []; for (let i = 0; i < V.length; i += 3) if (V[i + 2] > 1.2) ks.push(i); if (ks.length && R() < .75) { const k = pick(ks), x = V[k] + .3, z = V[k + 1] + .3, y = top + V[k + 2] * .4, r = [x - .35, z - .3, x + .35, z - .3, x + .35, z + .3, x - .35, z + .3]; for (let i = 0; i < 8; i += 2) bt.wall('blank', r[i], r[i + 1], r[(i + 2) % 8], r[(i + 3) % 8], y, y, y + 1.5, y + 1.5, 0, .1, 0, .2, [.85, .8, .74]); bt.cap('flat', [r], () => y + 1.5, [.4, .38, .36]); } }
    if (b.roof) {
      const V = b.roof.v, sl = b.k === 'c' ? .75 : .52, terr = !old && r > .6, col = terr ? [1.55, .8, .55] : WHITE, at = k => [V[k * 3], top + V[k * 3 + 2] * sl, V[k * 3 + 1]];
      for (const f of b.roof.p) {
        let ei = 0; for (let i = 0; i < f.length; i++) if (V[f[i] * 3 + 2] === 0 && V[f[(i + 1) % f.length] * 3 + 2] === 0) ei = i;
        const E = at(f[ei]), F = at(f[(ei + 1) % f.length]), l = Math.hypot(F[0] - E[0], F[2] - E[2]) || 1, dx = (F[0] - E[0]) / l, dz = (F[2] - E[2]) / l;
        const pts = f.map(k => { const q = at(k), u = (q[0] - E[0]) * dx + (q[2] - E[2]) * dz, v = V[k * 3 + 2] * 1.13; return { q, uv: new THREE.Vector2(u, v) }; });
        const bb = bt.get('slate', o[0], o[1]);
        for (const t of THREE.ShapeUtils.triangulateShape(pts.map(p => p.uv), [])) { let [p, q, s] = t.map(i => pts[i]); if ((q.q[0] - p.q[0]) * (s.q[2] - p.q[2]) - (q.q[2] - p.q[2]) * (s.q[0] - p.q[0]) > 0) [q, s] = [s, q]; bt.tri(bb, p.q, q.q, s.q, ...[p, q, s].map(k => [k.uv.x / 5, k.uv.y / 5]), col); }
      }
    } else if (!b.cat) { bt.cap(b.k === 'c' ? 'slate' : 'flat', b.r, () => top, old ? [.7, .72, .76] : WHITE); if (b.h > 9) for (let i = 0; i < o.length; i += 2) { const q = (i + 2) % o.length; bt.wall('blank', o[i], o[i + 1], o[q], o[q + 1], top, top, top + .7, top + .7, 0, 1, 0, .1, tint); bt.wall('blank', o[q], o[q + 1], o[i], o[i + 1], top, top, top + .7, top + .7, 0, 1, 0, .1, tint); } }
    else bt.cap('slate', b.r, () => top, WHITE);
  }
}

function romanWall(bt, w, d) {
  const area = r => { let s = 0; for (let i = 0; i < r.length; i += 2) { const j = (i + 2) % r.length; s += r[i] * r[j + 1] - r[j] * r[i + 1]; } return s; };
  const onGate = (x, z) => d.gates.some(g => { const dx = x - g.x, dz = z - g.z, u = -dx * g.vz + dz * g.vx, v = dx * g.vx + dz * g.vz; return Math.abs(u) < g.w / 2 + d.wall.pier + .05 && Math.abs(v) < g.d / 2 + .6; });
  for (const poly of d.wall.polys) {
    const rings = poly.map((r, k) => { // orient and subdivide
      let q = []; for (let i = 0; i < r.length; i += 2) q.push([r[i], r[i + 1]]); if ((area(r) > 0) !== (k === 0)) q.reverse();
      return q.flatMap((a, i) => { const b = q[(i + 1) % q.length], n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 4)); return Array.from({ length: n }, (_, j) => [a[0] + (b[0] - a[0]) * j / n, a[1] + (b[1] - a[1]) * j / n]); });
    });
    bt.cap('sand', rings.map(r => r.flat()), (x, z) => w.wallTop(x, z), WHITE, 1 / 6, [0, 1, 0], 3);
    for (const q of rings) {
      const n = q.length, nor = q.map((a, i) => { const b = q[(i + 1) % n], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [(b[1] - a[1]) / l, -(b[0] - a[0]) / l]; }); let run = 0;
      const inn = q.map((a, i) => { const p = nor[(i + n - 1) % n], c = nor[i], k = Math.max(.35, 1 + p[0] * c[0] + p[1] * c[1]); return [a[0] - (p[0] + c[0]) / k * .55, a[1] - (p[1] + c[1]) / k * .55]; });
      for (let i = 0; i < n; i++) {
        const a = q[i], b = q[(i + 1) % n], L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L < .02) continue; const u0 = run / 5, u1 = (run += L) / 5;
        const ta = w.wallTop(...a), tb = w.wallTop(...b), ga = w.terrain(...a) - .5, gb = w.terrain(...b) - .5, mx = (a[0] + b[0]) / 2, mz = (a[1] + b[1]) / 2, gate = onGate(mx, mz);
        const ramp = w.rampSegs.some(r => { const e = r.pts.at(-1), f = r.pts.at(-2); return Math.min(Math.hypot(e[0] - mx, e[1] - mz), Math.hypot((e[0] + f[0]) / 2 - mx, (e[1] + f[1]) / 2 - mz)) < r.w / 2 + .6; }); // opening where stairs or a ramp arrive
        const ph = gate || ramp ? 0 : w.insideWall(mx + nor[i][0] * 2, mz + nor[i][1] * 2) ? .55 : 1.05;
        const outer = !gate && ph > .9, k = outer ? .7 : 0, fa = [a[0] + (a[0] - inn[i][0]) * k, a[1] + (a[1] - inn[i][1]) * k], j = (i + 1) % n, fb = [b[0] + (b[0] - inn[j][0]) * k, b[1] + (b[1] - inn[j][1]) * k];
        const face = outer && d.gates.some(g => { const dx = mx - g.x, dz = mz - g.z, side = -dx * g.vz + dz * g.vx; return g.name === 'Porta de San Pedro' ? Math.hypot(dx, dz) < 17 : g.name === 'Porta de Santiago' && Math.hypot(dx, dz) < 19 && side > 0; }) ? 'ashlar' : 'wall';
        { const bb = bt.get(face, ...a), A = [fa[0], ga, fa[1], .62], Bq = [fb[0], gb, fb[1], .62], C = [b[0], tb + ph, b[1]], D = [a[0], ta + ph, a[1]], v1 = (ta + ph - ga) / 5; bt.tri(bb, A, D, C, [u0, 0], [u0, v1], [u1, v1], WHITE); bt.tri(bb, A, C, Bq, [u0, 0], [u1, v1], [u1, 0], WHITE); }
        if (!ph) continue; const c = inn[i], e = inn[(i + 1) % n];
        bt.wall('wall', ...e, ...c, tb - .05, ta - .05, tb + ph, ta + ph, u1, u0, 0, ph / 5, WHITE, .8);
        const bb = bt.get('wall', ...a), A = [a[0], ta + ph, a[1]], B = [b[0], tb + ph, b[1]], C = [e[0], tb + ph, e[1]], D = [c[0], ta + ph, c[1]];
        bt.tri(bb, A, D, C, [u0, 0], [u0, .11], [u1, .11], WHITE, [0, 1, 0]); bt.tri(bb, A, C, B, [u0, 0], [u1, .11], [u1, 0], WHITE, [0, 1, 0]);
      }
    }
  }
  for (const r of w.rampSegs) for (let i = 1; i < r.pts.length; i++) {
    const [ax, ay, ah] = r.pts[i - 1], [bx, by, bh] = r.pts[i], L = Math.hypot(bx - ax, by - ay), dx = (bx - ax) / L, dz = (by - ay) / L, k = r.w / 2, ex = r.w / 2 * .7;
    const n = r.steps ? Math.max(1, Math.round(Math.abs(bh - ah) / .19)) : 1;
    for (let j = 0; j < n; j++) {
      const f0 = j / n * (L + 2 * ex) - ex, f1 = (j + 1) / n * (L + 2 * ex) - ex, h = t => ah + (bh - ah) * Math.max(0, Math.min(1, t / L)), y0 = r.steps ? h((f0 + f1) / 2) : h(f0), y1 = r.steps ? y0 : h(f1);
      const P = (f, s) => [ax + dx * f - dz * k * s, ay + dz * f + dx * k * s], a = P(f0, -1), b = P(f1, -1), c = P(f1, 1), e = P(f0, 1), bb = bt.get('ashlar', ax, ay);
      const V = (p, y) => [p[0], y, p[1]], uv = p => [p[0] / 4, p[1] / 4];
      bt.tri(bb, V(a, y0), V(e, y0), V(c, y1), uv(a), uv(e), uv(c), WHITE, [0, 1, 0]); bt.tri(bb, V(a, y0), V(c, y1), V(b, y1), uv(a), uv(c), uv(b), WHITE, [0, 1, 0]);
      const g0 = Math.min(w.terrain(ax, ay), w.terrain(bx, by)) - .5;
      for (const [p, q, yp, yq] of [[a, b, y0, y1], [b, c, y1, y1], [c, e, y1, y0], [e, a, y0, y0]]) bt.wall('ashlar', ...p, ...q, g0, g0, yp, yq, 0, Math.hypot(q[0] - p[0], q[1] - p[1]) / 4, 0, (yp - g0) / 4, WHITE, .8);
    }
  }
}
function gates(scene, w, d, mats) {
  const mat = mats.ashlar.clone(); mat.vertexColors = false; for (const k of ['map', 'normalMap', 'roughnessMap']) { mat[k] = mat[k].clone(); mat[k].repeat.set(.25, .25); }
  const rail = new THREE.MeshStandardMaterial({ color: '#33373a', roughness: .5, metalness: .5 });
  for (const g of d.gates) {
    const y0 = w.terrain(g.x, g.z), top = w.wallTop(g.x, g.z) - y0 - .02, W = g.w / 2, P = W + d.wall.pier, rise = Math.min(W, g.h * .55), sp = g.h - rise;
    const s = new THREE.Shape(); s.moveTo(-P, -1.5); s.lineTo(-W, -1.5); s.lineTo(-W, sp);
    for (let i = 1; i <= 20; i++) { const a = Math.PI * (1 - i / 20); s.lineTo(Math.cos(a) * W, sp + Math.sin(a) * rise); }
    s.lineTo(W, -1.5); s.lineTo(P, -1.5); s.lineTo(P, top); s.lineTo(-P, top); s.closePath();
    const m4 = new THREE.Matrix4().makeBasis(new THREE.Vector3(g.vz, 0, -g.vx), new THREE.Vector3(0, 1, 0), new THREE.Vector3(g.vx, 0, g.vz));
    const add = (geo, x, y, z, M = mat) => { geo.translate(x, y, z); geo.applyMatrix4(m4); geo.translate(g.x, y0, g.z); (M === rail ? rails : stones).push(geo.index ? geo.toNonIndexed() : geo); };
    const stones = [], rails = [];
    add(new THREE.ExtrudeGeometry(s, { depth: g.d, bevelEnabled: false }), 0, 0, -g.d / 2);
    for (const e of [-1, 1]) { for (const h of [.35, .7, 1.05]) add(new THREE.BoxGeometry(P * 2, .05, .05), 0, top + h, e * (g.d / 2 - .25), rail); for (let i = -Math.floor(P); i <= P; i++) add(new THREE.BoxGeometry(.05, 1.05, .05), i, top + .52, e * (g.d / 2 - .25), rail); for (const q of [-1, 1]) for (let i = 0; i < 7; i++) add(new THREE.BoxGeometry(d.wall.pier + (i % 2 ? .1 : .3), sp / 7 - .05, .3), q * (W + d.wall.pier / 2), (i + .5) * sp / 7, e * g.d / 2); { const key = new THREE.BoxGeometry(.7, 1, .5); add(key, 0, g.h + .25, e * g.d / 2); } add(new THREE.BoxGeometry(P * 2 + .3, .3, .5), 0, top - .15, e * g.d / 2); }
  }
}
export function instances(scene, geo, mat, list, shadow = true) { // list of [x,y,z,rot,scale,colour?], split into tiles for culling
  const tiles = new Map(); for (const i of list) { const k = Math.floor(i[0] / CH) + ',' + Math.floor(i[2] / CH); (tiles.get(k) || tiles.set(k, []).get(k)).push(i); }
  const o = new THREE.Object3D(), out = []; for (const l of tiles.values()) { const m = new THREE.InstancedMesh(geo, mat, l.length); l.forEach((i, k) => { o.position.set(i[0], i[1], i[2]); o.rotation.y = i[3]; o.scale.setScalar(i[4]); o.updateMatrix(); m.setMatrixAt(k, o.matrix); if (i[5]) m.setColorAt(k, i[5]); }); m.castShadow = shadow; m.receiveShadow = true; m.computeBoundingSphere(); scene.add(m); out.push(m); } return out;
}
export const merged = parts => { const g = new THREE.BufferGeometry(), P = [], N = [], C = []; for (const [geo, col] of parts) { const q = geo.index ? geo.toNonIndexed() : geo, c = lin(col); P.push(...q.attributes.position.array); N.push(...q.attributes.normal.array); for (let i = 0; i < q.attributes.position.count; i++) C.push(...c); } g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); return g; };
function trees(scene, w, d) {
  const leaf = new THREE.MeshStandardMaterial({ map: leafTexture(), alphaTest: .45, side: THREE.DoubleSide, roughness: .85, envMapIntensity: .5 }), bark = new THREE.MeshStandardMaterial({ color: '#5b5044', roughness: 1 });
  const crown = (n, rx, ry, cy, size) => { const P = [], N = [], U = [], v = new THREE.Vector3(), q = new THREE.Quaternion(), c = new THREE.Vector3(); for (let i = 0; i < n; i++) { const a = R() * 6.283, y = R() * 2 - 1, s = Math.sqrt(1 - y * y), k = .45 + .5 * R(); c.set(Math.cos(a) * s * rx * k, cy + y * ry * k, Math.sin(a) * s * rx * k); q.setFromEuler(new THREE.Euler(R() * 3, R() * 6, R() * 3)); const nn = c.clone().sub(new THREE.Vector3(0, cy - ry * .6, 0)).normalize(); for (const [x, z] of [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]]) { v.set(x * size, z * size, 0).applyQuaternion(q).add(c); P.push(v.x, v.y, v.z); N.push(nn.x, nn.y, nn.z); U.push(x * .5 + .5, z * .5 + .5); } } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); return g; };
  const kinds = [[[], crown(34, 2.5, 2.3, 5, 1.05), 3.6], [[], crown(44, 3, 4, 7.4, 1.25), 5]];
  for (const [x, z, wood] of d.trees) { if (w.building(x, z) || w.wallSolid(x, z)) continue; kinds[wood || R() < .25 ? 1 : 0][0].push([x, w.terrain(x, z), z, R() * 6, .75 + R() * .5, new THREE.Color().setHSL(.2 + R() * .06, .25, .72 + R() * .2)]); }
  for (const [l, g, h] of kinds) { instances(scene, g, leaf, l); const t = new THREE.CylinderGeometry(.09, .19, h, 7); t.translate(0, h / 2, 0); instances(scene, t, bark, l.map(i => i.slice(0, 5))); }
}
function street(scene, w, d) {
  const std = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .5, metalness: .1 }), B = (sx, sy, sz, x, y, z) => { const g = new THREE.BoxGeometry(sx, sy, sz); g.translate(x, y, z); return g; }, Cy = (a, b, h, x, y, z) => { const g = new THREE.CylinderGeometry(a, b, h, 8); g.translate(x, y, z); return g; };
  const lamp = merged([[Cy(.05, .09, 4.4, 0, 2.2, 0), '#23282a'], [Cy(.16, .2, .5, 0, .25, 0), '#23282a'], [Cy(.03, .27, .2, 0, 4.95, 0), '#23282a']]);
  const bench = merged([[B(1.7, .06, .45, 0, .45, 0), '#7b5a3a'], [B(1.7, .4, .05, 0, .75, -.24), '#7b5a3a'], [B(.07, .45, .4, -.7, .22, 0), '#2a2d2e'], [B(.07, .45, .4, .7, .22, 0), '#2a2d2e']]);
  const lamps = [], cars = [], paint = [], free = (x, z) => !w.building(x, z) && !w.wallSolid(x, z), q = new THREE.Vector3();
  const crossGrid = d.crossings, lane = new Set(); // 1 m cells near any street centreline, kept clear of parked cars
  for (const r of d.roads) for (let i = 2; i < r.p.length; i += 2) { const L = Math.hypot(r.p[i] - r.p[i - 2], r.p[i + 1] - r.p[i - 1]) || 1; for (let t = 0; t <= L; t += .7) { const x = Math.round(r.p[i - 2] + (r.p[i] - r.p[i - 2]) * t / L), z = Math.round(r.p[i - 1] + (r.p[i + 1] - r.p[i - 1]) * t / L); for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) lane.add((x + a) * 8192 + z + b); } }
  const clear = (x, z, dx, dz) => { for (let a = -2.4; a <= 2.4; a += .6) for (const b of [-.8, 0, .8]) if (lane.has(Math.round(x + dx * a - dz * b) * 8192 + Math.round(z + dz * a + dx * b))) return false; return true; };
  for (const r of d.roads) {
    if (!isCar(r.k) && r.k !== 'pedestrian') continue; let acc = R() * 20, cacc = R() * 8, dash = 0;
    for (let i = 2; i < r.p.length; i += 2) {
      const ax = r.p[i - 2], az = r.p[i - 1], L = Math.hypot(r.p[i] - ax, r.p[i + 1] - az); if (L < .1) continue; const dx = (r.p[i] - ax) / L, dz = (r.p[i + 1] - az) / L, at = (t, s) => [ax + dx * t - dz * s, az + dz * t + dx * s];
      for (; acc < L; acc += 27) { const s = r.k === 'pedestrian' ? 2.2 : r.w / 2 + .7, p = at(acc, s); if (free(...p)) lamps.push([p[0], w.terrain(...p), p[1], 0, 1]); } acc -= L;
      if (r.k === 'residential' && !w.insideWall(ax, az)) { for (; cacc < L; cacc += 5.6) if (R() < .5) { const p = at(cacc, r.w / 2 + .1); if (w.bounds.x0 + 20 < p[0] && clear(...p, dx, dz) && free(...p) && free(p[0] + dx * 2, p[1] + dz * 2) && free(p[0] - dx * 2, p[1] - dz * 2) && !crossGrid.some(c => Math.hypot(c[0] - p[0], c[1] - p[1]) < 8)) cars.push([p[0], w.terrain(...p), p[1], Math.atan2(dx, dz) + (R() < .1 ? Math.PI : 0), 1, new THREE.Color(pick(['#e9e9e7', '#c9ccce', '#2b2e33', '#74797d', '#7c1f1f', '#24405e', '#f3f3f1', '#454a4c']))]); } cacc -= L; }
      if (/primary|secondary|tertiary/.test(r.k) && r.w >= 6 && !r.o) { for (; dash < L; dash += 6) paint.push([at(dash, -.06), at(Math.min(L, dash + 2.4), -.06), at(Math.min(L, dash + 2.4), .06), at(dash, .06)]); dash -= L; }
    }
  }
  for (const [x, z] of d.crossings) { let b = null, bd = 3; for (const r of d.roads) if (isCar(r.k)) for (let i = 2; i < r.p.length; i += 2) { const ax = r.p[i - 2], az = r.p[i - 1]; if (Math.abs(ax - x) > 200 || Math.abs(az - z) > 200) continue; const ex = r.p[i] - ax, ez = r.p[i + 1] - az, l = Math.hypot(ex, ez) || 1, t = Math.max(0, Math.min(1, ((x - ax) * ex + (z - az) * ez) / l / l)), q = Math.hypot(ax + ex * t - x, az + ez * t - z); if (q < bd) { bd = q; b = [ex / l, ez / l, r.w]; } } if (b) for (let s = -b[2] / 2 + .4; s < b[2] / 2 - .2; s += 1) { const P = (t, u) => [x + b[0] * t - b[1] * u, z + b[1] * t + b[0] * u]; paint.push([P(-1.7, s), P(1.7, s), P(1.7, s + .5), P(-1.7, s + .5)]); } }
  const pos = []; for (const f of paint) { const v = f.map(p => [p[0], w.terrain(...p) + .025, p[1]]); pos.push(...v[0], ...v[2], ...v[1], ...v[0], ...v[3], ...v[2]); }
  const pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); pg.computeVertexNormals(); const pm = new THREE.Mesh(pg, new THREE.MeshStandardMaterial({ color: '#d9d8d2', roughness: .8, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3, side: THREE.DoubleSide })); pm.receiveShadow = true; scene.add(pm);
  for (const [x, z] of d.lamps) lamps.push([x, w.terrain(x, z), z, 0, 1]); instances(scene, lamp, std, lamps);
  const glow = new THREE.MeshStandardMaterial({ color: '#e8e2cc', emissive: '#ffcf8a', emissiveIntensity: 0, roughness: .4 }), head = Cy(.2, .1, .5, 0, 4.6, 0); instances(scene, head, glow, lamps, false);
  const pc = document.createElement('canvas'); pc.width = pc.height = 128; const px = pc.getContext('2d'), gr = px.createRadialGradient(64, 64, 0, 64, 64, 64); gr.addColorStop(0, 'rgba(255,196,120,.55)'); gr.addColorStop(.4, 'rgba(255,180,100,.2)'); gr.addColorStop(1, 'rgba(255,170,90,0)'); px.fillStyle = gr; px.fillRect(0, 0, 128, 128);
  const pg2 = new THREE.PlaneGeometry(15, 15); pg2.rotateX(-Math.PI / 2); const pool = new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(pc), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -6 });
  const pools = instances(scene, pg2, pool, lamps.map(l => [l[0], l[1] + .12, l[2], 0, 1]), false); for (const m of pools) { m.receiveShadow = false; m.visible = false; }
  instances(scene, bench, std, d.benches.filter(p => free(...p)).map(([x, z]) => [x, w.terrain(x, z), z, R() * 6, 1]));
  const side = (pts, wd, col) => { const s = new THREE.Shape(pts.map(p => new THREE.Vector2(...p))), g = new THREE.ExtrudeGeometry(s, { depth: wd, bevelEnabled: true, bevelSize: .05, bevelThickness: .06, bevelSegments: 2 }); g.translate(0, 0, -wd / 2); g.rotateY(-Math.PI / 2); g.deleteAttribute('uv'); return [g, col]; };
  const wheel = (x, z) => { const g = new THREE.CylinderGeometry(.31, .31, .2, 14); g.rotateZ(Math.PI / 2); g.translate(x, .31, z); return [g, '#17181a']; };
  const body = merged([side([[-2, .3], [2, .3], [2.05, .62], [1.9, .82], [1, .93], [-1.95, .98], [-2.05, .6]], 1.6, '#ffffff'), side([[1, .92], [.3, 1.42], [-1.2, 1.44], [-1.85, .96]], 1.34, '#20262b'), side([[.25, 1.42], [-1.15, 1.44], [-1.1, 1.48], [.15, 1.47]], 1.3, '#ffffff'), wheel(-.76, 1.25), wheel(.76, 1.25), wheel(-.76, -1.25), wheel(.76, -1.25)]);
  const carMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .28, metalness: .25 }); instances(scene, body, carMat, cars);
  const n = w.bounds.size * HALF; for (const [x, , z, rot] of cars) for (let a = -2; a <= 2; a += .4) for (let b = -.8; b <= .8; b += .4) { const k = w.px(x + Math.sin(rot) * a + Math.cos(rot) * b, z + Math.cos(rot) * a - Math.sin(rot) * b); if (k >= 0) w.mask[k] = 255; }
  for (const a of d.areas) if (a.k === 'water') { let y = -1e9; const s = new THREE.Shape(); for (let i = 0; i < a.p.length; i += 2) { y = Math.max(y, w.terrain(a.p[i], a.p[i + 1])); s.lineTo ? i ? s.lineTo(a.p[i], a.p[i + 1]) : s.moveTo(a.p[i], a.p[i + 1]) : 0; } const g = new THREE.ShapeGeometry(s); g.rotateX(Math.PI / 2); g.translate(0, y + .3, 0); scene.add(new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: '#3f6470', roughness: .06, side: THREE.DoubleSide }))); }
  return { carGeo: body, carMat, cars: cars.length, lamps: lamps.length, night: v => { glow.emissiveIntensity = v * 2.4; for (const m of pools) m.visible = v > 0; } };
}
export async function buildCity(scene, w, d, step) {
  await step('Streets'); const cover = terrain(scene, w, d);
  await step('Stone and glass'); const mats = makeMaterials(), bt = new Batch(mats);
  await step('Buildings'); buildings(bt, w, d);
  await step('The Roman wall'); romanWall(bt, w, d); bt.build(scene); gates(scene, w, d, mats); landmarks(scene, w, d, mats);
  await step('Trees'); trees(scene, w, d); const stats = street(scene, w, d);
  const cd = cover.getContext('2d').getImageData(0, 0, cover.width, cover.height).data;
  return { cover, mats, stats, isGrass: (x, z) => { const k = w.px(x, z); return k >= 0 && cd[k + 2] > 200 && cd[k + 1] < 60 && cd[k] < 60; } };
}
