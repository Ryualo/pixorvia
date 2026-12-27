// ═══════════════════════════════════════════════════════════════════════════════
// THE BODY
//
// Nothing about it matches. Its right side has swollen into one enormous shoulder,
// blistered and sprouting thorns; its left is hide pulled over bone. There are four arms:
// two long ones that hang to the knee, and two that never grew, one each side of a waist
// you can see through. Below that it is not a person at all. The hips are bare bone, the
// knees are where they should be, and then the leg goes back on itself to a hock the height
// of your thigh and comes down on a foot that is mostly fingers.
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

export const HIP_Y = 1.12;
joint('root', null, [0, 0, 0]); joint('pelvis', 'root', [-.005, HIP_Y, -.04]); joint('loin', 'pelvis', [-.006, 1.255, -.085]); joint('belly', 'loin', [-.01, 1.4, -.09]); joint('chest', 'belly', [-.015, 1.58, -.08]);
joint('neck', 'chest', [-.02, 1.875, -.035]); joint('nape', 'neck', [-.024, 1.965, .0]); joint('head', 'nape', [-.026, 2.06, .035]); joint('jaw', 'head', [-.026, 2.125, .075]);
// Shoulder blades: they slide round the ribs, so that an arm put straight up over its back is still joined on
joint('bigBl', 'chest', [-.13, 1.8, -.09]); joint('topBl', 'chest', [.1, 1.81, -.09]);
// Loose weight: things with bone in them that nevertheless swing
joint('mass', 'bigBl', [-.29, 1.79, -.03]); joint('horns', 'mass', [-.28, 1.93, -.1]); joint('flab', 'chest', [-.16, 1.62, .03]); joint('gut', 'belly', [-.005, 1.35, .02]);

/** Every limb, root to tip. `hand`: scale, finger length, which way fingers and palm point. */
export const ARMS = [
  { id: 'big', side: -1, on: 'bigBl', p: [[-.32, 1.775, -.03], [-.515, 1.355, -.065], [-.6, .945, .06]], hand: { s: 1.78, long: 1.34, dir: [.02, -1, .16], palm: [.94, 0, -.3], curl: .34, spread: .2 } },
  { id: 'top', side: 1, on: 'topBl', p: [[.235, 1.845, -.04], [.425, 1.45, -.085], [.565, 1.075, .045]], hand: { s: 1.42, long: 1.5, dir: [.08, -1, .16], palm: [-.92, -.1, -.3], curl: .38, spread: .2 } },
  { id: 'mid', side: 1, on: 'belly', p: [[.135, 1.41, -.01], [.325, 1.29, -.055], [.415, 1.085, .05]], hand: { s: 1.04, long: 1.4, dir: [.12, -1, .22], palm: [-.9, -.1, -.3], curl: .42, spread: .22 } },
  { id: 'low', side: -1, on: 'belly', p: [[-.14, 1.415, .015], [-.325, 1.325, .0], [-.375, 1.4, .205]], hand: { s: .98, long: 1.36, dir: [-.18, .55, .8], palm: [.5, -.55, .55], curl: .5, spread: .24 } }
];
/** Hip, knee, hock, ankle. The knee goes forward, the hock goes back. */
export const LEGS = [
  { id: 'legR', side: -1, on: 'pelvis', p: [[-.135, 1.085, -.035], [-.175, .675, .125], [-.165, .435, -.205], [-.195, .1, -.045]], turn: .2 },
  { id: 'legL', side: 1, on: 'pelvis', p: [[.112, 1.07, -.04], [.158, .655, .11], [.165, .42, -.21], [.2, .1, -.055]], turn: .27 }
];

/** Where every knuckle of a hand is, from the wrist out. Fingers follow D, the palm faces N. */
function handFrame(wrist, h, side) {
  const D = new THREE.Vector3(...h.dir).normalize(), N = new THREE.Vector3(...h.palm), O = new THREE.Vector3(...wrist);
  N.addScaledVector(D, -N.dot(D)).normalize(); const X = new THREE.Vector3().crossVectors(D, N).multiplyScalar(side), s = h.s;
  const P = (x, y, z) => O.clone().addScaledVector(X, x * s).addScaledVector(D, y * s).addScaledVector(N, z * s).toArray();
  const L = [.08, .092, .085, .066], fingers = [], claws = [];
  const claw = pts => { const [a, b] = pts.slice(-2).map(p => new THREE.Vector3(...p)), d = b.clone().sub(a).normalize(); claws.push(b.addScaledVector(d, .024 * s).addScaledVector(N, .0085 * s).toArray()); };
  for (let f = 0; f < 4; f++) {
    let x = -.031 + f * .0205, y = .085 - Math.abs(f - 1.2) * .004, z = -.004, a = h.curl * .5; const w = (f - 1.5) * h.spread, pts = [P(x, y, z)];
    for (const q of [.47, .31, .25]) { const l = L[f] * q * h.long; x += Math.sin(w) * l; y += Math.cos(a) * l; z += Math.sin(a) * l; pts.push(P(x, y, z)); a += h.curl * (.8 + f * .07); }
    fingers.push(pts);
  }
  fingers.unshift([P(-.026, .026, .006), P(-.056, .056, .016), P(-.072, .056 + .03 * h.long, .03), P(-.074, .056 + .052 * h.long, .044)]); fingers.forEach(claw);
  return { P, fingers, claws, D: D.toArray(), N: N.toArray() };
}
/** A foot from the ankle: four long toes that spread, and a fifth low on the inside that closes against them. */
function footFrame(ankle, side, turn) {
  const F = [Math.sin(turn) * side, 0, Math.cos(turn)], X = [Math.cos(turn) * side, 0, -Math.sin(turn)], P = (x, y, z) => [ankle[0] + X[0] * x + F[0] * z, y, ankle[2] + X[2] * x + F[2] * z];
  const toes = [], claws = [], L = [.06, .068, .064, .051];
  for (let i = 0; i < 4; i++) { const w = (i - 1.35) * .17, x = -.05 + i * .033, z = .148 - Math.abs(i - 1.2) * .011, l = L[i], at = (d, y) => P(x + Math.sin(w) * d, y, z + Math.cos(w) * d); toes.push([at(0, .036), at(l, .043), at(l * 1.78, .019)]); claws.push(at(l * 1.78 + .046, .003)); }
  toes.push([P(-.045, .042, .03), P(-.083, .046, .062), P(-.096, .02, .1)]); claws.push(P(-.099, .004, .138));
  return { P, F, X, toes, claws };
}
for (const a of ARMS) {
  joint(a.id + 'Sh', a.on, a.p[0]); joint(a.id + 'El', a.id + 'Sh', a.p[1]); joint(a.id + 'Hd', a.id + 'El', a.p[2]);
  a.frame = handFrame(a.p[2], a.hand, a.side);
  a.frame.fingers.forEach((q, i) => { joint(a.id + 'F' + i, a.id + 'Hd', q[0]); joint(a.id + 'G' + i, a.id + 'F' + i, q[1]); });
}
for (const l of LEGS) {
  joint(l.id + 'Hip', l.on, l.p[0]); joint(l.id + 'Kn', l.id + 'Hip', l.p[1]); joint(l.id + 'Hk', l.id + 'Kn', l.p[2]); joint(l.id + 'Ft', l.id + 'Hk', l.p[3]); l.frame = footFrame(l.p[3], l.side, l.turn);
  l.frame.toes.forEach((q, i) => { joint(l.id + 'T' + i, l.id + 'Ft', q[0]); joint(l.id + 'U' + i, l.id + 'T' + i, q[1]); });
}
const BONES = JOINTS.length;

/* ═════════════════════════════ THE SCULPT ═════════════════════════════ */
// A primitive's tag is its bone plus what it is made of: hide, bare bone, horn, sinew, blister, or hide with the blood come up in it
const FLESH = 0, PALE = 1, BONE = 2, RAW = 3, BOIL = 4, ROSE = 5, MATS = 6;
const tag = (bone, mat = FLESH) => bone + mat * 128;

function sculpt() {
  const C = new Clay(), b = B, V3 = THREE.Vector3;
  const cap = (p, q, ra, rb, k, t) => C.cap(p, q, ra, rb, k, t), ell = (c, r, k, t) => C.ell(c, typeof r === 'number' ? [r, r, r] : r, k, t), gouge = (c, r, k) => C.gouge(c, typeof r === 'number' ? [r, r, r] : r, k), line = (...a) => C.line(...a);
  const mid = (p, q, t) => [lerp(p[0], q[0], t), lerp(p[1], q[1], t), lerp(p[2], q[2], t)], off = (p, x, y, z) => [p[0] + x, p[1] + y, p[2] + z];
  /** A hole worn right through: at p, which faces n, longer along t. */
  const hole = (p, n, t, len, r, deep = .024) => { for (const d of [-.006, deep]) C.slit([p[0] - n[0] * d - t[0] * len, p[1] - n[1] * d - t[1] * len, p[2] - n[2] * d - t[2] * len], [p[0] - n[0] * d + t[0] * len, p[1] - n[1] * d + t[1] * len, p[2] - n[2] * d + t[2] * len], r * (d > 0 ? .85 : 1), r * (d > 0 ? .8 : .94), .006); };

  /* ── Pelvis: two bowls of bone that are not the same size, bolted to a keel. Hardly anything has grown over it ── */
  const pv = tag(b.pelvis, PALE);
  ell([-.004, 1.115, -.03], [.078, .085, .07], .04, b.pelvis);
  for (const s of [-1, 1]) {
    const w = s < 0 ? 1.08 : .94, up = s < 0 ? .012 : -.006, hip = [s * .128, 1.085, -.035], crest = [[s * .052, 1.205, -.148], [s * .115 * w, 1.268 + up, -.128], [s * .178 * w, 1.268 + up, -.055], [s * .196 * w, 1.222 + up, .028], [s * .165 * w, 1.165 + up, .078]];
    line(crest, [.019, .024, .026, .024, .019], .018, pv); ell(crest[3], [.028, .027, .031], .012, pv); ell(crest[4], [.019, .021, .019], .012, pv);
    crest.forEach((q, i) => cap(hip, mid(hip, q, .9), .042, .017 + (i % 2) * .003, .03, pv));                                                                 // the wing, as a fan of struts
    gouge([s * .112 * w, 1.225 + up, .035], [.05, .05, .062], .02); gouge([s * .122 * w, 1.205 + up, -.158], [.034, .034, .026], .016);                                          // scooped out, before and behind
    hole([s * .13 * w, 1.19 + up, .03], [0, 0, 1], [.5, .8, 0], .009, .0105); hole([s * .152 * w, 1.225 + up, .04], [0, 0, 1], [.2, .9, 0], .006, .0085); hole([s * .135 * w, 1.175 + up, -.115], [0, 0, -1], [s * .7, .6, 0], .008, .01);
    ell(hip, [.05, .052, .052], .02, pv);                                                                                                                       // where the thigh goes in
    line([hip, [s * .078, 1.04, .045], [s * .016, 1.032, .072]], [.026, .0185, .0195], .014, pv); line([hip, [s * .098, 1.012, -.088], [s * .07, .972, -.066], [s * .024, 1.012, .055]], [.026, .0245, .0225, .0145], .014, pv);
    gouge([s * .066, 1.022, .002], [.0215, .023, .07], .008);                                                                                                   // you can see through here
    gouge([s * .078, 1.105, -.135], [.021, .034, .045], .012);
    cap([s * .045, 1.212, -.14], [s * .09, 1.222, -.142], .024, .022, .014, pv);
    // What little holds the leg on
    cap([s * .148 * w, 1.225, -.085], [s * .168, .985, -.052], .034, .036, .02, tag(b.pelvis, RAW)); cap([s * .108, 1.2, -.125], [s * .152, .965, -.085], .021, .03, .016, b.pelvis);
  }
  // Sacrum: a wedge, five to a side drilled through it, a keel down the middle and what is left of a tail
  for (const s of [-1, 0, 1]) cap([s * .046, 1.235, -.142], [s * .008, 1.045, -.158], .026, .017, .02, pv);
  for (let i = 0; i < 6; i++) { const y = 1.238 - i * .035, z = -.17 - Math.sin(i / 5 * 3) * .008; cap([-.002 + (i & 1) * .004, y + .006, z + .01], [-.002, y - .008, z - .021 + i * .0022], .0125, .0072, .008, pv); if (i < 5) for (const s of [-1, 1]) hole([s * (.036 - i * .0052), y - .015, -.168], [0, 0, -1], [s * .5, .3, 0], .002, .0078 - i * .0006); }
  line([[0, 1.05, -.16], [.002, 1.005, -.163], [.004, .965, -.148], [.003, .938, -.126]], [.018, .0135, .0095, .004], .01, pv);

  /* ── Waist: a spine, some gut, and daylight ── */
  cap([-.005, 1.22, -.1], [-.01, 1.52, -.115], .043, .05, .03, tag(b.loin, RAW)); cap([-.008, 1.38, -.085], [-.012, 1.56, -.06], .05, .07, .03, tag(b.belly, RAW));
  ell([.0, 1.225, .012], [.112, .092, .077], .04, b.gut); ell([.008, 1.32, .02], [.098, .07, .066], .035, b.gut); ell([.0, 1.39, -.01], [.07, .06, .056], .035, b.gut); ell([-.006, 1.175, .035], [.082, .055, .05], .03, b.gut);
  for (const [x, y, z, r] of [[-.04, 1.335, .062, .034], [.04, 1.34, .064, .032], [-.043, 1.275, .066, .035], [.045, 1.272, .067, .036], [-.038, 1.212, .066, .032], [.043, 1.21, .066, .031], [-.09, 1.3, .035, .028], [.092, 1.302, .035, .027], [-.095, 1.235, .03, .027]]) ell([x, y, z], [r, r * .94, r * .62], .017, b.gut);
  gouge([.0, 1.245, .1], [.0065, .012, .016], .01); C.slit([.001, 1.36, .094], [.001, 1.27, .1], .0045, .003, .012);
  for (const s of [-1, 1]) for (let i = 0; i < 3; i++) hole([s * (.094 - i * .003), 1.325 - i * .043, .043 + i * .003], [s * .6, 0, .8], [s * .5, .6, -.3], .006, .0068, .014);
  // The hollow it all hangs over, what is still in there, and what it hangs by
  gouge([-.004, 1.452, .088], [.088, .052, .062], .022);
  for (const [x, y, z, r] of [[.028, 1.425, .008, .033], [-.034, 1.44, .004, .03], [.0, 1.475, .02, .036], [.052, 1.468, -.012, .027], [-.06, 1.415, -.012, .025]]) ell([x, y, z], [r, r * 1.05, r], .012, tag(b.belly, x > .04 ? BOIL : RAW));
  for (const [x, z, l] of [[-.142, .062, .05], [-.108, .1, .034], [-.066, .126, .046], [.064, .128, .04], [.1, .108, .056], [.142, .068, .042], [.165, .01, .05], [-.165, .0, .044], [.15, -.07, .04]]) cap([x, 1.525, z], [x * .97, 1.505 - l, z * .95], .0145, .0035, .016, b.chest);         // the hide stops here, badly

  /* ── Ribcage: hide shrunk on to a barrel, and holes worn in the hide ── */
  ell([-.008, 1.7, -.025], [.178, .185, .142], .05, b.chest); ell([-.004, 1.585, -.018], [.17, .1, .138], .05, b.chest); cap([-.16, 1.81, -.055], [.15, 1.83, -.055], .088, .076, .06, b.chest);
  cap([-.02, 1.81, -.07], [-.022, 1.9, -.04], .09, .055, .05, b.chest); gouge([-.004, 1.5, .012], [.112, .05, .085], .025);
  const barrel = (a, y, more = 0) => { const t = clamp((1.86 - y) / .36, 0, 1), W = .172 + .024 * Math.sin(t * 2.6) + more, Z = a < 1.571 ? .15 + .006 * Math.sin(t * 3) + more : .156 + more; return [Math.sin(a) * W - .006, y, Math.cos(a) * Z - .012]; };
  const slope = a => -.034 * Math.sin(a * 1.5) + (a > 1.4 ? (a - 1.4) * .062 : 0);                                                                            // how a rib falls and climbs again on its way round
  for (const s of [-1, 1]) for (let i = 0; i < 8; i++) {
    const y = 1.806 - i * .0405, A = i < 6 ? [.13, .5, .95, 1.45, 2, 2.5, 2.95] : [.42 + (i - 6) * .16, .7 + (i - 6) * .1, 1.05, 1.45, 2, 2.5, 2.95], pts = A.map(a => { const q = barrel(a, y + slope(a) * (1 + i * .06), .002); return [q[0] * s - (s < 0 ? .012 : 0), q[1], q[2]]; });
    if (s < 0 && i < 1) continue; line(pts, [.0112, .014, .0158, .0158, .0142, .0128, .011], .0125, tag(b.chest, (i + (s > 0 ? 0 : 1)) % 3 ? FLESH : PALE));
    if (i > 6) continue; for (const [a, l, r] of [[.2, .005, .0105], [.47, .013, .0112], [.8, .016, .0105], [1.15, .017, .0108], [1.5, .015, .0098], [2.15, .013, .0086], [2.5, .011, .0092], [2.78, .007, .009]]) {
      if (s < 0 && (i < 2 && a > .3 && a < 2 || a > .7 && a < 2.3 && i < 4 || (i * 3 + (a * 10 | 0)) % 7 === 0)) continue; if (s > 0 && ((i * 5 + (a * 10 | 0)) % 9 === 0 || i < 1 && a > .7 && a < 2)) continue;
      const w = .8 + ((i * 7 + (a * 13 | 0)) % 5) * .13, p = barrel(a, y - .0205 + slope(a) * (1 + i * .06), .004), n = [Math.sin(a) * s, 0, Math.cos(a)], t = [Math.cos(a) * s, (slope(a + .1) - slope(a - .1)) * 5 / 1.6, -Math.sin(a)]; hole([p[0] * s - (s < 0 ? .012 : 0), p[1], p[2]], n, t, l * w, r * (.85 + .15 * w));
    }
  }
  // Breastbone, bead by bead, with the meat showing either side of it
  for (let i = 0; i < 8; i++) ell([-.006 + Math.sin(i * 1.9) * .003, 1.812 - i * .034, .138 + Math.sin(i / 7 * 3) * .006], [.0165 - i * .0006, .0155, .0125], .009, tag(b.chest, PALE));
  for (const s of [-1, 1]) for (let i = 0; i < 7; i++) cap([-.006 + s * .012, 1.795 - i * .034, .137], [-.006 + s * .042, 1.8 - i * .036, .13], .005, .0062, .006, tag(b.chest, RAW));
  line([[.006, 1.838, .108], [.09, 1.868, .082], [.175, 1.892, .02], [.228, 1.888, -.03]], [.0165, .0125, .0145, .0175], .014, tag(b.chest, PALE)); line([[-.022, 1.838, .108], [-.11, 1.862, .102], [-.205, 1.885, .07]], [.017, .0135, .017], .015, tag(b.chest, PALE));
  gouge([.075, 1.905, .035], [.045, .026, .042], .018); gouge([-.115, 1.905, .045], [.04, .026, .034], .018); gouge([.12, 1.832, .09], [.03, .0135, .03], .009); gouge([.065, 1.812, .118], [.015, .01, .028], .007); gouge([-.07, 1.828, .118], [.02, .0115, .028], .007);
  // What is left of a chest muscle on its left; on its right the hide drags the whole breast up into the shoulder
  cap([.215, 1.835, .0], [.075, 1.755, .108], .04, .02, .03, b.chest); cap([.205, 1.8, -.01], [.12, 1.7, .095], .034, .017, .028, tag(b.chest, RAW));
  ell([-.135, 1.762, .085], [.088, .062, .048], .035, b.chest); ell([-.19, 1.7, .05], [.058, .075, .058], .035, b.flab); ell([-.182, 1.612, .02], [.042, .07, .068], .03, b.flab); ell([-.176, 1.545, -.01], [.034, .05, .062], .025, b.flab);
  for (let i = 0; i < 6; i++) cap([-.04 - i * .008, 1.79 - i * .026, .134 - i * .002], [-.24 - i * .012, 1.835 - i * .036, .096 - i * .008], .0065, .0125, .014, tag(b.chest, i & 1 ? RAW : FLESH));
  for (const [x, y, z, l, r] of [[-.105, 1.772, .134, .014, .012], [-.158, 1.752, .126, .012, .0135], [-.118, 1.722, .132, .013, .0115], [-.172, 1.694, .112, .011, .012], [-.198, 1.642, .082, .009, .0125], [-.205, 1.585, .058, .01, .011], [-.158, 1.655, .112, .012, .0098]]) hole([x, y, z], [-.45, 0, .89], [.6, .5, .3], l, r, .02);

  /* ── The back: every knuckle of the spine, and the blades of the shoulders loose on top of it ── */
  const spineAt = t => [-.004 + Math.sin(t * 5) * .009 - t * .012, 1.258 + t * .66, -.128 - Math.sin(Math.min(1, t * 1.12) * 3.0) * .05 + Math.max(0, t - .8) * .28];
  for (let i = 0; i < 19; i++) {
    const t = i / 18, [x, y, z] = spineAt(t), bn = t < .18 ? b.loin : t < .4 ? b.belly : t < .92 ? b.chest : b.neck, big = 1 + .25 * Math.sin(t * 3); ell([x, y, z + .008], [.021 * big, .0142, .019], .008, tag(bn, PALE)); cap([x, y, z], [x + ((i * 7) % 3 - 1) * .003, y - .012 - .008 * Math.sin(t * 3), z - .026 * big], .0092, .0052, .007, tag(bn, PALE));
    for (const s of [-1, 1]) { cap([x, y, z + .014], [x + s * (.037 + .006 * Math.sin(t * 3)), y + .007, z + .017], .0095, .0066, .008, tag(bn, PALE)); if (i < 18) hole([x + s * .021, y + .018, z + .004], [0, 0, -1], [0, 1, 0], .001, .0075, .02); }
  }
  for (const s of [-1, 1]) for (const [a, c, r, q] of [[.03, .42, .021, 0], [.026, .9, .017, 1]]) line([.0, .33, .66, 1].map(u => { const [x, y, z] = spineAt(a + (c - a) * u); return [x + s * (.056 + .02 * u), y, z + .028]; }), [r, r * .95, r * .9, r * .7], .02, tag(q ? b.chest : b.loin, q ? FLESH : RAW));
  line([[.232, 1.862, -.085], [.16, 1.85, -.148], [.082, 1.832, -.182], [.098, 1.74, -.194], [.128, 1.648, -.184], [.176, 1.75, -.15], [.222, 1.842, -.092]], [.018, .015, .0125, .0135, .015, .0155, .017], .02, b.topBl); line([[.232, 1.864, -.095], [.16, 1.845, -.166], [.09, 1.822, -.19]], [.013, .0105, .008], .01, tag(b.topBl, PALE)); ell([.135, 1.758, -.155], [.06, .085, .026], .035, b.topBl); gouge([.145, 1.8, -.2], [.024, .02, .014], .014);
  cap([.03, 1.9, -.07], [.2, 1.872, -.07], .032, .032, .04, b.topBl); cap([.04, 1.58, -.165], [.2, 1.8, -.09], .012, .026, .03, b.topBl);
  cap([-.04, 1.88, -.07], [-.2, 1.88, -.08], .04, .055, .045, b.bigBl); line([[-.22, 1.84, -.14], [-.12, 1.8, -.186], [-.115, 1.67, -.192], [-.17, 1.72, -.172]], [.021, .017, .015, .017], .022, b.bigBl);

  /* ── Neck: long, and all cord ── */
  line([[-.02, 1.86, -.04], [-.024, 1.965, -.005], [-.026, 2.09, .028]], [.047, .037, .042], .03, tag(b.nape, RAW)); cap([-.026, 1.865, .062], [-.026, 2.04, .068], .0165, .0155, .014, b.nape);
  for (let i = 0; i < 7; i++) ell([-.026, 1.87 + i * .024, .075 + i * .0008], [.0165, .0058, .0095], .006, tag(b.nape, i & 1 ? RAW : FLESH));
  for (const s of [-1, 1]) {
    line([[-.026 + s * .058, 2.105, .01], [-.027 + s * .047, 1.985, .046], [-.018 + s * .017, 1.828, .118]], [.0135, .0128, .0095], .012, b.neck); line([[-.026 + s * .05, 2.07, .0], [-.028 + s * .06, 1.965, .022], [-.024 + s * .09, 1.85, .086]], [.0095, .0088, .009], .012, tag(b.neck, RAW));
    line([[-.028 + s * .04, 2.13, -.02], [-.028 + s * .05, 2.05, -.028], [-.028 + s * .072, 1.955, -.022], [-.026 + s * .15, 1.865, .012]], [.0118, .0118, .0125, .0145], .016, b.neck); cap([-.027 + s * .024, 2.165, -.034], [-.028 + s * .036, 2.03, -.044], .0155, .0165, .018, tag(b.nape, s > 0 ? RAW : FLESH)); line([[-.028 + s * .036, 2.03, -.044], [-.028 + s * .05, 1.96, -.054], [-.024 + s * .115, 1.87, -.1]], [.0165, .0175, .024], .022, tag(b.neck, s > 0 ? RAW : FLESH));
    gouge([-.026 + s * .029, 1.93, .08], [.0095, .036, .02], .008); gouge([-.026 + s * .058, 1.915, .06], [.0095, .022, .02], .008); gouge([-.026 + s * .062, 2.0, .02], [.012, .03, .02], .01);
  }

  /* ── Head: a skull. Some of the face is still on it, and more of that on one side than on the other ── */
  const HS = 1.3, H = (x, y, z) => [-.026 + x * HS, 2.185 + y * HS, .052 + z * HS], R = (...r) => r.map(q => q * HS), K = q => q * HS, hd = tag(b.head, PALE), hr = tag(b.head, RAW), hf = tag(b.head, ROSE), jw = tag(b.jaw, PALE), jr = tag(b.jaw, RAW);
  const he = (c, r, k, t = hd) => C.ell(H(...c), R(...r), K(k), t), hc = (p, q, ra, rb, k, t = hd) => C.cap(H(...p), H(...q), ra * HS, rb * HS, K(k), t), hg = (c, r, k) => C.gouge(H(...c), R(...r), K(k)), hl = (pts, r, k, t = hd) => { for (let i = 0; i + 1 < pts.length; i++) hc(pts[i], pts[i + 1], r[i], r[i + 1], k, t); };
  he([.001, .054, -.02], [.076, .078, .094], .03); he([-.002, .056, .026], [.063, .06, .052], .03); he([0, -.012, .03], [.043, .05, .05], .024); he([0, -.028, -.03], [.05, .034, .045], .02);
  he([-.03, .092, .012], [.03, .024, .04], .02);                                                                                                               // it never set quite round
  hl([[-.05, .0305, .0645], [-.03, .0365, .0805], [-.008, .0275, .0855], [.008, .0265, .0855], [.03, .0325, .081], [.05, .0265, .0655]], [.0082, .0088, .0066, .0066, .0084, .008], .009);       // brow
  for (const q of [-1, 1]) {
    const big = q < 0 ? 1.1 : 1, dn = q < 0 ? -.0022 : 0;
    hg([q * .0305, .0075 + dn, .092], [.0212 * big, .0198 * big, .034], .006); hg([q * .036, .001 + dn, .078], [.0145 * big, .0145 * big, .02], .006);
    hl([[q * .0125, .012, .0775], [q * .03, .0215, .0775], [q * .0465, .012, .0655]], [.0024, .0026, .0024], .003, hr); hl([[q * .013, .001 + dn, .0775], [q * .031, -.0088 + dn, .0755], [q * .047, .001 + dn, .0655]], [.0024, .003, .0026], .003, hr);   // no lids; the rims of them
    hl([[q * .073, -.012, -.004], [q * .0725, -.0105, .026], [q * .0605, -.0125, .052], [q * .038, -.0245, .0765]], [.0058, .0062, .0088, .0098], .0075);                                                // the arch of the cheek, standing clear
    hl([[q * .0475, .0275, .066], [q * .0535, .008, .06], [q * .0555, -.0105, .057]], [.0066, .0056, .0068], .007);
    hg([q * .067, .02, .032], [.0108, .024, .03], .012); hg([q * .0565, -.022, .02], [.0095, .02, .026], .007);
    hg([q * .049, -.056, .05], [.017, .0255, .03], .007);
    hl([[q * .0605, -.022, .0], [q * .061, -.066, .004], [q * .0535, -.092, .014], [q * .038, -.116, .044], [q * .017, -.1335, .0705]], [.0078, .0092, .0098, .0086, .0088], .009, jw); hc([q * .0605, -.022, .0], [q * .0625, -.004, -.004], .0066, .0072, .006, jw);
    hc([q * .0585, .0, .022], [q * .057, -.074, .012], .0078, .0066, .008, hr); hc([q * .062, .028, .01], [q * .058, -.03, .018], .0085, .0055, .009, hr);                      // what it chews with
    hg([q * .0056, -.0255, .0905], [.0062, .0155, .024], .0025); hg([q * .0086, -.036, .09], [.0066, .0072, .022], .003);
  }
  hl([[0, .022, .082], [0, .006, .0875], [0, -.006, .0895]], [.0058, .0054, .0034], .007); hc([0, -.014, .08], [0, -.043, .083], .0016, .0024, .002);
  he([0, -.047, .068], [.0325, .0125, .026], .009); for (let i = 0; i < 7; i++) hc([(i - 3) * .0098, -.036, .0905 - ((i - 3) / 3) ** 2 * .02], [(i - 3) * .0094, -.052, .0925 - ((i - 3) / 3) ** 2 * .022], .0026, .0036, .003);      // roots of the teeth, through what gum there is
  hg([0, -.088, .066], [.0275, .0265, .056], .006); hg([0, -.075, .03], [.027, .03, .04], .01);
  hl([[-.031, -.1115, .0555], [-.0145, -.1165, .0735], [0, -.1178, .0775], [.0145, -.1165, .0735], [.031, -.1115, .0555]], [.0066, .007, .0072, .007, .0066], .007, jw); he([.002, -.1345, .072], [.0155, .0098, .0105], .01, jw);
  hc([0, -.095, .015], [.002, -.106, .055], .0135, .0095, .01, jr); hc([0, -.12, .05], [0, -.09, 0], .018, .02, .02, jr);                                              // tongue
  // Hide that has not come away: the left cheek and temple. And on the right a crust of the same blisters it has on its shoulder
  hl([[.0555, .024, .05], [.0605, -.004, .046], [.056, -.032, .048], [.047, -.058, .05]], [.0052, .0066, .0056, .0032], .008, hf); hl([[.05, -.018, .064], [.044, -.045, .063], [.038, -.066, .06]], [.0052, .004, .0022], .006, hf);
  for (const [x, y, z, r] of [[-.066, .05, .035, .0125], [-.0715, .033, .012, .0135], [-.058, .068, .04, .0095], [-.074, .058, .008, .0105], [-.07, .012, -.006, .0098], [-.046, .06, .058, .0066]]) he([x, y, z], [r, r, r], .0055, tag(b.head, BOIL));

  /* ── The right shoulder: a landslide of blisters ── */
  ell([-.335, 1.775, -.02], [.165, .165, .152], .05, b.mass); ell([-.21, 1.86, -.06], [.135, .108, .112], .05, b.mass); ell([-.405, 1.68, -.02], [.108, .15, .108], .05, b.mass);
  const boils = [[-.232, 1.93, .056, .054], [-.305, 1.875, .1, .053], [-.385, 1.83, .09, .057], [-.312, 1.795, .13, .046], [-.395, 1.748, .112, .049], [-.442, 1.768, .03, .055], [-.37, 1.915, .012, .05], [-.285, 1.955, -.025, .05], [-.452, 1.678, .042, .05], [-.46, 1.712, -.05, .053], [-.425, 1.83, -.065, .054], [-.345, 1.69, .118, .037], [-.195, 1.94, -.06, .044], [-.257, 1.86, -.172, .05], [-.182, 1.848, -.178, .044], [-.308, 1.78, -.17, .054], [-.228, 1.775, -.188, .042], [-.392, 1.75, -.135, .052], [-.432, 1.61, -.035, .044], [-.352, 1.658, -.126, .045], [-.155, 1.915, -.125, .036], [-.295, 1.69, -.174, .034], [-.412, 1.62, .068, .037], [-.245, 1.85, .118, .034], [-.35, 1.862, .135, .03], [-.43, 1.7, .085, .034], [-.255, 1.79, .142, .03]];
  for (const [x, y, z, r] of boils) { const q = new V3(x + .315, y - 1.78, z + .03).normalize().multiplyScalar(.007), k = r * 1.08; ell([x + q.x, y + q.y, z + q.z], [k, k * .95, k], .0145, tag(b.mass, BOIL)); }
  [[-.34, 1.835, .142, .015], [-.35, 1.76, .148, .017], [-.262, 1.825, .137, .016], [-.43, 1.8, .085, .013], [-.4, 1.69, .128, .015], [-.285, 1.92, .08, .013], [-.335, 1.92, -.095, .017], [-.215, 1.815, -.215, .018], [-.265, 1.73, -.2, .017], [-.355, 1.83, -.175, .019], [-.455, 1.77, -.105, .015]].forEach(([x, y, z, r]) => gouge([x * 1.045, y, z * 1.06], [r, r * 1.2, r * 1.6], .009));

  /* ── Thorns, rooted in raw sinew ── */
  const horn = (pts, r, on, roots = 5, rs = .05) => {
    for (let i = 0; i + 1 < pts.length; i++) cap(pts[i], pts[i + 1], r[i], r[i + 1], .007, tag(on, BONE)); for (let i = 1; i + 1 < pts.length; i++) ell(pts[i], r[i] * 1.12, .008, tag(on, BONE));
    const A = new V3(...pts[1]).sub(new V3(...pts[0])).normalize(), U = new V3(0, 1, .3).cross(A).normalize(), W = A.clone().cross(U);
    for (let i = 0; i < roots; i++) { const q = i / roots * 6.283 + .4, u = Math.cos(q) * rs * (1 + (i % 3) * .28), w = Math.sin(q) * rs * (1 + (i % 2) * .3), a = mid(pts[0], pts[1], .34 + (i % 3) * .1), o = off(pts[0], U.x * u + W.x * w - A.x * .035, U.y * u + W.y * w - A.y * .035, U.z * u + W.z * w - A.z * .035); cap(o, a, .0125, .0062, .011, tag(on, RAW)); }
  };
  horn([[-.29, 1.94, -.075], [-.335, 2.05, -.1], [-.335, 2.13, -.115], [-.312, 2.2, -.11], [-.318, 2.265, -.085]], [.031, .025, .021, .0145, .0025], b.horns, 7, .062); cap([-.333, 2.118, -.113], [-.372, 2.165, -.12], .0135, .0025, .008, tag(b.horns, BONE));
  horn([[-.375, 1.88, -.085], [-.455, 1.95, -.12], [-.52, 1.975, -.135], [-.585, 1.965, -.13], [-.638, 1.925, -.115]], [.029, .024, .02, .0135, .0025], b.horns, 7, .06);
  horn([[-.45, 1.73, -.09], [-.522, 1.725, -.145], [-.57, 1.728, -.17], [-.625, 1.755, -.175]], [.021, .0165, .0115, .002], b.mass, 5, .04);
  horn([[-.19, 1.955, -.08], [-.198, 2.03, -.108], [-.188, 2.075, -.118], [-.162, 2.13, -.115]], [.02, .0155, .0115, .002], b.horns, 5, .038);
  horn([[-.235, 1.85, -.2], [-.25, 1.862, -.28], [-.255, 1.895, -.325], [-.252, 1.945, -.35]], [.024, .019, .0135, .002], b.horns, 6, .05);
  horn([[-.18, 1.71, -.18], [-.195, 1.695, -.255], [-.2, 1.71, -.295], [-.202, 1.755, -.325]], [.021, .0165, .0115, .002], b.mass, 5, .042);
  horn([[-.31, 1.89, -.16], [-.335, 1.965, -.225], [-.34, 2.02, -.242], [-.322, 2.082, -.238]], [.02, .0155, .0115, .002], b.horns, 5, .042);
  horn([[.2, 1.9, -.075], [.228, 1.95, -.11], [.252, 1.975, -.125]], [.0145, .0105, .002], b.topBl, 4, .032); horn([[.07, 1.915, -.09], [.075, 1.965, -.125], [.084, 1.995, -.135]], [.0125, .0095, .002], b.chest, 4, .03);

  /* ── Arms ── */
  const hand = A => {
    const { P, fingers, claws } = A.frame, s = A.hand.s, Hd = tag(b[A.id + 'Hd'], ROSE), rough = A.id === 'big' ? 1.2 : 1.08;
    cap(P(-.012, -.004, 0), P(-.025, .078, -.004), .0168 * s, .0132 * s, .011, Hd); cap(P(.012, -.004, 0), P(.028, .076, -.003), .0162 * s, .0124 * s, .011, Hd); cap(P(0, .02, .002), P(.001, .082, -.005), .0152 * s, .0128 * s, .011, Hd);
    ell(P(.017, -.002, -.008), .0098 * s, .008, Hd); ell(P(-.017, .0, -.006), .0085 * s, .008, Hd);
    fingers.forEach((q, i) => {
      const F = tag(b[A.id + 'F' + i], ROSE), G = tag(b[A.id + 'G' + i], ROSE), r = (i ? [.0092, .0074, .0064, .005] : [.0112, .0088, .0072, .0054]).map(v => v * s * rough);
      if (i) cap(P(-.012 + i * .0075 - .008, .012, -.012), q[0], .0042 * s, .0066 * s, .006, Hd); else cap(P(-.012, .012, .004), q[0], .0135 * s, .011 * s, .012, Hd);                              // tendon to each knuckle
      ell(q[0], r[0] * 1.24, .0052, i ? Hd : F); cap(q[0], q[1], r[0] * .84, r[1] * .9, .003, F); ell(q[1], r[1] * 1.3, .0036, G); cap(q[1], q[2], r[1] * .86, r[2] * .9, .003, G); ell(q[2], r[2] * 1.26, .0034, G); cap(q[2], q[3], r[2] * .88, r[3], .003, G);
      const n = A.frame.N, e = claws[i], k = -r[3] * .35, u = off(mid(q[2], q[3], .7), n[0] * k, n[1] * k, n[2] * k), m = off(mid(q[3], e, .42), n[0] * k * 2.2, n[1] * k * 2.2, n[2] * k * 2.2); cap(u, m, r[3] * .88, r[3] * .66, .0016, tag(b[A.id + 'G' + i], BONE)); cap(m, e, r[3] * .66, r[3] * .16, .0016, tag(b[A.id + 'G' + i], BONE));      // claw
    });
  };
  const arm = (A, r, k = .022) => {
    const [s, e, w] = A.p, Sh = b[A.id + 'Sh'], El = b[A.id + 'El'], d = new V3(...e).sub(new V3(...s)).normalize(), f = new V3(...w).sub(new V3(...e)).normalize(), n = new V3().crossVectors(d, f).normalize(), u = new V3().crossVectors(n, d), v = new V3().crossVectors(n, f);
    const o = (p, a, q, t) => off(p, a.x * q + n.x * t, a.y * q + n.y * t, a.z * q + n.z * t), R0 = r[0], R1 = r[1], R2 = r[2], er = tag(El, ROSE);
    cap(s, e, R0 * .72, R1 * .74, k, Sh); cap(o(mid(s, e, .1), u, R0 * .4, 0), o(mid(s, e, .78), u, R1 * .36, 0), R0 * .56, R1 * .38, k * .6, Sh); cap(o(mid(s, e, .16), u, -R0 * .46, R0 * .2), o(mid(s, e, .92), u, -R1 * .36, 0), R0 * .48, R1 * .36, k * .6, Sh); cap(o(mid(s, e, .05), u, 0, -R0 * .55), o(mid(s, e, .6), u, 0, -R1 * .42), R0 * .38, R1 * .3, k * .5, tag(Sh, RAW));
    ell(o(e, u, -R1 * .34, 0), R1 * .84, k * .5, El); ell(o(e, u, 0, R1 * .62), R1 * .48, k * .4, El); ell(o(e, u, 0, -R1 * .62), R1 * .48, k * .4, El); cap(o(e, u, -R1 * .3, 0), o(e, u, -R1 * 1.05, 0), R1 * .5, R1 * .26, k * .4, El);           // the point of the elbow
    cap(e, w, R1 * .72, R2 * .78, k, El); cap(o(mid(e, w, .06), v, R1 * .4, R1 * .36), o(mid(e, w, .66), v, R2 * .32, R2 * .32), R1 * .52, R2 * .36, k * .5, El); cap(o(mid(e, w, .04), v, -R1 * .34, -R1 * .42), o(mid(e, w, .58), v, -R2 * .2, -R2 * .36), R1 * .5, R2 * .36, k * .5, El); cap(o(mid(e, w, .1), v, -R1 * .55, R1 * .2), o(mid(e, w, .98), v, -R2 * .34, R2 * .42), R1 * .28, R2 * .3, k * .4, El);
    cap(mid(e, w, .55), w, R2 * .6, R2 * .8, k * .6, er); for (const [q, t] of [[.6, -.5], [.66, .1], [.44, .66]]) cap(o(mid(e, w, .42), v, R1 * q * .86, R1 * t * .74), o(mid(e, w, 1), v, R2 * q, R2 * t), R2 * .17, R2 * .2, .005, er);                                                    // tendons
    ell(o(mid(e, w, .97), v, 0, R2 * .8), R2 * .42, .008, er); ell(o(mid(e, w, .97), v, 0, -R2 * .8), R2 * .36, .008, er);
    hand(A); return { o, u, v };
  };
  arm(ARMS[0], [.118, .083, .056], .03);
  cap([-.365, 1.69, .04], [-.475, 1.44, .01], .055, .03, .026, b.bigSh); cap([-.385, 1.65, -.07], [-.485, 1.42, -.075], .05, .028, .026, b.bigSh); cap([-.31, 1.65, -.01], [-.45, 1.42, -.01], .045, .023, .03, b.bigSh); cap([-.29, 1.72, .04], [-.14, 1.63, .06], .042, .025, .04, b.chest);
  for (const [x, y, z, r, q] of [[-.565, 1.36, -.015, .034, 1], [-.582, 1.292, -.055, .03, 1], [-.55, 1.31, .03, .025, 1], [-.595, 1.225, -.008, .026, 1], [-.545, 1.245, .055, .02, 1], [-.61, 1.16, -.03, .021, 1], [-.6, 1.115, .035, .018, 1], [-.625, 1.08, -.008, .0155, 1], [-.5, 1.5, .045, .028, 0], [-.52, 1.44, -.02, .027, 0], [-.5, 1.545, -.075, .029, 0], [-.468, 1.42, .042, .022, 0], [-.508, 1.42, -.115, .023, 0], [-.455, 1.565, .062, .024, 0]]) ell([x, y, z], [r, r * 1.05, r], .013, tag(q ? b.bigEl : b.bigSh, BOIL));
  arm(ARMS[1], [.066, .05, .035]); ell([.232, 1.845, -.038], [.058, .058, .056], .03, b.topSh); cap([.235, 1.87, -.035], [.285, 1.735, -.04], .04, .032, .02, b.topSh); cap([.22, 1.81, -.075], [.16, 1.58, -.085], .032, .012, .035, tag(b.chest, ROSE));
  for (const [t, a, l] of [[.35, .06, .026], [.62, .048, .018]]) { const q = mid(ARMS[1].p[0], ARMS[1].p[1], t); C.slit(off(q, .012, l, a * .92), off(q, .026, -l, a * .86), .0085, .004, .008); }                                                  // tears that did not close
  { const q = mid(ARMS[1].p[1], ARMS[1].p[2], .3); C.slit(off(q, .012, .034, .046), off(q, .026, -.03, .046), .008, .0035, .008); }
  arm(ARMS[2], [.043, .036, .025], .016); ell([.132, 1.412, -.012], [.04, .038, .042], .022, b.midSh); cap([.128, 1.41, -.015], [.04, 1.4, -.045], .034, .046, .035, b.belly); cap([.125, 1.4, .0], [.07, 1.335, .02], .026, .036, .03, b.belly); cap([.142, 1.425, -.012], [.158, 1.56, -.02], .0135, .018, .018, tag(b.belly, ROSE)); cap([.1, 1.42, -.06], [.12, 1.56, -.08], .014, .02, .02, tag(b.belly, RAW));
  arm(ARMS[3], [.04, .033, .023], .016); ell([-.138, 1.415, .012], [.038, .036, .04], .022, b.lowSh); cap([-.13, 1.415, .005], [-.04, 1.4, -.04], .033, .046, .035, b.belly); cap([-.128, 1.405, .01], [-.07, 1.335, .025], .025, .036, .03, b.belly); cap([-.146, 1.43, .0], [-.162, 1.56, -.01], .0125, .018, .018, tag(b.belly, ROSE)); cap([-.1, 1.42, -.055], [-.13, 1.56, -.07], .014, .02, .02, tag(b.belly, RAW));

  /* ── Legs: a thigh, and then an animal ── */
  for (const L of LEGS) {
    const s = L.side, [h, k, c, a] = L.p, big = s < 0 ? 1.07 : .98, hb = b[L.id + 'Hip'], kb = b[L.id + 'Kn'], cb = b[L.id + 'Hk'], fb = b[L.id + 'Ft'], S = (p, q, ra, rb, kk, t) => cap(p, q, ra * big, rb * big, kk, t);
    // Thigh: long muscles that do not quite cover it, strung from the bare hip to the knee
    ell(off(h, s * .022, .004, 0), [.046, .048, .048], .02, tag(hb, PALE)); ell(off(h, s * .058, -.03, -.012), [.026, .036, .032], .018, tag(hb, PALE)); S(h, k, .056, .044, .04, hb);
    S(off(mid(h, k, .1), s * .012, 0, .034), off(mid(h, k, .84), 0, 0, .026), .066, .036, .024, hb); S(off(mid(h, k, .08), s * .046, 0, -.006), off(mid(h, k, .86), s * .026, 0, .004), .046, .025, .02, hb); S(off(mid(h, k, .12), -s * .03, -.01, .012), off(mid(h, k, .9), -s * .026, 0, .008), .043, .024, .02, hb);
    S(off(mid(h, k, .1), s * .012, -.01, -.052), off(mid(h, k, .92), s * .018, 0, -.052), .05, .021, .022, hb); S(off(mid(h, k, .16), -s * .026, -.02, -.044), off(mid(h, k, .98), -s * .018, 0, -.034), .042, .013, .026, tag(hb, RAW));
    for (const [x0, x1, z0, z1, r, m] of [[.012, .01, .084, .05, .011, 0], [.05, .026, .056, .036, .0105, ROSE], [-.026, -.018, .07, .046, .0095, 0], [.064, .034, .008, .006, .0105, 0], [-.05, -.03, .024, .02, .0095, ROSE]]) S(off(mid(h, k, .2), s * x0, 0, z0), off(mid(h, k, .93), s * x1, 0, z1), r * 1.25, r * .8, .01, tag(hb, m));        // the muscles of it, strung one beside another
    for (let i = 0; i < 3; i++) S(off(h, s * (-.03 + i * .034), .012 - i * .012, .05 - i * .014), off(mid(h, k, .3), s * (-.02 + i * .026), 0, .066 - i * .012), .0072, .009, .011, tag(hb, i === 1 ? FLESH : RAW));
    if (s < 0) { hole(off(mid(h, k, .34), -.032, 0, .08), [-.3, 0, 1], [.2, 1, 0], .02, .0095, .018); hole(off(mid(h, k, .5), -.01, 0, .078), [0, 0, 1], [-.3, 1, 0], .013, .0075, .016); hole(off(mid(h, k, .47), -.066, 0, .034), [-1, 0, .2], [0, 1, .2], .016, .008, .016); } else hole(off(mid(h, k, .3), .05, 0, .05), [.6, 0, .8], [.1, 1, 0], .015, .008, .016);
    // Knee: pushed forward, all knuckle
    ell(off(k, 0, .012, .02), [.043 * big, .046 * big, .036 * big], .014, kb); ell(off(k, s * .033, -.006, -.008), [.021 * big, .03 * big, .03 * big], .012, kb); ell(off(k, -s * .033, -.008, -.006), [.022 * big, .031 * big, .03 * big], .012, kb); ell(off(k, 0, .022, .046), [.024 * big, .026 * big, .015 * big], .01, tag(kb, PALE)); ell(off(k, 0, -.032, .03), [.018 * big, .02 * big, .016 * big], .01, kb);
    // Shank: runs back and down. The calf is all in the top third; under that, cord
    S(off(k, 0, -.01, -.005), c, .038, .026, .024, kb); S(off(mid(k, c, .1), s * .017, -.036, -.02), off(mid(k, c, .7), s * .008, -.02, 0), .05, .019, .02, kb); S(off(mid(k, c, .12), -s * .021, -.042, -.016), off(mid(k, c, .76), -s * .008, -.02, 0), .045, .017, .02, kb); S(off(mid(k, c, .1), 0, .03, .012), off(mid(k, c, .9), 0, .022, .006), .019, .0125, .012, tag(kb, RAW));
    S(off(mid(k, c, .5), 0, -.03, 0), off(c, 0, -.012, .024), .0105, .0125, .012, tag(kb, ROSE)); S(off(mid(k, c, .4), s * .022, .008, 0), off(c, s * .018, .004, .012), .011, .009, .01, kb); S(off(mid(k, c, .3), 0, .012, -.024), off(c, 0, .035, -.022), .01, .0135, .018, kb);
    // Hock: the heel, a hand's breadth off the end of the shin and half way up the leg, with a spur on it
    ell(c, [.034 * big, .038 * big, .036 * big], .014, cb); ell(off(c, 0, .032, -.03), [.021 * big, .03 * big, .023 * big], .012, tag(cb, PALE)); for (const q of [-1, 1]) ell(off(c, q * .027 * big, -.004, .004), [.0145, .02, .018], .01, cb);
    line([off(c, 0, .036, -.034), off(c, s * .004, .078, -.054), off(c, s * .006, .112, -.056), off(c, s * .004, .146, -.044)], [.0195 * big, .0145 * big, .0095, .002], .008, tag(cb, BONE)); S(off(c, 0, .02, -.03), off(mid(c, a, .5), 0, 0, -.034), .0155, .0125, .014, cb);
    // Cannon: long, thin, strung like something with frets
    S(c, a, .03, .027, .022, cb); for (const [x, z, r, m] of [[-.02, .02, .0095, 0], [0, .026, .0095, ROSE], [.02, .019, .009, 0], [0, -.032, .0118, ROSE], [.022, -.018, .0085, RAW]]) S(off(mid(c, a, .1), s * x * .9, 0, z), off(a, s * x * 1.3, -.004, z * 1.05), Math.max(r, .0095), r, .012, tag(cb, m));
    // Foot
    const { P, toes, claws } = L.frame, ft = tag(fb, ROSE);
    ell(off(a, 0, .004, 0), [.034 * big, .032 * big, .036 * big], .016, ft); for (const q of [-1, 1]) ell(P(q * .033, .102, .0), [.0135, .018, .017], .01, ft); S(a, P(0, .036, -.028), .029, .029, .02, ft); ell(P(0, .027, -.036), [.031, .025, .031], .016, ft);
    for (let i = 0; i < 4; i++) S(P(-.018 + i * .013, .088, .018), off(toes[i][0], 0, .004, 0), .0155, .0165, .014, ft); S(P(-.004, .05, .0), P(.0, .034, .125), .036, .03, .022, ft); S(P(.026, .044, .0), P(.05, .028, .12), .024, .02, .018, ft); S(P(-.03, .044, .03), P(-.044, .03, .125), .022, .021, .018, ft); S(P(-.03, .05, .0), toes[4][0], .022, .0185, .016, ft);
    C.slit(P(-.034, .006, .085), P(.05, .006, .078), .009, .009, .014);
    toes.forEach((q, i) => {
      const T = tag(b[L.id + 'T' + i], ROSE), U = tag(b[L.id + 'U' + i], ROSE), r = i > 3 ? [.0165, .0142, .0118] : [.0185, .0168, .0142].map(v => v * [1.14, 1.06, .98, .88][i]);
      ell(q[0], r[0] * 1.12, .007, ft); cap(q[0], q[1], r[0] * .88, r[1] * .88, .004, T); ell(off(q[1], 0, .003, 0), r[1] * 1.14, .0045, U); cap(q[1], q[2], r[1] * .9, r[2], .0035, U); ell(off(q[2], 0, -.004, 0), [r[2] * 1.12, r[2] * .8, r[2] * 1.15], .004, U);           // pads to hold on with
      if (i < 4) cap(P(-.018 + i * .013, .1, .03), off(q[0], 0, .017, 0), .0055, .0062, .007, ft); const m = off(mid(q[2], claws[i], .45), 0, .013, 0); cap(off(mid(q[1], q[2], .82), 0, .006, 0), m, r[2] * .84, r[2] * .62, .002, tag(b[L.id + 'U' + i], BONE)); cap(m, claws[i], r[2] * .62, .0018, .002, tag(b[L.id + 'U' + i], BONE));
    });
    line([P(-.03, .108, -.022), P(-.052, .098, -.04), P(-.062, .072, -.05)], [.012, .009, .002], .006, tag(fb, BONE));                                       // and one more, that does nothing
  }
  return C;
}

/* ═════════════════════════════ MESHING ═════════════════════════════ */
// Which bones may share a vertex: near relatives, never neighbouring fingers
const RELATED = (() => {
  const up = i => JOINTS[i][1], line = i => { const r = []; for (let q = i, n = 0; q > 0 && n < 3; q = up(q), n++) r.push(q); return r; }, M = [], soft = new Set(['chest', 'bigBl', 'topBl', 'mass', 'flab', 'horns', 'gut', 'belly', 'loin', 'pelvis', 'neck', 'nape', 'bigSh', 'topSh', 'midSh', 'lowSh', 'legRHip', 'legLHip'].map(n => B[n]));
  for (let a = 0; a < BONES; a++) for (let c = 0; c < BONES; c++) M.push(a === c || line(a).includes(c) || line(c).includes(a) || soft.has(a) && soft.has(c) ? 1 : 0);
  return (a, c) => M[a * BONES + c];
})();
const FINE = JOINTS.map(([n]) => /[FGTU]\d$/.test(n) ? .0075 : /Hd$|Ft$/.test(n) ? .012 : /Hk$|Kn$|El$/.test(n) ? .02 : n === 'jaw' ? .009 : .024);

const TRUNK = new Set(['pelvis', 'loin', 'belly', 'chest', 'gut', 'flab', 'mass'].map(n => B[n]));

/** The bones of the other thing it can be: a passenger (gloo.js). */
/** Its arms are modelled this far out from its sides, or its hands would be one piece with its coat. gloo.js lets them down again. */
export const AKIMBO = .19, held = (s, x, y) => { const c = Math.cos(AKIMBO), n = Math.sin(AKIMBO), a = x - .245, b = y - 1.8; return [s * (.245 + a * c - b * n), 1.8 + a * n + b * c]; };
export const PB = { root: 0, torso: 1, chest: 2, neck: 3, head: 4, shL: 5, elL: 6, shR: 7, elR: 8, hipL: 9, knL: 10, ftL: 11, hipR: 12, knR: 13, ftR: 14 };

/** A little at a time (see bodies.js). scale > 1 = coarser clay, for hardware that would rather not. */
export function* buildSteps(scale = 1) {
  const C = sculpt(), sI = [], sW = [], info = [], mats = [], maw = [], rose = [], d = new Float32Array(BONES), mw = new Float32Array(MATS);
  const box = (pts, m, c) => { const lo = [9, 9, 9], hi = [-9, -9, -9]; for (const p of pts) for (let i = 0; i < 3; i++) { lo[i] = Math.min(lo[i], p[i] - m); hi[i] = Math.max(hi[i], p[i] + m); } return { lo, hi, c: c * Math.min(scale, 1.4) }; };                    // however coarse the rest, a finger stays a finger
  const handBox = (A, c) => box([...A.frame.fingers.flat(), ...A.frame.claws, A.p[2]], .024 * A.hand.s, c), footBox = L => box([...L.frame.toes.flat(), ...L.frame.claws, L.p[3], L.frame.P(0, 0, -.06), L.frame.P(.03, 0, -.05), L.frame.P(-.06, .1, -.05)], .045, .0088);
  const vols = [
    { lo: [-.16, 1.98, -.11], hi: [.11, 2.4, .22], c: .0062 * scale },
    handBox(ARMS[3], .0066), handBox(ARMS[2], .0068), handBox(ARMS[1], .0082), handBox(ARMS[0], .0096), footBox(LEGS[0]), footBox(LEGS[1]),
    { lo: [-.25, 1.36, .03], hi: [.24, 1.93, .22], c: .0082 * scale }, { lo: [-.27, .93, -.23], hi: [.25, 1.34, .14], c: .0098 * scale },
    { lo: [-.72, 1.5, -.4], hi: [.32, 2.4, .22], c: .0104 * scale }, { lo: [-.42, 1.2, -.24], hi: [.48, 1.56, .26], c: .0108 * scale },
    { lo: [-.34, .02, -.36], hi: [.36, 1.06, .28], c: .0118 * scale },
    { lo: [-.76, .82, -.42], hi: [.7, 2.4, .26], c: .0126 * scale }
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
    info.push(thick, mw[BOIL] / t, ao, inside); mats.push(mw[PALE] / t, mw[BONE] / t, mw[RAW] / t); rose.push(mw[ROSE] / t);
    maw.push(z > 0 && TRUNK.has(main) ? Math.exp(-(((x + .015) / .15) ** 2) - (((y - 1.43) / .19) ** 2)) * clamp(z / .06, 0, 1) : 0);
  });
  // Teeth: ordinary, human, all present
  const tooth = (bone, p, q, r, bend) => strand(out, [p, mid3(p, q, .55, bend), q], [r * .9, r, r * .42], () => { sI.push(bone, 0, 0, 0); sW.push(1, 0, 0, 0); info.push(.4, 0, .95, 0); mats.push(0, 1, 0); maw.push(0); rose.push(0); }, 5);
  const mid3 = (p, q, t, b) => [lerp(p[0], q[0], t), lerp(p[1], q[1], t), lerp(p[2], q[2], t) + b], HS = 1.3, H = (x, y, z) => [-.026 + x * HS, 2.185 + y * HS, .052 + z * HS];
  for (let i = 0; i < 12; i++) { const u = (i - 5.5) / 5.5, x = u * .0305, z = .0905 - u * u * .031, l = .0135 + (i * 37 % 5) * .0008 - Math.abs(u) * .003, r = .0034 * HS; tooth(B.head, H(x, -.054, z - .003), H(x * .97, -.054 - l, z - .001 + (i % 3) * .0006), r, .003); if (i !== 3) tooth(B.jaw, H(x * .92, -.1115, z - .0105), H(x * .9 + (i % 2) * .0006, -.1115 + l * .92, z - .0095), r * .92, .003); }
  // Strings of cheek, from the bone above to the jaw below: they stretch with the scream
  for (const q of [-1, 1]) for (const [a, z, a2, z2, w] of [[.0435, .073, .0375, .0635, .0036], [.0495, .066, .0455, .054, .0024], [.0545, .0585, .0495, .046, .0046], [.059, .047, .053, .036, .0022], [.0625, .035, .0555, .024, .0042]]) {
    const n = 6, P = [], T = []; for (let i = 0; i <= n; i++) { const t = i / n; P.push(H(q * (lerp(a, a2, t) - Math.sin(t * 3.14) * .0035), lerp(-.019, -.098 - z2 * .28, t), lerp(z, z2, t))); T.push(t); }
    strand(out, P, T.map(t => w * HS * (.5 + 1.3 * (2 * t - 1) ** 2)), i => { sI.push(B.head, B.jaw, 0, 0); sW.push(1 - T[i], T[i], 0, 0); info.push(.15, 0, .8, 0); mats.push(.1, 0, .9); maw.push(0); rose.push(0); }, 6);
  }
  // Membrane: what grew between its left arm and its ribs, gone to yellow string. And the cords its belly hangs by.
  // Each end belongs to a different bone, so they stretch and slacken with whatever they are strung from.
  const cord = (p, a, q, c, r, sag, mt, th = .3) => { const n = 7, P = [], T = []; for (let i = 0; i <= n; i++) { const t = i / n, u = Math.sin(t * 3.14); P.push([lerp(p[0], q[0], t), lerp(p[1], q[1], t) - u * sag, lerp(p[2], q[2], t) + u * sag * .2]); T.push(t); }
    strand(out, P, T.map(t => r * (.62 + 1.9 * Math.abs(2 * t - 1) ** 3.2)), i => { const t = T[i], e = t * t * (3 - 2 * t); sI.push(a, c, 0, 0); sW.push(1 - e, e, 0, 0); info.push(th, 0, .9, 0); mats.push(...mt); maw.push(0); rose.push(0); }, 5); return P; };
  { const [S0, E0, W0] = ARMS[1].p, on = (a, b, t, x = -.03, z = 0) => [lerp(a[0], b[0], t) + x, lerp(a[1], b[1], t), lerp(a[2], b[2], t) + z], Y = [0, .85, 0], fan = (rib, arm, bone, r, sag) => cord(rib, B.chest, arm, bone, r, sag, Y);
    const m1 = fan([.186, 1.665, -.02], on(E0, W0, .16, -.036), B.topEl, .0046, .03), m2 = fan([.184, 1.6, .02], on(E0, W0, .42, -.032), B.topEl, .0052, .045), m3 = fan([.18, 1.545, -.01], on(E0, W0, .66, -.024), B.topEl, .0042, .06); fan([.19, 1.72, -.05], on(S0, E0, .86, -.036), B.topSh, .0044, .02); fan([.188, 1.7, .0], on(S0, E0, .6, -.036), B.topSh, .0036, .012); fan([.182, 1.58, -.05], on(E0, W0, .02, -.044, -.01), B.topEl, .0038, .03);
    const half = (P, Q, i, k, r) => { const e = t => t * t * (3 - 2 * t), a = e(i / 7), c = e(k / 7); strand(out, [P[i], mid3(P[i], Q[k], .5, .004), Q[k]], [r * 1.7, r, r * 1.7], j => { const w = lerp(a, c, j / 2); sI.push(B.chest, B.topEl, 0, 0); sW.push(1 - w, w, 0, 0); info.push(.25, 0, .9, 0); mats.push(...Y); maw.push(0); rose.push(0); }, 5); };
    half(m1, m2, 3, 4, .0032); half(m1, m2, 5, 5, .0028); half(m2, m3, 2, 3, .003); half(m2, m3, 4, 5, .0032); half(m2, m3, 5, 6, .0026); half(m1, m2, 2, 2, .0024);
    for (const [x, z, u, w, r, k] of [[-.078, .062, -.108, .07, .0062, 0], [-.052, .076, -.05, .098, .0046, 1], [-.02, .083, -.028, .104, .0056, 0], [.016, .084, .038, .104, .0042, 1], [.048, .078, .07, .092, .006, 0], [.082, .056, .12, .062, .005, 1], [-.062, .07, -.022, .1, .0034, 1], [.03, .08, .008, .1, .0036, 0]]) cord([x, 1.352, z], B.gut, [u, 1.53, w], B.chest, r, .004, k ? [0, .6, .3] : [0, 0, 1]); }
  const [pos, nor, I, W, inf, mt, mv, rs] = compact(out.idx, [[out.pos, 3], [out.nor, 3], [sI, 4], [sW, 4], [info, 4], [mats, 3], [maw, 1], [rose, 1]]);
  const g = new THREE.BufferGeometry(), F = (n, a, s) => g.setAttribute(n, new THREE.Float32BufferAttribute(a, s));
  F('position', pos, 3); F('normal', nor, 3); g.setAttribute('skinIndex', new THREE.Uint8BufferAttribute(I, 4)); F('skinWeight', W, 4); F('aInfo', inf, 4); F('aMat', mt, 3); F('aMaw', mv, 1); F('aRose', rs, 1);
  g.setIndex(new THREE.Uint32BufferAttribute(out.idx, 1)); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 1.1, 0), 3.4);
  return g;
}
