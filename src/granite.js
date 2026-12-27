// Squared granite blocks in level courses with thin dark joints, drawn on a canvas after street photographs of the Porta de San Pedro. One tile covers 6.4 × 3.2 m.
// `rough` gives the older masonry of the Porta Miñá: uneven, worn blocks with wide dark joints and slips of slate between them.
import * as THREE from 'three';
export const TILE = [6.4, 3.2];
export function granite(options = {}, rough = false) {
  let seed = 7; const R = () => (seed = seed * 16807 % 2147483647) / 2147483647, W = 1024, H = 512, make = () => { const c = document.createElement('canvas'); c.width = W; c.height = H; return [c, c.getContext('2d')]; }, [map, g] = make(), [height, b] = make();
  g.fillStyle = rough ? '#5c5447' : '#8a8170'; g.fillRect(0, 0, W, H); b.fillStyle = '#000'; b.fillRect(0, 0, W, H);
  const rows = rough ? [78, 60, 84, 70, 66, 82, 72] : [62, 70, 56, 66, 72, 58, 68, 60]; let y = 0;
  const worn = (c, x, y, w, h, r) => { const j = k => (R() - .5) * k; c.beginPath(); c.moveTo(x + r, y + j(5)); c.lineTo(x + w / 2, y + j(5)); c.lineTo(x + w - r, y + j(5)); c.quadraticCurveTo(x + w, y, x + w + j(4), y + r); c.lineTo(x + w + j(5), y + h - r); c.quadraticCurveTo(x + w, y + h, x + w - r, y + h + j(4)); c.lineTo(x + w / 2, y + h + j(5)); c.lineTo(x + r, y + h + j(4)); c.quadraticCurveTo(x, y + h, x + j(4), y + h - r); c.lineTo(x + j(5), y + r); c.quadraticCurveTo(x, y, x + r, y); c.fill(); };
  if (rough) rows.forEach(h => {
    const cuts = []; for (let x = 20 + R() * 60; x < W - 40; x += 62 + R() * 100) cuts.push(x);
    cuts.forEach((x, i) => { const x1 = i + 1 < cuts.length ? cuts[i + 1] : cuts[0] + W, v = 132 + R() * 38, warm = R(), tint = R() < .14 ? [11, -1, -13] : [6 + warm * 6, 1 + warm * 2, -9 - warm * 9], drop = R() * 5, slip = R() < .22, w = x1 - x - 6 - (slip ? 12 : 0), s0 = seed;
      for (const o of [0, -W]) { seed = s0; const paint = `rgb(${tint.map(t => Math.round(v + t)).join()})`; g.fillStyle = paint; worn(g, x + o + 2, y + 1.5 + drop / 2, w + 2, h - 4 - drop, 10); b.fillStyle = '#8c8c8c'; seed = s0; worn(b, x + o + 2, y + 1.5 + drop / 2, w + 2, h - 4 - drop, 10); for (let k = 1; k < 7; k++) { b.fillStyle = `rgb(${Array(3).fill(140 + k * 9).join()})`; b.beginPath(); b.roundRect(x + o + 2 + k * 1.6, y + 1.5 + drop / 2 + k * 1.6, w + 2 - k * 3.2, h - 4 - drop - k * 3.2, 10); b.fill(); }
        for (let k = 0; k < w * h / 260; k++) { const px = x + o + 6 + R() * (w - 8), py = y + 5 + R() * (h - 12), q = 3 + R() * 9, dark = R() < .55; g.fillStyle = dark ? 'rgba(48,42,34,.09)' : 'rgba(255,250,236,.08)'; g.beginPath(); g.ellipse(px, py, q * 1.5, q * .7, R() * 3, 0, 7); g.fill(); b.fillStyle = dark ? 'rgba(0,0,0,.10)' : 'rgba(255,255,255,.08)'; b.beginPath(); b.ellipse(px, py, q, q * .6, 0, 0, 7); b.fill(); }
        if (slip) for (let k = 0; k < 6; k++) { const e = R() * 34; g.fillStyle = `rgb(${[84, 78, 70].map(t => Math.round(t + e)).join()})`; g.fillRect(x1 + o - 14, y + 5 + k * (h - 10) / 6, 11, (h - 10) / 6 - 2.5); b.fillStyle = '#666'; b.fillRect(x1 + o - 14, y + 5 + k * (h - 10) / 6, 11, (h - 10) / 6 - 2.5); } } });
    y += h;
  }); else rows.forEach(h => {
    const cuts = []; for (let x = R() * 90; x < W - 45; x += 70 + R() * 95) cuts.push(x);
    cuts.forEach((x, i) => { const x1 = i + 1 < cuts.length ? cuts[i + 1] : cuts[0] + W, v = 172 + R() * 24, warm = R(), tint = R() < .05 ? [8, -8, -30] : [8 + warm * 6, 2 + warm * 2, -14 - warm * 12], top = y + 1.5 + R() * 1.5;
      for (const o of [0, -W]) { // a block that runs over the edge continues on the other side
        g.fillStyle = `rgb(${tint.map(t => Math.round(v + t)).join()})`; g.beginPath(); g.roundRect(x + o + 1.5, top, x1 - x - 3, h - 3, 3); g.fill(); b.fillStyle = `rgb(${Array(3).fill(Math.round(170 + (v - 172) * 2)).join()})`; b.beginPath(); b.roundRect(x + o + 3, top + 1, x1 - x - 6, h - 6, 6); b.fill(); } });
    y += h;
  });
  for (const [c, k] of [[g, 1], [b, 1.3]]) { const d = c.getImageData(0, 0, W, H); for (let i = 0; i < d.data.length; i += 4) { const n = (R() - .5) * 20 * k; for (let j = 0; j < 3; j++) d.data[i + j] += n; } c.putImageData(d, 0, 0); }
  const tex = c => { const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; return t; }, m = new THREE.MeshStandardMaterial({ map: tex(map), bumpMap: tex(height), bumpScale: rough ? 3 : 2, roughness: .92, vertexColors: true, ...options }); m.map.colorSpace = THREE.SRGBColorSpace; return m;
}
