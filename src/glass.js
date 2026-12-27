// Window panes and shop windows of the measured fronts. Behind each pane there is a dark room with curtains or a lowered blind;
// behind each shop window there are shelves with goods, shifted with the viewing direction. Which one a window gets comes from its place.
import * as THREE from 'three';
export const windowLight = { value: 0 }; // light behind windows, 0 by day
const HEAD = `varying vec3 vPane; varying vec2 vPaneUv; varying vec3 vPaneAt; varying vec3 vPaneN; uniform float uWindowLight; vec3 paneGlow;
  float ph(float n){ return fract(sin(n * 12.9898) * 43758.5453); } float ph2(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }`;
const ROOM = `{ vec2 q = vPaneUv * vPane.xy; float s = vPane.z, a = ph(s), b = ph(s + 3.1), c = ph(s + 7.7), side = abs(vPaneUv.x - .5) * 2., soft = clamp(fwidth(q.x) * 14., 0., 1.);
  float fold = mix(.5 + .5 * sin(q.x * 47. + s * 30. + sin(q.y * 1.3 + s) * .6), .5, soft); vec3 room = mix(vec3(.010, .012, .015), vec3(.040, .032, .024), c) * (.6 + .8 * (1. - vPaneUv.y));
  vec3 cloth = mix(vec3(.20, .19, .17), vec3(.47, .45, .41), fold) * (.75 + .25 * b); float drawn = a < .34 ? .82 : a < .72 ? smoothstep(.52 + b * .2, .56 + b * .2, side) * .9 : 0.;
  vec3 col = mix(room, cloth, drawn); float drop = b > .62 ? .12 + c * .5 : 0., slat = mix(.82 + .18 * step(.18, fract(q.y / .05)), .95, clamp(fwidth(q.y) * 30., 0., 1.)); col = mix(col, vec3(.52, .50, .45) * slat, step(1. - drop, vPaneUv.y) * step(.001, drop));
  col *= mix(.45, 1., smoothstep(0., .28, (1. - vPaneUv.y) * vPane.y)); diffuseColor.rgb = col; paneGlow = vec3(1., .62, .30) * step(ph(s + 11.3), .45) * (.35 + .65 * drawn) * mix(.6, 1.1, fold) * uWindowLight; }`;
const SHOP = `{ vec2 size = vPane.xy; float s = vPane.z; vec3 v = normalize(vPaneAt - cameraPosition), n = normalize(vPaneN), t = vec3(n.z, 0., -n.x); float k = .8 / max(-dot(v, n), .22); vec2 q = vPaneUv * size + vec2(dot(v, t), v.y) * k, e = min(fwidth(q) * 1.5, vec2(.2));
  float kind = step(.25, ph(s)), rh = mix(.46, 1.25, kind), cw = mix(.15, .55, kind), row = floor(q.y / rh), f = fract(q.y / rh), i = floor(q.x / cw + row * 3.7), h = ph2(vec2(i, row) + s * 17.), g = fract(q.x / cw + row * 3.7);
  float good = smoothstep(0., e.y / rh + .02, h * .62 + .12 - f) * step(.22, ph2(vec2(i + 31., row + s))) * step(q.y, 2.1) * smoothstep(.08, .1 + e.x / cw, g) * smoothstep(.92, .9 - e.x / cw, g) * step(.07, f) * mix(1., step(.35, ph2(vec2(i + 9., row))), kind) * step(0., q.y);
  vec3 a = mix(vec3(.17, .11, .07), vec3(.40, .35, .28), h), b = mix(vec3(.24, .09, .07), vec3(.10, .15, .11), ph(i + 80. + s)), wares = mix(a, mix(b, vec3(.11, .13, .18), step(.6, ph(i * 3.3 + s))), step(.52, ph(i * 5.1 + row + s)));
  vec3 back = mix(vec3(.045, .037, .030), vec3(.13, .115, .095), ph(s + 5.)); back = mix(back, back * 1.7, step(f, .06) * step(0., q.y)); vec3 col = mix(back, wares, good) * (.5 + .5 * smoothstep(-.2, 2.2, q.y)); if (q.y < 0.) col = vec3(.16, .13, .10) * .8;
  col *= 1. - .35 * smoothstep(size.x * .5 - .25, size.x * .5 + .5, abs(q.x - size.x * .5)); diffuseColor.rgb = col; paneGlow = col * vec3(1., .84, .62) * (.3 + 3.4 * uWindowLight); }`;
export function pane(shop) {
  const m = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: shop ? .05 : .07, metalness: 0, envMapIntensity: 1, side: THREE.DoubleSide, emissive: '#ffffff' });
  m.onBeforeCompile = s => { s.uniforms.uWindowLight = windowLight;
    s.vertexShader = 'attribute vec3 pane; varying vec3 vPane; varying vec2 vPaneUv; varying vec3 vPaneAt; varying vec3 vPaneN;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvPane = pane; vPaneUv = uv; vPaneAt = (modelMatrix * vec4(position, 1.)).xyz; vPaneN = mat3(modelMatrix) * normal;');
    s.fragmentShader = HEAD + '\n' + s.fragmentShader.replace('#include <map_fragment>', shop ? SHOP : ROOM).replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance = paneGlow;').replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\nmaterial.specularColor = vec3(.075); material.specularColorBlended = vec3(.075);'); };
  m.customProgramCacheKey = () => 'pane' + shop; return m;
}
// Size in metres and a number of its own for every pane of glass.
export function markPane(g, w, h, x, z, y) { const n = g.attributes.position.count, a = new Float32Array(n * 3), s = Math.abs(Math.sin(x * 3.17 + z * 7.31 + y * 1.93) * 91.7) % 50; for (let i = 0; i < n; i++) a.set([w, h, s], i * 3); g.setAttribute('pane', new THREE.BufferAttribute(a, 3)); return g; }
