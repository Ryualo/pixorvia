// ═══════════════════════════════════════════════════════════════════════════════
// What is on the tapes. Drawn, a frame at a time, in the two greys an old deck camera has: on the
// monitor bolted to the bulkhead, and again on the page of the logbook you stuck it to.
// kind: which recording (story.js, EVIDENCE.still). p: how far through it is, 0..1.
// ═══════════════════════════════════════════════════════════════════════════════
const MONTHS = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
const two = n => String(n).padStart(2, '0');
/** The last frame is always from tonight. */
export const LAST = .84;
export const stampOf = (p, now = new Date()) => p >= LAST ? `${two(now.getDate())} ${MONTHS[now.getMonth()]} 23:52` : `15 NOV 03:${two(12 + Math.floor(p / LAST * 40))}`;

/** Somebody, from behind: head, coat, legs. h: how tall they are in the picture. */
function person(g, x, foot, h, shade, lean = 0) {
  g.fillStyle = shade; g.save(); g.translate(x, foot); g.transform(1, 0, lean, 1, 0, 0); const u = h / 100;
  g.beginPath(); g.ellipse(0, -91 * u, 6.4 * u, 8.6 * u, 0, 0, 7); g.fill();
  g.beginPath(); g.moveTo(-4 * u, -84 * u); g.lineTo(4 * u, -84 * u); g.quadraticCurveTo(15 * u, -80 * u, 16 * u, -66 * u); g.lineTo(18 * u, -38 * u); g.lineTo(13 * u, -36 * u); g.lineTo(12 * u, -26 * u); g.lineTo(-12 * u, -26 * u); g.lineTo(-13 * u, -36 * u); g.lineTo(-18 * u, -38 * u); g.lineTo(-16 * u, -66 * u); g.quadraticCurveTo(-15 * u, -80 * u, -4 * u, -84 * u); g.fill();
  g.fillRect(-10 * u, -27 * u, 8 * u, 27 * u); g.fillRect(2 * u, -27 * u, 8 * u, 27 * u); g.restore();
}

/** far: how small the end of the corridor is (0..1 of the picture). */
function corridor(g, w, h, far, ajar) {
  const cx = w * .52, cy = h * .46, fw = w * far, fh = h * far * 1.05, L = cx - fw / 2, R = cx + fw / 2, T = cy - fh * .55, B = cy + fh * .45;
  const quad = (a, b, c, d, f) => { g.fillStyle = f; g.beginPath(); g.moveTo(...a); g.lineTo(...b); g.lineTo(...c); g.lineTo(...d); g.fill(); }, shade = (x0, y0, x1, y1, a, b) => { const q = g.createLinearGradient(x0, y0, x1, y1); q.addColorStop(0, a); q.addColorStop(1, b); return q; };
  quad([0, 0], [w, 0], [R, T], [L, T], shade(0, 0, 0, T, '#5d655f', '#1c211f')); quad([0, h], [w, h], [R, B], [L, B], shade(0, h, 0, B, '#39403b', '#121614'));
  quad([0, 0], [L, T], [L, B], [0, h], shade(0, 0, L, 0, '#59615a', '#1d2320')); quad([w, 0], [R, T], [R, B], [w, h], shade(w, 0, R, 0, '#525a53', '#1a201d')); g.fillStyle = '#262d29'; g.fillRect(L, T, fw, fh);
  for (let i = 0; i < 4; i++) {                                                 // doors, and a lamp over each pair
    const k0 = Math.pow((i + .25) / 4.4, .55), k1 = Math.pow((i + .72) / 4.4, .55), at = (k, side, y) => { const x = side < 0 ? L * k : w - (w - R) * k, top = T * k, bot = h - (h - B) * k; return [x, top + (bot - top) * y]; };
    for (const s of [-1, 1]) quad(at(k0, s, .2), at(k1, s, .2), at(k1, s, 1), at(k0, s, 1), s < 0 && i === 1 && ajar ? '#050706' : 'rgba(12,16,14,.55)');
    const y = T * (k0 + k1) / 2, lw = (w * (1 - (k0 + k1) / 2) + fw * (k0 + k1) / 2) * .16; g.fillStyle = `rgba(214,226,206,${.85 - i * .16})`; g.fillRect(cx - lw / 2, y - 1.5, lw, 3 - i * .5);
  }
  return { cx, L, R, T, B, fw, fh };
}

export function drawStill(g, w, h, kind, p, { seed = 1, grain = true, now } = {}) {
  const last = p >= LAST, q = p / LAST; g.save(); g.fillStyle = '#0a0d0b'; g.fillRect(0, 0, w, h);
  if (kind === 'you') { const c = corridor(g, w, h, .3); person(g, c.cx - w * .02, h * .78, h * .52, '#070908'); }
  else {
    const grown = kind === 'wall' && q > .55 ? Math.min(1, (q - .55) * 3) : 0, c = corridor(g, w, h, .26 - grown * .12, kind === 'twice' || last);
    if (last) person(g, w * .37, h * 1.02, h * .8, '#060807', .02);              // whoever it is, it is outside 0417, and it isn't you
    else if (kind === 'end') { person(g, c.cx + 1, c.B, c.fh * .78, '#050706'); const a = q * 5 % 1, s = Math.floor(q * 5) % 2 ? 1 : -1; g.globalAlpha = .8; person(g, c.cx + s * w * (.05 + a * .3), c.B + (h * 1.25 - c.B) * a * a, c.fh + h * a * a, '#101412'); g.globalAlpha = 1; }
    else if (kind === 'twice') { const a = (q * 2) % 1, x = w * .27 - w * .3 * Math.max(0, a - .3), s = .5 + Math.max(0, a - .3) * .55; if (a > .12) person(g, x, h * (.74 + (s - .5) * .7), h * s, '#0b0e0d'); }
    else if (grown > 0) { g.fillStyle = '#2f3733'; const s = 1 - grown * .55; g.fillRect(c.cx - c.fw * .2 * s, c.B - c.fh * .82 * s, c.fw * .4 * s, c.fh * .82 * s); g.fillStyle = '#2f3733'; g.fillRect(c.cx - c.fw * .13 * s, c.B - c.fh * .2 * s, c.fw * .1 * s, c.fh * .2 * s); }
  }
  let s = seed + Math.floor(p * 400) * 31; const r = () => ((s = Math.imul(s ^ s >>> 13, 1103515245) + 12345 | 0) >>> 8) / 16777216 % 1;
  if (grain) { for (let i = 0; i < w * h / 90; i++) { g.fillStyle = r() < .5 ? 'rgba(226,236,216,.09)' : 'rgba(0,0,0,.18)'; g.fillRect(r() * w, r() * h, 1 + r() * 2, 1); } }
  for (let y = 0; y < h; y += 3) { g.fillStyle = 'rgba(0,0,0,.2)'; g.fillRect(0, y, w, 1); } const band = (p * 7 % 1) * h; g.fillStyle = 'rgba(220,232,210,.07)'; g.fillRect(0, band, w, h * .05);
  const v = g.createRadialGradient(w / 2, h / 2, h * .3, w / 2, h / 2, w * .68); v.addColorStop(0, 'transparent'); v.addColorStop(1, 'rgba(0,0,0,.6)'); g.fillStyle = v; g.fillRect(0, 0, w, h);
  g.font = `${Math.round(h * .068)}px "B612 Mono", monospace`; g.fillStyle = '#dbe6d2'; g.textBaseline = 'top'; const y = h * .04; g.fillText(kind === 'you' ? 'REC' : 'CAM 4', w * .04, y); const t = kind === 'you' ? stampOf(1, now) : stampOf(p, now); g.textAlign = 'right'; g.fillText(t, w * .96, y); g.restore();
}
/** A picture for a page. */
export function still(kind, seed = 1) { const c = document.createElement('canvas'); c.width = 384; c.height = 288; drawStill(c.getContext('2d'), 384, 288, kind, kind === 'you' ? .5 : kind === 'wall' ? .72 : kind === 'twice' ? .33 : .3, { seed }); return c; }
