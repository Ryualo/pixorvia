import * as THREE from 'three';

const EYE = 1.46, HEIGHT = 1.58, DELAY = 100; // ms of interpolation delay
let baseTex = null, beamTex = null, flareTex = null, aspect = .45;

// Procedural glitch silhouette, used until (or instead of) player_glitch.png
function fallbackTexture() {
  const c = document.createElement('canvas'); c.width = 128; c.height = 256;
  const x = c.getContext('2d');
  x.fillStyle = 'rgba(12,10,6,.96)';
  x.beginPath(); x.arc(64, 40, 22, 0, Math.PI * 2); x.fill();
  x.fillRect(40, 64, 48, 100); x.fillRect(28, 68, 12, 84); x.fillRect(88, 68, 12, 84);
  x.fillRect(42, 162, 18, 94); x.fillRect(68, 162, 18, 94);
  for (let i = 0; i < 16; i++) {
    const y = Math.random() * 256 | 0, h = 1 + Math.random() * 5 | 0, img = x.getImageData(0, y, 128, h);
    x.clearRect(0, y, 128, h); x.putImageData(img, (Math.random() - .5) * 26 | 0, y);
  }
  x.fillStyle = 'rgba(235,225,175,.9)'; x.fillRect(54, 36, 6, 3); x.fillRect(68, 36, 6, 3);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

function getTexture() {
  if (baseTex) return baseTex;
  baseTex = fallbackTexture();
  new THREE.TextureLoader().load('player_glitch.png', t => {
    aspect = t.image.width / t.image.height;
    baseTex.image = t.image; baseTex.needsUpdate = true;
  }, undefined, () => {});
  return baseTex;
}

function getBeamTextures() {
  if (!beamTex) {
    const c = document.createElement('canvas'); c.width = 64; c.height = 256;
    const g = c.getContext('2d'), gr = g.createLinearGradient(0, 0, 0, 256);
    gr.addColorStop(0, 'rgba(255,242,205,0)');
    gr.addColorStop(.15, 'rgba(255,242,205,.18)');
    gr.addColorStop(.85, 'rgba(255,242,205,.75)');
    gr.addColorStop(1, 'rgba(255,250,230,1)');
    g.fillStyle = gr; g.fillRect(0, 0, 64, 256);
    beamTex = new THREE.CanvasTexture(c);
  }
  if (!flareTex) {
    const c = document.createElement('canvas'); c.width = c.height = 64;
    const g = c.getContext('2d'), gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, 'rgba(255,252,235,1)');
    gr.addColorStop(.25, 'rgba(255,235,180,.8)');
    gr.addColorStop(1, 'rgba(255,220,140,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
    flareTex = new THREE.CanvasTexture(c);
  }
}

function nameTag(name) {
  const c = document.createElement('canvas'); c.width = 256; c.height = 64;
  const x = c.getContext('2d');
  x.font = 'bold 28px ui-monospace,Menlo,monospace'; x.textAlign = 'center'; x.textBaseline = 'middle';
  const w = Math.min(250, x.measureText(name).width + 24);
  x.fillStyle = 'rgba(0,0,0,.55)'; x.fillRect(128 - w / 2, 14, w, 38);
  x.fillStyle = '#cfdedb'; x.fillText(name, 128, 34);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({map: t, transparent: true, depthWrite: false}));
  s.scale.set(1.2, .3, 1); s.position.y = HEIGHT + .3; return s;
}

const lerpAngle = (a, b, t) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * t;

/**
 * A torch for each of the others, in the scene from the moment there is company until it leaves. The number of lights is
 * part of every shader aboard, so one coming or going in the middle of a chase would stop the picture while they are all made again.
 */
let crew = null, remains = null;
export function crewLights(scene, n) {
  if (crew) { for (const l of crew) { crew.scene.remove(l, l.target); l.dispose(); } crew = null; } if (!n) return;
  crew = Array.from({ length: n }, () => { const l = new THREE.SpotLight(0xfff2d0, 0, 20, Math.PI / 7.5, .55, 1.4); l.free = true; scene.add(l, l.target); return l; }); crew.scene = scene;
}

export class RemotePlayer {
  constructor(scene, id, name) {
    this.scene = scene; this.id = id; this.name = name;
    this.alive = true; this.hidden = false; this.flashOn = true;
    this.buf = [];
    this.pos = new THREE.Vector3(); this.yaw = 0; this.pitch = 0; this.walkPhase = 0;

    this.group = new THREE.Group(); this.group.visible = false;
    this.mat = new THREE.SpriteMaterial({map: getTexture(), transparent: true, depthWrite: false, color: 0xc4bb9c});
    this.body = new THREE.Sprite(this.mat); this.body.center.set(.5, 0);
    this.tag = nameTag(name);

    // 3D Synced Flashlight Rig (Real SpotLight + Volumetric Cone + Lens Glare)
    getBeamTextures();
    this.aim = new THREE.Group();
    this.aim.position.y = EYE;
    this.aim.rotation.order = 'YXZ';

    this.spot = new THREE.Group(); // Toggled by multiplayer.js when teammate presses F
    this.spot.position.set(.12, -.16, -.15);

    const coneGeo = new THREE.ConeGeometry(1.65, 7.5, 16, 1, true);
    coneGeo.translate(0, -3.75, 0);
    coneGeo.rotateX(Math.PI / 2);
    this.beamMat = new THREE.MeshBasicMaterial({
      map: beamTex, color: 0xfff2d0, transparent: true, opacity: .16,
      depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending
    });
    this.beam = new THREE.Mesh(coneGeo, this.beamMat);

    this.flareMat = new THREE.SpriteMaterial({
      map: flareTex, color: 0xfff2d0, transparent: true, opacity: .9,
      depthWrite: false, blending: THREE.AdditiveBlending
    });
    this.flare = new THREE.Sprite(this.flareMat);
    this.flare.scale.set(.38, .38, 1);

    this.light = crew?.find(l => l.free) || new THREE.SpotLight(0xfff2d0, 0, 20, Math.PI / 7.5, .55, 1.4); this.light.free = false;
    this.lightTarget = new THREE.Object3D();
    this.lightTarget.position.set(0, 0, -1);
    this.spot.add(this.beam, this.flare, this.lightTarget); if (!this.light.parent) scene.add(this.light, this.light.target);
    this.aim.add(this.spot);

    // What is left of somebody: the camera they were holding, still running
    const mat = remains || (remains = { box: new THREE.BoxGeometry(.16, .1, .09), eye: new THREE.CylinderGeometry(.033, .038, .07, 10).rotateX(Math.PI / 2), body: new THREE.MeshStandardMaterial({ color: 0x17171a, roughness: .6 }), glass: new THREE.MeshStandardMaterial({ color: 0x07070a, roughness: .12 }) });
    this.left = new THREE.Group(); this.left.visible = false; const lens = new THREE.Mesh(mat.eye, mat.glass); lens.position.z = -.07;
    this.tally = new THREE.Sprite(new THREE.SpriteMaterial({ map: flareTex, color: 0xff2a18, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })); this.tally.scale.setScalar(.16); this.tally.position.set(.05, .06, -.04);
    this.left.add(new THREE.Mesh(mat.box, mat.body), lens, this.tally); scene.add(this.left);

    this.group.add(this.body, this.tag, this.aim);
    scene.add(this.group);
  }

  /** Where they dropped it. */
  drop(x, z, seed = 0) { const a = seed % 628 / 100; this.left.position.set(x + Math.cos(a) * .4, .055, z + Math.sin(a) * .4); this.left.rotation.set(0, a * 3, Math.PI / 2 * (seed & 1), 'YXZ'); this.left.visible = true; }
  lift() { this.left.visible = false; }

  push(s) {
    if (s.f !== undefined) this.flashOn = !!s.f;
    // Played back by the sender's clock, not by when the message happened to arrive
    let t = performance.now();
    if (Number.isFinite(s.ct)) { const k = t - s.ct; if (this.skew === undefined || k < this.skew || k > this.skew + 3000) this.skew = k; else this.skew += Math.min(.05, (k - this.skew) * .002); t = s.ct + this.skew; }
    const l = this.buf[this.buf.length - 1]; if (l && t <= l.t) { if (t < l.t - 1000) this.buf.length = 0; else return; }
    this.buf.push({t, x: s.x, y: s.y, z: s.z, yaw: s.yaw, pitch: s.pitch});
    if (this.buf.length > 12) this.buf.shift();
  }

  update() {
    if (this.left.visible) this.tally.material.opacity = performance.now() % 1400 < 700 ? .9 : .06;
    const b = this.buf;
    const active = (this.alive || !!this.dying) && b.length > 0;                          // dying: in its hands (jumpscare.js)
    this.group.visible = active;
    if (!active) { this.light.intensity = 0; return; }

    const rt = performance.now() - DELAY;
    let a = b[0], c = b[b.length - 1], k = 1;
    if (rt <= a.t) { c = a; }
    else for (let i = 0; i < b.length - 1; i++) {
      if (b[i].t <= rt && rt <= b[i + 1].t) { a = b[i]; c = b[i + 1]; k = (rt - a.t) / Math.max(1, c.t - a.t); break; }
    }
    if (c === b[b.length - 1] && rt > c.t) { a = c; k = 1; }

    const nx = a.x + (c.x - a.x) * k, ny = a.y + (c.y - a.y) * k, nz = a.z + (c.z - a.z) * k;
    const stepDist = Math.hypot(nx - this.pos.x, nz - this.pos.z);
    if (stepDist > .002 && stepDist < 2) this.walkPhase += stepDist * 3.2;

    this.pos.set(nx, ny, nz);
    if (this.dying) this.pos.set(this.dying.x, this.dying.y, this.dying.z); this.mat.rotation = this.dying ? -this.dying.roll : 0;
    this.yaw = lerpAngle(a.yaw, c.yaw, k);
    this.pitch = a.pitch + (c.pitch - a.pitch) * k;

    this.group.position.set(this.pos.x, this.pos.y - EYE, this.pos.z);
    if (this.dying) this.aim.rotation.set(this.dying.pitch, this.dying.yaw, this.dying.roll); else this.aim.rotation.set(this.pitch, this.yaw, 0);

    // Hide body sprite/cone when spectating inside this player's head, but keep their SpotLight lighting the ship!
    const showBody = !this.hidden;
    this.body.visible = this.tag.visible = showBody;
    this.beam.visible = this.flare.visible = showBody && this.flashOn;
    this.light.intensity = this.flashOn ? 5.5 : 0; this.spot.getWorldPosition(this.light.position); this.lightTarget.getWorldPosition(this.light.target.position);

    if (!showBody) return;

    const glitch = Math.random() < .07;
    const bob = Math.abs(Math.sin(this.walkPhase)) * .045;
    this.body.position.set(glitch ? (Math.random() - .5) * .18 : 0, bob, 0);
    this.body.scale.set(HEIGHT * aspect * (glitch ? .8 + Math.random() * .45 : 1), HEIGHT * (glitch ? .96 + Math.random() * .08 : 1), 1);
    this.mat.opacity = glitch ? .35 + Math.random() * .5 : .9 + Math.random() * .1;
  }

  dispose() {
    this.scene.remove(this.group, this.left); this.tally.material.dispose(); this.light.intensity = 0; this.light.free = true; if (!crew?.includes(this.light)) this.scene.remove(this.light, this.light.target);
    this.mat.dispose();
    this.beam.geometry.dispose();
    this.beamMat.dispose();
    this.flareMat.dispose();
    this.tag.material.map.dispose();
    this.tag.material.dispose();
  }
}
