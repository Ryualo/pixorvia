// ═══════════════════════════════════════════════════════════════════════════════
// THE BODY
//
// Its skin is a model, not a formula: models/entity/*.glb, made from the owner's own
// sculpture (tools/entity/README.md says how). This is the skeleton inside it, measured off
// that sculpture joint by joint, and it is the only place those measurements are written down:
// the tools that weight the skin read them from here, and so does everything that moves it.
//
// Nothing about it matches. Its right side has swollen into one enormous shoulder, blistered and
// sprouting thorns; its left is hide pulled over bone. There are four arms: two that hang to the
// thigh, one stunted one from each side of the waist. The knees are where they should be, and
// then the leg goes back on itself to a hock and comes down on a foot that is mostly fingers.
//
// It faces +z, so its own right-hand side is -x. Units are the rig's: 2.356 of them tall (gloo.js: SIZE).
// ═══════════════════════════════════════════════════════════════════════════════

/* ═════════════════════════════ SKELETON (bind pose) ═════════════════════════════ */
export const JOINTS = [];                     // [name, parent index, x, y, z]
export const B = {};
const joint = (name, parent, p) => { B[name] = JOINTS.length; JOINTS.push([name, parent === null ? -1 : B[parent], ...p]); return p; };

export const HIP_Y = 1.335, TALL = 2.356;
joint('root', null, [0, 0, 0]); joint('pelvis', 'root', [-.005, HIP_Y, -.02]); joint('loin', 'pelvis', [-.005, 1.475, -.085]); joint('belly', 'loin', [-.005, 1.565, -.066]); joint('chest', 'belly', [-.005, 1.69, -.085]);
joint('neck', 'chest', [-.005, 2.0, -.04]); joint('nape', 'neck', [-.006, 2.08, .005]); joint('head', 'nape', [-.007, 2.165, .04]); joint('jaw', 'head', [-.008, 2.168, .088]);
// Shoulder blades: they slide round the ribs, so that an arm put straight up over its back is still joined on
joint('bigBl', 'chest', [-.09, 1.93, -.1]); joint('topBl', 'chest', [.08, 1.94, -.1]);
// Loose weight: things with bone in them that nevertheless swing
joint('mass', 'bigBl', [-.235, 1.94, -.02]); joint('horns', 'mass', [-.21, 2.04, -.06]); joint('flab', 'chest', [-.14, 1.76, .06]); joint('gut', 'belly', [-.005, 1.52, .03]);

/** The skull: its middle, its two blank eyes, its mouth. */
export const SKULL = { at: [-.008, 2.262, .075], eyes: [[-.042, 2.221, .162], [.024, 2.221, .162]], r: .0185, mouth: [-.008, 2.13, .17] };
/** The jaw was sculpted hanging open. This much of a turn shuts it. */
export const JAW_SHUT = -.17;

const V = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const norm = a => { const l = Math.hypot(...a) || 1; return a.map(v => v / l); }, cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

/**
 * Every limb, root to tip. `dir`: the way its fingers go from the wrist. `palm`: the way its palm faces.
 * `fingers`: thumb first, then from the thumb side out; knuckle, middle joint, last joint. `claws`: the very ends.
 */
export const ARMS = [
  { id: 'big', side: -1, on: 'bigBl', p: [[-.285, 1.89, -.03], [-.368, 1.625, -.08], [-.468, 1.305, .04]], hand: { s: 1.5, dir: [-.24, -1, .1], palm: [.94, -.2, -.12] },
    fingers: [[[-.428, 1.228, .076], [-.405, 1.195, .085], [-.397, 1.16, .083]], [[-.503, 1.186, .092], [-.512, 1.118, .1], [-.485, 1.078, .106]], [[-.511, 1.182, .063], [-.517, 1.1, .073], [-.495, 1.045, .073]], [[-.51, 1.18, .035], [-.505, 1.1, .03], [-.48, 1.066, .024]], [[-.5, 1.18, .008], [-.497, 1.135, .0], [-.47, 1.112, -.003]]],
    claws: [[-.386, 1.126, .078], [-.44, 1.055, .103], [-.438, 1.016, .073], [-.42, 1.06, .02], [-.425, 1.1, -.004]] },
  { id: 'top', side: 1, on: 'topBl', p: [[.222, 1.925, -.02], [.356, 1.635, -.062], [.468, 1.325, .058]], hand: { s: 1.4, dir: [.2, -1, .16], palm: [-.94, -.18, -.12] },
    fingers: [[[.432, 1.262, .1], [.41, 1.23, .111], [.4, 1.2, .112]], [[.503, 1.236, .115], [.501, 1.17, .13], [.487, 1.13, .133]], [[.512, 1.236, .086], [.518, 1.16, .088], [.495, 1.106, .088]], [[.512, 1.232, .055], [.507, 1.162, .045], [.475, 1.132, .037]], [[.504, 1.23, .028], [.492, 1.186, .014], [.465, 1.166, .01]]],
    claws: [[.389, 1.178, .111], [.462, 1.1, .134], [.43, 1.09, .084], [.42, 1.122, .035], [.425, 1.156, .009]] },
  { id: 'mid', side: 1, on: 'belly', p: [[.152, 1.535, .01], [.21, 1.438, .028], [.263, 1.36, .055]], hand: { s: .8, dir: [.12, -1, .22], palm: [-.92, -.1, .1] },
    fingers: [[[.248, 1.325, .096], [.241, 1.29, .118], [.239, 1.276, .127]], [[.28, 1.312, .108], [.294, 1.275, .115], [.29, 1.25, .121]], [[.288, 1.31, .07], [.296, 1.275, .058], [.286, 1.247, .066]], [[.287, 1.308, .045], [.294, 1.272, .034], [.283, 1.243, .046]], [[.283, 1.31, .032], [.29, 1.275, .024], [.28, 1.25, .034]]],
    claws: [[.238, 1.264, .131], [.273, 1.222, .124], [.246, 1.234, .094], [.246, 1.226, .056], [.262, 1.24, .044]] },
  { id: 'low', side: -1, on: 'belly', p: [[-.118, 1.547, .018], [-.19, 1.541, .046], [-.214, 1.576, .058]], hand: { s: .72, dir: [-.35, .8, .35], palm: [.55, -.1, .83] },
    fingers: [[[-.197, 1.574, .07], [-.187, 1.6, .092], [-.195, 1.609, .108]], [[-.228, 1.614, .064], [-.234, 1.629, .08], [-.231, 1.626, .1]], [[-.239, 1.606, .064], [-.248, 1.617, .078], [-.243, 1.612, .1]], [[-.242, 1.595, .062], [-.251, 1.603, .078], [-.245, 1.6, .095]], [[-.238, 1.574, .06], [-.245, 1.572, .075], [-.244, 1.572, .088]]],
    claws: [[-.214, 1.602, .117], [-.225, 1.617, .112], [-.236, 1.602, .115], [-.237, 1.594, .108], [-.24, 1.572, .1]] }
];
/** Hip, knee, hock, ankle. The knee goes forward, the hock goes back. Four toes, and a spur up the inside of the shank that never touches down. */
export const LEGS = [
  { id: 'legR', side: -1, on: 'pelvis', p: [[-.148, HIP_Y, -.015], [-.192, .945, .1], [-.176, .545, -.075], [-.236, .13, -.012]], turn: .34, heel: [-.232, .045, -.062], spur: [[-.172, .24, -.035], [-.152, .1, -.024]],
    toes: [[[-.216, .058, .085], [-.23, .045, .165], [-.243, .038, .2]], [[-.25, .058, .08], [-.285, .045, .155], [-.303, .03, .195]], [[-.285, .058, .065], [-.335, .045, .135], [-.36, .035, .17]], [[-.308, .056, .03], [-.355, .045, .085], [-.375, .032, .11]]],
    claws: [[-.248, .018, .248], [-.315, .008, .222], [-.378, .022, .186], [-.386, .016, .12]] },
  { id: 'legL', side: 1, on: 'pelvis', p: [[.137, HIP_Y, -.022], [.156, .94, .095], [.144, .545, -.07], [.2, .13, -.002]], turn: .3, heel: [.192, .045, -.055], spur: [[.14, .24, -.026], [.122, .1, -.012]],
    toes: [[[.18, .058, .09], [.18, .045, .17], [.18, .036, .205]], [[.212, .058, .088], [.242, .044, .17], [.255, .032, .205]], [[.248, .058, .07], [.293, .046, .14], [.311, .034, .18]], [[.27, .056, .035], [.318, .046, .09], [.334, .034, .124]]],
    claws: [[.178, .008, .24], [.262, .012, .242], [.323, .016, .205], [.347, .02, .14]] }
];
/** The way a hand is set at rest: fingers follow D, the palm faces N, X is across it. P() is a point in its own measurements. */
function handFrame(a) {
  const D = norm(a.hand.dir), N = norm(V(a.hand.palm, D, -dot(a.hand.palm, D))), X = cross(D, N).map(v => v * a.side), s = a.hand.s;
  return { fingers: a.fingers, claws: a.claws, D, N, X, P: (x, y, z) => V(V(V(a.p[2], X, x * s), D, y * s), N, z * s) };
}
function footFrame(l) {
  const c = Math.cos(l.turn), n = Math.sin(l.turn), F = [n * l.side, 0, c], X = [c * l.side, 0, -n], a = l.p[3];
  return { F, X, toes: l.toes, claws: l.claws, P: (x, y, z) => [a[0] + X[0] * x + F[0] * z, y, a[2] + X[2] * x + F[2] * z] };
}
for (const a of ARMS) {
  joint(a.id + 'Sh', a.on, a.p[0]); joint(a.id + 'El', a.id + 'Sh', a.p[1]); joint(a.id + 'Hd', a.id + 'El', a.p[2]); a.frame = handFrame(a);
  a.fingers.forEach((q, i) => { joint(a.id + 'F' + i, a.id + 'Hd', q[0]); joint(a.id + 'G' + i, a.id + 'F' + i, q[1]); });
}
for (const l of LEGS) {
  joint(l.id + 'Hip', l.on, l.p[0]); joint(l.id + 'Kn', l.id + 'Hip', l.p[1]); joint(l.id + 'Hk', l.id + 'Kn', l.p[2]); joint(l.id + 'Ft', l.id + 'Hk', l.p[3]); l.frame = footFrame(l);
  l.toes.forEach((q, i) => { joint(l.id + 'T' + i, l.id + 'Ft', q[0]); joint(l.id + 'U' + i, l.id + 'T' + i, q[1]); });
}

/* ═════════════════════════════ THE OTHER THING IT CAN BE ═════════════════════════════ */
/** The passenger's arms are modelled this far out from its sides, or its hands would be one piece with its coat. gloo.js lets them down again. */
export const AKIMBO = .19, held = (s, x, y) => { const c = Math.cos(AKIMBO), n = Math.sin(AKIMBO), a = x - .245, b = y - 1.8; return [s * (.245 + a * c - b * n), 1.8 + a * n + b * c]; };
/** The bones of a passenger (gloo.js). */
export const PB = { root: 0, torso: 1, chest: 2, neck: 3, head: 4, shL: 5, elL: 6, shR: 7, elR: 8, hipL: 9, knL: 10, ftL: 11, hipR: 12, knR: 13, ftR: 14 };
