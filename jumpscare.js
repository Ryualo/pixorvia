// ═══════════════════════════════════════════════════════════════════════════════
// What happens when it actually gets you.
//
// The host plans a death (kill-plan.js): which of the five it is, how it goes about it, how long
// it makes you wait, how it ends, and at what uneven pace. That plan is a few numbers, sent to
// everybody, and every player's game performs it from them (perform): the victim from inside, with
// the camera, and anybody watching from where they stand. Nothing in a performance is decided locally.
//
//   kill-plan.js   the decision            kill-sound.js   what you hear of it
//   kill-lens.js   the glass in front      aftermath.js    what it is like when you come round
//
// The body does all of it itself (gloo.js, strike): these are only instructions, and its legs, its
// spare hands and everything loose on it find their own way of following them.
// ═══════════════════════════════════════════════════════════════════════════════
import * as THREE from 'three';
import { KILLS, LEADS, LENGTH, TAIL, plan, length, clock, clamp, lerp, dice } from './kill-plan.js';
import { KillSound } from './kill-sound.js';
import { Lens } from './kill-lens.js';
import { Aftermath } from './aftermath.js';
export { KILLS, LEADS };

const ease = t => t * t * (3 - 2 * t), into = (t, a, b) => clamp((t - a) / (b - a), 0, 1), soft = (t, a, b) => ease(into(t, a, b)), turn = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a));
/** A value over the length of something: time, value, time, value, …, eased from each to the next. Put two times close together and it snaps. */
const K = (t, ...k) => { if (t <= k[0]) return k[1]; for (let i = 2; i < k.length; i += 2) if (t <= k[i]) return lerp(k[i - 1], k[i + 1], ease((t - k[i - 2]) / Math.max(1e-6, k[i] - k[i - 2]))); return k[k.length - 1]; };
const CRY = { ENGULF: 'engulf', CHOKE_HANG: 'choke', SKULL_SLAM: 'slam', ANKLE_DRAG: 'haul', JAW_RIP: 'rip' }, LAST = { ENGULF: 'engulf', CHOKE_HANG: 'scream', SKULL_SLAM: 'roar', ANKLE_DRAG: 'scream', JAW_RIP: 'all' };
const LOUD = new Set(['engulf', 'choke', 'slam', 'haul', 'rip', 'scream', 'roar', 'all', 'shriek']);

export class JumpscareSystem {
  constructor(game) {
    this.g = game; this.active = false; this.mine = false; this.duration = 3800; this.act = null; this.past = [];
    this._raf = 0; this._camOverride = null; this._savedCam = null; this._euler = new THREE.Euler(0, 0, 0, 'YXZ'); this._camDir = new THREE.Vector3(); this._headV = new THREE.Vector3(); this._look = new THREE.Vector3(); this._unhead = new THREE.Matrix4(); this._right = new THREE.Vector3(); this._up = new THREE.Vector3(); this._fwd = new THREE.Vector3();
    this.P = {}; this.B = {}; this.at = {}; this.kick = { p: 0, y: 0, r: 0, z: 0, t: 9 }; this.done = new Set(); this.reel = 0;
    this.screen = { hit: 0, grip: 0, drain: 0, turn: 0 };                                   // what it is doing to the picture: read by game.js, every frame, for postfx.js
    this.hold = {}; for (const id of ['big', 'top', 'mid', 'low']) this.hold[id] = { at: new THREE.Vector3(), D: new THREE.Vector3(), N: new THREE.Vector3(), w: 0, curl: .2 };
    this.lens = new Lens(); this.sound = new KillSound(game); this.sound.volume(game.settings?.get?.('scare') ?? 1); this.after = new Aftermath(game, this); this._hookGameSystems();
  }

  _hookGameSystems() {
    const g = this.g; if (!g || g._realMonsterKillHooked) return; g._realMonsterKillHooked = true;
    // 1. The camera belongs to it for as long as it has you
    if (g.player && !g.player._jumpscareHooked) {
      g.player._jumpscareHooked = true; const before = g.player.update.bind(g.player);
      g.player.update = dt => { if (this.mine) g.player.moving = false; else before(dt); if (this._camOverride && g.camera) this._applyCameraPose(g.camera, this._camOverride); };
    }
    // 2. Lit from just under the lens: enough to see every detail, not enough to hide any. When something lands, the torch feels it too
    if (g.flash && !g.flash._jumpscareHooked) {
      g.flash._jumpscareHooked = true; const before = g.flash.update.bind(g.flash);
      g.flash.update = dt => { before(dt); if (this.mine) { const k = (this._dim ?? 1) * this.lamp(), red = this._red || 0, f = g.flash.fill, far = clamp((this.v?.far ?? .6) + .4, .8, 2.6); f.color.setHex(0xffb288).lerp(RED, red); f.distance = 8; f.decay = 1; f.position.set(.14, -.26, .32); f.intensity = 1.35 * far * k + red * 2.2; g.flash.spot.intensity *= .5 * k; g.flash.spot.rotation.x += this.kick.t < .5 ? this.kick.p * 2 * Math.exp(-this.kick.t * 6) : 0; } };
    }
    // 3. A new life starts with your own neck, and not all at once
    if (g.respawn) { const before = g.respawn.bind(g); g.respawn = seed => { const was = this.last; this.stop(); before(seed); this.last = null; if (was) this.after.begin(was); }; }
    // 4. Dying
    g.killPlayer = (act, late = 0) => {
      if (g.dead) return; try { window.speechSynthesis?.cancel(); } catch { /* no voice installed */ }
      g.dead = true; this.stop(); this.after.end(); const id = g.mp?.peer?.id || 'local', start = document.getElementById('start');
      try { g.player.controls.unlock(); } catch { /* was not locked */ } start?.classList.add('hidden');
      if (g.mp?.coop) { g.mp.die(); g.onPlayerDeath(id, act); } act ||= this.plan(id, g.monster); this.last = { x: act.x, z: act.z, act };
      this.perform(act, { mine: true, late, onComplete: () => { this._forceResetCamera(); if (!g.dead) return; if (g.mp?.coop) { g.mp.spectate(); this.after.begin({ ...this.last, watching: true }); this.last = null; } else g.respawn(); } });
    };
  }
  /** What a blow does to the torch: out for a moment, then not quite steady. Asked for less flicker, it only dips. */
  lamp() { const t = this.kick.t, k = this.kick.lamp || 0; if (!k || t > .4) return 1; return this.calm ? 1 - .35 * k * Math.exp(-t * 7) : t < .055 ? 1 - .92 * k : 1 - .45 * k * Math.exp(-(t - .055) * 9); }
  get calm() { return !!this.g?.settings?.reduced; }
  /** How much it may shake you: the same setting as the ship's own motion. */
  get shake() { return .22 + .78 * clamp(this.g?.motion ?? 1, 0, 1); }

  _restoreFlashlightFill() { const f = this.g?.flash; if (f?.fill) { f.fill.color.setHex(0xffe8bd); f.fill.distance = 3; f.fill.decay = 2; f.fill.position.set(0, 0, 0); f.fill.intensity = f.on ? .5 : 0; } }
  _applyCameraPose(cam, pose) {
    if (!cam || !pose) return; if (pose.x !== undefined) cam.position.x = pose.x; if (pose.y !== undefined) cam.position.y = pose.y; if (pose.z !== undefined) cam.position.z = pose.z;
    cam.rotation.order = 'YXZ'; cam.rotation.set(pose.pitch ?? cam.rotation.x, pose.yaw ?? cam.rotation.y, pose.roll ?? 0, 'YXZ'); cam.quaternion.setFromEuler(cam.rotation); if (pose.view) this._view(pose.view);
  }
  _view(v) { const c = this.g.camera; if (Math.abs(c.fov - v) > .01) { c.fov = v; c.updateProjectionMatrix(); } }
  /** The view exactly as it was before it was taken away: level, upright, at eye height, as wide as it was. */
  _forceResetCamera() {
    cancelAnimationFrame(this._raf); this._raf = 0; this._camOverride = null; this._restoreFlashlightFill(); this.lens.end(); document.body.classList.remove('in-execution'); Object.assign(this.screen, { hit: 0, grip: 0, turn: 0 }); this.kick.t = 9; this._dim = 1; this._red = 0;
    const cam = this.g?.camera, s = this._savedCam; if (!cam || !s) return; this._euler.setFromQuaternion(cam.quaternion, 'YXZ');
    cam.rotation.order = 'YXZ'; cam.rotation.set(clamp(s.pitch, -Math.PI / 2.2, Math.PI / 2.2), s.yaw, 0, 'YXZ'); cam.quaternion.setFromEuler(cam.rotation); cam.position.y = this.g.eye; if (s.x !== undefined) { cam.position.x = s.x; cam.position.z = s.z; } this._view(s.view); this._savedCam = null;
  }

  // ══════════════════════════════════════════════════════════════════════════════
  // PLANNING IT (the host, once)
  // ══════════════════════════════════════════════════════════════════════════════
  /** How far it is clear that way, for something as wide as this. */
  _room(x, z, dx, dz) { const w = this.g.world; let d = .55; for (; d < 4.4; d += .2) if (w.collides(x + dx * d, z + dz * d, .36)) break; return d - .2; }
  /** want: { type, lead, way } to insist on any of them. */
  plan(id, monster, want = {}) {
    const g = this.g, m = monster || g.monster, here = !id || id === 'local' || id === g.mp?.peer?.id, r = here ? null : g.mp?.remotes?.get(id), p = r?.pos || g.camera.position, x = p.x, z = p.z;
    let fx, fz; if (here || !r) { g.camera.getWorldDirection(this._camDir); fx = this._camDir.x; fz = this._camDir.z; } else { fx = -Math.sin(r.yaw || 0); fz = -Math.cos(r.yaw || 0); } const fl = Math.hypot(fx, fz) || 1;
    // Where to stand: the open side nearest to where it already is
    const mx = (m?.pos.x ?? x) - x, mz = (m?.pos.z ?? z) - z, ml = Math.hypot(mx, mz), from = ml > .3 ? Math.atan2(mx, mz) : Math.atan2(fx, fz);
    let yaw = from, room = 0, best = -1e9; for (let i = 0; i < 16; i++) { const a = from + (i & 1 ? 1 : -1) * ((i + 1) >> 1) * Math.PI / 8, d = this._room(x, z, Math.sin(a), Math.cos(a)), v = Math.min(d, 1.5) * 4 + Math.min(d, 3) * .4 - Math.abs(turn(from, a)) * .55; if (v > best) { best = v; yaw = a; room = d; } }
    const f = m?.form || {}, now = { style: f.ceil > .3 ? 'ceiling' : f.crawl > .4 ? 'crawl' : m?.mode === 'CHASE' ? m.chaseStyle : '', dark: g.dark, water: g.water || 0, human: f.human > .3, away: ml > .3 ? clamp(.5 - (mx * fx + mz * fz) / ml / fl * .5, 0, 1) : .3, party: !!g.mp?.coop && [...g.mp.remotes.values()].some(q => q !== r && q.alive && Math.hypot(q.pos.x - x, q.pos.z - z) < 9) };
    const act = plan({ x, z, yaw, room, high: g.world?.ceilAt?.(x, z) || 0, self: m?.mind?.self, volatile: m?.mind?.volatile, who: m?.mind?.persona, now, past: this.past }, want); this._lastKill = act.type; return act;
  }
  length(act) { return length(act); }

  // ══════════════════════════════════════════════════════════════════════════════
  // PERFORMING IT (everybody)
  // ══════════════════════════════════════════════════════════════════════════════
  /** For trying one out: trigger({ type, lead, way, onComplete }). */
  trigger(o = {}) { if (this.active) return; this.perform(this.plan('local', this.g.monster, o), { mine: true, onComplete: o.onComplete || (() => { this.sound.world(1, .4); if (o.isTest) this.g.monster.reset(); }) }); }
  stop() { if (this.active) { this.active = this.mine = false; const m = this.g.monster; m.occupied = 0; if (this.body) this.body.dying = null; this.body = null; this._letGo(); } this.sound.stop(); this._forceResetCamera(); }
  /** The body back the way the rest of the game expects to find it. */
  _letGo() { const m = this.g.monster; m.rig.sunk = false; m.clearForm(); m.U.uShudder.value = 0; m.U.uFace?.value.set(0, 0, 0, 0); m.rig.jawBend = [0, 0, 0]; for (const id in this.hold) this.hold[id].w = 0; }

  /** who: the RemotePlayer it is happening to, if it isn't you. late: seconds of it that you have already missed. */
  perform(act, { mine = false, who = null, late = 0, onComplete = null } = {}) {
    if (this.mine && !mine) return;                                    // yours comes first: cut short, it would never let go of you
    if (!act || !LENGTH[act.type]) return onComplete?.(); this.stop(); const g = this.g, cam = g.camera, m = g.monster; if (!cam || !m) return onComplete?.();
    this.active = true; this.mine = mine; this.act = act; this.duration = length(act) * 1000; this._dim = 1; this._red = 0; this.done.clear(); this.kick.t = 9; this.body = this.gone = who; if (who) who.dying = { x: act.x, y: g.eye, z: act.z, yaw: who.yaw || 0, pitch: 0, roll: 0 };
    m.active = true; m.group.visible = true; m.occupied = length(act) + .1; m.endTactic?.(); m.clearForm(); m.hidden = false; m.body.visible = true; m.freeze = 0; m.speed = 0; if (m.path) m.path.length = 0;
    m.eyeMat.opacity = .45; for (const e of m.eyes) { e.visible = true; e.scale.setScalar(.05); }
    this._euler.setFromQuaternion(cam.quaternion, 'YXZ'); this.cam0 = { x: cam.position.x, y: cam.position.y, z: cam.position.z, yaw: this._euler.y, pitch: this._euler.x, view: cam.fov };
    if (mine) { document.body.classList.add('in-execution'); this._savedCam = { yaw: this._euler.y, pitch: this._euler.x, view: cam.fov, x: cam.position.x, z: cam.position.z }; this.lens.begin(act.seed); g.voice?.hush(.15); g.audio?.init?.(); this.sound.volume(g.settings?.get?.('scare') ?? 1); this.sound.begin(); }
    const r = dice(act.seed), start = mine ? this._euler.y : who?.yaw ?? act.yaw + Math.PI; this.v = { r, f: Array.from({ length: 12 }, () => .75 + r() * .6), o: Array.from({ length: 12 }, () => r() * 6.28), dx: Math.sin(act.yaw), dz: Math.cos(act.yaw), look: act.yaw + Math.PI, face: act.yaw + Math.PI, yaw: start, last: performance.now(), began: performance.now() - late * 1000, jaw: 0, said: 0, held: 0, shove: 0, stage: 0 };
    const tick = now => { if (!this.active || this.act !== act) return; if (this._frame(now)) this._raf = requestAnimationFrame(tick); else { const done = onComplete; this._end(); done?.(); } }; this._raf = requestAnimationFrame(tick);
  }
  _end() {
    const m = this.g.monster, a = this.act, w = this.g.world, far = this.at.d || 1; this.active = this.mine = false; m.occupied = 0; if (this.body) this.body.dying = null; this.body = null; const who = this.gone; this.gone = null; this._forceResetCamera(); this._letGo(); if (this.g.mp?.coop) { this.after.mark(a.x + this.v.dx * (this.at.slide || 0), a.z + this.v.dz * (this.at.slide || 0)); who?.drop?.(a.x + this.v.dx * (this.at.slide || 0), a.z + this.v.dz * (this.at.slide || 0), a.seed); }
    if (m.authority?.() !== false) { let d = clamp(far, .4, Math.max(.4, a.room)); while (d > 0 && w.collides(a.x + this.v.dx * d, a.z + this.v.dz * d, .3)) d -= .1; m.pos.set(a.x + this.v.dx * d, 0, a.z + this.v.dz * d); m.group.position.copy(m.pos); }
  }
  once(k, when, fn) { if (when && !this.done.has(k)) { this.done.add(k); fn(); } }
  /** How close you are to it, for things that are felt as well as heard. */
  _felt() { if (this.mine) return 1; const g = this.g, c = g.camera.position, d = Math.hypot(c.x - this.act.x, c.z - this.act.z); return this.body && g.mp?.spectating && g.mp.follow === this.body ? .8 : g.dead ? 0 : clamp(1 - d / 9, 0, 1) * .3; }
  /** Something lands: heard, felt, seen, all in the same frame. deck: it was the floor. */
  hit(k, { bone = false, wet = false, deck = false, blood = 0, crack = 0, dir = 1 } = {}) {
    const g = this.g, m = g.monster, q = this.kick, s = this.shake, felt = this._felt(); this.screen.hit = Math.max(this.screen.hit, Math.min(1, k * .6) * felt * (this.calm ? .45 : 1));
    if (this.mine) {
      this.sound.hit(k, { bone, wet, deck }); q.t = 0; q.p = -.1 * k * s; q.y = .06 * k * dir * s; q.r = .11 * k * dir * s; q.z = 11 * k * s; { const n = this.v.last, ok = n - (this.v.dip ?? -1e4) > 420; q.lamp = ok ? clamp(k * .75, 0, 1) : 0; if (ok) this.v.dip = n; }                  // never more than two or three of those a second, whoever is watching
      if (blood) this.lens.splash(blood, dir); if (crack) this.lens.crack(crack);
    } else { g.audio?.thud?.(m.pos, false); if (bone) g.audio?.pop?.(m.pos); if (wet) g.audio?.squelch?.(m.pos, 6, 2.2 * k); }
  }
  /** A small hard sound for a small sudden movement. */
  snap(hard = 1) { const a = this.g.audio, m = this.g.monster, q = this.kick; if (this.mine) { this.sound.bone(.3 * hard); if (q.t > .3) { q.t = 0; q.p = .012 * hard; q.y = 0; q.r = .02 * hard; q.z = 0; q.lamp = 0; } } else if (hard > .8) a?.pop?.(m.pos); }
  cry(name, gain = 1, rate = 1) {
    const g = this.g, a = this.act, m = g.monster, i = a.take + this.v.said++, r = a.pitch * rate; if (this.mine) { if (!this.sound.cry(name, i, r, gain, LOUD.has(name)) && LOUD.has(name)) this.sound.howl(gain); return; }
    if (!g.voice?.play({ v: name, i, r, a: name === CRY[a.type] || name === LAST[a.type] ? gain : gain * .8, x: m.pos.x, z: m.pos.z, f: 1 }, m.dist?.() ?? 9) && name === CRY[a.type]) g.audio?.roar?.(m.pos);
  }

  /** One of its hands takes hold of something near your face. right, up, on: metres from your eye. way: where the fingers go, and which way the palm faces, the same way round. */
  grab(id, w, right, up, on, D, N, curl = .25) {
    const H = this.hold[id], P = this.P, R = this._right, U = this._up, F = this._fwd, v = (o, a, b, c) => o.set(0, 0, 0).addScaledVector(R, a).addScaledVector(U, b).addScaledVector(F, c); H.w = clamp(w, 0, 1); if (!H.w) return;
    v(H.at, right, up, on); H.at.x += P.x; H.at.y += P.y; H.at.z += P.z; v(H.D, ...D).normalize(); v(H.N, ...N).normalize(); H.curl = curl;
  }
  /** Both sides of your head, fingers going round the back of it. */
  clasp(w, tight = 0) { this.grab('big', w, -.34 + tight * .05, -.14, .35, [.06, .25, -1], [1, 0, -.12], -.12 + tight * .16); this.grab('top', w, .32 - tight * .05, -.06, .34, [-.06, .3, -1], [-1, 0, -.12], -.1 + tight * .16); }

  /** Whatever the body is doing, the face stays in shot: `w` of the way to centred, never nearer than `gap`. mouth: 0..1, look down its throat instead of into its eyes. */
  _frameFace(pose, rig, group, w, gap, mouth, dt) {
    const v = this.v; if (w <= .001) { v.shove *= Math.exp(-dt * 6); return; }
    const h = this._headV, read = () => { group.updateMatrixWorld(true); rig.headBone.localToWorld(h.set(0, lerp(.105, .0, mouth), .11)); h.set(h.x - pose.x, h.y - pose.y, h.z - pose.z); }; read();
    // Back it off along the way it is standing, so a head leaning past the lens comes back in front of it
    const ax = v.dx, az = v.dz, along = h.x * ax + h.z * az, side = h.x * az - h.z * ax; let need = clamp(v.shove + Math.sqrt(Math.max(.02, gap * gap - side * side - h.y * h.y)) - along, -.75 * this.at.pull, clamp(this.act.room + .4 - this.at.d - (this.at.slide || 0), .25, .95)) - v.shove; if (need < 0) need *= Math.min(1, dt * 9); v.shove += need; group.position.x += ax * need; group.position.z += az * need; read();
    const l = Math.hypot(h.x, h.z) || 1; pose.yaw += turn(pose.yaw, Math.atan2(-h.x, -h.z)) * w; pose.pitch += (Math.atan2(h.y - .05 * (1 - mouth), l) - pose.pitch) * w;
  }
  _pose(rig, o, dt) { rig.rig.strike(dt, { torsoPitch: .25, torsoRoll: 0, torsoYaw: 0, torsoY: 1.15, shift: 0, neck: 0, headPitch: 0, headYaw: 0, headRoll: 0, jawOpen: .65, maw: clamp((o.jawOpen ?? .65) * 1.1, .15, 1), armPitchL: -1.2, armPitchR: -1.2, armRollL: -.25, armRollR: .25, elbowPitchL: -.65, elbowPitchR: -.65, mid: 0, low: 0, gripClose: (o.armPitchL ?? -1.2) < -1.3 ? .55 : -.25, hands: this.hold, ...o }); }

  _frame(now) {
    const g = this.g, m = g.monster, act = this.act, v = this.v, P = this.P, B = this.B, A = this.at, S = this.screen, dt = clamp((now - v.last) * .001, .001, .05); v.last = now; const t = Math.max(0, (now - v.began) * .001), total = length(act), over = t > total - TAIL; m.occupied = Math.max(m.occupied, .2);
    const lead = t < act.wait, u = lead ? 0 : clock(act, t - act.wait), s = t; for (const k in B) delete B[k]; for (const id in this.hold) this.hold[id].w = 0; const settle = ease(Math.min(1, t / .16)), c0 = this.mine ? this.cam0 : { x: act.x, y: g.eye, z: act.z, view: 76 };
    P.x = lerp(c0.x, act.x, settle); P.y = lerp(c0.y, g.eye, settle); P.z = lerp(c0.z, act.z, settle); P.pitch = 0; P.roll = 0; P.yawAdd = 0; P.view = c0.view; A.d = 1; A.y = 0; A.f = 0; A.gap = .54; A.mouth = 0; A.slide = 0; A.still = 0; A.hitch = 0; A.wild = 1; A.spin = 0; A.stoop = 1; A.low = null; A.pull = 0; A.grip = 0; A.turn = 0; this._red = 0; m.rig.sunk = false;
    m.t += dt; m.U.uWarp.value = 1.5; m.U.uShudder.value = act.type === 'ENGULF' ? .12 : lead ? .04 : .34; this._dim = 1;
    const F = this._fwd.set(-Math.sin(v.yaw), 0, -Math.cos(v.yaw)); this._right.set(-F.z, 0, F.x); this._up.set(0, 1, 0);
    let swing = lead ? 5 : 24; if (lead) swing = this._lead(act, t / act.wait, t, P, B, dt) ?? swing; else { this.once('go', true, () => this._go(act)); this[act.type](u, s, P, B, act); }
    v.yaw += turn(v.yaw, v.look) * Math.min(1, dt * swing); P.yaw = v.yaw + P.yawAdd; P.x += v.dx * A.slide; P.z += v.dz * A.slide;

    // Nothing about it is symmetrical, and no two parts of it agree on the time
    const w = (lead ? .3 : 1) * (1 - A.still) * A.wild, n = (i, f) => Math.sin(s * f * v.f[i] + v.o[i]) * .6 + Math.sin(s * f * 1.73 * v.f[i + 1] + v.o[i + 1]) * .4;
    B.armPitchL = (B.armPitchL ?? -1.2) + n(0, 9) * .16 * w; B.armPitchR = (B.armPitchR ?? -1.2) + n(2, 13) * .24 * w; B.armRollR = (B.armRollR ?? .25) + n(4, 7) * .14 * w; B.elbowPitchR = (B.elbowPitchR ?? -.65) + n(5, 15) * .3 * w; B.mid = (B.mid ?? 0) + n(6, 11) * .5 * w; B.low = (B.low ?? 0) + n(8, 17) * .55 * w - .1;
    B.torsoYaw = (B.torsoYaw ?? 0) + n(3, 5) * .3 * act.twist * w; B.torsoRoll = (B.torsoRoll ?? 0) + n(7, 4) * .16 * act.twist * w; B.shift = (B.shift ?? 0) + n(9, 6) * .05 * w; B.headYaw = (B.headYaw ?? 0) + n(1, 8) * .22 * w; B.headYaw += v.aim || 0; B.headRoll = (B.headRoll ?? 0) * act.flip; B.neck = (B.neck ?? 0) + .25 * w;
    // Its head goes over the wrong way in jerks: each is heard
    if (!lead && w > .4) { const step = s * 2.3 * v.f[10] + v.o[10] | 0; if (step !== v.step) { v.step = step; v.jerk = (v.r() * 2 - 1) * .7 * act.twist; if (Math.abs(v.jerk) > .3) this.snap(Math.abs(v.jerk)); } } v.jerkNow = lerp(v.jerkNow || 0, lead || w < .4 ? 0 : v.jerk || 0, Math.min(1, dt * 30)); B.headRoll += v.jerkNow;
    // The mouth: opening it is what makes the noise, and the noise is what keeps it open. It isn't hinged like yours, and it is not in the middle
    const loud = g.voice?.level || 0, open = B.jawOpen ?? .3, up = open > .55 && v.jaw <= .55; if (!lead && up) { if (!this.done.has('cry')) this.once('cry', true, () => this.cry(CRY[act.type], 1)); else if (u > .7) this.once('last', true, () => { this.sound.open(); this.cry(LAST[act.type], 1.2, .94); }); } v.jaw = open;
    const wide = clamp((open - .55) / .8, 0, 1.2); B.jawOpen = lead || A.still > .5 ? open : Math.max(open * (.66 + .34 * loud), loud * .9 * (open > .3 ? 1 : .4)) + Math.max(0, n(10, 23)) * .1 * w;
    const J = B.jaw || (B.jaw = [n(1, 3.1) * .1 * w + act.flip * wide * .13, n(4, 2.3) * .12 * w - act.flip * wide * .2, wide * .6]), Q = B.face || [wide * .7, act.flip * (wide * .4 + n(2, 1.7) * .25 * w), wide * .35, lead ? .15 : .35 + loud * .5]; B.face = Q.map((q, i) => q * (i ? 1 : .8 + .35 * loud)); J[2] = Math.min(1.3, J[2]);

    // It is a head and a half taller than you, and bends down to put its face in yours
    const f = A.f; v.stoop = clamp((v.stoop || 0) + (f > .1 && A.stoop ? ((v.high ?? .8) - .16) * 7 : -2.5) * dt, 0, 1); v.low = clamp((v.low || 0) + (A.low === null ? -2 : clamp(((v.high ?? .6) - A.low) * 9, -3.5, 3.5)) * dt, 0, 1); B.torsoPitch = (B.torsoPitch ?? .25) + v.stoop * 1.5 + v.low * .95; B.torsoY = (B.torsoY ?? 1.15) - v.stoop * .34 - v.low * .3; B.headPitch = (B.headPitch ?? 0) - v.stoop * .3 - v.low * .4 + (v.nod || 0); B.armPitchL -= v.stoop * .75; B.armPitchR -= v.stoop * .6;
    // Now and then all of it stops, and is somewhere else a moment later. Nothing else in the world does this
    v.held += dt; const step = A.hitch ? .105 : 0; if (v.held >= step) {
      m.pos.set(act.x + v.dx * (A.d + A.slide), 0, act.z + v.dz * (A.d + A.slide)); m.group.position.set(m.pos.x + v.dx * v.shove, A.y, m.pos.z + v.dz * v.shove); m.group.rotation.y = v.face + A.spin;
      let left = v.held; v.held = 0; for (let i = 0; i < 3 && left > .001; i++) { const h = Math.min(left, .045); this._pose(m, B, h); left -= h; }
    }
    m.rig.updateEyes(dt, this._headV.set(P.x, P.y, P.z), { alert: A.still > .5 ? 1 : lead ? .5 : .8, glow: lead ? .04 : .07, wide: lead ? .3 : .6 + wide * .8, dart: A.still > .5 || B.human ? 0 : lead ? .1 : .3 });
    this._frameFace(P, m.rig, m.group, f * (this.v.stage === 'cut' ? 1 : .92), A.gap, A.mouth, dt); { const h = m.rig.headWorld(this._headV); v.high = h.y - P.y; v.far = lerp(v.far ?? .8, h.distanceTo(P), Math.min(1, dt * 14)); }
    { const h = this._headV, dx = P.x - h.x, dy = P.y - h.y, dz = P.z - h.z, e = m.headBone.matrixWorld.elements, q = this._look.set(P.x, P.y, P.z).applyMatrix4(this._unhead.copy(m.headBone.matrixWorld).invert()), up = Math.atan2(q.y - .06, q.z) * Math.max(0, Math.cos(B.headRoll)); v.nod = clamp((v.nod || 0) + (f > .1 || B.crawl > .3 ? clamp(-up, -1.2, 1.2) * 11 : -(v.nod || 0) * 3) * dt, -2.5, .9); const fx = Math.atan2(e[8], e[10]), wy = Math.hypot(e[8], e[10]) > .25 && f > .1 && !B.human ? turn(fx, Math.atan2(dx, dz)) : 0; v.aim = clamp((v.aim || 0) + (wy ? wy * 8 : -(v.aim || 0) * 3) * dt, -.95, .95); }                  // and keeps its eyes on yours
    P.roll *= act.flip;

    // The very end: whatever it is doing, it stops, and so do you
    this.once('black', over, () => { this.hit(1.9, { bone: true, wet: true, dir: act.flip }); if (this.mine) { this.lens.set('over'); setTimeout(() => { if (this.act === act) { this.sound.cut(); } }, 110); } });
    if (over) { S.hit = S.grip = S.turn = 0; } else { S.hit *= Math.exp(-dt * 6.5); if (S.hit < .004) S.hit = 0; const felt = this._felt(); S.grip += (A.grip * felt - S.grip) * Math.min(1, dt * 7); S.turn += (A.turn * act.flip * felt * this.shake - S.turn) * Math.min(1, dt * 9); }
    const k = this.kick; k.t += dt; if (k.t < .6) { const q = Math.exp(-k.t * 8) * Math.cos(k.t * 34); P.pitch += k.p * q; P.yaw += k.y * q; P.roll += k.r * q; P.view += (k.z || 0) * Math.exp(-k.t * 7) * (1 - k.t / .6); }
    if (this.mine) { this._camOverride = P; this._applyCameraPose(g.camera, P); g.flash?.update(dt); if (!g.dark) g.lighting?.update?.(dt, g.camera.position, m); } else if (this.body?.dying) Object.assign(this.body.dying, { x: P.x, y: P.y, z: P.z, yaw: P.yaw, pitch: P.pitch, roll: P.roll });
    if (g.dead && !g.mp?.spectating) g.voice?.update(); return t < total;
  }
  /** The waiting is over. */
  _go(act) { const m = this.g.monster; if (act.lead === 'leap') m.U.uMelt.value = m.form.melt = 0; if (act.lead !== 'sudden' || this.mine) { if (this.mine) { this.sound.open(); this.sound.rush(1); this.sound.world(.3, .02); if (act.lead !== 'sudden') this.hit(.55); else this.hit(1); } else this.g.audio?.whoosh?.(m.pos); } this.lens.set?.('dark', false); }
  /** Shaking hard: a little of the camera, at two speeds that don't agree. */
  rattle(P, s, k, f = 41) { k *= this.shake; P.x += Math.sin(s * f) * .022 * k; P.z += Math.cos(s * f * .91) * .022 * k; P.pitch += Math.sin(s * f * .83 + 1) * .04 * k; P.yawAdd += Math.sin(s * f * .71) * .05 * k; P.roll += Math.sin(s * f * .53 + 2) * .07 * k; }

  // ══════════════════════════════════════════════════════════════════════════════
  // BEFORE IT
  // ══════════════════════════════════════════════════════════════════════════════
  /** v: 0..1. Returns how quickly you are turned to it. */
  _lead(act, v, t, P, B, dt) {
    const g = this.g, m = g.monster, A = this.at, far = Math.min(act.room, 2.8), left = act.wait - t, X = this.mine && this.sound; B.jawOpen = .04; B.torsoPitch = .18; B.armPitchL = -.25; B.armPitchR = -.3; B.gripClose = -.1; const quiet = act.lead === 'hush' || act.lead === 'leap' || act.lead === 'sudden';
    if (X && !quiet) { this.once('air', t > .1, () => X.unease(act.lead === 'guise' ? .5 : .8, act.wait)); this.once('draw', left < .56, () => X.draw(.44, .9)); this.once('gap', left < .11, () => X.hush()); }                     // it swells, and then for a tenth of a second there is nothing at all
    const seen = clamp(t / .5, 0, 1);
    switch (act.lead) {
      case 'face': A.d = .95; A.f = seen; A.gap = .6 - .1 * v; B.armPitchL = -1.5 * ease(Math.min(1, v * 1.6)); B.armPitchR = -.5; B.headRoll = .5 * ease(v); B.torsoPitch = .3; B.neck = .4 * v; P.pitch = .1; P.view -= 9 * ease(v); this.grab('big', soft(v, .3, .75), -.24, -.12, .4, [.05, .25, -1], [1, 0, -.1], -.15 + .2 * v); A.hitch = v > .55 && v < .8; this.once('a', true, () => this.cry('inhale', .8)); this.once('b', v > .84, () => this.snap(.8)); return 7;
      case 'tilt': { A.d = 1.02; A.f = seen; A.gap = .64; const n = Math.min(3, v * 4 | 0); if (n > (this.v.n || 0)) { this.v.n = n; this.snap(.7 + n * .15); } this.v.tilt = lerp(this.v.tilt || 0, n * .52, Math.min(1, dt * 26)); B.headRoll = this.v.tilt; B.headYaw = this.v.tilt * .25; B.torsoRoll = -this.v.tilt * .12; B.jaw = [0, -this.v.tilt * .18 * act.flip, 0]; P.roll = this.v.tilt * .16 * this.shake; A.turn = v * .12; this.once('a', true, () => this.cry('clicks', .7)); return 6; }
      case 'haul': A.d = .92; A.f = seen; A.gap = .56; B.armPitchL = -1.6; B.armPitchR = -1.5; B.jawOpen = .12 + .1 * Math.sin(t * 5); B.torsoPitch = .28; B.headRoll = -.35 * v; P.roll = .16 * Math.sin(v * Math.PI); P.pitch = -.05; this.clasp(soft(v, .05, .4)); this.once('a', true, () => this.cry(act.who === 'mimic' ? 'call' : 'whisper', .8)); return 2.2 + v * v * 9;
      case 'above': { const q = ease(clamp((v - .55) / .3, 0, 1)); A.d = 1; A.y = 1.55 * (1 - q); B.torsoPitch = .9 * (1 - q) + .3 * q; B.headPitch = -.5 * (1 - q); B.headRoll = .9 * (1 - q); B.armPitchL = -1.1 - .5 * v; B.armPitchR = -1.4; P.pitch = .62 * Math.min(1, v * 2.4) * (1 - q); P.view += 5 * (1 - q); this.once('a', true, () => this.cry('clicks', .8)); this.once('b', v > .55, () => X ? X.rush(.8) : g.audio?.whoosh?.(m.pos)); this.once('c', q > .95, () => this.hit(1.1, { wet: true, deck: true })); return 6; }
      case 'gone': { const near = v > .72; A.d = near ? .95 : far; A.f = near ? 1 : 0; A.still = near ? .6 : 1; this._dim = v > .5 && !near ? 0 : v > .46 && v <= .5 ? .4 : 1; if (this.mine) this.lens.set('dark', v > .5 && !near); B.torsoPitch = near ? .35 : .05; B.headRoll = near ? .7 : .25; this.once('a', v > .5, () => { g.audio?.click?.(); X && X.unease(0); this.cry('inhale', .7); }); this.once('b', near, () => { this.snap(1); X && this.hit(.8); }); return 7; }
      case 'pool': A.d = .92; m.U.uMelt.value = m.form.melt = 1; P.pitch = -.85 * ease(v); P.y -= .05 * v; this.once('a', true, () => g.goo?.pool?.(act.x + this.v.dx * .8, act.z + this.v.dz * .8, .9)); this.once('b', v > .3, () => this.cry('throat', .8)); return 5;
      // All of its hands, along the floor. It is on you before you have finished deciding what it is
      case 'crawl': { const go = K(v, 0, 0, .22, .04, .4, .42, .52, .46, .8, 1); A.d = lerp(far, .85, go); A.hitch = v > .38 && v < .54; B.crawl = 1 - soft(v, .8, 1); B.torsoY = 1.15; B.torsoPitch = lerp(.4, .1, B.crawl); B.headRoll = .5 * Math.sin(t * 17) * (1 - go) + .3; B.jawOpen = .1 + .3 * go; B.neck = .4; P.pitch = K(v, 0, 0, .2, -.32, .75, -.6, 1, .1); P.view += 6 * go; P.y -= .06 * go; this._dim = 1.7; this.rattle(P, t, go * .3, 23); this.once('a', true, () => this.cry('clicks', .9)); for (let i = 0; i < 4; i++) this.once('s' + i, go > .1 + i * .24, () => { this.hit(.3 + i * .08, { wet: i & 1, dir: i & 1 ? 1 : -1 }); }); return 9; }
      // Nothing makes a sound. It was there already
      case 'hush': { A.d = .86; A.f = seen; A.gap = .5 - .1 * soft(v, .5, 1); A.still = 1; B.jawOpen = .02 + .5 * soft(v, .86, 1); B.headRoll = .22 * soft(v, .55, .6); B.torsoPitch = .2; B.neck = .2; B.face = [0, 0, .5 * soft(v, .6, 1), 0]; P.view -= 13 * ease(v); P.y += Math.sin(t * 2.1) * .006; A.grip = .3 * v; this._dim = .8; this.once('a', true, () => X && X.hush()); if (X) for (let i = 0; i < 4; i++) this.once('h' + i, t > .35 + i * .62 && left > .4, () => X.heart(.5 + i * .16)); this.once('b', v > .57, () => this.snap(.5)); this.once('c', left < .3, () => X && X.draw(.24, .7)); return 1.6 + v * v * 6; }
      // Every time the lamp comes back it has moved, and you never see it move
      case 'blink': { const n = Math.min(3, v * 4 | 0), q = v * 4 - n, r = this.v.f, dark = n < 3 && q > .72; if (n > (this.v.n || 0)) { this.v.n = n; X && X.hit(.45); } A.d = [far, lerp(far, 1.1, .4), lerp(far, 1.1, .75), 1][n]; A.still = 1; A.f = n === 3 ? 1 : 0; A.gap = .52; this._dim = dark ? 0 : 1; if (this.mine) this.lens.set('dark', dark);
        B.headRoll = [.1, -.9, 1.3, .35][n]; B.headYaw = [0, .5, -.6, 0][n] * (r[0] > 1 ? 1 : -1); B.torsoPitch = [.05, .7, .25, .35][n]; B.torsoRoll = [0, .35, -.4, .1][n]; B.armPitchL = [-.1, -2.4, -.6, -1.7][n]; B.armPitchR = [-.1, -.4, -2.7, -1.6][n]; B.armRollR = [.2, .9, .3, .2][n]; B.jawOpen = [0, .2, .5, .35][n]; B.crawl = n === 1 && r[1] > 1 ? 1 : 0; B.torsoY = 1.15; P.pitch = B.crawl ? -.3 : .04 * n; P.view -= 3 * n; this.once('k' + n + dark, dark, () => { g.audio?.click?.(); }); return 9; }
      // Somebody. They have their back to you. Then only their body does
      case 'guise': { const open = soft(v, .66, .92); A.d = lerp(Math.min(act.room, 1.5), .95, soft(v, .1, .9)); A.still = 1 - open; A.f = soft(v, .55, .75) * .9; A.gap = .66; A.stoop = open > .2 ? 1 : 0; A.spin = open > .02 ? 0 : Math.PI; B.human = 1 - open; B.look = v > .4 && !open ? 2.8 * act.flip : 0; B.torsoPitch = .05 + .3 * open; B.armPitchL = lerp(-.1, -1.9, open); B.armPitchR = lerp(-.1, -2.3, open); B.armRollL = -.5 * open; B.armRollR = .7 * open; B.jawOpen = .02 + .5 * open; P.view -= 7 * soft(v, 0, .6) * (1 - open); this.once('b', v > .4, () => this.snap(1)); this.once('a', v > .5, () => this.cry('call', .6, .86)); this.once('c', open > .03, () => { this.hit(.7, { wet: true, bone: true }); }); return 5; }
      // Your foot is in it. It closes over the shoe, you look down, and it comes straight up into your face
      case 'leap': {
        const down = ease(clamp(v / .28, 0, 1)), q = ease(clamp((v - .46) / .3, 0, 1)); m.U.uMelt.value = m.form.melt = 1 - q; m.U.uShudder.value = .5 * (1 - q) * down; A.f = clamp((v - .5) / .15, 0, 1); A.gap = .5;
        A.d = .5 + .42 * q; A.y = .34 * Math.sin(q * Math.PI); P.pitch = -1.02 * down * (1 - q) + .16 * q; P.y -= .07 * down * (1 - q); P.roll = Math.sin(t * 46) * .05 * q * this.shake; P.view += 8 * q;
        B.torsoPitch = .75 * (1 - q) + .3 * q; B.torsoY = .8 + .35 * q; B.armPitchL = -1.75 * q - .2; B.armPitchR = -1.6 * q - .2; B.armRollL = -.5 * q; B.armRollR = .5 * q; B.jawOpen = .05 + 1.35 * q; B.neck = .5 * q; B.gripClose = -.5 * q;
        this.once('a', true, () => { X ? (X.world(.2, .03), X.wet(1.2)) : g.audio?.squelch?.(m.pos, 1, 2.6); g.goo?.pool?.(act.x, act.z, 1.1); }); this.once('b', v > .46, () => { X ? X.rush(1.2) : g.audio?.whoosh?.(m.pos); this.cry('scream', 1.1); }); this.once('c', q > .9, () => this.hit(1.7, { wet: true, dir: -1 })); return q > 0 ? 22 : 12;
      }
      default: A.d = act.type === 'ANKLE_DRAG' ? Math.min(2.1, act.room) : .8; if (act.type === 'ENGULF') m.U.uMelt.value = m.form.melt = 1; return 24;
    }
  }

  // ══════════════════════════════════════════════════════════════════════════════
  // THE FIVE
  //
  // Each has the same bones: something is done to you; there is a moment when nothing is; and then
  // the last of it, which is always its face. The middle is what makes the end work.
  // ══════════════════════════════════════════════════════════════════════════════
  /** The moment when nothing is. a..b of the way through: it holds still, and so does every sound but one. */
  _lull(u, a, b) { const on = u > a && u < b; this.once('lull', u > a, () => { if (this.mine) { this.sound.hush(); this.sound.heart(.9); } }); this.once('lull2', u > (a + b) / 2, () => { if (this.mine) this.sound.heart(.7); else this.cry('inhale', .6); }); this.once('suck', u > b - .035, () => { if (this.mine) this.sound.draw(.13, .7); }); if (on) { this.at.still = soft(u, a, a + .03); this.at.wild = .1; } return on; }
  /** The last of it. v 0..1: its mouth comes the rest of the way, and there is much more of it than there should be. */
  _maw(v, s, P, B, act) { const A = this.at, q = soft(v, 0, .3), go = soft(v, .35, 1); A.f = 1; A.pull = 1; A.gap = lerp(.5, .2, go); A.mouth = lerp(.25, 1, go); A.still = 0; A.wild = .7; A.grip = .3 + .4 * go; A.turn = .35 * go; B.jawOpen = lerp(.1, 1.55, q); B.face = [.95 * q, act.flip * .6 * q, 1.2 * q, .8]; B.jaw = [act.flip * .2 * q, -act.flip * .3 * q, 1.25 * q]; B.neck = .5 * go; P.view += 14 * go; this.rattle(P, s, .5 + go, 47); }

  // ── It comes up out of the floor an arm's length away, looks at you, and closes over your head. Or takes you back down with it ──
  ENGULF(u, s, P, B, act) {
    const m = this.g.monster, A = this.at, X = this.mine && this.sound, from = act.lead === 'pool' ? -.85 : act.lead === 'sudden' ? -.75 : 0, came = act.lead === 'pool' || act.lead === 'sudden';
    if (act.way === 'under') { // it is already in the floor. So are your feet
      const down = K(u, 0, 0, .16, .06, .3, .3, .36, .28, .55, .62, .62, .6, .8, 1), reach = soft(u, .04, .16), lull = this._lull(u, .56, .7); m.rig.sunk = true; m.U.uMelt.value = m.form.melt = came ? 1 - soft(u, 0, .16) : 0; A.y = lerp(K(u, 0, came ? -1.9 : 0, .16, -1.05), -1.5, soft(u, .5, .8)); A.d = .72; A.stoop = 0; A.low = lerp(.35, .12, down); A.pull = 1; A.f = K(u, 0, came ? 0 : .8, .2, .95); A.gap = lerp(.62, .4, down);
      P.y = lerp(P.y, .2, down); P.pitch = K(u, 0, from, .2, -.5, .6, .05); P.roll = K(u, .2, 0, .3, .22, .4, -.16, .55, .1); P.view += 7 * down; this._dim = 1 - .55 * soft(u, .5, .75); A.grip = .5 * soft(u, .3, .7);
      B.torsoPitch = .35; B.headRoll = .35 * Math.sin(u * 13); B.jawOpen = K(u, .2, .1, .28, .9, .48, .8, .55, .06); B.armPitchL = -1.7; B.armPitchR = -1.5; if (!lull) this.rattle(P, s, .5 * reach, 29); this.clasp(soft(u, .1, .24), down * .6); this.grab('mid', soft(u, .3, .45), .2, -.34, .24, [-.4, .5, -.8], [-.3, .8, -.4], .3);
      this.once('up', true, () => { if (X) X.wet(1.2); else this.g.audio?.squelch?.(m.pos, 6, 2.4); this.g.goo?.pool?.(act.x + this.v.dx * .4, act.z + this.v.dz * .4, 1.3); }); this.once('d1', u > .22, () => this.hit(1.2, { wet: true })); this.once('d2', u > .4, () => this.hit(1.45, { wet: true, dir: -1 })); this.once('d3', u > .54, () => this.hit(1, { wet: true }));
      if (u > .7) { const v = into(u, .7, 1); this._maw(v, s, P, B, act); P.y = lerp(.2, .1, v); A.stoop = 0; A.low = .1; this._dim = 1 - .4 * v; this._red = .5 * v; } return;
    }
    const rise = came ? Math.min(1, u / .24) : 1, open = soft(u, .4, .5), close = into(u, .5, .66); this._dim = 1 - open * .8; m.U.uMelt.value = m.form.melt = 1 - ease(rise); A.d = .92 - .2 * rise - .4 * close * close; A.f = u < .2 ? 0 : 1 - soft(u, .53, .6); A.gap = .56; A.hitch = u > .28 && u < .38;
    B.torsoPitch = .12 + open * .34; B.torsoY = 1.15 - .12 * open; B.headPitch = -.1 - open * .35; B.headRoll = u < .4 ? Math.sin(u * 16) * .4 : Math.sin(s * 50) * .08; B.jawOpen = .04 + open * 1.4; B.shift = Math.sin(u * 9) * .08 * (1 - open);
    B.armPitchL = -1.7 * open - .1; B.armPitchR = -1.4 * soft(u, .43, .57) - .1; B.armRollL = -.6 + close * .9; B.armRollR = .6 - close * .9; B.elbowPitchL = -.5 - close * .7; B.elbowPitchR = -.4 - close * .8; B.maw = .15 + open;
    P.pitch = from * (1 - rise) + .2 * rise * (1 - close); P.y += .16 * close; this.rattle(P, s, open * .8, 40); P.view += 6 * open + 10 * close; A.grip = .7 * close; A.turn = .3 * close;
    this.once('up', rise > .05, () => { if (X) X.wet(1); else this.g.audio?.squelch?.(m.pos, 6, 2.4); if (came) this.cry('throat', .8); }); this.once('look', u > .28, () => this.snap(.9));
    this.once('shut', close > .9, () => { this.hit(1.6, { wet: true }); if (X) { this.lens.set('inside'); X.muffle(420); X.world(.1); } });
    // Inside. It has a pulse. And at the end of it, the way you came in, a face
    if (u > .66) {
      const v = into(u, .66, .86), w = into(u, .86, 1), beat = Math.pow(Math.max(0, Math.sin(v * v * 6.283 * 2.6)), 5); this._red = .5 + beat * .7; this._dim = .1; A.d = lerp(.6 - .1 * beat, .5, soft(v, .75, 1)); A.f = 0; P.pitch = -.05 + .12 * Math.sin(v * 4); P.roll = .28 * Math.sin(v * 5); A.grip = .75 + .25 * beat; P.view += 4 - 16 * v; B.jawOpen = .1; B.maw = 1 - .3 * beat; B.armPitchL = B.armPitchR = -1.6; this.clasp(1, 1);
      for (let i = 0; i < 3; i++) this.once('g' + i, v > [.1, .5, .8][i], () => { if (X) { X.heart(1.3); X.wet(.6 + i * .15); } else this.g.audio?.squelch?.(m.pos, 6, 3); if (i > 1) this.hit(.8 + i * .2, { wet: true, bone: true }); });
      if (v > .9 && !w) { this._red = 0; this._dim = 0; if (X) this.once('still', true, () => X.hush()); }
      if (w > 0) { this.once('face', true, () => { if (X) { X.muffle(20000, .01); X.open(); } this.lens.set?.('inside', false); this.hit(1.3, { wet: true }); }); this._maw(w, s, P, B, act); A.d = .8; this._dim = .5; this._red = .5; }
    }
  }

  // ── Off the floor by the neck ──
  CHOKE_HANG(u, s, P, B, act) {
    const A = this.at, X = this.mine && this.sound, kiss = act.way === 'kiss', lift = K(u, .1, 0, .2, .8, .26, .62, .34, 1, 1, 1), tight = into(u, .14, .5); A.d = .76; A.f = 1; A.gap = .54;
    B.torsoPitch = .35 - .45 * lift; B.torsoY = 1.15 + lift * .14; B.headRoll = K(u, 0, .3, .2, -.2, .34, .7, .5, .2); B.jawOpen = K(u, 0, .25, .18, .3, .24, .98, .46, .95, .52, .1); B.armPitchL = -1.6 - .5 * lift; B.armPitchR = -1.55 - .5 * lift; B.armRollL = -.12; B.armRollR = .12; B.elbowPitchL = B.elbowPitchR = -.4; B.torsoYaw = -.25 * lift;
    this.grab('big', soft(u, .02, .1), -.13, -.23, .36, [.25, .3, -.9], [.6, .3, -.7], .1 + .3 * tight); this.grab('top', soft(u, .05, .13), .15, -.2, .35, [-.25, .35, -.9], [-.7, .3, -.6], .1 + .35 * tight); this.grab('mid', soft(u, .22, .3) * (.7 + .3 * Math.sin(s * 9)), .28, .02, .38, [-.1, .3, -1], [-1, 0, -.1], 0);
    P.y += lift * .55; P.pitch = -.3 * lift; A.grip = .85 * tight; A.turn = .12 * Math.sin(s * 2.2) * tight; P.view -= 8 * tight;
    this.once('grab', u > .07, () => this.hit(1, { wet: true })); this.once('slip', u > .24, () => { this.snap(1); this.hit(.6); });
    if (u < .52) { this.rattle(P, s, .9 * soft(u, .06, .2) * (1 - .4 * tight), 46); return; }
    if (kiss) { // and then it is gentle about it
      const lull = this._lull(u, .52, .76), q = soft(u, .54, .74); B.torsoPitch = .05 + .2 * q; B.headRoll = .55 * q; A.gap = lerp(.5, .3, q); this.clasp(q, .3 + .4 * q); this.grab('mid', q, .1, -.32, .3, [-.2, .9, -.3], [-.1, .1, -1], -.05); B.jawOpen = .05 + .12 * q; P.roll = .3 * q; A.grip = .8 - .4 * q; B.face = [0, 0, .8 * q, .5 * q]; this.once('mid', u > .6, () => this.cry('whisper', .5, .8));
      if (!lull) { const v = into(u, .76, 1); this._maw(v, s, P, B, act); this.clasp(1, 1); P.roll = .3 + .5 * v; } return;
    }
    const drop = Math.pow(into(u, .575, .665), 2), snap = into(u, .52, .555); this.once('neck', true, () => this.hit(1.8, { bone: true, crack: 1, blood: .5, dir: act.flip })); if (snap >= 1) for (const id in this.hold) this.hold[id].w *= 1 - drop;
    P.y = (this.g.eye + .55) * (1 - drop) + .14 * drop; P.roll = ease(snap) * 1.42 - .1 * drop; P.pitch = lerp(-.3 + snap * .5, .3, drop); A.grip = .5 * (1 - drop) + .25; B.jawOpen = .2; this.once('floor', drop >= 1, () => { this.hit(1.6, { deck: true }); if (this.mine) this.lens.set('dropped'); }); this._floor(u, .665, .86, s, P, B, act);
  }

  /** You are on the floor. It comes down after you: quietly, one hand at a time, until its head is the same way up as yours. Then the rest. */
  _floor(u, a, b, s, P, B, act) {
    const A = this.at, X = this.mine && this.sound, q = soft(u, a, lerp(a, b, .7)); if (u > a) { A.low = lerp(.75, .32, q); A.pull = 1; } if (u < a) { A.f = 1 - into(u, a - .12, a - .04); return; } const lull = this._lull(u, lerp(a, b, .25), b);
    A.d = lerp(1.05, .72, q); A.f = soft(u, a, a + .06); A.gap = lerp(.85, .5, q); A.stoop = 0; B.torsoY = 1.15 - .56 * q; B.torsoPitch = .5 + .45 * q; B.headRoll = lerp(.1, 1.0, soft(u, lerp(a, b, .4), lerp(a, b, .62))); B.armPitchL = lerp(-.9, -1.5, q); B.armPitchR = lerp(-.7, -1.6, q); B.jawOpen = .06; P.view += 4 * q; A.hitch = u > lerp(a, b, .15) && u < lerp(a, b, .45);
    this.once('c1', u > lerp(a, b, .3), () => this.snap(.5)); this.once('c2', u > lerp(a, b, .62), () => { this.snap(.7); if (X) X.wet(.35); }); if (lull || u < b) return; const v = into(u, b, 1), y = P.y; this._maw(v, s, P, B, act); A.stoop = 0; A.low = .12; P.y = y; this.once('lunge', true, () => this.hit(1.2, { blood: .7, dir: -act.flip })); this.grab('big', soft(v, 0, .3), -.26, .0, .34, [.1, .3, -1], [1, 0, -.1], .05);
  }

  // ── Down, up, and down again ──
  SKULL_SLAM(u, s, P, B, act) {
    const A = this.at, E = this.g.eye, roof = act.way === 'roof', top = Math.max(E + .5, act.high - .32); A.d = .8; B.headPitch = .15; B.headRoll = -.4; B.armRollL = .22; B.armRollR = -.22; this.clasp(soft(u, .0, .08) * (1 - into(u, .56, .62)), .8);
    if (u < .12) { const p = u / .12; A.f = 1; A.gap = .5; B.torsoPitch = .4; B.jawOpen = .2 + p * .75; B.armPitchL = B.armPitchR = -1.55; P.y += .08 * p; P.view -= 5 * p; }
    else if (roof && u < .42) { // up first. You have a good view of it, waiting underneath
      const p = into(u, .12, .21), hang = soft(u, .21, .27), f = into(u, .27, .42), y = top - f * f * (top - 1.25); for (const id in this.hold) this.hold[id].w *= 1 - into(u, .13, .17); P.y = u < .27 ? lerp(E, top, 1 - (1 - p) ** 2) : y; P.pitch = lerp(.5 * p, -1.18, hang) + .9 * soft(f, .6, 1); P.roll = .5 * p - .8 * f; A.turn = .3 * f; P.view += 12 * p; A.stoop = 0; A.d = lerp(.8, .5, hang) + .26 * f; B.torsoPitch = -.35; B.headPitch = -.75; B.torsoY = 1.2; B.jawOpen = .4 + 1.1 * f; B.armPitchL = -2.7; B.armPitchR = -2.9; B.armRollL = -.45; B.armRollR = .5; B.elbowPitchL = B.elbowPitchR = -.2; B.mid = -.9; B.low = -1.2;
      this.once('roof', p >= 1, () => this.hit(1.6, { bone: true, deck: true, crack: .8, dir: act.flip })); this.once('caught', f >= .98, () => this.hit(1.3, { wet: true, blood: .6, dir: -1 }));
    }
    else if (!roof && u < .42) { const p = into(u, .12, .42), d = K(p, 0, 0, .4, 1, .52, .96, .86, .12, 1, .1); P.y = lerp(E, .18, d); P.pitch = -d * .42; P.roll = d * 1.05; A.f = soft(p, .7, .86); A.gap = .46; B.torsoPitch = .35 + d * .75; B.torsoY = 1.15 - d * .35; B.jawOpen = .95 - .3 * into(p, .7, 1); B.armPitchL = -1.55 + d * .65; B.armPitchR = -1.45 + d * .5; B.torsoYaw = d * .3; this.once('one', p >= .39, () => this.hit(1.5, { deck: true, blood: .8, dir: act.flip })); A.grip = .4 * into(p, .4, 1); }
    else if (u < .58) { const p = into(u, .42, .58), d = K(p, 0, 0, .28, -.08, .62, 1, 1, 1); P.y = lerp(roof ? 1.25 : E * .88, .12, d); P.pitch = lerp(.1, -.3, d); P.roll = -d * 1.3; A.f = 1 - into(p, .25, .45); A.gap = .46; B.torsoPitch = .3 + d * .85; B.torsoY = 1.15 - d * .42; B.headPitch = .4; B.jawOpen = .98; B.armPitchL = -1.6 + d * .8; B.armPitchR = -1.8 + d; B.torsoYaw = -.35 * d; A.grip = .4; this.once('two', p >= .58, () => { this.hit(1.85, { bone: true, deck: true, crack: 1, blood: .6, dir: -act.flip }); if (this.mine) this.lens.set('dropped'); }); }
    else { // it lets you turn over. The big arm goes up. It waits until you have seen that
      const p = into(u, .58, .72), lull = this._lull(u, .66, .84), v = into(u, .84, 1), up = soft(u, .64, .78); P.y = .14; P.pitch = lerp(-.3, .5, ease(p)); P.roll = lerp(-1.3, -.25, ease(p)); A.d = .95; A.f = .85 * soft(u, .62, .72); A.gap = .7; A.stoop = 0; A.pull = 1; A.low = .5; A.grip = .3; B.torsoY = 1.15 - .5 * ease(p); B.torsoPitch = .95 - .25 * up; B.torsoYaw = .5 * up; B.headRoll = lerp(-.5, .8, soft(u, .7, .73)); B.armPitchL = lerp(-.8, -3.0, up); B.armRollL = -.5 * up; B.elbowPitchL = -.3 - .5 * up; B.armPitchR = -1.1; B.jawOpen = .08; B.gripClose = .9; this.once('cock', u > .7, () => this.snap(1)); this.once('arm', u > .75, () => this.snap(.8));
      if (!lull && v > 0) { const d = into(v, .72, 1); B.jawOpen = 1.4 * soft(v, 0, .2); B.torsoYaw = .6 - 1.2 * d; A.gap = lerp(.66, .36, v); A.f = .9; B.torsoPitch = .8 + .5 * v; B.armPitchL = lerp(-3.1, -1.5, d * d); this.grab('big', d * d, 0, .02, lerp(.7, .16, d), [0, .3, -1], [0, -1, -.3], .9); this.rattle(P, s, .3 + v * .5); P.view += 9 * v; A.grip = .5; A.turn = .2 * v; }
    }
  }

  // ── By the feet ──
  ANKLE_DRAG(u, s, P, B, act) {
    const A = this.at, E = this.g.eye, far = Math.min(2.1, act.room), away = act.way === 'away', X = this.mine && this.sound; A.stoop = 0; B.headRoll = .3 + Math.sin(s * 8) * .4; B.headPitch = .45;
    if (u < .13) { const p = (u / .13) ** 2; P.y = lerp(E, .16, p); P.pitch = p * .38; P.roll = -p * .28; A.d = far; A.f = .5; A.gap = far - .6; B.torsoPitch = .55; B.jawOpen = .2; B.armPitchL = -1.2; B.armPitchR = -1; P.view += 8 * p; this.once('fall', p >= .88, () => this.hit(1.6, { deck: true, dir: act.flip })); return; }
    const p = into(u, .13, .5), heave = Math.sin(p * Math.PI * 6), d = lerp(far, .7, clamp(p + heave * .035, 0, 1)); P.y = .16 + Math.abs(Math.sin(s * 36)) * .03 * this.shake; P.pitch = .38 + p * .2; P.roll = -.28;
    if (u < .5) { // hand over hand: it comes in heaves
      this.rattle(P, s, .8, 30); A.d = d; A.f = .85; A.gap = .56; A.low = lerp(1.3, .6, p); B.torsoPitch = .68 + heave * .14; B.torsoY = 1.05 - .25 * p; B.jawOpen = p > .16 ? .9 : .3; B.armPitchL = -.95 + heave * .45; B.armPitchR = -.95 - heave * .45; B.shift = heave * .1; B.torsoYaw = heave * .25; for (let i = 0; i < 3; i++) this.once('h' + i, p > .14 + i * .33, () => this.hit(.75 + i * .2, { wet: true, dir: i & 1 ? 1 : -1 })); return;
    }
    if (away) { // it has decided to have this somewhere else
      const q = into(u, .5, .8), go = q * q * (1.6 - .6 * q), max = Math.max(0, act.room - 1.35), hv = Math.sin(q * Math.PI * 5); A.slide = max * go; A.d = lerp(.7, 1.05, soft(q, 0, .25)); A.spin = Math.PI * soft(q, .02, .2) * (1 - soft(u, .8, .84)) * .8 * act.flip; A.f = .8 * (1 - soft(q, .05, .2)); A.gap = .6; this.rattle(P, s, .5 + q * .6, 34); P.roll = lerp(-.28, .5, q) + hv * .1; P.pitch = .42; P.view += 6 * q; this._dim = 1 - .8 * q; A.grip = .3 * q; B.torsoPitch = .75 + hv * .1; B.torsoY = .95; B.armPitchL = -.3 + hv * .4; B.armPitchR = .5; B.jawOpen = .2; for (let i = 0; i < 4; i++) this.once('w' + i, q > .1 + i * .24, () => this.hit(.6 + i * .12, { deck: i === 3, dir: i & 1 ? 1 : -1 }));
      if (u > .8) { A.low = .3; A.pull = 1; const lull = this._lull(u, .8, .88); A.f = soft(u, .82, .87); A.slide = max; this._dim = .3 + .7 * into(u, .88, .9); B.torsoPitch = 1.25; B.torsoY = .64; B.jawOpen = .05; B.headRoll = .9; if (!lull) { this._maw(into(u, .88, 1), s, P, B, act); A.stoop = 0; A.low = .15; } } return;
    }
    A.d = .6; A.f = 1; A.gap = .5; A.low = .34; A.pull = 1; B.torsoPitch = .75; B.torsoY = .72; B.headPitch = .25; B.armPitchL = B.armPitchR = -1.65; // and up over your legs, to where the rest of you is
    if (u < .7) { const q = into(u, .52, .7), bite = u > .54, sh = bite ? Math.sin(q * Math.PI * 7) * (1 - q) : 0; B.jawOpen = bite ? .35 + .4 * Math.abs(sh) : 1.2; A.gap = bite ? .4 : .46; A.mouth = bite ? .5 : 0; P.roll = -.28 + sh * .5 * this.shake; P.yawAdd += sh * .3 * this.shake; B.torsoYaw = sh * .7; B.headRoll = -.45 + sh * .5; A.turn = sh * .3; this.once('bite', bite, () => this.hit(1.8, { bone: true, wet: true, blood: 1, crack: .7, dir: act.flip })); for (let i = 0; i < 3; i++) this.once('t' + i, q > .3 + i * .22, () => this.hit(.7, { wet: true, dir: i & 1 ? 1 : -1 })); return; }
    const lull = this._lull(u, .7, .86); if (this.mine) this.once('rec', true, () => this.lens.set('dropped')); B.headRoll = lerp(-.4, .9, soft(u, .76, .8)); B.torsoPitch = .7; A.gap = .56; B.jawOpen = .12; B.face = [.2, .4 * act.flip, 0, .8]; P.roll = .5; A.grip = .35; if (!lull) { this._maw(into(u, .86, 1), s, P, B, act); A.stoop = 0; A.low = .14; P.roll = .5 + .4 * into(u, .86, 1); this.once('lunge', true, () => this.hit(1.1, { wet: true, dir: -act.flip })); }
  }

  // ── All four hands ──
  JAW_RIP(u, s, P, B, act) {
    const A = this.at, X = this.mine && this.sound; A.d = .74; A.f = 1; A.gap = .5;
    if (act.way === 'open') { // two of them hold your head. The other two are for your mouth
      const pull = K(u, .2, 0, .3, .35, .36, .28, .47, .8, .52, 1), h = soft(u, .02, .12); this.clasp(h, .6 + .4 * pull); this.grab('mid', soft(u, .12, .22), .08, lerp(-.2, -.36, pull), .27, [-.2, .55, -.75], [0, .5, -.8], .55); this.grab('low', soft(u, .14, .24), -.1, lerp(-.24, -.42, pull), .28, [.2, .6, -.7], [0, .5, -.8], .55);
      B.torsoPitch = .3; B.jawOpen = K(u, 0, .1, .1, .85, .22, .35, .42, 1.1, .54, .3, .6, .06); B.headRoll = K(u, 0, .2, .2, -.3, .5, .5); P.pitch = .1 + .3 * pull; P.view += 13 * pull; A.grip = .3 + .45 * pull; if (u < .54) this.rattle(P, s, .4 + .8 * pull, 44); this.once('in', u > .13, () => this.hit(.9, { wet: true })); this.once('p1', u > .29, () => this.hit(1, { wet: true, dir: -1 })); this.once('p2', u > .53, () => this.hit(1.9, { bone: true, wet: true, blood: 1, crack: .8, dir: act.flip }));
      if (u > .54) { P.pitch = lerp(.4, .12, soft(u, .56, .7)); P.y -= .12 * soft(u, .55, .7); P.roll = .24 * soft(u, .55, .7); } const lull = this._lull(u, .6, .78); if (lull) { B.headRoll = lerp(.2, -.7, soft(u, .66, .69)); A.gap = .46; const q = soft(u, .7, .78); B.jaw = [0, 0, q]; B.jawOpen = .06 + .4 * q; B.face = [.4 * q, 0, .6 * q, .6]; this.once('un', u > .71, () => this.snap(1)); } if (u >= .78) { this._maw(into(u, .78, 1), s, P, B, act); this.clasp(1, 1); } return;
    }
    const beat = s * 4.1 * act.pitch, k = Math.pow(Math.max(0, Math.sin(beat * Math.PI)), .5) * (Math.floor(beat) & 1 ? 1 : -1), p = into(u, 0, .5);
    if (u < .5) { // blows with gaps between them, not a buzz
      this.rattle(P, s, .5, 42); P.pitch += .18; P.roll += k * .2 * this.shake; P.yawAdd += k * .12 * this.shake; B.torsoPitch = .32; B.headPitch = .15; B.headRoll = k * .5; B.jawOpen = p < .16 ? .35 : .95; B.torsoYaw = k * .6; B.armPitchL = -1.65 + k * .85; B.armPitchR = -1.65 - k * .85; B.armRollL = -.3 + k * .25; B.armRollR = .3 + k * .25; B.elbowPitchL = B.elbowPitchR = -.55; B.mid = -k * .6; B.low = k * .7; A.grip = .5 * p; const n = Math.floor(beat); if (n !== this.v.beat && p > .1) { this.v.beat = n; if (this.v.r() < .85) this.hit(.75 + p * .6, { wet: n & 1, bone: p > .5, blood: p > .2 && n & 1 ? .4 : 0, dir: n & 1 ? 1 : -1 }); } return;
    }
    const b = into(u, .5, .6), f = b < .8 ? (b / .8) ** 2 : 1 - .08 * Math.sin((b - .8) / .2 * Math.PI); this.once('r3', true, () => this.hit(1.7, { bone: true, crack: 1, blood: .6, dir: act.flip })); P.y = lerp(this.g.eye, .14, f); P.pitch = lerp(.2, .62, f); P.roll = 1.1 * f - .6 * soft(u, .62, .72); A.grip = .35; this.once('floor', b > .78, () => { this.hit(1.5, { deck: true }); if (this.mine) this.lens.set('dropped'); });
    // It stands up over you and opens: all of it, every arm. Then it comes down
    const spread = soft(u, .6, .74), lull = this._lull(u, .64, .82), v = into(u, .82, 1); A.stoop = 0; A.d = lerp(.74, 1.15, spread); A.f = .55; A.gap = 1.1; B.torsoPitch = .45 - .6 * spread; B.torsoY = 1.15 + .06 * spread; B.headPitch = .3; B.headRoll = lerp(.5, -.8, soft(u, .72, .75)); B.jawOpen = .1; B.armPitchL = -1.3 - .9 * spread; B.armPitchR = -1.3 - 1.2 * spread; B.armRollL = -1.2 * spread; B.armRollR = 1.1 * spread; B.elbowPitchL = B.elbowPitchR = -.4; B.mid = .5 * spread; B.low = .3 * spread; B.gripClose = -.6; this.once('cock', u > .73, () => this.snap(1));
    if (!lull && v > 0) { const q = soft(v, 0, .5); A.pull = q; A.d = lerp(1.15, .62, q); B.torsoPitch = lerp(-.15, .8, q); B.torsoY = lerp(1.2, .7, q); B.armRollL = lerp(-1.2, -.2, q); B.armRollR = lerp(1.1, .2, q); this._maw(v, s, P, B, act); A.stoop = 0; A.low = lerp(1, .1, q); A.gap = lerp(1, .22, q); this.clasp(soft(v, .25, .5)); this.once('fallen', q > .75, () => this.hit(1.4, { deck: true, wet: true })); }
  }

  // ══════════════════════════════════════════════════════════════════════════════
  /** Every drawn frame, whether or not anything is happening (game.js). */
  tick(dt) { if (!this.active && this.screen.hit) { this.screen.hit *= Math.exp(-dt * 6); if (this.screen.hit < .005) this.screen.hit = 0; } this.after.tick(dt); }
}
const RED = new THREE.Color(0xff1808);
