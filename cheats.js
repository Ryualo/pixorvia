// ═══════════════════════════════════════════════════════════════════════════════
// The test menu. For whoever is making the game, or wants to see all of it: travel alone, type the code, and
// the ship does as it is told. ↑ ↑ ↓ ↓ ← → ← → B A, or the short way, ↑ ↓ A B A B. After that, T.
//
// Nothing is kept from a crossing it has been used on: no pages, no endings, no times (crossing.js: hold).
// Everything in it goes by the game's own ways of doing things. It only decides when.
// ═══════════════════════════════════════════════════════════════════════════════
export const CODES = [['ArrowUp', 'ArrowUp', 'ArrowDown', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'ArrowLeft', 'ArrowRight', 'KeyB', 'KeyA'], ['ArrowUp', 'ArrowDown', 'KeyA', 'KeyB', 'KeyA', 'KeyB']];
/** Has somebody just typed it? Any other key, or too long between two of them, and it is from the beginning again. */
export class Code {
  constructor(codes = CODES, gap = 2500) { this.codes = codes; this.gap = gap; this.sofar = []; this.last = -1e9; }
  press(key, t) {
    if (t - this.last > this.gap) this.sofar.length = 0; this.last = t; this.sofar.push(key); if (this.sofar.length > 24) this.sofar.shift();
    const S = this.sofar; if (!this.codes.some(c => c.includes(key))) S.length = 0; const hit = this.codes.some(c => c.length <= S.length && c.every((k, i) => S[S.length - c.length + i] === k)); if (hit) S.length = 0; return hit;
  }
}

const $ = id => document.getElementById(id), CELL = 5, ROOMS = { 1: 'LOUNGE', 2: 'CAFETERIA', 3: 'CAR DECK', 4: 'RECLINING SEATS', 5: 'THE ROOM NOT ON THE PLAN', 6: 'ENGINE ROOM' }, D4 = [[1, 0], [-1, 0], [0, 1], [0, -1]];
/** The kills, by what you will see: [name, which one, how it starts]. fright.js has the rest of what each can do. */
const KILLS = [['CHARGES AND THROWS YOU', 'SKULL_SLAM', 'sudden', 0], ['SWINGS YOU BY THE LEG', 'SKULL_SLAM', 'dash', 2], ['CARRIES YOU ALONG THE CEILING', 'CHOKE_HANG', 'face', 0], ['HANGS DOWN, THEN CARRIES YOU OFF', 'CHOKE_HANG', 'hang', 1], ['DRAGS YOU INTO THE DARK', 'ANKLE_DRAG', 'sudden', 0], ['DRAGS YOU, STOPS, DRAGS YOU', 'ANKLE_DRAG', 'gone', 1], ['TEARS YOUR JAW OFF', 'JAW_RIP', 'slow', 0], ['TEARS YOUR JAW OFF AND EATS IT', 'JAW_RIP', 'face', 2], ['TURNS YOUR HEAD ROUND', 'JAW_RIP', 'haul', 1], ['SWALLOWS YOU', 'ENGULF', 'pool', 0]];

export class Cheats {
  /** N: what investigation.js will let us at. */
  constructor(g, N) {
    this.g = g; this.N = N; this.on = false; this.code = new Code(); this.safe = true; this.full = true; this.away = this.still = this.lamp = false;
    addEventListener('keydown', e => {
      if (e.repeat || e.target.tagName === 'INPUT') return; const key = /^[ab]$/i.test(e.key) ? 'Key' + e.key.toUpperCase() : e.code;
      if (this.code.press(key, performance.now())) this.typed(); else if (this.wanted && !this.on && !g.inLobby && e.code === 'KeyT') this.typed(); else if (this.on && e.code === 'KeyT') this.opened ? this.close() : this.open();
    });
  }
  /** Only once the code has been typed: until then the game is exactly what it would be without any of this. */
  hook() {
    if (this.hooked) return; this.hooked = true; const g = this.g, m = g.monster, kill = g.killPlayer, live = m.update.bind(m), lit = g.flash.update.bind(g.flash);
    g.killPlayer = (act, late) => this.on && this.safe && this.alone ? this.scare(act) : kill(act, late);
    m.update = dt => { if (this.on && this.still && m.active && !(m.occupied > 0)) { m.speed = 0; m.renderLocal(dt); } else live(dt); };
    g.flash.update = dt => { lit(dt); if (this.on && this.lamp && !g.jumpscare.mine) { const f = g.flash.fill; f.intensity = 34; f.distance = 22; } };
  }
  /** Nobody else's evening is to be meddled with. */
  get alone() { return !this.g.mp?.coop && !this.g.share?.on; }
  get opened() { return !!$('testing') && !$('testing').classList.contains('hidden'); }
  typed() {
    const g = this.g; if (!g.inLobby) this.wanted = false; if (g.inLobby) { this.wanted = true; return this.note('TEST MENU READY. GO ABOARD, THEN PRESS T'); } if (!this.alone) return g.say('NOT WHILE SOMEBODY IS TRAVELLING WITH YOU', 3000);
    if (!this.on) { this.on = true; this.hook(); this.N.log.hold(); this.build(); $('testing-on').hidden = false; g.audio?.tone?.(660, .12, .06, 'triangle'); g.audio?.tone?.(990, .3, .05, 'triangle'); } this.open();
  }
  /** Over the title screen, where nothing the game itself says can be seen. */
  note(text) { const d = document.createElement('div'); d.textContent = text; d.style.cssText = 'position:fixed;left:50%;bottom:9%;transform:translateX(-50%);z-index:99999;padding:.7em 1.2em;background:rgba(0,0,0,.85);color:#f3e6c8;font:600 15px var(--mono,monospace);letter-spacing:.08em;pointer-events:none'; document.body.append(d); setTimeout(() => d.remove(), 4000); }
  /** A new crossing is an honest one again. */
  stop() { if (!this.on) return; this.on = this.away = this.still = this.lamp = false; this.safe = this.full = true; this.N.log.release(); $('testing-on').hidden = true; $('testing').classList.add('hidden'); }

  // ─── the panel ────────────────────────────────────────────────────────────────
  open() { const g = this.g, p = g.ui.panel; if (g.dead || g.jumpscare.active || p && p !== 'start') return; this.from = p; g.reading = true; try { g.player.controls.unlock(); } catch { /* wasn't locked */ } $('testing').classList.remove('hidden'); this.draw(); g.ui.first('testing'); }
  close() { $('testing').classList.add('hidden'); this.g.reading = false; this.g.resume(); }
  /** [heading, [[what it says, what it does, stays open, is it on]]] */
  pages() {
    const N = this.N, S = N.state, sw = (name, k, then) => [name, () => { this[k] = !this[k]; then?.(); }, true, () => this[k]], w = this.g.world;
    return [
      ['THE MONSTER', [['GO TO IT', () => this.goToIt()], ['BRING IT TO ME', () => this.bring()], ['HAVE IT CHASE ME', () => this.chase('run')], ['CHASE ALONG THE WALL', () => this.chase('wall')], ['CHASE ON THE CEILING', () => this.chase('ceiling')], ['WALK OVER ME ON THE CEILING', () => this.overhead()], ['LOOK LIKE A PASSENGER', () => this.passenger()], sw('STAND STILL', 'still'), sw('KEEP IT OFF THE SHIP', 'away')]],
      ['JUMPSCARES', KILLS.map(([name, type, lead, way]) => [name, () => this.show(type, lead, way)])],
      ['GO TO', [['MY CABIN', () => this.cabin()], ['LONGEST CORRIDOR', () => this.corridor()], ...w.largeRooms.filter(r => ROOMS[r[4]]).map(r => [ROOMS[r[4]], () => this.room(r)]), ['ENGINE ROOM, UPSTAIRS', () => this.room(w.largeRooms.find(r => r[4] === 6), 1)], ['STAIRS', () => this.stairs()]]],
      ['TASKS', [['GO TO THE NEXT TASK', () => this.next()], ['DO ONE FOR ME', () => N.one()], ['FINISH THIS PART', () => N.part()], ['FIND A PAPER', () => N.paper()], ...['COUNT', 'REPORTS', 'CAMERA', 'FIRST SIGHTING', 'NOT ON ANY LIST'].map((t, i) => [`PART 1: ${t}`, () => this.jump(1, i + 1), false, () => S.phase === 1 && S.stage === i + 1]), ...['WATER', 'NOT ON THE MANIFEST', 'POWER', 'WAY OFF'].map((t, i) => [`PART ${i + 2}: ${t}`, () => this.jump(i + 2), false, () => S.phase === i + 2])]],
      ['ENDINGS', [['RADIO', 'radio'], ['ENGINEER', 'engineer'], ['PURSER', 'purser'], ['TAPES', 'tapes'], ['LOST', 'lost']].map(([t, id]) => [t, () => N.end(id)])],
      ['ME', [sw('CAN\'T BE KILLED', 'safe'), sw('FULL BATTERY AND BREATH', 'full'), sw('BRIGHT LAMP', 'lamp'), ['STOP THE ENGINES', () => this.g.blackout()]]]
    ];
  }
  build() {
    if ($('testing')) return; const e = document.createElement('div'); e.id = 'testing'; e.className = 'hidden'; e.setAttribute('role', 'dialog'); e.setAttribute('aria-modal', 'true'); e.setAttribute('aria-label', 'Test menu');
    e.innerHTML = '<div class="plate"><div class="plate-tag">FOR TESTING · NOTHING ON THIS CROSSING IS KEPT</div><h2>TEST MENU</h2><div id="ts-list"></div><div class="row"><button id="ts-close" type="button" class="key main">CARRY ON (T)</button></div></div>'; document.body.append(e);
    e.addEventListener('click', q => { if (q.target === e) this.close(); }); $('ts-close').onclick = () => this.close();
  }
  draw() {
    const P = this.pages(), at = document.activeElement?.dataset?.t; const page = i => { const [h, l] = P[i]; return `<section><h3>${h}</h3>${l.map(([t, , , on], j) => `<button type="button" class="key small${on?.() ? ' on' : ''}" data-t="${i}.${j}"${on ? ` aria-pressed="${!!on()}"` : ''}>${t}${on && l[j][2] ? `<b>${on() ? 'ON' : 'OFF'}</b>` : ''}</button>`).join('')}</section>`; };
    $('ts-list').innerHTML = [[0, 4], [1, 5], [2], [3]].map(c => `<div>${c.map(page).join('')}</div>`).join('');
    for (const b of $('ts-list').querySelectorAll('[data-t]')) { const [i, j] = b.dataset.t.split('.'), [, run, stays] = P[i][1][j]; b.onclick = () => { if (stays) { run(); this.draw(); return; } this.close(); try { run(); } catch (e) { console.error('test menu', e); this.no(); } }; } if (at) $('ts-list').querySelector(`[data-t="${at}"]`)?.focus({ preventScroll: true });
  }
  no(t = 'NOT FROM HERE. TRY AGAIN IN A MOMENT') { this.g.say(t, 2800); return false; }

  // ─── moving you ───────────────────────────────────────────────────────────────
  cellsWhere(ok) { const w = this.g.world, n = w.n, out = []; for (let x = 1; x < n - 1; x++) for (let y = 1; y < n - 1; y++) if (w.open(x, y) && ok(x, y, x * n + y)) out.push([x, y]); return out; }
  free(x, z) { return !this.g.world.collides(x, z, .38); }
  /** Put you down at x, z, looking at X, Z (and, if it is given, at something Y high). */
  put(x, z, X, Z, Y) {
    const g = this.g, c = g.camera, y = g.world.floorAt(x, z) + 1.46, d = Math.hypot(X - x, Z - z); c.position.set(x, y, z); g.levelCamera(d > .01 ? Math.atan2(x - X, z - Z) : c.rotation.y, Y === undefined ? 0 : Math.max(-.7, Math.min(.7, Math.atan2(Y - y, d))));
    if (g.audio) g.audio._lastCellX = -1; g.player.walk?.set?.(0, 0); return true;
  }
  /** Somewhere to stand in or near a cell, `want` metres from X, Z. */
  beside(cell, X, Z, want = 1.8, Y) {
    const w = this.g.world, n = w.n, cx = cell / n | 0, cz = cell % n; let best = null, bs = 1e9;
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) { if (!w.open(cx + i, cz + j) || i && j) continue; for (let a = -2; a <= 2; a += .5) for (let b = -2; b <= 2; b += .5) { const x = (cx + i) * CELL + a, z = (cz + j) * CELL + b; if (!this.free(x, z) || Math.abs(w.floorAt(x, z) - w.floorAt(cx * CELL, cz * CELL)) > .4) continue; const v = Math.abs(Math.hypot(x - X, z - Z) - want) + (i || j ? 3 : 0) + Math.hypot(a, b) * .05; if (v < bs) { bs = v; best = [x, z]; } } }
    return best ? this.put(...best, X, Z, Y) : this.no();
  }
  /** Straight runs of corridor whose ceiling will hold it the whole way, longest first: [[[x, z], ...], ...] */
  runs() {
    const w = this.g.world, m = this.g.monster, n = w.n; if (this._runs?.w === w) return this._runs.l; const l = [];
    for (const [dx, dy] of [[1, 0], [0, 1]]) for (const [x0, y0] of this.cellsWhere((x, y, id) => w.flat(id))) { const good = (x, y) => w.open(x, y) && w.flat(x * n + y) && w.ceilAt(x * CELL, y * CELL) < 5, joined = (x, y) => good(x, y) && good(x + dx, y + dy) && m.holds(x * n + y, (x + dx) * n + y + dy); if (joined(x0 - dx, y0 - dy)) continue; const r = [[x0 * CELL, y0 * CELL]]; let x = x0, y = y0; while (joined(x, y)) { x += dx; y += dy; r.push([x * CELL, y * CELL]); } if (r.length > 3) l.push(r); }
    l.sort((a, b) => b.length - a.length); this._runs = { w, l }; return l;
  }
  cabin() { const w = this.g.world, n = w.n, s = w.spawn; return this.look(s.x, s.y); }
  /** In the middle of a cell, looking down whichever way you can see furthest. */
  look(x, y) { const w = this.g.world; let far = -1, at = D4[0]; for (const d of D4) { let k = 0; while (w.open(x + d[0] * (k + 1), y + d[1] * (k + 1)) && k < 20) k++; if (k > far) { far = k; at = d; } } const c = x * w.n + y; return this.beside(c, (x + at[0] * 9) * CELL, (y + at[1] * 9) * CELL, 9 * CELL); }
  corridor() { const r = this.runs()[0]; return r ? this.put(...r[0], ...r[1]) : this.no('NO LONG CORRIDOR ON THIS DECK'); }
  room(r, up = 0) {
    const w = this.g.world, n = w.n; if (!r) return this.no('NOT ON THIS DECK'); const [rx, ry, rw, rh] = r, mx = rx + rw / 2, my = ry + rh / 2;
    const l = this.cellsWhere((x, y, id) => x >= rx && y >= ry && x < rx + rw && y < ry + rh && w.level[id] === up && this.free(x * CELL, y * CELL)); if (!l.length) return this.no('NOT ON THIS DECK');
    const dist = ([x, y]) => Math.hypot(x - mx, y - my), [x, y] = l.sort((a, b) => dist(b) - dist(a))[0]; return this.put(x * CELL, y * CELL, mx * CELL, my * CELL);                    // from the far corner, so that you see all of it
  }
  stairs() {
    const w = this.g.world, n = w.n, s = this.cellsWhere((x, y, id) => w.level[id] >= 2)[0]; if (!s) return this.no('NO STAIRS ON THIS DECK'); const [dx, dy] = D4[w.level[s[0] * n + s[1]] - 2], x = s[0] - dx, y = s[1] - dy; return this.beside(x * n + y, s[0] * CELL, s[1] * CELL, 4, 1.8);
  }

  // ─── moving it ────────────────────────────────────────────────────────────────
  /** It is aboard, it has a body, and it is in the middle of nothing. */
  ready() {
    const g = this.g, m = g.monster; if (g.dead || g.jumpscare.active || !m.rig?.ready || this.N.state.missionComplete) return false;
    this.away = this.still = false; this.N.loosen(); g.prelude = false; m._first = false; if (!m.active) m.spawn(); if (!m.active) { m.active = true; m.pooled = false; } m.endTactic?.(); m.clearForm(); m.hidden = false; m.group.visible = m.body.visible = true; m.freeze = 0; m.occupied = 0; m._hunt = null; m.retreat = false; return true;
  }
  /** Stand it at x, z, facing X, Z. */
  stand(x, z, X, Z) { const m = this.g.monster, y = this.g.world.floorAt(x, z); m.pos.set(x, y, z); m.lastGoo?.copy(m.pos); m.path.length = 0; m.goal = -1; m.speed = 0; m.faceTo(X, Z); m.group.position.set(x, y, z); m.group.rotation.y = Math.atan2(m.dir.x, m.dir.z); }
  you() { const m = this.g.monster; return m.idea(m.localId); }
  goToIt() {
    const g = this.g, m = g.monster, w = g.world, still = this.still; if (!m.active && !this.ready()) return this.no(); if (m.hidden) { m.endTactic?.(); } this.still = still;
    const { x: X, z: Z } = m.pos, l = this.cellsWhere((x, y) => { const d = Math.hypot(x * CELL - X, y * CELL - Z); return d > 2.6 && d < 11 && this.free(x * CELL, y * CELL) && m.line(x * CELL, y * CELL, X, Z); }).map(([x, y]) => [Math.abs(Math.hypot(x * CELL - X, y * CELL - Z) - 5), x, y]).sort((a, b) => a[0] - b[0])[0];
    return l ? this.put(l[1] * CELL, l[2] * CELL, X, Z, w.floorAt(X, Z) + 1.7) : this.beside(m.cellNear(X, Z), X, Z, 2.6, w.floorAt(X, Z) + 1.7);
  }
  /** In front of you, as near as it can be to `far` metres off with nothing in between. */
  ahead(far) {
    const g = this.g, c = g.camera.position, m = g.monster, yaw = g.camera.rotation.y, y = g.world.floorAt(c.x, c.z); let best = null, bs = 1e9;
    for (let i = 0; i < 24; i++) { const a = yaw + (i & 1 ? 1 : -1) * ((i + 1) >> 1) * Math.PI / 12, dx = -Math.sin(a), dz = -Math.cos(a); for (let d = 2; d <= far; d += .5) { const x = c.x + dx * d, z = c.z + dz * d; if (g.world.collides(x, z, .5) || !m.line(c.x, c.z, x, z)) break; if (Math.abs(g.world.floorAt(x, z) - y) > .4) continue; const v = (far - d) * 1.2 + ((i + 1) >> 1) * .5; if (v < bs) { bs = v; best = [x, z]; } } } return best;
  }
  bring() {
    const g = this.g, c = g.camera.position, still = this.still; if (!this.ready()) return this.no(); this.still = still; const q = this.ahead(4.5); if (!q) return this.no('NO ROOM FOR IT HERE'); this.stand(...q, c.x, c.z); this.put(c.x, c.z, ...q, g.world.floorAt(...q) + 1.7); const p = this.you(); if (p) g.monster.begin('gaze', p);
  }
  /** style: gloo-tactics.js, chaseWeights. It keeps to it for a while and then goes back to choosing for itself. */
  chase(style) {
    const g = this.g, m = g.monster; if (!this.ready()) return this.no(); if (style === 'run') { const q = this.ahead(12), c = g.camera.position; if (q && Math.hypot(q[0] - c.x, q[1] - c.z) > 6) { this.stand(...q, c.x, c.z); this.put(c.x, c.z, ...q); } else style = 'far'; }
    if (style !== 'run') { const r = this.runs()[0]; if (!r) return this.no('NO CORRIDOR LONG ENOUGH ON THIS DECK'); const b = r[Math.min(r.length - 1, 5)]; this.put(...r[0], ...b); this.stand(...b, ...r[0]); }
    const p = this.you(); if (!p) return this.no(); m._forced = 'kill'; m.strike(p, 20); m._forced = ''; m.mode === 'CHASE' || m.change('CHASE'); const s = style === 'far' ? 'run' : style; m.chaseStyle = s; m.restyleT = 12; m.want.crawl = 0; m.want.ceil = s === 'ceiling' ? 1 : 0; m.dropAt = 6; m.wallT = 0; m.silent = false; g.say('RUN', 1400);
  }
  /** You in a corridor with your back to it; it, some way behind you, going up the wall. */
  overhead() {
    const g = this.g, m = g.monster; if (!this.ready()) return this.no();
    for (const r of this.runs().slice(0, 6)) for (const l of [r, r.slice().reverse()]) { if (l.length < 5) continue; const a = l[1], b = l[Math.min(l.length - 1, 7)]; this.put(...a, a[0] * 2 - b[0], a[1] * 2 - b[1]); this.stand(...b, ...a); const p = this.you(); if (p && m.begin('ceiling', p)) { m.tac.heard = true; g.say('STAND STILL AND LISTEN. IT IS BEHIND YOU', 4200); return true; } } return this.no();
  }
  passenger() { const g = this.g, m = g.monster; if (!this.ready()) return this.no(); m.active = false; m.group.visible = false; m.spawn(); if (!m.active || !m.appear()) return this.no(); g.say('SOMEBODY IS STANDING NOT FAR FROM HERE', 3600); }
  /** Out of sight, and in no hurry to come back. */
  dismiss(secs) { const m = this.g.monster; m.endTactic?.(); m.clearForm(); m.occupied = 0; m.active = false; m.group.visible = false; m.path.length = 0; m.change?.('PATROL'); m.respawn = secs; }

  // ─── being killed, and none the worse for it ─────────────────────────────────
  show(type, lead, way) {
    const g = this.g, c = g.camera.position; if (!this.ready()) return this.no(); const high = g.world.ceilAt(c.x, c.z) - g.world.floorAt(c.x, c.z);
    if ((lead === 'hang' || lead === 'above') && (high > 5 || high < 4) || type !== 'ENGULF') { const r = this.runs()[0]; if (r) this.put(...r[1], ...r[2]); } const q = this.ahead(6); if (q) this.stand(...q, c.x, c.z); this.scare(g.jumpscare.plan('local', g.monster, { type, lead, way }));
  }
  scare(act) {
    const g = this.g, c = g.camera, at = c.position.clone(), yaw = c.rotation.y, J = g.jumpscare; if (J.active) return; document.body.classList.add('in-execution');
    J.perform(act || J.plan('local', g.monster), { mine: true, onComplete: () => { document.body.classList.remove('in-execution'); c.position.copy(at); g.levelCamera(yaw, 0); this.dismiss(14); g.audio.restore?.(); g.audio.silence?.(false); g.say('THAT WOULD HAVE KILLED YOU', 2600); } });
  }

  // ─── the tasks ────────────────────────────────────────────────────────────────
  jump(phase, stage = 1) { const S = this.N.state; if (S.missionComplete) return this.no('THIS CROSSING IS OVER'); if (phase < S.phase || phase === S.phase && stage < S.stage) this.dismiss(20); this.N.jump(phase, stage); }
  next() {
    const t = this.N.target(); if (!t) return this.no('NOTHING LEFT TO DO'); if (t.it) return this.goToIt(); if (t.puddle) return this.beside(this.g.monster.cellNear(t.puddle.x, t.puddle.z), t.puddle.x, t.puddle.z, 1.8, this.g.world.floorAt(t.puddle.x, t.puddle.z));
    let X = 0, Y = 0, Z = 0, n = 0; t.mesh.updateWorldMatrix(true, true); t.mesh.traverse(o => { if (!o.isMesh || !o.visible) return; o.geometry.boundingSphere || o.geometry.computeBoundingSphere(); const v = o.geometry.boundingSphere.center.clone().applyMatrix4(o.matrixWorld); X += v.x; Y += v.y; Z += v.z; n++; }); return n ? this.beside(t.cell, X / n, Z / n, 1.7, Y / n) : this.beside(t.cell, t.pos.x, t.pos.z, 1.7);
  }
  tick() {
    const g = this.g, m = g.monster; if (!this.on) return; if (!this.alone) return this.stop(); if (this.full) { g.flash.battery = 1; g.player.breath = 1; g.player.spent = false; }
    if (this.away && !g.jumpscare.active) { if (m.active) this.dismiss(9); m.respawn = Math.max(m.respawn, 9); }
  }
}
