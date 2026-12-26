// Background music: an original tune in 6/8, the metre of the Galician muiñeira, for flute, bagpipe, plucked strings, bass drum and tambourine.
// It is rendered once into a sound buffer that repeats without a gap, two bars at a time: a browser works on every note of a piece at once, so short pieces are much quicker.
const E8 = .205, RATE = 32000, NOTE = { D: 62, E: 64, F: 66, G: 67, A: 69, B: 71, c: 73, d: 74, e: 76, f: 78, g: 79, a: 81, b: 83 }, hz = n => 440 * 2 ** ((n - 69) / 12);
// one letter per quaver, `-` holds the note, bars separated by spaces
const A = 'd-AFAd f-dAdf ecAGAc dcBA-- d-AFAd f-dAdf gecAce d--d--', B = 'a-fdfa g-eceg f-dBdf ecAA-- a-fdfa gfgbag fdfece d--d--', C = 'B-df-d A-df-d G-BdBG AGFE-- B-df-d A-df-d GBdcAc d--d--';
const CH = { D: [38, 62, 66, 69], A: [45, 61, 64, 69], G: [43, 62, 67, 71], b: [47, 62, 66, 71] };
export const TUNE = [[A, 'DDADDDAD', 'flute'], [A, 'DDADDDAD', 'flute'], [B, 'DAbADGAD', 'pipe'], [B, 'DAbADGAD', 'pipe'], [C, 'bDGAbDGD', 'flute'], [C, 'bDGAbDGD', 'both'], [A, 'DDADDDAD', 'pipe'], [B, 'DAbADGAD', 'both']];
export const LENGTH = TUNE.length * 48 * E8;
const PIECE = 12 * E8, TAIL = 2.4;
async function piece(number) {
  const from = number * PIECE, c = new OfflineAudioContext(2, Math.ceil((PIECE + TAIL) * RATE), RATE), out = c.createGain(), room = c.createConvolver(), wet = c.createGain(); out.gain.value = .5; wet.gain.value = .3; out.connect(c.destination); room.connect(wet).connect(out);
  let seed = 7 + number; const R = () => (seed = seed * 48271 % 2147483647) / 2147483647, noise = c.createBuffer(1, RATE, RATE); { const q = noise.getChannelData(0); for (let i = 0; i < q.length; i++) q[i] = R() * 2 - 1; } { const b = c.createBuffer(2, RATE * 1.6, RATE); for (const k of [0, 1]) { const q = b.getChannelData(k); for (let i = 0; i < q.length; i++) q[i] = (R() * 2 - 1) * (1 - i / q.length) ** 3; } room.buffer = b; }
  const bus = (gain, pan) => { const g = c.createGain(), p = c.createStereoPanner(); g.gain.value = gain; p.pan.value = pan; g.connect(p); p.connect(out); p.connect(room); return g; }, flute = bus(.34, -.15), pipe = bus(.13, .15), pluck = bus(.3, -.35), low = bus(.5, 0), drum = bus(.5, .1), jingle = bus(.1, .4);
  const reed = c.createPeriodicWave(new Float32Array(9), new Float32Array([0, 1, .62, .5, .34, .24, .14, .09, .05])), breath = c.createPeriodicWave(new Float32Array(5), new Float32Array([0, 1, .22, .1, .03]));
  const tone = (to, wave, f, t, len, peak, attack, release, vibrato = 0) => { const o = c.createOscillator(), g = c.createGain(); if (typeof wave === 'string') o.type = wave; else o.setPeriodicWave(wave); o.frequency.value = f; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(peak, t + attack); g.gain.setValueAtTime(peak, Math.max(t + attack, t + len - release)); g.gain.linearRampToValueAtTime(0, t + len + release); if (vibrato && len > .3) { const v = c.createOscillator(), d = c.createGain(); v.frequency.value = 5.2; d.gain.setValueAtTime(0, t); d.gain.linearRampToValueAtTime(f * vibrato, t + .35); v.connect(d).connect(o.frequency); v.start(t); v.stop(t + len + release); } o.connect(g).connect(to); o.start(t); o.stop(t + len + release + .02); };
  const string = (n, t, peak) => { for (const [h, a, d] of [[1, 1, 1.1], [2, .4, .6], [3, .18, .35]]) { const o = c.createOscillator(), g = c.createGain(); o.frequency.value = hz(n) * h; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(peak * a, t + .006); g.gain.exponentialRampToValueAtTime(.0004, t + d); o.connect(g).connect(pluck); o.start(t); o.stop(t + d); } };
  const hit = (to, type, f, t, d, peak) => { const s = c.createBufferSource(), q = c.createBiquadFilter(), g = c.createGain(); s.buffer = noise; q.type = type; q.frequency.value = f; g.gain.setValueAtTime(peak, t); g.gain.exponentialRampToValueAtTime(.0005, t + d); s.connect(q).connect(g).connect(to); s.start(t, R() * .5, d); };
  { const part = number >> 2, first = number % 4 * 12, [tune, chords, lead] = TUNE[part], t0 = part * 48 * E8 - from + 1e-9, q = tune.replace(/ /g, '');
    if (lead !== 'flute') for (const [n, v] of [[38, .22], [50, .3], [57, .16]]) tone(pipe, reed, hz(n), 0, PIECE + .05, v, .1, .05); // drones of the bagpipe
    for (let i = first; i < first + 12; i++) { if (q[i] === '-') continue; let n = 1; while (q[i + n] === '-') n++; const t = t0 + i * E8 + (i % 3 === 1 ? .012 : 0), m = NOTE[q[i]], len = n * E8, loud = i % 6 === 0 ? 1 : i % 3 === 0 ? .9 : .75;
      if (lead !== 'pipe') tone(flute, breath, hz(m), t, len * .9, loud, .03, .05, .006); if (lead !== 'flute') { if (i % 6 === 0) { tone(pipe, reed, hz(m + 2), t, .035, .8, .004, .006); tone(pipe, reed, hz(m), t + .04, len - .05, .9, .008, .02, .003); } else tone(pipe, reed, hz(m), t, len * .96, .85, .008, .02, .003); } }
    for (let b = first / 6; b < first / 6 + 2; b++) { const t = t0 + b * 6 * E8, [root, ...h] = CH[chords[b]]; for (const [i, v] of [[0, .5], [3, .35]]) tone(low, 'triangle', hz(root), t + i * E8, E8 * 2.2, v, .01, .1); [0, 1, 2, 2, 1, 0].forEach((k, i) => string(h[k], t + i * E8 + R() * .008, i % 3 ? .4 : .6));
      if (part) for (let i = 0; i < 6; i++) { hit(jingle, 'highpass', 6500, t + i * E8, i % 3 ? .07 : .16, i % 3 ? .45 : 1); if (i % 3 === 2 && b % 2) hit(jingle, 'highpass', 6500, t + (i + .5) * E8, .05, .35); }
      if (part > 1) for (const [i, v] of [[0, .8], [3, .45]]) { const o = c.createOscillator(), g = c.createGain(), a = t + i * E8; o.frequency.setValueAtTime(110, a); o.frequency.exponentialRampToValueAtTime(52, a + .12); g.gain.setValueAtTime(v, a); g.gain.exponentialRampToValueAtTime(.001, a + .32); o.connect(g).connect(drum); o.start(a); o.stop(a + .33); } } }
  return c.startRendering();
}
export async function render() {
  const n = Math.round(LENGTH * RATE), loop = new AudioBuffer({ numberOfChannels: 2, length: n, sampleRate: RATE }), out = [0, 1].map(k => loop.getChannelData(k));
  for (let p = 0; p < TUNE.length * 4; p++) { const b = await piece(p), at = Math.round(p * PIECE * RATE); for (const k of [0, 1]) { const s = b.getChannelData(k), d = out[k]; for (let i = 0; i < s.length; i++) d[(at + i) % n] += s[i]; } } // the echo of the last notes sounds over the first ones
  return loop;
}
const KEY = 'lugo-music', VOLUME = .3; let gain, ctx;
export const music = { on: true, playing: false,
  init() { try { this.on = localStorage.getItem(KEY) !== 'off'; } catch {} },
  async start(ac) { ctx = ac; if (gain) return; gain = ac.createGain(); gain.gain.value = 0; gain.connect(ac.destination); const s = ac.createBufferSource(); s.buffer = this.buffer = await render(); s.loop = true; s.connect(gain); s.start(); this.playing = true; this.fade(); },
  fade() { gain?.gain.setTargetAtTime(this.on ? VOLUME : 0, ctx.currentTime, .4); },
  set(on) { this.on = on; try { localStorage.setItem(KEY, on ? 'on' : 'off'); } catch {} this.fade(); } };
