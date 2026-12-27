// ═══════════════════════════════════════════════════════════════════════════════
// Your breathing, while it is standing in front of you: what counts as that, what you press, and what
// you see and hear of it. Whether it was on time is lungs.js; what the creature makes of it is
// gloo-tactics.js (listen). A key, a thumb and a gamepad all end in the same press().
//
// Nothing comes up to say that it has begun. The ship goes quiet, there is your own breath, a heart
// under it that falls on every turn, and one thin ring round the middle of the picture that opens as
// you breathe in and closes as you breathe out. When it goes, all of that goes too, in its own time.
// ═══════════════════════════════════════════════════════════════════════════════
import { Lungs, NEAR, FAR } from './lungs.js';
const clamp = (x, a, b) => Math.max(a, Math.min(b, x)), rnd = (a, b) => a + Math.random() * (b - a), SMALL = 25, BIG = 42;

/** The ring. o: { ring, under, marks, glow, jar }. It opens as you breathe in and closes as you breathe out, and where it meets the dotted line is where you turn. */
function paint(o, L, still) {
  const u = clamp(L.u, 0, 1), s = u * u * (3 - 2 * u) * .35 + u * .65, open = L.side > 0 ? s : 1 - s, bad = 1 - L.control, st = o.ring.style;
  const shake = still ? 0 : (bad * bad * .8 + o.jar * 2.2) * Math.sin(L.t * 47), r = (SMALL + (BIG - SMALL) * open + shake).toFixed(2); o.ring.setAttribute('r', r); o.under?.setAttribute('r', r); st.strokeWidth = (1.4 + o.glow * 1.3 + o.jar * .5).toFixed(2);
  st.stroke = `rgb(${215 + 20 * bad | 0},${208 - 92 * bad | 0},${190 - 110 * bad | 0})`; st.strokeDasharray = bad > .55 ? `${(9 - bad * 5).toFixed(1)} ${(bad * 4).toFixed(1)}` : 'none';
  const to = L.side > 0 ? 1 : 0; if (o.to !== to) { o.to = to; o.marks[0].style.opacity = to ? .12 : 1; o.marks[1].style.opacity = to ? 1 : .12; }
}
/** What is on a button that you breathe with: which way comes next, and lit when it is time. */
function label(b, L, P) { const way = L.side > 0 ? 'OUT' : 'IN', now = Math.abs(L.t - L.due) <= L.slack; if (P.way !== way) { P.way = way; b.querySelector('b').textContent = way; } if (P.now !== now) { P.now = now; b.classList.toggle('now', now); } }

/** The same ring with nothing standing behind it, on the page that says how to play. */
export class Practice {
  constructor(g, root) {
    const q = s => root.querySelector(s); this.g = g; this.L = new Lungs(); this.glow = this.jar = 0; this.P = {}; this.ring = q('.now'); this.under = q('.under'); this.marks = root.querySelectorAll('.mark'); this.button = q('.breathe'); this.say = q('.verdict'); this.bar = q('.loud i'); this.open = false;
    this.button.addEventListener('pointerdown', e => { e.preventDefault(); this.press(e.timeStamp); }); this.button.addEventListener('click', e => { if (!e.detail) this.press(e.timeStamp); });        // detail 0: a gamepad, or Enter
    addEventListener('keydown', e => { if (this.open && e.code === 'KeyQ' && !e.repeat) this.press(e.timeStamp); });
  }
  start() { this.open = true; this.L.stop(); this.say.textContent = 'WATCH THE RING OPEN'; this.last = performance.now(); const go = now => { if (!this.open) return; this.step(Math.min(.05, Math.max(0, now - this.last) / 1000)); this.last = now; requestAnimationFrame(go); }; requestAnimationFrame(go); }
  stop() { this.open = false; this.L.stop(); }
  press(stamp = performance.now()) { const late = (stamp - this.last) / 1000; return this.L.press(this.L.t + (Number.isFinite(late) ? clamp(late, -.12, .12) : 0)); }
  step(dt) {
    const L = this.L, a = this.g.audio; L.kind = this.g.settings?.get('breath') || 'normal'; L.update(dt, { near: true, d: 5, stress: 0, act: 1 }); this.glow = Math.max(0, this.glow - dt * 2.6); this.jar = Math.max(0, this.jar - dt * 2.8);
    for (const s of L.take()) { if (s.what === 'breath') { const good = s.how === 'true' || s.how === 'fair'; this.say.textContent = { true: 'ON TIME', fair: 'NEAR ENOUGH', early: 'TOO EARLY', late: 'TOO LATE', miss: 'MISSED IT' }[s.how]; this.say.classList.toggle('bad', !good); if (good) this.glow = 1; else this.jar = 1; a?.breathe?.(s.side, s.len, 1 - s.control, s.loud); } else if (s.what === 'stray') { this.say.textContent = 'TOO EARLY'; this.say.classList.add('bad'); this.jar = 1; } }
    paint(this, L, this.g.settings?.reduced); label(this.button, L, this.P); this.bar.style.width = (100 * clamp(L.loud, .03, 1)).toFixed(0) + '%'; this.bar.classList.toggle('bad', !L.calm);
  }
}

export class Breathing {
  constructor(g) {
    this.g = g; this.lungs = new Lungs(); this.sync = performance.now(); this.touches = new Map(); this.glow = 0; this.jar = 0; this.pic = {}; this.sound = { on: false, loud: 0, calm: false };
    this.el = document.getElementById('lungs'); this.ring = this.el?.querySelector('.now'); this.under = this.el?.querySelector('.under'); this.marks = this.el?.querySelectorAll('.mark');
    addEventListener('keydown', e => { if (e.code === 'KeyQ' && !e.repeat && !g.stopped) this.press(e.timeStamp); });
    // On glass there is a button for it, while it is wanted
    this.button = document.getElementById('btn-breathe'); this.button?.addEventListener('touchstart', e => { e.preventDefault(); this.press(e.timeStamp); }, { passive: false }); this.button?.addEventListener('mousedown', e => { e.preventDefault(); this.press(e.timeStamp); });
    // And a tap anywhere that isn't a button for something else. The thumb that walks is walking.
    const opt = { passive: true, capture: true };
    document.addEventListener('touchstart', e => { if (!this.lungs.on || g.stopped) return; for (const t of e.changedTouches) if (t.target.tagName === 'CANVAS') this.touch(t, e.timeStamp); }, opt);
    document.addEventListener('touchmove', e => { for (const t of e.changedTouches) { const w = this.touches.get(t.identifier); if (w && Math.hypot(t.pageX - w.x, t.pageY - w.y) > 14) this.touches.delete(t.identifier); } }, opt);
    const up = e => { for (const t of e.changedTouches) this.settle(t.identifier); }; document.addEventListener('touchend', up, opt); document.addEventListener('touchcancel', e => { for (const t of e.changedTouches) this.touches.delete(t.identifier); }, opt);
  }
  get k() { return this.lungs.k; }
  /** When something was pressed, on the clock the breathing runs on: not when it was got round to. */
  when(stamp) { const late = (stamp - this.sync) / 1000; return this.lungs.t + (Number.isFinite(late) ? clamp(late, -.12, .12) : 0); }
  press(stamp = performance.now()) { return this.lungs.on && !this.g.dead ? this.lungs.press(this.when(stamp)) : null; }
  /** On time, it counts the instant you touch. Otherwise it waits a moment to see whether you were only going to look round. */
  touch(t, stamp) {
    const L = this.lungs, at = this.when(stamp); if (Math.abs(at - L.due) <= L.slack) { L.press(at); return; } this.touches.set(t.identifier, { x: t.pageX, y: t.pageY, at, n: L.count });
  }
  settle(id) { const w = this.touches.get(id); if (!w) return; this.touches.delete(id); if (w.n === this.lungs.count) this.lungs.press(w.at); }

  /** Is it standing in front of you? Once it has been, looking away doesn't make it not be. */
  facing() {
    const g = this.g, m = g.monster, c = g.camera.position; if (!m?.active || g.dead || g.prelude || g.inLobby || g.over || m.hidden || m.mode === 'CHASE' || m._fury || m.occupied > 0 || g.stressSystem?.director.dreading) return null;
    if (m.form && (m.form.human > .4 || m.form.melt > .6)) return null; const dx = m.pos.x - c.x, dz = m.pos.z - c.z, d = Math.hypot(dx, dz), on = this.lungs.state !== 'off'; if (d > (on ? FAR : NEAR)) return null;
    if (!on) { const q = g.camera.quaternion, fx = -2 * (q.x * q.z + q.w * q.y), fz = -(1 - 2 * (q.x * q.x + q.y * q.y)), l = Math.hypot(fx, fz) || 1; if ((fx * dx + fz * dz) / (l * (d || 1)) < .5) return null; }
    return m.line(c.x, c.z, m.pos.x, m.pos.z) ? d : null;
  }
  /** Once a picture, on real time and not in the ship's own steps: this is the one thing aboard that you keep time with. */
  update(dt) {
    const g = this.g, L = this.lungs, p = g.player; this.sync = performance.now(); if (g.dead || g.inLobby || g.over) { if (L.state !== 'off') L.stop(); } else if (!g.stopped) {
      const d = this.facing(); if (d !== null) this.d = d; L.kind = g.settings?.get('breath') || 'normal';
      L.update(dt, { near: d !== null, chased: g.monster?.mode === 'CHASE', d: this.d ?? NEAR, stress: g.stressSystem?.normalized || 0, act: g.act || 1, moving: p.moving, running: p.running && p.moving, puff: p.breath });
      for (const [id, w] of this.touches) if (L.t - w.at > .17) this.settle(id);
    }
    for (const s of L.take()) this.tell(s); const S = this.sound; S.on = L.on; S.loud = L.loud; S.calm = L.calm; if (S.on && p.winding && !g.dark) { S.loud = Math.max(S.loud, .7); S.calm = false; }        // it hears that, however you are breathing
    this.draw(dt);
  }
  tell(s) {
    const g = this.g, a = g.audio, L = this.lungs, good = s.how === 'true' || s.how === 'fair';
    if (s.what === 'start') { a.breathe?.(1, 1.5, .25, 1); g.stressSystem?.director.bed(.3, 1.2); this.hint(); }
    else if (s.what === 'half') a.heart?.(L.due - L.t, .25 + .5 * L.tension, L.beat);
    else if (s.what === 'breath') {
      a.breathe?.(s.side, s.len, 1 - s.control, s.loud); if (good) this.glow = s.how === 'true' ? 1 : .6; else { this.jar = 1; if (s.how !== 'miss') a.hitch?.(s.how === 'early'); }
      if (s.loud > .42) g.noise('breath'); if (g.player.isMobileDevice && g.settings?.get('buzz') !== false) try { navigator.vibrate?.(good ? 9 : 30); } catch { /* not allowed until the first touch */ }
    } else if (s.what === 'stray') { this.jar = Math.max(this.jar, .5); a.hitch?.(true); }
    else if (s.what === 'gasp') { a.gasp?.(); this.jar = 1; g.noise('gasp'); g.stressSystem?.add(6); }
    else if (s.what === 'end') { g.stressSystem?.director.bed(1, 3.5); if (!s.broke && L.count > 3) a.breathe?.(-1, 1.9, .3, .3); }
  }
  /** Said three times in your life, and otherwise in the list of what the buttons do. */
  hint() {
    let n = 0; try { n = +localStorage.getItem('halcyon.breath.ring') || 0; if (n < 3) localStorage.setItem('halcyon.breath.ring', String(n + 1)); } catch { /* private window */ } if (n >= 3) return;
    const p = this.g.player; this.g.say(`IT IS LISTENING. ${p.pad ? 'PRESS B' : p.isMobileDevice ? 'TAP BREATHE' : 'PRESS Q'} EACH TIME THE RING MEETS THE DOTTED LINE.`, 5200);
  }
  draw(dt) {
    const L = this.lungs, e = this.el, P = this.pic; this.glow = Math.max(0, this.glow - dt * 2.6); this.jar = Math.max(0, this.jar - dt * 2.8); if (!e) return; const k = L.k; if (k <= 0) { if (P.on) { P.on = P.up = false; e.style.opacity = 0; e.style.visibility = 'hidden'; this.button?.classList.remove('up'); } return; }
    if (!P.on) { P.on = true; e.style.visibility = 'visible'; } paint(this, L, this.g.settings?.reduced); if (this.button) { if (P.up !== L.on) { P.up = L.on; this.button.classList.toggle('up', L.on); } label(this.button, L, P); }
    e.style.opacity = (k * (.58 + .16 * L.tension + .35 * this.glow + .2 * this.jar)).toFixed(3);
  }
  /** What it does to the picture, on top of everything else: your shoulders going up and down behind the lens. */
  lens(cam, motion = 1) {
    const L = this.lungs; if (L.k <= 0) return; const u = clamp(L.u, 0, 1), s = u * u * (3 - 2 * u), open = L.side > 0 ? s : 1 - s, bad = 1 - L.control, k = L.k * clamp(motion, .15, 1);
    cam.rotateX((open - .5) * (.007 + .008 * bad) * k + Math.sin(L.t * 31) * .0013 * bad * bad * k); cam.rotateZ(Math.sin(L.t * 23 + 1) * .0012 * bad * bad * k);
  }
}

/** The sounds of it, for game.js: Audio. */
export const BreathSounds = {
  /** side: 1 in, -1 out. len: how long it has got. rough: 0 held down, 1 all over the place. loud: 0..1 */
  breathe(side, len, rough = 0, loud = 0) {
    if (!this.ctx) return; const x = this.ctx, t = x.currentTime + .005, d = clamp(len * .86, .25, 1.9), s = x.createBufferSource(), bp = x.createBiquadFilter(), hp = x.createBiquadFilter(), g = x.createGain(), v = .035 + .14 * Math.max(loud, rough * .5);
    s.buffer = this.noise; s.loop = true; s.loopEnd = this.noise.duration; s.playbackRate.value = rnd(.92, 1.06); hp.type = 'highpass'; hp.frequency.value = 260 + 240 * (1 - rough); bp.type = 'bandpass'; bp.Q.value = .8 + .5 * (1 - rough);
    const a = side > 0 ? 1150 : 1050, b = side > 0 ? 1950 : 520; bp.frequency.setValueAtTime(a, t); bp.frequency.linearRampToValueAtTime(b, t + d);
    const P = g.gain, N = Math.max(6, Math.round(d * 14)); P.setValueAtTime(.0001, t); for (let i = 1; i < N; i++) { const u = i / N, shape = side > 0 ? Math.pow(Math.sin(Math.PI * Math.pow(u, 1.25)), .8) : Math.pow(Math.sin(Math.PI * Math.pow(u, .6)), 1.1), shiver = 1 - rough * .75 * (.5 + .5 * Math.sin(i * 2.4 + rnd(-.8, .8))); P.linearRampToValueAtTime(Math.max(.0001, v * shape * shiver), t + d * u); } P.linearRampToValueAtTime(.0001, t + d);
    s.connect(hp); hp.connect(bp); bp.connect(g); this.routeGain(g, false); s.start(t, rnd(0, .4)); s.stop(t + d + .03);
    if (rough > .5) { const o = x.createOscillator(), og = x.createGain(), f = x.createBiquadFilter(); o.type = 'sawtooth'; const f0 = rnd(150, 185); o.frequency.setValueAtTime(f0 * (side > 0 ? .9 : 1.15), t); o.frequency.linearRampToValueAtTime(f0 * (side > 0 ? 1.25 : .8), t + d * .7); f.type = 'bandpass'; f.frequency.value = 700; f.Q.value = 1.4; og.gain.setValueAtTime(.0001, t); og.gain.linearRampToValueAtTime(.028 * (rough - .4), t + d * .2); og.gain.linearRampToValueAtTime(.0001, t + d * .75); o.connect(f); f.connect(og); this.routeGain(og, false); o.start(t); o.stop(t + d); }
  },
  /** The catch in it, when it isn't time yet, or is past it. */
  hitch(early) {
    if (!this.ctx) return; const x = this.ctx, t = x.currentTime, s = x.createBufferSource(), bp = x.createBiquadFilter(), g = x.createGain(), d = early ? .09 : .15; s.buffer = this.noise; bp.type = 'bandpass'; bp.Q.value = 2.2; bp.frequency.setValueAtTime(early ? 1700 : 900, t); bp.frequency.exponentialRampToValueAtTime(early ? 900 : 1500, t + d);
    g.gain.setValueAtTime(.0001, t); g.gain.linearRampToValueAtTime(.12, t + .012); g.gain.exponentialRampToValueAtTime(.0001, t + d); s.connect(bp); bp.connect(g); this.routeGain(g, false); s.start(t, rnd(0, .3)); s.stop(t + d + .02);
  },
  gasp() { if (!this.ctx) return; this.breathe(1, .62, 1, 1.5); this.hitch(false); },
  /** Two beats: a small one now, and the one that matters `inn` seconds from now, on the turn of the breath. */
  heart(inn, amt, beat = 1) {
    if (!this.ctx) return; const x = this.ctx, now = x.currentTime; for (const [at, v, f] of [[now + Math.max(0, inn - beat * .17), .34, 58], [now + Math.max(.01, inn), .62, 70]]) {
      const o = x.createOscillator(), g = x.createGain(); o.type = 'sine'; o.frequency.setValueAtTime(f, at); o.frequency.exponentialRampToValueAtTime(30, at + .16); g.gain.setValueAtTime(.0001, at); g.gain.linearRampToValueAtTime(v * (.4 + .75 * amt), at + .012); g.gain.exponentialRampToValueAtTime(.0001, at + .24); o.connect(g); this.routeGain(g, false); o.start(at); o.stop(at + .27);
    }
  }
};
