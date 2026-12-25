// ═══════════════════════════════════════════════════════════════════════════════
// THE GLOO
//
// One continuous skin of glue, sculpted as a signed-distance field, meshed once at
// load and skinned to a skeleton. Because it is a single surface, joints stretch like
// taffy instead of separating, mouths string open, and the whole thing can sag into a
// puddle and pull itself back up. The people it has already met are still in there:
// faces pressing outwards, hands that never got free, and one, on its back, who is
// most of the way out.
//
//   GlooRig      the body and how it moves
//   GlueStrands  ropes that stick to nearby walls, stretch and snap
//   GlueDrips    beads that fall off it and splat
// ═══════════════════════════════════════════════════════════════════════════════
import * as THREE from 'three';
import { SHARED, patchLit, lit, mulberry32 } from './ferry-materials.js';
import { disguiseGeometry, bodyMaterial, whenSculpted } from './bodies.js';
import { Clay, mould, strand, compact, primDist, field, humanHead, humanHand, clamp, lerp } from './sculpt.js';

const V = new THREE.Vector3(), V2 = new THREE.Vector3();

/* ═════════════════════════════ SKELETON (bind pose) ═════════════════════════════ */
const B = { root: 0, torso: 1, head: 2, jaw: 3, shL: 4, elL: 5, shR: 6, elR: 7, hipL: 8, knL: 9, hipR: 10, knR: 11, aL: 12, fL: 13, aR: 14, fR: 15,
  chest: 16, neck: 17, hdL: 18, hdR: 19, fgL: 20, fgR: 21, ftL: 22, ftR: 23, rider: 24, rArm: 25, rFore: 26 };
const BONES = 27, TORSO_Y = 1.05, HIP_Y = 1.02, SIZE = 1.16;
export const RIG_BASE_Y = TORSO_Y;
const SPLAY = y => Math.max(0, 1.88 - y) * .13;
const RIDER = { neck: [.13, 1.8, -.13], sh: [.235, 1.84, -.13], el: [.37, 2.1, -.2], wr: [.33, 2.36, -.13] };

/* ═════════════════════════════ THE SCULPT ═════════════════════════════ */
function sculpt() {
  const C = new Clay(), faces = [], rng = mulberry32(1912);
  const cap = (a, b, ra, rb, k, t) => C.cap(a, b, ra, rb, k, t), ell = (c, r, k, t) => C.ell(c, r, k, t), gouge = (c, r, k) => C.gouge(c, r, k);

  // Pelvis, starved waist, barrel of ribs, hump
  cap([-.075, 1.03, -.01], [.075, 1.03, -.01], .098, .098, .07, B.root);
  for (const s of [-1, 1]) cap([s * .13, 1.12, .045], [s * .06, 1.02, .085], .02, .014, .03, B.root);          // hip bones
  cap([0, 1.05, -.01], [0, 1.3, -.055], .102, .082, .07, B.torso);
  ell([0, 1.17, .045], [.118, .13, .115], .07, B.torso);
  ell([0, 1.55, -.005], [.158, .25, .15], .08, B.chest);
  cap([0, 1.34, -.07], [0, 1.72, -.1], .1, .15, .08, B.chest);
  cap([0, 1.7, -.09], [0, 1.88, .02], .165, .115, .08, B.chest);
  cap([-.225, 1.885, .05], [.225, 1.885, .05], .062, .066, .06, B.chest);
  for (const s of [-1, 1]) {
    cap([s * .025, 1.83, .135], [s * .2, 1.9, .075], .0165, .014, .02, B.chest);                               // collarbones
    cap([s * .07, 1.82, -.2], [s * .17, 1.62, -.205], .034, .02, .035, B.chest);                               // shoulder blades
    for (let i = 0; i < 7; i++) {                                                                              // ribs: over the back, down, round to the front
      const y = 1.77 - i * .062, w = .15 + Math.sin(i / 6 * 2.6) * .022 - i * .005;
      C.line([[s * .035, y, -.185 + i * .006], [s * w * .8, y - .012, -.12 + i * .008], [s * w * 1.06, y - .04, -.005], [s * w * .72, y - .075, .108 - i * .004], [s * .046, y - .07, .147 - i * .003]], [.0125, .0145, .0145, .013, .0095], .014, B.chest);
    }
    cap([s * .055, 1.6, .115], [s * .15, 1.8, .07], .03, .026, .05, B.chest);                                  // what is left of the pectorals
    cap([s * .05, 1.28, .12], [s * .04, 1.1, .125], .018, .013, .03, B.torso);
  }
  for (let i = 0; i < 11; i++) { const t = i / 10, y = 1.1 + t * .8; ell([.004 * Math.sin(i * 2.4), y, -.115 - Math.sin(t * 2.75) * .135], [.0165, .0235, .026 + .012 * Math.sin(t * 3.1)], .018, t < .3 ? B.torso : B.chest); }

  // The seam down the front. It is closed. Most of the time.
  C.slit([.004, 1.6, .16], [-.006, 1.36, .175], .0085, .0125, .012); C.slit([-.006, 1.36, .175], [.004, 1.13, .165], .0125, .0075, .012);
  gouge([0, 1.37, .06], [.045, .19, .075], .02);
  for (const s of [-1, 1]) C.line([[s * .019, 1.6, .148], [s * .028, 1.48, .158], [s * .031, 1.36, .164], [s * .027, 1.24, .163], [s * .017, 1.13, .158]], [.008, .0135, .0155, .0135, .008], .014, B.chest);

  // Neck: windpipe, cords
  cap([0, 1.86, .04], [0, 2.05, .19], .062, .05, .05, B.neck); cap([0, 1.86, .1], [0, 2.0, .225], .02, .019, .02, B.neck);
  for (let i = 0; i < 5; i++) ell([0, 1.885 + i * .026, .118 + i * .023], [.0195, .006, .012], .008, B.neck);
  for (const s of [-1, 1]) { cap([s * .03, 1.845, .13], [s * .062, 2.075, .2], .0125, .015, .016, B.neck); cap([s * .13, 1.88, .03], [s * .058, 2.05, .15], .02, .013, .03, B.neck); }

  // Slack: lobes and curtains that have started to run
  cap([.12, 1.4, .02], [.165, 1.02, .07], .042, .014, .05, B.torso); cap([-.13, 1.5, .0], [-.185, 1.12, .02], .045, .012, .05, B.chest);
  cap([-.07, 1.0, .05], [-.085, .5, .09], .056, .013, .06, B.root); cap([.08, 1.0, -.07], [.09, .42, -.12], .062, .012, .06, B.root); cap([0, 1.0, -.01], [0, .62, -.03], .12, .04, .09, B.root); cap([-.02, .98, .08], [-.012, .7, .13], .036, .008, .05, B.root);
  for (let i = 0; i < 8; i++) { const s = i & 1 ? 1 : -1, y = 1.05 + rng() * .75, x = s * (.12 + rng() * .05), z = -.12 + rng() * .16; cap([x, y, z], [x + s * .012, y - .08 - rng() * .13, z + .01], .015, .005, .025, y > 1.4 ? B.chest : B.torso); }

  // Head: a long skull that has slipped, and most of a face
  ell([0, 2.168, .272], [.096, .13, .122], .04, B.head); ell([0, 2.08, .312], [.068, .1, .086], .04, B.head);
  cap([-.054, 2.186, .381], [-.012, 2.178, .394], .0155, .0125, .016, B.head); cap([.054, 2.182, .381], [.012, 2.178, .394], .0165, .0125, .016, B.head);
  for (let i = 0; i < 3; i++) cap([-.05 + i * .006, 2.214 + i * .021, .372 - i * .013], [.052 - i * .009, 2.21 + i * .023, .371 - i * .013], .0058, .0058, .009, B.head);
  for (const s of [-1, 1]) {
    cap([s * .084, 2.128, .322], [s * .046, 2.09, .384], .0165, .0135, .016, B.head);                           // cheekbone
    gouge([s * .044, 2.142, .404], [.029, .032, .045], .013);
    C.line([[s * .02, 2.13, .4], [s * .042, 2.113, .4], [s * .067, 2.124, .378]], [.0052, .0066, .005], .008, B.head);
    C.line([[s * .02, 2.156, .4], [s * .044, 2.168, .398], [s * .068, 2.152, .376]], [.005, .0066, .005], .008, B.head);
    gouge([s * .07, 2.055, .36], [.014, .038, .033], .02);                                                     // hollow cheek
    gouge([s * .094, 2.186, .318], [.016, .034, .036], .025);                                                  // temple
    C.line([[s * .017, 2.104, .41], [s * .036, 2.075, .4], [s * .047, 2.036, .385]], [.0062, .0075, .005], .01, B.head);
    C.line([[s * .052, 2.09, .366], [s * .056, 2.04, .361], [s * .052, 1.985, .36]], [.0085, .0055, .008], .01, B.jaw);   // strings of cheek
    ell([s * .098, 2.135, .235], [.0085, .034, .022], .012, B.head); gouge([s * .107, 2.135, .243], [.007, .018, .011], .007);
    cap([s * .072, 2.075, .275], [s * .038, 1.955, .37], .021, .0165, .018, B.jaw); cap([s * .06, 2.02, .3], [s * .03, 1.93, .3], .012, .009, .02, B.jaw);
  }
  cap([0, 2.16, .398], [0, 2.112, .414], .0095, .0115, .01, B.head); gouge([-.0075, 2.094, .423], [.0062, .0115, .016], .005); gouge([.0085, 2.092, .423], [.0062, .0115, .016], .005);
  C.line([[-.045, 2.042, .372], [-.018, 2.056, .391], [0, 2.052, .394], [.018, 2.057, .391], [.045, 2.045, .372]], [.0085, .0105, .0095, .0105, .0085], .01, B.head);
  gouge([0, 2.002, .385], [.045, .043, .078], .011);
  C.line([[-.04, 1.96, .362], [-.015, 1.951, .381], [.015, 1.951, .381], [.04, 1.96, .362]], [.0135, .0155, .0155, .0135], .014, B.jaw); ell([0, 1.932, .372], [.026, .022, .02], .02, B.jaw);
  cap([0, 1.99, .32], [.004, 1.975, .372], .017, .012, .014, B.jaw);                                            // tongue
  cap([.012, 1.945, .384], [.02, 1.82, .39], .009, .003, .012, B.jaw); cap([-.024, 1.94, .375], [-.026, 1.865, .378], .006, .002, .01, B.jaw);
  cap([.068, 2.235, .23], [.128, 1.95, .1], .024, .017, .035, B.head);                                          // it is sagging off its own skull
  // …and where it slipped, someone else's shows
  const pressed = (c, yaw, pitch, roll, s, tag, o = {}) => {
    const e = new THREE.Euler(pitch, yaw, roll, 'YXZ'), T = (x, y, z) => V.set(x, y, z).applyEuler(e).add(V2.set(...c)).toArray();
    faces.push([...T(0, -.02 * s, .05 * s), .115 * s]); humanHead(C, T, { s, eyes: false, hair: null, tags: { skin: tag, teeth: 0, eye: tag }, k: 1.25, open: .8, ...o });
  };
  pressed([-.052, 2.205, .222], -1.15, -.1, .42, .82, B.head, { open: .9 });

  // Passengers
  pressed([.1, 1.665, .062], .42, .05, -.12, .74, B.chest, { open: .75 }); pressed([-.118, 1.5, .045], -.62, .2, .22, .7, B.chest, { open: 1 }); pressed([.112, 1.265, .035], .62, -.05, .1, .62, B.torso, { open: .5 });
  pressed([-.05, 1.58, -.14], 3.45, .1, -.2, .78, B.chest, { open: .85 }); pressed([-.135, .8, .02], -.35, .1, .15, .6, B.hipL, { open: .6 });
  // Hands that got as far as the surface
  cap([-.08, 1.24, .03], [-.165, 1.27, .115], .03, .021, .03, B.torso); humanHand(C, [-.165, 1.27, .115], [-.35, .25, 1], [.6, -.8, .1], { s: .82, curl: .45, tag: B.torso, side: -1, spread: .2 });
  cap([.08, 1.5, -.1], [.19, 1.42, -.17], .03, .02, .03, B.chest); humanHand(C, [.19, 1.42, -.17], [.6, -.3, -.7], [-.5, -.7, -.2], { s: .8, curl: .7, tag: B.chest, side: 1 });

  // The one on its back
  cap([.07, 1.7, -.1], RIDER.neck, .1, .055, .06, B.chest); cap(RIDER.neck, [.17, 1.92, -.18], .045, .04, .04, B.rider);
  { const e = new THREE.Euler(-.95, 2.35, .25, 'YXZ'), T = (x, y, z) => V.set(x, y, z).applyEuler(e).add(V2.set(.185, 1.985, -.205)).toArray(); humanHead(C, T, { s: .92, open: 1, eyes: false, hair: null, tags: { skin: B.rider, teeth: B.rider, eye: B.rider }, k: 1.15, hollow: 1.3 }); faces.push([...T(0, -.02, .05), .13]); }
  cap([.13, 1.8, -.12], RIDER.sh, .058, .046, .05, B.chest); cap(RIDER.sh, RIDER.el, .037, .026, .03, B.rArm); ell(RIDER.el, [.031, .031, .03], .02, B.rFore); cap(RIDER.el, RIDER.wr, .029, .0185, .02, B.rFore); humanHand(C, RIDER.wr, [-.12, 1, .15], [.2, -.1, 1], { s: .95, curl: .55, tag: B.rFore, side: 1, spread: .22 });
  cap([.36, 2.08, -.2], [.27, 1.86, -.14], .014, .02, .03, B.rArm);                                             // webbing it hasn't torn yet

  // Long arms, wrong proportions
  for (const s of [-1, 1]) {
    const [sh, el, hd, fg] = s < 0 ? [B.shL, B.elL, B.hdL, B.fgL] : [B.shR, B.elR, B.hdR, B.fgR];
    ell([s * .255, 1.875, .055], [.066, .078, .066], .04, sh);
    cap([s * .25, 1.86, .06], [s * .25, 1.26, .058], .046, .031, .04, sh);
    cap([s * .252, 1.72, .088], [s * .25, 1.42, .084], .025, .019, .03, sh); cap([s * .256, 1.74, .025], [s * .252, 1.38, .02], .023, .015, .03, sh);
    ell([s * .25, 1.232, .038], [.03, .038, .031], .018, el); cap([s * .222, 1.238, .064], [s * .278, 1.238, .064], .018, .018, .018, el);
    cap([s * .25, 1.23, .06], [s * .25, .68, .06], .031, .0195, .03, el);
    cap([s * .272, 1.19, .066], [s * .262, .9, .068], .021, .012, .025, el); cap([s * .232, 1.17, .046], [s * .238, .84, .05], .0195, .009, .025, el);
    for (const q of [-.009, .006]) cap([s * (.25 + q), .95, .078], [s * (.25 + q * 1.4), .67, .076], .006, .005, .008, el);     // tendons
    ell([s * .264, .665, .052], [.0125, .014, .0125], .01, hd);
    cap([s * .25, .68, .06], [s * .25, .625, .062], .0205, .021, .02, hd);
    humanHand(C, [s * .25, .635, .062], [0, -1, 0], [-s * .9, 0, -.35], { s: 1.28, curl: .26, side: s, tag: hd, long: 1.62, spread: .13 });
    for (const p of C.add.slice(-18)) if (p[10] === hd && Math.min(p[2], p[0] ? 9 : p[5]) < .528) p[10] = fg;
    cap([s * .27, 1.8, .03], [s * .292, 1.5, .012], .034, .009, .04, sh); cap([s * .243, 1.12, .03], [s * .238, .82, -.012], .024, .006, .03, el); cap([s * .262, 1.55, .02], [s * .272, 1.34, -.008], .02, .006, .03, sh);
    // Small arms that belonged to somebody
    const [a, f] = s < 0 ? [B.aL, B.fL] : [B.aR, B.fR];
    cap([s * .13, 1.53, .07], [s * .135, 1.31, .15], .029, .021, .03, a); ell([s * .135, 1.305, .148], [.022, .023, .021], .012, f); cap([s * .135, 1.3, .15], [s * .115, 1.12, .19], .02, .0135, .015, f);
    humanHand(C, [s * .115, 1.115, .191], [-s * .12, -1, .18], [-s * .5, 0, -.8], { s: .74, curl: .55, side: s, tag: f });
    // Legs. One of them has mostly given up being a leg.
    const [h, k, ft] = s < 0 ? [B.hipL, B.knL, B.ftL] : [B.hipR, B.knR, B.ftR];
    cap([s * .118, 1.02, -.005], [s * .13, .56, .012], .086, .046, .06, h); cap([s * .15, .94, .03], [s * .138, .62, .04], .04, .024, .04, h); cap([s * .1, .92, -.04], [s * .118, .62, -.03], .038, .022, .04, h);
    ell([s * .13, .525, .044], [.034, .04, .027], .02, k); cap([s * .13, .52, .01], [s * .13, .13, -.008], .041, .024, .035, k); cap([s * .13, .47, .036], [s * .13, .16, .016], .0125, .01, .012, k); cap([s * .132, .45, -.022], [s * .13, .25, -.02], .034, .015, .035, k);
    for (const q of [-1, 1]) ell([s * .13 + q * .025, .1, -.006], [.0135, .016, .015], .012, ft);
    if (s > 0) {
      cap([.13, .12, -.01], [.13, .04, -.045], .024, .03, .03, ft); cap([.13, .085, .0], [.135, .032, .11], .031, .025, .035, ft);
      for (let i = 0; i < 5; i++) { const x = .098 + i * .0185, z = .135 - i * i * .0028, l = i ? .062 : .05; C.line([[x, .026, z], [x + (i - 2) * .004, .034, z + l * .5], [x + (i - 2) * .006, .012, z + l]], [.0125, .0105, .006], .007, ft); }
    } else {
      cap([-.13, .3, 0], [-.135, .03, .0], .05, .085, .06, k); ell([-.135, .03, .035], [.125, .036, .17], .06, ft); for (let i = 0; i < 5; i++) { const w = -1 + i * .5; cap([-.135 + w * .06, .025, .12], [-.135 + w * .13, .008, .24 + (i % 2) * .05], .02, .006, .03, ft); }
    }
    cap([s * .163, .8, .02], [s * .137, .33, .004], .036, .012, .05, h);
  }
  // Arms are modelled held a little away from the body, so nothing welds to a thigh
  const armTags = new Set([B.shL, B.elL, B.shR, B.elR, B.hdL, B.hdR, B.fgL, B.fgR]);
  for (const p of C.add) if (armTags.has(p[10])) { p[1] += Math.sign(p[1]) * SPLAY(p[2]); if (p[0] === 0) p[4] += Math.sign(p[4]) * SPLAY(p[5]); }
  // String between lips; weights blend head→jaw so it stretches when the mouth opens
  const strings = [];
  for (let i = 0; i < 9; i++) { const x = -.036 + i * .009; strings.push([x, 2.046, .378 - Math.abs(x) * .3, x * .9 + (rng() - .5) * .008, 1.962, .376 - Math.abs(x) * .3, .0018 + rng() * .0028]); }
  return { C, faces, strings };
}

let CACHE = null;
function buildGeometry() {
  if (CACHE) return CACHE;
  const { C, faces, strings } = sculpt(), sI = [], sW = [], info = [], maw = [], d = new Float32Array(BONES);
  // Finer clay where there is something to recognise
  const vols = [
    { lo: [-.17, 1.8, .06], hi: [.17, 2.35, .47], c: .0074 },
    { lo: [.03, 1.86, -.37], hi: [.45, 2.6, .02], c: .0092 },
    { lo: [-.52, .14, -.07], hi: [-.31, .69, .17], c: .0095 }, { lo: [.31, .14, -.07], hi: [.52, .69, .17], c: .0095 },
    { lo: [-.25, .93, -.02], hi: [.25, 1.8, .29], c: .0104 },
    { lo: [-.24, 1.3, -.34], hi: [.3, 1.84, -.06], c: .014 },
    { lo: [-.29, -.03, -.2], hi: [.29, .9, .32], c: .0125 },
    { lo: [-.52, -.03, -.34], hi: [.52, 2.28, .34], c: .0185 }
  ];
  const out = mould(C, vols, (x, y, z, nx, ny, nz, A, ao, thick) => {
    d.fill(9); let m = 9;
    for (const p of A) { const q = primDist(p, x, y, z), t = p[10]; if (q < d[t]) d[t] = q; if (q < m) m = q; }
    const w = []; for (let i = 0; i < BONES; i++) if (d[i] - m < .13) w.push([Math.exp(-(d[i] - m) / .024), i]);
    w.sort((a, b) => b[0] - a[0]); w.length = Math.min(4, w.length); let s = 0; for (const q of w) s += q[0];
    for (let i = 0; i < 4; i++) { sI.push(w[i] ? w[i][1] : 0); sW.push(w[i] ? w[i][0] / s : 0); }
    let f = 0; for (const q of faces) f = Math.max(f, 1 - Math.hypot(x - q[0], y - q[1], z - q[2]) / q[3]);
    if (y > 1.93 && z > .3) f = Math.max(f, clamp((z - .3) / .06, 0, 1) * .8);
    info.push(thick, clamp(f * 1.7, 0, 1), ao, clamp((-m - .006) / .012, 0, 1));
    const g = z > .0 ? Math.exp(-((x / .085) ** 2)) * clamp((y - 1.08) / .12, 0, 1) * clamp((1.68 - y) / .12, 0, 1) * clamp(z / .07, 0, 1) : 0; maw.push(g * x / (Math.abs(x) + .005));
  });
  const thin = (pts, radii, weights, th, side = 0) => strand(out, pts, radii, i => { const w = weights[i]; sI.push(w[0], w[1], 0, 0); sW.push(w[2], 1 - w[2], 0, 0); info.push(th, 0, 1, side ? .0 : 0); maw.push(side ? side * w[3] : 0); }, 6);
  for (const s of strings) { const P = [], R = [], W = []; for (let i = 0; i <= 5; i++) { const t = i / 5, mid = Math.sin(t * Math.PI); P.push([lerp(s[0], s[3], t), lerp(s[1], s[4], t), lerp(s[2], s[5], t)]); R.push(s[6] * (1.7 - mid * 1.05)); W.push([B.head, B.jaw, 1 - t]); } thin(P, R, W, 0); }
  // Ribs that have learned to be teeth
  for (const s of [-1, 1]) for (let i = 0; i < 9; i++) { const y = 1.575 - i * .05 - (s > 0 ? .024 : 0), q = Math.sin((y - 1.1) / .52 * 3.14), z = .155 + q * .012, w = [B.chest, B.torso, y > 1.32 ? 1 : .4, .55 + .45 * q]; thin([[s * .03, y + .006, z - .012], [s * .018, y + .002, z + .008], [s * .002, y - .006, z + .013], [-s * .011, y - .013, z + .005]], [.0068, .0062, .0042, .0009], [w, w, w, w], .12, s); }

  const [pos, nor, I, W, inf, mw] = compact(out.idx, [[out.pos, 3], [out.nor, 3], [sI, 4], [sW, 4], [info, 4], [maw, 1]]);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(I, 4)); g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(W, 4));
  g.setAttribute('aInfo', new THREE.Float32BufferAttribute(inf, 4)); g.setAttribute('aMaw', new THREE.Float32BufferAttribute(mw, 1));
  g.setIndex(new THREE.Uint32BufferAttribute(out.idx, 1)); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 1.1, 0), 3.4);
  return (CACHE = g);
}

/* ═════════════════════════════ THE MATERIAL ═════════════════════════════ */
const GOO_GLSL = /* glsl */`
float h31(vec3 p){ p = fract(p*vec3(.1031,.11369,.13787)); p += dot(p, p.yzx+19.19); return fract((p.x+p.y)*p.z); }
float vn3(vec3 x){ vec3 i=floor(x), f=fract(x); f=f*f*(3.-2.*f);
  return mix(mix(mix(h31(i),h31(i+vec3(1,0,0)),f.x),mix(h31(i+vec3(0,1,0)),h31(i+vec3(1,1,0)),f.x),f.y),
             mix(mix(h31(i+vec3(0,0,1)),h31(i+vec3(1,0,1)),f.x),mix(h31(i+vec3(0,1,1)),h31(i+vec3(1,1,1)),f.x),f.y),f.z); }
// Everything on it is always very slowly running downwards
float gooH(vec3 p, float t){
  float slow = vn3(vec3(p.x*8., p.y*4.5 + t*.32, p.z*8.));
  float run  = vn3(vec3(p.x*24., p.y*2.6 + t*.55, p.z*24.)); run *= run*run;
  return slow*.026 + run*.034;
}
float ridge(vec3 p){ return pow(1. - abs(2.*vn3(p) - 1.), 7.); }`;
const MELT_GLSL = /* glsl */`
  // Every horizontal slice of the body becomes a ring; feet in the middle, head at the rim
  float hh = clamp(transformed.y / 2.35, 0., 1.);
  float gm = clamp(uMelt*1.55 - .55*(1.-uMelt)*hh, 0., 1.); gm = gm*gm*(3.-2.*gm);
  float an = atan(transformed.z, transformed.x), rr = length(transformed.xz);
  float lobes = 1. + .2*sin(an*3.+1.3) + .13*sin(an*5.-uTime*.4) + .06*sin(an*9.+uTime*.7);
  float ringR = pow(hh, .8), pr = (.06 + .92*ringR)*lobes;
  transformed.xz = mix(transformed.xz, vec2(cos(an), sin(an))*pr, gm);
  transformed.y = mix(transformed.y, .008 + .075*sqrt(max(0., 1.-ringR*ringR)) + .012*sin(ringR*14.-uTime*2.2)*(1.-ringR), gm);
`;

export function glooMaterial(U) {
  const m = new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: .2, metalness: 0, clearcoat: .75, clearcoatRoughness: .07 });
  m.userData.uniforms = U;
  patchLit(m, {
    mirror: 2.4, key: 'gloo',
    extraVertex: sh => {
      sh.vertexShader = 'attribute vec4 aInfo; attribute float aMaw;\nvarying float vThick, vFace, vAO, vIn; varying vec3 vBind;\nuniform float uTime, uWarp, uShudder, uMelt, uMaw;\n' + GOO_GLSL + sh.vertexShader
        .replace('#include <begin_vertex>', `
          float aThick = aInfo.x, aFace = aInfo.y;
          vec3 transformed = position; vThick = aThick; vFace = aFace; vAO = aInfo.z; vIn = aInfo.w; vBind = position;
          float soft = (1. - aFace*.88) * (1. - aInfo.w*.8);
          // The seam. It opens from the middle.
          float gape = uMaw * (.86 + .14*sin(uTime*7. + position.y*9.)); transformed.x += aMaw * gape * .105 * sin(clamp((position.y-1.09)/.55, 0., 1.)*3.14159); transformed.z += abs(aMaw) * gape * (.035 - .06*aInfo.w);
          transformed += normal * (gooH(position, uTime) - .02) * soft * (.5 + uWarp*.25) * mix(.3, 1., aThick);
          // They push. It lets them, a little, and then it doesn't.
          float who = floor(position.y*4.); transformed += normal * aFace * .016 * max(0., sin(uTime*(.7+uWarp*.4) + who*2.1)) * step(position.y, 1.9);
          transformed += vec3(sin(uTime*47.+position.y*29.), sin(uTime*53.+position.x*31.)*.5, cos(uTime*43.+position.y*23.)) * .017 * uShudder;`)
        .replace('#include <project_vertex>', MELT_GLSL + '\nvNormal = normalize(mix(vNormal, normalMatrix*normalize(vec3(cos(an)*ringR*.35, 1., sin(an)*ringR*.35)), gm));\n#include <project_vertex>');
    },
    extraFragment: sh => {
      sh.fragmentShader = 'varying float vThick, vFace, vAO, vIn; varying vec3 vBind;\nuniform float uWarp, uMelt, uHuman, uMaw;\n' + GOO_GLSL + sh.fragmentShader
        .replace('#include <color_fragment>', `
          #include <color_fragment>
          float gh = gooH(vBind, uTime);
          float thin = clamp(1.-vThick, 0., 1.);
          float clot = vn3(vBind*31.);
          vec3 deep = mix(vec3(.010,.0075,.005), vec3(.034,.02,.010), clot);
          vec3 amber = mix(vec3(.034,.017,.008), vec3(.078,.041,.017), clot);
          float wax = vFace * smoothstep(.2,.75, vFace + clot*.25);
          vec3 skin = mix(vec3(.30,.27,.205), vec3(.42,.36,.27), clot) * (1. - .5*smoothstep(.55,.8, vn3(vBind*70.)));
          skin = mix(skin, vec3(.2,.075,.055), smoothstep(.62,.72, vn3(vBind*vec3(46.,18.,46.)+4.))*.55);
          // Drowned veins under the wax, and old bruising
          float vein = max(ridge(vBind*vec3(21.,13.,21.)), .7*ridge(vBind*vec3(47.,30.,47.)+7.));
          skin = mix(skin, vec3(.075,.07,.085), vein*.55); skin = mix(skin, vec3(.17,.11,.12), smoothstep(.55,.8, vn3(vBind*11.+3.))*.5);
          deep += vec3(.05,.022,.012) * vein * (.35 + .65*thin);
          diffuseColor.rgb = mix(mix(deep, amber, thin*thin*.6), skin, wax*.66*(1.-uMelt));
          float cav = mix(.22, 1., smoothstep(.15, .95, vAO)); diffuseColor.rgb *= mix(cav, 1., uMelt);
          // Inside is the only part of it that is still red
          vec3 meat = mix(vec3(.13,.012,.008), vec3(.36,.05,.03), vn3(vBind*vec3(60.,14.,60.))) * (.55 + .6*ridge(vBind*vec3(30.,70.,30.)));
          diffuseColor.rgb = mix(diffuseColor.rgb, meat * mix(.35, 1., vAO), vIn * (1.-uMelt) * (vBind.y > 1.75 ? .75 : .45 + .55*min(1., uMaw*2.)));
          // Wearing somebody: coat, trousers, the back of a head
          vec3 worn = vBind.y > 1.98 ? vec3(.028,.021,.016) : vBind.y > .98 ? vec3(.062,.056,.05) : vec3(.028,.03,.036);
          worn *= .75 + .5*vn3(vBind*vec3(60.,9.,60.)); diffuseColor.rgb = mix(diffuseColor.rgb, worn, uHuman);`)
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(roughness + .16*vn3(vBind*18.), .96, uHuman);')
        .replace('#include <normal_fragment_maps>', `
          #include <normal_fragment_maps>
          { vec3 sp = -vViewPosition, sx = dFdx(sp), sy = dFdy(sp); float hh = gh*.75 + vn3(vBind*85.+vec3(0.,uTime*.5,0.))*.0022 + vn3(vBind*vec3(210.,120.,210.))*.0011 + ridge(vBind*vec3(21.,13.,21.))*.0021*vFace;
            vec2 dH = vec2(dFdx(hh), dFdy(hh)) * mix(1., .55, vFace); vec3 r1 = cross(sy, normal), r2 = cross(normal, sx); float det = dot(sx, r1);
            det *= faceDirection; vec3 gr = sign(det)*(dH.x*r1 + dH.y*r2); normal = normalize(abs(det)*normal - gr); }`)
        .replace('#include <clearcoat_normal_fragment_maps>', 'clearcoatNormal = normal;')
        .replace('#include <lights_fragment_end>', `
          #include <lights_fragment_end>
          { // light that gets into the thin parts comes back out the colour of old varnish
            vec3 lightIn = reflectedLight.directDiffuse / max(diffuseColor.rgb, vec3(.01));
            float rim = pow(1.-clamp(dot(normal, normalize(vViewPosition)),0.,1.), 2.5);
            reflectedLight.directDiffuse += lightIn*vec3(.034,.011,.003)*(thin*thin*.8 + rim*.3)*(1.-uHuman);
            reflectedLight.directSpecular *= mix(.42, .1, uHuman); reflectedLight.indirectSpecular *= 1.-uHuman*.9; clearcoatSpecularDirect *= mix(.4, 0., uHuman); clearcoatSpecularIndirect *= 1.-uHuman;
            vec3 wr = inverseTransformDirection(reflect(-normalize(vViewPosition), normal), viewMatrix);
            vec2 env = shipLight(vWP + wr*1.9, vec3(0.)); reflectedLight.indirectSpecular += (uWarm*env.r*.13 + uRed*env.g*.3)*(.12+rim)*(1.-uHuman) * mix(.25, 1., vAO); reflectedLight.directSpecular *= mix(.35, 1., vAO); }`);
    }
  });
  const depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
  depth.onBeforeCompile = sh => { Object.assign(sh.uniforms, { uTime: SHARED.uTime }, U); sh.vertexShader = 'uniform float uTime, uMelt;\n' + sh.vertexShader.replace('#include <project_vertex>', MELT_GLSL + '\n#include <project_vertex>'); };
  m.userData.depth = depth;
  return m;
}

let eyeTex = null, glintTex = null;
function eyeTexture() {
  if (eyeTex) return eyeTex;
  const c = document.createElement('canvas'); c.width = 256; c.height = 128; const g = c.getContext('2d'), r = mulberry32(8);
  g.fillStyle = '#b9ae93'; g.fillRect(0, 0, 256, 128);
  for (let i = 0; i < 70; i++) { g.strokeStyle = `rgba(${120 + r() * 50 | 0},${20 + r() * 20 | 0},16,${.2 + r() * .5})`; g.lineWidth = .5 + r(); let a = r() * 6.28, d = 46 + r() * 20; g.beginPath(); g.moveTo(64 + Math.cos(a) * d, 64 + Math.sin(a) * d); for (let k = 0; k < 5; k++) { d -= 6; a += (r() - .5) * .4; g.lineTo(64 + Math.cos(a) * d, 64 + Math.sin(a) * d); } g.stroke(); }
  const ir = g.createRadialGradient(64, 64, 3, 64, 64, 17); ir.addColorStop(0, '#000'); ir.addColorStop(.42, '#020201'); ir.addColorStop(.5, '#6f6a4c'); ir.addColorStop(.85, '#8d8a72'); ir.addColorStop(1, '#2c281c');
  g.fillStyle = ir; g.beginPath(); g.arc(64, 64, 17, 0, 7); g.fill();
  eyeTex = new THREE.CanvasTexture(c); eyeTex.colorSpace = THREE.SRGBColorSpace; return eyeTex;
}
function glintTexture() {
  if (glintTex) return glintTex;
  const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'), q = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  q.addColorStop(0, 'rgba(255,250,225,1)'); q.addColorStop(.12, 'rgba(220,210,160,.75)'); q.addColorStop(.35, 'rgba(150,130,70,.14)'); q.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = q; g.fillRect(0, 0, 64, 64); return (glintTex = new THREE.CanvasTexture(c));
}

/* ═════════════════════════════ RIG ═════════════════════════════ */
// Things it does when it thinks it has a moment. [seconds in, seconds held, seconds out]
const ACTS = { listen: [.22, 2.6, .5], sag: [1.6, .5, .18], unfold: [1.9, 2.4, 1.1], weep: [1.1, 3.2, .16], offer: [2.2, 1.6, .7], gape: [1.3, 1.8, .5], count: [.8, 3, .6], rock: [1, 4, 1] };
const ACT_NAMES = Object.keys(ACTS), ease = t => t * t * (3 - 2 * t);

export class GlooRig {
  constructor(U) {
    this.U = U || {}; for (const [k, v] of [['uWarp', 1], ['uShudder', 0], ['uMelt', 0], ['uHuman', 0], ['uMaw', 0]]) this.U[k] ||= { value: v };
    const G = (p, x, y, z, name) => { const g = new THREE.Group(); g.position.set(x, y, z); g.name = name; p?.add(g); g.userData.w = [x, y, z]; if (p) { const o = p.userData.w; g.position.set(x - o[0], y - o[1], z - o[2]); } return g; };
    const root = this.root = G(null, 0, 0, 0, 'Root');
    this.torsoPivot = G(root, 0, TORSO_Y, 0, 'Torso'); this.chest = G(this.torsoPivot, 0, 1.4, -.06, 'Chest'); this.neck = G(this.chest, 0, 1.9, .05, 'Neck');
    this.headBone = G(this.neck, 0, 2.05, .22, 'Head'); this.jaw = G(this.headBone, 0, 2.07, .27, 'Jaw');
    this.arms = []; this.legs = []; this.small = []; const b = []; b[B.root] = root; b[B.torso] = this.torsoPivot; b[B.chest] = this.chest; b[B.neck] = this.neck; b[B.head] = this.headBone; b[B.jaw] = this.jaw;
    for (const sx of [-1, 1]) {
      const R = sx > 0 ? 'R' : 'L', shoulder = G(this.chest, sx * .25, 1.88, .06, 'Shoulder' + R), elbow = G(shoulder, sx * (.25 + SPLAY(1.23)), 1.23, .06, 'Elbow' + R), hand = G(elbow, sx * (.25 + SPLAY(.655)), .655, .06, 'Hand' + R), fingers = G(hand, sx * (.25 + SPLAY(.53)), .53, .055, 'Fingers' + R);
      this.arms.push({ shoulder, elbow, hand, fingers, sx, curl: .1 }); b[B['sh' + R]] = shoulder; b[B['el' + R]] = elbow; b[B['hd' + R]] = hand; b[B['fg' + R]] = fingers;
      const hip = G(root, sx * .125, HIP_Y, 0, 'Hip' + R), knee = G(hip, sx * .13, .525, .01, 'Knee' + R), foot = G(knee, sx * .13, .1, 0, 'Foot' + R); this.legs.push({ hip, knee, foot, sx, lastStepSign: 0 }); b[B['hip' + R]] = hip; b[B['kn' + R]] = knee; b[B['ft' + R]] = foot;
      const a = G(this.chest, sx * .13, 1.53, .07, 'Small' + R), f = G(a, sx * .135, 1.305, .15, 'SmallF' + R); this.small.push({ a, f, sx, t: 0, x: 0, z: 0 }); b[B['a' + R]] = a; b[B['f' + R]] = f;
    }
    this.rider = G(this.chest, ...RIDER.neck, 'Rider'); this.rArm = G(this.chest, ...RIDER.sh, 'RiderArm'); this.rFore = G(this.rArm, ...RIDER.el, 'RiderFore'); b[B.rider] = this.rider; b[B.rArm] = this.rArm; b[B.rFore] = this.rFore;
    this.loose = { x: 0, z: 0, vx: 0, vz: 0, t: 0, wx: 0, wz: 0, ax: 0, az: 0, ay: 0 };

    this.mat = glooMaterial(this.U);
    this.mesh = new THREE.SkinnedMesh(buildGeometry(), this.mat);
    this.mesh.customDepthMaterial = this.mat.userData.depth;
    this.mesh.castShadow = this.mesh.receiveShadow = true; this.mesh.frustumCulled = false;
    root.add(this.mesh); root.updateMatrixWorld(true);
    this.skeleton = new THREE.Skeleton(b); this.mesh.bind(this.skeleton);

    // A passenger, for when it would rather be one
    this.skin = new THREE.SkinnedMesh(new THREE.BufferGeometry(), bodyMaterial()); whenSculpted('disguise', g => { this.skin.geometry = g; this.dressed = true; }, () => disguiseGeometry(B)); this.skin.castShadow = this.skin.receiveShadow = true; this.skin.frustumCulled = false; this.skin.visible = false; root.add(this.skin); this.skin.bind(this.skeleton);

    // Teeth: ordinary, human, slightly too many
    const tm = lit({ color: 0x9d8d6a, roughness: .28 }), tg = new THREE.BoxGeometry(.0088, .017, .006, 1, 1, 1);
    this.teeth = [];
    const row = (parent, y, z0, up) => { for (let i = 0; i < 9; i++) { const a = (i - 4) / 4, t = new THREE.Mesh(tg, tm); t.position.set(a * .036, y + (i % 3) * .0015 * up, z0 - a * a * .022); t.rotation.set(0, -a * .5, (i * 37 % 7 - 3) * .035); t.scale.y = 1 + (i * 53 % 5) * .13; parent.add(t); this.teeth.push(t); } };
    row(this.headBone, -.012, .157, 1); row(this.jaw, -.108, .108, -1);

    // Eyes: two where they should be. The rest open when they feel like it.
    const eg = new THREE.SphereGeometry(1, 18, 14);
    this.ballMat = lit({ map: eyeTexture(), roughness: .06, emissive: 0x8d8468, emissiveIntensity: .0, emissiveMap: eyeTexture() }, { mirror: 2, key: 'eye' });
    this.balls = [];
    const ball = (bone, x, y, z, r, fixed) => { const e = new THREE.Mesh(eg, this.ballMat), o = bone.userData.w; e.position.set(x - o[0], y - o[1], z - o[2]); e.scale.setScalar(fixed ? r : 1e-4); bone.add(e); this.balls.push({ e, r, fixed, open: fixed ? 1 : 0, want: fixed ? 1 : 0, t: 1 + this.balls.length * .7, lx: 0, ly: 0 }); };
    ball(this.headBone, -.044, 2.142, .377, .026, true); ball(this.headBone, .044, 2.138, .376, .028, true);
    ball(this.chest, .17, 1.82, .092, .022); ball(this.chest, -.14, 1.75, .105, .017); ball(this.chest, .15, 1.5, .1, .019); ball(this.torsoPivot, -.075, 1.17, .145, .015);
    ball(this.torsoPivot, .07, 1.12, .145, .021); ball(this.chest, -.2, 1.885, .098, .013); ball(this.arms[0].shoulder, -.255 - SPLAY(1.62), 1.62, .1, .016); ball(this.arms[1].elbow, .25 + SPLAY(1.12), 1.12, .088, .014);

    // Faint retro-reflection for when all you can see of it is that
    this.eyeMat = new THREE.SpriteMaterial({ map: glintTexture(), transparent: true, opacity: 0, depthWrite: false, fog: false, blending: THREE.AdditiveBlending });
    this.eyes = [-1, 1].map(s => { const e = new THREE.Sprite(this.eyeMat); e.position.set(s * .044, .09, .195); this.headBone.add(e); return e; });
    this.root.skeleton = { getBoneByName: () => this.headBone };
    this.stride = 0; this.form = { melt: 0, ceil: 0, crawl: 0, human: 0 };
    this.act = null; this.actT = 4; this.hitchT = 0; this.hitchOn = false; this.held = 0; this.pv = 0; this.lead = 1; this.t = 0;
    this.root.scale.setScalar(SIZE);
  }

  set visible(v) { this.root.visible = v; }
  headWorld(out) { return this.headBone.localToWorld(out.set(0, .08, .1)); }

  /** Back to a neutral standing body (used before anything else takes over the joints). */
  neutral() {
    Object.assign(this.form, { melt: 0, ceil: 0, crawl: 0, human: 0 }); this.U.uMelt.value = this.U.uHuman.value = this.U.uMaw.value = 0; for (const t of this.teeth) t.visible = true;
    this.root.position.set(0, 0, 0); this.root.rotation.set(0, 0, 0); this.root.scale.setScalar(SIZE); this.act = null; this.mesh.visible = true; this.skin.visible = false;
    this.torsoPivot.position.y = TORSO_Y; this.chest.rotation.set(0, 0, 0); this.neck.rotation.set(0, 0, 0); this.cloak(0);
    for (const l of this.legs) { l.hip.position.y = HIP_Y; l.hip.rotation.set(0, 0, l.sx * .04); l.knee.rotation.set(.15, 0, 0); l.foot.rotation.set(-.12, 0, 0); }
    for (const a of this.arms) { a.shoulder.rotation.set(0, 0, 0); a.elbow.rotation.set(-.2, 0, 0); a.hand.rotation.set(0, 0, 0); a.fingers.rotation.set(0, 0, 0); }
  }
  /** Fold away everything a passenger would not have. */
  cloak(hu) { const k = Math.max(.02, 1 - hu); this.rider.scale.setScalar(k); this.rArm.scale.setScalar(k); for (const m of this.small) m.a.scale.setScalar(k); for (const a of this.arms) a.fingers.scale.setScalar(1 - hu * .45); }

  updateEyes(dt, target, { alert = 0, glow = 0 } = {}) {
    this.ballMat.emissiveIntensity = lerp(this.ballMat.emissiveIntensity, glow, Math.min(1, dt * 8));
    for (const b of this.balls) {
      if (!b.fixed && (b.t -= dt) <= 0) { b.want = b.want ? 0 : (Math.random() < .3 + alert * .6 ? 1 : 0); b.t = b.want ? 1.5 + Math.random() * 5 : .5 + Math.random() * 4 * (1.2 - alert); }
      b.open += (b.want * (1 - this.form.melt * (b.fixed ? 0 : 1)) - b.open) * Math.min(1, dt * 7);
      b.e.visible = b.open > .03 && this.form.melt < .1 && this.form.human < .6;
      if (!b.e.visible) continue;
      b.e.scale.setScalar(b.r * b.open);
      if (Math.random() < dt * 1.6) { b.lx = (Math.random() - .5) * .5; b.ly = (Math.random() - .5) * .3; }
      b.lx *= 1 - Math.min(1, dt * 2.2); b.ly *= 1 - Math.min(1, dt * 2.2);
      b.e.lookAt(V.set(target.x + b.lx * 2, target.y + b.ly * 2, target.z + b.lx));
    }
  }

  /** The parts that are not in charge of anything: fingers, the seam, small arms, and the one on its back. */
  flourish(dt, { rage = 0, maw = 0, grip = .1, jolt = 0, hu = 0 } = {}) {
    const k = q => Math.min(1, dt * q), L = this.loose; this.t += dt; const t = this.t;
    this.U.uMaw.value += (maw * (1 - hu) - this.U.uMaw.value) * k(maw > this.U.uMaw.value ? 9 : 4);
    for (const a of this.arms) {
      const wave = Math.sin(t * (1.1 + rage * 5) + a.sx * 1.7) * .1 + Math.sin(t * 2.7 + a.sx) * .05; a.curl += (grip + wave * (1 - hu) - a.curl) * k(10);
      a.fingers.rotation.z = -a.sx * a.curl; a.hand.rotation.z += (-a.sx * a.curl * .35 - a.hand.rotation.z) * k(8);
    }
    for (const M of this.small) {                                          // they just reach
      if ((M.t -= dt) <= 0) { M.t = .2 + Math.random() * (rage > .5 ? .35 : 2.2); M.x = -.2 - Math.random() * (.9 + rage * 1); M.z = M.sx * (Math.random() - .35) * .8; }
      M.a.rotation.x += (M.x * (1 - hu) - M.a.rotation.x) * k(6); M.a.rotation.z += (M.z - M.a.rotation.z) * k(6); M.f.rotation.x += (M.x * .8 - M.f.rotation.x) * k(5);
    }
    // Head and arm on springs: they lag, overshoot, flop. Now and then they try something of their own.
    if ((L.t -= dt) <= 0) { const wild = Math.random() < .35 + rage * .4; L.t = wild ? .25 + Math.random() * .7 : 1 + Math.random() * 3; L.wx = wild ? (Math.random() - .5) * 1.5 : .1; L.wz = wild ? (Math.random() - .5) * 1.2 : 0; L.ax = (Math.random() - .5) * (wild ? 1.7 : .5); L.az = (Math.random() - .6) * (wild ? 1.3 : .4); L.ay = -Math.random() * (wild ? 1.5 : .4); }
    const h = Math.min(dt, .05); L.vx += ((L.wx - L.x) * 70 - L.vx * 6 - jolt * 34) * h; L.vz += ((L.wz - L.z) * 60 - L.vz * 5 + jolt * 16 * Math.sin(t * 9)) * h; L.x = clamp(L.x + L.vx * h, -.9, .9); L.z = clamp(L.z + L.vz * h, -.8, .8);
    this.rider.rotation.set(L.x, L.z * .7, L.z); this.rArm.rotation.x += (L.ax + L.x * .4 - this.rArm.rotation.x) * k(5); this.rArm.rotation.z += (L.az - this.rArm.rotation.z) * k(5); this.rFore.rotation.x += (L.ay - this.rFore.rotation.x) * k(6);
  }

  /**
   * s: { t, speed, reach, lit, agony, chasing, jaw, headYaw, headRoll, twitch, H, near, still }
   * The four "form" values blend between bodies: standing, crawling, ceiling, human, puddle.
   */
  pose(dt, s) {
    const f = this.form, c = f.crawl, hu = f.human * (1 - c), up = 1 - c;
    this.U.uMelt.value = f.melt; this.U.uHuman.value = hu;
    for (const t of this.teeth) t.visible = f.melt < .1 && hu < .6;
    this.skin.visible = !!this.dressed && hu > .42 && f.melt < .5; this.mesh.visible = !this.dressed || hu < .72 || f.melt >= .5;                   // for a moment there is both
    this.root.rotation.z = Math.PI * f.ceil; this.root.position.y = s.H * f.ceil; this.root.scale.setScalar(lerp(SIZE, .8, hu));

    // Sometimes it only moves on some of the frames
    if ((this.hitchT -= dt) <= 0) { this.hitchOn = !this.hitchOn && hu < .3 && !s.still && Math.random() < (s.chasing ? .55 : .35); this.hitchT = this.hitchOn ? .35 + Math.random() * 1.1 : .6 + Math.random() * 4; }
    if (this.hitchOn && f.melt < .2) { this.held += dt; if (this.held < .085) return; dt = this.held; } this.held = 0;
    const k = q => Math.min(1, dt * q), mv = clamp(s.speed / 3.1, 0, 2.2), jolt = clamp((s.speed - this.pv) * .5, -1.5, 1.5); this.pv += (s.speed - this.pv) * k(6);
    // The left leg is mostly glue. It gets dragged, and everything above it compensates.
    const st = this.stride + Math.sin(this.stride) * .38 * up;

    // Idle business
    if (ACTS[s.act] && this.act?.n !== s.act) this.act = { n: s.act, t: 0, s: this.t % 2 < 1 ? 1 : -1 };
    const asked = !!ACTS[s.act], A = this.act, idle = asked || mv < .12 && !s.chasing && !s.agony && !s.still && f.melt < .1 && f.crawl < .1 && f.ceil < .1 && hu < .1; let e = 0, act = '';
    if (A) { const [i, h, o] = ACTS[A.n]; A.t = asked ? Math.min(A.t + dt, i + h * .5) : A.t + dt; if (!idle && A.t < i + h) A.t = Math.max(A.t, i + h + o * (1 - Math.min(1, A.t / i))); e = A.t < i ? ease(A.t / i) : A.t < i + h ? 1 : 1 - ease(Math.min(1, (A.t - i - h) / o)); act = A.n; if (A.t >= i + h + o) { this.act = null; this.actT = 1.5 + Math.random() * 6; } }
    else if (idle && (this.actT -= dt) <= 0) { let n; do n = ACT_NAMES[Math.random() * ACT_NAMES.length | 0]; while (n === this.lastAct); this.act = { n: this.lastAct = n, t: 0, s: Math.random() < .5 ? -1 : 1 }; }
    const is = n => act === n ? e : 0, side = A?.s || 1, quiet = 1 - is('listen');

    const drop = mv > .05 ? Math.abs(Math.sin(st)) * .06 * mv + Math.max(0, Math.sin(st)) * .045 * Math.min(1, mv) : 0, breathe = Math.sin(s.t * 1.35) * .012 * quiet;
    const T = this.torsoPivot, Q = this.chest, N = this.neck, H = this.headBone;
    T.position.y = lerp(TORSO_Y - drop + breathe - is('sag') * .24 - is('weep') * .08 + is('unfold') * .05, .64 + Math.sin(st * 2) * .03, c);
    const tx = lerp(lerp(s.agony ? .42 : s.chasing ? .3 : .07, -.12, hu) + is('sag') * .5 - is('unfold') * .22 + is('weep') * .22 + is('rock') * .2 * Math.sin(s.t * 2.6), 1.3, c);
    T.rotation.x += (tx - T.rotation.x) * k(7);
    T.rotation.z += ((s.agony ? (Math.random() - .5) * .5 : (Math.sin(st) * .11 * Math.min(1, mv) + s.sway) * (1 - hu)) * lerp(1, .5, c) + is('listen') * side * .08 - T.rotation.z) * k(9);
    T.rotation.y += (Math.sin(st) * (.13 * mv * up + .22 * c) - T.rotation.y) * k(9);
    // Shoulders turn against the hips, and the spine coils before it uncoils
    const qx = (1 - hu) * up * (s.chasing ? .16 + .07 * Math.sin(st * 2) : .1 + breathe * 2) - is('unfold') * .42 + is('sag') * .35 + is('weep') * .3 - is('gape') * .2 - c * .12;
    Q.rotation.x += (qx - Q.rotation.x) * k(8); Q.rotation.y += (-Math.sin(st - .5) * .3 * Math.min(1.2, mv) * lerp(1, .6, c) * (1 - hu * .6) - Q.rotation.y) * k(10); Q.rotation.z += (-T.rotation.z * .8 + (s.agony ? (Math.random() - .5) * .4 : 0) - Q.rotation.z) * k(10);
    N.rotation.x += ((1 - hu) * up * (s.chasing ? .12 : .04) - is('unfold') * .12 + is('sag') * .5 + is('weep') * .35 - c * .3 - N.rotation.x) * k(9); N.rotation.z += (is('listen') * side * .45 - N.rotation.z) * k(14); N.rotation.y += (s.headYaw * .4 - N.rotation.y) * k(s.snap ? 26 : 6);

    // The head stays level while everything under it lurches
    const pitch = lerp((s.chasing ? .02 : .1) + (s.lit ? .16 * Math.sin(s.t * 31) : Math.sin(s.t * 1.9) * .05 * quiet) + is('unfold') * .34 + is('sag') * .5 + is('weep') * .3 - is('gape') * .5, .3, hu), hx = lerp(pitch - T.rotation.x - Q.rotation.x - N.rotation.x, -1.05, c);
    H.rotation.x += (clamp(hx, -1.3, .8) - H.rotation.x) * k(11);
    H.rotation.z += ((s.headRoll * quiet + is('listen') * side * .85) * (1 - hu) - T.rotation.z * .5 * up - H.rotation.z) * k(16);
    H.rotation.y += (s.headYaw * .6 - (T.rotation.y + Q.rotation.y) * up * .9 - H.rotation.y) * k(s.snap ? 26 : 7);
    this.jaw.rotation.x += ((s.jaw + is('gape') * 1.1 + is('unfold') * .25) * (1 - hu) - this.jaw.rotation.x) * k(12);

    for (let i = 0; i < 2; i++) {
      const L = this.legs[i], ph = st + i * Math.PI, sn = Math.sin(ph), cs = Math.cos(ph), g = Math.min(1.35, mv), lame = L.sx < 0 ? lerp(.3, 1, Math.max(c, hu)) : 1;
      const swing = sn * lerp(.4, .54, lame) * g, lift = Math.max(0, cs) * .66 * g * lame, bend = is('sag') * .75 + is('weep') * .3 - is('unfold') * .05;
      L.hip.position.y = lerp(HIP_Y - drop - is('sag') * .24 - is('weep') * .08, .64, c);
      const hipX = lerp(swing - lift * .5 - bend * .62, -.15 + sn * .55 * g, c), kneeX = lerp(.14 + lift * 1.35 + bend * 1.3, 0, c);
      L.hip.rotation.x += (hipX - L.hip.rotation.x) * k(14); L.hip.rotation.z += (L.sx * lerp(.05 + .02 * Math.sin(s.t * 1.7) + (lame < 1 ? .1 * g : 0), 1.22 + Math.max(0, cs) * .25 * g, c) - L.hip.rotation.z) * k(14);
      L.knee.rotation.x += (kneeX - L.knee.rotation.x) * k(14); L.knee.rotation.z += (-L.sx * 1.28 * c - L.knee.rotation.z) * k(14);
      L.foot.rotation.x += (lerp(clamp(-(hipX + kneeX) * .85 + (cs > 0 ? .3 * lift : 0), -.9, .7), .3, c) - L.foot.rotation.x) * k(16);

      const R = this.arms[i], ap = st + (1 - i) * Math.PI, as = Math.sin(ap), walk = as * .34 * Math.min(1.2, mv), lead = R.sx === this.lead ? 1 : .55;
      const tw = s.agony ? (Math.random() - .5) * .7 : Math.sin(s.t * 1.9 + i * 2.1) * .05 * quiet, mine = R.sx === side ? 1 : 0;
      const px = lerp(lerp(-s.reach * 1.5 * lead + walk * (1 - s.reach * .6) + tw, .02, hu) - is('weep') * 2.35 - is('offer') * mine * 1.5 - is('count') * mine * .8 - is('gape') * .25 + is('sag') * -.5, -1.62 + as * .6 * g, c);
      const pz = R.sx * (lerp(lerp(.0 + s.reach * .1, -.02, hu), .78 + Math.max(0, Math.cos(ap)) * .3 * g, c) + is('unfold') * .55 + is('gape') * .5 - is('weep') * .32);
      const ex = lerp(lerp(-.3 - s.reach * .5 * lead - Math.max(0, -walk) * .5, -.06, hu), 0, c) - is('weep') * 1.55 - is('count') * mine * 1.3 - is('unfold') * .25;
      R.shoulder.rotation.x += (px - R.shoulder.rotation.x) * k(11); R.shoulder.rotation.z += (pz - R.shoulder.rotation.z) * k(11); R.shoulder.rotation.y *= 1 - k(8);
      R.elbow.rotation.x += (ex - R.elbow.rotation.x) * k(12); R.elbow.rotation.z += (-R.sx * .72 * c - R.elbow.rotation.z) * k(12);
      R.hand.rotation.x += (lerp(s.reach * -.35 * lead + is('offer') * mine * -.3 + Math.sin(s.t * 1.3 + i) * .08, -.5, c) - R.hand.rotation.x) * k(8);
    }
    const near = s.near ?? 9, grab = s.chasing ? (near < 2.2 ? .75 : -.42) : is('count') ? .5 + .5 * Math.sin(s.t * 5) : is('offer') ? -.3 : is('weep') ? -.15 : .12;
    const maw = s.chasing ? clamp((6.5 - near) / 4, .12, 1) * (.8 + .2 * Math.sin(s.t * 13)) : is('gape') * (.75 + .2 * Math.sin(s.t * 3)) + .07 + .05 * Math.sin(s.t * 1.35);
    this.flourish(dt, { rage: s.chasing || s.agony ? 1 : 0, maw, grip: lerp(grab, .1, hu), jolt, hu }); this.cloak(hu);
  }

  dispose() { this.mat.dispose(); this.mat.userData.depth.dispose(); this.eyeMat.dispose(); this.ballMat.dispose(); }
}

/* ═════════════════════════════ STRANDS ═════════════════════════════ */
const SEG = 9, SIDES = 5;
export class GlueStrands {
  constructor(scene, count = 14) {
    this.n = count; this.s = [];
    const vN = count * SEG * SIDES; this.p = new Float32Array(vN * 3); this.nn = new Float32Array(vN * 3);
    const idx = []; for (let a = 0; a < count; a++) for (let i = 0; i < SEG - 1; i++) for (let j = 0; j < SIDES; j++) { const b = a * SEG * SIDES + i * SIDES, q = b + j, w = b + (j + 1) % SIDES; idx.push(q, w, q + SIDES, w, w + SIDES, q + SIDES); }
    const g = this.geo = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(this.p, 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('normal', new THREE.BufferAttribute(this.nn, 3).setUsage(THREE.DynamicDrawUsage)); g.setIndex(idx);
    this.mesh = new THREE.Mesh(g, lit({ color: 0x3a1f0c, roughness: .12, side: THREE.DoubleSide }, { mirror: 2.2, key: 'str' })); this.mesh.frustumCulled = false; this.mesh.castShadow = true; scene.add(this.mesh);
    for (let i = 0; i < count; i++) this.s.push({ on: false, life: 0, snap: 0, a: new THREE.Vector3(), b: new THREE.Vector3(), r: .01, wait: Math.random() * 2, src: 0, off: new THREE.Vector3(), max: 1.5 });
  }
  hide() { for (const s of this.s) s.on = false; this.mesh.visible = false; }
  update(dt, rig, world, H, density) {
    const src = [rig.arms[0].elbow, rig.arms[1].elbow, rig.arms[0].shoulder, rig.arms[1].shoulder, rig.headBone, rig.torsoPivot];
    let any = false;
    this.s.forEach((s, n) => {
      const bone = src[s.src];
      if (!s.on) {
        this.flat(n);
        if ((s.wait -= dt) > 0 || Math.random() > density) return;
        s.wait = .1 + Math.random() * .9; s.src = Math.random() * src.length | 0;
        s.off.set((Math.random() - .5) * .12, s.src < 4 ? -Math.random() * .6 : Math.random() * .5, (Math.random() - .5) * .16);
        src[s.src].localToWorld(s.a.copy(s.off));
        const a = Math.random() * 6.283, el = (Math.random() - .25) * 1.7, dx = Math.cos(a) * Math.cos(el), dz = Math.sin(a) * Math.cos(el), dy = Math.sin(el);
        for (let d = .1; d < 2.5; d += .08) {
          const x = s.a.x + dx * d, y = s.a.y + dy * d, z = s.a.z + dz * d;
          if (y >= H || y <= 0 || world.blocked(x, z)) { s.b.set(x, clamp(y, .01, H - .01), z); s.on = true; s.life = 0; s.snap = 0; s.max = d + .25 + Math.random() * .9; s.r = .006 + Math.random() * .016; break; }
        }
        return;
      }
      any = true; s.life += dt; bone.localToWorld(s.a.copy(s.off));
      const L = s.a.distanceTo(s.b);
      if (!s.snap && (L > s.max || s.life > 7)) s.snap = 1e-3;
      if (s.snap) { s.snap += dt * 5; if (s.snap >= 1) { s.on = false; s.wait = Math.random() * .8; this.flat(n); return; } }
      const grow = Math.min(1, s.life * 5), stretch = clamp(L / s.max, .2, 1), sag = (1.1 - stretch) * L * .38 + s.snap * .5;
      const base = n * SEG * SIDES;
      for (let i = 0; i < SEG; i++) {
        const t = i / (SEG - 1), q = 2 * t - 1; let x = lerp(s.a.x, s.b.x, t), y = lerp(s.a.y, s.b.y, t) - sag * (1 - q * q), z = lerp(s.a.z, s.b.z, t);
        if (s.snap) { const e = t < .5 ? 0 : 1, m = s.snap * .85; x = lerp(x, e ? s.b.x : s.a.x, m); z = lerp(z, e ? s.b.z : s.a.z, m); y = lerp(y, (e ? s.b.y : s.a.y) - s.snap * .3, m); }
        y = Math.max(.008, y);
        let rad = s.r * grow * (.2 + 1.5 * q * q * q * q + (1 - stretch) * .6); if (s.snap && Math.abs(q) < .2) rad *= 1 - Math.min(1, s.snap * 4);
        const dx = s.b.x - s.a.x, dz = s.b.z - s.a.z, dl = Math.hypot(dx, dz) || 1, hx = -dz / dl, hz = dx / dl, flat = Math.abs(s.b.y - s.a.y) / (L || 1);
        for (let j = 0; j < SIDES; j++) { const w = j / SIDES * 6.2832, cw = Math.cos(w), sw = Math.sin(w), nx = hx * cw + dx / dl * sw * flat, ny = sw * (1 - flat * .8), nz = hz * cw + dz / dl * sw * flat, o = (base + i * SIDES + j) * 3; this.p[o] = x + nx * rad; this.p[o + 1] = y + ny * rad; this.p[o + 2] = z + nz * rad; this.nn[o] = nx; this.nn[o + 1] = ny; this.nn[o + 2] = nz; }
      }
      s.dirty = true;
    });
    this.mesh.visible = any;
    if (any) { this.geo.attributes.position.needsUpdate = true; this.geo.attributes.normal.needsUpdate = true; }
  }
  flat(n) { const s = this.s[n]; if (s.dirty === false) return; s.dirty = false; this.p.fill(0, n * SEG * SIDES * 3, (n + 1) * SEG * SIDES * 3); }
}

/* ═════════════════════════════ DRIPS ═════════════════════════════ */
export class GlueDrips {
  constructor(scene, count = 30) {
    const g = new THREE.SphereGeometry(1, 7, 6); this.n = count; this.d = [];
    this.mesh = new THREE.InstancedMesh(g, lit({ color: 0x241208, roughness: .1 }, { mirror: 2.2, key: 'str' }), count); this.mesh.frustumCulled = false; scene.add(this.mesh);
    this.m = new THREE.Matrix4(); for (let i = 0; i < count; i++) { this.d.push({ on: false, x: 0, y: 0, z: 0, v: 0, r: .02 }); this.mesh.setMatrixAt(i, this.m.makeScale(0, 0, 0)); }
  }
  spawn(x, y, z, r = .01 + Math.random() * .018, v = 0) { const q = this.d.find(e => !e.on); if (q) Object.assign(q, { on: true, x, y, z, r, v }); }
  update(dt, onSplat) {
    let dirty = false;
    this.d.forEach((q, i) => {
      if (!q.on) return; dirty = true; q.v += 9.8 * dt; q.y -= q.v * dt;
      if (q.y <= .01) { q.on = false; this.mesh.setMatrixAt(i, this.m.makeScale(0, 0, 0)); onSplat?.(q); return; }
      const s = 1 + Math.min(2.2, q.v * .4); this.m.makeScale(q.r / Math.sqrt(s), q.r * s, q.r / Math.sqrt(s)); this.m.setPosition(q.x, q.y, q.z); this.mesh.setMatrixAt(i, this.m);
    });
    if (dirty) this.mesh.instanceMatrix.needsUpdate = true;
  }
}
