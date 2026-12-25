// ═══════════════════════════════════════════════════════════════════════════════
// Cheap camcorder optics: bloom, lens distortion, colour fringing, sensor noise,
// filmic tone mapping. Bypassed completely in performance mode.
// ═══════════════════════════════════════════════════════════════════════════════
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';

const Camcorder = {
  uniforms: { tDiffuse: { value: null }, uT: { value: 0 }, uExposure: { value: 1 }, uDread: { value: 0 }, uStage: { value: 0 }, uAspect: { value: 1.6 }, uRes: { value: new THREE.Vector2(960, 540) } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
  fragmentShader: /* glsl */`
    varying vec2 vUv; uniform sampler2D tDiffuse; uniform float uT, uExposure, uDread, uStage, uAspect; uniform vec2 uRes;
    float h(vec2 p){ p = fract(p*vec2(443.897,441.423)); p += dot(p, p.yx+19.19); return fract((p.x+p.y)*p.x); }
    vec3 aces(vec3 x){ x *= .72; return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14), 0., 1.); }
    void main(){
      vec2 c = vUv - .5; float r2 = dot(c*vec2(uAspect,1.), c*vec2(uAspect,1.));
      float k = .045 + uDread*.05, edge = .25 + .25*uAspect*uAspect;   // barrel, scaled so the corners land exactly on the frame
      vec2 uv = .5 + c*(1. + r2*k)/(1. + edge*k);
      uv.x += (h(vec2(floor(uv.y*240.), floor(uT*24.))) - .5) * .0045 * uDread * uDread;
      float ca = (.0012 + .0055*uDread) * (.35 + r2*2.2);
      vec3 col; col.r = texture2D(tDiffuse, uv + c*ca*2.).r; col.g = texture2D(tDiffuse, uv).g; col.b = texture2D(tDiffuse, uv - c*ca*2.).b;
      if (uv.x < 0. || uv.y < 0. || uv.x > 1. || uv.y > 1.) col = vec3(0.);
      col = aces(col * uExposure);
      float l = dot(col, vec3(.299,.587,.114));
      col = mix(vec3(l), col, .86);
      // Warm and slightly faded at first; sour and green once the ship stops pretending
      vec3 warm = col*vec3(1.03,1.,.93) + vec3(.004,.004,.008)*(1.-l);
      vec3 sour = mix(vec3(l), col, .72)*vec3(.94,1.03,.92);
      col = mix(warm, sour, uStage);
      col *= 1. - smoothstep(.12, .95, r2)*(.62 + uDread*.3);
      col = pow(max(col, 0.), vec3(1./2.2));
      vec2 cell = floor(vUv*uRes/1.5);
      float n = h(cell + fract(uT)*171.) + h(cell*1.37 + fract(uT)*93.) - 1.;
      col += n * mix(.034, .014, smoothstep(.05, .5, l)) * (1. + uDread*.7);
      gl_FragColor = vec4(col, 1.);
    }`
};

export class PostFX {
  constructor(renderer, scene, camera, mobile) {
    this.r = renderer; this.scene = scene; this.camera = camera; this.dread = 0;
    const size = renderer.getDrawingBufferSize(new THREE.Vector2());
    const rt = new THREE.WebGLRenderTarget(size.x, size.y, { type: THREE.HalfFloatType, samples: mobile ? 0 : 4 });
    this.composer = new EffectComposer(renderer, rt);
    this.composer.addPass(new RenderPass(scene, camera));
    this.bloom = new UnrealBloomPass(new THREE.Vector2(size.x / 2, size.y / 2), .34, .5, 1.05);
    this.composer.addPass(this.bloom);
    this.cam = new ShaderPass(Camcorder); this.composer.addPass(this.cam);
  }
  resize(w, h) { this.composer.setPixelRatio(this.r.getPixelRatio()); this.composer.setSize(w, h); this.cam.uniforms.uAspect.value = w / Math.max(1, h); this.r.getDrawingBufferSize(this.cam.uniforms.uRes.value); }
  render(dt, { dread = 0, stage = 0, exposure = 1 } = {}) {
    const u = this.cam.uniforms; this.dread += (dread - this.dread) * Math.min(1, dt * 3);
    u.uT.value = (u.uT.value + dt) % 100; u.uDread.value = this.dread; u.uStage.value = stage; u.uExposure.value = exposure;
    this.composer.render(dt);
  }
}
