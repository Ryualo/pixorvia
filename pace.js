// ═══════════════════════════════════════════════════════════════════════════════
// The last resort, for hardware that can't keep up with everything else done. The 3D
// picture is worked out a little smaller and sharpened back up; the size of what is
// on the screen, the grain, the shadows and the lights never change.
//
// It has to earn its keep: a step that doesn't make things faster (a phone saving its
// battery at thirty frames a second, a processor that is the slow part) is taken back,
// and tried again less and less often.
// ═══════════════════════════════════════════════════════════════════════════════
const SLOW = 23, FINE = 18.5, LEAST = .55, DOWN = .85, LOOK = 2.5, WORTH = .92;

export class Pace {
  constructor() { this.scale = 1; this.avg = 16; this.slow = 0; this.fine = 0; this.was = null; this.rest = 0; this.wait = 25; this.tried = -1; this.vain = 8; }
  /** One frame took this many ms. Returns true when `scale` has changed. */
  frame(ms) {
    if (ms > Math.max(500, this.avg * 3)) { this.slow = this.fine = 0; return false; } const s = ms / 1000;
    this.avg += (ms - this.avg) * Math.min(.5, s * 2.4); if (this.rest > 0) this.rest -= s; if (this.tried >= 0) this.tried += s;
    // Did the last step do any good? (It goes further at once if there is far to go)
    if (this.was && (this.was.t += s) > LOOK) { const w = this.was; this.was = null; if (this.avg > w.ms * WORTH && this.avg > SLOW) { this.rest = this.vain; this.vain = Math.min(300, this.vain * 3); this.scale = w.scale; this.slow = 0; return true; } this.vain = 8; }
    this.slow = this.avg > SLOW ? this.slow + s : 0; this.fine = this.avg < FINE ? this.fine + s : 0;
    if (this.slow > LOOK && !this.was && this.rest <= 0 && this.scale > LEAST) {
      if (this.tried >= 0 && this.tried < 12) this.wait = Math.min(600, this.wait * 3);                 // that was too much to ask. Leave it longer next time
      this.was = { ms: this.avg, scale: this.scale, t: 0 }; this.scale = Math.max(LEAST, this.scale * Math.min(DOWN, Math.sqrt(SLOW / this.avg) * 1.1)); this.slow = 0; this.tried = -1; return true;
    }
    if (this.fine > this.wait && this.scale < 1) { this.scale = Math.min(1, this.scale / DOWN); if (this.scale > .99) this.scale = 1; this.fine = 0; this.tried = 0; return true; }
    return false;
  }
}
