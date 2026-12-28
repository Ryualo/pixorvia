// ═══════════════════════════════════════════════════════════════════════════════
// EVERYTHING IN ITS PLACE BEFORE IT IS WANTED
//
// A picture, a body or a material costs nothing to draw and a great deal to draw for
// the first time: that is when it is handed to the graphics card, and the whole game
// waits while it is. So it is all handed over early, where nobody can see the wait:
//
//   prime(game)      everything aboard, drawn once into one pixel, while the screen is
//                    still showing something else (game.js: warm, newLevel)
//   Ready            what arrives later, off the network, one piece to a frame
// ═══════════════════════════════════════════════════════════════════════════════
import * as THREE from 'three';

export class Ready {
  constructor(renderer) { this.r = renderer; this.jobs = []; this.scene = new THREE.Scene(); this.cam = new THREE.Camera(); this.mesh = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial()); this.mesh.frustumCulled = false; this.scene.add(this.mesh); this.rt = new THREE.WebGLRenderTarget(1, 1, { depthBuffer: false }); }
  /** Resolves once the card has it. Never fails: at worst it is handed over when it is first drawn, as it always was. */
  give(what) { return new Promise(done => this.jobs.push([what, done])); }
  /** Once a frame. One thing at a time, so that no frame has to carry two. */
  tick() {
    const j = this.jobs.shift(); if (!j) return; const [q, done] = j, r = this.r, was = r.getRenderTarget();
    try { if (q.isTexture) r.initTexture(q); else { this.mesh.geometry = q; const { start, count } = q.drawRange; q.setDrawRange(0, 3); r.setRenderTarget(this.rt); r.render(this.scene, this.cam); q.setDrawRange(start, count); } } catch { /* then later */ }
    r.setRenderTarget(was); done();
  }
}

/** Draw everything there is, whether or not it is in the picture, into a corner one pixel wide. Nothing about the scene is any different afterwards. */
export function prime(g) {
  { const m = g.monster; if (m && !m.active && g.world) m.rig?.rehearse?.(g.world); }
  const R = g.renderer, S = g.scene, fx = g.fx, plain = g.performanceMode, lamps = new Set(), hidden = [], culled = [], off = [], spare = g.monster?.rig?.spares?.() || [], spot = g.flash?.spot;
  // How many lamps are lit is part of how every material is made: those that are out stay out
  S.traverseVisible(o => { if (o.isLight) lamps.add(o); });
  S.traverse(o => { if (o.isLight) { if (!lamps.has(o) && o.visible) { o.visible = false; off.push(o); } } else if (!o.visible) { o.visible = true; hidden.push(o); } if (o.frustumCulled) { o.frustumCulled = false; culled.push(o); } });
  const rt = plain ? null : fx.rt, auto = spot?.shadow.autoUpdate, size = new THREE.Vector4(), box = new THREE.Vector4(), test = R.getScissorTest(); g.priming = true;
  try {
    if (spot) spot.shadow.autoUpdate = true;
    if (rt) { size.copy(rt.viewport); box.copy(rt.scissor); rt.viewport.set(0, 0, 1, 1); rt.scissor.set(0, 0, 1, 1); rt.scissorTest = true; } else { R.getViewport(size); R.getScissor(box); R.setViewport(0, 0, 1, 1); R.setScissor(0, 0, 1, 1); R.setScissorTest(true); }
    R.setRenderTarget(rt); R.render(S, g.camera);
  } catch (e) { console.warn('prime', e); } finally {
    if (rt) { rt.viewport.copy(size); rt.scissor.copy(box); rt.scissorTest = false; } else { R.setViewport(size); R.setScissor(box); R.setScissorTest(test); }
    R.setRenderTarget(null); g.priming = false; if (spot) spot.shadow.autoUpdate = auto; for (const m of spare) m.removeFromParent();
    for (const o of hidden) o.visible = false; for (const o of off) o.visible = true; for (const o of culled) o.frustumCulled = true;
  }
}
