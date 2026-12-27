// stress.js
// Nerves: how rattled you are, how you carry on when you are, and what your heart does about it.
// What the ship makes of it is in director.js. This owns the numbers that it reads.

import { JumpscareSystem } from './jumpscare.js';
import { Director } from './director.js';

const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const PROFILE = () => ({ totalTurns: 0, fastTurns: 0, sprintTime: 0, windingTime: 0, flashlightUse: 0, repeatedBackChecks: 0, stationaryTime: 0, lastTurnDirection: 0, lastTurnTime: -1000, lastBackCheckTime: -1000, turnHabit: 0, sprintHabit: 0, flashlightHabit: 0, hidingHabit: 0 });

export class StressSystem {
  constructor(player) {
    this.player = player; this.maxStress = 100;
    this.turnThreshold = 2.2; this.turnGain = 7.5; this.windingGain = 16; this.runningGain = 8.5; this.movingGain = 2; this.recoveryGain = 4.5; this.proximityGain = 18;
    this.maxVisualBatteryDuration = .65; this._fwdX = 0; this._fwdZ = -1; this._barEl = null; this._pctEl = null; this._hookedKill = false;
    this.director = player.g.scares = new Director(player.g, this);
    this.clear();
  }
  clear() {
    this.value = 0; this.lastYaw = null; this.flashlightTime = 0; this.standStillTime = 0; this.time = 0; this.monsterDistance = Infinity; this.monsterThreat = 0; this.timeSinceThreat = 999; this.heartbeatTimer = 0;
    this.visualBatteryOverride = null; this.visualBatteryTimer = 0; this.profile = PROFILE();
  }
  /** It is standing right behind you: you can creep, and that is all. (Read by Player.) */
  get dlbState() { return this.director.dreading ? 'standoff' : 'inactive'; }

  _cacheDom() {
    if (typeof document === 'undefined') return; this._barEl ||= document.getElementById('bar')?.firstElementChild || null; this._pctEl ||= document.getElementById('pct');
    const g = this.player?.g; if (g && !this._hookedKill) { this._hookedKill = true; if (typeof g.jumpscare?.trigger !== 'function') g.jumpscare = new JumpscareSystem(g); }
  }
  _yaw(camera) { const q = camera.quaternion, fx = -2 * (q.x * q.z + q.w * q.y), fz = -(1 - 2 * (q.x * q.x + q.y * q.y)), l = Math.hypot(fx, fz) || 1; this._fwdX = fx / l; this._fwdZ = fz / l; return Math.atan2(this._fwdX, this._fwdZ); }

  update(dt) {
    const p = this.player, g = p?.g; if (!p || !g?.camera) return; this._cacheDom(); if (g.dead) return; g.jumpscare?.recover?.(dt);
    dt = clamp(dt, 0, .1); this.time += dt; const P = this.profile, yaw = this._yaw(g.camera);

    // ── Whipping round ──
    let turnSpeed = 0;
    if (this.lastYaw !== null) {
      const d = Math.atan2(Math.sin(yaw - this.lastYaw), Math.cos(yaw - this.lastYaw)); turnSpeed = Math.abs(d) / Math.max(dt, .001); P.totalTurns += Math.abs(d); this.swing = (this.swing || 0) * Math.max(0, 1 - dt * 1.6) + d;
      if (turnSpeed > this.turnThreshold) { this.value += Math.min(turnSpeed - this.turnThreshold, 8) * this.turnGain * dt; P.fastTurns++; P.turnHabit = Math.min(1, P.turnHabit + dt * .16); P.lastTurnDirection = Math.sign(d); P.lastTurnTime = this.time; }
      else P.turnHabit = Math.max(0, P.turnHabit - dt * .025);
      if (Math.abs(this.swing) > Math.PI * .65 && this.time - P.lastBackCheckTime > 1) { if (this.time - P.lastBackCheckTime < 8) P.repeatedBackChecks = Math.min(10, P.repeatedBackChecks + 1); P.lastBackCheckTime = this.time; this.swing = 0; }
    }
    P.repeatedBackChecks = Math.max(0, P.repeatedBackChecks - dt * .08); this.lastYaw = yaw;

    // ── What you are doing ──
    if (g.flash?.on && !g.dark) { this.flashlightTime += dt; P.flashlightUse += dt; P.flashlightHabit = Math.min(1, P.flashlightHabit + dt * .025); } else { this.flashlightTime = Math.max(0, this.flashlightTime - dt * 2); P.flashlightHabit = Math.max(0, P.flashlightHabit - dt * .01); }
    if (!p.moving && !p.winding) { this.standStillTime += dt; P.stationaryTime += dt; P.hidingHabit = Math.min(1, P.hidingHabit + dt * .025); } else { this.standStillTime = 0; P.hidingHabit = Math.max(0, P.hidingHabit - dt * .02); }

    // ── What is near ──
    const m = g.monster; this.monsterThreat = 0; this.monsterDistance = Infinity;
    if (m?.active && m.pos) { const c = g.camera.position, d = Math.hypot(m.pos.x - c.x, m.pos.z - c.z), t = clamp((22 - d) / 18, 0, 1); this.monsterDistance = d; this.monsterThreat = t * t * (3 - 2 * t); }
    const L = g.breathing?.lungs, own = L?.on ? L.control : -1; if (own >= 0) this.value += (own > .5 ? -11 * own : 9 * (.6 - own)) * dt;          // your breath, and so the rest of you
    if (this.monsterThreat > 0) { this.value += this.monsterThreat * this.proximityGain * (own > .5 ? 1.1 - own * .7 : 1) * dt; this.timeSinceThreat = 0; } else this.timeSinceThreat += dt;
    if (g.dark) this.value += 9 * dt; else if (g.lighting?.maxStress > .25) this.value += g.lighting.maxStress * 6.5 * dt;

    // ── What it costs, and getting your breath back ──
    if (p.winding) { this.value += this.windingGain * dt; P.windingTime += dt; }
    else if (p.running) { this.value += this.runningGain * dt; P.sprintTime += dt; P.sprintHabit = Math.min(1, P.sprintHabit + dt * .035); }
    else { P.sprintHabit = Math.max(0, P.sprintHabit - dt * .02); if (p.moving) this.value += this.monsterThreat > .1 || this.value < 28 ? this.movingGain * dt : -this.recoveryGain * .55 * dt; else this.value -= this.recoveryGain * dt; }
    this.value = p.stress = clamp(this.value, 0, this.maxStress);

    this._heartbeat(dt); this._updateVisualInterference(dt); this.director.update(dt, turnSpeed);
  }

  _heartbeat(dt) {
    const g = this.player.g, held = this.director.dreading; if (!g.audio?.thud || g.breathing?.k > .2) return; if (this.value < 62 && !held) { this.heartbeatTimer = 0; return; }
    if ((this.heartbeatTimer -= dt) <= 0) { this.heartbeatTimer = held ? .42 : .92 - Math.max(0, (this.value - 62) / 38) * .48; g.audio.thud(g.camera.position, true); }
  }

  // ── The battery reads empty for half a second ──
  _setVisualBatteryOverride(value, duration) { this.visualBatteryOverride = clamp(value, 0, 1); this.visualBatteryTimer = clamp(duration, 0, this.maxVisualBatteryDuration); const f = this.player.g?.flash; if (f) { f.stressVisualBattery = this.visualBatteryOverride; f.flk = .08; } }
  _updateVisualInterference(dt) {
    if (this.visualBatteryTimer <= 0) return; this.visualBatteryTimer -= dt; const f = this.player.g?.flash;
    if (this.visualBatteryTimer > 0 && this.visualBatteryOverride !== null) { if (f) f.flk = Math.random() < .5 ? .05 : .35; const pct = Math.round(this.visualBatteryOverride * 100) + '%'; if (this._barEl) this._barEl.style.width = pct; if (this._pctEl) this._pctEl.textContent = pct; }
    else { this.visualBatteryTimer = 0; this.visualBatteryOverride = null; if (f) { f.stressVisualBattery = null; f._lastPct = -1; } }
  }

  reset() { this.clear(); this.director.reset(); const f = this.player.g?.flash; if (f) { f.stressVisualBattery = null; f._lastPct = -1; } this.player.stress = 0; }
  add(amount) { this.value = this.player.stress = clamp(this.value + amount, 0, this.maxStress); }
  remove(amount) { this.add(-amount); }
  get normalized() { return this.value / this.maxStress; }
  get panicking() { return this.value >= 90; }
}
