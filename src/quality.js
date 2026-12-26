// Graphics settings. "Best" draws everything at the screen's own resolution; the others trade detail for speed on slower computers.
// scale: limit on pixels per CSS pixel; samples: edge smoothing; near: distance multiplier for 3D joinery and small objects; trees: full tree models at once;
// far: view distance in metres; shadow: shadow map size; every: frames between shadow redraws; people: share of the crowd that is drawn.
export const LEVELS = {
  best: { name: 'Best', scale: Infinity, samples: 4, ao: true, glow: true, near: 1, trees: 40, far: 1500, shadow: 2048, every: 2, people: 1 },
  balanced: { name: 'Balanced', scale: 1, samples: 4, ao: true, glow: true, near: .7, trees: 20, far: 1000, shadow: 2048, every: 3, people: .7 },
  fast: { name: 'Fast', scale: .7, samples: 0, ao: false, glow: false, near: .4, trees: 6, far: 550, shadow: 1024, every: 4, people: .4 },
};
export const ORDER = ['best', 'balanced', 'fast'];
export const quality = { id: 'best', ...LEVELS.best };
export const choose = id => { Object.assign(quality, LEVELS[id] || LEVELS.best, { id: LEVELS[id] ? id : 'best' }); return quality; };
