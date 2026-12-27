// How much of the sky each place can see, from public/sky.webp (scripts/build-sky.py). Every material of the city uses it to dim the light
// that comes from the sky at the foot of narrow streets, and adds a little warm light returned by the walls opposite.
import * as THREE from 'three';
const N = 1024, tex = new THREE.DataTexture(new Uint8Array([255, 0, 0, 255]), 1, 1); tex.needsUpdate = true;
export const SKY_U = { uSky: { value: tex }, uSkyBox: { value: new THREE.Vector4(0, 0, 1, 0) }, uSkyOn: { value: 1 } };
export async function loadOpenSky(bounds = { x0: -920, z0: -920, size: 2048 }) {
  const r = await fetch(import.meta.env.BASE_URL + 'sky.webp'); if (!r.ok) return; const im = await createImageBitmap(await r.blob()), c = document.createElement('canvas'); c.width = N; c.height = N * 3; const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(im, 0, 0);
  const s = x.getImageData(0, 0, N, N * 3).data, a = new Uint8Array(N * N * 4); for (let i = 0; i < N * N; i++) { a[i * 4] = s[i * 4]; a[i * 4 + 1] = s[(i + N * N) * 4]; a[i * 4 + 2] = s[(i + 2 * N * N) * 4]; a[i * 4 + 3] = 255; }
  const t = new THREE.DataTexture(a, N, N); t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; SKY_U.uSky.value = t; SKY_U.uSkyBox.value.set(bounds.x0, bounds.z0, bounds.size, 360);
}
export function openSky(s) {
  if (s.vertexShader.includes('vSkyAt') || !s.fragmentShader.includes('#include <aomap_fragment>')) return; Object.assign(s.uniforms, SKY_U);
  s.vertexShader = 'varying vec3 vSkyAt;\n' + s.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n{ vec4 q = vec4(transformed, 1.);\n#ifdef USE_INSTANCING\nq = instanceMatrix * q;\n#endif\nvSkyAt = (modelMatrix * q).xyz; }');
  s.fragmentShader = 'varying vec3 vSkyAt; uniform sampler2D uSky; uniform vec4 uSkyBox; uniform float uSkyOn;\n' + s.fragmentShader.replace('#include <aomap_fragment>', `#include <aomap_fragment>
    if (uSkyOn > .5) { vec3 skyN = normalize((vec4(normal, 0.) * viewMatrix).xyz); vec2 at = vSkyAt.xz + skyN.xz * 2.2; vec3 k = texture2D(uSky, (at - uSkyBox.xy) / uSkyBox.z).rgb; float up = vSkyAt.y - (k.b * 127.5 + uSkyBox.w);
      float open = mix(clamp(k.r, .44, 1.), 1., pow(clamp(up / max(k.g * 63.75, 3.), 0., 1.), 1.4)); open = mix(1., open, uSkyOn * (1. - uArt));
      vec3 back = reflectedLight.indirectDiffuse * vec3(1.12, .97, .78) * (1. - open) * .7; reflectedLight.indirectDiffuse = reflectedLight.indirectDiffuse * open * 1.18 + back; reflectedLight.indirectSpecular *= mix(open, 1., .3); }`);
}
