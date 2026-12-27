// ═══════════════════════════════════════════════════════════════════════════════
// The people who booked this crossing.
//
// Each is modelled whole: skull under the face, eyes that have gone over, mouths the
// glue came out of, cloth with real folds, hands that were doing something. Poses are
// sculpted once and shared; the seated ones have loose heads, because those move.
// ═══════════════════════════════════════════════════════════════════════════════
import * as THREE from 'three';
import { patchLit } from './ferry-materials.js';
import { AKIMBO, held } from './gloo-body.js';
import { Clay, mouldSteps, strand, compact, primDist, humanHead, humanHand, clamp } from './sculpt.js';

// What a primitive is made of
const M = { skin: 0, top: 1, legs: 2, shoe: 3, hair: 4, eye: 5, teeth: 6, glue: 7, inner: 8, strap: 9 };
const rgb = h => { const c = new THREE.Color(h); return [c.r, c.g, c.b]; };
// [colour, roughness, kind] kind: 0 skin 1 cloth 2 hard/wet
const LOOK = o => ({ [M.skin]: [rgb(o.skin ?? 0x8f8672), .5, 0], [M.top]: [rgb(o.top ?? 0x2c3334), .92, 1], [M.legs]: [rgb(o.legs ?? 0x1b1d22), .93, 1], [M.shoe]: [rgb(0x0d0b0a), .35, 2], [M.hair]: [rgb(o.hair ?? 0x0a0706), .42, 2], [M.eye]: [rgb(0xb9b5a2), .08, 2], [M.teeth]: [rgb(0x9b8d6c), .3, 2], [M.glue]: [rgb(0x130c07), .07, 2], [M.inner]: [rgb(o.inner ?? 0x8b8570), .9, 1], [M.strap]: [rgb(0xa39e8c), .4, 2] });

const add3 = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]], sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], mid = (a, b, t = .5) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const headAt = (at, yaw, pitch, roll) => { const e = new THREE.Euler(pitch, yaw, roll, 'YXZ'), v = new THREE.Vector3(), o = new THREE.Vector3(...at); return (x, y, z) => v.set(x, y, z).applyEuler(e).add(o).toArray(); };

/** Dress a skeleton of joints in flesh and clothes. J: pelvis, chest, neck, arms/legs as [joint, joint, joint(, toe)] for left then right. */
function person(C, J, o = {}) {
  const c = (a, b, ra, rb, k, t) => C.cap(a, b, ra, rb, k, t), fat = o.fat ?? 1, top = M.top, leg = M.legs;
  const fwd = o.fwd || [0, 0, 1], up = sub(J.chest, J.pelvis), side = J.side || [1, 0, 0], L = v => v.map(q => q), at = (p, x, z) => [p[0] + side[0] * x + fwd[0] * z, p[1] + side[1] * x + fwd[1] * z, p[2] + side[2] * x + fwd[2] * z];
  c(at(J.pelvis, -.07, 0), at(J.pelvis, .07, 0), .112 * fat, .112 * fat, .06, leg);
  c(at(J.pelvis, 0, .01), J.chest, .128 * fat, .135 * fat, .07, top); c(at(J.chest, -.07, 0), at(J.chest, .07, 0), .118 * fat, .118 * fat, .06, top); c(at(mid(J.pelvis, J.chest, .35), -.06, .01), at(mid(J.pelvis, J.chest, .35), .06, .01), .098 * fat, .098 * fat, .06, top);
  c(J.chest, J.neck, .115, .062, .05, top); c(J.arms[0][0], J.arms[1][0], .058, .058, .06, top);
  c(J.neck, J.head, .05, .047, .02, M.skin); C.line([at(J.neck, -.062, .012), at(add3(J.neck, up.map(q => q * -.06)), 0, .075), at(J.neck, .062, .012)], [.02, .016, .02], .012, o.collar ?? M.inner);
  J.arms.forEach((a, i) => {
    c(a[0], a[1], .058, .046, .03, top); c(a[1], a[2], .047, .036, .02, top); C.ell(a[1], [.05, .05, .05], .02, top); const cuff = mid(a[1], a[2], .97); c(mid(a[1], a[2], .9), cuff, .0415, .043, .01, top);
    const h = J.hands[i]; c(cuff, a[2], .026, .024, .008, M.skin); humanHand(C, a[2], h.dir, h.palm, { curl: h.curl ?? .4, side: i ? 1 : -1, tag: M.skin, spread: h.spread ?? .09 });
  });
  J.legs.forEach((l, i) => {
    c(l[0], l[1], .088, .062, .04, leg); c(l[1], l[2], .061, .047, .03, leg); C.ell(l[1], [.066, .066, .066], .025, leg); const hem = mid(l[1], l[2], .97); c(mid(l[1], l[2], .85), hem, .053, .057, .012, leg);
    const f = sub(l[3], l[2]), heel = add3(l[2], f.map(q => q * -.22)); if (J.bare?.[i]) { c(l[2], mid(l[2], l[3], .8), .036, .03, .02, M.skin); const s = new THREE.Vector3(...f).cross(new THREE.Vector3(...sub(l[1], l[2]))).normalize(); for (let q = -2; q <= 2; q++) { const b = mid(l[2], l[3], .82 - Math.abs(q) * .03), w = s.clone().multiplyScalar(q * .015).toArray(); c(add3(b, w), add3(add3(l[3], w), f.map(z => z * .06)), .011, .008, .006, M.skin); } } else { c(heel, l[3], .043, .04, .02, M.shoe); c(l[2], mid(l[2], l[3], .4), .042, .04, .025, M.shoe); c(add3(heel, up.map(() => 0)), l[3], .046, .044, .01, M.shoe); }
  });
}
/** Folds that gather at the joints and hang between them. */
const folds = (J, amt = 1) => {
  const pins = [...J.arms.flatMap(a => [a[1], a[0]]), ...J.legs.flatMap(l => [l[1], l[0]]), mid(J.pelvis, J.chest, .3)];
  return (x, y, z) => {
    let n = 9; for (const p of pins) n = Math.min(n, Math.hypot(x - p[0], y - p[1], z - p[2]));
    const w = Math.sin(x * 9 + z * 7) * 1.3 + Math.sin(y * 11 + x * 5) * .9, near = Math.exp(-n * n * 60);
    const a = Math.sin(y * 92 + w * 3.1 + z * 38 + x * 24), b = Math.sin(y * 37 - w * 2.2 + x * 58 - z * 45);
    return amt * ((.0062 * Math.pow(.5 + .5 * a, 2.2)) * (.25 + near) + .0058 * Math.pow(.5 + .5 * b, 3) - .002);
  };
};

const CACHE = {}; 
function* finish(name, C, vols, look, J, o = {}) {
  const col = [], surf = [], sI = [], sW = [], bones = o.bones, fold = J && folds(J, o.fold ?? 1);
  // Folds belong to cloth and strands to hair, so ask what is underneath before pushing it about
  const mat = o.mat || (t => t), soft = t => t === M.top || t === M.legs || t === M.inner;
  const relief = (x, y, z, A) => {
    let a = 9, b = 9, h = 9; for (const p of A) { const q = primDist(p, x, y, z), t = mat(p[10]); if (soft(t)) { if (q < a) a = q; } else if (t === M.hair) { if (q < h) h = q; } else if (q < b) b = q; }
    if (h < a && h < b) return .0045 * Math.pow(.5 + .5 * Math.sin(Math.atan2(x - (o.cx || 0), z + .04) * 46 + Math.sin(y * 60) * 1.4), 2) - .0015;
    const m = Math.min(b, h); return !fold || a > .03 || m < a ? 0 : fold(x, y, z) * clamp((m - a) / .015, 0, 1);
  };
  if (o.rough > 1) { name += '~'; vols = vols.map(v => ({ ...v, c: v.c * o.rough })); }
  const out = yield* mouldSteps(C, vols, (x, y, z, nx, ny, nz, A, ao) => {
    const w = new Float32Array(10), bw = {}; let m = 9; for (const p of A) { const q = primDist(p, x, y, z); if (q < m) m = q; }
    for (const p of A) { const q = primDist(p, x, y, z), e = Math.exp(-(q - m) / .0022), t = mat(p[10]); if (e > w[t]) w[t] = e; if (bones) { const b = bones(p[10]), f = Math.exp(-(q - m) / .02); if (!(bw[b] > f)) bw[b] = f; } }
    let s = 0, r = 0, g = 0, b = 0, ro = 0, k = 0, gl = 0; for (let i = 0; i < 10; i++) if (w[i] > .01) { const [c, rr, kk] = look[i], q = w[i]; s += q; r += c[0] * q; g += c[1] * q; b += c[2] * q; ro += rr * q; k += kk * q; if (i === M.glue) gl = q; }
    const cav = .25 + .75 * clamp((ao - .1) / .8, 0, 1), wet = clamp((-m - .004) / .01, 0, 1) * (w[M.skin] > .5 ? 1 : 0);            // inside a mouth or a socket
    col.push(...[r, g, b].map((q, i) => (q / s) * cav * (1 - wet * [.82, .95, .96][i]))); surf.push(ro / s * (1 - wet * .7), k / s, gl / s);
    if (bones) { const l = Object.entries(bw).map(([i, q]) => [q, +i]).sort((p, q) => q[0] - p[0]).slice(0, 4), t = l.reduce((p, q) => p + q[0], 0); for (let i = 0; i < 4; i++) { sI.push(l[i] ? l[i][1] : 0); sW.push(l[i] ? l[i][0] / t : 0); } }
  }, relief);
  for (const s of o.strings || []) strand(out, s.p, s.r, () => { col.push(...look[M.glue][0]); surf.push(.07, 2, 1); if (bones) { sI.push(s.b || 0, 0, 0, 0); sW.push(1, 0, 0, 0); } }, 6);
  const A = [[out.pos, 3], [out.nor, 3], [col, 3], [surf, 3]]; if (bones) A.push([sI, 4], [sW, 4]);
  const [p, n, c, s, i4, w4] = compact(out.idx, A), g = new THREE.BufferGeometry(), F = (a, k) => new THREE.Float32BufferAttribute(a, k);
  g.setAttribute('position', F(p, 3)); g.setAttribute('normal', F(n, 3)); g.setAttribute('color', F(c, 3)); g.setAttribute('aSurf', F(s, 3));
  if (bones) { g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(i4, 4)); g.setAttribute('skinWeight', F(w4, 4)); }
  g.setIndex(p.length / 3 > 65535 ? new THREE.Uint32BufferAttribute(out.idx, 1) : new THREE.Uint16BufferAttribute(out.idx, 1)); g.computeBoundingSphere(); g.userData.keep = true;
  return (CACHE[name] = g);
}
const box = (p, r, c) => ({ lo: [p[0] - r, p[1] - r, p[2] - r], hi: [p[0] + r, p[1] + r, p[2] + r], c });
const hands = J => J.arms.map((a, i) => { const d = new THREE.Vector3(...J.hands[i].dir).normalize(); return box([a[2][0] + d.x * .09, a[2][1] + d.y * .09, a[2][2] + d.z * .09], .125, .0088); });
/** It came up through them and set on the way down. */
function pour(C, pts, r0 = .02) { C.line(pts, pts.map((_, i) => r0 * (1 + i * .22)), .02, M.glue); }

/* ───────────────────────────── the poses ───────────────────────────── */
const seated = () => ({ pelvis: [0, .56, -.12], chest: [0, .96, -.2], neck: [0, 1.13, -.185], head: [0, 1.17, -.17] });
const POSE = {
  // Asleep, from behind. Hands on knees.
  seatA(rough) {
    const C = new Clay(), J = { ...seated(), arms: [[[-.175, 1.04, -.18], [-.25, .78, -.06], [-.155, .625, .13]], [[.175, 1.04, -.18], [.25, .77, -.05], [.16, .625, .14]]], hands: [{ dir: [.12, -.25, 1], palm: [0, -1, -.1], curl: .35 }, { dir: [-.12, -.3, 1], palm: [0, -1, -.1], curl: .5 }],
      legs: [[[-.095, .55, -.08], [-.12, .56, .33], [-.12, .12, .34], [-.14, .045, .5]], [[.095, .55, -.08], [.13, .56, .34], [.15, .12, .3], [.17, .045, .46]]] };
    person(C, J, {}); pour(C, [[.0, 1.15, -.07], [.01, 1.02, -.05], [-.01, .85, -.03], [.02, .69, .05]], .018); C.ell([.01, .64, .1], [.1, .035, .12], .04, M.glue); pour(C, [[.06, .63, .16], [.11, .6, .3], [.17, .42, .39], [.16, .2, .37]], .009);
    return finish('seatA', C, [...hands(J), { lo: [-.36, -.02, -.4], hi: [.36, 1.2, .58], c: .0145 }], LOOK({ top: 0x35302a, legs: 0x1d2128 }), J, { rough });
  },
  // Slid down. One arm over the side, reaching for the dropped shoe.
  seatB(rough) {
    const C = new Clay(), J = { ...seated(), pelvis: [.03, .53, -.04], arms: [[[-.17, 1.02, -.18], [-.3, .78, -.1], [-.33, .52, .03]], [[.18, 1.05, -.18], [.24, .8, -.02], [.06, .7, .1]]], hands: [{ dir: [-.05, -1, .15], palm: [1, 0, -.1], curl: .25 }, { dir: [-1, -.1, .25], palm: [0, -1, -.2], curl: .3 }],
      legs: [[[-.07, .52, -.01], [-.16, .53, .4], [-.22, .11, .52], [-.27, .045, .67]], [[.12, .52, -.01], [.14, .55, .38], [.1, .11, .28], [.1, .04, .45]]], bare: [0, 1] };
    person(C, J, {}); pour(C, [[-.02, 1.14, -.06], [-.05, 1.0, -.05], [-.09, .82, -.02], [-.16, .66, 0]], .02); C.ell([-.12, .6, .04], [.12, .05, .12], .05, M.glue); pour(C, [[-.2, .55, 0], [-.27, .4, .02], [-.29, .12, .04]], .013);
    return finish('seatB', C, [...hands(J), { lo: [-.42, -.02, -.4], hi: [.36, 1.2, .74], c: .0145 }], LOOK({ top: 0x3c2523, legs: 0x23201d, inner: 0x6e6a60 }), J, { rough });
  },
  // Got as far as the wall and sat down against it. (Back to -z.)
  wall(rough) {
    const C = new Clay(), J = { pelvis: [0, .13, -.1], chest: [.03, .52, -.2], neck: [.045, .7, -.18], head: [.055, .745, -.155], arms: [[[-.14, .6, -.2], [-.26, .35, -.1], [-.33, .1, .06]], [[.21, .62, -.19], [.3, .38, -.06], [.13, .27, .1]]], hands: [{ dir: [-.25, -.25, 1], palm: [0, 1, 0], curl: .5 }, { dir: [-1, .05, .35], palm: [0, -.4, -1], curl: .45 }],
      legs: [[[-.09, .12, -.05], [-.16, .16, .38], [-.2, .07, .8], [-.27, .16, .92]], [[.1, .12, -.05], [.2, .4, .27], [.17, .1, .5], [.19, .045, .66]]], bare: [1, 0] };
    person(C, J, { fwd: [0, .1, 1] }); humanHead(C, headAt([.075, .845, -.12], .35, .32, -.42), { open: .85, tags: { skin: M.skin, hair: M.hair, eye: M.eye, teeth: M.teeth }, hollow: 1.3 });
    pour(C, [[.06, .77, -.02], [.05, .66, -.04], [.02, .5, -.05], [-.02, .32, 0]], .021); C.ell([-.02, .25, .06], [.13, .07, .15], .06, M.glue); C.ell([-.1, .02, .05], [.34, .025, .3], .06, M.glue); C.cap([.11, .92, -.17], [.2, .96, -.3], .045, .07, .06, M.glue); C.cap([-.13, .6, -.22], [-.24, .74, -.31], .05, .06, .06, M.glue);
    return finish('wall', C, [box([.08, .84, -.1], .155, .0068), ...hands(J), { lo: [-.52, -.02, -.36], hi: [.44, 1.06, 1.02], c: .0145 }], LOOK({ top: 0x2c3a3c, legs: 0x2a2622, inner: 0x8c8671 }), J, { rough, strings: [[[.1, .93, -.15], [.21, 1.14, -.42]], [[-.05, .62, -.12], [-.2, .92, -.42]], [[.2, .6, -.12], [.4, .74, -.42]], [[-.02, .4, 0], [-.3, .05, .16]]].map(([a, b], i) => ({ p: [a, mid(a, b, .3), mid(a, b, .7), b], r: [.012, .005, .004, .011 + i * .002] })) });
  },
  // Face down and still crawling, as far as the arms are concerned. (Head towards +z.)
  prone(rough) {
    const C = new Clay(), J = { pelvis: [0, .12, -.3], chest: [.03, .14, .14], neck: [.05, .16, .32], head: [.055, .145, .36], arms: [[[-.13, .15, .22], [-.32, .08, .4], [-.24, .045, .66]], [[.2, .14, .2], [.36, .07, .0], [.42, .045, -.26]]], hands: [{ dir: [.12, -.05, 1], palm: [0, -1, 0], curl: .55, spread: .2 }, { dir: [.1, 0, -1], palm: [0, 1, 0], curl: .6 }],
      legs: [[[-.09, .12, -.34], [-.2, .08, -.74], [-.1, .07, -1.13], [-.1, .05, -1.3]], [[.09, .12, -.34], [.15, .09, -.77], [.24, .07, -1.15], [.33, .045, -1.27]]], bare: [0, 1], side: [1, 0, 0] };
    person(C, J, { fwd: [0, -1, 0] }); humanHead(C, headAt([.085, .115, .42], 1.15, .25, -.2), { open: .7, hair: 'long', tags: { skin: M.skin, hair: M.hair, eye: M.eye, teeth: M.teeth } });
    C.ell([.2, .015, .5], [.2, .02, .16], .05, M.glue); C.ell([-.02, .015, -.75], [.32, .02, .75], .05, M.glue); C.cap([.1, .06, -1.12], [-.15, .02, -1.5], .05, .02, .06, M.glue); C.cap([-.13, .09, -.7], [.12, .1, -.85], .04, .05, .06, M.glue);
    return finish('prone', C, [box([.09, .13, .42], .165, .0068), ...hands(J), { lo: [-.5, -.02, -1.58], hi: [.56, .34, .86], c: .0145 }], LOOK({ top: 0x50585a, legs: 0x1c2436, hair: 0x110a06, inner: 0x343a3b }), J, { rough });
  },
  // On their knees, forehead against the wall, hood up. (Wall towards -z.)
  kneel(rough) {
    const C = new Clay(), J = { pelvis: [0, .3, .16], chest: [0, .66, -.02], neck: [0, .82, -.1], head: [0, .85, -.13], arms: [[[-.17, .74, -.05], [-.24, .56, -.2], [-.14, .82, -.27]], [[.17, .74, -.05], [.25, .54, -.18], [.18, .3, -.24]]], hands: [{ dir: [.1, 1, -.15], palm: [0, .1, -1], curl: .15, spread: .16 }, { dir: [.05, -.9, -.4], palm: [0, .3, -1], curl: .4 }],
      legs: [[[-.09, .28, .12], [-.13, .07, -.19], [-.12, .07, .26], [-.12, .04, .42]], [[.09, .28, .12], [.14, .07, -.18], [.13, .07, .27], [.13, .04, .43]]] };
    person(C, J, { fwd: [0, -.5, -1], collar: M.top }); humanHead(C, headAt([0, .925, -.2], Math.PI, .5, 0), { open: .3, hair: null, tags: { skin: M.skin, eye: M.eye, teeth: M.teeth } });
    C.ell([0, .955, -.135], [.108, .122, .112], .02, M.top); C.cap([-.06, .84, -.12], [.06, .84, -.12], .055, .055, .05, M.top); C.gouge([0, .93, -.27], [.07, .09, .06], .02);
    
    C.ell([0, .015, .02], [.36, .022, .42], .06, M.glue); C.cap([0, .9, -.29], [.02, 1.0, -.36], .03, .07, .04, M.glue); C.cap([-.1, .9, -.29], [-.16, .97, -.35], .02, .035, .04, M.glue);
    return finish('kneel', C, [box([0, .92, -.2], .16, .0085), ...hands(J), { lo: [-.42, -.02, -.4], hi: [.42, 1.12, .52], c: .0145 }], LOOK({ top: 0x5c2c14, legs: 0x552811 }), J, { rough, fold: 1.25 });
  },
  // Kept. (Back against a wall at -z; hang it as high as you like.)
  kept(rough) {
    const C = new Clay(), J = { pelvis: [.02, .92, -.12], chest: [-.02, 1.34, -.11], neck: [-.02, 1.53, -.08], head: [-.02, 1.57, -.05], arms: [[[-.19, 1.45, -.12], [-.44, 1.55, -.15], [-.5, 1.84, -.13]], [[.17, 1.44, -.12], [.32, 1.2, -.1], [.42, .95, -.03]]], hands: [{ dir: [.1, 1, .35], palm: [0, -.3, 1], curl: .7, spread: .2 }, { dir: [.15, -1, .1], palm: [-1, 0, 0], curl: .35 }],
      legs: [[[-.08, .88, -.12], [-.12, .48, -.04], [-.07, .1, -.12], [-.08, -.05, -.03]], [[.11, .88, -.12], [.15, .48, -.08], [.2, .09, -.14], [.23, -.06, -.06]]], bare: [1, 0] };
    person(C, J, {}); humanHead(C, headAt([-.02, 1.655, -.005], -.2, .42, .3), { open: 1, hair: 'long', tags: { skin: M.skin, hair: M.hair, eye: M.eye, teeth: M.teeth }, hollow: 1.4 });
    const g = (a, b, r, q, k = .07) => C.cap(a, b, r, q, k, M.glue); g([-.2, 1.2, -.12], [.18, 1.02, -.12], .09, .1); g([-.5, 1.72, -.17], [-.58, 1.92, -.22], .06, .09); g([-.3, 1.5, -.18], [-.36, 1.7, -.24], .05, .09); g([.14, 1.46, -.18], [.3, 1.62, -.24], .06, .1); g([-.1, .44, -.12], [.18, .5, -.12], .07, .08); g([.2, .2, -.16], [.34, .05, -.22], .05, .08); g([.02, .7, -.1], [0, -.25, -.14], .06, .012); g([-.1, .3, -.12], [-.12, -.42, -.16], .035, .008); g([.34, 1.1, -.17], [.5, 1.2, -.24], .05, .09); C.ell([0, 1.1, -.24], [.5, .85, .06], .1, M.glue); pour(C, [[-.02, 1.58, .09], [-.02, 1.45, .05], [0, 1.3, .035], [.02, 1.1, .03]], .02);
    const S = []; for (const [a, b] of [[[-.5, 1.9, -.12], [-.72, 2.35, -.4]], [[-.3, 1.55, -.1], [-.86, 1.5, -.4]], [[.2, 1.45, -.08], [.66, 1.95, -.4]], [[.36, 1.1, -.08], [.88, 1.22, -.4]], [[.1, .5, -.06], [.6, .34, -.4]], [[-.12, .45, -.06], [-.62, .3, -.4]], [[-.04, 1.75, -.06], [.05, 2.4, -.4]], [[-.2, 1.1, -.08], [-.8, .95, -.4]], [[.18, .15, -.1], [.36, -.35, -.4]]]) S.push({ p: [a, mid(a, b, .22), mid(a, b, .6), b], r: [.024, .009, .006, .02] });
    return finish('kept', C, [box([-.02, 1.64, .005], .175, .0068), ...hands(J), { lo: [-.72, -.45, -.34], hi: [.62, 2.02, .2], c: .0165 }], LOOK({ top: 0x5a554a, legs: 0x20242c, hair: 0x0a0706, inner: 0x79745f }), J, { rough, strings: S });
  },
  headA(rough) { return loose('headA', { rough, open: 1, hair: 'short', hollow: 1.35 }, 0x0b0807); },
  headB(rough) { return loose('headB', { rough, open: .55, hair: 'long', hollow: 1.1 }, 0x150c07); }
};
function loose(name, o, hair) {
  const C = new Clay(); humanHead(C, (x, y, z) => [x, y + .08, z + .03], { ...o, tags: { skin: M.skin, hair: M.hair, eye: M.eye, teeth: M.teeth } }); C.cap([0, -.02, -.015], [0, .05, .01], .049, .046, .02, M.skin);
  pour(C, [[0, .025, .11], [.004, -.01, .118], [0, -.045, .108]], .0145); C.cap([.02, .0, .11], [.03, -.07, .1], .009, .004, .01, M.glue);
  return finish(name, C, [{ lo: [-.13, -.17, -.17], hi: [.13, .24, .18], c: .0066 }], LOOK({ hair }), null, { rough: o.rough });
}
/** 'kept~' is the same person seen from down the corridor: a tenth of the triangles. */
export const steps = name => name.endsWith('~') ? POSE[name.slice(0, -1)](name.startsWith('head') ? 2.2 : 2.7) : POSE[name](1);
const drain = g => { let r; do r = g.next(); while (!r.done); return r.value; };
export const bodyGeometry = name => CACHE[name] || drain(steps(name));

// Sculpting takes a moment. Somebody else does it, on a thread of their own (sculptor.js); if there is nobody, it is spread thinly over many frames
const QUEUE = [], EMPTY = new THREE.BufferGeometry(); let job = null, hand;                    // hand: undefined, nobody asked yet; null, nobody came
export function whenSculpted(name, use, make = () => steps(name), first = false, scale = 1) { if (CACHE[name]) return use(CACHE[name]); QUEUE[first ? 'unshift' : 'push']([name, use, make, scale]); hire(); }
const done = (n, g) => { CACHE[n] ||= g; for (let i = QUEUE.length; i--;) if (QUEUE[i][0] === n) QUEUE.splice(i, 1)[0][1](CACHE[n]); };
/** A worker can't read the page's import map, so it is given the same files with the addresses written out in full. */
async function hire() {
  if (hand !== undefined) return; hand = { busy: true }; const give = w => { const q = QUEUE[0]; if (!q) { hand = undefined; w.terminate(); return; } w.postMessage({ name: q[0], scale: q[3] }); };
  try {
    if (typeof Worker === 'undefined') throw 0; const three = import.meta.resolve('three'), at = {};
    for (const f of ['ferry-materials', 'sculpt', 'gloo-body', 'bodies', 'sculptor']) { const r = await fetch(new URL(f + '.js', import.meta.url)); if (!r.ok) throw 0; at[f] = URL.createObjectURL(new Blob([(await r.text()).replace(/from '(three|\.\/([\w-]+)\.js)'/g, (_, a, b) => `from '${b ? at[b] : three}'`)], { type: 'text/javascript' })); }
    const w = new Worker(at.sculptor, { type: 'module' }), quit = () => { hand = null; w.terminate(); }; let late = setTimeout(quit, 20000);
    w.onerror = quit; w.onmessage = ({ data: d }) => {
      clearTimeout(late); if (d !== 'here') { const g = new THREE.BufferGeometry(); for (const [n, a, k] of d.parts) g.setAttribute(n, new THREE.BufferAttribute(a, k)); g.setIndex(new THREE.BufferAttribute(d.index, 1)); if (d.ball) g.boundingSphere = new THREE.Sphere(new THREE.Vector3(...d.ball), d.ball[3]); g.userData = d.keep; done(d.name, g); }
      give(w);
    };
  } catch { hand = null; }
}
/** It is about to be seen. Finish it now. */
export function sculptNow(name) { if (!QUEUE.some(q => q[0] === name)) return; QUEUE.sort((a, b) => (b[0] === name) - (a[0] === name)); while (!CACHE[name] || QUEUE.some(q => q[0] === name)) pumpBodies(1000, true); }
export function pumpBodies(ms = 6, now = false) {
  if (hand !== null && !now) return; const end = performance.now() + ms;
  while (QUEUE.length && performance.now() < end) {
    const n = QUEUE[0][0]; if (!CACHE[n]) { if (job?.n !== n) job = { n, g: QUEUE[0][2]() }; let r; do r = job.g.next(); while (!r.done && performance.now() < end); if (!r.done) return; CACHE[n] ||= r.value; }
    job = null; done(n);
  }
}
/** How many are still to be made. */
export const unmadeBodies = () => new Set(QUEUE.map(q => q[0])).size;
/**
 * Any number of the same body. Full detail beside you, rough further off, nothing at all beyond that.
 * set(i, matrix) places one; matrix null means not there (yet).
 */
export class Crowd {
  constructor(name, n) {
    this.at = new Array(n).fill(null); this.pick = [];
    this.lod = ['', '~'].map((s, i) => { const m = new THREE.InstancedMesh(EMPTY, bodyMaterial(), Math.max(1, n)); m.count = 0; m.frustumCulled = false; m.castShadow = !i; m.receiveShadow = true; if (n) whenSculpted(name + s, g => { m.geometry = g; }); return m; });
  }
  set(i, m) { this.at[i] = m ? m.clone() : null; }
  cull(x, z, near, far) {
    const [a] = this.lod, ready = a.geometry !== EMPTY; let p = 0; this.pick = [];
    const L = []; for (const m of this.at) { if (!m) continue; const d = Math.hypot(m.elements[12] - x, m.elements[14] - z); if (d <= far) L.push([d, m]); }
    L.sort((u, v) => u[0] - v[0]); for (const [d, m] of L) { const full = ready && d < near && p < 3; if (full) p++; this.pick.push([m, full]); }
  }
  /** Of those, the ones that are in the picture. */
  show(sight) {
    const [a, b] = this.lod; let p = 0, q = 0; for (const [m, full] of this.pick) if (sight.sees(m.elements[12], m.elements[14])) full ? a.setMatrixAt(p++, m) : b.setMatrixAt(q++, m);
    if (b.geometry === EMPTY) q = 0; a.count = p; b.count = q; a.visible = p > 0; b.visible = q > 0; if (p) a.instanceMatrix.needsUpdate = true; if (q) b.instanceMatrix.needsUpdate = true;
  }
}
/** A body as an ordinary mesh. It appears as soon as it has been made. */
export function bodyMesh(name) { const m = new THREE.Mesh(EMPTY, bodyMaterial()); m.castShadow = m.receiveShadow = true; whenSculpted(name, g => { m.geometry = g; }); return m; }

/** Somebody standing quite normally with their back to you. Shares the monster's bones. */
export function disguiseGeometry(B) {
  const C = new Clay(), W = {}; let id = 20; const T = (mat, bone) => { W[++id] = [mat, bone]; return id; };                       // tag = (material, bone) pair
  const c = (a, b, ra, rb, k, m, bn) => C.cap(a, b, ra, rb, k, T(m, bn));
  c([-.09, 1.04, 0], [.09, 1.04, 0], .15, .15, .07, M.legs, B.root); c([0, 1.06, 0], [0, 1.42, -.02], .175, .165, .08, M.top, B.torso); c([-.09, 1.5, -.02], [.09, 1.5, -.02], .165, .165, .08, M.top, B.chest); c([-.08, 1.72, -.02], [.08, 1.72, -.02], .145, .145, .08, M.top, B.chest); c([-.21, 1.83, 0], [.21, 1.83, 0], .082, .082, .07, M.top, B.chest);
  c([0, 1.06, 0], [0, .8, 0], .19, .2, .05, M.top, B.root); c([0, 1.82, .01], [0, 1.98, .05], .075, .064, .03, M.skin, B.neck); C.line([[-.085, 1.89, .01], [0, 1.9, -.055], [.085, 1.89, .01]], [.026, .03, .026], .015, T(M.top, B.chest));
  const skin = T(M.skin, B.head); humanHead(C, (x, y, z) => [x, y + 2.1, z + .075], { s: 1.26, open: .2, tags: { skin, hair: T(M.hair, B.head), eye: T(M.eye, B.head), teeth: T(M.teeth, B.head) } });
  const J = { pelvis: [0, 1.04, 0], chest: [0, 1.6, 0], arms: [], legs: [] };
  for (const s of [-1, 1]) {
    const R = s > 0 ? 'R' : 'L', at = (x, y, z) => [...held(s, x, y), z], w = at(.315, .86, .1), el = at(.3, 1.33, .03), sh = [s * .245, 1.8, 0]; J.arms.push([sh, el, w]);
    c(sh, el, .08, .062, .04, M.top, B['sh' + R]); c(el, at(.314, .9, .092), .062, .05, .03, M.top, B['el' + R]); C.ell(el, [.065, .065, .065], .02, T(M.top, B['el' + R])); c(at(.313, .93, .087), at(.315, .895, .094), .054, .056, .01, M.top, B['el' + R]); humanHand(C, w, [s * Math.sin(AKIMBO), -Math.cos(AKIMBO), .12], [-s * Math.cos(AKIMBO), -Math.sin(AKIMBO), -.1], { s: 1.26, curl: .5, side: s, tag: T(M.skin, B['el' + R]) });
    const k = [s * .13, .525, .015], a = [s * .13, .12, -.01]; J.legs.push([[s * .11, .98, 0], k, a]); c([s * .11, .98, 0], k, .112, .08, .05, M.legs, B['hip' + R]); c(k, a, .077, .06, .03, M.legs, B['kn' + R]); c([s * .13, .2, -.005], [s * .13, .11, -.005], .066, .072, .015, M.legs, B['kn' + R]); c([s * .13, .055, -.05], [s * .14, .045, .17], .053, .048, .02, M.shoe, B['ft' + R]);
  }
  const vols = [{ lo: [-.16, 1.9, -.12], hi: [.16, 2.34, .25], c: .0098 }, { lo: [-.62, -.03, -.27], hi: [.62, 2.02, .3], c: .0175 }];
  return finish('disguise', C, vols, LOOK({ top: 0x3a3630, legs: 0x1a1c22 }), J, { bones: t => W[t][1], mat: t => W[t][0], fold: 1.3 });
}

let MAT = null;
/** One material for all of them: cloth weave, drowned skin, wet glue, chosen per vertex. */
export function bodyMaterial() {
  if (MAT) return MAT;
  MAT = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 });
  return patchLit(MAT, {
    mirror: 1.6, key: 'body',
    extraVertex: sh => { sh.vertexShader = 'attribute vec3 aSurf; varying vec3 vSf, vBP;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvSf = aSurf; vBP = position;'); },
    extraFragment: sh => {
      sh.fragmentShader = `varying vec3 vSf, vBP;
        float b31(vec3 p){ p = fract(p*vec3(.1031,.11369,.13787)); p += dot(p, p.yzx+19.19); return fract((p.x+p.y)*p.z); }
        float bn(vec3 x){ vec3 i=floor(x), f=fract(x); f=f*f*(3.-2.*f); return mix(mix(mix(b31(i),b31(i+vec3(1,0,0)),f.x),mix(b31(i+vec3(0,1,0)),b31(i+vec3(1,1,0)),f.x),f.y),mix(mix(b31(i+vec3(0,0,1)),b31(i+vec3(1,0,1)),f.x),mix(b31(i+vec3(0,1,1)),b31(i+vec3(1,1,1)),f.x),f.y),f.z); }
      ` + sh.fragmentShader
        .replace('#include <color_fragment>', `#include <color_fragment>
          float skinK = 1. - clamp(vSf.y, 0., 1.), clothK = 1. - clamp(abs(vSf.y - 1.), 0., 1.);
          float vein = pow(1. - abs(2.*bn(vBP*vec3(34.,22.,34.)) - 1.), 9.), blotch = bn(vBP*13.);
          diffuseColor.rgb *= mix(1., .72 + .5*bn(vBP*vec3(150.,60.,150.)), clothK) * (.82 + .3*bn(vBP*6.));
          diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb*vec3(.55,.52,.68), skinK*smoothstep(.45,.8,blotch)*.75);   // blood settles where it likes
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.07,.075,.09), skinK*vein*.42);
          float damp = clothK*smoothstep(.5,.72, bn(vBP*4.+2.)); diffuseColor.rgb *= 1. - .5*damp;`)
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(vSf.x - .25*damp + skinK*.14*(blotch-.5), .05, 1.);')
        .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
          { vec3 sp = -vViewPosition, sx = dFdx(sp), sy = dFdy(sp); float hh = clothK*(bn(vBP*vec3(320.,320.,320.))*.0007 + bn(vBP*vec3(60.,26.,60.))*.0035) + skinK*(bn(vBP*190.)*.0006 + vein*.0008) + vSf.z*bn(vBP*vec3(30.,9.,30.))*.006;
            vec2 dH = vec2(dFdx(hh), dFdy(hh)); vec3 r1 = cross(sy, normal), r2 = cross(normal, sx); float det = dot(sx, r1) * faceDirection; vec3 gr = sign(det)*(dH.x*r1 + dH.y*r2); normal = normalize(abs(det)*normal - gr); }`);
    }
  });
}
