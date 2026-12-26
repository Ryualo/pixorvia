// ═══════════════════════════════════════════════════════════════════════════════
// Coming round.
//
// The black doesn't end when the noise does. First you hear what it does next, through whatever is
// over your ears. Then, once you are on your feet, the colour comes back, and the top of every sound,
// and your heart lets go of the rhythm; about ten seconds, none of which gets in the way of walking.
//
// On your own it is another crossing. With the others aboard it is the same one, and there is a mark where it
// happened, what you were holding, and for a while the thing itself (gloo-tactics.js, t_feast).
// ═══════════════════════════════════════════════════════════════════════════════
const clamp = (x, a, b) => Math.max(a, Math.min(b, x)), rnd = (a, b) => a + Math.random() * (b - a);
export const LASTS = 10;
/** How much of it is left, 1..0. t: seconds on your feet. */
export const left = t => Math.pow(clamp(1 - t / LASTS, 0, 1), 1.5);

export class Aftermath {
  constructor(g, J) { this.g = g; this.J = J; this.on = false; this.t = 0; this.wall = 0; this.k = 0; this.todo = []; }
  /** was: { x, z, act, watching }. watching: you aren't getting up, you are watching the others. */
  begin(was = {}) {
    const g = this.g, S = this.J.sound; this.on = true; this.t = this.wall = 0; this.up = false; this.k = was.watching ? .5 : 1; this.beat = .3; this.todo.length = 0;
    if (g.over && !g.mp?.coop) this.k = .4; S.begin(); S.world(.07, .05); S.muffle(340, .02); const far = (at, v, a, r) => this.todo.push([at, () => S.under(v, a, r)]);
    // It hasn't finished
    far(.35, 'throat', .8, .8); far(rnd(1.7, 2.3), 'breath', .7, .75); this.todo.push([rnd(3, 3.6), () => S.under('drag', .8, .7)]); if (Math.random() < .5) far(rnd(5, 6.5), Math.random() < .5 ? 'mutter' : 'clicks', .4, .8);
    if (was.watching) { this.up = true; this.rise(); }
  }
  /** What it left on the floor. */
  mark(x, z) { const g = this.g; if (g.world?.collides?.(x, z, .1)) return; g.goo?.pool?.(x, z, 1.25); for (let i = 0; i < 5; i++) { const a = rnd(0, 6.28), d = rnd(.5, 1.5); if (!g.world?.collides?.(x + Math.cos(a) * d, z + Math.sin(a) * d, .1)) g.goo?.drop?.(x + Math.cos(a) * d, z + Math.sin(a) * d, rnd(.3, .8), rnd(.3, .7), a); } }
  /** On your feet. */
  rise() { const S = this.J.sound; S.world(1, 2.2); S.clear(6.5); S.ringing(6, this.k); }
  end() { if (!this.on) return; this.on = false; this.todo.length = 0; this.J.screen.drain = 0; this.J.screen.grip = 0; this.J.reel = 0; const S = this.J.sound; S.world(1, .3); S.muffle(20000, .1); if (this.veil) this.veil.style.opacity = 0; }

  tick(dt) {
    if (!this.on) return; const g = this.g, J = this.J, S = J.screen; if (J.mine) return; this.wall += dt; for (let i = this.todo.length - 1; i >= 0; i--) if (this.wall >= this.todo[i][0]) this.todo.splice(i, 1)[0][1]();
    if (g.inLobby) return this.end(); const lying = !this.up && (g.waiting || g.dead); if (!lying && !this.up) { this.up = true; this.rise(); } if (this.up) this.t += dt; if (lying && g.over && this.wall > 7) return this.end();
    const q = left(this.t) * this.k; if (this.t >= LASTS) return this.end();
    // Your heart: quick, then remembering how
    let pulse = 0; if ((this.beat -= dt) <= 0) { this.beat = lying ? .92 : .58 + .5 * (1 - q); if (q > .06 && this.wall < 45) J.sound.heart(.75 * q); this.beaten = 0; } this.beaten = (this.beaten ?? 9) + dt; pulse = Math.exp(-this.beaten * 7) * q;
    S.drain = .92 * q; S.grip = g.settings?.reduced ? .1 * q : .1 * q + .16 * pulse; J.reel = Math.sin(this.t * 1.15) * .05 * q * clamp(g.motion ?? 1, 0, 1);
    if (g.performanceMode) { // the lighter graphics have no glass to do this with
      if (!this.veil) { const v = this.veil = document.createElement('div'); v.style.cssText = 'position:fixed;inset:0;z-index:19;pointer-events:none;background:radial-gradient(ellipse at 50% 50%,rgba(6,2,2,0) 38%,rgba(6,2,2,.9) 100%);opacity:0'; document.body.append(v); } this.veil.style.opacity = (q * .9 + pulse * .1).toFixed(2);
    } else if (this.veil) this.veil.style.opacity = 0;
  }
}
