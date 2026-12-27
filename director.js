// ═══════════════════════════════════════════════════════════════════════════════
// The psychological director: what you think you heard.
//
// One of these runs for each player, on their own machine, and nothing it does is real: no
// event here moves the creature, tells it anything, or can hurt you. The creature's own tricks
// (its bait, its mimicry, its feints) are decided by the host and only ask permission here, so
// that the two never talk over each other.
//
// It is mostly a list of reasons not to. Something may happen only when nothing has for a good
// while, when the real thing is not about, and when what you are doing makes it plausible; then
// it is chosen by what you have just been through, how worn down you are, what you have already
// had, and whether that kind of thing still gets a reaction out of you.
// None of it is a scream or a face. There were some, once. They were taken out on purpose.
// ═══════════════════════════════════════════════════════════════════════════════
import * as THREE from 'three';

const rnd = (a, b) => a + Math.random() * (b - a), clamp = (x, a, b) => Math.max(a, Math.min(b, x)), pick = a => a[Math.random() * a.length | 0];
/** rest: seconds before the same thing may happen again. sound: it is something you hear. */
export const EVENTS = {
  echo: { rest: 95, sound: 1 }, follow: { rest: 170, sound: 1 }, distant: { rest: 45, sound: 1 }, misplaced: { rest: 130, sound: 1 }, again: { rest: 210, sound: 1 }, breath: { rest: 260, sound: 1 }, prop: { rest: 150, sound: 1 },
  hush: { rest: 160 }, safe: { rest: 240 }, figure: { rest: 230 }, lamp: { rest: 80 }, lie: { rest: 120 }, battery: { rest: 170 }, drip: { rest: 60, sound: 1 }
};
const GAP = [26, 64];                                                                     // seconds between any two, before circumstances

export class Director {
  constructor(g, nerves) { this.g = g; this.nerves = nerves; this.reset(); this.stats = { fired: 0, held: 0 }; }
  reset() {
    this.t = 0; this.next = rnd(35, 60); this.last = {}; this.order = []; this.worth = {}; this.todo = []; this.heardAt = -99; this.heard = []; this.calmTill = -1; this.metAt = -99; this.met = 0; this.globalAt = -99; this.globalKind = ''; this.watch = null; this.walked = 0; this.stood = 0; this.dreadT = 0; this.bedK = 1;
    this.vanish(); if (this.g.audio?.ctx) { this.bed(1, .5); this.duck(1, .5); }
  }
  /** Nothing small should be heard just now. */
  get quiet() { return this.t < this.calmTill; }
  get dreading() { return this.dreadT > 0; }

  // ─── what the creature asks and says ──────────────────────────────────────────
  /** May it play a trick on everybody's ears now? Only ever asked on the host. */
  ask(kind, scope) { if (scope !== 'global') return true; if (this.quiet || this.t - this.globalAt < (kind === this.globalKind ? 55 : 24) || this.t - this.heardAt < 5) return false; this.globalAt = this.t; this.globalKind = kind; this.next = Math.max(this.next, 18); return true; }
  /** It has made a point of leaving. Let them believe it. */
  allClear(len) { this.calmTill = this.t + len; this.next = len + rnd(3, 12); this.after = 'calm'; this.bed(.7, 3); }
  /** You have been killed, or somebody near you has. For a while nothing of its own invention: what happened is enough (jumpscare.js: recover). */
  aftershock(len) { this.calmTill = this.t + len; this.next = len + rnd(6, 16); this.after = 'death'; this.bed(.25, .4); this.later(len * .7, () => this.bed(1, 9)); }
  /** Every real sound of its goes past here, so that false ones can keep out of the way, or borrow from it. */
  noticed(s) { if (s.kind === 'squelch' || s.kind === 'drip' || s.kind === 'above') return; const c = this.g.camera.position, d = Math.hypot(s.x - c.x, s.z - c.z); if (d < 40) this.heardAt = this.t; if (s.v && d < 45) { this.heard.push({ v: s.v, i: s.i, r: s.r, x: s.x, z: s.z, t: this.t }); if (this.heard.length > 5) this.heard.shift(); } if (s.calm) this.allClear(s.calm); }
  /** It is right behind somebody. If that is you, you are told the one thing that helps. */
  dread(s) { const id = this.g.mp?.peer?.id || 'local'; if (s.to !== id && s.to !== 'local') return; if (s.a) { this.dreadT = (s.len || 8) + 1; this.bed(.15, .5); this.g.warn?.("DON'T LOOK BACK", 1800); this.next = Math.max(this.next, 30); } else { this.dreadT = 0; this.bed(1, 2.5); } }

  /** A hand or a foot of it, somewhere near. Not the moment to be inventing any. */
  touched() { this.heardAt = this.t; }
  /**
   * It was coming along the ceiling, and it has stopped, over somebody. If that is you the engine goes with it, and nothing else is allowed
   * to make a sound until it moves, or for as long as it means to stay. You are not told anything. That is the point.
   */
  above(s) {
    const id = this.g.mp?.peer?.id || 'local'; if (s.to !== id && s.to !== 'local') return; this.over = s.a ? this.t + (s.len || 8) : 0;
    if (!s.a) { this.calmTill = Math.min(this.calmTill, this.t + 1); this.bed(1, 1.2); this.duck(1, 1.6); return; }
    this.calmTill = Math.max(this.calmTill, this.t + (s.len || 8)); this.next = Math.max(this.next, (s.len || 8) + rnd(10, 22)); this.bed(.05, .35); this.duck(.07, .3); this.g.voice?.hush(.15); const end = this.over; this.later(s.len || 8, () => { if (this.over === end) { this.bed(1, 6); this.duck(1, 5); } });
  }

  // ─── circumstances ────────────────────────────────────────────────────────────
  update(dt, turnSpeed = 0) {
    const g = this.g, p = g.player, m = g.monster, c = g.camera.position; this.t += dt; if (g.dead) return;
    if (this.dreadT > 0 && (this.dreadT -= dt) <= 0) this.bed(1, 2.5);
    this.stoodJust = false; if (p.moving) { this.walked += dt; this.stood = 0; } else { this.stood += dt; if (this.stood > .12 && this.walked > 4) { this.stoodJust = true; } if (this.stood > .3) this.walked = 0; }
    this.d = m?.active ? Math.hypot(m.pos.x - c.x, m.pos.z - c.z) : 99; if (this.d < 12 && !m.hidden) { if (this.t - this.metAt > 20) this.met++; this.metAt = this.t; }
    for (let i = this.todo.length - 1; i >= 0; i--) if ((this.todo[i].in -= dt) <= 0) this.todo.splice(i, 1)[0].fn();
    this.figureTick(dt);
    // Did that get a reaction?
    if (this.watch) { const w = this.watch; w.t += dt; w.turned += Math.abs(turnSpeed) * dt; if (p.running && !w.ran) w.hit = true; if (w.turned > 2.2) w.hit = true; if (w.hit || w.t > 5) { this.worth[w.k] = clamp((this.worth[w.k] ?? 1) * (w.hit ? 1.12 : .72), .3, 1.4); this.watch = null; } }
    if ((this.next -= dt) > 0 || !this.busy(dt)) return; this.consider();
  }
  /** Reasons to leave you alone. */
  busy(dt) { const g = this.g; if (g.dark || g.waiting || this.quiet || this.dreading || this.t - this.heardAt < 7 || this.d < 15 || this.t - this.metAt < 16) { this.stats.held++; this.next = 1.5; return false; } return true; }
  room() { const n = this.nerves.normalized; return { n, stage: this.g.stage || 0, dark: 1 - clamp(this.g.world.lightAt(this.g.camera.position.x, this.g.camera.position.z) * 1.4, 0, 1), alone: !this.g.mp?.coop || ![...this.g.mp.remotes.values()].some(r => r.alive && r.pos && r.pos.distanceTo(this.g.camera.position) < 14), since: this.t - this.metAt, back: this.nerves.profile.turnHabit, still: this.nerves.profile.hidingHabit }; }
  weights() {
    const g = this.g, p = g.player, r = this.room(), a = r.alone ? 1 : .45, fresh = r.since > 90 ? 1 : 0, hurt = this.met && r.since < 90 ? 1 : 0, act = g.act || 1;
    const w = {
      echo: p.moving || this.stood < 1 ? (.6 + r.n + r.back * .8) * a : 0, follow: p.moving && !p.running && this.walked > 6 ? (.3 + r.n * .9 + r.dark * .4) * a : 0,
      distant: .9 + fresh * .6, misplaced: .35 + r.stage * .8, again: this.heard.some(h => this.t - h.t > 60) ? .5 + hurt * .8 : 0, breath: !p.moving && this.stood > 5 && act > 1 ? .3 + r.still + r.n * .5 : 0, prop: g.workSites?.().length ? .3 + act * .08 : 0,
      hush: .45 + r.n * .7 + hurt * .3, safe: r.n > .45 && hurt ? 1.1 : 0, figure: act > 1 && !p.running ? .4 + fresh * .5 + r.stage * .5 : 0, lamp: .7 + r.dark * .3, lie: .35 + r.stage * .7, battery: g.flash.on && this.nerves.flashlightTime > 20 ? .2 + r.n * .6 : 0, drip: !p.running ? .4 + r.n * .4 : 0
    };
    if (this.after === 'calm') { w.hush *= 2; w.echo *= 1.8; w.follow *= 1.6; w.distant *= .3; w.safe = 0; }
    if (this.after === 'death') { w.breath *= 2.5; w.again *= 2; w.hush *= 1.6; w.safe = 0; w.lie *= 1.4; }
    const one = this.order[0], two = this.order[1];
    for (const k in w) { const E = EVENTS[k], ago = this.t - (this.last[k] ?? -999); if (ago < E.rest) w[k] = 0; w[k] *= this.worth[k] ?? 1; if (one && !!EVENTS[one].sound === !!E.sound) w[k] *= .55; if (two && this.pair(two, one) === this.pair(one, k)) w[k] *= .2; if (this.order.indexOf(k) >= 0) w[k] *= .5; if (one && this.seen?.has(this.pair(one, k))) w[k] *= .45; }
    return w;
  }
  pair(a, b) { return a + '>' + b; }
  consider() {
    const w = this.weights(), n = this.nerves.normalized; let s = 1.1 + n * .9; for (const k in w) s += w[k];                                                      // the 1.1: nothing, on purpose
    let r = Math.random() * s, k = null; for (const q in w) if (w[q] > 0 && (r -= w[q]) <= 0) { k = q; break; }
    // The more rattled you already are, the longer it leaves it: your own head is doing the work
    const wait = rnd(...GAP) * (1.25 - (this.g.act || 1) * .07) * (n > .7 ? 1.35 : 1); this.next = k ? wait : wait * .45; if (!k) { this.stats.held++; return; }
    if (this['e_' + k]() === false) { this.next = rnd(4, 9); return; } this.fired(k);
  }
  fired(k) { this.stats.fired++; if (this.order[0]) (this.seen ||= new Set()).add(this.pair(this.order[0], k)); if (this.seen?.size > 24) this.seen.clear(); this.order.unshift(k); this.order.length = Math.min(4, this.order.length); this.last[k] = this.t; this.after = ''; if (EVENTS[k].sound) this.watch = { k, t: 0, turned: 0, ran: this.g.player.running, hit: false }; }

  // ─── tools ────────────────────────────────────────────────────────────────────
  later(t, fn) { this.todo.push({ in: t, fn: () => { if (!this.g.dead) fn(); } }); }
  fwd() { const e = this.g.camera.matrixWorld.elements, l = Math.hypot(e[8], e[10]) || 1; return [-e[8] / l, -e[10] / l]; }
  /** Somewhere real, d0..d1 metres off, that you cannot see. back: only behind you. */
  spot(d0, d1, back = false) { const w = this.g.world, c = this.g.camera.position, C = w.CFG.CELL, n = w.n, [fx, fz] = this.fwd(); for (let i = 0; i < 24; i++) { const a = rnd(0, 6.283), d = rnd(d0, d1), cx = Math.round((c.x + Math.cos(a) * d) / C), cz = Math.round((c.z + Math.sin(a) * d) / C); if (cx < 1 || cz < 1 || cx >= n - 1 || cz >= n - 1 || w.flatGrid[cx * n + cz] !== 0) continue; const x = cx * C, z = cz * C; if (back && (x - c.x) * fx + (z - c.z) * fz > 0) continue; if (w.los(c.x, c.z, x, z) && !back) continue; return { x, z, d: Math.hypot(x - c.x, z - c.z) }; } return null; }
  step(x, z, d) { const m = this.g.monster, v = this.v || (this.v = new THREE.Vector3()); m.playMimic?.(this.g.audio, v.set(x, 0, z), d); }
  say(v, x, z, a = 1, r = 1) { const c = this.g.camera.position; return this.g.voice?.play({ v, i: Math.random() * 4 | 0, r: r * rnd(.94, 1.06), a, x, z }, Math.hypot(x - c.x, z - c.z)); }
  /** The engine and the sea: what silence is measured against. */
  /** Everything the ship itself is humming, at once. */
  duck(k, tau) { const a = this.g.audio; if (a?.under) a.under.gain.setTargetAtTime(k, a.ctx.currentTime, tau); }
  bed(k, tau) { const a = this.g.audio; this.bedK = k; if (!a?.ctx) return; const t = a.ctx.currentTime; if (!a.powerOut) a.hum.gain.setTargetAtTime(.15 * k, t, tau); a.sea.gain.setTargetAtTime(.16 * k, t, tau); }

  // ─── the events ───────────────────────────────────────────────────────────────
  /** You stop. One more step. */
  e_echo() { this.later(0, () => { const wait = () => { const p = this.g.player; if (!p.moving && this.stood > .12) { const c = this.g.camera.position, [fx, fz] = this.fwd(), b = rnd(3, 6); this.later(rnd(.22, .4), () => this.step(c.x - fx * b, c.z - fz * b, b)); } else if (this.t < end) this.later(.08, wait); }, end = this.t + 14; wait(); }); }
  /** For a few yards, somebody is keeping time with you. */
  e_follow() { const n = 3 + (Math.random() * 4 | 0), b0 = rnd(7, 10); for (let i = 0; i < n; i++) this.later(.26 + i * rnd(.5, .56), () => { if (!this.g.player.moving) return; const c = this.g.camera.position, [fx, fz] = this.fwd(), b = b0 - i * .5; this.step(c.x - fx * b, c.z - fz * b, b); }); }
  /** The ship, or something using it. */
  e_distant() { const s = this.spot(18, 38); if (!s || Math.random() < .35) { this.g.audio.distant?.(); return; } const k = pick(['scrape', 'knock', 'drag', 'knock', 'scratch']); if (this.say(k, s.x, s.z, 1.5, rnd(.7, 1)) === false) this.g.audio.distant?.(); }
  /** A sound you know, from somewhere it can't be: your own shutter in an empty room, the chime inside a wall. */
  e_misplaced() { const s = this.spot(8, 20, Math.random() < .5); if (!s) return false; const v = new THREE.Vector3(s.x, 1.4, s.z), a = this.g.audio; pick([() => a.shutter?.(v), () => { a.tone?.(660, .7, .05, 'sine', v); this.later(.55, () => a.tone?.(523, 1.1, .05, 'sine', v)); }, () => { for (let i = 0; i < 5; i++) this.later(i * .13, () => a.tone?.(950, .03, .05, 'square', v)); }])(); }
  /** Something it said a while ago, said again, further off. */
  e_again() { const h = pick(this.heard.filter(q => this.t - q.t > 60)); if (!h) return false; const s = this.spot(16, 30) || h, c = this.g.camera.position; return this.g.voice?.play({ v: h.v, i: h.i, r: (h.r || 1) * .9, a: .8, x: s.x, z: s.z }, Math.hypot(s.x - c.x, s.z - c.z)) || false; }
  /** You have been standing here for a while. So has somebody else. */
  e_breath() { const c = this.g.camera.position, [fx, fz] = this.fwd(); return this.say('breath', c.x - fx * 1.6 + fz * .6, c.z - fz * 1.6 - fx * .6, .4, 1.1) || false; }
  /** The next thing on your list makes a small noise. */
  e_prop() { const l = this.g.workSites?.() || []; if (!l.length) return false; const w = this.g.world, C = w.CFG.CELL, id = pick(l), x = (id / w.n | 0) * C, z = (id % w.n) * C, c = this.g.camera.position, d = Math.hypot(x - c.x, z - c.z); if (d < 9 || d > 45) return false; this.step(x, z, Math.min(d, 20)); this.later(rnd(.5, .7), () => this.step(x, z, Math.min(d, 20))); }
  /** The engine stops. You notice because you had stopped noticing it. */
  e_hush() { this.bed(.02, .6); const len = rnd(6, 14); this.later(len, () => { if (!this.dreading) this.bed(1, Math.random() < .4 ? .15 : 2.5); }); }
  /** And then for once it seems all right. */
  e_safe() { const len = rnd(14, 26); this.calmTill = this.t + len; this.after = 'calm'; this.nerves.remove(18); this.bed(.75, 4); this.later(len, () => this.bed(1, 4)); this.next = len + rnd(4, 14); }
  /** A lamp you are about to walk under thinks better of it, or one behind you does. */
  e_lamp() { const w = this.g.world, c = this.g.camera.position, [fx, fz] = this.fwd(), l = w.fixtures.filter(f => { if (f.dead) return false; const dx = f.pos.x - c.x, dz = f.pos.z - c.z, d = Math.hypot(dx, dz); return d > 5 && d < 24 && (dx * fx + dz * fz) / d > .5 && w.los(c.x, c.z, f.pos.x, f.pos.z); }); if (!l.length) return false; const f = pick(l); f.stress = Math.max(f.stress, .62); if (Math.random() < .5) this.later(rnd(.6, 1.6), () => { f.stress = Math.max(f.stress, .7); }); }
  /** The camera is sure about something. */
  e_lie() { this.g.lie = { text: pick(['AUTOFOCUS: FACE FOUND', 'AUDIO: BREATHING', 'AUDIO: FOOTSTEPS (4)', 'AUTOFOCUS: SUBJECT BEHIND LENS', 'AUDIO: 2 PASSENGERS', 'TAPE: ALREADY RECORDED']), until: performance.now() + rnd(1100, 2200) }; if (Math.random() < .4) { const r = this.g.recT; this.g.recT = Math.max(0, r - rnd(60, 400)); this.later(rnd(.7, 1.5), () => { this.g.recT = r + 1; }); } }
  e_battery() { this.nerves._setVisualBatteryOverride(.02, .55); this.g.audio.click?.(); }
  /** Something lands on the deck in front of you. Up there is nothing now. */
  e_drip() { const g = this.g, c = g.camera.position, [fx, fz] = this.fwd(), x = c.x + fx * 1.9, z = c.z + fz * 1.9; if (g.world.collides(x, z, .15) || g.world.stairsAt(x, z)) return false; g.goo?.drop?.(x, z, 1.3, 1.1); g.audio?.drip?.(new THREE.Vector3(x, g.world.floorAt(x, z), z)); }

  // ─── somebody at the far end ──────────────────────────────────────────────────
  /** A person, against the light, a long way down a corridor. Gone when you look properly. */
  e_figure() {
    const w = this.g.world, c = this.g.camera.position, C = w.CFG.CELL, n = w.n, cx = Math.round(c.x / C), cz = Math.round(c.z / C), [fx, fz] = this.fwd(); let best = null, bs = 0;
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { if (dx * fx + dz * fz < -.2) continue; for (let k = 1; k < 9; k++) { const x = cx + dx * k, z = cz + dz * k; if (x < 1 || z < 1 || x >= n - 1 || z >= n - 1 || !w.flat(x * n + z) || w.level[x * n + z] !== w.level[cx * n + cz]) break; if (k < 4) continue; const back = w.open(x + dx, z + dz) ? w.lightAt((x + dx) * C, (z + dz) * C) : 0, here = w.lightAt(x * C, z * C), s = back + here * .4 + k * .04 + Math.random() * .2; if (back + here > .35 && s > bs) { bs = s; best = [x * C, z * C]; } } }
    if (!best) return false; if (!this.fig) { this.fig = new THREE.Sprite(new THREE.SpriteMaterial({ map: silhouette(), color: 0x020303, transparent: true, depthWrite: false, fog: true })); this.fig.center.set(.5, 0); this.fig.scale.set(.74, 1.86, 1); }
    this.fig.position.set(best[0] + rnd(-.9, .9), w.floorAt(best[0], best[1]), best[1] + rnd(-.9, .9)); this.fig.material.opacity = 0; this.fig.visible = true; this.g.scene.add(this.fig); this.figT = 0; this.seenT = 0; this.figMax = rnd(7, 13);
  }
  figureTick(dt) {
    const f = this.fig; if (!f || !f.visible) return; const c = this.g.camera.position, dx = f.position.x - c.x, dz = f.position.z - c.z, d = Math.hypot(dx, dz), [fx, fz] = this.fwd(); this.figT += dt; f.material.opacity = Math.min(.94, this.figT * 1.5);
    if ((dx * fx + dz * fz) / d > .965) this.seenT += dt;
    if (d < 13 || this.seenT > .9 || this.figT > this.figMax || this.d < 14) { if (this.seenT > .3) { this.g.blink?.(); for (const l of this.g.world.fixtures) if (!l.dead && Math.hypot(l.pos.x - f.position.x, l.pos.z - f.position.z) < 7) l.stress = Math.max(l.stress, .66); this.nerves.add(9); } this.vanish(); }
  }
  vanish() { if (this.fig) { this.fig.visible = false; this.fig.removeFromParent(); } }
}

let shape = null;
/** Somebody standing with their arms at their sides. That is all it has to be. */
function silhouette() {
  if (shape) return shape; const c = document.createElement('canvas'); c.width = 64; c.height = 160; const x = c.getContext('2d'); x.fillStyle = '#fff'; x.filter = 'blur(1.2px)';
  x.beginPath(); x.ellipse(33, 15, 8.5, 11.5, .1, 0, 7); x.fill(); x.beginPath(); x.moveTo(28, 24); x.lineTo(38, 24); x.quadraticCurveTo(51, 29, 52, 42); x.lineTo(54, 88); x.lineTo(48, 90); x.lineTo(46, 58); x.lineTo(45, 92); x.lineTo(43, 156); x.lineTo(35, 156); x.lineTo(33, 98); x.lineTo(30, 156); x.lineTo(21, 156); x.lineTo(20, 90); x.lineTo(19, 58); x.lineTo(16, 91); x.lineTo(10, 89); x.lineTo(13, 42); x.quadraticCurveTo(15, 29, 28, 24); x.fill();
  shape = new THREE.CanvasTexture(c); return shape;
}
