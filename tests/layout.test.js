import test from 'node:test'; import assert from 'node:assert/strict';
import { ShipLayout, T, ZONE, PROP, DIRS, HIGH, STAIRS, steps } from '../ship-layout.js'; import { withSeed } from './helpers.js';
const N = 49, deck = seed => withSeed(seed, () => new ShipLayout(N).generate());
const walkable = (d, ok) => { const seen = new Set([d.spawn.x * N + d.spawn.y]), st = [...seen]; while (st.length) { const i = st.pop(), x = i / N | 0, y = i % N; DIRS.forEach(([a, b], e) => { const k = (x + a) * N + y + b; if (!seen.has(k) && ok(d.grid[x + a]?.[y + b]) && steps(d.level[i], d.level[k], e)) { seen.add(k); st.push(k); } }); } return seen; };

test('the same seed is the same ship for everybody aboard', () => {
  for (const s of [1, 42, 99991]) { const a = deck(s), b = deck(s); assert.deepEqual(a.grid, b.grid); assert.deepEqual(a.zone, b.zone); assert.deepEqual(a.prop, b.prop); assert.deepEqual(a.spawn, b.spawn); }
  assert.notDeepEqual(deck(1).grid, deck(2).grid);
});
test('nobody can be walled in: every piece of floor can be walked to from the start', () => {
  for (let s = 1; s <= 120; s++) { const d = deck(s * 7919), seen = walkable(d, t => t === T.FLOOR); let floor = 0; for (const c of d.grid) for (const t of c) if (t === T.FLOOR) floor++; assert.equal(seen.size, floor, `seed ${s * 7919}`); }
});
test('every large room can be reached, and the hold has its chair, its stair and a door', () => {
  let holds = 0; for (let s = 1; s <= 120; s++) {
    const d = deck(s * 7919), seen = walkable(d, t => t === T.FLOOR);
    for (const [x, y, w, h, z] of d.rooms) {
      if (!z) continue; assert.ok(seen.has(x * N + y), `zone ${z} cut off, seed ${s * 7919}`); if (z !== ZONE.HOLD) continue; holds++;
      const c = {}; for (let a = x; a < x + w; a++) for (let b = y; b < y + h; b++) { const p = d.prop[a * N + b]; c[p] = (c[p] || 0) + 1; } assert.equal(c[PROP.CHAIR], 1); assert.equal(c[PROP.STAIR], 1); assert.ok(c[PROP.DOOR] >= 1);
    }
  } assert.ok(holds > 110, `only ${holds} of 120 decks had a hold`);
});
test('there is always an engine room with a floor above, a stair at each end of it, and it is never a long way off', () => {
  for (let s = 1; s <= 120; s++) {
    const d = deck(s * 7919), r = d.rooms.find(q => q[4] === ZONE.ENGINE); assert.ok(r, `no engine room, seed ${s * 7919}`); let up = 0, flights = 0; for (let a = r[0]; a < r[0] + r[2]; a++) for (let b = r[1]; b < r[1] + r[3]; b++) { const l = d.level[a * N + b]; if (l === HIGH && d.grid[a][b] === T.FLOOR) up++; if (l >= STAIRS) flights++; } assert.ok(up >= 8, `${up}`); assert.ok(flights >= 2, `${flights}`);
    const D = new Map([[d.spawn.x * N + d.spawn.y, 0]]), q = [...D.keys()]; let far = Infinity; for (let h = 0; h < q.length; h++) { const i = q[h], x = i / N | 0, y = i % N; if (d.zone[i] === ZONE.ENGINE) { far = D.get(i); break; } DIRS.forEach(([a, b], e) => { const k = (x + a) * N + y + b; if (!D.has(k) && d.grid[x + a]?.[y + b] === T.FLOOR && steps(d.level[i], d.level[k], e)) { D.set(k, D.get(i) + 1); q.push(k); } }); } assert.ok(far >= 6 && far <= 20, `${far} cells, seed ${s * 7919}`); assert.equal(d.zone[d.spawn.x * N + d.spawn.y], 0);
  }
});
