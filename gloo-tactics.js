// ═══════════════════════════════════════════════════════════════════════════════
// What the glue does with its shape.
//
// monster.js still owns hunting, lures, fury and catching. This layer sits on top and
// decides *how* the thing shows itself, so no two encounters read the same:
//
//   seep       melts, runs along the floor as a puddle, stands up somewhere else
//   ceiling    crosses above you; dripping is the only warning
//   passenger  a person at the end of the corridor, back turned
//   statue     moves only when nobody is looking
//   shadow     walks when you walk, right behind you
//   cutoff     works out where you are going and gets there first
//   lurk       several puddles; one of them is it
//   porthole   looks in from outside
//   silence    is simply gone, for a while
//   lead       walks ahead to the thing you need, or says it does
//   mirror     does what you do, at the distance you started
//   weep       on its own, face in its hands
//   guard      stands in your doorway, looking out
//   mercy      had you, and didn't
//
// Whether any of it is meant kindly is up to gloo-mind.js, and that changes.
//
// The next one is chosen by what fits the moment × how recently you have seen it × what
// has worked on you before × chance. Gaps are exponential, so there is no rhythm to learn.
//
// It can never catch anyone while melted, overhead or wearing a person: you always get
// the beat it needs to become itself again.
// ═══════════════════════════════════════════════════════════════════════════════

import { Mind } from './gloo-mind.js';

export function createGlooTactics(Base, THREE, CFG) {
  const CELL = CFG.CELL, DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  const rnd = (a, b) => a + Math.random() * (b - a);
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  const pickOne = a => a[Math.random() * a.length | 0];
  const UP = new THREE.Vector3(), LOOK = new THREE.Vector3();
  const SUBTLE = new Set(['passenger', 'porthole', 'silence', 'shadow', 'seep', 'lead', 'mirror', 'weep']);
  const MOODS = {
    //          gap = mean seconds between tactics
    curious: { gap: 26, passenger: 1.8, porthole: 1.8, statue: 1.3, shadow: 1.6, seep: 1, mirror: 1.8, lead: 1.4 },
    patient: { gap: 34, silence: 2, lurk: 2, ceiling: 1.6, cutoff: .6, weep: 1.7 },
    hungry: { gap: 15, seep: 1.7, cutoff: 2, ceiling: 1.4, silence: .3, passenger: .6 },
    playful: { gap: 19, statue: 2, shadow: 1.7, lurk: 1.4, passenger: 1.5, mirror: 1.6, lead: 1.5 }
  };

  return class GlooMonster extends Base {
    reset() {
      super.reset();
      const first = !this._born; this._born = true;
      this.tac = null; this.novel = this.novel || {}; this.learn = this.learn || {};
      this.lastTac = ''; this.lastReact = ''; this.watchCD = 0; this.moodT = 0; this.mood = 'curious';
      this.mind = new Mind(); this.intent = 'kill'; this.rigAct = ''; this._grace = new Map(); this._first = first;
      this.chaseStyle = 'run'; this.styleT = 0; this.face = null; this._stepping = false;
      // Long enough on the first deck to decide this is an ordinary ship
      this.respawn = first ? rnd(38, 55) : rnd(12, 24);
      this.tacT = first ? rnd(16, 30) : rnd(8, 20);
    }

    /** 1..5: how far the crossing has gone. Early on it only lets itself be noticed. */
    get act() { return this.g.act || 1; }

    /** The first minute of a crossing is the only one it promises you. */
    get tooSoon() { return this._first && this.act === 1 && this.age < 100; }
    isLocal(id) { return id === (this.g.mp?.peer?.id || 'local'); }

    // ─── who is where ────────────────────────────────────────────────────────────
    people() {
      const out = [], mp = this.g.mp, local = mp?.peer?.id || 'local';
      this.players((id, p, speed) => {
        const r = id === local ? null : mp?.remotes?.get(id);
        let fx, fz, fy = 0;
        if (r) { const yaw = p.yaw ?? r.yaw ?? 0; fx = -Math.sin(yaw); fz = -Math.cos(yaw); fy = Math.sin(p.pitch || 0); }
        else { this.g.camera.getWorldDirection(LOOK); fx = LOOK.x; fz = LOOK.z; fy = LOOK.y; }
        const l = Math.hypot(fx, fz) || 1, cell = this.cellId(p.x, p.z);
        out.push({ id, x: p.x, z: p.z, cell, speed, fx: fx / l, fz: fz / l, fy, d: Math.hypot(p.x - this.pos.x, p.z - this.pos.z) });
      });
      return out;
    }
    nearest(ps = this.people()) { let b = null; for (const p of ps) if (p.cell >= 0 && (!b || p.d < b.d)) b = p; return b; }
    /** Could anyone see something standing here? */
    eyesOn(x, z, ps, cone = .5) {
      for (const p of ps) {
        const dx = x - p.x, dz = z - p.z, d = Math.hypot(dx, dz);
        if (d < 1) return true;
        if (d < 46 && (dx * p.fx + dz * p.fz) / d > cone && this.line(p.x, p.z, x, z)) return true;
      }
      return false;
    }
    xz(id) { const n = this.g.world.n; return [(id / n | 0) * CELL, (id % n) * CELL]; }
    /** Best cell between lo and hi corridor-steps of the player. score() returns -Infinity to reject. */
    find(p, lo, hi, score) {
      const n = this.g.world.n, D = this.distMap; let best = -1, bs = -Infinity;
      this.flood(p.cell / n | 0, p.cell % n);
      for (let id = 0; id < n * n; id++) {
        if (D[id] < lo || D[id] > hi) continue;
        const x = (id / n | 0) * CELL, z = (id % n) * CELL, s = score(id, x, z, D[id]);
        if (s === -Infinity) continue;
        const v = s + Math.random() * 1.5; if (v > bs) { bs = v; best = id; }
      }
      return best;
    }
    put(id) {
      const [x, z] = this.xz(id); this.pos.set(x, 0, z); this.path.length = 0; this.goal = -1;
      this.lastGoo?.copy(this.pos); this.speed = 0;
    }
    putUnseen(p, ps, lo = 5, hi = 11) {
      const id = this.find(p, lo, hi, (k, x, z) => this.eyesOn(x, z, ps, -.2) ? -Infinity : 0);
      if (id >= 0) this.put(id);
      return id >= 0;
    }
    ahead(p, x, z) {
      const tr = this.tracks.get(p.id), vx = tr?.vx || p.fx, vz = tr?.vz || p.fz, l = Math.hypot(x - p.x, z - p.z) || 1;
      return ((x - p.x) * vx + (z - p.z) * vz) / l;
    }
    faceTo(x, z) { this.dir.set(x - this.pos.x, 0, z - this.pos.z); if (this.dir.lengthSq() < 1e-6) this.dir.set(0, 0, 1); this.dir.normalize(); }
    walk(dt, speed) {
      const x = this.pos.x, z = this.pos.z; this.move(dt, speed);
      const m = Math.hypot(this.pos.x - x, this.pos.z - z); this.speed = m / Math.max(dt, 1e-6);
      if (m > .001) this.leaveTrail(m);
      return m;
    }
    hold(dt) { this.speed = 0; this.renderLocal(dt); return true; }

    // ─── hooks into the hunter ───────────────────────────────────────────────────
    canCatch() { const f = this.form; return f.melt < .35 && f.ceil < .45 && f.human < .5 && !this.hidden; }

    change(mode) {
      if (this.tac && !this._stepping) {
        if (mode !== 'CHASE' || this.hidden) return;         // nobody interrupts a performance, except to be chased
        this.endTactic();
      }
      if (mode === 'CHASE' && this.mode !== 'CHASE') {
        this.pickChaseStyle(); this.pickIntent();
      }
      if (mode !== 'CHASE' && this.mode === 'CHASE') { this.want.crawl = 0; this.want.ceil = 0; this.silent = false; this._forced = ''; }
      super.change(mode);
    }
    scream(force) { if (!this._mute && (!this.silent || force)) super.scream(force); }
    acceptFlash(id, d, remote) {
      // A torch beam alone doesn't bother it mid-act. The camera flash always does.
      if (this.tac && d?.beam) return;
      const before = this._flashResponse, seen = this._beamSeen.get(id);
      this._mute = true; super.acceptFlash(id, d, remote); this._mute = false;
      if (d?.beam) { if (this._beamSeen.get(id) !== seen) this.answerBeam(id); return; }
      const lit = this._flashResponse && this._flashResponse !== before;
      if (this._flashResponse && this._flashResponse !== before && this.tac) {
        const response = this._flashResponse, hunt = this._hunt; this.endTactic(); this._flashResponse = response; this._hunt = hunt;
      }
      if (lit) this.answerFlash(id);
    }

    // ─── what it makes of you ────────────────────────────────────────────────────
    /** Drop whatever the hunter had planned and do something else instead. */
    instead(mode = 'STALK') { this._flashResponse = null; this._hunt = null; this._lure = null; this.freeze = 0; this.retreat = false; this.path.length = 0; this.goal = -1; if (this.mode === 'CHASE' || mode !== 'STALK') this.change(mode); this._nearReadyAt = this._lureReadyAt = this.age + rnd(2, 6); }
    answerFlash(id) {
      const M = this.mind, p = this.people().find(q => q.id === id && q.cell >= 0); M.felt('flash', .3); if (this._fury || !p) return;
      const how = M.decide('flash', {
        charge: (this.tooSoon ? .1 : this.act === 1 ? .5 : 1) * (.4 + M.malice * 1.6), flee: .5 + M.fear * 1.8, solid: .8, ignore: .5 + M.curiosity * .4, sink: .7 + M.fear * .5,
        weep: .35 + M.mercy * .5, come: .4 + M.curiosity * .8, drink: this.isLocal(id) ? .35 + M.malice * .3 : 0
      });
      if (how === 'charge') return;                                                                    // the hunter's own answer
      this.instead();
      if (how === 'flee') { this._hunt = { kind: 'flee', id, x: p.x, z: p.z, cell: p.cell, until: this.age + rnd(2.5, 5) }; this.retreat = true; this.planT = 0; }
      else if (how === 'solid') this.freeze = rnd(1.2, 4.5);
      else if (how === 'sink') this.begin('seep', p);
      else if (how === 'weep') this.begin('weep', p, { here: true });
      else if (how === 'come') this.begin('gaze', p, { step: true });
      else if (how === 'drink') { const f = this.g.flash; if (f) f.battery = Math.max(.04, f.battery - rnd(.15, .35)); this.g.audio?.hiss?.(this.pos); this.begin('gaze', p, { step: Math.random() < .5 }); }
      else this.pauseT = rnd(.3, 1.5);
    }
    answerBeam(id) {
      const M = this.mind, p = this.people().find(q => q.id === id && q.cell >= 0); M.felt('beam', .12); if (this._fury || !p) return;
      const how = M.decide('beam', { flee: .7 + M.fear * 1.6, ignore: 1, come: .5 + M.curiosity, solid: .5, sink: .4, mirror: .4 + M.curiosity * .4, charge: this.tooSoon ? 0 : M.malice * (this.act === 1 ? .3 : .8) });
      if (how === 'flee') return;
      this.instead();
      if (how === 'charge') this.strike(p, 3.5); else if (how === 'solid') this.freeze = rnd(.8, 2.6); else if (how === 'sink') this.begin('seep', p); else if (how === 'mirror') this.begin('mirror', p); else if (how === 'come') this.begin('gaze', p, { step: true });
    }
    addFury(id, amount) { super.addFury(id, this.tooSoon ? 0 : amount * (.15 + this.mind.malice * 1.5)); }

    /** What this chase is for. You don't get told. */
    pickIntent() {
      const M = this.mind, early = this.tooSoon ? 0 : this.act === 1 ? .35 : 1;
      this.intent = this._forced || M.decide('chase', { kill: early * (.5 + M.malice * 1.5), bluff: .45 + M.curiosity * .5 + M.mercy * .4, herd: this._hunt && this._hunt.kind !== 'ordinary' ? 0 : .3 + M.curiosity * .4 });
      if (this.intent === 'herd') this._hunt = null;
      else if (this.intent === 'kill' && this._hunt) this._hunt.until = Math.max(this._hunt.until, this.age + rnd(3, 5) + this.act * 1.3);          // it means this one
      this.haltAt = rnd(1.3, 7);
    }
    /** From outside: go for them. As a rule nobody, including the caller, knows if it means it. */
    provoke(id) { if (this._fury || !this.active) return; const p = this.people().find(q => q.id === id) || this.nearest(); if (p) this.strike(p, rnd(3, 6)); }

    /** Close enough to touch by accident. */
    pounces(near) {
      const M = this.mind, p = this.people().find(q => q.id === near.id && q.cell >= 0); M.felt('near', .15); if (!p) return true;
      const how = M.decide('near', { pounce: (this.tooSoon ? 0 : this.act === 1 ? .4 : 1) * (.5 + M.malice), ignore: .5 + M.fondness, gaze: .5 + M.curiosity * .5, sink: .3 + M.fear * .6, back: .3 + M.fear * .7 });
      if (how === 'pounce') return true;
      this._nearReadyAt = this.age + rnd(1.5, 6);
      if (how === 'gaze') this.begin('mercy', p, { kind: 'spare' }); else if (how === 'sink') this.begin('seep', p);
      else if (how === 'back') { this.instead(); this._hunt = { kind: 'flee', id: p.id, x: p.x, z: p.z, cell: p.cell, until: this.age + 3 }; this.retreat = true; }
      return false;
    }

    /** It has hold of you. True = it lets go. */
    spares(id) {
      if ((this._grace.get(id) || 0) > this.age) return true;
      const M = this.mind, p = this.people().find(q => q.id === id), me = this.isLocal(id), f = this.g.flash;
      const how = M.decide('catch', {
        kill: this.tooSoon ? 0 : [.3, .85, 1.2, 1.6, 2][this.act - 1] * (.45 + M.malice * 1.5) * (1 + M.spared * .5) * (this.intent === 'bluff' ? .5 : 1),
        spare: .3 + M.mercy * .9, pass: .25 + M.curiosity * .4, take: me && f?.battery > .3 ? .2 + M.malice * .35 : 0, give: me && f?.battery < .8 ? .1 + M.fondness * .9 : 0
      });
      if (how === 'kill' || !p) { M.spared = 0; return false; }
      M.spared++; if (this._fury) this.endFury();
      this._grace.set(id, this.age + rnd(7, 18)); this.begin('mercy', p, { kind: how }); return true;
    }

    // ─── chasing, five ways ──────────────────────────────────────────────────────
    pickChaseStyle() {
      const wet = this.g.water > .3, o = ['run', 'crawl', 'lurch', 'silent', 'ceiling'].filter(s => s !== this.chaseStyle);
      let s = pickOne(o); if (wet && s === 'ceiling' && Math.random() < .5) s = 'crawl';
      this.chaseStyle = s; this.styleT = 0; this.lurchT = 0; this.lurchOn = false; this.stamina = rnd(15, 30);
      this.want.crawl = s === 'crawl' ? 1 : 0; this.want.ceil = s === 'ceiling' ? 1 : 0; this.silent = s === 'silent';
      this.dropAt = rnd(2.6, 5);
    }
    getChaseSpeed(base) {
      const v = super.getChaseSpeed(base);
      if (this.intent === 'herd' && this.dist() < 6.5) return this.dist() < 5 ? 0 : v * .5;                    // it wants you to go that way
      if (v < base) return v;                                // cornered prey is approached slowly
      if (this.chaseStyle === 'lurch') return this.lurchOn ? base * 1.55 : base * .3;
      if (this.chaseStyle === 'crawl') return base * 1.08;
      if (this.chaseStyle === 'silent') return Math.max(CFG.WALK * 1.22, base * .82);
      return base;
    }
    styleTick(dt) {
      if (this.mode !== 'CHASE' || this._fury || this._flashResponse) { if (!this.tac) { this.want.crawl = this.speed > 8 ? 1 : 0; this.want.ceil = 0; this.silent = false; } return; }
      this.styleT += dt;
      // Not every charge is one. Not every one that stops has stopped.
      if (this.intent === 'bluff' && this.styleT > .8) {
        const p = this.nearest();
        if (p && p.d < this.haltAt) {
          const M = this.mind, how = M.decide('halt', { gaze: 1, sink: .7, back: .7 + M.fear, weep: .25 + M.mercy * .3, mirror: .4 + M.curiosity * .4, mean: this.tooSoon ? 0 : .25 + M.malice * .5 });
          if (how === 'mean') { this.intent = 'kill'; this.pauseT = rnd(.4, 1.3); }
          else { this.instead(); this.g.audio?.hiss?.(this.pos); if (how === 'gaze') this.begin('gaze', p, { step: Math.random() < .3 }); else if (how === 'sink') this.begin('seep', p); else if (how === 'weep') this.begin('weep', p, { here: true }); else if (how === 'mirror') this.begin('mirror', p); else { this._hunt = { kind: 'flee', id: p.id, x: p.x, z: p.z, cell: p.cell, until: this.age + rnd(2, 4) }; this.retreat = true; } }
          return;
        }
      }
      if (this.chaseStyle === 'lurch' && (this.lurchT -= dt) <= 0) { this.lurchOn = !this.lurchOn; this.lurchT = this.lurchOn ? rnd(.5, 1.3) : rnd(.25, .8); if (this.lurchOn) this.g.audio?.squelch?.(this.pos, this.dist(), 1.4); }
      if (this.want.ceil && (this.styleT > this.dropAt || this.dist() < 2.6)) {
        this.want.ceil = 0; this.pauseT = .55; this.chaseStyle = 'run';
        this.g.audio?.thud?.(this.pos, false); this.g.audio?.squelch?.(this.pos, this.dist(), 2);
      }
      // It loses interest, or pretends to
      if (this.styleT > this.stamina && !this._hunt && this.dist() > 5) {
        this.stamina = 99; this.change('SEARCH');
        this.tacT = Math.random() < .5 ? 0 : rnd(3, 14);
      }
    }

    // ─── being looked at ─────────────────────────────────────────────────────────
    /** Called by the hunter once somebody has watched it for a moment. True = handled. */
    onWatched(d) {
      if (this.tac || this.watchCD > 0) return true;
      this.watchCD = rnd(3, 8);
      const M = this.mind; M.felt('stare', .15);
      const w = { flee: .5 + M.fear * 1.6, statue: 1.3, sink: 1, stare: .9, approach: .4 + M.curiosity, ignore: .7, mirror: .4 + M.curiosity * 1.2, weep: .2 + M.mercy * .5, charge: this.tooSoon ? 0 : M.malice * (.4 + this.act * .25) };
      if (d < 11) { w.flee *= .5; w.sink *= 1.4; }
      delete w[this.lastReact];
      const r = this.lastReact = M.decide('watched', w), p = this.nearest();
      if (!p || r === 'flee') return false;                  // the hunter's own dart
      if (r === 'ignore') return true;
      if (r === 'charge') { this.strike(p, 4); return true; }
      if (r === 'sink') return this.begin('seep', p);
      if (r === 'weep') return this.begin('weep', p, { here: true });
      if (r === 'statue' || r === 'mirror') return this.begin(r, p);
      return this.begin('gaze', p, { step: r === 'approach' });
    }
    roll(w) {
      let t = 0; for (const k in w) t += Math.max(0, w[k]);
      let r = Math.random() * t; for (const k in w) { r -= Math.max(0, w[k]); if (r <= 0 && w[k] > 0) return k; }
      return Object.keys(w)[0];
    }
    strike(p, secs = 3.5) {
      if (this.tac) this.endTactic();
      this.target = p.id; this.known = { x: p.x, z: p.z, cell: p.cell, time: this.age };
      if (this.tooSoon || this.act === 1 && Math.random() < .5) { super.change('STALK'); this.retreat = true; return; }
      this._hunt = { kind: 'ordinary', id: p.id, until: this.age + secs };
      this.change('CHASE');
    }

    // ─── choosing ────────────────────────────────────────────────────────────────
    begin(name, p, extra) {
      const T = this[`t_${name}`]; if (!T) return false;
      const tac = { name, phase: 'start', t: 0, T: 0, id: p.id, ...extra };
      this._hunt = null; this._lure = null; this._staring = false; this._peeking = this.peeking = false; this.retreat = false; this.freeze = 0;
      this._stepping = true; super.change('STALK'); this._stepping = false;
      this.path.length = 0; this.goal = -1; this.target = p.id;
      this.tac = tac;
      if (T.call(this, 0, tac, p, this.people()) === false) { this.endTactic(); return false; }
      this.lastTac = name; this.novel[name] = .1; tac.sprint0 = this.g.stressSystem?.profile?.sprintTime || 0;
      return true;
    }
    endTactic(attackFrom) {
      const t = this.tac; if (!t) return;
      this.tac = null;
      // Did it work on them? Running counts. So does being worth walking up to.
      const ran = (this.g.stressSystem?.profile?.sprintTime || 0) > (t.sprint0 || 0) + .6;
      this.learn[t.name] = clamp((this.learn[t.name] || 1) * (ran || attackFrom ? 1.15 : .93), .5, 1.8);
      const wasHidden = this.hidden;
      Object.assign(this.want, { melt: 0, ceil: 0, crawl: 0, human: 0 });
      this.rigAct = ''; this.hidden = this.silent = false; this.headTwist = 0; this.disturbsLights = true; this.face = null; this._headYaw = 0;
      if (wasHidden) { const ps = this.people(), p = this.nearest(ps); if (p) this.putUnseen(p, ps, 6, 13); }
      this._stepping = false; this.path.length = 0; this.goal = -1; this.planT = 0; this.senseT = 0;
      const gap = (MOODS[this.mood].gap) * (1.25 - this._aggression * .5) * [1.25, .9, .75, .6, .5][this.act - 1];
      this.tacT = 3 - Math.log(1 - Math.random() * .97) * gap;
    }
    choose(p) {
      const w = {}, prof = this.g.stressSystem?.profile || {}, m = MOODS[this.mood], wet = this.g.water || 0;
      const sees = this.line(this.pos.x, this.pos.z, p.x, p.z), run = p.speed > 4, still = p.speed < .3;
      w.seep = 1 + (sees ? .4 : 0); w.passenger = still ? .7 : 1.1; w.porthole = .9; w.silence = .55 + this._aggression * .2;
      w.shadow = p.speed > .4 ? 1.2 + (prof.turnHabit || 0) * -.4 : .2; w.statue = 1 + (prof.turnHabit || 0) * .8;
      w.ceiling = 1.1 - wet * .3; w.cutoff = run ? 2 : p.speed > .4 ? .8 : 0; w.lurk = .8 + (prof.sprintHabit || 0) * .8 + wet * .4;
      const M = this.mind; w.lead = this.g.nextObjective?.() ? .7 + M.curiosity * .5 + M.fondness * .8 : 0; w.mirror = sees ? .5 + M.curiosity : 0; w.weep = .35 + M.mercy * .6; w.guard = .15 + M.fondness * .8;
      w.cutoff *= .4 + M.malice * 1.2; w.ceiling *= .6 + M.malice * .8;
      for (const k in w) {
        if (this.act === 1 && !SUBTLE.has(k)) w[k] *= this.tooSoon ? 0 : .25;
        w[k] *= (m[k] ?? 1) * (this.novel[k] ?? 1) * (this.learn[k] ?? 1) * (k === this.lastTac ? .15 : 1) * rnd(.6, 1.4);
      }
      return w;
    }

    tacticTick(dt) {
      for (const k in this.novel) this.novel[k] = Math.min(1, this.novel[k] + dt / 170);
      this.watchCD -= dt; this.mind.tick(dt);
      if ((this.noteT = (this.noteT || 0) - dt) <= 0) { this.noteT = 1; const q = this.active && this.nearest(); if (q && q.d < 22) { if (q.speed > 4) this.mind.felt('run', .05); else if (q.speed < .2) this.mind.felt('still', .03); } }
      if ((this.moodT -= dt) <= 0) { this.moodT = rnd(40, 95); this.mood = pickOne(Object.keys(MOODS).filter(k => k !== this.mood)); }
      const busy = (this.g.stressSystem?.dlbState || 'inactive') !== 'inactive';
      if (!this.active || busy) { if (this.tac) this.endTactic(); this.styleTick(dt); return false; }

      const T = this.tac;
      if (T) {
        const ps = this.people(), p = ps.find(q => q.id === T.id && q.cell >= 0) || this.nearest(ps);
        if (!p || (T.T += dt) > 55) { this.endTactic(); return false; }
        T.t += dt; T.id = p.id; this.target = p.id; this.known = { x: p.x, z: p.z, cell: p.cell, time: this.age };
        this._stepping = true;
        const r = this[`t_${T.name}`](dt, T, p, ps);
        this._stepping = false;
        if (r === false) { if (this.tac === T) this.endTactic(); return false; }
        return true;
      }
      this.styleTick(dt);
      if (this.mode === 'CHASE' || this._hunt || this._lure || this._staring || this._peeking) return false;
      // The ship is big. It does not need the corridors to get round it.
      const near = this.nearest();
      if (near && near.d > 34) { if ((this.farT = (this.farT ?? 20) - dt) <= 0) { this.farT = rnd(6, 30) * (1.6 - this.act * .2); const ps = this.people(); if (!this.eyesOn(this.pos.x, this.pos.z, ps, 0) && this.putUnseen(near, ps, 4, 9)) { this.known = { x: near.x, z: near.z, cell: near.cell, time: this.age }; this.change(this.mind.decide('arrive', { STALK: .5 + this.mind.curiosity, AMBUSH: .8, INVESTIGATE: .7 })); } } }
      if ((this.tacT -= dt) > 0) return false;
      this.tacT = rnd(1.5, 4);
      const p = this.nearest(); if (!p || p.d > 75) return false;
      const w = this.choose(p);
      for (let i = 0; i < 3; i++) { const k = this.roll(w); if (!(w[k] > 0)) break; if (this.begin(k, p)) return true; w[k] = 0; }
      return false;
    }
    to(T, phase) { T.phase = phase; T.t = 0; }

    // ─── the acts ────────────────────────────────────────────────────────────────

    /** Melt. Travel as a puddle. Stand up again somewhere you weren't watching. */
    t_seep(dt, T, p, ps) {
      const g = this.g;
      if (T.phase === 'start') { this.want.melt = 1; this.disturbsLights = false; g.audio?.squelch?.(this.pos, p.d, 1.6); this.to(T, 'melt'); return true; }
      if (T.phase === 'melt') {
        if (this.form.melt < .97) return this.hold(dt);
        const W = g.world, plumbing = new Set([...(W.vents || []), ...(W.holes || [])].map(v => v.cell));
        const front = Math.random() < .55 ? 1 : -1;
        T.dest = this.find(p, 2, 5, (id, x, z, d) => (this.eyesOn(x, z, ps, .3) ? -2.5 : 1) + this.ahead(p, x, z) * front * 1.6 + (plumbing.has(id) ? 2 : 0) - Math.abs(d - 3) * .4);
        if (T.dest < 0) return false;
        if (!this.eyesOn(this.pos.x, this.pos.z, ps, .2) && p.d > 26) this.putUnseen(p, ps, 5, 8);     // through the pipes
        this.pathToCell(T.dest); this.to(T, 'slide'); return this.hold(dt);
      }
      if (T.phase === 'slide') {
        this.walk(dt, p.d < 6 ? 4.2 : 7.5); this.renderLocal(dt);
        if (!this.path.length || T.t > 14) { this.to(T, 'wait'); T.wait = rnd(.6, 9); }
        return true;
      }
      if (T.phase === 'wait') {
        this.faceTo(p.x, p.z);
        if ((T.bub = (T.bub || 1) - dt) <= 0) { T.bub = rnd(.7, 2.4); g.audio?.squelch?.(this.pos, p.d, .35); }
        if (T.t > T.wait && (p.d < 9 || T.t > 12)) { this.want.melt = 0; this.disturbsLights = true; g.audio?.squelch?.(this.pos, p.d, 1.8); this.to(T, 'rise'); }
        return this.hold(dt);
      }
      this.faceTo(p.x, p.z);
      if (this.form.melt > .04) return this.hold(dt);
      if (p.d < 12 && this.act > 1 && Math.random() < .3 + this._aggression * .45) { this.strike(p, 3); return true; }
      if (T.t < 3.2) return this.hold(dt);
      return false;
    }

    /** Above you. Look up, or notice the dripping, or don't. */
    t_ceiling(dt, T, p, ps) {
      const g = this.g;
      if (T.phase === 'start') {
        if (p.d > 40 || (this.eyesOn(this.pos.x, this.pos.z, ps) && p.d < 14)) return false;
        if (g.world.ceilAt(this.pos.x, this.pos.z) > 5) return false;
        T.dest = this.find(p, 2, 4, (id, x, z) => g.world.ceilAt(x, z) > 5 ? -Infinity : this.ahead(p, x, z) * 2.5 - (this.eyesOn(x, z, ps, .8) ? 1.5 : 0));
        if (T.dest < 0) return false;
        this.want.ceil = 1; this.silent = true; this.disturbsLights = false; this.pathToCell(T.dest); this.to(T, 'go'); return true;
      }
      const c = g.camera.position, local = p.id === (g.mp?.peer?.id || 'local');
      UP.set(this.pos.x - p.x, (local ? g.world.ceilAt(this.pos.x, this.pos.z) - .4 - c.y : 2), this.pos.z - p.z); const l = UP.length() || 1;
      const noticed = p.d < 9 && (UP.x * p.fx + UP.z * p.fz) / l * Math.sqrt(1 - p.fy * p.fy) + UP.y / l * p.fy > .93 && this.line(p.x, p.z, this.pos.x, this.pos.z);
      T.look = noticed ? (T.look || 0) + dt : Math.max(0, (T.look || 0) - dt);
      if (T.phase !== 'drop' && T.look > .55 && this.form.ceil > .7) {
        // Seen. Sometimes it lets go; sometimes it just folds away along the ceiling.
        g.audio?.hiss?.(this.pos);
        if (Math.random() < .6) { this.want.ceil = 0; g.audio?.thud?.(this.pos, false); this.to(T, 'drop'); T.hit = true; }
        else { this.find(p, 4, 9, () => 0); T.dest = this.find(p, 4, 9, (id, x, z) => this.eyesOn(x, z, ps, 0) ? -Infinity : 0); if (T.dest >= 0) { this.pathToCell(T.dest); this.to(T, 'leave'); } else return false; }
      }
      if (T.phase !== 'drop' && !this.want.ceil) { g.audio?.thud?.(this.pos, false); this.to(T, 'drop'); T.hit = Math.random() < .3; }     // ran out of ceiling
      if (T.phase === 'go') { this.walk(dt, 6.5); if (!this.path.length) this.to(T, 'hang'); }
      else if (T.phase === 'hang') {
        this.speed = 0; this.faceTo(p.x, p.z);
        T.min = Math.min(T.min ?? 99, p.d);
        if (T.min < 2.2 && p.d > 3.4) { this.to(T, 'follow'); }                                          // walked right under it
        else if (T.t > 16) return false;
      } else if (T.phase === 'follow') {
        if (this.planT <= 0) { this.planT = .5; this.pathToCell(p.cell); }
        if (p.d > 2.4) this.walk(dt, Math.max(1.6, p.speed * 1.02)); else this.speed = 0;
        if (T.t > (T.len ??= rnd(2.5, 8))) { this.want.ceil = 0; g.audio?.thud?.(this.pos, false); this.to(T, 'drop'); T.hit = Math.random() < .35 + this._aggression * .4; }
      } else if (T.phase === 'leave') { this.walk(dt, 7.5); if (!this.path.length || T.t > 5) return false; }
      else {
        this.speed = 0; this.faceTo(p.x, p.z);
        if (T.t > .95) { if (T.hit) { this.strike(p, 3); return true; } this.silent = false; if (T.t > 2.4) return false; }
      }
      this.renderLocal(dt); return true;
    }

    /** Someone is standing at the end of the corridor with their back to you. */
    t_passenger(dt, T, p, ps) {
      const g = this.g;
      if (T.phase === 'start') {
        if (this.eyesOn(this.pos.x, this.pos.z, ps, .2)) return false;
        const id = this.find(p, 3, 6, (k, x, z) => {
          if (this.eyesOn(x, z, ps, .1)) return -Infinity;
          const d = Math.hypot(x - p.x, z - p.z); return d < 8 ? -Infinity : this.ahead(p, x, z) * 2 + (this.openCount(x / CELL, z / CELL) === 1 ? 1 : 0) + (this.line(p.x, p.z, x, z) ? 1.5 : 0);
        });
        if (id < 0) return false;
        this.put(id); this.want.human = this.form.human = 1; this.silent = true; this.disturbsLights = false;
        this.faceTo(p.x, p.z); this.dir.multiplyScalar(-1); this.group.rotation.y = Math.atan2(this.dir.x, this.dir.z); this.to(T, 'stand'); T.life = rnd(22, 45); return true;
      }
      const seen = this.eyesOn(this.pos.x, this.pos.z, ps, .62);
      if (T.phase === 'stand') {
        if (seen) { T.wasSeen = true; T.gaze = (T.gaze || 0) + dt; }
        if (p.d < 4.2 && seen) { this.headTwist = 1; g.audio?.pop?.(this.pos); g.audio?.creak?.(this.pos, .7); this.to(T, 'turn'); return this.hold(dt); }
        if (!seen && T.wasSeen && T.gaze > .5) {
          T.wasSeen = false; const r = Math.random();
          if (r < .38) {                                                                                // one step nearer, still facing away
            const id = this.find(p, 2, 4, (k, x, z) => this.eyesOn(x, z, ps, .35) || Math.hypot(x - p.x, z - p.z) < 5 ? -Infinity : -Math.hypot(x - this.pos.x, z - this.pos.z) * .2);
            if (id >= 0) { this.put(id); this.faceTo(p.x, p.z); this.dir.multiplyScalar(-1); }
          } else if (r < .7) return false;                                                               // nobody was there
        }
        if (T.t > T.life && !seen) return false;
        return this.hold(dt);
      }
      // The head comes round first. The rest of it stops pretending afterwards.
      if (T.t > 1.1 && this.want.human) { this.want.human = 0; this.disturbsLights = true; this.startFlickerWarning(); this.silent = false; g.audio?.squelch?.(this.pos, p.d, 2); }
      if (T.t > 1.5) this.faceTo(p.x, p.z);
      if (T.t > 1.5 && this.headTwist) this.headTwist = 0;
      if (this.form.human > .05 || T.t < 2.1) return this.hold(dt);
      const how = this.mind.decide('unmasked', { strike: this.tooSoon ? 0 : .3 + this.mind.malice * (this.act === 1 ? .4 : 1.1), sink: .6, gaze: .5, weep: .25 + this.mind.mercy * .4, lead: this.g.nextObjective?.() ? .2 + this.mind.fondness * .5 : 0 });
      if (how === 'strike') this.strike(p, 3); else if (how === 'sink') this.begin('seep', p); else if (how === 'gaze') this.begin('gaze', p, { step: true }); else if (how === 'weep') this.begin('weep', p, { here: true }); else return this.begin('lead', p, { here: true });
      return true;
    }

    /** Stands dead still while watched. It is always closer when you look back. */
    t_statue(dt, T, p, ps) {
      if (T.phase === 'start') {
        if (p.d > 30 || p.d < 6) return false;
        this.silent = true; T.life = rnd(14, 28); this.to(T, 'game'); this.faceTo(p.x, p.z); return true;
      }
      const seen = this.eyesOn(this.pos.x, this.pos.z, ps, .5);
      if (seen) {
        if (T.moved > 1.2) { T.moved = 0; T.hops = (T.hops || 0) + 1; this.g.audio?.tone?.(rnd(48, 60), .5, .12, 'sine', this.pos); }
        T.stare = (T.stare || 0) + dt; this.speed = 0;
        if (T.stare > 9) { this.begin('seep', p); return true; }                                         // stared down: it sinks away in front of you
        return this.hold(dt);
      }
      T.stare = 0;
      if (p.d < 2.6) { this.silent = false; if (Math.random() < .55) this.strike(p, 2.5); else return false; return true; }
      if (this.planT <= 0) { this.planT = .4; this.pathToCell(p.cell); }
      T.moved = (T.moved || 0) + this.walk(dt, CFG.WALK * 1.35); this.renderLocal(dt); this.faceTo(p.x, p.z);
      return T.T < T.life;
    }

    /** Your footsteps, plus one. */
    t_shadow(dt, T, p, ps) {
      const g = this.g;
      if (T.phase === 'start') {
        if (p.d > 45 || this.eyesOn(this.pos.x, this.pos.z, ps, 0)) return false;
        const id = this.find(p, 2, 3, (k, x, z) => this.eyesOn(x, z, ps, -.1) ? -Infinity : -this.ahead(p, x, z) * 3);
        if (id < 0) return false;
        this.put(id); this.silent = true; this.disturbsLights = false; T.gap = rnd(3.4, 5.6); T.life = rnd(12, 26); this.to(T, 'walk'); return true;
      }
      const seen = this.eyesOn(this.pos.x, this.pos.z, ps, .45);
      if (T.phase === 'walk') {
        if (seen) { this.to(T, 'caught'); this.speed = 0; this.silent = false; T.re = this.roll({ sink: 1.2, freeze: 1, lunge: this.act > 1 ? .7 + this._aggression * .6 : 0, back: 1 }); g.audio?.whisper?.(this.pos, p.d); return this.hold(dt); }
        if (this.planT <= 0) { this.planT = .35; this.pathToCell(p.cell); }
        if (p.speed > .3 && p.d > T.gap) {
          this.walk(dt, Math.min(CFG.RUN * 1.1, p.speed * (p.d > T.gap + 3 ? 1.5 : 1.04)));
          if ((T.step = (T.step || 0) - dt) <= 0) { T.step = .52; g.audio?.squelch?.(this.pos, p.d, .22); }
        } else {
          if (T.was && p.speed < .3 && Math.random() < .7) g.audio?.monsterStep?.(this.pos, p.d);        // the extra step
          this.speed = 0;
        }
        T.was = p.speed > .3; this.renderLocal(dt); return T.T < T.life;
      }
      this.faceTo(p.x, p.z);
      if (T.re === 'lunge' && T.t > .7) { this.strike(p, 2.5); return true; }
      if (T.re === 'sink' && T.t > .8) { this.begin('seep', p); return true; }
      if (T.re === 'back' && T.t > .5) {                                                                 // backs away, face still on you
        if (!T.away) { T.away = this.find(p, 4, 8, (k, x, z) => this.eyesOn(x, z, ps, .2) ? -Infinity : 0); if (T.away < 0) return false; this.pathToCell(T.away); }
        this.walk(dt, 2.6); this.faceTo(p.x, p.z); this.renderLocal(dt); return this.path.length > 0 && T.t < 9;
      }
      return T.t > 3.2 ? false : this.hold(dt);
    }

    /** Goes round. Waits at the corner you are about to turn. */
    t_cutoff(dt, T, p, ps) {
      if (T.phase === 'start') {
        if (p.d > 50) return false;
        T.dest = this.find(p, 3, 6, (id, x, z, d) => this.eyesOn(x, z, ps, .2) ? -Infinity : this.ahead(p, x, z) * 4 + (this.openCount(x / CELL, z / CELL) > 1 ? 1 : -1));
        if (T.dest < 0) return false;
        const far = this.path.length; this.want.crawl = 1; this.silent = true; this.disturbsLights = false; this.pathToCell(T.dest);
        if (this.path.length > 12 && !this.eyesOn(this.pos.x, this.pos.z, ps, 0)) { const id = this.path[this.path.length - 9]; this.put(id); this.pathToCell(T.dest); }
        this.to(T, 'race'); return far >= 0;
      }
      if (T.phase === 'race') {
        this.walk(dt, CFG.RUN * 1.55); this.renderLocal(dt);
        if (!this.path.length) { this.want.crawl = Math.random() < .5 ? 1 : 0; this.to(T, 'wait'); }
        return T.t < 9;
      }
      this.faceTo(p.x, p.z);
      if (p.d < 5.5 && this.line(this.pos.x, this.pos.z, p.x, p.z)) { this.silent = false; this.strike(p, 2.6); return true; }
      if (T.t > 11) return false;
      return this.hold(dt);
    }

    /** Four puddles. Three of them are water. */
    t_lurk(dt, T, p, ps) {
      const g = this.g;
      if (T.phase === 'start') {
        if (this.eyesOn(this.pos.x, this.pos.z, ps, .2)) return false;
        const at = [], bad = (k, x, z) => at.includes(k) || this.eyesOn(x, z, ps, .3) ? -Infinity : this.ahead(p, x, z) * 1.5;
        for (let i = 0; i < 4; i++) { const id = this.find(p, 2, 6, bad); if (id >= 0) at.push(id); }
        if (at.length < 2) return false;
        for (const id of at) { const [x, z] = this.xz(id); this.dropTrail(x + rnd(-.5, .5), z + rnd(-.5, .5), rnd(1.7, 2.4), rnd(0, 6)); }
        this.put(pickOne(at)); this.want.melt = this.form.melt = 1; this.disturbsLights = false; T.life = rnd(20, 40); this.to(T, 'wait'); return true;
      }
      this.faceTo(p.x, p.z);
      if (T.phase === 'wait') {
        if ((T.bub = (T.bub ?? 3) - dt) <= 0) { T.bub = rnd(1.4, 4); if (p.d < 11) g.audio?.drip?.(this.pos); }
        if (p.d < 2.7) { this.want.melt = 0; this.disturbsLights = true; g.audio?.squelch?.(this.pos, p.d, 2.2); this.to(T, 'rise'); }
        else if (T.t > T.life) return false;
        return this.hold(dt);
      }
      if (this.form.melt > .3) return this.hold(dt);
      this.strike(p, 2.6); return true;
    }

    /** Pressed against the glass, from the side with the sea on it. */
    t_porthole(dt, T, p, ps) {
      const g = this.g;
      if (T.phase === 'start') {
        if (this.eyesOn(this.pos.x, this.pos.z, ps, 0)) return false;
        let best = null, bs = -Infinity;
        for (const q of g.world.portholes || []) {
          const dx = q.x - p.x, dz = q.z - p.z, d = Math.hypot(dx, dz); if (d < 2.5 || d > 13) continue;
          if (!this.line(p.x, p.z, q.x + q.nx * .4, q.z + q.nz * .4)) continue;
          const s = (dx * p.fx + dz * p.fz) / d * 2 - d * .12 + Math.random(); if (s > bs) { bs = s; best = q; }
        }
        if (!best) return false;
        T.q = best; this.hidden = true; this.silent = true; this.disturbsLights = false; this.face = [best.x, best.y, best.z, 0]; this.to(T, 'in'); return true;
      }
      const q = T.q, dx = q.x - p.x, dz = q.z - p.z, d = Math.hypot(dx, dz) || 1, looked = (dx * p.fx + dz * p.fz) / d > .93;
      if (T.phase === 'in') { this.face[3] = Math.min(1, this.face[3] + dt / 5); if (looked && this.face[3] > .75) T.g = (T.g || 0) + dt; }
      if (T.phase === 'in' && ((T.g || 0) > 1.6 || T.t > 16)) { if (T.g > 1.6) { this.scratch.set(q.x, q.y, q.z); g.audio?.thud?.(this.scratch, false); } this.to(T, 'out'); }
      if (T.phase === 'out') { this.face[3] = Math.max(0, this.face[3] - dt * 2.4); if (!this.face[3]) return false; }
      this.speed = 0; return this.hold(dt);
    }

    /** Nothing. Which is worse. */
    t_silence(dt, T, p, ps) {
      if (T.phase === 'start') { if (this.eyesOn(this.pos.x, this.pos.z, ps, 0)) return false; this.hidden = this.silent = true; this.disturbsLights = false; T.life = rnd(14, 32); this.to(T, 'gone'); return true; }
      return T.t > T.life ? false : this.hold(dt);
    }

    /** It had you. This is what it did instead. */
    t_mercy(dt, T, p, ps) {
      const g = this.g, M = this.mind, me = this.isLocal(p.id);
      if (T.phase === 'start') { T.len = T.kind === 'pass' ? .25 : rnd(1.1, 3.4); this.faceTo(p.x, p.z); this.rigAct = T.kind === 'give' ? 'offer' : T.kind === 'take' ? 'gape' : pickOne(['', 'listen', 'count', 'unfold']); this.to(T, 'loom'); if (T.kind !== 'pass') g.audio?.whisper?.(this.pos, p.d); return true; }
      if (T.phase === 'loom') {
        this.faceTo(p.x, p.z); if (p.d < 1.15) this.stepBy((this.pos.x - p.x) / (p.d || 1) * dt * 1.6, (this.pos.z - p.z) / (p.d || 1) * dt * 1.6); this.faceTo(p.x, p.z);
        if (me && !T.paid && T.t > T.len * .55 && g.flash) {
          T.paid = true;
          if (T.kind === 'take') { g.flash.battery = Math.max(.03, g.flash.battery - rnd(.3, .6)); g.audio?.squelch?.(this.pos, p.d, 1.4); this.startFlickerWarning(); g.say?.('IT HELD YOUR TORCH FOR A WHILE.', 2600); }
          if (T.kind === 'give') { g.flash.battery = 1; g.audio?.tone?.(660, .5, .06, 'sine', this.pos); g.say?.('THE TORCH IS FULL. YOU DIDN’T WIND IT.', 2600); }
        }
        if (T.t < T.len) return this.hold(dt);
        this.rigAct = '';
        const how = T.kind === 'pass' ? 'by' : M.decide('letgo', { back: 1, sink: .8, gone: .5, by: .6, again: this.tooSoon || p.d > 2.6 ? 0 : .1 + M.malice * .3 });
        if (how === 'again') { this._grace.delete(p.id); this.strike(p, 2.5); return true; }           // thought about it
        if (how === 'sink') { this.begin('seep', p); return true; }
        if (how === 'gone') { this.startFlickerWarning(); this.putUnseen(p, ps, 6, 13); return false; }
        const D = this.find(p, 3, 7, (k, x, z) => (this.eyesOn(x, z, ps, .3) ? 0 : 1) + (how === 'by' ? -1 : 1) * ((x - p.x) * (this.pos.x - p.x) + (z - p.z) * (this.pos.z - p.z)) / (Math.hypot(x - p.x, z - p.z) * (p.d || 1) || 1) * 3);
        if (D < 0) return false; this.pathToCell(D); T.back = how === 'back'; T.pace = how === 'by' ? rnd(1.6, 4) : 2.2; this.silent = Math.random() < .5; this.to(T, 'go'); return this.hold(dt);
      }
      this.walk(dt, T.pace); if (T.back) this.faceTo(p.x, p.z); this.renderLocal(dt);
      return this.path.length > 0 && T.t < 11;
    }

    /** Come with me. It may even be true. */
    t_lead(dt, T, p, ps) {
      const g = this.g, M = this.mind, n = g.world.n;
      if (T.phase === 'start') {
        const cell = g.nextObjective?.() ?? -1; if (cell < 0) return false;
        T.honest = Math.random() < .3 + M.fondness * .7 + M.mercy * .25;
        T.dest = T.honest ? cell : this.find(p, 7, 14, (k, x, z) => (this.openCount(x / CELL, z / CELL) === 1 ? 2 : 0)); if (T.dest < 0) return false;
        if (!T.here) {
          if (this.eyesOn(this.pos.x, this.pos.z, ps, .2)) return false;
          this.flood(T.dest / n | 0, T.dest % n); const D = Int16Array.from(this.distMap), mine = D[p.cell]; if (mine < 4) return false;
          const id = this.find(p, 2, 4, (k, x, z) => D[k] >= mine || D[k] < 0 || this.eyesOn(x, z, ps, .4) ? -Infinity : this.line(p.x, p.z, x, z) ? 2 : 0); if (id < 0) return false;
          this.put(id); if (Math.random() < .5) { this.want.human = this.form.human = 1; }
        }
        this.silent = true; this.disturbsLights = false; T.len = rnd(35, 54); this.to(T, 'wait'); return true;
      }
      if (p.d < 2) {                                                                                  // too eager
        const how = M.decide('lead', { on: 1, sink: .5, turn: this.tooSoon ? 0 : .2 + M.malice * .5 }); if (how === 'sink') { this.begin('seep', p); return true; } if (how === 'turn') { this.strike(p, 2.5); return true; }
      }
      if (T.phase === 'wait') { this.rigAct = p.d > 5 ? 'offer' : ''; this.faceTo(p.x, p.z); if (p.d < 7.5 && T.t > .7) { this.rigAct = ''; this.pathToCell(T.dest); this.to(T, 'walk'); } else if (T.t > 16) return false; return this.hold(dt); }
      if (T.phase === 'walk') {
        this.walk(dt, clamp(p.speed * 1.05, 1.9, 4.6)); this.renderLocal(dt);
        if (!this.path.length) this.to(T, 'there'); else if (p.d > 11) this.to(T, 'wait');
        return T.T < T.len;
      }
      this.faceTo(p.x, p.z); if (p.d > 5 && T.t < 9) return this.hold(dt);
      if (T.honest) { if (T.t < 2) return this.hold(dt); M.felt('work', .2); this.begin('seep', p); return true; }
      if (this.tooSoon || Math.random() < .45) { this.startFlickerWarning(); this.putUnseen(p, ps, 6, 12); return false; }
      this.strike(p, 3.5); return true;
    }

    /** Whatever you do. */
    t_mirror(dt, T, p, ps) {
      if (T.phase === 'start') { if (p.d < 3.5 || p.d > 26 || !this.line(this.pos.x, this.pos.z, p.x, p.z)) return false; T.d = p.d; T.life = rnd(10, 26); this.silent = true; this.disturbsLights = false; this.to(T, 'copy'); return true; }
      const gap = p.d - T.d, ux = (this.pos.x - p.x) / (p.d || 1), uz = (this.pos.z - p.z) / (p.d || 1); T.d -= dt * (.05 + this.mind.malice * .12);          // very slightly not what you do
      if (gap < -.35 && p.speed > .2) { const s = Math.min(3.6, p.speed) * dt, x = this.pos.x, z = this.pos.z; this.stepBy(ux * s, uz * s); this.speed = Math.hypot(this.pos.x - x, this.pos.z - z) / Math.max(dt, 1e-6); this.path.length = 0; }
      else if (gap > .35 && p.speed > .2) { if (this.planT <= 0) { this.planT = .4; this.pathToCell(p.cell); } this.walk(dt, Math.min(CFG.RUN, p.speed)); }
      else this.speed = 0;
      this.faceTo(p.x, p.z); this.renderLocal(dt);
      if (p.d < 2.2 || T.T > T.life) { const M = this.mind, how = M.decide('mirror', { leave: .8, sink: .7, still: .5, strike: this.tooSoon ? 0 : .2 + M.malice * (this.act === 1 ? .3 : .9) }); if (how === 'strike') this.strike(p, 3); else if (how === 'sink') this.begin('seep', p); else if (how === 'still') this.begin('gaze', p); else return false; return true; }
      return this.line(this.pos.x, this.pos.z, p.x, p.z) || (T.lost = (T.lost || 0) + dt) < 3;
    }

    /** Face in its hands. You could leave it alone. You could not. Neither is the right answer. */
    t_weep(dt, T, p, ps) {
      const g = this.g, M = this.mind;
      if (T.phase === 'start') {
        if (!T.here) { if (this.eyesOn(this.pos.x, this.pos.z, ps, .2)) return false; const id = this.find(p, 2, 6, (k, x, z) => this.eyesOn(x, z, ps, .2) ? -Infinity : this.ahead(p, x, z) * 2 + (this.openCount(x / CELL, z / CELL) === 1 ? 2 : 0)); if (id < 0) return false; this.put(id); this.faceTo(p.x, p.z); this.dir.multiplyScalar(-1); }
        this.rigAct = 'weep'; this.disturbsLights = false; T.life = rnd(9, T.here ? 16 : 34); this.to(T, 'weep'); return true;
      }
      if ((T.sob = (T.sob ?? .6) - dt) <= 0) { T.sob = rnd(1.6, 4.4); g.audio?.whisper?.(this.pos, p.d); }
      T.near = p.d < 3.2 ? (T.near || 0) + dt : 0;
      if (T.near > (T.fuse ??= rnd(.3, 3)) || T.t > T.life) {
        const how = M.decide('weep', { go: .6, look: .8, sink: .5, give: T.near && this.isLocal(p.id) ? .15 + M.fondness * .9 : 0, strike: this.tooSoon || !T.near ? 0 : .2 + M.malice * (this.act === 1 ? .3 : .9) }); this.rigAct = '';
        if (how === 'strike') this.strike(p, 2.6); else if (how === 'look') this.begin('gaze', p); else if (how === 'sink') this.begin('seep', p); else if (how === 'give') this.begin('mercy', p, { kind: 'give' }); else return false; return true;
      }
      return this.hold(dt);
    }

    /** Between you and the corridor, with its back to you. Keeping something out, or you in. */
    t_guard(dt, T, p, ps) {
      if (T.phase === 'start') {
        if (this.eyesOn(this.pos.x, this.pos.z, ps, .2)) return false; const id = this.find(p, 1, 3, (k, x, z) => this.eyesOn(x, z, ps, .2) || Math.hypot(x - p.x, z - p.z) < 4 ? -Infinity : this.line(p.x, p.z, x, z) ? 3 : 0); if (id < 0) return false;
        this.put(id); this.silent = true; this.disturbsLights = false; this.faceTo(p.x, p.z); this.dir.multiplyScalar(-1); T.life = rnd(14, 34); this.to(T, 'stand'); return true;
      }
      if (T.phase === 'stand') { this.rigAct = T.t % 9 > 6 ? 'listen' : ''; if (p.d < 2.6) { this.rigAct = ''; this.headTwist = 1; this.g.audio?.creak?.(this.pos, .7); this.to(T, 'turn'); } return T.t > T.life ? false : this.hold(dt); }
      if (T.t < 1.3) return this.hold(dt); this.headTwist = 0;
      const M = this.mind, how = M.decide('guard', { by: .5 + M.mercy, sink: .5, gaze: .5, strike: this.tooSoon ? 0 : .15 + M.malice * (this.act === 1 ? .3 : .8) });
      if (how === 'strike') this.strike(p, 2.6); else this.begin(how === 'by' ? 'mercy' : how === 'sink' ? 'seep' : 'gaze', p, how === 'by' ? { kind: 'pass' } : {}); return true;
    }

    /** Just looks at you. Or walks, in no hurry at all. */
    t_gaze(dt, T, p, ps) {
      if (T.phase === 'start') { T.life = rnd(2.5, 6); this.faceTo(p.x, p.z); this.to(T, 'look'); return true; }
      if (T.step && T.t > .8 && p.d > 3) { if (this.planT <= 0) { this.planT = .5; this.pathToCell(p.cell); } this.walk(dt, 1.15); this.renderLocal(dt); }
      else { this.faceTo(p.x, p.z); this.hold(dt); }
      if (p.d < 3.4 || (T.step && T.t > 9)) { const M = this.mind, how = M.decide('gaze', { strike: this.tooSoon ? 0 : .25 + M.malice * (this.act === 1 ? .4 : 1.2), sink: .6, pass: .3 + M.mercy * .5, spare: .3 + M.mercy * .5, weep: .15 });
        if (how === 'strike') this.strike(p, 3); else if (how === 'sink') this.begin('seep', p); else if (how === 'weep') this.begin('weep', p, { here: true }); else this.begin('mercy', p, { kind: how }); return true; }
      return T.step || T.t < T.life;
    }

    // ─── co-op ───────────────────────────────────────────────────────────────────
    snapshot() {
      const s = super.snapshot(), w = this.want;
      s.gl = { w: [w.melt, w.ceil, w.crawl, w.human], h: this.hidden ? 1 : 0, s: this.silent ? 1 : 0, k: this.headTwist ? 1 : 0, l: this.disturbsLights ? 1 : 0, f: this.face, a: this.rigAct };
      return s;
    }
    receiveSnapshot(s) {
      super.receiveSnapshot(s);
      const q = s?.gl; if (this.authority() || !q || !Array.isArray(q.w)) return;
      const W = this.want, was = W.human;[W.melt, W.ceil, W.crawl, W.human] = q.w.map(v => clamp(+v || 0, 0, 1));
      if (W.human && !was) this.form.human = 1;
      this.hidden = !!q.h; this.silent = !!q.s; this.headTwist = q.k ? 1 : 0; this.disturbsLights = !!q.l;
      this.rigAct = typeof q.a === 'string' ? q.a : '';
      this.face = Array.isArray(q.f) && q.f.length === 4 && q.f.every(Number.isFinite) ? q.f : null;
    }
  };
}
