import test from 'node:test'; import assert from 'node:assert/strict';
import { KILLS, LEADS, FITS, WAYS, TAIL, plan, length, clock, suits } from '../kill-plan.js'; import { PERSONAS } from '../gloo-mind.js'; import { seeded } from './helpers.js';
const at = o => ({ x: 5, z: 7, yaw: 1, room: 3, high: 2.6, self: {}, volatile: .2, past: [], ...o }), many = (n, o, want, seed = 1) => { const r = seeded(seed), c = at(o); return Array.from({ length: n }, () => plan(c, want, r)); };
const share = (l, k, v) => l.filter(a => a[k] === v).length / l.length;

test('every kill, lead-in and ending is one it can really do, and all of them turn up', () => {
  const L = many(4000, { high: 4.4 }).concat(many(1500, { high: 2.6 }, {}, 2)); for (const a of L) { assert.ok(FITS[a.type].includes(a.lead)); assert.ok(a.way in WAYS[a.type]); }
  for (const k of KILLS) { assert.ok(share(L, 'type', k) > .05, k); for (const w in WAYS[k]) assert.ok(L.some(a => a.type === k && a.way === w), w); } for (const l in LEADS) if (l !== 'leap') assert.ok(L.some(a => a.lead === l), l);
});
test('it does not repeat itself', () => { const L = many(3000, {}); let type = 0, lead = 0, both = 0; for (let i = 1; i < L.length; i++) { if (L[i].type === L[i - 1].type) type++; if (L[i].lead === L[i - 1].lead) lead++; if (L[i].type === L[i - 1].type && L[i].lead === L[i - 1].lead) both++; } assert.ok(type / L.length < .06, `${type}`); assert.ok(lead / L.length < .06, `${lead}`); assert.ok(both / L.length < .01); });
test('it never does anything there is no room for', () => { for (const a of many(3000, { room: 1, high: 2.6 })) { assert.ok((LEADS[a.lead].room || 0) <= 1, a.lead); assert.notEqual(a.way, 'away'); assert.notEqual(a.lead, 'above'); } for (const a of many(1500, { high: 6 })) assert.notEqual(a.way, 'roof'); });
test('who it is tonight shows', () => { const only = p => many(2500, { self: Object.fromEntries(PERSONAS.map(q => [q, q === p ? .8 : .03])), high: 4.4 }); const A = only('aggressor'), S = only('stalker'), M = only('mimic'); assert.ok(share(A, 'lead', 'sudden') > share(S, 'lead', 'sudden') * 2); assert.ok(share(S, 'lead', 'hush') > share(A, 'lead', 'hush') * 2); assert.ok(share(M, 'lead', 'guise') > share(S, 'lead', 'guise') * 1.5); assert.ok(share(A, 'type', 'SKULL_SLAM') > share(S, 'type', 'SKULL_SLAM') * 1.4); const mean = l => l.reduce((s, a) => s + a.len, 0) / l.length; assert.ok(mean(A) < mean(S)); });
test('so does what it was doing when it got you', () => { const plain = many(2500, { high: 4.4 }), c = many(2500, { high: 4.4, now: { style: 'ceiling' } }), h = many(2500, { now: { human: 1 } }); assert.ok(share(c, 'lead', 'above') > share(plain, 'lead', 'above') * 2); assert.ok(share(h, 'lead', 'guise') > .2); assert.ok(suits('hush', { away: 1 }) > suits('hush', { away: 0 }) * 2); assert.ok(suits('blink', { away: 1 }) < suits('blink', { away: 0 })); });
test('time only goes forwards, reaches the end, and is over in good time', () => { for (const a of many(600, { self: { unstable: .8 }, volatile: 1 })) { let last = 0; for (let t = 0; t <= a.len + 1; t += .02) { const u = clock(a, t); assert.ok(u >= last - 1e-9 && u <= 1); last = u; } assert.equal(last, 1); const L = length(a); assert.ok(L > 3.5 && L < 9, `${L}`); assert.ok(clock(a, L - TAIL - a.wait) > .999); } });
test('it survives being sent to the others', () => { for (const a of many(50, {})) { const b = JSON.parse(JSON.stringify(a)); assert.equal(length(b), length(a)); assert.equal(clock(b, 1.3), clock(a, 1.3)); assert.ok(JSON.stringify(a).length < 420); assert.ok(Number.isInteger(a.seed)); } });
test('asked for a particular one, that is what you get', () => { for (const t of KILLS) for (const l of FITS[t]) for (const w in WAYS[t]) { const a = plan(at({}), { type: t, lead: l, way: w }, seeded(3)); assert.deepEqual([a.type, a.lead, a.way], [t, l, w]); } for (const a of many(200, {}, { lead: 'leap' })) assert.ok(FITS[a.type].includes('leap')); });

test('coming round lasts about ten seconds, only ever gets better, and then it is over', async () => {
  const { left, LASTS } = await import('../aftermath.js'); let was = 2; for (let t = 0; t <= LASTS + 1; t += .25) { const q = left(t); assert.ok(q <= was && q >= 0 && q <= 1); was = q; }
  assert.equal(left(0), 1); assert.equal(left(LASTS), 0); assert.equal(left(LASTS + 60), 0); assert.ok(left(LASTS / 2) < .5, 'most of it is gone by the middle');
});

test('the sound of it never piles up, and says so when it has no voice', async () => {
  const { KillSound } = await import('../kill-sound.js'); const param = () => new Proxy({ value: 0 }, { get: (o, k) => k in o ? o[k] : () => {} });
  const node = () => new Proxy({}, { get: (o, k) => o[k] ??= ['gain', 'frequency', 'Q', 'playbackRate'].includes(k) ? param() : () => {}, set: (o, k, v) => (o[k] = v, true) }); let made = 0;
  const ctx = new Proxy({ currentTime: 0, sampleRate: 800, createBuffer: (c, n) => ({ getChannelData: () => new Float32Array(n) }), createOscillator: () => (made++, node()) }, { get: (o, k) => k in o ? o[k] : k.startsWith?.('create') ? node : undefined });
  const real = globalThis.setTimeout; globalThis.setTimeout = () => 0; try {
    const S = new KillSound({ audio: { ctx, master: node(), lim: node(), muffle: node() } }); assert.equal(S.cry('scream', 0, 1), false, 'no voice yet: the caller has to howl instead');
    for (let i = 0; i < 60; i++) S.hit(1.2, { bone: true, wet: true, deck: true }); assert.equal(S.n, 12); const n = made; S.hit(2); assert.equal(made, n, 'the thirteenth is not made at all'); S.stop();
  } finally { globalThis.setTimeout = real; }
});
