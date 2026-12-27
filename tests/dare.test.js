import test from 'node:test'; import assert from 'node:assert/strict';
import { Dare, patience, brazen, REACH } from '../dare.js';
const DT = 1 / 10;
/** It stands at the origin; they start at `d` and do as `go(t, d)` says (metres a second towards it), looking at it or not. When does it have them, and from how far? */
const act = (D, id, d, go, { secs = 40, face = 1, busy = false } = {}) => { for (let t = 0; t < secs; t += DT) { d = Math.max(.7, d - go(t, d) * DT); if (D.watch(id, { x: 0, z: d, fx: 0, fz: -face, mx: 0, mz: 0, sees: true, busy }, DT)) return { t, d }; } return null; };
const many = f => Array.from({ length: 400 }, f), mean = a => a.reduce((x, y) => x + y, 0) / a.length;

test('walking right up to it always ends the same way, and never at the same moment', () => {
  const r = many(() => act(new Dare(), 'a', 14, () => 3.1)); assert.ok(r.every(Boolean)); const d = r.map(q => q.d); assert.ok(Math.max(...d) <= REACH && Math.min(...d) < 1.2, `${Math.min(...d)}..${Math.max(...d)}`);
  const near = d.filter(x => x < 1.5).length / 400, far = d.filter(x => x > 3.5).length / 400; assert.ok(near > .08 && near < .9, `at arm's length: ${near}`); assert.ok(far > .1, `well before: ${far}`);
});
test('somebody who keeps away from it, or leaves when it turns up, is let alone', () => {
  assert.ok(many(() => act(new Dare(), 'a', 12, () => -3.1)).every(q => !q), 'walking off'); assert.ok(many(() => act(new Dare(), 'a', 9, () => 0)).every(q => !q), 'filming it from across the room');
  assert.ok(many(() => act(new Dare(), 'a', 5, () => 0, { face: -1 })).every(q => !q), 'back turned'); assert.ok(many(() => act(new Dare(), 'a', 4, () => 0, { busy: true })).every(q => !q), 'hands full');
  assert.ok(many(() => act(new Dare(), 'a', 13, t => t < 1 ? 3.1 : -4)).every(q => !q), 'a second of walking the wrong way');
});
test('it can still be called off, by going', () => { const n = many(() => act(new Dare(), 'a', 11, (t, d) => t < 1.6 ? 3.1 : -5.4)).filter(Boolean).length / 400; assert.ok(n < .35, `${n}`); });
test('standing there staring is a dare as well, only slower', () => { const r = many(() => act(new Dare(), 'a', 4, () => 0)); assert.ok(r.every(Boolean)); assert.ok(mean(r.map(q => q.t)) > 3.5); });
test('the second time it is quicker, and the third', () => {
  const runs = [0, 1, 2].map(k => mean(many(() => { const D = new Dare(); for (let i = 0; i < k; i++) D.paid('a'); return act(D, 'a', 14, () => 3.1).t; }))); assert.ok(runs[1] < runs[0] && runs[2] < runs[1], runs.join());
  const D = new Dare(); D.paid('a'); assert.equal(D.of('b').habit, 0); assert.equal(D.bold('a'), 0);
});
test('how long it waits is anybody\'s guess', () => { const p = many(() => patience()); assert.ok(p.some(x => x < .6) && p.some(x => x > 4)); assert.ok(mean(many(() => patience(1))) < mean(p)); });
test('in front of somebody bold it has no way of backing down, but it always has something', () => {
  const w = brazen({ flee: 2, back: 1, strike: .5, sink: 1 }, .9); assert.equal(w.flee, 0); assert.equal(w.back, 0); assert.equal(w.sink, 0); assert.ok(w.strike > .5); assert.deepEqual(brazen({ flee: 1 }, 1), { flee: 1 }); const q = { flee: 1, strike: 1 }; assert.equal(brazen(q, .05), q);
});
