// ═══════════════════════════════════════════════════════════════════════════════
// Runs on a thread of its own (bodies.js, hire). Everybody aboard is modelled here,
// one at a time, so that nobody has to wait for it with the lights on.
// ═══════════════════════════════════════════════════════════════════════════════
import { steps, disguiseGeometry } from './bodies.js';
import { buildSteps, PB } from './gloo-body.js';

const drain = g => { let r; do r = g.next(); while (!r.done); return r.value; };
onmessage = ({ data: { name, scale } }) => {
  const g = drain(name === 'gloo' || name === 'gloo~' ? buildSteps(scale) : name === 'disguise' ? disguiseGeometry(PB) : steps(name)), s = g.boundingSphere;
  const parts = Object.entries(g.attributes).map(([n, a]) => [n, a.array, a.itemSize]);
  postMessage({ name, parts, index: g.index.array, ball: s && [s.center.x, s.center.y, s.center.z, s.radius], keep: g.userData }, [...new Set([...parts.map(p => p[1].buffer), g.index.array.buffer])]);
};
postMessage('here');
