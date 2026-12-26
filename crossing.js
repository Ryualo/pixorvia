// ═══════════════════════════════════════════════════════════════════════════════
// What tonight's crossing is: how hard, what is different about it, what has to be done, and
// what is remembered afterwards. All worked out from the level seed, so that everybody in a
// room gets the same night. No drawing and no game objects: the tests run it on its own.
// ═══════════════════════════════════════════════════════════════════════════════
export const mulberry32 = s => () => {
  s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296;
};

/** wakes: how many times you wake up in your cabin again before that was that. */
export const SEAS = {
  slight: { name: 'SLIGHT SEA', wakes: 5, menace: .55, drain: .8, rough: .7, compass: 1, blurb: 'it lets you wake up five times · it takes its time' },
  rough: { name: 'ROUGH SEA', wakes: 3, menace: 1, drain: 1, rough: 1, compass: 1, blurb: 'it lets you wake up three times · as intended' },
  storm: { name: 'STORM', wakes: 0, menace: 1.35, drain: 1.25, rough: 1.35, compass: 0, blurb: 'you do not wake up · the compass only works when you stand still' }
};
export const seaOf = id => SEAS[id] ? id : 'rough';

/** One thing that is not as it was last time. Your first crossing is an ordinary one. */
export const NIGHTS = {
  calm: { name: '' },
  swell: { name: 'HEAVY WEATHER', rough: 1.4, pa: 'We are expecting some movement tonight. Passengers are asked to hold the rail, and not to let go of it if it moves.' },
  cold: { name: 'COLD CELLS', drain: 1.55, pa: 'It is colder than usual on this deck. Batteries will not last. Please share.' },
  tide: { name: 'LOW IN THE WATER', tide: .22, pa: 'The ship is a little lower than she was. This is the weight of the passengers.' },
  fog: { name: 'FOG INSIDE', fog: 1.45, pa: 'We are passing through fog. The fog is on deck four.' },
  restless: { name: 'NOBODY IS SLEEPING', gap: .6, pa: 'Would all passengers please try to sleep. It can hear that you are awake.' },
  hush: { name: 'QUIET CROSSING', hush: true, pa: 'For your comfort, nothing on board will make a sound tonight. Please listen carefully.' }
};

export const TASKS = {
  tape: { label: 'COLLECT TAPES FROM LEFT LUGGAGE', prop: true, secs: 3.2, near: 'LEFT LUGGAGE' },
  residue: { label: 'PHOTOGRAPH THE STAINS ON THE CARPET' }, film1: { label: 'FILM WHOEVER IS FOLLOWING YOU' }, stalk: { label: 'PHOTOGRAPH IT WATCHING YOU' },
  relay: { label: 'RESTART THE BILGE PUMPS', prop: true, secs: 10, near: 'BILGE PUMP', doing: 'PRIMING THE PUMP', done: 'PUMP RUNNING' },
  phone: { label: 'ANSWER THE TELEPHONES', prop: true, secs: 8, near: 'TELEPHONE', doing: 'LISTENING', done: 'THE LINE HAS GONE DEAD' },
  valve: { label: 'CLOSE THE STOP VALVES', prop: true, secs: 10, near: 'STOP VALVE', doing: 'TURNING THE WHEEL', done: 'VALVE SHUT' },
  junction: { label: 'THROW THE EMERGENCY BREAKERS', prop: true, secs: 11, near: 'BREAKER', doing: 'CLOSING THE BREAKER', done: 'BREAKER CLOSED' },
  emf: { label: 'STAY NEAR IT AND KEEP RECORDING (SEC)' }, close: { label: 'USE THE FLASH CLOSE UP (< 9M)' }, film3: { label: 'FILM ITS FACES' }, film4: { label: 'PHOTOGRAPH IT WHILE THE LIGHTS ARE UP' }
};
export const STRANDS = ['engineer', 'purser', 'tapes'];
export const PAPERS = 5, PAPERS_NEEDED = 4;

/** The night for a seed. first: nobody here has ever been aboard. */
export function planCrossing(seed, { first = false, strand = null } = {}) {
  const r = mulberry32(seed ^ 0x51ED270B), pick = a => a[r() * a.length | 0], ids = Object.keys(NIGHTS).slice(1), roll = pick(ids), line = pick(STRANDS), night = first ? 'calm' : roll;
  // Two kinds of errand that aren't there every time, and which act each belongs to tonight
  const at = [1, 2, 3, 4]; for (let i = 3; i > 0; i--) { const j = r() * (i + 1) | 0; [at[i], at[j]] = [at[j], at[i]]; } const side = { [at[0]]: 'phone', [at[1]]: 'valve' }, n = r() < .5 ? 2 : 3;
  const t = (id, need, spare = 0) => ({ id, need, spawn: TASKS[id].prop ? need + spare : 0 }), extra = p => side[p] === 'phone' ? t('phone', n, 1) : side[p] === 'valve' ? t('valve', 2, 1) : null;
  const acts = {
    1: [t('tape', 4, 1), extra(1) || t('residue', 3), t('film1', 1)],
    2: [t('relay', 3, 1), extra(2) || t('stalk', 2)],
    3: [t('emf', extra(3) ? 25 : 40), extra(3) || t('close', 2), t('film3', 2)],
    4: [t('junction', 3, 1), extra(4) || t('film4', 2)],
    5: []
  };
  return { seed, night, strand: strand || line, acts };
}
/** What the difficulty and the night come to together. game.js reads these. */
export function rulesFor(sea, night) {
  const S = SEAS[seaOf(sea)], N = NIGHTS[night] || NIGHTS.calm; return { menace: S.menace, drain: S.drain * (N.drain || 1), rough: S.rough * (N.rough || 1), gap: N.gap || 1, fog: N.fog || 1, tide: N.tide || 0, hush: !!N.hush };
}

// ─── what the ship remembers about you ────────────────────────────────────────────
const KEY = 'halcyon.log', blank = () => ({ v: 1, runs: 0, sea: 'rough', papers: {}, ends: {}, best: {}, lost: 0 });
export class Logbook {
  constructor(store) { this.store = store; this.d = blank(); try { const s = JSON.parse(store?.getItem(KEY) || 'null'); if (s && s.v === 1) Object.assign(this.d, s); } catch { /* never written, or not by us */ } this.d.sea = this.allowed(this.d.sea); }
  save() { try { this.store?.setItem(KEY, JSON.stringify(this.d)); } catch { /* private window: it will have to be a first crossing every time */ } }
  get first() { return this.d.runs === 0; }
  get endings() { return Object.keys(this.d.ends).filter(k => k !== 'lost').length; }
  get stormOpen() { return this.endings > 0; }
  allowed(sea) { sea = seaOf(sea); return sea === 'storm' && !this.stormOpen ? 'rough' : sea; }
  read(strand) { return Math.min(PAPERS, this.d.papers[strand] || 0); }
  /** Papers of a strand are found in order, so that the story is read in order however many nights it takes. */
  found(strand) { const n = this.read(strand); if (n < PAPERS) { this.d.papers[strand] = n + 1; this.save(); } return n < PAPERS ? n : -1; }
  /** Which story comes next, alone: one you have started, then one you haven't. Endings seen go last. */
  next(r = Math.random) { const score = s => (this.d.ends[s] ? -10 : 0) + (this.read(s) > 0 && this.read(s) < PAPERS ? 3 : 0) + r(); return STRANDS.slice().sort((a, b) => score(b) - score(a))[0]; }
  boarded() { this.d.runs++; this.save(); }
  ended(id, secs, sea) { const seen = !!this.d.ends[id]; this.d.ends[id] = (this.d.ends[id] || 0) + 1; if (id === 'lost') this.d.lost++; else { const b = this.d.best[sea]; if (!b || secs < b) this.d.best[sea] = Math.round(secs); } this.save(); return !seen; }
}
