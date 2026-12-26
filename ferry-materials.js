// ═══════════════════════════════════════════════════════════════════════════════
// Surfaces and shared lighting for the M/F Halcyon.
//
//  • bakeSurface()  paints albedo + height + roughness per pixel and derives a normal map
//  • SHARED         uniforms every lit material reads (light grid, lamps, stage, time)
//  • lit()          a MeshStandardMaterial that also samples the ship-wide light grid,
//                   so every ceiling lamp on the deck lights its surroundings (with
//                   walls blocking it) without costing a real-time light
// ═══════════════════════════════════════════════════════════════════════════════
import * as THREE from 'three';

export const mulberry32 = s => () => {
  s = s + 0x6D2B79F5 | 0;
  let t = Math.imul(s ^ s >>> 15, 1 | s);
  t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
  return ((t ^ t >>> 14) >>> 0) / 4294967296;
};
const clamp01 = x => x < 0 ? 0 : x > 1 ? 1 : x;
const mix = (a, b, t) => a + (b - a) * t;
const step = (e0, e1, x) => { const t = clamp01((x - e0) / (e1 - e0)); return t * t * (3 - 2 * t); };

// ─── Tileable value noise ────────────────────────────────────────────────────
const TABLE = new Float32Array(65536);
{ const r = mulberry32(90210); for (let i = 0; i < 65536; i++) TABLE[i] = r(); }
const wrap = (a, per) => ((a % per) + per) % per;
function vnoise(x, y, per, salt) {
  const xi = Math.floor(x), yi = Math.floor(y); let fx = x - xi, fy = y - yi; fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy);
  let x0 = xi, y0 = yi; if (x0 < 0 || x0 >= per) x0 = wrap(x0, per); if (y0 < 0 || y0 >= per) y0 = wrap(y0, per); const x1 = x0 + 1 === per ? 0 : x0 + 1, y1 = y0 + 1 === per ? 0 : y0 + 1;
  const p = x0 * 157 + salt * 3571, q = x1 * 157 + salt * 3571, r = y0 * 7919, t = y1 * 7919, a = TABLE[p + r & 65535], b = TABLE[q + r & 65535], c = TABLE[p + t & 65535], d = TABLE[q + t & 65535];
  return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
}
// u,v in 0..1
const fbm = (u, v, f, oct, salt) => {
  let s = 0, a = .5, n = 0;
  for (let i = 0; i < oct; i++) { s += a * vnoise(u * f, v * f, f, salt + i); n += a; a *= .5; f *= 2; }
  return s / n;
};

function toTexture(canvas, srgb, repeat = true) {
  const t = new THREE.CanvasTexture(canvas);
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.anisotropy = 8;
  return t;
}

/** fn(u, v, out) writes out.r/g/b (0..255), out.h (0..1 height), out.k (0..1 roughness). v = 0 is the top. */
function bakeSurface(w, h, strength, fn) {
  const mk = () => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
  const cc = mk(), cn = mk(), cr = mk();
  const gc = cc.getContext('2d'), gn = cn.getContext('2d'), gr = cr.getContext('2d');
  const ic = gc.createImageData(w, h), inn = gn.createImageData(w, h), ir = gr.createImageData(w, h);
  const H = new Float32Array(w * h), o = { r: 0, g: 0, b: 0, h: 0, k: 1 };
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x, j = i << 2;
    fn((x + .5) / w, (y + .5) / h, o);
    H[i] = o.h;
    ic.data[j] = o.r; ic.data[j + 1] = o.g; ic.data[j + 2] = o.b; ic.data[j + 3] = 255;
    const k = clamp01(o.k) * 255;
    ir.data[j] = ir.data[j + 1] = ir.data[j + 2] = k; ir.data[j + 3] = 255;
  }
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x, j = i << 2;
    const dx = (H[y * w + (x + 1) % w] - H[y * w + (x + w - 1) % w]) * strength;
    const dy = (H[((y + 1) % h) * w + x] - H[((y + h - 1) % h) * w + x]) * strength;
    const l = 1 / Math.hypot(dx, dy, 1);
    inn.data[j] = (-dx * l * .5 + .5) * 255;
    inn.data[j + 1] = (dy * l * .5 + .5) * 255;
    inn.data[j + 2] = (l * .5 + .5) * 255; inn.data[j + 3] = 255;
  }
  gc.putImageData(ic, 0, 0); gn.putImageData(inn, 0, 0); gr.putImageData(ir, 0, 0);
  return { map: toTexture(cc, true), normalMap: toTexture(cn, false), roughnessMap: toTexture(cr, false) };
}

// ═══════════════════════════════════════════════════════════════════════════════
// SHARED UNIFORMS
// ═══════════════════════════════════════════════════════════════════════════════
const blank = new THREE.DataTexture(new Float32Array(4), 1, 1, THREE.RGBAFormat, THREE.FloatType);
blank.needsUpdate = true;
export const SHARED = {
  uGrid: { value: blank },          // R lamp light, G emergency light
  uLamp: { value: blank },          // per-cell lamp brightness, for mirror-like reflections
  uMap: { value: new THREE.Vector4(45, 5, 4.4, 1) },   // n, cell, corridor lamp height, lamp reflections on
  uTime: { value: 0 },
  uStage: { value: 0 },             // 0 = an ordinary ferry … 1 = it was never a ferry
  uWater: { value: 0 },             // flood coverage 0..1
  uTilt: { value: new THREE.Vector2(0, 0) },           // how far over she is: the water finds the low side
  uWarm: { value: new THREE.Color(1, .82, .6) },
  uRed: { value: new THREE.Color(1, .09, .03) },
  uEater: { value: new THREE.Vector4(0, -99, 0, 0) },  // the monster drinks light: xyz + strength
  uGain: { value: 1 }
};

// Most lamps don't reach most of the ship, and nothing times anything is nothing: don't do the sums. Looks the same to the last digit.
{ const C = THREE.ShaderChunk, put = (n, a, b) => { C[n] = C[n].replace(a, b); };
  put('lights_physical_pars_fragment', /(void RE_Direct_Physical\([^{]*\{)/, `$1
  if ( directLight.color == vec3( 0.0 ) ) return;`);
  put('lights_physical_pars_fragment', /(vec3 irradiance = dotNL \* directLight\.color;)/, `$1
  #ifndef USE_CLEARCOAT
  if ( dotNL == 0.0 ) return;
  #endif`);
  // A surface that faces away from the torch has no use for its shadow
  put('lights_fragment_begin', /directLight\.visible && receiveShadow \) \? getShadow\( spotShadowMap/g, 'directLight.visible && receiveShadow && ( NEEDS_ALL_SHADOW || dot( geometryNormal, directLight.direction ) > 0.0 ) ) ? getShadow( spotShadowMap');
  put('lights_physical_pars_fragment', /^/, `#ifdef USE_CLEARCOAT
#define NEEDS_ALL_SHADOW true
#else
#define NEEDS_ALL_SHADOW false
#endif
`); }

const GLSL_COMMON = /* glsl */`
uniform sampler2D uGrid, uLamp;
uniform vec4 uMap, uEater;
uniform vec3 uWarm, uRed;
uniform float uTime, uStage, uWater, uGain;
vec2 shipLight(vec3 p, vec3 n){
  vec2 q = p.xz + n.xz * .42;
  vec2 g = texture2D(uGrid, (q / uMap.y + .5) / uMap.x).rg;
  float ly = max(2., texture2D(uLamp, (floor(q / uMap.y + .5) + .5) / uMap.x).g);   // rooms hang their lamps higher
  float h = clamp(p.y / ly, 0., 1.);
  // Lamps sit in the ceiling: floors catch everything, walls glow near the top, ceilings only get bounce
  float facing = n.y > 0. ? mix(.62, 1., n.y) : mix(.62, .3, -n.y);
  float wall = mix(.72, 1.18, h * h) * (1. - abs(n.y)) + abs(n.y);
  float corner = mix(.55, 1., smoothstep(0., .34, p.y)) * (1. - abs(n.y)) + abs(n.y);
  g.r *= facing * wall * corner;
  g.g *= mix(1.25, .35, h);
  g *= exp(-max(p.y - ly - .15, 0.) * .5);                                          // above the lamps there is only dark
  float e = length(p - uEater.xyz);
  float eat = 1. - uEater.w * (1. - smoothstep(.5, 3.6, e));
  return g * vec2(eat, mix(1., eat, .5)) * uGain;
}
// Follow a reflected ray up to the ceiling and see whether it lands on a lit lamp
float lampMirror(vec3 p, vec3 r, float blur){
  if (r.y < .06) return 0.;
  float ly = max(2., texture2D(uLamp, (floor(p.xz / uMap.y + .5) + .5) / uMap.x).g); if (p.y > ly - .1) return 0.;
  vec3 q = p + r * ((ly - p.y) / r.y);
  vec2 c = q.xz / uMap.y; vec2 id = floor(c + .5); vec2 f = (c - id) * uMap.y;
  vec2 d = abs(f) - vec2(.95, .2);
  float m = 1. - smoothstep(0., .04 + blur, max(d.x, d.y));
  float far = 1. - smoothstep(9., 20., length(q.xz - p.xz));
  return m * far * texture2D(uLamp, (id + .5) / uMap.x).r;
}
float hash21(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float vn2(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f);
  return mix(mix(hash21(i), hash21(i+vec2(1,0)), f.x), mix(hash21(i+vec2(0,1)), hash21(i+vec2(1,1)), f.x), f.y); }
`;
export { GLSL_COMMON };

/** Adds the light grid (and optional mirror lamps) to any MeshStandard/Physical material. */
export function patchLit(mat, { mirror = 0, extraVertex = null, extraFragment = null, key = '' } = {}) {
  mat.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, SHARED, mat.userData.uniforms || {});
    sh.vertexShader = 'varying vec3 vWP;\n' + sh.vertexShader.replace('#include <project_vertex>', `
      #include <project_vertex>
      vec4 wpos = vec4(transformed, 1.);
      #ifdef USE_INSTANCING
        wpos = instanceMatrix * wpos;
      #endif
      vWP = (modelMatrix * wpos).xyz;`);
    sh.fragmentShader = 'varying vec3 vWP;\n' + GLSL_COMMON + sh.fragmentShader.replace('#include <lights_fragment_maps>', `
      #include <lights_fragment_maps>
      vec3 wN = inverseTransformDirection(normal, viewMatrix);
      vec2 sl = shipLight(vWP, wN);
      irradiance += (uWarm * sl.r + uRed * sl.g) * PI;
      ${mirror ? `{
        vec3 wV = normalize(cameraPosition - vWP);
        vec3 wR = reflect(-wV, wN);
        float fr = mix(.05, 1., pow(1. - clamp(dot(wN, wV), 0., 1.), 4.));
        float gl = 1. - material.roughness;
        radiance += uWarm * lampMirror(vWP, wR, material.roughness * 1.2) * fr * gl * ${mirror.toFixed(2)} * uMap.w;
      }` : ''}`);
    if (mirror) sh.fragmentShader = sh.fragmentShader.replace('#include <lights_fragment_end>', `
      #include <lights_fragment_end>
      reflectedLight.indirectSpecular += radiance;`);
    extraVertex?.(sh);
    extraFragment?.(sh);
  };
  mat.customProgramCacheKey = () => 'ferry1_' + mirror + key;
  return mat;
}
export const lit = (params, opts) => patchLit(new THREE.MeshStandardMaterial(params), opts);

// ═══════════════════════════════════════════════════════════════════════════════
// THE SHIP'S SURFACES
// ═══════════════════════════════════════════════════════════════════════════════
const S = {};

function corridorWall() {
  // 2 m wide × full height: cream laminate over a teal kick panel, aluminium rail between
  return bakeSurface(512, 512, 5, (u, v, o) => {
    const grain = fbm(u, v, 48, 2, 3), blot = fbm(u, v, 5, 4, 11), y = v;
    const seam = Math.min(u, 1 - u) * 512, seamMid = Math.abs(u - .5) * 512;
    const s = Math.min(seam, seamMid);
    let r, g, b, k = .58, h = .5 + grain * .03;
    if (y < .60) { r = 206; g = 200; b = 182; }
    else if (y < .635) { r = 150; g = 150; b = 144; h = .62; k = .32; }
    else if (y < .955) { r = 66; g = 96; b = 98; k = .5; h = .5 + vnoise(u * 128, v * 8, 128, 5) * .05; }
    else { r = 40; g = 42; b = 42; k = .55; h = .6; }
    const lum = .86 + grain * .1 + blot * .12;
    r *= lum; g *= lum; b *= lum;
    if (s < 2.2 && y < .955) { r *= .45; g *= .45; b *= .45; h -= .3; k = .8; }
    // Damp wicking up from the skirting and tired streaks from the ceiling joint
    const damp = step(.72, 1, y + (blot - .5) * .5) * .5;
    const streak = step(.62, .85, vnoise(u * 40, .5, 40, 21)) * step(.55, 0, y) * .3 * fbm(u, v, 9, 2, 40);
    const d = 1 - damp - streak;
    o.r = r * d; o.g = g * (d + damp * .06); o.b = b * d; o.h = h; o.k = k - damp * .25;
    // Scuffs at trolley height
    if (y > .66 && y < .9 && vnoise(u * 20, v * 160, 160, 77) > .93) { o.r *= .72; o.g *= .72; o.b *= .72; }
  });
}
function steelWall(green) {
  // Painted ship's plate: weld seams, stiffeners, rust weeping from the bolts
  return bakeSurface(512, 512, 7, (u, v, o) => {
    const blot = fbm(u, v, 4, 5, 60), fine = fbm(u, v, 64, 2, 61);
    let h = .5 + fbm(u, v, 3, 2, 66) * .5 + fine * .03;
    const weld = Math.min(Math.abs(v - .33), Math.abs(v - .8)) * 512, rib = Math.abs(u - .5) * 512;
    if (weld < 4) h += .12 + fine * .1;
    if (rib < 9) h += .35;
    const bx = (u * 8) % 1 - .5, by = Math.abs(v - .36) * 512, bolt = Math.hypot(bx * 64, by);
    if (bolt < 6) h += .3;
    const runs = step(.55, .9, vnoise(u * 64, .5, 64, 71)) * step(.36, .42, v) * step(1, .45, v);
    const rust = clamp01(step(.62, .8, blot) + runs * .7 * fbm(u, v, 14, 2, 73) + step(.93, 1, v + (blot - .5) * .1) * .8);
    const base = green ? [92, 112, 100] : [176, 178, 170], lum = .82 + blot * .2 + fine * .06;
    o.r = mix(base[0] * lum, 92, rust); o.g = mix(base[1] * lum, 48, rust); o.b = mix(base[2] * lum, 24, rust);
    if (v > .82 && !green) { o.r *= .5; o.g *= .55; o.b *= .6; }
    o.h = h - rust * .15 * fine; o.k = mix(.42, .92, rust);
  });
}
function veneerWall() {
  return bakeSurface(512, 512, 5, (u, v, o) => {
    const panel = Math.min(Math.abs((u * 2) % 1), 1 - (u * 2) % 1) * 256, id = Math.floor(u * 2);
    const w = fbm(u, v, 3, 2, 80) * .35;
    const ring = Math.sin((u * 30 + w * 22 + id * 9) * 6.28) * .5 + .5;
    const fibre = vnoise(u * 256, v * 10, 256, 82), lum = .55 + ring * .18 + fibre * .22;
    o.r = 122 * lum; o.g = 74 * lum; o.b = 44 * lum; o.h = .5 + fibre * .06; o.k = .38 + fibre * .2;
    if (panel < 3) { o.r *= .3; o.g *= .3; o.b *= .3; o.h -= .3; }
    if (v > .95) { o.r = 26; o.g = 22; o.b = 20; o.h = .65; }
    if (Math.abs(v - .34) < .008) { o.r = 170; o.g = 140; o.b = 82; o.k = .25; o.h = .7; }
  });
}
function carpet(kind) {
  // The kind of carpet that exists only on ferries: designed to hide everything
  return bakeSurface(512, 512, 4, (u, v, o) => {
    const pile = TABLE[((u * 512 | 0) * 31 + (v * 512 | 0) * 1777) & 65535], worn = fbm(u, v, 3, 4, 100), t = 4;
    const x = (u * t) % 1 - .5, y = (v * t) % 1 - .5, d = Math.hypot(x, y), a = Math.atan2(y, x);
    let r, g, b;
    if (kind === 0) {
      r = 36; g = 43; b = 70;
      const petal = .34 + .09 * Math.cos(a * 6);
      if (Math.abs(d - petal) < .028) { r = 164; g = 122; b = 62; }
      else if (d < .1) { r = 128; g = 44; b = 44; }
      else if (Math.abs(Math.abs(x) + Math.abs(y) - .62) < .03) { r = 126; g = 58; b = 84; }
    } else {
      r = 104; g = 34; b = 42;
      const s = Math.sin((x + y) * 25.13) * Math.sin((x - y) * 25.13);
      if (s > .55) { r = 74; g = 20; b = 38; } else if (s < -.8) { r = 198; g = 146; b = 88; }
    }
    const lum = .6 + pile * .5, wear = step(.5, .8, worn) * .35;
    o.r = mix(r * lum, 60, wear); o.g = mix(g * lum, 52, wear); o.b = mix(b * lum, 46, wear);
    const stain = step(.6, .72, fbm(u, v, 4, 3, 120)) * (kind ? .16 : .34);
    o.r *= 1 - stain; o.g *= 1 - stain; o.b *= 1 - stain;
    o.h = pile * .5; o.k = .96 - stain * .3;
  });
}
function lino() {
  return bakeSurface(512, 512, 3, (u, v, o) => {
    const t = 8, ix = Math.floor(u * t), iy = Math.floor(v * t);
    const fx = Math.min((u * t) % 1, 1 - (u * t) % 1), fy = Math.min((v * t) % 1, 1 - (v * t) % 1);
    const dark = (ix + iy) & 1, sp = fbm(u, v, 64, 2, 140), grime = fbm(u, v, 5, 4, 141);
    const c = dark ? [52, 74, 72] : [178, 172, 150], lum = .75 + sp * .25;
    const edge = Math.min(fx, fy) < .016 ? .5 : 1, dirt = step(.5, .85, grime) * .45 + (1 - edge) * .3;
    o.r = c[0] * lum * edge * (1 - dirt); o.g = c[1] * lum * edge * (1 - dirt * .95); o.b = c[2] * lum * edge * (1 - dirt);
    o.h = .5 - (1 - edge) * .3; o.k = .2 + dirt * .6 + sp * .08;
  });
}
function deckPlate() {
  // Non-slip painted steel with raised tread and tyre polish
  return bakeSurface(512, 512, 8, (u, v, o) => {
    const t = 16, ix = Math.floor(u * t), iy = Math.floor(v * t);
    let x = (u * t) % 1 - .5, y = (v * t) % 1 - .5;
    if ((ix + iy) & 1) [x, y] = [y, x];
    const bar = Math.max(0, 1 - Math.hypot(x * 1.15, y * 4.6) * 2), wear = fbm(u, v, 4, 5, 150), fine = fbm(u, v, 80, 2, 151);
    const paint = 1 - step(.52, .66, wear + bar * .16), rust = step(.6, .82, fbm(u, v, 6, 4, 155));
    o.r = mix(70, 52, paint) * (.75 + fine * .4); o.g = mix(76, 80, paint) * (.75 + fine * .4); o.b = mix(74, 74, paint) * (.75 + fine * .4);
    o.r = mix(o.r, 86, rust * .8); o.g = mix(o.g, 44, rust * .8); o.b = mix(o.b, 24, rust * .8);
    o.h = bar > .1 ? .75 : .4 + fine * .04; o.k = mix(.3, .55, paint) + rust * .35;
  });
}
function ceiling() {
  return bakeSurface(256, 256, 5, (u, v, o) => {
    const p = (v * 8) % 1, gap = Math.min(p, 1 - p) * 32, blot = fbm(u, v, 4, 4, 170);
    const lum = .8 + blot * .18, stain = step(.7, .9, fbm(u, v, 3, 3, 172)) * .4;
    o.r = 176 * lum * (1 - stain * .6); o.g = 174 * lum * (1 - stain * .85); o.b = 164 * lum * (1 - stain);
    o.h = gap < 1.6 ? 0 : .5; o.k = .55 + stain * .3;
    if (gap < 1.6) { o.r *= .22; o.g *= .22; o.b *= .22; }
  });
}
function lampTexture() {
  const c = document.createElement('canvas'); c.width = 128; c.height = 32;
  const g = c.getContext('2d');
  g.fillStyle = '#fff'; g.fillRect(0, 0, 128, 32);
  const e = g.createLinearGradient(0, 0, 0, 32);
  e.addColorStop(0, 'rgba(90,80,60,.75)'); e.addColorStop(.3, 'rgba(90,80,60,0)');
  e.addColorStop(.7, 'rgba(90,80,60,0)'); e.addColorStop(1, 'rgba(90,80,60,.75)');
  g.fillStyle = e; g.fillRect(0, 0, 128, 32);
  g.fillStyle = 'rgba(40,34,24,.55)';                        // years of dead insects in the diffuser
  const r = mulberry32(5); for (let i = 0; i < 26; i++) g.fillRect(4 + r() * 120, 9 + r() * 14, 1 + r() * 2, 1);
  return toTexture(c, true);
}

// ─── Text atlases ────────────────────────────────────────────────────────────
export const PLATES = 64;                       // 8 × 8 cabin numbers; the last cell is always yours
export const PLAYER_CABIN = '0417';
function plateAtlas() {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 512;
  const g = c.getContext('2d'); g.textAlign = 'center'; g.textBaseline = 'middle';
  for (let i = 0; i < PLATES; i++) {
    const x = (i % 8) * 128, y = (i >> 3) * 64;
    g.fillStyle = '#17212b'; g.fillRect(x, y, 128, 64);
    g.strokeStyle = '#a99763'; g.lineWidth = 3; g.strokeRect(x + 5, y + 5, 118, 54);
    g.fillStyle = '#e9dfc0'; g.font = 'bold 38px Georgia, serif';
    g.fillText(i === PLATES - 1 ? PLAYER_CABIN : '04' + String(i + 1 >= 17 ? i + 2 : i + 1).padStart(2, '0'), x + 64, y + 35);
  }
  return toTexture(c, true, false);
}
// Rows are stages, columns are signs: the same sign says something else later on.
export const SIGNS = [
  ['← CABINS 0401–0438', 'RECEPTION →', 'MUSTER STATION B', 'CAR DECK ↓', 'QUIET PLEASE', 'BAR & CAFETERIA →', 'SUN DECK ↑', 'EXIT →'],
  ['← CABINS 0417–0417', 'RECEPTION →', 'MUSTER STATION B', 'CAR DECK ↓', 'QUIET', '← BAR & CAFETERIA →', 'DECK ↓', 'EXIT ↺'],
  ['← 0417', 'NO RECEPTION', 'EVERYONE IS AT B', 'DECK ↓ DECK ↓', 'IT IS LISTENING', 'BAR IS CLOSED', 'NO SUN DECK', 'EXIT ← →'],
  ['← YOU', 'YOU →', 'THEY DID MUSTER', '↓ ↓ ↓ ↓ ↓', 'HUSH', 'THERE IS NO SHIP', 'THERE IS NO SEA', 'NO EXIT']
];
function signAtlas() {
  const c = document.createElement('canvas'); c.width = 2048; c.height = 512;
  const g = c.getContext('2d'); g.textAlign = 'center'; g.textBaseline = 'middle';
  SIGNS.forEach((row, r) => row.forEach((s, i) => {
    const x = (i % 4) * 512, y = r * 128 + (i >> 2) * 64;
    const exit = i === 7;
    g.fillStyle = exit ? '#0c5a3a' : '#1c2d44'; g.fillRect(x, y, 512, 64);
    g.fillStyle = exit ? '#d8ffe9' : '#e4e6e0'; g.font = 'bold 34px Arial, sans-serif';
    g.fillText(s, x + 256, y + 34, 490);
  }));
  return toTexture(c, true, false);
}
function posterAtlas() {
  // 4 posters: deck plan, sailing times, missing notice, sunny ferry
  const c = document.createElement('canvas'); c.width = 1024; c.height = 512;
  const g = c.getContext('2d'); const r = mulberry32(44);
  g.fillStyle = '#e4ddc8'; g.fillRect(0, 0, 256, 512);
  g.fillStyle = '#22354f'; g.font = 'bold 26px Arial'; g.fillText('DECK 4', 20, 42); g.font = '13px Arial'; g.fillText('M/F HALCYON', 20, 62);
  g.strokeStyle = '#22354f'; g.lineWidth = 2; g.strokeRect(40, 84, 176, 360);
  for (let y = 96; y < 430; y += 16) for (let x = 52; x < 200; x += 36) if (r() < .82) g.strokeRect(x, y, 28, 12);
  g.fillStyle = '#c0261c'; g.beginPath(); g.arc(128, 268, 7, 0, 7); g.fill(); g.font = 'bold 14px Arial'; g.fillText('YOU ARE HERE', 142, 273);
  g.fillStyle = '#1c2d44'; g.fillRect(256, 0, 256, 512);
  g.fillStyle = '#e9dfc0'; g.font = 'bold 28px Georgia'; g.fillText('SAILINGS', 280, 48); g.font = '18px Courier New';
  for (let i = 0; i < 11; i++) g.fillText('DEP 23:40   ARR --:--', 278, 96 + i * 34);
  g.fillStyle = '#d9d6cb'; g.fillRect(512, 0, 256, 512);
  g.fillStyle = '#111'; g.font = 'bold 40px Arial'; g.fillText('MISSING', 548, 60);
  const f = g.createRadialGradient(640, 200, 8, 640, 210, 110); f.addColorStop(0, '#8d877b'); f.addColorStop(.6, '#5b564e'); f.addColorStop(1, '#2c2a27');
  g.fillStyle = f; g.fillRect(552, 92, 176, 220); g.fillStyle = '#2a2724'; g.fillRect(598, 176, 26, 9); g.fillRect(656, 176, 26, 9); g.fillRect(612, 252, 56, 7);
  g.fillStyle = '#111'; g.font = '17px Arial'; g.fillText('LAST SEEN ON DECK 4', 556, 350); g.fillText('CARRYING A CAMCORDER', 548, 376); g.fillText('CABIN 0417', 556, 402);
  const sky = g.createLinearGradient(0, 0, 0, 512); sky.addColorStop(0, '#5a9cc4'); sky.addColorStop(.55, '#d7c79a'); sky.addColorStop(.56, '#28617c'); sky.addColorStop(1, '#143a4e');
  g.fillStyle = sky; g.fillRect(768, 0, 256, 512);
  g.fillStyle = '#eee8da'; g.beginPath(); g.moveTo(800, 292); g.lineTo(1000, 292); g.lineTo(980, 330); g.lineTo(812, 330); g.fill(); g.fillRect(830, 250, 130, 42); g.fillRect(856, 222, 82, 28); g.fillStyle = '#b8352a'; g.fillRect(884, 190, 26, 34);
  g.fillStyle = '#fff'; g.font = 'italic 30px Georgia'; g.fillText('Sleep. Wake.', 806, 420); g.fillText('Arrive.', 806, 456);
  return toTexture(c, true, false);
}
function doorTexture() {
  return bakeSurface(256, 512, 5, (u, v, o) => {
    const e = Math.min(u, 1 - u, v * 2, (1 - v) * 2), n = fbm(u, v, 6, 4, 200), f = vnoise(u * 128, v * 12, 128, 203);
    o.r = 126 * (.8 + n * .3); o.g = 104 * (.8 + n * .3); o.b = 78 * (.8 + n * .3); o.h = .5 + f * .05; o.k = .45 + f * .15;
    if (e < .035) { o.r = 62; o.g = 60; o.b = 56; o.h = .8; o.k = .4; }
    if (v > .86) { o.r = 118; o.g = 118; o.b = 112; o.k = .32; o.h = .6 + n * .1; }
    const hx = (u - .86) * 256, hy = (v - .53) * 512;
    if (Math.abs(hx) < 7 && Math.abs(hy) < 28) { o.r = 170; o.g = 164; o.b = 146; o.k = .2; o.h = 1; }
    const px = (u - .5) * 256, py = (v - .3) * 512, pd = Math.hypot(px, py);
    if (pd < 4) { o.r = 12; o.g = 12; o.b = 14; o.k = .1; o.h = .9; }
    else if (pd < 7) { o.r = 170; o.g = 150; o.b = 96; o.k = .25; }
    const grime = step(.55, .95, n + (Math.hypot(hx, hy) < 46 ? .25 : 0)) * .4; o.r *= 1 - grime; o.g *= 1 - grime; o.b *= 1 - grime;
  });
}

export function buildFerryMaterials() {
  if (S.ready) return S;
  const std = (tex, extra = {}, opts) => lit({ ...tex, roughness: 1, metalness: 0, ...extra }, opts);
  const bare = steelWall(false), plate = deckPlate();
  S.wall = [
    std(corridorWall()), std(veneerWall()), std(bare), std(steelWall(true)), std(veneerWall()), std(bare, { color: 0x5d6462 })
  ];
  S.floor = [
    std(carpet(0)), std(carpet(1)), std(lino(), {}, { mirror: 1.5, key: 'f' }), std(plate, { metalness: .15 }, { mirror: 1.0, key: 'f' }), std(carpet(1)), std(plate, { color: 0xb9b4aa }, { mirror: 2.0, key: 'f' })
  ];
  S.ceil = std(ceiling());
  S.solid = lit({ vertexColors: true, roughness: .55, metalness: .05 });
  S.gloss = lit({ vertexColors: true, roughness: .22, metalness: .35 }, { mirror: 1.4, key: 'g' });
  S.door = std(doorTexture());
  S.poster = lit({ map: posterAtlas(), roughness: .35 });
  S.plate = lit({ map: plateAtlas(), roughness: .4, metalness: .2 }, {
    key: 'plate',
    extraVertex: sh => {
      // Once things go wrong every cabin on the ship is your cabin
      sh.vertexShader = 'attribute float aPlate;\nuniform float uStage;\n' + sh.vertexShader.replace('#include <uv_vertex>', `
        #include <uv_vertex>
        float pid = uStage > .3 + fract(aPlate * .618) * .25 ? ${(PLATES - 1).toFixed(1)} : aPlate;
        vMapUv = (vec2(mod(pid, 8.), 7. - floor(pid / 8.)) + uv) / 8.;`);
    }
  });
  S.sign = lit({ map: signAtlas(), roughness: .5, emissive: 0xffffff, emissiveIntensity: .16 }, {
    key: 'sign',
    extraVertex: sh => {
      sh.vertexShader = 'attribute float aSign;\nuniform float uStage;\nvarying vec2 vSignUv;\n' + sh.vertexShader.replace('#include <uv_vertex>', `
        #include <uv_vertex>
        float row = floor(clamp(uStage * 4. + fract(aSign * .37) * .5, 0., 3.));
        vMapUv = vec2((mod(aSign, 4.) + uv.x) / 4., 1. - (row * 2. + floor(aSign / 4.) + 1. - uv.y) / 8.);`);
    },
    extraFragment: sh => {
      sh.fragmentShader = sh.fragmentShader.replace('#include <emissivemap_fragment>',
        'totalEmissiveRadiance *= diffuseColor.rgb * (.35 + shipLight(vWP, vec3(0., 0., 0.)).r);');
    }
  });
  S.lamp = new THREE.MeshBasicMaterial({ map: lampTexture(), toneMapped: true });
  S.ready = true;
  return S;
}

// ═══════════════════════════════════════════════════════════════════════════════
// PORTHOLES: a night sea that slowly stops being one
// ═══════════════════════════════════════════════════════════════════════════════
export function portholeMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: { ...SHARED, uFace: { value: 0 }, uFacePos: { value: new THREE.Vector3(0, -99, 0) }, fogColor: { value: new THREE.Color() }, fogDensity: { value: .05 } },
    vertexShader: /* glsl */`
      varying vec3 vW, vN; varying vec2 vU; varying float vD;
      void main(){ vec4 w = modelMatrix * vec4(position, 1.); vW = w.xyz; vN = normal; vU = uv * 2. - 1.; vec4 m = viewMatrix * w; vD = -m.z; gl_Position = projectionMatrix * m; }`,
    fragmentShader: GLSL_COMMON + /* glsl */`
      varying vec3 vW, vN; varying vec2 vU; varying float vD;
      uniform float uFace, fogDensity; uniform vec3 uFacePos, fogColor;
      float fb(vec2 p){ return vn2(p)*.55 + vn2(p*2.1+7.)*.3 + vn2(p*4.3+3.)*.15; }
      vec3 seaNight(vec3 d, float s){
        float roll = sin(uTime*.42)*.035 + sin(uTime*.23)*.03; float hor = roll - .02 + s * .5;
        float along = dot(d.xz, vec2(-vN.z, vN.x)); float e = d.y - hor;
        vec3 c = mix(vec3(.012,.018,.03), vec3(.03,.04,.06), exp(-max(e,0.)*7.)) + vec3(.02,.025,.035)*fb(vec2(along*3.+uTime*.01, d.y*6.));
        if (e < 0.) { float z = .35/(-e+.02); vec2 q = vec2(along*z*2., z - uTime*1.6); float w = fb(q*1.2 + vec2(0.,uTime*.3));
          c = vec3(.004,.008,.012) + vec3(.09,.11,.13)*smoothstep(.62,.9,w)*exp(-z*.05); }
        else { float l = floor(along*38.); float on = step(.86, hash21(vec2(l, 3.)));     // lights of a coast that never gets closer
          c += vec3(1.,.7,.35)*on*smoothstep(.006,.0,abs(e-.012))*smoothstep(.35,.1,abs(fract(along*38.)-.5))*(1.-smoothstep(.12,.3,uStage))*.9; }
        return c;
      }
      vec3 under(vec3 d){
        float along = dot(d.xz, vec2(-vN.z, vN.x)); vec2 q = vec2(along, d.y)*3.;
        float m = fb(q + vec2(uTime*.05, uTime*.08)); vec3 c = mix(vec3(.002,.012,.012), vec3(.012,.05,.042), m)*(1.+d.y*1.4);
        float sn = 0.; for (int i=0;i<3;i++){ float k = float(i); vec2 s = q*(3.+k*2.) + vec2(sin(uTime*.2+k)*.6, uTime*(.12+k*.05)); vec2 id = floor(s); vec2 f = fract(s)-.5; sn += step(.9, hash21(id+k*9.))*smoothstep(.09,.0,length(f)); }
        c += vec3(.12,.16,.13)*sn*.5;
        // Something very long goes past
        float t = mod(uTime*.045 + hash21(floor(vW.xz)), 1.)*7.-3.5; float body = smoothstep(.55,.2,abs(d.y+.05+sin(along*3.+uTime*.3)*.12))*smoothstep(1.5,.6,abs(along-t));
        return c*(1.-.93*body);
      }
      vec3 watcher(vec3 d){
        // There was never a sea. There is something out there, and the ship is small enough for it to look into.
        vec2 q = vec2(dot(d.xz, vec2(-vN.z, vN.x)), d.y - .06) * 1.15; float seed = hash21(floor(vW.xz * .2)), w = fb(q * 5. + uTime * .03);
        vec3 hide = mix(vec3(.010,.006,.004), vec3(.085,.048,.026), w) * (.55 + .45 * vn2(vec2(q.x * 34. + w * 5., q.y * 9.)));
        float blink = smoothstep(.0, .06, abs(fract(uTime * .043 + seed) - .5)), open = .30 * blink * smoothstep(.72, .95, uStage);
        float lid = open * (1. - pow(min(abs(q.x) / .74, 1.), 2.)), e = lid - abs(q.y);                    // almond of the lids
        vec2 gz = vec2(sin(floor(uTime * .31) * 2.7 + seed * 9.) * .07, .012 * sin(uTime * 1.3)); vec2 k = q - gz; float r = length(k), an = atan(k.y, k.x);
        vec3 ball = vec3(.36,.31,.23) * (.6 + .5 * fb(q * 9.)); ball = mix(ball, vec3(.28,.05,.03), smoothstep(.56, .7, vn2(vec2(an * 9., r * 5.))) * smoothstep(.2, .6, r));
        vec3 iris = mix(vec3(.30,.20,.07), vec3(.06,.035,.015), vn2(vec2(an * 24., r * 6.))) * smoothstep(.27, .2, r) * 1.5;
        ball = mix(ball, iris, smoothstep(.265, .25, r)); ball *= smoothstep(.10 + .015 * sin(uTime * 2.1), .125, r); // the pupil keeps adjusting
        ball += vec3(.5,.52,.5) * smoothstep(.035, .01, length(k - vec2(-.09, .085)));
        ball *= smoothstep(0., .13, e) * .85 + .15;
        vec3 c = mix(hide, ball, smoothstep(0., .012, e)); return c + vec3(.12,.06,.03) * smoothstep(.02, .0, abs(e)) * step(.01, open);
      }
      void main(){
        float rad = length(vU); if (rad > 1.) discard;
        vec3 d = normalize(vW - cameraPosition), c;
        float a = smoothstep(.3,.42,uStage), b = smoothstep(.72,.8,uStage);
        c = seaNight(d, uStage*.9); if (a > 0.) c = mix(c, under(d), a); if (b > 0.) c = mix(c, watcher(d), b);
        // Condensation, salt bloom, and beads that run
        vec2 g = vU*vec2(9.,7.); float bead = vn2(vec2(g.x*2., g.y*.6 + uTime*.25*vn2(vec2(floor(g.x*2.),1.))));
        c = mix(c, c*1.5+.012, smoothstep(.7,.95,bead)*.5*(1.-b)); c += vec3(.035,.04,.042)*smoothstep(.6,1.,rad)*(.4+vn2(g*2.))*.6;
        // Glue flattening itself against the other side of the glass
        if (uFace > .001 && distance(vW, uFacePos) < 1.16) {
// Not a face looking in so much as one being pushed flat against the glass
          vec2 f = vU*vec2(1.12,.92) + vec2(.03*sin(uTime*.31), -.03); float n = fb(vU*2.6+uTime*.05), n2 = fb(vU*vec2(7.,3.)+n*2.);
          float cover = smoothstep(0., .2, uFace*1.75 - n*.9 - .32*rad), press = smoothstep(.45,1.,uFace);
          float head = 1.-smoothstep(.42,.86,length(f*vec2(1.08,.82)));
          vec2 eL = f-vec2(-.25,.17), eR = f-vec2(.27,.13); eL.y += eL.x*.22; eR.y -= eR.x*.35;
          float sock = max(exp(-dot(eL*vec2(5.2,6.4),eL*vec2(5.2,6.4))), exp(-dot(eR*vec2(4.8,5.6),eR*vec2(4.8,5.6))));
          vec2 mp = f-vec2(.02+.05*n,-.34-.05*press); float mouth = exp(-pow(length(mp*vec2(5.2-press*.9,3.1-press*.7)),3.2));
          vec2 p1 = f-vec2(-.2,-.12), p2 = f-vec2(.27,-.15), p3 = f-vec2(.03,.44), p4 = (f-vec2(.01,-.05))*vec2(9.,5.);
          float flat_ = smoothstep(.2,.75, exp(-dot(p1,p1)*17.) + exp(-dot(p2,p2)*16.) + exp(-dot(p3,p3)*11.) + exp(-dot(p4,p4))*.9);
          vec3 gl = mix(vec3(.006,.004,.003), vec3(.20,.155,.105)*(.45+.75*n2), head*press);
          gl = mix(gl, vec3(.42,.37,.27)*(.7+.5*n2), flat_*head*press*.75);             // bloodless where the skin touches
          gl *= 1.-.97*clamp(sock*1.25 + mouth*1.3,0.,1.)*press;
          gl += smoothstep(.62,.7,fb(vU*vec2(6.,1.6)+vec2(0.,uTime*.05)))*.05*vec3(.8,.75,.6);
          vec2 lk = vec2(.012*sin(uTime*.7),.01); float gz = exp(-dot(eL-lk,eL-lk)*2600.) + exp(-dot(eR-lk,eR-lk)*2100.);
          gl += vec3(.75,.7,.52)*gz*smoothstep(.85,1.,uFace);                              // something catches the light, far back
          c = mix(c, gl, cover); }
        vec3 N = vN; vec2 sl = shipLight(vW, N); vec3 R = reflect(d, N); float fr = pow(1.-max(dot(-d,N),0.),3.);
        c += uWarm*(sl.r*.02 + lampMirror(vW, R, .05)*(.05+fr*.6));
        c = mix(fogColor, c, exp(-fogDensity*fogDensity*vD*vD));
        gl_FragColor = vec4(c, 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  });
}

// ═══════════════════════════════════════════════════════════════════════════════
// BILGE WATER
// ═══════════════════════════════════════════════════════════════════════════════
export function waterMaterial() {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: {
      ...SHARED,
      uTorch: { value: new THREE.Vector4(0, 0, 0, 0) }, uTorchDir: { value: new THREE.Vector3(0, 0, -1) },
      uRipple: { value: new THREE.Vector4(0, 0, 0, 0) }, uSelf: { value: new THREE.Vector4(0, 0, 0, 0) },
      fogColor: { value: new THREE.Color() }, fogDensity: { value: .05 }
    },
    vertexShader: `varying vec3 vW; varying float vD; void main(){ vec4 w = modelMatrix*vec4(position,1.); vW = w.xyz; vec4 m = viewMatrix*w; vD = -m.z; gl_Position = projectionMatrix*m; }`,
    fragmentShader: GLSL_COMMON + /* glsl */`
      varying vec3 vW; varying float vD;
      uniform vec4 uTorch, uRipple, uSelf; uniform vec2 uTilt; uniform vec3 uTorchDir, fogColor; uniform float fogDensity;
      float ring(vec2 p, vec4 s){ float d = distance(p, s.xy); return sin(d*11. - uTime*8.)*exp(-d*.9)*s.z; }
      float wave(vec2 p){ return vn2(p*1.7+uTime*.35)*.5 + vn2(p*4.1-uTime*.5)*.22 + ring(p,uRipple)*.5 + ring(p,uSelf)*.22; }
      void main(){
        vec2 p = vW.xz; vec2 b = p - uTilt*9.; float bed = vn2(b*.42)*.65 + vn2(b*1.3+9.)*.35;
        float a = smoothstep(-.015, .075, uWater*1.15 - .1 - bed); if (a < .003) discard;
        float e = .05, h = wave(p); vec3 N = normalize(vec3((h-wave(p+vec2(e,0.)))*.9, 1.*e*8., (h-wave(p+vec2(0.,e)))*.9));
        N = normalize(mix(vec3(0.,1.,0.), N, .55*a));
        vec3 V = normalize(cameraPosition - vW), R = reflect(-V, N); float fr = .03 + .97*pow(1.-max(dot(N,V),0.),5.);
        vec2 sl = shipLight(vW, vec3(0.,1.,0.)); vec2 up = shipLight(vW + R*1.6, vec3(0.));
        vec3 c = vec3(.004,.007,.007) + vec3(.03,.036,.027)*(uWarm*sl.r + uRed*sl.g);
        c += fr*(uWarm*(up.r*.85 + lampMirror(vW, R, .06)*2.6) + uRed*up.g*.6);
        vec3 L = uTorch.xyz - vW; float ld = length(L); L /= ld; float cone = smoothstep(.88,.97,dot(-L,uTorchDir));
        float sp = pow(max(dot(N, normalize(L+V)),0.), 260.); c += vec3(1.,.93,.78)*uTorch.w*cone*(sp*1.6 + .003)/(1.+ld*ld*.06);
        // an iridescent skin of something that isn't oil
        float film = vn2(p*2.3+h*2.); c += (.5+.5*cos(6.28*(film*2.+vec3(0.,.33,.67))))*vec3(.05,.04,.03)*fr*(up.r+.1)*uStage;
        c = mix(fogColor, c, exp(-fogDensity*fogDensity*vD*vD));
        gl_FragColor = vec4(c, a*mix(.78,.98,fr));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  });
}
