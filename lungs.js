// ═══════════════════════════════════════════════════════════════════════════════
// Keeping your breathing down while it stands in front of you.
//
// Breath goes in, breath goes out, and every turn of it is yours to make: one press, at the moment
// the last one has run its course. Make them on time and nobody could tell you were there. Too soon
// and it catches; too late and the body takes over and does it for you, badly, and loudly.
//
// The tempo is not a metronome's. It follows you as much as you follow it, it wanders a little, and it
// is quicker the nearer the thing is, the more frightened you are, and the less control you have left:
// so losing it makes it easier to lose. Coming back is always possible. It takes a few good breaths.
//
// Lungs is the person. Ear is the thing listening. Neither knows about keys, thumbs, pictures or sound,
// so it is the same for everybody whatever they are playing on, and it is tested without a browser.
// ═══════════════════════════════════════════════════════════════════════════════
const clamp = (x, a, b) => Math.max(a, Math.min(b, x)), mix = (a, b, k) => a + (b - a) * k;
/** NEAR: how close it has to come before you notice your own breathing. FAR: how far off before you can stop. (metres) */
export const NEAR = 5.8, FAR = 7.8;
const PATIENT = .75, LET_GO = 2.6, FIRST = 1.5;

/** How it is at a given tension, 0..1. beat: seconds from one turn to the next. slack: how far out still counts. */
export function feel(tension, kind = 'normal') {
  const t = clamp(tension, 0, 1), beat = mix(1.42, .74, Math.pow(t, 1.15)); return { beat, slack: Math.min(beat * .3, mix(.215, .125, t) * (kind === 'forgiving' ? 1.6 : 1)) };
}
/** c: { d, stress 0..1, act 1..5 } */
export const tensionOf = c => clamp(.58 * clamp((FAR - c.d) / (FAR - 1.3), 0, 1) + .27 * clamp(c.stress || 0, 0, 1) + .15 * ((c.act || 1) - 1) / 4, 0, 1);

export class Lungs {
  constructor(r = Math.random) { this.r = r; this.kind = 'normal'; this.t = 0; this.said = []; this.stop(); }
  /** At once, and with nothing left over: you are dead, or somewhere else. */
  stop() { this.state = 'off'; this.k = 0; this.control = .7; this.loud = 0; this.tension = 0; this.due = this.from = this.t; this.side = 1; this.count = 0; this.streak = 0; this.gone = 0; this.said.length = 0; }
  get on() { return this.state === 'on'; }
  /** Nobody could hear that. */
  get calm() { return this.on && this.control > .5 && this.loud < .36; }
  /** 0 just turned, 1 due to turn again. Past 1 it is overdue. */
  get u() { return (this.t - this.from) / Math.max(.05, this.due - this.from); }
  get beat() { return feel(this.tension, this.kind).beat * (1 - .16 * (1 - this.control)) * (1 + (.02 + .06 * this.tension) * (Math.sin(this.count * 1.9 + this.odd) + .6 * Math.sin(this.count * .83 + this.odd * 2)) / 1.6); }
  /** The first two are for finding it. */
  get slack() { return Math.min(.34, feel(this.tension, this.kind).slack * (this.count < 2 ? 1.4 : 1)); }
  say(what, more) { this.said.push({ what, ...more }); if (this.said.length > 24) this.said.shift(); }
  /** What has happened since you last asked. */
  take() { return this.said.splice(0); }

  /** c: { near: is it there, d, stress, act, moving, running, puff: 0..1 how much breath running has left you } */
  update(dt, c) {
    this.t += dt;
    if (this.state === 'off') { if (c.near && !c.running) this.start(c); return; }
    if (this.state === 'out') { this.k = Math.max(0, this.k - dt / LET_GO); this.loud = Math.max(0, this.loud - dt * .5); if (c.near && !c.running && !this.broke) { this.state = 'on'; this.gone = 0; this.from = this.t; this.due = this.t + this.beat * 1.1; return; } if (this.k <= 0) { this.stop(); this.say('over'); } return; }
    this.k = Math.min(1, this.k + dt / .9);
    if (c.running) { this.loud = 1; this.control = Math.min(this.control, .2); this.say('broke'); this.end(true); return; }          // nobody runs quietly
    this.gone = c.near ? 0 : this.gone + dt; if (this.gone > PATIENT || c.chased) { this.end(); return; }
    const want = tensionOf(c); this.tension += clamp(want - this.tension, -dt * .3, dt * .22); this.legs = c.moving ? .5 : 1;
    this.loud += (Math.pow(1 - this.control, 1.3) - this.loud) * Math.min(1, dt * 1.7);
    if (!this.half && this.u > .5) { this.half = true; this.say('half'); }
    if (this.t > this.due + this.slack + .09 + this.beat * .12) this.miss();
  }
  start(c) {
    this.state = 'on'; this.broke = false; this.odd = this.r() * 6.28; this.count = 0; this.streak = 0; this.gone = 0; this.tension = tensionOf(c) * .6; this.legs = 1; this.half = false;
    this.control = mix(.42, .72, clamp(c.puff ?? 1, 0, 1)); this.loud = .2; this.side = 1; this.from = this.t; this.due = this.t + FIRST; this.say('start');
  }
  end(broke = false) { this.state = 'out'; this.broke = broke; if (broke) this.k = Math.min(this.k, .35); this.say('end', { broke, well: this.control }); }

  /** The key, the thumb, the button. at: when it really went down, on this clock. Gives back what sort of breath that was, or null if nobody was counting. */
  press(at = this.t) {
    if (!this.on) return null; const e = at - this.due, w = this.slack, beat = this.beat, soft = this.kind === 'forgiving' ? .6 : 1;
    if (e < -beat * .5) { if (this.count) { this.slip(.06 * soft, .3); } this.say('stray'); return 'stray'; }                   // you have only just turned: a hitch, and the breath goes on
    const how = Math.abs(e) <= w * .42 ? 'true' : Math.abs(e) <= w ? 'fair' : e < 0 ? 'early' : 'late';
    if (how === 'true' || how === 'fair') { this.streak++; this.control = clamp(this.control + (how === 'true' ? .095 : .055) * this.legs * (this.control < .4 ? 1.35 : 1), 0, 1); }
    else this.slip((.13 + .07 * this.tension) * soft, .5);
    const mark = how === 'true' || how === 'fair' ? this.due + e * .35 : at; this.turn(mark, how, e); return how;
  }
  /** You didn't, so it did. */
  miss() { const soft = this.kind === 'forgiving' ? .6 : 1; this.slip((this.count ? .22 : .1) * soft, this.count ? .62 : .3); this.turn(this.t, 'miss', this.t - this.due); }
  slip(by, noise) { this.streak = 0; this.control = Math.max(0, this.control - by); this.loud = Math.max(this.loud, noise + .25 * (1 - this.control)); if (this.control <= .02) { this.say('gasp'); this.loud = 1; this.control = .24; } }
  turn(mark, how, e) { const side = this.side; this.count++; this.side = -side; this.from = mark; this.due = mark + this.beat; if (this.due < this.t + .12) this.due = this.t + .12; this.half = false; this.say('breath', { side, how, e, len: this.due - this.t, loud: this.loud, control: this.control }); }
}

/**
 * What it makes of the sound of you. It doesn't know what it is listening for until it hears it, and it
 * has only so much interest in a thing that makes no noise: how much is settled when it starts and is
 * different every time.
 */
export class Ear {
  constructor(r = Math.random) { this.r = r; this.who = new Map(); }
  of(id) { let w = this.who.get(id); if (!w) this.who.set(id, w = { heed: 0, dull: 0, enough: 6 + this.r() * 8 }); return w; }
  forget(id) { this.who.delete(id); }
  /** s: { loud 0..1, calm, d, still, hard } → 'hears', 'bored' or null */
  attend(id, s, dt) {
    const w = this.of(id), near = s.d < 3.4 ? 1.3 : 1; w.t = (w.t || 0) + dt;
    w.heed = clamp(w.heed + (s.loud > .34 ? (s.loud - .3) * 1.05 * near * clamp(s.hard ?? 1, .7, 1.8) : -.16) * dt, 0, 1.2);
    if (w.heed >= 1) return 'hears';
    if (s.calm) w.dull += dt * (s.still ? 1 : .45); else if (s.loud > .5) w.dull = Math.max(0, w.dull - dt * .8);
    return w.dull >= w.enough ? 'bored' : null;
  }
}

// Ways of deciding that end with hands on somebody
const HANDS = new Set(['pounce', 'charge', 'strike', 'attack', 'kill', 'mean', 'again', 'snuff']);
/** The same choice, with nothing to be heard from the one in front of it. s: 0..1 how quiet they are being. */
export function hushed(w, s) { if (!(s > .05)) return w; const out = {}; let any = false; for (const o in w) { out[o] = HANDS.has(o) ? w[o] * (1 - .94 * clamp(s, 0, 1)) : w[o]; if (out[o] > 0) any = true; } return any ? out : w; }
