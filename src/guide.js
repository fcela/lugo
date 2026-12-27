// Place information: a card at the places, streets and stretches of wall that have something to tell, and the guide with all of it (`I` in the game).
import { ABOUT, EXTRA, SOURCES, STREETS, TIPS, WALL } from './places.js';
const $ = id => document.getElementById(id), el = (tag, text, cls) => { const e = document.createElement(tag); if (text) e.textContent = text; if (cls) e.className = cls; return e; };
const source = key => { const a = el('a', SOURCES[key][0]); a.href = SOURCES[key][1]; a.target = '_blank'; a.rel = 'noopener'; const p = el('p', 'Source: ', 'src'); p.append(a); return p; };
export const extra = EXTRA.map(([name, x, z, d]) => ({ name, x, z, d }));

// Facts on the start screen while the city loads, one every seven seconds.
export function tips() { let i = Math.random() * TIPS.length | 0; const next = () => { $('tip').textContent = TIPS[i++ % TIPS.length]; }; next(); const t = setInterval(next, 7000); return () => { clearInterval(t); $('tip').hidden = true; }; }

export class Guide {
  constructor(places, found, go) { this.places = places; this.found = found; this.go = go; this.card = null; this.until = 0; this.at = null; this.told = new Set(); this.wall = 0; this.mark = 0; this.open = false; $('guideclose').onclick = () => this.toggle(false); }
  show(name, [text, src], now, ms) { this.card = name; this.until = now + ms; const c = $('card'); c.replaceChildren(el('b', name), el('p', text), source(src)); c.hidden = false; }
  hide() { this.card = null; $('card').hidden = true; }
  // Called a few times a second. Places come first, then the wall, then streets; a street is told once in a session.
  update(now, q, street) {
    const p = q.onWall ? null : this.places.filter(p => ABOUT[p.name] && Math.hypot(p.x - q.x, p.z - q.z) < p.d).sort((a, b) => Math.hypot(a.x - q.x, a.z - q.z) - Math.hypot(b.x - q.x, b.z - q.z))[0];
    if (p && p !== this.at) { this.at = p; this.show(p.name, ABOUT[p.name], now, 20000); }
    else if (this.at && Math.hypot(this.at.x - q.x, this.at.z - q.z) > this.at.d + 25) { if (this.card === this.at.name) this.hide(); this.at = null; }
    if (this.card && now > this.until) this.hide(); if (this.card) return;
    if (q.onWall) { if (q.dist > this.mark) { this.mark = q.dist + 350; this.show('Muralla Romana', WALL[this.wall++ % WALL.length], now, 18000); } }
    else if (STREETS[street] && !this.told.has(street)) { this.told.add(street); this.show(street, STREETS[street], now, 16000); }
  }
  line(x, z) { const p = this.places.find(p => ABOUT[p.name]?.[2] && Math.hypot(p.x - x, p.z - z) < p.d + 35); return p && ABOUT[p.name][2]; } // what a passer-by here says about the place, in Galician
  toggle(on = !this.open) {
    this.open = on; $('guide').hidden = !on; if (!on) return; const list = $('places'); list.replaceChildren();
    const item = (name, about, place) => { const d = el('article'), h = el('h3', name); d.append(h); if (place) { if (this.found.has(name)) h.append(el('span', 'visited')); } d.append(el('p', about[0]), source(about[1])); if (place) { const b = el('button', 'Go there'); b.type = 'button'; b.onclick = () => { this.toggle(false); this.go(place.x, place.z); }; d.append(b); } list.append(d); };
    const gates = this.places.filter(p => p.gate && ABOUT[p.name]), rest = this.places.filter(p => !p.gate && ABOUT[p.name]).sort((a, b) => a.name.localeCompare(b.name, 'gl'));
    list.append(el('h2', 'The Roman wall')); WALL.forEach((a, i) => item(['Size and age', 'The stairs', 'Paseo dos Cóengos', 'What it is made of', 'A question'][i], a)); list.append(el('h2', 'Its ten gates')); for (const p of gates) item(p.name, ABOUT[p.name], p);
    list.append(el('h2', 'Places')); for (const p of rest) item(p.name, ABOUT[p.name], p); list.append(el('h2', 'Streets')); for (const [n, a] of Object.entries(STREETS)) item(n, a); list.append(el('h2', 'Festivals and other facts')); for (const t of TIPS) list.append(el('p', t)); list.scrollTop = 0; $('guideclose').focus();
  }
}
