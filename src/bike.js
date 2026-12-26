// Bike physics (no rendering) and the bike and rider model.
import * as THREE from 'three';
export class Ride {
  constructor(w) { this.w = w; this.v = 0; this.hop = 0; this.vy = 0; this.lean = 0; this.steer = 0; this.dist = 0; this.pedal = 0; this.slope = 0; this.place(0, 0, 0); }
  place(x, z, dir, onWall = false) { this.x = x; this.z = z; this.dir = dir; this.y = onWall ? this.w.wallTop(x, z) : this.w.terrain(x, z); this.v = 0; this.hop = this.vy = 0; }
  free(dir, len) { // probes the front wheel and handlebar width
    const s = Math.sin(dir), c = Math.cos(dir); if (this.w.cars && !this.onWall) for (const k of this.w.cars) { const dx = this.x + s * (len + .5) - k.x, dz = this.z + c * (len + .5) - k.z; if (Math.abs(dx) < 4 && Math.abs(dz) < 4 && Math.abs(dx * k.dx + dz * k.dz) < 2.2 && Math.abs(-dx * k.dz + dz * k.dx) < .95) return false; }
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
    this.crank = new THREE.Group(); this.crank.position.copy(bb); g.add(this.crank); add(this.crank, new THREE.TorusGeometry(.085, .008, 6, 24), chr).rotation.y = Math.PI / 2; for (const s of [-1, 1]) T(this.crank, V(s * .06, 0, 0), V(s * .09, s * .165, 0), .009, chr);
    const r = this.rider = new THREE.Group(); g.add(r); const coat = M('#2f4b63', .9, 0), jean = M('#2b2f38', .95, 0), skin = M('#c99b7c', .7, 0), hip = V(0, 1.02, -.27), neck = V(0, 1.5, .02);
    const torso = add(r, new THREE.CapsuleGeometry(.15, .36, 6, 14), coat); torso.position.copy(hip).lerp(neck, .5); torso.quaternion.setFromUnitVectors(V(0, 1, 0), neck.clone().sub(hip).normalize()); torso.scale.set(1.15, 1, .8);
    const head = add(r, new THREE.SphereGeometry(.105, 18, 14), skin); head.position.set(0, 1.68, .08); head.scale.set(.9, 1.15, 1); const hel = add(r, new THREE.SphereGeometry(.13, 18, 10, 0, 6.3, 0, 1.6), M('#e6e3da', .4, 0)); hel.position.set(0, 1.71, .07); hel.scale.set(.95, .9, 1.2);
    for (const s of [-1, 1]) { T(r, V(s * .17, 1.44, -.01), V(s * .27, 1.2, .1), .045, coat); T(r, V(s * .27, 1.2, .1), V(s * .28, 1.08, .3), .036, coat); add(r, new THREE.SphereGeometry(.042, 8, 8), skin).position.set(s * .28, 1.07, .31); }
    this.legs = [-1, 1].map(s => ({ s, a: T(r, hip, bb, .07, jean), b: T(r, hip, bb, .05, jean), f: add(r, new THREE.BoxGeometry(.09, .07, .24), blk) }));
  }
  fit(o, a, b) { const d = b.clone().sub(a), l = d.length(); o.position.copy(a).addScaledVector(d, .5); o.scale.y = l; o.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()); }
  update(q, first) {
    const g = this.group; g.position.set(q.x, q.y + q.hop, q.z); g.rotation.set(-Math.atan(q.slope), q.dir, -q.lean, 'YXZ'); this.rear.rotation.x = this.front.rotation.x = q.dist / .35; this.fork.rotation.y = q.steer * .45 / (1 + Math.abs(q.v) * .25); this.rider.visible = !first;
    this.crank.rotation.x = q.pedal; if (first) return;
    for (const l of this.legs) { const hip = new THREE.Vector3(l.s * .09, 1, -.27), a = q.pedal, ft = new THREE.Vector3(l.s * .11, .33 + l.s * Math.cos(a) * .165, -.04 + l.s * Math.sin(a) * .165), d = ft.clone().sub(hip), D = Math.min(d.length(), .83), h = Math.sqrt(Math.max(0, .42 * .42 - D * D / 4)), n = new THREE.Vector3(0, -d.z, d.y).normalize(); if (n.z < 0) n.negate(); const kn = hip.clone().addScaledVector(d, .5).addScaledVector(n, h); this.fit(l.a, hip, kn); this.fit(l.b, kn, ft); l.f.position.copy(ft).add(new THREE.Vector3(0, -.03, .05)); }
  }
}
