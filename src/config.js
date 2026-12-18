'use strict';
// Global constants and small helpers shared by every module.
const TILE = 16;
const VW = 640, VH = 360;        // internal render resolution
const DT = 1 / 60;               // fixed simulation step

const T = { EMPTY: 0, ROCK: 1, METAL: 2, GRATE: 3, VENT: 4, RUBBLE: 5, SAND: 6, CLIFF: 7, WOOD: 8 };

const COL = {
  alien: '#b6ff3a',
  alienRGB: '182,255,58',
  flesh: '#4e3f58', fleshHi: '#75637f', fleshLo: '#2f2538', limb: '#241a2a',
  blood: ['#5e0a0c', '#7a0d0d', '#8f1414', '#4a0608', '#6b0b0e'],
  goo: ['#8fb52a', '#5f7d1a', '#b6d83a', '#4b5f1a'],
  radio: '#d6e68a',
};

const rand = (a, b) => a + Math.random() * (b - a);
const randi = (a, b) => Math.floor(rand(a, b + 1));
const pick = arr => arr[Math.floor(Math.random() * arr.length)];
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, t) => a + (b - a) * t;
const approach = (v, t, s) => (v < t ? Math.min(v + s, t) : Math.max(v - s, t));
const easeOut = t => 1 - (1 - t) * (1 - t);

// Seeded RNG so the procedural level art is identical on every load.
function mulberry(seed) {
  return function () {
    seed |= 0; seed = (seed + 0x6D2B79F5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return c;
}

// ------------------------------------------------------------------
// TUNE: every balance / feel number added from playtests lives here (v0.4+).
// Change these, not the game files.
const TUNE = {
  version: 'v0.9.2',
  // Rendering: cap the backing canvas so huge / high-DPI screens don't tank the frame rate.
  maxRenderScale: 3,        // max display pixels per game pixel (640x360 game -> at most 1920x1080 backing)
  // Screen flashes (1 = the old full-strength look)
  flashScale: 0.45,         // full-screen white flashes
  redScale: 0.5,            // red damage overlay
  caScale: 0.5,             // chromatic split on big hits
  maxParticles: 700,        // oldest particles are dropped past this
  maxLightFlashes: 14,
  // Controls
  doubleTapDodge: false,
  holdForHeavy: 0.2,        // hold J this long (s) and the attack becomes a charged heavy    // double-tapping A/D used to dodge by accident; Shift dodges now
  // Prompts
  introLock: 2,             // seconds the story card can't be skipped
  promptHold: 3.2,          // seconds a prompt stays up before the next one may replace it

  // ---- v0.5: power curve (playtest: "too easy", "the abomination never gets stronger") ----
  formHp: { host: 8, choir: 18, abom: 30 },   // v0.9.1 (Omer: 'too hard'): 7/16/26 -> 8/18/30
  heal: {
    feedHost: 1, feedLater: 2,   // eating a corpse
    exec: 2,                     // doctor crushing a head
    execChoir: 3, execAbom: 3,   // the bigger forms' takedowns
    abomFinisher: 6,             // "NOTHING LEFT" used to refill the whole bar
  },
  lateZoneHp: [],   // v0.9.1 (Omer: 'too hard'): was [20, 22, 23];   // enemies in these zones get +1 HP (Choir zones 10-13 left at base: Omer 15.12, 'too many right after the stone')
  // ---- v0.6: the Juggernaut (Omer: "way too easy") ----
  boss: {
    armor: 34, hp: 26,              // v0.9.1 (Omer: 'a bit less tanky'): was 48 / 36 (breaks at 3 HP)
    sawDmg: 2, gunNear: 2, gunFar: 2, stompDmg: 2, rushDmg: 2,   // v0.9.1: was 3 / 3 / 2 / 2 / 3
    speed: [1.0, 1.25],             // phase 1 / phase 2 (was 0.9 / 1.15)
    rushChance: 0.45,               // when you keep your distance it shoulder-charges across the arena
    addsAtPhase2: 1, addsAtHalf: 1,   // v0.9.1: was 2 / 2. // it calls Team 6 down the ropes when the armor goes, and again at half HP
  },
  abomKillHeal: 1,          // Bloodlust: HP the Abomination gets back per kill
  // ---- v0.5: feeding cap (playtest: "I just ate to full HP every fight") ----
  feedCooldown: 3,          // seconds before you can feed again (SATED on the HUD). v0.8.2 (Daniel, confirmed by Omer): 6 -> 3; the 2-per-area cap still stops eating to full
  maxFeedsPerZone: 2,       // the third corpse in one area only says SATED
  // ---- v0.5: light matters in every form ----
  darkLevel: 0.22,          // light below this counts as IN DARK
  darkDamageMult: 1.5,      // claw damage in the dark
  lightSightMult: 2,        // in light, enemies notice you from this many times farther away
  darkTakeHpShare: 0.5,     // in the dark, E takes an alerted enemy at or below this share of its HP
  // ---- v0.5: traits kept through evolution ----
  shadowDelay: 1.0,         // Shadow: in the dark, enemies need this many extra seconds to notice you
  clingClimb: 0.7,          // Cling: wall climb speed (px per frame) in the human forms
  lashCooldown: 4,          // Abomination keeps the Lash: tap Q (hold Q = charge)
  // ---- v0.9 Level 1 = the active tutorial (Omer 17.12): key caps instead of green text, mutation challenges, secrets ----
  tut: {
    holdPop: 0.45,          // seconds a "hold" key has to be held before its cap pops
    bannerTime: 2.6,        // seconds the NEW POWER pause lasts after each mutation
    slowmo: 0.3,            // game speed during the first strike's slow motion
    slowmoTime: 0.6,        // real seconds of that slow motion
    lightsOff: 14,          // secret: the Security Wing light switch keeps the lights off this long
    steamCd: 8,             // secret: seconds before the steam valve can blow again
    alarmBonusHp: 3,
    dmgTaken: 0.75,         // v0.9.1 (Omer: 'too hard'): the body takes this share of every hit in Level 1        // secret: beat the 4 guards the archive alarm calls, get this much max HP for the rest of the run
  },
  // ---- v0.7 Part 2, Level 2 "Crash Site": torn apart, a spore again, no arms ----
  crash: {
    sporeHp: 6,             // the body is gone, but the spore is tougher than in Cell 09 (3)
    crewSpeed: 1.2,         // walking speed while hiding inside a crew member
    spotTime: 0.45,         // seconds in a searchlight before the tower calls it in
    spotCooldown: 6,        // seconds before the tower can call it in again
    darkness: 0.66,         // night overlay
  },
  // ---- v0.8 Part 2, Level 3 "Mining Town": the right arm is back (tap J), the left arm is in the mine ----
  mine: {
    sporeHp: 8,             // spore 6 + 2 for the arm
    dmg: 1,                 // one arm = light hits only
    reach: 34,              // px in front of the spore
    strikeCd: 0.3,          // seconds between strikes
    guardHp: 4,             // rifle and baton guards in the town (3 strikes, then E finishes)
    fireCd: 0.8,            // seconds between a rifleman's shots at the spore (Level 1 spore: 0.42)
    hitMult: 0.8,           // x their normal hit chance (small, dark target)
    takeHeal: 1,            // HP back from a silent takedown (E from behind / from the ceiling)
    feedHeal: 2,            // HP back from feeding on a body (6 s cooldown, 2 per area, like Level 1)
    noise: 200,
    track: 170,
    smell: 72,              // px: a dog smells the spore this close, in the dark and inside a host
    sniffTime: 1.6,         // seconds a dog needs to smell you through a host before it barks
    dogRun: 1.9,            // a dog's run speed (guards 1.25)
    dogHp: 2,             // px: alerted guards keep seeing the spore this close, even in the dark             // px: a fight wakes up the guards this close
    town: 0.62, mine: 0.74, // night overlay in town / inside the mine
  },
};
