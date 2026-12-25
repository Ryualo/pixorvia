// ═══════════════════════════════════════════════════════════════════════════════
// THE GLOO
//
// One continuous skin of glue, sculpted as a signed-distance field, meshed once at
// load with surface nets and skinned to a small skeleton. Because it is a single
// surface, joints stretch like taffy instead of separating, mouths string open, and
// the whole thing can sag into a puddle and pull itself back up. The people it has
// already met are still in there, pressing outwards.
//
//   GlooRig      the body (also used for the hallucinated double)
//   GlueStrands  ropes that stick to nearby walls, stretch and snap
//   GlueDrips    beads that fall off it and splat
// ═══════════════════════════════════════════════════════════════════════════════
import * as THREE from 'three';
import { SHARED, patchLit, lit, mulberry32 } from './ferry-materials.js';

const V = new THREE.Vector3(), V2 = new THREE.Vector3();
const lerp = (a, b, t) => a + (b - a) * t;
const clamp = (x, a, b) => x < a ? a : x > b ? b : x;

/* ═════════════════════════════ SKELETON (bind pose) ═════════════════════════════ */
const B = { root: 0, torso: 1, head: 2, jaw: 3, shL: 4, elL: 5, shR: 6, elR: 7, hipL: 8, knL: 9, hipR: 10, knR: 11, aL: 12, fL: 13, aR: 14, fR: 15 };
const TORSO_Y = 1.05, HIP_Y = 1.02;
export const RIG_BASE_Y = TORSO_Y;

/* ═════════════════════════════ THE SCULPT ═════════════════════════════ */
// add:  [kind 0 capsule, ax,ay,az, bx,by,bz, ra, rb, blend, bone]
//       [kind 1 ellipsoid, cx,cy,cz, rx,ry,rz, 0, 0, blend, bone]
function sculpt() {
  const add = [], cut = [], faces = [];
  const cap = (a, b, ra, rb, k, bone) => add.push([0, ...a, ...b, ra, rb, k, bone]);
  const ell = (c, r, k, bone) => add.push([1, ...c, ...r, 0, 0, k, bone]);
  const gouge = (c, r, k) => cut.push([1, ...c, ...r, 0, 0, k, 0]);
  const rng = mulberry32(1912);

  // Spine: starved waist, a hump of a back, neck slung forward
  cap([0, 1.0, 0], [0, 1.34, -.07], .135, .095, .08, B.torso);
  cap([0, 1.34, -.07], [0, 1.68, -.07], .1, .175, .08, B.torso);
  cap([0, 1.68, -.07], [0, 1.9, .03], .175, .125, .08, B.torso);
  cap([0, 1.9, .03], [0, 2.06, .2], .1, .058, .06, B.torso);
  cap([-.23, 1.89, .05], [.23, 1.89, .05], .075, .08, .07, B.torso);
  cap([.12, 1.86, -.12], [.2, 1.7, -.17], .08, .05, .06, B.torso);
  ell([0, 1.18, .07], [.14, .16, .12], .08, B.torso);
  for (let i = 0; i < 7; i++) { const y = 1.24 + i * .105; ell([0, y, -.17 - Math.sin(i / 6 * 3.14) * .075], [.022, .034, .035], .035, B.torso); }
  for (let i = 0; i < 5; i++) for (const s of [-1, 1]) { const y = 1.74 - i * .075, w = .165 - i * .014; cap([s * w, y, -.04], [s * .045, y - .05, .115 - i * .012], .017, .012, .02, B.torso); }

  // Slack: lobes and curtains that have started to run
  cap([.1, 1.36, .05], [.15, 1.02, .12], .055, .018, .06, B.torso);
  cap([-.13, 1.5, .02], [-.19, 1.16, .03], .05, .014, .06, B.torso);
  cap([.02, 1.12, .12], [.03, .74, .15], .05, .012, .06, B.root);
  cap([-.07, 1.0, .06], [-.08, .46, .1], .06, .014, .07, B.root);
  cap([.08, 1.0, -.07], [.09, .38, -.12], .07, .014, .07, B.root);
  cap([0, 1.02, 0], [0, .56, -.02], .15, .05, .1, B.root);

  // Head: a long skull that has slipped
  ell([0, 2.165, .28], [.098, .13, .125], .05, B.head);
  ell([0, 2.08, .315], [.07, .1, .085], .05, B.head);
  cap([-.052, 2.185, .383], [.052, 2.185, .383], .017, .017, .025, B.head);        // brow
  for (const s of [-1, 1]) { cap([s * .078, 2.125, .33], [s * .05, 2.075, .375], .018, .012, .025, B.head); gouge([s * .044, 2.142, .404], [.03, .034, .045], .018); }
  cap([0, 2.14, .405], [0, 2.096, .412], .009, .013, .014, B.head);
  gouge([0, 2.086, .425], [.013, .012, .02], .008);
  cap([-.04, 2.052, .372], [.04, 2.052, .372], .016, .016, .02, B.head);            // upper lip
  gouge([0, 2.0, .385], [.046, .045, .075], .014);
  for (const s of [-1, 1]) cap([s * .068, 2.07, .285], [s * .036, 1.955, .372], .024, .019, .02, B.jaw);
  cap([-.036, 1.952, .372], [.036, 1.952, .372], .021, .021, .025, B.jaw);
  cap([.01, 1.95, .38], [.018, 1.83, .385], .014, .004, .02, B.jaw);                // drool
  cap([.07, 2.22, .24], [.13, 1.93, .1], .026, .02, .04, B.head);                   // it is sagging off its own skull
  cap([-.06, 2.2, .2], [-.09, 1.95, .06], .03, .022, .04, B.head);

  // Passengers
  const face = (c, yaw, pitch, s) => {
    const e = new THREE.Euler(pitch, yaw, 0, 'YXZ'), P = (x, y, z) => V.set(x * s, y * s, z * s).applyEuler(e).add(V2.set(...c)).toArray();
    faces.push([...c, .115 * s]);
    ell(P(0, .01, -.01), [.066 * s, .09 * s, .06 * s], .035, B.torso);
    cap(P(-.034, .034, .046), P(.034, .034, .046), .011 * s, .011 * s, .014, B.torso);
    cap(P(0, .02, .055), P(0, -.014, .066), .007 * s, .01 * s, .01, B.torso);
    for (const q of [-1, 1]) { gouge(P(q * .026, .012, .058), [.017 * s, .013 * s, .02 * s], .008); cap(P(q * .046, -.006, .03), P(q * .03, -.045, .04), .012 * s, .009 * s, .016, B.torso); }
    gouge(P(0, -.047, .055), [.019 * s, .028 * s, .03 * s], .009);
    cap(P(-.02, -.083, .036), P(.02, -.083, .036), .013 * s, .013 * s, .02, B.torso);
  };
  face([.03, 1.64, .125], .12, .1, 1.08);
  face([-.095, 1.385, .075], -.55, .25, .92);
  face([.105, 1.24, .115], .5, -.1, .86);

  // Long arms, wrong proportions
  for (const s of [-1, 1]) {
    const [sh, el] = s < 0 ? [B.shL, B.elL] : [B.shR, B.elR];
    cap([s * .25, 1.9, .06], [s * .25, 1.24, .06], .064, .037, .06, sh);
    ell([s * .25, 1.23, .055], [.045, .05, .047], .035, el);
    cap([s * .25, 1.23, .06], [s * .25, .62, .06], .04, .024, .04, el);
    ell([s * .25, .565, .062], [.04, .062, .022], .03, el);
    cap([s * .265, 1.78, .04], [s * .29, 1.46, .02], .042, .011, .05, sh);
    cap([s * .245, 1.1, .04], [s * .24, .8, .0], .028, .007, .04, el);
    // Small arms that belonged to somebody
    const [a, f] = s < 0 ? [B.aL, B.fL] : [B.aR, B.fR];
    cap([s * .1, 1.52, .1], [s * .12, 1.3, .15], .032, .023, .035, a);
    cap([s * .12, 1.3, .15], [s * .1, 1.09, .17], .023, .015, .02, f);
    // Legs that end in floor
    const [h, k] = s < 0 ? [B.hipL, B.knL] : [B.hipR, B.knR];
    cap([s * .12, 1.02, 0], [s * .13, .52, .01], .088, .05, .08, h);
    cap([s * .13, .52, .01], [s * .13, .08, 0], .053, .062, .05, k);
    ell([s * .13, .045, .04], [.1, .05, .155], .06, k);
    cap([s * .16, .75, .03], [s * .2, .36, .02], .04, .01, .05, h);
  }
  // String between lips; weights blend head→jaw so it stretches when the mouth opens
  const strings = [];
  for (let i = 0; i < 7; i++) { const x = -.036 + i * .012; strings.push([x, 2.048, .378 - Math.abs(x) * .3, x * .9 + (rng() - .5) * .008, 1.962, .376 - Math.abs(x) * .3, .0022 + rng() * .003]); }
  return { add, cut, faces, strings };
}

function primDist(p, x, y, z) {
  if (p[0] === 0) {
    const ax = p[1], ay = p[2], az = p[3], bx = p[4] - ax, by = p[5] - ay, bz = p[6] - az, px = x - ax, py = y - ay, pz = z - az;
    const t = clamp((px * bx + py * by + pz * bz) / (bx * bx + by * by + bz * bz), 0, 1);
    return Math.hypot(px - bx * t, py - by * t, pz - bz * t) - (p[7] + (p[8] - p[7]) * t);
  }
  const dx = x - p[1], dy = y - p[2], dz = z - p[3], rx = p[4], ry = p[5], rz = p[6];
  const k0 = Math.hypot(dx / rx, dy / ry, dz / rz), k1 = Math.hypot(dx / (rx * rx), dy / (ry * ry), dz / (rz * rz));
  return k1 < 1e-6 ? -Math.min(rx, ry, rz) : k0 * (k0 - 1) / k1;
}
function field(adds, cuts, x, y, z) {
  let d = 9;
  for (let i = 0; i < adds.length; i++) { const q = primDist(adds[i], x, y, z), k = adds[i][9], h = Math.max(k - Math.abs(d - q), 0) / k; d = Math.min(d, q) - h * h * k * .25; }
  for (let i = 0; i < cuts.length; i++) { const q = -primDist(cuts[i], x, y, z), k = cuts[i][9], h = Math.max(k - Math.abs(d - q), 0) / k; d = Math.max(d, q) + h * h * k * .25; }
  return d;
}

let CACHE = null;
function buildGeometry() {
  if (CACHE) return CACHE;
  const { add, cut, faces, strings } = sculpt();
  const pos = [], nor = [], idx = [], sI = [], sW = [], thick = [], mask = [];
  const boneOf = (x, y, z, out) => {
    const d = new Array(16).fill(9);
    for (const p of add) { const q = primDist(p, x, y, z); if (q < d[p[10]]) d[p[10]] = q; }
    let m = 9; for (const q of d) if (q < m) m = q;
    const w = d.map((q, i) => [Math.exp(-(q - m) / .028), i]).sort((a, b) => b[0] - a[0]).slice(0, 4);
    const s = w.reduce((a, b) => a + b[0], 0);
    for (const [q, i] of w) { out[0].push(i); out[1].push(q / s); }
  };
  // Finer volumes where there is something to recognise
  const vols = [
    { lo: [-.17, 1.8, .08], hi: [.17, 2.33, .47], c: .0085 },
    { lo: [-.23, 1.13, .02], hi: [.23, 1.78, .25], c: .0098 },
    { lo: [-.42, -.03, -.31], hi: [.42, 2.24, .32], c: .0185 }
  ];
  const inFiner = (x, y, z, vi) => { for (let k = 0; k < vi; k++) { const v = vols[k], m = v.c * 2.2; if (x > v.lo[0] + m && x < v.hi[0] - m && y > v.lo[1] + m && y < v.hi[1] - m && z > v.lo[2] + m && z < v.hi[2] - m) return true; } return false; };

  vols.forEach((vol, vi) => {
    const c = vol.c, nx = Math.ceil((vol.hi[0] - vol.lo[0]) / c) + 1, ny = Math.ceil((vol.hi[1] - vol.lo[1]) / c) + 1, nz = Math.ceil((vol.hi[2] - vol.lo[2]) / c) + 1;
    const D = new Float32Array(nx * ny * nz).fill(1), BL = 6, diag = BL * c * .87, lists = new Map();
    const at = (i, j, k) => (i * ny + j) * nz + k;
    for (let bi = 0; bi < nx; bi += BL) for (let bj = 0; bj < ny; bj += BL) for (let bk = 0; bk < nz; bk += BL) {
      const mx = vol.lo[0] + (bi + BL / 2) * c, my = vol.lo[1] + (bj + BL / 2) * c, mz = vol.lo[2] + (bk + BL / 2) * c;
      const m = field(add, cut, mx, my, mz), far = Math.abs(m) > diag * 1.6 + .05;
      let A = null, C = null;
      if (!far) {
        A = add.filter(p => primDist(p, mx, my, mz) < Math.max(0, m) + diag * 2.2 + p[9] + .02);
        C = cut.filter(p => primDist(p, mx, my, mz) < diag * 2 + .06);
        lists.set(bi / BL + '_' + bj / BL + '_' + bk / BL, [A, C]);
      }
      for (let i = bi; i < Math.min(nx, bi + BL); i++) for (let j = bj; j < Math.min(ny, bj + BL); j++) for (let k = bk; k < Math.min(nz, bk + BL); k++)
        D[at(i, j, k)] = far ? m : field(A, C, vol.lo[0] + i * c, vol.lo[1] + j * c, vol.lo[2] + k * c);
    }
    // Surface nets: one vertex per crossing cell, one quad per crossing edge
    const vert = new Int32Array(nx * ny * nz).fill(-1);
    for (let i = 0; i < nx - 1; i++) for (let j = 0; j < ny - 1; j++) for (let k = 0; k < nz - 1; k++) {
      let sx = 0, sy = 0, sz = 0, n = 0, inside = 0;
      const v = []; for (let q = 0; q < 8; q++) { const d = D[at(i + (q & 1), j + (q >> 1 & 1), k + (q >> 2))]; v.push(d); if (d < 0) inside++; }
      if (!inside || inside === 8) continue;
      for (let a = 0; a < 8; a++) for (const bit of [1, 2, 4]) {
        if (a & bit) continue; const b = a | bit; if ((v[a] < 0) === (v[b] < 0)) continue;
        const t = v[a] / (v[a] - v[b]); sx += (a & 1) + (bit === 1 ? t : 0); sy += (a >> 1 & 1) + (bit === 2 ? t : 0); sz += (a >> 2) + (bit === 4 ? t : 0); n++;
      }
      const x = vol.lo[0] + (i + sx / n) * c, y = vol.lo[1] + (j + sy / n) * c, z = vol.lo[2] + (k + sz / n) * c;
      const L = lists.get(((i / BL) | 0) + '_' + ((j / BL) | 0) + '_' + ((k / BL) | 0)) || [add, cut], e = .004;
      let gx = field(...L, x + e, y, z) - field(...L, x - e, y, z), gy = field(...L, x, y + e, z) - field(...L, x, y - e, z), gz = field(...L, x, y, z + e) - field(...L, x, y, z - e);
      const l = Math.hypot(gx, gy, gz) || 1; gx /= l; gy /= l; gz /= l;
      vert[at(i, j, k)] = pos.length / 3; pos.push(x, y, z); nor.push(gx, gy, gz); boneOf(x, y, z, [sI, sW]);
      thick.push(clamp(-field(add, cut, x - gx * .07, y - gy * .07, z - gz * .07) / .055, 0, 1));
      let f = 0; for (const q of faces) f = Math.max(f, 1 - Math.hypot(x - q[0], y - q[1], z - q[2]) / q[3]);
      if (y > 1.93 && z > .3) f = Math.max(f, clamp((z - .3) / .06, 0, 1) * .8);
      mask.push(clamp(f * 1.7, 0, 1));
    }
    const quad = (a, b, c1, d, flip) => { if (a < 0 || b < 0 || c1 < 0 || d < 0) return; flip ? idx.push(a, c1, b, a, d, c1) : idx.push(a, b, c1, a, c1, d); };
    for (let i = 1; i < nx - 1; i++) for (let j = 1; j < ny - 1; j++) for (let k = 1; k < nz - 1; k++) {
      if (inFiner(vol.lo[0] + i * c, vol.lo[1] + j * c, vol.lo[2] + k * c, vi)) continue;
      const d0 = D[at(i, j, k)] < 0;
      if (d0 !== D[at(i + 1, j, k)] < 0) quad(vert[at(i, j - 1, k - 1)], vert[at(i, j, k - 1)], vert[at(i, j, k)], vert[at(i, j - 1, k)], !d0);
      if (d0 !== D[at(i, j + 1, k)] < 0) quad(vert[at(i - 1, j, k - 1)], vert[at(i - 1, j, k)], vert[at(i, j, k)], vert[at(i, j, k - 1)], !d0);
      if (d0 !== D[at(i, j, k + 1)] < 0) quad(vert[at(i - 1, j - 1, k)], vert[at(i, j - 1, k)], vert[at(i, j, k)], vert[at(i - 1, j, k)], !d0);
    }
  });

  // Tapered tubes for everything too thin to sculpt: fingers and mouth string
  const tube = (pts, radii, weights, th) => {
    const S = 6, base = pos.length / 3;
    pts.forEach((p, i) => {
      const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)];
      const t = V.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize().clone(), u = V2.set(Math.abs(t.x) > .8 ? 0 : 1, 0, Math.abs(t.x) > .8 ? 1 : 0).cross(t).normalize().clone(), w = t.clone().cross(u);
      for (let s = 0; s < S; s++) { const q = s / S * 6.2832, nx = u.x * Math.cos(q) + w.x * Math.sin(q), ny = u.y * Math.cos(q) + w.y * Math.sin(q), nz = u.z * Math.cos(q) + w.z * Math.sin(q);
        pos.push(p[0] + nx * radii[i], p[1] + ny * radii[i], p[2] + nz * radii[i]); nor.push(nx, ny, nz); sI.push(weights[i][0], weights[i][1], 0, 0); sW.push(weights[i][2], 1 - weights[i][2], 0, 0); thick.push(th); mask.push(0); }
    });
    for (let i = 0; i < pts.length - 1; i++) for (let s = 0; s < S; s++) { const a = base + i * S + s, b = base + i * S + (s + 1) % S; idx.push(a, b, a + S, b, b + S, a + S); }
  };
  for (const s of [-1, 1]) {
    const el = s < 0 ? B.elL : B.elR, w = [el, el, 1];
    for (let f = 0; f < 5; f++) {
      const thumb = f === 4, q = f - 1.5, x = s * .25 + (thumb ? -s * .035 : q * .021), L = thumb ? .16 : [.27, .33, .31, .23][f], y = thumb ? .6 : .52, k = thumb ? -s * .3 : q * .16;
      tube([[x, y, .062], [x + k * L * .35, y - L * .3, .085], [x + k * L * .75, y - L * .62, .085], [x + k * L, y - L, .04]], [.0135, .0125, .009, .0025], [w, w, w, w], .25);
    }
    const f2 = s < 0 ? B.fL : B.fR, w2 = [f2, f2, 1];
    for (let f = 0; f < 4; f++) { const x = s * .1 + (f - 1.5) * .011; tube([[x, 1.09, .172], [x + (f - 1.5) * .006, 1.05, .185], [x + (f - 1.5) * .011, 1.0, .18]], [.007, .0065, .004], [w2, w2, w2], .3); }
  }
  for (const s of strings) { const P = [], Rr = [], W = []; for (let i = 0; i <= 5; i++) { const t = i / 5, mid = Math.sin(t * Math.PI); P.push([lerp(s[0], s[3], t), lerp(s[1], s[4], t), lerp(s[2], s[5], t)]); Rr.push(s[6] * (1.7 - mid * 1.05)); W.push([B.head, B.jaw, 1 - t]); } tube(P, Rr, W, 0); }

  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(sI, 4)); g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sW, 4));
  g.setAttribute('aThick', new THREE.Float32BufferAttribute(thick, 1)); g.setAttribute('aFace', new THREE.Float32BufferAttribute(mask, 1));
  g.setIndex(new THREE.Uint32BufferAttribute(idx, 1)); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 1.1, 0), 3);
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
}`;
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
      sh.vertexShader = 'attribute float aThick, aFace;\nvarying float vThick, vFace; varying vec3 vBind;\nuniform float uTime, uWarp, uShudder, uMelt;\n' + GOO_GLSL + sh.vertexShader
        .replace('#include <begin_vertex>', `
          vec3 transformed = position; vThick = aThick; vFace = aFace; vBind = position;
          float soft = 1. - aFace*.8;
          transformed += normal * (gooH(position, uTime) - .02) * soft * (.75 + uWarp*.35) * mix(.4, 1., aThick);
          // They push. It lets them, a little, and then it doesn't.
          float who = floor(position.y*4.); transformed += normal * aFace * .02 * max(0., sin(uTime*(.7+uWarp*.4) + who*2.1)) * step(position.y, 1.9);
          transformed += vec3(sin(uTime*47.+position.y*29.), sin(uTime*53.+position.x*31.)*.5, cos(uTime*43.+position.y*23.)) * .017 * uShudder;`)
        .replace('#include <project_vertex>', MELT_GLSL + '\nvNormal = normalize(mix(vNormal, normalMatrix*normalize(vec3(cos(an)*ringR*.35, 1., sin(an)*ringR*.35)), gm));\n#include <project_vertex>');
    },
    extraFragment: sh => {
      sh.fragmentShader = 'varying float vThick, vFace; varying vec3 vBind;\nuniform float uWarp, uMelt, uHuman;\n' + GOO_GLSL + sh.fragmentShader
        .replace('#include <color_fragment>', `
          #include <color_fragment>
          float gh = gooH(vBind, uTime);
          float thin = clamp(1.-vThick, 0., 1.);
          float clot = vn3(vBind*31.);
          vec3 deep = mix(vec3(.010,.0075,.005), vec3(.034,.02,.010), clot);
          vec3 amber = mix(vec3(.085,.036,.011), vec3(.17,.085,.028), clot);
          float wax = vFace * smoothstep(.2,.75, vFace + clot*.25);
          vec3 skin = mix(vec3(.30,.27,.205), vec3(.42,.36,.27), clot) * (1. - .5*smoothstep(.55,.8, vn3(vBind*70.)));
          skin = mix(skin, vec3(.2,.075,.055), smoothstep(.62,.72, vn3(vBind*vec3(46.,18.,46.)+4.))*.55);
          diffuseColor.rgb = mix(mix(deep, amber, thin*thin*.85), skin, wax*.62*(1.-uMelt));
          // Wearing somebody: coat, trousers, the back of a head
          vec3 worn = vBind.y > 1.98 ? vec3(.028,.021,.016) : vBind.y > .98 ? vec3(.062,.056,.05) : vec3(.028,.03,.036);
          worn *= .75 + .5*vn3(vBind*vec3(60.,9.,60.)); diffuseColor.rgb = mix(diffuseColor.rgb, worn, uHuman);`)
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(roughness + .16*vn3(vBind*18.), .96, uHuman);')
        .replace('#include <normal_fragment_maps>', `
          #include <normal_fragment_maps>
          { vec3 sp = -vViewPosition, sx = dFdx(sp), sy = dFdy(sp); float hh = gh*.9 + vn3(vBind*85.+vec3(0.,uTime*.5,0.))*.0022;
            vec2 dH = vec2(dFdx(hh), dFdy(hh)) * mix(1., .35, vFace); vec3 r1 = cross(sy, normal), r2 = cross(normal, sx); float det = dot(sx, r1);
            det *= faceDirection; vec3 gr = sign(det)*(dH.x*r1 + dH.y*r2); normal = normalize(abs(det)*normal - gr); }`)
        .replace('#include <clearcoat_normal_fragment_maps>', 'clearcoatNormal = normal;')
        .replace('#include <lights_fragment_end>', `
          #include <lights_fragment_end>
          { // light that gets into the thin parts comes back out the colour of old varnish
            vec3 lightIn = reflectedLight.directDiffuse / max(diffuseColor.rgb, vec3(.01));
            float rim = pow(1.-clamp(dot(normal, normalize(vViewPosition)),0.,1.), 2.5);
            reflectedLight.directDiffuse += lightIn*vec3(.045,.016,.004)*(thin*.9 + rim*.35)*(1.-uHuman);
            reflectedLight.directSpecular *= mix(.42, .1, uHuman); reflectedLight.indirectSpecular *= 1.-uHuman*.9; clearcoatSpecularDirect *= mix(.4, 0., uHuman); clearcoatSpecularIndirect *= 1.-uHuman;
            vec3 wr = inverseTransformDirection(reflect(-normalize(vViewPosition), normal), viewMatrix);
            vec2 env = shipLight(vWP + wr*1.9, vec3(0.)); reflectedLight.indirectSpecular += (uWarm*env.r*.13 + uRed*env.g*.3)*(.12+rim)*(1.-uHuman); }`);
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
export class GlooRig {
  constructor(U) {
    this.U = U || { uWarp: { value: 1 }, uShudder: { value: 0 }, uMelt: { value: 0 }, uHuman: { value: 0 } };
    const G = (p, x, y, z, name) => { const g = new THREE.Group(); g.position.set(x, y, z); g.name = name; p?.add(g); return g; };
    const root = this.root = G(null, 0, 0, 0, 'Root');
    this.torsoPivot = G(root, 0, TORSO_Y, 0, 'Torso');
    this.headBone = G(this.torsoPivot, 0, 2.05 - TORSO_Y, .22, 'Head');
    this.jaw = G(this.headBone, 0, .02, .05, 'Jaw');
    this.arms = []; this.legs = []; this.small = [];
    const bones = [root, this.torsoPivot, this.headBone, this.jaw];
    for (const sx of [-1, 1]) { const shoulder = G(this.torsoPivot, sx * .25, 1.9 - TORSO_Y, .06, 'Shoulder' + sx), elbow = G(shoulder, 0, -.67, 0, 'Elbow' + sx); this.arms.push({ shoulder, elbow, sx }); bones.push(shoulder, elbow); }
    for (const sx of [-1, 1]) { const hip = G(root, sx * .125, HIP_Y, 0, 'Hip' + sx), knee = G(hip, 0, -.5, .01, 'Knee' + sx); this.legs.push({ hip, knee, sx, lastStepSign: 0 }); bones.push(hip, knee); }
    for (const sx of [-1, 1]) { const a = G(this.torsoPivot, sx * .1, 1.52 - TORSO_Y, .1, 'Small' + sx), f = G(a, sx * .02, -.22, .05, 'SmallF' + sx); this.small.push({ a, f, sx, t: 0, x: 0, z: 0 }); bones.push(a, f); }

    this.mat = glooMaterial(this.U);
    this.mesh = new THREE.SkinnedMesh(buildGeometry(), this.mat);
    this.mesh.customDepthMaterial = this.mat.userData.depth;
    this.mesh.castShadow = this.mesh.receiveShadow = true; this.mesh.frustumCulled = false;
    root.add(this.mesh); root.updateMatrixWorld(true);
    this.skeleton = new THREE.Skeleton(bones); this.mesh.bind(this.skeleton);

    // Teeth: ordinary, human, slightly too many
    const tm = lit({ color: 0x9d8d6a, roughness: .28 }), tg = new THREE.BoxGeometry(.0088, .017, .006, 1, 1, 1);
    this.teeth = [];
    const row = (parent, y, z0, up) => { for (let i = 0; i < 9; i++) { const a = (i - 4) / 4, t = new THREE.Mesh(tg, tm); t.position.set(a * .036, y + (i % 3) * .0015 * up, z0 - a * a * .022); t.rotation.set(0, -a * .5, (i * 37 % 7 - 3) * .035); t.scale.y = 1 + (i * 53 % 5) * .13; parent.add(t); this.teeth.push(t); } };
    row(this.headBone, -.012, .157, 1); row(this.jaw, -.108, .108, -1);

    // Eyes: two where they should be. The rest open when they feel like it.
    const eg = new THREE.SphereGeometry(1, 18, 14);
    this.ballMat = lit({ map: eyeTexture(), roughness: .06, emissive: 0x8d8468, emissiveIntensity: .0, emissiveMap: eyeTexture() }, { mirror: 2, key: 'eye' });
    this.balls = [];
    const ball = (bone, x, y, z, r, fixed) => { const e = new THREE.Mesh(eg, this.ballMat), o = bone.getWorldPosition(new THREE.Vector3()); e.position.set(x - o.x, y - o.y, z - o.z); e.scale.setScalar(fixed ? r : 1e-4); bone.add(e); this.balls.push({ e, r, fixed, open: fixed ? 1 : 0, want: fixed ? 1 : 0, t: 1 + this.balls.length * .7, lx: 0, ly: 0 }); };
    ball(this.headBone, -.044, 2.142, .378, .026, true); ball(this.headBone, .044, 2.136, .376, .029, true);
    ball(this.torsoPivot, .152, 1.83, .1, .023); ball(this.torsoPivot, -.13, 1.76, .1, .017); ball(this.torsoPivot, .115, 1.47, .078, .02); ball(this.torsoPivot, -.05, 1.24, .185, .015);
    ball(this.torsoPivot, .02, 1.13, .18, .024); ball(this.torsoPivot, -.18, 1.89, .1, .013); ball(this.arms[0].shoulder, -.255, 1.62, .098, .016); ball(this.arms[1].elbow, .25, 1.13, .092, .014);

    // Faint retro-reflection for when all you can see of it is that
    this.eyeMat = new THREE.SpriteMaterial({ map: glintTexture(), transparent: true, opacity: 0, depthWrite: false, fog: false, blending: THREE.AdditiveBlending });
    this.eyes = [-1, 1].map(s => { const e = new THREE.Sprite(this.eyeMat); e.position.set(s * .044, .09, .195); this.headBone.add(e); return e; });
    this.root.skeleton = { getBoneByName: () => this.headBone };
    this.stride = 0; this.form = { melt: 0, ceil: 0, crawl: 0, human: 0 };
    this.dirt = 0;
  }

  set visible(v) { this.root.visible = v; }
  headWorld(out) { return this.headBone.localToWorld(out.set(0, .08, .1)); }

  /** Back to a neutral standing body (used before anything else takes over the joints). */
  neutral() {
    Object.assign(this.form, { melt: 0, ceil: 0, crawl: 0, human: 0 }); this.U.uMelt.value = this.U.uHuman.value = 0; for (const t of this.teeth) t.visible = true;
    this.root.position.set(0, 0, 0); this.root.rotation.set(0, 0, 0); this.root.scale.setScalar(1);
    this.torsoPivot.position.y = TORSO_Y;
    for (const l of this.legs) { l.hip.position.y = HIP_Y; l.hip.rotation.set(0, 0, l.sx * .04); l.knee.rotation.set(.15, 0, 0); }
    for (const a of this.arms) { a.shoulder.rotation.set(0, 0, 0); a.elbow.rotation.set(-.2, 0, 0); }
  }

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

  /**
   * s: { t, speed, reach, lit, agony, chasing, jaw, headYaw, headRoll, twitch, H }
   * The four "form" values blend between bodies: standing, crawling, ceiling, human, puddle.
   */
  pose(dt, s) {
    const f = this.form, k = q => Math.min(1, dt * q), c = f.crawl, hu = f.human * (1 - c), up = 1 - c;
    const mv = clamp(s.speed / 3.1, 0, 2.2), st = this.stride;
    this.U.uMelt.value = f.melt; this.U.uHuman.value = hu;
    for (const t of this.teeth) t.visible = f.melt < .1;
    this.root.rotation.z = Math.PI * f.ceil; this.root.position.y = s.H * f.ceil;
    this.root.scale.setScalar(lerp(1, .78, hu));

    const drop = mv > .05 ? Math.abs(Math.sin(st)) * .055 * mv : 0, breathe = Math.sin(s.t * 1.35) * .012;
    const T = this.torsoPivot, H = this.headBone;
    T.position.y = lerp(TORSO_Y - drop + breathe, .64 + Math.sin(st * 2) * .03, c);
    const lean = s.agony ? .5 : s.chasing ? .3 : .08;
    T.rotation.x += (lerp(lerp(lean, -.12, hu), 1.3, c) - T.rotation.x) * k(7);
    T.rotation.z += ((s.agony ? (Math.random() - .5) * .5 : Math.sin(st) * .07 * Math.min(1, mv) + s.sway * up * (1 - hu)) - T.rotation.z) * k(9);
    T.rotation.y += (Math.sin(st) * (.1 * mv * up + .22 * c) - T.rotation.y) * k(9);

    H.rotation.x += (lerp(lerp(-.12 + (s.lit ? .16 * Math.sin(s.t * 31) : Math.sin(s.t * 1.9) * .06), .42, hu), -1.12, c) - H.rotation.x) * k(8);
    H.rotation.z += (s.headRoll * (1 - hu) - H.rotation.z) * k(16);
    H.rotation.y += (s.headYaw - H.rotation.y) * k(s.snap ? 26 : 5);
    this.jaw.rotation.x += (s.jaw * (1 - hu) - this.jaw.rotation.x) * k(12);

    for (let i = 0; i < 2; i++) {
      const L = this.legs[i], ph = st + i * Math.PI, sn = Math.sin(ph), cs = Math.cos(ph), g = Math.min(1.35, mv);
      const swing = sn * .5 * g, lift = Math.max(0, cs) * .62 * g;
      L.hip.position.y = lerp(HIP_Y - drop, .64, c);
      L.hip.rotation.x += (lerp(swing - lift * .45, -.15 + sn * .55 * g, c) - L.hip.rotation.x) * k(14);
      L.hip.rotation.z += (L.sx * lerp(.05 + .02 * Math.sin(s.t * 1.7), 1.22 + Math.max(0, cs) * .25 * g, c) - L.hip.rotation.z) * k(14);
      L.knee.rotation.x += (lerp(.14 + lift * 1.2, 0, c) - L.knee.rotation.x) * k(14);
      L.knee.rotation.z += (-L.sx * 1.28 * c - L.knee.rotation.z) * k(14);

      const A = this.arms[i], ap = st + (1 - i) * Math.PI, as = Math.sin(ap), walk = as * .3 * Math.min(1.2, mv);
      const tw = s.agony ? (Math.random() - .5) * .7 : Math.sin(s.t * 1.9 + i * 2.1) * .05;
      const px = lerp(lerp(-s.reach * 1.45 + walk * (1 - s.reach * .6) + tw, .02, hu), -1.62 + as * .6 * g, c);
      const pz = A.sx * lerp(lerp(.1 + s.reach * .16, -.02, hu), .78 + Math.max(0, Math.cos(ap)) * .3 * g, c);
      const ex = lerp(lerp(-.3 - s.reach * .5 - Math.max(0, -walk) * .4, -.06, hu), 0, c);
      A.shoulder.rotation.x += (px - A.shoulder.rotation.x) * k(11); A.shoulder.rotation.z += (pz - A.shoulder.rotation.z) * k(11); A.shoulder.rotation.y *= 1 - k(8);
      A.elbow.rotation.x += (ex - A.elbow.rotation.x) * k(12); A.elbow.rotation.z += (-A.sx * .72 * c - A.elbow.rotation.z) * k(12);

      // The small arms are not in charge of anything. They just reach.
      const M = this.small[i];
      if ((M.t -= dt) <= 0) { M.t = .25 + Math.random() * (s.chasing ? .4 : 2.2); M.x = -.2 - Math.random() * (s.chasing ? 1.7 : .9); M.z = M.sx * (Math.random() - .35) * .8; }
      M.a.rotation.x += (M.x * (1 - hu) - M.a.rotation.x) * k(6); M.a.rotation.z += (M.z - M.a.rotation.z) * k(6); M.f.rotation.x += (M.x * .7 - M.f.rotation.x) * k(5);
    }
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
        for (let d = .1; d < 1.7; d += .07) {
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
