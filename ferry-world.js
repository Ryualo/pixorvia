// ═══════════════════════════════════════════════════════════════════════════════
// Deck 4 of the M/F Halcyon: layout, geometry, dressing, collision and light grid.
//
// Everything random here runs under the level seed (see Game.newLevel), so co-op
// players build an identical ship.
// ═══════════════════════════════════════════════════════════════════════════════
import * as THREE from 'three';
import { SHARED, buildFerryMaterials, portholeMaterial, waterMaterial, PLATES } from './ferry-materials.js';
import { Crowd, pumpBodies } from './bodies.js';

export const T = { FLOOR: 0, WALL: 1, PILLAR: 2 };
export const ZONE = { CORRIDOR: 0, LOUNGE: 1, CAFE: 2, CARS: 3, SEATS: 4, HOLD: 5 };
const PROP = { NONE: 0, COLUMN: 1, SOFA: 2, TABLE: 3, CAR: 4, ROWS: 5, MACHINE: 6, LORRY: 7, PIER: 8, STAIR: 9, DOOR: 10, CHAIR: 11 };
// half extents [x, z] of what each prop occupies, and whether you can see over it
const PROP_EXT = [[0, 0], [.4, .4], [2.3, .98], [1.95, 1.95], [2.12, 1.95], [1.95, 1.55], [.55, .48], [1.3, 2.4], [.9, .9], [.9, 2.15], [.78, .14], [.36, .36]];
const PROP_TALL = [0, 1, 0, 0, 0, 0, 1, 1, 1, 1, 1, 0];
const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const RES = 3;                 // light grid texels per cell
const LAMP_R = 13;             // how far one lamp reaches (metres)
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

/* ═════════════════════════════ GEOMETRY WRITER ═════════════════════════════ */
class Geo {
  constructor() { this.p = []; this.n = []; this.u = []; this.c = []; this.x = []; this.i = []; }
  vert(x, y, z, nx, ny, nz, u, v, c, e) {
    this.p.push(x, y, z); this.n.push(nx, ny, nz); this.u.push(u, v); this.c.push(c[0], c[1], c[2]); this.x.push(e);
    return this.p.length / 3 - 1;
  }
  // a,b,c,d counter-clockwise seen from the side the normal points to
  quad(a, b, c, d, n, uv = [0, 0, 1, 1], col = WHITE, e = 0) {
    const i = this.vert(...a, ...n, uv[0], uv[1], col, e);
    this.vert(...b, ...n, uv[2], uv[1], col, e); this.vert(...c, ...n, uv[2], uv[3], col, e); this.vert(...d, ...n, uv[0], uv[3], col, e);
    this.i.push(i, i + 1, i + 2, i, i + 2, i + 3);
  }
  // Box centred at c with size s, turned by yaw; taper shrinks the top (for car cabins, cushions)
  box(cx, cy, cz, sx, sy, sz, col, yaw = 0, taperX = 1, taperZ = 1, tilt = 0) {
    const ca = Math.cos(yaw), sa = Math.sin(yaw), ct = Math.cos(tilt), st = Math.sin(tilt);
    const P = (x, y, z) => {
      const k = y > 0 ? 1 : 0, X = x * sx * .5 * (k ? taperX : 1), Z0 = z * sz * .5 * (k ? taperZ : 1), Y0 = y * sy * .5;
      const Y = Y0 * ct - Z0 * st, Z = Y0 * st + Z0 * ct;
      return [cx + X * ca + Z * sa, cy + Y, cz - X * sa + Z * ca];
    };
    const face = (a, b, c, d) => {
      const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = d[0] - a[0], vy = d[1] - a[1], vz = d[2] - a[2];
      let x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx; const l = Math.hypot(x, y, z) || 1;
      this.quad(a, b, c, d, [x / l, y / l, z / l], undefined, col);
    };
    const v = [P(-1, -1, -1), P(1, -1, -1), P(1, -1, 1), P(-1, -1, 1), P(-1, 1, -1), P(1, 1, -1), P(1, 1, 1), P(-1, 1, 1)];
    face(v[3], v[2], v[6], v[7]); face(v[1], v[0], v[4], v[5]); face(v[2], v[1], v[5], v[6]); face(v[0], v[3], v[7], v[4]);
    face(v[7], v[6], v[5], v[4]); if (cy - sy * .5 > .05) face(v[0], v[1], v[2], v[3]);
  }
  // n-sided cylinder along x, y or z
  tube(cx, cy, cz, r, len, axis, col, sides = 10, r2 = r, caps = true) {
    const pt = (a, t, rr) => { const q = Math.cos(a) * rr, w = Math.sin(a) * rr; return axis === 'y' ? [cx + q, cy + t, cz - w] : axis === 'x' ? [cx + t, cy + q, cz - w] : [cx + q, cy + w, cz + t]; };
    const nm = a => { const q = Math.cos(a), w = Math.sin(a); return axis === 'y' ? [q, 0, -w] : axis === 'x' ? [0, q, -w] : [q, w, 0]; };
    const base = this.p.length / 3, h = len * .5;
    for (let k = 0; k <= sides; k++) { const a = k / sides * 6.28318; this.vert(...pt(a, -h, r), ...nm(a), 0, 0, col, 0); this.vert(...pt(a, h, r2), ...nm(a), 0, 1, col, 0); }
    for (let k = 0; k < sides; k++) { const i = base + k * 2; if (axis === 'x') this.i.push(i, i + 1, i + 2, i + 1, i + 3, i + 2); else this.i.push(i, i + 2, i + 1, i + 1, i + 2, i + 3); }
    if (caps) for (const s of [-1, 1]) {
      const an = axis === 'y' ? [0, s, 0] : axis === 'x' ? [s, 0, 0] : [0, 0, s], rr = s > 0 ? r2 : r;
      const c = this.vert(...pt(0, s * h, 0), ...an, 0, 0, col, 0), f = this.p.length / 3;
      for (let k = 0; k <= sides; k++) this.vert(...pt(k / sides * 6.28318, s * h, rr), ...an, 0, 0, col, 0);
      const flip = (s > 0) !== (axis === 'x');
      for (let k = 0; k < sides; k++) flip ? this.i.push(c, f + k, f + k + 1) : this.i.push(c, f + k + 1, f + k);
    }
  }
  build(extra) {
    if (!this.i.length) return null;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.u, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    if (extra) g.setAttribute(extra, new THREE.Float32BufferAttribute(this.x, 1));
    g.setIndex(this.p.length / 3 > 65535 ? new THREE.Uint32BufferAttribute(this.i, 1) : new THREE.Uint16BufferAttribute(this.i, 1));
    g.computeBoundingSphere();
    return g;
  }
}
const WHITE = [1, 1, 1];
const hex = h => { const c = new THREE.Color(h); return [c.r, c.g, c.b]; };
const COL = {
  steel: hex(0x8b9190), dark: hex(0x24272a), black: hex(0x030303), wood: hex(0x5a3a22), teal: hex(0x2f5355), yellow: hex(0xa88420),
  rubber: hex(0x0d0d0e), glass: hex(0x0a1014), orange: hex(0xb8481a), red: hex(0x8c1712), cream: hex(0xb8b096), seat: hex(0x27335c),
  seat2: hex(0x3d1b2c), sofa: hex(0x5b1c26), chrome: hex(0xb4babb), paper: hex(0xc9c4b2)
};
const PAINT = [0x4b1210, 0x1d2a3f, 0x8d9290, 0x2a3a2c, 0x5c5136, 0x191b1f, 0x6a6e70, 0x3b2f4a].map(hex);

/* ═════════════════════════════ WORLD ═════════════════════════════ */
export class World {
  constructor(scene, data, CFG) {
    this.scene = scene; this.CFG = CFG;
    this.grid = data.grid; this.n = data.grid.length;
    this.zone = data.zone; this.prop = data.prop; this.turn = data.turn;
    this.rooms = data.rooms; this.spawn = data.spawn;
    this.largeRooms = data.rooms.filter(r => r[4]);
    this.inset = CFG.WALL_INSET;                         // walls stand a little proud of their cell
    this.reach = CFG.CELL * .5 - this.inset;             // distance from a cell's centre to its wall face
    this.root = new THREE.Group(); scene.add(this.root);
    this.fixtures = []; this.dirty = false; this._gridDirty = true;
    this.over = new Map();                               // cell -> solid boxes standing in its air: beams, jambs, signs, pipes
    this.vents = []; this.holes = []; this.portholes = []; this.figures = [];
    this.decor = new Map();
    this.owned = [];

    const n = this.n, N = n * n;
    this.flatGrid = new Uint8Array(N); this.roomMask = new Uint8Array(N); this.opennessMap = new Uint8Array(N);
    for (let x = 0; x < n; x++) for (let y = 0; y < n; y++) this.flatGrid[x * n + y] = this.grid[x][y];
    for (const [rx, ry, rw, rh] of this.largeRooms) for (let x = rx; x < rx + rw; x++) for (let y = ry; y < ry + rh; y++) this.roomMask[x * n + y] = 1;
    for (let x = 0; x < n; x++) for (let y = 0; y < n; y++) {
      let open = 0;
      for (let a = Math.max(0, x - 3); a <= Math.min(n - 1, x + 3); a++) for (let b = Math.max(0, y - 3); b <= Math.min(n - 1, y + 3); b++) if (this.flatGrid[a * n + b] === T.FLOOR) open++;
      this.opennessMap[x * n + y] = open;
    }
    this.build();
    this.initLightGrid();
  }

  w(i) { return i * this.CFG.CELL; }
  type(x, y) { return x < 0 || y < 0 || x >= this.n || y >= this.n ? T.WALL : this.flatGrid[x * this.n + y]; }
  isWall(x, y) { return this.type(x, y) === T.WALL; }
  open(x, y) { return this.type(x, y) !== T.WALL; }
  cell(px, pz) { return { x: Math.round(px / this.CFG.CELL), y: Math.round(pz / this.CFG.CELL) }; }
  isLargeRoomCell(x, y) { return x >= 0 && y >= 0 && x < this.n && y < this.n && this.roomMask[x * this.n + y] === 1; }
  getOpenness(x, y) { return x < 0 || y < 0 || x >= this.n || y >= this.n ? 0 : this.opennessMap[x * this.n + y]; }
  zoneAt(px, pz) { const c = this.cell(px, pz); return this.open(c.x, c.y) ? this.zone[c.x * this.n + c.y] : 0; }
  /** Ceiling height over a point. */
  ceilAt(px, pz) { return this.CFG.CEILINGS[this.zoneAt(px, pz)]; }
  ext(id) { const p = this.prop[id], e = PROP_EXT[p]; return this.turn[id] && p !== PROP.CAR && p !== PROP.LORRY ? [e[1], e[0]] : e; }
  /** Wall directions of a cell that have nothing mounted on them. */
  bareWalls(cx, cy) { return DIRS.filter(([dx, dy]) => this.isWall(cx + dx, cy + dy) && !this.decor.has(`${cx},${cy},${dx},${dy}`)); }

  /** Is this point inside something solid? sight = ignore things you can see over. */
  blocked(px, pz, sight = false, pad = 0) {
    const C = this.CFG.CELL, cx = Math.round(px / C), cy = Math.round(pz / C), t = this.type(cx, cy);
    if (t === T.WALL) return true;
    const lx = px - cx * C, lz = pz - cy * C, lim = this.reach - pad;
    const sx = lx > lim ? 1 : lx < -lim ? -1 : 0, sz = lz > lim ? 1 : lz < -lim ? -1 : 0;
    if (sx && this.isWall(cx + sx, cy)) return true;
    if (sz && this.isWall(cx, cy + sz)) return true;
    if (sx && sz && this.isWall(cx + sx, cy + sz)) return true;
    if (t === T.PILLAR) {
      const id = cx * this.n + cy;
      if (sight && !PROP_TALL[this.prop[id]]) return false;
      const e = this.ext(id);
      return Math.abs(lx) < e[0] + pad && Math.abs(lz) < e[1] + pad;
    }
    return false;
  }

  collides(px, pz, r) {
    const C = this.CFG.CELL, k = r + this.inset, wallE = C * .5 + this.inset;
    const x0 = Math.round((px - k) / C), x1 = Math.round((px + k) / C), y0 = Math.round((pz - k) / C), y1 = Math.round((pz + k) / C);
    for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) {
      const t = this.type(x, y);
      if (t === T.FLOOR) continue;
      let ex = wallE, ez = wallE;
      if (t === T.PILLAR) { const e = this.ext(x * this.n + y); ex = e[0]; ez = e[1]; }
      const cx = x * C, cz = y * C;
      if (px + r > cx - ex && px - r < cx + ex && pz + r > cz - ez && pz - r < cz + ez) return true;
    }
    return false;
  }

  /* ── Headroom. Everything with a body that is not a person asks these before it goes anywhere near a ceiling ── */
  addSolid(cx, cy, kind, X, Y, Z, sx, sy, sz) { const id = cx * this.n + cy; let l = this.over.get(id); if (!l) this.over.set(id, l = []); l.push({ kind, x0: X - sx / 2, x1: X + sx / 2, y0: Y - sy / 2, y1: Y + sy / 2, z0: Z - sz / 2, z1: Z + sz / 2 }); }
  /**
   * How far a ball at (x, y, z) has to move to be out of everything. Adds to `out`, returns true if it had to.
   * `kinds` skips boxes of the kinds named in it (a hand may hold a pipe; a head may not be inside a beam).
   */
  pushOut(x, y, z, r, out, skip = '') {
    const C = this.CFG.CELL, cx = Math.round(x / C), cy = Math.round(z / C), RE = this.reach, x0 = out.x, y0 = out.y, z0 = out.z;
    if (this.type(cx, cy) !== T.WALL) {
      const lx = x - cx * C, lz = z - cy * C, lim = RE - r, ax = Math.abs(lx) - lim, az = Math.abs(lz) - lim, sx = Math.sign(lx) || 1, sz = Math.sign(lz) || 1;
      const wx = ax > 0 && this.isWall(cx + sx, cy), wz = az > 0 && this.isWall(cx, cy + sz);
      if (wx) out.x -= sx * ax; if (wz) out.z -= sz * az;
      if (!wx && !wz && ax > 0 && az > 0 && this.isWall(cx + sx, cy + sz)) { if (ax < az) out.x -= sx * ax; else out.z -= sz * az; }
    } else { // buried: out by the nearest open side
      let best = 9, bx = 0, bz = 0; for (const [dx, dz] of DIRS) if (this.open(cx + dx, cy + dz)) { const d = dx ? C * .5 + this.inset + r - dx * (x - cx * C) : C * .5 + this.inset + r - dz * (z - cy * C); if (d < best) { best = d; bx = dx; bz = dz; } }
      if (best < 9) { out.x += bx * best; out.z += bz * best; }
    }
    const H = this.type(cx, cy) === T.WALL ? 9 : this.CFG.CEILINGS[this.zone[cx * this.n + cy]]; if (y + r > H) out.y -= y + r - H; else if (y - r < 0) out.y += r - y;
    const id = cx * this.n + cy; for (const l of [this.over.get(id), this.over.get(id + 1), this.over.get(id - 1), this.over.get(id + this.n), this.over.get(id - this.n)]) if (l) for (const b of l) {
      if (skip.includes(b.kind) || x + r < b.x0 || x - r > b.x1 || z + r < b.z0 || z - r > b.z1 || y + r < b.y0 || y - r > b.y1) continue;
      const px = x < (b.x0 + b.x1) / 2 ? b.x0 - r - x : b.x1 + r - x, pz = z < (b.z0 + b.z1) / 2 ? b.z0 - r - z : b.z1 + r - z, py = b.y0 - r - y, m = Math.min(Math.abs(px), Math.abs(py), Math.abs(pz));
      if (m === Math.abs(px)) out.x += px; else if (m === Math.abs(pz)) out.z += pz; else out.y += py;
    }
    return out.x !== x0 || out.y !== y0 || out.z !== z0;
  }
  /** Can something `r` metres round hang here, and for the next `ahead` metres that way? Beams, signs and tall rooms all say no. */
  canHang(x, z, dx = 0, dz = 0, ahead = 0, r = .95) {
    for (let d = 0; ; d += .5) {
      const t = Math.min(d, ahead), px = x + dx * t, pz = z + dz * t; if (this.ceilAt(px, pz) > 5) return false;
      const C = this.CFG.CELL, cx = Math.round(px / C), cy = Math.round(pz / C), id = cx * this.n + cy, lx = px - cx * C, lz = pz - cy * C;
      if (Math.abs(lx) > C / 2 - r && this.open(cx + Math.sign(lx), cy) && this.ceilAt(px + Math.sign(lx) * r, pz) > 5) return false;
      if (Math.abs(lz) > C / 2 - r && this.open(cx, cy + Math.sign(lz)) && this.ceilAt(px, pz + Math.sign(lz) * r) > 5) return false;
      for (const k of [id, id + 1, id - 1, id + this.n, id - this.n]) { const l = this.over.get(k); if (l) for (const b of l) if (b.kind !== 'pipe' && b.y1 > 2.6 && px + r > b.x0 && px - r < b.x1 && pz + r > b.z0 && pz - r < b.z1) return false; }
      if (t >= ahead) return true;
    }
  }

  los(ax, az, bx, bz) {
    const dx = bx - ax, dz = bz - az, s = Math.ceil(Math.hypot(dx, dz) * 2.4);
    for (let i = 1; i < s; i++) { const t = i / s; if (this.blocked(ax + dx * t, az + dz * t, true)) return false; }
    return true;
  }

  /* ───────────────────────────── build ───────────────────────────── */
  build() {
    const S = buildFerryMaterials(), C = this.CFG.CELL, n = this.n, RE = this.reach, HZ = this.CFG.CEILINGS, LZ = this.CFG.LAMPS;
    const CH = 8, chunks = new Map();
    const geo = (cx, cy, key) => { const k = ((cx / CH) | 0) + '_' + ((cy / CH) | 0) + '|' + key; let g = chunks.get(k); if (!g) chunks.set(k, g = new Geo()); return g; };
    const lamps = [], embers = []; this.slits = []; this.planLight();

    for (let x = 0; x < n; x++) for (let y = 0; y < n; y++) {
      const id = x * n + y, t = this.flatGrid[id];
      if (t === T.WALL) continue;
      const X = this.w(x), Z = this.w(y), z = this.zone[id], H = HZ[z], LY = LZ[z], G = key => geo(x, y, key);
      const h = C / 2, uv = [(X - h) / 2, -(Z + h) / 2, (X + h) / 2, -(Z - h) / 2];
      G('floor' + z).quad([X - h, 0, Z + h], [X + h, 0, Z + h], [X + h, 0, Z - h], [X - h, 0, Z - h], [0, 1, 0], uv);
      G('ceil').quad([X - h, H, Z - h], [X + h, H, Z - h], [X + h, H, Z + h], [X - h, H, Z + h], [0, -1, 0], uv);

      for (const [dx, dz] of DIRS) {
        if (this.isWall(x + dx, y + dz)) this.wallPanel(G, x, y, dx, dz, z);
        else if (HZ[this.zone[(x + dx) * n + y + dz]] < H) this.lintel(G, x, y, dx, dz, z, HZ[this.zone[(x + dx) * n + y + dz]]);
      }

      // Lamps
      const lampHere = z === ZONE.HOLD ? this.prop[id] === PROP.CHAIR : z === 0 ? (x + y) % 2 === 0 : (x + y) % 2 === 0 && x % 2 === 0;
      if (lampHere && (z === ZONE.HOLD || Math.random() < (z ? .92 : .8))) {
        G('solid').box(X, LY - .03, Z, 2.04, .08, .58, COL.steel);
        if (H - LY > .2) for (const q of [-.8, .8]) G('solid').box(X + q, (H + LY) / 2, Z, .025, H - LY, .025, COL.dark);
        lamps.push(X, LY - .073, Z);
        const fate = this.lampFate(x, y, X, Z, z);
        this.fixtures.push({ pos: new THREE.Vector3(X, LY - .22, Z), stress: 0, fate, dead: fate < 0, dying: 0, flick: 1, phase: Math.random() * 10, idx: this.fixtures.length, cell: id, lvl: 0, base: z === ZONE.HOLD ? 3.4 : z === ZONE.CARS ? 1.75 : z === 0 ? .92 : 1.6 });
      }
      if (z === 0 && (x * 5 + y * 3) % 6 === 0) for (const [dx, dz] of DIRS) if (this.isWall(x + dx, y + dz)) { embers.push(X + dx * (RE - .03) + dz * 1.0, .3, Z + dz * (RE - .03) + dx * 1.0, id); break; }

      if (t === T.PILLAR) this.furnish(G, X, Z, this.prop[id], this.turn[id], H);
      if (z === ZONE.CARS) {
        G('solid').box(X, H - .34, Z + 2.2, C, .68, .1, COL.steel); G('solid').box(X, H - .7, Z + 2.2, C, .05, .42, COL.steel);   // deckhead girders
        G('solid').tube(X + 1.3, H - .95, Z, .09, C, 'z', COL.red, 8, .09, false);
        G('solid').tube(X + 1.62, H - .9, Z, .05, C, 'z', COL.steel, 6, .05, false);
      } else if (z === 0) this.corridorDressing(G, x, y, X, Z);
    }

    const shadowless = new Set(['plate', 'sign', 'poster', 'ceil']);
    const matFor = key => key.startsWith('floor') ? S.floor[+key[5]] : key.startsWith('wall') ? S.wall[+key[4]] : S[key];
    for (const [k, g] of chunks) {
      const key = k.split('|')[1], built = g.build(key === 'plate' ? 'aPlate' : key === 'sign' ? 'aSign' : null);
      if (!built) continue;
      const m = new THREE.Mesh(built, key === 'glass' ? (this.glassMat ||= portholeMaterial()) : matFor(key));
      m.receiveShadow = key !== 'glass'; m.castShadow = !shadowless.has(key) && key !== 'glass' && !key.startsWith('floor');
      m.matrixAutoUpdate = false; this.root.add(m); this.owned.push(built);
    }

    // Lamp diffusers: one instance per fixture so each can flicker or die on its own
    const lg = new THREE.PlaneGeometry(1.9, .4); lg.rotateX(Math.PI / 2);
    this.tubes = new THREE.InstancedMesh(lg, S.lamp, Math.max(1, lamps.length / 3));
    this.tubes.count = lamps.length / 3; this.tubes.frustumCulled = false; this.owned.push(lg, this.tubes);
    const M = new THREE.Matrix4(); this.tubeColor = new THREE.Color();
    for (let i = 0; i < lamps.length / 3; i++) { this.tubes.setMatrixAt(i, M.makeTranslation(lamps[i * 3], lamps[i * 3 + 1], lamps[i * 3 + 2])); this.tubes.setColorAt(i, this.tubeColor.setRGB(1, 1, 1)); }
    if (!this.tubes.instanceColor) this.tubes.setColorAt(0, this.tubeColor);
    this.root.add(this.tubes);

    // Low-level emergency lights
    this.embers = embers;
    const eg = new THREE.BoxGeometry(.13, .07, .13); this.emberMat = new THREE.MeshBasicMaterial({ color: 0x200202 });
    const em = new THREE.InstancedMesh(eg, this.emberMat, Math.max(1, embers.length / 4)); em.count = embers.length / 4; em.frustumCulled = false;
    for (let i = 0; i < embers.length / 4; i++) em.setMatrixAt(i, M.makeTranslation(embers[i * 4], embers[i * 4 + 1], embers[i * 4 + 2]));
    this.root.add(em); this.owned.push(eg, this.emberMat, em);

    this.buildFigures(); this.buildSlits();

    const span = n * C, wg = new THREE.PlaneGeometry(span, span); wg.rotateX(-Math.PI / 2);
    this.waterMat = waterMaterial();
    this.water = new THREE.Mesh(wg, this.waterMat); this.water.position.set(span / 2 - C / 2, .03, span / 2 - C / 2);
    this.water.renderOrder = 3; this.water.visible = false; this.root.add(this.water); this.owned.push(wg, this.waterMat);
    if (this.glassMat) this.owned.push(this.glassMat);
  }

  /* ── Where the light is. Pools a long way apart, whole stretches with nothing, and fewer of them every time you look ── */
  planLight() {
    const n = this.n, K = 7, m = Math.ceil(n / K) + 2, v = Array.from({ length: m * m }, () => Math.random());
    this.gloom = (x, y) => { const fx = x / K, fy = y / K, i = fx | 0, j = fy | 0, s = t => t * t * (3 - 2 * t), a = s(fx - i), b = s(fy - j), q = (p, r) => v[p * m + r]; return (q(i, j) * (1 - a) + q(i + 1, j) * a) * (1 - b) + (q(i, j + 1) * (1 - a) + q(i + 1, j + 1) * a) * b; };
    this.pools = []; for (const [rx, ry, rw, rh, z] of this.largeRooms) if (z !== ZONE.HOLD) for (let k = Math.max(1, Math.round(rw * rh / 42)); k > 0; k--) this.pools.push([this.w(rx + Math.random() * rw), this.w(ry + Math.random() * rh)]);
  }
  /** -1: it was out before you boarded. Otherwise how far gone the ship is when it goes; above 1, never. */
  lampFate(x, y, X, Z, z) {
    const r = Math.random(), late = .2 + Math.random() * 1.25; if (z === ZONE.HOLD) return 2;
    if (z) { const d = Math.min(...this.pools.map(p => Math.hypot(p[0] - X, p[1] - Z))); return d < 8 ? late + .25 : r < .1 ? late : -1; }
    if (Math.hypot(x - this.spawn.x, y - this.spawn.y) < 4) return .3 + late;                    // they left the lights on for you
    return r < (this.gloom(x, y) > .5 ? .1 : .68) ? late : -1;
  }
  /** Lamps whose time had already passed when you came down to this deck. */
  settle(stage) { for (const f of this.fixtures) if (!f.dead && f.fate < stage) { f.dead = true; f.flick = 0; this.setTube(f, 0); } }

  /** Somebody has a light on in there. Not once they hear you. */
  buildSlits() {
    const L = this.slits, N = Math.max(1, L.length), M = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), s = new THREE.Vector3(1, 1, 1), p = new THREE.Vector3();
    const c = document.createElement('canvas'); c.width = 32; c.height = 32; const g = c.getContext('2d'), im = g.createImageData(32, 32);
    for (let i = 0; i < 1024; i++) { const u = (i % 32) / 31 * 2 - 1, v = (i >> 5) / 31, k = Math.pow(1 - v, 2.2) * Math.max(0, 1 - Math.pow(Math.abs(u) / (.62 + v * .38), 4)); im.data.set([255 * k, 255 * k, 255 * k, 255], i * 4); } g.putImageData(im, 0, 0);
    const tex = new THREE.CanvasTexture(c), bar = new THREE.PlaneGeometry(1.08, .035), spill = new THREE.PlaneGeometry(1.5, 1.1); spill.rotateX(-Math.PI / 2); spill.translate(0, 0, .55);
    const mb = new THREE.MeshBasicMaterial({ color: 0xffffff }), ms = new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });
    this.slitBar = new THREE.InstancedMesh(bar, mb, N); this.slitSpill = new THREE.InstancedMesh(spill, ms, N); this._c = new THREE.Color(0);
    for (const m of [this.slitBar, this.slitSpill]) { m.count = L.length; m.frustumCulled = false; m.setColorAt(0, this._c); this.root.add(m); this.owned.push(m); } this.slitSpill.renderOrder = 2;
    L.forEach((d, i) => { q.setFromEuler(e.set(0, Math.atan2(d.nx, d.nz), 0)); this.slitBar.setMatrixAt(i, M.compose(p.set(d.x, d.y + .03, d.z), q, s)); this.slitSpill.setMatrixAt(i, M.compose(p.set(d.x, d.y + .012, d.z), q, s)); });
    this.owned.push(tex, bar, spill, mb, ms);
  }
  /** Each player's own business, like the passengers' heads: it goes out for whoever walked up to it. */
  watchDoors(cam, t, fog) {
    this.slits.forEach((d, i) => {
      const r = Math.hypot(d.x - cam.x, d.z - cam.z); if (!d.off && r < (d.y > 1 ? 15 : 7)) d.off = t + 45; else if (d.off && t > d.off && r > 26) d.off = 0;
      const k = d.off ? 0 : 1, f = Math.exp(-((fog * r) ** 2)); this.slitBar.setColorAt(i, this._c.setRGB(.004 + 2.1 * k, .004 + 1.25 * k, .003 + .5 * k)); this.slitSpill.setColorAt(i, this._c.setRGB(.34, .19, .07).multiplyScalar(d.y > 1 ? 0 : k * f));
    });
    if (this.slits.length) this.slitBar.instanceColor.needsUpdate = this.slitSpill.instanceColor.needsUpdate = true;
  }

  /** The band of wall left over where a low corridor opens into a tall room. */
  lintel(G, x, y, dx, dz, z, h0) {
    const C = this.CFG.CELL, H = this.CFG.CEILINGS[z], RE = this.reach, tx = -dz, tz = dx, X = this.w(x), Z = this.w(y);
    const e = s => this.isWall(x + tx * s, y + tz * s) || this.isWall(x + tx * s + dx, y + tz * s + dz) ? RE : C / 2, lo = -e(-1), hi = e(1);
    const at = (t, yy, d = RE) => [X + dx * d + tx * t, yy, Z + dz * d + tz * t], N = [-dx, 0, -dz];
    this.tiles(G('wall' + z), at, lo, hi, h0, H, N, t => ((X + dx * RE) * Math.abs(tx) + (Z + dz * RE) * Math.abs(tz) + (tx + tz) * t) / 2);
    G('solid').quad(at(lo, h0, C / 2), at(hi, h0, C / 2), at(hi, h0, RE), at(lo, h0, RE), [0, -1, 0], undefined, COL.steel);
    G('solid').quad(at(lo, h0, RE - .03), at(hi, h0, RE - .03), at(hi, h0 + .14, RE - .03), at(lo, h0 + .14, RE - .03), N, undefined, COL.dark);
  }
  /** Panelling above head height, in courses, so a tall wall reads as tall instead of stretched. */
  tiles(g, at, lo, hi, y0, H, N, wu) {
    for (let yy = y0; yy < H - .01; yy += 1.8) { const y1 = Math.min(H, yy + 1.8); g.quad(at(lo, yy), at(hi, yy), at(hi, y1), at(lo, y1), N, [wu(lo), .42, wu(hi), .42 + .58 * (y1 - yy) / 1.8]); }
  }
  wallPanel(G, x, y, dx, dz, z) {
    const C = this.CFG.CELL, H = this.CFG.CEILINGS[z], IN = this.inset, RE = this.reach, X = this.w(x), Z = this.w(y);
    const tx = -dz, tz = dx;                                             // tangent
    const end = s => this.isWall(x + tx * s, y + tz * s) ? RE : this.isWall(x + tx * s + dx, y + tz * s + dz) ? C / 2 : C / 2 + IN;
    const lo = -end(-1), hi = end(1), px = X + dx * RE, pz = Z + dz * RE, N = [-dx, 0, -dz];
    const at = (t, yy, off = 0) => [px + tx * t - dx * off, yy, pz + tz * t - dz * off];
    const wu = t => (px * Math.abs(tx) + pz * Math.abs(tz) + (tx + tz) * t) / 2;
    G('wall' + z).quad(at(lo, 0), at(hi, 0), at(hi, 3.1), at(lo, 3.1), N, [wu(lo), 0, wu(hi), 1]);
    this.tiles(G('wall' + z), at, lo, hi, 3.1, H, N, wu);
    const strip = (y0, y1, off, col, a = lo, b = hi, key = 'solid') => {
      G(key).quad(at(a, y0, off), at(b, y0, off), at(b, y1, off), at(a, y1, off), N, undefined, col);
      G(key).quad(at(a, y1, off), at(b, y1, off), at(b, y1, 0), at(a, y1, 0), [0, 1, 0], undefined, col);
      G(key).quad(at(a, y0, 0), at(b, y0, 0), at(b, y0, off), at(a, y0, off), [0, -1, 0], undefined, col);
      G(key).quad(at(a, y0, 0), at(a, y0, off), at(a, y1, off), at(a, y1, 0), [-tx, 0, -tz], undefined, col);
      G(key).quad(at(b, y0, off), at(b, y0, 0), at(b, y1, 0), at(b, y1, off), [tx, 0, tz], undefined, col);
    };
    const car = z === ZONE.CARS;
    strip(0, .14, .03, COL.dark); strip(H - .12, H, .07, car ? COL.steel : COL.cream); strip(3.08, 3.14, .03, car ? COL.steel : z ? COL.wood : COL.chrome);
    for (let yy = 4.9; yy < H - .4; yy += 1.8) strip(yy - .03, yy + .03, .03, car ? COL.steel : COL.dark);

    const mark = kind => this.decor.set(`${x},${y},${dx},${dz}`, kind);
    const K = car ? 1 : 1.22;                                             // fittings made for somebody larger
    const face = (key, t, yy, w, h, off, uv, col, e) => { t *= K; yy *= K; w *= K; h *= K; G(key).quad(at(t - w / 2, yy - h / 2, off), at(t + w / 2, yy - h / 2, off), at(t + w / 2, yy + h / 2, off), at(t - w / 2, yy + h / 2, off), N, uv, col, e); };
    const boxOn = (key, t, yy, w, h, d, col) => { t *= K; yy *= K; w *= K; h *= K; const c = at(t, yy, d / 2); G(key).box(c[0], c[1], c[2], tx ? w : d, h, tx ? d : w, col); };
    const rail = (a, b) => { if (b - a < .3) return; strip(1.12, 1.19, .1, COL.wood, a, b, 'gloss'); strip(1.14, 1.17, .05, COL.chrome, a, b, 'gloss'); };

    const r = Math.random();
    if (z === 0) {
      let gap = 0;
      if (r < .30) {                                                    // cabin door
        mark('door'); gap = .62;
        const open = Math.random() < .07;
        boxOn('solid', 0, 2.1, 1.12, .1, .06, COL.steel); boxOn('solid', -.52, 1.04, .09, 2.08, .06, COL.steel); boxOn('solid', .52, 1.04, .09, 2.08, .06, COL.steel);
        if (open) {
          face('solid', 0, 1.03, .95, 2.05, .012, undefined, COL.black);
          face('door', 1.03, 1.03, .95, 2.05, .09); boxOn('solid', 1.03, 1.03, .95, 2.05, .085, COL.dark); gap = 1.6;
          this.holes.push({ x: X + dx * (RE - .55), z: Z + dz * (RE - .55), cell: x * this.n + y, dx, dz });
        } else { face('door', 0, 1.03, .95, 2.05, .02); if (Math.random() < .16) { const c = at(0, 0, .035); this.slits.push({ x: c[0], y: 0, z: c[2], nx: -dx, nz: -dz, off: 0 }); } }
        face('plate', .72, 1.55, .26, .13, .014, undefined, WHITE, Math.random() * (PLATES - 1) | 0);
        if (Math.random() < .12) { G('solid').box(px - dx * .3 + tx * .1, .045, pz - dz * .3 + tz * .1, .1, .08, .26, COL.dark, Math.random() * .5); G('solid').box(px - dx * .3 - tx * .1, .045, pz - dz * .3 - tz * .1, .1, .08, .26, COL.dark, Math.random() * -.4); }
      } else if (r < .41) {                                             // portholes
        mark('porthole');
        for (const t of [-.62, .62]) {
          face('glass', t, 1.52, .56, .56, .012);
          const T = t * K, Y = 1.52 * K, c = at(T, Y, .02), sides = 20;
          for (let k = 0; k < sides; k++) {
            const a = k / sides * 6.2832, b = (k + 1) / sides * 6.2832, P = (ang, rr, o) => at(T + Math.cos(ang) * rr * K, Y + Math.sin(ang) * rr * K, o);
            G('gloss').quad(P(a, .275, .05), P(a, .35, .05), P(b, .35, .05), P(b, .275, .05), N, undefined, COL.chrome);
            const no = [tx * Math.cos(a), Math.sin(a), tz * Math.cos(a)];
            G('gloss').quad(P(a, .35, .05), P(a, .36, .0), P(b, .36, .0), P(b, .35, .05), no, undefined, COL.chrome);
            G('gloss').quad(P(a, .275, .01), P(a, .275, .05), P(b, .275, .05), P(b, .275, .01), no.map(q => -q), undefined, COL.steel);
          }
          this.portholes.push({ x: c[0], y: Y, z: c[2], nx: -dx, nz: -dz });
        }
      } else if (r < .46) {                                             // fire point
        mark('fire'); boxOn('solid', 0, 1.25, .5, .75, .16, COL.red); face('solid', 0, 1.25, .36, .56, .165, undefined, COL.dark); boxOn('gloss', .17, 1.25, .03, .14, .2, COL.chrome);
        boxOn('solid', .55, .62, .16, .5, .16, COL.red); boxOn('solid', .55, .9, .07, .08, .1, COL.dark);
      } else if (r < .52) {                                             // poster
        mark('poster'); const p = irnd(0, 3); boxOn('gloss', 0, 1.5, .5, .92, .025, COL.dark); face('poster', 0, 1.5, .44, .86, .03, [p / 4, 0, (p + 1) / 4, 1]);
      } else if (r < .57) {                                             // life-jacket bench
        mark('bench'); gap = .8; boxOn('solid', 0, .24, 1.4, .46, .3, COL.cream); boxOn('solid', 0, .49, 1.44, .06, .33, COL.orange);
        if (Math.random() < .5) G('solid').box(px - dx * .2, .72, pz - dz * .2, .42, .16, .3, COL.orange, rnd(-.5, .5), .8, .8);
      } else if (r < .62) {                                             // low vent, big enough for something soft
        mark('vent'); boxOn('solid', 0, .34, .7, .42, .03, COL.steel); face('solid', 0, .34, .6, .32, .034, undefined, COL.black);
        for (let k = 0; k < 5; k++) boxOn('solid', 0, .22 + k * .06, .6, .018, .045, COL.steel);
        this.vents.push({ x: X + dx * (RE - .5), z: Z + dz * (RE - .5), cell: x * this.n + y, dx, dz });
      }
      gap *= K;
      if (gap) { rail(lo + .05, -gap); if (gap < 1.6) rail(gap + .1, hi - .05); } else rail(lo + .05, hi - .05);
      if (r > .96) {                                                    // someone's luggage
        const t = rnd(-1, 1), c = at(t, 0, .12); G('solid').box(c[0], .27, c[2], tx ? .4 : .18, .52, tx ? .18 : .4, PAINT[irnd(0, 7)]); boxOn('solid', t, .57, .14, .08, .14, COL.dark);
      }
    } else if (z === ZONE.HOLD) this.doorsUp(face, at, [-1.25, 1.25], [.02, 4.1, 7.5, 10.9], .84, dx, dz);
    else if (z === ZONE.CARS) {
      if (r < .4) { strip(.6, .8, .1, COL.yellow); mark('fender'); }
      else if (r < .55) { mark('pipes'); for (const t of [-.6, -.3, .2]) { const c = at(t, H / 2, .13); G('solid').tube(c[0], c[1], c[2], t > 0 ? .11 : .07, H, 'y', t > 0 ? COL.red : COL.steel, 10, t > 0 ? .11 : .07, false); } }
    } else {
      if (H > 6.5) this.doorsUp(face, at, [rnd(-1.2, 1.2)], [4], .16, dx, dz);
      if (r < .3) { mark('poster'); const p = irnd(0, 3); boxOn('gloss', 0, 1.9, .82, 1.5, .03, COL.wood); face('poster', 0, 1.9, .74, 1.42, .036, [p / 4, 0, (p + 1) / 4, 1]); }
      else if (r < .56 && hi - lo > 3.4) {                              // panorama lights: taller than you are
        mark('porthole'); const c = at(0, 2.35, .02), sides = 36, P = (a, rr, o) => at(Math.cos(a) * rr, 2.35 + Math.sin(a) * rr, o);
        G('glass').quad(at(-1.1, 1.25, .012), at(1.1, 1.25, .012), at(1.1, 3.45, .012), at(-1.1, 3.45, .012), N);
        for (let k = 0; k < sides; k++) {
          const a = k / sides * 6.2832, b = (k + 1) / sides * 6.2832, no = [tx * Math.cos(a), Math.sin(a), tz * Math.cos(a)];
          G('gloss').quad(P(a, 1.08, .09), P(a, 1.26, .09), P(b, 1.26, .09), P(b, 1.08, .09), N, undefined, COL.chrome);
          G('gloss').quad(P(a, 1.26, .09), P(a, 1.28, 0), P(b, 1.28, 0), P(b, 1.26, .09), no, undefined, COL.chrome);
          G('gloss').quad(P(a, 1.08, .01), P(a, 1.08, .09), P(b, 1.08, .09), P(b, 1.08, .01), no.map(q => -q), undefined, COL.steel);
          if (k % 3 === 0) { const q = P(a, 1.17, .1); G('gloss').box(q[0], q[1], q[2], .05, .05, .05, COL.steel); }
        }
        this.portholes.push({ x: c[0], y: 2.35, z: c[2], nx: -dx, nz: -dz });
      }
    }
  }

  /** Cabin doors, with numbers, in rows, all the way up. There has never been a landing. */
  doorsUp(face, at, cols, rows, odds, dx, dz) {
    for (const t of cols) for (const y of rows) {
      if (Math.random() > odds) continue; const c = at(t, y, .075), lit = y > 1 && Math.random() < .07;
      face('solid', t / 1.22, y / 1.22 + 1.05, 1.1, 2.16, .05, undefined, COL.dark); face('door', t / 1.22, y / 1.22 + 1.03, .95, 2.05, .065); face('plate', t / 1.22 + .68, y / 1.22 + 1.55, .22, .11, .06, undefined, WHITE, Math.random() * (PLATES - 1) | 0);
      if (lit) this.slits.push({ x: c[0], y, z: c[2], nx: -dx, nz: -dz, off: 0 });
    }
  }

  corridorDressing(G, x, y, X, Z) {
    const C = this.CFG.CELL, H = this.CFG.WALL_H, RE = this.reach;
    const ns = this.isWall(x + 1, y) && this.isWall(x - 1, y), ew = this.isWall(x, y + 1) && this.isWall(x, y - 1);
    if (ns || ew) {                                                     // services overhead: far out of reach
      const pipes = (o, w) => this.addSolid(x, y, 'pipe', ns ? X + o : X, H - .3, ns ? Z : Z + o, ns ? w : C, .3, ns ? C : w); pipes(RE - .29, .4); pipes(-(RE - .27), .3);
      const run = (o, yy, r, col) => G('solid').tube(ns ? X + o : X, yy, ns ? Z : Z + o, r, C, ns ? 'z' : 'x', col, 7, r, false);
      run(RE - .2, H - .34, .1, COL.steel); run(RE - .42, H - .28, .055, COL.red); run(-(RE - .16), H - .3, .045, COL.dark); run(-(RE - .27), H - .3, .045, COL.dark); run(-(RE - .38), H - .28, .03, COL.cream);
      for (const s of [-1, 1]) G('solid').box(ns ? X + s * (RE - .28) : X, H - .21, ns ? Z : Z + s * (RE - .28), ns ? .56 : .05, .05, ns ? .05 : .56, COL.steel);
    }
    if ((ns || ew) && Math.random() < .13) {                            // watertight bulkhead frame
      const col = Math.random() < .5 ? COL.teal : COL.steel, a = ns ? [1, 0] : [0, 1];
      for (const s of [-1, 1]) {
        G('solid').box(X + a[0] * s * (RE - .1), H / 2, Z + a[1] * s * (RE - .1), ns ? .26 : .34, H, ns ? .34 : .26, col);
        this.addSolid(x, y, 'jamb', X + a[0] * s * (RE - .1), H / 2, Z + a[1] * s * (RE - .1), ns ? .26 : .34, H, ns ? .34 : .26); this.addSolid(x, y, 'jamb', X + a[0] * s * (RE - .42), H - 1.12, Z + a[1] * s * (RE - .42), ns ? .5 : .34, .3, ns ? .34 : .5);
        G('solid').box(X + a[0] * s * (RE - .42), H - 1.12, Z + a[1] * s * (RE - .42), ns ? .5 : .34, .3, ns ? .34 : .5, col);
      }
      G('solid').box(X, H - .5, Z, ns ? RE * 2 : .34, 1, ns ? .34 : RE * 2, col); this.addSolid(x, y, 'beam', X, H - .5, Z, ns ? RE * 2 : .34, 1, ns ? .34 : RE * 2);
      G('solid').box(X, .02, Z, ns ? RE * 2 : .3, .05, ns ? .3 : RE * 2, COL.yellow);
    }
    else if ((ns || ew) && (x + y) % 2 !== 0 && Math.random() < .12) {   // a panel down, and what was above it: nothing
      const a = rnd(-.35, .35), W = 1.5, q = rnd(-.4, .4), Y = H - .012;
      G('solid').quad([X - W / 2, Y, Z - W / 2 + a], [X + W / 2, Y, Z - W / 2 + a], [X + W / 2, Y, Z + W / 2 + a], [X - W / 2, Y, Z + W / 2 + a], [0, -1, 0], undefined, COL.black);
      for (const s of [-1, 1]) { G('solid').box(X + s * W / 2, H - .03, Z + a, .05, .05, W, COL.steel); G('solid').box(X, H - .03, Z + a + s * W / 2, W, .05, .05, COL.steel); }
      G('solid').box(X + q * .3, H - .5, Z + a - W / 2 + .12, W * .94, W * .62, .035, COL.cream, 0, 1, 1, rnd(.12, .3));
      for (let i = irnd(2, 4); i > 0; i--) { const L = rnd(.5, 1.25); G('solid').tube(X + rnd(-.55, .55), H - L / 2, Z + a + rnd(-.3, .55), .014, L, 'y', i & 1 ? COL.black : COL.red, 5, .014); }
      this.addSolid(x, y, 'sign', X, H - .65, Z + a, W, 1.3, W);
    }
    let k = 0; for (const [dx, dy] of DIRS) if (this.open(x + dx, y + dy)) k++;
    if (k >= 3 && Math.random() < .7 && (x + y) % 2 !== 0) {           // hanging sign
      const along = this.open(x, y + 1) && this.open(x, y - 1), s = irnd(0, 7), W = 2.4, h = .3, yy = H - 1.15;
      G('solid').box(X, yy, Z, along ? W + .04 : .05, h + .04, along ? .05 : W + .04, COL.dark); this.addSolid(x, y, 'sign', X, H - .65, Z, along ? W + .04 : .06, 1.34, along ? .06 : W + .04);
      for (const q of [-.9, .9]) G('solid').box(X + (along ? q : 0), H - .5, Z + (along ? 0 : q), .025, 1, .025, COL.steel);
      const e = .028, w = W / 2, y0 = yy - h / 2, y1 = yy + h / 2;
      if (along) {
        G('sign').quad([X - w, y0, Z + e], [X + w, y0, Z + e], [X + w, y1, Z + e], [X - w, y1, Z + e], [0, 0, 1], undefined, WHITE, s);
        G('sign').quad([X + w, y0, Z - e], [X - w, y0, Z - e], [X - w, y1, Z - e], [X + w, y1, Z - e], [0, 0, -1], undefined, WHITE, s);
      } else {
        G('sign').quad([X + e, y0, Z + w], [X + e, y0, Z - w], [X + e, y1, Z - w], [X + e, y1, Z + w], [1, 0, 0], undefined, WHITE, s);
        G('sign').quad([X - e, y0, Z - w], [X - e, y0, Z + w], [X - e, y1, Z + w], [X - e, y1, Z - w], [-1, 0, 0], undefined, WHITE, s);
      }
    }
    if (Math.random() < .05) for (let i = 0; i < 4; i++) G('solid').box(X + rnd(-1, 1), .006, Z + rnd(-1, 1), .2, .004, .28, COL.paper, rnd(0, 6));
  }

  furnish(G, X, Z, p, turn, H) {
    const S = G('solid'), L = G('gloss');
    const yaw = turn ? Math.PI / 2 : 0, ca = Math.cos(yaw), sa = Math.sin(yaw);
    const B = (g, x, y, z, w, h, d, c, r = 0, a = 1, b = 1, t = 0) => g.box(X + x * ca + z * sa, y, Z - x * sa + z * ca, w, h, d, c, yaw + r, a, b, t);
    if (p === PROP.COLUMN) { S.tube(X, H / 2, Z, .36, H, 'y', COL.cream, 18, .36, false); S.tube(X, .45, Z, .4, .9, 'y', COL.yellow, 18); S.tube(X, H - .25, Z, .4, .5, 'y', COL.steel, 18, .75); }
    else if (p === PROP.SOFA) {
      for (const o of [-1.16, 1.16]) {
        for (const s of [-1, 1]) { B(S, o, .24, s * .66, 2.1, .32, .56, COL.sofa); B(S, o, .56, s * .88, 2.1, .62, .18, COL.sofa, 0, 1, .8); for (const q of [-.52, .52]) B(S, o + q, .45, s * .6, .98, .12, .5, COL.sofa, 0, .94, .9); for (const q of [-1.06, 1.06]) B(S, o + q, .38, s * .68, .14, .6, .6, COL.sofa); }
        B(L, o, .5, 0, 1, .04, .46, COL.wood); B(L, o, .25, 0, .08, .48, .08, COL.chrome);
        if (Math.random() < .6) B(L, o + rnd(-.3, .3), .57, rnd(-.1, .1), .06, .1, .06, COL.paper);
      }
    } else if (p === PROP.TABLE) {
      const X0 = X, Z0 = Z;
      for (const [ox, oz] of [[-1.06, -1.06], [1.06, -1.06], [-1.06, 1.06], [1.06, 1.06]]) {
        if (Math.random() < .14) continue;                              // somebody moved one
        X = X0 + ox; Z = Z0 + oz;
        L.tube(X, .73, Z, .46, .04, 'y', COL.cream, 18); L.tube(X, .36, Z, .035, .72, 'y', COL.chrome, 8, .035, false); L.tube(X, .02, Z, .26, .04, 'y', COL.chrome, 14);
        for (let k = 0; k < 4; k++) {
          const a = k * Math.PI / 2 + rnd(-.25, .25), d = rnd(.66, .78), cx = X + Math.sin(a) * d, cz = Z + Math.cos(a) * d;
          if (Math.random() < .16) { S.box(cx, .2, cz, .4, .4, .05, COL.teal, a + .6); S.box(cx + .12, .06, cz, .38, .05, .4, COL.teal, a); continue; }
          S.box(cx, .45, cz, .4, .05, .4, COL.teal, a); S.box(cx + Math.sin(a) * .19, .7, cz + Math.cos(a) * .19, .38, .42, .035, COL.teal, a, .92, 1);
          for (const [q, w] of [[-.16, -.16], [.16, -.16], [-.16, .16], [.16, .16]]) L.box(cx + q, .22, cz + w, .022, .44, .022, COL.chrome);
        }
        if (Math.random() < .7) { L.box(X + rnd(-.2, .2), .757, Z + rnd(-.2, .2), .34, .014, .24, COL.wood, rnd(0, 6)); L.tube(X + rnd(-.2, .2), .8, Z + rnd(-.2, .2), .036, .09, 'y', COL.paper, 8, .042); }
      }
    } else if (p === PROP.MACHINE) {
      B(S, 0, .92, 0, .84, 1.84, .74, turn ? COL.red : COL.teal); B(L, -.1, 1.12, .375, .52, 1.12, .02, COL.glass); B(S, .28, 1.2, .38, .16, .5, .03, COL.dark); B(S, -.05, .3, .38, .5, .18, .03, COL.black);
    } else if (p === PROP.CAR) {
      const X0 = X;
      for (const ox of [-1.18, 1.18]) {                                 // parked two abreast
        if (Math.random() < .1) continue;
        X = X0 + ox;
        const c = PAINT[irnd(0, 7)], d = turn ? -1 : 1, Bz = (g, x, y, z, w, h, l, col, a = 1, b = 1) => g.box(X + x, y, Z + z * d, w, h, l, col, 0, a, b);
        const van = Math.random() < .2;
        Bz(L, 0, .5, 0, 1.72, .42, 3.86, c); Bz(L, 0, .77, 0, 1.68, .14, 3.76, c, .95, .97);
        if (van) { Bz(L, 0, 1.3, -.3, 1.62, .95, 3.1, c, .92, .95); Bz(L, 0, 1.38, .02, 1.655, .48, 2.3, COL.glass, .95, .9); Bz(L, 0, 1.36, 1.2, 1.4, .6, .2, COL.glass, .94, .2); }
        else { Bz(L, 0, 1.08, -.25, 1.5, .5, 2.15, COL.glass, .82, .68); Bz(L, 0, 1.345, -.25, 1.2, .04, 1.44, c, .97, .97); for (const s of [-1, 1]) Bz(L, s * .675, 1.09, -.25, .07, .5, .09, c); }
        Bz(S, 0, .36, 1.95, 1.7, .2, .1, COL.dark); Bz(S, 0, .36, -1.95, 1.7, .2, .1, COL.dark);
        for (const s of [-1, 1]) { Bz(L, s * .62, .62, 1.94, .32, .15, .03, COL.paper); Bz(L, s * .64, .64, -1.94, .26, .13, .03, COL.red); for (const q of [-1.2, 1.2]) { S.tube(X + s * .8, .31, Z + q * d, .31, .2, 'x', COL.rubber, 14); L.tube(X + s * .82, .31, Z + q * d, .17, .2, 'x', COL.steel, 10); } }
      }
    } else if (p === PROP.LORRY) {
      const c = PAINT[irnd(0, 7)], d = turn ? -1 : 1, Bz = (g, x, y, z, w, h, l, col, a = 1, b = 1) => g.box(X + x, y, Z + z * d, w, h, l, col, 0, a, b);
      Bz(S, 0, 2.35, -.62, 2.5, 2.7, 3.5, COL.cream); for (let k = -4; k <= 4; k++) for (const s of [-1, 1]) Bz(S, s * 1.26, 2.35, -.62 + k * .41, .03, 2.6, .05, COL.steel);
      Bz(S, 0, .88, -.4, 1, .24, 4, COL.dark); for (const s of [-1, 1]) Bz(S, s * .6, 2.35, -2.39, 1.14, 2.5, .04, COL.steel); Bz(L, 0, 2.35, -2.42, .05, 2.4, .04, COL.chrome);
      Bz(L, 0, 1.55, 1.75, 2.3, 1.5, 1.2, c, 1, .94); Bz(L, 0, 2.6, 1.68, 2.24, .7, 1.05, c, .94, .8); Bz(L, 0, 2.02, 2.33, 2.04, .82, .06, COL.glass); for (const s of [-1, 1]) Bz(L, s * 1.14, 2.02, 1.85, .05, .7, .7, COL.glass);
      Bz(S, 0, .72, 2.32, 2.34, .34, .14, COL.dark); for (const s of [-1, 1]) { Bz(L, s * .86, .98, 2.36, .36, .22, .04, COL.paper); Bz(L, s * 1, .66, -2.38, .3, .16, .04, COL.red); for (const q of [-1.6, -.72, 1.62]) { S.tube(X + s * 1.02, .52, Z + q * d, .52, .32, 'x', COL.rubber, 18); L.tube(X + s * 1.05, .52, Z + q * d, .28, .32, 'x', COL.steel, 12); } }
    } else if (p === PROP.PIER) {
      S.box(X, H / 2, Z, 1.8, H, 1.8, COL.steel); for (let y = 2.6; y < H; y += 2.6) S.box(X, y, Z, 1.9, .16, 1.9, COL.dark); S.box(X, .5, Z, 1.86, 1, 1.86, COL.yellow);
    } else if (p === PROP.STAIR) {                                       // goes up. stops.
      for (let k = 0; k < 14; k++) { const y = (k + 1) * .26; B(S, 0, y / 2, -1.95 + k * .3, 1.5, y, .3, COL.steel); B(S, 0, y + .008, -2.07 + k * .3, 1.5, .02, .05, COL.yellow); }
      for (const s of [-1, 1]) { for (let k = 0; k < 14; k += 3) B(L, s * .72, (k + 1) * .26 + .5, -1.95 + k * .3, .04, 1, .04, COL.chrome); B(L, s * .72, 2.86, 0, .06, .06, 5.0, COL.wood, 0, 1, 1, -.714); }
    } else if (p === PROP.DOOR) {                                        // both sides say 0417
      for (const s of [-1, 1]) { B(S, s * .68, 1.3, 0, .12, 2.6, .2, COL.steel); } B(S, 0, 2.6, 0, 1.48, .12, .2, COL.steel); B(S, 0, 1.27, 0, 1.24, 2.5, .05, COL.dark);
      for (const s of [-1, 1]) {
        const P = (u, y, o) => { const lx = u * s, lz = o * s; return [X + lx * ca + lz * sa, y, Z - lx * sa + lz * ca]; }, N = [s * sa, 0, s * ca];
        G('door').quad(P(-.62, .02, .03), P(.62, .02, .03), P(.62, 2.52, .03), P(-.62, 2.52, .03), N); G('plate').quad(P(-.16, 1.86, .036), P(.16, 1.86, .036), P(.16, 2.02, .036), P(-.16, 2.02, .036), N, undefined, WHITE, PLATES - 1);
      }
    } else if (p === PROP.CHAIR) {
      B(S, 0, .4, 0, .58, .13, .52, COL.seat2, 0, .95, .95); B(S, 0, .82, -.3, .56, .82, .12, COL.seat2, 0, .86, .9, -.16); B(S, 0, .17, 0, .06, .34, .3, COL.steel); B(S, 0, .02, 0, .5, .04, .5, COL.dark); for (const s of [-.33, .33]) B(S, s, .58, 0, .05, .05, .42, COL.dark);
      this.figures.push({ x: X + .02 * sa, z: Z + .02 * ca, yaw, from: .4 });       // empty, the first time you pass
    } else if (p === PROP.ROWS) {
      for (const row of [-1.1, 0, 1.1]) for (let k = 0; k < 5; k++) {
        const q = -1.52 + k * .76, c = (k + (row > 0)) % 3 ? COL.seat : COL.seat2;
        B(S, q, .4, row, .58, .13, .52, c, 0, .95, .95); B(S, q, .82, row - .3, .56, .82, .12, c, 0, .86, .9, -.16); B(S, q, 1.2, row - .36, .34, .18, .13, c, 0, .9, .9, -.16);
        B(S, q, .17, row, .06, .34, .3, COL.steel); for (const s of [-.33, .33]) B(S, q + s, .58, row, .05, .05, .42, COL.dark);
        if (Math.random() < .2) this.figures.push({ x: X + q * ca + (row + .02) * sa, z: Z - q * sa + (row + .02) * ca, yaw });
      }
    }
  }

  /* Passengers who never got up. Their heads only move when nobody is looking. */
  buildFigures() {
    this._m = new THREE.Matrix4(); this._q = new THREE.Quaternion(); this._e = new THREE.Euler(0, 0, 0, 'YXZ'); this._p = new THREE.Vector3(); this._s = new THREE.Vector3(1, 1, 1);
    const F = this.figures; this.crowds = [];
    const crowd = (name, n) => { const c = new Crowd(name, n); this.crowds.push(c); for (const m of c.lod) { this.root.add(m); this.owned.push(m); } return c; };
    // Seated: two bodies, two heads. The heads are loose.
    F.forEach(f => { f.kind = Math.random() < .5 ? 0 : 1; f.hair = Math.random() < .5 ? 0 : 1; f.head = f.yaw; f.nod = rnd(-.55, .55); f.lean = rnd(-.4, .4); });
    const count = (k, v) => F.reduce((n, f) => { if (f[k] === v) f[k + 'I'] = n++; return n; }, 0);
    this.sat = [0, 1].map(v => crowd('seat' + 'AB'[v], count('kind', v))); this.heads = [0, 1].map(v => crowd('head' + 'AB'[v], count('hair', v)));
    this.sit = f => { f.away = false; this._m.compose(this._p.set(f.x, 0, f.z), this._q.setFromEuler(this._e.set(0, f.yaw, 0)), this._s); this.sat[f.kind].set(f.kindI, this._m); this.poseHead(f); };
    for (const f of F) if (f.from) f.away = true; else this.sit(f);
    // The rest never made it to a seat. They are not there when you board; you find them later, where you have already been.
    const spots = [], n = this.n; for (let x = 1; x < n - 1; x++) for (let y = 1; y < n - 1; y++) if (this.flatGrid[x * n + y] === T.FLOOR) for (const [dx, dz] of this.bareWalls(x, y)) spots.push([x, y, dx, dz]);
    this.dead = []; const poses = ['wall', 'kept', 'wall', 'prone', 'kept', 'kneel'];
    for (let i = 0, tries = 0; i < 26 && tries < 400 && spots.length; tries++) {
      const [x, y, dx, dz] = spots[Math.random() * spots.length | 0], X = this.w(x), Z = this.w(y); if (this.dead.some(b => Math.hypot(b.x - X, b.z - Z) < 11)) continue;
      const pose = poses[i % poses.length], side = rnd(-1.1, 1.1), off = pose === 'prone' ? this.reach - .62 : this.reach - .36, yaw = Math.atan2(-dx, -dz) + (pose === 'prone' ? (Math.random() < .5 ? 1.57 : -1.57) + rnd(-.25, .25) : 0);
      this.dead.push({ pose, x: X + dx * off + dz * side, z: Z + dz * off + dx * side, y: pose === 'kept' ? rnd(.75, this.CFG.CEILINGS[this.zone[x * n + y]] > 5 ? 3 : 1.7) : 0, yaw, from: .16 + (i / 26) * .72 + rnd(-.05, .05), here: false }); i++;
    }
    this.graves = {}; for (const p of new Set(poses)) { const L = this.dead.filter(b => b.pose === p); L.forEach((b, i) => { b.i = i; }); this.graves[p] = crowd(p, L.length); }
  }
  /** Only the bodies near enough to see, and only the nearest of those in full. */
  drawFigures(x, z, plain) { for (const c of this.crowds) c.cull(x, z, plain ? 4 : 9.5, plain ? 30 : 52); }
  /** Bodies turn up as the crossing goes on, never while you are looking at the place. */
  layOut(cam, fx, fz, stage) {
    for (const b of this.dead) {
      if (b.here || stage < b.from || !this.unwatched(cam, fx, fz, b.x, b.z)) continue;
      b.here = true; this.graves[b.pose].set(b.i, this._m.compose(this._p.set(b.x, b.y, b.z), this._q.setFromEuler(this._e.set(0, b.yaw, 0)), this._s));
    }
  }
  /** Out of sight altogether, or too far off in the dark to swear to. */
  unwatched(cam, fx, fz, x, z) { const dx = x - cam.x, dz = z - cam.z, d = Math.hypot(dx, dz); return d > 5 && (d > 45 || (dx * fx + dz * fz) / d < .2 || !this.los(cam.x, cam.z, x - Math.sign(dx) * .3, z - Math.sign(dz) * .3)); }
  poseHead(f) {
    this._p.set(f.x - Math.sin(f.yaw) * .17, 1.15, f.z - Math.cos(f.yaw) * .17); const H = this.heads[f.hair];
    H.set(f.hairI, this._m.compose(this._p, this._q.setFromEuler(this._e.set(f.nod, f.head, f.lean)), this._s));
  }
  watchFigures(cam, fx, fz, stage) {
    this.layOut(cam, fx, fz, stage);
    if (stage < .12) return;
    this.figures.forEach(f => {
      if (f.away) { if (stage > f.from && this.unwatched(cam, fx, fz, f.x, f.z)) this.sit(f); return; }
      const dx = f.x - cam.x, dz = f.z - cam.z, d = Math.hypot(dx, dz);
      if (d > 22 || (dx * fx + dz * fz) / (d || 1) > .35) return;       // in view: hold perfectly still
      const want = Math.atan2(-dx, -dz), dy = Math.atan2(Math.sin(want - f.head), Math.cos(want - f.head));
      if (Math.abs(dy) < .02 && !f.nod) return;
      f.head += dy; f.nod = 0; f.lean = stage > .5 ? .35 * Math.sign(f.lean || 1) : 0; this.poseHead(f);
    });
  }

  /* ───────────────────────────── light grid ───────────────────────────── */
  initLightGrid() {
    const n = this.n, C = this.CFG.CELL, W = n * RES, px = C / RES, off = -C / 2 + px / 2;
    this.gridW = W; this.acc = new Float32Array(W * W);
    this.gridData = new Uint16Array(W * W * 2); this.lampData = new Uint16Array(n * n * 2);
    const half = THREE.DataUtils.toHalfFloat; this._half = half;
    const tex = (d, w, f, filter) => { const t = new THREE.DataTexture(d, w, w, f, THREE.HalfFloatType); t.minFilter = t.magFilter = filter; t.needsUpdate = true; return t; };
    // Texture x follows world x, texture y follows world z
    const solid = new Uint8Array(W * W);
    for (let j = 0; j < W; j++) for (let i = 0; i < W; i++) solid[j * W + i] = this.type(Math.round((off + i * px) / C), Math.round((off + j * px) / C)) === T.WALL ? 1 : 0;
    const spread = (x, z, rad, soft) => {
      const idx = [], wt = [], i0 = Math.max(0, Math.ceil((x - rad - off) / px)), i1 = Math.min(W - 1, Math.floor((x + rad - off) / px)), j0 = Math.max(0, Math.ceil((z - rad - off) / px)), j1 = Math.min(W - 1, Math.floor((z + rad - off) / px));
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
        const k = j * W + i; if (solid[k]) continue;
        const tx = off + i * px, tz = off + j * px, d = Math.hypot(tx - x, tz - z); if (d > rad) continue;
        const c = this.cell(tx, tz), lx = Math.max(-this.reach + .05, Math.min(this.reach - .05, tx - c.x * C)), lz = Math.max(-this.reach + .05, Math.min(this.reach - .05, tz - c.y * C));
        const f = 1 - d / rad; let v = f * f / (1 + d * d / soft);
        if (!this.los(x, z, c.x * C + lx, c.y * C + lz)) v *= .10;      // a little bounce leaks round corners
        if (v > .002) { idx.push(k); wt.push(v); }
      }
      return [idx, wt];
    };
    for (const f of this.fixtures) [f.tex, f.wt] = f.fate < 0 ? [[], []] : spread(f.pos.x, f.pos.z, LAMP_R, 13);
    const red = new Float32Array(W * W);
    for (let i = 0; i < this.embers.length; i += 4) { const cell = this.embers[i + 3], [idx, wt] = spread(((cell / n) | 0) * C, (cell % n) * C, 8.5, 6); idx.forEach((k, q) => red[k] += wt[q]); }
    for (let k = 0; k < W * W; k++) this.gridData[k * 2 + 1] = half(red[k] * .9);
    this.gridTex = tex(this.gridData, W, THREE.RGFormat, THREE.LinearFilter);
    for (let x = 0; x < n; x++) for (let y = 0; y < n; y++) this.lampData[(y * n + x) * 2 + 1] = half(this.CFG.LAMPS[this.zone[x * n + y]]);
    this.lampTex = tex(this.lampData, n, THREE.RGFormat, THREE.NearestFilter);
    this.owned.push(this.gridTex, this.lampTex);
    for (const f of this.fixtures) this.setTube(f, f.dead ? 0 : 1);
    SHARED.uGrid.value = this.gridTex; SHARED.uLamp.value = this.lampTex; SHARED.uMap.value.set(n, C, this.CFG.WALL_H, 1);
    this.tick();
  }

  setTube(f, b) {
    const d = (b - f.lvl) * f.base;
    this.tubes.setColorAt(f.idx, this.tubeColor.setRGB(.012 + b * 3.2, .012 + b * 2.7, .012 + b * 2.0));
    this.dirty = true;
    if (Math.abs(d) < 1e-4) return;
    f.lvl = b;
    const A = this.acc, D = this.gridData, h = this._half, I = f.tex, W = f.wt;
    for (let i = 0; i < I.length; i++) { const k = I[i]; A[k] += d * W[i]; D[k * 2] = h(A[k] > 0 ? A[k] : 0); }
    this.lampData[((f.cell % this.n) * this.n + ((f.cell / this.n) | 0)) * 2] = h(b * f.base);
    this._gridDirty = true;
  }
  /** How lit is this spot, 0..~1? */
  lightAt(px, pz) {
    const p = this.CFG.CELL / RES, W = this.gridW, i = Math.round((px + this.CFG.CELL / 2) / p - .5), j = Math.round((pz + this.CFG.CELL / 2) / p - .5);
    return i < 0 || j < 0 || i >= W || j >= W ? 0 : this.acc[j * W + i];
  }
  tick(ms) { pumpBodies(ms); if (this._gridDirty) { this._gridDirty = false; this.gridTex.needsUpdate = true; this.lampTex.needsUpdate = true; } }

  dispose() { this.scene.remove(this.root); for (const o of this.owned) o.dispose?.(); this.owned.length = 0; }
}
