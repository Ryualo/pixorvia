// ═══════════════════════════════════════════════════════════════════════════════
// What it remembers.
//
// Two kinds of remembering, kept apart on purpose:
//
//   the encounter   what is happening now: where you were last seen, what it heard, where
//                   it has already looked. Gone within a minute or two of nothing happening.
//   the habit       what you are like: do you run, do you look behind you, do you go towards
//                   noises, where do you hide. Learned slowly, forgotten slowly, and it
//                   survives your death, because it was there.
//
// Nothing in this file ever asks the game where anybody is. It is told things by the
// creature's own eyes and ears (HuntingMonster.perceive) and by nothing else, so whatever it
// has not witnessed it does not know. Every store has a fixed ceiling.
//
// No imports and no game objects: it can be run, and is tested, without a browser.
// ═══════════════════════════════════════════════════════════════════════════════
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
export const LIMITS = { people: 8, spots: 48, exits: 24, deeds: 40, noises: 10, searched: 40 };
// What it can tell about a person, and what it assumes of a stranger
const ASSUME = { run: .35, still: .3, torch: .75, lookBack: .3, curious: .5, jumpy: .4, alone: .6, busy: .3, trails: .3 };
export const HABITS = Object.keys(ASSUME);
export const PLOYS = ['corner', 'outrun', 'hide', 'flash', 'crowd'];

class Person {
  constructor() {
    this.habit = { ...ASSUME }; this.sure = {}; for (const h of HABITS) this.sure[h] = 0;      // sure: how much it has seen of that, 0..1
    this.spots = new Map(); this.exits = new Map(); this.ploys = {}; for (const p of PLOYS) this.ploys[p] = 0;
    this.met = 0; this.escaped = 0; this.caught = 0; this.scared = 0; this.lastDeck = 0; this.fresh();
  }
  /** Forget the encounter, keep the acquaintance. */
  fresh() { this.seenAt = -1e9; this.heardAt = -1e9; this.x = this.z = 0; this.cell = -1; this.fx = 0; this.fz = 1; this.turned = 0; this.stillFor = 0; this.speed = 0; this.since = 0; this.minD = 99; this.probe = null; this.stay = 0; this.lit = false; this.hidIn = -1; }
}

export class Memory {
  constructor() { this.clear(); }

  /** Another evening, other people. Nothing carries over. */
  clear() { this.people = new Map(); this.noises = []; this.searched = new Map(); this.deeds = new Map(); this.deck = 0; this.t = 0; this.clearing = 0; }
  /** Same people, another deck: it keeps what they are like, not where things were. */
  newDeck() { this.deck++; this.t = 0; this.noises.length = 0; this.searched.clear(); for (const p of this.people.values()) { p.spots.clear(); p.exits.clear(); p.fresh(); } }
  forget(who) { this.people.delete(who); }
  /** They came back under another name. */
  rename(from, to) { const p = this.people.get(from); if (!p || from === to) return; this.people.delete(from); this.people.set(to, p); }

  of(who) {
    let p = this.people.get(who); if (p) return p;
    if (this.people.size >= LIMITS.people) { let old = null, t = Infinity; for (const [k, q] of this.people) { const s = Math.max(q.seenAt, q.heardAt); if (s < t) { t = s; old = k; } } this.people.delete(old); }
    this.people.set(who, p = new Person()); return p;
  }

  /** One observation: value 0..1, weight = seconds or strength of evidence. Early impressions count for more. */
  learn(p, habit, value, weight) { const s = p.sure[habit], k = clamp(weight * (.05 + .22 * (1 - s)), 0, .5); p.habit[habit] += (clamp(value, 0, 1) - p.habit[habit]) * k; p.sure[habit] = Math.min(1, s + weight * .035); }
  /** How much it believes that of them: a stranger is always average. */
  trait(who, habit) { const p = this.people.get(who); if (!p) return ASSUME[habit]; return ASSUME[habit] + (p.habit[habit] - ASSUME[habit]) * Math.min(1, p.sure[habit] * 2.2); }
  /** Everybody it currently knows, averaged. */
  crowd(habit) { let n = 0, s = 0; for (const k of this.people.keys()) { s += this.trait(k, habit); n++; } return n ? s / n : ASSUME[habit]; }

  spot(p, cell, key, amount) {
    if (cell < 0) return; let s = p.spots.get(cell); if (!s) { if (p.spots.size >= LIMITS.spots) this.dropLeast(p.spots, q => q.visit + q.hide * 3); p.spots.set(cell, s = { visit: 0, hide: 0, empty: 0 }); } s[key] = Math.min(8, s[key] + amount);
  }
  dropLeast(map, worth) { let k = null, w = Infinity; for (const [c, q] of map) { const v = worth(q); if (v < w) { w = v; k = c; } } if (k !== null) map.delete(k); }

  /* ═════════════ TOLD BY ITS EYES AND EARS ═════════════ */
  /**
   * It saw or heard somebody. o: { x, z, cell, sight, d, speed, fx, fz, torch, nook, others, busy, hunted, dt }
   * fx, fz, torch, others and busy only mean anything when `sight` is true and are ignored otherwise.
   */
  notice(who, o) {
    const p = this.of(who), dt = o.dt || .25, t = this.t, gap = t - Math.max(p.seenAt, p.heardAt);
    if (gap > 25) { p.met++; p.since = t; p.minD = 99; p.turned = 0; p.stay = 0; } p.minD = Math.min(p.minD, o.d);
    if (o.cell !== p.cell && o.cell >= 0) { this.spot(p, o.cell, 'visit', .35); p.stay = 0; }
    if (o.sight) {
      this.learn(p, 'run', o.speed > 4 ? 1 : 0, dt * (o.speed > .4 ? 1 : .15)); this.learn(p, 'still', o.speed < .3 ? 1 : 0, dt * .7); this.learn(p, 'torch', o.torch ? 1 : 0, dt * .8); this.learn(p, 'alone', o.others ? 0 : 1, dt * .4); this.learn(p, 'busy', o.busy ? 1 : 0, dt * .5);
      // Looking behind: the way they face swings right round while they are being followed, not while they are fighting it
      if (gap < .8 && !o.hunted) { const c = clamp(p.fx * o.fx + p.fz * o.fz, -1, 1); p.turned = Math.max(0, p.turned - dt * .55) + Math.acos(c); if (p.turned > 2.2) { p.turned = 0; this.learn(p, 'lookBack', 1, 2.4); } else this.learn(p, 'lookBack', 0, dt * .28); }
      p.fx = o.fx; p.fz = o.fz; p.lit = !!o.torch;
      p.stillFor = o.speed < .3 ? p.stillFor + dt : 0; p.stay += dt;
      if (p.stillFor > 2.5 && o.nook && !o.busy) { this.spot(p, o.cell, 'hide', dt * .25); p.hidIn = o.cell; } else if (o.speed > .3) p.hidIn = -1;
      p.seenAt = t;
    } else p.heardAt = t;
    p.x = o.x; p.z = o.z; p.cell = o.cell; p.speed = o.speed; this.answer(p, o);
  }
  /** It made a noise on purpose and it can still perceive them: what do they do about it? */
  test(who, x, z) { const p = this.people.get(who); if (!p || this.t - Math.max(p.seenAt, p.heardAt) > 3) return false; p.probe = { x, z, t: this.t, d: Math.hypot(p.x - x, p.z - z) }; return true; }
  answer(p, o) {
    const q = p.probe; if (!q) return; const age = this.t - q.t, d = Math.hypot(o.x - q.x, o.z - q.z);
    if (age > 9) { this.learn(p, 'jumpy', 0, 1.2); this.learn(p, 'curious', .3, .5); p.probe = null; } else if (age > .7 && d < q.d - 4) { this.learn(p, 'curious', 1, 3); this.learn(p, 'jumpy', 0, .8); p.probe = null; } else if (age > .7 && (d > q.d + 4 || o.speed > 4 && d > q.d + 1)) { this.learn(p, 'jumpy', 1, 3); this.learn(p, 'curious', 0, 1.5); p.probe = null; }
  }
  /** Something happened that was not a footstep: a shutter, a crank, a breaker thrown, a lamp dying. */
  hear(kind, x, z, cell, who = null) { this.noises.push({ kind, x, z, cell, who, t: this.t, used: false }); if (this.noises.length > LIMITS.noises) this.noises.shift(); }
  /** The newest thing it has heard and not yet been to look at. */
  oddity(maxAge = 25) { for (let i = this.noises.length - 1; i >= 0; i--) { const n = this.noises[i]; if (this.t - n.t > maxAge) break; if (!n.used) return n; } return null; }

  /** They got away. Which way, and how. */
  lost(who, cell, next, ploy) {
    const p = this.of(who); p.escaped++; if (PLOYS.includes(ploy)) p.ploys[ploy] = Math.min(12, p.ploys[ploy] + 1);
    if (cell >= 0 && next >= 0 && next !== cell) { const k = cell * 65536 + next, e = p.exits.get(k); if (!e && p.exits.size >= LIMITS.exits) this.dropLeast(p.exits, q => q.n); p.exits.set(k, { n: Math.min(8, (e?.n || 0) + 1) }); }
  }
  caughtOne(who, cell) { const p = this.of(who); p.caught++; this.spot(p, cell, 'visit', .5); }
  /** It has stood there and looked. */
  looked(cell, empty = true) { if (cell < 0) return; if (this.searched.size >= LIMITS.searched) this.searched.delete(this.searched.keys().next().value); this.searched.delete(cell); this.searched.set(cell, this.t); if (empty) for (const p of this.people.values()) { const s = p.spots.get(cell); if (s) { s.empty = Math.min(4, s.empty + 1); s.hide *= .82; } } }

  /* ═════════════ ASKED BY ITS MIND ═════════════ */
  /** 0..1: how likely it thinks somebody is to be tucked away there. */
  suspects(cell, who = null) { let v = 0; for (const [k, p] of this.people) { if (who && k !== who) continue; const s = p.spots.get(cell); if (s) v = Math.max(v, 1 - Math.exp(-(s.hide * .55 + s.visit * .06))); } const t = this.searched.get(cell); return t === undefined ? v : v * clamp((this.t - t) / 60, .05, 1); }
  /** Places somebody keeps going back to, best first. */
  haunts(who, n = 6) { const p = this.people.get(who); if (!p) return []; return [...p.spots].map(([cell, s]) => ({ cell, w: s.visit + s.hide * 3 - s.empty })).filter(q => q.w > .9).sort((a, b) => b.w - a.w).slice(0, n); }
  /** The way they went last time they were chased past here, if it has seen that more than once. */
  escapeFrom(who, cell) { const p = this.people.get(who); if (!p) return -1; let best = -1, n = 1.5; for (const [k, e] of p.exits) if (Math.floor(k / 65536) === cell && e.n > n) { n = e.n; best = k % 65536; } return best; }
  /** The trick that keeps working on it. */
  ploy(who) { const p = this.people.get(who); let b = '', n = 1.4; if (p) for (const k of PLOYS) if (p.ploys[k] > n) { n = p.ploys[k]; b = k; } return b; }
  /** Seconds since it last had any sign of them. */
  since(who) { const p = this.people.get(who); return p ? this.t - Math.max(p.seenAt, p.heardAt) : Infinity; }

  /* ═════════════ WHAT ITS OWN ACTIONS WERE WORTH ═════════════ */
  /** value: -1 (came to nothing) … 1 (that did something to them). */
  outcome(deed, value) { let d = this.deeds.get(deed); if (!d) { if (this.deeds.size >= LIMITS.deeds) this.deeds.delete(this.deeds.keys().next().value); this.deeds.set(deed, d = { v: 0, n: 0, t: 0 }); } d.v += (clamp(value, -1, 1) - d.v) / Math.min(5, d.n + 1.6); d.n++; d.t = this.t; }
  worth(deed) { const d = this.deeds.get(deed); return d ? d.v : 0; }

  /** Once a second. `now` is the creature's own clock. */
  tick(dt, now = this.t + dt) {
    this.t = now; if ((this.clearing -= dt) > 0) return; this.clearing = 6;                    // the slow part: a handful of multiplications, ten times a minute
    for (const p of this.people.values()) {
      for (const [c, s] of p.spots) { s.visit *= .985; s.hide *= .993; s.empty *= .97; if (s.visit < .03 && s.hide < .03) p.spots.delete(c); }
      for (const [c, e] of p.exits) if ((e.n *= .992) < .25) p.exits.delete(c); for (const k of PLOYS) p.ploys[k] *= .992;
      for (const h of HABITS) p.sure[h] *= .9985;
    }
    for (const [c, t] of this.searched) if (this.t - t > 90) this.searched.delete(c); while (this.noises.length && this.t - this.noises[0].t > 60) this.noises.shift();
    for (const d of this.deeds.values()) d.v *= .99;
  }
}
