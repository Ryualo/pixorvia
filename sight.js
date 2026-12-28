// ═══════════════════════════════════════════════════════════════════════════════
// What can be seen from here. A ship is mostly bulkheads, and there is no sense in
// drawing what is behind them. Nothing on the screen depends on this file: it only
// decides what would have been painted over anyway, or was behind you.
//
// It works in cells and always errs on the side of drawing: seen from anywhere in
// your cell, through whole walls only, and then one cell more all round.
// ═══════════════════════════════════════════════════════════════════════════════
import * as THREE from 'three';
import { seenFrom } from './ship-layout.js';

const TURN = Math.cos(.105), SLACK = .24, STEP = 1, TORCH = .56, REACH = 34;      // radians, metres; TORCH: the beam's half angle, because shadows are cast from what it can see
export class Sight {
  constructor(world) {
    const N = world.n * world.n; this.w = world; this.seen = new Uint8Array(N); this.shown = new Uint8Array(N).fill(1); this.box = new Float32Array(N * 6); this.list = []; this.lit = 0; this.beam = new Uint8Array(N); this.fr2 = new THREE.Frustum(); this.far = new Float32Array(N); this.cell = -2;
    this.eye = new THREE.PerspectiveCamera(); this.fr = new THREE.Frustum(); this.m = new THREE.Matrix4(); this.b = new THREE.Box3(); this.p = new THREE.Vector3(1e9, 0, 0); this.f = new THREE.Vector3(); this.u = new THREE.Vector3(); this.f0 = new THREE.Vector3(); this.u0 = new THREE.Vector3(); this.q = new THREE.Vector3();
    for (let i = 0; i < N; i++) this.box.set([9e9, 9e9, 9e9, -9e9, -9e9, -9e9], i * 6);
  }
  /** Something of this cell's reaches here. */
  hold(id, x, y, z) { const b = this.box, i = id * 6; if (x < b[i]) b[i] = x; if (y < b[i + 1]) b[i + 1] = y; if (z < b[i + 2]) b[i + 2] = z; if (x > b[i + 3]) b[i + 3] = x; if (y > b[i + 4]) b[i + 4] = y; if (z > b[i + 5]) b[i + 5] = z; }
  /** Look again if you have moved or turned enough for it to matter. True: what is shown has changed. */
  look(cam) {
    const w = this.w, n = w.n, C = w.CFG.CELL, e = cam.matrixWorld.elements, p = this.q.set(e[12], e[13], e[14]); this.f.set(-e[8], -e[9], -e[10]).normalize(); this.u.set(e[4], e[5], e[6]).normalize();
    const cx = Math.round(p.x / C), cy = Math.round(p.z / C), cell = w.open(cx, cy) ? cx * n + cy : -1, tv = Math.tan(cam.fov * Math.PI / 360) / cam.zoom, th = tv * cam.aspect;
    if (cell === this.cell && cam.far === this.eye.far && Math.abs(tv - this.tv) < .02 && Math.abs(th - this.th) < .03 && this.f.dot(this.f0) > TURN && this.u.dot(this.u0) > TURN && this.p.distanceToSquared(p) < STEP * STEP) return false;
    if (cell !== this.cell) { if (cell < 0) this.seen.fill(1); else seenFrom((x, y) => w.isWall(x, y), n, cx, cy, 150 / C, this.seen, C); }
    this.cell = cell; this.tv = tv; this.th = th; this.p.copy(p); this.f0.copy(this.f); this.u0.copy(this.u);
    const v = Math.min(1.5, Math.max(Math.atan(tv), TORCH) + SLACK), h = Math.min(1.5, Math.max(Math.atan(th), TORCH) + SLACK), E = this.eye; E.fov = v * 360 / Math.PI; E.aspect = Math.tan(h) / Math.tan(v); E.near = .01; E.far = cam.far; E.updateProjectionMatrix();
    this.fr.setFromProjectionMatrix(this.m.multiplyMatrices(E.projectionMatrix, cam.matrixWorldInverse)); const L = this.list, B = this.box, b = this.b; L.length = 0;
    // What the torch could throw a shadow of: nearer than it reaches, and somewhere in front of it
    const a = TORCH + SLACK; E.fov = a * 360 / Math.PI; E.aspect = 1; E.far = REACH; E.updateProjectionMatrix(); this.fr2.setFromProjectionMatrix(this.m.multiplyMatrices(E.projectionMatrix, cam.matrixWorldInverse)); E.far = cam.far; this.shown.fill(0);
    for (let i = 0; i < n * n; i++) {
      if (!this.seen[i] || w.isWall(i / n | 0, i % n)) continue; const j = i * 6, k = STEP + .1; b.min.set(B[j] - k, B[j + 1] - k, B[j + 2] - k); b.max.set(B[j + 3] + k, B[j + 4] + k, B[j + 5] + k);
      if (!this.fr.intersectsBox(b)) continue; this.shown[i] = 1; L.push(i); this.beam[i] = this.fr2.intersectsBox(b) ? 1 : 0; this.far[i] = ((i / n | 0) * C - p.x) ** 2 + (i % n * C - p.z) ** 2;
    }
    L.sort((a, c) => this.beam[c] - this.beam[a] || this.far[a] - this.far[c]);        // what the torch is on, and then the rest; nearest first, so that what is behind it need never be painted
    this.lit = 0; while (this.lit < L.length && this.beam[L[this.lit]]) this.lit++;
    { let a = L.length, b = this.lit; for (let i = 0; i < L.length; i++) { const h = Math.imul(L[i] + 1, 0x9E3779B1); a = (a + (h ^ h >>> 15)) | 0; if (i < this.lit) b = (b + (h ^ h >>> 13)) | 0; } this.same = a === this.sum && b === this.sumLit; this.sum = a; this.sumLit = b; }          // the same cells as last time, whatever order they are in now
    return true;
  }
  sees(x, z) { const w = this.w, n = w.n, C = w.CFG.CELL, a = Math.round(x / C), b = Math.round(z / C); return a < 0 || b < 0 || a >= n || b >= n || w.isWall(a, b) || !!this.shown[a * n + b]; }
}

/** One mesh for everything aboard that is made of the same thing, in the order the cells were built. Only the cells in view are ever sent to be drawn. */
export class Hull extends THREE.Mesh {
  constructor(g, mat, from, to) {
    super(g, mat); this.all = g.index.array.slice(); this.from = from; this.to = to; g.index.setUsage(THREE.DynamicDrawUsage); this.frustumCulled = false; this.matrixAutoUpdate = false; this.k = this.near = 0;
    this.onBeforeShadow = () => { this.geometry.drawRange.count = this.near; }; this.onAfterShadow = () => { this.geometry.drawRange.count = this.k; };
  }
  /** cells: what is in the picture. The first `lit` of them are all that the torch need cast. */
  show(cells, lit = cells.length) {
    const ix = this.geometry.index, I = ix.array, A = this.all; let k = 0; this.near = 0; for (let q = 0; q < cells.length; q++) { const c = cells[q]; const a = this.from[c], n = this.to[c] - a; if (n > 0) { I.set(A.subarray(a, a + n), k); k += n; } if (q < lit) this.near = k; } this.k = k;
    this.geometry.setDrawRange(0, k); this.visible = k > 0; if (k) { ix.clearUpdateRanges(); ix.addUpdateRange(0, k); ix.needsUpdate = true; }
  }
}
