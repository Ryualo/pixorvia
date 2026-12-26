import * as THREE from 'three';
import { RemotePlayer, crewLights } from './remote-player.js';
import { NetworkWorld } from './network-world.js';
import { RelayRoom, dialRelay, canRelay } from './relay.js';

const MAX = 4, SEND = 1 / 20, WIPE_DELAY = 2.5, TIMEOUT = 10000, DIRECT_FOR = 7000, RELAY_FOR = 15000, ID_RETRIES = 5;       // a direct line gets seven seconds, and then we stop waiting for it
const BACK_FOR = 30000, GHOST_FOR = 90000;       // how long a client keeps trying to get back in, and how long the host remembers it
const PEER_SRC = ['https://unpkg.com/peerjs@1.5.4/dist/peerjs.min.js', 'https://cdn.jsdelivr.net/npm/peerjs@1.5.4/dist/peerjs.min.js'];
const ERR = {
  'peer-unavailable': 'ROOM NOT FOUND — CHECK THE ROOM ID', 'unavailable-id': 'ROOM ID TAKEN',
  network: 'CANNOT REACH SIGNALING SERVER', 'server-error': 'SIGNALING SERVER ERROR',
  'socket-error': 'SIGNALING SOCKET ERROR', 'socket-closed': 'SIGNALING SOCKET CLOSED',
  disconnected: 'NOT CONNECTED TO SIGNALING SERVER', webrtc: 'WEBRTC FAILED (NAT / FIREWALL)',
  'browser-incompatible': 'BROWSER DOES NOT SUPPORT WEBRTC', 'ssl-unavailable': 'HTTPS REQUIRED',
};
const errText = e => 'CONNECTION FAILED: ' + (ERR[e?.type] || String(e?.type || 'UNKNOWN').toUpperCase()) + (e?.message ? ` (${e.message})` : '');
const $ = id => document.getElementById(id);

let peerLoad = null;
const loadPeer = () => window.Peer ? Promise.resolve(window.Peer) : (peerLoad ||= new Promise((res, rej) => {
  const next = i => {
    if (i >= PEER_SRC.length) { peerLoad = null; return rej(new Error('PEERJS FAILED TO LOAD')); }
    const s = document.createElement('script'); s.src = PEER_SRC[i];
    s.onload = () => window.Peer ? res(window.Peer) : next(i + 1);
    s.onerror = () => { s.remove(); next(i + 1); };
    document.head.appendChild(s);
  };
  next(0);
}));

const STUN_SERVERS = [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun1.l.google.com:19302' },
  { urls: 'stun:stun.cloudflare.com:3478' },
];
// The relays PeerJS runs for everybody who uses it. If there is ever one of our own it goes first in this list.
// Nothing depends on them: whoever still can't get through goes by relay.js.
const TURN_SERVERS = [
  { urls: ['turn:eu-0.turn.peerjs.com:3478', 'turn:us-0.turn.peerjs.com:3478'], username: 'peerjs', credential: 'peerjsp' },
];

/** ?relay on the end of the address: don't try the direct way. For finding out, on one network, whether the other one works. */
const ONLY_RELAY = new URLSearchParams(location.search).has('relay');
const ICE_TRANSPORT_POLICY = 'all';
const ICE_DEBUG = true;
const iceServers = [...STUN_SERVERS, ...TURN_SERVERS];
const peerOptions = () => ({ debug: ICE_DEBUG ? 2 : 0, config: { iceServers, iceTransportPolicy: ICE_TRANSPORT_POLICY } });
/** Somebody with an ID and no PeerJS, for when the meeting place itself can't be reached. */
const stand = id => ({ id, destroyed: false, disconnected: false, destroy() { this.destroyed = true; }, reconnect() {} });

const ICE_STATE = {
  new: 'STARTING', checking: 'CHECKING CANDIDATES (STUN/TURN)...',
  relay: 'BY RELAY', connected: 'DIRECT PATH FOUND', completed: 'PATH ESTABLISHED',
  disconnected: 'PATH LOST — RETRYING', failed: 'NO PATH — LIKELY BLOCKED BY NAT/FIREWALL', closed: 'CLOSED',
};
const iceLog = (who, state) => {
  if (ICE_DEBUG) console.log(`[ICE] ${who}: ${ICE_STATE[state] || state}`);
};

const E = new THREE.Euler(0, 0, 0, 'YXZ');
const clean = s => String(s || '').replace(/[^\w \-.]/g, '').trim().slice(0, 14) || 'WANDERER';
const newSeed = () => (Math.random() * 2 ** 32) >>> 0;
const code = () => Array.from({ length: 5 }, () => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[Math.random() * 32 | 0]).join('');
const newKey = () => { try { return crypto.randomUUID(); } catch { return Math.random().toString(36).slice(2) + Date.now().toString(36); } };
const finite = d => [d.x, d.y, d.z, d.yaw, d.pitch].every(Number.isFinite);

export class Multiplayer {
  constructor(g) {
    this.g = g; this.coop = false; this.isHost = false; this.peer = null; this.hostConn = null;
    this.conns = new Map(); this.remotes = new Map();
    this.name = ''; this.room = ''; this.alive = true; this.spectating = false; this.follow = null;
    this.sendT = 0; this.wipeT = 0; this.seed = null;
    this.sess = 0; this.timer = 0; this.key = newKey(); this.ghosts = new Map(); this.keys = new Map(); this.backAt = 0; this.backTimer = 0; this.pulse = null;
    this.share = new NetworkWorld(g);
    this.ui();
    addEventListener('beforeunload', () => { this.relay?.close(); this.hostConn?.relay && this.hostConn.close(); this.peer?.destroy(); });
    document.addEventListener('visibilitychange', () => this.keepAlive());
  }

  ui() {
    const lobby = $('lobby');
    for (const ev of ['keydown', 'keyup']) lobby.addEventListener(ev, e => e.stopPropagation());
    // Going aboard, alone or together, is investigation.js's business: there may be something to sign first
    $('lb-coop').onclick = () => { $('lb-modes').style.display = 'none'; $('lb-panel').style.display = 'block'; this.desk(); $('lb-name').focus(); };
    $('lb-host').onclick = () => this.hostGame(); $('lb-join').onclick = () => this.joinGame($('lb-room').value);
    $('lb-copy').onclick = async () => { try { await navigator.clipboard.writeText(this.room); $('lb-copy').textContent = 'COPIED'; } catch { $('lb-copy').textContent = 'SELECT IT'; } setTimeout(() => { $('lb-copy').textContent = 'COPY'; }, 1600); };
    try { $('lb-name').value = localStorage.getItem('halcyon.name') || ''; } catch { /* private window */ }
    addEventListener('mousedown', e => { if (this.spectating && !this.g.stopped && e.target.tagName !== 'BUTTON') this.nextTarget(); });
  }
  sign() { const n = clean($('lb-name').value); try { localStorage.setItem('halcyon.name', n); } catch { /* private window */ } return n; }
  status(t) { $('lb-status').textContent = t; }
  /** The booking desk: a form until there is a room, and then the room. */
  desk() { const on = this.coop; $('lb-join-box').style.display = on ? 'none' : ''; $('lb-code').style.display = on ? 'flex' : 'none'; $('lb-code').querySelector('b').textContent = this.room; $('lb-players').style.display = on ? '' : 'none'; $('lb-enter').style.display = on ? 'block' : 'none'; $('lb-back').textContent = on ? 'LEAVE THE ROOM' : 'BACK'; $('lb-sea').style.display = on && !this.isHost ? 'none' : ''; $('lb-blurb').style.display = $('lb-sea').style.display; }
  /** Everybody in the room, you first. */
  people() {
    const out = []; if (!this.coop) return out; out.push({ id: this.peer?.id, name: this.name, you: true, alive: this.alive, away: this.g.inLobby, host: this.isHost, hold: null });
    for (const r of this.remotes.values()) out.push({ id: r.id, name: r.name, alive: r.alive, away: !!r.away, host: r.id === this.room, hold: r.holding }); return out;
  }
  roster() {
    const ui = this.g.ui; this.desk(); if (!ui) return; const all = this.people(), lamp = p => !p.alive ? 'bad' : p.away ? 'wait' : 'on';
    ui.berths(all.map(p => ({ name: p.name, you: p.you, lamp: lamp(p), state: (p.host ? 'HOST, ' : '') + (!p.alive ? 'LOST' : p.away ? 'ON THE QUAY' : 'ABOARD') })), MAX);
    const watching = this.spectating ? (this.follow ? `WATCHING ${this.follow.name}${this.remotes.size > 1 ? ' (CLICK FOR THE NEXT)' : ''}` : 'NO SIGNAL') : '';
    ui.crew(this.room, this.coop ? all.filter(p => !p.you || this.spectating).map(p => ({ name: p.you ? watching : p.name, lamp: lamp(p), doing: !p.alive && !p.you ? 'LOST' : p.away ? 'ON THE QUAY' : p.hold ? ui.doing?.(p.hold[0]) : '' })) : null);
  }
  lockButtons(on) { for (const id of ['lb-host', 'lb-join']) $(id).disabled = on; }

  arm(ms = TIMEOUT, late = () => { const st = this.lastIce || 'unknown', reason = ICE_STATE[st] || st; this.fail(`CONNECTION FAILED (${reason.toUpperCase()})`); }) { this.disarm(); this.lastIce = 'new'; this.timer = setTimeout(late, ms); }
  disarm() { clearTimeout(this.timer); this.timer = 0; }
  fail(msg) {
    this.disarm();
    if (this.coop) return this.endCoop(msg);
    this.sess++; this.relay?.close(); this.relay = null; this.relaying = false;
    this.hostConn?.close(); this.hostConn = null; this.peer?.destroy(); this.peer = null;
    this.conns.clear(); this.isHost = false; this.lockButtons(false); this.status(msg); this.desk();
  }

  async hostGame(tries = 0) {
    this.name = this.sign(); this.lockButtons(true); this.status('CREATING ROOM...'); const s = ++this.sess, room = code();
    try { await loadPeer(); } catch { return s === this.sess && this.hostByRelay(room, s, 'PEERJS FAILED TO LOAD — CHECK YOUR INTERNET'); } if (s !== this.sess) return;
    const peer = this.peer = new Peer(room, peerOptions()), mine = () => s === this.sess && this.peer === peer;
    this.arm(TIMEOUT, () => this.hostByRelay(room, s, 'CANNOT REACH SIGNALING SERVER'));
    peer.on('open', id => { if (mine() && !this.coop) { this.keepRoom(id, s); this.opened(id); } });
    peer.on('connection', conn => {
      if (ICE_DEBUG) conn.on('iceStateChanged', st => { this.lastIce = st; iceLog(`HOST↔${conn.peer}`, st); });
      this.acceptClient(conn, s);
    });
    peer.on('disconnected', () => {
      if (!mine() || peer.destroyed) return;
      if (!this.coop) return this.hostByRelay(room, s, errText({ type: 'disconnected' }));
      this.status('SIGNALING LOST, RECONNECTING...'); peer.reconnect();
    });
    peer.on('close', () => { if (mine()) this.fail('ROOM CLOSED'); });
    peer.on('error', e => {
      if (!mine()) return;
      if (e.type === 'unavailable-id' && tries < ID_RETRIES) {
        this.sess++; this.disarm(); peer.destroy(); this.peer = null;
        return this.hostGame(tries + 1);
      }
      if (this.coop) { this.status(errText(e)); return; }
      this.hostByRelay(room, s, errText(e));
    });
  }
  /** The room is open. Whoever comes in, by whichever door, comes in the same way. */
  opened(id) {
    this.disarm(); this.room = id;
    this.coop = true; this.isHost = true; this.alive = true; this.company(true);
    this.share.attach(); this.share.host = true; this.ghosts.clear(); this.keys.clear(); this.g.monster.strangers?.();
    this.seed = newSeed(); this.g.level = -1; this.g.newLevel(this.seed);
    this.status(`Give the room ID to up to ${MAX - 1} others, wherever they are. They can join after you have gone aboard.`); this.roster(); $('lb-enter').focus();
  }
  /** The other door, for anybody who can't be reached directly (relay.js). It is open as long as the room is. */
  keepRoom(room, s, ready) { if (canRelay()) this.relay = new RelayRoom(room, link => { iceLog(`HOST↔${link.peer}`, 'relay'); s === this.sess ? this.acceptClient(link, s) : link.close(); }, { ready }); }
  /** There is no meeting place tonight. The relay will do for everybody. */
  hostByRelay(room, s, why) {
    if (s !== this.sess || this.relay) return; if (!canRelay()) return this.fail(why);
    const old = this.peer; this.peer = stand(room); old?.destroy(); this.status('CREATING ROOM ANOTHER WAY...'); this.arm(RELAY_FOR, () => this.fail(why));
    this.keepRoom(room, s, () => { if (s === this.sess && !this.coop) this.opened(room); });
  }

  acceptClient(conn, s) {
    conn.on('open', () => {
      if (s !== this.sess) return conn.close();
      const old = this.conns.get(conn.peer); if (old && old !== conn) { this.dropClient(conn.peer, old); old.close(); }     // back before we had noticed they were gone
      if (this.conns.size >= MAX - 1) { conn.send({ t: 'full' }); setTimeout(() => conn.close(), 300); return; }
      this.conns.set(conn.peer, conn);
    });
    conn.on('data', d => { if (s === this.sess) this.receive(d, conn); });
    conn.on('close', () => { if (s === this.sess) this.dropClient(conn.peer, conn); });
    conn.on('error', () => { if (s === this.sess) this.dropClient(conn.peer, conn); });
  }

  async joinGame(raw) {
    const room = String(raw || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (room.length < 5 || room.length > 6) return this.status('ENTER THE 5–6 CHARACTER ROOM ID');
    this.name = this.sign(); this.room = room; this.lockButtons(true); const s = ++this.sess; this.relaying = false; this.redials = 0;
    this.status('CONNECTING...'); if (ONLY_RELAY) return this.goRound(room, s, 'THE RELAY CANNOT BE REACHED');
    try { await loadPeer(); } catch { return s === this.sess && this.goRound(room, s, 'PEERJS FAILED TO LOAD — CHECK YOUR INTERNET'); } if (s !== this.sess) return;
    const peer = this.peer = new Peer(peerOptions()), mine = () => s === this.sess && this.peer === peer;
    this.arm(TIMEOUT, () => this.goRound(room, s, 'CANNOT REACH SIGNALING SERVER'));
    peer.on('open', () => {
      if (!mine() || this.coop || this.relaying) return;
      this.status(`CONNECTING TO ROOM ${room}...`); this.arm(DIRECT_FOR, () => this.goRound(room, s, `CONNECTION FAILED (${(ICE_STATE[this.lastIce] || this.lastIce).toUpperCase()})`));
      this.dial(peer, room, s);
    });
    peer.on('disconnected', () => {
      if (!mine() || peer.destroyed) return;
      if (this.hostConn?.open || this.backAt) peer.reconnect();
      else this.goRound(room, s, errText({ type: 'disconnected' }));
    });
    peer.on('close', () => { if (mine()) this.fail('CONNECTION CLOSED'); });
    peer.on('error', e => {
      if (!mine() || this.backAt || this.relaying) return;        // still trying to get back in, or not coming this way at all
      if (this.coop && this.hostConn?.open) { this.g.say(errText(e), 2500); return; }
      this.goRound(room, s, errText(e));
    });
  }
  /** The direct way is shut. Go round by the relay; why is what to say if that is shut as well. */
  goRound(room, s, why) {
    if (s !== this.sess || this.coop || this.relaying) return; if (!canRelay()) return this.fail(why);
    this.relaying = true; if (!this.peer?.id) { const old = this.peer; this.peer = stand('r' + newKey()); old?.destroy(); }
    this.status('NO DIRECT WAY THROUGH. GOING BY RELAY...'); this.arm(RELAY_FOR, () => this.fail(why)); this.dial(this.peer, room, s, true, why);
  }

  dial(peer, room, s, relay = false, why = '') {
    const old = this.hostConn, conn = this.hostConn = relay ? dialRelay(room, peer.id) : peer.connect(room, { reliable: true }), mine = () => s === this.sess && this.hostConn === conn; if (old && old !== conn) old.close();
    if (!relay) conn.on('iceStateChanged', st => { this.lastIce = st; if (ICE_DEBUG) iceLog(`CLIENT↔${room}`, st); if (st === 'failed' && mine() && !conn.open) this.goRound(room, s, `CONNECTION FAILED (${ICE_STATE.failed})`); });
    conn.on('open', () => {
      if (!mine()) return; this.arm(TIMEOUT); if (this.coop) this.disarm();
      this.status(`CONNECTED — SYNCING WITH ROOM ${room}...`);
      conn.send({ t: 'hello', name: this.name, key: this.key });
    });
    conn.on('data', d => { if (mine()) this.receive(d, conn); });
    conn.on('close', () => { if (mine()) this.coop ? this.lostHost(s) : relay || conn.open ? this.fail('HOST CLOSED THE CONNECTION') : this.goRound(room, s, 'HOST CLOSED THE CONNECTION'); });
    conn.on('error', e => { if (mine()) this.coop ? this.lostHost(s) : relay ? this.fail(e.type === 'peer-unavailable' ? ERR['peer-unavailable'] : why) : this.goRound(room, s, errText(e)); });
  }
  /** The line went dead. Keep dialling for a while before giving the evening up. */
  lostHost(s) {
    if (!this.backAt) { this.backAt = performance.now(); this.g.warn('CONNECTION LOST — TRYING TO GET BACK', 4000); }
    if (performance.now() - this.backAt > BACK_FOR) { this.backAt = 0; return this.fail('HOST DISCONNECTED'); }
    clearTimeout(this.backTimer);
    this.backTimer = setTimeout(() => {
      if (s !== this.sess || !this.backAt) return; const p = this.peer; if (!p || p.destroyed) return this.fail('HOST DISCONNECTED');
      const round = canRelay() && (this.relaying || !p.connect || this.redials++ % 2 === 1);           // the way that worked, or each in turn
      if (round) this.dial(p, this.room, s, true); else if (p.disconnected) p.reconnect(); else this.dial(p, this.room, s);
      this.backTimer = setTimeout(() => { if (s === this.sess && this.backAt) this.lostHost(s); }, round ? 9000 : 5000);
    }, 1200);
  }
  /** Is anybody running this page's clock? A hidden tab stops drawing, and the host must not stop with it. */
  keepAlive() {
    const need = this.coop && document.hidden;
    if (!need) { this.pulse?.terminate(); this.pulse = null; return; }
    if (this.pulse || typeof Worker === 'undefined') return;
    try {
      const url = URL.createObjectURL(new Blob(['setInterval(()=>postMessage(0),33)'], { type: 'text/javascript' }));
      this.pulse = new Worker(url); URL.revokeObjectURL(url); let last = performance.now();
      this.pulse.onmessage = () => { const now = performance.now(), dt = Math.min(.1, (now - last) / 1000); last = now; if (document.hidden) this.g.simulate?.(dt); };
    } catch { this.pulse = null; }
  }

  dropClient(id, conn) {
    if (!this.conns.has(id) || conn && this.conns.get(id) !== conn) return;
    const r = this.remotes.get(id), key = this.keys.get(id); this.keys.delete(id);
    if (r && key) { this.ghosts.set(key, { id, alive: r.alive, t: performance.now() }); if (this.ghosts.size > 8) this.ghosts.delete(this.ghosts.keys().next().value); }
    this.g.monster.gone?.(id, !!key);
    this.conns.delete(id); this.removeRemote(id); this.broadcast({ t: 'leave', id });
  }
  endCoop(msg) {
    if (!this.coop) return;
    this.disarm(); this.sess++; this.backAt = 0; clearTimeout(this.backTimer); this.ghosts.clear(); this.keys.clear();
    const wasDead = !this.alive;
    this.coop = false; this.isHost = false; this.spectating = false; this.follow = null; this.alive = true;
    this.share.detach();
    for (const id of [...this.remotes.keys()]) this.removeRemote(id); this.company(false);
    this.relay?.close(); this.relay = null; this.relaying = false; const line = this.hostConn; this.hostConn = null; line?.close(); this.conns.clear(); this.peer?.destroy(); this.peer = null; this.keepAlive();
    this.g.monster.strangers?.();                                  // other people's habits stay in their room
    this.lockButtons(false); this.status(msg); this.roster();
    if (wasDead) this.g.respawn();
    this.g.say(msg, 2500);
  }

  broadcast(msg, except) { for (const c of this.conns.values()) if (c !== except && c.open) c.send(msg); }
  emit(msg) { if (this.isHost) this.broadcast(msg); else if (this.hostConn?.open) this.hostConn.send(msg); }
  /** Host: something for one player only. */
  tell(id, msg) { const c = this.conns.get(id); if (this.isHost && c?.open) c.send(msg); }
  addRemote(id, name, alive = true) {
    if (this.remotes.has(id) || id === this.peer?.id || this.remotes.size >= MAX - 1) return;
    const r = new RemotePlayer(this.g.scene, id, clean(name)); r.alive = alive; r.flashOn = true;
    this.remotes.set(id, r); this.roster();
  }
  removeRemote(id) {
    const r = this.remotes.get(id); if (!r) return;
    r.dispose(); this.remotes.delete(id);
    if (this.follow === r) this.follow = null;
    this.roster();
  }
  /** Everybody's torch, hung up ready. It is done while you are still at the desk. */
  company(on) { crewLights(this.g.scene, on ? MAX - 1 : 0); this.g.warm(); }
  setAlive(id, alive) { const r = this.remotes.get(id); if (r) { r.alive = alive; this.roster(); } }

  _applyRemoteState(r, d) {
    if (!r) return;
    r.push(d);
    r.battery = Number.isFinite(d.b) ? d.b : r.battery; r.winding = !!d.w; const was = (r.away ? 1 : 0) + (r.holding?.[0] || ''); r.away = !!d.a;
    r.holding = Array.isArray(d.h) && typeof d.h[0] === 'string' && Number.isInteger(d.h[1]) && Number.isFinite(d.h[2]) ? d.h : null;
    if ((r.away ? 1 : 0) + (r.holding?.[0] || '') !== was) this.roster();
    if (d.f !== undefined) {
      r.flashOn = !!d.f;
      r.spot.visible = r.flashOn;                 // the cone and the lens. The light itself is only ever turned down to nothing (remote-player.js)
    }
  }

  receive(d, conn) {
    if (!d || typeof d.t !== 'string') return;
    if (this.isHost) {
      const id = conn.peer;
      if (d.t !== 'hello' && !this.remotes.has(id)) return;
      switch (d.t) {
        case 'hello': {
          if (!this.conns.has(id) || this.remotes.has(id)) return;
          const players = [{ id: this.peer.id, name: this.name, alive: this.alive }];
          for (const r of this.remotes.values()) players.push({ id: r.id, name: r.name, alive: r.alive });
          const key = typeof d.key === 'string' ? d.key.slice(0, 64) : '', back = key && this.ghosts.get(key), known = back && performance.now() - back.t < GHOST_FOR ? back : null, alive = known ? known.alive : true;
          if (key) { this.ghosts.delete(key); this.keys.set(id, key); }
          conn.send({ t: 'welcome', seed: this.seed, level: this.g.level, players, alive, dark: this.g.dark, mission: this.g.missionState?.() });
          this.addRemote(id, d.name, alive); if (known) this.g.monster.renamed?.(known.id, id);
          this.broadcast({ t: 'join', id, name: clean(d.name), alive }, conn);
          if (this.g.monster) this.g.monster.fullT = 0;
          this.share.emitMonster(true); // Send full initial trail + broken lights to new joiner
          this.g.say(clean(d.name) + (known ? ' CAME BACK' : ' JOINED'), 1800);
          break;
        }
        case 's':
          if (finite(d)) {
            this._applyRemoteState(this.remotes.get(id), d);
            this.broadcast({ t: 's', id, x: d.x, y: d.y, z: d.z, yaw: d.yaw, pitch: d.pitch, f: d.f ? 1 : 0, ct: d.ct, h: d.h, a: d.a ? 1 : undefined }, conn);
          }
          break;
        case 'monster-flash':
          if (this.conns.get(id) === conn) this.g.monster?.acceptFlash?.(id, d, true);
          break;
        case 'player-death': case 'player-alive':
          this.setAlive(id, d.t === 'player-alive'); this.broadcast({ t: d.t, id }, conn); break;
        case 'world-event':
          if (d.e === 'escape') this.escape();
          else if (d.e === 'power') this.share.world('power');
          else if (d.e === 'noise' && Number.isFinite(d.x) && Number.isFinite(d.z)) { const k = String(d.kind).slice(0, 12); this.g.monster.hear?.(k, d.x, d.z, this.g.loudness(k), id); }
          else if (d.e === 'inv-event') this.g.invRequest?.(d, id);
          break;
        case 'escape': this.escape(); break;
      }
      return;
    }
    switch (d.t) {
      case 'welcome':
        this.disarm(); { const again = this.coop && this.backAt > 0, same = again && d.seed === this.seed && d.level === this.g.level; if (this.coop && !again) break;
          this.backAt = 0; clearTimeout(this.backTimer); this.coop = true;
          if (!again) { this.alive = true; this.company(true); this.g.monster.strangers?.(); }
          this.share.attach(); this.share.host = false; this.g.monster.remoteEpoch = null;
          const here = new Set((d.players || []).map(p => p.id)); for (const id of [...this.remotes.keys()]) if (!here.has(id)) this.removeRemote(id);
          for (const p of d.players || []) { this.addRemote(p.id, p.name, p.alive !== false); this.setAlive(p.id, p.alive !== false); }
          if (!same) this.startLevel(d.seed, d.level);
          this.g.applyMission?.(d.mission); if (d.dark) this.g.blackout(true); else if (this.g.dark) this.g.powerOn(true);
          if (again) this.g.say('BACK ABOARD', 2200);
          // The deck was started again while they were away, or they were already lost on it
          if (d.alive === false && this.alive && !this.g.dead) { this.alive = false; this.g.dead = true; this.spectate(); }
        }
        this.status(`You are booked in${this.hostConn?.relay ? ', by relay' : ''}. Go aboard when you are ready.`); this.roster(); if (this.g.inLobby) $('lb-enter').focus();
        break;
      case 'mission': this.g.applyMission?.(d.s); break;
      case 'caught': if (d.lv === this.g.level) this.g.monster.seized(d.c); break;
      case 'join': this.addRemote(d.id, d.name, d.alive !== false); this.g.say(clean(d.name) + ' JOINED', 1800); break;
      case 'leave': this.removeRemote(d.id); break;
      case 's': if (finite(d)) this._applyRemoteState(this.remotes.get(d.id), d); break;
      case 'player-death': case 'player-alive': this.setAlive(d.id, d.t === 'player-alive'); break;
      case 'escape': if (Number.isInteger(d.seed) && Number.isInteger(d.level)) this.startLevel(d.seed, d.level); break;
      case 'monster-state': case 'world-event': this.share.receive(d); break;
      case 'full': this.fail(`CONNECTION FAILED: ROOM FULL (${MAX}/${MAX})`); break;
    }
  }

  escape() {
    if (!this.isHost) return this.emit({ t: 'world-event', e: 'escape' });
    const seed = newSeed(), level = this.g.level + 1;
    this.share.world('level', { seed, level });
    this.startLevel(seed, level);
  }
  startLevel(seed, level) {
    const g = this.g;
    this.seed = seed; this.spectating = false; this.wipeT = 0;
    if (this.follow) this.follow.hidden = false;
    this.follow = null;
    for (const r of this.remotes.values()) { r.lift?.(); r.alive = true; r.hidden = false; r.buf.length = 0; }
    g.level = level - 1;
    if (g.dead) g.respawn(seed); else g.newLevel(seed);
    if (!this.alive) { this.alive = true; this.emit({ t: 'player-alive', id: this.peer?.id }); }
    this.roster();
  }
  die() {
    if (!this.alive) return;
    this.alive = false; this.emit({ t: 'player-death', id: this.peer?.id }); this.roster();
  }
  spectate() { this.spectating = true; this.nextTarget(); }
  nextTarget() {
    const alive = [...this.remotes.values()].filter(r => r.alive);
    if (this.follow) this.follow.hidden = false;
    const i = alive.indexOf(this.follow);
    this.follow = alive.length ? alive[(i + 1) % alive.length] : null;
    if (this.follow) this.follow.hidden = true;
    this.roster();
  }

  update(dt) {
    if (!this.coop) return;
    for (const r of this.remotes.values()) r.update();
    const cam = this.g.camera;
    if ((this.sendT -= dt) <= 0) {
      this.sendT = SEND;
      if (this.alive && !this.g.dead) {
        const hold = this.g.holdingNow?.();
        E.setFromQuaternion(cam.quaternion);
        this.emit({
          t: 's', id: this.peer?.id,
          x: cam.position.x, y: cam.position.y, z: cam.position.z,
          yaw: E.y, pitch: E.x,
          f: (this.g.flash?.on && !this.g.dark) ? 1 : 0,
          ct: Math.round(performance.now()), b: +(this.g.flash?.battery ?? 1).toFixed(2), w: this.g.player.winding ? 1 : undefined, a: this.g.inLobby ? 1 : undefined, h: hold || undefined
        });
      }
    }
    if (this.spectating) {
      if (this.follow && !this.follow.alive) { if (this.follow.dying) this.linger = 1.4; else if ((this.linger = (this.linger || 0) - dt) <= 0) { this.follow.hidden = false; this.follow = null; } }        // you stay with them to the end of it, and a moment after
      if (!this.follow && [...this.remotes.values()].some(r => r.alive)) this.nextTarget();
      if (this.follow) { cam.position.copy(this.follow.pos); const q = this.follow.dying; if (q) E.set(q.pitch, q.yaw, q.roll); else E.set(this.follow.pitch, this.follow.yaw, 0); cam.quaternion.setFromEuler(E); }
      if (this.isHost && ![...this.remotes.values()].some(r => r.alive)) {
        if (this.g.jumpscare?.active) this.wipeT = 0; else if ((this.wipeT += dt) > WIPE_DELAY) this.escape();                                  // not before it has finished with the last of you
      } else this.wipeT = 0;
    }
  }
}
