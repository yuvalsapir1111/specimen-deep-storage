'use strict';
// Zones 3-7: the Xeno-Archive (-> Choir), the Containment Wing, the Surgical Theatre (-> Abomination),
// Hangar 2 (spec-ops squad, then the Juggernaut), and the Launch Bay.
// Everything here hangs off the global G from main.js; ACT_API gets merged into G.
const C = c => c * TILE;          // column -> pixel x
const CC = c => c * TILE + 8;     // column -> pixel x, tile center

const ACT = {
  fan: { x: CC(375), y: 238, spin: 0, blood: 0, sndT: 0 },
  stone: { x: CC(287), y: 226, fx: 0, fy: 0, taken: false, hold: false },
  heart: { x: CC(446), y: 238, fx: 0, fy: 0, taken: false, out: false, glass: false },
  ship: { x: C(621), y: 206, lift: 0, open: 0, clamps: [1, 1, 1, 1] },
  alarms: [],
  bangs: [],
  cans: [],
};

// Red fuel canisters left around the wings: hit one (or lash it, or let a flamer/shotgun touch it) and it blows.
// Each is placed next to a group of enemies, so every fight has a "do it the smart way" option.
const CAN_SPOTS = [[320, 10], [364, 12], [404, 13], [414, 13], [498, 20], [551, 23], [579, 21], [593, 21]];

function actsResetWorld() {
  Object.assign(ACT.stone, { fx: ACT.stone.x, fy: ACT.stone.y, taken: false, hold: false });
  Object.assign(ACT.heart, { fx: ACT.heart.x, fy: ACT.heart.y, taken: false, out: false, glass: false });
  Object.assign(ACT.ship, { lift: 0, open: 0, clamps: [1, 1, 1, 1] });
  ACT.fan.blood = 0;
  ACT.bangs.length = 0;
  ACT.alarms = [
    { x: CC(347), zone: 11, spawnX: C(349), press: 0, used: false },
    { x: CC(383), zone: 12, spawnX: C(384), press: 0, used: false },
    { x: CC(418), zone: 13, spawnX: C(419), press: 0, used: false },
  ];
  ACT.cans = CAN_SPOTS.map(([c, zone]) => newCan(CC(c), zone));
}
function newCan(x, zone) { return { x, hx: x, y: 288, w: 10, zone, alive: true, fuse: 0, vx: 0, vy: 0, flying: false }; }
actsResetWorld();

// Enemies for zones 10+. Zone numbers are encounters: 10/11 containment entry, 12 fan hall, 13 gauntlet,
// 15 surgeons, 20 hangar squad, 22 the last line, (21 is the Juggernaut, kept apart in G.boss).
function spawnActEnemies() {
  // v0.5 power curve: the later the zone, the tougher the crew (+1 HP)
  return spawnActEnemiesBase().map(e => {
    if (TUNE.lateZoneHp.includes(e.zone)) { e.hp0 += 1; e.hp += 1; }
    return e;
  });
}
function spawnActEnemiesBase() {
  return [
    // 10: a riot shield, and a rifle behind it - teaches the lash
    new Enemy('riot', C(316), { state: 'idle', face: -1, zone: 10 }),
    new Enemy('guard', C(325), { state: 'idle', face: -1, zone: 10 }),
    // 11: a technician at his terminal, a baton guard on patrol
    new Enemy('tech', C(340), { state: 'idle', face: 1, zone: 11, noTurn: true }),
    new Enemy('guard', C(343), { weapon: 'baton', a: C(334), b: C(348), face: -1, zone: 11 }),
    // 12: the fan hall
    new Enemy('riot', C(361), { state: 'idle', face: -1, zone: 12 }),
    new Enemy('guard', C(366), { state: 'idle', face: -1, zone: 12 }),
    new Enemy('flamer', C(370), { a: C(364), b: C(372), face: -1, zone: 12 }),
    new Enemy('tech', C(380), { state: 'idle', face: 1, zone: 12, noTurn: true }),
    // 13: the gauntlet to the surgical theatre
    new Enemy('flamer', C(396), { state: 'idle', face: -1, zone: 13 }),
    new Enemy('riot', C(401), { state: 'idle', face: -1, zone: 13 }),
    new Enemy('guard', C(406), { state: 'idle', face: -1, zone: 13 }),
    // (v0.6: one riot shield removed here: Omer, 'too many right after the stone')
    new Enemy('guard', C(413), { state: 'idle', face: -1, zone: 13 }),
    new Enemy('tech', C(416), { state: 'idle', face: 1, zone: 13, noTurn: true }),
    // 15: the surgeons, who are already begging
    new Enemy('tech', C(429), { state: 'flee', face: -1, zone: 15 }),
    new Enemy('tech', C(452), { state: 'flee', face: 1, zone: 15 }),
    // 20: Team 6 rappels in from the crane rail
    new Enemy('spec', C(492), { state: 'wait', face: -1, zone: 20 }),
    new Enemy('spec', C(500), { state: 'wait', face: -1, zone: 20 }),
    new Enemy('spec', C(507), { state: 'wait', face: -1, zone: 20, cmdr: true, name: 'Kane' }),
    new Enemy('spec', C(515), { state: 'wait', face: -1, zone: 20 }),
    // v0.6 balance (Omer: "total chaos, but survivable"): one more on the first rope
    new Enemy('spec', C(503), { state: 'wait', face: -1, zone: 20 }),
    // 23: second rope team, deeper in, with a flamer and a shield on the floor in front of them
    new Enemy('riot', C(548), { state: 'idle', face: -1, zone: 23 }),
    new Enemy('flamer', C(552), { state: 'idle', face: -1, zone: 23 }),
    new Enemy('spec', C(556), { state: 'wait', face: -1, zone: 23 }),
    new Enemy('spec', C(562), { state: 'wait', face: -1, zone: 23 }),
    new Enemy('spec', C(568), { state: 'wait', face: -1, zone: 23 }),
    new Enemy('riot', C(544), { state: 'idle', face: -1, zone: 23 }),
    new Enemy('flamer', C(565), { state: 'idle', face: -1, zone: 23 }),
    new Enemy('spec', C(559), { state: 'wait', face: -1, zone: 23 }),
    // 22: the last line, through the launch door
    new Enemy('riot', C(603), { state: 'wait', face: -1, zone: 22 }),
    new Enemy('flamer', C(605), { state: 'wait', face: -1, zone: 22 }),
    new Enemy('riot', C(607), { state: 'wait', face: -1, zone: 22 }),
    new Enemy('spec', C(601), { state: 'wait', face: -1, zone: 22 }),
    // the third rope: drops into the hangar while the last line pours through the door
    Object.assign(new Enemy('spec', C(580), { state: 'wait', face: -1, zone: 22 }), { rope3: 0.8 }),
    Object.assign(new Enemy('spec', C(586), { state: 'wait', face: -1, zone: 22 }), { rope3: 1.6 }),
    Object.assign(new Enemy('spec', C(574), { state: 'wait', face: 1, zone: 22 }), { rope3: 2.4 }),
    new Enemy('spec', C(609), { state: 'wait', face: -1, zone: 22 }),
  ];
}

function zoneDone(z) {
  const es = G.enemies.filter(e => e.zone === z);
  return es.length > 0 && es.every(e => !e.alive || e.state === 'flee');
}

function actCheckpoint(id, xThresh, cpX, zone) {
  const p = G.player, f = G.flags;
  if (f['cp_' + id] || p.cx < xThresh) return;
  f['cp_' + id] = true;
  G.checkpoint = { x: cpX, hp: Math.max(p.hp, Math.ceil(p.maxHp * 0.6)), face: 1, zone, form: p.form };
}

// ------------------------------------------------------------------
// Abilities called from the Host (G.whipTarget etc.)
const ACT_API = {
  whipTarget(p) {
    let best = null, bd = 1e9;
    const consider = e => {
      const f = (e.x - p.cx) * p.face;
      if (f > 6 && f < WHIP_RANGE + (e.w || 0) / 2 && Math.abs(e.y - p.footY) < 30 && Level.los(p.cx, p.y + 10, e.x, e.y - 30) && f < bd) { bd = f; best = e; }
    };
    const lampTarget = () => {
      let lb = null, ld = 1e9;
      for (const l of Level.lamps) {
        if (!BREAKABLE[l.kind] || l.dead) continue;
        const f = (l.x - p.cx) * p.face;
        const dd = Math.abs(l.x - p.cx), score = dd + (f < -8 ? 60 : 0);   // prefer what's in front, but turn for one behind
        if (dd < WHIP_RANGE + 80 && p.y - l.y < 170 && score < ld) { ld = score; lb = l; }
      }
      return lb && { lamp: lb, x: lb.x, chestY: lb.y, alive: true };
    };
    if (Input.held('up')) return lampTarget();          // aim up: go for the light
    for (const e of G.enemies) if (e.active) consider(e);
    for (const c of ACT.cans) if (c.alive && !c.flying) consider({ ...c, can: c, chestY: c.y - 10, y: c.y });
    if (G.boss && G.boss.alive && !G.boss.dead && G.boss.state !== 'enter') consider(G.boss);
    return best || lampTarget();
  },

  whipHit(w) {
    const p = G.player, t = w.target;
    if (t && t.lamp) { breakLamp(t.lamp); G.flags.lampBroken = G.flags.whipped = true; return; }
    if (t && t.can) {                                     // yank the canister and fling it the way you're facing
      const c = t.can;
      c.flying = true; c.vx = p.face * 4.2; c.vy = -3.6; c.y -= 4; c.fuse = 0;
      Sfx.play('whip'); Sfx.play('clang'); G.flags.canUsed = true;
      return;
    }
    if (!t || !t.alive || (t.active === false)) { FX.burst(w.tx, w.ty, { n: 4, col: ['#3a3d38', '#6a6e66'], spd: 1.5, stain: false }); return; }
    const dir = Math.sign(p.cx - t.x) || 1;
    FX.stop(0.07); FX.shake(0.3); Sfx.play('hitLight');
    FX.burst(t.x, (t.chestY ?? t.y - 30), { n: 14, col: COL.blood, spd: 3, ang: dir > 0 ? -0.3 : Math.PI + 0.3, spread: 0.8 });
    G.flags.whipped = true;
    if (t === G.boss) { t.takeHit(2, -dir, 2, { light: false }); return; }
    if (t.weapon === 'shield' || t.weapon === 'rifle' || t.weapon === 'smg' || t.weapon === 'flamer') {
      if (t.weapon === 'shield') G.flags.ripped = true;
      t.disarm(true, dir);
    }
    if (t.kind === 'tech' && t.pressing) G.flags.techStopped = true;
    const killed = t.takeHit(1, dir, 0, { unblockable: true }, G);
    if (!killed) {
      t.vx = dir * clamp((Math.abs(p.cx - t.x) - 26) * 0.17, 2, 14);
      t.stagger = 0.7; t.broken = 1.7;
    }
    G.alertAround(t);
  },

  scream() {
    const p = G.player;
    Sfx.play('choirScream');
    FX.ring(p.cx, p.cy, 170, '190,90,255', 0.6, 6); FX.ring(p.cx, p.cy, 120, '182,255,58', 0.45, 3);
    FX.ca = 1.6; FX.shake(0.6); FX.stop(0.06); FX.white = 0.08;
    G.flags.screamed = true;
    for (const e of G.enemies) {
      if (!e.active || Math.hypot(e.x - p.cx, e.y - 30 - p.cy) > 170) continue;
      e.stagger = 1.5; e.broken = 1.9; e.fear += 0.4; e.flameT = 0; e.flameWind = 0; e.aim = 0; e.swingT = 0; e.burstN = 0; e.pressing = false;
      e.vx = (Math.sign(e.x - p.cx) || 1) * 2.5;
      if (e.state !== 'flee') e.state = 'alert';
      e.say(pick(['MY EARS-', 'AAAAAH-', 'make it STOP-', 'the VOICES-']), 1.2);
    }
    const b = G.boss;
    if (b && b.alive && !b.broken && Math.abs(b.x - p.cx) < 170) { b.stagger = 0.9; b.act = null; b.fired = false; }
  },

  dashCheck() {
    const p = G.player;
    for (const c of ACT.cans) if (c.alive && !c.flying && (c.x - p.cx) * p.face > -6 && (c.x - p.cx) * p.face < p.w / 2 + 10) { c.flying = true; c.vx = p.face * 5; c.vy = -3; c.y -= 4; Sfx.play('clang'); G.flags.canUsed = true; }
    for (const e of G.enemies) {
      if (!e.active || p.dashHit.has(e)) continue;
      const f = (e.x - p.cx) * p.face;
      if (f > -10 && f < p.w / 2 + 16 && Math.abs(e.y - p.footY) < 24) {
        p.dashHit.add(e);
        e.takeHit(3, p.face, 9, { unblockable: true, decap: Math.random() < 0.35 }, G);
        // v0.7 perf/feel: only the first body hit freezes the frame. Every hit used to add its own 0.07 s
        // hit-stop (plus one more for each body thrown into a wall), so a charge through a crowd stuttered
        // like a frame-rate drop (Omer 16.12).
        if (p.dashHit.size === 1) FX.stop(0.07);
        FX.shake(0.45); Sfx.play('hitHeavy');
        G.flags.dashed = true;
        G.alertAround(e);
      }
    }
    const b = G.boss;
    if (b && b.alive && !b.broken && !b.dead && b.state !== 'enter' && !p.dashHit.has(b) && Math.abs(b.x - p.cx) < b.w / 2 + p.w / 2 + 4) {
      p.dashHit.add(b);
      b.takeHit(4, p.face, 8, { heavy: b.phase === 2 || b.face === p.face });
      p.state = 'move'; p.vx = -p.face * 3;
      FX.stop(0.12); FX.shake(0.8); Sfx.play('slam');
      G.flags.dashed = true;
    }
  },

  slam(power) {
    const p = G.player, r = 60 + 70 * power;
    Sfx.play('slam'); FX.shake(0.9); FX.stop(0.14);
    FX.ring(p.cx, p.footY - 4, r, '182,255,58', 0.5, 5);
    for (const s of [-1, 1]) FX.burst(p.cx + s * 10, p.footY - 3, { n: 16, col: ['#3a3d38', '#6a6e66', '#8a8e86'], spd: 4, stain: false, ang: s > 0 ? -0.3 : Math.PI + 0.3, spread: 0.4 });
    FX.burst(p.cx + p.face * 14, p.footY - 2, { n: 20, col: COL.blood, spd: 3, spread: 1.2 });
    G.flags.slammed = true;
    // the quake shakes the lights out of the ceiling and knocks canisters over, lit
    for (const l of Level.lamps) if (BREAKABLE[l.kind] && !l.dead && Math.abs(l.x - p.cx) < r * 1.3) breakLamp(l);
    for (const c of ACT.cans) if (c.alive && Math.abs(c.x - p.cx) < r) igniteCan(c, 0.5);
    for (const e of G.enemies) {
      if (!e.active || Math.abs(e.x - p.cx) > r || Math.abs(e.y - p.footY) > 30) continue;
      const dir = Math.sign(e.x - p.cx) || 1;
      e.takeHit(1 + Math.round(2 * power), dir, 4 + 3 * power, { unblockable: true, heavy: true }, G);
      if (e.alive) { e.stagger = Math.max(e.stagger, 1.0); e.broken = 1.5; }
      G.alertAround(e);
    }
    const b = G.boss;
    if (b && b.alive && !b.broken && b.state !== 'enter' && Math.abs(b.x - p.cx) < r) b.takeHit(Math.round(2 + 3 * power), Math.sign(b.x - p.cx) || 1, 5 + 3 * power, { heavy: power > 0.8 });
  },

  explode(x, y, r, src) {
    const p = G.player;
    Sfx.play('explode'); FX.shake(0.85); FX.stop(0.1); FX.ca = 1;
    FX.fire(x, y, { n: 70, spd: 4.5, spread: Math.PI, life: 1.6 });
    FX.burst(x, y, { n: 20, col: ['#2a2a2a', '#5a5a50', '#b8952a'], spd: 4, size: [1, 3], kind: 'gib', bounce: 1, stain: false });
    FX.flash(x, y, 220, 1, '255,160,60', 0.35);
    FX.ring(x, y, r, '255,180,80', 0.4, 5);
    const d = Level.dctx; d.save(); d.globalAlpha = 0.5; d.fillStyle = '#0c0a08';
    d.beginPath(); d.ellipse(x, y + 10, r * 0.55, r * 0.4, 0, 0, Math.PI * 2); d.fill(); d.restore();
    for (const e of G.enemies) {
      if (e === src || !e.active || Math.hypot(e.x - x, e.y - 30 - y) > r) continue;
      e.takeHit(4, Math.sign(e.x - x) || 1, 7, { unblockable: true, decap: Math.random() < 0.3 }, G);
    }
    if (Math.hypot(p.cx - x, p.cy - y) < r * 0.8) p.hurt(x, 2, 'fire');
    G.flags.boom = true;
    // the blast sets off other canisters, blows out lights, and is the best thing you can do to the Juggernaut
    for (const c of ACT.cans) if (c.alive && Math.abs(c.x - x) < r) igniteCan(c, 0.15);
    for (const l of Level.lamps) if (BREAKABLE[l.kind] && !l.dead && Math.hypot(l.x - x, l.y - y) < r * 1.4) breakLamp(l);
    const b = G.boss;
    if (b && b.alive && !b.dead && !b.broken && b.state !== 'enter' && Math.abs(b.x - x) < r + 12) b.blast(x);
  },

  alarmFor(e) {
    let best = null, bd = 1e9;
    for (const a of ACT.alarms) {
      if (a.used || a.zone !== e.zone) continue;
      const d = Math.abs(a.x - e.x);
      if (d < bd && d < 520) { bd = d; best = a; }
    }
    return best;
  },

  triggerAlarm(pn) {
    pn.used = true;
    Sfx.play('alarm'); Sfx.play('doorOpen'); FX.alarmT = 5;
    UI.radio(pick(['[CTRL] Panic button, containment. Sending a team.', '[CTRL] Alarm in Containment. Reinforcements moving.']), 0.3);
    const p = G.player;
    for (const w of ['rifle', 'baton']) {
      const e = new Enemy('guard', pn.spawnX + (w === 'baton' ? -10 : 6), { weapon: w, state: 'alert', face: -1, zone: pn.zone, temp: true });
      e.sus = 1; e.last = { x: p.cx, y: p.cy };
      G.enemies.push(e);
    }
  },

  throwBang(e, p) {
    ACT.bangs.push({ x: e.x + e.face * 12, y: e.y - 34, vx: clamp((p.cx - e.x) / 42, -5, 5), vy: -3.2, fuse: 1.0, bounced: false });
    Sfx.play('tink');
  },

  onBossPhase() {
    UI.radio('[JUGGERNAUT] Armor is gone- it is IN THE SUIT WITH ME-', 0.2);
    G.flags.bossPhase2 = true;
    G.bossAdds(TUNE.boss.addsAtPhase2);
  },
  // v0.6: Team 6 ropes down into the boss fight (temporary: gone again if you die)
  bossAdds(n) {
    const b = G.boss; if (!b) return;
    for (let i = 0; i < n; i++) {
      const x = clamp(b.x + (i % 2 ? 1 : -1) * (70 + i * 24), C(576), C(598));
      G.enemies.push(new Enemy('spec', x, { state: 'rappel', face: x < G.player.cx ? 1 : -1, zone: 21, temp: true }));
    }
    Sfx.play('zip');
  },
  onBossBroken() { G.flags.bossBroken = true; },
};

// ------------------------------------------------------------------
// Per-frame scripting for zones 3-7 (only while in a body).
function updateActs(dt) {
  const p = G.player, f = G.flags, D = Level.DOOR;
  if (!f.cleared) return;

  // --- archive ---
  if (!f.archEnter && p.cx > C(D.ARCHIVE) + 8) {
    f.archEnter = true;
    G.checkpoint = { x: C(262), hp: Math.max(p.hp, 7), face: 1, zone: 4, form: p.form };
    UI.radio('[CTRL] It\'s in the archive. ...Why is everything in there humming?', 0.6);
    Sfx.play('hum');
  }
  if (f.archEnter && !ACT.stone.taken && Math.random() < 0.02) Sfx.play('hum');

  // --- containment ---
  actCheckpoint('c1', C(299), C(299), 10);
  if (!f.contEnter && p.cx > C(D.ARCH_OUT) + 8) {
    f.contEnter = true;
    UI.radio('[CTRL] Containment Wing, it is coming to you. Shields up front.', 0.3);
    UI.radio('[TEAM 3] ...It has more mouths now. Control, it has MORE MOUTHS.', 3.5);
  }
  if (!f.clrA && zoneDone(10) && zoneDone(11)) { f.clrA = true; Level.setDoor(D.CONT_A, true); }
  actCheckpoint('c2', C(353), C(353), 12);
  if (!f.fanRadio && p.cx > C(354)) { f.fanRadio = true; UI.radio('[TEAM 3] Keep it off the exhaust grille. Keep it OFF the-', 1); }
  if (!f.clrB && zoneDone(12)) { f.clrB = true; Level.setDoor(D.CONT_B, true); }
  actCheckpoint('c3', C(388), C(388), 13);
  if (!f.clrC && zoneDone(13)) {
    f.clrC = true; Level.setDoor(D.SURGERY, true);
    UI.radio('[CTRL] Not the theatre. Do NOT let it into the theatre.', 0.5);
  }

  // --- surgery ---
  if (!f.surgEnter && p.cx > C(D.SURGERY) + 10) {
    f.surgEnter = true;
    G.checkpoint = { x: C(423), hp: Math.max(p.hp, 10), face: 1, zone: 15, form: p.form };
    UI.radio('[DR. VOSS - LOG 14] The heart kept beating after excision. Forty days now.', 0.8);
    UI.radio('[DR. VOSS - LOG 14] It isn\'t beating faster. It\'s beating TOWARDS something.', 5);
  }

  // --- hangar ---
  actCheckpoint('h1', C(460), C(460), 20);
  if (!f.wave1 && p.cx > C(478)) {
    f.wave1 = true;
    for (const e of G.enemies) if (e.zone === 20 && e.alive) { e.state = 'rappel'; e.ropeT = -rand(0, 0.6); e.y = e.ropeY0; e.face = -1; }
    Sfx.play('zip');
    UI.radio('[KANE] Team 6 on the rope. Weapons free. Do NOT let it reach the bay.', 0.2);
  }
  if (f.wave1 && !f.wave1b && p.cx > C(534)) {
    f.wave1b = true;
    for (const e of G.enemies) if (e.zone === 23 && e.alive && e.kind === 'spec') { e.state = 'rappel'; e.ropeT = -rand(0, 0.5); e.y = e.ropeY0; e.face = -1; }
    Sfx.play('zip');
    UI.radio('[TEAM 6] Second rope, GO. Pin it against the shields.', 0.2);
  }
  if (f.wave1 && !f.wave2 && zoneDone(20) && zoneDone(23)) {
    f.wave2 = true; f.wave2T = 0;
    Level.setDoor(D.LAUNCH, true);
    UI.radio('[CTRL] Last line, Hangar 2. Everybody. EVERYBODY.', 0.3);
  }
  if (f.wave2 && !f.wave2Go) {
    f.wave2T += dt;
    if (Level.doorAt(D.LAUNCH).open > 0.8) {
      f.wave2Go = true;
      for (const e of G.enemies) if (e.zone === 22 && e.alive && !e.rope3) { e.state = 'alert'; e.sus = 1; e.last = { x: p.cx, y: p.cy }; }
      f.rope3T = 0;
    }
  }
  if (f.wave2Go && !f.bossCall) {                 // third rope team, staggered
    f.rope3T = (f.rope3T || 0) + dt;
    for (const e of G.enemies) if (e.rope3 && e.alive && e.state === 'wait' && f.rope3T > e.rope3) {
      e.state = 'rappel'; e.ropeT = 0; e.y = e.ropeY0; Sfx.play('zip');
      if (!f.rope3Said) { f.rope3Said = true; UI.radio('[TEAM 6] Third rope! Drop drop DROP-', 0); }
    }
  }
  if (f.wave2Go && !f.wave2Shut && G.enemies.filter(e => e.zone === 22 && e.alive).every(e => e.x < C(599))) { f.wave2Shut = true; Level.setDoor(D.LAUNCH, false); }
  if (f.wave2Go && !f.bossCall && zoneDone(22)) {
    f.bossCall = true; f.bossT = 0;
    G.checkpoint = { x: Math.min(p.cx, C(575)), hp: Math.max(p.hp, 16), face: 1, zone: 21, form: p.form };
    UI.radio('[CTRL] ...Deploy the Juggernaut.', 0.5);
    UI.radio('[JUGGERNAUT] Copy. Coming through.', 2.5);
  }
  if (f.bossCall && !G.boss) {
    f.bossT += dt;
    if (f.bossT > 3) {
      G.boss = new Juggernaut(C(588)); G.boss.x = C(606); G.boss.state = 'enter';
      Level.setDoor(D.LAUNCH, true); FX.alarmT = 6; Sfx.play('alarm');
    }
  }
  const b = G.boss;
  if (b) {
    b.update(dt, p);
    if (b.state !== 'enter' && !f.bossShut) { f.bossShut = true; Level.setDoor(D.LAUNCH, false); }
  }
  if (b && b.dead && !f.launchOpen) {
    f.launchOpen = true; Level.setDoor(D.LAUNCH, true);
    G.checkpoint = { x: C(596), hp: p.maxHp, face: 1, zone: 30, form: p.form };
    UI.radio('[CTRL] Juggernaut is down. ...All stations. It is going for the ship.', 1);
    UI.radio('[CTRL] Collapse the bay. I don\'t care. COLLAPSE THE BAY.', 4);
  }

  // the launch bay is out of reach until the Juggernaut is dead (its door opens for the enemies coming in)
  if (!f.launchOpen && p.x + p.w > C(D.LAUNCH) - 2) { p.x = C(D.LAUNCH) - 2 - p.w; if (p.vx > 0) p.vx = 0; }

  // --- hazards & props ---
  updateFan(dt);
  updateCans(dt);
  updateFlames();
  updateBangs(dt);
}

function updateFan(dt) {
  const fan = ACT.fan, p = G.player;
  fan.spin += dt * (18 + fan.blood * 6);
  fan.blood = Math.max(0, fan.blood - dt * 0.05);
  fan.sndT -= dt;
  if (fan.sndT <= 0 && Math.abs(p.cx - fan.x) < 320) { fan.sndT = 0.4; Sfx.play('fan'); }
  // suction: dust drawn into the intake
  if (Math.random() < 0.4 && Math.abs(p.cx - fan.x) < 400) {
    const a = rand(0, Math.PI * 2), r = rand(60, 90);
    FX.parts.push({ x: fan.x + Math.cos(a) * r, y: fan.y + Math.sin(a) * r * 0.7, vx: -Math.cos(a) * 1.5, vy: -Math.sin(a) * 1.2, g: 0, life: 0.6, col: 'rgba(160,170,165,0.5)', size: 1, stain: false, wall: 0, kind: 'dust', bounce: 0 });
  }
  for (const e of G.enemies) {
    if (e.state === 'shred') {
      e.shredT += dt;
      e.x = lerp(e.x, fan.x, 0.2); e.y = lerp(e.y, fan.y + 22, 0.2);
      if (e.shredT > 0.5) { e.state = 'dead'; }
      continue;
    }
    if (!e.active || Math.abs(e.x - fan.x) > 30) continue;
    if (Math.abs(e.vx) > 1.5 || e.stagger > 0 || e.broken > 0) shred(e);
  }
}

function shred(e) {
  const fan = ACT.fan;
  const tank = e.weapon === 'flamer';
  e.state = 'shred'; e.shredT = 0; e.alive = false; e.gone = true; e.devoured = true; e.fresh = false;
  e.deadDir = Math.sign(e.vx) || 1; e.speech = null; e.vx = 0;
  G.flags.fanKill = true;
  G.onKill(e, { exec: true });
  Sfx.play('shred'); Sfx.play('scream'); FX.stop(0.16); FX.shake(0.85); FX.ca = 0.8;
  fan.blood = 1;
  FX.fountain({ x: fan.x, y: fan.y - 30 }, 1.4, -Math.PI / 2 - 0.7, 1);
  FX.fountain({ x: fan.x, y: fan.y - 30 }, 1.4, -Math.PI / 2 + 0.7, 1);
  FX.burst(fan.x, fan.y, { n: 70, col: COL.blood, spd: 6, spread: Math.PI, wall: 0.06 });
  FX.burst(fan.x, fan.y, { n: 12, col: ['#e6dcc4', '#5e0a0c', '#33363a', '#2d333a'], spd: 5, size: [2, 3], kind: 'gib', bounce: 1 });
  for (let i = 0; i < 5; i++) FX.splat(fan.x + rand(-60, 60), fan.y + rand(-50, 20), Math.random() < 0.5 ? 1 : -1, 1);
  if (tank) G.explode(fan.x, fan.y, 70, e);
}

// ------------------------------------------------------------------
// Props that give every fight more than one answer: lights, canisters, alarm panels.
const BREAKABLE = { ceil: 1, hang: 1, flood: 1, wall: 1 };

function breakLamp(l) {
  if (l.dead) return;
  l.dead = true; l.on = 0;
  Sfx.play('glass'); FX.shake(0.15);
  FX.burst(l.x, l.y + 4, { n: 18, col: ['rgba(220,240,255,0.9)', '#ffffff', '#fff6c0'], spd: 3, stain: false, bounce: 1, life: 0.9 });
  FX.flash(l.x, l.y, 90, 1, '255,250,220', 0.08);
  // the dark makes them nervous: they turn to look at where the light went out
  for (const e of G.enemies) {
    if (!e.active || e.state === 'alert' || e.state === 'flee' || Math.abs(e.x - l.x) > 220) continue;
    e.sus = Math.max(e.sus, AI.SUSPECT + 0.15); e.state = 'suspicious'; e.last = { x: l.x, y: l.y }; // flashlights go up to the dead fixture
    if (!e.speech) e.say(pick(['Lights just went-', 'Who\'s there?', 'Flashlights ON.', 'That\'s not a fuse...']), 1.6);
  }
}

function igniteCan(c, fuse = 0.55) {
  if (!c.alive || c.fuse > 0) return;
  c.fuse = fuse; Sfx.play('ignite');
}

function updateCans(dt) {
  for (const c of ACT.cans) {
    if (!c.alive) continue;
    if (c.flying) {
      c.vy = Math.min(c.vy + 0.25, 7); c.x += c.vx; c.y += c.vy;
      const hitE = G.enemies.some(e => e.active && Math.abs(e.x - c.x) < 12 && Math.abs(e.y - 20 - c.y) < 28);
      const hitB = G.boss && G.boss.alive && !G.boss.dead && Math.abs(G.boss.x - c.x) < 18;
      if (hitE || hitB || Level.solidPx(c.x + Math.sign(c.vx) * 5, c.y - 6) || c.y >= 288) { c.y = Math.min(c.y, 288); detonate(c); continue; }
    }
    if (c.fuse > 0) {
      c.fuse -= dt;
      if (Math.random() < 0.7) FX.fire(c.x, c.y - 18, { n: 1, ang: -Math.PI / 2, spread: 0.5, spd: 2.2, life: 0.6 });
      if (c.fuse <= 0) detonate(c);
    }
  }
}

function detonate(c) {
  if (!c.alive) return;
  c.alive = false; c.flying = false;
  G.flags.boom = true;
  G.explode(c.x, c.y - 12, 78, null);
}

// Called from hostCombat with the live strike: hits canisters and alarm panels in reach.
function strikeProps(p) {
  for (const c of ACT.cans) {
    if (!c.alive || c.flying || !p.strikeHits(c)) continue;
    p.atk.hitList.add(c);
    if (p.atk.name === 'heavy' || p.form === 'abom') {            // a big hit sends it flying, lit
      c.flying = true; c.vx = p.face * 3.4; c.vy = -2.8; c.y -= 4;
    } else igniteCan(c);
    Sfx.play('clang'); FX.stop(0.04); G.flags.canUsed = true;
  }
  for (const a of ACT.alarms) {
    const box = { x: a.x, y: 288, w: 12 };
    if (a.used || !p.strikeHits(box)) continue;
    p.atk.hitList.add(box);
    a.used = true; a.wrecked = true; G.flags.wrecked = true;
    Sfx.play('clang'); Sfx.play('crack'); FX.shake(0.25); FX.stop(0.05);
    FX.burst(a.x, 232, { n: 22, col: ['#fff6c0', '#ffd060', '#ffffff'], spd: 3.5, stain: false, life: 0.4 });
  }
}

function drawCans(c, cx, cy) {
  const t = G.time;
  for (const k of ACT.cans) {
    if (!k.alive) continue;
    const x = Math.round(k.x - cx), y = Math.round(k.y - cy);
    if (x < -20 || x > VW + 20) continue;
    c.save(); c.translate(x, y);
    if (k.flying) c.rotate(t * 14 * Math.sign(k.vx));
    const lit = k.fuse > 0 && Math.sin(t * 40) > 0;
    c.fillStyle = lit ? '#ff6a3a' : '#8a1a14'; c.fillRect(-5, -20, 10, 20);
    c.fillStyle = '#b8301e'; c.fillRect(-5, -20, 3, 20);
    c.fillStyle = '#2a1a16'; c.fillRect(-5, -14, 10, 1); c.fillRect(-5, -6, 10, 1);
    c.fillStyle = '#d8c060'; c.fillRect(-3, -12, 6, 4);                 // hazard label
    c.fillStyle = '#3a3d38'; c.fillRect(-2, -23, 4, 3);                 // valve
    c.restore();
  }
}

function updateFlames() {
  for (const e of G.enemies) {
    if (!e.alive || e.weapon !== 'flamer') continue;
    const nx = e.x + e.face * 21, ny = e.y - 26;
    if (e.flameT > 0) {
      FX.fire(nx, ny, { n: 4, ang: e.face > 0 ? 0 : Math.PI, spread: 0.16, spd: 5, life: 1.1 });
      for (const c of ACT.cans) if (c.alive && (c.x - e.x) * e.face > 0 && (c.x - e.x) * e.face < 95) igniteCan(c, 0.3);
      FX.flash(nx + e.face * 40, ny, 110, 0.75, '255,140,40', 0.05);
      // scorch the floor and walls the jet licks
      if (Math.random() < 0.3) { const d = Level.dctx; d.fillStyle = 'rgba(12,8,6,0.25)'; d.fillRect(Math.round(nx + e.face * rand(20, 90)), Math.round(ny + rand(-14, 14)), 3, 3); }
    } else if (e.flameWind > 0) {
      if (Math.random() < 0.5) FX.fire(nx, ny, { n: 1, ang: e.face > 0 ? 0 : Math.PI, spread: 0.3, spd: 1 });
    }
  }
}

function updateBangs(dt) {
  const p = G.player;
  for (const b of ACT.bangs) {
    b.vy = Math.min(b.vy + 0.2, 6);
    if (Level.solidPx(b.x + b.vx, b.y)) b.vx *= -0.5;
    b.x += b.vx;
    if (Level.solidPx(b.x, b.y + b.vy + 2)) { b.vy *= -0.3; b.vx *= 0.6; if (!b.bounced) { b.bounced = true; Sfx.play('tink'); } }
    else b.y += b.vy;
    b.fuse -= dt;
    if (b.fuse <= 0) {
      Sfx.play('bang');
      FX.flash(b.x, b.y, 260, 1, '255,255,255', 0.2);
      FX.ring(b.x, b.y, 100, '255,255,255', 0.3, 4);
      FX.burst(b.x, b.y, { n: 10, col: ['#ffffff', '#e0e0e0'], spd: 3, stain: false, life: 0.3 });
      if (Math.hypot(p.cx - b.x, p.cy - b.y) < 105 && p.dodgeT <= 0) { FX.blind = 1.7; FX.shake(0.4); Sfx.play('screech'); G.flags.banged = true; }
    }
  }
  ACT.bangs = ACT.bangs.filter(b => b.fuse > 0);
}

// L near a story object. Returns true if it used the press.
function actsInteract() {
  const p = G.player, f = G.flags;
  if (p.state !== 'move') return false;
  if (f.archEnter && !ACT.stone.taken && p.form === 'host' && Math.abs(p.cx - ACT.stone.x) < 40) { startMutation('choir'); return true; }
  if (f.surgEnter && !ACT.heart.taken && p.form === 'choir' && Math.abs(p.cx - ACT.heart.x) < 44) { startMutation('abom'); return true; }
  if (G.boss && G.boss.broken && !G.boss.dead && Math.abs(G.boss.x - p.cx) < 56) { startBossExec(); return true; }
  if (f.launchOpen && p.cx > C(606) && p.cx < C(612) && G.state === 'play') { startLaunch(); return true; }
  return false;
}

// ------------------------------------------------------------------
// Mutation sequences: in-engine, the body tears and regrows.
function startMutation(kind) {
  const p = G.player;
  G.state = 'mutate';
  G.mut = { t: 0, kind, marks: {} };
  p.state = 'locked'; p.atk = null; p.smear = null; p.vx = 0; p.inv = 99;
  p.face = Math.sign((kind === 'choir' ? ACT.stone.x : ACT.heart.x) - p.cx) || 1;
  UI.clear();
  Sfx.play(kind === 'choir' ? 'hum' : 'heartBig');
  // v0.9: a burst of light when you use it
  const o = kind === 'choir' ? ACT.stone : ACT.heart, col = kind === 'choir' ? '210,140,255' : '182,255,58';
  FX.flash(o.x, o.y, 160, 1, col, 0.5); FX.ring(o.x, o.y, 110, col, 0.6, 4); Sfx.play('tink');
}

function updateMutation(dt) {
  const m = G.mut, p = G.player, t = (m.t += dt);
  p.t += dt;
  const once = (k, fn) => { if (!m.marks[k]) { m.marks[k] = true; fn(); } };
  FX.zoomTarget = 0.7;
  if (m.kind === 'choir') mutateChoir(m, p, t, once);
  else mutateAbom(m, p, t, once);
}

function mutateChoir(m, p, t, once) {
  const s = ACT.stone, stoneLamp = Level.lamps.find(l => l.kind === 'stone');
  const chest = { x: p.cx + p.face * 3, y: p.y + 14 };
  let pose = { host: 1, gore: 1, ribs: 0.2, armAng: -1.4, headTilt: 0.9 };
  if (t < 1.2) {                                     // it calls; the stone comes to the hand
    const k = easeOut(t / 1.2);
    s.fx = lerp(s.x, chest.x + p.face * 10, k); s.fy = lerp(s.y, chest.y, k) - Math.sin(k * Math.PI) * 14;
    stoneLamp.mult = 1 + k;
    once('h1', () => Sfx.play('hum')); if (t > 0.6) once('h2', () => Sfx.play('hum'));
    pose.armAng = lerp(0, -1.5, k);
  } else if (t < 3.2) {                              // pushed into the chest
    once('in', () => {
      s.taken = true; Sfx.play('crunch'); Sfx.play('wet'); Sfx.play('scream');
      FX.white = 0.3; FX.stop(0.15); FX.shake(0.6);
      FX.burst(chest.x, chest.y, { n: 40, col: COL.blood, spd: 4, spread: Math.PI, wall: 0.04 });
    });
    const beat = Math.floor((t - 1.2) / Math.max(0.16, 0.5 - (t - 1.2) * 0.17));
    once('b' + beat, () => { Sfx.play('heartbeat'); FX.shake(0.15); FX.burst(chest.x, chest.y, { n: 6, col: COL.blood, spd: 2.5, ang: -Math.PI / 2 + p.face, spread: 0.8 }); });
    pose = { host: 1, gore: 1, ribs: 1.1, armAng: rand(-1, 0.5), headTilt: rand(0.4, 1.4), jx: rand(-1.5, 1.5), kneel: t > 2 ? 1 : 0 };
    FX.ca = Math.max(FX.ca, 0.8);
    stoneLamp.mult = 2 + Math.sin(t * 20);
  } else if (t < 5.0) {                              // swelling, the coat splitting, mouths opening
    const beat = Math.floor((t - 3.2) / 0.2);
    once('s' + beat, () => {
      Sfx.play(beat % 2 ? 'crack' : 'whisper'); FX.shake(0.2);
      FX.burst(p.cx + rand(-6, 6), p.y + rand(6, 30), { n: 5, col: ['#b9bcb2', '#d6d8cf', '#5e0a0c'], spd: 2.5, size: [1, 2], stain: false });
    });
    pose = { host: 1, gore: 1, ribs: 0.8, bloat: t > 3.6, armAng: rand(-0.4, 0.4), headTilt: 1.2 + rand(-0.3, 0.3), jx: rand(-2, 2), kneel: 1,
      extra: t > 4 ? (c, P, ty) => drawChoirMouths(c, P, ty, p) : null };
    FX.ca = Math.max(FX.ca, 1);
  } else {
    once('burst', () => {                            // the tendrils tear out of the back
      p.setForm('choir'); p.y = 288 - p.h; p.x = p.cx - p.w / 2; p.drawOverride = null;
      Sfx.play('choirScream'); Sfx.play('roar'); Sfx.play('gush');
      FX.shake(1); FX.stop(0.25); FX.white = 0.45; FX.ca = 1.8;
      FX.burst(p.cx - p.face * 6, p.y + 12, { n: 80, col: COL.blood, spd: 6, ang: -Math.PI / 2 - p.face * 0.6, spread: 1, wall: 0.06 });
      FX.burst(p.cx - p.face * 6, p.y + 12, { n: 10, col: ['#e6dcc4', '#5e0a0c', '#75637f'], spd: 4, size: [2, 3], kind: 'gib', bounce: 1 });
      // every case in the archive shatters with it
      for (const gx of [4226, 4322, 4418, 4706]) FX.burst(gx, 230, { n: 26, col: ['rgba(190,240,255,0.8)', 'rgba(255,255,255,0.7)'], spd: 3.5, stain: false, bounce: 1, life: 1.2 });
      shatterCases();
      Sfx.play('glass');
      for (const l of Level.lamps) if (l.kind === 'case') l.mult = 0.3;
    });
    if (t > 5.3) once('banner', () => Tut1.showBanner('choir'));   // v0.9: a short pause that names the new power
    if (t > 5.5 + TUNE.tut.bannerTime) {
      G.state = 'play'; G.mut = null; FX.zoomTarget = 0;
      p.state = 'move'; p.inv = 0.5; p.hp = p.maxHp;
      stoneLamp.mult = 0.25;
      // v0.9: the exit stays locked until the Choir lashes the lock off (tutorial.js, challenge 1)
      G.checkpoint = { x: C(290), hp: p.maxHp, face: 1, zone: 10, form: 'choir' };
      G.flags.cp_c1 = false;
      UI.clear();
    }
    return;
  }
  p.drawOverride = (ctx, cx, cy, em) => { if (!em) drawHuman(ctx, p, p.cx - cx, p.footY - cy, pose); };
}

function mutateAbom(m, p, t, once) {
  const h = ACT.heart;
  const chest = { x: p.cx + p.face * 4, y: p.y + 16 };
  let grow = 0, mix = 0, choirPose = { host: 1, gore: 1, ribs: 0.4, bloat: true, armAng: -1.2, headTilt: 1, extra: (c, P, ty) => drawChoirMouths(c, P, ty, p) };
  if (t < 1.0) {                                     // the tendrils smash the tank
    p.grip = [{ x: h.x - 8, y: 226 + Math.sin(t * 30) * 2 }, { x: h.x + 6, y: 246 }];
    if (t > 0.55) once('glass', () => {
      h.glass = true; Sfx.play('glass'); Sfx.play('gush'); FX.shake(0.5);
      FX.burst(h.x, 236, { n: 40, col: ['rgba(190,240,255,0.8)', 'rgba(255,255,255,0.6)'], spd: 4, stain: false, bounce: 1 });
      FX.burst(h.x, 236, { n: 60, col: COL.goo, spd: 4, spread: 1.3, wall: 0.02 });
      const tl = Level.lamps.find(l => l.kind === 'heart'); if (tl) tl.mult = 1.6;
      breakTank();
    });
  } else if (t < 2.2) {                              // pulled in, eaten
    p.grip = null;
    const k = easeOut((t - 1.0) / 1.0);
    h.out = true; h.fx = lerp(h.x, chest.x, k); h.fy = lerp(236, chest.y, k);
    p.ribs = 1.2;
    if (t > 2.0) once('eat', () => { h.taken = true; Sfx.play('swallow'); Sfx.play('heartBig'); FX.stop(0.2); FX.white = 0.3; FX.shake(0.6); });
    choirPose.ribs = 1.2;
  } else if (t < 5.0) {                              // the skin comes off; something much bigger stands up out of it
    const k = (t - 2.2) / 2.8;
    const beat = Math.floor((t - 2.2) / 0.42);
    once('hb' + beat, () => {
      Sfx.play('heartBig'); Sfx.play(beat % 2 ? 'crack' : 'bone'); FX.shake(0.3 + k * 0.3);
      FX.burst(p.cx + rand(-8, 8), p.y + rand(0, 30), { n: 20, col: COL.blood.concat(['#75637f', '#4e3f58']), spd: 3.5, wall: 0.04 });
      if (beat % 2) FX.burst(p.cx, p.y + 10, { n: 4, col: ['#b9bcb2', '#c9a184'], spd: 3, size: [2, 3], kind: 'gib', bounce: 1 });
    });
    grow = 0.3 + 0.7 * (Math.floor(k * 6) / 6);    // stop-motion growth
    mix = clamp(k * 1.6, 0, 1);
    FX.ca = Math.max(FX.ca, 1.2);
  } else {
    once('stand', () => {
      p.setForm('abom'); p.y = 288 - p.h; p.x = p.cx - p.w / 2; p.drawOverride = null;
      Sfx.play('roar'); Sfx.play('slam'); FX.shake(1); FX.stop(0.3); FX.white = 0.4; FX.ca = 2;
      FX.ring(p.cx, p.footY, 140, '182,255,58', 0.6, 6);
      // the theatre lights burst
      for (const l of Level.lamps) if (l.x > C(422) && l.x < C(457) && (l.kind === 'hang' || l.kind === 'monitor')) l.dead = true;
      FX.burst(CC(436), 160, { n: 30, col: ['rgba(255,255,255,0.9)', '#fff6c0'], spd: 3, stain: false, bounce: 1 });
      Sfx.play('glass');
    });
    if (t > 5.3) once('banner', () => Tut1.showBanner('abom'));
    if (t > 5.5 + TUNE.tut.bannerTime) {
      G.state = 'play'; G.mut = null; FX.zoomTarget = 0;
      p.state = 'move'; p.inv = 0.5; p.hp = p.maxHp;
      // v0.9: the hangar shutter is jammed: the Abomination has to charge through it (tutorial.js, challenge 2)
      G.checkpoint = { x: C(440), hp: p.maxHp, face: 1, zone: 20, form: 'abom' };
      UI.radio('[CTRL] Theatre is dark. Theatre, respond- what is that NOISE-', 0.6);
      UI.clear();
    }
    return;
  }
  p.drawOverride = (ctx, cx, cy, em) => {
    if (em) return;
    if (mix < 1) { ctx.globalAlpha = 1 - mix; p.drawTendrils(ctx, cx, cy); drawHuman(ctx, p, p.cx - cx + rand(-1, 1), p.footY - cy, choirPose); }
    if (mix > 0) { ctx.globalAlpha = mix; drawAbom(ctx, p, p.cx - cx + rand(-1.5, 1.5), p.footY - cy, { grow, maw: 0.8, armAng: rand(-0.5, 0.3) }); }
    ctx.globalAlpha = 1;
  };
}

// The archive's glass cases (static paint) burst when the Choir is born: holes, jagged edges, glass on the floor.
function shatterCases() {
  const d = Level.dctx;
  d.save();
  for (const x of [4210, 4306, 4402, 4690]) {
    d.fillStyle = 'rgba(6,5,8,0.55)'; d.fillRect(x + 2, 203, 28, 57);              // the glow inside is gone
    d.fillStyle = 'rgba(200,230,255,0.5)';
    for (const [ox, oy, w, h] of [[0, 201, 6, 14], [26, 201, 6, 9], [0, 246, 4, 16], [27, 240, 5, 22], [12, 201, 4, 5]]) {
      d.beginPath(); d.moveTo(x + ox, oy); d.lineTo(x + ox + w, oy); d.lineTo(x + ox + (ox < 16 ? 1 : w - 1), oy + h); d.closePath(); d.fill();
    }
    d.fillStyle = 'rgba(200,230,255,0.35)';
    for (let k = 0; k < 14; k++) d.fillRect(x - 12 + Math.random() * 56, 268 + Math.random() * 2, 1 + (Math.random() < 0.3), 1);
  }
  d.restore();
  Level.emissive.getContext('2d').clearRect(4200, 200, 540, 64);
  // put the specimens' little emissive eyes back (cleared with the case glow) - they're still in there
  const e = Level.emissive.getContext('2d');
  for (const [x, rgb, k] of [[4210, '120,220,255', 0], [4306, '190,90,255', 1], [4402, '90,255,180', 2], [4690, '255,120,200', 3]]) { e.fillStyle = `rgba(${rgb},0.9)`; e.fillRect(x + 14, 241 - (k % 2) * 4, 3, 2); }
}

// The tank is painted into the static level; when it is smashed, paint the wreck over it for good.
function breakTank() {
  const hx = ACT.heart.x, d = Level.dctx;
  Level.emissive.getContext('2d').clearRect(hx - 16, 206, 32, 62);
  d.save();
  d.fillStyle = '#0c100e'; d.fillRect(hx - 16, 206, 32, 62);
  d.fillStyle = 'rgba(140,255,90,0.10)'; d.fillRect(hx - 16, 256, 32, 12);   // what's left of the fluid
  d.fillStyle = 'rgba(190,240,255,0.45)';
  for (const [x, y, w, h] of [[-16, 206, 5, 16], [-16, 222, 3, 10], [11, 206, 5, 10], [13, 216, 3, 18], [-16, 250, 4, 18], [12, 246, 4, 22], [-6, 206, 4, 4], [4, 206, 3, 6]]) {
    d.beginPath(); d.moveTo(hx + x, y); d.lineTo(hx + x + w, y); d.lineTo(hx + x + (x < 0 ? 1 : w - 1), y + h); d.closePath(); d.fill();
  }
  d.fillStyle = 'rgba(140,255,90,0.25)';                                    // fluid across the floor
  d.fillRect(hx - 50, 286, 100, 2); d.fillRect(hx - 30, 285, 60, 1);
  d.restore();
}

// ------------------------------------------------------------------
// Executions per form. x = G.exec { t, e, marks }.
function execChoir(x, dt) {
  const e = x.e, p = G.player, t = x.t;
  const once = (k, fn) => { if (!x.marks[k]) { x.marks[k] = true; fn(); } };
  FX.zoomTarget = 0.5;
  const hold = p.cx + p.face * 26;
  if (t < 0.3) {                         // two tendrils take it by the shoulders and the legs
    e.x = lerp(e.x, hold, 0.3); e.face = -p.face;
    p.grip = [{ x: e.x, y: e.y - 40 }, { x: e.x, y: e.y - 8 }];
    e.pose = { flail: 1, jx: rand(-1, 1), jy: -6 * (t / 0.3), gore: 0.3 };
  } else if (t < 0.75) {                 // lifted and stretched
    const k = (t - 0.3) / 0.45;
    p.grip = [{ x: e.x + rand(-1, 1), y: e.y - 44 - k * 10 }, { x: e.x, y: e.y - 4 + k * 4 }];
    e.pose = { flail: 1, jx: rand(-1.5, 1.5), jy: -6, gore: 0.6 };
    once('scream', () => { Sfx.play('scream'); Sfx.play('crack'); });
  } else if (t < 1.25) {
    once('rip', () => {
      FX.stop(0.24); FX.shake(0.9); FX.white = 0.3; FX.ca = 1;
      Sfx.play('rip'); Sfx.play('gush'); Sfx.play('bone');
      FX.burst(e.x, e.y - 22, { n: 80, col: COL.blood, spd: 5.5, spread: Math.PI, wall: 0.05 });
      FX.burst(e.x, e.y - 22, { n: 8, col: ['#e6dcc4', '#5e0a0c', '#4a0608'], spd: 3, size: [2, 3], kind: 'gib', bounce: 1 });
      FX.chunk(e.x, e.y - 34, -p.face * rand(1, 2), -6, 'torso', { face: e.kind === 'spec' ? 2 : 1 });
      FX.splat(e.x, e.y - 30, -p.face, 1.3);
      e.halved = true;
      p.hp = Math.min(p.maxHp, p.hp + TUNE.heal.execChoir);
      G.flags.exec_choir = true; G.flags.execCount = (G.flags.execCount || 0) + 1;
      G.onKill(e, { exec: true });
    });
    p.grip = null;
    e.pose = { halved: true, jy: -2 };
  } else {
    e.pose = {};
    e.alive = false; e.state = 'dead'; e.deadT = 0; e.deadDir = p.face; e.fresh = true; e.vx = p.face; e.speech = null;
    FX.fountain({ get x() { return e.x + Math.sin(e.deadRot) * 14; }, get y() { return e.y - Math.cos(e.deadRot) * 14; } }, 1.2, -Math.PI / 2, 0.6);
    p.state = 'move'; p.inv = 0.4; p.armAng = 0; p.grip = null;
    G.exec = null; G.state = 'play'; FX.zoomTarget = 0;
  }
}

function execAbom(x, dt) {
  const e = x.e, p = G.player, t = x.t;
  const once = (k, fn) => { if (!x.marks[k]) { x.marks[k] = true; fn(); } };
  FX.zoomTarget = 0.45;
  const mx = p.cx + p.face * 12, my = p.y + 30;
  if (t < 0.35) {                        // grabbed and hoisted to the chest
    const k = t / 0.35;
    e.x = lerp(e.x, mx + p.face * 10, 0.3); e.face = -p.face;
    e.pose = { flail: 1, jy: -k * 18, jx: rand(-1, 1), gore: 0.3 };
    p.armAng = lerp(p.armAng, -2.2, 0.3); p.maw = 1;
    once('lift', () => { Sfx.play('grunt'); e.say(pick(BEG), 1); });
  } else if (t < 0.95) {                 // fed head-first into the mouth in the chest
    const k = (t - 0.35) / 0.6;
    e.x = lerp(e.x, mx, 0.2);
    e.pose = { flail: 1, rot: -p.face * Math.PI / 2 * Math.min(1, k * 1.4), jy: -18 + k * 4, jx: rand(-1, 1), gore: k };
    p.maw = 1;
    const beat = Math.floor(k * 5);
    once('c' + beat, () => { Sfx.play(beat % 2 ? 'crunch' : 'bone'); FX.shake(0.25); FX.burst(mx, my, { n: 12, col: COL.blood, spd: 3, spread: 1.2, wall: 0.03 }); });
  } else {
    once('gone', () => {
      Sfx.play('swallow'); FX.stop(0.15); FX.shake(0.5);
      e.alive = false; e.state = 'dead'; e.gone = true; e.devoured = true; e.fresh = false; e.speech = null;
      p.hp = Math.min(p.maxHp, p.hp + TUNE.heal.execAbom);
      G.flags.exec_abom = true; G.flags.execCount = (G.flags.execCount || 0) + 1;
      G.onKill(e, { exec: true });
      FX.burst(mx, my, { n: 30, col: COL.blood, spd: 3, ang: -Math.PI / 2, spread: 1 });
    });
    p.maw = Math.max(0.15, p.maw - dt * 2);
    if (t > 1.25) { p.state = 'move'; p.inv = 0.4; p.armAng = 0; G.exec = null; G.state = 'play'; FX.zoomTarget = 0; }
  }
}

// The Juggernaut, finished: torn out of the suit and swallowed.
function startBossExec() {
  const p = G.player, b = G.boss;
  G.state = 'exec'; G.exec = { t: 0, e: b, marks: {}, boss: true };
  p.state = 'locked'; p.atk = null; p.smear = null; p.inv = 3; p.face = Math.sign(b.x - p.cx) || 1;
  b.held = true; UI.clear();
  Sfx.play('roar'); FX.shake(0.4);
}
function execBoss(x, dt) {
  const b = x.e, p = G.player, t = x.t;
  const once = (k, fn) => { if (!x.marks[k]) { x.marks[k] = true; fn(); } };
  FX.zoomTarget = 0.55;
  if (t < 0.6) {                         // the claws go into the open cockpit
    p.armAng = lerp(p.armAng, -1.8, 0.2);
    once('in', () => { Sfx.play('rip'); Sfx.play('clang'); FX.burst(b.x, b.y - 46, { n: 30, col: ['#fff6c0', '#ffd060', '#ffffff'], spd: 4, stain: false, life: 0.4 }); });
  } else if (t < 1.4) {                  // pulled out, still strapped in, screaming
    once('out', () => { Sfx.play('scream'); FX.shake(0.6); FX.burst(b.x, b.y - 46, { n: 50, col: COL.blood, spd: 4, wall: 0.05 }); b.dead = true; });
    const k = (t - 0.6) / 0.8;
    x.pilot = { x: lerp(b.x, p.cx + p.face * 22, k), y: lerp(b.y - 20, p.y + 44, k), rot: -p.face * k * 1.4 };
    p.maw = 1;
  } else if (t < 2.1) {
    const k = (t - 1.4) / 0.7;
    x.pilot = { x: p.cx + p.face * (22 - k * 10), y: p.y + 44 - k * 6, rot: -p.face * (1.4 + k * 0.4), a: 1 - k };
    const beat = Math.floor(k * 4);
    once('c' + beat, () => { Sfx.play(beat % 2 ? 'crunch' : 'bone'); FX.shake(0.35); FX.burst(p.cx + p.face * 12, p.y + 30, { n: 16, col: COL.blood, spd: 3, wall: 0.04 }); });
  } else {
    once('end', () => {
      Sfx.play('swallow'); Sfx.play('roar'); FX.stop(0.3); FX.white = 0.3; FX.shake(1);
      p.hp = Math.min(p.maxHp, p.hp + TUNE.heal.abomFinisher); G.flags.execCount = (G.flags.execCount || 0) + 1; G.flags.kills = (G.flags.kills || 0) + 1;
      UI.say('NOTHING LEFT.', '');
    });
    x.pilot = null;
    if (t > 2.8) { p.state = 'move'; p.inv = 0.5; p.armAng = 0; G.exec = null; G.state = 'play'; FX.zoomTarget = 0; p.maw = 0.15; }
  }
}

// ------------------------------------------------------------------
// The launch: the ship opens, it climbs in, the cradle tears, the bay comes down, it goes up through the rock.
function startLaunch() {
  const p = G.player;
  G.state = 'launch'; G.launch = { t: 0, marks: {} };
  p.state = 'locked'; p.inv = 99; p.face = 1;
  UI.clear();
  Sfx.play('heartBig');
}
function updateLaunch(dt) {
  const L = G.launch, p = G.player, s = ACT.ship, t = (L.t += dt);
  p.t += dt;
  const once = (k, fn) => { if (!m(k)) fn(); };
  function m(k) { if (L.marks[k]) return true; L.marks[k] = true; return false; }
  const door = s.x - 96;
  if (t < 1.4) {                         // walks to the hull
    if (p.cx < door - 4) { p.vx = 1.4; p.moving = true; p.walk += 0.15; p.x += 1.4; } else p.moving = false;
    once('a', () => UI.radio('[CTRL] It\'s touching it. It\'s- the ship is answering-', 0.2));
  } else if (t < 2.6) {                  // the hull opens like a mouth
    p.moving = false;
    s.open = Math.min(1, (t - 1.4) / 0.8);
    once('open', () => { Sfx.play('wet'); Sfx.play('roar'); FX.shake(0.4); });
  } else if (t < 3.4) {                  // goes in
    const k = (t - 2.6) / 0.8;
    p.x += 0.8; p.moving = true; p.walk += 0.1;
    p.drawOverride = (ctx, cx, cy, em) => { if (em) return; ctx.globalAlpha = 1 - k; drawAbom(ctx, p, p.cx - cx, p.footY - cy, { maw: 0.5 }); ctx.globalAlpha = 1; };
    if (k > 0.95) p.visible = false;
  } else if (t < 4.8) {                  // the cradle clamps tear loose
    s.open = Math.max(0, s.open - dt * 2);
    const i = Math.floor((t - 3.4) / 0.33);
    if (i < 4) once('cl' + i, () => {
      s.clamps[i] = 0; Sfx.play('rip'); Sfx.play('clang'); FX.shake(0.5);
      const cx = s.x + (i < 2 ? -110 : 110), cy = s.y + (i % 2 ? 20 : -30);
      FX.burst(cx, cy, { n: 30, col: ['#fff6c0', '#ffd060', '#ffffff'], spd: 4, stain: false, life: 0.5 });
      FX.flash(cx, cy, 90, 1, '255,220,150', 0.15);
    });
    once('alarm', () => { Sfx.play('alarm'); FX.alarmT = 8; UI.radio('[CTRL] Cradle failure. CRADLE FAILURE-', 0.1); });
  } else if (t < 9.5) {                  // up through the rock
    once('lift', () => { Sfx.play('launch'); Sfx.play('quake'); UI.radio('[CTRL] ...it\'s gone. Oh god. It\'s going home.', 2.5); });
    const k = t - 4.8;
    s.lift = k * k * 18;
    FX.trauma = Math.max(FX.trauma, 0.55);
    if (Math.random() < 0.6) FX.burst(s.x + rand(-260, 260), 18, { n: 2, col: ['#2a2b28', '#3a3b37', '#1b1c1a'], spd: 2, size: [2, 6], kind: 'gib', bounce: 1, stain: false, ang: Math.PI / 2, spread: 0.4 });
    FX.flash(s.x, s.y - s.lift + 50, 200, 0.9, '182,255,58', 0.05);
    if (Math.random() < 0.5) FX.fire(s.x + rand(-40, 40), s.y - s.lift + 40, { n: 3, ang: Math.PI / 2, spread: 0.5, spd: 4, life: 1.5 });
    if (t > 8.4) FX.white = Math.max(FX.white, (t - 8.4) * 1.2);
  } else {
    G.flags.escaped = true;
    FX.white = 0;
    startCrashCut();        // v0.7 Part 2: the ship doesn't make it

  }
}

// ------------------------------------------------------------------
// Instinct prompts once the body has changed (and in the archive).
function actsTutorial() {
  const p = G.player, f = G.flags;
  if (p.state === 'feed') { UI.say('FEED.', ''); return; }
  const near = G.enemies.filter(e => e.active && Math.abs(e.x - p.cx) < 240);
  const fighting = near.some(e => e.state === 'alert');
  const b = G.boss;
  if (b && b.broken && !b.dead) { UI.say('TAKE IT.', 'E'); return; }
  const victim = near.find(e => inReach(e, p.form === 'abom' ? 46 : 34) && executable(e) && e.state !== 'patrol' && e.state !== 'idle');
  if (victim && !f['exec_' + p.form]) { UI.say('TAKE IT.', 'E'); return; }
  if (f.archEnter && !ACT.stone.taken) { UI.say(Math.abs(p.cx - ACT.stone.x) < 60 ? 'TAKE IT.' : 'IT IS SINGING.', Math.abs(p.cx - ACT.stone.x) < 60 ? 'E' : ''); return; }

  // --- the options: point them out once each, when they'd actually help ---
  if (b && !b.broken && !b.dead && b.state !== 'enter') {
    const can = ACT.cans.filter(c => c.alive && c.zone === 21).sort((u, v) => Math.abs(u.x - b.x) - Math.abs(v.x - b.x))[0];
    if (can && !f.bossBlast) { const close = Math.abs(can.x - b.x) < 100; UI.mark(can.x, can.y - 12, 'use', close ? 'NOW' : 'BOOM'); UI.say(close ? 'NOW. THE TANK.' : 'LURE IT TO THE TANK.', close ? 'J' : ''); return; }
  }
  const unaware = near.filter(e => ['idle', 'patrol', 'suspicious'].includes(e.state));
  const can = ACT.cans.find(c => c.alive && !c.flying && Math.abs(c.x - p.cx) < 170 && near.some(e => Math.abs(e.x - c.x) < 70));
  if (can && !f.canUsed) { UI.mark(can.x, can.y - 12, 'use', 'BOOM'); UI.say('THE TANK.', p.form === 'choir' ? 'Q or J' : 'J'); return; }
  const panel = ACT.alarms.find(a => !a.used && Math.abs(a.x - p.cx) < 150 && G.enemies.some(e => e.alive && e.kind === 'tech' && e.zone === a.zone));
  if (panel && !f.wrecked) { UI.mark(panel.x, 232, 'use', 'ALARM'); UI.say('SMASH THE ALARM.', 'J'); return; }
  const unawareFar = G.enemies.find(e => e.active && ['idle', 'patrol', 'suspicious'].includes(e.state) && Math.abs(e.x - p.cx) < 420);
  if (p.form === 'choir' && unawareFar && !f.lampBroken) {
    const toward = Math.sign(unawareFar.x - p.cx) || p.face;
    const lamp = Level.lamps.find(l => BREAKABLE[l.kind] && !l.dead && (l.x - p.cx) * toward > -8 && Math.abs(l.x - p.cx) < WHIP_RANGE + 80 && Math.abs(l.x - unawareFar.x) < 260);
    if (lamp) { UI.mark(lamp.x, lamp.y + 4, 'use', 'LIGHT'); UI.say('KILL THE LIGHT.', 'W + Q'); return; }
  }
  const stalk = unaware.find(e => Math.abs(e.x - p.cx) < 120);
  if (stalk && p.form !== 'host' && !f.silentKill) { UI.mark(stalk.x, stalk.eyeY, 'prey', 'E'); UI.say('THEY CAN\'T SEE YOU.', 'creep up, E'); return; }

  if (p.form === 'choir') {
    if (f.surgEnter && !ACT.heart.taken) { UI.say(Math.abs(p.cx - ACT.heart.x) < 70 ? 'EAT IT.' : 'IT IS BEATING.', Math.abs(p.cx - ACT.heart.x) < 70 ? 'E' : ''); return; }
    const tech = near.find(e => e.kind === 'tech' && e.state === 'alert');
    if (tech && !f.techStopped) { UI.say('STOP HIM.', 'Q'); return; }
    if (near.some(e => e.weapon === 'shield' && e.state === 'alert') && !f.ripped) { UI.say('LASH.', 'Q'); return; }
    if (near.filter(e => e.state === 'alert' && Math.abs(e.x - p.cx) < 150).length >= 3 && !f.screamed && p.screamCd <= 0) { UI.say('SCREAM.', 'hold Q'); return; }
    const fan = ACT.fan;
    if (!f.fanKill && Math.abs(p.cx - fan.x) < 140 && near.some(e => Math.sign(e.x - p.cx) === Math.sign(fan.x - p.cx) && Math.abs(e.x - p.cx) < Math.abs(fan.x - p.cx) + 10)) { UI.say('THE FAN.', 'hold J'); return; }
  }
  if (near.some(e => e.flameWind > 0 || e.flameT > 0) && !f.dodged) { UI.say('FIRE.', 'SHIFT'); return; }
  if (p.form === 'abom') {
    if (b && !b.broken && !b.dead && b.state !== 'enter') { UI.say(f.bossPhase2 ? 'FINISH IT.' : 'BEHIND IT.', ''); return; }
    if (fighting && !f.dashed) { UI.say('CHARGE.', 'hold Q'); return; }
    if (near.filter(e => e.state === 'alert').length >= 2 && !f.slammed) { UI.say('SLAM.', 'hold J'); return; }
    if (f.launchOpen && !G.launch) {   // playtest: the last button wasn't clear. Always point at it and name the key.
      return;   // Omer 15.12: no marker or text here; the console's red button itself glows (drawLaunchButton)
    }
  }
  if (near.some(e => e.state === 'alert' && (e.weapon === 'rifle' || e.weapon === 'smg') && e.aim > 0.25) && !f.dodged) { UI.say('DODGE.', 'SHIFT'); return; }
  if (p.form === 'choir' && !f.whipped && f.contEnter) { UI.say('LASH.', 'Q'); return; }
  const corpse = G.enemies.find(e => !e.alive && e.fresh && !e.devoured && Math.abs(e.x + e.deadDir * 18 - p.cx) < 60);
  if (corpse && p.hp < p.maxHp * 0.6 && !fighting) { UI.say('FEED.', 'hold E'); return; }
  UI.clear();
}

// ------------------------------------------------------------------
// Respawn inside zones 4+: revive what isn't finished, keep what is.
function respawnActs(cp) {
  const f = G.flags;
  const cleared = { 10: f.clrA, 11: f.clrA, 12: f.clrB, 13: f.clrC, 20: f.wave2, 23: f.wave2, 22: f.bossCall };
  G.enemies = G.enemies.filter(e => !(e.temp && e.zone >= cp.zone));
  for (const e of G.enemies) {
    if (e.zone < cp.zone || e.zone >= 30 || cleared[e.zone]) continue;
    if (e.zone === 15) continue;
    e.reset();
  }
  for (const a of ACT.alarms) if (a.zone >= cp.zone && !cleared[a.zone]) { a.used = false; a.press = 0; a.wrecked = false; }
  ACT.cans = ACT.cans.map(c => c.zone >= cp.zone && !cleared[c.zone] && !(c.zone === 21 && G.boss && G.boss.dead) ? newCan(c.hx, c.zone) : c);
  ACT.bangs.length = 0;
  if (cp.zone <= 23 && !f.wave2) { if (cp.zone <= 20) f.wave1 = false; f.wave1b = false; }
  if (cp.zone <= 22 && f.wave2 && !f.bossCall) { f.wave2 = f.wave2Go = f.wave2Shut = false; Level.setDoor(Level.DOOR.LAUNCH, false); }
  if (G.boss && !G.boss.dead) { G.boss.reset(); }
}

// ------------------------------------------------------------------
// Drawing: props in the world (behind characters), and their glow.
function drawActs(c, cx, cy) {
  const t = G.time;
  // alarm panels
  for (const a of ACT.alarms) {
    const x = Math.round(a.x - cx), y = 224 - cy;
    if (x < -30 || x > VW + 30) continue;
    c.fillStyle = '#2a2e2c'; c.fillRect(x - 6, y, 12, 16); c.fillStyle = '#4a504e'; c.fillRect(x - 6, y, 12, 1);
    c.fillStyle = a.wrecked ? '#151515' : a.used ? (Math.sin(t * 12) > 0 ? '#ff3020' : '#5a1010') : '#7a1a14'; c.fillRect(x - 3, y + 4, 6, 6);
    if (a.wrecked) { c.fillStyle = '#0a0a0a'; c.fillRect(x - 5, y + 2, 10, 3); if (Math.random() < 0.05) FX.burst(a.x, 230, { n: 2, col: ['#fff6c0', '#ffd060'], spd: 1.5, stain: false, life: 0.3 }); }
    if (a.press > 0 && !a.used) { c.fillStyle = 'rgba(0,0,0,0.7)'; c.fillRect(x - 10, y - 8, 20, 4); c.fillStyle = '#ff5030'; c.fillRect(x - 9, y - 7, Math.round(18 * Math.min(1, a.press / 1.7)), 2); }
  }
  // the exhaust fan
  { const f = ACT.fan, x = f.x - cx, y = f.y - cy;
    if (x > -80 && x < VW + 80) {
      c.save(); c.translate(x, y);
      c.fillStyle = '#0a0b0b'; c.beginPath(); c.arc(0, 0, 44, 0, Math.PI * 2); c.fill();
      for (let k = 0; k < 5; k++) {
        c.save(); c.rotate(f.spin + k * Math.PI * 2 / 5);
        c.fillStyle = f.blood > 0.05 ? `rgb(${Math.round(70 + 50 * f.blood)},${Math.round(70 - 50 * f.blood)},${Math.round(70 - 50 * f.blood)})` : '#4a504e';
        c.beginPath(); c.moveTo(4, -3); c.quadraticCurveTo(30, -14, 42, -4); c.lineTo(40, 4); c.quadraticCurveTo(24, 2, 4, 3); c.fill();
        c.restore();
      }
      c.fillStyle = '#2a2e2c'; c.beginPath(); c.arc(0, 0, 7, 0, Math.PI * 2); c.fill();
      // safety grille
      c.strokeStyle = 'rgba(120,130,125,0.5)'; c.lineWidth = 1;
      for (let k = -40; k <= 40; k += 8) { const h = Math.sqrt(44 * 44 - k * k); c.beginPath(); c.moveTo(k, -h); c.lineTo(k, h); c.stroke(); }
      c.restore();
    }
  }
  // the Choir stone (on its pedestal, or in flight)
  { const s = ACT.stone;
    if (!s.taken) {
      const x = (G.mut ? s.fx : s.x) - cx, y = (G.mut ? s.fy : s.y + Math.sin(t * 2) * 3) - cy;
      if (x > -30 && x < VW + 30) {
        c.save(); c.translate(Math.round(x), Math.round(y)); c.rotate(Math.sin(t * 1.3) * 0.2);
        c.fillStyle = '#2a2236'; c.beginPath(); c.moveTo(0, -9); c.lineTo(6, -2); c.lineTo(4, 8); c.lineTo(-5, 7); c.lineTo(-6, -3); c.closePath(); c.fill();
        c.fillStyle = '#4a3a5e'; c.fillRect(-3, -5, 3, 8);
        c.fillStyle = '#c070ff'; for (let k = 0; k < 4; k++) c.fillRect(-4 + k * 2, -2 + (k % 2) * 4, 1, 2);
        c.restore();
      }
    }
  }
  // the Hollow Heart
  { const h = ACT.heart;
    if (!h.taken) {
      const x = (h.out ? h.fx : h.x) - cx, y = (h.out ? h.fy : h.y + Math.sin(t * 1.1) * 2) - cy;
      if (x > -30 && x < VW + 30) {
        const b = (t * 1.3) % 1, pump = b < 0.1 || (b > 0.2 && b < 0.3) ? 1.2 : 1;
        c.save(); c.translate(Math.round(x), Math.round(y)); c.scale(pump, pump);
        c.fillStyle = '#5a0e12'; c.beginPath(); c.ellipse(0, 0, 8, 10, 0.3, 0, Math.PI * 2); c.fill();
        c.fillStyle = '#7a1418'; c.beginPath(); c.ellipse(-2, -2, 5, 6, 0.3, 0, Math.PI * 2); c.fill();
        c.fillStyle = '#0a0a0a'; c.beginPath(); c.ellipse(1, 1, 3, 4, 0.3, 0, Math.PI * 2); c.fill(); // hollow
        c.strokeStyle = '#2f2538'; c.lineWidth = 2; c.beginPath(); c.moveTo(-2, -9); c.quadraticCurveTo(-6, -16, -2, -20); c.moveTo(3, -8); c.quadraticCurveTo(8, -14, 5, -19); c.stroke();
        c.restore();
      }
    }
    if (h.glass) { c.fillStyle = 'rgba(140,255,90,0.15)'; c.fillRect(Math.round(h.x - cx) - 16, 262 - cy, 32, 6); }
  }
  // flashbangs
  for (const b of ACT.bangs) {
    c.fillStyle = '#2a2e2c'; c.fillRect(Math.round(b.x - cx) - 2, Math.round(b.y - cy) - 3, 4, 6);
    if (Math.sin(t * 30) > 0) { c.fillStyle = '#ff3020'; c.fillRect(Math.round(b.x - cx) - 1, Math.round(b.y - cy) - 4, 2, 1); }
  }
  drawCans(c, cx, cy);
  drawLaunchButton(c, cx, cy);
  drawShip(c, cx, cy);
}

// Once the ship is free, the red button on the CRADLE LOCK console comes alive: it pulses brighter,
// a soft red halo breathes around it and a glint runs across it now and then. It says "press me" without words.
function drawLaunchButton(c, cx, cy) {
  if (!G.flags.launchOpen || G.launch) return;
  const t = G.time, bx = Math.round(607 * 16 + 3 - cx), by = Math.round(239 - cy), bw = 22, bh = 10;
  if (bx < -60 || bx > VW + 60) return;
  const p = 0.5 + 0.5 * Math.sin(t * 4);
  c.save();
  c.shadowColor = `rgba(255,60,40,${0.6 + 0.4 * p})`; c.shadowBlur = 6 + 8 * p;
  c.fillStyle = `rgb(${200 + 55 * p},${40 + 50 * p},${30 + 30 * p})`; c.fillRect(bx, by, bw, bh);
  c.shadowBlur = 0;
  c.fillStyle = `rgba(255,200,180,${0.35 + 0.35 * p})`; c.fillRect(bx + 1, by + 1, bw - 2, 2);   // top highlight
  const g = ((t * 0.9) % 2.2) - 0.4;                                                          // glint every ~2s
  if (g >= 0 && g <= 1) { c.fillStyle = 'rgba(255,255,255,0.75)'; c.fillRect(bx + Math.round(g * (bw - 3)), by, 3, bh); }
  // Omer 15.12: a big, obvious white line above it
  c.font = 'bold 10px "Courier New", monospace'; c.textAlign = 'center'; c.textBaseline = 'bottom';
  const tx = bx + bw / 2, ty = by - 14 + Math.round(Math.sin(t * 3) * 1.5);
  c.fillStyle = 'rgba(0,0,0,0.75)'; c.fillText('PRESS HERE TO GO HOME', tx + 1, ty + 1);
  c.shadowColor = 'rgba(255,255,255,0.8)'; c.shadowBlur = 4;
  c.fillStyle = '#ffffff'; c.fillText('PRESS HERE TO GO HOME', tx, ty);
  c.restore();
}

function drawShip(c, cx, cy) {
  const s = ACT.ship, x = s.x - cx, y = s.y - s.lift - cy, t = G.time;
  if (x < -300 || x > VW + 300 || y < -150) return;
  // cradle clamps
  c.strokeStyle = '#4a504e'; c.lineWidth = 5;
  const cl = [[-1, -30], [-1, 20], [1, -30], [1, 20]];
  cl.forEach(([sd, oy], i) => {
    if (!s.clamps[i]) return;
    c.beginPath(); c.moveTo(x + sd * 150, s.y - cy + oy); c.lineTo(x + sd * 104, y + oy * 0.8); c.stroke();
  });
  c.lineWidth = 1;
  c.save(); c.translate(Math.round(x), Math.round(y));
  // hull: black, organic, ribbed
  c.fillStyle = '#0b0c0c';
  c.beginPath();
  c.moveTo(-120, 10); c.quadraticCurveTo(-110, -40, -40, -52); c.quadraticCurveTo(10, -70, 60, -48); c.quadraticCurveTo(120, -30, 124, 6);
  c.quadraticCurveTo(110, 46, 30, 54); c.quadraticCurveTo(-60, 60, -120, 10); c.closePath(); c.fill();
  c.strokeStyle = '#1a1c1c'; c.lineWidth = 2;
  for (let k = -90; k <= 100; k += 18) { c.beginPath(); c.moveTo(k, -48 + Math.abs(k) * 0.12); c.quadraticCurveTo(k + 8, 0, k - 2, 50 - Math.abs(k) * 0.1); c.stroke(); }
  c.lineWidth = 1;
  // the opening: a vertical mouth low on the flank
  if (s.open > 0) {
    c.fillStyle = '#0e1a06'; c.beginPath(); c.ellipse(-96, 30, 10 * s.open, 26 * s.open, 0, 0, Math.PI * 2); c.fill();
    c.fillStyle = `rgba(182,255,58,${0.6 * s.open})`; c.beginPath(); c.ellipse(-96, 30, 6 * s.open, 20 * s.open, 0, 0, Math.PI * 2); c.fill();
  }
  c.restore();
}

function drawActsGlow(c, cx, cy) {
  const t = G.time;
  if (G.flags.launchOpen && !G.launch) {        // the console button's halo, on the light layer
    const p = 0.5 + 0.5 * Math.sin(t * 4), bx = 607 * 16 + 14 - cx, by = 244 - cy;
    const h = c.createRadialGradient(bx, by, 2, bx, by, 26 + 8 * p);
    h.addColorStop(0, `rgba(255,70,50,${0.35 + 0.3 * p})`); h.addColorStop(1, 'rgba(255,70,50,0)');
    c.fillStyle = h; c.fillRect(bx - 40, by - 40, 80, 80);
    // the same line on the light layer, so the room's darkness doesn't grey it out
    c.font = 'bold 10px "Courier New", monospace'; c.textAlign = 'center'; c.textBaseline = 'bottom';
    c.fillStyle = 'rgba(255,255,255,0.9)'; c.fillText('PRESS HERE TO GO HOME', bx - 0.5, 225 - cy + Math.round(Math.sin(t * 3) * 1.5));
  }
  const s = ACT.ship, x = s.x - cx, y = s.y - s.lift - cy;
  if (x > -300 && x < VW + 300 && y > -150) {
    c.strokeStyle = `rgba(182,255,58,${0.45 + 0.25 * Math.sin(t * 1.7)})`; c.lineWidth = 1;
    c.beginPath(); c.moveTo(x - 110, y + 8); c.quadraticCurveTo(x, y - 10, x + 118, y + 4); c.stroke();
    c.beginPath(); c.moveTo(x - 60, y - 40); c.quadraticCurveTo(x + 10, y - 20, x + 70, y - 38); c.stroke();
    if (s.lift > 0) { c.fillStyle = 'rgba(182,255,58,0.5)'; c.fillRect(Math.round(x - 30), Math.round(y + 54), 60, 4); }
  }
  const st = ACT.stone;
  if (!st.taken) {
    const sx = (G.mut ? st.fx : st.x) - cx, sy = (G.mut ? st.fy : st.y) - cy;
    const g = c.createRadialGradient(sx, sy, 0, sx, sy, 26);
    g.addColorStop(0, `rgba(190,90,255,${0.35 + 0.15 * Math.sin(t * 3)})`); g.addColorStop(1, 'rgba(190,90,255,0)');
    c.fillStyle = g; c.fillRect(sx - 26, sy - 26, 52, 52);
  }
  for (const a of ACT.alarms) if (a.used && !a.wrecked && Math.sin(t * 12) > 0) {
    const ax = a.x - cx, g = c.createRadialGradient(ax, 230 - cy, 0, ax, 230 - cy, 60);
    g.addColorStop(0, 'rgba(255,40,30,0.35)'); g.addColorStop(1, 'rgba(255,40,30,0)'); c.fillStyle = g; c.fillRect(ax - 60, 170 - cy, 120, 120);
  }
}

// Dev shortcuts: #archive #choir #fan #gauntlet #abom #hangar #boss #launch
function devStart(hash) {
  const spots = {
    archive: { x: 262, form: 'host', zone: 4 }, choir: { x: 299, form: 'choir', zone: 10 }, fan: { x: 353, form: 'choir', zone: 12 },
    gauntlet: { x: 388, form: 'choir', zone: 13 }, abom: { x: 440, form: 'abom', zone: 20 }, hangar: { x: 470, form: 'abom', zone: 20 },
    boss: { x: 570, form: 'abom', zone: 21 }, launch: { x: 598, form: 'abom', zone: 30 },
  };
  const s = spots[hash]; if (!s) return false;
  const f = G.flags, D = Level.DOOR;
  G.enemies = G.enemies.filter(e => e.name !== 'Hale');
  for (const e of G.enemies) if ((e.zone < s.zone || (s.zone >= 21 && e.zone >= 22)) && e.zone !== 15) { e.alive = false; e.state = 'dead'; e.gone = true; e.devoured = true; }
  Object.assign(f, { cleared: true, ambush: true, released: true, squadGo: true, cpAmbush: true, hostIntro: true, archEnter: true, kills: 0 });
  for (const d of [D.LAB, D.AMBUSH, D.ARCHIVE]) Level.setDoor(d, true);
  Level.setDoor(D.BEHIND, false);
  if (s.zone >= 10) { ACT.stone.taken = true; Level.setDoor(D.ARCH_OUT, true); f.contEnter = s.zone > 10; f.lockRipped = true; }
  if (s.zone > 11) { f.clrA = true; Level.setDoor(D.CONT_A, true); }
  if (s.zone > 12) { f.clrB = true; Level.setDoor(D.CONT_B, true); }
  if (s.zone >= 20) { f.clrC = true; Level.setDoor(D.SURGERY, true); f.surgEnter = true; ACT.heart.taken = true; Level.setDoor(D.HANGAR, true); f.shutterDown = true; }
  if (s.zone >= 21) { f.wave1 = f.wave1b = f.wave2 = f.wave2Go = f.wave2Shut = true; }
  if (s.zone >= 30) { f.bossCall = true; G.boss = new Juggernaut(C(588)); G.boss.dead = true; G.boss.alive = false; }
  for (const k of ['c1', 'c2', 'c3', 'h1']) f['cp_' + k] = false;
  startHost(C(s.x), 1, FORMS[s.form].maxHp, s.form);
  G.checkpoint.zone = s.zone; G.checkpoint.form = s.form;
  return true;
}
