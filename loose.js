// ═══════════════════════════════════════════════════════════════════════════════
// Whatever nobody picked up: bottles and cans that roll to the low side and back.
// Only ever in your corridor, only for your own eyes and ears. They hurt nothing, and
// nothing hears them but you. They are there because you can see a floor tilt by what rolls on it.
// ═══════════════════════════════════════════════════════════════════════════════
import * as THREE from 'three';
import { lit } from './ferry-materials.js';

const KINDS = [
  { r: .036, l: .24, color: 0x2c4a30, rough: .16, mirror: 1.6, neck: true, note: 1900 },
  { r: .036, l: .24, color: 0x5a3a16, rough: .16, mirror: 1.6, neck: true, note: 1700 },
  { r: .033, l: .12, color: 0x8d8f8c, rough: .34, mirror: .9, note: 820 }
];
const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), Y = new THREE.Quaternion(), P = new THREE.Vector3(), S = new THREE.Vector3(1, 1, 1), AX = new THREE.Vector3(1, 0, 0), UP = new THREE.Vector3(0, 1, 0);

function profile(k) {
  if (!k.neck) { const g = new THREE.CylinderGeometry(k.r, k.r, k.l, 14); g.rotateZ(Math.PI / 2); return g; }
  const p = [[0, 0], [k.r * .9, 0], [k.r, .01], [k.r, .14], [k.r * .8, .165], [k.r * .38, .19], [k.r * .36, .235], [k.r * .42, .24], [0, .24]].map(q => new THREE.Vector2(q[0], q[1] - .12));
  const g = new THREE.LatheGeometry(p, 14); g.rotateZ(Math.PI / 2); return g;
}

export class Loose {
  constructor(g, each = 6) {
    this.g = g; this.items = []; this.meshes = KINDS.map(k => {
      const m = new THREE.InstancedMesh(profile(k), lit({ color: k.color, roughness: k.rough, metalness: 0 }, { mirror: k.mirror, key: 'loose' + k.mirror }), each);
      m.frustumCulled = false; m.receiveShadow = true; m.count = each; g.scene.add(m); return m;
    });
    KINDS.forEach((k, kind) => { for (let i = 0; i < each; i++) this.items.push({ kind, i, x: 0, z: -999, yaw: 0, turn: 0, v: 0, on: false, quiet: 0 }); });
  }
  clear() { for (const o of this.items) o.on = false; }
  /** Somewhere on the floor nearby that nobody is looking at. */
  place(o, c, fx, fz, near) {
    const w = this.g.world, C = w.CFG.CELL, a = Math.random() * 6.283, d = near ? 3 + Math.random() * 12 : 13 + Math.random() * 6, x = c.x + Math.cos(a) * d, z = c.z + Math.sin(a) * d;
    if (!w.open(Math.round(x / C), Math.round(z / C)) || w.collides(x, z, .2) || w.stairsAt(x, z)) return; const q = ((x - c.x) * fx + (z - c.z) * fz) / d;
    if (!near && q > .3 && w.los(c.x, c.z, x, z)) return; o.x = x; o.z = z; o.v = 0; o.on = true; o.yaw = Math.random() * 6.283; o.turn = Math.random() * 6.283;
  }
  update(dt, sea, c, fx, fz) {
    const w = this.g.world, first = this.world !== w; if (first) { this.world = w; this.clear(); } dt = Math.min(dt, .05);
    for (const o of this.items) {
      const k = KINDS[o.kind], gone = !o.on || (o.x - c.x) ** 2 + (o.z - c.z) ** 2 > 441; if (gone) { o.on = false; for (let t = 0; t < (first ? 6 : 1) && !o.on; t++) this.place(o, c, fx, fz, first); }
      const m = this.meshes[o.kind]; if (!o.on) { m.setMatrixAt(o.i, M.makeScale(0, 0, 0)); continue; }
      // A round thing only rolls across itself, and turns slowly to face the way it wants to go
      const nx = Math.sin(o.yaw), nz = Math.cos(o.yaw), pull = sea.x * nx + sea.z * nz; o.yaw += (sea.x * nz - sea.z * nx) * dt * 5 * Math.sign(pull || 1);
      const push = Math.abs(pull) > .018 || Math.abs(o.v) > .05 ? pull * 9 : 0; o.v += push * dt; o.v *= Math.exp(-dt * .55); if (!push) o.v *= Math.exp(-dt * 5);
      const s = o.v * dt, x = o.x + nx * s, z = o.z + nz * s; o.quiet -= dt;
      if (Math.abs(s) > 1e-5 && (w.collides(x, z, .13) || w.stairsAt(x, z))) { const hard = Math.abs(o.v); o.v *= -.32; o.yaw += (Math.random() - .5) * .7; if (hard > .55 && o.quiet <= 0) { o.quiet = .35; const d = Math.hypot(o.x - c.x, o.z - c.z); if (d < 13) { this.g.audio?.tone?.(k.note * (.9 + Math.random() * .2), .09, Math.min(.028, hard * .014) * (1 - d / 14), 'triangle', P.set(o.x, .1, o.z)); } } }
      else { o.x = x; o.z = z; o.turn += s / k.r; }
      Q.setFromAxisAngle(UP, o.yaw).multiply(Y.setFromAxisAngle(AX, o.turn)); m.setMatrixAt(o.i, M.compose(P.set(o.x, w.floorAt(o.x, o.z) + k.r + .012, o.z), Q, S));
    }
    for (const m of this.meshes) m.instanceMatrix.needsUpdate = true;
  }
  dispose() { for (const m of this.meshes) { this.g.scene.remove(m); m.geometry.dispose(); } }
}
