// ═══════════════════════════════════════════════════════════════════════════════
// Clay. Bodies are described as blended capsules and ellipsoids (a signed-distance
// field), meshed once with surface nets, and handed back with normals, cavity
// darkening and whatever else the caller wants to know about each vertex.
// ═══════════════════════════════════════════════════════════════════════════════
import * as THREE from 'three';

export const clamp = (x, a, b) => x < a ? a : x > b ? b : x;
export const lerp = (a, b, t) => a + (b - a) * t;

// primitive: [kind 0 capsule | 1 ellipsoid, a(3), b(3) or radii(3), ra, rb, blend, tag]
export class Clay {
  constructor() { this.add = []; this.cut = []; }
  cap(a, b, ra, rb, k, tag = 0) { this.add.push([0, ...a, ...b, ra, rb, k, tag]); return this; }
  ell(c, r, k, tag = 0) { this.add.push([1, ...c, ...r, 0, 0, k, tag]); return this; }
  gouge(c, r, k) { this.cut.push([1, ...c, ...r, 0, 0, k, 0]); return this; }
  slit(a, b, ra, rb, k) { this.cut.push([0, ...a, ...b, ra, rb, k, 0]); return this; }
  /** A chain of capsules through points. */
  line(pts, radii, k, tag = 0) { for (let i = 0; i + 1 < pts.length; i++) this.cap(pts[i], pts[i + 1], radii[i], radii[i + 1], k, tag); return this; }
}

export function primDist(p, x, y, z) {
  if (p[0] === 0) {
    const ax = p[1], ay = p[2], az = p[3], bx = p[4] - ax, by = p[5] - ay, bz = p[6] - az, px = x - ax, py = y - ay, pz = z - az;
    let t = (px * bx + py * by + pz * bz) / (bx * bx + by * by + bz * bz); t = t < 0 ? 0 : t > 1 ? 1 : t;
    const qx = px - bx * t, qy = py - by * t, qz = pz - bz * t;
    return Math.sqrt(qx * qx + qy * qy + qz * qz) - (p[7] + (p[8] - p[7]) * t);
  }
  const rx = p[4], ry = p[5], rz = p[6], dx = (x - p[1]) / rx, dy = (y - p[2]) / ry, dz = (z - p[3]) / rz;
  const k0 = Math.sqrt(dx * dx + dy * dy + dz * dz), ex = dx / rx, ey = dy / ry, ez = dz / rz, k1 = Math.sqrt(ex * ex + ey * ey + ez * ez);
  return k1 < 1e-6 ? -Math.min(rx, ry, rz) : k0 * (k0 - 1) / k1;
}
export function field(adds, cuts, x, y, z) {
  let d = 9;
  for (let i = 0; i < adds.length; i++) { const p = adds[i], q = primDist(p, x, y, z), k = p[9], e = d > q ? d - q : q - d, h = e < k ? (k - e) / k : 0; d = (d < q ? d : q) - h * h * k * .25; }
  for (let i = 0; i < cuts.length; i++) { const p = cuts[i], q = -primDist(p, x, y, z), k = p[9], e = d > q ? d - q : q - d, h = e < k ? (k - e) / k : 0; d = (d > q ? d : q) + h * h * k * .25; }
  return d;
}

/**
 * vols: [{lo, hi, c}] finest first; coarser volumes stop where a finer one takes over.
 * vertex(x, y, z, nx, ny, nz, near, ao, thick): called once per vertex, in index order. `near` = primitives around it.
 * relief(x, y, z): optional surface detail in metres, applied inside the field so folds are real geometry.
 */
export function mould(...a) { const g = mouldSteps(...a); let r; do r = g.next(); while (!r.done); return r.value; }
/** The same thing a little at a time, for work done while something else is on screen. */
export function* mouldSteps(clay, vols, vertex, relief = null) {
  const { add, cut } = clay, pos = [], nor = [], idx = [];
  const F = relief ? (A, C, x, y, z) => { const d = field(A, C, x, y, z); return d < .022 && d > -.022 ? d - relief(x, y, z, A) : d; } : field;
  const inFiner = (x, y, z, vi) => { for (let k = 0; k < vi; k++) { const v = vols[k], m = v.c * 2.2; if (x > v.lo[0] + m && x < v.hi[0] - m && y > v.lo[1] + m && y < v.hi[1] - m && z > v.lo[2] + m && z < v.hi[2] - m) return true; } return false; };
  for (let vi = 0; vi < vols.length; vi++) {
    const vol = vols[vi];
    const c = vol.c, [lx, ly, lz] = vol.lo, nx = Math.ceil((vol.hi[0] - lx) / c) + 1, ny = Math.ceil((vol.hi[1] - ly) / c) + 1, nz = Math.ceil((vol.hi[2] - lz) / c) + 1;
    const BL = 6, bx = Math.ceil(nx / BL), by = Math.ceil(ny / BL), bz = Math.ceil(nz / BL), diag = BL * c * .87, lists = new Array(bx * by * bz).fill(null);
    const D = new Float32Array(nx * ny * nz).fill(1), at = (i, j, k) => (i * ny + j) * nz + k;
    for (let p = 0; p < bx; p++) for (let q = 0; q < by; q++) { yield; for (let r = 0; r < bz; r++) {
      const mx = lx + (p + .5) * BL * c, my = ly + (q + .5) * BL * c, mz = lz + (r + .5) * BL * c, m = field(add, cut, mx, my, mz);
      const far = Math.abs(m) > diag * 1.6 + .05, i1 = Math.min(nx, (p + 1) * BL), j1 = Math.min(ny, (q + 1) * BL), k1 = Math.min(nz, (r + 1) * BL);
      let A, C, A1, C1;
      if (!far) {
        const reach = Math.max(0, m) + diag * 2.2 + .085;                       // wide enough to answer the cavity and thickness probes too
        A = add.filter(e => primDist(e, mx, my, mz) < reach + e[9]); C = cut.filter(e => primDist(e, mx, my, mz) < diag * 2 + .09);
        // …but the grid itself only needs whatever could be nearest somewhere in this block
        const n = m + diag * 2.4 + .004; A1 = A.filter(e => primDist(e, mx, my, mz) < n + e[9] * 1.1); C1 = C.filter(e => primDist(e, mx, my, mz) < diag * 1.2 + e[9] * 1.1 + Math.max(0, -m));
        lists[(p * by + q) * bz + r] = [A, C, A1, C1];
      }
      for (let i = p * BL; i < i1; i++) for (let j = q * BL; j < j1; j++) for (let k = r * BL; k < k1; k++) D[at(i, j, k)] = far ? m : F(A1, C1, lx + i * c, ly + j * c, lz + k * c);
    } }
    // Surface nets: one vertex per crossing cell, one quad per crossing edge
    const vert = new Int32Array(nx * ny * nz).fill(-1), v = new Float32Array(8);
    for (let i = 0; i < nx - 1; i++) for (let j = 0; j < ny - 1; j++) { if (!(j & 7)) yield; for (let k = 0; k < nz - 1; k++) {
      const L = lists[(((i / BL) | 0) * by + ((j / BL) | 0)) * bz + ((k / BL) | 0)];
      let inside = 0; for (let q = 0; q < 8; q++) { v[q] = D[at(i + (q & 1), j + (q >> 1 & 1), k + (q >> 2))]; if (v[q] < 0) inside++; }
      if (!inside || inside === 8) continue;
      let sx = 0, sy = 0, sz = 0, n = 0;
      for (let a = 0; a < 8; a++) for (let bit = 1; bit < 8; bit <<= 1) {
        if (a & bit) continue; const b = a | bit; if ((v[a] < 0) === (v[b] < 0)) continue;
        const t = v[a] / (v[a] - v[b]); sx += (a & 1) + (bit === 1 ? t : 0); sy += (a >> 1 & 1) + (bit === 2 ? t : 0); sz += (a >> 2) + (bit === 4 ? t : 0); n++;
      }
      const x = lx + (i + sx / n) * c, y = ly + (j + sy / n) * c, z = lz + (k + sz / n) * c;
      vert[at(i, j, k)] = pos.length / 3; pos.push(x, y, z);
      if (inFiner(x - c, y - c, z - c, vi) && inFiner(x + c, y + c, z + c, vi)) { nor.push(0, 1, 0); vertex(x, y, z, 0, 1, 0, add.slice(0, 1), 1, 1); continue; }   // hidden inside a finer patch
      const [A, C] = L || [add, cut], e = Math.min(.004, c * .5);
      let gx = F(A, C, x + e, y, z) - F(A, C, x - e, y, z), gy = F(A, C, x, y + e, z) - F(A, C, x, y - e, z), gz = F(A, C, x, y, z + e) - F(A, C, x, y, z - e);
      const l = Math.hypot(gx, gy, gz) || 1; gx /= l; gy /= l; gz /= l; nor.push(gx, gy, gz);
      const o1 = field(A, C, x + gx * .02, y + gy * .02, z + gz * .02) / .02, o2 = field(A, C, x + gx * .06, y + gy * .06, z + gz * .06) / .06;
      vertex(x, y, z, gx, gy, gz, A, clamp(.5 * clamp(o1, 0, 1) + .5 * clamp(o2, 0, 1), 0, 1), clamp(-field(A, C, x - gx * .07, y - gy * .07, z - gz * .07) / .055, 0, 1));
    } }
    const quad = (a, b, d, e, flip) => { if (a < 0 || b < 0 || d < 0 || e < 0) return; flip ? idx.push(a, d, b, a, e, d) : idx.push(a, b, d, a, d, e); };
    for (let i = 1; i < nx - 1; i++) for (let j = 1; j < ny - 1; j++) for (let k = 1; k < nz - 1; k++) {
      const d0 = D[at(i, j, k)] < 0, X = d0 !== D[at(i + 1, j, k)] < 0, Y = d0 !== D[at(i, j + 1, k)] < 0, Z = d0 !== D[at(i, j, k + 1)] < 0;
      if (!X && !Y && !Z || inFiner(lx + i * c, ly + j * c, lz + k * c, vi)) continue;
      if (X) quad(vert[at(i, j - 1, k - 1)], vert[at(i, j, k - 1)], vert[at(i, j, k)], vert[at(i, j - 1, k)], !d0);
      if (Y) quad(vert[at(i - 1, j, k - 1)], vert[at(i - 1, j, k)], vert[at(i, j, k)], vert[at(i, j, k - 1)], !d0);
      if (Z) quad(vert[at(i - 1, j - 1, k)], vert[at(i, j - 1, k)], vert[at(i, j, k)], vert[at(i - 1, j, k)], !d0);
    }
    yield;
  }
  return { pos, nor, idx };
}

/** Tapered tube for anything too thin to sculpt. each(i, nx, ny, nz) is called for every vertex, i = ring. */
export function strand(out, pts, radii, each, S = 6) {
  const base = out.pos.length / 3, A = new THREE.Vector3(), U = new THREE.Vector3(), W = new THREE.Vector3();
  pts.forEach((p, i) => {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)];
    A.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize(); U.set(Math.abs(A.x) > .8 ? 0 : 1, 0, Math.abs(A.x) > .8 ? 1 : 0).cross(A).normalize(); W.copy(A).cross(U);
    for (let s = 0; s < S; s++) { const q = s / S * 6.28318, c = Math.cos(q), d = Math.sin(q), nx = U.x * c + W.x * d, ny = U.y * c + W.y * d, nz = U.z * c + W.z * d; out.pos.push(p[0] + nx * radii[i], p[1] + ny * radii[i], p[2] + nz * radii[i]); out.nor.push(nx, ny, nz); each(i, nx, ny, nz); }
  });
  for (let i = 0; i < pts.length - 1; i++) for (let s = 0; s < S; s++) { const a = base + i * S + s, b = base + i * S + (s + 1) % S; out.idx.push(a, b, a + S, b, b + S, a + S); }
}

/** Drop vertices no triangle uses. arrays: [[array, itemSize], ...] compacted in step with the index. */
export function compact(idx, arrays) {
  const n = arrays[0][0].length / arrays[0][1], map = new Int32Array(n).fill(-1); let k = 0;
  const out = arrays.map(() => []);
  for (let i = 0; i < idx.length; i++) { let v = idx[i]; if (map[v] < 0) { map[v] = k++; arrays.forEach(([a, s], q) => { for (let j = 0; j < s; j++) out[q].push(a[v * s + j]); }); } idx[i] = map[v]; }
  return out;
}

/** A human head in its own frame: origin between the ears, +z out of the face. T places it. */
export function humanHead(clay, T, { s = 1, open = .5, tags = {}, k = 1, eyes = true, hair = 'short', hollow = 1 } = {}) {
  const t = { skin: 0, hair: 0, eye: 0, teeth: 0, ...tags }, P = (x, y, z) => T(x * s, y * s, z * s), R = (...r) => r.map(q => q * s), K = q => q * s * k;
  const ell = (c, r, q, tag = t.skin) => clay.ell(P(...c), R(...r), K(q), tag), cap = (a, b, ra, rb, q, tag = t.skin) => clay.cap(P(...a), P(...b), ra * s, rb * s, K(q), tag);
  ell([0, .045, -.014], [.076, .087, .094], .03); ell([0, -.022, .034], [.057, .084, .06], .03);
  cap([-.036, .031, .079], [.036, .031, .079], .0125, .0125, .02);
  for (const q of [-1, 1]) {
    clay.gouge(P(q * .031, .009, .096), R(.021, .0155, .024), K(.012));
    if (eyes) { ell([q * .031, .009, .069], [.0145, .0135, .0135], .004, t.eye); cap([q * .016, .019, .082], [q * .045, .017, .073], .0048, .004, .008); cap([q * .018, -.001, .081], [q * .044, 0, .073], .004, .0035, .008); }
    cap([q * .055, -.006, .05], [q * .03, -.02, .078], .013, .0105, .02);
    clay.gouge(P(q * .056, -.052, .056), R(.013 * hollow, .027, .026), K(.028));
    ell([q * .0115, -.0265, .094], [.0085, .0075, .01], .008); clay.gouge(P(q * .0065, -.034, .1), R(.0042, .0045, .008), K(.004));
    cap([q * .054, -.03, .008], [q * .02, -.1 - .022 * open, .062], .017, .014, .025);
    ell([q * .079, -.004, -.012], [.0075, .029, .017], .008); clay.gouge(P(q * .087, -.002, -.006), R(.005, .017, .009), K(.006));
    clay.gouge(P(q * .076, .03, .05), R(.01, .022, .024), K(.03));
  }
  cap([0, .02, .086], [0, -.021, .107], .0075, .0115, .012);
  cap([-.021, -.047, .083], [0, -.044, .094], .0062, .0068, .009); cap([.021, -.047, .083], [0, -.044, .094], .0062, .0068, .009);
  clay.gouge(P(0, -.053 - .017 * open, .088), R(.0215, .004 + .02 * open, .042), K(.007));
  cap([-.018, -.06 - .036 * open, .079], [.018, -.06 - .036 * open, .079], .0068, .0068, .009);
  ell([0, -.098 - .022 * open, .073], [.021, .018, .016], .02);
  if (t.teeth && open > .15) for (let i = -2; i <= 2; i++) { ell([i * .0062, -.0525, .0815 - i * i * .0011], [.0031, .0062, .0026], .002, t.teeth); if (open > .4) ell([i * .0056, -.055 - .034 * open, .077 - i * i * .001], [.0027, .0052, .0024], .002, t.teeth); }
  if (hair) { ell([0, .066, -.032], [.0845, .089, .099], .008, t.hair); for (const q of [-1, 1]) cap([q * .073, .05, .012], [q * .076, .005, -.004], .013, .006, .012, t.hair);
    for (let i = 0; i < 6; i++) { const x = -.05 + i * .02; cap([x, .118, .045], [x * 1.12 + .006, .078 + (i % 3) * .008, .078 - Math.abs(x) * .45], .017, .006, .01, t.hair); }
    if (hair === 'long') { for (const q of [-1, 1]) for (let i = 0; i < 5; i++) { const z = .03 - i * .028, l = .15 + (i * 7 % 3) * .028; cap([q * .071, .07, z], [q * (.086 + i * .001), -.03, z - .004], .017, .0125, .012, t.hair); cap([q * (.086 + i * .001), -.03, z - .004], [q * (.079 - (i % 2) * .012), -l, z + .014 - i * .003], .0125, .0035, .01, t.hair); }
    cap([-.02, .1, .072], [-.041, .01, .092], .008, .0045, .006, t.hair); cap([-.041, .01, .092], [-.034, -.12, .083], .0045, .002, .006, t.hair); cap([.045, .085, .06], [.062, -.06, .066], .007, .002, .006, t.hair); for (const x of [-.045, -.015, .02, .048]) cap([x, .05, -.1], [x * 1.1, -.18 - Math.abs(x), -.088], .024, .007, .014, t.hair); } }
}
/** Hand from wrist: fingers follow `dir`, palm faces `palm`. curl 0 flat .. 1 fist. */
export function humanHand(clay, wrist, dir, palm, { s = 1, curl = .3, side = 1, tag = 0, k = 1, long = 1, spread = .1 } = {}) {
  const D = new THREE.Vector3(...dir).normalize(), N = new THREE.Vector3(...palm).addScaledVector(D, -new THREE.Vector3(...palm).dot(D)).normalize(), X = new THREE.Vector3().crossVectors(D, N).multiplyScalar(side), O = new THREE.Vector3(...wrist);
  const P = (x, y, z) => O.clone().addScaledVector(X, x * s).addScaledVector(D, y * s).addScaledVector(N, z * s).toArray();
  clay.cap(P(-.014, .012, 0), P(-.022, .078, -.003), .0165 * s, .0135 * s, .016 * k, tag); clay.cap(P(.012, .012, 0), P(.022, .076, -.003), .0165 * s, .0125 * s, .016 * k, tag); clay.cap(P(0, .03, .002), P(0, .08, -.004), .015 * s, .013 * s, .016 * k, tag);
  const L = [.078, .09, .084, .064];
  for (let f = 0; f < 4; f++) {
    let x = -.028 + f * .0186, y = .084, z = -.003, a = curl * .55; const w = (f - 1.5) * spread; let p = P(x, y, z); clay.ell(P(x, y - .002, -.006), [.0098 * s, .0098 * s, .0098 * s], .008 * k, tag);
    [.46, .3, .24].forEach((q, i) => { const l = L[f] * q * long; x += Math.sin(w) * l; y += Math.cos(a) * l; z += Math.sin(a) * l; const n = P(x, y, z), r = [.0088, .0076, .0064, .0046]; clay.cap(p, n, r[i] * s, r[i + 1] * s, .004 * k, tag); if (i < 2) clay.ell(n, [.0084 * s, .0084 * s, .0084 * s], .004 * k, tag); p = n; a += curl * (.75 + f * .06); });
  }
  const t0 = P(-.026, .022, .006), t1 = P(-.052, .05, .014 + curl * .012), t2 = P(-.058 + curl * .02, .05 + .034 * long, .02 + curl * .03); clay.cap(t0, t1, .0125 * s, .0098 * s, .01 * k, tag); clay.cap(t1, t2, .0095 * s, .0058 * s, .005 * k, tag);
}
