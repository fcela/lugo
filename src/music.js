// Background music: public/music.m4a holds the tune of scripts/tune.js with half a second more at each end, so that the loop has no gap whatever silence a decoder adds.
export const LENGTH = 78.72, EDGE = .5;
const KEY = 'lugo-music', VOLUME = .9; let gain, ctx, file;
export const music = { on: true, playing: false,
  init() { try { this.on = localStorage.getItem(KEY) !== 'off'; } catch {} },
  prepare() { return file ??= fetch(import.meta.env.BASE_URL + 'music.m4a').then(r => { if (!r.ok) throw new Error('music ' + r.status); return r.arrayBuffer(); }); },
  async start(ac) { ctx = ac; if (gain) return; gain = ac.createGain(); gain.gain.value = 0; gain.connect(ac.destination); this.meter = ac.createAnalyser(); this.meter.fftSize = 32768; gain.connect(this.meter); const s = ac.createBufferSource(); s.buffer = this.buffer = await ac.decodeAudioData(await this.prepare()); s.loop = true; s.loopStart = EDGE / 2; s.loopEnd = EDGE / 2 + LENGTH; s.connect(gain); s.start(0, EDGE); this.playing = true; this.fade(); },
  fade() { gain?.gain.setTargetAtTime(this.on ? VOLUME : 0, ctx.currentTime, .3); },
  level() { const d = new Float32Array(this.meter.fftSize); this.meter.getFloatTimeDomainData(d); return Math.sqrt(d.reduce((a, v) => a + v * v, 0) / d.length); }, // what is being heard now
  set(on) { this.on = on; try { localStorage.setItem(KEY, on ? 'on' : 'off'); } catch {} this.fade(); } };
