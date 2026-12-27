// ═══════════════════════════════════════════════════════════════════════════════
// The engine room, and everything aboard that has an upstairs.
//
// ship-layout.js decides what stands where; this is what it looks like. All of it is
// written into the same few meshes as the rest of the deck (ferry-world.js: Geo), one
// cell at a time, so only what can be seen is ever drawn.
//
// It is meant to be too full. Wherever there is a gap between two machines there is a
// pipe in it, and wherever there is a pipe there is something that turns it off.
// ═══════════════════════════════════════════════════════════════════════════════
import { PROP, HIGH, STAIRS, RISE, TREADS, DIRS } from './ship-layout.js';

const lin = c => c <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4, hex = h => [lin((h >> 16) / 255), lin((h >> 8 & 255) / 255), lin((h & 255) / 255)];
const rnd = (a, b) => a + Math.random() * (b - a), pick = a => a[Math.random() * a.length | 0], WHITE = [1, 1, 1];
const IRON = hex(0x444a4c), BLACK = hex(0x3c484c), STEEL = hex(0x848a88), GALV = hex(0xa3a8a6), PALE = hex(0xb3b2a2), RED = hex(0x7c1a12), YELLOW = hex(0xc08a12), GREEN = hex(0x4d5f56), LAG = hex(0xa39c86), BRASS = hex(0x8d6d2f), CHROME = hex(0xb9c0c1), DARK = hex(0x121416), BLUE = hex(0x34495a), WOOD = hex(0x5a3a22), PLUSH = hex(0x5b1c26);
const PANELS = 4;                                                        // across the atlas (ferry-materials.js: panelAtlas); two rows of them

/** Writing in a cell's own terms: u along the thing, y up, v out of its front. f: which way the front faces. */
function local(G, X, Z, [fx, fz]) {
  const yaw = Math.atan2(fx, fz), p = (u, y, v) => [X + u * fz + v * fx, y, Z - u * fx + v * fz], ax = a => a === 'y' ? 'y' : (a === 'u') === (Math.abs(fz) > .5) ? 'x' : 'z';
  const o = {
    p, at: (u, v) => local(G, ...p(u, 0, v).filter((_, i) => i !== 1), [fx, fz]),
    box: (k, u, y, v, su, sy, sv, col, tu = 1, tv = 1, tilt = 0, turn = 0) => G(k).box(...p(u, y, v), su, sy, sv, col, yaw + turn, tu, tv, tilt),
    tube: (k, u, y, v, r, len, a, col, sides = 12, r2 = r, caps = true) => G(k).tube(...p(u, y, v), r, len, ax(a), col, sides, r2, caps),
    pipe: (k, pts, r, col, more) => G(k).pipe(pts.map(q => p(...q)), r, col, more), ring: (k, u, y, v, R, r, a, col, n, m) => G(k).ring(...p(u, y, v), R, r, ax(a), col, n, m), beam: (k, a, b, w, h, col) => G(k).beam(p(...a), p(...b), w, h, col),
    face: (k, u0, u1, y0, y1, v, uv, col, e) => G(k).quad(p(u0, y0, v), p(u1, y0, v), p(u1, y1, v), p(u0, y1, v), [fx, 0, fz], uv, col, e),
    top: (k, u0, u1, v0, v1, y, uv, col) => G(k).quad(p(u0, y, v1), p(u1, y, v1), p(u1, y, v0), p(u0, y, v0), [0, 1, 0], uv, col),
    /** Two of them, face to face, and a ring of bolts holding them shut. */
    flange: (u, y, v, r, a, col, bolts = 0) => {
      o.tube('metal', u, y, v, r + .055, .09, a, col, 14); if (!bolts) return;
      for (let i = 0; i < bolts; i++) { const q = i / bolts * 6.283, c = Math.cos(q) * (r + .03), s = Math.sin(q) * (r + .03); a === 'y' ? o.tube('gloss', u + c, y, v + s, .014, .13, 'y', STEEL, 5) : a === 'u' ? o.tube('gloss', u, y + c, v + s, .014, .13, 'u', STEEL, 5) : o.tube('gloss', u + c, y + s, v, .014, .13, 'v', STEEL, 5); }
    },
    /** A handwheel on a stem, sticking out along `a`. */
    wheel: (u, y, v, R, a, col = RED, stem = .22) => {
      const s = Math.sign(stem) || 1, w = [u + (a === 'u' ? stem : 0), y + (a === 'y' ? stem : 0), v + (a === 'v' ? stem : 0)]; o.tube('metal', (u + w[0]) / 2, (y + w[1]) / 2, (v + w[2]) / 2, .024, Math.abs(stem) + .05, a, STEEL, 7); o.tube('metal', u, y, v, .075, .16, a, IRON, 10);
      o.ring('gloss', ...w, R, .019, a, col, 18, 6); o.tube('gloss', ...w, .035, .04, a, col, 8); for (let i = 0; i < 3; i++) { const q = i / 3 * 3.1416 + .3, c = Math.cos(q) * R, d = Math.sin(q) * R; o.pipe('gloss', a === 'y' ? [[w[0] - c, w[1], w[2] - d], [w[0] + c, w[1], w[2] + d]] : a === 'u' ? [[w[0], w[1] - c, w[2] - d], [w[0], w[1] + c, w[2] + d]] : [[w[0] - c, w[1] - d, w[2]], [w[0] + c, w[1] + d, w[2]]], .011, col, { sides: 5 }); } return s;
    },
    /** One of the pictures in the atlas, on a box of its own. */
    panel: (id, u, y, v, w, h, d = .1, col = PALE) => { const c = id % PANELS, r = id / PANELS | 0, e = .012; o.box('metal', u, y, v - d / 2, w + .05, h + .05, d, col); o.face('panel', u - w / 2, u + w / 2, y - h / 2, y + h / 2, v + .008, [c / PANELS + e / 4, 1 - (r + 1) / 2 + e / 2, (c + 1) / PANELS - e / 4, 1 - r / 2 - e / 2]); },
    /** A gauge on its own: a quarter of the last picture. */
    gauge: (u, y, v, r, k = Math.random() * 4 | 0) => { const c = 3 / PANELS, s = 1 / PANELS / 2, a = k & 1, b = k >> 1; o.tube('gloss', u, y, v, r * 1.12, .07, 'v', BRASS, 14); o.face('panel', u - r * .9, u + r * .9, y - r * .9, y + r * .9, v + .041, [c + a * s + .004, .25 + b * .125 * .98, c + (a + 1) * s - .004, .25 + (b + 1) * .125 * .98]); },
    /** Yellow, and cold, and worn to the metal along the top. */
    rail: (u0, u1, v, y = 0, kick = true) => { const n = Math.max(1, Math.round((u1 - u0) / 1.25)); for (let i = 0; i <= n; i++) { const u = u0 + (u1 - u0) * i / n; o.tube('gloss', u, y + .52, v, .024, 1.04, 'y', YELLOW, 8); o.box('metal', u, y + .012, v, .12, .024, .1, IRON); } o.tube('gloss', (u0 + u1) / 2, y + 1.04, v, .027, u1 - u0 + .05, 'u', YELLOW, 9); o.tube('gloss', (u0 + u1) / 2, y + .56, v, .02, u1 - u0, 'u', YELLOW, 8); if (kick) o.box('metal', (u0 + u1) / 2, y + .075, v, u1 - u0, .13, .014, YELLOW); }
  };
  return o;
}
/** Which way a room runs, and where in it a cell is: a along it, b across. */
const place = (w, x, y) => { const r = w.rooms.find(q => x >= q[0] && y >= q[1] && x < q[0] + q[2] && y < q[1] + q[3]) || [x, y, 1, 1], long = r[2] >= r[3]; let b = long ? y - r[1] : x - r[0]; const S = long ? r[3] : r[2], L = long ? r[2] : r[3]; if (w.level[r[0] * w.n + r[1]] === HIGH) b = S - 1 - b; return { a: long ? x - r[0] : y - r[1], b, L, S, long, flip: w.level[r[0] * w.n + r[1]] === HIGH }; };

/* ═════════════════════════════ FLOOR AND OVERHEAD ═════════════════════════════ */
export function engineCell(w, G, x, y, X, Z, lv, solid) {
  const { a, b, long, flip } = place(w, x, y), h = 2.5, H = w.CFG.CEILINGS[6], o = local(G, X, Z, long ? [0, flip ? -1 : 1] : [flip ? -1 : 1, 0]);           // v towards the engine
  const flat = (key, u0, u1, v0, v1, yy, s = 2) => { const q = o.p(u0, 0, v0), r = o.p(u1, 0, v1), x0 = Math.min(q[0], r[0]), x1 = Math.max(q[0], r[0]), z0 = Math.min(q[2], r[2]), z1 = Math.max(q[2], r[2]); G(key).quad([x0, yy, z1], [x1, yy, z1], [x1, yy, z0], [x0, yy, z0], [0, 1, 0], [x0 / s, -z1 / s, x1 / s, -z0 / s]); };
  // Plate, with a drain down the middle of the walks and the black and yellow round what bites
  if (b === 0 || b === 2) { flat('floor6', -h, h, -h, -.78, 0); flat('grate', -h, h, -.78, .78, 0, .6); flat('floor6', -h, h, .78, h, 0); for (const s of [-1, 1]) o.box('metal', 0, .004, s * .8, 5, .012, .05, IRON); if ((a + b) % 3 === 0) o.box('metal', 0, .006, 0, .05, .014, 1.56, IRON); }
  else flat('floor6', -h, h, -h, h, 0);
  if (!lv && !solid && (b === 4 || b === 2)) { const s = b === 4 ? 1 : -1, v = s * (h - .16); hazard(o, -h, h, v - .1, v + .1, .007); }

  // ── Overhead. Low over the walks, so that you mind your head; open over the middle, so that you see how much of it there is
  const run = (v, yy, r, col, joint) => { o.tube('metal', 0, yy, v, r, 5, 'u', col, r > .2 ? 16 : 9, r, false); if (joint) o.flange(joint, yy, v, r, 'u', col, r > .2 ? 8 : 0); }, tray = (v, yy, wd) => { o.box('metal', 0, yy, v, 5, .02, wd, GALV); for (const s of [-1, 1]) o.box('metal', 0, yy + .05, v + s * wd / 2, 5, .1, .015, GALV); for (let i = 0; i < 4; i++) o.tube('metal', 0, yy + .035, v - wd * .36 + i * wd * .24, .022 + (i & 1) * .012, 5, 'u', [DARK, BLACK, RED, DARK][i], 5, .022 + (i & 1) * .012, false); };
  const hang = (v, y0, y1 = H) => o.tube('metal', a & 1 ? 1.6 : -1.6, (y0 + y1) / 2, v, .014, y1 - y0, 'y', IRON, 4, .014, false), joint = (a * 7 + b * 3) % 3 === 0 ? -1.1 : 0;
  o.beam('metal', [-2.5, H - .22, -h], [-2.5, H - .22, h], .3, .06, IRON); o.beam('metal', [-2.5, H - .5, -h], [-2.5, H - .5, h], .3, .05, IRON); o.beam('metal', [-2.5, H - .36, -h], [-2.5, H - .36, h], .04, .28, IRON); if (b & 1) o.beam('metal', [-h, H - .16, 0], [h, H - .16, 0], .2, .3, IRON);
  if (b === 0) {
    // Where the room stops and a low corridor begins, all of it climbs out of the way and goes on over the top
    const to = s => { const q = o.p(s * 5, 0, 0), i = Math.round(q[0] / 5), j = Math.round(q[2] / 5); return w.open(i, j) && w.zone[i * w.n + j] !== 6; }, out = to(1) ? 1 : to(-1) ? -1 : 0, hu = out ? -out * 1.6 : a & 1 ? 1.6 : -1.6, jn = joint && out ? -out * 1.1 : joint;
    const low = (v, yy, r, col, j, up) => { if (!out) return run(v, yy, r, col, j); o.pipe('metal', [[-out * 2.5, yy, v], [out * 1.2, yy, v], [out * 1.2, up, v], [out * 2.5, up, v]], r, col, { sides: r > .2 ? 16 : 9, R: Math.min(r * 2.2, .4) }); if (j) o.flange(j, yy, v, r, 'u', col, r > .2 ? 8 : 0); };
    const rod = (v, y0, y1 = H) => o.tube('metal', hu, (y0 + y1) / 2, v, .014, y1 - y0, 'y', IRON, 4, .014, false);
    low(-1.15, 3.55, .24, RED, jn, 4.95); low(-.62, 3.72, .1, STEEL, 0, 4.7); low(-.32, 3.78, .07, GREEN, joint ? out ? -out * .6 : 1.2 : 0, 4.7); low(1.72, 4.25, .13, PALE, jn, 4.8); low(-1.62, 4.6, .34, LAG, 0, 5.4); rod(-1.15, 3.8); rod(.75, 4);
    if (!out) tray(.75, 3.95, .7); else { o.box('metal', -out * .75, 3.95, .75, 3.5, .02, .7, GALV); for (const s of [-1, 1]) o.box('metal', -out * .75, 4, .75 + s * .35, 3.5, .1, .015, GALV); for (let i = 0; i < 4; i++) { const v = .498 + i * .168; o.pipe('metal', [[-out * 2.5, 3.985, v], [out * 1.2, 3.985, v], [out * 1.2, 4.7, v], [out * 2.5, 4.7, v]], .022 + (i & 1) * .012, [DARK, BLACK, RED, DARK][i], { sides: 5, R: .3 }); } }
    strip(o, -hu / 4, 3.91, .75);
    // It hangs from rods at both ends, and what lies on it is packed up level
    o.beam('metal', [hu, 3.28, -1.95], [hu, 3.28, -.1], .07, .07, IRON); o.tube('metal', hu, 3.8, -1.88, .014, 1.05, 'y', IRON, 4, .014, false); rod(-.14, 3.28); for (const [v, y1] of [[-.62, 3.64], [-.32, 3.73]]) o.box('metal', hu, (3.28 + y1) / 2, v, .06, y1 - 3.28, .06, IRON);
    for (const v of [-1.15, -.62, -.32]) o.ring('metal', hu, v === -1.15 ? 3.55 : 3.75, v, v === -1.15 ? .26 : .12, .012, 'u', IRON, 12, 4);
  } else if (b === 1) { run(1.9, 5.6, .16, BLUE, joint); run(1.45, 5.4, .09, STEEL); if (a % 3 === 0) o.pipe('metal', [[.4, 5.4, 1.45], [.4, 5.4, -1], [.4, 4.25, -1], [.4, 4.25, -2.5], [.4, 4.25, -3.2]], .09, STEEL, { sides: 8 }); }
  else if (b === 2) { run(-.9, 5.15, .33, RED, joint || 1.9); run(-.15, 5.3, .33, RED, 0); tray(1.15, 4.7, .55); hang(1.15, 4.75); if (a % 2 === 0) strip(o, 0, 4.66, 1.15); hang(-.5, 5.6); o.box('metal', a & 1 ? 1.6 : -1.6, 4.76, -.5, .08, .08, 1.7, IRON); if (a % 4 === 2) { o.pipe('metal', [[-1.4, 5.15, -.9], [-1.4, 6.6, -.9], [-1.4, 6.6, 3.4], [-1.4, H, 3.4]], .19, RED, { sides: 12 }); o.flange(-1.4, 5.75, -.9, .19, 'y', RED, 8); } }
  else if (b === 3) { run(0, 8.1, .52, GALV); for (const u of [-2.45, -.8, .85]) o.ring('metal', u, 8.1, 0, .53, .02, 'u', GALV, 20, 4); hang(.56, 8, H); hang(-.56, 8, H); if (a % 3 === 1) { o.box('metal', .3, 7.48, 0, .7, .2, .7, GALV, 1, 1); o.box('metal', .3, 7.36, 0, .9, .06, .9, IRON); } run(2.1, 7.6, .08, STEEL); run(2.3, 7.66, .05, RED); }
  else if (b === 4) { run(.3, 8.7, .12, PALE, joint); run(.62, 8.76, .07, GREEN); }
}
/** A tube in a tray, hung under something. */
function strip(o, u, y, v) { o.box('metal', u, y, v, 1.5, .06, .16, STEEL, 1, 1); o.tube('glow', u, y - .06, v, .028, 1.36, 'u', WHITE, 7); for (const s of [-1, 1]) o.box('metal', u + s * .7, y - .05, v, .05, .07, .08, IRON); }
function hazard(o, u0, u1, v0, v1, y) { for (let u = u0; u < u1 - .01; u += .25) { const k = Math.round(u / .25) & 1; o.top('solid', u, u + .25, v0, v1, y, undefined, k ? YELLOW : DARK); } }

/* ═════════════════════════════ BULKHEADS ═════════════════════════════ */
export function engineWall(w, G, x, y, dx, dz, lv) {
  const C = w.CFG.CELL, RE = w.reach, X = w.w(x), Z = w.w(y), H = w.CFG.CEILINGS[6], o = local(G, X + dx * RE, Z + dz * RE, [-dx, -dz]), base = lv === HIGH ? RISE : 0, tx = -dz, tz = dx;       // v out into the room
  const end = s => { const A = o.p(0, 0, 0), B = o.p(s, 0, 0), ux = Math.round(B[0] - A[0]), uz = Math.round(B[2] - A[2]); return w.isWall(x + ux, y + uz) ? RE : w.isWall(x + ux + dx, y + uz + dz) ? C / 2 : C / 2 + w.inset; }, lo = -end(-1), hi = end(1), wu = u => { const q = o.p(u, 0, 0); return (q[0] * Math.abs(tx) + q[2] * Math.abs(tz)) / 2.4; };
  for (let yy = 0; yy < H; yy += 2.4) { const y1 = Math.min(H, yy + 2.4), k = (x * 5 + y * 3 + (yy / 2.4 | 0)) % 4 * .25; o.face('wall6', lo, hi, yy, y1, 0, [wu(lo) + k, 0, wu(hi) + k, (y1 - yy) / 2.4]); }
  // Frames: she is a ship, and this is where it shows
  for (const u of [-1.25, 1.25]) { o.box('metal', u, H / 2, .06, .05, H, .13, PALE); o.box('metal', u, H / 2, .13, .2, H, .03, PALE); } o.box('metal', (lo + hi) / 2, base + .08, .03, hi - lo, .16, .07, IRON); o.box('metal', (lo + hi) / 2, 5.0, .07, hi - lo, .05, .15, PALE); o.box('metal', (lo + hi) / 2, 5.0, .15, hi - lo, .18, .03, PALE);
  const flipU = (o.p(1, 0, 0)[0] - o.p(0, 0, 0)[0]) + (o.p(1, 0, 0)[2] - o.p(0, 0, 0)[2]), stand = (a, b, d) => flipU > 0 ? w.stand(x, y, dx, dz, a, b, d) : w.stand(x, y, dx, dz, -b, -a, d);
  const mark = k => w.decor.set(`${x},${y},${dx},${dz}`, k), r = Math.random(), v = .2, Y = y => base + y;
  // Runs along it, over your head. They are what makes the bare places look bare on purpose
  if (hi - lo > 4.2) { const l = hi - lo, m = (lo + hi) / 2; o.tube('metal', m, Y(2.72), .24, .085, l, 'u', GREEN, 9, .085, false); o.tube('metal', m, Y(2.94), .2, .05, l, 'u', STEEL, 7, .05, false); o.tube('metal', m, Y(3.08), .2, .035, l, 'u', RED, 6, .035, false); for (const u of [-1.25, 1.25]) o.box('metal', u, Y(2.9), .17, .06, .56, .28, IRON); if (r < .5) { o.flange(.3, Y(2.72), .24, .085, 'u', GREEN); o.wheel(.62, Y(2.72), .24, .13, 'v', RED, .2); } }
  const post = w.stations?.get(x * w.n + y); if (post && post[0] === dx && post[1] === dz) {      // yours. A plate to stand in front of, and a lamp to do it by
    mark('station'); stand(-.95, .95, .2); o.box('metal', 0, Y(1.45), .03, 1.9, 1.75, .05, STEEL); o.box('metal', 0, Y(1.45), .06, 1.76, 1.61, .02, GREEN); o.panel(4, -.66, Y(1.95), .1, .3, .42, .03); o.gauge(.64, Y(1.98), .1, .14); lampOver(o, 0, Y(2.42), .44, 1.3, .44); for (let i = 0; i < 12; i++) o.box('metal', -1.1 + i * .2, base + .012, .62, .2, .012, .1, i & 1 ? YELLOW : DARK);
  } else if (r < .2) {                                                          // a riser as thick as you are, and its smaller relations
    mark('riser'); stand(-.78, .08, .93); stand(.08, 1.01, .68); stand(1.66, 1.84, .28); o.tube('metal', -.35, H / 2, .52, .4, H, 'y', PALE, 20, .4, false); for (const q of [1.1, 3.9, 6.6]) o.flange(-.35, Y(q), .52, .4, 'y', PALE, 12); o.pipe('metal', [[.5, base, .34], [.5, Y(1.9), .34], [.5, Y(1.9), .8], [.5, Y(2.5), .8], [.5, H, .8]], .15, GREEN, { sides: 12 }); o.flange(.5, Y(.7), .34, .15, 'y', GREEN, 8); o.wheel(.5, Y(1.35), .34, .24, 'v', RED, .34); o.tube('metal', .95, H / 2, .2, .055, H, 'y', RED, 8, .055, false); o.tube('metal', 1.75, H / 2, .2, .08, H, 'y', STEEL, 8, .08, false);
  } else if (r < .36) {                                                  // somebody used to sit here and watch this
    mark('panel'); stand(-1, 1, .5); o.box('metal', 0, Y(.06), .22, 1.95, .12, .5, IRON); o.panel(0, -.48, Y(1.12), .46, .9, 1.9, .46); o.panel(pick([1, 2]), .48, Y(1.12), .46, .9, 1.9, .46); for (const u of [-.7, -.2, .3, .75]) o.tube('metal', u, Y(2.4), .22, .035, .72, 'y', STEEL, 6, .035, false); lampOver(o, 0, Y(2.32), .5, 1.5, .5, Y(2.08));
  } else if (r < .5) {                                                   // valve chest
    mark('manifold'); stand(-1.5, 1.5, .62); o.tube('metal', 0, Y(.72), .4, .19, 2.9, 'u', PALE, 16); for (const s of [-1, 1]) o.flange(s * 1.42, Y(.72), .4, .19, 'u', PALE, 8);
    for (let i = 0; i < 4; i++) { const u = -1.05 + i * .7, c = [GREEN, RED, STEEL, BLUE][i]; o.pipe('metal', [[u, Y(.72), .4], [u, Y(1.75), .4], [u, Y(1.75), .16], [u, Y(2.72), .16]], .085, c, { sides: 10, R: .16 }); o.tube('metal', u, Y(1.22), .4, .13, .26, 'y', c, 12); o.wheel(u, Y(1.22), .46, .17, 'v', i === 2 ? YELLOW : RED, .26); } for (const u of [-.7, .7]) { o.gauge(u, Y(1.98), .3, .12); o.tube('gloss', u, Y(1.98), .14, .018, .28, 'v', BRASS, 6); }
  } else if (r < .6) {                                                   // fire point
    mark('fire'); stand(-.95, 1.2, .38); o.panel(5, -.5, Y(1.3), .24, .72, .95, .22, RED); o.box('metal', .45, Y(1.35), .1, .5, .7, .16, RED); o.ring('metal', .45, Y(1.35), .24, .22, .05, 'v', DARK, 18, 6); o.ring('metal', .45, Y(1.35), .27, .13, .045, 'v', DARK, 14, 6); o.tube('gloss', 1.1, Y(.42), .22, .09, .62, 'y', RED, 12); o.tube('gloss', 1.1, Y(.78), .22, .035, .12, 'y', DARK, 7);
  } else if (r < .72) {                                                  // boxes that somebody added later, and the wiring that went with them
    mark('boxes'); stand(-1.15, 1.2, .28); for (const [u, yy, a, b, c] of [[-.9, 1.6, .42, .55, STEEL], [-.3, 1.42, .3, .38, PALE], [.4, 1.7, .55, .7, PALE], [1, 1.25, .28, .3, YELLOW]]) { o.box('metal', u, Y(yy), .13, a, b, .2, c); o.box('metal', u, Y(yy), .235, a * .86, b * .88, .015, c); o.pipe('metal', [[u, Y(yy) + b / 2, .1], [u, Y(2.4) - (u + 1) * .05, .1], [u + .3, Y(2.4) - (u + 1) * .05, .1], [u + .3, Y(3), .1]], .02, STEEL, { sides: 5 }); } o.panel(4, .4, Y(1.7), .25, .34, .5, .02);
  } else if (r < .82) {                                                  // air has to come from somewhere
    mark('duct'); o.box('metal', 0, Y(3.5), .42, 1.1, H - base - 2.2 > 0 ? 2.6 : 2, .7, GALV); o.box('metal', 0, Y(2.1), .42, 1.3, .1, .85, GALV); for (let i = 0; i < 6; i++) o.box('metal', 0, Y(2.32 + i * .1), .785, .9, .05, .03, DARK, 1, 1, .4); w.vents.push({ x: X + dx * (RE - .5), z: Z + dz * (RE - .5), cell: x * w.n + y, dx, dz });
  } else if (r < .9) { stand(-1.87, -1.63, .34); stand(1.72, 1.88, .27); o.tube('metal', -1.75, H / 2, .22, .11, H, 'y', LAG, 10, .11, false); o.tube('metal', 1.8, H / 2, .2, .07, H, 'y', RED, 8, .07, false); o.panel(4, .1, Y(1.75), .03, .42, .62, .02); }
}
/** back: how far behind it there is something to be screwed to. foot: or what it stands on. */
/** The strip lamp somebody screwed over the panel so they could read it. Lit by hand: it is on, or it was. */
function lampOver(o, u, y, v, len, back = .36, foot = 0) { o.box('metal', u, y, v, len + .14, .07, .2, STEEL); o.box('glow', u, y - .05, v, len, .035, .12, WHITE); for (const s of [-1, 1]) { o.box('metal', u + s * len / 2, y + .02, v - back / 2, .03, .03, back, IRON); if (foot) o.box('metal', u + s * len / 2, (y + foot) / 2, v - .26, .03, y - foot + .04, .03, IRON); } }

/* ═════════════════════════════ UPSTAIRS ═════════════════════════════ */
/** A cell of gallery: what you stand on, what stops you falling off it, and what it stands on. */
export function gallery(w, G, x, y, X, Z, zone) {
  const h = 2.5, id = x * w.n + y, plant = zone === 6, o0 = local(G, X, Z, [0, 1]), uv = s => [(X - h) / s, -(Z + h) / s, (X + h) / s, -(Z - h) / s], top = (key, yy, s) => G(key).quad([X - h, yy, Z + h], [X + h, yy, Z + h], [X + h, yy, Z - h], [X - h, yy, Z - h], [0, 1, 0], uv(s));
  if (plant) top('grate', RISE, .6); else top('floor1', RISE, 2); G('metal').quad([X - h, RISE - .16, Z - h], [X + h, RISE - .16, Z - h], [X + h, RISE - .16, Z + h], [X - h, RISE - .16, Z + h], [0, -1, 0], undefined, plant ? DARK : WOOD);
  if (plant) for (const u of [-1.25, 1.25]) o0.box('metal', u, RISE - .19, 0, .12, .16, 5, IRON);
  const open = DIRS.map((_, d) => !!(w.rim[id] >> d & 1)), sides = open.filter(Boolean).length;
  DIRS.forEach((f, d) => {
    if (!open[d]) return; const o = local(G, X, Z, f), k = w.level[(x + f[0]) * w.n + y + f[1]]; if (k >= STAIRS) return flank(o, h, plant);
    if (plant) { o.box('metal', 0, RISE - .13, h - .05, 5, .27, .1, IRON); o.box('metal', 0, RISE - .26, h - .1, 5, .03, .2, IRON); o.rail(-h, h, h - .06, RISE); } else { o.box('gloss', 0, RISE - .16, h - .06, 5, .34, .14, WOOD); o.box('gloss', 0, RISE - .33, h + .02, 5, .03, .03, BRASS); balustrade(o, h); }
    if (sides === 1) (plant ? bay : booth)(o, h, x * 3 + y * 7, w); else flank(o, h, plant);
  });
}
/** Where the gallery turns a corner it is boxed in down to the deck. */
function flank(o, h, plant) {
  if (plant) { o.box('metal', 0, RISE / 2 - .1, h - .12, 5, RISE - .2, .06, GREEN); for (const u of [-2.4, -.8, .8, 2.4]) o.box('metal', u, RISE / 2 - .1, h - .06, .09, RISE - .2, .1, IRON); o.box('metal', 0, .09, h - .06, 5, .18, .08, DARK); for (const [u, r, c] of [[-1.7, .07, RED], [-1.45, .05, STEEL], [1.5, .1, PALE]]) o.tube('metal', u, RISE / 2 - .1, h - .02, r, RISE - .3, 'y', c, 9, r, false); o.box('metal', 0, 1.5, h - .03, .62, .8, .14, STEEL); o.box('metal', 0, 1.5, h + .045, .52, .7, .012, PALE); }
  else { o.box('gloss', 0, RISE / 2 - .05, h - .1, 5, RISE - .1, .06, WOOD); for (const u of [-1.66, 0, 1.66]) { o.box('gloss', u, 1.7, h - .05, 1.4, 1.9, .05, WOOD); o.box('gloss', u, 1.7, h - .025, 1.2, 1.7, .03, PLUSH); } o.box('gloss', 0, .12, h - .05, 5, .24, .08, DARK); }
}
/** Under the gallery, between two columns: the panels, and behind them where the light doesn't go. */
function bay(o, h, k, w) {
  const d = 1.75, back = h - d, y1 = RISE - .28; o.box('metal', 0, y1 / 2, back - .03, 5, y1, .06, BLACK); for (const s of [-1, 1]) { o.box('metal', s * (h - .03), y1 / 2, h - .16, .06, y1, .3, PALE); o.box('metal', s * (h - .1), y1 / 2, h - .05, .18, y1, .05, PALE); o.beam('metal', [s * (h - .1), y1 - .75, h - .1], [s * (h - .85), y1, h - .1], .07, .07, PALE); }
  o.box('metal', 0, .1, h - .62, 4.7, .2, 1.05, IRON); const kind = k % 4;
  o.tube('metal', 0, y1 - .22, back + .3, .16, 5, 'u', LAG, 12, .16, false); o.tube('metal', 0, y1 - .5, back + .22, .07, 5, 'u', RED, 8, .07, false); for (const u of [-1.25, 1.25]) o.box('metal', u, y1 - .22, back + .4, .05, .68, .82, IRON); o.tube('metal', 0, y1 - .16, back + .7, .08, 5, 'u', STEEL, 8, .08, false);
  if (kind < 2) { // the instruments
    for (const [u, id] of kind ? [[-1.35, 2], [-.4, 0], [.55, 0]] : [[-.95, 0], [0, 0], [.95, 1]]) o.panel(id, u, 1.2, h - .32, .9, 1.95, .55); lampOver(o, kind ? -.4 : 0, 2.42, h - .28, 1.7, .36, 2.19);
    for (const u of [-1.9, -1.7, 1.85]) o.pipe('metal', [[u, .2, h - .5], [u, 1.2, h - .5], [u + .12, 1.2, h - .9], [u + .12, y1 + .13, h - .9]], .05, pick([STEEL, RED, GREEN]), { sides: 7 }); if (kind) { o.panel(5, 1.72, 1.35, h - .22, .55, .85, .25, RED); o.tube('metal', 1.72, 2.3, h - .4, .05, 1.1, 'y', RED, 8); }
  } else if (kind === 2) { // pumps, in a row, all the same but one
    for (let i = 0; i < 3; i++) { const u = -1.5 + i * 1.5, c = i === 1 ? BLUE : GREEN; o.tube('metal', u, .62, h - .72, .26, .62, 'v', c, 16); for (let j = 0; j < 5; j++) o.tube('metal', u, .62, h - .96 + j * .11, .285, .02, 'v', c, 14); o.box('metal', u, .29, h - .72, .42, .2, .5, IRON); o.tube('metal', u, .62, h - .3, .2, .2, 'v', IRON, 14); o.pipe('metal', [[u, .62, h - .28], [u, 1.5, h - .28], [u, 1.5, h - .9], [u, y1 + .13, h - .9]], .1, i === 1 ? RED : STEEL, { sides: 10 }); o.flange(u, 1.05, h - .28, .1, 'y', STEEL, 6); o.wheel(u, 1.3, h - .26, .16, 'v', RED, .2); } o.gauge(-.75, 1.75, h - .74, .13); o.gauge(.75, 1.75, h - .74, .13); o.pipe('metal', [[-1.5, 1.75, h - .8], [1.5, 1.75, h - .8]], .035, BRASS, { sides: 6 });
  } else { // tanks, with a number on
    for (const u of [-1.15, 1.15]) { o.tube('metal', u, 1.25, h - .85, .78, 2.1, 'y', LAG, 22); o.tube('metal', u, 2.38, h - .85, .78, .18, 'y', LAG, 22, .5); for (const q of [.55, 1.3, 2.05]) o.ring('metal', u, q, h - .85, .785, .018, 'y', IRON, 22, 4); o.pipe('metal', [[u, .5, h - .1], [u, 1.9, h - .1]], .02, CHROME, { sides: 6 }); o.panel(4, u + .02, 1.55, h - .055, .3, .44, .03); o.wheel(u + .45, .42, h - .2, .13, 'v', RED, .15); } o.box('metal', 0, .6, h - .5, .09, .84, .09, IRON); o.box('metal', 0, 1.3, h - .5, .42, .62, .25, STEEL); o.gauge(0, 1.4, h - .36, .13);
  }
}
const spindle = (o, u, y, v, h) => { o.tube('gloss', u, y + h * .22, v, .02, h * .44, 'y', BRASS, 7, .035); o.tube('gloss', u, y + h * .7, v, .035, h * .52, 'y', BRASS, 7, .018); };
function balustrade(o, h) { for (let i = 0; i < 20; i++) spindle(o, -h + .125 + i * .25, RISE, h - .06, .98); o.box('gloss', 0, RISE + 1.02, h - .06, 5, .07, .13, WOOD); for (const s of [-1, 1]) o.box('gloss', s * (h - .06), RISE + .54, h - .06, .12, 1.1, .14, WOOD); }
/** Under the lounge's gallery: seats let into the panelling, where you could be sat a long time before anybody noticed. */
function booth(o, h) {
  const d = 1.5, back = h - d; o.box('gloss', 0, RISE / 2 - .05, back - .03, 5, RISE - .1, .06, WOOD); for (const s of [-1, 1]) { o.box('gloss', s * (h - .08), RISE / 2 - .05, h - d / 2 - .02, .16, RISE - .1, d - .08, WOOD); o.tube('gloss', s * (h - .1), RISE / 2, h - .1, .11, RISE - .3, 'y', BRASS, 12); }
  o.box('solid', 0, .25, back + .36, 4.6, .42, .66, PLUSH); o.box('solid', 0, .5, back + .38, 4.6, .12, .7, PLUSH, .99, .92); o.box('solid', 0, 1.02, back + .1, 4.6, .95, .16, PLUSH, 1, .7); for (let u = -1.9; u < 2; u += .76) o.tube('solid', u, 1.1, back + .19, .022, .03, 'v', BRASS, 6); o.box('gloss', 0, 1.62, back + .06, 4.6, .06, .12, BRASS);
  // A low front to it either side of the table, because that is where you are stopped, and you ought to be able to see by what
  for (const q of [-1, 1]) { o.box('gloss', q * 1.52, .31, h - .1, 1.36, .62, .06, WOOD); o.box('gloss', q * 1.52, .33, h - .06, 1.1, .36, .03, PLUSH); o.box('gloss', q * 1.52, .64, h - .1, 1.4, .04, .12, BRASS); o.tube('gloss', q * .84, .36, h - .1, .045, .72, 'y', BRASS, 9); }
  o.box('gloss', 0, .72, back + 1.02, 1.5, .05, .62, WOOD); o.tube('gloss', 0, .36, back + 1.02, .05, .7, 'y', BRASS, 8); o.tube('gloss', .35, .8, back + 1.02, .035, .1, 'y', CHROME, 8); for (const s of [-1, 1]) { o.tube('gloss', s * 1.4, 2.05, back + .1, .05, .14, 'v', BRASS, 8); o.tube('glow2', s * 1.4, 2.12, back + .2, .07, .16, 'y', WHITE, 9, .1); }
}
/** The bulkhead behind a gallery, below the floor of it. Nobody is supposed to see it, so it is only finished off. */
export function skirts(w, G, x, y, dx, dz) { const o = local(G, w.w(x) + dx * w.reach, w.w(y) + dz * w.reach, [-dx, -dz]); o.face('metal', -2.5, 2.5, 0, RISE, 0, undefined, DARK); }

/** A flight of stairs, going up towards f. */
export function flight(w, G, x, y, X, Z, zone, f) {
  const plant = zone === 6, o0 = local(G, X, Z, f), side = s => { const q = o0.p(s * 5, 0, 0); return w.isWall(Math.round(q[0] / 5), Math.round(q[2] / 5)) ? (plant ? 1.72 : 1.95) : 2.36; }, wl = side(-1), wr = side(1), mid = (wr - wl) / 2;        // as wide as there is room for: what you can see is what stops you
  const o = o0.at(mid, 0), n = TREADS, run = 4.6 / n, r = RISE / n, W = (wl + wr) / 2, v0 = -2.3, line = t => [v0 + 4.6 * t, RISE * t];
  for (let i = 0; i < n; i++) { const v = v0 + (i + .5) * run, yy = (i + 1) * r; if (plant) { o.top('grate', -W, W, v - run / 2 - .02, v + run / 2, yy, [0, 0, W * 2.5, run * 2.5]); o.box('metal', 0, yy - .026, v - run / 2, W * 2, .06, .035, YELLOW); o.box('metal', 0, yy - .035, v + run / 2 - .02, W * 2, .05, .02, IRON); } else { o.box('solid', 0, yy - .025, v, W * 2, .05, run + .04, PLUSH); o.box('gloss', 0, yy - .13, v - run / 2 + .02, W * 2, .2, .02, WOOD); o.box('gloss', 0, yy - .012, v - run / 2 - .02, W * 2, .03, .03, BRASS); } }
  for (const s of [-1, 1]) {
    { const a = o0.p(s * ((s < 0 ? wl : wr) - .02), 0, -2.5), b = o0.p(s * 2.5, 0, 2.5), l = w.stands.get(x * w.n + y) || []; l.push([Math.min(a[0], b[0]), Math.max(a[0], b[0]), Math.min(a[2], b[2]), Math.max(a[2], b[2])]); w.stands.set(x * w.n + y, l); }                 // you hold on to the rail; you don't go through it
    const u = s * (W + .05), a = [u, .02, v0 - .16], b = [u, RISE - .02, 2.3 + .04]; o.beam(plant ? 'metal' : 'gloss', a, b, plant ? .06 : .1, plant ? .34 : .5, plant ? STEEL : WOOD); o.box('metal', u, .06, v0 - .12, .3, .12, .5, IRON);
    const R = (t, up) => { const [v, yy] = line(t); return [u, yy + up, v]; };
    if (plant) { o.pipe('gloss', [[u, .06, v0 - .22], [u, 1.02, v0 - .22], R(.06, 1.02), R(1, 1.04), [u, RISE + 1.04, 2.5]], .027, YELLOW, { sides: 9, R: .16 }); o.pipe('gloss', [[u, .56, v0 - .22], R(.02, .56), R(1, .56), [u, RISE + .56, 2.5]], .02, YELLOW, { sides: 8, R: .1 }); o.tube('gloss', u, RISE + .52, 2.46, .024, 1.06, 'y', YELLOW, 8); for (const t of [.2, .42, .64, .86]) { const [v, yy] = line(t); o.tube('gloss', u, yy + .55, v, .022, 1.02, 'y', YELLOW, 8); } }
    else { for (let i = 0; i < n; i++) { const [v, yy] = line((i + .5) / n); spindle(o, u, yy + .12, v, .86); } o.beam('gloss', R(0, 1.02), R(1, 1.02), .13, .08, WOOD); o.box('gloss', u, .62, v0 - .06, .2, 1.24, .2, WOOD); o.tube('gloss', u, 1.3, v0 - .06, .1, .16, 'y', BRASS, 12, .04); }
  }
  if (plant) { // and under them, what there was nowhere else for
    for (const u of [-1.2, -.5]) { o.tube('metal', u, .46, 1.5, .29, .88, 'y', u < -1 ? BLUE : RED, 18); for (const q of [.2, .48, .74]) o.ring('metal', u, q, 1.5, .292, .014, 'y', IRON, 18, 4); } o.box('metal', .8, .3, 1.55, .9, .6, .7, GREEN); o.box('metal', .8, .64, 1.55, .94, .06, .74, IRON); o.pipe('metal', [[1.35, .02, -.6], [1.35, .5, -.6], [-1.3, .5, -.6], [-1.3, .02, -.6]], .07, STEEL, { sides: 8 }); o.tube('metal', 0, .12, .5, .09, 3.4, 'u', PALE, 10);
  } else o.box('gloss', 0, .8, 1.2, W * 2 - .2, 1.6, 2, WOOD);
}

/* ═════════════════════════════ MACHINERY ═════════════════════════════ */
export function machine(w, G, x, y, X, Z, p, turn) {
  if (p === PROP.ENGINE) return engine(w, G, x, y, X, Z, DIRS[turn]); const o = local(G, X, Z, turn ? [0, 1] : [1, 0]), H = w.CFG.CEILINGS[6], mate = s => { const q = o.p(s * 5, 0, 0), i = Math.round(q[0] / 5), j = Math.round(q[2] / 5); return w.prop[i * w.n + j] >= PROP.BOILER; };
  o.box('metal', 0, .07, 0, 4.7, .14, 3.7, IRON);                       // the bed it stands on
  for (const s of [-1, 1]) hazard(o, -2.35, 2.35, s < 0 ? -1.985 : 1.865, s < 0 ? -1.865 : 1.985, .012);
  if (p === PROP.BOILER) {
    const R = 1.32, yy = 1.85; o.tube('metal', 0, yy, 0, R, 3.7, 'u', IRON, 32, R, false); for (const s of [-1, 1]) { for (const [a, r] of [[1.85, R], [1.98, R * .93], [2.08, R * .75], [2.14, R * .45]]) o.tube('metal', s * (a - .05), yy, 0, r, .1, 'u', IRON, 30); o.tube('metal', s * 2.16, yy - .1, 0, .3, .12, 'u', STEEL, 18); for (let i = 0; i < 10; i++) { const q = i / 10 * 6.283; o.tube('gloss', s * 2.23, yy - .1 + Math.cos(q) * .24, Math.sin(q) * .24, .022, .05, 'u', STEEL, 6); } }
    for (const u of [-1.55, -.55, .45, 1.45]) { o.ring('metal', u, yy, 0, R + .012, .032, 'u', BLACK, 32, 4); for (let i = 0; i < 22; i++) { const q = i / 22 * 6.283; o.tube('metal', u + .1, yy + Math.cos(q) * (R + .012), Math.sin(q) * (R + .012), .024, .024, 'u', STEEL, 4); } } for (const u of [-1.3, 1.3]) { o.box('metal', u, .55, 0, .34, .9, 2.3, RED); o.box('metal', u, .95, 0, .5, .1, 2.1, IRON); }
    o.tube('metal', -.7, yy + R + .12, 0, .34, .4, 'y', IRON, 20); o.flange(-.7, yy + R + .32, 0, .34, 'y', STEEL, 12); o.pipe('metal', [[-.7, yy + R + .3, 0], [-.7, 4.5, 0], [-.7, 4.5, -1.5], [-.7, H, -1.5]], .24, LAG, { sides: 14 }); for (const u of [.35, .95]) { o.tube('metal', u, yy + R + .2, 0, .1, .5, 'y', BRASS, 12); o.tube('metal', u, yy + R + .55, 0, .15, .28, 'y', BRASS, 12, .09); o.pipe('metal', [[u, yy + R + .4, 0], [u, yy + R + .4, .8], [u, H, .8]], .06, STEEL, { sides: 8 }); }
    for (const s of [-1, 1]) { const f = s > 0 ? o : local(G, X, Z, turn ? [0, -1] : [-1, 0]); f.gauge(.3, 2.2, 1.42, .17); f.gauge(.72, 2.1, 1.44, .13); f.pipe('metal', [[.3, 2, 1.38], [.3, 1.4, 1.42], [.72, 1.4, 1.42], [.72, 1.95, 1.4]], .02, BRASS, { sides: 5 }); f.pipe('metal', [[-2.1, .1, 1.6], [-2.1, .5, 1.6], [2.1, .5, 1.6], [2.1, .1, 1.6]], .1, GREEN, { sides: 10 }); f.pipe('metal', [[-1.6, .5, 1.6], [-1.6, 1.2, 1.6], [-1.6, 1.2, 1.1]], .1, GREEN, { sides: 10 }); f.wheel(-1.6, .85, 1.62, .2, 'v', RED, .2); f.flange(-.4, .5, 1.6, .1, 'u', GREEN, 6); f.flange(1.1, .5, 1.6, .1, 'u', GREEN, 6); f.panel(4, -.35, 1.95, 1.36, .4, .58, .03); }
  } else if (p === PROP.PUMPS) {
    for (const s of [-1, 1]) for (const u of [-1.15, 1.15]) {
      const f = local(G, X, Z, turn ? [0, s] : [s, 0]), c = pick([GREEN, BLUE, GREEN, PALE]); f.box('metal', u, .22, .95, 1.9, .18, .85, STEEL); f.tube('metal', u - .42, .68, .95, .33, .86, 'u', c, 20); for (let i = 0; i < 8; i++) f.tube('metal', u - .78 + i * .1, .68, .95, .355, .022, 'u', c, 18); f.box('metal', u - .42, 1.06, .95, .34, .2, .28, c); f.tube('metal', u - .92, .68, .95, .3, .1, 'u', IRON, 18, .22); f.tube('metal', u + .14, .68, .95, .06, .3, 'u', CHROME, 10); f.tube('metal', u + .14, .68, .95, .16, .12, 'u', YELLOW, 14);
      f.tube('metal', u + .5, .68, .95, .36, .3, 'u', IRON, 22); f.tube('metal', u + .72, .68, .95, .2, .2, 'u', IRON, 16); f.flange(u + .84, .68, .95, .15, 'u', IRON, 8); f.pipe('metal', [[u + .5, .95, .95], [u + .5, 1.65, .95], [u + .5, 1.65, .25], [u + .5, 2.45, .25]], .13, c === PALE ? RED : STEEL, { sides: 12 }); f.flange(u + .5, 1.18, .95, .13, 'y', STEEL, 8); f.wheel(u + .5, 1.42, .98, .19, 'v', RED, .24); f.gauge(u + .16, 1.42, 1.0, .1); f.tube('gloss', u + .16, 1.09, .98, .016, .56, 'y', BRASS, 6); f.pipe('metal', [[u + .84, .68, .95], [u + 1.05, .68, .95], [u + 1.05, .3, .95], [u + 1.05, .3, .1]], .12, STEEL, { sides: 10 });
    }
    o.tube('metal', 0, 2.5, .25, .2, 4.6, 'u', RED, 16); o.tube('metal', 0, 2.5, -.25, .2, 4.6, 'u', RED, 16); for (const u of [-2.2, 0, 2.2]) { o.box('metal', u, 1.35, 0, .1, 2.7, .1, IRON); o.box('metal', u, 2.24, 0, .1, .1, 1.1, IRON); } for (const u of [-1.7, .1, 1.55]) o.flange(u, 2.5, .25, .2, 'u', RED, 8); o.pipe('metal', [[1.2, 2.5, .25], [1.2, 3.6, .25], [.2, 3.6, .25], [.2, 5.4, .25], [.2, 5.4, 1.2], [.2, H, 1.2]], .16, RED, { sides: 12 }); o.pipe('metal', [[-1.2, 2.5, -.25], [-1.2, 4.9, -.25], [-1.2, 4.9, -1.2], [-1.2, H, -1.2]], .13, STEEL, { sides: 10 }); for (const s of [-1, 1]) o.at(0, 0).rail(-2.3, 2.3, s * 1.82, 0, false);
  } else if (p === PROP.COOLER) {
    for (const v of [-.92, .92]) for (const [yy, c, r] of [[.78, GREEN, .5], [2.0, PALE, .5], [3.1, GREEN, .42]]) {
      o.tube('metal', 0, yy, v, r, 3.5, 'u', c, 24); for (const s of [-1, 1]) { o.flange(s * 1.72, yy, v, r, 'u', c, 14); o.tube('metal', s * 1.94, yy, v, r, .34, 'u', c, 22); o.tube('metal', s * 2.14, yy, v, r * .8, .1, 'u', c, 22); o.box('metal', s * 1.05, yy - r - .06, v, .16, .26, r * 1.5, IRON); }
      for (const u of [-.55, .6]) o.ring('metal', u, yy, v, r + .008, .016, 'u', STEEL, 24, 4);
    }
    for (const s of [-1, 1]) for (const u of [-1.25, 1.25]) o.box('metal', u, 1.6, s * 1.55, .1, 3.2, .1, IRON); for (const u of [-1.25, 1.25]) for (const yy of [1.38, 2.55]) o.box('metal', u, yy, 0, .12, .1, 3.2, IRON);
    for (const s of [-1, 1]) { const f = local(G, X, Z, turn ? [0, s] : [s, 0]); f.pipe('metal', [[-1.5, .78, 1.42], [-1.5, .78, 1.62], [-1.5, 2, 1.62], [-1.5, 2, 1.4]], .12, RED, { sides: 12, R: .22 }); f.pipe('metal', [[1.5, 2, 1.4], [1.5, 2, 1.64], [1.5, 3.1, 1.64], [1.5, 3.1, 1.3]], .12, STEEL, { sides: 12, R: .22 }); f.flange(-1.5, 1.4, 1.62, .12, 'y', RED, 8); f.wheel(1.5, 2.55, 1.66, .2, 'v', RED, .18); f.gauge(-.2, 1.42, 1.54, .14); f.gauge(.2, 1.42, 1.54, .14); f.pipe('metal', [[-1.25, 1.36, 1.54], [1.25, 1.36, 1.54]], .025, BRASS, { sides: 6 }); f.panel(4, .55, 2.05, 1.45, .3, .42, .03); }
    o.pipe('metal', [[-.6, 3.5, .9], [-.6, 4.4, .9], [-.6, 4.4, -1], [-.6, H, -1]], .17, STEEL, { sides: 12 }); o.pipe('metal', [[.7, 3.5, -.9], [.7, 5.2, -.9], [.7, 5.2, 1.2], [.7, H, 1.2]], .13, GREEN, { sides: 10 });
  } else if (p === PROP.BOTTLES) {
    for (const v of [-.86, .86]) for (const u of [-1.5, 0, 1.5]) { const c = u ? GREEN : BLUE, h = u ? 3.4 : 3.7; o.tube('metal', u, h / 2 + .3, v, .62, h, 'y', c, 24, .62, false); o.tube('metal', u, h + .42, v, .62, .26, 'y', c, 24, .4); o.tube('metal', u, h + .62, v, .4, .16, 'y', c, 20, .14); o.tube('metal', u, .3, v, .5, .3, 'y', IRON, 20, .62); o.tube('gloss', u, h + .8, v, .055, .26, 'y', BRASS, 10); o.wheel(u, h + .86, v, .13, 'y', RED, .14); for (const q of [1.1, 2.7]) o.ring('metal', u, q, v, .632, .022, 'y', IRON, 24, 4); if (v > 0) o.gauge(u, 1.95, v + .66, .12); }
    o.at(0, 0).pipe('metal', [[-1.5, 4.5, -.86], [-1.5, 4.75, 0], [1.5, 4.75, 0], [1.5, 4.5, .86]], .045, STEEL, { sides: 7 }); o.pipe('metal', [[0, 4.75, 0], [0, 6.4, 0], [0, 6.4, 1.2], [0, H, 1.2]], .08, STEEL, { sides: 9 }); for (const s of [-1, 1]) { o.box('metal', 0, 1.1, s * 1.52, 4.5, .1, .05, YELLOW); o.box('metal', 0, 2.7, s * 1.52, 4.5, .1, .05, YELLOW); for (const u of [-2.2, -.75, .75, 2.2]) o.box('metal', u, 1.5, s * 1.55, .09, 3, .09, IRON); } const b = local(G, X, Z, turn ? [0, -1] : [-1, 0]); for (const u of [-1.5, 0, 1.5]) b.gauge(u, 1.95, 1.52, .12); b.panel(4, .75, 1.7, 1.62, .34, .5, .03); o.panel(4, -.75, 1.7, 1.62, .34, .5, .03);
  } else { // switchboard: the same on both sides, as if one of them were the back
    o.box('metal', 0, 1.3, 0, 4.4, 2.35, 1.5, PALE); o.box('metal', 0, 2.52, 0, 4.5, .1, 1.6, IRON); for (const s of [-1, 1]) { const f = local(G, X, Z, turn ? [0, s] : [s, 0]); [0, 2, 3, 1].forEach((id, i) => f.panel(s > 0 ? id : [2, 3, 0, 2][i], -1.62 + i * 1.08, 1.32, .8, .98, 2.1, .06)); lampOver(f, -1, 2.68, .82, 1.5, .36, 2.56); f.rail(-2.1, 2.1, 1.05, 0, false); }
    for (const u of [-1.6, -.5, .7, 1.7]) { o.box('metal', u, 3.4, 0, .5, 1.7, .3, GALV); for (let i = 0; i < 3; i++) o.pipe('metal', [[u - .14 + i * .14, 4.25, 0], [u - .14 + i * .14, 5.4, 0], [u - .14 + i * .14, 6, .75], [u - .14 + i * .14, H, .75]], .035, i & 1 ? DARK : BLACK, { sides: 5 }); } o.box('metal', 0, 4.3, 0, 4.9, .1, .8, GALV); o.box('metal', 0, 4.42, .4, 4.9, .16, .02, GALV); o.box('metal', 0, 4.42, -.4, 4.9, .16, .02, GALV);
  }
  if (mate(1)) { o.pipe('metal', [[1.9, .3, .55], [3.1, .3, .55]], .09, STEEL, { sides: 8 }); o.pipe('metal', [[1.9, .3, -.55], [3.1, .3, -.55]], .12, GREEN, { sides: 9 }); }
}

/** Two cylinders of the main engine. It comes up through the gallery, and the gallery goes round it. */
function engine(w, G, x, y, X, Z, f) {
  const o = local(G, X, Z, f), Y = RISE, H = w.CFG.CEILINGS[6], next = s => { const q = o.p(s * 5, 0, 0); return w.prop[Math.round(q[0] / 5) * w.n + Math.round(q[2] / 5)] === PROP.ENGINE; }, lo = next(-1) ? -2.5 : -2.1, hi = next(1) ? 2.5 : 2.1, L = hi - lo, m = (lo + hi) / 2, last = !next(-1) || !next(1), C = pick([BLACK, BLACK, IRON]);
  // Bed, crankcase, and a door to every crank
  o.box('metal', m, Y + .2, -.2, L + .04, .4, 4.1, IRON); o.box('metal', m, Y + .98, -.3, L, 1.2, 3.3, C); o.box('metal', m, Y + 1.63, -.3, L + .06, .12, 3.6, IRON); o.box('metal', m, Y + .43, 1.5, L + .02, .06, .55, STEEL);
  for (const u of [-1.25, 1.25]) {
    const c = o.at(u, 0); c.box('metal', 0, Y + 1, 1.4, 1.75, .96, .12, C); c.box('metal', 0, Y + 1, 1.48, 1.5, .76, .06, IRON); for (let i = 0; i < 12; i++) { const s = i < 5 ? [-.68 + i * .34, .32] : i < 10 ? [-.68 + (i - 5) * .34, -.32] : [i === 10 ? -.7 : .7, 0]; c.tube('gloss', s[0], Y + 1 + s[1], 1.52, .028, .05, 'v', STEEL, 6); } c.tube('gloss', .32, Y + 1, 1.55, .02, .3, 'u', CHROME, 6); c.tube('metal', -.3, Y + 1, 1.53, .16, .06, 'v', BRASS, 14);
    // Cylinder, head, and the box over the rockers, held down by nuts the size of your fist
    c.box('metal', 0, Y + 2.05, -.35, 2.1, .75, 2.5, C, .97, .94); c.box('metal', 0, Y + 2.46, -.35, 2.16, .1, 2.5, IRON); c.box('metal', 0, Y + 2.95, -.35, 1.98, .9, 2.2, BLACK, .9, .78); c.box('metal', 0, Y + 3.42, -.35, 1.72, .1, 1.72, IRON); c.tube('metal', 0, Y + 3.5, -.35, .5, .16, 'y', BLACK, 20); for (let i = 0; i < 8; i++) { const q = i / 8 * 6.283; c.tube('gloss', Math.cos(q) * .4, Y + 3.6, -.35 + Math.sin(q) * .4, .042, .12, 'y', STEEL, 6); }
    for (const s of [-1, 1]) { for (const v of [.86, -.1, -1.4]) c.tube('gloss', s * .98, Y + 2.56, v, .05, .14, 'y', STEEL, 6); c.box('metal', s * .72, Y + 2.95, .66, .16, .8, .08, IRON, 1, 1, .24); } c.box('metal', 0, Y + 2.92, .72, .9, .5, .06, IRON, 1, 1, .24); c.tube('gloss', 0, Y + 2.92, .8, .018, .4, 'u', CHROME, 6);
    // Fuel, injected by hand at first and then not
    c.box('metal', -.45, Y + 1.98, 1.12, .34, .55, .4, GREEN); c.tube('metal', -.45, Y + 2.36, 1.12, .09, .24, 'y', BRASS, 10); c.pipe('metal', [[-.45, Y + 2.45, 1.12], [-.45, Y + 2.8, 1.12], [-.1, Y + 3.62, .7], [-.05, Y + 3.7, -.1]], .024, BRASS, { sides: 6, R: .14 }); for (const s of [.25, .5]) c.tube('gloss', s, Y + 2.35, 1.0, .03, 1.3, 'y', CHROME, 7); c.gauge(.8, Y + 1.98, 1.02, .1); c.box('metal', -.6, Y + 2.44, 1.3, .05, .42, .06, IRON); c.pipe('metal', [[.8, Y + 1.7, .98], [.8, Y + 1.9, .98]], .018, BRASS, { sides: 5 });
    c.pipe('metal', [[.35, Y + 2.9, -1.2], [.35, Y + 3.0, -1.55], [.35, Y + 3.25, -1.75]], .2, LAG, { sides: 12, R: .2 });
    w.rockers?.push({ p: c.p(0, Y + 3.78, -.35), yaw: Math.atan2(f[0], f[1]), k: Math.round(o.p(u, 0, 0)[0] + o.p(u, 0, 0)[2]) });
  }
  o.tube('metal', m, Y + 1.98, 1.42, .13, L, 'u', IRON, 14, .13, last); o.tube('metal', m, Y + 2.62, 1.34, .05, L, 'u', BRASS, 8, .05, last); o.tube('metal', m, Y + 3.35, -1.85, .44, L, 'u', LAG, 22, .44, last); for (const u of [-2.4, 0, 2.4]) if (u > lo && u < hi) o.ring('metal', u, Y + 3.35, -1.85, .45, .03, 'u', STEEL, 22, 4); o.tube('metal', m, Y + 1.8, -1.98, .2, L, 'u', GREEN, 14, .2, last);
  if (!next(-1)) { // the turbocharger, and the trunk that takes it all away
    const c = o.at(-1.55, 0); c.tube('metal', 0, Y + 3.7, -1.1, .95, .8, 'u', IRON, 28); c.tube('metal', -.5, Y + 3.7, -1.1, .62, .4, 'u', STEEL, 26, .5); c.ring('metal', 0, Y + 3.7, -1.1, .96, .06, 'u', STEEL, 28, 6); c.pipe('metal', [[.1, Y + 3.9, -1.1], [.1, Y + 5.2, -1.1], [.1, Y + 5.2, .8], [.1, H + .1, .8]], .56, GALV, { sides: 22, R: 1 }); for (const q of [Y + 4.8, Y + 6.9]) c.ring('metal', .1, q, q > Y + 5.2 ? .8 : -1.1, .57, .03, 'y', GALV, 24, 5);
  }
  if (!next(1)) { // the flywheel, behind the only guard on it
    const c = o.at(1.75, 0); c.tube('metal', .1, Y + 1.5, -.3, 1.5, .34, 'u', IRON, 36); c.tube('metal', .32, Y + 1.5, -.3, .4, .2, 'u', STEEL, 20); c.ring('gloss', .3, Y + 1.5, -.3, 1.56, .04, 'u', YELLOW, 36, 6); for (let i = 0; i < 24; i++) { const q = i / 24 * 6.283; c.box('metal', .1, Y + 1.5 + Math.cos(q) * 1.5, -.3 + Math.sin(q) * 1.5, .3, .07, .07, STEEL); }
  }
  // What it stands on, seen from below: nothing you could get behind
  o.box('metal', 0, RISE / 2 - .1, 0, 4.9, RISE - .2, 4.6, DARK);
}
