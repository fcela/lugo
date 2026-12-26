import * as THREE from 'three';
import { Sky } from 'three/addons/objects/Sky.js';
import { World, collisionMask } from './world.js';
import { buildCity, wet } from './city.js';
import { life } from './life.js';
import { Ride, BikeModel } from './bike.js';
const $ = id => document.getElementById(id), Q = new URLSearchParams(location.search);
const paint = () => new Promise(r => setTimeout(r, 0)), step = async t => { $('stage').textContent = t + '…'; await paint(); };
const r = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
let ratio = Math.min(devicePixelRatio, 1.75); r.setPixelRatio(ratio); r.setSize(innerWidth, innerHeight); r.shadowMap.enabled = true; r.toneMapping = THREE.ACESFilmicToneMapping; $('view').append(r.domElement);
const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(68, innerWidth / innerHeight, .08, 6000);
addEventListener('resize', () => { r.setSize(innerWidth, innerHeight); cam.aspect = innerWidth / innerHeight; cam.updateProjectionMatrix(); });
const sun = new THREE.DirectionalLight('#fff', 3), hemi = new THREE.HemisphereLight('#cfdae2', '#94897a', 1); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); Object.assign(sun.shadow.camera, { left: -75, right: 75, top: 75, bottom: -75, near: 10, far: 500 }); sun.shadow.normalBias = .06; sun.shadow.bias = -.0004; scene.add(sun, sun.target, hemi);
const sky = new Sky(); sky.scale.setScalar(5000); scene.add(sky); scene.fog = new THREE.Fog('#c5d2dc', 120, 1250);
// elevation, azimuth (degrees from north, clockwise), sun, sky light, fog, exposure, window light
const TIMES = [['Late afternoon', 24, 245, '#ffe0b0', 3.6, 1.0, '#cfd3d2', .62, 0], ['Midday', 58, 180, '#fff6e6', 3.6, 1, '#c3d3e0', .44, 0], ['Morning', 16, 105, '#ffd9a8', 3.2, .95, '#d3d5d3', .62, 0], ['Dusk', 3, 292, '#ff9a5c', 1.1, 1.5, '#8d8795', .95, .9], ['Rain', 40, 200, '#dfe6ea', .5, 2.3, '#a9b1b6', .62, .25, 1]];
let time = 0, city, alive, dirSun = new THREE.Vector3(), env; const pm = new THREE.PMREMGenerator(r);
function setTime(i) {
  time = i % TIMES.length; const [name, el, az, c, I, h, fog, ex, lit, rainy = 0] = TIMES[time]; const e = el * Math.PI / 180, a = az * Math.PI / 180; dirSun.set(Math.sin(a) * Math.cos(e), Math.sin(e), -Math.cos(a) * Math.cos(e));
  const u = sky.material.uniforms; u.rayleigh.value = 1.4; u.mieCoefficient.value = .006; u.mieDirectionalG.value = .8; u.sunPosition.value.copy(dirSun);
  u.cloudCoverage && (u.cloudCoverage.value = rainy ? 1 : .4); wet.value = rainy; sky.visible = !rainy; scene.background = rainy ? new THREE.Color(fog) : null; scene.fog.near = rainy ? 30 : 120; scene.fog.far = rainy ? 620 : 1250; alive?.rain(!!rainy); city?.stats.night(lit); sun.color.set(c); sun.intensity = I; hemi.intensity = h; scene.fog.color.set(fog); r.toneMappingExposure = ex; const s2 = new THREE.Scene(); s2.background = scene.background; s2.add(sky); env?.dispose(); env = pm.fromScene(s2, 0, .1, 10000); scene.add(sky); scene.environment = env.texture; scene.environmentIntensity = lit ? .5 : .35;
  if (city) for (const m of Object.values(city.mats)) if (m.userData.lit) m.emissiveIntensity = lit; return name;
}
const keys = {}; let started = false, first = true, look = [0, 0], drag = null, map = false;
const say = (t, ms = 2600) => { const e = $('toast'); e.textContent = t; e.classList.add('on'); clearTimeout(say.t); say.t = setTimeout(() => e.classList.remove('on'), ms); };
let ac; const bell = () => { ac ??= new AudioContext(); for (const [f, d] of [[2093, 0], [2637, .13]]) { const o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime + d; o.frequency.value = f; g.gain.setValueAtTime(.18, t); g.gain.exponentialRampToValueAtTime(.0005, t + .9); o.connect(g).connect(ac.destination); o.start(t); o.stop(t + 1); } };
let roll; const rolling = v => { if (!ac) return; if (!roll) { const b = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(); s.buffer = b; s.loop = true; f.type = 'bandpass'; f.Q.value = .5; g.gain.value = 0; s.connect(f).connect(g).connect(ac.destination); s.start(); roll = { f, g }; } roll.f.frequency.value = 220 + v * 70; roll.g.gain.value = Math.min(.09, v * .008); };
let shower; const hush = v => { if (!ac) return; if (!shower) { const b = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; const s = ac.createBufferSource(), f = ac.createBiquadFilter(); shower = ac.createGain(); s.buffer = b; s.loop = true; f.type = 'highpass'; f.frequency.value = 1400; s.connect(f).connect(shower).connect(ac.destination); s.start(); } shower.gain.value = v * .035; };
const FACT = { 'Monumento ao Bimilenario': 'A bronze eagle on a 15 m granite column, for the city’s 2,000th anniversary', 'Praza de Abastos': 'The covered food market', 'Augusto e Paulo Fabio Máximo': 'The emperor and the founder of Lucus Augusti', 'Familia Pelúdez': 'The family visits the San Froilán festival', 'Catedral de Santa María de Lugo': 'Construction began in 1129', 'Casa do Concello de Lugo': 'Baroque town hall on Praza Maior', 'Praza do Campo': 'Its fountain, with San Vicente Ferrer, dates from 1754', 'Obelisco da UNESCO': 'The Roman wall has been a World Heritage Site since 2000' };

(async () => {
  await step('Map'); const d = await (await fetch('./world.json')).json(), w = new World(d);
  const inner = new Path2D(), P = d.wall.inner; for (let i = 0; i < P.length; i += 2) inner[i ? 'lineTo' : 'moveTo'](P[i], P[i + 1]); inner.closePath(); const hc = document.createElement('canvas').getContext('2d'); w.insideWall = (x, z) => hc.isPointInPath(inner, x, z);
  await step('Collisions'); w.mask = collisionMask(d); city = await buildCity(scene, w, d, step); await step('People'); alive = life(scene, w, d, city);
  const q = new Ride(w), bike = new BikeModel(); scene.add(bike.group); setTime(+Q.get('t') || 0);
  const nearest = (x, z) => { // closest rideable street point
    let b = null, bd = 1e9; for (const o of d.roads) if (!/steps|service|path|track/.test(o.k)) for (let i = 2; i < o.p.length; i += 2) { const ax = o.p[i - 2], az = o.p[i - 1], ex = o.p[i] - ax, ez = o.p[i + 1] - az, L = Math.hypot(ex, ez) || 1; for (let t = 0; t <= L; t += 2) { const px = ax + ex * t / L, pz = az + ez * t / L, D = Math.hypot(px - x, pz - z); if (D < bd && w.surface(px, pz, w.terrain(px, pz)) !== null) { const dir = Math.atan2(ex, ez); q.place(px, pz, dir); if (q.free(dir, .6) !== false) { bd = D; b = [px, pz, dir]; } else { q.place(px, pz, dir + Math.PI); if (q.free(dir + Math.PI, .6) !== false) { bd = D; b = [px, pz, dir + Math.PI]; } } } } } return b; };
  const go = (x, z) => q.place(...nearest(x, z)); go(-152, 268); { const g = d.gates.find(g => g.name === 'Porta de Santiago'); q.dir = Math.atan2(g.x - q.x, g.z - q.z); }
  const found = new Set(JSON.parse(localStorage.getItem('lugo-found') || '[]')), all = [...d.gates.map(g => ({ name: g.name, x: g.x, z: g.z, d: 7, gate: 1 })), ...d.finds];
  const count = () => { $('finds').textContent = `Gates ${d.gates.filter(g => found.has(g.name)).length}/10 · Places ${d.finds.filter(f => found.has(f.name)).length}/${d.finds.length}`; }; count();

  // ---- maps
  const S = 3072, mc = document.createElement('canvas'); mc.width = mc.height = S; const B = d.bounds, k = S / B.size, X = x => (x - B.x0) * k, Z = z => (z - B.z0) * k, c = mc.getContext('2d'); c.fillStyle = '#ece8de'; c.fillRect(0, 0, S, S);
  const poly = (p, col) => { c.beginPath(); for (let i = 0; i < p.length; i += 2) c[i ? 'lineTo' : 'moveTo'](X(p[i]), Z(p[i + 1])); c.closePath(); c.fillStyle = col; c.fill('evenodd'); };
  for (const a of d.areas) if (/grass|wood|pitch/.test(a.k)) poly(a.p, '#cfdcb8'); for (const o of d.roads) { c.beginPath(); for (let i = 0; i < o.p.length; i += 2) c[i ? 'lineTo' : 'moveTo'](X(o.p[i]), Z(o.p[i + 1])); c.lineWidth = Math.max(.6, o.w * k); c.strokeStyle = '#fff'; c.stroke(); } for (const b of d.buildings) poly(b.r[0], b.k === 'c' || b.k === 't' ? '#a5876c' : '#cdc5b8'); for (const p of d.wall.polys) poly(p[0], '#7a5b3c');
  const mini = $('mini').getContext('2d'), bigC = $('big').getContext('2d');
  const drawMini = () => { const s = 192, z = 2.1; mini.setTransform(1, 0, 0, 1, 0, 0); mini.fillStyle = '#ece8de'; mini.fillRect(0, 0, s, s); mini.translate(s / 2, s / 2); mini.rotate(q.dir + Math.PI); mini.scale(z / 3, z / 3); mini.translate(-X(q.x), -Z(q.z)); mini.drawImage(mc, 0, 0); for (const f of all) { mini.fillStyle = found.has(f.name) ? '#3f7d4e' : '#b4372f'; mini.beginPath(); mini.arc(X(f.x), Z(f.z), f.gate ? 6.6 : 5, 0, 7); mini.fill(); } mini.setTransform(1, 0, 0, 1, s / 2, s / 2); mini.fillStyle = '#1c4f8a'; mini.beginPath(); mini.moveTo(0, -9); mini.lineTo(6, 7); mini.lineTo(0, 3); mini.lineTo(-6, 7); mini.fill(); };
  const drawBig = () => { bigC.setTransform(1, 0, 0, 1, 0, 0); bigC.drawImage(mc, 0, 0, 1024, 1024); bigC.scale(1 / 3, 1 / 3); for (const f of all) { bigC.fillStyle = found.has(f.name) ? '#3f7d4e' : '#b4372f'; bigC.beginPath(); bigC.arc(X(f.x), Z(f.z), f.gate ? 18 : 12, 0, 7); bigC.fill(); } bigC.fillStyle = '#1c4f8a'; bigC.beginPath(); bigC.arc(X(q.x), Z(q.z), 24, 0, 7); bigC.fill(); };
  const at = e => { const b = $('big').getBoundingClientRect(); return [(e.clientX - b.left) / b.width * B.size + B.x0, (e.clientY - b.top) / b.height * B.size + B.z0]; };
  const toggle = v => { map = v; $('map').hidden = !v; if (v) drawBig(); };
  $('big').onclick = e => { go(...at(e)); toggle(false); }; $('big').onmousemove = e => { const [x, z] = at(e), f = all.reduce((a, b) => Math.hypot(a.x - x, a.z - z) < Math.hypot(b.x - x, b.z - z) ? a : b); $('hover').textContent = Math.hypot(f.x - x, f.z - z) < 25 ? f.name : w.street(x, z)?.name || 'Click a point to ride from there'; };

  const nearGate = () => d.gates.find(g => Math.hypot(g.x - q.x, g.z - q.z) < 22);
  const climb = () => { if (q.onWall) { go(q.x, q.z); say('Back at street level'); return; } const g = nearGate(); if (!g) return say('Go to a gate, then press E to climb the wall'); const L = d.wall.loop; let bi = 0, bd = 1e9; L.forEach((p, i) => { const D = Math.hypot(p[0] - g.x, p[1] - g.z); if (D < bd) { bd = D; bi = i; } }); const a = L[bi], b = L[(bi + 2) % L.length]; q.place(a[0], a[1], Math.atan2(b[0] - a[0], b[1] - a[1]), true); say('On the wall walk'); };
  addEventListener('keydown', e => { if (!started || e.repeat) return; keys[e.code] = true; if (/Space|Arrow/.test(e.code)) e.preventDefault();
    ({ KeyV: () => { first = !first; look = [0, 0]; }, KeyT: () => say(setTime(time + 1)), KeyB: bell, KeyM: () => toggle(!map), Escape: () => toggle(false), KeyE: climb, KeyR: () => { if (q.onWall) { let s = d.wall.loop.reduce((a, b) => Math.hypot(a[0] - q.x, a[1] - q.z) < Math.hypot(b[0] - q.x, b[1] - q.z) ? a : b); q.place(s[0], s[1], q.dir, true); } else go(q.x, q.z); }, KeyH: () => $('help').hidden = !$('help').hidden })[e.code]?.(); });
  addEventListener('keyup', e => { keys[e.code] = false; }); addEventListener('blur', () => { for (const x in keys) keys[x] = false; });
  r.domElement.onpointerdown = e => { drag = [e.clientX, e.clientY]; }; addEventListener('pointerup', () => { drag = null; }); addEventListener('pointermove', e => { if (!drag) return; look[0] -= (e.clientX - drag[0]) * .004; look[1] = Math.max(-.9, Math.min(.9, look[1] - (e.clientY - drag[1]) * .003)); drag = [e.clientX, e.clientY]; });

  const cp = new THREE.Vector3(), ct = new THREE.Vector3(); let snap = true;
  const camera = dt => {
    if (!drag && Math.abs(q.v) > 1) look = look.map(v => v * Math.exp(-dt * 1.6)); const s = Math.sin(q.dir), co = Math.cos(q.dir), y = q.y + q.hop; $('help').style.opacity = 1;
    if (first) { cam.position.set(q.x - s * .34 + Math.cos(q.dir) * q.lean * .3, y + 1.57, q.z - co * .34 - Math.sin(q.dir) * q.lean * .3); cam.rotation.set(-.1 + Math.atan(q.slope) * .6 + look[1], q.dir + Math.PI + look[0], q.lean * .5, 'YXZ'); snap = true; return; }
    const a = q.dir + Math.PI + look[0], X = Math.sin(a), Zz = Math.cos(a); let D = 1; const eye = y + 1.5 - look[1] * 2; while (D < 4.6) { const px = q.x + X * (D + .3), pz = q.z + Zz * (D + .3); if (w.building(px, pz) || (w.wallSolid(px, pz) && w.wallTop(px, pz) > eye)) break; D += .15; }
    ct.set(q.x + X * D, Math.max(y + 1.1 + D * .22 - look[1] * D * .6, w.terrain(q.x + X * D, q.z + Zz * D) + .4), q.z + Zz * D); snap ? cp.copy(ct) : cp.lerp(ct, 1 - Math.exp(-dt * 9)); snap = false; cam.position.copy(cp); cam.lookAt(q.x + s * .8, y + 1.25, q.z + co * .8);
  };
  let last = performance.now(), hud = 0, slow = 0;
  const frame = now => {
    const dt = Math.min(.05, (now - last) / 1000), raw = now - last; last = now;
    if (started && !map) { const K = keys, i = { go: K.KeyW || K.ArrowUp, brake: K.KeyS || K.ArrowDown, turn: (K.KeyA || K.ArrowLeft ? 1 : 0) - (K.KeyD || K.ArrowRight ? 1 : 0), sprint: K.ShiftLeft || K.ShiftRight, hop: K.Space }; for (let n = 0; n < 2; n++) q.step(dt / 2, i); }
    if (!map) alive.update(dt, q, cam); bike.update(q, first); camera(dt); rolling(Math.abs(q.v)); hush(wet.value); sun.target.position.set(Math.round(q.x + Math.sin(q.dir) * 40), q.y, Math.round(q.z + Math.cos(q.dir) * 40)); sun.position.copy(sun.target.position).addScaledVector(dirSun, 250); sky.position.copy(cam.position);
    if (now - hud > 120) { hud = now; const g = nearGate(); $('speed').textContent = Math.round(Math.abs(q.v) * 3.6); $('street').textContent = q.onWall ? 'Muralla Romana' : w.street(q.x, q.z)?.name || (w.insideWall(q.x, q.z) ? 'Casco histórico' : 'Lugo'); $('prompt').textContent = q.onWall ? 'E: return to the street' : g ? `${g.name} · E: climb the wall` : ''; drawMini(); if (started) for (const f of all) if (!found.has(f.name) && !q.onWall && Math.hypot(f.x - q.x, f.z - q.z) < f.d) { found.add(f.name); localStorage.setItem('lugo-found', JSON.stringify([...found])); count(); const g = d.gates.find(g => g.name === f.name), t = FACT[f.name] || (g?.date ? `Opened in ${g.date}` : ''); say(f.name + (t ? '\n' + t : ''), 4200); } }
    if (started) { slow = raw > 28 ? slow + 1 : Math.max(0, slow - 1); if (slow > 90 && ratio > .8 && !Q.has('fixed')) { ratio = Math.max(.75, ratio * .8); r.setPixelRatio(ratio); slow = 0; } } r.render(scene, cam);
  };
  $('stage').textContent = ''; $('start').hidden = false; $('start').onclick = () => { started = true; $('intro').hidden = true; $('hudbox').hidden = false; ac ??= new AudioContext(); };
  window.lugo = { alive, q, w, d, scene, cam, r, city, setTime, go, nearest, view: f => { first = f; snap = true; }, look: (a, b) => { look = [a, b]; }, Ride, frame }; r.setAnimationLoop(frame); document.body.dataset.ready = '1';
})().catch(e => { console.error(e); $('stage').textContent = 'Could not load the city: ' + e.message; });
