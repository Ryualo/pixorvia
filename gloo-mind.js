// ═══════════════════════════════════════════════════════════════════════════════
// What it wants.
//
// There is no rule here that a player can learn. It has feelings, they drift, and now and
// then they turn over completely. What pleased it a minute ago can offend it now: its
// tastes are re-rolled every time it turns. Every decision is a weighted roll in which
// nothing is ever certain, and whatever it did last time is less likely this time.
//
// The only promise kept is that nobody dies in the first minute of a crossing.
// ═══════════════════════════════════════════════════════════════════════════════
const rnd = (a, b) => a + Math.random() * (b - a), clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const FEEL = ['malice', 'mercy', 'curiosity', 'fear', 'fondness'];
const REST = { malice: .5, mercy: .35, curiosity: .5, fear: .25, fondness: .15 };
const DEEDS = ['flash', 'beam', 'run', 'still', 'near', 'work', 'stare'];

export class Mind {
  constructor() { this.goal = {}; this.taste = {}; this.last = {}; this.lean = new Map(); this.trust = {}; for (const f of FEEL) this[f] = REST[f]; this.spared = 0; this.turn(true); }

  /** It feels differently about everything from here on. */
  turn(quiet) {
    for (const f of FEEL) this.goal[f] = clamp(REST[f] + (Math.random() + Math.random() - 1) * .75, 0, 1);
    for (const d of DEEDS) this.taste[d] = rnd(-1, 1);
    if (!quiet && Math.random() < .3) for (const f of FEEL) this[f] = this.goal[f];              // all at once, mid-thought
    this.lean.clear(); this.trust = {}; this.turnT = 9 - Math.log(1 - Math.random() * .97) * 34;
  }
  tick(dt) {
    if ((this.turnT -= dt) <= 0) this.turn();
    const k = 1 - Math.exp(-dt / 14); for (const f of FEEL) this[f] += (this.goal[f] - this[f]) * k;
  }
  /** Somebody did something. Whether that was welcome depends on the minute. */
  felt(deed, amount = .1) {
    const t = (this.taste[deed] || 0) * amount; this.malice = clamp(this.malice - t, 0, 1); this.fondness = clamp(this.fondness + t * .8, 0, 1); this.mercy = clamp(this.mercy + t * .6, 0, 1);
  }
  /** In a party it has favourites. It doesn't say who, or what being a favourite means. */
  pull(id) { if (!this.lean.has(id)) this.lean.set(id, rnd(-7, 7)); return this.lean.get(id); }
  /** The notes other passengers left are right about half the time. */
  honours(rule) { return (this.trust[rule] ??= Math.random() < .5); }

  /** Weighted roll. Options with weight 0 are impossible; every other one always has a chance. */
  decide(kind, w) {
    const keys = Object.keys(w).filter(k => w[k] > 0); if (!keys.length) return null;
    let sum = 0; for (const k of keys) sum += w[k];
    const v = keys.map(k => Math.max(w[k], sum * .035) * rnd(.5, 1.5) * (this.last[kind] === k ? .45 : 1));
    let r = Math.random() * v.reduce((a, b) => a + b, 0), i = 0; while (i < v.length - 1 && (r -= v[i]) > 0) i++;
    return (this.last[kind] = keys[i]);
  }
}
