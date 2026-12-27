// ═══════════════════════════════════════════════════════════════════════════════
// People who aren't afraid of it.
//
// Somebody who walks up to it to see what it does is worth more to it than somebody who runs, and
// it never backs away from them. This is how it tells: whose feet are doing the closing, where they
// are looking, whether they stand there and stare. A nerve like that is noticed in a second or two,
// forgotten in rather longer, and never quite forgotten: the next time, it is quicker.
//
// Then it lets them come. How long for is settled in advance and told to nobody: sometimes it is no
// time at all, sometimes they get to within a hand of it. Turning round and leaving calls it off,
// if it is done in time.
//
// Being cornered is not a dare, nor is having your hands full, nor filming it from across a room.
//
// No imports and no game objects: it can be run, and is tested, without a browser.
// ═══════════════════════════════════════════════════════════════════════════════
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
/** NOTICE: how bold you look when it makes up its mind. REACH: how near you have to be for the time to run. SEES: how far off any of it counts. */
export const NOTICE = .38, REACH = 7.5, SEES = 16;

/** How long it will put up with you, in seconds. habit: 0..1, how often you have done this. hard: how far gone the night is, times how hard it was meant to be. */
export function patience(habit = 0, hard = 1, r = Math.random) {
  const q = r(), t = q < .24 ? .1 + r() * .5 : q < .78 ? .8 + r() * 2.2 : 3 + r() * 3.2;
  return t * (1 - .55 * clamp(habit, 0, 1)) / clamp(hard, .7, 2.5);
}

export class Dare {
  constructor(r = Math.random) { this.r = r; this.who = new Map(); }
  of(id) { let w = this.who.get(id); if (!w) this.who.set(id, w = { b: 0, habit: 0, linger: 0, fuse: 0, x: null, z: 0, vx: 0, vz: 0, close: 0, d: 99 }); return w; }
  /** 0: minding their own business. 1: about to touch it. */
  bold(id) { const w = this.who.get(id); return w ? clamp(w.b * (1 + .5 * w.habit), 0, 1) : 0; }

  /**
   * A moment of somebody. q: { x, z, fx, fz } where they are and which way they look, { mx, mz } where it is,
   * sees: is there anything between them, busy: hands full, quiet: standing there with their breath held down (lungs.js), hard: as in patience(). True: their time is up.
   */
  watch(id, q, dt) {
    const w = this.of(id), dx = q.mx - q.x, dz = q.mz - q.z, d = w.d = Math.hypot(dx, dz), ux = dx / (d || 1), uz = dz / (d || 1);
    if (w.x !== null && dt > 0) { const k = 1 - Math.exp(-dt * 7), vx = (q.x - w.x) / dt, vz = (q.z - w.z) / dt, far = Math.hypot(vx, vz) > 14; if (!far) { w.vx += (vx - w.vx) * k; w.vz += (vz - w.vz) * k; } } w.x = q.x; w.z = q.z;
    const close = w.close = w.vx * ux + w.vz * uz, face = q.fx * ux + q.fz * uz, near = clamp(1 - (d - 1.5) / (SEES - 1.5), 0, 1); w.habit = Math.max(0, w.habit - dt / 900);
    if (!q.sees || d > SEES) { w.linger = 0; w.b = Math.max(0, w.b - dt * .09); if (w.b < .12) w.fuse = 0; return false; }
    let g = 0;
    if (close > .5 && face > .35) { g = (.12 + .5 * near * near) * Math.min(1.6, close / 3.1); w.linger = 0; }                     // their own feet, and they can see where they are going
    else if (close < -.5) { g = -(.3 + .1 * Math.min(4, -close)); w.linger = 0; }
    else if (q.quiet) { g = -.12; w.linger = 0; }                                                                               // frightened, and hiding it. That isn't nerve
    else if (d < 6 && face > .5 && !q.busy) { w.linger += dt; if (w.linger > 2.4) g = .05 + .16 * near; }
    else g = face < 0 ? -.1 : -.03;
    w.b = clamp(w.b + g * (g > 0 ? 1 + w.habit : 1) * dt, 0, 1);
    if (w.b >= NOTICE && !w.fuse) w.fuse = Math.max(.05, patience(w.habit, q.hard ?? 1, this.r)); else if (w.b < .12) w.fuse = 0;
    if (!w.fuse || w.b < .2 || d > REACH) return false;
    w.fuse -= dt * (d < 1.7 ? 4 : d < 3.4 ? 1.7 : 1) * (close > .3 ? 1 : .8); if (w.fuse > 0) return false; w.fuse = .001; return true;
  }
  /** A light in its face, from nearer than anybody with any sense. */
  lit(id, d, amount) { if (d > 9) return; const w = this.of(id); w.b = clamp(w.b + amount * (1 + w.habit) * (1 - d / 14), 0, 1); }
  /** They have had what was coming. It will know them next time. */
  paid(id) { const w = this.of(id); w.habit = Math.min(1, w.habit + .34); w.b = 0; w.fuse = 0; w.linger = 0; w.x = null; w.vx = w.vz = 0; }
}

// Ways of deciding that come to backing off, and ways that don't
const COWED = new Set(['flee', 'back', 'leave', 'slip', 'sink', 'weep', 'pass', 'spare', 'take', 'give', 'gone', 'by', 'letgo', 'ignore', 'off', 'shake', 'bluff', 'herd', 'STALK', 'lead', 'observe']);
const KEEN = new Set(['pounce', 'charge', 'strike', 'attack', 'kill', 'mean', 'solid', 'stare', 'come', 'gaze', 'statue', 'again', 'press', 'approach', 'snuff']);
/** The same choice, with somebody bold standing in front of it. Something is always left to choose. */
export function brazen(w, b) {
  if (!(b > .12)) return w; const k = clamp((b - .12) / .4, 0, 1), out = {}; let any = false;
  for (const o in w) { const v = w[o] * (COWED.has(o) ? (1 - k) * (1 - k) : KEEN.has(o) ? 1 + 1.6 * k : 1); out[o] = v; if (v > 0) any = true; } return any ? out : w;
}
