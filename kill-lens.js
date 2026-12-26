// ═══════════════════════════════════════════════════════════════════════════════
// The glass in front of the lens, while it has you: what lands on it, and what breaks it.
//
// Drawn once each time something hits, on a canvas, from the act's own numbers, so it never cracks
// in the same place twice. What the hit does to the picture itself is in postfx.js.
// ═══════════════════════════════════════════════════════════════════════════════
import { dice } from './kill-plan.js';

const CSS = `
body.in-execution #start { opacity: 0 !important; pointer-events: none !important; }
body.in-execution #hud, body.in-execution #mobile-ui { opacity: 0; transition: opacity .18s; }
.exec-overlay { position: fixed; inset: 0; z-index: 999999; pointer-events: none; overflow: hidden; display: none; }
.exec-overlay.active { display: block; }
.exec-overlay > * { position: absolute; inset: 0; }
.exec-overlay canvas { width: 100%; height: 100%; }
.exec-blood { animation: exec-run 7s ease-out both; }
@keyframes exec-run { from { transform: translateY(0) scaleY(1); } to { transform: translateY(1.5%) scaleY(1.05); } }
.exec-edge { opacity: 0; transition: opacity .25s; background: radial-gradient(ellipse at 50% 48%, rgba(40,0,0,0) 42%, rgba(48,2,2,.2) 76%, rgba(8,0,0,.8) 100%); }
.exec-overlay.hurt .exec-edge { opacity: 1; }
.exec-black { background: #000; opacity: 0; }
.exec-overlay.dark .exec-black, .exec-overlay.over .exec-black { opacity: 1; }
.exec-overlay.inside .exec-black { opacity: .45; transition: opacity .6s ease-in; }
.exec-overlay.over .exec-blood, .exec-overlay.over .exec-cracks { opacity: 0; }
.exec-overlay .exec-rec { inset: auto auto 28px 24px; font: 700 13px var(--mono, monospace); letter-spacing: .18em; color: #e8573a; text-shadow: 0 2px 8px #000; opacity: 0; }
.exec-overlay.dropped .exec-rec { opacity: 1; animation: blink .7s steps(1) infinite; }
/* asked for less flicker: it still gets you, but the light goes down and comes up instead of going out */
body.reduced .exec-black { transition: opacity .22s; }
body.reduced .exec-overlay.dark .exec-black { opacity: .72; }
body.reduced .exec-overlay .exec-rec, body.reduced .exec-blood { animation: none !important; }
`;

export class Lens {
  constructor() {
    if (typeof document === 'undefined') return;
    if (!document.getElementById('jumpscare-style')) { const s = document.createElement('style'); s.id = 'jumpscare-style'; s.textContent = CSS; document.head.append(s); }
    const e = this.el = document.createElement('div'); e.className = 'exec-overlay'; e.setAttribute('aria-hidden', 'true');
    e.innerHTML = '<div class="exec-edge"></div><canvas class="exec-blood"></canvas><canvas class="exec-cracks"></canvas><div class="exec-black"></div><div class="exec-rec">● REC</div>'; document.body.append(e);
    [this.blood, this.glass] = e.querySelectorAll('canvas');
  }
  begin(seed) {
    this.r = dice(seed ^ 0x5bd1e995); this.el.className = 'exec-overlay active'; this.at = [.35 + this.r() * .3, .35 + this.r() * .3]; const k = Math.min(1, 900 / Math.max(1, innerWidth));
    for (const c of [this.blood, this.glass]) { c.width = Math.max(2, innerWidth * k | 0); c.height = Math.max(2, innerHeight * k | 0); } this.blood.style.animationName = 'none'; void this.blood.offsetWidth; this.blood.style.animationName = '';
  }
  set(name, on = true) { this.el.classList.toggle(name, on); }
  end() { if (this.el) this.el.className = 'exec-overlay'; }

  /** Thrown across the glass from one side. k: how much of it. */
  splash(k = 1, from = 1) {
    const c = this.blood, g = c.getContext('2d'), r = this.r, W = c.width, H = c.height, U = H / 540, ox = from > 0 ? W * (.98 + r() * .1) : -W * (r() * .1), oy = H * (.3 + r() * .6), aim = from > 0 ? Math.PI : 0; this.set('hurt');
    const drop = (x, y, a, b, turn) => { g.save(); g.translate(x, y); g.rotate(turn); const q = g.createRadialGradient(-a * .25, -b * .3, 0, 0, 0, Math.max(a, b)); q.addColorStop(0, 'rgba(120,12,8,.80)'); q.addColorStop(.7, 'rgba(62,3,3,.9)'); q.addColorStop(.94, 'rgba(24,0,0,.94)'); q.addColorStop(1, 'rgba(20,0,0,0)'); g.fillStyle = q; g.beginPath(); g.ellipse(0, 0, a, b, 0, 0, 7); g.fill(); g.restore(); };
    const n = 16 + 30 * k | 0; for (let i = 0; i < n; i++) {
      const a = aim + (r() - .5) * 1.1, l = W * (.06 + Math.pow(r(), 1.7) * .62), x = ox + Math.cos(a) * l, y = oy + Math.sin(a) * l * .8, s = (1 + Math.pow(r(), 5) * 15 * k) * U * (1.3 - l / W); drop(x, y, s * (1.2 + r() * 1.5), s, a);
      if (s > 4.5 * U && r() < .7) { const w = s * .3, h = s * (3 + r() * 8); g.fillStyle = 'rgba(58,3,3,.78)'; g.beginPath(); g.moveTo(x - w, y); g.quadraticCurveTo(x - w * .4, y + h * .6, x - w * .5, y + h); g.arc(x, y + h, w * .8, Math.PI, 0, true); g.quadraticCurveTo(x + w * .4, y + h * .6, x + w, y); g.fill(); }
    }
  }
  /** It breaks from where it was struck, outwards. */
  crack(k = 1) {
    const c = this.glass, g = c.getContext('2d'), r = this.r, W = c.width, H = c.height, x = W * this.at[0], y = H * this.at[1], n = 8 + (r() * 5 | 0), far = Math.hypot(W, H) * (.25 + .3 * k), arms = []; this.at = [.2 + r() * .6, .2 + r() * .6];
    const line = (pts, w, a) => { for (const [dx, col] of [[1.2, `rgba(0,0,0,${a * .8})`], [0, `rgba(214,226,224,${a})`]]) { g.strokeStyle = col; g.lineWidth = w; g.beginPath(); pts.forEach(([px, py], i) => i ? g.lineTo(px + dx, py + dx) : g.moveTo(px + dx, py + dx)); g.stroke(); } };
    for (let i = 0; i < n; i++) { let a = (i + r() * .8) / n * 6.283, px = x, py = y; const P = [[x, y]], l = far * (.3 + r() * .7), m = 5 + (r() * 4 | 0); for (let j = 0; j < m; j++) { a += (r() - .5) * .36; px += Math.cos(a) * l / m; py += Math.sin(a) * l / m; P.push([px, py]); if (j > 1 && r() < .3) { const b = a + (r() < .5 ? -.7 : .7), q = l * .16 * r(); line([[px, py], [px + Math.cos(b) * q, py + Math.sin(b) * q]], .6, .3); } } arms.push(P); for (let j = 1; j < P.length; j++) line([P[j - 1], P[j]], 1.7 - j * .18, .62 - j * .06); }
    for (let i = 0; i < n; i++) { const A = arms[i], B = arms[(i + 1) % n]; for (let j = 1; j < 4; j++) if (r() < .55 && A[j] && B[j]) line([A[j], B[j]], .7, .34); if (r() < .45) { g.fillStyle = `rgba(190,205,205,${.03 + r() * .06})`; g.beginPath(); g.moveTo(x, y); g.lineTo(...A[2]); g.lineTo(...B[2]); g.fill(); } }
    const q = g.createRadialGradient(x, y, 0, x, y, 16 * H / 540); q.addColorStop(0, 'rgba(225,232,230,.5)'); q.addColorStop(1, 'rgba(225,232,230,0)'); g.fillStyle = q; g.beginPath(); g.arc(x, y, 16 * H / 540, 0, 7); g.fill();
  }
}
