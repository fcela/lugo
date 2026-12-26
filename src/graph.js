// Street graph: ways are cut wherever they share a point with another way.
export function graph(roads, twoWay) {
  const use = new Map(), key = (x, z) => x + ',' + z, nodes = new Map(), edges = [];
  for (const r of roads) for (let i = 0; i < r.p.length; i += 2) { const k = key(r.p[i], r.p[i + 1]); use.set(k, (use.get(k) || 0) + (i === 0 || i === r.p.length - 2 ? 2 : 1)); }
  const push = (r, pts) => { let L = 0; const c = [0]; for (let i = 1; i < pts.length; i++) c.push(L += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1])); if (L < 1) return; const e = { r, pts, c, L }, a = key(...pts[0]), b = key(...pts.at(-1)); edges.push(e); (nodes.get(a) || nodes.set(a, []).get(a)).push([e, 1]); if (twoWay || !r.o) (nodes.get(b) || nodes.set(b, []).get(b)).push([e, -1]); e.a = a; e.b = b; };
  for (const r of roads) { let cur = [[r.p[0], r.p[1]]]; for (let i = 2; i < r.p.length; i += 2) { cur.push([r.p[i], r.p[i + 1]]); if (use.get(key(r.p[i], r.p[i + 1])) > 1 || i === r.p.length - 2) { push(r, cur); cur = [cur.at(-1)]; } } } return { nodes, edges };
}
export const along = (e, s, dir, out) => { const t = dir > 0 ? s : e.L - s; let i = 1; while (i < e.c.length - 1 && e.c[i] < t) i++; const a = e.pts[i - 1], b = e.pts[i], l = e.c[i] - e.c[i - 1] || 1, f = Math.max(0, Math.min(1, (t - e.c[i - 1]) / l)); out.x = a[0] + (b[0] - a[0]) * f; out.z = a[1] + (b[1] - a[1]) * f; out.dx = (b[0] - a[0]) / l * dir; out.dz = (b[1] - a[1]) / l * dir; return out; };
export const next = (G, a) => { const at = a.dir > 0 ? a.e.b : a.e.a, o = (G.nodes.get(at) || []).filter(([e]) => e !== a.e); if (o.length) [a.e, a.dir] = o[Math.random() * o.length | 0]; else if ((G.nodes.get(at) || []).some(([e, d]) => e === a.e && d === -a.dir)) a.dir = -a.dir; else return false; a.s = 0; return true; };

