// ═══════════════════════════════════════════════════════════════════════════════
// When two players can't reach each other directly.
//
// Some routers, and most mobile networks, will not let a stranger's packets in, and then a direct
// line can't be made however long you try. Everybody can still open a web page, so the room is also
// kept open on a few free public message boards (MQTT brokers, over a secure web socket), and what
// the game would have said directly is pinned up there instead. There is no server of ours in it.
//
// The boards are public. Everything is encrypted with a key made from the room ID, and the room's
// name on the board is made from it too, so what anybody else sees is noise on a meaningless topic.
//
// A Link has the same few methods as a PeerJS connection (peer, open, on, send, close), so
// multiplayer.js doesn't need to know which of the two it has been given.
// ═══════════════════════════════════════════════════════════════════════════════

/** Any one of them is enough. They are free and promise nothing, which is why there are three. */
export const BROKERS = ['wss://broker.emqx.io:8084/mqtt', 'wss://broker.hivemq.com:8884/mqtt', 'wss://test.mosquitto.org:8081/mqtt'];
const FLUSH = 50, BEAT = 1500, GONE = 15000, GAP = 250, KEEP = 3000, DIAL = 12000, ANSWER = 7000, CHOKED = 1 << 17;
const text = new TextEncoder(), plain = new TextDecoder(), now = () => performance.now();
const rid = () => Array.from(crypto.getRandomValues(new Uint8Array(9)), b => b.toString(36).padStart(2, '0')).join('');
/** Needs a secure page (https, or this machine): browsers don't give out encryption anywhere else. */
export const canRelay = () => typeof WebSocket !== 'undefined' && !!globalThis.crypto?.subtle;

class Bell {
  constructor() { this.told = {}; }
  on(e, f) { (this.told[e] ||= []).push(f); return this; }
  ring(e, v) { for (const f of this.told[e] || []) f(v); }
}

// ─── MQTT 3.1.1, the five words of it that are needed ───────────────────────────
const str = s => { const b = text.encode(s); return [b.length >> 8, b.length & 255, ...b]; };
export function packet(type, head, body = new Uint8Array()) {
  let n = head.length + body.length; const len = []; do { let b = n % 128; n = n / 128 | 0; if (n) b |= 128; len.push(b); } while (n);
  const out = new Uint8Array(1 + len.length + head.length + body.length); out[0] = type; out.set(len, 1); out.set(head, 1 + len.length); out.set(body, 1 + len.length + head.length); return out;
}
/** Takes whole packets off the front of buf. → [[type, bytes], …], and what is left over. */
export function unpack(buf) {
  const out = []; let at = 0;
  while (buf.length - at >= 2) {
    let n = 0, m = 1, i = at + 1, b; do { if (i >= buf.length) return [out, buf.slice(at)]; if (i > at + 4) throw new Error('not MQTT'); b = buf[i++]; n += (b & 127) * m; m *= 128; } while (b & 128);
    if (i + n > buf.length) break; out.push([buf[at], buf.subarray(i, i + n)]); at = i + n;
  }
  return [out, buf.slice(at)];
}
export class Broker {
  constructor(url, topic, { ready, heard, lost }) {
    this.open = false; this.left = new Uint8Array(); this.gone = false; const drop = () => { if (this.gone) return; this.gone = true; this.open = false; clearInterval(this.beat); try { ws.close(); } catch { /* it never opened */ } lost?.(); };
    let ws; try { ws = this.ws = new WebSocket(url, 'mqtt'); } catch { this.gone = true; setTimeout(() => lost?.(), 0); return; } ws.binaryType = 'arraybuffer';
    ws.onopen = () => ws.send(packet(0x10, [...str('MQTT'), 4, 2, 0, 120, ...str('h' + rid())]));
    ws.onclose = ws.onerror = drop;
    ws.onmessage = e => {
      const b = new Uint8Array(e.data), all = new Uint8Array(this.left.length + b.length); all.set(this.left); all.set(b, this.left.length); let got; try { [got, this.left] = unpack(all); } catch { return drop(); }
      for (const [type, d] of got) {
        if (type >> 4 === 2) { if (d[1]) return drop(); ws.send(packet(0x82, [0, 1, ...str(topic), 0])); }
        else if (type >> 4 === 9) { if (d[2] === 128) return drop(); this.open = true; this.beat = setInterval(() => this.put(packet(0xC0, [])), 25000); ready?.(); }
        else if (type >> 4 === 3) { const n = d[0] << 8 | d[1]; heard(d.slice(2 + n + (type & 6 ? 2 : 0))); }
      }
    };
    this.drop = drop;
  }
  put(b) { if (this.open && this.ws.readyState === 1) this.ws.send(b); }
  publish(topic, bytes) { this.put(packet(0x30, str(topic), bytes)); }
  get choked() { return (this.ws?.bufferedAmount || 0) > CHOKED; }
  close() { this.drop?.(); }
}

// ─── who may read it ────────────────────────────────────────────────────────────
const keys = new Map();
/** The room ID, stretched into a key and the name of a topic. */
export function secretOf(room) {
  if (!keys.has(room)) keys.set(room, (async () => {
    const base = await crypto.subtle.importKey('raw', text.encode(room), 'PBKDF2', false, ['deriveBits']), bits = new Uint8Array(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: text.encode('m/f halcyon'), iterations: 100000 }, base, 352));
    return { key: await crypto.subtle.importKey('raw', bits.slice(0, 32), 'AES-GCM', false, ['encrypt', 'decrypt']), topic: 'mfh/' + Array.from(bits.slice(32), b => b.toString(16).padStart(2, '0')).join('') };
  })());
  return keys.get(room);
}
export async function seal(key, v) { const iv = crypto.getRandomValues(new Uint8Array(12)), c = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, text.encode(JSON.stringify(v)))), out = new Uint8Array(12 + c.length); out.set(iv); out.set(c, 12); return out; }
/** null for anything that wasn't written by somebody with the room ID. */
export async function unseal(key, b) { try { return JSON.parse(plain.decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b.slice(0, 12) }, key, b.slice(12)))); } catch { return null; } }

// ─── a line made of notes ───────────────────────────────────────────────────────
/**
 * The boards may lose a note or hand two over in the wrong order, and the game was written for a line
 * that does neither. So notes are numbered, kept until the other end has them, and asked for again.
 * post(note) pins one up. Nothing in here knows about sockets: the tests lose the notes on purpose.
 */
export class Link extends Bell {
  constructor(peer, sid, post, { choked = () => false, clock = now } = {}) {
    super(); this.peer = peer; this.sid = sid; this.post = post; this.choked = choked; this.clock = clock; this.relay = true; this.open = false; this.shut = false;
    this.out = []; this.sent = new Map(); this.n = 0; this.want = 0; this.early = new Map(); this.heard = this.flushed = clock(); this.hole = 0; this.top = 0;
  }
  start() { if (this.open || this.shut) return; this.open = true; this.heard = this.clock(); this.ring('open'); this.timer = setInterval(() => this.tick(), FLUSH); this.timer.unref?.(); }
  send(m) {
    if (!this.open) return;
    // Where somebody was a moment ago is of no use once you know where they are
    if (m.t === 's') { const i = this.out.findIndex(q => q.t === 's' && q.id === m.id); if (i >= 0) this.out.splice(i, 1); }
    this.out.push(m); if (this.clock() - this.flushed >= FLUSH) this.flush();
  }
  flush() {
    if (!this.out.length || this.choked()) return; this.flushed = this.clock(); const m = this.out; this.out = [];
    this.sent.set(this.n, m); this.post({ s: this.sid, k: 'm', n: this.n++, a: this.want, m }); if (this.sent.size > KEEP) this.close();
  }
  tick() {
    const t = this.clock(); if (t - this.heard > GONE) return this.close(true); this.flush(); if (this.shut) return;
    if (t - this.flushed > BEAT) { this.flushed = t; this.post({ s: this.sid, k: 'b', n: this.n, a: this.want }); }
    if (this.want >= this.top) this.hole = 0; else if (!this.hole) this.hole = t; else if (t - this.hole > GAP) { this.hole = t + GAP; this.post({ s: this.sid, k: 'again', a: this.want, has: [...this.early.keys()].slice(0, 200) }); }
  }
  /** A note from the other end. */
  take(q) {
    if (this.shut || q.s !== this.sid) return; this.heard = this.clock();
    if (Number.isInteger(q.a)) for (const n of this.sent.keys()) { if (n >= q.a) break; this.sent.delete(n); }
    if (q.k === 'bye') return this.close(true);
    if (q.k === 'again') { const has = new Set(q.has); let i = 0; for (const [n, m] of this.sent) if (!has.has(n)) { this.post({ s: this.sid, k: 'm', n, a: this.want, m }); if (++i > 60) break; } return; }
    if (!Number.isInteger(q.n)) return; this.top = Math.max(this.top, q.k === 'm' ? q.n + 1 : q.n);
    if (q.k !== 'm' || q.n < this.want || !Array.isArray(q.m)) return; this.early.set(q.n, q.m);
    while (!this.shut && this.early.has(this.want)) { const m = this.early.get(this.want); this.early.delete(this.want++); for (const d of m) this.ring('data', d); }
  }
  close(quiet) { if (this.shut) return; if (this.open && !quiet) { this.flush(); this.post({ s: this.sid, k: 'bye' }); } this.shut = true; this.open = false; clearInterval(this.timer); this.ring('close'); }
}

/** The host's end: the room, kept open on every board there is. onlink(link) for everybody who turns up. */
export class RelayRoom {
  constructor(room, onlink, { ready, brokers = BROKERS } = {}) { this.links = new Map(); this.on = new Set(); this.shut = false; this.onlink = onlink; this.ready = ready; this.go(room, brokers); }
  async go(room, brokers) { try { this.S = await secretOf(room); } catch { return; } for (const u of brokers) this.keep(u, 1500); }
  keep(url, wait) {
    if (this.shut) return; let b; const t = now();
    b = new Broker(url, this.S.topic + '/h', { ready: () => { this.on.add(b); if (this.shut) return b.close(); this.ready?.(); this.ready = null; }, heard: d => this.hear(b, d), lost: () => { this.on.delete(b); for (const l of this.links.values()) if (l.board === b) l.close(true); if (!this.shut) setTimeout(() => this.keep(url, now() - t > 60000 ? 1500 : Math.min(60000, wait * 2)), wait); } });
    this.on.add(b);
  }
  async hear(b, bytes) {
    const q = await unseal(this.S.key, bytes); if (!q || this.shut || typeof q.s !== 'string') return; let l = this.links.get(q.s);
    if (q.k === 'hi') {
      if (typeof q.id !== 'string' || !q.id || q.id.length > 64) return; const to = `${this.S.topic}/c/${q.s}`;
      if (!l) { if (this.links.size > 12) return; l = new Link(q.id, q.s, async v => b.publish(to, await seal(this.S.key, v)), { choked: () => b.choked }); l.board = b; this.links.set(q.s, l); l.on('close', () => setTimeout(() => this.links.delete(q.s), 5000)); this.onlink(l); l.start(); }
      if (l.board === b && !l.shut) l.post({ s: q.s, k: 'ok' });                       // a second knock means they didn't hear the first answer
      return;
    }
    l?.take(q);
  }
  close() { if (this.shut) return; for (const l of this.links.values()) l.close(); this.shut = true; setTimeout(() => { for (const b of this.on) b.close(); }, 400); }
}

/** A player's end. It knocks on every board at once and keeps whichever answers. → a Link, not open yet. */
export function dialRelay(room, id, { brokers = BROKERS, patience = DIAL } = {}) {
  const sid = rid(), boards = []; let board = null, S = null, reached = false; const end = keep => { clearInterval(knock); clearTimeout(late); for (const b of boards) if (b !== keep) b.close(); };
  const l = new Link(room, sid, async v => { const b = board; if (b) b.publish(S.topic + '/h', await seal(S.key, v)); }, { choked: () => !!board?.choked });
  const hi = async () => { if (board || l.shut || !S) return; const d = await seal(S.key, { s: sid, k: 'hi', id }); for (const b of boards) b.publish(S.topic + '/h', d); };
  const no = type => { if (l.open || l.shut) return; l.shut = true; end(); l.ring('error', { type }); }, knock = setInterval(hi, 1000); let late = setTimeout(() => no('relay'), patience);          // nobody can be reached; or a board can, and there is no such room on it
  l.on('close', () => setTimeout(end, 400));
  secretOf(room).then(v => {
    S = v; if (l.shut) return; let down = 0;
    for (const u of brokers) { const b = new Broker(u, `${S.topic}/c/${sid}`, { ready: () => { if (!reached) { reached = true; clearTimeout(late); late = setTimeout(() => no('peer-unavailable'), ANSWER); } hi(); }, lost: () => { if (b === board) l.close(true); else if (!board && ++down === brokers.length) no('relay'); }, heard: async d => { const q = await unseal(S.key, d); if (!q || q.s !== sid || l.shut) return; if (q.k === 'ok') { if (!board) { board = b; l.board = b; end(b); l.start(); } return; } if (b === board) l.take(q); } }); boards.push(b); }
  }, () => no('relay'));
  return l;
}
