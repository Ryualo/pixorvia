import test from 'node:test'; import assert from 'node:assert/strict'; import { Feet, leg, stride, Balance, Habits, HABITS, POSES } from '../passenger.js'; import { dice } from '../fright.js';
const near = (a, b, e, m) => assert.ok(Math.abs(a - b) <= e, `${m || ''} ${a} vs ${b}`);
/** Walk a body about and see that no shoe moves while it is down. path(t) → [x, z, yaw] */
function walk(path, secs, fps = 60) {
  const F = new Feet(), land = []; let was = null, slid = 0, steps = 0, both = 0, n = 0, far = 0; F.onLand = f => { steps++; land.push(f.s); };
  for (let t = 0; t < secs; t += 1 / fps) { const [x, z, yaw] = path(t); F.tick(1 / fps, x, z, yaw); const now = F.f.map(f => ({ ...f })); if (was) now.forEach((f, i) => { if (f.on && was[i].on) slid = Math.max(slid, Math.hypot(f.x - was[i].x, f.z - was[i].z)); }); for (const f of now) { assert.ok([f.x, f.z, f.yaw, f.up, f.pitch].every(Number.isFinite)); if (f.on) far = Math.max(far, Math.hypot(f.x - x, f.z - z)); } if (!now[0].on && !now[1].on) both++; n++; was = now; }
  return { slid, steps, land, air: both / n, far, F };
}
test('a shoe that is down stays down: at any speed, any frame rate, forwards, backwards and round corners', () => {
  for (const fps of [24, 60, 144]) for (const v of [.3, .8, 1.2, 2, 3.2, 4.6]) for (const back of [0, Math.PI]) { const r = walk(t => [0, v * t, back], 8, fps); assert.ok(r.slid < 1e-9, `${v} m/s at ${fps}: slid ${r.slid}`); assert.ok(r.steps > 8 * v * .6, `${v} m/s took ${r.steps} steps`); assert.ok(r.far < .62, `${v} m/s: a shoe was ${r.far} m away`); }
  const r = walk(t => [2 * Math.cos(t * .6), 2 * Math.sin(t * .6), -t * .6], 12); assert.ok(r.slid < 1e-9 && r.steps > 15);
});
test('left, right, left, right', () => { for (const v of [.6, 1.2, 2.4, 4]) { const { land } = walk(t => [0, v * t, 0], 10); for (let i = 1; i < land.length; i++) assert.notEqual(land[i], land[i - 1], `${v} m/s step ${i}`); } });
test('walking, there is always a foot on the deck; running, there is not', () => { assert.equal(walk(t => [0, 1.1 * t, 0], 8).air, 0); assert.ok(walk(t => [0, 4.4 * t, 0], 8).air > .1); assert.ok(stride(4).half > stride(1).half); });
test('standing still it stands still, and when it stops both feet end up under it', () => {
  assert.equal(walk(() => [0, 0, .4], 10).steps, 0); const { F } = walk(t => [0, 1.2 * Math.min(t, 3.37), 0], 6); for (const f of F.f) { assert.ok(f.on); near(f.x, f.s * .104, .07); near(f.z, 1.2 * 3.37, .08); }
});
test('to turn round it has to take steps', () => { const r = walk(t => [0, 0, Math.min(Math.PI, t * 2.2)], 5); assert.ok(r.steps >= 4, `${r.steps}`); assert.ok(r.slid < 1e-9); for (const f of r.F.f) assert.ok(Math.abs(Math.atan2(Math.sin(f.yaw - Math.PI), Math.cos(f.yaw - Math.PI))) < .5); });
test('stopped in the middle of a step, it stays there on one leg', () => { const F = new Feet(); let t = 0, z = 0; for (; t < 2 || F.f.every(f => f.on); t += 1 / 60) F.tick(1 / 60, 0, z += 1.2 / 60, 0); for (let i = 0; i < 30; i++) F.tick(1 / 60, 0, z, 0, 0); const f = F.f.find(q => !q.on), was = { ...f }; assert.ok(f); for (let i = 0; i < 120; i++) F.tick(1 / 60, 0, z, 0, 0); assert.deepEqual({ ...f }, was); for (let i = 0; i < 60; i++) F.tick(1 / 60, 0, z, 0, 1); assert.ok(F.f.every(q => q.on)); });
test('put somewhere else, its feet are there too', () => { const F = new Feet(); F.tick(1 / 60, 0, 0, 0); F.tick(1 / 60, 40, -12, 1); for (const f of F.f) assert.ok(f.on && Math.hypot(f.x - 40, f.z + 12) < .2); });
test('the leg reaches the shoe, and the knee goes forwards', () => {
  const t = [.02, -.455, .015], u = [0, -.405, -.025], r = dice(7);
  for (let i = 0; i < 400; i++) {
    const D = [(r() - .5) * .3, -.62 - r() * .2, (r() - .5) * .5]; if (Math.hypot(...D) > .858) continue; const { q, bend, short } = leg(t, u, D, [0, 0, 1]), c = Math.cos(bend), s = Math.sin(bend), v = [t[0] + u[0], t[1] + u[1] * c - u[2] * s, t[2] + u[1] * s + u[2] * c];
    for (let k = 0; k < 3; k++) near(q[k * 3] * v[0] + q[k * 3 + 1] * v[1] + q[k * 3 + 2] * v[2], D[k], 1e-6); assert.equal(short, 0); assert.ok(bend > -.1, `bend ${bend}`);
    const knee = [0, 1, 2].map(k => q[k * 3] * t[0] + q[k * 3 + 1] * t[1] + q[k * 3 + 2] * t[2]), along = (knee[1] * D[1] + knee[2] * D[2]) / (D[1] ** 2 + D[2] ** 2); assert.ok(knee[2] - D[2] * along > -.03, 'backwards knee');
  }
  assert.ok(leg(t, u, [0, -1.2, 0], [0, 0, 1]).short > .3); assert.ok(leg(t, u, [0, -1.2, 0], [0, 0, 1]).q.every(Number.isFinite));
});
test('on a deck that leans it leans the other way, late, and too far', () => { const B = new Balance(); B.tick(1 / 60, .15, 0); assert.ok(B.x > -.01); let least = 0; for (let i = 0; i < 600; i++) { B.tick(1 / 60, .15, 0); least = Math.min(least, B.x); } near(B.x, -.135, .003); assert.ok(least < -.14); });
test('it is never idle for long, and it is caught out: the same thing twice, or stuck half way', () => {
  const H = new Habits(dice(11)), did = []; let quiet = 0, most = 0, cur = null, stuck = 0; for (let t = 0; t < 1200; t += 1 / 30) { const o = H.tick(1 / 30); if (o) { quiet = 0; assert.ok(o.k >= 0 && o.k <= 1); for (const a of [o.near, o.far, o.head]) if (a) assert.ok(a.every(Number.isFinite)); } else most = Math.max(most, quiet += 1 / 30); if (H.now && H.now !== cur) { did.push(H.now); if (H.now.jammed) stuck++; } cur = H.now; }
  assert.ok(most < 5, `${most}`); assert.equal(new Set(did.map(d => d.name)).size, Object.keys(HABITS).length); assert.ok(stuck > 5); assert.ok(did.some((d, i) => i && did[i - 1].name === d.name && did[i - 1].full === d.full && did[i - 1].s === d.s));
  const W = new Habits(dice(3)); for (let t = 0; t < 200; t += 1 / 30) { W.tick(1 / 30, true); if (W.now) assert.ok(HABITS[W.now.name].walk); }
});
test('everything it can be told to do can be done at any moment', () => { for (const n in POSES) for (let t = 0; t < 12; t += .05) for (const v of Object.values(POSES[n](t))) assert.ok([].concat(v).every(Number.isFinite), n); });
