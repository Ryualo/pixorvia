// ═══════════════════════════════════════════════════════════════════════════════
// THE BODY
//
// Nothing about it matches. Its right side has swollen into one enormous shoulder,
// blistered and sprouting jointed horns, with an arm that hangs almost to the floor.
// Its left side grew three: one held high from the shoulder, one from the ribs, one
// from the hip. A pale bald head sits on top, mid-scream.
//
// Sculpted once as a signed-distance field, meshed into a single skin and weighted to
// the skeleton described here. It faces +z, so its own right-hand side is -x.
// ═══════════════════════════════════════════════════════════════════════════════
import * as THREE from 'three';
import { Clay, mouldSteps, strand, compact, primDist, clamp, lerp } from './sculpt.js';

/* ═════════════════════════════ SKELETON (bind pose) ═════════════════════════════ */
export const JOINTS = [];                     // [name, parent index, x, y, z]
export const B = {};
const joint = (name, parent, p) => { B[name] = JOINTS.length; JOINTS.push([name, parent === null ? -1 : B[parent], ...p]); return p; };

export const HIP_Y = 1.1;
joint('root', null, [0, 0, 0]); joint('pelvis', 'root', [-.02, HIP_Y, -.02]); joint('belly', 'pelvis', [-.02, 1.28, -.045]); joint('chest', 'belly', [-.03, 1.5, -.06]);
joint('neck', 'chest', [-.03, 1.87, -.01]); joint('head', 'neck', [-.026, 2.06, .035]); joint('jaw', 'head', [-.026, 2.125, .075]);
// Loose weight: things with bone in them that nevertheless swing
joint('mass', 'chest', [-.3, 1.78, -.02]); joint('horns', 'mass', [-.28, 1.93, -.1]); joint('flab', 'chest', [-.16, 1.62, .03]); joint('gut', 'belly', [-.02, 1.33, .03]);

/** Every limb, root to tip. `hand`: scale, finger length, which way fingers and palm point. */
export const ARMS = [
  { id: 'big', side: -1, on: 'chest', p: [[-.355, 1.74, -.005], [-.555, 1.18, -.04], [-.585, .69, .045]], hand: { s: 1.92, long: 1.32, dir: [.04, -1, .12], palm: [.96, 0, -.28], curl: .3, spread: .17 } },
  { id: 'top', side: 1, on: 'chest', p: [[.195, 1.885, -.015], [.445, 2.085, -.04], [.625, 1.835, .055]], hand: { s: 1.34, long: 1.38, dir: [.14, -1, .12], palm: [-.9, -.1, -.4], curl: .42, spread: .2 } },
  { id: 'mid', side: 1, on: 'chest', p: [[.165, 1.605, -.07], [.365, 1.495, -.07], [.54, 1.355, .035]], hand: { s: 1.14, long: 1.36, dir: [.4, -1, .12], palm: [-.9, -.3, -.4], curl: .42, spread: .2 } },
  { id: 'low', side: 1, on: 'pelvis', p: [[.165, 1.265, -.05], [.315, 1.205, -.075], [.395, 1.06, .015]], hand: { s: .96, long: 1.3, dir: [.18, -1, .14], palm: [-.9, -.1, -.4], curl: .4, spread: .21 } }
];
export const LEGS = [
  { id: 'legR', side: -1, on: 'pelvis', p: [[-.135, 1.07, -.01], [-.158, .615, .06], [-.165, .115, -.045]] },
  { id: 'legL', side: 1, on: 'pelvis', p: [[.105, 1.07, -.02], [.16, .615, .045], [.178, .115, -.055]] }
];

/** Where every knuckle of a hand is, from the wrist out. Fingers follow D, the palm faces N. */
function handFrame(wrist, h, side) {
  const D = new THREE.Vector3(...h.dir).normalize(), N = new THREE.Vector3(...h.palm), O = new THREE.Vector3(...wrist);
  N.addScaledVector(D, -N.dot(D)).normalize(); const X = new THREE.Vector3().crossVectors(D, N).multiplyScalar(side), s = h.s;
  const P = (x, y, z) => O.clone().addScaledVector(X, x * s).addScaledVector(D, y * s).addScaledVector(N, z * s).toArray();
  const L = [.08, .092, .085, .066], fingers = [];
  for (let f = 0; f < 4; f++) {
    let x = -.031 + f * .0205, y = .085 - Math.abs(f - 1.2) * .004, z = -.004, a = h.curl * .5; const w = (f - 1.5) * h.spread, pts = [P(x, y, z)];
    for (const q of [.47, .31, .25]) { const l = L[f] * q * h.long; x += Math.sin(w) * l; y += Math.cos(a) * l; z += Math.sin(a) * l; pts.push(P(x, y, z)); a += h.curl * (.8 + f * .07); }
    fingers.push(pts);
  }
  fingers.unshift([P(-.026, .026, .006), P(-.056, .056, .016), P(-.072, .056 + .03 * h.long, .03), P(-.074, .056 + .052 * h.long, .044)]);
  return { P, fingers, D: D.toArray(), N: N.toArray() };
}
for (const a of ARMS) {
  joint(a.id + 'Sh', a.on, a.p[0]); joint(a.id + 'El', a.id + 'Sh', a.p[1]); joint(a.id + 'Hd', a.id + 'El', a.p[2]);
  a.frame = handFrame(a.p[2], a.hand, a.side);
  a.frame.fingers.forEach((q, i) => { joint(a.id + 'F' + i, a.id + 'Hd', q[0]); joint(a.id + 'G' + i, a.id + 'F' + i, q[1]); });
}
for (const l of LEGS) { joint(l.id + 'Hip', l.on, l.p[0]); joint(l.id + 'Kn', l.id + 'Hip', l.p[1]); joint(l.id + 'Ft', l.id + 'Kn', l.p[2]); joint(l.id + 'Toe', l.id + 'Ft', [l.p[2][0], .03, l.p[2][2] + .17]); }
const BONES = JOINTS.length;

/* ═════════════════════════════ THE SCULPT ═════════════════════════════ */
// A primitive's tag is its bone plus what it is made of
const FLESH = 0, PALE = 1, BONE = 2, RAW = 3, BOIL = 4, MATS = 5;
const tag = (bone, mat = FLESH) => bone + mat * 128;

function sculpt() {
  const C = new Clay(), b = B, V3 = THREE.Vector3;
  const cap = (p, q, ra, rb, k, t) => C.cap(p, q, ra, rb, k, t), ell = (c, r, k, t) => C.ell(c, typeof r === 'number' ? [r, r, r] : r, k, t), gouge = (c, r, k) => C.gouge(c, typeof r === 'number' ? [r, r, r] : r, k), line = (...a) => C.line(...a);
  const mid = (p, q, t) => [lerp(p[0], q[0], t), lerp(p[1], q[1], t), lerp(p[2], q[2], t)], off = (p, x, y, z) => [p[0] + x, p[1] + y, p[2] + z];

  /* ── Pelvis: flared and lumpy, wider than the waist it carries ── */
  ell([-.02, 1.1, -.02], [.14, .115, .1], .06, b.pelvis); ell([-.02, 1.02, .02], [.075, .07, .075], .05, b.pelvis);
  for (const s of [-1, 1]) {
    ell([-.02 + s * .083, 1.055, -.092], [.088, .1, .082], .025, b.pelvis);                                               // buttocks
    line([[-.02 + s * .07, 1.12, .098], [-.02 + s * .145, 1.2, .098], [-.02 + s * .2, 1.262, .04], [-.02 + s * .2, 1.275, -.04], [-.02 + s * .13, 1.262, -.11]], [.017, .026, .032, .031, .02], .022, b.pelvis);
    ell([-.02 + s * .205, 1.265, .03], [.036, .034, .038], .015, b.pelvis);
    gouge([-.02 + s * .125, 1.145, .125], [.022, .026, .028], .014); gouge([-.02 + s * .165, 1.185, .102], [.014, .02, .02], .01); gouge([-.02 + s * .1, 1.215, .11], [.02, .024, .03], .016);
  }
  gouge([-.02, 1.03, -.2], [.007, .1, .05], .02);

  /* ── Abdomen: a stalk, packed with lumps ── */
  cap([-.02, 1.12, -.02], [-.025, 1.46, -.05], .118, .098, .06, b.belly); cap([-.02, 1.14, .02], [-.022, 1.36, .012], .082, .07, .05, b.gut);
  [[-.062, 1.33, .058, .034], [.02, 1.338, .06, .036], [-.068, 1.268, .075, .037], [.022, 1.272, .08, .04], [-.052, 1.2, .09, .036], [.026, 1.2, .088, .036], [-.018, 1.142, .092, .036], [-.105, 1.3, .02, .033], [.066, 1.3, .03, .032], [-.11, 1.225, .035, .036], [.076, 1.222, .044, .035], [.0, 1.085, .088, .03], [-.045, 1.1, .086, .026]]
    .forEach(([x, y, z, r]) => ell([x * 1.12, y, z - .004], [r * 1.12, r * 1.02, r * .84], .017, b.gut));
  for (const [x, y] of [[-.02, 1.302], [-.02, 1.232], [-.022, 1.17], [.052, 1.17], [-.09, 1.168]]) gouge([x, y, .118], [.0095, .012, .022], .013);

  /* ── Ribcage: narrow on its left, buried in flesh on its right ── */
  ell([-.02, 1.645, -.018], [.17, .225, .13], .06, b.chest); ell([.04, 1.545, -.012], [.142, .135, .122], .05, b.chest); cap([-.14, 1.78, -.03], [.12, 1.83, -.03], .1, .072, .08, b.chest);
  cap([-.02, 1.8, -.06], [-.03, 1.92, -.02], .1, .058, .06, b.chest);
  ell([.09, 1.72, .055], [.09, .1, .062], .04, b.chest);                                                                   // what is left of a chest muscle
  const rib = (s, i, y) => { const w = .168 + Math.sin(i / 7 * 2.4) * .012 - i * .001, d = i * .007, x0 = -.022; return [[x0 + s * .02, y, .125 - i * .004], [x0 + s * w * .58, y - .022 - d, .118 - i * .006], [x0 + s * w * 1.08, y - .01 - d, .03], [x0 + s * w * 1.02, y + .04, -.075], [x0 + s * w * .3, y + .075, -.15]]; };
  for (let i = 0; i < 8; i++) { const y = 1.768 - i * .044;
    if (i < 7) line(rib(1, i, y), [.0125, .016, .0175, .016, .012], .015, b.chest);
    if (i < 6) line(rib(-1, i, y), [.0115, .0135, .014, .013, .011], .014, b.chest);
    if (i < 7) for (const s of [-1, 1]) { if (s < 0 && i > 5) continue; const x = -.022; gouge([x + s * .036, y - .026, .13 - i * .005], [.0145, .0105, .032], .0075); gouge([x + s * (.07 + (i % 2) * .006), y - .035 - i * .003, .128 - i * .006], [.0135, .0095, .034], .007);
      if (s > 0) { gouge([x + .112, y - .042 - i * .004, .1 - i * .005], [.016, .0092, .034], .007); if (i > 1) gouge([x + .162, y - .028 - i * .005, .04], [.02, .0085, .03], .008); } }
  }
  for (let i = 0; i < 9; i++) ell([-.022 + Math.sin(i * 1.9) * .004, 1.79 - i * .036, .128 - Math.max(0, i - 4) * .003 + (i & 1) * .003], [.0175, .0165, .0155], .011, b.chest);     // breastbone, bead by bead
  gouge([.01, 1.415, .115], [.1, .04, .062], .03); gouge([-.07, 1.405, .115], [.045, .03, .045], .025);                        // the hollow it all hangs over
  for (const [x, z] of [[-.045, .07], [.015, .075], [.065, .055]]) cap([x, 1.46, z], [x * .8, 1.345, z - .025], .0062, .008, .012, tag(b.belly, RAW));
  // Collarbones, and the pits behind them
  line([[0, 1.812, .118], [.085, 1.848, .098], [.185, 1.915, .035]], [.0185, .0145, .017], .018, b.chest); line([[-.045, 1.812, .118], [-.13, 1.83, .118], [-.235, 1.862, .1]], [.0185, .0155, .02], .018, b.chest);
  ell([-.004, 1.808, .122], .021, .012, b.chest); ell([-.042, 1.808, .122], .021, .012, b.chest);
  gouge([.075, 1.898, .06], [.045, .03, .038], .02); gouge([-.135, 1.888, .075], [.045, .03, .034], .02); gouge([.135, 1.822, .085], [.022, .016, .03], .01); gouge([.085, 1.8, .108], [.014, .011, .026], .008);
  gouge([-.1, 1.778, .12], [.024, .02, .035], .01); gouge([-.155, 1.775, .125], [.018, .024, .036], .009); gouge([-.095, 1.715, .118], [.013, .024, .03], .009); gouge([-.07, 1.832, .115], [.015, .012, .026], .008);
  // Sinew pulled from the breast up into the swollen shoulder
  for (let i = 0; i < 5; i++) cap([-.055 - i * .006, 1.79 - i * .03, .118], [-.25 - i * .008, 1.83 - i * .045, .118 - i * .006], .008, .012, .014, tag(b.chest, i & 1 ? RAW : FLESH));

  /* ── The right flank: slabs of it sliding down over the ribs ── */
  [[-.17, 1.65, .062, .092, .062, .07], [-.215, 1.585, .035, .08, .055, .08], [-.15, 1.575, .088, .075, .046, .05], [-.205, 1.52, .05, .07, .042, .07], [-.13, 1.51, .09, .062, .038, .045], [-.085, 1.468, .092, .05, .032, .038], [-.175, 1.468, .06, .062, .036, .058], [-.225, 1.56, -.03, .062, .06, .06], [-.2, 1.49, -.035, .058, .045, .058], [-.125, 1.43, .068, .042, .03, .04], [-.055, 1.5, .098, .032, .024, .03]]
    .forEach(([x, y, z, a, c, d]) => ell([x, y, z], [a, c, d], .014, b.flab));
  for (let i = 0; i < 4; i++) line([[-.06, 1.63 - i * .03, .122], [-.15, 1.655 - i * .022, .135 - i * .004], [-.27, 1.71 - i * .02, .1]], [.007, .011, .014], .016, b.flab);
  [[-.2, 1.622, .125, .02], [-.255, 1.545, .07, .017], [-.12, 1.542, .135, .013], [-.165, 1.5, .12, .012], [-.24, 1.605, -.09, .02]].forEach(([x, y, z, r]) => gouge([x, y, z], [r * 1.3, r * .6, r * 1.4], .009));

  /* ── The back: a ridge of spine with pits either side of it ── */
  for (let i = 0; i < 17; i++) { const t = i / 16, y = 1.14 + t * .8, x = -.025 + Math.sin(t * 5) * .012, z = -.135 - Math.sin(t * 2.7) * .052 + (1 - t) * .012, bn = t < .2 ? b.pelvis : t < .45 ? b.belly : b.chest;
    ell([x, y, z], [.0185, .0195, .026 + .008 * Math.sin(t * 3.1)], .012, bn);
    for (const s of [-1, 1]) { ell([x + s * .031, y + .006, z + .021], [.017, .0125, .016], .011, bn); if (i < 16) gouge([x + s * .03, y + .026, z + .004], [.0125, .0125, .022], .007); if (i > 4 && i < 15 && s > 0) { gouge([x + .066, y + .034, z + .014], [.0145, .0115, .024], .007); if (i > 6) gouge([x + .104, y + .05, z + .032], [.0145, .0115, .026], .007); } }
  }
  cap([-.03, 1.18, -.075], [-.03, 1.5, -.1], .062, .07, .05, b.belly);
  cap([.075, 1.86, -.115], [.12, 1.64, -.12], .034, .02, .03, b.chest);                                                    // shoulder blade

  /* ── Neck: thin, all cord and hollow ── */
  cap([-.03, 1.86, -.012], [-.026, 2.09, .03], .054, .047, .04, b.neck); cap([-.028, 1.86, .062], [-.026, 2.04, .075], .0195, .018, .018, b.neck);
  for (let i = 0; i < 6; i++) ell([-.028, 1.875 + i * .025, .078 + i * .001], [.018, .006, .011], .007, b.neck);
  for (const s of [-1, 1]) {
    line([[-.026 + s * .056, 2.1, .03], [-.027 + s * .045, 1.98, .062], [-.024 + s * .018, 1.82, .112]], [.013, .0125, .0095], .012, b.neck);
    line([[-.026 + s * .05, 2.06, .01], [-.03 + s * .066, 1.95, .03], [-.03 + s * .088, 1.846, .095]], [.011, .0095, .009], .012, tag(b.neck, RAW)); line([[-.03 + s * .048, 2.03, -.02], [-.03 + s * .082, 1.94, -.005], [-.03 + s * .14, 1.862, .06]], [.013, .0125, .011], .015, b.neck);
    cap([-.03 + s * .036, 2.07, -.035], [-.03 + s * .11, 1.9, -.07], .02, .034, .03, b.neck);
    gouge([-.028 + s * .031, 1.9, .092], [.0125, .042, .024], .01); gouge([-.03 + s * .062, 1.88, .082], [.0115, .03, .024], .009); gouge([-.03 + s * .092, 1.89, .06], [.014, .025, .024], .01);
  }
  gouge([-.026, 1.835, .125], [.015, .017, .022], .012);

  /* ── Head: bald, bloodless, worn back to the skull below the cheekbones ── */
  const HS = 1.3, H = (x, y, z) => [-.026 + x * HS, 2.185 + y * HS, .052 + z * HS], R = (...r) => r.map(q => q * HS), K = q => q * HS, hd = tag(b.head, PALE), hr = tag(b.head, RAW), jw = tag(b.jaw, PALE), jr = tag(b.jaw, RAW);
  const he = (c, r, k, t = hd) => C.ell(H(...c), R(...r), K(k), t), hc = (p, q, ra, rb, k, t = hd) => C.cap(H(...p), H(...q), ra * HS, rb * HS, K(k), t), hg = (c, r, k) => C.gouge(H(...c), R(...r), K(k)), hl = (pts, r, k, t = hd) => { for (let i = 0; i + 1 < pts.length; i++) hc(pts[i], pts[i + 1], r[i], r[i + 1], k, t); };
  he([0, .048, -.016], [.0735, .082, .092], .03); he([0, .052, .03], [.06, .06, .052], .03); he([0, -.018, .03], [.052, .06, .054], .03);
  hc([-.038, .031, .078], [.038, .031, .078], .0098, .0098, .018); he([0, .024, .083], [.015, .012, .011], .012);
  for (let i = 0; i < 3; i++) hl([[-.036 + i * .003, .05 + i * .0115, .0815 - i * .0055], [0, .0525 + i * .0118, .0868 - i * .0055], [.037 - i * .004, .0495 + i * .0115, .081 - i * .0055]], [.0018, .0027, .0018], .005);
  for (const q of [-1, 1]) {
    hg([q * .0305, .0075, .092], [.0225, .0215, .032], .009);
    hl([[q * .0125, .0165, .0815], [q * .03, .0265, .0835], [q * .0475, .015, .0715]], [.0042, .0044, .0038], .005); hl([[q * .0125, .001, .0815], [q * .031, -.0115, .081], [q * .048, .002, .0705]], [.0038, .0042, .0036], .005);
    hl([[q * .072, .001, .012], [q * .06, -.009, .05], [q * .034, -.0215, .0795]], [.0085, .0105, .0105], .014);                                                                                    // cheekbone
    hg([q * .071, .033, .048], [.0095, .024, .026], .02);
    he([q * .0775, -.002, -.012], [.0062, .0275, .0165], .006); hl([[q * .0785, -.018, .001], [q * .0855, .012, -.004], [q * .0835, .022, -.018], [q * .084, .0, -.027], [q * .0795, -.026, -.012]], [.0033, .0038, .0042, .0038, .0048], .003); hg([q * .0885, 0, -.01], [.0068, .0135, .0085], .004);
    // What the cheeks used to be
    hg([q * .051, -.052, .052], [.0165, .028, .031], .008);
    hl([[q * .058, -.03, .004], [q * .0565, -.078, .008], [q * .0395, -.116, .043], [q * .017, -.1355, .0705]], [.0112, .0102, .0088, .0088], .012, jw);
    hc([q * .056, -.05, -.002], [q * .044, -.112, -.004], .012, .01, .02, hr);
    hg([q * .0056, -.0265, .0905], [.0066, .0145, .024], .0025); hg([q * .0082, -.0365, .09], [.0072, .0072, .022], .003);
  }
  hl([[0, .021, .083], [0, .004, .0895], [0, -.009, .0915]], [.0068, .0066, .0045], .009); hc([0, -.014, .083], [0, -.044, .0855], .0016, .0024, .002);
  he([0, -.049, .068], [.0335, .0135, .0265], .01); hg([0, -.088, .066], [.0275, .0255, .056], .006); hg([0, -.075, .03], [.026, .03, .04], .012);
  hl([[-.03, -.1125, .0565], [-.014, -.1165, .074], [0, -.1175, .0775], [.014, -.1165, .074], [.03, -.1125, .0565]], [.0072, .0076, .0078, .0076, .0072], .008, jw); he([0, -.1335, .0705], [.0165, .0095, .0115], .012, jw);
  hc([0, -.095, .015], [.002, -.106, .055], .0135, .0095, .01, jr);                                                                                                                             // tongue
  hc([0, -.12, .05], [0, -.09, 0], .018, .02, .02, jr);

  /* ── The right shoulder: a landslide of blisters ── */
  ell([-.345, 1.78, -.012], [.175, .172, .16], .05, b.mass); ell([-.205, 1.875, -.055], [.14, .115, .118], .05, b.mass); ell([-.425, 1.69, -.005], [.112, .15, .112], .05, b.mass);
  const boils = [[-.232, 1.945, .062, .058], [-.31, 1.888, .11, .053], [-.392, 1.842, .1, .058], [-.318, 1.805, .142, .043], [-.405, 1.758, .122, .046], [-.452, 1.778, .04, .056], [-.378, 1.93, .02, .05], [-.29, 1.97, -.02, .05], [-.462, 1.688, .052, .05], [-.47, 1.722, -.045, .054], [-.434, 1.842, -.06, .054], [-.352, 1.7, .128, .032], [-.195, 1.955, -.055, .046], [-.262, 1.872, -.168, .05], [-.185, 1.86, -.175, .046], [-.315, 1.79, -.165, .055], [-.232, 1.785, -.185, .042], [-.4, 1.76, -.13, .052], [-.44, 1.62, -.03, .044], [-.36, 1.668, -.122, .045], [-.155, 1.93, -.125, .038], [-.3, 1.7, -.17, .034], [-.42, 1.63, .075, .035], [-.2, 1.71, -.17, .034]];
  for (const [x, y, z, r] of boils) { const q = new V3(x + .32, y - 1.79, z + .02).normalize().multiplyScalar(.006), k = r * 1.12; ell([x + q.x, y + q.y, z + q.z], [k, k * .95, k], .02, tag(b.mass, BOIL)); }
  [[-.35, 1.845, .148, .017], [-.36, 1.772, .158, .02], [-.268, 1.835, .142, .019], [-.262, 1.77, .148, .022], [-.44, 1.81, .092, .014], [-.41, 1.7, .138, .016], [-.29, 1.93, .09, .013], [-.34, 1.93, -.09, .018], [-.22, 1.825, -.215, .02], [-.27, 1.74, -.2, .018], [-.36, 1.84, -.17, .02], [-.15, 1.79, -.2, .02], [-.46, 1.78, -.1, .015], [-.225, 1.92, -.17, .016]].forEach(([x, y, z, r]) => gouge([x * 1.045 + .0, y, z * 1.06], [r, r * 1.2, r * 1.6], .01));
  // Trapezius on the side that still has one
  cap([.0, 1.93, -.05], [.17, 1.905, -.03], .042, .045, .045, b.chest);

  /* ── Horns: jointed like fingers, rooted in raw sinew ── */
  const horn = (pts, r, on, roots = 5, rs = .05) => {
    for (let i = 0; i + 1 < pts.length; i++) cap(pts[i], pts[i + 1], r[i] * (i ? .86 : 1), r[i + 1], .009, tag(on, BONE));
    for (let i = 1; i + 1 < pts.length; i++) { ell(pts[i], r[i] * 1.34, .007, tag(on, BONE)); const d = new V3(...pts[i + 1]).sub(new V3(...pts[i])).normalize().multiplyScalar(r[i] * 1.3).toArray(); ell(off(pts[i], ...d), r[i] * 1.12, .006, tag(on, BONE)); }
    const A = new V3(...pts[1]).sub(new V3(...pts[0])).normalize(), U = new V3(0, 1, .3).cross(A).normalize(), W = A.clone().cross(U);
    for (let i = 0; i < roots; i++) { const q = i / roots * 6.283 + .4, u = Math.cos(q) * rs * (1 + (i % 3) * .28), w = Math.sin(q) * rs * (1 + (i % 2) * .3), a = mid(pts[0], pts[1], .34 + (i % 3) * .1), o = off(pts[0], U.x * u + W.x * w - A.x * .035, U.y * u + W.y * w - A.y * .035, U.z * u + W.z * w - A.z * .035); cap(o, a, .0125, .0062, .011, tag(on, RAW)); }
  };
  horn([[-.29, 1.95, -.075], [-.372, 2.085, -.1], [-.402, 2.15, -.105], [-.392, 2.225, -.1], [-.348, 2.285, -.085]], [.028, .022, .021, .0165, .0025], b.horns, 7, .062);
  horn([[-.375, 1.89, -.085], [-.468, 1.955, -.12], [-.548, 1.972, -.135], [-.615, 1.945, -.135], [-.665, 1.888, -.12]], [.027, .021, .021, .0165, .0025], b.horns, 7, .06);
  horn([[-.45, 1.74, -.09], [-.522, 1.735, -.145], [-.562, 1.718, -.162], [-.605, 1.668, -.158]], [.02, .016, .0125, .002], b.mass, 5, .04);
  horn([[-.19, 1.965, -.08], [-.205, 2.045, -.105], [-.212, 2.085, -.112], [-.204, 2.135, -.108]], [.018, .0142, .0115, .002], b.horns, 5, .038);
  horn([[-.235, 1.86, -.2], [-.25, 1.862, -.29], [-.253, 1.84, -.33], [-.252, 1.775, -.352]], [.022, .0175, .0145, .002], b.horns, 6, .05);
  horn([[-.18, 1.72, -.18], [-.195, 1.7, -.262], [-.2, 1.67, -.29], [-.202, 1.605, -.3]], [.02, .016, .0135, .002], b.mass, 5, .042);
  horn([[-.31, 1.9, -.16], [-.335, 1.97, -.232], [-.34, 2.02, -.25], [-.325, 2.075, -.252]], [.018, .0142, .0118, .002], b.horns, 5, .042);
  horn([[.105, 1.92, -.075], [.14, 1.985, -.11], [.165, 2.035, -.122], [.212, 2.075, -.118], [.262, 2.085, -.1]], [.022, .017, .016, .0125, .002], b.chest, 6, .046);
  horn([[.05, 1.93, -.09], [.055, 2.0, -.125], [.066, 2.045, -.13]], [.014, .0105, .002], b.chest, 4, .032);
  for (const [x, y, z, dx] of [[-.22, .93, -.06, -.05], [-.235, .86, -.025, -.042], [-.205, .985, .05, -.04]]) cap([x, y, z], [x + dx, y - .012, z - .02], .011, .0015, .01, tag(b.legRHip, BONE));

  /* ── Arms ── */
  const hand = (A) => {
    const { P, fingers } = A.frame, s = A.hand.s, Hd = b[A.id + 'Hd'], rough = A.id === 'big' ? 1.2 : 1.1;
    cap(P(-.012, -.004, 0), P(-.025, .078, -.004), .0178 * s, .0142 * s, .012, Hd); cap(P(.012, -.004, 0), P(.028, .076, -.003), .0172 * s, .0132 * s, .012, Hd); cap(P(0, .02, .002), P(.001, .082, -.005), .0162 * s, .0136 * s, .012, Hd);
    ell(P(.017, -.002, -.008), .0098 * s, .008, Hd); ell(P(-.017, .0, -.006), .0085 * s, .008, Hd);
    fingers.forEach((q, i) => {
      const F = b[A.id + 'F' + i], G = b[A.id + 'G' + i], r = (i ? [.0092, .0074, .0064, .0046] : [.0112, .0088, .0072, .005]).map(v => v * s * rough);
      if (i) cap(P(-.012 + i * .0075 - .008, .012, -.012), q[0], .0042 * s, .0066 * s, .007, Hd); else cap(P(-.012, .012, .004), q[0], .0135 * s, .011 * s, .012, Hd);                              // tendon to each knuckle
      ell(q[0], r[0] * 1.28, .0052, i ? Hd : F); cap(q[0], q[1], r[0] * .84, r[1] * .9, .003, F); ell(q[1], r[1] * 1.32, .0036, G); cap(q[1], q[2], r[1] * .86, r[2] * .9, .003, G); ell(q[2], r[2] * 1.3, .0034, G); cap(q[2], q[3], r[2] * .86, r[3], .003, G);
      const n = A.frame.N, e = mid(q[2], q[3], 1.42), u = mid(q[2], q[3], .62), k = -r[3] * .62; cap(off(u, n[0] * k, n[1] * k, n[2] * k), off(e, n[0] * k * .3, n[1] * k * .3, n[2] * k * .3), r[3] * .74, r[3] * .22, .0016, tag(G, BONE));   // nail
    });
  };
  const arm = (A, r, k = .022) => {
    const [s, e, w] = A.p, Sh = b[A.id + 'Sh'], El = b[A.id + 'El'], d = new V3(...e).sub(new V3(...s)).normalize(), f = new V3(...w).sub(new V3(...e)).normalize(), n = new V3().crossVectors(d, f).normalize(), u = new V3().crossVectors(n, d), v = new V3().crossVectors(n, f);
    const o = (p, a, q, t) => off(p, a.x * q + n.x * t, a.y * q + n.y * t, a.z * q + n.z * t), R0 = r[0], R1 = r[1], R2 = r[2];
    cap(s, e, R0 * .86, R1 * .8, k, Sh); cap(o(mid(s, e, .1), u, R0 * .38, 0), o(mid(s, e, .78), u, R1 * .34, 0), R0 * .66, R1 * .42, k * .7, Sh); cap(o(mid(s, e, .16), u, -R0 * .42, R0 * .2), o(mid(s, e, .92), u, -R1 * .34, 0), R0 * .56, R1 * .4, k * .7, Sh); cap(o(mid(s, e, .05), u, 0, -R0 * .5), o(mid(s, e, .6), u, 0, -R1 * .4), R0 * .45, R1 * .36, k * .6, Sh);
    ell(o(e, u, -R1 * .34, 0), R1 * .88, k * .5, El); ell(o(e, u, 0, R1 * .62), R1 * .5, k * .4, El); ell(o(e, u, 0, -R1 * .62), R1 * .5, k * .4, El);
    cap(e, w, R1 * .84, R2 * .84, k, El); cap(o(mid(e, w, .06), v, R1 * .36, R1 * .34), o(mid(e, w, .66), v, R2 * .3, R2 * .3), R1 * .6, R2 * .4, k * .6, El); cap(o(mid(e, w, .04), v, -R1 * .3, -R1 * .4), o(mid(e, w, .58), v, -R2 * .2, -R2 * .34), R1 * .6, R2 * .42, k * .6, El); cap(o(mid(e, w, .1), v, -R1 * .5, R1 * .2), o(mid(e, w, .98), v, -R2 * .3, R2 * .4), R1 * .34, R2 * .34, k * .45, El);
    for (const [q, t] of [[.55, -.5], [.6, .1], [.4, .62]]) cap(o(mid(e, w, .5), v, R1 * q * .82, R1 * t * .7), o(mid(e, w, 1), v, R2 * q, R2 * t), R2 * .19, R2 * .2, .006, El);                                                    // tendons
    ell(o(mid(e, w, .97), v, 0, R2 * .8), R2 * .42, .008, El); ell(o(mid(e, w, .97), v, 0, -R2 * .8), R2 * .36, .008, El);
    hand(A);
    return { o, u, v };
  };
  arm(ARMS[0], [.112, .08, .056], .034);
  cap([-.38, 1.7, .05], [-.49, 1.4, .02], .055, .028, .03, b.bigSh); cap([-.4, 1.66, -.06], [-.5, 1.36, -.062], .05, .026, .03, b.bigSh); cap([-.33, 1.64, .0], [-.46, 1.36, .0], .05, .022, .035, b.bigSh);
  for (const [x, y, z, r, q] of [[-.612, 1.13, .012, .03, 1], [-.625, 1.03, -.035, .026, 1], [-.6, .955, .058, .019, 1], [-.53, 1.24, .03, .024, 0], [-.622, .9, .0, .016, 1], [-.49, 1.42, .055, .021, 0], [-.555, 1.31, -.085, .024, 0], [-.52, 1.09, -.06, .021, 1]]) ell([x, y, z], [r, r * 1.05, r], .016, tag(q ? b.bigEl : b.bigSh, BOIL));
  arm(ARMS[1], [.064, .049, .034]); ell([.18, 1.885, -.012], [.062, .056, .058], .035, b.topSh); cap([.17, 1.86, .03], [.075, 1.735, .075], .04, .03, .035, b.chest); cap([.16, 1.85, -.05], [.11, 1.66, -.08], .038, .03, .04, b.chest);
  arm(ARMS[2], [.05, .038, .027]); ell([.158, 1.605, -.066], [.048, .044, .046], .025, b.midSh); cap([.17, 1.625, -.07], [.08, 1.7, -.09], .032, .03, .03, b.chest);
  arm(ARMS[3], [.041, .033, .023]); ell([.165, 1.262, -.048], [.04, .037, .04], .022, b.lowSh);

  /* ── Legs: bent, heavy above the knee, sinew where the thigh has torn away from the hip ── */
  for (const L of LEGS) {
    const s = L.side, [h, k, a] = L.p, big = s < 0 ? 1.3 : 1.17, hb = b[L.id + 'Hip'], kb = b[L.id + 'Kn'], fb = b[L.id + 'Ft'], tb = b[L.id + 'Toe'];
    const c = (p, q, ra, rb, kk, t) => cap(p, q, ra * big, rb * big, kk, t);
    c(h, off(k, 0, .04, -.01), .088, .05, .05, hb); c(off(h, s * .035, -.06, .04), off(k, s * .02, .07, .012), .054, .036, .028, hb); c(off(h, -s * .02, -.09, .045), off(k, -s * .018, .05, .018), .05, .037, .024, hb); c(off(h, s * .01, -.04, -.052), off(k, s * .012, .05, -.034), .056, .03, .03, hb); c(off(h, -s * .045, -.07, -.015), off(k, -s * .03, .06, -.022), .052, .026, .03, hb);
    ell(off(k, 0, .014, .032), [.045 * big, .05 * big, .038 * big], .014, kb); ell(off(k, s * .034, -.004, .0), [.024 * big, .032 * big, .03 * big], .014, kb); ell(off(k, -s * .034, -.006, .002), [.025 * big, .034 * big, .03 * big], .014, kb); ell(off(k, 0, -.052, .026), [.022 * big, .026 * big, .018 * big], .012, kb);
    c(k, a, .046, .029, .03, kb); c(off(k, s * .022, -.09, -.052), off(mid(k, a, .6), s * .008, 0, -.03), .052, .022, .022, kb); c(off(k, -s * .024, -.105, -.048), off(mid(k, a, .68), -s * .008, 0, -.026), .05, .02, .02, kb);
    c(off(k, -s * .006, -.055, .028), off(a, 0, .03, .022), .0135, .011, .013, kb); c(off(k, s * .026, -.07, .012), off(mid(k, a, .8), s * .012, 0, .01), .022, .011, .016, kb); c(off(mid(k, a, .6), 0, 0, -.034), off(a, 0, -.02, -.036), .0115, .0135, .012, kb);
    for (const q of [-1, 1]) ell(off(a, q * .027 * big, .006 - q * s * .004, .004), [.0155, .02, .018], .011, fb);
    // Torn tendons over the front of the hip
    for (let i = 0; i < 3; i++) c([h[0] + s * (-.052 + i * .038), 1.085 + i * .03, .088 - i * .012], [h[0] + s * (-.035 + i * .022), .9 - i * .02, .074 - i * .004], .0082, .0095, .012, tag(hb, i === 1 ? FLESH : RAW));
    gouge([h[0] + s * -.032, 1.02, .1], [.0105, .038, .026], .014); gouge([h[0] + s * .012, 1.0, .09], [.0095, .034, .026], .014); gouge([h[0] + s * -.018, .935, .1], [.009, .026, .024], .008); gouge([h[0] + s * .05, 1.045, .066], [.013, .032, .03], .01);
    // Feet
    const x = a[0], z = a[2];
    c([x, .1, z], [x, .042, z - .038], .031, .034, .024, fb); c([x, .098, z + .012], [x - s * .008, .045, z + .13], .031, .024, .028, fb); c([x + s * .012, .06, z - .01], [x + s * .026, .03, z + .115], .027, .02, .024, fb);
    for (let i = 0; i < 5; i++) { const u = (i - 1.8) * .0205, l = [.058, .055, .05, .043, .035][i], r = i ? .0118 : .0162, X = x + s * u - s * .004, Z = z + .162 - i * i * .0032; c([x + s * u * .5, .066, z + .05], [X, .034, Z - .012], .0072, .0105, .012, fb); c([X, .024, Z - .012], [X + s * (i - 1) * .0045, .029, Z + l * .5], r, r * .9, .006, tb); c([X + s * (i - 1) * .0045, .029, Z + l * .5], [X + s * (i - 1) * .006, .0135, Z + l], r * .9, r * .72, .004, tb); C.ell([X + s * (i - 1) * .006, .0215, Z + l + .003], [r * .6, .0036, .0085], .0012, tag(tb, BONE)); }
  }
  // Skin still joining thigh to hand-side flank, and slack hanging off the hips
  cap([-.2, 1.2, .02], [-.215, .98, .02], .04, .02, .04, b.legRHip); cap([.17, 1.2, .0], [.165, 1.0, .02], .034, .018, .035, b.legLHip);
  return C;
}

/* ═════════════════════════════ MESHING ═════════════════════════════ */
// Which bones may share a vertex: near relatives, never neighbouring fingers
const RELATED = (() => {
  const up = i => JOINTS[i][1], line = i => { const r = []; for (let q = i, n = 0; q > 0 && n < 3; q = up(q), n++) r.push(q); return r; }, M = [], soft = new Set(['chest', 'mass', 'flab', 'horns', 'gut', 'belly', 'pelvis', 'neck', 'bigSh', 'topSh', 'midSh', 'lowSh', 'legRHip', 'legLHip'].map(n => B[n]));
  for (let a = 0; a < BONES; a++) for (let c = 0; c < BONES; c++) M.push(a === c || line(a).includes(c) || line(c).includes(a) || soft.has(a) && soft.has(c) ? 1 : 0);
  return (a, c) => M[a * BONES + c];
})();
const FINE = JOINTS.map(([n]) => /[FG]\d$/.test(n) ? .0075 : /Hd$|Toe$/.test(n) ? .012 : n === 'jaw' ? .009 : .024);

/** The bones of the other thing it can be: a passenger (gloo.js). */
/** Its arms are modelled this far out from its sides, or its hands would be one piece with its coat. gloo.js lets them down again. */
export const AKIMBO = .19, held = (s, x, y) => { const c = Math.cos(AKIMBO), n = Math.sin(AKIMBO), a = x - .245, b = y - 1.8; return [s * (.245 + a * c - b * n), 1.8 + a * n + b * c]; };
export const PB = { root: 0, torso: 1, chest: 2, neck: 3, head: 4, shL: 5, elL: 6, shR: 7, elR: 8, hipL: 9, knL: 10, ftL: 11, hipR: 12, knR: 13, ftR: 14 };

/** A little at a time (see bodies.js). scale > 1 = coarser clay, for hardware that would rather not. */
export function* buildSteps(scale = 1) {
  const C = sculpt(), sI = [], sW = [], info = [], mats = [], maw = [], d = new Float32Array(BONES), mw = new Float32Array(MATS);
  const box = (pts, m, c) => { const lo = [9, 9, 9], hi = [-9, -9, -9]; for (const p of pts) for (let i = 0; i < 3; i++) { lo[i] = Math.min(lo[i], p[i] - m); hi[i] = Math.max(hi[i], p[i] + m); } return { lo, hi, c: c * scale }; };
  const handBox = (A, c) => box([...A.frame.fingers.flat(), A.p[2]], .03 * A.hand.s, c);
  const vols = [
    { lo: [-.15, 1.98, -.09], hi: [.1, 2.385, .21], c: .0064 * scale },
    handBox(ARMS[3], .0062), handBox(ARMS[2], .0068), handBox(ARMS[1], .0076), handBox(ARMS[0], .0102),
    { lo: [-.29, 1.36, .03], hi: [.2, 1.99, .2], c: .0088 * scale }, { lo: [-.71, 1.55, -.4], hi: [.29, 2.385, .2], c: .0105 * scale }, { lo: [-.3, 1.0, -.22], hi: [.24, 1.62, .15], c: .0108 * scale },
    { lo: [-.31, -.02, -.16], hi: [.31, .14, .26], c: .0092 * scale }, { lo: [-.34, .08, -.2], hi: [.34, 1.16, .2], c: .0138 * scale },
    { lo: [-.74, .6, -.42], hi: [.72, 2.4, .22], c: .0136 * scale }
  ];
  const out = yield* mouldSteps(C, vols, (x, y, z, nx, ny, nz, A, ao, thick) => {
    d.fill(9); mw.fill(0); let m = 9, main = 0;
    for (const p of A) { const q = primDist(p, x, y, z), t = p[10] & 127; if (q < d[t]) d[t] = q; if (q < m) { m = q; main = t; } }
    for (const p of A) { const q = primDist(p, x, y, z) - m; if (q < .03) { const M = p[10] >> 7; mw[M] = Math.max(mw[M], Math.exp(-q / .0055)); } }
    const w = [], soft = FINE[main]; for (let i = 0; i < BONES; i++) if (d[i] - m < .13 && RELATED(main, i)) { const v = Math.exp(-(d[i] - m) / Math.min(soft, FINE[i] * 1.6)); if (v > .012) w.push([v, i]); }
    w.sort((a, c) => c[0] - a[0]); w.length = Math.min(4, w.length); let s = 0; for (const q of w) s += q[0];
    for (let i = 0; i < 4; i++) { sI.push(w[i] ? w[i][1] : 0); sW.push(w[i] ? w[i][0] / s : 0); }
    let t = 0; for (const v of mw) t += v;
    const inside = clamp((-m - .0045) / .009, 0, 1);                                                                       // cut into: raw
    info.push(thick, mw[BOIL] / t, ao, inside); mats.push(mw[PALE] / t, mw[BONE] / t, mw[RAW] / t);
    maw.push(z > 0 && main < 11 ? Math.exp(-(((x + .015) / .15) ** 2) - (((y - 1.43) / .19) ** 2)) * clamp(z / .06, 0, 1) : 0);
  });
  // Teeth: ordinary, human, all present
  const tooth = (bone, p, q, r, bend) => strand(out, [p, mid3(p, q, .55, bend), q], [r * .9, r, r * .42], () => { sI.push(bone, 0, 0, 0); sW.push(1, 0, 0, 0); info.push(.4, 0, .95, 0); mats.push(0, 1, 0); maw.push(0); }, 5);
  const mid3 = (p, q, t, b) => [lerp(p[0], q[0], t), lerp(p[1], q[1], t), lerp(p[2], q[2], t) + b], HS = 1.3, H = (x, y, z) => [-.026 + x * HS, 2.185 + y * HS, .052 + z * HS];
  for (let i = 0; i < 12; i++) { const u = (i - 5.5) / 5.5, x = u * .0305, z = .0905 - u * u * .031, l = .0135 + (i * 37 % 5) * .0008 - Math.abs(u) * .003, r = .0034 * HS; tooth(B.head, H(x, -.054, z - .003), H(x * .97, -.054 - l, z - .001 + (i % 3) * .0006), r, .003); if (i !== 3) tooth(B.jaw, H(x * .92, -.1115, z - .0105), H(x * .9 + (i % 2) * .0006, -.1115 + l * .92, z - .0095), r * .92, .003); }
  // Strings of cheek, from the bone above to the jaw below: they stretch with the scream
  for (const q of [-1, 1]) for (const [a, z, a2, z2, w] of [[.0435, .073, .0375, .0635, .0036], [.0495, .066, .0455, .054, .0024], [.0545, .0585, .0495, .046, .0046], [.059, .047, .053, .036, .0022], [.0625, .035, .0555, .024, .0042]]) {
    const n = 6, P = [], T = []; for (let i = 0; i <= n; i++) { const t = i / n; P.push(H(q * (lerp(a, a2, t) - Math.sin(t * 3.14) * .0035), lerp(-.019, -.098 - z2 * .28, t), lerp(z, z2, t))); T.push(t); }
    strand(out, P, T.map(t => w * HS * (.5 + 1.3 * (2 * t - 1) ** 2)), i => { sI.push(B.head, B.jaw, 0, 0); sW.push(1 - T[i], T[i], 0, 0); info.push(.15, 0, .8, 0); mats.push(.1, 0, .9); maw.push(0); }, 6);
  }
  const [pos, nor, I, W, inf, mt, mv] = compact(out.idx, [[out.pos, 3], [out.nor, 3], [sI, 4], [sW, 4], [info, 4], [mats, 3], [maw, 1]]);
  const g = new THREE.BufferGeometry(), F = (n, a, s) => g.setAttribute(n, new THREE.Float32BufferAttribute(a, s));
  F('position', pos, 3); F('normal', nor, 3); g.setAttribute('skinIndex', new THREE.Uint8BufferAttribute(I, 4)); F('skinWeight', W, 4); F('aInfo', inf, 4); F('aMat', mt, 3); F('aMaw', mv, 1);
  g.setIndex(new THREE.Uint32BufferAttribute(out.idx, 1)); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 1.1, 0), 3.4);
  return g;
}
