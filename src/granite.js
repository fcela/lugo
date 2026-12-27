// Squared granite blocks in level courses with thin dark joints, drawn on a canvas after street photographs of the Porta de San Pedro. One tile covers 6.4 × 3.2 m.
import * as THREE from 'three';
export const TILE = [6.4, 3.2];
export function granite(options = {}) {
  let seed = 7; const R = () => (seed = seed * 16807 % 2147483647) / 2147483647, W = 1024, H = 512, make = () => { const c = document.createElement('canvas'); c.width = W; c.height = H; return [c, c.getContext('2d')]; }, [map, g] = make(), [height, b] = make();
  g.fillStyle = '#8a8170'; g.fillRect(0, 0, W, H); b.fillStyle = '#000'; b.fillRect(0, 0, W, H);
  const rows = [62, 70, 56, 66, 72, 58, 68, 60]; let y = 0;
  rows.forEach(h => {
    const cuts = []; for (let x = R() * 90; x < W - 45; x += 70 + R() * 95) cuts.push(x);
    cuts.forEach((x, i) => { const x1 = i + 1 < cuts.length ? cuts[i + 1] : cuts[0] + W, v = 172 + R() * 24, warm = R(), tint = R() < .05 ? [8, -8, -30] : [8 + warm * 6, 2 + warm * 2, -14 - warm * 12], top = y + 1.5 + R() * 1.5;
      for (const o of [0, -W]) { // a block that runs over the edge continues on the other side
        g.fillStyle = `rgb(${tint.map(t => Math.round(v + t)).join()})`; g.beginPath(); g.roundRect(x + o + 1.5, top, x1 - x - 3, h - 3, 3); g.fill(); b.fillStyle = `rgb(${Array(3).fill(Math.round(170 + (v - 172) * 2)).join()})`; b.beginPath(); b.roundRect(x + o + 3, top + 1, x1 - x - 6, h - 6, 6); b.fill(); } });
    y += h;
  });
  for (const [c, k] of [[g, 1], [b, 1.3]]) { const d = c.getImageData(0, 0, W, H); for (let i = 0; i < d.data.length; i += 4) { const n = (R() - .5) * 20 * k; for (let j = 0; j < 3; j++) d.data[i + j] += n; } c.putImageData(d, 0, 0); }
  const tex = c => { const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; return t; }, m = new THREE.MeshStandardMaterial({ map: tex(map), bumpMap: tex(height), bumpScale: 2, roughness: .92, vertexColors: true, ...options }); m.map.colorSpace = THREE.SRGBColorSpace; return m;
}
