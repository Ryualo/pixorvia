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
  uniforms: { tDiffuse: { value: null }, tBloom: { value: null }, uTexel: { value: new THREE.Vector2() }, uSharp: { value: 0 }, uT: { value: 0 }, uExposure: { value: 1 }, uGrain: { value: 1 }, uDread: { value: 0 }, uTear: { value: 0 }, uPunch: { value: 0 }, uBurn: { value: 0 }, uStage: { value: 0 }, uAspect: { value: 1.6 }, uRes: { value: new THREE.Vector2(960, 540) } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
  fragmentShader: /* glsl */`
    varying vec2 vUv; uniform sampler2D tDiffuse, tBloom; uniform float uT, uExposure, uDread, uTear, uPunch, uBurn, uStage, uAspect, uSharp, uGrain; uniform vec2 uRes, uTexel;
    float h(vec2 p){ p = fract(p*vec2(443.897,441.423)); p += dot(p, p.yx+19.19); return fract((p.x+p.y)*p.x); }
    vec3 aces(vec3 x){ x *= .72; return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14), 0., 1.); }
    void main(){
      vec2 c = vUv - .5; float r2 = dot(c*vec2(uAspect,1.), c*vec2(uAspect,1.));
      float k = .045 + uDread*.05, edge = .25 + .25*uAspect*uAspect;   // barrel, scaled so the corners land exactly on the frame
      vec2 uv = .5 + c*(1. + r2*k)/(1. + edge*k);
      if (uDread > .002) uv.x += (h(vec2(floor(uv.y*240.), floor(uT*24.))) - .5) * .0045 * uDread * uDread;
      float ca = (.0012 + .0055*uDread) * (.35 + r2*2.2);
      if (uTear > .002) {                                              // the tape comes off the head: bands of it slip sideways, a few at a time, never the same ones
        float k18 = floor(uT*17.), bands = mix(9., 38., h(vec2(floor(uT*8.), 3.1))), b = floor(uv.y*bands + h(vec2(k18, 9.))*3.), q = h(vec2(b*.37, k18*.71));
        if (q < uTear*.6) uv.x = fract(uv.x + (h(vec2(b*1.9, k18)) - .5)*.42*uTear); uv.y = fract(uv.y + step(.8, h(vec2(k18, 5.)))*uTear*.09); ca += .016*uTear*q;
      }
      vec3 mid = texture2D(tDiffuse, uv).rgb, col = vec3(texture2D(tDiffuse, uv + c*ca*2.).r, mid.g, texture2D(tDiffuse, uv - c*ca*2.).b);
      if (uSharp > 0.) {                                               // worked out smaller than it is shown (pace.js): put the edges back, but never past what is next to them
        vec3 n = texture2D(tDiffuse, uv + vec2(0., uTexel.y)).rgb, s = texture2D(tDiffuse, uv - vec2(0., uTexel.y)).rgb, e = texture2D(tDiffuse, uv + vec2(uTexel.x, 0.)).rgb, w = texture2D(tDiffuse, uv - vec2(uTexel.x, 0.)).rgb; vec3 m = mid;
        vec3 lo = min(m, min(min(n, s), min(e, w))), hi = max(m, max(max(n, s), max(e, w))); col = max(col + clamp(m + (m - (n + s + e + w)*.25)*uSharp, lo, hi) - m, 0.);
      }
      if (uPunch > .002) {                                             // hit, or something is coming at the lens faster than the shutter: smeared outward, the middle left sharp
        vec3 sm = col; float am = uPunch*.16*smoothstep(.0, .5, r2); for (int i = 1; i <= 5; i++) sm += texture2D(tDiffuse, uv - c*am*float(i)*.32).rgb; col = mix(col, sm/6., clamp(uPunch*1.6, 0., 1.));
      }
      col += texture2D(tBloom, uv).rgb;                                // too soft for its colours to come apart where you could see it
      if (uv.x < 0. || uv.y < 0. || uv.x > 1. || uv.y > 1.) col = vec3(0.);
      col = aces(col * uExposure * (1. + uBurn));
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
      col += uGrain * n * mix(.034, .014, smoothstep(.05, .5, l)) * (1. + uDread*.7);
      gl_FragColor = vec4(col, 1.);
    }`
};

export class PostFX {
  constructor(renderer, scene, camera, mobile) {
    this.r = renderer; this.scene = scene; this.camera = camera; this.dread = 0; this.scale = 1; this.tear = this.punch = this.burn = 0;                       // the last three belong to jumpscare.js: torn tape, a blow, too much light
    this.glow = true; this.bright = 1; this.usual = mobile ? 0 : 4; const size = renderer.getDrawingBufferSize(new THREE.Vector2());
    this.rt = new THREE.WebGLRenderTarget(size.x, size.y, { type: THREE.HalfFloatType, samples: mobile ? 0 : 4 });
    this.bloom = new Bloom(new THREE.Vector2(size.x, size.y), .34, .5, 1.05);
    this.cam = new THREE.ShaderMaterial(Camcorder); this.quad = new FullScreenQuad(this.cam);
    this.cam.uniforms.tDiffuse.value = this.rt.texture; this.cam.uniforms.tBloom.value = this.bloom.texture;
  }
  /** What the settings say (settings.js). samples: how smooth the edges are; undefined is what suits the machine. */
  options({ samples = this.usual, glow = true, grain = true, bright = 1 }) {
    if (this.rt.samples !== samples) { this.rt.samples = samples; this.rt.dispose(); } if (this.glow !== glow) { this.glow = glow; if (!glow) { const t = this.bloom.renderTargetsHorizontal[0], c = this.r.getClearColor(new THREE.Color()), a = this.r.getClearAlpha(); this.r.setClearColor(0, 0); this.r.setRenderTarget(t); this.r.clear(); this.r.setRenderTarget(null); this.r.setClearColor(c, a); } }
    this.cam.uniforms.uGrain.value = grain ? 1 : .22; this.bright = bright;                              // never none at all: without any the darkness comes apart into steps
  }
  /** scale: how much of the screen's size the 3D picture is worked out at. Everything after it is always full size. */
  resize(w, h, scale = this.scale) {
    const u = this.cam.uniforms, size = this.r.getDrawingBufferSize(u.uRes.value), x = Math.max(8, Math.round(size.x * scale)), y = Math.max(8, Math.round(size.y * scale)); this.scale = scale;
    if (x !== this.rt.width || y !== this.rt.height || !this.sized) { this.sized = true; this.rt.setSize(x, y); this.bloom.setSize(x, y); } u.uAspect.value = w / Math.max(1, h); u.uTexel.value.set(1 / x, 1 / y); u.uSharp.value = scale < 1 ? Math.min(1, (1 - scale) * 2.5) : 0;
  }
  render(dt, { dread = 0, stage = 0, exposure = 1 } = {}) {
    const u = this.cam.uniforms, r = this.r; this.dread += (dread - this.dread) * Math.min(1, dt * 3);
    u.uT.value = (u.uT.value + dt) % 100; u.uDread.value = this.dread; u.uStage.value = stage; u.uExposure.value = exposure * this.bright; u.uTear.value = this.tear; u.uPunch.value = this.punch; u.uBurn.value = this.burn;
    r.setRenderTarget(this.rt); r.render(this.scene, this.camera); if (this.glow) this.bloom.make(r, this.rt.texture); r.setRenderTarget(null); this.quad.render(r);
  }
}
