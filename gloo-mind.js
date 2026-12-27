// ═══════════════════════════════════════════════════════════════════════════════
// What it wants, and what kind of thing it is being today.
//
//   feelings   malice, mercy, curiosity, fear, fondness. They drift, and now and then they
//              turn over completely; what pleased it a minute ago can offend it now.
//   character  how much of a stalker, an observer, an opportunist, an aggressor, a mimic, a
//              deceiver, or simply unhinged it is at the moment. It is always some of each.
//              Nobody picks one from a list: the mixture is worked out from how it feels, what
//              it has learned about you (gloo-memory.js), what is going on around it and what
//              has been working, and then it moves there over tens of seconds, not at once.
//   decisions  every one is a weighing: what fits × what it is like × what it did recently ×
//              what came of that last time. A little chance on top, so that knowing all of the
//              above still doesn't tell you what happens next.
//
// The only promise kept is that nobody dies in the first minute of a crossing.
//
// No imports and no game objects: it can be run, and is tested, without a browser.
// ═══════════════════════════════════════════════════════════════════════════════
const rnd = (a, b) => a + Math.random() * (b - a), clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const FEEL = ['malice', 'mercy', 'curiosity', 'fear', 'fondness'];
const REST = { malice: .5, mercy: .35, curiosity: .5, fear: .25, fondness: .15 };
const DEEDS = ['flash', 'beam', 'run', 'still', 'near', 'work', 'stare'];
export const PERSONAS = ['stalker', 'observer', 'opportunist', 'aggressor', 'mimic', 'deceiver', 'unstable'];

// Which choices come naturally to which side of it. 1 = very much its sort of thing, negative = not at all.
const NATURE = {
  stalker: { tail: 1.6, shadow: 1.5, STALK: 1, watch: .5, statue: .5, press: .3, hold: .6, freeze: .5, strike: -.3, attack: -.4, charge: -.4, bluff: .3, by: .3, search: .5, stare: .6, come: .4, flood: .3 },
  observer: { observe: 1.8, inspect: 1.3, watch: 1.4, gaze: .9, porthole: .9, mirror: .6, ignore: .8, back: .7, leave: .5, guard: .5, slip: .6, attack: -.7, strike: -.7, charge: -.7, kill: -.4, cutoff: -.5, spare: .5, pass: .4 },
  opportunist: { vigil: 1.4, ceiling: 1, lurk: 1.1, flood: .9, snuff: .7, cutoff: .7, AMBUSH: 1, silence: .5, take: .8, drink: .8, sink: .5, wait: .8, leave: .4, bluff: -.2, gaze: -.3 },
  aggressor: { flood: 1, snuff: .8, come: .4, cutoff: 1.2, attack: 1.5, strike: 1.2, charge: 1.3, kill: .9, press: 1.3, mean: 1, pounce: .9, lunge: 1, again: 1, observe: -.6, weep: -.7, spare: -.5, give: -.8, leave: -.7, silence: -.5, search: .5, ignore: -.5, flee: -.6 },
  mimic: { bait: 1.8, mirror: 1.4, passenger: .9, weep: .6, lead: .5, shadow: .4, observe: .2, strike: -.2 },
  deceiver: { feint: 1.8, lead: 1.3, passenger: 1.3, weep: 1.1, silence: 1, bluff: 1.1, herd: 1, lurk: .5, give: .4, gone: .6, spare: .3, leave: .5, attack: -.4 },
  unstable: { flood: .5, snuff: .6, statue: .6, weep: .5, gaze: .3, halt: .6, again: .5, count: .5 }
};
/** The other parts of it that show: how its voice, its hands and its killing are coloured. Read by gloo-voice.js and jumpscare.js. */

export class Mind {
  constructor(memory = null) {
    this.goal = {}; this.taste = {}; this.last = {}; this.recent = {}; this.lean = new Map(); this.trust = {}; for (const f of FEEL) this[f] = REST[f]; this.spared = 0; this.memory = memory;
    this.bent = {}; this.worn = {}; this.self = {}; this.want = {}; for (const p of PERSONAS) { this.bent[p] = rnd(.8, 1.25); this.worn[p] = 0; this.self[p] = 1 / PERSONAS.length; this.want[p] = this.self[p]; }
    this.persona = 'observer'; this.personaT = 0; this.shiftT = 0; this.volatile = .15; this.frust = 0; this.triumph = 0; this.log = []; this.changes = 0; this.turn(true);
  }

  /** It feels differently about everything from here on. */
  turn(quiet) {
    for (const f of FEEL) this.goal[f] = clamp(REST[f] + (Math.random() + Math.random() - 1) * .75, 0, 1);
    for (const d of DEEDS) this.taste[d] = rnd(-1, 1);
    if (!quiet) this.volatile = Math.min(1, this.volatile + .16);
    if (!quiet && Math.random() < .3) { for (const f of FEEL) this[f] = this.goal[f]; this.volatile = Math.min(1, this.volatile + .3); }              // all at once, mid-thought
    this.lean.clear(); this.trust = {}; this.turnT = 9 - Math.log(1 - Math.random() * .97) * 34;
  }
  tick(dt) {
    if ((this.turnT -= dt) <= 0) this.turn();
    const k = 1 - Math.exp(-dt / 14); for (const f of FEEL) this[f] += (this.goal[f] - this[f]) * k;
    this.volatile += (.12 - this.volatile) * (1 - Math.exp(-dt / 45)); this.frust *= Math.exp(-dt / 70); this.triumph *= Math.exp(-dt / 60); this.personaT += dt;
  }
  /** Somebody did something. Whether that was welcome depends on the minute. */
  felt(deed, amount = .1) {
    const t = (this.taste[deed] || 0) * amount; this.malice = clamp(this.malice - t, 0, 1); this.fondness = clamp(this.fondness + t * .8, 0, 1); this.mercy = clamp(this.mercy + t * .6, 0, 1);
  }

  /* ═════════════ CHARACTER ═════════════ */
  /**
   * Where its character is heading. c: { act 1..5, dark, water 0..1, lit 0..1, party, apart 0..1, contact 0..1 }
   * party: people it believes are about. apart: how spread out they looked. contact: how recently it had any sign of them.
   */
  pressures(c = {}) {
    const m = this.memory, H = h => m ? m.crowd(h) : .4, w = d => m ? m.worth(d) : 0, act = ((c.act || 1) - 1) / 4, group = (c.party || 1) > 1 ? 1 - (c.apart ?? .5) : 0;
    return {
      stalker: .32 + .45 * this.curiosity + .4 * (1 - H('lookBack')) + .2 * H('run') + .12 * (1 - clamp(c.lit ?? .5, 0, 1)) - .25 * group + .35 * w('tactic:tail') + .2 * w('tactic:shadow'),
      observer: .3 + .55 * this.curiosity + .35 * this.fear + .45 * H('lookBack') + .4 * group + .25 * H('busy') - .4 * this.malice - .15 * act + .3 * w('tactic:observe'),
      opportunist: .22 + .3 * this.fear + .35 * H('busy') + .35 * H('still') + .3 * (c.dark ? 1 : 0) + .25 * (c.water || 0) + .2 * (1 - clamp(c.lit ?? .5, 0, 1)) + .25 * (group ? 0 : H('alone')) + .3 * w('tactic:vigil'),
      aggressor: .04 + .95 * this.malice - .4 * this.mercy - .35 * this.fear + .35 * act + .5 * this.frust + .25 * this.triumph + (c.dark ? .2 : 0) + .3 * w('chase:kill'),
      mimic: .18 + .75 * H('curious') + .25 * this.curiosity + .15 * act + .25 * w('tactic:bait') - .2 * H('run'),
      deceiver: .16 + .55 * H('jumpy') + .35 * this.fondness + .4 * this.mercy * this.malice * 4 * .5 + .25 * (1 - (c.contact ?? .5)) + .35 * w('tactic:feint') + .2 * w('tactic:lead'),
      unstable: .02 + .95 * this.volatile + .3 * act * act + .25 * this.frust
    };
  }
  /** Once a second. Nothing it has been for long keeps its appeal, however well it works, and it comes back to things it has left alone. It slides towards what it is becoming; only when that has clearly won does it count as having changed. */
  become(dt, c) {
    const raw = this.pressures(c); let sum = 0; for (const p of PERSONAS) { this.worn[p] = clamp(this.worn[p] + ((this.self[p] > .3 ? this.self[p] : 0) - this.worn[p]) * dt / 260, 0, 1); sum += this.want[p] = Math.pow(Math.max(.02, raw[p] * this.bent[p] * (1 - .6 * this.worn[p])), 2.6); }
    const tau = 38 - 18 * this.volatile, k = 1 - Math.exp(-dt / tau); let best = null; for (const p of PERSONAS) { this.want[p] /= sum; this.self[p] += (this.want[p] - this.self[p]) * k; this.bent[p] = clamp(this.bent[p] + rnd(-.012, .012) * dt, .7, 1.4); if (!best || this.self[p] > this.self[best]) best = p; }
    const lead = this.self[best] - this.self[this.persona]; this.shiftT = best !== this.persona && lead > .05 ? this.shiftT + dt : 0;
    if (this.shiftT > 7 && this.personaT > 55 - this.volatile * 25) { this.persona = best; this.personaT = this.shiftT = 0; this.changes++; return true; } return false;
  }
  nature(option) { let v = 0; for (const p of PERSONAS) v += this.self[p] * (NATURE[p][option] || 0); return v + .35 * (NATURE[this.persona][option] || 0); }

  /** In a party it has favourites. It doesn't say who, or what being a favourite means. */
  pull(id) { if (!this.lean.has(id)) this.lean.set(id, rnd(-7, 7)); return this.lean.get(id); }
  /** The notes other passengers left are right about half the time. */
  honours(rule) { return (this.trust[rule] ??= Math.random() < .5); }

  /* ═════════════ DECIDING ═════════════ */
  /**
   * Weigh the options and take one. Weight 0 = impossible; everything else always has some chance.
   * w[k] is how well k fits the moment. On top of that: is it like me, have I just done it, what came of it before.
   */
  decide(kind, w) {
    if (this.temper) w = this.temper(w); const keys = Object.keys(w).filter(k => w[k] > 0); if (!keys.length) return null;
    let sum = 0; for (const k of keys) sum += w[k]; const past = this.recent[kind] || (this.recent[kind] = []), wild = .16 + .55 * this.self.unstable;
    const v = keys.map(k => {
      let s = Math.max(w[k], sum * .02) * Math.exp(clamp(this.nature(k), -1.2, 1.8) * .85);
      for (let i = past.length - 1, d = .4; i >= 0; i--, d = d + (1 - d) * .45) if (past[i] === k) s *= d;                                         // the more recent, the less appealing
      if (this.memory) s *= 1 + .55 * this.memory.worth(kind + ':' + k); return s * rnd(1 - wild, 1 + wild);
    });
    // Sharpened: a clearly better idea usually wins, but it is a creature, not a calculator
    let top = 0; for (const s of v) top = Math.max(top, s); let all = 0; for (let i = 0; i < v.length; i++) all += v[i] = Math.pow(v[i] / top, 1.35);
    let r = Math.random() * all, i = 0; while (i < v.length - 1 && (r -= v[i]) > 0) i++;
    const pick = keys[i]; past.push(pick); if (past.length > 5) past.shift(); this.last[kind] = pick; this.log.push({ kind, pick, persona: this.persona, p: +(v[i] / all).toFixed(2) }); if (this.log.length > 30) this.log.shift(); return pick;
  }
  /** What came of it. -1: nothing, 1: that got to them. */
  resolve(kind, pick, value) { this.memory?.outcome(kind + ':' + pick, value); if (value > .4) this.triumph = Math.min(1, this.triumph + .2 * value); if (value < -.3) { this.frust = Math.min(1, this.frust + .14); this.volatile = Math.min(1, this.volatile + .04); } }

  /**
   * Second thoughts. `was` and `now` describe the situation when it made up its mind and at the moment:
   * { people, seen, speed, lit, dark, flashed, lost }. Returns how badly it wants to drop the plan, 0..1.
   */
  doubt(was, now, age) {
    let d = 0; if (now.people > was.people) d += .35 + .25 * this.fear; else if (now.people < was.people) d += .1; if (now.flashed) d += .3; if (now.dark !== was.dark) d += .25;
    if (now.lost > 3) d += Math.min(.5, (now.lost - 3) * .09); if ((now.speed > 4) !== (was.speed > 4)) d += .14; if (was.seen && !now.seen) d += .06; if (now.lit && !was.lit) d += .08 + .2 * this.fear;
    d += Math.max(0, age - 18) * .006 + .3 * this.self.unstable; return clamp(d * (1.15 - .6 * this.self.stalker - .4 * this.self.aggressor), 0, 1);
  }
}
