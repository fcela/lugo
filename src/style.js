// Live Photo <-> Artistic style switch: shared cel-shading uniforms, stylized skies and ink-outline palettes.
import * as THREE from 'three';

export const art = { value: 0 };
export const style = { id: 'photo' };
export const ART_U = {
  uArt: art,
  uSunI: { value: 5.2 },
  uArtShadow: { value: new THREE.Color('#6f79a3') },
  uArtMid: { value: new THREE.Color('#d9d1c7') },
  uArtLit: { value: new THREE.Color('#fff0d6') },
  uArtRim: { value: new THREE.Color('#ffe8be') },
};

// Per-time-of-day art-directed palettes matching TIMES indices in main.js: Afternoon, Midday, Morning, Dusk, Rain.
export const ART_MOODS = [
  { sky: ['#2e78c7', '#6cb0e8', '#cde4f5', '#fae5c6'], cloud: ['#fffaf0', '#d7d1e6'], sun: [0.68, 0.34, '#fff2c2', 0.14], fog: '#e3edf2', near: 70, far: 860, sunI: 5.2, shadow: '#8c99cc', mid: '#e6d9c8', lit: '#fff5dd', rim: '#ffe4b0', ink: '#2c2338', sat: 1.2, warm: 0.35, ex: 0.94, hemi: 1.0 },
  { sky: ['#2b7fd1', '#65b1ec', '#c3e4f9', '#f2f7f4'], cloud: ['#ffffff', '#d0ddf0'], sun: [0.5, 0.25, '#fff9de', 0.12], fog: '#e0eef5', near: 80, far: 960, sunI: 4.4, shadow: '#859cc9', mid: '#dfe3df', lit: '#fffbee', rim: '#ecf6ff', ink: '#262b40', sat: 1.15, warm: 0.05, ex: 0.9, hemi: 1.08 },
  { sky: ['#5184be', '#9ebad6', '#f0cec4', '#fce3c5'], cloud: ['#fff5e8', '#dbbcc8'], sun: [0.24, 0.4, '#ffe3ab', 0.16], fog: '#f3ddd4', near: 65, far: 820, sunI: 4.2, shadow: '#9689b8', mid: '#e8d2c4', lit: '#ffe9c2', rim: '#ffd5ad', ink: '#33253b', sat: 1.2, warm: 0.45, ex: 0.94, hemi: 1.0 },
  { sky: ['#2d285c', '#634884', '#d4717a', '#f7b272'], cloud: ['#ffd2a6', '#6c528a'], sun: [0.79, 0.49, '#ffd391', 0.18], fog: '#a37796', near: 52, far: 700, sunI: 1.3, shadow: '#625991', mid: '#a87d96', lit: '#ffc991', rim: '#ffa478', ink: '#1d152b', sat: 1.24, warm: 0.22, ex: 1.18, hemi: 0.65 },
  { sky: ['#4b6578', '#738fa1', '#a3bac4', '#c2ced0'], cloud: ['#e2eaec', '#788d9e'], sun: null, fog: '#b2c2c9', near: 32, far: 520, sunI: 0.55, shadow: '#6f859c', mid: '#a8b9c4', lit: '#e0eaee', rim: '#cbe4ed', ink: '#222d3a', sat: 1.0, warm: 0, ex: 0.98, hemi: 0.9 },
];

export const applyArtMood = (i, post) => {
  const m = ART_MOODS[i % ART_MOODS.length];
  ART_U.uSunI.value = m.sunI;
  ART_U.uArtShadow.value.set(m.shadow);
  ART_U.uArtMid.value.set(m.mid);
  ART_U.uArtLit.value.set(m.lit);
  ART_U.uArtRim.value.set(m.rim);
  if (post?.mOut?.uniforms?.ink) post.mOut.uniforms.ink.value.set(m.ink);
  if (post?.mOut?.uniforms?.fogC) post.mOut.uniforms.fogC.value.set(m.fog);
  return m;
};

// Lightweight procedural painterly equirectangular skies with flat-bottomed clouds, cached per mood index.
const skyCache = new Map();
export function artSky(i) {
  const idx = i % ART_MOODS.length;
  if (skyCache.has(idx)) return skyCache.get(idx);
  const m = ART_MOODS[idx], cv = document.createElement('canvas'); cv.width = 1024; cv.height = 512;
  const c = cv.getContext('2d'), g = c.createLinearGradient(0, 0, 0, 512);
  g.addColorStop(0, m.sky[0]); g.addColorStop(0.28, m.sky[1]); g.addColorStop(0.47, m.sky[2]); g.addColorStop(0.56, m.sky[3]); g.addColorStop(1, m.sky[3]);
  c.fillStyle = g; c.fillRect(0, 0, 1024, 512);

  if (m.sun) {
    const [sx, sy, col, r] = m.sun, x = sx * 1024, y = sy * 512, R = r * 512;
    const h = c.createRadialGradient(x, y, R * 0.25, x, y, R * 2.2);
    h.addColorStop(0, col); h.addColorStop(0.32, col + '88'); h.addColorStop(1, col + '00');
    c.fillStyle = h; c.fillRect(x - R * 2.5, y - R * 2.5, R * 5, R * 5);
    c.fillStyle = '#fffdf4'; c.beginPath(); c.arc(x, y, R * 0.28, 0, Math.PI * 2); c.fill();
  }

  let s = 37 + idx * 91;
  const rnd = () => (s = (s * 48271) % 2147483647) / 2147483647;
  // Soft layered storybook cloud banks wrapping seamlessly horizontally across the equirect seam.
  const puff = (cx, cy, w, h) => {
    for (const ox of [-1024, 0, 1024]) {
      const X = cx + ox;
      if (X < -w * 2 || X > 1024 + w * 2) continue;
      c.save();
      c.beginPath();
      c.rect(X - w * 1.4, cy - h * 2.4, w * 2.8, h * 2.4);
      c.clip();
      const n = 4 + (rnd() * 3 | 0);
      c.fillStyle = m.cloud[1];
      for (let k = 0; k < n; k++) {
        const px = X - w * 0.65 + (k / (n - 1)) * w * 1.3 + (rnd() - 0.5) * 18;
        const pr = h * (0.55 + Math.sin(k / (n - 1) * Math.PI) * 0.65 + rnd() * 0.22);
        c.beginPath(); c.arc(px, cy, pr, 0, Math.PI * 2); c.fill();
      }
      c.fillStyle = m.cloud[0];
      for (let k = 0; k < n; k++) {
        const px = X - w * 0.62 + (k / (n - 1)) * w * 1.24 + (rnd() - 0.5) * 16;
        const pr = h * (0.48 + Math.sin(k / (n - 1) * Math.PI) * 0.6 + rnd() * 0.2);
        c.beginPath(); c.arc(px, cy - h * 0.14, pr * 0.92, 0, Math.PI * 2); c.fill();
      }
      c.restore();
    }
  };
  for (let k = 0; k < (idx === 4 ? 16 : 11); k++) {
    const cy = 175 + rnd() * 68;
    const sc = idx === 4 ? 1.4 : 0.75 + rnd() * 0.85;
    puff(rnd() * 1024, cy, 58 * sc, 24 * sc);
  }
  // Soft horizon mist band matching fog
  const mg = c.createLinearGradient(0, 225, 0, 290);
  mg.addColorStop(0, m.fog + '00'); mg.addColorStop(0.65, m.fog + 'aa'); mg.addColorStop(1, m.fog);
  c.fillStyle = mg; c.fillRect(0, 225, 1024, 290);

  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.mapping = THREE.EquirectangularReflectionMapping;
  skyCache.set(idx, t);
  return t;
}

// Injects a zero-reload cel-shading + bump-flattening branch into any MeshStandardMaterial / MeshPhysicalMaterial.
const patched = new WeakSet();
export function stylizeMaterial(m) {
  if (!m || patched.has(m) || !(m.isMeshStandardMaterial || m.isMeshPhysicalMaterial)) return;
  if (m.transparent && m.opacity < 0.5 && !m.alphaTest) return; // skip faint glass panes & overlays
  patched.add(m);
  const prev = m.onBeforeCompile;
  // Read before the hook is replaced: by default the key is the text of onBeforeCompile, and every wrapper below has the same text.
  const key = m.customProgramCacheKey();
  m.customProgramCacheKey = () => key + '|art1';
  m.onBeforeCompile = (s, r) => {
    prev?.call(m, s, r);
    Object.assign(s.uniforms, ART_U);
    if (!s.fragmentShader.includes('uniform float uArt;')) {
      s.fragmentShader = 'uniform float uArt;\n' + s.fragmentShader;
    }
    if (!s.fragmentShader.includes('uniform float uSunI;')) {
      s.fragmentShader = 'uniform float uSunI; uniform vec3 uArtShadow, uArtMid, uArtLit, uArtRim;\n' + s.fragmentShader;
    }
    // Capture clean geometry normal before normal maps run, then flatten micro-bump when uArt = 1.
    s.fragmentShader = s.fragmentShader
      .replace(
        '#include <normal_fragment_begin>',
        '#include <normal_fragment_begin>\nvec3 artBaseN = normal;'
      )
      .replace(
        '#include <lights_fragment_begin>',
        'normal = normalize(mix(normal, artBaseN, uArt * 0.90));\n#include <lights_fragment_begin>'
      )
      .replace(
        '#include <opaque_fragment>',
        `if (uArt > 0.001) {
          vec3 artAlb = max(diffuseColor.rgb, vec3(0.0));
          float artAlbLum = max(0.04, dot(artAlb, vec3(0.2126, 0.7152, 0.0722)));
          float artNL = dot(reflectedLight.directDiffuse, vec3(0.2126, 0.7152, 0.0722)) / (artAlbLum * max(0.18, uSunI * 0.30));
          float b1 = smoothstep(0.09, 0.16, artNL);
          float b2 = smoothstep(0.52, 0.62, artNL);
          vec3 artWN = normalize(inverseTransformDirection(normal, viewMatrix));
          float skyUp = 0.5 + 0.5 * artWN.y;
          // Painterly palette lift: soften crushed darks, gently boost chroma and brush-tone blocks.
          artAlb = mix(vec3(artAlbLum), artAlb, 1.25);
          artAlb = pow(max(artAlb, vec3(0.0001)), vec3(0.80)) * 1.12;
          artAlb = mix(artAlb, floor(artAlb * 9.0 + 0.5) / 9.0, 0.18);
          vec3 shCol = mix(uArtShadow * 0.86, uArtShadow * 1.12, skyUp);
          vec3 artLight = mix(shCol, mix(uArtMid, uArtLit, b2), b1);
          float fres = 1.0 - max(0.0, dot(normal, normalize(vViewPosition)));
          float artRim = pow(fres, 3.0) * (0.25 + 0.75 * b1);
          float spLum = dot(reflectedLight.directSpecular, vec3(0.333));
          vec3 artSpec = step(0.42, spLum / max(0.06, uSunI * 0.22)) * uArtLit * 0.22;
          vec3 artOut = (artAlb + vec3(0.018)) * artLight + uArtRim * artRim * artAlbLum * 0.28 + artSpec + totalEmissiveRadiance;
          outgoingLight = mix(outgoingLight, artOut, uArt);
        }
        #include <opaque_fragment>`
      );
  };
  m.needsUpdate = true;
}

export function stylizeScene(scene) {
  const seen = new Set();
  scene.traverse(o => {
    const mats = Array.isArray(o.material) ? o.material : [o.material];
    for (const m of mats) if (m && !seen.has(m)) { seen.add(m); stylizeMaterial(m); }
  });
}

export function setStyle(id) {
  style.id = id === 'art' ? 'art' : 'photo';
  art.value = style.id === 'art' ? 1 : 0;
  return style.id;
}
