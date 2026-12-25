import * as THREE from 'three';
import { buildBelongings, buildPump, buildBreaker, buildEpirb, isSharedPropMaterial } from './ferry-props.js';

const $ = id => document.getElementById(id);
const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const mulberry32 = s => () => {
  s = s + 0x6D2B79F5 | 0;
  let t = Math.imul(s ^ s >>> 15, 1 | s);
  t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
  return ((t ^ t >>> 14) >>> 0) / 4294967296;
};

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
      clue: '<span>FLASH-SHY:</span> under 10m the flash drives it off',
      intel: "The flash hurts it. If it's near enough to touch, take its picture."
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
      clue: '<span>SETS HARD:</span> the flash holds it still for 3.5s',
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
      clue: '<span>SHIES FROM THE BEAM:</span> torchlight slows it',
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
      id: 'hunt_corpse_camper',
      axis: 'HUNT DOCTRINE',
      clue: '<span>WATCHES THE LUGGAGE:</span> stands in doorways when you take a tape',
      intel: "It minds the bags. If you take something from one, look up. It'll be in a doorway."
    },
    {
      id: 'hunt_terminal_rusher',
      axis: 'HUNT DOCTRINE',
      clue: '<span>PULLS THE PLUG:</span> trips pumps and breakers while you hold [SPACE]',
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
      clue: '<span>INTERRUPTS:</span> static knocks your hand off [SPACE]',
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

/* What the tannoy says. [subtitle, spoken version if it should differ] */
const PA = {
  1: ['Good evening and welcome aboard the M/F Halcyon. Our crossing tonight will take seven hours. Cabins are on this deck. We wish you a pleasant night.',
    'Would the owner of a grey suitcase please return to deck four.',
    'The café is now closed. The café will reopen when we can see land.'],
  2: ['Passengers are reminded that the car deck is closed during the crossing. If you hear your name, please do not answer.',
    'Would the passenger who has lost a child please go to the information desk. Would the passenger who has found one please put it back.'],
  3: ['Would the passenger in cabin 0417 please remain in cabin 0417.',
    'We are currently passing through some weather. There are no windows on this side of the ship.'],
  4: ['There is water on deck four. This is normal. Crew, please stop counting the passengers.',
    'Good evening. We have now been at sea for seven hours. We have now been at sea for seven hours.'],
  5: ['This is the captain. I am speaking to you from the bridge. There has never been a bridge.']
};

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

  const vfFrame = $('vf-frame');
  const vfLabel = $('vf-label');
  const objPhase = $('obj-phase');
  const objList = $('obj-list');
  const compassEl = $('uplink-compass');
  const clueTitle = $('clue-title');
  const clueList = $('clue-list');
  const tapeSub = $('tape-sub');
  const lobbyEl = $('lobby');
  const levelEl = $('level');
  const flashEl = $('flash');
  const statusEl = $('status');
  const camDir = new THREE.Vector3();
  const toTarget = new THREE.Vector3();
  const eeriePos = new THREE.Vector3();
  let subTimer = 0;

  // 1. CO-OP BACK BUTTON
  $('lb-back')?.addEventListener('click', () => {
    if (g.mp && !g.mp.coop) g.mp.fail('');
    $('lb-panel').style.display = 'none';
    $('lb-modes').style.display = 'block';
    $('lb-status').textContent = '';
  });

  // 2. START WITH FLASHLIGHT OFF
  function enforceFlashlightStartOff() {
    if (!g.flash) return;
    g.flash.on = false;
    g.flash.spot.intensity = 0;
    g.flash.fill.intensity = 0;
  }
  enforceFlashlightStartOff();

  const lockAndStart = () => {
    g.audio?.init();
    enforceFlashlightStartOff();
    if (!g.player?.isMobileDevice) {
      try { g.player?.controls?.lock(); } catch (_) {}
    }
  };
  $('lb-solo')?.addEventListener('click', lockAndStart);
  $('lb-enter')?.addEventListener('click', lockAndStart);

  // 3. BLOCK SECTOR CHANGING IN MULTIPLAYER & TRACK FLASHLIGHT SWITCH [F]
  addEventListener('keydown', e => {
    if (e.code === 'KeyR' && g.mp?.coop) {
      e.stopImmediatePropagation();
      g.say('NOBODY LEAVES THE DECK ALONE', 1800);
    }
    if (e.code === 'KeyF' && !e.repeat && hasMutation('beam_toggle_aggro')) {
      const m = g.monster;
      if (m && m.active && !g.dead && m.dist() < 20) {
        const c = g.camera.position;
        m.known = { x: c.x, z: c.z, cell: m.cellId(c.x, c.z), time: m.age };
        if (m.mode === 'PATROL') m.change('STALK');
      }
    }
  }, true);

  function updateSectorLabel() {
    if (levelEl) levelEl.textContent = String(4 - (g.level || 0));
    if (g.mp && !g.mp._sectorLocked) {
      g.mp._sectorLocked = true;
      g.mp.escape = function() {
        if (!this.isHost) return;
        const sameSeed = this.seed, sameSector = Math.max(0, this.g.level);
        this.share.world('level', { seed: sameSeed, level: sameSector });
        this.startLevel(sameSeed, sameSector);
      };
    }
  }

  let spaceHeld = false;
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
    bluffChargeActive: false,
    holdNoiseAccum: 0,
    eerieTimer: 9,
    lastCamYaw: 0,
    feintTimer: 0,
    traitTimers: { beamOn: 0, still: 0, sprint: 0, crank: 0, gaze: 0, spin: 0 },
    usedPuddles: new Set(),
    t: 0,
    menuYawBase: null
  };

  function pulseScreenTint(hexColor, alpha = 0.35, ms = 450) {
    if (!flashEl) return;
    flashEl.style.background = hexColor;
    flashEl.style.opacity = String(alpha);
    setTimeout(() => {
      flashEl.style.opacity = '0';
      setTimeout(() => { flashEl.style.background = '#fff'; }, 300);
    }, ms);
  }

  function showTranscript(header, body, ms = 9500) {
    if (!tapeSub) return;
    tapeSub.innerHTML = `<b>${header}</b>${body}`;
    tapeSub.classList.add('show');
    clearTimeout(subTimer);
    subTimer = setTimeout(() => tapeSub.classList.remove('show'), ms);
  }

  function renderCluesHUD() {
    if (!state.discoveredClues.length) {
      clueTitle.style.display = 'none';
      clueList.innerHTML = '';
      return;
    }
    clueTitle.style.display = 'block';
    clueTitle.textContent = 'WHAT THE OTHERS NOTICED';
    clueList.innerHTML = state.discoveredClues
      .map(idx => `<div class="clue-item">· ${state.mutations[idx]?.clue || ''}</div>`)
      .join('');
  }

  function rollMutationsForSector(seedInput) {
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
    return state.mutations.some(m => m.id === id);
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

  function handleNetworkInvestigationEvent(d) {
    if (d.act === 'tape') {
      const p = state.props.find(x => x.type === 'tape' && x.idx === d.idx);
      if (p && !p.done) {
        p.done = true;
        p.progress = p.needTime;
        if (p.tapeMesh) p.tapeMesh.visible = false;
        if (p.ledLight) p.ledLight.intensity = 0.25;
        const clueIdx = d.idx % state.mutations.length;
        if (!state.discoveredClues.includes(clueIdx)) {
          state.discoveredClues.push(clueIdx);
          renderCluesHUD();
        }
        if (p.tapeData) {
          showTranscript(p.tapeData.header, p.tapeData.transcript, 9500);
        }
        pulseScreenTint('#7a0000', 0.3, 350);
        g.audio?.tone?.(1040, 0.16, 0.07, 'sine');
        advanceTask('tape', 1, true);
      }
    } else if (d.act === 'prop-done') {
      const p = state.props.find(x => x.type === d.pType && x.idx === d.idx);
      if (p && !p.done) {
        p.done = true;
        p.progress = p.needTime;
        const u = p.mesh?.userData;
        if (u?.light) {
          u.light.color.setHex(0xd9b36c);
          u.light.intensity = 2.6;
        }
        if (u?.frontPlate) u.frontPlate.material.map = getPowerJunctionTexture(true);
        if (u?.bulbMat) u.bulbMat.color.setHex(0xffd480);
        if (u?.leverPivot) u.leverPivot.rotation.x = 0.85;
        g.audio?.tone?.(1120, 0.3, 0.08, 'triangle', p.pos);
        g.say(p.type === 'relay' ? 'PUMP RUNNING' : 'BREAKER CLOSED', 2200);
        advanceTask(p.type, 1, true);
      }
    } else if (d.act === 'task') {
      advanceTask(d.taskId, d.amt || 1, true);
    } else if (d.act === 'uplink-state') {
      state.uploadJammed = !!d.jammed;
      if (typeof d.pct === 'number') state.uploadPct = Math.max(state.uploadPct, d.pct);
      if (d.jamTimer) state.jamTimer = d.jamTimer;
      renderObjectivesHUD();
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
        if (dist[k] === -1) {
          dist[k] = nextD;
          q[tail++] = k;
        }
      }
    }
    return dist;
  }

  function pickSpreadCells(count, minSteps, salt = 1, requireWall = false) {
    const w = g.world, n = w.n;
    let sx = Math.round(g.camera.position.x / 4);
    let sz = Math.round(g.camera.position.z / 4);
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
        if (occupied.has(id)) continue;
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
  const wallFor = (cx, cz) => g.world.bareWalls(cx, cz)[0] || DIRS.find(([dx, dz]) => g.world.isWall(cx + dx, cz + dz)) || null;

  function clearAllSectorProps() {
    if (state.propsGroup) {
      state.propsGroup.traverse(o => {
        if (o.geometry && !o.isSprite) o.geometry.dispose();
        if (o.material && !isSharedPropMaterial(o.material)) o.material.dispose();
      });
      g.scene.remove(state.propsGroup);
      state.propsGroup = null;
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
    compassEl.style.display = 'none';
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

  function spawnPhaseProps(type, count, minSteps, salt, needTime = 3.0) {
    if (!state.propsGroup) {
      state.propsGroup = new THREE.Group();
      g.scene.add(state.propsGroup);
    }
    if (state.props.some(p => p.type === type)) return;

    const cells = pickSpreadCells(count, minSteps, salt, type !== 'relay');
    const n = g.world.n, CELL = 4;

    cells.forEach((cellId, idx) => {
      const cx = (cellId / n) | 0, cz = cellId % n;
      const pos = new THREE.Vector3(cx * CELL, 0, cz * CELL);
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
      } else {
        grp = buildBreaker(wallFor(cx, cz), g.world.reach, getPowerJunctionTexture(false), glow);
      }
      grp.position.copy(pos);

      state.propsGroup.add(grp);
      state.props.push({
        type, idx, cell: cellId,
        pos: new THREE.Vector3(pos.x, 1.0, pos.z),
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

  function spawnUplinkTerminal() {
    if (state.beaconGroup) return;
    const cells = pickSpreadCells(1, 8, 99, false);
    const bestCell = cells[0] || 0;
    const n = g.world.n, CELL = 4;
    const bx = (bestCell / n) | 0, bz = bestCell % n;

    state.beaconCell = bestCell;
    state.beaconPos = new THREE.Vector3(bx * CELL, 1.35, bz * CELL);
    state.beaconDistMap = buildDistanceMap(g.world, bx, bz);

    const grp = new THREE.Group();
    grp.position.copy(state.beaconPos);

    const epirb = buildEpirb(glow);
    grp.add(epirb);
    grp.userData = epirb.userData;
    g.scene.add(grp);
    state.beaconGroup = grp;

    pulseScreenTint('#44ff66', 0.3, 450);
    g.warn('THE DISTRESS BEACON IS LIT — HOLD [SPACE] TO CALL MAYDAY', 3600);
    g.audio?.tone?.(880, 0.4, 0.09, 'sine', state.beaconPos);
  }

  function startPhase(p) {
    state.phase = p;
    g.setAct(p, p === 1);
    state.paQueue = (PA[p] || []).slice(); state.paT = p === 1 ? 14 : 9;
    state.uploadJammed = false;
    state.jamTimer = 0;
    state.bluffChargeActive = false;

    const phaseColors = ['', '#fff0a8', '#ffbb55', '#ff6655', '#66ccff', '#9eff7a'];
    if (objPhase) objPhase.style.color = phaseColors[p] || '#fff0a8';

    if (p === 1) {
      state.tasks = [
        { id: 'tape', label: 'COLLECT TAPES FROM LEFT LUGGAGE [HOLD SPACE]', cur: 0, need: 4 },
        { id: 'residue', label: 'PHOTOGRAPH THE STAINS ON THE CARPET', cur: 0, need: 2 },
        { id: 'entity1', label: 'FILM WHOEVER IS FOLLOWING YOU', cur: 0, need: 1 }
      ];
      spawnPhaseProps('tape', 5, 5, 11, 3.2);
    } else if (p === 2) {
      state.tasks = [
        { id: 'relay', label: 'RESTART THE BILGE PUMPS [HOLD SPACE]', cur: 0, need: 3 },
        { id: 'stalk', label: 'PHOTOGRAPH IT WATCHING YOU', cur: 0, need: 2 }
      ];
      spawnPhaseProps('relay', 4, 6, 22, 11.0);
      pulseScreenTint('#ffaa22', 0.28, 400);
      g.glitch?.();
      g.warn('THE CARPET IS WET — FIND THE BILGE PUMPS', 3400);
    } else if (p === 3) {
      state.emfAccum = 0;
      state.tasks = [
        { id: 'emf', label: 'STAY NEAR IT AND KEEP RECORDING (SEC)', cur: 0, need: 25 },
        { id: 'close', label: 'USE THE FLASH CLOSE UP (< 9M)', cur: 0, need: 2 },
        { id: 'entity3', label: 'FILM ITS FACES', cur: 0, need: 2 }
      ];
      pulseScreenTint('#ff2211', 0.34, 450);
      g.glitch?.();
      g.warn('IT ISN\'T ON THE PASSENGER LIST', 3400);
    } else if (p === 4) {
      state.tasks = [
        { id: 'junction', label: 'THROW THE EMERGENCY BREAKERS [HOLD SPACE]', cur: 0, need: 3 },
        { id: 'entity4', label: 'PHOTOGRAPH IT WHILE THE LIGHTS ARE UP', cur: 0, need: 2 }
      ];
      spawnPhaseProps('junction', 4, 6, 33, 13.0);
      pulseScreenTint('#d99b4e', 0.28, 450);
      g.glitch?.();
      g.warn('SHE\'S GOING DOWN — GET THE EMERGENCY POWER ON', 3400);
    } else if (p === 5) {
      state.tasks = [];
      spawnUplinkTerminal();
    }
    renderObjectivesHUD();
  }

  function setupSectorCampaign(seedOverride) {
    clearAllSectorProps();
    state.seed = (seedOverride ?? g.mp?.seed ?? trueChaosSeed()) | 0;
    updateSectorLabel();
    enforceFlashlightStartOff();
    rollMutationsForSector(state.seed);
    state.usedPuddles.clear();
    state.uploadPct = 0;
    state.jam30Done = false;
    state.jam65Done = false;
    state.jam90Done = false;
    state.missionComplete = false;
    state.propLockoutTimer = 0;
    startPhase(1);
  }

  function renderObjectivesHUD() {
    const titles = [
      '',
      '1/5 // LOST PROPERTY',
      '2/5 // TAKING ON WATER',
      '3/5 // NOT ON THE MANIFEST',
      '4/5 // EMERGENCY POWER',
      '5/5 // MAYDAY'
    ];
    objPhase.textContent = state.missionComplete ? 'MAYDAY // RECEIVED' : titles[state.phase];

    if (state.phase < 5) {
      let allDone = true, html = '';
      for (const t of state.tasks) {
        const c = Math.floor(Math.min(t.cur, t.need));
        const done = c >= t.need;
        if (!done) allDone = false;
        html += `<div class="obj-item ${done ? 'done' : ''}">${done ? '✓' : '·'} ${t.label} (${c}/${t.need})</div>`;
      }
      objList.innerHTML = html;
      if (allDone) startPhase(state.phase + 1);
      return;
    }

    const pctStr = state.uploadPct.toFixed(1) + '%';
    let html = '';
    if (state.missionComplete) {
      html = `<div class="obj-item done">✓ MAYDAY SENT. SOMEONE ANSWERED.</div>`;
    } else if (state.uploadJammed) {
      html = `<div class="obj-item jammed">⚠ IT IS SITTING ON THE SIGNAL (${pctStr}) — FLASH IT OR LAST ${Math.ceil(state.jamTimer)}S</div>`;
    } else if (spaceHeld && getNearbyInteractable()?.kind === 'uplink') {
      html = `<div class="obj-item extract">▸ MAYDAY, MAYDAY: ${pctStr} (KEEP HOLDING [SPACE])</div>`;
    } else {
      html = `<div class="obj-item extract">· HOLD [SPACE] AT THE DISTRESS BEACON (${pctStr} SENT)</div>`;
    }
    objList.innerHTML = html;
  }

  function advanceTask(id, amount = 1, fromNet = false) {
    let changed = false;
    for (const t of state.tasks) {
      if (t.id === id && t.cur < t.need) {
        t.cur = Math.min(t.need, t.cur + amount);
        changed = true;
      }
    }
    if (changed) {
      if (!fromNet && g.share?.on) {
        g.share.world('inv-event', { act: 'task', taskId: id, amt: amount });
      }
      renderObjectivesHUD();
    }
    return changed;
  }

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
      if (d <= 3.8) return { kind: 'uplink', dist: d };
    }
    let bestProp = null, bestD = 3.5;
    for (const p of state.props) {
      if (p.done) continue;
      const d = Math.hypot(p.pos.x - c.x, p.pos.z - c.z);
      if (d <= bestD) {
        bestD = d;
        bestProp = p;
      }
    }
    if (bestProp) return { kind: 'prop', prop: bestProp, dist: bestD };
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

  function triggerMonsterObjectiveSabotage(targetPos, targetCell, prop, dt = 0.016) {
    const m = g.monster;
    if (!m || !m.active || g.dead || (g.mp?.coop && !g.mp.isHost)) return;

    const rushBonus = hasMutation('hunt_terminal_rusher') ? 1.35 : 1.0;
    state.holdNoiseAccum += dt * rushBonus;
    const d = m.dist();

    // PHASE 1: THE WATCHER (Never chases or kills you on [SPACE]! Only stalks & stares from doorways!)
    if (state.phase === 1) {
      // Prevent any accidental chase while extracting early corpse tapes
      if (m.mode === 'CHASE') {
        m.change('STALK');
        m.retreat = false;
      }
      if ((state.sabotageTimer -= dt) <= 0) {
        state.sabotageTimer = 1.6;
        m.known = { x: targetPos.x, z: targetPos.z, cell: targetCell, time: m.age };

        if (d > 17) {
          // Quietly walk toward a nearby corridor so it can watch the player
          if (m.mode === 'PATROL' || m.mode === 'SEARCH') m.change('INVESTIGATE');
        } else if (d >= 7.5 && d <= 17) {
          // Stand at the end of the hall or peek around a corner watching the player extract the tape!
          m.change('STALK');
          m.retreat = false;
          m._staring = true;
          m.lingerT = 1;
          m._stareUntil = m.age + 3.5;
          m.dir.set(g.camera.position.x - m.pos.x, 0, g.camera.position.z - m.pos.z).normalize();
          if (Math.random() < 0.35) g.audio?.whisper?.(m.pos, d);
        } else if (d < 7.5) {
          // If the player walks too close to it in Phase 1, it backs away into the shadows instead of killing!
          m.change('STALK');
          m.retreat = true;
          m._stalkT = m.age + 2.5;
        }
      }
      return;
    }

    // PHASE 2: THE SABOTEUR (Approaches to stalk/peek, then disrupts the relay with an EMP/acoustic pop!)
    if (state.phase === 2) {
      if ((state.sabotageTimer -= dt) <= 0) {
        state.sabotageTimer = 1.3;
        m.known = { x: targetPos.x, z: targetPos.z, cell: targetCell, time: m.age };
        if (d > 15 && (m.mode === 'PATROL' || m.mode === 'SEARCH')) {
          m.change('STALK');
          m.retreat = false;
        }
      }
      // If you hold [SPACE] for >4.2s continuously while the monster is within 20m, it disrupts the relay!
      if (state.holdNoiseAccum > 4.2 && d < 20 && state.disruptCooldown <= 0) {
        state.holdNoiseAccum = 0;
        state.disruptCooldown = 7.5;
        triggerDisruptionShock(prop, '⚠ THE PUMP CHOKED ON SOMETHING — LOOK AROUND');
        // Monster steps out to stare or ambush-lure you instead of sprinting
        m.change(Math.random() < 0.5 ? 'AMBUSH' : 'STALK');
        m.retreat = false;
      }
      return;
    }

    // PHASE 3 & 4: BLUFF CHARGES & BREAKER TRIPPING (Disrupts progress & bluff-rushes to scare you off!)
    if (state.phase === 3 || state.phase === 4) {
      if ((state.sabotageTimer -= dt) <= 0) {
        state.sabotageTimer = 1.1;
        m.known = { x: targetPos.x, z: targetPos.z, cell: targetCell, time: m.age };
        if (d > 16 && m.mode === 'PATROL') m.change('STALK');
      }

      const tripThreshold = hasMutation('hunt_terminal_rusher') ? 3.4 : 4.6;
      if (state.holdNoiseAccum > tripThreshold && state.disruptCooldown <= 0) {
        state.holdNoiseAccum = 0;
        state.disruptCooldown = 8.0;
        triggerDisruptionShock(prop, '⚠ IT TRIPPED THE BREAKER — LET GO OF [SPACE] AND BACK AWAY');

        // Launch a BLUFF CHARGE: it roars and runs toward your doorway, but if you let go of [SPACE]
        // and back up, it stops at ~5.5m, stares at you, and slips back into the shadows!
        state.bluffChargeActive = true;
        m.change('CHASE');
        m.retreat = false;
      }
      return;
    }

    // PHASE 5: FINAL GREENLIGHT UPLINK SIEGE (High tension, real hunts & EMP signal jams)
    if ((state.sabotageTimer -= dt) <= 0) {
      state.sabotageTimer = 1.0;
      m.known = { x: targetPos.x, z: targetPos.z, cell: targetCell, time: m.age };
      if (d > 15 && m.mode !== 'CHASE') {
        m.change('STALK');
        m.retreat = false;
      } else if (d <= 15 && state.holdNoiseAccum > 4.0 && m.mode !== 'CHASE') {
        state.holdNoiseAccum = 0;
        m.change('CHASE');
        g.warn('⚠ IT HEARD THE MAYDAY — RUN, OR FLASH IT', 2600);
      }
    }
  }

  // Eerie Slow-Burn Atmospheric Director (Sightings, Whispers, Sub-Bass Drops, Bluff-Charge Abort)
  function updateEerieAtmosphere(dt) {
    if (g.dead) return;
    const m = g.monster;
    const c = g.camera.position;
    const d = m && m.active ? m.dist() : 99;

    // 1. Handle Bluff-Charge Abort: if the monster is bluff-charging from a terminal disruption
    // and gets within 5.8m while the player is NOT holding [SPACE], it aborts the kill and stalks/stares!
    if (state.bluffChargeActive && m && m.active) {
      if (m.mode !== 'CHASE') {
        state.bluffChargeActive = false;
      } else if (!spaceHeld && d < 5.8) {
        state.bluffChargeActive = false;
        m.change('STALK');
        m.retreat = true;
        m._stalkT = m.age + 3.0;
        m.startFlickerWarning?.();
        g.audio?.hiss?.(m.pos);
        g.say('IT STOPPED IN THE DOORWAY.', 2000);
      }
    }

    // 2. Keep Phase 1 strictly non-lethal unless the player literally walks inside the monster (< 1.2m)
    if (state.phase === 1 && m && m.active && m.mode === 'CHASE' && d > 2.2) {
      m.change('STALK');
      m.retreat = d < 7.0;
    }

    // 3. Unscripted Eerie Events (Every 9–16 seconds)
    if ((state.eerieTimer -= dt) > 0) return;
    state.eerieTimer = 9 + Math.random() * 8;

    const roll = Math.random();
    if (roll < 0.30) {
      g.camera.getWorldDirection(camDir);
      eeriePos.set(c.x - camDir.x * 1.8, 1.5, c.z - camDir.z * 1.8);
      g.audio?.whisper?.(eeriePos, 1.6);
      if (statusEl) {
        const eerieTexts = [
          'AUDIO: BREATHING',
          'AUDIO: 2 PASSENGERS',
          'AUDIO: FOOTSTEPS (4)',
          'AUTOFOCUS: FACE FOUND',
          'AUTOFOCUS: 11 FACES FOUND'
        ];
        statusEl.textContent = eerieTexts[(Math.random() * eerieTexts.length) | 0];
        g._lastSt = '';
      }
    } else if (roll < 0.60) {
      g.audio?.tone?.(38, 2.2, 0.14, 'sine', c);
      m?.startFlickerWarning?.();
    } else if (roll < 0.85) {
      const corpse = state.props.find(p => p.type === 'tape' && !p.done);
      if (corpse) {
        g.audio?.monsterStep?.(corpse.pos, Math.hypot(corpse.pos.x - c.x, corpse.pos.z - c.z));
      }
    } else {
      pulseScreenTint('#440000', 0.18, 90);
      g.audio?.hiss?.(m?.pos || c);
    }
  }

  function inspectViewfinder() {
    const cam = g.camera, c = cam.position, m = g.monster, w = g.world;
    if (!w || g.dead) return { type: null };

    const inter = getNearbyInteractable();
    if (inter) return { type: 'interact', inter };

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

    if (m?.trail?.length) {
      for (let i = m.trail.length - 1; i >= Math.max(0, m.trail.length - 45); i--) {
        const p = m.trail[i];
        if (state.usedPuddles.has(p.seq)) continue;
        toTarget.set(p.x - c.x, 0.05 - c.y, p.z - c.z);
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

  function applyMonsterMutationsTick(dt) {
    const m = g.monster, p = g.player;
    if (!m || !m.active || g.dead || (g.mp?.coop && !g.mp.isHost)) return;

    const d = m.dist();
    const c = g.camera.position;

    if (hasMutation('beam_moth') && g.flash?.on && !g.dark && d < 26) {
      state.traitTimers.beamOn += dt;
      if (state.traitTimers.beamOn > 5.0) {
        state.traitTimers.beamOn = 1.5;
        m.known = { x: c.x, z: c.z, cell: m.cellId(c.x, c.z), time: m.age };
        if (m.mode === 'PATROL' || m.mode === 'SEARCH') m.change('STALK');
      }
    } else {
      state.traitTimers.beamOn = Math.max(0, state.traitTimers.beamOn - dt);
    }

    if (hasMutation('beam_averse') && g.flash?.on && !g.dark && d < 14 && m.seenT > 0.1) {
      m.stepBy?.(-m.dir.x * dt * 1.1, -m.dir.z * dt * 1.1);
    }

    if (hasMutation('beam_dark_sprinter') && (!g.flash?.on || g.dark) && d < 28 && d > 9 && m.freeze <= 0) {
      if (m.mode === 'PATROL') m.change('STALK');
    }

    if (hasMutation('beam_parasite') && g.flash?.on && !g.dark && d < 15 && m.seenT > 0.1) {
      g.flash.battery = Math.max(0, g.flash.battery - dt * 0.018);
    }

    if (hasMutation('beam_gaze_breaker') && g.flash?.on && !g.dark && d < 18 && m.seenT > 0.2) {
      state.traitTimers.gaze += dt;
      if (state.traitTimers.gaze > 3.0 && m.mode !== 'CHASE' && state.phase >= 2) {
        state.traitTimers.gaze = 0;
        state.bluffChargeActive = state.phase < 4;
        m.change('CHASE');
      }
    } else {
      state.traitTimers.gaze = Math.max(0, state.traitTimers.gaze - dt);
    }

    if (hasMutation('sound_crank_hunter') && p.winding && !g.dark && d < 26) {
      state.traitTimers.crank += dt;
      if (state.traitTimers.crank > 1.5) {
        state.traitTimers.crank = 0;
        m.known = { x: c.x, z: c.z, cell: m.cellId(c.x, c.z), time: m.age };
        if (m.mode === 'PATROL' || m.mode === 'SEARCH') m.change('STALK');
      }
    } else {
      state.traitTimers.crank = Math.max(0, state.traitTimers.crank - dt * 0.5);
    }

    if (hasMutation('sound_still_ambush') && !p.moving && !p.winding && d < 24) {
      state.traitTimers.still += dt;
      if (state.traitTimers.still > 4.0) {
        state.traitTimers.still = 1.0;
        m.known = { x: c.x, z: c.z, cell: m.cellId(c.x, c.z), time: m.age };
        if (m.mode === 'PATROL' || m.mode === 'SEARCH') {
          m.change('STALK');
          m.retreat = false;
        }
      }
    } else {
      state.traitTimers.still = 0;
    }

    if (hasMutation('sound_sprint_chaser') && p.running && p.moving && d < 25) {
      state.traitTimers.sprint += dt;
      if (state.traitTimers.sprint > 3.0) {
        state.traitTimers.sprint = 0;
        m.known = { x: c.x, z: c.z, cell: m.cellId(c.x, c.z), time: m.age };
        if (m.mode === 'PATROL' || m.mode === 'SEARCH') m.change('STALK');
      }
    } else {
      state.traitTimers.sprint = Math.max(0, state.traitTimers.sprint - dt);
    }

    if (hasMutation('sound_low_batt_shark') && (g.flash?.battery || 1) < 0.35 && d < 30) {
      if (m.mode === 'PATROL') {
        m.known = { x: c.x, z: c.z, cell: m.cellId(c.x, c.z), time: m.age };
        m.change('STALK');
      }
    }

    if (hasMutation('sound_proximity_hum') && d < 14 && !p.running && m.mode === 'PATROL') {
      m.known = { x: c.x, z: c.z, cell: m.cellId(c.x, c.z), time: m.age };
      m.change('STALK');
    }

    const yawDelta = Math.abs(g.camera.rotation.y - state.lastCamYaw);
    state.lastCamYaw = g.camera.rotation.y;
    if (hasMutation('sound_panic_feeder') && yawDelta > 0.08 && d < 20) {
      state.traitTimers.spin += dt * 3;
      if (state.traitTimers.spin > 1.6 && m.mode === 'PATROL') {
        state.traitTimers.spin = 0;
        m.change('AMBUSH');
      }
    } else {
      state.traitTimers.spin = Math.max(0, state.traitTimers.spin - dt);
    }

    // Only apply extra speed in late phases (Phase 4 & 5)
    if (hasMutation('hunt_relentless') && m.mode === 'CHASE' && m.freeze <= 0 && state.phase >= 4) {
      m.move?.(dt, 0.55);
    }

    if (hasMutation('hunt_emp_aura') && d < 14 && Math.random() < dt * 2.5) {
      m.startFlickerWarning?.();
    }

    if (hasMutation('hunt_fake_retreat') && m.retreat) {
      state.feintTimer += dt;
      if (state.feintTimer > 2.4) {
        state.feintTimer = 0;
        m.retreat = false;
        m.change('AMBUSH');
      }
    } else {
      state.feintTimer = 0;
    }
  }

  const origBlast = g.cameraBlast.bind(g);
  g.cameraBlast = function() {
    const ready = !this.dead && !this.dark && (this.player.controls.isLocked || this.player.isMobileDevice);
    if (!ready) return;

    const vf = inspectViewfinder();
    if (vf.type === 'interact' && !spaceHeld) {
      this.say('HOLD [SPACE] (YOU CAN LET GO AND COME BACK TO IT)', 2000);
      return;
    }

    if (this.camCD > 0) return;
    origBlast();

    if (vf.type === 'monster') {
      const m = this.monster;
      const distStr = vf.dist.toFixed(1) + 'M';
      let grade = `ON TAPE: ${vf.tag} [${distStr}]`;

      advanceTask('entity1', 1);
      advanceTask('stalk', 1);
      advanceTask('entity3', 1);
      advanceTask('entity4', 1);

      if (hasMutation('strobe_emp') && vf.dist < 11.5 && this.flash) {
        this.flash.battery = Math.max(0, this.flash.battery - 0.25);
        this.warn('⚠ IT DRANK THE FLASH — BATTERY DOWN 25%', 2400);
      }
      if (hasMutation('strobe_range_aggro') && vf.dist >= 11.0) {
        m.known = { x: this.camera.position.x, z: this.camera.position.z, cell: m.cellId(this.camera.position.x, this.camera.position.z), time: m.age };
        if (m.mode !== 'CHASE') m.change('STALK');
        this.warn('⚠ IT SAW THE FLASH FROM THERE', 2500);
      }

      if (vf.dist < 9.5) {
        advanceTask('close', 1);
        grade = `ON TAPE: TOO CLOSE [${distStr}]`;

        if (hasMutation('strobe_berserk') && state.phase >= 2) {
          m.freeze = 0;
          m._flashResponse = null;
          m.retreat = false;
          state.bluffChargeActive = state.phase < 4;
          m.change('CHASE');
          this.warn('⚠ THE FLASH MADE IT ANGRY', 2600);
        } else if (hasMutation('strobe_repel')) {
          m.freeze = 1.6;
          state.bluffChargeActive = false;
          m.change('STALK');
          m.retreat = true;
        } else if (hasMutation('strobe_paralyze')) {
          m.freeze = 3.5;
          state.bluffChargeActive = false;
          this.say('IT HAS SET SOLID — MOVE, NOW', 2400);
        } else if (hasMutation('strobe_blink')) {
          const cx = Math.round(m.pos.x / 4), cz = Math.round(m.pos.z / 4);
          for (const [dx, dz] of DIRS) {
            if (isFloor(this.world, cx + dx, cz + dz)) {
              m.pos.x = (cx + dx) * 4;
              m.pos.z = (cz + dz) * 4;
              break;
            }
          }
          m.change('AMBUSH');
          this.warn('⚠ IT STEPPED SIDEWAYS OUT OF THE PICTURE', 2500);
        }
      }

      if (state.uploadJammed) {
        broadcastInvEvent({ act: 'uplink-state', jammed: false, pct: state.uploadPct });
        grade = 'SIGNAL CLEAR — HOLD [SPACE] TO GO ON';
      }

      this.say(grade, 2400);
      this.audio?.tone?.(1320, 0.12, 0.06, 'sine');
    } else if (vf.type === 'residue' && vf.puddle) {
      state.usedPuddles.add(vf.puddle.seq);
      const scored = advanceTask('residue', 1);
      this.say(scored ? 'THE STAIN IS WARM.' : 'ANOTHER STAIN.', 2000);
      this.audio?.tone?.(980, 0.1, 0.05, 'sine');
    }
  };

  function updateObjectiveCompass() {
    const cam = g.camera.position, w = g.world, n = w.n, CELL = 4;
    let targetPos = null, distMap = null, labelPrefix = 'SIGNAL';

    const phasePropType = { 1: 'tape', 2: 'relay', 4: 'junction' }[state.phase];

    if (state.phase === 5 && state.beaconPos && !state.missionComplete) {
      targetPos = state.beaconPos;
      distMap = state.beaconDistMap;
      labelPrefix = 'DISTRESS BEACON';
    } else if (phasePropType) {
      let bestD = Infinity;
      for (const p of state.props) {
        if (p.done || p.type !== phasePropType) continue;
        const d = Math.hypot(p.pos.x - cam.x, p.pos.z - cam.z);
        if (d < bestD) {
          bestD = d;
          targetPos = p.pos;
          distMap = p.distMap;
          const pct = Math.round((p.progress / p.needTime) * 100);
          const pctTag = pct > 0 ? ` (${pct}%)` : '';
          labelPrefix = (p.type === 'tape' ? 'LEFT LUGGAGE' : p.type === 'relay' ? 'BILGE PUMP' : 'BREAKER') + pctTag;
        }
      }
    }

    if (!targetPos) {
      compassEl.style.display = 'none';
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
            if (distMap[nid] >= 0 && distMap[nid] < curD) {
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

    let dirText;
    if (Math.abs(deg) <= 28) dirText = '▲ AHEAD';
    else if (deg > 28 && deg <= 70) dirText = '↗ SLIGHT RIGHT';
    else if (deg > 70 && deg <= 125) dirText = '▶ TURN RIGHT';
    else if (deg < -28 && deg >= -70) dirText = '↖ SLIGHT LEFT';
    else if (deg < -70 && deg >= -125) dirText = '◀ TURN LEFT';
    else dirText = '▼ BEHIND';

    compassEl.style.display = 'block';
    compassEl.textContent = `${labelPrefix}: ${Math.round(pathMeters)}M [${dirText}]`;
  }

  const origNewLevel = g.newLevel.bind(g);
  g.newLevel = function(seed) {
    origNewLevel(seed);
    state.menuYawBase = null;
    setupSectorCampaign(seed);
  };

  const origUpdate = g.update.bind(g);
  g.update = function(dt) {
    origUpdate(dt);
    state.t += dt;
    state.disruptCooldown = Math.max(0, state.disruptCooldown - dt);
    state.propLockoutTimer = Math.max(0, state.propLockoutTimer - dt);

    if (lobbyEl && !lobbyEl.classList.contains('hidden')) {
      if (state.menuYawBase === null) state.menuYawBase = this.camera.rotation.y;
      this.camera.rotation.order = 'YXZ';
      this.camera.rotation.y = state.menuYawBase + Math.sin(state.t * 0.18) * 0.16;
      this.camera.rotation.x = Math.sin(state.t * 0.5) * 0.02;
      return;
    }

    if (state.paQueue?.length && !this.dead && !this.dark && (state.paT -= dt) <= 0) {
      state.paT = 55 + Math.random() * 40;
      this.announce(state.paQueue.shift());
    }
    applyMonsterMutationsTick(dt);
    updateEerieAtmosphere(dt);

    const nearInter = getNearbyInteractable();
    let activelyHoldingSomething = false;

    for (const p of state.props) {
      const u = p.mesh.userData;
      const isTarget = !p.done && state.propLockoutTimer <= 0 && nearInter?.kind === 'prop' && nearInter.prop === p && spaceHeld && !this.dead;
      p.beingHeld = isTarget;

      if (!p.done) {
        if (p.type === 'tape' && p.ledLight) {
          p.ledLight.intensity = isTarget ? 4.2 : ((Math.sin(state.t * 7 + p.idx) > 0.1) ? 3.0 : 0.25);
        } else if (p.type === 'relay' && u.spinner) {
          u.spinner.rotation.y += dt * (isTarget ? 8.0 : 1.2);
        } else if (p.type === 'junction') {
          if (u.leverPivot) {
            const ratio = p.progress / p.needTime;
            u.leverPivot.rotation.x = -0.75 + ratio * 1.6;
          }
          if (u.light) {
            u.light.intensity = isTarget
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
          state.pingTimer = p.type === 'tape' ? 0.55 : 0.85;
          const freq = p.type === 'tape' ? 620 + pct * 4 : (p.type === 'relay' ? 820 + pct * 3 : 140 + pct * 1.8);
          this.audio?.tone?.(freq, 0.09, 0.05, p.type === 'tape' ? 'triangle' : 'sawtooth', p.pos);
        }

        triggerMonsterObjectiveSabotage(p.pos, p.cell, p, dt);

        if (p.type !== 'tape' && pct >= 50 && p.sabotageMilestone < 1) {
          p.sabotageMilestone = 1;
          this.glitch?.();
          this.audio?.pop?.(p.pos);
          this.warn('⚠ THE NOISE CARRIED', 2600);
          if (this.monster?.active) {
            this.monster.known = { x: p.pos.x, z: p.pos.z, cell: p.cell, time: this.monster.age };
            if (this.monster.mode === 'PATROL' || this.monster.mode === 'SEARCH') {
              this.monster.change('STALK');
              this.monster.retreat = false;
            }
          }
        }

        if (p.progress >= p.needTime) {
          if (p.type === 'tape') {
            broadcastInvEvent({ act: 'tape', idx: p.idx });
          } else {
            broadcastInvEvent({ act: 'prop-done', pType: p.type, idx: p.idx });
          }
        }
      }
    }

    if (state.phase === 3 && !this.dead && this.monster?.active && this.monster.dist() < 23) {
      const prevSec = Math.floor(state.emfAccum);
      state.emfAccum += dt;
      if (Math.floor(state.emfAccum) > prevSec) {
        advanceTask('emf', 1);
      }
    }

    if (state.phase === 5 && state.beaconPos && state.beaconGroup && !state.missionComplete) {
      const u = state.beaconGroup.userData;
      const holdingUplink = !state.uploadJammed && state.propLockoutTimer <= 0 && nearInter?.kind === 'uplink' && spaceHeld && !this.dead;

      const speedMult = holdingUplink ? 6.5 : 1.2;
      u.cage.rotation.y += dt * speedMult;
      u.cage.rotation.x += dt * (speedMult * 0.5);
      u.core.scale.setScalar(1 + 0.22 * Math.sin(state.t * (holdingUplink ? 14 : 4)));

      if (state.uploadJammed) {
        u.ptLight.color.setHex(0xff3322);
        state.jamTimer -= dt;
        if (state.jamTimer <= 0) {
          state.uploadJammed = false;
          u.ptLight.color.setHex(0x7aff66);
          this.say('SIGNAL CLEAR — HOLD [SPACE] TO GO ON', 2400);
        }
        renderObjectivesHUD();
      } else if (holdingUplink) {
        activelyHoldingSomething = true;
        u.ptLight.color.setHex(0x7aff66);
        state.uploadPct = Math.min(100, state.uploadPct + dt * 3.0);

        triggerMonsterObjectiveSabotage(state.beaconPos, state.beaconCell, null, dt);

        if ((state.pingTimer -= dt) <= 0) {
          state.pingTimer = 0.6;
          this.audio?.tone?.(1100 + state.uploadPct * 6, 0.07, 0.05, 'square', state.beaconPos);
        }

        if (
          (state.uploadPct >= 30 && !state.jam30Done) ||
          (state.uploadPct >= 65 && !state.jam65Done) ||
          (state.uploadPct >= 90 && !state.jam90Done)
        ) {
          if (state.uploadPct >= 90) state.jam90Done = true;
          else if (state.uploadPct >= 65) state.jam65Done = true;
          else state.jam30Done = true;

          broadcastInvEvent({ act: 'uplink-state', jammed: true, pct: state.uploadPct, jamTimer: 12 });
          this.glitch?.();
          this.warn('⚠ IT IS SITTING ON THE SIGNAL — FLASH IT OR LAST 12S', 3400);
          this.audio?.pop?.(state.beaconPos);
          if (this.monster?.active) {
            this.monster.known = { x: state.beaconPos.x, z: state.beaconPos.z, cell: state.beaconCell, time: this.monster.age };
            this.monster.change('STALK');
            this.monster.retreat = false;
          }
        }

        if (state.uploadPct >= 100) {
          state.missionComplete = true;
          this.audio?.tone?.(1046, 0.6, 0.12, 'triangle');
          renderObjectivesHUD();
          if (this.mp?.coop) {
            this.warn('MAYDAY RECEIVED', 6000);
            this.say('STAY TOGETHER. THEY SAID TO STAY TOGETHER.', 4500);
          } else {
            this.warn('MAYDAY RECEIVED', 3200);
            setTimeout(() => { if (!this.dead) showTranscript('CHANNEL 16 // COASTGUARD', '“Halcyon, this is the coastguard. We have your position. Halcyon, that position is not at sea. Say again: you are not at sea. What can you see out of the window?”', 9500); }, 1500);
            setTimeout(() => { if (!this.dead) this.newLevel(); }, 11500);
          }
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

    const vf = inspectViewfinder();
    vfFrame.classList.remove('locked', 'interact');
    if (vf.type === 'interact') {
      vfFrame.classList.add('interact');
      const it = vf.inter;
      if (state.propLockoutTimer > 0) {
        vfLabel.textContent = `⚠ KNOCKED BACK (${state.propLockoutTimer.toFixed(1)}S) — CHECK THE CORRIDORS`;
      } else if (it.kind === 'uplink') {
        vfLabel.textContent = state.uploadJammed
          ? `⚠ NO SIGNAL (${Math.ceil(state.jamTimer)}S) — FLASH IT TO CLEAR`
          : spaceHeld
            ? `▸ MAYDAY, MAYDAY, MAYDAY: ${state.uploadPct.toFixed(1)}%`
            : `DISTRESS BEACON [${state.uploadPct.toFixed(1)}%] — HOLD [SPACE]`;
      } else {
        const p = it.prop;
        const pct = Math.min(100, Math.round((p.progress / p.needTime) * 100));
        if (p.type === 'tape') {
          const cause = p.tapeData ? p.tapeData.cause : 'NO NAME TAG';
          vfLabel.textContent = spaceHeld
            ? `▸ TAKING THE TAPE: ${pct}% [${cause}]`
            : `LEFT LUGGAGE [${cause}] — HOLD [SPACE] TO TAKE THE TAPE`;
        } else {
          const name = p.type === 'relay' ? 'BILGE PUMP' : 'EMERGENCY BREAKER';
          vfLabel.textContent = spaceHeld
            ? `▸ ${p.type === 'relay' ? 'PRIMING' : 'CLOSING'} ${name}: ${pct}% [LET GO TO HIDE]`
            : `${name} [${pct}%] — HOLD [SPACE]`;
        }
      }
    } else if (vf.type === 'monster') {
      vfFrame.classList.add('locked');
      vfLabel.textContent = `${vf.tag} · ${vf.dist.toFixed(1)}M`;
    } else if (vf.type === 'residue') {
      vfFrame.classList.add('locked');
      vfLabel.textContent = `STAIN [${vf.dist.toFixed(1)}M] — [C / CLICK]`;
    }

    updateObjectiveCompass();
  };

  g.showPA = text => showTranscript('M/F HALCYON // TANNOY', text, 8000);
  setupSectorCampaign();
}

function bootWhenReady() {
  if (window.game && window.game.world) {
    initInvestigationSystem(window.game);
  } else {
    requestAnimationFrame(bootWhenReady);
  }
}
bootWhenReady();

// Virtual Joystick to Keyboard Event Bridge for Mobile
window.addEventListener('DOMContentLoaded', () => {
  if (!('ontouchstart' in window) && navigator.maxTouchPoints === 0) return;
  const zone = document.getElementById('joystick-zone');
  if (!zone || typeof nipplejs === 'undefined') return;

  const manager = nipplejs.create({
    zone,
    mode: 'static',
    position: { left: '50%', top: '50%' },
    color: 'white',
    size: 110
  });

  let activeKeys = [];
  manager.on('move', (e, data) => {
    const deg = data.angle.degree;
    const newKeys = [];
    if (deg >= 22.5 && deg <= 157.5) newKeys.push('KeyW');
    if (deg >= 202.5 && deg <= 337.5) newKeys.push('KeyS');
    if (deg > 112.5 && deg < 247.5) newKeys.push('KeyA');
    if (deg < 67.5 || deg > 292.5) newKeys.push('KeyD');

    activeKeys.forEach(k => {
      if (!newKeys.includes(k)) window.dispatchEvent(new KeyboardEvent('keyup', { code: k }));
    });
    newKeys.forEach(k => {
      if (!activeKeys.includes(k)) window.dispatchEvent(new KeyboardEvent('keydown', { code: k }));
    });
    activeKeys = newKeys;
  });

  manager.on('end', () => {
    activeKeys.forEach(k => window.dispatchEvent(new KeyboardEvent('keyup', { code: k })));
    activeKeys = [];
  });
});
