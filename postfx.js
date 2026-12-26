// ═══════════════════════════════════════════════════════════════════════════════
// Cheap camcorder optics: bloom, lens distortion, colour fringing, sensor noise,
// filmic tone mapping. Bypassed completely in performance mode.
// ═══════════════════════════════════════════════════════════════════════════════
import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';

/** The same bloom, handed over as a picture of its own instead of painted back over the scene: that meant going through every antialiasing sample a second time. */
class Bloom extends UnrealBloomPass {
  constructor(size, ...a) {
    super(size, ...a);
    // Blurring across a picture of the same size can take two neighbours for the price of one
    const pair = m => { const c = m.uniforms.gaussianCoefficients.value, n = c.length, W = [], O = []; for (let i = 1; i < n; i += 2) { const w = c[i] + (c[i + 1] || 0); W.push(w); O.push(i + (c[i + 1] || 0) / w); }
      return new THREE.ShaderMaterial({ defines: { N: W.length }, uniforms: { colorTexture: { value: null }, invSize: m.uniforms.invSize, direction: { value: null }, w0: { value: c[0] }, W: { value: W }, O: { value: O } }, vertexShader: m.vertexShader, fragmentShader: `
        varying vec2 vUv; uniform sampler2D colorTexture; uniform vec2 invSize, direction; uniform float w0, W[N], O[N];
        void main(){ vec3 s = texture2D(colorTexture, vUv).rgb * w0; float t = w0; for (int i = 0; i < N; i++) { vec2 o = direction*invSize*O[i]; s += (texture2D(colorTexture, vUv + o).rgb + texture2D(colorTexture, vUv - o).rgb)*W[i]; t += 2.*W[i]; } gl_FragColor = vec4(s/t, 1.); }` }); };
    for (const t of [this.renderTargetBright, ...this.renderTargetsHorizontal, ...this.renderTargetsVertical]) t.depthBuffer = false;
    this.quick = this.separableBlurMaterials.map(pair); this.quad = new FullScreenQuad(null); this.texture = this.renderTargetsHorizontal[0].texture;
  }
  make(r, source) {
    const q = this.quad, go = (m, to) => { q.material = m; r.setRenderTarget(to); q.render(r); }, blur = (m, from, dir, to) => { m.uniforms.colorTexture.value = from.texture; m.uniforms.direction.value = dir; go(m, to); };
    this.highPassUniforms.tDiffuse.value = source; this.highPassUniforms.luminosityThreshold.value = this.threshold; go(this.materialHighPassFilter, this.renderTargetBright);
    let from = this.renderTargetBright;
    for (let i = 0; i < this.nMips; i++) { blur(i ? this.separableBlurMaterials[i] : this.quick[0], from, UnrealBloomPass.BlurDirectionX, this.renderTargetsHorizontal[i]); blur(this.quick[i], this.renderTargetsHorizontal[i], UnrealBloomPass.BlurDirectionY, this.renderTargetsVertical[i]); from = this.renderTargetsVertical[i]; }
    const u = this.compositeMaterial.uniforms; u.bloomStrength.value = this.strength; u.bloomRadius.value = this.radius; u.bloomTintColors.value = this.bloomTintColors; go(this.compositeMaterial, this.renderTargetsHorizontal[0]);
  }
}

const Camcorder = {
  uniforms: { tDiffuse: { value: null }, tBloom: { value: null }, uTexel: { value: new THREE.Vector2() }, uSharp: { value: 0 }, uT: { value: 0 }, uExposure: { value: 1 }, uDread: { value: 0 }, uStage: { value: 0 }, uAspect: { value: 1.6 }, uHit: { value: 0 }, uGrip: { value: 0 }, uDrain: { value: 0 }, uTurn: { value: 0 }, uRes: { value: new THREE.Vector2(960, 540) } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
  fragmentShader: /* glsl */`
    varying vec2 vUv; uniform sampler2D tDiffuse, tBloom; uniform float uT, uExposure, uDread, uStage, uAspect, uSharp, uHit, uGrip, uDrain, uTurn; uniform vec2 uRes, uTexel;
    float h(vec2 p){ p = fract(p*vec2(443.897,441.423)); p += dot(p, p.yx+19.19); return fract((p.x+p.y)*p.x); }
    vec3 aces(vec3 x){ x *= .72; return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14), 0., 1.); }
    void main(){
      vec2 c = vUv - .5; float r2 = dot(c*vec2(uAspect,1.), c*vec2(uAspect,1.));
      float k = .045 + uDread*.05, edge = .25 + .25*uAspect*uAspect;   // barrel, scaled so the corners land exactly on the frame
      vec2 uv = .5 + c*(1. + r2*k)/(1. + edge*k);
      // While it has you (jumpscare.js). Grip: the glass gives, unevenly. Turn: the middle of the picture goes round further than the edges
      if (uGrip > .002) { vec2 g = uv - .5; g *= 1. - uGrip*.16*(1. - r2*1.5)*(1. + .35*sin(atan(g.y, g.x)*3. + uT*5.)); uv = .5 + g; }
      if (abs(uTurn) > .002) { vec2 g = (uv - .5)*vec2(uAspect,1.); float a = uTurn*exp(-r2*5.); g = mat2(cos(a), -sin(a), sin(a), cos(a))*g; uv = .5 + g/vec2(uAspect,1.); }
      if (uDread > .002) uv.x += (h(vec2(floor(uv.y*240.), floor(uT*24.))) - .5) * .0045 * uDread * uDread;
      float ca = (.0012 + .0055*uDread + .02*uHit) * (.35 + r2*2.2);
      vec3 mid = texture2D(tDiffuse, uv).rgb, col = vec3(texture2D(tDiffuse, uv + c*ca*2.).r, mid.g, texture2D(tDiffuse, uv - c*ca*2.).b);
      if (uHit > .01 || uDrain > .01) {                                // struck: it runs outwards from the middle. Coming round: only the edges won't settle
        float w = uHit*.1 + uDrain*.03*smoothstep(.02, .4, r2), j = h(vUv*uRes + uT)*.2; vec3 s = col; for (int i = 1; i < 6; i++) s += texture2D(tDiffuse, uv - c*w*(float(i)*.2 + j)).rgb; col = mix(col, s/6., clamp(uHit*2. + uDrain, 0., 1.));
      } else if (uSharp > 0.) {                                               // worked out smaller than it is shown (pace.js): put the edges back, but never past what is next to them
        vec3 n = texture2D(tDiffuse, uv + vec2(0., uTexel.y)).rgb, s = texture2D(tDiffuse, uv - vec2(0., uTexel.y)).rgb, e = texture2D(tDiffuse, uv + vec2(uTexel.x, 0.)).rgb, w = texture2D(tDiffuse, uv - vec2(uTexel.x, 0.)).rgb; vec3 m = mid;
        vec3 lo = min(m, min(min(n, s), min(e, w))), hi = max(m, max(max(n, s), max(e, w))); col = max(col + clamp(m + (m - (n + s + e + w)*.25)*uSharp, lo, hi) - m, 0.);
      }
      col += texture2D(tBloom, uv).rgb;                                // too soft for its colours to come apart where you could see it
      if (uv.x < 0. || uv.y < 0. || uv.x > 1. || uv.y > 1.) col = vec3(0.);
      col = aces(col * uExposure);
      float l = dot(col, vec3(.299,.587,.114));
      col = mix(vec3(l), col, .86);
      // Warm and slightly faded at first; sour and green once the ship stops pretending
      vec3 warm = col*vec3(1.03,1.,.93) + vec3(.004,.004,.008)*(1.-l);
      vec3 sour = mix(vec3(l), col, .72)*vec3(.94,1.03,.92);
      col = mix(warm, sour, uStage);
      col *= 1. - smoothstep(.12, .95, r2)*(.62 + uDread*.3);
      if (uGrip > .002) { col *= 1. - uGrip*.75*smoothstep(.06, .5, r2); col.gb *= 1. - uGrip*.45*smoothstep(.0, .45, r2); }                   // the blood going out of your eyes
      if (uDrain > .002) { float q = dot(col, vec3(.299,.587,.114)); col = mix(col, vec3(q)*vec3(1.,.95,.9), uDrain*.72); col *= 1. - uDrain*.6*smoothstep(.05, .55, r2); }
      col *= 1. + uHit*.3;
      col = pow(max(col, 0.), vec3(1./2.2));
      vec2 cell = floor(vUv*uRes/1.5);
      float n = h(cell + fract(uT)*171.) + h(cell*1.37 + fract(uT)*93.) - 1.;
      col += n * mix(.034, .014, smoothstep(.05, .5, l)) * (1. + uDread*.7);
      gl_FragColor = vec4(col, 1.);
    }`
};

export class PostFX {
  constructor(renderer, scene, camera, mobile) {
    this.r = renderer; this.scene = scene; this.camera = camera; this.dread = 0; this.scale = 1;
    const size = renderer.getDrawingBufferSize(new THREE.Vector2());
    this.rt = new THREE.WebGLRenderTarget(size.x, size.y, { type: THREE.HalfFloatType, samples: mobile ? 0 : 4 });
    this.bloom = new Bloom(new THREE.Vector2(size.x, size.y), .34, .5, 1.05);
    this.cam = new THREE.ShaderMaterial(Camcorder); this.quad = new FullScreenQuad(this.cam);
    this.cam.uniforms.tDiffuse.value = this.rt.texture; this.cam.uniforms.tBloom.value = this.bloom.texture;
  }
  /** scale: how much of the screen's size the 3D picture is worked out at. Everything after it is always full size. */
  resize(w, h, scale = this.scale) {
    const u = this.cam.uniforms, size = this.r.getDrawingBufferSize(u.uRes.value), x = Math.max(8, Math.round(size.x * scale)), y = Math.max(8, Math.round(size.y * scale)); this.scale = scale;
    if (x !== this.rt.width || y !== this.rt.height || !this.sized) { this.sized = true; this.rt.setSize(x, y); this.bloom.setSize(x, y); } u.uAspect.value = w / Math.max(1, h); u.uTexel.value.set(1 / x, 1 / y); u.uSharp.value = scale < 1 ? Math.min(1, (1 - scale) * 2.5) : 0;
  }
  /** shot: what is being done to you, if anything: { hit, grip, drain, turn }, each 0 when it is over. */
  render(dt, { dread = 0, stage = 0, exposure = 1, shot = null } = {}) {
    const u = this.cam.uniforms, r = this.r; this.dread += (dread - this.dread) * Math.min(1, dt * 3);
    u.uT.value = (u.uT.value + dt) % 100; u.uDread.value = this.dread; u.uStage.value = stage; u.uExposure.value = exposure; u.uHit.value = shot?.hit || 0; u.uGrip.value = shot?.grip || 0; u.uDrain.value = shot?.drain || 0; u.uTurn.value = shot?.turn || 0;
    r.setRenderTarget(this.rt); r.render(this.scene, this.camera); this.bloom.make(r, this.rt.texture); r.setRenderTarget(null); this.quad.render(r);
  }
}
