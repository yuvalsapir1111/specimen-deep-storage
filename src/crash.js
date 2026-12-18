'use strict';
// v0.7 Part 2. The ship is shot down on its way out, the body is torn apart, and the specimen is a spore again.
// Level 2 "Crash Site": a night canyon in the desert. No arms = no attacks. Hide in the dark, stay out of the
// searchlights, ride a crew member through the floodlit recovery camp, and take the right arm back from the truck.
// Possessing someone only hides you: you can't attack from inside a host (Omer 16.12).

const CR = {
  END: 258,                                   // last open column; a cliff closes the canyon after it
  START: { x: 24 * TILE, y: 288 - 12 },
  CPS: [50, 108, 172, 214],                   // checkpoint columns (zones 2..5)
  ARM_X: 249 * TILE + 8,                      // the crate on the truck
  SEARCH: [{ c: 96, a: 66, b: 104, spd: 0.55 }, { c: 205, a: 181, b: 211, spd: 0.75 }],
  CAMP: [126, 142, 158],                      // floodlight poles
  CREW_TALK: ['Any more pieces out there?', 'Long night, huh.', 'Stay away from that wreck.', 'You look pale.', 'Coffee\'s by the tents.'],
};

// ---------- saving (localStorage) ----------
const SAVE_KEY = 'specimen.save.v1';
function loadSave() { try { return JSON.parse(localStorage.getItem(SAVE_KEY)) || {}; } catch (e) { return {}; } }
// A respawn point that is never inside rock (Omri 16.12: you respawned in a wall in Level 2).
function safeX(x0) {
  for (let k = 0; k < 14; k++) for (const d of [k, -k]) { const x = x0 + d * TILE; if (!Level.solidPx(x + 1, 280) && !Level.solidPx(x + 11, 280) && !Level.solidPx(x + 6, 270)) return x; }
  return x0;
}
function writeSave(o) { try { localStorage.setItem(SAVE_KEY, JSON.stringify(Object.assign(loadSave(), o))); } catch (e) { /* private mode */ } }

// ---------- the map ----------
function crashLayout(L) {
  const { fill, addLamp, lamps } = L;
  fill(0, 0, L.W - 1, L.H - 1, T.EMPTY);
  fill(0, 18, L.W - 1, L.H - 1, T.SAND);           // the canyon floor (row 18, y = 288, same as the facility)
  fill(0, 0, 3, 17, T.CLIFF);                      // back wall behind the wreck
  fill(CR.END + 1, 0, L.W - 1, 17, T.CLIFF);       // the canyon ends
  // A: an arch of rock past the wreck. Climb the pillar, crawl under the slab, over the search team.
  fill(30, 11, 31, 17, T.CLIFF); fill(30, 10, 46, 11, T.CLIFF);
  // B: a mesa block, a low overhang, then the wall in front of the camp
  fill(56, 8, 62, 17, T.CLIFF); fill(57, 7, 61, 7, T.CLIFF);
  fill(66, 11, 80, 11, T.CLIFF);
  fill(106, 6, 109, 17, T.CLIFF);
  // C: the recovery camp is open and flat, and lit from end to end
  // D: the ridge wall, an overhang, a pillar
  fill(174, 6, 178, 17, T.CLIFF);
  fill(184, 10, 198, 11, T.CLIFF);
  fill(212, 12, 213, 17, T.CLIFF);
  // E: a long overhang above the truck
  fill(212, 9, 250, 10, T.CLIFF);                 // starts right over the pillar: jump from its top to cling under it

  // ---- lights ----
  addLamp(12 * 16, 250, 92, 0.75, '255,140,50', 'fire');     // the wreck still burns
  addLamp(19 * 16, 264, 60, 0.6, '255,110,40', 'fire');
  addLamp(9 * 16, 276, 44, 0.45, '182,255,58', 'goo');
  for (const s of CR.SEARCH) {
    addLamp(s.a * 16, 268, 62, 1, '235,240,255', 'search');
    Object.assign(lamps[lamps.length - 1], { a: s.a * 16, b: s.b * 16, spd: s.spd, ph: Math.random() * 6, tx: s.c * 16 + 8, ty: 120 });
  }
  for (const c of CR.CAMP) addLamp(c * 16 + 8, 172, 230, 0.85, '255,238,200', 'camp');
  addLamp(236 * 16, 268, 86, 0.7, '255,240,190', 'head');     // truck headlights, pointing back up the canyon
  addLamp(CR.ARM_X, 276, 34, 0.55, '182,255,58', 'part');      // the crate glows
}

// Background art baked into the level canvas (the sky is drawn live, with parallax, by drawCrashSky).
function crashPaint(g, e, info) {
  const rnd = mulberry(909);
  const R = (x, y, w, h, c, ctx = g) => { ctx.fillStyle = c; ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h)); };
  const text = (s, x, y, c, size = 7, ctx = g) => { ctx.fillStyle = c; ctx.font = `bold ${size}px monospace`; ctx.fillText(s, x, y); };
  const end = (CR.END + 1) * TILE;

  // canyon walls far behind (a band of dark rock over the horizon)
  g.fillStyle = '#120f12';
  g.beginPath(); g.moveTo(0, 288);
  for (let x = 0; x <= end; x += 24) g.lineTo(x, 196 + Math.sin(x * 0.004) * 22 + Math.sin(x * 0.017) * 9 + rnd() * 6);
  g.lineTo(end, 288); g.closePath(); g.fill();
  g.fillStyle = '#18131a';
  g.beginPath(); g.moveTo(0, 288);
  for (let x = 0; x <= end; x += 16) g.lineTo(x, 236 + Math.sin(x * 0.011 + 2) * 12 + rnd() * 5);
  g.lineTo(end, 288); g.closePath(); g.fill();
  // scrub and stones on the canyon floor
  for (let i = 0; i < 260; i++) {
    const x = rnd() * end, s = 1 + rnd() * 3;
    if (rnd() < 0.5) { g.strokeStyle = '#2a2a1c'; g.beginPath(); for (let k = 0; k < 4; k++) { g.moveTo(x, 288); g.lineTo(x + rand(-5, 5), 288 - 3 - rnd() * 6); } g.stroke(); }
    else R(x, 288 - s, s * 2, s, '#2a221c');
  }
  // tyre tracks in the sand are painted on the ground tiles below

  // ---- A: the wreck of the ship ----
  { const x0 = 5 * 16;
    g.fillStyle = '#0a0b0b';
    g.beginPath(); g.moveTo(x0, 288); g.quadraticCurveTo(x0 + 20, 214, x0 + 92, 206); g.quadraticCurveTo(x0 + 150, 200, x0 + 210, 250);
    g.lineTo(x0 + 236, 288); g.closePath(); g.fill();
    // torn ribs sticking out of the hull
    g.strokeStyle = '#1c1e1e'; g.lineWidth = 3;
    for (let k = 0; k < 7; k++) { const bx = x0 + 40 + k * 24; g.beginPath(); g.moveTo(bx, 230); g.quadraticCurveTo(bx + 6, 196 - rnd() * 20, bx + 14 + rnd() * 8, 186 - rnd() * 30); g.stroke(); }
    g.lineWidth = 1;
    // a broken half of the hull further left, nose in the sand
    g.fillStyle = '#0d0e0e'; g.beginPath(); g.moveTo(x0 - 30, 288); g.lineTo(x0 - 6, 246); g.lineTo(x0 + 20, 288); g.fill();
    // green goo leaking from the wreck (also on the emissive layer)
    for (let k = 0; k < 9; k++) { const gx = x0 + 30 + rnd() * 170, gw = 6 + rnd() * 20; R(gx, 284, gw, 4, '#2a4410'); R(gx, 285, gw, 2, 'rgba(182,255,58,0.5)', e); }
    R(x0 + 60, 222, 90, 1, 'rgba(182,255,58,0.35)', e); R(x0 + 70, 240, 70, 1, 'rgba(182,255,58,0.25)', e);
    // the crater
    g.fillStyle = '#1a1511'; g.beginPath(); g.ellipse(x0 + 118, 289, 170, 9, 0, Math.PI, 0); g.fill();
  }

  // ---- searchlight towers ----
  for (const s of CR.SEARCH) {
    const x = s.c * 16 + 8;
    g.strokeStyle = '#26282a'; g.lineWidth = 2;
    g.beginPath(); g.moveTo(x - 14, 288); g.lineTo(x - 4, 126); g.moveTo(x + 14, 288); g.lineTo(x + 4, 126); g.stroke();
    g.lineWidth = 1;
    for (let y = 140; y < 288; y += 18) { g.beginPath(); g.moveTo(x - 13 + (y - 140) * 0.06, y); g.lineTo(x + 13 - (y - 122) * 0.06, y + 18); g.stroke(); }
    R(x - 12, 120, 24, 6, '#2c2f31'); R(x - 12, 120, 24, 1, '#454a4c');
  }

  // ---- C: the recovery camp ----
  { const c0 = 112 * 16, c1 = 172 * 16;
    // fence posts and wire
    for (let x = c0; x < c1; x += 32) R(x, 256, 2, 32, '#2a2a26');
    g.strokeStyle = '#3a3a34'; for (const y of [262, 272]) { g.beginPath(); g.moveTo(c0, y); g.lineTo(c1, y); g.stroke(); }
    // tents
    for (const [c, w] of [[116, 70], [133, 90], [147, 70], [161, 60]]) {
      const x = c * 16;
      g.fillStyle = '#2d3324'; g.beginPath(); g.moveTo(x, 288); g.lineTo(x + w / 2, 236); g.lineTo(x + w, 288); g.fill();
      g.fillStyle = '#20251a'; g.beginPath(); g.moveTo(x + w / 2 - 6, 288); g.lineTo(x + w / 2, 262); g.lineTo(x + w / 2 + 6, 288); g.fill();
    }
    // floodlight poles
    for (const c of CR.CAMP) { const x = c * 16 + 8; R(x - 1, 172, 3, 116, '#2a2c2c'); R(x - 10, 166, 20, 7, '#33373a'); R(x - 8, 172, 16, 2, '#fff4dc', e); }
    // crates, generator, the sign
    const crate = (x, s) => { R(x, 288 - s, s * 1.4, s, '#3c4033'); R(x, 288 - s, s * 1.4, 1, '#5e6450'); };
    crate(128 * 16, 18); crate(129.5 * 16, 12); crate(152 * 16, 22); crate(168 * 16, 16);
    R(139 * 16, 270, 30, 18, '#32362e'); R(139 * 16 + 4, 274, 6, 4, 'rgba(255,80,40,0.8)', e);
    R(113 * 16, 228, 74, 16, '#4a1414'); text('RECOVERY SITE B', 113 * 16 + 4, 239, '#e8d8c0', 7);
    text('NO UNAUTHORIZED ENTRY', 113 * 16 + 2, 252, '#8a7a60', 5);
    // pieces of the ship under tarps
    g.fillStyle = '#0e0f0f'; g.beginPath(); g.moveTo(155 * 16, 288); g.quadraticCurveTo(157 * 16, 258, 160 * 16, 288); g.fill();
    R(156.5 * 16, 270, 8, 2, 'rgba(182,255,58,0.5)', e);
  }

  // ---- E: the truck ----
  { const x = 237 * 16;
    R(x, 246, 150, 30, '#2d3324'); R(x, 246, 150, 2, '#454c36');          // cargo bed with canvas cover
    g.fillStyle = '#262b1e'; g.beginPath(); g.moveTo(x, 246); g.quadraticCurveTo(x + 75, 214, x + 150, 246); g.fill();
    R(x - 34, 250, 36, 26, '#353b2a'); R(x - 30, 254, 14, 10, '#141812');   // cab and window
    for (const wx of [x - 18, x + 30, x + 120]) { g.fillStyle = '#0c0c0c'; g.beginPath(); g.arc(wx, 278, 10, 0, Math.PI * 2); g.fill(); g.fillStyle = '#2a2a2a'; g.beginPath(); g.arc(wx, 278, 4, 0, Math.PI * 2); g.fill(); }
    R(x - 36, 262, 4, 4, '#fff1c0', e);                                      // headlight
    text('XA-000 / BIO', x + 40, 266, '#8a8a70', 6);
  }
  // signs of the hunt: a burnt-out jeep in the canyon
  R(86 * 16, 268, 46, 14, '#232523'); R(86 * 16 + 6, 258, 22, 10, '#1b1d1b');
  g.fillStyle = '#0c0c0c'; for (const wx of [86 * 16 + 8, 86 * 16 + 38]) { g.beginPath(); g.arc(wx, 282, 6, 0, Math.PI * 2); g.fill(); }

  // ---- tiles ----
  for (let r = 0; r < info.H; r++) for (let c = 0; c <= CR.END + 2; c++) {
    const t = info.get(c, r); if (t !== T.SAND && t !== T.CLIFF) continue;
    const x = c * TILE, y = r * TILE;
    const up = info.get(c, r - 1) === T.EMPTY, dn = info.get(c, r + 1) === T.EMPTY;
    const lf = info.get(c - 1, r) === T.EMPTY, rt = info.get(c + 1, r) === T.EMPTY;
    if (t === T.SAND) {
      R(x, y, 16, 16, r === 18 ? '#2b231b' : '#1e1813');
      if (up) { R(x, y, 16, 2, '#4f412f'); R(x, y + 2, 16, 1, '#3a3024'); if (rnd() < 0.3) R(x + rnd() * 12, y + 4, 4, 1, '#3e3226'); }
      for (let k = 0; k < 3; k++) R(x + rnd() * 15, y + 3 + rnd() * 12, 1, 1, rnd() < 0.5 ? '#362b21' : '#171310');
    } else {
      R(x, y, 16, 16, '#2a201e');
      for (let k = 0; k < 2; k++) R(x + rnd() * 12, y + rnd() * 12, 3 + rnd() * 4, 2, rnd() < 0.5 ? '#332824' : '#1f1816');
      if (up) { R(x, y, 16, 2, '#5a463a'); R(x, y + 2, 16, 1, '#3d302a'); }
      if (dn) R(x, y + 14, 16, 2, '#140f0e');
      if (lf) R(x, y, 1, 16, '#4a3a31');
      if (rt) R(x + 15, y, 1, 16, '#160f0e');
      if (rnd() < 0.15) { g.strokeStyle = '#160f0e'; g.beginPath(); g.moveTo(x + rnd() * 16, y); g.lineTo(x + rnd() * 16, y + 16); g.stroke(); }
    }
  }
}

// ---------- the sky (live, parallax) ----------
let SKY = null;
function makeSky() {
  const rnd = mulberry(4242);
  const stars = [];
  for (let i = 0; i < 260; i++) stars.push({ x: rnd() * 2400, y: rnd() * 230, s: rnd() < 0.1 ? 2 : 1, a: 0.3 + rnd() * 0.7, tw: rnd() * 6 });
  const far = makeCanvas(1600, VH), fc = far.getContext('2d');
  fc.fillStyle = '#0d1020';
  fc.beginPath(); fc.moveTo(0, VH);
  for (let x = 0; x <= 1600; x += 20) {
    // flat-topped mesas
    const m = Math.sin(x * 0.006) > 0.35 ? 150 : 190 + Math.sin(x * 0.02) * 10;
    fc.lineTo(x, m + rnd() * 4);
  }
  fc.lineTo(1600, VH); fc.closePath(); fc.fill();
  return { stars, far };
}
function drawCrashSky(c, cx) {
  if (!SKY) SKY = makeSky();
  const g = c.createLinearGradient(0, 0, 0, 290);
  g.addColorStop(0, '#03050c'); g.addColorStop(0.7, '#0c1222'); g.addColorStop(1, '#1b1e2c');
  c.fillStyle = g; c.fillRect(0, 0, VW, VH);
  const t = G.time;
  for (const s of SKY.stars) {
    const x = ((s.x - cx * 0.04) % 2400 + 2400) % 2400;
    if (x > VW) continue;
    c.globalAlpha = s.a * (0.7 + 0.3 * Math.sin(t * 2 + s.tw));
    c.fillStyle = '#dfe6ff'; c.fillRect(Math.round(x), Math.round(s.y), s.s, s.s);
  }
  c.globalAlpha = 1;
  // the moon
  const mx = 470 - cx * 0.03, my = 58;
  c.fillStyle = '#d9dccc'; c.beginPath(); c.arc(mx, my, 20, 0, Math.PI * 2); c.fill();
  c.fillStyle = '#b8bba8'; c.beginPath(); c.arc(mx - 6, my - 4, 4, 0, Math.PI * 2); c.arc(mx + 7, my + 6, 3, 0, Math.PI * 2); c.fill();
  // far mesas
  const fx = -((cx * 0.18) % 1600);
  c.drawImage(SKY.far, Math.round(fx), 0); c.drawImage(SKY.far, Math.round(fx + 1600), 0);
}

// ---------- start / respawn ----------
function spawnCrashEnemies() {
  const g = (c, o) => new Enemy('guard', c * 16, o);
  const lead = g(190, { a: 186 * 16, b: 206 * 16, face: 1, zone: 4 });
  const crew = (c, face) => { const e = new Enemy('tech', c * 16, { a: 111 * 16, b: 170 * 16, face, zone: 3 }); e.crew = true; return e; };
  G.enemies = [
    g(40, { a: 34 * 16, b: 52 * 16, face: 1, zone: 1 }),
    g(72, { a: 64 * 16, b: 86 * 16, face: -1, zone: 2 }),
    g(100, { state: 'idle', face: -1, zone: 2 }),
    g(124, { state: 'idle', face: -1, noTurn: true, zone: 3 }),
    g(150, { state: 'idle', face: 1, zone: 3 }),
    g(164, { state: 'idle', face: -1, noTurn: true, zone: 3 }),
    crew(140, 1), crew(118, -1),
    lead, g(188, { follow: lead, face: 1, zone: 4 }),
    g(236, { state: 'idle', face: -1, zone: 5 }),
    g(243, { state: 'idle', face: -1, noTurn: true, zone: 5 }),
  ];
  G.boss = null;
}

function startLevel2() {
  Level.buildCustom(2, crashLayout, crashPaint, (CR.END + 1) * TILE);
  spawnCrashEnemies();
  FX.reset(); UI.reset(); Tut1.reset(true);
  G.level = 2; G.form = 'spore'; G.state = 'play';
  G.flags = {}; G.feedCd = 0; G.feedsByZone = {}; G.seq = null; G.exec = null; G.feed = null; G.mut = null; G.launch = null; G.boss = null;
  G.time = 0; G.lastAlarm = -99;
  G.crash = { cp: 0, spotT: 0, lastSpot: -99, disg: null, grab: null, arm: null, seenCount: 0, t: 0 };
  newSpore(CR.START.x, CR.START.y);
  G.checkpoint = { ...CR.START };
  G.camX = 0; G.camY = 0;
  writeSave({ reached: Math.max(2, loadSave().reached || 0) });
  UI.radio('[RECOVERY] Site B to all teams. The wreck is still burning. Sweep the canyon.', 2.5);
}
function newSpore(x, y) {
  const p = new Player(x, y);
  p.hp = p.maxHp = TUNE.crash.sporeHp;
  G.player = p;
}
function crashRespawn() {
  const C = G.crash;
  FX.parts = []; FX.red = 0; FX.zoomTarget = 0; FX.emitters.length = 0;
  spawnCrashEnemies();
  C.disg = null; C.spotT = 0; C.lastSpot = G.time;
  newSpore(G.checkpoint.x, G.checkpoint.y);
  G.state = 'play';
  UI.radio(pick(['[RECOVERY] ...it\'s down. Bag what\'s left.', '[TOWER] Lost it. Something moved in the rocks.', '[RECOVERY] Where did it go? It was RIGHT here.']), 0.6);
}

// ---------- play ----------
function updateCrash(dt) {
  const p = G.player, C = G.crash, f = G.flags;
  C.t += dt;
  if (C.disg) updateDisguise(dt);
  else {
    C.grab = findCrew();
    if (C.grab && Input.hit('hunt')) { startDisguise(C.grab); }
    else {
      if (Input.hit('light')) { f.triedJ = true; UI.say('NO ARMS.', 'you can\'t fight yet. find your arm'); }
      p.mouth = C.grab ? approach(p.mouth, 1, 0.08) : approach(p.mouth, 0, 0.05);
      p.update(dt);
    }
  }
  for (const e of G.enemies) e.update(dt, p, G);

  // light: lamps, flashlights, and the searchlights (they call it in to every soldier near by)
  let lit = C.disg ? 0 : Level.lightAt(p.cx, p.cy), spot = 0;
  if (!C.disg) {
    for (const e of G.enemies) if (e.inCone(p.cx, p.cy)) lit = 1;
    for (const l of Level.lamps) if (l.kind === 'search') { const d = Math.hypot(p.cx - l.x, p.cy - l.y); if (d < l.r) spot = Math.max(spot, 1 - (d / l.r) ** 2); }
  }
  G.exposure = lit;
  if (spot > 0.3 && p.visible) C.spotT += dt; else C.spotT = Math.max(0, C.spotT - dt * 0.6);
  if (C.spotT > TUNE.crash.spotTime && G.time - C.lastSpot > TUNE.crash.spotCooldown) {
    C.lastSpot = G.time; C.seenCount++;
    G.alertAround({ x: p.cx, y: p.cy, last: { x: p.cx, y: p.cy } });
    UI.radio(pick(['[TOWER] Movement in the light! Grid four!', '[TOWER] I had it! Something small, in the beam!']), 0.1);
  }

  // checkpoints
  for (let i = C.cp; i < CR.CPS.length; i++) if (p.cx > CR.CPS[i] * TILE && !C.disg) { C.cp = i + 1; G.checkpoint = { x: safeX(CR.CPS[i] * TILE + 4), y: 288 - 12 }; }

  crashPrompts(dt, spot);

  // the arm
  if (!C.disg && Math.abs(p.cx - CR.ARM_X) < 20 && p.state === 'floor') {
    UI.mark(CR.ARM_X, 262, 'use', 'E');
    if (Input.hit('hunt')) { startArmGet(); return; }
  }

  if (p.hp <= 0) {
    G.state = 'dead'; G.deadT = 0;
    FX.burst(p.cx, p.cy, { n: 50, col: COL.goo, spd: 4, wall: 0.03 });
    FX.burst(p.cx, p.cy, { n: 8, col: ['#4e3f58', '#2f2538'], spd: 3, size: [2, 3], kind: 'gib', bounce: 1 });
    FX.shake(0.7); FX.stop(0.2); Sfx.play('screech'); Sfx.play('wet');
    p.visible = false; UI.clear();
  }
}

function crashPrompts(dt, spot) {
  const p = G.player, C = G.crash, f = G.flags;
  if (C.disg) { UI.say('HIDDEN.', 'A / D walk · E get out'); return; }
  const markEyes = es => { for (const e of es) UI.mark(e.x, e.eyeY - 4, 'danger'); };
  const alerted = G.enemies.filter(e => e.active && e.state === 'alert' && e.armed && Math.abs(e.x - p.cx) < 360);
  if (alerted.length) { markEyes(alerted); UI.say('RUN.', 'climb the rock, get into the dark'); return; }
  const sus = G.enemies.filter(e => e.active && e.state === 'suspicious' && Math.abs(e.x - p.cx) < 300);
  if (sus.length) { markEyes(sus); UI.say('FREEZE.', 'get out of the light'); return; }
  if (spot > 0.3) { UI.say('TOO BRIGHT.', 'get out of the light'); return; }
  if (C.grab) { UI.mark(C.grab.e.x, C.grab.e.eyeY - 12, 'prey', 'E'); UI.say('HIDE INSIDE.', 'E: you can\'t attack from inside'); return; }
  if (C.t > 1.2 && !f.tNoArms) { f.tNoArms = true; UI.say('NO ARMS.', 'you can\'t fight. stay in the dark'); return; }
  if (!f.tClimb && p.cx > 26 * TILE) { f.tClimb = true; UI.say('CLIMB.', 'walk into the rock, W / S to climb'); return; }
  if (!f.tCamp && p.cx > 103 * TILE) { f.tCamp = true; UI.say('TOO BRIGHT TO CROSS.', 'ride one of the crew through the camp'); return; }
  if (!f.tArm && p.cx > 226 * TILE) { f.tArm = true; UI.say('YOUR ARM.', 'it is in the glowing crate'); return; }
}

// Crew (unarmed, never soldiers) can be possessed, from the floor beside them or by dropping from above.
function findCrew() {
  const p = G.player;
  let best = null, bd = 1e9;
  for (const e of G.enemies) {
    if (!e.crew || !e.alive || !['patrol', 'idle', 'suspicious'].includes(e.state)) continue;
    const dx = Math.abs(e.x - p.cx);
    const beside = p.state === 'floor' && Math.abs(p.y + p.h - e.y) < 6 && dx < 26;
    const above = (p.state === 'ceil' || p.state === 'wall') && dx < 40 && p.cy < e.eyeY && e.eyeY - p.cy < 150 && Level.los(p.cx, p.cy, e.x, e.eyeY);
    if ((beside || above) && dx < bd) { bd = dx; best = e; }
  }
  return best ? { e: best } : null;
}

function startDisguise(h) {
  const p = G.player, e = h.e, C = G.crash;
  FX.burst(e.x, e.eyeY, { n: 16, col: COL.goo, spd: 2.5, spread: Math.PI });
  Sfx.play('wet'); Sfx.play('gurgle'); FX.shake(0.25);
  e.state = 'worn'; e.moving = false; e.sus = 0; e.speech = null;
  e.say('ngh-', 0.8);
  p.visible = false; p.state = 'locked';
  C.disg = { e, t: 0 }; C.grab = null;
  G.flags.wore = true;
}
function updateDisguise(dt) {
  const p = G.player, C = G.crash, d = C.disg, e = d.e;
  d.t += dt; e.t += dt;
  const ix = (Input.held('right') ? 1 : 0) - (Input.held('left') ? 1 : 0);
  if (ix) { e.face = ix; e.walkBy(ix * TUNE.crash.crewSpeed, p); } else e.moving = false;
  e.pose = { headTilt: 0.15 * Math.sin(d.t * 2) };        // the walk is a little wrong
  p.x = e.x - p.w / 2; p.y = e.y - 40;
  for (const o of G.enemies) {
    if (o.kind === 'guard' && o.alive && !o.crewTalk && o.state !== 'alert' && Math.abs(o.x - e.x) < 48) { o.crewTalk = true; o.say(pick(G.level === 3 ? MN.TALK : CR.CREW_TALK), 2.4); }
  }
  if (d.t > 0.4 && (Input.hit('hunt') || Input.hit('jump'))) endDisguise();
}
function endDisguise() {
  const p = G.player, C = G.crash, e = C.disg.e;
  C.disg = null;
  // the host drops, out cold
  e.alive = false; e.state = 'dead'; e.deadT = 0; e.deadDir = e.face; e.landed = true; e.fresh = false;
  Sfx.play('thud'); Sfx.play('wet');
  FX.burst(e.x, e.eyeY, { n: 12, col: COL.goo, spd: 2, spread: Math.PI });
  p.visible = true; p.state = 'floor'; p.inv = 0.4;
  p.x = e.x - e.face * 12 - p.w / 2; p.y = 288 - p.h;
  if (p.overlaps()) p.x = e.x - p.w / 2;
}

// ---------- the right arm ----------
function startArmGet() {
  G.state = 'armGet'; G.crash.arm = { t: 0, marks: {} };
  G.player.state = 'locked';
  UI.clear();
  Sfx.play('crack'); Sfx.play('glass'); FX.shake(0.4);
  FX.burst(CR.ARM_X, 270, { n: 18, col: ['#3c4033', '#5e6450', '#2a2d24'], spd: 3, size: [2, 4], kind: 'gib', bounce: 1, stain: false, ang: -Math.PI / 2, spread: 1.2 });
}
function updateArmGet(dt) {
  const a = G.crash.arm, p = G.player;
  a.t += dt; p.t += dt;
  for (const e of G.enemies) e.t += dt;
  const once = (k, fn) => { if (!a.marks[k]) { a.marks[k] = true; fn(); } };
  if (a.t > 1.6) once('merge', () => {
    FX.white = 0.6; FX.shake(0.9); FX.stop(0.2); FX.ca = 1.2; Sfx.play('roar'); Sfx.play('bone');
    FX.burst(p.cx, p.cy, { n: 40, col: COL.goo, spd: 4, spread: Math.PI });
    UI.say('RIGHT ARM.', '');
  });
  if (a.t > 4.2) once('end', () => {
    writeSave({ reached: 3, parts: ['rarm'] });
    G.flags.l2done = true; G.state = 'end'; G.endT = 0;
  });
}

function crashObjective() {
  const C = G.crash;
  if (!C) return null;
  if (C.cp < 1) return { text: 'GET PAST THE SEARCH TEAM', why: 'No arms. You can\'t fight anyone.' };
  if (C.cp < 2) return { text: 'CROSS THE CANYON', why: 'Searchlights. Stay out of them.' };
  if (C.cp < 3) return { text: C.disg ? 'WALK THROUGH THE CAMP' : 'GET THROUGH THE RECOVERY CAMP', why: 'Too bright. Hide inside one of the crew.' };
  if (C.cp < 4) return { text: 'CROSS THE RIDGE', why: 'The truck with your arm is past it.' };
  return { text: 'TAKE YOUR RIGHT ARM BACK (E)', why: 'It is in the glowing crate on the truck.' };
}

// ---------- world drawing ----------
function drawCrashWorld(c, cx, cy) {
  const t = G.time;
  // searchlight heads, turning to follow their spot
  for (const l of Level.lamps) {
    if (l.kind !== 'search') continue;
    const x = l.tx - cx, y = l.ty - cy;
    if (x < -60 || x > VW + 60) continue;
    const a = Math.atan2(l.y - l.ty, l.x - l.tx);
    c.save(); c.translate(Math.round(x), Math.round(y)); c.rotate(a);
    c.fillStyle = '#3a3e40'; c.fillRect(-6, -5, 14, 10); c.fillStyle = '#f4f6ff'; c.fillRect(7, -4, 2, 8);
    c.restore();
  }
  // the crate on the truck (gone once the arm is out)
  const arm = G.crash && G.crash.arm;
  const x = CR.ARM_X - cx, y = 288 - cy;
  if (x > -40 && x < VW + 40) {
    c.fillStyle = '#3c4033'; c.fillRect(Math.round(x - 12), y - 20, 24, 20);
    c.fillStyle = '#5e6450'; c.fillRect(Math.round(x - 12), y - 20, 24, 1);
    if (!arm) { c.fillStyle = '#2a2d24'; c.fillRect(Math.round(x - 13), y - 23, 26, 4); }
    c.fillStyle = `rgba(182,255,58,${0.5 + 0.3 * Math.sin(t * 3)})`;
    for (let k = 0; k < 3; k++) c.fillRect(Math.round(x - 9 + k * 7), y - 14, 4, 1);
  }
  if (arm) drawFloatingArm(c, cx, cy, arm.t);
}
function drawFloatingArm(c, cx, cy, t) {
  if (t > 1.7) return;
  const p = G.player, k = Math.min(1, t / 1.5);
  const ax = lerp(CR.ARM_X, p.cx, easeOut(k)) - cx, ay = lerp(262, p.cy - 4, easeOut(k)) - cy - Math.sin(k * Math.PI) * 20;
  c.save(); c.translate(Math.round(ax), Math.round(ay)); c.rotate(-0.6 + t * 2);
  drawBodyPart(c, 'rarm', 1);
  c.restore();
}
// The five body parts, small, centred on 0,0 (used by the arm pickup, the cutscene and the end card).
function drawBodyPart(c, part, s) {
  c.save(); c.scale(s, s);
  c.fillStyle = COL.flesh; c.strokeStyle = `rgba(${COL.alienRGB},0.9)`; c.lineWidth = 1;
  c.beginPath();
  if (part === 'rarm' || part === 'larm') {
    c.moveTo(-12, -2); c.quadraticCurveTo(-2, -6, 8, -2); c.lineTo(12, -5); c.lineTo(11, 0); c.lineTo(14, 1); c.lineTo(9, 3);
    c.quadraticCurveTo(-2, 5, -12, 3); c.closePath();
  } else if (part === 'legs') {
    c.moveTo(-8, -8); c.lineTo(-2, -8); c.lineTo(-3, 9); c.lineTo(-9, 9); c.closePath(); c.moveTo(2, -8); c.lineTo(8, -8); c.lineTo(9, 9); c.lineTo(3, 9); c.closePath();
  } else if (part === 'chest') {
    c.moveTo(-10, -8); c.quadraticCurveTo(0, -12, 10, -8); c.lineTo(8, 8); c.quadraticCurveTo(0, 11, -8, 8); c.closePath();
  } else {
    c.ellipse(0, 0, 8, 10, 0, 0, Math.PI * 2);
  }
  c.fill(); c.stroke();
  c.restore();
}
function drawCrashGlow(c, cx, cy) {
  const t = G.time;
  for (const l of Level.lamps) {
    if (l.kind !== 'search') continue;
    const tx = l.tx - cx, ty = l.ty - cy, sx = l.x - cx, sy = l.y - cy;
    if (Math.max(tx, sx) < -80 || Math.min(tx, sx) > VW + 80) continue;
    const g = c.createLinearGradient(tx, ty, sx, sy);
    g.addColorStop(0, 'rgba(235,240,255,0.18)'); g.addColorStop(1, 'rgba(235,240,255,0.05)');
    c.fillStyle = g;
    c.beginPath(); c.moveTo(tx, ty - 2); c.lineTo(sx - l.r * 0.55, sy + 6); c.lineTo(sx + l.r * 0.55, sy + 6); c.lineTo(tx, ty + 2); c.closePath(); c.fill();
    c.fillStyle = 'rgba(235,240,255,0.12)'; c.beginPath(); c.ellipse(sx, sy + 14, l.r * 0.6, 6, 0, 0, Math.PI * 2); c.fill();
  }
  // the wreck still burns
  for (let i = 0; i < 9; i++) {
    const fx = 6 * 16 + 24 + i * 22 - cx + Math.sin(t * 7 + i) * 3, fh = 10 + Math.sin(t * 9 + i * 2) * 5 + (i % 3) * 5, fy = 288 - cy - (i % 2) * 18;
    if (fx < -30 || fx > VW + 30) continue;
    const fg = c.createLinearGradient(fx, fy, fx, fy - fh * 2);
    fg.addColorStop(0, 'rgba(255,140,50,0.55)'); fg.addColorStop(1, 'rgba(255,70,20,0)');
    c.fillStyle = fg; c.beginPath(); c.moveTo(fx - 7, fy); c.quadraticCurveTo(fx, fy - fh * 2.2, fx + 7, fy); c.fill();
  }
  drawHostEyes(c, cx, cy);
  // smoke and embers off the wreck
  if (G.state === 'play' && Math.random() < 0.25 && G.camX < 30 * TILE) FX.fire(rand(7, 18) * 16, rand(230, 260), { n: 1, ang: -Math.PI / 2, spread: 0.4, spd: 1.2, life: 1.2 });
  drawMoonGlow(c, cx);
  if (G.crash && G.crash.arm) { const a = G.crash.arm; c.save(); c.globalAlpha = Math.min(1, a.t); drawFloatingArm(c, cx, cy, a.t); c.restore(); }
}
// The host you're riding: its eyes glow, so you can tell which one is you (Levels 2 and 3).
function drawHostEyes(c, cx, cy) {
  const d = G.crash && G.crash.disg;
  if (d) {
    const e = d.e, ex = e.x + e.face * 3 - cx, ey = e.eyeY - 2 - cy;
    const eg = c.createRadialGradient(ex, ey, 0, ex, ey, 12);
    eg.addColorStop(0, `rgba(${COL.alienRGB},0.9)`); eg.addColorStop(1, `rgba(${COL.alienRGB},0)`);
    c.fillStyle = eg; c.fillRect(ex - 12, ey - 12, 24, 24);
    const bg = c.createRadialGradient(e.x - cx, e.y - 30 - cy, 0, e.x - cx, e.y - 30 - cy, 40);
    bg.addColorStop(0, `rgba(${COL.alienRGB},0.12)`); bg.addColorStop(1, `rgba(${COL.alienRGB},0)`);
    c.fillStyle = bg; c.fillRect(e.x - cx - 40, e.y - 70 - cy, 80, 80);
  }
}
// The moon's glow survives the night overlay.
function drawMoonGlow(c, cx) {
  const mx = 470 - cx * 0.03, my = 58;
  const mg = c.createRadialGradient(mx, my, 0, mx, my, 50);
  mg.addColorStop(0, 'rgba(210,215,200,0.35)'); mg.addColorStop(1, 'rgba(210,215,200,0)');
  c.fillStyle = mg; c.fillRect(mx - 50, my - 50, 100, 100);
}

// ---------- the shoot-down cutscene (screen space) ----------
function startCrashCut() {
  G.state = 'crash'; G.cut = { t: 0, trail: [], marks: {}, parts: null, secrets: G.level === 1 ? Secrets.found.size : null };
  UI.clear(); UI.queue.length = 0;
  Sfx.play('quake');
}
const CUT_END = 17;
function updateCrashCut(dt) {
  const s = G.cut; s.t += dt;
  const once = (k, fn) => { if (!s.marks[k]) { s.marks[k] = true; fn(); } };
  if (s.t > 2.0) once('lock', () => Sfx.play('servo'));
  if (s.t > 3.0) once('fire', () => { Sfx.play('whooshHeavy'); Sfx.play('launch'); });
  if (s.t > 4.0) once('hit', () => { Sfx.play('explode'); Sfx.play('quake'); });
  if (s.t > 7.4) once('impact', () => { Sfx.play('explode'); Sfx.play('slam'); });
  if (s.t > 10.0) once('tear', () => { Sfx.play('rip'); Sfx.play('roar'); Sfx.play('bone'); });
  if (s.t > 12.2) once('spore', () => Sfx.play('squish'));
  if (s.t > CUT_END || (s.t > TUNE.introLock && Input.anyHit())) { G.cut = null; startLevel2(); }
}
function cutShip(t) {               // where the ship is during the wide shot
  if (t < 4) { const k = t / 4; return { x: 60 + 270 * k, y: 300 - 190 * easeOut(k), r: -0.5 + 0.3 * k, burning: false }; }
  const k = Math.min(1, (t - 4) / 3.4);
  return { x: 330 + 230 * k, y: 110 + 190 * k * k, r: -0.2 + k * 9, burning: true };
}
function drawCrashCut(c) {
  const s = G.cut, t = s.t;
  const shake = t > 4 && t < 4.6 ? 4 : t > 7.4 && t < 8.2 ? 6 : 0;
  c.save();
  if (shake) c.translate(rand(-shake, shake), rand(-shake, shake));
  if (!SKY) SKY = makeSky();
  // night sky
  const g = c.createLinearGradient(0, 0, 0, VH);
  g.addColorStop(0, '#03050c'); g.addColorStop(0.75, '#0f1426'); g.addColorStop(1, '#1d1a22');
  c.fillStyle = g; c.fillRect(-10, -10, VW + 20, VH + 20);
  for (const st of SKY.stars) { if (st.x > VW) continue; c.globalAlpha = st.a; c.fillStyle = '#dfe6ff'; c.fillRect(st.x, st.y, st.s, st.s); }
  c.globalAlpha = 1;
  c.fillStyle = '#d9dccc'; c.beginPath(); c.arc(540, 64, 20, 0, Math.PI * 2); c.fill();

  if (t < 7.6) {
    // ---- wide shot: the ship climbs, the searchlights find it, the battery fires ----
    c.drawImage(SKY.far, -200, 0);
    c.fillStyle = '#0a0a0e'; c.fillRect(-10, 300, VW + 20, 70);
    // the ridge on the right, with the battery and the commander
    c.fillStyle = '#060609'; c.beginPath(); c.moveTo(360, 360); c.lineTo(420, 250); c.lineTo(520, 236); c.lineTo(640, 248); c.lineTo(650, 360); c.closePath(); c.fill();
    c.fillStyle = '#16181a'; c.fillRect(456, 228, 26, 10); c.save(); c.translate(470, 230); c.rotate(-2.4); c.fillRect(0, -2, 22, 4); c.restore();
    // commander silhouette, arm up from 2.4 s
    c.fillStyle = '#050506'; c.fillRect(500, 214, 5, 22); c.beginPath(); c.arc(502.5, 210, 3.5, 0, Math.PI * 2); c.fill();
    c.save(); c.translate(503, 218); c.rotate(t > 2.4 ? -2.6 : -0.3); c.fillRect(0, -1, 10, 2); c.restore();
    const ship = cutShip(t);
    // searchlights from the canyon floor
    for (const [bx, by, ph] of [[150, 330, 0], [300, 340, 1.7]]) {
      const lock = Math.min(1, Math.max(0, (t - 1.2) / 0.8));
      const wander = { x: bx + Math.sin(t * 1.4 + ph) * 160, y: 60 };
      const tx = lerp(wander.x, ship.x, lock), ty = lerp(wander.y, ship.y, lock);
      const a = Math.atan2(ty - by, tx - bx), L = 420;
      const gg = c.createLinearGradient(bx, by, bx + Math.cos(a) * L, by + Math.sin(a) * L);
      gg.addColorStop(0, 'rgba(235,240,255,0.35)'); gg.addColorStop(1, 'rgba(235,240,255,0)');
      c.fillStyle = gg; c.beginPath(); c.moveTo(bx, by);
      c.lineTo(bx + Math.cos(a - 0.05) * L, by + Math.sin(a - 0.05) * L); c.lineTo(bx + Math.cos(a + 0.05) * L, by + Math.sin(a + 0.05) * L); c.closePath(); c.fill();
    }
    // missile
    if (t > 3 && t < 4) {
      const k = t - 3, p0 = { x: 462, y: 222 }, p1 = cutShip(4);
      const mx = lerp(p0.x, p1.x, k), my = lerp(p0.y, p1.y, k) - Math.sin(k * Math.PI) * 30;
      c.strokeStyle = 'rgba(200,200,200,0.4)'; c.lineWidth = 2;
      c.beginPath(); c.moveTo(p0.x, p0.y); c.quadraticCurveTo(lerp(p0.x, mx, 0.5), Math.min(p0.y, my) - 20, mx, my); c.stroke();
      c.fillStyle = '#ffd890'; c.fillRect(mx - 2, my - 2, 4, 4);
    }
    // smoke trail of the falling ship
    if (ship.burning) { s.trail.push({ x: ship.x + rand(-3, 3), y: ship.y + rand(-3, 3), a: 1 }); }
    for (const q of s.trail) { q.a -= 0.006; q.y -= 0.15; if (q.a <= 0) continue; c.fillStyle = `rgba(60,58,62,${q.a * 0.6})`; c.beginPath(); c.arc(q.x, q.y, 4 + (1 - q.a) * 10, 0, Math.PI * 2); c.fill(); }
    // the ship
    if (t < 7.4) {
      c.save(); c.translate(ship.x, ship.y); c.rotate(ship.r);
      c.fillStyle = '#0b0c0c'; c.beginPath(); c.ellipse(0, 0, 20, 7, 0, 0, Math.PI * 2); c.fill();
      c.strokeStyle = 'rgba(182,255,58,0.8)'; c.beginPath(); c.moveTo(-16, 0); c.quadraticCurveTo(0, -4, 16, -1); c.stroke();
      if (!ship.burning) { c.fillStyle = 'rgba(182,255,58,0.6)'; c.fillRect(-26, -2, 6, 4); }
      else { c.fillStyle = `rgba(255,${120 + Math.random() * 80},40,0.9)`; c.beginPath(); c.arc(-6, 2, 5 + Math.random() * 3, 0, Math.PI * 2); c.fill(); }
      c.restore();
    }
    // the hit
    if (t > 4 && t < 4.7) {
      const k = (t - 4) / 0.7, p1 = cutShip(4);
      c.fillStyle = `rgba(255,${230 - k * 120},${160 - k * 120},${1 - k})`; c.beginPath(); c.arc(p1.x, p1.y, 8 + k * 46, 0, Math.PI * 2); c.fill();
    }
    // the impact behind the ridge
    if (t > 7.2) { const k = Math.min(1, (t - 7.2) / 0.4); c.fillStyle = `rgba(255,240,220,${k})`; c.fillRect(-10, -10, VW + 20, VH + 20); }
  } else {
    // ---- close-up: the wreck, the body torn apart, a spore crawls out ----
    const k0 = Math.min(1, (t - 7.6) / 0.6);
    c.fillStyle = '#141014'; c.beginPath(); c.moveTo(0, 230); for (let x = 0; x <= VW; x += 40) c.lineTo(x, 214 + Math.sin(x * 0.02) * 14); c.lineTo(VW, VH); c.lineTo(0, VH); c.fill();
    c.fillStyle = '#211a15'; c.fillRect(0, 290, VW, 70);
    // wreck
    c.fillStyle = '#090a0a'; c.beginPath(); c.moveTo(150, 292); c.quadraticCurveTo(190, 200, 320, 196); c.quadraticCurveTo(450, 196, 500, 292); c.closePath(); c.fill();
    c.strokeStyle = '#1b1d1d'; c.lineWidth = 3;
    for (let i = 0; i < 6; i++) { const bx = 220 + i * 40; c.beginPath(); c.moveTo(bx, 230); c.quadraticCurveTo(bx + 6, 190, bx + 18, 170 + (i % 2) * 14); c.stroke(); }
    c.lineWidth = 1;
    // fire
    for (let i = 0; i < 14; i++) {
      const fx = 180 + i * 22 + Math.sin(t * 7 + i) * 4, fh = 18 + Math.sin(t * 9 + i * 2) * 8 + (i % 3) * 6;
      const fg = c.createLinearGradient(fx, 292, fx, 292 - fh * 2);
      fg.addColorStop(0, 'rgba(255,150,50,0.85)'); fg.addColorStop(1, 'rgba(255,80,20,0)');
      c.fillStyle = fg; c.beginPath(); c.moveTo(fx - 9, 292); c.quadraticCurveTo(fx, 292 - fh * 2.2, fx + 9, 292); c.fill();
    }
    // the body in the wreck: a dark mass with green veins, shaking, then torn into five parts
    const body = { x: 320, y: 244 };
    if (t < 10) {
      const jit = t > 8.6 ? rand(-2, 2) * (t - 8.6) : 0;
      c.save(); c.translate(body.x + jit, body.y);
      c.fillStyle = COL.flesh; c.beginPath(); c.ellipse(0, 0, 34, 26, 0, 0, Math.PI * 2); c.fill();
      c.strokeStyle = `rgba(${COL.alienRGB},${0.5 + 0.4 * Math.sin(t * 20)})`;
      for (let i = 0; i < 5; i++) { c.beginPath(); c.moveTo(-28 + i * 12, -10); c.quadraticCurveTo(-20 + i * 12, 4, -26 + i * 13, 16); c.stroke(); }
      c.restore();
    } else {
      if (!s.parts) s.parts = [['rarm', -3.2, -5.5], ['larm', 3.6, -5.0], ['legs', -1.4, -7.5], ['chest', 2.0, -7.8], ['head', 0.4, -8.6]].map(([part, vx, vy]) => ({ part, x: body.x, y: body.y, vx, vy, r: 0 }));
      for (const q of s.parts) {
        q.x += q.vx; q.y += q.vy; q.vy += 0.09; q.r += 0.12;
        c.save(); c.globalCompositeOperation = 'lighter';
        const gg = c.createRadialGradient(q.x, q.y, 0, q.x, q.y, 26); gg.addColorStop(0, 'rgba(182,255,58,0.55)'); gg.addColorStop(1, 'rgba(182,255,58,0)');
        c.fillStyle = gg; c.fillRect(q.x - 26, q.y - 26, 52, 52); c.restore();
        c.save(); c.translate(q.x, q.y); c.rotate(q.r); drawBodyPart(c, q.part, 1.6); c.restore();
      }
      if (t < 10.5) { c.fillStyle = `rgba(182,255,58,${(10.5 - t) * 1.2})`; c.beginPath(); c.arc(body.x, body.y, 20 + (t - 10) * 120, 0, Math.PI * 2); c.fill(); }
    }
    // truck headlights coming for the pieces
    if (t > 11) { const k = Math.min(1, (t - 11) / 2); for (const hy of [300, 306]) { const hx = VW + 40 - k * 120; const hg = c.createRadialGradient(hx, hy, 0, hx, hy, 140); hg.addColorStop(0, 'rgba(255,240,190,0.5)'); hg.addColorStop(1, 'rgba(255,240,190,0)'); c.fillStyle = hg; c.fillRect(hx - 140, hy - 60, 160, 120); } }
    // smoke
    for (let i = 0; i < 10; i++) { const sx = 200 + i * 28 + Math.sin(t + i) * 8, sy = 190 - ((t * 20 + i * 30) % 140); c.fillStyle = 'rgba(40,38,44,0.35)'; c.beginPath(); c.arc(sx, sy, 14 + i % 3 * 5, 0, Math.PI * 2); c.fill(); }
    // the spore crawls out
    if (t > 12.2) {
      const k = Math.min(1, (t - 12.2) / 2.6);
      c.save(); c.translate(300 - k * 90, 286); c.scale(2.4, 2.4);
      drawSpore(c, t, 0.8, -1, 0.3, false, false);
      c.restore();
      c.save(); c.translate(300 - k * 90, 286); c.scale(2.4, 2.4); drawSpore(c, t, 0.8, -1, 0.3, false, true); c.restore();
    }
    if (k0 < 1) { c.fillStyle = `rgba(255,240,220,${1 - k0})`; c.fillRect(-10, -10, VW + 20, VH + 20); }
  }
  // fade out at the end
  if (t > CUT_END - 1.2) { c.fillStyle = `rgba(0,0,0,${Math.min(1, (t - (CUT_END - 1.2)) / 1)})`; c.fillRect(-10, -10, VW + 20, VH + 20); }
  c.restore();
}
function drawCrashCutText() {
  const s = sctx, k = K, t = G.cut ? G.cut.t : 0, cx = OX + VW * K / 2;
  s.save(); s.textAlign = 'center'; s.textBaseline = 'middle';
  const line = (txt, y, a, size, col) => { if (a <= 0) return; s.globalAlpha = Math.min(1, a); s.fillStyle = col; s.font = `${size >= 12 ? 'bold ' : 'italic '}${Math.round(size * k)}px "Courier New", monospace`; s.fillText(txt, cx, OY + y * k); };
  line('[CTRL] It\'s airborne. Bring it down.', 30, Math.min(t - 1.8, 4.4 - t) * 2, 8, '#9aa58a');
  line('They took you apart.', 120, Math.min((t - 14) * 1.5, CUT_END - 0.6 - t), 16, COL.alien);
  line('Take yourself back.', 146, Math.min((t - 14.6) * 1.5, CUT_END - 0.6 - t), 16, COL.alien);
  if (G.cut && G.cut.secrets !== null) line(`LEVEL 1 SECRETS FOUND  ${G.cut.secrets} / ${Secrets.list.length}     best ${(loadSave().secrets || []).length} / ${Secrets.list.length}`, 200, Math.min((t - 15) * 1.5, CUT_END - 0.6 - t), 8, '#ffd250');
  if (t > TUNE.introLock) { s.globalAlpha = 0.6; s.textAlign = 'right'; s.fillStyle = '#9aa58a'; s.font = `${Math.round(6 * k)}px "Courier New", monospace`; s.fillText('press any key to skip', OX + (VW - 10) * k, OY + (VH - 10) * k); }
  s.restore();
}

// ---------- title + end card ----------
function drawContinueLine() {
  const s = sctx, k = K, cx = OX + VW * K / 2;
  s.save(); s.textAlign = 'center'; s.textBaseline = 'middle';
  s.fillStyle = COL.alien; s.font = `bold ${Math.round(8 * k)}px "Courier New", monospace`;
  const lv = Math.min(3, loadSave().reached || 2);
  s.fillText(`C: CONTINUE FROM LEVEL ${lv}`, cx, OY + 232 * k);
  if (lv >= 3) { s.fillStyle = '#9aa58a'; s.font = `${Math.round(7 * k)}px "Courier New", monospace`; s.fillText('2: PLAY LEVEL 2 AGAIN', cx, OY + 246 * k); }
  s.restore();
}
function drawLevel2End(s, k, cx) {
  const C = G.crash || {}, mins = Math.floor(G.time / 60), secs = Math.floor(G.time % 60);
  s.fillStyle = COL.alien; s.font = `bold ${Math.round(24 * k)}px "Courier New", monospace`;
  s.fillText('YOUR RIGHT ARM IS BACK.', cx + rand(-0.6, 0.6) * k, OY + 84 * k);
  s.shadowBlur = 0;
  s.fillStyle = '#9aa58a'; s.font = `${Math.round(8 * k)}px "Courier New", monospace`;
  s.fillText(`LEVEL 2 · CRASH SITE · complete     time  ${mins}:${String(secs).padStart(2, '0')}     spotted  ${C.seenCount || 0}`, cx, OY + 112 * k);
  // the body: 1 of 5 parts lit
  const parts = [['head', 0, -46], ['chest', 0, -18], ['rarm', -26, -20], ['larm', 26, -20], ['legs', 0, 14]];
  s.save(); s.translate(cx, OY + 196 * k); s.scale(k * 1.3, k * 1.3);
  for (const [part, x, y] of parts) {
    s.save(); s.translate(x, y); if (part === 'larm') s.scale(-1, 1);
    s.globalAlpha = part === 'rarm' ? 1 : 0.18; drawBodyPart(s, part, part === 'rarm' || part === 'larm' ? 1.2 : 1.5);
    s.restore();
  }
  s.restore();
  s.globalAlpha = 1;
  s.fillStyle = '#d8e0c0'; s.font = `${Math.round(8 * k)}px "Courier New", monospace`;
  s.fillText('BODY 1 / 5     J: attack is back', cx, OY + 252 * k);
  s.fillStyle = '#6d7663';
  s.fillText('Your left arm is in the mining town.', cx, OY + 276 * k);
  s.fillStyle = '#d8e0c0';
  s.fillText('Press C to go on to Level 3     R to play Level 2 again', cx, OY + 306 * k);
}
