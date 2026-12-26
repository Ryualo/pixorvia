// ═══════════════════════════════════════════════════════════════════════════════
// Deciding how it kills you. No drawing and no sound: the tests run it on its own.
//
// An act is a handful of numbers made once, by the host, and sent to everybody. Each game then
// performs it (jumpscare.js) from those numbers alone:
//
//   type   which of the five        way    which of the two ways that one can end
//   lead   how it lets you know     wait   and for how long
//   pace   each seventh of it goes at its own speed       hold   where it stops dead, and for how long
//   seed   everything else that has to come out the same for everybody
//
// What it picks depends on who it is tonight, on what it was doing when it got you, and on what
// it did last time. No two are ever the same length.
// ═══════════════════════════════════════════════════════════════════════════════
export const clamp = (x, a, b) => Math.max(a, Math.min(b, x)), lerp = (a, b, t) => a + (b - a) * t;
export const dice = s => () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };

export const KILLS = ['ENGULF', 'CHOKE_HANG', 'SKULL_SLAM', 'ANKLE_DRAG', 'JAW_RIP'];
/**
 * How it lets you know. len: seconds, from and to. room: clear metres it needs. high: how low a ceiling may not be.
 *   sudden  it doesn't                                    face    it holds your head and looks
 *   tilt    its head goes round, one click at a time      haul    you are turned to face it, slowly
 *   above   it was over you                               gone    it is over there; then the light goes; then it isn't
 *   pool    the floor first                               leap    you trod in it
 *   crawl   along the floor, all of its hands at once     hush    everything stops making a noise, and it is just there
 *   blink   nearer every time the light comes back        guise   somebody with their back to you
 */
export const LEADS = {
  sudden: { len: [0, .05] }, face: { len: [.7, 1.5], room: 1.2 }, tilt: { len: [1.1, 1.9], room: 1.2 }, haul: { len: [.9, 1.7], room: 1.1 }, above: { len: [.7, 1.2], room: 1.2, high: 4 }, gone: { len: [.9, 1.6], room: 2.9 }, pool: { len: [.5, 1.1], room: 1 }, leap: { len: [.62, .8], room: .8 },
  crawl: { len: [.85, 1.35], room: 2.3 }, hush: { len: [1.3, 2.3], room: .9 }, blink: { len: [1.25, 1.9], room: 2.1 }, guise: { len: [1.5, 2.2], room: 1.4 }
};
export const FITS = {
  ENGULF: ['sudden', 'pool', 'hush', 'guise'], CHOKE_HANG: ['sudden', 'face', 'tilt', 'haul', 'above', 'gone', 'leap', 'hush', 'blink', 'guise'], SKULL_SLAM: ['sudden', 'face', 'haul', 'above', 'leap', 'crawl', 'blink'],
  ANKLE_DRAG: ['sudden', 'gone', 'crawl', 'blink'], JAW_RIP: ['sudden', 'face', 'tilt', 'haul', 'gone', 'leap', 'crawl', 'hush', 'guise']
};
/**
 * And how it finishes. room: clear metres it needs. high: from and to, for a ceiling it can use.
 *   over / under   closes over your head, or takes you down into the floor with it
 *   snap / kiss    your neck, and you are dropped; or you are never put down
 *   floor / roof   down twice, or up first
 *   reel / away    to its mouth, or off down the corridor
 *   blows / open   until you stop, or your jaw instead of its own
 */
export const WAYS = { ENGULF: { over: {}, under: {} }, CHOKE_HANG: { snap: {}, kiss: {} }, SKULL_SLAM: { floor: {}, roof: { high: [2.3, 4.6] } }, ANKLE_DRAG: { reel: {}, away: { room: 2.5 } }, JAW_RIP: { blows: {}, open: {} } };
/** What each side of it is drawn to. Weights add up by how much of each it is right now. */
const TASTE = {
  stalker: { CHOKE_HANG: 1.4, ENGULF: .5, face: 1.4, haul: 1.5, hush: 2, kiss: 1.2, sudden: -.4 }, observer: { CHOKE_HANG: 1, ENGULF: .8, tilt: 2, face: 1.4, hush: 1.2, open: 1, sudden: -.6 }, opportunist: { ANKLE_DRAG: 2, SKULL_SLAM: .6, above: 2, crawl: 1.6, away: 1.2, sudden: .8 },
  aggressor: { SKULL_SLAM: 2, JAW_RIP: 1.6, sudden: 2.2, crawl: 1.2, roof: 1, blows: 1, haul: -.4, hush: -.5 }, mimic: { ENGULF: 1.4, JAW_RIP: .5, haul: 1.6, guise: 2.6, face: .8 }, deceiver: { ENGULF: 1.4, ANKLE_DRAG: 1, gone: 2.4, blink: 1.4, guise: 1.4, under: 1, pool: .8 }, unstable: { JAW_RIP: 1.8, ANKLE_DRAG: .5, tilt: 1, blink: 2, sudden: .6 }
};
export const LENGTH = { ENGULF: 4, CHOKE_HANG: 4.3, SKULL_SLAM: 3.8, ANKLE_DRAG: 4.4, JAW_RIP: 4 };
export const TAIL = .75;                                                                  // black, at the end
export const SEG = 7;

/** How well something suits what is going on. now: { style, dark, water, human, away 0..1 (how far you had your back to it), party } */
export function suits(n, now = {}) {
  const wet = now.water || 0, away = now.away || 0; let w = 1;
  if (now.style === 'ceiling') w *= n === 'above' ? 7 : 1; if (now.style === 'crawl') w *= n === 'crawl' ? 4 : n === 'ANKLE_DRAG' ? 1.8 : 1; if (now.style === 'silent') w *= n === 'hush' ? 3 : n === 'haul' ? 1.6 : 1; if (now.style === 'lurch') w *= n === 'blink' || n === 'tilt' ? 1.8 : 1;
  if (n === 'guise') w *= now.human ? 9 : .3; if (now.human && n === 'sudden') w *= .3;
  if (n === 'haul' || n === 'hush') w *= .5 + away * 2.2; if (n === 'gone' || n === 'crawl' || n === 'blink') w *= 1.25 - away * .9;                                 // no use showing you something you aren't looking at
  if (now.dark) w *= { hush: 1.8, gone: .3, blink: .5, sudden: 1.3, pool: .6 }[n] ?? 1;
  if (n === 'pool' || n === 'ENGULF' || n === 'under') w *= 1 + wet; if (n === 'ANKLE_DRAG' || n === 'crawl') w *= 1 + wet * .5;
  if (now.party) w *= { sudden: 1.4, away: 1.5, hush: .7 }[n] ?? 1;                       // with the others about, it doesn't linger
  return w;
}

/**
 * c: { x, z, yaw, room, high, self (gloo-mind.js), volatile, who, now, past }. past is what it did before, newest first; this adds to it.
 * want: { type, lead, way } to insist on any of them.
 */
export function plan(c, want = {}, rnd = Math.random) {
  const S = c.self || {}, volatile = c.volatile ?? .2, past = c.past || [], room = c.room ?? 3, high = c.high || 0;
  const pick = (list, w) => { let s = 0; const v = list.map(n => { const q = Math.max(1e-9, w(n)); s += q; return q; }); let q = rnd() * s; for (let i = 0; i < list.length; i++) if ((q -= v[i]) <= 0) return list[i]; return list[0]; };
  const like = n => { let w = 1; for (const k in S) w += (TASTE[k]?.[n] || 0) * S[k] * 1.8; return Math.max(.05, w) * suits(n, c.now); };
  const stale = (key, n, a, b, d) => (n === past[0]?.[key] ? a : n === past[1]?.[key] ? b : n === past[2]?.[key] ? d : 1);
  const fits = l => (LEADS[l].room || 0) <= room && (LEADS[l].high || 0) <= high;
  const type = want.type || pick(want.lead ? KILLS.filter(t => FITS[t].includes(want.lead)) : KILLS, t => like(t) * stale('type', t, .06, .35, .75) * (t === 'ANKLE_DRAG' && room < 2.1 ? .02 : 1));
  const lead = want.lead || pick(FITS[type].filter(l => l !== 'leap'), l => fits(l) ? like(l) * stale('lead', l, .08, .3, .6) : 0);
  const ways = Object.keys(WAYS[type]).filter(w => { const W = WAYS[type][w]; return (W.room || 0) <= room && (!W.high || high >= W.high[0] && high <= W.high[1]); }), before = past.find(p => p.type === type);
  const way = want.way || pick(ways, w => like(w) * (before?.way === w ? .25 : 1));
  // Its own time. Each seventh of it goes at a different speed; now and then it stops altogether
  const wild = .22 + volatile * .3 + (S.unstable || 0) * .8, pace = Array.from({ length: SEG }, (_, i) => +(i >= SEG - 2 ? 1 : 1 + (rnd() * 2 - 1) * Math.min(.55, wild)).toFixed(2)), quick = 1.1 - (S.aggressor || 0) * .5 + (S.stalker || 0) * .22 + (S.observer || 0) * .25 + (rnd() - .5) * .16;
  const [a, b] = LEADS[lead].len;
  const act = {
    type, lead, way, seed: rnd() * 2 ** 31 | 0, x: +c.x.toFixed(2), z: +c.z.toFixed(2), yaw: +c.yaw.toFixed(3), room: +room.toFixed(1), high: +high.toFixed(2), wait: +lerp(a, b, rnd()).toFixed(2), len: +(LENGTH[type] * clamp(quick, .84, 1.24)).toFixed(2), pace,
    hold: rnd() < .3 + (S.unstable || 0) ? [+(.12 + rnd() * .4).toFixed(2), +(.1 + rnd() * .22).toFixed(2)] : null, flip: rnd() < .5 ? 1 : -1, twist: +(.3 + (S.unstable || 0) * 1.4 + rnd() * .5).toFixed(2), take: rnd() * 4 | 0, pitch: +(1 - (S.aggressor || 0) * .12 + (rnd() - .5) * .14).toFixed(2), who: c.who
  };
  past.unshift({ type, lead, way }); past.length = Math.min(4, past.length); return act;
}
export const length = act => act.wait + act.len + (act.hold ? act.hold[1] : 0) + TAIL;
/** Seconds since the waiting was over → how far through it is, 0..1, by its own uneven clock. */
export function clock(act, t) {
  if (act.hold) { const at = act.hold[0] * act.len; if (t > at) t = Math.max(at, t - act.hold[1]); }
  let q = 0; for (const p of act.pace) q += 1 / p; const unit = act.len / q; for (let i = 0; i < SEG; i++) { const l = unit / act.pace[i]; if (t <= l) return (i + t / l) / SEG; t -= l; } return 1;
}
