// ═══════════════════════════════════════════════════════════════════════════════
// The plan of a deck: where there is floor, what kind of place it is, what stands in it.
//
// Runs under the level seed, so everybody aboard gets the same ship. No imports and no
// drawing: ferry-world.js builds what this decides, and the tests run it on its own.
// ═══════════════════════════════════════════════════════════════════════════════
export const T = { FLOOR: 0, WALL: 1, PILLAR: 2 };
export const ZONE = { CORRIDOR: 0, LOUNGE: 1, CAFE: 2, CARS: 3, SEATS: 4, HOLD: 5 };
export const PROP = { NONE: 0, COLUMN: 1, SOFA: 2, TABLE: 3, CAR: 4, ROWS: 5, MACHINE: 6, LORRY: 7, PIER: 8, STAIR: 9, DOOR: 10, CHAIR: 11 };
const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const rnd = (a, b) => a + Math.random() * (b - a);
const irnd = (a, b) => a + (Math.random() * (b - a + 1) | 0);

/* ═════════════════════════════ LAYOUT ═════════════════════════════ */
export class ShipLayout {
  constructor(n) { this.n = n; }

  generate() {
    for (let tries = 0; ; tries++) {
      const d = this.attempt();
      let open = 0;
      for (const col of d.grid) for (const c of col) if (c === T.FLOOR) open++;
      if (open > this.n * this.n * .24 || tries > 12) return d;
    }
  }

  attempt() {
    const n = this.n;
    const g = Array.from({ length: n }, () => new Array(n).fill(T.WALL));
    const zone = new Uint8Array(n * n), prop = new Uint8Array(n * n), turn = new Uint8Array(n * n);
    const open = (x, y) => { if (x > 0 && y > 0 && x < n - 1 && y < n - 1) g[x][y] = T.FLOOR; };

    // Long passenger corridors running fore to aft. Real ships have two; this one keeps going.
    const lanes = [];
    for (let x = irnd(2, 4); x < n - 3; x += irnd(4, 7)) lanes.push(x);
    const laneAt = lanes.map(x => {
      const at = new Array(n).fill(-1);
      let cx = x;
      for (let y = 2; y < n - 2; y++) {
        if (Math.random() < .05 && y > 5 && y < n - 6) {           // a jog you only notice once you've lost your bearings
          const nx = cx + (Math.random() < .5 ? -1 : 1);
          if (nx > 1 && nx < n - 2 && Math.abs(nx - x) <= 1) { open(nx, y); cx = nx; }
        }
        open(cx, y); at[y] = cx;
      }
      for (let k = irnd(1, 3); k > 0; k--) {                       // bulkheads that end the corridor for no reason
        const y0 = irnd(6, n - 9), len = irnd(2, 3);
        for (let y = y0; y < y0 + len; y++) { if (at[y] >= 0) g[at[y]][y] = T.WALL; at[y] = -1; }
      }
      return at;
    });
    for (let i = 0; i + 1 < lanes.length; i++) {
      for (let y = irnd(2, 6); y < n - 2; y += irnd(5, 10)) {
        const a = laneAt[i][y], b = laneAt[i + 1][y];
        if (a < 0 || b < 0) continue;
        for (let x = a; x <= b; x++) open(x, y);
      }
    }
    for (let k = 0; k < 26; k++) {                                  // cabin alcoves: dead ends
      const x = irnd(3, n - 4), y = irnd(3, n - 4);
      if (g[x][y] !== T.FLOOR) continue;
      const dx = Math.random() < .5 ? -1 : 1;
      if (g[x + dx][y] === T.WALL && g[x + dx][y - 1] === T.WALL && g[x + dx][y + 1] === T.WALL) open(x + dx, y);
    }

    const rooms = [];
    const carve = (w, h, theme) => {
      for (let t = 0; t < 240; t++) {
        const x = irnd(2, n - w - 3), y = irnd(2, n - h - 3);
        if (rooms.some(r => x < r[0] + r[2] + 3 && x + w + 3 > r[0] && y < r[1] + r[3] + 3 && y + h + 3 > r[1])) continue;
        for (let a = x; a < x + w; a++) for (let b = y; b < y + h; b++) { g[a][b] = T.FLOOR; zone[a * n + b] = theme; }
        rooms.push([x, y, w, h, theme]);
        return;
      }
    };
    carve(irnd(9, 11), irnd(13, 17), ZONE.CARS);
    carve(11, 11, ZONE.HOLD);                                      // not on any deck plan
    carve(irnd(7, 9), irnd(9, 12), ZONE.SEATS);
    carve(irnd(8, 10), irnd(8, 10), ZONE.LOUNGE);
    carve(irnd(7, 9), irnd(7, 10), ZONE.CAFE);
    for (let i = 0; i < 7; i++) carve(3, irnd(2, 3), ZONE.CORRIDOR);

    // Furniture only ever sits on cells with clear floor on all sides, so it can never seal a route
    for (const [x, y, w, h, theme] of rooms) {
      if (!theme) continue;
      if (theme === ZONE.HOLD) { this.furnishHold(x, y, w, h, (a, b, p) => { const id = a * n + b; g[a][b] = T.PILLAR; prop[id] = p; turn[id] = Math.random() < .5 ? 0 : 1; }); continue; }
      for (let a = x + 1; a < x + w - 1; a += 2) for (let b = y + 1; b < y + h - 1; b += 2) {
        const id = a * n + b, r = Math.random();
        let p = PROP.NONE;
        if (theme === ZONE.CARS) p = r < .5 ? PROP.CAR : r < .72 ? PROP.LORRY : r < .82 ? PROP.COLUMN : PROP.NONE;
        else if (theme === ZONE.SEATS) p = r < .86 ? PROP.ROWS : PROP.NONE;
        else if (theme === ZONE.LOUNGE) p = r < .5 ? PROP.SOFA : r < .62 ? PROP.COLUMN : r < .7 ? PROP.MACHINE : r < .82 ? PROP.TABLE : PROP.NONE;
        else p = r < .72 ? PROP.TABLE : r < .82 ? PROP.MACHINE : PROP.NONE;
        if (!p) continue;
        g[a][b] = T.PILLAR; prop[id] = p; turn[id] = Math.random() < .5 ? 0 : 1;
      }
    }

    const half = n * .5;
    let sp = { x: n >> 1, y: n >> 1 }, best = 1e9;
    for (let x = 1; x < n - 1; x++) for (let y = 1; y < n - 1; y++) {
      if (g[x][y] !== T.FLOOR || zone[x * n + y]) continue;
      const d = (x - half) ** 2 + (y - half) ** 2;
      if (d < best) { best = d; sp = { x, y }; }
    }
    for (const r of rooms) if (r[4]) this.connect(g, sp, r);
    this.seal(g, sp.x, sp.y);
    return { grid: g, spawn: sp, rooms, zone, prop, turn };
  }

  reach(g, sx, sy) {
    const n = this.n, seen = new Uint8Array(n * n), st = [sx * n + sy]; seen[st[0]] = 1;
    while (st.length) { const id = st.pop(), x = (id / n) | 0, y = id % n; for (const [dx, dy] of DIRS) { const k = (x + dx) * n + y + dy; if (!seen[k] && g[x + dx]?.[y + dy] === T.FLOOR) { seen[k] = 1; st.push(k); } } }
    return seen;
  }
  /** A big room nothing happens to lead to gets a passage of its own, the shortest one there is. */
  connect(g, sp, [x, y, w, h]) {
    const n = this.n, seen = this.reach(g, sp.x, sp.y); if (seen[x * n + y]) return;
    let best = null; for (let a = 1; a < n - 1; a++) for (let b = 1; b < n - 1; b++) {
      if (!seen[a * n + b]) continue; const ex = Math.max(x, Math.min(x + w - 1, a)), ey = Math.max(y, Math.min(y + h - 1, b)), d = Math.abs(ex - a) + Math.abs(ey - b); if (!best || d < best[0]) best = [d, a, b, ex, ey];
    }
    if (!best) return; let [, a, b, ex, ey] = best;
    while (a !== ex || b !== ey) { if (a !== ex) a += Math.sign(ex - a); else b += Math.sign(ey - b); if (g[a][b] === T.WALL) g[a][b] = T.FLOOR; }
  }

  /** A room far too big for the ship it is in. One lamp, one chair, and things that have no business standing on their own. */
  furnishHold(x, y, w, h, put) {
    const mx = x + (w >> 1), my = y + (h >> 1), free = [];
    for (let a = x + 1; a < x + w - 1; a += 2) for (let b = y + 1; b < y + h - 1; b += 2) if (Math.max(Math.abs(a - mx), Math.abs(b - my)) > 2) free.push([a, b]);
    const take = () => free.splice(Math.random() * free.length | 0, 1)[0];
    put(mx, my, PROP.CHAIR); put(...take(), PROP.STAIR); for (let k = irnd(1, 2); k > 0; k--) put(...take(), PROP.DOOR); for (let k = irnd(4, 6); k > 0; k--) put(...take(), PROP.PIER);
  }

  seal(g, sx, sy) {
    const n = this.n, seen = new Uint8Array(n * n), st = [sx * n + sy];
    seen[sx * n + sy] = 1;
    while (st.length) {
      const id = st.pop(), x = (id / n) | 0, y = id % n;
      for (const [dx, dy] of DIRS) {
        const X = x + dx, Y = y + dy, k = X * n + Y;
        if (X >= 0 && Y >= 0 && X < n && Y < n && !seen[k] && g[X][Y] !== T.WALL) { seen[k] = 1; st.push(k); }
      }
    }
    for (let x = 0; x < n; x++) for (let y = 0; y < n; y++) if (!seen[x * n + y]) g[x][y] = T.WALL;
  }
}

/* ── What can be seen from where (sight.js) ── */
const RAYS = 480, FROM = [-2.3, 0, 2.3];
const SIN = Array.from({ length: RAYS }, (_, i) => Math.sin(i / RAYS * Math.PI * 2 + .0037)), COS = Array.from({ length: RAYS }, (_, i) => Math.cos(i / RAYS * Math.PI * 2 + .0037));

/** Every open cell some part of which can be seen from some part of this one. out: n*n flags. */
export function seenFrom(wall, n, cx, cy, reach, out, C = 5) {
  const near = new Uint8Array(n * n); near[cx * n + cy] = 1;
  for (const ox of FROM) for (const oy of FROM) for (let r = 0; r < RAYS; r++) {
    // From wall to wall along the grid lines, in units of one cell
    const dx = COS[r], dy = SIN[r], px = ox / C + .5, py = oy / C + .5, sx = dx > 0 ? 1 : -1, sy = dy > 0 ? 1 : -1, ax = Math.abs(1 / dx), ay = Math.abs(1 / dy);
    let x = cx, y = cy, tx = (dx > 0 ? 1 - px : px) * ax, ty = (dy > 0 ? 1 - py : py) * ay;
    for (;;) { let t; if (tx < ty) { t = tx; tx += ax; x += sx; } else { t = ty; ty += ay; y += sy; } if (t > reach || x < 0 || y < 0 || x >= n || y >= n || wall(x, y)) break; near[x * n + y] = 1; }
  }
  out.fill(0);
  for (let x = 0; x < n; x++) for (let y = 0; y < n; y++) if (near[x * n + y]) for (let a = Math.max(0, x - 1); a <= Math.min(n - 1, x + 1); a++) for (let b = Math.max(0, y - 1); b <= Math.min(n - 1, y + 1); b++) out[a * n + b] = 1;
  return out;
}
