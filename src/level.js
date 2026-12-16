'use strict';
// The facility: a tile grid plus a procedurally painted background.
// Layout follows the concept art: a vent duct (rows 4-7) running above a corridor (rows 10-17),
// separated by a grate floor. Vents (2 tiles tall) connect the layers.
const Level = (() => {
  const W = 640, H = 23;
  const grid = new Uint8Array(W * H);
  const lamps = [], vents = [], doors = [];
  const L = {};

  const get = (c, r) => (c < 0 || r < 0 || c >= W || r >= H) ? T.ROCK : grid[r * W + c];
  const set = (c, r, v) => { if (c >= 0 && r >= 0 && c < W && r < H) grid[r * W + c] = v; };
  const fill = (c0, r0, c1, r1, v) => { for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) set(c, r, v); };

  // Region bounds in pixels (used by AI and art).
  const REG = {
    cell: { x0: 32, x1: 224, y0: 64, y1: 288 },
    duct: { x0: 224, x1: 2368, y0: 64, y1: 128 },
    corr: { x0: 256, x1: 1904, y0: 160, y1: 288 },
    lab: { x0: 1920, x1: 2352, y0: 160, y1: 288 },
    sec: { x0: 2368, x1: 4144, y0: 160, y1: 288 },   // Security Wing (host combat)
    arch: { x0: 4160, x1: 4752, y0: 80, y1: 288 },    // Xeno-Archive
    cont: { x0: 4768, x1: 6736, y0: 160, y1: 288 },   // Containment Wing
    fan: { x0: 5632, x1: 6176, y0: 96, y1: 288 },     // fan hall (taller)
    surg: { x0: 6752, x1: 7312, y0: 112, y1: 288 },   // Surgical theatre
    hang: { x0: 7328, x1: 9616, y0: 32, y1: 288 },    // Hangar 2
    launch: { x0: 9632, x1: 10224, y0: 16, y1: 288 }, // Launch bay
  };
  // Door columns
  const DOOR = { LAB: 147, BEHIND: 212, AMBUSH: 252, ARCHIVE: 259, ARCH_OUT: 297, CONT_A: 351, CONT_B: 386, SURGERY: 421, HANGAR: 457, LAUNCH: 601 };

  function addLamp(x, y, r, i, rgb, kind, flicker = 0) {
    lamps.push({ x, y, r, i, rgb, kind, flicker, on: 1, timer: 0, base: i });
  }

  // A lamp hanging on a cord from the ceiling at "top"; the light sits at y.
  function addHang(x, top, y, r, i, rgb, flicker = 0, kind = 'hang') {
    lamps.push({ x, y, r, i, rgb, kind, flicker, on: 1, timer: 0, base: i, top, sway: Math.random() * 6 });
  }
  // How dark the overlay is at this x (bigger, colder rooms are lit better).
  function darkAt(x) {
    if (L.darkFn) return L.darkFn(x);
    if (x < 2400) return 0.7;
    if (x < REG.arch.x0) return 0.58;
    if (x < REG.arch.x1) return 0.66;
    if (x < REG.cont.x1) return 0.56;
    if (x < REG.surg.x1) return 0.52;
    return 0.48;
  }

  // Level 1 = the facility (build). Other levels bring their own layout and art (buildCustom).
  function span() { return L.mode >= 2 ? L.endX : W * TILE; }
  function buildCustom(mode, layout, painter, endX, darkFn) {
    lamps.length = 0; vents.length = 0; doors.length = 0;
    L.mode = mode; L.endX = endX; L.darkFn = darkFn || null;
    layout({ fill, set, get, addLamp, addHang, lamps, W, H });
    const pw = W * TILE, ph = H * TILE;
    L.canvas = makeCanvas(pw, ph);
    L.emissive = makeCanvas(pw, ph);
    L.decals = makeCanvas(pw, ph);
    L.dctx = L.decals.getContext('2d');
    painter(L.canvas.getContext('2d'), L.emissive.getContext('2d'), { get, W, H });
  }

  function build() {
    L.mode = 1; L.darkFn = null;
    lamps.length = 0; vents.length = 0; doors.length = 0;
    fill(0, 0, W - 1, H - 1, T.ROCK);
    // Containment cell 09
    fill(1, 3, 14, 18, T.METAL); fill(2, 4, 13, 17, T.EMPTY);
    // Ventilation duct
    fill(14, 3, 148, 9, T.METAL); fill(14, 4, 147, 7, T.EMPTY); fill(14, 8, 148, 8, T.GRATE);
    fill(61, 4, 90, 7, T.RUBBLE); // collapsed section forces the player down into the corridor
    // Corridor C and Observation Lab B
    fill(15, 10, 149, 18, T.METAL); fill(16, 10, 118, 17, T.EMPTY);
    fill(120, 10, 146, 17, T.EMPTY);
    // Security Wing, behind the lab
    fill(148, 9, 259, 18, T.METAL); fill(148, 10, 259, 17, T.EMPTY);
    // Beyond the archive door: archive, containment, surgery, hangar, launch bay
    fill(260, 0, W - 1, 18, T.METAL);
    fill(260, 5, 296, 17, T.EMPTY);
    fill(297, 10, 351, 17, T.EMPTY);
    fill(352, 6, 385, 17, T.EMPTY);
    fill(386, 10, 421, 17, T.EMPTY);
    fill(422, 7, 456, 17, T.EMPTY);
    fill(457, 10, 457, 17, T.EMPTY);
    fill(458, 2, 600, 17, T.EMPTY);
    fill(601, 10, 601, 17, T.EMPTY);
    fill(602, 1, 638, 17, T.EMPTY);
    for (const [c, open, label] of [[DOOR.LAB, 0, 'SECTOR 4'], [DOOR.BEHIND, 1, ''], [DOOR.AMBUSH, 0, 'ARMORY'], [DOOR.ARCHIVE, 0, 'XENO-ARCHIVE'],
      [DOOR.ARCH_OUT, 0, 'CONTAINMENT'], [DOOR.CONT_A, 0, ''], [DOOR.CONT_B, 0, ''], [DOOR.SURGERY, 0, 'SURGICAL'], [DOOR.HANGAR, 0, 'HANGAR 2'], [DOOR.LAUNCH, 0, 'LAUNCH']]) {
      doors.push({ c, open, target: open, label, moving: false });
      if (!open) fill(c, 10, c, 17, T.METAL);
    }
    // Vents
    for (const c of [57, 93, 134]) { set(c, 8, T.VENT); set(c, 9, T.VENT); vents.push({ c, open: 0 }); }

    // Lights
    addLamp(128, 72, 170, 0.8, '255,30,25', 'beacon');
    addLamp(96, 282, 80, 0.55, '140,255,60', 'goo');
    for (const c of [26, 46, 104, 124, 142]) addLamp(c * 16 + 8, 70, 48, 0.4, '255,50,35', 'duct');
    for (const c of [22, 40, 64, 86, 108]) addLamp(c * 16 + 8, 200, 86, 0.85, '255,196,110', 'wall');
    for (const [c, f] of [[30, 0], [50, 0.08], [75, 0.5], [97, 0.96], [114, 0.25]]) addLamp(c * 16 + 8, 163, 96, 0.75, '205,255,215', 'ceil', f);
    addLamp(128 * 16 + 8, 163, 115, 0.85, '205,255,215', 'ceil', 0.42);
    addLamp(124 * 16, 236, 44, 0.45, '80,255,140', 'monitor');
    addLamp(141 * 16, 236, 44, 0.45, '80,255,140', 'monitor');
    addLamp(136 * 16, 220, 60, 0.4, '140,255,60', 'jar');
    // Security Wing: harsher light, fewer shadows to hide in (the host doesn't hide)
    for (const c of [156, 174, 192, 208, 226, 244]) addLamp(c * 16 + 8, 200, 92, 0.9, '255,196,110', 'wall');
    for (const [c, f] of [[166, 0], [184, 0.15], [200, 0], [218, 0.5], [236, 0.1], [255, 0.3]]) addLamp(c * 16 + 8, 163, 100, 0.8, '205,255,215', 'ceil', f);
    addLamp(DOOR.ARCHIVE * 16 - 10, 230, 120, 0, '190,90,255', 'archive');
    // Xeno-Archive: dark vault, lit only by what's in the cases
    for (const [c, rgb] of [[264, '120,220,255'], [270, '190,90,255'], [276, '90,255,180'], [294, '255,120,200'], [298 - 8, '120,220,255']]) addLamp(c * 16 + 8, 220, 70, 0.55, rgb, 'case');
    addLamp(287 * 16 + 8, 220, 170, 0.9, '190,90,255', 'stone');
    for (const c of [266, 280]) addHang(c * 16 + 8, 80, 150, 90, 0.5, '205,230,255', 0.2);
    // Containment Wing: clinical, cold
    for (const [c, f] of [[303, 0], [317, 0.1], [331, 0], [344, 0.4], [392, 0], [404, 0.6], [415, 0]]) addLamp(c * 16 + 8, 163, 104, 0.85, '215,240,255', 'ceil', f);
    for (const c of [356, 368, 380]) addHang(c * 16 + 8, 96, 168, 120, 0.8, '215,240,255', c === 368 ? 0.3 : 0);
    addLamp(375 * 16 + 8, 250, 70, 0.4, '255,60,40', 'fanglow');
    // Surgical theatre: one merciless lamp over the table
    addHang(436 * 16 + 8, 112, 150, 150, 1.0, '240,250,255', 0);
    addLamp(446 * 16 + 8, 236, 90, 0.7, '182,255,58', 'heart');
    for (const c of [426, 452]) addLamp(c * 16 + 8, 200, 60, 0.45, '120,255,170', 'monitor');
    // Hangar 2: floodlights high up, pools of light on the deck
    for (const c of [466, 488, 510, 532, 554, 576, 596]) addHang(c * 16 + 8, 32, 60, 230, 0.85, '255,238,200', c === 532 ? 0.2 : 0, 'flood');
    // Launch bay: the ship's own light
    addLamp(621 * 16, 200, 260, 0.75, '182,255,58', 'ship');
    for (const c of [606, 636]) addHang(c * 16 + 8, 16, 50, 200, 0.6, '255,60,40', 0, 'flood');

    paint();
  }

  // ---------- queries ----------
  function solidPx(x, y, passVents) {
    const t = get(Math.floor(x / TILE), Math.floor(y / TILE));
    return t !== T.EMPTY && !(passVents && t === T.VENT);
  }
  function los(x0, y0, x1, y1) {
    const d = Math.hypot(x1 - x0, y1 - y0), n = Math.ceil(d / 4);
    for (let i = 1; i < n; i++) {
      const t = i / n;
      if (solidPx(x0 + (x1 - x0) * t, y0 + (y1 - y0) * t)) return false;
    }
    return true;
  }
  function lightAt(x, y) {
    let best = 0;
    for (const l of lamps) {
      if (!l.on || l.kind === 'duct') continue;
      const d = Math.hypot(x - l.x, y - l.y);
      if (d < l.r) best = Math.max(best, l.i * (1 - (d / l.r) ** 2));
    }
    return best;
  }
  function ventAt(c) { return vents.find(v => v.c === c); }

  function updateLamps(dt, time) {
    for (const l of lamps) {
      if (l.kind === 'beacon') { l.i = 0.25 + 0.75 * Math.max(0, Math.sin(time * 4.2)); continue; }
      const m = l.mult ?? 1;
      if (l.kind === 'stone') { l.i = l.base * (0.6 + 0.4 * Math.sin(time * 3)) * m; continue; }
      if (l.kind === 'heart') { const b = (time * 1.3) % 1; l.i = l.base * (b < 0.1 || (b > 0.2 && b < 0.3) ? 1 : 0.4) * m; continue; }
      if (l.kind === 'ship') { l.i = l.base * (0.7 + 0.3 * Math.sin(time * 1.7)) * m; continue; }
      if (l.kind === 'search') { l.ph += dt * l.spd; l.x = lerp(l.a, l.b, 0.5 + 0.5 * Math.sin(l.ph)); continue; }
      if (l.kind === 'fire') { l.i = l.base * (0.78 + 0.16 * Math.sin(time * 11 + l.x) + rand(-0.06, 0.06)); continue; }
      if (l.kind === 'part') { l.i = l.base * (0.7 + 0.3 * Math.sin(time * 3)) * m; continue; }
      if (l.kind === 'fanglow') { l.i = l.base * (0.7 + 0.3 * Math.sin(time * 20)) * m; continue; }
      if (l.dead) { l.on = 0; continue; }
      if (!l.flicker) continue;
      l.timer -= dt;
      if (l.timer <= 0) {
        l.on = Math.random() > l.flicker ? 1 : 0;
        l.timer = l.on ? rand(0.05, 1.6) * (1.1 - l.flicker) : rand(0.03, 0.2) * (1 + l.flicker * 6);
      }
    }
    for (const v of vents) v.open = Math.max(0, v.open - dt * 0.7);
    for (const d of doors) {
      const prev = d.open;
      d.open = approach(d.open, d.target, dt * (d.target ? 0.9 : 2.2));
      d.moving = d.open !== prev;
      // the doorway is passable only once the shutter is mostly up
      const passable = d.open > 0.75;
      for (let r = 10; r <= 17; r++) set(d.c, r, passable ? T.EMPTY : T.METAL);
      if (d.c === DOOR.ARCHIVE) { const l = lamps.find(l => l.kind === 'archive'); l.i = 0.9 * d.open * (0.85 + 0.15 * Math.sin(time * 3)); }
    }
  }
  function setDoor(c, open) {
    const d = doors.find(d => d.c === c);
    if (!d || d.target === (open ? 1 : 0)) return;
    d.target = open ? 1 : 0;
    Sfx.play(open ? 'doorOpen' : 'doorSlam');
    if (!open) FX.shake(0.35);
  }
  function doorAt(c) { return doors.find(d => d.c === c); }

  // ---------- art ----------
  function paint() {
    const pw = W * TILE, ph = H * TILE;
    L.canvas = makeCanvas(pw, ph);
    L.emissive = makeCanvas(pw, ph);
    L.decals = makeCanvas(pw, ph);
    L.dctx = L.decals.getContext('2d');
    const g = L.canvas.getContext('2d'), e = L.emissive.getContext('2d');
    const rnd = mulberry(1337);
    const R = (x, y, w, h, c, ctx = g) => { ctx.fillStyle = c; ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h)); };
    const text = (s, x, y, c, size = 7, ctx = g) => { ctx.fillStyle = c; ctx.font = `bold ${size}px monospace`; ctx.fillText(s, x, y); };

    R(0, 0, pw, ph, '#060708');
    for (let i = 0; i < 5000; i++) R(rnd() * pw, rnd() * ph, 1, 1, rnd() < 0.5 ? '#0c0e0f' : '#030304');

    const stains = (x0, y0, x1, y1, n, col, a) => {
      g.save(); g.globalAlpha = a; g.fillStyle = col;
      for (let i = 0; i < n; i++) {
        g.beginPath();
        g.ellipse(lerp(x0, x1, rnd()), lerp(y0, y1, rnd()), 3 + rnd() * 18, 4 + rnd() * 26, 0, 0, Math.PI * 2);
        g.fill();
      }
      g.restore();
    };
    const streaks = (x0, x1, y, n, maxLen, col) => {
      for (let i = 0; i < n; i++) R(lerp(x0, x1, rnd()), y, 1, 6 + rnd() * maxLen, col);
    };

    // ---- Duct interior ----
    { const r = REG.duct;
      R(r.x0, r.y0, r.x1 - r.x0, 64, '#141816');
      for (let x = r.x0; x < r.x1; x += 32) { R(x, r.y0, 2, 64, '#1f2522'); R(x + 2, r.y0, 1, 64, '#0b0d0c'); }
      R(r.x0, 95, r.x1 - r.x0, 1, '#0e1110'); R(r.x0, 96, r.x1 - r.x0, 1, '#1c211e');
      for (let x = r.x0 + 6; x < r.x1; x += 16) { R(x, 68, 1, 1, '#2b322e'); R(x, 122, 1, 1, '#2b322e'); }
      stains(r.x0, 66, r.x1, 126, 160, '#050605', 0.25);
      streaks(r.x0, r.x1, 64, 70, 30, 'rgba(70,90,80,0.18)');
      // cobweb-like slime strands
      g.strokeStyle = 'rgba(120,140,110,0.12)';
      for (let i = 0; i < 40; i++) { const x = lerp(r.x0, r.x1, rnd()); g.beginPath(); g.moveTo(x, 64); g.quadraticCurveTo(x + 6, 74 + rnd() * 10, x + 14, 64); g.stroke(); }
    }

    // ---- Containment cell ----
    { const r = REG.cell;
      R(r.x0, r.y0, r.x1 - r.x0, r.y1 - r.y0, '#26302c');
      for (let x = r.x0; x < r.x1; x += 8) R(x, r.y0, 1, r.y1 - r.y0, '#1f2824');
      for (let y = r.y0; y < r.y1; y += 8) R(r.x0, y, r.x1 - r.x0, 1, '#1f2824');
      stains(r.x0, r.y0, r.x1, r.y1, 80, '#0b0f0d', 0.3);
      // hazard band
      for (let x = r.x0; x < r.x1; x += 8) { R(x, 270, 4, 6, '#6b5a1c'); R(x + 4, 270, 4, 6, '#151515'); }
      // claw marks on the wall
      g.strokeStyle = 'rgba(10,6,6,0.8)'; g.lineWidth = 1;
      for (let k = 0; k < 4; k++) { g.beginPath(); g.moveTo(170 + k * 4, 150); g.lineTo(160 + k * 5, 200); g.stroke(); }
      text('CELL 09', 150, 100, '#8a9a7a', 9);
      text('BIOLOGICAL - CLASS IV', 140, 110, '#5d6a55', 6);
      // the broken tank
      const tx = 64, tw = 56;
      R(tx - 4, 168, tw + 8, 12, '#3b4541'); R(tx - 4, 168, tw + 8, 2, '#5b6862');
      R(tx - 4, 272, tw + 8, 16, '#3b4541'); R(tx - 4, 272, tw + 8, 2, '#5b6862');
      g.fillStyle = 'rgba(150,220,200,0.12)'; g.fillRect(tx, 180, tw, 92);
      // shattered glass edges
      g.fillStyle = 'rgba(180,240,230,0.35)';
      g.beginPath(); g.moveTo(tx, 180); g.lineTo(tx + 10, 180); g.lineTo(tx + 3, 214); g.lineTo(tx, 230); g.fill();
      g.beginPath(); g.moveTo(tx + tw, 180); g.lineTo(tx + tw - 14, 180); g.lineTo(tx + tw - 4, 200); g.lineTo(tx + tw, 246); g.fill();
      g.beginPath(); g.moveTo(tx, 272); g.lineTo(tx + 8, 250); g.lineTo(tx + 15, 272); g.fill();
      g.beginPath(); g.moveTo(tx + tw, 272); g.lineTo(tx + tw - 6, 244); g.lineTo(tx + tw - 18, 272); g.fill();
      // hoses into the tank lid
      g.strokeStyle = '#0e100f'; g.lineWidth = 3;
      for (let k = 0; k < 3; k++) { g.beginPath(); g.moveTo(tx + 10 + k * 18, 168); g.bezierCurveTo(tx + k * 30, 120, tx + 50 + k * 10, 110, tx + 20 + k * 24, 64); g.stroke(); }
      g.lineWidth = 1;
      // glowing goo spill (emissive)
      e.fillStyle = 'rgba(150,255,60,0.55)';
      e.beginPath(); e.ellipse(96, 287, 70, 3, 0, 0, Math.PI * 2); e.fill();
      e.fillStyle = 'rgba(150,255,60,0.35)'; e.fillRect(tx + 2, 268, tw - 4, 4);
      // control panel
      R(184, 236, 26, 34, '#2f3834'); R(188, 240, 18, 10, '#0b1210');
      R(189, 241, 16, 8, 'rgba(255,60,40,0.8)', e); text('ERR', 190, 248, '#200', 6, e);
    }

    // ---- Corridor C ----
    { const r = REG.corr, w = r.x1 - r.x0;
      R(r.x0, 160, w, 128, '#363b36');
      R(r.x0, 160, w, 28, '#1e221f');
      R(r.x0, 262, w, 26, '#272b27'); R(r.x0, 262, w, 2, '#4b524a'); R(r.x0, 264, w, 1, '#171a17');
      for (let x = r.x0; x < r.x1; x += 48) { R(x, 188, 1, 74, '#2a2e2a'); R(x + 1, 188, 1, 74, '#454b44'); }
      R(r.x0, 224, w, 1, '#2c302c');
      stains(r.x0, 190, r.x1, 262, 260, '#181a16', 0.16);
      streaks(r.x0, r.x1, 188, 140, 60, 'rgba(25,30,25,0.45)');
      streaks(r.x0, r.x1, 188, 60, 22, 'rgba(90,58,34,0.35)');
      // pipes along the top
      const pipe = (y, h, col, hi) => {
        R(r.x0, y, w, h, col); R(r.x0, y, w, 1, hi); R(r.x0, y + h - 1, w, 1, '#0d0f0e');
        for (let x = r.x0 + 10; x < r.x1; x += 64) { R(x, y - 1, 4, h + 2, hi); R(x + 1, y + h + 1, 2, 4, '#1a1d1b'); }
      };
      pipe(165, 6, '#3e4642', '#5b6662'); pipe(176, 4, '#4f3a2a', '#7a5638');
      // pillars
      for (let x = r.x0 + 72; x < r.x1 - 20; x += 160) {
        R(x, 160, 16, 128, '#2e332e'); R(x, 160, 2, 128, '#454c45'); R(x + 14, 160, 2, 128, '#1a1d1a');
        for (let y = 196; y < 260; y += 20) R(x + 7, y, 2, 2, '#59615a');
      }
      // observation windows into side labs
      const windowAt = (x, wd) => {
        R(x - 3, 193, wd + 6, 54, '#545e58'); R(x - 3, 193, wd + 6, 1, '#7a867f');
        R(x, 196, wd, 48, '#0b1214');
        for (let k = 0; k < wd; k += 26) {
          R(x + k + 4, 230, 20, 14, '#121a1c');
          R(x + k + 8, 218, 10, 8, '#16201f');
          R(x + k + 9, 219, 8, 6, 'rgba(70,255,140,0.55)', e);
        }
        g.strokeStyle = 'rgba(120,160,170,0.12)';
        for (let k = 0; k < wd; k += 18) { g.beginPath(); g.moveTo(x + k, 244); g.lineTo(x + k + 14, 196); g.stroke(); }
      };
      [[300, 96], [520, 96], [1090, 96], [1640, 96]].forEach(([x, wd]) => windowAt(x, wd));
      // terminals
      const terminal = x => {
        R(x, 254, 18, 34, '#3a4440'); R(x, 254, 18, 1, '#5b6862'); R(x + 2, 240, 14, 14, '#2c3430');
        R(x + 3, 242, 12, 9, 'rgba(60,255,110,0.7)', e);
        for (let k = 0; k < 3; k++) R(x + 4, 244 + k * 2, 6 + (k * 3) % 5, 1, 'rgba(0,40,10,0.9)', e);
      };
      [276, 470, 980, 1330, 1760].forEach(terminal);
      // wall lamp cages and ceiling fixtures (the bulbs themselves are drawn live)
      for (const l of lamps) {
        if (l.kind === 'wall') { R(l.x - 4, l.y - 7, 8, 12, '#2a2418'); R(l.x - 5, l.y - 8, 10, 1, '#4a4030'); }
        if (l.kind === 'ceil' && l.y < 170) { R(l.x - 15, 160, 30, 3, '#1b1e1c'); }
      }
      // lockers near the sealed door
      for (let x = 1840; x < 1884; x += 11) { R(x, 236, 10, 52, '#3a4a4a'); R(x, 236, 10, 1, '#5d7070'); R(x + 2, 240, 6, 1, '#1a2222'); R(x + 2, 243, 6, 1, '#1a2222'); }
      // sign: sector 4
      R(1772, 196, 62, 12, '#6b5a24'); R(1772, 196, 62, 1, '#9a8436');
      text('SECTOR 4 - BIOHAZARD', 1774, 205, '#1a1404', 6);
      text('CORRIDOR C', 600, 214, '#59625a', 7);
      text('NO UNESCORTED PERSONNEL', 1200, 214, '#59625a', 6);
    }

    // ---- Observation Lab B ----
    { const r = REG.lab, w = r.x1 - r.x0;
      R(r.x0, 160, w, 128, '#39423f');
      R(r.x0, 160, w, 20, '#1d2220');
      for (let y = 230; y < 288; y += 6) for (let x = r.x0 + ((y / 6) % 2) * 3; x < r.x1; x += 6) R(x, y, 5, 5, '#4a5452');
      stains(r.x0, 180, r.x1, 280, 60, '#141714', 0.2);
      text('OBSERVATION LAB B', 1990, 196, '#6f7a74', 8);
      // specimen jars with things inside (emissive liquid)
      for (const [x, k] of [[2150, 0], [2190, 1], [2230, 2]]) {
        R(x - 2, 206, 24, 4, '#5b6662'); R(x - 2, 256, 24, 6, '#5b6662');
        e.fillStyle = 'rgba(140,255,70,0.35)'; e.fillRect(x, 210, 20, 46);
        g.fillStyle = '#1c2614';
        g.beginPath(); g.ellipse(x + 10, 236 + k * 2, 5 + k, 8 - k, 0.3 * k, 0, Math.PI * 2); g.fill();
        g.strokeStyle = '#1c2614'; g.beginPath(); g.moveTo(x + 10, 228); g.quadraticCurveTo(x + 4 + k * 4, 218, x + 12, 212); g.stroke();
      }
      text('TISSUE SAMPLES / SPEC. 09', 2142, 272, '#6f7a74', 5);
      // desks with monitors
      for (const x of [1968, 2236]) {
        R(x, 258, 56, 6, '#2b3230'); R(x + 4, 264, 4, 24, '#222826'); R(x + 48, 264, 4, 24, '#222826');
        R(x + 10, 238, 18, 14, '#1b2120'); R(x + 11, 239, 16, 12, 'rgba(70,255,140,0.6)', e);
        R(x + 32, 240, 16, 12, '#1b2120'); R(x + 33, 241, 14, 10, 'rgba(70,200,255,0.5)', e);
        R(x + 18, 252, 2, 6, '#1b2120');
      }
    }

    // ---- Security Wing ----
    { const r = REG.sec, w = r.x1 - r.x0;
      R(r.x0, 160, w, 128, '#3a3d37');
      R(r.x0, 160, w, 24, '#1e211e');
      // painted lower wall band: institutional green, scuffed
      R(r.x0, 240, w, 48, '#2f3a33'); R(r.x0, 240, w, 2, '#4a5a4e');
      stains(r.x0, 186, r.x1, 286, 300, '#16180f', 0.18);
      streaks(r.x0, r.x1, 184, 160, 50, 'rgba(25,28,22,0.5)');
      for (let x = r.x0; x < r.x1; x += 64) { R(x, 184, 1, 56, '#2d302b'); R(x + 1, 184, 1, 56, '#4a4e46'); }
      // ducting along the top
      R(r.x0, 166, w, 10, '#33393a'); R(r.x0, 166, w, 1, '#525b5c'); R(r.x0, 175, w, 1, '#141716');
      for (let x = r.x0 + 20; x < r.x1; x += 96) { R(x, 165, 3, 12, '#525b5c'); }
      // holding cells with bars
      const cellAt = (x) => {
        R(x - 3, 190, 70, 56, '#4d5650'); R(x, 193, 64, 50, '#07090a');
        g.fillStyle = 'rgba(40,10,10,0.6)'; g.fillRect(x + 8, 230, 22, 13); // something on the cot
        for (let k = 2; k < 64; k += 6) { R(x + k, 193, 2, 50, '#5d6862'); R(x + k, 193, 1, 50, '#7d8a83'); }
        R(x, 216, 64, 2, '#5d6862');
        text('HOLD-' + Math.floor(x / 7 % 9 + 1), x + 18, 188, '#8d8a6a', 6);
      };
      [2470, 2800, 3330].forEach(cellAt);
      // weapon racks
      const rack = (x) => {
        R(x, 196, 40, 44, '#232825'); R(x, 196, 40, 1, '#3f4741');
        for (let k = 0; k < 4; k++) { R(x + 5 + k * 9, 200, 2, 34, '#0d0e0f'); R(x + 4 + k * 9, 214, 4, 3, '#0d0e0f'); }
      };
      [2700, 3540].forEach(rack);
      // checkpoint desk + monitors (emissive)
      { const x = 3060;
        R(x, 246, 90, 42, '#2d3330'); R(x, 246, 90, 2, '#59625c');
        for (let k = 0; k < 3; k++) { R(x + 8 + k * 26, 226, 20, 16, '#151918'); R(x + 9 + k * 26, 227, 18, 13, k === 1 ? 'rgba(255,70,60,0.6)' : 'rgba(70,255,140,0.55)', e); }
        text('SECURITY CHECKPOINT 4-B', x - 2, 216, '#8d8a6a', 6);
      }
      // posters / signs
      R(2400, 196, 60, 20, '#6b5a24'); text('SECURITY WING', 2404, 205, '#1a1404', 6); text('SECTOR 4', 2414, 212, '#1a1404', 5);
      R(3200, 200, 46, 26, '#c8c2aa'); text('REPORT ANY', 3204, 210, '#5a1010', 5); text('ANOMALY', 3208, 218, '#5a1010', 5);
      R(3700, 196, 84, 14, '#5a1414'); text('AUTHORIZED ONLY', 3706, 206, '#e8d8c0', 6);
      // armory backroom (beyond the ambush door)
      R(DOOR.AMBUSH * 16 + 16, 160, 6 * 16, 128, '#262a27');
      for (let x = DOOR.AMBUSH * 16 + 22; x < DOOR.ARCHIVE * 16 - 8; x += 14) { R(x, 210, 10, 50, '#33403f'); R(x, 210, 10, 1, '#55625f'); }
      text('ARMORY', DOOR.AMBUSH * 16 + 30, 200, '#8d8a6a', 7);
      // the archive glow leaking under the last door
      R(DOOR.ARCHIVE * 16 - 30, 284, 30, 4, 'rgba(190,90,255,0.35)', e);
    }

    // ---- Xeno-Archive: a vault of glass cases, things that should not exist ----
    { const r = REG.arch, w = r.x1 - r.x0, top = 80;
      R(r.x0, top, w, 288 - top, '#17151c');
      for (let x = r.x0; x < r.x1; x += 40) { R(x, top, 3, 208, '#221f29'); R(x + 3, top, 1, 208, '#0c0b0f'); } // ribs
      for (let y = top + 24; y < 288; y += 36) R(r.x0, y, w, 1, '#1f1c26');
      stains(r.x0, top, r.x1, 288, 120, '#0a090c', 0.3);
      R(r.x0, 270, w, 18, '#1d1b22'); R(r.x0, 270, w, 1, '#3a3644');
      // upper gallery rail
      R(r.x0, 150, w, 3, '#2f2b38'); for (let x = r.x0 + 4; x < r.x1; x += 12) R(x, 153, 1, 14, '#2a2733');
      // glass cases
      const caseAt = (x, rgb, k) => {
        R(x - 2, 196, 36, 5, '#3a3644'); R(x - 2, 262, 36, 8, '#3a3644'); R(x - 2, 262, 36, 1, '#5a5468');
        g.fillStyle = `rgba(${rgb},0.08)`; g.fillRect(x, 201, 32, 61);
        e.fillStyle = `rgba(${rgb},0.16)`; e.fillRect(x, 201, 32, 61);
        g.fillStyle = 'rgba(200,230,255,0.18)'; g.fillRect(x + 3, 203, 2, 56); g.fillRect(x + 26, 203, 1, 56);
        g.fillStyle = '#08070a';
        if (k === 0) { g.beginPath(); g.moveTo(x + 16, 214); g.lineTo(x + 24, 236); g.lineTo(x + 16, 256); g.lineTo(x + 8, 236); g.fill(); } // monolith shard
        else if (k === 1) { g.beginPath(); g.arc(x + 16, 236, 9, 0, Math.PI * 2); g.fill(); for (let a = 0; a < 6; a++) { g.fillRect(x + 16 + Math.cos(a) * 12, 236 + Math.sin(a) * 12, 2, 2); } } // orb with spines
        else if (k === 2) { for (let j = 0; j < 5; j++) g.fillRect(x + 6 + j * 4, 226 + (j % 2) * 6, 3, 30 - (j % 2) * 6); } // bundle of bones
        else { g.beginPath(); g.ellipse(x + 16, 240, 6, 16, 0.2, 0, Math.PI * 2); g.fill(); R(x + 15, 222, 2, 6, '#08070a'); } // dried pod
        R(x + 14, 241 - (k % 2) * 4, 3, 2, `rgba(${rgb},0.9)`, e);
        text('XA-' + (110 + k * 7 + Math.floor(x / 100) % 9), x + 4, 276, '#6c6480', 5);
      };
      caseAt(4210, '120,220,255', 0); caseAt(4306, '190,90,255', 1); caseAt(4402, '90,255,180', 2); caseAt(4690, '255,120,200', 3);
      // the pedestal for the Choir stone
      const px = 287 * 16 + 8;
      R(px - 22, 262, 44, 8, '#3a3644'); R(px - 14, 236, 28, 26, '#2a2733'); R(px - 14, 236, 28, 2, '#4a4458');
      R(px - 18, 270, 36, 2, 'rgba(190,90,255,0.4)', e);
      // scratched warning and a body on the floor (a researcher who touched it)
      text('DO NOT APPROACH XA-001 UNSHIELDED', 4480, 186, '#7a3a8a', 6);
      text('THE HUMMING IS NOT IN YOUR HEAD', 4500, 200, '#4a2a52', 5);
      R(4560, 282, 26, 6, '#8f8c80'); R(4584, 280, 6, 6, '#c9a184'); R(4560, 284, 22, 4, '#3a0608');
      text('XENO-ARCHIVE', 4200, 120, '#6c6480', 10);
    }

    // ---- Containment Wing: tiled, clinical, things in the cells ----
    { const r = REG.cont, w = r.x1 - r.x0;
      R(r.x0, 160, w, 128, '#4c5654');
      for (let x = r.x0; x < r.x1; x += 8) R(x, 184, 1, 78, '#434c4a');
      for (let y = 184; y < 262; y += 8) R(r.x0, y, w, 1, '#434c4a');
      R(r.x0, 160, w, 24, '#232827'); R(r.x0, 262, w, 26, '#2c3231'); R(r.x0, 262, w, 2, '#6a7472');
      for (let x = r.x0; x < r.x1; x += 16) R(x, 255, 8, 7, x % 32 ? '#141414' : '#8a7424'); // hazard band
      stains(r.x0, 186, r.x1, 286, 360, '#1c2120', 0.2);
      streaks(r.x0, r.x1, 184, 220, 46, 'rgba(30,36,34,0.5)');
      streaks(r.x0, r.x1, 184, 60, 30, 'rgba(100,20,20,0.35)');
      R(r.x0, 166, w, 8, '#3a4140'); R(r.x0, 166, w, 1, '#5c6664');
      // observation cells with occupants
      const cell = (x, k) => {
        R(x - 4, 192, 72, 58, '#6a7472'); R(x, 196, 64, 50, '#0a0d0d');
        g.fillStyle = 'rgba(150,200,210,0.08)'; g.fillRect(x, 196, 64, 50);
        g.fillStyle = '#060707';
        if (k === 0) { g.beginPath(); g.ellipse(x + 30, 238, 14, 8, 0, 0, Math.PI * 2); g.fill(); for (let j = 0; j < 6; j++) g.fillRect(x + 18 + j * 5, 226 - (j % 3) * 4, 2, 12); R(x + 34, 233, 2, 2, 'rgba(255,60,40,0.9)', e); R(x + 38, 233, 2, 2, 'rgba(255,60,40,0.9)', e); }
        else if (k === 1) { R(x + 22, 210, 18, 36, '#060707'); R(x + 18, 204, 26, 8, '#060707'); R(x + 26, 207, 2, 2, 'rgba(182,255,58,0.9)', e); R(x + 33, 207, 2, 2, 'rgba(182,255,58,0.9)', e); }
        else { g.fillStyle = 'rgba(90,10,10,0.7)'; g.fillRect(x + 6, 230, 52, 16); R(x + 2, 200, 3, 3, 'rgba(255,40,40,0.6)', e); }
        g.strokeStyle = 'rgba(200,230,240,0.15)'; for (let j = 0; j < 64; j += 20) { g.beginPath(); g.moveTo(x + j, 246); g.lineTo(x + j + 14, 196); g.stroke(); }
        if (k === 2) { g.strokeStyle = 'rgba(220,240,250,0.5)'; g.beginPath(); g.moveTo(x + 30, 196); g.lineTo(x + 24, 214); g.lineTo(x + 36, 226); g.lineTo(x + 28, 246); g.stroke(); } // cracked glass
        text('C-' + (11 + k * 3), x + 26, 190, '#c8d0cc', 6);
      };
      cell(4820, 0); cell(5130, 1); cell(5360, 2); cell(6280, 0); cell(6520, 1);
      R(4790, 196, 80, 14, '#d8dcd6'); text('CONTAINMENT WING', 4794, 206, '#20302a', 6);
      R(5450, 200, 56, 22, '#8a1a1a'); text('BIOHAZARD', 5454, 210, '#f0e0d0', 6); text('LEVEL 4', 5462, 218, '#f0e0d0', 5);
    }
    // the fan hall: taller, industrial, with the exhaust fan in the back wall
    { const r = REG.fan, w = r.x1 - r.x0;
      R(r.x0, 96, w, 192, '#3a3e3c');
      R(r.x0, 96, w, 30, '#1e2120');
      for (let x = r.x0; x < r.x1; x += 32) { R(x, 126, 2, 136, '#2c302e'); R(x + 2, 126, 1, 136, '#4d5350'); }
      for (let y = 140; y < 262; y += 28) R(r.x0, y, w, 1, '#2c302e');
      R(r.x0, 262, w, 26, '#26292a'); R(r.x0, 262, w, 2, '#5a605e');
      stains(r.x0, 120, r.x1, 288, 220, '#141716', 0.25);
      streaks(r.x0, r.x1, 126, 140, 70, 'rgba(26,30,28,0.55)');
      // catwalk above
      R(r.x0, 176, w, 4, '#2a2e2c'); R(r.x0, 176, w, 1, '#5a605e'); for (let x = r.x0; x < r.x1; x += 10) R(x, 180, 1, 10, '#2a2e2c');
      // fan housing (blades are drawn live)
      const fx = 375 * 16 + 8, fy = 238;
      g.fillStyle = '#1a1d1c'; g.beginPath(); g.arc(fx, fy, 50, 0, Math.PI * 2); g.fill();
      g.strokeStyle = '#5a605e'; g.lineWidth = 3; g.beginPath(); g.arc(fx, fy, 48, 0, Math.PI * 2); g.stroke();
      g.lineWidth = 1; g.strokeStyle = '#2f3331';
      for (let k = 0; k < 16; k++) { const a = k / 16 * Math.PI * 2; g.beginPath(); g.moveTo(fx + Math.cos(a) * 44, fy + Math.sin(a) * 44); g.lineTo(fx + Math.cos(a) * 50, fy + Math.sin(a) * 50); g.stroke(); }
      R(fx - 34, 196, 68, 4, '#8a7424'); text('EXHAUST 2 - KEEP CLEAR', fx - 40, 192, '#c8b060', 5);
      text('FAN HALL', r.x0 + 20, 150, '#5a605e', 9);
    }

    // ---- Surgical theatre: where they cut pieces off it ----
    { const r = REG.surg, w = r.x1 - r.x0;
      R(r.x0, 112, w, 176, '#3b4a45');
      for (let x = r.x0; x < r.x1; x += 10) R(x, 150, 1, 112, '#33403c');
      for (let y = 150; y < 262; y += 10) R(r.x0, y, w, 1, '#33403c');
      R(r.x0, 112, w, 38, '#1b221f'); R(r.x0, 262, w, 26, '#2a3330'); R(r.x0, 262, w, 2, '#5c6e67');
      stains(r.x0, 150, r.x1, 288, 120, '#1a1f1d', 0.25);
      streaks(r.x0, r.x1, 150, 50, 60, 'rgba(110,15,15,0.4)');
      // viewing gallery window up high
      R(r.x0 + 40, 154, 200, 26, '#5c6e67'); R(r.x0 + 44, 157, 192, 20, '#0a0f0e');
      for (let k = 0; k < 4; k++) { R(r.x0 + 60 + k * 44, 166, 6, 10, '#141a18'); R(r.x0 + 60 + k * 44, 162, 6, 5, '#141a18'); }
      // the operating table with pieces of the specimen pinned open
      const tx = 432 * 16;
      R(tx, 246, 76, 6, '#8a9a94'); R(tx + 8, 252, 4, 36, '#4a5a54'); R(tx + 64, 252, 4, 36, '#4a5a54');
      g.fillStyle = '#4e3f58'; g.beginPath(); g.ellipse(tx + 38, 242, 26, 6, 0, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#75637f'; g.beginPath(); g.ellipse(tx + 34, 240, 14, 3, 0, 0, Math.PI * 2); g.fill();
      g.strokeStyle = '#b6ff3a'; e.strokeStyle = 'rgba(182,255,58,0.8)';
      for (const c of [g, e]) { c.beginPath(); c.moveTo(tx + 16, 243); c.quadraticCurveTo(tx + 30, 236, tx + 44, 243); c.quadraticCurveTo(tx + 54, 247, tx + 62, 241); c.stroke(); }
      for (let k = 0; k < 7; k++) { R(tx + 12 + k * 9, 236, 1, 8, '#c8d0cc'); R(tx + 11 + k * 9, 235, 3, 1, '#c8d0cc'); } // pins
      R(tx - 30, 232, 24, 4, '#8a9a94'); for (let k = 0; k < 5; k++) R(tx - 28 + k * 5, 228, 1, 4, '#c8d0cc'); // instrument tray
      // jars: SECTION 1/7 ... 7/7
      for (let k = 0; k < 7; k++) {
        const jx = 424 * 16 + k * 22, jy = 196;
        R(jx, jy - 2, 16, 3, '#6a7a74'); g.fillStyle = 'rgba(140,255,90,0.15)'; g.fillRect(jx + 1, jy + 1, 14, 24);
        e.fillStyle = 'rgba(140,255,90,0.2)'; e.fillRect(jx + 1, jy + 1, 14, 24);
        g.fillStyle = '#2f2538'; g.beginPath(); g.ellipse(jx + 8, jy + 14, 3 + (k % 3), 5, k, 0, Math.PI * 2); g.fill();
        text(`${k + 1}/7`, jx + 2, jy + 32, '#9aa8a2', 5);
      }
      text('SPECIMEN 09 - SECTIONS', 424 * 16, 188, '#9aa8a2', 6);
      // whiteboard: the diagrams, and what someone wrote underneath
      R(442 * 16 - 50, 168, 64, 40, '#d8dcd6'); R(442 * 16 - 50, 168, 64, 1, '#9aa8a2');
      g.strokeStyle = '#3a4a8a'; g.beginPath(); g.arc(442 * 16 - 30, 188, 9, 0, Math.PI * 2); g.moveTo(442 * 16 - 21, 188); g.lineTo(442 * 16 - 2, 182); g.moveTo(442 * 16 - 21, 190); g.lineTo(442 * 16 - 2, 196); g.stroke();
      text('IT IS NOT DEAD', 442 * 16 - 46, 205, '#8a1a1a', 6);
      // the tank where the Hollow Heart floats (heart drawn live)
      const hx = 446 * 16 + 8;
      R(hx - 20, 200, 40, 6, '#6a7a74'); R(hx - 20, 268, 40, 20, '#6a7a74'); R(hx - 20, 268, 40, 1, '#9aa8a2');
      g.fillStyle = 'rgba(140,255,90,0.12)'; g.fillRect(hx - 16, 206, 32, 62);
      e.fillStyle = 'rgba(140,255,90,0.22)'; e.fillRect(hx - 16, 206, 32, 62);
      g.strokeStyle = '#0e1412'; g.lineWidth = 2; for (let k = 0; k < 3; k++) { g.beginPath(); g.moveTo(hx - 8 + k * 8, 200); g.quadraticCurveTo(hx - 20 + k * 20, 150, hx + 10 - k * 14, 112); g.stroke(); } g.lineWidth = 1;
      text('XA-002 "HOLLOW HEART"', hx - 40, 196, '#9aa8a2', 5);
      text('SURGICAL THEATRE', r.x0 + 280, 140, '#5c6e67', 8);
    }

    // ---- Hangar 2: huge after all the cramped corridors ----
    { const r = REG.hang, w = r.x1 - r.x0;
      R(r.x0, 32, w, 256, '#2c302f');
      // back wall panels and X-bracing girders
      for (let x = r.x0; x < r.x1; x += 64) { R(x, 32, 4, 230, '#1f2322'); R(x + 4, 32, 1, 230, '#3e4442'); }
      g.strokeStyle = '#232726'; g.lineWidth = 3;
      for (let x = r.x0; x < r.x1 - 64; x += 128) { g.beginPath(); g.moveTo(x, 60); g.lineTo(x + 128, 200); g.moveTo(x + 128, 60); g.lineTo(x, 200); g.stroke(); }
      g.lineWidth = 1;
      R(r.x0, 56, w, 6, '#1f2322'); R(r.x0, 200, w, 6, '#1f2322'); R(r.x0, 200, w, 1, '#4a504e');
      stains(r.x0, 40, r.x1, 288, 400, '#161918', 0.25);
      streaks(r.x0, r.x1, 206, 200, 40, 'rgba(20,24,22,0.5)');
      // deck
      R(r.x0, 262, w, 26, '#3a3d38'); R(r.x0, 262, w, 2, '#6a6e66');
      for (let x = r.x0; x < r.x1; x += 96) R(x, 270, 48, 3, '#8a7424');
      // crane rail
      R(r.x0, 40, w, 5, '#3a403e'); R(r.x0, 40, w, 1, '#5a605e');
      // big hangar number and banner
      text('02', 520 * 16, 160, '#3e4442', 72);
      R(486 * 16, 84, 160, 14, '#5a1414'); text('RECOVERY OPERATIONS - SECTOR 7', 486 * 16 + 6, 94, '#e8d8c0', 7);
      // crates and a wrecked vehicle, back layer
      const crate = (x, s) => { R(x, 262 - s, s * 1.4, s, '#3c4033'); R(x, 262 - s, s * 1.4, 1, '#5e6450'); g.strokeStyle = '#2a2d24'; g.beginPath(); g.moveTo(x, 262 - s); g.lineTo(x + s * 1.4, 262); g.stroke(); };
      crate(468 * 16, 30); crate(470 * 16, 20); crate(540 * 16, 40); crate(543 * 16, 26); crate(580 * 16, 34);
      // the recovered piece of the ship's hull, tagged and tarped
      g.fillStyle = '#0e0f0f'; g.beginPath(); g.moveTo(560 * 16, 262); g.quadraticCurveTo(566 * 16, 200, 574 * 16, 262); g.fill();
      R(566 * 16 - 4, 222, 8, 2, 'rgba(182,255,58,0.6)', e);
      text('XA-000 FRAGMENT', 562 * 16, 216, '#8a9090', 5);
    }

    // ---- Launch bay: a cavern hacked out of the rock, the ship in its cradle ----
    { const r = REG.launch, w = r.x1 - r.x0;
      R(r.x0, 16, w, 272, '#1b1c1a');
      for (let i = 0; i < 160; i++) { const x = lerp(r.x0, r.x1, rnd()), y = 16 + rnd() * 120; R(x, y, 6 + rnd() * 30, 3 + rnd() * 10, rnd() < 0.5 ? '#232421' : '#121311'); }
      stains(r.x0, 16, r.x1, 288, 120, '#0a0b0a', 0.35);
      R(r.x0, 262, w, 26, '#30322e'); R(r.x0, 262, w, 2, '#5a5e56');
      // cradle frame
      for (const x of [612 * 16, 630 * 16]) { R(x, 120, 10, 142, '#3a3f3e'); R(x, 120, 2, 142, '#5a605e'); for (let y = 130; y < 262; y += 18) { g.strokeStyle = '#2a2e2c'; g.beginPath(); g.moveTo(x, y); g.lineTo(x + 10, y + 18); g.stroke(); } }
      R(612 * 16, 116, 18 * 16 + 10, 6, '#3a3f3e');
      // control console
      R(607 * 16, 236, 28, 26, '#2a2e2c'); R(607 * 16 + 3, 239, 22, 10, 'rgba(255,90,60,0.7)', e);
      text('LAUNCH BAY - XA-000', r.x0 + 30, 60, '#5a5e56', 8);
    }

    // ---- Solid tiles ----
    for (let r = 0; r < H; r++) for (let c = 0; c < W; c++) {
      const t = get(c, r); if (t === T.EMPTY || t === T.ROCK) continue;
      if (r >= 10 && r <= 17 && doors.some(d => d.c === c)) { R(c * TILE, r * TILE, 16, 16, '#0b0c0c'); continue; } // doorway: drawn live
      const x = c * TILE, y = r * TILE;
      const up = get(c, r - 1) === T.EMPTY, dn = get(c, r + 1) === T.EMPTY;
      const lf = get(c - 1, r) === T.EMPTY, rt = get(c + 1, r) === T.EMPTY;
      const exposed = up || dn || lf || rt;
      if (t === T.METAL) {
        if (!exposed) {
          R(x, y, 16, 16, '#0e1110');
          if (r === 8 || r === 9) R(x, y + 7, 16, 2, '#151917');
          continue;
        }
        R(x, y, 16, 16, '#272c29');
        R(x, y, 16, 1, '#323833'); R(x, y, 1, 16, '#2f3530');
        if (up) { R(x, y, 16, 2, '#4d554f'); R(x, y, 16, 1, '#646e67'); if (c % 2 === 0) R(x, y + 2, 1, 3, '#1a1d1b'); }
        if (dn) { R(x, y + 14, 16, 2, '#141715'); }
        if (lf) R(x, y, 1, 16, '#454c47');
        if (rt) R(x + 15, y, 1, 16, '#141715');
        if (dn || lf || rt) { R(x + 3, y + 4, 1, 1, '#5a625c'); R(x + 12, y + 4, 1, 1, '#5a625c'); }
        if (rnd() < 0.2) R(x + rnd() * 12, y + rnd() * 12, 3, 2, '#3a2a1e');
      } else if (t === T.GRATE || t === T.VENT) {
        R(x, y, 16, 16, '#2a302c');
        R(x, y, 16, 1, '#5a635d'); R(x, y + 1, 16, 1, '#3e4641');
        if (t === T.GRATE) {
          for (let k = 0; k < 4; k++) R(x + 1 + k * 4, y + 4, 2, 9, '#0a0c0b');
          R(x, y + 15, 16, 1, '#111312');
        } else {
          R(x, y, 16, 16, '#050606');
          R(x - 1, y, 1, 16, '#6a756e'); R(x + 16, y, 1, 16, '#2a302c');
        }
      } else if (t === T.RUBBLE) {
        R(x, y, 16, 16, '#151716');
        for (let k = 0; k < 5; k++) {
          const s = 3 + rnd() * 7;
          R(x + rnd() * (16 - s), y + rnd() * (16 - s), s, s * 0.7, pick(['#2c2f2d', '#3a3d3a', '#221d18', '#303633']));
        }
        if (rnd() < 0.3) { g.strokeStyle = '#5a3a22'; g.beginPath(); g.moveTo(x, y + rnd() * 16); g.lineTo(x + 16, y + rnd() * 16); g.stroke(); }
      }
    }
    // Vent shafts: make the corridor-side opening read as a hatch
    for (const v of vents) {
      const x = v.c * TILE;
      R(x - 2, 159, 20, 2, '#6a756e');
      R(x - 2, 127, 20, 1, '#6a756e');
    }
    // Dirt where the duct floor leaks onto the corridor ceiling
    streaks(REG.corr.x0, REG.corr.x1, 160, 50, 14, 'rgba(40,50,45,0.6)');
  }

  // Live elements: lamp bulbs (on/off), vent hatches swinging.
  function drawDynamic(ctx, cx, cy) {
    for (const l of lamps) {
      const x = l.x - cx, y = l.y - cy;
      if (x < -40 || x > VW + 40) continue;
      if (l.kind === 'wall') {
        ctx.fillStyle = l.on ? '#ffe2a0' : '#3a3020'; ctx.fillRect(Math.round(x - 2), Math.round(y - 4), 4, 6);
        ctx.fillStyle = '#1a160e'; ctx.fillRect(Math.round(x - 3), Math.round(y - 2), 6, 1);
      } else if (l.kind === 'ceil') {
        ctx.fillStyle = l.on ? '#effff0' : '#2c302d'; ctx.fillRect(Math.round(x - 13), Math.round(160 - cy + 2), 26, 2);
      } else if (l.kind === 'beacon') {
        ctx.fillStyle = `rgba(255,${40 + l.i * 40},30,${0.4 + l.i * 0.6})`; ctx.fillRect(Math.round(x - 4), Math.round(y - 6), 8, 5);
      } else if (l.kind === 'duct') {
        ctx.fillStyle = '#ff4a30'; ctx.fillRect(Math.round(x - 1), Math.round(y - 4), 3, 2);
      } else if (l.kind === 'hang') {
        const top = l.top - cy, by = y - 8;
        ctx.fillStyle = '#121413'; ctx.fillRect(Math.round(x), Math.round(top), 1, Math.round(by - top));
        ctx.fillStyle = '#2a302c'; ctx.fillRect(Math.round(x - 7), Math.round(by), 14, 4); ctx.fillRect(Math.round(x - 9), Math.round(by + 4), 18, 2);
        ctx.fillStyle = l.on && !l.dead ? '#f4fff4' : '#2c302d'; ctx.fillRect(Math.round(x - 6), Math.round(by + 6), 12, 2);
      } else if (l.kind === 'flood') {
        const top = l.top - cy;
        ctx.fillStyle = '#121413'; ctx.fillRect(Math.round(x - 1), Math.round(top), 2, 10);
        ctx.fillStyle = '#2a302c'; ctx.fillRect(Math.round(x - 10), Math.round(top + 10), 20, 9);
        ctx.fillStyle = l.on ? (l.rgb.startsWith('255,60') ? '#ff6040' : '#fff4dc') : '#2c302d'; ctx.fillRect(Math.round(x - 8), Math.round(top + 18), 16, 2);
      }
    }
    for (const d of doors) {
      const x = d.c * TILE - cx;
      if (x > -30 && x < VW + 30) drawDoor(ctx, d, Math.round(x), cy);
    }
    for (const v of vents) {
      const x = v.c * TILE - cx;
      if (x < -32 || x > VW + 32) continue;
      const a = easeOut(Math.min(1, v.open * 1.6)) * 1.35;
      // top hatch (duct floor), hinged on the left
      drawHatch(ctx, x, 128 - cy, -a);
      // bottom hatch (corridor ceiling), hinged on the left, swings down
      drawHatch(ctx, x, 160 - cy - 2, a);
    }
  }
  function drawHatch(ctx, x, y, ang) {
    ctx.save(); ctx.translate(Math.round(x), Math.round(y)); ctx.rotate(ang);
    ctx.fillStyle = '#4a534d'; ctx.fillRect(0, 0, 16, 2);
    ctx.fillStyle = '#0a0c0b'; for (let k = 0; k < 4; k++) ctx.fillRect(1 + k * 4, 0, 2, 2);
    ctx.fillStyle = '#7a857e'; ctx.fillRect(0, 0, 16, 1);
    ctx.restore();
  }

  function drawDoor(ctx, d, x, cy) {
    const top = 160 - cy, h = 128, open = d.open;
    // frame
    ctx.fillStyle = '#4a534d'; ctx.fillRect(x - 3, top - 4, 22, 4);
    ctx.fillStyle = '#1b1e1c'; ctx.fillRect(x - 3, top, 3, h); ctx.fillRect(x + 16, top, 3, h);
    // shutter, slides up into the ceiling
    const sh = Math.round(h * (1 - open));
    if (sh > 0) {
      ctx.fillStyle = '#3c4440'; ctx.fillRect(x, top, 16, sh);
      ctx.fillStyle = '#2a302c';
      for (let y = top + 6; y < top + sh - 4; y += 8) ctx.fillRect(x, y, 16, 1);
      ctx.fillStyle = '#56605a'; ctx.fillRect(x, top, 1, sh);
      for (let k = 0; k < 4; k++) { ctx.fillStyle = k % 2 ? '#141414' : '#8a7424'; ctx.fillRect(x + k * 4, top + sh - 5, 4, 5); }
    }
    // indicator light
    ctx.fillStyle = d.target ? '#40ff70' : '#ff3428'; ctx.fillRect(x + 6, top - 9, 4, 3);
    if (d.label) {
      ctx.fillStyle = 'rgba(200,190,140,0.55)'; ctx.font = 'bold 5px monospace';
      ctx.fillText(d.label, x - 28 + (d.c === DOOR.ARCHIVE ? -6 : 0), top + 26);
    }
  }

  Object.assign(L, { W, H, REG, DOOR, lamps, vents, doors, get, build, buildCustom, span, solidPx, los, lightAt, ventAt, updateLamps, drawDynamic, setDoor, doorAt, darkAt });
  return L;
})();
