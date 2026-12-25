// jumpscare.js
// What happens when it actually gets you: five deaths, staged with the real monster, and the noise it makes

import * as THREE from 'three';
import { RIG_BASE_Y } from './gloo.js';

const clampMaw = open => Math.max(0.15, Math.min(1, open * 1.1));

export class JumpscareSystem {
  constructor(game) {
    this.g = game;
    this.active = false;
    this.duration = 3800;

    this._raf = 0;
    this._camOverride = null;
    this._savedCam = null;

    this._euler = new THREE.Euler(0, 0, 0, 'YXZ');
    this._camDir = new THREE.Vector3();

    this._execOverlay = null;

    this._distCurve = null;
    this._noiseBuf = null;
    this._snapBuf = null;

    this._createStyleAndOverlays();
    this._hookGameSystems();

    setTimeout(() => this._prewarm(), 250);
  }

  _prewarm() {
    if (!this.g?.monster?.body) return;
    this._getDistortionCurve();
  }

  _hookGameSystems() {
    const g = this.g;
    if (!g || g._realMonsterKillHooked) return;
    g._realMonsterKillHooked = true;

    // 1. Hook Player.update(dt) so camera overrides apply cleanly after normal movement
    if (g.player && !g.player._jumpscareHooked) {
      g.player._jumpscareHooked = true;
      const origPlayerUpdate = g.player.update.bind(g.player);
      g.player.update = (dt) => {
        if (this.active) {
          g.player.moving = false;
        } else {
          origPlayerUpdate(dt);
        }
        if (this._camOverride && g.camera) {
          this._applyCameraPose(g.camera, this._camOverride);
        }
      };
    }

    // 2. Hook Flashlight.update(dt) to tint existing fill light crimson without adding new PointLights
    if (g.flash && !g.flash._jumpscareHooked) {
      g.flash._jumpscareHooked = true;
      const origFlashUpdate = g.flash.update.bind(g.flash);
      g.flash.update = (dt) => {
        origFlashUpdate(dt);
        if (this.active) {
          // Lit from just under the lens: enough to see every detail, not enough to hide any
          g.flash.fill.color.setHex(0xffa070);
          g.flash.fill.distance = 6;
          g.flash.fill.intensity = 0.55 * (this._dim ?? 1);
          g.flash.spot.intensity *= 0.5 * (this._dim ?? 1);
        }
      };
    }

    // 3. Hook Game.respawn() to reset the camera
    if (g.respawn) {
      const origRespawn = g.respawn.bind(g);
      g.respawn = (seed) => {
        this._forceResetCamera();
        origRespawn(seed);
      };
    }

    // 4. Override Game.killPlayer() for the 3.8s 3D execution
    g.killPlayer = () => {
      if (g.dead) return;
      try { window.speechSynthesis?.cancel(); } catch (_) {}
      g.dead = true;
      this._forceResetCamera();


      const startEl = document.getElementById('start');
      document.body.classList.add('in-execution');
      try { g.player.controls.unlock(); } catch (_) {}
      if (startEl) startEl.classList.add('hidden');

      if (g.mp?.coop) {
        g.mp.die();
        g.onPlayerDeath(g.mp.peer?.id || 'local');
      }

      this.trigger({
        onComplete: () => {
          document.body.classList.remove('in-execution');
          this._forceResetCamera();
          if (!g.dead) return;
          if (g.mp?.coop) g.mp.spectate();
          else g.respawn();
        }
      });
    };
  }

  _restoreFlashlightFill() {
    const f = this.g?.flash;
    if (f?.fill) {
      f.fill.color.setHex(0xffe8bd);
      f.fill.distance = 3;
      f.fill.intensity = f.on ? 0.5 : 0;
    }
  }

  _applyCameraPose(cam, pose) {
    if (!cam || !pose) return;
    if (pose.x !== undefined) cam.position.x = pose.x;
    if (pose.y !== undefined) cam.position.y = pose.y;
    if (pose.z !== undefined) cam.position.z = pose.z;

    cam.rotation.order = 'YXZ';
    cam.rotation.set(
      pose.pitch ?? cam.rotation.x,
      pose.yaw ?? cam.rotation.y,
      pose.roll ?? 0,
      'YXZ'
    );
    cam.quaternion.setFromEuler(cam.rotation);
  }

  _forceResetCamera() {
    cancelAnimationFrame(this._raf);
    this._raf = 0;
    this._camOverride = null;
    this._restoreFlashlightFill();

    if (this._execOverlay) {
      this._execOverlay.className = 'exec-overlay';
    }

    const cam = this.g?.camera;
    if (!cam) return;

    this._euler.setFromQuaternion(cam.quaternion, 'YXZ');
    const cleanYaw = this._savedCam ? this._savedCam.yaw : this._euler.y;
    const cleanPitch = Math.max(-Math.PI / 2.2, Math.min(Math.PI / 2.2, this._savedCam ? this._savedCam.pitch : this._euler.x));

    cam.rotation.order = 'YXZ';
    cam.rotation.set(cleanPitch, cleanYaw, 0, 'YXZ');
    cam.quaternion.setFromEuler(cam.rotation);
    cam.position.y = this.g.eye;
    this._savedCam = null;
  }

  /** Whatever the body is doing, the face stays in shot: `w` of the way to centred, never nearer than `gap`. */
  _frameFace(pose, rig, group, w, gap) {
    if (w <= 0) return;
    const cam = this.g.camera.position, h = this._headV || (this._headV = this._camDir.clone());
    const px = pose.x ?? cam.x, py = pose.y ?? cam.y, pz = pose.z ?? cam.z;
    const read = () => { group.updateMatrixWorld(true); rig.headWorld(h); h.set(h.x - px, h.y - py, h.z - pz); };
    read();
    // Back it off along the way it is standing, so a head leaning past the lens comes back in front of it
    const gx = group.position.x - px, gz = group.position.z - pz, gl = Math.hypot(gx, gz) || 1, ax = gx / gl, az = gz / gl;
    const along = h.x * ax + h.z * az, side = h.x * az - h.z * ax;
    const need = Math.sqrt(Math.max(0.09, gap * gap - side * side - h.y * h.y)) - along;
    if (need > 0) { group.position.x += ax * need; group.position.z += az * need; read(); }
    const l = Math.hypot(h.x, h.z) || 1;
    const e = this.g.camera.rotation, yaw = pose.yaw ?? e.y, pitch = pose.pitch ?? e.x, to = Math.atan2(-h.x, -h.z);
    pose.yaw = yaw + Math.atan2(Math.sin(to - yaw), Math.cos(to - yaw)) * w;
    pose.pitch = pitch + (Math.atan2(h.y - 0.05, l) - pitch) * w;
  }

  _poseMonsterRig(rig, opts) {
    const {
      torsoPitch = 0.25,
      torsoRoll = 0,
      torsoY = 1.15,
      headPitch = 0,
      headYaw = 0,
      headRoll = 0,
      jawOpen = 0.65,
      armPitchL = -1.2,
      armPitchR = -1.2,
      armRollL = -0.25,
      armRollR = 0.25,
      elbowPitchL = -0.65,
      elbowPitchR = -0.65,
      strideSpeed = 0,
      gripClose = armPitchL < -1.3 ? 0.55 : -0.25,
      dt = 0.016
    } = opts;

    const torso = rig.torsoPivot;
    const head = rig.headBone;
    const jaw = rig.jaw;
    const arms = rig.arms;
    const legs = rig.legs;

    if (torso) {
      torso.position.y = torsoY - 1.15 + RIG_BASE_Y;
      torso.rotation.set(torsoPitch, 0, torsoRoll);
    }
    if (head) head.rotation.set(headPitch, headYaw, headRoll);
    if (jaw) jaw.rotation.x = jawOpen;
    rig.rig?.flourish(dt, { rage: 1, maw: clampMaw(jawOpen), grip: gripClose, jolt: Math.random() < 0.08 ? 1 : 0 });

    if (arms && arms.length >= 2) {
      const aL = arms[0].sx < 0 ? arms[0] : arms[1];
      const aR = arms[0].sx > 0 ? arms[0] : arms[1];
      aL.shoulder.rotation.set(armPitchL, 0, armRollL);
      if (aL.elbow) aL.elbow.rotation.x = elbowPitchL;
      aR.shoulder.rotation.set(armPitchR, 0, armRollR);
      if (aR.elbow) aR.elbow.rotation.x = elbowPitchR;
    }
    if (legs && legs.length >= 2) {
      if (strideSpeed > 0) {
        rig.stride = (rig.stride || 0) + dt * strideSpeed;
        for (let i = 0; i < 2; i++) {
          const leg = legs[i];
          const ph = rig.stride + i * Math.PI;
          const s = Math.sin(ph), cs = Math.cos(ph);
          leg.hip.rotation.x = s * 0.65 - Math.max(0, cs) * 0.35;
          if (leg.knee) leg.knee.rotation.x = 0.2 + Math.max(0, cs) * 0.95;
        }
      } else {
        for (let i = 0; i < 2; i++) {
          legs[i].hip.rotation.x = -0.12;
          if (legs[i].knee) legs[i].knee.rotation.x = 0.24;
        }
      }
    }
  }

  // ==========================================================================
  // 1. FATAL 3D EXECUTIONS USING THE REAL `g.monster` MODEL
  // ==========================================================================
  trigger(options = {}) {
    if (this.active) return;
    this._forceResetCamera();
    this.active = true; this._dim = 1;

    const g = this.g;
    const cam = g?.camera;
    const m = g?.monster;
    if (!cam || !m) return;

    const types = ['ENGULF', 'CHOKE_HANG', 'SKULL_SLAM', 'ANKLE_DRAG', 'JAW_RIP'].filter(t => t !== this._lastKill);
    const type = this._lastKill = options.type || types[Math.floor(Math.random() * types.length)];

    m.active = true;
    m.group.visible = true;
    m.freeze = 10.0;
    m.endTactic?.();
    m.clearForm(); m.hidden = false; m.body.visible = true;
    m.eyeMat.opacity = 0.45;
    for (const e of m.eyes) { e.visible = true; e.scale.setScalar(0.05); }

    this._euler.setFromQuaternion(cam.quaternion, 'YXZ');
    const startX = cam.position.x;
    const startY = g.eye;
    const startZ = cam.position.z;
    this._savedCam = { yaw: this._euler.y, pitch: this._euler.x };

    cam.getWorldDirection(this._camDir);
    this._camDir.y = 0;
    if (this._camDir.lengthSq() < 0.001) this._camDir.set(0, 0, -1);
    this._camDir.normalize();

    let dirX = this._camDir.x, dirZ = this._camDir.z;
    if (g.world?.collides(startX + dirX * 0.9, startZ + dirZ * 0.9, 0.2)) {
      for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        if (!g.world.collides(startX + dx * 1.1, startZ + dz * 1.1, 0.2)) {
          dirX = dx; dirZ = dz;
          break;
        }
      }
    }

    const monsterYawToPlayer = Math.atan2(-dirX, -dirZ);
    const playerYawToMonster = Math.atan2(-dirX, -dirZ);

    const overlay = this._execOverlay;
    overlay.className = 'exec-overlay active';

    if (type !== 'ENGULF') this._playAbyssalScream(1.0, 3.6);
    g.glitch?.();

    let lastTime = performance.now();
    let elapsed = 0;
    let hit1 = false, hit2 = false, floorHit = false;
    let curYaw = this._euler.y;

    const animate = (now) => {
      const rawDt = (now - lastTime) * 0.001;
      lastTime = now;
      const dt = Math.max(0.001, Math.min(rawDt, 0.033));
      elapsed += dt * 1000;

      const u = Math.min(1, elapsed / this.duration);
      const s = elapsed * 0.001;

      m.t += dt;
      m.U.uWarp.value = 1.5;
      m.U.uShudder.value = type === 'ENGULF' ? 0.12 : 0.4;
      m.rig.updateEyes(dt, cam.position, { alert: 1, glow: 0.25 });

      let poseX = startX, poseY = startY, poseZ = startZ;
      let posePitch = 0, poseRoll = 0;
      curYaw += Math.atan2(Math.sin(playerYawToMonster - curYaw), Math.cos(playerYawToMonster - curYaw)) * Math.min(1, dt * 24);
      let poseYaw = curYaw;

      if (type === 'ENGULF') {
        // It comes up out of the floor an arm's length away, looks at you, and closes over your head.
        const rise = Math.min(1, u / 0.3), open = Math.max(0, Math.min(1, (u - 0.46) / 0.14)), close = Math.max(0, Math.min(1, (u - 0.58) / 0.2));
        this._dim = 1 - open * 0.93;                       // the light goes in with you
        const near = 0.92 - 0.2 * rise - 0.42 * close * close;
        m.U.uMelt.value = m.form.melt = 1 - rise * rise * (3 - 2 * rise);
        m.pos.set(startX + dirX * near, 0, startZ + dirZ * near);
        m.group.rotation.y = monsterYawToPlayer;
        this._poseMonsterRig(m, {
          torsoPitch: 0.12 + open * 0.34, torsoY: 1.15 - 0.12 * open, headPitch: -0.1 - open * 0.35,
          headRoll: u < 0.46 ? Math.sin(u * 14) * 0.4 : Math.sin(s * 50) * 0.08, jawOpen: 0.04 + open * 1.5,
          armPitchL: -1.5 * open - 0.1, armPitchR: -1.5 * open - 0.1, armRollL: -0.6 + close * 0.9, armRollR: 0.6 - close * 0.9,
          elbowPitchL: -0.5 - close * 0.7, elbowPitchR: -0.5 - close * 0.7
        });
        posePitch = -0.75 * (1 - rise) + 0.2 * rise - close * 0.1;
        poseRoll = Math.sin(s * 40) * 0.05 * open;
        poseY = startY + 0.16 * close;
        if (rise > 0.05 && !hit1) { hit1 = true; g.audio?.squelch?.(m.pos, 1, 2.4); }
        if (open > 0.05 && !hit2) { hit2 = true; this._playAbyssalScream(1.0, 1.6); g.glitch?.(); }
        if (close > 0.9 && !floorHit) { floorHit = true; this._playImpactThud(1.6); overlay.classList.add('swallowed'); }

      } else if (type === 'CHOKE_HANG') {
        m.pos.set(startX + dirX * 0.76, 0, startZ + dirZ * 0.76);
        m.group.rotation.y = monsterYawToPlayer;

        if (u < 0.16) {
          const p = u / 0.16;
          posePitch = 0.14 * p;
          poseRoll = Math.sin(s * 60) * 0.09;
          this._poseMonsterRig(m, {
            torsoPitch: 0.35, headPitch: 0.1, headRoll: Math.sin(s * 35) * 0.3,
            jawOpen: 0.85, armPitchL: -1.55 * p, armPitchR: -1.55 * p,
            armRollL: -0.18, armRollR: 0.18, elbowPitchL: -0.45, elbowPitchR: -0.45
          });
        } else if (u < 0.56) {
          const p = (u - 0.16) / 0.40;
          const lift = Math.sin(p * Math.PI * 0.5);
          poseX = startX + Math.sin(s * 48) * 0.035;
          poseZ = startZ + Math.cos(s * 44) * 0.035;
          poseY = startY + lift * 0.55;
          poseYaw = playerYawToMonster + Math.sin(s * 32) * 0.09;
          posePitch = -0.34 * lift + Math.sin(s * 40) * 0.07;
          poseRoll = Math.sin(s * 24) * 0.15;

          this._poseMonsterRig(m, {
            torsoPitch: -0.14 * lift, torsoY: 1.15 + lift * 0.14,
            headPitch: -0.5 * lift, headRoll: Math.sin(s * 20) * 0.58,
            jawOpen: 0.72 + Math.sin(s * 32) * 0.25,
            armPitchL: -2.1, armPitchR: -2.1, armRollL: 0.12, armRollR: -0.12,
            elbowPitchL: -0.35, elbowPitchR: -0.35
          });
          if (!hit1) { hit1 = true; overlay.classList.add('blood-active'); }
        } else if (u < 0.66) {
          if (!hit2) {
            hit2 = true;
            this._playBoneSnapSound();
            this._playAbyssalScream(0.85, 1.2);
            overlay.classList.add('crack-active');
            g.glitch?.();
          }
          const p = (u - 0.56) / 0.10;
          poseY = startY + 0.55;
          poseRoll = p * 1.42;
          posePitch = -0.34 + p * 0.68;

          this._poseMonsterRig(m, {
            torsoPitch: 0.25, headPitch: 0.2, headRoll: -0.8, jawOpen: 0.95,
            armPitchL: -1.6, armPitchR: -2.2, armRollL: -0.55, armRollR: 0.45
          });
        } else {
          const p = Math.min(1, (u - 0.66) / 0.16);
          const fall = p * p;
          poseY = (startY + 0.55) * (1 - fall) + 0.13 * fall;
          posePitch = 0.34 * (1 - fall) + 0.22 * fall;
          poseRoll = 1.42 * (1 - fall) + 1.28 * fall;
          poseYaw = playerYawToMonster;

          this._poseMonsterRig(m, {
            torsoPitch: 0.48, headPitch: 0.55, headRoll: 0.68, jawOpen: 0.38,
            armPitchL: -0.45, armPitchR: -0.45, elbowPitchL: -0.3, elbowPitchR: -0.3
          });
          if (p >= 0.92 && !floorHit) {
            floorHit = true;
            this._playImpactThud(1.6);
            overlay.classList.add('dropped-active');
          }
        }

      } else if (type === 'SKULL_SLAM') {
        m.pos.set(startX + dirX * 0.8, 0, startZ + dirZ * 0.8);
        m.group.rotation.y = monsterYawToPlayer;

        if (u < 0.16) {
          const p = u / 0.16;
          this._poseMonsterRig(m, {
            torsoPitch: 0.4, headPitch: 0.15, headRoll: -0.5, jawOpen: 0.85,
            armPitchL: -1.55 * p, armPitchR: -1.55 * p, armRollL: 0.22, armRollR: -0.22,
            elbowPitchL: -0.75, elbowPitchR: -0.75
          });
        } else if (u < 0.38) {
          const p = (u - 0.16) / 0.22;
          const down = p < 0.55 ? (p / 0.55) ** 2 : 1 - ((p - 0.55) / 0.45) * 0.72;
          poseY = startY * (1 - down) + 0.18 * down;
          posePitch = -down * 0.95;
          poseRoll = down * 0.38;

          this._poseMonsterRig(m, {
            torsoPitch: 0.35 + down * 0.75, torsoY: 1.15 - down * 0.35,
            headPitch: 0.3, jawOpen: 0.88,
            armPitchL: -1.55 + down * 0.65, armPitchR: -1.55 + down * 0.65
          });
          if (p >= 0.52 && !hit1) {
            hit1 = true;
            this._playImpactThud(1.45);
            overlay.classList.add('blood-active');
          }
        } else if (u < 0.64) {
          const p = (u - 0.38) / 0.26;
          const down = p < 0.6 ? (p / 0.6) ** 2 : 1;
          poseY = (startY * 0.72) * (1 - down) + 0.12 * down;
          posePitch = 0.15 * (1 - down) - 0.65 * down;
          poseRoll = -down * 1.15;

          this._poseMonsterRig(m, {
            torsoPitch: 0.3 + down * 0.85, torsoY: 1.15 - down * 0.42,
            headPitch: 0.4, headRoll: 0.75, jawOpen: 0.98,
            armPitchL: -1.6 + down * 0.8, armPitchR: -1.6 + down * 0.8
          });
          if (p >= 0.56 && !hit2) {
            hit2 = true;
            this._playImpactThud(1.75);
            this._playBoneSnapSound();
            overlay.classList.add('crack-active');
            g.glitch?.();
          }
        } else {
          const p = (u - 0.64) / 0.36;
          poseY = 0.13;
          posePitch = -0.65 * (1 - p) + 0.24 * p;
          poseRoll = -1.15 * (1 - p) - 1.34 * p;
          poseYaw = playerYawToMonster;

          this._poseMonsterRig(m, {
            torsoPitch: 1.15 * (1 - p) + 0.28 * p, torsoY: 0.73 * (1 - p) + 1.15 * p,
            headPitch: 0.55, headRoll: -0.65, jawOpen: 0.45,
            armPitchL: -0.5, armPitchR: -0.5
          });
          if (!floorHit) { floorHit = true; overlay.classList.add('dropped-active'); }
        }

      } else if (type === 'ANKLE_DRAG') {
        if (u < 0.18) {
          const p = (u / 0.18) ** 2;
          poseY = startY * (1 - p) + 0.16 * p;
          posePitch = p * 0.38;
          poseRoll = -p * 0.28;

          m.pos.set(startX + dirX * 2.1, 0, startZ + dirZ * 2.1);
          m.group.rotation.y = monsterYawToPlayer;
          this._poseMonsterRig(m, {
            torsoPitch: 0.55, headPitch: 0.45, jawOpen: 0.75,
            armPitchL: -1.2, armPitchR: -1.2
          });
          if (p >= 0.88 && !hit1) { hit1 = true; this._playImpactThud(1.5); }
        } else if (u < 0.62) {
          const p = (u - 0.18) / 0.44;
          const dist = 2.1 * (1 - p) + 0.68 * p;
          m.pos.set(startX + dirX * dist, 0, startZ + dirZ * dist);
          m.group.rotation.y = monsterYawToPlayer;

          poseY = 0.16 + Math.abs(Math.sin(s * 36)) * 0.04;
          posePitch = 0.38 + p * 0.22 + Math.sin(s * 30) * 0.06;
          poseRoll = -0.28 + Math.cos(s * 28) * 0.14;
          poseYaw = playerYawToMonster + Math.sin(s * 22) * 0.08;

          this._poseMonsterRig(m, {
            torsoPitch: 0.68, torsoY: 1.05, headPitch: 0.45,
            headRoll: Math.sin(s * 18) * 0.65, jawOpen: 0.88,
            armPitchL: -1.45, armPitchR: -1.45, strideSpeed: 13, dt
          });
        } else if (u < 0.78) {
          m.pos.set(startX + dirX * 0.58, 0, startZ + dirZ * 0.58);
          this._poseMonsterRig(m, {
            torsoPitch: 1.28, torsoY: 0.62, headPitch: 0.25,
            headRoll: -0.45, jawOpen: 1.0, armPitchL: -1.65, armPitchR: -1.65
          });
          poseY = 0.15;
          posePitch = 0.58;
          poseRoll = Math.sin(s * 55) * 0.35;
          if (!hit2) {
            hit2 = true;
            this._playBoneSnapSound();
            this._playAbyssalScream(0.9, 1.3);
            overlay.classList.add('blood-active', 'crack-active');
            g.glitch?.();
          }
        } else {
          const p = (u - 0.78) / 0.22;
          poseY = 0.12;
          posePitch = 0.60 * (1 - p) + 0.18 * p;
          poseRoll = 1.36 * p;
          overlay.classList.add('dropped-active');
        }

      } else {
        // JAW_RIP
        m.pos.set(startX + dirX * 0.72, 0, startZ + dirZ * 0.72);
        m.group.rotation.y = monsterYawToPlayer;

        if (u < 0.58) {
          const p = u / 0.58;
          posePitch = 0.18 + Math.sin(s * 42) * 0.14;
          poseRoll = Math.cos(s * 38) * 0.24;
          const slash = Math.sin(s * 26);

          this._poseMonsterRig(m, {
            torsoPitch: 0.32, headPitch: 0.15, headRoll: slash * 0.58,
            jawOpen: 0.88 + Math.sin(s * 34) * 0.2,
            armPitchL: -1.65 + slash * 0.55, armPitchR: -1.65 - slash * 0.55,
            armRollL: -0.3 + slash * 0.25, armRollR: 0.3 + slash * 0.25,
            elbowPitchL: -0.55, elbowPitchR: -0.55
          });
          if (p > 0.26 && !hit1) {
            hit1 = true;
            this._playBoneSnapSound();
            overlay.classList.add('blood-active');
          }
          if (p > 0.62 && !hit2) {
            hit2 = true;
            this._playBoneSnapSound();
            overlay.classList.add('crack-active');
          }
        } else {
          const p = (u - 0.58) / 0.42;
          const bounce = p < 0.45
            ? (p / 0.45) ** 2
            : 1 - Math.abs(Math.sin((p - 0.45) * Math.PI * 2.5)) * 0.18 * (1 - p);
          poseY = startY * (1 - bounce) + 0.13 * bounce;
          posePitch = 0.22 * bounce;
          poseRoll = 1.32 * bounce;

          this._poseMonsterRig(m, {
            torsoPitch: 0.45, headPitch: 0.52, headRoll: 0.72, jawOpen: 0.42,
            armPitchL: -0.5, armPitchR: -0.5
          });
          if (p > 0.44 && !floorHit) {
            floorHit = true;
            this._playImpactThud(1.6);
            overlay.classList.add('dropped-active');
          }
        }
      }

      this._camOverride = { x: poseX, y: poseY, z: poseZ, yaw: poseYaw, pitch: posePitch, roll: poseRoll, lockMove: true };
      const [on, off] = { ENGULF: [0.12, 0.62], CHOKE_HANG: [0, 0.54], SKULL_SLAM: [0, 0.34], ANKLE_DRAG: [0.06, 0.78], JAW_RIP: [0, 0.56] }[type];
      const face = Math.max(0, Math.min(1, (u - on) / 0.05, (off - u) / 0.05));
      this._frameFace(this._camOverride, m.rig, m.group, face * 0.88, type === 'ENGULF' ? 0.62 : 0.7);
      this._applyCameraPose(cam, this._camOverride);

      if (u < 1) {
        this._raf = requestAnimationFrame(animate);
      } else {
        this.active = false;
        this._forceResetCamera();
        if (typeof options.onComplete === 'function') {
          options.onComplete();
        } else if (options.isTest) {
          m.reset();
        }
      }
    };

    this._raf = requestAnimationFrame(animate);
  }

  // ==========================================================================
  // 2. PRE-BAKED AUDIO ENGINE
  // ==========================================================================
  _getAudioContext() {
    this.g?.audio?.init?.();
    const ctx = this.g?.audio?.ctx || this._fallbackCtx || new (window.AudioContext || window.webkitAudioContext)();
    this._fallbackCtx = ctx;
    if (ctx.state === 'suspended') ctx.resume();
    if (this.g?.audio?.master) {
      const t = ctx.currentTime;
      this.g.audio.master.gain.cancelScheduledValues(t);
      this.g.audio.master.gain.setValueAtTime(0.95, t);
    }
    this._ensureAudioBuffers(ctx);
    return ctx;
  }

  _ensureAudioBuffers(ctx) {
    if (!this._noiseBuf) {
      if (this.g?.audio?.noise) {
        this._noiseBuf = this.g.audio.noise;
      } else {
        const len = Math.floor(ctx.sampleRate * 0.5);
        this._noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
        const data = this._noiseBuf.getChannelData(0);
        for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
      }
    }
    if (!this._snapBuf) {
      const bufSize = Math.floor(ctx.sampleRate * 0.22);
      this._snapBuf = ctx.createBuffer(1, bufSize, ctx.sampleRate);
      const data = this._snapBuf.getChannelData(0);
      for (let i = 0; i < bufSize; i++) {
        data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (ctx.sampleRate * 0.04));
      }
    }
  }

  _getDistortionCurve() {
    if (this._distCurve) return this._distCurve;
    const n = 1024, curve = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const x = (i * 2) / n - 1;
      curve[i] = Math.tanh(x * 6.5);
    }
    return (this._distCurve = curve);
  }

  _playAbyssalScream(volume = 1.0, dur = 2.2) {
    try {
      const ctx = this._getAudioContext();
      const now = ctx.currentTime;

      if (this.g?.audio?.roar && this.g?.camera) {
        this.g.audio.roar(this.g.camera.position);
      }

      const out = ctx.createGain();
      out.gain.setValueAtTime(Math.min(1.0, volume * 0.95), now);
      out.gain.exponentialRampToValueAtTime(0.008, now + dur);
      out.connect(ctx.destination);

      const shaper = ctx.createWaveShaper();
      shaper.curve = this._getDistortionCurve();
      shaper.oversample = 'none';
      shaper.connect(out);

      const sub = ctx.createOscillator();
      const subG = ctx.createGain();
      sub.type = 'sine';
      sub.frequency.setValueAtTime(135, now);
      sub.frequency.exponentialRampToValueAtTime(21, now + Math.min(1.6, dur));
      subG.gain.setValueAtTime(1.1, now);
      subG.gain.exponentialRampToValueAtTime(0.01, now + dur);
      sub.connect(subG);
      subG.connect(out);
      sub.start(now);
      sub.stop(now + dur);

      const screamFreqs = [390, 820, 1780, 2950, 4100];
      for (let idx = 0; idx < screamFreqs.length; idx++) {
        const f = screamFreqs[idx];
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = idx % 2 === 0 ? 'sawtooth' : 'square';
        osc.frequency.setValueAtTime(f * 0.85, now);
        osc.frequency.linearRampToValueAtTime(f * 1.28, now + 0.12);
        osc.frequency.exponentialRampToValueAtTime(f * 0.42, now + dur * 0.92);

        const lfo = ctx.createOscillator();
        const lfoG = ctx.createGain();
        lfo.frequency.value = 26 + idx * 7;
        lfoG.gain.value = f * 0.09;
        lfo.connect(lfoG);
        lfoG.connect(osc.frequency);

        g.gain.setValueAtTime(0.24, now);
        g.gain.exponentialRampToValueAtTime(0.005, now + dur * 0.95);
        osc.connect(g);
        g.connect(shaper);

        osc.start(now);
        lfo.start(now);
        osc.stop(now + dur);
        lfo.stop(now + dur);
      }

      if (this._noiseBuf) {
        const noise = ctx.createBufferSource();
        noise.buffer = this._noiseBuf;
        noise.loop = true;
        const nDur = Math.min(1.4, dur);

        const bp = ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.setValueAtTime(2800, now);
        bp.frequency.exponentialRampToValueAtTime(750, now + nDur);
        bp.Q.value = 1.4;

        const nG = ctx.createGain();
        nG.gain.setValueAtTime(0.55, now);
        nG.gain.exponentialRampToValueAtTime(0.01, now + nDur);
        noise.connect(bp);
        bp.connect(nG);
        nG.connect(shaper);
        noise.start(now);
        noise.stop(now + nDur);
      }
    } catch (_) {}
  }

  _playBoneSnapSound() {
    try {
      const ctx = this._getAudioContext();
      if (!this._snapBuf) return;
      const now = ctx.currentTime;
      const src = ctx.createBufferSource();
      src.buffer = this._snapBuf;

      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = 1350;
      filter.Q.value = 1.8;

      const gain = ctx.createGain();
      gain.gain.value = 1.0;
      src.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      src.start(now);
    } catch (_) {}
  }

  _playImpactThud(vol = 1.0) {
    try {
      const ctx = this._getAudioContext();
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(140, now);
      osc.frequency.exponentialRampToValueAtTime(20, now + 0.38);
      gain.gain.setValueAtTime(Math.min(1, 0.98 * vol), now);
      gain.gain.exponentialRampToValueAtTime(0.01, now + 0.4);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.42);
    } catch (_) {}
  }

  _createStyleAndOverlays() {
    if (typeof document === 'undefined') return;
    if (!document.getElementById('jumpscare-style')) {
      const style = document.createElement('style');
      style.id = 'jumpscare-style';
      style.textContent = `
        body.in-execution #start {
          opacity: 0 !important;
          pointer-events: none !important;
        }
        .exec-overlay {
          position: fixed;
          inset: 0;
          z-index: 999999;
          pointer-events: none;
          overflow: hidden;
          display: none;
        }
        .exec-overlay.active {
          display: block;
        }
        .exec-strobe {
          position: absolute;
          inset: 0;
          background: radial-gradient(circle, rgba(255,40,10,0.28) 0%, rgba(0,0,0,0.85) 100%);
          animation: exec-flicker 0.11s steps(2) 5 forwards;
        }
        @keyframes exec-flicker {
          0% { opacity: 0.9; }
          50% { opacity: 0.1; }
          100% { opacity: 0; }
        }
        .exec-blood {
          position: absolute;
          inset: 0;
          opacity: 0;
          background: radial-gradient(circle at 50% 45%, rgba(100,0,0,0.12) 0%, rgba(130,5,5,0.68) 68%, rgba(30,0,0,0.94) 100%);
          transition: opacity 0.15s ease-out;
        }
        .exec-overlay.blood-active .exec-blood {
          opacity: 1;
        }
        .exec-cracks {
          position: absolute;
          inset: 0;
          opacity: 0;
          background-image:
            linear-gradient(38deg, transparent 48.5%, rgba(255,255,255,0.65) 49%, rgba(0,0,0,0.8) 49.6%, transparent 50.2%),
            linear-gradient(-52deg, transparent 46%, rgba(255,255,255,0.5) 46.5%, transparent 47.2%),
            linear-gradient(115deg, transparent 54%, rgba(255,255,255,0.45) 54.4%, transparent 55%);
        }
        .exec-overlay.crack-active .exec-cracks {
          opacity: 0.92;
        }
        .exec-rec {
          position: absolute;
          left: 24px;
          bottom: 28px;
          font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
          font-size: 13px;
          font-weight: 700;
          letter-spacing: 0.18em;
          color: #ff3b2f;
          text-shadow: 0 2px 8px #000;
          opacity: 0;
        }
        .exec-overlay.dropped-active .exec-rec {
          opacity: 1;
          animation: blink 0.35s steps(1) infinite;
        }
      `;
      document.head.appendChild(style);
    }

    this._execOverlay = document.createElement('div');
    this._execOverlay.className = 'exec-overlay';
    this._execOverlay.innerHTML = `
      <div class="exec-strobe"></div>
      <div class="exec-blood"></div>
      <div class="exec-cracks"></div>
      <div class="exec-rec">● REC</div>
    `;
    document.body.appendChild(this._execOverlay);
  }
}
