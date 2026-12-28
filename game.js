import * as THREE from 'three';
import { StressSystem } from './stress.js';
import { PointerLockControls } from 'three/addons/controls/PointerLockControls.js';
import { Multiplayer } from './multiplayer.js';
import { createMonsterAI } from './monster.js';
import { createGlooTactics } from './gloo-tactics.js';
import { SHARED, buildFerryMaterials, patchLit } from './ferry-materials.js';
import { World, ShipLayout, T, ZONE } from './ferry-world.js';
import { GlooRig, GlueStrands, GlueDrips } from './gloo.js';
import { PostFX } from './postfx.js';
import { Ready, prime } from './ready.js';
import { through } from './gloo-model.js';
import { Pace } from './pace.js';
import { Voice } from './gloo-voice.js';
import { Foley } from './gloo-foley.js';
import { Sea } from './swell.js';
import { Loose } from './loose.js';
import { Breathing, BreathSounds } from './breathing.js';
import { Stick } from './stick.js';

const CFG = {
  SIZE: 49, CELL: 5, WALL_INSET: .5, EYE: 1.46, R: .3,
  // Everything aboard is a little too big for you. Ceiling heights: corridor, lounge, café, car deck, reclining seats, the hold, the engine room
  WALL_H: 4.4, CEILINGS: [4.4, 8.4, 6.4, 9, 6.8, 15, 10.6], LAMPS: [4.4, 6.9, 5, 6.2, 5.2, 4.9, 7.38],
  WALK: 3.1, RUN: 5.4, BOB_AMP: .04, BOB_FREQ: 9, STEP: 1 / 60,
  FOG: 0x05080a, FOG_DENSITY: .034, FOG_DENSITY_PERF: .1, FAR: 84, FAR_PERF: 26,
  LIGHTS: 3, ACCENTS: 2, LIGHT_RANGE: 11,
  BEAM_RANGE: 32, BEAM_ANGLE: .3,
  DRAIN: 1 / 125, CHARGE: 1 / 40, BLACKOUT: 40, PHOTO: .04,
  BREATH: 1 / 10, CATCH: 1 / 14                // how fast running uses you up, and how fast it comes back
};
const $ = id => document.getElementById(id);
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const rnd = (a, b) => a + Math.random() * (b - a);
const mulberry32 = s => () => {
  s = s + 0x6D2B79F5 | 0;
  let t = Math.imul(s ^ s >>> 15, 1 | s);
  t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
  return ((t ^ t >>> 14) >>> 0) / 4294967296;
};
const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const V1 = new THREE.Vector3(), V2 = new THREE.Vector3(), V3 = new THREE.Vector3(), FWD = new THREE.Vector3(), ROLL = new THREE.Quaternion(), LEAN = new THREE.Euler();
/** What each thing you do is worth to something listening, in metres. */
const LOUD = { pant: 13, breath: 9, gasp: 17 };

/* ===================== PUDDLE / SLIME SLICK ===================== */
class GooTrail {
  constructor(scene) {
    this.count = 600;
    this.idx = 0;
    this.activeCount = 0;
    this.geo = new THREE.PlaneGeometry(1, 1);
    this.geo.rotateX(-Math.PI / 2);
    this.tex = GooTrail.makeTexture();
    // Wet: it mirrors the ceiling lamps, so a fresh trail glistens long before you reach it
    this.mat = patchLit(new THREE.MeshStandardMaterial({
      color: 0x120a04, alphaMap: this.tex, roughness: .08,
      transparent: true, depthWrite: false,
      polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2
    }), { mirror: 2.6, key: 'goo' });
    this.mesh = new THREE.InstancedMesh(this.geo, this.mat, this.count);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 1;
    this.m = new THREE.Matrix4();
    this.q = new THREE.Quaternion();
    this.s = new THREE.Vector3();
    this.p = new THREE.Vector3();
    this.up = new THREE.Vector3(0, 1, 0);
    scene.add(this.mesh);
    this.clear();
  }
  static makeTexture() {
    const s = 256, c = document.createElement('canvas');
    c.width = c.height = s;
    const g = c.getContext('2d');
    g.fillStyle = '#000';
    g.fillRect(0, 0, s, s);
    const blob = (x, y, r, a) => {
      const gr = g.createRadialGradient(x, y, 0, x, y, r);
      gr.addColorStop(0, `rgba(255,255,255,${a})`);
      gr.addColorStop(.55, `rgba(255,255,255,${a * .85})`);
      gr.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = gr;
      g.beginPath();
      g.arc(x, y, r, 0, Math.PI * 2);
      g.fill();
    };
    g.filter = 'blur(3px)';
    blob(s / 2, s / 2, s * .3, 1);
    for (let i = 0; i < 14; i++) {
      const a = rnd(0, Math.PI * 2), d = rnd(10, 58);
      blob(s / 2 + Math.cos(a) * d, s / 2 + Math.sin(a) * d, rnd(18, 44), rnd(.7, 1));
    }
    for (let i = 0; i < 9; i++) {
      const a = rnd(0, Math.PI * 2);
      let x = s / 2, y = s / 2, r = rnd(10, 16);
      for (let k = 0; k < 7; k++) {
        x += Math.cos(a) * r * .9;
        y += Math.sin(a) * r * .9;
        r *= .78;
        if (Math.hypot(x - s / 2, y - s / 2) > s * .44) break;
        blob(x, y, r, .95);
      }
    }
    for (let i = 0; i < 22; i++) {
      const a = rnd(0, Math.PI * 2), d = rnd(70, 108);
      blob(s / 2 + Math.cos(a) * d, s / 2 + Math.sin(a) * d, rnd(2, 7), rnd(.6, 1));
    }
    g.filter = 'none';
    const img = g.getImageData(0, 0, s, s), D = img.data;
    for (let i = 0; i < D.length; i += 4) {
      const v = D[i] / 255, e = clamp((v - .18) / .35, 0, 1), o = Math.pow(e, .7) * 255;
      D[i] = D[i + 1] = D[i + 2] = o;
      D[i + 3] = 255;
    }
    g.putImageData(img, 0, 0);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.NoColorSpace;
    return t;
  }
  // OPTIMIZATION: O(1) clear by setting mesh.count = 0 instead of uploading 600 zero-scale matrices
  clear() {
    this.idx = 0;
    this.activeCount = 0;
    this.mesh.count = 0;
  }
  drop(x, z, sx, sz, yaw = rnd(0, Math.PI * 2)) {
    this.q.setFromAxisAngle(this.up, yaw);
    const w = this.world, up = w?.stairsAt(x, z); if (up) { sx = Math.min(sx, .34); sz = Math.min(sz, .34); }
    this.p.set(x, .012 + (w ? up ? w.treadAt(x, z) : w.floorAt(x, z) : 0), z);
    this.s.set(sx, 1, sz);
    this.m.compose(this.p, this.q, this.s);
    this.mesh.setMatrixAt(this.idx, this.m);
    this.idx = (this.idx + 1) % this.count;
    if (this.activeCount < this.count) {
      this.activeCount++;
      this.mesh.count = this.activeCount;
    }
    this.mesh.instanceMatrix.needsUpdate = true;
  }
  trail(x, z, dirX = 0, dirZ = 0, speedK = 1) {
    const yaw = Math.atan2(-dirZ, dirX) + rnd(-.25, .25);
    const len = rnd(.7, 1.2) * (1 + speedK * .8), wid = rnd(.45, .8);
    this.drop(x + rnd(-.25, .25), z + rnd(-.25, .25), len, wid, yaw);
    if (Math.random() < .3) this.drop(x + rnd(-.6, .6), z + rnd(-.6, .6), rnd(.25, .45), rnd(.25, .45));
  }
  pool(x, z, size = 1) {
    this.drop(x, z, rnd(2, 2.8) * size, rnd(1.7, 2.5) * size);
    const n = 2 + (Math.random() * 3 | 0);
    for (let i = 0; i < n; i++) {
      const a = rnd(0, Math.PI * 2), d = rnd(.8, 1.5) * size;
      this.drop(x + Math.cos(a) * d, z + Math.sin(a) * d, rnd(.6, 1.2) * size, rnd(.5, 1) * size);
    }
  }
}

/* ===================== LIGHTING SYSTEM ===================== */
// The baked-per-lamp light grid (ferry-world.js) does the heavy lifting. These few real
// lights only add shape and highlights to whatever is closest to the camera.
let glowTex = null;
class Glow extends THREE.Sprite {
  constructor(color, intensity) {
    if (!glowTex) {
      const c = document.createElement('canvas'); c.width = c.height = 64;
      const g = c.getContext('2d'), q = g.createRadialGradient(32, 32, 0, 32, 32, 32);
      q.addColorStop(0, 'rgba(255,255,255,.9)'); q.addColorStop(.2, 'rgba(255,255,255,.28)'); q.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = q; g.fillRect(0, 0, 64, 64); glowTex = new THREE.CanvasTexture(c);
    }
    super(new THREE.SpriteMaterial({ map: glowTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: true }));
    this.color = new THREE.Color(color); this.intensity = intensity; this.scale.setScalar(.7); this.world = new THREE.Vector3();
  }
}
class Lighting {
  constructor(scene) {
    this.scene = scene;
    this.pool = [];
    for (let i = 0; i < CFG.LIGHTS; i++) {
      const l = new THREE.PointLight(0xffd9a4, 0, CFG.LIGHT_RANGE, 1.6);
      l.userData.f = null; l.userData.k = 0;
      scene.add(l);
      this.pool.push(l);
    }
    // Props that glow share two real lights between them, so adding props never recompiles shaders
    this.accents = [];
    for (let i = 0; i < CFG.ACCENTS; i++) { const l = new THREE.PointLight(0xffffff, 0, 7, 1.5); scene.add(l); this.accents.push(l); }
    this.glows = new Set();
    this.amb = new THREE.AmbientLight(0x4a5a68, .32);
    this.hemi = new THREE.HemisphereLight(0x8fa3ad, 0x12100c, .22);
    scene.add(this.amb, this.hemi);
    this.timer = 0;
    this.near = new Array(CFG.LIGHTS).fill(null);
    this.nearDist = new Float32Array(CFG.LIGHTS);
    this.maxStress = 0; this.mute = 1;                                  // how much of all of it there is to see. Only a death touches that (jumpscare.js)
    this.dark = false;
    this.red = 0;
  }
  makeGlow(color, intensity) { const g = new Glow(color, intensity); this.glows.add(g); return g; }
  updateAccents(cam) {
    const best = [];
    for (const g of this.glows) {
      let o = g; while (o.parent) o = o.parent;
      if (o !== this.scene) { this.glows.delete(g); continue; }
      g.getWorldPosition(g.world); g.material.color.copy(g.color).multiplyScalar(Math.min(1.4, g.intensity * .22));
      const d = g.world.distanceToSquared(cam); if (d < 400) best.push([d, g]);
    }
    best.sort((a, b) => a[0] - b[0]);
    this.accents.forEach((l, i) => { const g = best[i]?.[1]; if (!g) { l.intensity = 0; return; } l.position.copy(g.world); l.color.copy(g.color); l.intensity = g.intensity * 1.1 * this.mute * (g.userData.k ?? 1) * clamp((400 - best[i][0]) / 200, 0, 1); });
  }
  setDark(on) {
    this.dark = on;
    this.amb.intensity = on ? .05 : .32;
    this.hemi.intensity = on ? .03 : .22;
    const w = this.world;
    if (on) for (const l of this.pool) l.intensity = 0;
    if (w) {
      for (const f of w.fixtures) if (!f.dead) { f.flick = on ? 0 : 1; f.stress = 0; f.dying = 0; w.setTube(f, on ? 0 : 1); }
      w.tubes.instanceColor.needsUpdate = true;
      w.dirty = false;
    }
  }
  setWorld(world) {
    this.world = world;
    this.timer = 0;
    this.glows.clear();
    for (const l of this.pool) { l.userData.f = null; l.intensity = 0; }
  }
  // OPTIMIZATION: Allocation-free top-K light selection & single-pass fixture update
  update(dt, pos, monster) {
    this.updateAccents(pos);
    // Emergency strips: all you get in a blackout, and later on they never quite go off
    const wantRed = this.dark ? 1 + .25 * Math.sin(SHARED.uTime.value * 2.2) : Math.max(0, SHARED.uStage.value - .45) * .7;
    this.red += (wantRed - this.red) * Math.min(1, dt * 1.5);
    SHARED.uRed.value.setRGB(1, .07, .025).multiplyScalar(this.red);
    this.world.emberMat.color.setRGB(.05 + this.red * 2.4, .006 + this.red * .08, .004);
    if (this.dark) { this.maxStress = 0; return; }
    const gone = SHARED.uStage.value;
    if (!monster._furyDim) { this.amb.intensity = (.31 - gone * .13) * this.mute; this.hemi.intensity = (.21 - gone * .1) * this.mute; }   // the dark between the lamps gets deeper
    const w = this.world, F = w.fixtures, len = F.length;
    const mp = (monster.active && monster.disturbsLights) ? monster.pos : null;
    const px = pos.x, pz = pos.z;

    if ((this.timer -= dt) <= 0) {
      this.timer = .2;
      const K = this.pool.length;
      const near = this.near, nearDist = this.nearDist;
      for (let i = 0; i < K; i++) { near[i] = null; nearDist[i] = Infinity; }

      for (let i = 0; i < len; i++) {
        const f = F[i];
        if (f.dead) continue;
        const dx = f.pos.x - px, dz = f.pos.z - pz;
        if (dx > 30 || dx < -30 || dz > 30 || dz < -30) continue;
        const dSq = dx * dx + dz * dz;
        if (dSq >= nearDist[K - 1]) continue;
        let ins = K - 1;
        while (ins > 0 && dSq < nearDist[ins - 1]) {
          nearDist[ins] = nearDist[ins - 1];
          near[ins] = near[ins - 1];
          ins--;
        }
        nearDist[ins] = dSq;
        near[ins] = f;
      }
      for (let i = 0; i < K; i++) {
        const l = this.pool[i], f = near[i];
        if (l.userData.f !== f) l.userData.k = 0;
        l.userData.f = f;
        if (f) l.position.copy(f.pos).setY(Math.min(f.pos.y, pos.y + 2.64));
        else l.intensity = 0;
      }
    }

    let maxS = 0;
    const mpx = mp ? mp.x : 0, mpz = mp ? mp.z : 0;

    for (let i = 0; i < len; i++) {
      const f = F[i];
      if (f.dead) continue;

      let target = 0;
      if (mp) {
        const dx = f.pos.x - mpx, dz = f.pos.z - mpz;
        if (dx < 11 && dx > -11 && dz < 11 && dz > -11) {
          const dSq = dx * dx + dz * dz;
          if (dSq < 121) target = clamp((11 - Math.sqrt(dSq)) * .125, 0, 1);
        }
      }

      const failing = gone > f.fate; if (failing) target = 1;                 // its time has come, whether or not anything is standing under it
      if (target === 0 && f.stress === 0 && f.flick === 1) {
        // Fast path for undisturbed fixtures: only 0.15% chance per frame to micro-flicker
        if (Math.random() > .0015) continue;
      } else {
        f.stress += (target - f.stress) * Math.min(1, dt * (target > f.stress ? .8 : .3));
        if (f.stress < .001 && target === 0) f.stress = 0;
      }

      f.phase += dt;
      const s = f.stress;
      let b = 1;
      if (s < .3) b = Math.random() < .004 + s * .03 ? rnd(.55, .85) : 1;
      else if (s < .6) b = (Math.sin(f.phase * 47) > .6 ? .55 : 1) * (Math.random() < .06 ? .3 : 1);
      else if (s < .88) b = Math.random() < .35 ? rnd(0, .25) : rnd(.7, 1);
      else {
        f.dying += dt;
        b = Math.random() < .6 ? 0 : rnd(.2, .6);
        if (f.dying > 1.6 && !this.follows) {
          f.dead = true;
          f.flick = 0;
          w.setTube(f, 0);
          monster.g.audio.pop(f.pos);
          continue;
        }
      }
      if (s < .88 && f.dying > 0) f.dying = Math.max(0, f.dying - dt);

      const oldFlick = f.flick;
      f.flick += (b - f.flick) * .6;
      if (Math.abs(f.flick - 1) < .02 && s < .02) f.flick = 1;
      if (Math.abs(oldFlick - f.flick) > .02) w.setTube(f, f.flick);

      if (s > maxS && !failing) {
        const pdx = f.pos.x - px, pdz = f.pos.z - pz;
        if (pdx * pdx + pdz * pdz < 144) maxS = s;
      }
    }

    for (let i = 0; i < this.pool.length; i++) {
      const l = this.pool[i], f = l.userData.f;
      l.userData.k = Math.min(1, l.userData.k + dt * 3);
      const near = f ? clamp((90 - f.pos.distanceToSquared(pos)) / 60, 0, 1) : 0;
      l.intensity = f && !f.dead ? 2.6 * f.base * f.flick * l.userData.k * near * this.mute : 0;
    }
    if (w.dirty) {
      w.tubes.instanceColor.needsUpdate = true;
      w.dirty = false;
    }
    this.maxStress = maxS;
  }
}

const AIM = new THREE.Euler(0, 0, 0, 'YXZ');
/* ===================== PLAYER CONTROLLER ===================== */
class Player {
  constructor(g) {
    this.g = g;
    this.controls = new PointerLockControls(g.camera, document.body);
    this.keys = {}; this.walk = { x: 0, y: 0 };        // walk: a thumb, and how far it is pushed (stick.js)
    this.isMobileDevice = ('ontouchstart' in window) || navigator.maxTouchPoints > 0;
    this.bob = 0; this.aim = { look: 1, updown: 1, invert: false, stick: 1, bob: 1 };
    this.moving = false;
    this.breath = 1; this.spent = false; this.pantT = 0;
    this.dir = new THREE.Vector3();
    this.right = new THREE.Vector3();

    // Browsers can report one enormous mouse jump as the pointer is captured. That is not a person turning round.
    let locked = 0; this.controls.addEventListener('lock', () => { locked = performance.now(); g.levelCamera(); });
    addEventListener('mousemove', e => { const m = Math.hypot(e.movementX || 0, e.movementY || 0); if (this.controls.isLocked && (m > 420 || m > 90 && performance.now() - locked < 160)) e.stopImmediatePropagation(); }, true);

    this.controls.pointerSpeed = 0; document.addEventListener('mousemove', e => { if (this.controls.isLocked && !g.dead) this.turn(e.movementX || 0, e.movementY || 0, .002); });      // it keeps hold of the mouse; how far that turns you is worked out here, the same way for everything you can turn with

    addEventListener('keydown', e => {
      this.keys[e.code] = true;
      if (e.code === 'KeyF' && !e.repeat && this.controls.isLocked) g.flash.toggle();
      if (e.code === 'KeyC' && !e.repeat && this.controls.isLocked && !g.dead) g.cameraBlast();
    });
    // A browser follows every tap with a pretend click of a mouse nobody has. On glass only CAM takes a picture
    let glass = -9999; for (const t of ['touchstart', 'touchend']) addEventListener(t, () => { glass = performance.now(); }, { passive: true, capture: true });
    addEventListener('mousedown', e => {
      if (performance.now() - glass > 900 && e.button === 0 && this.controls.isLocked && !g.dead && e.target.tagName === 'CANVAS') g.cameraBlast();
    });
    addEventListener('keyup', e => this.keys[e.code] = false);
    addEventListener('blur', () => this.keys = {});

    const bindBtn = (id, code) => {
      const btn = $(id);
      if (!btn) return;
      const release = () => { this.keys[code] = false; };
      btn.addEventListener('pointerdown', e => {
        e.preventDefault();
        this.keys[code] = true;
        try { btn.setPointerCapture(e.pointerId); } catch (_) {}
      });
      btn.addEventListener('pointerup', e => { e.preventDefault(); release(); });
      btn.addEventListener('pointercancel', release);
      btn.addEventListener('lostpointercapture', release);
      btn.addEventListener('touchstart', e => { e.preventDefault(); this.keys[code] = true; }, { passive: false });
      btn.addEventListener('touchend', e => { e.preventDefault(); release(); }, { passive: false });
      btn.addEventListener('touchcancel', release, { passive: false });
      btn.addEventListener('contextmenu', e => e.preventDefault());
    };
    bindBtn('btn-w', 'KeyW'); bindBtn('btn-a', 'KeyA'); bindBtn('btn-s', 'KeyS'); bindBtn('btn-d', 'KeyD');
    bindBtn('btn-shift', 'ShiftLeft'); bindBtn('btn-e', 'KeyE');

    const bindAction = (id, action) => {
      const btn = $(id);
      if (!btn) return;
      let lastTouch = 0;
      const run = e => {
        e.preventDefault();
        const now = Date.now();
        if (e.type === 'touchstart' && now - lastTouch < 350) return;
        lastTouch = now;
        action();
      };
      btn.addEventListener('pointerdown', run);
      btn.addEventListener('touchstart', run, { passive: false });
      btn.addEventListener('contextmenu', e => e.preventDefault());
    };
    bindAction('btn-f', () => g.flash.toggle());
    bindAction('btn-c', () => g.cameraBlast());

    let camTouchId = null, tX = 0, tY = 0;

    document.addEventListener('touchstart', e => {
      for (let i = 0; i < e.changedTouches.length; i++) {
        const t = e.changedTouches[i];
        if (t.target.tagName === 'CANVAS' && camTouchId === null) {
          camTouchId = t.identifier;
          tX = t.pageX; tY = t.pageY;
        }
      }
    }, { passive: false });

    document.addEventListener('touchmove', e => {
      for (let i = 0; i < e.changedTouches.length; i++) {
        const t = e.changedTouches[i];
        if (t.identifier === camTouchId) {
          e.preventDefault();
          const dx = t.pageX - tX, dy = t.pageY - tY;
          tX = t.pageX; tY = t.pageY;
          this.turn(dx, dy, .005);
        }
      }
    }, { passive: false });

    const endTouch = e => {
      for (let i = 0; i < e.changedTouches.length; i++) {
        if (e.changedTouches[i].identifier === camTouchId) camTouchId = null;
      }
    };
    document.addEventListener('touchend', endTouch, { passive: false });
    document.addEventListener('touchcancel', endTouch, { passive: false });
  }

  /** Look round. dx, dy: how far the mouse or the thumb went. k: radians for each. */
  turn(dx, dy, k) { const a = this.aim, c = this.g.camera; k *= a.look; AIM.setFromQuaternion(c.quaternion); AIM.y -= dx * k; AIM.x = clamp(AIM.x - dy * k * a.updown * (a.invert ? -1 : 1), -Math.PI / 2, Math.PI / 2); c.quaternion.setFromEuler(AIM); }
  get running() {
    if (this.g.stopped) return false;
    const standoff = this.g.stressSystem && this.g.stressSystem.dlbState === 'standoff';
    return (this.keys.ShiftLeft || this.keys.ShiftRight) && !this.winding && !standoff && !this.spent;
  }
  get winding() { return !!this.keys.KeyE; }
  /** Is anybody steering? By mouse, by thumb, or by gamepad (pad.js), and not with a panel open. */
  get steering() { return (this.controls.isLocked || this.isMobileDevice || !!this.pad) && !this.g.stopped; }

  update(dt) {
    if (!this.steering || this.g.dead) { this.moving = false; return; }
    this.breathe(dt);

    const standoff = this.g.stressSystem && this.g.stressSystem.dlbState === 'standoff';
    const k = this.keys, wind = this.winding && !this.g.dark;

    let s = wind ? CFG.WALK * .4 : (this.running ? CFG.RUN : CFG.WALK);
    if (standoff) s = CFG.WALK * .25; else if (!this.running) s *= 1 - .42 * (this.g.breathing?.k || 0);        // nobody strides about holding their breath

    const f = (k.KeyW ? 1 : 0) - (k.KeyS ? 1 : 0) + this.walk.y, sd = (k.KeyD ? 1 : 0) - (k.KeyA ? 1 : 0) + this.walk.x; s *= Math.min(1, Math.hypot(f, sd)) || 1;
    const cam = this.g.camera;
    cam.getWorldDirection(this.dir);
    this.dir.y = 0;
    this.dir.normalize();
    this.right.crossVectors(this.dir, cam.up);
    const m = this.dir.multiplyScalar(f).add(this.right.multiplyScalar(sd));
    this.moving = m.lengthSq() > 0;
    // The deck is a hill half the time: up it is slow, down it is fast, and along it you slide
    const sea = this.g.sea; if (this.moving) { m.normalize(); this.slope = sea.pace(m.x, m.z); s *= this.slope; m.multiplyScalar(s * dt); } else { m.set(0, 0, 0); this.slope = 1; }
    const slide = sea.drift(this.moving); if (slide > 0) { m.x += sea.x / sea.slope * slide * dt; m.z += sea.z / sea.slope * slide * dt; }

    const p = cam.position, r = CFG.R, w = this.g.world, steep = w.stairsAt(p.x, p.z); if (steep) m.multiplyScalar(.84);
    if (!w.collides(p.x + m.x, p.z, r)) p.x += m.x;
    if (!w.collides(p.x, p.z + m.z, r)) p.z += m.z;
    this.bobWeight = (this.bobWeight || 0) + ((this.moving ? 1 : 0) - (this.bobWeight || 0)) * Math.min(1, dt * 10);
    if (this.moving) {
      this.bob = (this.bob + dt * CFG.BOB_FREQ * (s / CFG.WALK)) % (Math.PI * 2);
    }
    if (standoff) {
      this.bob = (this.bob + dt * 15) % (Math.PI * 2);
      this.bobWeight = 1;
    }
    p.y = w.floorAt(p.x, p.z) + CFG.EYE + Math.sin(this.bob) * CFG.BOB_AMP * this.aim.bob * (steep ? 1.9 : 1) * this.bobWeight;
  }
  /** You can outrun it. Not for long, and not uphill. */
  breathe(dt) {
    const hard = this.running && this.moving; this.breath = clamp(this.breath + (hard ? -CFG.BREATH / clamp(this.slope || 1, .6, 1.3) : CFG.CATCH * (this.moving ? 1 : 1.5)) * dt, 0, 1);
    if (this.breath <= 0 && !this.spent) { this.spent = true; this.g.say('OUT OF BREATH', 1600); } else if (this.spent && this.breath > .4) this.spent = false;
    if ((this.pantT -= dt) <= 0 && this.breath < .45) { this.pantT = .55 + this.breath * 1.3; if (!this.g.breathing?.lungs.on) this.g.audio.pant(1 - this.breath); if (this.spent) this.g.noise('pant'); }
  }
}

/* ===================== FLASHLIGHT ===================== */
class Flashlight {
  constructor(g) {
    this.g = g;
    this.on = true;
    this.battery = 1;
    this.sway = new THREE.Vector2();
    this.st = new THREE.Vector2();
    this.flk = 1;
    this.spot = new THREE.SpotLight(0xffefd2, 0, CFG.BEAM_RANGE, Math.PI / 6.2, .7, 1.25);
    this.spot.position.set(.24, -.26, .05);            // held low and to the side, so shadows swing
    this.spot.castShadow = true;
    this.spot.shadow.mapSize.set(1024, 1024);
    this.spot.shadow.camera.near = .12;
    this.spot.shadow.bias = -.0018; this.spot.shadow.normalBias = .02; this.spot.shadow.radius = 3;
    this.spot.map = Flashlight.cookie();
    this.burst = 0;
    this.target = new THREE.Object3D();
    this.target.position.set(0, 0, -1);
    this.spot.add(this.target);
    this.spot.target = this.target;
    this.fill = new THREE.PointLight(0xffe8bd, 0, 3, 2);
    g.camera.add(this.spot, this.fill);
    this.bar = $('bar').firstElementChild;
    this.pct = $('pct');
    this.dirW = new THREE.Vector3();
    this.tw = new THREE.Vector3();
    this.sw = new THREE.Vector3();
    this.to = new THREE.Vector3();
    this.msg = $('crank-msg');
    this._lastPct = -1;
    this._lastWinding = false;
  }
  /** A cheap torch: hot centre, dark ring, scratched lens. */
  static cookie() {
    const s = 256, c = document.createElement('canvas'); c.width = c.height = s;
    const g = c.getContext('2d'), q = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
    q.addColorStop(0, '#fff'); q.addColorStop(.2, '#fff6e2'); q.addColorStop(.4, '#c9bb9c'); q.addColorStop(.5, '#b7aa8e'); q.addColorStop(.6, '#bcae90'); q.addColorStop(.82, '#5d5546'); q.addColorStop(1, '#000');
    g.fillStyle = q; g.fillRect(0, 0, s, s);
    for (let i = 0; i < 26; i++) { g.strokeStyle = `rgba(0,0,0,${rnd(.02, .07)})`; g.lineWidth = rnd(1, 5); g.beginPath(); g.arc(s / 2 + rnd(-9, 9), s / 2 + rnd(-9, 9), rnd(20, 124), rnd(0, 6), rnd(6, 9)); g.stroke(); }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  }
  toggle() {
    if (this.g.dark) return;
    if (!this.on && this.battery <= 0) { this.g.say('BATTERY DEAD'); return; }
    this.on = !this.on;
    this.g.say(this.on ? 'FLASHLIGHT ON' : 'FLASHLIGHT OFF');
    this.g.audio.click();
  }
  update(dt) {
    const winding = this.g.player.winding && !this.g.dark && !this.g.stopped;
    if (winding) {
      this.battery = Math.min(1, this.battery + dt * CFG.CHARGE);
      this.g.audio.windTick();
    }
    if (winding !== this._lastWinding) {
      this.msg.style.display = winding ? 'inline-block' : 'none';
      this._lastWinding = winding;
    }
    if (this.on) {
      this.battery -= dt * CFG.DRAIN * this.g.rules.drain;
      if (this.battery <= 0) { this.battery = 0; this.on = false; this.g.blackout(); }
    }
    const p = this.g.player;
    this.st.set(p.moving ? Math.sin(p.bob) * .03 : 0, p.moving ? Math.cos(p.bob * 2) * .02 : 0);
    this.sway.lerp(this.st, Math.min(1, dt * 6));
    this.spot.rotation.set(this.sway.y, this.sway.x, 0);
    this.flk = this.battery < .18 && Math.random() < .08 ? rnd(.1, .6) : this.flk + (1 - this.flk) * .3;
    const k = this.on ? this.flk : 0;
    this.burst = Math.max(0, this.burst - dt * 3.2);
    const b = this.burst * this.burst;
    // The camcorder stops down when it is close to something, so a nearby wall doesn't burn out
    const c = this.g.camera.position; this.g.camera.getWorldDirection(FWD); let near = FWD.y < -.05 ? Math.min(6, (c.y - this.g.world.floorAt(c.x, c.z)) / -FWD.y) : 6;
    for (let q = .5; q < near; q += .5) if (this.g.world.blocked(c.x + FWD.x * q, c.z + FWD.z * q, false)) { near = q; break; }
    const m = this.g.monster; if (m?.active && !m.hidden) { V1.subVectors(m.pos, c).setY(0); const q = V1.length(); if (q < near && V1.dot(FWD) > q * .85) near = q; }
    this.stop = (this.stop ?? 1) + (clamp(near / 6, .16, 1) - (this.stop ?? 1)) * Math.min(1, dt * 5);
    this.spot.intensity = k * (66 + this.battery * 44) * this.stop + b * 160;
    this.fill.intensity = k * .35 + b * 14;
    this.fill.distance = b > .01 ? 14 : 3;

    // OPTIMIZATION: Avoid DOM layout updates unless rounded percentage changes
    const pctInt = Math.round(this.battery * 1000);
    if (pctInt !== this._lastPct) {
      this._lastPct = pctInt;
      this.bar.style.width = (pctInt * .1).toFixed(1) + '%';
      this.pct.textContent = Math.round(pctInt * .1) + '%'; const low = pctInt < 200; if (low !== this._low) { this._low = low; $('battery').classList.toggle('low', low); }
    }
  }
  /** Something put it out. It still works; it's just that it's off. */
  snuff() { if (!this.on || this.g.dark) return; this.on = false; this.g.audio.click(); this.g.audio.hiss(this.g.camera.position); }
  hits(p) {
    if (!this.on || this.spot.intensity < .5) return false;
    const c = this.g.camera.position;
    this.target.getWorldPosition(this.tw);
    this.spot.getWorldPosition(this.sw);
    this.dirW.subVectors(this.tw, this.sw).normalize();
    this.to.subVectors(p, c);
    const d = this.to.length();
    if (d > CFG.BEAM_RANGE || d < .01) return false;
    const ang = CFG.BEAM_ANGLE + Math.min(.35, .6 / d);
    return this.to.multiplyScalar(1 / d).dot(this.dirW) > Math.cos(ang) && this.g.world.los(c.x, c.z, p.x, p.z);
  }
}

/* ===================== MONSTER BASE ===================== */
class Monster {
  constructor(g) {
    this.g = g;
    this.group = new THREE.Group();
    g.scene.add(this.group);
    this.pos = this.group.position;
    this.active = false;
    this.mode = 'stalk';
    this.respawn = 7;
    this.path = [];
    this.t = Math.random() * 10;
    this.stride = 0;

    const N = CFG.SIZE * CFG.SIZE;
    this.prev = new Int32Array(N);
    this.q = new Int32Array(N);
    this.distMap = new Int32Array(N);
    this.dep = new Int32Array(N);

    this.dir = new THREE.Vector3(0, 0, 1);
    this.lastGoo = new THREE.Vector3();
    this.target = null;
    this.U = { uWarp: { value: 1 }, uShudder: { value: 0 }, uMelt: { value: 0 }, uHuman: { value: 0 } };
    this.buildBody();

    this.straightT = 0; this.straightLen = 0; this.lastYaw = 0;
    this.lureT = rnd(20, 40); this.freeze = 0; this.blood = 0; this.pathT = 0; this.spinT = 0;
    this._neckSnap = 0; this._neckTimer = 0;
    this.group.visible = false;
    this.reset();
  }

  buildBody() {
    const lite = !!this.g.player?.isMobileDevice;
    this.rig = new GlooRig(this.U, { lite });
    this.body = this.rig.root;
    this.group.add(this.body);
    for (const k of ['torsoPivot', 'headBone', 'jaw', 'arms', 'legs', 'eyes', 'eyeMat', 'form']) this[k] = this.rig[k];
    this.strands = new GlueStrands(this.g.scene, lite ? 8 : 16);
    this.drips = new GlueDrips(this.g.scene, lite ? 18 : 40);
    this.rig.inhabit(this.g.scene, this.strands, this.drips);
    // Sounds follow the hands and feet themselves, one by one, from wherever each of them is (gloo-foley.js)
    this.rig.onTouch = (l, on, hard, at) => this.g.foley?.contact(l, on, hard, at || l.W);
    this.rig.onLift = (l, on, at) => this.g.foley?.leave(l, on, at || l.W);
    this.rig.onLand = v => { if (!this.hidden) this.g.foley?.land(this.pos, clamp(v / 7, .5, 1.2)); };
    // Ordinary shoes, on a deck, by somebody who weighs what a person weighs
    this.rig.passenger.feet.onLand = (f, hard) => { const d = this.dist(); if (d < 24 && this.form.human > .5 && this.group.visible && !this.hidden) this.playMimic?.(this.g.audio, V1.set(f.x, this.pos.y, f.z), d, hard); };
    const fwd = new THREE.Vector3(0, 0, 1), upw = new THREE.Vector3(0, 1, 0), at = new THREE.Vector3();
    this.rig.onSplat = q => {
      this.rig.residue.lay(at.set(q.x, this.g.world.treadAt(q.x, q.z), q.z), upw, fwd.set(rnd(-1, 1), 0, rnd(-1, 1)), q.r * rnd(8, 12), q.r * rnd(8, 12), 0, rnd(7, 13));
      if (q.r > .009 && Math.random() < .3) this.g.audio?.drip?.(q);
    };
    this.want = { melt: 0, ceil: 0, crawl: 0, human: 0, wall: 0 };                       // wall: which side, -1 or 1, or neither
    this.hushed = this.gently = false;                                                  // not a sound out of any of it; and coming down by the wall instead of letting go
    this.dripT = 0; this.headTwist = 0; this.disturbsLights = true;
  }
  /** Drop every special shape at once and stand up straight. */
  clearForm() {
    Object.assign(this.want, { melt: 0, ceil: 0, crawl: 0, human: 0, wall: 0 }); this.hushed = this.gently = false;
    this.headTwist = this.note = 0; this.rig.neutral(); this.strands.hide();
  }

  reset() {
    this.active = false;
    this.group.visible = false;
    this.mode = 'stalk';
    this.respawn = rnd(6, 11);
    this.path.length = 0; this.hidden = false; this.silent = false;
    this.lingerT = 0; this.lingerAcc = 0; this.pooled = false; this.travelling = false; this.peeking = false;
    this.seenT = 0; this.litT = 0; this.lostT = 0; this.agonyT = 0; this.pathT = 0; this.floodT = 0;
    this.dartCD = 4; this.peekCD = 15; this.speed = 0; this.freeze = 0; this.spinT = 0;
    this.straightLen = 0; this.straightT = 0;
    this.clearForm(); this.disturbsLights = true;
    $('danger').style.opacity = 0;
  }

  dist() {
    const c = this.g.camera.position;
    return Math.hypot(this.pos.x - c.x, this.pos.z - c.z);
  }

  openCount(x, y) {
    const w = this.g.world, n = w.n, id = x * n + y;
    let k = 0;
    for (let i = 0; i < 4; i++) {
      const X = x + DIRS[i][0], Y = y + DIRS[i][1];
      if (X >= 0 && Y >= 0 && X < n && Y < n && w.goes(id, X * n + Y, i)) k++;
    }
    return k;
  }

  flood(cx, cy) {
    const w = this.g.world, n = w.n, D = this.distMap, q = this.q;
    D.fill(-1);
    let h = 0, t = 0;
    const s = cx * n + cy;
    D[s] = 0; q[t++] = s;
    while (h < t) {
      const id = q[h++], x = (id / n) | 0, y = id % n, nextD = D[id] + 1;
      for (let i = 0; i < 4; i++) {
        const X = x + DIRS[i][0], Y = y + DIRS[i][1];
        if (X < 0 || Y < 0 || X >= n || Y >= n) continue;
        const k = X * n + Y;
        if (D[k] === -1 && w.goes(id, k, i)) { D[k] = nextD; q[t++] = k; }
      }
    }
  }

  search(maxDepth, score, avoid = 0) {
    const w = this.g.world, n = w.n, prev = this.prev, q = this.q, dep = this.dep, D = this.distMap;
    const mx = Math.round(this.pos.x / CFG.CELL), my = Math.round(this.pos.z / CFG.CELL);
    prev.fill(-1);
    const s = mx * n + my;
    let h = 0, t = 0, best = -1, bestS = -Infinity;
    q[t++] = s; prev[s] = s; dep[s] = 0;
    while (h < t) {
      const id = q[h++], x = (id / n) | 0, y = id % n, curDep = dep[id];
      if (id !== s) {
        const sc = score(id, curDep, x * CFG.CELL, y * CFG.CELL);
        if (sc > bestS) { bestS = sc; best = id; }
      }
      if (curDep >= maxDepth) continue;
      const nextDep = curDep + 1;
      for (let i = 0; i < 4; i++) {
        const X = x + DIRS[i][0], Y = y + DIRS[i][1];
        if (X < 0 || Y < 0 || X >= n || Y >= n) continue;
        const k = X * n + Y;
        if (prev[k] === -1 && w.goes(id, k, i) && !(avoid && D[k] >= 0 && D[k] < avoid)) {
          prev[k] = id; dep[k] = nextDep; q[t++] = k;
        }
      }
    }
    this.path.length = 0;
    if (best < 0 || bestS === -Infinity) return false;
    let cur = best;
    while (cur !== s) { this.path.push(cur); cur = prev[cur]; }
    this.path.reverse();
    return true;
  }

  stepBy(dx, dz) {
    const w = this.g.world, p = this.pos, l = Math.hypot(dx, dz);
    if (l < 1e-5) return;
    if (!w.collides(p.x + dx, p.z, .2)) p.x += dx;
    if (!w.collides(p.x, p.z + dz, .2)) p.z += dz;
    p.y = w.floorAt(p.x, p.z);
    const invL = 1 / l;
    this.dir.x += (dx * invL - this.dir.x) * .25;
    this.dir.z += (dz * invL - this.dir.z) * .25;
    this.dir.normalize();
  }

  animate(dt, lit, d) {
    const g = this.g, c = g.camera.position, f = this.form, w = this.want, rig = this.rig;
    this.t += dt;
    const agony = this.freeze > 0 && !this._staring, chasing = this.mode === 'CHASE', fast = this.speed > 4;

    // Ease between shapes. Melting is quick going down and slow, wet work coming back up.
    const ease = (k, up, down) => { const q = w[k] - f[k]; f[k] += clamp(q, -dt * down, dt * up); };
    // It can only hang where there is something to hang from
    const W = g.world, deck = this.pos.y = W.floorAt(this.pos.x, this.pos.z), over = W.ceilAt(this.pos.x, this.pos.z) - deck; if (over < 5) this.ceilH = over; else w.ceil = 0; this.ceilH ||= CFG.WALL_H;
    // A beam, a sign or the lip of a taller room and it has to come down the wall, go under, and climb again on the far side
    const hang = w.ceil > 0 && g.world.canHang(this.pos.x, this.pos.z, this.dir.x, this.dir.z, this.speed > .2 ? .9 + this.speed * .5 : .2) && (f.ceil > 0 || this.hidden || !rig.nearWall || rig.nearWall(g.world));
    // Stairs it does on its hands. It has seen how people do it and it can see no reason to
    const steps = f.human < .5 && f.melt < .4 && (W.stairsAt(this.pos.x, this.pos.z) || this.speed > .3 && W.stairsAt(this.pos.x + this.dir.x * 1.5, this.pos.z + this.dir.z * 1.5)), low = w.crawl; if (steps) w.crawl = 1;
    ease('melt', .95, .62); { const q = (hang ? w.ceil : 0) - f.ceil; f.ceil += clamp(q, -dt * 3.4, dt * 1.5); } ease('crawl', steps ? 3.6 : 2.4, 1.8); w.crawl = low; ease('human', 9, 1.1);

    const yaw = Math.atan2(this.dir.x, this.dir.z);
    let dy = yaw - this.group.rotation.y;
    dy = Math.atan2(Math.sin(dy), Math.cos(dy));
    const most = f.human > .5 ? dt * 2.7 : 9; this.group.rotation.y += clamp(dy * Math.min(1, dt * (fast ? 12 : 4)), -most, most);

    this.U.uWarp.value += ((chasing ? 2 : fast ? 1.5 : .7) - this.U.uWarp.value) * Math.min(1, dt * 4);
    this.U.uShudder.value += ((agony ? 1 : lit && d < 9 ? .3 : 0) - this.U.uShudder.value) * Math.min(1, dt * 10);
    if ((this._neckTimer -= dt) <= 0) {
      this._neckTimer = chasing ? rnd(.15, .5) : rnd(1.4, 5);
      this._neckSnap = Math.random() < (chasing || lit || this._staring ? .6 : .2) ? rnd(-.95, .95) : 0;
    }
    // Everything below only watches: the body works out for itself how to look like it is doing this
    const shown = this.group.visible && !this.hidden; this.body.visible = shown;
    const face0 = this.headBone.getWorldPosition(V2), rel = Math.atan2(c.x - this.pos.x, c.z - this.pos.z) - this.group.rotation.y;
    rig.pose(dt, {
      speed: this.speed, reach: chasing ? clamp((9 - d) / 6.5, .2, 1.1) : this.peeking ? .5 : 0, mode: this.mode, peeking: this.peeking,
      lit: lit && d < 14, agony, chasing, H: this.ceilH, world: g.world, shown, drop: w.ceil <= 0 && !this.gently, wall: w.wall, lean: g.performanceMode,
      jaw: chasing ? .75 + .3 * Math.sin(this.t * 17) : agony ? 1.1 : lit ? .42 : .06 + .05 * Math.sin(this.t * 1.3),
      headRoll: this._neckSnap, headYaw: this._headYaw || 0, lookYaw: Math.atan2(Math.sin(rel), Math.cos(rel)), lookPitch: d < 15 && this._headYaw ? Math.atan2(face0.y - c.y, Math.max(1, d)) : 0,
      snap: this.headTwist > 0, near: d, act: this.rigAct, still: !!(this.frozenPose || this.headTwist),
      sea: g.sea, note: this.note || 0, cam: this.rigAct === 'copy' ? [Math.atan2(FWD.x, FWD.z), Math.asin(clamp(FWD.y, -1, 1))] : null
    });

    V1.set(c.x, c.y - .05, c.z);
    rig.updateEyes(dt, V1, { alert: chasing ? 1 : lit ? .7 : .25, glow: chasing ? .22 : lit ? .1 : .05 });
    // Two pinpricks when it is too dark to see the rest
    const face = this.headBone.getWorldPosition(V2), shade = 1 - clamp(g.world.lightAt(this.pos.x, this.pos.z) * 1.6, 0, 1);
    this.headBone.getWorldDirection(V3);
    const facing = V3.dot(V1.sub(face).normalize());
    const eye = f.melt < .5 && f.human < .5 && facing > .3 ? (chasing ? .7 : lit ? .5 : .3) * (.35 + .65 * shade) * (Math.sin(this.t * .9) > .985 ? .05 : 1) : 0;
    this.eyeMat.opacity += (eye * clamp((40 - d) / 18, 0, 1) - this.eyeMat.opacity) * Math.min(1, dt * 6);
    for (const e of this.eyes) { e.visible = this.eyeMat.opacity > .01; e.scale.setScalar(.045 + d * .0042); }

    if (shown && !this.hushed && f.ceil > .5 && d < 20 && (this.dripT -= dt) <= 0) {
      this.dripT = rnd(.15, .6); const a = this.arms[Math.random() * 4 | 0].hand; a.getWorldPosition(V1); this.drips.spawn(V1.x, V1.y - .1, V1.z);
    }
    // It drinks the light around it
    SHARED.uEater.value.set(this.pos.x, this.pos.y + 1.1, this.pos.z, shown ? (chasing ? .72 : .5) * (1 - f.human * .8) * (1 - f.melt * .6) : 0);
  }
}

/* ===================== SPATIAL WEB AUDIO ===================== */
class Audio {
  constructor(g) {
    this.g = g;
    this.ctx = null;
    this.stepT = 0;
    this.R = new THREE.Vector3();
    this.F = new THREE.Vector3();
    this.ir = {};
    this.roomAmt = .3;
    this.powerOut = false;
    this._lastCellX = -1;
    this._lastCellY = -1;
    this._cachedOpen = 0;
  }
  init() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const x = this.ctx = new (window.AudioContext || window.webkitAudioContext)(), now = x.currentTime;
    this.master = x.createGain(); this.master.gain.value = 0;
    // Everything at once must be loud, not broken: peaks are held just under full scale
    const lim = x.createDynamicsCompressor(), trim = x.createGain(); lim.threshold.value = -5; lim.knee.value = 3; lim.ratio.value = 20; lim.attack.value = .002; lim.release.value = .16; trim.gain.value = .74;
    // Your own ears: wide open, except for a while after something has happened to them (deafen)
    this.ear = x.createBiquadFilter(); this.ear.type = 'lowpass'; this.ear.frequency.value = 20000; this.ear.Q.value = .3; this.master.connect(this.ear); this.ear.connect(lim); lim.connect(trim);
    // The last thing before the speaker. Untouched up to four fifths of full scale and bent over after that, so nothing that gets past the limiter can ever break up
    const guard = x.createWaveShaper(), gc = new Float32Array(2049); for (let i = 0; i < gc.length; i++) { const v = i / 1024 - 1, a = Math.abs(v); gc[i] = Math.sign(v) * (a < .8 ? a : .8 + .15 * Math.tanh((a - .8) / .15)); } guard.curve = gc; trim.connect(guard);
    // What it does to you has a way out of its own: pressed together before it is let out, and not held back by whatever is holding back everything else (hold)
    const squeeze = x.createDynamicsCompressor(); squeeze.threshold.value = -16; squeeze.knee.value = 8; squeeze.ratio.value = 5; squeeze.attack.value = .004; squeeze.release.value = .11;
    this.fright = x.createGain(); this.fright.connect(squeeze); this.dread = x.createGain(); this.dread.gain.value = this.scare(); squeeze.connect(this.dread); this.dread.connect(lim);          // how loud comes after the squeeze: before it, the squeeze would only make it up again
    this.vol = x.createGain(); this.vol.gain.value = this.volumes?.[0] ?? 1; guard.connect(this.vol); this.vol.connect(x.destination); this.out = trim;
    this.bed = x.createGain(); this.bed.gain.value = this.volumes?.[1] ?? 1; this.under = x.createGain(); this.bed.connect(this.under); this.under.connect(this.master);            // under: held down by director.js while something is over you. engine, lamps and sea: the setting for them is apart from what the ship does to them
    this.master.gain.linearRampToValueAtTime(.9, now + 3);
    const filt = x.createBiquadFilter(); filt.type = 'lowpass'; filt.frequency.value = 190; filt.Q.value = 3;
    this.hum = x.createGain(); this.hum.gain.value = .15; filt.connect(this.hum); this.hum.connect(this.bed);
    const lfo = x.createOscillator(); lfo.frequency.value = .13;
    const lg = x.createGain(); lg.gain.value = 45; lfo.connect(lg); lg.connect(filt.frequency); lfo.start();
    [36.7, 73.6, 110.9].forEach((f, i) => {
      const o = x.createOscillator(); o.type = i ? 'triangle' : 'sawtooth'; o.frequency.value = f; o.detune.value = (i - 1) * 6;
      const gg = x.createGain(); gg.gain.value = .5 / (i + 1); o.connect(gg); gg.connect(filt); o.start();
    });
    const b = x.createOscillator(); b.type = 'square'; b.frequency.value = 120;
    this.buzz = x.createGain(); this.buzz.gain.value = .0025; b.connect(this.buzz); this.buzz.connect(this.bed); b.start();
    this.verbGain = x.createGain(); this.verbGain.gain.value = 1; this.verbGain.connect(this.master);
    this.verb = x.createConvolver(); this.verbSend = x.createGain(); this.verbSend.gain.value = .5;
    this.verb.connect(this.verbSend); this.verbSend.connect(this.master);
    this.ir.hall = this.impulse(2.6, 3.2); this.ir.room = this.impulse(1.1, 5.2); this.verb.buffer = this.ir.hall;
    const len = x.sampleRate * .5 | 0; this.noise = x.createBuffer(1, len, x.sampleRate);
    const d = this.noise.getChannelData(0); for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    const sl = x.sampleRate * .18 | 0; this.stepBuf = x.createBuffer(1, sl, x.sampleRate);
    const s = this.stepBuf.getChannelData(0); for (let i = 0; i < sl; i++) s[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / sl, 3);

    // Diesel throb: two shafts slightly out of step
    for (const [f, a] of [[1.83, .05], [2.01, .04]]) { const o = x.createOscillator(), q = x.createGain(); o.frequency.value = f; q.gain.value = a; o.connect(q); q.connect(this.hum.gain); o.start(); }
    // Sea against the hull. Unlike the engine, this never stops
    const N = x.sampleRate * 6 | 0, brown = x.createBuffer(1, N, x.sampleRate), bd = brown.getChannelData(0);
    for (let i = 0, v = 0; i < N; i++) { v = (v + (Math.random() * 2 - 1) * .04) / 1.012; bd[i] = v * 2.6; }
    for (let i = 0; i < 4000; i++) bd[i] = bd[i] * (i / 4000) + bd[N - 4000 + i] * (1 - i / 4000);
    const sea = x.createBufferSource(); sea.buffer = brown; sea.loop = true; sea.loopEnd = (N - 4000) / x.sampleRate;
    this.sea = x.createGain(); this.sea.gain.value = .16; const sf = x.createBiquadFilter(); sf.type = 'lowpass'; sf.frequency.value = 420;
    const swell = x.createOscillator(), sg = x.createGain(); swell.frequency.value = .11; sg.gain.value = .07; swell.connect(sg); sg.connect(this.sea.gain); swell.start();
    sea.connect(sf); sf.connect(this.sea); this.sea.connect(this.bed); sea.start();
    // The wet breathing that follows the thing around
    const gs = x.createBufferSource(); gs.buffer = brown; gs.loop = true; gs.playbackRate.value = .8;
    this.gurF = x.createBiquadFilter(); this.gurF.type = 'bandpass'; this.gurF.frequency.value = 240; this.gurF.Q.value = 7;
    for (const [f, a] of [[3.7, 110], [.61, 90], [9.3, 45]]) { const o = x.createOscillator(), q = x.createGain(); o.frequency.value = f; q.gain.value = a; o.connect(q); q.connect(this.gurF.frequency); o.start(); }
    this.gur = x.createGain(); this.gur.gain.value = 0; this.gurP = x.createStereoPanner();
    gs.connect(this.gurF); this.gurF.connect(this.gur); this.gur.connect(this.gurP); this.gurP.connect(this.master); gs.start();
  }
  /** The whole ship holds its breath, down to `to`, for `len` seconds or until it is let go. What is on the fright bus is not part of the ship. */
  hold(to = .03, len = 0, fade = .05) { if (!this.ctx || this.powerOut) return; const p = this.master.gain, t = this.ctx.currentTime; p.cancelScheduledValues(t); p.setTargetAtTime(to, t, fade / 3); if (len) p.setTargetAtTime(.9, t + len, .012); this.held = !len; }
  letGo(fade = .01) { if (!this.ctx || !this.held) return; this.held = false; const p = this.master.gain, t = this.ctx.currentTime; p.cancelScheduledValues(t); p.setTargetAtTime(.9, t, fade); }
  /** Everything as if through a wall, and slowly back. */
  deafen(hz = 420, secs = 6) { if (!this.ctx) return; const p = this.ear.frequency, t = this.ctx.currentTime; p.cancelScheduledValues(t); p.setValueAtTime(hz, t); p.setValueAtTime(hz, t + secs * .2); p.exponentialRampToValueAtTime(20000, t + secs); }
  undeafen() { if (!this.ctx) return; const p = this.ear.frequency, t = this.ctx.currentTime; p.cancelScheduledValues(t); p.setTargetAtTime(20000, t, .1); }
  /** Everything, the engine and the sea by themselves, and what it does to you by itself. 0..1 each. */
  /** The makeup for what the squeeze takes out, times what you asked for. soft: no sudden loud sounds. */
  scare() { const v = this.volumes; return (v?.[2] ?? 1) * (v?.[3] ? .5 : 1.75); }
  volume(all, bed, fright = 1, soft = false) { this.volumes = [all, bed, fright, soft]; if (!this.ctx) return; const t = this.ctx.currentTime; this.dread.gain.setTargetAtTime(this.scare(), t, .04); this.vol.gain.setTargetAtTime(all, t, .04); this.bed.gain.setTargetAtTime(bed, t, .04); }
  /** Glue letting go of a floor. */
  squelch(pos, d, amt = 1) {
    if (!this.ctx) return;
    const x = this.ctx, t = x.currentTime, dur = rnd(.14, .3), s = x.createBufferSource(), bp = x.createBiquadFilter(), g = x.createGain();
    s.buffer = this.noise; s.playbackRate.value = rnd(.5, .9); bp.type = 'bandpass'; bp.Q.value = 3.5;
    const up = Math.random() < .5; bp.frequency.setValueAtTime(up ? 260 : 1100, t); bp.frequency.exponentialRampToValueAtTime(up ? 1300 : 220, t + dur);
    g.gain.setValueAtTime(.0001, t); g.gain.linearRampToValueAtTime(.7 * amt, t + .03);
    for (let i = 1; i < 5; i++) g.gain.linearRampToValueAtTime((i % 2 ? .12 : .5) * amt * (1 - i / 6), t + .03 + (dur - .03) * i / 5);
    g.gain.linearRampToValueAtTime(0, t + dur);
    s.connect(bp); bp.connect(g); this.spatial(g, pos, 1, d); s.start(t); s.stop(t + dur + .02);
  }
  /** Your own breath, when you have run too far. */
  pant(amt = 1) {
    if (!this.ctx) return; const x = this.ctx, t = x.currentTime, s = x.createBufferSource(), bp = x.createBiquadFilter(), g = x.createGain(), out = (this._pant = !this._pant), d = out ? .34 : .26;
    s.buffer = this.noise; s.playbackRate.value = rnd(.9, 1.1); bp.type = 'bandpass'; bp.Q.value = 1.1; bp.frequency.setValueAtTime(out ? 900 : 1500, t); bp.frequency.linearRampToValueAtTime(out ? 520 : 1900, t + d);
    g.gain.setValueAtTime(.0001, t); g.gain.linearRampToValueAtTime(.11 * amt, t + d * .35); g.gain.linearRampToValueAtTime(.0001, t + d); s.connect(bp); bp.connect(g); this.routeGain(g, false); s.start(t); s.stop(t + d + .02);
  }
  drip(pos) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime, f = rnd(700, 1300), o = this.tone(f, .07, .05, 'sine', pos);
    if (o) o.frequency.exponentialRampToValueAtTime(f * 1.9, t + .05);
  }
  /** Something heavy landing in shallow water. */
  splash(pos = null, amt = .5) {
    if (!this.ctx) return;
    const x = this.ctx, t = x.currentTime, s = x.createBufferSource(), bp = x.createBiquadFilter(), g = x.createGain();
    s.buffer = this.noise; bp.type = 'bandpass'; bp.Q.value = .7; bp.frequency.setValueAtTime(rnd(900, 1500), t); bp.frequency.exponentialRampToValueAtTime(420, t + .28);
    g.gain.setValueAtTime(.0001, t); g.gain.linearRampToValueAtTime(.3 * amt, t + .02); g.gain.exponentialRampToValueAtTime(.0001, t + .32);
    s.connect(bp); bp.connect(g); pos ? this.spatial(g, pos, 1) : this.routeGain(g, true, .2); s.start(t); s.stop(t + .35);
  }
  /** Steel complaining. */
  creak(pos = null, amt = 1) {
    if (!this.ctx) return;
    const x = this.ctx, t = x.currentTime, dur = rnd(1.4, 3.2), o = x.createOscillator(), bp = x.createBiquadFilter(), g = x.createGain();
    o.type = 'sawtooth'; let f = rnd(48, 95); o.frequency.setValueAtTime(f, t);
    for (let i = 1; i <= 9; i++) { f = clamp(f * rnd(.86, 1.17), 38, 150); o.frequency.linearRampToValueAtTime(f, t + dur * i / 9); }
    bp.type = 'bandpass'; bp.Q.value = 9; bp.frequency.setValueAtTime(rnd(260, 480), t); bp.frequency.linearRampToValueAtTime(rnd(300, 760), t + dur);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.16 * amt, t + dur * .3); g.gain.linearRampToValueAtTime(.05 * amt, t + dur * .6); g.gain.linearRampToValueAtTime(.12 * amt, t + dur * .75); g.gain.linearRampToValueAtTime(0, t + dur);
    o.connect(bp); bp.connect(g); pos ? this.spatial(g, pos, 1) : this.routeGain(g, true, .6); o.start(t); o.stop(t + dur + .05);
  }
  /** A bell telephone, two rings at a time. */
  ring(pos) {
    if (!this.ctx || this.powerOut) return; const x = this.ctx, t = x.currentTime, g = x.createGain(), am = x.createGain(), l = x.createOscillator(), lg = x.createGain(); g.gain.setValueAtTime(0, t);
    for (const a of [0, 1]) { g.gain.setValueAtTime(0, t + a); g.gain.linearRampToValueAtTime(.17, t + a + .01); g.gain.setValueAtTime(.17, t + a + .7); g.gain.exponentialRampToValueAtTime(.0004, t + a + .98); }
    am.gain.value = .55; l.type = 'square'; l.frequency.value = 21; lg.gain.value = .45; l.connect(lg); lg.connect(am.gain); l.start(t); l.stop(t + 2);
    for (const [f, v] of [[1180, .5], [1492, .4], [2710, .22], [3960, .12]]) { const o = x.createOscillator(), q = x.createGain(); o.frequency.value = f * (1 - this.g.stage * .12); q.gain.value = v; o.connect(q); q.connect(am); o.start(t); o.stop(t + 2); }
    am.connect(g); this.spatial(g, pos, 1);
  }
  /** The tannoy's three notes. They drift flat as the crossing goes on. */
  chime(stage = 0) {
    if (!this.ctx || this.powerOut) return;
    const x = this.ctx, t = x.currentTime, k = 1 - stage * .28;
    [[659, 0], [523, .55], [587, 1.1]].forEach(([f, at], i) => {
      const o = x.createOscillator(), g = x.createGain(); o.type = 'triangle'; o.frequency.setValueAtTime(f * k, t + at); if (stage > .4) o.frequency.linearRampToValueAtTime(f * k * (1 - stage * .06 * (i + 1)), t + at + 1.3);
      g.gain.setValueAtTime(0, t + at); g.gain.linearRampToValueAtTime(.07, t + at + .01); g.gain.exponentialRampToValueAtTime(.0001, t + at + 1.4);
      o.connect(g); this.routeGain(g, true, .7); o.start(t + at); o.stop(t + at + 1.5);
    });
  }
  impulse(T, decay) {
    const x = this.ctx, N = x.sampleRate * T | 0, b = x.createBuffer(2, N, x.sampleRate);
    for (let c = 0; c < 2; c++) {
      const d = b.getChannelData(c);
      for (let i = 0; i < N; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / N, decay) * .6;
      for (let i = 0; i < Math.min(80, N); i++) d[i] = Math.random() * 2 - 1;
    }
    return b;
  }
  routeGain(node, useReverb, reverbGain = .4) {
    if (!useReverb || this.powerOut) { node.connect(this.master); return; }
    node.connect(this.master);
    const tap = this.ctx.createGain(); tap.gain.value = reverbGain; node.connect(tap); tap.connect(this.verb);
  }
  spatial(node, pos, gain, dist) {
    const x = this.ctx, c = this.g.camera;
    c.getWorldDirection(this.F);
    this.R.set(-this.F.z, 0, this.F.x).normalize();
    const dx = pos.x - c.position.x, dz = pos.z - c.position.z, d = dist ?? Math.hypot(dx, dz), inv = 1 / Math.max(d, .001);
    const pan = clamp((dx * this.R.x + dz * this.R.z) * inv, -1, 1) * .9, front = (dx * this.F.x + dz * this.F.z) * inv;
    const lp = x.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = clamp(2400 / (1 + d * .25), 180, 2400) * (front < -.3 ? .6 : 1);
    const gn = x.createGain(); gn.gain.value = gain / (1 + d * d * .02);
    const p = x.createStereoPanner(); p.pan.value = pan;
    node.connect(lp); lp.connect(gn); gn.connect(p);
    this.routeGain(p, !this.powerOut, clamp(this.roomAmt, .1, .6));
  }
  tone(f, dur, gain = .05, type = 'sine', pos = null) {
    if (!this.ctx) return null;
    const x = this.ctx, t = x.currentTime, o = x.createOscillator(), g = x.createGain();
    o.type = type; o.frequency.setValueAtTime(f, t);
    g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(.0001, t + dur);
    o.connect(g);
    pos ? this.spatial(g, pos, 1) : this.routeGain(g, !this.powerOut, .25);
    o.start(t); o.stop(t + dur + .05);
    return o;
  }
  click() { this.tone(950, .035, .03, 'square'); }
  windTick() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    if (t - (this.lastWind || 0) < .15) return;
    this.lastWind = t;
    this.tone(rnd(300, 400), .05, .02, 'square');
  }
  footstep() {
    if (!this.ctx) return;
    const x = this.ctx, t = x.currentTime, s = x.createBufferSource(), f = x.createBiquadFilter(), g = x.createGain();
    s.buffer = this.stepBuf; s.playbackRate.value = rnd(.85, 1.15);
    f.type = 'lowpass'; f.frequency.value = rnd(650, 950);
    g.gain.setValueAtTime(rnd(.2, .3), t);
    g.gain.exponentialRampToValueAtTime(.0001, t + .2);
    s.connect(f); f.connect(g);
    this.routeGain(g, !this.powerOut, clamp(this.roomAmt, .1, .55));
    s.start(t); s.stop(t + .22);
    const wet = SHARED.uWater.value * (this.g.camera.position.y < 2 ? 1 : 0), at = this.g.camera.position; if (this.g.world.zoneAt(at.x, at.z) === 6) this.tread(at.y > 2 || this.g.world.stairsAt(at.x, at.z)); if (wet > .08) this.splash(null, .25 + wet * .6);
  }
  /** Boots on open steel. up: with nothing under it but more steel. */
  tread(up, pos, d = 0) {
    const x = this.ctx; if (!x) return; const t = x.currentTime, g = x.createGain(), k = up ? 1 : .35; g.gain.value = .09 * k; if (pos) { const s = x.createGain(); s.connect(g); this.spatial(g, pos, .8, d); this._tread(s, t, k); return; }
    this.routeGain(g, !this.powerOut, .4); this._tread(g, t, k);
  }
  _tread(out, t, k) { const x = this.ctx, base = rnd(190, 240); for (const [m, a, len] of [[1, 1, .16], [2.76, .6, .3 * k], [5.4, .34, .22 * k], [8.93, .16, .12]]) { const o = x.createOscillator(), e = x.createGain(); o.type = 'triangle'; o.frequency.value = base * m * rnd(.985, 1.015); e.gain.setValueAtTime(a, t); e.gain.exponentialRampToValueAtTime(.0004, t + len + .02); o.connect(e); e.connect(out); o.start(t); o.stop(t + len + .04); } }
  monsterStep(pos, d) {
    if (!this.ctx) return; if (this.g.world.zoneAt(pos.x, pos.z) === 6) this.tread(pos.y > .4, pos, d);
    const x = this.ctx, s = x.createBufferSource();
    s.buffer = this.stepBuf; s.playbackRate.value = rnd(.5, .75);
    this.spatial(s, pos, .9, d); s.start();
    const t = x.currentTime, o = x.createOscillator(), g = x.createGain();
    o.frequency.setValueAtTime(rnd(48, 62), t); o.frequency.exponentialRampToValueAtTime(30, t + .2);
    g.gain.setValueAtTime(.35, t); g.gain.exponentialRampToValueAtTime(.0001, t + .25);
    o.connect(g); this.spatial(g, pos, 1, d); o.start(t); o.stop(t + .3);
    this.squelch(pos, d, rnd(.5, 1));
    if (SHARED.uWater.value > .1) this.splash(pos, .8);
  }
  whisper(pos, d) {
    if (!this.ctx) return;
    const x = this.ctx, t = x.currentTime, s = x.createBufferSource(), bp = x.createBiquadFilter(), g = x.createGain(), dur = rnd(.9, 1.8);
    s.buffer = this.noise; s.loop = true;
    bp.type = 'bandpass'; bp.frequency.setValueAtTime(rnd(500, 900), t); bp.frequency.linearRampToValueAtTime(rnd(1200, 2000), t + dur); bp.Q.value = 4;
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.18, t + dur * .4); g.gain.linearRampToValueAtTime(0, t + dur);
    s.connect(bp); bp.connect(g); this.spatial(g, pos, 1, d); s.start(t); s.stop(t + dur + .05);
  }
  shriek(pos) {
    if (!this.ctx) return;
    const o = this.tone(rnd(170, 230), .6, .12, 'sawtooth', pos);
    if (o) o.frequency.exponentialRampToValueAtTime(60, this.ctx.currentTime + .6);
  }
  screech(pos) {
    if (!this.ctx) return;
    const x = this.ctx, t = x.currentTime;
    for (const f of [rnd(900, 1200), rnd(1300, 1700)]) {
      const o = this.tone(f, .75, .07, 'sawtooth', pos);
      if (o) {
        o.frequency.linearRampToValueAtTime(f * .55, t + .7);
        const l = x.createOscillator(), lg = x.createGain();
        l.frequency.value = rnd(28, 40); lg.gain.value = f * .08;
        l.connect(lg); lg.connect(o.frequency); l.start(t); l.stop(t + .8);
      }
    }
    const s = x.createBufferSource(), bp = x.createBiquadFilter(), g = x.createGain();
    s.buffer = this.noise; bp.type = 'bandpass'; bp.frequency.value = 2600; bp.Q.value = 2;
    g.gain.setValueAtTime(.3, t); g.gain.exponentialRampToValueAtTime(.0001, t + .6);
    s.connect(bp); bp.connect(g); this.spatial(g, pos, 1); s.start(t); s.stop(t + .65);
  }
  roar(pos) {
    if (!this.ctx) return;
    const x = this.ctx, t = x.currentTime;
    const o = this.tone(rnd(85, 110), 1.3, .22, 'sawtooth', pos);
    if (o) { o.frequency.setValueAtTime(rnd(140, 170), t + .08); o.frequency.exponentialRampToValueAtTime(38, t + 1.25); }
    this.tone(rnd(55, 62), 1.3, .2, 'square', pos);
    const s = x.createBufferSource(), lp = x.createBiquadFilter(), g = x.createGain();
    s.buffer = this.noise; s.loop = true;
    lp.type = 'lowpass'; lp.frequency.setValueAtTime(1400, t); lp.frequency.exponentialRampToValueAtTime(200, t + 1.2);
    g.gain.setValueAtTime(.45, t); g.gain.exponentialRampToValueAtTime(.0001, t + 1.25);
    s.connect(lp); lp.connect(g); this.spatial(g, pos, 1); s.start(t); s.stop(t + 1.3);
  }
  whoosh(pos) {
    if (!this.ctx) return;
    const x = this.ctx, t = x.currentTime, s = x.createBufferSource(), bp = x.createBiquadFilter(), g = x.createGain();
    s.buffer = this.noise; s.loop = true;
    bp.type = 'bandpass'; bp.Q.value = 1.2; bp.frequency.setValueAtTime(300, t);
    bp.frequency.exponentialRampToValueAtTime(1800, t + .25); bp.frequency.exponentialRampToValueAtTime(400, t + .5);
    g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(.35, t + .15); g.gain.exponentialRampToValueAtTime(.0001, t + .55);
    s.connect(bp); bp.connect(g); this.spatial(g, pos, 1); s.start(t); s.stop(t + .6);
  }
  pop(pos) {
    if (!this.ctx) return;
    const x = this.ctx, s = x.createBufferSource(), g = x.createGain(), t = x.currentTime;
    s.buffer = this.noise; g.gain.setValueAtTime(.5, t); g.gain.exponentialRampToValueAtTime(.0001, t + .12);
    s.connect(g); this.spatial(g, pos, 1); s.start(t); s.stop(t + .15);
  }
  distant() {
    if (!this.ctx) return;
    const a = rnd(0, Math.PI * 2), c = this.g.camera.position;
    V3.set(c.x + Math.cos(a) * 30, 0, c.z + Math.sin(a) * 30);
    const r = Math.random();
    if (r < .5) this.creak(null, .8);
    else if (r < .7) this.thud(V3, false);                       // a cabin door, somewhere
    else if (r < .85) { for (let i = 0; i < 4; i++) setTimeout(() => this.monsterStep(V3, 26), i * rnd(420, 520)); }
    else this.tone(rnd(70, 110), 1.4, .06, 'triangle', V3);
  }
  setStress(s) {
    if (!this.ctx) return;
    this.buzz.gain.setTargetAtTime(.0025 + s * .04, this.ctx.currentTime, .1);
  }
  silence(on) {
    if (!this.ctx) return;
    this.master.gain.cancelScheduledValues(this.ctx.currentTime);
    this.master.gain.setTargetAtTime(on ? 0 : .9, this.ctx.currentTime, on ? .05 : .8);
  }
  powerDown() {
    if (!this.ctx) return;
    this.powerOut = true;
    const x = this.ctx, t = x.currentTime;
    const o = x.createOscillator(), g = x.createGain();
    o.type = 'sawtooth'; o.frequency.setValueAtTime(420, t); o.frequency.exponentialRampToValueAtTime(28, t + .9);
    g.gain.setValueAtTime(.28, t); g.gain.exponentialRampToValueAtTime(.0001, t + 1);
    o.connect(g); g.connect(this.master); o.start(t); o.stop(t + 1.05);
    const s = x.createBufferSource(), lp = x.createBiquadFilter(), sg = x.createGain();
    s.buffer = this.noise; lp.type = 'lowpass'; lp.frequency.setValueAtTime(2200, t); lp.frequency.exponentialRampToValueAtTime(60, t + 1.2);
    sg.gain.setValueAtTime(.5, t); sg.gain.exponentialRampToValueAtTime(.0001, t + 1.3);
    s.connect(lp); lp.connect(sg); sg.connect(this.master); s.start(t); s.stop(t + 1.35);
    this.tone(48, .35, .4, 'square');
    for (const node of [this.hum, this.buzz]) { node.gain.cancelScheduledValues(t); node.gain.setTargetAtTime(0, t, .05); }
    this.verbSend.gain.setTargetAtTime(0, t, .05);
  }
  restore() {
    if (!this.ctx) return;
    this.powerOut = false;
    const t = this.ctx.currentTime;
    this.master.gain.setTargetAtTime(.9, t, .2);
    this.hum.gain.setTargetAtTime(.15, t, 1.2);
    this.buzz.gain.setTargetAtTime(.0025, t, .2);
    this.verbSend.gain.setTargetAtTime(.3, t, .2);
  }
  /** Yours, in your hands; or, given a place, somebody else's. */
  shutter(pos = null) {
    if (!this.ctx) return;
    const x = this.ctx, t = x.currentTime;
    const s = x.createBufferSource(), bp = x.createBiquadFilter(), g = x.createGain();
    s.buffer = this.noise; bp.type = 'bandpass'; bp.frequency.setValueAtTime(4200, t); bp.frequency.exponentialRampToValueAtTime(900, t + .09); bp.Q.value = 1.5;
    g.gain.setValueAtTime(.55, t); g.gain.exponentialRampToValueAtTime(.0001, t + .12);
    s.connect(bp); bp.connect(g); if (pos) this.spatial(g, pos, 1); else g.connect(this.master); s.start(t); s.stop(t + .14);
    this.tone(2200, .05, .18, 'square', pos); this.tone(340, .14, .12, 'square', pos); this.tone(90, .22, .1, 'sine', pos);
  }
  hiss(pos) {
    if (!this.ctx) return;
    const x = this.ctx, t = x.currentTime, dur = rnd(.4, .9);
    const s = x.createBufferSource(), hp = x.createBiquadFilter(), g = x.createGain();
    s.buffer = this.noise; s.loop = true; hp.type = 'highpass'; hp.frequency.setValueAtTime(3000, t); hp.frequency.exponentialRampToValueAtTime(700, t + dur);
    g.gain.setValueAtTime(.0001, t); g.gain.linearRampToValueAtTime(.22, t + .05); g.gain.exponentialRampToValueAtTime(.0001, t + dur);
    s.connect(hp); hp.connect(g); this.spatial(g, pos, 1); s.start(t); s.stop(t + dur + .05);
    const o = this.tone(rnd(1900, 2600), dur, .09, 'square', pos);
    if (o) o.frequency.exponentialRampToValueAtTime(rnd(200, 400), t + dur);
  }
  /** Steam, getting out where it isn't supposed to. Half a second of it, laid over the last half second. */
  leak(pos, k) {
    const x = this.ctx; if (!x) return; const t = x.currentTime, s = x.createBufferSource(), bp = x.createBiquadFilter(), g = x.createGain(); s.buffer = this.noise; s.loop = true; s.loopStart = Math.random() * .5; bp.type = 'bandpass'; bp.Q.value = .7; bp.frequency.value = 2600 - k * 900 + rnd(-120, 120);
    g.gain.setValueAtTime(.0001, t); g.gain.linearRampToValueAtTime(.11 * (.25 + .75 * k), t + .3); g.gain.linearRampToValueAtTime(.0001, t + .85); s.connect(bp); bp.connect(g); this.spatial(g, pos, 1); s.start(t); s.stop(t + .9);
  }
  thud(pos, near = true) {
    if (!this.ctx) return;
    const x = this.ctx, t = x.currentTime;
    const o = x.createOscillator(), g = x.createGain();
    o.type = 'sine'; o.frequency.setValueAtTime(near ? 88 : 70, t); o.frequency.exponentialRampToValueAtTime(26, t + .22);
    g.gain.setValueAtTime(near ? .75 : .5, t); g.gain.exponentialRampToValueAtTime(.0001, t + .32); o.connect(g);
    if (near) g.connect(this.master); else this.spatial(g, pos, 1, 2);
    o.start(t); o.stop(t + .35);
    const s = x.createBufferSource(), lp = x.createBiquadFilter(), sg = x.createGain();
    s.buffer = this.stepBuf; lp.type = 'lowpass'; lp.frequency.value = 420;
    sg.gain.setValueAtTime(.4, t); sg.gain.exponentialRampToValueAtTime(.0001, t + .16);
    s.connect(lp); lp.connect(sg);
    if (near) sg.connect(this.master); else this.spatial(sg, pos, 1, 2);
    s.start(t); s.stop(t + .18);
  }

  // OPTIMIZATION: Uses pre-baked World.getOpenness(cx, cy) instead of 49 grid checks per physics tick
  update(dt) {
    if (!this.ctx) return;
    const p = this.g.player;
    this.stepT -= dt;
    if (p.moving && this.stepT <= 0) {
      this.footstep();
      this.stepT = (p.running ? .34 : .5) * rnd(.85, 1.2);
    }
    if (!p.moving) this.stepT = Math.min(this.stepT, .05);
    const mo = this.g.monster, near = mo.active && !this.g.dead ? mo.dist() : 99;
    const wetness = near < 16 ? Math.pow(1 - near / 16, 1.6) * (mo.hushed ? 0 : mo.silent ? .12 : .5) * (mo.mode === 'CHASE' ? 2 : 1) : 0;
    this.gur.gain.value += (wetness * 1.6 - this.gur.gain.value) * Math.min(1, dt * (mo.hushed ? 14 : 4));
    if (near < 16) {
      this.g.camera.getWorldDirection(this.F); const c = this.g.camera.position;
      this.gurP.pan.value = clamp(((mo.pos.x - c.x) * -this.F.z + (mo.pos.z - c.z) * this.F.x) / Math.max(near, .5), -1, 1) * .85;
    }

    const w = this.g.world;
    const cx = Math.round(this.g.camera.position.x / CFG.CELL);
    const cy = Math.round(this.g.camera.position.z / CFG.CELL);
    if (cx !== this._lastCellX || cy !== this._lastCellY) {
      this._lastCellX = cx;
      this._lastCellY = cy;
      this._cachedOpen = w.getOpenness(cx, cy);
    }
    const open = this._cachedOpen;
    const target = open > 34 ? .75 : open > 22 ? .45 : .12;
    this.roomAmt += (target - this.roomAmt) * Math.min(1, dt * 2);
    if (this.powerOut) return;
    const wantBuf = open > 22 ? this.ir.room : this.ir.hall;
    if (this.verb.buffer !== wantBuf) this.verb.buffer = wantBuf;
    this.verbSend.gain.value = open > 22 ? .8 : .28;
  }
}

/* ===================== MAIN GAME ENGINE ===================== */
Object.assign(Audio.prototype, BreathSounds);

class Game {
  constructor() {
    this.renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
    this.performanceMode = false;
    this.renderer.setPixelRatio(1);
    this.renderer.setSize(innerWidth, innerHeight);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;   // only used when PostFX is bypassed
    this.renderer.toneMappingExposure = 1.15;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    document.body.prepend(this.renderer.domElement);

    this.eye = CFG.EYE;
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(CFG.FOG);
    this.scene.fog = new THREE.FogExp2(CFG.FOG, CFG.FOG_DENSITY);
    this.camera = new THREE.PerspectiveCamera(75, innerWidth / innerHeight, .05, CFG.FAR);
    this.camera.rotation.order = 'YXZ';      // yaw first: a look over the shoulder must never read back as a roll of half a turn
    this.scene.add(this.camera);
    this.left = []; this.scene.onBeforeRender = (r, s, cam) => this.leaveOut(cam); this.scene.onAfterRender = () => { for (const o of this.left) o.visible = true; this.left.length = 0; };

    buildFerryMaterials();
    this.pace = new Pace(); this.autoRes = true; this.res = 'auto'; this.cap = 0; this.fovMore = 0; this.exposure = 1;
    this.stage = this.stageGoal = 0; this.water = this.waterGoal = 0; this.sway = 0; this.shipT = 0; this.darkT = 0; this.act = 1;
    this.level = -1; this.dead = false; this.dark = false;
    this.sea = new Sea(1); this.lean = new THREE.Quaternion(); this.leaning = false; this.setMotion(); this.rules = { menace: 1, drain: 1, rough: 1, gap: 1, fog: 1, tide: 0, hush: false };      // crossing.js decides these
    { const cam = this.camera, look = cam.getWorldDirection; cam.getWorldDirection = v => { look.call(cam, v); return this.leaning ? v : v.applyQuaternion(this.lean); }; }        // where the picture points, lean and all
    this.camCD = 0; this.sayT = 0; this.recT = 0; this.lie = null; this.trackY = -10;
    this.goo = new GooTrail(this.scene);
    this.audio = new Audio(this); this.voice = new Voice(this); this.foley = new Foley(this);
    this.lighting = new Lighting(this.scene);
    this.player = new Player(this);
    this.loose = new Loose(this, this.player.isMobileDevice ? 3 : 6);
    this.stressSystem = new StressSystem(this.player); this.breathing = new Breathing(this); if (this.player.isMobileDevice) this.stick = new Stick(this);
    this.flash = new Flashlight(this);
    this.monster = new (createGlooTactics(createMonsterAI(Monster, THREE, CFG), THREE, CFG))(this);
    this.fx = new PostFX(this.renderer, this.scene, this.camera, this.player.isMobileDevice);
    this.applyResolution();
    this.newLevel();
    this.mp = new Multiplayer(this);
    this.share = this.mp.share;

    this.reading = false; const c = this.player.controls;
    if (this.player.isMobileDevice) { const once = () => { this.audio.init(); c.isLocked = true; document.removeEventListener('touchstart', once); }; document.addEventListener('touchstart', once); }
    c.addEventListener('lock', () => this.startEl.classList.add('hidden'));
    c.addEventListener('unlock', () => { if (!this.dead && !this.stopped && !this.player.isMobileDevice && !this.player.pad) this.pause(); });
    document.addEventListener('pointerlockerror', () => { if (!this.dead && !this.stopped) this.pause(); });          // the browser wouldn't: there is a button for asking again
    this.lobbyEl = $('lobby'); this.startEl = $('start');
    this.coords = $('coords');
    this.status = $('status');
    this.clockEl = $('clock');
    this.track = $('track');

    addEventListener('resize', () => this.resize());
    this.clock = new THREE.Clock();
    this.acc = 0;
    this.ready = new Ready(this.renderer); through(this.ready); this.warm(); this.renderer.setAnimationLoop(t => { if (this.cap && t - (this.drewAt || 0) < 1000 / this.cap - 4) return; this.drewAt = t; this.loop(); });

    $('fullscreen-btn')?.addEventListener('click', () => {
      if (!document.fullscreenElement) document.documentElement.requestFullscreen();
      else document.exitFullscreen();
    });
  }

  resize() {
    this.camera.aspect = innerWidth / Math.max(1, innerHeight);
    this.camera.updateProjectionMatrix();
    this.applyResolution();
  }

  applyResolution() {
    const dpr = window.devicePixelRatio || 1;
    const base = this.performanceMode ? Math.min(dpr, .75) : Math.min(dpr, this.res === 'best' ? 2 : this.player.isMobileDevice ? 1.25 : 1.5);
    this.renderer.setPixelRatio(base);
    this.renderer.setSize(innerWidth, innerHeight);
    this.fx?.resize(innerWidth, innerHeight, this.resScale);
  }
  /** auto: whatever it can keep up with. Otherwise what was asked for. */
  get resScale() { return this.res === 'auto' ? this.pace.scale : +this.res / 100 || 1; }
  /** The picture, as the settings would have it (settings.js: PRESETS). */
  setGraphics(S) {
    const R = this.renderer, sh = this.flash.spot.shadow, size = { low: 512, best: 2048 }[S.get('shadows')] || 1024, on = S.get('shadows') !== 'off', bright = S.get('bright'), res = S.get('res'), light = S.get('performance'); this.fovMore = S.get('fov'); this.cap = +S.get('fps') || 0;
    if (sh.mapSize.x !== size) { sh.mapSize.set(size, size); sh.map?.dispose(); sh.map = null; } sh.bias = -.0018 * Math.max(1, 1024 / size); this.shadows = on;
    this.fx.options({ samples: { off: 0, some: 2, full: 4 }[S.get('edges')], glow: S.get('glow'), grain: S.get('grain'), bright }); R.toneMappingExposure = 1.15 * bright; document.body.classList.toggle('clean', !S.get('grain')); $('fps').hidden = !S.get('counter');
    if (light !== this.performanceMode) { this.res = res; this.setPerformanceMode(light); } else { if (this.flash.spot.castShadow !== (on && !light)) { this.flash.spot.castShadow = on && !light; this.warm(); } if (this.res !== res) { this.res = res; this.applyResolution(); } }
  }
  /** Have every material made ready before it is wanted, all at once and off to one side. Until then the last picture stays up, and nothing else waits for it. */
  warm() {
    const n = this.warming = (this.warming || 0) + 1, end = performance.now() + 8000, R = this.renderer; this.primed = false;
    try { R.setRenderTarget(this.performanceMode ? null : this.fx.rt); R.compile(this.scene, this.camera); } catch { /* it will happen when it is drawn, then */ } R.setRenderTarget(null);
    const look = () => { if (this.warming !== n) return; if (performance.now() > end || R.info.programs.every(p => p.isReady())) this.warming = 0; else setTimeout(look, 15); }; setTimeout(look, 0);
  }
  /** Only when everything else has been done and it still can't keep up (pace.js). */
  watchFrameRate(raw) { if (this.autoRes && this.res === 'auto' && !this.warming && !this.performanceMode && !document.hidden && this.pace.frame(raw * (this.cap === 30 ? 500 : 1000))) this.fx.resize(innerWidth, innerHeight, this.pace.scale); }
  /** Whatever is behind you, or behind a bulkhead, isn't drawn. The picture can't tell. */
  leaveOut(cam) {
    const w = this.world; if (!w || this.priming) return; w.inView(cam); const P = this.props; if (P) for (const o of P.children) if (o.visible && !w.sight.sees(o.position.x, o.position.z)) { o.visible = false; this.left.push(o); }
    const s = this.flash.spot; s.shadow.autoUpdate = s.intensity > 0;                                // a torch that is off casts nothing
  }

  setPerformanceMode(enabled) {
    this.performanceMode = !!enabled;
    document.body.classList.toggle('performance-mode', this.performanceMode);
    this.setFog();
    this.camera.far = this.performanceMode ? CFG.FAR_PERF : CFG.FAR;
    this.camera.updateProjectionMatrix();
    this.flash.spot.castShadow = !this.performanceMode && this.shadows !== false;
    this.applyResolution();

    const maxAnisotropy = this.renderer.capabilities.getMaxAnisotropy();
    const anisotropy = this.performanceMode ? 1 : Math.min(4, maxAnisotropy);
    this.scene.traverse(obj => {
      const materials = Array.isArray(obj.material) ? obj.material : (obj.material ? [obj.material] : []);
      for (const material of materials) {
        if (material.map) material.map.anisotropy = anisotropy;
      }
    });
    if (this.ready) this.warm();                                       // drawn straight to the screen, every material is a different one
  }

  setFog() { this.scene.fog.density = (this.performanceMode ? CFG.FOG_DENSITY_PERF : CFG.FOG_DENSITY) * (this.performanceMode ? 1 : this.rules?.fog ?? 1); }
  /** How much of the ship's lean you are shown. What it does to your feet stays the same. */
  setMotion(k) {
    let saved = null; try { saved = localStorage.getItem('halcyon.motion'); if (k !== undefined) localStorage.setItem('halcyon.motion', String(k)); } catch { /* private window */ }
    this.motion = k ?? (saved !== null ? clamp(+saved || 0, 0, 1) : window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? .3 : 1);
  }

  // OPTIMIZATION: O(1) lookup via pre-baked World.roomMask
  _isInsideLargeRoom(px, pz) {
    if (!this.world) return false;
    const cx = Math.round(px / CFG.CELL), cy = Math.round(pz / CFG.CELL);
    return this.world.isLargeRoomCell(cx, cy);
  }

  _setSpawnCameraFov() {
    this._inHallway = !this._isInsideLargeRoom(this.camera.position.x, this.camera.position.z);
    this.camera.fov = (this._inHallway ? 74 : 80) + this.fovMore;
    this.camera.updateProjectionMatrix();
  }

  _updateCameraZoom(dt) {
    this._inHallway = !this._isInsideLargeRoom(this.camera.position.x, this.camera.position.z);
    const targetFOV = (this._inHallway ? 74 : 80) + this.fovMore + (this.player.running && this.player.moving ? 4 : 0);
    const blend = 1 - Math.exp(-2.5 * Math.max(0, dt));
    if (Math.abs(this.camera.fov - targetFOV) > .02) {
      this.camera.fov += (targetFOV - this.camera.fov) * blend;
      this.camera.updateProjectionMatrix();
    } else if (this.camera.fov !== targetFOV) {
      this.camera.fov = targetFOV;
      this.camera.updateProjectionMatrix();
    }
  }

  newLevel(seed) {
    this.level++;
    this.world?.dispose();
    this.goo.clear();
    const mr = Math.random;
    if (seed != null) Math.random = mulberry32(seed);
    let data;
    try {
      data = new ShipLayout(CFG.SIZE).generate();
      this.world = new World(this.scene, data, CFG);
    } finally {
      Math.random = mr;
    }
    this.lighting.setWorld(this.world);
    this.monster.reset(); this.voice.hush(.2); this.foley.hush(.2); this.stressSystem?.reset(); this.breathing?.lungs.stop();                        // nobody's nerves, and no sound, carry over
    this.sea.reset(seed ?? (Math.random() * 2 ** 31 | 0)); this.lean.identity(); this.player.breath = 1; this.player.spent = false;
    this.audio._lastCellX = -1; // Force audio room-openness refresh on new level
    this.goo.world = this.world; this.monster.drips.floor = (x, z) => this.world.treadAt(x, z);
    this.camera.position.set(data.spawn.x * CFG.CELL, CFG.EYE, data.spawn.y * CFG.CELL);
    // Wake up looking down the longest corridor, not at a bulkhead
    let look = DIRS[0], far = -1;
    for (const q of DIRS) { let k = 0; while (this.world.open(data.spawn.x + q[0] * (k + 1), data.spawn.y + q[1] * (k + 1)) && k < 20) k++; if (k > far) { far = k; look = q; } }
    this.levelCamera(Math.atan2(-look[0], -look[1]), 0);
    this.stage = this.stageGoal; this.water = this.waterGoal; this.world.settle(this.stage);
    this._setSpawnCameraFov();
    this.flash.battery = Math.max(this.flash.battery, .6);
    this.dark = false; this.camCD = 0; this.flash.on = true;
    this.primed = false;
    this.audio.restore();
    $('dark').style.opacity = 0;
    this.lighting.setDark(false);
    this.scene.background.set(CFG.FOG);
    this.scene.fog.color.set(CFG.FOG);
    $('level').textContent = 4 - this.level;                      // you only ever go down
    $('danger').style.opacity = 0;
    this.say(this.level ? 'THESE ARE NOT THE STAIRS YOU CAME DOWN.' : 'DECK 4. YOUR CABIN IS 0417.', this.level ? 2600 : 4200);
  }

  /** Feet on the deck, horizon flat, looking along `yaw`. Anything left over from a menu, a death or a roll is gone. */
  levelCamera(yaw = this.camera.rotation.y, pitch = this.camera.rotation.x) {
    this.camera.up.set(0, 1, 0);
    this.camera.rotation.set(clamp(pitch, -1.5, 1.5), yaw, 0, 'YXZ');
    this.camera.updateMatrixWorld();
  }
  /** Stop: the panel on the bulkhead. 'wake' is the same panel with something else to say. */
  pause(mode = 'stop', o) { if (this.over || this.inLobby) return; this.startEl.classList.remove('hidden'); if (this.player.controls.isLocked && !this.player.isMobileDevice) this.player.controls.unlock(); this.player.keys = {}; this.ui?.paused(mode, o); }
  resume() { this.startEl.classList.add('hidden'); this.audio.init(); if (this.dead || this.inLobby || this.over || this.player.isMobileDevice || this.player.pad) return; try { this.player.controls.lock(); } catch { this.pause(); } }
  /** A panel is open in front of you, so your hands are off everything. It says nothing about whether the ship has stopped. */
  get stopped() { return this.reading || this.over || this.inLobby || !!this.startEl && !this.startEl.classList.contains('hidden'); }
  get inLobby() { return !!this.lobbyEl && !this.lobbyEl.classList.contains('hidden'); }

  say(t, ms = 1600) {
    const m = $('msg');
    m.textContent = t;
    m.classList.add('show');
    clearTimeout(this.sayT);
    this.sayT = setTimeout(() => m.classList.remove('show'), ms);
  }
  warn(t, ms) {
    const w = $('warning');
    w.textContent = t;
    w.classList.add('show');
    clearTimeout(this.warnT);
    this.warnT = setTimeout(() => w.classList.remove('show'), ms);
  }
  glitch() {
    if (this.settings?.reduced) return;
    const v = $('vhs');
    v.classList.remove('glitch');
    void v.offsetWidth;
    v.classList.add('glitch');
  }
  cameraBlast() {
    if (this.dead || this.camCD > 0 || this.dark || !this.player.steering) return;
    this.camCD = 2; this.flash.battery = Math.max(.01, this.flash.battery - CFG.PHOTO);
    this.audio.shutter();
    this.glitch();
    const f = $('flash');
    f.style.transition = 'none';
    f.style.opacity = this.settings?.reduced ? .35 : 1;
    requestAnimationFrame(() => { f.style.transition = 'opacity .45s'; f.style.opacity = 0; });
    this.monster.onFlash();
    this.noise('shutter');
  }
  /** This player just made a sound that carries. */
  noise(kind) {
    const c = this.camera.position;
    if (this.share?.on && !this.share.host) this.share.world('noise', { kind, x: +c.x.toFixed(1), z: +c.z.toFixed(1) });
    else this.monster.hear?.(kind, c.x, c.z, this.loudness(kind), this.monster.localId);
  }
  loudness(kind) { return LOUD[kind] || 24; }
  blackout(remote) {
    if (this.dark || this.dead) return;
    this.dark = true; this.darkT = CFG.BLACKOUT;
    if (!remote && this.share?.on) this.share.world('power');
    this.audio.click();
    this.audio.powerDown();
    for (const l of this.lighting.pool) l.intensity = 0;
    this.lighting.setDark(true);
    this.scene.background.set(0x060101);
    this.scene.fog.color.set(0x060101);
    this.flash.spot.intensity = 0;
    this.flash.fill.intensity = 0;
    $('dark').style.opacity = 0;
    this.warn('THE ENGINES HAVE STOPPED', 2800);
    this.glitch();
    if (!remote || !this.share?.on || this.share.host) this.monster.enterBloodlust();
  }
  /** The generator catches. Nobody is told why. */
  powerOn(remote) {
    if (!this.dark || this.dead) return;
    this.dark = false;
    if (!remote && this.share?.on) this.share.world('power-on');
    this.audio.restore();
    this.lighting.setDark(false);
    this.scene.background.set(CFG.FOG); this.scene.fog.color.set(CFG.FOG);
    this.flash.battery = Math.max(this.flash.battery, .35); this.flash.on = true;
    this.say('POWER RESTORED', 2200); this.glitch();
  }
  /** How far the ship has stopped pretending. phase 1..5 */
  setAct(phase, now) {
    this.act = clamp(phase | 0, 1, 5);
    const k = this.act - 1;
    this.stageGoal = Math.max([0, .28, .52, .78, 1][k], Math.min(.4, Math.max(0, this.level) * .1));   // each deck down starts a little further gone
    this.waterGoal = Math.min(1, [0, 0, .3, .62, 1][k] + this.rules.tide);
    if (now) { this.stage = this.stageGoal; this.water = this.waterGoal; }
  }
  /** Everything about the ship that changes every rendered frame. */
  shipTick(dt) {
    const w = this.world, cam = this.camera, c = cam.position, S = SHARED, lt = this.flash, m = this.monster;
    this.shipT += dt;
    this.stage += clamp(this.stageGoal - this.stage, -dt, dt * .012);
    this.water += clamp(this.waterGoal - this.water, -dt, dt * .012);
    S.uTime.value = this.shipT; S.uStage.value = this.stage; S.uWater.value = this.water;
    S.uGain.value = 1.75 - this.stage * .8;                          // properly lit when you board; you won't notice it going
    cam.getWorldDirection(FWD);
    for (const mat of [w.glassMat, w.waterMat]) if (mat?.uniforms) { mat.uniforms.fogColor.value.copy(this.scene.fog.color); mat.uniforms.fogDensity.value = this.scene.fog.density; }
    w.water.visible = this.water > .01;
    if (w.water.visible) {
      const u = w.waterMat.uniforms;
      lt.spot.getWorldPosition(V1); u.uTorch.value.set(V1.x, V1.y, V1.z, lt.spot.intensity); u.uTorchDir.value.copy(FWD);
      u.uRipple.value.set(m.pos.x, m.pos.z, m.active && !m.hidden ? clamp(m.speed * .3 + .15, 0, 1) : 0, 0);
      u.uSelf.value.set(c.x, c.z, this.player.moving ? 1 : .15, 0);
    }
    const gu = w.glassMat.uniforms, fc = m.active && m.face; gu.uFace.value = fc ? fc[3] : 0; if (fc) gu.uFacePos.value.set(fc[0], fc[1], fc[2]);
    const fx = FWD.x, fz = FWD.z, l = Math.hypot(fx, fz) || 1;
    if ((this.figT = (this.figT || 0) - dt) <= 0) { this.figT = .4; w.watchFigures(c, fx / l, fz / l, this.stage); w.drawFigures(c.x, c.z, this.performanceMode || this.player.isMobileDevice); w.watchDoors(c, this.shipT, this.scene.fog.density); }
    w.tick(this.player.controls.isLocked ? 5 : 22);
    this.seaTick(dt, w, c, fx / l, fz / l);
    // The deck is never quite level
    this.sway = Math.sin(this.shipT * .37) * .006 + Math.sin(this.shipT * .23 + 1.7) * .005;
    // Eyes adjust to the dark, slowly
    const here = w.lightAt(c.x, c.z);
    const want = 1.42 - .42 * clamp(here * 2.2, 0, 1) + (this.dark ? .5 : 0);
    this.exposure += (want - this.exposure) * Math.min(1, dt * .9);
  }
  /** She leans, and everything aboard says so. The angle itself is kept by update(), on the same clock for everybody. */
  seaTick(dt, w, c, fx, fz) {
    const S = this.sea, k = (this.motion ?? 1) * .85, held = this.dead || this.inLobby; this.leanK = (this.leanK ?? 0) + ((held ? 0 : 1) - (this.leanK ?? 0)) * Math.min(1, dt * 2.5);
    this.lean.setFromEuler(LEAN.set(-S.z * k * this.leanK, 0, S.x * k * this.leanK));
    SHARED.uTilt.value.set(S.x, S.z); this.loose.update(dt, S, c, fx, fz);
    // At the end of each roll, where she hangs for a moment, the steel takes the weight
    const v = S.x - (this._seaX ?? S.x); this._seaX = S.x; const turned = v * (this._seaV || 0) < 0; if (v) this._seaV = v;
    if (turned && Math.abs(S.x) > .045 && !held) { const a = clamp(S.slope / .18, .3, 1); this.audio.creak(null, .7 + a * .7); if (Math.random() < a * .8) setTimeout(() => this.audio.thud(V3.set(c.x + (S.x > 0 ? 9 : -9), 0, c.z + rnd(-14, 14)), false), rnd(100, 700)); }
    if (!held && S.power > .35 && !this._toldSea) { this._toldSea = true; this.say('SHE IS ROLLING. UPHILL IS SLOW. DOWNHILL IS NOT.', 3400); }
  }
  /** The tannoy (comms.js). */
  announce(text, o) { if (!this.dark && !this.dead) this.comms ? this.comms.pa(text, o) : this.say(text, 5200); }
  respawn(seed) {
    this.dead = false;
    this.dark = false;
    this.newLevel(seed);
    this.audio.restore();
    this.audio.silence(false);
    $('dark').style.opacity = 0;
    this.pause('wake');
  }

  monsterEuler(m = this.monster) {
    return { x: m.body ? m.body.rotation.x : 0, y: m.group.rotation.y };
  }
  monsterFace(yaw, pitch, glide = yaw) {
    const m = this.monster;
    m.group.rotation.y = glide;
    if (m.body) m.body.rotation.x = pitch;
  }
  onPlayerDeath(id, act) {
    const mp = this.mp;
    if (!mp?.coop || !mp.isHost || !id || id === mp.peer?.id || id === 'local') return;
    mp.setAlive(id, false);
    mp.broadcast({ t: 'player-death', id });
    if (act) this.jumpscare?.perform(act, { who: mp.remotes.get(id) });
  }

  hud(dt) {
    this.recT += dt; this.fpsN = (this.fpsN || 0) + 1; if ((this.fpsT = (this.fpsT || 0) + dt) >= .5) { if (!this._fps) this._fps = $('fps'); if (!this._fps.hidden) this._fps.textContent = Math.round(this.fpsN / this.fpsT) + ' FPS'; this.fpsN = this.fpsT = 0; }
    const hush = this.breathing.k > .3; if (hush !== this._hush) { this._hush = hush; document.body.classList.toggle('hush', hush); }
    const s = this.recT | 0;
    if (this._lastS !== s) {
      this.clockEl.textContent = [s / 3600 | 0, (s / 60 | 0) % 60, s % 60].map(v => String(v).padStart(2, '0')).join(':');
      this._lastS = s;
    }
    const br = Math.round(this.player.breath * 50), sp = this.player.spent; if (br !== this._br || sp !== this._sp) { this._br = br; this._sp = sp; const e = this._brEl ||= $('breath'); if (e) { e.classList.toggle('show', br < 48); e.classList.toggle('spent', sp); e.querySelector('i').style.width = br * 2 + '%'; } }
    const cx = Math.round(this.camera.position.x / CFG.CELL);
    const cy = Math.round(this.camera.position.z / CFG.CELL);
    if (this._lastCX !== cx || this._lastCY !== cy) {
      this.coords.textContent = String(cx).padStart(3, '0') + ',' + String(cy).padStart(3, '0');
      this._lastCX = cx;
      this._lastCY = cy;
    }
    const m = this.monster, d = m.active ? m.dist() : 99;
    const detected = m.active && m.mode === 'CHASE';

    let st = this.dark ? 'AUDIO: NO ENGINE' : 'AUDIO: ENGINE HUM';
    if (detected) st = 'AUDIO: MOVEMENT DETECTED';
    else if (m.active && m.mode === 'dart' && d < 30) st = 'AUDIO: SIGNAL DISTORTION';
    else if (m.active && m.mode === 'retreat' && d < 30) st = 'AUDIO: ELECTRICAL INTERFERENCE';
    else if (this.lighting.maxStress > .3) st = 'AUDIO: ELECTRICAL INTERFERENCE';

    if (this.lie) { if (performance.now() < this.lie.until) st = this.lie.text; else this.lie = null; }                  // director.js
    if (this._lastSt !== st) {
      this.status.textContent = st;
      this._lastSt = st;
    }
    this.trackY = (this.trackY + dt * (60 + (detected ? 240 : 0))) % (innerHeight + 20);
    this.track.style.transform = `translateY(${this.trackY}px)`;
  }

  update(dt) {
    if (this.over && !this.share?.on) return;
    if (!this.waiting) this.sea.tick(dt, this.act, this.water, this.rules.rough);
    if (this.dead) {
      if (this.share?.on && this.share.host) this.monster.update(dt);
      // Watching somebody else's evening: their lamps and what they can hear, not a frozen picture of yours
      if (this.mp?.spectating) { this.lighting.follows = !this.share.host; this.lighting.update(dt, this.camera.position, this.monster); this.audio.update(dt); this.voice.update(); this.foley.update(dt); }
      return;
    }
    this.player.update(dt);
    this.flash.update(dt);
    if (this.share?.on && !this.share.host) this.camCD = Math.max(0, this.camCD - dt);
    if (this.share?.on ? this.share.host : !this.waiting) this.monster.update(dt);
    this.lighting.follows = !!this.share?.on && !this.share.host;      // which lamps die is the host's business
    this.lighting.update(dt, this.camera.position, this.monster);
    this.audio.update(dt); this.voice.update(); this.foley.update(dt);
    if (!this.dark) this.audio.setStress(this.lighting.maxStress);
    this.stressSystem.update(dt);
    this._updateCameraZoom(dt);
    if (this.dark && (!this.share?.on || this.share.host) && (this.darkT -= dt) <= 0) this.powerOn();
  }

  /** Everything but the drawing. Also run from a worker's clock while a co-op tab is hidden (multiplayer.js). */
  simulate(d) {
    this.acc = Math.min(this.acc + d, .25);
    while (this.acc >= CFG.STEP) {
      this.update(CFG.STEP);
      this.acc -= CFG.STEP;
    }
    this.breathing.update(d);
    this.mp.update(d);
    if (this.share.on) {
      if (this.share.host) this.share.tick(d);
      else this.share.update(d);
    }
  }
  /** Alone, with a menu open: nothing hunts you. In company the evening goes on without you. */
  get waiting() { return !this.share?.on && (this.over || this.reading || this.inLobby || !this.dead && !!this.startEl && !this.startEl.classList.contains('hidden')); }

  loop() {
    const raw = this.clock.getDelta(), d = Math.min(raw, .1);
    this.watchFrameRate(raw);
    this.simulate(d);
    this.hud(d);
    this.shipTick(d);

    const m = this.monster, near = m.active && !m.hidden ? clamp(1 - m.dist() / 15, 0, 1) : 0;
    const dread = Math.max(near * (m.mode === 'CHASE' ? 1 : .6), this.dark ? .35 : 0);
    ROLL.copy(this.camera.quaternion);
    this.camera.quaternion.premultiply(this.lean); this.camera.rotateZ(this.sway); this.breathing.lens(this.camera, this.motion); this.leaning = true;     // for the picture, never for the controls
    if (!this.warming && !this.primed) { this.primed = true; prime(this); }                           // the first picture of a deck is drawn behind whatever is still on the screen
    if (this.warming) { /* not yet */ } else if (this.performanceMode) this.renderer.render(this.scene, this.camera);
    else this.fx.render(d, { dread, stage: this.stage, exposure: this.exposure });
    this.ready.tick();
    this.camera.quaternion.copy(ROLL); this.leaning = false;   // put back exactly, so nothing can add up over an evening
  }
}

// Let the page say what it is doing before the browser is busy doing it
window.boot?.step('deck');
requestAnimationFrame(() => setTimeout(() => { try { window.game = new Game(); } catch (e) { window.boot?.fail('SHE WILL NOT START', /webgl|context/i.test(e.message) ? 'This browser could not give the game a 3D picture (WebGL). Turn on hardware acceleration, or try another browser.' : 'Something went wrong while the deck was being built. ' + e.message); throw e; } }, 30));
//generated by Ryual
