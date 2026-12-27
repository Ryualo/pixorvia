// ═══════════════════════════════════════════════════════════════════════════════
// What people sit on, eat off and left on the car deck.
//
// Each thing is modelled once, at three levels of detail, and every other one like it is the same
// model standing somewhere else: so there can be a great deal of it close to, and it costs less
// altogether than boxes did. A car's body is drawn over cross-sections, so the wheel arches are holes,
// the glass is let into it and the roof curves; cushions swell and are piped; chairs are bent tube
// and pressed shell.
//
// Nothing in here may call Math.random: the models outlive the deck they were first wanted on, and in
// company everybody's ship has to come out of the same numbers.
// ═══════════════════════════════════════════════════════════════════════════════
import * as THREE from 'three';
import { patchLit } from './ferry-materials.js';
const rgb = h => { const c = new THREE.Color(h); return [c.r, c.g, c.b]; }, clamp = (x, a, b) => Math.max(a, Math.min(b, x)), mix = (a, b, t) => a + (b - a) * t, soft = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const C = { white: [1, 1, 1], black: rgb(0x060606), dark: rgb(0x1d2022), under: rgb(0x0b0c0d), rubber: rgb(0x0e0e0f), plastic: rgb(0x232629), glass: rgb(0x0a1014), chrome: rgb(0xb4babb), steel: rgb(0x8b9190), alloy: rgb(0x8d9396), wood: rgb(0x5a3a22), edge: rgb(0x3a2415), top: rgb(0xb0a88e), teal: rgb(0x2f5355), tealD: rgb(0x264547), sofa: rgb(0x5b1c26), sofaD: rgb(0x40121a), linen: rgb(0xb9b19a), paper: rgb(0xc9c4b2), red: rgb(0x8c1712), amber: rgb(0xa8551a), lens: rgb(0xb9bdb6), plate: rgb(0xb9b48e), cream: rgb(0xb8b096), brown: rgb(0x2b1408) };
// How it takes the light: [painted?, roughness, kind]. kind: 0 plain, 1 cloth, 2 metal, 3 car paint, 4 lit from inside
const PAINT = [1, .26, 3], CLOTH = [0, .93, 1], DYED = [1, .93, 1], HIDE = [0, .5, 0], METAL = [0, .24, 2], SATIN = [0, .42, 2], PLAIN = [0, .6, 0], MATT = [0, .88, 0], GLASS = [0, .06, 0], LENS = [0, .14, 0], RUBBER = [0, .8, 0], WOOD = [0, .34, 0], GLOW = [0, .5, 4];

/** Clay with flat faces. Faces that meet at less than the angle given come out as one smooth surface. */
class Mould {
  constructor(q) { this.q = q; this.f = []; this.m = new THREE.Matrix4(); this.v = new THREE.Vector3(); }
  /** One of three, by how much detail this one is. */
  n(a, b, c) { return this.q === 0 ? a : this.q === 1 ? b : c; }
  at(x, y, z, rx = 0, ry = 0, rz = 0, draw, s = 1) { const was = this.m.clone(); this.m.multiply(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')), new THREE.Vector3(s < 0 ? -1 : 1, 1, 1))); draw(); this.m.copy(was); }
  /** pts: the corners, any way round. from: a point it faces away from. g: smooth only with the rest of its group. */
  face(pts, col, fin, from, g = 0) {
    const P = pts.map(p => this.v.set(...p).applyMatrix4(this.m).toArray()), O = this.v.set(...from).applyMatrix4(this.m).toArray(), N = [0, 0, 0], M = [0, 0, 0]; for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length]; N[0] += (a[1] - b[1]) * (a[2] + b[2]); N[1] += (a[2] - b[2]) * (a[0] + b[0]); N[2] += (a[0] - b[0]) * (a[1] + b[1]); for (let k = 0; k < 3; k++) M[k] += a[k] / P.length; }
    const l = Math.hypot(...N); if (l < 1e-9) return; if (N[0] * (M[0] - O[0]) + N[1] * (M[1] - O[1]) + N[2] * (M[2] - O[2]) < 0) { P.reverse(); N[0] *= -1; N[1] *= -1; N[2] *= -1; } this.f.push({ P, N, l, col, fin, g });
  }
  /** A box with its edges taken off, by r. puff: how far its faces swell. */
  soft(x, y, z, w, h, d, r, col, fin, { puff = 0, tilt = 0, yaw = 0, roll = 0, tx = 1, tz = 1, b = puff ? this.n(2, 1, 0) : this.n(1, 0, 0), g = 0, skip = '' } = {}) {
    if (this.q === 2 || r <= 0) b = 0; r = Math.min(r, w / 2, h / 2, d / 2); const H = [w / 2, h / 2, d / 2], row = a => { if (!b) return [-a, a]; const L = []; for (let i = 0; i <= b; i++) L.push(-a + r * (1 - Math.cos(i / b * Math.PI / 2) * 1) * 1); const R = L.map(v => -v).reverse(); return puff && this.q === 0 ? [...L, 0, ...R] : [...L, ...R]; };
    const lift = p => { if (!b) return p; const q = p.map((v, i) => clamp(v, -(H[i] - r), H[i] - r)), e = p.map((v, i) => v - q[i]), l = Math.hypot(...e) || 1; let o = q.map((v, i) => v + e[i] / l * r); if (puff) { const u = o.map((v, i) => clamp(1 - (v / H[i]) ** 2, 0, 1)); o = o.map((v, i) => v + e[i] / l * puff * (i === 0 ? u[1] * u[2] : i === 1 ? u[0] * u[2] : u[0] * u[1])); } return o; };
    const taper = p => { const k = (p[1] / h + .5); return [p[0] * mix(1, tx, k), p[1], p[2] * mix(1, tz, k)]; };
    this.at(x, y, z, tilt, yaw, roll, () => { for (let a = 0; a < 3; a++) for (const s of [-1, 1]) { if (skip.includes((s > 0 ? '+' : '-') + 'xyz'[a])) continue; const A = (a + 1) % 3, B = (a + 2) % 3, U = row(H[A]), V = row(H[B]), P = (u, v) => { const p = [0, 0, 0]; p[a] = s * H[a]; p[A] = u; p[B] = v; return taper(lift(p)); }; for (let i = 1; i < U.length; i++) for (let j = 1; j < V.length; j++) this.face([P(U[i - 1], V[j - 1]), P(U[i], V[j - 1]), P(U[i], V[j]), P(U[i - 1], V[j])], col, fin, [0, 0, 0], g); } });
  }
  /** Turned on a lathe. pts: [radius, along] pairs. axis x or y. */
  turned(x, y, z, pts, axis, col, fin, n = 12, inside = false) {
    const P = (r, t, a) => { const c = Math.cos(a) * r, s = Math.sin(a) * r; return axis === 'y' ? [x + c, y + t, z + s] : axis === 'x' ? [x + t, y + c, z + s] : [x + c, y + s, z + t]; };
    for (let i = 1; i < pts.length; i++) for (let k = 0; k < n; k++) { const a = k / n * 6.283185, b = (k + 1) / n * 6.283185, [r0, t0] = pts[i - 1], [r1, t1] = pts[i], q = [P(r0, t0, a), P(r0, t0, b), P(r1, t1, b), P(r1, t1, a)], flat = Math.abs(t1 - t0) < 1e-5, mt = (t0 + t1) / 2, dr = r1 - r0, dt = t1 - t0, l = Math.hypot(dr, dt) || 1, mr = (r0 + r1) / 2;                       // outward is to the right of the way the profile runs
      const c = (a + b) / 2, nr = dt / l, nt = -dr / l, k2 = inside ? .05 : -.05; const o = P(mr + nr * k2, mt + nt * k2, c); this.face(r0 < 1e-5 ? [q[0], q[2], q[3]] : r1 < 1e-5 ? [q[0], q[1], q[2]] : q, col, fin, o, flat ? 1 : 0); }
  }
  /** A tube along these points, with its corners rounded by R. */
  tube(pts, r, col, fin, n = this.n(8, 5, 3), R = .05) {
    const V = pts.map(p => new THREE.Vector3(...p)), path = [V[0]], bend = this.n(4, 2, 0); for (let i = 1; i < V.length - 1; i++) { const a = V[i - 1].clone().sub(V[i]), b = V[i + 1].clone().sub(V[i]), q = Math.min(R, a.length() * .48, b.length() * .48); a.setLength(q).add(V[i]); b.setLength(q).add(V[i]); if (!bend) { path.push(V[i]); continue; } for (let k = 0; k <= bend; k++) { const t = k / bend; path.push(a.clone().multiplyScalar((1 - t) ** 2).addScaledVector(V[i], 2 * t * (1 - t)).addScaledVector(b, t * t)); } } path.push(V.at(-1));
    const d = new THREE.Vector3(), u = new THREE.Vector3(), w = new THREE.Vector3(), rings = []; path.forEach((p, i) => { d.subVectors(path[Math.min(i + 1, path.length - 1)], path[Math.max(0, i - 1)]).normalize(); if (!i) u.crossVectors(d, Math.abs(d.y) > .9 ? w.set(1, 0, 0) : w.set(0, 1, 0)).normalize(); else u.addScaledVector(d, -u.dot(d)).normalize(); w.crossVectors(d, u); rings.push(Array.from({ length: n }, (_, k) => { const a = k / n * 6.283185; return p.clone().addScaledVector(u, Math.cos(a) * r).addScaledVector(w, Math.sin(a) * r).toArray(); })); });
    for (let i = 1; i < rings.length; i++) { const o = path[i - 1].clone().add(path[i]).multiplyScalar(.5).toArray(); for (let k = 0; k < n; k++) { const j = (k + 1) % n; this.face([rings[i - 1][k], rings[i - 1][j], rings[i][j], rings[i][k]], col, fin, o); } }
    if (this.q < 2) for (const e of [0, rings.length - 1]) this.face(rings[e], col, fin, path[e ? e - 1 : 1].toArray(), 2);
  }
  /** A sheet with a thickness. P(u, v): the middle of it, for u and v from 0 to 1. */
  shell(P, nu, nv, thick, col, fin, back = col) {
    const G = [], N = []; for (let i = 0; i <= nu; i++) { G.push([]); N.push([]); for (let j = 0; j <= nv; j++) { const u = i / nu, v = j / nv, p = P(u, v), a = P(Math.min(1, u + .01), v), b = P(Math.max(0, u - .01), v), c = P(u, Math.min(1, v + .01)), d = P(u, Math.max(0, v - .01)), n = this.v.set(a[0] - b[0], a[1] - b[1], a[2] - b[2]).cross(new THREE.Vector3(c[0] - d[0], c[1] - d[1], c[2] - d[2])).normalize().multiplyScalar(thick / 2).toArray(); G[i].push(p); N[i].push(n); } }
    const S = (i, j, s) => G[i][j].map((q, k) => q + N[i][j][k] * s); for (let i = 1; i <= nu; i++) for (let j = 1; j <= nv; j++) { const m = [0, 1, 2].map(k => (G[i - 1][j - 1][k] + G[i][j][k]) / 2), q = [[i - 1, j - 1], [i, j - 1], [i, j], [i - 1, j]]; for (const s of [-1, 1]) this.face(q.map(([a, b]) => S(a, b, s)), s > 0 ? col : back, fin, m); }
    const rim = (a, b, o) => this.face([S(...a, 1), S(...b, 1), S(...b, -1), S(...a, -1)], back, fin, G[o[0]][o[1]], 3); for (let i = 1; i <= nu; i++) { rim([i - 1, 0], [i, 0], [i, 1]); rim([i - 1, nv], [i, nv], [i, nv - 1]); } for (let j = 1; j <= nv; j++) { rim([0, j - 1], [0, j], [1, j]); rim([nu, j - 1], [nu, j], [nu - 1, j]); }
  }
  finish(angle = 52) {
    const cos = Math.cos(angle * Math.PI / 180), near = new Map(), key = p => `${Math.round(p[0] * 2500)},${Math.round(p[1] * 2500)},${Math.round(p[2] * 2500)}`; for (const f of this.f) { f.k = f.P.map(key); for (const k of f.k) { let L = near.get(k); if (!L) near.set(k, L = []); L.push(f); } }
    const pos = [], nor = [], col = [], fin = [], ix = [], seen = new Map(); for (const f of this.f) {
      const I = f.P.map((p, i) => { let x = 0, y = 0, z = 0; for (const o of near.get(f.k[i])) if (o === f || o.g === f.g && (o.N[0] * f.N[0] + o.N[1] * f.N[1] + o.N[2] * f.N[2]) / (o.l * f.l) > cos) { x += o.N[0]; y += o.N[1]; z += o.N[2]; } const l = Math.hypot(x, y, z) || 1, n = [x / l, y / l, z / l], id = f.k[i] + '|' + n.map(v => Math.round(v * 60)).join() + '|' + f.col.map(v => Math.round(v * 500)).join() + f.fin.join(); let q = seen.get(id); if (q === undefined) { q = pos.length / 3; seen.set(id, q); pos.push(...p); nor.push(...n); col.push(...f.col); fin.push(...f.fin); } return q; });
      for (let i = 2; i < I.length; i++) if (I[0] !== I[i - 1] && I[i - 1] !== I[i] && I[0] !== I[i]) ix.push(I[0], I[i - 1], I[i]);
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Int8BufferAttribute(four(nor, v => Math.round(v * 127)), 4, true)); g.setAttribute('aCol', new THREE.Uint8BufferAttribute(four(col, v => Math.round(Math.sqrt(clamp(v, 0, 1)) * 255)), 4, true)); g.setAttribute('aFin', new THREE.Uint8BufferAttribute(four(fin, (v, j) => Math.round(j === 2 ? v * 16 : v * 255)), 4, true)); g.setIndex(ix); return g;
  }
}

/** Three numbers a corner, made up to four: graphics cards would rather. */
const four = (a, f) => { const o = new Array(a.length / 3 * 4).fill(0); for (let i = 0; i < a.length; i++) o[(i / 3 | 0) * 4 + i % 3] = f(a[i], i % 3); return o; };

/* ═════════════════════════════ CARS ═════════════════════════════ */
// z runs forward. top: the line over the roof, [z, height]. cabin: from the foot of the rear window to the foot of the windscreen; post: where the pillars stand
const SHAPES = {
  hatch: { top: [[-1.93, .74], [-1.86, .84], [-1.7, 1.02], [-1.38, 1.36], [-1.0, 1.42], [-.2, 1.425], [.22, 1.37], [.98, .9], [1.5, .82], [1.84, .73], [1.93, .62]], glassR: [-1.7, -1.38], glassF: [.22, .98], post: [[-1.02, -.86], [-.16, -.05]], belt: .86 },
  saloon: { top: [[-1.93, .78], [-1.88, .88], [-1.42, .93], [-1.36, .945], [-.88, 1.36], [-.55, 1.41], [-.05, 1.41], [.28, 1.35], [.98, .9], [1.5, .82], [1.84, .73], [1.93, .62]], glassR: [-1.36, -.88], glassF: [.28, .98], post: [[-.9, -.76], [-.12, -.01]], belt: .87 },
  estate: { top: [[-1.93, .8], [-1.89, .92], [-1.7, 1.38], [-1.5, 1.45], [-.6, 1.47], [-.1, 1.45], [.26, 1.38], [1.0, .9], [1.5, .83], [1.84, .74], [1.93, .62]], glassR: [-1.89, -1.7], glassF: [.26, 1.0], post: [[-1.72, -1.6], [-1.0, -.88], [-.14, -.03]], belt: .87, rails: true },
  van: { top: [[-1.93, 1.72], [-1.88, 1.86], [-1.6, 1.92], [.3, 1.92], [.72, 1.84], [1.34, 1.06], [1.7, .92], [1.88, .78], [1.93, .62]], glassR: null, glassF: [.72, 1.34], post: [[.22, .34]], belt: 1.02, panel: .3 }
};
const WHEEL = 1.2, TYRE = .31, ARCH = .385;
function car(M, name) {
  const S = SHAPES[name], T = S.top, line = z => { for (let i = 1; i < T.length; i++) if (z <= T[i][0]) return mix(T[i - 1][1], T[i][1], (z - T[i - 1][0]) / (T[i][0] - T[i - 1][0])); return T.at(-1)[1]; };
  const zs = new Set(T.map(t => t[0])); for (const p of S.post) p.forEach(z => zs.add(z)); const arch = M.n([-1, -.92, -.72, -.4, 0, .4, .72, .92, 1], [-1, -.8, -.3, .3, .8, 1], [-1, -.6, .6, 1]); for (const w of [-WHEEL, WHEEL]) for (const a of arch) zs.add(+(w + a * ARCH).toFixed(3)); for (const z of M.n([-1.9, -1.78, -.6, -.3, .1, .5, .78, 1.72, 1.89], [-1.88, 1.86], [])) zs.add(z);
  let Z = [...zs].sort((a, b) => a - b).filter((z, i, L) => !i || z - L[i - 1] > .012); if (M.q === 2) Z = Z.filter((z, i, L) => !i || i === L.length - 1 || T.some(t => t[0] === z && [S.glassR, S.glassF].some(g => g?.includes(z))) || Math.abs(Math.abs(z) - WHEEL) <= ARCH + .01 || Math.abs(z) > 1.8 || S.post.some(p => p.includes(z)));
  const sec = z => {
    const e = soft(1.45, 1.94, Math.abs(z)), W = .845 - e * e * .13, yt = line(z), bl = Math.min(S.belt - .05 * soft(.6, 1.9, z), yt - .035), up = clamp((yt - bl - .05) / .42, 0, 1); let sill = .2 + .1 * soft(1.6, 1.94, Math.abs(z)), inn = .05; for (const w of [-WHEEL, WHEEL]) { const q = Math.abs(z - w); if (q < ARCH) sill = Math.max(sill, TYRE + Math.sqrt(ARCH * ARCH - q * q) * .98); if (q < ARCH + .001) inn = .012; }
    const d = bl - sill, top = mix(W - .13, W - (S.panel ? .1 : .225), up); return [[W - inn, sill], [W, sill + d * .3], [W + .006, sill + d * .62], [W - .012, bl - .03], [W - .05, bl], [mix(W - .1, top, up), mix(bl + .015, yt - .055, up)], [mix(W - .16, top - .07, up), yt - .008], [(W - .16) * .5, yt + .012], [0, yt + .02]];
  };
  const L = Z.map(sec), n = L[0].length, inZ = (a, b, r) => r && (a + b) / 2 > r[0] && (a + b) / 2 < r[1], side = S.panel ? [S.panel, S.glassF[1] - .1] : [Math.min(...S.post.map(p => p[0])) - (S.glassR ? .3 : 0), S.glassF[1] - .2];
  for (let i = 1; i < Z.length; i++) for (const s of [-1, 1]) for (let j = 1; j < n; j++) {
    const a = Z[i - 1], b = Z[i], P = (k, q) => [L[k][q][0] * s, L[k][q][1], Z[k]], quad = [P(i - 1, j - 1), P(i, j - 1), P(i, j), P(i - 1, j)], m = (a + b) / 2, tall = Math.min(L[i - 1][5][1] - L[i - 1][4][1], L[i][5][1] - L[i][4][1]); let glass = false;
    if (j === 5 && tall > .06 && m > side[0] && m < side[1] && !S.post.some(p => m > p[0] && m < p[1])) glass = true; if (j >= 7 && (inZ(a, b, S.glassF) || inZ(a, b, S.glassR))) glass = true;
    this_face(M, quad, glass ? C.glass : C.white, glass ? GLASS : PAINT, [0, .7, m], glass ? 5 : 0);
  }
  for (const e of [0, Z.length - 1]) for (const s of [-1, 1]) { const q = L[e].map(p => [p[0] * s, p[1], Z[e]]); for (let j = 1; j < n; j++) M.face([[0, q[j - 1][1], Z[e]], q[j - 1], q[j], [0, q[j][1], Z[e]]], C.white, PAINT, [0, .5, 0], 4); }
  // Underneath, the wells, the wheels
  M.soft(0, .3, 0, 1.36, .2, 3.6, 0, C.under, MATT, { b: 0 }); if (M.q < 2) for (const z of [-WHEEL, WHEEL]) M.soft(0, .5, z, 1.4, .34, .72, 0, C.under, MATT, { b: 0 });
  for (const z of [-WHEEL, WHEEL]) for (const s of [-1, 1]) wheel(M, s * .73, z, s, TYRE, .19);
  // Bumpers, lamps, plates
  const van = !!S.panel, front = 1.93, lamp = van ? .66 : .63; for (const e of [-1, 1]) { M.soft(0, .41, e * 1.9, 1.58, .2, .17, .06, C.plastic, PLAIN, { b: M.n(3, 1, 0) }); if (M.q < 2) M.soft(0, .37, e * 1.965, 1.2, .045, .03, .012, C.black, MATT); M.soft(e > 0 ? 0 : 0, e > 0 ? .44 : S.glassR && name !== 'estate' ? .6 : .56, e * (e > 0 ? 1.985 : 1.945), .44, .1, .012, .004, C.plate, PLAIN, { b: 0 }); if (!M.q) for (let k = -2; k <= 3; k++) M.soft(k * .058 - .03, e > 0 ? .44 : S.glassR && name !== 'estate' ? .6 : .56, e * (e > 0 ? 1.993 : 1.953), .034, .055, .003, 0, C.black, MATT); }
  for (const s of [-1, 1]) {
    M.soft(s * .53, lamp, front - .012, .33, .13, .07, .03, C.lens, LENS, { yaw: s * .16 }); if (M.q < 2) { M.soft(s * .7, lamp, front - .045, .07, .125, .09, .02, C.amber, LENS, { yaw: s * .5 }); M.soft(s * .53, lamp, front - .02, .36, .16, .06, .03, C.dark, PLAIN, { yaw: s * .16 }); }
    if (van || name === 'estate') { M.soft(s * .67, van ? 1.02 : .82, -1.92, .1, .36, .05, .02, C.red, LENS); if (M.q < 2) M.soft(s * .67, van ? .88 : .7, -1.925, .1, .07, .05, .02, C.amber, LENS); } else { M.soft(s * .56, .69, -1.915, .3, .13, .06, .025, C.red, LENS, { yaw: -s * .14 }); if (M.q < 2) M.soft(s * .73, .69, -1.88, .06, .125, .1, .02, C.amber, LENS, { yaw: -s * .5 }); }
  }
  if (M.q < 2) { M.soft(0, lamp, front - .004, .66, .1, .03, .012, C.black, MATT); for (let k = 0; k < M.n(4, 2, 0); k++) M.soft(0, lamp - .035 + k * M.n(.024, .06, 0), front + .012, .64, .007, .012, 0, C.chrome, METAL); }
  if (M.q === 2) return;
  // What is let into the sides: shut lines, handles, a rubbing strip, mirrors
  const doors = van ? [[1.02], [.28], [-.62]] : name === 'hatch' ? [[.8], [-.14]] : [[.8], [-.08], [-.86]], X = (z, y) => { const q = sec(z); for (let j = 1; j < q.length; j++) if (y <= q[j][1]) return mix(q[j - 1][0], q[j][0], clamp((y - q[j - 1][1]) / (q[j][1] - q[j - 1][1] || 1), 0, 1)); return q.at(-1)[0]; };
  for (const s of [-1, 1]) {
    for (const [z] of doors) { const ys = M.n([.27, .4, .55, .7, S.belt - .035], [.27, .55, S.belt - .035], []); for (let i = 1; i < ys.length; i++) { const a = X(z, ys[i - 1]) + .0025, b = X(z, ys[i]) + .0025; M.face([[s * a, ys[i - 1], z - .005], [s * a, ys[i - 1], z + .005], [s * b, ys[i], z + .005], [s * b, ys[i], z - .005]], C.black, MATT, [0, .5, z], 6); } }
    for (const [z] of doors.slice(1)) M.soft(s * (X(z + .16, .74) + .006), .74, z + .17, .028, .032, .15, .012, van ? C.plastic : C.dark, PLAIN);
    if (!van || !M.q) M.soft(s * (X(0, .53) + .004), .53, -.02, .024, .06, 1.52, .01, C.plastic, PLAIN); M.soft(s * .8, .2, 0, .06, .07, 1.56, .02, C.plastic, PLAIN);
    const mz = S.glassF[1] - .3, my = S.belt + .07; M.soft(s * .93, my, mz, .19, .13, .09, .035, C.white, PAINT, { yaw: s * .2, b: M.n(2, 1, 0) }); M.soft(s * .93, my, mz - .047, .155, .1, .012, .004, C.chrome, METAL, { yaw: s * .2, b: 0 }); M.soft(s * .83, my - .03, mz + .01, .1, .035, .05, .012, C.dark, PLAIN);
    for (const w of [-WHEEL, WHEEL]) if (!M.q) { const pts = []; for (let k = 0; k <= 10; k++) { const a = k / 10 * Math.PI, z = w - Math.cos(a) * ARCH * .985, y = TYRE + Math.sin(a) * ARCH * .97; pts.push([s * (X(clamp(z, -1.9, 1.9), Math.max(y + .02, .3)) + .001), y, z]); } M.tube(pts, .011, C.white, PAINT, 4, .02); }
  }
  // Wipers, exhaust, aerial, door mirror's shadow of a badge
  const [gz0, gz1] = S.glassF, gy = z => line(z) + .03; if (!M.q) for (const s of [-1, 1]) { const z0 = gz1 - .02, z1 = mix(gz1, gz0, .52); M.tube([[s * .06 + .14, gy(z0), z0], [s * .3 + .06, gy(z1) + .006, z1]], .006, C.black, MATT, 4); M.tube([[s * .16 + .1, gy(mix(z0, z1, .35)) + .008, mix(z0, z1, .35)], [s * .36 + .02, gy(z1 - .08) + .008, z1 - .08]], .009, C.black, RUBBER, 4); }
  if (!M.q) { M.turned(-.48, .27, -1.93, [[.024, .3], [.026, -.06], [.02, -.06], [.018, .1]], 'z', C.dark, SATIN, 8); M.tube([[.5, line(.05) + .01, van ? -1.2 : -.72], [.5, line(.05) + .46, van ? -1.42 : -.98]], .0045, C.black, PLAIN, 4); M.soft(0, lamp + .002, front + .02, .08, .05, .012, .02, C.chrome, METAL); M.soft(0, S.glassR ? line(-1.9) - .06 : 1.0, -1.945, .1, .03, .01, .004, C.chrome, METAL, { b: 0 }); }
  if (S.rails) for (const s of [-1, 1]) { M.tube([[s * .55, 1.44, .02], [s * .55, 1.505, -.08], [s * .55, 1.525, -.8], [s * .55, 1.505, -1.46], [s * .55, 1.44, -1.56]], .014, C.black, PLAIN); }
  if (van) { for (const s of [-1, 1]) M.tube([[s * .84, 1.3, -1.7], [s * .85, 1.3, .1]], .012, C.plastic, PLAIN, 4); M.face([[.006, .46, -1.9335], [-.006, .46, -1.9335], [-.006, 1.7, -1.9335], [.006, 1.7, -1.9335]], C.black, MATT, [0, 1, 0], 6); for (const s of [-1, 1]) M.soft(s * .36, 1.36, -1.93, .56, .42, .02, .03, C.glass, GLASS); }
}
const this_face = (M, q, col, fin, from, g) => { const a = q[0], d = q[3]; if (Math.hypot(a[0] - d[0], a[1] - d[1], a[2] - d[2]) < 1e-5 && Math.hypot(q[1][0] - q[2][0], q[1][1] - q[2][1]) < 1e-5) return; M.face([q[0], q[1], q[2]], col, fin, from, g); M.face([q[0], q[2], q[3]], col, fin, from, g); };
/** r: how big. s: which way is out. */
function wheel(M, x, z, s, r, w, heavy = false) {
  const n = M.n(20, 12, 8), k = v => v * s, rim = r * .64; const T = (M.q === 2 ? [[rim, .5], [r, .5], [r, -.5]] : M.q ? [[rim, .5], [r * .93, .46], [r, .2], [r, -.3], [r * .85, -.5]] : [[rim, .5], [r * .86, .5], [r * .97, .4], [r, .24], [r, -.24], [r * .95, -.44], [r * .8, -.5]]).map(([a, b]) => [a, k(b * w)]); M.turned(x, r, z, s > 0 ? T.slice().reverse() : T.slice().reverse(), 'x', C.rubber, RUBBER, n, s < 0);
  if (M.q === 2) { M.turned(x, r, z, [[0, k(w * .44)], [rim, k(w * .46)]], 'x', C.alloy, SATIN, n, s > 0); return; }
  M.turned(x, r, z, [[rim * 1.02, k(w * .5)], [rim * .93, k(w * .47)], [rim * .86, k(w * .16)], [0, k(w * .14)]], 'x', heavy ? C.steel : C.dark, heavy ? SATIN : PLAIN, n, s < 0); if (!M.q) M.turned(x, r, z, [[rim * 1.03, k(w * .5)], [rim * .92, k(w * .49)]], 'x', C.alloy, SATIN, n, s < 0);
  const N = heavy ? 8 : 5; if (heavy) { M.turned(x, r, z, [[rim * .5, k(w * .16)], [rim * .4, k(w * .5)], [0, k(w * .54)]], 'x', C.steel, SATIN, M.n(14, 8, 6), s < 0); if (!M.q) for (let i = 0; i < N; i++) { const a = i / N * 6.283; M.turned(x, r + Math.cos(a) * rim * .66, z + Math.sin(a) * rim * .66, [[.022, k(w * .12)], [.022, k(w * .26)], [0, k(w * .27)]], 'x', C.dark, SATIN, 6, s < 0); } return; }
  for (let i = 0; i < N; i++) { const a = i / N * 6.283 + .3; M.at(x + k(w * .33), r, z, a, 0, 0, () => M.soft(0, rim * .5, 0, w * .16, rim * .92, rim * .27, .012, C.alloy, SATIN, { tz: .8, b: 0 })); } M.turned(x, r, z, [[rim * .28, k(w * .3)], [rim * .24, k(w * .46)], [0, k(w * .48)]], 'x', C.alloy, SATIN, M.n(12, 6, 6), s < 0);
}
function lorry(M) {
  const box = C.cream, V = [0, .5, 0]; M.soft(0, 2.35, -.62, 2.44, 2.62, 3.46, .02, box, V, { b: M.n(1, 0, 0) });
  for (const s of [-1, 1]) { const N = M.n(8, 8, 4); for (let k = 0; k <= N; k++) M.soft(s * 1.235, 2.36, -2.24 + k * (3.24 / N), .03, 2.46, .05, .01, C.steel, SATIN, { b: 0 }); for (const y of [1.09, 3.62]) M.soft(s * 1.225, y, -.62, .07, .1, 3.5, .02, C.steel, SATIN, { b: M.n(1, 0, 0) }); for (const z of [-2.34, 1.1]) M.soft(s * 1.2, 2.35, z, .1, 2.66, .1, .025, C.steel, SATIN, { b: M.n(1, 0, 0) }); M.soft(s * .58, 2.34, -2.365, 1.1, 2.44, .04, .015, C.steel, SATIN, { b: M.n(1, 0, 0) });
    if (M.q < 2) { for (const o of [.16, .42]) { M.tube([[s * o, 1.18, -2.41], [s * o, 3.52, -2.41]], .016, C.chrome, METAL); M.soft(s * o + s * .05, 2.0, -2.415, .14, .045, .03, .01, C.steel, SATIN); } for (const y of [1.4, 2.3, 3.2]) M.soft(s * 1.13, y, -2.4, .1, .09, .035, .01, C.dark, SATIN); } }
  // Chassis, tank, guards
  for (const s of [-1, 1]) M.soft(s * .42, .88, -.4, .09, .22, 4.2, .01, C.dark, PLAIN, { b: 0 }); M.soft(0, .98, -.5, 2.1, .06, 3.4, 0, C.dark, MATT, { b: 0 }); if (M.q < 2) { M.at(.96, .72, .45, 0, 0, 0, () => M.turned(0, 0, 0, [[0, -.4], [.22, -.38], [.25, -.34], [.25, .34], [.22, .38], [0, .4]], 'z', C.alloy, SATIN, M.n(16, 8, 6), false)); M.soft(-.96, .74, .45, .34, .4, .7, .05, C.dark, PLAIN); }
  for (const z of [-1.6, -.62, 1.62]) for (const s of [-1, 1]) wheel(M, s * 1.0, z, s, .5, .3, true); if (M.q < 2) for (const s of [-1, 1]) for (const [z, r] of [[-1.6, .57], [-.62, .57], [1.62, .56]]) { const n = M.n(8, 5, 3), P = (u, v) => { const a = Math.PI * (.1 + .8 * v); return [s * (.84 + .32 * u), .5 + Math.sin(a) * r, z - Math.cos(a) * r]; }; M.shell(P, 1, n, .015, C.dark, PLAIN); if (z < 0) M.soft(s * 1.0, .42, z - .575, .3, .3, .012, 0, C.black, RUBBER, { b: 0 }); }
  // The cab: rounded, with the screen let into it
  M.soft(0, 1.52, 1.72, 2.26, 1.36, 1.24, .1, C.white, PAINT, { b: M.n(3, 1, 0) }); M.soft(0, 2.58, 1.62, 2.22, .92, 1.06, .16, C.white, PAINT, { b: M.n(3, 1, 0), tz: .86, tx: .94 }); M.soft(0, 2.12, 1.66, 2.2, .3, 1.12, .03, C.white, PAINT, { b: M.n(1, 0, 0) });
  M.soft(0, 2.42, 2.13, 1.96, .72, .1, .04, C.glass, GLASS, { tilt: -.12, tx: .95 }); for (const s of [-1, 1]) { M.soft(s * 1.09, 2.4, 1.78, .05, .62, .7, .03, C.glass, GLASS, { roll: s * .05, tz: .84 }); }
  if (M.q < 2) { for (const s of [-1, 1]) { M.tube([[s * 1.08, 2.78, 2.02], [s * 1.34, 2.82, 2.2], [s * 1.34, 2.2, 2.2], [s * 1.12, 2.1, 2.05]], .014, C.black, PLAIN, 5); M.soft(s * 1.34, 2.5, 2.2, .17, .46, .06, .025, C.black, PLAIN); M.soft(s * 1.34, 2.5, 2.166, .14, .42, .01, 0, C.chrome, METAL, { b: 0 }); M.soft(s * 1.1, .74, 1.36, .24, .05, .3, .015, C.steel, SATIN); M.soft(s * 1.145, 1.72, 1.36, .03, .04, .16, .012, C.dark, PLAIN); M.tube([[s * 1.16, 1.5, 1.14], [s * 1.19, 1.52, 1.12], [s * 1.19, 2.3, 1.1], [s * 1.14, 2.32, 1.12]], .014, C.chrome, METAL, 5); for (const z of [1.2, 2.16]) if (!M.q) M.soft(s * 1.1315, 1.5, z, .004, 1.1, .01, 0, C.black, MATT, { b: 0 }); }
    for (let k = 0; k < M.n(6, 3, 0); k++) M.soft(0, 1.18 + k * M.n(.1, .22, 0), 2.36, 1.46, .035, .03, .01, C.steel, SATIN, { b: M.n(1, 0, 0), tilt: .3 }); M.soft(0, 1.86, 2.35, .34, .09, .02, .01, C.chrome, METAL); for (const s of [-.45, .15, .6]) if (!M.q) M.tube([[s, 2.09, 2.2], [s + .34, 2.42, 2.175]], .009, C.black, MATT, 4);
    M.soft(0, 2.85, 2.2, 1.96, .035, .3, .012, C.dark, PLAIN, { tilt: .22 }); for (const o of [-.8, -.27, .27, .8]) M.soft(o, 3.06, 1.9, .12, .05, .08, .02, C.amber, LENS); }
  M.soft(0, 1.42, 2.335, 1.5, .62, .04, .02, C.black, MATT); M.soft(0, .72, 2.33, 2.3, .36, .2, .06, C.dark, PLAIN); for (const s of [-1, 1]) { M.soft(s * .86, .76, 2.42, .4, .2, .05, .03, C.lens, LENS); if (M.q < 2) M.soft(s * 1.1, .76, 2.39, .08, .18, .08, .02, C.amber, LENS); M.soft(s * .96, .72, -2.36, .36, .14, .05, .02, C.red, LENS); } M.soft(0, .62, -2.32, 2.2, .1, .08, .02, C.dark, PLAIN); M.soft(0, .6, 2.44, .48, .11, .012, 0, C.plate, PLAIN, { b: 0 }); M.soft(0, .75, -2.36, .48, .11, .012, 0, C.plate, PLAIN, { b: 0 });
}

/* ═════════════════════════════ FURNITURE ═════════════════════════════ */
/** A dining chair: two pressed shells on bent tube. It faces its table, which is towards -z. */
function chair(M) {
  const nu = M.n(8, 4, 1), nv = M.n(8, 3, 1), W = .43; M.shell((u, v) => { const x = (u - .5) * W * (1 - .1 * v), z = mix(-.205, .2, v), e = (u * 2 - 1) ** 2; return [x, .452 + e * .014 - .02 * Math.sin(v * Math.PI) - Math.max(0, .14 - v) ** 2 * 2.2, z]; }, nu, nv, .016, C.teal, HIDE, C.tealD);
  M.shell((u, v) => { const e = (u * 2 - 1) ** 2, w = W * (1 - .16 * (v * 2 - 1) ** 4), y = mix(.6, .87, v); return [(u - .5) * w, y - e * .012 * (v > .5 ? 1 : -1), .235 + (y - .6) * .22 - e * .045]; }, nu, M.n(6, 2, 1), .016, C.teal, HIDE, C.tealD);
  const r = .0115; for (const s of [-1, 1]) { M.tube([[s * .2, .012, -.2], [s * .175, .43, -.17], [s * .175, .43, .16], [s * .185, .88 - .07, .285]], r, C.chrome, METAL, M.n(7, 5, 3), .06); M.tube([[s * .175, .425, .1], [s * .205, .012, .24]], r, C.chrome, METAL, M.n(7, 5, 3)); if (!M.q) { for (const [x, z] of [[s * .2, -.2], [s * .205, .24]]) M.turned(x, .012, z, [[.017, -.012], [.017, .014], [.012, .018]], 'y', C.black, RUBBER, 7); for (const y of [.66, .78]) M.turned(s * .15, y, .235 + (y - .6) * .22 - .012 - .02, [[0, -.004], [.009, 0]], 'z', C.chrome, METAL, 6, true); } }
  if (M.q < 2) M.tube([[-.18, .415, -.1], [.18, .415, -.1]], r * .9, C.chrome, METAL);
}
function table(M) {
  if (M.q === 2) { M.turned(0, .74, 0, [[.46, -.022], [.462, .016], [0, .016]], 'y', C.top, WOOD, 9); M.turned(0, 0, 0, [[.036, .02], [.036, .73]], 'y', C.chrome, METAL, 4); M.turned(0, 0, 0, [[.265, .01], [0, .07]], 'y', C.steel, SATIN, 7); return; }
  const n = M.n(30, 16, 9); M.turned(0, .74, 0, [[0, -.022], [.435, -.022], [.455, -.016], [.462, 0], [.458, .012], [.44, .016], [0, .016]], 'y', C.top, WOOD, n); if (M.q < 2) M.turned(0, .74, 0, [[.4635, -.012], [.4665, -.006], [.4665, .004], [.4635, .009]], 'y', C.chrome, METAL, n);
  M.turned(0, 0, 0, [[.034, .06], [.034, .66], [.08, .7], [.13, .718]], 'y', C.chrome, METAL, M.n(14, 8, 5)); M.turned(0, 0, 0, [[.265, 0], [.265, .012], [.235, .026], [.12, .046], [.05, .075], [.034, .1]], 'y', C.steel, SATIN, M.n(26, 14, 8));
}
function tray(M) {
  const w = .36, d = .26; M.soft(0, .008, 0, w, .008, d, .003, C.edge, WOOD, { b: 0 }); for (const s of [-1, 1]) { M.soft(0, .018, s * d / 2, w, .022, .012, .005, C.edge, WOOD, { b: M.n(1, 0, 0) }); M.soft(s * w / 2, .018, 0, .012, .022, d, .005, C.edge, WOOD, { b: M.n(1, 0, 0) }); }
  M.turned(-.07, .013, .01, [[0, 0], [.05, .002], [.082, .012], [.084, .015], [.05, .007], [0, .005]], 'y', C.paper, LENS, M.n(18, 10, 6)); cup(M, .1, .013, -.05); if (!M.q) { M.at(-.07, .021, .01, 0, .6, 0, () => { M.soft(0, .006, 0, .07, .014, .04, .006, C.brown, MATT); }); M.at(.1, .016, .075, 0, .2, 0, () => M.soft(0, 0, 0, .11, .003, .014, .001, C.chrome, METAL, { b: 0 })); }
}
function cup(M, x, y, z) { M.turned(x, y, z, [[0, .001], [.026, 0], [.034, .02], [.038, .075], [.035, .075], [.031, .055], [0, .054]], 'y', C.paper, LENS, M.n(14, 8, 6)); if (M.q < 2) M.tube([[x + .034, y + .06, z], [x + .062, y + .055, z], [x + .058, y + .022, z], [x + .033, y + .02, z]], .005, C.paper, LENS, 5, .02); }
/** A lounge bench for three. Its back is at +z. */
function sofa(M) {
  const W = 2.08; M.soft(0, .1, .02, W - .16, .1, .5, .01, C.black, MATT, { b: 0 }); M.soft(0, .24, 0, W, .2, .6, .04, C.sofaD, CLOTH, { b: M.n(2, 1, 0) }); for (const q of [-.63, 0, .63]) { M.soft(q, .425, -.05, .625, .17, .56, .055, C.sofa, CLOTH, { puff: .022 }); M.soft(q, .665, .2, .625, .44, .17, .06, C.sofa, CLOTH, { puff: .026, tilt: .16 }); if (!M.q) { for (const [h, d, y] of [[.3, -.32, .488]]) M.tube([[q - h, y, d + .02], [q + h, y, d + .02]], .009, C.sofaD, CLOTH, 5); for (const x of [-.14, .14]) M.turned(q + x, .7, .098, [[0, -.012], [.016, -.004], [.018, .004]], 'z', C.sofaD, CLOTH, 8, false); } }
  M.soft(0, .57, .295, W, .7, .1, .045, C.sofaD, CLOTH, { tilt: .1 }); M.soft(0, .905, .3, W + .02, .07, .15, .034, C.sofa, CLOTH, { b: M.n(3, 1, 0) }); for (const s of [-1, 1]) { M.soft(s * 1.0, .38, 0, .17, .5, .66, .06, C.sofa, CLOTH, { b: M.n(2, 1, 0) }); M.at(s * 1.0, .63, 0, 0, 0, 0, () => M.turned(0, 0, 0, [[0, -.345], [.06, -.34], [.082, -.31], [.082, .3], [.06, .33], [0, .335]], 'z', C.sofa, CLOTH, M.n(14, 8, 5))); if (!M.q) M.turned(s * 1.0, .63, -.342, [[.052, 0], [.03, -.007], [0, -.009]], 'z', C.sofaD, CLOTH, 12, true); }
}
function lowTable(M) {
  M.soft(0, .5, 0, 1, .036, .46, .016, C.wood, WOOD, { b: M.n(2, 1, 0) }); if (M.q < 2) for (const s of [-1, 1]) { M.soft(0, .5, s * .231, .94, .018, .006, .002, C.chrome, METAL, { b: 0 }); M.soft(s * .501, .5, 0, .006, .018, .4, .002, C.chrome, METAL, { b: 0 }); }
  for (const s of [-1, 1]) { M.turned(s * .3, 0, 0, [[.13, 0], [.13, .012], [.06, .03], [.024, .06], [.024, .44], [.06, .482]], 'y', C.chrome, METAL, M.n(14, 8, 5)); } if (M.q < 2) M.tube([[-.3, .2, 0], [.3, .2, 0]], .014, C.chrome, METAL);
}
/** A reclining seat. It faces +z; people sit in it at exactly this height (bodies.js). The cloth is dyed when it is put down. */
function recliner(M) {
  if (M.q === 2) { M.soft(0, .37, .01, .53, .2, .5, 0, C.white, DYED); M.at(0, .42, -.27, -.16, 0, 0, () => { M.soft(0, .42, -.01, .5, .86, .14, 0, C.white, DYED, { tx: .85, skip: '-y' }); M.soft(0, .802, .046, .27, .152, .1, 0, C.linen, CLOTH, { skip: '-z-y' }); }); for (const s of [-1, 1]) M.soft(s * .315, .5, 0, .06, .22, .4, 0, C.dark, PLAIN, { skip: '-y' }); M.soft(0, .14, 0, .4, .27, .3, 0, C.dark, SATIN, { skip: '-y+y' }); return; }
  M.soft(0, .405, .02, .53, .13, .5, .05, C.white, DYED, { puff: .012 }); M.soft(0, .315, 0, .5, .07, .46, .02, C.plastic, PLAIN, { b: M.n(1, 0, 0) });
  M.at(0, .42, -.27, -.16, 0, 0, () => {                                                         // the back, all of it leaning together
    M.soft(0, .37, 0, .5, .76, .1, .045, C.white, DYED, { puff: .01, tx: .9 }); M.soft(0, .36, -.055, .47, .74, .035, .016, C.plastic, PLAIN, { b: M.n(1, 0, 0), tx: .9 }); for (const s of [-1, 1]) M.soft(s * .222, .36, .035, .075, .6, .075, .034, C.white, DYED, { tx: .85, b: M.n(2, 0, 0) }); M.soft(0, .14, .042, .36, .2, .06, .028, C.white, DYED, { puff: .008, b: M.n(2, 0, 0) }); M.soft(0, .775, .022, .39, .19, .115, .05, C.white, DYED, { puff: .008 });
    if (M.q < 2) { M.soft(0, .802, .046, .27, .152, .1, .03, C.linen, CLOTH, { b: M.n(2, 0, 0) }); M.soft(0, .3, -.078, .4, .24, .018, .008, C.dark, CLOTH, { b: 0 }); if (!M.q) { M.tube([[-.19, .42, -.086], [.19, .42, -.086]], .006, C.steel, SATIN, 5); M.soft(0, .53, -.082, .36, .2, .016, .012, C.plastic, PLAIN); M.soft(0, .625, -.092, .05, .02, .012, .004, C.black, PLAIN); for (const y of [.27, .5]) M.tube([[-.2, y, .06], [.2, y, .06]], .0045, C.dark, CLOTH, 4); } }
  });
  for (const s of [-1, 1]) { M.soft(s * .315, .585, .0, .062, .045, .42, .02, C.dark, HIDE, { b: M.n(2, 0, 0) }); if (M.q < 2) { M.soft(s * .315, .45, -.02, .034, .25, .3, .014, C.plastic, PLAIN, { b: M.n(1, 0, 0), tz: 1.2 }); if (!M.q) M.soft(s * .315, .56, .17, .03, .018, .026, .006, C.chrome, METAL, { b: 1 }); } }
  if (M.q) { for (const s of M.n([], [-1, 1], [0])) for (const z of [-1, 1]) M.soft(s * .2, .16, z * .16, .03, .28, .03, 0, C.steel, SATIN, { tilt: z * .28 }); for (const s of M.n([], [-1, 1], [0])) M.soft(s * .2, .016, 0, .06, .02, .5, 0, C.dark, SATIN); }
  else for (const s of [-1, 1]) { M.tube([[s * .2, .29, .12], [s * .2, .03, .2]], .017, C.steel, SATIN); M.tube([[s * .2, .29, -.12], [s * .2, .03, -.2]], .017, C.steel, SATIN); M.soft(s * .2, .016, 0, .06, .02, .5, .008, C.dark, SATIN, { b: M.n(1, 0, 0) }); } if (!M.q) M.tube([[-.2, .12, -.17], [-.2, .13, -.34], [.2, .13, -.34], [.2, .12, -.17]], .011, C.steel, SATIN, 5);
}
/** Something for the journey. The glass is at +z. */
function machine(M) {
  M.soft(0, .95, -.01, .86, 1.8, .7, .045, C.white, [1, .4, 0], { b: M.n(3, 1, 0) }); M.soft(0, .045, 0, .78, .09, .6, 0, C.black, MATT, { b: 0 }); M.soft(0, 1.74, .345, .78, .17, .03, .014, C.cream, GLOW); if (!M.q) for (let k = -2; k <= 2; k++) M.soft(k * .11, 1.74, .362, .07, .07, .004, 0, C.red, PLAIN, { b: 0 });
  M.soft(-.11, 1.1, .33, .56, 1.04, .03, .015, C.dark, SATIN); M.soft(-.11, 1.1, .342, .5, .98, .018, .008, C.under, MATT, { b: 0 }); if (M.q < 2) { const N = 5; for (let r = 0; r < N; r++) { const y = .68 + r * .19; M.soft(-.11, y, .356, .48, .012, .02, 0, C.steel, SATIN, { b: 0 }); for (let k = 0; k < 5; k++) { if ((r * 7 + k * 3) % 11 < 3) continue; const c = [C.red, C.teal, C.amber, C.paper, C.wood][(r * 2 + k) % 5]; if (r < 2 && !M.q) M.turned(-.3 + k * .095, y + .006, .358, [[0, 0], [.024, 0], [.026, .004], [.026, .1], [.02, .108], [0, .108]], 'y', c, LENS, 8); else M.soft(-.3 + k * .095, y + .066, .358, .062, .11, .02, .008, c, PLAIN, { b: M.n(1, 0, 0) }); } } }
  M.soft(.285, 1.24, .345, .15, .5, .03, .012, C.dark, PLAIN); if (M.q < 2) { M.soft(.285, 1.41, .363, .1, .05, .006, 0, C.teal, GLOW, { b: 0 }); if (!M.q) for (let r = 0; r < 4; r++) for (let k = 0; k < 3; k++) M.soft(.25 + k * .035, 1.34 - r * .035, .363, .024, .024, .008, .003, C.steel, SATIN, { b: 0 }); M.soft(.285, 1.12, .362, .07, .012, .008, 0, C.black, MATT, { b: 0 }); M.soft(.285, 1.06, .366, .08, .05, .014, .006, C.chrome, METAL); }
  M.soft(-.11, .33, .34, .5, .2, .03, .015, C.black, MATT); M.soft(-.11, .345, .358, .46, .15, .012, .005, C.plastic, PLAIN, { tilt: -.12 }); if (!M.q) for (let k = 0; k < 5; k++) M.soft(.27, .22 + k * .03, .345, .16, .01, .012, 0, C.black, MATT, { b: 0 });
}
const MAKE = { hatch: M => car(M, 'hatch'), saloon: M => car(M, 'saloon'), estate: M => car(M, 'estate'), van: M => car(M, 'van'), lorry, chair, table, tray, cup: M => cup(M, 0, 0, 0), sofa, lowTable, recliner, machine };
/** How near for all of it, and how far for most of it (metres). */
const NEAR = { hatch: [7, 17], saloon: [7, 17], estate: [7, 17], van: [7, 17], lorry: [8, 20], chair: [5, 12], table: [6, 14], tray: [4, 9], cup: [4, 9], sofa: [6, 15], lowTable: [5, 13], recliner: [4.6, 11], machine: [5, 14] };
const BUILT = {};
export const models = name => BUILT[name] ||= [0, 1, 2].map(q => { const M = new Mould(q); MAKE[name](M); return M.finish(); });

let MAT = null;
/** One material for all of it: what each part is made of is written into the part. */
export function furnitureMaterial() {
  if (MAT) return MAT; MAT = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 1 });
  return patchLit(MAT, {
    mirror: 1.5, key: 'furn',
    extraVertex: sh => { sh.vertexShader = 'attribute vec4 aCol, aFin; varying vec3 vFin, vOP; varying float vSeed;\n' + sh.vertexShader.replace('#include <color_vertex>', 'vColor = aCol.rgb*aCol.rgb;\n#ifdef USE_INSTANCING_COLOR\nvColor *= mix(vec3(1.), instanceColor.xyz, aFin.x);\n#endif').replace('#include <begin_vertex>', '#include <begin_vertex>\nvFin = vec3(aFin.xy, aFin.z*15.9375); vOP = position; vSeed = 0.;\n#ifdef USE_INSTANCING\nvSeed = fract(dot(instanceMatrix[3].xz, vec2(.371, .617)));\n#endif'); },
    extraFragment: sh => {
      sh.fragmentShader = `varying vec3 vFin, vOP; varying float vSeed;
        float f31(vec3 p){ p = fract(p*vec3(.1031,.11369,.13787)); p += dot(p, p.yzx+19.19); return fract((p.x+p.y)*p.z); }
        float fn(vec3 x){ vec3 i=floor(x), f=fract(x); f=f*f*(3.-2.*f); return mix(mix(mix(f31(i),f31(i+vec3(1,0,0)),f.x),mix(f31(i+vec3(0,1,0)),f31(i+vec3(1,1,0)),f.x),f.y),mix(mix(f31(i+vec3(0,0,1)),f31(i+vec3(1,0,1)),f.x),mix(f31(i+vec3(0,1,1)),f31(i+vec3(1,1,1)),f.x),f.y),f.z); }
      ` + sh.fragmentShader
        .replace('#include <color_fragment>', `#include <color_fragment>
          float fk = floor(vFin.z + .5), isCloth = fk == 1. ? 1. : 0., isMetal = fk == 2. ? 1. : 0., isPaint = fk == 3. ? 1. : 0., isLit = fk == 4. ? 1. : 0.; vec3 fp = vOP + vSeed*17.; float blot = fn(fp*5.), fine = fn(fp*vec3(42.,42.,42.));
          diffuseColor.rgb *= .86 + .22*blot;
          diffuseColor.rgb *= 1. - isCloth*(.24*fn(fp*vec3(210.,210.,210.)) + .2*smoothstep(.5,.85,fn(fp*3.1)));                                  // the nap of it, and where it has been sat on
          float muck = isPaint*(smoothstep(.62,.18,vOP.y + .22*(blot-.5))*.85 + .16*smoothstep(.55,.9,fine)*blot);                                // salt and road, from the sills up
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.085,.075,.062), muck*.8); float rust = (isPaint + isMetal*.35)*smoothstep(.8,1.02,fn(fp*vec3(7.,10.,7.))*.8 + fn(fp*vec3(38.,52.,38.))*.26 + .16*smoothstep(.5,.22,vOP.y)); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.052,.021,.01)*(.5+fine), rust*.9);`)
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(vFin.y + muck*.6 + rust*.6 + (blot-.5)*.14*(1.-isCloth), .05, 1.);')
        .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = (isMetal*.55 + isPaint*.28)*(1.-rust)*(1.-muck*.8);')
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += isLit*step(.62, vSeed)*vColor*.42*(.82 + .18*step(.12, fract(uTime*(1.3+vSeed)*.7)));')
        .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
          if (isCloth > .5) { vec3 sp = -vViewPosition, sx = dFdx(sp), sy = dFdy(sp); float hh = fn(vOP*260.)*.0007 + fn(vOP*vec3(17.,11.,17.) + vSeed*9.)*.0035; vec2 dH = vec2(dFdx(hh), dFdy(hh)); vec3 r1 = cross(sy, normal), r2 = cross(normal, sx); float det = dot(sx, r1)*faceDirection; vec3 gr = sign(det)*(dH.x*r1 + dH.y*r2); normal = normalize(abs(det)*normal - gr); }`);
    }
  });
}

/** Everything aboard that is one of many. */
export class Furniture {
  constructor(cells) { this.cells = cells; this.kinds = new Map(); this.meshes = []; this.q = new THREE.Quaternion(); this.e = new THREE.Euler(0, 0, 0, 'YXZ'); this.p = new THREE.Vector3(); this.s = new THREE.Vector3(1, 1, 1); }
  /** Stand one in this cell. tint: what it is painted or dyed, [r, g, b]. */
  put(name, id, x, y, z, yaw = 0, { rx = 0, rz = 0, tint = null } = {}) {
    let K = this.kinds.get(name); if (!K) this.kinds.set(name, K = { name, n: 0, by: new Map(), at: [], tint: [], id: [] }); let L = K.by.get(id); if (!L) K.by.set(id, L = []); L.push(K.n); K.id.push(id); K.at.push(new THREE.Matrix4().compose(this.p.set(x, y, z), this.q.setFromEuler(this.e.set(rx, yaw, rz)), this.s)); K.tint.push(tint || C.white); K.n++;
  }
  /** Once the deck is laid out. Returns the meshes. */
  build(sight) {
    for (const K of this.kinds.values()) {
      const G = models(K.name); K.box = G[0].boundingBox || (G[0].computeBoundingBox(), G[0].boundingBox); const v = this.p; for (let i = 0; i < K.n; i++) for (let k = 0; k < 8; k++) { v.set(k & 1 ? K.box.max.x : K.box.min.x, k & 2 ? K.box.max.y : K.box.min.y, k & 4 ? K.box.max.z : K.box.min.z).applyMatrix4(K.at[i]); sight.hold(K.id[i], v.x, v.y, v.z); }
      K.lod = G.map(g => { const m = new THREE.InstancedMesh(g, furnitureMaterial(), K.n); m.count = 0; m.visible = false; m.frustumCulled = false; m.receiveShadow = true; m.castShadow = K.name !== 'cup' && K.name !== 'tray'; m.onBeforeShadow = () => { m.count = m.near; }; m.onAfterShadow = () => { m.count = m.all; }; m.renderOrder = -5; m.matrixAutoUpdate = false; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(K.n * 3), 3).setUsage(THREE.DynamicDrawUsage); this.meshes.push(m); return m; }); K.was = [-1, -1, -1];
    } return this.meshes;
  }
  /** cells: the ones in the picture, nearest first. */
  show(cells, lit, x, z, k = 1) {
    for (const K of this.kinds.values()) {
      const c = [0, 0, 0], h = [0, 0, 0], s = [0, 0, 0], [a, b] = NEAR[K.name], A = (a * k) ** 2, B = (b * k) ** 2; for (let g = 0; g < cells.length; g++) { const id = cells[g]; if (g === lit) for (let q = 0; q < 3; q++) s[q] = c[q]; const L = K.by.get(id); if (L) for (const i of L) { const e = K.at[i].elements, d = (e[12] - x) ** 2 + (e[14] - z) ** 2, q = d < A ? 0 : d < B ? 1 : 2, m = K.lod[q], j = c[q]++; m.instanceMatrix.array.set(e, j * 16); m.instanceColor.array.set(K.tint[i], j * 3); h[q] = (h[q] * 31 + i + 1) | 0; } }
      if (lit >= cells.length) for (let q = 0; q < 3; q++) s[q] = c[q];
      K.lod.forEach((m, q) => { m.all = m.count = c[q]; m.near = s[q]; m.visible = c[q] > 0; if (!c[q] || h[q] === K.was[q]) return; K.was[q] = h[q]; for (const [t, w] of [[m.instanceMatrix, 16], [m.instanceColor, 3]]) { t.clearUpdateRanges(); t.addUpdateRange(0, c[q] * w); t.needsUpdate = true; } });
    }
  }
  dispose() { for (const m of this.meshes) m.dispose(); this.meshes.length = 0; }
}
