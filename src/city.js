// Builds meshes for terrain, buildings, wall, gates, cathedral, vegetation and street objects.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { makeMaterials } from './textures.js';
import { tex, gain, size, mean, surface, models } from './assets.js';
import { art, style } from './style.js';
import { Facade, KIND } from './facade.js';
import facadeText from '../data/facades.txt?raw';
import roofText from '../data/roofs.txt?raw';
import { lod, nearInstances } from './pool.js';
import { draft, setDraft } from './draft.js';
import { pavements } from './pavement.js';
import { markings } from './markings.js';
export { nearInstances };
import { Fleet, LENGTH, pickKind, pickColour } from './car.js';
import { dressing, tintLeaf } from './dressing.js';
import { landmarks } from './landmarks.js';
import { quality } from './quality.js';
import { furniture } from './furniture.js';
import { names } from './names.js';
import { aguirre, inStreet, STEP, AXIS } from './aguirre.js';
import { square } from './square.js';
import { fronts, photographed } from './fronts.js';
import { evergreens } from './evergreens.js';
import { windowLight } from './glass.js';
import { wallTop } from './walltop.js';
import { carPark, pit, PIT_GLSL } from './carpark.js';
import { granite, TILE } from './granite.js';
import { PASSAGE, longer, coverMap, isCar, kerb, HALF } from './world.js';
const CH = 256;
export class Batch { // merges faces per material and 256 m tile
  constructor(mats) { this.m = mats; this.b = new Map(); this.cuts = []; }
  // Walls crossed by a passage get an opening up to its ceiling.
  passages(list, w) { for (const p of list) { const q = longer(p, .6); for (let i = 2; i < q.length; i += 2) this.cuts.push([q[i - 2], q[i - 1], q[i], q[i + 1]]); } this.w = w; }
  open(x, z, r) { return this.cuts.some(([ax, az, bx, bz]) => { const ex = bx - ax, ez = bz - az, t = Math.max(0, Math.min(1, ((x - ax) * ex + (z - az) * ez) / (ex * ex + ez * ez))); return Math.hypot(ax + ex * t - x, az + ez * t - z) < r; }); }
  get(mat, x, z) { const k = `${mat}|${Math.floor(x / CH)}|${Math.floor(z / CH)}|${this.est ? 1 : 0}`; let b = this.b.get(k); if (!b) this.b.set(k, b = { est: this.est, mat, p: [], n: [], u: [], c: [] }); return b; }
  tri(b, A, B, C, ua, ub, uc, col, n) {
    if (!n) { const x1 = B[0] - A[0], y1 = B[1] - A[1], z1 = B[2] - A[2], x2 = C[0] - A[0], y2 = C[1] - A[1], z2 = C[2] - A[2]; n = [y1 * z2 - z1 * y2, z1 * x2 - x1 * z2, x1 * y2 - y1 * x2]; const l = Math.hypot(...n) || 1; n = n.map(v => v / l); }
    b.p.push(A[0], A[1], A[2], B[0], B[1], B[2], C[0], C[1], C[2]); b.n.push(...n, ...n, ...n); b.u.push(...ua, ...ub, ...uc); for (const q of [A, B, C]) { const k = q[3] ?? 1; b.c.push(col[0] * k, col[1] * k, col[2] * k); }
  }
  // Vertical quad between (ax,az) and (bx,bz), facing the outside of a positively wound ring.
  wall(mat, ax, az, bx, bz, y0a, y0b, y1a, y1b, u0, u1, v0, v1, col, shade = 1, from = 0) {
    for (let i = from; i < this.cuts.length; i++) { const [cx, cz, dx, dz] = this.cuts[i]; if (Math.max(ax, bx) < Math.min(cx, dx) || Math.min(ax, bx) > Math.max(cx, dx) || Math.max(az, bz) < Math.min(cz, dz) || Math.min(az, bz) > Math.max(cz, dz)) continue;
      const wx = bx - ax, wz = bz - az, px = dx - cx, pz = dz - cz, D = wx * pz - wz * px; if (Math.abs(D) < 1e-6) continue; const s = ((cx - ax) * pz - (cz - az) * px) / D, t = ((cx - ax) * wz - (cz - az) * wx) / D; if (s < 0 || s > 1 || t < 0 || t > 1) continue;
      const mix = (a, b, k) => a + (b - a) * k, head = this.w.terrain(ax + wx * s, az + wz * s) + PASSAGE.h; if (mix(y0a, y0b, s) >= head) continue; const half = PASSAGE.w / 2 * Math.hypot(px, pz) / Math.abs(D), s0 = Math.max(0, s - half), s1 = Math.min(1, s + half);
      const part = (a, b, y) => { if (b - a < 1e-4) return; const v = k => y === undefined ? v0 : v0 + (v1 - v0) * Math.min(1, (y - mix(y0a, y0b, k)) / Math.max(.01, mix(y1a, y1b, k) - mix(y0a, y0b, k))); this.wall(mat, ax + wx * a, az + wz * a, ax + wx * b, az + wz * b, y ?? mix(y0a, y0b, a), y ?? mix(y0a, y0b, b), mix(y1a, y1b, a), mix(y1a, y1b, b), mix(u0, u1, a), mix(u0, u1, b), v((a + b) / 2), v1, col, shade, i + 1); };
      part(0, s0); part(s1, 1); if (mix(y1a, y1b, s) > head + .02) part(s0, s1, head); return; }
    const b = this.get(mat, ax, az), A = [ax, y0a, az, shade], B = [bx, y0b, bz, shade], C = [bx, y1b, bz], D = [ax, y1a, az];
    this.tri(b, A, D, C, [u0, v0], [u0, v1], [u1, v1], col); this.tri(b, A, C, B, [u0, v0], [u1, v1], [u1, v0], col);
  }
  cap(mat, rings, yAt, col, s = 1 / 8, n, max = 1e9) { // max: longest edge before a triangle is split, so sloping tops follow yAt
    const V = rings.map(r => { const o = []; for (let i = 0; i < r.length; i += 2) o.push(new THREE.Vector2(r[i], r[i + 1])); return o; });
    const all = V.flat(), b = this.get(mat, all[0].x, all[0].y);
    for (const t of THREE.ShapeUtils.triangulateShape(V[0], V.slice(1))) {
      let [p, q, r] = t.map(i => all[i]); if ((q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x) > 0 !== n?.[1] < 0) [q, r] = [r, q]; // facing up, or down for an underside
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
      const m = new THREE.Mesh(g, this.m[b.mat]); m.castShadow = m.receiveShadow = true; m.matrixAutoUpdate = false; (b.est ? draft.real : scene).add(m);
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
  const B = d.bounds, D = d.terrain, mat = new THREE.MeshStandardMaterial({ roughness: .95, envMapIntensity: .5 }), aerial = new THREE.TextureLoader().load('aerial.webp'); aerial.colorSpace = THREE.SRGBColorSpace; aerial.flipY = false; aerial.anisotropy = 8;
  const photo = n => { const t = new THREE.TextureLoader().load(`ground/${n}.webp`); t.flipY = false; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; return t; }, setts = photo('setts'), settsN = photo('setts-n'); setts.colorSpace = THREE.SRGBColorSpace; // granite setts beside the cathedral, from a street photograph
  mat.onBeforeCompile = s => {
    Object.assign(s.uniforms, { cover: { value: cover }, tO: { value: aerial }, tS: { value: setts }, nS: { value: settsN }, pitW: { value: pit.west }, pitE: { value: pit.east }, wet, uArt: art }); for (const [k, n] of [['A', 'asphalt'], ['P', 'pave'], ['G', 'grass'], ['D', 'gravel']]) { s.uniforms['t' + k] = { value: tex[n].c }; s.uniforms['n' + k] = { value: tex[n].n }; s.uniforms['g' + k] = { value: gain[n] }; }
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vW;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvW = position.xz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec2 vW; uniform sampler2D cover,tO,tS,nS,tA,tP,tG,tD,nA,nP,nG,nD; uniform vec3 gA,gP,gG,gD; uniform float wet; uniform float pitW[9], pitE[9]; vec3 gN; float gRain;
      vec3 ts(sampler2D t, vec2 u, float b){ return uArt > 0.001 ? mix(texture2D(t, u).rgb, texture2D(t, u, b).rgb, uArt * .9) : texture2D(t, u).rgb; }
      float cellRnd(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      // Granite slabs (size: depth, least length, variation in length), half a metre by about a metre in most streets, laid in rows with staggered joints, as in the streets of the old town.
      vec3 slabs(vec2 p, vec3 grain, vec3 size, out vec2 slope){ float row = floor(p.y / size.x), len = size.y + size.z * cellRnd(vec2(row, 3.)), x = p.x / len + cellRnd(vec2(row, 9.)); vec2 id = vec2(floor(x), row), q = vec2(fract(x) * len, fract(p.y / size.x) * size.x), d = min(q, vec2(len, size.x) - q); vec2 fw = fwidth(p); float px = max(fw.x, fw.y), wide = .007 + px * .5, j = (1. - smoothstep(wide * .5, wide * 1.5, min(d.x, d.y))) * min(1., .009 / wide);
        slope = (texture2D(nD, p / 1.1).xy * 2. - 1.) * .16; float tone = cellRnd(id), stain = texture2D(tD, p / 9.).g; return vec3(.29, .287, .278) * (.84 + .26 * tone) * mix(1., dot(grain, vec3(.333)), .35 * (1. - uArt * .75)) * (.88 + .3 * stain) * (1. - mix(.62, .26, uArt) * j); }`)
      .replace('#include <map_fragment>', `
        ${PIT_GLSL}
        vec3 m = texture2D(cover, (vW - vec2(${B.x0}.,${B.z0}.)) / ${B.size}.).rgb; float e = clamp(fwidth(vW.x)+fwidth(vW.y), .06, .5);
        float macro = .72 + .56 * texture2D(tD, vW / 71.).g / ${mean.gravel} * .5;
        vec2 uA = vW / 3., uP = vW / 2.4, uG = vW / 2.6, uD = vW / 2.6;
        float kG = smoothstep(.5-e, .5+e, m.b) * (1. - smoothstep(.5, .8, max(m.r, m.g))), kS = smoothstep(.5, .7, min(m.g, m.b)), kC = smoothstep(.5, .7, min(m.r, m.b)), kP = smoothstep(.5-e, .5+e, m.g + m.r), kA = smoothstep(.5-e, .5+e, m.r);
        vec3 col = ts(tD, uD, 5.2) * gD; gN = texture2D(nD, uD).rgb;
        col = mix(col, mix(ts(tG, uG, 5.4), ts(tG, uG * .37 + .2, 5.0), .4) * gG * vec3(1., 1., .85) * (.6 + .8 * texture2D(tG, vW / 47.).g / ${mean.grass} * .5), kG); gN = mix(gN, texture2D(nG, uG).rgb, kG);
        { // Where the map has no surface, the ground takes its colour from the aerial photo and its fine grain from the grass and gravel textures.
          vec3 o = texture2D(tO, (vW - vec2(${D.x0}., ${D.z0}.)) / vec2(${(D.nx - 1) * D.step}., ${(D.nz - 1) * D.step}.)).rgb; float oL = dot(o, vec3(.3, .59, .11)), field = smoothstep(.0, .035, o.g - o.r) , none = 1. - smoothstep(.15, .5, max(m.r, max(m.g, m.b)));
          o = max(vec3(0.), mix(vec3(oL), o, 1.3)) * vec3(.60, .55, .44); float fine = mix(ts(tD, uD, 5.2).g / ${mean.gravel}, ts(tG, uG, 5.4).g / ${mean.grass}, field); vec3 land = o * mix(1., fine, .7) / macro;
          col = mix(col, land, none * (1. - uArt)); gN = mix(gN, texture2D(nG, uG).rgb, none * field); col = mix(col, land * vec3(.95, 1.05, .8), kG * field * .45 * (1. - uArt)); }
        // Praza Maior: long slabs in rows 40 cm wide, parallel to the front of the town hall, measured on street photographs.
        vec2 maior = vec2(dot(vW, vec2(.3283, .9446)), dot(vW, vec2(-.9446, .3283))); bool square = maior.x > 146. && maior.x < 226. && maior.y > -118. && maior.y < 38.;
        // Rúa do Bispo Aguirre: slabs across the street, along it by the gate; small setts between the benches and in a strip across the street.
        vec2 street = vec2(dot(vW - vec2(${AXIS.x}, ${AXIS.z}), vec2(${AXIS.u}, ${AXIS.v})), dot(vW - vec2(${AXIS.x}, ${AXIS.z}), vec2(${AXIS.v}, -${AXIS.u}))); bool obispo = street.x > -27. && street.x < 82. && abs(street.y) < 9.;
        if (obispo && street.x > -4.5) { float c = mod(street.x + ${STEP / 2}, ${STEP}) - ${STEP / 2}, q = (${STEP / 2} - abs(c)) / 3.3, lens = max(0., 1. - q * q); kS = max(kS, max((1. - smoothstep(-.02, .02, max(-lens - street.y, street.y - 2.2 * lens))) * step(.001, lens), 1. - smoothstep(.38, .42, abs(c - 5.7)))); }
        // Rúa do Moucho: dark slate setts laid on a slant, with a pale granite band across the lane every five metres and a thin line along it.
        vec2 lane = vec2(dot(vW - vec2(-227., 144.6), vec2(.624, .7815)), dot(vW - vec2(-227., 144.6), vec2(-.7815, .624))); bool moucho = lane.x > -4. && lane.x < 94. && lane.y > -6.5 && lane.y < 4.;
        vec2 sl; vec3 stone = slabs(obispo ? street.x > -4.5 ? street.yx : street.xy : square ? maior : vW, ts(tA, vW / 1.3, 5.5) / ${mean.asphalt}, square ? vec3(.4, 1.3, .9) : obispo ? vec3(.47, .95, .4) : vec3(.5, .8, .35), sl); if (square) stone *= vec3(1.1, 1.06, 1.);
        { // Small setts. In the photorealistic style they are the photographed ones, and Praza de Pío XII has its diagonal strips of granite slabs.
          vec3 sett = ts(tP, uP, 4.4) * gP * vec3(.80, .82, .85); const vec2 along = vec2(.7314, .6820), across = vec2(-.6820, .7314); vec2 q = vec2(dot(vW, along), dot(vW, across)), n2 = sl;
          if (uArt < .5) { float swap = smoothstep(.47, .53, texture2D(tD, vW / 19.).g / ${mean.gravel} * .5); vec2 a = q / vec2(2.6, 1.24), b = vec2(-q.x, q.y) / vec2(2.6, 1.24) + vec2(.37, .5);
            vec3 real = mix(texture2D(tS, a).rgb, texture2D(tS, b).rgb, swap); vec2 na = texture2D(nS, a).xy * 2. - 1., nb = (texture2D(nS, b).xy * 2. - 1.) * vec2(-1., 1.), nq = mix(na, nb, swap); sett = real * vec3(.485, .5, .5); n2 = along * nq.x + across * nq.y;
            float here = 1. - smoothstep(30., 31., distance(vW, vec2(-118., 224.))), v = mod(q.y - dot(vec2(-125.07, 215.9), across) + .86, 1.72) - .86, fw = fwidth(q.y) * .7 + .004, strip = here * (1. - smoothstep(.16 - fw, .16 + fw, abs(v))), len = fract(q.x / .95 + floor((q.y + .86) / 1.72) * .37);
            float joint = 1. - (1. - smoothstep(.0, .012 + fwidth(q.x), min(len, 1. - len) * .95)) * .45; sett = mix(sett, vec3(.30, .297, .288) * joint * (.9 + .2 * texture2D(tD, vW / 3.).g / ${mean.gravel} * .5), strip); n2 *= 1. - strip; }
          stone = mix(stone, sett, kS); sl = mix(sl, n2 * .7, kS); }
        if (moucho) { float turn = sign(lane.y + .6); vec2 r = mat2(.7071, -.7071 * turn, .7071 * turn, .7071) * lane; vec2 s2; vec3 slate = slabs(r, vec3(1.), vec3(.11, .28, .16), s2) * vec3(.50, .51, .54) * (.7 + .6 * texture2D(tD, vW / 1.7).g / ${mean.gravel} * .5); float fw = fwidth(lane.x) + .01, band = 1. - smoothstep(.17 - fw, .17 + fw, abs(mod(lane.x, 5.) - 2.5)), thin = (1. - smoothstep(.05, .07 + fw, abs(lane.y + .6))) * step(42., lane.x);
          float joint = 1. - .4 * (1. - smoothstep(.0, .012 + fwidth(lane.y), abs(mod(lane.y, .9) - .45))); stone = mix(slate, vec3(.33, .325, .31) * joint, max(band, thin)); sl = s2 * (1. - band); }
        col = mix(col, stone, kP); gN = mix(gN, vec3(sl * .5 + .5, .78), kP);
        col = mix(col, mix(ts(tA, uA, 5.8), ts(tA, uA * .31 + .4, 5.4), .35) * gA, kA); gN = mix(gN, texture2D(nA, uA).rgb, kA);
        { vec2 cj = abs(fract(vW / 4.) - .5) * 4.; float jw = .012 + fwidth(vW.x) + fwidth(vW.y); float cjn = (1. - smoothstep(0., jw, 2. - max(cj.x, cj.y))) * min(1., .03 / jw); col = mix(col, vec3(.40, .39, .37) * (.75 + .25 * ts(tA, uA, 5.5).g / ${mean.asphalt}) * (1. - .5 * cjn), kC); } // concrete cast in four-metre bays
        float gutter = smoothstep(.3, .5, m.r) * (1. - smoothstep(.6, .95, m.r)) * step(.02, m.r); col *= 1. - .3 * gutter;
        gRain = wet * smoothstep(.3, .7, m.g + m.r) * smoothstep(.36, .6, texture2D(tD, vW / 23.).g + .15 * m.r); gN = mix(gN, vec3(.5, .5, .1), gRain * .85);
        diffuseColor.rgb = col * macro * mix(1., .55, wet);`)
      .replace('#include <normal_fragment_maps>', 'vec3 wn = inverseTransformDirection(normal, viewMatrix); vec2 nt = gN.xy * 2. - 1.; normal = normalize((viewMatrix * vec4(normalize(wn + vec3(nt.x, 0., nt.y) * 1.1), 0.)).xyz);')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(clamp(gN.b * 1.1, .55, 1.), mix(.62, .04, gRain), wet);');
  };
  const mesh = new THREE.Mesh(g, mat); mesh.name = 'ground'; mesh.receiveShadow = true; scene.add(mesh); chessboard(scene, w); aguirre(scene, w); square(scene, w); return cover.image;
}
// The giant chessboard on the earth of Praza Maior: place, size and angle from OpenStreetMap and the PNOA aerial photo, colours from street photographs.
function chessboard(scene, w) {
  const S = 3.5, n = 8, px = 64, c = document.createElement('canvas'); c.width = c.height = 576; const x = c.getContext('2d'), rnd = i => { const v = Math.sin(i * 127.1) * 43758.5453; return v - Math.floor(v); };
  x.fillStyle = '#4b5158'; x.fillRect(0, 0, 576, 576); for (let i = 0; i < n * n; i++) { const a = i % n, b = i / n | 0, v = rnd(i + 1) * 16 - 8; x.fillStyle = (a + b) % 2 ? `rgb(${76 + v},${82 + v},${90 + v})` : `rgb(${222 + v},${221 + v},${214 + v})`; x.fillRect(32 + a * px, 32 + b * px, px - 1, px - 1); }
  for (let i = 0; i < 900; i++) { x.fillStyle = `rgba(206,196,176,${.05 + .16 * rnd(i + 70)})`; x.beginPath(); x.arc(rnd(i + 300) * 576, rnd(i + 1300) * 576, 2 + rnd(i + 2300) ** 3 * 26, 0, 7); x.fill(); }
  const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8;
  const g = new THREE.PlaneGeometry(S, S, 7, 7); g.rotateX(-Math.PI / 2); g.rotateY(.349); g.translate(103.65, 0, 152.2); const p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setY(i, w.ground(p.getX(i), p.getZ(i)) + .02); g.computeVertexNormals();
  const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map, roughness: .9, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })); m.name = 'chessboard'; m.receiveShadow = true; scene.add(m);
}

// data/facades.txt describes real buildings: wall letter, then one string of openings per floor, ground floor first (see README).
// data/roofs.txt: roof colours measured on the national aerial photo by scripts/build-roofs.py. `tint` is relative to the city's median slate, `flat` is the colour itself.
const ROOFS = roofText.trim().split(/\s+/).map(t => { if (t[0] === '-') return null; const c = lin('#' + t.slice(1)); return { clay: t[0] === 'c', flat: c.map(v => v * 1.1), tint: c.map((v, i) => Math.max(.5, Math.min(1.6, (v / [.413, .456, .462][i]) ** .85))) }; });
export const WALLS = { G: ['ashlar', '#ffffff'], R: ['rubble', '#ffffff'], w: ['plaster', '#f4f1ea'], c: ['plaster', '#eadcbc'], y: ['plaster', '#dfc78f'], o: ['plaster', '#cda078'], r: ['plaster', '#a4675a'], p: ['plaster', '#dcae9c'], g: ['plaster', '#a9c2a8'], b: ['plaster', '#9db4c6'], s: ['plaster', '#b9b9b6'], e: ['plaster', '#6f9276'], k: ['plaster', '#8a6a50'], m: ['plaster', '#d8a349'], d: ['plaster', '#56677a'], n: ['plaster', '#d3c3a4'], B: ['brick', '#ffffff'], T: ['brick', '#e8c9a0'], W: ['ware', '#ffffff'], S: ['slate', '#ffffff'], P: ['wall', '#ffffff'], D: ['ware', '#6b7076'] };
const CODE = { w: 'win', b: 'door', g: 'gal', k: 'wgal', G: 'strip', a: 'arch', W: 'pwin', B: 'pbal', m: 'mwin', M: 'mbal', s: 'shop', v: 'shop', d: 'hdoor', r: 'garage', l: 'grille', A: 'arc' }, SILL = { win: .62, door: .16, gal: 0, wgal: 0, strip: .72, arch: .22, pwin: .95, pbal: .12, mwin: .92, mbal: .1 };
export function parseFacades(t) { const m = new Map(); for (const l of t.split('\n')) { const p = l.replace(/#.*/, '').trim().split(/\s+/), h = p.find(q => q[0] === '@'), on = p.find(q => q[0] === '^'); if (p.length >= 3) m.set(+p[0], { wall: p[1][0], base: p[1][1], h: h ? +h.slice(1) : 0, on: on?.slice(1), guess: p.includes('?'), rows: p.slice(2).filter(q => q !== h && q !== on && q !== '?') }); } return m; }
// Flat roofs of garages and workshops: a low parapet and, on large ones, rows of skylights and vents.
function flatRoof(bt, w, b, top, tone) {
  const o = b.r[0]; let A = 0; for (let i = 0; i < o.length; i += 2) { const j = (i + 2) % o.length, L = Math.hypot(o[j] - o[i], o[j + 1] - o[i + 1]); A += (o[i] * o[j + 1] - o[j] * o[i + 1]) / 2; if (L < .4) continue; const nx = (o[j + 1] - o[i + 1]) / L * .25, nz = -(o[j] - o[i]) / L * .25, a = [o[i], o[i + 1]], c = [o[j], o[j + 1]], g = [.6, .59, .57]; bt.wall('blank', ...a, ...c, top, top, top + .4, top + .4, 0, L / 6, 0, .07, g); bt.wall('blank', c[0] - nx, c[1] - nz, a[0] - nx, a[1] - nz, top, top, top + .4, top + .4, 0, L / 6, 0, .07, g); bt.cap('blank', [[...a, ...c, c[0] - nx, c[1] - nz, a[0] - nx, a[1] - nz]], () => top + .4, g, 1 / 6, [0, 1, 0]); }
  if (Math.abs(A) < 220) return; let k = 0; for (let i = 2; i < o.length; i += 2) if (Math.hypot(o[i] - o[i - 2], o[i + 1] - o[i - 1]) > Math.hypot(o[k + 2] - o[k], o[k + 3] - o[k + 1])) k = i - 2;
  const l = Math.hypot(o[k + 2] - o[k], o[k + 3] - o[k + 1]), dx = (o[k + 2] - o[k]) / l, dz = (o[k + 3] - o[k + 1]) / l, X = o.filter((_, i) => i % 2 === 0), Z = o.filter((_, i) => i % 2), cx = (Math.min(...X) + Math.max(...X)) / 2, cz = (Math.min(...Z) + Math.max(...Z)) / 2, R = Math.hypot(Math.max(...X) - cx, Math.max(...Z) - cz), within = (x, z) => { let c = false; for (const r of b.r) for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) if (r[i + 1] > z !== r[j + 1] > z && x < (r[j] - r[i]) * (z - r[i + 1]) / (r[j + 1] - r[i + 1]) + r[i]) c = !c; return c; };
  for (let u = -R; u < R; u += 8) for (let v = -R; v < R; v += 9) { const vent = (Math.round(u / 8) + Math.round(v / 9)) % 5 === 0, a = vent ? .6 : 1.7, e = vent ? .6 : .8, h = vent ? .9 : .45, P = [[-a, -e], [a, -e], [a, e], [-a, e]].map(([s, t]) => [cx + dx * (u + s) - dz * (v + t), cz + dz * (u + s) + dx * (v + t)]); if (!P.every(p => within(...p))) continue; const c = vent ? [.62, .64, .65] : [.75, .75, .73]; for (let i = 0; i < 4; i++) bt.wall('blank', ...P[i], ...P[(i + 1) % 4], top, top, top + h, top + h, 0, .3, 0, .07, c); bt.cap('blank', [P.flat()], () => top + h, vent ? c : [.3, .38, .43], 1 / 6, [0, 1, 0]); }
}
const MODELLED = [[169.7, 71], [-45.9, 138.9]]; // Santiago A Nova and the bishop's palace
function buildings(bt, w, d, fc, specs) {
  let index = -1; bt.passages(d.passages, w);
  // A building without a photograph borrows the description of one of its nearest described neighbours of similar height.
  const known = [...specs].map(([i, s]) => { const b = d.buildings[i]; return b && b.k !== 'c' && { s, x: b.r[0][0], z: b.r[0][1], h: s.h || b.h, old: w.insideWall(b.r[0][0], b.r[0][1]) }; }).filter(k => k && !/[AS]/.test(k.s.wall + k.s.rows.join('')) && !/[egmd]/.test(k.s.wall) && !k.s.on);
  const borrow = (b, i) => { if (b.k === 'c' || b.k === 'w' || b.k === 't' || b.k === 'r' || b.h < 5) return; const [x, z] = b.r[0], old = w.insideWall(x, z), rnd = n => { const v = Math.sin(i * 12.9898 + n * 78.233) * 43758.5453; return v - Math.floor(v); }; const near = known.filter(k => k.old === old).map(k => [Math.hypot(k.x - x, k.z - z) + Math.abs(k.h - b.h) * 22 + rnd(k.x) * 60, k.s]).sort((p, q) => p[0] - q[0]).slice(0, 9); const s = near[rnd(1) * near.length | 0]?.[1]; return s && /[royagbp]/.test(s.wall) && rnd(2) < .7 ? { ...s, wall: 'wcsn'[rnd(3) * 4 | 0] } : s; }; // strong colours are rare, so most copies are plain
  const shopGrid = new Map(); for (const s of d.shops) { const k = (s[0] >> 4) + ',' + (s[1] >> 4); (shopGrid.get(k) || shopGrid.set(k, []).get(k)).push(s); }
  const shopNear = (x, z, r) => { for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) for (const s of shopGrid.get(((x >> 4) + i) + ',' + ((z >> 4) + j)) || []) if (Math.hypot(s[0] - x, s[1] - z) < r) return true; };
  for (const b of d.buildings) {
    index++; const o = b.r[0], hs = [], spec = specs.get(index) || borrow(b, index); for (let i = 0; i < o.length; i += 2) hs.push(w.terrain(o[i], o[i + 1]));
    if (b.own) continue; const lo = Math.min(...hs), hi = Math.max(...hs), mean = hs.reduce((a, c) => a + c, 0) / hs.length, top = b.bare ? w.terrain(...b.bare.at) + b.bare.h : Math.max(mean + (specs.get(index)?.h || b.h), hi + 2.4), old = w.insideWall(o[0], o[1]);
    if (b.market || b.cat) continue; // modelled in landmarks.js
    const said = specs.get(index); bt.est = fc.est = !(b.bare || (said ? !said.guess : b.k === 'c' && MODELLED.some(([x, z]) => Math.hypot(o[0] - x, o[1] - z) < 1))); draft.total++; if (fc.est) draft.list.push([b, top]);
    if (b.k === 'r') { bt.cap('flat', b.r, () => top, WHITE); continue; }
    let style, tint = WHITE; const r = R();
    if (b.bare) { const c = lin(b.bare.c), white = lin('#ded9ce'); for (const ring of b.r) for (let i = 0; i < ring.length; i += 2) { const q = (i + 2) % ring.length, L = Math.hypot(ring[q] - ring[i], ring[q + 1] - ring[i + 1]), ya = w.terrain(ring[i], ring[i + 1]) - .4, yb = w.terrain(ring[q], ring[q + 1]) - .4; bt.wall('plaster', ring[i], ring[i + 1], ring[q], ring[q + 1], ya, yb, top, top, 0, L, 0, top - ya, c.map((v, k) => Math.min(1.6, v / white[k])), .8); } }
    if (b.k === 'c' && said) style = (WALLS[said.wall] || WALLS.G)[0]; else if (b.k === 'c' || b.k === 't') style = 'ashlar'; else if (b.k === 'w' && !old) { style = 'ware'; tint = pick(NEW); }
    else if (old) { style = r < .3 ? 'stone' : r < .52 ? 'gallery' : 'render'; if (style !== 'stone') tint = pick(OLD); }
    else if (b.h > 9) { style = r < .3 ? 'brick' : r < .85 ? 'modern' : 'gallery'; if (style !== 'brick') tint = pick(NEW); } else { style = r < .25 ? 'stone' : 'render'; if (style !== 'stone') tint = pick(OLD); }
    const plain = b.k === 'c' || (b.k === 'w' && !old && !specs.has(index)) || b.h < 2.8, under = b.up && Math.min(Math.max(mean + b.up, hi + 2.5), top - 1), gf = under || Math.max(mean + 3.4, hi + 2.7), single = !under && top - gf < 2.2, gTop = single ? top : gf, floors = Math.max(1, Math.round((top - gTop) / 3.1)), off = R() * 4 | 0, gStone = R() < .62, r2 = R();
    if (under) bt.cap('plaster', b.r, () => under, [.72, .7, .66], .5, [0, -1, 0]);
    if (!b.bare) for (const ring of b.r) for (let i = 0; i < ring.length; i += 2) {
      const ax = ring[i], az = ring[i + 1], bx = ring[(i + 2) % ring.length], bz = ring[(i + 3) % ring.length], L = Math.hypot(bx - ax, bz - az); if (L < .05) continue;
      const ya = under || w.terrain(ax, az) - .4, yb = under || w.terrain(bx, bz) - .4, mx = (ax + bx) / 2 + (bz - az) / L * .8, mz = (az + bz) / 2 - (bx - ax) / L * .8;
      if (photographed(ax, az, bx, bz)) { const e = bt.est; bt.est = false; bt.wall('plaster', ax, az, bx, bz, ya, yb, top, top, 0, L, 0, top - ya, [.6, .57, .52], .8); bt.est = e; continue; }
      const party = w.building(mx, mz) || w.wallSolid(mx, mz) && top < w.wallTop(mx, mz) + 2.2; // next to the Roman wall, the storeys above it have windows
      if (plain) { const s = b.k === 'c' && said ? { ashlar: 4, wall: 3 }[style] || 1 : b.k === 'c' ? 4 : 6; bt.wall(style, ax, az, bx, bz, ya, yb, top, top, 0, L / s, 0, (top - ya) / s, tint, .6);
        if (b.k === 'w' && !party && !under && L > 3.4) { const nx = (bz - az) / L, nz = -(bx - ax) / L, n = Math.max(1, Math.floor(L / 4.4)), door = R() * n | 0; for (let i = 0; i < n; i++) { const t = (i + .5) / n, x = ax + (bx - ax) * t, z = az + (bz - az) * t, y = Math.max(...[-1.5, 0, 1.5].map(e => w.terrain(x + (bx - ax) / L * e, z + (bz - az) / L * e))); if ([-1.5, 0, 1.5].some(e => w.building(x + (bx - ax) / L * e + nx * .8, z + (bz - az) / L * e + nz * .8))) continue; if ((i - door) % 3 === 0 && top - y > 2.5) fc.add('garage', x, y, z, Math.atan2(nx, nz), R() * 97 | 0, Math.min(1, (top - .1 - y) / KIND.garage[3])); for (let q = y + 4; q < top - 2.4; q += 3.1) fc.add('strip', x, q, z, Math.atan2(nx, nz), i + (q | 0), 1); if ((i - door) % 3 && top - y > 2.9) fc.add('strip', x, Math.min(y + 1.2, top - 1.75), z, Math.atan2(nx, nz), i, .75); } } // garages and workshops: roller doors and wide windows
        continue; }
      if (!under && (party || L < 1.7) && L > 2.6 && r2 > .4 && top - ya > 5) { const nx = (bz - az) / L, nz = -(bx - ax) / L; for (let t = 1.2; t < L - 1; t += 1.9) { const x = ax + (bx - ax) * t / L, z = az + (bz - az) * t / L; if (!w.building(x + nx * 1.2, z + nz * 1.2) && !w.wallSolid(x + nx * 1.2, z + nz * 1.2) && R() < .8) fc.ivy.push(Object.assign([x, w.terrain(x, z), z, Math.atan2(nx, nz), 1, .7 + R() * .6], { est: fc.est })); } }
      if (said && /[PR]/.test(said.wall) && (party || L < 1.7 || said.on && ![...said.on].some(q => ({ n: bx - ax, s: ax - bx, e: bz - az, w: az - bz })[q] / L > .6))) { bt.wall(WALLS[said.wall][0], ax, az, bx, bz, ya, yb, top, top, 0, L, 0, top - ya, WHITE, .8); continue; } // slate and rubble buildings keep their stone on side and shared walls
      if (spec?.on && !party && ![...spec.on].some(q => ({ n: bx - ax, s: ax - bx, e: bz - az, w: az - bz })[q] / L > .6)) { bt.wall('plaster', ax, az, bx, bz, ya, yb, top, top, 0, L, 0, top - ya, [.86, .87, .88], .8); continue; } // a side wall without openings
      if (party || L < 1.7) { const m = style === 'ashlar' ? 'ashlar' : style === 'stone' ? 'rubble' : old ? 'plaster' : 'blank', u = { ashlar: 4, blank: 6 }[m] || 1, k = m === 'plaster' ? tint.map(v => v * .8) : tint, clad = L > 1.7 && r2 < .1 && top - gTop > 2.5; bt.wall(m, ax, az, bx, bz, ya, yb, clad ? gTop : top, clad ? gTop : top, 0, L / u, 0, (top - ya) / u, k, .8); if (clad) bt.wall('slate', ax, az, bx, bz, gTop, gTop, top, top, 0, L / 5, 0, (top - gTop) / 5, WHITE); continue; }
      const nx = (bz - az) / L, nz = -(bx - ax) / L, rot = Math.atan2(nx, nz), base = { stone: 'rubble', render: 'plaster', gallery: 'plaster', modern: 'blank', brick: 'brick', ashlar: 'ashlar', ware: 'ware' }[style], unit = { blank: 6, ashlar: 4, ware: 6 }, gm = style === 'ashlar' ? 'ashlar' : old ? gStone ? 'ashlar' : base : 'ashlar', U = unit[gm] || 1, V = unit[base] || 1;
      const pt = t => [ax + (bx - ax) * t, az + (bz - az) * t], put = (kind, t, y, sy = 1, v = R() * 97 | 0) => { const [x, z] = pt(t); if (y < w.terrain(x, z) + PASSAGE.h && bt.open(x, z, PASSAGE.w / 2 + KIND[kind][2] / 2)) return; const hw = KIND[kind][2] / 2 / L; for (const q of [t - hw, t, t + hw]) { const [X, Z] = pt(q); if (w.building(X + nx * .7, Z + nz * .7) || w.wallSolid(X + nx * .7, Z + nz * .7) && y < w.wallTop(X, Z) + (kind === 'win' || kind === 'mwin' || kind === 'pwin' || kind === 'strip' ? .5 : 1.6)) return; } fc.add(kind, x, y, z, rot, v, sy); }, lower = t => { const y = Math.max(...[-.8, 0, .8].map(e => w.terrain(...pt(Math.max(0, Math.min(1, t + e / L)))))); for (let q = gTop - 2.75; q > y + 3.3; q -= 2.9) put('win', t, q); }; // on a slope the ground floor gets further rows of windows above it
      if (spec && !single && L > 2.4) { // drawn from the photo description
        const [mat, hex] = WALLS[spec.wall] || WALLS.w, c = lin(hex), white = mat === 'plaster' ? lin('#ded9ce') : [1, 1, 1], col = c.map((v, i) => Math.min(1.6, v / white[i])), k = { ashlar: 4, ware: 6, slate: 5 }[mat] || 1, gmat = WALLS[spec.base] || WALLS.G, gk = { ashlar: 4, ware: 6, slate: 5 }[gmat[0]] || 1, gc = lin(gmat[1]).map((v, i) => Math.min(1.6, v / (gmat[0] === 'plaster' ? white[i] || 1 : 1)));
        if (!under) bt.wall(gmat[0], ax, az, bx, bz, ya, yb, gTop, gTop, 0, L / gk, 0, (gTop - ya) / gk, gc, .85); bt.wall(mat, ax, az, bx, bz, gTop, gTop, top, top, 0, L / k, 0, (top - gTop) / k, col);
        { const o1 = .08; bt.wall('ashlar', ax + nx * o1, az + nz * o1, bx + nx * o1, bz + nz * o1, gTop - .12, gTop - .12, gTop + .1, gTop + .1, 0, L / 4, .1, .16, WHITE); }
        const fl = Math.max(1, Math.round((top - gTop) / 3.05)), fh = (top - gTop) / fl, rows = spec.rows, up = rows.slice(1), slot = (s, y0, hgt, ground) => { let q = s; const wide = [...q].reduce((a, ch) => a + (KIND[CODE[ch]]?.[2] || 1.2) + .15, 0); if (wide > L + .4) { let keep = Math.max(1, Math.floor(q.length * L / wide)); q = q.slice(0, keep); } else if (wide < L * .55) q = q.repeat(Math.max(1, Math.round(L * .85 / wide))); const n = q.length; for (let i = 0; i < n; i++) { const kind = CODE[q[n - 1 - i]]; if (!kind) continue; const t = (i + .5) / n, [kw, kh] = KIND[kind].slice(2); if (kw > L + .1) continue; if (ground) lower(t); const v = kind === 'arch' ? spec.wall === 'R' ? 0 : off : q[n - 1 - i] === 'v' ? 1001 + 2 * (R() * 4 | 0) : KIND[kind][1] > 2 && !ground ? off + (R() < .12 ? 1 : 0) : R() * 97 | 0; if (ground) { const y = Math.max(...[-.5, 0, .5].map(e => w.terrain(...pt(Math.max(0, Math.min(1, t + e * kw / L)))))) + (kind === 'grille' || kind === 'pwin' || kind === 'win' ? .8 : 0); put(kind, t, y, Math.min(1, (gTop - .06 - y) / kh), v); } else { const s0 = SILL[kind] ?? .1; put(kind, t, y0 + s0, Math.min(kind === 'gal' || kind === 'wgal' ? 1.2 : 1.1, (hgt - s0 - .04) / kh), v); } } };
        if (!under) slot(rows[0], 0, 0, true); for (let f = 0; f < fl; f++) { const last = f === fl - 1; slot(!up.length ? 'w' : last ? up.at(-1) : up[Math.min(f, Math.max(0, up.length - 2))], gTop + f * fh, fh - (last ? .3 : 0)); }
        continue;
      }
      if (!under) bt.wall(gm, ax, az, bx, bz, ya, yb, gTop, gTop, 0, L / U, 0, (gTop - ya) / U, gm === base ? tint : WHITE, .8);
      const gb = Math.floor((L - .1) / 3.02), gy = t => { const [x, z] = pt(t); return Math.max(w.terrain(x, z), w.terrain(...pt(Math.max(0, t - 1.2 / L))), w.terrain(...pt(Math.min(1, t + 1.2 / L)))); }, fit = (kind, t, y0 = 0) => { const y = gy(t) + y0, h = KIND[kind][3], sy = Math.min(1, (gTop - .04 - y) / h); if (sy > .62) put(kind, t, y, sy); };
      if (under) ; else if (!gb) fit('grille', .5, .9); else { const dr = R() * gb | 0; for (let i = 0; i < gb; i++) { const t = (i + .5) / gb, [x, z] = pt(t), sh = !single && shopNear(x, z, 5.5); lower(t); fit(sh ? 'shop' : i === dr ? 'hdoor' : !old && R() < .16 ? 'garage' : 'grille', t, sh || i === dr ? 0 : 0); if (!sh && i !== dr) { const l = fc.l.get('grille')?.at(-1); if (l && l[0] === x && l[2] === z) l[1] += Math.max(0, Math.min(.85, gTop - .1 - l[1] - 1.75 * l[5])); } } }
      if (!single) {
        bt.wall(base, ax, az, bx, bz, gTop, gTop, top, top, 0, L / V, 0, (top - gTop) / V, tint); if (old) { const o1 = .07, bb = 'ashlar'; bt.wall(bb, ax + nx * o1, az + nz * o1, bx + nx * o1, bz + nz * o1, gTop - .12, gTop - .12, gTop + .1, gTop + .1, 0, L / 4, .1, .16, WHITE); }
        const fh = (top - gTop) / floors, neu = style === 'modern' || style === 'brick', gal = style === 'gallery' && gb > 0, nb = Math.max(1, Math.round(L / (neu ? 3.1 : 2.5)));
        for (let f = 0; f < floors; f++) { const y = gTop + f * fh, last = f === floors - 1 ? .3 : 0; if (gal && (f || floors < 3)) for (let i = 0; i < gb; i++) put('gal', (i + .5) / gb, y, (fh - last) / 3.1); else for (let i = 0; i < nb; i++) { const kind = neu ? (i + off) % 3 && nb > 1 ? 'mwin' : 'mbal' : (style === 'ashlar' ? f === 0 : (f === 0 && off < 3) || (i + off) % 3 === 0) ? 'door' : 'win', [, , kw, kh] = KIND[kind]; if (L < kw + .2) { if (neu && L > 2) put('mwin', .5, y + .9, Math.min(1, (fh - 1 - last) / 1.55), off); continue; } const y0 = { win: .62, door: .16, mwin: .92, mbal: .1 }[kind]; put(kind, (i + .5) / nb, y + y0, Math.min(1.08, (fh - y0 - last - .05) / kh), neu ? R() * 9 | 0 : off + (R() < .15 ? 5 : 0)); } }
      }
    }
    if (!plain && b.h > 4) for (const ring of b.r) for (let i = 0; i < ring.length; i += 2) { // projecting cornice on open edges
      const q = (i + 2) % ring.length, ax = ring[i], az = ring[i + 1], bx = ring[q], bz = ring[q + 1], L = Math.hypot(bx - ax, bz - az); if (L < 1.7) continue; const nx = (bz - az) / L, nz = -(bx - ax) / L; if ([.1, .5, .9].some(t => { const X = ax + (bx - ax) * t + nx * .5, Z = az + (bz - az) * t + nz * .5; return w.building(X, Z) || w.wallSolid(X, Z) && top < w.wallTop(X, Z) + 2.2; })) continue;
      const o1 = .38, h = .26, A = [ax + nx * o1, az + nz * o1], Z = [bx + nx * o1, bz + nz * o1], bb = bt.get('blank', ax, az); bt.wall('blank', ...A, ...Z, top - h, top - h, top + .03, top + .03, 0, L / 6, 0, .05, [.9, .88, .84]);
      bt.tri(bb, [ax, top - h, az], [A[0], top - h, A[1]], [Z[0], top - h, Z[1]], [0, 0], [0, .1], [1, .1], [.6, .6, .6]); bt.tri(bb, [ax, top - h, az], [Z[0], top - h, Z[1]], [bx, top - h, bz], [0, 0], [1, .1], [1, 0], [.6, .6, .6]);
      const sb = bt.get('slate', ax, az); bt.tri(sb, [ax, top + .06, az], [bx, top + .06, bz], [Z[0], top + .03, Z[1]], [0, 0], [L / 5, 0], [L / 5, .08], WHITE, [0, 1, 0]); bt.tri(sb, [ax, top + .06, az], [Z[0], top + .03, Z[1]], [A[0], top + .03, A[1]], [0, 0], [L / 5, .08], [0, .08], WHITE, [0, 1, 0]);
    }
    if (b.roof && b.k === 'h' && b.h > 5) { const V = b.roof.v, ks = []; for (let i = 0; i < V.length; i += 3) if (V[i + 2] > 1.2) ks.push(i); if (ks.length && R() < .75) { const k = pick(ks), x = V[k] + .3, z = V[k + 1] + .3, y = top + V[k + 2] * .4, r = [x - .35, z - .3, x + .35, z - .3, x + .35, z + .3, x - .35, z + .3]; for (let i = 0; i < 8; i += 2) bt.wall('blank', r[i], r[i + 1], r[(i + 2) % 8], r[(i + 3) % 8], y, y, y + 1.5, y + 1.5, 0, .1, 0, .2, [.85, .8, .74]); bt.cap('flat', [r], () => y + 1.5, [.4, .38, .36]); } }
    if (b.bare?.open) continue; // its roof is modelled in landmarks.js
    if (b.roof) {
      const V = b.roof.v, seen = ROOFS[index], rm = seen?.clay ? 'clay' : 'slate', sl = b.k === 'c' ? .75 : Math.min(.52, 4.7 / V.reduce((a, v, i) => i % 3 === 2 && v > a ? v : a, 1)), col = seen && !seen.clay ? seen.tint : [1, 1, 1].map(() => .86 + r * .28), at = k => [V[k * 3], top + V[k * 3 + 2] * sl, V[k * 3 + 1]];
      for (const f of b.roof.p) {
        let ei = 0; for (let i = 0; i < f.length; i++) if (V[f[i] * 3 + 2] === 0 && V[f[(i + 1) % f.length] * 3 + 2] === 0) ei = i;
        const E = at(f[ei]), F = at(f[(ei + 1) % f.length]), l = Math.hypot(F[0] - E[0], F[2] - E[2]) || 1, dx = (F[0] - E[0]) / l, dz = (F[2] - E[2]) / l;
        const pts = f.map(k => { const q = at(k), u = (q[0] - E[0]) * dx + (q[2] - E[2]) * dz, v = V[k * 3 + 2] * 1.13; return { q, uv: new THREE.Vector2(u, v) }; });
        const bb = bt.get(rm, o[0], o[1]);
        for (const t of THREE.ShapeUtils.triangulateShape(pts.map(p => p.uv), [])) { let [p, q, s] = t.map(i => pts[i]); if ((q.q[0] - p.q[0]) * (s.q[2] - p.q[2]) - (q.q[2] - p.q[2]) * (s.q[0] - p.q[0]) > 0) [q, s] = [s, q]; bt.tri(bb, p.q, q.q, s.q, ...[p, q, s].map(k => [k.uv.x / 5, k.uv.y / 5]), col); }
      }
    } else if (!b.cat) { const tone = b.k === 'c' ? [.7, .72, .76] : ROOFS[index]?.flat || [[.36, .37, .4], [.5, .5, .5], [.62, .6, .56], [.42, .44, .45]][index % 4]; bt.cap(b.k === 'c' ? 'slate' : 'flat', b.r, () => top, tone); if ((b.k === 'w' || top - lo < 5) && b.h <= 9) flatRoof(bt, w, b, top, tone); if (b.h > 9) for (let i = 0; i < o.length; i += 2) { const q = (i + 2) % o.length; bt.wall('blank', o[i], o[i + 1], o[q], o[q + 1], top, top, top + .7, top + .7, 0, 1, 0, .1, tint); bt.wall('blank', o[q], o[q + 1], o[i], o[i + 1], top, top, top + .7, top + .7, 0, 1, 0, .1, tint); } }
    else bt.cap('slate', b.r, () => top, WHITE);
  }
  bt.est = fc.est = false;
}

// Side walls and ceiling of the passages through buildings.
function passageLining(bt, w, d) {
  for (const line of d.passages) { const p = longer(line, .15), q = []; for (let i = 2; i < p.length; i += 2) { const L = Math.hypot(p[i] - p[i - 2], p[i + 1] - p[i - 1]), n = Math.max(1, Math.round(L / 3)); for (let k = i > 2 ? 1 : 0; k <= n; k++) q.push([p[i - 2] + (p[i] - p[i - 2]) * k / n, p[i - 1] + (p[i + 1] - p[i - 1]) * k / n]); }
    const side = q.map((c, i) => { const a = q[Math.max(0, i - 1)], b = q[Math.min(q.length - 1, i + 1)], L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nx = -(b[1] - a[1]) / L, nz = (b[0] - a[0]) / L, u = i && i < q.length - 1 ? Math.hypot(c[0] - a[0], c[1] - a[1]) || 1 : 1, k = i && i < q.length - 1 ? 1 / Math.max(.5, Math.abs((c[0] - a[0]) / u * nz - (c[1] - a[1]) / u * nx)) : 1, h = PASSAGE.w / 2 * k; return [[c[0] + nx * h, c[1] + nz * h], [c[0] - nx * h, c[1] - nz * h], w.terrain(...c) + PASSAGE.h]; });
    const cuts = bt.cuts; bt.cuts = []; let run = 0; for (let i = 1; i < q.length; i++) { const [l0, r0, h0] = side[i - 1], [l1, r1, h1] = side[i], L = Math.hypot(q[i][0] - q[i - 1][0], q[i][1] - q[i - 1][1]), y = (a) => w.terrain(...a) - .3, u0 = run / 3, u1 = (run += L) / 3, tone = [.92, .9, .84];
      bt.wall('blank', ...l1, ...l0, y(l1), y(l0), h1, h0, u1, u0, 0, 1, tone, .7); bt.wall('blank', ...r0, ...r1, y(r0), y(r1), h0, h1, u0, u1, 0, 1, tone, .7);
      const b = bt.get('blank', ...q[i]), A = [l0[0], h0, l0[1]], B = [l1[0], h1, l1[1]], C = [r1[0], h1, r1[1]], E = [r0[0], h0, r0[1]], c = [.75, .73, .7]; bt.tri(b, A, C, B, [0, 0], [1, 1], [0, 1], c, [0, -1, 0]); bt.tri(b, A, E, C, [0, 0], [1, 0], [1, 1], c, [0, -1, 0]); }
    bt.cuts = cuts; }
}

function romanWall(bt, w, d) {
  const area = r => { let s = 0; for (let i = 0; i < r.length; i += 2) { const j = (i + 2) % r.length; s += r[i] * r[j + 1] - r[j] * r[i + 1]; } return s; };
  const onGate = (x, z) => d.gates.some(g => { const dx = x - g.x, dz = z - g.z, u = -dx * g.vz + dz * g.vx, v = dx * g.vx + dz * g.vz; return Math.abs(u) < g.w / 2 + d.wall.pier + .05 && Math.abs(v) < g.d / 2 + (g.name === 'Porta Miñá' ? 0 : .6); });
  for (const poly of d.wall.polys) {
    const rings = poly.map((r, k) => { // orient and subdivide
      let q = []; for (let i = 0; i < r.length; i += 2) q.push([r[i], r[i + 1]]); if ((area(r) > 0) !== (k === 0)) q.reverse();
      return q.flatMap((a, i) => { const b = q[(i + 1) % q.length], n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / (d.gates.some(g => Math.hypot((a[0] + b[0]) / 2 - g.x, (a[1] + b[1]) / 2 - g.z) < 16 + Math.hypot(b[0] - a[0], b[1] - a[1]) / 2) ? .5 : 4))); return Array.from({ length: n }, (_, j) => [a[0] + (b[0] - a[0]) * j / n, a[1] + (b[1] - a[1]) * j / n]); });
    });
    bt.cap('sand', rings.map(r => r.flat()), (x, z) => w.wallTop(x, z), WHITE, 1 / 6, [0, 1, 0], 3);
    for (const q of rings) {
      const n = q.length, nor = q.map((a, i) => { const b = q[(i + 1) % n], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [(b[1] - a[1]) / l, -(b[0] - a[0]) / l]; }); let run = 0;
      const inn = q.map((a, i) => { const p = nor[(i + n - 1) % n], c = nor[i], k = Math.max(.35, 1 + p[0] * c[0] + p[1] * c[1]); return [a[0] - (p[0] + c[0]) / k * .55, a[1] - (p[1] + c[1]) / k * .55]; }), ends = [];
      for (let i = 0; i < n; i++) {
        const a = q[i], b = q[(i + 1) % n], L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L < .02) continue; const u0 = run / 5, u1 = (run += L) / 5;
        const ta = w.wallTop(...a), tb = w.wallTop(...b), ga = w.terrain(...a) - .5, gb = w.terrain(...b) - .5, mx = (a[0] + b[0]) / 2, mz = (a[1] + b[1]) / 2, gate = onGate(mx, mz);
        const ramp = w.rampSegs.some(r => { const e = r.pts.at(-1), f = r.pts.at(-2); return Math.min(Math.hypot(e[0] - mx, e[1] - mz), Math.hypot((e[0] + f[0]) / 2 - mx, (e[1] + f[1]) / 2 - mz)) < r.w / 2 + .6; }) || Math.abs((mx - 264) * 12 + (mz - 181.3) * 13.4) / 18 < .9 && mx > 263.4 && mx < 277.2; // opening where stairs or a ramp arrive, and the house at the bend by A Mosqueira, whose wall stands on the edge of the walk
        const pedro = d.gates.some(g => g.name === 'Porta de San Pedro' && Math.hypot(mx - g.x, mz - g.z) < 14), mina = d.gates.some(g => g.name === 'Porta Miñá' && Math.hypot(mx - g.x, mz - g.z) < 17.5 && mz > 117.9);
        const ph = gate || ramp ? 0 : w.insideWall(mx + nor[i][0] * 2, mz + nor[i][1] * 2) ? .55 : 1.05;
        const sant = d.gates.some(g => { const dx = mx - g.x, dz = mz - g.z, side = -dx * g.vz + dz * g.vx; return g.name === 'Porta de Santiago' && Math.hypot(dx, dz) < 19 && side > 0; }), face = 'wall';
        const outer = !gate && ph > .9, k = outer ? pedro || mina || sant ? .3 : .7 : 0, fa = [a[0] + (a[0] - inn[i][0]) * k, a[1] + (a[1] - inn[i][1]) * k], j = (i + 1) % n, fb = [b[0] + (b[0] - inn[j][0]) * k, b[1] + (b[1] - inn[j][1]) * k];
        if (outer && (pedro || mina || sant)) { // San Pedro: granite towers with a darker slate rim. Santiago: granite blocks with two metres of slate on top. Miñá: granite blocks below, thin slate above
          const blocks = mx < -252 ? 5.4 : 4.3, rim = pedro ? 1.1 : sant ? 2 : Math.min(ta - ga, tb - gb) + ph - .5 - blocks, mix = (p, q, y0, y1, y) => { const t = (y - y0) / (y1 - y0); return [p[0] + (q[0] - p[0]) * t, y, p[1] + (q[1] - p[1]) * t]; }, ya = ta + ph - rim, yb = tb + ph - rim, u = [run - L, run], g = bt.get(pedro ? 'granite' : 'blocks', ...a), r = bt.get('wall', ...a), A = mix(fa, a, ga, ta + ph, ya), Q = mix(fb, b, gb, tb + ph, yb), uv = (s, y) => [s / TILE[0], (y - 440) / TILE[1]];
          bt.tri(g, [fa[0], ga, fa[1], .8], A, Q, uv(u[0], ga), uv(u[0], ya), uv(u[1], yb), WHITE); bt.tri(g, [fa[0], ga, fa[1], .8], Q, [fb[0], gb, fb[1], .8], uv(u[0], ga), uv(u[1], yb), uv(u[1], gb), WHITE);
          const dark = pedro ? [.72, .7, .67] : sant ? [.62, .6, .55] : [.34, .335, .31], T = [a[0], ta + ph, a[1]], U = [b[0], tb + ph, b[1]]; bt.tri(r, A, T, U, [u0, 0], [u0, rim / 5], [u1, rim / 5], dark); bt.tri(r, A, U, Q, [u0, 0], [u1, rim / 5], [u1, 0], dark);
        } else { const bb = bt.get(face, ...a), A = [fa[0], ga, fa[1], .62], Bq = [fb[0], gb, fb[1], .62], C = [b[0], tb + ph, b[1]], D = [a[0], ta + ph, a[1]], v1 = (ta + ph - ga) / 5; bt.tri(bb, A, D, C, [u0, 0], [u0, v1], [u1, v1], WHITE); bt.tri(bb, A, C, Bq, [u0, 0], [u1, v1], [u1, 0], WHITE); }
        ends[i] = ph && [a, inn[i], ta, b, inn[(i + 1) % n], tb, ph, u0];
        if (!ph) continue; const c = inn[i], e = inn[(i + 1) % n];
        bt.wall('wall', ...e, ...c, tb - .05, ta - .05, tb + ph, ta + ph, u1, u0, 0, ph / 5, WHITE, .8);
        const bb = bt.get('wall', ...a), A = [a[0], ta + ph, a[1]], B = [b[0], tb + ph, b[1]], C = [e[0], tb + ph, e[1]], D = [c[0], ta + ph, c[1]];
        bt.tri(bb, A, D, C, [u0, 0], [u0, .11], [u1, .11], WHITE, [0, 1, 0]); bt.tri(bb, A, C, B, [u0, 0], [u1, .11], [u1, 0], WHITE, [0, 1, 0]);
      }
      for (let i = 0; i < n; i++) { const e = ends[i], prev = ends[(i + n - 1) % n], next = ends[(i + 1) % n]; if (!e) continue; const [a, ia, ta, b, ib, tb, ph, u] = e, close = (p, q, t, h) => { for (const [s, r] of [[p, q], [q, p]]) bt.wall('wall', ...s, ...r, t - .05 + ph - h, t - .05 + ph - h, t + ph, t + ph, u, u + .11, 0, h / 5, WHITE, .8); }; // stone end where the parapet stops or gets lower
        if (prev === 0 || prev && prev[6] < ph) close(a, ia, ta, prev ? ph - prev[6] : ph); if (next === 0 || next && next[6] < ph) close(b, ib, tb, next ? ph - next[6] : ph); }
    }
  }
  for (const r of w.rampSegs) for (let i = 1; i < r.pts.length; i++) {
    const [ax, ay, ah] = r.pts[i - 1], [bx, by, bh] = r.pts[i], L = Math.hypot(bx - ax, by - ay), dx = (bx - ax) / L, dz = (by - ay) / L, k = r.w / 2, ex = r.w / 2 * .7;
    const n = r.steps ? Math.max(1, Math.round(Math.abs(bh - ah) / .19)) : 1;
    for (let j = 0; j < n; j++) {
      const f0 = j / n * (L + 2 * ex) - ex, f1 = (j + 1) / n * (L + 2 * ex) - ex, h = t => ah + (bh - (!r.steps && i === r.pts.length - 1 ? .15 : 0) - ah) * Math.max(0, Math.min(1, t / L)), y0 = r.steps ? h((f0 + f1) / 2) : h(f0), y1 = r.steps ? y0 : h(f1);
      const P = (f, s) => [ax + dx * f - dz * k * s, ay + dz * f + dx * k * s], a = P(f0, -1), b = P(f1, -1), c = P(f1, 1), e = P(f0, 1), bb = bt.get('ashlar', ax, ay);
      const V = (p, y) => [p[0], y, p[1]], uv = p => [p[0] / 4, p[1] / 4];
      bt.tri(bb, V(a, y0), V(e, y0), V(c, y1), uv(a), uv(e), uv(c), WHITE, [0, 1, 0]); bt.tri(bb, V(a, y0), V(c, y1), V(b, y1), uv(a), uv(c), uv(b), WHITE, [0, 1, 0]);
      const g0 = Math.min(w.terrain(ax, ay), w.terrain(bx, by)) - .5;
      for (const [p, q, yp, yq] of [[a, b, y0, y1], [b, c, y1, y1], [c, e, y1, y0], [e, a, y0, y0]]) bt.wall('ashlar', ...p, ...q, g0, g0, yp, yq, 0, Math.hypot(q[0] - p[0], q[1] - p[1]) / 4, 0, (yp - g0) / 4, WHITE, .8);
    }
  }
}
// The ten gates: a granite arch through the wall, ringed with voussoirs, carrying the walk on top between two parapets.
function gates(scene, w, d, mats) {
  const own = source => { const m = source.clone(); m.vertexColors = false; m.side = THREE.DoubleSide; for (const k of ['map', 'bumpMap']) { m[k] = m[k].clone(); m[k].repeat.set(1 / TILE[0], 1 / TILE[1]); } return m; }, pale = own(mats.granite), old = own(mats.blocks), olds = []; const pales = [], irons = [];
  const mat = surface('ashlar', { vertexColors: false, side: THREE.DoubleSide }), floor = surface('gravel', { vertexColors: false }), stones = [], decks = [], slates = [];
  for (const g of d.gates) {
    const pedro = g.name === 'Porta de San Pedro' || g.name === 'Porta Miñá', y0 = w.terrain(g.x, g.z), W = g.w / 2, P = W + d.wall.pier, D = g.d, rise = g.rise ?? Math.min(W, g.h * .55), sp = g.h - rise, end = x => w.wallTop(g.x + g.vz * x, g.z - g.vx * x) - y0, tl = end(-P), tr = end(P); // local x runs along the wall, z through it
    const m4 = new THREE.Matrix4().makeBasis(new THREE.Vector3(g.vz, 0, -g.vx), new THREE.Vector3(0, 1, 0), new THREE.Vector3(g.vx, 0, g.vz)).setPosition(g.x, y0, g.z);
    const add = (geo, list = g.name === 'Porta Miñá' ? olds : pedro ? pales : stones) => { geo = geo.index ? geo.toNonIndexed() : geo; const p = geo.attributes.position, n = geo.attributes.normal, u = geo.attributes.uv; for (let k = 0; k < p.count; k++) { const a = Math.abs(n.getX(k)), b = Math.abs(n.getY(k)), c = Math.abs(n.getZ(k)); c >= a && c >= b ? u.setXY(k, p.getX(k), p.getY(k)) : a >= b ? u.setXY(k, p.getZ(k), p.getY(k)) : u.setXY(k, p.getX(k), p.getZ(k)); } geo.applyMatrix4(m4); list.push(geo); };
    const slab = (pts, z0, z1, list) => { const s = new THREE.Shape(pts.map(p => new THREE.Vector2(...p))); add(new THREE.ExtrudeGeometry(s, { depth: z1 - z0, bevelEnabled: false }).translate(0, 0, z0), list); }, arc = (a, k = 0) => [Math.cos(a) * (W + k), sp + Math.sin(a) * (rise + k)];
    const hole = []; for (let i = 0; i <= 28; i++) hole.push(arc(Math.PI * (1 - i / 28)));
    slab([[-P, -1.5], [-W, -1.5], ...hole, [W, -1.5], [P, -1.5], [P, tr - .04], [-P, tl - .04]], -D / 2, D / 2);
    if (g.name === 'Porta de San Fernando') for (const e of [-1, 1]) { const f = e * D / 2, z = (a, b) => e > 0 ? [f + a, f + b] : [f - b, f - a]; // granite ring and corner pilasters, slate masonry between them and a row of corbels, from photographs
      const ring = []; for (let i = 0; i <= 28; i++) ring.push(arc(Math.PI * (1 - i / 28), .78)); slab([[-P, sp], ...ring, [P, sp], [P, tr - .35], [-P, tl - .35]], ...z(0, .04), slates);
      for (const q of [-1, 1]) { const x0 = Math.min(q * P, q * (P - 1.1)), t = q < 0 ? tl : tr; slab([[x0, sp], [x0 + 1.1, sp], [x0 + 1.1, t - .3], [x0, t - .3]], ...z(0, .16)); const b0 = Math.min(q * W, q * P), b1 = Math.max(q * W, q * P); slab([[b0, -.5], [b1, -.5], [b1, sp - .3], [b0, sp - .3]], ...z(0, .2)); slab([[b0 - .12, sp - .3], [b1 + .12, sp - .3], [b1 + .12, sp], [b0 - .12, sp]], ...z(0, .36)); }
      for (let x = -P + .3; x < P; x += .62) { const t = tl + (tr - tl) * (x + P) / (2 * P); slab([[x - .13, t - .62], [x + .13, t - .62], [x + .13, t - .2], [x - .13, t - .2]], ...z(0, .3)); } }
    slab([[-P, tl - .1], [P, tr - .1], [P, tr], [-P, tl]], -D / 2, D / 2, decks);
    const n = 2 * Math.round((Math.PI * (W + rise) / 2) / 1.3) + 1; for (let i = 0; i < n; i++) { const a = Math.PI * (i + .012) / n, b = Math.PI * (i + .988) / n, m = (a + b) / 2, key = i === n >> 1, k = Math.min(key ? 1 : .8, Math.min(tl, tr) - g.h - .5); for (const e of [-1, 1]) slab([arc(a, -.03), arc(m, -.03), arc(b, -.03), arc(b, k), arc(m, k), arc(a, k)], ...(e < 0 ? [-D / 2 - (key ? .13 : .06), -D / 2 + .1] : [D / 2 - .1, D / 2 + (key ? .13 : .06)])); }
    const rows = Math.max(3, Math.round(sp / .62)); for (const q of [-1, 1]) for (const e of [-1, 1]) for (let i = 0; i < rows; i++) add(new THREE.BoxGeometry(d.wall.pier - (i % 2 ? .28 : .04), sp / rows - .03, .3).translate(q * (W + (d.wall.pier - (i % 2 ? .28 : .04)) / 2 - .03), (i + .5) * sp / rows, e * D / 2)); // quoins
    for (const e of [-1, 1]) { if (g.name === 'Porta do Bispo Odoario') continue; // its granite parapet is in landmarks.js
      if (pedro && !w.insideWall(g.x + g.vx * e * (D / 2 + 2), g.z + g.vz * e * (D / 2 + 2))) { // the side of the Ronda has a moulded edge and an iron railing
      const z = e * D / 2; slab([[-P, tl - .35], [P, tr - .35], [P, tr], [-P, tl]], z - .3, z + .28); for (let x = -P; x <= P; x += .13) add(new THREE.BoxGeometry(.025, 1.15, .025).translate(x, (tl + tr) / 2 + .575, z), irons); for (const h of [.1, .95, 1.15]) add(new THREE.BoxGeometry(2 * P, .045, .05).translate(0, (tl + tr) / 2 + h, z), irons); continue; }
      const h = w.insideWall(g.x + g.vx * e * (D / 2 + 2), g.z + g.vz * e * (D / 2 + 2)) ? .55 : 1.05, z = e * (D / 2 - .2); slab([[-P, tl - .3], [P, tr - .3], [P, tr - .02], [-P, tl - .02]], e * D / 2 - .2, e * D / 2 + .2); slab([[-P, tl], [P, tr], [P, tr + h], [-P, tl + h]], z - .22, z + .22); slab([[-P, tl + h], [P, tr + h], [P, tr + h + .12], [-P, tl + h + .12]], z - .29, z + .29); } // string course, parapet, coping
  }
  for (const [l, m] of [[stones, mat], [decks, floor], [slates, surface('wall', { vertexColors: false })], [pales, pale], [olds, old], [irons, new THREE.MeshStandardMaterial({ color: '#23272a', roughness: .6, metalness: .3 })]]) { if (!l.length) continue; const o = new THREE.Mesh(mergeGeometries(l), m); o.castShadow = o.receiveShadow = true; scene.add(o); }
}
let coverPixels; const pixels = c => coverPixels ??= c.getContext('2d').getImageData(0, 0, c.width, c.height).data; // read once, shared by trees, kerbs and streets
export function instances(scene, geo, mat, list, shadow = true) { // list of [x,y,z,rot,scale,colour?], split into tiles for culling
  const tiles = new Map(); for (const i of list) { const k = Math.floor(i[0] / CH) + ',' + Math.floor(i[2] / CH); (tiles.get(k) || tiles.set(k, []).get(k)).push(i); }
  const o = new THREE.Object3D(), out = []; for (const l of tiles.values()) { const m = new THREE.InstancedMesh(geo, mat, l.length); l.forEach((i, k) => { o.position.set(i[0], i[1], i[2]); o.rotation.set(i[6] || 0, i[3], i[7] || 0); o.scale.setScalar(i[4]); o.updateMatrix(); m.setMatrixAt(k, o.matrix); if (i[5]) m.setColorAt(k, i[5]); }); m.castShadow = shadow; m.receiveShadow = true; m.computeBoundingSphere(); scene.add(m); out.push(m); } return out;
}
export const merged = parts => { const g = new THREE.BufferGeometry(), P = [], N = [], C = []; for (const [geo, col] of parts) { const q = geo.index ? geo.toNonIndexed() : geo, c = lin(col); P.push(...q.attributes.position.array); N.push(...q.attributes.normal.array); for (let i = 0; i < q.attributes.position.count; i++) C.push(...c); } g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); return g; };
// Full tree models near the rider, leaf-card crowns further away.
const inLane = (x, z) => { const a = (x + 227) * .624 + (z - 144.6) * .7815, b = (z - 144.6) * .624 - (x + 227) * .7815; return a > -4 && a < 94 && b > -6.5 && b < 4; }; // Rúa do Moucho
function trees(scene, w, d, cover) {
  const M = models.trees, bark = surface('bark', { vertexColors: false, unit: 2 }), list = [], o = new THREE.Object3D(), c = new THREE.Color();
  for (const [x, z, wood] of d.trees) { if (w.building(x, z) || w.wallSolid(x, z)) continue; const y = w.terrain(x, z), k = wood > 2 ? 0 : wood ? 2 + (R() * 2 | 0) : R() < .7 ? R() * 2 | 0 : 2 + (R() * 2 | 0); list.push({ young: wood === 3, round: wood === 4, x, y, z, k, r: R() * 6.3, s: .78 + R() * .45, c: new THREE.Color().setHSL(.19 + R() * .08, .3 + R() * .2, .62 + R() * .16), rx: Math.atan2(w.terrain(x, z + 2) - w.terrain(x, z - 2), 4), rz: Math.atan2(w.terrain(x + 2, z) - w.terrain(x - 2, z), 4) }); }
  const FALL = ['#d9a441', '#cf8a35', '#b96a34', '#9c4e2c', '#bfa845', '#93994a', '#718448', '#dcb35a'], PUFF = ['#f2be62', '#f09a72', '#e68378', '#f5d87e', '#9bbd74', '#84b080', '#ecadb4', '#f4cc8e'];
  for (const t of list) { t.c = new THREE.Color(R() < .72 ? pick(FALL) : '#66823a').multiplyScalar(.85 + R() * .3); t.pc = new THREE.Color(pick(PUFF)).multiplyScalar(.92 + R() * .16); if (t.young) { t.c.set(R() < .6 ? '#8d4a38' : '#b0753c'); t.s = .3 + R() * .07; } if (t.round) { t.c.set('#5d7a3c'); t.s = .4 + R() * .06; } }
  // Every tree is where the map has one. Those standing in paving get an iron grate in a granite frame, level with the paving.
  const cd = pixels(cover), pits = list.filter(t => { const k = w.px(t.x, t.z); return k >= 0 && cd[k + 1] > 110 && cd[k + 2] < 90; }).map(t => [t.x, t.y + .015, t.z, 0, 1]);
  nearInstances(scene, merged([[new THREE.BoxGeometry(1.3, .03, 1.3).translate(0, -.01, 0), '#33281f'], ...[-1, 1].flatMap(s => [[new THREE.BoxGeometry(.12, .04, 1.5).translate(s * .69, 0, 0), '#8f8c85'], [new THREE.BoxGeometry(1.26, .04, .12).translate(0, 0, s * .69), '#8f8c85'], ...[.32, .43, .54].flatMap(e => [[new THREE.BoxGeometry(.05, .03, e * 2 + .05).translate(s * e, 0, 0), '#2d2f31'], [new THREE.BoxGeometry(e * 2 + .05, .03, .05).translate(0, 0, s * e), '#2d2f31']])])]), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .95 }), pits, 64, 80);
  const crown = m => { // cards sampled from the real leaves, so the far crown keeps the outline of the near one
    const p = m.leaf.attributes.position, n = p.count / 4, P = [], N = [], U = [], v = new THREE.Vector3(), q = new THREE.Quaternion(), e = new THREE.Vector3(), mid = m.h * .62; for (let i = 0; i < 64; i++) { const j = (i / 64 * n | 0) * 4; e.fromBufferAttribute(p, j); q.setFromEuler(new THREE.Euler(R() * 3, R() * 6, R() * 3)); const nn = e.clone().sub(new THREE.Vector3(0, mid * .7, 0)).normalize(); for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]]) { v.set(a * .85, b * .85, 0).applyQuaternion(q).add(e); P.push(v.x, v.y, v.z); N.push(nn.x, nn.y, nn.z); U.push(a * .5 + .5, b * .5 + .5); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); return g; };
  // Plump storybook cloud-puff crowns for Artistic mode, with normals blended outward from the crown center so each tree shades as one fluffy mass.
  const puffGeo = (m, k) => {
    const h = m.h, s = h / 9.5, shapes = [
      [[0, .64, 0, 2.25], [1.6, .56, .7, 1.65], [-1.5, .58, .9, 1.6], [.5, .55, -1.55, 1.62], [-1.05, .60, -1.2, 1.52], [0, .82, .15, 1.5]],
      [[0, .60, 0, 2.45], [1.9, .54, .35, 1.62], [-1.8, .55, .6, 1.6], [.9, .53, -1.65, 1.55], [-1.1, .56, -1.45, 1.5], [0, .76, -.1, 1.58]],
      [[0, .62, 0, 2.15], [1.45, .55, 1.05, 1.56], [-1.4, .57, -.82, 1.6], [1.1, .59, -1.1, 1.48], [-1.0, .54, 1.18, 1.44], [0, .81, .1, 1.48]],
      [[0, .58, 0, 1.98], [0, .77, .12, 1.65], [1.15, .54, .48, 1.42], [-1.1, .55, -.45, 1.4], [.22, .66, -1.15, 1.38]],
    ];
    const parts = shapes[k % shapes.length].map(([x, yh, z, rad]) => {
      const g = new THREE.SphereGeometry(rad * s, 10, 8); g.deleteAttribute('uv'); g.translate(x * s, h * yh, z * s); return g;
    });
    const g = mergeGeometries(parts), P = g.attributes.position, N = g.attributes.normal, c0 = new THREE.Vector3(0, h * .52, 0), v = new THREE.Vector3(), n = new THREE.Vector3();
    for (let i = 0; i < P.count; i++) {
      v.fromBufferAttribute(P, i).sub(c0).normalize(); n.fromBufferAttribute(N, i).lerp(v, .62); n.y += .22; n.normalize(); N.setXYZ(i, n.x, n.y, n.z);
    }
    return g;
  };
  const puffMat = new THREE.MeshStandardMaterial({ roughness: .92, metalness: 0 }), IM = (g, m, n, sh) => { const x = new THREE.InstancedMesh(g, m, n); x.castShadow = sh; x.receiveShadow = true; x.frustumCulled = false; x.count = 0; scene.add(x); return x; };
  const fl = [], S = M.map((m, k) => { const n = list.filter(t => t.k === k).length || 1, leaf = tintLeaf(new THREE.MeshStandardMaterial({ map: m.map, alphaTest: .4, side: THREE.DoubleSide, roughness: .7, envMapIntensity: .8 })), tr = new THREE.CylinderGeometry(.09, .22, m.h * .58, 7), pg = puffGeo(m, k); tr.translate(0, m.h * .29, 0);
    return { nb: IM(m.branch, bark, 90, true), nl: IM(m.leaf, leaf, 90, true), fc: IM(crown(m), leaf, n, false), ft: IM(tr, bark, n, false), nt: IM(tr, bark, 90, true), np: IM(pg, puffMat, 90, true), fp: IM(pg, puffMat, n, false) }; });
  const setArt = on => { for (const s of S) { s.nb.visible = s.nl.visible = s.fc.visible = !on; s.nt.visible = s.np.visible = s.fp.visible = on; } };
  setArt(style.id === 'art');
  { const P = [], U = [], N = []; for (let i = 0; i < 120; i++) { const a = R() * 6.3, q = .3 + Math.sqrt(R()) * 3, x = Math.cos(a) * q, z = Math.sin(a) * q, b = R() * 6.3, s = .035 + R() * .04, y = .015 + R() * .02; for (const [u, v] of [[-1, -1], [1, 1], [1, -1], [-1, -1], [-1, 1], [1, 1]]) { P.push(x + (Math.cos(b) * u - Math.sin(b) * v) * s, y + (u + v) * .008, z + (Math.sin(b) * u + Math.cos(b) * v) * s); U.push(u * .5 + .5, v * .5 + .5); N.push(0, 1, 0); } } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); fl.push(IM(g, tintLeaf(new THREE.MeshStandardMaterial({ map: M[0].map, alphaTest: .35, side: THREE.DoubleSide, roughness: .9 })), 180, false)); }
  let lx = 1e9, lz = 0; lod.f.push(p => {
    if (Math.hypot(p.x - lx, p.z - lz) < 4) return; lx = p.x; lz = p.z; const near = list.filter(t => (t.q = (t.x - lx) ** 2 + (t.z - lz) ** 2) < 2116).sort((a, b) => a.q - b.q).slice(0, quality.trees), set = new Set(near), put = (m, t) => { if (m.count >= m.instanceMatrix.count) return; m.setMatrixAt(m.count, o.matrix); m.setColorAt(m.count++, t); }; for (const s of S) for (const k in s) s[k].count = 0; fl[0].count = 0; const W = c.set('#fff');
    for (const t of list) { o.position.set(t.x, t.y, t.z); o.rotation.set(0, t.r, 0); o.scale.setScalar(t.s); o.updateMatrix(); const s = S[t.k]; if (t.q > 422500) continue; if (set.has(t)) { put(s.nb, W); put(s.nt, W); put(s.nl, t.c); put(s.np, t.pc); o.rotation.set(-t.rx, 0, t.rz); o.scale.setScalar(1); o.updateMatrix(); put(fl[0], t.c); } else { put(s.fc, t.c); put(s.ft, W); put(s.fp, t.pc); } }
    setArt(style.id === 'art');
    for (const m of [...S.flatMap(s => Object.values(s)), fl[0]]) { m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; } });
  return setArt;
}
// Granite kerb stones along the edge of the asphalt, left out where another street joins, and manhole covers.
function kerbs(scene, w, d, cover) {
  const cd = pixels(cover), asphalt = (x, z) => { const k = w.px(x, z); return k >= 0 && cd[k] > 110; }, L1 = pavements(scene, w, d, scene.getObjectByName('ground').material), L2 = [];
  for (const r of d.roads) if (isCar(r.k)) { let m = R() * 30; for (let i = 2; i < r.p.length; i += 2) { const ax = r.p[i - 2], az = r.p[i - 1], L = Math.hypot(r.p[i] - ax, r.p[i + 1] - az); if (L < .4) continue; const dx = (r.p[i] - ax) / L, dz = (r.p[i + 1] - az) / L; for (; m < L; m += 34) { const x = ax + dx * m - dz * r.w * .2, z = az + dz * m + dx * r.w * .2; if (asphalt(x, z)) L2.push([x, w.ground(x, z) + .02, z, 0, 1, 0, 0]); } m -= L; } }
  const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'); x.fillStyle = '#4b4a48'; x.fillRect(0, 0, 128, 128); x.strokeStyle = '#2b2b2a'; x.lineWidth = 5; for (let i = -128; i < 256; i += 14) { x.beginPath(); x.moveTo(i, 0); x.lineTo(i + 128, 128); x.moveTo(i + 128, 0); x.lineTo(i, 128); x.stroke(); } x.beginPath(); x.arc(64, 64, 59, 0, 7); x.lineWidth = 9; x.strokeStyle = '#6a6864'; x.stroke(); const mt = new THREE.CanvasTexture(c); mt.colorSpace = THREE.SRGBColorSpace; const mg = new THREE.CircleGeometry(.33, 20); mg.rotateX(-Math.PI / 2); nearInstances(scene, mg, new THREE.MeshStandardMaterial({ map: mt, roughness: .5, metalness: .5, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }), L2, 128, 60); return L1;
}
function street(scene, w, d, cover) {
  const posts = [], openKerb = (r, x, z) => r.n === 'Rúa San Roque' || r.n === 'Rúa Montero Ríos' && x > 370 && x < 389 && z > 60 && z < 78 || r.n === 'Ronda da Muralla' && (x > -236 && x < -158 && z > 150 && z < 260 || x > -165 && x < 30 && z > 300 && z < 345 || x > 62 && x < 175 && z > -350 && z < -240 || x > 150 && x < 218 && z > -262 && z < -203 || x > 243 && x < 306 && z > -192 && z < -130 || x > 295 && x < 350 && z > -135 && z < -58 || x > 330 && x < 380 && z > -62 && z < 45 || x > 366 && x < 389 && z > 62 && z < 104 || x > -290 && x < -236 && z > 98 && z < 168 || x > -75 && x < 32 && z > -412 && z < -352) || r.n === 'Rúa do Carme' && x > -285 || r.n === 'Ronda da Muralla' && x > -400 && x < -285 && z < 115 && (x + 299.8) * .643 - (z - 103) * .766 > 5, ground = pixels(cover); // openKerb: photographs show no bollards there
  const std = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .5, metalness: .1 }), B = (sx, sy, sz, x, y, z) => { const g = new THREE.BoxGeometry(sx, sy, sz); g.translate(x, y, z); return g; }, Cy = (a, b, h, x, y, z) => { const g = new THREE.CylinderGeometry(a, b, h, 8); g.translate(x, y, z); return g; };
  const lamp = merged([[Cy(.05, .09, 4.4, 0, 2.2, 0), '#23282a'], [Cy(.16, .2, .5, 0, .25, 0), '#23282a'], [Cy(.03, .27, .2, 0, 4.95, 0), '#23282a']]);
  const bench = merged([[B(1.7, .06, .45, 0, .45, 0), '#7b5a3a'], [B(1.7, .4, .05, 0, .75, -.24), '#7b5a3a'], [B(.07, .45, .4, -.7, .22, 0), '#2a2d2e'], [B(.07, .45, .4, .7, .22, 0), '#2a2d2e']]);
  const lamps = [], cars = [], paint = [], yellow = [], channel = [], slot = [], free = (x, z) => !w.building(x, z) && !w.wallSolid(x, z), q = new THREE.Vector3();
  const crossGrid = d.crossings, mid = new Set(), lane = new Map(); // 1 m cells near a street centreline, kept clear of cars parked on other streets
  for (const r of d.roads) for (let i = 2; i < r.p.length; i += 2) { const L = Math.hypot(r.p[i] - r.p[i - 2], r.p[i + 1] - r.p[i - 1]) || 1; for (let t = 0; t <= L; t += .7) { const x = Math.round(r.p[i - 2] + (r.p[i] - r.p[i - 2]) * t / L), z = Math.round(r.p[i - 1] + (r.p[i + 1] - r.p[i - 1]) * t / L); const e = r.k === 'footway' ? 0 : 1; mid.add(x * 8192 + z); for (let a = -e; a <= e; a++) for (let b = -e; b <= e; b++) { const c = (x + a) * 8192 + z + b; lane.set(c, lane.has(c) && lane.get(c) !== r ? 1 : r); }; } }
  const clear = (x, z, dx, dz, own) => { for (let a = -2.4; a <= 2.4; a += .6) for (const b of [-.8, 0, .8]) { const c = Math.round(x + dx * a - dz * b) * 8192 + Math.round(z + dz * a + dx * b), k = lane.get(c); if (mid.has(c) || k && k !== own) return false; } return true; }, parked = (R1 = R) => { const k = pickKind(R1(), { hatch: .44, suv: .27, saloon: .17, van: .11, taxi: .01 }); return [k, pickColour(k, R1())]; };
  // Lampposts stand off the asphalt: where another carriageway runs beside this one, the post moves out to the next pavement, tries the other side, or is left out.
  const onRoad = (x, z) => [[0, 0], [.3, 0], [-.3, 0], [0, .3], [0, -.3]].some(([a, b]) => { const c = w.px(x + a, z + b); return c >= 0 && ground[c] > 120 && ground[c + 1] < 120; });
  const beside = (r, t, s, at) => { if (r.k === 'pedestrian' && /asphalt/.test(r.s)) return at(t, s); for (const [o, k] of [[s, 1], [-(kerb(r, -1) + .7), -1]]) for (let m = 0; m <= 3; m += .5) { const p = at(t, o + k * m); if (!onRoad(...p)) return p; } return null; };
  const aside = (x, z) => { for (let m = 0; m <= 4; m += .5) for (let i = 0; i < (m ? 12 : 1); i++) { const a = i * Math.PI / 6, p = [x + Math.sin(a) * m, z + Math.cos(a) * m]; if (!onRoad(...p) && free(...p)) return p; } return null; }; // a mapped lamp, moved to the kerb when the street is drawn wider than it was mapped
  for (const r of d.roads) {
    if (!isCar(r.k) && r.k !== 'pedestrian') continue; let acc = /Bolaño Rivadeneira|Rúa Montevideo/.test(r.n) ? 1e9 : R() * 20, dash = 0; const park = [R() * 5, R() * 5], post = [1, 1];
    for (let i = 2; i < r.p.length; i += 2) {
      const ax = r.p[i - 2], az = r.p[i - 1], L = Math.hypot(r.p[i] - ax, r.p[i + 1] - az); if (L < .1) continue; const dx = (r.p[i] - ax) / L, dz = (r.p[i + 1] - az) / L, at = (t, s) => [ax + dx * t - dz * s, az + dz * t + dx * s];
      for (; acc < L; acc += 27) { const s = r.k !== 'pedestrian' ? kerb(r, 1) + .7 : r.e && Math.max(...r.e) > 4 ? (r.e[1] >= r.e[0] ? r.e[1] - 1.7 : 1.7 - r.e[0]) : 2.2, p = beside(r, acc, s, at); if (p && free(...p) && !inStreet(...p) && !d.gates.some(g => Math.hypot(g.x - p[0], g.z - p[1]) < g.d / 2 + 16) && !d.lamps.some(l => Math.hypot(l[0] - p[0], l[1] - p[1]) < 14)) lamps.push([p[0], w.terrain(...p), p[1], 0, 1]), lamps.at(-1).wall = r.n === 'Praza de Santa María'; } acc -= L;
      // A stone drainage channel with an iron slot runs down the middle of the paved pedestrian streets.
      if (r.k === 'pedestrian' && r.e && r.n && r.n !== 'Praza de Santa María' && !/asphalt|sand|gravel|ground|dirt/.test(r.s) && r.e[0] + r.e[1] > 4 && r.e[0] + r.e[1] < 14) { const o = (r.e[1] - r.e[0]) / 2; for (let m = 0; m < L; m += 2) { const e = Math.min(L, m + 2) + .02, c = at((m + e) / 2, o); if (w.square(...c) || !free(...c) || inStreet(...c) || inLane(...c)) continue; const strip = (a, b) => [at(m, o + a), at(e, o + a), at(e, o + b), at(m, o + b)]; channel.push(strip(-.2, -.035), strip(.035, .2)); slot.push(strip(-.035, .035)); } }
      // Parked cars only where the map records parking: 2.1 m strips hold cars in line, wider ones hold them side by side at an angle.
      const turns = j => { if (j < 0 || j + 3 >= r.p.length) return false; const x = r.p[j + 2] - r.p[j], z = r.p[j + 3] - r.p[j + 1]; return (x * dx + z * dz) / (Math.hypot(x, z) || 1) < .64; }, stub = L < 8 && (turns(i - 4) || turns(i)); // nobody parks on a short end that turns off its street: the cars would stand across it
      if (r.pk && !stub) [-1, 1].forEach((s, k) => { const v = r.pk[k]; if (!v) return; const line = v < 3, gap = line ? 5.5 : 2.9; for (let m = park[k]; m < L; m += gap) if (R() < .8) { const p = at(m, s * (kerb(r, s) - v / 2 - (line ? 0 : .35))), a = line ? 0 : s * 1.05, ux = dx * Math.cos(a) - dz * Math.sin(a), uz = dz * Math.cos(a) + dx * Math.sin(a); if (w.bounds.x0 + 20 < p[0] && clear(...p, ux, uz, kerb(r, -1) + kerb(r, 1) - r.pk[0] - r.pk[1] > 3.4 ? r : 0) && free(...p) && free(p[0] + ux * 2, p[1] + uz * 2) && free(p[0] - ux * 2, p[1] - uz * 2) && !crossGrid.some(c => Math.hypot(c[0] - p[0], c[1] - p[1]) < 6)) cars.push([p[0], w.terrain(...p), p[1], Math.atan2(ux, uz) + (line && s < 0 && !r.o ? Math.PI : 0), ...parked()]); } park[k] = Math.max(0, park[k] + Math.ceil((L - park[k]) / gap) * gap - L); });
      if (r.pk) [-1, 1].forEach((s, k) => { if (r.pk[k]) for (let m = 0; m < L; m += 2) { const o = s * (kerb(r, s) - r.pk[k]); paint.push([at(m, o - .05), at(Math.min(L, m + 1), o - .05), at(Math.min(L, m + 1), o + .05), at(m, o + .05)]); } else if (/tertiary|secondary/.test(r.k) && r.e[k] - r.h[k] > 1.2 && r.e[k] - r.h[k] < 7.4) for (let m = post[k]; m < L; m += 2.4) { const p = at(m, s * (kerb(r, s) + .38)), c = w.px(...p); if (c >= 0 && ground[c] < 60 && ground[c + 1] > 150 && free(...p) && !openKerb(r, ...p) && !crossGrid.some(c => Math.hypot(c[0] - p[0], c[1] - p[1]) < 5)) posts.push([p[0], w.terrain(...p), p[1], 0, 1]); } post[k] = Math.max(0, post[k] + Math.ceil((L - post[k]) / 2.4) * 2.4 - L); });
      { // lane lines: solid between opposite directions on wide streets, dashed otherwise
        const n = r.l || (/primary|secondary|tertiary/.test(r.k) && r.w >= 6 && !r.o ? 2 : 1), a = -(kerb(r, -1) - (r.pk?.[0] || 0)), b = kerb(r, 1) - (r.pk?.[1] || 0), split = r.o ? 0 : r.lb || n >> 1, line = (o, t0, t1, c = 0) => (c ? yellow : paint).push([at(t0, o - .06), at(t1, o - .06), at(t1, o + .06), at(t0, o + .06)]);
        if (n > 1 && isCar(r.k) && (b - a) / n > 2.4) { for (let q = 1; q < n; q++) { const o = a + (b - a) * q / n; if (q === split && n > 2) line(o, 0, L); else for (let m = dash; m < L; m += 6) line(o, m, Math.min(L, m + 2.4)); } }
        dash = Math.max(0, dash + Math.ceil((L - dash) / 6) * 6 - L); if (r.no !== undefined && r.pk) { const s = r.no ? 1 : -1; line(s * (kerb(r, s) - .25), 0, L, 1); }
      }
    }
  }
  { let s = 23; const own = () => (s = s * 48271 % 2147483647) / 2147483647; for (const [x, z, r] of d.parked ?? []) cars.push([x, w.terrain(x, z), z, r, ...parked(own)]); } // car parks off the street, from aerial and street photographs
  for (const u of [7, 12.6, 18.2]) { const x = 277.9 - .838 * u - .545 * 11.1, z = 285.4 + .546 * u - .838 * 11.1; cars.push([x, w.terrain(x, z), z, Math.atan2(-.838, .546), 'taxi', pickColour('taxi', 0)]); } // the taxi rank at the bus station
  for (const [x, z, a] of [[310.5, 321.5, 2.2], [322, 305.6, .42], [336.5, 299.3, .42]]) cars.push([x, w.terrain(x, z), z, a, 'bus', pickColour('bus', 0)]); // buses at the platforms
  // Turn arrows, nine metres before the end of the way they are mapped on. Local axes: u along the lane, v to the right.
  const shape = { s: [[[0, -.07], [2.4, -.07], [2.4, .07], [0, .07]], [[2.3, -.3], [3.6, 0], [3.6, 0], [2.3, .3]]], r: [[[0, -.07], [1.3, -.07], [1.3, .07], [0, .07]], [[1.2, -.07], [1.9, .45], [1.75, .6], [1.05, .07]], [[2.15, .28], [2.35, 1.05], [2.35, 1.05], [1.45, .85]]] }; shape.l = shape.r.map(p => p.map(([u, v]) => [u, -v]).reverse());
  for (const r of d.roads) if (r.t) for (const back of [0, 1]) { const lanes = r.t[back].split('|'); if (!/[lsr]/.test(r.t[back])) continue; const q = []; for (let i = 0; i < r.p.length; i += 2) q.push([r.p[i], r.p[i + 1]]); if (!back) q.reverse(); let left = 9, at = null; for (let i = 1; i < q.length && !at; i++) { const L = Math.hypot(q[i][0] - q[i - 1][0], q[i][1] - q[i - 1][1]); if (L > left) { const dx = (q[i - 1][0] - q[i][0]) / L, dz = (q[i - 1][1] - q[i][1]) / L; at = [q[i - 1][0] - dx * left, q[i - 1][1] - dz * left, dx, dz]; } left -= L; } if (!at) continue;
    const [x, z, dx, dz] = at, n = r.l || lanes.length, own = r.o ? n : back ? r.lb || n >> 1 : n - (r.lb || n >> 1), a = kerb(r, -1) - (r.pk?.[0] || 0), b = kerb(r, 1) - (r.pk?.[1] || 0), w1 = (a + b) / Math.max(n, 1), edge = back ? a : b; lanes.forEach((k, i) => { const v0 = edge - w1 * (Math.max(own, lanes.length) - i - .5); for (const ch of k) for (const f of shape[ch]) paint.push(f.map(([u, v]) => [x + dx * u - dz * (v0 + v), z + dz * u + dx * (v0 + v)])); }); }
  for (const [x, z] of d.crossings) { let b = null, bd = 3; for (const r of d.roads) if (isCar(r.k)) for (let i = 2; i < r.p.length; i += 2) { const ax = r.p[i - 2], az = r.p[i - 1]; if (Math.abs(ax - x) > 200 || Math.abs(az - z) > 200) continue; const ex = r.p[i] - ax, ez = r.p[i + 1] - az, l = Math.hypot(ex, ez) || 1, t = Math.max(0, Math.min(1, ((x - ax) * ex + (z - az) * ez) / l / l)), q = Math.hypot(ax + ex * t - x, az + ez * t - z); if (q < bd) { bd = q; b = [ex / l, ez / l, r]; } } if (b) for (let s = -kerb(b[2], -1) + .4; s < kerb(b[2], 1) - .4; s += 1) { const P = (t, u) => [x + b[0] * t - b[1] * u, z + b[1] * t + b[0] * u]; paint.push([P(-1.7, s), P(1.7, s), P(1.7, s + .5), P(-1.7, s + .5)]); } }
  markings(scene, w, d, paint);
  for (const [list, color] of [[paint, '#d9d8d2'], [yellow, '#d3a92c'], [channel, '#8b8982'], [slot, '#26282a']]) { // draped over the terrain, cut every two metres so long lines follow it
    const pos = []; for (const f of list) { const n = Math.max(1, Math.ceil(Math.hypot(f[1][0] - f[0][0], f[1][1] - f[0][1]) / 2)), mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]; for (let i = 0; i < n; i++) { const v = [mix(f[0], f[1], i / n), mix(f[0], f[1], (i + 1) / n), mix(f[3], f[2], (i + 1) / n), mix(f[3], f[2], i / n)].map(p => [p[0], w.road(...p) + .025, p[1]]); pos.push(...v[0], ...v[2], ...v[1], ...v[0], ...v[3], ...v[2]); } }
    const g = new THREE.BufferGeometry(), N = new Float32Array(pos.length); for (let i = 1; i < N.length; i += 3) N[i] = 1; g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3)); const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color, roughness: .8, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3, side: THREE.DoubleSide })); m.receiveShadow = true; scene.add(m); }
  for (const l of d.lamps) { const [x, z] = aside(...l) || l; lamps.push([x, w.terrain(x, z), z, 0, 1]); } const grand = lamps.filter(l => l[0] > 112 && l[0] < 134 && l[2] > 125 && l[2] < 166), common = lamps.filter(l => !l.wall && !grand.includes(l)); /* behind the cathedral the lanterns hang on the walls: only their light is drawn here */ instances(scene, lamp, std, common);
  const glow = new THREE.MeshStandardMaterial({ color: '#e8e2cc', emissive: '#ffcf8a', emissiveIntensity: 0, roughness: .4 }), head = Cy(.2, .1, .5, 0, 4.6, 0); instances(scene, head, glow, common, false);
  { // In front of the town hall: dark red and gold posts with four lanterns on stone plinths, from photographs
    const red = '#4a1a1c', gold = '#b08a3e', stone = '#a8a293', block = (a, b, h, y) => { const g = new THREE.CylinderGeometry(a, b, h, 4).rotateY(Math.PI / 4).translate(0, y, 0).toNonIndexed(); g.computeVertexNormals(); return g; }, C = (a, b, h, x, y, z, n = 14) => new THREE.CylinderGeometry(a, b, h, n).translate(x, y, z), parts = [[block(1.02, 1.1, .34, .15), stone], [block(.62, .95, .55, .58), stone], [block(.82, .8, .14, .92), stone], [C(.25, .33, .14, 0, 1.06, 0), red], [C(.17, .25, .5, 0, 1.36, 0), red], [C(.235, .25, .06, 0, 1.2, 0), gold], [C(.185, .19, .05, 0, 1.56, 0), gold], [C(.1, .14, .3, 0, 1.75, 0), red], [C(.16, .12, .2, 0, 1.98, 0), gold], [C(.075, .1, 2.9, 0, 3.5, 0), red], [C(.11, .11, .08, 0, 3.4, 0), red], [C(.24, .1, .14, 0, 5, 0), red], [C(.08, .14, .5, 0, 5.3, 0), red], [C(.06, .08, .9, 0, 5.9, 0), red], [C(.12, .12, .1, 0, 5.95, 0), red]], bulbs = [];
    const head = (x, y, z) => { parts.push([C(.05, .09, .16, x, y - .08, z), red], [C(.29, .26, .07, x, y + .62, z), red], [new THREE.SphereGeometry(.25, 14, 7, 0, Math.PI * 2, 0, Math.PI / 2).translate(x, y + .65, z), red], [C(.285, .285, .04, x, y + .69, z), gold], [C(.09, .06, .1, x, y + .94, z, 8), gold]); for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3, g = new THREE.CylinderGeometry(.012, .012, .62, 4).rotateZ(-.17).translate(.205, 0, 0).rotateY(a).translate(x, y + .3, z); parts.push([g, red]); } bulbs.push([C(.24, .14, .58, x, y + .3, z), '#fff']); };
    head(0, 6.4, 0); for (let i = 0; i < 3; i++) { const a = i * Math.PI * 2 / 3, X = Math.cos(a), Z = Math.sin(a), bow = new THREE.TorusGeometry(.3, .03, 6, 14, Math.PI).rotateZ(Math.PI).translate(.5, 5.25, 0), up = new THREE.TorusGeometry(.17, .022, 6, 12, Math.PI * 1.5).translate(.2, 5.4, 0); for (const g of [bow, up]) parts.push([g.rotateY(-a), gold]); parts.push([C(.05, .035, .2, X * .8, 5.34, Z * .8), gold]); head(X * .8, 5.52, Z * .8); }
    instances(scene, merged(parts), std, grand); instances(scene, merged(bulbs), glow, grand, false); }
  const pc = document.createElement('canvas'); pc.width = pc.height = 128; const px = pc.getContext('2d'), gr = px.createRadialGradient(64, 64, 0, 64, 64, 64); gr.addColorStop(0, 'rgba(255,196,120,.55)'); gr.addColorStop(.4, 'rgba(255,180,100,.2)'); gr.addColorStop(1, 'rgba(255,170,90,0)'); px.fillStyle = gr; px.fillRect(0, 0, 128, 128);
  const pg2 = new THREE.PlaneGeometry(15, 15); pg2.rotateX(-Math.PI / 2); const pool = new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(pc), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -14, polygonOffsetUnits: -30 });
  const pools = instances(scene, pg2, pool, lamps.map(l => [l[0], l[1] + .14, l[2], 0, 1, null, -Math.atan2(w.terrain(l[0], l[2] + 5) - w.terrain(l[0], l[2] - 5), 10), Math.atan2(w.terrain(l[0] + 5, l[2]) - w.terrain(l[0] - 5, l[2]), 10)]), false); for (const m of pools) { m.receiveShadow = false; m.visible = false; }
  nearInstances(scene, merged([[Cy(.055, .07, .72, 0, .36, 0), '#1f2325'], [Cy(.085, .095, .14, 0, .07, 0), '#1f2325'], [Cy(.075, .075, .05, 0, .7, 0), '#1f2325'], [new THREE.SphereGeometry(.085, 10, 8).translate(0, .81, 0), '#1f2325']]), std, posts, 64, 90, true); // iron bollards
  instances(scene, bench, std, d.furniture.benches.filter(p => free(...p)).map(([x, z, a]) => [x, w.terrain(x, z), z, a, 1]));
  { const fleet = new Fleet(scene, 48, 260), o = new THREE.Object3D(), all = cars.map(c => { o.position.set(c[0], c[1], c[2]); const s = Math.sin(c[3]), k = Math.cos(c[3]); o.rotation.set(-Math.atan2(w.terrain(c[0] + s, c[2] + k) - w.terrain(c[0] - s, c[2] - k), 2), c[3], 0, 'YXZ'); o.updateMatrix(); return [c[0], c[2], c[4], o.matrix.clone(), c[5]]; });
    let ox = 1e9, oz = 0; lod.f.push(p => { if (Math.hypot(p.x - ox, p.z - oz) < 3) return; ox = p.x; oz = p.z; fleet.begin(); for (const c of all) { const D = Math.hypot(c[0] - p.x, c[1] - p.z); if (D < 480) fleet.put(c[2], c[3], c[4], D, 32 * quality.near); } fleet.end(); }); }
  const n = w.bounds.size * HALF; for (const [x, , z, rot, kind] of cars) for (let a = -LENGTH[kind] / 2; a <= LENGTH[kind] / 2; a += .4) for (let b = -.8; b <= .8; b += .4) { const k = w.px(x + Math.sin(rot) * a + Math.cos(rot) * b, z + Math.cos(rot) * a - Math.sin(rot) * b); w.block(k); }
  for (const a of d.areas) if (a.k === 'water' && Math.hypot(a.p[0] + 90.5, a.p[1] - 120.5) > 3) { // San Vicente's fountain has its own water
    let y = -1e9; const s = new THREE.Shape(); for (let i = 0; i < a.p.length; i += 2) { y = Math.max(y, w.terrain(a.p[i], a.p[i + 1])); s.lineTo ? i ? s.lineTo(a.p[i], a.p[i + 1]) : s.moveTo(a.p[i], a.p[i + 1]) : 0; } const g = new THREE.ShapeGeometry(s); g.rotateX(Math.PI / 2); g.translate(0, y + .3, 0); scene.add(new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: '#3f6470', roughness: .06, side: THREE.DoubleSide }))); }
  return { lampsOnRoad: lamps.filter(l => onRoad(l[0], l[2])).map(l => [l[0], l[2]]), lampList: lamps.filter(l => !l.wall), cars: cars.length, lamps: lamps.length, night: v => { glow.emissiveIntensity = v * 2.4; for (const m of pools) m.visible = v > 0; } };
}
export async function buildCity(scene, w, d, step) {
  scene.add(draft.real); await step('Streets'); const cover = terrain(scene, w, d);
  await step('Stone and glass'); const mats = makeMaterials(); mats.granite = granite(); mats.blocks = granite({}, true); const bt = new Batch(mats), fc = new Facade(scene, w);
  await step('Buildings'); buildings(bt, w, d, fc, parseFacades(facadeText)); passageLining(bt, w, d); fc.build(new THREE.MeshStandardMaterial({ map: tex.plain.c, color: '#b5afa3', roughness: .88 })); mats.facade = fc.mat; mats.facade.userData.lit = 1;
  await step('The Roman wall'); romanWall(bt, w, d); bt.build(scene); gates(scene, w, d, mats); landmarks(scene, w, d, mats); wallTop(scene, w, d); const frontStyle = fronts(scene, w), openRamp = carPark(scene, w);
  await step('Trees'); const treeStyle = trees(scene, w, d, cover), greenStyle = evergreens(scene, w, d), setArt = on => { treeStyle(on); greenStyle(on); frontStyle(on); }; const kerb = kerbs(scene, w, d, cover); const stats = street(scene, w, d, cover); dressing(scene, w, d, fc, stats.lampList, kerb); stats.furniture = furniture(scene, w, d); const label = names(scene, w, d, fc), glow = stats.night; stats.night = v => { glow(v); label.night(v); windowLight.value = v; }; stats.named = label.shops; stats.plates = label.plates;
  openRamp(); const cd = pixels(cover);
  return { cover, mats, stats, lod, fc, setArt, draft, setDraft: on => setDraft(on, scene, bt, w), isGrass: (x, z) => { const k = w.px(x, z); return k >= 0 && cd[k + 2] > 200 && cd[k + 1] < 60 && cd[k] < 60; } };
}
