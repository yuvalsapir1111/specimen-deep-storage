'use strict';
// v0.8 Part 2, Level 3 "Mining Town". The spore has its right arm back: tap J strikes (light hits only),
// E takes a guard from behind or from the ceiling, E feeds on a body. The army holds the town, and the
// left arm is in a crate at the bottom of the mine. Miners can't fight, so you can hide inside one
// (hide only, no attacks: Omer 16.12). Shares the disguise code and the save with crash.js.

const MN = {
  END: 262,                                   // last open column; rock closes the mine after it
  START: { x: 5 * TILE, y: 288 - 12 },
  CPS: [50, 116, 170, 232],                   // checkpoint columns (zones 2..5)
  ARM_X: 254 * TILE + 8,                      // the crate in the deep chamber
  STREET: [55, 74, 98, 108],                  // street lamps
  FLOOD: [124, 161],                          // floodlights over the mine yard (the middle, under the conveyor, is dark)
  MOUNT: 168,                                 // the mountain and the mine start here
  TALK: ['Shift\'s not over, pal.', 'They won\'t say what\'s in the crates.', 'Keep your head down.', 'You okay? You look grey.', 'Soldiers since last night. In OUR mine.'],
};

// ---------- the map ----------
function mineLayout(L) {
  const { fill, addLamp, addHang } = L;
  fill(0, 0, L.W - 1, L.H - 1, T.EMPTY);
  fill(0, 18, L.W - 1, L.H - 1, T.SAND);           // the ground (row 18, y = 288, same as every level)
  fill(0, 0, 1, 17, T.CLIFF);                      // where the canyon road comes in
  fill(MN.END + 1, 0, L.W - 1, 17, T.CLIFF);       // the end of the mine
  fill(12, 14, 15, 17, T.WOOD);                    // a shed at the edge of town (climb it, look around)
  // Main Street: two solid buildings split the street. Climb the walls, cross the roofs, hang under the porch roof.
  fill(60, 11, 65, 17, T.WOOD); fill(66, 12, 71, 12, T.WOOD);     // the assay office and its porch roof
  fill(84, 12, 89, 17, T.WOOD); fill(90, 12, 95, 12, T.WOOD);     // the hotel and its porch roof. v0.9.2 (Omer stuck 18.12): the porch moved to the right side; on the left it sealed the climb
  // the mine yard: the ore bin, and the ore conveyor over the dark middle
  fill(134, 13, 137, 17, T.WOOD);
  fill(136, 11, 153, 11, T.WOOD);
  // the mountain: the tunnel is 5 tiles tall, its ceiling runs all the way to the deep chamber
  fill(MN.MOUNT, 0, MN.END, 12, T.CLIFF);
  fill(243, 6, MN.END, 12, T.EMPTY);               // the deep chamber is taller; the tunnel ceiling overhangs its left side
  // crate stacks in the tunnel: climb them, jump to the ceiling, crawl over the guards
  fill(186, 15, 187, 17, T.WOOD);
  fill(208, 15, 209, 17, T.WOOD);
  fill(216, 13, 217, 15, T.CLIFF);                 // the roof sags: only a spore fits under it (rows 16-17)

  // ---- lights ----
  addLamp(26 * 16, 248, 56, 0.6, '255,200,120', 'porch');
  for (const c of MN.STREET) addLamp(c * 16 + 8, 234, 66, 0.8, '255,214,150', 'street');
  for (const c of MN.FLOOD) addLamp(c * 16 + 8, 176, 150, 0.9, '255,238,200', 'camp');
  addHang(182 * 16, 208, 238, 52, 0.62, '255,190,110', 0.04);
  addHang(203 * 16, 208, 238, 50, 0.6, '255,190,110', 0.06);
  addHang(222 * 16, 208, 238, 54, 0.62, '255,190,110', 0.04);
  addLamp(249 * 16, 150, 104, 0.8, '235,240,255', 'work');           // the army's work light in the chamber
  addLamp(MN.ARM_X, 276, 34, 0.55, '182,255,58', 'part');            // the crate glows
}
function mineDark(x) { return x < (MN.MOUNT - 2) * TILE ? TUNE.mine.town : TUNE.mine.mine; }

// Background art baked into the level canvas (the sky is the Level 2 night sky, drawn live).
function minePaint(g, e, info) {
  const rnd = mulberry(1313);
  const R = (x, y, w, h, c, ctx = g) => { ctx.fillStyle = c; ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h)); };
  const text = (s, x, y, c, size = 7, ctx = g) => { ctx.fillStyle = c; ctx.font = `bold ${size}px monospace`; ctx.fillText(s, x, y); };
  const M = MN.MOUNT * TILE, end = (MN.END + 1) * TILE;

  // hills behind the town
  g.fillStyle = '#141219';
  g.beginPath(); g.moveTo(0, 288);
  for (let x = 0; x <= M + 40; x += 20) g.lineTo(x, 226 + Math.sin(x * 0.006) * 16 + rnd() * 5 - Math.max(0, x - (M - 400)) * 0.18);
  g.lineTo(M + 40, 288); g.closePath(); g.fill();

  // ---- zone 1: the road into town ----
  R(4 * 16, 236, 3, 52, '#2c241a'); R(1.5 * 16, 236, 74, 18, '#3a2e20'); R(1.5 * 16, 236, 74, 1, '#58462e');
  text('DRYWELL', 2 * 16 + 4, 247, '#d8c8a0', 8); text('POP. 212', 2 * 16 + 4, 252 + 1, '#8a7a5a', 5);
  for (let x = 17 * 16; x < 47 * 16; x += 24) R(x, 264, 2, 24, '#2a2318');           // fence
  g.strokeStyle = '#2f281c'; for (const y of [270, 279]) { g.beginPath(); g.moveTo(17 * 16, y); g.lineTo(47 * 16, y); g.stroke(); }
  R(26 * 16 - 1, 240, 3, 48, '#2a2418'); R(26 * 16 - 6, 238, 12, 3, '#3a3020');         // porch lamp post

  // ---- zone 2: Main Street (false-front buildings, painted behind the street) ----
  const house = (c0, w, h, name, col) => {
    const x = c0 * 16, top = 288 - h;
    R(x, top, w, h, col); R(x, top, w, 2, '#4a3a28');
    for (let y = top + 6; y < 288; y += 5) R(x, y, w, 1, 'rgba(0,0,0,0.18)');             // planks
    R(x - 6, 236, w + 12, 4, '#2a2016'); R(x - 6, 240, w + 12, 2, '#18120c');            // the porch roof
    for (const px of [x - 4, x + w + 2]) R(px, 240, 2, 48, '#241c12');
    // windows: some lit (emissive), some dark
    for (let wx = x + 10; wx < x + w - 16; wx += 26) {
      const lit = rnd() < 0.45;
      R(wx, top + 16, 12, 14, lit ? '#3a2c18' : '#0c0a08');
      if (lit) R(wx + 1, top + 17, 10, 12, 'rgba(255,190,100,0.45)', e);
      if (top + 50 < 236) { const l2 = rnd() < 0.3; R(wx, top + 44, 12, 14, l2 ? '#3a2c18' : '#0c0a08'); if (l2) R(wx + 1, top + 45, 10, 12, 'rgba(255,190,100,0.4)', e); }
    }
    R(x + w / 2 - 8, 256, 16, 32, '#120e0a');                                            // door
    R(x + 6, top + 4, w - 12, 9, '#1e1810'); text(name, x + 9, top + 11, '#c8b890', 6);
  };
  house(50, 140, 104, 'GENERAL STORE', '#33281c');
  house(72, 96, 118, 'MINERS\' HALL', '#30261b');
  house(91, 130, 100, 'DRYWELL BANK', '#33291d');
  house(101, 140, 110, 'SUPPLY', '#2e251a');
  // a water tower over the roofs
  { const x = 97 * 16; g.strokeStyle = '#211a12'; g.lineWidth = 2; g.beginPath(); g.moveTo(x, 288); g.lineTo(x + 10, 150); g.moveTo(x + 40, 288); g.lineTo(x + 30, 150); g.stroke(); g.lineWidth = 1;
    R(x - 4, 118, 48, 34, '#2a2016'); R(x - 4, 118, 48, 2, '#463624'); text('DRYWELL', x, 140, '#6e5e44', 6); }
  for (const c of MN.STREET) { const x = c * 16 + 8; R(x - 1, 228, 3, 60, '#1e1a14'); R(x - 6, 224, 12, 5, '#2c261c'); }
  // an army jeep parked in the street
  R(84 * 16, 266, 44, 14, '#2d3324'); R(84 * 16 + 8, 256, 20, 10, '#232819'); text('ARMY', 84 * 16 + 10, 276, '#5a6248', 5);
  g.fillStyle = '#0c0c0c'; for (const wx of [84 * 16 + 8, 84 * 16 + 36]) { g.beginPath(); g.arc(wx, 282, 6, 0, Math.PI * 2); g.fill(); }

  // ---- zone 3: the mine yard ----
  { const y0 = 112 * 16, y1 = MN.MOUNT * 16;
    R(y0, 228, 80, 16, '#4a1414'); text('DRYWELL MINE NO. 2', y0 + 4, 239, '#e8d8c0', 6);
    R(y0 + 2, 246, 76, 8, '#2a2a20'); text('ARMY ORDER: NO ENTRY', y0 + 5, 252, '#a89870', 5);
    // the headframe over the old shaft
    const hx = 150 * 16;
    g.strokeStyle = '#2a2418'; g.lineWidth = 2;
    g.beginPath(); g.moveTo(hx - 30, 288); g.lineTo(hx - 6, 120); g.moveTo(hx + 30, 288); g.lineTo(hx + 6, 120); g.moveTo(hx + 30, 288); g.lineTo(hx + 70, 200); g.stroke();
    g.lineWidth = 1;
    for (let y = 136; y < 288; y += 20) { g.beginPath(); g.moveTo(hx - 28 + (y - 120) * 0.14 * -1 + 0, y); g.lineTo(hx + 28 - (y - 120) * 0.14 * -1 - 0, y); g.stroke(); }
    g.fillStyle = '#1a1610'; g.beginPath(); g.arc(hx, 120, 12, 0, Math.PI * 2); g.fill(); g.fillStyle = '#2a2418'; g.beginPath(); g.arc(hx, 120, 3, 0, Math.PI * 2); g.fill();
    // ore bin and carts
    R(134 * 16, 244, 60, 44, '#2a2016'); R(134 * 16, 244, 60, 2, '#463624');
    const cart = x => { R(x, 270, 26, 12, '#3a3a36'); R(x, 270, 26, 1, '#5a5a54'); R(x + 3, 266, 20, 4, '#2c241a'); g.fillStyle = '#0c0c0c'; g.beginPath(); g.arc(x + 6, 284, 4, 0, Math.PI * 2); g.arc(x + 20, 284, 4, 0, Math.PI * 2); g.fill(); };
    cart(122 * 16); cart(157 * 16); cart(164 * 16);
    for (const c of MN.FLOOD) { const x = c * 16 + 8; R(x - 1, 176, 3, 112, '#2a2c2c'); R(x - 10, 170, 20, 7, '#33373a'); R(x - 8, 176, 16, 2, '#fff4dc', e); }
    // rails from the yard into the mine
    R(y0, 285, y1 - y0 + 1600, 1, '#4a4440'); for (let x = y0; x < end; x += 12) R(x, 286, 6, 2, '#2a2016');
  }

  // ---- the mountain: face, timber portal, tunnel, deep chamber ----
  g.fillStyle = '#1a1416';
  g.beginPath(); g.moveTo(M - 40, 288); g.lineTo(M - 10, 150); g.lineTo(M + 60, 40); g.lineTo(end, 0); g.lineTo(end, 288); g.closePath(); g.fill();
  R(M, 208, end - M, 80, '#120e0d');                                   // the tunnel's back wall
  for (let x = M + 10; x < 243 * 16; x += 96) {                        // timber supports (behind you)
    R(x, 208, 5, 80, '#2a2016'); R(x + 40, 208, 5, 80, '#2a2016'); R(x - 2, 208, 49, 6, '#33281a');
  }
  R(M - 8, 200, 8, 88, '#3a2c1c'); R(M - 8, 200, 40, 9, '#3a2c1c'); text('SHAFT 2', M + 2, 207, '#c8b890', 5);
  R(243 * 16, 96, end - 243 * 16, 192, '#130f0e');                     // the chamber's back wall
  // the army's camp in the chamber
  { const x = 244 * 16;
    R(x, 262, 50, 4, '#3a3d38'); R(x + 4, 266, 3, 22, '#2a2c2a'); R(x + 43, 266, 3, 22, '#2a2c2a');                   // a table
    R(x + 8, 252, 16, 10, '#2a2f2a'); R(x + 10, 254, 12, 6, 'rgba(120,255,140,0.55)', e);                                // a field monitor
    R(x + 30, 254, 12, 8, '#4a4a40');
    R(248 * 16, 130, 2, 158, '#2a2c2c'); R(248 * 16 - 8, 140, 18, 8, '#33373a');                                       // the work light's stand
    R(x + 70, 248, 40, 40, '#3c4033'); R(x + 70, 248, 40, 1, '#5e6450'); text('XA-000 / BIO', x + 72, 270, '#7a7a64', 5); // a crate
    R(257 * 16, 240, 34, 48, '#2d3324'); R(257 * 16, 240, 34, 2, '#454c36');
  }

  // ---- tiles ----
  for (let r = 0; r < info.H; r++) for (let c = 0; c <= MN.END + 2; c++) {
    const t = info.get(c, r); if (t !== T.SAND && t !== T.CLIFF && t !== T.WOOD) continue;
    const x = c * TILE, y = r * TILE;
    const up = info.get(c, r - 1) === T.EMPTY, dn = info.get(c, r + 1) === T.EMPTY;
    const lf = info.get(c - 1, r) === T.EMPTY, rt = info.get(c + 1, r) === T.EMPTY;
    if (t === T.SAND) {
      R(x, y, 16, 16, r === 18 ? '#2a221a' : '#1d1712');
      if (up) { R(x, y, 16, 2, '#4a3c2c'); R(x, y + 2, 16, 1, '#382e22'); if (rnd() < 0.3) R(x + rnd() * 12, y + 4, 4, 1, '#3e3226'); }
      for (let k = 0; k < 3; k++) R(x + rnd() * 15, y + 3 + rnd() * 12, 1, 1, rnd() < 0.5 ? '#362b21' : '#171310');
    } else if (t === T.WOOD) {
      R(x, y, 16, 16, '#4a3824'); R(x, y + 7, 16, 1, '#2e2216'); R(x, y + 15, 16, 1, '#2e2216');
      R(x + (r % 2 ? 4 : 11), y, 1, 16, '#2e2216');
      if (up) R(x, y, 16, 2, '#6a5236');
      if (lf) R(x, y, 1, 16, '#5a4630');
      if (rt) R(x + 15, y, 1, 16, '#22180e');
    } else {
      R(x, y, 16, 16, '#28201e');
      for (let k = 0; k < 2; k++) R(x + rnd() * 12, y + rnd() * 12, 3 + rnd() * 4, 2, rnd() < 0.5 ? '#312624' : '#1e1715');
      if (up) { R(x, y, 16, 2, '#56443a'); R(x, y + 2, 16, 1, '#3b2e28'); }
      if (dn) { R(x, y + 13, 16, 3, '#140f0e'); if (rnd() < 0.25) R(x + rnd() * 14, y + 16, 1, 2 + rnd() * 3, '#1a1412'); }   // little roots and drips under the ceiling
      if (lf) R(x, y, 1, 16, '#483830');
      if (rt) R(x + 15, y, 1, 16, '#160f0e');
    }
  }
  // the two solid buildings get windows and signs over their planks
  const front = (c0, c1, r0, name) => {
    const x = c0 * 16, w = (c1 - c0 + 1) * 16, top = r0 * 16;
    R(x - 2, top - 3, w + 4, 3, '#2a2016');
    R(x + 4, top + 6, w - 8, 9, '#1e1810'); text(name, x + 7, top + 13, '#c8b890', 5);
    for (let wx = x + 10; wx < x + w - 12; wx += 30) { const lit = rnd() < 0.5; R(wx, top + 24, 12, 14, lit ? '#3a2c18' : '#0c0a08'); if (lit) R(wx + 1, top + 25, 10, 12, 'rgba(255,190,100,0.45)', e); }
    R(x + w / 2 - 8, 256, 16, 32, '#120e0a');
  };
  front(60, 65, 11, 'ASSAY OFFICE'); front(84, 89, 12, 'HOTEL');
  // the conveyor: rollers under the belt, legs down to the bin
  for (let x = 136 * 16 + 6; x < 154 * 16; x += 14) { R(x, 192, 4, 3, '#1a140e'); }
  R(153 * 16 + 6, 192, 3, 96, '#241c12');
}

// ---------- start / respawn ----------
function spawnMineEnemies() {
  const hp = TUNE.mine.guardHp;
  const g = (c, o) => new Enemy('guard', c * 16, Object.assign({ hp }, o));
  const bat = (c, o) => new Enemy('guard', c * 16, Object.assign({ hp, weapon: 'baton' }, o));
  const dog = (c, o) => new Enemy('dog', c * 16, Object.assign({ hp: TUNE.mine.dogHp }, o));
  const h1 = g(74, { a: 68 * 16, b: 82 * 16, face: 1, zone: 2 }), h2 = g(144, { a: 140 * 16, b: 151 * 16, face: 1, zone: 3 });
  const miner = (c, a, b, face, zone) => { const e = new Enemy('tech', c * 16, { a: a * 16, b: b * 16, face, zone }); e.crew = true; e.miner = true; return e; };
  G.enemies = [
    // 1: the road in. One looks the wrong way, one walks the fence.
    g(24, { state: 'idle', face: 1, noTurn: true, zone: 1 }),
    bat(40, { a: 32 * 16, b: 47 * 16, face: -1, zone: 1 }),
    // 2: Main Street, cut in three by the buildings. The middle has a dog with its handler.
    bat(55, { state: 'idle', face: -1, zone: 2 }),
    h1, dog(70, { follow: h1, a: 67 * 16, b: 83 * 16, face: 1, zone: 2 }), miner(80, 67, 83, -1, 2),
    g(104, { a: 92 * 16, b: 114 * 16, face: -1, zone: 2 }), miner(94, 91, 115, 1, 2),
    // 3: the mine yard: floodlit at both ends, a dog in the dark middle under the conveyor
    g(127, { state: 'idle', face: -1, zone: 3 }), miner(119, 117, 133, 1, 3),
    h2, dog(146, { follow: h2, a: 139 * 16, b: 152 * 16, face: -1, zone: 3 }),
    g(164, { state: 'idle', face: -1, noTurn: true, zone: 3 }), miner(158, 155, 167, -1, 3),
    // 4: the tunnel
    g(191, { state: 'idle', face: 1, noTurn: true, zone: 4 }),
    g(200, { a: 194 * 16, b: 206 * 16, face: -1, zone: 4 }),
    dog(211, { state: 'idle', face: -1, noTurn: true, zone: 4 }), g(213, { state: 'idle', face: 1, noTurn: true, zone: 4 }),
    g(224, { a: 219 * 16, b: 230 * 16, face: -1, zone: 4 }),
    // 5: the deep chamber: a small group round the crate
    g(240, { state: 'idle', face: -1, noTurn: true, zone: 5 }),
    dog(247, { a: 244 * 16, b: 252 * 16, face: 1, zone: 5 }),
    g(251, { state: 'idle', face: -1, zone: 5 }),
  ];
  G.boss = null;
}

function startLevel3() {
  Level.buildCustom(3, mineLayout, minePaint, (MN.END + 1) * TILE, mineDark);
  spawnMineEnemies();
  FX.reset(); UI.reset(); Tut1.reset(true);
  G.level = 3; G.form = 'spore'; G.state = 'play';
  G.flags = {}; G.feedCd = 0; G.feedsByZone = {}; G.seq = null; G.exec = null; G.feed = null; G.mut = null; G.launch = null; G.boss = null;
  G.time = 0; G.lastAlarm = -99;
  G.crash = { cp: 0, disg: null, grab: null, arm: null, t: 0, atk: null, atkCd: 0, take: null, feed: null, jHeld: 0, kills: 0, takes: 0, alarms: 0 };
  newMineSpore(MN.START.x, MN.START.y);
  G.checkpoint = { ...MN.START };
  G.camX = 0; G.camY = 0;
  writeSave({ reached: Math.max(3, loadSave().reached || 0) });
  UI.radio('[DRYWELL] Checkpoint to all posts. Curfew stays on. Nobody goes near Shaft 2.', 2.5);
}
function newMineSpore(x, y) {
  const p = new Player(x, y);
  p.hp = p.maxHp = TUNE.mine.sporeHp;
  G.player = p;
}
function mineRespawn() {
  const C = G.crash;
  FX.parts = []; FX.red = 0; FX.zoomTarget = 0; FX.emitters.length = 0;
  spawnMineEnemies();
  G.enemies = G.enemies.filter(e => e.zone > C.cp);       // the areas you already cleared stay cleared
  C.disg = null; C.atk = null; C.take = null; C.feed = null;
  G.feedsByZone = {}; G.feedCd = 0;
  newMineSpore(G.checkpoint.x, G.checkpoint.y);
  G.state = 'play';
  UI.radio(pick(['[DRYWELL] ...got it. Whatever it was. Burn it.', '[DRYWELL] It was small. Fast. It went for the throat.', '[DRYWELL] Check under the porches. Check EVERYTHING.']), 0.6);
}

// Guards close to a fight hear it.
function mineNoise(x, src) {
  for (const e of G.enemies) {
    if (!e.active || e.crew || e.state === 'alert' || e.state === 'flee') continue;
    if (Math.abs(e.x - x) < TUNE.mine.noise && e !== src) { e.state = 'alert'; e.sus = 1; e.calledIn = true; e.last = { x: G.player.cx, y: G.player.cy }; }
  }
  if (G.time - G.lastAlarm > 8) {
    G.lastAlarm = G.time; G.crash.alarms++;
    Sfx.play('alarm'); FX.alarmT = 3;
    UI.radio(pick(['[DRYWELL] Contact! It\'s IN the town!', '[DRYWELL] It took Miller- it TOOK him-', '[DRYWELL] Small, on the ground- shoot it! SHOOT IT!']));
  }
}

// ---------- play ----------
const unaware = e => ['patrol', 'idle', 'suspicious'].includes(e.state);
function updateMine(dt) {
  const p = G.player, C = G.crash, f = G.flags;
  C.t += dt;
  G.feedCd = Math.max(0, G.feedCd - dt);
  C.atkCd = Math.max(0, C.atkCd - dt);
  if (C.disg) updateDisguise(dt);
  else {
    C.target = findTake();
    C.grab = C.target ? null : findCrew();
    C.corpse = C.target || C.grab ? null : findMineCorpse();
    if (Input.hit('hunt')) {
      if (C.target) { startTake(C.target); return; }
      if (C.grab) { startDisguise(C.grab); }
      else if (C.corpse) { if (startMineFeed(C.corpse)) return; }
      else if (Math.abs(p.cx - MN.ARM_X) < 20 && p.state === 'floor') { startLarmGet(); return; }
    }
    if (!C.disg) {
      mineStrike(dt);
      p.mouth = C.target || C.grab ? approach(p.mouth, 1, 0.08) : approach(p.mouth, 0, 0.05);
      p.update(dt);
    }
  }
  for (const e of G.enemies) e.update(dt, p, G);
  dogsSniff(dt);

  // a fight in the open spreads
  for (const e of G.enemies) {
    if (e.state !== 'alert') e.calledIn = false;
    else if (e.active && !e.crew && !e.calledIn) { e.calledIn = true; mineNoise(e.x, e); }
  }

  let lit = C.disg ? 0 : Level.lightAt(p.cx, p.cy);
  if (!C.disg) for (const e of G.enemies) if (e.inCone(p.cx, p.cy)) lit = 1;
  G.exposure = lit;

  for (let i = C.cp; i < MN.CPS.length; i++) if (p.cx > MN.CPS[i] * TILE && !C.disg && p.state === 'floor') { C.cp = i + 1; G.checkpoint = { x: safeX(MN.CPS[i] * TILE + 4), y: 288 - 12 }; }

  minePrompts(dt);
  if (!C.disg && Math.abs(p.cx - MN.ARM_X) < 20 && p.state === 'floor' && !C.target) UI.mark(MN.ARM_X, 262, 'use', 'E');

  if (p.hp <= 0) {
    G.state = 'dead'; G.deadT = 0;
    FX.burst(p.cx, p.cy, { n: 50, col: COL.goo, spd: 4, wall: 0.03 });
    FX.burst(p.cx, p.cy, { n: 8, col: ['#4e3f58', '#2f2538'], spd: 3, size: [2, 3], kind: 'gib', bounce: 1 });
    FX.shake(0.7); FX.stop(0.2); Sfx.play('screech'); Sfx.play('wet');
    p.visible = false; UI.clear(); C.atk = null;
  }
}

// ---------- dogs: they smell you, even inside a host (Omer 16.12) ----------
function dogsSniff(dt) {
  const C = G.crash, d = C.disg;
  for (const e of G.enemies) {
    if (e.kind !== 'dog' || !e.alive || !e.active) continue;
    const host = d && d.e;
    const near = host && Math.abs(host.x - e.x) < TUNE.mine.smell && e.state !== 'alert';
    e.sniff = near ? (e.sniff || 0) + dt : Math.max(0, (e.sniff || 0) - dt);
    if (near) {
      e.face = Math.sign(host.x - e.x) || e.face;
      e.sus = Math.min(1, e.sus + dt * (1 / TUNE.mine.sniffTime + 0.22));   // + what the AI takes off while it can't see you
      e.last = { x: host.x, y: host.chestY };
      if (e.sus >= 1) { e.state = 'alert'; G.alertAround({ x: e.x, y: e.eyeY, last: e.last }); }
      if (!e.growled) { e.growled = true; Sfx.play('growl'); e.say('grrrr...', 1.4); if (e.follow && e.follow.alive) e.follow.say('What is it, boy?', 1.8); }
      if (!G.flags.tDog) { G.flags.tDog = true; UI.say('A DOG.', 'it smells you, even inside a miner'); }
    } else if (!e.sniff) e.growled = false;
    if (e.state === 'alert' && !e.barked) { e.barked = true; Sfx.play('bark'); e.say('WOOF! WOOF!', 1.2); }
    if (e.state !== 'alert') e.barked = false;
    // the bark gives the host away: it collapses, and you're out in the open
    if (host && e.state === 'alert' && Math.abs(host.x - e.x) < 160) {
      endDisguise(); G.flags.smelled = true;
      G.alertAround({ x: e.x, y: e.eyeY, last: { x: G.player.cx, y: G.player.cy } });
      UI.say('SMELLED.', 'the dog knows. fight, or run for the dark');
      return;
    }
  }
}

// ---------- the right arm: J strikes ----------
function strikeFace(p) { return p.state === 'wall' ? -p.side : p.face; }
function mineStrike(dt) {
  const p = G.player, C = G.crash;
  C.jHeld = Input.held('light') ? C.jHeld + dt : 0;
  if (C.jHeld > TUNE.holdForHeavy + 0.15 && !G.flags.noHeavy) { G.flags.noHeavy = true; UI.say('NO LEFT ARM.', 'heavy hits come back with it'); }
  if (C.atk) {
    C.atk.t += dt;
    if (!C.atk.hit && C.atk.t >= 0.07) { C.atk.hit = true; strikeHits(C.atk.face); }
    if (C.atk.t >= 0.24) C.atk = null;
  }
  if (Input.hit('light') && !C.atk && C.atkCd <= 0 && ['floor', 'air', 'wall'].includes(p.state)) {
    C.atk = { t: 0, hit: false, face: strikeFace(p), ang: rand(-0.4, 0.4) };
    C.atkCd = TUNE.mine.strikeCd;
    Sfx.play('whoosh'); G.flags.struck = true;
  }
}
function strikeHits(face) {
  const p = G.player;
  let any = false;
  for (const e of G.enemies) {
    if (!e.alive || !e.active || e.crew) continue;
    const fwd = (e.x - p.cx) * face;
    if (fwd < -8 || fwd > TUNE.mine.reach || p.cy < e.y - 62 || p.cy > e.y + 4) continue;
    const quiet = unaware(e);
    const killed = e.takeHit(TUNE.mine.dmg, face, 2.4, {}, G);
    any = true;
    Sfx.play('hitLight'); Sfx.play('wet');
    if (killed) { G.crash.kills++; G.flags.mineKill = true; }
    if (quiet || !killed) mineNoise(e.x, e);
  }
  if (any) { FX.stop(0.04); FX.shake(0.15); }
}

// ---------- E: takedowns (from behind, from the ceiling, or a staggered / last-HP guard) ----------
function findTake() {
  const p = G.player;
  let best = null, bd = 1e9;
  for (const e of G.enemies) {
    if (!e.alive || !e.active || e.crew) continue;
    const dx = e.x - p.cx, adx = Math.abs(dx);
    const weak = e.hp <= 1;                                  // the last HP: E finishes it (a stagger alone isn't enough)
    let from = null;
    if (p.state === 'floor' && Math.abs(p.y + p.h - e.y) < 6 && adx < 26) {
      const behind = (p.cx - e.x) * e.face < 0;
      if ((unaware(e) && behind) || weak) from = 'floor';
    } else if (p.state === 'ceil' && adx < 32 && e.eyeY > p.cy && e.eyeY - p.cy < 120 && Level.los(p.cx, p.cy + 8, e.x, e.eyeY)) {
      if (unaware(e) || weak) from = 'above';
    }
    if (from && adx < bd) { bd = adx; best = { e, from }; }
  }
  return best;
}
function startTake(h) {
  const p = G.player, e = h.e, C = G.crash;
  G.state = 'mtake';
  C.take = { t: 0, e, from: h.from, x0: p.x, y0: p.y, done: false, silent: unaware(e) };
  C.atk = null;
  e.state = 'held'; e.vx = 0; e.moving = false; e.speech = null; e.pose = { flail: 1 };
  p.state = 'locked'; p.inv = 1; p.face = Math.sign(e.x - p.cx) || p.face; p.lf = p.face;
  UI.clear(); Sfx.play('squish');
  if (h.from === 'above') Sfx.play('whoosh');
}
function updateTake(dt) {
  const p = G.player, C = G.crash, k = C.take, e = k.e;
  k.t += dt; e.t += dt; p.t += dt;
  if (k.from === 'above') {
    const a = Math.min(1, k.t / 0.18);
    p.x = lerp(k.x0, e.x - p.w / 2 - p.face * 2, a); p.y = lerp(k.y0, e.eyeY - 14, a * a);
  } else p.x = lerp(k.x0, e.x - p.w / 2 - p.face * 10, Math.min(1, k.t / 0.12));
  if (k.t > 0.24 && !k.done) {
    k.done = true;
    e.hp = 0; e.die(p.face, 1.4, { exec: true });
    FX.burst(e.x, e.chestY - 6, { n: 30, col: COL.blood, spd: 3, ang: -Math.PI / 2, spread: 1.4, wall: 0.03 });
    FX.shake(0.35); FX.stop(0.08); Sfx.play('bone'); Sfx.play('squelch'); Sfx.play('grunt');
    if (k.silent) p.hp = Math.min(p.maxHp, p.hp + TUNE.mine.takeHeal);   // only a silent takedown heals
    C.takes++; G.flags.took = true; if (k.from === 'above') G.flags.tookAbove = true;
  }
  if (k.t > 0.55) {
    C.take = null; G.state = 'play';
    p.state = 'air'; p.vy = k.from === 'above' ? 1 : -1.5; p.vx = 0; p.noStick = 8; p.inv = 0.3;
    if (p.overlaps()) { p.x = e.x - p.w / 2; p.y = 288 - p.h; p.state = 'floor'; }
  }
}

// ---------- E: feeding on a body ----------
function findMineCorpse() {
  const p = G.player;
  if (p.state !== 'floor') return null;
  return G.enemies.find(e => !e.alive && e.fresh && !e.devoured && e.state === 'dead' && !e.crew && Math.abs(e.x + e.deadDir * 18 - p.cx) < 30) || null;
}
function startMineFeed(e) {
  const why = feedBlock(e);
  if (why) { UI.say('SATED.', why === 'cooldown' ? `wait ${Math.ceil(G.feedCd)}s` : 'nothing more to gain here'); if (why === 'zone') e.devoured = true; return false; }
  const p = G.player;
  G.state = 'mfeed'; G.crash.feed = { e, t: 0, beat: 0 };
  p.state = 'locked'; p.face = Math.sign(e.x + e.deadDir * 18 - p.cx) || p.face; p.lf = p.face; G.crash.atk = null;
  return true;
}
function updateMineFeed(dt) {
  const p = G.player, f = G.crash.feed;
  f.t += dt; p.t += dt;
  p.mouth = 1;
  const beat = Math.floor(f.t / 0.2);
  if (beat !== f.beat) {
    f.beat = beat; Sfx.play(beat % 2 ? 'squelch' : 'bone');
    FX.burst(p.cx + p.face * 8, p.cy, { n: 6, col: COL.blood, spd: 1.6, ang: -Math.PI / 2, spread: 1.2 });
  }
  if (f.t >= 0.9) {
    Sfx.play('feed');
    f.e.devoured = true;
    p.hp = Math.min(p.maxHp, p.hp + TUNE.mine.feedHeal);
    G.feedCd = TUNE.feedCooldown;
    G.feedsByZone[f.e.zone] = (G.feedsByZone[f.e.zone] || 0) + 1;
    FX.flash(p.cx, p.cy, 60, 0.5, COL.alienRGB, 0.3);
    G.flags.fed = true;
    G.crash.feed = null; p.state = 'floor'; p.mouth = 0; G.state = 'play';
  }
}

// ---------- prompts and the quest line ----------
function minePrompts(dt) {
  const p = G.player, C = G.crash, f = G.flags;
  if (C.disg) { UI.say('HIDDEN.', 'A / D walk · E get out'); return; }
  const markEyes = es => { for (const e of es) UI.mark(e.x, e.eyeY - 4, 'danger'); };
  if (C.target) UI.mark(C.target.e.x, C.target.e.eyeY - 12, 'prey', 'E');
  const alerted = G.enemies.filter(e => e.active && e.state === 'alert' && e.armed && Math.abs(e.x - p.cx) < 360);
  if (alerted.length) {
    markEyes(alerted);
    if (C.target) { UI.say('TAKE IT.', 'E: finish it'); return; }
    if (alerted.length >= 3) { UI.say('RUN.', 'too many. get into the dark'); return; }
    UI.say('FIGHT.', 'J strike · E finishes a guard on his last HP'); return;
  }
  if (C.target) { UI.say(C.target.from === 'above' ? 'DROP ON HIM.' : 'BEHIND HIM.', 'E: take him down, no noise'); return; }
  const sus = G.enemies.filter(e => e.active && e.state === 'suspicious' && Math.abs(e.x - p.cx) < 300);
  if (sus.length) { markEyes(sus); UI.say('FREEZE.', 'get out of the light'); return; }
  const dogNear = G.enemies.find(e => e.kind === 'dog' && e.alive && e.active && Math.abs(e.x - p.cx) < 200);
  if (dogNear && !f.tDog) { f.tDog = true; UI.mark(dogNear.x, dogNear.eyeY - 6, 'danger'); UI.say('A DOG.', 'it smells you, even in the dark or inside a miner'); return; }
  if (C.grab) { UI.mark(C.grab.e.x, C.grab.e.eyeY - 12, 'prey', 'E'); UI.say('HIDE INSIDE.', 'E: miners can\'t fight. you can\'t attack from inside'); return; }
  if (C.corpse && p.hp < p.maxHp) { UI.mark(C.corpse.x + C.corpse.deadDir * 18, C.corpse.y - 14, 'prey', 'E'); UI.say('FEED.', 'E: eat to heal'); return; }
  if (C.t > 1.2 && !f.tArm) { f.tArm = true; UI.say('ONE ARM.', 'J strike · sneak up behind and press E'); return; }
  if (!f.tRoof && p.cx > 57 * TILE) { f.tRoof = true; UI.say('CLIMB.', 'walk into the wall, W to climb. hang under the porch roofs'); return; }
  if (!f.tYard && p.cx > 112 * TILE) { f.tYard = true; UI.say('TOO BRIGHT TO SNEAK.', 'ride a miner, or climb the ore bin to the conveyor'); return; }
  if (!f.tCrates && p.cx > 180 * TILE) { f.tCrates = true; UI.say('CLIMB THE CRATES.', 'jump to the ceiling, drop on them with E'); return; }
  if (!f.tLow && p.cx > 212 * TILE) { f.tLow = true; UI.say('SQUEEZE UNDER.', 'only something small fits under the rock'); return; }
  if (!f.tLarm && p.cx > 236 * TILE) { f.tLarm = true; UI.say('YOUR LEFT ARM.', 'it is in the glowing crate'); return; }
}

function mineObjective() {
  const C = G.crash;
  if (!C) return null;
  if (C.cp < 1) return { text: 'GET INTO TOWN', why: 'One arm. Light hits only. Take them one at a time.' };
  if (C.cp < 2) return { text: 'CROSS MAIN STREET', why: 'The army holds the town. Stay out of the lamps.' };
  if (C.cp < 3) return { text: C.disg ? 'WALK PAST THE GUARDS' : 'GET INTO THE MINE', why: 'Floodlights. Hide inside a miner, or fight.' };
  if (C.cp < 4) return { text: 'GO DOWN SHAFT 2', why: 'Your left arm is at the bottom.' };
  return { text: 'TAKE YOUR LEFT ARM BACK (E)', why: 'It is in the glowing crate.' };
}

// ---------- the left arm ----------
function startLarmGet() {
  G.state = 'larmGet'; G.crash.arm = { t: 0, marks: {} };
  G.player.state = 'locked';
  UI.clear();
  Sfx.play('crack'); Sfx.play('glass'); FX.shake(0.4);
  FX.burst(MN.ARM_X, 270, { n: 18, col: ['#3c4033', '#5e6450', '#2a2d24'], spd: 3, size: [2, 4], kind: 'gib', bounce: 1, stain: false, ang: -Math.PI / 2, spread: 1.2 });
}
function updateLarmGet(dt) {
  const a = G.crash.arm, p = G.player;
  a.t += dt; p.t += dt;
  for (const e of G.enemies) e.t += dt;
  const once = (k, fn) => { if (!a.marks[k]) { a.marks[k] = true; fn(); } };
  if (a.t > 1.6) once('merge', () => {
    FX.white = 0.6; FX.shake(0.9); FX.stop(0.2); FX.ca = 1.2; Sfx.play('roar'); Sfx.play('bone');
    FX.burst(p.cx, p.cy, { n: 40, col: COL.goo, spd: 4, spread: Math.PI });
    UI.say('LEFT ARM.', '');
  });
  if (a.t > 4.2) once('end', () => {
    writeSave({ reached: 4, parts: ['rarm', 'larm'] });
    G.flags.l3done = true; G.state = 'end'; G.endT = 0;
  });
}

// ---------- world drawing ----------
function drawMineWorld(c, cx, cy) {
  const t = G.time;
  // street lamp heads and the porch lamp
  for (const l of Level.lamps) {
    const x = Math.round(l.x - cx), y = Math.round(l.y - cy);
    if (x < -30 || x > VW + 30) continue;
    if (l.kind === 'street') { c.fillStyle = '#2c261c'; c.fillRect(x - 6, y - 10, 12, 4); c.fillStyle = '#ffe6b0'; c.fillRect(x - 3, y - 6, 6, 4); }
    else if (l.kind === 'porch') { c.fillStyle = '#ffd890'; c.fillRect(x - 2, y - 8, 4, 5); }
    else if (l.kind === 'work') { c.fillStyle = '#33373a'; c.fillRect(x - 10, y - 6, 20, 9); c.fillStyle = '#f4f6ff'; c.fillRect(x - 8, y + 3, 16, 2); }
  }
  // the crate with the arm (open once the arm is out)
  const arm = G.crash && G.crash.arm;
  const x = MN.ARM_X - cx, y = 288 - cy;
  if (x > -40 && x < VW + 40) {
    c.fillStyle = '#3c4033'; c.fillRect(Math.round(x - 12), y - 20, 24, 20);
    c.fillStyle = '#5e6450'; c.fillRect(Math.round(x - 12), y - 20, 24, 1);
    if (!arm) { c.fillStyle = '#2a2d24'; c.fillRect(Math.round(x - 13), y - 23, 26, 4); }
    c.fillStyle = `rgba(182,255,58,${0.5 + 0.3 * Math.sin(t * 3)})`;
    for (let k = 0; k < 3; k++) c.fillRect(Math.round(x - 9 + k * 7), y - 14, 4, 1);
  }
}
function drawLarmFloat(c, cx, cy) {
  const a = G.crash && G.crash.arm;
  if (!a || a.t > 1.7) return;
  const p = G.player, k = Math.min(1, a.t / 1.5);
  const ax = lerp(MN.ARM_X, p.cx, easeOut(k)) - cx, ay = lerp(262, p.cy - 4, easeOut(k)) - cy - Math.sin(k * Math.PI) * 20;
  c.save(); c.translate(Math.round(ax), Math.round(ay)); c.rotate(0.6 - a.t * 2); c.scale(-1, 1);
  drawBodyPart(c, 'larm', 1);
  c.restore();
}
// The spore's right arm: a thin hooked limb on its front, that lashes out on J and stabs on E.
function drawMineArm(c, cx, cy) {
  const p = G.player, C = G.crash;
  if (!p.visible || !C) return;
  const x0 = p.cx - cx, y0 = p.cy - cy;
  if (C.take && C.take.e) {
    const e = C.take.e, k = Math.min(1, C.take.t / 0.22);
    drawTendril(c, x0, y0, lerp(x0, e.x - cx, k), lerp(y0, e.chestY - 4 - cy, k), G.time, 1);
    return;
  }
  if (C.atk) {
    const k = C.atk.t / 0.24, out = Math.sin(Math.min(1, k * 1.4) * Math.PI);
    const ang = C.atk.ang + (k - 0.5) * 1.4 * -C.atk.face;
    const L = 8 + out * (TUNE.mine.reach - 4);
    drawTendril(c, x0, y0, x0 + C.atk.face * Math.cos(ang) * L, y0 + Math.sin(ang) * L - 2, G.time, out);
    return;
  }
  if (C.feed) { drawTendril(c, x0, y0, x0 + p.face * 12, y0 + 6, G.time, 1); return; }
  // at rest: tucked along the body, twitching
  const rot = p.rotation(), f = p.state === 'ceil' ? -p.lf : p.lf;
  c.save(); c.translate(Math.round(x0), Math.round(y0)); c.rotate(rot);
  const tw = Math.sin(p.t * 5) * 1.5 + (p.moving || 0) * Math.sin(p.walk * 2) * 2;
  drawTendril(c, f * 4, 0, f * 14, 3 + tw, G.time, 0.2);
  c.restore();
}
function drawMineGlow(c, cx, cy) {
  // the work light's beam in the chamber
  const wl = Level.lamps.find(l => l.kind === 'work');
  if (wl) {
    const x = wl.x - cx, y = wl.y - cy;
    if (x > -160 && x < VW + 160) {
      const g = c.createLinearGradient(x, y, x, 288 - cy);
      g.addColorStop(0, 'rgba(235,240,255,0.16)'); g.addColorStop(1, 'rgba(235,240,255,0.03)');
      c.fillStyle = g; c.beginPath(); c.moveTo(x - 8, y + 4); c.lineTo(x - 70, 288 - cy); c.lineTo(x + 70, 288 - cy); c.lineTo(x + 8, y + 4); c.closePath(); c.fill();
    }
  }
  drawHostEyes(c, cx, cy);
  if (G.camX + VW < (MN.MOUNT - 4) * TILE) drawMoonGlow(c, cx);
  if (G.crash && G.crash.arm) { const a = G.crash.arm; c.save(); c.globalAlpha = Math.min(1, a.t); drawLarmFloat(c, cx, cy); c.restore(); }
  // dust falling in the tunnel
  if (G.state === 'play' && Math.random() < 0.12 && G.camX > (MN.MOUNT - 30) * TILE) {
    const x = G.camX + Math.random() * VW;
    if (Level.solidPx(x, 205) && !Level.solidPx(x, 212)) FX.parts.push({ x, y: 210, vx: 0, vy: 0, g: 0.1, life: 1.6, col: '#5a4a3a', size: 1, stain: false, wall: 0, kind: 'drip', bounce: 0 });
  }
}

// ---------- end card ----------
function drawLevel3End(s, k, cx) {
  const C = G.crash || {}, mins = Math.floor(G.time / 60), secs = Math.floor(G.time % 60);
  s.fillStyle = COL.alien; s.font = `bold ${Math.round(24 * k)}px "Courier New", monospace`;
  s.fillText('YOUR LEFT ARM IS BACK.', cx + rand(-0.6, 0.6) * k, OY + 84 * k);
  s.shadowBlur = 0;
  s.fillStyle = '#9aa58a'; s.font = `${Math.round(8 * k)}px "Courier New", monospace`;
  s.fillText(`LEVEL 3 · MINING TOWN · complete     time  ${mins}:${String(secs).padStart(2, '0')}     takedowns  ${C.takes || 0}     alarms  ${C.alarms || 0}`, cx, OY + 112 * k);
  const parts = [['head', 0, -46], ['chest', 0, -18], ['rarm', -26, -20], ['larm', 26, -20], ['legs', 0, 14]];
  s.save(); s.translate(cx, OY + 196 * k); s.scale(k * 1.3, k * 1.3);
  for (const [part, x, y] of parts) {
    s.save(); s.translate(x, y); if (part === 'larm') s.scale(-1, 1);
    s.globalAlpha = part === 'rarm' || part === 'larm' ? 1 : 0.18; drawBodyPart(s, part, part === 'rarm' || part === 'larm' ? 1.2 : 1.5);
    s.restore();
  }
  s.restore();
  s.globalAlpha = 1;
  s.fillStyle = '#d8e0c0'; s.font = `${Math.round(8 * k)}px "Courier New", monospace`;
  s.fillText('BODY 2 / 5     hold J: heavy hits are back', cx, OY + 252 * k);
  s.fillStyle = '#6d7663';
  s.fillText('Your legs are in the salvage yard. Level 4 is coming soon.', cx, OY + 276 * k);
  s.fillStyle = '#d8e0c0';
  s.fillText('Press R to play Level 3 again', cx, OY + 306 * k);
}
