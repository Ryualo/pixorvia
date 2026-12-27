// ═══════════════════════════════════════════════════════════════════════════════
// WHAT IT IS COVERED IN
//
//   glooMaterial   the owner's own painted hide (gloo-model.js), under one coat of slime
//   slimeMaterial  the slime by itself, once it has left the body: thin, clear, yellow
//   residueMaterial  what stays behind on whatever was touched
// ═══════════════════════════════════════════════════════════════════════════════
import * as THREE from 'three';
import { SHARED, patchLit } from './ferry-materials.js';

const NOISE = /* glsl */`
float h31(vec3 p){ p = fract(p*vec3(.1031,.11369,.13787)); p += dot(p, p.yzx+19.19); return fract((p.x+p.y)*p.z); }
float vn3(vec3 x){ vec3 i=floor(x), f=fract(x); f=f*f*(3.-2.*f);
  return mix(mix(mix(h31(i),h31(i+vec3(1,0,0)),f.x),mix(h31(i+vec3(0,1,0)),h31(i+vec3(1,1,0)),f.x),f.y),
             mix(mix(h31(i+vec3(0,0,1)),h31(i+vec3(1,0,1)),f.x),mix(h31(i+vec3(0,1,1)),h31(i+vec3(1,1,1)),f.x),f.y),f.z); }
float ridge(vec3 p){ float n = 2.*vn3(p) - 1.; return exp(-n*n*34.); }
// The coat is always very slowly running downwards, and collects as it goes
float slimeH(vec3 p, float t){ float r = vn3(vec3(p.x*21., p.y*3. + t*.34, p.z*21.)); r *= r*r; return vn3(vec3(p.x*7., p.y*4.5 + t*.16, p.z*7.))*.35 + r*.65; }`;
const MELT_GLSL = /* glsl */`
  // Every horizontal slice of the body becomes a ring; feet in the middle, head at the rim
  float hh = clamp(transformed.y / 2.35, 0., 1.);
  float gm = clamp(uMelt*1.55 - .55*(1.-uMelt)*hh, 0., 1.); gm = gm*gm*(3.-2.*gm);
  float an = atan(transformed.z, transformed.x), rr = length(transformed.xz);
  float lobes = 1. + .2*sin(an*3.+1.3) + .13*sin(an*5.-uTime*.4) + .06*sin(an*9.+uTime*.7);
  float ringR = pow(hh, .8), pr = (.06 + .92*ringR)*lobes;
  transformed.xz = mix(transformed.xz, vec2(cos(an), sin(an))*pr, gm);
  transformed.y = mix(transformed.y, .008 + .075*sqrt(max(0., 1.-ringR*ringR)) + .012*sin(ringR*14.-uTime*2.2)*(1.-ringR), gm);
`;

// Its face, which has muscles in it. Worked out in the head's own measurements, each side by itself; nothing below the chin or off the head is touched.
// uFaceL, uFaceR: lip and nose drawn up, brow down, sockets held open, cheeks pulled out. uStrain: what crawls about underneath. uSkull: how long it is
const FACE_GLSL = /* glsl */`
  if (uFaceOn > .001) {
    vec3 fq = (position - vec3(-.008, 2.213, .08))/1.08; float onHead = step(-.16, fq.y) * step(fq.y, .16) * step(abs(fq.x), .1) * smoothstep(-.12, -.06, fq.y + fq.z*1.4 + .05);
    if (onHead > .001) {
      vec4 F = mix(uFaceR, uFaceL, smoothstep(-.013, .013, fq.x)); float sd = fq.x < 0. ? -1. : 1.; vec3 m = vec3(abs(fq.x), fq.y, fq.z), dq = vec3(0.);
      #define NEAR(c, r) exp(-dot((m - c)/r, (m - c)/r))
      float brow = NEAR(vec3(.026,.032,.09), vec3(.026,.017,.03)), inner = NEAR(vec3(.012,.034,.095), vec3(.012,.018,.025));
      dq.y += -max(F.y, 0.)*brow*.0125 + max(-F.y, 0.)*(inner*.015 + brow*.004); dq.z += max(F.y, 0.)*brow*.007; dq.x -= max(F.y, 0.)*brow*.004;
      float lip = NEAR(vec3(.017,-.045,.1), vec3(.024,.019,.03)), nose = NEAR(vec3(.009,-.012,.1), vec3(.016,.02,.022));
      dq.y += F.x*(lip*.011 + nose*.005); dq.z += F.x*(lip*.005 + nose*(.003 + .0022*sin(fq.y*780.)));
      vec2 so = m.xy - vec2(.0305, .0075); float sr = length(so); dq.xy += so/max(sr, .004)*exp(-pow((sr - .025)/.0125, 2.))*smoothstep(.02, .06, fq.z)*F.z*.009;
      float ck = NEAR(vec3(.05,-.055,.05), vec3(.022,.042,.042)); dq += ck*(F.w > 0. ? vec3(.017, .0125, -.007) : vec3(.016, .004, .011))*F.w;
      dq.y += uSkull*(max(fq.y - .035, 0.)*.62 - max(-.02 - fq.y, 0.)*.1); dq.x -= uSkull*m.x*smoothstep(.03, .12, fq.y)*.28; dq.x *= sd;
      float crawl = vn3(fq*vec3(44., 40., 44.) + vec3(uTime*1.7, -uTime*2.3, uTime)) - .42; transformed += (dq*1.08 + normal*uStrain*max(crawl, 0.)*.018*smoothstep(-.01, .05, fq.y + .03*sin(uTime*3.)))*onHead;
    }
  }
`;

/** Its own skin, painted (gloo-model.js), and what happens to it. `far`: the body with its colours in its corners instead of in textures. */
export function glooMaterial(U, { far = false } = {}) {
  const m = new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: far ? .5 : 1, metalness: 0, clearcoat: .4, clearcoatRoughness: .3, vertexColors: far });
  m.userData.uniforms = U; if (!far) m.normalScale.set(1.15, 1.15);
  patchLit(m, {
    mirror: 2.2, key: far ? 'hide-far' : 'hide',
    extraVertex: sh => {
      sh.vertexShader = 'attribute vec4 aFx;\nvarying vec4 vFx; varying vec3 vBind;\nuniform float uTime, uWarp, uShudder, uMelt, uMaw, uFaceOn, uStrain, uSkull; uniform vec4 uFaceL, uFaceR;\n' + NOISE + sh.vertexShader
        .replace('#include <begin_vertex>', `
          vec3 transformed = position; vFx = aFx; vBind = position;
          // Blisters fill and slacken, none of them together
          float who = dot(floor(position*13.), vec3(1.7, 2.9, 4.1));
          transformed += normal * aFx.x * (.0022 + .003*uWarp) * sin(uTime*(.9 + .5*uWarp + fract(who)) + position.y*9. + position.x*7.);
          // The hollow under the ribs. It opens outward from the middle.
          vec2 mq = position.xy - vec2(-.005, 1.64); float mw = aFx.z * uMaw * (.88 + .12*sin(uTime*7. + position.y*9.));
          transformed.xy += normalize(mq + vec2(1e-4)) * mw * .085 * smoothstep(0., .05, length(mq)); transformed.z += mw * (.045*smoothstep(.02, .1, length(mq)) - .06*(1. - smoothstep(0., .075, length(mq))));
          transformed += vec3(sin(uTime*47.+position.y*29.), sin(uTime*53.+position.x*31.)*.5, cos(uTime*43.+position.y*23.)) * .015 * uShudder;` + FACE_GLSL)
        .replace('#include <project_vertex>', MELT_GLSL + '\nvNormal = normalize(mix(vNormal, normalMatrix*normalize(vec3(cos(an)*ringR*.35, 1., sin(an)*ringR*.35)), gm));\n#include <project_vertex>');
    },
    extraFragment: sh => {
      sh.fragmentShader = 'varying vec4 vFx; varying vec3 vBind;\nuniform float uWarp, uMelt, uHuman, uMaw, uFaceOn, uStrain;\nfloat fSlime, fBare, fAO; vec4 fFx;\n' + NOISE + sh.fragmentShader
        .replace('#include <color_fragment>', `
          fFx = clamp(vFx, 0., 1.);                                                    // seen edge on, a smoothed edge may be handed numbers from beyond the end of the triangle
          ${far ? 'diffuseColor.rgb *= pow(vColor.rgb, vec3(2.2)); fAO = 1.;' : '#include <color_fragment>\nfAO = texture2D(aoMap, vAoMapUv).r;'}
          if (uHuman > .02 && vn3(vBind*21.)*.75 + vn3(vBind*67.)*.25 < uHuman*1.45 - .28) discard;          // it lets go of itself in holes
          vec3 hide = diffuseColor.rgb; fBare = smoothstep(.42, .78, hide.g/max(hide.r, .004));                                      // bone keeps its green; flesh has none
          float lum = dot(hide, vec3(.3, .59, .11)); hide = mix(vec3(lum), hide, .92);
          hide = mix(hide, hide*vec3(1.12, .8, .74), fFx.x*(.35 + .2*sin(uTime*1.3 + vBind.y*9.)));                                     // what is in the blisters moves
          // A thin coat of slime: it pools in the folds and is always very slowly running down
          float coat = slimeH(vBind, uTime); fSlime = clamp(smoothstep(.5,.9, coat + (vn3(vBind*5.+1.)-.5)*.6)*.55 + smoothstep(.75,.3,fAO)*.45, 0., 1.)*(1.-fBare*.6);
          hide *= mix(1., .8, fSlime*.6);
          if (uFaceOn > .001) { float up = clamp(uStrain, 0., 1.3)*uFaceOn*smoothstep(2.05, 2.12, vBind.y)*step(abs(vBind.x + .008), .11), beat = .75 + .25*sin(uTime*11.); hide = mix(hide, vec3(.085,.012,.022), clamp(max(ridge(vBind*23.+vec3(0.,uTime*.05,0.)), ridge(vBind*vec3(39.,23.,39.)+7.)*.7)*up*beat*.7, 0., 1.)); hide = mix(hide, hide*vec3(1.05,.6,.52), up*.35); }          // blood to the head
          hide *= mix(mix(.3, 1., smoothstep(.05,.8,fAO)), 1., uMelt) * .78;                                                          // so that a torch full on it still shows what it is
          diffuseColor.rgb = mix(hide, mix(vec3(.05,.027,.018), vec3(.14,.075,.048), vn3(vBind*29.)), uMelt*.8);
          diffuseColor.rgb *= mix(.5, 1., smoothstep(.35, 3.2, vViewPosition.z));  // the camera stops down for whatever fills the frame`)
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = clamp(mix(roughnessFactor + .12, .3, fSlime*.7), .2, .95);')
        .replace('#include <normal_fragment_maps>', `
          #include <normal_fragment_maps>
          { vec3 vv = normalize(vViewPosition); normal = normalize(normal + vv*max(0., .06 - dot(normal, vv))); }`)
        .replace('#include <clearcoat_normal_fragment_begin>', 'vec3 clearcoatNormal = normal;')
        .replace('#include <clearcoat_normal_fragment_maps>', '')
        .replace('#include <lights_fragment_end>', `
          #include <lights_fragment_end>
          { // light that gets into the thin parts comes back out as blood
            vec3 lightIn = reflectedLight.directDiffuse / max(diffuseColor.rgb, vec3(.01)); float thin = clamp(1.-fFx.y, 0., 1.);
            float rim = pow(1.-clamp(dot(normal, normalize(vViewPosition)),0.,1.), 2.5), wet = (.12 + .7*fSlime)*mix(1., .4, fBare)*mix(.2, 1., fAO);
            reflectedLight.directDiffuse += lightIn*vec3(.05,.012,.008)*(thin*thin*.5 + rim*.2 + fFx.x*.3)*(1.-fBare*.6);
            reflectedLight.directSpecular *= .6*mix(.3, 1., fAO); clearcoatSpecularDirect *= .6*wet; clearcoatSpecularIndirect *= wet;
            vec3 wr = inverseTransformDirection(reflect(-normalize(vViewPosition), normal), viewMatrix);
            vec2 env = shipLight(vWP + wr*1.9, vec3(0.)); reflectedLight.indirectSpecular += (uWarm*env.r*.13 + uRed*env.g*.28)*(.1+rim)*wet; }`)
        .replace('#include <opaque_fragment>', 'outgoingLight = min(max(outgoingLight, vec3(0.)), vec3(24.));\n#include <opaque_fragment>');
    }
  });
  const depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
  depth.onBeforeCompile = sh => { Object.assign(sh.uniforms, { uTime: SHARED.uTime }, U); sh.vertexShader = 'uniform float uTime, uMelt;\n' + sh.vertexShader.replace('#include <project_vertex>', MELT_GLSL + '\n#include <project_vertex>'); };
  m.userData.depth = depth;
  return m;
}

/** Clear, thin and yellow: nearly nothing seen flat on, bright along the edges and wherever it is thick. */
export function slimeMaterial() {
  const m = new THREE.MeshStandardMaterial({ color: 0x7d7454, roughness: .07, transparent: true, depthWrite: false, side: THREE.DoubleSide });
  return patchLit(m, {
    mirror: 1.5, key: 'slime',
    extraVertex: sh => { sh.vertexShader = 'attribute float aFat; varying float vFat;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvFat = aFat;'); },
    extraFragment: sh => {
      sh.fragmentShader = 'varying float vFat;\n' + sh.fragmentShader
        .replace('#include <opaque_fragment>', `
          float sf = pow(1. - clamp(abs(dot(normal, normalize(vViewPosition))), 0., 1.), 1.6), hot = max(outgoingLight.r, outgoingLight.g);
          float film = step(1.5, vFat), fat = vFat - film*2.;
          diffuseColor.a = clamp(mix(.24 + .3*fat + .55*sf, .05 + .3*fat*fat + .14*sf, film) + smoothstep(.12, .7, hot)*.55, 0., .93) * smoothstep(.0, .06, fat) * smoothstep(.18, .85, vViewPosition.z); // never across the lens
          #include <opaque_fragment>`);
    }
  });
}

/** Prints and smears. Each instance carries when it was laid, how long it lasts and what shape it is. */
export function residueMaterial() {
  const m = new THREE.MeshStandardMaterial({ color: 0x59502f, roughness: .06, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });
  return patchLit(m, {
    mirror: 2.6, key: 'residue',
    extraVertex: sh => { sh.vertexShader = 'attribute vec4 aLife; varying vec4 vLife; varying vec2 vQ;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvLife = aLife; vQ = position.xy;'); },
    extraFragment: sh => {
      sh.fragmentShader = 'varying vec4 vLife; varying vec2 vQ;\n' + sh.fragmentShader
        .replace('#include <color_fragment>', `
          #include <color_fragment>
          // vLife: born, lasts, kind (0 blot, 1 hand, 2 foot), which way up the surface is (0 flat, 1 wall)
          float age = (uTime - vLife.x)/vLife.y, grow = smoothstep(0., .02, age), hsh = fract(vLife.x*7.31 + vLife.y*3.7); vec2 q = vQ*2.; float d = 9.;
          if (vLife.z < .5) { float a = atan(q.y,q.x); d = length(q) - (.56 + .15*sin(a*3.+hsh*40.) + .1*sin(a*5.+hsh*90.))*grow; }
          else if (vLife.z < 1.5) { d = length((q - vec2(0.,-.42))*vec2(1.15,1.)) - .29; for (int i = 0; i < 5; i++) { float f = float(i), an = f < .5 ? -1.15 : (f - 2.5)*.24, l = f < .5 ? .52 : 1.12 - abs(f-2.2)*.09; vec2 o = vec2(sin(an), cos(an)), b0 = vec2(0.,-.42) + o*.24, pa = q - b0; float h = clamp(dot(pa,o)/(l-.24+hsh*.05), 0., 1.); d = min(d, length(pa - o*h*(l-.24)) - .075 + .02*h); } }
          else { d = min(length((q - vec2(.03,-.55))*vec2(1.05,.85)) - .24, length((q - vec2(-.02,.25))*vec2(.95,1.)) - .3); d = min(d, length((q-vec2(.12,-.15))*vec2(2.2,.8)) - .26); for (int i = 0; i < 5; i++) { float f = float(i); d = min(d, length(q - vec2(-.27+f*.14, .68 - f*f*.018)) - (.1 - f*.012)); } }
          // On a wall it runs. On anything it creeps outward and thins.
          float run = vLife.w * smoothstep(0., .5, age); float col = vn2(vec2(q.x*7. + hsh*30., 1.)); if (run > 0. && q.y < 0.) d = min(d, max(abs(fract(q.x*3.5+hsh)-.5)*.29 - .035*(1.-smoothstep(0., 1., -q.y)), -q.y - .25 - run*col*1.05) );
          d += (vn2(q*9.+hsh*50.) - .5)*.09;
          float rs = 1. - smoothstep(-.035, .05, d), edge = smoothstep(-.16, -.01, d); if (rs < .02) discard;
          diffuseColor.a = rs*(.3 + .34*edge)*(1. - smoothstep(.55, 1., age));`)
        .replace('#include <normal_fragment_maps>', `
          #include <normal_fragment_maps>
          { vec3 sp = -vViewPosition, sx = dFdx(sp), sy = dFdy(sp); float hh = (1.-edge)*.01 + vn2(q*7.+hsh*20.)*.007; vec2 dH = vec2(dFdx(hh), dFdy(hh)); vec3 r1 = cross(sy, normal), r2 = cross(normal, sx); float det = dot(sx, r1); normal = normalize(abs(det)*normal - sign(det)*(dH.x*r1 + dH.y*r2)); }`)
        .replace('#include <opaque_fragment>', 'diffuseColor.a = min(.9, diffuseColor.a + rs*smoothstep(.25, .9, outgoingLight.g)*(1. - smoothstep(.55, 1., age))*.4);\n#include <opaque_fragment>');
    }
  });
}

let glintTex = null;
export function glintTexture() {
  if (glintTex) return glintTex;
  const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'), q = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  q.addColorStop(0, 'rgba(255,250,225,1)'); q.addColorStop(.12, 'rgba(220,210,160,.75)'); q.addColorStop(.35, 'rgba(150,130,70,.14)'); q.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = q; g.fillRect(0, 0, 64, 64); return (glintTex = new THREE.CanvasTexture(c));
}
