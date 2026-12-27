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

// Its face, which has muscles in it. Worked out in the head's own measurements (gloo-body.js: H), each side by itself; nothing below the chin or off the head is touched.
// uFaceL, uFaceR: lip and nose drawn up, brow down, sockets held open, cheeks pulled out. uStrain: what crawls about underneath. uSkull: how long it is
const FACE_GLSL = /* glsl */`
  if (uFaceOn > .001) {
    vec3 fq = (position - vec3(-.026, 2.185, .052))/1.3; float onHead = max(aMat.x, smoothstep(.02, .05, fq.z)) * step(-.17, fq.y) * step(fq.y, .16) * step(abs(fq.x), .115) * smoothstep(-.12, -.06, fq.y + fq.z*1.4 + .05);
    if (onHead > .001) {
      vec4 F = mix(uFaceR, uFaceL, smoothstep(-.013, .013, fq.x)); float sd = fq.x < 0. ? -1. : 1.; vec3 m = vec3(abs(fq.x), fq.y, fq.z), dq = vec3(0.);
      #define NEAR(c, r) exp(-dot((m - c)/r, (m - c)/r))
      float brow = NEAR(vec3(.026,.032,.08), vec3(.026,.017,.03)), inner = NEAR(vec3(.012,.034,.085), vec3(.012,.018,.025));
      dq.y += -max(F.y, 0.)*brow*.0155 + max(-F.y, 0.)*(inner*.019 + brow*.004); dq.z += max(F.y, 0.)*brow*.009; dq.x -= max(F.y, 0.)*brow*.004;
      float lip = NEAR(vec3(.017,-.042,.085), vec3(.024,.019,.03)), nose = NEAR(vec3(.009,-.008,.088), vec3(.016,.02,.022));
      dq.y += F.x*(lip*.0135 + nose*.006); dq.z += F.x*(lip*.005 + nose*(.003 + .0022*sin(fq.y*780.)));
      vec2 so = m.xy - vec2(.0305, .0075); float sr = length(so); dq.xy += so/max(sr, .004)*exp(-pow((sr - .025)/.0125, 2.))*smoothstep(.02, .06, fq.z)*F.z*.0105;
      float ck = NEAR(vec3(.05,-.055,.05), vec3(.022,.042,.042)); dq += ck*(F.w > 0. ? vec3(.017, .0125, -.007) : vec3(.016, .004, .011))*F.w;
      dq.y += uSkull*(max(fq.y - .035, 0.)*.62 - max(-.02 - fq.y, 0.)*.1); dq.x -= uSkull*m.x*smoothstep(.03, .12, fq.y)*.28; dq.x *= sd;
      float crawl = vn3(fq*vec3(44., 40., 44.) + vec3(uTime*1.7, -uTime*2.3, uTime)) - .42; transformed += (dq*1.3 + normal*uStrain*max(crawl, 0.)*.026*smoothstep(-.01, .05, fq.y + .03*sin(uTime*3.)))*onHead;
    }
  }
`;

export function glooMaterial(U) {
  const m = new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: .6, metalness: 0, clearcoat: .55, clearcoatRoughness: .22 });
  m.userData.uniforms = U;
  patchLit(m, {
    mirror: 2.2, key: 'flesh',
    extraVertex: sh => {
      sh.vertexShader = 'attribute vec4 aInfo; attribute vec3 aMat; attribute float aMaw, aRose;\nvarying vec4 vInfo; varying vec3 vMat, vBind; varying float vRose;\nuniform float uTime, uWarp, uShudder, uMelt, uMaw, uFaceOn, uStrain, uSkull; uniform vec4 uFaceL, uFaceR;\n' + NOISE + sh.vertexShader
        .replace('#include <begin_vertex>', `
          vec3 transformed = position; vInfo = aInfo; vMat = aMat; vBind = position; vRose = aRose;
          float soft = (1. - aMat.y) * (1. - aMat.x*.9) * (1. - aInfo.w) * smoothstep(.25, .8, aInfo.x);
          transformed += normal * (slimeH(position, uTime) - .3) * soft * .005;
          // Blisters fill and slacken, none of them together
          float who = dot(floor(position*13.), vec3(1.7, 2.9, 4.1));
          transformed += normal * aInfo.y * (.0035 + .0035*uWarp) * sin(uTime*(.9 + .5*uWarp + fract(who)) + who);
          // The hollow under the ribs. It opens outward from the middle.
          vec2 mq = position.xy - vec2(-.015, 1.43); float mw = aMaw * uMaw * (.88 + .12*sin(uTime*7. + position.y*9.));
          transformed.xy += normalize(mq + vec2(1e-4)) * mw * .155 * smoothstep(0., .05, length(mq)); transformed.z += mw * (.07*smoothstep(.02, .1, length(mq)) - .16*(1. - smoothstep(0., .075, length(mq))));
          transformed += vec3(sin(uTime*47.+position.y*29.), sin(uTime*53.+position.x*31.)*.5, cos(uTime*43.+position.y*23.)) * .015 * uShudder;` + FACE_GLSL)
        .replace('#include <project_vertex>', MELT_GLSL + '\nvNormal = normalize(mix(vNormal, normalMatrix*normalize(vec3(cos(an)*ringR*.35, 1., sin(an)*ringR*.35)), gm));\n#include <project_vertex>');
    },
    extraFragment: sh => {
      sh.fragmentShader = 'varying vec4 vInfo; varying vec3 vMat, vBind; varying float vRose;\nuniform float uWarp, uMelt, uHuman, uMaw, uFaceOn, uStrain;\nfloat fVein, fSlime, fBare;\n' + NOISE + sh.fragmentShader
        .replace('#include <color_fragment>', `
          #include <color_fragment>
          if (uHuman > .02 && vn3(vBind*21.)*.75 + vn3(vBind*67.)*.25 < uHuman*1.45 - .28) discard;          // it lets go of itself in holes
          float thin = clamp(1.-vInfo.x, 0., 1.), boil = vInfo.y, ao = vInfo.z, pale = vMat.x, bone = vMat.y, raw = vMat.z; fBare = max(pale, bone);
          float n1 = vn3(vBind*vec3(8.,6.,8.)+2.), n2 = vn3(vBind*29.), n3 = vn3(vBind*88.), str = vn3(vBind*vec3(70.,13.,70.)+5.);
          float cut = max(exp(-pow((2.*vn3(vBind*vec3(9.,8.,9.)+31.)-1. + (n2-.5)*.2)*15., 2.)), .6*exp(-pow((2.*vn3(vBind*vec3(21.,19.,21.)+3.)-1. + (n3-.5)*.2)*17., 2.)));
          // Drained hide: tallow, uneven, and thin enough in places to see what colour it is underneath
          vec3 hide = mix(vec3(.17,.118,.078), vec3(.42,.325,.21), smoothstep(.22,.8, n1*.55 + n2*.45)); hide = mix(hide, vec3(.53,.44,.3), smoothstep(.56,.86, n2*.5 + n1*.5)*.5);
          hide *= .74 + .5*str;
          float sore = smoothstep(.5,.72, vn3(vBind*vec3(11.,8.,11.)+9.)*.7 + n2*.3); hide = mix(hide, vec3(.25,.082,.062)*(.6+.8*str), sore*.5);
          fVein = max(ridge(vBind*vec3(17.,9.,17.)), .6*ridge(vBind*vec3(39.,23.,39.)+7.)); hide = mix(hide, vec3(.2,.075,.07), fVein*.26);
          // Hands, feet, and wherever else it presses on the ship: the blood has come up and stayed
          vec3 rosy = mix(vec3(.17,.058,.045), vec3(.36,.185,.145), n1*.35 + n2*.65)*(.7+.6*str); rosy = mix(rosy, vec3(.42,.3,.21), smoothstep(.55,.85, n3*.4+n2*.6)*.45); hide = mix(hide, rosy, vRose*.78);
          vec3 sac = mix(vec3(.135,.042,.036), vec3(.37,.2,.155), n2*.5+n1*.5); sac *= .72 + .5*vn3(vBind*15.+4.); sac = mix(sac, vec3(.2,.03,.03), max(ridge(vBind*31.+3.)*.34, smoothstep(.92,.45,ao)*.75)); hide = mix(hide, sac, boil*.9);
          vec3 meat = mix(vec3(.095,.013,.011), vec3(.29,.068,.05), vn3(vBind*vec3(48.,15.,48.)))*(.7+.6*str);
          hide = mix(hide, meat, clamp(raw*.84 + smoothstep(.72,.3,ao)*.5, 0., 1.));
          // Bone, old and stained, and cracked where it has been hit
          float skull = smoothstep(2.0, 2.06, vBind.y);
          vec3 scalp = mix(vec3(.33,.262,.165), vec3(.56,.475,.33), n2*.55+n1*.45); scalp = mix(scalp, vec3(.2,.135,.085), max(fVein*.2, smoothstep(.6,.85,n3)*.3)); scalp = mix(scalp, vec3(.29,.12,.085), (smoothstep(2.2, 2.1, vBind.y + (n1-.5)*.07)*skull*.42 + (1.-skull)*sore*.35) + smoothstep(.8,.35,ao)*.42); scalp = mix(scalp, vec3(.1,.028,.024), smoothstep(.62,.2,ao)*.85); scalp *= 1. - cut*.6*skull*smoothstep(2.17,2.25,vBind.y);
          if (uFaceOn > .001) { float up = clamp(uStrain, 0., 1.3)*uFaceOn, beat = .75 + .25*sin(uTime*11.); scalp = mix(scalp, vec3(.085,.012,.022), clamp(max(ridge(vBind*23.+vec3(0.,uTime*.05,0.)), fVein)*up*beat*.8, 0., 1.)); scalp = mix(scalp, scalp*vec3(1.05,.6,.52), up*.4); }          // blood to the head
          hide = mix(hide, scalp, pale);
          vec3 horn = mix(vec3(.13,.078,.036), vec3(.46,.355,.19), smoothstep(.15,.85, vn3(vBind*vec3(60.,24.,60.))*.5+n2*.5)); horn = mix(horn, vec3(.09,.05,.026), smoothstep(.7,.92,n3)*.6 + ridge(vBind*45.)*.25); hide = mix(hide, horn, bone);
          // Slime pooled where it likes to pool: the front of the chest, the lap, every fold
          float coat = slimeH(vBind, uTime); fSlime = clamp(smoothstep(.44,.86, coat + (vn3(vBind*5.+1.)-.5)*.6)*.7 + smoothstep(.75,.35,ao)*.55 + raw*.3, 0., 1.) * (1.-fBare*.85);
          hide = mix(hide, hide*vec3(.68,.66,.5) + vec3(.014,.015,.008), fSlime*.6);
          hide = mix(hide, meat*mix(.12, .7, ao), vInfo.w*(1.-pale*.55));
          hide *= mix(mix(.16, 1., smoothstep(.12,.92,ao)), 1., uMelt);
          hide = pow(hide, vec3(1.14, 1.18, 1.22)) * mix(.68, .9, max(pale, bone*.6));                                   // so that a torch full on it still shows what it is
          diffuseColor.rgb = mix(hide, mix(vec3(.05,.027,.018), vec3(.14,.075,.048), n2) , uMelt*.8);
          diffuseColor.rgb *= mix(.42, 1., smoothstep(.35, 3.2, vViewPosition.z));  // the camera stops down for whatever fills the frame`)
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(mix(.6 + .26*n3, .3, fSlime), .66 + .14*n3, fBare);')
        .replace('#include <normal_fragment_maps>', `
          #include <normal_fragment_maps>
          { vec3 sp = -vViewPosition, sx = dFdx(sp), sy = dFdy(sp);
            float fine = 1. - smoothstep(2.5, 7., -sp.z*-1.), hide2 = 1. - fBare*.75;
            float hh = (vn3(vBind*vec3(120.,34.,120.))*.0026 + vn3(vBind*52.)*.0036 + fVein*.0024)*hide2*(1.-fSlime*.5) + slimeH(vBind,uTime)*.002*fSlime + vn3(vBind*165.)*.00075*fine + bone*vn3(vBind*vec3(110.,30.,110.))*.0016;
            vec2 dH = vec2(dFdx(hh), dFdy(hh)); vec3 r1 = cross(sy, normal), r2 = cross(normal, sx); float det = dot(sx, r1);
            det *= faceDirection; vec3 gr = sign(det)*(dH.x*r1 + dH.y*r2)/max(abs(det), 1e-9); gr /= max(1., length(gr)*.9); normal = normalize(normal - gr); vec3 vv = normalize(vViewPosition); normal = normalize(normal + vv*max(0., .06 - dot(normal, vv))); }`)
        .replace('#include <clearcoat_normal_fragment_begin>', 'vec3 clearcoatNormal = normal;')
        .replace('#include <clearcoat_normal_fragment_maps>', '')
        .replace('#include <lights_fragment_end>', `
          #include <lights_fragment_end>
          { // light that gets into the thin parts comes back out as blood
            vec3 lightIn = reflectedLight.directDiffuse / max(diffuseColor.rgb, vec3(.01));
            float rim = pow(1.-clamp(dot(normal, normalize(vViewPosition)),0.,1.), 2.5), wet = (.1 + .8*fSlime)*mix(1., .3, fBare)*mix(.2, 1., ao);
            reflectedLight.directDiffuse += lightIn*vec3(.06,.016,.009)*(thin*thin*.55 + rim*.25 + boil*.3)*(1.-pale*.7);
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
