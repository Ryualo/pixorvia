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
//   JAW_RIP      it is gentle. It turns your head round. The last thing you see is it
//                walking away from you, and then not walking away from you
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
//   own        how much of it moves by itself (jumpscare.js: _own)
// ═══════════════════════════════════════════════════════════════════════════════
import * as THREE from 'three';
import { clamp, lerp, ease } from './fright.js';

const ramp = (T, a, b) => clamp((T - a) / (b - a), 0, 1), turn = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a)), PI = Math.PI;
const E1 = new THREE.Euler(0, 0, 0, 'YXZ'), W1 = new THREE.Vector3();

export const Deaths = {
  /** The way it is going to go, and where along it `p` metres is. */
  _way(p, side = 0) { const R = this.v.R; return { x: this.act.x + R.x * p + R.z * side, z: this.act.z + R.z * p - R.x * side }; },
  /** Turn to look that way: as fast as `rate` says, from wherever you were looking. */
  _steer(P, S, yaw, pitch, rate, dt) { const v = this.v, k = Math.min(1, dt * rate); v.fy += turn(v.fy, yaw) * k; v.fp += (pitch - v.fp) * k; S.free = true; S.yaw = v.fy; P.pitch = v.fp; },
  /** The pitch at which its face is in the middle, from where you are now. */
  _up(P, most = 1.35) { const h = this._headV; return clamp(Math.atan2(h.y - P.y, Math.max(.05, Math.hypot(h.x - P.x, h.z - P.z))), -1.2, most); },
  /** A place fixed to the front of your face: right, up, forward. Whichever way up you are. */
  _lens(P, side, up, fwd, more) { W1.set(side, up, -fwd).applyEuler(E1.set(P.pitch || 0, this.v.fy, P.roll || 0, 'YXZ')); return { x: P.x + W1.x, y: Math.max(this.F + .03, P.y + W1.y), z: P.z + W1.z, w: 1, ...more }; },
  /** Something of the ship's, or of its body's, from a real place. */
  _near(name, q, gain = 1, o) { return !!this.g.foley?.play(name, { x: q.x, y: (q.y ?? .2) + this.F, z: q.z }, gain, { far: 30, ...o }); },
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
    this.once('hit', true, () => { this.hit(1.8, { bone: true, cls: 'blood-active', dir: side }); this._shush(.05); }); this.once('land', q > .97, () => { this.hit(1.5, { cls: 'crack-active', dir: -side }); if (this.mine) this.g.audio?.deafen?.(300, 4.5); this._ringing?.(1.4); });
    if (q < 1) { v.fp = lerp(-.05, 1.25, ease(q)); v.fy = along; S.free = true; S.yaw = v.fy; P.pitch = v.fp; P.roll = side * lerp(0, 5.75, ease(q)); } else { this._steer(P, S, along, clamp(this._up(P), .1, 1.15), t < 1 ? 1.4 : 5, dt); P.roll = -.53 * side + .16 * side * ease(ramp(t, 1, 3)) + Math.sin(s * 1.9) * .015; P.y += Math.sin(s * 2.4) * .006; }
    if (t < 1.15) { const c = ease(ramp(t, .1, .5)); S.world = it(.5); B.torsoY = 1.05 - .4 * c; B.torsoPitch = .5 + .6 * c; B.headPitch = -.5 * c; B.armPitchL = -1 + .5 * c; B.armPitchR = -.9 + .3 * c; B.jawOpen = .9 - .9 * c; S.own = .05; }           // it stays where it hit you, and listens
    else if (t < rest) { const g = ease(ramp(t, 1.2, rest)); S.world = it(lerp(.5, near, ramp(t, 1.45, rest))); S.gait = { crawl: 1 - ease(ramp(t, 1.15, 1.6)), speed: 1.8, jaw: .05 + .1 * g, roll: .5 * side }; }
    else { // and it has all the time in the world
      const c = ease(ramp(t, rest, rest + .9)), k = ease(ramp(t, rest + .75, rest + 1.55)), close = ease(ramp(t, rest + 1.4, rest + 1.75)); S.world = it(near + .1 * c); S.fill = [0, .2, 0]; S.lit = .5; B.torsoY = 1.15 - .6 * c; B.torsoPitch = .2 + 1.35 * c; B.headPitch = -.35 * c; B.headRoll = .55 * c; B.neckLong = .7 * c; B.jawOpen = -.3 + (act.way === 1 ? 1.5 * Math.sin(ramp(t, rest + .45, rest + 1) * PI) : 0); B.armPitchL = -1.1 * c; B.armPitchR = -.3; S.own = .06;
      B.hold = { big: this._lens(P, lerp(-.45, .01, k), lerp(.35, .0, k), lerp(.75, .1 - .045 * close, k), { w: Math.max(c * .6, k), curl: lerp(-.25, .5, close), palm: .45 }) }; S.lamps = 1 - .5 * k; this._dim = 1 - .55 * k - .45 * close; this.once('sigh', t > rest + .15, () => this.cry('inhale', .6, .75)); this.once('scr2', act.way === 1 && t > rest + .5, () => this.cry('shrill', .8, .8)); this.once('skin', k > .75, () => { this._near('palm', this._lens(P, 0, 0, .1), 1.3); this._hush(.12); });
    }
    this._every('steps', .42, t > 1.5 && t < rest, () => { this.thing('boom', .32, 1.25); v.trauma = Math.max(v.trauma, .22); });
  },
  /** By the leg, over its head, and down the other side. Twice. */
  _swing(t, s, P, B, act, S, dt, along) {
    const v = this.v, F = this.F, R0 = v.R.a, n = 2, one = .62, i = Math.min(n - 1, Math.max(0, (t - .35) / one | 0)), q = ramp(t - .35 - i * one, 0, one * .82), a = ease(q) ** 1.35 * PI, from = i & 1 ? 1 : -1, r = Math.min(1.55, v.R.l * .5), c = 1, end = .35 + n * one, fly = ramp(t, end + .15, end + .6);
    this.once('hit', true, () => { this.hit(1.3, { cls: 'blood-active', dir: 1 }); this._shush(.1); }); const last = n & 1 ? 1 : -1, x = t < .35 ? lerp(-c, -r, ramp(t, 0, .3)) : t < end ? from * Math.cos(a) * r : last * r, y = t < .35 ? lerp(this.g.eye, .2, ramp(t, 0, .3) ** 2) : t < end ? .2 + Math.sin(a) * 2.35 : .17, at = this._way(c + x); P.x = at.x; P.z = at.z; P.y = F + y;
    for (let k = 0; k < n; k++) this.once('slam' + k, t > .35 + k * one + one * .82, () => this.hit(1.55 + k * .25, { bone: true, cls: k ? 'crack-active' : null, dir: k ? -1 : 1 }));
    const c0 = this._way(c); S.world = { ...c0, y: 0, yaw: v.R.a + (x < 0 ? PI : 0) }; if (t > .35 && t < end) S.world.yaw = v.R.a + PI / 2; S.own = .1; const flat = Math.atan2(-(c0.x - P.x), -(c0.z - P.z)); v.fy = Math.abs(x) > .25 ? flat : v.fy; v.fp = t < end ? clamp(Math.atan2(F + 1.3 - P.y, Math.max(.3, Math.abs(x))), -1.3, 1.1) : lerp(v.fp, this._up(P), Math.min(1, dt * 5)); S.free = true; S.yaw = v.fy; P.pitch = v.fp; P.roll = t < end && t > .35 ? from * lerp(-.6, .6, q) + Math.sin(s * 30) * .06 : .5 * act.flip;
    if (t < end) { const L = this._way(c + x * .62); B.hold = { big: { x: L.x, y: P.y + (1.6 + F - P.y) * .35, z: L.z, w: 1, curl: .9 }, top: { x: L.x, y: P.y + (1.6 + F - P.y) * .4, z: L.z, w: .9, curl: .9 } }; B.torsoY = 1.1 - .15 * Math.cos(a) ** 2; B.torsoPitch = .2 + .55 * Math.cos(a) ** 2; B.jawOpen = .9; B.torsoYaw = -from * Math.cos(a) * .6; S.fov = 12; this._every('air', .3, t > .35, () => this.thing('rush', .9, .8 + q * .4)); if (t < .4) this.once('scr3', true, () => this.scream(.9)); }
    else { const k = ease(ramp(t, end + .85, end + 1.6)), z = ease(ramp(t, end + 1.5, end + 2.3)), o = c + last * lerp(0, r - .66, ease(ramp(t, end + .3, end + .9))), at2 = this._way(o); S.world = { ...at2, y: 0, yaw: R0 + (last < 0 ? PI : 0) }; if (t > end + .3 && t < end + .85) S.gait = { speed: 1, jaw: .1 }; S.fill = [0, .2, 0]; S.lit = .5; B.torsoPitch = .2 + 1.35 * k; B.torsoY = 1.15 - .6 * k; B.headPitch = -.3 * k; B.headRoll = -.5 * k; B.neckLong = .6 * k; B.jawOpen = .1 + .15 * fly; B.hold = { big: this._lens(P, lerp(-.4, 0, z), lerp(.4, 0, z), lerp(.7, .07, z), { w: Math.max(k * .5, z), curl: lerp(-.25, .45, z), palm: .45 }) }; this._dim = 1 - z; S.lamps = 1 - .6 * z; this.once('quiet', true, () => { this._hush(.06); if (this.mine) this.g.audio?.deafen?.(320, 3); }); this.once('sigh', k > .3, () => { this._loud(); this.cry('inhale', .7, .75); }); }
  },

  // ── Up, and away with you ──
  CHOKE_HANG(T, s, P, B, act, S, dt) {
    const v = this.v, R = v.R, F = this.F, eye = this.g.eye, up = (act.hang || 0) > 2.4, L = Math.min(8.5, up ? act.hang : Math.max(0, R.l - .1)), top = up ? 2.62 : 2.1, high = up ? 3.02 : 2.1, back = Math.atan2(R.x, R.z), way = act.way;
    if (T < 1.4) {
      const g = ramp(T, 0, .3), q = ramp(T, .5, 1.4), lift = clamp(Math.sin(q * PI * .5) - Math.exp(-((q - .42) ** 2) / .008) * .2, 0, 1); this.at.d = .76; S.w = 1 - .25 * q; S.gap = .52; S.lit = .3; S.fill = [-.25, .1, 0]; S.own = .12; P.y += lift * (top - eye); P.roll = Math.sin(s * 21) * .07 * (.3 + q); P.yawAdd = Math.sin(s * 27) * .035 * q; S.tall = true;
      B.torsoPitch = .3 - .35 * lift; B.torsoY = 1.05 + .16 * lift; B.jawOpen = -.25 + .3 * q; B.headRoll = .25; B.armPitchL = -1.7 - .5 * lift; B.armPitchR = -1.6 - .5 * lift; B.hold = { big: this.by(-.11, -.26, .16, { w: g, curl: .9, in: [v.dz * .4, .1, -v.dx * .4] }), top: this.by(.13, -.25, .16, { w: g, curl: .9 }) };
      this.once('grab', T > .16, () => { this.hit(1.1, { wet: true }); this._shush(.08); }); this.once('gag', T > .5, () => this.cry('gasp', .7, .9, { side: null })); this.once('slip', q > .4, () => this.snap(1)); this.once('blood', q > .5, () => this.mine && this._mark(['blood-active'])); v.fy = v.yaw + (v.aimY || 0); v.fp = P.pitch + (v.aimP || 0); return;
    }
    const carry = 3.45, let0 = carry + .5, q = ramp(T, 1.4, carry), run = q < .18 ? q * q * 2.6 : .084 + (q - .18) * 1.117, p = L * clamp(run, 0, 1), at = this._way(p), behind = this._way(Math.max(-Math.max(0, R.b - .1), p - (up ? 1.12 : .95))); P.x = at.x; P.z = at.z;
    if (T < let0) {
      // Its face, over yours, and everything else going away behind it
      const go = Math.min(1, q * 5) * (q < 1 ? 1 : 0); this._dim = T < 1.5 ? .08 : 1; P.y = F + lerp(top, high, ease(ramp(q, 0, .3))) + Math.sin(s * 15) * .05 * go; S.lamps = lerp(1, .3, q); S.world = { ...behind, y: 0, yaw: R.a }; S.gait = { ceil: up ? 1 : 0, chasing: true, speed: go * L / 1.9, jaw: .15 + .9 * Math.max(0, Math.sin(q * 9)), roll: .25 * Math.sin(s * 3) }; this._steer(P, S, back, clamp(this._up(P), -.3, .75), T < 1.6 ? 40 : 12, dt); P.roll = Math.sin(s * 8.5) * .16 * go; S.fov = 13 * go;
      this.once('off', true, () => { this.g.audio?.click?.(); this.thing('rush', 1.1, .7); v.trauma = .7; }); this.once('scr', q > .12, () => this.scream(.9)); this._every('claws', .1, go > 0, () => { this._near(up ? 'claw-panel' : 'foot-hard', { ...behind, y: up ? 4.2 : 0 }, 1.5); v.trauma = Math.max(v.trauma, .3); }); this._every('lamp', way === 1 ? .32 : .55, go > 0 && q > .2, () => { this.thing('boom', .45, 1.5); v.trauma = Math.max(v.trauma, .65); this.kick.t = 0; this.kick.r = .12 * (v.r() - .5) * 2; this.kick.p = .05; });
      this.once('stop', q >= 1, () => { this._shush(.05); this.hit(.8); this._hush(.05); }); return;
    }
    // Both hands, open
    const f = ramp(T, let0, let0 + (up ? .5 : .4)), above = Math.max(p - (up ? .5 : .95), -R.b), still = let0 + 1.5, k = ramp(T, still, still + .3); P.y = F + lerp(high, .16, f * f); S.lamps = lerp(.3, .22, f) * (Math.sin(s * 31) > .93 ? .3 : 1); S.free = true; P.roll = act.flip * .3 * ease(f) + Math.sin(s * 1.7) * .02; this.once('go2', true, () => { this.thing('rush', .8, 1.2); this._loud(); });
    this.once('floor', f >= 1, () => { this.hit(1.75, { bone: true, cls: 'crack-active', dir: act.flip }); if (this.mine) this.g.audio?.deafen?.(420, 3.2); this._ringing?.(1); }); this._steer(P, S, back, k > 0 ? clamp(this._up(P), .7, 1.4) : clamp(this._up(P), .2, 1.28), k > 0 ? 18 : f < 1 ? 6 : 4, dt);
    if (T < still) { S.world = { ...this._way(lerp(p - (up ? 1.12 : .95), above, ease(ramp(T, let0 + .7, still - .2)))), y: 0, yaw: R.a }; S.gait = { ceil: up ? 1 : 0, speed: T > let0 + .7 ? .7 : 0, jaw: .02, roll: .9 * act.flip * ease(ramp(T, let0 + .8, still)) }; this.once('look', T > let0 + .85, () => { this._loud(); this.snap(.8); }); this.once('drip', T > let0 + 1.05, () => { this._near('skin', { ...this._way(p), y: 1 }, 1); this.cry('clicks', .5, .8); }); this._every('beat', .62, T > let0 + .6, () => this._pulse(.8)); }
    else { // so does it
      const d = this._way(p - (up ? .5 : .3)); if (up) S.world = { x: d.x, z: d.z, y: lerp(4.3, 2.88, k * k), yaw: R.a, flip: 1 }; else S.world = { x: d.x, z: d.z, y: lerp(.5, -.42, k * k), yaw: R.a }; S.fill = [0, .1, 0]; S.lit = 1.7; B.torsoPitch = up ? .1 : 1.15; B.torsoY = up ? 1.1 : .8; B.headPitch = -.25; B.neckLong = 1; B.jawOpen = 1.55; B.armPitchL = up ? -2.6 : -2; B.armPitchR = up ? -2.7 : -2.1; B.armRollL = -.9; B.armRollR = .9; B.gripClose = -.5; S.own = 0; S.fov = 16 * k; this.once('fall', true, () => { this._loud(); this._climax(); });
    }
  },

  // ── By the feet ──
  ANKLE_DRAG(T, s, P, B, act, S, dt) {
    const v = this.v, R = v.R, F = this.F, eye = this.g.eye, far = clamp(R.l - 1.5, Math.min(.4, R.l), 7.2), away = Math.atan2(R.x, R.z), into = away + PI, way = act.way, dark = 3.75, side = act.flip;
    // Face down, looking back the way you would like to go
    const fall = ramp(T, .04, .4), stop = way === 1 ? ramp(T, 1.95, 2.45) : 0; let q = ramp(T, 1.05, dark); if (way === 1) q = T < 1.95 ? ramp(T, 1.05, 1.95) * .3 : T < 2.45 ? .3 : .3 + .7 * ramp(T, 2.45, dark) ** 1.3; else q = q ** 1.15; const tug = T < 1.05 ? .13 * ease(ramp(T, .6, .67)) + .17 * ease(ramp(T, .84, .9)) : .3, p = T < 1.05 ? tug : lerp(.3, far, q), at = this._way(p), moving = T > 1.05 && T < dark && !(stop > 0 && stop < 1); P.x = at.x; P.z = at.z; P.y = F + lerp(eye, .17, fall * fall) + (moving ? Math.abs(Math.sin(s * 24)) * .035 : 0); S.own = .1;
    this.once('yank', true, () => { this.thing('rush', 1, 1.1); this.hit(.7, { wet: true }); }); this.once('fall', fall >= 1, () => this.hit(1.6, { cls: 'blood-active', dir: side })); this.once('t1', T > .6, () => { this._near('drag-soft', at, 2.2); this.snap(.7); }); this.once('t2', T > .84, () => { this._near('drag-soft', at, 2.6); this.cry('gasp', .6, 1.05, { side: null }); });
    if (T < dark) {
      const over = ease(ramp(T, 2.5, 2.95)); this._steer(P, S, lerp(away, away + PI * side, over), fall < 1 ? -.7 * fall : over > 0 ? lerp(.1, clamp(this._up(P), .25, .95), over) : .16 + .1 * Math.sin(s * 3.1) * fall, T < .4 ? 16 : over > 0 && over < 1 ? 40 : 9, dt); P.roll = side * .1 * fall + Math.sin(over * PI) * 1.5 * side + (moving ? Math.sin(s * 13) * .1 + (way === 2 ? Math.sin(s * 5.2) * .25 : 0) : 0); if (way === 2 && moving) { const w = Math.sin(s * 5.2) * Math.min(.42, R.w); const k = this._way(p, w); P.x = k.x; P.z = k.z; this._every('wall', .6, true, () => this.hit(.55, { dir: Math.sign(w) || 1 })); }
      const run = T > 1.05 && moving, d = this._way(p + 1.3); S.world = { x: d.x, z: d.z, y: 0, yaw: R.a }; if (T > .5) S.gait = { crawl: way === 2 ? 1 : 0, speed: run ? far / 2.4 : 0, jaw: .1, look: over > .5 ? 2.6 * side : 0 }; else { B.torsoPitch = 1; B.torsoY = .7; S.world.yaw += PI; B.armPitchL = -1.4; B.armPitchR = -1.3; }
      S.lamps = 1 - ramp(T, 1.7, dark - .1); this._dim = 1 - .85 * ramp(T, 3.1, dark); S.fov = moving ? 9 * q : 0; this._every('scrape', .17, run, () => { this._near('drag-soft', at, 1.7, { rate: .9 + q * .4 }); v.trauma = Math.max(v.trauma, .2); }); this._every('step', .27, run, () => this.thing('boom', .3, 1.3)); this.once('halt', stop > .02, () => { this._hush(.06); }); this.once('again', stop >= 1, () => { this._loud(); this.scream(.7); }); this.once('scr', way !== 1 && T > 1.3, () => this.scream(.75)); this._every('gone', .4, T > 1.8, () => this.g.audio?.pop?.({ x: at.x, y: 3, z: at.z })); return;
    }
    // Let go of. Somewhere
    const look = T > 4.75 && T < 4.88, end = 5.42; this._steer(P, S, into, .14, 6, dt); P.roll = side * .1 + Math.sin(s * 1.6) * .02; S.body = false; S.lamps = 0; this._dim = look ? .9 : 0; const ear = n => ({ x: P.x + Math.cos(v.fy) * n, z: P.z - Math.sin(v.fy) * n, y: P.y });
    S.world = { ...v.last3, y: 0, yaw: R.a }; this.once('dark', true, () => { this._shush(.04); this._hush(.05); if (this.mine) this.cry('ragged', .5, 1.1, { side: null }); }); this.once('r', T > 4.05, () => { this._loud(); this._near('claw-carpet', { ...ear(1.4), y: .1 }, 2.4); }); this.once('l', T > 4.45, () => this._near('claw-carpet', { ...ear(-.8), y: .1 }, 2.8)); this.once('click', look, () => this.g.audio?.click?.()); this.once('click2', T > 4.88, () => { this.g.audio?.click?.(); this._hush(.01); });
    if (T > end) { // …it comes on
      const k = ramp(T, end, end + .3), h = this.g.world; S.free = false; S.world = null; S.body = true; S.w = 1; S.gap = lerp(.34, .17, ease(k)); S.fill = [0, .22, .05]; S.org = { x: P.x, z: P.z, dx: R.x, dz: R.z }; v.yaw = v.look = into; v.turn = 0; this.at.d = .66; P.y = F + .3; this._dim = 1; S.lamps = .15; S.own = .12; S.down = true; P.roll = side * .1; B.headRoll = 1.25; B.neckLong = 1; B.jawOpen = 1.6; B.torsoPitch = 1.1; B.torsoY = .62; B.armPitchL = -.7; B.armPitchR = -.9; B.armRollL = -.9; B.armRollR = .9; S.fov = 12; this.once('on', true, () => { this.g.audio?.click?.(); this._loud(); this._climax(); });
    }
  },

  // ── Gently ──
  JAW_RIP(T, s, P, B, act, S, dt) {
    const v = this.v, R = v.R, F = this.F, eye = this.g.eye, base = act.yaw + PI, to = Math.atan2(-R.x, -R.z), all = turn(base, to), side = all < 0 ? -1 : 1, big = Math.min(1, Math.abs(all) / 2.4), crack = 3.05, L = clamp(R.l - .6, Math.min(.8, R.l), 6.2);
    const hands = (w, o = 0) => ({ big: this._lens(P, -.17 - o, -.05, .15, { w, curl: .75, palm: .5 }), top: this._lens(P, .17 + o, -.03, .15, { w, curl: .75, palm: .5 }) }); S.own = .04;
    if (T < 1.5) { // It only wants to look
      const g = ease(ramp(T, .1, .75)); this.at.d = .74; S.w = 1; S.gap = lerp(.52, .34, ease(ramp(T, 0, 1.5))); B.jawOpen = -.32; B.neckLong = .5; B.headRoll = .22 * Math.sin(T * 1.1); B.torsoPitch = .35; B.armPitchL = -1.6 * g; B.armPitchR = -1.6 * g; P.roll = Math.sin(s * 2.1) * .015; v.fy = v.yaw + (v.aimY || 0); v.fp = P.pitch + (v.aimP || 0); B.hold = hands(g, .22 * (1 - g)); S.lamps = lerp(1, .6, g);
      this.once('hush', true, () => { this._shush(.1); this._hush(.12); }); this.once('touch', g > .8, () => { this._loud(); this._near('skin', P, 1.2); }); this.once('say', T > .85, () => this.cry(act.who === 'mimic' ? 'call' : 'whisper', .75, .85)); this._every('beat', .72, T > .3, () => this._pulse(.6)); return;
    }
    if (T < crack) { // round, a click at a time
      const n = T < 1.95 ? 1 : T < 2.35 ? 2 : 3, a = [0, .4, .85, 1.3][n] * big * side; v.ny = lerp(v.ny || 0, a, Math.min(1, dt * 13)); v.fy = base + v.ny + Math.sin(s * 33) * .004 * n; v.fp = lerp(v.fp, .04, Math.min(1, dt * 3)); S.free = true; S.yaw = v.fy; P.pitch = v.fp; P.roll = -.14 * v.ny; this.at.d = .74; B.jawOpen = -.32; B.armPitchL = B.armPitchR = -1.6; B.torsoPitch = .4; B.neckLong = .9; B.hold = hands(1); S.lamps = .6; S.fov = -4 * n;
      for (let i = 1; i < 4; i++) this.once('n' + i, n >= i, () => { this._near('neck', P, 1.3 + i * .25); this._near('sinew', P, 1.2); this.snap(.45 + i * .2); }); this.once('ear', T > 2.6, () => { this._hush(.35); this.cry('inhale', .6, 1.1, { side: this.by(.12 * -side, 0, .06) }); }); this.once('none', T > 2.86, () => this._hush(.01)); return;
    }
    // All the way
    const t = T - crack, f = ramp(t, .22, .72), lie = 1.35 * side; v.fy = base + lerp(v.ny || 0, all, Math.min(1, t / .06)); v.fp = lerp(.04, .09, f); S.free = true; S.yaw = v.fy; P.pitch = v.fp; P.y = F + lerp(eye, .15, f * f); P.roll = lerp(-.18 * side, lie, ease(f)) + (f >= 1 ? Math.sin(s * 1.3) * .012 : 0);
    this.once('crack', true, () => { this._loud(); this.hit(1.9, { bone: true, cls: ['crack-active', 'blood-active'], dir: side }); }); this.once('floor', f >= 1, () => { this.hit(1.4, { dir: -side }); if (this.mine) { this.g.audio?.deafen?.(520, 5); this._mark(['dropped-active']); } });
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
    this.at.d = lerp(.95, .72, rise); S.own = .25 * (1 - gape); S.tall = come < .2; S.w = clamp(rise * 1.3 - .3, 0, 1); S.gap = lerp(.8, .1, come); P.pitch = -.8 * (1 - rise); B.torsoY = 1.0 + .18 * rise - .3 * come; B.torsoPitch = -.05 + 1.1 * come; B.headPitch = .1; B.headRoll = .3 * Math.sin(T * 2.2) * (1 - gape); B.jawOpen = -.3 + 1.95 * gape; B.gullet = gape * .9; B.neckLong = 1.3 * gape; B.armPitchL = -.3 - 1.5 * come; B.armPitchR = -.3 - 1.4 * come; S.lamps = lerp(1, .55, gape); S.lit = .35; S.fill = [.15, .15, 0];
    this.once('up', rise > .02, () => this.g.audio?.squelch?.(m.pos, 1, 2.6)); this.once('up2', rise > .5, () => { this.g.audio?.squelch?.(m.pos, 1, 2); this.cry('throat', .8); }); this.once('tall', T > 1.4, () => { this._shush(.15); this._hush(.05); }); for (let i = 0; i < 3; i++) this.once('jaw' + i, gape > .12 + i * .3, () => this.snap(.7 + i * .2)); this.once('in', come > .1, () => { this._loud(); this.cry('engulf', 1.1); }); if (come > 0) B.hold = { big: this.by(-.24, .04, .06, { w: come, curl: .6 }), top: this.by(.24, .06, .06, { w: come, curl: .6 }) }; if (T < shut) return;
    // You can still see out, for a while
    const t = T - shut, G = this.gullet; this.once('swallow', true, () => { this._shush(.05); this.hit(1.3, { wet: true }); if (this.mine) this.g.audio?.deafen?.(260, 9); }); S.free = true; S.yaw = v.fy = v.fy0 ??= act.yaw + PI; P.pitch = lerp(.5, 1.15, ease(ramp(t, .3, 2.6))); P.roll = .12 * Math.sin(s * 1.3) + .5 * act.flip * ease(ramp(t, .6, 2.7)); P.y += .08; S.fov = 0; S.lamps = .8; const bite = ease(ramp(t, .5, .72));
    if (this.mine && G) { S.body = false; G.show(this.g.camera, { t: s, deep: .25 + .07 * ease(ramp(t, 0, .4)) + .62 * ease(ramp(t, .85, 1.35)) + .95 * ease(ramp(t, 1.65, 2.7)), shut: bite * .93 + .07 * ease(ramp(t, 1.2, 1.6)), squeeze: Math.max(Math.sin(ramp(t, .85, 1.4) * PI), Math.sin(ramp(t, 1.65, 2.3) * PI)) * .45 + .5 * ease(ramp(t, 2.3, 2.7)) }); this._dim = .5; }
    this.once('bite', bite > .7, () => this.hit(1.6, { bone: true, wet: true, cls: 'blood-active' })); this.once('g1', t > .9, () => this.g.audio?.squelch?.(m.pos, 1, 3)); this.once('g2', t > 1.7, () => { this.g.audio?.squelch?.(m.pos, 1, 3); this._pulse(.7); }); this._every('beat', .5 + t * .28, t > .2 && t < 2.3, () => this._pulse(1.2 - t * .25)); B.jawOpen = lerp(1.6, 0, bite); B.hold = null;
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
