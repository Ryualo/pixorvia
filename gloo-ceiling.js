// ═══════════════════════════════════════════════════════════════════════════════
// HOW IT CROSSES A CEILING
//
// Not the floor crawl turned over. It hangs under the ceiling with its spine to it and
// its belly to you, and holds on by reaching back over its own shoulders. The knees are
// the lowest part of its legs, the hocks go up again, and the feet lie flat behind it.
//
// Six limbs, each with its own hours. The two long arms and the two legs carry it; the two
// small ones at the waist take hold when they can reach and otherwise just hang there.
// Nothing here plays back a cycle. A limb lets go when it has been left too far behind,
// comes down away from the plating, swings under, feels for the next place and digs in,
// and the body goes wherever the ones still holding have put it.
//
//   idle     holding on, breathing, shifting a hand now and then
//   creep    one limb at a time, and it tests each hold before it trusts it
//   crawl    two at a time, front and back never the same side twice
//   fast     three at a time, body flat to the plating, no testing
//   dangle   let down on its legs alone, head first, both long arms loose, until it is level with you
//   observe  stopped, because of you: chest let down, face the right way up, everything still
//   mount    on the wall, arms gone back over its head for the ceiling (or the same undone)
//   drop     it has let go
//
// gloo.js owns the skeleton and calls this whenever there is a ceiling to be on.
// ═══════════════════════════════════════════════════════════════════════════════
import * as THREE from 'three';
import { clamp, lerp } from './sculpt.js';
import { HIP_Y } from './gloo-body.js';

const Vec = THREE.Vector3, rnd = (a, b) => a + Math.random() * (b - a), ease = t => t * t * (3 - 2 * t), damp = (r, dt) => 1 - Math.exp(-r * dt);
const v1 = new Vec(), v2 = new Vec(), v3 = new Vec(), want = new Vec(), vd = new Vec();

// depth: how far the hips hang below the plating. pp/bp/cp: how far pelvis, belly and chest pitch (1.57 is level). neck: how far the head is let down.
// most: limbs allowed off at once. test: does it feel for a hold first. small: how keen the waist arms are to help.
const HANG = {
  idle: { depth: .54, pz: -.3, pp: 1.54, bp: .18, cp: .24, neck: .66, roll: .05, wide: 1, lift: .17, tempo: .62, life: .55, flat: .8, most: 1, test: .8, small: .35 },
  creep: { depth: .48, pz: -.32, pp: 1.53, bp: .16, cp: .22, neck: .6, roll: .06, wide: 1.02, lift: .2, tempo: .66, life: .45, flat: .8, most: 2, test: .6, small: .6 },
  crawl: { depth: .48, pz: -.34, pp: 1.52, bp: .12, cp: .17, neck: .48, roll: .05, wide: 1.05, lift: .17, tempo: 1.12, life: .5, flat: .78, most: 2, test: .25, small: .8 },
  fast: { depth: .43, pz: -.36, pp: 1.5, bp: .05, cp: .08, neck: .3, roll: .035, wide: 1.12, lift: .12, tempo: 1.75, life: .7, flat: .72, most: 3, test: 0, small: .95 },
  observe: { depth: .56, pz: -.27, pp: 1.5, bp: .27, cp: .36, neck: .85, roll: .03, wide: .98, lift: .16, tempo: .55, life: .14, flat: .85, most: 1, test: 1, small: .12 },
  dangle: { depth: .98, pz: -.1, pp: 2.12, bp: .16, cp: .1, neck: .2, roll: .04, wide: .8, lift: .16, tempo: .6, life: .3, flat: .85, most: 1, test: 1, small: 0 },
  mount: { depth: .46, pz: -.3, pp: 1.34, bp: .06, cp: .06, neck: .1, roll: .04, wide: 1.05, lift: .16, tempo: 1.5, life: .4, flat: .8, most: 3, test: 0, small: 0 }
};
const KEYS = Object.keys(HANG.idle);
// Where each would like to be holding, from below the hips: across, along. How long it may be left behind; how long a swing takes it; which way its fingers or toes go
const HOLD = {
  big: { x: -.56, z: .98, wait: 1.3, dur: 1.32, high: 1.25, out: .2, fwd: 1 }, top: { x: .5, z: .8, wait: .95, dur: .98, high: 1, out: .34, fwd: 1 },
  mid: { x: .5, z: .2, wait: .7, dur: .74, high: .7, out: .8, fwd: .6 }, low: { x: -.48, z: .14, wait: .78, dur: .68, high: .7, out: .9, fwd: .35 },
  legR: { x: -.34, z: -.42, wait: 1.15, dur: 1.16, high: 1.35, out: .34, fwd: -1 }, legL: { x: .33, z: -.27, wait: .85, dur: .92, high: 1.1, out: .5, fwd: -1 }
};
// Who goes after whom: a ripple from the back foot forward, that crosses over
const ORDER = ['legL', 'low', 'big', 'legR', 'mid', 'top'], PAIR = { big: 'top', top: 'big', legR: 'legL', legL: 'legR' };

export class CeilingCrawl {
  constructor(rig) {
    this.R = rig; this.state = 'idle'; this.t = 0; this.p = { ...HANG.idle }; this.last = 0; this.pull = new Vec(); this.yawC = this.yawP = this.sagR = 0; this.sway = 0; this.seen = 0; this.away = 0;
    this.small = { mid: { on: false, t: rnd(1, 4) }, low: { on: true, t: rnd(1, 4) } };
  }

  /** What it is up to. Watching you is something it does on purpose, so it takes a moment to start and does not stop at once. */
  choose(dt, s, k) {
    const v = this.R.v, look = v < .35 && s.near < 11 && !s.agony && (s.peeking || s.lit || s.near < 7.5 || s.still); this.seen = clamp(this.seen + (look ? dt : -dt * 1.6), 0, 1.2); this.t += dt;
    const n = k < .97 ? 'mount' : s.act === 'dangle' && v < .4 ? 'dangle' : v > 2.3 ? 'fast' : v > .85 ? 'crawl' : v > .12 ? 'creep' : this.seen > .35 ? 'observe' : 'idle';
    if (n !== this.state && (this.t > .3 || n === 'mount' || n === 'fast')) { this.state = n; this.t = 0; }
    const T = HANG[this.state], r = damp({ fast: 6, mount: 8, observe: 1.7, idle: 1.6, dangle: 1.5 }[this.state] || 3, dt); for (const q of KEYS) this.p[q] += (T[q] - this.p[q]) * (this.R.fresh ? 1 : r); return this.state;
  }

  /** Take the body over from whatever posture it had, by as much as it is off the wall. */
  posture(dt, G, s, k) {
    const p = this.p, R = this.R, T = R.t, n = q => Math.sin(T * q) * .55 + Math.sin(T * q * 1.71 + q * 5) * .3 + Math.sin(T * q * .43 + q) * .35, still = s.still, L = still ? 0 : p.life;
    // It is hanging, so it swings: long slow figures, never the same twice, and a breath you can see in the ribs
    const br = Math.sin(R.brth) * (still ? .25 : 1); G.hip = lerp(G.hip, -(p.depth + n(.21) * .018 * L + br * .005) / HIP_Y, k); G.pz = lerp(G.pz, p.pz, k);
    G.pp = lerp(G.pp, p.pp + n(.29) * .035 * L, k); G.bp = lerp(G.bp, p.bp + n(.37) * .05 * L - br * .014, k); G.cp = lerp(G.cp, p.cp + n(.33) * .06 * L + br * .026, k); G.roll = lerp(G.roll, p.roll + n(.24) * .06 * L, k); G.yaw = lerp(G.yaw, n(.19) * .1 * L, k);
    G.wide = lerp(G.wide, p.wide, k); G.lift = lerp(G.lift, p.lift, k); G.tempo = lerp(G.tempo, p.tempo, k); G.flat = lerp(G.flat, p.flat, k); G.low = 1; G.crutch = 1; G.life = lerp(G.life, p.life, k); G.feel *= 1 - k; G.droop = p.neck * k;
    // Over the top of a sign it pulls itself in flat, head and all
    const w = R.world, q = R.root.parent.position; this.tight = lerp(this.tight || 0, w?.board && this.state !== 'dangle' && w.board(q.x, q.z, 1.25) ? 1 : 0, damp(7, dt)); G.hip += this.tight * .085 / HIP_Y * k; G.droop *= 1 - this.tight * .8;
    if (s.agony) { G.cp += rnd(-.1, .16) * k; G.roll += rnd(-.12, .12) * k; }
  }

  /** The hands lead the chest and the feet lead the hips; nothing makes them agree. Returns nothing: leaves yaw for each end and a sag for the side with no hand on it. */
  body(dt, G) {
    const R = this.R, L = R.limb, z = l => { v1.copy(l.W); return R.toBody(v1); }, held = l => l.on && l.sw >= 1;
    let c = 0, p = 0, sag = 0; if (L.big.on && L.top.on) { const a = z(L.big).z - L.big.hz, b = z(L.top).z - L.top.hz; c = clamp((a - b) * .5, -.34, .34); } if (L.legR.on && L.legL.on) { const a = z(L.legR).z - L.legR.hz, b = z(L.legL).z - L.legL.hz; p = clamp((a - b) * .42, -.3, .3); }
    // Whichever corner has let go drops a little, and comes back up when it catches
    for (const [l, w] of [[L.big, -.13], [L.top, .1], [L.legR, -.07], [L.legL, .06]]) if (!held(l)) sag += w * (l.on ? Math.sin(Math.PI * Math.min(1, l.sw)) : .8);
    const k = damp(R.v > 1.8 ? 9 : 4.5, dt); this.yawC += (c - this.yawC) * k; this.yawP += (p - this.yawP) * k; this.sagR += (sag - this.sagR) * damp(7, dt);
  }

  /** Where a limb would like to take hold. Body space: the plating is y = 0 and everything else is below it. */
  home(l, G) {
    const h = HOLD[l.id], P = l.home || (l.home = new Vec()); P.set(h.x * G.wide, 0, h.z + G.pz * .5 + .12); if (l.arm) P.z += this.yawC * .05 * l.side; P.applyAxisAngle(v1.set(0, 1, 0), -this.R.lag * .8);
    this.within(l, P, l.id === 'big' ? .93 : l.arm ? .88 : .86); l.hx = P.x; l.hz = P.z; return P;
  }
  within(l, H, k, more = 0) { const S = l.base(v2), reach = l.reached(this.R.flat || 0) * k, y = Math.abs(S.y) - (l.arm ? 0 : .13), r = Math.sqrt(Math.max(.012, reach * reach - y * y)) + more, x = H.x - S.x, z = H.z - S.z, d = Math.hypot(x, z); if (d > r) { H.x = S.x + x * r / d; H.z = S.z + z * r / d; } }

  /** Which limbs are holding, which let go now, and where each one that has let go is on its way to. */
  support(dt, G, s) {
    const R = this.R, v = R.v, L = R.limb, st = this.state, fast = clamp(v / 4.5, 0, 1), span = clamp(.42 + .24 * v, .42, 1.1), solid = R.hangK > .97; R.flat = G.flat;
    vd.set(0, 0, 0); if (v > .05) { vd.copy(R.rv).divideScalar(v); if (!solid) { vd.set(0, 0, Math.sign(vd.z || 1)); } }
    for (const id of ['legR', 'legL', 'big', 'top']) L[id].want = st !== 'dangle' || !L[id].arm || this.t < (id === 'top' ? .5 : 1.1);
    for (const id of ['mid', 'low']) { // the small ones: they come and go, one more willing than the other, and only if there is something within reach
      const q = this.small[id], l = L[id]; if ((q.t -= dt) <= 0) { q.on = Math.random() < this.p.small * (id === 'low' ? 1.1 : .85); q.t = q.on ? rnd(2.5, 9) : rnd(1.5, 7); } l.want = solid && q.on && Math.abs(l.base(v1).y) < l.reached(G.flat) * (l.on ? .98 : .94);
    }
    if (R.holding) for (const id in R.holding) L[id].want = false;
    const top = R.root.parent ? R.root.parent.position.y + R.H : R.H; let air = 0; for (const l of R.all) { if (l.want) this.home(l, G); if (l.on && l.sw < 1) air += PAIR[l.id] ? 1 : .4; }
    const cand = [];
    for (const l of R.all) {
      if (!l.want) { if (l.on) R.letGo(l, s); continue; }
      const h = HOLD[l.id], H = want.copy(l.home).add(l.jit);
      if (R.fresh) { v1.copy(H); R.land(l, v1, l.W, l.N); this.point(l); l.on = true; l.sw = 1; l.hold = rnd(0, 1); R.target(l, G, l.cur); continue; }
      if (!l.on) { l.on = true; l.W.copy(R.toWorld(v1.copy(l.cur))); l.N.set(0, -1, 0); this.begin(l, G, fast, h); l.arriving = true; l.arrive = 0; continue; }
      l.hold += dt; if (l.sw < 1) continue;
      const c = R.toBody(v1.copy(l.W)), S = l.base(v2), ex = c.x - H.x, ez = c.z - H.z, back = -(ex * vd.x + ez * vd.z), side = Math.sqrt(Math.max(0, ex * ex + ez * ez - back * back)), off = l.arm ? 0 : -.13, far = Math.hypot(c.x - S.x, c.y + off - S.y, c.z - S.z) / l.reached(G.flat);
      const taut = l.arm ? l.goal.distanceTo(S) / l.reach : 0; if (taut > 1.03 && !PAIR[l.id]) { R.letGo(l, s); this.small[l.id].t = rnd(.25, .9); this.small[l.id].on = false; continue; }
      l.back = back; l.need = Math.max(back / (span * .5 * h.wait * l.odd), side / (.2 * h.wait), far > .955 ? 1.15 + (far - .955) * 26 : 0, taut > .99 ? 1.3 + (taut - .99) * 12 : 0, Math.abs(c.y) > .16 ? 1.7 : 0, solid && Math.abs(l.W.y - top) > .05 ? 2.6 : 0);                     // taken on the way up, and there is nothing there now
      // Left alone it still does not keep still for ever: a hand that has been there a while goes and finds somewhere no different
      if (l.need > 1 || v < .15 && !s.still && l.hold > (st === 'observe' ? 5 : 2.6) && Math.random() < dt * (st === 'observe' ? .05 : .2) * (l.arm ? 1.2 : .7)) cand.push(l);
    }
    for (const c of cand) { const turn = (ORDER.indexOf(c.id) - this.last + 6) % 6; c.due = c.need + c.hold * (.7 + v) + (turn === 1 ? .7 : turn === 0 ? -.5 : 0); } cand.sort((a, b) => b.due - a.due);
    const most = Math.max(1, Math.round(v < .55 ? 1 : this.p.most)) + (st === 'mount' ? 1 : 0);
    for (const c of cand) {
      const torn = c.need > 2.3; if (!torn && air >= most) continue;
      const q = PAIR[c.id] && L[PAIR[c.id]]; if (q && (!q.on || q.sw < (v > 3 ? .62 : .96)) && !(torn && c.need > 3.2)) continue;                       // never both hands, never both feet
      R.lift(c, s); this.begin(c, G, fast, HOLD[c.id]); this.last = ORDER.indexOf(c.id); air += PAIR[c.id] ? 1 : .4;
    }
    for (const c of R.all) { if (c.on) this.carry(c, dt, G, s, span, fast); else if (!c.arm) R.freeLeg(c, dt, v3.copy(c.base(v2)).add(v1.set(c.side * .12, -.62, -.28))); }
  }

  begin(l, G, fast, h) {
    l.from.copy(l.W); l.fromN.copy(l.N); l.sw = 0; l.dur = clamp(lerp(.62, .17, fast) * h.dur * rnd(.84, 1.24) / Math.max(.5, G.tempo), .11, Math.min(1.5, .36 / Math.max(.2, this.R.v))); l.high = G.lift * h.high * rnd(.75, 1.25);
    l.test = l.arm && Math.random() < this.p.test ? rnd(.05, .11) : 0; l.jit.set(rnd(-.07, .07), 0, rnd(-.09, .09)); l.odd = rnd(.8, 1.22); l.skew = rnd(-.22, .22); l.thr = 1;
  }
  /** Which way fingers and toes lie: hands go ahead of it, feet trail out behind. */
  point(l) { const h = HOLD[l.id]; l.F.set(l.side * h.out + (l.skew || 0), 0, h.fwd).transformDirection(this.R.root.matrixWorld); l.F.addScaledVector(l.N, -l.F.dot(l.N)).normalize(); }

  /** One limb, one frame: hold on, or be somewhere between two holds. */
  carry(c, dt, G, s, span, fast) {
    const R = this.R;
    if (c.sw < 1) {
      c.sw = Math.min(1, c.sw + dt / c.dur); const u = c.sw, left = (1 - u) * c.dur, v = R.v, H = want.copy(c.home).add(c.jit).addScaledVector(vd, Math.min(span * .45, v * .4) + v * left); this.within(c, H, .93, v * left); R.land(c, H, c.to, c.toN);
      // Peels off slowly, swings through low, slows to feel for it, then all at once
      const w = u < .82 ? ease(u / .82) : 1, x = lerp(w, ease(u), .3); c.W.lerpVectors(c.from, c.to, x); c.N.lerpVectors(c.fromN, c.toN, x).normalize();
      const arc = Math.sin(Math.PI * Math.pow(Math.min(1, u * 1.02), c.arm ? .8 : .7)), tap = c.test && u > .72 ? c.test * Math.abs(Math.sin((u - .72) / .28 * Math.PI * 2)) : 0; c.W.addScaledVector(c.N, (arc * c.high * (c.test ? 1 - .35 * ease(clamp((u - .5) * 3, 0, 1)) : 1) + tap) * R.root.scale.x); this.point(c);
      if (u >= 1) { c.W.copy(c.to); c.N.copy(c.toN); c.hold = 0; R.plant(c, s, fast); }
    }
    R.target(c, G, c.goal); if (c.arriving) { c.arrive = Math.min(1, (c.arrive || 0) + dt * 4); c.cur.lerp(c.goal, ease(c.arrive)); if (c.arrive >= 1) c.arriving = false; } else c.cur.copy(c.goal);
    if (!c.arm) { // the knee hangs. It is the hock that is up by the plating
      c.hint = c.hintV || (c.hintV = new Vec()); c.hint.set(c.side * .5, -1, .25); c.hintW = .92; c.roof = -.075; c.solve(c.cur); R.footing(c, dt);
    }
  }
  /** Elbows: the big one nearly straight ahead of it, the thin one cocked out to the side, the small ones folded close. */
  elbow(l, out) { return l.id === 'big' ? out.set(-.7, -.55, -.3) : l.id === 'top' ? out.set(1, -.12, -.35) : out.set(l.side, -.1, -.55); }
}
