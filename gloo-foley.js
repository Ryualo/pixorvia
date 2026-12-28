// ═══════════════════════════════════════════════════════════════════════════════
// What its body sounds like.
//
// gloo-voice.js is what comes out of its mouth. This is everything else: each claw as it takes hold, the weight
// that follows it on to the plating, the shoulder that was never put in properly, and air going in and out.
//
//   render    makes the sounds, from nothing, off the main thread (this file is its own worker)
//   surface   what is underneath, or overhead, at a given place on the ship
//   Foley     plays them on this machine
//
// Nothing here loops and nothing is on a timer. A claw is heard because the rig has just put that claw somewhere
// (gloo.js: onTouch), from the place it was put, height and all. So a thing crossing the ceiling is a string of
// separate contacts with separate places, as uneven as the limbs that make them, and when it stops, they stop.
//
// In a party every machine moves the same creature along the same path and hears its own copy of its feet. What has
// to happen for everybody at one moment (a landing, a drop, stopping over somebody) is numbered and sent by the host
// with the rest of its sounds (monster.js: soundAt).
// ═══════════════════════════════════════════════════════════════════════════════
const TAU = Math.PI * 2, clamp = (x, a, b) => x < a ? a : x > b ? b : x, rnd = (a, b) => a + Math.random() * (b - a);
const dice = s => () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const hash = s => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0; };

/**
 * Real recordings, if somebody makes some. None ship with the game: every sound below is synthesised.
 * To use one, put the file in the project and list it under the sound it replaces, as many takes as you like:
 *     'claw-panel': ['audio/entity/claw-panel-1.ogg', 'audio/entity/claw-panel-2.ogg']
 * The names are the keys of SOUNDS. Anything not listed, or that will not load, stays synthetic.
 */
export const RECORDINGS = {};

// ═════════════════════════════════════ MAKING THEM ═════════════════════════════════════
/** What things ring like when a claw is put on them. [Hz, how loud, how fast it dies] */
const BODY = {
  panel: [[118, .7, 26], [207, .45, 30], [342, .5, 34], [561, .46, 42], [905, .5, 60], [1490, .46, 85], [2380, .34, 120], [3650, .2, 170]],      // a thin sheet with a hollow behind it
  steel: [[96, .5, 16], [423, .34, 13], [1130, .5, 15], [1874, .42, 18], [2960, .36, 24], [4310, .24, 34], [6100, .12, 50]],
  lino: [[142, .5, 60], [610, .35, 95], [1720, .4, 150], [3100, .25, 210]], carpet: [[88, .6, 60], [190, .25, 95]], flesh: [[74, .8, 34], [131, .4, 46]],
  bone: [[410, .55, 62], [1180, .6, 84], [2350, .42, 120], [3900, .22, 170]], tooth: [[1240, .35, 120], [2650, .7, 150], [4350, .55, 190], [6900, .3, 270]], gristle: [[260, .7, 45], [610, .5, 70], [1250, .3, 110]]
};
const HARD = { panel: 1, steel: 1.15, lino: .9, carpet: .3, flesh: .15 };

class Reel {
  constructor(len, rate, r) { this.n = Math.ceil(len * rate); this.d = new Float32Array(this.n); this.rate = rate; this.r = r; }
  /** Something with a ring of its own, struck at t. */
  ring(t, modes, g = 1, bend = 1, damp = 1) { const { d, rate, r } = this; for (const [f0, a, k] of modes) { const f = f0 * bend * (.96 + r() * .08); if (f > rate * .46) continue; const w = TAU * f / rate, q = Math.exp(-k * damp / rate), c = 2 * q * Math.cos(w), i0 = t * rate | 0; let y1 = 0, y2 = 0, x = a * g * Math.sin(w); for (let i = Math.max(0, i0); i < this.n; i++) { const y = c * y1 - q * q * y2 + x; x = 0; y2 = y1; y1 = y; d[i] += y; if (i - i0 > 400 && Math.abs(y1) + Math.abs(y2) < 1e-5) break; } } }
  /** A puff of noise: from hz lo to hi, dying at k a second. */
  puff(t, g, k, lo, hi, rise = .0004) { const { d, rate, r } = this, a = 1 - Math.exp(-TAU * hi / rate), b = 1 - Math.exp(-TAU * lo / rate), i0 = t * rate | 0; let l = 0, h = 0; for (let i = Math.max(0, i0); i < this.n; i++) { const s = (i - i0) / rate, e = Math.min(1, s / rise) * Math.exp(-s * k); if (s > rise && e < 2e-4) break; l += a * (r() * 2 - 1 - l); h += b * (l - h); d[i] += (l - h) * e * g; } }
  /** Weight arriving. */
  thump(t, g, f, to, k) { const { d, rate } = this, i0 = t * rate | 0; let p = 0; for (let i = Math.max(0, i0); i < this.n; i++) { const s = (i - i0) / rate, e = Math.min(1, s / .003) * Math.exp(-s * k); if (s > .01 && e < 3e-4) break; p += TAU * (to + (f - to) * Math.exp(-s * 26)) / rate; d[i] += Math.sin(p) * e * g; } }
  /** Stick and slip: a claw, a rope, a tendon. Each slip strikes `modes`. hz: slips a second, from and to. */
  drag(t, len, hz0, hz1, modes, g, damp = 2.4, grit = .4) { const r = this.r; for (let s = 0; s < len;) { const u = s / len, e = Math.sin(Math.PI * Math.min(1, u * 1.05)) * (.55 + .45 * r()); this.ring(t + s, modes, g * e, .94 + r() * .12, damp); if (grit) this.puff(t + s, g * e * grit, 340, 700, 5200); s += (1 / (hz0 + (hz1 - hz0) * u)) * (.55 + r() * .9); } }
  /** One dry joint. */
  crack(t, g, f) { this.puff(t, g * 1.1, 520, 500, 6500, .0002); this.ring(t, [[f, .7, 170], [f * 1.63, .5, 230], [f * 2.7, .3, 320], [f * .31, .5, 90]], g); }
  /** Wet: bubbles of it. */
  wet(t, len, n, g) { const { d, rate, r } = this; for (let j = 0; j < n; j++) { const f = 260 + r() * 900, up = 1.3 + r() * 1.6, l = .008 + r() * .03, i0 = (t + r() * len) * rate | 0, m = l * rate | 0; let p = 0; for (let i = 0; i < m && i0 + i < this.n; i++) { const u = i / m; p += TAU * f * (1 + (up - 1) * u) / rate; d[i0 + i] += Math.sin(p) * Math.sin(Math.PI * u) * g * (.4 + r() * .1); } } }
  /** Air through a throat that is not the right shape. in: which way it is going. */
  air(len, g, f0, f1, rough, shape) { const { d, rate, r } = this, n = Math.min(this.n, len * rate | 0); let a = 0, b = 0, c = 0, e = 0, flap = 1, next = 0; for (let i = 0; i < n; i++) { const u = i / n, f = f0 + (f1 - f0) * u; if (i >= next) { flap = 1 - rough * r(); next = i + rate / (24 + r() * 40); } const env = Math.pow(Math.sin(Math.PI * Math.pow(u, shape)), 1.3), w = 2 * Math.sin(Math.PI * f / rate), x = (r() * 2 - 1) * env * flap; a += w * b; c = x - a - .34 * b; b += w * c; const w2 = 2 * Math.sin(Math.PI * Math.min(f * 2.9, rate * .2) / rate); e += w2 * (x - e); d[i] += (b * .8 + e * .25) * g; } }
}
/** A handful of claws coming down on something, a few thousandths of a second apart because no two are the same length. */
const claws = (o, on, n, g, spread = .034) => { const r = o.r; let t = .004; for (let i = 0; i < n; i++) { const k = g * (i ? .35 + r() * .55 : 1); o.puff(t, k * (on === 'panel' ? 1.7 : 1) * HARD[on], on === 'carpet' ? 130 : 700, on === 'carpet' ? 150 : 1500, on === 'carpet' ? 1100 : 9000, .0002); o.ring(t, BODY[on], k * .55, .9 + r() * .3); t += (.15 + r()) * spread; } return t; };

/** len: seconds. make: (reel, dice). loud: the peak it is brought up to. */
export const SOUNDS = {
  // Claws taking hold, by what they take hold of
  'claw-panel': { len: .5, loud: .8, make: (o, r) => { const t = claws(o, 'panel', 3 + (r() * 3 | 0), 1); o.thump(t * .6, .34, 92, 58, 24); if (r() < .4) o.drag(t + .02, .04 + r() * .05, 160, 90, BODY.panel, .1, 3); } },
  'claw-steel': { len: .75, loud: .75, make: (o, r) => { const t = claws(o, 'steel', 3 + (r() * 3 | 0), 1, .028); o.thump(t * .5, .2, 80, 52, 26); } },
  'claw-lino': { len: .3, loud: .7, make: (o, r) => { claws(o, 'lino', 3 + (r() * 3 | 0), 1, .026); } },
  'claw-carpet': { len: .3, loud: .55, make: (o, r) => { claws(o, 'carpet', 3 + (r() * 2 | 0), 1, .03); o.puff(.03, .5, 40, 900, 3600, .012); } },
  // …and letting go of it
  'drag-panel': { len: .5, loud: .5, make: (o, r) => { const l = .1 + r() * .22; o.drag(.004, l, 150 + r() * 90, 60 + r() * 50, BODY.panel, .3, 2.6, .8); o.drag(.02, l * .8, 210, 120, BODY.panel, .16, 3, .5); } },
  'drag-steel': { len: .7, loud: .45, make: (o, r) => { const l = .1 + r() * .25; o.drag(.004, l, 170 + r() * 120, 80 + r() * 50, BODY.steel, .25, 2.2, .7); } },
  'drag-soft': { len: .35, loud: .35, make: (o, r) => { o.puff(.004, .8, 11, 700, 2600, .05); o.drag(.02, .16, 60, 34, BODY.carpet, .3, 3, .8); } },
  // Its weight, after the claws
  'palm': { len: .3, loud: .7, make: (o, r) => { o.puff(.002, .8, 60, 120, 900, .002); o.thump(.002, .8, 96, 54, 26); o.ring(.004, BODY.flesh, .3); if (r() < .6) o.wet(.03, .09, 4, .1); } },
  'foot-soft': { len: .45, loud: .9, make: (o, r) => { o.thump(.004, 1, 74, 41, 15); o.puff(.004, .55, 44, 70, 520, .003); o.puff(.02 + r() * .03, .22, 90, 500, 2400, .004); } },
  'foot-hard': { len: .5, loud: .95, make: (o, r) => { o.thump(.004, 1, 82, 44, 16); o.puff(.004, .7, 60, 110, 1300, .001); o.ring(.004, BODY.lino, .22); for (let i = 0; i < 3; i++) o.puff(.012 + r() * .05, .35, 600, 1500, 8000, .0002); } },
  'foot-steel': { len: .95, loud: .95, make: (o, r) => { o.thump(.004, 1, 78, 45, 13); o.ring(.004, BODY.steel, .36, .72, .8); o.puff(.004, .5, 80, 200, 2200, .001); for (let i = 0; i < 3; i++) o.puff(.01 + r() * .05, .35, 700, 1800, 9000, .0002); } },
  /** The plating takes the load, and lets you know. */
  'buckle': { len: 1.1, loud: .85, make: (o, r) => { const f = .8 + r() * .5; o.ring(.004, BODY.panel, .7, f, .55); o.thump(.004, .9, 170 * f, 62 * f, 12); const t = .16 + r() * .22; o.ring(t, BODY.panel, .34, f * .86, .7); o.puff(t, .2, 300, 400, 3000); for (let i = 0; i < 7; i++) o.ring(.03 + i * .026 * (1 + r()), BODY.panel, .09 * (1 - i / 8), f * 1.35, 2); } },
  /** All of it, from a height. */
  'land-soft': { len: 1.3, loud: 1, make: (o, r) => { o.thump(.004, 1.2, 92, 31, 7.5); o.puff(.004, .8, 22, 50, 640, .003); const t = .05 + r() * .04; o.thump(t, .6, 80, 40, 14); o.puff(t, .4, 50, 300, 2200); o.thump(t + .07, .4, 88, 46, 18); o.wet(.05, .3, 14, .13); o.crack(.03 + r() * .04, .3, 700); o.crack(.12 + r() * .08, .2, 980); } },
  'land-hard': { len: 1.7, loud: 1, make: (o, r) => { o.thump(.004, 1.2, 98, 33, 7); o.ring(.004, BODY.steel, .42, .5, .45); o.puff(.004, .9, 26, 60, 1500, .002); const t = .05 + r() * .04; claws(o, 'steel', 5, .4); o.thump(t, .6, 84, 42, 13); o.ring(t, BODY.steel, .2, .66, .6); o.wet(.06, .3, 12, .12); o.crack(.03 + r() * .04, .34, 700); o.crack(.12 + r() * .08, .24, 980); } },
  // Holding itself together
  'joint': { len: .28, loud: .6, make: (o, r) => { o.crack(.004, 1, 800 + r() * 900); if (r() < .5) o.crack(.03 + r() * .07, .5, 1000 + r() * 900); } },
  /** The big one. It goes round in a socket it does not fit. */
  'shoulder': { len: 1, loud: .7, make: (o, r) => { let t = .01; const n = 4 + (r() * 5 | 0); for (let i = 0; i < n; i++) { const g = .4 + r() * .6; o.crack(t, g * .7, 240 + r() * 260); o.thump(t, g * .5, 120, 70, 40); t += .03 + r() * .11; } o.drag(.02, t, 26, 44, [[190, .6, 50], [410, .4, 70], [820, .2, 100]], .16, 1, .3); o.wet(.05, t, 9, .1); } },
  /** One small bone after another. */
  'neck': { len: .6, loud: .5, make: (o, r) => { let t = .006, f = 1500 + r() * 600; const n = 3 + (r() * 6 | 0); for (let i = 0; i < n; i++) { o.crack(t, .35 + r() * .6, f); f *= .9 + r() * .1; t += .014 + r() * .05; } } },
  'sinew': { len: .9, loud: .4, make: (o, r) => { const l = .35 + r() * .45, a = 18 + r() * 14; o.drag(.01, l, a, a * (1.4 + r()), [[310, .7, 60], [540, .5, 80], [930, .35, 110], [1500, .15, 150]], .5, 1.3, .16); } },
  'skin': { len: .5, loud: .35, make: (o, r) => { o.puff(.004, .6, 9, 260, 1500, .06); o.wet(.02, .3, 16, .16); } },
  // Air
  'air-in': { len: 1.5, loud: .5, make: (o, r) => { o.air(.8 + r() * .6, 1, 420 + r() * 160, 900 + r() * 300, .75, .75); if (r() < .5) o.wet(.5, .5, 6, .04); if (r() < .4) o.crack(.5 + r() * .4, .12, 1300); } },
  'air-out': { len: 1.9, loud: .5, make: (o, r) => { o.air(1 + r() * .8, 1, 640 + r() * 200, 250 + r() * 90, .85, .55); o.wet(.2, 1, 9, .04); } },
  'air-hard': { len: .6, loud: .75, make: (o, r) => { o.air(.24 + r() * .16, 1, 520 + r() * 240, 380, .6, .6); o.thump(.01, .2, 120, 80, 14); o.wet(.05, .25, 7, .07); } },

  // ── What it does to you (deaths.js). Each is made of the several things that are really going on at once ──
  /** A hand closing on somebody: the slap of the palm, the cloth, then each finger tightening. */
  'seize': { len: .55, loud: .95, make: (o, r) => { o.puff(.002, 1.1, 70, 250, 3400, .0008); o.thump(.002, .9, 134, 58, 22); o.puff(.012, .5, 26, 900, 5400, .01); for (let i = 0; i < 4; i++) o.crack(.05 + i * .035 + r() * .02, .16 + r() * .16, 700 + r() * 700); o.drag(.04, .2, 60, 28, BODY.gristle, .2, 1.6, .2); } },
  /** Something that is meant to bend one way, being asked to go another. */
  'gristle': { len: 1.05, loud: .75, make: (o, r) => { o.drag(.006, .85, 12 + r() * 6, 34 + r() * 16, BODY.gristle, .42, 1.1, .22); let t = .08; while (t < .85) { o.crack(t, .2 + t * .7 * r(), 380 + r() * 520); t += .05 + r() * .19; } o.wet(.05, .8, 22, .09); } },
  /** Out of its socket. One big low knock, a second right behind it, and then all the small ones. */
  'dislocate': { len: .95, loud: 1, make: (o, r) => { o.crack(.004, 1.5, 400 + r() * 90); o.thump(.004, 1.1, 158, 54, 19); o.ring(.004, BODY.bone, .8, .72); const t = .038 + r() * .02; o.crack(t, 1, 860 + r() * 200); o.thump(t, .5, 110, 62, 26); for (let i = 0; i < 6; i++) o.crack(.09 + r() * .26, .14 + r() * .3, 900 + r() * 1500); o.wet(.04, .5, 26, .15); o.puff(.05, .35, 9, 300, 1700, .05); } },
  /** Skin, and what is under it. Fibre by fibre, faster and faster, until there is nothing left to hold it. */
  'rip-flesh': { len: 1.5, loud: 1, make: (o, r) => { const end = 1.35; for (let t = .004; t < end;) { const u = t / end, g = .3 + 1.1 * u * u; o.puff(t, g * (.4 + r() * .9), 90 + r() * 190, 420 + 800 * u, 2400 + 4600 * u, .0004); if (r() < .34) o.crack(t, g * .5, 420 + r() * 1100); o.ring(t, BODY.gristle, g * .2, .8 + u * .9 + r() * .2, 2); t += (.05 - .04 * u) * (.4 + r() * 1.2); } o.drag(.01, end, 20, 120, [[190, .7, 40], [380, .5, 60]], .3, 1.4, 0); o.wet(.1, end, 60, .16); } },
  /** …and there isn't. */
  'rip-off': { len: 1.1, loud: 1, make: (o, r) => { o.puff(.002, 1.5, 22, 320, 6200, .0006); o.crack(.004, 1.2, 520); o.crack(.022, .9, 900 + r() * 300); o.thump(.004, .9, 180, 58, 18); for (let i = 0; i < 9; i++) o.puff(.03 + i * .014 + r() * .01, .7 - i * .06, 170, 700, 5200, .0004); o.wet(.01, .5, 44, .26); for (let i = 0; i < 14; i++) o.puff(.16 + r() * .6, .1 + r() * .3, 320, 500, 3800, .0006); } },
  /** What comes out after it. */
  'spurt': { len: 1.3, loud: .7, make: (o, r) => { let t = .004; for (let i = 0; i < 3; i++) { const g = 1 - i * .26; o.puff(t, g, 13, 380, 2600, .035); o.puff(t + .03, g * .5, 20, 120, 700, .03); for (let j = 0; j < 7; j++) o.puff(t + .12 + r() * .25, g * (.1 + r() * .25), 300, 600, 4200, .0005); o.wet(t, .35, 14, .16 * g); t += .3 + r() * .1; } } },
  'patter': { len: 1, loud: .5, make: (o, r) => { for (let i = 0; i < 11 + r() * 8; i++) { const t = .004 + Math.pow(r(), 1.4) * .8, g = .3 + r() * .7; o.puff(t, g, 380, 700, 5200, .0004); o.ring(t, [[520 + r() * 500, .4, 120]], g * .5); if (r() < .4) o.wet(t, .03, 1, .2); } } },
  /** Two rows of teeth, meeting. They do not all meet at once. */
  'teeth': { len: .2, loud: .8, make: (o, r) => { for (let i = 0; i < 5; i++) o.ring(.003 + i * (.0018 + r() * .003), BODY.tooth, (i ? .3 + r() * .4 : 1), .88 + r() * .26); o.ring(.003, BODY.bone, .45, 1.1); o.puff(.003, .5, 520, 1500, 9000, .0002); o.wet(.02, .06, 3, .07); } },
  /** A bone with teeth in it, dropped. */
  'bone-drop': { len: 1.1, loud: .9, make: (o, r) => { let t = .003, gap = .17 + r() * .04, g = 1; for (let i = 0; i < 6; i++) { o.ring(t, BODY.bone, g * .8, .9 + r() * .25); o.ring(t + .002, BODY.tooth, g * .5, .85 + r() * .3); o.puff(t, g * .6, 240, 500, 6000, .0003); o.thump(t, g * .55, 150, 82, 30); if (r() < .6) o.ring(t + .012 + r() * .02, BODY.tooth, g * .4, .9 + r() * .3); t += gap; gap *= .62; g *= .58; } o.puff(.006, .5, 60, 160, 1500, .002); o.wet(.01, .16, 9, .16); } },
  /** You, going down: knees, then the rest, then your head. */
  'body-fall': { len: 1.2, loud: 1, make: (o, r) => { o.thump(.004, .7, 96, 50, 17); o.puff(.004, .5, 34, 120, 1500, .006); const t = .09 + r() * .04; o.thump(t, 1.2, 86, 36, 9); o.puff(t, .9, 20, 90, 1100, .004); o.puff(t + .02, .35, 13, 1100, 5200, .03); const h = t + .11 + r() * .03; o.ring(h, [[176, .9, 38], [430, .55, 62], [910, .3, 100]], .8); o.puff(h, .6, 170, 300, 3800, .0006); o.thump(h, .5, 140, 74, 26); o.puff(h + .1, .2, 12, 900, 4200, .05); } },
  /** All of you, along a floor, by one leg. */
  'body-drag': { len: .85, loud: .8, make: (o, r) => { o.puff(.004, .9, 5, 160, 1300, .11); o.puff(.03, .5, 6, 1500, 5600, .13); for (let i = 0; i < 16; i++) o.puff(.03 + r() * .55, .1 + r() * .3, 90 + r() * 120, 700, 4600, .004); o.drag(.04, .5, 26, 18, [[92, .7, 40], [170, .4, 60]], .32, 1.4, .1); if (r() < .6) o.thump(.1 + r() * .3, .5, 100, 58, 24); } },
  /** Swallowed: it closes behind, and pushes. */
  'gulp': { len: 1.2, loud: .95, make: (o, r) => { o.thump(.02, .8, 54, 118, 9); o.puff(.004, .8, 10, 70, 520, .07); o.wet(.02, .5, 38, .2); const t = .3 + r() * .08; o.thump(t, 1.1, 150, 48, 11); o.puff(t, .7, 26, 120, 1200, .006); o.crack(t, .3, 340); o.wet(t, .5, 30, .22); o.puff(t + .12, .4, 8, 200, 900, .08); } },
  /** Its teeth, with something in between. */
  'bite': { len: .75, loud: 1, make: (o, r) => { for (let i = 0; i < 9; i++) o.ring(.003 + r() * .016, BODY.tooth, .35 + r() * .5, .5 + r() * .2, .8); o.thump(.003, 1.1, 140, 46, 16); o.crack(.006, 1.4, 470); o.crack(.03 + r() * .02, 1, 760); for (let i = 0; i < 5; i++) o.crack(.07 + r() * .2, .2 + r() * .4, 800 + r() * 1400); o.wet(.03, .4, 24, .17); o.puff(.004, .7, 40, 200, 2600, .001); } }
};
export const FOLEY_NAMES = Object.keys(SOUNDS);
/** Pure: the same three numbers, the same samples. */
export function render(name, variant = 0, rate = 22050) {
  const S = SOUNDS[name]; if (!S) return null; const r = dice(hash(name) + variant * 7919), o = new Reel(S.len, rate, r); S.make(o, r); const d = o.d, n = o.n; let x1 = 0, y1 = 0, m = 1e-6;
  for (let i = 0; i < n; i++) { const y = d[i] - x1 + .996 * y1; x1 = d[i]; y1 = y; d[i] = y; if (Math.abs(y) > m) m = Math.abs(y); } const fade = Math.min(n, .02 * rate | 0); for (let i = 0; i < n; i++) d[i] = Math.tanh(d[i] / m * 1.5) / .905 * S.loud * (i > n - fade ? (n - i) / fade : 1); return d;
}
if (typeof WorkerGlobalScope !== 'undefined' && typeof self !== 'undefined' && self instanceof WorkerGlobalScope) self.onmessage = e => { const { name, variant, rate } = e.data, pcm = render(name, variant, rate); self.postMessage({ name, variant, pcm }, [pcm.buffer]); };

// ═════════════════════════════════════ WHAT IT IS STANDING ON ═════════════════════════════════════
const FLOOR = ['carpet', 'carpet', 'lino', 'steel', 'carpet', 'steel', 'steel'];                            // by zone (ship-layout.js: ZONE), as ferry-materials.js lays them
/** What there is to touch at (x, z). on: 'floor', 'wall' or 'ceil'. */
export function surface(world, x, z, on) { const zone = world?.zoneAt?.(x, z) ?? 0; if (on === 'floor') return world?.stairsAt?.(x, z) ? 'steel' : FLOOR[zone] || 'steel'; return zone === 6 || on === 'wall' && (zone === 3 || zone === 5) ? 'steel' : 'panel'; }

// ═════════════════════════════════════ PLAYING THEM ═════════════════════════════════════
export const TAKES = 5;
// How far each kind carries, metres: a ceiling is one long drum
const FAR = { ceil: 26, wall: 20, floor: 22 };
const LIMB = { big: { g: 1.15, r: .86 }, top: { g: .85, r: 1.06 }, mid: { g: .5, r: 1.3 }, low: { g: .42, r: 1.42 }, legR: { g: 1, r: .93 }, legL: { g: .9, r: 1.02 } };

export class Foley {
  constructor(g) { this.g = g; this.bank = new Map(); this.live = []; this.last = {}; this.at = {}; this.stats = { played: 0, dropped: 0 }; this.b = { t: 0, been: {}, cd: {}, br: 0 }; this.load = 0; }
  get ctx() { return this.g.audio?.ctx; }
  get max() { return this.lite ? 7 : 16; }
  start() {
    if (this.started || !this.ctx) return; this.started = true; this.lite = !!this.g.player?.isMobileDevice || !!this.g.performanceMode; this.rate = this.lite ? 16000 : 24000; this.takes = this.lite ? 3 : TAKES; this.queue = [];
    for (let i = 0; i < this.takes; i++) for (const n of FOLEY_NAMES) if (!RECORDINGS[n]) this.queue.push([n, i]); for (const n in RECORDINGS) this.fetch(n);
    const slow = () => { const q = this.queue.shift(); if (!q) return; this.store(q[0], q[1], render(q[0], q[1], this.rate)); setTimeout(slow, 60); }, next = w => { const q = this.queue[0]; if (q) w.postMessage({ name: q[0], variant: q[1], rate: this.rate }); else w.terminate(); };
    try { const w = new Worker(new URL('./gloo-foley.js', import.meta.url), { type: 'module' }); w.onmessage = e => { this.queue.shift(); this.store(e.data.name, e.data.variant, e.data.pcm); next(w); }; w.onerror = () => { w.terminate(); slow(); }; next(w); } catch { slow(); }
  }
  store(name, i, pcm) { if (!this.ctx || !pcm) return; const b = this.ctx.createBuffer(1, pcm.length, this.rate); b.copyToChannel(pcm, 0); let a = this.bank.get(name); if (!a) this.bank.set(name, a = []); a[i] = b; }
  async fetch(name) { for (const [i, url] of RECORDINGS[name].entries()) try { const b = await this.ctx.decodeAudioData(await (await fetch(new URL(url, import.meta.url))).arrayBuffer()); let a = this.bank.get(name); if (!a) this.bank.set(name, a = []); a[i] = b; } catch { this.store(name, i, render(name, i, this.rate)); } }
  /** Any take but the last one. */
  take(name) { const a = this.bank.get(name)?.filter(Boolean); if (!a?.length) return null; let i = Math.random() * a.length | 0; if (a.length > 1 && i === this.at[name]) i = (i + 1) % a.length; this.at[name] = i; return a[i]; }

  /**
   * One sound, from one place. q: { x, y, z }. o.far: metres it carries; o.thin: how much of it gets round a corner; o.rate, o.after.
   * Heard from where it is, up or down included; round a corner, from the corner (gloo-voice.js: hearFrom).
   */
  play(name, q, gain = 1, o = {}) {
    const x = this.ctx, a = this.g.audio, c = this.g.camera; if (!x || !a.master) return false; this.start(); const far = o.far || 22, dx = q.x - c.position.x, dy = q.y - c.position.y, dz = q.z - c.position.z; if (dx * dx + dz * dz > far * far) return false;
    const buf = this.take(name); if (!buf) return false; const now = x.currentTime, H = this.g.voice?.hearFrom?.(q.x, q.z, this.h || (this.h = {})) || { x: q.x, z: q.z, d: Math.hypot(dx, dz), bends: 0 }; if (H.d > far * 1.25) { this.stats.dropped++; return false; }
    const d = Math.hypot(H.d, dy), g0 = gain * Math.pow(o.thin ?? .62, H.bends) / (1 + Math.pow(d / 5.5, 1.55)) * (1 - Math.pow(Math.min(1, H.d / (far * 1.25)), 4)); if (g0 < .004) { this.stats.dropped++; return false; }
    this.live = this.live.filter(v => v.end > now); if (this.live.length >= this.max) { let low = this.live[0]; for (const v of this.live) if (v.g < low.g) low = v; if (low.g > g0) { this.stats.dropped++; return false; } this.stop(low); this.live.splice(this.live.indexOf(low), 1); }
    const t = now + (o.after || 0), src = x.createBufferSource(), lp = x.createBiquadFilter(), g = x.createGain(), rate = (o.rate || 1) * rnd(.94, 1.07); src.buffer = buf; src.playbackRate.value = rate; lp.type = 'lowpass';
    // Distance takes the top off it, and so does every corner: far off it is only knocking; overhead you can hear each claw
    lp.frequency.value = clamp(17000 / (1 + d * .16) * Math.pow(.45, H.bends), 380, 17000); lp.Q.value = .3; g.gain.value = g0; src.connect(lp); lp.connect(g); const e = c.matrixWorld.elements, hx = H.x - c.position.x, hz = H.z - c.position.z, hy = H.bends ? dy * .25 : dy, l = Math.hypot(hx, hy, hz) || 1; const X = (hx * e[0] + hy * e[1] + hz * e[2]) / l, Y = (hx * e[4] + hy * e[5] + hz * e[6]) / l, Z = (hx * e[8] + hy * e[9] + hz * e[10]) / l; let p;
    if (this.lite || !x.createPanner) { p = x.createStereoPanner(); p.pan.value = clamp(X * .92, -1, 1); if (Z > .3) lp.frequency.value *= .7; } else { p = x.createPanner(); p.panningModel = 'HRTF'; p.distanceModel = 'linear'; p.rolloffFactor = 0; if (p.positionX) { p.positionX.value = X * 2; p.positionY.value = Y * 2; p.positionZ.value = Z * 2; } else p.setPosition(X * 2, Y * 2, Z * 2); }
    g.connect(p); p.connect(a.master); let w = null; if (!a.powerOut && a.verb) { w = x.createGain(); w.gain.value = clamp(clamp(a.roomAmt ?? .3, .1, .6) * (.35 + d * .055) + H.bends * .14, .06, 1.3); p.connect(w); w.connect(a.verb); }
    const v = { src, gn: g, g: g0, end: t + buf.duration / rate, name, x: q.x, y: q.y, z: q.z, d, bends: H.bends, t }; src.start(t); src.onended = () => { for (const n of [src, lp, g, p, w]) try { n?.disconnect(); } catch { /* already */ } }; this.live.push(v); this.stats.played++; this.on?.(v); return true;
  }
  stop(v, fade = .02) { const t = this.ctx.currentTime; v.end = t; try { v.gn.gain.setTargetAtTime(0, t, fade / 3); v.src.stop(t + fade * 2); } catch { /* finished */ } }
  /** At once, and nothing after: it has stopped. */
  hush(fade = .05) { if (this.ctx) for (const v of this.live) this.stop(v, fade); }

  /** How much of its body can be heard at all just now. */
  loud() { const m = this.g.monster, f = m.form; if (m.hushed || m.hidden || !m.group.visible || f.human > .3 || f.melt > .4) return 0; return m.silent ? .2 : 1; }
  /** A limb has taken hold. on: 'floor', 'wall', 'ceil'. k: how hard, 0..1. q: where, in the world. */
  contact(l, on, k, q) {
    const loud = this.loud(); if (!loud || !this.ctx) return; const m = this.g.monster, now = this.ctx.currentTime, id = l.id, L = LIMB[id] || LIMB.top, far = FAR[on]; if (now - (this.last[id] || -9) < .07) return; this.last[id] = now;
    const s = surface(this.g.world, q.x, q.z, on), v = m.speed || 0, hard = clamp(.45 + k * .35 + v * .07, .4, 1.25), leg = !l.arm, quick = clamp(v / 5, 0, 1), g = loud * L.g * hard, thin = on === 'ceil' ? .7 : .6, wet = on === 'floor' && (this.g.water || 0) > .1 && q.y < 1.2; if (m.dist() < 30) this.g.scares?.touched?.();
    // Claws first, then what is on the end of them. It does not weigh the same on every limb, nor every time
    const claw = s === 'panel' ? 'claw-panel' : s === 'steel' ? 'claw-steel' : s === 'lino' ? 'claw-lino' : 'claw-carpet';
    if (wet) { this.g.audio.splash?.(q, .35 * loud + k * .4); }
    this.play(claw, q, g * (on === 'ceil' ? 1.35 : leg ? .5 : .62) * rnd(.75, 1.1), { far, thin, rate: L.r * rnd(.92, 1.08) });
    if (on === 'floor') { if (leg) this.play(s === 'carpet' ? 'foot-soft' : s === 'steel' ? 'foot-steel' : 'foot-hard', q, g * lerp(.5, 1, Math.max(k, quick)), { far, thin, rate: L.r }); else this.play('palm', q, g * .6, { far: 14, rate: L.r, after: .012 }); }
    else { this.play('palm', q, g * (leg ? .6 : .4), { far: 16, thin, rate: L.r * .95, after: rnd(.015, .05) });
      // Now and then the plating gives. Never for the little ones, and not twice together
      if (id !== 'mid' && id !== 'low' && now - (this.last.buckle || -9) > (on === 'ceil' ? 1.6 : 3) && Math.random() < (on === 'ceil' ? .16 : .08) * (.6 + hard)) { this.last.buckle = now; this.play('buckle', q, loud * .7 * hard, { far: 30, thin: .78, after: rnd(.02, .09), rate: s === 'steel' ? .8 : 1 }); } }
  }
  /** …and has let go. */
  leave(l, on, q) { const loud = this.loud(); if (!loud || !this.ctx || Math.random() > (on === 'floor' ? .22 : .4)) return; const now = this.ctx.currentTime; if (now - (this.last.drag || -9) < .3) return; this.last.drag = now; const s = surface(this.g.world, q.x, q.z, on), L = LIMB[l.id] || LIMB.top; this.play(s === 'panel' ? 'drag-panel' : s === 'steel' ? 'drag-steel' : 'drag-soft', q, loud * L.g * .4, { far: on === 'floor' ? 12 : 17, rate: L.r }); }
  /** From overhead. hard: 0..1.5 */
  land(q, hard = 1) { const s = surface(this.g.world, q.x, q.z, 'floor'); this.play(s === 'steel' || s === 'lino' ? 'land-hard' : 'land-soft', q, 1.7 * hard, { far: 45, thin: .8 }); this.play('shoulder', q, .7, { far: 14, after: .22 }); if ((this.g.water || 0) > .1) this.g.audio.splash?.(q, 1.4); }

  /**
   * What its body does by itself, listened for and not decided: a joint is heard when it has turned that far, that fast.
   * Only from close by. Its breath goes with its ribs (gloo.js: brth), misses one now and then, and stops when it is holding it.
   */
  update(dt) {
    if (!this.ctx) return; if (!this.started) this.start(); const m = this.g.monster, R = m?.rig, B = this.b; if (!m?.active || !R?.ready || m.occupied > 0) return; const near = m.dist(), loud = this.loud(); if (!loud || near > 13) { B.been = {}; return; }
    if ((B.t += dt) < .045) return; const h = B.t; B.t = 0; for (const k in B.cd) B.cd[k] -= h; const at = i => { const e = R.bones[i].matrixWorld.elements; return { x: e[12], y: e[13], z: e[14] }; };
    const J = this.J || (this.J = [['neck', R.id.head, R.id.chest, 2.6, .3, .7, .32], ['shoulder', R.id.big, R.id.chest, 1.5, .45, 2.2, .5], ['joint', R.id.top, R.id.chest, 2.6, .5, 1, .34], ['sinew', R.id.mid, R.id.belly, 1.7, .4, 1.5, .4], ['skin', R.id.low, R.id.belly, 1.9, .4, 1.8, .4], ['joint', R.id.legR, R.id.pelvis, 3.4, .7, 1.5, .26]]);
    for (const [name, i, j, fast, turn, rest, g] of J) {
      const key = i, was = B.been[key] || (B.been[key] = { q: null, sum: 0 }), a = R.bones[j].Q, b = R.bones[i].Q; Q.copy(a).invert().multiply(b); if (!was.q) { was.q = Q.clone(); continue; } const an = was.q.angleTo(Q), sp = an / h; was.q.copy(Q); was.sum = sp > fast * .5 ? was.sum + an : was.sum * .7;
      if (sp > fast && was.sum > turn && (B.cd[key] || 0) <= 0 && Math.random() < .6) { was.sum = 0; B.cd[key] = rest * rnd(.7, 2.2); this.play(name, at(i), g * loud * clamp(.6 + sp * .06, .6, 1.2), { far: 13 }); }
    }
    // Its weight going over from one leg to the other
    const side = R.weight?.side; if (side !== B.side) { if (B.side && m.speed < .2 && R.hangK < .1) { this.play('sinew', at(R.id.pelvis), .3 * loud, { far: 9, rate: .8 }); this.play('joint', at(side < 0 ? R.id.legR : R.id.legL), .2 * loud, { far: 9, rate: .7, after: rnd(.1, .4) }); } B.side = side; }
    const s = Math.sin(R.brth), c = m.mode === 'CHASE', out = B.br > 0 && s <= 0, into = B.br <= 0 && s > 0; B.br = s; if ((into || out) && near < (c ? 13 : 7.5) && (B.cd.air || 0) <= 0 && Math.random() < (c ? .85 : m.silent ? .3 : .72)) { B.cd.air = c ? .28 : .9; this.play(c ? 'air-hard' : into ? 'air-in' : 'air-out', at(R.id.head), (c ? .5 : .34) * loud * rnd(.7, 1.1), { far: 13, rate: c && into ? 1.25 : rnd(.85, 1.05) }); }
  }
}
const lerp = (a, b, t) => a + (b - a) * t;
/** A quaternion, or as much of one as is needed: this file is loaded by a worker, and by the tests, without three.js. */
class Quat { constructor(x = 0, y = 0, z = 0, w = 1) { this.x = x; this.y = y; this.z = z; this.w = w; } copy(q) { this.x = q.x; this.y = q.y; this.z = q.z; this.w = q.w; return this; } clone() { return new Quat(this.x, this.y, this.z, this.w); } invert() { this.x = -this.x; this.y = -this.y; this.z = -this.z; return this; } multiply(b) { const { x, y, z, w } = this; this.x = x * b.w + w * b.x + y * b.z - z * b.y; this.y = y * b.w + w * b.y + z * b.x - x * b.z; this.z = z * b.w + w * b.z + x * b.y - y * b.x; this.w = w * b.w - x * b.x - y * b.y - z * b.z; return this; } angleTo(q) { return 2 * Math.acos(Math.min(1, Math.abs(this.x * q.x + this.y * q.y + this.z * q.z + this.w * q.w))); } }
const Q = new Quat();
