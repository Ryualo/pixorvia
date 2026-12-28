// ═══════════════════════════════════════════════════════════════════════════════
// THE FIVE DEATHS
//
// What happens after the wait (fright.js: LEADS) is over. No two of them go to the same
// places, show it from the same side, or end alike:
//
//   SKULL_SLAM   it comes the whole length of the corridor at you. You are thrown; it
//                walks over, in its own time, and puts its hand across your eyes. (way 2:
//                it swings you from one side of itself to the other by the leg)
//   CHOKE_HANG   up, by the neck, and along the ceiling with you as fast as it can go.
//                Then it lets go. You are looking up at it when it does the same
//   ANKLE_DRAG   on the floor, backwards, into the dark, with the lamps going out one
//                after another. Then nothing at all. Then your torch comes on
//   JAW_RIP      one hand on top of your head, the fingers of the other in your mouth. It
//                pulls, and it has all the time it needs. Then it shows you what it has.
//                (way 1: it leaves that alone, and turns your head round instead. The last
//                thing you see is it walking away from you, and then not walking away)
//   ENGULF       it stands up out of the floor, opens, and comes down over your head,
//                and you go on seeing for a while
//
// Each is a function of T, in seconds of its own (LENGTH), and says where everything
// should be:  P  your eyes;  B  its body, in plain terms (gloo.js: strike);  and S:
//   w, gap     how much of the picture its face is to have, and from how near
//   free, yaw  the camera is not being pointed at its face, but there
//   world      where it is, if that isn't in front of where you were: { x, y, z, yaw }
//   gait       it is going somewhere on its own legs: the body's own running, walking and
//              climbing (gloo.js: pose), and not something held up in front of you
//   lamps      how much is left of the light in the ship
//   held       which of its hands have hold of you. Where they really are is where you go: your
//              view is on the end of its arm, and is dragged, tipped and shaken by it (jumpscare.js: _grip)
//   nod        [pitch, yaw, roll] added after its face has been found
//   after      done once your eyes are where they are going to be: what is fastened to them (gore.js)
//   own        how much of it moves by itself (jumpscare.js: _own)
// ═══════════════════════════════════════════════════════════════════════════════
import * as THREE from 'three';
import { clamp, lerp, ease } from './fright.js';

const ramp = (T, a, b) => clamp((T - a) / (b - a), 0, 1), turn = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a)), PI = Math.PI;
const E1 = new THREE.Euler(0, 0, 0, 'YXZ'), W1 = new THREE.Vector3(), W2 = new THREE.Vector3(), W3 = new THREE.Vector3(), Q1 = new THREE.Quaternion(), Q2 = new THREE.Quaternion(), Q3 = new THREE.Quaternion(), X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0);

export const Deaths = {
  /** The way it is going to go, and where along it `p` metres is. */
  _way(p, side = 0) { const R = this.v.R; return { x: this.act.x + R.x * p + R.z * side, z: this.act.z + R.z * p - R.x * side }; },
  /** Turn to look that way: as fast as `rate` says, from wherever you were looking. */
  _steer(P, S, yaw, pitch, rate, dt) { const v = this.v, k = Math.min(1, dt * rate); v.fy += turn(v.fy, yaw) * k; v.fp += (pitch - v.fp) * k; S.free = true; S.yaw = v.fy; P.pitch = v.fp; },
  /** The pitch at which its face is in the middle, from where you are now. */
  _up(P, most = 1.35) { const h = this._headV; return clamp(Math.atan2(h.y - P.y, Math.max(.05, Math.hypot(h.x - P.x, h.z - P.z))), -1.2, most); },
  /** A place fixed to the front of your face: right, up, forward. Whichever way up you are. */
  _lens(P, side, up, fwd, more) { W1.set(side, up, -fwd).applyEuler(E1.set(this.v.lp ?? (P.pitch || 0), this.v.fy, this.v.lr ?? (P.roll || 0), 'YXZ')); return { x: P.x + W1.x, y: Math.max(this.F + .03, P.y + W1.y), z: P.z + W1.z, w: 1, ...more }; },
  /** Something of the ship's, or of its body's, from a real place. */
  _near(name, q, gain = 1, o) { return !!this.g.foley?.play(name, { x: q.x, y: (q.y ?? .2) + this.F, z: q.z }, gain, { far: 30, ...o }); },
  /** The same, from somewhere given in the ship's own terms: a hand, or your face. */
  _here(name, q, gain = 1, o) { return !!this.g.foley?.play(name, q, gain * (this.soft ? .65 : 1), { far: 30, ...o }); },
  /** Out of your own mouth, and not out of its. */
  _me(name, gain = 1, rate = 1, o = {}) { const v = this.v, P = this.P; return !!this.g.voice?.play({ v: name, i: this.act.take + v.said++, r: rate * (.94 + ((this.act.seed % 97) / 97) * .14), a: gain, x: P.x, z: P.z }, this.mine ? 0 : this.g.monster.dist?.() ?? 9, { dry: this.mine, side: null, ...o }); },
  /** The way your eyes are, once everything has been done to them. */
  _eyes(P) { return Q1.setFromEuler(E1.set(P.pitch, P.yaw, P.roll, 'YXZ')); },
  /** Your legs, one of them in its hand. dx, dz: from your head to your feet. up: how high your hips are. */
  _legs(P, dx, dz, up, s, loose = 1) {
    if (!this.mine || !this.gore) return; const A = this.g.monster.rig.palmAt('big', W2, .5), e = .22, hip = W3.set(P.x + dx * e, P.y + up - .2, P.z + dz * e), k = Math.sin(s * 11) * .12 * loose, side = this.act.flip, other = new THREE.Vector3(hip.x + dx * (.8 - Math.abs(k)) + dz * (.42 + k) * side, this.F + .11 + Math.abs(Math.sin(s * 9)) * .13 * loose, hip.z + dz * (.8 - Math.abs(k)) - dx * (.42 + k) * side); this.gore.legs(hip, A, other, new THREE.Vector3(-dx * .25, 1, -dz * .25), side);
  },
  /** Again and again, while something goes on. */
  _every(k, gap, when, fn) { const v = this.v, n = '_' + k; if (!when) { v[n] = undefined; return; } if (v[n] === undefined || this.now >= v[n]) { v[n] = this.now + gap * (.82 + v.r() * .36); fn(); } },
  _hush(to = .02) { if (this.mine && !this.soft) this.g.audio?.hold?.(to); },
  _loud() { if (this.mine) this.g.audio?.letGo?.(); },
  _pulse(amt) { if (this.mine) this.g.audio?.heart?.(0, amt); },

  // ── The whole length of the corridor ──
  SKULL_SLAM(T, s, P, B, act, S, dt) {
    const v = this.v, R = v.R, F = this.F, eye = this.g.eye, L = clamp(R.l, .7, 9), back = clamp(R.b, 0, 3.4), t0 = .42, t1 = 1.38, along = Math.atan2(-R.x, -R.z), it = d => ({ ...this._way(d), y: 0, yaw: R.a + PI });
    S.own = .15; if (T < t1) {
      // The light winks. It isn't in front of you any more: it is down there, on all fours
      const q = ramp(T, t0, t1), d = lerp(L, .6, q ** 1.55); this._dim = T < .13 ? 0 : 1; S.lamps = T < .13 ? .1 : .75; S.body = T > .16; S.world = it(d); S.gait = { crawl: 1, chasing: true, speed: q > 0 ? 9 : 0, jaw: .3 + q };
      this.once('wink', true, () => { this.g.audio?.click?.(); }); this._steer(P, S, along, this._up(P, .5) * (T > .3 ? 1 : 0), T < .2 ? 30 : 13, dt);
      this.once('see', T > .24, () => this.cry('snarl', .8, .8)); this._every('gallop', lerp(.17, .1, q), q > 0, () => { this.thing('boom', .16 + q * .5, 1.35 - q * .3); v.trauma = Math.max(v.trauma, .12 + q * .45); }); this.once('scr', q > .42, () => this.scream(1)); P.y += Math.sin(s * 40) * .012 * q; S.fov = 10 * q; return;
    }
    const t = T - t1; if (act.way === 2 && L > 2.2) return this._swing(t, s, P, B, act, S, dt, along);
    // Backwards, further than you would have thought
    const q = ramp(t, 0, .56), p = -back * (1 - (1 - q) ** 2), at = this._way(p), rest = 2.35, near = -back + .72, side = act.flip; P.x = at.x; P.z = at.z; P.y = F + lerp(eye, .17, q * q) + Math.sin(q * PI) * .42;
    this.once('hit', true, () => { this.hit(1.8, { bone: true, cls: 'blood-active', dir: side }); this._shush(.05); this._here('seize', P, 1.6); this._me('gag', .8, 1.15); }); this.once('land', q > .97, () => { this.hit(1.5, { cls: 'crack-active', dir: -side }); this._here('body-fall', P, 2); if (this.mine) this.g.audio?.deafen?.(300, 4.5); this._ringing?.(1.4); });
    { const w = 1 - ramp(t, .1, .3); if (w > 0) B.hold = { big: this._lens(P, .02 * side, .02, .16, { w, curl: .25, palm: .5 }) }; }                      // the flat of its hand, and it goes through where you were
    if (q < 1) { v.fp = lerp(-.05, 1.25, ease(q)); v.fy = along; S.free = true; S.yaw = v.fy; P.pitch = v.fp; P.roll = side * lerp(0, 5.75, ease(q)); } else { this._steer(P, S, along, clamp(this._up(P), .1, 1.15), t < 1 ? 1.4 : 5, dt); P.roll = -.53 * side + .16 * side * ease(ramp(t, 1, 3)) + Math.sin(s * 1.9) * .015; P.y += Math.sin(s * 2.4) * .006; }
    if (t < 1.15) { const c = ease(ramp(t, .1, .5)); S.world = it(.5); B.torsoY = 1.05 - .4 * c; B.torsoPitch = .5 + .6 * c; B.headPitch = -.5 * c; B.armPitchL = -1 + .5 * c; B.armPitchR = -.9 + .3 * c; B.jawOpen = .9 - .9 * c; S.own = .05; }           // it stays where it hit you, and listens
    else if (t < rest) { const g = ease(ramp(t, 1.2, rest)); S.world = it(lerp(.5, near, ramp(t, 1.45, rest))); S.gait = { crawl: 1 - ease(ramp(t, 1.15, 1.6)), speed: 1.8, jaw: .05 + .1 * g, roll: .5 * side }; }
    else { // and it has all the time in the world
      const c = ease(ramp(t, rest, rest + .9)), k = ease(ramp(t, rest + .75, rest + 1.55)), close = ease(ramp(t, rest + 1.4, rest + 1.75)); S.world = it(near + .1 * c); S.fill = [0, .2, 0]; S.lit = .5; B.torsoY = 1.15 - .6 * c; B.torsoPitch = .2 + 1.35 * c; B.headPitch = -.35 * c; B.headRoll = .55 * c; B.neckLong = .7 * c; B.jawOpen = -.3 + (act.way === 1 ? 1.5 * Math.sin(ramp(t, rest + .45, rest + 1) * PI) : 0); B.armPitchL = -1.1 * c; B.armPitchR = -.3; S.own = .06;
      B.hold = { big: this._lens(P, lerp(-.45, .01, k), lerp(.35, .0, k), lerp(.75, .1 - .045 * close, k), { w: Math.max(c * .6, k), curl: lerp(-.25, .5, close), palm: .45 }) }; S.lamps = 1 - .5 * k; this._dim = 1 - .55 * k - .45 * close; this.once('sigh', t > rest + .15, () => this.cry('inhale', .6, .75)); this.once('scr2', act.way === 1 && t > rest + .5, () => this.cry('shrill', .8, .8)); if (k > .5) S.held = ['big']; this.once('skin', k > .75, () => { this._here('seize', this._lens(P, 0, 0, .1), 1.2, { rate: .85 }); this._hush(.12); }); this.once('press', close > .3, () => { this._here('gristle', this._lens(P, 0, 0, .1), 1.6, { rate: .8 }); this._me('gag', .7, .9); });
    }
    this._every('steps', .42, t > 1.5 && t < rest, () => { this.thing('boom', .32, 1.25); v.trauma = Math.max(v.trauma, .22); });
  },
  /** By the leg, over its head, and down the other side. Twice. You are on the end of its arm the whole time. */
  _swing(t, s, P, B, act, S, dt, along) {
    const v = this.v, F = this.F, R0 = v.R.a, n = 2, one = .66, t0 = .5, i = Math.min(n - 1, Math.max(0, (t - t0) / one | 0)), q = ramp(t - t0 - i * one, 0, one * .8), a = ease(q) ** 1.35 * PI, from = i & 1 ? 1 : -1, r = Math.min(1.75, v.R.l * .5), c = 1, end = t0 + n * one, fly = ramp(t, end + .1, end + .5), last = n & 1 ? 1 : -1, high = Math.min(3.05, (this.g.world?.ceilAt?.(act.x, act.z) ?? 4.4) - .9);
    // Off your feet first
    this.once('hit', true, () => { this.hit(1.1, { cls: 'blood-active', dir: 1 }); this._shush(.1); this._near('seize', this._way(0), 2); this._me('gag', .7, 1.2); }); const down = ramp(t, .04, .34) ** 2, x = t < t0 ? lerp(-c, -r, ramp(t, 0, .42)) : t < end ? from * Math.cos(a) * r : last * r, y = t < t0 ? lerp(this.g.eye, .2, down) : t < end ? .2 + Math.sin(a) * (high - .2) : .17, at = this._way(c + x); P.x = at.x; P.z = at.z; P.y = F + y; this.once('floor', down >= 1, () => { this.hit(.9); this._here('body-fall', P, 1.8); });
    for (let k = 0; k < n; k++) { this.once('go' + k, t > t0 + k * one + .05, () => { this.thing('rush', 1.1, .75 + k * .1); this._here('gristle', P, 1.1, { rate: 1.3 }); }); this.once('slam' + k, t > t0 + k * one + one * .8, () => { this.hit(1.55 + k * .25, { bone: true, cls: k ? 'crack-active' : null, dir: k ? -1 : 1 }); this._here('body-fall', P, 2.4, { rate: .92 }); this._shush(.03); if (!k) this._me('gag', .8, .95); }); }
    const c0 = this._way(c); S.world = { ...c0, y: 0, yaw: v.R.a + (x < 0 ? PI : 0) }; if (t > t0 && t < end) S.world.yaw = v.R.a + PI / 2; S.own = .1; const flat = Math.atan2(-(c0.x - P.x), -(c0.z - P.z)); v.fy = Math.abs(x) > .25 ? flat : v.fy;
    // You see what has you: up along your own leg, to the hand, to the arm, to the face
    v.fp = t < end ? clamp(Math.atan2(F + 1.55 - P.y, Math.max(.3, Math.abs(x))), -1.3, 1.1) : lerp(v.fp, this._up(P), Math.min(1, dt * 5)); S.free = true; S.yaw = v.fy; P.pitch = v.fp; P.roll = t < end && t > t0 ? from * lerp(-.6, .6, q) : .5 * act.flip * (t < t0 ? down : 1);
    if (t < end) {
      const sx = c0.x, sy = F + 1.7, sz = c0.z, dx = P.x - sx, dy = P.y - sy, dz = P.z - sz, d = Math.hypot(dx, dy, dz) || 1, h = clamp(d - 1.02, .35, 1.05) / d, w = ramp(t, 0, .1), foot = t < .34 ? ramp(t, .04, .34) : 1, H = { x: lerp(this._way(.12).x, sx + dx * h, foot), y: lerp(F + .12, sy + dy * h, foot), z: lerp(this._way(.12).z, sz + dz * h, foot), w, curl: 1, palm: .5 }; B.hold = { big: H, top: { ...H, y: H.y + .1, x: lerp(H.x, sx, .16), z: lerp(H.z, sz, .16), w: w * .9 } }; S.held = t > .3 ? ['big'] : null;
      B.torsoY = 1.1 - .15 * Math.cos(a) ** 2; B.torsoPitch = .2 + .55 * Math.cos(a) ** 2; B.jawOpen = .9; B.torsoYaw = -from * Math.cos(a) * .6; S.fov = 12; this._every('air', .3, t > t0, () => this.thing('rush', .9, .8 + q * .4)); this.once('scr3', t > t0 + .1, () => this.scream(.9));
      if (t > .1) S.after = () => { const l = Math.hypot(H.x - P.x, H.z - P.z) || 1; if (!this.mine) return; const hand = this.g.monster.rig.palmAt('big', W2, .5), ux = (H.x - P.x) / l, uz = (H.z - P.z) / l, e = Math.sin(s * 13) * .12, foot = new THREE.Vector3(0, -.34, -.06).applyQuaternion(this._eyes(P)), hip = W3.set(P.x, P.y, P.z).add(foot); this.gore.legs(hip, hand, new THREE.Vector3(hip.x + ux * .35 + uz * (.55 + e) * act.flip, Math.max(F + .1, hip.y + .1 + e), hip.z + uz * .35 - ux * (.55 + e) * act.flip), new THREE.Vector3(-ux * .4, 1, -uz * .4), act.flip); };
    } else {
      const k = ease(ramp(t, end + .85, end + 1.6)), z = ease(ramp(t, end + 1.5, end + 2.2)), o = c + last * lerp(0, r - .66, ease(ramp(t, end + .3, end + .9))), at2 = this._way(o); for (const l of this.gore?.L || []) for (const M of l) M.visible = false; S.world = { ...at2, y: 0, yaw: R0 + (last < 0 ? PI : 0) }; if (t > end + .3 && t < end + .85) S.gait = { speed: 1, jaw: .1 }; S.fill = [0, .2, 0]; S.lit = .5; B.torsoPitch = .2 + 1.35 * k; B.torsoY = 1.15 - .6 * k; B.headPitch = -.3 * k; B.headRoll = -.5 * k; B.neckLong = .6 * k; B.jawOpen = .1 + .15 * fly; B.hold = { big: this._lens(P, lerp(-.4, 0, z), lerp(.4, 0, z), lerp(.7, .07, z), { w: Math.max(k * .5, z), curl: lerp(-.25, .45, z), palm: .45 }) }; if (z > .5) S.held = ['big']; this._dim = 1 - z; S.lamps = 1 - .6 * z;
      this.once('quiet', true, () => { this._hush(.06); if (this.mine) this.g.audio?.deafen?.(320, 3); }); this.once('sigh', k > .3, () => { this._loud(); this.cry('inhale', .7, .75); }); this.once('skin', z > .7, () => this._here('seize', P, 1.2, { rate: .85 }));
    }
  },

  // ── Up, and away with you ──
  CHOKE_HANG(T, s, P, B, act, S, dt) {
    const v = this.v, R = v.R, F = this.F, eye = this.g.eye, up = (act.hang || 0) > 2.4, L = Math.min(8.5, up ? act.hang : Math.max(0, R.l - .1)), top = up ? 2.62 : 2.1, high = up ? 3.02 : 2.1, back = Math.atan2(R.x, R.z), way = act.way;
    if (T < 1.4) {
      const g = ramp(T, 0, .3), q = ramp(T, .5, 1.4), lift = clamp(Math.sin(q * PI * .5) - Math.exp(-((q - .42) ** 2) / .008) * .2, 0, 1); this.at.d = .76; S.w = 1 - .15 * q; S.gap = .5; S.lit = .8; S.fill = [-.15, .15, 0]; S.own = .12; P.y += lift * (top - eye); P.roll = Math.sin(s * 21) * .07 * (.3 + q); P.yawAdd = Math.sin(s * 27) * .035 * q; S.tall = true;
      B.torsoPitch = .3 - .35 * lift; B.torsoY = 1.05 + .16 * lift; B.jawOpen = -.25 + .3 * q; B.headRoll = .25; B.armPitchL = -1.7 - .5 * lift; B.armPitchR = -1.6 - .5 * lift; B.hold = { big: this.by(-.11, -.26, .16, { w: g, curl: .9, in: [v.dz * .4, .1, -v.dx * .4] }), top: this.by(.13, -.25, .16, { w: g, curl: .9 }) }; if (g > .8) S.held = ['big', 'top'];                                                                         // you go up because its hands do
      this.once('grab', T > .16, () => { this.hit(.9); this._shush(.08); this._here('seize', this.by(0, -.2, .12), 2.2); }); this.once('gag', T > .45, () => this._me('gag', 1)); this.once('neck', q > .12, () => this._here('gristle', this.by(0, -.2, .05), 1.8, { rate: .9 })); this.once('slip', q > .4, () => { this.snap(1); this._here('seize', this.by(0, -.2, .12), 1.4, { rate: 1.2 }); }); this.once('blood', q > .5, () => this.mine && this._mark(['blood-active'])); v.fy = v.yaw + (v.aimY || 0); v.fp = P.pitch + (v.aimP || 0); return;
    }
    const carry = 3.45, let0 = carry + .5, q = ramp(T, 1.4, carry), run = q < .18 ? q * q * 2.6 : .084 + (q - .18) * 1.117, p = L * clamp(run, 0, 1), at = this._way(p), behind = this._way(Math.max(-Math.max(0, R.b - .1), p - (up ? .9 : .8))); P.x = at.x; P.z = at.z;
    if (T < let0) {
      // Its face, over yours, and everything else going away behind it
      const go = Math.min(1, q * 5) * (q < 1 ? 1 : 0); this._dim = T < 1.5 ? .08 : 1; P.y = F + lerp(top, high, ease(ramp(q, 0, .3))) + Math.sin(s * 15) * .05 * go; S.lamps = lerp(1, .3, q); S.world = { ...behind, y: 0, yaw: R.a }; S.gait = { ceil: up ? 1 : 0, chasing: true, speed: go * L / 1.9, jaw: .15 + .9 * Math.max(0, Math.sin(q * 9)), roll: .25 * Math.sin(s * 3) }; S.lit = .85; S.fill = [0, .25, 0]; B.hold = { big: { x: lerp(P.x, behind.x, .2), y: P.y - .15, z: lerp(P.z, behind.z, .2), w: T < let0 - .06 ? 1 : 0, curl: .95, palm: .55 } }; S.held = ['big'];                    // one hand for you, and the rest for the plating
      this._steer(P, S, back, clamp(this._up(P), -.3, .75), T < 1.6 ? 40 : 12, dt); P.roll = Math.sin(s * 8.5) * .16 * go; S.fov = 13 * go; this.once('gag2', q > .5, () => this._me('gag', .8, 1.1));
      this.once('off', true, () => { this.g.audio?.click?.(); this.thing('rush', 1.1, .7); v.trauma = .7; }); this.once('scr', q > .12, () => this.scream(.9)); this._every('claws', .1, go > 0, () => { this._near(up ? 'claw-panel' : 'foot-hard', { ...behind, y: up ? 4.2 : 0 }, 1.5); v.trauma = Math.max(v.trauma, .3); }); this._every('lamp', way === 1 ? .32 : .55, go > 0 && q > .2, () => { this.thing('boom', .45, 1.5); v.trauma = Math.max(v.trauma, .65); this.kick.t = 0; this.kick.r = .12 * (v.r() - .5) * 2; this.kick.p = .05; });
      this.once('stop', q >= 1, () => { this._shush(.05); this.hit(.8); this._hush(.05); }); return;
    }
    // Both hands, open
    const f = ramp(T, let0, let0 + (up ? .5 : .4)), above = Math.max(p - (up ? .5 : .95), -R.b), still = let0 + 1.5, k = ramp(T, still, still + .3); P.y = F + lerp(high, .16, f * f); S.lamps = lerp(.3, .22, f) * (Math.sin(s * 31) > .93 ? .3 : 1); S.free = true; P.roll = act.flip * .3 * ease(f) + Math.sin(s * 1.7) * .02; this.once('go2', true, () => { this.thing('rush', .8, 1.2); this._loud(); this._me('gag', .6, 1.3); });
    this.once('floor', f >= 1, () => { this.hit(1.75, { bone: true, cls: 'crack-active', dir: act.flip }); this._here('body-fall', P, 2.6, { rate: .9 }); if (this.mine) this.g.audio?.deafen?.(420, 3.2); this._ringing?.(1); }); this._steer(P, S, back, k > 0 ? clamp(this._up(P), .7, 1.4) : clamp(this._up(P), .2, 1.28), k > 0 ? 18 : f < 1 ? 6 : 4, dt);
    if (T < still) { S.world = { ...this._way(lerp(p - (up ? .9 : .8), above, ease(ramp(T, let0 + .7, still - .2)))), y: 0, yaw: R.a }; S.gait = { ceil: up ? 1 : 0, speed: T > let0 + .7 ? .7 : 0, jaw: .02, roll: .9 * act.flip * ease(ramp(T, let0 + .8, still)) }; this.once('look', T > let0 + .85, () => { this._loud(); this.snap(.8); }); this.once('drip', T > let0 + 1.05, () => { this._near('skin', { ...this._way(p), y: 1 }, 1); this.cry('clicks', .5, .8); }); this._every('beat', .62, T > let0 + .6, () => this._pulse(.8)); }
    else { // so does it
      const d = this._way(p - (up ? .5 : .3)); if (up) S.world = { x: d.x, z: d.z, y: lerp(4.3, 2.88, k * k), yaw: R.a, flip: 1 }; else S.world = { x: d.x, z: d.z, y: lerp(.5, -.42, k * k), yaw: R.a }; S.fill = [0, .1, 0]; S.lit = 1.7; B.torsoPitch = up ? .1 : 1.15; B.torsoY = up ? 1.1 : .8; B.headPitch = -.25; B.neckLong = 1; B.jawOpen = 1.55; B.armPitchL = up ? -2.6 : -2; B.armPitchR = up ? -2.7 : -2.1; B.armRollL = -.9; B.armRollR = .9; B.gripClose = -.5; S.own = 0; S.fov = 16 * k; this.once('fall', true, () => { this._loud(); this._climax(); });
    }
  },

  // ── By the feet ──
  ANKLE_DRAG(T, s, P, B, act, S, dt) {
    const v = this.v, R = v.R, F = this.F, eye = this.g.eye, far = clamp(R.l - 2, Math.min(.4, R.l), 7.2), away = Math.atan2(R.x, R.z), into = away + PI, way = act.way, dark = 3.75, side = act.flip;
    // Face down, looking back the way you would like to go
    const fall = ramp(T, .04, .4), stop = way === 1 ? ramp(T, 1.95, 2.45) : 0; let q = ramp(T, 1.05, dark); if (way === 1) q = T < 1.95 ? ramp(T, 1.05, 1.95) * .3 : T < 2.45 ? .3 : .3 + .7 * ramp(T, 2.45, dark) ** 1.3; else q = q ** 1.15; { const pull = q * (far - .3) / 1.15; q += Math.sin(pull * PI * 2) * .055 * (q > 0 && q < 1 ? 1 : 0) / Math.max(1, far / 2.5); } const tug = T < 1.05 ? .13 * ease(ramp(T, .6, .67)) + .17 * ease(ramp(T, .84, .9)) : .3, p = T < 1.05 ? tug : lerp(.3, far, q), at = this._way(p), moving = T > 1.05 && T < dark && !(stop > 0 && stop < 1); P.x = at.x; P.z = at.z; P.y = F + lerp(eye, .17, fall * fall) + (moving ? Math.abs(Math.sin(s * 24)) * .035 : 0); S.own = .1;
    this.once('yank', true, () => { this.thing('rush', 1, 1.1); this.hit(.7); this._near('seize', { ...this._way(.3), y: .2 }, 2.4); }); this.once('fall', fall >= 1, () => { this.hit(1.6, { cls: 'blood-active', dir: side }); this._here('body-fall', P, 2.4); this._me('gag', .8, 1.05); }); this.once('t1', T > .6, () => { this._near('body-drag', at, 2, { rate: 1.3 }); this.snap(.7); }); this.once('t2', T > .84, () => { this._near('body-drag', at, 2.4, { rate: 1.15 }); this._near('gristle', this._way(p + 1), 1.4); });
    // By the ankle. It walks, that hand goes with the walking, and so do you
    const has = T < dark - .02, pulled = ease(ramp(T, .02, .42)), foot = this._way(p + lerp(.16, 1.2, pulled)), H = { x: foot.x, z: foot.z, y: F + lerp(.12, .6, pulled) + (moving ? Math.sin(s * 11) * .05 : 0), w: 1, curl: 1, palm: .5, in: null };
    if (T < dark) {
      const over = ease(ramp(T, 2.5, 2.95)); this._steer(P, S, lerp(away, away + PI * side, over), fall < 1 ? -.7 * fall : over > 0 ? lerp(.1, clamp(this._up(P), .25, .95), over) : .16 + .1 * Math.sin(s * 3.1) * fall, T < .4 ? 16 : over > 0 && over < 1 ? 40 : 9, dt); P.roll = side * .1 * fall + Math.sin(over * PI) * 1.5 * side + (moving ? Math.sin(s * 13) * .1 + (way === 2 ? Math.sin(s * 5.2) * .25 : 0) : 0); if (way === 2 && moving) { const w = Math.sin(s * 5.2) * Math.min(.42, R.w); const k = this._way(p, w); P.x = k.x; P.z = k.z; this._every('wall', .6, true, () => this.hit(.55, { dir: Math.sign(w) || 1 })); }
      const run = T > 1.05 && moving, d = this._way(Math.min(R.l + .25, p + lerp(.95, 1.8, ease(ramp(T, .1, .6))))); S.world = { x: d.x, z: d.z, y: 0, yaw: R.a + PI };                                // backwards: it would rather look at you
      if (has) { B.hold = { big: H }; S.held = ['big']; S.heldBy = 1.1; S.after = () => { if (T < .2) return; const n = over > .5 || fall < 1 ? 1 : 0; if (n) this._legs(P, R.x, R.z, -.02, s, moving ? 1 : .15); else for (const l of this.gore?.L || []) for (const M of l) M.visible = false; }; } if (T > .5) S.gait = { crawl: way === 0 ? 0 : 1, speed: run ? far / 2.4 : 0, jaw: .1 + .5 * over, roll: .3 * side * over }; else { B.torsoPitch = 1; B.torsoY = .7; B.armPitchL = -1.4; B.armPitchR = -1.3; }
      S.lamps = 1 - ramp(T, 1.7, dark - .1); this._dim = 1 - .85 * ramp(T, 3.1, dark); S.fov = moving ? 9 * q : 0; this._every('scrape', .3, run, () => { this._near('body-drag', at, 1.5, { rate: .95 + q * .35 }); v.trauma = Math.max(v.trauma, .2); }); this.once('me', over > .4, () => this._me('wail', .8, 1.05)); this._every('step', .27, run, () => this.thing('boom', .3, 1.3)); this.once('halt', stop > .02, () => { this._hush(.06); }); this.once('again', stop >= 1, () => { this._loud(); this.scream(.7); }); this.once('scr', way !== 1 && T > 1.3, () => this.scream(.75)); this._every('gone', .4, T > 1.8, () => this.g.audio?.pop?.({ x: at.x, y: 3, z: at.z })); return;
    }
    // Let go of. Somewhere
    const look = T > 4.75 && T < 4.88, end = 5.42; this._steer(P, S, into, .14, 6, dt); P.roll = side * .1 + Math.sin(s * 1.6) * .02; S.body = false; S.lamps = 0; this._dim = look ? .9 : 0; const ear = n => ({ x: P.x + Math.cos(v.fy) * n, z: P.z - Math.sin(v.fy) * n, y: P.y });
    S.world = { ...v.last3, y: 0, yaw: R.a }; for (const l of this.gore?.L || []) for (const M of l) M.visible = false; this.once('dark', true, () => { this._shush(.04); this._hush(.05); this._near('patter', at, .8); if (this.mine) this.cry('ragged', .5, 1.1, { side: null }); }); this.once('r', T > 4.05, () => { this._loud(); this._near('claw-carpet', { ...ear(1.4), y: .1 }, 2.4); }); this.once('l', T > 4.45, () => this._near('claw-carpet', { ...ear(-.8), y: .1 }, 2.8)); this.once('click', look, () => this.g.audio?.click?.()); this.once('click2', T > 4.88, () => { this.g.audio?.click?.(); this._hush(.01); });
    if (T > end) { // …it comes on
      const k = ramp(T, end, end + .3), h = this.g.world; S.free = false; S.world = null; S.body = true; S.w = 1; S.gap = lerp(.34, .17, ease(k)); S.fill = [0, .22, .05]; S.org = { x: P.x, z: P.z, dx: R.x, dz: R.z }; v.yaw = v.look = into; v.turn = 0; this.at.d = .66; P.y = F + .3; this._dim = 1; S.lamps = .15; S.own = .12; S.down = true; P.roll = side * .1; B.headRoll = 1.25; B.neckLong = 1; B.jawOpen = 1.6; B.torsoPitch = 1.1; B.torsoY = .62; B.armPitchL = -.7; B.armPitchR = -.9; B.armRollL = -.9; B.armRollR = .9; S.fov = 12; this.once('on', true, () => { this.g.audio?.click?.(); this._loud(); this._climax(); });
    }
  },

  // ── It takes your jaw ──
  JAW_RIP(T, s, P, B, act, S, dt) {
    if (act.way === 1) return this._round(T * 7.75 / 8.3, s, P, B, act, S, dt); const v = this.v, F = this.F, G = this.gore, side = act.flip, eats = act.way === 2, into = 1.0, one = 1.75, two = 2.35, tear = 2.95, rip = 4.02, show = 4.75, wear = 5.45, fall = 6.65, palm = .74;
    // How far down it has got with it. Twice it only finds out how strong you are
    const tug = (a, h, stay) => { const q = T - a; return q < 0 ? 0 : h * Math.min(1, q / .07) * (q < .16 ? 1 : Math.exp(-(q - .16) * 7)) + stay * Math.min(1, q / .1); }, strain = ramp(T, tear, rip), pull = tug(one, .3, .08) + tug(two, .42, .16) + strain ** 1.5 * .72 + strain * .035 * Math.sin(s * 41), gape = clamp(.16 * ease(ramp(T, into, one)) + .12 * ramp(T, one, one + .08) + .24 * ramp(T, two, two + .06) + .48 * strain ** 1.3, 0, 1), off = T - rip; S.own = .04;
    const mouth = (x, y, z) => W2.set(x, y, -z).applyQuaternion(Q1).add(W3.set(P.x, P.y, P.z));
    if (T < fall) {
      const g = ease(ramp(T, .1, .8)), back = off > 0 ? lerp(-.6, .5, ramp(off, 0, .11)) * Math.exp(-Math.max(0, off - .11) * 2.8) : 0, nod = off > 0 ? back : -.6 * pull, roll = (off > 0 ? .34 * Math.exp(-off * 2.4) * Math.cos(off * 9) : .2 * pull) * side, away = ease(ramp(T, rip, rip + .5)); this.at.d = lerp(.74, .86, away); S.w = 1; S.gap = lerp(lerp(.5, .4, ease(ramp(T, 0, 1.4))), .62, away); S.nod = [nod, .1 * side * Math.min(1, pull) * (off > 0 ? 0 : 1), roll]; const low = off > 0 ? .13 * Math.exp(-off * 9) : .13 * pull; P.y -= low; P.x += v.dx * low * .5; P.z += v.dz * low * .5; S.lamps = lerp(1, .7, g); S.lit = off > .4 ? .85 : off > 0 ? .3 : .6; S.fill = [0, .12, 0]; v.fy = v.yaw + (v.aimY || 0) + S.nod[1]; v.lp = (v.aimP || 0) + nod; v.lr = roll;
      B.headRoll = .2 * Math.sin(T * 1.1) + .3 * strain * (off > 0 ? 0 : 1); B.torsoPitch = .35 - .12 * strain; B.neckLong = .4; B.jawOpen = -.32; B.armPitchL = -1.5 * g; B.armPitchR = -1.6 * g; const you = { x: P.x, y: P.y, z: P.z }, at = (r, u, f) => ({ x: you.x + v.dx * f - v.dz * r, y: you.y + u, z: you.z + v.dz * f + v.dx * r });
      const top = off < .4 ? this._lens(P, .045, .125 + .2 * (1 - g), .075, { w: g * (1 - ramp(off, .22, .4)), curl: .85, palm: .6 }) : null; let big;
      if (off < 0) { const n = ease(ramp(T, into - .25, into + .1)); big = this._lens(P, -.012, lerp(lerp(-.34, -.15, g), -.1, n) - .1 * gape, lerp(.2, .118, n) + .075 * gape, { w: g, curl: lerp(.1, .85, n), palm, in: [-v.dx * .85, -.42, -v.dz * .85] }); S.held = g > .7 ? ['big', 'top'] : null; }
      else { // It came away all at once, and the hand it is in goes on for a yard before it can stop
        const h = this._headV, W = Math.min(1, off / .09), u = ease(ramp(T, rip + .3, show)), w = ease(ramp(T, wear, wear + (eats ? .4 : .3))), A = at(-.2, -.8, .42), C = at(-.15, -.035 + Math.sin(s * 2.3) * .008, .42), D = { x: h.x - v.dx * .13, y: h.y - .135, z: h.z - v.dz * .13 }, mixd = (a, b, k) => ({ x: lerp(a.x, b.x, k), y: lerp(a.y, b.y, k), z: lerp(a.z, b.z, k) }); v.torn ||= this._lens(P, -.012, -.2, .18); big = { ...mixd(mixd(mixd(v.torn, A, W), C, u), D, w), w: 1, curl: .8, palm }; if (off < .22) S.held = ['top']; B.stiff = 170;
        B.jawOpen = off < .75 ? 1.1 * (1 - ramp(off, .45, .75)) : -.32; B.headRoll = .55 * side * ease(ramp(T, show, show + .25)) * (1 - w); B.torsoPitch = .3; }
      B.hold = top ? { big, top } : { big };
      // What it says with it: open, shut, open, shut. Slowly, and then not
      const beats = [.42, .66, .9, 1.02, 1.12]; let chat = 0; if (!eats && T > wear) for (const [i, b] of beats.entries()) { const q = T - wear - b + .1; if (q > 0 && q < .1) chat = Math.sin(q / .1 * PI * .5); this.once('clack' + i, T > wear + b, () => { this._here('teeth', this._headV, 1.9 + i * .12, { rate: .92 + i * .03 }); v.trauma = Math.max(v.trauma, .16); }); } const bite = eats ? ramp(T, wear + .3, wear + .42) : 0; if (eats && T > wear) { B.jawOpen = lerp(-.3, 1.5, ease(ramp(T, wear, wear + .28))) * (1 - bite) + (bite >= 1 ? .3 * Math.max(0, Math.sin((T - wear) * 13)) : 0); if (bite >= 1) B.hold.big.w = 1 - ramp(T, wear + .5, wear + .7); }
      S.after = () => {
        if (!G || T < into - .1) return; const eyes = this._eyes(P).clone(), tilt = -gape * .4; if (off < 0) { // still yours
          W1.set(0, -.108, -.074).sub(W2.set(0, -.062, .012)).applyAxisAngle(X, tilt).add(W2.set(0, -.062 + .012 * gape, .012 - .1 * gape)).applyQuaternion(eyes).add(W3.set(P.x, P.y, P.z)); Q2.copy(eyes).multiply(Q3.setFromAxisAngle(X, tilt)).multiply(Q3.setFromAxisAngle(Y, PI)); G.jaw(W1, Q2, true); (v.jq ||= new THREE.Quaternion()).copy(Q2);
        } else if (eats && bite >= 1) G.J.visible = false;
        else { this.g.monster.rig.palmAt('big', W1, palm + .04); const u = ease(ramp(T, rip + .15, show - .1)), w = ease(ramp(T, wear, wear + .3)), yaw = Math.atan2(-v.dx, -v.dz); if (w > 0) { const h = this._headV; W1.lerp(W2.set(h.x - v.dx * .1, h.y - .118 - .035 * chat, h.z - v.dz * .1), w); } Q2.setFromAxisAngle(Y, yaw + .35 * (1 - w) * Math.sin(s * 1.7)).multiply(Q3.setFromAxisAngle(X, lerp(.42, .1 + .4 * chat, w) + .05 * Math.sin(s * 5))); Q3.copy(v.jq || Q2).slerp(Q2, u); G.jaw(W1, Q3); }
        if (T > two && off < .6) { const J = off < 0 ? G.K : G.J, k = off < 0 ? .08 + .66 * strain : 1 + off * 3, near = i => { const a = (i - 3) / 3; return new THREE.Vector3((a < 0 ? -1 : 1) * (.045 + .02 * Math.abs(a)), -.05 - .02 * (1 - Math.abs(a)), -.045 - .02 * Math.abs(a)).applyQuaternion(eyes).add(W3.set(P.x, P.y, P.z)); }; G.sinew((i, o) => o.copy(near(i)), (i, o) => { const a = (i - 3) / 3; return off < 0 ? o.set((a < 0 ? 1 : -1) * .046, .008 * Math.sin(i * 2.1), .013 + .008 * Math.cos(i * 3)).applyQuaternion(J.quaternion).add(J.position) : o.set((a < 0 ? 1 : -1) * .054, .05, -.03).applyQuaternion(J.quaternion).add(J.position); }, k); } else G.S.visible = false;
        if (off > 0) { this.once('burst', true, () => { G.spill(mouth(0, -.1, .1), W1.set(v.dx, .5, v.dz), 40, 1.7, .5); }); this._every('pulse', .34, off > .15, () => { this._eyes(P); G.spill(mouth(0, -.13, .08), W1.set(v.dx * .8, -.1, v.dz * .8), 7, .9, .3); }); if (G.J.visible) this._every('drip', .16, off > .5, () => G.spill(W1.copy(G.J.position), W2.set(0, -1, 0), 1, .15, .3, .8)); }
      };
      this.once('hush', true, () => { this._shush(.1); this._hush(.15); }); this.once('touch', g > .85, () => { this._loud(); this._here('seize', this.by(0, .1, .1), 1.1, { rate: .9 }); }); this._every('beat', lerp(.72, .4, strain), T > .3 && off < 0, () => this._pulse(.7 + .5 * strain)); this.once('in', T > into, () => { this._here('skin', this.by(0, -.1, .1), 2.2); this._here('seize', this.by(0, -.1, .1), .8, { rate: 1.25 }); this._me('gag', 1.05); });
      this.once('one', T > one, () => { this._here('gristle', this.by(0, -.1, .06), 2.2); this._here('seize', this.by(0, -.1, .1), 1.3, { rate: 1.1 }); this._me('gag', .8, 1.12); v.trauma = Math.max(v.trauma, .5); }); this.once('two', T > two, () => { this._here('dislocate', this.by(0, -.08, .04), 2.8); this._shush(.03); this.hit(.8, { dir: side, cls: 'blood-active' }); this._me('gag', 1, 1.2); });
      this.once('tear', T > tear, () => { this._here('rip-flesh', this.by(0, -.1, .06), 2.6, { rate: 1.35 / (rip - tear) }); this._here('gristle', this.by(0, -.08, 0), 1.6, { rate: .85 }); this._me('wail', 1.1); this.cry('growl', .5, .8); }); if (off < 0 && strain > 0) v.trauma = Math.max(v.trauma, .18 + .3 * strain);
      this.once('rip', off > 0, () => { this.g.foley?.hush?.(.012); this._shush(.012); this.hit(1.8, { dir: -side, cls: 'dropped-active' }); this._here('rip-off', this.by(0, -.1, .1), 3); this.scream(1); }); this.once('blood', off > .2, () => this._here('spurt', this.by(0, -.2, .1), 1.8)); this.once('ring', off > .5, () => this._ringing(1)); this.once('mine', off > .65, () => { this._shush(.35); this._hush(.35); this._me('gurgle', 1.1); }); this.once('pat', T > show, () => this._near('patter', at(-.1, 0, .4), 1.3)); this.once('say', !eats && T > wear + .12, () => this.cry(act.who === 'mimic' ? 'call' : 'mutter', .7, .8));
      if (eats) { this.once('open', T > wear, () => this.cry('inhale', .7, .7)); this.once('bite', bite > .6, () => { this._here('bite', this._headV, 3); this.snap(.8); G?.spill(W1.copy(this._headV).add(W2.set(-v.dx * .12, -.12, -v.dz * .12)), W2.set(-v.dx, -.2, -v.dz), 14, .7, .6); }); for (let i = 0; i < 2; i++) this.once('chew' + i, T > wear + .78 + i * .3, () => this._here('bite', this._headV, 1.5, { rate: 1.2 + i * .15 })); } return;
    }
    // It has finished with you
    if (!v.gone) { v.gone = true; v.fy = v.yaw + (v.aimY || 0); v.fp = v.aimP || 0; v.lp = v.lr = undefined; v.p0 = v.fp; }
    const t = T - fall, q = ramp(t, 0, .46), lie = ease(q), k = ease(ramp(t, .62, 1.35)), a = act.yaw + PI; v.fy += turn(v.fy, a) * Math.min(1, dt * 6); v.fp = lerp(v.p0, -.1, lie); S.free = true; S.yaw = v.fy; P.pitch = v.fp + .05 * k; P.roll = 1.02 * side * lie + (q >= 1 ? Math.sin(s * 1.3) * .012 : 0); P.y = F + lerp(this.g.eye, .16, q * q); this.at.d = lerp(.86, .66, ease(ramp(t, .4, 1.3))); S.lamps = lerp(.7, .22, ramp(t, .5, 1.6)); S.fill = [0, .1, 0]; S.lit = .8;
    B.torsoPitch = .3 + 1.0 * k; B.torsoY = 1.12 - .52 * k; B.headPitch = -.2 * k; B.headRoll = .5 * side * k; B.jawOpen = -.32; B.armPitchL = -.7; B.armPitchR = -.5; S.own = .05;
    this.once('down', true, () => { this._me('gurgle', .8, .85); if (eats) this._hush(.1); }); this.once('floor', q >= 1, () => { this.hit(1.2, { dir: -side }); this._here('body-fall', P, 2.4); if (this.mine) this.g.audio?.deafen?.(700, 4); }); if (!eats) this.once('drop', t > .3, () => { const n = this._lens({ ...P, y: F + .16, pitch: 0, roll: 0 }, .03 * side, 0, .43); G?.drop(n, F, act.yaw + PI + .5 * side, .34, i => { if (!i) { this._here('bone-drop', { x: n.x, y: F + .05, z: n.z }, 3); G.spill(W1.set(n.x, F + .04, n.z), W2.set(0, 1, 0), 9, .5, .9, .7); } }); }); this.once('low', k > .3, () => { this._near('sinew', this._way(0), 1); this.cry('inhale', .5, .75); }); this._every('ooze', .4, q >= 1, () => G?.spill(W1.set(P.x + v.dx * .1, F + .1, P.z + v.dz * .1), W2.set(v.dx, .1, v.dz), 3, .25, .4));
  },

  // ── Gently ──
  _round(T, s, P, B, act, S, dt) {
    const v = this.v, R = v.R, F = this.F, eye = this.g.eye, base = act.yaw + PI, to = Math.atan2(-R.x, -R.z), all = turn(base, to), side = all < 0 ? -1 : 1, big = Math.min(1, Math.abs(all) / 2.4), crack = 3.05, L = clamp(R.l - .6, Math.min(.8, R.l), 6.2);
    const hands = (w, o = 0) => ({ big: this._lens(P, -.17 - o, -.05, .15, { w, curl: .75, palm: .5 }), top: this._lens(P, .17 + o, -.03, .15, { w, curl: .75, palm: .5 }) }); S.own = .04;
    if (T < 1.5) { // It only wants to look
      const g = ease(ramp(T, .1, .75)); this.at.d = .74; S.w = 1; S.gap = lerp(.52, .34, ease(ramp(T, 0, 1.5))); B.jawOpen = -.32; B.neckLong = .5; B.headRoll = .22 * Math.sin(T * 1.1); B.torsoPitch = .35; B.armPitchL = -1.6 * g; B.armPitchR = -1.6 * g; P.roll = Math.sin(s * 2.1) * .015; v.fy = v.yaw + (v.aimY || 0); v.fp = P.pitch + (v.aimP || 0); B.hold = hands(g, .22 * (1 - g)); if (g > .8) S.held = ['big', 'top']; S.lamps = lerp(1, .6, g);
      this.once('hush', true, () => { this._shush(.1); this._hush(.12); }); this.once('touch', g > .8, () => { this._loud(); this._here('seize', P, .9, { rate: .85 }); }); this.once('say', T > .85, () => this.cry(act.who === 'mimic' ? 'call' : 'whisper', .75, .85)); this._every('beat', .72, T > .3, () => this._pulse(.6)); return;
    }
    if (T < crack) { // round, a click at a time
      const n = T < 1.95 ? 1 : T < 2.35 ? 2 : 3, a = [0, .4, .85, 1.3][n] * big * side; v.ny = lerp(v.ny || 0, a, Math.min(1, dt * 13)); v.fy = base + v.ny + Math.sin(s * 33) * .004 * n; v.fp = lerp(v.fp, .04, Math.min(1, dt * 3)); S.free = true; S.yaw = v.fy; P.pitch = v.fp; P.roll = -.14 * v.ny; this.at.d = .74; B.jawOpen = -.32; B.armPitchL = B.armPitchR = -1.6; B.torsoPitch = .4; B.neckLong = .9; B.hold = hands(1); S.held = ['big', 'top']; S.lamps = .6; S.fov = -4 * n;
      for (let i = 1; i < 4; i++) this.once('n' + i, n >= i, () => { this._here('neck', P, 1.5 + i * .3); this._here('gristle', P, 1 + i * .3, { rate: 1.2 }); if (i === 2) this._me('gag', .7, .95); this.snap(.45 + i * .2); }); this.once('ear', T > 2.6, () => { this._hush(.35); this.cry('inhale', .6, 1.1, { side: this.by(.12 * -side, 0, .06) }); }); this.once('none', T > 2.86, () => this._hush(.01)); return;
    }
    // All the way
    const t = T - crack, f = ramp(t, .22, .72), lie = 1.35 * side; v.fy = base + lerp(v.ny || 0, all, Math.min(1, t / .06)); v.fp = lerp(.04, .09, f); S.free = true; S.yaw = v.fy; P.pitch = v.fp; P.y = F + lerp(eye, .15, f * f); P.roll = lerp(-.18 * side, lie, ease(f)) + (f >= 1 ? Math.sin(s * 1.3) * .012 : 0);
    this.once('crack', true, () => { this._loud(); this._shush(.02); this.hit(1.9, { bone: true, cls: ['crack-active', 'blood-active'], dir: side }); this._here('dislocate', P, 3, { rate: .85 }); }); this.once('floor', f >= 1, () => { this.hit(1.4, { dir: -side }); this._here('body-fall', P, 2.4); if (this.mine) { this.g.audio?.deafen?.(520, 5); this._mark(['dropped-active']); } });
    const w0 = 3.95, w1 = 5.5, out = 6.05, back = 6.3, end = 6.62, off = Math.min(.5, R.w) * side; if (T < w0) { S.body = !this.mine; return void (this.at.d = .74); }
    if (T < out) { const q = ramp(T, w0, w1), a = this._way(lerp(-.25, L, q), lerp(off, 0, ease(q))); S.world = { ...a, y: 0, yaw: R.a }; S.gait = { speed: q < 1 ? L / 1.55 : 0, jaw: .02, look: T > w1 + .16 ? 2.7 * side : 0 }; S.lamps = lerp(.85, .45, q); this._every('walk', .4, q < 1, () => this.thing('boom', .42 * (1 - q * .7), 1.2)); this.once('turn', T > w1 + .16, () => { this._loud(); this._near('neck', a, 2.6); }); return; }          // it goes. It stops. Its head comes round
    if (T < back) { S.body = false; S.lamps = 0; this._dim = 0; this.once('out', true, () => { this.g.audio?.click?.(); this._hush(.02); }); return; }
    if (T < end) { S.body = false; S.lamps = .45; this.once('lit', true, () => this.g.audio?.click?.()); return; }                                                                                                                                             // and there is nobody there
    { // No. It has lain down beside you, to look at you from where you are
      const k = ease(ramp(T, end, end + .75)), g = ramp(T, end + .92, end + 1.02); S.free = false; S.world = null; S.w = 1; S.org = { x: P.x, z: P.z, dx: R.x, dz: R.z }; v.yaw = v.look = to; v.turn = 0; this.at.d = lerp(1.15, .66, k); this.at.s = lerp(-.95, 0, k) * side; S.gap = lerp(.5, .21, k); S.down = true; S.lamps = .45; S.fill = [0, .2, .05]; S.own = 0; P.roll = lie * act.flip;
      B.torsoPitch = 1.15; B.torsoY = .58; B.neckLong = 1; B.headRoll = lie * .95 * act.flip; B.jawOpen = -.32 + 1.9 * g; B.armPitchL = -.6; B.armPitchR = -.5; B.armRollL = -.8; B.armRollR = .8; S.fov = -5 * k + 14 * g; this.once('here', true, () => { this._loud(); this._hush(.3); this._near('skin', this._way(.6), 1.6); }); this.once('br', k > .6, () => this.cry('inhale', .6, .8)); this.once('now', g > 0, () => { this._loud(); this._climax(); }); }
  },

  // ── Down over your head ──
  ENGULF(T, s, P, B, act, S, dt) {
    const v = this.v, m = this.g.monster, rise = act.lead === 'leap' ? 1 : ease(ramp(T, .1, 1.35)), shut = 2.6, gape = ease(ramp(T, 1.55, 2.2)), come = ease(ramp(T, 2.2, shut)); if (T < shut + .1) m.U.uMelt.value = m.form.melt = 1 - rise;
    this.at.d = lerp(.95, .72, rise); S.own = .25 * (1 - gape); S.tall = true; S.w = clamp(rise * 1.3 - .3, 0, 1); S.gap = lerp(.8, .16, come); P.pitch = -.8 * (1 - rise); B.torsoY = 1.0 + .18 * rise - .1 * come; B.torsoPitch = -.05 + .75 * come; B.headPitch = .1; B.headRoll = .3 * Math.sin(T * 2.2) * (1 - gape); B.jawOpen = -.3 + 1.95 * gape; B.gullet = gape * .9; B.neckLong = 1.3 * gape; B.armPitchL = -.3 - 1.5 * come; B.armPitchR = -.3 - 1.4 * come; S.lamps = lerp(1, .55, gape); S.lit = .35; S.fill = [.15, .15, 0];
    this.once('up', rise > .02, () => this.g.audio?.squelch?.(m.pos, 1, 2.6)); this.once('up2', rise > .5, () => { this.g.audio?.squelch?.(m.pos, 1, 2); this.cry('throat', .8); }); this.once('tall', T > 1.4, () => { this._shush(.15); this._hush(.05); }); for (let i = 0; i < 3; i++) this.once('jaw' + i, gape > .12 + i * .3, () => this.snap(.7 + i * .2)); this.once('in', come > .1, () => { this._loud(); this.cry('engulf', 1.1); }); if (come > 0) { B.hold = { big: this.by(-.2, .02, .08, { w: come, curl: .8 }), top: this.by(.2, .04, .08, { w: come, curl: .8 }) }; if (come > .35) S.held = ['big', 'top']; P.y += .1 * come; S.nod = [-.12 * come, 0, .08 * act.flip * come]; } this.once('take', come > .4, () => { this._here('seize', P, 1.8); this._me('gag', .9, 1.1); }); if (T < shut) return;      // both sides of your head, and up into it
    // You can still see out, for a while
    const t = T - shut, G = this.gullet; this.once('swallow', true, () => { this._shush(.05); this.hit(1.3, { wet: true }); this._here('gulp', P, 2.4, { rate: .85 }); if (this.mine) this.g.audio?.deafen?.(420, 9); }); S.free = true; S.yaw = v.fy = v.fy0 ??= act.yaw + PI; P.pitch = lerp(.5, 1.15, ease(ramp(t, .3, 2.6))); P.roll = .12 * Math.sin(s * 1.3) + .5 * act.flip * ease(ramp(t, .6, 2.7)); P.y += .08; S.fov = 0; S.lamps = .8; const bite = ease(ramp(t, .5, .72));
    if (this.mine && G) { S.body = false; G.show(this.g.camera, { t: s, deep: .25 + .07 * ease(ramp(t, 0, .4)) + .62 * ease(ramp(t, .85, 1.35)) + .95 * ease(ramp(t, 1.65, 2.7)), shut: bite * .93 + .07 * ease(ramp(t, 1.2, 1.6)), squeeze: Math.max(Math.sin(ramp(t, .85, 1.4) * PI), Math.sin(ramp(t, 1.65, 2.3) * PI)) * .45 + .5 * ease(ramp(t, 2.3, 2.7)) }); this._dim = .5; }
    this.once('bite', bite > .7, () => { this.hit(1.6, { bone: true, cls: 'blood-active' }); this._here('bite', P, 2.6); this._me('gag', .9, .9); }); this.once('g1', t > .85, () => { this._here('gulp', P, 2.8, { rate: .8 }); this.g.audio?.squelch?.(m.pos, 1, 2); }); this.once('g2', t > 1.65, () => { this._here('gulp', P, 2.8, { rate: .68 }); this._pulse(.7); }); this.once('g3', t > 2.05, () => this._me('gurgle', .5, .8)); this._every('beat', .5 + t * .28, t > .2 && t < 2.3, () => this._pulse(1.2 - t * .25)); B.jawOpen = lerp(1.6, 0, bite); B.hold = null;
  }
};

/** Inside of it. A throat, fixed to the camera: rings of muscle that travel, and teeth round the hole you came in by, which gets smaller. */
export class Gullet {
  constructor(scene) {
    this.u = { uT: { value: 0 }, uDeep: { value: .2 }, uShut: { value: 0 }, uSq: { value: 0 } }; const g = new THREE.CylinderGeometry(1, 1, 1, 56, 96, true), root = this.root = new THREE.Group(); root.name = 'gullet';
    const common = /* glsl */`uniform float uT, uDeep, uShut, uSq; varying vec3 vP; varying float vS, vRing, vA;
      float n1(float x){ return fract(sin(x*127.1)*43758.5); } float ns(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); float a=n1(i.x+i.y*57.), b=n1(i.x+1.+i.y*57.), c=n1(i.x+i.y*57.+57.), d=n1(i.x+i.y*57.+58.); return mix(mix(a,b,f.x),mix(c,d,f.x),f.y); }
      // s: metres down from the teeth. How wide it is there
      float wide(float s, float a){ float rim = 1. - uShut*exp(-s*13.)*(.55 + .45*abs(sin(a))); float wave = sin(s*46. - uT*2.2)*.5 + .5; float gulp = exp(-pow((s - uDeep + .1)*4.5, 2.))*uSq; return (.21 + .05*exp(-s*9.))*rim*(1. - .17*wave*smoothstep(.03,.2,s) - gulp*.72)*(1. + .1*sin(a*3. + s*7. + uT*.5) + .05*sin(a*7. - s*11.)); }`;
    const skin = new THREE.ShaderMaterial({ uniforms: this.u, side: THREE.DoubleSide, vertexShader: common + /* glsl */`void main(){ float s = (.5 - position.y)*3.4, a = atan(position.z, position.x), r = wide(s, a); vS = s; vA = a; vRing = sin(s*46. - uT*2.2)*.5 + .5; vec3 p = vec3(cos(a)*r, sin(a)*r, -uDeep + s); vP = p; gl_Position = projectionMatrix*modelViewMatrix*vec4(p, 1.); }`,
      fragmentShader: common + /* glsl */`void main(){ vec3 N = normalize(cross(dFdx(vP), dFdy(vP))); vec3 V = normalize(-vP); if (dot(N, V) < 0.) N = -N; float v = ns(vec2(vA*9., vS*26. - uT*.3)), w = ns(vec2(vA*31., vS*90.)); N = normalize(N + (vec3(v, w, v*w) - .4)*.5);
        float vein = smoothstep(.86, 1., 1. - abs(2.*ns(vec2(vA*5. + vS*3., vS*14.)) - 1.)); vec3 c = mix(vec3(.035,.002,.003), vec3(.19,.018,.014), vRing*vRing*.75 + v*.25); c = mix(c, vec3(.02,.001,.012), vein*.8); c *= .55 + .45*smoothstep(-.6, .7, vRing - .4 + w*.5);
        float far = length(vP), torch = .5/(.12 + far*far*7.), hole = (1. - uShut)*.9*exp(-vS*5.); float L = torch*max(dot(N, V), 0.)*.55 + hole*max(dot(N, normalize(vec3(0.,0.,-uDeep) - vP)), 0.) + .012; vec3 H = V; float sp = pow(max(dot(N, H), 0.), 46.)*torch*(.35 + w*.7);
        gl_FragColor = vec4(c*L + vec3(.8,.5,.4)*sp*.22, 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` });
    const T = 26, tooth = new THREE.ConeGeometry(.5, 1, 7, 3); tooth.translate(0, .5, 0); const teeth = new THREE.InstancedBufferGeometry(); teeth.index = tooth.index; teeth.setAttribute('position', tooth.attributes.position); const id = new Float32Array(T * 4); for (let i = 0; i < T; i++) id.set([(i + .5 * (i & 1 ? .6 : .3)) / T * 6.2832, .055 + ((i * 7) % 11) / 11 * .06, .022 + ((i * 5) % 7) / 7 * .012, ((i * 3) % 5) / 5 - .5], i * 4); teeth.setAttribute('aId', new THREE.InstancedBufferAttribute(id, 4)); teeth.instanceCount = T;
    const bone = new THREE.ShaderMaterial({ uniforms: this.u, side: THREE.DoubleSide, vertexShader: common + /* glsl */`attribute vec4 aId; varying float vH; void main(){ float a = aId.x, r = wide(.02, a); vec2 o = vec2(cos(a), sin(a)), t = vec2(-o.y, o.x); float h = position.y; vec3 p = vec3(o*(r - h*aId.y*(.75 + .4*uShut)) + t*(position.x*aId.z + aId.w*h*.02), -uDeep + .02 + position.z*aId.z + h*h*.03); vH = h; vP = p; vS = .02; vA = a; vRing = 0.; gl_Position = projectionMatrix*modelViewMatrix*vec4(p, 1.); }`,
      fragmentShader: common + /* glsl */`varying float vH; void main(){ vec3 N = normalize(cross(dFdx(vP), dFdy(vP))), V = normalize(-vP); if (dot(N, V) < 0.) N = -N; float far = length(vP), torch = .5/(.12 + far*far*7.); vec3 c = mix(vec3(.24,.04,.03), vec3(.62,.52,.36), smoothstep(.02, .5, vH + ns(vec2(vA*20., vH*9.))*.25)); float L = torch*max(dot(N, V), 0.)*.6 + .02; gl_FragColor = vec4(c*L + vec3(1.,.9,.75)*pow(max(dot(N,V),0.), 30.)*torch*.25, 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` });
    for (const [q, mat] of [[g, skin], [teeth, bone]]) { const m = new THREE.Mesh(q, mat); m.frustumCulled = false; root.add(m); } root.visible = false; this.scene = scene; scene.add(root);
  }
  show(cam, o) { const u = this.u; if (this.root.parent !== cam) cam.add(this.root); this.root.visible = true; u.uT.value = o.t; u.uDeep.value = o.deep; u.uShut.value = o.shut; u.uSq.value = o.squeeze; }
  hide() { this.root.visible = false; }
}
