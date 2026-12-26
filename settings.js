// ═══════════════════════════════════════════════════════════════════════════════
// What you have set, and what is remembered of it. No drawing: the tests run it on its own.
// Anything not in RANGE, or out of its range, is put back to what it was when you came aboard.
// ═══════════════════════════════════════════════════════════════════════════════
const KEY = 'halcyon.settings';
/** [lowest, highest, to begin with]; a list is one of; a boolean is a switch. sudden: may what it does to you be loud from its first instant. effects: null follows the system's own setting. */
export const RANGE = {
  master: [0, 1, 1], comms: [0, 1, 1], ambience: [0, 1, 1], fright: [0, 1, 1], look: [.3, 2, 1],
  text: { of: ['small', 'normal', 'large', 'largest'], is: 'normal' },
  sudden: true, spoken: true, effects: null, performance: false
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
  onChange(f) { this.told.push(f); }
  /** Flicker, roll and jumps in the picture: off if you said so, or if you never said and the system does. */
  get reduced() { return this.d.effects === null ? this.calm : !this.d.effects; }
  get scale() { return SCALE[this.d.text]; }
}
