import test from 'node:test'; import assert from 'node:assert/strict'; import { ShipLayout, T, seenFrom } from '../ship-layout.js'; import { withSeed } from './helpers.js';
const N = 45, C = 5, deck = seed => withSeed(seed, () => new ShipLayout(N).generate());

test('nothing you could see from anywhere in a cell is ever left out', () => withSeed(3, () => {
  for (const seed of [1, 2, 3, 4]) {
    const g = deck(seed).grid, wall = (x, y) => g[x]?.[y] === undefined || g[x][y] === T.WALL, open = [];
    const solid = (x, y) => { for (const a of [-.1, .1]) for (const b of [-.1, .1]) if (wall(Math.round(x + a), Math.round(y + b))) return true; return false; };             // bulkheads stand half a metre proud of their cell
    for (let x = 0; x < N; x++) for (let y = 0; y < N; y++) if (!wall(x, y)) open.push([x, y]); const out = new Uint8Array(N * N);
    for (let k = 0; k < 40; k++) {
      const [cx, cy] = open[Math.random() * open.length | 0]; seenFrom(wall, N, cx, cy, 150 / C, out, C); assert.equal(out[cx * N + cy], 1);
      for (let r = 0; r < 700; r++) { const a = Math.random() * 6.2832, X = cx + (Math.random() - .5) * .8, Y = cy + (Math.random() - .5) * .8, dx = Math.cos(a), dy = Math.sin(a); for (let t = 0; t < 29; t += .04) { const px = X + dx * t, py = Y + dy * t, x = Math.round(px), y = Math.round(py); if (solid(px, py)) break; assert.equal(out[x * N + y], 1, `deck ${seed}: ${x},${y} from ${cx},${cy}`); } }
    }
  }
}));
test('and most of the ship is left out, or there would be no point', () => { const g = deck(9).grid, wall = (x, y) => g[x]?.[y] === undefined || g[x][y] === T.WALL, out = new Uint8Array(N * N); let seen = 0, all = 0, n = 0; for (let x = 0; x < N; x++) for (let y = 0; y < N; y++) if (!wall(x, y)) { all++; if ((x + y) % 7) continue; n++; seenFrom(wall, N, x, y, 30, out, C); for (let i = 0; i < N * N; i++) if (out[i] && !wall(i / N | 0, i % N)) seen++; } assert.ok(seen / n < all * .4, `${(seen / n / all * 100).toFixed(0)}%`); });
