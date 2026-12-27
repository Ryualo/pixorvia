// ═══════════════════════════════════════════════════════════════════════════════
// A gamepad, if there is one. It presses the same keys everybody else presses, so nothing else in the
// game has to know about it, except to show the right button (player.pad).
//   left stick walk · right stick look · A hold to use · RT photograph · LB torch · X wind · B breathe · L3 or RB run
//   Y logbook · start stop. In a panel: stick or d-pad to move, A to press, B to go back.
// ═══════════════════════════════════════════════════════════════════════════════
const HOLD = { 0: 'Space', 1: 'KeyQ', 2: 'KeyE', 5: 'ShiftLeft', 10: 'ShiftLeft' }, DEAD = .22;
const send = (type, o, to = window) => to.dispatchEvent(new KeyboardEvent(type, { bubbles: true, cancelable: true, ...o }));
export class Pad {
  constructor(g) { this.g = g; this.was = []; this.down = new Set(); this.navT = 0; this.last = 0; addEventListener('gamepadconnected', () => { if (!this.on) { this.on = true; this.last = performance.now(); requestAnimationFrame(() => this.poll()); } }); addEventListener('mousemove', () => { if (this.g.player.pad && this.g.player.controls.isLocked) this.g.player.pad = false; }); }
  key(code, on) { if (on === this.down.has(code)) return; on ? this.down.add(code) : this.down.delete(code); send(on ? 'keydown' : 'keyup', { code }); }
  poll() {
    const p = [...navigator.getGamepads()].find(Boolean); if (!p) { for (const c of [...this.down]) this.key(c, false); this.on = false; if (this.g.player.pad) { this.g.player.pad = false; if (!this.g.stopped && !this.g.dead && !this.g.player.isMobileDevice) this.g.pause(); } return; } requestAnimationFrame(() => this.poll());
    const now = performance.now(), dt = Math.min(.05, (now - this.last) / 1000), g = this.g, ui = g.ui, b = p.buttons.map(q => q.pressed || q.value > .5), hit = i => b[i] && !this.was[i], ax = i => Math.abs(p.axes[i] || 0) > DEAD ? p.axes[i] : 0; this.last = now;
    if (!g.player.pad && (b.some(Boolean) || p.axes.some(a => Math.abs(a) > .5))) { g.player.pad = true; g.audio.init(); }
    const panel = ui.panel; if (panel) {
      for (const c of [...this.down]) this.key(c, false); const v = (b[12] ? -1 : 0) + (b[13] ? 1 : 0) || ax(1), h = (b[14] ? -1 : 0) + (b[15] ? 1 : 0) || ax(0), el = document.activeElement; this.navT -= dt;
      if (v || h) { if (this.navT <= 0) { this.navT = .22; if (h && el?.type === 'range') { el.value = +el.value + Math.sign(h) * 5; el.dispatchEvent(new Event('input')); } else { ui.move(Math.sign(v || h)); if (document.activeElement?.dataset?.tab) document.activeElement.click(); } } } else this.navT = 0;
      if (panel === 'journal' && ax(3)) document.getElementById('jn-page').scrollTop += ax(3) * 700 * dt; if (hit(0)) el?.click?.(); if (hit(1)) send('keydown', { key: 'Escape', code: 'Escape' }, document.body); if (hit(3)) send('keydown', { code: 'KeyJ', key: 'j' }, document.body); if (hit(9) && panel === 'start') g.resume();
    } else if (g.player.pad && !g.dead) {
      this.key('KeyW', ax(1) < -.3); this.key('KeyS', ax(1) > .3); this.key('KeyA', ax(0) < -.3); this.key('KeyD', ax(0) > .3); const held = new Set(); for (const i in HOLD) if (b[i]) held.add(HOLD[i]); for (const c of new Set(Object.values(HOLD))) this.key(c, held.has(c));
      const k = 2.6 * g.player.aim.stick * dt, c = g.camera; if (ax(2) || ax(3)) { c.rotation.order = 'YXZ'; c.rotation.y -= ax(2) * k; c.rotation.x = Math.max(-1.5, Math.min(1.5, c.rotation.x - ax(3) * k * .7 * g.player.aim.updown * (g.player.aim.invert ? -1 : 1))); }
      if (hit(7)) g.cameraBlast(); if (hit(4)) { g.flash.toggle(); } if (hit(3)) send('keydown', { code: 'KeyJ', key: 'j' }, document.body); if (hit(9)) g.pause();
    }
    this.was = b;
  }
}
