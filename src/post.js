// Renders the scene in HDR, darkens creases and contact points from the depth buffer, adds glow and grading.
import * as THREE from 'three';
import { art, artTime } from './style.js';
const quad = f => new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, ...f, vertexShader: 'varying vec2 v; void main(){ v = uv; gl_Position = vec4(position.xy, 0., 1.); }' });
export class Post {
  constructor(r) {
    this.r = r; this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); this.mesh.frustumCulled = false; this.scene = new THREE.Scene(); this.scene.add(this.mesh);
    const H = { type: THREE.HalfFloatType }; this.main = new THREE.WebGLRenderTarget(4, 4, { ...H, samples: 4 }); this.main.depthTexture = new THREE.DepthTexture(4, 4, THREE.UnsignedIntType); this.ao = new THREE.WebGLRenderTarget(4, 4, { depthBuffer: false }); this.ao2 = this.ao.clone(); this.b1 = new THREE.WebGLRenderTarget(4, 4, { ...H, depthBuffer: false }); this.b2 = this.b1.clone();
    const depth = 'uniform sampler2D tD; uniform float n, f; float dz(vec2 u){ float d = texture2D(tD, u).x; return n * f / (f - d * (f - n)); }';
    this.mAO = quad({ uniforms: { tD: { value: this.main.depthTexture }, n: { value: .1 }, f: { value: 1 }, k: { value: new THREE.Vector2() }, px: { value: new THREE.Vector2() } }, fragmentShader: `${depth} uniform vec2 k, px; vec3 P(vec2 u){ u = (floor(u / px) + .5) * px; float z = dz(u); return vec3((u * 2. - 1.) * k * z, -z); }
      void main(){ vec2 v = (floor(gl_FragCoord.xy) * 2. + .5) * px; /* the centre of a depth pixel: this pass has half the resolution, so its own centre falls between two */ vec3 p = P(v); if (-p.z > 220.) { gl_FragColor = vec4(1., 1., 1., 1.); return; } vec3 l = P(v - vec2(px.x, 0.)), r = P(v + vec2(px.x, 0.)), b = P(v - vec2(0., px.y)), t = P(v + vec2(0., px.y)); vec3 dx = abs(l.z - p.z) < abs(r.z - p.z) ? p - l : r - p, dy = abs(b.z - p.z) < abs(t.z - p.z) ? p - b : t - p; vec3 N = normalize(cross(dx, dy));
        float a = 0., rnd = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))) * 6.2832; for (int s = 0; s < 2; s++) { float R = s == 0 ? 1.7 : .38; vec2 q = R / k / -p.z * .5; q = min(q, vec2(.22)); float o = 0.; for (int i = 0; i < 9; i++) { float h = (float(i) + .5) / 9., g = rnd + float(i) * 2.39996; vec3 d = P(v + vec2(cos(g), sin(g)) * q * sqrt(h)) - p; float D = length(d); o += max(0., dot(d / (D + 1e-4), N) - .06 - .0012 * -p.z / R) * smoothstep(R * 1.6, 0., D); } a += o / 9. * (s == 0 ? 1.9 : 1.3); }
        gl_FragColor = vec4(vec3(clamp(1. - a, 0., 1.)), 1.); }` });
    this.mBlur = quad({ uniforms: { t: { value: null }, tD: { value: this.main.depthTexture }, n: { value: .1 }, f: { value: 1 }, d: { value: new THREE.Vector2() }, px: { value: new THREE.Vector2() } }, fragmentShader: `varying vec2 v; uniform sampler2D t; uniform vec2 d, px; ${depth} void main(){ vec2 c = (floor(gl_FragCoord.xy) * 2. + .5) * px; float z = dz(c), s = 0., w = 0.; for (int i = -3; i <= 3; i++) { vec2 u = v + d * float(i); float k = exp(-float(i * i) / 7. - abs(dz(c + d * float(i)) - z) * 9. / (1. + z * .12)); s += texture2D(t, u).r * k; w += k; } gl_FragColor = vec4(vec3(s / w), 1.); }` });
    this.mBright = quad({ uniforms: { t: { value: null }, d: { value: new THREE.Vector2() } }, fragmentShader: 'varying vec2 v; uniform sampler2D t; uniform vec2 d; void main(){ vec3 s = vec3(0.); for (int i = 0; i < 4; i++) { vec3 c = min(texture2D(t, v + d * vec2(i % 2 == 0 ? -1. : 1., i < 2 ? -1. : 1.)).rgb, vec3(12.)); s += c * smoothstep(1.1, 2.6, max(c.r, max(c.g, c.b))); } gl_FragColor = vec4(s / 4., 1.); }' });
    this.mGauss = quad({ uniforms: { t: { value: null }, d: { value: new THREE.Vector2() } }, fragmentShader: 'varying vec2 v; uniform sampler2D t; uniform vec2 d; void main(){ vec3 s = vec3(0.); float w = 0.; for (int i = -8; i <= 8; i++) { float k = exp(-float(i * i) / 26.); s += texture2D(t, v + d * float(i)).rgb * k; w += k; } gl_FragColor = vec4(s / w, 1.); }' });
    this.mOut = quad({ uniforms: { t: { value: this.main.texture }, a: { value: this.ao.texture }, b: { value: this.b1.texture }, tD: { value: this.main.depthTexture }, n: { value: .1 }, f: { value: 1 }, k: { value: new THREE.Vector2() }, px: { value: new THREE.Vector2() }, dpr: { value: 1 }, art, uTime: artTime, ink: { value: new THREE.Color('#4d3239') }, fogC: { value: new THREE.Color('#f0ebe3') }, warm: { value: 1 }, sat: { value: 1.12 } }, fragmentShader: `varying vec2 v; uniform sampler2D t, a, b; uniform float warm, sat, dpr, art, uTime; uniform vec2 k, px; uniform vec3 ink, fogC; ${depth}
      vec3 artP(vec2 u){ u = (floor(u / px) + .5) * px; float z = dz(u); return vec3((u * 2. - 1.) * k * z, -z); }
      void main(){ vec3 c = texture2D(t, v).rgb; float o = art > .5 ? 1. : texture2D(a, v).r; c *= mix(vec3(o), vec3(1.), o * .0) * mix(vec3(1.06, 1., .95), vec3(1.), o); c += texture2D(b, v).rgb * mix(.16, .12, art); float l = dot(c, vec3(.2126, .7152, .0722)); c = max(vec3(0.), mix(vec3(l), c, sat)); c *= mix(vec3(1.), vec3(1.035, 1., .955), warm); vec2 q = v - .5; c *= 1. - dot(q, q) * mix(.42, .18, art); gl_FragColor = vec4(c, 1.); #include <tonemapping_fragment>
      gl_FragColor.rgb = mix(gl_FragColor.rgb, gl_FragColor.rgb * gl_FragColor.rgb * (3. - 2. * gl_FragColor.rgb), mix(.3, .12, art)); #include <colorspace_fragment>
      if (art > .001) {
        float st = max(1., floor(dpr * .95 + .5));
        float tStep = floor(uTime * 3.0);
        vec2 c0 = (floor(gl_FragCoord.xy) + .5) * px;
        // Gentle 3 fps stepped ink breathing (at most 1 device px on calm wave crests) so lines feel hand-drawn without jitter.
        c0 += vec2(sin(c0.y * 34. + tStep * 2.13), cos(c0.x * 34. - tStep * 1.71)) * .54 * px;
        vec2 sx = vec2(px.x * st, 0.), sy = vec2(0., px.y * st);
        vec3 p0 = artP(c0); float z0 = -p0.z;
        vec3 pL = artP(c0 - sx), pR = artP(c0 + sx), pB = artP(c0 - sy), pT = artP(c0 + sy);
        float rel = max(max(abs(-pL.z - z0), abs(-pR.z - z0)), max(abs(-pB.z - z0), abs(-pT.z - z0))) / max(z0, .5);
        float sil = smoothstep(.042, .095, rel) * (1. - smoothstep(40., 210., z0));
        vec3 dx = abs(pL.z - p0.z) < abs(pR.z - p0.z) ? p0 - pL : pR - p0;
        vec3 dy = abs(pB.z - p0.z) < abs(pT.z - p0.z) ? p0 - pB : pT - p0;
        vec3 N0 = normalize(cross(dx, dy));
        // Secondary plane-distance crease test catches crisp corners, steps and roof eaves with zero extra render pass.
        float pOff = max(max(abs(dot(N0, pL - p0)), abs(dot(N0, pR - p0))), max(abs(dot(N0, pB - p0)), abs(dot(N0, pT - p0)))) / max(z0, 1.);
        float cr = smoothstep(.022, .058, pOff) * (1. - smoothstep(14., 62., z0));
        float inkAmt = max(sil * .90, cr * .44);
        // Warm cocoa hand-inked print modulation and soft cream paper grain.
        float g1 = fract(52.9829189 * fract(dot(floor(gl_FragCoord.xy / st), vec2(.06711056, .00583715))));
        float g2 = fract(43758.5453 * sin(dot(gl_FragCoord.xy * .5, vec2(12.9898, 78.233))));
        vec3 inkC = mix(ink, fogC, smoothstep(25., 200., z0) * .55);
        gl_FragColor.rgb = mix(gl_FragColor.rgb, inkC, clamp(inkAmt * (.86 + .18 * g1), 0., 1.) * art);
        gl_FragColor.rgb += (g2 - .5) * .028 * vec3(1., .96, .88) * art;
      }
      gl_FragColor.rgb += (fract(52.98 * fract(dot(gl_FragCoord.xy, vec2(.0671, .00583)))) - .5) / 255.; }`.replace(/; #include/g, ';\n#include') });
  }
  setSize(w, h) { w |= 0; h |= 0; this.main.setSize(w, h); for (const t of [this.ao, this.ao2]) t.setSize(w >> 1, h >> 1); for (const t of [this.b1, this.b2]) t.setSize(w >> 2, h >> 2); this.w = w; this.h = h; }
  // samples: edge smoothing; ao: contact shading; glow: light around bright areas
  options({ samples, ao, glow }) { if (this.main.samples !== samples) { this.main.samples = samples; this.main.dispose(); } if (this.ao1 !== ao || this.glow !== glow) { this.ao1 = ao; this.glow = glow; for (const [on, t, c] of [[ao, this.ao, 0xffffff], [glow, this.b1, 0]]) if (!on) { const old = this.r.getClearColor(new THREE.Color()), a = this.r.getClearAlpha(); this.r.setRenderTarget(t); this.r.setClearColor(c, 1); this.r.clear(); this.r.setRenderTarget(null); this.r.setClearColor(old, a); } } }
  pass(m, to) { this.mesh.material = m; this.r.setRenderTarget(to); this.r.render(this.scene, this.cam); }
  render(scene, cam) {
    artTime.value = performance.now() * .001;
    const r = this.r, { w, h } = this; r.setRenderTarget(this.main); r.render(scene, cam); this.info = { calls: r.info.render.calls, triangles: r.info.render.triangles }; const auto = r.shadowMap.autoUpdate; r.shadowMap.autoUpdate = false;
    for (const m of [this.mAO, this.mBlur, this.mOut]) { m.uniforms.n.value = cam.near; m.uniforms.f.value = cam.far; }
    const kx = Math.tan(cam.fov * Math.PI / 360) * cam.aspect, ky = Math.tan(cam.fov * Math.PI / 360);
    this.mAO.uniforms.k.value.set(kx, ky); this.mAO.uniforms.px.value.set(1 / w, 1 / h);
    this.mOut.uniforms.k.value.set(kx, ky); this.mOut.uniforms.px.value.set(1 / w, 1 / h); this.mOut.uniforms.dpr.value = r.getPixelRatio();
    if (this.ao1 !== false && art.value < .5) {
    this.pass(this.mAO, this.ao);
    const B = this.mBlur.uniforms; B.px.value.set(1 / w, 1 / h); B.t.value = this.ao.texture; B.d.value.set(2 / w, 0); this.pass(this.mBlur, this.ao2); B.t.value = this.ao2.texture; B.d.value.set(0, 2 / h); this.pass(this.mBlur, this.ao); }
    if (this.glow !== false) { this.mBright.uniforms.t.value = this.main.texture; this.mBright.uniforms.d.value.set(1.5 / w, 1.5 / h); this.pass(this.mBright, this.b1); const G = this.mGauss.uniforms; G.t.value = this.b1.texture; G.d.value.set(5 / w, 0); this.pass(this.mGauss, this.b2); G.t.value = this.b2.texture; G.d.value.set(0, 5 / h); this.pass(this.mGauss, this.b1); }
    this.pass(this.mOut, null); r.shadowMap.autoUpdate = auto;
  }
}
