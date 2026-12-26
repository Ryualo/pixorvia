import test from 'node:test'; import assert from 'node:assert/strict';
import { Memory, LIMITS } from '../gloo-memory.js';
const see = (m, who, o = {}, secs = 1) => { for (let t = 0; t < secs; t += .25) { m.t += .25; m.notice(who, { x: 0, z: 0, cell: 10, sight: true, d: 10, speed: 0, fx: 0, fz: 1, torch: false, nook: false, others: 0, busy: false, hunted: false, dt: .25, ...o }); } };

test('a stranger is average, and habits are learned from what was seen', () => { const m = new Memory(), before = m.trait('a', 'run'); see(m, 'a', { speed: 5 }, 40); see(m, 'b', { speed: 1 }, 40); assert.ok(m.trait('a', 'run') > .8); assert.ok(m.trait('b', 'run') < before + .01); });
test('what it only heard teaches it nothing about torches or company', () => { const m = new Memory(), t = m.trait('a', 'torch'); see(m, 'a', { sight: false, torch: true, others: 3 }, 60); assert.equal(m.trait('a', 'torch'), t); });
test('a hiding place used again and again becomes suspicious, and less so once found empty', () => {
  const m = new Memory(); assert.equal(m.suspects(10), 0); see(m, 'a', { nook: true }, 8); const once = m.suspects(10); see(m, 'a', { nook: true }, 40); const often = m.suspects(10); assert.ok(often > once && once > 0); m.looked(10); assert.ok(m.suspects(10) < often * .5);
});
test('it remembers a way out only after seeing it used more than once', () => { const m = new Memory(); m.lost('a', 5, 6, 'corner'); assert.equal(m.escapeFrom('a', 5), -1); m.lost('a', 5, 6, 'corner'); assert.equal(m.escapeFrom('a', 5), 6); assert.equal(m.escapeFrom('b', 5), -1); assert.equal(m.ploy('a'), 'corner'); });
test('going to look at a noise makes you curious; running from it makes you jumpy', () => {
  const m = new Memory(); for (const [who, end] of [['c', 4], ['j', 40]]) for (let k = 0; k < 6; k++) { see(m, who, { x: 20, cell: 20 }, .5); assert.ok(m.test(who, 0, 0)); see(m, who, { x: 20 + (end - 20) / 2, cell: 21 }, .5); see(m, who, { x: end, cell: 22 }, 1); }
  assert.ok(m.trait('c', 'curious') > m.trait('j', 'curious') + .3); assert.ok(m.trait('j', 'jumpy') > m.trait('c', 'jumpy') + .3);
});
test('memory stays small however long the crossing', () => { const m = new Memory(); for (let i = 0; i < 4000; i++) { const w = 'p' + i % 20; m.t += 1; see(m, w, { cell: i % 700 }, .25); m.lost(w, i % 300, i % 300 + 1, 'hide'); m.hear('knock', i, i, i); m.looked(i); m.outcome('d' + i, 1); m.tick(1); }
  assert.ok(m.people.size <= LIMITS.people); assert.ok(m.noises.length <= LIMITS.noises); assert.ok(m.searched.size <= LIMITS.searched); assert.ok(m.deeds.size <= LIMITS.deeds); for (const p of m.people.values()) { assert.ok(p.spots.size <= LIMITS.spots); assert.ok(p.exits.size <= LIMITS.exits); } });
test('a new deck keeps the acquaintance and forgets the places; a new session forgets everybody', () => { const m = new Memory(); see(m, 'a', { speed: 5 }, 40); const run = m.trait('a', 'run'); m.newDeck(); assert.equal(m.trait('a', 'run'), run); assert.equal(m.haunts('a').length, 0); m.clear(); assert.equal(m.people.size, 0); });
test('somebody who drops out and comes back is still themselves', () => { const m = new Memory(); see(m, 'old', { speed: 5 }, 40); const run = m.trait('old', 'run'); m.rename('old', 'new'); assert.equal(m.trait('new', 'run'), run); assert.equal(m.people.size, 1); });
