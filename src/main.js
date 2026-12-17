'use strict';
// Main loop, camera, rendering pipeline, tutorial ("instinct"), the possession sequence.
const screen = document.getElementById('screen');
const sctx = screen.getContext('2d');
const view = makeCanvas(VW, VH), ctx = view.getContext('2d');
const dark = makeCanvas(VW, VH), lctx = dark.getContext('2d');
const chars = makeCanvas(VW, VH), cctx = chars.getContext('2d'); // characters, re-drawn faintly over the dark so they read
const grain = makeCanvas(160, 160);
{
  const g = grain.getContext('2d'), img = g.createImageData(160, 160);
  for (let i = 0; i < img.data.length; i += 4) { const v = Math.random() * 255; img.data[i] = img.data[i + 1] = img.data[i + 2] = v; img.data[i + 3] = 255; }
  g.putImageData(img, 0, 0);
}

let K = 1, OX = 0, OY = 0, scanPattern = null, grainPattern = null, vignette = null, overlays = [];
function resize() {
  const dpr = window.devicePixelRatio || 1;
  // Backing resolution is capped (TUNE.maxRenderScale): a 4K or high-DPI screen used to render every
  // full-screen layer at up to 3840x2160 each frame, which is what made the game lag on some laptops.
  // The browser scales the capped canvas up to the window.
  let bw = innerWidth * dpr, bh = innerHeight * dpr;
  const full = Math.min(bw / VW, bh / VH);
  if (full > TUNE.maxRenderScale) { const s = TUNE.maxRenderScale / full; bw *= s; bh *= s; }
  screen.width = Math.floor(bw); screen.height = Math.floor(bh);
  screen.style.width = innerWidth + 'px'; screen.style.height = innerHeight + 'px';
  K = Math.min(screen.width / VW, screen.height / VH);
  OX = (screen.width - VW * K) / 2; OY = (screen.height - VH * K) / 2;
  const sp = makeCanvas(1, Math.max(2, Math.round(K)));
  const g = sp.getContext('2d'); g.fillStyle = 'rgba(0,0,0,0.18)'; g.fillRect(0, 0, 1, 1);
  scanPattern = sctx.createPattern(sp, 'repeat');
  grainPattern = sctx.createPattern(grain, 'repeat');
  // vignette baked once per resize instead of a new gradient every frame
  vignette = makeCanvas(screen.width, screen.height);
  const vc = vignette.getContext('2d');
  const cxs = OX + VW * K / 2, cys = OY + VH * K / 2;
  const vg = vc.createRadialGradient(cxs, cys, VH * K * 0.35, cxs, cys, VW * K * 0.62);
  vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,0.75)');
  vc.fillStyle = vg; vc.fillRect(OX, OY, VW * K, VH * K);
  // v0.7 perf: grain + scanlines + vignette baked into a few full-screen overlays, once per resize.
  // They used to be two full-screen pattern fills every frame (about 13 ms of the 15 ms present() took at 1080p).
  // Same look: source-over layers composite the same way baked or live; the grain still flickers by cycling variants.
  overlays = [];
  for (let i = 0; i < 4; i++) {
    const o = makeCanvas(screen.width, screen.height), oc = o.getContext('2d');
    const gx = Math.random() * 160, gy = Math.random() * 160;
    oc.globalAlpha = 0.05; oc.save(); oc.translate(-gx, -gy);
    oc.fillStyle = oc.createPattern(grain, 'repeat'); oc.fillRect(OX + gx, OY + gy, VW * K, VH * K);
    oc.restore(); oc.globalAlpha = 1;
    oc.fillStyle = oc.createPattern(sp, 'repeat'); oc.fillRect(OX, OY, VW * K, VH * K);
    oc.drawImage(vignette, 0, 0);
    overlays.push(o);
  }
}
addEventListener('resize', resize);

// ------------------------------------------------------------------
const START = { x: 6 * TILE, y: 288 - 12 };
const G = {
  state: 'title', time: 0, camX: 0, camY: 0, player: new Player(START.x, START.y),
  enemies: [], checkpoint: { ...START }, flags: {}, seq: null, deadT: 0, endT: 0,
  level: 1, crash: null, exposure: 0, feedCd: 0, feedsByZone: {}, hunt: null, tutIndex: 0, lastAlarm: -99, form: 'spore', exec: null, feed: null, boss: null, mut: null, launch: null,

  onSuspicious(e) {
    if (!this.flags.warned) { this.flags.warned = true; }
    Sfx.play('heartbeat');
  },
  alertAround(src) {
    for (const e of this.enemies) {
      if (!e.active || e.state === 'flee') continue;
      if (Math.abs(e.x - src.x) < (this.form !== 'spore' ? 320 : 420)) {
        e.state = 'alert'; e.sus = 1; e.last = src.last || { x: this.player.cx, y: this.player.cy };
        if (e.kind === 'agent') e.weapon = 'pistol';
      }
    }
    if (this.time - this.lastAlarm > 8) {
      this.lastAlarm = this.time;
      Sfx.play('alarm'); FX.alarmT = 4;
      if (this.level === 3) UI.radio(pick(['[DRYWELL] Contact! It\'s IN the town!', '[DRYWELL] Something on the ground- SHOOT IT!']));
      else if (this.level === 2) UI.radio(pick(['[RECOVERY] Contact! Something small, by the rocks-', '[RECOVERY] It\'s ALIVE. Part of it is alive!', '[TOWER] Movement, grid four! Light it up!']));
      else if (this.form === 'choir') UI.radio(pick(['[TEAM 3] CONTACT- it has MOUTHS-', '[TEAM 3] Hale\'s body is- why is it SINGING-', '[CTRL] Containment, report. ...Containment?']));
      else if (this.form === 'abom') UI.radio(pick(['[TEAM 6] Contact- it\'s the size of a TRUCK-', '[TEAM 6] Rounds aren\'t doing anything!', '[CTRL] Keep it out of the bay. Whatever it costs.']));
      else if (this.form === 'host') UI.radio(pick(['[TEAM 4] It\'s Hale- it\'s WEARING Hale!', '[TEAM 4] Contact, checkpoint B! Doctor Hale is- oh Christ-', '[TEAM 4] Put her down! PUT HER DOWN!']));
      else UI.radio(src.kind === 'agent' ? '[HALE] It\'s here! It\'s IN here!' : pick(['[TEAM 2] CONTACT! It\'s on the ceiling-', '[TEAM 2] Movement! Light it up!', '[TEAM 2] I see it! Small, fast-']));
    }
  },
  onKill(e, opts) {
    if (this.form === 'spore') return;
    this.flags.kills = (this.flags.kills || 0) + 1;
    // v0.6 Bloodlust: the Abomination heals a little with every kill, so the hangar chaos rewards going in
    if (this.form === 'abom' && !e.temp0) this.player.hp = Math.min(this.player.maxHp, this.player.hp + TUNE.abomKillHeal);
    for (const o of this.enemies) {
      if (o === e || !o.active) continue;
      if (e.cmdr && o.kind === 'spec') { o.fear += 0.9; continue; }
      if (Math.abs(o.x - e.x) < 240) o.fear += (opts.exec || opts.decap ? 0.55 : 0.35) * (o.kind === 'spec' ? 0.35 : 1);
    }
    if (e.cmdr) UI.radio('[TEAM 6] Kane\'s down- KANE\'S DOWN- what do we do-', 0.3);
    if (opts.ambush && !this.flags.ambushRadio) { this.flags.ambushRadio = true; UI.radio('[CTRL] Checkpoint B, report. ...Checkpoint B?', 1.2); }
    if (opts.decap && Math.random() < 0.5) UI.radio(pick(['[TEAM 4] Oh god- his HEAD-', '[TEAM 4] Man down! MAN DOWN!']), 0.3);
  },
  onLostTrack(e) {
    if (Math.random() < 0.5) UI.radio(pick(['[TEAM 2] Lost it. It went into the dark.', '[TEAM 2] Where did it go?', '[TEAM 2] Check the vents. Check the goddamn vents.']), 0.4);
  },
};

Object.assign(G, ACT_API);

function spawnEnemies() {
  const lead = new Enemy('guard', 66 * 16, { a: 62 * 16, b: 105 * 16, face: 1 });
  G.enemies = [
    new Enemy('guard', 26 * 16, { a: 18 * 16, b: 50 * 16, face: 1 }),
    new Enemy('guard', 36 * 16, { state: 'idle', face: -1 }),
    lead,
    new Enemy('guard', 63 * 16, { follow: lead, face: 1 }),
    new Enemy('agent', 130 * 16, { a: 123 * 16, b: 143 * 16, face: 1, name: 'Hale' }),
    // --- Security Wing (host combat) ---
    new Enemy('guard', 167 * 16, { state: 'idle', face: 1, zone: 2, noTurn: true }),                       // back turned: the first strike
    new Enemy('guard', 186 * 16, { weapon: 'baton', a: 184 * 16, b: 199 * 16, face: 1, zone: 2 }),
    new Enemy('guard', 201 * 16, { state: 'idle', face: -1, zone: 2 }),
    // armory squad, released by the ambush
    new Enemy('guard', 254 * 16, { weapon: 'baton', state: 'wait', face: -1, zone: 3 }),
    new Enemy('guard', 256 * 16, { weapon: 'baton', state: 'wait', face: -1, zone: 3 }),
    new Enemy('guard', 257.5 * 16, { state: 'wait', face: -1, zone: 3 }),
    ...spawnActEnemies(),
  ];
  G.boss = null;
  actsResetWorld();
}

// ------------------------------------------------------------------
// Host form: transition, combat resolution, executions, feeding, the ambush.
function startHost(x, face, hp, form = 'host') {
  G.form = form;
  const p = new Host(x, 288, hp, form);
  p.face = face;
  G.player = p;
  G.state = 'play';
  G.checkpoint = { x, hp: Math.max(hp, 6), face, zone: 2, form };
  G.tutIndex = 0;
  Level.setDoor(Level.DOOR.LAB, true);
  FX.zoomTarget = 0;
}

function hostCombat() {
  const p = G.player, a = p.atk;
  if (!a || !a.fired) return;
  const d = a.def, heavy = a.name === 'heavy';
  if (d.slam) { if (!a.slamDone) { a.slamDone = true; G.slam(a.power); } return; }
  const abom = p.form === 'abom';
  for (const e of G.enemies) {
    if (!e.active || !p.strikeHits(e)) continue;
    a.hitList.add(e);
    const ambush = ['patrol', 'idle', 'suspicious'].includes(e.state);
    const dmg = Math.round((heavy ? Math.round(d.dmg - 1 + a.power * 3) : d.dmg) * (inDark() ? TUNE.darkDamageMult : 1));
    const force = d.force * (heavy ? 0.5 + a.power * 0.7 : 1);
    const decap = ambush || ((a.name === 'l3' || heavy || abom) && Math.random() < (d.decap || 0));
    const killed = e.takeHit(dmg, p.face, force, { decap, ambush, heavy, unblockable: abom }, G);
    if (e.blocked) { // the shield held: the claw skids off
      FX.stop(0.05); FX.shake(0.2); p.vx = -p.face * 2; G.flags.blocked = true;
      continue;
    }
    FX.stop(d.stop + (killed ? 0.09 : 0));
    FX.shake(d.shake + (killed ? 0.25 : 0));
    FX.zoom += killed ? 0.06 : 0.025;
    G.camX += p.face * (heavy ? 5 : 2);
    Sfx.play(d.snd);
    if (killed) { Sfx.play('bone'); FX.splat(e.x + p.face * 10, e.y - 30, p.face, 0.6); }
    if (!G.flags.slowmo && G.level === 1) { G.flags.slowmo = true; Tut1.slowT = TUNE.tut.slowmoTime; }   // v0.9: the first strike lands in slow motion
    if (a.name === 'l3') G.flags.combo3 = true;
    if (heavy) G.flags.heavy = true;
    if (ambush && killed) G.flags.silentKill = true;
    if (!ambush || !killed) G.alertAround(e);
  }
  strikeProps(p);
  const b = G.boss;
  if (b && b.alive && !b.dead && b.state !== 'enter' && !b.broken && p.strikeHits(b)) {
    a.hitList.add(b);
    if (b.face === p.face) G.flags.backHit = true;
    b.takeHit(heavy ? Math.round(d.dmg - 1 + a.power * 3) : d.dmg, p.face, d.force, { heavy, light: a.name === 'l1' || a.name === 'l2' });
    FX.stop(d.stop); FX.shake(d.shake); FX.zoom += 0.02;
  }
}

function executable(e) {
  return e.active && (e.hp <= 2 || e.broken > 0 || e.cower || ['patrol', 'idle', 'suspicious'].includes(e.state) ||
    (inDark() && e.hp <= Math.ceil(e.hp0 * TUNE.darkTakeHpShare)));   // in the dark you can take a wounded one mid-fight
}
// v0.5: light counts in every form.
function inDark() { return G.form !== 'spore' && G.exposure < TUNE.darkLevel; }
function playerLight() {
  const p = G.player;
  let lit = Math.max(Level.lightAt(p.cx, p.y + 6), Level.lightAt(p.cx, p.cy));
  for (const e of G.enemies) if (e.active && e.inCone(p.cx, p.cy)) lit = 1;
  return lit;
}
// Feeding cap: a cooldown after each meal, and at most N meals per area.
function feedBlock(corpse) {
  if (G.feedCd > 0) return 'cooldown';
  if ((G.feedsByZone[corpse.zone] || 0) >= TUNE.maxFeedsPerZone) return 'zone';
  return null;
}
function inReach(e, r = 30) {
  const p = G.player, f = (e.x - p.cx) * p.face;
  return f > -10 && f < r && Math.abs(e.y - p.footY) < 24;
}

function tryGrab() {
  const p = G.player;
  if (p.state !== 'move') return;
  const target = G.enemies.filter(e => e.active && inReach(e, p.form === 'abom' ? 46 : 30)).sort((a, b) => Math.abs(a.x - p.cx) - Math.abs(b.x - p.cx))[0];
  if (target) {
    if (executable(target)) startExec(target);
    else { // too strong to take: shove instead
      target.vx = p.face * 3.5; target.stagger = 0.5; target.flashT = 0.06;
      FX.shake(0.2); FX.stop(0.05); Sfx.play('blunt'); G.alertAround(target);
    }
    return;
  }
  const corpse = G.enemies.find(e => !e.alive && e.fresh && !e.devoured && e.state === 'dead' && Math.abs(e.x + e.deadDir * 18 - p.cx) < 42);
  if (corpse && feedBlock(corpse)) {
    const why = feedBlock(corpse);
    UI.say('SATED.', why === 'cooldown' ? `wait ${Math.ceil(G.feedCd)}s` : 'nothing more to gain here');
    corpse.devoured = why === 'zone'; return;
  }
  if (corpse) { p.state = 'feed'; G.feed = { e: corpse, t: 0, beat: 0 }; p.face = Math.sign(corpse.x + corpse.deadDir * 18 - p.cx) || p.face; }
}

function updateFeed(dt) {
  const p = G.player, f = G.feed;
  if (p.state !== 'feed' || !f) { G.feed = null; return; }
  if (!Input.held('hunt')) { p.state = 'move'; G.feed = null; return; }
  f.t += dt;
  const beat = Math.floor(f.t / 0.22);
  if (beat !== f.beat) {
    f.beat = beat;
    Sfx.play(beat % 2 ? 'squelch' : 'bone');
    FX.burst(p.cx + p.face * 10, p.footY - 6, { n: 8, col: COL.blood, spd: 2, ang: -Math.PI / 2, spread: 1.2 });
    FX.shake(0.08);
  }
  if (f.t >= (p.form === 'abom' ? 0.6 : 1.0)) {
    Sfx.play('feed'); FX.stop(0.08);
    f.e.devoured = true;
    p.hp = Math.min(p.maxHp, p.hp + (p.form === 'host' ? TUNE.heal.feedHost : TUNE.heal.feedLater));
    G.feedCd = TUNE.feedCooldown;
    G.feedsByZone[f.e.zone] = (G.feedsByZone[f.e.zone] || 0) + 1;
    FX.flash(p.cx, p.cy, 60, 0.5, COL.alienRGB, 0.3);
    G.flags.fed = true;
    p.state = 'move'; G.feed = null;
  }
}

function startExec(e) {
  const p = G.player;
  G.state = 'exec'; G.exec = { t: 0, e, marks: {}, kind: G.form };
  p.state = 'locked'; p.atk = null; p.smear = null; p.inv = 2;
  if (['patrol', 'idle', 'suspicious'].includes(e.state)) G.flags.silentKill = true;
  e.state = 'held'; e.vx = 0; e.say(pick(BEG), 1.2); UI.clear();
  Sfx.play('grunt'); FX.shake(0.2);
}

function updateExec(dt) {
  const x = G.exec, e = x.e, p = G.player;
  x.t += dt; e.t += dt; p.t += dt;
  if (x.boss) { execBoss(x, dt); return; }
  if (x.kind === 'choir') { execChoir(x, dt); return; }
  if (x.kind === 'abom') { execAbom(x, dt); return; }
  const once = (k, fn) => { if (!x.marks[k]) { x.marks[k] = true; fn(); } };
  FX.zoomTarget = 0.5;
  const hold = p.cx + p.face * 18;
  if (x.t < 0.3) {                         // drag it in and lift it
    e.x = lerp(e.x, hold, 0.35); e.face = -p.face;
    e.pose = { flail: 1, jx: rand(-1, 1), jy: -4 * (x.t / 0.3), gore: 0.3 };
    p.armAng = lerp(p.armAng, -1.7, 0.3);
  } else if (x.t < 0.6) {                  // the chest opens
    p.ribs = Math.min(1.2, p.ribs + dt * 5);
    e.pose = { flail: 1, jx: rand(-1.5, 1.5), jy: -4, gore: 0.5 };
    once('open', () => { Sfx.play('crack'); Sfx.play('scream'); });
  } else if (x.t < 1.15) {                 // the ribs close on the head
    once('crush', () => {
      FX.stop(0.24); FX.shake(0.9); FX.white = 0.35; FX.ca = 0.9;
      Sfx.play('hitHeavy'); Sfx.play('bone'); Sfx.play('gush');
      FX.burst(e.x, e.y - 42, { n: 60, col: COL.blood, spd: 5, spread: Math.PI, wall: 0.04 });
      FX.burst(e.x, e.y - 42, { n: 6, col: ['#e6dcc4', '#5e0a0c', '#33363a'], spd: 3, size: [2, 3], kind: 'gib', bounce: 1 });
      FX.splat(e.x - p.face * 4, e.y - 44, -p.face, 1.4);
      e.headless = true;
      e.state = 'held';
      p.hp = Math.min(p.maxHp, p.hp + TUNE.heal.exec);
      G.flags.exec = true;
      G.onKill(e, { exec: true });
    });
    p.ribs = Math.max(0.35, p.ribs - dt * 2.5);
    e.pose = { jx: rand(-0.8, 0.8), jy: -4, gore: 1, headless: true, flail: x.t < 0.9 ? 1 : 0 };
    if (Math.random() < 0.5) FX.burst(e.x, e.y - 40, { n: 2, col: COL.blood, spd: 3.5, ang: -Math.PI / 2 - p.face * 0.3, spread: 0.3 });
  } else {                                 // drop it
    e.pose = {};
    e.alive = false; e.state = 'dead'; e.deadT = 0; e.deadDir = p.face; e.fresh = true; e.vx = p.face * 1.5; e.speech = null;
    const ee = e;
    FX.fountain({ get x() { return ee.x + Math.sin(ee.deadRot) * 34; }, get y() { return ee.y - Math.cos(ee.deadRot) * 34; } }, 1.2, -Math.PI / 2 + p.face * 0.5, 0.6);
    p.state = 'move'; p.inv = 0.4; p.armAng = 0;
    G.exec = null; G.state = 'play'; FX.zoomTarget = 0;
  }
}

function updateAmbush(dt) {
  const p = G.player, f = G.flags, D = Level.DOOR;
  const squad = G.enemies.filter(e => e.zone === 3);
  if (!f.cpAmbush && p.cx > 207 * 16) { f.cpAmbush = true; G.checkpoint = { x: 208 * 16, hp: Math.max(p.hp, 7), face: 1, zone: 3, form: 'host' }; }
  if (!f.ambush && p.cx > 222 * 16) {
    f.ambush = true; f.ambushT = 0;
    Level.setDoor(D.BEHIND, false);
    UI.radio('[CTRL] It\'s in the security wing. Seal B. Armory team, GO.', 0.3);
  }
  if (f.ambush && !f.released) {
    f.ambushT += dt;
    if (f.ambushT > 1.3) { f.released = true; Level.setDoor(D.AMBUSH, true); }
  }
  if (f.released && !f.squadGo && Level.doorAt(D.AMBUSH).open > 0.8) {
    f.squadGo = true;
    for (const e of squad) if (e.alive) { e.state = 'alert'; e.sus = 1; e.last = { x: p.cx, y: p.cy }; }
    Sfx.play('alarm'); FX.alarmT = 4;
  }
  if (f.squadGo && !f.cleared && squad.every(e => !e.alive || e.state === 'flee')) {
    f.cleared = true;
    Level.setDoor(D.ARCHIVE, true);
    UI.radio('[CTRL] Armory team? ...It\'s heading for the Xeno-Archive.', 1);
    UI.radio('[CTRL] Lock the archive. LOCK IT. Why won\'t it lock?', 4);
  }
}

function newGame() {
  Level.build();
  spawnEnemies();
  FX.reset(); UI.reset(); Tut1.reset(); Secrets.init();
  G.form = 'spore';
  G.player = new Player(START.x, START.y);
  G.checkpoint = { ...START };
  G.level = 1; G.crash = null;
  G.flags = {}; G.feedCd = 0; G.feedsByZone = {}; G.tutIndex = 0; G.seq = null; G.exec = null; G.feed = null; G.time = 0; G.mut = null; G.launch = null;
  G.camX = 0; G.camY = 0; G.lastAlarm = -99;
}

function respawn() {
  if (G.level === 2) { crashRespawn(); return; }
  if (G.level === 3) { mineRespawn(); return; }
  const p = G.player, f = G.flags;
  FX.parts = FX.parts.filter(q => q.kind === 'head'); FX.red = 0; FX.zoomTarget = 0; FX.emitters.length = 0;
  G.state = 'play'; G.feedCd = 0;
  if (G.form !== 'spore' && (G.checkpoint.zone || 2) >= 4) {
    p.reset(G.checkpoint.x, 288, G.checkpoint.hp); p.face = G.checkpoint.face;
    respawnActs(G.checkpoint);
    UI.radio(pick(['[CTRL] Biosign flatlined. ...Wait. It\'s moving again.', '[TEAM] It got back UP-', '[CTRL] Why won\'t it STAY DOWN?']), 0.5);
    return;
  }
  if (G.form === 'host') {
    p.reset(G.checkpoint.x, 288, G.checkpoint.hp); p.face = G.checkpoint.face;
    for (const e of G.enemies) if (e.zone > 1 && e.zone < 4 && (e.alive || e.zone === 3)) { if (e.zone === 3 && !f.cleared) e.reset(); else if (e.alive) e.reset(); }
    if (f.ambush && !f.cleared) {
      f.ambush = f.released = f.squadGo = false;
      Level.setDoor(Level.DOOR.BEHIND, true); Level.setDoor(Level.DOOR.AMBUSH, false);
    }
    UI.radio(pick(['[TEAM 4] ...it stopped moving.', '[CTRL] Hale\'s vitals are flat. Then why is she getting up?']), 0.5);
    return;
  }
  p.reset(G.checkpoint.x, G.checkpoint.y);
  for (const e of G.enemies) if (e.alive && e.zone === 1) e.reset();
  UI.radio(pick(['[TEAM 2] ...is it dead?', '[CTRL] Biosign lost. Stay sharp, it regenerates.']), 0.5);
}

// Host tutorial. Situational prompts take priority over the fixed steps.
const TUT_HOST = [
  { text: 'WALK.', hint: 'A / D', done: p => p.cx > 160 * 16 },
  { text: 'STRIKE.', hint: 'J', done: () => (G.flags.kills || 0) >= 1 },
  { text: 'TEAR.', hint: 'J J J', when: () => G.enemies.some(e => e.state === 'alert' && e.zone > 1), done: () => G.flags.combo3 },
  { text: 'CRUSH.', hint: 'hold J', when: () => G.enemies.some(e => e.state === 'alert' && e.zone > 1), done: () => G.flags.heavy },
  { text: 'DEEPER.', hint: '', when: p => p.cx > 206 * 16, done: () => G.flags.ambush },
];

function updateHostTutorial() {
  const p = G.player, f = G.flags;
  if (p.state === 'feed') { UI.say('FEED.', ''); return; }
  const near = G.enemies.filter(e => e.alive && e.state !== 'wait' && Math.abs(e.x - p.cx) < 260);
  const fighting = near.some(e => e.state === 'alert');
  const victim = near.find(e => inReach(e, 34) && executable(e) && e.state !== 'patrol' && e.state !== 'idle');
  if (victim && !f.exec) { UI.say('TAKE IT.', 'E'); return; }
  if (near.some(e => e.state === 'alert' && e.weapon === 'rifle' && e.aim > 0.25) && !f.dodged) { UI.say('DODGE.', 'SHIFT'); return; }
  const corpse = G.enemies.find(e => !e.alive && e.fresh && !e.devoured && Math.abs(e.x + e.deadDir * 18 - p.cx) < 60);
  if (corpse && p.hp < p.maxHp && !fighting && !f.fed) { UI.say('FEED.', 'hold E'); return; }
  if (f.ambush && !f.squadGo) { UI.say('THEY KNOW.', ''); return; }
  if (f.cleared) { UI.say('IT IS SINGING.', ''); return; }
  while (G.tutIndex < TUT_HOST.length && TUT_HOST[G.tutIndex].done(p)) G.tutIndex++;
  const step = TUT_HOST[G.tutIndex];
  if (step && (!step.when || step.when(p))) UI.say(step.text, step.hint);
  else UI.clear();
}

// ------------------------------------------------------------------
// Tutorial: each step shows when "when" is true and finishes on "done".
// The spore's tutorial reads the situation and points at things: the vent to use, the guard that will
// see you, the prey. It never tells you more than one thing at a time.
const VENT_X = c => c * TILE + 8;
function corridorThreats(x, r) {
  return G.enemies.filter(e => e.alive && e.state !== 'seq' && e.y > 200 && Math.abs(e.x - x) < r);
}

function updateTutorial() {
  const p = G.player, f = G.flags;
  const inDuct = p.y < 130, inCell = p.cx < 14 * TILE;
  const markEyes = es => { for (const e of es) UI.mark(e.x, e.eyeY - 4, 'danger'); };

  // --- danger first ---
  const alerted = G.enemies.filter(e => e.alive && e.state === 'alert');
  if (alerted.length) { markEyes(alerted); UI.say('RUN.', inDuct ? '' : 'into a vent'); return; }
  const sus = G.enemies.filter(e => e.alive && e.state === 'suspicious');
  if (sus.length) { markEyes(sus); UI.say('FREEZE.', 'get out of the light'); return; }

  // --- the kill ---
  if (G.hunt) {
    const e = G.hunt.e;
    if (G.hunt.blocked) {
      markEyes(G.enemies.filter(o => o !== e && o.alive && Math.abs(o.x - e.x) < 170 && Math.abs(o.y - e.y) < 40));
      UI.say('TOO MANY.', 'wait until it is alone');
    } else { UI.mark(e.x, e.eyeY, 'prey'); Tut1.cue('latch', e.x, e.eyeY - 22, 'L'); UI.say('POUNCE.', 'E'); }   // v0.9: a pulsing L over her head
    return;
  }

  // --- the cell ---
  if (inCell) {
    if (Math.abs(p.x - START.x) < 30 && p.state === 'floor') { UI.say('CRAWL.', 'A / D'); return; }
    UI.mark(14 * TILE + 4, 96, 'go', 'OUT');
    if (p.state === 'floor') UI.say('CLIMB.', 'walk into a wall, W');
    else if (p.state === 'wall') UI.say('UP.', 'W');
    else UI.say('ALONG THE CEILING.', 'A / D');
    return;
  }

  // --- upper duct, first vent (57): look down through the grate before dropping ---
  if (inDuct && p.cx < 61 * TILE) {
    if (p.cx < 44 * TILE) { UI.say('THEY CAN\'T SEE UP HERE.', ''); markEyes(corridorThreats(p.cx, 200).slice(0, 2)); return; }
    const vx = VENT_X(57), threats = corridorThreats(vx, 150);
    if (threats.length) { markEyes(threats); UI.mark(vx, 128, 'down', 'WAIT'); UI.say('WAIT.', 'let them pass'); }
    else { UI.mark(vx, 128, 'down', 'S'); UI.say(Math.abs(p.cx - vx) < 14 ? 'DROP.' : 'NOW.', Math.abs(p.cx - vx) < 14 ? 'S' : 'to the vent'); }
    return;
  }

  // --- corridor C: cling to the ceiling, stay out of the light, reach vent 93 ---
  if (!inDuct && p.cx < 118 * TILE && !f.ductB) {
    const vx = VENT_X(93);
    UI.mark(vx, 166, 'up', 'W');
    if (p.state === 'floor' && Math.abs(p.cx - vx) > 20) { UI.say('TOO LOW.', 'climb a wall back up'); return; }
    if (Math.abs(p.cx - vx) < 20) { UI.say('UP.', 'W'); return; }
    if (G.exposure > 0.35) { UI.say('TOO BRIGHT.', 'back into the dark'); return; }
    // the next lamp on the way: if it's lit, wait for it to flicker out
    const dir = Math.sign(vx - p.cx);
    const lamp = Level.lamps.find(l => l.kind === 'ceil' && l.on && l.i > 0.2 && (l.x - p.cx) * dir > 0 && Math.abs(l.x - p.cx) < 110);
    if (lamp && lamp.flicker > 0.2) { UI.mark(lamp.x, lamp.y + 6, 'danger'); UI.say('WAIT FOR DARK.', 'it flickers'); return; }
    UI.say(p.perch > 0.5 ? 'GO.' : 'THE CEILING IS SAFE.', 'A / D');
    return;
  }

  // --- second duct, to the lab vent (134) ---
  if (inDuct) {
    const vx = VENT_X(134);
    UI.mark(vx, 128, 'down', 'S');
    UI.say(Math.abs(p.cx - vx) < 14 ? 'DROP.' : 'SHE IS BELOW.', Math.abs(p.cx - vx) < 14 ? 'S' : '');
    return;
  }

  // --- the lab: perch, wait for Hale to walk under ---
  const hale = G.enemies.find(e => e.name === 'Hale' && e.alive);
  if (hale && p.cx > 118 * TILE) {
    if (p.state === 'ceil') { UI.mark(hale.x, hale.eyeY, 'use', 'HER'); UI.say(p.perch > 0.5 ? 'WAIT FOR HER.' : 'BE STILL.', ''); return; }
    UI.mark(VENT_X(134), 166, 'up', 'W'); UI.say('TOO LOW.', 'W under the vent');
    return;
  }
  UI.clear();
}

function updateStoryTriggers() {
  const p = G.player, f = G.flags;
  if (!f.duct && p.y < 130 && p.x > 240) { f.duct = true; UI.radio('[CTRL] Cell 09 is open. Something got into the ventilation.', 0.5); }
  if (!f.corr && p.y > 150 && p.x > 57 * 16 - 8 && p.x < 100 * 16) {
    f.corr = true; G.checkpoint = { x: 55 * 16, y: 116 };
    UI.radio('[TEAM 2] Sweeping corridor C. Lights keep cutting out.', 0.6);
  }
  if (!f.ductB && p.y < 130 && p.x > 91 * 16) {
    f.ductB = true; G.checkpoint = { x: 95 * 16, y: 116 };
    UI.radio('[CTRL] Dr. Hale, stay in Observation B. The doors are sealed.', 0.4);
    UI.radio('[HALE] Copy. ...Control, something is moving the vent covers.', 4);
  }
}

// Who can we pounce on right now?
function findHunt() {
  const p = G.player;
  const fromCeil = p.state === 'ceil', fromVent = p.onVent();
  if (!fromCeil && !fromVent) return null;
  let best = null, bd = 1e9;
  for (const e of G.enemies) {
    if (!e.alive || !(e.state === 'patrol' || e.state === 'idle')) continue;
    const dx = Math.abs(e.x - p.cx);
    if (fromCeil) {
      if (dx > 60 || e.eyeY < p.cy + 20 || !Level.los(p.cx, p.cy + 6, e.x, e.eyeY)) continue;
    } else {
      const vx = Math.floor(p.cx / TILE) * TILE + 8;
      if (Math.abs(e.x - vx) > 44 || e.eyeY < 160) continue;
    }
    if (dx < bd) { bd = dx; best = e; }
  }
  if (!best) return null;
  const blocked = G.enemies.some(o => o !== best && o.alive && Math.abs(o.x - best.x) < 170 && Math.abs(o.y - best.y) < 40);
  return { e: best, blocked, fromVent };
}

// ------------------------------------------------------------------
// The first kill: the spore enters the body and wears it.
function startPossession(h) {
  const p = G.player, e = h.e;
  if (h.fromVent) { const v = Level.ventAt(Math.floor(p.cx / TILE)); if (v) v.open = 2; Sfx.play('hatch'); }
  G.seq = { t: 0, e, x0: p.cx, y0: p.cy, marks: {} };
  G.state = 'seq';
  p.state = 'locked';
  e.state = 'seq'; e.moving = false;
  e.face = p.cx > e.x ? 1 : -1;  // looks up at it at the last moment
  UI.clear();
  Tut1.pop('latch');
  Sfx.play('screech');
}

function updateSeq(dt) {
  const s = G.seq, e = s.e, p = G.player;
  s.t += dt; e.t += dt; p.t += dt;
  const t = s.t;
  const once = (k, fn) => { if (!s.marks[k]) { s.marks[k] = true; fn(); } };
  const head = { x: e.x + e.face * 2, y: e.y - 38 };
  const pose = e.pose = {};
  FX.zoomTarget = s.t < 0.22 ? 0.3 : 1.0;

  if (t < 0.22) {                                   // the pounce
    const k = t / 0.22;
    p.x = lerp(s.x0, head.x, k) - p.w / 2;
    p.y = lerp(s.y0, head.y, k) - Math.sin(k * Math.PI) * 10 - p.h / 2;
    p.mouth = 1;
  } else if (t < 2.3) {                             // latched onto the face
    once('hit', () => {
      FX.stop(0.25); FX.shake(0.75); FX.white = 0.5; FX.ca = 1;
      Sfx.play('thud'); Sfx.play('scream'); Sfx.play('crunch');
      FX.burst(head.x, head.y, { n: 40, col: COL.blood, spd: 4, spread: Math.PI, wall: 0.03 });
      UI.radio(e.kind === 'agent' ? '[HALE] GET IT OFF- GET IT OF-' : '[TEAM 2] AAGH- IT\'S ON ME-', 0.1);
    });
    pose.flail = 1; pose.jx = rand(-1, 1); pose.gore = (t - 0.22) / 2;
    e.x -= e.face * 0.12;
    p.x = head.x - p.w / 2 + rand(-1, 1); p.y = head.y - p.h / 2 + rand(-1, 1);
    p.mouth = 1;
    const beat = Math.floor((t - 0.22) / 0.33);
    once('b' + beat, () => {
      FX.stop(0.05); FX.shake(0.25);
      Sfx.play(beat % 2 ? 'crunch' : 'wet');
      FX.burst(head.x, head.y + 4, { n: 14, col: COL.blood, spd: 3.5, ang: -Math.PI / 2 + e.face * 0.6, spread: 0.9, wall: 0.04 });
    });
    if (t > 1.1) UI.say('INSIDE.', '');
  } else if (t < 2.9) {                             // it pushes in through the mouth
    once('enter', () => { Sfx.play('gurgle'); FX.ca = 1; });
    const k = (t - 2.3) / 0.6;
    pose.headTilt = -0.4 * k; pose.jx = rand(-1.5, 1.5); pose.gore = 1;
    p.scale = Math.max(0.05, 1 - k);
    p.x = head.x - p.w / 2 + e.face * 2 * k; p.y = head.y - p.h / 2 + 3 * k;
    if (k > 0.95) p.visible = false;
  } else if (t < 4.2) {                             // the body fights it
    p.visible = false;
    pose.kneel = 1; pose.jx = rand(-2.5, 2.5); pose.jy = rand(-1, 1); pose.gore = 1; pose.headTilt = rand(-0.8, 0.8);
    FX.ca = Math.max(FX.ca, 0.6);
    const beat = Math.floor((t - 2.9) / 0.18);
    once('c' + beat, () => { Sfx.play(Math.random() < 0.5 ? 'crack' : 'crunch'); FX.shake(0.12); if (Math.random() < 0.5) FX.burst(e.x + e.face * 4, e.y - 24, { n: 6, col: COL.blood, spd: 2, ang: -Math.PI / 2 + e.face, spread: 0.6 }); });
  } else if (t < 5.4) {                             // collapse, stillness
    const k = Math.min(1, (t - 4.2) / 0.25);
    pose.rot = -e.face * Math.PI / 2 * easeOut(k); pose.gore = 1;
    once('fall', () => { Sfx.play('thud'); FX.shake(0.4); FX.burst(e.x, e.y - 4, { n: 20, col: COL.blood, spd: 2, ang: -Math.PI / 2, spread: 1.4 }); UI.clear(); });
    once('hb1', () => setTimeout(() => Sfx.play('heartbeat'), 500));
    once('hb2', () => setTimeout(() => Sfx.play('heartbeat'), 1100));
  } else if (t < 6.8) {                             // it gets up. wrong.
    const k = (t - 5.4) / 1.4;
    const q = Math.floor(k * 7) / 7;               // jerky, stop-motion rise
    once('r' + Math.floor(k * 7), () => { Sfx.play('crack'); FX.shake(0.08); });
    pose.rot = -e.face * Math.PI / 2 * (1 - q); pose.gore = 1; pose.host = q; pose.headTilt = 0.9 * q;
  } else if (t < 8.0) {                             // the reveal
    once('roar', () => { Sfx.play('roar'); FX.shake(0.9); FX.stop(0.18); FX.ca = 1.2; FX.red = 0.5; UI.say('HOST.', ''); });
    const k = (t - 6.8) / 1.2;
    pose.host = 1; pose.gore = 1; pose.headTilt = 0.9 + Math.sin(t * 40) * 0.05;
    pose.ribs = k < 0.3 ? k / 0.3 : Math.max(0.35, 1 - (k - 0.3));
    pose.jx = k < 0.4 ? rand(-1, 1) : 0;
  } else {
    pose.host = 1; pose.gore = 1; pose.headTilt = 0.9; pose.ribs = 0.35;
    once('radio', () => {
      UI.radio(e.kind === 'agent' ? '[CTRL] Hale? Hale, respond.' : '[CTRL] Team 2, report.', 0.2);
      UI.radio(e.kind === 'agent' ? '[CTRL] ...Hale\'s badge just opened the Sector 4 door.' : '[CTRL] ...why is his badge opening Sector 4?', 2.2);
    });
    if (t > 8.6 && t < 10.2) { e.face = 1; e.moving = true; e.x += 0.25; e.walk += 0.08; }
    if (t > 10.2) {
      G.enemies = G.enemies.filter(o => o !== e);
      G.seq = null; UI.clear();
      startHost(e.x, 1, 6);
    }
  }
}

// ------------------------------------------------------------------
function update(dt) {
  Tut1.beginStep();
  updateStep(dt);
  if (G.level === 1) { Tut1.update(dt); Tut1.endStep(dt); }
}
function updateStep(dt) {
  G.time += dt;
  UI.marks.length = 0;
  Level.updateLamps(dt, G.time);
  UI.update(dt);
  if (UI.intro) return;            // the story card pauses the world: nothing moves, nothing can be played behind it
  FX.update(dt);

  // ambient drips from the ceiling
  if (Math.random() < 0.08) {
    const x = G.camX + Math.random() * VW;
    const y = Math.random() < 0.6 ? 161 : 65;
    if (!Level.solidPx(x, y + 2) && Level.solidPx(x, y - 3)) {
      FX.parts.push({ x, y, vx: 0, vy: 0, g: 0.15, life: 2, col: '#6e8a8c', size: 1, stain: false, wall: 0, kind: 'drip', bounce: 0 });
    }
  }

  if (G.state === 'seq') { updateSeq(dt); return; }
  if (G.state === 'exec') { updateExec(dt); for (const e of G.enemies) if (e !== G.exec?.e) e.update(dt, G.player, G); return; }
  if (G.state === 'mutate') { updateMutation(dt); G.form = G.player.form; return; }
  if (G.state === 'launch') { updateLaunch(dt); return; }
  if (G.state === 'crash') { updateCrashCut(dt); return; }
  if (G.state === 'armGet') { updateArmGet(dt); return; }
  if (G.state === 'larmGet') { updateLarmGet(dt); return; }
  if (G.state === 'mtake') { updateTake(dt); for (const e of G.enemies) if (e !== G.crash.take?.e) e.update(dt, G.player, G); return; }
  if (G.state === 'mfeed') { updateMineFeed(dt); for (const e of G.enemies) e.update(dt, G.player, G); return; }
  if (G.state === 'end') {
    G.endT += dt;
    if (Input.hit('restart')) { if (G.flags.l3done) startLevel3(); else if (G.flags.l2done) startLevel2(); else { newGame(); G.state = 'play'; } }
    else if (G.flags.l2done && G.endT > 1.5 && Input.hit('cont')) startLevel3();
    return;
  }
  if (G.state === 'dead') { G.deadT += dt; if (G.deadT > 1.8) respawn(); return; }
  if (G.state !== 'play') return;

  const p = G.player;
  if (G.level === 2) { updateCrash(dt); return; }
  if (G.level === 3) { updateMine(dt); return; }
  if (G.form !== 'spore') { updateHostPlay(dt); return; }
  G.hunt = findHunt();
  if (G.hunt && !G.hunt.blocked && (Input.hit('hunt') || Input.hit('jump'))) {
    Input.consume('jump'); startPossession(G.hunt); return;
  }
  p.mouth = G.hunt ? approach(p.mouth, 1, 0.08) : approach(p.mouth, 0, 0.05);
  p.update(dt);
  for (const e of G.enemies) e.update(dt, p, G);

  let lit = Level.lightAt(p.cx, p.cy);
  for (const e of G.enemies) if (e.inCone(p.cx, p.cy)) lit = 1;
  G.exposure = lit;

  updateTutorial();
  updateStoryTriggers();

  if (p.hp <= 0) {
    G.state = 'dead'; G.deadT = 0;
    FX.burst(p.cx, p.cy, { n: 50, col: COL.goo, spd: 4, wall: 0.03 });
    FX.burst(p.cx, p.cy, { n: 8, col: ['#4e3f58', '#2f2538'], spd: 3, size: [2, 3], kind: 'gib', bounce: 1 });
    FX.shake(0.7); FX.stop(0.2); Sfx.play('screech'); Sfx.play('wet');
    p.visible = false; UI.clear();
  }
}

function updateHostPlay(dt) {
  const p = G.player;
  G.form = p.form;
  if (Input.hit('hunt') && !actsInteract() && !Secrets.interact()) tryGrab();
  if (G.state !== 'play') return;
  updateFeed(dt);
  p.update(dt);
  if (p.state === 'dodge') G.flags.dodged = true;
  for (const e of G.enemies) e.update(dt, p, G);
  G.exposure = playerLight();   // v0.5: light is live in every form (was always 0 after the spore)
  // one calm-moment tip the first time the body stands in the dark (replaces the old pop-up card)
  if (!G.flags.darkTip && inDark() && !G.enemies.some(e => e.alive && e.state === 'alert') && !UI.instinct) {
    G.flags.darkTip = true; UI.say('THE DARK HIDES YOU.', 'in the dark you hit harder and they notice you later');
  }
  G.feedCd = Math.max(0, G.feedCd - dt);
  hostCombat();
  if (p.form === 'host' && !G.flags.cleared) updateHostTutorial(); else actsTutorial();
  updateAmbush(dt);
  updateActs(dt);
  Secrets.update(dt);
  tut1Logic(dt);
  if (!G.flags.hostIntro) {
    G.flags.hostIntro = true;
    UI.radio('[CTRL] Hale, you are NOT cleared for Sector 4. Hale?', 2);
  }
  if (p.hp <= 0) {
    G.state = 'dead'; G.deadT = 0;
    FX.burst(p.cx, p.cy, { n: 60, col: COL.blood.concat(COL.goo), spd: 4, wall: 0.03 });
    FX.burst(p.cx, p.cy - 10, { n: 10, col: ['#4e3f58', '#2f2538', '#15171b'], spd: 3, size: [2, 3], kind: 'gib', bounce: 1 });
    FX.shake(0.8); FX.stop(0.25); Sfx.play('screech'); Sfx.play('hitHeavy');
    p.visible = false; UI.clear();
  }
}

// What to do next, shown under the HP bar in every form. why = one dim line the first time it appears.
function currentObjective() {
  if (G.level === 2) return crashObjective();
  if (G.level === 3) return mineObjective();
  const p = G.player, f = G.flags, R = Level.REG;
  if (G.form === 'spore') {
    if (p.x < R.cell.x1 && p.y > R.cell.y0) return { text: 'GET OUT OF THE CAGE', why: 'They cut you open at dawn.' };
    return { text: 'REACH THE LAB. TAKE OVER A HUMAN (E)', why: 'A spore is too weak. Wear a body.' };
  }
  if (G.form === 'host') {
    if (!f.cleared) return { text: 'BREAK OUT OF THE SECURITY WING', why: 'They sealed the doors behind you.' };
    if (!ACT.stone.taken) return { text: f.archEnter ? 'TAKE THE CHOIR STONE (E)' : 'FIND THE XENO-ARCHIVE', why: 'Something in there is calling you.' };
  }
  if (G.form === 'choir' || (G.form === 'host' && ACT.stone.taken)) {
    if (!f.surgEnter) return { text: 'CROSS THE CONTAINMENT WING', why: 'The Hollow Heart is in the surgical theatre.' };
    return { text: 'TAKE THE HOLLOW HEART (E)', why: 'It will finish what the Stone started.' };
  }
  if (G.boss && !G.boss.dead) return { text: 'KILL THE JUGGERNAUT', why: 'It guards the launch bay.' };
  if (f.launchOpen) return { text: 'GET IN THE SHIP (E)', why: 'It can take you home.' };
  return { text: 'CROSS HANGAR 2', why: 'There is a ship at the far end.' };
}

function updateCamera() {
  const p = G.player;
  let tx, ty;
  if (G.state === 'seq' && G.seq) { tx = G.seq.e.x - VW / 2; ty = G.seq.e.y - 50 - VH / 2; }
  else if (G.state === 'exec' && G.exec) { tx = G.exec.e.x - VW / 2; ty = p.cy - VH / 2; }
  else if (G.state === 'launch') { tx = ACT.ship.x - VW / 2; ty = ACT.ship.y - ACT.ship.lift - VH / 2 + 20; }
  else if (G.state === 'mutate') { tx = p.cx - VW / 2; ty = p.cy - VH / 2; }
  else { tx = p.cx - VW / 2 + p.face * (G.form === 'spore' ? 40 : G.form === 'abom' ? 60 : 50); ty = p.cy - VH / 2 - (G.form === 'abom' ? 10 : 0); }
  G.camX = lerp(G.camX, clamp(tx, 0, Level.span() - VW), 0.08);
  G.camY = lerp(G.camY, clamp(ty, 0, Level.H * TILE - VH), 0.08);
}

// ------------------------------------------------------------------
function conePath(c, ox, oy, pts) {
  c.beginPath(); c.moveTo(ox, oy);
  for (const [x, y] of pts) c.lineTo(x, y);
  c.closePath();
}

function renderWorld() {
  const sh = FX.shakeOffset(G.time);
  const cx = Math.round(clamp(G.camX + sh.x, 0, Level.span() - VW));
  const cy = Math.round(clamp(G.camY + sh.y, 0, Level.H * TILE - VH));
  const p = G.player;

  if (G.level >= 2) drawCrashSky(ctx, cx);
  ctx.drawImage(Level.canvas, cx, cy, VW, VH, 0, 0, VW, VH);
  ctx.drawImage(Level.decals, cx, cy, VW, VH, 0, 0, VW, VH);
  Level.drawDynamic(ctx, cx, cy);
  if (G.level === 2) drawCrashWorld(ctx, cx, cy); else if (G.level === 3) drawMineWorld(ctx, cx, cy); else { drawActs(ctx, cx, cy); Secrets.drawWorld(ctx, cx, cy); drawTut1World(ctx, cx, cy); }
  cctx.clearRect(0, 0, VW, VH);
  for (const e of G.enemies) e.draw(cctx, cx, cy);
  if (G.boss) G.boss.draw(cctx, cx, cy);
  if (G.exec && G.exec.pilot) drawPilot(cctx, G.exec.pilot, cx, cy);
  p.draw(cctx, cx, cy, false);
  if (G.level === 3) drawMineArm(cctx, cx, cy);
  ctx.drawImage(chars, 0, 0);
  FX.drawParticles(ctx, cx, cy);

  // --- darkness with holes cut by lights ---
  lctx.globalCompositeOperation = 'source-over';
  lctx.clearRect(0, 0, VW, VH);
  lctx.fillStyle = `rgba(2,3,5,${Level.darkAt(G.camX + VW / 2)})`;
  lctx.fillRect(0, 0, VW, VH);
  lctx.globalCompositeOperation = 'destination-out';
  const hole = (x, y, r, i) => {
    const g = lctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, `rgba(0,0,0,${i})`); g.addColorStop(1, 'rgba(0,0,0,0)');
    lctx.fillStyle = g; lctx.fillRect(x - r, y - r, r * 2, r * 2);
  };
  const lightsOnScreen = Level.lamps.filter(l => l.on && l.x - cx > -l.r && l.x - cx < VW + l.r);
  for (const l of lightsOnScreen) hole(l.x - cx, l.y - cy, l.r, Math.min(1, l.i * 1.1));
  for (const f of FX.flashes) hole(f.x - cx, f.y - cy, f.r, f.i * (f.t / f.max));
  if (p.visible) hole(p.cx - cx, p.cy - cy, 70, 0.35);
  const cones = [];
  for (const e of G.enemies) {
    if (!e.flashlight) continue;
    const wx = e.x + e.face * 18, wy = e.chestY, a = e.coneAngle();
    const ox = wx - cx, oy = wy - cy;
    if (ox < -AI.CONE_R || ox > VW + AI.CONE_R) continue;
    // Raycast the beam so it stops at walls and floors.
    const pts = [];
    for (let i = 0; i <= 16; i++) {
      const aa = a - AI.CONE_HALF + (i / 16) * AI.CONE_HALF * 2;
      let d = 0;
      while (d < AI.CONE_R && !Level.solidPx(wx + Math.cos(aa) * d, wy + Math.sin(aa) * d)) d += 3;
      pts.push([ox + Math.cos(aa) * d, oy + Math.sin(aa) * d]);
    }
    cones.push({ ox, oy, a, pts });
    const g = lctx.createRadialGradient(ox, oy, 0, ox, oy, AI.CONE_R);
    g.addColorStop(0, 'rgba(0,0,0,0.95)'); g.addColorStop(1, 'rgba(0,0,0,0)');
    lctx.fillStyle = g;
    conePath(lctx, ox, oy, pts); lctx.fill();
  }
  ctx.drawImage(dark, 0, 0);
  ctx.globalAlpha = 0.32; ctx.drawImage(chars, 0, 0); ctx.globalAlpha = 1;

  // --- emissive layer & colored glow ---
  ctx.drawImage(Level.emissive, cx, cy, VW, VH, 0, 0, VW, VH);
  ctx.globalCompositeOperation = 'lighter';
  for (const l of lightsOnScreen) {
    const x = l.x - cx, y = l.y - cy, r = l.r * 0.9;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, `rgba(${l.rgb},${0.22 * l.i})`); g.addColorStop(1, `rgba(${l.rgb},0)`);
    ctx.fillStyle = g; ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }
  for (const c of cones) {
    const g = ctx.createRadialGradient(c.ox, c.oy, 0, c.ox, c.oy, AI.CONE_R);
    g.addColorStop(0, 'rgba(255,240,200,0.28)'); g.addColorStop(1, 'rgba(255,240,200,0)');
    ctx.fillStyle = g;
    conePath(ctx, c.ox, c.oy, c.pts); ctx.fill();
    // dust in the beam
    ctx.save(); conePath(ctx, c.ox, c.oy, c.pts); ctx.clip();
    ctx.fillStyle = 'rgba(255,240,200,0.5)';
    for (let i = 0; i < 6; i++) {
      const d = ((G.time * 9 + i * 29) % AI.CONE_R), aa = c.a + Math.sin(i * 7.3 + G.time * 0.5) * AI.CONE_HALF * 0.8;
      ctx.fillRect(Math.round(c.ox + Math.cos(aa) * d), Math.round(c.oy + Math.sin(aa) * d), 1, 1);
    }
    ctx.restore();
  }
  for (const f of FX.flashes) {
    const x = f.x - cx, y = f.y - cy, a = f.t / f.max;
    const g = ctx.createRadialGradient(x, y, 0, x, y, f.r * 0.6);
    g.addColorStop(0, `rgba(${f.col},${0.7 * a})`); g.addColorStop(1, `rgba(${f.col},0)`);
    ctx.fillStyle = g; ctx.fillRect(x - f.r, y - f.r, f.r * 2, f.r * 2);
  }
  if (p.visible) {
    const g = ctx.createRadialGradient(p.cx - cx, p.cy - cy, 0, p.cx - cx, p.cy - cy, 22);
    g.addColorStop(0, `rgba(${COL.alienRGB},0.16)`); g.addColorStop(1, `rgba(${COL.alienRGB},0)`);
    ctx.fillStyle = g; ctx.fillRect(p.cx - cx - 22, p.cy - cy - 22, 44, 44);
  }
  FX.drawGlow(ctx, cx, cy);
  if (G.level === 2) drawCrashGlow(ctx, cx, cy); else if (G.level === 3) drawMineGlow(ctx, cx, cy); else drawActsGlow(ctx, cx, cy);
  ctx.globalCompositeOperation = 'source-over';
  p.draw(ctx, cx, cy, true);  // veins glow through the dark

  // --- tracers, aim lasers, suspicion meters ---
  for (const t of FX.tracers) {
    ctx.strokeStyle = 'rgba(255,230,160,0.9)'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(t.x0 - cx, t.y0 - cy); ctx.lineTo(t.x1 - cx, t.y1 - cy); ctx.stroke();
  }
  for (const e of G.enemies) {
    if (!e.active) continue;
    const x = Math.round(e.x - cx), y = Math.round(e.y - cy) + (e.kind === 'dog' ? 30 : 0);
    // "broken" marker: this one can be taken (execution)
    if (G.form !== 'spore' && G.state === 'play' && e.state !== 'patrol' && e.state !== 'idle' && executable(e) && Math.abs(e.x - p.cx) < 80) {
      const pulse = 0.5 + 0.5 * Math.sin(G.time * 12);
      ctx.strokeStyle = `rgba(${COL.alienRGB},${0.5 + 0.5 * pulse})`; ctx.lineWidth = 1;
      ctx.strokeRect(x - 12 - pulse, y - 66 - pulse, 24 + pulse * 2, 68 + pulse * 2);
    }
    if (e.state === 'flee') { ctx.fillStyle = '#9ad0ff'; ctx.fillRect(x - 1, y - 60, 2, 2); ctx.fillRect(x - 4, y - 57, 2, 2); ctx.fillRect(x + 2, y - 57, 2, 2); continue; }
    if (e.state === 'alert' && e.seen > 0 && e.aim > 0.05) {
      const m = e.muzzle();
      ctx.strokeStyle = `rgba(255,30,30,${0.35 + 0.5 * Math.min(1, e.aim / 0.6)})`;
      ctx.beginPath(); ctx.moveTo(m.x - cx, m.y - cy); ctx.lineTo(p.cx - cx, p.cy - cy); ctx.stroke();
    }
    if (e.state === 'alert') {
      ctx.fillStyle = '#ff3030'; ctx.fillRect(x - 1, y - 60, 2, 7); ctx.fillRect(x - 1, y - 51, 2, 2);
    } else if (e.sus > 0.03) {
      ctx.fillStyle = 'rgba(0,0,0,0.7)'; ctx.fillRect(x - 9, y - 56, 18, 4);
      ctx.fillStyle = e.sus > AI.SUSPECT ? '#ff8a2a' : '#d8d35a';
      ctx.fillRect(x - 8, y - 55, Math.round(16 * e.sus), 2);
    }
  }

  const b = G.boss;
  if (b && b.broken && !b.dead && G.state === 'play') {
    const pulse = 0.5 + 0.5 * Math.sin(G.time * 12), x = Math.round(b.x - cx), y = Math.round(b.y - cy);
    ctx.strokeStyle = `rgba(${COL.alienRGB},${0.5 + 0.5 * pulse})`; ctx.lineWidth = 1;
    ctx.strokeRect(x - 24 - pulse, y - 98 - pulse, 48 + pulse * 2, 100 + pulse * 2);
  }

  // red alarm wash
  if (FX.alarmT > 0) {
    ctx.fillStyle = `rgba(255,0,0,${0.08 * Math.max(0, Math.sin(G.time * 8))})`;
    ctx.fillRect(0, 0, VW, VH);
  }
}

// The Juggernaut's pilot, dragged out of the suit during the final execution.
function drawPilot(c, q, cx, cy) {
  c.globalAlpha = q.a ?? 1;
  drawHuman(c, { kind: 'guard', face: -G.player.face, t: G.time, walk: 0, moving: false, armed: false, weapon: 'none' }, q.x - cx, q.y - cy, { flail: 1, rot: q.rot, gore: 1, jx: rand(-1, 1) });
  c.globalAlpha = 1;
}

function renderTitle() {
  G.camX = 0; G.camY = 0;
  renderWorld();
  ctx.fillStyle = 'rgba(0,0,0,0.72)'; ctx.fillRect(0, 0, VW, VH);
}

function present() {
  sctx.setTransform(1, 0, 0, 1, 0, 0);
  sctx.imageSmoothingEnabled = false;
  sctx.fillStyle = '#000'; sctx.fillRect(0, 0, screen.width, screen.height);
  const z = 1 + FX.zoom;
  const sw = VW / z, sh = VH / z;
  let fx = VW / 2, fy = VH / 2;
  if (G.seq && G.state === 'seq') { fx = G.seq.e.x - G.camX; fy = G.seq.e.y - 30 - G.camY; }
  else if (G.exec && G.state === 'exec') { fx = (G.exec.e.x + G.player.cx) / 2 - G.camX; fy = G.exec.e.y - (G.form === 'abom' ? 44 : 34) - G.camY; }
  else if (G.state === 'mutate') { fx = G.player.cx - G.camX; fy = G.player.cy - 10 - G.camY; }
  const sx = clamp(fx - sw / 2, 0, VW - sw), sy = clamp(fy - sh / 2, 0, VH - sh);
  sctx.drawImage(view, sx, sy, sw, sh, OX, OY, VW * K, VH * K);
  const ca = FX.ca * TUNE.caScale;
  if (ca > 0.02) {
    sctx.globalCompositeOperation = 'lighter';
    sctx.globalAlpha = 0.22 * Math.min(1, ca);
    const o = 3 * K * Math.min(1, ca);
    sctx.drawImage(view, sx, sy, sw, sh, OX + o, OY, VW * K, VH * K);
    sctx.drawImage(view, sx, sy, sw, sh, OX - o, OY + o * 0.3, VW * K, VH * K);
    sctx.globalAlpha = 1; sctx.globalCompositeOperation = 'source-over';
  }
  // grain, scanlines, vignette: one pre-baked layer (a random one of 4, so the grain still flickers)
  sctx.drawImage(overlays[(Math.random() * overlays.length) | 0], 0, 0);
  // letterbox bars during the sequence
  if (G.state === 'seq' || G.state === 'mutate' || G.state === 'launch') {
    const st = G.seq ? G.seq.t : G.mut ? G.mut.t : G.launch ? G.launch.t : 1;
    const b = Math.min(1, st * 2) * 28 * K;
    sctx.fillStyle = '#000'; sctx.fillRect(OX, OY, VW * K, b); sctx.fillRect(OX, OY + VH * K - b, VW * K, b);
  }
  const red = Math.min(0.5, FX.red) * TUNE.redScale;
  if (red > 0) { sctx.fillStyle = `rgba(150,0,0,${red * 0.5})`; sctx.fillRect(OX, OY, VW * K, VH * K); }
  const wa = Math.max(FX.white * 0.6 * TUNE.flashScale, Math.min(1, FX.blind));
  if (wa > 0) { sctx.fillStyle = `rgba(255,255,255,${wa})`; sctx.fillRect(OX, OY, VW * K, VH * K); }
}

function drawTitleText() {
  const s = sctx, k = K, cx = OX + VW * K / 2;
  s.save(); s.textAlign = 'center'; s.textBaseline = 'middle';
  const flick = Math.random() < 0.015 ? 0.5 : 1;   // was 6% at 0.3: too much flashing
  s.globalAlpha = flick;
  s.shadowColor = `rgba(${COL.alienRGB},0.9)`; s.shadowBlur = 18 * k;
  s.fillStyle = COL.alien; s.font = `bold ${Math.round(46 * k)}px "Courier New", monospace`;
  s.fillText('SPECIMEN', cx + rand(-1, 1) * k, OY + 120 * k);
  s.shadowBlur = 0; s.globalAlpha = 1;
  s.fillStyle = '#9aa58a'; s.font = `bold ${Math.round(10 * k)}px "Courier New", monospace`;
  s.fillText('D E E P   S T O R A G E', cx, OY + 152 * k);
  s.fillStyle = '#6d7663'; s.font = `${Math.round(7 * k)}px "Courier New", monospace`;
  s.fillText(`prototype ${TUNE.version} - the full escape, about 15 minutes`, cx, OY + 340 * k);
  if (Math.floor(G.time * 2) % 2 === 0) {
    s.fillStyle = '#d8e0c0'; s.font = `bold ${Math.round(9 * k)}px "Courier New", monospace`;
    s.fillText('PRESS ANY KEY', cx, OY + 210 * k);
  }
  s.restore();
}

function drawEndScreen() {
  const s = sctx, k = K, cx = OX + VW * K / 2, a = Math.min(1, G.endT / 1.5);
  s.fillStyle = `rgba(0,0,0,${a})`; s.fillRect(OX, OY, VW * K, VH * K);
  if (G.endT < 1.2) return;
  s.save(); s.textAlign = 'center'; s.textBaseline = 'middle';
  s.globalAlpha = Math.min(1, (G.endT - 1.2) / 1);
  s.shadowColor = `rgba(${COL.alienRGB},0.9)`; s.shadowBlur = 14 * k;
  if (G.flags.l3done) { drawLevel3End(s, k, cx); s.restore(); return; }
  if (G.flags.l2done) { drawLevel2End(s, k, cx); s.restore(); return; }
  if (G.flags.escaped) {
    const f = G.flags, mins = Math.floor(G.time / 60), secs = Math.floor(G.time % 60);
    s.fillStyle = COL.alien; s.font = `bold ${Math.round(26 * k)}px "Courier New", monospace`;
    s.fillText('SPECIMEN 09 HAS LEFT EARTH.', cx + rand(-0.6, 0.6) * k, OY + 120 * k);
    s.shadowBlur = 0;
    s.fillStyle = '#9aa58a'; s.font = `${Math.round(8 * k)}px "Courier New", monospace`;
    s.fillText(`time  ${mins}:${String(secs).padStart(2, '0')}     killed  ${f.kills || 0}     taken  ${f.execCount || 0}`, cx, OY + 160 * k);
    if (G.endT > 4) {
      s.fillStyle = '#6d7663';
      s.fillText('[CTRL] ...Facility log, final entry. Sector 7 is gone. The sky above Nevada is singing.', cx, OY + 196 * k);
    }
    s.fillStyle = '#d8e0c0';
    s.fillText('End of the prototype. Thank you for playing.   Press R to play again', cx, OY + 250 * k);
    s.restore();
    return;
  }
  s.fillStyle = COL.alien; s.font = `bold ${Math.round(30 * k)}px "Courier New", monospace`;
  s.fillText(G.form === 'host' ? 'IT IS SINGING.' : 'HOST ACQUIRED.', cx + rand(-0.6, 0.6) * k, OY + 140 * k);
  s.shadowBlur = 0;
  s.fillStyle = '#9aa58a'; s.font = `${Math.round(8 * k)}px "Courier New", monospace`;
  s.fillText(G.form === 'host' ? 'End of the M2 prototype. The Xeno-Archive is open.' : 'End of the M1 prototype.', cx, OY + 180 * k);
  s.fillText(G.form === 'host' ? 'Next: the first artifact, and what it does to you.' : 'Next: fighting in the host body.', cx, OY + 194 * k);
  s.fillStyle = '#d8e0c0';
  s.fillText('Press R to play again', cx, OY + 240 * k);
  s.restore();
}

// ------------------------------------------------------------------
let acc = 0, lastT = performance.now();
function frame(now) {
  let el = clamp((now - lastT) / 1000, 0, 0.1); lastT = now;

  if (G.state === 'title') {
    G.time += el;
    Level.updateLamps(el, G.time);
    if (Input.anyHit()) {
      Sfx.init(); Sfx.startDrone();
      G.state = 'play';
      const h = location.hash.slice(1);
      if (h === 'crash') startCrashCut();                                             // dev: the shoot-down cutscene, then Level 2
      else if (h === 'level3' || (Input.hit('cont') && loadSave().reached >= 3)) startLevel3();   // C on the title = continue (furthest level)
      else if (h === 'level2' || (Input.hit('cont') && loadSave().reached >= 2) || (Input.hit('lvl2') && loadSave().reached >= 3)) startLevel2();
      else if (location.hash.length > 1 && location.hash !== '#host' && devStart(location.hash.slice(1))) { /* dev shortcut */ }
      else if (location.hash === '#host') {           // dev shortcut: skip straight to the host section
        G.enemies = G.enemies.filter(e => e.name !== 'Hale');
        startHost(140 * 16, 1, 6);
      } else {
        // v0.6 story intro (playtest: "the game starts out of nowhere")
        UI.showIntro(['Its ship came down in the desert. Something small survived.', 'They locked it in Cell 09, and parked its ship in the bay below.', 'Tonight its cage cracked. Get out. Get home.']);
      }
      Input.endStep();
    }
    renderTitle(); present(); drawTitleText();
    if (loadSave().reached >= 2) drawContinueLine();
    requestAnimationFrame(frame); return;
  }

  if (FX.hitstop > 0) { FX.hitstop -= el; el = 0; }
  if (Tut1.slowT > 0) { Tut1.slowT -= el; el *= TUNE.tut.slowmo; }
  acc += el;
  let steps = 0;
  while (acc >= DT && steps < 5) { update(DT); Input.endStep(); acc -= DT; steps++; }
  updateCamera();
  if (G.state === 'crash') { drawCrashCut(ctx); present(); drawCrashCutText(); requestAnimationFrame(frame); return; }
  renderWorld(); present();
  if (G.state === 'end') drawEndScreen();
  else UI.draw(sctx, K, OX, OY, { objective: G.state === 'play' || G.state === 'dead' ? currentObjective() : null, player: G.player, time: G.time, exposure: G.exposure, feedCd: G.feedCd, camX: G.camX, camY: G.camY, form: G.form, enemies: G.boss ? G.enemies.concat([G.boss]) : G.enemies, boss: G.boss, unmasked: G.enemies.some(e => e.alive && e.state === 'alert') });
  if (G.state !== 'end' && G.level === 1) Tut1.draw(sctx, K, OX, OY);
  if (G.state === 'dead') {
    sctx.fillStyle = `rgba(0,0,0,${Math.min(1, G.deadT / 1.4)})`; sctx.fillRect(OX, OY, VW * K, VH * K);
  }
  requestAnimationFrame(frame);
}

resize();
Level.build();
spawnEnemies();
requestAnimationFrame(frame);
