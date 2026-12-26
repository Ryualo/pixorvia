// ============================================================================
//  SHARED WORLD STATE  (host authoritative)
//
//  The host runs the creature, the lights and the list of things to do. Everybody else is
//  shown a recording of it, a tenth of a second old: each snapshot carries the host's own
//  clock, clients keep a short queue of them and play it back between two known moments.
//  Sounds and gestures travel inside the snapshots, numbered, so they happen at the same
//  point of the recording for everybody, once, however the network bunches the messages up.
// ============================================================================
import * as THREE from 'three';

const SEND = 1 / 20;                              // snapshots/sec, host -> clients
const LURK = -50;                                 // far away "hidden" slot; never interpolates into view
const KEEP = 24, BLEND = 1000 * 1.6 / 20;         // snapshots kept; how far behind the host to play, before jitter
const JUMP = 2.4;                                 // further than this between two snapshots is not walking
const lerpA = (a, b, k) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * k;

export class NetworkWorld {
  constructor(g) {
    this.g = g;
    this.on = false;
    this.host = false;
    this._sentDeadLights = new Set();
    this._scratch = new THREE.Vector3();
    this.fresh();
  }
  fresh() {
    this.sendT = 0; this.lurking = true; this.dead = false; this.lit = false;
    this.q = []; this.skew = null; this.jitter = 0; this.head = null; this.seq = 0; this.last = -1; this.cur = null; this._sentDeadLights.clear();
  }

  attach() { this.on = true; this.fresh(); }
  detach() { this.on = false; this.host = false; this.fresh(); }
  /** For the overlay and the tests: how far behind the host this client is showing things, in ms. */
  get lag() { return BLEND + Math.min(140, this.jitter * 2.5); }

  receive(d) {
    if (d.t === 'monster-state') {
      if (this.host || !this.on || !Number.isFinite(d.ht)) return;
      if (d.n <= this.last) return;                                                    // late, or twice
      this.last = d.n;
      // The quickest message seen so far says how the clocks differ; it is forgotten slowly in case they drift
      const now = performance.now(), k = now - d.ht;
      if (this.skew === null || k < this.skew) this.skew = k; else { this.jitter += ((k - this.skew) - this.jitter) * .08; this.skew += Math.min(.05, (k - this.skew) * .002); }
      this.q.push(d); if (this.q.length > KEEP) this.take(this.q.shift());
      return;
    }
    if (d.t === 'world-state' || d.t === 'world-event') this.applyWorld(d);
  }

  /** The moment in the recording has come: whatever happened in it happens now. */
  take(d) {
    if (d.seen) return; d.seen = true;
    const g = this.g, m = g.monster, w = g.world;
    if (d.lv !== g.level) return;                                                      // from a deck that is gone
    m.receiveSnapshot(d.ai);
    if (d.deadLights?.length && w?.fixtures) {
      for (const idx of d.deadLights) {
        const f = w.fixtures[idx];
        if (f && !f.dead) { f.dead = true; f.flick = 0; w.setTube(f, 0); if (!d.all) g.audio?.pop?.(f.pos); }
      }
      if (w.dirty) { w.tubes.instanceColor.needsUpdate = true; w.dirty = false; }
    }
    if (d.flk && !m._flickerWarning) m.startFlickerWarning?.();
  }

  tick(dt) {
    if (!this.on || !this.host) return;
    if ((this.sendT -= dt) > 0) return;
    this.sendT = Math.max(this.sendT + SEND, 0);
    this.emitMonster();
  }

  /** Checks if the host OR any co-op client is shining their flashlight on the monster. */
  _isMonsterLit(m) {
    const g = this.g;
    if (!m.active || g.dark) return false;
    this._scratch.set(m.pos.x, 1.8, m.pos.z);
    if (!g.dead && g.flash.hits(this._scratch)) return true;

    if (g.mp?.coop) {
      for (const r of g.mp.remotes.values()) {
        if (!r.alive || r.flashOn === false || !r.pos) continue;
        const dx = m.pos.x - r.pos.x, dz = m.pos.z - r.pos.z;
        const d = Math.hypot(dx, dz);
        if (d > 24 || d < 0.01) continue;
        const fx = -Math.sin(r.yaw || 0), fz = -Math.cos(r.yaw || 0);
        if ((dx * fx + dz * fz) / d > 0.88 && g.world.los(r.pos.x, r.pos.z, m.pos.x, m.pos.z)) {
          return true;
        }
      }
    }
    return false;
  }

  /* ---------------------------------------------------------------------
     HOST: broadcast monster position, pose, flashlight hit & popped bulbs
     --------------------------------------------------------------------- */
  emitMonster(fullLights = false) {
    const g = this.g, m = g.monster, F = g.world?.fixtures || [];
    if (!g.mp?.conns.size) { this._sentDeadLights.clear(); return; }                   // nobody listening
    const lurk = !(m.active && m.group.visible);

    const deadLights = [];
    for (let i = 0; i < F.length; i++) {
      // Lamps it has put out itself come back; clients do those from its rage, not from this list
      if (F[i].dead && !m._brokenSet?.has(F[i]) && (fullLights || !this._sentDeadLights.has(i))) {
        this._sentDeadLights.add(i);
        deadLights.push(i);
      }
    }

    const st = {
      n: ++this.seq, ht: +performance.now().toFixed(1), lv: g.level, lurk, x: LURK, y: 0, z: LURK, yaw: 0, pitch: 0,
      mode: 'idle', speed: 0, lit: false,
      peek: false, ling: 0, frz: 0, flk: false,
      deadLights: deadLights.length ? deadLights : undefined, all: fullLights || undefined
    };

    if (!lurk) {
      st.x = +m.pos.x.toFixed(3);
      st.y = +m.pos.y.toFixed(3);
      st.z = +m.pos.z.toFixed(3);
      const e = g.monsterEuler(m);
      st.yaw = +e.y.toFixed(3);
      st.pitch = +e.x.toFixed(3);
      st.mode = m.mode || 'STALK';
      st.speed = +(m.speed || 0).toFixed(2);
      st.lit = this._isMonsterLit(m);
      st.peek = !!(m.peeking || m._peeking);
      st.ling = +(m.lingerT || 0).toFixed(2);
      st.frz = +(m.freeze || 0).toFixed(2);
      st.flk = !!m._flickerWarning;
    }

    this.lurking = lurk;
    g.mp.emit({ t: 'monster-state', ...st, ai: m.snapshot() });
  }

  hide() { /* Local death cannot remove the shared monster. */ }

  /* ---------------------------------------------------------------------
     CLIENT: place and animate the mirrored monster body for this frame
     --------------------------------------------------------------------- */
  update(dt) {
    if (!this.on || this.host) return;
    const g = this.g, m = g.monster, q = this.q;
    m.flickerWarningTick?.(dt);
    if (!q.length && !this.cur) return;
    const at = performance.now() - this.skew - this.lag;
    while (q.length && q[0].ht <= at) { this.cur = q.shift(); this.take(this.cur); }
    const a = this.cur, b = q[0]; if (!a || a.lv !== g.level) return;
    if (a.mode) m.mode = a.mode;
    this.dead = false;
    if (m.occupied > 0) { m.occupied -= dt; return; }                                  // it has hold of somebody: jumpscare.js has the body

    const was = m.active; m.active = !a.lurk; m.group.visible = !a.lurk;
    if (a.lurk) { m.lastYaw = 0; return; }

    let x = a.x, y = a.y, z = a.z, yaw = a.yaw, pitch = a.pitch, speed = a.speed;
    if (b && !b.lurk && Math.hypot(b.x - a.x, b.z - a.z) < JUMP) {
      const k = Math.max(0, Math.min(1, (at - a.ht) / Math.max(1, b.ht - a.ht)));
      x += (b.x - a.x) * k; y += (b.y - a.y) * k; z += (b.z - a.z) * k; yaw = lerpA(a.yaw, b.yaw, k); pitch += (b.pitch - a.pitch) * k; speed += (b.speed - a.speed) * k;
    } else if (!b && was && a.speed > .2) {
      // Nothing newer yet: carry on the way it was going for a moment, then wait, rather than stop and snap
      const t = Math.min(180, Math.max(0, at - a.ht)) / 1000, nx = a.x + Math.sin(a.yaw) * a.speed * t, nz = a.z + Math.cos(a.yaw) * a.speed * t; if (!g.world.collides(nx, nz, .2)) { x = nx; z = nz; }
    }
    m.pos.set(x, y, z);
    m.lastYaw = yaw;
    m.speed = speed || 0;
    m.peeking = m._peeking = !!a.peek;
    m.lingerT = a.ling || 0;
    m.freeze = a.frz || 0;
    this.lit = !!a.lit;
    m.dir.set(Math.sin(yaw), 0, Math.cos(yaw));
    m.renderLocal(dt, this.lit);
    g.monsterFace(yaw, pitch || 0, yaw);

    m.lastDist = Math.hypot(x - g.camera.position.x, z - g.camera.position.z);
    m.threat = a.mode === 'CHASE' ? 1 : (m.threat || 0) * .95;
  }

  applyWorld(d) {
    const g = this.g;
    if (d.e === 'power') {
      g.blackout(true);
      return;
    }
    if (d.e === 'power-on') {
      g.powerOn(true);
      return;
    }
    if (d.e === 'dark') {
      const el = document.getElementById('dark');
      if (el) el.style.opacity = d.on ? .35 : 0;
      return;
    }
    if (d.e === 'torch') {                                                             // it did something to yours
      const f = g.flash; if (f && !this.host) f.battery = Math.max(.03, Math.min(1, Number.isFinite(d.full) ? d.full : f.battery + (+d.d || 0))); if (f && !this.host && d.out) f.snuff();
      return;
    }
    if (d.e === 'say') { if (!this.host) g.say(String(d.text || '').slice(0, 80), Math.min(6000, +d.ms || 2000)); return; }
    if (d.e === 'level') {
      this._sentDeadLights.clear();
      this.q.length = 0; this.cur = null;
      if (this.host) return;                                                           // startLevel does it for the host
      g.mp.startLevel(d.seed, d.level);
    }
  }

  world(e, extra) {
    if (!this.on) return;
    if (this.host) {
      this.g.mp.broadcast({ t: 'world-event', e, ...(extra || {}) });
      this.applyWorld({ e, ...(extra || {}) });
    } else {
      this.g.mp.emit({ t: 'world-event', e, ...(extra || {}) });
    }
  }
}
