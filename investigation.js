import * as THREE from 'three';
import { buildBelongings, buildPump, buildBreaker, buildEpirb, buildPhone, buildValve, buildPapers, buildWay, buildTerminal, buildClipboard, buildMonitor, isSharedPropMaterial } from './ferry-props.js';
import { mulberry32, SEAS, NIGHTS, TASKS, PAPERS, PAPERS_NEEDED, planCrossing, rulesFor, seaOf, Logbook } from './crossing.js';
import { PAPER, WAY, ENDING, WAKE, CALLS, PA, STEPS, ACTS, EVIDENCE, PAGE_RAISES } from './story.js';
import { STAGES, ENCOUNTER, PURSUIT, planOpening, evidenceOf, carried, prelude, aboard, loose, catchUp, Encounter, Casebook, openQuestions } from './opening.js';
import { Settings } from './settings.js';
import { Comms } from './comms.js';
import { UI, clockOf } from './ui.js';
import { Pad } from './pad.js';
import { Cheats } from './cheats.js';

const $ = id => document.getElementById(id), clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];
function trueChaosSeed() {
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    const buf = new Uint32Array(2);
    crypto.getRandomValues(buf);
    return (buf[0] ^ buf[1] ^ (Date.now() >>> 0)) >>> 0;
  }
  return ((Math.random() * 0xFFFFFFFF) ^ Date.now()) >>> 0;
}

// ============================================================================
// 1. WHAT IT'S LIKE THIS TIME (4–5 traits per crossing, told by whoever found out)
// ============================================================================
const BEHAVIOR_AXES = [
  // STROBE REACTIONS
  [
    {
      id: 'strobe_berserk',
      axis: 'OPTIC STROBE',
      clue: '<span>HATES THE FLASH:</span> under 8m it comes straight for you',
      intel: "Don't use the flash when it's close. I did. It doesn't flinch. It comes."
    },
    {
      id: 'strobe_repel',
      axis: 'OPTIC STROBE',
      clue: '<span>FLASH-SHY:</span> under 10m the flash drives it off, once. Not if you walk up to it to do it',
      intel: "The flash hurts it. If it's near enough to touch, take its picture. Once. It learns."
    },
    {
      id: 'strobe_blink',
      axis: 'OPTIC STROBE',
      clue: '<span>SIDE-STEPS:</span> the flash sends it into the next corridor',
      intel: "I took its photo and it wasn't in the photo. It was in the other corridor, looking at me."
    },
    {
      id: 'strobe_emp',
      axis: 'OPTIC STROBE',
      clue: '<span>DRINKS THE FLASH:</span> under 11m each photo costs 25% battery',
      intel: "Every time I film it up close the battery drops. Like it's having a sip."
    },
    {
      id: 'strobe_paralyze',
      axis: 'OPTIC STROBE',
      clue: '<span>SETS HARD:</span> the flash holds it still, for less each time',
      intel: 'Flash it and it sets. Like resin. You get three seconds, maybe. Then it goes soft again.'
    },
    {
      id: 'strobe_range_aggro',
      axis: 'OPTIC STROBE',
      clue: '<span>FAR-SIGHTED:</span> a flash from over 11m draws it to you',
      intel: "I only wanted a picture from the far end of the corridor. That's how it found me."
    }
  ],
  // FLASHLIGHT BEAM REACTIONS
  [
    {
      id: 'beam_moth',
      axis: 'BEAM OPTICS',
      clue: '<span>FOLLOWS LIGHT:</span> a torch left on for 5s brings it nearer',
      intel: 'Turn your torch off sometimes. It likes the light. It stands just past where the light stops.'
    },
    {
      id: 'beam_averse',
      axis: 'BEAM OPTICS',
      clue: '<span>SHIES FROM THE BEAM:</span> torchlight slows it, until it has had enough',
      intel: "Keep the torch on its chest. It doesn't like it. It goes slow, like it's wading."
    },
    {
      id: 'beam_dark_sprinter',
      axis: 'BEAM OPTICS',
      clue: '<span>BOLD IN THE DARK:</span> closes in while your torch is off',
      intel: "It moves when the torch is off. I switched it off to save the battery. I shouldn't have."
    },
    {
      id: 'beam_toggle_aggro',
      axis: 'BEAM OPTICS',
      clue: '<span>HEARS THE SWITCH:</span> [F] within 20m gives you away',
      intel: 'It knows the click. The click of the torch. Leave it on or leave it off.'
    },
    {
      id: 'beam_parasite',
      axis: 'BEAM OPTICS',
      clue: '<span>DRAINS THE BEAM:</span> lighting it up empties the battery 2x faster',
      intel: "The torch goes down twice as fast when it's on that thing. It soaks it up."
    },
    {
      id: 'beam_gaze_breaker',
      axis: 'BEAM OPTICS',
      clue: "<span>DOESN'T LIKE STARING:</span> 3s of torchlight and it rushes",
      intel: 'Look at it, then look away. Three seconds. After three seconds it takes it personally.'
    }
  ],
  // ACOUSTIC & MOVEMENT TRIGGERS
  [
    {
      id: 'sound_crank_hunter',
      axis: 'ACOUSTIC TRIGGER',
      clue: '<span>HEARS THE CRANK:</span> winding for 1.5s brings it to look',
      intel: "That winding noise carries. Every time I charge the torch there's something at the corner afterwards."
    },
    {
      id: 'sound_still_ambush',
      axis: 'ACOUSTIC TRIGGER',
      clue: '<span>PATIENT:</span> stand still for 4s and it comes up behind',
      intel: "Don't stand still. I thought standing still was clever. Keep walking. Please keep walking."
    },
    {
      id: 'sound_sprint_chaser',
      axis: 'ACOUSTIC TRIGGER',
      clue: '<span>FEELS RUNNING:</span> 3s of sprinting tells it where you are',
      intel: "Walk, don't run. It feels it through the deck. We had a sign for that by the pool."
    },
    {
      id: 'sound_low_batt_shark',
      axis: 'ACOUSTIC TRIGGER',
      clue: "<span>KNOWS WHEN YOU'RE LOW:</span> circles below 35% battery",
      intel: 'It waits for the battery to go. Under a third and it starts walking circles round you.'
    },
    {
      id: 'sound_proximity_hum',
      axis: 'ACOUSTIC TRIGGER',
      clue: '<span>COPIES FOOTSTEPS:</span> within 14m it walks in time with you',
      intel: "Those aren't your footsteps. Stop walking and count them."
    },
    {
      id: 'sound_panic_feeder',
      axis: 'ACOUSTIC TRIGGER',
      clue: '<span>LIKES PANIC:</span> whipping the camera round draws it in',
      intel: 'Keep the camera steady, love. It gets excited when you look around like that.'
    }
  ],
  // TERMINAL SABOTAGE & DISRUPTION DOCTRINE
  [
    {
      id: 'hunt_tape_camper',
      axis: 'HUNT DOCTRINE',
      clue: '<span>WATCHES THE LUGGAGE:</span> stands in doorways when you take a tape',
      intel: "It minds the bags. If you take something from one, look up. It'll be in a doorway."
    },
    {
      id: 'hunt_terminal_rusher',
      axis: 'HUNT DOCTRINE',
      clue: '<span>PULLS THE PLUG:</span> trips pumps and breakers while you work on them',
      intel: "It doesn't want the pumps on. It'll knock them out from under your hand."
    },
    {
      id: 'hunt_relentless',
      axis: 'HUNT DOCTRINE',
      clue: '<span>LONG STRIDE:</span> 12% faster towards the end of the crossing',
      intel: "It was slow when we left port. It isn't slow now. Use the corners."
    },
    {
      id: 'hunt_emp_aura',
      axis: 'HUNT DOCTRINE',
      clue: '<span>DIMS THE LIGHTS:</span> within 14m the lamps gutter',
      intel: "Watch the lamps. When they go brown it's in the corridor with you, whether you can see it or not."
    },
    {
      id: 'hunt_fake_retreat',
      axis: 'HUNT DOCTRINE',
      clue: '<span>ONLY PRETENDS TO LEAVE:</span> runs off, then circles back',
      intel: "When it runs away it isn't running away."
    },
    {
      id: 'hunt_siege_jammer',
      axis: 'HUNT DOCTRINE',
      clue: '<span>INTERRUPTS:</span> static knocks your hand off whatever you are holding',
      intel: "I had my hand on the switch and then I was on the floor. It didn't touch me. It just wanted me to stop."
    }
  ]
];

const ALL_TRAITS = BEHAVIOR_AXES.flat();

const CONFLICT_PAIRS = [
  ['strobe_berserk', 'strobe_repel'],
  ['strobe_berserk', 'strobe_paralyze'],
  ['beam_moth', 'beam_averse']
];

const PASSENGERS = [
  'R. VANCE', 'M. CHEN', 'D. MARCUS', 'E. REYES', 'J. KAEL', 'A. TORRES', 'S. HALE', 'K. LIN', 'V. NOVAK', 'T. MERCER',
  'P. SORENSON', 'C. OKAFOR', 'B. GALLAGHER', 'R. TAKAHASHI', 'L. KOVACS', 'G. MORENO', 'H. LINDQVIST', 'N. BECKETT'
];

// ============================================================================
// 2. SWITCHBOARD FACE
// ============================================================================
let junctionOffTex = null;
let junctionOnTex = null;

function getPowerJunctionTexture(isOnline = false) {
  if (!isOnline && junctionOffTex) return junctionOffTex;
  if (isOnline && junctionOnTex) return junctionOnTex;

  const w = 256, h = 512, c = document.createElement('canvas');
  c.width = w; c.height = h;
  const g = c.getContext('2d');

  const base = g.createLinearGradient(0, 0, w, h);
  base.addColorStop(0, '#3d3c33');
  base.addColorStop(0.5, '#4a483d');
  base.addColorStop(1, '#2e2c25');
  g.fillStyle = base;
  g.fillRect(0, 0, w, h);

  const addRust = (x, y, r, a = 0.75) => {
    const rg = g.createRadialGradient(x, y, 2, x, y, r);
    rg.addColorStop(0, `rgba(74, 30, 12, ${a})`);
    rg.addColorStop(0.5, `rgba(92, 42, 18, ${a * 0.65})`);
    rg.addColorStop(1, 'rgba(45, 20, 10, 0)');
    g.fillStyle = rg;
    g.beginPath();
    g.arc(x, y, r, 0, Math.PI * 2);
    g.fill();
  };
  for (let i = 0; i < 36; i++) {
    addRust((i * 73) % w, (i * 131) % h, 18 + (i % 35), 0.68);
  }

  for (let i = 0; i < 24; i++) {
    const x = 16 + (i * 10);
    const len = 80 + ((i * 57) % 320);
    const dg = g.createLinearGradient(0, 10, 0, 10 + len);
    dg.addColorStop(0, 'rgba(24, 16, 10, 0.65)');
    dg.addColorStop(1, 'rgba(24, 16, 10, 0)');
    g.fillStyle = dg;
    g.fillRect(x, 10, 3 + (i % 3), len);
  }

  g.strokeStyle = '#1b1814';
  g.lineWidth = 6;
  g.strokeRect(12, 12, w - 24, h - 24);
  g.strokeStyle = 'rgba(120, 112, 92, 0.25)';
  g.lineWidth = 2;
  g.strokeRect(16, 16, w - 32, h - 32);

  g.fillStyle = '#24211c';
  g.fillRect(28, 28, w - 56, 42);
  g.strokeStyle = '#5c5346';
  g.lineWidth = 1.5;
  g.strokeRect(28, 28, w - 56, 42);
  g.fillStyle = '#b5a88b';
  g.font = 'bold 14px monospace';
  g.fillText('SUB-STATION // B-04', 42, 47);
  g.fillStyle = '#8c7f65';
  g.font = '11px monospace';
  g.fillText('480V THREE-PHASE BUS', 42, 63);

  const drawAnalogGauge = (cx, cy, rad, label, valRatio) => {
    addRust(cx, cy + 8, rad + 12, 0.55);
    g.fillStyle = '#211d18';
    g.beginPath();
    g.arc(cx, cy, rad + 5, 0, Math.PI * 2);
    g.fill();

    const dialGr = g.createRadialGradient(cx, cy, 2, cx, cy, rad);
    if (isOnline) {
      dialGr.addColorStop(0, '#e3cfa1');
      dialGr.addColorStop(0.75, '#b89f6d');
      dialGr.addColorStop(1, '#6e5a36');
    } else {
      dialGr.addColorStop(0, '#8f8268');
      dialGr.addColorStop(0.75, '#6b604b');
      dialGr.addColorStop(1, '#3d3629');
    }
    g.fillStyle = dialGr;
    g.beginPath();
    g.arc(cx, cy, rad, 0, Math.PI * 2);
    g.fill();

    g.strokeStyle = '#241e18';
    g.lineWidth = 1.5;
    for (let t = 0; t <= 8; t++) {
      const a = Math.PI * 1.15 + (t / 8) * (Math.PI * 0.7);
      g.beginPath();
      g.moveTo(cx + Math.cos(a) * (rad - 11), cy + Math.sin(a) * (rad - 11));
      g.lineTo(cx + Math.cos(a) * (rad - 3), cy + Math.sin(a) * (rad - 3));
      g.stroke();
    }

    const needleAngle = Math.PI * 1.15 + valRatio * (Math.PI * 0.7);
    g.strokeStyle = '#4a120e';
    g.lineWidth = 2.2;
    g.beginPath();
    g.moveTo(cx, cy + 6);
    g.lineTo(cx + Math.cos(needleAngle) * (rad - 8), cy + Math.sin(needleAngle) * (rad - 8));
    g.stroke();

    g.strokeStyle = 'rgba(255, 250, 230, 0.22)';
    g.lineWidth = 1;
    g.beginPath();
    g.moveTo(cx - rad * 0.6, cy - rad * 0.5);
    g.lineTo(cx + rad * 0.1, cy + rad * 0.1);
    g.lineTo(cx + rad * 0.7, cy - rad * 0.2);
    g.stroke();

    g.fillStyle = '#241e18';
    g.font = 'bold 10px monospace';
    g.fillText(label, cx - 14, cy + 20);
  };

  drawAnalogGauge(76, 134, 40, 'VOLTS', isOnline ? 0.82 : 0.08);
  drawAnalogGauge(180, 134, 40, 'AMPS', isOnline ? 0.74 : 0.04);

  g.fillStyle = '#1b1815';
  g.fillRect(28, 198, w - 56, 185);
  g.strokeStyle = '#38322a';
  g.lineWidth = 2;
  g.strokeRect(28, 198, w - 56, 185);

  for (let r = 0; r < 3; r++) {
    const ry = 212 + r * 56;
    for (let col = 0; col < 2; col++) {
      const fx = col === 0 ? 40 : 136;
      g.fillStyle = '#2b2620';
      g.fillRect(fx, ry, 80, 42);
      g.strokeStyle = '#12100d';
      g.lineWidth = 2;
      g.strokeRect(fx, ry, 80, 42);

      g.fillStyle = '#6e472b';
      g.fillRect(fx + 10, ry + 8, 16, 26);
      g.fillRect(fx + 54, ry + 8, 16, 26);

      const px = fx + 40, py = ry + 21;
      const bulbGr = g.createRadialGradient(px, py, 1, px, py, 9);
      if (isOnline) {
        bulbGr.addColorStop(0, '#ffe399');
        bulbGr.addColorStop(0.5, '#c48d33');
        bulbGr.addColorStop(1, 'rgba(80, 50, 10, 0)');
      } else {
        bulbGr.addColorStop(0, '#cc4422');
        bulbGr.addColorStop(0.5, '#6e1c0c');
        bulbGr.addColorStop(1, 'rgba(40, 5, 0, 0)');
      }
      g.fillStyle = bulbGr;
      g.beginPath();
      g.arc(px, py, 9, 0, Math.PI * 2);
      g.fill();
    }
  }

  g.fillStyle = 'rgba(168, 130, 48, 0.55)';
  g.fillRect(36, 398, w - 72, 28);
  g.fillStyle = '#1f1b16';
  g.font = 'bold 13px monospace';
  g.fillText('CAUTION: HIGH VOLTAGE', 46, 417);

  for (let v = 0; v < 5; v++) {
    const vy = 440 + v * 10;
    g.fillStyle = '#14120f';
    g.fillRect(42, vy, w - 84, 4);
    g.fillStyle = 'rgba(140, 130, 110, 0.2)';
    g.fillRect(42, vy + 4, w - 84, 2);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  if (isOnline) junctionOnTex = tex;
  else junctionOffTex = tex;
  return tex;
}

// ============================================================================
// 3. SLOW-BURN ESCALATION & NON-LETHAL OBJECTIVE DISRUPTION CONTROLLER
// ============================================================================
function initInvestigationSystem(g) {
  if (!g || g._investigationReady) return;
  g._investigationReady = true;

  const lobbyEl = $('lobby');
  const levelEl = $('level');
  const flashEl = $('flash');
  const camDir = new THREE.Vector3();
  const toTarget = new THREE.Vector3();
  let store = null; try { store = window.localStorage; } catch { /* blocked */ }
  const settings = g.settings = new Settings(store, window.matchMedia?.('(prefers-reduced-motion: reduce)').matches), log = g.logbook = new Logbook(store);
  const comms = g.comms = new Comms(g, settings, L => ui.caption(L)), ui = g.ui = new UI(g, settings); g.pad = new Pad(g);

  // 1. THE BOOKING DESK
  $('lb-back')?.addEventListener('click', () => {
    if (g.mp) g.mp.fail('');
    $('lb-panel').style.display = 'none';
    $('lb-modes').style.display = '';
    $('lb-status').textContent = ''; ui.first('lobby');
  });

  // 2. START WITH FLASHLIGHT OFF
  function enforceFlashlightStartOff() {
    if (!g.flash) return;
    g.flash.on = false;
    g.flash.spot.intensity = 0;
    g.flash.fill.intensity = 0;
  }
  enforceFlashlightStartOff();

  /** Up the gangway. The first time, there is something to read and sign; after that it is in the logbook. */
  const enter = () => { log.brief(); lobbyEl.classList.add('hidden'); enforceFlashlightStartOff(); g.resume(); g.say('DECK 4. YOUR CABIN IS 0417.', 4200); g.mp?.roster(); };
  $('lb-solo')?.addEventListener('click', () => { g.audio?.init(); const sail = () => { embark(); enter(); }; if (log.d.briefed) sail(); else ui.brief(sail); });
  $('lb-enter')?.addEventListener('click', () => { g.audio?.init(); if (log.d.briefed) enter(); else ui.brief(enter); });
  /** Twice, for anything that can't be put back. */
  const sure = (id, fn) => $(id)?.addEventListener('click', () => { const b = $(id); if (b.dataset.sure) { delete b.dataset.sure; fn(); return; } b.dataset.sure = 1; b.textContent = 'SURE? TONIGHT WILL BE LOST'; });
  sure('ps-deck', () => { if (online()) { if (g.mp.isHost) g.mp.escape(); } else g.newLevel(); g.resume(); });
  sure('ps-leave', () => location.reload());

  // 3. IT CAN HEAR THE SWITCH [F]
  addEventListener('keydown', e => {
    if (e.code === 'KeyF' && !e.repeat && !g.stopped && hasMutation('beam_toggle_aggro')) {
      const m = g.monster;
      if (m && m.active && !g.dead && m.dist() < 20) {
        request({ act: 'click' });
      }
    }
  }, true);

  function updateDeckLabel() {
    if (levelEl) levelEl.textContent = String(4 - (g.level || 0));
    if (g.mp && !g.mp._deckLocked) {
      g.mp._deckLocked = true;
      g.mp.escape = function() {
        if (!this.isHost || state.missionComplete) return;
        if (state.runT > 5) { if (state.wakes <= 0) return end('lost'); state.keep = keepRun(); }          // everybody was lost: one second chance gone, for all of you
        const sameSeed = this.seed, sameDeck = Math.max(0, this.g.level);
        this.share.world('level', { seed: sameSeed, level: sameDeck });
        this.startLevel(sameSeed, sameDeck);
      };
    }
  }

  let spaceHeld = false; const using = () => spaceHeld && !g.stopped && !g.dead;                         // hands on something, and not on a panel
  addEventListener('blur', () => { spaceHeld = false; });
  addEventListener('keydown', e => {
    if (e.code === 'Space') spaceHeld = true;
  });
  addEventListener('keyup', e => {
    if (e.code === 'Space') spaceHeld = false;
  });

  const btnC = $('btn-c');
  if (btnC) {
    btnC.addEventListener('pointerdown', () => { spaceHeld = true; });
    btnC.addEventListener('pointerup', () => { spaceHeld = false; });
    btnC.addEventListener('pointercancel', () => { spaceHeld = false; });
  }

  let state = {
    seed: 1,
    phase: 1,
    tasks: [],
    mutations: [],
    profileCode: '',
    discoveredClues: [],
    propsGroup: null,
    props: [],
    beaconPos: null,
    beaconCell: -1,
    beaconDistMap: null,
    beaconGroup: null,
    uploadPct: 0,
    uploadJammed: false,
    jamTimer: 0,
    jam30Done: false,
    jam65Done: false,
    jam90Done: false,
    missionComplete: false,
    emfAccum: 0,
    pingTimer: 0,
    sabotageTimer: 0,
    disruptCooldown: 0,
    propLockoutTimer: 0, // Brief lockout when the monster trips/disrupts your terminal!
    holdPatience: 0,
    holdNoiseAccum: 0,
    lastCamYaw: 0,
    feintTimer: 0,
    traitTimers: new Map(),   // one set per player
    usedPuddles: new Set(),
    t: 0,
    menuYawBase: null,
    // Tonight (crossing.js), and how it has gone so far
    plan: planCrossing(1, { first: true }), dif: 'rough', wakes: 2, papers: 0, runT: 0, deaths: 0, ending: null, keep: null, strand: null, first: false, undone: new Set(), undoT: 0, ringT: 0, stillT: 0,
    // The first act (opening.js), what has been found, and what there is still to say about it
    stage: 1, opening: null, meet: new Encounter(), book: new Casebook(), credit: new Map(), past: [], pend: null, synced: false, filmed: null, sawIt: null, preludeT: 0, loose: false
  };
  state.opening = planOpening(state.plan); state.dif = log.d.sea;

  function pulseScreenTint(hexColor, alpha = 0.35, ms = 450) {
    if (!flashEl || settings.reduced) return;
    flashEl.style.background = hexColor;
    flashEl.style.opacity = String(alpha);
    setTimeout(() => {
      flashEl.style.opacity = '0';
      setTimeout(() => { flashEl.style.background = '#fff'; }, 300);
    }, ms);
  }

  const known = () => state.phase > 1 || state.stage >= PURSUIT;                                         // until you have seen it, none of what they say about it is about anything
  const renderCluesHUD = () => ui.clues((known() ? state.discoveredClues : []).map(i => state.mutations[i]?.clue).filter(Boolean));

  function rollTraitsForDeck(seedInput) {
    const chaosSeed = g.mp?.coop ? ((seedInput ^ 0xA5A5F00D) >>> 0) : trueChaosSeed();
    const rng = mulberry32(chaosSeed);

    const pool = [...ALL_TRAITS];
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [pool[i], pool[j]] = [pool[j], pool[i]];
    }

    const wantCount = rng() < 0.45 ? 5 : 4;
    const picked = [];
    for (const candidate of pool) {
      if (picked.length >= wantCount) break;
      const conflicts = CONFLICT_PAIRS.some(
        ([a, b]) => (candidate.id === a && picked.some(p => p.id === b)) ||
                    (candidate.id === b && picked.some(p => p.id === a))
      );
      if (!conflicts) picked.push(candidate);
    }

    state.profileCode = picked.map(t => t.id.slice(0, 2).toUpperCase()).join('-') + '-' + (10 + Math.floor(rng() * 89));
    state.mutations = picked;
    state.discoveredClues = [];
    renderCluesHUD();
  }

  function hasMutation(id) {
    // The notes describe what it did to somebody else. It is under no obligation.
    return state.mutations.some(m => m.id === id) && g.monster?.mind?.honours(id) !== false;
  }

  // Co-op Network Bridge
  if (g.share && !g.share._invHooked) {
    g.share._invHooked = true;
    const origApplyWorld = g.share.applyWorld.bind(g.share);
    g.share.applyWorld = function(d) {
      if (d.e === 'inv-event') {
        handleNetworkInvestigationEvent(d, true);
        return;
      }
      origApplyWorld(d);
    };
  }

  function broadcastInvEvent(payload) {
    if (g.share?.on) {
      g.share.world('inv-event', payload);
    } else {
      handleNetworkInvestigationEvent(payload, false);
    }
  }

  // ==========================================================================
  // CO-OP: THE HOST KEEPS THE LIST
  // Clients ask; the host decides, changes its own copy, and sends everybody the result.
  // The whole of it goes out now and then as well, so a late arrival, a reconnection or a
  // lost message always ends up with the same list as everybody else.
  // ==========================================================================
  const online = () => !!g.share?.on, hosting = () => !online() || g.share.host, myId = () => g.mp?.peer?.id || 'local';
  /** Something this player did. On the host, and alone, it simply happens. */
  function request(d) { if (hosting()) return answer(d, myId()); g.share.world('inv-event', d); }
  const asProp = d => state.props.find(p => p.type === d.pType && p.idx === d.idx);
  function answer(d, from) {
    if (d.act === 'tape' || d.act === 'prop-done') { const p = asProp(d.act === 'tape' ? { pType: 'tape', idx: d.idx } : d); if (!p || p.done || shut(p)) return; broadcastInvEvent({ act: d.act, idx: d.idx, pType: d.pType, by: from }); g.monster?.hear?.(p.type, p.pos.x, p.pos.z, 45, from); }
    else if (d.act === 'paper') { const p = asProp({ pType: 'paper', idx: d.idx }); if (!p || p.done) return; broadcastInvEvent({ act: 'prop-done', pType: 'paper', idx: d.idx, by: from }); }
    else if (d.act === 'residue') { if (!Number.isInteger(d.seq) || state.usedPuddles.has(d.seq)) return; state.usedPuddles.add(d.seq); achieve('residue', from); }
    else if (d.act === 'task') { if (['film1', 'stalk', 'film3', 'film4', 'close'].includes(d.taskId)) achieve(d.taskId, from); }
    else if (d.act === 'strobe' && Number.isFinite(d.dist)) strobe(from, d.dist);
    else if (d.act === 'click') notices(from, 'PATROL');
    else if (d.act === 'unjam') { if (state.uploadJammed) broadcastInvEvent({ act: 'beacon-state', jammed: false, pct: state.uploadPct }); }
    dirty();
  }
  /** Somebody did one of the things that aren't a matter of holding anything down. */
  function achieve(id, by) {
    if (id === 'film1' && state.phase === 1 && state.stage < ENCOUNTER) { state.filmed ||= by; return; }                       // early. It will count when it is asked for
    if (!state.tasks.some(t => t.id === id && t.cur < t.need)) return; if (id === 'film1') broadcastInvEvent({ act: 'found', id: 'sighting-tape', by }); broadcastInvEvent({ act: 'task', taskId: id, amt: 1, by });
  }
  /** It has learned that about somebody because of what they are, or did: see the notes. */
  function notices(id, ...modes) { const m = g.monster; if (!m?.active || !m.idea) return; const p = m.idea(id); if (!p || m.tac || m.occupied > 0) return; m.target = id; m.known = { x: p.x, z: p.z, cell: p.cell, time: m.age }; if (modes.includes(m.mode)) m.change('STALK'); }
  let syncT = 0, isDirty = false; const dirty = () => { isDirty = true; };
  g.missionState = () => ({ sea: +g.sea.t.toFixed(2), dif: state.dif, wakes: state.wakes, papers: state.papers, deaths: state.deaths, runT: Math.round(state.runT), end: state.ending, seed: state.seed, phase: state.phase, stage: state.stage, ev: state.book.pack(), cr: [...state.credit].map(([id, c]) => [id, c.name, c.n]), tasks: state.tasks.map(t => [t.id, t.cur]), props: state.props.map(p => [p.type, p.idx, +p.progress.toFixed(2), p.done ? 1 : 0, p.by || '']), clues: state.discoveredClues, pct: +state.uploadPct.toFixed(2), jam: state.uploadJammed ? +state.jamTimer.toFixed(1) : 0, done: state.missionComplete, emf: Math.floor(state.emfAccum), trust: Object.fromEntries(state.mutations.map(m => [m.id, g.monster?.mind?.honours(m.id) !== false])) });
  g.applyMission = s => {
    if (!s || hosting() || s.seed !== state.seed) return; g.sea.follow(s.sea);
    if (s.dif && s.dif !== state.dif) { state.dif = seaOf(s.dif); applyRules(); } if (Number.isFinite(s.wakes)) state.wakes = s.wakes; if (Number.isFinite(s.deaths)) state.deaths = s.deaths; if (Number.isFinite(s.runT) && Math.abs(s.runT - state.runT) > 3) state.runT = s.runT;
    if (s.phase < state.phase || s.phase === 1 && state.phase === 1 && s.stage < state.stage) { const seed = state.seed; setupDeck(seed); }
    const behind = catchUp(state, { phase: s.phase, stage: s.stage || STAGES.length }, state.synced), late = !state.synced && (behind.length || s.runT > 20); state.synced = true;
    for (const q of behind) q.phase === state.phase ? startStage(q.stage, !q.loud) : startPhase(q.phase, !q.loud); if (late) state.pend = state.knew === s.seed ? null : { t: 1.6, late: true };
    if (Number.isFinite(s.papers)) state.papers = s.papers; openWay(); if (state.book.merge(s.ev).length) { for (const e of state.book.items) log.noted(e.id); ui.mark('evidence'); } if (Array.isArray(s.cr)) state.credit = new Map(s.cr.map(([id, name, n]) => [id, { name, n }]));
    for (const [id, cur] of s.tasks || []) { const t = state.tasks.find(q => q.id === id); if (t) t.cur = cur; }
    for (const [type, idx, progress, done, by] of s.props || []) { const p = state.props.find(q => q.type === type && q.idx === idx); if (!p) continue; p.by = by || p.by; if (done && !p.done) finish(p, true); else if (!done && p.done) unfinish(p); else if (!p.beingHeld) p.progress = progress; }
    if (Array.isArray(s.clues) && s.clues.length !== state.discoveredClues.length) { state.discoveredClues = s.clues.slice(); renderCluesHUD(); }
    state.uploadPct = s.pct || 0; state.uploadJammed = s.jam > 0; state.jamTimer = s.jam || 0; if (s.trust && g.monster?.mind) g.monster.mind.trust = s.trust;
    if (s.end && !state.missionComplete) end(s.end, true); renderObjectivesHUD();
  };
  /** Runs on the host: what other people are holding down, and how often everybody gets the list. */
  function hostTick(dt) {
    if (!online() || !g.share.host) return;
    for (const r of g.mp.remotes.values()) {
      const h = r.alive && r.holding; if (!h) continue;
      if (h[0] === 'beacon') { if (state.beaconPos && state.phase === 5 && !state.missionComplete) { triggerMonsterObjectiveSabotage(state.beaconPos, state.beaconCell, null, dt, r.id); } continue; }
      const p = state.props.find(q => q.type === h[0] && q.idx === h[1]); if (!p || p.done) continue;
      if (!p.beingHeld) p.progress = Math.min(p.needTime * .99, h[2]); triggerMonsterObjectiveSabotage(p.pos, p.cell, p, dt, r.id);
      if (!QUIET.has(p.type) && p.progress / p.needTime >= .5 && p.sabotageMilestone < 1) { p.sabotageMilestone = 1; g.monster?.noise?.('work', p.pos.x, p.pos.z, r.id); }
    }
    if ((syncT -= dt) <= 0 || isDirty && syncT < 2.8) { syncT = 3; isDirty = false; g.mp.broadcast({ t: 'mission', s: g.missionState() }); }
  }
  const beaconHeldBy = () => { let n = 0; if (online()) for (const r of g.mp.remotes.values()) if (r.alive && r.holding?.[0] === 'beacon') n++; return n; };
  g.invRequest = (d, from) => { if (hosting()) answer(d, from); };
  /** What this player has their hands on, for everybody else. */
  g.holdingNow = () => { if (g.dead) return null; for (const p of state.props) if (p.beingHeld) return [p.type, p.idx, +p.progress.toFixed(2)]; return state.holdingBeacon ? ['beacon', 0, 0] : null; };
  /** Is somebody standing there with their hands full? Anything watching them could tell. */
  g.workingAt = (x, z) => { for (const p of state.props) if (!p.done && Math.hypot(p.pos.x - x, p.pos.z - z) < 3.2) return true; return !!state.beaconPos && Math.hypot(state.beaconPos.x - x, state.beaconPos.z - z) < 3.6; };
  /** Everywhere on this deck with something left to do. It lives here; it knows where the pumps are. */
  g.workSites = () => { if (state.missionComplete) return []; if (state.phase === 5) return state.beaconCell >= 0 ? [state.beaconCell] : []; const out = []; for (const p of state.props) if (!p.done && !shut(p) && state.tasks.some(t => t.id === p.type && t.cur < t.need)) out.push(p.cell); return out; };

  const nameOf = id => id === myId() ? g.mp?.coop ? g.mp.name : 'YOU' : g.mp?.remotes.get(id)?.name || state.credit.get(id)?.name || 'SOMEBODY', byline = id => online() ? 'FOUND BY ' + (id === myId() ? 'YOU' : nameOf(id)) : '';
  /** For the last page, and the logbook: who found how much. */
  function credit(id) { if (!id) return; const c = state.credit.get(id) || { name: nameOf(id), n: 0 }; c.n++; state.credit.set(id, c); }
  /** Things you can do without anything minding the noise. */
  const QUIET = new Set(['tape', 'paper', 'manifest', 'defect', 'cctv']);
  /** There, but not yet any use: the recorder is still winding back, and nobody has rung. */
  const shut = p => state.phase === 1 && (p.type === 'cctv' && state.stage < 3 || p.type === 'phone' && state.stage < PURSUIT);
  /** Something for the logbook. Whoever found it reads it now; the others are handed a copy. */
  function found(id, by, loud = true) {
    const E = EVIDENCE[id]; if (!E || !state.book.add(id, online() ? nameOf(by) : '', by || '')) return; log.noted(id); ui.mark('evidence'); if (!loud) return;
    const mine = !by || by === myId(); if (mine) comms.page(E.source, E.text);
    ui.ticket({ from: id.startsWith('sighting') ? 'you' : E.kind === 'REPORT' ? 'office' : 'ship', tag: 'EVIDENCE · ' + E.kind, title: E.title, text: mine ? '' : E.text, status: online() ? '' : 'IN THE LOGBOOK', by: byline(by), ms: mine ? 6500 : 0 });
  }
  function finish(p, quiet, by) {
    p.done = true; p.progress = p.needTime; p.beingHeld = false; if (by) { p.by = online() ? nameOf(by) : ''; credit(by); } const u = p.mesh?.userData;
    if (p.type === 'paper') { p.mesh.visible = false; if (!quiet) { state.papers++; readPaper(by); openWay(); } return; }
    if (p.type === 'way') { if (!quiet && hosting()) end(state.plan.strand); return; }
    const E = evidenceOf(state.opening, p.type, p.idx);
    if (E) {
      if (p.type === 'manifest') u.show({ read: true, variant: E, act: state.phase }); else if (p.type === 'defect') u.light.intensity = .12; else u.show(1, 0);
      found(E, by, !quiet); if (!quiet) { comms.relay(); g.say(TASKS[p.type].done, 1800); } return;
    }
    if (p.type === 'tape') {
      if (p.tapeMesh) p.tapeMesh.visible = false; if (p.ledLight) p.ledLight.intensity = .25;
      const clueIdx = p.idx % state.mutations.length; if (!state.discoveredClues.includes(clueIdx)) { state.discoveredClues.push(clueIdx); renderCluesHUD(); } ui.mark('recordings');
      if (p.tapeData && !quiet) comms.tape(p.tapeData.header, p.tapeData.transcript); return;
    }
    if (u?.light) { u.light.color.setHex(0xd9b36c); u.light.intensity = 2.6; }
    if (u?.frontPlate) u.frontPlate.material.map = getPowerJunctionTexture(true);
    if (u?.bulbMat) u.bulbMat.color.setHex(0xffd480);
    if (u?.leverPivot) u.leverPivot.rotation.x = 0.85; if (u?.steam) { u.steam(0, 0, false); u.wheel.rotation.z = -14; }
    if (!quiet) {
      g.audio?.tone?.(1120, 0.3, 0.08, 'triangle', p.pos); comms.relay(); g.say(TASKS[p.type]?.done || '', 2200);
      if (p.type === 'phone') { const i = Math.abs((state.seed >>> 3) + p.idx * 4 + (log.first ? 3 : 0)) % CALLS.length, c = CALLS[i]; log.called(i); ui.mark('recordings'); comms.phone(`<i>*${c[0]}*</i> “${c[1]}”`); }
    }
  }
  /** Something has been at it since. */
  function unfinish(p, quiet = true) {
    p.done = false; p.progress = p.needTime * .45; p.sabotageMilestone = 1; const u = p.mesh?.userData; if (u?.light) { u.light.color.setHex(0xd8471c); u.light.intensity = 2.4; } if (u?.frontPlate) u.frontPlate.material.map = getPowerJunctionTexture(false); if (u?.bulbMat) u.bulbMat.color.setHex(0xb83b1a);
    if (quiet) return; const t = state.tasks.find(q => q.id === p.type); if (t) t.cur = Math.max(0, t.cur - 1);
    g.audio?.pop?.(p.pos); g.audio?.squelch?.(p.pos, 9, 2); ui.alarm(p.type === 'relay' ? 'BILGE PUMP' : 'BREAKER', p.type === 'relay' ? 'STOPPED. NOT BY YOU' : 'OPENED. NOT BY YOU', 6000, true); comms.relay(false); renderObjectivesHUD();
  }

  // ══════════════════════════════════════════════════════════════════════════
  // THE CROSSING: what kind of night it is, what is read, and how it ends
  // ══════════════════════════════════════════════════════════════════════════
  function applyRules() { g.rules = rulesFor(state.dif, state.plan.night); g.setFog(); g.setAct(state.phase, state.runT < 1); }
  /** Alone: a new night, with a story you haven't finished yet. */
  function embark() {
    cheats.stop();
    log.boarded(); state.first = log.d.runs === 1; state.strand = log.next(); state.dif = log.d.sea; state.keep = null; g.level = -1; g.newLevel(trueChaosSeed());
  }
  function keepRun() { return { m: g.missionState(), mutations: state.mutations, profile: state.profileCode, past: state.past, filmed: state.filmed, first: state.first, strand: state.plan.strand, undone: state.undone, deaths: state.deaths + 1, runT: state.runT }; }
  /** Back in the cabin with everything you had done still done. */
  function restore(k) {
    const s = k.m; state.mutations = k.mutations; state.profileCode = k.profile; state.undone = k.undone; state.deaths = k.deaths; state.runT = k.runT; state.wakes = s.wakes - 1;
    while (state.phase < s.phase) startPhase(state.phase + 1, true); if (state.phase === 1) while (state.stage < s.stage) startStage(state.stage + 1, true); state.pend = null; state.past = k.past; state.filmed = k.filmed; state.papers = s.papers; state.book.merge(s.ev); state.credit = new Map(s.cr.map(([id, name, n]) => [id, { name, n }]));
    for (const [id, cur] of s.tasks) { const t = state.tasks.find(q => q.id === id); if (t) t.cur = cur; } state.emfAccum = state.tasks.find(t => t.id === 'emf')?.cur || 0;
    for (const [type, idx, progress, done, by] of s.props) { const p = state.props.find(q => q.type === type && q.idx === idx); if (!p) continue; p.by = by; if (done) finish(p, true); else p.progress = progress * .75; }
    state.discoveredClues = s.clues.slice(); renderCluesHUD(); state.uploadPct = Math.max(0, s.pct - 15); state.jam30Done = state.uploadPct >= 30; state.jam65Done = state.uploadPct >= 65; openWay(); state.paQueue = []; g.stage = g.stageGoal; g.water = g.waterGoal; g.world.settle(g.stage); renderObjectivesHUD();
    g.flash.battery = .55; dirty();
  }
  /** What the panel says when you come round. */
  const waking = () => `${WAKE[state.deaths % WAKE.length].replace('YOU WAKE IN 0417. ', '')} ${state.wakes > 0 ? `IT WILL LET YOU WAKE UP ${state.wakes === 1 ? 'ONCE' : state.wakes + ' TIMES'} MORE.` : 'THERE IS NO WAKING UP FROM THE NEXT ONE.'} EVERYTHING YOU DID IS STILL DONE.`;
  function readPaper(by) {
    const S = PAPER[state.plan.strand]; let n = log.found(state.plan.strand); if (n < 0 || online()) n = Math.min(PAPERS, state.papers) - 1; const pg = S.pages[clamp(n, 0, PAPERS - 1)];
    if (!by || by === myId() || online()) comms.page(`${S.who}. ${pg[0]}`, pg[1]); ui.mark('papers'); if (online()) ui.ticket({ from: 'you', tag: 'PAPERS', title: `PAGE ${state.papers} OF ${PAPERS}`, by: byline(by), ms: 5000 });
    if (state.papers % 2 === 0 && SEAS[state.dif].wakes) { state.wakes++; setTimeout(() => { if (!g.dead) g.say('SOMEBODY ELSE KNOWS YOU ARE HERE. YOU MAY WAKE UP ONCE MORE.', 4200); }, 1600); }
    if (state.papers === PAPERS_NEEDED) setTimeout(() => { if (!g.dead) ui.ticket({ from: 'you', title: 'THERE IS ANOTHER WAY OFF', text: 'You have read enough of this to know what they were going to do.', where: state.phase === 5 ? WAY[state.plan.strand].name : 'NOT UNTIL THE LAST ACT' }); }, 5000); renderObjectivesHUD();
  }
  /** Four papers and the last act: there is something else on this deck to put your hands on. */
  function openWay() {
    if (state.phase !== 5 || state.papers < PAPERS_NEEDED || state.missionComplete || state.props.some(p => p.type === 'way')) return; spawnPhaseProps('way', 1, 7, 171, 32);
  }
  const HEARD = { radio: 'radio', engineer: 'pa', purser: 'page', tapes: 'tape' };
  function end(id, told) {
    if (state.missionComplete || !ENDING[id]) return; if (!told && online()) { if (!hosting()) return; }
    state.missionComplete = true; state.ending = id; dirty(); if (online()) log.d.runs++; state.pend = null; comms.hush(); ui.clear(); const E = ENDING[id], m = g.monster, fresh = log.ended(id, state.runT, state.dif), lost = id === 'lost'; log.past({ sea: state.dif, night: state.plan.night, t: Math.round(state.runT), end: id });
    if (hosting()) { m.endTactic?.(); m.active = false; m.group.visible = false; m.respawn = 1e9; } g.jumpscare?.stop?.(); if (g.dark) g.powerOn(true);
    if (!lost) { g.audio?.tone?.(1046, 0.6, 0.12, 'triangle'); comms.say(HEARD[id], E.who, E.line, { now: true, mute: id === 'purser', ms: 8800 }); if (id !== 'radio') g.audio?.creak?.(null, 1.4); }
    renderObjectivesHUD(); setTimeout(() => { if (state.ending === id) report(id, fresh); }, lost ? 200 : 9000);
  }
  function report(id, fresh) {
    const E = ENDING[id], el = $('report'); if (!el) return; g.over = true; try { g.player.controls.unlock(); } catch { /* wasn't locked */ } $('start').classList.add('hidden'); $('journal').classList.add('hidden'); g.reading = false; comms.hush(); ui.mark('endings');
    const S = PAPER[state.plan.strand], mine = !online() || g.share.host, N = NIGHTS[state.plan.night].name, others = Object.keys(ENDING).filter(k => k !== 'lost');
    $('rp-title').textContent = E.title; $('rp-text').textContent = E.text; $('rp-tag').textContent = log.kept ? 'TEST CROSSING · NOT KEPT' : id === 'lost' ? 'END OF TAPE' : fresh ? 'AN ENDING YOU HAD NOT SEEN' : 'END OF CROSSING';
    $('rp-list').innerHTML = [['SEA', SEAS[state.dif].name + (N ? ' · ' + N : '')], ['TIME ABOARD', clockOf(Math.round(state.runT)) + (id !== 'lost' && !log.kept && log.d.best[state.dif] ? ` · BEST ${clockOf(log.d.best[state.dif])}` : '')], ['TIMES YOU DIED', state.deaths + (id === 'lost' ? 1 : 0)], ['PAPERS TONIGHT', `${state.papers}/${PAPERS} · ${S.who}`], ['EVIDENCE TONIGHT', state.book.items.map(e => EVIDENCE[e.id]?.title).filter(Boolean).join(' · ') || 'NONE'], ['ENDINGS SEEN', `${log.endings}/${others.length} · ` + others.map(k => log.d.ends[k] ? ENDING[k].title : '— — —').join(' · ')]].map(([k, v]) => `<div><span>${k}</span><i>${v}</i></div>`).join('');
    $('rp-crew').innerHTML = online() && state.credit.size ? [...state.credit.values()].sort((a, b) => b.n - a.n).map(c => `<div><span>${String(c.name).replace(/[<>&]/g, '')}</span><i>FOUND OR FINISHED ${c.n} ${c.n === 1 ? 'THING' : 'THINGS'}</i></div>`).join('') : '';
    const unread = ['engineer', 'purser', 'tapes'].reduce((n, k) => n + PAPERS - log.read(k), 0);
    $('rp-hint').textContent = log.kept ? 'THE TEST MENU WAS USED, SO NONE OF THIS GOES IN YOUR LOGBOOK. SAIL AGAIN FOR ONE THAT DOES.' : id === 'lost' ? 'IT HEARS RUNNING, WINDING AND THE TELEPHONE. IT DOES NOT HEAR SOMEBODY STANDING STILL IN THE DARK.' : fresh && log.endings === 1 ? 'STORM IS NOW OPEN. AND THE RADIO WAS NOT THE ONLY WAY OFF.' : unread ? `${unread} PAGES ABOARD THAT YOU HAVE NOT READ` : 'YOU HAVE READ EVERYTHING ANYBODY WROTE DOWN.';
    const b = $('rp-again'); b.disabled = !mine; b.textContent = mine ? 'SAIL AGAIN' : 'WAITING FOR THE HOST'; el.classList.remove('hidden'); ui.first('report');
  }
  const closeReport = () => { g.over = false; $('report')?.classList.add('hidden'); };
  $('rp-again')?.addEventListener('click', () => {
    closeReport();
    if (online()) { if (!g.share.host) return; const seed = trueChaosSeed() | 0; state.keep = null; g.share.world('level', { seed, level: 0 }); g.mp.startLevel(seed, 0); return; }
    g.dead = false; embark(); g.resume();
  });
  $('rp-menu')?.addEventListener('click', () => location.reload());

  // The quay: how rough, and what you have found out so far
  function drawLobby() {
    for (const b of document.querySelectorAll('#lb-sea button')) { const id = b.dataset.sea, open = id !== 'storm' || log.stormOpen, on = log.d.sea === id; b.disabled = !open; b.classList.toggle('on', on); b.setAttribute('aria-checked', String(on)); b.textContent = SEAS[id].name; }
    $('lb-blurb').textContent = SEAS[log.d.sea].blurb + '.' + (log.stormOpen ? '' : ' Storm opens once you have finished a crossing.'); const pages = ['engineer', 'purser', 'tapes'].reduce((n, k) => n + log.read(k), 0);
    $('lb-log').textContent = log.first ? '' : `Crossings ${log.d.runs}. Endings ${log.endings} of 4. Pages read ${pages} of ${PAPERS * 3}.`;
  }
  for (const b of document.querySelectorAll('#lb-sea button')) b.addEventListener('click', () => { log.d.sea = log.allowed(b.dataset.sea); log.save(); if (hosting()) { state.dif = log.d.sea; state.wakes = SEAS[state.dif].wakes; applyRules(); dirty(); renderObjectivesHUD(); } drawLobby(); });
  drawLobby();

  /** Everything the logbook wants to know. It asks when it is opened. */
  ui.book = () => {
    const ev = log.d.ev, ids = Object.keys(EVIDENCE).filter(i => ev[i]), read = Object.fromEntries(['engineer', 'purser', 'tapes'].map(k => [k, log.read(k)])), on = !g.inLobby || state.runT > 0, m = mission();
    return {
      seed: state.seed, current: on && !state.missionComplete ? { ...m, tasks: taskList(true) } : null, done: on ? state.past.slice().reverse().map(title => ({ title })) : [], tonight: on ? state.book.items : [], ev,
      tapes: on ? state.props.filter(p => p.type === 'tape' && p.done).map(p => ({ ...p.tapeData, clue: known() ? state.mutations[p.idx % state.mutations.length]?.clue : '', by: p.by })) : [], calls: log.d.calls, read,
      people: ['office', 'purser', 'cabin', ...(read.engineer || ids.some(i => i.startsWith('defect')) ? ['engineer'] : []), ...(ids.some(i => i.startsWith('sighting')) ? ['it'] : [])], crew: g.mp?.coop ? g.mp.people().map(p => ({ name: p.name, n: state.credit.get(p.id)?.n || 0 })) : [],
      questions: openQuestions(ids, read, log.d.ends, EVIDENCE, PAGE_RAISES), runs: log.d.runs, best: log.d.best, past: log.d.past, ends: log.d.ends
    };
  };
  ui.doing = type => type === 'beacon' ? 'BEACON' : type === 'paper' ? 'READING' : type === 'way' ? WAY[state.plan.strand].name : TASKS[type]?.near;

  function handleNetworkInvestigationEvent(d) {
    if (d.act === 'tape' || d.act === 'prop-done') {
      const p = asProp(d.act === 'tape' ? { pType: 'tape', idx: d.idx } : d);
      if (p && !p.done) { finish(p, false, d.by); advanceTask(p.type, 1, true); }
    } else if (d.act === 'undone') {
      const p = asProp(d); if (p?.done) unfinish(p, false);
    } else if (d.act === 'task') {
      if (d.by) credit(d.by); advanceTask(d.taskId, d.amt || 1, true);
    } else if (d.act === 'found') {
      found(d.id, d.by);
    } else if (d.act === 'pa') {
      const text = d.i < 0 ? NIGHTS[state.plan.night].pa : PA[d.ph]?.[d.i]; if (text && !g.inLobby) g.announce(text);
    } else if (d.act === 'beacon-state') {
      state.uploadJammed = !!d.jammed;
      if (typeof d.pct === 'number') state.uploadPct = Math.max(state.uploadPct, d.pct);
      if (d.jamTimer) state.jamTimer = d.jamTimer;
      if (d.jammed) { g.glitch?.(); ui.alarm('NO SIGNAL', 'IT IS SITTING ON THE AERIAL. USE THE FLASH, OR LAST 12 SECONDS', 6000); g.audio?.pop?.(state.beaconPos); }
      renderObjectivesHUD();
    } else if (d.act === 'shock') {
      if (d.to === myId()) triggerDisruptionShock(state.props.find(p => p.type === d.pType && p.idx === d.idx), d.text);
    } else if (d.act === 'help') {
      const p = asProp(d); if (d.to === myId()) { if (p) p.progress = Math.min(p.needTime * .98, p.progress + p.needTime * .22); g.say('SOMETHING IS PUSHING FROM THE OTHER SIDE.', 2600); }
      if (!d.pType) state.uploadPct = Math.min(99, state.uploadPct + 7);
    }
  }

  function isFloor(w, x, z) {
    if (x < 0 || z < 0 || x >= w.n || z >= w.n) return false;
    return w.flatGrid ? w.flatGrid[x * w.n + z] === 0 : w.grid[x]?.[z] === 0;
  }

  function buildDistanceMap(w, bx, bz) {
    const n = w.n, N = n * n;
    const dist = new Int32Array(N).fill(-1);
    const q = new Int32Array(N);
    let head = 0, tail = 0;
    const start = bx * n + bz;
    if (start < 0 || start >= N) return dist;
    dist[start] = 0;
    q[tail++] = start;

    while (head < tail) {
      const cur = q[head++];
      const cx = (cur / n) | 0, cz = cur % n, nextD = dist[cur] + 1;
      for (let i = 0; i < 4; i++) {
        const nx = cx + DIRS[i][0], nz = cz + DIRS[i][1];
        if (!isFloor(w, nx, nz)) continue;
        const k = nx * n + nz;
        if (dist[k] === -1 && w.goes(cur, k, i)) {
          dist[k] = nextD;
          q[tail++] = k;
        }
      }
    }
    return dist;
  }

  /** The ones set aside for it in the engine room: upstairs, downstairs, upstairs. Nearly always enough; anywhere will do for the rest. */
  function stationCells(count, high) {
    const w = g.world, taken = new Set(state.props.map(p => p.cell)), all = [...w.stations?.keys() || []].filter(id => !taken.has(id)), up = all.filter(id => w.level[id]), low = all.filter(id => !w.level[id]), out = [];
    while (out.length < count && (up.length || low.length)) { const from = (high || out.length % 2 === 0) && up.length || !low.length ? up : low; out.push(from.shift()); } return out;
  }
  function pickSpreadCells(count, minSteps, salt = 1, requireWall = false) {
    const w = g.world, n = w.n;
    let sx = state.origin ? state.origin[0] : n >> 1, sz = state.origin ? state.origin[1] : n >> 1;   // where everybody woke up, so that every peer lays them out alike
    if (!isFloor(w, sx, sz)) {
      sx = n >> 1; sz = n >> 1;
    }
    const spawnDist = buildDistanceMap(w, sx, sz);
    const chosen = [];
    const occupied = new Set(state.props.map(p => p.cell));

    for (let k = 0; k < count; k++) {
      let bestCell = -1, bestScore = -Infinity;
      // Keep them well apart, but on a cramped deck close together beats missing
      for (let gap = 6; gap >= 0 && bestCell < 0; gap -= 3) for (let id = 0; id < n * n; id++) {
        if (occupied.has(id) || !w.flat(id) || w.stations?.has(id)) continue;
        const d0 = spawnDist[id];
        if (d0 < minSteps || d0 > 22) continue;
        const cx = (id / n) | 0, cz = id % n;

        let wallNeighbors = 0;
        for (const [dx, dz] of DIRS) {
          if (w.isWall(cx + dx, cz + dz)) wallNeighbors++;
        }
        if (requireWall && !w.bareWalls(cx, cz).length) continue;

        let minOther = 999;
        for (const c of chosen) {
          const ox = (c / n) | 0, oz = c % n;
          minOther = Math.min(minOther, Math.hypot(cx - ox, cz - oz));
        }
        if (minOther < gap) continue;

        const hash = Math.sin(id * 12.9898 + (k + salt) * 78.233 + state.seed) * 43758.5453;
        const frac = hash - Math.floor(hash);
        const wallBonus = wallNeighbors > 0 ? 12 : 0;
        const score = Math.min(minOther, 16) * 1.4 - d0 * 0.25 + wallBonus + frac * 5;
        if (score > bestScore) {
          bestScore = score;
          bestCell = id;
        }
      }
      if (bestCell >= 0) {
        chosen.push(bestCell);
        occupied.add(bestCell);
      }
    }
    return chosen;
  }

  // ============================================================================
  // 4. PROPS
  // ============================================================================
  const glow = (color, intensity) => g.lighting.makeGlow(color, intensity);
  /** Prefer a wall nothing is mounted on; never a gap. */
  const wallFor = (cx, cz) => g.world.stations?.get(cx * g.world.n + cz) || g.world.bareWalls(cx, cz)[0] || DIRS.find(([dx, dz]) => g.world.isWall(cx + dx, cz + dz)) || null;

  function clearAllProps() {
    if (state.propsGroup) {
      state.propsGroup.traverse(o => {
        if (o.geometry && !o.isSprite) o.geometry.dispose();
        if (o.material && !isSharedPropMaterial(o.material)) o.material.dispose();
      });
      g.scene.remove(state.propsGroup);
      state.propsGroup = g.props = null;
    }
    state.props = [];
    if (state.beaconGroup) {
      state.beaconGroup.traverse(o => {
        if (o.geometry && !o.isSprite) o.geometry.dispose();
        if (o.material && !isSharedPropMaterial(o.material)) o.material.dispose();
      });
      g.scene.remove(state.beaconGroup);
      state.beaconGroup = null;
    }
    state.beaconPos = null;
    state.beaconCell = -1;
    state.beaconDistMap = null;
    ui.compass(null);
  }

  function buildTapeTranscript(seedVal, idx, mut) {
    const rng = mulberry32((seedVal ^ ((idx + 1) * 0x85EBCA6B)) >>> 0);
    const pick = arr => arr[Math.floor(rng() * arr.length)];
    const who = pick(PASSENGERS), cabin = '04' + String(1 + Math.floor(rng() * 40)).padStart(2, '0');
    const how = [['wind, a child laughing', 'the laughing stops'], ['someone breathing close to the microphone', 'a door'], ['engine noise', 'the engine noise stops'], ['a song on a cheap radio', 'the song again, from further away'], ['running water', 'footsteps, two sets']][Math.floor(rng() * 5)];
    return {
      cause: `${who} · CABIN ${cabin}`,
      header: `HOLIDAY TAPE // ${who} · CABIN ${cabin}`,
      transcript: `<i>*${how[0]}*</i> “${mut.intel}” <i>*${how[1]}*</i>`
    };
  }

  /** Somewhere a few steps off, on a wall, that you can see from where you woke up. */
  function nearCell() {
    const w = g.world, n = w.n, C = w.CFG.CELL, [sx, sz] = state.origin, D = buildDistanceMap(w, sx, sz); let best = -1, bs = Infinity;
    for (let id = 0; id < n * n; id++) { const d = D[id], x = id / n | 0, z = id % n; if (d < 1 || d > 7 || !w.bareWalls(x, z).length) continue; const s = Math.abs(d - 2) + (w.los(sx * C, sz * C, x * C, z * C) ? 0 : 4) + id * 1e-5; if (s < bs) { bs = s; best = id; } }
    return best >= 0 ? [best] : pickSpreadCells(1, 1, 7, true);
  }

  function spawnPhaseProps(type, count, minSteps, salt, needTime = 3.0) {
    if (!state.propsGroup) {
      state.propsGroup = new THREE.Group();
      g.scene.add(g.props = state.propsGroup);
    }
    const from = state.props.reduce((n, p) => n + (p.type === type ? 1 : 0), 0); if (from && type !== 'paper') return;

    let cells = type === 'manifest' ? nearCell() : type === 'valve' ? stationCells(count) : type === 'junction' ? stationCells(1, true) : []; if (cells.length < count) cells = cells.concat(pickSpreadCells(count - cells.length, minSteps, salt, type !== 'relay').filter(id => !cells.includes(id)));
    const n = g.world.n, CELL = g.world.CFG.CELL;

    cells.forEach((cellId, k) => {
      const idx = from + k;
      const cx = (cellId / n) | 0, cz = cellId % n;
      const deck = g.world.floorAt(cx * CELL, cz * CELL), pos = new THREE.Vector3(cx * CELL, deck, cz * CELL);
      let grp;
      let tapeData = null;

      if (type === 'tape') {
        const mut = state.mutations[idx % state.mutations.length];
        tapeData = buildTapeTranscript(state.seed + cellId * 31, idx, mut);
        // The furthest ones are the ones that stopped being luggage
        const kind = [0, 2, 1, 0, 3][idx % 5], seedP = (cellId + idx * 137 + state.seed) >>> 0;
        grp = buildBelongings(seedP, wallFor(cx, cz), g.world.reach, kind, mulberry32(seedP), glow);
      } else if (type === 'relay') {
        grp = buildPump(cellId, glow);
      } else if (type === 'phone') {
        grp = buildPhone(wallFor(cx, cz), g.world.reach, glow);
      } else if (type === 'valve') {
        grp = buildValve(wallFor(cx, cz), g.world.reach, glow);
      } else if (type === 'paper') {
        grp = buildPapers(wallFor(cx, cz), g.world.reach, cellId + idx * 7, glow);
      } else if (type === 'way') {
        grp = buildWay(state.plan.strand, wallFor(cx, cz), g.world.reach, glow);
      } else if (type === 'manifest') {
        grp = buildTerminal(wallFor(cx, cz), g.world.reach, glow);
      } else if (type === 'defect') {
        grp = buildClipboard(wallFor(cx, cz), g.world.reach, cellId + idx, glow);
      } else if (type === 'cctv') {
        grp = buildMonitor(wallFor(cx, cz), g.world.reach, EVIDENCE[state.opening.evidence.footage].still, state.seed, glow);
      } else {
        grp = buildBreaker(wallFor(cx, cz), g.world.reach, getPowerJunctionTexture(false), glow);
      }
      grp.position.copy(pos);

      state.propsGroup.add(grp);
      state.props.push({
        type, idx, cell: cellId,
        pos: new THREE.Vector3(pos.x, deck + 1.0, pos.z),
        mesh: grp,
        tapeMesh: grp.userData.tapeMesh,
        ledLight: grp.userData.ledLight,
        tapeData,
        done: false,
        beingHeld: false,
        progress: 0,
        needTime,
        sabotageMilestone: 0,
        distMap: buildDistanceMap(g.world, cx, cz)
      });
    });
  }

  function spawnBeacon(quiet) {
    if (state.beaconGroup) return;
    const cells = pickSpreadCells(1, 8, 99, false);
    const bestCell = cells[0] || 0;
    const n = g.world.n, CELL = g.world.CFG.CELL;
    const bx = (bestCell / n) | 0, bz = bestCell % n;

    state.beaconCell = bestCell;
    state.beaconPos = new THREE.Vector3(bx * CELL, g.world.floorAt(bx * CELL, bz * CELL) + 1.35, bz * CELL);
    state.beaconDistMap = buildDistanceMap(g.world, bx, bz);

    const grp = new THREE.Group();
    grp.position.copy(state.beaconPos);

    const epirb = buildEpirb(glow);
    grp.add(epirb);
    grp.userData = epirb.userData;
    g.scene.add(grp);
    state.beaconGroup = grp;

    if (quiet) return; pulseScreenTint('#44ff66', 0.3, 450);
    g.audio?.tone?.(880, 0.4, 0.09, 'sine', state.beaconPos);
  }

  const TASK = t => ({ id: t.id, label: TASKS[t.id].label, cur: 0, need: t.need }), doneOf = type => state.props.reduce((n, p) => n + (p.type === type && p.done ? 1 : 0), 0);
  function startPhase(p, quiet) {
    if (state.phase !== p) state.past.push(state.phase === 1 ? STEPS[STAGES[state.stage - 1]].title : ACTS[state.phase].title);
    state.phase = p; state.undoT = 0; state.stage = p === 1 ? 1 : STAGES.length;
    g.setAct(p, p === 1);
    // What the tannoy has to say this act: which line, and when. The host reads them out for everybody
    { const r = mulberry32(state.seed + p * 977), lines = PA[p].map((_, i) => i), first = p === 1 ? lines.shift() : null, more = []; while (lines.length && more.length < 2) more.push(lines.splice(r() * lines.length | 0, 1)[0]); state.paQueue = [first, p === 1 && NIGHTS[state.plan.night].pa ? -1 : null, ...more].filter(i => i !== null).map(i => [p, i]); state.paT = p === 1 ? 26 : 16; }
    state.uploadJammed = false;
    state.jamTimer = 0;
    state.holdPatience = 0;
    for (const q of state.props) if (q.type === 'manifest' && q.done) q.mesh.userData.show({ read: true, act: p });

    const acts = state.plan.acts[p] || []; state.emfAccum = 0;
    if (p === 1) {
      const N = state.opening.stages.flatMap(q => q.tasks), of = id => N.find(t => t.id === id)?.spawn || 0;
      spawnPhaseProps('manifest', 1, 1, 7, TASKS.manifest.secs); spawnPhaseProps('tape', of('tape'), 5, 11, TASKS.tape.secs); spawnPhaseProps('defect', of('defect'), 3, 48, TASKS.defect.secs); spawnPhaseProps('cctv', 1, 6, 61, TASKS.cctv.secs);
    } else state.tasks = acts.map(TASK);
    const steps = { 1: 5, 2: 7, 3: 7, 4: 8 }[p]; acts.forEach((t, i) => { if (t.spawn && t.id !== 'tape') spawnPhaseProps(t.id, t.spawn, steps, p * 11 + i * 37, TASKS[t.id].secs); });
    spawnPhaseProps('paper', 1, 9, 140 + p * 13, 1.4);
    if (p === 5) { spawnBeacon(quiet); openWay(); }
    if (!quiet && p > 1) { const tint = { 2: ['#a8772a', .2], 3: ['#7a2418', .26], 4: ['#8a6530', .2] }[p]; if (tint) { pulseScreenTint(tint[0], tint[1], 450); g.glitch?.(); } }
    if (p === 1) startStage(1, quiet); else { if (!quiet) { state.pend = { t: 2.2 }; ui.mark('assignment'); } renderObjectivesHUD(); }
  }
  /** The next step of the first act. Whatever was done before it was asked for is done. */
  function startStage(n, quiet) {
    if (n > state.stage) state.past.push(STEPS[STAGES[state.stage - 1]].title); state.stage = n;
    state.tasks = state.opening.stages[n - 1].tasks.map(TASK); for (const t of state.tasks) if (TASKS[t.id].prop) t.cur = Math.min(t.need, n === PURSUIT && t.id === 'tape' ? carried(state.opening, doneOf('tape')) : doneOf(t.id));
    if (n === ENCOUNTER) state.meet.reset(); if (n === PURSUIT) { renderCluesHUD(); state.preludeT = 14; if (g.monster?.hungerT !== undefined) g.monster.hungerT = Math.max(g.monster.hungerT, 45); }
    if (!quiet) { state.pend = { t: n === 1 ? 2.4 : 1.2 }; ui.mark('assignment'); } renderObjectivesHUD();
    if (n === ENCOUNTER && state.filmed && hosting()) { achieve('film1', state.filmed); dirty(); }
  }
  /** What you are doing and why, in one place: the viewfinder, the slips of paper and the logbook all ask. */
  function mission() {
    const p = state.phase, S = p === 1 ? STEPS[STAGES[state.stage - 1]] : ACTS[p], w = p === 5 && state.papers >= PAPERS_NEEDED; return { act: `${p}/5${p === 1 ? ' ' + ACTS[1].title : ''}`, title: S.title, why: S.why, where: S.where + (w ? ', OR ' + WAY[state.plan.strand].name : ''), from: S.from || 'you' };
  }
  /** Said once, when you are standing somewhere you can hear it. */
  function declare(q) {
    const S = mission(), step = STEPS[STAGES[state.stage - 1]], p = state.phase, slip = () => ui.ticket({ order: 1, from: S.from, title: S.title, text: S.why, where: S.where, status: S.from === 'office' ? (state.stage > 1 ? 'CONTINUED' : 'URGENT') : '' });
    if (q.late) { ui.ticket({ order: 1, from: S.from, tag: `JOINED DURING ${p}/5`, title: S.title, text: S.why, where: S.where, status: state.book.items.length ? `${state.book.items.length} FOUND SO FAR` : '', ms: 14000 }); g.say('THE LOGBOOK HAS WHAT THE OTHERS HAVE FOUND', 5000); return; }
    if (p === 1) { const gone = state.stage === PURSUIT; comms.radio(step.radio, { bad: gone, began: slip, over: () => { if (step.after && state.phase === 1) g.warn(step.after, 5200); } }); return; }
    ui.alarm(...ACTS[p].alarm, 6500, p !== 3 && p !== 4); comms.alarm(); setTimeout(() => { if (state.phase === p && !g.dead) slip(); }, 1500);
  }
  /** Until it has shown itself this is only a ship, and nothing in it may touch you. The host sees to that, and to when it does. */
  function meeting(dt) {
    const m = g.monster; state.preludeT = Math.max(0, state.preludeT - dt); state.loose ||= loose(state.phase, state.stage, state.runT, online()); g.prelude = !state.loose && (prelude(state.phase, state.stage) || state.phase === 1 && state.preludeT > 0); if (!hosting() || !m) return;
    if (state.missionComplete) return; if (!m.active && !aboard(state.phase, state.stage, state.runT, online())) m.respawn = Math.max(m.respawn, 4);
    if (state.phase !== 1 || state.stage !== ENCOUNTER || g.dark) return; const there = !!m.active && (state.loose || ['passenger', 'observe', 'gaze', 'weep'].includes(m.tac?.name)); let seen = false;
    if (there && !m.hidden && !(m.form?.melt > .5)) for (const q of m.people()) if (q.d < 32 && m.eyesOn(m.pos.x, m.pos.z, [q], .84)) { seen = true; state.sawIt = q.id; }
    const now = state.meet.tick(dt, { seen, there }); if (now === 'appear') m.appear?.();
    if (now === 'witnessed') { const by = state.sawIt || myId(); broadcastInvEvent({ act: 'found', id: 'sighting-eyes', by }); broadcastInvEvent({ act: 'task', taskId: 'film1', amt: 1, by }); dirty(); }
  }

  function setupDeck(seedOverride) {
    comms.hush(); ui.clear(); clearAllProps(); closeReport(); const keep = state.keep; state.keep = null;
    state.origin = [Math.round(g.camera.position.x / g.world.CFG.CELL), Math.round(g.camera.position.z / g.world.CFG.CELL)];
    state.emfAccum = 0; state.holdingBeacon = false; state.traitTimers.clear();
    state.knew = state.seed; state.synced = false; state.book.clear(); state.credit = new Map(); state.past = []; state.pend = null; state.filmed = state.sawIt = null; state.preludeT = 0; state.loose = false; state.meet.reset(); state.phase = 1;
    state.seed = (seedOverride ?? g.mp?.seed ?? trueChaosSeed()) | 0;
    updateDeckLabel();
    enforceFlashlightStartOff();
    rollTraitsForDeck(state.seed);
    if (keep) { state.first = keep.first; state.strand = keep.strand; } const alone = !g.mp?.coop; state.plan = planCrossing(state.seed, { first: alone && state.first, strand: alone ? state.strand : null }); state.opening = planOpening(state.plan);
    state.wakes = SEAS[state.dif].wakes; state.papers = 0; state.runT = 0; state.deaths = 0; state.ending = null; state.undone = new Set(); applyRules();
    state.usedPuddles.clear();
    state.uploadPct = 0;
    state.jam30Done = false;
    state.jam65Done = false;
    state.jam90Done = false;
    state.missionComplete = false;
    state.propLockoutTimer = 0;
    startPhase(1); if (keep) restore(keep);
  }

  function taskList(why) {
    if (state.phase < 5) return state.tasks.map(t => { const c = Math.floor(Math.min(t.cur, t.need)); return { label: t.label, done: c >= t.need, count: t.need > 1 ? `${c}/${t.need}` : '', why: why && TASKS[t.id].why }; });
    const sent = state.uploadPct.toFixed(state.uploadPct > 0 ? 1 : 0) + '%', v = state.props.find(p => p.type === 'way'), out = [state.uploadJammed ? { label: 'IT IS ON THE AERIAL. USE THE FLASH', count: Math.ceil(state.jamTimer) + 'S', cls: 'jammed' } : { label: WAY.radio.how, count: sent }];
    if (v) out.push({ label: WAY[state.plan.strand].how, count: Math.round(v.progress / v.needTime * 100) + '%' }); return out;
  }
  function renderObjectivesHUD() {
    const w = state.wakes, M = mission(), foot = `PAPERS ${state.papers}/${PAPERS} · ${w > 0 ? 'WAKES LEFT ' + w : 'NO WAKING UP'}`;
    if (state.missionComplete) { ui.objectives({ act: '', title: ENDING[state.ending]?.title || '', tasks: [] }); return; }
    ui.objectives({ act: M.act, title: M.title, tasks: taskList(), where: M.where, foot });
    if (state.phase < 5 && state.tasks.every(t => Math.floor(t.cur) >= t.need) && hosting()) { if (state.phase === 1 && state.stage < STAGES.length) startStage(state.stage + 1); else startPhase(state.phase + 1); dirty(); }
  }

  function advanceTask(id, amount = 1, fromNet = false) {
    if (!fromNet && online()) {
      if (!state.tasks.some(t => t.id === id && t.cur < t.need)) return false;
      if (g.share.host) broadcastInvEvent({ act: 'task', taskId: id, amt: amount }); else request({ act: 'task', taskId: id });
      return true;
    }
    let changed = false;
    for (const t of state.tasks) {
      if (t.id === id && t.cur < t.need) {
        t.cur = Math.min(t.need, t.cur + amount);
        changed = true;
      }
    }
    if (changed) {
      dirty(); renderObjectivesHUD();
    }
    return changed;
  }

  // ==========================================================================
  // THE TEST MENU (cheats.js), alone only: what it may do to the list
  // ==========================================================================
  const left = t => t.cur < t.need, stains = () => { const c = g.camera.position, d = p => Math.hypot(p.x - c.x, p.z - c.z); return (g.monster?.trail || []).filter(p => !state.usedPuddles.has(p.seq)).sort((a, b) => d(a) - d(b)); };
  /** One of whatever is asked for, as if you had done it. */
  function doOne(t = state.tasks.find(left)) {
    if (state.missionComplete) return; if (state.phase === 5) { state.uploadPct = Math.min(99, state.uploadPct + 25); state.jam30Done = state.uploadPct >= 30; state.jam65Done = state.uploadPct >= 65; state.jam90Done = state.uploadPct >= 90; state.uploadJammed = false; return renderObjectivesHUD(); } if (!t) return;
    const p = TASKS[t.id].prop && state.props.find(q => q.type === t.id && !q.done); if (p) return broadcastInvEvent({ act: p.type === 'tape' ? 'tape' : 'prop-done', pType: p.type, idx: p.idx, by: myId() });
    if (t.id === 'emf') state.emfAccum = t.need; advanceTask(t.id, t.id === 'emf' ? t.need : 1, true);
  }
  const cheats = g.cheats = new Cheats(g, {
    state, log, end, one: doOne, loosen: () => { state.loose = true; },
    part() { if (state.phase === 5) return end('radio'); for (const t of state.tasks.slice()) while (left(t)) { const was = t.cur; doOne(t); if (t.cur === was) t.cur = t.need; } renderObjectivesHUD(); },
    paper() { if (state.missionComplete || state.papers >= PAPERS) return g.say('YOU HAVE THEM ALL', 2000); const p = state.props.find(q => q.type === 'paper' && !q.done); if (p) broadcastInvEvent({ act: 'prop-done', pType: 'paper', idx: p.idx, by: myId() }); else { state.papers++; readPaper(myId()); openWay(); } },
    /** To the beginning of any part of the night, forwards or back. Back means the whole deck as it was when you boarded. */
    jump(phase, stage) {
      comms.hush(); ui.clear(); if (phase < state.phase || phase === state.phase && stage < state.stage) { const w = g.world; g.camera.position.set(w.spawn.x * w.CFG.CELL, 1.46, w.spawn.y * w.CFG.CELL); setupDeck(state.seed); cheats.cabin(); }
      while (state.phase < phase) startPhase(state.phase + 1, state.phase + 1 < phase); while (phase === 1 && state.stage < stage) startStage(state.stage + 1, state.stage + 1 < stage); g.stage = g.stageGoal; g.water = g.waterGoal; g.world.settle(g.stage); renderObjectivesHUD();
    },
    /** What there is to do next, or it, if that is what has to be photographed. */
    target() {
      if (state.missionComplete) return null; if (state.phase === 5) return state.props.find(p => p.type === 'way') || { mesh: state.beaconGroup, cell: state.beaconCell, pos: state.beaconPos };
      const c = g.camera.position, l = state.props.filter(p => !p.done && !shut(p) && state.tasks.some(t => t.id === p.type && left(t))).sort((a, b) => Math.hypot(a.pos.x - c.x, a.pos.z - c.z) - Math.hypot(b.pos.x - c.x, b.pos.z - c.z)); if (l.length) return l[0];
      const t = state.tasks.find(left); if (!t) return null; if (t.id === 'residue') { const q = stains()[0]; if (q) return { puddle: q }; } return { it: true };
    }
  });

  function getEntityBehaviorTag(m) {
    const f = m.form;
    if (f?.human > 0.5) return state.phase < 3 ? 'PASSENGER' : 'NOT A PASSENGER';
    if (f?.melt > 0.6) return 'STANDING WATER';
    if (f?.ceil > 0.5) return 'ON THE CEILING';
    if (m._fury) return 'ALL OF THEM AT ONCE';
    if (m.mode === 'CHASE') return 'RUN';
    if (m._staring || m.tac?.name === 'statue' || m.tac?.name === 'gaze') return 'LOOKING AT YOU';
    if (m.peeking || m._peeking) return 'ROUND THE CORNER';
    if (m.mode === 'STALK') return m.retreat ? 'LEAVING' : 'FOLLOWING YOU';
    return state.phase === 1 ? 'SOMEONE' : 'IT';
  }

  function getNearbyInteractable() {
    const c = g.camera.position;
    if (state.phase === 5 && state.beaconPos && !state.missionComplete) {
      const d = Math.hypot(state.beaconPos.x - c.x, state.beaconPos.z - c.z);
      if (d <= 3.8 && Math.abs(state.beaconPos.y - c.y) < 1.7) return { kind: 'beacon', dist: d };
    }
    let bestProp = null, bestD = 3.5;
    for (const p of state.props) {
      if (p.done) continue;
      const d = Math.hypot(p.pos.x - c.x, p.pos.z - c.z);
      if (d <= bestD && Math.abs(p.pos.y + .46 - c.y) < 1.7) {
        bestD = d;
        bestProp = p;
      }
    }
    if (bestProp) return { kind: 'prop', prop: bestProp, dist: bestD, shut: shut(bestProp) };
    return null;
  }

  // ==========================================================================
  // PHASE-SCALED PSYCHOLOGICAL STALKING & NON-LETHAL OBJECTIVE DISRUPTIONS
  // ==========================================================================
  function triggerDisruptionShock(prop, reasonText) {
    const m = g.monster;
    state.propLockoutTimer = 2.4; // Knocks the player off [SPACE] for 2.4 seconds!
    if (prop) {
      // Knock progress back slightly (8%) instead of killing the player
      prop.progress = Math.max(0, prop.progress - prop.needTime * 0.08);
    }
    g.glitch?.();
    pulseScreenTint('#661100', 0.28, 300);
    g.audio?.pop?.(prop ? prop.pos : g.camera.position);
    if (m?.active) {
      g.audio?.shriek?.(m.pos);
      m.startFlickerWarning?.();
    }
    g.warn(reasonText, 2800);
  }

  function triggerMonsterObjectiveSabotage(targetPos, targetCell, prop, dt = 0.016, id = myId()) {
    const m = g.monster;
    if (!m || !m.active || !hosting() || m.occupied > 0 || g.prelude) return;

    // The longer your hands are full, the sooner it runs out of patience
    const rushBonus = hasMutation('hunt_terminal_rusher') ? 1.35 : 1.0; if (m.hungerT !== undefined) m.hungerT -= dt * [0, .1, .25, .4, .5, .75][state.phase] * rushBonus * g.rules.menace;
    state.holdNoiseAccum += dt * rushBonus;
    const d = Math.hypot(m.pos.x - targetPos.x, m.pos.z - targetPos.z);

    // It can hear what you are doing. What it does about that is different every time,
    // and is sometimes to your advantage.
    if ((state.sabotageTimer -= dt) <= 0) {
      state.sabotageTimer = 1.4;
      if (m.hear('work', targetPos.x, targetPos.z, 34, id) && d > 17 && !m.tac && (m.mode === 'PATROL' || m.mode === 'SEARCH')) m.noise('work', targetPos.x, targetPos.z, id);
    }
    if (state.holdNoiseAccum < (state.holdPatience ||= 3 + Math.random() * 7) || state.disruptCooldown > 0 || d > 30) return;
    state.holdNoiseAccum = 0; state.holdPatience = 0; state.disruptCooldown = 5 + Math.random() * 7;
    const M = m.mind, late = state.phase >= 3 ? 1 : state.phase === 2 ? .6 : .15, me = m.belief?.get(id);
    if (!M || !me || m._fury || m.mode === 'CHASE') return;
    me.d = Math.hypot(me.x - m.pos.x, me.z - m.pos.z); me.since = m.age - me.t;
    M.felt('work', .2); const mine = id === myId(), which = prop ? { pType: prop.type, idx: prop.idx } : {};
    const how = M.decide('work', { ignore: .4, watch: .7, observe: d > 9 ? .6 : 0, guard: .15 + M.fondness * .7, help: .1 + M.fondness * .5, hinder: late * (.7 + M.malice), flood: state.phase > 1 && d < 22 ? late * (.5 + M.malice) : 0, charge: (state.phase > 1 ? 1 : .3) * (.5 + M.malice * 1.4), weep: .2 });
    if (how === 'help') { m.soundAt('squelch', targetPos.x, targetPos.z, .8); broadcastInvEvent({ act: 'help', to: id, ...which }); }
    else if (how === 'hinder') { const text = 'SOMETHING IN THERE PUSHED BACK'; if (mine) triggerDisruptionShock(prop, text); else broadcastInvEvent({ act: 'shock', to: id, text, ...which }); }
    else if (how === 'charge') { m.screamT = 0; m.scream(true); m.provoke(id); }
    else if (!m.tac && how !== 'ignore') m.begin(how === 'watch' ? 'gaze' : how, me);
  }

  // The cell of whatever is still to be done, for anything that would like to show you the way
  g.nextObjective = () => {
    if (state.missionComplete) return -1; if (state.phase === 5) return state.beaconPos ? state.beaconCell : -1;
    const c = g.camera.position; let best = -1, bd = 1e9;
    for (const p of state.props) { if (p.done || shut(p) || !state.tasks.some(t => t.id === p.type && t.cur < t.need)) continue; const d = Math.hypot(p.pos.x - c.x, p.pos.z - c.z); if (d < bd) { bd = d; best = p.cell; } }
    return best;
  };

  function inspectViewfinder() {
    const cam = g.camera, c = cam.position, m = g.monster, w = g.world;
    if (!w || g.dead) return { type: null };

    const inter = getNearbyInteractable(), hands = inter && { type: 'interact', inter };
    if (hands && using()) return hands;                               // otherwise somebody standing in front of you matters more than what they are standing next to

    cam.getWorldDirection(camDir);

    if (m && m.active && m.group.visible && !m.hidden) {
      m.rig.headWorld(toTarget).sub(c);
      const d = toTarget.length();
      if (d <= 26 && d > 0.2) {
        const dot = toTarget.divideScalar(d).dot(camDir);
        if (dot > 0.86 && w.los(c.x, c.z, m.pos.x, m.pos.z)) {
          return { type: 'monster', dist: d, tag: getEntityBehaviorTag(m) };
        }
      }
    }

    if (hands) return hands;
    if (m?.trail?.length) {
      for (let i = m.trail.length - 1; i >= Math.max(0, m.trail.length - 45); i--) {
        const p = m.trail[i];
        if (state.usedPuddles.has(p.seq)) continue;
        toTarget.set(p.x - c.x, w.floorAt(p.x, p.z) + 0.05 - c.y, p.z - c.z);
        const d = toTarget.length();
        if (d <= 8.0 && d > 0.4) {
          const dot = toTarget.divideScalar(d).dot(camDir);
          if (dot > 0.84 && w.los(c.x, c.z, p.x, p.z)) {
            return { type: 'residue', dist: d, puddle: p };
          }
        }
      }
    }
    return { type: null };
  }

  /** The notes, applied to everybody aboard rather than whoever is hosting. */
  function applyMonsterMutationsTick(dt) {
    const m = g.monster; if (!m || !m.active || !hosting() || m.occupied > 0) return;
    m.players((id, p, speed) => traitTick(dt, m, id, p, speed));
    // Only apply extra speed in late phases (Phase 4 & 5)
    if (hasMutation('hunt_relentless') && m.mode === 'CHASE' && m.freeze <= 0 && state.phase >= 4) m.move?.(dt, 0.55);
    if (hasMutation('hunt_fake_retreat') && m.retreat) {
      state.feintTimer += dt;
      if (state.feintTimer > 2.4) { state.feintTimer = 0; m.retreat = false; m.change('AMBUSH'); }
    } else state.feintTimer = 0;
  }
  function traitTick(dt, m, id, p, speed) {
    const mine = id === myId(), r = mine ? null : g.mp.remotes.get(id), d = Math.hypot(p.x - m.pos.x, p.z - m.pos.z); if (d > 30) return;
    let T = state.traitTimers.get(id); if (!T) state.traitTimers.set(id, T = { beamOn: 0, still: 0, sprint: 0, crank: 0, gaze: 0, spin: 0, yaw: null });
    const beam = m.torchOf(id), winding = m.windingOf(id), moving = speed > .4, running = speed > 4, battery = mine ? g.flash?.battery ?? 1 : r?.battery ?? 1, yaw = mine ? g.camera.rotation.y : p.yaw || 0;
    if (hasMutation('beam_moth') && beam && d < 26) { if ((T.beamOn += dt) > 5) { T.beamOn = 1.5; notices(id, 'PATROL', 'SEARCH'); } } else T.beamOn = Math.max(0, T.beamOn - dt);
    if (hasMutation('beam_averse') && beam && d < 14 && m.seenT > 0.1 && m.mode !== 'CHASE' && m.nerve(id) > .35) m.stepBy?.(-m.dir.x * dt * 1.1, -m.dir.z * dt * 1.1);
    if (hasMutation('beam_dark_sprinter') && !beam && d < 28 && d > 9 && m.freeze <= 0 && m.mode === 'PATROL') notices(id, 'PATROL');
    if (hasMutation('beam_parasite') && beam && d < 15 && m.seenT > 0.1) { if ((T.sip = (T.sip || 0) + dt) > 1) { T.sip = 0; m.torch(id, -.018); } }
    if (hasMutation('beam_gaze_breaker') && beam && d < 18 && m.seenT > 0.2) { if ((T.gaze += dt) > 3 && m.mode !== 'CHASE' && state.phase >= 2) { T.gaze = 0; m.provoke(id); } } else T.gaze = Math.max(0, T.gaze - dt);
    if (hasMutation('sound_crank_hunter') && winding && d < 26) { if ((T.crank += dt) > 1.5) { T.crank = 0; notices(id, 'PATROL', 'SEARCH'); } } else T.crank = Math.max(0, T.crank - dt * .5);
    if (hasMutation('sound_still_ambush') && !moving && !winding && d < 24) { if ((T.still += dt) > 4) { T.still = 1; notices(id, 'PATROL', 'SEARCH'); m.retreat = false; } } else T.still = 0;
    if (hasMutation('sound_sprint_chaser') && running && d < 25) { if ((T.sprint += dt) > 3) { T.sprint = 0; notices(id, 'PATROL', 'SEARCH'); } } else T.sprint = Math.max(0, T.sprint - dt);
    if (hasMutation('sound_low_batt_shark') && battery < .35) notices(id, 'PATROL');
    if (hasMutation('sound_proximity_hum') && d < 14 && !running && m.mode === 'PATROL') notices(id, 'PATROL');
    const turned = T.yaw === null ? 0 : Math.abs(Math.atan2(Math.sin(yaw - T.yaw), Math.cos(yaw - T.yaw))); T.yaw = yaw;
    if (hasMutation('sound_panic_feeder') && turned > .08 && d < 20) { if ((T.spin += dt * 3) > 1.6 && m.mode === 'PATROL') { T.spin = 0; m.change('AMBUSH'); } } else T.spin = Math.max(0, T.spin - dt);
    if (hasMutation('hunt_emp_aura') && d < 14 && Math.random() < dt * 2.5) m.startFlickerWarning?.();
  }
  /** Somebody took its picture. dist: how far off they were. */
  function strobe(id, dist) {
    const m = g.monster; if (!m?.active || m.occupied > 0) return;
    if (hasMutation('strobe_range_aggro') && dist >= 11) notices(id, 'PATROL', 'SEARCH', 'INVESTIGATE', 'AMBUSH');
    if (dist >= 9.5) return;
    if (hasMutation('strobe_berserk') && state.phase >= 2) { m.freeze = 0; m._flashResponse = null; m.retreat = false; m.provoke(id); }
    else if (hasMutation('strobe_repel') && m.nerve(id) > .4) { m.instead(); m.freeze = .8; m.retreat = true; }
    else if (hasMutation('strobe_paralyze')) m.freeze = Math.max(m.freeze, 4 * m.nerve(id));
    else if (hasMutation('strobe_blink')) {
      const C = g.world.CFG.CELL, cx = Math.round(m.pos.x / C), cz = Math.round(m.pos.z / C);
      for (const [dx, dz] of DIRS) if (isFloor(g.world, cx + dx, cz + dz)) { m.pos.x = (cx + dx) * C; m.pos.z = (cz + dz) * C; break; }
      m.change('AMBUSH');
    }
  }

  const origBlast = g.cameraBlast.bind(g);
  g.cameraBlast = function() {
    const ready = !this.dead && !this.dark && this.player.steering;
    if (!ready) return;

    const vf = inspectViewfinder();
    if (vf.type === 'interact' && !spaceHeld) {
      if (!this.player.isMobileDevice) this.say('TOO CLOSE TO FOCUS. STEP BACK TO PHOTOGRAPH, OR HOLD SPACE TO USE IT', 2200);
      return;
    }

    if (this.camCD > 0) return;
    origBlast();

    if (vf.type === 'monster') {
      const distStr = vf.dist.toFixed(1) + 'M';
      let grade = `ON TAPE: ${vf.tag} [${distStr}]`;

      for (const taskId of ['film1', 'stalk', 'film3', 'film4']) if (taskId === 'film1' ? state.phase === 1 : state.tasks.some(t => t.id === taskId && t.cur < t.need)) request({ act: 'task', taskId });

      if (hasMutation('strobe_emp') && vf.dist < 11.5 && this.flash) {
        this.flash.battery = Math.max(0, this.flash.battery - 0.25);
        this.warn('IT DRANK THE FLASH. BATTERY DOWN 25%', 2400);
      }
      if (hasMutation('strobe_range_aggro') && vf.dist >= 11.0) this.warn('IT SAW THE FLASH FROM THERE', 2500);
      if (vf.dist < 9.5) {
        if (state.tasks.some(t => t.id === 'close' && t.cur < t.need)) request({ act: 'task', taskId: 'close' });
        grade = `ON TAPE: TOO CLOSE [${distStr}]`;
        if (hasMutation('strobe_berserk') && state.phase >= 2 || hasMutation('strobe_repel')) { /* you'll see */ }
        else if (hasMutation('strobe_paralyze')) this.say('IT HAS SET SOLID. MOVE, NOW', 2400);
        else if (hasMutation('strobe_blink')) this.warn('IT STEPPED SIDEWAYS OUT OF THE PICTURE', 2500);
      }
      request({ act: 'strobe', dist: +vf.dist.toFixed(1) });

      if (state.uploadJammed) {
        request({ act: 'unjam' });
        grade = 'SIGNAL CLEAR. CARRY ON CALLING';
      }

      this.say(grade, 2400);
      this.audio?.tone?.(1320, 0.12, 0.06, 'sine');
    } else if (vf.type === 'residue' && vf.puddle) {
      const scored = state.tasks.some(t => t.id === 'residue' && t.cur < t.need);
      request({ act: 'residue', seq: vf.puddle.seq }); state.usedPuddles.add(vf.puddle.seq);
      this.say(scored ? 'THE STAIN IS WARM.' : 'ANOTHER STAIN.', 2000);
      this.audio?.tone?.(980, 0.1, 0.05, 'sine');
    }
  };

  function updateObjectiveCompass() {
    const cam = g.camera.position, w = g.world, n = w.n, CELL = w.CFG.CELL;
    let targetPos = null, distMap = null, labelPrefix = 'SIGNAL';

    const types = state.tasks.filter(t => TASKS[t.id].prop && t.cur < t.need).map(t => t.id), way = state.phase === 5 && !state.missionComplete && state.props.find(p => p.type === 'way'); let paper = null, paperD = state.phase === 1 && state.stage === 1 ? 0 : 26;
    for (const p of state.props) if (p.type === 'paper' && !p.done) { const d = Math.hypot(p.pos.x - cam.x, p.pos.z - cam.z); if (d < paperD) { paperD = d; paper = p; } }
    if (!SEAS[state.dif].compass && state.stillT < 1.2) { ui.compass(null); return; }

    if (state.phase === 5 && state.beaconPos && !state.missionComplete) {
      targetPos = state.beaconPos;
      distMap = state.beaconDistMap;
      labelPrefix = 'DISTRESS BEACON';
      if (way && Math.hypot(way.pos.x - cam.x, way.pos.z - cam.z) < Math.hypot(targetPos.x - cam.x, targetPos.z - cam.z)) { targetPos = way.pos; distMap = way.distMap; labelPrefix = WAY[state.plan.strand].name; }
    } else if (types.length) {
      let bestD = Infinity;
      for (const p of state.props) {
        if (p.done || shut(p) || !types.includes(p.type)) continue;
        const d = Math.hypot(p.pos.x - cam.x, p.pos.z - cam.z);
        if (d < bestD) {
          bestD = d;
          targetPos = p.pos;
          distMap = p.distMap;
          const pct = Math.round((p.progress / p.needTime) * 100);
          const pctTag = pct > 0 ? ` (${pct}%)` : '';
          const up = p.pos.y - .66 - cam.y; labelPrefix = TASKS[p.type].near + (up > 1.6 ? ', UPSTAIRS' : up < -2.6 ? ', DOWNSTAIRS' : '') + pctTag;
        }
      }
    }

    if (paper && (!targetPos || paperD < Math.hypot(targetPos.x - cam.x, targetPos.z - cam.z) + 6)) { targetPos = paper.pos; distMap = paper.distMap; labelPrefix = 'SOMETHING WRITTEN'; }
    if (!targetPos) {
      ui.compass(null);
      return;
    }

    const directDist = Math.hypot(targetPos.x - cam.x, targetPos.z - cam.z);
    let aimX = targetPos.x, aimZ = targetPos.z, pathMeters = directDist;

    if (distMap && !w.los(cam.x, cam.z, targetPos.x, targetPos.z)) {
      let cx = Math.round(cam.x / CELL), cz = Math.round(cam.z / CELL);
      let curId = cx * n + cz;
      const stepsLeft = distMap[curId];
      if (stepsLeft > 0) {
        pathMeters = stepsLeft * CELL;
        for (let step = 0; step < 2; step++) {
          const curD = distMap[curId];
          if (curD <= 0) break;
          const x = (curId / n) | 0, z = curId % n;
          for (let i = 0; i < 4; i++) {
            const nx = x + DIRS[i][0], nz = z + DIRS[i][1];
            if (!isFloor(w, nx, nz)) continue;
            const nid = nx * n + nz;
            if (distMap[nid] >= 0 && distMap[nid] < curD && w.goes(curId, nid, i)) {
              curId = nid;
              break;
            }
          }
        }
        aimX = ((curId / n) | 0) * CELL;
        aimZ = (curId % n) * CELL;
      }
    }

    g.camera.getWorldDirection(camDir);
    const fLen = Math.hypot(camDir.x, camDir.z) || 1;
    const fx = camDir.x / fLen, fz = camDir.z / fLen;
    const rx = -fz, rz = fx;

    const tdx = aimX - cam.x, tdz = aimZ - cam.z;
    const tLen = Math.hypot(tdx, tdz) || 1;
    const tx = tdx / tLen, tz = tdz / tLen;

    const fwdDot = tx * fx + tz * fz;
    const rightDot = tx * rx + tz * rz;
    const deg = Math.atan2(rightDot, fwdDot) * (180 / Math.PI);

    const a = Math.abs(deg), dir = a <= 28 ? 'AHEAD' : a > 125 ? 'BEHIND YOU' : (a <= 70 ? 'HALF ' : '') + (deg > 0 ? 'RIGHT' : 'LEFT');
    ui.compass({ label: labelPrefix, m: pathMeters, dir, deg });
  }

  const keyOf = what => (g.player.pad ? { use: 'HOLD A', shot: 'RT' } : g.player.isMobileDevice ? { use: 'HOLD CAM', shot: 'CAM' } : { use: 'HOLD SPACE', shot: 'CLICK' })[what];
  /** The label under the viewfinder: what that is, and what to press. */
  function pointOut(vf) {
    if (g.stopped || vf.type === null) return ui.untag(); const use = keyOf('use'), held = using();
    if (vf.type === 'monster') return ui.tag({ kind: 'seen', what: `${vf.tag}, ${vf.dist.toFixed(1)} M`, key: keyOf('shot') }); if (vf.type === 'residue') return ui.tag({ kind: 'seen', what: 'STAIN', note: 'It has been here', key: keyOf('shot') });
    const it = vf.inter; if (state.propLockoutTimer > 0) return ui.tag({ kind: 'interact', what: 'KNOCKED BACK', note: 'Look round you' });
    if (it.kind === 'beacon') return ui.tag({ kind: 'interact', what: WAY.radio.name, note: state.uploadJammed ? `No signal for ${Math.ceil(state.jamTimer)} s. The flash clears it` : held ? 'Mayday, mayday, mayday' : `${Math.round(state.uploadPct)}% sent`, key: use, pct: state.uploadPct, held });
    const p = it.prop, pct = Math.min(100, p.progress / p.needTime * 100), T = TASKS[p.type], what = p.type === 'way' ? WAY[state.plan.strand].name : p.type === 'paper' ? 'SOMEBODY WROTE THIS DOWN' : T.near;
    if (it.shut) return ui.tag({ kind: 'interact', what, note: p.type === 'cctv' ? 'The tape is still winding back' : 'The line is dead. Nobody is ringing' });
    const act = p.type === 'way' ? WAY[state.plan.strand].act : p.type === 'paper' ? 'READING' : T.doing, note = held ? act.charAt(0) + act.slice(1).toLowerCase() + (QUIET.has(p.type) || p.type === 'way' ? '' : '. Let go to hide') : p.type === 'tape' ? p.tapeData?.cause : pct > 0 ? 'Not finished' : '';
    ui.tag({ kind: 'interact', what, note, key: use, pct, held });
  }
  /** Which keys do what, along the bottom, for as long as it takes to have needed them once. */
  function keysHint() { const e = $('keys'), on = log.d.runs <= 1 && state.runT < 75 && !g.player.isMobileDevice && !g.player.pad, t = on ? 'F TORCH   E WIND   J LOGBOOK   ESC STOP' : ''; if (e && e.textContent !== t) e.textContent = t; }

  const origNewLevel = g.newLevel.bind(g);
  g.newLevel = function(seed) {
    seed = (seed ?? trueChaosSeed()) | 0; origNewLevel(seed);                                       // always a known one: you may have to wake up in it again
    state.menuYawBase = null;
    setupDeck(seed);
  };

  /** Dying alone. The ship is the same ship; you are, very nearly, the same passenger. */
  const origRespawn = g.respawn.bind(g);
  g.respawn = function(seed) {
    if (this.mp?.coop) { origRespawn(seed); this.ui.paused('wake', { note: 'SOMEBODY LEFT THE LIGHT ON FOR YOU.' }); return; } if (state.missionComplete) return;
    if (state.wakes <= 0) { this.audio.restore(); this.audio.silence(false); return end('lost'); }
    state.keep = keepRun(); this.level--; origRespawn(state.seed); this.ui.paused('wake', { note: waking() });
  };
  /** While nobody is watching, it goes round after you, undoing things. The host's business. */
  function undoing(dt) {
    const m = g.monster, type = { 2: 'relay', 4: 'junction' }[state.phase], limit = state.dif === 'storm' ? 2 : 1; if (!type || state.dif === 'slight' || !hosting() || !m?.active || state.missionComplete) return;
    const task = state.tasks.find(t => t.id === type); if (!task || task.cur < 1 || task.cur >= task.need) return; if ((state.undoT += dt) < 32) return; state.undoT = 14 + Math.random() * 10;
    const n = state.undone.size; if (n >= limit || m.mode === 'CHASE' || m.tac && m.tac.phase === 'start') return;
    const far = state.props.filter(p => p.type === type && p.done && (() => { let ok = true; m.players((id, q) => { if (Math.hypot(q.x - p.pos.x, q.z - p.pos.z) < 15) ok = false; }); return ok; })()); if (!far.length) return;
    const p = far[Math.random() * far.length | 0], ps = m.people?.() || []; if (m.eyesOn?.(m.pos.x, m.pos.z, ps, 0) || !m.putUnseen?.({ cell: p.cell, x: p.pos.x, z: p.pos.z, id: ps[0]?.id }, ps, 0, 3)) return;
    if (m.tac) m.endTactic(); m.change('AMBUSH'); state.undone.add(state.phase * 10 + n); broadcastInvEvent({ act: 'undone', pType: type, idx: p.idx }); dirty();
  }
  /** They ring until somebody answers, and anything can hear them. */
  function ringing(dt) {
    if ((state.ringT -= dt) > 0 || g.dark || g.dead || state.missionComplete) return; state.ringT = 4.2; state.rings = (state.rings || 0) + 1; const c = g.camera.position;
    for (const p of state.props) { if (p.type !== 'phone' || p.done || p.beingHeld || !state.tasks.some(t => t.id === 'phone')) continue; const d = Math.hypot(p.pos.x - c.x, p.pos.z - c.z); p.rang = state.t; if (d < 34) g.audio?.ring?.(p.pos); if (hosting() && state.rings % 4 === p.idx % 4) g.monster?.hear?.('phone', p.pos.x, p.pos.z, 40); }
  }

  const origUpdate = g.update.bind(g);
  g.update = function(dt) {
    origUpdate(dt);
    hostTick(dt);
    state.t += dt; if (!this.dead && !this.inLobby && !this.waiting && !state.missionComplete) state.runT += dt; state.stillT = this.player.moving ? 0 : state.stillT + dt;
    state.disruptCooldown = Math.max(0, state.disruptCooldown - dt);
    state.propLockoutTimer = Math.max(0, state.propLockoutTimer - dt);

    meeting(dt); comms.pause(this.waiting || this.inLobby); if (!comms.held) comms.tick(dt);
    if (lobbyEl && !lobbyEl.classList.contains('hidden')) {
      if (state.menuYawBase === null) state.menuYawBase = this.camera.rotation.y;
      this.levelCamera(state.menuYawBase + Math.sin(state.t * 0.18) * 0.16, Math.sin(state.t * 0.5) * 0.02);
      if (!online() || !hosting()) return;                    // a host with the menu open still keeps the list for everybody else
    }

    if (hosting() && state.paQueue?.length && !this.waiting && !this.dead && !this.dark && !comms.busy && (state.paT -= dt) <= 0) {
      state.paT = 55 + Math.random() * 40; const [ph, i] = state.paQueue.shift();
      broadcastInvEvent({ act: 'pa', ph, i });
    }
    if (state.pend && !this.stopped && !this.dead && !state.missionComplete && (state.pend.t -= dt) <= 0) { const q = state.pend; state.pend = null; declare(q); }
    if ((state.feedT = (state.feedT || 0) - dt) <= 0) { state.feedT = .5; ui.feed(); keysHint(); }
    applyMonsterMutationsTick(dt); undoing(dt); ringing(dt);

    const nearInter = getNearbyInteractable();
    let activelyHoldingSomething = false;

    for (const p of state.props) {
      const u = p.mesh.userData;
      const isTarget = !p.done && state.propLockoutTimer <= 0 && nearInter?.kind === 'prop' && nearInter.prop === p && !nearInter.shut && using();
      p.beingHeld = isTarget; let held = isTarget; if (!isTarget && online()) for (const r of this.mp.remotes.values()) if (r.alive && r.holding?.[0] === p.type && r.holding[1] === p.idx) { held = true; if (!hosting()) p.progress = Math.max(p.progress, Math.min(p.needTime * .99, r.holding[2])); }

      if (p.type === 'cctv') { const c = this.camera.position; if (Math.hypot(p.pos.x - c.x, p.pos.z - c.z) < 16) u.show(p.done ? 1 : shut(p) ? null : Math.min(.999, p.progress / p.needTime), state.t); }
      if (!p.done) {
        if (p.type === 'tape' && p.ledLight) {
          p.ledLight.intensity = held ? 4.2 : ((Math.sin(state.t * 7 + p.idx) > 0.1) ? 3.0 : 0.25);
        } else if (p.type === 'phone' && u.hand) {
          const r = held ? 0 : state.t - (p.rang ?? -9) < 1.9 ? 1 : 0; u.hand.rotation.z = r * Math.sin(state.t * 70) * .05; u.hand.position.z = held ? .3 : .135; u.light.intensity = r ? 3.4 : 1;
        } else if (p.type === 'valve' && u.wheel) {
          u.wheel.rotation.z = -p.progress / p.needTime * 14; const c = this.camera.position, d = Math.hypot(p.pos.x - c.x, p.pos.z - c.z), left = 1 - p.progress / p.needTime; u.steam(state.t, left, d < 26, this.world.lightAt(p.pos.x, p.pos.z)); if (d < 13 && !((u.hiss = (u.hiss ?? p.idx * .4) - dt) > 0)) { u.hiss = .5; this.audio?.leak?.(p.pos, left); }
        } else if (p.type === 'way') {
          if (u.wheels) u.wheels.forEach((w, i) => { w.rotation.z = Math.min(1, Math.max(0, p.progress / p.needTime * 3 - i)) * 9; }); if (u.screen) { u.screen.material.map.offset.set(Math.random(), Math.random()); u.light.intensity = 3 + Math.random() * 2; }
        } else if (p.type === 'relay' && u.spinner) {
          u.spinner.rotation.y += dt * (held ? 8.0 : 1.2);
        } else if (p.type === 'junction') {
          if (u.leverPivot) {
            const ratio = p.progress / p.needTime;
            u.leverPivot.rotation.x = -0.75 + ratio * 1.6;
          }
          if (u.light) {
            u.light.intensity = held
              ? (1.8 + Math.sin(state.t * 35) * 1.1)
              : (1.9 + Math.sin(state.t * 3 + p.idx) * 0.3);
          }
        }
      }

      if (isTarget) {
        activelyHoldingSomething = true;
        p.progress = Math.min(p.needTime, p.progress + dt);
        const pct = Math.round((p.progress / p.needTime) * 100);

        if ((state.pingTimer -= dt) <= 0) {
          state.pingTimer = p.type === 'tape' ? 0.55 : p.type === 'manifest' ? .13 : 0.85;
          const freq = p.type === 'tape' ? 620 + pct * 4 : (p.type === 'relay' ? 820 + pct * 3 : 140 + pct * 1.8);
          if (p.type === 'manifest') this.audio?.tone?.(1400 + Math.random() * 500, .02, .03, 'square', p.pos); else if (p.type === 'cctv') this.audio?.tone?.(96 + Math.random() * 6, .8, .035, 'sawtooth', p.pos); else if (p.type !== 'paper' && p.type !== 'defect') this.audio?.tone?.(freq, 0.09, 0.05, p.type === 'tape' ? 'triangle' : 'sawtooth', p.pos);
        }

        if (p.type !== 'paper') triggerMonsterObjectiveSabotage(p.pos, p.cell, p, dt); if (p.type === 'way') renderObjectivesHUD();

        if (!QUIET.has(p.type) && pct >= 50 && p.sabotageMilestone < 1) {
          p.sabotageMilestone = 1;
          this.glitch?.();
          this.audio?.pop?.(p.pos);
          this.warn('THE NOISE CARRIED', 2600);
          if (hosting()) this.monster?.noise?.('work', p.pos.x, p.pos.z, myId());
        }

        if (p.progress >= p.needTime && (p.askedAt || -9) < state.t - 1) {
          p.askedAt = state.t;
          if (p.type === 'tape') {
            request({ act: 'tape', idx: p.idx });
          } else if (p.type === 'paper') {
            request({ act: 'paper', idx: p.idx });
          } else {
            request({ act: 'prop-done', pType: p.type, idx: p.idx });
          }
        }
      }
    }

    if (state.phase === 3 && hosting() && this.monster?.active && (() => { let near = false; this.monster.players((id, p) => { if (Math.hypot(p.x - this.monster.pos.x, p.z - this.monster.pos.z) < 23) near = true; }); return near; })()) {
      const prevSec = Math.floor(state.emfAccum);
      state.emfAccum += dt;
      if (Math.floor(state.emfAccum) > prevSec) {
        advanceTask('emf', 1);
      }
    }

    if (state.phase === 5 && state.beaconPos && state.beaconGroup && !state.missionComplete) {
      const u = state.beaconGroup.userData;
      const holdingBeacon = !state.uploadJammed && state.propLockoutTimer <= 0 && nearInter?.kind === 'beacon' && using();

      state.holdingBeacon = holdingBeacon; const others = hosting() ? beaconHeldBy() : 0, working = holdingBeacon || others > 0;
      const speedMult = working ? 6.5 : 1.2;
      u.cage.rotation.y += dt * speedMult;
      u.cage.rotation.x += dt * (speedMult * 0.5);
      u.core.scale.setScalar(1 + 0.22 * Math.sin(state.t * (holdingBeacon ? 14 : 4)));

      if (state.uploadJammed) {
        u.ptLight.color.setHex(0xff3322);
        state.jamTimer -= dt;
        if (state.jamTimer <= 0) {
          state.uploadJammed = false; if (hosting() && online()) broadcastInvEvent({ act: 'beacon-state', jammed: false, pct: state.uploadPct });
          u.ptLight.color.setHex(0x7aff66);
          this.say('SIGNAL CLEAR. CARRY ON CALLING', 2400);
        }
        renderObjectivesHUD();
      } else if (working) {
        activelyHoldingSomething = true;
        u.ptLight.color.setHex(0x7aff66);
        state.uploadPct = Math.min(hosting() ? 100 : 99.9, state.uploadPct + dt * 2.4); if (online() && (state.beatT = (state.beatT || 0) - dt) <= 0) { state.beatT = .4; dirty(); }

        if (holdingBeacon) triggerMonsterObjectiveSabotage(state.beaconPos, state.beaconCell, null, dt);

        if ((state.pingTimer -= dt) <= 0) {
          state.pingTimer = 0.6;
          this.audio?.tone?.(1100 + state.uploadPct * 6, 0.07, 0.05, 'square', state.beaconPos);
        }

        if (!hosting()) { /* the host will say */ } else if (
          (state.uploadPct >= 30 && !state.jam30Done) ||
          (state.uploadPct >= 65 && !state.jam65Done) ||
          (state.uploadPct >= 90 && !state.jam90Done)
        ) {
          if (state.uploadPct >= 90) state.jam90Done = true;
          else if (state.uploadPct >= 65) state.jam65Done = true;
          else state.jam30Done = true;

          broadcastInvEvent({ act: 'beacon-state', jammed: true, pct: state.uploadPct, jamTimer: 12 });
          this.monster?.noise?.('beacon', state.beaconPos.x, state.beaconPos.z, myId());
        }

        if (state.uploadPct >= 100 && hosting()) {
          end('radio');
        } else {
          renderObjectivesHUD();
        }
      } else {
        u.ptLight.color.setHex(0x7aff66);
        renderObjectivesHUD();
      }
    }

    if (!activelyHoldingSomething) {
      state.holdNoiseAccum = Math.max(0, state.holdNoiseAccum - dt * 1.6);
    }

    cheats.tick(); pointOut(inspectViewfinder());
    updateObjectiveCompass();
  };

  setupDeck();
}

function bootWhenReady() {
  if (window.game && window.game.world) {
    window.boot?.step('passengers'); initInvestigationSystem(window.game); window.boot?.done(); window.game.ui.first('lobby');
  } else {
    requestAnimationFrame(bootWhenReady);
  }
}
bootWhenReady();
