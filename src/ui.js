'use strict';
// v0.8.2 (Omri): the three action keys sit side by side: J attack, K special, L take. E and Q still work,
// but every hint on screen shows K and L. The game's text still says E / Q; this swaps them when drawn.
const KEYLBL = s => s ? String(s).replace(/\bE\b/g, 'L').replace(/\bQ\b/g, 'K') : s;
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
  URGENT: new Set(['HOME. PRESS E.', 'RUN.', 'FREEZE.', 'DODGE.', 'FIRE.', 'TOO BRIGHT.', 'POUNCE.', 'NOW. THE TANK.', 'TAKE IT.', 'FEED.', 'FIGHT.', 'BEHIND HIM.', 'DROP ON HIM.', 'SMELLED.', 'A DOG.']),
  pending: undefined,
  radioGap: 0,
  // v0.6: a prompt that teaches a key shows until you use that key once while it's up, then never again
  // this run (playtest: "hints are on screen all the time"). Reset on a new game.
  learned: new Set(),
  ALWAYS: new Set(['HOME. PRESS E.', 'TOO BRIGHT.']),
  // the Tab tip stays up, above every other prompt, until the player actually presses Tab (Omer 15.12)
  get LOCKED() { return !!this.instinct && this.instinct.text === 'HOLD TAB.' && !this.learned.has('HOLD TAB.'); },
  hintActions(hint) {
    if (!hint) return [];
    const h = ' ' + hint.toUpperCase() + ' ', out = [];
    if (/[^A-Z]J[^A-Z]/.test(h)) out.push('light');
    if (/SHIFT/.test(h)) out.push('dodge');
    if (/[^A-Z][QK][^A-Z]/.test(h)) out.push('ability');
    if (/[^A-Z][EL][^A-Z]/.test(h)) out.push('hunt');
    if (/SPACE/.test(h)) out.push('jump');
    if (/TAB/.test(h)) out.push('controls');
    if (/[^A-Z]A \/ D[^A-Z]/.test(h)) out.push('left', 'right');
    else if (/[^A-Z]W[^A-Z]/.test(h)) out.push('up');
    return out;
  },
  say(text, hint = '') {
    if (this.learned.has(text) && !this.ALWAYS.has(text)) return;
    if (this.tut && !this.URGENT.has(text) && !this.ALWAYS.has(text) && text !== 'HOLD TAB.') {
      const acts = this.tutActs();
      if (this.hintActions(hint).some(a => acts.has(a))) return;   // the TRY IT list already teaches this key
    }
    if (this.LOCKED && text !== 'HOLD TAB.') { this.pending = { text, hint }; return; }
    const cur = this.instinct;
    if (cur && cur.text === text && cur.hint === hint) { this.pending = undefined; return; }
    if (cur && cur.t < this.HOLD && !this.URGENT.has(text)) { this.pending = { text, hint }; return; }
    this.instinct = { text, hint, t: 0 }; this.pending = undefined;
  },
  clear() {
    if (this.LOCKED) { this.pending = null; return; }
    if (this.instinct && this.instinct.t < this.HOLD) { this.pending = null; return; }
    this.instinct = null; this.pending = undefined;
  },
  radio(text, delay = 0) {
    // v0.6: half the chatter. Only the newest waiting story line is kept, so the log never floods.
    if (this.queue.length >= 1) this.queue.length = 0;
    this.queue.push({ text, delay });
  },
  // ---- v0.8.2 (Daniel): an active tutorial. Each new body / level gets a short TRY IT list that ticks off
  // as you actually use each key. While it is up, the green prompts that teach the same keys stay quiet.
  tut: null, tutDone: new Set(), tutPressed: new Set(),
  TUTS: {
    spore: { title: 'SPORE', items: [['A / D', 'move', () => UI.tutPressed.has('left') || UI.tutPressed.has('right')], ['SPACE', 'leap', () => UI.tutPressed.has('jump')],
      ['W', 'climb a wall', () => G.flags.tutClimb], ['L', 'pounce on a human', () => G.form !== 'spore']] },
    host: { title: 'DR. HALE', items: [['J', 'attack', () => UI.tutPressed.has('light')], ['hold J', 'heavy attack', () => G.flags.heavy], ['SHIFT', 'dodge', () => G.flags.dodged],
      ['L', 'take a wounded one / feed', () => G.flags.exec || G.flags.fed]] },
    choir: { title: 'CHOIR: NEW POWERS', items: [['K', 'lash', () => G.flags.whipped], ['hold K', 'scream (stuns)', () => G.flags.screamed], ['SPACE', 'cling to a wall', () => G.flags.clung]] },
    abom: { title: 'ABOMINATION: NEW POWERS', items: [['hold K', 'charge through them', () => G.flags.dashed], ['K', 'lash', () => G.flags.abomLash], ['L', 'take / feed', () => G.flags.exec || G.flags.fed]] },
    L2: { title: 'LEVEL 2: NO ARMS', items: [['A / D', 'crawl', () => UI.tutPressed.has('left') || UI.tutPressed.has('right')], ['W', 'climb the rock', () => G.flags.tutClimb],
      ['L', 'hide inside a crew member', () => G.flags.wore]] },
    L3: { title: 'LEVEL 3: ONE ARM', items: [['J', 'strike', () => G.flags.struck], ['L', 'take one from behind', () => G.flags.took],
      ['L', 'feed on a body', () => G.flags.fed], ['L', 'hide inside a miner', () => G.flags.wore]] },
  },
  tutActs() { return this.tut ? new Set(this.hintActions(this.tut.items.filter(i => !i.done).map(i => i.key).join(' · '))) : new Set(); },
  updateTut(dt) {
    if (typeof G === 'undefined' || G.state !== 'play') return;
    if (G.level === 1) { this.tut = null; return; }   // v0.9: Level 1 teaches with key caps (tutorial.js), no TRY IT list
    for (const a of ['left', 'right', 'jump', 'light']) if (Input.hit(a)) this.tutPressed.add(a);
    if (G.player && (G.player.state === 'wall' || G.player.state === 'ceil')) G.flags.tutClimb = true;
    const id = G.level > 1 ? 'L' + G.level : G.form;
    if ((!this.tut || this.tut.id !== id) && !this.tutDone.has(id) && this.TUTS[id] && !this.intro) {
      const d = this.TUTS[id];
      this.tut = { id, title: d.title, t: 0, endT: 0, items: d.items.map(([key, label, done]) => ({ key, label, check: done, done: false })) };
      this.tutPressed.clear();
    }
    const tt = this.tut;
    if (!tt) return;
    tt.t += dt;
    for (const it of tt.items) if (!it.done && it.check()) { it.done = true; Sfx.play('tink'); }
    if (tt.items.every(i => i.done)) { tt.endT += dt; if (tt.endT > 1.6) { this.tutDone.add(tt.id); this.tut = null; } }
  },
  drawTut(s, k, ox, oy, font) {
    const tt = this.tut;
    if (!tt || G.state !== 'play') return;
    const x = ox + 8 * k, y0 = oy + 64 * k, a = Math.min(1, tt.t * 3) * (tt.endT > 0 ? Math.max(0, 1 - tt.endT / 1.6) : 1);
    s.save(); s.globalAlpha = a;
    const w = 150 * k, h = (13 + tt.items.length * 10) * k;
    s.fillStyle = 'rgba(6,8,4,0.72)'; s.fillRect(x, y0, w, h);
    s.strokeStyle = 'rgba(150,200,90,0.55)'; s.lineWidth = Math.max(1, k * 0.8); s.strokeRect(x, y0, w, h);
    s.textAlign = 'left'; s.textBaseline = 'top';
    s.font = font(6); s.fillStyle = '#ffd250'; s.fillText('TRY IT · ' + tt.title, x + 5 * k, y0 + 3 * k);
    tt.items.forEach((it, i) => {
      const y = y0 + (13 + i * 10) * k;
      s.font = font(6); const kw = s.measureText(it.key).width + 5 * k;
      s.fillStyle = it.done ? 'rgba(150,200,90,0.12)' : 'rgba(150,200,90,0.25)'; s.fillRect(x + 5 * k, y - k, kw, 8 * k);
      s.fillStyle = it.done ? '#7a8a6a' : '#f2ecd8'; s.fillText(it.key, x + 7.5 * k, y);
      s.fillStyle = it.done ? '#7a8a6a' : '#cfd8b8'; s.fillText(it.label, x + 9 * k + kw, y);
      if (it.done) { s.fillStyle = COL.alien; s.fillText('✓', x + w - 11 * k, y); }
    });
    s.restore();
  },
  intro: null,
  showIntro(lines) { this.intro = { lines, t: 0 }; },
  reset() { this.tut = null; this.tutDone.clear(); this.tutPressed.clear(); this.learned.clear(); this.intro = null; this.instinct = null; this.pending = undefined; this.log.length = 0; this.queue.length = 0; this.radioGap = 0; },

  update(dt) {
    if (this.instinct) {
      this.instinct.t += dt;
      const acts = this.hintActions(this.instinct.hint);
      if (acts.length && acts.some(a => Input.recent(a, 400))) {
        this.learned.add(this.instinct.text);
        if (this.instinct.text === 'HOLD TAB.') { this.instinct = null; if (this.pending === undefined) this.pending = null; }
      }
    }
    if (typeof G !== 'undefined' && G.form !== this.formSeen) { if (this.formSeen && G.form !== 'spore') this.newPowerT = 8; this.formSeen = G.form; }
    this.newPowerT = Math.max(0, (this.newPowerT || 0) - dt);
    if (this.intro) {
      // Omer 15.12: no skipping in the first 2 s (people skipped it by accident), then any key skips
      this.intro.t += dt;
      if (this.intro.t > 11 || (this.intro.t > TUNE.introLock && Input.anyHit())) {
        this.intro = null;
        this.instinct = null; this.pending = undefined;
        this.say('HOLD TAB.', 'TAB: all your controls and powers, any time');   // teach the Tab overlay right away
      }
    }
    this.updateTut(dt);
    if (this.hpFlash) this.hpFlash.t = Math.max(0, this.hpFlash.t - dt);
    this.objT = (this.objT || 0) + dt;

    if (this.pending !== undefined && (!this.instinct || this.instinct.t >= this.HOLD) && !this.LOCKED) {
      const p = this.pending; this.pending = undefined;
      this.instinct = p ? { text: p.text, hint: p.hint, t: 0 } : null;
    }
    // radio: one line at a time, a few seconds apart, so the log never floods
    this.radioGap -= dt;
    for (const q of this.queue) q.delay -= dt;
    const fighting = typeof G !== 'undefined' && G.enemies && G.enemies.some(e => e.alive && e.state === 'alert');
    if (this.queue.length && this.queue[0].delay <= 0 && this.radioGap <= 0 && !fighting) {
      const q = this.queue.shift();
      this.log.push({ text: q.text, t: 0 });
      if (this.log.length > 2) this.log.shift();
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
  // Hold TAB: every control for the body you're in. NEW (gold) / KEPT (purple) tags until used once.
  drawControls(s, k, ox, oy, game, font) {
    const p = game.player, f = G.flags;
    const l2 = G.level === 2, l3 = G.level === 3;
    const rows = l2 ? [['W A S D', 'move / climb rock'], ['J', 'LOCKED: find your right arm', 'lock'], ['SPACE', 'leap / drop'], ['E', 'hide inside a crew member']]
      : l3 ? [['W A S D', 'move / climb'], ['J', 'strike (right arm)', f.struck ? '' : 'new'], ['hold J', 'LOCKED: find your left arm', 'lock'], ['SPACE', 'leap / drop'],
        ['E', 'take one from behind or from above', f.took ? '' : 'new'], ['E', 'feed on a body / hide inside a miner']]
      : game.form === 'spore' ? [['W A S D', 'move / climb walls'], ['J', 'LOCKED: take over a human first', 'lock'], ['SPACE', 'leap / drop'], ['E', 'pounce on a human']]
      : [['W A S D', 'move'], ['J', 'attack'], ['hold J', 'heavy']];
    if (l2 || l3 || game.form === 'spore') { /* the spore's own controls (Omri 16.12: never list an attack you don't have) */ }
    else for (const [key, name, tag, flag] of this.ABILITIES[game.form]) {
      const label = { climb: 'cling to a wall (W / S to climb)', dodge: 'dodge', take: 'take / feed (hold)', lash: game.form === 'abom' ? 'lash (W + Q: lash a light)' : 'lash (W + Q: lash a light)', scream: 'scream', charge: 'charge through anything', locked: 'special: LOCKED, mutate first' }[name] || name;
      rows.push([key, label, tag === 'lock' ? 'lock' : tag && !(flag && f[flag]) ? tag : '']);
    }
    const notes = l2 ? ['NO ARMS: you can\'t fight. Searchlights call the soldiers.', 'Inside a host you only hide: no attacks.']
      : l3 ? ['ONE ARM: light hits only. A fight brings the guards close by.', 'Stay behind them, or drop from the ceiling. Inside a miner you only hide.']
      : game.form === 'spore' ? ['Stay in the dark. Light gives you away.']
      : ['IN DARK: you hit harder, E takes the wounded,', 'and they notice you later. IN LIGHT they see you from far.'].concat(game.form === 'abom' ? ['BLOODLUST: every kill gives back 1 HP.'] : []);
    const w = 250 * k, rh = 11 * k, h = (26 + rows.length * 11 + notes.length * 9 + 6) * k;
    const x0 = ox + (VW / 2) * k - w / 2, y0 = oy + (VH / 2) * k - h / 2;
    s.save();
    s.fillStyle = 'rgba(0,0,0,0.45)'; s.fillRect(ox, oy, VW * k, VH * k);
    s.fillStyle = 'rgba(8,10,6,0.92)'; s.fillRect(x0, y0, w, h);
    s.strokeStyle = 'rgba(150,200,90,0.8)'; s.lineWidth = Math.max(1, k); s.strokeRect(x0, y0, w, h);
    s.font = font(8); s.textAlign = 'center'; s.textBaseline = 'top'; s.fillStyle = '#e8e2d0';
    s.fillText({ spore: 'SPORE', host: 'DR. HALE', choir: 'CHOIR', abom: 'ABOMINATION' }[game.form] + ' · CONTROLS', x0 + w / 2, y0 + 7 * k);
    rows.forEach(([key0, label0, tag], i) => {
      const key = KEYLBL(key0), label = KEYLBL(label0);
      const y = y0 + (22 + i * 11) * k;
      s.font = font(6); s.textBaseline = 'top';
      const kw = s.measureText(key).width + 6 * k, kx = x0 + 92 * k - kw;
      s.fillStyle = tag === 'lock' ? 'rgba(90,90,90,0.6)' : 'rgba(150,200,90,0.18)'; s.fillRect(kx, y - k, kw, 9 * k);
      s.strokeStyle = tag === 'lock' ? '#666' : 'rgba(150,200,90,0.7)'; s.strokeRect(kx, y - k, kw, 9 * k);
      s.textAlign = 'center'; s.fillStyle = tag === 'lock' ? '#888' : '#f2ecd8'; s.fillText(key, kx + kw / 2, y);
      s.textAlign = 'left'; s.fillStyle = tag === 'lock' ? '#888' : '#cfd8b8'; s.fillText(label, x0 + 98 * k, y);
      if (tag === 'new' || tag === 'kept') {
        const tw = s.measureText(label).width;
        s.font = font(5); s.fillStyle = tag === 'new' ? '#ffd250' : '#be8cff';
        s.fillText(tag.toUpperCase(), x0 + 102 * k + tw, y + k);
      }
    });
    s.font = font(5.5, 'italic'); s.fillStyle = '#a8a08a'; s.textAlign = 'center';
    notes.forEach((n, i) => s.fillText(n, x0 + w / 2, y0 + (26 + rows.length * 11 + i * 9) * k));
    s.restore();
  },
  // The opening: three lines of story, any key skips.
  drawIntro(s, k, ox, oy, font) {
    const it = this.intro, a = Math.min(1, it.t * 4, (11 - it.t) / 1.2);
    s.save(); s.globalAlpha = Math.max(0, a);
    s.fillStyle = 'rgba(0,0,0,0.78)'; s.fillRect(ox, oy, VW * k, VH * k);
    s.textAlign = 'center'; s.textBaseline = 'middle';
    it.lines.forEach((ln, i) => {
      const la = clamp((it.t - 0.4 - i * 1.3) * 1.5, 0, 1);
      s.globalAlpha = Math.max(0, a) * la;
      s.font = font(i === it.lines.length - 1 ? 11 : 8, i === it.lines.length - 1 ? 'bold' : 'italic');
      s.fillStyle = i === it.lines.length - 1 ? COL.alien : '#d8d0c0';
      s.fillText(ln, ox + (VW / 2) * k, oy + (VH / 2 - 22 + i * 18) * k);
    });
    s.globalAlpha = Math.max(0, a) * 0.6; s.font = font(5.5); s.fillStyle = '#9aa58a';
    if (it.t > TUNE.introLock) s.fillText('press any key', ox + (VW / 2) * k, oy + (VH - 30) * k);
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
      // v0.6 (Omer): bigger, with a gold quest badge so it reads as THE main mission
      const oyy = hy + hh + 15 * k, bx = ox + 8 * k, br = 5.5 * k;
      const fresh = this.objT < 1.2 && Math.floor(this.objT * 6) % 2 === 0;
      s.save();
      s.shadowColor = 'rgba(255,200,60,0.9)'; s.shadowBlur = (4 + (this.objT < 2 ? 6 : 2 * Math.sin(game.time * 3) + 2)) * k;
      s.fillStyle = '#f5c542'; s.beginPath(); s.arc(bx + br, oyy + br, br, 0, Math.PI * 2); s.fill();
      s.shadowBlur = 0; s.fillStyle = '#2a1a00'; s.font = font(8); s.textAlign = 'center'; s.textBaseline = 'middle';
      s.fillText('?', bx + br, oyy + br + 0.5 * k);
      s.restore();
      s.font = font(9); s.textAlign = 'left'; s.textBaseline = 'middle';
      const otext = KEYLBL(obj.text);
      s.fillStyle = 'rgba(0,0,0,0.6)'; s.fillText(otext, bx + br * 2 + 5 * k + k, oyy + br + k);
      s.fillStyle = fresh ? '#ffffff' : '#f3e9c8';
      s.fillText(otext, bx + br * 2 + 5 * k, oyy + br);
      if (obj.why && this.objT < 7) {
        s.globalAlpha = Math.min(1, (7 - this.objT) / 1.5) * 0.85;
        s.textBaseline = 'top'; s.font = font(6, 'italic'); s.fillStyle = '#a8a08a';
        s.fillText(KEYLBL(obj.why), bx + br * 2 + 5 * k, oyy + br * 2 + 3 * k);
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
        if (m.label && G.level === 1 && parseKeys(m.label)) Tut1.drawKeys(s, x, ay - d * 21 * k, parseKeys(m.label), k, font, { pulse: true });   // v0.9: keys as caps
        else if (m.label) s.fillText(KEYLBL(m.label), x, ay - d * 19 * k);
      } else if (m.kind === 'danger') {
        s.beginPath(); s.ellipse(x, y, 7 * k, 4 * k, 0, 0, Math.PI * 2); s.stroke();
        s.beginPath(); s.arc(x, y, 2 * k, 0, Math.PI * 2); s.fill();
        if (m.label) s.fillText(KEYLBL(m.label), x, y - 10 * k);
      } else { // prey / use: closing brackets
        const r = (m.kind === 'prey' ? 16 : 12) * k + (1 - pulse) * 4 * k, c = 5 * k;
        for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
          s.beginPath(); s.moveTo(x + sx * r, y + sy * (r - c)); s.lineTo(x + sx * r, y + sy * r); s.lineTo(x + sx * (r - c), y + sy * r); s.stroke();
        }
        if (m.label) s.fillText(KEYLBL(m.label), x, y - r - 7 * k);
      }
    }
    s.restore();

    // --- instinct text, scratched and shaking, next to the creature ---
    const ins = this.instinct;
    if (ins && G.level !== 1) {   // v0.9 (Omer): no green text in Level 1; its keys show as caps (tutorial.js)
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
      const itext = KEYLBL(ins.text);
      for (let i = 0; i < itext.length; i++) {
        const ch = itext[i];
        const h = Math.sin(i * 12.9898 + jit * 78.233) * 43758.5453;
        const j = (h - Math.floor(h) - 0.5) * 1.6 * k;
        s.fillText(ch, cx + j, py + j * 0.7);
        cx += s.measureText(ch).width;
      }
      if (ins.hint) {
        s.shadowBlur = 4 * k;
        s.font = font(7);
        s.fillStyle = 'rgba(210,255,150,0.9)';
        s.fillText('[' + KEYLBL(ins.hint) + ']', px, py + 18 * k);
      }
      s.restore();
    }

    // --- boss bar, top center ---
    const b = game.boss;
    if (b && !b.dead && b.state !== 'enter') {
      const bw = 200 * k, bx = ox + (VW / 2) * k - bw / 2, by = oy + 14 * k;
      s.save();
      s.fillStyle = 'rgba(0,0,0,0.6)'; s.fillRect(bx - 2 * k, by - 2 * k, bw + 4 * k, 9 * k);
      const armor = Math.max(0, b.armor) / TUNE.boss.armor, flesh = Math.max(0, b.hp - 3) / (TUNE.boss.hp - 3);
      s.fillStyle = '#8a9098'; s.fillRect(bx, by, bw * armor, 2 * k);
      s.fillStyle = b.broken ? COL.alien : '#b02020'; s.fillRect(bx, by + 3 * k, bw * (b.broken ? 1 : flesh), 2 * k);
      s.font = font(6); s.textAlign = 'center'; s.textBaseline = 'top'; s.fillStyle = '#d8d0c0';
      s.fillText(b.broken ? 'JUGGERNAUT — BROKEN' : 'JUGGERNAUT', ox + (VW / 2) * k, by + 9 * k);
      s.restore();
    }

    // --- ability bar, bottom left (v0.5b, replaces the KEPT/NEW pop-up nobody could read) ---
    // Every power this body has, with its key. A power that is NEW to this body (gold) or KEPT from the
    // last one (purple) glows with a tag until you use it once. When the body changes, the bar flares.
    if (G.state === 'play' && Input.held('controls')) this.drawControls(s, k, ox, oy, game, font);
    else if (G.state === 'play') {                     // a quiet reminder, top right
      s.save(); s.font = font(6); s.textAlign = 'right'; s.textBaseline = 'top';
      const fresh = this.newPowerT > 0;
      s.fillStyle = fresh ? `rgba(255,210,80,${0.6 + 0.4 * Math.sin(game.time * 8)})` : 'rgba(200,200,180,0.45)';
      s.fillText(fresh ? 'NEW POWER · hold TAB' : 'hold TAB · controls', ox + (VW - 8) * k, oy + 8 * k);
      s.restore();
    }
    if (!Input.held('controls')) this.drawTut(s, k, ox, oy, font);
    // v0.8.2 (Daniel): the mutation names what you just got, big, on the letterbox
    if (G.state === 'mutate' && G.mut && G.mut.t > 1 && G.level !== 1) {
      const lines = G.mut.kind === 'choir' ? ['NEW POWERS', 'K  lash        hold K  scream (stuns everyone close)'] : ['NEW POWERS', 'hold K  charge through anything        BLOODLUST: kills heal you'];
      s.save(); s.globalAlpha = Math.min(1, (G.mut.t - 1) * 2); s.textAlign = 'center'; s.textBaseline = 'middle';
      s.shadowColor = 'rgba(255,200,60,0.9)'; s.shadowBlur = 8 * k;
      s.font = font(11); s.fillStyle = '#ffd250'; s.fillText(lines[0], ox + VW / 2 * k, oy + (VH - 26) * k);
      s.shadowBlur = 0; s.font = font(8); s.fillStyle = '#f2ecd8'; s.fillText(lines[1], ox + VW / 2 * k, oy + (VH - 13) * k);
      s.restore();
    }
    if (this.intro) this.drawIntro(s, k, ox, oy, font);

    // --- radio / system log, bottom right ---
    s.save();
    s.textAlign = 'right'; s.textBaseline = 'bottom';
    s.font = font(6, 'italic');   // v0.6: story is dim italic; instructions are bright and boxed
    let ly = oy + (VH - 10) * k;
    for (let i = this.log.length - 1; i >= 0; i--) {
      const l = this.log[i];
      const chars = Math.floor(l.t * 45);
      const txt = l.text.slice(0, chars);
      const a = l.t > 7.5 ? Math.max(0, 1 - (l.t - 7.5) / 1.5) : 1;
      s.globalAlpha = a;
      s.globalAlpha = a * 0.8;
      s.fillStyle = 'rgba(0,0,0,0.4)';
      const w = s.measureText(txt).width;
      s.fillRect(ox + (VW - 10) * k - w - 3 * k, ly - 9 * k, w + 6 * k, 10 * k);
      s.fillStyle = l.text.startsWith('[') ? 'rgba(170,175,160,0.9)' : 'rgba(190,200,150,0.9)';
      s.fillText(txt, ox + (VW - 10) * k, ly);
      ly -= 11 * k;
    }
    s.restore();
  },
};
