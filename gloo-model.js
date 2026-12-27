// ═══════════════════════════════════════════════════════════════════════════════
// ITS SKIN, FETCHED
//
// models/entity/near.glb, mid.glb and far.glb are the owner's sculpture at three weights, already
// divided among the bones in gloo-body.js (tools/entity/README.md). The paint is in the .webp files
// next to them. One of each is loaded, once, however many bodies are using it.
//
//   near  130 000 triangles   what is standing over you, on a computer
//   mid    46 000             a few metres off; on a phone, the nearest there is
//   far    13 000             the length of a corridor. No textures: its colours are in its corners
// ═══════════════════════════════════════════════════════════════════════════════
import * as THREE from 'three';

const HOME = new URL('./models/entity/', import.meta.url), TYPES = { 5120: Int8Array, 5121: Uint8Array, 5122: Int16Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array }, SIZE = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 };
const NAMES = { POSITION: 'position', NORMAL: 'normal', TEXCOORD_0: 'uv', JOINTS_0: 'skinIndex', WEIGHTS_0: 'skinWeight', COLOR_0: 'color', _FX: 'aFx' };

/** A .glb as this game's tools write it: one mesh, one primitive, one buffer. */
export function readBody(buf) {
  const d = new DataView(buf); if (d.getUint32(0, true) !== 0x46546c67) throw new Error('not a glb'); const n = d.getUint32(12, true), j = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 20, n))), at = 28 + n, g = new THREE.BufferGeometry();
  const node = j.nodes[0], prim = j.meshes[0].primitives[0], S = node.scale || [1, 1, 1], T = node.translation || [0, 0, 0];
  const read = i => { const a = j.accessors[i], v = j.bufferViews[a.bufferView], K = TYPES[a.componentType], k = SIZE[a.type], off = at + (v.byteOffset || 0) + (a.byteOffset || 0), step = v.byteStride ? v.byteStride / K.BYTES_PER_ELEMENT : k, len = (a.count - 1) * step + k, src = off % K.BYTES_PER_ELEMENT ? new K(buf.slice(off, off + len * K.BYTES_PER_ELEMENT)) : new K(buf, off, len); return { a, k, step, src }; };
  for (const [name, i] of Object.entries(prim.attributes)) {
    const { a, k, step, src } = read(i), as = NAMES[name]; if (!as) continue;
    if (as === 'position') { const o = new Float32Array(a.count * 3), q = a.normalized ? 1 / 65535 : 1; for (let v = 0; v < a.count; v++) for (let c = 0; c < 3; c++) o[v * 3 + c] = src[v * step + c] * q * S[c] + T[c]; g.setAttribute(as, new THREE.BufferAttribute(o, 3)); }
    else if (step !== k) g.setAttribute(as, new THREE.InterleavedBufferAttribute(new THREE.InterleavedBuffer(src.length % step ? pad(src, a.count * step) : src, step), k, 0, !!a.normalized));
    else g.setAttribute(as, new THREE.BufferAttribute(src, k, !!a.normalized));
  }
  g.setIndex(new THREE.BufferAttribute(read(prim.indices).src, 1)); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 1.2, 0), 3.4); g.boundingBox = new THREE.Box3(new THREE.Vector3(-3, -3, -3), new THREE.Vector3(3, 4, 3));
  return g;
}
const pad = (a, n) => { const o = new a.constructor(n); o.set(a); return o; };

const wait = ms => new Promise(r => setTimeout(r, ms)), got = {};
/** Try until it is here. A dropped connection must not leave an invisible thing in the corridors: until this has come, it does not hunt (monster.js: spawn). */
const keep = (name, job) => (got[name] ||= (async () => { for (let n = 0; ; n++) try { return await job(); } catch (e) { if (n === 2) console.warn('The Entity: still trying to load ' + name, e); await wait(Math.min(15000, 700 * 1.8 ** n)); } })());
/** Whoever can hand a thing to the graphics card before it is needed (ready.js). Without one it is handed over when it is first drawn. */
let hands = null; export const through = r => { hands = r; }; const given = async q => { await hands?.give(q); return q; };
const body = name => keep(name, async () => { const r = await fetch(new URL(name + '.glb', HOME)); if (!r.ok) throw new Error(r.status); return given(readBody(await r.arrayBuffer())); });
/** Unpacked on another thread where the browser will do that. Otherwise the game stands still for as long as it takes, the first time the thing is looked at. */
const unpack = async url => {
  if (typeof createImageBitmap === 'function') try { const r = await fetch(url); if (!r.ok) throw 0; const b = await createImageBitmap(await r.blob(), { imageOrientation: 'flipY', premultiplyAlpha: 'none', colorSpaceConversion: 'none' }), t = new THREE.Texture(b); t.flipY = false; t.needsUpdate = true; return t; } catch { /* an older browser, which can't do all of that */ }
  return new THREE.TextureLoader().loadAsync(url);
};
const paint = (name, srgb) => keep(name, async () => { const t = await unpack(new URL(name + '.webp', HOME).href); t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.anisotropy = 4; return given(t); });

/** Everything it needs to be seen, worst first: far, then the body people meet, then the best one. each(name, geometry) as they come; painted(maps) when the paint has. */
export function fetchBody(lite, each, painted) {
  const px = lite ? 1024 : 2048; const far = body('far').then(g => each('far', g));
  const mid = Promise.all([body('mid'), paint('color-' + px, true), paint('normal-' + px), paint('surface-' + px)]).then(([g, map, normalMap, surface]) => { painted({ map, normalMap, surface }); each('mid', g); });
  if (!lite) mid.then(() => body('near')).then(g => each('near', g)); return Promise.all([far, mid]);
}
/** Start fetching before anybody has asked for it (the title screen is a good time). */
export function warmBody(lite) { fetchBody(lite, () => {}, () => {}); }
