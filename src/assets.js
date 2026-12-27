// Photographed surface materials (Poly Haven, CC0) and baked models.
import * as THREE from 'three';
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js';
import { art } from './style.js';
const base = import.meta.env.BASE_URL, TL = { // images are decoded off the main thread
  async loadAsync(url, flip = true) { const r = await fetch(url); if (!r.ok) throw new Error(`${url}: ${r.status}`); const im = await createImageBitmap(await r.blob(), { imageOrientation: flip ? 'flipY' : 'none', premultiplyAlpha: 'none', colorSpaceConversion: 'none' }), t = new THREE.Texture(im); t.flipY = false; t.needsUpdate = true; return t; }
};
// average colour of each photo and the colour it should average to in Lugo, both sRGB
const SURF = { asphalt: [[90, 89, 84], [98, 98, 97], 3], pave: [[113, 95, 79], [152, 147, 139], 2.4], wall: [[138, 125, 101], [120, 107, 89], 3], ashlar: [[118, 105, 87], [160, 153, 142], 3.2], rubble: [[146, 133, 104], [150, 144, 133], 3], plaster: [[141, 135, 122], [222, 217, 206], 4], plain: [[176, 168, 156], [226, 222, 214], 3], slate: [[112, 110, 103], [82, 87, 94], 2.6], clay: [[145, 79, 42], [158, 88, 56], 2.4], grass: [[151, 131, 89], [92, 108, 54], 2.6], gravel: [[170, 166, 155], [178, 169, 152], 2.6], bark: [[86, 71, 59], [104, 94, 82], 1.4], brick: [[128, 96, 73], [152, 98, 76], 2.2] };
const lin = v => { v /= 255; return v < .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; };
export const tex = {}, gain = {}, size = {}, mean = {}; // mean: linear green of each photo, used for large-scale variation
export async function loadSurfaces() {
  await Promise.all(Object.entries(SURF).flatMap(([k, [a, b, s]]) => { gain[k] = new THREE.Color(...a.map((v, i) => lin(b[i]) / lin(v))); size[k] = s; mean[k] = lin(a[1]).toFixed(4); return ['c', 'n'].map(async t => { const x = await TL.loadAsync(`${base}tex/${k}_${t}.webp`); x.wrapS = x.wrapT = THREE.RepeatWrapping; x.anisotropy = 8; if (t === 'c') x.colorSpace = THREE.SRGBColorSpace; (tex[k] ||= {})[t] = x; }); }));
}
// unit: how many metres one UV unit spans in the geometry that uses the material.
const WEATHER = { plain: .8, plaster: .85, ashlar: 1, rubble: .7 }; // how strongly walls of each surface show rain streaks and stains
const GREY = { ashlar: .6, rubble: .5, plaster: .45, pave: .45 };
export function surface(name, { unit = 1, tint, bump = 1, ...o } = {}) {
  const r = unit / size[name], rep = t => { const c = t.clone(); c.repeat.set(r, r); return c; }, n = rep(tex[name].n);
  const m = new THREE.MeshStandardMaterial({ map: rep(tex[name].c), normalMap: n, roughnessMap: n, color: gain[name].clone(), vertexColors: true, ...o }); m.normalScale.setScalar(bump); if (tint) m.color.multiply(new THREE.Color(tint)); m.userData.name = name;
  m.onBeforeCompile = s => {
    s.uniforms.uArt = art;
    const bias = { asphalt: 5.5, grass: 5.2, gravel: 5.2, plaster: 5.0, plain: 4.5, slate: 4.5, clay: 4.4, ashlar: 4.2, rubble: 4.6, wall: 4.6, pave: 4.2, brick: 4.2, bark: 4.8 }[name] || 4.5;
    const worn = WEATHER[name] || 0;
    s.fragmentShader = (worn ? 'float wh(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); } float wn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(wh(i), wh(i + vec2(1., 0.)), f.x), mix(wh(i + vec2(0., 1.)), wh(i + 1.), f.x), f.y); }\n' : '') + `#define MEAN ${mean[name]}\n#ifdef USE_COLOR\n#define TINT (vColor.rgb / max(.05, dot(vColor.rgb, vec3(.3, .6, .1))))\n#else\n#define TINT vec3(1.)\n#endif\n` + s.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
      { float a = texture2D(map, vMapUv * .137 + .31).g, b = texture2D(map, vMapUv * .041).g;
        if (uArt > 0.001) { vec3 sharpT = texture2D(map, vMapUv).rgb; vec3 softT = texture2D(map, vMapUv, ${bias.toFixed(1)}).rgb; diffuseColor.rgb *= clamp(mix(vec3(1.), (softT + .04) / (sharpT + .04), uArt * .84), .45, 2.2); }
        diffuseColor.rgb *= clamp(.72 + .55 * (a + b) / (2. * MEAN) * .5, .75, 1.25); diffuseColor.rgb = mix(diffuseColor.rgb, dot(diffuseColor.rgb, vec3(.3, .6, .1)) * vec3(1.04, 1., .93) * TINT, ${(GREY[name] || 0).toFixed(2)});
        ${worn ? `{ vec2 M = vMapUv * ${size[name].toFixed(2)}; float up = abs(normalize(cross(dFdx(vViewPosition), dFdy(vViewPosition))) .x * viewMatrix[1].x + normalize(cross(dFdx(vViewPosition), dFdy(vViewPosition))).y * viewMatrix[1].y + normalize(cross(dFdx(vViewPosition), dFdy(vViewPosition))).z * viewMatrix[1].z), side = (1. - smoothstep(.3, .6, up)) * ${worn.toFixed(2)} * (1. - uArt * .8);
          float streak = wn(vec2(M.x * 2.3, M.y * .16)) * .6 + wn(vec2(M.x * 6.1 + 9., M.y * .3)) * .4, broad = wn(M * .19 + 3.), warm = wn(M * .33 + 17.); diffuseColor.rgb *= mix(1., .66, smoothstep(.5, .86, streak * (.6 + .7 * broad)) * side); diffuseColor.rgb *= mix(vec3(1.), vec3(1.05, .97, .84), smoothstep(.5, .85, warm) * .6 * side); diffuseColor.rgb *= 1. + (broad - .5) * .2 * side; }` : ''} }`)
      .replace('#include <normal_fragment_maps>', THREE.ShaderChunk.normal_fragment_maps.replace(/vec3 mapN = texture2D\( normalMap, vNormalMapUv \)\.xyz \* 2\.0 - 1\.0;/, 'vec3 mapN; mapN.xy = texture2D(normalMap, vNormalMapUv).xy * 2. - 1.; mapN.z = sqrt(max(.04, 1. - dot(mapN.xy, mapN.xy)));'))
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = roughness * texture2D(roughnessMap, vRoughnessMapUv).b;');
  }; m.customProgramCacheKey = () => 'surface' + name; return m;
}
export async function loadSky(k) { const [bg, env] = await Promise.all([TL.loadAsync(`${base}tex/sky_${k}.webp`), new HDRLoader().loadAsync(`${base}tex/sky_${k}.hdr`)]); bg.colorSpace = THREE.SRGBColorSpace; for (const t of [bg, env]) t.mapping = THREE.EquirectangularReflectionMapping; return { bg, env }; }
const buf = async u => (await fetch(base + u)).arrayBuffer();
export const models = { people: [], trees: [], statues: [] };
export async function loadModels() {
  const meta = await (await fetch(base + 'baked.json')).json();
  await Promise.all([(async () => { // bronze figures from scripts/build-statues.mjs; dark metal on exposed parts, verdigris in the folds
    const b = await buf('statues.bin'); let o = 4; const take = (T, n) => { const a = new T(b, o, n); o += Math.ceil(n * T.BYTES_PER_ELEMENT / 4) * 4; return a; }, dark = new THREE.Color('#6a695c'), green = new THREE.Color('#677a6e'), deep = new THREE.Color('#25302c'), c = new THREE.Color();
    for (let k = new Uint32Array(b, 0, 1)[0]; k--;) { const [n, i] = take(Uint32Array, 2), p = take(Int16Array, n * 3), q = take(Int8Array, n * 4), g = new THREE.BufferGeometry(), P = Float32Array.from(p, v => v / 12000), N = new Float32Array(n * 3), C = new Float32Array(n * 3);
      for (let v = 0; v < n; v++) { for (let a = 0; a < 3; a++) N[v * 3 + a] = q[v * 4 + a] / 127; const w = q[v * 4 + 3] / 127, s = .5 + .5 * Math.sin(P[v * 3] * 9 + Math.sin(P[v * 3 + 1] * 7) * 2 + P[v * 3 + 2] * 11); c.copy(dark).lerp(green, s * .55 + (1 - w) * .3).lerp(deep, (1 - w) * .75).toArray(C, v * 3); }
      g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3)); g.setAttribute('color', new THREE.BufferAttribute(C, 3)); g.setIndex(new THREE.BufferAttribute(take(Uint16Array, i), 1)); g.userData.open = Float32Array.from({ length: n }, (_, v) => q[v * 4 + 3] / 127); models.statues.push(g); } })(),
  ...meta.people.map(async (m, i) => {
    const [b, t] = await Promise.all([buf(`people/${i}.bin`), TL.loadAsync(`${base}people/${m.atlas ?? i}.webp`, false)]); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
    let o = 0; const take = (T, n) => { const a = new T(b.slice(o, o + n * T.BYTES_PER_ELEMENT)); o += n * T.BYTES_PER_ELEMENT; return a; }, index = take(Uint16Array, m.i), uv = take(Uint16Array, m.n * 2), pos = take(Int16Array, m.n * m.f * 3), nor = take(Int8Array, m.n * m.f * 3);
    const g = new THREE.BufferGeometry(), P = new Float32Array(m.n * 3), N = new Float32Array(m.n * 3), data = new Uint16Array(m.n * m.f * 4), nd = new Int8Array(m.n * m.f * 4); for (let k = 0; k < m.n * 3; k++) { P[k] = pos[k] / 8000; N[k] = nor[k] / 127; } for (let k = 0; k < m.n * m.f; k++) { for (let c = 0; c < 3; c++) { data[k * 4 + c] = THREE.DataUtils.toHalfFloat(pos[k * 3 + c] / 8000); nd[k * 4 + c] = nor[k * 3 + c]; } }
    g.setIndex(new THREE.BufferAttribute(index, 1)); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2, true)); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, .9, 0), 1.3);
    const vp = new THREE.DataTexture(data, m.n, m.f, THREE.RGBAFormat, THREE.HalfFloatType), vn = new THREE.DataTexture(nd, m.n, m.f, THREE.RGBAFormat, THREE.ByteType); vn.internalFormat = 'RGBA8_SNORM'; for (const x of [vp, vn]) { x.minFilter = x.magFilter = THREE.NearestFilter; x.needsUpdate = true; } models.people[i] = { g, map: t, vp, vn, frames: m.f, clips: m.clips, arms: m.arms, rider: m.rider, pusher: m.pusher };
  }), ...meta.trees.map(async (m, i) => {
    const [b, t] = await Promise.all([buf(`trees/${i}.bin`), TL.loadAsync(`${base}trees/${i}.webp`)]); t.colorSpace = THREE.SRGBColorSpace; let o = 0; const take = (T, n) => { const a = new T(b, o, n); o += n * 4; return a; }, geo = ([n, ix]) => { const g = new THREE.BufferGeometry(); g.setIndex(new THREE.BufferAttribute(take(Uint32Array, ix), 1)); g.setAttribute('position', new THREE.BufferAttribute(take(Float32Array, n * 3), 3)); g.setAttribute('normal', new THREE.BufferAttribute(take(Float32Array, n * 3), 3)); g.setAttribute('uv', new THREE.BufferAttribute(take(Float32Array, n * 2), 2)); return g; };
    models.trees[i] = { h: m.h, branch: geo(m.branch), leaf: geo(m.leaf), map: t };
  })]);
}
// Plays baked poses. `phase` (0..1 per loop) is a uniform for one figure. In a crowd `aPhase` is an instanced attribute whose whole part picks the loop:
// 0 walking, 1 talking, 2 waiting, 3 sitting.
export function poseMaterial(p, instanced) {
  const u = { vp: { value: p.vp }, vn: { value: p.vn }, phase: { value: 0 } };
  const patch = s => { Object.assign(s.uniforms, u); s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nuniform highp sampler2D vp; uniform highp sampler2D vn; ${instanced ? 'attribute float aPhase;' : 'uniform float phase;'}
    vec3 posed(highp sampler2D t){ ${instanced && p.clips ? `const ivec2 C[4] = ivec2[4](${p.clips.map(c => `ivec2(${c})`)}); ivec2 c = C[clamp(int(aPhase), 0, 3)];` : `ivec2 c = ivec2(0, ${p.frames});`} float f = fract(${instanced ? 'aPhase' : 'phase'}) * float(c.y); int a = int(f), b = c.x + (a + 1) % c.y; a += c.x; return mix(texelFetch(t, ivec2(gl_VertexID, a), 0).xyz, texelFetch(t, ivec2(gl_VertexID, b), 0).xyz, fract(f)); }`)
    .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = normalize(posed(vn));').replace('#include <begin_vertex>', 'vec3 transformed = posed(vp);'); };
  const mat = new THREE.MeshStandardMaterial({ map: p.map, roughness: .82, alphaTest: .45, side: THREE.DoubleSide }), depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }); // Clothes: in a crowd each figure's instance colour dyes the body half of the picture, leaving skin tones alone.
  const dye = s => { patch(s); if (instanced) s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
    #ifdef USE_COLOR
    { vec3 c = diffuseColor.rgb; float hi = max(c.r, max(c.g, c.b)), sat = (hi - min(c.r, min(c.g, c.b))) / max(hi, .001), warm = step(c.b, c.g) * step(c.g, c.r); vClothes = step(vMapUv.x, .5) * step(vMapUv.y, .5) * (1. - warm * smoothstep(.22, .45, sat)); float dyed = smoothstep(.02, .08, max(vColor.r, max(vColor.g, vColor.b)) - min(vColor.r, min(vColor.g, vColor.b))), lum = dot(c, vec3(.3, .6, .1)); diffuseColor.rgb = mix(c, min(vec3(.8), (lum + .012) * vColor.rgb / dot(vColor.rgb, vec3(.3, .6, .1))), vClothes * dyed * .85); }
    #endif`).replace('#include <color_fragment>', '').replace('#include <common>', '#include <common>\nfloat vClothes;'); };
  for (const m of [mat, depth]) { m.onBeforeCompile = m === mat ? dye : patch; m.customProgramCacheKey = () => 'pose' + instanced + p.frames; } return { mat, depth, u };
}
