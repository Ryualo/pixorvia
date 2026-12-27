// ═══════════════════════════════════════════════════════════════════════════════
// What the glue does with its shape.
//
// monster.js still owns hunting, lures, fury and catching. This layer sits on top and
// decides *how* the thing shows itself, so no two encounters read the same:
//
//   seep       melts, runs along the floor as a puddle, stands up somewhere else
//   ceiling    comes to you along the plating, by a way that will hold it. Sometimes you hear every claw, until it is over you
//              and there is nothing to hear; sometimes you hear nothing, and it was up there before you came
//   passenger  a person at the end of the corridor, back turned, getting on with it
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
//   observe    a long way off, in the dark, watching what you do
//   tail       follows, at a distance that depends on how often you turn round
//   inspect    goes to see what made that noise, or what you were doing there
//   search     goes through the places you have hidden before, and the ones like them
//   bait       makes a sound you would go and look at, and waits near it
//   vigil      gets there before you, to somewhere it has learned you will be, and waits
//   feint      leaves, loudly, and is not gone
//   behind     right behind you. Don't turn round
//   feed       has finished with one of you, and not quite with what is left
//
// Whether any of it is meant kindly is up to gloo-mind.js, and that changes.
//
// The next one is chosen by what fits the moment × its character × how recently you have
// seen it × what came of it last time × a little chance, and any of them can be dropped half
// way if things change. Gaps are exponential, so there is no rhythm to learn.
//
// It plays with what it believes (this.belief, filled in by perceive()), which can be out of
// date or wrong. people() is the truth, and is used for one thing only: making sure that
// nothing ever appears or vanishes in front of somebody's eyes.
//
// Overhead or wearing a person it has to become itself again first, so you always get that beat.
// Lying on the floor it doesn't: that is what the puddle is for, and stepping in it is enough.
//
// Light is not a weapon. It notices a torch and it minds a flash, but it gets used to both, and
// it never drops what it is doing to you because you pointed something at it (nerve, onBeam).
//
// Nor does it give ground. Walk up to it to see what it does and it lets you, for a length of
// time that it has already settled on (dare.js), and that is all the warning there is.
// ═══════════════════════════════════════════════════════════════════════════════

import { AFTERWARDS, SATED } from './fright.js';
import { Dare, brazen } from './dare.js';
import { Ear, hushed } from './lungs.js';
import { Mind, PERSONAS } from './gloo-mind.js';
import { Repertoire } from './gloo-voice.js';

export function createGlooTactics(Base, THREE, CFG) {
  const CELL = CFG.CELL, DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  const rnd = (a, b) => a + Math.random() * (b - a);
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  const pickOne = a => a[Math.random() * a.length | 0];
  const UP = new THREE.Vector3(), LOOK = new THREE.Vector3();
  const REACHES = 1.15;                                                                                // how near the middle of the puddle counts as in it
  const LADDER = (t, act) => t[Math.max(0, Math.min(4, (act | 0) - 1))];
  const SUBTLE = new Set(['passenger', 'porthole', 'silence', 'shadow', 'seep', 'lead', 'mirror', 'weep', 'observe', 'tail', 'inspect', 'search', 'bait', 'feint']);
  // These can be begun on an old or vague idea of where somebody is. The rest need fresh eyes or ears on them.
  const BLIND = new Set(['inspect', 'search', 'vigil', 'silence', 'bait']);
  // Phases in which it could still change its mind
  const SOFT = new Set(['go', 'stand', 'game', 'walk', 'race', 'wait', 'look', 'copy', 'weep', 'slide', 'watch', 'shift', 'gone', 'lie', 'trail', 'creep', 'listen']);
  const OVERHEAD = { tail: .35, observe: .35, search: .3, vigil: .3 };
  const MOODS = {
    //          gap = mean seconds between tactics
    curious: { gap: 26, passenger: 1.8, porthole: 1.8, statue: 1.3, shadow: 1.6, seep: 1, mirror: 1.8, lead: 1.4, observe: 1.7, inspect: 1.6, tail: 1.3 },
    patient: { gap: 30, flood: 1.2, silence: 2, lurk: 2, ceiling: 1.6, cutoff: .6, weep: 1.7, vigil: 1.8, observe: 1.4, tail: 1.4, feint: 1.4 },
    hungry: { gap: 15, seep: 1.7, flood: 1.7, cutoff: 2, ceiling: 1.4, silence: .3, passenger: .6, search: 1.6, tail: 1.3, behind: 1.4, vigil: 1.2 },
    playful: { gap: 19, statue: 2, shadow: 1.7, lurk: 1.4, passenger: 1.5, mirror: 1.6, lead: 1.5, bait: 1.8, feint: 1.5, behind: 1.3 }
  };

  return class GlooMonster extends Base {
    reset() {
      super.reset();
      const first = !this._born; this._born = true;
      this.tac = null; this.novel = this.novel || {};
      this.lastTac = ''; this.lastReact = ''; this.watchCD = 0; this.moodT = 0; this.mood = 'curious';
      this.mind ||= new Mind(this.memory); this.mind.turn(true); this.dare ||= new Dare(); this._bold = 0; this._boldId = null; this._dareT = 0; this._stood = -99; this.ear = new Ear(); this._quiet = 0; this._heed = null; this._heard = new Map(); this._hush = new Map(); this.mind.temper = w => hushed(brazen(w, this._bold || 0), this._quiet || 0); this.becomeT = 0; (this.throat ||= new Repertoire()).finale = false; this.stillT = 0; this._reactAt = 0; this._doubtT = 0; this.hushT = 0; this._forcedOn = null; this._pursuit = null; this.intent = 'kill'; this.rigAct = ''; this._grace = new Map(); this._first = first;
      this._dull ||= new Map(); this._glare = new Map(); this._glareAt = rnd(2.2, 4.5); this._snuffAt = 0; this.hungerT = first ? rnd(55, 85) : rnd(45, 70);
      this.chaseStyle = 'run'; this.styleT = 0; this.face = null; this._stepping = false;
      // Long enough on the first deck to decide this is an ordinary ship
      this.respawn = first ? rnd(24, 36) : rnd(20, 32);
      // It has just had somebody. How long that keeps it depends on what it is like (fright.js: SATED)
      if (this.mind.fed) { this.respawn *= SATED[this.mind.fed]?.[0] ?? 1; this.mind.fed = null; }
      this.tacT = first ? rnd(8, 16) : rnd(4, 11);
    }

    /** 1..5: how far the crossing has gone. Early on it only lets itself be noticed. */
    get act() { return this.g.act || 1; }

    // ─── somebody who isn't afraid of it ─────────────────────────────────────────
    update(dt) {
      if (!this.active || !this.authority() || this.occupied > 0) { this._bold = this._quiet = 0; return super.update(dt); }
      this.dareTick(dt); if (!this.active || this.occupied > 0) return super.update(dt);
      const b = this._bold > .15 ? this.people().find(q => q.id === this._boldId) : null, x = this.pos.x, z = this.pos.z; super.update(dt); if (b && this.active) this.stand(b, x, z);
    }
    dareTick(dt) {
      if ((this._dareT += dt) < .1) return; const h = this._dareT, D = this.dare, f = this.form, shown = !this.hidden && f.melt < .6, hard = LADDER([.8, 1, 1.2, 1.4, 1.6], this.act) * this.menace; this._dareT = 0; let top = 0, who = null, due = null, quiet = 0, near = 99, told = null;
      for (const q of this.people()) {
        const sees = shown && q.d < 16 && this.line(q.x, q.z, this.pos.x, this.pos.z), up = D.watch(q.id, { x: q.x, z: q.z, fx: q.fx, fz: q.fz, mx: this.pos.x, mz: this.pos.z, sees, busy: q.speed < .3 && !!this.g.workingAt?.(q.x, q.z), quiet: this.breathOf(q.id)?.calm, hard }, h), L = sees ? this.breathOf(q.id) : null;
        if (L?.on && f.human < .5) { const v = this.ear.attend(q.id, { loud: L.loud, calm: L.calm, d: q.d, still: q.speed < .3, hard }, h); if (v && !told) told = { v, q }; if (D.bold(q.id) > .12) this._hush.delete(q.id); else if (L.calm) this._hush.set(q.id, this.age); if (q.d < near) { near = q.d; quiet = L.calm && D.bold(q.id) < .3 ? 1 - L.loud : 0; this._heed = { id: q.id, at: this.age, calm: L.calm }; } }
        if (!sees || q.d > 13) continue; const b = D.bold(q.id); if (b > top) { top = b; who = q; } if (up && (!due || q.d < due.d)) due = q;
      }
      this._bold = top; this._boldId = who?.id ?? null; this._quiet = quiet; if (due && this.punish(due)) return; if (this.listen(told) || top < .15) return;
      // Whatever it had in mind that began with going the other way, it hasn't any more
      if (this._hunt?.kind === 'flee') { this._hunt = null; this.path.length = 0; this.goal = -1; } if (this._fury?.phase === 'flee') this._fury.until = 0; this._lure = null; if (this.mode === 'STALK') this.retreat = false; if (this._flashResponse) this._flashResponse.rx = this._flashResponse.rz = 0;
      if (top > .3 && !this.tac && !this._fury && !this._flashResponse && this.mode !== 'CHASE' && who.d < 12 && this.age - this._stood > 5) { this._stood = this.age; const p = this.idea(who.id); if (p) this.begin('gaze', p, { step: true }); }
    }
    /** How somebody is breathing, if that is all they are thinking about: { on, loud 0..1, calm }. */
    breathOf(id) { return this.isLocal(id) ? this.g.breathing?.sound : this.g.mp?.remotes?.get(id)?.lungs; }
    /**
     * They have been quiet, just now, with it right there. It won't come for somebody it isn't sure of,
     * whatever else it had in mind, unless they run or have been walking up to it.
     */
    unsure(id, speed = 0) { return this.age - (this._hush.get(id) ?? -99) < 5 && speed < 3.6 && this.dare.bold(id) <= .12; }
    /** Is it standing there working out whether that was a breath? */
    heeds(id) { const h = this._heed; return !!h && h.id === id && this.age - h.at < .35; }
    /**
     * It is close enough to hear them breathe, if there is anything to hear. Nothing at all, for long
     * enough, and it finds something else to do. Something, and it comes nearer to be sure. It is only
     * ever unsure once.
     */
    listen(told) {
      const h = this._heed; if (!h || this.age !== h.at || this.mode === 'CHASE' || this._fury || this._flashResponse || this.occupied > 0) return false; const T = this.tac, M = this.mind;
      if (!told) { if (T || this._hunt || this.age - (this._lent ?? -99) < 4) return false; const p = this.idea(h.id); if (!p || p.d > 7) return false; this._lent = this.age; return !!this.begin('gaze', p, { step: true }); }
      const { v, q } = told; if (T?.name === 'mercy') return false; const p = this.idea(q.id) || q; this.ear.forget(q.id); this._heed = null;
      if (v === 'bored') {
        if (T && !['gaze', 'statue', 'observe', 'mirror', 'guard', 'tail', 'shadow', 'inspect', 'search', 'vigil'].includes(T.name)) return false; this._grace.set(q.id, this.age + 9); this._heard.delete(q.id); this.watchCD = rnd(8, 14); this._nearReadyAt = this._reactAt = this.age + rnd(8, 14); M.felt('calm', .1);
        const how = M.decide('bored', { by: 1, away: 1, sink: .7 }); this._lent = this.age + 8; if (how === 'sink') this.begin('seep', p); else if (how === 'by' || !this.begin('observe', p, { away: true })) this.begin('mercy', p, { kind: 'pass' }); return true;
      }
      if (this.tooSoon) return this.warn(q); const last = this._heard.get(q.id) ?? -99; this._heard.set(q.id, this.age); this.rigAct = '';
      if (this.age - last < 26 || Math.random() < LADDER([.12, .28, .42, .55, .65], this.act) * this.menace) {
        this._heard.delete(q.id); if (q.d < 2.9 && Math.random() < LADDER([.3, .45, .55, .65, .75], this.act)) { const w = { sudden: 1, silent: .8, dash: q.d > 1.8 ? 1 : .2, leap: 1, tilt: .8, haul: .5 }; delete w[this._how]; this.leap(q, this._how = this.roll(w)); }
        else { this._forced = 'kill'; this.strike(p, 5); this._forced = ''; if (this.mode === 'CHASE') this.pauseT = rnd(.25, .8); } return true;
      }
      this.cry('notice', .8); this._lent = this.age; this.begin('gaze', p, { step: true, keen: true }); return true;
    }
    /** It doesn't back away from anybody who is looking it in the face. If it did, it would only be going where it was already. */
    stand(b, x, z) {
      if (this.mode === 'CHASE' || this.hidden || this.occupied > 0) return; const was = Math.hypot(b.x - x, b.z - z); if (Math.hypot(b.x - this.pos.x, b.z - this.pos.z) <= was + 1e-4) return;
      this.pos.set(x, this.g.world.floorAt(x, z), z); this.speed = 0; this.path.length = 0; this.goal = -1; if (this.tac) this.tac.v = 0; if (this.form.human < .5) this.faceTo(b.x, b.z); this.group.position.set(x, this.group.position.y, z);
    }
    /** That is long enough. Never the same way twice running, and from as near as they had got. */
    punish(q) {
      const f = this.form, T = this.tac, M = this.mind, D = this.dare; if (this.g.prelude || this.caught && this.age - this.caught.time < 2.5 || this.hidden || f.melt > .35) return false;
      if (f.human > .5) { if (!this.tooSoon && T?.name === 'passenger' && T.phase === 'stand') { this.headTwist = 1; this.rigAct = 'hold'; this.speed = 0; this.foley('pop'); this.to(T, 'turn'); T.t = rnd(.2, .9); } return false; }        // the face first
      if (this.tooSoon) return this.warn(q);
      D.paid(q.id); this._bold = 0; const p = this.idea(q.id) || q; if (Math.random() < .3) this.snuff(q.id); M.felt('near', .2);
      if (q.d < 4.2) {
        const w = { sudden: 1.2, silent: .7, gone: .9, behind: 1, dash: q.d > 1.8 ? 1.4 : .3, leap: q.d < 3 ? 1.1 : 0, tilt: .35, haul: .5 }; delete w[this._how]; const lead = this._how = this.roll(w); this.leap(q, lead); return true;
      }
      if (this._fury) return false; this._forced = 'kill'; this.strike(p, 6); this._forced = ''; if (this.mode === 'CHASE') { this.intent = 'kill'; this.chaseStyle = pickOne(['run', 'crawl', 'silent']); this.want.crawl = this.chaseStyle === 'crawl' ? 1 : 0; this.want.ceil = 0; this.silent = this.chaseStyle === 'silent'; this._hunt = { kind: 'near', id: q.id, power: 1, until: this.age + 6 }; this.pauseT = this.freeze = 0; } return true;
    }
    /** Too early in the night to have them, but not to let them know. It is in their face, and the lights go, and then it isn't there. */
    warn(q) {
      if (this.age - (this._warned ?? -99) < 9) return false; this._warned = this.age; const D = this.dare, ps = this.people(); D.paid(q.id); this._bold = 0; this.startFlickerWarning(); this.cry('scream', 1.1); this.snuff(q.id); this.instead();
      const p = this.idea(q.id) || q, id = this.find(p, 1, 4, (k, x, z) => this.eyesOn(x, z, ps, .1) ? -Infinity : -Math.hypot(x - q.x, z - q.z)); if (id < 0) return true; this.put(id); this.faceTo(q.x, q.z); this.murmur(this.pos.x, this.pos.z, 'breath'); this.freeze = rnd(.8, 1.8); return true;
    }

    /** Until it has shown itself (opening.js), and for the first minute of a crossing, it promises not to. */
    get tooSoon() { return !!this.g.prelude || this._first && this.act === 1 && this.age < 60; }
    /** How hard tonight is meant to be: 1 is an ordinary night (crossing.js). */
    get menace() { return this.g.rules?.menace ?? 1; }
    /** How much of it still cares about your light: 1 the first time, and less each time after. Left alone for a few minutes it forgets. */
    nerve(id) { return LADDER([1, .85, .7, .6, .5], this.act) / (1 + (this._dull.get(id) || 0) * .75) / Math.max(.8, this.menace); }
    /** Flat out it is a little quicker than somebody running. Corners, doorways and the slope are what you have. */
    topSpeed() { return CFG.RUN * LADDER([1, 1.02, 1.05, 1.07, 1.09], this.act) * Math.pow(this.menace, .25); }
    /** How much the slope matters to it: hardly, on its hands; entirely, as a liquid. */
    get grip() { const f = this.form; return f.melt > .5 ? 2.2 : f.ceil > .4 ? 0 : f.crawl > .4 ? .15 : .5; }
    isLocal(id) { return id === this.localId; }

    // ─── its voice ───────────────────────────────────────────────────────────────
    /** Make a particular noise with its throat (or its claws). Everybody hears the same performance. */
    cry(name, amount = 1, x, z) {
      if (!this.authority() || !name) return; const own = x === undefined, s = this.throat.perform(name, this.mind, amount), { a, ...rest } = s; if (own) rest.f = 1;
      this.soundAt(name === 'scream' || name === 'roar' ? 'scream' : 'fake', own ? this.pos.x : x, own ? this.pos.z : z, a, rest);
    }
    roar() { this.cry(this.throat.attack({ act: this.act, fury: !!this._fury }, this.mind), 1); }
    /** A small sound. what: 'call' and 'breath' for a particular one, otherwise whatever suits. */
    murmur(x, z, what) {
      if (this.g.scares?.quiet && !what) return; const S = this.mind.self;
      if (what === 'breath') return this.cry('ragged', .8, x, z); if (what === 'call') return this.cry(Math.random() < .6 ? 'call' : 'sob', 1, x, z); if (this.rigAct === 'weep') return this.cry('sob', 1, x, z);
      this.cry(this.throat.pick(x === undefined ? { whisper: .6 + S.mimic, throat: .5, mutter: .4 + S.unstable, growl: .2 + this.mind.malice * .6, clicks: .4 } : { knock: .5, scratch: .7, scrape: .5, drag: .5, whisper: .4 + S.mimic, breath: .3 }), 1, x, z);
    }
    /** On a quiet crossing it has nothing to say to you: only what its feet do. */
    soundAt(kind, ...r) { if (this.g.rules?.hush && (kind === 'fake' || kind === 'scream' || kind === 'mimic' || kind === 'dart')) return; super.soundAt(kind, ...r); }
    voiceTick(dt) {
      this.throat.tick(dt); if (!this.active || this.occupied > 0) return; const c = this._vc || (this._vc = {}), f = this.form; let near = 99; for (const b of this.belief.values()) near = Math.min(near, Math.hypot(b.x - this.pos.x, b.z - this.pos.z));
      c.mode = this.mode; c.tac = this.tac?.name; c.d = near; c.moving = this.speed > .4; c.silent = this.silent; c.hidden = this.hidden || this.hushed || this.mum; c.melt = f.melt; c.ceil = f.ceil; c.human = f.human; c.wall = f.wall || 0; c.dark = this.g.dark; c.act = this.act;
      const n = this.throat.idle(dt, c, this.mind); if (n) this.cry(n, .9);
    }

    // ─── who is where ────────────────────────────────────────────────────────────
    people() {
      const out = [], mp = this.g.mp, local = mp?.peer?.id || 'local';
      this.players((id, p, speed) => {
        const r = id === local ? null : mp?.remotes?.get(id);
        let fx, fz, fy = 0;
        if (r) { const yaw = p.yaw ?? r.yaw ?? 0; fx = -Math.sin(yaw); fz = -Math.cos(yaw); fy = Math.sin(p.pitch || 0); }
        else { this.g.camera.getWorldDirection(LOOK); fx = LOOK.x; fz = LOOK.z; fy = LOOK.y; }
        const l = Math.hypot(fx, fz) || 1, cell = this.cellNear(p.x, p.z);
        out.push({ id, x: p.x, z: p.z, cell, speed, fx: fx / l, fz: fz / l, fy, d: Math.hypot(p.x - this.pos.x, p.z - this.pos.z) });
      });
      return out;
    }
    /** Everybody as it understands them. Whoever it is looking at right now is where they are; the rest are where it last knew. */
    believed(ps = null) {
      const out = this._bel || (this._bel = []); out.length = 0;
      for (const [id, b] of this.belief) {
        b.since = this.age - b.t; let live = null;
        if (b.sight && b.since < .4) { ps ||= this.people(); live = ps.find(q => q.id === id); if (live) { b.x = live.x; b.z = live.z; b.cell = live.cell; b.fx = live.fx; b.fz = live.fz; b.fy = live.fy; b.speed = live.speed; } }
        if (!live && b.since > 1.2) b.speed = 0;
        b.d = Math.hypot(b.x - this.pos.x, b.z - this.pos.z); if (b.cell >= 0) out.push(b);
      }
      return out;
    }
    /** Whoever it is most interested in: near, on their own, freshly noticed, and to its taste. */
    nearest(ps = this.believed()) {
      let b = null, bs = -Infinity; for (const p of ps) { if (p.cell < 0) continue; const s = -p.d - (p.since || 0) * .6 - (p.vague ? 8 : 0) - (p.others ? 9 * (1 - this.mind.malice * .5) : 0) + (this.belief.size > 1 ? this.mind.pull(p.id) : 0); if (s > bs) { bs = s; b = p; } } return b;
    }
    /** Somebody just made themselves known to it: with a light, a blow, a hand on its arm. */
    idea(id) { const t = this.people().find(q => q.id === id && q.cell >= 0); if (!t) return null; let b = this.belief.get(id); if (!b) this.belief.set(id, b = { id }); Object.assign(b, { x: t.x, z: t.z, cell: t.cell, speed: t.speed, fx: t.fx, fz: t.fz, fy: t.fy, d: t.d, t: this.age, seenT: this.age, sight: true, vague: false, since: 0 }); return b; }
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
        if (D[id] < lo || D[id] > hi || !this.g.world.flat(id)) continue;
        const x = (id / n | 0) * CELL, z = (id % n) * CELL, s = score(id, x, z, D[id]);
        if (s === -Infinity) continue;
        const v = s + Math.random() * 1.5; if (v > bs) { bs = v; best = id; }
      }
      return best;
    }
    put(id) {
      const [x, z] = this.xz(id); this.pos.set(x, this.g.world.floorAt(x, z), z); this.path.length = 0; this.goal = -1;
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
    canCatch() { const f = this.form; return !this.g.prelude && f.melt < .35 && f.ceil < .45 && f.human < .5 && !this.hidden && !(this.rig?.air > 0); }

    change(mode) {
      if (mode === 'CHASE' && this.mode !== 'CHASE' && !this._forced && this.target != null && this.unsure(this.target, this.people().find(q => q.id === this.target)?.speed)) return;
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
      if (this.occupied > 0) return; const wasAt = this._flashReadyAt, before = this._flashResponse; this._was = this.mode;
      this._mute = true; super.acceptFlash(id, d, remote); this._mute = false;
      if (d?.beam) return;
      if (this._flashReadyAt !== wasAt) { this._flashedBy = id; this._flashedAt = this.age; if (this.tac) this.tac.flashed = true; }
      const lit = this._flashResponse && this._flashResponse !== before;
      if (this._flashResponse && this._flashResponse !== before && this.tac) {
        const response = this._flashResponse, hunt = this._hunt; this.endTactic(); this._flashResponse = response; this._hunt = hunt;
      }
      if (lit) this.answerFlash(id);
    }

    // ─── what it makes of you ────────────────────────────────────────────────────
    /** Drop whatever the hunter had planned and do something else instead. */
    instead(mode = 'STALK') { this._flashResponse = null; this._hunt = null; this._lure = null; this.freeze = 0; this.retreat = false; this.path.length = 0; this.goal = -1; if (this.mode === 'CHASE' || mode !== 'STALK') this.change(mode); this._nearReadyAt = this._lureReadyAt = this.age + rnd(2, 6); }
    /** A camera flash, close up. It staggers: that is worth a second or two the first time, and next to nothing the fourth. Then it comes. */
    answerFlash(id) {
      const M = this.mind, p = this.idea(id), q = this.nerve(id), act = this.act; M.felt('flash', .3); this._dull.set(id, (this._dull.get(id) || 0) + 1); if (this._fury || !p) return;
      this.dare.lit(id, Math.hypot(p.x - this.pos.x, p.z - this.pos.z), .24); const reel = (.3 + 1.7 * q) * (1 - .75 * this._bold); if (this._flashResponse) this._flashResponse.until = this.age + reel; if (this._hunt?.kind === 'flash') this._hunt.until = this.age + reel + 3.5 + act * .5;
      this.cry(q > .45 ? 'pain' : 'surprise', 1); const after = this._was === 'CHASE';
      const how = M.decide('flash', {
        charge: (this.g.prelude ? 0 : this.tooSoon ? .2 : LADDER([.9, 1.3, 1.8, 2.2, 2.6], act)) * (.5 + M.malice * 1.4), solid: .7 * q, sink: .35 + M.fear * .3, drink: .3 + M.malice * .4,
        flee: Math.max(0, M.fear - .4) * 2 * q, weep: after ? 0 : .25 + M.mercy * .3, come: after ? .3 : .5 + M.curiosity * .6, ignore: after ? 0 : .3 + M.curiosity * .3
      });
      if (how === 'charge') return;                                                                    // the hunter's own answer
      this.instead();
      if (how === 'flee') { this._hunt = { kind: 'flee', id, x: p.x, z: p.z, cell: p.cell, until: this.age + rnd(2, 3.5) }; this.retreat = true; this.planT = 0; }
      else if (how === 'solid') this.freeze = reel + rnd(.4, 2) * q;
      else if (how === 'sink') this.begin(act > 1 && Math.random() < .6 ? 'flood' : 'seep', p);
      else if (how === 'weep') this.begin('weep', p, { here: true });
      else if (how === 'come') this.begin('gaze', p, { step: true });
      else if (how === 'drink') { this.torch(id, -rnd(.15, .35)); this.foley('hiss'); if (Math.random() < .5) this.strike(p, 3.5); else this.begin('gaze', p, { step: true }); }
      else this.pauseT = rnd(.3, 1);
    }
    /**
     * A torch on its face, ten times a second for as long as you hold it there. Once it is after you
     * this does nothing at all. Before that it is a thing to be curious or cross about, and the longer
     * you keep doing it the more likely it is to be cross.
     */
    onBeam(id) {
      if (this.mode === 'CHASE' || this._fury || this._flashResponse || this.occupied > 0 || this.form.melt > .5 || this.hidden) return;
      const g = (this._glare.get(id) || 0) + .1; this._glare.set(id, g); { const w = this.dare.of(id); if (w.d < 6.5 && w.close > -.3) this.dare.lit(id, w.d, .012); }
      if (g > this._glareAt && !this.tooSoon && !this.form.human) {
        this._glare.set(id, 0); this._glareAt = rnd(2.5, 6) / this.menace; const p = this.idea(id); if (!p) return; this._dull.set(id, (this._dull.get(id) || 0) + .4);
        if (Math.random() < LADDER([.15, .35, .5, .6, .7], this.act)) this.snuff(id); this.freeze = 0; this.strike(p, 4); return;
      }
      if (this.tac || this.freeze > 0 || this.age - (this._beamSeen.get(id) ?? -99) < 7) return; this._beamSeen.set(id, this.age); this.answerBeam(id);
    }
    answerBeam(id) {
      const M = this.mind, p = this.idea(id), act = this.act; M.felt('beam', .12); if (!p) return; if (Math.random() < .2 + M.fear * .3) this.cry('surprise', .7);
      const how = M.decide('beam', {
        ignore: 1, stare: .7, come: .6 + M.curiosity * .8 + act * .1, mirror: .3 + M.curiosity * .4, sink: .3, snuff: this.age > this._snuffAt ? LADDER([.1, .4, .6, .8, .9], act) * (.4 + M.malice) : 0,
        charge: this.tooSoon ? 0 : M.malice * LADDER([.5, 1, 1.4, 1.8, 2.2], act) * this.menace, flee: Math.max(0, M.fear - .5) * 2 * this.nerve(id)
      });
      if (how === 'ignore') return; this.instead();
      if (how === 'flee') { this._hunt = { kind: 'flee', id, x: p.x, z: p.z, cell: p.cell, until: this.age + rnd(2, 3) }; this.retreat = true; this.planT = 0; }
      else if (how === 'charge') this.strike(p, 3.5); else if (how === 'sink') this.begin(act > 1 && Math.random() < .5 ? 'flood' : 'seep', p); else if (how === 'mirror') this.begin('mirror', p);
      else { if (how === 'snuff') this.snuff(id); this.begin('gaze', p, { step: how !== 'stare' }); }
    }
    /** Puts the torch out. It can be switched straight back on, for whoever remembers to. */
    snuff(id) {
      if (this.age < this._snuffAt) return; this._snuffAt = this.age + rnd(25, 50); this.foley('hiss');
      if (this.isLocal(id)) { const f = this.g.flash; if (f) { f.battery = clamp(f.battery - .06, .03, 1); f.snuff?.(); } } else this.g.mp?.tell?.(id, { t: 'world-event', e: 'torch', d: -.06, out: 1 });
    }

    // ─── on the floor ────────────────────────────────────────────────────────────
    /** Somebody has put a foot in it. */
    underfoot(ps) {
      const f = this.form; if (this.tooSoon || f.melt < .6 || this.hidden || f.ceil > .3 || this.occupied > 0 || this.caught && this.age - this.caught.time < 2.5) return false;
      for (const q of ps) if (Math.hypot(q.x - this.pos.x, q.z - this.pos.z) < REACHES && !(q.speed < .5 && ((this._grace.get(q.id) || 0) > this.age || this.breathOf(q.id)?.calm)) && !this.unsure(q.id, q.speed) && this.line(this.pos.x, this.pos.z, q.x, q.z)) { this.leap(q); return true; }
      return false;
    }
    leap(q, lead = 'leap') {
      if (this.tac) this.endTactic(true); this._hunt = null; this._flashResponse = null; if (this._fury) this.endFury(); this.take(q.id, q, { lead });
      this.known = null; this.target = null; this.change('SEARCH'); this.pauseT = 2;
    }
    addFury(id, amount) { super.addFury(id, this.tooSoon ? 0 : amount * (.15 + this.mind.malice * 1.5)); }

    /** What this chase is for. You don't get told. */
    pickIntent() {
      const M = this.mind, play = LADDER([1, .6, .38, .25, .16], this.act) / this.menace;
      this.intent = this._forced || M.decide('chase', { kill: this.tooSoon ? 0 : LADDER([.7, 1, 1.2, 1.4, 1.6], this.act) * (.6 + M.malice * 1.4), bluff: play * (.45 + M.curiosity * .5 + M.mercy * .4), herd: this._hunt && this._hunt.kind !== 'ordinary' ? 0 : play * (.3 + M.curiosity * .4) });
      if (this.intent === 'herd') this._hunt = null;
      else if (this.intent === 'kill' && this._hunt) this._hunt.until = Math.max(this._hunt.until, this.age + rnd(3, 5) + this.act * 1.3);          // it means this one
      this.haltAt = rnd(1.3, 7);
    }
    /** From outside: go for them. As a rule nobody, including the caller, knows if it means it. */
    provoke(id) { if (this._fury || !this.active) return; const p = this.idea(id) || this.nearest(); if (p) this.strike(p, rnd(3, 6)); }

    /** What it does to a torch, whoever is holding it. full: how charged it ends up, otherwise a change. */
    torch(id, change, full) {
      if (this.isLocal(id)) { const f = this.g.flash; if (f) f.battery = full ?? clamp(f.battery + change, .03, 1); return; }
      this.g.mp?.tell?.(id, { t: 'world-event', e: 'torch', d: change, full });
    }
    tellOne(id, text, ms) { if (this.isLocal(id)) this.g.say?.(text, ms); else this.g.mp?.tell?.(id, { t: 'world-event', e: 'say', text, ms }); }

    /** Close enough to touch by accident. */
    pounces(near) {
      const M = this.mind, p = this.idea(near.id); M.felt('near', .15); if (!p || this._bold > .3 && !this.tooSoon) return true;
      const how = M.decide('near', { pounce: (this.tooSoon ? 0 : LADDER([.9, 1.8, 2.6, 3.4, 4], this.act)) * (.6 + M.malice), ignore: .3 + M.fondness * .7, gaze: .4 + M.curiosity * .4, sink: .3, back: Math.max(0, M.fear - .4) });
      if (how === 'pounce') return true;
      this._nearReadyAt = this.age + rnd(1.5, 6);
      if (how === 'gaze') this.begin('mercy', p, { kind: 'spare' }); else if (how === 'sink') this.begin('seep', p);
      else if (how === 'back') { this.instead(); this._hunt = { kind: 'flee', id: p.id, x: p.x, z: p.z, cell: p.cell, until: this.age + 3 }; this.retreat = true; }
      return false;
    }

    /** It has hold of you. True = it lets go. */
    spares(id) {
      if ((this._grace.get(id) || 0) > this.age) return true; if (this.dare.bold(id) > .3 && !this.tooSoon) { this.mind.spared = 0; return false; }
      const M = this.mind, p = this.idea(id), juice = this.isLocal(id) ? this.g.flash?.battery ?? .5 : this.g.mp?.remotes?.get(id)?.battery ?? .5;
      const how = M.decide('catch', {
        kill: this.tooSoon ? 0 : LADDER([1.3, 2.6, 4, 5.5, 7], this.act) * this.menace * (.6 + M.malice * 1.3) * (1 + M.spared * .8) * (this.intent === 'bluff' ? .6 : 1),
        spare: .3 + M.mercy * .9, pass: .25 + M.curiosity * .4, take: juice > .3 ? .2 + M.malice * .35 : 0, give: juice < .8 ? .1 + M.fondness * .9 : 0
      });
      if (how === 'kill' || !p) { M.spared = 0; return false; }
      M.spared++; if (this._fury) this.endFury();
      this._grace.set(id, this.age + rnd(4, 9)); this.begin('mercy', p, { kind: how }); return true;
    }

    // ─── what the ship is good for ───────────────────────────────────────────────
    /** Will the plating hold it all the way from one cell to the next? Beams, signs and tall rooms say no. The ship does not change, so this is only asked once. */
    holds(a, b) {
      const w = this.g.world, n = w.n; if (this._plate?.w !== w) this._plate = { w, m: new Map() }; const k = Math.min(a, b) * n * n + Math.max(a, b), m = this._plate.m; let v = m.get(k);
      if (v === undefined) { const [x, z] = this.xz(a), [X, Z] = this.xz(b); m.set(k, v = w.flat(a) && w.flat(b) && w.canHang(x, z, (X - x) / CELL, (Z - z) / CELL, CELL)); } return v;
    }
    /** The way over: from here to a cell without once coming down, as cells. ok: which goals will do (default: that one). Null if there isn't one. */
    overWay(goal, most = 12, ok = null, a = this.cellId(this.pos.x, this.pos.z)) {
      const w = this.g.world, n = w.n; if (a < 0 || !w.flat(a)) return null; const from = new Map([[a, -1]]), q = [a], dep = new Map([[a, 0]]); let hit = !ok && a === goal ? a : -1;
      for (let h = 0; h < q.length && hit < 0; h++) { const c = q[h], d = dep.get(c); if (d >= most) continue; for (let i = 0; i < 4; i++) { const X = (c / n | 0) + DIRS[i][0], Z = c % n + DIRS[i][1], k = X * n + Z; if (X < 0 || Z < 0 || X >= n || Z >= n || from.has(k) || !w.goes(c, k, i) || !this.holds(c, k)) continue; from.set(k, c); dep.set(k, d + 1); q.push(k); if (ok ? ok(k, d + 1) : k === goal) { hit = k; break; } } }
      if (hit < 0) return null; const out = []; for (let c = hit; c !== a; c = from.get(c)) out.push(c); return out.reverse();
    }
    /** What lies between it and p, in the terms of something that can use any side of a corridor. All 0..1 except straight, in cells. */
    terrain(p) {
      const w = this.g.world, n = w.n, a = this.cellId(this.pos.x, this.pos.z), t = { straight: 0, over: 0, wall: 0, open: 0, clutter: 0, stairs: 0, lit: Math.min(1, w.lightAt(this.pos.x, this.pos.z) * 1.6) }; if (a < 0) return t;
      const cx = a / n | 0, cz = a % n, dx = p.x - this.pos.x, dz = p.z - this.pos.z, ax = Math.abs(dx) > Math.abs(dz), sx = ax ? Math.sign(dx) : 0, sz = ax ? 0 : Math.sign(dz); let x = cx, z = cz, held = 0, side = 0;
      for (let k = 0; k < 6; k++) { const X = x + sx, Z = z + sz; if (!this._isFloor(X, Z)) break; if (this.holds(x * n + z, X * n + Z)) held++; if (!w.open(X + sz, Z + sx) || !w.open(X - sz, Z - sx)) side++; if (w.stairsAt(X * CELL, Z * CELL)) t.stairs = 1; x = X; z = Z; t.straight++; }
      if (t.straight) { t.over = held / t.straight; t.wall = side / t.straight; } for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) { if (!i && !j) continue; if (this._isFloor(cx + i, cz + j)) t.open += 1 / 8; else if (w.open(cx + i, cz + j)) t.clutter += 1 / 8; } return t;
    }

    // ─── chasing, six ways ───────────────────────────────────────────────────────
    /** On its feet where there is room to run; on its hands among the furniture; along the wall or overhead where a corridor lets it, and not at all where it doesn't. */
    chaseWeights(p) {
      const T = this.terrain(p), S = this.mind.self, wet = this.g.water || 0, blind = p.fx !== undefined && ((this.pos.x - p.x) * p.fx + (this.pos.z - p.z) * p.fz) / (p.d || 1) < .2 ? 1 : 0, long = T.straight >= 2 ? 1 : 0;
      return {
        run: .7 + T.straight * .16 + T.open * .5 - T.clutter, crawl: .6 + T.clutter * 1.8 + T.stairs * 2 + (1 - T.lit) * .4 + S.unstable * .4, lurch: .35 + S.unstable * .9 + (p.d < 9 ? .2 : 0),
        silent: (blind ? .9 : .2) + (1 - T.lit) * .3 + S.stalker * .8, ceiling: long && p.d > 6 && T.over > .7 && !T.stairs ? (.6 + T.over * .7 + S.opportunist * .8) * (1 - wet * .4) : 0, wall: long && p.d > 5 && T.wall > .7 && !T.stairs ? .5 + T.wall * .6 + S.aggressor * .5 : 0
      };
    }
    pickChaseStyle(keep) {
      const p = this.belief.get(this.target) || this.nearest() || { x: this.pos.x, z: this.pos.z, d: 9 }; p.d = Math.hypot(p.x - this.pos.x, p.z - this.pos.z); const w = this.chaseWeights(p); if (this.chaseStyle in w) w[this.chaseStyle] *= keep ? 2.6 : .4; const s = this.roll(w);
      if (!keep) { this.styleT = 0; this.stamina = rnd(14, 24) + this.act * 5; } this.restyleT = rnd(3.5, 7); if (keep && s === this.chaseStyle) return; this.chaseStyle = s; this.lurchT = 0; this.lurchOn = false;
      this.want.crawl = s === 'crawl' ? 1 : 0; this.want.ceil = s === 'ceiling' ? 1 : 0; this.silent = s === 'silent'; this.gently = false; this.dropAt = this.styleT + rnd(3.4, 6.5);
    }
    /**
     * Which wall it is on, if either. Everybody has to see it on the same one, so it is settled here, for the rig (gloo.js: surface).
     * Only while it is going somewhere, along something it can hold, and it gets down in time for whatever is bolted there.
     */
    wallTick(dt) {
      const W = this.want, f = this.form, R = this.rig, w = this.g.world; this.wallT = (this.wallT ?? 4) - dt; const chase = this.mode === 'CHASE', may = R?.probe && !W.ceil && !W.melt && !W.human && f.ceil < .02 && f.melt < .02 && f.human < .02 && this.speed > .6 && !w.stairsAt(this.pos.x, this.pos.z) && !(this.freeze > 0) && !this._rush && !this.rigAct, near = this.nearest()?.d ?? 99, h = Math.max(1, Math.hypot(this.dir.x, this.dir.z)), y = this.group.rotation.y, along = Math.sin(y) * this.dir.x / h + Math.cos(y) * this.dir.z / h > .9;
      if (W.wall) { this.wallLen -= dt; const d = R.probe(w, W.wall); if (!may || !along && this.wallLen < 90 && (this.wallOff = (this.wallOff || 0) + dt) > .25 || !d || d > 2.7 || this.wallLen <= 0 || chase && near < 4.4 || !R.wallClear(w, this.speed, W.wall)) { W.wall = 0; this.wallT = chase ? rnd(1.5, 4) : rnd(7, 24); } else if (along) this.wallOff = 0; return; }
      if (this.wallT > 0) return; this.wallT = .4; if (!may || !along || this.act < 2 && !chase || chase && (this.chaseStyle !== 'wall' || near < 6)) return; if (!chase && Math.random() > (this.silent ? .1 : .22)) { this.wallT = rnd(3, 8); return; }
      const ok = q => { const d = R.probe(w, q); return d && d < 2.6 && R.wallClear(w, this.speed + 1.5, q) ? d : 0; }, l = ok(-1), r = ok(1); if (!l && !r) return; W.wall = l && (!r || l < r) ? -1 : 1; this.wallLen = rnd(2.2, 6.5); this.wallOff = 0;
    }
    getChaseSpeed(base) {
      const v = super.getChaseSpeed(base);
      if (this.intent === 'herd' && this.dist() < 6.5) return this.dist() < 5 ? 0 : v * .5;                    // it wants you to go that way
      if (v < base) return v;                                // cornered prey is approached slowly
      if (this.chaseStyle === 'lurch') return this.lurchOn ? base * 1.55 : base * .3;
      if (this.chaseStyle === 'crawl') return base * 1.08; if (this.chaseStyle === 'ceiling' && this.form.ceil > .5) return base * .96;
      if (this.chaseStyle === 'silent') return Math.max(CFG.WALK * 1.4, base * .9);
      return base;
    }
    styleTick(dt) {
      if (this.mode !== 'CHASE' || this._fury || this._flashResponse) { if (!this.tac) { this.want.crawl = this.speed > 8 ? 1 : 0; this.want.ceil = 0; this.silent = false; } return; }
      this.styleT += dt;
      if ((this.restyleT -= dt) <= 0) this.dist() > 5 && this.form.ceil < .05 ? this.pickChaseStyle(true) : this.restyleT = 1;
      // Not every charge is one. Not every one that stops has stopped.
      if (this.intent === 'bluff' && this.styleT > .8) {
        const p = this.nearest();
        if (p && p.d < this.haltAt) {
          const M = this.mind, how = M.decide('halt', { gaze: 1, sink: .7, back: .3 + M.fear * .5, weep: .25 + M.mercy * .3, mirror: .4 + M.curiosity * .4, mean: this.tooSoon ? 0 : LADDER([.4, .7, 1, 1.3, 1.6], this.act) * (.5 + M.malice) });
          if (how === 'mean') { this.intent = 'kill'; this.pauseT = rnd(.4, 1.3); }
          else { this.instead(); this.foley('hiss'); if (how === 'gaze') this.begin('gaze', p, { step: Math.random() < .3 }); else if (how === 'sink') this.begin('seep', p); else if (how === 'weep') this.begin('weep', p, { here: true }); else if (how === 'mirror') this.begin('mirror', p); else { this._hunt = { kind: 'flee', id: p.id, x: p.x, z: p.z, cell: p.cell, until: this.age + rnd(2, 4) }; this.retreat = true; } }
          return;
        }
      }
      if (this.chaseStyle === 'lurch' && (this.lurchT -= dt) <= 0) { this.lurchOn = !this.lurchOn; this.lurchT = this.lurchOn ? rnd(.5, 1.3) : rnd(.25, .8); if (this.lurchOn) this.foley('squelch', 1.4); }
      if (this.want.ceil && (this.styleT > this.dropAt || this.dist() < 2.6)) {
        this.want.ceil = 0; this.gently = false; if (this.form.ceil > .5) this.pauseT = .55; this.chaseStyle = 'run'; this.restyleT = rnd(2, 5);
      }
      // It loses interest, or pretends to
      if (this.styleT > this.stamina && !this._hunt && this.dist() > 5) {
        this.stamina = 99; this.mind.resolve('chase', this.intent, -.5); this.change('SEARCH');
        this.tacT = Math.random() < .5 ? 0 : rnd(3, 14);
      }
    }

    // ─── being looked at ─────────────────────────────────────────────────────────
    /** Called by the hunter once somebody has watched it for a moment. True = handled. */
    onWatched(d, by) {
      if (this.tac || this.watchCD > 0) return true;
      this.watchCD = rnd(3, 8);
      const M = this.mind; M.felt('stare', .15);
      const shy = LADDER([1, .6, .35, .2, .12], this.act), w = { flee: Math.max(0, M.fear - .3) * 1.6 * shy, statue: 1.3, sink: .8, stare: 1.1, slip: .5 * shy + M.fear * .3, approach: .7 + M.curiosity * .8 + this.act * .12, ignore: .7, mirror: .4 + M.curiosity * 1.1, weep: .2 + M.mercy * .5, charge: this.tooSoon ? 0 : (.25 + M.malice) * LADDER([.35, .7, 1, 1.3, 1.6], this.act) * this.menace };
      if (d < 11) { w.flee = 0; w.sink *= 1.4; }
      delete w[this.lastReact];
      const r = this.lastReact = M.decide('watched', w), p = (by && this.idea(by)) || this.nearest();
      if (!p || r === 'flee') return false;                  // the hunter's own dart
      if (r === 'ignore') return true;
      if (r === 'charge') { this.strike(p, 4); return true; }
      if (r === 'sink') return this.begin('seep', p);
      if (r === 'slip') return this.begin('observe', p, { away: true });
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
      if (!this._forced && this.mode !== 'CHASE' && this.unsure(p.id, this.people().find(q => q.id === p.id)?.speed)) { if (this.tac) this.endTactic(true); this.watchCD = Math.max(this.watchCD || 0, 3); return; }
      if (this.tac) this.endTactic(true);
      this.target = p.id; this.known = { x: p.x, z: p.z, cell: p.cell, time: this.age };
      if (this.tooSoon || this.act === 1 && !this._forced && Math.random() < .2) { super.change('STALK'); this.retreat = !(this._bold > .15); return; }
      this._hunt = { kind: 'ordinary', id: p.id, until: this.age + secs };
      this.change('CHASE');
    }

    // ─── choosing ────────────────────────────────────────────────────────────────
    begin(name, p, extra) {
      const T = this[`t_${name}`]; if (!T) return false;
      if (this.tac) this.settle(this.tac);
      const tac = { name, phase: 'start', t: 0, T: 0, id: p.id, ...extra };
      this._hunt = null; this._lure = null; this._staring = false; this._peeking = this.peeking = false; this.retreat = false; this.freeze = 0;
      this._stepping = true; super.change('STALK'); this._stepping = false;
      this.path.length = 0; this.goal = -1; this.target = p.id;
      this.tac = tac;
      if (T.call(this, 0, tac, p, this.people()) === false) { this.endTactic(); return false; }
      // Some of what it does on the floor it would sooner do from overhead, if nobody sees it go up and the plating will hold it
      const W = this.want; if (OVERHEAD[name] && this.act > 1 && this.tac === tac && !this.hidden && !(W.melt || W.human || W.crawl || W.ceil) && Math.random() < OVERHEAD[name] && this.g.world.ceilAt(this.pos.x, this.pos.z) <= 5 && this.g.world.canHang(this.pos.x, this.pos.z, 0, 0, .2)) { W.ceil = 1; this.silent = true; this.gently = true; }
      this.lastTac = name; this.novel[name] = .1; tac.was = this.situation(p); tac.score = -.35; this._doubtT = rnd(2, 4);
      return true;
    }
    /** Put its shape back and take note of how that went. */
    settle(t, attackFrom) {
      // Did it work on them? Running counts. So does being worth walking up to.
      if (t.was) this.mind.resolve('tactic', t.name, clamp(t.score + (attackFrom ? .3 : 0) - (t.flashed ? .15 : 0), -1, 1));
      this.hushT = 0;
      this.gently = !attackFrom && this.want.ceil > 0; if (t.over) this.passing(t, 0);                    // comes down by the wall, unless it is coming for somebody
      Object.assign(this.want, { melt: 0, ceil: 0, crawl: 0, human: 0, wall: 0 }); this.hushed = this.mum = false;
      this.rigAct = ''; this.hidden = this.silent = false; this.headTwist = this.note = 0; this.disturbsLights = true; this.face = null; this._headYaw = 0;
    }
    endTactic(attackFrom) {
      const t = this.tac; if (!t) return;
      const wasHidden = this.hidden; this.tac = null; this.settle(t, attackFrom);
      if (wasHidden) { const ps = this.people(), p = this.nearest(); if (p) this.putUnseen(p, ps, 6, 13); }
      this._stepping = false; this.path.length = 0; this.goal = -1; this.planT = 0; this.senseT = 0;
      const gap = (MOODS[this.mood].gap) * (1.25 - this._aggression * .5) * LADDER([.8, .58, .46, .36, .3], this.act) * (this.g.rules?.gap ?? 1) / this.menace * (1.15 - this.mind.self.aggressor * .5 - this.mind.self.unstable * .4);
      this.tacT = 3 - Math.log(1 - Math.random() * .97) * gap;
    }
    choose(p) {
      const w = {}, A = this.memory, id = p.id, m = MOODS[this.mood], wet = this.g.water || 0, M = this.mind, me = M.self, dark = this.g.dark ? 1 : 0;
      const fresh = p.since < 4 && !p.vague, sees = p.sight && fresh, run = p.speed > 4, still = p.speed < .3, H = h => A.trait(id, h), party = p.others ? 1 : 0;
      if (fresh) {
        w.seep = 1 + (sees ? .4 : 0); w.passenger = (still ? .7 : 1.1) * (party ? .5 : 1); w.porthole = .9; w.shadow = p.speed > .4 && !party ? 1.6 - H('lookBack') : .15; w.statue = .5 + H('lookBack') * 1.2;
        w.cutoff = (run ? 2 : p.speed > .4 ? .8 : 0) * (.4 + M.malice * 1.2) * (.7 + H('run') * .8); w.lurk = .6 + H('run') * .8 + wet * .4;
        w.lead = this.g.nextObjective?.() >= 0 ? (.6 + M.curiosity * .4 + M.fondness * .8) * (.5 + H('curious')) : 0; w.mirror = sees ? .5 + M.curiosity : 0; w.weep = (.35 + M.mercy * .6) * (.6 + H('curious') * .7); w.guard = .15 + M.fondness * .8;
        w.observe = .7 + M.curiosity * .6 + H('busy') * .6 + party * .7; w.tail = still ? .3 : 1.1 + M.curiosity * .4 - party * .4; w.feint = p.d < 22 ? .35 + H('jumpy') * .7 : .15;
        w.behind = this.act > 1 && !party && still && p.d < 20 ? (.5 + M.malice * .7) * (1.2 - H('lookBack')) : 0;
      }
      // It doesn't need to see you to go and be above where it last heard you. Best of all for somebody who has stopped
      w.ceiling = p.since < 25 ? (2.6 - wet * .5) * (.7 + M.malice * .7) * (still ? 1.3 : 1) * (fresh ? 1 : .75) * (1 + clamp((this.age - Math.min(this._overAt ?? 0, this.age) - 60) / 25, 0, 8)) : 0;
      if (w.ceiling && (p.d > 60 || !this.overWay(-1, 6, (k, d) => d > 2, p.cell))) w.ceiling = 0;                  // and longer since the last time, the likelier; but only where the plating goes all the way
      w.silence = .45 + this._aggression * .2 + (M.triumph > .4 ? .5 : 0); w.bait = p.d > 9 ? .35 + H('curious') * 1.1 : .1; w.inspect = A.oddity() ? 1.7 : 0;
      w.flood = this.act > 1 && fresh && p.d < 24 ? (.55 + wet * .9 + M.malice * .5) * (party ? .7 : 1) : 0;
      w.search = !fresh && this.memory.since(id) < 45 ? 1.5 : 0; w.vigil = A.haunts(id, 1).length || this.g.workSites?.().length ? .5 + H('busy') * .5 + (fresh ? 0 : .5) + dark * .4 : 0;
      for (const k in w) {
        if (this.act === 1 && !SUBTLE.has(k)) w[k] *= this.tooSoon ? 0 : k === 'ceiling' ? .8 : .25;
        w[k] *= (m[k] ?? 1) * (this.novel[k] ?? 1);
      }
      return w;
    }

    // ─── changing its mind ───────────────────────────────────────────────────────
    situation(p) { return { people: this.belief.size, seen: !!p?.sight && p.since < 1, speed: p?.speed || 0, dark: !!this.g.dark, flashed: this.age - (this._flashedAt ?? -99) < 2, lit: this.seenT > .4, lost: p ? p.since || 0 : 99 }; }
    /** Is this still a good idea? Returns true if it dropped what it was doing. */
    reconsider(T, p) {
      const M = this.mind, c = M.doubt(T.was, this.situation(p), T.T); if (Math.random() > c * .55) return false;
      const near = p.d < 9 && !p.vague, w = { carry: 1.1, leave: .4 + M.fear * .6, slip: .35 + M.curiosity * .3, strike: near && !this.tooSoon ? (.3 + M.malice) * LADDER([.3, .8, 1.1, 1.4, 1.7], this.act) : 0, search: p.since > 3 ? 1.1 : 0, inspect: this.memory.oddity(12) ? .8 : 0 };
      const how = M.decide('rethink', w); T.was = this.situation(p); this._thought = { from: T.name, to: how, t: this.age };
      if (how === 'carry' || how === T.name) return false;
      this._stepping = false;
      if (how === 'strike') this.strike(p, 3); else if (how === 'slip') this.begin('observe', p, { away: true }); else if (how === 'leave') this.endTactic(); else if (!this.begin(how, p)) this.endTactic();
      return true;
    }
    /** What it does with a chase that isn't going anywhere, or that has stopped being fun. */
    pursuitTick(dt) {
      const P = this._pursuit ||= { t: 0, next: rnd(2.5, 4), was: null }; P.t += dt; const p = this.belief.get(this.target); if (!p) return false; P.was ||= this.situation(p);
      if (P.t < P.next || this._hunt?.kind === 'near') return false; P.next = P.t + rnd(1.6, 3); p.since = this.age - p.t; p.d = Math.hypot(p.x - this.pos.x, p.z - this.pos.z);
      const M = this.mind, c = M.doubt(P.was, this.situation(p), P.t * 2) + (p.others ? .15 : 0) + (this.memory.ploy(p.id) ? .12 : 0), warm = p.since < 1 ? .3 : 1; if (Math.random() > c * LADDER([.8, .55, .4, .3, .22], this.act)) return false;
      const how = M.decide('pursuit', { press: 1.6 + M.malice, leave: (.3 + M.mercy * .3 + M.fear * .3) * warm, slip: (.4 + M.curiosity * .4) * warm, flood: this.act > 1 && p.d < 16 ? .5 : 0, cutoff: p.speed > 4 ? .7 : .1, feint: .3, search: p.since > 1 ? 1 : 0 }); this._thought = { from: 'chase', to: how, t: this.age };
      if (how === 'press') { P.was = this.situation(p); return false; }
      M.resolve('chase', this.intent, -.4); this.instead('SEARCH'); if (how === 'slip') this.begin('observe', p, { away: true }); else if (how !== 'leave') this.begin(how, p); else { this.known = null; this.tacT = rnd(3, 9); this.change('PATROL'); } return true;
    }
    /** It has just caught sight of somebody, and nothing says it has to do anything about it. */
    encounter(o) {
      if (this.age < this._reactAt || this.tac) return this.age < this._reactAt; const M = this.mind, p = this.idea(o.id); if (!p) return false; p.others = o.others; p.busy = o.busy;
      this._reactAt = this.age + rnd(4, 9); const was = this.memory.people.get(o.id)?.met || 0;
      const how = M.decide('sight', {
        attack: this.tooSoon || p.d > 18 ? 0 : LADDER([.35, 1, 1.4, 1.9, 2.4], this.act) * this.menace * (.35 + M.malice * 1.3) * (.7 + this._aggression * .6) * (o.others ? .7 : 1), observe: p.d > 7 ? .8 + M.curiosity * .6 + (o.busy ? .5 : 0) : .2, tail: o.speed > .4 ? .9 : .3, STALK: .6,
        stare: p.d > 12 ? .5 : .2, feint: .2, ignore: .3 + (this.tooSoon ? .5 : 0), leave: Math.max(0, M.fear - .35) * LADDER([1, .7, .5, .3, .2], this.act) + (o.others ? .15 : 0)
      });
      if (how !== 'ignore' && how !== 'leave' && !this.silent && Math.random() < .55 - this.mind.self.stalker * .4 - this.mind.self.observer * .4 + (was < 2 ? .25 : 0)) this.cry('notice', .9);
      if (how === 'attack') { this.strike(p, 3.5); return true; } if (how === 'STALK') { this.change('STALK'); return true; }
      if (how === 'stare') { if (!this.tryHallwayStare(o)) this.begin('gaze', p); return true; }
      if (how === 'ignore') { this.known = null; return true; }                                        // walks on. It did see you
      if (how === 'leave') { this._hunt = { kind: 'flee', id: p.id, x: p.x, z: p.z, cell: p.cell, until: this.age + rnd(3, 5) }; this.retreat = true; this.planT = 0; return true; }
      if (!this.begin(how, p)) this.change('STALK'); return true;
    }
    /** Does that idea appeal to it at the moment? */
    fancies(what) { const S = this.mind.self; if (what === 'lure') return Math.random() < .25 + S.deceiver + S.mimic * .8 + S.opportunist * .5; if (what === 'steps') return Math.random() < S.mimic * 2.2 + S.deceiver * .6 + S.unstable * .4; return true; }
    onCaught(id) { this.mind.resolve('chase', 'kill', 1); this.mind.triumph = 1; this.mind.fed = this.mind.persona; this.tacT = Math.max(this.tacT, rnd(6, 20)); this._pursuit = null; }
    /** Its hands are free again, and there are others aboard. What it does next is the most telling thing about it. */
    afterKill() {
      let p = this.nearest(); const by = this.people().filter(q => q.cell >= 0 && q.d < 20).sort((a, b) => a.d - b.d)[0]; if (by) p = this.idea(by.id) || p; if (!p || this.g.over) return; const w = { ...(AFTERWARDS[this.mind.persona] || AFTERWARDS.opportunist) }; if (p.d > 16 || this.tooSoon) delete w.again; if (p.d > 30) delete w.gaze;
      const how = this.mind.decide('after', w); this.mind.fed = null;
      if (how === 'again') { this.roar(); this.strike(p, 5); } else if (how === 'scream') { this.cry('all', 1.1); this.addFury?.(p.id, .3); } else if (how === 'call') { this.cry(Math.random() < .5 ? 'call' : 'sob', 1.1); this.begin('seep', p); }
      else if (how === 'leave') { this._hunt = { kind: 'flee', id: p.id, x: p.x, z: p.z, cell: p.cell, until: this.age + rnd(4, 7) }; this.change('STALK'); this.retreat = true; } else this.begin(how, p);
    }
    /** Bent over the place, busy. It hears you, and for a while it doesn't care. */
    t_feed(dt, T, p, ps) {
      if (T.phase === 'start') { T.life = rnd(6, 13); T.next = .4; this.rigAct = 'squat'; this.to(T, 'busy'); return this.hold(dt); }
      if (T.phase === 'busy') {
        if ((T.next -= dt) <= 0) { T.next = rnd(3.4, 5.2); this.cry(Math.random() < .75 ? 'feed' : 'linger', .9); }
        if (T.t > T.life || p.d < 4.5 && p.sight) { this.rigAct = ''; this.foley('pop'); this.faceTo(p.x, p.z); this.to(T, 'up'); } return this.hold(dt);
      }
      this.faceTo(p.x, p.z); if (T.t < 1.1) return this.hold(dt); const M = this.mind, how = M.decide('fed', { strike: this.tooSoon || p.d > 12 ? 0 : .3 + M.malice * this.act * .4, gaze: p.d < 14 ? .9 : .2, seep: .7, tail: .5 + M.curiosity * .5 });
      if (how === 'strike') { this.strike(p, 3); return true; } return this.begin(how, p);
    }
    /** Where somebody is likely to be, when it doesn't know: something it heard, somewhere they keep going, somewhere with work to do. */
    hunch() {
      const A = this.memory, n = this.g.world.n, at = c => ({ id: this.nearest()?.id || this.localId, cell: c, x: (c / n | 0) * CELL, z: (c % n) * CELL, fx: 0, fz: 1, fy: 0, speed: 0, d: 0, vague: true, since: 9 });
      let b = null; for (const q of this.belief.values()) if (q.cell >= 0 && (!b || q.t > b.t)) b = q; if (b && this.age - b.t < 40) return at(b.cell);
      const o = A.oddity(60), w = [], sites = this.g.workSites?.() || []; if (o) w.push([o.cell, 3]); for (const id of A.people.keys()) for (const h of A.haunts(id, 3)) w.push([h.cell, h.w]); if (sites.length) w.push([pickOne(sites), 1.5]);
      if (!w.length) return null; let s = 0; for (const q of w) s += q[1]; let r = Math.random() * s; for (const q of w) if ((r -= q[1]) <= 0) return at(q[0]); return at(w[0][0]);
    }

    tacticTick(dt) {
      for (const k in this.novel) this.novel[k] = Math.min(1, this.novel[k] + dt / 170);
      this.watchCD -= dt; this.mind.tick(dt); this.voiceTick(dt); if (this.active) this.wallTick(dt);
      if ((this.noteT = (this.noteT || 0) - dt) <= 0) { this.noteT = 1; const q = this.active && this.nearest(); if (q && q.d < 22 && q.since < 1.5) { if (q.speed > 4) this.mind.felt('run', .05); else if (q.speed < .2) this.mind.felt('still', .03); } }
      if ((this.becomeT -= dt) <= 0) {
        this.becomeT = 1; let c = 1e3, together = 0; for (const b of this.belief.values()) { c = Math.min(c, this.age - b.t); if (b.others) together++; } const w = this.g.world;
        const ctx = this._ctx || (this._ctx = {}); ctx.act = this.act; ctx.dark = this.g.dark; ctx.water = this.g.water || 0; ctx.lit = w.lightAt(this.pos.x, this.pos.z); ctx.party = Math.max(1, this.belief.size); ctx.apart = 1 - together / Math.max(1, this.belief.size); ctx.contact = Math.exp(-c / 25);
        for (const [id, v] of this._dull) this._dull.set(id, v * .991); for (const [id, v] of this._glare) this._glare.set(id, Math.max(0, v - .25));
        if (this.mind.become(1, ctx)) this.onPersona?.(this.mind.persona);
      }
      if ((this.moodT -= dt) <= 0) { this.moodT = rnd(40, 95); const S = this.mind.self, w = { curious: .3 + S.observer + S.stalker * .6, patient: .3 + S.opportunist + S.deceiver * .5 + S.stalker * .4, hungry: .3 + S.aggressor * 1.6 + this.mind.frust * .4, playful: .3 + S.mimic + S.deceiver * .6 + S.unstable }; delete w[this.mood]; this.mood = this.roll(w); }
      if (!this.active) { if (this.tac) this.endTactic(); this.styleTick(dt); return false; }
      if (this.form.melt > .6 && this.underfoot(this.people())) return true;

      if (this.hunger(dt)) return !!this.tac;
      const T = this.tac;
      if (T) {
        const ps = this.people(), bs = this.believed(ps), p = bs.find(q => q.id === T.id) || this.nearest(bs);
        if (!p || (T.T += dt) > (T.name === 'ceiling' ? 110 : 58)) { this.endTactic(); return false; }
        T.t += dt; T.id = p.id; this.target = p.id; this.known = { x: p.x, z: p.z, cell: p.cell, time: this.age };
        // What it can tell this is doing to them
        if (p.sight && p.since < .5) { if (p.speed > 4 && T.v0 !== undefined && T.v0 < 4) T.score = Math.min(1, T.score + .45); T.v0 = p.speed; } if (this.seenT > .5) T.score = Math.min(1, T.score + dt * .12);
        this._stepping = true;
        if ((this._doubtT -= dt) <= 0) { this._doubtT = rnd(1.4, 2.6); if (SOFT.has(T.phase) && !this.form.human && this.reconsider(T, p)) { this._stepping = false; return !!this.tac; } }
        const r = this[`t_${T.name}`](dt, T, p, ps);
        this._stepping = false;
        if (r === false) { if (this.tac === T) this.endTactic(); return false; }
        return true;
      }
      this.styleTick(dt);
      if (this.mode === 'CHASE' && !this._fury && !this._flashResponse) { if (this.pursuitTick(dt)) return false; } else this._pursuit = null;
      if (this.mode === 'CHASE' || this._hunt || this._lure || this._staring || this._peeking) return false;
      // The ship is big, and it does not need the corridors to get round it. But it has to have an idea where to go.
      const near = this.nearest();
      if (!near || near.d > 26 || near.since > 10) { if ((this.farT = (this.farT ?? 20) - dt) <= 0) { this.farT = rnd(4, 13) * (1.6 - this.act * .2); const ps = this.people(), h = this.hunch(); if (h && !this.eyesOn(this.pos.x, this.pos.z, ps, 0) && this.putUnseen(h, ps, 3, 8)) { this.known = { x: h.x, z: h.z, cell: h.cell, time: this.age }; this.change(this.mind.decide('arrive', { STALK: .5 + this.mind.curiosity, AMBUSH: .8, INVESTIGATE: .9 })); } } }
      // Nothing else it does is as good as this, so it never leaves it for long. Once it is time, it waits for you to walk in under something that will hold it
      this._overGap ??= rnd(80, 160);
      if ((this.overT = (this.overT ?? 3) - dt) <= 0) { this.overT = 3; if (!this.tooSoon && near && !near.vague && near.since < 25 && this.age - Math.min(this._overAt ?? 0, this.age) > this._overGap && this.g.world.ceilAt(near.x, near.z) < 5 && this.begin('ceiling', near)) { this._overGap = rnd(130, 280) - this.act * 12; return true; } }
      if ((this.tacT -= dt) > 0) return false;
      this.tacT = rnd(1.5, 4);
      const p = near && near.since < 30 ? near : this.hunch(); if (!p || p.d > 75) return false;
      const w = this.choose(p); if (p.vague || p.since > 4) for (const k in w) if (!BLIND.has(k) && (k !== 'ceiling' || p.vague)) w[k] = 0;
      for (let i = 0; i < 3; i++) { const k = this.mind.decide('tactic', w); if (!k) break; if (this.begin(k, p)) return true; w[k] = 0; }
      return false;
    }
    /**
     * However it amuses itself in between, it is here for you. This runs down whatever else it is doing, and
     * when it is out it comes: along the corridor, along the floor, or round the front. If it has lost you it
     * gets itself to where it last had an idea of you, and tries again.
     */
    hunger(dt) {
      if (this.mode === 'CHASE' || this._fury || this._flashResponse) return false; if ((this.hungerT -= dt) > 0 || this.tooSoon) return false;
      const T = this.tac; if (T && (!SOFT.has(T.phase) || this.form.human > .1)) { this.hungerT = 1.5; return false; }
      const ps = this.people(), p = this.nearest(this.believed(ps)); this.hungerT = rnd(3, 6);
      if (p && p.d < 26 && p.since < 3 && !p.vague) {
        const how = this.mind.decide('hunger', { strike: 1.6 + this.mind.malice, flood: this.act > 1 && p.d < 20 ? .9 + (this.g.water || 0) * .6 : 0, cutoff: p.speed > .4 ? .8 : .2, AMBUSH: 0 });
        this.hungerT = rnd(.65, 1.45) * LADDER([95, 70, 58, 52, 46], this.act) * (this.g.rules?.gap ?? 1) / this.menace;
        if (how === 'strike') { this.strike(p, 5); return true; } return this.begin(how, p) || (this.strike(p, 5), true);
      }
      if (T) this.endTactic(); const h = p && p.since < 40 ? p : this.hunch(); if (!h) return false;
      if (h.d > 18 && !this.eyesOn(this.pos.x, this.pos.z, ps, 0)) this.putUnseen(h, ps, 3, 7); this.known = { x: h.x, z: h.z, cell: h.cell, time: this.age }; this.target = h.id; this.change('INVESTIGATE'); this.tacT = Math.max(this.tacT, 5); return false;
    }
    to(T, phase) { T.phase = phase; T.t = 0; }

    // ─── the acts ────────────────────────────────────────────────────────────────

    /** Melt. Travel as a puddle. Stand up again somewhere you weren't watching. */
    t_seep(dt, T, p, ps) {
      const g = this.g;
      if (T.phase === 'start') { this.want.melt = 1; this.disturbsLights = false; this.foley('squelch', 1.6); this.to(T, 'melt'); return true; }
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
        if ((T.bub = (T.bub || 1) - dt) <= 0) { T.bub = rnd(.7, 2.4); this.foley('squelch', .35); }
        if (T.t > T.wait && (p.d < 9 || T.t > 12)) { this.want.melt = 0; this.disturbsLights = true; this.foley('squelch', 1.8); this.to(T, 'rise'); }
        return this.hold(dt);
      }
      this.faceTo(p.x, p.z);
      if (this.form.melt > .04) return this.hold(dt);
      if (p.d < 12 && this.act > 1 && Math.random() < .3 + this._aggression * .45) { this.strike(p, 3); return true; }
      if (T.t < 3.2) return this.hold(dt);
      return false;
    }

    /** It has stopped over somebody, or it is no longer there. They are the only one it is quiet for (director.js: above). */
    passing(T, len) { T.over = len > 0; this.soundAt('above', this.pos.x, this.pos.z, len ? 1 : 0, { to: T.id, len: +len.toFixed(1) }); }
    /** Which way the wall is from the middle of a cell, if there is one: [dx, dz]. */
    wallBy(c) { const w = this.g.world, n = w.n, x = c / n | 0, z = c % n; return DIRS.find(([a, b]) => !w.open(x + a, z + b)) || null; }
    /** One stretch of the ceiling, by T.way. to: { x, z } to finish on, inside the last cell. False when it is there. */
    creepOver(dt, T, speed, to) {
      const P = this.pos; let x = P.x, z = P.z, last = true; while (T.way.length) { [x, z] = this.xz(T.way[0]); if (Math.hypot(x - P.x, z - P.z) > .45) { last = false; break; } T.way.shift(); } if (last && to) { const c = this.cellId(P.x, P.z), n = this.g.world.n; if (c < 0) return false; x = this.within(to.x, c / n | 0); z = this.within(to.z, c % n); }
      const dx = x - P.x, dz = z - P.z, l = Math.hypot(dx, dz); if (l < .12) { this.speed = 0; return false; } const X = P.x, Z = P.z, s = Math.min(l, speed * dt); if (!this.want.ceil || this.g.world.canHang(X + dx / l * s, Z + dz / l * s, 0, 0, 0, .7)) this.stepBy(dx / l * s, dz / l * s); this.speed = Math.hypot(P.x - X, P.z - Z) / Math.max(dt, 1e-6); return this.speed > .02 || speed < .05;
    }
    /**
     * Overhead. Two ways to do it.
     *   heard    out of your sight and up; then across, in fits and starts, one claw at a time, until it is over you. Then nothing.
     *            You do not know whether it is still there, and it is in no hurry to say
     *   unheard  somewhere ahead of you, waiting, before you get there
     * It only goes where the plating holds it all the way, so it never has to come down in front of anybody to get past a beam.
     */
    t_ceiling(dt, T, p, ps) {
      const w = this.g.world, M = this.mind;
      if (T.phase === 'start') {
        // Somewhere with a wall to go up, where nobody is looking, that has plating all the way from there to over them
        const here = this.cellId(this.pos.x, this.pos.z); if (here < 0) return false; let best = -1, bs = 1e9;
        this.overWay(-1, 11, (k, d) => { if (d < 3 || !this.wallBy(k)) return false; const [x, z] = this.xz(k); if (this.eyesOn(x, z, ps, .3)) return false; const v = Math.hypot(x - this.pos.x, z - this.pos.z) + Math.abs(d - 6) * 2.2 + rnd(0, 6); if (v < bs) { bs = v; best = k; } return false; }, p.cell); if (best < 0) return false;
        if (best !== here && (!this.pathToCell(best) || this.path.length > 18 || this.path.some(q => { const [x, z] = Array.isArray(q) ? [q[0] * CELL, q[1] * CELL] : this.xz(q); return Math.hypot(x - p.x, z - p.z) < 14 && this.eyesOn(x, z, ps, .6); }))) return false;
        T.heard = M.decide('overhead', { heard: 1.7, unheard: .7 + M.self.stalker * .5 }) === 'heard'; T.from = best; T.to = p.cell; this.silent = true; this.mum = true; this.disturbsLights = false; T.beat = 0; T.rounds = 0; this._overAt = this.age; this.to(T, 'reach'); return true;
      }
      // Quickly, low, and by a way that doesn't cross what anybody can see
      if (T.phase === 'reach') {
        if (this.path.length && this.cellId(this.pos.x, this.pos.z) !== T.from) { if (T.t > 26 || p.d < 14 && this.eyesOn(this.pos.x, this.pos.z, ps, .6)) return false; this.want.crawl = 1; this.walk(dt, 5.4); this.renderLocal(dt); return true; }
        this.want.crawl = 0; this.path.length = 0; T.way = this.overWay(p.cell, 14) || this.overWay(T.to, 12); if (!T.way?.length) return false;
        if (!T.heard) { this.find(p, 1, 4, () => 0); const D = this.distMap; T.way = this.overWay(-1, 12, k => { if (D[k] < 1 || D[k] > 3) return false; const [x, z] = this.xz(k); return this.ahead(p, x, z) > 1 && !this.eyesOn(x, z, ps, .8); }) || T.way.slice(0, -1); if (!T.way.length) return false; }
        T.over0 = T.way; T.way = []; this.silent = !T.heard; this.gently = true; this.to(T, 'mount');
      }
      // To where there is a wall to go up, along it, and then up it
      if (T.phase === 'mount') { if (T.t > 8) return false; if (this.creepOver(dt, T, 2.6, null)) { this.renderLocal(dt); return true; } const c = this.cellId(this.pos.x, this.pos.z), s = this.wallBy(c); if (!s) return false; const [x, z] = this.xz(c); if (T.t < 7 && Math.hypot(x - this.pos.x, z - this.pos.z) > .15 && this.creepOver(dt, T, 1.6, { x, z })) { this.renderLocal(dt); return true; } this.dir.set(s[1], 0, s[0]); if (this.dir.x * (p.x - x) + this.dir.z * (p.z - z) < 0) this.dir.negate(); this.want.ceil = 1; this.to(T, 'up'); }
      if (T.phase === 'up') { if (this.form.ceil > .96) { T.way = T.over0; this.planT = 0; this.to(T, T.heard ? 'cross' : 'along'); } else if (T.t > 6) return false; return this.hold(dt); }
      if (this.form.ceil < .5 && T.phase !== 'drop' && T.phase !== 'down') { this.to(T, 'down'); this.hushed = this.mum = false; }             // ran out of ceiling after all
      // Has somebody looked up, and is it in the middle of what they see?
      if (T.phase !== 'drop' && T.phase !== 'flee' && T.phase !== 'down') {
        let who = null; const y = w.ceilAt(this.pos.x, this.pos.z) - .5 - CFG.EYE; for (const q of ps) { const dx = this.pos.x - q.x, dz = this.pos.z - q.z, l = Math.hypot(dx, y, dz); if (q.d < 10 && (dx * q.fx + dz * q.fz) / l * Math.sqrt(1 - q.fy * q.fy) + y / l * q.fy > .92 && this.line(q.x, q.z, this.pos.x, this.pos.z)) { who = q; break; } }
        T.look = who ? (T.look || 0) + dt : Math.max(0, (T.look || 0) - dt); if (who && T.look > .5 && T.phase !== 'seen') { T.id = who.id; T.score = Math.min(1, T.score + .4); this.speed = 0; this.to(T, 'seen'); T.len = rnd(.5, 1.7); if (T.over) this.passing(T, 0); return this.hold(dt); }
      }
      switch (T.phase) {
        // Heard: a few holds, and a wait; and again. Never the same number twice, and slower the nearer it is
        case 'cross': {
          const me = ps.find(q => q.id === p.id) || p, over = Math.hypot(me.x - this.pos.x, me.z - this.pos.z);
          if (over < .85) { this.speed = 0; this.hushed = true; this.silent = true; T.x = me.x; T.z = me.z; T.len = rnd(4.5, 12) * (1 + M.self.observer * .5); this.passing(T, T.len); this.to(T, 'over'); return this.hold(dt); }
          if ((T.beat -= dt) <= 0) { T.going = !T.going || Math.random() < .2; T.beat = T.going ? rnd(.7, 2.3) : over < 6 ? rnd(.35, 1.9) : rnd(.2, 1); T.pace = rnd(1, 2.5) * clamp(over / 9, .5, 1.25) * (Math.random() < .14 ? 1.7 : 1); if (me.speed > 1 && over > 3) { T.pace = Math.max(T.pace, me.speed + rnd(-.2, 1)); T.beat = T.going ? rnd(1.2, 3) : rnd(.15, .5); } }          // walk, and it walks
          if (this.planT <= 0) { this.planT = .6; const way = this.overWay(p.cell, 13); if (way) { T.way = way; T.lost = 0; } else T.lost = (T.lost || 0) + 1; }
          if (T.lost > 4 || T.t > 40 || p.since > 32) { this.to(T, 'off'); T.way = null; return this.hold(dt); }
          if (!T.going) { this.speed = 0; this.renderLocal(dt); return true; } this.creepOver(dt, T, T.pace, p); this.renderLocal(dt); return true;
        }
        // Over them. Not a sound, for as long as it takes
        case 'over': {
          const me = ps.find(q => q.id === p.id) || p, gone = Math.hypot(me.x - T.x, me.z - T.z) > 2.6; this.faceTo(me.x, me.z); if (T.t < T.len && !gone || gone && T.t < 1.2) return this.hold(dt); this.passing(T, 0);
          const still = !gone && me.speed < .3, how = M.decide('overhead2', {
            again: gone ? 1.3 - T.rounds * .4 : 0, off: .9 + T.rounds * .2, stay: gone ? 0 : .5 - T.rounds * .3, dangle: still ? .8 + M.curiosity * .5 : 0, behind: this.act > 1 ? .6 + M.malice * .5 : .15,
            take: still && !this.tooSoon && !this.spares(p.id) ? LADDER([0, .12, .3, .5, .7], this.act) * M.malice * this.menace : 0
          }); T.rounds++;
          if (how === 'again') { this.hushed = this.silent = false; T.beat = rnd(.3, 1.4); T.going = false; this.to(T, 'cross'); } else if (how === 'stay') { T.t = 0; T.len = rnd(5, 11); this.passing(T, T.len); } else if (how === 'off') { T.way = null; this.to(T, 'off'); }
          else if (how === 'dangle') { T.len = rnd(5, 10); this.to(T, 'dangle'); } else if (how === 'take') { this.endTactic(true); this.take(p.id, me, { lead: Math.random() < .65 && w.ceilAt(me.x, me.z) <= 5 ? 'hang' : 'above' }); return true; } else this.letGo(T, p, ps); return this.hold(dt);
        }
        // Down on its legs, face first, until it is level with theirs. If they don't look, it goes back up, and that was all
        case 'dangle': {
          const me = ps.find(q => q.id === p.id) || p; if (!T.met && T.t < 2.2 && this.rigAct !== 'dangle') { const x = me.x + me.fx * 1.25, z = me.z + me.fz * 1.25; if (T.t < 2 && !this.g.world.collides(x, z, .5) && Math.hypot(x - this.pos.x, z - this.pos.z) > .2 && this.creepOver(dt, T, 1.1, { x, z })) { this.renderLocal(dt); return true; } }
          this.rigAct = 'dangle'; this.faceTo(me.x, me.z); const met = this.seenT > .35 && me.d < 4 && T.t > 1.2; if (met && !T.met) { T.met = T.t; this.hushed = false; this.cry(M.malice > .5 ? 'growl' : 'inhale', 1); T.score = 1; }
          if (T.met && T.t > T.met + rnd(.7, 1.6)) { this.rigAct = ''; this.letGo(T, p, ps); return this.hold(dt); } if (T.t > T.len || me.d > 5) { this.rigAct = ''; this.hushed = true; T.way = null; this.to(T, 'off'); } return this.hold(dt);
        }
        // Away along the ceiling: without a sound if nobody has seen it, and with all of them if somebody has
        case 'off': case 'flee': {
          const flee = T.phase === 'flee'; if (!T.way) { this.hushed = false; this.silent = !flee; T.way = this.overWay(-1, 9, (k, d) => { const [x, z] = this.xz(k); return d > 1 && !this.eyesOn(x, z, ps, -1) && Math.hypot(x - p.x, z - p.z) > 6; }); if (!T.way) { if (flee) { this.letGo(T, p, ps); return this.hold(dt); } return this.eyesOn(this.pos.x, this.pos.z, ps, .3) && p.d < 12 && T.t < 14 ? this.hold(dt) : false; } }
          if (!this.creepOver(dt, T, flee ? 6.8 : 1.5, null) || T.t > 14) return false; this.renderLocal(dt); return true;
        }
        case 'seen': {
          this.faceTo(p.x, p.z); if (T.t < T.len) return this.hold(dt); const how = M.decide('lookedup', { drop: .8 + M.malice * .8, flee: .9 + M.fear * .6, stay: .4 + M.self.observer, dangle: p.d < 3.4 ? .7 : 0 }); this.hushed = false;
          if (how === 'flee') { this.silent = false; this.foley('hiss'); T.way = null; this.to(T, 'flee'); } else if (how === 'drop') { this.foley('hiss'); T.hit = true; this.letGo(T, p, ps); } else if (how === 'dangle') { T.len = 6; T.met = 0; this.to(T, 'dangle'); } else { T.len = rnd(2, 5); T.t = 0; if (T.stared) { T.way = null; this.to(T, 'off'); } T.stared = true; } return this.hold(dt);
        }
        // Unheard: gets there first and waits; then goes along above them
        case 'along': if (!this.creepOver(dt, T, 5.5, null) || T.t > 12) { this.speed = 0; this.to(T, 'hang'); } this.renderLocal(dt); return true;
        case 'hang': this.faceTo(p.x, p.z); this.hushed = p.d < 9; T.min = Math.min(T.min ?? 99, p.d); if (T.min < 2.2 && p.d > 3) { this.hushed = false; T.way = []; this.to(T, 'follow'); } else if (T.t > 18) { T.way = null; this.to(T, 'off'); } return this.hold(dt);
        case 'follow': {
          if (this.planT <= 0) { this.planT = .4; T.way = this.overWay(p.cell, 8) || []; } if (p.d > 2.2 && T.way.length + 1) this.creepOver(dt, T, Math.max(1.5, p.speed * 1.03), p); else this.speed = 0;
          if (T.t > (T.len2 ??= rnd(2.5, 8)) || p.d > 12) { if (p.d < 7 && (this.act > 1 || Math.random() < .3)) this.letGo(T, p, ps); else { T.way = null; this.to(T, 'off'); } } this.renderLocal(dt); return true;
        }
        case 'down': if (this.form.ceil > .02 && T.t < 4) return this.hold(dt); return false;
      }
      // It has let go
      this.speed = 0; this.faceTo(p.x, p.z); if (T.t > .95) { if (T.hit) { this.strike(p, 3); return true; } this.silent = false; if (T.t > (T.stand ??= rnd(1.6, 4))) return p.d < 9 && Math.random() < .5 ? this.begin('gaze', p, { step: true }) : false; } this.renderLocal(dt); return true;
    }
    /** Nothing under it but the deck. The sound of it is the body's own (gloo.js: fall), wherever it is. */
    letGo(T, p, ps) { this.want.ceil = 0; this.gently = false; this.hushed = this.mum = false; this.rigAct = ''; T.hit ??= !this.tooSoon && Math.random() < .25 + this.mind.malice * .5; this.markScare(); this.to(T, 'drop'); }

    /**
     * Asked to let itself be seen, by opening.js: a passenger, not far off, with their back to you. It comes aboard
     * for this if it has to. Nobody sees it arrive; there is a knock, from where it is. True if it is there now.
     */
    appear() {
      if (this.caught && this.occupied > 0) return false; const ps = this.people(); if (!ps.length) return false; const T = this.tac; if (T?.name === 'passenger') return true;
      if (!this.active) { this.spawn(); if (!this.active) return false; } const q = ps.filter(k => k.cell >= 0)[Math.random() * ps.length | 0] || ps.find(k => k.cell >= 0); if (!q) return false;
      if (this.eyesOn(this.pos.x, this.pos.z, ps, .2) && !this.hidden) return !!T; const p = this.idea(q.id); if (!p) return false;
      if (this.begin('passenger', p)) { this.tac.life = 70; this.g.rules?.hush ? this.foley('thud') : this.soundAt('fake', this.pos.x, this.pos.z, 1.1, { v: 'knock', i: 0, r: 1 }); return true; } return this.begin('observe', p);
    }
    /** One step after another, like somebody with somewhere to be: sets off, and slows down. back: without turning round to do it. T: the tactic, which remembers how fast. */
    tread(dt, T, ux, uz, speed, back) {
      const P = this.pos, k = 1 - Math.exp(-dt * 6), on = T.v || 0, v = T.v = on + clamp(speed - on, -dt * 3.4, dt * 1.6); if (speed > .05) { T.wx = (T.wx ?? ux) + (ux - (T.wx ?? ux)) * k; T.wz = (T.wz ?? uz) + (uz - (T.wz ?? uz)) * k; }
      const l = Math.hypot(T.wx || 0, T.wz || 0), x = P.x, z = P.z; if (v > .02 && l > .05) { const s = v * dt * (this.g.sea?.pace(T.wx / l, T.wz / l, .8) ?? 1) * (this.g.world.stairsAt(x, z) ? .8 : 1), dx = T.wx / l * s, dz = T.wz / l * s; if (!this.g.world.collides(x + dx, z, .3)) P.x += dx; if (!this.g.world.collides(P.x, z + dz, .3)) P.z += dz; if (v > .12) this.dir.set(back ? -dx : dx, 0, back ? -dz : dz).normalize(); }
      this.speed = Math.hypot(P.x - x, P.z - z) / Math.max(dt, 1e-6); if (speed > .3 && this.speed < .05 && on > .3) T.v = 0; this.renderLocal(dt); return this.speed;
    }
    /** The same, by way of `path`. False when it is there. */
    amble(dt, T, speed, back) {
      let ux = 0, uz = 0, left = 0; const P = this.pos; while (this.path.length) { const [x, z] = this.xz(this.path[0]); ux = x - P.x; uz = z - P.z; left = Math.hypot(ux, uz); if (left > (this.path.length > 1 ? .8 : .15)) break; this.path.shift(); }
      if (!this.path.length) speed = 0; else if (this.path.length === 1) speed = Math.min(speed, left * 1.6 + .15); this.tread(dt, T, ux / (left || 1), uz / (left || 1), speed, back); return this.path.length > 0;
    }
    /** Turned away from them, at once. Only for when nobody is looking. */
    turnBack(p, round) { this.faceTo(p.x, p.z); if (!round) this.dir.multiplyScalar(-1); this.group.rotation.y = Math.atan2(this.dir.x, this.dir.z); }
    /** Up against the nearest wall, facing it. */
    toWall() {
      const w = this.g.world, P = this.pos, o = DIRS.map(d => { let s = .4; while (s < 3.4 && !w.collides(P.x + d[0] * s, P.z + d[1] * s, .36)) s += .06; return [s, d]; }).filter(q => q[0] < 3.4).sort((a, b) => a[0] - b[0])[0]; if (!o) return false;
      const [s, [dx, dz]] = o; P.x += dx * (s - .06); P.z += dz * (s - .06); this.dir.set(dx, 0, dz); this.group.rotation.y = Math.atan2(dx, dz); return true;
    }

    /**
     * Someone in a coat, with their back to you, doing what people do. There is nothing the matter with any one bit of it.
     *   wait    waiting for somebody           wander  up and down, looking for something. It asks for you, by name, not loudly
     *   stroll  on its way somewhere. It stops when you stop, a step late        follow  comes back towards you, backwards, while you look at something else
     *   wall    listening at a wall. It knocks, and something knocks back        copy    keeps the distance: every step you take, and every look, a moment later
     * It knows when it is being looked at. Then it stops, in the middle of whatever it was, for exactly too long; and each time you look
     * away and back, its head has come round a little further.
     */
    t_passenger(dt, T, p, ps) {
      const g = this.g, M = this.mind;
      if (T.phase === 'start') {
        if (this.eyesOn(this.pos.x, this.pos.z, ps, .2)) return false;
        const id = this.find(p, 3, 6, (k, x, z) => {
          if (this.eyesOn(x, z, ps, .1)) return -Infinity;
          const d = Math.hypot(x - p.x, z - p.z); return d < 8 ? -Infinity : this.ahead(p, x, z) * 2 + (this.openCount(x / CELL, z / CELL) === 1 ? 1 : 0) + (this.line(p.x, p.z, x, z) ? 1.5 : 0);
        });
        if (id < 0) return false;
        this.put(id); this.want.human = this.form.human = 1; this.silent = true; this.disturbsLights = false; this.turnBack(p); this.note = 0; this.rigAct = '';
        T.how = T.how || M.decide('passenger', { wait: .7, wander: 1, stroll: 1.1, follow: .5 + M.malice * .7, wall: .8, copy: .6 + M.self.mimic }); if (T.how === 'wall' && !this.toWall()) T.how = 'wander';
        T.home = id; T.nerve = rnd(3, 6.5); T.eye = T.blind = T.gaze = T.looks = 0; T.stop = rnd(1, 3); T.say = rnd(3, 8); T.gap = 0; this.to(T, 'stand'); T.life = rnd(28, 50); return true;
      }
      const seen = this.eyesOn(this.pos.x, this.pos.z, ps, .62);
      if (T.phase === 'stand') {
        if (seen) { T.wasSeen = true; T.gaze += dt; T.eye += dt; T.blind = 0; } else { T.blind += dt; if (T.blind > .3) T.eye = 0; }
        if (p.d < 4.2 && seen) { this.headTwist = 1; this.rigAct = 'hold'; this.speed = 0; this.foley('pop'); this.foley('creak', .7); this.to(T, 'turn'); return this.hold(dt); }
        if (T.wasSeen && T.blind > .3 && T.gaze > .5) { T.wasSeen = false; T.gaze = 0; if (this.lookedAway(T, p, ps) === false) return false; }
        if (T.t > T.life && !seen) return false;
        if (T.T > 54) { this.startFlickerWarning(); this.putUnseen(p, ps, 6, 13); return false; }
        const busy = this.passes(dt, T, p, seen); if (busy) return true;
        return this[`_${T.how}`](dt, T, p, seen);
      }
      // The head comes round first. The rest of it stops pretending afterwards.
      if (T.t > 1.1 && this.want.human) { this.want.human = 0; this.note = 0; this.rigAct = ''; this.disturbsLights = true; this.startFlickerWarning(); this.silent = false; this.foley('squelch', 2); }
      if (T.t > 1.5) this.faceTo(p.x, p.z);
      if (T.t > 1.5 && this.headTwist) this.headTwist = 0;
      if (this.form.human > .05 || T.t < 2.1) return this.hold(dt);
      const how = this.mind.decide('unmasked', { strike: this.tooSoon ? 0 : .3 + this.mind.malice * LADDER([.7, 1.4, 1.8, 2.2, 2.6], this.act), sink: .6, gaze: .5, weep: .25 + this.mind.mercy * .4, lead: this.g.nextObjective?.() ? .2 + this.mind.fondness * .5 : 0 });
      if (how === 'strike') this.strike(p, 3); else if (how === 'sink') this.begin('seep', p); else if (how === 'gaze') this.begin('gaze', p, { step: true }); else if (how === 'weep') this.begin('weep', p, { here: true }); else return this.begin('lead', p, { here: true });
      return true;
    }

    /** You looked at something else for a moment. False: when you look back there is nobody there. */
    lookedAway(T, p, ps) {
      T.looks++; T.act = null; T.nerve = rnd(2.5, 6); if (this.rigAct === 'hold') this.rigAct = ''; const M = this.mind, near = p.d < 7;
      const how = T.round ? 'on' : M.decide('glance', { on: .5, head: 1.3, nearer: near || T.how === 'follow' || T.how === 'wall' ? 0 : .8, round: T.looks > 1 ? .5 : 0, gone: T.life >= 70 || T.looks < 2 ? 0 : .55 + .15 * T.looks });
      if (how === 'gone') return false;
      if (how === 'nearer') {
        const id = this.find(p, 2, 4, (k, x, z) => this.eyesOn(x, z, ps, .35) || Math.hypot(x - p.x, z - p.z) < 5 ? -Infinity : -Math.hypot(x - this.pos.x, z - this.pos.z) * .2);
        if (id >= 0) { this.put(id); this.turnBack(p); T.home = id; T.v = 0; T.gap = 0; }
      }
      if (how === 'round') { this.path.length = 0; T.v = 0; T.round = true; T.how = 'wait'; this.turnBack(p, true); this.note = 1; }                 // an ordinary face. It has been told about you
      if (how === 'head' || how === 'nearer') this.note = Math.min(1, (this.note || 0) + rnd(.2, .36));
      return true;
    }
    /** What comes over it while it is being stared at. True: it is busy with that. */
    passes(dt, T, p, seen) {
      const A = T.act; if (A) {
        if ((A.t += dt) < A.len && (seen || A.name !== 'hold')) { this.rigAct = A.name; if (A.name === 'hold') { T.v = 0; this.hold(dt); } else this.tread(dt, T, 0, 0, 0); return true; }
        T.act = null; this.rigAct = ''; if (A.name !== 'hold') return false;
        const how = seen ? this.mind.decide('stared', { on: .5, head: 1.1, shake: p.d < 13 && !T.round && !T.shook ? .9 : 0, wave: T.waved ? 0 : .6, off: T.how === 'stroll' || T.round ? 0 : .6 }) : 'on';
        if (how === 'head' && this.note < 1) { this.note = Math.min(1, (this.note || 0) + rnd(.25, .4)); this.foley('creak', .35); }                    // while you watch
        if (how === 'shake' || how === 'wave') { T.act = { name: how, t: 0, len: how === 'wave' ? rnd(4, 6) : rnd(3, 6) }; if (how === 'wave') T.waved = true; else T.shook = true; if (how === 'shake') this.cry(Math.random() < .5 ? 'sob' : 'mutter', .5); }
        if (how === 'off') { T.how = 'stroll'; T.set = 3; this.note = 0; this.path.length = 0; }
        return false;
      }
      if (!seen || T.eye < T.nerve) return false; T.nerve = T.eye + rnd(5, 10); T.act = { name: 'hold', t: 0, len: rnd(1.1, 2.4) }; return this.passes(0, T, p, seen);
    }
    _wait(dt, T, p) {
      if ((T.turn = (T.turn ?? rnd(3, 7)) - dt) <= 0) { T.turn = rnd(5, 12); if (T.round) this.foley('creak', .2); else { this.faceTo(p.x, p.z); const a = Math.atan2(-this.dir.x, -this.dir.z) + rnd(-.7, .7); this.dir.set(Math.sin(a), 0, Math.cos(a)); } }          // shuffles round a little, never your way
      this.tread(dt, T, 0, 0, 0); return true; }
    _wander(dt, T, p, seen) {
      if ((T.say -= dt) <= 0) { T.say = rnd(7, 15); this.cry(Math.random() < .35 ? 'call' : 'mutter', .5); }
      if (this.path.length) { if (!this.amble(dt, T, .95)) T.stop = rnd(1.5, 5); return true; }
      if ((T.stop -= dt) <= 0) { T.stop = 2; const n = this.g.world.n, c = [T.home]; for (const [a, b] of DIRS) { const X = (T.home / n | 0) + a, Y = T.home % n + b; if (this._isFloor(X, Y) && Math.hypot(X * CELL - p.x, Y * CELL - p.z) > 6) c.push(X * n + Y); } const o = c.filter(id => { const [x, z] = this.xz(id); return Math.hypot(x - this.pos.x, z - this.pos.z) > 2; }); if (o.length) this.pathToCell(pickOne(o)); }
      this.tread(dt, T, 0, 0, 0); return true;
    }
    _stroll(dt, T, p, seen) {
      if (!this.path.length && !T.there) { const here = Math.hypot(this.pos.x - p.x, this.pos.z - p.z), id = this.find(p, 4, 12, (k, x, z, d) => { const m = Math.hypot(x - this.pos.x, z - this.pos.z), e = Math.hypot(x - p.x, z - p.z); return m < 4 || e < here + 2 || (x - this.pos.x) * (p.x - this.pos.x) + (z - this.pos.z) * (p.z - this.pos.z) > 0 ? -Infinity : e * .3 - m * .1; }); if (id < 0) T.there = true; else this.pathToCell(id); }
      if (T.there) { T.how = 'wait'; return this._wait(dt, T, p); }
      // It has nothing to do with you. It just happens to stop when you do
      T.set ??= rnd(3, 6); if (T.gaze || T.looks) T.set = Math.max(0, T.set - dt); T.rest = T.v > .1 ? rnd(4, 9) : (T.rest ?? 5) - dt; if (T.rest <= 0) T.set = rnd(.6, 1.3);                       // and then takes one more step
      T.ps = (T.ps || 0) + (p.speed - (T.ps || 0)) * (1 - Math.exp(-dt * 2.6)); const want = !T.gaze && !T.looks ? 0 : T.set > 0 ? 1.1 : p.d > 18 || T.ps < .45 ? 0 : clamp(T.ps * (p.d < 7 ? 1.12 : .95), .8, 3.2);
      if (!this.amble(dt, T, want)) T.there = !seen && Math.random() < .5; return true;
    }
    _follow(dt, T, p, seen) {
      if (seen || p.d < 6) { T.quiet = 0; this.path.length = 0; this.tread(dt, T, 0, 0, 0, true); return true; }
      if ((T.quiet = (T.quiet || 0) + dt) > .6 && this.planT <= 0) { this.planT = .6; this.pathToCell(p.cell); }
      this.amble(dt, T, clamp(p.speed, .9, 2.1), true); return true;
    }
    _wall(dt, T, p, seen) {
      T.w = (T.w ?? rnd(1, 3)) - dt; if (T.w <= 0) {
        T.knock = !T.knock; T.w = T.knock ? 1.7 : rnd(4, 8); this.rigAct = T.knock ? 'knock' : 'ear';
        if (T.knock) T.hit = .38; }
      if (T.hit > 0 && (T.hit -= dt) <= 0) { this.soundAt('fake', this.pos.x + this.dir.x * .4, this.pos.z + this.dir.z * .4, .7, { v: 'knock', i: 0, r: 1.15 }); T.back = Math.random() < .6 ? rnd(1.8, 2.8) : 0; }
      if (T.back > 0 && (T.back -= dt) <= 0) this.soundAt('fake', this.pos.x + this.dir.x * 2.4, this.pos.z + this.dir.z * 2.4, .5, { v: 'knock', i: 0, r: .9 });          // from the other side
      if (this.rigAct === '') this.rigAct = T.knock ? 'knock' : 'ear'; return this.hold(dt);
    }
    _copy(dt, T, p, seen) {
      if (!this.line(this.pos.x, this.pos.z, p.x, p.z) || p.d > 24) { this.rigAct = ''; T.gap = 0; this.tread(dt, T, 0, 0, 0, T.rear); return true; }
      this.rigAct = 'copy'; if (!T.gap) T.gap = Math.max(7, p.d); const off = T.gap - p.d; T.gap -= dt * .06; if (Math.abs(off) > .6) T.step = true; else if (Math.abs(off) < .12) T.step = false;
      const to = T.step ? Math.sign(off) : 0; if (to) T.rear = to < 0; const ux = (this.pos.x - p.x) / (p.d || 1) * (to || 1), uz = (this.pos.z - p.z) / (p.d || 1) * (to || 1); this.tread(dt, T, ux, uz, to ? clamp(Math.abs(off) * 1.8, .5, Math.max(1.4, Math.min(3.4, p.speed * 1.1))) : 0, T.rear); return true;
    }

    /** Stands dead still while watched. It is always closer when you look back. */
    t_statue(dt, T, p, ps) {
      if (T.phase === 'start') {
        if (p.d > 30 || p.d < 6) return false;
        this.silent = true; T.life = rnd(14, 28); this.to(T, 'game'); this.faceTo(p.x, p.z); return true;
      }
      const seen = this.eyesOn(this.pos.x, this.pos.z, ps, .5);
      if (seen) {
        if (T.moved > 1.2) { T.moved = 0; T.hops = (T.hops || 0) + 1; this.soundAt('tone', this.pos.x, this.pos.z, 1, { f: Math.round(rnd(48, 60)) }); }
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
        if (seen) { this.to(T, 'caught'); this.speed = 0; this.silent = false; T.re = this.roll({ sink: 1.2, freeze: 1, lunge: this.act > 1 ? .7 + this._aggression * .6 : 0, back: 1 }); this.murmur(); return this.hold(dt); }
        if (this.planT <= 0) { this.planT = .35; this.pathToCell(p.cell); }
        if (p.speed > .3 && p.d > T.gap) {
          this.walk(dt, Math.min(CFG.RUN * 1.1, p.speed * (p.d > T.gap + 3 ? 1.5 : 1.04)));
          if ((T.step = (T.step || 0) - dt) <= 0) { T.step = .52; this.foley('squelch', .22); }
        } else {
          if (T.was && p.speed < .3 && Math.random() < .7) this.foley('step');        // the extra step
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
    /**
     * It lies down and comes along the floor after you. It is blind like that: all it has is your feet
     * on the deck, so somebody who stops walking stops being anywhere. Quicker than a walk, slower than
     * a run, and much quicker downhill. Touching it is enough (underfoot).
     */
    t_flood(dt, T, p, ps) {
      if (T.phase === 'start') { if (this.hidden || p.vague || p.d > 26) return false; this.want.melt = 1; this.disturbsLights = false; this.foley('squelch', 2); T.life = rnd(14, 22) + this.act * 2; this.to(T, 'melt'); return true; }
      if (T.phase === 'melt') { if (this.form.melt < .96) return this.hold(dt); this.to(T, 'race'); T.last = this.age; return this.hold(dt); }
      if (T.phase === 'race') {
        if (p.since < .6) T.last = this.age;
        if ((T.plan = (T.plan || 0) - dt) <= 0) { T.plan = .3; this.pathToCell(p.cell); }
        const same = p.since < .6 && p.cell === this.cellId(this.pos.x, this.pos.z), v = 3.1 + this.act * .15 + this.menace * .45;
        if (same) { this.path.length = 0; const dx = p.x - this.pos.x, dz = p.z - this.pos.z, l = Math.hypot(dx, dz) || 1, s = Math.min(l, v * dt * (this.g.sea?.pace(dx / l, dz / l, 2.2) ?? 1)); this.stepBy(dx / l * s, dz / l * s); this.faceTo(p.x, p.z); this.speed = s / Math.max(dt, 1e-6); this.leaveTrail(s); }
        else this.walk(dt, v);
        this.renderLocal(dt); if ((T.bub = (T.bub || .4) - dt) <= 0) { T.bub = rnd(.35, .9); this.foley('squelch', .8); }
        if (T.T > T.life) { this.to(T, 'rise'); this.want.melt = 0; this.disturbsLights = true; this.foley('squelch', 2); }
        else if (this.age - T.last > 1.5 && !this.path.length) { this.to(T, 'listen'); T.wait = rnd(3.5, 8); }
        return true;
      }
      if (T.phase === 'listen') {
        if (p.since < .5) { T.score = .4; this.to(T, 'race'); T.last = this.age; return true; }
        if ((T.bub = (T.bub || 1) - dt) <= 0) { T.bub = rnd(.8, 2); this.foley('squelch', .35); }
        if (T.t > T.wait) { this.to(T, 'rise'); this.want.melt = 0; this.disturbsLights = true; this.foley('squelch', 1.6); } return this.hold(dt);
      }
      this.faceTo(p.x, p.z); if (this.form.melt > .12) return this.hold(dt);
      if (p.d < 14 && p.since < 2 && Math.random() < .5 + this.mind.malice * .5) { this.strike(p, 4); return true; } return false;
    }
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
        if ((T.bub = (T.bub ?? 3) - dt) <= 0) { T.bub = rnd(1.4, 4); if (p.d < 11) this.foley('drip'); }
        T.close = Math.min(T.close ?? 99, p.d); if (p.d > T.close + 1.6 && T.close < 4 && p.d < 8) { this.want.melt = 0; this.disturbsLights = true; this.foley('squelch', 2.2); this.to(T, 'rise'); }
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
      if (T.phase === 'in' && ((T.g || 0) > 1.6 || T.t > 16)) { if (T.g > 1.6) { this.scratch.set(q.x, q.y, q.z); this.soundAt('thud', q.x, q.z); } this.to(T, 'out'); }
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
      const M = this.mind;
      if (T.phase === 'start') { T.len = T.kind === 'pass' ? .25 : rnd(1.1, 3.4); this.faceTo(p.x, p.z); this.rigAct = T.kind === 'give' ? 'offer' : T.kind === 'take' ? 'gape' : pickOne(['', 'listen', 'count', 'unfold']); this.to(T, 'loom'); if (T.kind !== 'pass') this.murmur(); return true; }
      if (T.phase === 'loom') {
        this.faceTo(p.x, p.z); if (p.d < .8) this.stepBy((this.pos.x - p.x) / (p.d || 1) * dt * 1.6, (this.pos.z - p.z) / (p.d || 1) * dt * 1.6); this.faceTo(p.x, p.z);
        if (!T.paid && T.t > T.len * .55) {
          T.paid = true;
          if (T.kind === 'take') { this.torch(p.id, -rnd(.3, .6)); this.foley('squelch', 1.4); this.startFlickerWarning(); this.tellOne(p.id, 'IT HELD YOUR TORCH FOR A WHILE.', 2600); }
          if (T.kind === 'give') { this.torch(p.id, 0, 1); this.soundAt('tone', this.pos.x, this.pos.z, .5, { f: 660 }); this.tellOne(p.id, 'THE TORCH IS FULL. YOU DIDN’T WIND IT.', 2600); }
        }
        if (T.t < T.len) return this.hold(dt);
        this.rigAct = '';
        const how = T.kind === 'pass' ? 'by' : M.decide('letgo', { back: 1, sink: .8, gone: .5, by: .6, again: this.tooSoon || p.d > 2.6 ? 0 : .1 + M.malice * .3 });
        if (how === 'again') { this._grace.delete(p.id); this.strike(p, 2.5); return true; }           // thought about it
        if (how === 'sink') { this.begin('seep', p); return true; }
        if (how === 'gone' && !this.eyesOn(this.pos.x, this.pos.z, ps, .1)) { this.startFlickerWarning(); this.putUnseen(p, ps, 6, 13); return false; }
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
      if (p.d < 2.2 || T.T > T.life) { const M = this.mind, how = M.decide('mirror', { leave: .8, sink: .7, still: .5, strike: this.tooSoon ? 0 : .2 + M.malice * LADDER([.5, 1.1, 1.5, 1.8, 2.1], this.act) }); if (how === 'strike') this.strike(p, 3); else if (how === 'sink') this.begin('seep', p); else if (how === 'still') this.begin('gaze', p); else return false; return true; }
      return this.line(this.pos.x, this.pos.z, p.x, p.z) || (T.lost = (T.lost || 0) + dt) < 3;
    }

    /** Face in its hands. You could leave it alone. You could not. Neither is the right answer. */
    t_weep(dt, T, p, ps) {
      const g = this.g, M = this.mind;
      if (T.phase === 'start') {
        if (!T.here) { if (this.eyesOn(this.pos.x, this.pos.z, ps, .2)) return false; const id = this.find(p, 2, 6, (k, x, z) => this.eyesOn(x, z, ps, .2) ? -Infinity : this.ahead(p, x, z) * 2 + (this.openCount(x / CELL, z / CELL) === 1 ? 2 : 0)); if (id < 0) return false; this.put(id); this.faceTo(p.x, p.z); this.dir.multiplyScalar(-1); }
        this.rigAct = 'weep'; this.disturbsLights = false; T.life = rnd(9, T.here ? 16 : 34); this.to(T, 'weep'); return true;
      }
      if ((T.sob = (T.sob ?? .6) - dt) <= 0) { T.sob = rnd(2.2, 5); this.cry('sob', 1); }
      T.near = p.d < 3.2 ? (T.near || 0) + dt : 0;
      if (T.near > (T.fuse ??= rnd(.3, 3)) || T.t > T.life) {
        const how = M.decide('weep', { go: .6, look: .8, sink: .5, give: T.near ? .15 + M.fondness * .9 : 0, strike: this.tooSoon || !T.near ? 0 : .2 + M.malice * LADDER([.5, 1.1, 1.5, 1.8, 2.1], this.act) }); this.rigAct = '';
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
      if (T.phase === 'stand') { this.rigAct = T.t % 9 > 6 ? 'listen' : ''; if (p.d < 2.6) { this.rigAct = ''; this.headTwist = 1; this.foley('creak', .7); this.to(T, 'turn'); } return T.t > T.life ? false : this.hold(dt); }
      if (T.t < 1.3) return this.hold(dt); this.headTwist = 0;
      const M = this.mind, how = M.decide('guard', { by: .5 + M.mercy, sink: .5, gaze: .5, strike: this.tooSoon ? 0 : .15 + M.malice * LADDER([.5, 1, 1.4, 1.7, 2], this.act) });
      if (how === 'strike') this.strike(p, 2.6); else this.begin(how === 'by' ? 'mercy' : how === 'sink' ? 'seep' : 'gaze', p, how === 'by' ? { kind: 'pass' } : {}); return true;
    }

    /** Just looks at you. Or walks, in no hurry at all. */
    t_gaze(dt, T, p, ps) {
      if (T.phase === 'start') { T.life = rnd(2.5, 6); this.faceTo(p.x, p.z); this.to(T, 'look'); return true; }
      if (this.heeds(p.id) && T.T < 34) {                                                               // there was something. Or was there
        const to = T.keen ? 1.75 : T.ear ??= rnd(2.1, 3); if (p.d > to && T.t > .5) { if (this.planT <= 0) { this.planT = .4; this.pathToCell(p.cell); } this.rigAct = ''; this.walk(dt, T.keen ? 1.5 : .85); this.faceTo(p.x, p.z); this.renderLocal(dt); } else { this.rigAct = T.T % 8 > 2.2 ? 'listen' : ''; this.faceTo(p.x, p.z); this.hold(dt); } return true;
      }
      if (this.rigAct === 'listen') this.rigAct = '';
      if (T.step && T.t > .8 && p.d > 3) { if (this.planT <= 0) { this.planT = .5; this.pathToCell(p.cell); } this.walk(dt, 1.15); this.renderLocal(dt); }
      else { this.faceTo(p.x, p.z); this.hold(dt); }
      if (p.d < 3.4 || (T.step && T.t > 9)) { const M = this.mind, how = M.decide('gaze', { strike: this.tooSoon ? 0 : .25 + M.malice * LADDER([.7, 1.5, 1.9, 2.3, 2.7], this.act), sink: .6, pass: .3 + M.mercy * .5, spare: .3 + M.mercy * .5, weep: .15 });
        if (how === 'strike') this.strike(p, 3); else if (how === 'sink') this.begin('seep', p); else if (how === 'weep') this.begin('weep', p, { here: true }); else this.begin('mercy', p, { kind: how }); return true; }
      return T.step || T.t < T.life;
    }

    // ─── what it does when it isn't doing anything to you ────────────────────────
    /** Head there on foot if anybody could notice; through the pipes if not. */
    go(id, ps) { if (id < 0) return false; const far = Math.hypot((id / this.g.world.n | 0) * CELL - this.pos.x, (id % this.g.world.n) * CELL - this.pos.z) > 24, [x, z] = this.xz(id); if (far && !this.eyesOn(this.pos.x, this.pos.z, ps, 0) && !this.eyesOn(x, z, ps, 0)) { this.put(id); return true; } return this.pathToCell(id); }
    /** Looking round a place, not at you. */
    glance(T, dt) { if ((T.look = (T.look ?? .4) - dt) <= 0) { T.look = rnd(.7, 2.2); T.yaw = Math.atan2(this.dir.x, this.dir.z) + rnd(-1.7, 1.7); } if (T.yaw !== undefined) { const y = Math.atan2(this.dir.x, this.dir.z), d = Math.atan2(Math.sin(T.yaw - y), Math.cos(T.yaw - y)), k = y + d * Math.min(1, dt * 2.6); this.dir.set(Math.sin(k), 0, Math.cos(k)); } }
    /** It was looking for you, or it wasn't, and there you are. */
    found(p) {
      const M = this.mind, party = p.others ? 1 : 0, how = M.decide('found', { strike: this.tooSoon ? 0 : LADDER([.5, 1.2, 1.7, 2.2, 2.6], this.act) * (.4 + M.malice), observe: .7 + M.curiosity * .5 + party * .4, tail: .6, gaze: p.d < 9 ? .5 : .1, ignore: .3 + M.mercy * .3, back: .2 + M.fear * .7 + party * .2 });
      if (how === 'strike') { this.strike(p, 3.2); return true; } if (how === 'ignore') return false;
      if (how === 'back') { this.endTactic(); this._hunt = { kind: 'flee', id: p.id, x: p.x, z: p.z, cell: p.cell, until: this.age + 3.5 }; this.retreat = true; return true; } return this.begin(how, p);
    }

    /** A long way off, where the light doesn't reach, taking an interest. */
    t_observe(dt, T, p, ps) {
      const w = this.g.world, A = this.memory, shy = A.trait(p.id, 'lookBack');
      const vantage = (lo, hi, unseen) => this.find(p, lo, hi, (k, x, z) => { const d = Math.hypot(x - p.x, z - p.z); if (d < 7 || d > 25) return -Infinity; const l = this.line(p.x, p.z, x, z); if (unseen ? l : !l) return -Infinity; return -Math.min(1, w.lightAt(x, z) * 2) * 3 - this.ahead(p, x, z) * (1.2 + shy * 2) - Math.abs(d - T.far) * .16 - Math.hypot(x - this.pos.x, z - this.pos.z) * .07 - (this.eyesOn(x, z, ps, .8) ? 2 : 0); });
      if (T.phase === 'start') { T.far = clamp(rnd(10, 19) + shy * 4 - this._aggression * 3, 9, 22); const id = T.away ? vantage(3, 8, true) : vantage(2, 6); if (id < 0 || !this.go(id, ps)) return false; this.silent = !T.away || Math.random() < .5; this.disturbsLights = false; T.life = rnd(16, 44) * (1 + this.mind.self.observer); this.to(T, 'go'); return true; }
      if (T.phase === 'go') { this.walk(dt, T.away && p.d < 12 ? CFG.RUN * 1.25 : this.seenT > .2 ? 4.2 : 2.9); this.renderLocal(dt); if (!this.path.length || T.t > 9) { this.to(T, 'watch'); if (T.away) { T.away = false; T.t = -rnd(1, 4); } } return true; }
      if (T.t < 0) { this.glance(T, dt); return this.hold(dt); }
      this.faceTo(p.x, p.z); this.rigAct = T.t % 11 > 7.5 ? (p.busy ? 'inspect' : 'listen') : '';
      const inSight = p.sight && p.since < .6; T.blind = inSight ? 0 : (T.blind || 0) + dt;
      if (this.seenT > .7) {                                                                             // you noticed
        const M = this.mind, how = M.decide('spotted', { ignore: .8, slip: .7 + M.fear, back: .5, gaze: .5, sink: .35 }); this.rigAct = ''; this.seenT = -1.5;
        if (how === 'gaze') return this.begin('gaze', p, { step: Math.random() < M.malice * .6 }); if (how === 'sink') return this.begin('seep', p);
        if (how !== 'ignore') { const id = vantage(3, 9, true); if (id < 0 || !this.pathToCell(id)) return false; T.away = how === 'slip'; this.to(T, 'go'); return this.hold(dt); }
      }
      if (T.T > T.life || T.blind > 12) {
        const M = this.mind, how = M.decide('bored', { leave: .8, tail: p.speed > .4 || T.blind > 2 ? .9 : .3, inspect: p.busy || T.sawWork ? .9 : 0, bait: .3, shadow: .3, strike: this.tooSoon || p.d > 16 ? 0 : (.2 + M.malice) * this.act * .35 }); this.rigAct = '';
        if (how === 'leave') return false; if (how === 'strike') { this.strike(p, 3); return true; } return this.begin(how, p, how === 'inspect' ? { at: T.sawWork } : undefined);
      }
      if (p.busy) T.sawWork = p.cell;
      if (p.d < T.far * .6 || T.blind > 3.5 || p.d > T.far + 9) { T.far = clamp(T.far + rnd(-4, 3.5) + (p.d < T.far * .6 ? 2 : 0), 8, 23); const id = vantage(2, 7); if (id >= 0 && this.pathToCell(id)) this.to(T, 'go'); else if (T.blind > 3.5) T.blind = Math.max(T.blind, 9); }
      return this.hold(dt);
    }

    /** Behind you all the way, never the same distance for long. */
    t_tail(dt, T, p, ps) {
      const A = this.memory, M = this.mind, shy = A.trait(p.id, 'lookBack');
      if (T.phase === 'start') { if (p.d > 42) return false; T.gap = rnd(7, 13) + shy * 5; T.life = rnd(20, 48) * (1 + M.self.stalker * .4); T.think = rnd(4, 8); this.silent = Math.random() < .6; this.disturbsLights = false; this.to(T, 'trail'); return true; }
      const facingMe = p.sight && ((this.pos.x - p.x) * p.fx + (this.pos.z - p.z) * p.fz) / (p.d || 1) > .55;
      if (T.phase === 'trail') {
        if (facingMe && p.d < 26) {                                                                      // they are turning round
          if (p.d < 9 || Math.random() < .5 + shy * .4) { const id = this.find(p, 2, 9, (k, x, z) => this.line(p.x, p.z, x, z) ? -Infinity : -Math.hypot(x - this.pos.x, z - this.pos.z) * .5); if (id >= 0 && this.pathToCell(id)) { this.to(T, 'tuck'); return this.hold(dt); } }
          this.to(T, 'still'); return this.hold(dt);
        }
        if ((T.think -= dt) <= 0) {
          T.think = rnd(4, 9); const how = M.decide('tail', { hold: 1, closer: .7 + M.malice * .5, further: .3 + shy * .8 + M.fear * .3, leave: .12 + T.T * .012, freeze: .3, shadow: p.speed > .4 ? .3 : 0, strike: this.tooSoon || p.d > 13 ? 0 : M.malice * this.act * .13 });
          if (how === 'closer') T.gap = Math.max(4.2, T.gap - rnd(2, 4.5)); else if (how === 'further') T.gap = Math.min(20, T.gap + rnd(2, 5)); else if (how === 'leave') return false; else if (how === 'freeze') { this.to(T, 'still'); return this.hold(dt); } else if (how === 'strike') { this.strike(p, 3); return true; } else if (how === 'shadow' && this.begin('shadow', p)) return true;
        }
        if (this.planT <= 0) { this.planT = .45; this.pathToCell(p.cell); }
        const over = p.d - T.gap; if (over > .4) this.walk(dt, Math.min(CFG.RUN * 1.05, Math.max(1.4, p.speed * (over > 4 ? 1.45 : 1.05)))); else this.speed = 0;
        if (this.speed < .1) this.faceTo(p.x, p.z); this.renderLocal(dt);
        if (p.since > 5) return this.begin('search', p); return T.T < T.life;
      }
      if (T.phase === 'tuck') { this.walk(dt, 5); this.renderLocal(dt); if (!this.path.length || T.t > 4) this.to(T, 'still'); return true; }
      this.faceTo(p.x, p.z); if (T.t > (T.len ??= rnd(1.2, 4.5)) && !facingMe) { T.len = undefined; this.to(T, 'trail'); } else if (T.t > 8) return false; return this.hold(dt);
    }

    /** Something made a noise, or you were busy with something. It would like to see. */
    t_inspect(dt, T, p, ps) {
      const A = this.memory;
      if (T.phase === 'start') { const o = T.at >= 0 ? { cell: T.at, kind: 'work' } : A.oddity(30); if (!o) return false; o.used = true; T.cell = o.cell; T.kind = o.kind; if (!this.go(o.cell, ps)) return false; T.goal = o.cell; this.silent = false; this.to(T, 'go'); return true; }
      if (p.sight && p.since < .5 && p.d < 15 && T.T > 2 && !T.met) { T.met = true; if (this.found(p)) return true; }
      if (T.phase === 'go') { this.walk(dt, T.kind === 'work' ? 2.4 : 3.6); this.renderLocal(dt); if (!this.path.length || T.t > 22) { this.to(T, 'poke'); T.len = rnd(3, 8); this.murmur(); } return true; }
      this.rigAct = T.t < 1 ? '' : T.kind === 'work' ? 'inspect' : T.t % 5 > 2.6 ? 'squat' : 'pick'; if (T.t < 1 || this.rigAct === '') this.glance(T, dt);
      if (T.t > T.len) { A.looked(T.cell, true); this.rigAct = ''; if ((T.more = (T.more || 0) + 1) < 3 && Math.random() < .45 + this.mind.curiosity * .3) { const [x0, z0] = this.xz(T.cell), id = this.find({ cell: T.cell }, 1, 4, (k, x, z) => A.suspects(k) * 5 + (this.openCount(x / CELL, z / CELL) === 1 ? 1.5 : 0) - Math.hypot(x - x0, z - z0) * .05 - (A.searched.has(k) ? 4 : 0)); if (id >= 0 && this.pathToCell(id)) { T.cell = id; this.to(T, 'go'); return this.hold(dt); } } return false; }
      return this.hold(dt);
    }

    /** You went in here somewhere. It knows how you think. */
    t_search(dt, T, p, ps) {
      const A = this.memory;
      if (T.phase === 'start') {
        const from = this._slipped && this.age - this._slipped.t < 25 ? this._slipped.cell : p.cell, way = A.escapeFrom(p.id, from), hides = A.trait(p.id, 'still'); T.left = 2 + (Math.random() * 3 | 0) + (this.mind.self.aggressor + this.mind.self.stalker > .45 ? 1 : 0); T.from = from; T.way = way; T.hides = hides; T.first = true;
        this.silent = false; this.to(T, 'pick');
      }
      if (T.phase === 'pick') {
        if (T.left-- <= 0) { this.mind.resolve('chase', this.intent, -.2); return false; }
        const id = T.first && T.way >= 0 ? T.way : this.find({ cell: T.from }, 0, 7, (k, x, z, d) => { if (A.searched.has(k)) return -Infinity; const o = this.openCount(x / CELL, z / CELL); return A.suspects(k, p.id) * 7 + (o === 1 ? 1 + T.hides * 2.5 : o === 2 ? T.hides : .4) - Math.hypot(x - this.pos.x, z - this.pos.z) * .06 - d * .18; }); T.first = false;
        if (id < 0 || !this.pathToCell(id)) return false; T.cell = id; T.sure = A.suspects(id, p.id); this.to(T, 'go'); return this.hold(dt);
      }
      if (p.sight && p.since < .5) { if (T.sure > .3) this.mind.resolve('search', 'hunch', 1); if (this.found(p)) return true; return false; }
      if (T.phase === 'go') { this.walk(dt, T.sure > .45 ? 2.1 : 3.9); this.renderLocal(dt); if (!this.path.length || T.t > 15) { this.to(T, 'check'); T.len = rnd(1.4, 3.6) + T.sure * 2.5; } return true; }     // slower, the surer it is
      this.rigAct = T.t > T.len * .35 ? (T.sure > .3 ? 'squat' : 'listen') : ''; this.glance(T, dt);
      if (T.t > T.len) { A.looked(T.cell, true); this.rigAct = ''; if (Math.random() < .4) this.murmur(); this.to(T, 'pick'); } return this.hold(dt);
    }

    /** A sound you would want to look into. It is not standing where the sound is. */
    t_bait(dt, T, p, ps) {
      const A = this.memory;
      if (T.phase === 'start') {
        if (p.since > 10 || this.eyesOn(this.pos.x, this.pos.z, ps, .2) || this.g.scares?.ask('bait', 'global') === false) return false;
        T.B = this.find(p, 3, 5, (k, x, z) => this.line(p.x, p.z, x, z) ? -Infinity : this.ahead(p, x, z) * .8 + (this.openCount(x / CELL, z / CELL) === 1 ? .8 : 0)); if (T.B < 0) return false;
        const b = { cell: T.B, x: 0, z: 0 };[b.x, b.z] = this.xz(T.B); const me = this.find(b, 1, 3, (k, x, z) => this.eyesOn(x, z, ps, 0) || this.line(b.x, b.z, x, z) && Math.random() < .5 ? -Infinity : -Math.abs(Math.hypot(x - p.x, z - p.z) - 13) * .1); if (me < 0 || !this.go(me, ps)) return false;
        T.kind = this.mind.decide('lurewith', { mimic: 1.1, knock: .9, shutter: this.act > 1 ? .7 : .3, voice: .5 + (this.act > 2 ? .4 : 0) }); T.n = 2 + (Math.random() * 3 | 0); T.bx = b.x; T.bz = b.z; this.silent = true; this.disturbsLights = false; this.to(T, 'go'); return true;
      }
      if (T.phase === 'go') { this.walk(dt, 5.5); this.renderLocal(dt); if (!this.path.length || T.t > 12) { this.to(T, 'call'); T.gap = rnd(.3, 1.6); } return true; }
      if (T.phase === 'call') {
        if ((T.gap -= dt) <= 0) { if (T.kind === 'voice') this.murmur(T.bx, T.bz, 'call'); else this.soundAt(T.kind === 'knock' ? 'thud' : T.kind, T.bx + rnd(-.6, .6), T.bz + rnd(-.6, .6)); T.gap = T.kind === 'mimic' ? rnd(.42, .56) : rnd(.7, 2.4); if (--T.n <= 0) { A.test(p.id, T.bx, T.bz); this.to(T, 'wait'); T.len = rnd(9, 17); } }
        return this.hold(dt);
      }
      this.faceTo(T.bx, T.bz); const db = Math.hypot(p.x - T.bx, p.z - T.bz);
      if (db < 6.5 && p.since < 2) {                                                                     // they came
        T.score = 1; const M = this.mind, how = M.decide('took', { strike: this.tooSoon || p.d > 14 ? 0 : LADDER([.3, .9, 1.3, 1.7, 2], this.act) * (.4 + M.malice), watch: .8 + M.curiosity * .5, silence: .6, behind: this.act > 1 && !p.others ? .4 : 0, gaze: .3 });
        if (how === 'strike') { this.strike(p, 3); return true; } if (how === 'silence') return false; return this.begin(how === 'watch' ? 'observe' : how, p);
      }
      return T.t < T.len ? this.hold(dt) : false;
    }

    /** Somewhere you always end up. It is already there. */
    t_vigil(dt, T, p, ps) {
      const w = this.g.world, A = this.memory;
      if (T.phase === 'start') {
        const spots = A.haunts(p.id, 5).map(h => [h.cell, h.w]); for (const c of this.g.workSites?.() || []) spots.push([c, 1.2 + A.trait(p.id, 'busy')]); if (!spots.length || this.eyesOn(this.pos.x, this.pos.z, ps, .1)) return false;
        let best = -1, bs = -1e9; for (const [c, v] of spots) { const [x, z] = this.xz(c), d = Math.hypot(x - p.x, z - p.z); if (d < 9 || d > 60) continue; const s = v * .5 - d * .03 + Math.random(); if (s > bs) { bs = s; best = c; } } if (best < 0) return false;
        const id = this.find({ cell: best }, 1, 2, (k, x, z) => this.eyesOn(x, z, ps, 0) ? -Infinity : -Math.min(1, w.lightAt(x, z) * 2) * 2 + (this.openCount(x / CELL, z / CELL) <= 2 ? 1 : 0)); if (id < 0 || !this.go(id, ps)) return false;
        T.site = best; T.life = rnd(26, 50); this.silent = true; this.disturbsLights = false; this.to(T, 'go'); return true;
      }
      if (T.phase === 'go') { this.walk(dt, 5.2); this.renderLocal(dt); if (!this.path.length || T.t > 16) { this.to(T, 'lie'); const o = { stand: 1, melt: .5 + (this.g.water || 0), ceil: w.ceilAt(this.pos.x, this.pos.z) <= 5 && w.canHang(this.pos.x, this.pos.z, 0, 0, .2) ? .9 : 0 }, how = this.mind.decide('hidehow', o); if (how !== 'stand') this.want[how] = 1; const [x, z] = this.xz(T.site); this.faceTo(x, z); } return true; }
      if (p.d < 4.5 && p.since < 1.5) {
        T.score = .5; const M = this.mind, how = M.decide('sprung', { strike: this.tooSoon ? 0 : .5 + M.malice, watch: .7 + M.curiosity * .4, follow: .6, leave: .3 + M.mercy * .4 }); if (how === 'leave') return false;
        if (this.want.melt || this.want.ceil) { this.want.melt = this.want.ceil = 0; this.foley('squelch', 1.6); this.to(T, 'up'); T.then = how; return this.hold(dt); }
        if (how === 'strike') { this.strike(p, 3); return true; } if (how === 'watch' && T.wait === undefined) { T.wait = rnd(3, 9); } else if (how === 'follow') return this.begin('tail', p);
      }
      if (T.phase === 'up') { this.faceTo(p.x, p.z); if (this.form.melt > .1 || this.form.ceil > .1) return this.hold(dt); if (T.then === 'strike') { this.strike(p, 3); return true; } return this.begin(T.then === 'follow' ? 'tail' : 'gaze', p); }
      if (T.wait !== undefined && (T.wait -= dt) <= 0) T.wait = undefined;
      return T.T < T.life ? this.hold(dt) : false;
    }

    /** All clear. */
    t_feint(dt, T, p, ps) {
      if (T.phase === 'start') {
        const id = this.find(p, 5, 11, (k, x, z) => this.line(p.x, p.z, x, z) ? -Infinity : -this.ahead(p, x, z) + Math.hypot(x - p.x, z - p.z) * .06); if (id < 0 || !this.pathToCell(id) || !this.path.length) return false;
        this.silent = false; this.murmur(); T.step = 0; this.to(T, 'leave'); return true;
      }
      if (T.phase === 'leave') {
        this.walk(dt, 4.6); this.renderLocal(dt); if (!this.path.length || T.t > 14) { if (this.eyesOn(this.pos.x, this.pos.z, ps, 0)) { T.t = 8; if (!this.path.length) return false; return true; }
          T.len = rnd(9, 22); this.soundAt('shutter', this.pos.x, this.pos.z, .7, { calm: +T.len.toFixed(1) }); this.hidden = this.silent = true; this.disturbsLights = false; this.to(T, 'gone'); } return true;
      }
      if (T.t < T.len) return this.hold(dt);
      const M = this.mind, how = M.decide('return', { nothing: .6, tail: .8, statue: .6, observe: .6, passenger: .4, strike: this.tooSoon ? 0 : M.malice * this.act * .14 });
      this.hidden = false; const ok = this.putUnseen(p, ps, 3, 7); if (!ok || how === 'nothing') return false; if (how === 'strike') { this.strike(p, 3); return true; } return this.begin(how, p);
    }

    /** Breath on your neck. It would rather you didn't look. */
    t_behind(dt, T, p, ps) {
      const M = this.mind;
      if (T.phase === 'start') { if (p.d > 24 || this.act < 2) return false; const id = this.find(p, 1, 4, (k, x, z) => this.eyesOn(x, z, ps, -.1) ? -Infinity : -this.ahead(p, x, z) * 3); if (id < 0) return false; if (!this.eyesOn(this.pos.x, this.pos.z, ps, 0)) this.put(id); else if (!this.pathToCell(id)) return false; this.silent = true; this.disturbsLights = false; this.to(T, 'creep'); return true; }
      const back = ((this.pos.x - p.x) * p.fx + (this.pos.z - p.z) * p.fz) / (p.d || 1);
      if (T.phase === 'creep') {
        if (back > .3 && p.d < 9 || T.t > 16) return p.d < 9 ? this.begin(M.decide('caughtout', { gaze: 1, seep: .8, statue: p.d > 6 ? .8 : 0 }), p) : false;
        if (this.planT <= 0) { this.planT = .35; this.pathToCell(p.cell); } if (p.d > 2.1) { this.walk(dt, Math.max(2.1, p.speed * 1.15)); this.renderLocal(dt); } else this.hold(dt);
        if (p.d < 3 && back < -.45 && this.line(this.pos.x, this.pos.z, p.x, p.z)) { this.to(T, 'breath'); T.x = p.x; T.z = p.z; T.len = rnd(5, 10); this.soundAt('dread', this.pos.x, this.pos.z, 1, { to: p.id, len: +T.len.toFixed(1) }); this.murmur(undefined, undefined, 'breath'); } return true;
      }
      // Keep to their back. Truth again, not belief: it could reach out and touch them
      const me = ps.find(q => q.id === p.id); if (!me) return false; const tx = me.x - me.fx * 1.65, tz = me.z - me.fz * 1.65, dx = tx - this.pos.x, dz = tz - this.pos.z, l = Math.hypot(dx, dz) || 1, s = Math.min(l, 4.6 * dt), turned = ((this.pos.x - me.x) * me.fx + (this.pos.z - me.z) * me.fz) / (Math.hypot(this.pos.x - me.x, this.pos.z - me.z) || 1);
      if (turned > .25) { if (this.tooSoon || this.spares(me.id)) { if (this.tac === T) return false; return true; } this.endTactic(true); this.take(me.id, me); return true; }                // looked
      this.stepBy(dx / l * s, dz / l * s); this.faceTo(me.x, me.z); this.speed = s / Math.max(dt, 1e-6); this.renderLocal(dt);
      if (T.t > T.len || Math.hypot(me.x - T.x, me.z - T.z) > 6.5) { T.score = .8; this.soundAt('dread', this.pos.x, this.pos.z, 0, { to: me.id }); return this.begin(M.decide('passed', { observe: 1, seep: 1 }), p, { away: true }); }
      return true;
    }

    // ─── co-op ───────────────────────────────────────────────────────────────────
    /** A different evening with different people: nothing it learned here goes there. */
    strangers() { this.memory.clear(); this.throat = new Repertoire(); this.mind = new Mind(this.memory); this._dull?.clear(); this.belief.clear(); this.tracks.clear(); this.novel = {}; this._born = false; this._slipped = null; }
    /** Somebody left. If they might be back it keeps what it knew about them; it stops looking for them either way. */
    gone(id, mayReturn) { this.belief.delete(id); this.observed.delete(id); this.tracks.delete(id); this._grace.delete(id); if (!mayReturn) this.memory.forget(id); if (this._slipped?.id === id) this._slipped = null; if (this.target === id) { this.target = null; this.known = null; if (this._hunt?.id === id) this._hunt = null; if (this._lure?.id === id) this._lure = null; if (this.tac) this.endTactic(); if (this.mode === 'CHASE') this.change('SEARCH'); } }
    renamed(from, to) { this.memory.rename(from, to); }
    snapshot() {
      const s = super.snapshot(), w = this.want;
      s.ps = PERSONAS.indexOf(this.mind.persona); s.ml = [this.mind.malice, this.mind.fear, this.mind.self.unstable].map(v => +v.toFixed(2));
      s.gl = { w: [w.melt, w.ceil, w.crawl, w.human, w.wall], q: this.hushed ? 1 : 0, g: this.gently ? 1 : 0, h: this.hidden ? 1 : 0, s: this.silent ? 1 : 0, k: this.headTwist ? 1 : 0, l: this.disturbsLights ? 1 : 0, f: this.face, a: this.rigAct, n: +(this.note || 0).toFixed(2) };
      return s;
    }
    receiveSnapshot(s) {
      super.receiveSnapshot(s);
      if (!this.authority() && s) { if (s.trust) this.mind.trust = s.trust; this.mind.persona = PERSONAS[s.ps] || this.mind.persona; if (Array.isArray(s.ml)) [this.mind.malice, this.mind.fear, this.mind.self.unstable] = s.ml.map(v => clamp(+v || 0, 0, 1)); }
      const q = s?.gl; if (this.authority() || !q || !Array.isArray(q.w)) return;
      const W = this.want, was = W.human;[W.melt, W.ceil, W.crawl, W.human] = q.w.map(v => clamp(+v || 0, 0, 1)); W.wall = Math.sign(+q.w[4] || 0); this.hushed = !!q.q; this.gently = !!q.g;
      if (W.human && !was) this.form.human = 1;
      this.hidden = !!q.h; this.silent = !!q.s; this.headTwist = q.k ? 1 : 0; this.disturbsLights = !!q.l; this.note = clamp(+q.n || 0, 0, 1);
      this.rigAct = typeof q.a === 'string' ? q.a : '';
      this.face = Array.isArray(q.f) && q.f.length === 4 && q.f.every(Number.isFinite) ? q.f : null;
    }
  };
}
