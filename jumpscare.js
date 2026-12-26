// jumpscare.js
// What happens when it actually gets you.
//
// The host plans a death (plan): which of the five it is, how it goes about it, how long it makes
// you wait, and at what uneven pace. That plan is a few numbers, sent to everybody, and every
// player's game performs it from them (perform): the victim from inside, with the camera, and
// anybody watching from where they stand. Nothing in a performance is decided locally.

import * as THREE from 'three';

const clamp = (x, a, b) => Math.max(a, Math.min(b, x)), lerp = (a, b, t) => a + (b - a) * t, ease = t => t * t * (3 - 2 * t);
const clampMaw = open => clamp(open * 1.1, .15, 1);
const dice = s => () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const turn = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a));

export const KILLS = ['ENGULF', 'CHOKE_HANG', 'SKULL_SLAM', 'ANKLE_DRAG', 'JAW_RIP'];
/**
 * How it lets you know. len: seconds, from and to. room: clear metres it needs.
 *   sudden  it doesn't           face    it holds your head and looks
 *   tilt    its head goes round, one click at a time      haul  you are turned to face it, slowly
 *   above   it was over you      gone    it is over there; then the light goes; then it isn't
 *   pool    the floor first
 *   leap    you trod in it
 */
export const LEADS = { sudden: { len: [0, .05] }, face: { len: [.7, 1.5], room: 1.2 }, tilt: { len: [1.1, 1.9], room: 1.2 }, haul: { len: [.9, 1.7], room: 1.1 }, above: { len: [.7, 1.2], room: 1.2, high: 4 }, gone: { len: [.9, 1.6], room: 2.9 }, pool: { len: [.5, 1.1], room: 1 }, leap: { len: [.62, .8], room: .8 } };
const FITS = { ENGULF: ['sudden', 'pool'], CHOKE_HANG: ['sudden', 'face', 'tilt', 'haul', 'above', 'gone', 'leap'], SKULL_SLAM: ['sudden', 'face', 'haul', 'above', 'leap'], ANKLE_DRAG: ['sudden', 'gone'], JAW_RIP: ['sudden', 'face', 'tilt', 'haul', 'gone', 'leap'] };
/** What each side of it is drawn to. Weights add up by how much of each it is right now. */
const TASTE = {
  stalker: { CHOKE_HANG: 1.4, ENGULF: .5, face: 1.4, haul: 1.5, sudden: -.4 }, observer: { CHOKE_HANG: 1, ENGULF: .8, tilt: 2, face: 1.4, sudden: -.6 }, opportunist: { ANKLE_DRAG: 2, SKULL_SLAM: .6, above: 2, sudden: .8 },
  aggressor: { SKULL_SLAM: 2, JAW_RIP: 1.6, sudden: 2.2, haul: -.4 }, mimic: { ENGULF: 1.4, JAW_RIP: .5, haul: 1.6, face: .8 }, deceiver: { ENGULF: 1.4, ANKLE_DRAG: 1, gone: 2.4, pool: .8 }, unstable: { JAW_RIP: 1.8, ANKLE_DRAG: .5, tilt: 1, sudden: .6 }
};
const CRY = { ENGULF: 'engulf', CHOKE_HANG: 'choke', SKULL_SLAM: 'slam', ANKLE_DRAG: 'haul', JAW_RIP: 'rip' };
const LENGTH = { ENGULF: 3.5, CHOKE_HANG: 3.6, SKULL_SLAM: 3, ANKLE_DRAG: 3.5, JAW_RIP: 3.1 };
const FACE = { ENGULF: [.12, .62, .54], CHOKE_HANG: [0, .54, .52], SKULL_SLAM: [0, .3, .54], ANKLE_DRAG: [.06, .78, .5], JAW_RIP: [0, .56, .5] };        // when its face is kept in shot, and how near it may come
const TAIL = .55;                                                                         // black, at the end
const SEG = 7;

export class JumpscareSystem {
  constructor(game) {
    this.g = game; this.active = false; this.mine = false; this.duration = 3800; this.act = null; this.past = [];
    this._raf = 0; this._camOverride = null; this._savedCam = null; this._euler = new THREE.Euler(0, 0, 0, 'YXZ'); this._camDir = new THREE.Vector3(); this._headV = new THREE.Vector3();
    this._execOverlay = null; this._distCurve = null; this._noiseBuf = null; this._snapBuf = null;
    this.P = {}; this.B = {}; this.kick = { p: 0, y: 0, r: 0, t: 9 }; this.done = new Set();
    this._createStyleAndOverlays(); this._hookGameSystems(); setTimeout(() => this._prewarm(), 250);
  }
  _prewarm() { if (this.g?.monster?.body) this._getDistortionCurve(); }

  _hookGameSystems() {
    const g = this.g; if (!g || g._realMonsterKillHooked) return; g._realMonsterKillHooked = true;
    // 1. The camera belongs to it for as long as it has you
    if (g.player && !g.player._jumpscareHooked) {
      g.player._jumpscareHooked = true; const before = g.player.update.bind(g.player);
      g.player.update = dt => { if (this.mine) g.player.moving = false; else before(dt); if (this._camOverride && g.camera) this._applyCameraPose(g.camera, this._camOverride); };
    }
    // 2. Lit from just under the lens: enough to see every detail, not enough to hide any
    if (g.flash && !g.flash._jumpscareHooked) {
      g.flash._jumpscareHooked = true; const before = g.flash.update.bind(g.flash);
      g.flash.update = dt => { before(dt); if (this.mine) { const k = this._dim ?? 1; g.flash.fill.color.setHex(0xffa070); g.flash.fill.distance = 6; g.flash.fill.intensity = .55 * k; g.flash.spot.intensity *= .5 * k; } };
    }
    // 3. A new life starts with your own neck
    if (g.respawn) { const before = g.respawn.bind(g); g.respawn = seed => { this.stop(); before(seed); }; }
    // 4. Dying
    g.killPlayer = (act, late = 0) => {
      if (g.dead) return; try { window.speechSynthesis?.cancel(); } catch { /* no voice installed */ }
      g.dead = true; this.stop(); const id = g.mp?.peer?.id || 'local', start = document.getElementById('start');
      document.body.classList.add('in-execution'); try { g.player.controls.unlock(); } catch { /* was not locked */ } start?.classList.add('hidden');
      if (g.mp?.coop) { g.mp.die(); g.onPlayerDeath(id, act); }
      this.perform(act || this.plan(id, g.monster), { mine: true, late, onComplete: () => { document.body.classList.remove('in-execution'); this._forceResetCamera(); if (!g.dead) return; if (g.mp?.coop) g.mp.spectate(); else g.respawn(); } });
    };
  }

  _restoreFlashlightFill() { const f = this.g?.flash; if (f?.fill) { f.fill.color.setHex(0xffe8bd); f.fill.distance = 3; f.fill.intensity = f.on ? .5 : 0; } }
  _applyCameraPose(cam, pose) {
    if (!cam || !pose) return; if (pose.x !== undefined) cam.position.x = pose.x; if (pose.y !== undefined) cam.position.y = pose.y; if (pose.z !== undefined) cam.position.z = pose.z;
    cam.rotation.order = 'YXZ'; cam.rotation.set(pose.pitch ?? cam.rotation.x, pose.yaw ?? cam.rotation.y, pose.roll ?? 0, 'YXZ'); cam.quaternion.setFromEuler(cam.rotation);
  }
  /** The view exactly as it was before it was taken away: level, upright, at eye height. */
  _forceResetCamera() {
    cancelAnimationFrame(this._raf); this._raf = 0; this._camOverride = null; this._restoreFlashlightFill(); if (this._execOverlay) this._execOverlay.className = 'exec-overlay';
    const cam = this.g?.camera, s = this._savedCam; if (!cam) return; this._euler.setFromQuaternion(cam.quaternion, 'YXZ');
    cam.rotation.order = 'YXZ'; cam.rotation.set(clamp(s ? s.pitch : this._euler.x, -Math.PI / 2.2, Math.PI / 2.2), s ? s.yaw : this._euler.y, 0, 'YXZ'); cam.quaternion.setFromEuler(cam.rotation); cam.position.y = this.g.eye; this._savedCam = null;
  }
  /** Whatever the body is doing, the face stays in shot: `w` of the way to centred, never nearer than `gap`. */
  _frameFace(pose, rig, group, w, gap) {
    if (w <= 0) return; const h = this._headV, px = pose.x, py = pose.y, pz = pose.z, read = () => { group.updateMatrixWorld(true); rig.headWorld(h); h.set(h.x - px, h.y - py, h.z - pz); };
    read();
    // Back it off along the way it is standing, so a head leaning past the lens comes back in front of it
    const gx = group.position.x - px, gz = group.position.z - pz, gl = Math.hypot(gx, gz) || 1, ax = gx / gl, az = gz / gl, along = h.x * ax + h.z * az, side = h.x * az - h.z * ax;
    const need = Math.min(.8, Math.sqrt(Math.max(.09, gap * gap - side * side - h.y * h.y)) - along); if (need > 0) { group.position.x += ax * need; group.position.z += az * need; read(); }
    const l = Math.hypot(h.x, h.z) || 1, to = Math.atan2(-h.x, -h.z); pose.yaw += turn(pose.yaw, to) * w; pose.pitch += (Math.atan2(h.y - .05, l) - pose.pitch) * w;
  }
  _pose(rig, o, dt) { rig.rig.strike(dt, { torsoPitch: .25, torsoRoll: 0, torsoYaw: 0, torsoY: 1.15, shift: 0, neck: 0, headPitch: 0, headYaw: 0, headRoll: 0, jawOpen: .65, maw: clampMaw(o.jawOpen ?? .65), armPitchL: -1.2, armPitchR: -1.2, armRollL: -.25, armRollR: .25, elbowPitchL: -.65, elbowPitchR: -.65, mid: 0, low: 0, gripClose: (o.armPitchL ?? -1.2) < -1.3 ? .55 : -.25, ...o }); }

  // ══════════════════════════════════════════════════════════════════════════════
  // PLANNING IT (the host, once)
  // ══════════════════════════════════════════════════════════════════════════════
  /** How far it is clear that way, for something as wide as this. */
  _room(x, z, dx, dz) { const w = this.g.world; let d = .55; for (; d < 3.2; d += .2) if (w.collides(x + dx * d, z + dz * d, .36)) break; return d - .2; }
  plan(id, monster, at = {}) {
    const g = this.g, m = monster || g.monster, here = !id || id === 'local' || id === g.mp?.peer?.id, r = here ? null : g.mp?.remotes?.get(id), S = m?.mind?.self || {}, volatile = m?.mind?.volatile ?? .2;
    const p = r?.pos || g.camera.position, x = p.x, z = p.z, seed = Math.random() * 2 ** 31 | 0;
    // Where to stand: the open side nearest to where it already is
    const mx = (m?.pos.x ?? x) - x, mz = (m?.pos.z ?? z) - z, ml = Math.hypot(mx, mz); let from; if (ml > .3) from = Math.atan2(mx, mz); else if (here) { g.camera.getWorldDirection(this._camDir); from = Math.atan2(this._camDir.x, this._camDir.z); } else from = Math.atan2(-Math.sin(r.yaw || 0), -Math.cos(r.yaw || 0));
    let yaw = from, room = 0, best = -1e9; for (let i = 0; i < 16; i++) { const a = from + (i & 1 ? 1 : -1) * ((i + 1) >> 1) * Math.PI / 8, d = this._room(x, z, Math.sin(a), Math.cos(a)), v = Math.min(d, 1.5) * 4 + Math.min(d, 3) * .4 - Math.abs(turn(from, a)) * .55; if (v > best) { best = v; yaw = a; room = d; } }
    const like = n => { let w = 1; for (const k in S) w += (TASTE[k]?.[n] || 0) * S[k] * 1.8; return Math.max(.05, w); }, pick = (list, w) => { let s = 0; for (const n of list) s += w(n); let q = Math.random() * s; for (const n of list) if ((q -= w(n)) <= 0) return n; return list[0]; };
    const high = g.world?.canHang ? g.world.ceilAt(x, z) : 0;
    const type = at.type || pick(at.lead ? KILLS.filter(t => FITS[t].includes(at.lead)) : KILLS, t => like(t) * (t === this.past[0]?.type ? .06 : t === this.past[1]?.type ? .35 : 1) * (t === 'ANKLE_DRAG' && room < 2.1 ? .02 : 1));
    const lead = at.lead || pick(FITS[type].filter(l => l !== 'leap'), l => like(l) * (l === this.past[0]?.lead ? .2 : l === this.past[1]?.lead ? .6 : 1) * ((LEADS[l].room || 0) > room || (LEADS[l].high || 0) > high ? .001 : 1));
    // Its own time. Each seventh of it goes at a different speed; now and then it stops altogether
    const wild = .22 + volatile * .3 + (S.unstable || 0) * .8, pace = Array.from({ length: SEG }, (_, i) => +(i >= SEG - 2 ? 1 : 1 + (Math.random() * 2 - 1) * Math.min(.55, wild)).toFixed(2)), quick = 1.12 - (S.aggressor || 0) * .5 + (S.stalker || 0) * .25 + (S.observer || 0) * .3 + (Math.random() - .5) * .16;
    const [a, b] = LEADS[lead].len, act = { type, lead, seed, x: +x.toFixed(2), z: +z.toFixed(2), yaw: +yaw.toFixed(3), room: +room.toFixed(1), wait: +lerp(a, b, Math.random()).toFixed(2), len: +(LENGTH[type] * clamp(quick, .82, 1.35)).toFixed(2), pace, hold: Math.random() < .25 + (S.unstable || 0) ? [+(.12 + Math.random() * .4).toFixed(2), +(.1 + Math.random() * .22).toFixed(2)] : null, flip: Math.random() < .5 ? 1 : -1, twist: +(.3 + (S.unstable || 0) * 1.4 + Math.random() * .5).toFixed(2), take: Math.random() * 4 | 0, pitch: +(1 - (S.aggressor || 0) * .12 + (Math.random() - .5) * .14).toFixed(2), who: m?.mind?.persona };
    this.past.unshift({ type, lead }); this.past.length = Math.min(3, this.past.length); this._lastKill = type; return act;
  }
  length(act) { return act.wait + act.len + (act.hold ? act.hold[1] : 0) + TAIL; }
  /** Seconds since it began → how far through it is, 0..1, by its own uneven clock. */
  _clock(act, t) {
    if (act.hold) { const at = act.hold[0] * act.len; if (t > at) t = Math.max(at, t - act.hold[1]); }
    let q = 0; for (const p of act.pace) q += 1 / p; const unit = act.len / q; for (let i = 0; i < SEG; i++) { const l = unit / act.pace[i]; if (t <= l) return (i + t / l) / SEG; t -= l; } return 1;
  }

  // ══════════════════════════════════════════════════════════════════════════════
  // PERFORMING IT (everybody)
  // ══════════════════════════════════════════════════════════════════════════════
  /** For trying one out: trigger({ type, lead, onComplete }). */
  trigger(o = {}) { if (this.active) return; this.perform(this.plan('local', this.g.monster, o), { mine: true, onComplete: o.onComplete || (() => { if (o.isTest) this.g.monster.reset(); }) }); }
  stop() { if (this.active) { this.active = this.mine = false; const m = this.g.monster; m.occupied = 0; if (this.body) this.body.dying = null; this.body = null; } this._forceResetCamera(); }

  /** who: the RemotePlayer it is happening to, if it isn't you. late: seconds of it that you have already missed. */
  perform(act, { mine = false, who = null, late = 0, onComplete = null } = {}) {
    if (this.mine && !mine) return;                                    // yours comes first: cut short, it would never let go of you
    if (!act || !LENGTH[act.type]) return onComplete?.(); this.stop(); const g = this.g, cam = g.camera, m = g.monster; if (!cam || !m) return onComplete?.();
    this.active = true; this.mine = mine; this.act = act; this.duration = this.length(act) * 1000; this._dim = 1; this.done.clear(); this.kick.t = 9; this.body = who; if (who) who.dying = { x: act.x, y: g.eye, z: act.z, roll: 0 };
    m.active = true; m.group.visible = true; m.occupied = this.length(act) + .1; m.endTactic?.(); m.clearForm(); m.hidden = false; m.body.visible = true; m.freeze = 0; m.speed = 0; if (m.path) m.path.length = 0;
    m.eyeMat.opacity = .45; for (const e of m.eyes) { e.visible = true; e.scale.setScalar(.05); }
    this._euler.setFromQuaternion(cam.quaternion, 'YXZ'); this.cam0 = { x: cam.position.x, y: cam.position.y, z: cam.position.z, yaw: this._euler.y, pitch: this._euler.x };
    if (mine) { this._savedCam = { yaw: this._euler.y, pitch: this._euler.x }; this._execOverlay.className = 'exec-overlay active'; g.voice?.hush(.15); this._wake(); }
    const r = dice(act.seed); this.v = { r, f: Array.from({ length: 12 }, () => .75 + r() * .6), o: Array.from({ length: 12 }, () => r() * 6.28), dx: Math.sin(act.yaw), dz: Math.cos(act.yaw), look: act.yaw + Math.PI, face: act.yaw + Math.PI, yaw: this._euler.y, last: performance.now(), began: performance.now() - late * 1000, jaw: 0, said: 0 };
    const tick = now => { if (!this.active || this.act !== act) return; if (this._frame(now)) this._raf = requestAnimationFrame(tick); else { const done = onComplete; this._end(); done?.(); } }; this._raf = requestAnimationFrame(tick);
  }
  _end() {
    const m = this.g.monster, a = this.act, w = this.g.world; this.active = this.mine = false; m.occupied = 0; if (this.body) this.body.dying = null; this.body = null; this._forceResetCamera(); m.clearForm(); m.U.uShudder.value = 0;
    if (m.authority?.() !== false) { let d = Math.min(1, Math.max(.4, a.room)); while (d > 0 && w.collides(a.x + this.v.dx * d, a.z + this.v.dz * d, .3)) d -= .1; m.pos.set(a.x + this.v.dx * d, 0, a.z + this.v.dz * d); m.group.position.copy(m.pos); }
  }
  once(k, when, fn) { if (when && !this.done.has(k)) { this.done.add(k); fn(); } }
  /** Something lands: heard, felt, seen, all in the same frame. */
  hit(strength, { bone = false, wet = false, cls = null, dir = 1 } = {}) {
    const g = this.g, m = g.monster; if (this.mine) { this._playImpactThud(strength); if (bone) this._playBoneSnapSound(); if (cls) this._execOverlay.classList.add(...[].concat(cls)); this.kick.t = 0; this.kick.p = -.09 * strength; this.kick.y = .05 * strength * dir; this.kick.r = .1 * strength * dir; if (strength > 1.5) g.glitch?.(); }
    else { g.audio?.thud?.(m.pos, false); if (bone) g.audio?.pop?.(m.pos); } if (wet) g.audio?.squelch?.(m.pos, this.mine ? 1 : 6, 2.2 * strength);
  }
  /** A small hard sound for a small sudden movement. */
  snap(hard = 1) { const a = this.g.audio, m = this.g.monster; if (this.mine) { this._playBoneSnapSound(.28 * hard); this.kick.t = 0; this.kick.p = .012 * hard; this.kick.y = 0; this.kick.r = .02 * hard; } else if (hard > .8) a?.pop?.(m.pos); }
  cry(name, gain = 1, rate = 1) {
    const g = this.g, a = this.act, m = g.monster, d = this.mine ? 0 : m.dist?.() ?? 9; if (!this.mine && name !== CRY[a.type] && name !== 'last') gain *= .8;
    if (!g.voice?.play({ v: name, i: a.take + (this.v.said++), r: a.pitch * rate, a: gain, x: m.pos.x, z: m.pos.z, f: 1 }, d, { dry: this.mine }) && name === CRY[a.type]) { if (this.mine) this._playAbyssalScream(1, 1.8); else g.audio?.roar?.(m.pos); }
  }

  _frame(now) {
    const g = this.g, m = g.monster, act = this.act, v = this.v, P = this.P, B = this.B, dt = clamp((now - v.last) * .001, .001, .05); v.last = now; const t = Math.max(0, (now - v.began) * .001), total = this.length(act); m.occupied = Math.max(m.occupied, .2);
    const lead = t < act.wait, u = lead ? 0 : this._clock(act, t - act.wait), s = t, over = t > total - TAIL; for (const k in B) delete B[k]; const settle = ease(Math.min(1, t / .16));
    const X = lerp(this.mine ? this.cam0.x : act.x, act.x, settle), Z = lerp(this.mine ? this.cam0.z : act.z, act.z, settle); P.x = X; P.y = lerp(this.mine ? this.cam0.y : g.eye, g.eye, settle); P.z = Z; P.pitch = 0; P.roll = 0; this.at = { x: act.x, z: act.z, d: 1, y: 0 };
    m.t += dt; m.U.uWarp.value = 1.5; m.U.uShudder.value = act.type === 'ENGULF' ? .12 : lead ? .05 : .4; this._dim = 1;
    let swing = lead ? 5 : 24; if (lead) swing = this._lead(act, t / act.wait, t, P, B, dt) ?? swing; else { this.once('go', true, () => { if (act.lead === 'leap') m.U.uMelt.value = m.form.melt = 0; if (act.lead !== 'sudden' || this.mine) g.audio?.whoosh?.(m.pos); if (this.mine) this._execOverlay.classList.add('struck'); }); this[act.type](u, s, P, B, act); }
    v.yaw += turn(v.yaw, v.look) * Math.min(1, dt * swing); P.yaw = v.yaw + (P.yawAdd || 0); P.yawAdd = 0;

    // Nothing about it is symmetrical, and no two parts of it agree on the time
    const w = lead ? .25 : 1 - clamp((u - .62) / .15, 0, .75), n = (i, f) => Math.sin(s * f * v.f[i] + v.o[i]) * .6 + Math.sin(s * f * 1.73 * v.f[i + 1] + v.o[i + 1]) * .4;
    B.armPitchL = (B.armPitchL ?? -1.2) + n(0, 9) * .16 * w; B.armPitchR = (B.armPitchR ?? -1.2) + n(2, 13) * .24 * w; B.armRollR = (B.armRollR ?? .25) + n(4, 7) * .14 * w; B.elbowPitchR = (B.elbowPitchR ?? -.65) + n(5, 15) * .3 * w; B.mid = n(6, 11) * .5 * w; B.low = n(8, 17) * .55 * w - .1;
    B.torsoYaw = (B.torsoYaw ?? 0) + n(3, 5) * .3 * act.twist * w; B.torsoRoll = (B.torsoRoll ?? 0) + n(7, 4) * .16 * act.twist * w; B.shift = (B.shift ?? 0) + n(9, 6) * .05 * w; B.headYaw = (B.headYaw ?? 0) + n(1, 8) * .22 * w; B.headRoll = (B.headRoll ?? 0) * act.flip; B.neck = (B.neck ?? 0) + .25 * w;
    // Its head goes over the wrong way in jerks: each is heard
    if (!lead && u < .6) { const step = s * 2.3 * v.f[10] + v.o[10] | 0; if (step !== v.step) { v.step = step; v.jerk = (v.r() * 2 - 1) * .7 * act.twist; if (Math.abs(v.jerk) > .3) this.snap(Math.abs(v.jerk)); } } v.jerkNow = lerp(v.jerkNow || 0, lead || u > .7 ? 0 : v.jerk || 0, Math.min(1, dt * 30)); B.headRoll += v.jerkNow;
    // The mouth: opening it is what makes the noise, and the noise is what keeps it open
    const loud = g.voice?.level || 0, open = B.jawOpen ?? .3; if (!lead && open > .55 && v.jaw <= .55) this.once('cry', true, () => this.cry(CRY[act.type], 1)); v.jaw = open; B.jawOpen = lead ? open : Math.max(open * (.62 + .38 * loud), loud * .9 * (open > .3 ? 1 : .4)) + Math.max(0, n(10, 23)) * .1 * w;

    // It is a head and a half taller than you, and bends down to put its face in yours
    const [on, off, gap] = FACE[act.type], f = lead ? act.lead === 'leap' ? clamp((t / act.wait - .5) / .15, 0, 1) : ({ face: 1, tilt: 1, haul: 1 }[act.lead] ? clamp(t / .5, 0, 1) : act.lead === 'gone' && t / act.wait > .74 ? 1 : 0) : clamp(Math.min((u - on) / .05 + (on ? 0 : 1), (off - u) / .05), 0, 1);
    v.stoop = clamp((v.stoop || 0) + (f > .1 ? ((v.high ?? .8) - .16) * 7 : -2.5) * dt, 0, 1); B.torsoPitch = (B.torsoPitch ?? .25) + v.stoop * 1.5; B.torsoY = (B.torsoY ?? 1.15) - v.stoop * .34; B.headPitch = (B.headPitch ?? 0) - v.stoop * .3 + (v.nod || 0); B.armPitchL -= v.stoop * .75; B.armPitchR -= v.stoop * .6;
    m.pos.set(act.x + v.dx * this.at.d, 0, act.z + v.dz * this.at.d); m.group.position.set(m.pos.x, this.at.y, m.pos.z); m.group.rotation.y = v.face; m.rig.updateEyes(dt, this._headV.set(P.x, P.y, P.z), { alert: lead ? .5 : 1, glow: lead ? .12 : .25 }); this._pose(m, B, dt);
    P.roll *= act.flip; this._frameFace(P, m.rig, m.group, f * .9, lead ? .62 : gap); v.high = m.rig.headWorld(this._headV).y - P.y;
    { const h = this._headV, dx = P.x - h.x, dy = P.y - h.y, dz = P.z - h.z, e = m.headBone.matrixWorld.elements, up = Math.asin(clamp(e[9] / Math.hypot(e[8], e[9], e[10]), -1, 1)), want = Math.atan2(dy, Math.hypot(dx, dz) || .1); v.nod = clamp((v.nod || 0) + (f > .1 ? (up - want) * 9 : -(v.nod || 0) * 3) * dt, -1.7, .9); }                  // and keeps its eyes on yours

    // The very end is the same for all of them, and like nothing else in the game
    this.once('last', t > total - TAIL - .45, () => this.cry('last', .9)); this.once('black', over, () => { if (this.mine) { this._execOverlay.classList.add('over'); this._playImpactThud(1.2); this._playBoneSnapSound(1); } });
    const k = this.kick; k.t += dt; if (k.t < .6) { const q = Math.exp(-k.t * 8) * Math.cos(k.t * 34); P.pitch += k.p * q; P.yaw += k.y * q; P.roll += k.r * q; }
    if (this.mine) { this._camOverride = P; this._applyCameraPose(g.camera, P); g.flash?.update(dt); } else if (this.body?.dying) { const b = this.body.dying; b.x = P.x; b.y = P.y; b.z = P.z; b.roll = P.roll; }
    if (g.dead) g.voice?.update(); return t < total;
  }

  /** Before it. v: 0..1. Returns how quickly you are turned to it. */
  _lead(act, v, t, P, B, dt) {
    const g = this.g, m = g.monster, far = Math.min(act.room, 2.6); B.jawOpen = .04; B.torsoPitch = .18; B.armPitchL = -.25; B.armPitchR = -.3; B.gripClose = -.1;
    switch (act.lead) {
      case 'face': this.at.d = .95; B.armPitchL = -1.5 * ease(Math.min(1, v * 1.6)); B.armPitchR = -.5; B.headRoll = .5 * ease(v); B.torsoPitch = .3; B.neck = .4 * v; P.pitch = .1; this.once('a', true, () => this.cry('inhale', .8)); this.once('b', v > .84, () => this.snap(.8)); return 7;
      case 'tilt': { this.at.d = 1.02; const n = Math.min(3, v * 4 | 0); if (n > (this.v.n || 0)) { this.v.n = n; this.snap(.7 + n * .15); } this.v.tilt = lerp(this.v.tilt || 0, n * .52, Math.min(1, dt * 26)); B.headRoll = this.v.tilt; B.headYaw = this.v.tilt * .25; B.torsoRoll = -this.v.tilt * .12; this.once('a', true, () => this.cry('clicks', .7)); return 6; }
      case 'haul': this.at.d = .92; B.armPitchL = -1.6; B.armPitchR = -1.5; B.jawOpen = .12 + .1 * Math.sin(t * 5); B.torsoPitch = .28; B.headRoll = -.35 * v; P.roll = .16 * Math.sin(v * Math.PI); P.pitch = -.05; this.once('a', true, () => this.cry(act.who === 'mimic' ? 'call' : 'whisper', .8)); return 2.2 + v * v * 9;
      case 'above': { const q = ease(clamp((v - .55) / .3, 0, 1)); this.at.d = 1; this.at.y = 1.55 * (1 - q); B.torsoPitch = .9 * (1 - q) + .3 * q; B.headPitch = -.5 * (1 - q); B.headRoll = .9 * (1 - q); B.armPitchL = -1.1 - .5 * v; B.armPitchR = -1.4; P.pitch = .62 * Math.min(1, v * 2.4) * (1 - q); this.once('a', true, () => this.cry('clicks', .8)); this.once('b', v > .55, () => g.audio?.whoosh?.(m.pos)); this.once('c', q > .95, () => this.hit(1.1, { wet: true })); return 6; }
      case 'gone': { const near = v > .72; this.at.d = near ? .95 : far; this._dim = v > .5 && !near ? 0 : v > .46 && v <= .5 ? .4 : 1; if (this.mine) this._execOverlay.classList.toggle('dark', v > .5 && !near); B.torsoPitch = near ? .35 : .05; B.headRoll = near ? .7 : .25; this.once('a', v > .5, () => { g.audio?.click?.(); this.cry('inhale', .7); }); this.once('b', near, () => this.snap(1)); return 7; }
      case 'pool': this.at.d = .92; m.U.uMelt.value = m.form.melt = 1; P.pitch = -.85 * ease(v); P.y -= .05 * v; this.once('a', true, () => g.goo?.pool?.(act.x + this.v.dx * .8, act.z + this.v.dz * .8, .9)); this.once('b', v > .3, () => this.cry('throat', .8)); return 5;
      // Your foot is in it. It closes over the shoe, you look down, and it comes straight up into your face
      case 'leap': {
        const down = ease(clamp(v / .28, 0, 1)), q = ease(clamp((v - .46) / .3, 0, 1)); m.U.uMelt.value = m.form.melt = 1 - q; m.U.uShudder.value = .5 * (1 - q) * down;
        this.at.d = .5 + .42 * q; this.at.y = .34 * Math.sin(q * Math.PI); P.pitch = -1.02 * down * (1 - q) + .16 * q; P.y -= .07 * down * (1 - q); P.roll = Math.sin(t * 46) * .05 * q;
        B.torsoPitch = .75 * (1 - q) + .3 * q; B.torsoY = .8 + .35 * q; B.armPitchL = -1.75 * q - .2; B.armPitchR = -1.6 * q - .2; B.armRollL = -.5 * q; B.armRollR = .5 * q; B.jawOpen = .05 + 1.35 * q; B.neck = .5 * q; B.gripClose = -.5 * q;
        this.once('a', true, () => { g.audio?.squelch?.(m.pos, 1, 2.6); g.goo?.pool?.(act.x, act.z, 1.1); }); this.once('b', v > .46, () => { g.audio?.whoosh?.(m.pos); this.cry('scream', 1); }); this.once('c', q > .9, () => this.hit(1.7, { wet: true, dir: -1 })); return q > 0 ? 22 : 12;
      }
      default: this.at.d = act.type === 'ANKLE_DRAG' ? Math.min(2.1, act.room) : .8; if (act.type === 'ENGULF') m.U.uMelt.value = m.form.melt = 1; return 24;
    }
  }

  // ── It comes up out of the floor an arm's length away, looks at you, and closes over your head ──
  ENGULF(u, s, P, B, act) {
    const m = this.g.monster, rise = Math.min(1, u / .3), open = clamp((u - .46) / .14, 0, 1), close = clamp((u - .58) / .2, 0, 1); this._dim = 1 - open * .93;                       // the light goes in with you
    m.U.uMelt.value = m.form.melt = 1 - ease(rise); this.at.d = .92 - .2 * rise - .42 * close * close;
    B.torsoPitch = .12 + open * .34; B.torsoY = 1.15 - .12 * open; B.headPitch = -.1 - open * .35; B.headRoll = u < .46 ? Math.sin(u * 14) * .4 : Math.sin(s * 50) * .08; B.jawOpen = .04 + open * 1.5; B.shift = Math.sin(u * 9) * .08 * (1 - open);
    B.armPitchL = -1.7 * open - .1; B.armPitchR = -1.4 * clamp((u - .5) / .16, 0, 1) - .1; B.armRollL = -.6 + close * .9; B.armRollR = .6 - close * .9; B.elbowPitchL = -.5 - close * .7; B.elbowPitchR = -.4 - close * .8;
    const from = act.lead === 'pool' ? -.85 : -.75; P.pitch = from * (1 - rise) + .2 * rise - close * .1; P.roll = Math.sin(s * 40) * .05 * open; P.y += .16 * close;
    this.once('up', rise > .05, () => { this.g.audio?.squelch?.(m.pos, 1, 2.4); if (act.lead === 'sudden') this.cry('throat', .8); }); this.once('look', u > .33, () => this.snap(.9));
    this.once('shut', close > .9, () => this.hit(1.6, { wet: true, cls: 'swallowed' })); this.once('gulp', u > .87, () => this.g.audio?.squelch?.(m.pos, 1, 3));
  }
  // ── Off the floor by the neck ──
  CHOKE_HANG(u, s, P, B, act) {
    this.at.d = .76;
    if (u < .16) { const p = u / .16; P.pitch = .14 * p; P.roll = Math.sin(s * 60) * .09; B.torsoPitch = .35; B.headPitch = .1; B.headRoll = Math.sin(s * 35) * .3; B.jawOpen = .3; B.armPitchL = -1.6 * Math.min(1, p * 1.7); B.armPitchR = -1.55 * p; B.armRollL = -.18; B.armRollR = .18; B.elbowPitchL = -.45; B.elbowPitchR = -.45; this.once('grab', p > .55, () => this.hit(.9, { wet: true })); }
    else if (u < .56) {
      const p = (u - .16) / .4, lift = Math.sin(p * Math.PI * .5) - Math.exp(-((p - .45) ** 2) / .006) * .16;                                                              // up, a slip, and up again
      P.x += Math.sin(s * 48) * .03; P.z += Math.cos(s * 44) * .03; P.y += lift * .55; P.yawAdd = Math.sin(s * 32) * .07; P.pitch = -.34 * lift + Math.sin(s * 40) * .05; P.roll = Math.sin(s * 24) * .13;
      B.torsoPitch = -.14 * lift; B.torsoY = 1.15 + lift * .14; B.headPitch = -.5 * lift; B.headRoll = Math.sin(s * 6) * .3 + p * .7; B.jawOpen = p < .3 ? .25 : .95; B.armPitchL = -2.1; B.armPitchR = -2.1 + Math.max(0, Math.sin(p * 9)) * .5; B.armRollL = .12; B.armRollR = -.12; B.elbowPitchL = -.35; B.elbowPitchR = -.35; B.torsoYaw = -.25 * p;
      this.once('blood', p > .12, () => this.mine && this._execOverlay.classList.add('blood-active')); this.once('slip', p > .45, () => this.snap(1));
    } else if (u < .66) { const p = (u - .56) / .1; this.once('neck', true, () => this.hit(1.7, { bone: true, cls: 'crack-active', dir: act.flip })); P.y += .55; P.roll = ease(p) * 1.42; P.pitch = -.34 + p * .68; B.torsoPitch = .25; B.headPitch = .2; B.headRoll = -.8; B.jawOpen = .95; B.armPitchL = -1.6; B.armPitchR = -2.2; B.armRollL = -.55; B.armRollR = .45; B.torsoYaw = .5 * p; }
    else { const p = Math.min(1, (u - .66) / .16), f = p * p; P.y = (this.g.eye + .55) * (1 - f) + .13 * f; P.pitch = .34 * (1 - f) + .22 * f; P.roll = 1.42 * (1 - f) + 1.28 * f; B.torsoPitch = .48; B.headPitch = .55; B.headRoll = .68; B.jawOpen = .38; B.armPitchL = -.45; B.armPitchR = -.45; B.elbowPitchL = -.3; B.elbowPitchR = -.3; this.at.d = .76 + clamp((u - .8) / .2, 0, 1) * .15; this.once('floor', p >= .92, () => this.hit(1.6, { cls: 'dropped-active' })); }
  }
  // ── Down, up, and down again ──
  SKULL_SLAM(u, s, P, B, act) {
    this.at.d = .8; const E = this.g.eye;
    if (u < .16) { const p = u / .16; B.torsoPitch = .4 - .5 * Math.sin(p * Math.PI) * .5; B.headPitch = .15; B.headRoll = -.5; B.jawOpen = .2 + p * .7; B.armPitchL = -1.55 * Math.min(1, p * 1.5); B.armPitchR = -1.55 * p; B.armRollL = .22; B.armRollR = -.22; B.elbowPitchL = -.75; B.elbowPitchR = -.75; P.y += .06 * p; }
    else if (u < .38) { const p = (u - .16) / .22, d = p < .55 ? (p / .55) ** 2 : 1 - (p - .55) / .45 * .72; P.y = E * (1 - d) + .18 * d; P.pitch = -d * .95; P.roll = d * .38; B.torsoPitch = .35 + d * .75; B.torsoY = 1.15 - d * .35; B.headPitch = .3; B.jawOpen = .88; B.armPitchL = -1.55 + d * .65; B.armPitchR = -1.45 + d * .5; B.torsoYaw = d * .3; this.once('one', p >= .52, () => this.hit(1.45, { cls: 'blood-active', dir: act.flip })); }
    else if (u < .64) { const p = (u - .38) / .26, d = p < .6 ? (p / .6) ** 3 : 1; P.y = E * .72 * (1 - d) + .12 * d; P.pitch = .15 * (1 - d) - .65 * d; P.roll = -d * 1.15; B.torsoPitch = .3 + d * .85; B.torsoY = 1.15 - d * .42; B.headPitch = .4; B.headRoll = .75; B.jawOpen = .98; B.armPitchL = -1.6 + d * .8; B.armPitchR = -1.8 + d; B.torsoYaw = -.35 * d; this.once('two', p >= .56, () => this.hit(1.75, { bone: true, cls: 'crack-active', dir: -act.flip })); }
    else { const p = (u - .64) / .36; P.y = .13; P.pitch = -.65 * (1 - p) + .24 * p; P.roll = -1.15 * (1 - p) - 1.34 * p; B.torsoPitch = 1.15 * (1 - p) + .28 * p; B.torsoY = .73 * (1 - p) + 1.15 * p; B.headPitch = .55; B.headRoll = -.65 - Math.max(0, p - .5) * .8; B.jawOpen = .45; B.armPitchL = -.5; B.armPitchR = -.5; this.once('rec', true, () => this.mine && this._execOverlay.classList.add('dropped-active')); this.once('cock', p > .52, () => this.snap(1)); }
  }
  // ── By the feet ──
  ANKLE_DRAG(u, s, P, B, act) {
    const E = this.g.eye, far = Math.min(2.1, act.room);
    if (u < .18) { const p = (u / .18) ** 2; P.y = E * (1 - p) + .16 * p; P.pitch = p * .38; P.roll = -p * .28; this.at.d = far; B.torsoPitch = .55; B.headPitch = .45; B.jawOpen = .2; B.armPitchL = -1.2; B.armPitchR = -1; this.once('fall', p >= .88, () => this.hit(1.5)); }
    else if (u < .62) {
      const p = (u - .18) / .44, q = p + Math.sin(p * Math.PI * 6) * .035, d = lerp(far, .68, clamp(q, 0, 1)); this.at.d = d;                                             // hand over hand: it comes in heaves
      P.y = .16 + Math.abs(Math.sin(s * 36)) * .035; P.pitch = .38 + p * .22 + Math.sin(s * 30) * .05; P.roll = -.28 + Math.cos(s * 28) * .11; P.yawAdd = Math.sin(s * 22) * .07;
      B.torsoPitch = .68 + Math.sin(p * Math.PI * 6) * .12; B.torsoY = 1.05; B.headPitch = .45; B.headRoll = Math.sin(s * 8) * .55; B.jawOpen = p > .12 ? .9 : .3; B.armPitchL = -1.45 + Math.sin(p * Math.PI * 6) * .45; B.armPitchR = -1.45 - Math.sin(p * Math.PI * 6) * .45; B.shift = Math.sin(p * Math.PI * 6) * .08;
      for (let i = 0; i < 3; i++) this.once('h' + i, p > .14 + i * .33, () => this.hit(.6 + i * .15, { wet: true, dir: i & 1 ? 1 : -1 }));
    } else if (u < .78) { this.at.d = .58; B.torsoPitch = 1.28; B.torsoY = .62; B.headPitch = .25; B.headRoll = -.45; B.jawOpen = 1; B.armPitchL = -1.65; B.armPitchR = -1.65; P.y = .15; P.pitch = .58; P.roll = Math.sin(s * 55) * .28; this.once('bite', true, () => this.hit(1.7, { bone: true, wet: true, cls: ['blood-active', 'crack-active'], dir: act.flip })); }
    else { const p = (u - .78) / .22; this.at.d = .62; B.torsoPitch = 1.28 - p * .8; B.torsoY = .62 + p * .4; B.headPitch = .3; B.headRoll = -.45 + p; B.jawOpen = .35; B.armPitchL = -1; B.armPitchR = -.6; P.y = .12; P.pitch = .6 * (1 - p) + .18 * p; P.roll = 1.36 * ease(p); this.once('rec', true, () => this.mine && this._execOverlay.classList.add('dropped-active')); }
  }
  // ── All four hands ──
  JAW_RIP(u, s, P, B, act) {
    this.at.d = .72;
    if (u < .58) {
      const p = u / .58, beat = s * 4.1 * act.pitch, k = Math.pow(Math.max(0, Math.sin(beat * Math.PI)), .5) * (Math.floor(beat) & 1 ? 1 : -1); P.pitch = .18 + Math.sin(s * 42) * .1; P.roll = Math.cos(s * 38) * .12 + k * .13;                 // blows with gaps between them, not a buzz
      B.torsoPitch = .32; B.headPitch = .15; B.headRoll = k * .5; B.jawOpen = p < .16 ? .35 : .95; B.torsoYaw = k * .45; B.armPitchL = -1.65 + k * .6; B.armPitchR = -1.65 - k * .6; B.armRollL = -.3 + k * .25; B.armRollR = .3 + k * .25; B.elbowPitchL = -.55; B.elbowPitchR = -.55;
      this.once('r1', p > .26, () => this.hit(1.1, { bone: true, cls: 'blood-active', dir: 1 })); this.once('r2', p > .47, () => this.hit(.8, { wet: true, dir: -1 })); this.once('r3', p > .7, () => this.hit(1.55, { bone: true, cls: 'crack-active', dir: 1 }));
    } else { const p = (u - .58) / .42, b = p < .45 ? (p / .45) ** 2 : 1 - Math.abs(Math.sin((p - .45) * Math.PI * 2.5)) * .18 * (1 - p); P.y = this.g.eye * (1 - b) + .13 * b; P.pitch = .22 * b; P.roll = 1.32 * b; B.torsoPitch = .45; B.headPitch = .52; B.headRoll = .72; B.jawOpen = .42; B.armPitchL = -.5; B.armPitchR = -.5; this.once('floor', p > .44, () => this.hit(1.6, { cls: 'dropped-active' })); }
  }

  // ==========================================================================
  // SOUNDS THAT ARE NOT ITS VOICE (gloo-voice.js has that; the scream here is for when that isn't ready)
  // ==========================================================================
  /** You hear your own death at full volume, even in a blackout. */
  _wake() { try { this._getAudioContext(); } catch { /* no audio */ } }
  _getAudioContext() {
    this.g?.audio?.init?.();
    const ctx = this.g?.audio?.ctx || this._fallbackCtx || new (window.AudioContext || window.webkitAudioContext)();
    this._fallbackCtx = ctx;
    if (ctx.state === 'suspended') ctx.resume();
    if (this.g?.audio?.master) {
      const t = ctx.currentTime;
      this.g.audio.master.gain.cancelScheduledValues(t);
      this.g.audio.master.gain.setValueAtTime(0.95, t);
    }
    this._ensureAudioBuffers(ctx);
    return ctx;
  }

  _ensureAudioBuffers(ctx) {
    if (!this._noiseBuf) {
      if (this.g?.audio?.noise) {
        this._noiseBuf = this.g.audio.noise;
      } else {
        const len = Math.floor(ctx.sampleRate * 0.5);
        this._noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
        const data = this._noiseBuf.getChannelData(0);
        for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
      }
    }
    if (!this._snapBuf) {
      const bufSize = Math.floor(ctx.sampleRate * 0.22);
      this._snapBuf = ctx.createBuffer(1, bufSize, ctx.sampleRate);
      const data = this._snapBuf.getChannelData(0);
      for (let i = 0; i < bufSize; i++) {
        data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (ctx.sampleRate * 0.04));
      }
    }
  }

  _getDistortionCurve() {
    if (this._distCurve) return this._distCurve;
    const n = 1024, curve = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const x = (i * 2) / n - 1;
      curve[i] = Math.tanh(x * 6.5);
    }
    return (this._distCurve = curve);
  }

  _playAbyssalScream(volume = 1.0, dur = 2.2) {
    try {
      const ctx = this._getAudioContext();
      const now = ctx.currentTime;

      if (this.g?.audio?.roar && this.g?.camera) {
        this.g.audio.roar(this.g.camera.position);
      }

      const out = ctx.createGain();
      out.gain.setValueAtTime(Math.min(1.0, volume * 0.95), now);
      out.gain.exponentialRampToValueAtTime(0.008, now + dur);
      out.connect(this.g?.audio?.vol || ctx.destination);

      const shaper = ctx.createWaveShaper();
      shaper.curve = this._getDistortionCurve();
      shaper.oversample = 'none';
      shaper.connect(out);

      const sub = ctx.createOscillator();
      const subG = ctx.createGain();
      sub.type = 'sine';
      sub.frequency.setValueAtTime(135, now);
      sub.frequency.exponentialRampToValueAtTime(21, now + Math.min(1.6, dur));
      subG.gain.setValueAtTime(1.1, now);
      subG.gain.exponentialRampToValueAtTime(0.01, now + dur);
      sub.connect(subG);
      subG.connect(out);
      sub.start(now);
      sub.stop(now + dur);

      const screamFreqs = [390, 820, 1780, 2950, 4100];
      for (let idx = 0; idx < screamFreqs.length; idx++) {
        const f = screamFreqs[idx];
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = idx % 2 === 0 ? 'sawtooth' : 'square';
        osc.frequency.setValueAtTime(f * 0.85, now);
        osc.frequency.linearRampToValueAtTime(f * 1.28, now + 0.12);
        osc.frequency.exponentialRampToValueAtTime(f * 0.42, now + dur * 0.92);

        const lfo = ctx.createOscillator();
        const lfoG = ctx.createGain();
        lfo.frequency.value = 26 + idx * 7;
        lfoG.gain.value = f * 0.09;
        lfo.connect(lfoG);
        lfoG.connect(osc.frequency);

        g.gain.setValueAtTime(0.24, now);
        g.gain.exponentialRampToValueAtTime(0.005, now + dur * 0.95);
        osc.connect(g);
        g.connect(shaper);

        osc.start(now);
        lfo.start(now);
        osc.stop(now + dur);
        lfo.stop(now + dur);
      }

      if (this._noiseBuf) {
        const noise = ctx.createBufferSource();
        noise.buffer = this._noiseBuf;
        noise.loop = true;
        const nDur = Math.min(1.4, dur);

        const bp = ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.setValueAtTime(2800, now);
        bp.frequency.exponentialRampToValueAtTime(750, now + nDur);
        bp.Q.value = 1.4;

        const nG = ctx.createGain();
        nG.gain.setValueAtTime(0.55, now);
        nG.gain.exponentialRampToValueAtTime(0.01, now + nDur);
        noise.connect(bp);
        bp.connect(nG);
        nG.connect(shaper);
        noise.start(now);
        noise.stop(now + nDur);
      }
    } catch (_) {}
  }

  _playBoneSnapSound(vol = 1) {
    try {
      const ctx = this._getAudioContext();
      if (!this._snapBuf) return;
      const now = ctx.currentTime;
      const src = ctx.createBufferSource();
      src.buffer = this._snapBuf;

      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = 1350;
      filter.Q.value = 1.8;

      const gain = ctx.createGain();
      gain.gain.value = vol; src.playbackRate.value = .8 + Math.random() * .5;
      src.connect(filter);
      filter.connect(gain);
      gain.connect(this.g?.audio?.vol || ctx.destination);
      src.start(now);
    } catch (_) {}
  }

  _playImpactThud(vol = 1.0) {
    try {
      const ctx = this._getAudioContext();
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(140, now);
      osc.frequency.exponentialRampToValueAtTime(20, now + 0.38);
      gain.gain.setValueAtTime(Math.min(1, 0.98 * vol), now);
      gain.gain.exponentialRampToValueAtTime(0.01, now + 0.4);
      osc.connect(gain);
      gain.connect(this.g?.audio?.vol || ctx.destination);
      osc.start(now);
      osc.stop(now + 0.42);
    } catch (_) {}
  }

  _createStyleAndOverlays() {
    if (typeof document === 'undefined') return;
    if (!document.getElementById('jumpscare-style')) {
      const style = document.createElement('style');
      style.id = 'jumpscare-style';
      style.textContent = `
        body.in-execution #start {
          opacity: 0 !important;
          pointer-events: none !important;
        }
        .exec-overlay {
          position: fixed;
          inset: 0;
          z-index: 999999;
          pointer-events: none;
          overflow: hidden;
          display: none;
        }
        .exec-overlay.active {
          display: block;
        }
        .exec-strobe {
          position: absolute;
          inset: 0;
          background: radial-gradient(circle, rgba(255,40,10,0.28) 0%, rgba(0,0,0,0.85) 100%);
          opacity: 0;
        }
        .exec-overlay.struck .exec-strobe { animation: exec-flicker 0.11s steps(2) 3 forwards; }
        .exec-black { position: absolute; inset: 0; background: #000; opacity: 0; }
        .exec-overlay.dark .exec-black, .exec-overlay.over .exec-black { opacity: 1; }
        .exec-overlay.swallowed .exec-black { opacity: .9; transition: opacity .5s ease-in; }
        @keyframes exec-flicker {
          0% { opacity: 0.9; }
          50% { opacity: 0.1; }
          100% { opacity: 0; }
        }
        /* asked for less flicker: it still gets you, the light just doesn't strobe */
        body.reduced .exec-strobe, body.reduced .exec-overlay.crack-active .exec-cracks, body.reduced .exec-rec { animation: none !important; }
        .exec-blood {
          position: absolute;
          inset: 0;
          opacity: 0;
          background: radial-gradient(circle at 50% 45%, rgba(90,0,0,0) 0%, rgba(110,5,5,0.3) 62%, rgba(30,0,0,0.86) 100%);
          transition: opacity 0.15s ease-out;
        }
        .exec-overlay.blood-active .exec-blood {
          opacity: 1;
        }
        .exec-cracks {
          position: absolute;
          inset: 0;
          opacity: 0;
          background-image:
            linear-gradient(38deg, transparent 48.5%, rgba(255,255,255,0.65) 49%, rgba(0,0,0,0.8) 49.6%, transparent 50.2%),
            linear-gradient(-52deg, transparent 46%, rgba(255,255,255,0.5) 46.5%, transparent 47.2%),
            linear-gradient(115deg, transparent 54%, rgba(255,255,255,0.45) 54.4%, transparent 55%);
        }
        .exec-overlay.crack-active .exec-cracks {
          opacity: 0.1; animation: exec-crack .7s ease-out;
        }
        @keyframes exec-crack { 0% { opacity: .75; } 100% { opacity: .1; } }
        .exec-rec {
          position: absolute;
          left: 24px;
          bottom: 28px;
          font-family: var(--mono, monospace);
          font-size: 13px;
          font-weight: 700;
          letter-spacing: 0.18em;
          color: #e8573a;
          text-shadow: 0 2px 8px #000;
          opacity: 0;
        }
        .exec-overlay.dropped-active .exec-rec {
          opacity: 1;
          animation: blink 0.35s steps(1) infinite;
        }
      `;
      document.head.appendChild(style);
    }

    this._execOverlay = document.createElement('div');
    this._execOverlay.className = 'exec-overlay';
    this._execOverlay.innerHTML = `
      <div class="exec-strobe"></div>
      <div class="exec-blood"></div>
      <div class="exec-cracks"></div>
      <div class="exec-black"></div>
      <div class="exec-rec">● REC</div>
    `;
    document.body.appendChild(this._execOverlay);
  }
}
