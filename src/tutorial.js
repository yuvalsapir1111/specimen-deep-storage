'use strict';
// v0.9 (Omer 17.12): Level 1 is the active tutorial. No green hint text and no TRY IT lists in Level 1:
// the game shows the actual keys, as keyboard caps, where and when you can use them.
//  - the spore starts with W A S D + SPACE on screen. Each key pops with a burst and a soft tick the first time
//    you press it, then fades to a dim outline; once all five are pressed the group slides away.
//  - a pulsing key over the thing to use (J over the first guard's back, L over the doctor, the stone, a body),
//    shown only when it would work right now. Pressing it pops it.
//  - after each mutation, a short pause names the new K power in big text, then a small "use it" challenge:
//    the Choir has to lash the archive door's lock open, the Abomination has to charge through the hangar shutter.
//  - five hidden L / E interactions (Secrets below), counted on the screen after Level 1.
// Every number lives in TUNE.tut (config.js).

const KEY_ACTION = { J: 'light', K: 'ability', Q: 'ability', L: 'hunt', E: 'hunt', SPACE: 'jump', SHIFT: 'dodge', TAB: 'controls', W: 'up', A: 'left', S: 'down', D: 'right' };
const KEY_TOKEN = /^(SHIFT|SPACE|TAB|[JKQLEWASD])$/;

// 'hold J' / 'J J J' / 'W + Q' / 'A / D' / 'Q or J' / 'creep up, E' -> { hold, toks: [{ k } | { sep }] } or null
function parseKeys(hint) {
  // v0.9.2: reads any hint in the game. Uppercase key names are keys ('E: finish it', 'A / D walk · E get out',
  // 'walk into the rock, W / S to climb', 'hold J', 'J J J', 'Q or J'); lowercase words are dropped.
  if (!hint) return null;
  const words = String(hint).replace(/[·,:]/g, ' · ').split(/\s+/).filter(Boolean);
  const toks = [];
  let hold = false, gap = false;
  for (let i = 0; i < words.length; i++) {
    const w = words[i], u = w.replace(/[.!?]$/, '');
    if (KEY_TOKEN.test(u) && u === u.toUpperCase()) {
      if (words[i - 1] && words[i - 1].toLowerCase() === 'hold') hold = true;
      const lastK = toks.length && toks[toks.length - 1].k;
      if (gap && lastK) toks.push({ sep: '·' });
      toks.push({ k: KEYLBL(u) }); gap = false;
    } else if ((w === '/' || w === '+' || w === 'or') && toks.length && toks[toks.length - 1].k) toks.push({ sep: w === 'or' ? '/' : w });
    else gap = true;
  }
  while (toks.length && toks[toks.length - 1].sep) toks.pop();
  // drop duplicate keys in a row that came from two groups ('J strike · J ...'), keep 'J J J'
  return toks.some(t => t.k) ? { hold, toks } : null;
}
const capActions = keys => keys.toks.filter(t => t.k).map(t => KEY_ACTION[t.k]);

const Tut1 = {
  req: [], last: [], anim: new Map(), popped: new Set(), pops: [], holdT: new Map(),
  cluster: null, tabT: 0, tabDone: false, banner: null, sparks: [],

  reset(nextLevel = false) {
    const tab = this.tabDone;
    this.req.length = 0; this.last.length = 0; this.anim.clear(); this.popped.clear(); this.pops.length = 0; this.holdT.clear();
    this.cluster = { pressed: {}, popT: {}, done: false, out: 0, t: 0 };
    this.tabDone = false; this.tabT = 0; this.banner = null; this.slowT = 0;
    if (nextLevel) { this.cluster = null; this.tabDone = tab; }   // Levels 2-3: no movement cluster, TAB already taught
  },

  // Ask for a key cap this step. x, y = world position (or null = above the player). keys = 'L', 'hold J', 'J J J', ...
  // o.press: pressing the key while it shows pops it (default true). Caller can also pop it with Tut1.pop(id).
  cue(id, x, y, keys, o = {}) {
    if (this.popped.has(id)) return;
    const parsed = typeof keys === 'string' ? parseKeys(keys) : keys;
    if (!parsed) return;
    this.req.push({ id, x, y, keys: parsed, press: o.press !== false, strong: o.strong !== false, holdFor: o.holdFor || TUNE.tut.holdPop });
  },
  pop(id) {
    if (this.popped.has(id)) return;
    this.popped.add(id);
    const r = this.last.find(q => q.id === id);
    if (r) this.pops.push({ x: r.sx, y: r.sy, keys: r.keys, t: 0 });
    Sfx.play('tink');
  },

  beginStep() { this.req.length = 0; },

  // After the game logic ran this step (Input.hit is still valid here).
  endStep(dt) {
    if (G.state !== 'play') { this.last = this.req.slice(); return; }
    const p = G.player;
    // --- the movement cluster: the spore, before it leaves Cell 09 ---
    const c = this.cluster;
    if (c && !UI.intro) {
      c.t += dt;
      for (const k of ['W', 'A', 'S', 'D', 'SPACE']) if (!c.pressed[k] && Input.hit(KEY_ACTION[k])) { c.pressed[k] = true; c.popT[k] = 0; Sfx.play('tink'); }
      for (const k in c.popT) c.popT[k] += dt;
      const all = ['W', 'A', 'S', 'D', 'SPACE'].every(k => c.pressed[k]);
      if ((all || G.form !== 'spore' || p.cx > 18 * TILE) && !c.done) { c.done = true; c.doneT = 0; }
      if (c.done) c.out = Math.min(1, c.out + dt / 0.7);
    }
    if (!this.tabDone && Input.hit('controls')) { this.tabDone = true; this.pops.push({ x: null, y: null, tab: true, t: 0 }); Sfx.play('tink'); }
    this.tabT += dt;

    // --- the old instinct prompts become key caps above the creature (text dropped) ---
    const ins = UI.instinct;
    const clusterUp = c && !c.done;
    const worldCue = this.req.some(r => r.x !== null);   // a key over the thing itself wins over the one above the creature
    if (ins && ins.hint && ins.text !== 'HOLD TAB.' && !clusterUp && !worldCue) {
      const keys = parseKeys(ins.hint);
      const moveOnly = keys && keys.toks.every(t => !t.k || 'WASD'.includes(t.k) || t.k === 'SPACE');
      const dup = keys && this.req.some(r => r.keys.toks.some(t => t.k && keys.toks.some(u => u.k === t.k)));
      if (keys && !dup && !(moveOnly && (G.form === 'spore' || this.popped.has('walk')))) this.cue('ins:' + ins.text + '|' + ins.hint, null, null, keys);
    }

    // --- press / hold pops ---
    for (const r of this.req) {
      const a = this.anim.get(r.id) || { t: 0 }; a.t += dt; a.seen = G.time; this.anim.set(r.id, a);
      const acts = capActions(r.keys);
      if (r.keys.hold) {
        const held = acts.some(x => Input.held(x));
        const h = held ? (this.holdT.get(r.id) || 0) + dt : 0;
        this.holdT.set(r.id, h);
        if (r.press && h >= TUNE.tut.holdPop) { this.last = this.req.slice(); this.placeAll(); this.pop(r.id); }
      } else if (r.press && a.t > 0.15 && acts.some(x => Input.hit(x))) { this.last = this.req.slice(); this.placeAll(); this.pop(r.id); }
    }
    for (const [id, a] of this.anim) if (G.time - a.seen > 0.5) this.anim.delete(id);
    this.last = this.req.filter(r => !this.popped.has(r.id));
    this.placeAll();
  },
  // screen position (in game pixels) of each shown cap, so a pop can burst where the cap was
  placeAll() {
    const p = G.player;
    for (const r of this.last) {
      if (r.x === null) { r.sx = p.cx - G.camX; r.sy = p.y - G.camY - 16; }
      else { r.sx = r.x - G.camX; r.sy = r.y - G.camY; }
    }
  },

  update(dt) {
    for (const q of this.pops) q.t += dt;
    this.pops = this.pops.filter(q => q.t < 0.6);
    if (this.banner) { this.banner.t += dt; if (this.banner.t > this.banner.dur) this.banner = null; }
    Secrets.toastT = Math.max(0, Secrets.toastT - dt); Secrets.rewardT = Math.max(0, (Secrets.rewardT || 0) - dt);
  },

  // ---------------- drawing (display resolution, like the HUD) ----------------
  draw(s, k, ox, oy) {
    const font = (px, w = 'bold') => `${w} ${Math.round(px * k)}px "Courier New", monospace`;
    const play = G.state === 'play' && !UI.intro && !Input.held('controls');
    s.save();
    if (play) {
      this.drawCluster(s, k, ox, oy, font);
      for (const r of this.last) {
        const a = this.anim.get(r.id) || { t: 0 };
        if (false) {          // shimmer: glints circling the thing
          const o = r.id === 'stone' ? ACT.stone : ACT.heart;
          for (let i = 0; i < 4; i++) {
            const an = G.time * 1.6 + i * Math.PI / 2, rr = 13 + 3 * Math.sin(G.time * 3 + i), gx = ox + (o.x - G.camX + Math.cos(an) * rr) * k, gy = oy + (o.y - G.camY + Math.sin(an) * rr * 0.7) * k, gl = (1.5 + Math.sin(G.time * 7 + i * 2)) * k;
            s.save(); s.globalAlpha = 0.6 + 0.4 * Math.sin(G.time * 5 + i); s.fillStyle = '#fff6d0'; s.fillRect(gx - gl, gy - k / 2, gl * 2, k); s.fillRect(gx - k / 2, gy - gl, k, gl * 2); s.restore();
          }
        }
        const fade = Math.min(1, a.t * 5);
        this.drawKeys(s, ox + r.sx * k, oy + r.sy * k, r.keys, k, font, { alpha: fade, pulse: r.strong, hold: r.keys.hold ? Math.min(1, (this.holdT.get(r.id) || 0) / r.holdFor) : 0 });
      }
      this.drawRelics(s, k, ox, oy);
      this.drawTab(s, k, ox, oy, font);
      if (G.level === 1) Secrets.draw(s, k, ox, oy, font);
    }
    for (const q of this.pops) this.drawPop(s, k, ox, oy, q, font);
    if (this.banner) this.drawBanner(s, k, ox, oy, font);
    s.restore();
  },

  // one key cap. state: alpha, pulse (gold glow), dim (outline only), scale, hold (0..1 bar under it)
  cap(s, x, y, label, k, font, o = {}) {
    s.font = font(8);
    const w = Math.max(14 * k, s.measureText(label).width + 8 * k), h = 14 * k, sc = o.scale || 1;
    s.save();
    s.translate(x, y); s.scale(sc, sc);
    s.globalAlpha = (o.alpha ?? 1);
    const pulse = 0.5 + 0.5 * Math.sin(G.time * 6);
    if (o.pulse && !o.dim) { s.shadowColor = `rgba(182,255,58,${0.55 + 0.4 * pulse})`; s.shadowBlur = (6 + 6 * pulse) * k; }
    const r = 3 * k;
    s.beginPath();
    s.moveTo(-w / 2 + r, -h / 2); s.arcTo(w / 2, -h / 2, w / 2, h / 2, r); s.arcTo(w / 2, h / 2, -w / 2, h / 2, r);
    s.arcTo(-w / 2, h / 2, -w / 2, -h / 2, r); s.arcTo(-w / 2, -h / 2, w / 2, -h / 2, r); s.closePath();
    if (!o.dim) { s.fillStyle = 'rgba(14,14,12,0.88)'; s.fill(); }
    s.shadowBlur = 0;
    s.lineWidth = Math.max(1, 1.2 * k);
    s.strokeStyle = o.dim ? 'rgba(220,215,195,0.35)' : o.pulse ? `rgba(${170 + 60 * pulse | 0},255,${60 + 120 * pulse | 0},1)` : 'rgba(240,235,215,0.95)';
    s.stroke();
    if (!o.dim) { s.fillStyle = 'rgba(255,255,255,0.10)'; s.fillRect(-w / 2 + 2 * k, -h / 2 + 2 * k, w - 4 * k, 2 * k); }   // keycap shine
    s.fillStyle = o.dim ? 'rgba(220,215,195,0.4)' : '#f6f0dc';
    s.textAlign = 'center'; s.textBaseline = 'middle';
    s.fillText(label, 0, 0.5 * k);
    if (o.hold !== undefined && o.holdBar) {
      s.fillStyle = 'rgba(0,0,0,0.6)'; s.fillRect(-w / 2, h / 2 + 3 * k, w, 3 * k);
      s.strokeStyle = 'rgba(182,255,58,0.55)'; s.lineWidth = Math.max(1, 0.7 * k); s.strokeRect(-w / 2, h / 2 + 3 * k, w, 3 * k);
      s.fillStyle = COL.alien; s.fillRect(-w / 2, h / 2 + 3 * k, w * o.hold, 3 * k);
    }
    s.restore();
    return w;
  },
  // a row of caps centred on (x, y): 'J J J', 'W + K', 'A / D'; hold keys get a fill bar under them
  drawKeys(s, x, y, keys, k, font, o = {}) {
    s.font = font(8);
    const gap = 3 * k, items = keys.toks.map(t => t.k ? { k: t.k, w: Math.max(14 * k, s.measureText(t.k).width + 8 * k) } : { sep: t.sep, w: 7 * k });
    if (keys.hold) { s.font = font(6); items.unshift({ word: 'hold', w: s.measureText('hold').width + 2 * k }); s.font = font(8); }
    const total = items.reduce((a, b) => a + b.w, 0) + gap * (items.length - 1);
    let cx = x - total / 2;
    const bob = Math.sin(G.time * 4) * 1.5 * k;
    for (const it of items) {
      if (it.word) { s.save(); s.globalAlpha = (o.alpha ?? 1) * 0.9; s.font = font(6); s.fillStyle = '#c8f08a'; s.textAlign = 'center'; s.textBaseline = 'middle'; s.fillText(it.word, cx + it.w / 2, y + bob + 0.5 * k); s.restore(); }
      else if (it.k) this.cap(s, cx + it.w / 2, y + bob, it.k, k, font, { alpha: o.alpha, pulse: o.pulse, hold: o.hold, holdBar: keys.hold });
      else { s.save(); s.globalAlpha = (o.alpha ?? 1) * 0.8; s.font = font(7); s.fillStyle = '#e8e2cc'; s.textAlign = 'center'; s.textBaseline = 'middle'; s.fillText(it.sep, cx + it.w / 2, y + bob); s.restore(); }
      cx += it.w + gap;
    }
  },
  // the pop: the cap jumps, a ring flies out, sparks
  drawPop(s, k, ox, oy, q, font) {
    const t = q.t / 0.6, x = q.tab ? ox + (VW - 30) * k : ox + q.x * k, y = q.tab ? oy + 22 * k : oy + q.y * k;
    s.save();
    s.globalAlpha = 1 - t;
    s.strokeStyle = `rgba(182,255,58,${1 - t})`; s.lineWidth = Math.max(1, 2 * k * (1 - t));
    s.beginPath(); s.arc(x, y, (8 + 26 * easeOut(t)) * k, 0, Math.PI * 2); s.stroke();
    s.fillStyle = '#e6ffb0';
    for (let i = 0; i < 8; i++) {
      const a = i / 8 * Math.PI * 2 + 0.3, d = (10 + 22 * easeOut(t)) * k;
      s.fillRect(x + Math.cos(a) * d - k, y + Math.sin(a) * d - k, 2 * k, 2 * k);
    }
    if (q.keys) this.drawKeys(s, x, y, q.keys, k, font, { alpha: 1 - t, pulse: false });
    s.restore();
  },
  drawCluster(s, k, ox, oy, font) {
    const c = this.cluster;
    if (!c || c.out >= 1 || G.form !== 'spore') return;
    const p = G.player;
    const bx = ox + clamp(p.cx - G.camX, 60, VW - 60) * k, by = oy + (clamp(p.y - G.camY, 80, VH) - 52 - 40 * easeOut(c.out)) * k;
    const appear = Math.min(1, c.t * 3), alpha = appear * (1 - c.out);
    const u = 17 * k;
    const spot = { W: [0, -u], A: [-u, 0], S: [0, 0], D: [u, 0] };
    for (const key of ['W', 'A', 'S', 'D']) {
      const [dx, dy] = spot[key], pt = c.popT[key];
      const sc = pt !== undefined && pt < 0.35 ? 1 + 0.45 * Math.sin(pt / 0.35 * Math.PI) : 1;
      this.cap(s, bx + dx, by + dy, key, k, font, { alpha: alpha * (c.pressed[key] && pt > 0.35 ? 0.55 : 1), dim: c.pressed[key] && pt > 0.35, pulse: !c.pressed[key], scale: sc });
      if (pt !== undefined && pt < 0.5) this.burstAt(s, bx + dx, by + dy, pt / 0.5, k, alpha);
    }
    // the leap key, wide, under the arrows
    s.font = font(8);
    const pt = c.popT.SPACE, sc = pt !== undefined && pt < 0.35 ? 1 + 0.3 * Math.sin(pt / 0.35 * Math.PI) : 1;
    this.cap(s, bx, by + u, 'SPACE', k, font, { alpha: alpha * (c.pressed.SPACE && pt > 0.35 ? 0.55 : 1), dim: c.pressed.SPACE && pt > 0.35, pulse: !c.pressed.SPACE, scale: sc });
    if (pt !== undefined && pt < 0.5) this.burstAt(s, bx, by + u, pt / 0.5, k, alpha);
  },
  burstAt(s, x, y, t, k, alpha = 1) {
    s.save(); s.globalAlpha = alpha * (1 - t);
    s.strokeStyle = 'rgba(182,255,58,1)'; s.lineWidth = Math.max(1, 1.5 * k);
    s.beginPath(); s.arc(x, y, (7 + 18 * easeOut(t)) * k, 0, Math.PI * 2); s.stroke();
    s.fillStyle = '#e6ffb0';
    for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2, d = (8 + 16 * easeOut(t)) * k; s.fillRect(x + Math.cos(a) * d - k, y + Math.sin(a) * d - k, 2 * k, 2 * k); }
    s.restore();
  },
  // v0.9.1 (Omer): the stone and the heart really shine: a breathing halo, light rays and circling glints
  drawRelics(s, k, ox, oy) {
    if (G.level !== 1) return;
    const f = G.flags, p = G.player, t = G.time;
    const list = [];
    if (f.archEnter && !ACT.stone.taken && p.form === 'host') list.push([ACT.stone, '210,150,255']);
    if (f.surgEnter && !ACT.heart.taken && p.form === 'choir') list.push([ACT.heart, '182,255,58']);
    for (const [o, col] of list) {
      const x = ox + (o.x - G.camX) * k, y = oy + (o.y + Math.sin(t * 2) * 3 - G.camY) * k;
      if (x < -200 * k || x > ox + (VW + 200) * k) continue;
      const near = clamp(1 - Math.abs(p.cx - o.x) / 260, 0.35, 1), br = 0.75 + 0.25 * Math.sin(t * 3);
      s.save(); s.globalCompositeOperation = 'lighter';
      const R = (46 + 8 * Math.sin(t * 3)) * k, g = s.createRadialGradient(x, y, 0, x, y, R);
      g.addColorStop(0, `rgba(255,255,255,${0.55 * near * br})`); g.addColorStop(0.25, `rgba(${col},${0.5 * near * br})`); g.addColorStop(1, `rgba(${col},0)`);
      s.fillStyle = g; s.fillRect(x - R, y - R, R * 2, R * 2);
      for (let i = 0; i < 8; i++) {                   // slow-turning rays
        const a = t * 0.5 + i * Math.PI / 4, len = (40 + 14 * Math.sin(t * 2 + i)) * k;
        const rg = s.createLinearGradient(x, y, x + Math.cos(a) * len, y + Math.sin(a) * len);
        rg.addColorStop(0, `rgba(${col},${0.45 * near})`); rg.addColorStop(1, `rgba(${col},0)`);
        s.strokeStyle = rg; s.lineWidth = 2.2 * k; s.beginPath(); s.moveTo(x, y); s.lineTo(x + Math.cos(a) * len, y + Math.sin(a) * len); s.stroke();
      }
      const ring = (t * 0.8) % 1;                       // a pulse ring rolling out
      s.strokeStyle = `rgba(${col},${(1 - ring) * 0.7 * near})`; s.lineWidth = 1.5 * k;
      s.beginPath(); s.arc(x, y, (10 + 40 * ring) * k, 0, Math.PI * 2); s.stroke();
      for (let i = 0; i < 6; i++) {
        const an = t * 1.6 + i * Math.PI / 3, rr = 16 + 4 * Math.sin(t * 3 + i), gx = x + Math.cos(an) * rr * k, gy = y + Math.sin(an) * rr * 0.7 * k, gl = (1.5 + Math.sin(t * 7 + i * 2)) * k;
        s.globalAlpha = 0.7 + 0.3 * Math.sin(t * 5 + i); s.fillStyle = '#ffffff'; s.fillRect(gx - gl, gy - k / 2, gl * 2, k); s.fillRect(gx - k / 2, gy - gl, k, gl * 2);
      }
      s.restore();
    }
  },
  // TAB pulses next to the "hold TAB" reminder until it is pressed once
  drawTab(s, k, ox, oy, font) {
    if (this.tabDone || this.tabT < 2 || (this.cluster && !this.cluster.done)) return;
    this.cap(s, ox + (VW - 30) * k, oy + 22 * k, 'TAB', k, font, { pulse: true, alpha: Math.min(1, (this.tabT - 2) * 2) });
  },

  // ---- the mutation pause: the new power, big ----
  showBanner(kind) { this.banner = { kind, t: 0, dur: TUNE.tut.bannerTime }; },
  drawBanner(s, k, ox, oy, font) {
    const b = this.banner, a = Math.min(1, b.t * 3, (b.dur - b.t) * 3);
    const rows = b.kind === 'choir' ? [['K', 'LASH'], ['hold K', 'SCREAM']] : [['hold K', 'CHARGE'], ['K', 'LASH']];
    s.save(); s.globalAlpha = Math.max(0, a);
    const cx = ox + (VW / 2) * k, cy = oy + 70 * k;
    s.textAlign = 'center'; s.textBaseline = 'middle';
    s.shadowColor = 'rgba(182,255,58,0.9)'; s.shadowBlur = 12 * k;
    s.font = font(18); s.fillStyle = COL.alien;
    s.fillText(b.kind === 'choir' ? 'NEW POWER' : 'NEW POWER', cx, cy);
    s.shadowBlur = 0;
    rows.forEach(([key, name], i) => {
      const y = cy + (30 + i * 24) * k;
      this.drawKeys(s, cx - 30 * k, y, parseKeys(key), k, font, { alpha: Math.max(0, a), pulse: i === 0 });
      s.globalAlpha = Math.max(0, a); s.font = font(12); s.fillStyle = '#f2ecd8'; s.textAlign = 'left';
      s.fillText(name, cx + 4 * k, y + k);
      s.textAlign = 'center';
    });
    if (b.kind === 'abom') { s.font = font(7, 'italic'); s.fillStyle = '#c8bf9f'; s.fillText('every kill heals you', cx, cy + 82 * k); }
    s.restore();
  },
};

// ------------------------------------------------------------------
// Level 1 tutorial logic: what to cue, and the two "use the new power" challenges.
const CH = {
  lock: { x: 297 * 16 - 7, y: 236 },     // the archive's exit door: a lock box only the Choir's lash can rip off
  shutter: { c: 457 },                    // the hangar shutter: jammed, only the Abomination's charge breaks it
};
function tut1Logic(dt) {
  if (G.level !== 1 || G.state !== 'play') return;
  const p = G.player, f = G.flags;
  if (G.form === 'spore') return;           // the spore's cues come from updateTutorial (the latch)

  // J over the first guard's back, only while the hit would land (Omer: "he looks away, hit him from the back")
  const first = G.enemies.find(e => e.zone === 2 && e.noTurn);
  if (first && !first.alive) Tut1.pop('first');
  else if (first && ['idle', 'patrol'].includes(first.state) && inReach(first, 34)) Tut1.cue('first', first.x, first.eyeY - 18, 'J');

  // v0.9.1 (Omer): teach the dash right after taking the doctor: first walk, then SHIFT
  const lab = p.form === 'host' && p.cx < 166 * 16 && !G.enemies.some(e => e.alive && e.state === 'alert');
  if (lab && !Tut1.popped.has('walk')) Tut1.cue('walk', p.cx, p.y - 16, 'A / D');
  else if (lab && !f.dodged) Tut1.cue('dash', p.cx, p.y - 16, 'SHIFT', { press: false });
  if (f.dodged) Tut1.pop('dash');

  // v0.9.1 ("the tutorial is not enough"): one lesson per move, each over the enemy it works on
  if (p.form === 'host') {
    const foe = G.enemies.find(e => e.active && e.state === 'alert' && Math.abs(e.x - p.cx) < 60 && e.zone >= 2);
    if (f.slowmo && !f.combo3 && foe) Tut1.cue('combo', foe.x, foe.eyeY - 18, 'J J J', { press: false });
    if (f.combo3) Tut1.pop('combo');
    if (f.combo3 && !f.heavy && foe) Tut1.cue('heavy', foe.x, foe.eyeY - 18, 'hold J', { press: false, holdFor: 0.6 });
    if (f.heavy) Tut1.pop('heavy');
    const swing = G.enemies.find(e => e.active && e.state === 'alert' && (e.swingT > 0 || e.aim > 0.3) && Math.abs(e.x - p.cx) < 200);
    if (f.dodged && !f.dodgeHit && swing) Tut1.cue('dodge2', p.cx, p.y - 16, 'SHIFT');
    if (Tut1.popped.has('dodge2')) f.dodgeHit = true;
  }
  if (p.form === 'choir') {
    const shield = G.enemies.find(e => e.active && e.weapon === 'shield' && Math.abs(e.x - p.cx) < WHIP_RANGE);
    if (f.lockRipped && !f.ripped && shield) Tut1.cue('rip', shield.x, shield.eyeY - 18, 'K', { press: false });
    if (f.ripped) Tut1.pop('rip');
    const crowd = G.enemies.filter(e => e.active && e.state === 'alert' && Math.abs(e.x - p.cx) < 150).length;
    if (!f.screamed && crowd >= 2 && p.screamCd <= 0) Tut1.cue('scream', p.cx, p.y - 16, 'hold K', { press: false, holdFor: 0.4 });
    if (f.screamed) Tut1.pop('scream');
  }
  if (p.form === 'abom') {
    const crowd = G.enemies.filter(e => e.active && e.state === 'alert' && Math.abs(e.x - p.cx) < 120).length;
    if (f.shutterDown && !f.slammed && crowd >= 2) Tut1.cue('slam', p.cx, p.y - 16, 'hold J', { press: false, holdFor: 0.6 });
    if (f.slammed) Tut1.pop('slam');
  }

  // a body close by, calm moment, never fed yet: hold L over it
  if (!f.fed) {
    const fighting = G.enemies.some(e => e.alive && e.state === 'alert' && Math.abs(e.x - p.cx) < 260);
    const corpse = G.enemies.find(e => !e.alive && e.fresh && !e.devoured && e.state === 'dead' && Math.abs(e.x + e.deadDir * 18 - p.cx) < 42);   // tryGrab's reach
    if (corpse && !fighting && G.feedCd <= 0) Tut1.cue('feed', corpse.x + corpse.deadDir * 18, 270, 'hold L', { press: false, holdFor: p.form === 'abom' ? 0.6 : 1.0 });
  } else Tut1.pop('feed');

  // L over someone you can take right now (once per body)
  const takeId = 'take_' + p.form;   // pops when you press L on them
  const victim = G.enemies.find(e => e.active && inReach(e, p.form === 'abom' ? 46 : 34) && executable(e) && e.state !== 'patrol' && e.state !== 'idle');
  if (victim) Tut1.cue(takeId, victim.x, victim.eyeY - 18, 'L');

  // v0.9.1 (Omer): the stone and the heart get no key; they shine (drawRelics) so it's obvious they're meant to be used

  // challenge 1: the Choir lashes the lock off the archive door
  if (p.form === 'choir' && ACT.stone.taken && !f.lockRipped) {
    const L = CH.lock, d = L.x - p.cx;
    if (Math.abs(d) < 220) Tut1.cue('lock', L.x, L.y - 20, 'K', { press: false });
    if (p.state === 'whip' && p.whip && p.whip.hit && !p.whip.lockDone && Math.sign(d) === p.face && Math.abs(d) < WHIP_RANGE + 12) {
      p.whip.lockDone = true; f.lockRipped = true; Tut1.pop('lock');
      Sfx.play('rip'); Sfx.play('clang'); FX.shake(0.4); FX.stop(0.06);
      FX.burst(L.x, L.y, { n: 30, col: ['#fff6c0', '#ffd060', '#ffffff'], spd: 3.5, stain: false, life: 0.5 });
      FX.chunk(L.x, L.y, -p.face * 2.5, -3, 'gun');
      FX.flash(L.x, L.y, 70, 0.9, '255,220,150', 0.2);
      Level.setDoor(Level.DOOR.ARCH_OUT, true);
    }
  }
  // challenge 2: the Abomination charges through the hangar shutter
  if (p.form === 'abom' && ACT.heart.taken && !f.shutterDown) {
    const dx = CH.shutter.c * 16 - p.cx;
    if (dx > -10 && dx < 260) Tut1.cue('shutter', CH.shutter.c * 16 + 8, 220, 'hold K', { press: false });
    if ((p.state === 'dash' || p.dashCd > 0.95) && p.face === 1 && dx > 0 && dx < p.w / 2 + 26) {
      f.shutterDown = true; Tut1.pop('shutter');
      const d = Level.doorAt(CH.shutter.c); d.target = 1; d.open = 1;
      Sfx.play('slam'); Sfx.play('explode'); FX.shake(1); FX.stop(0.18); FX.white = 0.25;
      FX.burst(CH.shutter.c * 16 + 8, 230, { n: 50, col: ['#3a3d38', '#6a6e66', '#8a8e86', '#fff6c0'], spd: 5, stain: false, ang: 0, spread: 1.3, bounce: 1 });
      FX.ring(CH.shutter.c * 16 + 8, 240, 120, '255,220,150', 0.5, 5);
      UI.radio('[CTRL] It went THROUGH the shutter. Hangar 2, it is coming to you.', 0.4);
    }
  }
}
// drawn in the world: the lock box and the jammed shutter's sparks
function drawTut1World(c, cx, cy) {
  const f = G.flags, t = G.time;
  if (!f.lockRipped) {
    const x = Math.round(CH.lock.x - cx), y = Math.round(CH.lock.y - cy);
    if (x > -20 && x < VW + 20) {
      c.fillStyle = '#1d201e'; c.fillRect(x - 6, y - 8, 12, 16); c.fillStyle = '#4a504e'; c.fillRect(x - 6, y - 8, 12, 1);
      c.fillStyle = Math.sin(t * 5) > 0 ? '#ff3020' : '#6a1010'; c.fillRect(x - 2, y - 5, 4, 3);
      c.fillStyle = '#6b6f68'; c.fillRect(x - 4, y + 1, 8, 2); c.fillRect(x - 4, y + 4, 8, 1);
      if (G.form === 'choir' && Math.random() < 0.04) FX.burst(CH.lock.x, CH.lock.y + 6, { n: 2, col: ['#fff6c0', '#ffd060'], spd: 1.5, stain: false, life: 0.3 });
    }
  }
  if (!f.shutterDown && ACT.heart.taken && Math.random() < 0.05) FX.burst(CH.shutter.c * 16 + 8, rand(180, 280), { n: 2, col: ['#fff6c0', '#ffd060'], spd: 1.5, stain: false, life: 0.3 });
}

// ------------------------------------------------------------------
// Secrets: five things in Level 1 that do something when you press L / E next to them. No text, no markers,
// just a faint glint now and then. Found ones count on the screen after Level 1 and are kept in the save.
const Secrets = {
  list: [],
  found: new Set(),
  toastT: 0,
  init() {
    const c = n => n * 16 + 8;
    this.list = [
      { id: 'switch', x: 2764, y: 228, r: 24, used: 0, cd: 0 },              // Security Wing light switch: the wing goes dark
      { id: 'mug', x: 3138, y: 242, r: 22, used: 0, cd: 0, fall: null },      // a coffee mug on the checkpoint desk
      { id: 'alarm', x: 4392, y: 236, r: 24, used: 0, cd: 0, wave: null },    // the archive's alarm: 4 guards come, beat them for +max HP
      { id: 'valve', x: c(331), y: 268, r: 24, used: 0, cd: 0, jet: 0 },      // a steam valve in the Containment Wing
      { id: 'monitor', x: c(464), y: 244, r: 26, used: 0, cd: 0, glitch: 0 }, // a glitching monitor in Hangar 2
    ];
    this.found.clear(); this.toastT = 0; this.lightsOff = 0; this.dark = [];
  },
  near(p) { return this.list.find(q => q.cd <= 0 && Math.abs(q.x - p.cx) < q.r + p.w / 2 && Math.abs(q.y - (p.y + p.h * 0.5)) < 40 + p.h / 2); },
  interact() {
    if (G.level !== 1) return false;
    const p = G.player;
    if (p.state !== 'move') return false;
    const q = this.near(p);
    if (!q) return false;
    this.fire(q, p);
    return true;
  },
  discover(q) {
    q.used++;
    if (!this.found.has(q.id)) {
      this.found.add(q.id); this.toastT = 3.5;
      Sfx.play('tink'); setTimeout(() => Sfx.play('tink'), 120);
      const best = new Set([...(loadSave().secrets || []), ...this.found]);
      writeSave({ secrets: [...best] });
    }
  },
  fire(q, p) {
    this.discover(q);
    const f = G.flags;
    FX.flash(q.x, q.y, 50, 0.6, '255,220,150', 0.18);
    switch (q.id) {
      case 'switch': {          // the lights go out: alerted guards lose you
        q.cd = TUNE.tut.lightsOff + 1;
        Sfx.play('servo'); Sfx.play('clang');
        this.dark = Level.lamps.filter(l => !l.dead && l.x > Level.REG.sec.x0 && l.x < Level.DOOR.BEHIND * 16 && (l.kind === 'wall' || l.kind === 'ceil'));
        for (const l of this.dark) l.dead = true;
        this.lightsOff = TUNE.tut.lightsOff;
        for (const e of G.enemies) if (e.alive && e.state === 'alert' && Math.abs(e.x - p.cx) < 500 && e.zone <= 2) { e.state = 'suspicious'; e.sus = 0.45; e.aim = 0; e.say(pick(['Lights! Who killed the lights?', 'I can\'t see- where is she?', 'Flashlights! FLASHLIGHTS!']), 1.6); }
        UI.radio('[TEAM 4] Power\'s out in the wing- control, we\'re blind in here-', 0.4);
        break;
      }
      case 'mug': {             // knocked off the desk: the guards turn to look
        q.cd = 999; q.fall = { x: q.x, y: q.y, vx: p.face * 1.2, vy: -1.5, rot: 0 };
        Sfx.play('whoosh');
        break;
      }
      case 'alarm': {           // reinforcements: beat all four for a reward
        q.cd = 999; q.wave = { t: 0, spawned: false, done: false, es: [] };
        Sfx.play('alarm'); FX.alarmT = 5;
        UI.radio('[CTRL] Archive alarm! Armory, send everything you have left!', 0.2);
        break;
      }
      case 'valve': {           // a jet of steam: everyone close is blinded for a moment
        q.cd = TUNE.tut.steamCd; q.jet = 1.2;
        Sfx.play('ignite'); Sfx.play('whisper');
        for (const e of G.enemies) if (e.active && Math.abs(e.x - q.x) < 120) {
          e.stagger = Math.max(e.stagger, 1.6); e.flashT = 0.1; e.say(pick(['AGH- my EYES-', 'Steam! STEAM!', 'I can\'t see!']), 1.4);
          if (e.state === 'patrol' || e.state === 'idle') { e.state = 'suspicious'; e.sus = 0.5; e.last = { x: q.x, y: q.y }; }
        }
        break;
      }
      case 'monitor': {         // something on the other end
        q.cd = 999; q.glitch = 3.5;
        Sfx.play('radio'); Sfx.play('whisper'); FX.ca = Math.max(FX.ca, 0.8);
        UI.radio('[?????] ...little one. We hear you. We are waiting. Come home.', 0.6);
        break;
      }
    }
  },
  update(dt) {
    if (G.level !== 1) return;
    for (const q of this.list) q.cd = Math.max(0, q.cd - dt);
    if (this.lightsOff > 0) { this.lightsOff -= dt; if (this.lightsOff <= 0) { for (const l of this.dark) { l.dead = false; l.on = 1; } this.dark = []; Sfx.play('servo'); } }
    const mug = this.list.find(q => q.id === 'mug');
    if (mug.fall) {
      const m = mug.fall; m.vy += 0.25; m.x += m.vx; m.y += m.vy; m.rot += 0.3;
      if (m.y >= 286) {
        mug.fall = null; mug.broken = { x: m.x };
        Sfx.play('glass'); FX.burst(m.x, 284, { n: 14, col: ['#e8e2d0', '#d8d0c0', '#4a2a10'], spd: 2.2, stain: false, bounce: 1, life: 0.9 });
        for (const e of G.enemies) if (e.alive && ['idle', 'patrol'].includes(e.state) && Math.abs(e.x - m.x) < 320) { e.face = Math.sign(m.x - e.x) || e.face; e.pause = 2; e.say(pick(['...Hello?', 'Who\'s there?', 'Was that my mug?']), 1.6); }
      }
    }
    const al = this.list.find(q => q.id === 'alarm');
    const w = al.wave;
    if (w && !w.done) {
      w.t += dt;
      if (!w.spawned && w.t > 2.2) {
        w.spawned = true;
        const x0 = Level.DOOR.ARCHIVE * 16 + 30;
        w.es = [['baton', 0], ['baton', 14], ['rifle', 28], ['baton', 42]].map(([weapon, dx]) => {
          const e = new Enemy('guard', x0 + dx, { weapon, state: 'alert', face: 1, zone: 4, temp: true });
          e.sus = 1; e.last = { x: G.player.cx, y: G.player.cy };
          return e;
        });
        G.enemies.push(...w.es);
        Sfx.play('doorOpen');
      }
      if (w.spawned && !G.enemies.some(e => w.es.includes(e))) { al.wave = null; al.cd = 0; }   // removed by a respawn: the alarm can be pressed again
      else if (w.spawned && w.es.every(e => !e.alive || e.state === 'flee')) {
        w.done = true;
        G.flags.bonusHp = TUNE.tut.alarmBonusHp;
        const p = G.player; p.maxHp += TUNE.tut.alarmBonusHp; p.hp = p.maxHp;
        Sfx.play('feed'); Sfx.play('roar'); FX.ring(p.cx, p.cy, 90, '182,255,58', 0.6, 5); FX.flash(p.cx, p.cy, 90, 1, '182,255,58', 0.4);
        this.rewardT = 3.5;
        UI.radio('[CTRL] ...Armory team? Armory, respond.', 1);
      }
    }
    for (const q of this.list) { if (q.jet > 0) { q.jet -= dt; if (Math.random() < 0.8) FX.burst(q.x, q.y - 4, { n: 3, col: ['rgba(230,235,235,0.7)', 'rgba(200,210,210,0.5)'], spd: 2.5, ang: -Math.PI / 2, spread: 1.6, stain: false, life: 0.8 }); } if (q.glitch > 0) q.glitch -= dt; }
  },
  // in the world (behind characters)
  drawWorld(c, cx, cy) {
    const t = G.time;
    for (const q of this.list) {
      const x = Math.round(q.x - cx), y = Math.round(q.y - cy);
      if (x < -40 || x > VW + 40) continue;
      if (q.id === 'switch') {
        c.fillStyle = '#c8c2aa'; c.fillRect(x - 4, y - 6, 8, 12); c.fillStyle = '#8a8470'; c.fillRect(x - 4, y + 5, 8, 1);
        c.fillStyle = '#3a3830'; c.fillRect(x - 1, this.lightsOff > 0 ? y + 1 : y - 3, 2, 3);
      } else if (q.id === 'mug') {
        if (!q.fall && !q.broken) { c.fillStyle = '#e8e2d0'; c.fillRect(x - 2, y - 3, 4, 5); c.fillRect(x + 2, y - 2, 1, 3); c.fillStyle = '#4a2a10'; c.fillRect(x - 1, y - 3, 2, 1); }
        if (q.fall) { c.save(); c.translate(Math.round(q.fall.x - cx), Math.round(q.fall.y - cy)); c.rotate(q.fall.rot); c.fillStyle = '#e8e2d0'; c.fillRect(-2, -3, 4, 5); c.restore(); }
        if (q.broken) { c.fillStyle = '#d8d0c0'; c.fillRect(Math.round(q.broken.x - cx) - 4, 286 - cy, 2, 1); c.fillRect(Math.round(q.broken.x - cx) + 1, 286 - cy, 3, 1); c.fillStyle = '#3a2210'; c.fillRect(Math.round(q.broken.x - cx) - 6, 287 - cy, 12, 1); }
      } else if (q.id === 'alarm') {
        c.fillStyle = '#2a2e2c'; c.fillRect(x - 6, y - 8, 12, 14); c.fillStyle = '#4a504e'; c.fillRect(x - 6, y - 8, 12, 1);
        c.fillStyle = q.wave && !q.wave.done ? (Math.sin(t * 12) > 0 ? '#ff3020' : '#5a1010') : '#8a1a14'; c.beginPath(); c.arc(x, y - 1, 3, 0, Math.PI * 2); c.fill();
        c.fillStyle = '#c9b040'; c.fillRect(x - 6, y + 6, 12, 2);
      } else if (q.id === 'valve') {
        c.fillStyle = '#3e4644'; c.fillRect(x - 20, y + 2, 40, 4); c.fillRect(x - 2, y - 8, 4, 10);
        c.save(); c.translate(x, y - 9); c.rotate(q.jet > 0 ? t * 8 : 0); c.strokeStyle = '#8a2a20'; c.lineWidth = 2;
        c.beginPath(); c.arc(0, 0, 5, 0, Math.PI * 2); c.moveTo(-5, 0); c.lineTo(5, 0); c.moveTo(0, -5); c.lineTo(0, 5); c.stroke(); c.restore();
      } else if (q.id === 'monitor') {
        c.fillStyle = '#2a2e2c'; c.fillRect(x - 12, y - 10, 24, 18); c.fillRect(x - 2, y + 8, 4, 32); c.fillRect(x - 10, 284 - cy, 20, 4);
        const g = q.glitch > 0;
        c.fillStyle = g ? (Math.random() < 0.5 ? '#0c2a08' : '#204010') : '#0b1412'; c.fillRect(x - 10, y - 8, 20, 14);
        if (g) { c.fillStyle = COL.alien; for (let i = 0; i < 5; i++) c.fillRect(x - 9 + randi(0, 16), y - 7 + randi(0, 11), randi(1, 4), 1); }
        else { c.fillStyle = 'rgba(80,255,140,0.35)'; c.fillRect(x - 8, y - 6 + Math.floor(t * 3) % 10, 16, 1); }
      }
    }
  },
  // the faint glint and the found counter (display resolution)
  draw(s, k, ox, oy, font) {
    const t = G.time;
    for (const [i, q] of this.list.entries()) {
      if (this.found.has(q.id) && q.id !== 'switch' && q.id !== 'valve') continue;
      if (q.cd > 0) continue;
      // v0.9.1 (Omer: "I didn't find them"): a soft shiny glow behind each one, always on
      { const x = ox + (q.x - G.camX) * k, y = oy + (q.y - 2 - G.camY) * k, br = 0.6 + 0.4 * Math.sin(t * 2.5 + i), R = (22 + 3 * Math.sin(t * 2.5 + i)) * k;
        if (x > -R && x < ox + VW * k + R) {
          s.save(); s.globalCompositeOperation = 'lighter';
          const g = s.createRadialGradient(x, y, 0, x, y, R);
          g.addColorStop(0, `rgba(230,255,190,${0.42 * br})`); g.addColorStop(0.4, `rgba(182,255,58,${0.22 * br})`); g.addColorStop(1, 'rgba(182,255,58,0)');
          s.fillStyle = g; s.fillRect(x - R, y - R, R * 2, R * 2); s.restore();
        } }
      const ph = (t * 0.6 + i * 0.37) % 1;
      if (ph > 0.12) continue;
      const a = Math.sin(ph / 0.12 * Math.PI), x = ox + (q.x - G.camX) * k + 5 * k, y = oy + (q.y - 8 - G.camY) * k, r = 5 * k;
      s.save(); s.globalAlpha = a; s.strokeStyle = '#fff6d0'; s.lineWidth = Math.max(1, 0.8 * k);
      s.beginPath(); s.moveTo(x - r, y); s.lineTo(x + r, y); s.moveTo(x, y - r); s.lineTo(x, y + r); s.stroke(); s.restore();
    }
    if (this.toastT > 0) {
      s.save(); s.globalAlpha = Math.min(1, this.toastT * 2); s.font = font(8); s.textAlign = 'right'; s.textBaseline = 'top';
      s.shadowColor = 'rgba(182,255,58,0.9)'; s.shadowBlur = 8 * k; s.fillStyle = COL.alien;
      s.fillText(`◆ ${this.found.size} / ${this.list.length}`, ox + (VW - 8) * k, oy + 34 * k);
      s.restore();
    }
    if (this.rewardT > 0) {
      s.save(); s.globalAlpha = Math.min(1, this.rewardT * 2); s.font = font(8); s.textAlign = 'left'; s.textBaseline = 'middle';
      s.shadowColor = 'rgba(182,255,58,0.9)'; s.shadowBlur = 8 * k; s.fillStyle = COL.alien;
      s.fillText(`+${TUNE.tut.alarmBonusHp} MAX`, ox + 104 * k, oy + 14 * k);
      s.restore();
    }
  },
};
Secrets.init();
Tut1.reset();
