// ═══════════════════════════════════════════════════════════════════════════════
// What you have set, and what is remembered of it. No drawing: the tests run it on its own.
// Anything not in RANGE, or out of its range, is put back to what it was when you came aboard.
// ═══════════════════════════════════════════════════════════════════════════════
const KEY = 'halcyon.settings';
/**
 * [lowest, highest, to begin with]; a list is one of; a boolean is a switch. sudden: may what it does to you be loud from its first instant. effects: null follows the system's own setting.
 * look: mouse or thumb. updown: that much of it for up and down. stick: gamepad. fov: degrees more or less than usual. bob: how much walking moves the picture. breath: how strict the timing is when it is listening to you.
 * res: how large the picture is worked out. auto is as large as the machine keeps up with (pace.js), a number is that much of it always, best is every dot the screen has.
 */
export const RANGE = {
  master: [0, 1, 1], comms: [0, 1, 1], ambience: [0, 1, 1], fright: [0, 1, 1], look: [.3, 2, 1],
  text: { of: ['small', 'normal', 'large', 'largest'], is: 'normal' },
  sudden: true, spoken: true, effects: null, performance: false,
  updown: [.3, 1.5, 1], invert: false, stick: [.3, 2, 1], fov: [-10, 20, 0], bob: [0, 1, 1], breath: { of: ['normal', 'forgiving'], is: 'normal' }, buzz: true,
  bright: [.6, 1.7, 1], res: { of: ['auto', '50', '75', '100', 'best'], is: 'auto' }, shadows: { of: ['off', 'low', 'high', 'best'], is: 'high' }, edges: { of: ['auto', 'off', 'some', 'full'], is: 'auto' }, glow: true, grain: true, fps: { of: ['free', '60', '30'], is: 'free' }, counter: false
};
/** Everything about the picture in one go. 'high' is how the game was made to look. */
export const PRESETS = {
  lightest: { performance: true, res: 'auto', shadows: 'high', edges: 'auto', glow: true, grain: true },
  low: { performance: false, res: '75', shadows: 'low', edges: 'off', glow: false, grain: true },
  medium: { performance: false, res: 'auto', shadows: 'low', edges: 'some', glow: true, grain: true },
  high: { performance: false, res: 'auto', shadows: 'high', edges: 'auto', glow: true, grain: true },
  best: { performance: false, res: 'best', shadows: 'best', edges: 'full', glow: true, grain: true }
};
export const SCALE = { small: .9, normal: 1, large: 1.2, largest: 1.4 };

export class Settings {
  /** store: localStorage or null. calm: has the system been asked for less movement? */
  constructor(store = null, calm = false) {
    this.store = store; this.calm = !!calm; this.d = {}; this.told = []; let s = null;
    try { s = JSON.parse(store?.getItem(KEY) || 'null'); } catch { /* never written, or not by us */ }
    for (const k in RANGE) this.d[k] = this.fit(k, s && typeof s === 'object' ? s[k] : undefined);
  }
  fit(k, v) {
    const R = RANGE[k];
    if (Array.isArray(R)) return Number.isFinite(v) ? Math.max(R[0], Math.min(R[1], v)) : R[2];
    if (R && typeof R === 'object') return R.of.includes(v) ? v : R.is;
    return typeof v === 'boolean' ? v : R;
  }
  get(k) { return this.d[k]; }
  set(k, v) { if (!(k in RANGE)) return; this.d[k] = this.fit(k, v); try { this.store?.setItem(KEY, JSON.stringify(this.d)); } catch { /* private window */ } for (const f of this.told) f(k, this.d[k]); }
  /** Which of the presets this comes to, or 'custom'. In the lightest one nothing else is looked at. */
  get quality() { if (this.d.performance) return 'lightest'; for (const p in PRESETS) if (p !== 'lightest' && Object.keys(PRESETS[p]).every(k => PRESETS[p][k] === this.d[k])) return p; return 'custom'; }
  preset(name) { const P = PRESETS[name]; if (P) for (const k in P) if (this.d[k] !== P[k]) this.set(k, P[k]); }
  onChange(f) { this.told.push(f); }
  /** Flicker, roll and jumps in the picture: off if you said so, or if you never said and the system does. */
  get reduced() { return this.d.effects === null ? this.calm : !this.d.effects; }
  get scale() { return SCALE[this.d.text]; }
}
