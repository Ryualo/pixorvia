// ═══════════════════════════════════════════════════════════════════════════════
// The thumb that walks. It is centred on wherever the thumb comes down, so there is nothing to be off
// from when the screen is turned round, or a browser puts its bar back; and how far you push is how fast
// you go, so that you can creep. player.walk is what comes of it: x to the right, y ahead, 0 to 1.
// ═══════════════════════════════════════════════════════════════════════════════
const DEAD = .16, FULL = .82, SLOWEST = .3;
/** A thumb dx, dy from the middle of a stick of radius R (down the screen is +): which way, and how hard. */
export function pushed(dx, dy, R) {
  const l = Math.hypot(dx, dy), p = l / R; if (!(p > DEAD)) return { x: 0, y: 0 };
  const k = SLOWEST + (1 - SLOWEST) * Math.min(1, (p - DEAD) / (FULL - DEAD)); return { x: dx / l * k, y: -dy / l * k };
}
export class Stick {
  constructor(g) {
    this.g = g; this.id = null; const z = this.zone = document.getElementById('joystick-zone'); if (!z) return; this.base = z.querySelector('.base'); this.knob = z.querySelector('.knob'); const own = { passive: false }, all = { passive: false, capture: true };
    z.addEventListener('touchstart', e => { e.preventDefault(); if (this.id !== null && ![...e.touches].some(t => t.identifier === this.id)) this.let(); if (this.id === null) this.take(e.changedTouches[0], e.timeStamp); }, own);
    z.addEventListener('contextmenu', e => e.preventDefault());
    // On the document: the panel this is part of can be put away with the thumb still down
    document.addEventListener('touchmove', e => { for (const t of e.changedTouches) if (t.identifier === this.id) { e.preventDefault(); this.move(t.clientX, t.clientY); } }, all);
    document.addEventListener('touchend', e => { for (const t of e.changedTouches) if (t.identifier === this.id) this.let(true); }, all); document.addEventListener('touchcancel', e => { for (const t of e.changedTouches) if (t.identifier === this.id) this.let(); }, all);
    addEventListener('blur', () => Object.assign(g.player.walk, { x: 0, y: 0 }));        // stood still, until the thumb moves again
    addEventListener('orientationchange', () => this.let()); document.addEventListener('visibilitychange', () => { if (document.hidden) this.let(); });
    // Two thumbs on the glass is walking and looking. Safari thinks it is somebody zooming in
    document.addEventListener('gesturestart', e => { if (!g.stopped) e.preventDefault(); }, own);
  }
  get R() { return this.base.offsetWidth / 2 || 60; }
  take(t, stamp) { const B = this.g.breathing; this.id = t.identifier; this.x = t.clientX; this.y = t.clientY; this.far = 0; this.from = stamp; this.breath = B?.lungs.on ? { at: B.when(stamp), n: B.lungs.count } : null; this.zone.classList.add('on'); this.move(this.x, this.y); }
  move(x, y) {
    let dx = x - this.x, dy = y - this.y; const R = this.R, l = Math.hypot(dx, dy), most = R * 1.3; this.far = Math.max(this.far, l);
    if (l > most) { const k = 1 - most / l; this.x += dx * k; this.y += dy * k; dx -= dx * k; dy -= dy * k; }        // it comes along, so that turning back is never a long way
    Object.assign(this.g.player.walk, pushed(dx, dy, R)); const b = this.zone.getBoundingClientRect(), s = Math.min(1, R * .8 / (Math.hypot(dx, dy) || 1));
    this.base.style.transform = `translate(${(this.x - b.left - R).toFixed(1)}px,${(this.y - b.top - R).toFixed(1)}px)`; this.knob.style.transform = `translate(${(dx * s).toFixed(1)}px,${(dy * s).toFixed(1)}px)`;
  }
  /** lifted: by the person, and not taken away by the machine. Down and up again without going anywhere is a breath, as it is on the rest of the glass. */
  let(lifted) {
    if (this.id === null) return; this.id = null; Object.assign(this.g.player.walk, { x: 0, y: 0 }); this.zone.classList.remove('on'); this.base.style.transform = this.knob.style.transform = '';
    const B = this.g.breathing, b = this.breath; if (lifted && b && this.far < 10 && B.lungs.on && B.lungs.count === b.n && B.lungs.t - b.at < .25) B.lungs.press(b.at);
  }
}
