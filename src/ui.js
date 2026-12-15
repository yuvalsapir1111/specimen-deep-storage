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
  radio(text, delay = 0) { this.queue.push({ text, delay }); },
  reset() { this.instinct = null; this.pending = undefined; this.log.length = 0; this.queue.length = 0; this.radioGap = 0; },

  update(dt) {
    if (this.instinct) this.instinct.t += dt;
    if (this.hpFlash) this.hpFlash.t = Math.max(0, this.hpFlash.t - dt);
    this.objT = (this.objT || 0) + dt;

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

  ABILITIES: {
    host: [['SPACE', 'climb', 'kept', 'clung'], ['SHIFT', 'dodge', '', 'dodged'], ['E', 'take', '', 'exec'], ['Q', 'locked', 'lock', '']],
    choir: [['SPACE', 'climb', '', 'clung'], ['SHIFT', 'dodge', '', 'dodged'], ['E', 'take', '', 'exec'], ['Q', 'lash', 'new', 'whipped'], ['hold Q', 'scream', 'new', 'screamed']],
    abom: [['SPACE', 'climb', '', 'clung'], ['SHIFT', 'dodge', '', 'dodged'], ['E', 'take', '', 'exec'], ['Q', 'lash', 'kept', 'abomLash'], ['hold Q', 'charge', 'new', 'dashed']],
  },
  drawAbilityBar(s, k, ox, oy, game, font) {
    const p = game.player, list = this.ABILITIES[game.form], t = game.time;
    if (this.barForm !== game.form) { this.barForm = game.form; this.barT = t; }
    const flare = Math.max(0, 1 - (t - this.barT) / 2.5);        // the whole bar flares when the body changes
    const sw = 46 * k, sh = 26 * k, gap = 4 * k, x0 = ox + 8 * k, y0 = oy + (VH - 34) * k;
    s.save(); s.textAlign = 'center'; s.textBaseline = 'middle';
    list.forEach(([key, name, tag, flag], i) => {
      const x = x0 + i * (sw + gap), y = y0;
      const fresh = tag && tag !== 'lock' && !(flag && G.flags[flag]);
      const locked = tag === 'lock';
      const cd = name === 'scream' ? p.screamCd / 5 : name === 'charge' ? p.dashCd / 1.3 : name === 'lash' && game.form === 'abom' ? p.lashCd / TUNE.lashCooldown : 0;
      const tc = tag === 'new' ? '255,210,80' : '190,140,255';
      const glow = fresh ? 0.55 + 0.45 * Math.sin(t * 6) : 0;
      if (fresh || flare > 0) { s.shadowColor = `rgba(${fresh ? tc : '182,255,58'},0.9)`; s.shadowBlur = (8 * Math.max(glow, flare)) * k; }
      s.fillStyle = locked ? 'rgba(20,20,20,0.6)' : 'rgba(6,10,4,0.72)'; s.fillRect(x, y, sw, sh);
      s.shadowBlur = 0;
      s.strokeStyle = fresh ? `rgba(${tc},${0.6 + 0.4 * glow})` : locked ? 'rgba(120,120,120,0.5)' : `rgba(150,200,90,${0.45 + 0.5 * flare})`;
      s.lineWidth = Math.max(1, k * (fresh ? 1.4 : 0.8)); s.strokeRect(x, y, sw, sh);
      if (cd > 0) { s.fillStyle = 'rgba(0,0,0,0.55)'; s.fillRect(x, y, sw, sh * Math.min(1, cd)); }
      s.font = font(7); s.fillStyle = locked ? (p.lockedQ > 0 ? '#ff8a6a' : '#777') : '#f2ecd8';
      s.fillText(locked ? 'Q 🔒' : key, x + sw / 2, y + 9 * k);
      s.font = font(5.5); s.fillStyle = locked ? (p.lockedQ > 0 ? '#ff8a6a' : '#666') : 'rgba(200,220,170,0.9)';
      s.fillText(locked ? (p.lockedQ > 0 ? 'mutate first' : 'locked') : name, x + sw / 2, y + 19 * k);
      if (fresh) {                                              // NEW / KEPT tag sits on the top edge
        s.font = font(5); const tw = s.measureText(tag.toUpperCase()).width + 4 * k;
        s.fillStyle = `rgb(${tc})`; s.fillRect(x + sw / 2 - tw / 2, y - 4 * k, tw, 7 * k);
        s.fillStyle = '#120a00'; s.fillText(tag.toUpperCase(), x + sw / 2, y - 0.5 * k);
      }
    });
    s.restore();
  },
  // The ship's launch button: big, shiny, pulsing, impossible to miss. No "press here" text, just the key.
  drawBigButton(s, k, x, y, t, label) {
    const pulse = 1 + 0.12 * Math.sin(t * 5), R = 20 * k * pulse;
    s.save();
    // light rays turning behind it
    s.translate(x, y);
    for (let i = 0; i < 12; i++) {
      const a = t * 0.8 + i * Math.PI / 6;
      s.fillStyle = `rgba(255,220,90,${0.10 + 0.08 * Math.sin(t * 4 + i)})`;
      s.beginPath(); s.moveTo(0, 0); s.arc(0, 0, R * 2.6, a - 0.09, a + 0.09); s.closePath(); s.fill();
    }
    // expanding ring
    const ring = (t * 0.9) % 1;
    s.strokeStyle = `rgba(255,230,120,${1 - ring})`; s.lineWidth = 2 * k;
    s.beginPath(); s.arc(0, 0, R * (1 + ring * 1.4), 0, Math.PI * 2); s.stroke();
    // the button: gold dome with a highlight
    s.shadowColor = 'rgba(255,210,80,1)'; s.shadowBlur = 22 * k;
    const g = s.createRadialGradient(-R * 0.35, -R * 0.4, R * 0.1, 0, 0, R);
    g.addColorStop(0, '#fffbe0'); g.addColorStop(0.35, '#ffd447'); g.addColorStop(1, '#c47a00');
    s.fillStyle = g; s.beginPath(); s.arc(0, 0, R, 0, Math.PI * 2); s.fill();
    s.shadowBlur = 0;
    s.strokeStyle = '#fff3b0'; s.lineWidth = 1.5 * k; s.stroke();
    // a shine sweeping across
    const sweep = ((t * 0.7) % 1.6) - 0.3;
    s.save(); s.beginPath(); s.arc(0, 0, R, 0, Math.PI * 2); s.clip();
    s.fillStyle = 'rgba(255,255,255,0.55)'; s.fillRect(-R + sweep * 2 * R, -R, R * 0.3, R * 2);
    s.restore();
    s.font = `bold ${Math.round(18 * k * pulse)}px "Courier New", monospace`;
    s.textAlign = 'center'; s.textBaseline = 'middle'; s.fillStyle = '#3a1d00';
    s.fillText(label || 'E', 0, k);
    s.restore();
  },

  draw(s, k, ox, oy, game) {
    const p = game.player;
    const font = (px, w = 'bold') => `${w} ${Math.round(px * k)}px "Courier New", monospace`;

    // --- health: a blood vein in a glass tube. Red so it reads as health; the number beside it (Omer 15.12) ---
    const hx = ox + 8 * k, hy = oy + 10 * k, hw = 64 * k, hh = 8 * k;
    if (this.lastHp !== undefined && p.hp !== this.lastHp && p.maxHp === this.lastMax) this.hpFlash = { good: p.hp > this.lastHp, t: 0.45 };
    if (this.lastMax !== p.maxHp) this.hpTrail = p.hp;
    this.lastHp = p.hp; this.lastMax = p.maxHp;
    const frac = clamp(p.hp / p.maxHp, 0, 1);
    this.hpTrail = Math.max(p.hp, (this.hpTrail ?? p.hp) - 0.04 * p.maxHp * 0.25);   // lost blood drains away slowly
    const trail = clamp(this.hpTrail / p.maxHp, 0, 1);
    s.fillStyle = 'rgba(8,0,0,0.7)'; s.fillRect(hx - 2 * k, hy - 2 * k, hw + 4 * k, hh + 4 * k);
    s.strokeStyle = 'rgba(150,60,55,0.85)'; s.lineWidth = Math.max(1, k * 0.8); s.strokeRect(hx - 2 * k, hy - 2 * k, hw + 4 * k, hh + 4 * k);
    s.fillStyle = 'rgba(110,10,14,0.85)'; s.fillRect(hx, hy, hw * trail, hh);          // the drained part, dark
    const pulse = 0.8 + 0.2 * Math.sin(game.time * (frac < 0.35 ? 12 : 3));
    const gr = s.createLinearGradient(0, hy, 0, hy + hh);
    gr.addColorStop(0, `rgba(255,96,80,${pulse})`); gr.addColorStop(0.5, `rgba(214,24,30,${pulse})`); gr.addColorStop(1, `rgba(120,6,12,${pulse})`);
    s.fillStyle = gr; s.fillRect(hx, hy, hw * frac, hh);
    s.fillStyle = 'rgba(40,0,0,0.65)';                                              // one notch per point
    for (let i = 1; i < p.maxHp; i++) s.fillRect(hx + hw * i / p.maxHp - k / 2, hy, k, hh);
    s.fillStyle = 'rgba(255,220,210,0.3)'; s.fillRect(hx, hy + k, hw * frac, k);   // glass highlight
    if (this.hpFlash && this.hpFlash.t > 0) {   // white flash on damage, soft green on a heal
      s.fillStyle = this.hpFlash.good ? `rgba(150,255,140,${this.hpFlash.t * 1.2})` : `rgba(255,235,230,${this.hpFlash.t * 1.4})`;
      s.fillRect(hx - 2 * k, hy - 2 * k, hw + 4 * k, hh + 4 * k);
    }
    s.font = font(6); s.textAlign = 'left'; s.textBaseline = 'middle';
    s.fillStyle = frac < 0.35 ? '#ff6a5a' : '#e8e2d0';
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
    } else {
      const exposed = game.exposure > 0.35;
      s.fillStyle = exposed ? '#ffb347' : 'rgba(150,200,90,0.7)';
      s.fillText(exposed ? '◉ EXPOSED' : '○ HIDDEN', hx, hy + hh + 5 * k);
    }

    // --- objective: always says what to do next (playtest: "not clear what you do or why") ---
    const obj = game.objective;
    if (obj) {
      if (obj.text !== this.objText) { this.objText = obj.text; this.objT = 0; }
      const oyy = hy + hh + 15 * k;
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
      if (m.kind === 'button') { this.drawBigButton(s, k, x, y, t, m.label); continue; }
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

    // --- ability bar, bottom left (v0.5b, replaces the KEPT/NEW pop-up nobody could read) ---
    // Every power this body has, with its key. A power that is NEW to this body (gold) or KEPT from the
    // last one (purple) glows with a tag until you use it once. When the body changes, the bar flares.
    if (game.form !== 'spore' && G.state !== 'mutate') this.drawAbilityBar(s, k, ox, oy, game, font);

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
