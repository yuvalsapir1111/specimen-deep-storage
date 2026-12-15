'use strict';
// HUD drawn at display resolution: vein health bar, exposure, "instinct" text, radio log.
const UI = {
  instinct: null,     // { text, hint, t }
  log: [],            // { text, t, shown }
  queue: [],          // pending radio messages { text, delay }

  marks: [],          // world-space pointers, rebuilt every step: { x, y, kind, label }

  // Point at something in the world: 'down'/'up' arrows (where to go), 'prey' (what to kill),
  // 'danger' (what will see you), 'use' (something to use).
  mark(x, y, kind, label = '') { this.marks.push({ x, y, kind, label }); },

  // Pacing: a prompt stays up at least HOLD seconds so it can be read; the newest wanted prompt waits
  // in "pending" (null = clear). Warnings that need a reaction right now cut in.
  HOLD: TUNE.promptHold,
  URGENT: new Set(['HOME. PRESS E.', 'RUN.', 'FREEZE.', 'DODGE.', 'FIRE.', 'TOO BRIGHT.', 'POUNCE.', 'NOW. THE TANK.', 'TAKE IT.', 'FEED.']),
  pending: undefined,
  radioGap: 0,
  say(text, hint = '') {
    const cur = this.instinct;
    if (cur && cur.text === text && cur.hint === hint) { this.pending = undefined; return; }
    if (cur && cur.t < this.HOLD && !this.URGENT.has(text)) { this.pending = { text, hint }; return; }
    this.instinct = { text, hint, t: 0 }; this.pending = undefined;
  },
  clear() {
    if (this.instinct && this.instinct.t < this.HOLD) { this.pending = null; return; }
    this.instinct = null; this.pending = undefined;
  },
  // A big two-line card after each evolution: what the new body KEPT and what is NEW.
  card(title, lines) { this.cardBox = { title, lines, t: 0 }; },
  radio(text, delay = 0) { this.queue.push({ text, delay }); },
  reset() { this.instinct = null; this.pending = undefined; this.log.length = 0; this.queue.length = 0; this.radioGap = 0; },

  update(dt) {
    if (this.instinct) this.instinct.t += dt;
    if (this.hpFlash) this.hpFlash.t = Math.max(0, this.hpFlash.t - dt);
    this.objT = (this.objT || 0) + dt;
    if (this.cardBox) { this.cardBox.t += dt; if (this.cardBox.t > TUNE.keptCardTime) this.cardBox = null; }
    if (this.pending !== undefined && (!this.instinct || this.instinct.t >= this.HOLD)) {
      const p = this.pending; this.pending = undefined;
      this.instinct = p ? { text: p.text, hint: p.hint, t: 0 } : null;
    }
    // radio: one line at a time, a few seconds apart, so the log never floods
    this.radioGap -= dt;
    for (const q of this.queue) q.delay -= dt;
    if (this.queue.length && this.queue[0].delay <= 0 && this.radioGap <= 0) {
      const q = this.queue.shift();
      this.log.push({ text: q.text, t: 0 });
      if (this.log.length > 3) this.log.shift();
      Sfx.play('radio');
      this.radioGap = 3;
    }
    for (const l of this.log) l.t += dt;
    this.log = this.log.filter(l => l.t < 11);
  },

  draw(s, k, ox, oy, game) {
    const p = game.player;
    const font = (px, w = 'bold') => `${w} ${Math.round(px * k)}px "Courier New", monospace`;

    // --- health: a vein in a glass tube, now labelled (playtest: nobody read it as health) ---
    const hx = ox + 26 * k, hy = oy + 10 * k, hw = 64 * k, hh = 8 * k;
    if (this.lastHp !== undefined && p.hp !== this.lastHp && p.maxHp === this.lastMax) this.hpFlash = { good: p.hp > this.lastHp, t: 0.45 };
    this.lastHp = p.hp; this.lastMax = p.maxHp;
    s.font = font(8); s.textAlign = 'left'; s.textBaseline = 'middle';
    s.fillStyle = '#e8e2d0'; s.fillText('♥', ox + 8 * k, hy + hh / 2);
    s.font = font(6); s.fillText('HP', ox + 16 * k, hy + hh / 2);
    s.fillStyle = 'rgba(0,0,0,0.6)'; s.fillRect(hx - 2 * k, hy - 2 * k, hw + 4 * k, hh + 4 * k);
    s.strokeStyle = '#7d8a6a'; s.lineWidth = Math.max(1, k * 0.8); s.strokeRect(hx - 2 * k, hy - 2 * k, hw + 4 * k, hh + 4 * k);
    const frac = clamp(p.hp / p.maxHp, 0, 1);
    const pulse = 0.75 + 0.25 * Math.sin(game.time * (frac < 0.4 ? 12 : 4));
    s.fillStyle = `rgba(${COL.alienRGB},${pulse})`; s.fillRect(hx, hy, hw * frac, hh);
    s.fillStyle = 'rgba(30,60,0,0.6)';
    for (let i = 1; i < p.maxHp; i++) s.fillRect(hx + hw * i / p.maxHp - k / 2, hy, k, hh);
    s.fillStyle = 'rgba(255,255,255,0.25)'; s.fillRect(hx, hy + k, hw * frac, k);
    if (this.hpFlash && this.hpFlash.t > 0) {   // red on damage, green on a heal
      s.fillStyle = this.hpFlash.good ? `rgba(120,255,120,${this.hpFlash.t * 1.6})` : `rgba(255,50,40,${this.hpFlash.t * 1.6})`;
      s.fillRect(hx - 2 * k, hy - 2 * k, hw + 4 * k, hh + 4 * k);
    }
    s.font = font(6); s.textAlign = 'left'; s.textBaseline = 'middle'; s.fillStyle = '#e8e2d0';
    s.fillText(`${Math.max(0, Math.ceil(p.hp))}/${p.maxHp}`, hx + hw + 5 * k, hy + hh / 2);

    // --- exposure / disguise ---
    s.font = font(6);
    s.textAlign = 'left'; s.textBaseline = 'top';
    if (game.form !== 'spore') {
      // line 1: disguise / form name, then light (v0.5: light matters in every form)
      const lit = game.exposure >= TUNE.darkLevel;
      let x0 = hx;
      const put = (txt, col) => { s.fillStyle = col; s.fillText(txt, x0, hy + hh + 5 * k); x0 += s.measureText(txt).width + 6 * k; };
      if (game.form === 'host') put(game.unmasked ? '◉ UNMASKED' : '○ DISGUISED', game.unmasked ? '#ff6a4a' : 'rgba(150,200,90,0.7)');
      else put(game.form === 'choir' ? 'CHOIR' : 'ABOMINATION', 'rgba(190,140,255,0.85)');
      put(lit ? '◉ IN LIGHT' : '○ IN DARK', lit ? '#ffb347' : 'rgba(150,200,90,0.7)');
      if (game.feedCd > 0) put(`SATED ${Math.ceil(game.feedCd)}s`, 'rgba(230,120,110,0.85)');
      if (game.form !== 'host') {   // line 2: the Q powers
        const pw = game.form === 'choir'
          ? [['lash', true], ['scream', p.screamCd <= 0]]
          : [['lash', p.lashCd <= 0], ['charge', p.dashCd <= 0]];
        let x1 = hx;
        for (const [n, ready] of pw) { const t = (ready ? '● ' : '○ ') + n; s.fillStyle = ready ? COL.alien : 'rgba(150,200,90,0.4)'; s.fillText(t, x1, hy + hh + 13 * k); x1 += s.measureText(t).width + 6 * k; }
      } else if (p.lockedQ > 0) {
        s.fillStyle = `rgba(190,140,255,${Math.min(1, p.lockedQ)})`;
        s.fillText('Q: LOCKED. This body is too weak. Mutate to unlock.', hx, hy + hh + 13 * k);
      }
    } else {
      const exposed = game.exposure > 0.35;
      s.fillStyle = exposed ? '#ffb347' : 'rgba(150,200,90,0.7)';
      s.fillText(exposed ? '◉ EXPOSED' : '○ HIDDEN', hx, hy + hh + 5 * k);
    }

    // --- objective: always says what to do next (playtest: "not clear what you do or why") ---
    const obj = game.objective;
    if (obj) {
      if (obj.text !== this.objText) { this.objText = obj.text; this.objT = 0; }
      const oyy = hy + hh + (game.form !== 'spore' ? 23 : 15) * k;
      s.font = font(6); s.textAlign = 'left'; s.textBaseline = 'top';
      const fresh = this.objT < 1.2 && Math.floor(this.objT * 6) % 2 === 0;
      s.fillStyle = fresh ? '#ffffff' : '#e8e2d0';
      s.fillText('▸ ' + obj.text, ox + 8 * k, oyy);
      if (obj.why && this.objT < 7) {
        s.globalAlpha = Math.min(1, (7 - this.objT) / 1.5) * 0.85;
        s.font = font(5, 'italic'); s.fillStyle = '#9aa58a';
        s.fillText(obj.why, ox + 14 * k, oyy + 9 * k);
        s.globalAlpha = 1;
      }
    }

    // --- speech: what the humans say ---
    s.save();
    s.textAlign = 'center'; s.textBaseline = 'bottom';
    s.font = font(6, 'bold');
    for (const e of game.enemies || []) {
      if (!e.speech) continue;
      const sp = e.speech, txt = sp.text.slice(0, Math.floor(sp.t * 40));
      if (!txt) continue;
      const x = ox + (e.x - game.camX) * k, y = oy + (e.y - (e.kind === 'juggernaut' ? 104 : 64) - game.camY) * k;
      const w = s.measureText(txt).width;
      s.globalAlpha = sp.t > sp.dur - 0.3 ? Math.max(0, (sp.dur - sp.t) / 0.3) : 1;
      s.fillStyle = 'rgba(0,0,0,0.65)'; s.fillRect(x - w / 2 - 3 * k, y - 9 * k, w + 6 * k, 10 * k);
      s.fillStyle = e.state === 'flee' ? '#9ad0ff' : e.state === 'alert' ? '#ffd0c0' : '#e8e8dc';
      s.fillText(txt, x, y);
    }
    s.restore();

    // --- world markers ---
    s.save();
    s.textAlign = 'center'; s.textBaseline = 'middle'; s.font = font(7);
    for (const m of this.marks) {
      const x = clamp(ox + (m.x - game.camX) * k, ox + 14 * k, ox + (VW - 14) * k);
      const y = clamp(oy + (m.y - game.camY) * k, oy + 14 * k, oy + (VH - 14) * k);
      const t = game.time, bob = Math.sin(t * 6) * 3 * k, pulse = 0.6 + 0.4 * Math.sin(t * 10);
      const col = m.kind === 'danger' ? '255,70,50' : m.kind === 'use' ? '255,210,80' : COL.alienRGB;
      s.strokeStyle = `rgba(${col},${pulse})`; s.fillStyle = `rgba(${col},${0.5 + 0.5 * pulse})`;
      s.lineWidth = Math.max(1, k * 1.2);
      s.shadowColor = `rgba(${col},0.8)`; s.shadowBlur = 6 * k;
      if (m.kind === 'down' || m.kind === 'up') {
        const d = m.kind === 'down' ? 1 : -1, ay = y - d * (10 * k) + d * bob;
        s.beginPath(); s.moveTo(x - 6 * k, ay - d * 6 * k); s.lineTo(x, ay); s.lineTo(x + 6 * k, ay - d * 6 * k); s.stroke();
        s.beginPath(); s.moveTo(x - 6 * k, ay - d * 11 * k); s.lineTo(x, ay - d * 5 * k); s.lineTo(x + 6 * k, ay - d * 11 * k); s.stroke();
        if (m.label) s.fillText(m.label, x, ay - d * 19 * k);
      } else if (m.kind === 'danger') {
        s.beginPath(); s.ellipse(x, y, 7 * k, 4 * k, 0, 0, Math.PI * 2); s.stroke();
        s.beginPath(); s.arc(x, y, 2 * k, 0, Math.PI * 2); s.fill();
        if (m.label) s.fillText(m.label, x, y - 10 * k);
      } else { // prey / use: closing brackets
        const r = (m.kind === 'prey' ? 16 : 12) * k + (1 - pulse) * 4 * k, c = 5 * k;
        for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
          s.beginPath(); s.moveTo(x + sx * r, y + sy * (r - c)); s.lineTo(x + sx * r, y + sy * r); s.lineTo(x + sx * (r - c), y + sy * r); s.stroke();
        }
        if (m.label) s.fillText(m.label, x, y - r - 7 * k);
      }
    }
    s.restore();

    // --- instinct text, scratched and shaking, next to the creature ---
    const ins = this.instinct;
    if (ins) {
      const a = Math.min(1, ins.t * 4);
      const lift = p.form && p.form !== 'spore' ? (p.form === 'abom' ? 10 : 34) : 26;
      const sx = ox + (p.cx - game.camX + 26 + (p.form === 'abom' ? 14 : 0)) * k, sy = oy + (p.y - game.camY - lift) * k;
      const px = clamp(sx, ox + 20 * k, ox + (VW - 150) * k), py = clamp(sy, oy + 40 * k, oy + (VH - 70) * k);
      s.save();
      s.globalAlpha = a;
      s.shadowColor = `rgba(${COL.alienRGB},0.8)`; s.shadowBlur = 10 * k;
      s.font = font(15);
      s.fillStyle = COL.alien;
      let cx = px;
      const jit = Math.floor(game.time * 14);
      for (let i = 0; i < ins.text.length; i++) {
        const ch = ins.text[i];
        const h = Math.sin(i * 12.9898 + jit * 78.233) * 43758.5453;
        const j = (h - Math.floor(h) - 0.5) * 1.6 * k;
        s.fillText(ch, cx + j, py + j * 0.7);
        cx += s.measureText(ch).width;
      }
      if (ins.hint) {
        s.shadowBlur = 4 * k;
        s.font = font(7);
        s.fillStyle = 'rgba(210,255,150,0.9)';
        s.fillText('[' + ins.hint + ']', px, py + 18 * k);
      }
      s.restore();
    }

    // --- boss bar, top center ---
    const b = game.boss;
    if (b && !b.dead && b.state !== 'enter') {
      const bw = 200 * k, bx = ox + (VW / 2) * k - bw / 2, by = oy + 14 * k;
      s.save();
      s.fillStyle = 'rgba(0,0,0,0.6)'; s.fillRect(bx - 2 * k, by - 2 * k, bw + 4 * k, 9 * k);
      const armor = Math.max(0, b.armor) / 32, flesh = Math.max(0, b.hp - 3) / 17;
      s.fillStyle = '#8a9098'; s.fillRect(bx, by, bw * armor, 2 * k);
      s.fillStyle = b.broken ? COL.alien : '#b02020'; s.fillRect(bx, by + 3 * k, bw * (b.broken ? 1 : flesh), 2 * k);
      s.font = font(6); s.textAlign = 'center'; s.textBaseline = 'top'; s.fillStyle = '#d8d0c0';
      s.fillText(b.broken ? 'JUGGERNAUT — BROKEN' : 'JUGGERNAUT', ox + (VW / 2) * k, by + 9 * k);
      s.restore();
    }

    // --- evolution card: KEPT / NEW (v0.5: "it felt like starting over after every mutation") ---
    if (this.cardBox) {
      const c = this.cardBox, a = Math.min(1, c.t * 4, (TUNE.keptCardTime - c.t) * 2);
      s.save(); s.globalAlpha = Math.max(0, a);
      const cw = 250 * k, ch = (20 + c.lines.length * 10) * k, cx0 = ox + (VW / 2) * k - cw / 2, cy0 = oy + 64 * k;
      s.fillStyle = 'rgba(8,4,14,0.82)'; s.fillRect(cx0, cy0, cw, ch);
      s.strokeStyle = 'rgba(190,140,255,0.8)'; s.lineWidth = Math.max(1, k); s.strokeRect(cx0, cy0, cw, ch);
      s.textAlign = 'center'; s.textBaseline = 'top';
      s.font = font(8); s.fillStyle = '#e6d6ff'; s.fillText(c.title, cx0 + cw / 2, cy0 + 5 * k);
      s.font = font(6);
      c.lines.forEach((ln, i) => { s.fillStyle = ln.startsWith('NEW') ? COL.alien : '#d8d0c0'; s.fillText(ln, cx0 + cw / 2, cy0 + (17 + i * 10) * k); });
      s.restore();
    }

    // --- radio / system log, bottom right ---
    s.save();
    s.textAlign = 'right'; s.textBaseline = 'bottom';
    s.font = font(7);
    let ly = oy + (VH - 10) * k;
    for (let i = this.log.length - 1; i >= 0; i--) {
      const l = this.log[i];
      const chars = Math.floor(l.t * 45);
      const txt = l.text.slice(0, chars);
      const a = l.t > 7.5 ? Math.max(0, 1 - (l.t - 7.5) / 1.5) : 1;
      s.globalAlpha = a;
      s.fillStyle = 'rgba(0,0,0,0.5)';
      const w = s.measureText(txt).width;
      s.fillRect(ox + (VW - 10) * k - w - 3 * k, ly - 9 * k, w + 6 * k, 10 * k);
      s.fillStyle = l.text.startsWith('[') ? COL.radio : '#c6d48a';
      s.fillText(txt, ox + (VW - 10) * k, ly);
      ly -= 11 * k;
    }
    s.restore();
  },
};
