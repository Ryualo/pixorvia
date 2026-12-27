// ═══════════════════════════════════════════════════════════════════════════════
// How a person stands and walks, for something that has only ever watched it done.
//
//   Feet     where each shoe is on the deck. One that is down stays exactly where it was put
//            until it is picked up: nothing in here slides. The body goes ahead and the feet
//            come after it, which is what walking is.
//   leg      hip and knee, worked out from where the shoe has to be
//   Balance  a person on a ship that is rolling: upright a moment late, and a little too far
//   Habits   what people do with themselves while they wait. It has these off by heart, and
//            that is what is wrong with them: now and then it does one twice, exactly alike,
//            or stops half way through and has to think what came next
//
// Metres, seconds, radians. +z is out of the chest; side 0 is x < 0. No imports and no game
// objects: the tests run it on its own. gloo.js (Passenger) puts it on the bones.
// ═══════════════════════════════════════════════════════════════════════════════
const clamp = (x, a, b) => Math.max(a, Math.min(b, x)), lerp = (a, b, t) => a + (b - a) * t, ease = t => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); }, damp = (r, dt) => 1 - Math.exp(-r * dt), turn = a => Math.atan2(Math.sin(a), Math.cos(a));

export const SCALE = .8, WIDE = .104;                                          // the disguise's size, and how far each shoe is from the middle
const SIDE = [-1, 1], GO = .16, HOP = .34;                                     // GO: slower than this is standing. HOP: seconds for a step taken on the spot

/** Half of how far the body travels over a shoe that is down, and the share of the time that it is. Faster: longer, then airborne. */
export const stride = v => ({ half: clamp(.12 + .125 * v, .14, .34), duty: clamp(.66 - .085 * (v - .8), .36, .66) });

export class Feet {
  constructor() { this.f = SIDE.map(s => ({ s, x: 0, z: 0, yaw: 0, up: 0, pitch: 0, on: true, u: 0, fx: 0, fz: 0, fyaw: 0, h: 0, fh: 0 })); this.ground = () => 0; this.vx = this.vz = this.v = 0; this.phase = 0; this.going = false; this.wait = 0; this.wide = 0; this.onLand = null; this.fresh = true; }
  rest(f, x, z, yaw) { const c = Math.cos(yaw), n = Math.sin(yaw), w = f.s * (WIDE + this.wide), b = -.008; return [x + w * c + b * n, z - w * n + b * c, yaw + f.s * .13]; }
  reset(x, z, yaw) { for (const f of this.f) { [f.x, f.z, f.yaw] = this.rest(f, x, z, yaw); f.up = f.pitch = f.u = 0; f.on = true; f.h = this.ground(f.x, f.z); } this.x = x; this.z = z; this.vx = this.vz = this.v = 0; this.going = false; this.fresh = false; this.wait = .4; }
  lift(f) { f.on = false; f.u = 0; f.fx = f.x; f.fz = f.z; f.fyaw = f.yaw; f.fh = f.h; }
  /** On its way from one step to another: over the edge of it first, and then down on to it. */
  over(f, x, z, u) { const to = this.ground(x, z), d = to - f.fh; if (Math.abs(d) < 1e-4) { f.h = to; return; } const e = d > 0 ? ease(Math.min(1, u * 1.5)) : ease(Math.max(0, u * 1.5 - .5)); f.h = f.fh + d * e; f.up += Math.sin(Math.PI * u) * Math.min(.09, Math.abs(d) * .3); }
  land(f, hard) { f.h = this.ground(f.x, f.z); f.on = true; f.up = 0; f.pitch = 0; f.u = 0; this.onLand?.(f, hard); }
  /** The body is at x, z facing yaw. live: 1 = getting on with it, 0 = stopped where it is, on one leg if that is how it was caught. */
  tick(dt, x, z, yaw, live = 1) {
    if (this.fresh || dt <= 0) { if (this.fresh) this.reset(x, z, yaw); return; } const dx = x - this.x, dz = z - this.z, gone = Math.hypot(dx, dz); if (gone > 1.1) return this.reset(x, z, yaw); this.x = x; this.z = z;
    const k = damp(gone / dt > this.v ? 14 : 20, dt); this.vx += (dx / dt - this.vx) * k; this.vz += (dz / dt - this.vz) * k; const v = this.v = Math.hypot(this.vx, this.vz), go = v > GO && gone > 0; if (go) live = 1;
    const [A, B] = this.f;
    if (go) {
      const { half, duty } = stride(v), ux = this.vx / v, uz = this.vz / v, ahead = ux * Math.sin(yaw) + uz * Math.cos(yaw);
      if (!this.going) {                                                                          // which one goes first: one that is up already, or else whichever has been left behind
        const back = this.f.map(f => (x - f.x) * ux + (z - f.z) * uz), i = !A.on ? 0 : !B.on ? 1 : back[0] >= back[1] ? 0 : 1, f = this.f[i]; this.phase = duty + (f.on ? 0 : f.u) * (1 - duty) - i * .5 + 1; this.going = true;
      }
      this.phase += gone * duty / (2 * half);                                                     // by distance and not by the clock, or it would skate
      this.f.forEach((f, i) => {
        const q = (this.phase + i * .5) % 1; if (q < duty) { if (!f.on) { [f.x, f.z, f.yaw] = this.aim(f, x, z, yaw, ux * half, uz * half); this.land(f, clamp(.35 + v * .25, .35, 1)); } const [rx, rz] = this.rest(f, x, z, yaw), late = clamp(((rx - f.x) * ux + (rz - f.z) * uz) / half, 0, 1.2); f.pitch = ahead * Math.max(0, late - .35) * .6; f.up = Math.abs(f.pitch) * .105; return; }
        if (f.on) this.lift(f); const u = f.u = (q - duty) / (1 - duty), left = (1 - u) * 2 * half * (1 - duty) / duty, [tx, tz, ty] = this.aim(f, x, z, yaw, ux * (half + left), uz * (half + left)), e = ease(u);
        f.x = lerp(f.fx, tx, e); f.z = lerp(f.fz, tz, e); f.yaw = f.fyaw + turn(ty - f.fyaw) * e; f.up = Math.sin(Math.PI * Math.pow(u, .8)) * clamp(.045 + .035 * v, .05, .16) + (1 - e) * .035; f.pitch = ahead * lerp(.42, -.2, ease(u * 1.15)) * Math.min(1, v) * (u > .92 ? (1 - u) / .08 : 1); this.over(f, tx, tz, u);
      }); return;
    }
    this.going = false; this.wait -= dt * live; let up = false;
    for (const f of this.f) {
      if (f.on) { f.pitch *= 1 - damp(12, dt * live); f.up = Math.abs(f.pitch) * .105; continue; } up = true; f.u = Math.min(1, f.u + dt * live / HOP); const [tx, tz, ty] = this.rest(f, x, z, yaw), e = ease(f.u);
      f.x = lerp(f.fx, tx, e); f.z = lerp(f.fz, tz, e); f.yaw = f.fyaw + turn(ty - f.fyaw) * e; f.up = Math.max(0, Math.sin(Math.PI * f.u) * .045 + (f.pitch > 0 ? f.pitch * .105 * (1 - f.u) : 0)); f.pitch *= 1 - damp(10, dt * live); this.over(f, tx, tz, f.u); if (f.u >= 1) this.land(f, .3);
    }
    if (up || live < .5) return;
    // Standing. If one is not under it any more, because it has turned or leaned, that one is brought in; never both
    let worst = null, much = 0; for (const f of this.f) { const [rx, rz, ry] = this.rest(f, x, z, yaw), a = Math.hypot(rx - f.x, rz - f.z), m = a / .06 + Math.abs(turn(ry - f.yaw)) / .3; if (m > much) { much = m; worst = f; } }
    if (much > 1 && (much > 2.2 || this.wait <= 0)) { this.lift(worst); this.wait = .12; }
  }
  aim(f, x, z, yaw, dx, dz) { const [a, b, c] = this.rest(f, x, z, yaw); return [a + dx, b + dz, c]; }
  /** -1..1: which of them the weight is over. */
  get weight() { const [A, B] = this.f; return A.on === B.on ? 0 : A.on ? -1 : 1; }
}

/**
 * Thigh t and shin u as they were modelled ([x, y, z], from each joint to the next), and D, from the hip to where the ankle has to be.
 * F: which way the knee may go. Gives q, the hip's 3×3 rotation by rows, and bend, the knee's about its own x. short: out of reach, by this much.
 */
export function leg(t, u, D, F) {
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], T = Math.hypot(...t), U = Math.hypot(...u), full = (T + U) * .9995, far = Math.hypot(...D) || 1e-6, d = clamp(far, Math.abs(T - U) + .02, full);
  const A = t[1] * u[1] + t[2] * u[2], B = t[2] * u[1] - t[1] * u[2], R = Math.hypot(A, B), bend = Math.atan2(B, A) + Math.acos(clamp(((d * d - T * T - U * U) / 2 - t[0] * u[0]) / R, -1, 1)), c = Math.cos(bend), s = Math.sin(bend);
  const chord = [t[0] + u[0], t[1] + u[1] * c - u[2] * s, t[2] + u[1] * s + u[2] * c];
  const frame = (y, z) => { const l = Math.hypot(...y), Y = y.map(q => q / l), k = dot(z, Y), Z = z.map((q, i) => q - Y[i] * k), m = Math.hypot(...Z) || 1; for (let i = 0; i < 3; i++) Z[i] /= m; return [[Y[1] * Z[2] - Y[2] * Z[1], Y[2] * Z[0] - Y[0] * Z[2], Y[0] * Z[1] - Y[1] * Z[0]], Y, Z]; };
  const a = frame(chord, [0, 0, 1]), b = frame(D, F), q = []; for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) q.push(b[0][i] * a[0][j] + b[1][i] * a[1][j] + b[2][i] * a[2][j]);
  return { q, bend, short: Math.max(0, far - full) };
}

/** Upright is where the lamps hang, not where the deck says. x, z: how far over the top of it is, per metre, along the ship's own axes. */
export class Balance {
  constructor() { this.x = this.z = this.vx = this.vz = 0; }
  tick(dt, sx, sz) { for (let n = Math.ceil(dt / .02), h = dt / n; n-- > 0;) { this.vx += ((-sx * .9 - this.x) * 9 - this.vx * 2.9) * h; this.vz += ((-sz * .9 - this.z) * 9 - this.vz * 2.9) * h; this.x += this.vx * h; this.z += this.vz * h; } }
}

/* ═════════════════════════════════════ WHAT PEOPLE DO ═════════════════════════════════════ */
// An arm is [forward, across, out, elbow]; a head is [down, round, over]. w: how likely. walk: can be done on the way somewhere.
// at(u, s): u runs 0..1 between putting it on and taking it off again. s is +1 or -1, whichever hand it uses.
const wob = (u, n) => Math.sin(u * Math.PI * 2 * n);
export const HABITS = {
  watch: { w: 1.3, len: [2, 3.4], in: .55, at: (u, s) => ({ near: [-.62, -.55, .1, -1.5], head: [.42, s * .34, 0], body: s * .06 }) },
  neck: { w: 1, len: [1.8, 2.6], in: .7, walk: true, at: u => ({ head: [.22 * wob(u, .5), .1, .34 * wob(u, 1)] }) },
  sleeve: { w: 1, len: [1.8, 3], in: .5, at: (u, s) => ({ near: [-.42, -.5, .06, -1.25 + .05 * wob(u, 5)], far: [-.5, -.72, .02, -1.32 + .16 * wob(u, 5)], head: [.3, s * .2, 0] }) },
  pockets: { w: 1.1, len: [2, 3.2], in: .4, at: (u, s) => ({ near: [.12 + .1 * wob(u, 4), .1, .22, -.85 - .12 * wob(u, 4)], far: [.05 - .1 * wob(u, 4), .1, .22, -.8 + .12 * wob(u, 4)], head: [.36, s * .24 * wob(u, 1), 0], body: s * .07 * wob(u, 1) }) },
  collar: { w: .8, len: [1.3, 2.2], in: .5, at: (u, s) => ({ near: [-1.05, -.65, .22, -2.05 + .08 * wob(u, 3)], head: [.06, -s * .18, s * .12] }) },
  face: { w: .8, len: [1.6, 2.6], in: .5, at: (u, s) => ({ near: [-1.32, -.5, .12, -2 + .1 * wob(u, 1.5)], head: [.34 + .05 * wob(u, 1.5), 0, 0] }) },
  about: { w: 1.4, len: [2.2, 4.2], in: .6, walk: true, at: (u, s) => ({ head: [-.02, s * (u < .52 ? .85 : -.7), 0], body: s * (u < .52 ? .14 : -.1) }) },
  up: { w: .5, len: [1.6, 3], in: .8, walk: true, at: (u, s) => ({ head: [-.42, s * .2, s * .05] }) },
  sigh: { w: .7, len: [1.6, 2.2], in: .8, at: u => ({ head: [.2, 0, 0], breath: Math.sin(u * Math.PI) * 2.2 }) }
};
export class Habits {
  constructor(r = Math.random) { this.r = r; this.next = .6 + r() * 1.5; this.now = null; this.last = null; }
  between(a, b) { return a + this.r() * (b - a); }
  /** Gives { near, far, head, body, breath, s, k } for whatever it is doing with itself now, or null. k: how far into the gesture it is, 0..1. */
  tick(dt, walking = false) {
    let N = this.now;
    if (N && walking && !HABITS[N.name].walk) N.end = Math.min(N.end, N.t + .3);
    if (!N) { if ((this.next -= dt) > 0) return null; N = this.now = this.pick(walking); }
    if (N.stuck > 0 && N.t > N.jam) N.stuck -= dt; else N.t += dt;                                   // it has lost its place
    const H = HABITS[N.name], k = ease(N.t / H.in) * ease((N.end + H.in - N.t) / H.in);
    if (N.t > N.end + H.in) { this.last = N; this.now = null; this.next = N.again > 0 ? .12 : this.between(.7, 4.2); return null; }
    return Object.assign(H.at(clamp((N.t - H.in * .5) / N.end, 0, 1), N.s), { s: N.s, k });
  }
  pick(walking) {
    const L = this.last; if (L?.again > 0 && (!walking || HABITS[L.name].walk)) return { ...L, t: 0, end: L.full, again: L.again - 1, stuck: L.jammed };          // the same, to the frame
    let s = 0; const w = n => walking && !HABITS[n].walk || n === L?.name ? 0 : HABITS[n].w; for (const n in HABITS) s += w(n); let q = this.r() * s, name = 'about'; for (const n in HABITS) if (w(n) > 0 && (q -= w(n)) <= 0) { name = n; break; }
    const len = this.between(...HABITS[name].len), jammed = this.r() < .24 ? this.between(.7, 1.9) : 0; return { name, s: this.r() < .5 ? -1 : 1, t: 0, end: len, full: len, jam: len * this.between(.3, .7), stuck: jammed, jammed, again: this.r() < .2 ? 1 + (this.r() * 2 | 0) : 0 };
  }
}

/** What it has been told to do with its arms and head (gloo-tactics.js: rigAct). t: how long it has been at it. */
export const POSES = {
  shake: t => ({ both: [-.16, -.35, .02, -.7], head: [.52, 0, 0], jog: (.6 + .4 * Math.sin(t * 1.9)) * Math.abs(Math.sin(t * 13)) }),             // laughing, or the other thing. Not from behind
  wave: t => ({ near: [-2.55, 0, .3 + .2 * Math.sin(t * 2.6) * ease(t - 1.2), -.35], head: [-.06, 0, 0] }),
  ear: t => ({ near: [-1.25, 0, .25, -1.05], head: [.12, .72, .14], bow: .17 + .008 * Math.sin(t * 1.4) }),
  knock: t => { const q = t < .35 ? 0 : Math.max(0, Math.sin((t - .35) * 15)) * (t < 1.6 ? 1 : 0); return { near: [-1.15 - .1 * q, 0, .02, -1.25 + .34 * q], head: [.1, 0, 0], bow: .07 }; },
  offer: t => ({ near: [-1.12, 0, .12, -.42 - .5 * Math.pow(Math.max(0, Math.sin(t * 2.1)), 3)], head: [.1, 0, .1] })
};
