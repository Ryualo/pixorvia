// ═══════════════════════════════════════════════════════════════════════════════
// The first act: how an errand for the office turns into something else.
//
// The act is still what crossing.js says it is (tapes, one other errand, one picture). This
// decides in what order you are asked for it, what you find on the way, and when the thing is
// allowed to be aboard. All of it comes from the seed, so a room of four gets the same night.
// No drawing, no game objects and no clock of its own: the tests run it as it is.
//
//   assignment   read the ship's count              nothing is aboard yet
//   reports      two tapes, two defect sheets
//   footage      the deck camera
//   encounter    it lets itself be seen             it may not hurt anybody until this is over
//   pursuit      the rest of the tapes, and what it left behind
// ═══════════════════════════════════════════════════════════════════════════════
import { mulberry32 } from './crossing.js';

export const STAGES = ['assignment', 'reports', 'footage', 'encounter', 'pursuit'];
export const ENCOUNTER = STAGES.indexOf('encounter') + 1, PURSUIT = STAGES.indexOf('pursuit') + 1;
const DEFECTS = ['defect-door', 'defect-above', 'defect-wet', 'defect-tank', 'defect-linen'], COUNTS = ['count-a', 'count-b', 'count-c'], FILMS = ['footage-a', 'footage-b', 'footage-c'];
/** Nobody can put this off for ever: after so many seconds it comes aboard whatever you have or haven't read. */
export const PATIENCE = 420;
/** Friends wander off and talk instead of reading. In company it comes aboard after this long, and after LOOSE it stops waiting to be introduced. */
export const COMPANY = 120, LOOSE = 240;

/** plan: from planCrossing(). A night never shows you the same three things as the last. */
export function planOpening(plan) {
  const r = mulberry32(plan.seed ^ 0x2F6E2B1), one = a => a[r() * a.length | 0], left = DEFECTS.slice(), defects = [];
  while (defects.length < 3) defects.push(left.splice(r() * left.length | 0, 1)[0]);
  const act = plan.acts[1], tape = act.find(t => t.id === 'tape'), film = act.find(t => t.id === 'film1'), side = act.filter(t => t.id !== 'tape' && t.id !== 'film1'), early = Math.min(2, tape.need);
  return {
    evidence: { count: one(COUNTS), footage: one(FILMS), defects },
    early,                                                                     // tapes asked for before it is seen; the rest come after
    stages: [
      { id: 'assignment', tasks: [{ id: 'manifest', need: 1, spawn: 1 }] },
      { id: 'reports', tasks: [{ id: 'tape', need: early, spawn: tape.spawn }, { id: 'defect', need: 2, spawn: 3 }] },
      { id: 'footage', tasks: [{ id: 'cctv', need: 1, spawn: 1 }] },
      { id: 'encounter', tasks: [{ ...film }] },
      { id: 'pursuit', tasks: [{ id: 'tape', need: tape.need - early, spawn: 0 }, ...side] }
    ]
  };
}
/** What finding one of these things puts in the journal. */
export function evidenceOf(opening, type, idx) { const e = opening.evidence; return type === 'manifest' ? e.count : type === 'cctv' ? e.footage : type === 'defect' ? e.defects[idx % e.defects.length] : null; }
/** Tapes taken before they were asked for still count. */
export const carried = (opening, done) => Math.max(0, done - opening.early);

/** Is the ship still only a ship? Until this is false nothing aboard may lay a hand on anybody. */
export const prelude = (phase, stage) => phase === 1 && stage <= ENCOUNTER;
/** May it be aboard yet? */
export const aboard = (phase, stage, t, company = false) => phase > 1 || stage >= ENCOUNTER || t > (company ? COMPANY : PATIENCE);
/** Has it given up on being met properly? Not once the meeting has begun: that has its own end. */
export const loose = (phase, stage, t, company = false) => company && phase === 1 && stage < ENCOUNTER && t > LOOSE;

/**
 * From where somebody's copy of the night has got to, to where the host's has. One step while they
 * were watching is news. Anything more is catching up: they are told where things stand, once, and
 * not taken through a whole evening of announcements in one breath.
 */
export function catchUp(at, to, watching) {
  const out = []; let { phase, stage } = at;
  while (phase < to.phase || phase === to.phase && phase === 1 && stage < to.stage) { if (phase === 1 && stage < STAGES.length && (to.phase === 1)) stage++; else { phase++; stage = phase === 1 ? 1 : STAGES.length; } out.push({ phase, stage }); }
  const loud = !!watching && out.length === 1; return out.map(s => ({ ...s, loud }));
}

/**
 * The first time anybody sees it. It is asked to appear, somewhere it can be seen from and isn't being
 * looked at; if nobody notices it is asked again. It counts once it has been filmed, or once it has been
 * properly looked at and a while has gone by: nobody is made to stand there until they get the picture.
 */
export class Encounter {
  constructor() { this.reset(); }
  reset() { this.t = 0; this.ask = 7; this.looked = 0; this.since = 0; this.over = false; }
  /** seen: somebody is looking at it now. there: it is where it was asked to be. → 'appear', 'witnessed' or null */
  tick(dt, { seen = false, there = false } = {}) {
    if (this.over) return null; this.t += dt; if (seen) this.looked += dt; if (this.looked > .9) this.since += dt;
    if (this.since > 0 && this.since > (seen ? 26 : 14)) { this.over = true; return 'witnessed'; }
    if (there) { this.ask = Math.max(this.ask, 6); return null; }
    if ((this.ask -= dt) <= 0) { this.ask = 5; return 'appear'; }
    return null;
  }
}

/** What has been found tonight, and by whom. The host's copy is the real one; the rest are merged from it. */
export class Casebook {
  constructor() { this.items = []; }
  clear() { this.items.length = 0; }
  has(id) { return this.items.some(e => e.id === id); }
  add(id, by = '', who = '') { if (!id || this.has(id)) return false; this.items.push({ id, by: String(by).slice(0, 14), who: String(who).slice(0, 64) }); return true; }
  pack() { return this.items.map(e => [e.id, e.by, e.who]); }
  /** → the ids that are new here, in the order they were found. */
  merge(list) { const fresh = []; if (Array.isArray(list)) for (const q of list) if (Array.isArray(q) && typeof q[0] === 'string' && this.add(q[0], q[1] || '', q[2] || '')) fresh.push(q[0]); return fresh; }
}
/** Everything that could be asked, going by what has been read and found. */
export function openQuestions(found, papers, ends, EVIDENCE, PAGE_RAISES) {
  const out = ['hand', 'claim'], put = q => { if (q && !out.includes(q)) out.push(q); };
  for (const id of found) for (const q of EVIDENCE[id]?.raises || []) put(q); for (const s in PAGE_RAISES) for (let i = 0; i < (papers[s] || 0); i++) put(PAGE_RAISES[s][i]); if (ends.radio) put('window'); return out;
}
