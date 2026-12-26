// ═══════════════════════════════════════════════════════════════════════════════
// What it sounds like from inside.
//
// Loud is mostly a matter of what came just before. So the first thing this does is take
// everything else away: the engine, the sea, the room. Then nothing, for a moment; then all of it.
//
//   vox     its voice, in layers (gloo-voice.js has the cries themselves): the cry, the same
//           cry an octave down in its chest, and another throat a little late and a little sharp
//   body    weight, bone, meat and deck, made new each time something lands. Whenever something
//           does, the voice ducks under it for a twentieth of a second: that is what makes it hit
//   bus     both of them, with grit and a long steel room, held under a soft ceiling so that
//           however much happens at once it can't clip. Its own volume, in the settings
//
// Everything is synthesised. Nothing here is a recording, and there is never more than a dozen
// pieces of it at a time (half that on a phone).
// ═══════════════════════════════════════════════════════════════════════════════
const rnd = (a, b) => a + Math.random() * (b - a);

/** Everything it is made of runs through ctx, so the checks can run it through one that isn't real. */
export class KillSound {
  constructor(g) { this.g = g; this.n = 0; this.gate = null; this.level = 1; }
  get audio() { return this.g?.audio; }
  get lite() { return !!this.g?.voice?.lite; }
  /** vol: 0..1, from the settings. */
  volume(vol) { this.level = vol; if (this.out) this.out.gain.setTargetAtTime(vol, this.ctx.currentTime, .04); }

  build() {
    const a = this.audio, x = a?.ctx; if (!x) return false; if (this.ctx === x) return true; this.ctx = x; const G = v => { const g = x.createGain(); g.gain.value = v; return g; };
    this.vox = G(1); this.duck = G(1); this.body = G(1); this.sum = G(.4); this.out = G(this.level);
    const soft = x.createWaveShaper(), N = 2048, c = new Float32Array(N); for (let i = 0; i < N; i++) { const q = i / (N - 1) * 2 - 1; c[i] = Math.tanh(q * 1.7) * .9; } soft.curve = c; soft.oversample = this.lite ? 'none' : '2x';
    this.vox.connect(this.duck); this.duck.connect(this.sum); this.body.connect(this.sum); this.sum.connect(soft); soft.connect(this.out); this.out.connect(a.lim || a.master || x.destination);
    // Grit: only the middle of it, so that it tears instead of buzzing
    const bp = x.createBiquadFilter(), sh = x.createWaveShaper(), d = new Float32Array(1024), g = this.grit = G(.0); for (let i = 0; i < 1024; i++) { const q = i / 511.5 - 1; d[i] = Math.tanh(q * 9 + .5) * .5; } sh.curve = d; bp.type = 'bandpass'; bp.frequency.value = 1150; bp.Q.value = .6; this.duck.connect(bp); bp.connect(sh); sh.connect(g); g.connect(this.sum);
    // A steel box, longer than any it is really in
    const T = this.lite ? 1.6 : 3.1, L = x.sampleRate * T | 0, ir = x.createBuffer(2, L, x.sampleRate); for (let k = 0; k < 2; k++) { const q = ir.getChannelData(k); let lp = 0; for (let i = 0; i < L; i++) { const t = i / L; lp += ((Math.random() * 2 - 1) - lp) * (.75 - t * .6); q[i] = lp * Math.pow(1 - t, 2.6) * (i < x.sampleRate * .013 ? 0 : 1); } }
    const v = this.verb = x.createConvolver(); v.buffer = ir; this.send = G(.34); this.tail = G(.9); this.duck.connect(this.send); this.body.connect(this.send); this.send.connect(v); v.connect(this.tail); this.tail.connect(this.sum);
    const nl = x.sampleRate | 0; this.noise = x.createBuffer(1, nl, x.sampleRate); const nd = this.noise.getChannelData(0); for (let i = 0; i < nl; i++) nd[i] = Math.random() * 2 - 1; return true;
  }
  /** Room for one more? */
  take(len) { if (!this.build() || this.n >= (this.lite ? 6 : 12)) return false; this.n++; setTimeout(() => { this.n--; }, len * 1000 + 60); return true; }
  env(peak, attack, len, t, to = this.body) { const g = this.ctx.createGain(); g.gain.setValueAtTime(.0001, t); g.gain.linearRampToValueAtTime(peak, t + attack); g.gain.exponentialRampToValueAtTime(.0001, t + len); g.connect(to); return g; }
  osc(type, f0, f1, peak, len, t, slide = len, attack = .002) { const o = this.ctx.createOscillator(); o.type = type; o.frequency.setValueAtTime(f0, t); if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(f1, t + slide); o.connect(this.env(peak, attack, len, t)); o.start(t); o.stop(t + len + .02); return o; }
  hiss(kind, f0, f1, q, peak, len, t, attack = .002, rate = 1) { const s = this.ctx.createBufferSource(), b = this.ctx.createBiquadFilter(); s.buffer = this.noise; s.loop = true; s.playbackRate.value = rate; b.type = kind; b.Q.value = q; b.frequency.setValueAtTime(f0, t); b.frequency.exponentialRampToValueAtTime(f1, t + len); s.connect(b); b.connect(this.env(peak, attack, len, t)); s.start(t, Math.random() * .6); s.stop(t + len + .02); }

  // ─── the rest of the world ────────────────────────────────────────────────────
  /** k: how much of the ship you can still hear. tau: how quickly. */
  world(k, tau = .05) { const a = this.audio; if (!a?.ctx || !a.master) return; const p = a.master.gain, t = a.ctx.currentTime; p.cancelScheduledValues(t); p.setTargetAtTime(.9 * k, t, tau); }
  muffle(f, tau = .05) { const m = this.audio?.muffle; if (m) { const t = this.audio.ctx.currentTime; m.frequency.cancelScheduledValues(t); m.frequency.setTargetAtTime(f, t, tau); } }
  begin() { if (!this.build()) return; const t = this.ctx.currentTime; for (const [p, v] of [[this.vox.gain, 1], [this.duck.gain, 1], [this.body.gain, 1], [this.send.gain, .34], [this.tail.gain, .9], [this.grit.gain, 0]]) { p.cancelScheduledValues(t); p.setValueAtTime(v, t); } this.world(.55, .06); }
  /** Nothing. len: for how long, or until something else happens. */
  hush(len = 0) { this.unease(0); this.world(.015, .03); if (!this.build()) return; const t = this.ctx.currentTime, p = this.vox.gain; p.cancelScheduledValues(t); p.setTargetAtTime(.05, t, .025); this.tail.gain.cancelScheduledValues(t); this.tail.gain.setTargetAtTime(.12, t, .06); if (len) { p.setTargetAtTime(1, t + len, .004); this.tail.gain.setTargetAtTime(.9, t + len, .004); } }
  /** And all of it back at once. */
  open() { if (!this.build()) return; const t = this.ctx.currentTime; for (const [p, v] of [[this.vox.gain, 1], [this.tail.gain, .9]]) { p.cancelScheduledValues(t); p.setTargetAtTime(v, t, .004); } }

  /** Something wrong with the air: two low notes that nearly agree, and a third that doesn't. 0 lets go of it, at once. */
  unease(k, len = 1.5) {
    if (!k) { if (this.dread) { const t = this.ctx.currentTime, d = this.dread; this.dread = null; d.g.gain.cancelScheduledValues(t); d.g.gain.setTargetAtTime(0, t, .018); for (const o of d.o) o.stop(t + .15); } return; }
    if (this.dread || !this.build()) return; const x = this.ctx, t = x.currentTime, g = x.createGain(), lp = x.createBiquadFilter(), base = rnd(36, 43), o = [[base, 'sawtooth', .5], [base * 1.057, 'sawtooth', .45], [base * rnd(2.8, 2.95), 'triangle', .3], ...(this.lite ? [] : [[base * rnd(11.3, 12.6), 'sine', .05]])].map(([f, type, v]) => { const q = x.createOscillator(), a = x.createGain(); q.type = type; q.frequency.setValueAtTime(f, t); q.frequency.linearRampToValueAtTime(f * 1.16, t + len); a.gain.value = v; q.connect(a); a.connect(lp); q.start(t); q.stop(t + len + 4); return q; });
    lp.type = 'lowpass'; lp.frequency.setValueAtTime(130, t); lp.frequency.exponentialRampToValueAtTime(900, t + len); g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(.5 * k, t + len); lp.connect(g); g.connect(this.body); this.dread = { g, o };
  }
  /** Air going the wrong way: it swells into whatever comes next, and stops just before it does. */
  draw(len = .5, k = 1) { if (!this.take(len)) return; const x = this.ctx, t = x.currentTime, s = x.createBufferSource(), b = x.createBiquadFilter(), g = x.createGain(); s.buffer = this.noise; s.loop = true; b.type = 'bandpass'; b.Q.value = 1.3; b.frequency.setValueAtTime(240, t); b.frequency.exponentialRampToValueAtTime(2600, t + len); g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(.5 * k, t + len * .96); g.gain.linearRampToValueAtTime(0, t + len); s.connect(b); b.connect(g); g.connect(this.body); s.start(t); s.stop(t + len + .02); }

  // ─── its voice ────────────────────────────────────────────────────────────────
  /**
   * One cry, out of more than one throat. k: how much it means it, 0..1.5. False if the voice isn't ready yet.
   * The first layer is the one its mouth follows.
   */
  cry(name, take, rate, k = 1, full = true) {
    const V = this.g?.voice; if (!V || !this.build()) return false; const p = this.g.monster?.pos || { x: 0, z: 0 }, say = (v, i, r, a, o) => V.play({ v, i, r, a, x: p.x, z: p.z, f: o?.mouth ? 1 : 0 }, 0, { dry: true, out: o?.to || this.vox }); this.unease(0);
    const t = this.ctx.currentTime; this.grit.gain.cancelScheduledValues(t); this.grit.gain.setTargetAtTime(full ? .22 * Math.min(1.2, k) : .03, t, .02); if (!say(name, take, rate, k, { mouth: true })) return false; if (!full) return true;
    { const p = this.vox.gain; p.cancelScheduledValues(t); p.setTargetAtTime(1, t, .004); p.setTargetAtTime(.5, t + .4, .3); }                          // the first of it is the worst. Held at that it would only be noise
    const low = this.low || (this.low = (() => { const f = this.ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 520; f.connect(this.vox); return f; })()); say(name, take + 1, rate * .52, k * .95, { to: low });
    if (!this.lite) { const other = Math.random() < .5 ? 'shriek' : 'scream'; clearTimeout(this.lateT); this.lateT = setTimeout(() => { if (this.g.jumpscare?.active) say(other, take + 2, rate * rnd(1.04, 1.24), k * .42); }, rnd(35, 120)); } return true;
  }
  /** For when it has nothing rendered to say yet: a throat made of oscillators. */
  howl(k = 1, len = 1.8) { if (!this.take(len)) return; const t = this.ctx.currentTime; [[92, 'sawtooth', .5], [97, 'sawtooth', .4], [388, 'sawtooth', .22], [861, 'square', .1], [1730, 'sawtooth', .07]].forEach(([f, type, v], i) => { const o = this.osc(type, f * .7, f * .42, v * k, len, t, len, .03), l = this.ctx.createOscillator(), a = this.ctx.createGain(); o.frequency.cancelScheduledValues(t); o.frequency.setValueAtTime(f * .7, t); o.frequency.linearRampToValueAtTime(f * 1.25, t + .12); o.frequency.exponentialRampToValueAtTime(f * .42, t + len); l.frequency.value = 23 + i * 6; a.gain.value = f * .1; l.connect(a); a.connect(o.frequency); l.start(t); l.stop(t + len); }); this.hiss('bandpass', 2600, 500, 1.2, .3 * k, len, t, .03); }

  // ─── its hands, and you ───────────────────────────────────────────────────────
  /** Something lands. k: how hard, .3..2. */
  hit(k, { bone = false, wet = false, deck = false } = {}) {
    if (!this.take(.9)) return; const t = this.ctx.currentTime, h = Math.min(1.35, k), d = this.duck.gain; d.cancelScheduledValues(t); d.setValueAtTime(1 - .55 * Math.min(1, k * .7), t); d.setTargetAtTime(1, t + .05, .05);
    this.osc('sine', rnd(88, 104), rnd(26, 31), .95 * h, .34 + .3 * h, t, .28); this.osc('triangle', rnd(170, 230), 48, .55 * h, .1, t, .08, .001); this.hiss('lowpass', rnd(1500, 2400) * h, 140, .8, .75 * h, .13 + .07 * h, t);
    if (bone) this.bone(h, t + .004); if (wet) this.wet(h, t + .012);
    if (deck && !this.lite) { const f = rnd(58, 74); [1, 1.63, 2.72, 4.05].forEach((q, i) => this.osc('sine', f * q, f * q * .995, .2 * h / (1 + i * .6), 1.2 - i * .22, t + .006, 1, .004)); }
  }
  /** Not one crack. Several, very close together, and the first one is the worst. */
  bone(k = 1, t = 0) { if (!t) { if (!this.take(.2)) return; t = this.ctx.currentTime; } const n = k > .6 ? 4 + (Math.random() * 3 | 0) : 2; let at = t; for (let i = 0; i < n; i++) { const g = k * (i ? .3 + Math.random() * .4 : 1); this.hiss('bandpass', rnd(1500, 3600), rnd(700, 1300), 2.6, 1.15 * g, rnd(.014, .045), at, .0008, rnd(.8, 1.5)); if (!i) this.osc('square', rnd(380, 520), 120, .2 * g, .03, at, .03, .0008); at += rnd(.009, .034); } }
  wet(k = 1, t = 0) { if (!t) { if (!this.take(.4)) return; t = this.ctx.currentTime; } let at = t; for (let i = 0; i < 3; i++) { const up = Math.random() < .5, l = rnd(.06, .17); this.hiss('bandpass', up ? 300 : rnd(1000, 1700), up ? rnd(900, 1500) : 260, 4, .6 * k * (1 - i * .22), l, at, .012, rnd(.5, .9)); at += l * rnd(.4, .9); } }
  rush(k = 1) { if (!this.take(.4)) return; const t = this.ctx.currentTime; this.hiss('bandpass', 260, 1500, .9, .55 * k, .34, t, .14); }

  // ─── and then ─────────────────────────────────────────────────────────────────
  /** The end of it: cut off, except for the room it was in. */
  cut() { if (!this.build()) return; this.unease(0); clearTimeout(this.lateT); const t = this.ctx.currentTime; this.vox.gain.cancelScheduledValues(t); this.vox.gain.setTargetAtTime(.0, t, .03); this.grit.gain.cancelScheduledValues(t); this.grit.gain.setTargetAtTime(0, t, .03); this.world(0, .02); const V = this.g?.voice; for (const v of [...(V?.live || [])]) if (v.dry) V.stop(v, .08); }
  heart(k = 1) { if (!this.take(.4)) return; const t = this.ctx.currentTime; this.osc('sine', 62, 34, .5 * k, .16, t, .12, .006); this.osc('sine', 54, 30, .36 * k, .18, t + .2, .14, .006); }
  /** In your ears, afterwards. Quiet, and it goes. */
  ringing(len = 6, k = 1) { if (!this.take(1)) return; const t = this.ctx.currentTime, o = this.ctx.createOscillator(), g = this.ctx.createGain(); o.frequency.setValueAtTime(3150, t); o.frequency.linearRampToValueAtTime(3080, t + len); g.gain.setValueAtTime(.0001, t); g.gain.linearRampToValueAtTime(.012 * k, t + .4); g.gain.exponentialRampToValueAtTime(.0001, t + len); o.connect(g); g.connect(this.out); o.start(t); o.stop(t + len + .1); }
  /** Something heard from under something: its own noises, once you are past minding. */
  under(name, k = 1, rate = .8) { const V = this.g?.voice; if (!V || !this.build()) return; const f = this.deep || (this.deep = (() => { const b = this.ctx.createBiquadFilter(); b.type = 'lowpass'; b.frequency.value = 460; b.connect(this.out); return b; })()); V.play({ v: name, i: Math.random() * 4 | 0, r: rate * rnd(.92, 1.06), a: k, x: 0, z: 0 }, 0, { dry: true, out: f }); }
  /** The top comes back on everything, a bit at a time. */
  clear(len = 6) { const m = this.audio?.muffle; if (!m) return; const t = this.audio.ctx.currentTime; m.frequency.cancelScheduledValues(t); m.frequency.setValueAtTime(340, t); m.frequency.exponentialRampToValueAtTime(20000, t + len); }
  stop() { this.unease(0); clearTimeout(this.lateT); }
}
