// Delivery rules only: no drawing, no input, no clock. A game can be built on top through `on` and `state`.
//   const run = new Deliveries({ depot: {x, z}, stops: [{name, x, z}], random });
//   run.carry(5);                 crates the current vehicle can carry
//   run.act(x, z)                 loads at the depot or unloads at a restaurant, whichever is in reach
//   run.on(e => ...)              e.type is 'load', 'deliver', 'complete' or 'order'
//   run.state()                   plain object with orders, load and totals, safe to save as JSON
export const GOODS = { tomato: 'tomatoes', greens: 'turnip greens', potato: 'potatoes', pepper: 'Padrón peppers', orange: 'oranges', apple: 'apples', lemon: 'lemons', cabbage: 'cabbages' };
// Restaurants of the old town and its edge, chosen from the 81 named ones in the map data.
export const MAIN = ['O Mercado', 'Manolo de Marce', 'O Castelo', 'El Museo', 'Mesón da Rúa', 'Campos', 'O Tentáculo', 'A Tasca', 'Las Cinco Vigas', 'Ferreiros', 'Tosar', 'Daniel', 'Antas', 'Portal 36', 'La Terraza del Méndez', 'Restaurante España'];
export class Deliveries {
  constructor({ depot, stops, random = Math.random, open = 3 }) { Object.assign(this, { depot, stops, random, open }); this.reach = 6; this.capacity = 2; this.orders = []; this.load = []; this.crates = 0; this.completed = 0; this.next = 1; this.listeners = []; while (this.orders.length < Math.min(open, stops.length)) this.order(); }
  on(f) { this.listeners.push(f); return () => { this.listeners = this.listeners.filter(g => g !== f); }; }
  emit(type, data) { const e = { type, ...data }; for (const f of this.listeners) f(e); return e; }
  order(not) { // a restaurant without an open order asks for one to six crates
    const free = this.stops.filter(s => s.name !== not && !this.orders.some(o => o.stop === s)); if (!free.length) return null;
    const stop = free[this.random() * free.length | 0], kinds = Object.keys(GOODS), wants = Array.from({ length: 1 + (this.random() * 6 | 0) }, () => kinds[this.random() * kinds.length | 0]).sort(), o = { id: this.next++, stop, wants, got: 0 }; this.orders.push(o); this.emit('order', { order: o }); return o;
  }
  loaded(o) { return this.load.filter(c => c.order === o.id).length; }
  waiting(o) { return o.wants.length - o.got - this.loaded(o); } // crates still at the market
  near(x, z) { const d = p => Math.hypot(p.x - x, p.z - z); const s = this.stops.filter(s => d(s) < this.reach).sort((a, b) => d(a) - d(b))[0]; if (d(this.depot) < (s ? d(s) : this.reach)) return { depot: true }; return s ? { stop: s, order: this.orders.find(o => o.stop === s) } : null; }
  act(x, z) {
    const n = this.near(x, z); if (!n) return null;
    if (n.depot) { let count = 0; for (const o of this.orders) for (let w = this.waiting(o); w > 0 && this.load.length < this.capacity; w--) { this.load.push({ kind: o.wants[o.got + this.loaded(o)], order: o.id }); count++; } return count ? this.emit('load', { count }) : null; }
    const o = n.order, count = o ? this.loaded(o) : 0; if (!count) return null;
    this.load = this.load.filter(c => c.order !== o.id); o.got += count; this.crates += count; const e = this.emit('deliver', { order: o, count });
    if (o.got === o.wants.length) { this.orders.splice(this.orders.indexOf(o), 1); this.completed++; this.emit('complete', { order: o }); this.order(o.stop.name); } return e;
  }
  carry(n) { this.capacity = n; const back = this.load.splice(n); return back.length; } // changing to a smaller vehicle returns the extra crates to the market
  target(x, z) { // where to go next: the nearest restaurant with crates on board, or the market
    const s = this.orders.filter(o => this.loaded(o)).map(o => o.stop).sort((a, b) => Math.hypot(a.x - x, a.z - z) - Math.hypot(b.x - x, b.z - z))[0]; return s || this.depot;
  }
  state() { return { orders: this.orders.map(o => ({ id: o.id, restaurant: o.stop.name, wants: [...o.wants], delivered: o.got })), load: this.load.map(c => ({ ...c })), capacity: this.capacity, crates: this.crates, completed: this.completed }; }
}
