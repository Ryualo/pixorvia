// ═══════════════════════════════════════════════════════════════════════════════
// Everything you read that isn't in the picture: the viewfinder's own markings, what comes off the
// teleprinter, the logbook, the panels, and which of them has the keyboard.
//
// It draws what it is given (investigation.js) and decides nothing about the night. Whatever it is
// told twice it draws once: most of these are asked for sixty times a second.
// ═══════════════════════════════════════════════════════════════════════════════
import { BRIEFING, EVIDENCE, QUESTIONS, PEOPLE, PAPER, CALLS, ENDING } from './story.js';
import { STRANDS, SEAS, NIGHTS, PAPERS } from './crossing.js';
import { still } from './stills.js';
import { PRESETS } from './settings.js';
import { Practice } from './breathing.js';

const $ = id => document.getElementById(id), esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const shown = id => { const e = $(id); return !!e && !e.classList.contains('hidden'); };
export const clockOf = s => `${s / 60 | 0}:${String(s % 60 | 0).padStart(2, '0')}`;
const TABS = [['assignment', 'ASSIGNMENT'], ['evidence', 'EVIDENCE'], ['recordings', 'RECORDINGS'], ['papers', 'PAPERS'], ['people', 'PEOPLE'], ['questions', 'QUESTIONS'], ['crossings', 'CROSSINGS'], ['endings', 'ENDINGS']];
const TIDES = { office: 'WORK ORDER · SKARHAMN', you: 'YOUR OWN NOTE', ship: 'M/F HALCYON' };

const PICTURE = new Set(['performance', 'res', 'shadows', 'edges', 'glow', 'grain', 'bright', 'fov', 'fps', 'counter']);

export class UI {
  constructor(g, settings) {
    this.g = g; this.set = settings; this.was = {}; this.tab = 'assignment'; this.back = null; this.unread = new Set(); this.book = () => null; this.wait = [];
    $('ps-resume').onclick = () => g.resume(); $('ps-log').onclick = () => this.openBook('assignment'); $('ps-set').onclick = () => this.openSettings(); $('jn-close').onclick = () => this.closeBook(); $('st-close').onclick = () => this.closeSettings();
    $('lb-book').onclick = () => this.openBook('assignment'); $('lb-set').onclick = () => this.openSettings(); $('lb-how').onclick = $('ps-how').onclick = () => this.openHow(); $('hw-close').onclick = () => this.closeHow(); $('rp-log').onclick = () => this.openBook('endings');
    $('btn-menu').onclick = () => g.pause(); $('btn-log').onclick = () => this.openBook();
    $('start').addEventListener('click', e => { if (e.target.id === 'start') g.resume(); });
    $('journal').addEventListener('click', e => { if (e.target.id === 'journal') this.closeBook(); });
    if (g.player.isMobileDevice) document.body.classList.add('touch');
    document.addEventListener('keydown', e => this.key(e), true); this.drawSettings(); settings.onChange(k => { this.apply(k); this.fit(); }); this.apply(); this.fit(); addEventListener('resize', () => this.fit());
  }
  put(id, html, k = id) { if (this.was[k] === html) return false; this.was[k] = html; $(id).innerHTML = html; return true; }

  // ─── settings ─────────────────────────────────────────────────────────────────
  apply(k) {
    const S = this.set, g = this.g; document.documentElement.style.setProperty('--k', S.scale); document.body.classList.toggle('reduced', S.reduced);
    g.audio?.volume?.(S.get('master'), S.get('ambience'), S.get('fright'), !S.get('sudden')); g.comms?.volume(S.get('comms')); if (g.player?.aim) for (const q in g.player.aim) g.player.aim[q] = S.get(q);
    if (k === undefined || PICTURE.has(k)) g.setGraphics?.(S);
  }
  /** What can be set, by page. [key, name, note, kind]: kind is [lowest, highest, how it reads] for a slider, a list of [value, name] to go round, or a pair of names for a switch. */
  pages() {
    const g = this.g, T = g.player.isMobileDevice, pct = v => Math.round(v * 100) + '%', per = [0, 100, pct], S = this.set;
    const motion = { get: () => g.motion > .6 ? 'FULL' : g.motion > .05 ? 'REDUCED' : 'OFF', next: () => g.setMotion(g.motion > .6 ? .35 : g.motion > .05 ? 0 : 1) }, own = !S.get('performance');
    return {
      CONTROLS: [['look', T ? 'CAMERA SENSITIVITY' : 'MOUSE SENSITIVITY', '', [30, 200, pct]], ['updown', 'UP AND DOWN', 'How much of that counts for looking up and down.', [30, 150, pct]], ['invert', 'UP IS DOWN', 'Turns looking up and down the other way about.', ['ON', 'OFF']], ['stick', 'GAMEPAD SENSITIVITY', '', [30, 200, pct]],
        ['breath', 'BREATHING', 'How strict the timing is when it stands in front of you.', [['normal', 'NORMAL'], ['forgiving', 'FORGIVING']]], ...(T ? [['buzz', 'VIBRATION', 'A touch of it on every breath, if the phone allows.', ['ON', 'OFF']]] : [])],
      PICTURE: [['quality', 'GRAPHICS', { lightest: 'For very old machines. No shadows, and you can’t see far.', low: '', medium: '', high: 'How it was made to look.', best: 'Needs a good graphics card.', custom: 'Your own.' }[S.quality], { get: () => S.quality.toUpperCase(), next: () => { const l = Object.keys(PRESETS); S.preset(l[(l.indexOf(S.quality) + 1) % l.length]); } }],
        ...(own ? [['res', 'RESOLUTION', 'Automatic lowers it only while the machine can’t keep up.', [['auto', 'AUTOMATIC'], ['50', '50%'], ['75', '75%'], ['100', '100%'], ['best', 'EVERY DOT']]], ['shadows', 'TORCH SHADOWS', '', [['off', 'OFF'], ['low', 'LOW'], ['high', 'HIGH'], ['best', 'FINEST']]], ['edges', 'SMOOTH EDGES', '', [['auto', 'AUTOMATIC'], ['off', 'OFF'], ['some', 'SOME'], ['full', 'FULL']]], ['glow', 'GLOW ROUND LAMPS', '', ['ON', 'OFF']], ['grain', 'FILM GRAIN AND SCAN LINES', '', ['ON', 'OFF']]] : []),
        ['bright', 'BRIGHTNESS', 'You should only just be able to make out the far end of a corridor.', [60, 170, pct]], ['fov', 'FIELD OF VIEW', '', [-10, 20, v => Math.round(74 + v) + '°', 1, 1]], ['fps', 'FRAME RATE', 'Holding it down saves battery and heat.', [['free', 'NO LIMIT'], ['60', '60'], ['30', '30']]], ['counter', 'SHOW FRAME RATE', '', ['ON', 'OFF']]],
      SOUND: [['master', 'SOUND, ALL OF IT', '', per], ['comms', 'VOICES, RADIO, TANNOY AND ALARMS', 'Everything said is also written on the screen.', per], ['ambience', 'ENGINE AND SEA', '', per], ['fright', 'SCREAMS, WHEN IT HAS YOU', 'Only what you hear while it is killing you, and just after.', per], ['sudden', 'SUDDEN LOUD SOUNDS', 'Softened: no silence beforehand, and screams swell instead of striking.', ['FULL', 'SOFTENED']], ['spoken', 'READ ALOUD', 'Uses your browser\'s own voice. Without it you hear the murmur of one.', ['ON', 'OFF']]],
      COMFORT: [['text', 'SIZE OF TEXT', '', ['small', 'normal', 'large', 'largest'].map(v => [v, v.toUpperCase()])], ['motion', 'SHIP MOTION', 'How far the picture leans. The slope still slows you down.', motion], ['bob', 'HEAD MOVEMENT', 'How much walking moves the picture.', per], ['effects', 'FLICKER AND TAPE FAULTS', 'The white flash, jumps in the picture, and moving panels.', { get: () => S.reduced ? 'REDUCED' : 'FULL', next: () => S.set('effects', S.reduced) }]]
    };
  }
  drawSettings(tab = this.stTab || 'CONTROLS') {
    this.stTab = tab; const S = this.set, P = this.pages(), box = $('st-list'), tabs = $('st-tabs'), rows = P[tab], has = document.activeElement?.dataset?.k; if (!tabs.children.length) { tabs.innerHTML = Object.keys(P).map(t => `<button type="button" role="tab" data-st="${t}">${t}</button>`).join(''); for (const b of tabs.children) b.onclick = () => { this.drawSettings(b.dataset.st); $('settings').scrollTop = 0; }; }
    for (const b of tabs.children) b.setAttribute('aria-selected', String(b.dataset.st === tab));
    box.innerHTML = rows.map(([k, t, n, kind]) => `<div class="set"><span>${t}${n ? `<small>${n}</small>` : ''}</span>${Array.isArray(kind) && typeof kind[0] === 'number' ? `<span class="dial"><input type="range" min="${kind[0]}" max="${kind[1]}" step="${kind[3] || 5}" data-k="${k}" aria-label="${t}"><output></output></span>` : `<button type="button" class="key small" data-k="${k}" aria-label="${t}"></button>`}</div>`).join('');
    rows.forEach(([k, , , kind], i) => {
      const e = box.children[i].querySelector('[data-k]'); if (e.tagName === 'INPUT') { const of = kind[4] || 100, out = e.nextElementSibling, say = () => { out.textContent = kind[2](S.get(k)); e.setAttribute('aria-valuetext', out.textContent); }; e.value = Math.round(S.get(k) * of); say(); e.oninput = () => { S.set(k, e.value / of); say(); }; return; }
      const sw = Array.isArray(kind) && typeof kind[0] === 'string', at = () => kind.findIndex(q => q[0] === S.get(k)); e.textContent = kind.get ? kind.get() : sw ? kind[S.get(k) ? 0 : 1] : kind[at()][1]; if (sw) e.setAttribute('aria-pressed', String(!!S.get(k)));
      e.onclick = () => { kind.get ? kind.next() : S.set(k, sw ? !S.get(k) : kind[(at() + 1) % kind.length][0]); this.drawSettings(); $('st-list').querySelector(`[data-k="${k}"]`)?.focus({ preventScroll: true }); };
    }); if (has && box.contains(document.activeElement) === false) box.querySelector(`[data-k="${has}"]`)?.focus({ preventScroll: true });
  }
  controls() { const T = this.g.player.isMobileDevice; return (T ? [['LEFT THUMB', 'walk'], ['DRAG', 'look round'], ['CAM', 'photograph; hold it near things to use them'], ['LIGHT', 'torch'], ['WIND', 'charge the battery. It can be heard'], ['RUN', 'until your breath goes'], ['BREATHE', 'comes up when it stands in front of you. Tap it in time with the ring']] : [['W A S D', 'walk'], ['SHIFT', 'run, until your breath goes'], ['HOLD SPACE', 'use what is in front of you'], ['CLICK or C', 'photograph'], ['F', 'torch'], ['HOLD E', 'wind the battery. It can be heard'], ['Q', 'breathe, in time with the ring, when it stands in front of you'], ['J', 'logbook'], ['ESC', 'stop']]).map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join(''); }
  openHow() {
    const T = this.g.player.isMobileDevice, b = T ? 'tap <b>BREATHE</b>' : 'press <b>Q</b>'; this.howBack = document.activeElement; $('hw-keys').innerHTML = this.controls();
    $('hw-steps').innerHTML = [`When it comes close, stop. A ring appears in the middle of the picture${T ? ', and a BREATHE button by your right thumb' : ''}.`, `The ring opens as you breathe in. When it reaches the outer dotted line, ${b}: you breathe out.`, `It closes again. When it reaches the inner line, ${b}: you breathe in. Keep going.`, `In time, you are quiet, and it gets bored and leaves. Out of time, it hears you.`, 'If it charges, the ring goes. Run.'].map(t => `<li>${t}</li>`).join('');
    $('howto').classList.remove('hidden'); $('howto').scrollTop = 0; (this.practice ||= new Practice(this.g, $('hw-breath'))).start(); this.first('howto');
  }
  closeHow() { this.practice?.stop(); $('howto').classList.add('hidden'); this.howBack?.focus?.(); }
  openSettings() { this.setBack = document.activeElement; this.drawSettings(); $('settings').classList.remove('hidden'); this.first('settings'); }
  closeSettings() { $('settings').classList.add('hidden'); this.setBack?.focus?.(); }

  // ─── who has the keyboard ─────────────────────────────────────────────────────
  /** The panel in front, or null while you are walking about. */
  get panel() { return shown('testing') ? 'testing' : shown('settings') ? 'settings' : shown('howto') ? 'howto' : shown('journal') ? 'journal' : shown('report') ? 'report' : shown('start') ? 'start' : shown('lobby') ? 'lobby' : null; }
  first(id) { const l = this.stops(id), b = l.find(e => e.classList.contains('main') || e.classList.contains('stamp') || e.getAttribute('aria-selected') === 'true') || l[0]; b?.focus({ preventScroll: true }); }
  stops(id = this.panel) { return id ? [...$(id).querySelectorAll('button,input,#jn-page')].filter(e => !e.disabled && e.offsetParent !== null) : []; }
  move(by) { const l = this.stops(), i = l.indexOf(document.activeElement); if (l.length) l[i < 0 ? 0 : (i + by + l.length) % l.length].focus(); }
  /** How much room there is, in letters and not in pixels: large type on a big screen is a small screen. */
  fit() { const k = this.set.scale; document.body.classList.toggle('tight', innerHeight / k < 660); document.body.classList.toggle('narrow', innerWidth / k < 1000); }
  key(e) {
    const p = this.panel, typing = e.target.tagName === 'INPUT' && e.target.type !== 'range';
    if (e.code === 'KeyJ' && !e.repeat && !typing) { if (p === 'journal') this.closeBook(); else if (!p && !this.g.dead || p === 'start') this.openBook(); e.preventDefault(); return; }
    if (!p) return;
    if (e.key === 'Tab') { e.preventDefault(); this.move(e.shiftKey ? -1 : 1); return; }                          // round and round inside the panel, never out behind it
    if (e.key === 'Escape') { if (p === 'settings') this.closeSettings(); else if (p === 'howto') this.closeHow(); else if (p === 'testing') this.g.cheats.close(); else if (p === 'journal') this.closeBook(); else if (p === 'lobby') { if (!$('brief').hidden) $('br-back').click(); else if ($('lb-panel').style.display === 'block') $('lb-back').click(); } e.preventDefault(); return; }
    if (typing || e.target.type === 'range' && /Left|Right/.test(e.key)) { if (e.key === 'Enter' && e.target.id === 'lb-room') $('lb-join').click(); if (!/Up|Down/.test(e.key)) return; }
    if (p === 'journal' && e.target.id === 'jn-page' && /Up|Down|Page/.test(e.key)) return;                             // that scrolls it
    const by = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[e.key]; if (by) { this.move(by); if (p === 'journal' && document.activeElement?.dataset?.tab) document.activeElement.click(); e.preventDefault(); }
  }

  // ─── the viewfinder ───────────────────────────────────────────────────────────
  /** act, title, where, foot: strings. tasks: [{ label, c, need, done, count, cls }] */
  objectives(o) {
    const list = o.tasks.map((t, i) => `<div class="obj-item ${t.done ? 'done' : ''} ${t.cls || ''}" data-i="${i}">${esc(t.label)}${t.count ? `<b>${t.count}</b>` : ''}</div>`).join('');
    this.put('obj-phase', esc(o.act)); if (this.put('obj-title', esc(o.title)) && o.title) { const p = $('obj-panel'); p.classList.remove('new'); void p.offsetWidth; p.classList.add('new'); }
    this.put('obj-list', list); this.put('obj-where', esc(o.where || '')); this.put('obj-foot', esc(o.foot || ''));
  }
  /** What is in front of you. what: its name. key: what to press. pct: null, or how far along. */
  tag(t) {
    const l = $('vf-label'), f = $('vf-frame'), k = t ? t.kind : ''; if (this.was.kind !== k) { this.was.kind = k; f.classList.toggle('interact', k === 'interact'); f.classList.toggle('locked', k === 'seen'); l.classList.toggle('show', !!t); l.classList.toggle('seen', k === 'seen'); } if (!t) return;
    const s = t.what + '|' + (t.note || '') + '|' + (t.key || ''); if (this.was.tag !== s) { this.was.tag = s; l.querySelector('kbd').textContent = t.key || ''; l.querySelector('.vf-what').textContent = t.what; l.querySelector('.vf-note').textContent = t.note || ''; }
    const pct = t.pct > 0 ? Math.round(t.pct) : -1; if (this.was.pct !== pct) { this.was.pct = pct; l.classList.toggle('busy', pct >= 0); $('vf-progress').firstElementChild.style.width = Math.max(0, pct) + '%'; }
    const b = $('btn-c'), h = !!t.held; if (this.was.held !== h || this.was.near !== k) { this.was.held = h; this.was.near = k; b?.classList.toggle('interact-ready', k === 'interact'); b?.classList.toggle('interact-holding', h); }
  }
  untag() { if (this.was.kind) { this.tag(null); this.was.near = ''; $('btn-c')?.classList.remove('interact-ready', 'interact-holding'); } }
  /** deg: how far round it is from where you are looking. */
  compass(t) {
    const c = $('beacon-compass'); if (!t) { if (this.was.cmp) { this.was.cmp = ''; c.style.display = 'none'; } return; }
    const s = `${t.label} ${Math.round(t.m)} M · ${t.dir}`, a = Math.round(t.deg / 6) * 6; if (this.was.cmp !== s) { if (!this.was.cmp) c.style.display = 'flex'; this.was.cmp = s; c.querySelector('span').textContent = s; } if (this.was.deg !== a) { this.was.deg = a; c.querySelector('i').style.transform = `rotate(${a}deg)`; }
  }
  clues(list) { $('clue-title').style.display = list.length ? 'block' : 'none'; this.put('clue-list', list.map(c => `<div class="clue-item">${c}</div>`).join('')); }
  caption(L) { const e = $('tape-sub'); if (!L) { e.classList.remove('show'); return; } e.dataset.set = L.set; e.innerHTML = `<b>${esc(L.who)}</b>${L.text}`; e.classList.add('show'); }
  alarm(title, text, ms = 6000, amber) { const e = $('alarm'); e.classList.toggle('amber', !!amber); e.firstElementChild.textContent = title; e.lastElementChild.textContent = text; e.classList.add('show'); clearTimeout(this.alarmT); this.alarmT = setTimeout(() => e.classList.remove('show'), ms); }
  /**
   * A slip of paper. from: 'office' | 'you' | 'ship'. title, text, where: strings; tag replaces the usual heading; by: who found it.
   * Two at a time, no more: the rest wait their turn.
   */
  /** order: what to do next. There is only ever one of those, and it is the latest. */
  ticket(t) { if (t.order) { this.wait = this.wait.filter(q => !q.order); for (const e of $('tickets').querySelectorAll('.order')) e.remove(); } this.wait.push(t); if (this.wait.length > 3) this.wait.splice(0, this.wait.length - 3); this.feed(); }
  feed() {
    const box = $('tickets'); if (!this.wait.length || box.children.length >= (document.body.classList.contains('tight') ? 1 : 2) || this.panel) return; const t = this.wait.shift(), e = document.createElement('div'); e.className = 'ticket ' + (t.from || 'office') + (t.order ? ' order' : '');
    e.innerHTML = `<div class="t-from"><span>${esc(t.tag || TIDES[t.from || 'office'])}</span><span>${esc(t.status || '')}</span></div><b>${esc(t.title)}</b>${t.text ? `<div class="t-text">${esc(t.text)}</div>` : ''}${t.where || t.by ? `<div class="t-where">${esc([t.where, t.by].filter(Boolean).join(' · '))}</div>` : ''}`;
    box.append(e); this.g.comms?.[t.from === 'ship' ? 'relay' : t.from === 'you' ? 'rustle' : 'print'](t.from === 'office' || !t.from ? 2 : undefined); let left = t.ms || 7000 + (t.text || '').length * 45; const tick = () => { if (!e.isConnected) return; if (!this.panel) left -= 250; if (left > 0) return setTimeout(tick, 250); e.classList.add('out'); setTimeout(() => { e.remove(); this.feed(); }, 500); }; tick();
  }
  clear() { this.wait.length = 0; $('tickets').replaceChildren(); $('alarm').classList.remove('show'); }
  /** Who else is aboard. rows: [{ name, lamp, doing }] */
  crew(room, rows) { const h = $('mp-hud'), on = !!rows; h.style.display = on ? 'block' : 'none'; if (on) this.put('mp-hud', `<div class="room">ROOM ${esc(room)}</div>` + rows.map(r => `<div>${r.doing ? `<span class="doing">${esc(r.doing)}</span>` : ''}<span>${esc(r.name)}</span><i class="lamp ${r.lamp}"></i></div>`).join('')); }
  berths(rows, max) { this.put('lb-players', Array.from({ length: max }, (_, i) => { const r = rows[i]; return r ? `<li><i class="lamp ${r.lamp}"></i><span class="berth">BERTH ${i + 1}</span><span>${esc(r.name)}${r.you ? ' (YOU)' : ''}</span><span class="st">${esc(r.state)}</span></li>` : `<li class="empty"><i class="lamp"></i><span class="berth">BERTH ${i + 1}</span><span>FREE</span><span></span></li>`; }).join('')); }

  // ─── stopped ──────────────────────────────────────────────────────────────────
  /** mode: 'stop', or 'wake' after a death. */
  paused(mode, o = {}) {
    const w = mode === 'wake', coop = !!this.g.mp?.coop, T = this.g.player.isMobileDevice; $('start').classList.toggle('wake', w); $('ps-title').textContent = w ? 'YOU WAKE IN 0417' : 'STOPPED'; $('ps-note').textContent = o.note ?? (coop ? 'The others carry on without you, and so does everything else aboard.' : 'Nothing moves until you do.');
    $('ps-resume').textContent = w ? 'GET UP' : 'CARRY ON'; $('ps-deck').hidden = coop && !this.g.mp.isHost; $('ps-deck').style.display = $('ps-deck').hidden ? 'none' : ''; $('ps-deck').textContent = coop ? 'WAKE EVERYBODY UP IN THE CABIN' : 'START ON ANOTHER DECK'; delete $('ps-deck').dataset.sure;
    $('pause-help').innerHTML = this.controls();
    this.first('start');
  }

  // ─── the paper you sign ───────────────────────────────────────────────────────
  drawBrief() { const B = BRIEFING; $('br-head').textContent = B.head; $('br-ref').textContent = B.ref; $('br-to').textContent = 'TO: ' + B.to; $('br-subject').textContent = B.subject; $('br-body').innerHTML = B.paras.map(p => `<p>${p}</p>`).join(''); $('br-orders').innerHTML = B.orders.map(p => `<li>${p}</li>`).join(''); $('br-foot').textContent = B.foot; }
  brief(sign) { this.drawBrief(); $('menu').hidden = true; $('brief').hidden = false; $('lobby').scrollTop = 0; $('br-sign').onclick = () => { this.unbrief(); sign(); }; $('br-back').onclick = () => { this.unbrief(); this.first('lobby'); }; this.g.audio?.init(); this.g.comms?.rustle(); $('br-sign').focus({ preventScroll: true }); }
  unbrief() { $('brief').hidden = true; $('menu').hidden = false; }

  // ─── the logbook ──────────────────────────────────────────────────────────────
  openBook(tab) {
    if (shown('journal')) return; this.from = this.panel; this.back = document.activeElement; const g = this.g; g.reading = true; if (!this.from) { try { g.player.controls.unlock(); } catch { /* wasn't locked */ } }
    this.tab = tab || (this.unread.size ? [...this.unread][0] : this.tab); $('journal').classList.remove('hidden'); g.comms?.rustle(); this.drawBook(); this.first('journal');
  }
  closeBook() { $('journal').classList.add('hidden'); this.g.reading = false; if (this.from) this.back?.focus?.(); else this.g.resume(); }
  /** Something new is written under that heading. */
  mark(tab) { this.unread.add(tab); if (shown('journal')) this.drawBook(); }
  drawBook() {
    const B = this.book(); if (!B) return; this.unread.delete(this.tab);
    $('jn-tabs').innerHTML = TABS.map(([id, n]) => `<button type="button" role="tab" data-tab="${id}" aria-selected="${id === this.tab}">${n}${this.unread.has(id) ? '<em>NEW</em>' : ''}</button>`).join('');
    for (const b of $('jn-tabs').children) b.onclick = () => { this.tab = b.dataset.tab; this.g.comms?.rustle(); this.drawBook(); $('jn-tabs').querySelector('[aria-selected=true]').focus(); };
    const p = $('jn-page'); p.innerHTML = this['p_' + this.tab](B); p.scrollTop = 0; for (const s of p.querySelectorAll('[data-still]')) { const c = still(s.dataset.still, B.seed); c.setAttribute('role', 'img'); c.setAttribute('aria-label', s.dataset.alt); s.replaceWith(c); }
  }
  entry(src, title, text, o = {}) { return `<div class="entry ${o.cls || ''}">${src ? `<div class="src"><span>${esc(src)}</span><span>${esc(o.right || '')}</span></div>` : ''}<h3>${esc(title)}</h3>${o.still ? `<div data-still="${o.still}" data-alt="${esc(title)}"></div>` : ''}${text ? `<p>${text}</p>` : ''}${o.more || ''}</div>`; }
  p_assignment(B) {
    const c = B.current, tasks = c && `<ul>${c.tasks.map(t => `<li class="${t.done ? 'done' : ''}">${t.done ? '×' : '○'} ${esc(t.label)}${t.count ? ' ' + t.count : ''}${t.why ? ` <span class="hand">(${esc(t.why)})</span>` : ''}</li>`).join('')}</ul>`;
    return `<h2>ASSIGNMENT</h2>${c ? this.entry(c.from === 'office' ? 'ASKED BY THE OFFICE' : 'YOUR OWN IDEA', c.title, esc(c.why), { more: tasks + (c.where ? `<p>Where: ${esc(c.where.toLowerCase())}.</p>` : '') }) : `<p class="lead">You are not aboard yet.</p>`}`
      + B.done.map(d => this.entry('DONE', d.title, '', { more: d.by ? `<p>${esc(d.by)}</p>` : '' })).join('')
      + this.entry(`${BRIEFING.head}`, BRIEFING.subject, BRIEFING.paras.join('</p><p>'), { right: BRIEFING.ref, more: `<ul>${BRIEFING.orders.map((o, i) => `<li>${i + 1}. ${o}</li>`).join('')}</ul><p>${BRIEFING.foot}</p>` });
  }
  p_evidence(B) {
    const n = Object.keys(EVIDENCE).length, tonight = new Map(B.tonight.map(e => [e.id, e])), ids = Object.keys(EVIDENCE).filter(i => tonight.has(i)).concat(Object.keys(EVIDENCE).filter(i => B.ev[i] && !tonight.has(i)));
    return `<h2>EVIDENCE</h2><p class="lead">${ids.length} of ${n} things that have been found aboard, on this crossing or another.</p>` + ids.map(i => { const E = EVIDENCE[i], t = tonight.get(i); return this.entry(E.source, E.title, E.text, { right: t?.by ? 'FOUND BY ' + t.by : E.kind, still: E.still, cls: t ? 'fresh' : '' }); }).join('');
  }
  p_recordings(B) {
    const t = B.tapes.map(q => this.entry(q.header, 'WHAT IT SAYS', q.transcript, { right: q.by ? 'FOUND BY ' + q.by : '', more: q.clue ? `<p class="hand">${q.clue.replace(/<\/?span>/g, '')}</p>` : '', cls: 'fresh' })).join(''), c = B.calls.map(i => this.entry('DECK TELEPHONE', CALLS[i][0], `“${CALLS[i][1]}”`)).join('');
    return `<h2>RECORDINGS</h2><p class="lead">The holiday tapes are different every night. Telephone calls you have answered are kept.</p>${t || '<div class="entry blank">No tapes played tonight.</div>'}${c || '<div class="entry blank">No calls answered.</div>'}`;
  }
  p_papers(B) { return `<h2>PAPERS</h2><p class="lead">Three people wrote things down. You find their pages in order, one or more a night.</p>` + STRANDS.map(s => { const P = PAPER[s], n = B.read[s]; return n ? `<div class="entry"><div class="src"><span>${esc(P.who)}</span><span>${n}/${PAPERS}</span></div></div>` + P.pages.slice(0, n).map(p => this.entry('', p[0], p[1])).join('') : `<div class="entry blank">Nothing found in this hand yet. 0/${PAPERS}</div>`; }).join(''); }
  p_people(B) { return `<h2>PEOPLE</h2>` + B.people.map(k => this.entry('', PEOPLE[k].name, PEOPLE[k].note)).join('') + (B.crew.length ? this.entry('', 'TRAVELLING WITH YOU', '', { more: `<ul>${B.crew.map(c => `<li>${esc(c.name)}${c.n ? ` · found ${c.n} of the things in this book tonight` : ''}</li>`).join('')}</ul>` }) : ''); }
  p_questions(B) { return `<h2>QUESTIONS</h2><p class="lead">In the order they came up. Nobody has answered any of them.</p>` + B.questions.map(q => `<div class="entry"><h3>${esc(QUESTIONS[q])}</h3></div>`).join(''); }
  p_crossings(B) {
    const w = e => ENDING[e.end]?.title || 'NOT FINISHED';
    return `<h2>CROSSINGS</h2><dl class="grid"><dt>14 November</dt><dd>Skarhamn, 23:40. 212 aboard. 212 ashore at seven.</dd><dt>Since then</dt><dd>Laid up. A manifest every night. 212.</dd><dt>Your crossings</dt><dd>${B.runs}</dd><dt>Best time</dt><dd>${Object.entries(B.best).map(([s, t]) => `${SEAS[s]?.name.toLowerCase() || s} ${clockOf(t)}`).join(', ') || 'none yet'}</dd></dl><br>`
      + (B.past.length ? `<table><tr><th>No.</th><th>Sea</th><th>Time aboard</th><th>How it ended</th></tr>${B.past.map(e => `<tr><td>${e.n | 0}</td><td>${esc(SEAS[e.sea]?.name.toLowerCase() || '')}${NIGHTS[e.night]?.name ? ', ' + NIGHTS[e.night].name.toLowerCase() : ''}</td><td>${clockOf(+e.t || 0)}</td><td>${esc(w(e))}</td></tr>`).join('')}</table>` : '<div class="entry blank">No finished crossings.</div>');
  }
  p_endings(B) { const k = Object.keys(ENDING), n = k.filter(i => i !== 'lost' && B.ends[i]).length; return `<h2>ENDINGS</h2><p class="lead">${n} of 4 ways off the ship. They can't all be what happened.</p>` + k.map(i => B.ends[i] ? this.entry(i === 'lost' ? 'NOT A WAY OFF' : '', ENDING[i].title, ENDING[i].text, { right: B.ends[i] > 1 ? B.ends[i] + ' times' : '' }) : i === 'lost' ? '' : `<div class="entry blank">Not found yet.${i === 'radio' ? '' : ' Somebody\'s papers will tell you how.'}</div>`).join(''); }
}
