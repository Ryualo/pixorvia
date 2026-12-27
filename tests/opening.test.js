import test from 'node:test'; import assert from 'node:assert/strict';
import { TASKS, STRANDS, planCrossing, Logbook } from '../crossing.js';
import { STAGES, ENCOUNTER, PURSUIT, PATIENCE, planOpening, evidenceOf, carried, prelude, aboard, COMPANY, LOOSE, loose, catchUp, Encounter, Casebook, openQuestions } from '../opening.js';
import { BRIEFING, STEPS, ACTS, EVIDENCE, QUESTIONS, PAGE_RAISES, PEOPLE, PAPER } from '../story.js';
import { Settings, RANGE, SCALE } from '../settings.js';
import { readFor, spokenPart } from '../comms.js';
const store = () => { const m = new Map(); return { getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, v) }; };
const every = f => { for (let s = 0; s < 400; s++) { const p = planCrossing(s * 7919, { first: s % 3 === 0 }); f(p, planOpening(p)); } };

test('the first act is the same first act for everybody in the room', () => every((p, o) => assert.deepEqual(o, planOpening(planCrossing(p.seed, { first: p.night === 'calm', strand: p.strand })))));
test('the first act still asks for everything it used to, only in order', () => every((p, o) => {
  assert.deepEqual(o.stages.map(s => s.id), STAGES); const total = {}; for (const s of o.stages) for (const t of s.tasks) { assert.ok(TASKS[t.id] && t.need >= 1, `${s.id} ${t.id} ${t.need}`); total[t.id] = (total[t.id] || 0) + t.need; }
  for (const t of p.acts[1]) assert.equal(total[t.id], t.need, t.id); for (const s of o.stages) for (const t of s.tasks) if (TASKS[t.id].prop) assert.ok(Math.max(...o.stages.flatMap(q => q.tasks).filter(q => q.id === t.id).map(q => q.spawn)) >= total[t.id], t.id);
}));
test('what you find is three different things and all of them are written', () => every((p, o) => { assert.equal(new Set(o.evidence.defects).size, 3); for (const [t, i] of [['manifest', 0], ['cctv', 0], ['defect', 0], ['defect', 1], ['defect', 2]]) assert.ok(EVIDENCE[evidenceOf(o, t, i)]); assert.equal(evidenceOf(o, 'valve', 0), null); }));
test('nights do not all turn up the same things', () => { const seen = new Set(); every((p, o) => seen.add(JSON.stringify(o.evidence))); assert.ok(seen.size > 60, `${seen.size}`); });
test('in company it does not wait to be introduced for ever, and alone nothing has changed', () => {
  assert.ok(!aboard(1, 1, COMPANY - 1, true)); assert.ok(aboard(1, 1, COMPANY + 1, true)); assert.ok(!aboard(1, 1, COMPANY + 1)); assert.ok(!aboard(1, 1, PATIENCE - 1));
  assert.ok(LOOSE > COMPANY); assert.ok(!loose(1, 1, LOOSE - 1, true)); assert.ok(loose(1, 1, LOOSE + 1, true)); assert.ok(!loose(1, 1, 1e6)); assert.ok(!loose(1, ENCOUNTER, 1e6, true)); assert.ok(!loose(2, PURSUIT, 1e6, true));
});
test('nothing may touch you until you have met it, and it cannot be put off for ever', () => { for (let s = 1; s <= ENCOUNTER; s++) assert.ok(prelude(1, s)); assert.ok(!prelude(1, PURSUIT)); for (let p = 2; p <= 5; p++) assert.ok(!prelude(p, 1) && aboard(p, 1, 0)); assert.ok(!aboard(1, 1, 10) && !aboard(1, 3, 10) && aboard(1, ENCOUNTER, 0) && aboard(1, 1, PATIENCE + 1)); });
test('tapes played early are not asked for twice', () => every((p, o) => { assert.equal(carried(o, o.early), 0); assert.equal(carried(o, o.early + 1), 1); assert.equal(carried(o, 0), 0); }));

test('one step while you watch is news; several, or the first you hear of it, is not', () => {
  assert.deepEqual(catchUp({ phase: 1, stage: 1 }, { phase: 1, stage: 2 }, true), [{ phase: 1, stage: 2, loud: true }]); assert.deepEqual(catchUp({ phase: 1, stage: 2 }, { phase: 1, stage: 2 }, true), []);
  assert.ok(catchUp({ phase: 1, stage: 1 }, { phase: 1, stage: 4 }, true).every(s => !s.loud)); assert.ok(catchUp({ phase: 1, stage: 1 }, { phase: 1, stage: 2 }, false).every(s => !s.loud));
  const far = catchUp({ phase: 1, stage: 1 }, { phase: 4, stage: 5 }, false); assert.deepEqual([far.at(-1).phase, far.map(s => s.phase).filter((v, i, a) => a.indexOf(v) === i)], [4, [2, 3, 4]]);
  for (let a = 1; a <= 5; a++) for (let b = a; b <= 5; b++) { const r = catchUp({ phase: a, stage: a === 1 ? 5 : 5 }, { phase: b, stage: 5 }, true); assert.equal(r.length, b - a); assert.equal(r.some(s => s.loud), b - a === 1); }
});

test('it is asked again until somebody looks, and looking is enough', () => {
  const run = (f, secs = 200) => { const e = new Encounter(), out = []; for (let t = 0; t < secs; t += .1) { const r = e.tick(.1, f(t, out)); if (r) out.push([r, t]); } return out; };
  const never = run(() => ({})); assert.ok(never.length > 5 && never.every(r => r[0] === 'appear') && never[0][1] > 4, 'keeps trying, and not at once');
  assert.ok(run(() => ({ there: true })).every(r => r[0] !== 'witnessed'), 'nobody saw it'); const glance = run(t => ({ there: true, seen: t > 10 && t < 10.5 })); assert.ok(!glance.some(r => r[0] === 'witnessed'), 'a glance is not a sighting');
  const saw = run(t => ({ there: t < 14, seen: t > 10 && t < 13 })).filter(r => r[0] === 'witnessed'); assert.equal(saw.length, 1); assert.ok(saw[0][1] > 20 && saw[0][1] < 32, `${saw[0][1]}`); const stare = run(() => ({ there: true, seen: true })).filter(r => r[0] === 'witnessed'); assert.equal(stare.length, 1); assert.ok(stare[0][1] > saw[0][1] - 10);
});

test('evidence is found once, by one person, however many times it is reported', () => {
  const host = new Casebook(), late = new Casebook(); assert.ok(host.add('count-a', 'ANNA', 'x1')); assert.ok(!host.add('count-a', 'BO', 'x2')); host.add('defect-wet', 'BO', 'x2'); assert.deepEqual(late.merge(host.pack()), ['count-a', 'defect-wet']); assert.deepEqual(late.merge(host.pack()), []); assert.deepEqual(late.items, host.items);
  for (const junk of [null, 'x', [1, null, [], [7]], {}]) assert.deepEqual(late.merge(junk), []); late.clear(); assert.equal(late.items.length, 0);
});
test('every question comes from somewhere, and everything you find raises one that exists', () => {
  for (const id in EVIDENCE) { const e = EVIDENCE[id]; assert.ok(e.kind && e.title && e.source && e.text.length > 40, id); for (const q of e.raises || []) assert.ok(QUESTIONS[q], q); } for (const s of STRANDS) { assert.equal(PAGE_RAISES[s].length, PAPER[s].pages.length); for (const q of PAGE_RAISES[s]) assert.ok(!q || QUESTIONS[q], q); }
  const none = openQuestions([], {}, {}, EVIDENCE, PAGE_RAISES), all = openQuestions(Object.keys(EVIDENCE), { engineer: 5, purser: 5, tapes: 5 }, { radio: 1 }, EVIDENCE, PAGE_RAISES); assert.ok(none.length > 0 && none.length < 4); assert.equal(new Set(all).size, all.length); assert.deepEqual(all.slice().sort(), Object.keys(QUESTIONS).sort());
});
test('every errand says what, where and why', () => {
  assert.ok(BRIEFING.paras.length && BRIEFING.orders.length && BRIEFING.subject); for (const s of STAGES) { const S = STEPS[s]; assert.ok(S.title && S.where && S.why && S.radio && ['office', 'you'].includes(S.from), s); } for (let a = 1; a <= 5; a++) { assert.ok(ACTS[a].title); if (a > 1) { assert.ok(ACTS[a].where && ACTS[a].why, `${a}`); assert.equal(ACTS[a].alarm.length, 2); } } for (const t in TASKS) assert.ok(TASKS[t].why && TASKS[t].label, t); for (const p in PEOPLE) assert.ok(PEOPLE[p].name && PEOPLE[p].note);
});

test('the logbook keeps what was found, and reads one written before there was any of that', () => {
  const s = store(), a = new Logbook(s); a.brief(); a.noted('count-a'); a.noted('count-a'); a.called(2); a.called(2); for (let i = 0; i < 20; i++) a.past({ sea: 'rough', night: 'calm', t: i, end: 'lost' }); const b = new Logbook(s); assert.ok(b.d.briefed && b.d.ev['count-a']); assert.deepEqual(b.d.calls, [2]); assert.equal(b.d.past.length, 12); assert.equal(Math.max(...b.d.past.map(e => e.t)), 19);
  const m = new Map(), old = { getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, v) }, o = new Logbook(old); o.boarded(); o.ended('radio', 500, 'rough'); o.found('purser'); const key = [...m.keys()][0], d = JSON.parse(m.get(key)); for (const k of ['briefed', 'ev', 'calls', 'past']) delete d[k]; m.set(key, JSON.stringify(d));
  const l = new Logbook(old); assert.equal(l.d.runs, 1); assert.ok(l.stormOpen && l.d.ends.radio); assert.equal(l.read('purser'), 1); l.noted('count-b'); l.called(1); l.past({ end: 'radio' }); assert.ok(l.d.ev['count-b']);
  m.set(key, JSON.stringify({ ...d, ev: 7, calls: 'x', past: null })); const w = new Logbook(old); w.noted('count-a'); w.called(0); w.past({ end: 'lost' }); assert.equal(w.d.runs, 1);
});

test('settings are kept, and nonsense is put back', () => {
  const s = store(), a = new Settings(s); let told = null; a.onChange((k, v) => told = [k, v]); a.set('comms', .4); a.set('text', 'large'); assert.deepEqual(told, ['text', 'large']); a.set('look', 99); a.set('nope', 1); const b = new Settings(s); assert.equal(b.get('comms'), .4); assert.equal(b.scale, SCALE.large); assert.equal(b.get('look'), RANGE.look[1]); assert.equal(b.get('nope'), undefined);
  for (const bad of [null, { getItem() { throw 1; }, setItem() { throw 1; } }, { getItem: () => '[', setItem() {} }, { getItem: () => '{"master":"loud","text":4,"spoken":0}', setItem() {} }]) { const c = new Settings(bad); assert.equal(c.get('master'), 1); assert.equal(c.get('text'), 'normal'); assert.equal(c.get('spoken'), true); c.set('master', .5); assert.equal(c.get('master'), .5); }
});
test('less movement is what the system says until you say otherwise', () => { const a = new Settings(null, true), b = new Settings(null, false); assert.ok(a.reduced && !b.reduced); a.set('effects', true); b.set('effects', false); assert.ok(!a.reduced && b.reduced); });
test('captions stay long enough to read, and only speech is spoken', () => { assert.ok(readFor('Hello.') >= 4000 && readFor(BRIEFING.paras.join(' ')) <= 20000); for (const s of STAGES) assert.ok(readFor(STEPS[s].radio) >= STEPS[s].radio.split(/\s+/).length * 240); assert.equal(spokenPart('<i>*wind*</i> “It is me.” <i>*wind*</i>'), 'It is me.'); assert.equal(spokenPart('Halcyon survey.'), 'Halcyon survey.'); });

import { PRESETS } from '../settings.js';
test('the picture comes in presets, and anything else is your own', () => {
  const S = new Settings(null); assert.equal(S.quality, 'high'); for (const p in PRESETS) { S.preset(p); assert.equal(S.quality, p); for (const k in PRESETS[p]) assert.ok(k in RANGE && S.get(k) === PRESETS[p][k], p + ' ' + k); }
  S.preset('high'); S.set('shadows', 'low'); assert.equal(S.quality, 'custom'); S.set('shadows', 'enormous'); assert.equal(S.get('shadows'), 'high'); S.set('fov', 900); assert.equal(S.get('fov'), RANGE.fov[1]);
});
