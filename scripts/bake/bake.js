// Runs in a browser (see bake.mjs). Turns Rocketbox avatars and ez-tree trees into compact files for the game.
import * as THREE from 'three';
import { FBXLoader } from 'three/addons/loaders/FBXLoader.js';
import { TGALoader } from 'three/addons/loaders/TGALoader.js';
import * as EZ from '@dgreenheck/ez-tree';
import { MeshoptSimplifier } from 'meshoptimizer';
await MeshoptSimplifier.ready;
const V = (x, y, z) => new THREE.Vector3(x, y, z), b64 = a => { const u = new Uint8Array(a.buffer, a.byteOffset, a.byteLength); let s = ''; for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode(...u.subarray(i, i + 32768)); return btoa(s); };
const manager = new THREE.LoadingManager(); manager.setURLModifier(u => /\.fbx$/.test(u) ? u : 'data:image/gif;base64,R0lGODlhAQABAAAAACw='); const fbx = u => new FBXLoader(manager).loadAsync('/rbx/' + u);
async function atlas(code, opacity, size) { // body top left, head top right, hair and lashes bottom left
  const c = document.createElement('canvas'); c.width = c.height = size; const x = c.getContext('2d'), h = size / 2;
  for (const [k, dx, dy] of [['body', 0, 0], ['head', h, 0], ...(opacity ? [['opacity', 0, h]] : [])]) { const t = await new TGALoader().loadAsync(`/rbx/${code}_${k}_color.tga`), im = t.image, s = document.createElement('canvas'); s.width = im.width; s.height = im.height; const d = new ImageData(new Uint8ClampedArray(im.data), im.width, im.height); s.getContext('2d').putImageData(d, 0, 0); x.save(); if (!t.flipY) { x.translate(0, 0); } x.imageSmoothingQuality = 'high'; x.drawImage(s, dx, dy, h, h); x.restore(); c.flip = t.flipY; }
  return { url: c.toDataURL('image/webp', .86), flip: c.flip };
}
const pose = (root, frames, apply, mesh, src) => { // samples skinned positions for the welded vertices
  const p = V(0, 0, 0), out = new Float32Array(frames * src.length * 3); for (let f = 0; f < frames; f++) { apply(f); root.updateMatrixWorld(true); mesh.skeleton.update(); src.forEach((s, i) => { p.fromBufferAttribute(mesh.geometry.attributes.position, s); mesh.applyBoneTransform(s, p); p.applyMatrix4(mesh.matrixWorld); out.set([p.x / 100, p.y / 100, p.z / 100], (f * src.length + i) * 3); }); } return out;
};
window.bakeAvatar = async (name, walk, target, rider) => {
  const root = await fbx(name + '.fbx'); let mesh; root.traverse(m => { if (m.isSkinnedMesh) mesh = m; }); const g = mesh.geometry, mats = [].concat(mesh.material).map(m => m.name), code = mats[0].split('_')[0], opac = mats.some(m => /opacity/.test(m)), at = await atlas(code, opac, rider ? 2048 : 1024);
  const kind = new Uint8Array(g.attributes.position.count); for (const r of g.groups) kind.fill(/body/.test(mats[r.materialIndex]) ? 0 : /head/.test(mats[r.materialIndex]) ? 1 : 2, r.start, r.start + r.count);
  // weld equal corners
  const P = g.attributes.position, U = g.attributes.uv, key = new Map(), src = [], idx = []; for (let i = 0; i < P.count; i++) { const k = [P.getX(i).toFixed(2), P.getY(i).toFixed(2), P.getZ(i).toFixed(2), U.getX(i).toFixed(4), U.getY(i).toFixed(4), kind[i]].join(); if (!key.has(k)) { key.set(k, src.length); src.push(i); } idx.push(key.get(k)); }
  let I = new Uint32Array(idx); const pos = new Float32Array(src.flatMap(s => [P.getX(s), P.getY(s), P.getZ(s)])), uvw = new Float32Array(src.flatMap(s => [U.getX(s), U.getY(s)]));
  if (target < I.length / 3) I = MeshoptSimplifier.simplifyWithAttributes(I, pos, 3, uvw, 2, [.6, .6], null, target * 3, .05)[0];
  const re = new Int32Array(src.length).fill(-1), keep = []; I = Array.from(I, v => { if (re[v] < 0) { re[v] = keep.length; keep.push(src[v]); } return re[v]; });
  const bone = {}; root.traverse(o => { if (o.isBone) bone[o.name.replace('Bip01_', '')] = o; }); let frames, apply;
  const rest = new Map(); root.traverse(o => o.isBone && rest.set(o, [o.position.clone(), o.quaternion.clone()])); const wp = o => o.getWorldPosition(V(0, 0, 0));
    const turn = (o, q) => { const pq = o.parent.getWorldQuaternion(new THREE.Quaternion()), wq = o.getWorldQuaternion(new THREE.Quaternion()); o.quaternion.copy(pq.invert().multiply(q.multiply(wq))); o.updateMatrixWorld(true); }, aim = (o, c, t) => { const a = wp(o), d = wp(c).sub(a).normalize(); turn(o, new THREE.Quaternion().setFromUnitVectors(d, t.clone().sub(a).normalize())); };
    const ik = (a, b, c, t, pole) => { const A = wp(a), l1 = wp(b).distanceTo(A), l2 = wp(c).distanceTo(wp(b)), d = t.clone().sub(A), D = Math.min(d.length(), l1 + l2 - .5); d.normalize(); const x = (l1 * l1 - l2 * l2 + D * D) / (2 * D), h = Math.sqrt(Math.max(0, l1 * l1 - x * x)), n = pole.clone().addScaledVector(d, -pole.dot(d)).normalize(); aim(a, b, A.clone().addScaledVector(d, x).addScaledVector(n, h)); aim(b, c, A.clone().addScaledVector(d, D)); };
    const rx = a => new THREE.Quaternion().setFromAxisAngle(V(1, 0, 0), a);
  let clips; if (rider !== true) { frames = 12; const w = await fbx(walk), clip = w.animations[0]; clip.tracks = clip.tracks.filter(t => !/scale$/.test(t.name) && !(/position$/.test(t.name) && !/Bip01\.position|Pelvis/.test(t.name))); const mx = new THREE.AnimationMixer(root); mx.clipAction(clip).play(); const at = t => { mx.setTime(t); root.updateMatrixWorld(true); return wp(bone.Pelvis); }, p0 = at(0), step = at(clip.duration * .9999).sub(p0); // the clip walks forward; the game moves the figure, so that travel is taken out
    apply = f => { const p = at(f / frames * clip.duration), B = bone.Bip01, off = V(-p0.x - step.x * f / frames, 0, -p0.z - step.z * f / frames); B.position.add(off.applyQuaternion(B.parent.getWorldQuaternion(new THREE.Quaternion()).invert())); root.updateMatrixWorld(true); }; 
    if (rider === 'push') { const step = apply; apply = f => { step(f); root.updateMatrixWorld(true); turn(bone.Spine, rx(.1)); turn(bone.Spine1, rx(.06)); turn(bone.Head, rx(-.1)); // walks with both hands on the handle of the hand truck
      for (const [s, L] of [[1, 'L'], [-1, 'R']]) { ik(bone[L + '_UpperArm'], bone[L + '_Forearm'], bone[L + '_Hand'], V(s * 16, 114, 33), V(s * .5, -1, -.4)); aim(bone[L + '_Hand'], bone[L + '_Finger2'], wp(bone[L + '_Hand']).add(V(-s * 1, -5, 10))); for (const n of [1, 2, 3, 4]) { turn(bone[`${L}_Finger${n}`], rx(.75)); turn(bone[`${L}_Finger${n}1`], rx(1.15)); turn(bone[`${L}_Finger${n}2`], rx(.8)); } turn(bone[L + '_Finger0'], rx(.55)); } }; }
    else { // three more loops for people who are not walking: talking, waiting, sitting on a chair
      const walk = apply; clips = [[0, 12], [12, 6], [18, 4], [22, 6]]; frames = 28;
      const reset = () => { for (const [o, [p, q]] of rest) { o.position.copy(p); o.quaternion.copy(q); } root.updateMatrixWorld(true); }, hipTo = t => { const B = bone.Bip01; B.position.add(t.clone().sub(wp(bone.Pelvis)).applyQuaternion(B.parent.getWorldQuaternion(new THREE.Quaternion()).invert())); root.updateMatrixWorld(true); }, ry = a => new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), a), rz = a => new THREE.Quaternion().setFromAxisAngle(V(0, 0, 1), a);
      reset(); const hip = wp(bone.Pelvis), foot = { L: wp(bone.L_Foot).sub(V(hip.x, 0, hip.z)), R: wp(bone.R_Foot).sub(V(hip.x, 0, hip.z)) }, toe = { L: wp(bone.L_Toe0).sub(wp(bone.L_Foot)), R: wp(bone.R_Toe0).sub(wp(bone.R_Foot)) }, H = hip.y, leg = wp(bone.L_Thigh).distanceTo(wp(bone.L_Calf));
      const arm = (s, L, t, pole, point, curl) => { ik(bone[L + '_UpperArm'], bone[L + '_Forearm'], bone[L + '_Hand'], t, pole); aim(bone[L + '_Hand'], bone[L + '_Finger2'], wp(bone[L + '_Hand']).add(point)); const side = V(1, 0, 0).applyQuaternion(ry(0)); for (const n of [1, 2, 3, 4]) for (const [j, k] of [['', .4], ['1', .8], ['2', .5]]) { const b = bone[`${L}_Finger${n}${j}`]; if (b) turn(b, new THREE.Quaternion().setFromAxisAngle(side, curl * k)); } };
      const legs = (t, pole, point) => { for (const [s, L] of [[1, 'L'], [-1, 'R']]) { ik(bone[L + '_Thigh'], bone[L + '_Calf'], bone[L + '_Foot'], t(s, L), pole(s)); aim(bone[L + '_Foot'], bone[L + '_Toe0'], wp(bone[L + '_Foot']).add(point(s, L))); } };
      apply = f => { if (f < 12) return walk(f); const c = f < 18 ? 1 : f < 22 ? 2 : 3, a = (f - clips[c][0]) / clips[c][1] * 2 * Math.PI, S = Math.sin(a), C = Math.cos(a); reset();
        if (c < 3) { hipTo(V(c === 2 ? 3 + S : S * 1.5, H - 1.6, 0)); turn(bone.Spine, rz(c === 2 ? .04 : -.02 * S)); turn(bone.Spine1, ry(c === 1 ? .08 * S : .03 * S)); turn(bone.Head, ry(c === 1 ? .1 * C : .22 * S)); turn(bone.Head, rx(c === 1 ? .06 * Math.sin(a * 2) : .03));
          legs((s, L) => foot[L].clone().add(V(s * 3, 0, c === 2 && s < 0 ? 7 : 0)), s => V(s * .15, 0, 1), (s, L) => toe[L].clone().add(V(s * 3, 0, 0)));
          if (c === 1) { arm(-1, 'R', V(-17 + 6 * S, H + 14 + 7 * C, 30 + 4 * S), V(-.5, -1, -.4), V(3, 5 + 3 * C, 9), .45); arm(1, 'L', V(18 - 3 * C, H + 6 + 4 * S, 27), V(.5, -1, -.4), V(-5, 1 + 2 * S, 9), .5); }
          else { arm(-1, 'R', V(-24, H - 8, 5), V(-.5, -.2, -1), V(.5, -10, 2), .5); arm(1, 'L', V(5, H + 13, 21), V(.7, -.8, -.2), V(-10, 0, 2), .6); } }
        else { hipTo(V(0, 57, -4)); turn(bone.Spine, rx(.06)); turn(bone.Spine1, rx(.05 + .02 * S)); turn(bone.Spine1, ry(.06 * S)); turn(bone.Head, ry(.2 * S)); turn(bone.Head, rx(.05 * C));
          legs((s, L) => V(s * 12, foot[L].y, leg - 6 + (s < 0 ? 5 : -7)), s => V(s * .15, 1, .5), (s, L) => toe[L]);
          arm(1, 'L', V(15, 70, 25), V(.6, -.5, -.8), V(-3, -2, 10), .5); arm(-1, 'R', V(-14 + 5 * S, 86 + 6 * C, 34), V(-.6, -1, -.4), V(3, 4 + 3 * C, 9), .45); } root.updateMatrixWorld(true); }; } }
  else {
    frames = 16;
    apply = f => { for (const [o, [p, q]] of rest) { o.position.copy(p); o.quaternion.copy(q); } root.updateMatrixWorld(true); const hip = wp(bone.Pelvis), B = bone.Bip01, off = V(0, 103, -25).sub(hip); B.position.add(off.applyQuaternion(B.parent.getWorldQuaternion(new THREE.Quaternion()).invert())); root.updateMatrixWorld(true);
      turn(bone.Spine, rx(.2)); turn(bone.Spine1, rx(.12)); turn(bone.Spine2, rx(.1)); turn(bone.Neck, rx(-.12)); turn(bone.Head, rx(-.2)); const a = f / frames * 2 * Math.PI;
      for (const [s, L] of [[1, 'L'], [-1, 'R']]) { ik(bone[L + '_UpperArm'], bone[L + '_Forearm'], bone[L + '_Hand'], V(s * 26.5, 110.5, 20.5), V(s * .22, -1, -.35)); aim(bone[L + '_Hand'], bone[L + '_Finger2'], wp(bone[L + '_Hand']).add(V(-s * 1, -1.6, 10)));
        for (const n of [1, 2, 3, 4]) { turn(bone[`${L}_Finger${n}`], rx(.75)); turn(bone[`${L}_Finger${n}1`], rx(1.15)); turn(bone[`${L}_Finger${n}2`], rx(.8)); } turn(bone[L + '_Finger0'], rx(.55)); turn(bone[L + '_Finger01'], rx(.45));
        const py = 30 + s * Math.cos(a) * 16.5, pz = -6 + s * Math.sin(a) * 16.5; ik(bone[L + '_Thigh'], bone[L + '_Calf'], bone[L + '_Foot'], V(s * 11, py + 12, pz - 9), V(s * .12, .3, 1)); aim(bone[L + '_Foot'], bone[L + '_Toe0'], wp(bone[L + '_Foot']).add(V(s, -5 - 2 * Math.cos(a) * s, 10))); } };
  }
  const F = pose(root, frames, apply, mesh, keep), n = keep.length, N = new Float32Array(F.length), A = V(0, 0, 0), Bv = V(0, 0, 0), C = V(0, 0, 0);
  // smooth normals across texture seams: vertices sharing a rest position share a normal
  const share = new Map(), rep = keep.map((s, i) => { const k = [P.getX(s).toFixed(2), P.getY(s).toFixed(2), P.getZ(s).toFixed(2)].join(); if (!share.has(k)) share.set(k, i); return share.get(k); });
  for (let f = 0; f < frames; f++) { const o = f * n * 3; for (let t = 0; t < I.length; t += 3) { const [a, b, c] = [I[t], I[t + 1], I[t + 2]]; A.fromArray(F, o + a * 3); Bv.fromArray(F, o + b * 3).sub(A); C.fromArray(F, o + c * 3).sub(A); Bv.cross(C); for (const v of [a, b, c]) { const r = o + rep[v] * 3; N[r] += Bv.x; N[r + 1] += Bv.y; N[r + 2] += Bv.z; } } for (let i = 0; i < n; i++) { const r = o + rep[i] * 3, l = Math.hypot(N[r], N[r + 1], N[r + 2]) || 1; for (let k = 0; k < 3; k++) N[o + i * 3 + k] = i === rep[i] ? N[r + k] / l : N[r + k] / (rep[i] < i ? 1 : l); } }
  const uv = keep.flatMap(s => { const k = kind[s], w = v => v - Math.floor(v - 1e-6), u = w(U.getX(s)), v = 1 - w(U.getY(s)); return [(u + (k === 1 ? 1 : 0)) / 2, (v + (k === 2 ? 1 : 0)) / 2]; });
  const arm = new Set(), SI = g.attributes.skinIndex, SW = g.attributes.skinWeight, bn = mesh.skeleton.bones.map(b => /Forearm|Hand|Finger/.test(b.name)); keep.forEach((s, i) => { let w = 0; for (let k = 0; k < 4; k++) if (bn[SI.getComponent(s, k)]) w += SW.getComponent(s, k); if (w > .55) arm.add(i); });
  const arms = [], rest2 = []; for (let t = 0; t < I.length; t += 3) (I.slice(t, t + 3).every(v => arm.has(v)) ? arms : rest2).push(I[t], I[t + 1], I[t + 2]);
  return { name, n, frames, clips, arms: arms.length, index: b64(new Uint16Array([...arms, ...rest2])), uv: b64(new Uint16Array(uv.map(v => Math.round(v * 65535)))), pos: b64(new Int16Array(F.map(v => Math.round(v * 8000)))), nor: b64(new Int8Array(Array.from(N, v => Math.round(v * 127)))), atlas: at.url, flip: at.flip };
};
window.bakeTree = async (preset, seed, height, leafCount, leafScale) => {
  const t = new EZ.Tree(); t.loadPreset(preset); const o = t.options; o.seed = seed; for (const k in o.branch.sections) o.branch.sections[k] = Math.max(3, Math.round(o.branch.sections[k] * .5)); for (const k in o.branch.segments) o.branch.segments[k] = [8, 5, 3, 3][k]; o.leaves.count = leafCount; o.leaves.size *= leafScale; o.leaves.billboard = 'single'; t.generate(); await new Promise(r => setTimeout(r, 300));
  const pack = m => { const g = m.geometry.index ? m.geometry : m.geometry, a = g.attributes; return { a, idx: Array.from(g.index.array) }; }, bb = new THREE.Box3().setFromObject(t), k = height / bb.max.y, out = { preset, height };
  for (const [n, m] of [['branch', t.branchesMesh], ['leaf', t.leavesMesh]]) { const { a, idx } = pack(m); out[n] = { n: a.position.count, index: b64(new Uint32Array(idx)), pos: b64(new Float32Array(a.position.array.map(v => v * k))), nor: b64(new Float32Array(a.normal.array)), uv: b64(new Float32Array(a.uv.array)), tris: idx.length / 3 }; }
  const im = t.leavesMesh.material.map?.image; if (im) { await im.decode?.().catch(() => 0); const c = document.createElement('canvas'); c.width = c.height = 512; c.getContext('2d').drawImage(im, 0, 0, 512, 512); out.leafTex = c.toDataURL('image/webp', .9); out.tint = t.leavesMesh.material.color.getHexString(); } return out;
};
document.body.dataset.ready = 1;
