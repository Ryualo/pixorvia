// ═══════════════════════════════════════════════════════════════════════════════
// HOW IT MOVES
//
// There are no animation clips. Every frame the body decides on a posture, the limbs
// that carry it hold on to real points on the floor, wall or ceiling and step only when
// they have to, and everything else about it does as it likes.
//
//   gloo-body.js    the skeleton, measured off the owner's model
//   gloo-model.js   the model itself, fetched
//   gloo-skin.js    how it takes the light, and what happens to it
//   gloo-ceiling.js how it holds on to a ceiling, and gets about on one
//   gloo-slime.js   what hangs off it and what it leaves behind
//   GlooRig         posture, states, steps, reach, idle business, climbing, kills
//
// It only ever reads what the hunter is doing (speed, mode, shape, where it is looking).
// Nothing in here decides anything about the hunt.
// ═══════════════════════════════════════════════════════════════════════════════
import * as THREE from 'three';
import { disguiseGeometry, bodyMaterial, whenSculpted, sculptNow } from './bodies.js';
import { fetchBody } from './gloo-model.js';
import { JOINTS, B, ARMS, LEGS, HIP_Y, PB, AKIMBO, held, SKULL, JAW_SHUT } from './gloo-body.js';
import { glooMaterial, glintTexture } from './gloo-skin.js';
import { SlimeWebs, GlueStrands, GlueDrips, Residue, BLOT, HAND, FOOT } from './gloo-slime.js';
import { CeilingCrawl } from './gloo-ceiling.js';
import { clamp, lerp } from './sculpt.js';
import { Feet, Habits, Balance, POSES, leg } from './passenger.js';
export { GlueStrands, GlueDrips };

const Vec = THREE.Vector3, Quat = THREE.Quaternion;
const SIZE = 1.16, UP = new Vec(0, 1, 0), rnd = (a, b) => a + Math.random() * (b - a), ease = t => t * t * (3 - 2 * t), damp = (r, dt) => 1 - Math.exp(-r * dt);
const v1 = new Vec(), v2 = new Vec(), v3 = new Vec(), v4 = new Vec(), v5 = new Vec(), v6 = new Vec(), v7 = new Vec(), v8 = new Vec(), q1 = new Quat(), q2 = new Quat(), q3 = new Quat(), m1 = new THREE.Matrix4(), e1 = new THREE.Euler(0, 0, 0, 'YXZ');

/** The rotation whose x axis is `d` and whose y axis is `n` (made square to it). */
const fx = new Vec(), fy = new Vec(), fz = new Vec();
function frame(out, d, n) { fx.copy(d).normalize(); fy.copy(n).addScaledVector(fx, -n.dot(fx)); if (fy.lengthSq() < 1e-8) fy.set(fx.y, -fx.x, .01).addScaledVector(fx, -(fx.y * fx.x - fx.x * fx.y)); fy.normalize(); fz.crossVectors(fx, fy); return out.setFromRotationMatrix(m1.makeBasis(fx, fy, fz)); }

/* ═════════════════════════════ POSTURES ═════════════════════════════ */
// hip: height of the hips. pz: how far back they sit. pp/bp/cp: how far pelvis, belly and chest pitch forward.
// roll: how badly it sags towards the heavy arm. crutch: does that arm carry weight. low: do the others.
// flat: palm or fingertips. lift/tempo: how it steps. life: how restless the spare parts are. feel: an arm goes ahead of it.
const REST = { hip: .955, pz: 0, pp: .07, bp: .07, cp: .1, roll: .07, wide: 1, crutch: 0, low: 0, flat: 0, lift: .1, tempo: 1, life: .5, feel: 0, head: 0, jaw: 0, droop: 0 }, ANKLE = .13, BALL = .088;
const POSTURE = {
  idle: {}, settle: { hip: .9, pp: .16, bp: .22, cp: .3, roll: .2, life: .25, tempo: .7, head: .25, jaw: .1 },
  walk: { hip: .895, pp: .17, bp: .16, cp: .24, roll: .13, wide: 1.05, lift: .13, life: .55 },
  turn: { hip: .9, pp: .16, bp: .16, cp: .22, roll: .14, wide: 1.15, lift: .12, tempo: 1.25, life: .4 },
  // Down on its two long hands with its hips still high: the hands go out and feel, and then they are trusted with the weight
  stalk: { hip: .5, pz: -.22, pp: 1.12, bp: .22, cp: .12, roll: .08, wide: 1.5, crutch: 1, low: .6, flat: .55, lift: .19, tempo: .66, life: .22, head: -.05 },
  // Under anything, past anybody: folded up like something in a jar, belly near the deck, and even the little hands walk
  lurk: { hip: .262, pz: -.3, pp: 1.36, bp: .14, cp: -.06, roll: .03, wide: 2.3, crutch: 1, low: 1, flat: .95, lift: .12, tempo: .7, life: .16 },
  investigate: { hip: .85, pz: -.04, pp: .24, bp: .24, cp: .32, roll: .17, wide: 1.12, lift: .12, tempo: .85, life: .95, feel: .75 },
  pursue: { hip: .84, pz: -.06, pp: .42, bp: .26, cp: .24, roll: .12, wide: 1.1, lift: .22, tempo: 1.5, life: 1.1, jaw: .1 },
  crawl: { hip: .4, pz: -.32, pp: 1.3, bp: .1, cp: -.02, roll: .03, wide: 2.2, crutch: 1, low: 1, flat: .9, lift: .17, tempo: 1.2, life: .7 },
  climb: { hip: .33, pz: -.32, pp: 1.34, bp: .1, cp: .0, roll: .04, wide: 2.3, crutch: 1, low: 1, flat: 1, lift: .13, tempo: 1.45, life: .6 },
  land: { hip: .42, pz: -.12, pp: .9, bp: .32, cp: .2, roll: .06, wide: 1.75, crutch: 1, low: .6, flat: .85, lift: .12, tempo: 1.6, life: .2, head: -.2, jaw: .25 }
};
const KEYS = Object.keys(REST); for (const k in POSTURE) POSTURE[k] = { ...REST, ...POSTURE[k] };
// How quickly each state takes hold of the body
const HASTE = { lurk: 2.4, idle: 1.7, settle: 1.5, walk: 2.6, turn: 3, stalk: 1.9, investigate: 2.3, pursue: 6.5, crawl: 4.6, climb: 7, land: 6 };

// Things it does when it thinks it has a moment. [seconds in, seconds held, seconds out]
const ACTS = { listen: [.2, 2.8, .7], sag: [1.7, .7, .35], unfold: [2.1, 2.6, 1.3], weep: [1.2, 3.4, .3], offer: [2.3, 1.7, .9], gape: [1.4, 1.9, .6], count: [.9, 3.2, .7], rock: [1, 4.2, 1],
  brace: [1.3, 3, 1.2], pick: [1.5, 3.6, .9], squat: [1.4, 2.6, 1.5], inspect: [1.7, 2.6, 1.1], nothing: [.8, 4, .8] };
const ACT_NAMES = Object.keys(ACTS);

// What of it has bulk: [bone, where on the bone, how big a ball]
const BULK = [['pelvis', 0, .06, -.01, .165], ['belly', 0, 0, .03, .125], ['chest', 0, .12, .05, .185], ['mass', -.02, .02, 0, .15], ['horns', -.04, .1, -.05, .1], ['head', 0, .1, .04, .115], ['bigEl', 0, 0, 0, .07], ['topEl', 0, 0, 0, .06], ['bigHd', 0, 0, 0, .06], ['topHd', 0, 0, 0, .05], ['legRHk', 0, .03, -.02, .06], ['legLHk', 0, .03, -.02, .06]].map(q => [B[q[0]], ...q.slice(1)]);

/** A body with nothing in it yet, that can still be drawn and measured without complaint. */
function unmade() { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([], 3)); g.setAttribute('skinIndex', new THREE.Uint8BufferAttribute([], 4)); g.setAttribute('skinWeight', new THREE.Float32BufferAttribute([], 4)); g.boundingSphere = new THREE.Sphere(); g.boundingBox = new THREE.Box3(); return g; }

/* ═════════════════════════════ A LIMB ═════════════════════════════ */
// An arm is two bones and a hand. A leg is three and a foot: thigh, shank, and the long one below the hock that a person keeps inside their shoe.
class Limb {
  constructor(rig, d, arm) {
    const b = this.b = (arm ? ['Sh', 'El', 'Hd'] : ['Hip', 'Kn', 'Hk', 'Ft']).map(n => B[d.id + n]), P = d.p.map(p => new Vec(...p)), par = JOINTS[b[0]][1], T = P[P.length - 1];
    this.id = d.id; this.arm = arm; this.small = d.id === 'mid' || d.id === 'low'; this.side = d.side; this.rig = rig; this.par = par; this.L1 = P[0].distanceTo(P[1]); this.L2 = P[1].distanceTo(P[2]); this.L3 = arm ? 0 : P[2].distanceTo(P[3]); this.reach = this.L1 + this.L2 + this.L3; this.tip = b[b.length - 1];
    const dir = P[2].clone().sub(P[0]).normalize(), up = P[1].clone().sub(P[0]); up.addScaledVector(dir, -up.dot(dir)).normalize(); const n = new Vec().crossVectors(dir, up);
    this.pole0 = up; this.i1 = frame(new Quat(), P[1].clone().sub(P[0]), n).invert(); this.i2 = frame(new Quat(), P[2].clone().sub(P[1]), n).invert(); if (!arm) this.i3 = frame(new Quat(), P[3].clone().sub(P[2]), n).invert();
    this.rest = T.clone().sub(new Vec(...JOINTS[par].slice(2))); this.pole = up.clone(); this.hint = null;
    this.cur = T.clone(); this.vel = new Vec(); this.goal = new Vec(); this.hq = new Quat(); this.end = new Vec();
    // What it is holding on to, in the world
    this.W = new Vec(); this.N = new Vec(0, 1, 0); this.F = new Vec(0, 0, 1); this.from = new Vec(); this.fromN = new Vec(0, 1, 0); this.to = new Vec(); this.toN = new Vec(0, 1, 0); this.on = false; this.sw = 1; this.dur = .3; this.high = .1; this.hold = 0; this.peel = 0; this.jit = new Vec(); this.roof = null; this.odd = 1; this.want = false; this.need = 0;
    if (arm) {
      this.ax2 = P[2].clone().sub(P[1]).normalize(); this.tw = 0; this.s = d.hand.s; this.D0 = new Vec(...d.frame.D); this.N0 = new Vec(...d.frame.N); this.h0 = frame(new Quat(), this.D0, this.N0).invert(); { const f = d.fingers[2], P0 = new Vec(...d.p[2]); this.span = [f[0], f[1], f[2], d.claws[2]].reduce((n, q, i, a) => n + new Vec(...q).distanceTo(i ? new Vec(...a[i - 1]) : P0), 0) * .97; }
      this.fg = d.fingers.map((q, i) => { const D = new Vec(...q[1]).sub(new Vec(...q[0])).normalize(), ax = new Vec().crossVectors(D, this.N0).normalize(), E = new Vec(...d.claws[i]).sub(new Vec(...q[1])).normalize(); return { bend: Math.atan2(v1.crossVectors(D, E).dot(ax), D.dot(E)), F: rig.bones[B[d.id + 'F' + i]], G: rig.bones[B[d.id + 'G' + i]], ax, sp: this.N0.clone().multiplyScalar((i - 2.4) * .07 * -d.side), c: 0, want: 0, k: 5, t: rnd(0, 2) }; });
      this.g = { kind: 'drift', t: rnd(0, 2), at: new Vec(), k: 14 }; this.stiff = { big: 13, top: 20, mid: 26, low: 34 }[d.id]; this.grip = 0; this.splay = 0; this.droop = .5;
    } else {
      this.f0 = frame(new Quat(), new Vec(...d.frame.F), UP).invert();
      this.toes = d.toes.map((q, i) => { const D = new Vec(...q[1]).sub(new Vec(...q[0])).setY(0).normalize(); return { T: rig.bones[B[d.id + 'T' + i]], U: rig.bones[B[d.id + 'U' + i]], ax: new Vec().crossVectors(UP, D).normalize(), fan: (i > 3 ? -1.6 : i - 1.35) * d.side, c: 0, want: 0, k: 5, t: rnd(0, 3) }; });
    }
  }
  /** Shoulder or hip in the body's own space. */
  /** How far down it goes: right to the fingertips, unless the palm has to be flat. */
  reached(flat) { if (this.small) flat *= .25; return this.arm ? this.reach + this.span * lerp(.9, .5, flat) : this.reach; }
  base(out) { const p = this.rig.bones[this.par], b = this.rig.bones[this.b[0]]; return out.copy(b.position).applyQuaternion(p.Q).add(p.P); }
  /** Bend the limb so that its wrist or ankle is at T. */
  solve(T) {
    const R = this.rig, S = this.base(v1), par = R.bones[this.par], dir = v2.copy(T).sub(S), d0 = clamp(dir.length(), this.arm ? Math.abs(this.L1 - this.L2) + .03 : .2, this.reach * .9985); dir.normalize(); this.end.copy(S).addScaledVector(dir, d0);
    const pole = v3.copy(this.pole).applyQuaternion(par.Q); if (this.hint) pole.lerp(this.hint, this.hintW); const flat = p => { p.addScaledVector(dir, -p.dot(dir)); if (p.lengthSq() < 1e-5) p.set(this.side, 0, .3).addScaledVector(dir, -(this.side * dir.x + .3 * dir.z)); return p.normalize(); }; flat(pole);
    let d = d0; const K = v7.copy(this.end), L1 = this.L1, L2 = this.L2;
    if (!this.arm) { // Where the hock goes: behind the line from hip to ankle, by as much as the leg is folded. All three joints share the bend, as they do in a goat
      const L3 = this.L3, D = Math.max(Math.abs(L1 - L2) + .1, d0 / this.reach * (L1 + L2) * .985), c = clamp((d0 * d0 + L3 * L3 - D * D) / (2 * d0 * L3), -.3, 1), e = Math.sqrt(1 - c * c);
      v8.copy(dir).multiplyScalar(-c).addScaledVector(pole, -e); K.addScaledVector(v8, L3);
      if (this.roof !== null && K.y > this.roof) { v8.y -= (K.y - this.roof) / L3; v8.normalize(); K.copy(this.end).addScaledVector(v8, L3); }                          // and not through the ceiling
      dir.copy(K).sub(S); d = dir.length(); dir.divideScalar(d || 1); d = clamp(d, Math.abs(L1 - L2) + .02, (L1 + L2) * .9995); K.copy(S).addScaledVector(dir, d); flat(pole);
    }
    const ca = clamp((L1 * L1 + d * d - L2 * L2) / (2 * L1 * d), -1, 1), sa = Math.sqrt(1 - ca * ca), n = v4.crossVectors(dir, pole), d1 = v5.copy(dir).multiplyScalar(ca).addScaledVector(pole, sa), d2 = v6.copy(K).sub(S).addScaledVector(d1, -L1);
    R.orient(this.b[0], frame(q1, d1, n).multiply(this.i1)); R.orient(this.b[1], frame(q1, d2, n).multiply(this.i2)); if (!this.arm) { R.orient(this.b[2], frame(q1, v8.copy(this.end).sub(K), n).multiply(this.i3)); }
  }
}

/* ═════════════════════════════ RIG ═════════════════════════════ */
const STAIR = [[1, 0], [-1, 0], [0, 1], [0, -1]], GRADE = Math.atan2(3.12, 4.6);       // which way is up, and how steep (ferry-world.js: floorAt)
export class GlooRig {
  constructor(U, { lite = false } = {}) {
    this.U = U || {}; for (const [k, v] of [['uWarp', 1], ['uShudder', 0], ['uMelt', 0], ['uHuman', 0], ['uMaw', 0], ['uFaceOn', 0], ['uStrain', 0], ['uSkull', 0]]) this.U[k] ||= { value: v }; for (const k of ['uFaceL', 'uFaceR']) this.U[k] ||= { value: new THREE.Vector4() };
    this.lite = lite; const root = this.root = new THREE.Group(); root.name = 'Root';
    this.bones = JOINTS.map(([name, p, x, y, z]) => { const b = new THREE.Bone(), q = JOINTS[p]; b.name = name; b.position.set(x - (q ? q[2] : 0), y - (q ? q[3] : 0), z - (q ? q[4] : 0)); b.Q = new Quat(); b.P = new Vec(x, y, z); return b; });
    JOINTS.forEach(([, p], i) => (p < 0 ? root : this.bones[p]).add(this.bones[i]));
    const b = this.bones, g = n => b[B[n]]; this.pelvis = g('pelvis'); this.loin = g('loin'); this.belly = g('belly'); this.chest = g('chest'); this.neck = g('neck'); this.nape = g('nape'); this.headBone = g('head'); this.jaw = g('jaw'); this.torsoPivot = this.belly; this.pelvis0 = this.pelvis.position.clone(); this.head0 = this.headBone.position.clone(); this.jaw0 = this.jaw.position.clone();
    this.limb = {}; for (const a of ARMS) this.limb[a.id] = new Limb(this, a, true); for (const l of LEGS) this.limb[l.id] = new Limb(this, l, false);
    const L = this.limb; this.A = [L.big, L.top, L.mid, L.low]; this.G = [L.legR, L.legL]; this.all = [...this.G, ...this.A];
    this.arms = [[-1, 'big'], [1, 'top'], [1, 'mid'], [-1, 'low']].map(([sx, id]) => ({ sx, shoulder: g(id + 'Sh'), elbow: g(id + 'El'), hand: g(id + 'Hd') })); this.legs = [[-1, 'legR'], [1, 'legL']].map(([sx, id]) => ({ sx, hip: g(id + 'Hip'), knee: g(id + 'Kn'), hock: g(id + 'Hk'), foot: g(id + 'Ft'), lastStepSign: 0 }));
    // Weight that is only loosely attached: [bone, stiffness, damping, how much it feels a jolt]
    this.loose = [['mass', 95, 7, .05], ['horns', 170, 6, .03], ['flab', 60, 5, .09], ['gut', 75, 5.5, .07]].map(([n, k, c, m]) => ({ b: g(n), k, c, m, x: 0, z: 0, vx: 0, vz: 0, p: new Vec(), v: new Vec(), first: true }));

    // Three weights of the same body on the same bones (gloo-model.js). Nothing is drawn until one of them has come
    this.mat = glooMaterial(this.U); { const dot = (r, g, b, s) => { const t = new THREE.DataTexture(new Uint8Array([r, g, b, 255]), 1, 1); if (s) t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; return t; }, s = dot(255, 200, 0); Object.assign(this.mat, { map: dot(110, 80, 60, true), normalMap: dot(128, 128, 255), roughnessMap: s, aoMap: s }); }          // something in every slot from the start: a slot that is filled later means the material has to be made all over again
    this.matFar = glooMaterial(this.U, { far: true }); this.mesh = new THREE.SkinnedMesh(unmade(), this.mat); this.ready = false; this.lod = {};
    fetchBody(lite, (n, g) => { if (this.gone) return; this.lod[n] = g; this.ready = true; this.detail(this.nearWas ?? 0); }, ({ map, normalMap, surface }) => { Object.assign(this.mat, { map, normalMap, roughnessMap: surface, aoMap: surface }); });
    this.mesh.customDepthMaterial = this.mat.userData.depth; this.mesh.castShadow = this.mesh.receiveShadow = true; this.mesh.frustumCulled = false; root.add(this.mesh); root.updateMatrixWorld(true); this.mesh.bind(new THREE.Skeleton(b));
    this.passenger = new Passenger(root);

    // Faint retro-reflection for when all you can see of it is that
    this.eyeMat = new THREE.SpriteMaterial({ map: glintTexture(), transparent: true, opacity: 0, depthWrite: false, fog: false, blending: THREE.AdditiveBlending });
    this.eyes = [-1, 1].map(s => { const e = new THREE.Sprite(this.eyeMat); { const q = SKULL.eyes[s < 0 ? 0 : 1], j = JOINTS[B.head]; e.position.set(q[0] - j[2], q[1] - j[3], q[2] - j[4] + SKULL.r + .012); } this.headBone.add(e); return e; });
    root.skeleton = { getBoneByName: () => this.headBone };

    this.form = { melt: 0, ceil: 0, crawl: 0, human: 0 }; this.p = { ...POSTURE.idle }; this.state = 'idle'; this.stateT = 0; this.t = 0; this.act = null; this.actT = 3; this.heat = 0; this.stride = 0;
    this.rv = new Vec(); this.gp = new Vec(); this.gy = 0; this.fresh = true; this.lag = 0; this.spin = 0; this.bob = { y: 0, v: 0, r: 0, rv: 0, p: 0, pv: 0 }; this.sh = new Vec(); this.brth = 0;
    this.hq = new Quat(); this.look = { yaw: 0, pitch: 0, t: 1, wy: 0, wp: 0, roll: 0, tick: 0 }; this.climbA = 0; this.climbS = 1; this.wallD = 0; this.wallK = 0; this.wallOn = 0; this.H = 4.4;
    this.at0 = new Vec(); this.room = new Vec(); this.needV = new Vec();      // see makeRoom
    this.over = new CeilingCrawl(this); this.hangK = 0; this.air = null; this.airV = 0; this.pitchM = 0; this.slime = null; this.onTouch = this.onLift = this.onLand = null; this.id = { head: B.head, chest: B.chest, belly: B.belly, pelvis: B.pelvis, big: B.bigSh, top: B.topSh, mid: B.midSh, low: B.lowSh, legR: B.legRKn, legL: B.legLKn }; this.world = null; root.scale.setScalar(SIZE); this.neutral();
  }

  /** Give it somewhere to be: the scene its slime hangs in, and the world it can touch. */
  inhabit(scene, strands, drips) { this.webs = new SlimeWebs(scene, this, { lite: this.lite }); this.residue = new Residue(scene, this.lite ? 44 : 96); this.strands = strands; this.drips = drips; }

  /** Each weight of it, to be drawn once before it is needed (ready.js: prime). Whoever asks takes them away again. */
  spares() { return Object.entries(this.lod).map(([n, g]) => { const m = new THREE.SkinnedMesh(g, n === 'far' ? this.matFar : this.mat); m.customDepthMaterial = this.mesh.customDepthMaterial; m.castShadow = m.receiveShadow = true; m.frustumCulled = false; this.root.add(m); m.bind(this.mesh.skeleton, this.mesh.bindMatrix); return m; }); }
  /** Go through the motions, once, where nobody can see or hear: a browser is slow at anything it has never done before, and the first time it walked into view was a bad moment to find that out (ready.js). */
  rehearse(world) {
    if (this.rehearsed || !this.ready) return; this.rehearsed = true; const on = ['onTouch', 'onLift', 'onLand', 'onSplat'].map(k => [k, this[k]]), vis = this.mesh.visible, g = this.root.parent, at = g?.position.clone(), { webs, residue, strands, drips } = this; for (const [k] of on) this[k] = null; this.webs = this.residue = this.strands = this.drips = null;
    try {
      const s = { speed: 0, reach: 0, mode: 'PATROL', peeking: false, lit: false, agony: false, chasing: false, H: 4.4, world, shown: true, drop: false, lean: false, jaw: .1, headRoll: 0, headYaw: 0, lookYaw: 0, lookPitch: 0, snap: false, near: 5, act: '', still: false, sea: null, note: 0, cam: null };
      for (const [n, chasing, speed, form] of [[25, false, 0, {}], [40, false, 2, {}], [50, true, 6, {}], [35, true, 4, { crawl: 1 }], [40, true, 3, { ceil: 1 }]]) { Object.assign(this.form, { melt: 0, ceil: 0, crawl: 0, human: 0 }, form); for (let i = 0; i < n; i++) { if (g) g.position.z += speed / 60; this.pose(1 / 60, { ...s, chasing, speed, mode: chasing ? 'CHASE' : 'PATROL' }); } }
      this.form.ceil = 0; for (let i = 0; i < 25; i++) this.strike(1 / 60, { torsoPitch: .3, torsoRoll: 0, torsoYaw: 0, torsoY: 1.1, shift: 0, neck: 0, headPitch: 0, headYaw: 0, headRoll: 0, jawOpen: 1, maw: 0, armPitchL: -1.4, armPitchR: -1.4, armRollL: 0, armRollR: 0, elbowPitchL: -.5, elbowPitchR: -.5, gripClose: 0 });
    } catch (e) { console.warn('rehearse', e); }
    if (g) g.position.copy(at); Object.assign(this, { webs, residue, strands, drips }); for (const [k, f] of on) this[k] = f; this.neutral(); this.mesh.visible = vis;
  }
  set visible(v) { this.root.visible = v; }
  headWorld(out) { return this.headBone.localToWorld(out.set(-.002, .056, .125)); }

  /* ── Joints: Q and P are a bone's rotation and place in the body's own space ── */
  place(i) { const b = this.bones[i], p = this.bones[JOINTS[i][1]]; b.P.copy(b.position).applyQuaternion(p.Q).add(p.P); b.Q.multiplyQuaternions(p.Q, b.quaternion); return b; }
  orient(i, Q) { const b = this.bones[i], p = this.bones[JOINTS[i][1]]; b.Q.copy(Q); b.P.copy(b.position).applyQuaternion(p.Q).add(p.P); b.quaternion.copy(p.Q).invert().multiply(Q); }
  toWorld(v) { return v.applyMatrix4(this.root.matrixWorld); }
  toBody(v) { return v.applyMatrix4(this.inv); }

  /** Back to a neutral standing body (used before anything else takes over the joints). */
  neutral() {
    Object.assign(this.form, { melt: 0, ceil: 0, crawl: 0, human: 0 }); this.U.uMelt.value = this.U.uHuman.value = this.U.uMaw.value = 0;
    this.root.position.set(0, 0, 0); this.root.rotation.set(0, 0, 0); this.root.scale.setScalar(SIZE); this.act = null; this.air = null; this.hangK = 0; this.mesh.visible = this.ready; this.passenger.mesh.visible = false; this.climbA = this.wallK = this.wallOn = 0; this.lag = 0; this.relax();
    Object.assign(this.p, POSTURE.idle); this.state = 'idle'; this.fresh = true; this.webs?.hide(); this.cloak(0);
  }
  /** Its neck back to its own length, its jaw back in its socket, its face its own. */
  relax() {
    if (!this.bent) return; this.bent = false; this.headBone.position.copy(this.head0); this.jaw.position.copy(this.jaw0); this.U.uFaceOn.value = this.U.uStrain.value = this.U.uSkull.value = 0; this.U.uFaceL.value.set(0, 0, 0, 0); this.U.uFaceR.value.set(0, 0, 0, 0); for (const a of this.A) { a.force = null; if (a.fo) a.fo.stiff = 0; }
  }
  /** What is on its face. L, R: { snarl, brow, socket, cheek, strain, skull }, its own left and right (fright.js: Face). */
  face(L, R) {
    this.bent = true; const U = this.U; U.uFaceOn.value = 1; U.uFaceL.value.set(L.snarl, L.brow, L.socket, L.cheek); U.uFaceR.value.set(R.snarl, R.brow, R.socket, R.cheek); U.uStrain.value = Math.max(L.strain, R.strain); U.uSkull.value = (L.skull + R.skull) / 2;
  }
  /** Fold away everything a passenger would not have. */
  cloak(hu) { const k = Math.max(.02, 1 - hu); for (const n of ['topSh', 'midSh', 'lowSh', 'horns']) this.bones[B[n]].scale.setScalar(k); this.bones[B.mass].scale.setScalar(lerp(1, .45, hu)); }

  /** Its eyes are blank and set in bone: there is nothing in them to turn. What looks at you is the whole head, and it does that a few degrees at a time (spine, below). */
  updateEyes() {}

  /* ═════════════ STATES ═════════════ */
  /** What it is doing, as far as its muscles are concerned. */
  choose(dt, s) {
    const f = this.form, moving = s.speed > .22, turning = Math.abs(this.spin) > .75; this.stateT += dt;
    if (s.chasing || s.agony) this.heat = 1; else this.heat = Math.max(0, this.heat - dt * .28);
    let n = this.air !== null || this.landed > 0 ? 'land' : this.climbA > .06 || f.ceil > .04 || this.wallOn ? 'climb' : f.crawl > .3 ? (s.chasing || s.speed > 1.7 || s.agony ? 'crawl' : 'lurk') : s.chasing ? 'pursue' : s.mode === 'INVESTIGATE' || s.mode === 'SEARCH' ? 'investigate'
      : moving && (s.near < 13 || s.peeking) ? 'stalk' : moving ? 'walk' : turning ? 'turn' : this.heat > .25 || (this.state === 'settle' && this.stateT < 2.6) || ['walk', 'stalk', 'crawl', 'lurk', 'climb', 'pursue', 'investigate'].includes(this.state) ? 'settle' : 'idle';
    if (n !== this.state) { const urgent = n === 'pursue' || n === 'climb' || n === 'crawl' || n === 'lurk' || n === 'land'; if (urgent || this.stateT > .4) { this.state = n; this.stateT = 0; if (!urgent) this.actT = Math.max(this.actT, .8); } }
    return this.state;
  }

  /**
   * s: { t, speed, reach, lit, agony, chasing, jaw, headYaw, lookYaw, lookPitch, headRoll, snap, H, near, still, mode, peeking, silent, act, world, shown, sea, note, cam }
   * form blends between bodies: standing, crawling, on the ceiling, a passenger, a puddle.
   */
  pose(dt, s) {
    // Nobody can count its frames from the far end of a corridor, or through a wall. It still moves: in bigger steps
    { const far = s.near ?? 0, each = s.snap || s.still || this.fresh || this.air !== null ? 1 : !s.shown ? 3 : far > 34 ? 3 : far > 20 ? 2 : 1; this.owed = (this.owed || 0) + dt; if (each > 1 && (this.skip = (this.skip || 0) + 1) % each) return; dt = Math.min(this.owed, each > 1 ? .1 : 1); this.owed = 0; }
    if (this.bent) this.relax(); const raw = dt; dt = Math.min(dt, each2(s)); this.t += dt; this.world = s.world; this.quiet = !s.shown; const f = this.form, hu = f.human * (1 - f.crawl), melt = f.melt, still = s.still;
    this.U.uMelt.value = melt; this.U.uHuman.value = hu; this.cloak(hu); this.root.scale.setScalar(lerp(SIZE, .8, hu));
    if (hu > .3 && s.shown && !this.passenger.ready) sculptNow('disguise'); this.passenger.mesh.visible = this.passenger.ready && hu > .3 && melt < .5; this.mesh.visible = this.ready && (!this.passenger.ready || hu < .9 || melt >= .5); if (hu > .02) this.passenger.pose(raw, s); else if (!this.passenger.feet.fresh) this.passenger.settle();

    this.detail(s.near ?? 0); this.travel(dt, s); this.choose(dt, s); this.surface(dt, s);
    const P = this.p, T = POSTURE[this.state], k = damp(HASTE[this.state] * (this.stateT < .3 ? .7 : 1), dt); for (const q of KEYS) P[q] += (T[q] - P[q]) * k;
    const v = this.v, act = this.business(dt, s, v);

    // ── Posture, and everything that disturbs it
    const G = this.goalP || (this.goalP = {}); for (const q of KEYS) G[q] = P[q]; G.yaw = 0; G.sx = 0; G.neck = 0; G.headRoll = 0; G.headPitch = 0; G.maw = 0; G.droop = 0; for (const a of this.A) { a.force = null; a.fk = 14; } for (const l of this.G) l.roof = null; const hk = this.hangK; if (hk > 0) this.over.choose(dt, s, hk);
    if (act) act(G); this.holding = s.hold || null; if (s.hold) for (const id in s.hold) this.grasp(this.limb[id], s.hold[id]);
    if (!hk) this.carriage(dt, G, s, act);
    this.brth += dt * (s.chasing ? 5.2 : 1.25 + .5 * Math.sin(this.t * .23) + .35 * Math.sin(this.t * .61)); const br = Math.sin(this.brth) * (still ? .3 : 1), n = q => Math.sin(this.t * q) * .5 + Math.sin(this.t * q * 1.83 + q * 7) * .32 + Math.sin(this.t * q * .37 + q) * .4;
    const life = still ? 0 : G.life; G.pp += n(.31) * .035 * life; G.bp += n(.43) * .04 * life - br * .012; G.cp += n(.37) * .05 * life + br * .022; G.roll += n(.27) * .06 * life; G.yaw += n(.23) * .1 * life; G.hip += n(.19) * .02 * life + br * .004;
    if (hk > 0) this.over.posture(dt, G, s, hk);
    if (s.agony && !hk) { G.cp += .3 + rnd(-.12, .12); G.roll += rnd(-.22, .22); G.yaw += rnd(-.3, .3); G.hip -= .1; }
    if (s.lit && !s.agony) { G.roll += Math.sin(this.t * 29) * .025; G.yaw += Math.sin(this.t * 23) * .03; }
    const close = s.chasing ? clamp((3.4 - s.near) / 1.6, 0, 1) : 0; if (!hk) { G.crutch *= 1 - close; G.cp -= close * .16; G.hip += close * .07; } G.maw = Math.max(G.maw, s.chasing ? clamp((6 - s.near) / 4, .05, 1) * (.8 + .2 * Math.sin(this.t * 13)) : .05 + .04 * br);
    G.jaw += (s.jaw || 0) * .72 + (this.saying || 0) * .62 - .1 + (s.agony ? .2 : 0) + Math.max(0, Math.sin(this.t * .41) - .8) * 1.1 * life;
    this.reachK = s.reach || 0; this.close = close; this.headYaw = s.headYaw || 0; this.lookPitch = s.lookPitch || 0; this.snapYaw = s.snap ? clamp(s.lookYaw || 0, -2.7, 2.7) : null; this.headRoll = (s.headRoll || 0) * (still ? 0 : 1);

    if (melt > .7 || hu > .97) { this.fresh = true; this.air = null; this.step0(); }
    if (hk > 0) this.over.body(dt, G);
    this.spine(dt, G, still); this.makeRoom(dt); this.support(dt, G, s); this.reachOut(dt, G, s); this.wobble(dt, still); this.finish(dt, melt > .25 || hu > .15 ? 0 : 1, s);
    this.U.uMaw.value += (G.maw * (1 - hu) - this.U.uMaw.value) * damp(G.maw > this.U.uMaw.value ? 9 : 4, dt);
  }

  /**
   * What an animal this size cannot help. It leans into a start and sits back into a stop; it banks into a turn; and standing about,
   * it never has its weight on both feet: a long time on the good leg, a short time on the thin one, and it drops into each like something set down.
   */
  carriage(dt, G, s, busy) {
    const v = this.rv.z, a = clamp((v - (this.v0 ?? v)) / Math.max(dt, .004), -14, 14); this.v0 = v; this.push = lerp(this.push || 0, a, damp(7, dt)); const p = clamp(this.push / 9, -1, 1), up = 1 - G.low * .7;
    G.pp += p * (p > 0 ? .3 : .42) * up; G.cp += p * .12 * up; G.pz -= p * (p > 0 ? .02 : .1); G.hip -= Math.abs(p) * .05 * up; if (p < 0) { G.wide += -p * .25; G.headPitch += p * .2; }
    G.roll += clamp(this.spin * Math.min(1, this.v / 2) * .09, -.24, .24);
    const W = this.weight || (this.weight = { side: -1, t: 2, k: 0 }), idle = this.v < .15 && G.low < .3 && !s.still && !s.agony && this.air === null; if ((W.t -= dt) <= 0) { W.side = -W.side; W.t = W.side < 0 ? rnd(4, 11) : rnd(1.2, 3.6); }
    W.k += ((idle ? W.side * (W.side < 0 ? 1 : .7) : 0) - W.k) * damp(idle ? 2.4 : 6, dt); const w = W.k * (busy ? .4 : 1); G.sx += w * .075; G.roll -= w * .085; G.yaw += w * .1; G.hip -= Math.abs(w) * .014; G.pz += w * .02;
    this.brace(dt, G, s);
  }
  /** One hand is busy with somebody, and the rest of it goes about on what is left. H: as for strike's `hold`. */
  grasp(l, H) {
    if (!l || !(H?.w > .01)) return; const F = l.fo || (l.fo = { at: new Vec(), D: new Vec(), N: new Vec() }), S = l.base(v1); this.toBody(v2.set(H.x, H.y, H.z)); v3.copy(v2).sub(S).normalize(); if (H.in) v3.set(H.in[0], H.in[1], H.in[2]).transformDirection(this.inv);
    F.D.copy(v3); F.N.set(-l.side, -.25, -.25).normalize(); F.at.copy(v2).addScaledVector(v3, -l.span * (H.palm ?? .62)); F.w = H.w; F.curl = H.curl ?? .6; F.grip = F.pole = null; F.stiff = 150; l.force = F;
  }
  /** Where the middle of a hand really is, in the world, whatever it was told. */
  palmAt(id, out, palm = .62) { const l = this.limb[id]; return this.bones[l.tip].localToWorld(out.copy(l.D0).multiplyScalar(l.span * palm)); }
  /**
   * Hands that are not being walked on look for the ship: the frame of a doorway, the wall as it goes by. One takes hold, the body goes past it, and it is
   * let go of late. Only the long arms, never both at once, and never the same way twice running.
   */
  brace(dt, G, s) {
    const w = this.world, g = this.root.parent; if (!w || !g) return;
    for (const l of [this.limb.big, this.limb.top]) {
      const b = l.hold2 || (l.hold2 = { w: 0, on: false, t: rnd(.5, 3), at: new Vec(), N: new Vec(), D: new Vec() }), other = (l.id === 'big' ? this.limb.top : this.limb.big).hold2; b.t -= dt;
      const may = !l.on && !l.want && G.crutch < .5 && !s.still && !s.agony && !(s.reach > .05) && this.air === null && this.climbA < .02 && this.form.melt < .05 && this.form.human < .05 && !l.force;
      if (b.on) { const S = l.base(v1), p = this.toBody(v2.copy(b.at)), d = p.distanceTo(S), behind = p.z - S.z; if (!may || d > l.reach + l.span * .6 || behind < -.42 || b.t <= 0) { b.on = false; b.t = rnd(.5, 3.5) * (this.v > .3 ? 1 : 2.2); if (b.w > .8) this.onLift?.(l, 'wall', b.at); } }
      else if (may && b.t <= 0 && !other?.on) {
        b.t = rnd(.25, .6); const S = this.toWorld(l.base(v1)), y = g.rotation.y, dx = Math.cos(y) * l.side, dz = -Math.sin(y) * l.side, fx = Math.sin(y), fz = Math.cos(y), far = (l.reach + l.span * .35) * SIZE * .86, a = rnd(.1, .75) * (this.v > .2 ? 1 : .5), X = dx * Math.cos(a) + fx * Math.sin(a), Z = dz * Math.cos(a) + fz * Math.sin(a);
        for (let d = .22; d < far; d += .06) if (w.blocked(S.x + X * d, S.z + Z * d, true)) { let e = d; for (let q = d - .06; q < d; q += .01) if (w.blocked(S.x + X * q, S.z + Z * q, true)) { e = q; break; } this.wallNormal(w, S, v3.set(X, 0, Z), e, b.N, v4.set(0, S.y, 0)); if (Math.abs(b.N.x * X + b.N.z * Z) < .35) break;
          b.at.set(S.x + X * e, Math.min(S.y + rnd(-.28, .22), g.position.y + 2.35), S.z + Z * e); b.on = true; b.hit = false; b.t = rnd(.8, 2.6) * (this.v > .3 ? 1 : 2.4); b.up = rnd(.2, 1); break; }
      }
      b.w += ((b.on ? 1 : 0) - b.w) * damp(b.on ? 7 : 5, dt); if (b.w < .02) continue;
      const F = l.fo || (l.fo = { at: new Vec(), D: new Vec(), N: new Vec() }), n = v3.copy(b.N).transformDirection(this.inv); F.D.copy(v2.set(0, b.up ?? .6, .8)).addScaledVector(n, -n.dot(v2)).normalize(); F.N.copy(n).negate(); this.toBody(F.at.copy(b.at)).addScaledVector(F.D, -l.span * .45).addScaledVector(n, .05 * l.s); F.w = b.w; F.curl = -.2; F.grip = null; F.pole = null; F.stiff = 90; l.force = F;
      if (b.on && !b.hit && b.w > .86) { b.hit = true; this.onTouch?.(l, 'wall', .3 + .5 * clamp(this.v / 3, 0, 1), b.at); if (!this.quiet && this.residue && s.near < 20) this.residue.lay(b.at, b.N, v4.set(0, 1, 0), l.s * .21 * SIZE, l.s * .22 * SIZE, HAND, rnd(9, 16)); G.roll += l.side * .04; }
    }
  }

  /** Past a few metres nobody can count its ribs: the same body with fewer triangles, same bones, same outline. */
  detail(near) {
    this.nearWas = near; const L = this.lod, was = this.level, edge = this.lite ? [0, 9] : [6.5, 17], want = near < edge[0] + (was === 'near' ? .8 : 0) ? 'near' : near < edge[1] + (was === 'far' ? -1.2 : 1.2) ? 'mid' : 'far';
    const n = L[want] ? want : L.mid ? 'mid' : L.near ? 'near' : L.far ? 'far' : null; if (n === was || !n) return; this.level = n; this.mesh.geometry = L[n]; this.mesh.material = n === 'far' ? this.matFar : this.mat;
  }
  /** How it is really moving, whatever moved it. */
  travel(dt, s) {
    const g = this.root.parent; if (!g) { this.v = 0; this.gvel = v1.set(0, 0, 0); return; }
    const yaw = g.rotation.y, dx = g.position.x - this.gp.x, dz = g.position.z - this.gp.z, jump = Math.hypot(dx, dz) > 1.3; if (jump) this.fresh = true;
    let dy = Math.atan2(Math.sin(yaw - this.gy), Math.cos(yaw - this.gy)); if (this.fresh) dy = 0; const c = Math.cos(yaw), n = Math.sin(yaw), inv = this.fresh || dt < 1e-5 ? 0 : 1 / dt / SIZE;
    v1.set((dx * c - dz * n) * inv, 0, (dx * n + dz * c) * inv); if (v1.length() > 9) v1.setLength(9); this.rv.lerp(v1, damp(14, dt)); if (this.fresh) this.rv.set(0, 0, 0); this.v = this.rv.length();
    this.spin = lerp(this.spin, dy / Math.max(dt, .004), damp(8, dt)); this.gp.copy(g.position); this.gy = yaw;
    // The hips are the last to hear about a turn; the feet find out when they are twisted under it
    this.lag = clamp(this.lag + dy, -.95, .95); this.lag *= 1 - damp(this.v > 1.5 ? 6.5 : 1.7, dt);
  }

  /** Floor, wall or ceiling: turn the whole frame of reference over, by way of whatever wall is nearest. */
  surface(dt, s) {
    const f = this.form, w = s.world, g = this.root.parent; this.H = s.H || 4.4;
    if (w && g) {
      // Which wall, if any, is the hunt's decision (monster.js: wallTick), so that everybody aboard sees it on the same one. This only finds out how far away it is
      const free = this.climbA < .02 && !this.wallOn, on = s.wall && f.melt < .02 && f.human < .02 && f.ceil < .1 ? s.wall : 0;
      if (free && (f.ceil > .01 || on)) { const l = this.probe(w, -1), r = this.probe(w, 1); this.climbS = on || (l && (!r || l < r) ? -1 : 1); this.wallD = (on ? on < 0 ? l : r : l && r ? Math.min(l, r) : l || r) || 0; }
      if (on && on === this.climbS && this.wallD) { this.wallOn = 1; const d = this.probe(w, this.climbS); if (d) this.wallD += (d - this.wallD) * damp(6, dt); } else this.wallOn = 0;
    }
    // On stairs its floor is the slope of them, as far as it is down on its hands; standing, it only leans
    const up1 = w?.stairsAt && g ? w.stairsAt(g.position.x, g.position.z) : 0; let tp = 0, tr = 0; if (up1) { const [ux, uz] = STAIR[up1 - 1], y = g.rotation.y, k = lerp(.12, 1, f.crawl) * (1 - f.human) * GRADE; tp = -(Math.sin(y) * ux + Math.cos(y) * uz) * k; tr = (Math.cos(y) * ux - Math.sin(y) * uz) * k; this.wallOn = 0; }
    if (this.fresh) { this.tiltP = tp; this.tiltR = tr; } else { this.tiltP = lerp(this.tiltP || 0, tp, damp(7, dt)); this.tiltR = lerp(this.tiltR || 0, tr, damp(7, dt)); }
    // Letting go is a decision (s.drop). Running out of ceiling is not: then it goes back down the way it came
    if (this.landed > 0) this.landed -= dt; if (this.air === null && s.drop && this.hangK > .8 && s.shown !== false && !this.fresh) this.release();
    const want = this.air !== null ? 0 : Math.max(f.ceil > .001 ? 1 : 0, this.wallOn > 0 ? .5 : 0), up = want > this.climbA, slow = (this.climbA > .5 ? .62 : 1.35) * (s.speed > 2.2 || s.chasing ? 1 : .68); if (s.shown === false && !this.wallOn) this.climbA = want;
    else if (f.ceil < .001 && !this.wallOn || up) this.climbA = clamp(this.climbA + clamp(want - this.climbA, -dt * (this.climbA > .5 ? 1.1 : 1.9), dt * slow), 0, 1); else if (f.ceil < this.climbA && !this.wallOn) this.climbA = Math.max(want ? f.ceil : 0, this.climbA - dt * (this.climbA > .5 ? 1.1 : 1.9));
    // Up the wall on its belly; then its arms go back over its head, take the ceiling, and it swings out from the wall underneath, spine to the plating. The two halves turn opposite ways
    const A = this.climbA, lo = ease(Math.min(1, A * 2)), hi = this.hangK = A > .5 ? ease(A * 2 - 1) : 0, th = (hi ? 1 - hi : lo) * Math.PI / 2; this.theta = th * this.climbS;
    this.root.rotation.set(this.tiltP * (1 - hi), 0, this.theta + this.tiltR * (1 - hi)); this.at0.set(this.climbS * this.wallD * Math.sin(th), this.H * (hi ? .5 + .5 * hi : .5 * lo), 0); this.settleIn();
    this.down = (this.down || new Vec()).set(0, -1, 0).applyAxisAngle(v1.set(0, 0, 1), -this.theta);      // gravity, as the body feels it
  }
  /** Every hold at once. The frame goes from the ceiling to the floor and the body stays where it was, with nothing under it. */
  release() {
    const h = this.H / this.root.scale.y; for (const l of this.all) { if (l.on) this.lift(l, { near: 3 }); l.on = false; l.sw = 1; l.vel.set(0, 0, 0); l.cur.y += h; }
    this.air = h + this.pelvis.P.y; this.airV = 0; this.climbA = 0; this.hangK = 0; const P = this.p, H = this.over.p; Object.assign(P, POSTURE.land, { pp: H.pp, bp: H.bp, cp: H.cp, pz: H.pz, roll: H.roll }); this.pelvis.P.y += h; this.state = 'land'; this.stateT = 0;
  }
  /** Falling, and the end of it. Feet and the big hand first, then everything else arrives. */
  fall(dt, G, s) {
    const S = this.root.scale.y, floor = POSTURE.land.hip * HIP_Y; this.airV -= 19 / S * dt; this.air += this.airV * dt; G.life = 0; G.crutch = 0; G.low = 0; if (this.air > floor) return;
    this.air = null; this.landed = .62; this.bob.y = 0; this.bob.v = Math.max(-3.4, this.airV * .42); this.bob.pv += 2.2; this.bob.rv += rnd(-1.5, 1.5); G.crutch = 1; G.low = POSTURE.land.low; this.slam = true; this.onLand?.(-this.airV);
  }
  /** Put the frame where it belongs plus whatever room it has had to make for itself. */
  settleIn() {
    const y = this.root.parent ? this.root.parent.rotation.y : 0, c = Math.cos(y), n = Math.sin(y), r = this.room;
    this.root.position.set(this.at0.x + r.x * c - r.z * n, this.at0.y + r.y, this.at0.z + r.x * n + r.z * c);
    this.root.updateWorldMatrix(true, false); this.inv = (this.inv || new THREE.Matrix4()).copy(this.root.matrixWorld).invert();
  }
  /** No part of it may be inside the ship. Every lump of the trunk is held clear of walls, beams and deckhead, and the whole body shifts over to suit. */
  makeRoom(dt) {
    const w = this.world, need = this.needV.set(0, 0, 0), r = this.room; if (!w?.pushOut || !this.root.parent) return;
    if (this.form.melt < .6 && this.form.human < .5) for (let k = 0; k < 2; k++) for (const [i, x, y, z, rad] of BULK) {              // not on behalf of a passenger, who is thinner, and would be shoved about by nobody
      const b = this.bones[i]; this.toWorld(v1.set(x, y, z).applyQuaternion(b.Q).add(b.P)); v1.sub(r).add(need); v2.set(0, 0, 0);
      if (w.pushOut(v1.x, v1.y, v1.z, rad * this.root.scale.x, v2, 'pipe')) need.add(v2);
    }
    const h = Math.hypot(need.x, need.z); if (h > 1.1) { need.x *= 1.1 / h; need.z *= 1.1 / h; } need.y = clamp(need.y, -.5, .5);
    if (this.fresh) r.copy(need); else r.lerp(need, damp(need.lengthSq() > r.lengthSq() ? 18 : 4.5, dt)); this.settleIn();
  }
  /** The same for something on the end of an arm. Body space in, body space out. */
  keepOut(p, D, span, rad) {
    const w = this.world; if (!w?.pushOut || !this.root.parent) return; const S = this.root.scale.x;
    for (const far of [1, .35]) { v5.copy(p).addScaledVector(D, span * far); this.toWorld(v5); v6.set(0, 0, 0); if (w.pushOut(v5.x, v5.y, v5.z, rad * S, v6, 'pipe')) { const m = v6.length(); if (m > 1e-6) p.addScaledVector(v6.transformDirection(this.inv), m / S); } }
  }
  /** Something to climb, on one side or the other. */
  nearWall(w) { return this.probe(w, -1) > 0 || this.probe(w, 1) > 0; }
  /** Bulkhead frames stand out from the wall: get down before one of them. */
  wallClear(w, speed, side = this.climbS) {
    if (!w.over) return true; const g = this.root.parent, y = g.rotation.y, a = .9 + speed * .5, dx = Math.sin(y), dz = Math.cos(y), px = g.position.x + Math.cos(y) * side * 1.5, pz = g.position.z - Math.sin(y) * side * 1.5;
    const n = w.n, c = w.cell(px, pz), id = c.x * n + c.y; for (const k of [id, id + 1, id - 1, id + n, id - n]) { const l = w.over.get(k); if (l) for (const b of l) if (b.kind === 'jamb') { const x = (b.x0 + b.x1) / 2 - px, z = (b.z0 + b.z1) / 2 - pz, f = x * dx + z * dz; if (f > -.9 && f < a && Math.abs(x * dz - z * dx) < 1) return false; } }
    return true;
  }
  probe(w, side) { const g = this.root.parent, x = Math.cos(g.rotation.y) * side, z = -Math.sin(g.rotation.y) * side; for (let d = .5; d < 3; d += .12) if (w.blocked(g.position.x + x * d, g.position.z + z * d, true)) { for (let e = d - .12; e < d; e += .03) if (w.blocked(g.position.x + x * e, g.position.z + z * e, true)) return e; return d; } return 0; }

  /* ═════════════ BODY ═════════════ */
  spine(dt, G, still) {
    const b = this.bob, h = Math.min(dt, .033); b.v += (-b.y * 190 - b.v * 15) * h; b.y += b.v * h; b.rv += (-b.r * 120 - b.rv * 11) * h; b.r += b.rv * h; b.pv += (-b.p * 130 - b.pv * 12) * h; b.p += b.pv * h;
    if (this.air !== null) this.fall(dt, G);
    // Stand over whatever is holding it up
    let n = 0; v1.set(0, 0, 0); for (const l of this.all) if (l.on && l.sw >= 1) { v2.copy(l.W); this.toBody(v2); const w = l.arm ? .6 : 1; v1.x += (v2.x - l.hx) * w; v1.z += (v2.z - l.hz) * w; n += w; } if (n) v1.divideScalar(n);
    const [r, l] = this.G, lean = (r.on && r.sw < 1 ? .055 : 0) - (l.on && l.sw < 1 ? .045 : 0) - (this.limb.big.on && this.limb.big.sw >= 1 && this.limb.big.want ? .04 : 0); v1.x = clamp(v1.x * .32 + lean + G.sx, -.2, .2); v1.z = clamp(v1.z * .3, -.16, .16); v1.y = 0; if (this.fresh) this.sh.copy(v1); this.sh.lerp(v1, damp(this.v > 1.5 ? 9 : 4.5, dt));
    // The big arm is too short for the floor when it stands up. So every time it is due, the whole body falls onto it.
    const K1 = this.limb.big, due = K1.want && K1.on && !this.fresh && (K1.sw >= 1 ? 1 : ease(clamp((K1.sw - .3) / .5, 0, 1))), over = K1.base(v2).y - K1.reached(G.flat) * .95; this.heave = this.fresh ? 0 : Math.max(0, (this.heave || 0) + ((due ? clamp((this.heave || 0) + over * 1.4, 0, .34) * due : 0) - (this.heave || 0)) * damp(due ? 13 : 6, dt)); const hv = this.heave * (1 - G.low) * (this.hangK || this.air !== null ? 0 : 1), hk = this.hangK, C = this.over;
    const root = this.bones[0]; root.Q.identity(); root.P.set(0, 0, 0);
    const y = -this.lag * .85 + G.yaw * .4, hip = (this.air ?? G.hip * HIP_Y) + b.y - hv * .42, pel = this.pelvis; pel.position.set(this.pelvis0.x + this.sh.x, hip, this.pelvis0.z + G.pz + this.sh.z - (G.pp + G.bp) * .06 * (1 - G.low));
    pel.quaternion.setFromEuler(e1.set(G.pp + b.p * .4, y + C.yawP * hk, G.roll * .42 + b.r * .5 + this.sh.x * .35 + hv * .3 + C.sagR * .5 * hk, 'YXZ')); this.place(B.pelvis);
    // Shoulders wind up against the hips, late
    this.wind = lerp(this.wind || 0, hk ? 0 : clamp((r.sw < 1 ? -.24 : 0) + (l.sw < 1 ? .2 : 0), -.3, .3) * clamp(this.v, 0, 1.2) + G.yaw * .6, damp(6, dt)); if (still) this.wind *= .9;
    // On its feet the shoulders turn about the spine; lying along a ceiling the same twist would only roll it, so there the spine bends sideways instead
    const tw = this.wind * .45 + this.lag * .35, bend = (C.yawC - C.yawP) * hk, bx = G.bp + b.p * .3 + hv * .3, bz = G.roll * .22 + b.r * .3 + hv * .35; this.loin.quaternion.setFromEuler(e1.set(bx * .45, tw * .4, bz * .45 + bend * .3)); this.place(B.loin); this.belly.quaternion.setFromEuler(e1.set(bx * .55, tw * .6, bz * .55 + bend * .3)); this.place(B.belly);
    this.chest.quaternion.setFromEuler(e1.set(G.cp + b.p * .3 + hv * .45, this.wind * .55 + this.lag * .4 + C.sagR * .5 * hk, G.roll * .5 - this.sh.x * .3 + b.r * .2 + hv * .4 + bend * .4)); this.place(B.chest);
    for (const n of ['bigBl', 'topBl', 'mass', 'horns', 'flab', 'gut']) this.place(B[n]);

    // ── Head: kept level by something that is not the neck, and interested in its own things
    if (this.fixedHead) { const n = this.fixedNeck; if (n) this.neck.quaternion.setFromEuler(e1.set(n[0], n[1], n[2])); else this.neck.quaternion.identity(); this.place(B.neck); this.nape.quaternion.copy(this.neck.quaternion); this.place(B.nape); this.headBone.quaternion.setFromEuler(e1.set(...this.fixedHead)); this.place(B.head); this.hq.copy(this.headBone.Q); }
    else {
      const K = this.look; if ((K.t -= dt) <= 0 && !still) { const bored = Math.random() < (this.heat > .5 ? .12 : .5) * clamp(G.life + .2, 0, 1); K.t = bored ? rnd(.5, 2.8) : rnd(.8, 4); K.wy = bored ? rnd(-.95, .95) : rnd(-.08, .08); K.wp = bored ? rnd(-.35, .45) : 0; K.k = Math.random() < .35 ? 22 : rnd(2.2, 7); K.tilt = Math.random() < .3 ? rnd(-.5, .5) : rnd(-.12, .12); }
      const sn = this.snapYaw !== null && this.snapYaw !== undefined, yaw = sn ? this.snapYaw : clamp(this.headYaw * (1 - Math.min(.8, Math.abs(K.wy))) + K.wy, -1.45, 1.45), pit = clamp(this.lookPitch + K.wp + G.head + G.headPitch, -1.15, 1.15), kk = damp(sn ? 24 : K.k || 5, dt); K.yaw += (yaw - K.yaw) * kk; K.pitch += (pit - K.pitch) * kk; K.roll += ((this.headRoll || 0) * .55 + (K.tilt || 0) + G.headRoll - K.roll) * damp(15, dt);
      // Aim in the room, not in the body: on a wall or ceiling its face still finds you
      v1.set(Math.sin(K.yaw) * Math.cos(K.pitch), -Math.sin(K.pitch), Math.cos(K.yaw) * Math.cos(K.pitch)); q2.setFromAxisAngle(v2.set(0, 0, 1), -this.theta); v1.applyQuaternion(q2);
      const fw = v2.set(0, 0, 1).applyQuaternion(this.chest.Q), an = fw.angleTo(v1), lim = sn ? 2.8 : 1.62 + this.hangK * .5; if (an > lim) { v3.crossVectors(fw, v1).normalize(); v1.copy(fw).applyAxisAngle(v3, lim); }
      v3.copy(UP); if (Math.abs(this.theta) > .01) v3.lerp(v4.copy(this.down).negate(), .3); if (Math.abs(v3.dot(v1)) > .97) v3.set(0, 1, .3).applyQuaternion(this.chest.Q);
      v4.crossVectors(v3, v1).normalize(); v5.crossVectors(v1, v4); q1.setFromRotationMatrix(m1.makeBasis(v4, v5, v1)); q1.multiply(q2.setFromAxisAngle(v6.set(0, 0, 1), K.roll)); this.hq.slerp(q1, this.fresh ? 1 : damp(sn ? 26 : 11, dt));
      // A long neck: let down first, if it is hanging, and only then brought round
      q2.setFromAxisAngle(v6.set(1, 0, 0), G.droop || 0); q3.copy(this.chest.Q).multiply(q2).slerp(this.hq, .24); this.orient(B.neck, q3); q3.slerp(this.hq, .5); this.orient(B.nape, q3); this.orient(B.head, this.hq);
    }
    this.jawX = (this.jawX || 0) + (clamp(G.jaw, -.3, this.fixedHead ? 1.42 : 1.25) - (this.jawX || 0)) * damp(this.fixedHead ? 60 : 13, dt); this.jaw.rotation.set(Math.max(this.jawX, -.02) + JAW_SHUT, this.jawOff ? this.jawOff[0] : 0, Math.sin(this.t * 1.7) * .02 + (this.jawOff ? this.jawOff[1] : 0)); this.place(B.jaw);
  }

  /* ═════════════ STEPS ═════════════ */
  /** Where a carrying limb would like to be, relative to the body. */
  home(l, G) {
    const lo = G.low, w = G.wide, P = l.home || (l.home = new Vec());
    if (l.id === 'legR') P.set(-.185 * w - .05 * lo, 0, lerp(.09, -.16, lo)); else if (l.id === 'legL') P.set(.17 * w + .05 * lo, 0, lerp(-.1, -.36, lo)); else if (l.id === 'big') P.set(lerp(-.42, -.56, lo), 0, lerp(.3, .62, lo)); else if (l.id === 'top') P.set(lerp(.38, .47, lo), 0, lerp(.42, .7, lo)); else if (l.id === 'mid') P.set(.36, 0, .14); else P.set(-.3, 0, .12);
    P.z += G.pz * .5 * (1 - lo); P.applyAxisAngle(UP, -this.lag * .8); this.within(l, P, .84); l.hx = P.x; l.hz = P.z; return P;
  }
  /** Never further out than it can put weight on. */
  within(l, H, k, more = 0) { const S = l.base(v2), R = l.reached(this.flat || 0) * k, y = S.y - (l.arm ? 0 : ANKLE), r = Math.sqrt(Math.max(.02, R * R - y * y)) + more, x = H.x - S.x, z = H.z - S.z, d = Math.hypot(x, z); if (d > r) { H.x = S.x + x * r / d; H.z = S.z + z * r / d; } }
  /** Find something solid for it: the nearest surface along the line from the hips to where it wants to be. World space. */
  land(l, want, out, n) {
    this.toWorld(out.copy(want)); n.set(0, 1, 0).transformDirection(this.root.matrixWorld);
    const g = this.root.parent, w = this.world; if (!g) return;
    if (this.hangK >= 1) { // the plating itself. Short of a wall, and never where the ceiling gets away from it
      if (w) for (let i = 0; i < 8 && (w.blocked(out.x, out.z) || w.ceilAt && Math.abs(w.ceilAt(out.x, out.z) - g.position.y - this.H) > .06); i++) { out.x += (g.position.x - out.x) * .2; out.z += (g.position.z - out.z) * .2; }
      out.y = g.position.y + this.H; n.set(0, -1, 0); return;
    }
    if (this.climbA > .02) { // between surfaces: cast from the middle of it
      const O = this.toWorld(v5.copy(this.pelvis.P)), d = v6.copy(out).sub(O); let t = 1.45, hit = 0; const Y = g.position.y; if (d.y < -1e-3 && (Y - O.y) / d.y < t) { t = (Y - O.y) / d.y; hit = 1; } if (d.y > 1e-3 && (Y + this.H - O.y) / d.y < t) { t = (Y + this.H - O.y) / d.y; hit = 2; }
      if (w) for (let u = .1; u < t; u += .08) if (w.blocked(O.x + d.x * u, O.z + d.z * u, true)) { t = u; hit = 3; break; }
      if (hit) { out.copy(O).addScaledVector(d, t); if (hit === 1) n.set(0, 1, 0); else if (hit === 2) n.set(0, -1, 0); else this.wallNormal(w, O, d, t, n, out); }
      return;
    }
    if (w) for (let i = 0; i < 8 && (w.blocked(out.x, out.z) || w.cut?.(g.position.x, g.position.z, out.x, out.z)); i++) { out.x += (g.position.x - out.x) * .22; out.z += (g.position.z - out.z) * .22; }
    if (w?.treadAt) { out.y = w.treadAt(out.x, out.z); if (this.climbA <= 0) n.set(0, 1, 0); }
  }
  wallNormal(w, O, d, t, n, out) { const x = O.x + d.x * (t - .09), z = O.z + d.z * (t - .09); if (w.blocked(O.x + d.x * t, z, true)) n.set(-Math.sign(d.x), 0, 0); else n.set(0, 0, -Math.sign(d.z)); out.set(O.x + d.x * (t - .03), clamp(out.y, this.root.parent.position.y + .1, this.root.parent.position.y + this.H - .1), O.z + d.z * (t - .03)); }
  /** Put every carrying limb straight where it belongs, unseen. */
  step0() { for (const l of this.all) { l.on = false; l.sw = 1; l.vel.set(0, 0, 0); } }

  support(dt, G, s) {
    if (this.hangK > 0) return this.over.support(dt, G, s);
    if (this.air !== null) { for (const l of this.G) this.freeLeg(l, dt, v3.copy(l.base(v2)).add(v1.set(l.side * .2, -.52 - .3 * clamp(-this.airV / 5, 0, 1), .16 * l.side))); return; }
    this.flat = G.flat; const v = this.v, L = this.limb, low = G.low > .5, fast = clamp(v / 4, 0, 1), stepLen = clamp(.24 + .2 * v, .24, low ? .8 : 1);
    L.legR.want = L.legL.want = true; L.big.want = G.crutch > .5; L.top.want = low; for (const c of [L.mid, L.low]) if (c.slack > 0) c.slack -= dt; const spare = c => low && !(c.slack > 0) && c.base(v1).y < c.reached(G.flat) * (c.on ? .97 : .9); L.mid.want = spare(L.mid); L.low.want = spare(L.low); if (this.holding) for (const id in this.holding) L[id].want = false; if (this.slam) { this.slam = false; for (const c of [L.legR, L.legL, L.big, L.top]) { this.home(c, G); this.land(c, v1.copy(c.home), c.W, c.N); c.F.set(c.side * .3, 0, 1).transformDirection(this.root.matrixWorld); c.on = true; c.sw = 1; c.hold = 0; c.arriving = true; c.arrive = .55; c.want = true; this.plant(c, s, 1); } this.bob.v = clamp(this.bob.v, -3.6, 0); }
    const vd = v > .05 ? vGo.copy(this.rv).divideScalar(v) : vGo.set(0, 0, 0); if (Math.abs(this.theta) > .01) vd.z = Math.sign(vd.z || 1) * Math.hypot(vd.x, vd.z), vd.x = 0;
    let air = 0; for (const l of this.all) { if (l.want) this.home(l, G); if (l.on && l.sw < 1) air++; }
    const cand = [], WAIT = { legR: 1.12, legL: .8, big: low ? 1.3 : 1.7, top: .95, mid: .6, low: .62 };
    for (const l of this.all) {
      if (!l.want) { if (l.on) this.letGo(l, s); continue; }
      const thr = WAIT[l.id] * l.odd, H = vAt.copy(l.home).add(l.jit);
      if (this.fresh) { v1.copy(H); this.land(l, v1, l.W, l.N); l.on = true; l.sw = 1; l.hold = 0; l.F.set(0, 0, 1).transformDirection(this.root.matrixWorld); this.target(l, G, l.cur); continue; }
      if (!l.on) { l.on = true; l.sw = 1; l.W.copy(this.toWorld(v1.copy(l.cur))); l.N.set(0, 1, 0).transformDirection(this.root.matrixWorld); this.begin(l, G, stepLen, fast, thr); l.arriving = true; continue; }
      l.hold += dt; if (l.sw < 1) continue;
      const c = this.toBody(v1.copy(l.W)), ex = c.x - H.x, ez = c.z - H.z, back = -(ex * vd.x + ez * vd.z), side = Math.sqrt(Math.max(0, ex * ex + ez * ez - back * back)), S = l.base(v2), far = l.arm ? c.distanceTo(S) / l.reached(G.flat) * .95 : Math.hypot(c.x - S.x, c.y + ANKLE - S.y, c.z - S.z) / l.reach * .985;
      const taut = l.arm ? l.goal.distanceTo(S) / l.reach : 0; if (taut > 1.03 && l !== L.big && l !== L.top) { this.letGo(l, s); l.slack = rnd(.12, .4); continue; }                                       // the little ones cannot stretch. They come away and try again
      l.need = Math.max(back / (stepLen * .5 * thr), side / (.17 * thr), Math.hypot(ex, ez) / ((stepLen * .5 + .1) * thr), far > .97 ? 1.2 + (far - .97) * (l.arm && low ? 34 : 14) : 0, taut > .99 ? 1.3 + (taut - .99) * 12 : 0, Math.abs(c.y) > (this.tiltP || this.tiltR ? .34 : .22) ? 1.6 : 0);
      l.back = back; if (l.need > 1 || v < .2 && l.hold > 2.5 && !s.still && Math.random() < dt * .16 * G.life) cand.push(l);
    }
    // Whoever has waited longest goes first, whatever its habits: otherwise the short leg never lets the long one have a turn
    for (const c of cand) c.due = c.need + c.hold * (1 + v * 1.6); cand.sort((a, b) => b.due - a.due); const most = low ? (v > 3 ? 3 : 2) : 1, [r, l] = this.G;
    for (const c of cand) { const other = c === r ? l : c === l ? r : null, hung = c.need > 2.1; if (!hung && air >= most + (c.arm && !low ? 1 : 0)) continue; if (other && other.sw < (v > 2.4 ? .5 : v > 1.5 ? .8 : 1) && c.need < 2.6) continue; if (other && other.sw >= 1 && this.lastLeg === c && other.need > .62 && v > .3 && !cand.includes(other)) { this.lastLeg = null; continue; } const thr = WAIT[c.id] * c.odd; if (other) this.lastLeg = c; this.lift(c, s); this.begin(c, G, stepLen, fast, thr); air++; }

    for (const c of this.all) {
      if (!c.on) continue;
      if (c.sw < 1) {
        c.sw = Math.min(1, c.sw + dt / c.dur); const left = (1 - c.sw) * c.dur, H = vAt.copy(c.home).add(c.jit).addScaledVector(vd, Math.min(stepLen * .5 * (c.thr || 1), v * .34, c.arm ? .6 : .44) + v * left);
        this.within(c, H, .925, v * left);
        this.land(c, H, c.to, c.toN);
        // Quick off the ground, slow through the air, quick down: nothing with ordinary muscles does this
        const u = c.sw, crept = this.state === 'stalk' || this.state === 'investigate' ? .5 + 4 * (u - .5) ** 3 : u, h = lerp(ease(u), crept, .55), arc = Math.sin(Math.PI * Math.pow(u, c.arm ? .72 : .85));
        c.W.lerpVectors(c.from, c.to, h); c.N.lerpVectors(c.fromN, c.toN, h).normalize(); c.W.addScaledVector(c.N, arc * c.high * SIZE); c.F.set(c.side * (c.arm ? .3 : .22), 0, 1).transformDirection(this.root.matrixWorld); c.F.addScaledVector(c.N, -c.F.dot(c.N)).normalize();
        if (c.sw >= 1) { c.W.copy(c.to); c.N.copy(c.toN); c.hold = 0; c.odd = rnd(.78, 1.24); this.plant(c, s, fast); }
      }
      this.target(c, G, c.goal); if (c.arriving) { c.arrive = Math.min(1, (c.arrive || 0) + dt * 5); c.cur.lerp(c.goal, c.arrive); if (c.arrive >= 1) c.arriving = false; } else { c.arrive = 0; c.cur.copy(c.goal); }
      if (!c.arm) { // legs
        c.hint = c.hintV || (c.hintV = new Vec()); c.hint.set(c.side * lerp(.32, 1, G.low), lerp(0, .75, G.low), lerp(1, .05, G.low)); c.hintW = .75; c.solve(c.cur); this.footing(c, dt);
      }
    }
  }
  letGo(l, s) { this.lift(l, s); l.on = false; l.vel.set(0, 0, 0); }
  /** A leg with nothing under it: it hangs from the hip, folds as far as it likes, and the foot goes slack. */
  freeLeg(l, dt, goal) {
    const h = Math.min(dt, .033); if (this.fresh) l.cur.copy(goal); const a = v4.copy(goal).sub(l.cur).multiplyScalar(60).addScaledVector(l.vel, -11); l.vel.addScaledVector(a, h); l.cur.addScaledVector(l.vel, h); l.hint = l.hintV || (l.hintV = new Vec()); l.hint.set(l.side * .4, .1, 1); l.hintW = .7; l.roof = null; l.solve(l.cur);
    const Hk = this.bones[l.b[2]]; l.hq.slerp(q1.copy(Hk.Q).multiply(q2.setFromAxisAngle(v3.set(1, 0, 0), .35)), damp(12, dt)); this.orient(l.tip, l.hq); this.toeing(l, dt, .3, 0);
  }
  begin(l, G, stepLen, fast, thr) {
    l.from.copy(l.W); l.fromN.copy(l.N); l.sw = 0; l.thr = thr; const heavy = { legR: 1.12, legL: .8, big: 1.35, top: 1, mid: .82, low: .76 }[l.id]; l.dur = clamp(lerp(.46, .16, fast) * heavy * rnd(.86, 1.2) / G.tempo, .1, .95);
    l.far = Math.max(0, (l.need || 0) - 1.4); l.dur *= 1 + Math.min(.5, l.far * .12); l.high = (G.lift + Math.abs(this.tiltP || 0) * .16) * { legR: 1.15, legL: .5, big: 1.25, top: 1, mid: .8, low: .8 }[l.id] * rnd(.7, 1.3) * lerp(1, 1.15, fast); l.jit.set(rnd(-.05, .05), 0, rnd(-.06, .06));
  }
  /** The wrist or ankle that puts this limb's palm or sole on what it is holding. Body space. */
  target(l, G, out) {
    const C = this.toBody(out.copy(l.W)), n = v5.copy(l.N).transformDirection(this.inv), F = v6.copy(l.F).transformDirection(this.inv); F.addScaledVector(n, -F.dot(n)).normalize(); l.n = (l.n || new Vec()).copy(n); l.f = (l.f || new Vec()).copy(F);
    if (l.arm) { const fl = (l.sw < 1 ? G.flat * .5 : G.flat) * (l.small ? .25 : 1), D = l.D || (l.D = new Vec()); D.copy(n).multiplyScalar(-(1 - fl * .93)).addScaledVector(F, .22 + fl * .8).normalize(); l.Nm = (l.Nm || new Vec()).copy(n).multiplyScalar(-fl - .05).addScaledVector(F, -(1 - fl)); return out.addScaledVector(D, -l.span * lerp(.92, .8, fl)).addScaledVector(n, (this.hangK ? .058 : .05) * l.s * fl); }
    // A foot left behind comes up on its toes before it goes
    const trail = l.sw < 1 ? Math.sin(Math.min(1, l.sw * 1.15) * 3.14) * .55 : 0, S = l.base(v4), hang = this.hangK > .5, stretch = clamp((S.distanceTo(C) - l.reach * .97) / (l.reach * .16), 0, 1), rear = hang ? 0 : clamp(((S.x - C.x) * F.x + (S.z - C.z) * F.z - .1) * 1.7, 0, .72), peel = hang ? trail * .6 : Math.max(trail, stretch * .95, rear); l.peel += (peel - l.peel) * (this.fresh ? 1 : .35);
    return out.addScaledVector(n, Math.cos(l.peel) * ANKLE + Math.sin(l.peel) * BALL).addScaledVector(F, BALL * .5 - Math.cos(l.peel) * BALL + Math.sin(l.peel) * ANKLE);
  }
  /** Sole to whatever it is standing on or hanging from; toes to suit. */
  footing(l, dt) {
    frame(q1, l.f, l.n).multiply(l.f0); q1.premultiply(q2.setFromAxisAngle(v2.crossVectors(l.n, l.f).normalize(), l.peel)); if (this.fresh) l.hq.copy(q1); l.hq.slerp(q1, l.sw < 1 ? lerp(.4, 1, l.sw * l.sw) : .85); this.orient(l.tip, l.hq); this.toeing(l, dt, l.sw < .55 ? .3 : l.sw < 1 ? -.16 : 0, l.peel);      // curled off the ground, spread before they touch it
  }
  /** Five toes with nothing much to say to each other. They fan when it lands, close when it holds, and shift when it is bored. */
  toeing(l, dt, curl, peel) {
    const still = this.quiet, wide = l.sw >= 1 && l.hold < .25 ? .16 : .04; for (const q of l.toes) { if ((q.t -= dt) <= 0) { const tick = Math.random() < .3; q.t = tick ? rnd(.1, .35) : rnd(.9, 5); q.want = tick ? rnd(-.22, .1) : rnd(-.05, .05); q.k = tick ? rnd(12, 24) : rnd(2, 6); }
      const c = curl + (still ? 0 : q.want * (peel > .1 ? .2 : 1)); q.c += (c - q.c) * damp(q.k + 6, dt); q.T.quaternion.setFromAxisAngle(q.ax, q.c * .8 - peel).premultiply(q2.setFromAxisAngle(UP, q.fan * wide)); q.U.quaternion.setFromAxisAngle(q.ax, Math.max(-.12, q.c * 1.2)); }
  }
  /** Down it comes. */
  plant(l, s, fast) {
    const w = { legR: 1.15, legL: .7, big: 1, top: .5, mid: .3, low: .25 }[l.id] * (this.hangK ? -.55 : 1), k = lerp(.35, 1, fast); this.bob.v -= .62 * w * k; this.bob.rv += (l.side < 0 ? 1 : -1) * .9 * w * k; this.bob.pv += (l.arm ? -.5 : .8) * w * k;
    this.onTouch?.(l, this.hangK > .5 ? 'ceil' : Math.abs(l.N.y) < .5 ? 'wall' : 'floor', k); if (this.quiet || !this.residue || s.near > 26) return;
    const big = l.id === 'big' ? 1.5 : 1, sz = l.arm ? l.s * .21 * SIZE : .3 * SIZE; this.residue.lay(l.W, l.N, l.F, (l.arm ? sz * 1.05 : sz * .62) * rnd(.92, 1.1), sz * 1.08, l.arm ? HAND : FOOT, rnd(11, 19) * big); if (l.arm && G2()) this.residue.lay(v1.copy(l.W).addScaledVector(l.F, -.08 * l.s), l.N, l.F, .12 * l.s, .1 * l.s, BLOT, rnd(9, 16));
  }
  /** Up it goes, and what was under it comes too, for as long as it can. */
  lift(l, s) {
    this.onLift?.(l, this.hangK > .5 ? 'ceil' : Math.abs(l.N.y) < .5 ? 'wall' : 'floor');
    if (this.quiet || !this.strands || s.near > 20 || l.hold < .08 || this.fresh) return; const n = l.id === 'big' ? 3 : Math.random() < .75 ? 2 : 1, bone = this.bones[l.tip];
    for (let i = 0; i < n; i++) { if (l.arm) v1.copy(l.D0).multiplyScalar(l.span * rnd(.55, 1)).addScaledVector(l.N0, .02).add(v3.set(rnd(-.03, .03), 0, rnd(-.03, .03))); else v1.set(rnd(-.035, .035), -ANKLE, rnd(-.03, .18)); v2.copy(l.W).add(v3.set(rnd(-.06, .06), 0, rnd(-.06, .06)).addScaledVector(l.N, -v3.dot(l.N))); this.strands.stick(bone, v1, v2, rnd(.004, .0095) * (l.id === 'big' ? 1.35 : 1), rnd(.28, .75) * SIZE); }
  }

  /* ═════════════ ARMS THAT ARE NOT CARRYING ANYTHING ═════════════ */
  reachOut(dt, G, s) {
    const hk = this.hangK, L = this.limb, K = this.reachK, still = s.still, calm = 1 - clamp(this.heat + G.life * .3, 0, 1);
    for (const l of this.A) {
      this.blade(l); const par = this.bones[l.par], i = this.A.indexOf(l); let D = null, N = null;
      if (l.on) { l.hint = l.hintV || (l.hintV = new Vec()); if (hk > .5) { this.over.elbow(l, l.hint); l.hintW = .85; } else { l.hint.set(l.side * .8, lerp(.35, 1.1, G.low), lerp(-.55, -.1, G.low)); l.hintW = .7; } l.solve(l.cur); D = l.D; N = l.Nm; l.grip = hk ? -.16 : lerp(-.12, -.34, G.flat); l.splay = .5; }
      else {
        const rest = v1.copy(l.rest).applyQuaternion(par.Q).add(par.P), g = l.g, S = l.base(v2);
        // Limbs dangle: the more the body leans, the more they answer to gravity instead of to it
        v3.copy(S).addScaledVector(this.down, l.reach * .9); const hang = clamp((G.pp + G.bp + G.cp - .2) * .95, 0, .8) * (l.id === 'low' ? .5 : l.id === 'big' ? 1 : .6) + hk * .8; rest.lerp(v3, Math.min(.9, hang)); if (l.id === 'big' && !hk) rest.x -= .06; if (hk) { const n = l.id === 'mid' ? .47 : .61; rest.x += l.side * (.13 + .05 * Math.sin(this.t * n)) * hk; rest.z += (.09 * Math.sin(this.t * n * 1.31 + l.L1 * 30) - this.rv.z * .05) * hk; rest.y += .12 * hk; } if (this.air !== null) rest.add(v3.set(l.side * .3, .42, .1));
        if (!still && (g.t -= dt) <= 0) this.whim(l, g, s, G, calm);
        const goal = l.goal.copy(rest).add(v3.copy(g.at).applyQuaternion(par.Q)); let stiff = l.stiff * g.k; l.hintW = 0; l.pole.copy(l.pole0);
        // Feeling its way, and wanting you
        if (G.feel > .05 && l.id === 'top' && !hk) { goal.lerp(v3.set(.3 + .22 * Math.sin(this.t * .9), .55 + .16 * Math.sin(this.t * 1.3), .95 + .1 * Math.sin(this.t * .7)), G.feel * .75); l.grip = -.2; }
        if (K > .02 && !hk) { const lead = { big: this.close, top: 1, mid: .8, low: .7 }[l.id], y = this.headBone.P.y; v3.set({ big: -.26, top: .3, mid: .17, low: -.15 }[l.id] + Math.sin(this.t * (5 + i) + i) * .07, y - { big: .3, top: .12, mid: .5, low: .56 }[l.id] + Math.sin(this.t * (6.3 - i) + i * 2) * .08, this.chest.P.z + { big: .78, top: .92, mid: .6, low: .56 }[l.id] * (.7 + .3 * K) + Math.sin(this.t * 7.1 + i * 1.7) * .1); goal.lerp(v3, clamp(K * lead, 0, 1) * .85); stiff *= 2.4; }
        if (l.force) { goal.lerp(l.force.at, l.force.w); stiff = lerp(stiff, l.force.stiff || 60, l.force.w); }
        // A heavy thing on a slack spring, and it feels the body stop
        const h = Math.min(dt, .033); if (this.fresh) { l.cur.copy(goal); l.vel.set(0, 0, 0); } if (s.agony) goal.add(v3.set(rnd(-.12, .12), rnd(-.1, .1), rnd(-.12, .12)));
        const a = v4.copy(goal).sub(l.cur).multiplyScalar(stiff).addScaledVector(l.vel, -2 * Math.sqrt(stiff) * .74); a.y -= this.bob.v * 5; l.vel.addScaledVector(a, h); const top = l.force?.stiff ? 13 : 7; if (l.vel.length() > top) l.vel.setLength(top); l.cur.addScaledVector(l.vel, h);
        // Never through its own trunk, never through the floor
        const cx = l.cur.x - this.belly.P.x, cz = l.cur.z - lerp(this.belly.P.z, this.pelvis.P.z, .5), rr = Math.hypot(cx, cz), min = l.id === 'big' ? .3 : l.id === 'top' ? .27 : .17; if (!hk && l.cur.y < this.chest.P.y + .1 && rr < min && !l.force) { l.cur.x += cx / (rr || 1) * (min - rr); l.cur.z += cz / (rr || 1) * (min - rr); } l.cur.y = hk ? Math.min(l.cur.y, -.12) : Math.max(l.cur.y, l.id === 'big' ? .3 : l.id === 'top' ? .26 : .12);
        if (l.D) this.keepOut(l.cur, l.D, l.span, .05);
        if (l.force?.pole) { l.hint = l.force.pole; l.hintW = l.force.w * .8; } l.solve(l.cur); l.cur.lerp(l.end, .5);
        D = l.D || (l.D = new Vec()); N = l.Nm || (l.Nm = new Vec()); const El = this.bones[l.b[1]]; v3.copy(l.D0).applyQuaternion(El.Q); D.copy(l.end).sub(El.P).normalize().lerp(v3, .35).lerp(this.down, clamp(.62 + l.droop * .2, 0, .85) * (1 - K * .8) * (l.force ? 1 - l.force.w : 1)).addScaledVector(l.vel, -.05).normalize(); N.copy(l.N0).applyQuaternion(El.Q); if (K > .02) { D.lerp(v3.set(-l.side * .15, -.1, 1), K * .5).normalize(); N.lerp(v3.set(-l.side * .35, -1, 0), K * .6); }
        if (l.force?.D) { D.lerp(l.force.D, l.force.w).normalize(); if (l.force.N) N.lerp(l.force.N, l.force.w); }
      }
      // Wrist: loose, and never further round than a wrist goes
      const El = this.bones[l.b[1]]; frame(q1, D, N).multiply(l.h0);
      { // Turning the hand over is done with the forearm, not the wrist: half of the twist goes into it, and comes on slowly
        q2.copy(El.Q).invert().multiply(q1); let tw = 2 * Math.atan2(q2.x * l.ax2.x + q2.y * l.ax2.y + q2.z * l.ax2.z, q2.w); tw = Math.atan2(Math.sin(tw - l.tw), Math.cos(tw - l.tw)) + l.tw; tw = clamp(tw, -2.9, 2.9); l.tw += (tw - l.tw) * (this.fresh ? 1 : damp(l.on ? 14 : 7, dt)); this.orient(l.b[1], q3.copy(El.Q).multiply(q2.setFromAxisAngle(l.ax2, l.tw * .55))); }
      const an = q1.angleTo(El.Q), lim = l.on ? hk ? 2.5 : 1.9 : 1.45; if (an > lim) q1.slerp(El.Q, 1 - lim / an); if (this.fresh) l.hq.copy(q1); else l.hq.slerp(q1, damp(l.on ? 20 : 8.5, dt));
      if (l.on) { const tip = v3.copy(l.D0).applyQuaternion(l.hq).multiplyScalar(l.span).add(l.end).dot(l.n) - v4.copy(l.W).applyMatrix4(this.inv).dot(l.n); if (tip < 0) l.hq.slerp(q1, clamp(-tip * 14, 0, 1)); }
      this.orient(l.b[2], l.hq); this.fingers(dt, l, s, G, still);
    }
  }
  /** The shoulder blade goes some of the way with its arm, or an arm over its head would come out of its neck. */
  blade(l) {
    const b = this.bones[l.par]; if (b !== this.bones[B.bigBl] && b !== this.bones[B.topBl]) return; const C = this.chest, S = v1.copy(this.bones[l.b[0]].position).add(b.position).applyQuaternion(C.Q).add(C.P), d = v2.copy(l.cur).sub(S).applyQuaternion(q1.copy(C.Q).invert()).normalize(), r = v3.copy(l.rest).sub(this.bones[l.b[0]].position).normalize();
    const a = r.angleTo(d), ax = v4.crossVectors(r, d); if (ax.lengthSq() < .02) ax.set(-1, 0, 0); ax.normalize(); q2.setFromAxisAngle(ax, clamp(a - .35, 0, 2.6) * .24); b.quaternion.slerp(q2, this.fresh ? 1 : .35); this.place(l.par); if (l.id === 'big') { this.place(B.mass); this.place(B.horns); }
  }
  /** Each arm has its own mind about what to do next, including nothing. */
  whim(l, g, s, G, calm) {
    const u = Math.random(), hot = this.heat > .4; g.k = rnd(.12, .5) * (hot ? 2.2 : 1); l.droop = rnd(0, 1);
    if (u < .34 + calm * .14) { g.kind = 'still'; g.t = rnd(1.4, 6.5) * (hot ? .3 : 1); return; }                                        // stays exactly where it is
    if (u < .42) { g.kind = 'twitch'; g.k = rnd(2.4, 4.5); g.at.add(v3.set(rnd(-.09, .09), rnd(-.06, .12), rnd(-.09, .09))); g.t = rnd(.12, .5); return; }
    if (u < .56 && l.id !== 'big' && !hot) { // feels along its own body
      g.kind = 'touch'; const t = { top: [[-.08, 1.99, .2], [-.18, 1.94, .2], [.02, 1.78, .24]], mid: [[.1, 1.48, .2], [.17, 1.36, .16], [.09, 1.6, .2]], low: [[-.1, 1.62, .17], [-.12, 1.47, .15], [-.05, 1.55, .18]] }[l.id][Math.random() * 3 | 0], j = JOINTS[l.par]; g.at.set(t[0] - j[2], t[1] - j[3], t[2] - j[4]).sub(l.rest).multiplyScalar(.88); g.k = rnd(.12, .3); g.t = rnd(2.2, 5.5); return; }
    g.kind = 'drift'; const r = { big: .16, top: .26, mid: .24, low: .17 }[l.id] * (.45 + G.life); g.at.set(rnd(-.5, 1) * r * l.side, rnd(-.9, .8) * r, rnd(-.5, 1.1) * r); g.t = rnd(.7, 3.8) * (hot ? .35 : 1);
  }
  fingers(dt, l, s, G, still) {
    const K = l.on ? 0 : this.reachK; for (let i = 0; i < 5; i++) {
      const f = l.fg[i]; if (!still && (f.t -= dt) <= 0) { const tick = Math.random() < .28 + this.heat * .3; f.t = tick ? rnd(.06, .3) : rnd(.35, 3.4) * (1.3 - Math.min(1, G.life)); f.want = tick ? rnd(-.35, .75) : rnd(-.18, .42); f.k = tick ? rnd(14, 30) : rnd(1.6, 6); }
      const loose = l.on ? .22 : 1 - K * .5, base = l.force?.grip?.[i] ?? (l.force ? lerp(l.grip, l.force.curl ?? .1, l.force.w) : l.grip), c = f.want * loose * (l.force ? 1 - l.force.w * .75 : 1) + base + K * (s.near < 2.2 ? .55 : -.25 + .22 * Math.sin(this.t * 9 + i * 1.3 + l.L1 * 40)) * (l.on ? 0 : 1); f.c += (c - f.c) * damp(f.k + K * 12, dt);
      f.F.quaternion.setFromAxisAngle(f.ax, f.c * (l.on ? .9 : .62) - (l.on && !i ? .3 : 0)); if (i) f.F.quaternion.multiply(q1.setFromAxisAngle(v1.copy(f.sp).normalize(), f.sp.length() * (l.splay + .35 * Math.max(0, -f.c)))); f.G.quaternion.setFromAxisAngle(f.ax, l.on ? f.c * .55 - f.bend * lerp(.35, .72, G.flat) : f.c * 1.15 - f.bend * .18);      // sculpted half closed. To hold on it opens, but never all the way: it is the claws that grip
    }
    l.grip *= 1 - damp(3, dt); l.splay *= 1 - damp(3, dt);
  }

  /* ═════════════ IDLE BUSINESS ═════════════ */
  /** Returns something that bends the posture, or nothing. `s.act` can insist on a particular one. */
  business(dt, s, v) {
    const f = this.form, idle = (this.state === 'idle' || this.state === 'settle' && this.stateT > 1.4) && v < .12 && !s.agony && !s.still && f.melt < .1 && f.human < .1, asked = !!ACTS[s.act];
    if (asked && this.act?.n !== s.act) this.act = { n: s.act, t: 0, s: Math.random() < .5 ? 1 : -1 };
    const A = this.act; if (!A) { if (idle && (this.actT -= dt) <= 0) { let n; do n = ACT_NAMES[Math.random() * ACT_NAMES.length | 0]; while (n === this.lastAct); this.act = { n: this.lastAct = n, t: 0, s: Math.random() < .5 ? -1 : 1 }; } return null; }
    const [i, h, o] = ACTS[A.n]; A.t = asked ? Math.min(A.t + dt, i + h * .5) : A.t + dt; if (!asked && !idle && A.t < i + h) A.t = i + h + o * (1 - Math.min(1, A.t / i)); if (!asked && !idle) A.t += dt * 2; const e = A.t < i ? ease(A.t / i) : A.t < i + h ? 1 : 1 - ease(Math.min(1, (A.t - i - h) / o)); if (A.t >= i + h + o) { this.act = null; this.actT = rnd(1.2, 6.5); return null; }
    const L = this.limb, S = A.s, T = this.t, H = this.headBone.P, put = (l, x, y, z, w, D, N, more) => { const F = l.fo || (l.fo = { at: new Vec(), D: new Vec(), N: new Vec() }); F.at.set(x, y, z); F.D.set(...D); F.N.set(...N); F.w = w; F.grip = null; F.curl = .1; F.pole = null; Object.assign(F, more); l.force = F; };
    return G => {
      switch (A.n) {
        case 'listen': G.life *= 1 - e; G.headRoll += S * .8 * e; G.neck += e; G.hip -= .02 * e; break;
        case 'sag': G.hip -= .15 * e; G.bp += .3 * e; G.cp += .36 * e; G.roll += .1 * e; G.headPitch += .55 * e; G.life *= 1 - e * .8; break;
        case 'unfold': G.hip += .035 * e; G.pp -= .1 * e; G.bp -= .14 * e; G.cp -= .3 * e; G.roll -= .1 * e; G.headPitch -= .12 * e; G.jaw += .3 * e; put(L.top, .74, 2.05 + .04 * Math.sin(T), .2, e * .85, [.5, .7, .3], [-.2, .1, 1], { curl: -.3 }); put(L.mid, .34, 1.55, .12, e * .8, [.9, .1, .4], [0, -.2, 1], { curl: -.3 }); put(L.low, -.24, 1.6, .1, e * .8, [-.8, .1, .5], [0, 0, 1], { curl: -.2 }); break;
        case 'weep': { G.hip -= .08 * e; G.bp += .16 * e; G.cp += .26 * e; G.headPitch += .5 * e; G.life *= .6; const j = Math.sin(T * 6.4) * Math.max(0, Math.sin(T * .9)) * .02 * e; G.cp += j; const y = H.y + .08, z = H.z; put(L.big, H.x - .16, y - .2, z + .2, e, [.35, .85, .1], [.45, .1, -1], { curl: .2, pole: v0p.set(-1, -.7, .2) }); put(L.top, H.x + .15, y - .12, z + .19, e, [-.3, .9, .1], [-.4, .1, -1], { curl: .25, pole: v0q.set(1, -.5, .2) }); put(L.mid, .12, 1.62, .2, e, [-.2, .9, .2], [-.1, .1, -1], { curl: .3 }); break; }
        case 'offer': G.pp += .06 * e; G.cp += .12 * e; G.life *= .6; put(L.top, .16, 1.52 + .02 * Math.sin(T * 1.1), .58, e, [-.1, -.12, 1], [0, 1, .1], { curl: -.05 }); put(L.mid, .24, 1.45, .26, e * .55, [0, -.1, 1], [-.3, 1, 0], { curl: .3 }); break;
        case 'gape': G.cp -= .24 * e; G.bp -= .06 * e; G.headPitch -= .5 * e; G.jaw += .75 * e; G.maw = (.75 + .2 * Math.sin(T * 3)) * e; put(L.top, .6, 1.78, .28, e * .7, [.4, -.4, .7], [-.5, 0, 1], { curl: -.35 }); break;
        case 'count': { G.life *= .5; G.headRoll += .22 * S * e; G.headPitch += .3 * e; const n = Math.floor(T * 1.4) % 6; put(L.top, H.x + .17, H.y - .12, H.z + .4, e, [-.1, 1, .1], [-.2, .1, -1], { grip: [0, 1, 2, 3, 4].map(q => q < n ? .95 : -.15), pole: v0p.set(1, -.6, 0) }); break; }
        case 'rock': G.sx += Math.sin(T * 1.7) * .1 * e; G.roll += Math.sin(T * 1.7 + .5) * .12 * e; G.pp += Math.sin(T * .85) * .05 * e; G.headRoll -= Math.sin(T * 1.7 + 1) * .25 * e; break;
        case 'brace': G.hip -= .13 * e; G.pp += .16 * e; G.bp += .14 * e; G.cp += .22 * e; G.roll += .18 * e; G.crutch = Math.max(G.crutch, e > .35 ? 1 : 0); G.flat = Math.max(G.flat, .35 * e); G.headPitch -= .05 * e; break;
        case 'pick': { G.headRoll += .18 * e; G.headYaw = -.7; this.headYaw = lerp(this.headYaw, -.75, e); const p = this.bones[B.mass].P, w = Math.max(0, Math.sin(T * 2.3)) * .05; put(L.top, p.x + .1 + w, p.y + .14, p.z + .3 + w, e, [-.8, -.35, -.3], [-.3, .1, -1], { curl: .35 + .3 * Math.sin(T * 5), pole: v0p.set(.6, 1, .3) }); break; }
        case 'squat': G.hip -= .42 * e; G.pp += .22 * e; G.bp += .1 * e; G.wide += .35 * e; G.pz -= .08 * e; G.headPitch -= .1 * e; G.crutch = Math.max(G.crutch, e > .5 ? 1 : 0); G.flat = Math.max(G.flat, .5 * e); break;
        case 'inspect': G.headPitch += .4 * e; this.headYaw = lerp(this.headYaw, -.42, e); G.cp += .1 * e; put(L.big, -.2, 1.5, .44, e, [.35, .3, .7], [.1, .9, -.35], { curl: .05 + .3 * Math.max(0, Math.sin(T * 1.9)), pole: v0p.set(-1, -.5, -.3) }); break;
      }
    };
  }

  /* ═════════════ WEIGHT ═════════════ */
  /** Blisters, belly and horns arrive a little after the rest of it. */
  wobble(dt, still) {
    const h = Math.min(dt, .033);
    for (const j of this.loose) {
      const P = v1.copy(j.b.P); this.toWorld(P); if (j.first || this.fresh || P.distanceToSquared(j.p) > 1) { j.p.copy(P); j.v.set(0, 0, 0); j.first = false; }
      const v = v2.copy(P).sub(j.p).divideScalar(Math.max(dt, .004)), a = v3.copy(v).sub(j.v).divideScalar(Math.max(dt, .004)); j.v.copy(v); j.p.copy(P); if (a.length() > 60) a.setLength(60); const m = a.length(); if (m > 1e-4) a.transformDirection(this.inv).multiplyScalar(m);
      j.vx += (-j.x * j.k - j.vx * j.c - a.z * j.m * 3 - a.y * j.m * 2.2) * h; j.vz += (-j.z * j.k - j.vz * j.c + a.x * j.m * 3) * h; j.x = clamp(j.x + j.vx * h, -.22, .22); j.z = clamp(j.z + j.vz * h, -.2, .2); const pulse = still ? 0 : Math.sin(this.t * 1.1 + j.k) * .012; j.b.rotation.set(j.x + pulse, 0, j.z);
    }
  }
  /** Slime last, once every bone is where it is going to be. */
  finish(dt, show, s) {
    this.fresh = false; this.root.updateMatrixWorld(true); this.wet = lerp(this.wet ?? 0, show, damp(show ? 1.4 : 9, dt));
    const near = s.near ?? 3; if (this.webs) { if (this.quiet || s.lean || near > (this.lite ? 15 : 24)) this.webs.hide(); else this.webs.update(dt, { drips: this.drips, show: this.wet }); }
    if (this.strands) { if (this.quiet || s.lean) this.strands.hide(); else this.strands.update(dt); } this.residue?.update(); this.drips?.update(dt, this.onSplat);
  }

  /* ═════════════ KILLS ═════════════ */
  /**
   * The death scenes choreograph it in plain terms (how far it leans, where the arms are, how wide the mouth is). This is the body doing as it is told.
   * On top of the plain terms, and all of them optional:
   *   neckPitch, neckYaw, neckRoll, neckLong   the neck by itself; long: 0..1, further than it should go
   *   jawSide, jawTwist, jawDrop               the jaw out of its socket: across, round, and down
   *   arms: { big, top, mid, low }             each arm by itself: [pitch, roll, elbow] added to what the scene says
   *   hold: { big, … }                         a hand put somewhere real: { x, y, z } in the world, w 0..1, curl, in: which way its fingers go
   *   hung                                     it is the other way up, by its feet
   *   stiff                                    how hard the arms are driven (60 is loose)
   */
  strike(dt, o) {
    this.holding = null; this.detail(0); this.mesh.visible = true; dt = clamp(dt, .001, .05); this.t += dt; this.quiet = false; this.heat = 1; this.state = 'pursue'; const melt = this.form.melt; this.cloak(0); this.travel(dt, o); this.climbA = 0; this.hangK = 0; this.air = null; this.landed = 0; this.wallD = 0; this.theta = 0; this.surface(dt, { H: this.H }); this.reachK = 0; this.close = 1; this.lag = 0; this.snapYaw = null;
    const G = this.goalP || (this.goalP = {}); Object.assign(G, REST, { hip: .97 + (o.torsoY - 1.15), pp: o.torsoPitch * .3, bp: o.torsoPitch * .32, cp: o.torsoPitch * .38 + rnd(-.01, .01), roll: o.torsoRoll + .06, wide: 1.15, tempo: 1.7, lift: .13, life: .4, yaw: 0, sx: 0, neck: 0, headRoll: 0, headPitch: 0, jaw: o.jawOpen * .8 - .05, maw: 0 }); G.yaw = o.torsoYaw || 0; G.sx = o.shift || 0; G.neck = o.neck || 0;
    for (const a of this.A) { a.force = null; a.on = false; a.want = false; } this.fixedHead = [o.headPitch, o.headYaw, o.headRoll]; this.fixedNeck = [o.neckPitch || 0, o.neckYaw || 0, o.neckRoll || 0];
    this.bent = true; const nl = o.neckLong || 0, jd = o.jawDrop || 0; this.headBone.position.copy(this.head0); this.headBone.position.y += nl * .17; this.headBone.position.z += nl * .05; this.jaw.position.copy(this.jaw0); this.jaw.position.x += (o.jawSide || 0) * .016; this.jaw.position.y -= jd * .05; this.jaw.position.z -= jd * .008; this.jawOff = [(o.jawSide || 0) * .16, (o.jawTwist || 0) * .2];
    this.spine(dt, G, false); this.fixedHead = this.fixedNeck = this.jawOff = null; this.makeRoom(dt); G.crutch = 0;
    if (o.hung) for (const l of this.G) { this.toWorld(l.W.set(l.side * (l.id === 'legR' ? .17 : .14), 0, l.id === 'legR' ? .06 : -.1)); l.N.set(0, 1, 0).transformDirection(this.root.matrixWorld); l.F.set(l.side * .3, 0, 1).transformDirection(this.root.matrixWorld); l.on = l.want = true; l.sw = 1; l.hold = 0; l.arriving = false; }
    this.support(dt, G, { near: 1, still: true });
    // Arms: swing them as told, then close them round whoever is in front instead of through them
    const L = this.limb, C = this.chest, aim = (l, pitch, roll, elbow, dx, dy, dz) => {
      const own = o.arms?.[l.id]; if (own) { pitch += own[0]; roll += own[1] * l.side; elbow += own[2]; }
      const S = l.base(new Vec()), d = (p, len) => v1.set(0, -1, 0).applyAxisAngle(v2.set(1, 0, 0), p).applyAxisAngle(v2.set(0, 0, 1), roll).applyQuaternion(C.Q).multiplyScalar(len).clone(), W = S.clone().add(d(pitch, l.L1)).add(d(pitch + elbow, l.L2)), up = clamp((-pitch - .5) / .9, 0, 1);
      W.x = lerp(W.x, clamp(W.x, l.side < 0 ? -.34 : .06, l.side < 0 ? -.08 : .34), up); W.z = lerp(W.z, Math.min(W.z, .5), up); W.add(v1.set(dx, dy, dz)); W.y = Math.max(W.y, .16); const F = l.fo || (l.fo = { at: new Vec(), D: new Vec(), N: new Vec() });
      F.at.copy(W); F.w = 1; F.D.set(-l.side * .45, -.12 + .3 * up, 1).normalize(); F.N.set(-l.side, -.25, -.25).normalize(); F.curl = o.gripClose * 1.1; F.grip = null; F.pole = (l.kp || (l.kp = new Vec())).set(l.side, -.55, -.15); if (up < .3) { F.D.lerp(this.down, .7).normalize(); } F.stiff = o.stiff || 0;
      // Put exactly there: on your shoulder, over your face, round the back of your head. As far as it can reach, and the wrist stops short by the length of the hand
      const H = o.hold?.[l.id]; if (H && H.w > .01) { this.toBody(v1.set(H.x, H.y, H.z)); v2.copy(H.in ? v3.set(H.in[0], H.in[1], H.in[2]).transformDirection(this.inv) : v3.copy(v1).sub(S)).normalize(); F.D.lerp(v2, H.w).normalize(); v1.addScaledVector(v2, -l.span * (H.palm ?? .62)); F.at.lerp(v1, H.w); if (H.n) F.N.lerp(v3.set(H.n[0], H.n[1], H.n[2]).transformDirection(this.inv), H.w).normalize(); F.curl = lerp(F.curl, H.curl ?? .3, H.w); }
      l.force = F; };
    aim(L.big, o.armPitchL, o.armRollL, o.elbowPitchL, 0, 0, 0); aim(L.top, o.armPitchR, o.armRollR, o.elbowPitchR, 0, 0, 0); aim(L.mid, o.armPitchR * .92 + (o.mid || 0), o.armRollR + .1, o.elbowPitchR * 1.2, .05, -.16, -.04); aim(L.low, o.armPitchL * .85 + (o.low || 0), o.armRollL - .15, o.elbowPitchL * 1.1, -.04, .02, .02);
    this.reachOut(dt, G, { near: 1, still: false, agony: false }); this.wobble(dt, false); this.finish(dt, melt > .2 ? 0 : 1, { near: 1 }); this.U.uMaw.value += (o.maw - this.U.uMaw.value) * damp(9, dt);
  }

  dispose() { this.gone = true; for (const m of [this.mat, this.matFar]) { m.dispose(); m.userData.depth.dispose(); } this.eyeMat.dispose(); }
}
const each2 = s => (s.near ?? 0) > 20 || !s.shown ? .1 : .066;
const vGo = new Vec(), vAt = new Vec(), v0p = new Vec(), v0q = new Vec(), G2 = () => Math.random() < .5;

/* ═════════════════════════════ A PASSENGER ═════════════════════════════ */
// For when it would rather be one. Its own small skeleton: there is nothing wrong with it at all.
const NONE = [0, 0, 0], NOSEA = { x: 0, z: 0 }, wrap = a => Math.atan2(Math.sin(a), Math.cos(a)), pM1 = new THREE.Matrix4(), pM2 = new THREE.Matrix4(), pQ1 = new THREE.Quaternion(), pQ2 = new THREE.Quaternion(), pE1 = new THREE.Euler();
class Passenger {
  constructor(root) {
    const b = this.b = [], add = (n, p, x, y, z) => { const q = new THREE.Bone(); q.w = [x, y, z]; const o = p ? b[PB[p]] : null; q.position.set(x - (o ? o.w[0] : 0), y - (o ? o.w[1] : 0), z - (o ? o.w[2] : 0)); (o || root).add(q); b[PB[n]] = q; return q; };
    add('root', null, 0, 0, 0); add('torso', 'root', 0, 1.05, 0); add('chest', 'torso', 0, 1.42, -.02); add('neck', 'chest', 0, 1.86, .02); add('head', 'neck', 0, 2.0, .05);
    for (const [R, s] of [['L', -1], ['R', 1]]) { add('sh' + R, 'chest', s * .245, 1.8, 0); add('el' + R, 'sh' + R, ...held(s, .3, 1.33), .03); add('hip' + R, 'root', s * .11, .98, 0); add('kn' + R, 'hip' + R, s * .13, .525, .015); add('ft' + R, 'kn' + R, s * .13, .12, -.01); }
    this.mesh = new THREE.SkinnedMesh(unmade(), bodyMaterial()); this.mesh.castShadow = this.mesh.receiveShadow = true; this.mesh.frustumCulled = false; this.mesh.visible = false; root.add(this.mesh); root.updateMatrixWorld(true); this.mesh.bind(new THREE.Skeleton(b)); this.ready = false;
    this.feet = new Feet(); this.habits = new Habits(); this.bal = new Balance(); this.live = 1; this.lag = []; this.t = this.now = this.actT = this.hipT = this.hip = this.w = this.tw = this.pk = this.br = this.eyeT = this.ey = this.ep = this.gy = this.gp = this.ty = this.ny = this.cy = this.cp = this.drop = 0; this.armL = [0, 0, .04, -.1]; this.armR = [0, 0, .04, -.1]; this.dead = 1; this.shY = b[PB.shL].position.y; this.D = [new Vec(), new Vec()];
    this.hips = ['L', 'R'].map(R => b[PB['hip' + R]].position.clone()); this.thigh = ['L', 'R'].map(R => b[PB['kn' + R]].position.toArray()); this.shin = ['L', 'R'].map(R => b[PB['ft' + R]].position.toArray());
    whenSculpted('disguise', g => { this.mesh.geometry = g; this.ready = true; }, () => disguiseGeometry(PB), true);          // first in the queue: if it is ever wanted before it is made, everything has to stop until it is
  }
  /** From one encounter to the next it is somebody else, with other habits. */
  settle() { this.feet.fresh = true; this.habits = new Habits(); this.bal = new Balance(); this.live = 1; this.lag.length = 0; this.dead = Math.random() < .5 ? -1 : 1; this.right = Math.random() < .3 ? -1 : 1; }
  /** raw: the whole frame, however long it was. Everything it does runs on a clock of its own, and that clock can be stopped (act 'hold'). */
  pose(raw, s) {
    const g = this.mesh.parent.parent; if (!g) return; const F = this.feet, S = this.mesh.parent.scale.x, yaw = g.rotation.y, held = s.act === 'hold' || s.snap, sea = s.sea || NOSEA;
    this.live += ((held ? 0 : 1) - this.live) * damp(held ? 18 : 5, raw); if (held && this.live < .02) this.live = 0; const dt = raw * this.live, t = this.t += dt; if (s.act !== this.act) { this.act = s.act; this.actT = 0; } this.actT += raw;
    F.ground = s.world?.treadAt ? (x, z) => s.world.cut(g.position.x, g.position.z, x, z) ? g.position.y : s.world.treadAt(x, z) : () => g.position.y; F.wide = Math.min(.09, Math.hypot(sea.x || 0, sea.z || 0) * .5); F.tick(raw, g.position.x, g.position.z, yaw, this.live); const v = F.v, go = Math.min(1, v / 1.1), c = Math.cos(yaw), n = Math.sin(yaw), fwd = (F.vx * n + F.vz * c);
    // Upright against the roll. When it has been noticed it forgets to
    this.bal.tick(dt, sea.x || 0, sea.z || 0); const lx = this.bal.x * c - this.bal.z * n, lz = this.bal.x * n + this.bal.z * c, slope = Math.hypot(lx, lz);
    // Whose weight is where. Standing, it changes legs every so often, as people do
    if ((this.hipT -= dt) <= 0) { this.hipT = rnd(2.5, 8); this.hip = Math.random() < .2 ? 0 : (this.hip > 0 ? -1 : 1) * rnd(.6, 1); } const w = v > .16 || F.weight ? F.weight * (v > .16 ? .55 : .9) : this.hip; this.w += (w - this.w) * damp(v > .16 ? 9 : 2.6, dt);
    const [A, B2] = F.f, apart = clamp(((A.x - B2.x) * n + (A.z - B2.z) * c) / .6, -1, 1) * Math.min(1, v * 1.6), twist = this.tw += (apart - this.tw) * damp(16, dt);
    const H = this.habits.tick(dt, v > .16), made = POSES[s.act]?.(this.actT), pk = this.pk += ((made ? 1 : 0) - this.pk) * damp(made ? 5 : 3.5, raw * (held ? 0 : 1)); if (made) this.made = made; const P = this.made, hk = H ? H.k * (1 - pk) : 0;
    this.br += dt * (1.45 + v * .55); const breath = Math.sin(this.br) * (H?.breath ? 1 + H.breath * hk : 1), jog = (P?.jog || 0) * pk;
    // Where it is looking, and how much of that is you
    if ((this.eyeT -= dt) <= 0) { this.eyeT = rnd(.5, 3.4); this.ey = Math.random() < .45 ? 0 : rnd(-.3, .3); this.ep = rnd(-.05, .09); } this.gy += (this.ey - this.gy) * damp(9, dt); this.gp += (this.ep - this.gp) * damp(9, dt);
    const snap = s.snap ? clamp(s.lookYaw || 0, -2.85, 2.85) : 0, note = s.snap ? 0 : clamp(s.lookYaw || 0, -2.1, 2.1) * (s.note || 0); this.ty += (snap - this.ty) * damp(s.snap ? 17 : 5, raw); this.ny += (note - this.ny) * damp(s.note ? 11 : 3, raw); const busy = Math.min(1, Math.abs(this.ny) * 2 + Math.abs(this.ty)), h = (H?.head && hk * (1 - busy)) || 0, HD = H?.head || NONE, PH = P?.head || NONE;
    // What you do, a moment later. It is facing the same way as you are
    let cy = 0, cp = 0; const L = this.lag; if (s.act === 'copy' && s.cam) { this.now += raw; L.push([this.now, clamp(wrap(s.cam[0] - yaw), -1.25, 1.25), clamp(s.cam[1], -.7, .7)]); while (L.length > 2 && L[1][0] < this.now - .55) L.shift(); cy = L[0][1]; cp = L[0][2]; } else L.length = 0; this.cy += (cy - this.cy) * damp(10, raw); this.cp += (cp - this.cp) * damp(10, raw);
    const q = k => this.b[PB[k]].rotation, root = this.b[PB.root], side = this.w * .034, body = (H?.body || 0) * hk, bow = (P?.bow || 0) * pk;
    root.rotation.set(lz * .62 + clamp(fwd, -1, 4) * .022, twist * .13, -lx * .62 - this.w * .012); root.position.set(side, 0, 0);
    q('torso').set(.025 + lz * .24 + bow + go * .02, -twist * .1 + body * .4, -lx * .24 + this.w * .045 * (1 - go * .5)); q('chest').set(.03 + breath * .014 + bow * .6 + jog * .05, -twist * .16 + body * .6 + (this.ny + this.cy) * .14, -this.w * .04 * (1 - go * .5) + Math.sin(t * .47) * .012);
    const yw = this.ny * .86 + this.ty + this.cy * .86 + this.gy * (1 - busy) * (s.act === 'copy' ? .2 : 1) + HD[1] * h + PH[1] * pk * (this.right || 1), pt = .04 - breath * .008 + this.gp * (1 - busy) - lz * .4 + HD[0] * h + PH[0] * pk - this.cp * .8 + jog * .06 + Math.abs(this.ny) * .05, rl = lx * .45 + HD[2] * h + PH[2] * pk + (Math.abs(this.ty) > 1 ? .12 * Math.sign(this.ty) : 0) + this.ny * .06;
    q('neck').set(.02 + pt * .4, yw * .4, rl * .35); q('head').set(pt * .6, yw * .6, rl * .65);
    // Arms go against the legs. One of them has not been told
    for (const [R, i] of [['L', -1], ['R', 1]]) {
      const sw = twist * i * (i === this.dead ? .22 : 1), run = clamp((v - 2) / 2, 0, 1), o = this['arm' + R], T = [sw * .52 + lz * .3, 0, .035 + slope * 1.1 + Math.abs(breath) * .004, -.14 - Math.max(0, -sw) * .3 - run * 1.1]; const mix = (a, k) => { if (a) for (let j = 0; j < 4; j++) T[j] += (a[j] - T[j]) * k; };
      if (H) mix(H.s === i ? H.near : H.far, hk); if (P) mix(P.both || ((this.right || 1) === i ? P.near : null), pk); const k = damp(16, dt || (held ? 0 : raw)); for (let j = 0; j < 4; j++) o[j] += (T[j] - o[j]) * k;
      q('sh' + R).set(o[0], o[1] * i, (o[2] - AKIMBO) * i); q('el' + R).x = o[3]; this.b[PB['sh' + R]].position.y = this.shY + breath * .005 + jog * .022;
    }
    // Hips as high as both shoes will let them be, then the legs down to the shoes
    root.updateMatrix(); this.mesh.parent.updateWorldMatrix(true, false); pM1.copy(this.mesh.parent.matrixWorld).invert(); const D = this.D; let need = 0;
    F.f.forEach((f, i) => { const hp = v1.copy(this.hips[i]).applyMatrix4(root.matrix), a = D[i].set(f.x, f.h + f.up, f.z).applyMatrix4(pM1); a.y += .12; const r = (a.x - hp.x) ** 2 + (a.z - hp.z) ** 2, top = a.y + Math.sqrt(Math.max(.2, .856 * .856 - r)); if (f.on || v < .16) need = Math.max(need, hp.y - top); });
    const easy = .012 + slope * .12 + go * .012 + clamp(v - 2, 0, 2.5) * .02; this.drop += (Math.max(need, easy) - this.drop) * damp(need > this.drop ? 40 : 7, raw); this.drop = Math.min(s.world?.stairsAt?.(g.position.x, g.position.z) ? .5 : .3, Math.max(this.drop, need)); root.position.y = -this.drop; root.updateMatrix(); pM2.copy(root.matrix).invert(); pQ1.setFromEuler(root.rotation);
    F.f.forEach((f, i) => {
      const R = i ? 'R' : 'L', a = D[i].applyMatrix4(pM2).sub(this.hips[i]), fy = wrap(f.yaw - yaw), k = v1.set(Math.sin(fy * .7), 0, Math.cos(fy * .7)).applyQuaternion(pQ2.copy(pQ1).invert()), l = leg(this.thigh[i], this.shin[i], [a.x, a.y, a.z], [k.x, k.y, k.z]), Q = l.q;
      const hip = this.b[PB['hip' + R]], kn = this.b[PB['kn' + R]], ft = this.b[PB['ft' + R]]; hip.quaternion.setFromRotationMatrix(pM1.set(Q[0], Q[1], Q[2], 0, Q[3], Q[4], Q[5], 0, Q[6], Q[7], Q[8], 0, 0, 0, 0, 1)); kn.rotation.set(l.bend, 0, 0);
      ft.quaternion.copy(pQ1).multiply(hip.quaternion).multiply(kn.quaternion).invert().multiply(pQ2.setFromEuler(pE1.set(f.pitch, fy, 0, 'YXZ')));
    });
  }
}
