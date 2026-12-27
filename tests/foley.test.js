import test from 'node:test';
import assert from 'node:assert/strict';
import { FOLEY_NAMES, SOUNDS, RECORDINGS, Foley, render, surface } from '../gloo-foley.js';

/** Just enough of a browser's audio to see what would have been played, from where and how loud. */
function rig(o = {}) {
  const param = v => ({ value: v, setTargetAtTime() {} }), node = extra => ({ connect() {}, disconnect() {}, ...extra }), made = [];
  const ctx = { currentTime: 10, createBuffer: (c, n, r) => ({ duration: n / r, copyToChannel() {} }), createGain: () => node({ gain: param(1) }), createBiquadFilter: () => { const f = node({ frequency: param(0), Q: param(0) }); made.push(f); return f; }, createBufferSource: () => node({ playbackRate: param(1), start() {}, stop() {} }), createPanner: () => { const p = node({ positionX: param(0), positionY: param(0), positionZ: param(0) }); made.push(p); return p; } };
  const cam = { position: { x: 0, y: 1.46, z: 0 }, matrixWorld: { elements: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 1.46, 0, 1] } }, splashes = [];
  const g = { camera: cam, audio: { ctx, master: node(), verb: null, splash: () => splashes.push(1) }, voice: { hearFrom: o.hear || ((x, z) => ({ x, z, d: Math.hypot(x, z), bends: 0 })) }, world: { zoneAt: () => o.zone ?? 0, stairsAt: () => false }, scares: { touched() { g.touched = true; } }, water: 0,
    monster: { form: { human: 0, melt: 0 }, group: { visible: true }, hidden: false, hushed: false, silent: false, speed: 1.5, dist: () => 5 } };
  const f = new Foley(g); f.started = true; f.rate = 8000; f.takes = 1; for (const n of FOLEY_NAMES) f.store(n, 0, render(n, 0, 8000)); const heard = []; f.on = v => heard.push({ ...v, lp: made.filter(m => m.Q).at(-1).frequency.value, p: made.filter(m => m.positionX).at(-1) }); return { f, g, ctx, heard, splashes };
}
const limb = (id, arm = true) => ({ id, arm });

test('every sound is really made: finite, audible, not clipped, the same twice, and dies away', () => {
  for (const n of FOLEY_NAMES) for (const v of [0, 3]) {
    const a = render(n, v, 16000), b = render(n, v, 16000); assert.deepEqual(a, b); let p = 0, tail = 0; for (let i = 0; i < a.length; i++) { assert.ok(Number.isFinite(a[i])); p = Math.max(p, Math.abs(a[i])); if (i > a.length - 40) tail = Math.max(tail, Math.abs(a[i])); }
    assert.ok(p > .15 && p <= 1.01, `${n}: peak ${p}`); assert.ok(tail < .06, `${n} is cut off`);
  }
  assert.equal(render('nothing'), null); assert.notDeepEqual(render('claw-panel', 0), render('claw-panel', 1)); for (const n in RECORDINGS) assert.ok(SOUNDS[n]);
});
test('a claw overhead is heard from overhead, and one to the right from the right', () => {
  const { f, heard } = rig(); f.play('claw-panel', { x: 0, y: 4.4, z: -.5 }, 1); f.play('claw-panel', { x: 6, y: 1.46, z: 0 }, 1);
  assert.ok(heard[0].p.positionY.value > 1.8); assert.ok(Math.abs(heard[1].p.positionX.value - 2) < .01 && Math.abs(heard[1].p.positionY.value) < .01);
});
test('nearer is louder and clearer; far enough away is nothing', () => {
  const { f, heard } = rig(); for (const z of [-20, -12, -6, -1]) f.play('claw-panel', { x: 0, y: 4.4, z }, 1, { far: 26 });
  for (let i = 1; i < heard.length; i++) { assert.ok(heard[i].g > heard[i - 1].g * 1.2); assert.ok(heard[i].lp > heard[i - 1].lp); } assert.equal(f.play('claw-panel', { x: 0, y: 4.4, z: -40 }, 1, { far: 26 }), false);
});
test('round a corner it is duller, quieter, and comes from the corner', () => {
  const open = rig(), shut = rig({ hear: () => ({ x: 4, z: 0, d: 8, bends: 1 }) }), q = { x: 4, y: 1.46, z: -4 * Math.sqrt(3) }; open.f.play('foot-soft', q, 1); shut.f.play('foot-soft', q, 1);
  assert.ok(shut.heard[0].g < open.heard[0].g * .7); assert.ok(shut.heard[0].lp < open.heard[0].lp * .5); assert.ok(shut.heard[0].p.positionX.value > 1.99);
});
test('what it treads on is what you hear', () => {
  const w = z => ({ zoneAt: () => z, stairsAt: () => false }); assert.equal(surface(w(0), 0, 0, 'floor'), 'carpet'); assert.equal(surface(w(2), 0, 0, 'floor'), 'lino'); assert.equal(surface(w(5), 0, 0, 'floor'), 'steel'); assert.equal(surface(w(0), 0, 0, 'ceil'), 'panel'); assert.equal(surface(w(6), 0, 0, 'ceil'), 'steel'); assert.equal(surface(w(5), 0, 0, 'wall'), 'steel');
  const a = rig(), b = rig({ zone: 6 }); a.f.contact(limb('big'), 'ceil', .6, { x: 0, y: 4.4, z: -2 }); b.f.contact(limb('legR', false), 'floor', .6, { x: 0, y: 0, z: -2 }); assert.ok(a.heard.some(v => v.name === 'claw-panel')); assert.ok(b.heard.some(v => v.name === 'foot-steel')); assert.ok(a.g.touched);
});
test('it is silent when it means to be, and one limb cannot stutter', () => {
  const { f, g, heard, ctx } = rig(), q = { x: 0, y: 4.4, z: -2 }; g.monster.hushed = true; f.contact(limb('top'), 'ceil', 1, q); f.leave(limb('top'), 'ceil', q); assert.equal(heard.length, 0);
  g.monster.hushed = false; f.contact(limb('top'), 'ceil', 1, q); const n = heard.length; assert.ok(n > 0); f.contact(limb('top'), 'ceil', 1, q); assert.equal(heard.length, n); ctx.currentTime += .2; f.contact(limb('top'), 'ceil', 1, q); assert.ok(heard.length > n);
  g.monster.form.human = 1; ctx.currentTime += 1; const k = heard.length; f.contact(limb('legR', false), 'floor', 1, q); assert.equal(heard.length, k, 'the passenger has shoes on');
});
test('there is a limit to how much can be heard at once, and the nearest wins', () => {
  const { f, heard } = rig(); for (let i = 0; i < 40; i++) f.play('claw-panel', { x: 0, y: 4.4, z: -15 }, 1, { far: 26 }); assert.ok(f.live.length <= f.max); assert.equal(f.play('claw-panel', { x: 0, y: 4.4, z: 0 }, 1), true); assert.ok(f.live.length <= f.max); assert.ok(heard.at(-1).g > .2);
});
