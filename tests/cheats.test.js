import test from 'node:test';
import assert from 'node:assert/strict';
import { Code, CODES } from '../cheats.js';
import { Logbook } from '../crossing.js';

const type = (keys, gap = 200, c = new Code()) => { let t = 1000, hits = 0; for (const k of keys) hits += c.press(k, t += gap) ? 1 : 0; return hits; };
test('both codes open the test menu, also straight after fumbling them', () => { for (const c of CODES) { assert.equal(type(c), 1); assert.equal(type([c[0], c[1], ...c]), 1); assert.equal(type(['KeyW', ...c]), 1); } });
test('nearly does not count, and neither does walking about', () => {
  const [long, short] = CODES; assert.equal(type(long.slice(0, -1)), 0); assert.equal(type(short.slice(1)), 0); assert.equal(type([...short.slice(0, 3), 'KeyW', ...short.slice(3)]), 0); assert.equal(type(short, 3000), 0);
  assert.equal(type(['KeyW', 'KeyA', 'KeyD', 'KeyA', 'KeyB', 'KeyA', 'KeyB', 'KeyS', 'KeyA']), 0); assert.equal(type([...short, ...short]), 2);
});
test('nothing from a crossing it was used on goes in the logbook', () => {
  const kept = {}, store = { getItem: k => kept[k] ?? null, setItem: (k, v) => { kept[k] = v; } }, log = new Logbook(store); log.boarded(); log.found('tapes'); const before = JSON.stringify(kept), was = JSON.stringify(log.d);
  log.hold(); log.found('tapes'); log.noted('sighting-eyes'); log.called(2); assert.equal(log.ended('radio', 60, 'rough'), true); log.past({ end: 'radio' }); log.hold(); assert.equal(JSON.stringify(kept), before); assert.equal(log.endings, 1);
  log.release(); assert.equal(JSON.stringify(log.d), was); assert.equal(log.stormOpen, false); log.boarded(); assert.equal(new Logbook(store).d.runs, 2); assert.equal(new Logbook(store).endings, 0);
});
