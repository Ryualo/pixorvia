// ═══════════════════════════════════════════════════════════════════════════════
// The plan of a deck: where there is floor, what kind of place it is, what stands in it.
//
// Runs under the level seed, so everybody aboard gets the same ship. No imports and no
// drawing: ferry-world.js builds what this decides, and the tests run it on its own.
// ═══════════════════════════════════════════════════════════════════════════════
export const T = { FLOOR: 0, WALL: 1, PILLAR: 2 };
export const ZONE = { CORRIDOR: 0, LOUNGE: 1, CAFE: 2, CARS: 3, SEATS: 4, HOLD: 5, ENGINE: 6 };
export const PROP = { NONE: 0, COLUMN: 1, SOFA: 2, TABLE: 3, CAR: 4, ROWS: 5, MACHINE: 6, LORRY: 7, PIER: 8, STAIR: 9, DOOR: 10, CHAIR: 11, ENGINE: 12, BOILER: 13, PUMPS: 14, COOLER: 15, BOTTLES: 16, SWITCH: 17 };
/**
 * How high each cell stands. 0 is the deck, 1 is the floor above it, and STAIRS + d is a flight going up towards DIRS[d].
 * There is only ever one floor to a cell: what is under a gallery is machinery, or joinery, and nobody can get in among it.
 */
export const LOW = 0, HIGH = 1, STAIRS = 2, RISE = 3.12, TREADS = 15;      // RISE: metres from one floor to the next
export const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];
/** How high a cell stands along its edge towards DIRS[d]: 0, 1, or NaN for the side of a staircase, which is no way on or off. */
export const edgeOf = (level, d) => level < STAIRS ? level : level - STAIRS === d ? 1 : level - STAIRS === (d ^ 1) ? 0 : NaN;
/** Can you step from one cell to the next, going DIRS[d]? */
export const steps = (from, to, d) => edgeOf(from, d) === edgeOf(to, d ^ 1);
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
      if (open > this.n * this.n * .24 && this.sound(d) || tries > 60) return d;
    }
  }

  attempt() {
    const n = this.n;
    const g = Array.from({ length: n }, () => new Array(n).fill(T.WALL));
    const zone = new Uint8Array(n * n), prop = new Uint8Array(n * n), turn = new Uint8Array(n * n), level = this.level = new Uint8Array(n * n);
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
        return rooms[rooms.length - 1];
      }
    };
    const across = Math.random() < .5, engine = carve(across ? 11 : 7, across ? 7 : 11, ZONE.ENGINE);
    carve(irnd(9, 11), irnd(13, 17), ZONE.CARS);
    carve(11, 11, ZONE.HOLD);                                      // not on any deck plan
    carve(irnd(7, 9), irnd(9, 12), ZONE.SEATS);
    const lounge = carve(irnd(8, 10), irnd(8, 10), ZONE.LOUNGE);
    carve(irnd(7, 9), irnd(7, 10), ZONE.CAFE);
    for (let i = 0; i < 7; i++) carve(3, irnd(2, 3), ZONE.CORRIDOR);

    const put = (a, b, p, t = Math.random() < .5 ? 0 : 1) => { const id = a * n + b; g[a][b] = T.PILLAR; prop[id] = p; turn[id] = t; };
    if (engine) this.furnishEngine(engine, put); if (lounge) this.furnishLounge(lounge, put);
    // Nobody built a door half way up a wall: whatever ran along the far side of a gallery stops short of it
    for (let x = 1; x < n - 1; x++) for (let y = 1; y < n - 1; y++) if (g[x][y] === T.FLOOR && !zone[x * n + y] && DIRS.some(([dx, dy]) => level[(x + dx) * n + y + dy])) g[x][y] = T.WALL;

    // Furniture only ever sits on cells with clear floor on all sides, so it can never seal a route
    for (const [x, y, w, h, theme] of rooms) {
      if (!theme || theme === ZONE.ENGINE || theme === ZONE.LOUNGE) continue;
      if (theme === ZONE.HOLD) { this.furnishHold(x, y, w, h, put); continue; }
      for (let a = x + 1; a < x + w - 1; a += 2) for (let b = y + 1; b < y + h - 1; b += 2) {
        const r = Math.random(); let p = PROP.NONE;
        if (theme === ZONE.CARS) p = r < .5 ? PROP.CAR : r < .72 ? PROP.LORRY : r < .82 ? PROP.COLUMN : PROP.NONE;
        else if (theme === ZONE.SEATS) p = r < .86 ? PROP.ROWS : PROP.NONE;
        else p = r < .72 ? PROP.TABLE : r < .82 ? PROP.MACHINE : PROP.NONE;
        if (p) put(a, b, p);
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
    this.seal(g, sp.x, sp.y); sp = this.wake(g, zone, d => d >= 9 && d <= 16, engine, sp);
    return { grid: g, spawn: sp, rooms, zone, prop, turn, level };
  }

  /** Where you come to: as near the middle of her as can be, and a minute's walk from the engines, so that you can hear them. */
  wake(g, zone, near, room, sp) {
    if (!room) return sp; const n = this.n, D = new Int32Array(n * n).fill(-1), q = [], mid = n >> 1; let best = 1e9, out = sp; for (let a = room[0]; a < room[0] + room[2]; a++) for (let b = room[1]; b < room[1] + room[3]; b++) if (g[a][b] === T.FLOOR && !this.level[a * n + b]) { D[a * n + b] = 0; q.push(a * n + b); }
    for (let h = 0; h < q.length; h++) { const id = q[h], x = id / n | 0, y = id % n; if (near(D[id]) && !zone[id]) { const d = (x - mid) ** 2 + (y - mid) ** 2; if (d < best) { best = d; out = { x, y }; } } for (let d = 0; d < 4; d++) { const X = x + DIRS[d][0], Y = y + DIRS[d][1], k = X * n + Y; if (D[k] < 0 && g[X]?.[Y] === T.FLOOR && steps(this.level[k], this.level[id], d ^ 1)) { D[k] = D[id] + 1; q.push(k); } } }
    return out;
  }
  reach(g, sx, sy) {
    const n = this.n, seen = new Uint8Array(n * n), st = [sx * n + sy]; seen[st[0]] = 1;
    while (st.length) { const id = st.pop(), x = (id / n) | 0, y = id % n; for (let d = 0; d < 4; d++) { const [dx, dy] = DIRS[d], k = (x + dx) * n + y + dy; if (!seen[k] && g[x + dx]?.[y + dy] === T.FLOOR && steps(this.level[id], this.level[k], d)) { seen[k] = 1; st.push(k); } } }
    return seen;
  }
  /** A big room nothing happens to lead to gets a passage of its own, the shortest one there is. */
  connect(g, sp, [x, y, w, h]) {
    const n = this.n, seen = this.reach(g, sp.x, sp.y), low = []; for (let a = x; a < x + w; a++) for (let b = y; b < y + h; b++) if (g[a][b] === T.FLOOR && !this.level[a * n + b]) low.push([a, b]); if (low.some(([a, b]) => seen[a * n + b])) return;
    let best = null; for (let a = 1; a < n - 1; a++) for (let b = 1; b < n - 1; b++) if (seen[a * n + b]) for (const [ex, ey] of low) { const d = Math.abs(ex - a) + Math.abs(ey - b); if (!best || d < best[0]) best = [d, a, b, ex, ey]; }
    if (!best) return; let [, a, b, ex, ey] = best;
    while (a !== ex || b !== ey) { if (a !== ex) a += Math.sign(ex - a); else b += Math.sign(ey - b); if (g[a][b] === T.WALL) g[a][b] = T.FLOOR; }
  }

  /** Everything that can be stood on can be got to on foot, the engine room is there with more than one way out of it, and nothing opens on to the side of a gallery. */
  sound(d) {
    const n = this.n, { grid: g, zone, level } = d, seen = this.reach(g, d.spawn.x, d.spawn.y), E = d.rooms.find(r => r[4] === ZONE.ENGINE); if (!E) return false; let ways = 0;
    for (let x = 1; x < n - 1; x++) for (let y = 1; y < n - 1; y++) {
      const id = x * n + y; if (g[x][y] !== T.FLOOR) continue; if (!seen[id]) return false;
      for (const [dx, dy] of DIRS) { const k = (x + dx) * n + y + dy; if (zone[id] || g[x + dx][y + dy] === T.WALL || !zone[k]) continue; if (level[k]) return false; if (zone[k] === ZONE.ENGINE && g[x + dx][y + dy] === T.FLOOR) ways++; }
    }
    return ways > 1;
  }
  /** Cells along (a) and across (b) a room, whichever way round it was built. up: DIRS index of +a. */
  axes([x, y, w, h], long = w >= h, fa = Math.random() < .5, fb = Math.random() < .5) {
    const L = long ? w : h, S = long ? h : w; return { L, S, at: (a, b) => { a = fa ? L - 1 - a : a; b = fb ? S - 1 - b : b; return long ? [x + a, y + b] : [x + b, y + a]; }, dir: (sa, sb) => { const v = sa ? [long, fa ? -sa : sa] : [!long, fb ? -sb : sb]; return (v[0] ? 0 : 2) + (v[1] > 0 ? 0 : 1); } };
  }
  /**
   * The engine room. The main engine lies along one side at gallery height with a walk in front of it, a flight of
   * stairs at each end, and the floor below is as full of machinery as will still let you through.
   *      a: 0 1 2 3 4 5 6 7 8 9 10
   *   b 6   ^ E E E E E E E E E ^       E engine   ^ gallery
   *     5   ^ ^ ^ ^ ^ ^ ^ ^ ^ ^ ^
   *     4   . / ^ . . . . . ^ \ .       / \ stairs, up towards the middle
   *     3   . . M M . M . M M . .
   *     2   . . . . . . . . . . .
   *     1   . M M . M M . M M . .
   *     0   . . . . . . . . . . .
   */
  furnishEngine(room, put) {
    const n = this.n, lv = this.level, A = this.axes(room), up = (a, b, v = HIGH) => { const [x, y] = A.at(a, b); lv[x * n + y] = v; }, L = A.L, along = A.dir(1, 0) < 2 ? 1 : 0;
    for (let a = 0; a < L; a++) { up(a, 5); up(a, 6); if (a && a < L - 1) put(...A.at(a, 6), PROP.ENGINE, A.dir(0, -1)); }
    up(2, 4); up(L - 3, 4); up(1, 4, STAIRS + A.dir(1, 0)); up(L - 2, 4, STAIRS + A.dir(-1, 0));
    const kit = [PROP.BOILER, PROP.PUMPS, PROP.COOLER, PROP.BOTTLES, PROP.SWITCH, PROP.PUMPS, PROP.BOILER, PROP.COOLER, PROP.PUMPS, PROP.BOTTLES, PROP.COOLER]; for (let i = kit.length - 1; i > 0; i--) { const j = Math.random() * (i + 1) | 0; [kit[i], kit[j]] = [kit[j], kit[i]]; }
    for (const [a, b] of [[1, 1], [2, 1], [4, 1], [5, 1], [7, 1], [8, 1], [2, 3], [3, 3], [5, 3], [7, 3], [8, 3]]) put(...A.at(a, b), kit.pop(), along);
  }
  /** The lounge has a gallery along one side, for people who would rather look down on the band. */
  furnishLounge(room, put) {
    const n = this.n, lv = this.level, A = this.axes(room), { L, S } = A, at = (a, b) => A.at(a, b), up = (a, b, v = HIGH) => { const [x, y] = at(a, b); lv[x * n + y] = v; };
    for (let a = 0; a < L; a++) { up(a, S - 1); up(a, S - 2); } up(1, S - 3, STAIRS + A.dir(0, 1)); up(L - 2, S - 3, STAIRS + A.dir(0, 1));
    for (let a = 1; a < L - 1; a += 2) for (let b = 1; b < S - 4; b += 2) { const r = Math.random(), p = r < .52 ? PROP.SOFA : r < .62 ? PROP.COLUMN : r < .7 ? PROP.MACHINE : r < .86 ? PROP.TABLE : 0; if (p) put(...at(a, b), p); }
    for (let a = 1; a < L - 1; a += 2) if (Math.random() < .6) put(...at(a, S - 1), Math.random() < .7 ? PROP.TABLE : PROP.MACHINE);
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
