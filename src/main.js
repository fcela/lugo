import { Guide, extra, tips } from './guide.js';
import * as THREE from 'three';
import { Post } from './post.js';
import { loadSurfaces, loadModels, loadSky } from './assets.js';
import { loadOpenSky, SKY_U } from './sky.js';
import { World, collisionMask } from './world.js';
import { buildCity, wet } from './city.js';
import { life } from './life.js';
import { Ride, BikeModel } from './bike.js';
import { Cart, CartModel, Stack, CRATE, signs } from './cart.js';
import { Deliveries, GOODS, MAIN } from './deliveries.js';
import { music } from './music.js';
import { quality, choose, LEVELS, ORDER } from './quality.js';
import { style, setStyle, artSky, applyArtMood, stylizeScene } from './style.js';
const $ = id => document.getElementById(id), Q = new URLSearchParams(location.search);
const paint = () => new Promise(r => setTimeout(r, 0)), STEPS = 10; let done = 0; const step = async t => { $('stage').textContent = t + '…'; $('bar').style.width = Math.min(100, ++done / STEPS * 100) + '%'; await paint(); };
const r = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
const saved = (() => { try { return localStorage.getItem('lugo-quality'); } catch { return null; } })(); choose(Q.get('q') || saved); setStyle(Q.get('style')); document.body.dataset.style = style.id; let ratio; const pixels = () => { ratio = Math.min(devicePixelRatio, quality.scale); r.setPixelRatio(ratio); r.setSize(innerWidth, innerHeight); }; pixels(); r.shadowMap.enabled = true; r.toneMapping = THREE.ACESFilmicToneMapping; $('view').append(r.domElement); const post = new Post(r), fit = () => { post.setSize(innerWidth * ratio, innerHeight * ratio); post.ao1 = post.glow = undefined; post.options(quality); }; fit();
const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(68, innerWidth / innerHeight, .1, 5000);
addEventListener('resize', () => { pixels(); fit(); cam.aspect = innerWidth / innerHeight; cam.updateProjectionMatrix(); });
const sun = new THREE.DirectionalLight('#fff', 3), hemi = new THREE.HemisphereLight('#cfdae2', '#94897a', 1); sun.castShadow = true; sun.shadow.mapSize.setScalar(quality.shadow); Object.assign(sun.shadow.camera, { left: -75, right: 75, top: 75, bottom: -75, near: 10, far: 500 }); sun.shadow.normalBias = .06; sun.shadow.bias = -.0004; scene.add(sun, sun.target, hemi);
// sky, turn (degrees the sky is rotated from the compass direction its sun was aligned to), sun elevation and azimuth from north, sun colour and strength, sky light, sky brightness, fog, exposure, window light
const TIMES = [['Afternoon', 'day', -52, 40, 232, '#ffe2b8', 5.2, 1.25, 1.3, '#c9d3db', .82, 0], ['Midday', 'day', 0, 48, 180, '#fff3e2', 4.4, 1.7, 1.2, '#bccbd8', .74, 0], ['Morning', 'late', 140, 26, 105, '#ffd6a6', 4.2, 2.2, 1.1, '#cfd1cd', .8, 0], ['Dusk', 'dusk', 0, 5, 292, '#ff9a5c', 1.3, .42, .8, '#8f8794', .95, 1.1], ['Rain', 'rain', 0, 38, 200, '#dfe6ea', .45, .75, .9, '#a4acb1', .8, .3, 1]];
scene.fog = new THREE.Fog('#c5d2dc', 90, 1500); const skies = {}; let time = 0, city, alive, leaves = null, dirSun = new THREE.Vector3(); hemi.color.set('#fff0dc'); hemi.groundColor.set('#cdb795');
function setTime(i) {
  time = i % TIMES.length; const [name, k, turn, el, az, c, I, env, bg, fog, ex, lit, rainy = 0] = TIMES[time], e = el * Math.PI / 180, a = az * Math.PI / 180; dirSun.set(Math.sin(a) * Math.cos(e), Math.sin(e), -Math.cos(a) * Math.cos(e));
  if (style.id === 'art') { const am = applyArtMood(time, post); scene.background = artSky(time); scene.backgroundIntensity = 1; scene.environmentIntensity = env * .35; hemi.intensity = am.hemi; scene.fog.near = am.near; scene.fog.far = Math.min(am.far, quality.far); scene.fog.color.set(am.fog); r.toneMappingExposure = am.ex; post.mOut.uniforms.warm.value = am.warm; post.mOut.uniforms.sat.value = am.sat; } else { scene.background = skies[k].bg; scene.backgroundIntensity = bg; scene.environmentIntensity = env; hemi.intensity = lit ? .12 : .75; scene.fog.near = rainy ? 30 : 90; scene.fog.far = Math.min(rainy ? 620 : 1500, quality.far); scene.fog.color.set(fog); r.toneMappingExposure = ex; post.mOut.uniforms.warm.value = rainy ? 0 : 1; post.mOut.uniforms.sat.value = 1.12; }
  scene.environment = skies[k].env; scene.backgroundRotation.y = scene.environmentRotation.y = turn * Math.PI / 180; wet.value = rainy; cam.far = quality.id === 'best' ? 5000 : scene.fog.far + 20; cam.updateProjectionMatrix(); alive?.rain(!!rainy); alive?.lights(lit > 0); city?.stats.night(lit); if (leaves) { leaves.visible = style.id === 'art' && !rainy; leaves.material.color.set(time === 3 ? '#c99aa0' : '#ffffff'); } sun.color.set(c); sun.intensity = I;
  if (city) for (const m of Object.values(city.mats)) if (m.userData.lit) m.emissiveIntensity = lit; return name;
}
function applyStyle(id) { // the game always starts in the photorealistic style
  setStyle(id); document.body.dataset.style = style.id;
  city?.setArt?.(style.id === 'art'); setTime(time); for (const b of document.querySelectorAll('#style button')) b.setAttribute('aria-pressed', b.value === style.id); $('stylebtn').textContent = `Style: ${style.id === 'art' ? 'Artistic' : 'Photo'}`; return `Style: ${style.id === 'art' ? 'Artistic' : 'Photo'}`;
}
function setBlocks(on) { // buildings without photographs as marked blocks
  city.setDraft(on); city.lod.update({ x: 1e6, y: 0, z: 1e6 }); city.lod.update(cam.position); r.shadowMap.needsUpdate = true;
  for (const b of document.querySelectorAll('#draft button')) b.setAttribute('aria-pressed', (b.value === 'blocks') === on); $('draftbtn').textContent = `Unfinished: ${on ? 'Blocks' : 'Estimated'}`; const n = v => v.toLocaleString('en'), D = city.draft;
  return on ? `Unfinished buildings as blocks\n${n(D.list.length)} of ${n(D.total)} buildings are not based on a photograph yet` : 'Unfinished buildings: estimated look';
}
function setMusic(on) { music.set(on); $('musicbtn').textContent = `Music: ${on ? 'On' : 'Off'}`; return `Music: ${on ? 'on' : 'off'}`; }
function setQuality(id, keep = true) {
  choose(id); if (keep) try { localStorage.setItem('lugo-quality', quality.id); } catch {}
  pixels(); fit(); if (sun.shadow.mapSize.x !== quality.shadow) { sun.shadow.mapSize.setScalar(quality.shadow); sun.shadow.map?.dispose(); sun.shadow.map = null; }
  SKY_U.uSkyOn.value = quality.id === 'fast' ? 0 : 1; setTime(time); r.shadowMap.needsUpdate = true; if (city) { city.lod.update({ x: 1e6, y: 0, z: 1e6 }); city.lod.update(cam.position); } for (const b of document.querySelectorAll('#quality button')) b.setAttribute('aria-pressed', b.value === quality.id); return `Graphics: ${quality.name}`;
}
const keys = {}; let started = false, first = true, look = [0, 0], drag = null, map = false;
const say = (t, ms = 2600) => { const e = $('toast'); e.textContent = t; e.classList.add('on'); clearTimeout(say.t); say.t = setTimeout(() => e.classList.remove('on'), ms); };
let ac; const bell = () => { ac ??= new AudioContext(); for (const [f, d] of [[2093, 0], [2637, .13]]) { const o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime + d; o.frequency.value = f; g.gain.setValueAtTime(.18, t); g.gain.exponentialRampToValueAtTime(.0005, t + .9); o.connect(g).connect(ac.destination); o.start(t); o.stop(t + 1); } };
let roll; const rolling = v => { if (!ac) return; if (!roll) { const b = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(); s.buffer = b; s.loop = true; f.type = 'bandpass'; f.Q.value = .5; g.gain.value = 0; s.connect(f).connect(g).connect(ac.destination); s.start(); roll = { f, g }; } roll.f.frequency.value = 220 + v * 70; roll.g.gain.value = Math.min(.09, v * .008); };
let shower; const hush = v => { if (!ac) return; if (!shower) { const b = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; const s = ac.createBufferSource(), f = ac.createBiquadFilter(); shower = ac.createGain(); s.buffer = b; s.loop = true; f.type = 'highpass'; f.frequency.value = 1400; s.connect(f).connect(shower).connect(ac.destination); s.start(); } shower.gain.value = v * .035; };
const stopTips = tips();

SKY_U.uSkyOn.value = quality.id === 'fast' ? 0 : 1;
(async () => {
  const ready = Promise.all([loadOpenSky(), loadSurfaces(), loadModels(), ...['late', 'day', 'dusk', 'rain'].map(async k => { skies[k] = await loadSky(k); })]);
  await step('Map'); const d = await (await fetch('./world.json')).json(), w = new World(d);
  const inner = new Path2D(), P = d.wall.inner; for (let i = 0; i < P.length; i += 2) inner[i ? 'lineTo' : 'moveTo'](P[i], P[i + 1]); inner.closePath(); const hc = document.createElement('canvas').getContext('2d'); w.insideWall = (x, z) => hc.isPointInPath(inner, x, z);
  await step('Materials and people'); await ready; await step('Collisions'); w.mask = collisionMask(d); city = await buildCity(scene, w, d, step); await step('People'); alive = life(scene, w, d, city);
  let snap = true; const ride = new Ride(w), push = new Cart(w), bike = new BikeModel(), cart = new CartModel(); let q = push, walking = false; scene.add(bike.group, cart.group); const rack = new Stack(bike.group, [[0, .755, -.68, .02], [0, .755 + CRATE[1], -.68, -.03]]); setTime(+Q.get('t') || 0);
  const nearest = (x, z) => { // closest rideable street point
    let b = null, bd = 1e9; for (const o of d.roads) if (!/steps|service|path|track/.test(o.k)) for (let i = 2; i < o.p.length; i += 2) { const ax = o.p[i - 2], az = o.p[i - 1], ex = o.p[i] - ax, ez = o.p[i + 1] - az, L = Math.hypot(ex, ez) || 1; for (let t = 0; t <= L; t += 2) { const px = ax + ex * t / L, pz = az + ez * t / L, D = Math.hypot(px - x, pz - z); if (D < bd && w.surface(px, pz, w.terrain(px, pz)) !== null) { const dir = Math.atan2(ex, ez); q.place(px, pz, dir); if (q.free(dir, .6) !== false) { bd = D; b = [px, pz, dir]; } else { q.place(px, pz, dir + Math.PI); if (q.free(dir + Math.PI, .6) !== false) { bd = D; b = [px, pz, dir + Math.PI]; } } } } } return b; };
  const go = (x, z) => q.place(...nearest(x, z));
  // Deliveries: the market is the depot. Stops use the truck's clearance, so both vehicles can reach them.
  const stop = (x, z) => { const [a, b, dir] = nearest(x, z); return { x: a, z: b, dir }; }, run = new Deliveries({ depot: { name: 'Praza de Abastos', ...stop(-57, -84) }, stops: d.restaurants.filter(r => MAIN.includes(r.name)).map(r => ({ name: r.name, ...stop(r.x, r.z) })) }), boards = signs(scene, w, run);
  const vehicle = walk => { const o = q; walking = walk; q = walk ? push : ride; if (o !== q) { q.place(o.x, o.z, o.dir, o.onWall); if (q.free(q.dir, .3) === false) go(o.x, o.z); } bike.group.visible = !walk; cart.group.visible = walk; const back = run.carry(walk ? 5 : 2); snap = true; $('help').classList.toggle('walk', walk); orders(); return back; };
  const orders = () => { $('orders').innerHTML = ''; const row = (t, k) => { const e = document.createElement('div'); e.textContent = t; if (k) e.className = k; $('orders').append(e); }; row(`Deliveries · ${run.crates} crates, ${run.completed} orders`, 'top'); for (const o of run.orders) { const n = {}; for (const c of o.wants.slice(o.got)) n[c] = (n[c] || 0) + 1; row(o.stop.name, run.loaded(o) ? 'name on' : 'name'); row(Object.entries(n).map(([c, i]) => `${GOODS[c]} ×${i}`).join(', ') + (run.loaded(o) ? ` · ${run.loaded(o)} on board` : '')); } row(`On board ${run.load.length}/${run.capacity}`, 'top'); };
  const crates = n => n + (n === 1 ? ' crate' : ' crates'); run.on(e => { if (e.type === 'load') say(`${crates(e.count)} loaded`); if (e.type === 'deliver') say(`${crates(e.count)} for ${e.order.stop.name}`); if (e.type === 'complete') say(`${e.order.stop.name}\nOrder complete`, 3200); });
  const handle = () => { if (q.onWall) return; if (Math.abs(q.v) > 2.5) return say('Slow down first'); if (!run.act(q.x, q.z)) { const n = run.near(q.x, q.z); say(!n ? 'Load at the market, unload at a restaurant' : n.depot ? (run.load.length ? 'Deliver these crates first' : 'Nothing to load') : 'Nothing on board for ' + n.stop.name); } orders(); };
  // ?at=x,z,tx,tz starts at (x, z) facing (tx, tz), in metres on the map; otherwise at the market
  const spot = Q.get('at')?.split(',').map(Number), clear = (x, z) => [[0, 0], [.6, 0], [-.6, 0], [0, .6], [0, -.6]].every(([a, b]) => w.surface(x + a, z + b, w.terrain(x + a, z + b)) !== null);
  const near = (x, z) => { for (let r = 0; r <= 4; r += .5) for (let i = 0; i < (r ? 16 : 1); i++) { const a = i * Math.PI / 8, X = x + Math.sin(a) * r, Z = z + Math.cos(a) * r; if (clear(X, Z)) return [X, Z]; } }; // a bench or a wall may stand on the spot
  const toStart = () => { const p = run.depot, s = spot?.length === 4 && spot.every(Number.isFinite) && near(spot[0], spot[1]); if (s) q.place(...s, Math.atan2(spot[2] - s[0], spot[3] - s[1])); else q.place(p.x, p.z, p.dir); };
  q = ride; toStart(); // the start screen shows the market // on the Ronda, with the wall on the left
  const found = new Set(JSON.parse(localStorage.getItem('lugo-found') || '[]')), all = [...d.gates.map(g => ({ name: g.name, x: g.x, z: g.z, d: 7, gate: 1 })), ...d.finds, ...extra], guide = new Guide(all, found, (x, z) => { go(x, z); });
  const count = () => { $('finds').textContent = `Gates ${d.gates.filter(g => found.has(g.name)).length}/10 · Places ${all.filter(f => !f.gate && found.has(f.name)).length}/${all.length - d.gates.length}`; }; count();

  // ---- maps
  const S = 2560, mc = document.createElement('canvas'); mc.width = mc.height = S; const B = d.bounds, k = S / B.size, X = x => (x - B.x0) * k, Z = z => (z - B.z0) * k, c = mc.getContext('2d'); c.fillStyle = '#ece8de'; c.fillRect(0, 0, S, S);
  const poly = (p, col) => { c.beginPath(); for (let i = 0; i < p.length; i += 2) c[i ? 'lineTo' : 'moveTo'](X(p[i]), Z(p[i + 1])); c.closePath(); c.fillStyle = col; c.fill('evenodd'); };
  for (const a of d.areas) if (/grass|wood|pitch|court/.test(a.k)) poly(a.p, '#cfdcb8'); for (const a of d.areas) if (a.k === 'pave' || a.k === 'earth') poly(a.p, a.k === 'pave' ? '#f3ddc4' : '#efe6cf'); /* streets: main roads yellow, shared and pedestrian streets pink, paths thin and grey */ { const CLASS = [[/footway|path|steps|cycleway|track/, '#d8d2c6', .9], [/service/, '#f7f5ef', 1], [/residential|unclassified/, '#ffffff', 1], [/pedestrian|living/, '#f3cfb4', 1], [/tertiary/, '#fdf3c0', 1.1], [/secondary|primary|trunk/, '#f7d98a', 1.25]]; for (const [m, col, f] of CLASS) for (const pass of [0, 1]) { if (!pass && !/^#f/.test(col)) continue; for (const o of d.roads) if (m.test(o.k)) { c.beginPath(); for (let i = 0; i < o.p.length; i += 2) c[i ? 'lineTo' : 'moveTo'](X(o.p[i]), Z(o.p[i + 1])); const W = Math.max(.6, o.w * k * f); c.lineWidth = pass ? W : W + 1.6; c.strokeStyle = pass ? col : '#b9b1a2'; c.stroke(); } } } for (const b of d.buildings) poly(b.r[0], b.k === 'c' || b.k === 't' ? '#a5876c' : '#cdc5b8'); for (const p of d.wall.polys) poly(p[0], '#7a5b3c');
  const pins = (c, r) => { for (const p of [run.depot, ...run.orders.map(o => o.stop)]) { c.fillStyle = p === run.depot ? '#d9922e' : '#f2c14e'; c.strokeStyle = '#3a2a12'; c.lineWidth = r / 4; c.beginPath(); c.rect(X(p.x) - r, Z(p.z) - r, r * 2, r * 2); c.fill(); c.stroke(); } };
  const mini = $('mini').getContext('2d'), bigC = $('big').getContext('2d');
  const drawMini = () => { const s = 192, z = 2.1; mini.setTransform(1, 0, 0, 1, 0, 0); mini.fillStyle = '#ece8de'; mini.fillRect(0, 0, s, s); mini.translate(s / 2, s / 2); mini.rotate(q.dir + Math.PI); mini.scale(z / 3, z / 3); mini.translate(-X(q.x), -Z(q.z)); mini.drawImage(mc, 0, 0); for (const f of all) { mini.fillStyle = found.has(f.name) ? '#3f7d4e' : '#b4372f'; mini.beginPath(); mini.arc(X(f.x), Z(f.z), f.gate ? 6.6 : 5, 0, 7); mini.fill(); } pins(mini, 9); mini.setTransform(1, 0, 0, 1, s / 2, s / 2); mini.fillStyle = '#1c4f8a'; mini.beginPath(); mini.moveTo(0, -9); mini.lineTo(6, 7); mini.lineTo(0, 3); mini.lineTo(-6, 7); mini.fill(); };
  // Street names along their longest straight piece, longest streets first, skipping any that would overlap another.
  const labels = c => { const L = new Map(); for (const o of d.roads) if (o.n && !/steps|service/.test(o.k)) for (let i = 2; i < o.p.length; i += 2) { let j = i; const a = Math.atan2(o.p[i + 1] - o.p[i - 1], o.p[i] - o.p[i - 2]); while (j + 2 < o.p.length) { const b = Math.atan2(o.p[j + 3] - o.p[j + 1], o.p[j + 2] - o.p[j]); if (Math.abs(Math.atan2(Math.sin(b - a), Math.cos(b - a))) > .25) break; j += 2; } const l = Math.hypot(o.p[j] - o.p[i - 2], o.p[j + 1] - o.p[i - 1]); if (l > (L.get(o.n)?.l || 0)) L.set(o.n, { l, x: (o.p[j] + o.p[i - 2]) / 2, z: (o.p[j + 1] + o.p[i - 1]) / 2, a: Math.atan2(o.p[j + 1] - o.p[i - 1], o.p[j] - o.p[i - 2]) }); }
    const used = []; c.font = '600 21px system-ui, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineJoin = 'round'; for (const [n, s] of [...L].sort((a, b) => b[1].l - a[1].l)) { const t = n.replace(/^Avenida (de |da |do )?/, 'Av. ').replace(/^Rúa (de |da |do |dos |das )?/, ''), W = c.measureText(t).width; let a = s.a; if (Math.cos(a) < 0) a += Math.PI; const pts = []; for (let u = -W / 2; u <= W / 2; u += 12) pts.push([X(s.x) + Math.cos(a) * u, Z(s.z) + Math.sin(a) * u]); if (pts.some(p => used.some(q => Math.abs(p[0] - q[0]) < 22 && Math.abs(p[1] - q[1]) < 22))) continue; used.push(...pts); c.save(); c.translate(X(s.x), Z(s.z)); c.rotate(a); c.strokeStyle = '#fffc'; c.lineWidth = 6; c.strokeText(t, 0, 0); c.fillStyle = '#2b2a27'; c.fillText(t, 0, 0); c.restore(); } };
  const drawBig = () => { bigC.setTransform(1, 0, 0, 1, 0, 0); bigC.drawImage(mc, 0, 0, 2048, 2048); bigC.scale(2 / 3, 2 / 3); labels(bigC); for (const f of all) { bigC.fillStyle = found.has(f.name) ? '#3f7d4e' : '#b4372f'; bigC.beginPath(); bigC.arc(X(f.x), Z(f.z), f.gate ? 18 : 12, 0, 7); bigC.fill(); } pins(bigC, 20); bigC.fillStyle = '#1c4f8a'; bigC.beginPath(); bigC.arc(X(q.x), Z(q.z), 24, 0, 7); bigC.fill(); };
  const at = e => { const b = $('big').getBoundingClientRect(); return [(e.clientX - b.left) / b.width * B.size + B.x0, (e.clientY - b.top) / b.height * B.size + B.z0]; };
  const toggle = v => { map = v; $('map').hidden = !v; if (v) drawBig(); };
  $('big').onclick = e => { go(...at(e)); toggle(false); }; $('big').onmousemove = e => { const [x, z] = at(e), f = all.reduce((a, b) => Math.hypot(a.x - x, a.z - z) < Math.hypot(b.x - x, b.z - z) ? a : b); $('hover').textContent = Math.hypot(f.x - x, f.z - z) < 25 ? f.name : w.square(x, z) || w.street(x, z)?.name || 'Click a point to ride from there'; };

  // Street, nearest cross street and part of town.
  let asked = 0, px0 = 0, pz0 = 0; const place = now => { const jump = Math.hypot(q.x - px0, q.z - pz0) > 30; px0 = q.x; pz0 = q.z; const st = w.square(q.x, q.z) || w.street(q.x, q.z)?.name, area = q.onWall ? 'on the Roman wall' : w.insideWall(q.x, q.z) ? 'Casco histórico' : 'Lugo'; $('street').textContent = q.onWall ? 'Muralla Romana' : st || area; if (now - asked < 500 && !jump) return; asked = now; const b = w.street(q.x, q.z, 45, st)?.name || ''; $('cross').textContent = (b ? (q.onWall ? 'above ' : 'near ') + b + ' · ' : '') + area; };
  // People close to the bike sometimes say something, more often after the bell.
  const LINES = ['Bos días!', 'Vai con xeito!', 'Cara á muralla, sempre recto.', 'Que boa tarde queda.', 'Hoxe hai polbo na praza.', 'Parece que vai chover.', 'Bonita bicicleta!', 'Xa deches a volta á muralla?', 'Ola!'], BELL = ['Pasa, pasa!', 'Xa che oín!', 'Perdoa!', 'Ai, que susto!']; let talk = 0, who = null; const sv = new THREE.Vector3();
  const chat = (now, rung) => { if (now > talk + (rung ? 0 : 9000) || rung) { const n = alive.people.filter(p => p.x < 1e5 && Math.hypot(p.x - q.x, p.z - q.z) < (rung ? 9 : 5.5) && (p.x - q.x) * Math.sin(q.dir) + (p.z - q.z) * Math.cos(q.dir) > 1.5)[0]; if (n) { who = n; talk = now; const l = rung ? BELL : LINES, here = !rung && Math.random() < .6 && guide.line(q.x, q.z); $('say').textContent = here || l[Math.random() * l.length | 0]; } } const on = who && now - talk < 2600 && who.x < 1e5; if (on) { sv.set(who.x, (who.e.wall ? w.wallTop(who.x, who.z) : w.terrain(who.x, who.z)) + 1.95, who.z).project(cam); $('say').style.transform = `translate(${(sv.x * .5 + .5) * innerWidth}px,${(-sv.y * .5 + .5) * innerHeight}px) translate(-50%,-100%)`; } $('say').hidden = !on || sv.z > 1; };
  const nearGate = () => d.gates.find(g => Math.hypot(g.x - q.x, g.z - q.z) < 22);
  const climb = () => { if (walking) return say('The hand truck stays at street level\nPress C for the bike'); if (q.onWall) { go(q.x, q.z); say('Back at street level'); return; } const g = nearGate(); if (!g) return say('Go to a gate, then press E to climb the wall'); const L = d.wall.loop; let bi = 0, bd = 1e9; L.forEach((p, i) => { const D = Math.hypot(p[0] - g.x, p[1] - g.z); if (D < bd) { bd = D; bi = i; } }); const a = L[bi], b = L[(bi + 2) % L.length]; q.place(a[0], a[1], Math.atan2(b[0] - a[0], b[1] - a[1]), true); say('On the wall walk'); };
  const spawnBellNotes = () => {
    if (style.id !== 'art') return;
    const baseY = innerHeight * (first ? .64 : .37), baseX = innerWidth * .5, syms = ['♪', '♫', '♩', '♪'];
    syms.forEach((sym, i) => {
      const el = document.createElement('span'); el.className = 'bell-note'; el.textContent = sym;
      el.style.left = `${baseX + (i - 1.5) * 32 + (Math.random() - .5) * 14}px`;
      el.style.top = `${baseY + (Math.random() - .5) * 12}px`;
      el.style.setProperty('--dx', `${(i - 1.5) * 24 + (Math.random() - .5) * 18}px`);
      el.style.setProperty('--rot', `${(Math.random() - .5) * 40}deg`);
      el.style.animationDelay = `${i * 80}ms`;
      el.onanimationend = () => el.remove();
      $('hudbox').append(el);
    });
  };
  // Drifting pastel autumn leaves (strictly visible in Artistic mode when not raining).
  const leafCount = 96, leafGeo = new THREE.ShapeGeometry(new THREE.Shape().moveTo(0, -.11).quadraticCurveTo(.095, -.02, 0, .11).quadraticCurveTo(-.095, -.02, 0, -.11), 5);
  leaves = new THREE.InstancedMesh(leafGeo, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }), leafCount);
  leaves.frustumCulled = false; leaves.visible = false;
  const leafData = [], leafObj = new THREE.Object3D(), LEAF_COLS = ['#f4bf5e', '#ef906d', '#e77d72', '#f7dc84', '#dba163', '#a7c27d'];
  for (let i = 0; i < leafCount; i++) {
    leafData.push({ x: (Math.random() - .5) * 34, y: Math.random() * 11, z: (Math.random() - .5) * 34, vy: .38 + Math.random() * .42, ph: Math.random() * 6.28, s: .85 + Math.random() * .8 });
    leaves.setColorAt(i, new THREE.Color(LEAF_COLS[i % LEAF_COLS.length]));
  }
  leaves.instanceColor.needsUpdate = true; scene.add(leaves);
  const updateLeaves = (dt, t) => {
    if (!leaves.visible) return;
    const cx = cam.position.x, cy = cam.position.y, cz = cam.position.z;
    for (let i = 0; i < leafCount; i++) {
      const L = leafData[i]; L.y -= L.vy * dt; if (L.y < 0) L.y += 11;
      const wx = ((L.x - cx + Math.sin(t * .7 + L.ph) * .9) % 34 + 51) % 34 - 17 + cx;
      const wz = ((L.z - cz + Math.cos(t * .55 + L.ph) * .9) % 34 + 51) % 34 - 17 + cz;
      const wy = cy - 3.5 + L.y, d2 = (wx - cx) ** 2 + (wy - cy) ** 2 + (wz - cz) ** 2;
      leafObj.position.set(wx, wy, wz);
      leafObj.rotation.set(Math.sin(t * 1.4 + L.ph) * .65, t * .75 + L.ph * 1.7, Math.sin(t * 2.0 + L.ph) * .6);
      leafObj.scale.setScalar(d2 < 3.2 ? 0 : L.s); leafObj.updateMatrix(); leaves.setMatrixAt(i, leafObj.matrix);
    }
    leaves.instanceMatrix.needsUpdate = true;
  };
  addEventListener('keydown', e => { if (!started || e.repeat) return; if (guide.open) { if (/KeyI|Escape/.test(e.code)) guide.toggle(false); return; } keys[e.code] = true; if (/Space|Arrow/.test(e.code)) e.preventDefault();
    ({ KeyV: () => { first = !first; look = [0, 0]; }, KeyT: () => say(setTime(time + 1)), KeyG: () => say(setQuality(ORDER[(ORDER.indexOf(quality.id) + 1) % ORDER.length])), KeyP: () => say(applyStyle(style.id === 'art' ? 'photo' : 'art')), KeyX: () => say(setBlocks(!city.draft.on), 4200), KeyN: () => say(setMusic(!music.on)), KeyB: () => { bell(); spawnBellNotes(); chat(performance.now(), true); }, KeyM: () => toggle(!map), KeyI: () => { toggle(false); for (const x in keys) keys[x] = false; guide.toggle(true); }, Escape: () => toggle(false), KeyE: climb, KeyF: handle, KeyC: () => { if (q.onWall) return say('Leave the wall first'); if (Math.abs(q.v) > 4) return say('Slow down first'); const back = vehicle(!walking); say((walking ? 'Hand truck' : 'Bike') + (back ? `\n${crates(back)} returned to the market` : '')); }, KeyR: () => { if (q.onWall) { let s = d.wall.loop.reduce((a, b) => Math.hypot(a[0] - q.x, a[1] - q.z) < Math.hypot(b[0] - q.x, b[1] - q.z) ? a : b); q.place(s[0], s[1], q.dir, true); } else go(q.x, q.z); }, KeyH: () => $('help').hidden = !$('help').hidden })[e.code]?.(); });
  addEventListener('keyup', e => { keys[e.code] = false; }); addEventListener('blur', () => { for (const x in keys) keys[x] = false; });
  r.domElement.onpointerdown = e => { drag = [e.clientX, e.clientY]; }; addEventListener('pointerup', () => { drag = null; }); addEventListener('pointermove', e => { if (!drag) return; look[0] -= (e.clientX - drag[0]) * .004; look[1] = Math.max(-.9, Math.min(.9, look[1] - (e.clientY - drag[1]) * .003)); drag = [e.clientX, e.clientY]; });

  scene.updateMatrixWorld(true); scene.matrixWorldAutoUpdate = false; r.shadowMap.autoUpdate = false; let tick = 0; const moving = [bike.group, cart.group, sun, sun.target]; // everything else stays where it was built
  const cp = new THREE.Vector3(), ct = new THREE.Vector3();
  const camera = dt => {
    if (!drag && Math.abs(q.v) > 1) look = look.map(v => v * Math.exp(-dt * 1.6)); const s = Math.sin(q.dir), co = Math.cos(q.dir), y = q.y + q.hop; $('help').style.opacity = 1;
    if (first && walking) { cam.position.set(q.x - s * .06, y + 1.66 + Math.abs(Math.sin(q.dist / 1.42 * Math.PI * 2)) * .012, q.z - co * .06); cam.rotation.set(-.4 + Math.atan(q.slope) * .6 + look[1], q.dir + Math.PI + look[0], 0, 'YXZ'); snap = true; return; }
    if (first) { cam.position.set(q.x - s * .27 + Math.cos(q.dir) * q.lean * .3, y + 1.57, q.z - co * .27 - Math.sin(q.dir) * q.lean * .3); cam.rotation.set(-.13 + Math.atan(q.slope) * .6 + look[1], q.dir + Math.PI + look[0], q.lean * .5, 'YXZ'); snap = true; return; }
    const a = q.dir + Math.PI + look[0], X = Math.sin(a), Zz = Math.cos(a); let D = 1; const far = walking ? 4.9 : 4.6, eye = y + 1.5 - look[1] * 2; while (D < far) { const px = q.x + X * (D + .3), pz = q.z + Zz * (D + .3); if (w.building(px, pz) || (w.wallSolid(px, pz) && w.wallTop(px, pz) > eye)) break; D += .15; }
    ct.set(q.x + X * D, Math.max(y + 1.1 + D * .22 - look[1] * D * .6, w.terrain(q.x + X * D, q.z + Zz * D) + .4), q.z + Zz * D); snap ? cp.copy(ct) : cp.lerp(ct, 1 - Math.exp(-dt * 9)); snap = false; cam.position.copy(cp); cam.lookAt(q.x + s * .8, y + 1.25, q.z + co * .8);
  };
  let last = performance.now(), hud = 0, slow = 0, told = false, lastFrame = last; // time spent under 25 frames a second
  const frame = now => {
    const dt = Math.min(.05, (now - last) / 1000); last = now;
    if (started && !map) { const K = keys, i = { go: K.KeyW || K.ArrowUp, brake: K.KeyS || K.ArrowDown, turn: (K.KeyA || K.ArrowLeft ? 1 : 0) - (K.KeyD || K.ArrowRight ? 1 : 0), sprint: K.ShiftLeft || K.ShiftRight, hop: K.Space }; for (let n = 0; n < 2; n++) q.step(dt / 2, i); }
    if (!map) alive.update(dt, q, cam); if (walking) { push.load = run.load.length; cart.update(q, first, run.load); } else { bike.update(q, first); rack.show(run.load); } camera(dt); updateLeaves(dt, now * .001); rolling(Math.abs(q.v) * (walking ? 2.2 : 1)); hush(wet.value); sun.target.position.set(Math.round(q.x + Math.sin(q.dir) * 40), q.y, Math.round(q.z + Math.cos(q.dir) * 40)); sun.position.copy(sun.target.position).addScaledVector(dirSun, 250);
    city.stats.furniture.update(now); if (started) { chat(now); if (!told && quality.id !== 'fast' && !document.hidden && !map) { slow = now - lastFrame > 40 && now - lastFrame < 1000 ? slow + (now - lastFrame) : Math.max(0, slow - 60); if (slow > 5000) { told = true; say('Running slowly?\nPress G for faster graphics', 6000); } } } lastFrame = now;
    if (now - hud > 120) { hud = now; const g = nearGate(); $('speed').textContent = Math.round(Math.abs(q.v) * 3.6); place(now); $('prompt').textContent = q.onWall ? 'E: return to the street' : g && !walking ? `${g.name} · E: climb the wall` : ''; { const n = !q.onWall && run.near(q.x, q.z); if (n?.depot && run.load.length < run.capacity && run.orders.some(o => run.waiting(o) > 0)) $('prompt').textContent = 'F: load crates'; else if (n?.order && run.loaded(n.order)) $('prompt').textContent = `F: deliver to ${n.stop.name}`; const t = run.target(q.x, q.z), dx = t.x - q.x, dz = t.z - q.z, m = Math.hypot(dx, dz); $('goal').textContent = `${t.name} · ${m < 1000 ? Math.round(m / 5) * 5 + ' m' : (m / 1000).toFixed(1) + ' km'}`; $('arrow').style.transform = `rotate(${q.dir - Math.atan2(dx, dz)}rad)`; boards.update(!q.onWall); } drawMini(); if (started) for (const f of all) if (!found.has(f.name) && !q.onWall && Math.hypot(f.x - q.x, f.z - q.z) < f.d) { found.add(f.name); localStorage.setItem('lugo-found', JSON.stringify([...found])); count(); say(f.name, 3200); } if (started) guide.update(now, q, w.street(q.x, q.z)?.name === w.square(q.x, q.z) ? '' : w.square(q.x, q.z) || w.street(q.x, q.z)?.name); }
    city.lod.update(cam.position); for (const o of moving) o.updateMatrixWorld(true); r.shadowMap.needsUpdate = tick++ % quality.every === 0; post.render(scene, cam);
  };
  await step('Light'); stylizeScene(scene); applyStyle(style.id); camera(0); city.lod.cam = cam; city.lod.update(cam.position); r.setRenderTarget(post.main); await r.compileAsync(scene, cam); r.setRenderTarget(null); frame(performance.now()); // the first frame is drawn before the button appears
  $('load').hidden = true;$('stage').textContent = ''; $('choose').hidden = false; $('start').focus(); const begin = walk => { vehicle(walk); toStart(); snap = true; started = true; $('intro').hidden = true; $('hudbox').hidden = false; ac ??= new AudioContext(); music.start(ac).catch(console.warn); }; $('start').onclick = () => begin(false); $('startcart').onclick = () => begin(true); vehicle(false);
  for (const id of ORDER) { const b = document.createElement('button'); b.type = 'button'; b.value = id; b.textContent = LEVELS[id].name; b.onclick = () => setQuality(id); b.setAttribute('aria-pressed', id === quality.id); $('quality').append(b); }
  for (const [id, name] of [['photo', 'Photorealistic'], ['art', 'Artistic']]) { const b = document.createElement('button'); b.type = 'button'; b.value = id; b.textContent = name; b.onclick = () => applyStyle(id); b.setAttribute('aria-pressed', id === style.id); $('style').append(b); }
  $('stylebtn').onclick = () => applyStyle(style.id === 'art' ? 'photo' : 'art');
  for (const [id, name] of [['estimated', 'Estimated look'], ['blocks', 'Marked blocks']]) { const b = document.createElement('button'); b.type = 'button'; b.value = id; b.textContent = name; b.onclick = () => setBlocks(id === 'blocks'); $('draft').append(b); }
  $('draftbtn').onclick = () => say(setBlocks(!city.draft.on), 4200); $('guidebtn').onclick = () => { for (const x in keys) keys[x] = false; guide.toggle(true); }; $('musicbtn').onclick = () => setMusic(!music.on); music.init(); setMusic(music.on); setBlocks(new URLSearchParams(location.search).has('blocks')); document.addEventListener('visibilitychange', () => { if (ac) document.hidden ? ac.suspend() : ac.resume(); }); for (const e of ['pointerdown', 'keydown']) addEventListener(e, () => { if (ac?.state === 'suspended' && !document.hidden) ac.resume(); }); // browsers may hold sound back until the player does something
  window.lugo = { music, setBlocks, setMusic, above: (x, y, z) => new THREE.Raycaster(new THREE.Vector3(x, y, z), new THREE.Vector3(0, 1, 0), 0, 30).intersectObject(scene, true).filter(h => h.object.isMesh && !h.object.isInstancedMesh).map(h => h.distance)[0], quality, setQuality, style, setStyle: applyStyle, bellNotes: spawnBellNotes, run, vehicle, get walking() { return walking; }, bike, cart, alive, post, get q() { return q; }, w, d, scene, cam, r, city, setTime, go, nearest, view: f => { first = f; snap = true; }, look: (a, b) => { look = [a, b]; }, Ride, frame }; r.setAnimationLoop(frame); document.body.dataset.ready = '1'; setTimeout(() => music.prepare().catch(console.warn), 300);
})().catch(e => { console.error(e); $('stage').textContent = 'Could not load the city: ' + e.message; });
