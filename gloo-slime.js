// ═══════════════════════════════════════════════════════════════════════════════
// SLIME THAT HAS LEFT THE BODY
//
//   SlimeWebs    ropes and films slung between its limbs, drips growing off its fingers.
//                Verlet particles: they have weight, they swing, thin as they stretch,
//                part, hang, and find each other again. Left alone they sag and settle.
//   GlueStrands  what still joins a hand or foot to the surface it has just let go of
//   GlueDrips    beads in free fall
//   Residue      prints and smears on floor, wall and ceiling, which run, thin and dry
// ═══════════════════════════════════════════════════════════════════════════════
import * as THREE from 'three';
import { SHARED } from './ferry-materials.js';
import { JOINTS, B, ARMS } from './gloo-body.js';
import { slimeMaterial, residueMaterial } from './gloo-skin.js';
import { clamp, lerp } from './sculpt.js';

const V = new THREE.Vector3(), rnd = (a, b) => a + Math.random() * (b - a);
let MAT = null; const slimeMat = () => (MAT ||= slimeMaterial());

/* ═════════════════════════════ A MESH OF TUBES ═════════════════════════════ */
// Polylines in, one draw call out. Shared by everything stringy.
class Tubes {
  constructor(scene, rings, films = 0, sides = 5) {
    this.S = sides; this.R = rings; this.F = films; const n = rings * sides + films * 4;
    this.p = new Float32Array(n * 3); this.nn = new Float32Array(n * 3); this.f = new Float32Array(n); this.ix = new Uint16Array(rings * sides * 6 + films * 6);
    const g = this.geo = new THREE.BufferGeometry(), dyn = (a, s) => new THREE.BufferAttribute(a, s).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('position', dyn(this.p, 3)); g.setAttribute('normal', dyn(this.nn, 3)); g.setAttribute('aFat', dyn(this.f, 1)); g.setIndex(dyn(this.ix, 1));
    this.mesh = new THREE.Mesh(g, slimeMat()); this.mesh.frustumCulled = false; this.mesh.visible = false; this.mesh.renderOrder = 3; scene.add(this.mesh); this.begin();
  }
  begin() { this.v = 0; this.i = 0; }
  /** P: flat xyz of n points; rad(i): radius at each; fat: 0..1, how thick it reads. */
  tube(P, n, rad, fat) {
    const S = this.S, p = this.p, q = this.nn, base = this.v; if (base + n * S > this.R * S) return;
    let ux = 0, uy = 0, uz = 0;
    for (let i = 0; i < n; i++) {
      const a = Math.max(0, i - 1) * 3, b = Math.min(n - 1, i + 1) * 3; let tx = P[b] - P[a], ty = P[b + 1] - P[a + 1], tz = P[b + 2] - P[a + 2]; const l = Math.hypot(tx, ty, tz) || 1; tx /= l; ty /= l; tz /= l;
      if (!i) { if (Math.abs(ty) < .9) { ux = tz; uy = 0; uz = -tx; } else { ux = 1; uy = 0; uz = 0; } }
      const d = ux * tx + uy * ty + uz * tz; ux -= tx * d; uy -= ty * d; uz -= tz * d; const m = Math.hypot(ux, uy, uz) || 1; ux /= m; uy /= m; uz /= m;
      const wx = ty * uz - tz * uy, wy = tz * ux - tx * uz, wz = tx * uy - ty * ux, r = rad(i), ft = clamp(fat * r / .013, .16, 1);
      for (let s = 0; s < S; s++) { const c = COS[s], e = SIN[s], o = this.v * 3, nx = ux * c + wx * e, ny = uy * c + wy * e, nz = uz * c + wz * e; p[o] = P[i * 3] + nx * r; p[o + 1] = P[i * 3 + 1] + ny * r; p[o + 2] = P[i * 3 + 2] + nz * r; q[o] = nx; q[o + 1] = ny; q[o + 2] = nz; this.f[this.v++] = ft; }
    }
    for (let i = 0; i < n - 1; i++) for (let s = 0; s < S; s++) { const a = base + i * S + s, b = base + i * S + (s + 1) % S; this.ix[this.i++] = a; this.ix[this.i++] = b; this.ix[this.i++] = a + S; this.ix[this.i++] = b; this.ix[this.i++] = b + S; this.ix[this.i++] = a + S; }
  }
  /** A scrap of film between two short edges. */
  film(a, b, c, d, fa, fc) {
    if (this.v + 4 > this.f.length) return; const o = this.v * 3, p = this.p, ux = c[0] - a[0], uy = c[1] - a[1], uz = c[2] - a[2], vx = d[0] - b[0], vy = d[1] - b[1], vz = d[2] - b[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = Math.hypot(nx, ny, nz); if (l < 1e-9) return; nx /= l; ny /= l; nz /= l;
    [a, b, c, d].forEach((q, i) => { p[o + i * 3] = q[0]; p[o + i * 3 + 1] = q[1]; p[o + i * 3 + 2] = q[2]; this.nn[o + i * 3] = nx; this.nn[o + i * 3 + 1] = ny; this.nn[o + i * 3 + 2] = nz; this.f[this.v + i] = 2 + (i < 2 ? fa : fc); });
    const v = this.v; this.ix[this.i++] = v; this.ix[this.i++] = v + 1; this.ix[this.i++] = v + 2; this.ix[this.i++] = v + 1; this.ix[this.i++] = v + 3; this.ix[this.i++] = v + 2; this.v += 4;
  }
  end() {
    this.mesh.visible = this.i > 0; if (!this.i) return; const A = this.geo.attributes; this.geo.setDrawRange(0, this.i);
    for (const [a, n] of [[A.position, this.v * 3], [A.normal, this.v * 3], [A.aFat, this.v], [this.geo.index, this.i]]) { a.clearUpdateRanges(); a.addUpdateRange(0, n); a.needsUpdate = true; }
  }
}
const COS = [], SIN = []; for (let s = 0; s < 5; s++) { COS.push(Math.cos(s / 5 * 6.2832)); SIN.push(Math.sin(s / 5 * 6.2832)); }

/* ═════════════════════════════ WEBS ═════════════════════════════ */
const tip = (arm, f, t = 1) => { const q = ARMS.find(a => a.id === arm).frame.fingers[f]; return [lerp(q[1][0], q[3][0], t), lerp(q[1][1], q[3][1], t), lerp(q[1][2], q[3][2], t)]; };
const along = (id, seg, t, dx = 0, dy = 0, dz = 0) => { const p = ARMS.find(a => a.id === id).p, a = p[seg], b = p[seg + 1]; return [lerp(a[0], b[0], t) + dx, lerp(a[1], b[1], t) + dy, lerp(a[2], b[2], t) + dz]; };
// [bone, point] → [bone, point], thickness, sag, extra roots beside either end: [which end, bone, point], drips at these beads
const WEBS = [
  { a: ['topSh', along('top', 0, .34, .01, -.05, .02)], b: ['topEl', along('top', 1, .72, -.03, -.01, .02)], r: .0149, sag: 1.05, forks: [[0, 'chest', [.2, 1.8, .03]], [0, 'topSh', along('top', 0, .62, .01, -.045, .02)], [1, 'topEl', along('top', 1, .5, -.034, -.01, .02)], [1, 'topEl', along('top', 1, .93, -.02, 0, .02)]], drips: [4] },
  { a: ['topG0', tip('top', 0)], b: ['midEl', along('mid', 1, .42, 0, .03, 0)], r: .0063, sag: 1.03, forks: [[1, 'midEl', along('mid', 1, .7, 0, .026, 0)]], drips: [5] },
  { a: ['topG2', tip('top', 2, .9)], b: ['midHd', along('mid', 1, 1, .02, .03, 0)], r: .0046, sag: 1.02, forks: [], drips: [] },
  { a: ['midG0', tip('mid', 0)], b: ['lowEl', along('low', 1, .5, .01, .02, 0)], r: .0073, sag: 1.06, forks: [[1, 'lowEl', along('low', 1, .85, .01, .02, 0)]], drips: [6] },
  { a: ['lowG1', tip('low', 1)], b: ['legLHip', [.225, .84, .06]], r: .0063, sag: 1.1, forks: [[1, 'legLHip', [.225, .75, .06]]], drips: [5] },
  { a: ['midSh', along('mid', 0, .3, 0, .035, .01)], b: ['chest', [.165, 1.745, -.01]], r: .0101, sag: 1.05, forks: [], drips: [4] },
  { a: ['bigSh', along('big', 0, .42, .07, 0, .02)], b: ['flab', [-.265, 1.5, .03]], r: .0149, sag: 1.08, forks: [[0, 'bigSh', along('big', 0, .62, .06, 0, .02)], [1, 'flab', [-.255, 1.58, .06]]], drips: [4] },
  { a: ['bigEl', along('big', 1, .3, .055, 0, .02)], b: ['legRHip', [-.235, .93, .04]], r: .0136, sag: 1.14, forks: [[0, 'bigEl', along('big', 1, .5, .05, 0, .02)], [1, 'legRHip', [-.24, .84, .05]]], drips: [4, 3] },
  { a: ['bigG0', tip('big', 0, .5)], b: ['legRKn', [-.21, .5, .02]], r: .0109, sag: 1.08, forks: [[1, 'legRKn', [-.2, .4, .02]]], drips: [4] },
  { a: ['bigG1', tip('big', 1, .3)], b: ['bigG2', tip('big', 2, .3)], r: .0066, sag: 1.5, n: 6, forks: [], drips: [3] },
  { a: ['bigG3', tip('big', 3, .3)], b: ['bigG4', tip('big', 4, .3)], r: .0053, sag: 1.6, n: 6, forks: [], drips: [] }
];
// Things that only hang: bone, point, how long it gets, thickness
const DRIPS = [
  ...[1, 2, 3, 4].map(i => ['bigG' + i, tip('big', i), i === 2 ? .34 : .13, .0052]), ['bigG0', tip('big', 0), .14, .0065],
  ...[1, 3].map(i => ['topG' + i, tip('top', i), .15, .0055]), ...[2, 3].map(i => ['midG' + i, tip('mid', i), .14, .0052]), ['lowG2', tip('low', 2), .1, .0043],
  ['jaw', [-.045, 2.0, .15], .16, .0052], ['jaw', [-.005, 2.0, .15], .09, .0043], ['flab', [-.13, 1.395, .09], .13, .0061], ['bigEl', along('big', 0, 1, -.02, -.07, -.02), .13, .0065], ['pelvis', [.04, .98, .06], .2, .0065], ['legLHip', [.21, .68, -.03], .12, .0052]
];
const STEP = 1 / 60, G = 9.8;

export class SlimeWebs {
  constructor(scene, rig, { lite = false } = {}) {
    this.rig = rig; this.lite = lite; this.P = []; this.O = []; this.pins = []; this.links = []; this.webs = []; this.hang = []; this.acc = 0; this.age = 0; this.cold = true; this.moving = 0;
    const node = () => { this.P.push(0, 0, 0); this.O.push(0, 0, 0); return this.P.length / 3 - 1; };
    const pin = ([bone, at]) => { const j = JOINTS[B[bone]], i = node(); this.pins.push({ i, bone: rig.bones[B[bone]], o: new THREE.Vector3(at[0] - j[2], at[1] - j[3], at[2] - j[4]) }); return i; };
    const link = (a, b, rest) => { const l = { a, b, rest, r0: rest, on: true }; this.links.push(l); return l; };
    const D = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
    WEBS.forEach((w, k) => {
      if (lite && (k === 2 || k === 10)) return;
      const n = w.n || 9, len = D(w.a[1], w.b[1]) * w.sag, ids = [pin(w.a)], L = []; for (let i = 1; i < n - 1; i++) ids.push(node()); ids.push(pin(w.b)); for (let i = 0; i < n - 1; i++) L.push(link(ids[i], ids[i + 1], len / (n - 1)));
      const forks = lite ? [] : w.forks.map(([end, bone, at]) => { const at0 = end ? n - 4 : 3, root = pin([bone, at]), m1 = node(), m2 = node(), l = D(at, end ? w.b[1] : w.a[1]) * .62 + .02, f = [root, m1, m2, ids[at0]]; for (let i = 0; i < 3; i++) link(f[i], f[i + 1], l / 3 + len / (n - 1) * .55); return { ids: f, end, at: at0 }; });
      const web = { ids, L, len, r: w.r, forks, n, broke: -1, t: rnd(0, 3), limit: rnd(1.75, 2.35), mend: 0 }; this.webs.push(web);
      for (const d of w.drips) this.droop(ids[Math.min(d, n - 2)], rnd(.05, .12), w.r * .62, web);
    });
    for (const [bone, at, len, r] of DRIPS) this.droop(pin([bone, at]), len, r, null);
    this.N = this.P.length / 3; this.P = new Float32Array(this.P); this.O = new Float32Array(this.O); this.free = new Uint8Array(this.N).fill(1); for (const p of this.pins) this.free[p.i] = 0;
    this.up = lite ? 1 : 2; this.buf = new Float32Array(9 * 3 * 3);
    this.tubes = new Tubes(scene, this.webs.reduce((s, w) => s + (w.n * this.up + 2) + w.forks.length * 5, 0) + this.hang.length * 6, lite ? 0 : 60);
  }
  /** A drip: three beads on a thread. It fills, lengthens, lets go and starts again. */
  droop(from, len, r, web) {
    const ids = [from], L = []; for (let i = 0; i < 3; i++) { this.P.push(0, 0, 0); this.O.push(0, 0, 0); ids.push(this.P.length / 3 - 1); const l = { a: ids[i], b: ids[i + 1], rest: len / 6, r0: len / 3, on: true }; this.links.push(l); L.push(l); }
    this.hang.push({ ids, L, len, r, web, fill: Math.random(), rate: rnd(.07, .2) });
  }
  hide() { this.cold = true; this.tubes.mesh.visible = false; }

  update(dt, { drips, floor = 0, show = 1 } = {}) {
    const P = this.P, O = this.O; if (show < .02) { this.hide(); return; }
    // Anchors ride the bones
    let sweep = 0;
    for (const p of this.pins) { V.copy(p.o).applyMatrix4(p.bone.matrixWorld); const i = p.i * 3; sweep = Math.max(sweep, Math.abs(V.x - P[i]) + Math.abs(V.z - P[i + 2])); p.x = V.x; p.y = V.y; p.z = V.z; p.fx = P[i]; p.fy = P[i + 1]; p.fz = P[i + 2]; }
    if (this.cold || sweep > 1.6) this.lay();
    this.moving = lerp(this.moving, clamp(sweep / Math.max(dt, .004) / 1.6, 0, 1), Math.min(1, dt * 3));
    this.acc = Math.min(this.acc + dt, STEP * 3); const steps = Math.floor(this.acc / STEP); this.acc -= steps * STEP;
    const drag = lerp(.955, .982, this.moving);
    for (let s = 0; s < steps; s++) {
      const u = (s + 1) / steps; for (const p of this.pins) { const i = p.i * 3; P[i] = O[i] = lerp(p.fx, p.x, u); P[i + 1] = O[i + 1] = lerp(p.fy, p.y, u); P[i + 2] = O[i + 2] = lerp(p.fz, p.z, u); }
      for (let n = 0; n < this.N; n++) { if (!this.free[n]) continue; const i = n * 3; for (let k = 0; k < 3; k++) { const v = clamp((P[i + k] - O[i + k]) * drag, -.12, .12); O[i + k] = P[i + k]; P[i + k] += v; } P[i + 1] -= G * STEP * STEP; if (P[i + 1] < floor + .006) { P[i + 1] = floor + .006; O[i] = lerp(O[i], P[i], .8); O[i + 2] = lerp(O[i + 2], P[i + 2], .8); } }
      for (let it = 0, m = this.lite ? 3 : 5; it < m; it++) for (const l of this.links) {
        if (!l.on) continue; const a = l.a * 3, b = l.b * 3; let x = P[b] - P[a], y = P[b + 1] - P[a + 1], z = P[b + 2] - P[a + 2]; const d = Math.sqrt(x * x + y * y + z * z) || 1e-5; if (d < l.rest) continue;                     // it pulls. It never pushes.
        const fa = this.free[l.a], fb = this.free[l.b]; if (!fa && !fb) continue; const k = (d - l.rest) / d / (fa + fb) * .92; x *= k; y *= k; z *= k;
        if (fa) { P[a] += x; P[a + 1] += y; P[a + 2] += z; } if (fb) { P[b] -= x; P[b + 1] -= y; P[b + 2] -= z; }
      }
    }
    if (!steps) for (const p of this.pins) { const i = p.i * 3; P[i] = p.x; P[i + 1] = p.y; P[i + 2] = p.z; }

    // Too far apart and a web gives. Close enough for long enough and it finds itself again.
    for (const w of this.webs) {
      const a = w.ids[0] * 3, b = w.ids[w.n - 1] * 3, d = Math.hypot(P[a] - P[b], P[a + 1] - P[b + 1], P[a + 2] - P[b + 2]); w.k = d / w.len; w.t += dt;
      if (w.broke < 0) {
        const give = clamp(d * 1.03, w.len * .72, w.len * w.limit); for (const l of w.L) l.rest += (Math.max(give / (w.n - 1), l.r0 * lerp(1.1, .96, this.moving)) - l.rest) * Math.min(1, dt * (give > l.rest * (w.n - 1) ? 9 : .5)); w.mend = Math.min(1, w.mend + dt * .8);
        if (w.k > w.limit) { w.broke = 2 + (Math.random() * (w.n - 5) | 0); w.L[w.broke].on = false; w.t = 0; w.limit = rnd(1.75, 2.35); for (const h of this.hang) if (h.web === w) h.fill = Math.min(1, h.fill + .5); }
      } else {
        for (const l of w.L) l.rest += (l.r0 * .42 - l.rest) * Math.min(1, dt * 1.6);
        if (w.t > 1.6 && w.k < 1.12) { w.L[w.broke].on = true; w.L[w.broke].rest = d; w.broke = -1; w.mend = .05; }
      }
    }
    for (const h of this.hang) {
      const wet = h.web ? 1 : show; h.fill += dt * h.rate * lerp(1, 1.7, this.moving) * wet; const f = clamp(h.fill, 0, 1), want = h.len / 3 * (.22 + .78 * f * f) * lerp(1, .7, this.moving); for (const l of h.L) l.rest += (want - l.rest) * Math.min(1, dt * 2);
      if (h.fill >= 1) { const e = h.ids[3] * 3; drips?.spawn(P[e], P[e + 1], P[e + 2], h.r * rnd(1.5, 2.3), 0); h.fill = 0; h.rate = rnd(.06, .22); for (let k = 0; k < 3; k++) { const m = h.ids[2] * 3; P[e + k] = O[e + k] = lerp(P[m + k], P[h.ids[1] * 3 + k], .5); } }
    }
    this.draw(show);
  }
  /** Put every bead on a straight line between its anchors and let gravity find the rest. */
  lay() {
    const P = this.P, O = this.O, set = (n, x, y, z) => { const i = n * 3; P[i] = O[i] = x; P[i + 1] = O[i + 1] = y; P[i + 2] = O[i + 2] = z; }; for (const p of this.pins) { set(p.i, p.x, p.y, p.z); p.fx = p.x; p.fy = p.y; p.fz = p.z; }
    const span = ids => { const a = ids[0] * 3, b = ids[ids.length - 1] * 3; for (let i = 1; i < ids.length - 1; i++) { const t = i / (ids.length - 1); set(ids[i], lerp(P[a], P[b], t), lerp(P[a + 1], P[b + 1], t) - Math.sin(t * 3.14) * .03, lerp(P[a + 2], P[b + 2], t)); } };
    for (const w of this.webs) { w.broke = -1; w.mend = 0; for (const l of w.L) { l.on = true; l.rest = l.r0; } span(w.ids); for (const f of w.forks) span(f.ids); }
    for (const h of this.hang) { const a = h.ids[0] * 3; for (let i = 1; i < 4; i++) set(h.ids[i], P[a], P[a + 1] - .008 * i, P[a + 2]); }
    this.cold = false;
  }
  draw(show) {
    const T = this.tubes, P = this.P, Q = this.buf, at = n => [P[n * 3], P[n * 3 + 1], P[n * 3 + 2]]; T.begin();
    const run = (ids, i0, i1, rad, fat) => { // Catmull-Rom through the beads
      const m = i1 - i0, U = m > 1 ? this.up : 1, n = m * U + 1, g = (i, k) => P[ids[clamp(i, i0, i1)] * 3 + k];
      for (let j = 0; j < n; j++) { const q = j / U, i = i0 + Math.min(m - 1, Math.floor(q)), t = q - (i - i0), t2 = t * t, t3 = t2 * t; for (let k = 0; k < 3; k++) { const a = g(i - 1, k), b = g(i, k), c = g(i + 1, k), d = g(i + 2, k); Q[j * 3 + k] = .5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (3 * b - a - 3 * c + d) * t3); } }
      T.tube(Q, n, j => rad(j / U + i0), fat);
    };
    for (const w of this.webs) {
      const thin = clamp(1 / Math.sqrt(Math.max(.4, w.k)), .45, 1.15) * show * (.35 + .65 * w.mend), e = w.n - 1, R = i => { const q = 2 * i / e - 1; return w.r * thin * (.42 + 1.25 * q * q * q * q); };
      if (w.broke < 0) run(w.ids, 0, e, R, 1);
      else { const b = w.broke, k = w.r * show; run(w.ids, 0, b, i => k * (i > b - .6 ? .8 : lerp(.95, .4, i / b)), 1); run(w.ids, b + 1, e, i => k * (i < b + 1.6 ? .7 : lerp(.4, .95, (i - b - 1) / Math.max(1, e - b - 1))), 1); }
      for (const f of w.forks) {
        if (w.broke >= 0 && (f.end ? w.broke >= f.at : w.broke < f.at)) continue;
        run(f.ids, 0, 3, i => w.r * thin * (.95 - Math.sin(i / 3 * 3.14) * .5), .9);
        if (T.F) { // webbing in the crook where two roots meet: torn through nearer the body
          const s = f.end ? 1 : -1, c = at(w.ids[f.at]), m = at(w.ids[f.at + s]), n = at(f.ids[2]), m2 = at(w.ids[f.at + s * 2]), n2 = at(f.ids[1]); T.film(c, c, m, n, .85, .34 * show); T.film(m, n, m2.map((v, i) => lerp(m[i], v, .6)), n2.map((v, i) => lerp(n[i], v, .6)), .34 * show, .02);
        }
      }
    }
    for (const h of this.hang) { if (h.web && h.web.broke >= 0 && h.web.t < .1) continue; const f = clamp(h.fill, 0, 1), r = h.r * show; if (f < .04) continue; run(h.ids, 0, 3, i => i < .5 ? r * 1.15 : i > 2.6 ? r * (.55 + f * .8) : r * (.52 - f * .2), .95); }
    T.end();
  }
}

/* ═════════════════════════════ LETTING GO ═════════════════════════════ */
const SEG = 9;
/** Ropes between a bone and a fixed place in the world. */
export class GlueStrands {
  constructor(scene, count = 16) { this.s = []; for (let i = 0; i < count; i++) this.s.push({ on: false, life: 0, snap: 0, bone: null, a: new THREE.Vector3(), b: new THREE.Vector3(), off: new THREE.Vector3(), r: .01, max: 1, q: rnd(0, 6) }); this.tubes = new Tubes(scene, count * SEG); this.P = new Float32Array(SEG * 3); }
  hide() { for (const s of this.s) s.on = false; this.tubes.mesh.visible = false; }
  /** One end on a bone, the other left where it touched. */
  stick(bone, off, at, r, max) { const s = this.s.find(q => !q.on) || this.s[Math.random() * this.s.length | 0]; s.on = true; s.life = 0; s.snap = 0; s.bone = bone; s.off.copy(off); s.b.copy(at); s.r = r; s.max = max; }
  update(dt) {
    this.tubes.begin(); const P = this.P;
    for (const s of this.s) {
      if (!s.on) continue; s.life += dt; s.a.copy(s.off).applyMatrix4(s.bone.matrixWorld); const L = s.a.distanceTo(s.b);
      if (!s.snap && (L > s.max || s.life > 6)) s.snap = 1e-3; if (s.snap && (s.snap += dt * 3.2) >= 1) { s.on = false; continue; }
      const stretch = clamp(L / s.max, .15, 1), sag = (1.08 - stretch) * L * .4 + s.snap * s.snap * .5;
      for (let i = 0; i < SEG; i++) {
        const t = i / (SEG - 1), q = 2 * t - 1; let x = lerp(s.a.x, s.b.x, t), y = lerp(s.a.y, s.b.y, t) - sag * (1 - q * q), z = lerp(s.a.z, s.b.z, t);
        if (s.snap) { const e = i < SEG / 2 ? s.a : s.b, m = s.snap * .8; x = lerp(x, e.x, m); z = lerp(z, e.z, m); y = lerp(y, e.y - s.snap * .16, m); }
        P[i * 3] = x; P[i * 3 + 1] = Math.max(.006, y); P[i * 3 + 2] = z;
      }
      const full = s.r / Math.sqrt(1 + L * 3.4), rad = i => { const q = Math.abs(2 * i / (SEG - 1) - 1); return full * (.34 + 1.5 * q ** 4) * (s.snap ? Math.max(0, q > .2 ? 1 - s.snap * .7 : 1 - s.snap * 5) : 1); }; this.tubes.tube(P, SEG, rad, .9);
    }
    this.tubes.end();
  }
}

/* ═════════════════════════════ DRIPS ═════════════════════════════ */
export class GlueDrips {
  constructor(scene, count = 40) {
    const g = new THREE.SphereGeometry(1, 7, 6); g.setAttribute('aFat', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count).fill(.8), 1)); this.d = []; this.next = 0;
    this.mesh = new THREE.InstancedMesh(g, slimeMat(), count); this.mesh.frustumCulled = false; this.mesh.visible = false; this.mesh.renderOrder = 3; scene.add(this.mesh); this.m = new THREE.Matrix4(); for (let i = 0; i < count; i++) this.d.push({ on: false, x: 0, y: 0, z: 0, v: 0, r: .02 });
  }
  spawn(x, y, z, r = .008 + Math.random() * .012, v = 0) { const q = this.d.find(e => !e.on); if (q) Object.assign(q, { on: true, x, y, z, r, v }); }
  update(dt, onSplat) {
    let n = 0;
    for (const q of this.d) {
      if (!q.on) continue; q.v += G * dt; q.y -= q.v * dt; if (q.y <= .01 + (this.floor?.(q.x, q.z) || 0)) { q.on = false; onSplat?.(q); continue; }
      const s = 1 + Math.min(2.4, q.v * .42); this.m.makeScale(q.r / Math.sqrt(s), q.r * s, q.r / Math.sqrt(s)); this.m.setPosition(q.x, q.y, q.z); this.mesh.setMatrixAt(n++, this.m);
    }
    this.mesh.count = n; this.mesh.visible = n > 0; if (n) this.mesh.instanceMatrix.needsUpdate = true;
  }
}

/* ═════════════════════════════ RESIDUE ═════════════════════════════ */
const BLOT = 0, HAND = 1, FOOT = 2;
export class Residue {
  constructor(scene, count = 96) {
    const g = new THREE.PlaneGeometry(1, 1); this.n = count; this.i = 0; this.life = new THREE.InstancedBufferAttribute(new Float32Array(count * 4), 4); g.setAttribute('aLife', this.life);
    this.mesh = new THREE.InstancedMesh(g, residueMaterial(), count); this.mesh.frustumCulled = false; this.mesh.receiveShadow = true; this.mesh.count = 0; this.mesh.renderOrder = 1; scene.add(this.mesh); this.m = new THREE.Matrix4(); this.x = new THREE.Vector3(); this.y = new THREE.Vector3(); this.until = 0;
  }
  clear() { this.i = 0; this.mesh.count = 0; }
  /** at: where. n: which way the surface faces. fwd: which way the print points. */
  lay(at, n, fwd, w, h, kind = BLOT, lasts = 18) {
    const wall = Math.abs(n.y) < .5 ? 1 : 0; this.y.copy(fwd); if (wall) this.y.set(fwd.x * .35, 1, fwd.z * .35); this.y.addScaledVector(n, -this.y.dot(n)); if (this.y.lengthSq() < 1e-4) this.y.set(1, 0, 0); this.y.normalize(); this.x.crossVectors(this.y, n);
    this.m.makeBasis(this.x, this.y, n); this.m.scale(V.set(w, h, 1)); this.m.setPosition(at.x + n.x * .008, at.y + n.y * .008, at.z + n.z * .008);
    const k = this.i; this.i = (k + 1) % this.n; this.mesh.setMatrixAt(k, this.m); this.life.setXYZW(k, SHARED.uTime.value, lasts, kind, wall); this.mesh.count = Math.max(this.mesh.count, k + 1); this.mesh.instanceMatrix.needsUpdate = this.life.needsUpdate = true; this.until = SHARED.uTime.value + lasts;
  }
  update() { this.mesh.visible = SHARED.uTime.value < this.until; }
}
export { BLOT, HAND, FOOT };
