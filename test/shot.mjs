// Usage: node test/shot.mjs <outdir> name:x,z,dirDeg,wall(0|1),first(0|1),time ...
import { chromium } from 'playwright-core';
const [out, ...shots] = process.argv.slice(2), url = process.env.URL || 'http://localhost:5199/';
const b = await chromium.launch({ channel: 'chrome', args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] }), p = await b.newPage({ viewport: { width: 1280, height: 720 } });
const said = new Set(); p.on('console', m => ['error', 'warning'].includes(m.type()) && !said.has(m.text()) && said.add(m.text()) && console.log(m.type(), m.text().slice(0, 400))); p.on('pageerror', e => console.log('pageerror', e.message));
const t0 = Date.now(); await p.goto(url + '?fixed'); await p.waitForSelector('body[data-ready]', { timeout: 60000 }); console.log('load ms', Date.now() - t0);
await p.click('#start'); await p.addStyleTag({ content: '#toast,#help{display:none!important}' });
for (const s of shots) { const [n, a] = s.split(':'), [x, z, dir, wall, first, time] = a.split(',').map(Number);
  await p.evaluate(([x, z, dir, wall, first, time]) => { lugo.setTime(time); lugo.q.place(x, z, dir * Math.PI / 180, !!wall); lugo.view(!!first); }, [x, z, dir, wall, first, time]); await p.evaluate(() => new Promise(r => { let n = 0; const f = () => ++n < 4 ? requestAnimationFrame(f) : r(); f(); })); await p.screenshot({ path: `${out}/${n}.jpg`, type: 'jpeg', quality: 80 }); }
console.log(await p.evaluate(() => new Promise(r => { let n = 0; const t = performance.now(); const f = () => ++n < 60 ? requestAnimationFrame(f) : r({ msPerFrame: ((performance.now() - t) / 60).toFixed(1), calls: lugo.r.info.render.calls, tris: lugo.r.info.render.triangles, gpu: lugo.r.getContext().getParameter(lugo.r.getContext().RENDERER), ...lugo.alive.stats }); f(); })));
await b.close();
