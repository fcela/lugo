// A robot cyclist runs the real physics in the page: wall circuit, gates, ramps, every street.
import { chromium } from 'playwright-core';
const b = await chromium.launch({ channel: 'chrome', args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] }), p = await b.newPage({ viewport: { width: 640, height: 360 } });
const errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('console', m => m.type() === 'error' && errs.push(m.text()));
await p.goto((process.env.URL || 'http://localhost:5199/') + '?fixed'); await p.waitForSelector('body[data-ready]', { timeout: 60000 });
const res = await p.evaluate(() => {
  const { w, d, Ride, r } = lugo; r.setAnimationLoop(null); w.cars = []; // traffic stands still here, so it would block junctions
  const follow = (pts, wall, sprint, slow) => { // steer at the first point more than 3 m ahead
    const q = new Ride(w); q.place(pts[0][0], pts[0][1], Math.atan2(pts[1][0] - pts[0][0], pts[1][1] - pts[0][1]), wall); let i = 1, idle = 0, t = 0, maxStep = 0;
    for (; i < pts.length && t < 1500; t += 1 / 60) { const e = Math.hypot(pts[i][0] - q.x, pts[i][1] - q.z); if (e < 2) { i++; continue; } let a = Math.atan2(pts[i][0] - q.x, pts[i][1] - q.z) - q.dir; a = Math.atan2(Math.sin(a), Math.cos(a)); const y = q.y, D = q.dist; q.step(1 / 60, { go: 1, sprint, turn: Math.max(-1, Math.min(1, a * 2.5)), brake: (Math.abs(a) > .9 && q.v > 2) || (slow && q.v > 1.5) }); maxStep = Math.max(maxStep, Math.abs(q.y - y)); idle = q.dist - D < .002 ? idle + 1 : 0; if (idle > 90) return { ok: false, at: [q.x | 0, q.z | 0], i, why: w.building(q.x, q.z) ? 'starts in building' : w.building(pts[i][0], pts[i][1]) ? 'target in building' : 'obstacle', hgt: +(q.y - w.terrain(q.x, q.z)).toFixed(1) }; }
    return { ok: i >= pts.length, t: Math.round(t), dist: Math.round(q.dist), maxStep: +maxStep.toFixed(2), y: q.y, onWall: q.onWall };
  };
  const pairs = a => { const o = []; for (let i = 0; i < a.length; i += 2) o.push([a[i], a[i + 1]]); return o; }, out = { gates: {}, ramps: [] };
  const L = d.wall.loop.map(p => [p[0], p[1]]); out.wall = follow([...L, L[0]], true, false); out.wallReverse = follow([...L].reverse(), true, true);
  for (const g of d.gates) for (const s of [1, -1]) { const D = g.d / 2 + 5, P = t => [g.x + g.vx * t * s, g.z + g.vz * t * s]; out.gates[g.name + (s > 0 ? ' >' : ' <')] = (e => e.ok || e)(follow([P(-D), P(0), P(D)], false, false)); }
  for (const g of d.gates) { const h = lugo.above(g.x, w.terrain(g.x, g.z) + 1.5, g.z) + 1.5; if (!(h > 3 && Math.abs(h - g.h) < .6)) out.gates[g.name + ' arch'] = { height: h, want: g.h }; }
  for (const R of w.rampSegs) { const e = follow(R.pts.map(p => [p[0], p[1]]), false, false, true); out.ramps.push([R.steps, e.ok, e.onWall ?? e]); }
  { const P = [[368.3, 101.5], [372.6, 92], [380.6, 79], [387.6, 67.3]], down = follow(P, false, false, true), up = follow([...P].reverse(), false, false, true); let holes = 0; for (const [ax, az, bx, bz] of [[371.6, 82, 377.6, 85.5], [374.9, 76, 380.9, 79.5], [381, 65.5, 386.5, 69.5], [383.5, 85, 377.5, 81.3], [389.5, 76, 383.5, 72.3]]) { let y = w.terrain(ax, az), through = true; for (let t = 0; t <= 1; t += .02) { const h = w.surface(ax + (bx - ax) * t, az + (bz - az) * t, y); if (h === null) { through = false; break; } y = h; } holes += through; } out.carPark = { down: down.ok, up: up.ok, drop: +(up.y - down.y).toFixed(1), holes }; } // the ramp by the Porta de San Pedro
  let n = 0, bad = []; for (const o of d.roads) { if (!/trunk|primary|secondary|tertiary|residential|living|pedestrian/.test(o.k)) continue; const P = pairs(o.p); if (P.length > 3 && Math.hypot(P[0][0] - P.at(-1)[0], P[0][1] - P.at(-1)[1]) < 2) continue; /* the outline of a square */ if (P.some(q => q[0] < -900 || q[0] > 1100 || q[1] < -900 || q[1] > 1040)) continue; let l = 0; for (let i = 1; i < P.length; i++) l += Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]); if (l < 8) continue; n++; const e = follow(P, false, false); if (!e.ok) bad.push([o.n || o.k, e.at?.join() ?? 'timeout', e.why]); }
  out.streets = { tested: n, blocked: bad.length, bad: bad.slice(0, 40) }; return out;
});
console.log(JSON.stringify(res, null, 1).replace(/\n\s{4,}/g, ' ')); console.log('page errors', errs);
await b.close();
const fail = !res.carPark.down || !res.carPark.up || res.carPark.drop < 3 || res.carPark.holes || !res.wall.ok || !res.wallReverse.ok || Object.values(res.gates).some(g => g !== true) || res.ramps.some(r => !r[1]) || res.streets.blocked > 4 || errs.length; console.log(fail ? 'FAIL' : 'PASS'); process.exit(fail ? 1 : 0);
