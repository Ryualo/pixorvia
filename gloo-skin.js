// ═══════════════════════════════════════════════════════════════════════════════
// WHAT IT IS COVERED IN
//
//   glooMaterial   flesh, blister, raw sinew, bone and dead scalp under one coat of slime
//   slimeMaterial  the slime by itself, once it has left the body: thin, clear, yellow
//   residueMaterial  what stays behind on whatever was touched
// ═══════════════════════════════════════════════════════════════════════════════
import * as THREE from 'three';
import { SHARED, patchLit, mulberry32 } from './ferry-materials.js';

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

export function glooMaterial(U) {
  const m = new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: .42, metalness: 0, clearcoat: 1, clearcoatRoughness: .09 });
  m.userData.uniforms = U;
  patchLit(m, {
    mirror: 2.2, key: 'flesh',
    extraVertex: sh => {
      sh.vertexShader = 'attribute vec4 aInfo; attribute vec3 aMat; attribute float aMaw;\nvarying vec4 vInfo; varying vec3 vMat, vBind;\nuniform float uTime, uWarp, uShudder, uMelt, uMaw; uniform vec4 uFace;\n' + NOISE + sh.vertexShader
        .replace('#include <begin_vertex>', `
          vec3 transformed = position; vInfo = aInfo; vMat = aMat; vBind = position;
          float soft = (1. - aMat.y) * (1. - aMat.x*.9) * (1. - aInfo.w) * smoothstep(.25, .8, aInfo.x);
          transformed += normal * (slimeH(position, uTime) - .3) * soft * .011;
          // Blisters fill and slacken, none of them together
          float who = dot(floor(position*13.), vec3(1.7, 2.9, 4.1));
          transformed += normal * aInfo.y * (.0035 + .0035*uWarp) * sin(uTime*(.9 + .5*uWarp + fract(who)) + who);
          // The hollow under the ribs. It opens outward from the middle.
          vec2 mq = position.xy - vec2(-.015, 1.43); float mw = aMaw * uMaw * (.88 + .12*sin(uTime*7. + position.y*9.));
          transformed.xy += normalize(mq + vec2(1e-4)) * mw * .155 * smoothstep(0., .05, length(mq)); transformed.z += mw * (.07*smoothstep(.02, .1, length(mq)) - .16*(1. - smoothstep(0., .075, length(mq))));
          // Its face, once it is in yours (gloo.js, strike). x: the mouth goes wider than there is face for. y: the lower half slides off sideways. z: the skull draws up. w: something is moving under it
          float fc = smoothstep(2.0, 2.05, position.y) * (1. - smoothstep(.15, .21, length(position.xz - vec2(-.026, .06))));
          if (fc > 0.) { float lo = smoothstep(2.17, 2.075, position.y), hi = smoothstep(2.225, 2.37, position.y), ax = position.x + .026, fr = smoothstep(.04, .13, position.z);
            transformed.x += fc * (sign(ax)*smoothstep(.0, .045, abs(ax))*lo*fr*.024*uFace.x + (lo*.034 - hi*.022)*uFace.y); transformed.z += fc*lo*fr*.014*uFace.x; transformed.y += fc*(hi*.06*uFace.z - lo*fr*.012*uFace.x);
            transformed += normal*fc*(1. - aInfo.w)*uFace.w*.0075*sin(position.y*74. + sin(position.x*51. + uTime*6.)*2. - uTime*19.); }
          transformed += vec3(sin(uTime*47.+position.y*29.), sin(uTime*53.+position.x*31.)*.5, cos(uTime*43.+position.y*23.)) * .015 * uShudder;`)
        .replace('#include <project_vertex>', MELT_GLSL + '\nvNormal = normalize(mix(vNormal, normalMatrix*normalize(vec3(cos(an)*ringR*.35, 1., sin(an)*ringR*.35)), gm));\n#include <project_vertex>');
    },
    extraFragment: sh => {
      sh.fragmentShader = 'varying vec4 vInfo; varying vec3 vMat, vBind;\nuniform float uWarp, uMelt, uHuman, uMaw;\nfloat fVein, fSlime, fBare;\n' + NOISE + sh.fragmentShader
        .replace('#include <color_fragment>', `
          #include <color_fragment>
          if (uHuman > .02 && vn3(vBind*21.)*.75 + vn3(vBind*67.)*.25 < uHuman*1.45 - .28) discard;          // it lets go of itself in holes
          float thin = clamp(1.-vInfo.x, 0., 1.), boil = vInfo.y, ao = vInfo.z, pale = vMat.x, bone = vMat.y, raw = vMat.z; fBare = max(pale, bone);
          float n1 = vn3(vBind*vec3(8.,6.,8.)+2.), n2 = vn3(vBind*29.), n3 = vn3(vBind*88.), str = vn3(vBind*vec3(70.,13.,70.)+5.);
          // Drained hide: grey-brown to tallow, muscle showing through wherever it has worn thin
          vec3 hide = mix(vec3(.076,.051,.037), vec3(.2,.146,.103), smoothstep(.2,.85, n1*.5 + n2*.5)); hide = mix(hide, vec3(.32,.25,.175), smoothstep(.55,.86, n2*.55 + n1*.45)*.55);
          hide *= .78 + .44*str;
          float sore = smoothstep(.5,.74, vn3(vBind*vec3(12.,9.,12.)+9.)*.7 + n2*.3); hide = mix(hide, vec3(.165,.047,.036)*(.6+.8*str), sore*.34);
          fVein = max(ridge(vBind*vec3(17.,9.,17.)), .6*ridge(vBind*vec3(39.,23.,39.)+7.)); hide = mix(hide, vec3(.115,.034,.04), fVein*.3);
          vec3 sac = mix(vec3(.145,.078,.056), vec3(.275,.195,.14), n2*.7+n1*.3); sac = mix(sac, vec3(.19,.034,.03), max(ridge(vBind*31.+3.)*.28, smoothstep(.9,.4,ao)*.7)); hide = mix(hide, sac, boil*.85);
          vec3 meat = mix(vec3(.085,.011,.009), vec3(.25,.05,.036), vn3(vBind*vec3(48.,15.,48.)))*(.7+.6*str);
          hide = mix(hide, meat, clamp(raw*.88 + smoothstep(.72,.3,ao)*.42, 0., 1.));
          vec3 scalp = mix(vec3(.47,.425,.345), vec3(.66,.61,.51), n2*.6+n1*.4); scalp = mix(scalp, vec3(.24,.19,.175), max(fVein*.36, smoothstep(.62,.8,n3)*.22)); scalp = mix(scalp, vec3(.27,.12,.085), smoothstep(2.21, 2.11, vBind.y + (n1-.5)*.07)*.42 + smoothstep(.75,.35,ao)*.35); scalp = mix(scalp, vec3(.13,.035,.03), smoothstep(.62,.2,ao)*.8);
          hide = mix(hide, scalp, pale);
          vec3 horn = mix(vec3(.125,.068,.034), vec3(.40,.29,.17), smoothstep(.15,.85, vn3(vBind*vec3(60.,24.,60.))*.5+n2*.5)); horn = mix(horn, vec3(.09,.045,.025), smoothstep(.7,.92,n3)*.6 + ridge(vBind*45.)*.25); hide = mix(hide, horn, bone);
          // Slime pooled where it likes to pool: the front of the chest, the lap, every fold
          float coat = slimeH(vBind, uTime); fSlime = clamp(smoothstep(.26,.72, coat + (vn3(vBind*5.+1.)-.5)*.5) + smoothstep(.8,.45,ao)*.35, 0., 1.) * (1.-fBare*.85);
          hide = mix(hide, hide*vec3(.62,.70,.50) + vec3(.022,.028,.014), fSlime*.72);
          hide = mix(hide, meat*mix(.12, .7, ao), vInfo.w*(1.-pale*.55));
          hide *= mix(mix(.16, 1., smoothstep(.12,.92,ao)), 1., uMelt);
          diffuseColor.rgb = mix(hide, mix(vec3(.05,.027,.018), vec3(.14,.075,.048), n2) , uMelt*.8);
          diffuseColor.rgb *= mix(.42, 1., smoothstep(.35, 3.2, vViewPosition.z));  // the camera stops down for whatever fills the frame`)
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(mix(.46 + .2*n3, .2, fSlime), .5, pale);')
        .replace('#include <normal_fragment_maps>', `
          #include <normal_fragment_maps>
          { vec3 sp = -vViewPosition, sx = dFdx(sp), sy = dFdy(sp);
            float fine = 1. - smoothstep(2.5, 7., -sp.z*-1.), hide2 = 1. - fBare*.75;
            float hh = (vn3(vBind*vec3(120.,34.,120.))*.0017 + vn3(vBind*52.)*.0028 + fVein*.0019)*hide2*(1.-fSlime*.55) + slimeH(vBind,uTime)*.0055 + vn3(vBind*165.)*.00075*fine + bone*vn3(vBind*vec3(110.,30.,110.))*.0016;
            vec2 dH = vec2(dFdx(hh), dFdy(hh)); vec3 r1 = cross(sy, normal), r2 = cross(normal, sx); float det = dot(sx, r1);
            det *= faceDirection; vec3 gr = sign(det)*(dH.x*r1 + dH.y*r2)/max(abs(det), 1e-9); gr /= max(1., length(gr)*.9); normal = normalize(normal - gr); vec3 vv = normalize(vViewPosition); normal = normalize(normal + vv*max(0., .06 - dot(normal, vv))); }`)
        .replace('#include <clearcoat_normal_fragment_begin>', 'vec3 clearcoatNormal = normal;')
        .replace('#include <clearcoat_normal_fragment_maps>', '')
        .replace('#include <lights_fragment_end>', `
          #include <lights_fragment_end>
          { // light that gets into the thin parts comes back out as blood
            vec3 lightIn = reflectedLight.directDiffuse / max(diffuseColor.rgb, vec3(.01));
            float rim = pow(1.-clamp(dot(normal, normalize(vViewPosition)),0.,1.), 2.5), wet = (.45 + .55*fSlime)*mix(1., .28, fBare)*mix(.2, 1., ao);
            reflectedLight.directDiffuse += lightIn*vec3(.035,.010,.006)*(thin*thin*.55 + rim*.25 + boil*.2)*(1.-pale*.7);
            reflectedLight.directSpecular *= .55*mix(.35, 1., ao); clearcoatSpecularDirect *= .62*wet; clearcoatSpecularIndirect *= wet;
            vec3 wr = inverseTransformDirection(reflect(-normalize(vViewPosition), normal), viewMatrix);
            vec2 env = shipLight(vWP + wr*1.9, vec3(0.)); reflectedLight.indirectSpecular += (uWarm*env.r*.15 + uRed*env.g*.3)*(.1+rim)*wet; }`);
    }
  });
  const depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
  depth.onBeforeCompile = sh => { Object.assign(sh.uniforms, { uTime: SHARED.uTime }, U); sh.vertexShader = 'uniform float uTime, uMelt;\n' + sh.vertexShader.replace('#include <project_vertex>', MELT_GLSL + '\n#include <project_vertex>'); };
  m.userData.depth = depth;
  return m;
}

/** Clear, thin and yellow: nearly nothing seen flat on, bright along the edges and wherever it is thick. */
export function slimeMaterial() {
  const m = new THREE.MeshStandardMaterial({ color: 0xaaa27e, roughness: .07, transparent: true, depthWrite: false, side: THREE.DoubleSide });
  return patchLit(m, {
    mirror: 2.4, key: 'slime',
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

let eyeTex = null, glintTex = null;
/** Wide open, bloodshot, grey. */
export function eyeTexture() {
  if (eyeTex) return eyeTex;
  const c = document.createElement('canvas'); c.width = 256; c.height = 128; const g = c.getContext('2d'), r = mulberry32(8);
  g.fillStyle = '#cfc6b4'; g.fillRect(0, 0, 256, 128);
  for (let i = 0; i < 90; i++) { g.strokeStyle = `rgba(${130 + r() * 50 | 0},${26 + r() * 24 | 0},24,${.15 + r() * .45})`; g.lineWidth = .4 + r() * .9; let a = r() * 6.28, d = 50 + r() * 20; g.beginPath(); g.moveTo(64 + Math.cos(a) * d, 64 + Math.sin(a) * d); for (let k = 0; k < 5; k++) { d -= 5; a += (r() - .5) * .4; g.lineTo(64 + Math.cos(a) * d, 64 + Math.sin(a) * d); } g.stroke(); }
  const ir = g.createRadialGradient(64, 64, 2, 64, 64, 19); ir.addColorStop(0, '#000'); ir.addColorStop(.27, '#020202'); ir.addColorStop(.34, '#6d6a63'); ir.addColorStop(.7, '#9a978c'); ir.addColorStop(.88, '#56544d'); ir.addColorStop(1, '#1d1b18');
  g.fillStyle = ir; g.beginPath(); g.arc(64, 64, 19, 0, 7); g.fill();
  for (let i = 0; i < 46; i++) { const a = r() * 6.28; g.strokeStyle = `rgba(${r() < .5 ? '30,30,28' : '200,198,188'},.35)`; g.lineWidth = .6; g.beginPath(); g.moveTo(64 + Math.cos(a) * 7, 64 + Math.sin(a) * 7); g.lineTo(64 + Math.cos(a) * 16.5, 64 + Math.sin(a) * 16.5); g.stroke(); }
  eyeTex = new THREE.CanvasTexture(c); eyeTex.colorSpace = THREE.SRGBColorSpace; return eyeTex;
}
export function glintTexture() {
  if (glintTex) return glintTex;
  const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'), q = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  q.addColorStop(0, 'rgba(255,250,225,1)'); q.addColorStop(.12, 'rgba(220,210,160,.75)'); q.addColorStop(.35, 'rgba(150,130,70,.14)'); q.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = q; g.fillRect(0, 0, 64, 64); return (glintTex = new THREE.CanvasTexture(c));
}
