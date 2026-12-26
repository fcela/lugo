// Bike physics (no rendering) and the bike and rider model.
import * as THREE from 'three';
import { models, poseMaterial } from './assets.js';
export class Ride {
  constructor(w) { this.w = w; this.v = 0; this.hop = 0; this.vy = 0; this.lean = 0; this.steer = 0; this.dist = 0; this.pedal = 0; this.slope = 0; this.place(0, 0, 0); }
  place(x, z, dir, onWall = false) { this.x = x; this.z = z; this.dir = dir; this.y = onWall ? this.w.wallTop(x, z) : this.w.terrain(x, z); this.v = 0; this.hop = this.vy = 0; }
  free(dir, len) { // probes the front wheel and handlebar width
    const s = Math.sin(dir), c = Math.cos(dir); if (this.w.cars && !this.onWall) for (const k of this.w.cars) { const dx = this.x + s * (len + .5) - k.x, dz = this.z + c * (len + .5) - k.z; if (Math.abs(dx) < 7 && Math.abs(dz) < 7 && Math.abs(dx * k.dx + dz * k.dz) < k.half + .15 && Math.abs(-dx * k.dz + dz * k.dx) < .95 + (k.kind === 'bus' ? .4 : 0)) return false; }
    for (const [f, o] of [[len + .65, 0], [len + .35, .3], [len + .35, -.3]]) if (this.w.surface(this.x + s * f + c * o, this.z + c * f - s * o, this.y) === null) return false;
    return this.w.surface(this.x + s * len, this.z + c * len, this.y);
  }
  step(dt, k) {
    const max = k.sprint ? 12.5 : 8; let a = 0;
    if (k.go && this.v < max) a += (k.sprint ? 4.2 : 3) * (1 - Math.max(0, this.v) / max * .8);
    if (k.brake) a -= this.v > .1 ? 8 : this.v > -1.4 ? 2 : 0;
    a -= 9.8 * this.slope * (this.hop ? 0 : .55) * (Math.abs(this.v) > .3 || k.go ? 1 : 0);
    if (!k.go) a -= Math.sign(this.v) * Math.min(Math.abs(this.v) / dt, .35 + .012 * this.v * this.v);
    this.v += a * dt; if (k.go && !k.brake && this.v < 1.3) this.v = Math.min(1.3, this.v + 3 * dt); this.v = Math.min(this.v, 16);
    this.steer += ((k.turn || 0) - this.steer) * Math.min(1, dt * 6);
    const av = Math.abs(this.v), yaw = this.steer * Math.min(1, Math.max(av / 1.6, k.go || k.brake ? .45 : 0)) * 2.1 / (1 + av * .13); this.dir += yaw * dt * (this.v < -.05 ? -1 : 1);
    this.lean += (yaw * this.v * .075 - this.lean) * Math.min(1, dt * 7);
    if (k.hop && !this.hop) { this.vy = 3.6; this.hop = .001; } if (this.hop) { this.hop += this.vy * dt; this.vy -= 9.8 * dt; if (this.hop <= 0) this.hop = this.vy = 0; }
    this.hit = false; const len = this.v * dt; if (Math.abs(len) < 1e-6) return;
    let d = this.dir, y = len > 0 ? this.free(d, len) : this.w.surface(this.x + Math.sin(d) * (len - .6), this.z + Math.cos(d) * (len - .6), this.y) === null ? false : this.w.surface(this.x + Math.sin(d) * len, this.z + Math.cos(d) * len, this.y);
    if (len > 0 && y === false) for (let o = .12; o < 1.5 && y === false; o += .12) for (const s of [1, -1]) if ((y = this.free(this.dir + o * s, len * Math.cos(o))) !== false) { d = this.dir + o * s; this.dir += s * Math.min(o, 2.6 * dt); this.v *= 1 - Math.min(.9, o * 2.2 * dt); break; }
    if (y === false || y === null) { this.hit = av > 2; this.v = 0; return; }
    const l = len * Math.cos(d - this.dir), px = this.x, pz = this.z; this.x += Math.sin(d) * l; this.z += Math.cos(d) * l; const m = Math.hypot(this.x - px, this.z - pz);
    if (m > 1e-5) this.slope += (Math.max(-.6, Math.min(.6, (y - this.y) / m * Math.sign(this.v))) - this.slope) * Math.min(1, dt * 8);
    this.y = y; this.dist += Math.abs(l); if (k.go) this.pedal += len * 1.5;
  }
  get onWall() { return this.w.onWallArea(this.x, this.z) && this.y > this.w.terrain(this.x, this.z) + 4; }
}
export class BikeModel {
  constructor() {
    const g = this.group = new THREE.Group(), M = (c, r = .4, m = .3) => new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: m }), red = M('#9e1f24'), blk = M('#1b1c1e', .7, 0), chr = M('#c7cacc', .2, .9);
    const add = (p, geo, m) => { const o = new THREE.Mesh(geo, m); o.castShadow = true; p.add(o); return o; };
    this.tube = (p, a, b, r, m) => { const o = add(p, new THREE.CylinderGeometry(r, r, 1, 10), m); this.fit(o, a, b); return o; }; const V = (x, y, z) => new THREE.Vector3(x, y, z), T = this.tube;
    const wheel = p => { const w = new THREE.Group(); add(w, new THREE.TorusGeometry(.33, .022, 8, 36), blk).rotation.y = Math.PI / 2; add(w, new THREE.TorusGeometry(.305, .012, 6, 36), chr).rotation.y = Math.PI / 2; for (let i = 0; i < 14; i++) { const a = i / 14 * 6.283; T(w, V((i % 2 - .5) * .05, 0, 0), V(0, Math.cos(a) * .3, Math.sin(a) * .3), .0016, chr); } p.add(w); return w; };
    this.rear = wheel(g); this.rear.position.set(0, .35, -.5); const bb = V(0, .3, -.06), seat = V(0, .82, -.24), hd = V(0, .84, .36), hb = V(0, .7, .4);
    T(g, bb, seat, .017, red); T(g, bb, hb, .02, red); T(g, seat, hd, .017, red); for (const s of [-1, 1]) { T(g, V(s * .05, .35, -.5), bb, .01, red); T(g, V(s * .05, .35, -.5), seat, .009, red); }
    T(g, seat, V(0, .94, -.28), .013, chr); const sd = add(g, new THREE.SphereGeometry(.12, 14, 8), blk); sd.scale.set(.65, .3, 1.2); sd.position.set(0, .96, -.29);
    this.fork = new THREE.Group(); this.fork.position.copy(hd); g.add(this.fork); const f = this.fork; this.front = wheel(f); this.front.position.set(0, -.49, .16);
    for (const s of [-1, 1]) T(f, V(s * .05, -.49, .16), V(s * .04, -.1, .03), .011, red); T(f, V(0, -.16, .04), V(0, .16, -.03), .018, red); T(f, V(0, .16, -.03), V(0, .19, .05), .015, chr);
    for (const s of [-1, 1]) { T(f, V(0, .19, .05), V(s * .19, .22, .03), .012, chr); T(f, V(s * .19, .22, .03), V(s * .29, .22, -.08), .012, chr); T(f, V(s * .2, .22, .02), V(s * .3, .22, -.09), .018, blk); T(f, V(s * .2, .2, .06), V(s * .29, .185, 0), .005, chr); }
    const bell = add(f, new THREE.SphereGeometry(.026, 14, 8), chr); bell.position.set(-.13, .235, .04); T(f, V(.02, .19, .05), V(.12, -.2, .14), .004, blk);
    { const cv = document.createElement('canvas'); cv.width = 256; cv.height = 144; this.dial = cv.getContext('2d'); this.dialTex = new THREE.CanvasTexture(cv); this.dialTex.colorSpace = THREE.SRGBColorSpace; const box = add(f, new THREE.BoxGeometry(.105, .022, .07), blk); box.position.set(0, .232, .045); box.rotation.x = -.75; const face = add(f, new THREE.PlaneGeometry(.092, .052), new THREE.MeshStandardMaterial({ map: this.dialTex, roughness: .15, emissiveMap: this.dialTex, emissive: '#ffffff', emissiveIntensity: .5 })); { const n = V(0, Math.cos(.75), -Math.sin(.75)), x = V(-1, 0, 0); face.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, n.clone().cross(x), n)); face.position.copy(box.position).addScaledVector(n, .0118); } this.face = face; }
    { const cable = (...p) => add(f, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(p.map(q => V(...q))), 20, .0035, 6), blk); for (const s of [-1, 1]) { cable([s * .2, .212, .06], [s * .13, .2, .14], [s * .04, .13, .13], [s * .012, 0, .06]); add(f, new THREE.TorusGeometry(.021, .006, 8, 16), blk).position.set(s * .195, .22, .025); const cl = add(f, new THREE.BoxGeometry(.03, .028, .04), blk); cl.position.set(s * .185, .218, .04); } cable([.17, .215, .05], [.08, .17, .15], [-.02, .1, .12], [-.03, -.1, .05]); }
    { const lamp = add(f, new THREE.CylinderGeometry(.036, .028, .05, 16), blk); lamp.rotation.x = Math.PI / 2; lamp.position.set(0, .13, .1); }
    { this.rack = new THREE.Group(); g.add(this.rack); for (const x of [-.07, 0, .07]) T(this.rack, V(x, .745, -.82), V(x, .745, -.36), .006, blk); for (const z of [-.82, -.6, -.38]) T(this.rack, V(-.08, .745, z), V(.08, .745, z), .006, blk); for (const s of [-1, 1]) T(this.rack, V(s * .07, .745, -.66), V(s * .06, .36, -.5), .007, blk); } // rear rack for two crates
    this.crank = new THREE.Group(); this.crank.position.copy(bb); g.add(this.crank); add(this.crank, new THREE.TorusGeometry(.085, .008, 6, 24), chr).rotation.y = Math.PI / 2; for (const s of [-1, 1]) T(this.crank, V(s * .06, 0, 0), V(s * .09, s * .165, 0), .009, chr);
    const p = models.people.find(m => m.rider), { mat, depth, u } = poseMaterial(p, false); this.phase = u.phase; const geo = full => { const c = p.g.clone(); if (!full) c.setDrawRange(0, p.arms); return c; };
    this.rider = new THREE.Mesh(geo(true), mat); this.arms = new THREE.Mesh(geo(false), mat); this.shade = new THREE.Mesh(geo(true), new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false })); // the shade mesh keeps the rider's full shadow in first person
    for (const m of [this.rider, this.arms, this.shade]) { m.customDepthMaterial = depth; m.frustumCulled = false; g.add(m); } this.rider.castShadow = this.shade.castShadow = true; this.rider.receiveShadow = this.arms.receiveShadow = true;
  }
  fit(o, a, b) { const d = b.clone().sub(a), l = d.length(); o.position.copy(a).addScaledVector(d, .5); o.scale.y = l; o.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()); }
  update(q, first) {
    const g = this.group; g.position.set(q.x, q.y + q.hop, q.z); g.rotation.set(-Math.atan(q.slope), q.dir, -q.lean, 'YXZ'); this.rear.rotation.x = this.front.rotation.x = q.dist / .35; this.fork.rotation.y = q.steer * .45 / (1 + Math.abs(q.v) * .25); this.rider.visible = !first; this.arms.visible = this.shade.visible = first;
    const kmh = Math.round(Math.abs(q.v) * 3.6); if (kmh !== this.kmh) { this.kmh = kmh; const x = this.dial; x.fillStyle = '#0c1114'; x.fillRect(0, 0, 256, 144); x.fillStyle = '#e8f4f2'; x.textAlign = 'center'; x.font = '600 104px system-ui'; x.fillText(kmh, 108, 110); x.font = '600 30px system-ui'; x.fillText('km/h', 214, 108); x.strokeStyle = '#e8f4f2'; x.lineWidth = 4; x.strokeRect(190, 26, 38, 18); x.fillRect(194, 30, 24, 10); this.dialTex.needsUpdate = true; }
    this.crank.rotation.x = q.pedal; this.phase.value = ((q.pedal / 6.28319) % 1 + 1) % 1;
  }
}
