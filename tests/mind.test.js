import test from 'node:test'; import assert from 'node:assert/strict';
import { Mind, PERSONAS } from '../gloo-mind.js'; import { Memory } from '../gloo-memory.js'; import { withSeed } from './helpers.js';
const live = (seed, habits, secs, c = {}) => withSeed(seed, () => { const mem = new Memory(), m = new Mind(mem), p = mem.of('a'); for (const h in habits) { p.habit[h] = habits[h]; p.sure[h] = 1; } const sum = Object.fromEntries(PERSONAS.map(k => [k, 0])), log = []; for (let t = 0; t < secs; t++) { m.tick(1); if (m.become(1, { act: 3, lit: .4, party: 1, apart: 1, contact: .5, ...c })) log.push(t); for (const k of PERSONAS) sum[k] += m.self[k] / secs; } return { m, sum, log }; });
const mean = (habits, k, c) => { let s = 0; for (let i = 1; i <= 24; i++) s += live(i, habits, 900, c).sum[k]; return s / 24; };

test('character is always a mixture that adds up', () => { const { m } = live(3, {}, 600); let s = 0; for (const p of PERSONAS) { assert.ok(m.self[p] >= 0); s += m.self[p]; } assert.ok(Math.abs(s - 1) < .01); });
test('character changes over minutes: not never, not constantly', () => { for (let i = 1; i <= 12; i++) { const { log } = live(i, {}, 3600); assert.ok(log.length >= 4 && log.length <= 60, `${log.length} changes in an hour`); for (let k = 1; k < log.length; k++) assert.ok(log[k] - log[k - 1] >= 30); } });
test('no single character takes over for good', () => { for (let i = 1; i <= 12; i++) { const { sum } = live(i, { curious: 1 }, 7200); assert.ok(Math.max(...Object.values(sum)) < .7, JSON.stringify(sum)); } });
test('what you are like shapes what it becomes', () => { assert.ok(mean({ curious: 1 }, 'mimic') > mean({ curious: 0 }, 'mimic') * 1.3); assert.ok(mean({ lookBack: 1 }, 'observer') > mean({ lookBack: 0 }, 'observer') * 1.3); assert.ok(mean({ jumpy: 1 }, 'deceiver') > mean({ jumpy: 0 }, 'deceiver') * 1.3); });
test('it does not keep doing the same thing, and learns what is not worth doing', () => withSeed(5, () => {
  const m = new Mind(new Memory()), w = () => ({ aa: 1, bb: 1, cc: 1 }); let same = 0, last = ''; for (let i = 0; i < 600; i++) { const k = m.decide('x', w()); if (k === last) same++; last = k; } assert.ok(same / 600 < .25, `repeated ${same} of 600`);
  let bad = 0; for (let i = 0; i < 600; i++) { const k = m.decide('y', w()); m.resolve('y', k, k === 'aa' ? -1 : 1); if (i > 100 && k === 'aa') bad++; } assert.ok(bad / 500 < .27, `still chose it ${bad} of 500`);
}));
test('impossible options are never chosen, and having none is not an error', () => { const m = new Mind(); assert.equal(m.decide('z', { a: 0, b: 0 }), null); for (let i = 0; i < 50; i++) assert.equal(m.decide('z', { a: 0, b: .01 }), 'b'); });
test('company turning up makes it think again', () => { const m = new Mind(), was = { people: 1, seen: true, speed: 1, lit: false, dark: false }; assert.ok(m.doubt(was, { ...was, people: 3, lost: 0 }, 3) > m.doubt(was, { ...was, lost: 0 }, 3) + .15); });
