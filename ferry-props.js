// ═══════════════════════════════════════════════════════════════════════════════
// Things to find aboard. Early ones are lost property. Later ones are who lost it.
// Every builder returns a Group whose userData matches what investigation.js animates.
// ═══════════════════════════════════════════════════════════════════════════════
import * as THREE from 'three';
import { lit, SHARED } from './ferry-materials.js';
import { bodyMesh, bodyMaterial } from './bodies.js';

const mats = {};
const M = (color, roughness = .8, extra = {}) => mats[color + '|' + roughness + '|' + (extra.key || '')] ||= lit({ color, roughness, metalness: extra.metal || 0, side: extra.side || THREE.FrontSide }, extra.mirror ? { mirror: extra.mirror, key: 'p' + extra.mirror } : {});
const shared = new Set();
const mesh = (g, m, x = 0, y = 0, z = 0) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; shared.add(m); return o; };
const box = (w, h, d, m, x, y, z) => mesh(new THREE.BoxGeometry(w, h, d), m, x, y, z);
const cyl = (r, h, m, x, y, z, r2 = r, s = 14) => mesh(new THREE.CylinderGeometry(r, r2, h, s), m, x, y, z);
const cap = (r, l, m, x, y, z) => mesh(new THREE.CapsuleGeometry(r, l, 5, 12), m, x, y, z);
export const isSharedPropMaterial = m => shared.has(m);

/** Cloth that was dropped, not folded: a flattened slab with a wandering edge and creases. */
function cloth(w, l, h, mat, seed) {
  const g = new THREE.SphereGeometry(1, 30, 18), p = g.attributes.position, s = seed % 97;
  for (let i = 0; i < p.count; i++) {
    let x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const sq = q => Math.sign(q) * Math.pow(Math.abs(q), .62), a = Math.atan2(z, x);
    const edge = 1 + .09 * Math.sin(a * 5 + s) + .05 * Math.sin(a * 11 + s * 2.1);
    const crease = .5 + .5 * Math.sin(x * 9 + s + Math.sin(z * 5 + s) * 1.6) * Math.cos(z * 7 + s * .7);
    p.setXYZ(i, sq(x) * w / 2 * edge, Math.max(0, y) * h * (.55 + crease * .75), sq(z) * l / 2 * edge);
  }
  g.computeVertexNormals(); return mesh(g, mat);
}
const glueMat = () => mats.glue ||= lit({ color: 0x1a0e05, roughness: .06, transparent: true, opacity: .93 }, { mirror: 2.4, key: 'glueprop' });
/** Something thick was spilled here, and set. */
function glue(r, seed) {
  const s = seed % 89, g = new THREE.CircleGeometry(r, 56), p = g.attributes.position;
  for (let i = 1; i < p.count; i++) { const a = Math.atan2(p.getY(i), p.getX(i)), k = 1 + .2 * Math.sin(a * 3 + s) + .12 * Math.sin(a * 7 + s * 1.7) + .06 * Math.sin(a * 13 + s); p.setX(i, p.getX(i) * k); p.setY(i, p.getY(i) * k); }
  g.rotateX(-Math.PI / 2); shared.add(glueMat()); const m = mesh(g, glueMat(), 0, .012, 0); m.castShadow = false; m.renderOrder = 1; return m;
}

function suitcase(color, open, rng) {
  const g = new THREE.Group(), b = M(color, .55), d = M(0x14110e, .7), st = M(0x8f8a7c, .35, { metal: .5 });
  if (open) {
    g.add(box(.62, .1, .42, b, 0, .05, 0)); const lid = new THREE.Group(); lid.position.set(0, .1, -.21); lid.rotation.x = -1.95; lid.add(box(.62, .08, .42, b, 0, .04, .21)); g.add(lid);
    const c = [0x59666b, 0x7a6a50, 0x7b3a2e, 0x2f3b45]; for (let i = 0; i < 4; i++) { const f = cloth(.26, .2, .07, M(c[i], .95), i * 13 + 5); f.position.set(-.15 + (i % 2) * .3, .08 + (i > 1 ? .035 : 0), -.09 + (i > 1 ? .16 : 0)); f.rotation.y = rng() * .6; g.add(f); }
  } else {
    g.add(box(.44, .62, .2, b, 0, .36, 0)); for (const x of [-.13, .13]) g.add(box(.035, .63, .206, d, x, .36, 0));
    g.add(box(.17, .03, .03, d, 0, .73, 0)); for (const x of [-.07, .07]) g.add(box(.02, .06, .03, st, x, .69, 0)); for (const x of [-.17, .17]) g.add(cyl(.03, .05, d, x, .03, .06));
  }
  return g;
}
function shoes(gap, m) { const g = new THREE.Group(); for (const s of [-1, 1]) { const q = new THREE.Group(); q.add(box(.09, .035, .26, M(0x0c0b0a, .9), 0, .018, 0)); const u = cap(.045, .13, m, 0, .07, -.01); u.rotation.x = Math.PI / 2; q.add(u); q.position.x = s * gap; q.rotation.y = s * -.13; g.add(q); } return g; }
function lifejacket() { const g = new THREE.Group(), o = M(0x923409, .78), t = M(0xb9b5a4, .4); for (const s of [-1, 1]) { const p = cap(.085, .32, o, s * .11, .1, 0); p.rotation.x = Math.PI / 2; p.scale.set(1.1, 1, .62); g.add(p, box(.17, .015, .05, t, s * .11, .158, .06)); } const c = cap(.06, .14, o, 0, .11, -.22); c.rotation.z = Math.PI / 2; g.add(c); return g; }

function camcorder() {
  const g = new THREE.Group(), b = M(0x1c1b1a, .45), lens = M(0x040506, .05, { mirror: 3 });
  g.add(box(.1, .11, .24, b, 0, .055, 0)); const l = cyl(.036, .08, b, 0, .065, .15); l.rotation.x = Math.PI / 2; const q = cyl(.029, .006, lens, 0, .065, .191); q.rotation.x = Math.PI / 2; g.add(l, q);
  const f = new THREE.Group(); f.position.set(.055, .06, .02); f.rotation.y = 1.9; f.add(box(.012, .075, .1, b, 0, 0, .05)); g.add(f);
  const led = mesh(new THREE.SphereGeometry(.007, 8, 6), mats.led ||= new THREE.MeshBasicMaterial({ color: 0xff2010 }), .03, .115, .08); led.castShadow = false; shared.add(mats.led); g.add(led);
  return g;
}

/** kind 0 luggage by the wall · 1 whoever was filming, face down · 2 opened case · 3 somebody in an immersion suit, kneeling to the wall */
export function buildBelongings(seed, wall, reach, kind, rng, glow) {
  const grp = new THREE.Group(), [wx, wz] = wall || [0, 0], K = reach - .3, place = new THREE.Group(); grp.add(place);
  const yaw = wall ? Math.atan2(-wx, -wz) : rng() * 6.28, C = [0x2e4a52, 0x6b2a22, 0x3a3a3c, 0x5c4a30, 0x27304a];
  place.position.set(wx * K, 0, wz * K); place.rotation.y = yaw;               // local +z points out into the corridor
  const cam = camcorder(), pick = () => C[rng() * C.length | 0]; let tx = .1, tz = .55, ty = 0;

  if (kind === 0) {
    const a = suitcase(pick(), false, rng); a.position.set(-.28, 0, .02); a.rotation.y = .12; const b = suitcase(pick(), false, rng); b.position.set(.26, 0, .06); b.rotation.set(0, -.3, 0); b.scale.setScalar(.82);
    const c = cloth(.5, .4, .12, M(0x2b3034, .95), seed); c.position.set(-.26, .69, .02); place.add(a, b, c, shoesAt(shoes(.07, M(0x3b2415, .4)), .02, .5));
    tx = .42; tz = .5;
  } else if (kind === 1) {
    // Was carrying the camera, and got this far.
    shared.add(bodyMaterial()); const b = bodyMesh('prone'); b.position.set(rng() * .4 - .2, 0, .75); b.rotation.y = Math.PI / 2 + (rng() - .5) * .5; place.add(b);
    const s = shoes(.09, M(0x120f0d, .35)); s.position.set(-1.2, 0, 1.25); s.rotation.y = 1.9; place.add(s); tx = .85; tz = 1.15;
  } else if (kind === 2) {
    const a = suitcase(pick(), true, rng); a.position.set(-.15, 0, .3); a.rotation.y = .3; const j = lifejacket(); j.position.set(.5, 0, .25); j.rotation.y = -.7; const g = glue(.4, seed); g.position.set(-.1, .012, .45); place.add(g, a, j); tx = .28; tz = .75;
  } else {
    // Got down on their knees, put their forehead against the wall, and pulled the hood up.
    shared.add(bodyMaterial()); const b = bodyMesh('kneel'); b.position.set(0, 0, .06); place.add(b);
    tx = .5; tz = .55;
  }
  cam.position.set(tx, ty, tz); cam.rotation.y = .4 + rng(); place.add(cam);
  const led = glow(0xff2a14, 1.4); led.position.set(tx, .2, tz); led.scale.setScalar(.3); led.userData.k = .3; place.add(led);
  grp.userData = { tapeMesh: cam, ledLight: led, spinner: null };
  return grp;
}
function shoesAt(s, x, z) { s.position.set(x, 0, z); return s; }

/** Portable bilge pump: motor, hoses, a gauge that shivers. */
export function buildPump(seed, glow) {
  const grp = new THREE.Group(), y = M(0xb07a12, .5), d = M(0x1a1917, .7), st = M(0x7c7a70, .35, { metal: .6 }), r = M(0x101010, .85);
  const g = new THREE.Group(); g.rotation.y = seed % 6; grp.add(g, glue(.75, seed));
  const mo = cyl(.17, .5, y, 0, .42, 0); mo.rotation.z = Math.PI / 2; g.add(mo); for (let i = 0; i < 6; i++) { const f = cyl(.188, .014, y, -.18 + i * .06, .42, 0); f.rotation.z = Math.PI / 2; g.add(f); }
  const v = cyl(.2, .16, st, .33, .4, 0); v.rotation.z = Math.PI / 2; g.add(v, cyl(.055, .26, st, .33, .66, 0), box(.3, .2, .24, d, -.05, .7, 0), box(.95, .05, .05, d, .02, .1, .2), box(.95, .05, .05, d, .02, .1, -.2));
  for (const x of [-.38, .42]) { g.add(box(.04, .84, .04, d, x, .5, .2), box(.04, .84, .04, d, x, .5, -.2), box(.04, .04, .44, d, x, .92, 0)); }
  const hose = (pts) => mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(...p))), 32, .045, 8), r);
  g.add(hose([[.42, .4, 0], [.75, .35, .1], [.95, .06, .4], [.6, .05, .8], [.1, .05, .9]]), hose([[.33, .78, 0], [.33, .98, .04], [.05, .9, -.35], [-.45, .06, -.6], [-.9, .05, -.4]]));
  const dial = new THREE.Group(); dial.position.set(-.05, .84, .0); dial.add(cyl(.085, .03, st, 0, 0, 0), cyl(.074, .032, M(0xcfc9b4, .4), 0, .001, 0)); const needle = new THREE.Group(); needle.position.y = .022; needle.add(box(.008, .004, .06, d, 0, 0, .025)); dial.add(needle); g.add(dial);
  const light = glow(0xffa21a, 2.4); light.position.set(-.05, 1.02, 0); const lamp = mesh(new THREE.SphereGeometry(.035, 12, 8), new THREE.MeshBasicMaterial({ color: 0xffa21a }), -.15, .84, .08); lamp.castShadow = false; g.add(light, lamp);
  grp.userData = { spinner: needle, light, bulbMat: lamp.material };
  return grp;
}

/** The emergency switchboard. The lever is the interesting part. */
export function buildBreaker(wall, reach, frontTexture, glow) {
  const grp = new THREE.Group(), rig = new THREE.Group(); grp.add(rig);
  if (wall) { rig.position.set(wall[0] * (reach - .14), 0, wall[1] * (reach - .14)); rig.rotation.y = Math.atan2(-wall[0], -wall[1]); }
  const c = M(0x55605c, .55), d = M(0x1c1b18, .7), st = M(0x7c7a70, .35, { metal: .6 }), red = M(0x8c1a10, .5);
  rig.add(box(.74, 1.36, .22, c, 0, 1.15, 0), box(.78, .04, .26, d, 0, 1.85, .01), box(.78, .04, .26, d, 0, .45, .01));
  const front = new THREE.Mesh(new THREE.PlaneGeometry(.68, 1.3), lit({ map: frontTexture, roughness: .6 })); front.position.set(0, 1.15, .112); front.receiveShadow = true; rig.add(front);
  for (const x of [-.22, .22]) rig.add(cyl(.036, .74, st, x, 2.22, -.05), cyl(.036, .46, st, x, .22, -.05));
  const leverPivot = new THREE.Group(); leverPivot.position.set(.44, 1.18, .04); leverPivot.rotation.x = -.75; leverPivot.add(box(.03, .34, .036, st, 0, .15, 0)); const grip = cyl(.032, .15, red, 0, .32, 0); grip.rotation.z = Math.PI / 2; leverPivot.add(grip); rig.add(box(.1, .28, .16, d, .42, 1.18, .01), leverPivot);
  const bulbMat = new THREE.MeshBasicMaterial({ color: 0xb83b1a }), bulb = mesh(new THREE.SphereGeometry(.06, 14, 10), bulbMat, 0, 1.95, .06); bulb.castShadow = false; rig.add(cyl(.07, .05, d, 0, 1.89, .06), bulb);
  const light = glow(0xd8471c, 2.4); light.position.set(0, 1.96, .22); rig.add(light);
  grp.userData = { spinner: null, light, frontPlate: front, leverPivot, bulbMat };
  return grp;
}

/** EPIRB: the distress beacon that is supposed to float free when a ship goes down. */
export function buildEpirb(glow) {
  const grp = new THREE.Group(), cage = new THREE.Group(), y = M(0xd08a08, .42), d = M(0x181715, .7), t = M(0xc9c6b6, .3, { mirror: 1.2 });
  grp.add(cage); const Y = -1.35;                                              // the group sits at eye height; the deck is 1.35 below
  grp.add(box(.7, .06, .7, d, 0, Y + .03, 0), cyl(.05, .75, d, 0, Y + .42, 0), box(.36, .05, .36, d, 0, Y + .8, 0), glueAt(1.0, Y));
  cage.add(cyl(.13, .34, y, 0, Y + 1.0, 0, .1, 20), cyl(.137, .06, t, 0, Y + 1.08, 0, .137, 20), cyl(.012, .55, d, .06, Y + 1.5, 0, .006));
  const dome = mesh(new THREE.SphereGeometry(.085, 18, 12, 0, 6.3, 0, 1.6), new THREE.MeshBasicMaterial({ color: 0xe8ffd8 }), 0, Y + 1.18, 0); dome.castShadow = false; const core = dome; grp.add(core);
  const pt = glow(0xbfffa8, 5); pt.position.set(0, Y + 1.3, 0); pt.scale.setScalar(1.7); grp.add(pt);
  grp.userData = { cage, core, ptLight: pt };
  return grp;
  function glueAt(r, yy) { const g = glue(r, 41); g.position.y = yy + .012; return g; }
}

/** Puts something on a wall: local +z is out into the corridor. */
function mount(wall, reach, off = .14) {
  const grp = new THREE.Group(), rig = new THREE.Group(); grp.add(rig);
  if (wall) { rig.position.set(wall[0] * (reach - off), 0, wall[1] * (reach - off)); rig.rotation.y = Math.atan2(-wall[0], -wall[1]); } return { grp, rig };
}
const bulb = (rig, color, x, y, z, r = .035) => { const m = new THREE.MeshBasicMaterial({ color }), b = mesh(new THREE.SphereGeometry(r, 12, 8), m, x, y, z); b.castShadow = false; rig.add(b); return m; };

/** The deck telephone. It has been ringing for some time. */
export function buildPhone(wall, reach, glow) {
  const { grp, rig } = mount(wall, reach, .1), b = M(0x7d7863, .55), d = M(0x191817, .5), st = M(0x7c7a70, .35, { metal: .6 }), hand = new THREE.Group();
  rig.add(box(.5, .72, .05, M(0x3a4643, .6), 0, 1.42, 0), box(.26, .34, .1, b, .04, 1.4, .07), box(.2, .012, .3, st, 0, 1.02, .14), box(.012, .07, .02, st, -.13, 1.5, .1), box(.012, .07, .02, st, -.13, 1.34, .1));
  for (let i = 0; i < 12; i++) rig.add(box(.026, .02, .012, d, .005 + (i % 3) * .036, 1.44 - (i / 3 | 0) * .034, .122));
  const h = cap(.024, .2, d, 0, 0, 0); hand.add(h, cyl(.036, .03, d, 0, .11, .02), cyl(.036, .03, d, 0, -.11, .02)); hand.position.set(-.13, 1.42, .135); rig.add(hand);
  const pts = []; for (let i = 0; i <= 90; i++) { const q = i / 90; pts.push(new THREE.Vector3(-.13 + .17 * q + Math.cos(q * 90) * .012, 1.29 - Math.sin(q * Math.PI) * .3 - .06 * q, .12 + Math.sin(q * 90) * .012)); }
  rig.add(mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 220, .005, 5), d));
  const bulbMat = bulb(rig, 0xff3a1c, .04, 1.66, .07), light = glow(0xff4a24, 1.8); light.position.set(.04, 1.66, .2); light.scale.setScalar(.7); rig.add(light);
  grp.userData = { light, bulbMat, hand }; return grp;
}
/** A stop valve: flanged pipe, floor to ceiling, and a red wheel that hasn't been turned in years. */
export function buildValve(wall, reach, glow) {
  const { grp, rig } = mount(wall, reach, .3), p = M(0x4c5a55, .5), st = M(0x7c7a70, .35, { metal: .6 }), red = M(0x8c1a10, .45), wheel = new THREE.Group();
  for (const [y, h] of [[.5, 1], [2.9, 3]]) rig.add(cyl(.12, h, p, 0, y, 0, .12, 20)); for (const y of [.98, 1.02, 1.4, 1.44]) rig.add(cyl(.2, .035, st, 0, y, 0, .2, 20)); for (let i = 0; i < 8; i++) for (const y of [1, 1.42]) rig.add(cyl(.016, .1, st, Math.cos(i * .785) * .165, y, Math.sin(i * .785) * .165));
  rig.add(mesh(new THREE.SphereGeometry(.2, 20, 14), p, 0, 1.21, 0)); const stem = cyl(.03, .34, st, 0, 1.21, .26); stem.rotation.x = Math.PI / 2; rig.add(stem);
  wheel.add(mesh(new THREE.TorusGeometry(.25, .022, 10, 34), red)); for (let i = 0; i < 3; i++) { const s = cyl(.013, .49, red, 0, 0, 0); s.rotation.z = i * Math.PI / 3; wheel.add(s); } wheel.position.set(0, 1.21, .42); rig.add(wheel); const g = glue(.5, 23); g.position.set(0, .012, .3); rig.add(g);
  const bulbMat = bulb(rig, 0xffa21a, .24, 1.62, .06), light = glow(0xffa21a, 1.9); light.position.set(.24, 1.62, .2); rig.add(light);
  grp.userData = { light, bulbMat, wheel }; return grp;
}
let sheetTex = null;
function sheet() {
  if (sheetTex) return sheetTex; const c = document.createElement('canvas'); c.width = 128; c.height = 180; const g = c.getContext('2d'); g.fillStyle = '#cfc7ab'; g.fillRect(0, 0, 128, 180);
  g.strokeStyle = 'rgba(30,34,60,.75)'; g.lineWidth = 1.3; for (let y = 22; y < 165; y += 10) { g.beginPath(); for (let x = 12; x < (y % 30 === 22 ? 80 : 114); x += 3) g.lineTo(x, y + Math.sin(x * 1.9 + y) * 2.1); g.stroke(); }
  const s = g.createRadialGradient(94, 140, 2, 94, 140, 52); s.addColorStop(0, 'rgba(58,36,14,.62)'); s.addColorStop(.8, 'rgba(70,46,20,.3)'); s.addColorStop(1, 'rgba(70,46,20,0)'); g.fillStyle = s; g.fillRect(0, 0, 128, 180);
  sheetTex = new THREE.CanvasTexture(c); sheetTex.colorSpace = THREE.SRGBColorSpace; return sheetTex;
}
/** Pages somebody wanted found, taped up at the height you'd hold them. */
export function buildPapers(wall, reach, seed, glow) {
  const { grp, rig } = mount(wall, reach, .03), m = mats.sheet ||= lit({ map: sheet(), color: 0x8f866c, roughness: .95, side: THREE.DoubleSide }); shared.add(m); const page = new THREE.Group(); rig.add(page);
  [[0, 1.6, .06], [-.19, 1.53, -.12], [.18, 1.5, .19]].forEach(([x, y, r], i) => { const g = new THREE.PlaneGeometry(.21, .297, 4, 6), p = g.attributes.position; for (let k = 0; k < p.count; k++) p.setZ(k, Math.pow(.5 - p.getY(k) / .297, 2) * .05 * (1 + i * .5)); g.computeVertexNormals(); const q = mesh(g, m, x, y, .006 + i * .006); q.rotation.z = r + ((seed >> i & 3) - 1.5) * .05; page.add(q, box(.05, .016, .003, M(0xa89b6e, .7), x, y + .145, .02)); });
  const light = glow(0xf0e2b8, .45); light.position.set(0, 1.58, .3); light.scale.setScalar(.8); rig.add(light);
  grp.userData = { light, page }; return grp;
}

/** The other ways out: three sea cocks, the information desk, or the one television that still works. */
export function buildWay(kind, wall, reach, glow) {
  const { grp, rig } = mount(wall, reach, .45), d = M(0x1c1b18, .7), st = M(0x7c7a70, .35, { metal: .6 }), wood = M(0x4a2f1a, .5); let light, wheel = null, bulbMat = null, screen = null;
  if (kind === 'engineer') {
    const p = M(0x2f5a4d, .45), red = M(0x8c1a10, .45); wheel = new THREE.Group();
    for (const x of [-.7, 0, .7]) { rig.add(cyl(.15, .9, p, x, .45, 0, .17, 20), cyl(.23, .05, st, x, .9, 0, .23, 20), cyl(.03, .3, st, x, 1.05, 0)); const w = new THREE.Group(); w.add(mesh(new THREE.TorusGeometry(.24, .022, 10, 32), red)); for (let i = 0; i < 2; i++) { const s = cyl(.014, .47, red, 0, 0, 0); s.rotation.z = i * Math.PI / 2; w.add(s); } w.position.set(x, 1.2, 0); w.rotation.x = Math.PI / 2; const h = new THREE.Group(); h.add(w); rig.add(h); wheel.userData[x] = w; }
    wheel.userData.all = [-.7, 0, .7].map(x => wheel.userData[x]); const g = glue(1.1, 7); g.position.y = .012; rig.add(g); bulbMat = bulb(rig, 0x6affc8, 0, 1.9, -.35, .05); light = glow(0x6affc8, 3.4); light.position.set(0, 1.9, -.1);
  } else if (kind === 'purser') {
    rig.add(box(1.9, 1.02, .5, wood, 0, .51, 0), box(2, .05, .62, d, 0, 1.05, .02), box(.44, .03, .3, M(0x5a1712, .6), -.1, 1.09, .08), box(.42, .02, .28, M(0xcfc7ab, .9), -.1, 1.115, .08), cyl(.06, .03, st, .5, 1.09, .1), mesh(new THREE.SphereGeometry(.055, 16, 8, 0, 6.3, 0, 1.57), M(0xb08b34, .25, { metal: .7 }), .5, 1.1, .1), box(1.2, .24, .03, d, 0, 2.2, -.1), mesh(new THREE.PlaneGeometry(1.1, .17), mats.info ||= lit({ map: plate('INFORMATION'), roughness: .6 }), 0, 2.2, -.08)); shared.add(mats.info);
    bulbMat = bulb(rig, 0xffdf9a, -.6, 1.42, .05, .05); rig.add(cyl(.012, .3, st, -.6, 1.22, .05), cyl(.06, .1, M(0x1f4a30, .4), -.6, 1.48, .05, .16)); light = glow(0xffd890, 3.6); light.position.set(-.5, 1.4, .2);
  } else {
    rig.add(box(.9, .05, .55, d, 0, .5, 0), box(.9, .05, .55, d, 0, .16, 0), box(.72, .56, .5, M(0x2a2826, .5), 0, .82, 0), box(.5, .1, .34, d, 0, .24, 0)); for (const x of [-.4, .4]) for (const z of [-.22, .22]) rig.add(cyl(.018, .52, st, x, .26, z));
    screen = new THREE.Mesh(new THREE.PlaneGeometry(.56, .42), new THREE.MeshBasicMaterial({ color: 0x9fb8c0, map: snow() })); screen.position.set(-.04, .84, .253); rig.add(screen); light = glow(0x9cc4d8, 4); light.position.set(0, .9, .6);
  }
  rig.add(light); grp.userData = { light, bulbMat, wheels: wheel?.userData.all, screen }; return grp;
}
function plate(text) { const c = document.createElement('canvas'); c.width = 512; c.height = 80; const g = c.getContext('2d'); g.fillStyle = '#141311'; g.fillRect(0, 0, 512, 80); g.fillStyle = '#b8a877'; g.font = '600 50px Georgia, serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, 256, 43); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; }
function snow() { const c = document.createElement('canvas'); c.width = 96; c.height = 72; const g = c.getContext('2d'), d = g.createImageData(96, 72); for (let i = 0; i < d.data.length; i += 4) { const v = Math.random() * 255; d.data[i] = d.data[i + 1] = d.data[i + 2] = v; d.data[i + 3] = 255; } g.putImageData(d, 0, 0); const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.NearestFilter; return t; }
