// ═══════════════════════════════════════════════════════════════════════════════
// Its voice.
//
//   Repertoire   decides what it would say: by what it is doing, how it feels and what it is
//                like today. Runs on the host; the choice (which cry, which take, what pitch)
//                goes out with the creature's other sounds, so everybody hears the same one.
//   Voice        plays it on this machine: where it comes from, what is in the way, how big
//                the room is, how many of them at once. The cries come from gloo-larynx.js,
//                or from recordings if there are any (see RECORDINGS).
// ═══════════════════════════════════════════════════════════════════════════════
import { render, envelope, CRY_NAMES } from './gloo-larynx.js';

/**
 * Real recordings, if somebody makes some. None ship with the game: everything you hear is
 * synthesised. To use one, put the file in the project and list it under the cry it replaces:
 *     roar: ['audio/roar-1.ogg', 'audio/roar-2.ogg']
 * Names are those in gloo-larynx.js. Anything not listed, or that fails to load, stays synthetic.
 */
export const RECORDINGS = {};

// What each cry is for. p: who gives way when too many sound at once. cool: seconds before the same kind may be heard again.
export const KIND = {
  breath: { set: 'idle', p: 1, gain: .75, near: 15, cool: 2 }, inhale: { set: 'idle', p: 1, gain: .7, near: 15, cool: 5 }, throat: { set: 'idle', p: 2, gain: .85, near: 20, cool: 4 }, clicks: { set: 'idle', p: 2, gain: .9, near: 22, cool: 5 },
  whisper: { set: 'stalk', p: 2, gain: .75, near: 24, cool: 6 }, growl: { set: 'stalk', p: 3, gain: 1, near: 28, cool: 5 }, ragged: { set: 'stalk', p: 2, gain: .85, near: 20, cool: 4 }, mutter: { set: 'stalk', p: 2, gain: .85, near: 26, cool: 8 },
  call: { set: 'lure', p: 3, gain: 1, near: 40, cool: 3 }, sob: { set: 'lure', p: 3, gain: 1, near: 32, cool: 1.5 },
  roar: { set: 'fierce', p: 6, gain: 2, near: 70, cool: 4 }, scream: { set: 'fierce', p: 6, gain: 1.8, near: 70, cool: 4 }, shriek: { set: 'fierce', p: 5, gain: 1.7, near: 60, cool: 2 }, all: { set: 'fierce', p: 7, gain: 2.1, near: 80, cool: 8 },
  notice: { set: 'react', p: 4, gain: 1.2, near: 34, cool: 5 }, surprise: { set: 'react', p: 5, gain: 1.5, near: 40, cool: 2 }, pain: { set: 'react', p: 5, gain: 1.7, near: 50, cool: 2 }, final: { set: 'react', p: 8, gain: 2.3, near: 140, cool: 30 },
  engulf: { set: 'kill', p: 9, gain: 1.9, near: 40, cool: 0 }, choke: { set: 'kill', p: 9, gain: 1.8, near: 40, cool: 0 }, slam: { set: 'kill', p: 9, gain: 2, near: 40, cool: 0 }, haul: { set: 'kill', p: 9, gain: 1.8, near: 40, cool: 0 }, rip: { set: 'kill', p: 9, gain: 1.9, near: 40, cool: 0 }, last: { set: 'kill', p: 9, gain: 1.6, near: 40, cool: 0 },
  // Laid over those (p 8: they give way to the main cry, never the other way round), then what its body does, then what is left when it has finished
  gasp: { set: 'kill', p: 8, gain: 1.3, near: 30, cool: 0 }, shrill: { set: 'kill', p: 8, gain: 1.35, near: 60, cool: 0 }, guttural: { set: 'kill', p: 8, gain: 1.7, near: 50, cool: 0 }, snarl: { set: 'kill', p: 8, gain: 1.4, near: 34, cool: 0 }, climax: { set: 'kill', p: 9, gain: 2, near: 60, cool: 0 },
  gag: { set: 'kill', p: 8, gain: 1.2, near: 26, cool: 0 }, wail: { set: 'kill', p: 8, gain: 1.35, near: 40, cool: 0 }, gurgle: { set: 'kill', p: 8, gain: 1.05, near: 20, cool: 0 },                                  // those three are you
  boom: { set: 'kill', p: 8, gain: 1.8, near: 44, cool: 0 }, crunch: { set: 'kill', p: 8, gain: 1.5, near: 30, cool: 0 }, tear: { set: 'kill', p: 7, gain: 1.3, near: 26, cool: 0 }, rush: { set: 'kill', p: 6, gain: 1, near: 20, cool: 0 },
  feed: { set: 'after', p: 7, gain: 1.1, near: 26, cool: 6 }, linger: { set: 'after', p: 7, gain: 1.2, near: 60, cool: 9 },
  scratch: { set: 'ship', p: 2, gain: .95, near: 36, cool: 4 }, scrape: { set: 'ship', p: 2, gain: 1.1, near: 44, cool: 5 }, drag: { set: 'ship', p: 2, gain: 1, near: 30, cool: 4 }, knock: { set: 'ship', p: 2, gain: 1.3, near: 44, cool: 3 }
};
export const TAKES = 4;                                                                   // different performances of each cry
const rnd = (a, b) => a + Math.random() * (b - a), clamp = (x, a, b) => Math.max(a, Math.min(b, x));

export class Repertoire {
  constructor() { this.bags = {}; this.heard = {}; this.next = 4; this.t = 0; this.lastName = ''; this.finale = false; }
  tick(dt) { this.t += dt; }
  /** The next take of a cry: every one of them once, in a new order each time round, never the same twice running. */
  take(name) { let b = this.bags[name]; if (!b || !b.left.length) { const last = b?.last ?? -1; b = this.bags[name] = { left: Array.from({ length: TAKES }, (_, i) => i).sort(() => Math.random() - .5), last }; if (b.left[0] === last && b.left.length > 1) b.left.push(b.left.shift()); } b.last = b.left.shift(); return b.last; }
  ready(name) { return this.t - (this.heard[name] ?? -99) >= (KIND[name]?.cool ?? 0); }
  /** Pitch, loudness and which take, coloured by the moment. m: { malice, fear, fondness, frust, self } */
  perform(name, m, amount = 1) {
    this.heard[name] = this.t; this.lastName = name; const S = m?.self || {}, bent = 1 - (m?.malice ?? .5) * .1 + (m?.fear ?? .25) * .13 - (S.aggressor || 0) * .1 + (S.mimic || 0) * .07 + (S.unstable || 0) * rnd(-.32, .32);
    const hush = 1 - (S.observer || 0) * .3 - (S.stalker || 0) * .22 + (S.aggressor || 0) * .3;
    return { v: name, i: this.take(name), r: +clamp(bent * rnd(.93, 1.07), .68, 1.4).toFixed(3), a: +clamp(amount * hush * rnd(.88, 1.1), .15, 1.6).toFixed(2), w: (S.unstable || 0) > .28 && Math.random() < .5 ? +rnd(-.3, .3).toFixed(2) : 0 };
  }
  pick(w) { let s = 0; for (const k in w) { if (!this.ready(k)) w[k] = 0; if (k === this.lastName) w[k] *= .3; s += Math.max(0, w[k]); } if (s <= 0) return null; let r = Math.random() * s; for (const k in w) if (w[k] > 0 && (r -= w[k]) <= 0) return k; return null; }

  /** Left to itself. c: { mode, tac, d, moving, silent, hidden, melt, ceil, human, wall, dark, act }. Returns a name, or null for silence. */
  idle(dt, c, m) {
    if ((this.next -= dt) > 0 || c.hidden) return null; const S = m.self, near = c.d < 14;
    if (c.silent) { this.next = rnd(4, 9); return near && c.d < 7 && Math.random() < .2 + S.unstable * .4 ? (this.ready('inhale') ? 'inhale' : null) : null; }          // trying not to be heard, mostly
    this.next = rnd(5, 15) * (near ? .75 : 1.25) * (1.3 - m.volatile * .5) * (c.mode === 'STALK' || c.tac === 'tail' ? .85 : 1) * (c.mode === 'CHASE' ? .35 : 1);
    if (Math.random() < .16 + S.observer * .3 + S.deceiver * .15) return null;              // it was going to, and didn't
    if (c.human > .5) return this.pick({ mutter: 1, call: .3 }); if (c.melt > .5) return this.pick({ throat: .8, breath: .4 }); if (c.tac === 'weep') return this.pick({ sob: 1 });
    if (c.mode === 'CHASE') return this.pick({ ragged: 1, growl: .8, shriek: .3 + S.unstable + m.malice * .3, clicks: .3 });
    if (c.wall > .4) return this.pick({ scratch: 1, scrape: .4, clicks: .5 }); if (c.ceil > .5) return this.pick({ clicks: .6, inhale: .5, scratch: .4 });
    const hunting = c.mode === 'STALK' || c.mode === 'AMBUSH' || c.tac;
    const w = hunting ? { ragged: .7 + S.stalker, whisper: .5 + S.mimic * 1.4 + S.deceiver, growl: .25 + m.malice * .9 + S.aggressor * 1.5, mutter: .25 + S.unstable * 1.6 + S.mimic, clicks: .4 + S.opportunist, breath: .5 + S.observer, inhale: .3 + S.observer * .6 }
      : { breath: 1, throat: .8, clicks: .5 + S.opportunist * .5, inhale: .4, mutter: .15 + S.unstable, growl: m.malice * .25 };
    if (!near) { w.scratch = .5 + m.curiosity * .3; w.scrape = .35; w.drag = c.moving ? .7 : .1; w.knock = .3 + S.mimic * .5; } return this.pick(w);
  }
  /** It is coming, or it wants you to think so. */
  attack(c, m) { const S = m.self; if (c.act >= 5 && !this.finale) { this.finale = true; return 'final'; } if (c.fury) return Math.random() < .7 ? 'all' : 'roar'; return this.pick({ roar: .7 + S.aggressor * 1.6 + m.malice * .5, scream: .6 + m.frust * .8 + m.malice * .3, shriek: .4 + m.fear + S.unstable, all: .12 + S.unstable * .8 + (c.act >= 4 ? .3 : 0), growl: S.stalker * .9 + S.deceiver * .3 }) || 'shriek'; }
}

/* ═════════════════════════════════════ PLAYING IT ═════════════════════════════════════ */
export class Voice {
  constructor(g) { this.g = g; this.bank = new Map(); this.live = []; this.heard = {}; this.lite = false; this.level = 0; this.worker = null; this.queue = []; this.D = null; this.stats = { played: 0, dropped: 0, stolen: 0 }; }
  get ctx() { return this.g.audio?.ctx; }
  get max() { return (this.lite ? 3 : 6) + (this.crowd ? this.lite ? 2 : 3 : 0); }                                                    // crowd: it has somebody, and is allowed more throats

  /** Once there is an audio context. Renders off the main thread, a few at a time, the most needed first. */
  start() {
    if (this.started || !this.ctx) return; this.started = true; this.lite = !!this.g.player?.isMobileDevice || !!this.g.performanceMode; this.rate = this.lite ? 16000 : 22050; this.takes = this.lite ? 2 : TAKES;
    const first = ['breath', 'roar', 'notice', 'whisper', 'growl', 'scream', 'choke', 'engulf', 'slam', 'haul', 'rip', 'shrill', 'guttural', 'boom', 'climax', 'crunch', 'gasp', 'last', 'rush', 'tear', 'snarl', 'linger', 'feed']; const names = [...first, ...CRY_NAMES.filter(n => !first.includes(n))];
    for (let i = 0; i < this.takes; i++) for (const n of names) if (!RECORDINGS[n]) this.queue.push([n, i]);
    for (const n in RECORDINGS) this.fetch(n);
    try { this.worker = new Worker(new URL('./gloo-larynx.js', import.meta.url), { type: 'module' }); this.worker.onmessage = e => { this.store(e.data); this.order(); }; this.worker.onerror = () => { this.worker?.terminate(); this.worker = null; this.slow(); }; this.order(); } catch { this.worker = null; this.slow(); }
  }
  order() { const q = this.queue.shift(); if (!q) { this.worker?.terminate(); this.worker = null; return; } this.worker.postMessage({ name: q[0], variant: q[1], rate: this.rate }); this.pending = q; }
  /** No workers here: one at a time, in the gaps. */
  slow() { if (this.pending) { this.queue.unshift(this.pending); this.pending = null; } const step = () => { const q = this.queue.shift(); if (!q) return; const pcm = render(q[0], q[1], this.rate); this.store({ name: q[0], variant: q[1], pcm, env: envelope(pcm, this.rate) }); setTimeout(step, 120); }; setTimeout(step, 400); }
  store({ name, variant, pcm, env }) { this.pending = null; if (!pcm || !this.ctx) return; const b = this.ctx.createBuffer(1, pcm.length, this.rate); b.copyToChannel(pcm, 0); let a = this.bank.get(name); if (!a) this.bank.set(name, a = []); a[variant] = { b, env }; }
  async fetch(name) {
    for (const [i, url] of RECORDINGS[name].entries()) try { const b = await this.ctx.decodeAudioData(await (await fetch(new URL(url, import.meta.url))).arrayBuffer()); let a = this.bank.get(name); if (!a) this.bank.set(name, a = []); a[i] = { b, env: envelope(b.getChannelData(0), b.sampleRate) }; } catch { if (!this.bank.has(name)) { this.queue.push([name, 0]); if (!this.worker) this.slow(); } }
  }
  clip(name, i) { const a = this.bank.get(name)?.filter(Boolean); return a?.length ? a[i % a.length] : null; }

  /**
   * Where does that seem to come from? In a straight line if there is one. Round a corner, sound
   * arrives from the corner: the last point of the way there that can be seen from here.
   */
  hearFrom(x, z, out) {
    const w = this.g.world, c = this.g.camera.position, C = w.CFG.CELL, n = w.n, d = Math.hypot(x - c.x, z - c.z); out.x = x; out.z = z; out.d = d; out.bends = 0;
    if (d < 2 || w.los(c.x, c.z, x, z)) return out;
    const A = Math.round(c.x / C) * n + Math.round(c.z / C), B = Math.round(x / C) * n + Math.round(z / C), fg = w.flatGrid, ways = [n, -n, 1, -1]; if (!this.P || this.P.length !== n * n) { this.P = new Int16Array(n * n); this.Q = new Int16Array(n * n); } const P = this.P, Q = this.Q; P.fill(-1);
    let h = 0, t = 0, ok = false; Q[t++] = B; P[B] = B; while (h < t) { const k = Q[h++]; if (k === A) { ok = true; break; } for (let i = 0; i < 4; i++) { const q = k + ways[i]; if (q >= 0 && q < n * n && P[q] < 0 && fg[q] === 0 && w.goes(k, q, i)) { P[q] = k; Q[t++] = q; } } }
    if (!ok) { out.bends = 3; out.d = d * 1.6; return out; }                                  // through the plating
    let k = A, steps = 0, seen = A, dir = 0, open = true; while (k !== B && steps < 200) { const q = P[k], s = q - k; if (dir && s !== dir) out.bends++; dir = s; k = q; steps++; if (open) { if (w.los(c.x, c.z, (k / n | 0) * C, (k % n) * C)) seen = k; else open = false; } }
    if (seen !== A) { out.x = (seen / n | 0) * C; out.z = (seen % n) * C; } out.d = Math.max(d, steps * C); return out;
  }
  /**
   * s: { v, i, r, a, w, x, z, follow } as made by Repertoire.perform(). o.dry: straight into your ear.
   * o.side: { x, z } to lean towards while it plays, for something dry. o.after: seconds to wait. o.soft: come in over that long instead of all at once.
   * True if this took care of the sound, played or deliberately not; false if there is nothing to play it with yet.
   */
  play(s, dist, o = {}) {
    const x = this.ctx, a = this.g.audio, K = KIND[s.v]; if (!K) return false; if (!x) return true; this.start(); if (a.powerOut === undefined && !a.master) return false;
    const clip = this.clip(s.v, s.i || 0); if (!clip) return false; const now = x.currentTime;
    if (now - (this.heard[s.v] ?? -99) < Math.min(.6, K.cool * .3) && K.set !== 'kill') { this.stats.dropped++; return true; }
    const at = this.hearFrom(s.x, s.z, {}); if (!o.dry && at.d > K.near) { this.stats.dropped++; return true; }
    this.live = this.live.filter(v => v.end > now); if (this.live.length >= this.max) { let low = null; for (const v of this.live) if (!low || v.p < low.p || v.p === low.p && v.gain < low.gain) low = v; if (low.p > K.p) { this.stats.dropped++; return true; } this.stop(low, .06); this.stats.stolen++; }
    this.heard[s.v] = now; const start = now + (o.after || 0);
    const src = x.createBufferSource(), lp = x.createBiquadFilter(), g = x.createGain(), rate = clamp((s.r || 1) * (o.rate || 1), .5, 1.8), len = clip.b.duration / rate; src.buffer = clip.b; src.playbackRate.setValueAtTime(rate, start); if (s.w) src.playbackRate.linearRampToValueAtTime(clamp(rate * (1 + s.w), .45, 2), start + len * .8);
    lp.type = 'lowpass'; src.connect(lp); lp.connect(g); let pan = null;
    const v = { src, lp, g, pan: null, p: K.p, kind: s.v, set: K.set, gain: 0, at: start, end: start + len + .05, env: clip.env, rate, base: K.gain * (s.a ?? 1) * (o.gain ?? 1), x: s.x, z: s.z, follow: !!o.follow || !!s.f, dry: !!o.dry, next: 0 };
    if (o.dry && o.side && x.createStereoPanner) { pan = v.pan = x.createStereoPanner(); v.side = o.side; g.connect(pan); }
    if (!o.dry) { if (this.lite || !x.createPanner) { pan = x.createStereoPanner(); v.stereo = true; } else { pan = x.createPanner(); pan.panningModel = 'HRTF'; pan.distanceModel = 'linear'; pan.rolloffFactor = 0; } v.pan = pan; g.connect(pan); } let last = pan || g; if (o.soft) { const q = x.createGain(); q.gain.setValueAtTime(0, start); q.gain.linearRampToValueAtTime(1, start + o.soft); last.connect(q); last = v.soft = q; } last.connect(o.dry && K.set !== 'idle' && a.fright || a.master);
    if (!a.powerOut && a.verb) { v.wet = x.createGain(); last.connect(v.wet); v.wet.connect(a.verb); }
    this.place(v, at, now, true); src.start(start); src.stop(v.end); src.onended = () => { for (const q of [src, lp, g, pan, v.soft, v.wet]) try { q?.disconnect(); } catch { /* already */ } }; this.live.push(v); this.stats.played++; return true;
  }
  place(v, at, now, first) {
    const set = (p, val, tau) => first ? p.setValueAtTime(val, now) : p.setTargetAtTime(val, now, tau), c = this.g.camera, d = at.d, room = clamp(this.g.audio.roomAmt ?? .3, .1, .6);
    if (v.dry) { v.lp.frequency.value = 16000; set(v.g.gain, v.base * .55, .05); v.gain = v.base; if (v.wet) v.wet.gain.value = v.p < 9 ? .3 : .22; if (v.side) set(v.pan.pan, this.lean(v.side), .03); return; }
    v.gain = v.base * .8 / (1 + Math.pow(d / 7, 1.6)) * Math.pow(.72, at.bends); set(v.g.gain, v.gain, .12);
    set(v.lp.frequency, clamp(15000 / (1 + d * .11) * Math.pow(.42, at.bends), 320, 15000), .12);                                                   // distance takes the top off, and so does every corner
    if (v.wet) set(v.wet.gain, clamp(room * (.5 + d * .05) + at.bends * .16, .1, 1.5), .15);                                                         // and leaves mostly room
    const e = c.matrixWorld.elements, dx = at.x - c.position.x, dz = at.z - c.position.z, l = Math.hypot(dx, dz) || 1, rx = (dx * e[0] + dz * e[2]) / l, fz = (dx * e[8] + dz * e[10]) / l;
    if (v.stereo) { set(v.pan.pan, clamp(rx * .92, -1, 1), .05); if (fz > .3) set(v.lp.frequency, clamp(9000 / (1 + d * .14) * Math.pow(.42, at.bends), 300, 9000), .1); return; }
    const up = v.follow ? .35 : 0; if (v.pan.positionX) { set(v.pan.positionX, rx * 2, .05); set(v.pan.positionY, up, .05); set(v.pan.positionZ, fz * 2, .05); } else v.pan.setPosition(rx * 2, up, fz * 2);                                                // in your own frame, so the listener never has to move
  }
  /** Which ear it is nearer to, -1..1. Never wholly one: it is far too close for that. */
  lean(q) { const c = this.g.camera, e = c.matrixWorld.elements, dx = q.x - c.position.x, dy = (q.y ?? c.position.y) - c.position.y, dz = q.z - c.position.z; return clamp((dx * e[0] + dy * e[1] + dz * e[2]) / Math.max(.35, Math.hypot(dx, dy, dz)) * .85, -.8, .8); }
  stop(v, fade = .08) { const t = this.ctx.currentTime; v.end = t; try { v.g.gain.cancelScheduledValues(t); v.g.gain.setTargetAtTime(0, t, fade / 3); v.src.stop(t + fade * 2); } catch { /* finished */ } }
  hush(fade = .3) { if (this.ctx) for (const v of this.live) if (v.set !== 'kill' && v.set !== 'after') this.stop(v, fade); }
  /** Every frame: turns with your head, follows it about, and opens its mouth. */
  update() {
    const x = this.ctx, m = this.g.monster; let jaw = 0; if (!x) return; if (!this.started) this.start(); const now = x.currentTime;
    for (let i = this.live.length - 1; i >= 0; i--) {
      const v = this.live[i]; if (v.end <= now) { this.live.splice(i, 1); continue; }
      if (v.follow) { v.x = m.pos.x; v.z = m.pos.z; const e = v.env, k = (now - v.at) * v.rate * 60 | 0; if (e && k >= 0 && k < e.length) jaw = Math.max(jaw, e[k] * Math.min(1, v.base)); }
      if (v.side) v.pan.pan.setTargetAtTime(this.lean(v.side), now, .03);
      if (!v.dry && now >= v.next) { v.next = now + .07; if (!v.where || now >= (v.look || 0)) { v.look = now + .3; v.where = this.hearFrom(v.x, v.z, v.where || {}); } this.place(v, v.where, now); }
    }
    this.level += (jaw - this.level) * (jaw > this.level ? .6 : .25); if (m.rig) m.rig.saying = this.level;
  }
}
