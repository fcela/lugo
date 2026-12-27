// Live Photo <-> Artistic style switch: shared cel-shading uniforms, stylized skies and ink-outline palettes.
import * as THREE from 'three';
import { openSky } from './sky.js';

export const art = { value: 0 };
export const artTime = { value: 0 };
export const style = { id: 'photo' };
export const ART_U = {
  uArt: art,
  uSunI: { value: 5.2 },
  uArtShadow: { value: new THREE.Color('#a89fc4') },
  uArtMid: { value: new THREE.Color('#efe0cd') },
  uArtLit: { value: new THREE.Color('#fff6e1') },
  uArtRim: { value: new THREE.Color('#ffe7be') },
};

// Per-time-of-day pastel storybook palettes matching TIMES indices in main.js: Afternoon, Midday, Morning, Dusk, Rain.
export const ART_MOODS = [
  { sky: ['#2e78c8', '#5fa4e2', '#a8d3f3', '#f5e8d2'], cloud: ['#fffdf8', '#c3c8e2'], sun: [0.68, 0.34, '#fff4cf', 0.14], fog: '#efeae2', near: 72, far: 880, sunI: 5.2, shadow: '#a89fc4', mid: '#efe0cd', lit: '#fff6e1', rim: '#ffe7be', ink: '#4d3239', sat: 1.18, warm: 0.42, ex: 0.96, hemi: 1.05 },
  { sky: ['#2c79c8', '#5ca6e6', '#a4d4f4', '#f2f2e8'], cloud: ['#ffffff', '#bacae6'], sun: [0.5, 0.25, '#fff9e2', 0.12], fog: '#eaf1f3', near: 80, far: 960, sunI: 4.4, shadow: '#9eb0d4', mid: '#ebeae3', lit: '#fffdf2', rim: '#f4f8ff', ink: '#453542', sat: 1.14, warm: 0.12, ex: 0.92, hemi: 1.1 },
  { sky: ['#4f7fbd', '#8db0d9', '#ebc8c2', '#fae4cb'], cloud: ['#fff7ee', '#d4b2c4'], sun: [0.24, 0.4, '#ffe8b8', 0.16], fog: '#f5e1d6', near: 68, far: 840, sunI: 4.2, shadow: '#b09ec4', mid: '#f2dacd', lit: '#fff0cf', rim: '#ffdcba', ink: '#553542', sat: 1.18, warm: 0.5, ex: 0.96, hemi: 1.02 },
  { sky: ['#493e7a', '#8c659d', '#e49295', '#fbd09c'], cloud: ['#ffdfb8', '#9872a3'], sun: [0.79, 0.49, '#ffdaa0', 0.19], fog: '#be91a6', near: 55, far: 720, sunI: 1.3, shadow: '#7c6da3', mid: '#c496a6', lit: '#ffd4a3', rim: '#ffb892', ink: '#36223d', sat: 1.22, warm: 0.3, ex: 1.2, hemi: 0.72 },
  { sky: ['#6e889b', '#93aebf', '#bfd0d7', '#d8e0de'], cloud: ['#edf2f2', '#9db0bd'], sun: null, fog: '#cad5d8', near: 36, far: 540, sunI: 0.55, shadow: '#8ea1b5', mid: '#c2cfd6', lit: '#ecf2f4', rim: '#d9ecf2', ink: '#3c3e4c', sat: 1.02, warm: 0.08, ex: 1.0, hemi: 0.95 },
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

// Fluffy storybook equirectangular skies with soft multi-puff Ghibli-style clouds, cached per mood index.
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
    const h = c.createRadialGradient(x, y, R * 0.2, x, y, R * 2.5);
    h.addColorStop(0, col); h.addColorStop(0.32, col + '90'); h.addColorStop(0.68, col + '28'); h.addColorStop(1, col + '00');
    c.fillStyle = h; c.fillRect(x - R * 2.8, y - R * 2.8, R * 5.6, R * 5.6);
    c.fillStyle = '#fffef6'; c.beginPath(); c.arc(x, y, R * 0.27, 0, Math.PI * 2); c.fill();
  }

  let s = 37 + idx * 91;
  const rnd = () => (s = (s * 48271) % 2147483647) / 2147483647;
  // Pillowy Ghibli-style puff lobe: solid fluffy core with a soft feathered edge (no harsh rectangular clips, no foggy wash).
  const lobe = (x, y, rx, ry, col, a0, soft = 0.62) => {
    c.save();
    c.translate(x, y);
    c.scale(1, ry / rx);
    const rg = c.createRadialGradient(0, -rx * 0.10, rx * soft * 0.5, 0, 0, rx);
    const h = Math.round(a0 * 255).toString(16).padStart(2, '0');
    const h2 = Math.round(a0 * 0.88 * 255).toString(16).padStart(2, '0');
    rg.addColorStop(0, col + h); rg.addColorStop(soft, col + h2); rg.addColorStop(1, col + '00');
    c.fillStyle = rg;
    c.beginPath(); c.arc(0, 0, rx, 0, Math.PI * 2); c.fill();
    c.restore();
  };
  // Wispy high cirrus streaks for airy sky depth.
  for (let k = 0; k < (idx === 4 ? 10 : 7); k++) {
    const cx = rnd() * 1024, cy = 108 + rnd() * 68, rw = 65 + rnd() * 70, rh = 7 + rnd() * 6;
    for (const ox of [-1024, 0, 1024]) lobe(cx + ox, cy, rw, rh, m.cloud[0], idx === 4 ? 0.34 : 0.28, 0.35);
  }
  // Billowing multi-puff clouds with softly shaded pastel undersides and creamy sunlit crests.
  const puff = (cx, cy, w, h) => {
    const n = 5 + (rnd() * 3 | 0);
    const pts = [];
    for (let k = 0; k < n; k++) {
      const t = k / (n - 1), arch = Math.sin(t * Math.PI);
      pts.push({
        dx: (t - 0.5) * w * 1.45 + (rnd() - 0.5) * 12,
        dy: -arch * h * 0.45 + (rnd() - 0.5) * h * 0.12,
        rx: h * (0.68 + arch * 0.65 + rnd() * 0.18),
        ry: h * (0.56 + arch * 0.52 + rnd() * 0.16),
      });
    }
    for (const ox of [-1024, 0, 1024]) {
      const X = cx + ox;
      if (X < -w * 2.2 || X > 1024 + w * 2.2) continue;
      // Soft pillowy lavender/periwinkle underside.
      for (const p of pts) lobe(X + p.dx, cy + p.dy + h * 0.20, p.rx * 1.05, p.ry * 0.80, m.cloud[1], idx === 4 ? 0.65 : 0.84, 0.60);
      // Warm cream sunlit top puffs.
      for (const p of pts) lobe(X + p.dx, cy + p.dy - h * 0.06, p.rx * 0.96, p.ry * 0.90, m.cloud[0], idx === 4 ? 0.82 : 0.98, 0.68);
      // Tiny rim-highlight crown puffs.
      for (let k = 1; k < n - 1; k++) {
        const p = pts[k];
        lobe(X + p.dx, cy + p.dy - h * 0.22, p.rx * 0.62, p.ry * 0.54, '#fffef9', idx === 4 ? 0.34 : 0.72, 0.55);
      }
    }
  };
  for (let k = 0; k < (idx === 4 ? 14 : 11); k++) {
    const cy = 152 + rnd() * 68;
    const sc = idx === 4 ? 1.25 : 0.62 + rnd() * 0.62;
    puff(rnd() * 1024, cy, 56 * sc, 25 * sc);
  }
  // Soft horizon mist band matching fog
  const mg = c.createLinearGradient(0, 224, 0, 294);
  mg.addColorStop(0, m.fog + '00'); mg.addColorStop(0.65, m.fog + 'aa'); mg.addColorStop(1, m.fog);
  c.fillStyle = mg; c.fillRect(0, 224, 1024, 294);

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
  const pc = m.userData.pastelCar | 0;
  const prev = m.onBeforeCompile;
  // Read before the hook is replaced: by default the key is the text of onBeforeCompile, and every wrapper below has the same text.
  const baseKey = m.customProgramCacheKey ? m.customProgramCacheKey() : '';
  m.customProgramCacheKey = () => `${baseKey}|art3|pc${pc}`;
  m.onBeforeCompile = (s, r) => {
    prev?.call(m, s, r);
    Object.assign(s.uniforms, ART_U); openSky(s);
    if (pc > 0) {
      if (!s.vertexShader.includes('varying vec3 vCarInst;')) {
        s.vertexShader = 'varying vec3 vCarInst; varying vec3 vCarVtx;\n' + s.vertexShader;
      }
      s.vertexShader = s.vertexShader.replace(
        '#include <color_vertex>',
        `#ifdef USE_INSTANCING_COLOR
          vCarInst = instanceColor;
        #else
          vCarInst = vec3(1.0);
        #endif
        #ifdef USE_COLOR
          vCarVtx = color.rgb;
        #else
          vCarVtx = vec3(1.0);
        #endif
        #include <color_vertex>`
      );
      if (!s.fragmentShader.includes('varying vec3 vCarInst;')) {
        s.fragmentShader = 'varying vec3 vCarInst; varying vec3 vCarVtx;\n' + s.fragmentShader;
      }
    }
    if (!s.fragmentShader.includes('uniform float uArt;')) {
      s.fragmentShader = 'uniform float uArt;\n' + s.fragmentShader;
    }
    if (!s.fragmentShader.includes('uniform float uSunI;')) {
      s.fragmentShader = 'uniform float uSunI; uniform vec3 uArtShadow, uArtMid, uArtLit, uArtRim;\n' + s.fragmentShader;
    }
    const pastelSnippet = pc > 0 ? `
          float pcL = dot(vCarInst, vec3(0.2126, 0.7152, 0.0722));
          float pcMax = max(vCarInst.r, max(vCarInst.g, vCarInst.b));
          float pcMin = min(vCarInst.r, min(vCarInst.g, vCarInst.b));
          vec3 pcCol = vec3(0.97, 0.93, 0.86);
          if (pcMax - pcMin > 0.04) {
            if (vCarInst.r > vCarInst.g * 2.2) pcCol = vec3(0.92, 0.56, 0.52);
            else if (vCarInst.b > vCarInst.r * 1.35) pcCol = pcL < 0.09 ? vec3(0.58, 0.72, 0.90) : vec3(0.68, 0.82, 0.92);
            else if (vCarInst.g > vCarInst.r * 1.08) pcCol = vec3(0.69, 0.82, 0.63);
            else pcCol = vec3(0.95, 0.76, 0.60);
          } else {
            if (pcL > 0.86) pcCol = vec3(0.97, 0.93, 0.86);
            else if (pcL > 0.72) pcCol = vec3(0.96, 0.87, 0.60);
            else if (pcL > 0.44) pcCol = vec3(0.69, 0.83, 0.93);
            else if (pcL > 0.17) pcCol = vec3(0.63, 0.85, 0.77);
            else if (pcL > 0.055) pcCol = vec3(0.83, 0.74, 0.91);
            else pcCol = vec3(0.93, 0.71, 0.64);
          }
          float isCarPaint = step(0.42, min(vCarVtx.r, min(vCarVtx.g, vCarVtx.b)));
          artAlb = mix(artAlb, pow(pcCol, vec3(2.2)) * 0.88, isCarPaint);
          artAlbLum = max(0.04, dot(artAlb, vec3(0.2126, 0.7152, 0.0722)));` : '';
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
          ${pastelSnippet}
          float b1 = smoothstep(0.08, 0.16, artNL);
          float b2 = smoothstep(0.50, 0.62, artNL);
          vec3 artWN = normalize(inverseTransformDirection(normal, viewMatrix));
          float skyUp = 0.5 + 0.5 * artWN.y;
          // Soft pastel storybook lift: luminous shadows, creamy warmth, gentle brush blocks.
          artAlb = mix(vec3(artAlbLum), artAlb, 1.18);
          artAlb = pow(max(artAlb, vec3(0.0001)), vec3(0.82)) * 1.10 * vec3(1.02, 0.995, 0.965);
          artAlb = mix(artAlb, floor(artAlb * 9.0 + 0.5) / 9.0, 0.15);
          vec3 shCol = mix(uArtShadow * 0.90, uArtShadow * 1.14, skyUp);
          vec3 artLight = mix(shCol, mix(uArtMid, uArtLit, b2), b1);
          float fres = 1.0 - max(0.0, dot(normal, normalize(vViewPosition)));
          float artRim = pow(fres, 3.0) * (0.28 + 0.72 * b1);
          float spLum = dot(reflectedLight.directSpecular, vec3(0.333));
          vec3 artSpec = step(0.42, spLum / max(0.06, uSunI * 0.22)) * uArtLit * 0.20;
          vec3 artOut = (artAlb + vec3(0.022)) * artLight + uArtRim * artRim * artAlbLum * 0.28 + artSpec + totalEmissiveRadiance;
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
