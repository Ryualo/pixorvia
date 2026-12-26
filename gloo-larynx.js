// ═══════════════════════════════════════════════════════════════════════════════
// Its throat.
//
// Every cry is computed from nothing: no recording of anything is involved. What makes it a
// throat and not a tone generator is that it is built like one:
//
//   folds     several sets of vocal folds, each a train of glottal pulses that never keeps
//             quite the same time (jitter), skips beats, and drops into double and triple
//             periods when forced: that is the growl in a real growl
//   breath    air let through between and during the pulses, in or out
//   mouths    two separate vocal tracts of different lengths, four resonances each, sliding
//             between vowel shapes that no one mouth could make one after the other
//   wet       bubbles forming and bursting in it: short rising chirps, thick or thin
//   clicks    something hard, tapping in a hollow
//   chest     a sub-octave that follows the lowest set of folds
//   metal     for claws: stick and slip along a steel panel with its own ringing
//
// render(name, variant, rate) is pure: same three numbers, same samples, so every player in a
// co-op game hears the same creature. It runs in a worker (see the last lines); gloo-voice.js
// falls back to calling it directly.
// ═══════════════════════════════════════════════════════════════════════════════
const TAU = Math.PI * 2, clamp = (x, a, b) => x < a ? a : x > b ? b : x;
const dice = s => () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const hash = s => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0; };
/** Curves are [time 0..1, value, time, value, …], eased between points. */
const at = (c, t) => { if (typeof c === 'number') return c; if (t <= c[0]) return c[1]; for (let i = 2; i < c.length; i += 2) if (t <= c[i]) { const k = (t - c[i - 2]) / Math.max(1e-6, c[i] - c[i - 2]), e = k * k * (3 - 2 * k); return c[i - 1] + (c[i + 1] - c[i - 1]) * e; } return c[c.length - 1]; };

// Resonances of a long throat, Hz: a man's would be about a third higher. [f1, f2, f3, f4]
const SHAPE = { closed: [170, 620, 1650, 2500], oh: [330, 610, 1750, 2600], ah: [560, 880, 1850, 2700], eh: [420, 1350, 1950, 2900], ee: [210, 1650, 2300, 3100], uh: [430, 900, 1700, 2500], wide: [760, 1280, 2350, 3400], back: [260, 480, 1500, 2300], thin: [900, 2100, 3100, 4300] };

/**
 * What to do with it. All curves run over the length of the cry.
 * len s · f pitch Hz · amp loudness · folds number of sets · spread how far apart they are tuned · rough 0..1 chaos ·
 * sub 0..1 period doubling · air 0..1 breath against voice · mouth, mouth2 shapes in order · size tract scale · drive ·
 * wet bubbles/s · chest · click {n, rate, f} · metal {…} · back 0/1 played inside out · trem [Hz, depth]
 */
const CRIES = {
  // ── when nothing is happening ──
  breath: r => { const n = 1 + (r() * 2 | 0), hold = .1 + r() * .18; return { len: 1.7 + r() * 1.6, f: 52 + r() * 14, amp: n > 1 ? [0, 0, .14, .8, .34, .25, .34 + hold, .06, .7, 1, 1, 0] : [0, 0, .3, .9, .55, .5, .62, .9, 1, 0], folds: 1, rough: .5, air: .93, mouth: ['back', 'uh', 'oh', 'back'], mouth2: ['closed', 'back'], size: .82, wet: 5 + r() * 9, drive: 1.1, vib: .3 }; },
  inhale: r => ({ len: 1.3 + r() * 1.1, f: [0, 74, .7, 118 + r() * 60, 1, 150], amp: [0, 0, .75, 1, .93, .7, 1, 0], folds: 2, spread: .07, rough: .55, air: .85, mouth: ['back', 'eh', 'ee'], mouth2: ['uh', 'wide'], size: .86, wet: 7, drive: 1.3, back: r() < .5 ? 1 : 0 }),
  throat: r => ({ len: 1.1 + r() * 1.5, f: [0, 42 + r() * 12, .5, 34 + r() * 9, 1, 28], amp: [0, 0, .12, .9, .6, .7, 1, 0], folds: 2, spread: .035, rough: .75, sub: .7, air: .25, mouth: ['closed', 'back', 'closed'], mouth2: ['back', 'uh'], size: .74, wet: 16, chest: .55, drive: 1.9 }),
  clicks: r => ({ len: .7 + r() * 1.2, f: 40, amp: 1, folds: 0, air: .02, mouth: ['closed', 'oh'], mouth2: ['eh', 'back'], size: .8, wet: 2, click: { n: 4 + (r() * 12 | 0), bend: .6 + r() * 1.1, f: 700 + r() * 900 }, drive: 1 }),
  // ── when it is following somebody ──
  whisper: r => ({ len: 1.1 + r() * 1.3, f: 90, amp: [0, 0, .08, .9, .2, .15, .28, 1, .45, .2, .52, .8, .66, .1, .74, .9, 1, 0], folds: 0, air: 1, mouth: r() < .5 ? ['eh', 'ee', 'uh', 'ah', 'oh'] : ['oh', 'ah', 'ee', 'eh', 'back'], mouth2: ['ee', 'uh', 'eh', 'oh'], size: .95, wet: 3, sib: .5, drive: 1 }),
  growl: r => ({ len: 1.5 + r() * 1.7, f: [0, 46 + r() * 14, .4, 58 + r() * 16, 1, 38], amp: [0, 0, .25, .75, .7, 1, 1, 0], folds: 3, spread: .06, rough: .6, sub: .9, air: .3, mouth: ['closed', 'back', 'oh', 'closed'], mouth2: ['uh', 'back'], size: .72, wet: 10, chest: .8, drive: 2.6, trem: [17 + r() * 9, .5] }),
  ragged: r => ({ len: 1.8 + r() * 1.4, f: 61 + r() * 20, amp: [0, 0, .09, 1, .17, .2, .25, .8, .33, .1, .47, 1, .56, .15, .66, .5, .74, .05, .86, .9, 1, 0], folds: 2, spread: .11, rough: .8, sub: .4, air: .82, mouth: ['uh', 'ah', 'eh', 'uh'], mouth2: ['back', 'wide', 'back'], size: .84, wet: 12, drive: 1.5 }),
  mutter: r => ({ len: 1.4 + r() * 1.2, f: [0, 78, .18, 96 + r() * 20, .4, 70, .6, 104 + r() * 20, 1, 58], amp: [0, 0, .07, .8, .16, .1, .24, 1, .36, .2, .44, .8, .55, .05, .63, .9, .78, .3, .86, .6, 1, 0], folds: 2, spread: .19, rough: .35, air: .5, mouth: ['uh', 'oh', 'eh', 'ah', 'back', 'eh', 'uh'], mouth2: ['closed', 'ah', 'ee', 'oh'], size: .88, wet: 5, drive: 1.3 }),
  // ── things it says to be looked for ──
  call: r => ({ len: .8 + r() * .5, f: [0, 128 + r() * 30, .35, 118, .55, 165 + r() * 40, 1, 172], amp: [0, 0, .1, .9, .36, .55, .46, .12, .56, 1, .85, .8, 1, 0], folds: 2, spread: .012, rough: .12, air: .3, mouth: ['eh', 'eh', 'oh', 'oh'], mouth2: ['uh', 'oh'], size: 1.08, wet: 1.5, drive: 1.1 }),
  sob: r => ({ len: 1.3 + r() * 1.1, f: [0, 250 + r() * 70, .3, 212, .6, 236, 1, 150], amp: [0, 0, .06, 1, .15, .1, .22, .8, .32, .08, .4, .75, .5, .06, .6, .6, 1, 0], folds: 2, spread: .03, rough: .3, air: .55, mouth: ['uh', 'ah', 'uh', 'closed'], mouth2: ['closed', 'uh'], size: 1.02, wet: 5, drive: 1.1 }),
  // ── when it means it ──
  roar: r => ({ len: 2 + r() * 1.1, f: [0, 62, .1, 104 + r() * 28, .45, 92 + r() * 14, 1, 44], amp: [0, 0, .05, 1, .55, .95, 1, 0], folds: 4, spread: .09, rough: .7, sub: .85, air: .38, mouth: ['closed', 'ah', 'wide', 'oh', 'closed'], mouth2: ['back', 'uh', 'ah', 'back'], size: .7, wet: 13, chest: 1, drive: 4.2, trem: [23 + r() * 10, .35] }),
  scream: r => ({ len: 1.5 + r() * .9, f: [0, 190, .07, 430 + r() * 160, .4, 520 + r() * 190, .7, 380, 1, 170], amp: [0, 0, .03, 1, .75, .9, 1, 0], folds: 3, spread: .17, rough: .85, sub: .6, air: .4, mouth: ['eh', 'wide', 'thin', 'wide', 'ah'], mouth2: ['ah', 'wide', 'ah'], size: .82, wet: 6, chest: .5, drive: 4.6, trem: [31 + r() * 12, .4] }),
  shriek: r => ({ len: .42 + r() * .4, f: [0, 420, .1, 900 + r() * 420, .5, 1150 + r() * 350, 1, 520], amp: [0, 0, .025, 1, .5, .8, 1, 0], folds: 2, spread: .23, rough: .7, sub: .3, air: .34, mouth: ['wide', 'thin', 'ee'], mouth2: ['wide', 'eh'], size: .92, wet: 3, drive: 3.4 }),
  all: r => ({ len: 2.4 + r() * 1.1, f: [0, 58, .12, 96, .3, 88 + r() * 20, .55, 132 + r() * 40, .8, 120, 1, 40], amp: [0, 0, .06, .8, .3, .85, .5, 1, .85, 1, 1, 0], folds: 5, spread: .31, rough: .8, sub: .75, air: .42, mouth: ['back', 'ah', 'wide', 'thin', 'wide', 'closed'], mouth2: ['wide', 'uh', 'ee', 'ah', 'back'], size: .74, wet: 15, chest: 1, drive: 4.6, trem: [12 + r() * 20, .45], choir: .5 }),
  // ── things that happen to it ──
  notice: r => ({ len: .7 + r() * .5, f: [0, 90, .3, 82, .42, 180 + r() * 90, 1, 210 + r() * 120], amp: [0, 0, .12, .6, .33, .3, .4, 1, .8, .5, 1, 0], folds: 2, spread: .13, rough: .55, sub: .5, air: .6, mouth: ['back', 'uh', 'eh', 'ee'], mouth2: ['closed', 'wide'], size: .86, wet: 9, click: { n: 3 + (r() * 3 | 0), bend: 1.6, f: 900 + r() * 500 }, drive: 2 }),
  surprise: r => ({ len: .34 + r() * .3, f: [0, 260, .25, 620 + r() * 200, 1, 330], amp: [0, 0, .06, 1, .4, .5, 1, 0], folds: 3, spread: .2, rough: .6, air: .55, mouth: ['uh', 'wide', 'eh'], mouth2: ['closed', 'ah'], size: .88, wet: 8, drive: 2.4, back: r() < .4 ? 1 : 0 }),
  pain: r => ({ len: .9 + r() * .8, f: [0, 330, .12, 610 + r() * 160, .3, 300, .45, 470, .7, 210, 1, 120], amp: [0, 0, .04, 1, .26, .5, .38, .95, .62, .4, .72, .6, 1, 0], folds: 3, spread: .26, rough: .95, sub: .5, air: .5, mouth: ['wide', 'thin', 'ah', 'uh', 'back'], mouth2: ['ah', 'eh', 'closed'], size: .85, wet: 18, drive: 3.6 }),
  final: r => ({ len: 4.2 + r() * .8, f: [0, 31, .22, 44, .36, 70, .5, 150 + r() * 40, .62, 330 + r() * 80, .78, 300, .9, 90, 1, 30], amp: [0, 0, .1, .35, .3, .6, .5, 1, .8, 1, .92, .6, 1, 0], folds: 6, spread: .36, rough: .85, sub: .9, air: .45, mouth: ['closed', 'back', 'oh', 'ah', 'wide', 'thin', 'wide', 'back'], mouth2: ['uh', 'closed', 'wide', 'ee', 'ah', 'closed'], size: .66, wet: 18, chest: 1, drive: 5, trem: [9 + r() * 8, .5], choir: .7 }),
  // ── one for each way of killing you, and the last thing you hear ──
  engulf: r => ({ len: 2.6, f: [0, 36, .3, 48, .55, 84 + r() * 20, .7, 66, 1, 24], amp: [0, 0, .2, .7, .55, 1, .75, .9, 1, 0], folds: 4, spread: .12, rough: .8, sub: .9, air: .55, mouth: ['uh', 'ah', 'oh', 'back', 'closed'], mouth2: ['wide', 'oh', 'closed'], size: .6, wet: 46, chest: 1, drive: 3.4 }),
  choke: r => ({ len: 2.2, f: [0, 130, .1, 260 + r() * 60, .4, 340 + r() * 120, .65, 480, 1, 250], amp: [0, 0, .05, .8, .3, .6, .42, 1, .8, 1, 1, 0], folds: 4, spread: .22, rough: .9, sub: .7, air: .4, mouth: ['back', 'eh', 'wide', 'thin', 'wide'], mouth2: ['ah', 'wide', 'eh'], size: .78, wet: 9, chest: .7, drive: 4.8, trem: [27, .45] }),
  slam: r => ({ len: 1.25, f: [0, 80, .12, 190 + r() * 40, .5, 150, 1, 50], amp: [0, 0, .03, 1, .5, 1, 1, 0], folds: 4, spread: .1, rough: .75, sub: .9, air: .3, mouth: ['ah', 'wide', 'ah', 'closed'], mouth2: ['uh', 'ah', 'back'], size: .68, wet: 8, chest: 1, drive: 5.2 }),
  haul: r => ({ len: 2.3, f: [0, 210, .15, 520 + r() * 120, .3, 360, .5, 700 + r() * 120, .75, 420, 1, 140], amp: [0, 0, .04, 1, .22, .6, .4, 1, .7, .8, 1, 0], folds: 3, spread: .28, rough: .9, sub: .4, air: .5, mouth: ['wide', 'thin', 'eh', 'wide', 'ah'], mouth2: ['ee', 'wide', 'uh'], size: .86, wet: 14, chest: .4, drive: 4.2, trem: [14, .5] }),
  rip: r => ({ len: 2, f: [0, 55, .2, 78, .32, 240, .5, 610 + r() * 150, .8, 540, 1, 200], amp: [0, 0, .1, .5, .28, .5, .36, 1, .85, 1, 1, 0], folds: 5, spread: .34, rough: .95, sub: .7, air: .4, mouth: ['closed', 'uh', 'wide', 'thin', 'wide'], mouth2: ['back', 'wide', 'thin'], size: .72, wet: 16, chest: .9, drive: 5.2, choir: .4 }),
  last: r => ({ len: 2.1, f: [0, 120, .25, 88, .6, 46, 1, 22], amp: [0, .9, .06, 1, .25, .35, .6, .5, 1, 0], folds: 3, spread: .5, rough: .5, sub: .6, air: .75, mouth: ['wide', 'oh', 'back', 'closed'], mouth2: ['ee', 'uh', 'closed'], size: .62, wet: 22, chest: .8, drive: 2, back: 1 }),
  // ── what it does to the ship ──
  scratch: r => ({ len: .9 + r() * 1.3, amp: [0, 0, .08, 1, .7, .8, 1, 0], folds: 0, air: 0, mouth: ['closed'], mouth2: ['closed'], size: 1, metal: { claws: 2 + (r() * 3 | 0), speed: 34 + r() * 60, f: 1300 + r() * 1500, grit: .5 }, drive: 1.3 }),
  scrape: r => ({ len: 1.4 + r() * 1.5, amp: [0, 0, .2, .8, .5, .4, .7, 1, 1, 0], folds: 0, air: 0, mouth: ['back'], mouth2: ['closed'], size: .7, metal: { claws: 1, speed: 13 + r() * 14, f: 240 + r() * 330, grit: .9 }, drive: 1.8 }),
  drag: r => ({ len: 1.6 + r() * 1.3, f: 34, amp: [0, 0, .15, .9, .35, .3, .5, 1, .75, .4, .86, .8, 1, 0], folds: 0, air: .8, mouth: ['back', 'closed', 'back'], mouth2: ['closed'], size: .5, wet: 30, drive: 1.3 }),
  knock: r => ({ len: .5 + r() * .7, amp: 1, folds: 0, air: 0, mouth: ['closed'], mouth2: ['closed'], size: .6, knock: { n: 1 + (r() * 3 | 0), gap: .16 + r() * .16, f: 62 + r() * 40 }, drive: 1.6 })
};
export const CRY_NAMES = Object.keys(CRIES);

export function render(name, variant = 0, rate = 22050) {
  const make = CRIES[name]; if (!make) return null; const r = dice(hash(name) ^ Math.imul(variant + 1, 2654435761)), c = make(r), N = Math.max(256, Math.round(c.len * rate)), out = new Float32Array(N), dt = 1 / rate, BLOCK = 48;
  const shapes = (list, t, k) => { const p = clamp(t, 0, .9999) * (list.length - 1), i = p | 0, a = SHAPE[list[i]], b = SHAPE[list[Math.min(list.length - 1, i + 1)]], u = p - i, e = u * u * (3 - 2 * u); return a[k] + (b[k] - a[k]) * e; };
  const folds = []; for (let i = 0; i < (c.folds || 0); i++) folds.push({ ph: r(), tune: i ? 1 + (r() * 2 - 1) * (c.spread || 0) + (c.choir && i > 2 ? (r() < .5 ? .5 : 1) * c.choir : 0) : 1, odd: 0, gain: i ? .55 + r() * .3 : 1, jit: 0, drift: r() * 9, skip: 1, open: .52 + r() * .16 });
  // Two mouths, four resonators each: state for a two-pole band-pass
  const T = []; for (let m = 0; m < 2; m++) for (let k = 0; k < 4; k++) T.push({ m, k, a1: 0, a2: 0, b: 0, y1: 0, y2: 0, w: [1, 1.05, .85, .6][k] * (m ? .66 : 1) });
  const bub = []; let nextBub = c.wet ? -Math.log(1 - r()) / c.wet : 1e9; const clicks = []; if (c.click) { let t = .03 + r() * .1, g = c.len / c.click.n * 1.3; for (let i = 0; i < c.click.n && t < c.len - .04; i++) { clicks.push({ t, f: c.click.f * (.8 + r() * .5), g: .5 + r() * .5 }); g *= Math.pow(c.click.bend, .35) * (.8 + r() * .45); t += Math.max(.028, g); } }
  const rings = []; let ci = 0, slip = 0, slipHold = 0, lp = 0, lp2 = 0, hp = 0, hpx = 0, dc = 0, dcx = 0, sub = 0, envA = 0, f0 = 60, trem = 1, mAmp = 0, prevVoice = 0, s1 = 0, s2 = 0, n1 = 0, n2 = 0, knockI = 0;
  const modes = c.metal ? [1, 1.58, 2.41, 3.19, 4.46].map((q, i) => ({ f: c.metal.f * q * (.97 + r() * .06), y1: 0, y2: 0, g: 1 / (1 + i * .55) })) : []; for (const m of modes) { const R = Math.exp(-Math.PI * (18 + m.f * .012) * dt); m.a1 = 2 * R * Math.cos(TAU * m.f * dt); m.a2 = -R * R; m.b = 1 - R; }
  const rough = c.rough || 0, period = c.sub || 0, air = c.air ?? .3, size = c.size || 1, drive = c.drive || 1, chest = c.chest || 0;
  for (let i = 0; i < N; i++) {
    const t = i / N, s = i * dt;
    if (i % BLOCK === 0) {
      envA = at(c.amp ?? 1, t); f0 = at(c.f ?? 60, t) * (1 + .012 * Math.sin(s * 31 + variant)); trem = c.trem ? 1 - c.trem[1] * (.5 + .5 * Math.sin(TAU * c.trem[0] * s + Math.sin(s * 5) * 2)) : 1;
      const open = .8 + .35 * envA;                                                      // louder is wider
      for (const q of T) { const f = clamp(shapes(q.m ? c.mouth2 : c.mouth, t, q.k) * size * (q.m ? .83 : 1) * (q.k ? 1 : open), 60, rate * .46), bw = (55 + f * .055) * (1 + air * .6), R = Math.exp(-Math.PI * bw * dt); /* two poles, and zeros at the bottom and the top */ q.a1 = 2 * R * Math.cos(TAU * f * dt); q.a2 = -R * R; q.b = (1 - R) * 1.6; }
      for (const f of folds) { f.drift += (r() - .5) * .5; f.jit = (r() * 2 - 1) * (.012 + rough * .07) + Math.sin(f.drift + s * 3) * rough * .02; }
    }
    // folds
    let voice = 0, gate = 0;
    for (const f of folds) {
      f.ph += f0 * f.tune * (1 + f.jit) * dt;
      if (f.ph >= 1) { f.ph -= 1; f.odd = (f.odd + 1) % (rough > .72 ? 3 : 2); f.skip = r() < rough * .16 ? .12 : 1 - r() * rough * .35; if (f.odd) f.skip *= 1 - period * .72; }
      const p = f.ph, o = f.open; let g; if (p < o) { const u = p / o; g = u * u * (3 - 2 * u); } else { const u = (p - o) / (1 - o) * 4; g = u < 1 ? (1 - u) * (1 - u) : 0; } voice += (g - .36) * f.gain * f.skip; gate += g * f.gain;
    }
    if (folds.length) { voice /= 1 + (folds.length - 1) * .45; gate /= folds.length; }
    const edge = voice - prevVoice * .93; prevVoice = voice;                              // lips and mouth radiate the change, not the pressure
    // breath
    const w = r() * 2 - 1; n1 += (w - n1) * .55; n2 += (n1 - n2) * .5; const puff = (w * (c.sib || .18) + (n1 - n2 * .6)) * (folds.length ? .25 + gate * 1.1 : .8);
    let src = (edge * 3.4 * (1 - air * .72) + puff * air * .8) * envA;
    // clicks go through the same mouth
    if (ci < clicks.length && s >= clicks[ci].t) { const k = clicks[ci++]; rings.push({ t: 0, f: k.f, g: k.g * 1.4, d: 95 }); src += k.g * 3.2; }
    const dx = src - s2; s2 = s1; s1 = src; let y = 0; for (const q of T) { const v = dx * q.b + q.a1 * q.y1 + q.a2 * q.y2; q.y2 = q.y1; q.y1 = v; y += (q.k & 1 ? -v : v) * q.w; }
    y = y * 3.8 + dx * .1;
    // wet
    if (s >= nextBub) { nextBub = s - Math.log(1 - r()) / Math.max(.5, c.wet * (.35 + envA)); const big = r(); bub.push({ t: 0, f: 190 + (1 - big) * 900, up: 1.4 + r() * 2.2, g: (.05 + big * .13) * (.35 + envA), d: 26 + (1 - big) * 70 }); if (bub.length > 7) bub.shift(); }
    for (let k = bub.length - 1; k >= 0; k--) { const b = bub[k]; b.t += dt; const e = Math.exp(-b.t * b.d); if (e < .02) { bub.splice(k, 1); continue; } y += Math.sin(TAU * b.f * (b.t + b.up * b.t * b.t * 6)) * e * b.g * Math.min(1, b.t * 900); }
    for (let k = rings.length - 1; k >= 0; k--) { const b = rings[k]; b.t += dt; const e = Math.exp(-b.t * b.d); if (e < .01) { rings.splice(k, 1); continue; } y += (Math.sin(TAU * b.f * b.t) + .5 * Math.sin(TAU * b.f * 2.76 * b.t)) * e * b.g * .3; }
    // claws on steel: held, then let go, over and over, faster than you can count
    if (c.metal) { slip -= dt * c.metal.speed * (.6 + envA * .8); if (slip <= 0) { slip = .35 + r() * 1.3; slipHold = (r() * 2 - 1) * (.6 + c.metal.grit); } slipHold *= .985; mAmp = (slipHold + w * .16 * c.metal.grit) * envA; let ring = 0; for (const m of modes) { const v = mAmp * m.b + m.a1 * m.y1 + m.a2 * m.y2; m.y2 = m.y1; m.y1 = v; ring += v * m.g; } y += ring * 7 + mAmp * .07; }
    if (c.knock && knockI < c.knock.n && s >= .01 + knockI * c.knock.gap * (1 + knockI * .15)) { const g = 1 - knockI * .22; knockI++; rings.push({ t: 0, f: c.knock.f, g: 3.4 * g, d: 13 }, { t: 0, f: c.knock.f * 4.3, g: 1.1 * g, d: 34 }, { t: 0, f: c.knock.f * 11.7, g: .5 * g, d: 60 }); }
    if (chest && folds.length) { sub += (folds[0].ph < .5 ? 1 : -1) * .5 * dt * TAU * f0 * .5; sub *= 1 - dt * 40; y += Math.sin(TAU * (folds[0].ph + folds[0].odd) * .5) * chest * envA * .1; }
    y *= trem;
    // the room it has to get out of: soft clipping, uneven, then take the top and the very bottom off
    y = Math.tanh(y * drive + .12 * drive * .2) ; lp += (y - lp) * .86; lp2 += (lp - lp2) * .9; dc = lp2 - dcx + .988 * dc; dcx = lp2; out[i] = dc;
  }
  if (c.back) out.reverse();
  // no clicks at the ends, and all of them equally loud: distance and mood decide how loud each one really is
  const fade = Math.min(N >> 2, Math.round(rate * .012)); for (let i = 0; i < fade; i++) { out[i] *= i / fade; out[N - 1 - i] *= i / fade; }
  let pk = 0, sq = 0; for (let i = 0; i < N; i++) { const a = Math.abs(out[i]); if (a > pk) pk = a; sq += a * a; } const rms = Math.sqrt(sq / N), g = Math.min(.95 / (pk || 1), .24 / (rms || 1)); for (let i = 0; i < N; i++) out[i] *= g;
  return out;
}
/** How open its mouth is while that plays: loudness, 60 times a second, 0..1. */
export function envelope(pcm, rate) { const step = Math.round(rate / 60), n = Math.ceil(pcm.length / step), e = new Float32Array(n); let m = 1e-6; for (let i = 0; i < n; i++) { let s = 0; const a = i * step, b = Math.min(pcm.length, a + step * 2); for (let j = a; j < b; j++) s += pcm[j] * pcm[j]; e[i] = Math.sqrt(s / Math.max(1, b - a)); if (e[i] > m) m = e[i]; } for (let i = 0; i < n; i++) e[i] = Math.min(1, e[i] / m * 1.1); return e; }

// Loaded as a worker: take orders, send back samples
if (typeof WorkerGlobalScope !== 'undefined' && typeof self !== 'undefined' && self instanceof WorkerGlobalScope) {
  self.onmessage = e => { const { name, variant, rate } = e.data; const pcm = render(name, variant, rate), env = pcm ? envelope(pcm, rate) : null; self.postMessage({ name, variant, pcm, env }, pcm ? [pcm.buffer, env.buffer] : []); };
}
