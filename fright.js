// ═══════════════════════════════════════════════════════════════════════════════
// How a death is made up.
//
// Everything about one that is a matter of choice and not of drawing: which of the five it is, how
// it lets you know, how it goes about it, what its face does, when each part of it moves, and what
// it sounds like. The host chooses once (jumpscare.js: plan); after that it is all worked out from
// the plan's seed, so every machine in the party sees and hears the same one. No three.js in here:
// the tests run it on its own.
//
//   KILLS, LEADS, FITS, WAYS    what there is to choose from
//   TASTE, occasion             what makes one likelier: its character, and the state you are in
//   Track, Twitch               movement: held, then not. Never a loop, never two parts at once
//   MOODS, Face                 expressions, which arrive on one side of its face before the other
//   voicing                     which throats, and in what order
// ═══════════════════════════════════════════════════════════════════════════════
export const clamp = (x, a, b) => Math.max(a, Math.min(b, x)), lerp = (a, b, t) => a + (b - a) * t, ease = t => t * t * (3 - 2 * t);
export const dice = s => () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };

export const KILLS = ['ENGULF', 'CHOKE_HANG', 'SKULL_SLAM', 'ANKLE_DRAG', 'JAW_RIP'];
/**
 * How it lets you know. len: seconds, from and to. room: clear metres it needs. hush: everything else goes quiet for it.
 *   sudden  it doesn't           face    it holds your head and looks
 *   tilt    its head goes round, one click at a time      haul  you are turned to face it, slowly
 *   above   it was over you      gone    it is over there; then the light goes; then it isn't
 *   pool    the floor first      leap    you trod in it
 *   hang    it is standing on the ceiling. Its face comes down level with yours the wrong way up, and then goes round until it isn't
 *   slow    it is at the end of the room, and it walks. It takes its time until the last yard
 *   behind  a breath in one ear; you look; it is in the other
 *   dash    across, and across, nearer each time, too quick to follow
 *   silent  it is simply there. It screams at you and there is no sound. Then there is
 *   signal  the picture tears, and it is in the torn part. Then in more of it
 */
export const LEADS = {
  sudden: { len: [0, .05] }, face: { len: [.7, 1.5], room: 1.2 }, tilt: { len: [1.1, 1.9], room: 1.2 }, haul: { len: [.9, 1.7], room: 1.1 }, above: { len: [.7, 1.2], room: 1.2, high: 4 }, gone: { len: [.9, 1.6], room: 2.9 }, pool: { len: [.5, 1.1], room: 1 }, leap: { len: [.62, .8], room: .8 },
  slow: { len: [2.3, 3.2], room: 2.5, hush: 1 }, behind: { len: [1.3, 2], room: 1 }, dash: { len: [.95, 1.35], room: 2 }, silent: { len: [1.4, 2.1], room: 1, hush: 1 }, signal: { len: [1.1, 1.7], room: 1.1 }, hang: { len: [1.7, 2.5], room: 1, high: 4, low: 5, hush: 1 }
};
export const FITS = {
  ENGULF: ['sudden', 'pool', 'signal'], CHOKE_HANG: ['sudden', 'face', 'tilt', 'haul', 'above', 'gone', 'leap', 'slow', 'behind', 'silent', 'signal', 'hang'], SKULL_SLAM: ['sudden', 'face', 'haul', 'above', 'hang', 'leap', 'dash', 'behind', 'silent'],
  ANKLE_DRAG: ['sudden', 'gone', 'dash', 'slow'], JAW_RIP: ['sudden', 'face', 'tilt', 'haul', 'gone', 'leap', 'slow', 'behind', 'dash', 'silent', 'signal', 'hang']
};
/** Each of the five can be done more than one way (`way`, 0..2), and end in more than one (`fin`). */
export const WAYS = 3;
/** The last half second. lunge: into the lens. maw: over it. stare: nearer, and nearer, without a sound, and the scream belongs to the dark. */
export const FINS = ['lunge', 'maw', 'stare'];
export const LENGTH = { ENGULF: 3.9, CHOKE_HANG: 4.1, SKULL_SLAM: 3.4, ANKLE_DRAG: 3.9, JAW_RIP: 3.7 };

/** What each side of it is drawn to. Weights add up by how much of each it is right now. */
export const TASTE = {
  stalker: { CHOKE_HANG: 1.4, ENGULF: .5, face: 1.4, haul: 1.5, sudden: -.4, slow: 2.4, behind: 1.8, stare: 1.4 }, observer: { CHOKE_HANG: 1, ENGULF: .8, tilt: 2, hang: 1.6, face: 1.4, sudden: -.6, silent: 2.2, slow: 1, stare: 2 },
  opportunist: { ANKLE_DRAG: 2, SKULL_SLAM: .6, above: 2, hang: 1.6, sudden: .8, behind: 1.6, dash: .8, maw: .6 }, aggressor: { SKULL_SLAM: 2, JAW_RIP: 1.6, sudden: 2.2, haul: -.4, dash: 2, slow: -.7, silent: -.5, lunge: 1.8 },
  mimic: { ENGULF: 1.4, JAW_RIP: .5, haul: 1.6, face: .8, behind: 1.8, signal: 1, silent: .8 }, deceiver: { ENGULF: 1.4, ANKLE_DRAG: 1, gone: 2.4, pool: .8, signal: 2.2, behind: 1.2, maw: .8 },
  unstable: { JAW_RIP: 1.8, ANKLE_DRAG: .5, tilt: 1, sudden: .6, signal: 1.6, dash: 1.4, silent: 1, lunge: .8 }
};
/** What the moment suggests. c: { away: 0..1 back turned, running, dark, stage: 0..1 how far gone the ship is, deaths, party } */
export function occasion(c = {}) {
  const a = c.away || 0, run = c.running ? 1 : 0, dark = c.dark ? 1 : 0, far = c.stage || 0, again = Math.min(1, (c.deaths || 0) / 3);
  return { behind: .3 + a * 2.2, haul: .7 + a, above: 1 - a * .4, hang: (.7 + dark * .3) * (1 - run * .7), dash: .7 + run * 1.6, slow: (1 - run * .75) * (1 - a * .7) * (.5 + far * .8), silent: (.45 + far * .9 + dark * .4) * (1 - a * .5), signal: .35 + dark * 1 + far * 1.1, gone: 1 - dark * .8, face: 1 - run * .4, tilt: 1 - a * .5, sudden: 1 + run * .7 + again * .3, ANKLE_DRAG: 1 + run * .8 + a * .5, SKULL_SLAM: 1 + run * .2, ENGULF: 1 + dark * .3 };
}
/** One of `list`, by weight. */
export function choose(list, w, r = Math.random) { let s = 0; for (const n of list) s += Math.max(0, w(n)); let q = r() * s; for (const n of list) if ((q -= Math.max(0, w(n))) <= 0) return n; return list[0]; }

/** Seconds since it began → how far through it is, 0..1, by its own uneven clock. */
export const SEG = 7;
export function clock(act, t) {
  if (act.hold) { const at = act.hold[0] * act.len; if (t > at) t = Math.max(at, t - act.hold[1]); }
  let q = 0; for (const p of act.pace) q += 1 / p; const unit = act.len / q; for (let i = 0; i < SEG; i++) { const l = unit / act.pace[i]; if (t <= l) return (i + t / l) / SEG; t -= l; } return 1;
}

/* ═════════════════════════════════════ MOVEMENT ═════════════════════════════════════ */
/**
 * One thing that moves, as a list of places it goes to and when. Between them it is still, or very
 * nearly: living things are never still and never arrive this fast, and the eye knows both.
 * o: { gap: [shortest, longest] seconds between moves, snap: 0..1 how many of them are instant, amp, drift, over: how far past it goes first }
 */
export class Track {
  constructor(r, len, o = {}) {
    const { gap = [.18, .7], snap = .6, amp = 1, drift = .12, over = .3, from = 0 } = o; this.k = []; this.i = 0; let t = from + r() * gap[1] * .5, v = 0, side = r() < .5 ? 1 : -1;
    while (t < len) { const quick = r() < snap, rise = quick ? .035 + r() * .035 : .2 + r() * .4, near = r() < .22; side = r() < .72 ? -side : side; const to = (near ? .15 * r() : .35 + .65 * r()) * side * amp; this.k.push({ t, rise, a: v, b: to, quick, drift: (r() * 2 - 1) * drift * amp, over: quick ? over * (.4 + r() * .8) : 0 }); v = to; t += rise + gap[0] + (gap[1] - gap[0]) * Math.pow(r(), 1.7); }
  }
  /** Where it is at t. Any order; a function of t and nothing else. */
  at(t) { const k = this.k; if (!k.length || t < k[0].t) return 0; let i = this.i < k.length && k[this.i].t <= t ? this.i : 0; while (i + 1 < k.length && k[i + 1].t <= t) i++; this.i = i; const q = k[i], u = (t - q.t) / q.rise; if (u < 1) return q.a + (q.b - q.a) * (u * u * (3 - 2 * u)) + (q.b - q.a) * q.over * Math.sin(u * Math.PI) * u; const late = t - q.t - q.rise; return q.b + q.drift * Math.min(1, late * 1.4) + (q.b - q.a) * q.over * Math.exp(-late * 16) * Math.sin(late * 40) * .5; }
  /** Has it just jerked, since `t0`? How far, or 0. This is what a joint is heard by. */
  jerked(t0, t1) { for (const q of this.k) { if (q.t > t1) break; if (q.quick && q.t > t0) return Math.abs(q.b - q.a); } return 0; }
}
/** The parts, and how far each may go: radians, or a share. Every one keeps its own time. */
export const PARTS = {
  headRoll: .75, headYaw: .5, headPitch: .34, neckPitch: .34, neckYaw: .42, neckRoll: .6, neckLong: .5, torsoYaw: .4, torsoRoll: .28, torsoPitch: .16, shift: .09, hip: .1,
  bigPitch: .5, bigRoll: .34, bigElbow: .6, topPitch: .55, topRoll: .5, topElbow: .8, midPitch: .7, midRoll: .55, midElbow: .8, lowPitch: .75, lowRoll: .5, lowElbow: .85, jawSide: 1, jawTwist: 1, eyeLx: 1, eyeLy: 1, eyeRx: 1, eyeRy: 1
};
/** How each side of its character moves. gap: longer is stiller. snap: more is harder. amp: further. drop: how much of the time it seems to miss frames. */
export const MANNER = {
  stalker: { gap: [.5, 1.5], snap: .3, amp: .75, drop: .05 }, observer: { gap: [.42, 1.1], snap: .92, amp: .85, drop: .14 }, opportunist: { gap: [.22, .8], snap: .6, amp: .95, drop: .1 }, aggressor: { gap: [.1, .36], snap: .72, amp: 1.2, drop: .08 },
  mimic: { gap: [.3, 1], snap: .5, amp: .9, drop: .16 }, deceiver: { gap: [.26, .95], snap: .55, amp: .95, drop: .22 }, unstable: { gap: [.07, .5], snap: .85, amp: 1.35, drop: .32 }
};
export class Twitch {
  constructor(seed, who, len) {
    const r = dice(seed ^ 0x5bd1e995), M = this.manner = MANNER[who] || MANNER.opportunist; this.p = {}; this.out = {};
    for (const n in PARTS) { const own = .6 + r() * .9, eye = n.startsWith('eye'); this.p[n] = new Track(r, len, { gap: eye ? [.06, .55] : [M.gap[0] * own, M.gap[1] * own], snap: eye ? .9 : clamp(M.snap * (.7 + r() * .5), .1, 1), amp: PARTS[n] * (eye ? 1 : M.amp), drift: eye ? .02 : .14, over: eye ? 0 : .34 }); }
    // Missing frames: [from, to, seconds each picture is held]
    this.drops = []; let t = .2 + r() * .8; while (t < len) { const d = .16 + r() * .4; if (r() < M.drop * 2.4) this.drops.push([t, t + d, .07 + r() * .06]); t += d + .2 + r() * .7; }
  }
  at(t, k = 1) { for (const n in this.p) this.out[n] = this.p[n].at(t) * k; return this.out; }
  /** Should this picture of it be held? Everything else goes on. */
  held(t) { for (const [a, b, h] of this.drops) if (t >= a && t < b) return h; return 0; }
  jerked(names, t0, t1) { let m = 0; for (const n of names) m = Math.max(m, this.p[n].jerked(t0, t1) / PARTS[n]); return m; }
}

/* ═════════════════════════════════════ ITS FACE ═════════════════════════════════════ */
/** -1..1 each. snarl: lip and nose drawn up. brow: down in anger, up (minus) in grief. socket: how wide the eyes are held. cheek: the corners pulled out, or (minus) sucked in. strain: what crawls about under the skin. skull: how long the head is. eyes: 0 on you, 1 rolled back. */
export const MOODS = {
  blank: { snarl: 0, brow: 0, socket: .1, cheek: 0, strain: 0, skull: 0, eyes: 0 }, grin: { snarl: .55, brow: -.45, socket: .75, cheek: 1, strain: .1, skull: 0, eyes: 0 }, wail: { snarl: .1, brow: -1, socket: .9, cheek: -.9, strain: .35, skull: .35, eyes: .1 },
  rage: { snarl: 1, brow: 1, socket: .3, cheek: .5, strain: .8, skull: .1, eyes: 0 }, plead: { snarl: 0, brow: -.85, socket: .5, cheek: -.4, strain: 0, skull: 0, eyes: 0 }, gape: { snarl: .35, brow: -.3, socket: 1, cheek: -.6, strain: 1, skull: .8, eyes: .25 }, fit: { snarl: .8, brow: .4, socket: 1, cheek: .8, strain: 1, skull: .3, eyes: 1 }
};
/** What it feels like while it does it. before, during, after. */
const SCENE = {
  stalker: [['blank', 'grin'], ['wail', 'rage'], ['blank', 'grin']], observer: [['blank'], ['gape', 'wail'], ['blank', 'plead']], opportunist: [['grin', 'blank'], ['rage', 'gape'], ['grin']], aggressor: [['rage'], ['rage', 'gape'], ['rage', 'grin']],
  mimic: [['plead', 'grin'], ['gape', 'wail'], ['plead', 'blank']], deceiver: [['plead', 'grin'], ['gape', 'rage'], ['grin']], unstable: [['fit', 'plead', 'grin'], ['fit', 'gape', 'rage'], ['fit', 'blank']]
};
const SHOWN = Object.keys(MOODS.blank);
/** Its face over the whole of one death. The left of it hears about a change first, or the right does, by as much as a third of a second. */
export class Face {
  constructor(seed, who, wait, len) {
    const r = dice(seed ^ 0x2545F491), S = SCENE[who] || SCENE.opportunist, one = l => l[r() * l.length | 0]; this.k = [{ t: -1, m: one(S[0]), late: 0, rise: .1 }];
    if (wait > .8) this.k.push({ t: wait * (.35 + r() * .3), m: one(S[0]), late: .1 + r() * .24, rise: .08 + r() * .3 }); this.k.push({ t: wait, m: one(S[1]), late: .03 + r() * .1, rise: .05 });
    let t = wait + .5 + r() * .5; while (t < wait + len * .7) { this.k.push({ t, m: one(S[1]), late: .06 + r() * .26, rise: .05 + r() * .16 }); t += .4 + r() * .8; } this.k.push({ t: wait + len * .74, m: one(S[2]), late: .12 + r() * .24, rise: .3 }, { t: wait + len - .5, m: 'gape', late: .05, rise: .07 });
    this.side = r() < .5 ? 1 : -1; this.L = {}; this.R = {}; this.w = [r() * 6, r() * 6];
  }
  side_(t, out) { let a = MOODS[this.k[0].m], n = 0; for (const n of SHOWN) out[n] = a[n]; for (const q of this.k) { if (t < q.t) break; const u = ease(clamp((t - q.t) / q.rise, 0, 1)), m = MOODS[q.m]; for (const n of SHOWN) out[n] += (m[n] - out[n]) * u; } return out; }
  /** Both halves of it at t. loud: how hard it is screaming, 0..1: that pulls everything further. */
  at(t, loud = 0) {
    const late = k => { for (let i = this.k.length - 1; i >= 0; i--) if (t >= this.k[i].t) return this.k[i].late * k; return 0; }, L = this.side_(t - late(this.side > 0 ? 0 : 1), this.L), R = this.side_(t - late(this.side > 0 ? 1 : 0), this.R);
    for (const [q, i] of [[L, 0], [R, 1]]) { const f = Math.sin(t * 31 + this.w[i]) * Math.sin(t * 7.3 + this.w[1 - i]); q.snarl = clamp(q.snarl + loud * .35 + f * .12 * (q.strain + loud), -1, 1.3); q.cheek = clamp(q.cheek + f * .1 * q.strain, -1.1, 1.2); q.socket = clamp(q.socket + loud * .2, -1, 1.2); q.strain = clamp(q.strain + loud * .4, 0, 1.3); } return this;
  }
  mood(t) { let m = this.k[0].m; for (const q of this.k) if (t >= q.t) m = q.m; return m; }
}

/* ═════════════════════════════════════ ITS VOICE ═════════════════════════════════════ */
export const CRY = { ENGULF: 'engulf', CHOKE_HANG: 'choke', SKULL_SLAM: 'slam', ANKLE_DRAG: 'haul', JAW_RIP: 'rip' };
/** Which throats join in, when, and how high. [cry, seconds late, rate, how loud, which side of it] */
const CHORDS = [
  [['shrill', 0, 1, 1, .5], ['guttural', 0, 1, 1, -.4]], [['guttural', 0, .92, 1.1, 0], ['shrill', .24, 1.1, 1, .4]], [['shrill', 0, 1.18, 1, -.6], ['shrill', .035, .83, .75, .7], ['guttural', .12, .86, .8, 0]],
  [['shrill', 0, .9, 1.05, 0], ['snarl', .1, .9, .8, -.6], ['guttural', .3, 1, .9, .3]], [['snarl', 0, .8, .9, .5], ['shrill', .06, 1.3, .9, -.3], ['guttural', .02, .78, 1, 0]]
];
const BENT = { ENGULF: { guttural: 1.25, shrill: .55 }, CHOKE_HANG: { shrill: 1.1 }, SKULL_SLAM: { guttural: 1.2, shrill: .85 }, ANKLE_DRAG: { shrill: 1.05 }, JAW_RIP: { shrill: 1.2 } };
/** A scream, as a list of things to sound: the main cry first. n: how many times it has screamed already. few: only so many layers (a phone). */
export function voicing(act, n = 0, few = 3) {
  const r = dice(act.seed ^ Math.imul(n + 1, 0x9E3779B1)), B = BENT[act.type] || {}, C = CHORDS[r() * CHORDS.length | 0], bend = () => (r() - .5) * .3; const out = [{ v: CRY[act.type], late: 0, r: 1 - r() * .08, a: 1, side: 0, i: r() * 97 | 0, w: r() < .45 ? bend() : 0 }];
  for (const [v, late, rate, a, side] of C.slice(0, few)) out.push({ v, late, r: rate * (.94 + r() * .12), a: a * (B[v] || 1) * .8, side: side * act.flip, i: r() * 97 | 0, w: r() < .5 ? bend() : 0 }); return out;
}

/* ═════════════════════════════════════ AFTERWARDS ═════════════════════════════════════ */
/** What it does about the others, once it has finished with one of them. Weights by what it is like. */
export const AFTERWARDS = {
  stalker: { feed: .6, leave: 1.2, tail: 1.6 }, observer: { feed: 1, gaze: 1.6, leave: .8 }, opportunist: { feed: 1.6, seep: 1, leave: .6 }, aggressor: { again: 2.4, scream: 1.2, feed: .3 },
  mimic: { call: 2.2, feed: .5, seep: .6 }, deceiver: { call: 1.4, leave: 1, seep: 1.2 }, unstable: { scream: 2, again: 1, feed: 1, call: .5 }
};
/** How long before it is about again, against an ordinary night, and what it has to say meanwhile. */
export const SATED = { stalker: [.8, 'whisper'], observer: [1.35, 'inhale'], opportunist: [1.1, 'clicks'], aggressor: [.6, 'growl'], mimic: [.95, 'call'], deceiver: [1.3, 'sob'], unstable: [.7, 'mutter'] };
