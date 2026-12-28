// ═══════════════════════════════════════════════════════════════════════════════
// WHAT COMES OFF
//
// The parts of a death that are yours and not its: your lower jaw, what it was fastened on
// by, what runs out afterwards, and your legs, which you only ever see when something has
// hold of one. All of it is made here, in code, and is in the scene, hidden, from the start:
// nothing may be handed to the graphics card in the middle of dying (ready.js).
//
//   Gore.jaw(…)      where it is, and which way up
//   Gore.sinew(…)    strands from here to there. Each has its own breaking point
//   Gore.spill(…)    drops, that fall and stay where they fall
//   Gore.legs(…)     hips there, one ankle there
// ═══════════════════════════════════════════════════════════════════════════════
import * as THREE from 'three';
import { lit } from './ferry-materials.js';

const V = THREE.Vector3, clamp = (x, a, b) => Math.max(a, Math.min(b, x)), lerp = (a, b, t) => a + (b - a) * t, ease = t => t * t * (3 - 2 * t), UP = new V(0, 1, 0);
const hash = (a, b = 0) => { const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return s - Math.floor(s); }, noise = (x, y) => { const i = Math.floor(x), j = Math.floor(y), u = ease(x - i), v = ease(y - j); return lerp(lerp(hash(i, j), hash(i + 1, j), u), lerp(hash(i, j + 1), hash(i + 1, j + 1), u), v); };
const mix = (a, b, k) => [lerp(a[0], b[0], k), lerp(a[1], b[1], k), lerp(a[2], b[2], k)], t1 = new V(), t2 = new V(), t3 = new V(), t4 = new V(), q1 = new THREE.Quaternion(), m1 = new THREE.Matrix4(), s1 = new V();

/** Surfaces run along a line, a ring at a time, each point with a colour of its own. */
class Shape {
  constructor() { this.p = []; this.c = []; this.i = []; }
  /** at(u) → { o: centre, x, y: the two half axes of the ring }. push(u, a, point) may move a point; paint(u, a) colours it. */
  loft(n, m, at, paint, push, shut = true) {
    const base = this.p.length / 3; for (let i = 0; i <= n; i++) { const u = i / n, R = at(u); for (let j = 0; j < m; j++) { const a = j / m * Math.PI * 2, P = t1.copy(R.o).addScaledVector(R.x, Math.cos(a)).addScaledVector(R.y, Math.sin(a)); push?.(u, a, P, R); this.p.push(P.x, P.y, P.z); this.c.push(...paint(u, a, P)); } }
    for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) { const a = base + i * m + j, b = base + i * m + (j + 1) % m; this.i.push(a, b, a + m, b, b + m, a + m); }
    if (shut) for (const [r, flip] of [[0, true], [n, false]]) for (let j = 1; j < m - 1; j++) { const a = base + r * m; this.i.push(a, a + (flip ? j + 1 : j), a + (flip ? j : j + 1)); }
  }
  done() { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3)); g.setIndex(this.i); g.computeVertexNormals(); return g; }
}
const SKIN = [.26, .135, .092], GUM = [.12, .016, .016], RAW = [.075, .004, .005], DARK = [.018, .001, .002], BONE = [.42, .33, .19], IVORY = [.47, .39, .23], TONGUE = [.14, .024, .024], CLOTH = [.0028, .0033, .0055], SHOE = [.006, .0055, .0055];

/**
 * A lower jaw, life size, in metres: chin towards +z, teeth up, the two ends that were in your skull behind.
 * Skin and lip on the outside of it as far back as they held, and past that whatever tore.
 */
export function jawGeometry(front = false) {
  const S = new Shape(), th = u => (u * 2 - 1), mid = (u, out = new V()) => { const U = th(u), a = Math.abs(U), s = Math.sign(U) || 1; if (a < .62) { const t = a / .62 * 1.36; return out.set(s * .049 * Math.sin(t), 0, .062 * Math.cos(t) - .002); } const k = (a - .62) / .38; return out.set(s * (.0479 + .0085 * k), .064 * ease(k), .011 - .046 * k + .012 * k * k); };
  const torn = (u, a) => clamp((Math.abs(th(u)) - .5 - .16 * noise(u * 40, a * 2)) / .16, 0, 1);
  // The bone of it, and the flesh on that. front: only as much as you could see of it yourself, while it is still on
  const part = f => front ? u => f(lerp(.2, .8, u)) : f, part2 = f => front ? (u, a, P, R) => f(lerp(.2, .8, u), a, P, R) : f;
  S.loft(72, 16, part(u => { const o = mid(u, new V()), T = mid(Math.min(1, u + .004), new V()).sub(mid(Math.max(0, u - .004), new V())).normalize(), up = UP.clone().addScaledVector(T, -UP.dot(T)).normalize(), side = new V().crossVectors(up, T).normalize(), k = clamp((Math.abs(th(u)) - .62) / .38, 0, 1); return { o: o.add(t2.set(0, -.002, 0)).clone(), x: side.multiplyScalar(lerp(.0098, .0062, k)), y: up.multiplyScalar(lerp(.0165, .0125, k) * (k > .93 ? .55 : 1)) }; }),
    part2((u, a, P) => { const out = -Math.cos(a), top = Math.sin(a), n = noise(u * 60, a * 3), t = torn(u, a); let c = top > .45 ? GUM : out > -.1 ? mix(SKIN, GUM, clamp((top - .1) * 2.4, 0, 1)) : mix(GUM, RAW, .6); c = mix(c, noise(u * 34 + 9, a * 1.7) > .56 && t > .8 ? BONE : RAW, t); return mix(c, DARK, clamp(n * 1.7 - .6, 0, .8)); }),
    part2((u, a, P, R) => { const out = -Math.cos(a), top = Math.sin(a), chin = Math.max(0, 1 - Math.abs(th(u)) * 3.2), t = torn(u, a); if (out > 0) { t3.copy(R.x).normalize(); P.addScaledVector(t3, -(out * (.0075 * (1 - t)) + chin * .006 * Math.max(0, -top + .5))); } P.y -= chin * .006 * Math.max(0, -top); t3.copy(P).sub(R.o).normalize(); P.addScaledVector(t3, (noise(u * 90, a * 5) - .5) * lerp(.0018, .0072, t)); }));
  // Lip
  S.loft(30, 9, u => { const U = lerp(.255, .745, u), o = mid(U, new V()), out = t3.set(o.x * 1.1, 0, o.z + .012).normalize(), k = Math.sin(Math.PI * clamp(u, .02, .98)); return { o: o.addScaledVector(out, .0115).add(t2.set(0, .0085 + .002 * k, 0)).clone(), x: out.clone().multiplyScalar(.0036 * (.4 + .6 * k)), y: UP.clone().multiplyScalar(.0042 * (.35 + .65 * k)) }; },
    (u, a) => mix(mix(SKIN, [.17, .03, .028], .8), DARK, clamp(noise(u * 26, a * 2) * 1.8 - .6, 0, .85)), (u, a, P) => { P.y += (noise(u * 16, a) - .5) * .0032 - .004 * Math.max(0, noise(u * 9, 4) - .62) * 6; });
  // Under the tongue
  { const base = S.p.length / 3; S.p.push(0, -.007, .014); S.c.push(...DARK); const n = 26; for (let i = 0; i <= n; i++) { const P = mid(lerp(.17, .83, i / n), new V()); S.p.push(P.x * .92, -.006 + noise(i, 3) * .003, P.z * .92); S.c.push(...mix(RAW, GUM, noise(i * .7, 1))); } for (let i = 0; i < n; i++) S.i.push(base, base + i + 1, base + i + 2, base, base + i + 2, base + i + 1); }
  // Tongue. It has come too, and does not know where to lie
  S.loft(20, 12, u => { const o = new V(.012 * ease(u) * u, lerp(-.002, .0125, Math.sin(u * 2.3)) - .02 * Math.max(0, u - .82) * 2.2, lerp(-.024, .063, u)), w = u > .72 ? Math.sqrt(Math.max(.02, 1 - ((u - .72) / .28) ** 2)) : lerp(.72, 1, u / .72); return { o, x: new V(.0205 * w, 0, 0), y: new V(0, .0074 * Math.max(.45, w), 0) }; },
    (u, a) => mix(mix(TONGUE, [.2, .06, .055], clamp(Math.sin(a), 0, 1) * noise(u * 40, a * 6)), u < .2 ? RAW : DARK, u < .2 ? 1 - u * 4 : clamp(noise(u * 12, a) - .55, 0, .5)), (u, a, P) => { if (Math.sin(a) > .3) P.y -= .0028 * Math.exp(-((P.x - .012 * ease(u) * u) ** 2) / .000014); P.y += (noise(u * 34, a * 4) - .5) * .0012; });
  // Fourteen teeth. One is chipped, one leans
  for (let i = 0; i < 14; i++) {
    const a = (i - 6.5) / 6.5, m = Math.abs(a), t = Math.sign(a) * (.06 + m * 1.3) * .985, o = new V(.0465 * Math.sin(t), .0125, .0592 * Math.cos(t) - .002), out = new V(Math.sin(t) * .8, 0, Math.cos(t)).normalize(), along = new V(out.z, 0, -out.x), big = m > .62, w = big ? .0049 : m > .36 ? .0037 : .0031, d = big ? .0046 : .0026, h = (big ? .0082 : m > .36 && m < .5 ? .0122 : .0104) * (i === 4 ? .62 : 1), lean = new V(hash(i, 2) - .5, 0, hash(i, 3) - .5).multiplyScalar(i === 9 ? .012 : .0032);
    S.loft(7, 8, u => { const k = u < .75 ? lerp(.82, 1, u / .75) : Math.sqrt(Math.max(.05, 1 - ((u - .75) / .27) ** 2)), pin = big ? k : k * lerp(1, .72, u * u); return { o: o.clone().addScaledVector(lean, u).add(new V(0, h * u, 0)), x: along.clone().multiplyScalar(w * k), y: out.clone().multiplyScalar(d * (big ? k : pin)) }; }, (u, b) => mix(mix(IVORY, [.42, .3, .14], hash(i, 7) * .7 * (1 - u)), RAW, clamp(1.05 - u * 2.7 + noise(i * 3 + b, u * 4) * .7 - .2, 0, .9)));
  }
  if (front) return S.done();
  // What it was hanging by
  for (let i = 0; i < 15; i++) { const s = i & 1 ? 1 : -1, b = hash(i, 11), P = mid(s > 0 ? lerp(.86, .99, b) : lerp(.14, .01, b), new V()).add(new V(0, lerp(-.012, .006, hash(i, 12)), 0)), L = lerp(.022, .075, hash(i, 13) ** 1.5), out = new V(s * (hash(i, 14) - .3) * .5, -1, -.4 * hash(i, 15)).normalize(); S.loft(8, 5, u => { const o = P.clone().addScaledVector(out, L * u).add(new V(Math.sin(u * 5 + i) * .003, 0, Math.cos(u * 4 + i * 2) * .004 * u)), w = lerp(.0042, .0007, u ** .7) * (.6 + hash(i, 16)); return { o, x: new V(w * 1.7, 0, 0), y: new V(0, 0, w) }; }, (u, a) => mix(RAW, u < .4 ? [.27, .1, .07] : DARK, noise(u * 9 + i, a))); }
  return S.done();
}

/** One unit long, from the joint down: trousers, creased where they bend. */
function limbGeometry(top, low, cuff) { const S = new Shape(); S.loft(22, 16, u => { const r = lerp(top, low, u ** .8) + (cuff && u > .9 ? .012 * ease((u - .9) / .1) : 0); return { o: new V(0, u, 0), x: new V(r, 0, 0), y: new V(0, 0, r * 1.05) }; }, (u, a) => mix(CLOTH, [.006, .007, .011], clamp(noise(a * 2.5, u * 14) * 2 - .5, 0, 1)), (u, a, P) => { const k = 1 + (noise(a * 1.1 + 3, u * 9 + Math.sin(a) * 1.4) - .5) * .34 + (noise(a * 3, u * 30) - .5) * .1; P.x *= k; P.z *= k; }); return S.done(); }
/** Ankle at the origin, sole down, toe towards +z. */
function shoeGeometry() { const S = new Shape(); S.loft(18, 14, u => { const z = lerp(-.075, .195, u), w = .046 * Math.sqrt(Math.max(.03, 1 - (2 * u - 1) ** 6)) * lerp(.84, 1.05, Math.sin(u * 2.6)), h = lerp(.062, .029, ease(clamp((u - .25) / .55, 0, 1))) * Math.sqrt(Math.max(.05, 1 - (2 * u - 1) ** 8)); return { o: new V(0, -.082 + h, z), x: new V(w, 0, 0), y: new V(0, h, 0) }; }, (u, a) => Math.sin(a) < -.62 ? [.022, .02, .017] : mix(SHOE, [.014, .013, .013], noise(u * 14, a * 3) * .7), (u, a, P) => { if (P.y < -.074) P.y = -.082; }); S.loft(6, 12, u => ({ o: new V(0, lerp(-.045, .03, u), -.02), x: new V(.043, 0, 0), y: new V(0, 0, .047) }), () => SHOE); return S.done(); }

const DROPS = 90, STRANDS = 7, G = 9.4;
export class Gore {
  constructor(scene) {
    const root = this.root = new THREE.Group(); root.name = 'gore'; const wet = lit({ vertexColors: true, roughness: .3, side: THREE.DoubleSide }), cloth = lit({ vertexColors: true, roughness: .85 }), blood = lit({ color: 0x3a0305, roughness: .16 });
    const add = (g, m) => { const o = new THREE.Mesh(g, m); o.frustumCulled = false; o.visible = false; root.add(o); return o; }; this.J = add(jawGeometry(), wet); this.K = add(jawGeometry(true), wet); const thigh = limbGeometry(.07, .05), shin = limbGeometry(.05, .037, true), shoe = shoeGeometry(); this.L = [0, 1].map(() => [add(thigh, cloth), add(shin, cloth), add(shoe, cloth)]);
    const many = (g, n) => { const o = new THREE.InstancedMesh(g, blood, n); o.frustumCulled = false; o.visible = false; m1.makeScale(0, 0, 0); for (let i = 0; i < n; i++) o.setMatrixAt(i, m1); root.add(o); return o; }; this.D = many(new THREE.IcosahedronGeometry(1, 1), DROPS); { const g = new THREE.CylinderGeometry(1, 1, 1, 9, 12); const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i) + .5, k = (.3 + .7 * (2 * y - 1) ** 4) * (1 + .5 * Math.sin(y * 23)); p.setXYZ(i, p.getX(i) * k, y, p.getZ(i) * k); } g.computeVertexNormals(); this.S = many(g, STRANDS); }
    this.d = Array.from({ length: DROPS }, () => ({ on: 0, p: new V(), v: new V(), r: 0 })); this.next = 0; scene.add(root);
  }
  hide() { for (const o of this.root.children) o.visible = false; for (const q of this.d) q.on = 0; this.fall = null; }
  /** at: the middle of the arch. q: which way round. */
  jaw(at, q, on = false, size = 1.02) { const J = on ? this.K : this.J; this.J.visible = !on; this.K.visible = on; J.position.copy(at); J.quaternion.copy(q); J.scale.setScalar(size); J.updateMatrixWorld(true); return J; }
  /** How it lands: thrown from where it is, over once or twice, and it stays there. floor: how high that is. clack: told each time it hits. */
  drop(to, floor, yaw, secs, clack) { const J = this.J; this.fall = { t: 0, secs, from: J.position.clone(), to: new V(to.x, floor + .019, to.z), q0: J.quaternion.clone(), q1: new THREE.Quaternion().setFromEuler(new THREE.Euler(.06, yaw, .1)), clack, hit: 0 }; }
  falling(dt) {
    const f = this.fall; if (!f) return; f.t += dt; const u = f.t / f.secs, J = this.J; if (u < 1) { J.position.lerpVectors(f.from, f.to, u); J.position.y = lerp(f.from.y, f.to.y, u * u); J.quaternion.copy(f.q0).multiply(q1.setFromAxisAngle(t1.set(1, .3, .2).normalize(), u * 7)); }
    else { let t = f.t - f.secs, h = .075, gap = .2, n = 0; while (n < 4 && t > gap) { t -= gap; gap *= .62; h *= .36; n++; } if (n >= f.hit) { f.hit = n + 1; if (n < 4) f.clack?.(n); } const k = n > 3 ? 0 : 4 * h * (t / gap) * (1 - t / gap), r = n > 3 ? 0 : Math.exp(-(f.t - f.secs) * 7); J.position.copy(f.to); J.position.y += k; J.quaternion.copy(f.q1).multiply(q1.setFromAxisAngle(t1.set(.8, .2, .6).normalize(), Math.sin((f.t - f.secs) * 26) * .55 * r)); }
    J.visible = true; J.updateMatrixWorld(true);
  }
  /** from, to: pairs of ends. k: 0..1 how far it has been pulled; each goes at its own. */
  sinew(from, to, k) {
    const S = this.S; S.visible = true; for (let i = 0; i < STRANDS; i++) { const own = .5 + .5 * hash(i, 21), A = from(i, t1), B = to(i, t2), gone = k > own + .06; if (gone) { t3.copy(A).lerp(B, clamp((k - own) * 5, 0, 1)); A.copy(t3); } t3.copy(B).sub(A); const l = t3.length(), r = gone && k > own + .3 ? 0 : (.0013 + .0019 * hash(i, 22) ** 2) * clamp(1.3 - l * 5.5, .2, 1); q1.setFromUnitVectors(UP, t3.divideScalar(l || 1)); m1.compose(A, q1, s1.set(r, l || .001, r)); S.setMatrixAt(i, m1); } S.instanceMatrix.needsUpdate = true;
  }
  /** n drops from there, that way, more or less. */
  spill(at, dir, n, speed, wide = .5, size = 1) { this.D.visible = true; for (let i = 0; i < n; i++) { const q = this.d[this.next = (this.next + 1) % DROPS]; q.on = 1; q.p.copy(at); q.r = (.0013 + .0042 * Math.random() ** 3) * size; q.v.copy(dir).multiplyScalar(speed * (.4 + Math.random() * .9)).add(t1.set(Math.random() - .5, Math.random() - .4, Math.random() - .5).multiplyScalar(speed * wide * 2)); } }
  /** Every frame. */
  tick(dt, floor) {
    this.falling(dt); if (!this.D.visible) return; for (let i = 0; i < DROPS; i++) { const q = this.d[i]; if (!q.on) { m1.makeScale(0, 0, 0); this.D.setMatrixAt(i, m1); continue; } if (q.on === 1) { q.v.y -= G * dt; q.p.addScaledVector(q.v, dt); if (q.p.y < floor + .004) { q.p.y = floor + .003 + i * .00002; q.on = 2; } }
      if (q.on === 2) m1.compose(q.p, q1.identity(), s1.set(q.r * (2 + hash(i) * 2.6), .0006, q.r * (2 + hash(i, 5) * 2.6))); else { const v = q.v.length(); q1.setFromUnitVectors(UP, t1.copy(q.v).divideScalar(v || 1)); m1.compose(q.p, q1, s1.set(q.r, q.r * (1 + Math.min(3.4, v * .55)), q.r)); } this.D.setMatrixAt(i, m1); } this.D.instanceMatrix.needsUpdate = true;
  }
  /** hip: the middle of you. held: where that ankle is; loose: where the other one has got to. toe: which way your toes point. */
  legs(hip, held, loose, toe, side = 1) {
    [held, loose].forEach((A, n) => {
      const [T, K, F] = this.L[n], H = t1.copy(hip), across = t2.crossVectors(UP, t3.copy(held).sub(hip).setY(0).normalize()).multiplyScalar(.1 * (n ? -side : side)); H.add(across); const d = t3.copy(A).sub(H), far = d.length(), long = clamp(far / .885, 1, 1.6), l = Math.min(far, .885 * long), D = d.normalize(), a = .455 * long, b = .435 * long; const x = clamp((a * a + l * l - b * b) / (2 * a * l), -1, 1), k = t4.copy(toe).addScaledVector(D, -toe.dot(D)).normalize(), knee = H.clone().addScaledVector(D, a * x).addScaledVector(k, a * Math.sqrt(1 - x * x));
      for (const [M, P, Q] of [[T, H, knee], [K, knee, A]]) { const v = new V().copy(Q).sub(P), L = v.length(); M.visible = true; M.position.copy(P); M.quaternion.setFromUnitVectors(UP, v.divideScalar(L || 1)); M.scale.set(1, L, 1); M.updateMatrixWorld(true); }
      const y = new V().copy(knee).sub(A).normalize(), z = new V().copy(toe).addScaledVector(y, -toe.dot(y)).normalize(), xx = new V().crossVectors(y, z); F.visible = true; F.position.copy(A); F.quaternion.setFromRotationMatrix(m1.makeBasis(xx, y, z)); F.updateMatrixWorld(true);
    });
  }
}
