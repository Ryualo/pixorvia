// ═══════════════════════════════════════════════════════════════════════════════
// The sea. How far over the ship is at any moment, and what that does to your feet.
//
// Waves come in sets, as they do: half a minute of climbing and sliding, then nearly
// nothing for a while. When the sets come is worked out from the level seed and one shared
// clock, so everybody aboard leans the same way at the same time without anything being
// sent for it but the clock itself (investigation.js, 'sea').
//
// Angles are in radians. +x and +z are the two horizontal axes of the deck.
// No imports and no game objects: the tests run it on its own.
// ═══════════════════════════════════════════════════════════════════════════════
const clamp = (x, a, b) => Math.max(a, Math.min(b, x)), TAU = Math.PI * 2;
const smooth = x => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); };
const hash = (n, seed) => { let t = Math.imul((n + 1) ^ (seed | 0), 0x9E3779B1); t = Math.imul(t ^ t >>> 15, 0x85EBCA6B); t = Math.imul(t ^ t >>> 13, 0xC2B2AE35); return ((t ^ t >>> 16) >>> 0) / 4294967296; };

/** How far over the biggest wave of each act can put her: 4° to 10°. */
export const REACH = [.07, .095, .12, .15, .178];
export const STEEP = .06;                                                     // from here on your feet start to go

export class Sea {
  constructor(seed = 1) { this.x = 0; this.z = 0; this.power = 0; this.reset(seed); }
  reset(seed) { this.seed = seed | 0; this.t = 0; this.sets = [{ from: 38 + hash(0, this.seed) * 24, len: 24 + hash(1, this.seed) * 8, size: .75 }]; this.i = 0; this.side = hash(2, this.seed) < .5 ? -1 : 1; this.x = this.z = this.power = 0; }
  /** The set that is running, or the next one due. */
  set(t) {
    if (t < this.sets[this.i].from - 200) this.i = 0;
    for (;;) {
      const s = this.sets[this.i]; if (t < s.from + s.len) return s; const k = ++this.i;
      if (!this.sets[k]) this.sets[k] = { from: s.from + s.len + 22 + hash(k * 3 + 5, this.seed) * 46, len: 22 + hash(k * 3 + 6, this.seed) * 20, size: .6 + hash(k * 3 + 7, this.seed) * .4 };
    }
  }
  /** Seconds until the next set; 0 while one is running. */
  due() { return Math.max(0, this.set(this.t).from - this.t); }
  /** act 1..5, water 0..1 (she settles over to one side as she fills), rough: 1 = an ordinary night. */
  at(t, act = 1, water = 0, rough = 1) {
    const s = this.set(t), q = t - s.from, on = q <= 0 ? 0 : smooth(q / 6) * smooth((s.len - q) / 6) * s.size, A = REACH[clamp(act | 0, 1, 5) - 1] * Math.min(rough, 1.5), h = this.seed % 628 / 100;
    const idle = .011 + .004 * act, roll = idle * Math.sin(t * .37 + h) + A * on * (.86 * Math.sin(t * TAU / 10.4 + h) + .14 * Math.sin(t * TAU / 5.3 + h * 2)), pitch = idle * .5 * Math.sin(t * .23 + h * 3) + A * .42 * on * Math.sin(t * TAU / 7.7 + h * 1.7);
    return { x: roll + this.side * water * .042, z: pitch, power: on };
  }
  tick(dt, act, water, rough) { this.t += dt; const p = this.at(this.t, act, water, rough); this.x = p.x; this.z = p.z; this.power = p.power; }
  /** Somebody else's clock. Small differences are eased away, so that the deck never jumps. */
  follow(t) { if (!Number.isFinite(t)) return; const d = t - this.t; this.t += Math.abs(d) > 3 ? d : d * .5; }
  get slope() { return Math.hypot(this.x, this.z); }
  /**
   * What the deck does to somebody going that way (a unit vector), as a factor on their speed.
   * grip: 1 = shoes on carpet, 0 = doesn't notice, 2 and up = runs downhill like a liquid.
   */
  pace(dx, dz, grip = 1) { return clamp(1 + (dx * this.x + dz * this.z) * 2.5 * grip, .5, 1 + .36 * Math.max(1, grip)); }
  /** Metres a second it carries you off sideways, and how much of that you can't help even standing still. */
  drift(moving) { const s = this.slope; if (s < STEEP) return 0; return Math.min(moving ? 1.05 : .33, (s - STEEP) * 8); }
}
