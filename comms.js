// ═══════════════════════════════════════════════════════════════════════════════
// Everything aboard that talks: the office's radio, the tannoy, the tapes, the telephones, the
// alarms and the small machines that print things out.
//
// One rule: only one of them has the floor. The radio and the tannoy wait their turn; a tape or
// a telephone, which you chose to listen to, is let finish. Every word is on the screen as well,
// labelled with what it came out of. The browser's own voice can't be put through a filter, so
// the equipment is built round it: the squelch opens, the carrier hisses under the words, and it
// closes again. With no voice installed, or voices off, you get the murmur of one through the same
// loudspeaker, and read the words.
// ═══════════════════════════════════════════════════════════════════════════════
const rnd = (a, b) => a + Math.random() * (b - a), clamp = (x, a, b) => Math.max(a, Math.min(b, x));

/** lo, hi: what the loudspeaker lets through. hiss: the noise it makes doing so. echo: how much of the corridor you hear. */
const SETS = {
  radio: { lo: 480, hi: 2500, hiss: .05, echo: 0, rate: 1.02, pitch: .92, f0: 118 },
  pa: { lo: 320, hi: 3000, hiss: .012, echo: .9, rate: .92, pitch: 1.05, f0: 190 },
  tape: { lo: 220, hi: 4200, hiss: .03, echo: .05, rate: 1, pitch: 1, f0: 150 },
  phone: { lo: 380, hi: 3100, hiss: .022, echo: 0, rate: 1, pitch: 1, f0: 165 }
};
/** Long enough to read twice, slowly. */
export const readFor = text => clamp(2000 + String(text).replace(/<[^>]*>/g, '').split(/\s+/).length * 310, 4800, 17000);
/** Only what is in quotation marks is said by anybody; the rest is stage directions. */
export const spokenPart = text => { const s = String(text).replace(/<i>.*?<\/i>/g, ' ').replace(/<[^>]*>/g, ''), q = s.match(/“[^”]*”/g); return (q ? q.join(' ').replace(/[“”]/g, '') : s).replace(/\s+/g, ' ').trim(); };

export class Comms {
  /** caption(line | null): shows it, or takes it away. */
  constructor(g, settings, caption) { this.g = g; this.set = settings; this.caption = caption; this.queue = []; this.now = null; this.t = 0; this.gap = 0; this.wires = []; }

  // ─── who has the floor ────────────────────────────────────────────────────────
  /** key: a later line with the same key replaces this one if it hasn't been heard yet. */
  say(set, who, text, o = {}) {
    const line = { set, who, text, ms: o.ms || readFor(text), ...o };
    if (o.key) this.queue = this.queue.filter(q => q.key !== o.key);
    if (o.now) { if (this.now) { if (!this.now.now && this.now.left > 2500 && !this.now.cut) this.queue.unshift({ ...this.now, cut: true }); this.close(true); } this.open(line); return; }
    this.queue.push(line); if (this.queue.length > 4) this.queue.splice(0, this.queue.length - 4);
  }
  radio(text, o) { this.say('radio', o?.who || 'RADIO · SKARHAMN', text, { key: 'radio', ...o }); }
  pa(text, o) { this.say('pa', 'M/F HALCYON · TANNOY', text, { said: text, lead: 1.9, ...o }); }
  tape(who, text, o) { this.say('tape', who, text, { now: true, ...o }); }
  phone(text, o) { this.say('phone', 'DECK TELEPHONE', text, { now: true, ...o }); }
  /** Something written down. Nobody reads it out. */
  page(who, text, o) { this.say('page', who, text, { now: true, mute: true, ...o }); }
  get busy() { return !!this.now || this.queue.length > 0; }
  hush() { this.queue.length = 0; this.close(true); }

  tick(dt) {
    if (this.now) {
      const L = this.now;
      if (L.lead > 0) { if ((L.lead -= dt) <= 0) this.speak(L); return; }
      if ((L.left -= dt * 1000) <= 0) this.close();
      return;
    }
    if (this.gap > 0) { this.gap -= dt; return; }
    if (this.queue.length && !this.g.dead && !this.g.dark) this.open(this.queue.shift());
  }
  open(L) {
    this.now = L; L.left = L.ms; const a = this.g.audio;
    if (L.set === 'pa') a?.chime?.(this.g.stage || 0); else if (L.set === 'radio') this.squelch(true); else if (L.set === 'tape') this.clunk(); else if (L.set === 'page') this.rustle();
    if (!(L.lead > 0)) this.speak(L);
  }
  speak(L) { L.lead = 0; L.began?.(); L.began = null; this.caption(L); if (L.mute) return; this.carrier(L); this.voice(L); }
  close(cut) {
    const L = this.now; if (!L) return; this.now = null; this.gap = cut ? 0 : 1.1; this.caption(null, L);
    for (const w of this.wires.splice(0)) w(); if (L.said || L.set !== 'page') { try { window.speechSynthesis?.cancel(); } catch { /* no voice installed */ } }
    if (L.set === 'radio' && !cut) this.squelch(false); if (!cut) L.over?.();
  }
  /** The game has been stopped, or started again. */
  pause(on) { if (on === this.held) return; this.held = on; try { on ? window.speechSynthesis?.pause() : window.speechSynthesis?.resume(); } catch { /* no voice installed */ } if (this.bus) this.volume(on ? 0 : this.set.get('comms')); }

  // ─── the machinery ────────────────────────────────────────────────────────────
  get out() {
    const a = this.g.audio; if (!a?.ctx) return null;
    if (!this.bus) { this.bus = a.ctx.createGain(); this.bus.gain.value = this.set.get('comms'); this.bus.connect(a.master); } return this.bus;
  }
  /** The small machines, and paper: these are in your hands, and go on working while everything else is stopped. */
  get desk() { const a = this.g.audio; if (!a?.ctx) return null; if (!this.small) { this.small = a.ctx.createGain(); this.small.gain.value = .9; this.small.connect(a.master); } return this.small; }
  volume(v) { if (this.small && !this.held) this.small.gain.value = .3 + v * .6; if (this.bus) this.bus.gain.setTargetAtTime(v, this.g.audio.ctx.currentTime, .05); }
  /** A loudspeaker of that kind: whatever goes into it comes out sounding like one. */
  speaker(set) {
    const out = this.out; if (!out) return null; const x = this.g.audio.ctx, S = SETS[set], inp = x.createGain(), hp = x.createBiquadFilter(), lp = x.createBiquadFilter(), sh = x.createWaveShaper();
    hp.type = 'highpass'; hp.frequency.value = S.lo; lp.type = 'lowpass'; lp.frequency.value = S.hi; const c = new Float32Array(257); for (let i = 0; i < 257; i++) { const v = i / 128 - 1; c[i] = Math.tanh(v * 2.6) / 1.1; } sh.curve = c;
    inp.connect(sh); sh.connect(hp); hp.connect(lp); lp.connect(out); if (S.echo && this.g.audio.verb) { const e = x.createGain(); e.gain.value = S.echo * this.set.get('comms'); lp.connect(e); e.connect(this.g.audio.verb); } return inp;
  }
  noise(dest, gain, dur, at = 0) { const a = this.g.audio, x = a.ctx, t = x.currentTime + at, s = x.createBufferSource(), g = x.createGain(); s.buffer = a.noise; s.loop = true; g.gain.setValueAtTime(gain, t); s.connect(g); g.connect(dest); s.start(t, Math.random() * .4); if (dur) { g.gain.exponentialRampToValueAtTime(.0004, t + dur); s.stop(t + dur + .02); } return { s, g }; }
  /** The hiss under the words, for as long as somebody is on the line. A bad line comes and goes. */
  carrier(L) {
    const S = SETS[L.set]; if (!S || !this.g.audio?.ctx || this.g.audio.powerOut) return; const spk = this.speaker(L.set); if (!spk) return; const x = this.g.audio.ctx, { s, g } = this.noise(spk, S.hiss * (L.bad ? 2.6 : 1), 0), t = x.currentTime;
    if (L.bad) for (let q = 0; q < L.ms / 1000; q += rnd(.25, .8)) g.gain.setTargetAtTime(S.hiss * rnd(.4, 7), t + q, .03);
    if (L.set === 'tape') { const o = x.createOscillator(), q = x.createGain(); o.frequency.value = 50; q.gain.value = .02; o.connect(q); q.connect(spk); o.start(); this.wires.push(() => o.stop(x.currentTime + .1)); }
    this.wires.push(() => { g.gain.cancelScheduledValues(x.currentTime); g.gain.setTargetAtTime(0, x.currentTime, .04); s.stop(x.currentTime + .3); });
  }
  voice(L) {
    const text = L.said || spokenPart(L.text), S = SETS[L.set]; if (!text || !S || !this.g.audio?.ctx) return; const st = this.g.stage || 0, vol = this.set.get('master') * this.set.get('comms');
    let voices = []; try { voices = window.speechSynthesis?.getVoices?.() || []; } catch { /* none */ }
    if (!this.set.get('spoken') || !voices.length) { this.murmur(L, text); return; }
    if (vol < .02) return;
    try {
      const u = new SpeechSynthesisUtterance(text), en = voices.filter(v => /^en/i.test(v.lang)), gb = en.filter(v => /GB/i.test(v.lang)), list = gb.length ? gb : en; u.lang = 'en-GB'; if (list.length) u.voice = list[(L.set === 'radio' ? 1 : 0) % list.length];
      u.rate = L.set === 'pa' ? S.rate - st * .3 : S.rate * (L.bad ? .8 : 1); u.pitch = L.set === 'pa' ? S.pitch - st * .95 : S.pitch * (L.bad ? .6 : 1); u.volume = .55 * vol;
      speechSynthesis.cancel(); speechSynthesis.speak(u);
    } catch { this.murmur(L, text); }
  }
  /** Somebody talking in the next room: one buzz per syllable, no words. */
  murmur(L, text) {
    const spk = this.speaker(L.set), S = SETS[L.set]; if (!spk) return; const x = this.g.audio.ctx, o = x.createOscillator(), a = x.createGain(), f1 = x.createBiquadFilter(), f2 = x.createBiquadFilter(), sum = x.createGain();
    o.type = 'sawtooth'; f1.type = f2.type = 'bandpass'; f1.Q.value = 5; f2.Q.value = 8; sum.gain.value = L.set === 'pa' ? .5 : .62; a.gain.value = 0; o.connect(a); a.connect(f1); a.connect(f2); f1.connect(sum); f2.connect(sum); sum.connect(spk);
    const low = 1 - (L.set === 'pa' ? (this.g.stage || 0) * .45 : L.bad ? .35 : 0), slow = 1 / Math.max(.6, low); let t = x.currentTime + .15; const stop = t + L.ms / 1000 - 1.4;
    for (const w of text.split(/\s+/)) { const n = Math.max(1, Math.round(w.length / 3)); for (let i = 0; i < n && t < stop; i++) { const d = rnd(.09, .15) * slow; o.frequency.setTargetAtTime(S.f0 * low * rnd(.88, 1.14), t, .03); f1.frequency.setTargetAtTime(rnd(320, 780), t, .025); f2.frequency.setTargetAtTime(rnd(950, 2300), t, .025); a.gain.setTargetAtTime(rnd(.16, .26), t, .012); a.gain.setTargetAtTime(.012, t + d * .72, .02); t += d; } t += (/[.?!,:]/.test(w) ? rnd(.25, .42) : .035) * slow; if (t > stop) break; }
    a.gain.setTargetAtTime(0, t, .05); o.start(); o.stop(t + .4); this.wires.push(() => { a.gain.cancelScheduledValues(x.currentTime); a.gain.setTargetAtTime(0, x.currentTime, .03); try { o.stop(x.currentTime + .2); } catch { /* it had finished */ } });
  }
  squelch(on) { if (!this.out || this.g.audio.powerOut) return; const spk = this.speaker('radio'); this.noise(spk, on ? .32 : .5, on ? .12 : .26); if (on) { this.beep(spk, 1450, .07, .06, .06); } else this.beep(spk, 980, .05, .05, .1); }
  beep(dest, f, dur, gain, at = 0, type = 'sine') { const x = this.g.audio.ctx, t = x.currentTime + at, o = x.createOscillator(), g = x.createGain(); o.type = type; o.frequency.value = f; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain, t + .005); g.gain.setValueAtTime(gain, t + dur); g.gain.linearRampToValueAtTime(0, t + dur + .01); o.connect(g); g.connect(dest); o.start(t); o.stop(t + dur + .03); }
  clunk() { const out = this.desk; if (!out) return; this.beep(out, 92, .05, .22, 0, 'triangle'); this.noise(out, .09, .05); this.beep(out, 70, .04, .16, .13, 'triangle'); this.noise(out, .05, .04, .13); }
  rustle() { const s = this.desk; if (!s) return; for (let i = 0; i < 5; i++) this.noise(s, rnd(.02, .05), rnd(.04, .1), i * rnd(.05, .08)); }
  /** A relay going over: something on a panel has changed. */
  relay(good = true) { const out = this.desk; if (!out) return; this.noise(out, .08, .025); this.beep(out, good ? 1650 : 420, .035, .025, .03, 'square'); if (good) this.beep(out, 2100, .05, .022, .1, 'square'); }
  /** The teleprinter: n lines of it. */
  print(n = 2) { const out = this.desk; if (!out) return; const x = this.g.audio.ctx, bp = x.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 2300; bp.Q.value = 1.4; bp.connect(out); let t = 0; for (let l = 0; l < n; l++) { for (let i = 0; i < 9; i++) { this.noise(bp, rnd(.05, .11), .022, t); t += rnd(.034, .052); } this.noise(bp, .14, .07, t); t += .16; } }
  /** The ship's own alarm: three strokes of a two-tone horn, along the corridor. It is not a siren and it doesn't go on. */
  alarm() { if (!this.out || this.g.audio.powerOut) return; const s = this.speaker('pa'), k = 1 - (this.g.stage || 0) * .16; for (let i = 0; i < 3; i++) { this.beep(s, 622 * k, .26, .13, i * .72, 'square'); this.beep(s, 466 * k, .3, .13, i * .72 + .3, 'square'); } }
}
