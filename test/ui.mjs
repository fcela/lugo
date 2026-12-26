// Real keyboard and mouse input: pedal, view, wall, map jump, reset, time of day.
import { chromium } from 'playwright-core'; import assert from 'node:assert';
const b = await chromium.launch({ channel: 'chrome', args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] }), p = await b.newPage({ viewport: { width: 1280, height: 720 } });
const errs = []; p.on('pageerror', e => errs.push(e.message)); await p.goto((process.env.URL || 'http://localhost:5199/') + '?fixed'); await p.waitForSelector('body[data-ready]', { timeout: 60000 });
if (process.argv[2]) await p.screenshot({ path: process.argv[2] + '/intro.jpg', type: 'jpeg' });
const st = () => p.evaluate(() => { const q = lugo.q; return { x: q.x, z: q.z, y: q.y, v: q.v, dist: q.dist, onWall: q.onWall, dir: q.dir }; });
await p.click('#start'); await p.keyboard.down('KeyW'); await p.waitForFunction(() => lugo.q.dist > 6, null, { timeout: 10000 }).catch(() => {}); let s = await st(); assert(s.dist > 6, 'pedalling moves the bike'); await p.keyboard.up('KeyW'); await p.keyboard.down('KeyS'); await p.waitForTimeout(1200); await p.keyboard.up('KeyS'); assert((await st()).v < 1, 'brakes');
await p.waitForTimeout(200); assert.match(await p.textContent('#finds'), /Gates 1\/10/, 'starting gate is found');
await p.evaluate(() => { const g = lugo.d.gates.find(g => g.name === 'Porta Miñá'); lugo.go(g.x, g.z); }); await p.keyboard.press('KeyE'); assert((await st()).onWall, 'E climbs'); await p.keyboard.press('KeyE'); assert(!(await st()).onWall, 'E leaves');
await p.keyboard.press('KeyM'); await p.waitForSelector('#map:not([hidden])'); if (process.argv[2]) await p.screenshot({ path: process.argv[2] + '/map.jpg', type: 'jpeg' }); const a = await st(); await p.mouse.click(700, 300); const c = await st(); assert(Math.hypot(a.x - c.x, a.z - c.z) > 50, 'map click moves the rider'); assert(await p.isHidden('#map'));
for (const k of ['KeyV', 'KeyT', 'KeyB', 'KeyR', 'Space', 'KeyH']) await p.keyboard.press(k); await p.waitForTimeout(300); assert.deepEqual(errs, []); console.log('UI PASS'); await b.close();
