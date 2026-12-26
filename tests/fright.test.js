import test from 'node:test';
import assert from 'node:assert/strict';
import { KILLS, LEADS, FITS, FINS, WAYS, LENGTH, TASTE, CRY, SATED, AFTERWARDS, MOODS, PARTS, SEG, dice, choose, clock, occasion, Track, Twitch, Face, voicing } from '../fright.js';
import { KIND } from '../gloo-voice.js';
import { render } from '../gloo-larynx.js';
import { Settings } from '../settings.js';

const WHO = Object.keys(TASTE), act = o => ({ type: 'JAW_RIP', lead: 'face', seed: 5, wait: 1, len: 4, pace: [1, 1, 1, 1, 1, 1, 1], hold: null, flip: 1, ...o });

test('every way it kills has a length, a cry and a beginning', () => {
  for (const k of KILLS) { assert.ok(LENGTH[k] > 2); assert.ok(KIND[CRY[k]]); assert.ok(FITS[k].length > 2); for (const l of FITS[k]) assert.ok(LEADS[l], `${k}: ${l}`); }
  for (const l in LEADS) assert.ok(KILLS.some(k => FITS[k].includes(l)), `${l} is never used`);
  for (const l in LEADS) assert.ok(LEADS[l].len[1] <= 3.2, `${l} keeps you waiting too long`);
  assert.deepEqual(KILLS, ['ENGULF', 'CHOKE_HANG', 'SKULL_SLAM', 'ANKLE_DRAG', 'JAW_RIP']); assert.ok(WAYS >= 3 && FINS.length === 3);
});
test('its own clock only goes forward, starts at the start and gets to the end', () => {
  const a = act({ pace: [.5, 1.5, .8, 1.3, .7, 1, 1], hold: [.3, .3] }); let last = 0; for (let t = 0; t <= 4.31; t += .01) { const u = clock(a, t); assert.ok(u >= last - 1e-9 && u <= 1); last = u; }
  assert.equal(clock(a, 0), 0); assert.ok(clock(a, 4.31) > .999); assert.ok(Math.abs(clock(a, 1.25) - clock(a, 1.45)) < 1e-9, 'it stops when it says it will'); assert.equal(a.pace.length, SEG);
});
test('the same seed moves the same way, whatever order it is asked in: everyone sees the same death', () => {
  for (const who of WHO) { const a = new Twitch(77, who, 6), b = new Twitch(77, who, 6), f = new Face(77, who, 1, 5), g = new Face(77, who, 1, 5); for (let t = 0; t < 6; t += .02) a.at(t); for (let t = 5.9; t > 0; t -= .37) { assert.deepEqual({ ...a.at(t) }, { ...b.at(t) }); assert.deepEqual({ ...f.at(t, .5).L }, { ...g.at(t, .5).L }); } assert.deepEqual(a.drops, b.drops); }
});
test('no two parts of it move together, and none of it repeats', () => {
  const T = new Twitch(9, 'unstable', 6), starts = Object.keys(PARTS).map(n => T.p[n].k.map(q => q.t.toFixed(2)).join()); assert.equal(new Set(starts).size, starts.length);
  const k = T.p.headRoll.k.map(q => q.b.toFixed(4)); assert.equal(new Set(k).size, k.length);
});
test('it stays within what its joints can be drawn doing', () => {
  for (let s = 0; s < 40; s++) for (const who of WHO) { const T = new Twitch(s, who, 6); for (let t = 0; t < 6; t += .05) { const o = T.at(t); for (const n in PARTS) assert.ok(Math.abs(o[n]) <= PARTS[n] * 2.1, `${who} ${n} ${o[n]}`); } }
});
test('it moves suddenly, and then it does not move', () => {
  const T = new Track(dice(4), 20, { gap: [.5, 1], snap: 1, drift: .05 }); let still = 0, fast = 0, n = 0; for (let t = 1; t < 19; t += 1 / 60) { const v = Math.abs(T.at(t + 1 / 60) - T.at(t)) * 60; n++; if (v < .4) still++; if (v > 6) fast++; } assert.ok(still / n > .5, `${still / n}`); assert.ok(fast > 10);
});
test('its face changes one side at a time', () => {
  let apart = 0; for (let s = 0; s < 20; s++) { const F = new Face(s, 'mimic', 1.6, 5); for (let t = 0; t < 6; t += .03) { F.at(t); if (Math.abs(F.L.brow - F.R.brow) > .3 || Math.abs(F.L.cheek - F.R.cheek) > .3) apart++; for (const k in MOODS.blank) assert.ok(Math.abs(F.L[k]) <= 1.35 && Math.abs(F.R[k]) <= 1.35); } } assert.ok(apart > 40);
});
test('a scream is several throats, never the same twice, and fewer of them on a phone', () => {
  const seen = new Set(); for (let s = 0; s < 60; s++) for (const type of KILLS) { const a = act({ seed: s * 7919, type }), v = voicing(a, 0), few = voicing(a, 0, 1); assert.equal(v[0].v, CRY[type]); assert.ok(v.length >= 3 && v.length <= 4); assert.equal(few.length, 2); for (const q of v) { assert.ok(KIND[q.v], q.v); assert.ok(q.late >= 0 && q.late < .5 && q.r > .6 && q.r < 1.6 && q.a < 1.6); } seen.add(JSON.stringify(v)); }
  assert.equal(seen.size, 300); assert.notDeepEqual(voicing(act(), 0), voicing(act(), 1));
});
test('what you were doing matters', () => {
  const a = occasion({ away: 1 }), b = occasion({ away: 0 }); assert.ok(a.behind > b.behind * 3); assert.ok(occasion({ running: true }).dash > b.dash * 2); assert.ok(occasion({ running: true }).slow < b.slow); assert.ok(occasion({ dark: true }).signal > b.signal);
  for (const c of [{}, { away: 1, running: true, dark: true, stage: 1, deaths: 9 }]) for (const v of Object.values(occasion(c))) assert.ok(v > 0 && v < 5); assert.equal(choose(['a', 'b'], n => n === 'b' ? 1 : 0, () => .5), 'b');
});
test('whoever it is being, it knows what to do afterwards', () => { for (const w of WHO) { assert.ok(AFTERWARDS[w] && SATED[w] && KIND[SATED[w][1]]); assert.ok(SATED[w][0] >= .5 && SATED[w][0] <= 1.5); } });
test('what it kills you with arrives at once, is loud, and does not clip', () => {
  const R = 22050; for (const n of ['shrill', 'guttural', 'climax', 'boom', 'crunch']) for (let i = 0; i < 4; i++) { const s = render(n, i, R); let pk = 0; for (const x of s) { assert.ok(Number.isFinite(x)); pk = Math.max(pk, Math.abs(x)); } assert.ok(pk > .4 && pk <= .97, `${n} ${pk}`); let at = 0; while (Math.abs(s[at]) < pk * .5) at++; assert.ok(at / R < .09, `${n}/${i}: ${at / R}`); }
});
test('the loudness of it is yours to set', () => { const s = new Settings(null); assert.equal(s.get('fright'), 1); assert.equal(s.get('sudden'), true); s.set('fright', 0); s.set('sudden', false); assert.equal(s.get('fright'), 0); assert.equal(s.get('sudden'), false); });
