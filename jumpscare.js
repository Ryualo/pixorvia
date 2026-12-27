// jumpscare.js
// What happens when it actually gets you.
//
// The host plans a death (plan): which of the five it is, how it goes about it, how long it makes
// you wait, and at what uneven pace. That plan is a few numbers, sent to everybody, and every
// player's game performs it from them (perform): the victim from inside, with the camera, and
// anybody watching from where they stand. Nothing in a performance is decided locally.
//
// What there is to choose from, and how each part of it moves, is in fright.js. How a frame is made:
//
//   _lead, then ENGULF …   say in plain terms where everything should be
//   _own                   what its body does on top of that, each part by itself
//   _finale                the last half second, which belongs to its face
//   strike (gloo.js)       the body does as it is told
//   _camera, _optics       and this is what it is like to be there
//   recover                and this is what it is like afterwards
//
// All of it is synthesised (gloo-larynx.js). Nothing you hear is a recording of anything.

import * as THREE from 'three';
import { KILLS, LEADS, FITS, WAYS, FINS, LENGTH, TASTE, CRY, SEG, SATED, clamp, lerp, ease, dice, occasion, choose, clock, Twitch, Face, voicing } from './fright.js';
export { KILLS, LEADS };

const V = new THREE.Vector3(), QH = new THREE.Quaternion(), turn = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a));
const FACE = { ENGULF: [.12, .62, .5], CHOKE_HANG: [0, .54, .46, .8], SKULL_SLAM: [0, .3, .48, .72], ANKLE_DRAG: [.06, .78, .46, .86], JAW_RIP: [0, .56, .44, .74] };        // when its face is kept in shot, how near it may come, and when it comes down to see how you are
const TAIL = .55;                                                                         // black, at the end, at the very least
const FIN = { lunge: .5, maw: .62, stare: 1.15 };                                         // seconds before the black that the ending takes
const LIMBS = [['big', .72, 1.15], ['top', 1, 1], ['mid', 1.14, .8], ['low', 1.3, .62]];  // what each arm sounds like going past: how high, how loud

export class JumpscareSystem {
  constructor(game) {
    this.g = game; this.active = false; this.mine = false; this.duration = 3800; this.act = null; this.past = [];
    this._raf = 0; this._camOverride = null; this._savedCam = null; this._euler = new THREE.Euler(0, 0, 0, 'YXZ'); this._camDir = new THREE.Vector3(); this._headV = new THREE.Vector3();
    this._execOverlay = null; this._distCurve = null; this._noiseBuf = null; this._snapBuf = null; this.deaths = 0; this.ways = {}; this.shaken = null; this._fill = new THREE.Vector3(); this._hand = new THREE.Vector3();
    this.lamp = { r: 1, g: .63, b: .44, fill: .55, spot: .5 }; this.P = {}; this.B = {}; this.kick = { p: 0, y: 0, r: 0, t: 9 }; this.done = new Set();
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
      g.flash.update = dt => { before(dt); if (this.mine) { const k = this._dim ?? 1, L = this.lamp; g.flash.fill.color.setRGB(L.r, L.g, L.b); g.flash.fill.position.copy(this._fill); g.flash.fill.distance = 6; g.flash.fill.intensity = L.fill * k; g.flash.spot.intensity *= L.spot * k; } };
    }
    // 3. A new life starts with your own neck
    if (g.respawn) { const before = g.respawn.bind(g); g.respawn = seed => { const died = this.died; this.died = null; this.stop(); before(seed); if (died) this.shake(died, 1); }; }
    // 4. Dying
    g.killPlayer = (act, late = 0) => {
      if (g.dead) return; try { window.speechSynthesis?.cancel(); } catch { /* no voice installed */ }
      g.dead = true; this.stop(); const id = g.mp?.peer?.id || 'local', start = document.getElementById('start');
      document.body.classList.add('in-execution'); try { g.player.controls.unlock(); } catch { /* was not locked */ } start?.classList.add('hidden');
      if (g.mp?.coop) { g.mp.die(); g.onPlayerDeath(id, act); }
      act ||= this.plan(id, g.monster); this.died = act; this.deaths++;
      this.perform(act, { mine: true, late, onComplete: () => { document.body.classList.remove('in-execution'); this._forceResetCamera(); if (!g.dead) return; if (g.mp?.coop) g.mp.spectate(); else g.respawn(); } });
    };
  }

  _restoreFlashlightFill() { const f = this.g?.flash; if (f?.fill) { f.fill.color.setHex(0xffe8bd); f.fill.position.set(0, 0, 0); f.fill.distance = 3; f.fill.intensity = f.on ? .5 : 0; } }
  _applyCameraPose(cam, pose) {
    if (!cam || !pose) return; if (pose.x !== undefined) cam.position.x = pose.x; if (pose.y !== undefined) cam.position.y = pose.y; if (pose.z !== undefined) cam.position.z = pose.z;
    cam.rotation.order = 'YXZ'; cam.rotation.set(pose.pitch ?? cam.rotation.x, pose.yaw ?? cam.rotation.y, pose.roll ?? 0, 'YXZ'); cam.quaternion.setFromEuler(cam.rotation);
  }
  /** The view exactly as it was before it was taken away: level, upright, at eye height. */
  _forceResetCamera() {
    cancelAnimationFrame(this._raf); this._raf = 0; this._camOverride = null; this._restoreFlashlightFill(); this._restoreSenses(); if (this._execOverlay) this._execOverlay.className = 'exec-overlay';
    const cam = this.g?.camera, s = this._savedCam; if (!cam) return; this._euler.setFromQuaternion(cam.quaternion, 'YXZ');
    cam.rotation.order = 'YXZ'; cam.rotation.set(clamp(s ? s.pitch : this._euler.x, -Math.PI / 2.2, Math.PI / 2.2), s ? s.yaw : this._euler.y, 0, 'YXZ'); cam.quaternion.setFromEuler(cam.rotation); cam.position.y = this.g.eye + (this.g.world?.floorAt(cam.position.x, cam.position.z) || 0); if (s?.fov) { cam.fov = s.fov; cam.updateProjectionMatrix(); } this._savedCam = null;
  }
  /** The picture as the camera makes it, and the ship as loud as it is. */
  _restoreSenses() { const g = this.g; if (g?.fx) g.fx.tear = g.fx.punch = g.fx.burn = 0; if (g?.voice) g.voice.crowd = false; g?.audio?.letGo?.(.25); if (g?.monster?.body) g.monster.body.visible = true; g?.monster?.rig?.relax?.(); }
  /** Whatever the body is doing, the face stays in shot: `w` of the way to centred, never nearer than `gap`. */
  /** You look at it as fast as a neck can, and no faster: straight overhead there is no such thing as which way it is. */
  _aim(v, y, p, dt) { const k = Math.min(1, dt * 34), top = dt * 15; v.aimY = (v.aimY || 0) + clamp((y - (v.aimY || 0)) * k, -top, top); v.aimP = (v.aimP || 0) + clamp((p - (v.aimP || 0)) * k, -top, top); }
  _frameFace(pose, rig, group, w, gap, dt) {
    if (w <= 0) { this._aim(this.v, 0, 0, dt); pose.yaw += this.v.aimY; pose.pitch += this.v.aimP; return; } const h = this._headV, px = pose.x, py = pose.y, pz = pose.z, read = () => { group.updateMatrixWorld(true); rig.headWorld(h); h.set(h.x - px, h.y - py, h.z - pz); };
    read();
    // Back it off along the way it is standing, so a head leaning past the lens comes back in front of it
    const gx = group.position.x - px, gz = group.position.z - pz, gl = Math.hypot(gx, gz) || 1, ax = gx / gl, az = gz / gl, along = h.x * ax + h.z * az, side = h.x * az - h.z * ax;
    const need = Math.min(.8, Math.sqrt(Math.max(.012, gap * gap - side * side - h.y * h.y)) - along); if (need > 0) { group.position.x += ax * need; group.position.z += az * need; read(); }
    const l = Math.hypot(h.x, h.z) || 1, to = Math.atan2(-h.x, -h.z), v = this.v; this._aim(v, turn(pose.yaw, to) * w * ease(clamp((l - .06) / .22, 0, 1)), (Math.atan2(h.y - .05, l) - pose.pitch) * w, dt); pose.yaw += v.aimY; pose.pitch += v.aimP;
  }
  _pose(rig, o, dt) { rig.rig.strike(dt, { torsoPitch: .25, torsoRoll: 0, torsoYaw: 0, torsoY: 1.15, shift: 0, neck: 0, headPitch: 0, headYaw: 0, headRoll: 0, jawOpen: .65, maw: o.gullet ?? clamp((o.jawOpen ?? .65) * 1.1, .15, 1), armPitchL: -1.2, armPitchR: -1.2, armRollL: -.25, armRollR: .25, elbowPitchL: -.65, elbowPitchR: -.65, mid: 0, low: 0, gripClose: (o.armPitchL ?? -1.2) < -1.3 ? .55 : -.25, ...o }); }

  // ══════════════════════════════════════════════════════════════════════════════
  // PLANNING IT (the host, once)
  // ══════════════════════════════════════════════════════════════════════════════
  /** How far it is clear that way, for something as wide as this. */
  /** Eye height, on whichever floor this is happening. F: how high that is. */
  get E() { return this.g.eye + (this.F || 0); }
  _room(x, z, dx, dz) { const w = this.g.world; let d = .55; for (; d < 3.2; d += .2) if (w.collides(x + dx * d, z + dz * d, .36)) break; return d - .2; }
  plan(id, monster, at = {}) {
    const g = this.g, m = monster || g.monster, here = !id || id === 'local' || id === g.mp?.peer?.id, r = here ? null : g.mp?.remotes?.get(id), S = m?.mind?.self || {}, volatile = m?.mind?.volatile ?? .2;
    const p = r?.pos || g.camera.position, x = p.x, z = p.z, seed = Math.random() * 2 ** 31 | 0;
    // Where to stand: the open side nearest to where it already is
    const mx = (m?.pos.x ?? x) - x, mz = (m?.pos.z ?? z) - z, ml = Math.hypot(mx, mz); let from; if (ml > .3) from = Math.atan2(mx, mz); else if (here) { g.camera.getWorldDirection(this._camDir); from = Math.atan2(this._camDir.x, this._camDir.z); } else from = Math.atan2(-Math.sin(r?.yaw || 0), -Math.cos(r?.yaw || 0));
    let yaw = from, room = 0, best = -1e9; for (let i = 0; i < 16; i++) { const a = from + (i & 1 ? 1 : -1) * ((i + 1) >> 1) * Math.PI / 8, d = this._room(x, z, Math.sin(a), Math.cos(a)), v = Math.min(d, 1.5) * 4 + Math.min(d, 3) * .4 - Math.abs(turn(from, a)) * .55; if (v > best) { best = v; yaw = a; room = d; } }
    // The state you were in: which way you were looking, and whether you were running from it
    let fx, fz; if (here) { g.camera.getWorldDirection(this._camDir); fx = this._camDir.x; fz = this._camDir.z; } else { fx = -Math.sin(r?.yaw || 0); fz = -Math.cos(r?.yaw || 0); } const fl = Math.hypot(fx, fz) || 1;
    const O = occasion({ away: ml > .3 ? clamp((1 - (fx * mx + fz * mz) / fl / ml) / 2, 0, 1) : 0, running: here ? !!(g.player.running && g.player.moving) : (m?.idea?.(id)?.speed || 0) > 4, dark: g.dark, stage: g.stage || 0, deaths: this.deaths });
    const like = n => { let w = 1; for (const k in S) w += (TASTE[k]?.[n] || 0) * S[k] * 1.8; return Math.max(.05, w * (O[n] ?? 1)); }, stale = (l, k) => { const i = this.past.findIndex(q => q[k] === l); return i < 0 ? 1 : [.04, .3, .6][i] ?? 1; };
    const deck = g.world?.floorAt(x, z) || 0, high = g.world?.canHang ? g.world.ceilAt(x, z) - deck : 0, steep = !!g.world?.stairsAt(x, z);        // on the stairs there is nowhere to be dragged, or to lie
    const type = at.type || choose(at.lead ? KILLS.filter(t => FITS[t].includes(at.lead)) : KILLS, t => like(t) * stale(t, 'type') * (t === 'ANKLE_DRAG' && (steep || room < 2.1) ? .02 : 1));
    const lead = at.lead || choose(FITS[type].filter(l => l !== 'leap'), l => like(l) * stale(l, 'lead') * ((LEADS[l].room || 0) > room || (LEADS[l].high || 0) > high || (LEADS[l].low || 99) < high ? .001 : 1));
    const fin = at.fin || (type === 'ENGULF' ? 'maw' : choose(FINS, f => like(f) * stale(f, 'fin'))), way = at.way ?? (this.ways[type] = ((this.ways[type] ?? Math.random() * WAYS | 0) + 1 + (Math.random() * (WAYS - 1) | 0)) % WAYS);
    // Its own time. Each seventh of it goes at a different speed; now and then it stops altogether
    const wild = .22 + volatile * .3 + (S.unstable || 0) * .8, pace = Array.from({ length: SEG }, (_, i) => +(i >= SEG - 2 ? 1 : 1 + (Math.random() * 2 - 1) * Math.min(.55, wild)).toFixed(2)), quick = 1.12 - (S.aggressor || 0) * .5 + (S.stalker || 0) * .25 + (S.observer || 0) * .3 + (Math.random() - .5) * .16 - Math.min(4, this.deaths) * .035;
    // beat: at the end of the wait, a moment in which nothing whatever happens. burst: how long after it moves its mouth comes open, or null: when it feels like it
    const beat = ['sudden', 'leap', 'dash', 'above', 'gone', 'pool'].includes(lead) ? 0 : .14 + Math.random() * .42, burst = type === 'ENGULF' || lead === 'leap' ? null : lead === 'silent' || Math.random() < .68 ? Math.random() * .07 : null;
    const [a, b] = LEADS[lead].len, act = { type, lead, seed, x: +x.toFixed(2), z: +z.toFixed(2), yaw: +yaw.toFixed(3), room: +room.toFixed(1), wait: +(lerp(a, b, Math.random()) + beat).toFixed(2), beat: +beat.toFixed(2), burst: burst === null ? null : +burst.toFixed(3), way, fin, tail: +(1.15 + Math.random() * 1.05).toFixed(2), len: +(LENGTH[type] * clamp(quick, .82, 1.3)).toFixed(2), pace, hold: Math.random() < .25 + (S.unstable || 0) ? [+(.12 + Math.random() * .4).toFixed(2), +(.1 + Math.random() * .22).toFixed(2)] : null, flip: Math.random() < .5 ? 1 : -1, twist: +(.3 + (S.unstable || 0) * 1.4 + Math.random() * .5).toFixed(2), take: Math.random() * 4 | 0, pitch: +(1 - (S.aggressor || 0) * .12 + (Math.random() - .5) * .14).toFixed(2), who: m?.mind?.persona };
    this.past.unshift({ type, lead, fin }); this.past.length = Math.min(3, this.past.length); this._lastKill = type; return act;
  }
  length(act) { return act.wait + act.len + (act.hold ? act.hold[1] : 0) + (act.tail ?? TAIL); }
  _clock(act, t) { return clock(act, t); }

  // ══════════════════════════════════════════════════════════════════════════════
  // PERFORMING IT (everybody)
  // ══════════════════════════════════════════════════════════════════════════════
  /** For trying one out: trigger({ type, lead, onComplete }). */
  trigger(o = {}) { if (this.active) return; this.perform(this.plan('local', this.g.monster, o), { mine: true, onComplete: o.onComplete || (() => { if (o.isTest) this.g.monster.reset(); }) }); }
  stop() { if (this.active) { this.active = this.mine = false; const m = this.g.monster; m.occupied = 0; m.group.rotation.x = m.group.rotation.z = 0; m.U.uShudder.value = 0; if (this.body) this.body.dying = null; this.body = null; } this._forceResetCamera(); }

  /** who: the RemotePlayer it is happening to, if it isn't you. late: seconds of it that you have already missed. */
  perform(act, { mine = false, who = null, late = 0, onComplete = null } = {}) {
    if (this.mine && !mine) return;                                    // yours comes first: cut short, it would never let go of you
    if (!act || !LENGTH[act.type]) return onComplete?.(); this.stop(); const g = this.g, cam = g.camera, m = g.monster; if (!cam || !m) return onComplete?.();
    this.active = true; this.mine = mine; this.F = g.world?.floorAt(act.x, act.z) || 0; this.act = act; this.duration = this.length(act) * 1000; this._dim = 1; this.done.clear(); this.kick.t = 9; this.body = who; if (who) who.dying = { x: act.x, y: this.E, z: act.z, roll: 0 };
    m.active = true; m.group.visible = true; m.occupied = this.length(act) + .1; m.endTactic?.(); m.clearForm(); m.hidden = false; m.body.visible = true; m.freeze = 0; m.speed = 0; if (m.path) m.path.length = 0;
    m.eyeMat.opacity = .45; for (const e of m.eyes) { e.visible = true; e.scale.setScalar(.05); }
    this._euler.setFromQuaternion(cam.quaternion, 'YXZ'); this.cam0 = { x: cam.position.x, y: cam.position.y, z: cam.position.z, yaw: this._euler.y, pitch: this._euler.x, fov: cam.fov };
    if (mine) { this._savedCam = { yaw: this._euler.y, pitch: this._euler.x, fov: cam.fov }; this.shaken = null; this._veil(0); g.audio?.undeafen?.(); this._dirge(0); this._execOverlay.className = 'exec-overlay active'; g.voice?.hush(.15); this._wake(); }
    const r = dice(act.seed); this.v = { r, f: Array.from({ length: 12 }, () => .75 + r() * .6), o: Array.from({ length: 12 }, () => r() * 6.28), dx: Math.sin(act.yaw), dz: Math.cos(act.yaw), look: act.yaw + Math.PI, face: act.yaw + Math.PI, yaw: this._euler.y, last: performance.now(), began: performance.now() - late * 1000, jaw: 0, said: 0, screams: 0, criedAt: -9, turn: 0, trauma: 0, fov: 0, fovV: 0, gapK: 0, body: 0, been: {}, quietT: 0, creakT: 0, tear: 0, punch: 0 };
    { const v = this.v, all = this.length(act); v.tw = new Twitch(act.seed, act.who, all); v.fc = new Face(act.seed, act.who, act.wait, all - act.wait - (act.tail ?? TAIL)); v.black = all - (act.tail ?? TAIL); v.finT = FIN[act.fin] ?? .5; }
    this.calm = !!g.settings?.reduced; this.soft = g.settings?.get?.('sudden') === false; if (g.voice) g.voice.crowd = true; m.body.visible = true;
    const tick = now => { if (!this.active || this.act !== act) return; let more = false; try { more = this._frame(now); } catch (e) { console.error('jumpscare', e); }          // whatever goes wrong in here, you still get to wake up
      if (more) this._raf = requestAnimationFrame(tick); else { const done = onComplete; this._end(); done?.(); } }; this._raf = requestAnimationFrame(tick);
  }
  _end() {
    const m = this.g.monster, a = this.act, w = this.g.world, saw = !this.mine && !this.g.dead ? Math.hypot(this.g.camera.position.x - a.x, this.g.camera.position.z - a.z) : 99; this.active = this.mine = false; m.occupied = this.g.mp?.coop && this.g.mp.isHost ? .05 : 0;                  // the host's runs out by itself: that is how it knows it has finished (monster.js, afterKill)
    if (this.body) this.body.dying = null; this.body = null; this._forceResetCamera(); m.clearForm(); m.group.rotation.x = m.group.rotation.z = 0; m.U.uShudder.value = 0;
    if (m.authority?.() !== false) { let d = Math.min(1, Math.max(.4, a.room)); while (d > 0 && w.collides(a.x + this.v.dx * d, a.z + this.v.dz * d, .3)) d -= .1; m.pos.set(a.x + this.v.dx * d, this.F, a.z + this.v.dz * d); m.group.position.copy(m.pos); }
    if (saw < 22) this.shake(a, saw < 11 ? .7 : .4);
  }
  once(k, when, fn) { if (when && !this.done.has(k)) { this.done.add(k); fn(); } }
  /** Something its body does, from the bank (gloo-larynx.js). at: where. False if there is nothing to play yet. */
  thing(name, gain = 1, rate = 1, at = null, o = {}) {
    const g = this.g, m = g.monster, q = at || m.pos, v = this.v; if (v.mute) return true; const i = v.said++; if (this.soft) gain *= .6; gain *= v.low;          // mute: when nothing is to be heard, not even that
    return !!g.voice?.play({ v: name, i: i + this.act.take, r: rate * (.9 + ((i * 7 + this.act.take * 3) % 10) * .02), a: gain, x: q.x, z: q.z }, 0, this.mine ? { dry: true, side: at || this._headV, soft: this.soft ? .09 : 0, ...o } : {});
  }
  /** Something lands: heard, felt, seen, all in the same frame. */
  hit(strength, { bone = false, wet = false, cls = null, dir = 1 } = {}) {
    const g = this.g, m = g.monster, v = this.v; v.trauma = Math.min(1.2, v.trauma + strength * .42); v.punch = Math.max(v.punch, strength * .55);
    const banked = this.thing('boom', Math.min(1.25, .55 + strength * .42), 1.12 - strength * .12); if (bone) this.thing('crunch', .75 + strength * .3); if (wet) this.thing('tear', .4 + strength * .35);
    if (this.mine) { if (!banked) { this._playImpactThud(strength); if (bone) this._playBoneSnapSound(); } if (cls) this._mark([].concat(cls)); this.kick.t = 0; this.kick.p = -.09 * strength; this.kick.y = .05 * strength * dir; this.kick.r = .1 * strength * dir; if (strength > 1.5) { g.glitch?.(); v.tear = Math.max(v.tear, .5); g.audio?.deafen?.(900, 1.6); } }
    else if (!banked) { g.audio?.thud?.(m.pos, false); if (bone) g.audio?.pop?.(m.pos); } if (wet) g.audio?.squelch?.(m.pos, this.mine ? 1 : 6, 2.2 * strength);
  }
  /** What a blow leaves on the lens. */
  _mark(cls) { for (const c of cls) { if (c === 'crack-active' && !this._execOverlay.classList.contains(c)) this._crack(); this._execOverlay.classList.add(c); } }
  /** A small hard sound for a small sudden movement. */
  snap(hard = 1) { const a = this.g.audio, m = this.g.monster; if (!this.thing('crunch', .28 + .3 * hard, 1.25)) { if (this.mine) this._playBoneSnapSound(.28 * hard); else if (hard > .8) a?.pop?.(m.pos); } if (this.mine) { this.kick.t = 0; this.kick.p = .012 * hard; this.kick.y = 0; this.kick.r = .02 * hard; } }
  cry(name, gain = 1, rate = 1, o = {}) {
    const g = this.g, a = this.act, m = g.monster, d = this.mine ? 0 : m.dist?.() ?? 9; if (!this.mine && name !== CRY[a.type] && name !== 'last') gain *= .8; else if (this.mine && !o.at) gain *= Math.sqrt(this.v.low);
    const q = o.at || m.pos; return !!g.voice?.play({ v: name, i: a.take + (this.v.said++), r: a.pitch * rate, a: gain, x: q.x, z: q.z, f: o.at ? 0 : 1 }, d, { dry: this.mine, side: this._headV, ...o });
  }
  /** A sound with a place of its own, that isn't where the body is. Only for the one it is happening to: nobody else would hear a breath. */
  _at(q) { return { at: q }; }
  /**
   * Its mouth has just come open, and this is what comes out: up to four throats, in an order of their own (fright.js: voicing).
   * The ship has been holding its breath; it stops, in the same instant.
   */
  scream(k = 1) {
    const g = this.g, a = this.act, v = this.v, m = g.monster, c = voicing(a, v.screams, g.voice?.lite ? 1 : 3), first = v.screams++ === 0; v.criedAt = this.now; v.trauma = Math.min(1.2, v.trauma + .75 * k); v.punch = Math.max(v.punch, .9 * k); v.tear = Math.max(v.tear, first ? .35 : .15);
    if (this.mine) g.audio?.letGo?.(); let heard = false; for (const q of c) { const at = this.mine ? { dry: true, after: q.late, soft: this.soft ? .22 : 0, side: this._beside(q.side) } : { after: q.late }; heard = !!g.voice?.play({ v: q.v, i: q.i, r: a.pitch * q.r, a: q.a * k * (this.soft ? .62 : 1), w: q.w, x: m.pos.x, z: m.pos.z, f: 1 }, this.mine ? 0 : m.dist?.() ?? 9, at) || heard; }
    if (first && k > .8) this.thing('boom', 1.05, .9); if (!heard) { if (this.mine) this._playAbyssalScream(1, 1.8); else g.audio?.roar?.(m.pos); }
  }
  /** Beside its head, a little to one side of it: a thing with several throats does not make all its noise in one place. Follows it about. */
  _beside(s) { if (!s) return this._headV; const h = this._headV, P = this.P, k = s * .55; return { get x() { return h.x + Math.cos(P.yaw || 0) * k; }, get y() { return h.y; }, get z() { return h.z - Math.sin(P.yaw || 0) * k; } }; }
  /** Somewhere about your own head: so far to the right, up, and in front. */
  by(side, up, fwd, more) { const P = this.P, c = Math.cos(P.yawNow ?? 0), n = Math.sin(P.yawNow ?? 0); return { x: P.x + c * side - n * fwd, y: Math.max(this.F + .05, P.y + up), z: P.z - n * side - c * fwd, w: 1, ...more }; }

  _frame(now) {
    const g = this.g, m = g.monster, act = this.act, v = this.v, P = this.P, B = this.B, dt = clamp((now - v.last) * .001, .001, .05); v.last = now; const t = this.now = Math.max(0, (now - v.began) * .001), total = this.length(act); m.occupied = Math.max(m.occupied, .2);
    const lead = t < act.wait, beat = lead && t >= act.wait - (act.beat || 0), u = lead ? 0 : this._clock(act, t - act.wait), s = t, over = t > v.black; for (const k in B) delete B[k]; const settle = ease(Math.min(1, t / .16));
    const X = lerp(this.mine ? this.cam0.x : act.x, act.x, settle), Z = lerp(this.mine ? this.cam0.z : act.z, act.z, settle); P.x = X; P.y = lerp(this.mine ? this.cam0.y : this.E, this.E, settle); P.z = Z; P.pitch = 0; P.roll = 0; P.yawNow = v.yaw; v.mute = beat || lead && act.lead === 'silent'; v.low = !lead ? 1 : act.lead === 'dash' ? .55 : .22; this.at = { x: act.x, z: act.z, d: 1, y: 0, s: 0 };
    m.t += dt; m.U.uWarp.value = 1.5; m.U.uShudder.value = act.type === 'ENGULF' ? .12 : lead ? .05 : .26; this._dim = 1; Object.assign(this.lamp, { r: 1, g: .76, b: .57, fill: 1.15, spot: .66 }); this._fill.set(.2 * act.flip, -.3, -.08);
    let swing = lead ? 5 : 24; if (lead) swing = this._lead(act, Math.min(1, t / Math.max(.02, act.wait - (act.beat || 0))), t, P, B, dt) ?? swing;
    else { this.once('go', true, () => { m.body.visible = true; if (act.lead === 'leap') m.U.uMelt.value = m.form.melt = 0; if (act.lead !== 'sudden' || this.mine) if (!this.thing('rush', 1.1, .8)) g.audio?.whoosh?.(m.pos); if (this.mine) { g.audio?.letGo?.(); this._execOverlay.classList.remove('dark'); this._execOverlay.classList.add('struck'); } }); this[act.type](u, s, P, B, act); }
    // Nothing whatever happens, and the ship stops to listen
    this.once('beat', beat && act.beat > .12, () => { if (this.mine && !this.soft) g.audio?.hold?.(.02); }); this.once('gasp', beat && act.beat > .3 && act.burst !== null, () => { if (this.mine) this.cry('gasp', .55, 1, { side: null }); });
    const e = act.fin && !lead && act.type !== 'ENGULF' ? clamp((t - (v.black - v.finT)) / v.finT, 0, 1) : 0; if (over && !this.mine) this._feed(t - v.black, s, P, B);
    v.yaw += turn(v.yaw, v.look + v.turn) * Math.min(1, dt * swing); P.yaw = v.yaw + (P.yawAdd || 0); P.yawAdd = 0;

    // Nothing about it is symmetrical, and no two parts of it agree on the time
    const w = beat ? 0 : lead ? .3 : (1 - clamp((u - .62) / .15, 0, .6)) * (1 - e * .5) * lerp(.3, 1, ease(clamp((t - Math.max(act.wait, v.criedAt)) / .5, 0, 1))); this._own(t, dt, w, B, s, lead || beat);
    // The mouth: opening it is what makes the noise, and the noise is what keeps it open
    if (act.burst !== null && act.burst !== undefined && !lead) { const q = t - act.wait - act.burst; if (q > 0) B.jawOpen = Math.max(B.jawOpen ?? .3, Math.min(1, q / .055) * 1.4 * (1 - ease(clamp((q - .55) / .4, 0, 1)))); }
    if (e > 0) this._finale(e, t, P, B);
    const loud = g.voice?.level || 0, open = B.jawOpen ?? .3; if (!lead && e <= 0 && !over && open > .55 && v.jaw <= .55 && t - v.criedAt > .95 && v.screams < 3) this.scream(v.screams ? .8 : 1); v.jaw = open;
    B.jawOpen = lead || e > 0 ? open : Math.max(open * (.66 + .34 * loud), loud * .9 * (open > .3 ? 1 : .4)) + Math.max(0, Math.sin(s * 23 * v.f[10] + v.o[10])) * .1 * w; B.jawDrop = clamp((B.jawOpen - .75) / .6, 0, 1);

    // It is a head and a half taller than you, and bends down to put its face in yours
    const [on, off, gap, again = 9] = FACE[act.type], down = lead ? 0 : clamp((u - again) / .07, 0, 1), f = Math.max(down * .92, lead ? act.lead === 'leap' ? clamp((t / act.wait - .5) / .15, 0, 1) : v.show !== undefined ? v.show : ({ face: 1, tilt: 1, haul: 1 }[act.lead] ? clamp(t / .5, 0, 1) : act.lead === 'gone' && t / act.wait > .74 ? 1 : 0) : clamp(Math.min((u - on) / .05 + (on ? 0 : 1), (off - u) / .05), 0, 1), clamp(e * 5, 0, 1));
    v.stoop = clamp((v.stoop || 0) + (f > .1 && !(lead && act.lead === 'hang') ? ((v.high ?? .8) - .16) * (e > 0 || down ? 13 : 7) : -2.5) * dt, 0, e > 0 || down ? 2 : 1); B.torsoPitch = (B.torsoPitch ?? .25) + v.stoop * 1.5; B.torsoY = (B.torsoY ?? 1.15) - v.stoop * .34; v.pitch0 = (B.headPitch ?? 0) - v.stoop * .3; v.yaw0 = B.headYaw || 0; B.headPitch = v.pitch0 + (v.nod || 0); B.headYaw = v.yaw0 + (v.nodY || 0); B.armPitchL = (B.armPitchL ?? -1.2) - v.stoop * .75; B.armPitchR = (B.armPitchR ?? -1.2) - v.stoop * .6;
    // Now and then the picture of it is a moment old. Only of it: the ship, the light and your own breathing go on
    let step = dt; const held = this.calm || beat || e > 0 ? 0 : v.tw.held(t); if (held) { v.body += dt; if (v.body < held) step = 0; else { step = v.body; v.body = 0; } } else { step += v.body; v.body = 0; }
    if (step) {
      const q = this.at; m.pos.set(act.x + v.dx * q.d + v.dz * q.s, this.F, act.z + v.dz * q.d - v.dx * q.s); m.group.position.set(act.x + v.dx * q.d + v.dz * q.s, this.F + q.y, act.z + v.dz * q.d - v.dx * q.s); m.group.rotation.y = v.face; { v.flip = lead ? q.flip || 0 : Math.max(0, (v.flip || 0) - step * 7); const k = ease(v.flip); m.group.rotation.z = Math.PI * k; m.group.position.y += (q.top || v.top || 0) * k; if (q.top) v.top = q.top; } const F = v.fc.at(t, lead ? 0 : loud); m.rig.face(F.L, F.R); B.hung = v.flip > .5; this._pose(m, B, step);
    }
    v.gapK = Math.max(0, v.gapK - dt * 1.5, t - v.criedAt < .12 && t > .2 ? 1 : 0); P.roll *= act.flip; this._frameFace(P, m.rig, m.group, f * (e > 0 ? .97 : .9), e > 0 ? this._gap : lead ? v.near ?? .62 : down ? .62 - .1 * down : gap - .13 * ease(v.gapK), dt); v.high = m.rig.headWorld(this._headV).y - P.y;
    { const h = this._headV, x = h.x - P.x, y = h.y - P.y, z = h.z - P.z, d = Math.hypot(x, y, z), near = act.type === 'ENGULF' ? .24 : e > 0 ? .17 : .27; if (d < near) { const k = (near - d) / (d || 1); m.group.position.x += (d ? x : v.dx) * k; m.group.position.y += y * k; m.group.position.z += (d ? z : v.dz) * k; } }                  // never through the glass
    { const F = v.fc, T = v.tw.out, far = lead ? .2 : .42, far2 = far * (1 - e); m.group.updateMatrixWorld(true); m.rig.updateEyes(dt, this._headV.set(P.x, P.y, P.z), { alert: lead ? .5 : 1, glow: lead ? .06 : .1, back: Math.max(F.L.eyes, F.R.eyes) * (1 - e), wild: beat ? { L: [0, 0], R: [0, 0] } : { L: [T.eyeLx * far2, T.eyeLy * far2], R: [T.eyeRx * far2, T.eyeRy * far2] } }); m.rig.headWorld(this._headV); }
    { // and it keeps its eyes on yours. Worked out from the neck it is on: whichever way up that is, the head goes round to you, and never the long way
      const d = V.set(P.x, P.y, P.z).sub(this._headV).applyQuaternion(m.headBone.parent.getWorldQuaternion(QH).invert()).normalize(), a = Math.asin(clamp(d.y, -1, 1)), back = d.z < 0 && d.y > .2, p = clamp(back ? a - Math.PI : -a, -2, .9), y = clamp(back ? Math.atan2(-d.x, -d.z) : Math.atan2(d.x, d.z), -1.25, 1.25);
      const k = (f, to, q) => clamp(f + (to - f) * (1 - Math.exp(-q * dt)), -2.6, 2); v.nod = k(v.nod || 0, f > .1 ? p - v.pitch0 : 0, f > .1 ? 11 : 3); v.nodY = k(v.nodY || 0, f > .1 ? y - v.yaw0 : 0, f <= .1 ? 3 : lead || e > 0 || u < .22 || down ? 12 : 5); }
    if (step) this._heard(t, dt, step);

    // The very end is the same for all of them, and like nothing else in the game
    this.once('black', over, () => this._black()); if (over) this._dark(t - v.black, act);
    this._camera(t, dt, lead, e, P); this._optics(t, dt, lead, beat, e, over);
    if (this.mine) { this._camOverride = P; this._applyCameraPose(g.camera, P); g.flash?.update(dt); } else if (this.body?.dying) { const b = this.body.dying; b.x = P.x; b.y = P.y; b.z = P.z; b.roll = P.roll; }
    if (g.dead) g.voice?.update(); return t < total;
  }

  /** What each part of its body does by itself, over whatever it has been told (fright.js: Twitch). k: how much. */
  _own(t, dt, k, B, s, quiet) {
    const v = this.v, a = this.act, T = v.tw.at(t, k), tw = a.twist, add = (n, x, base = 0) => { B[n] = (B[n] ?? base) + x; }, n = (i, f) => (Math.sin(s * f * v.f[i] + v.o[i]) * .6 + Math.sin(s * f * 1.73 * v.f[i + 1] + v.o[i + 1]) * .4) * k;
    // The neck goes one way and the head tries to go the other: it is still looking at you
    add('neckPitch', T.neckPitch); add('neckYaw', T.neckYaw * (.6 + tw * .5)); add('neckRoll', T.neckRoll * (.6 + tw * .5)); add('neckLong', Math.max(0, T.neckLong) * 1.1); B.neck = (B.neck ?? 0) + .25 * k;
    B.headRoll = (B.headRoll ?? 0) * a.flip + T.headRoll * (.55 + tw * .5) - T.neckRoll * .35; add('headYaw', T.headYaw * .55 - T.neckYaw * .7); add('headPitch', T.headPitch * .5 - T.neckPitch * .8);
    add('torsoYaw', T.torsoYaw + n(3, 5) * .14 * tw); add('torsoRoll', T.torsoRoll + n(7, 4) * .08 * tw); add('torsoPitch', T.torsoPitch, .25); add('shift', T.shift); add('torsoY', T.hip, 1.15); B.mid = n(6, 11) * .2; B.low = n(8, 17) * .25 - .1;
    B.arms = { big: [T.bigPitch, T.bigRoll, T.bigElbow], top: [T.topPitch, T.topRoll, T.topElbow], mid: [T.midPitch, T.midRoll, T.midElbow], low: [T.lowPitch, T.lowRoll, T.lowElbow] }; B.jawSide = T.jawSide * .8; B.jawTwist = T.jawTwist; B.stiff = quiet ? 45 : 150;
    // A joint going that far that fast is heard
    if (k > .1 && (v.creakT -= dt) <= 0) { const j = v.tw.jerked(['headRoll', 'neckRoll', 'neckYaw', 'torsoYaw'], t - dt, t); if (j > .5) { v.creakT = .16; this.snap(Math.min(1.1, j * .8)); } }
  }
  /** Its hands and its head, by how fast they really went: air, moved out of the way. Nothing is played that did not happen. */
  _heard(t, dt, step) {
    const v = this.v, m = this.g.monster, h = this._hand; let best = null, top = 4.2; if (t < .1 || !m.body.visible) { v.been = {}; return; }
    const go = (n, x, y, z, rate, loud) => { const b = v.been[n]; if (b) { const q = Math.hypot(x - b[0], y - b[1], z - b[2]) / step; if (q > top && q < 40 && t > (b[3] || 0)) { top = q; best = [n, x, y, z, rate, loud, q]; } b[0] = x; b[1] = y; b[2] = z; } else v.been[n] = [x, y, z, 0]; };
    for (const [n, rate, loud] of LIMBS) { const e = m.rig.bones[m.rig.limb[n].tip].matrixWorld.elements; go(n, e[12], e[13], e[14], rate, loud); } go('head', this._headV.x, this._headV.y, this._headV.z, .9, .9);
    if (best && t > (v.airT || 0)) { v.airT = t + .11; v.been[best[0]][3] = t + .3; this.thing('rush', clamp(best[6] / 14, .25, .95) * best[5], best[4] * clamp(.8 + best[6] * .02, .8, 1.3), h.set(best[1], best[2], best[3]).clone()); }
  }
  /** The last of it: e, 0..1. Whatever the body was in the middle of, the face comes back. */
  _finale(e, t, P, B) {
    const v = this.v, fin = this.act.fin, g = this.g, k = ease(Math.min(1, e * 2.2)); B.neckLong = lerp(B.neckLong || 0, 1, k); B.headRoll = lerp(B.headRoll || 0, (fin === 'stare' ? .32 : .1) * this.act.flip, k); B.headYaw *= 1 - k; B.neckRoll *= 1 - k * .6; B.neckYaw *= 1 - k; B.torsoRoll *= 1 - k * .5; B.armPitchL = lerp(B.armPitchL ?? -1.2, -1.7, k); B.armPitchR = lerp(B.armPitchR ?? -1.2, -1.7, k); this.at.d = Math.max(this.at.d, .8);
    P.roll *= 1 - k * .75; if (P.y < this.F + .5) P.y = lerp(P.y, this.F + .34, k);
    B.hold = { big: this.by(-.34, .02 + .08 * k, .22, { w: k * .9, curl: .55, in: [0, .3, 0] }), top: this.by(.33, .12, .2, { w: k * .9, curl: .5, in: [0, -.2, 0] }) };
    if (fin === 'lunge') { this._gap = e < .32 ? .55 : lerp(.52, .19, ease(clamp((e - .32) / .3, 0, 1))); B.jawOpen = e < .32 ? -.25 : 1.55 * Math.min(1, (e - .32) / .1); this.once('fq', e > .02, () => { if (this.mine && !this.soft) g.audio?.hold?.(.02, 0, .03); this._shush(.05); }); this.once('climax', e >= .36, () => this._climax()); }
    else if (fin === 'maw') { this._gap = lerp(.46, .15, k); B.jawOpen = .4 + 1.25 * Math.min(1, e * 4); B.headPitch -= .35 * k; this._dim *= 1 - ease(clamp((e - .82) / .18, 0, 1)) * .8; this.once('climax', e > .06, () => this._climax()); }
    else { this._gap = lerp(.56, .235, ease(e)); B.jawOpen = -.32 + .1 * ease(clamp((e - .85) / .15, 0, 1)); this.once('fq', true, () => { if (this.mine && !this.soft) g.audio?.hold?.(.015, 0, .12); this._shush(.12); }); this.once('fb', e > .42, () => this.cry('inhale', .5, .8)); }
  }
  _climax() { const v = this.v, g = this.g; if (this.mine) g.audio?.letGo?.(); v.criedAt = this.now; v.trauma = 1.2; v.punch = 1.1; v.tear = Math.max(v.tear, .7); if (!this.cry('climax', this.soft ? .7 : 1.15, 1, { soft: this.soft ? .2 : 0 })) this.cry('last', 1); if (!g.voice?.lite) this.cry('shrill', .85, 1.12, { side: this._beside(.6) }); this.cry('guttural', .9, .85); this.thing('boom', 1.1, .85); }
  /** Whatever it was saying, it isn't. */
  _shush(fade) { const V = this.g.voice; if (V?.ctx) for (const q of V.live) if (q.set === 'kill') V.stop(q, fade); }
  /** The picture goes. If it went quietly, this is when you hear it. */
  _black() {
    const g = this.g, v = this.v; if (!this.mine) return; this._execOverlay.classList.add('over'); if (this.act.fin === 'stare') { this._climax(); v.cutT = this.now + .38; } else { this._shush(.02); this.thing('boom', 1.1, .8); if (!this.thing('crunch', 1.2, .8)) { this._playImpactThud(1.2); this._playBoneSnapSound(1); } v.cutT = this.now; }
    g.audio?.deafen?.(380, 5);
  }
  /** Nothing to see. q: seconds of it so far. It is still there. */
  _dark(q, act) {
    const v = this.v, g = this.g, S = SATED[act.who] || SATED.opportunist; if (!this.mine) return; this.once('cut', this.now >= v.cutT, () => { if (act.fin === 'stare') { this._shush(.015); this.thing('crunch', 1.2, .75); } if (!this.soft) g.audio?.hold?.(.06); });
    this.once('rest', this.now > v.cutT + .42, () => { if (act.who === 'mimic' || act.who === 'deceiver') this.cry(S[1], .5, .8, { side: this._beside(.7) }); else this.cry('feed', .62, .92, { side: this._beside(-.5) }); }); this.once('rest2', this.now > v.cutT + 1.25, () => this.snap(.6));
  }
  /** From outside it goes on a little longer: down on its haunches, and busy. */
  _feed(q, s, P, B) { const k = ease(Math.min(1, q / .5)), bob = Math.max(0, Math.sin(s * 6.1)) * Math.max(0, Math.sin(s * 1.7)); this.at.d = .78; B.torsoPitch = lerp(B.torsoPitch ?? .3, 1.35 + bob * .16, k); B.torsoY = lerp(B.torsoY ?? 1.15, .66, k); B.headPitch = .5 + bob * .3; B.headRoll = Math.sin(s * 2.3) * .5; B.jawOpen = .25 + bob * .7; B.armPitchL = -1; B.armPitchR = -.9 + bob * .5; this.once('feed', q > .25, () => this.cry('feed', 1)); }

  /** Yours is a head on a neck too: it is thrown about, it catches up, and it flinches. */
  _camera(t, dt, lead, e, P) {
    const v = this.v, k = this.kick, calm = this.calm ? .3 : 1; k.t += dt; if (k.t < .6) { const q = Math.exp(-k.t * 8) * Math.cos(k.t * 34) * calm; P.pitch += k.p * q; P.yaw += k.y * q; P.roll += k.r * q; }
    v.trauma = Math.max(0, v.trauma - dt * 1.7); const T = Math.min(1, v.trauma), a = T * T * calm, n = (f, i) => Math.sin(t * f * v.f[i] + v.o[i]) * .6 + Math.sin(t * f * 2.17 * v.f[i + 1] + v.o[i + 1]) * .4; P.pitch += n(31, 0) * .035 * a; P.yaw += n(27, 2) * .034 * a; P.roll += n(23, 4) * .06 * a; P.x += n(29, 6) * .016 * a; P.y += n(33, 8) * .02 * a;
    const back = Math.exp(-Math.max(0, t - v.criedAt) * 7) * (t - v.criedAt < 2 ? 1 : 0) * calm; P.x -= v.dx * .07 * back; P.z -= v.dz * .07 * back; P.pitch += .07 * back;                                                     // you pull away. There is nowhere to pull away to
    // The lens: drawing slowly in while you wait, thrown wide when it comes. It is the face that is near, not the picture that is big
    const want = this.calm ? 0 : (lead ? -9 * ease(clamp(t / Math.max(.4, this.act.wait), 0, 1)) : 5 + 13 * Math.exp(-Math.max(0, t - v.criedAt) * 2.6)) + (this.act.fin === 'stare' ? -10 : 9) * e; v.fovV += ((want - v.fov) * 260 - v.fovV * 24) * dt; v.fov = clamp(v.fov + v.fovV * dt, -16, 26);
    if (this.mine) { const c = this.g.camera; c.fov = this.cam0.fov + v.fov; c.updateProjectionMatrix(); }
  }
  /** What the tape and the lamp make of it. */
  _optics(t, dt, lead, beat, e, over) {
    const v = this.v, fx = this.g.fx, L = this.lamp, q = t - v.criedAt; v.tear = Math.max(0, v.tear - dt * 3.2); v.punch = Math.max(0, v.punch - dt * 2.6); if (!this.mine) return;
    if (!lead && q < .4 && q >= 0) { const k = 1 - q / .4; L.g = lerp(L.g, .92, k); L.b = lerp(L.b, .84, k); L.fill *= 1 + .9 * k; if (!this.calm) this._dim *= 1 - .5 * k * Math.max(0, Math.sin(q * 47)); } if (beat) { L.r = .82; L.g = .8; L.b = .78; L.fill *= .8; }
    if (e > 0) { this._fill.x *= 1 - e * .5; this._fill.y = -.2; L.fill *= 1 - .45 * ease(e); }                                                                                                                                 // it is inches away: stop down
    if (!fx) return; const c = this.calm ? 0 : 1; fx.tear = over ? 0 : Math.min(1, v.tear) * c; fx.punch = over ? 0 : Math.min(1, v.punch) * (this.calm ? .15 : 1); fx.burn = over ? 0 : .5 * Math.exp(-Math.max(0, q) * 9) * (q < 1 && !lead ? 1 : 0) * c;
  }

  /** Before it. v: 0..1. Returns how quickly you are turned to it. */
  _lead(act, v, t, P, B, dt) {
    const g = this.g, m = g.monster, far = Math.min(act.room, 2.6); B.jawOpen = .04; B.torsoPitch = .18; B.armPitchL = -.25; B.armPitchR = -.3; B.gripClose = -.1;
    switch (act.lead) {
      case 'face': this.at.d = .95; B.armPitchL = -1.5 * ease(Math.min(1, v * 1.6)); B.armPitchR = -.5; B.headRoll = .5 * ease(v); B.torsoPitch = .3; B.neck = .4 * v; P.pitch = .1; this.once('a', true, () => this.cry('inhale', .8)); this.once('b', v > .84, () => this.snap(.8)); B.hold = { big: this.by(-.2, -.04, .26, { w: ease(Math.min(1, v * 1.8)) * .85, curl: .35 }) }; B.neckLong = .5 * v; return 7;
      case 'tilt': { this.at.d = 1.02; const n = Math.min(3, v * 4 | 0); if (n > (this.v.n || 0)) { this.v.n = n; this.snap(.7 + n * .15); } this.v.tilt = lerp(this.v.tilt || 0, n * .52, Math.min(1, dt * 26)); B.headRoll = this.v.tilt; B.headYaw = this.v.tilt * .25; B.torsoRoll = -this.v.tilt * .12; this.once('a', true, () => this.cry('clicks', .7)); return 6; }
      case 'haul': this.at.d = .92; B.armPitchL = -1.6; B.armPitchR = -1.5; B.jawOpen = .12 + .1 * Math.sin(t * 5); B.torsoPitch = .28; B.headRoll = -.35 * v; P.roll = .16 * Math.sin(v * Math.PI); P.pitch = -.05; this.once('a', true, () => this.cry(act.who === 'mimic' ? 'call' : 'whisper', .8)); return 2.2 + v * v * 9;
      case 'above': { const q = ease(clamp((v - .55) / .3, 0, 1)); this.at.d = 1; this.at.y = 1.55 * (1 - q); B.torsoPitch = .9 * (1 - q) + .3 * q; B.headPitch = -.5 * (1 - q); B.headRoll = .9 * (1 - q); B.armPitchL = -1.1 - .5 * v; B.armPitchR = -1.4; P.pitch = .62 * Math.min(1, v * 2.4) * (1 - q); this.once('a', true, () => this.cry('clicks', .8)); this.once('b', v > .55, () => g.audio?.whoosh?.(m.pos)); this.once('c', q > .95, () => this.hit(1.1, { wet: true })); return 6; }
      // The wrong way up. It lets itself down until its eyes are where yours are, and only the head turns over
      case 'hang': {
        const come = ease(Math.min(1, v * 2.1)), n = Math.min(5, Math.max(0, (v - .46) / .1 | 0)); this.at.flip = 1; this.at.top = (g.world?.ceilAt?.(act.x, act.z) ?? 4.4) - this.F; this.at.d = .98 - .1 * v; B.torsoY = lerp(.55, 1.17, come); B.torsoPitch = lerp(1.2, .1, come); B.neckLong = 1.1 * come; B.jawOpen = -.3 + .1 * v; B.armPitchL = -2.5 - .2 * v; B.armPitchR = -2.8; B.elbowPitchL = -.1; B.elbowPitchR = -.2; B.armRollL = -.8; B.armRollR = .95; B.gripClose = .1;
        if (n > (this.v.n || 0)) { this.v.n = n; this.snap(.5 + n * .12); } this.v.tilt = lerp(this.v.tilt || 0, n / 5 * Math.PI, Math.min(1, dt * 24)); B.headRoll = this.v.tilt; this.v.show = clamp(v * 3, 0, 1); this.v.near = .74 - .14 * v; P.pitch = .5 * (1 - come);
        this.once('a', true, () => { g.foley?.play('claw-panel', { x: act.x, y: this.F + this.at.top, z: act.z }, 1); if (this.mine) g.audio?.hold?.(.12); }); this.once('b', v > .3, () => this.cry('inhale', .55, .8)); return 6;
      }
      case 'gone': { const near = v > .72; this.at.d = near ? .95 : far; this._dim = v > .5 && !near ? 0 : v > .46 && v <= .5 ? .4 : 1; if (this.mine) this._execOverlay.classList.toggle('dark', v > .5 && !near); B.torsoPitch = near ? .35 : .05; B.headRoll = near ? .7 : .25; this.once('a', v > .5, () => { g.audio?.click?.(); this.cry('inhale', .7); }); this.once('b', near, () => this.snap(1)); return 7; }
      case 'pool': this.at.d = .92; m.U.uMelt.value = m.form.melt = 1; P.pitch = -.85 * ease(v); P.y -= .05 * v; this.once('a', true, () => g.goo?.pool?.(act.x + this.v.dx * .8, act.z + this.v.dz * .8, .9)); this.once('b', v > .3, () => this.cry('throat', .8)); return 5;
      // Your foot is in it. It closes over the shoe, you look down, and it comes straight up into your face
      case 'leap': {
        const down = ease(clamp(v / .28, 0, 1)), q = ease(clamp((v - .46) / .3, 0, 1)); m.U.uMelt.value = m.form.melt = 1 - q; m.U.uShudder.value = .5 * (1 - q) * down;
        this.at.d = .5 + .42 * q; this.at.y = .34 * Math.sin(q * Math.PI); P.pitch = -1.02 * down * (1 - q) + .16 * q; P.y -= .07 * down * (1 - q); P.roll = Math.sin(t * 46) * .05 * q;
        B.torsoPitch = .75 * (1 - q) + .3 * q; B.torsoY = .8 + .35 * q; B.armPitchL = -1.75 * q - .2; B.armPitchR = -1.6 * q - .2; B.armRollL = -.5 * q; B.armRollR = .5 * q; B.jawOpen = .05 + 1.35 * q; B.neck = .5 * q; B.gripClose = -.5 * q;
        this.once('a', true, () => { g.audio?.squelch?.(m.pos, 1, 2.6); g.goo?.pool?.(act.x, act.z, 1.1); }); this.once('b', v > .46, () => { g.audio?.whoosh?.(m.pos); this.scream(1); }); this.once('c', q > .9, () => this.hit(1.7, { wet: true, dir: -1 })); return q > 0 ? 22 : 12;
      }
      // At the far end, and then not at the far end. It has all the time there is, until the last yard
      case 'slow': {
        const start = Math.max(1.5, far), n = 5, walk = Math.min(1, v / .86) * n, i = Math.min(n - 1, walk | 0), q = ease(clamp((walk - i) / .42, 0, 1)), rush = ease(clamp((v - .9) / .1, 0, 1)); this.at.d = lerp(lerp(start, 1.2, (i + q) / n), .82, rush); this.at.s = Math.sin(i * 2.4) * .07 * (1 - rush);
        for (let k = 0; k < n; k++) this.once('st' + k, walk > k + .3, () => { this.thing('boom', .22 + k * .07, 1.3); g.audio?.monsterStep?.(m.pos, start - k * .3); }); this.once('hush', this.mine && !this.soft, () => g.audio?.hold?.(.34, 0, .5));
        // Every step goes through it from the feet up, late. The head doesn't take part: that stays level, and on you
        const heave = Math.sin(Math.min(1, (walk - i) / .7) * Math.PI) * (i & 1 ? 1 : -1); B.torsoRoll = heave * .2; B.torsoYaw = -heave * .22; B.torsoPitch = .3 + Math.abs(heave) * .14; B.headRoll = .75 * ease(v) * (i & 1 ? 1 : .8); B.headPitch = -.12; B.armPitchL = -.15 - .5 * rush - heave * .3; B.armPitchR = -.2 - 1.2 * rush + heave * .35; B.neckLong = .5 * v; B.jawOpen = -.3 + .5 * v * v; P.pitch = clamp(Math.atan2(Math.max(0, this.v.high ?? .5), this.at.d) - .1, 0, .6) * (v < .6 ? 1 : .6);
        this.v.show = v > .6 ? (v - .6) / .3 : .001; this.v.near = lerp(1, .58, v); this.once('r', v > .9, () => this.thing('rush', 1, .8)); return 3;
      }
      // One ear. You look. The other ear
      case 'behind': {
        const one = v > .16, two = v > .55, home = v > .74, c = Math.cos(this.v.yaw), z = Math.sin(this.v.yaw), ear = d => ({ x: P.x + c * d * act.flip, y: P.y, z: P.z - z * d * act.flip }); this.at.d = home ? .86 : 1.5; m.body.visible = home || !this.mine; this.v.turn = one && !home ? 1.75 * act.flip : 0; this.v.show = home ? 1 : 0;
        this.once('hush', this.mine && !this.soft, () => g.audio?.hold?.(.12, 0, .2)); this.once('a', v > .02, () => this.cry('ragged', .9, .95, { dry: false, ...this._at(ear(.4)) })); this.once('b', two, () => this.cry(act.who === 'mimic' ? 'call' : 'whisper', 1, .85, { side: ear(-.5) })); this.once('c', home, () => { this.thing('rush', .8, 1.1); this.snap(1); });
        B.neckLong = home ? .8 : 0; B.headRoll = .6; B.armPitchL = home ? -1.4 : -.2; B.torsoPitch = .35; P.pitch = .08; P.roll = one && !home ? -.06 : .04; return home ? 15 : 5;
      }
      // Across, and across, nearer each time
      case 'dash': {
        const n = 3, i = Math.min(n - 1, v * n | 0), q = clamp((v * n - i) / .5, 0, 1), way = (i & 1 ? 1 : -1) * act.flip, last = i === n - 1, d = lerp(far, 1, i / (n - 1)); let wide = this.v.wide; if (wide === undefined) { wide = 1.5; while (wide > .3 && (g.world.collides(act.x + this.v.dx * far + this.v.dz * wide, act.z + this.v.dz * far - this.v.dx * wide, .3) || g.world.collides(act.x + this.v.dx * far - this.v.dz * wide, act.z + this.v.dz * far + this.v.dx * wide, .3))) wide -= .15; this.v.wide = wide; }
        this.at.d = last ? lerp(d, .84, ease(q)) : d; this.at.s = (last ? lerp(-wide, 0, ease(q)) : lerp(-wide, wide, q)) * way; const there = last || q > 0 && q < .98; m.body.visible = there; this._dim = there ? 1 : .22; for (let k = 0; k < n; k++) this.once('d' + k, v * n >= k, () => { this.thing('rush', .9 + k * .15, 1.15 - k * .15); if (k) this.thing('boom', .25 + k * .15, 1.4); });
        this.v.turn = last ? 0 : clamp(Math.atan2(this.at.s, d), -.5, .5) * -.55; B.torsoPitch = .95 - .5 * (last ? q : 0); B.torsoY = .85; B.torsoYaw = way * .5; B.torsoRoll = way * .35; B.headYaw = -way * .6; B.armPitchL = -1.5 + way * .8 * Math.sin(q * 6); B.armPitchR = -1.5 - way * .8 * Math.sin(q * 6); B.jawOpen = .3; this.once('a', true, () => this.cry('snarl', .7, 1.1)); this.v.show = last ? q : 0; return 12;
      }
      // It is there. It is screaming. You can't hear it
      case 'silent': {
        const here = v > .1, open = ease(clamp((v - .32) / .22, 0, 1)) * (1 - ease(clamp((v - .84) / .12, 0, 1))); this._dim = here ? 1 : 0; m.body.visible = here; this.at.d = .95 - .1 * v; this.v.show = 1; this.v.near = lerp(.66, .46, v); if (this.mine) this._execOverlay.classList.toggle('dark', !here);
        this.once('hush', true, () => { if (this.mine) { g.audio?.hold?.(this.soft ? .3 : .004, 0, .02); this._shush(.02); } }); B.jawOpen = -.32 + 1.75 * open; B.headPitch = -.12 * open; B.headRoll = .22 * Math.sin(v * 3); B.torsoPitch = .3; B.armPitchL = -.3 - .5 * open; B.armPitchR = -.3 - .5 * open; B.neckLong = .35 + .5 * open; m.U.uShudder.value = .05 + .5 * open; B.jawTwistBy = open; return 14;
      }
      // Only in the parts of the picture that have gone wrong
      case 'signal': {
        const w = [[.12, .24], [.4, .56], [.74, 1.01]], i = w.findIndex(q => v >= q[0] && v < q[1]), on = i >= 0; m.body.visible = on; this.at.d = [far, lerp(far, .95, .55), .88][on ? i : 0]; this.v.show = on && i === 2 ? 1 : 0; this.v.near = .56; this._dim = on ? 1 : .55; if (on) this.v.tear = Math.max(this.v.tear, (i === 2 ? .35 + .5 * (1 - v) : .8));
        for (let k = 0; k < 3; k++) this.once('s' + k, v >= w[k][0], () => { g.audio?.pop?.(m.pos); this.cry(['clicks', 'snarl', 'inhale'][k], .55 + k * .1, [1.3, .7, .9][k]); this.snap(.4 + k * .2); }); B.headRoll = [.1, -.7, .5][Math.max(0, i)]; B.torsoPitch = [.05, .3, .35][Math.max(0, i)]; B.armPitchL = [-.1, -1.9, -1.3][Math.max(0, i)]; B.armPitchR = [-.1, -.3, -1.5][Math.max(0, i)]; B.jawOpen = [.05, .3, .1][Math.max(0, i)]; return 9;
      }
      default: this.at.d = act.type === 'ANKLE_DRAG' ? Math.min(2.1, act.room) : .8; if (act.type === 'ENGULF') m.U.uMelt.value = m.form.melt = 1; return 24;
    }
  }

  // ── It comes up out of the floor an arm's length away, looks at you, and closes over your head ──
  ENGULF(u, s, P, B, act) {
    const m = this.g.monster, way = act.way || 0, rise = Math.min(1, u / .3), snapAt = way === 1 ? Math.max(0, 1 - Math.abs(u - .37) / .022, 1 - Math.abs(u - .44) / .022) : 0, open = Math.max(snapAt * .7, clamp((u - .46) / (way === 2 ? .24 : .14), 0, 1)), close = clamp((u - .58) / .2, 0, 1); this._dim = 1 - .95 * ease(clamp((close - .55) / .4, 0, 1)); B.gullet = Math.min(1.15, open * 1.15) * (1 + .12 * Math.sin(s * 17)) * (1 - .8 * ease(clamp((close - .8) / .2, 0, 1))); { const L = this.lamp; L.g = lerp(L.g, .34, open); L.b = lerp(L.b, .26, open); L.fill *= 1 + .7 * open; this._fill.lerp(this._hand.set(0, -.22, -.3), open); }                      // the light goes in with you
    m.U.uMelt.value = m.form.melt = 1 - ease(rise); this.at.d = .92 - .2 * rise - .2 * close * close;
    B.torsoPitch = .12 + open * .34; B.torsoY = 1.15 - .12 * open; B.headPitch = -.1 - open * .35; B.headRoll = u < .46 ? Math.sin(u * 14) * .4 : Math.sin(s * 50) * .08; B.jawOpen = .04 + open * 1.5; B.shift = Math.sin(u * 9) * .08 * (1 - open);
    B.armPitchL = -1.7 * open - .1; B.armPitchR = -1.4 * clamp((u - .5) / .16, 0, 1) - .1; B.armRollL = -.6 + close * .9; B.armRollR = .6 - close * .9; B.elbowPitchL = -.5 - close * .7; B.elbowPitchR = -.4 - close * .8;
    const from = act.lead === 'pool' ? -.85 : -.75; P.pitch = from * (1 - rise) + .2 * rise - close * .1; P.roll = Math.sin(s * 40) * .05 * open; P.y += .16 * close;
    this.once('up', rise > .05, () => { this.g.audio?.squelch?.(m.pos, 1, 2.4); if (act.lead === 'sudden') this.cry('throat', .8); }); this.once('look', u > .33, () => this.snap(.9));
    if (snapAt > .4) B.neckLong = snapAt; this.once('bit1', way === 1 && u > .37, () => { this.snap(1); this.thing('snarl', .8); }); this.once('bit2', way === 1 && u > .44, () => { this.snap(1); this.v.trauma = .7; });                         // two false starts
    if (way === 2) { B.torsoRoll = Math.sin(u * 7) * .4; B.headRoll += (u < .5 ? 1 : .2) * .9 * ease(rise); }                                                                                                                  // or with its head on upside down, nearly
    if (open > .1) B.hold = { big: this.by(-.3, .05 - close * .1, .12, { w: open * .8, curl: .6 }), top: this.by(.3, .1, .1, { w: open * .8, curl: .6 }) };
    this.once('climax', close > .42, () => this._climax()); this.once('shut', close > .9, () => this.hit(1.6, { wet: true, cls: 'swallowed' })); this.once('gulp', u > .87, () => this.g.audio?.squelch?.(m.pos, 1, 3));
  }
  // ── Off the floor by the neck ──
  CHOKE_HANG(u, s, P, B, act) {
    // way 0: both hands. 1: one is plenty, and the others go over your face while it holds you there. 2: it shakes you
    const way = act.way || 0; this.at.d = .76;
    if (u < .16) { const p = u / .16; P.pitch = .14 * p; P.roll = Math.sin(s * 60) * .09; B.torsoPitch = .35; B.headPitch = .1; B.headRoll = Math.sin(s * 35) * .3; B.jawOpen = .3; B.armPitchL = -1.6 * Math.min(1, p * 1.7); B.armPitchR = -1.55 * p; B.armRollL = -.18; B.armRollR = .18; B.elbowPitchL = -.45; B.elbowPitchR = -.45; this.once('grab', p > .55, () => this.hit(.9, { wet: true })); }
    else if (u < .56) {
      const p = (u - .16) / .4, lift = Math.sin(p * Math.PI * .5) - Math.exp(-((p - .45) ** 2) / .006) * .16;                                                              // up, a slip, and up again
      P.x += Math.sin(s * 48) * .03; P.z += Math.cos(s * 44) * .03; P.y += lift * .55; P.yawAdd = Math.sin(s * 32) * .07; P.pitch = -.34 * lift + Math.sin(s * 40) * .05; P.roll = Math.sin(s * 24) * .13;
      B.torsoPitch = -.14 * lift; B.torsoY = 1.15 + lift * .14; B.headPitch = -.5 * lift; B.headRoll = Math.sin(s * 6) * .3 + p * .7; B.jawOpen = p < .3 ? .25 : .95; B.armPitchL = -2.1; B.armPitchR = -2.1 + Math.max(0, Math.sin(p * 9)) * .5; B.armRollL = .12; B.armRollR = -.12; B.elbowPitchL = -.35; B.elbowPitchR = -.35; B.torsoYaw = -.25 * p;
      if (way === 2) { const k = Math.max(0, Math.sin(p * Math.PI * 5)) * (p < .8 ? 1 : 0), side = Math.floor(p * 5) & 1 ? 1 : -1; P.x += this.v.dz * .13 * k * side; P.z -= this.v.dx * .13 * k * side; P.roll += .24 * k * side; P.yawAdd += .13 * k * side; B.torsoYaw += .5 * k * side; for (let i = 0; i < 3; i++) this.once('sh' + i, p > .1 + i * .4 * .6, () => { this.v.trauma = Math.max(this.v.trauma, .75); this.thing('boom', .5, 1.2); }); }
      this.once('blood', p > .12, () => this.mine && this._execOverlay.classList.add('blood-active')); this.once('slip', p > .45, () => this.snap(1));
    } else if (u < .66) { const p = (u - .56) / .1; this.once('neck', true, () => this.hit(1.7, { bone: true, cls: 'crack-active', dir: act.flip })); P.y += .55; P.roll = ease(p) * 1.42; P.pitch = -.34 + p * .68; B.torsoPitch = .25; B.headPitch = .2; B.headRoll = -.8; B.jawOpen = .95; B.armPitchL = -1.6; B.armPitchR = -2.2; B.armRollL = -.55; B.armRollR = .45; B.torsoYaw = .5 * p; }
    else { const p = Math.min(1, (u - .66) / .16), f = p * p; P.y = this.F + (this.g.eye + .55) * (1 - f) + .13 * f; P.pitch = .34 * (1 - f) + .22 * f; P.roll = 1.42 * (1 - f) + 1.28 * f; B.torsoPitch = .48; B.headPitch = .55; B.headRoll = .68; B.jawOpen = .38; B.armPitchL = -.45; B.armPitchR = -.45; B.elbowPitchL = -.3; B.elbowPitchR = -.3; this.at.d = .76 + clamp((u - .8) / .2, 0, 1) * .15; this.once('floor', p >= .92, () => this.hit(1.6, { cls: 'dropped-active' })); }
    if (u < .66) { const k = Math.min(1, u / .1), feel = way === 1 && u > .16; B.hold = { big: this.by(-.13, -.27, .16, { w: k, curl: .85, in: [this.v.dz * .4, .1, -this.v.dx * .4] }) }; B.hold.top = feel ? this.by(.12 + .06 * Math.sin(s * 5), .02 + .09 * Math.sin(s * 3.1), .3, { w: .85, curl: .25 + .3 * Math.sin(s * 7) }) : this.by(.14, -.25, .16, { w: k, curl: .85 }); if (feel) B.hold.mid = this.by(.2, -.12 + .06 * Math.sin(s * 4.3), .3, { w: .7, curl: .4 + .3 * Math.sin(s * 6) }); }
  }
  // ── Down, up, and down again ──
  SKULL_SLAM(u, s, P, B, act) {
    // way 0: twice. 1: three times, the first two quick. 2: it thinks about it, with your head in its hand, before the second
    const way = act.way || 0; this.at.d = .8; const E = this.g.eye, F = this.F; if (u < .64) B.hold = { big: this.by(-.07, .16, .2, { w: Math.min(1, u / .1) * .95, curl: .75, in: [-this.v.dx, -.5, -this.v.dz] }), top: this.by(.24, -.02, .2, { w: Math.min(1, u / .14) * .8, curl: .7 }) };
    if (way === 2 && u > .38 && u < .64) u = u < .54 ? .38 + (u - .38) * .1 : .396 + (u - .54) * 2.44;
    if (u < .16) { const p = u / .16; B.torsoPitch = .4 - .5 * Math.sin(p * Math.PI) * .5; B.headPitch = .15; B.headRoll = -.5; B.jawOpen = .2 + p * .7; B.armPitchL = -1.55 * Math.min(1, p * 1.5); B.armPitchR = -1.55 * p; B.armRollL = .22; B.armRollR = -.22; B.elbowPitchL = -.75; B.elbowPitchR = -.75; P.y += .06 * p; }
    else if (u < .38) { const p = (u - .16) / .22, d = p < .55 ? (p / .55) ** 2 : 1 - (p - .55) / .45 * .72; P.y = F + E * (1 - d) + .18 * d; P.pitch = -d * .95; P.roll = d * .38; B.torsoPitch = .35 + d * .75; B.torsoY = 1.15 - d * .35; B.headPitch = .3; B.jawOpen = .88; B.armPitchL = -1.55 + d * .65; B.armPitchR = -1.45 + d * .5; B.torsoYaw = d * .3; if (way === 1) { const j = p > .55 ? Math.sin((p - .55) / .45 * Math.PI * 2) : 0; if (j < 0) { P.y = lerp(P.y, F + .2, -j); B.torsoPitch += -j * .4; } this.once('half', p > .88, () => this.hit(1.2, { wet: true, dir: -act.flip })); } this.once('one', p >= .52, () => this.hit(1.45, { cls: 'blood-active', dir: act.flip })); }
    else if (u < .64) { const p = (u - .38) / .26, d = p < .6 ? (p / .6) ** 3 : 1; P.y = F + E * .72 * (1 - d) + .12 * d; P.pitch = .15 * (1 - d) - .65 * d; P.roll = -d * 1.15; B.torsoPitch = .3 + d * .85; B.torsoY = 1.15 - d * .42; B.headPitch = .4; B.headRoll = .75; B.jawOpen = .98; B.armPitchL = -1.6 + d * .8; B.armPitchR = -1.8 + d; B.torsoYaw = -.35 * d; this.once('two', p >= .56, () => this.hit(1.75, { bone: true, cls: 'crack-active', dir: -act.flip })); }
    else { const p = (u - .64) / .36, q = ease(clamp((p - .1) / .3, 0, 1)); P.y = F + .13 + .06 * q; P.pitch = lerp(-.65, .34, q); P.roll = lerp(-1.15, -.62, q); B.torsoPitch = 1.15 * (1 - p) + .28 * p; B.torsoY = .73 * (1 - p) + 1.15 * p; B.headPitch = .55; B.headRoll = -.65 - Math.max(0, p - .5) * .8; B.jawOpen = .45; B.armPitchL = -.5; B.armPitchR = -.5; this.once('rec', true, () => this.mine && this._execOverlay.classList.add('dropped-active')); this.once('cock', p > .52, () => this.snap(1)); }
  }
  // ── By the feet ──
  ANKLE_DRAG(u, s, P, B, act) {
    // way 0: hand over hand. 1: half way it stops, and lets you think. Then all the rest at once. 2: up your legs, on its belly
    const E = this.g.eye, F = this.F, far = Math.min(2.1, act.room), way = act.way || 0;
    if (u < .18) { const p = (u / .18) ** 2; P.y = F + E * (1 - p) + .16 * p; P.pitch = p * .38; P.roll = -p * .28; this.at.d = ['slow', 'gone', 'dash'].includes(act.lead) ? lerp(.86, far, ease(Math.min(1, u / .15))) : far; B.torsoPitch = .55; B.headPitch = .45; B.jawOpen = .2; B.armPitchL = -1.2; B.armPitchR = -1; this.once('fall', p >= .88, () => this.hit(1.5)); }
    else if (u < .62) {
      let p = (u - .18) / .44; if (way === 1) p = p < .4 ? p * 1.1 : p < .72 ? .44 + (p - .4) * .06 : .46 + (p - .72) * 1.93; const q = p + Math.sin(p * Math.PI * 6) * .035, d = lerp(far, .68, clamp(q, 0, 1)); this.at.d = d;                                             // hand over hand: it comes in heaves
      P.y = F + .16 + Math.abs(Math.sin(s * 36)) * .035; P.pitch = .38 + p * .22 + Math.sin(s * 30) * .05; P.roll = -.28 + Math.cos(s * 28) * .11; P.yawAdd = Math.sin(s * 22) * .07;
      B.torsoPitch = .68 + Math.sin(p * Math.PI * 6) * .12; B.torsoY = 1.05; B.headPitch = .45; B.headRoll = Math.sin(s * 8) * .55; B.jawOpen = p > .12 ? .9 : .3; B.armPitchL = -1.45 + Math.sin(p * Math.PI * 6) * .45; B.armPitchR = -1.45 - Math.sin(p * Math.PI * 6) * .45; B.shift = Math.sin(p * Math.PI * 6) * .08;
      if (way === 1) { const still = u > .356 && u < .497; if (still) { P.y = F + .16; P.roll = -.28; P.yawAdd = 0; P.pitch = .3; B.jawOpen = .08; B.headRoll = .9; } this.once('stop', still, () => { if (this.mine && !this.soft) this.g.audio?.hold?.(.05); this._shush(.1); }); this.once('go2', u >= .497, () => { if (this.mine) this.g.audio?.letGo?.(); this.thing('rush', 1, .75); }); }
      if (way === 2) { B.torsoPitch += .35; B.torsoY = .7; B.armPitchL -= .4; B.neckLong = .6; B.torsoRoll = Math.sin(p * Math.PI * 6) * .35; } const g1 = Math.max(0, Math.sin(p * Math.PI * 3)), g2 = Math.max(0, -Math.sin(p * Math.PI * 3)); B.hold = { big: this.by(-.24, -.04, .5, { w: g1 * .85, curl: .8 }), top: this.by(.22, -.02, .46, { w: g2 * .85, curl: .8 }) };
      for (let i = 0; i < 3; i++) this.once('h' + i, p > .14 + i * .33, () => this.hit(.6 + i * .15, { wet: true, dir: i & 1 ? 1 : -1 }));
    } else if (u < .78) { this.at.d = .58; B.torsoPitch = 1.28; B.torsoY = .62; B.headPitch = .25; B.headRoll = -.45; B.jawOpen = 1; B.armPitchL = -1.65; B.armPitchR = -1.65; P.y = F + .15; P.pitch = .58; P.roll = Math.sin(s * 55) * .28; this.once('bite', true, () => this.hit(1.7, { bone: true, wet: true, cls: ['blood-active', 'crack-active'], dir: act.flip })); }
    else { const p = (u - .78) / .22; this.at.d = .62; B.torsoPitch = 1.28 - p * .8; B.torsoY = .62 + p * .4; B.headPitch = .3; B.headRoll = -.45 + p; B.jawOpen = .35; B.armPitchL = -1; B.armPitchR = -.6; P.y = F + .12; P.pitch = .6 * (1 - p) + .18 * p; P.roll = 1.36 * ease(p); this.once('rec', true, () => this.mine && this._execOverlay.classList.add('dropped-active')); }
  }
  // ── All four hands ──
  JAW_RIP(u, s, P, B, act) {
    // way 0: blows, with gaps between them. 1: it takes hold of your face in both hands and pulls. 2: all four at once, never two together
    const way = act.way || 0; this.at.d = .72;
    if (u < .58) {
      const p = u / .58, beat = s * (way === 2 ? 5.6 : 4.1) * act.pitch, k = Math.pow(Math.max(0, Math.sin(beat * Math.PI)), .5) * (Math.floor(beat) & 1 ? 1 : -1) * (way === 1 ? .18 + .5 * Math.max(0, p - .6) : 1); P.pitch = .18 + Math.sin(s * 42) * .1; P.roll = Math.cos(s * 38) * .12 + k * .13;                 // blows with gaps between them, not a buzz
      B.torsoPitch = .32; B.headPitch = .15; B.headRoll = k * .5; B.jawOpen = p < .16 ? .35 : .95; B.torsoYaw = k * .45; B.armPitchL = -1.65 + k * .6; B.armPitchR = -1.65 - k * .6; B.armRollL = -.3 + k * .25; B.armRollR = .3 + k * .25; B.elbowPitchL = -.55; B.elbowPitchR = -.55;
      if (way === 1) { const pull = ease(clamp((p - .35) / .6, 0, 1)); B.hold = { big: this.by(-.17 - .13 * pull, -.07, .17, { w: Math.min(1, p * 6), curl: .7, in: [this.v.dz * .5, .3, -this.v.dx * .5] }), top: this.by(.17 + .13 * pull, -.03, .17, { w: Math.min(1, p * 6), curl: .7 }) }; P.roll += Math.sin(s * 9) * .05 * pull; B.neckLong = .4 + .4 * pull; }
      else { const hitL = Math.max(0, k), hitR = Math.max(0, -k); B.hold = { big: this.by(-.3 + .42 * hitL, -.02, .3, { w: hitL * .9, curl: .5 }), top: this.by(.3 - .42 * hitR, .06, .28, { w: hitR * .9, curl: .45 }) }; if (way === 2) B.hold.mid = this.by(.1 - .2 * hitL, -.18, .3, { w: hitL * .8, curl: .5 }); const b = Math.floor(beat); if (b !== this.v.beatN && p > .08) { this.v.beatN = b; this.v.trauma = Math.min(1, this.v.trauma + .3); this.thing('boom', .34, 1.35); } }
      this.once('r1', p > .26, () => this.hit(1.1, { bone: true, cls: 'blood-active', dir: 1 })); this.once('r2', p > .47, () => this.hit(.8, { wet: true, dir: -1 })); this.once('r3', p > .7, () => this.hit(1.55, { bone: true, wet: true, cls: 'crack-active', dir: 1 }));
    } else { const p = (u - .58) / .42, b = p < .45 ? (p / .45) ** 2 : 1 - Math.abs(Math.sin((p - .45) * Math.PI * 2.5)) * .18 * (1 - p); P.y = this.F + this.g.eye * (1 - b) + .13 * b; P.pitch = .22 * b; P.roll = 1.32 * b; B.torsoPitch = .45; B.headPitch = .52; B.headRoll = .72; B.jawOpen = .42; B.armPitchL = -.5; B.armPitchR = -.5; this.once('floor', p > .44, () => this.hit(1.6, { cls: 'dropped-active' })); }
  }

  // ==========================================================================
  // SOUNDS THAT ARE NOT ITS VOICE (gloo-voice.js has that; the scream here is for when that isn't ready)
  // ==========================================================================
  /** You hear your own death at full volume, even in a blackout. */
  _wake() { try { const c = this._getAudioContext(), p = this.g?.audio?.master?.gain; if (p) { p.cancelScheduledValues(c.currentTime); p.setTargetAtTime(.9, c.currentTime, .02); } } catch { /* no audio */ } }
  _getAudioContext() {
    this.g?.audio?.init?.();
    const ctx = this.g?.audio?.ctx || this._fallbackCtx || new (window.AudioContext || window.webkitAudioContext)();
    this._fallbackCtx = ctx;
    if (ctx.state === 'suspended') ctx.resume();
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
      out.connect(this.g?.audio?.fright || this.g?.audio?.vol || ctx.destination);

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
      gain.connect(this.g?.audio?.fright || this.g?.audio?.vol || ctx.destination);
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
      gain.connect(this.g?.audio?.fright || this.g?.audio?.vol || ctx.destination);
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
        /* There is no viewfinder while it has you: only what is in front of it */
        body.in-execution #hud, body.in-execution #mobile-ui { opacity: 0 !important; pointer-events: none !important; transition: opacity .12s; }
        .exec-veil { position: fixed; inset: 0; z-index: 40; pointer-events: none; opacity: 0; background: radial-gradient(ellipse at 50% 52%, rgba(10,2,2,0) 18%, rgba(8,1,1,.62) 58%, rgba(0,0,0,.97) 100%); }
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
          background: radial-gradient(circle at 50% 45%, rgba(90,0,0,0) 38%, rgba(80,3,3,0.24) 70%, rgba(20,0,0,0.82) 100%);
          transition: opacity 0.15s ease-out;
        }
        .exec-overlay.blood-active .exec-blood {
          opacity: 1;
        }
        .exec-cracks {
          position: absolute;
          inset: 0;
          opacity: 0;
          width: 100%; height: 100%;
        }
        .exec-overlay.crack-active .exec-cracks {
          opacity: 0.4; animation: exec-crack .5s ease-out;
        }
        @keyframes exec-crack { 0% { opacity: 1; } 100% { opacity: .4; } }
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
      <canvas class="exec-cracks" width="640" height="360"></canvas>
      <div class="exec-black"></div>
      <div class="exec-rec">● REC</div>
    `;
    document.body.appendChild(this._execOverlay); this._veilEl = document.createElement('div'); this._veilEl.className = 'exec-veil'; document.body.appendChild(this._veilEl);
  }
  /** Broken where you landed on it, and not twice the same. */
  _crack() {
    const c = this._execOverlay?.querySelector('.exec-cracks'), x = c?.getContext('2d'); if (!x) return; const r = dice(this.act.seed ^ 77), W = c.width, H = c.height, ox = W * (.25 + r() * .5), oy = H * (.25 + r() * .5); x.clearRect(0, 0, W, H); x.lineCap = 'round'; const rays = [], n = 9 + (r() * 6 | 0);
    const line = (a, b, w, k) => { x.lineWidth = w + 1; x.strokeStyle = `rgba(0,0,0,${.6 * k})`; x.beginPath(); x.moveTo(a[0] + 1, a[1] + 1); x.lineTo(b[0] + 1, b[1] + 1); x.stroke(); x.lineWidth = w; x.strokeStyle = `rgba(225,232,235,${.75 * k})`; x.beginPath(); x.moveTo(a[0], a[1]); x.lineTo(b[0], b[1]); x.stroke(); };
    for (let i = 0; i < n; i++) { let a = (i + r() * .7) / n * 6.283, p = [ox, oy], d = 0; const far = 60 + r() * r() * 520, pts = [p]; while (d < far) { const l = 12 + r() * 34; a += (r() - .5) * .42; const q = [p[0] + Math.cos(a) * l, p[1] + Math.sin(a) * l]; line(p, q, .5 + 1.1 * (1 - d / far), 1 - d / far * .6); if (r() < .16) line(q, [q[0] + Math.cos(a + 1) * l * 1.6, q[1] + Math.sin(a + 1) * l * 1.6], .5, .5); p = q; pts.push(p); d += l; } rays.push(pts); }
    for (let k = 1; k < 4; k++) for (let i = 0; i < n; i++) { const a = rays[i][k], b = rays[(i + 1) % n][k]; if (a && b && r() < .75 - k * .15) line(a, b, .6, .55); } x.fillStyle = 'rgba(235,240,240,.5)'; x.beginPath(); x.arc(ox, oy, 5, 0, 7); x.fill();
  }

  // ══════════════════════════════════════════════════════════════════════════════
  // AFTERWARDS
  // ══════════════════════════════════════════════════════════════════════════════
  /**
   * You wake up, or you were standing near enough. k: 1 it was you; less, it was somebody else. It takes about half a minute to
   * leave you alone, and none of it touches what your hands and feet do.
   */
  shake(act, k = 1) {
    const g = this.g, r = dice(act.seed ^ 0x51ED27); this.shaken = { act, k, t: 0, n: 0, len: 22 + r() * 14, echo: 2.2 + r() * 2.5, far: 6 + r() * 4, word: 12 + r() * 6, steps: 17 + r() * 5 }; if (k >= 1) { g.audio?.deafen?.(this.soft ? 1400 : 420, 9); this._veil(1); } this._dirge(.8 * k); g.scares?.aftershock?.(this.shaken.len * .8); g.stressSystem?.add?.(34 * k); this._ringing(k);
  }
  _veil(o) { if (this._veilEl) this._veilEl.style.opacity = o ? o.toFixed(3) : 0; }
  /** Called from stress.js, for as long as you are alive. */
  recover(dt) {
    const S = this.shaken; if (!S || this.mine) return; const g = this.g; if (g.waiting) return; S.t += dt; const t = S.t, quiet = g.rules?.hush, once = (n, at, fn) => { if (t > at && !(S.n & n)) { S.n |= n; fn(); } };
    if (S.k >= 1 && ((S.vT = (S.vT || 0) - dt) <= 0)) { S.vT = .05; const beat = Math.pow(Math.max(0, Math.sin(t * 6.4)), 6) * .1; this._veil(Math.max(0, 1 - t / 8) ** 1.4 * .92 + beat * Math.max(0, 1 - t / 14)); }
    const c = g.camera.position, say = (v, d0, d1, a, rate, back) => { const q = g.scares?.spot?.(d0, d1, back); if (q && !quiet) g.voice?.play({ v, i: S.act.take, r: rate, a, x: q.x, z: q.z }, q.d); };
    // You hear it again. It isn't there
    once(1, S.echo, () => { if (S.k < 1) return; g.voice?.play({ v: CRY[S.act.type], i: S.act.take, r: .52, a: .06, x: c.x, z: c.z }, 0, { dry: true, soft: .5 }); g.stressSystem?.add?.(12); if (g.fx && !g.settings?.reduced) { g.fx.tear = .45; S.tear = .16; } });
    if (S.tear > 0 && (S.tear -= dt) <= 0 && g.fx) g.fx.tear = 0;
    once(2, S.far, () => say('linger', 14, 28, 1.3, .9)); once(4, S.word, () => { say(SATED[S.act.who]?.[1] || 'breath', 9, 18, 1, .95, true); g.scares?.e_lamp?.(); }); once(8, S.steps, () => say('drag', 12, 24, 1.1, .8));
    if (t > S.len) { this.shaken = null; this._veil(0); this._dirge(0); }
  }
  /** Blood in your ears. */
  _ringing(k) { const a = this.g.audio, x = a?.ctx; if (!x || this.soft) return; const t = x.currentTime, g = x.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.011 * k, t + .3); g.gain.setTargetAtTime(0, t + 1.5, 2.2); g.connect(a.fright); for (const f of [5870, 6010]) { const o = x.createOscillator(); o.frequency.value = f; o.connect(g); o.start(t); o.stop(t + 12); o.onended = () => g.disconnect(); } }
  /** The nearest this ship comes to music: four notes that are nearly one, under everything, going slowly out of tune. level 0: let it die. */
  _dirge(level) {
    const a = this.g?.audio, x = a?.ctx; if (!x) return; const t = x.currentTime, D = this.dirge; if (!level) { if (D) { this.dirge = null; D.g.gain.cancelScheduledValues(t); D.g.gain.setTargetAtTime(0, t, 1.4); for (const o of D.o) o.stop(t + 8); D.o[0].onended = () => { D.g.disconnect(); D.f.disconnect(); }; } return; } if (D) this._dirge(0);
    const g = x.createGain(), f = x.createBiquadFilter(), len = this.shaken?.len || 28; f.type = 'lowpass'; f.Q.value = 4; f.frequency.setValueAtTime(160, t); f.frequency.linearRampToValueAtTime(620, t + 4); f.frequency.linearRampToValueAtTime(130, t + len); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.13 * level, t + 3); g.gain.linearRampToValueAtTime(.09 * level, t + len * .5); g.gain.linearRampToValueAtTime(0, t + len + 14); f.connect(g); g.connect(a.bed);
    const o = [55, 58.4, 82.1, 116.9].slice(0, a.g.voice?.lite ? 2 : 4).map((hz, i) => { const q = x.createOscillator(); q.type = i < 2 ? 'sawtooth' : 'triangle'; q.frequency.setValueAtTime(hz, t); q.frequency.linearRampToValueAtTime(hz * (1 - .035 * i), t + len + 10); q.connect(f); q.start(t); q.stop(t + len + 15); return q; }); this.dirge = { g, f, o };
  }
}
