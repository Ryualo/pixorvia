import test from 'node:test'; import assert from 'node:assert/strict';
import { Link, packet, unpack, secretOf, seal, unseal, BROKERS } from '../relay.js';

/** Two ends and a board between them that loses, repeats and shuffles. Its own clock, so that no test waits for one. */
function pair({ lose = 0, twice = 0, shuffle = 0, seed = 7 } = {}) {
  let t = 0, r = seed; const rnd = () => (r = (r * 16807) % 2147483647) / 2147483647, air = [], o = { clock: () => t }, ends = {};
  const post = to => q => { if (rnd() < lose) return; const put = () => air.push({ at: t + 40 + rnd() * shuffle, to, q: JSON.stringify(q) }); put(); if (rnd() < twice) put(); };
  ends.a = new Link('B', 's1', post('b'), o); ends.b = new Link('A', 's1', post('a'), o); for (const e of [ends.a, ends.b]) { e.got = []; e.on('data', d => e.got.push(d)); e.start(); clearInterval(e.timer); }
  const run = ms => { for (const end = t + ms; t < end;) { t += 25; for (const p of air.filter(p => p.at <= t).sort((x, y) => x.at - y.at)) { air.splice(air.indexOf(p), 1); ends[p.to].take(JSON.parse(p.q)); } if (t % 50 === 0) { ends.a.tick(); ends.b.tick(); } } };
  return { ...ends, run, cut() { air.length = 0; lose = 1; } };
}
const nums = l => l.got.filter(m => m.t === 'x').map(m => m.i), upto = n => Array.from({ length: n }, (_, i) => i);

test('on a good night everything arrives, once and in order, both ways', () => { const p = pair(); for (let i = 0; i < 200; i++) { p.a.send({ t: 'x', i }); p.b.send({ t: 'x', i }); p.run(25); } p.run(500); assert.deepEqual(nums(p.a), upto(200)); assert.deepEqual(nums(p.b), upto(200)); });
test('on a bad one it still does', () => { for (let seed = 1; seed < 9; seed++) { const p = pair({ lose: .2, twice: .1, shuffle: 160, seed }); for (let i = 0; i < 300; i++) { p.a.send({ t: 'x', i }); if (i % 3 === 0) p.b.send({ t: 'x', i: i / 3 }); p.run(25); } p.run(9000); assert.deepEqual(nums(p.b), upto(300), `seed ${seed}`); assert.deepEqual(nums(p.a), upto(100), `seed ${seed}`); assert.ok(p.a.sent.size < 5, 'what has arrived is let go of'); } });
test('the last thing said is not lost because nothing was said after it', () => { for (let seed = 1; seed < 20; seed++) { const p = pair({ lose: .5, seed }); p.a.send({ t: 'x', i: 0 }); p.run(14000); assert.deepEqual(nums(p.b), [0], `seed ${seed}`); } });
test('only the latest of where somebody is gets sent, and nothing else is thrown away', () => { const p = pair(); p.a.flushed = 1e9; for (let i = 0; i < 5; i++) { p.a.send({ t: 's', id: 'A', x: i }); p.a.send({ t: 's', id: 'C', x: i }); p.a.send({ t: 'x', i }); } p.run(200); assert.equal(p.b.got.filter(m => m.t === 's').length, 2); assert.ok(p.b.got.filter(m => m.t === 's').every(m => m.x === 4)); assert.deepEqual(nums(p.b), upto(5)); });
test('a line that has gone quiet is noticed, a quiet one that is still there is not', () => { const p = pair(); let n = 0; p.a.on('close', () => n++); p.run(120000); assert.ok(p.a.open && p.b.open); p.cut(); p.run(10000); assert.ok(p.a.open); p.run(10000); assert.ok(p.a.shut && p.b.shut); p.a.close(); assert.equal(n, 1); });
test('saying goodbye is heard, with whatever was said just before', () => { const p = pair(); p.a.send({ t: 'x', i: 0 }); p.a.close(); p.run(500); assert.deepEqual(nums(p.b), [0]); assert.ok(p.b.shut); });
test('notes for somebody else, or that make no sense, are left alone', () => { const p = pair(); for (const q of [{}, { s: 'other', k: 'm', n: 0, m: [{ t: 'x', i: 9 }] }, { s: 's1', k: 'm', n: 'a', m: [1] }, { s: 's1', k: 'm', n: 0, m: 'x' }, { s: 's1', k: 'm', n: -4, m: [] }, { s: 's1', k: 'again' }]) p.b.take(q); p.a.send({ t: 'x', i: 0 }); p.run(3000); assert.deepEqual(nums(p.b), [0]); });

test('packets come apart as they were put together, however the socket cuts them', () => {
  const big = new Uint8Array(20000).map((_, i) => i), all = [packet(0xC0, []), packet(0x30, [0, 1, 65], big), packet(0x30, [0, 1, 66], new Uint8Array(125)), packet(0xD0, [])], whole = Uint8Array.from(all.flatMap(p => [...p]));
  for (const cut of [1, 2, 3, 127, 5000, 1e6]) { let left = new Uint8Array(); const got = []; for (let i = 0; i < whole.length; i += cut) { const n = whole.slice(i, i + cut), b = new Uint8Array(left.length + n.length); b.set(left); b.set(n, left.length); const [o, l] = unpack(b); got.push(...o.map(([t, d]) => [t, d.length])); left = l; } assert.deepEqual(got, [[0xC0, 0], [0x30, 20003], [0x30, 128], [0xD0, 0]]); assert.equal(left.length, 0); }
  assert.throws(() => unpack(new Uint8Array(12).fill(255)));
});
test('without the room ID it is noise', async () => {
  const a = await secretOf('AAAAA'), b = await secretOf('AAAAB'); assert.notEqual(a.topic, b.topic); assert.ok(!a.topic.includes('AAAAA')); const w = await seal(a.key, { name: 'ANNA' }); assert.ok(!new TextDecoder().decode(w).includes('ANNA')); assert.deepEqual(await unseal(a.key, w), { name: 'ANNA' }); assert.equal(await unseal(b.key, w), null); w[20] ^= 1; assert.equal(await unseal(a.key, w), null); assert.equal(await unseal(a.key, new Uint8Array(3)), null);
  assert.ok(BROKERS.length > 1 && BROKERS.every(u => u.startsWith('wss://')));
});
