'use strict';
// The worn body, in three forms:
//   host  - Dr. Hale, worn from the inside. Claw combo, heavy, grab, feed, dodge.
//   choir - the Choir Stone swelled her open: two mouthed tendrils (I: lash / hold I: scream).
//   abom  - the Hollow Heart finished the job: huge, slow to turn, I: charge, hold K: floor slam, L swallows whole.
//
// Attack tables. a = [start angle, wind-up angle, strike end angle] of the claw arm (0 = hanging down,
// -PI/2 = pointing forward). hit = time of the active frame. Feel numbers: stop = hitstop, shake = trauma.
const ATK_HOST = {
  l1: { dur: 0.30, hit: 0.09, range: 32, dmg: 1, force: 2.6, lunge: 1.8, stop: 0.06, shake: 0.24, a: [0.2, 1.0, -1.9], snd: 'hitLight', next: 'l2' },
  l2: { dur: 0.30, hit: 0.09, range: 32, dmg: 1, force: 2.6, lunge: 1.8, stop: 0.06, shake: 0.24, a: [-1.9, -2.6, 0.5], snd: 'hitLight', next: 'l3' },
  l3: { dur: 0.48, hit: 0.17, range: 38, dmg: 2, force: 6.5, lunge: 3.4, stop: 0.13, shake: 0.5, a: [0, -3.1, -0.4], snd: 'hitHeavy', decap: 0.45 },
  heavy: { dur: 0.52, hit: 0.07, range: 44, dmg: 3, force: 7, lunge: 4.6, stop: 0.16, shake: 0.65, a: [-3.0, -3.0, -0.3], snd: 'hitHeavy', decap: 0.8 },
};
const ATK_CHOIR = {
  l1: { ...ATK_HOST.l1, dur: 0.26, range: 36, dmg: 2 },
  l2: { ...ATK_HOST.l2, dur: 0.26, range: 36, dmg: 2 },
  l3: { ...ATK_HOST.l3, dur: 0.42, range: 42, dmg: 3 },
  heavy: { ...ATK_HOST.heavy, range: 52, dmg: 4 },
};
const ATK_ABOM = {
  l1: { dur: 0.34, hit: 0.11, range: 50, dmg: 3, force: 4.5, lunge: 2.2, stop: 0.08, shake: 0.35, a: [0.3, 1.2, -2.0], snd: 'hitHeavy', next: 'l2', decap: 0.25 },
  l2: { dur: 0.34, hit: 0.11, range: 50, dmg: 3, force: 4.5, lunge: 2.2, stop: 0.08, shake: 0.35, a: [-2.0, -2.7, 0.6], snd: 'hitHeavy', next: 'l3', decap: 0.25 },
  l3: { dur: 0.52, hit: 0.2, range: 58, dmg: 4, force: 9, lunge: 3.6, stop: 0.16, shake: 0.7, a: [0, -3.1, -0.3], snd: 'hitHeavy', decap: 0.7 },
  heavy: { dur: 0.6, hit: 0.16, range: 0, dmg: 0, force: 0, lunge: 0, stop: 0.2, shake: 0.9, a: [-3.0, -3.0, 0.4], snd: 'slam', slam: true },
};
const FORMS = {
  host: { w: 12, h: 40, maxHp: TUNE.formHp.host, spd: 1.6, atk: ATK_HOST },
  choir: { w: 14, h: 42, maxHp: TUNE.formHp.choir, spd: 1.75, atk: ATK_CHOIR },
  abom: { w: 20, h: 62, maxHp: TUNE.formHp.abom, spd: 1.55, atk: ATK_ABOM },
};
const ATK = ATK_HOST; // kept for anything that still refers to it
const CHARGE_MAX = 0.7;
const WHIP_RANGE = 135;

class Host {
  constructor(x, footY, hp, form = 'host') { this.kind = 'agent'; this.setForm(form); this.reset(x, footY, hp); }

  setForm(form) {
    const f = FORMS[form];
    this.form = form; this.w = f.w; this.h = f.h; this.maxHp = f.maxHp + (typeof G !== 'undefined' && G.level === 1 && G.flags && G.flags.bonusHp || 0); this.spd = f.spd; this.atkTable = f.atk;
  }

  reset(x, footY, hp) {
    Object.assign(this, {
      x: x - this.w / 2, y: footY - this.h, vx: 0, vy: 0, face: 1, hp: hp ?? 6, inv: 0, t: 0, walk: 0,
      moving: false, state: 'move', atk: null, queued: false, charge: 0, dodgeT: 0, dodgeCd: 0, dodgeDir: 1,
      hurtT: 0, visible: true, armAng: 0, smear: null, ribs: 0.15, kneel: 0, ghosts: [], stepT: 0,
      armed: false, weapon: 'none', iHold: 0, whip: null, screamCd: 0, screamT: 0, dashT: 0, dashCd: 0, dashHit: null, lashCd: 0, qHold: 0, lockedQ: 0,
      maw: 0, drawOverride: null, grip: null, burnT: 0,
    });
    this.hp = Math.min(this.hp, this.maxHp);
  }

  get cx() { return this.x + this.w / 2; }
  get cy() { return this.y + this.h / 2; }
  get footY() { return this.y + this.h; }
  get busy() { return this.state === 'locked' || this.state === 'feed'; }

  hurt(fromX, dmg = 1, kind = 'bullet') {
    if (this.inv > 0 || this.dodgeT > 0 || this.state === 'locked') return false;
    if (this.form === 'abom' && kind === 'bullet' && Math.random() < 0.4) { // bullets mostly bounce off the mass
      FX.burst(this.cx, this.cy - 10, { n: 6, col: COL.blood.concat(COL.goo), spd: 2, spread: 1 });
      Sfx.play('squelch'); this.hurtT = 0.1; return true;
    }
    this.hp -= dmg * TUNE.tut.dmgTaken; this.inv = kind === 'fire' ? 0.2 : 0.45; this.hurtT = 0.25;
    FX.shake(kind === 'blunt' || kind === 'saw' ? 0.45 : 0.3); FX.stop(0.07); FX.red = kind === 'fire' ? 0.5 : 0.3;
    const dir = Math.sign(this.cx - fromX) || 1;
    if (kind === 'fire') { this.burnT = 0.6; FX.fire(this.cx, this.cy, { n: 10, spd: 1.5, spread: 1.2 }); Sfx.play('screech'); }
    else FX.burst(this.cx, this.cy - 6, { n: 12, col: COL.blood.concat(COL.goo), spd: 3, ang: dir > 0 ? -0.3 : Math.PI + 0.3, spread: 0.9 });
    Sfx.play(kind === 'blunt' ? 'blunt' : 'hurt'); Sfx.play('grunt');
    // Bullets only hurt. A baton to the face interrupts a swing that hasn't landed yet.
    // Feeding and charging are always broken off. A released heavy has armor; the abomination shrugs most of it off.
    const big = kind === 'saw' || kind === 'shotgun';
    const interrupt = this.state === 'feed' || (this.state === 'charge' && this.form !== 'abom') || this.state === 'ihold' ||
      ((kind === 'blunt' || big) && this.state === 'attack' && this.atk.name !== 'heavy' && !this.atk.fired && this.form !== 'abom');
    if (interrupt || (big && this.form === 'abom' && this.state !== 'dash')) { this.state = 'move'; this.atk = null; this.smear = null; this.charge = 0; this.vx = dir * (big ? 4 : 2.4); }
    return true;
  }

  startAttack(name, power = 1) {
    const def = this.atkTable[name];
    this.atk = { name, def, t: 0, fired: false, power, hitList: new Set() };
    this.state = 'attack'; this.queued = false;
    const ix = (Input.held('right') ? 1 : 0) - (Input.held('left') ? 1 : 0);
    if (ix) this.face = ix;   // swing the way you're pushing, not the way you happened to face
    Sfx.play(name === 'heavy' || name === 'l3' ? 'whooshHeavy' : 'whoosh');
    if (name === 'l3' || name === 'heavy') Sfx.play(this.form === 'abom' ? 'roar' : 'grunt');
  }

  update(dt) {
    this.t += dt;
    this.inv = Math.max(0, this.inv - dt);
    this.hurtT = Math.max(0, this.hurtT - dt);
    this.burnT = Math.max(0, this.burnT - dt);
    this.dodgeCd = Math.max(0, this.dodgeCd - dt);
    this.screamCd = Math.max(0, this.screamCd - dt);
    this.dashCd = Math.max(0, this.dashCd - dt);
    this.lashCd = Math.max(0, this.lashCd - dt);
    this.lockedQ = Math.max(0, this.lockedQ - dt);
    for (const g of this.ghosts) g.a -= dt * 4;
    this.ghosts = this.ghosts.filter(g => g.a > 0);
    if (this.smear) { this.smear.a -= dt * 7; if (this.smear.a <= 0) this.smear = null; }
    this.ribs = lerp(this.ribs, this.state === 'charge' ? 0.4 + 0.6 * Math.min(1, this.charge / CHARGE_MAX) : 0.15 + 0.05 * Math.sin(this.t * 2.5), 0.15);
    this.kneel = approach(this.kneel, this.state === 'feed' ? 1 : 0, 0.15);
    this.maw = approach(this.maw, this.state === 'feed' || this.state === 'scream' || (this.state === 'attack' && this.atk.t < this.atk.def.hit + 0.1) || this.state === 'dash' ? 1 : 0.15, 0.12);
    if (this.burnT > 0 && Math.random() < 0.5) FX.fire(this.cx + rand(-6, 6), this.cy, { n: 1, spd: 1 });

    // gravity and floor
    if (this.state === 'cling') { this.updateCling(dt); return; }
    this.vy = Math.min(this.vy + 0.3, 7);
    if (this.moveY(this.vy)) this.vy = 0;
    if (this.state === 'locked' || this.state === 'feed') { this.vx *= 0.7; this.moveX(this.vx); this.moving = false; return; }

    const ix = (Input.held('right') ? 1 : 0) - (Input.held('left') ? 1 : 0);
    this.jHeld = Input.held('light') ? (this.jHeld || 0) + dt : 0;
    const canAct = this.state === 'move' || (this.state === 'attack' && this.atk.fired);
    // dodge cancels almost anything: a wind-up, a charge, a recovery
    const canDodge = canAct || this.state === 'charge' || this.state === 'press' || this.state === 'ihold' || (this.state === 'attack' && this.atk.t < this.atk.def.hit - 0.03);
    const tapDir = canDodge && this.dodgeCd <= 0 ? Input.takeDodgeTap() : 0;   // double-tap ← or → : dodge that way
    if (this.dodgeCd <= 0 && canDodge && (tapDir || Input.take('dodge'))) {
      this.state = 'dodge'; this.dodgeT = this.form === 'abom' ? 0.2 : 0.24; this.dodgeCd = 0.45; this.dodgeDir = tapDir || ix || this.face;
      this.atk = null; this.smear = null; this.charge = 0; this.chargeFull = false; this.screamReady = false;
      Sfx.play('whoosh');
    }
    // Q is a mutant power. The doctor's body is too weak for it: say so instead of doing nothing
    // (playtest: "hold H did something odd on the doctor"). It unlocks with the Choir Stone.
    if (this.form === 'host') { if (Input.take('ability')) { this.lockedQ = 1.6; G.flags.triedQ = true; } }
    else if (canAct && Input.take('ability')) {
      // choir: tap = lash, hold = scream.  abomination: tap = lash (kept from the Choir), hold = charge.
      this.state = 'ihold'; this.iHold = 0; this.atk = null; this.smear = null;
    }
    // Cling (kept from the spore): Space at a wall grabs on.
    if (canAct && this.state === 'move' && Input.hit('jump')) {
      const dir = ix || this.face;
      if (this.touching(dir > 0 ? 'right' : 'left')) { Input.consume('jump'); this.startCling(dir); }
    }

    switch (this.state) {
      case 'move': {
        this.vx = approach(this.vx, ix * this.spd, 0.25);
        if (ix) this.face = ix;
        this.armAng = lerp(this.armAng, Math.sin(this.walk * 0.5) * 0.25 * (this.moving ? 1 : 0) + 0.1, 0.2);
        if (Input.take('light')) this.startPress();
        break;
      }
      // J went down: a tap is a normal attack, a hold turns into the charged heavy
      case 'press': {
        this.pressT += dt;
        this.vx = approach(this.vx, ix * this.spd * 0.6, 0.25);
        if (ix) this.face = ix;
        if (!Input.held('light')) this.startAttack('l1');
        else if (this.pressT >= TUNE.holdForHeavy) { this.state = 'charge'; this.charge = this.pressT; Sfx.play('charge'); }
        break;
      }
      case 'charge': {
        this.vx = approach(this.vx, 0, 0.3);
        if (ix) this.face = ix;
        this.charge += dt;
        this.armAng = lerp(this.armAng, -3.0, 0.3);
        if (this.charge >= CHARGE_MAX && !this.chargeFull) { this.chargeFull = true; FX.flash(this.cx, this.cy, 50, 0.6, COL.alienRGB, 0.15); Sfx.play('crack'); }
        if (!Input.held('heavy')) {
          const power = clamp(this.charge / CHARGE_MAX, 0.3, 1);
          this.chargeFull = false;
          this.startAttack('heavy', power);
        }
        break;
      }
      case 'attack': {
        const a = this.atk, d = a.def;
        a.t += dt;
        if (d.next && a.t > d.hit * 0.25 && Input.take('light')) this.queued = true;
        if (a.fired && !d.next && a.t > d.hit + 0.12 && Input.take('light')) { this.startPress(); break; }
        if (a.fired && a.t > d.hit + 0.1 && this.jHeld >= TUNE.holdForHeavy) { this.state = 'charge'; this.charge = 0; this.atk = null; Sfx.play('charge'); break; }
        // arm animation: wind-up, strike, recover
        if (a.t < d.hit) this.armAng = lerp(d.a[0], d.a[1], easeOut(a.t / d.hit));
        else if (a.t < d.hit + 0.05) this.armAng = lerp(d.a[1], d.a[2], (a.t - d.hit) / 0.05);
        else this.armAng = lerp(d.a[2], 0.1, easeOut(Math.min(1, (a.t - d.hit - 0.05) / (d.dur - d.hit - 0.05))));
        // lunge into the strike
        if (a.t > d.hit - 0.04 && a.t < d.hit + 0.04) this.vx = this.face * d.lunge * (a.name === 'heavy' ? 0.6 + a.power * 0.6 : 1);
        else this.vx *= 0.7;
        if (!a.fired && a.t >= d.hit) {
          a.fired = true;
          if (!d.slam) this.smear = { a0: d.a[1], a1: d.a[2], a: 1 };
        }
        if (this.queued && a.t >= d.hit + 0.1) { this.startAttack(d.next); break; }
        if (a.t >= d.dur) { this.state = 'move'; this.atk = null; }
        break;
      }
      case 'dodge': {
        this.dodgeT -= dt;
        this.vx = this.dodgeDir * (2 + this.dodgeT * 18);
        this.face = this.dodgeDir;
        if (Math.random() < 0.6) this.ghosts.push({ x: this.cx, y: this.footY, a: 0.6, face: this.face, armAng: this.armAng });
        if (this.dodgeT <= 0) { this.state = 'move'; this.vx *= 0.3; }
        break;
      }
      // --- Q: tap = lash.  hold = scream (choir) / charge (abomination) ---
      case 'ihold': {
        this.iHold += dt;
        this.vx = approach(this.vx, ix * this.spd * 0.4, 0.3);
        if (ix) this.face = ix;
        if (this.form === 'abom') {
          if (this.iHold >= 0.22) { if (this.dashCd <= 0) this.startDash(); else this.state = 'move'; }
          else if (!Input.held('ability')) { if (this.lashCd <= 0) { this.lashCd = TUNE.lashCooldown; G.flags.abomLash = true; this.startWhip(); } else this.state = 'move'; }
          break;
        }
        if (this.iHold > 0.4 && !this.screamReady && this.screamCd <= 0) { this.screamReady = true; Sfx.play('whisper'); }
        if (!Input.held('ability')) {
          const ready = this.screamReady; this.screamReady = false;
          if (this.iHold < 0.25) this.startWhip();
          else if (ready) { this.state = 'scream'; this.screamT = 0; this.screamCd = 5; G.scream(); }
          else this.state = 'move';
        }
        break;
      }
      case 'whip': {
        const w = this.whip;
        w.t += dt;
        this.vx *= 0.7;
        if (!w.hit && w.t >= 0.11) { w.hit = true; G.whipHit(w); }
        if (w.t >= 0.36) { this.state = 'move'; this.whip = null; }
        break;
      }
      case 'scream': {
        this.screamT += dt; this.vx *= 0.7;
        if (this.screamT >= 0.55) this.state = 'move';
        break;
      }
      // --- abomination: I = charge ---
      case 'dash': {
        this.dashT -= dt;
        this.vx = this.face * 7.2;
        if (Math.random() < 0.7) this.ghosts.push({ x: this.cx, y: this.footY, a: 0.5, face: this.face, armAng: -1.6 });
        G.dashCheck();
        if (this.dashT <= 0) { this.state = 'move'; this.vx *= 0.25; }
        break;
      }
    }

    const hitWall = this.moveX(this.vx);
    if (hitWall && this.state === 'dash') {
      this.state = 'move'; this.vx = -this.face * 2;
      FX.shake(0.6); FX.stop(0.08); Sfx.play('slam');
      FX.burst(this.cx + this.face * 14, this.cy, { n: 14, col: ['#3a3d38', '#6a6e66', '#8a8e86'], spd: 3, stain: false, ang: this.face > 0 ? Math.PI : 0, spread: 1.2 });
    }
    this.moving = this.state === 'move' && Math.abs(this.vx) > 0.3;
    if (this.moving) {
      this.walk += Math.abs(this.vx) * (this.form === 'abom' ? 0.11 : 0.16);
      this.stepT -= dt;
      if (this.stepT <= 0) {
        this.stepT = this.form === 'abom' ? 0.42 : 0.36;
        Sfx.play(this.form === 'abom' ? 'stomp' : 'step');
        if (this.form === 'abom') FX.shake(0.06);
        if (Math.random() < 0.3) FX.burst(this.cx, this.footY - 2, { n: 1, col: COL.blood, spd: 0.5 });
      }
    }
  }

  startWhip() {
    const target = G.whipTarget(this);
    let tx, ty;
    if (target) { tx = target.x; ty = target.chestY ?? target.y - 30; this.face = Math.sign(tx - this.cx) || this.face; }
    else { tx = this.cx + this.face * WHIP_RANGE; ty = this.y + 12; }
    this.whip = { t: 0, target, tx, ty, hit: false };
    this.state = 'whip';
    Sfx.play('whip');
  }

  // Cling, kept from the spore: hang on a wall, W/S to climb, Space or A/D away to let go.
  startCling(dir) {
    this.state = 'cling'; this.clingDir = dir; this.face = dir; this.vx = 0; this.vy = 0;
    this.atk = null; this.smear = null; this.charge = 0;
    G.flags.clung = true; Sfx.play('wet');
  }
  updateCling(dt) {
    const dir = this.clingDir, side = dir > 0 ? 'right' : 'left';
    const ix = (Input.held('right') ? 1 : 0) - (Input.held('left') ? 1 : 0);
    const iy = (Input.held('down') ? 1 : 0) - (Input.held('up') ? 1 : 0);
    this.moving = iy !== 0; if (iy) this.walk += dt * 6;
    this.armAng = lerp(this.armAng, -2.4 + Math.sin(this.walk) * 0.3, 0.3);
    const leave = Input.take('jump') || ix === -dir || Input.take('dodge');
    if (leave) {                                   // kick off the wall
      this.state = 'move'; this.vy = -3.2; this.vx = -dir * 2.2; this.face = -dir; return;
    }
    const sp = TUNE.clingClimb * (this.form === 'abom' ? 0.8 : 1);
    if (iy && this.moveY(iy * sp)) { if (iy > 0) { this.state = 'move'; return; } }
    if (!this.touching(side)) {
      if (iy < 0) { this.vy = -2.6; this.moveX(dir * 3); }   // reached the top: haul up over the edge
      this.state = 'move'; return;
    }
    if (Input.take('light')) { this.state = 'move'; this.startPress(); }
  }

  startPress() { this.state = 'press'; this.pressT = 0; }

  startDash() {
    this.state = 'dash'; this.dashT = 0.42; this.dashCd = 1.3; this.dashHit = new Set();
    G.dashCalm = G.time + 1.0;   // bodies it throws into walls don't freeze the frame again
    this.atk = null; this.smear = null;
    Sfx.play('roar'); FX.shake(0.25);
  }

  // Does the current strike's active frame overlap this enemy?
  strikeHits(e) {
    const a = this.atk; if (!a || !a.fired || a.def.slam || a.hitList.has(e) || a.t > a.def.hit + 0.06) return false;
    const reach = a.def.range * (a.name === 'heavy' ? 0.8 + a.power * 0.3 : 1) + (e.w ? e.w / 2 : 0);
    const front = (e.x - this.cx) * this.face;
    return front > (this.form === 'abom' ? -14 : -8) && front < reach + 6 && Math.abs(e.y - this.footY) < 24;
  }

  // where the tendrils grow from (world space)
  backAnchor(side = 0) { return { x: this.cx - this.face * (5 + side * 2), y: this.y + 12 + side * 3 }; }

  draw(ctx, cx, cy, emissive) {
    if (!this.visible) return;
    if (this.drawOverride) { this.drawOverride(ctx, cx, cy, emissive); return; }
    if (emissive) { this.drawEmissive(ctx, cx, cy); return; }
    // v0.7 perf: afterimages are one cached white silhouette each (drawImage), not a full body redraw.
    // The charge left ~8 of them on screen, and redrawing the Abomination 8 times a frame is what made it lag.
    for (const g of this.ghosts) {
      const sp = ghostSprite(this, g.face, g.armAng);
      ctx.globalAlpha = g.a * 0.35;
      ctx.drawImage(sp.c, Math.round(g.x - cx - sp.ox), Math.round(g.y - cy - sp.oy));
    }
    ctx.globalAlpha = this.inv > 0 && Math.floor(this.inv * 24) % 2 ? 0.55 : 1;
    const charging = this.state === 'charge';
    const jx = charging ? rand(-1, 1) * Math.min(1, this.charge / CHARGE_MAX) : this.state === 'ihold' && this.iHold > 0.4 ? rand(-1, 1) : 0;
    if (this.form === 'abom') {
      if (this.whip) {                             // the Choir's tendril, kept: it lashes from the shoulder
        const w = this.whip, a = { x: this.cx - this.face * 4, y: this.y + 10 };
        const k = w.t < 0.11 ? easeOut(w.t / 0.11) : Math.max(0, 1 - (w.t - 0.11) / 0.25);
        const tgt = w.target && w.hit ? { x: w.target.x, y: w.target.chestY ?? w.target.y - 30 } : { x: w.tx, y: w.ty };
        drawTendril(ctx, a.x - cx, a.y - cy, lerp(a.x, tgt.x, k) - cx, lerp(a.y, tgt.y, k) - cy, this.t, 1);
      }
      drawAbom(ctx, this, this.cx - cx, this.footY - cy, { armAng: this.armAng, smear: this.smear, kneel: this.kneel, jx, flash: this.hurtT > 0.17, maw: this.maw, slam: charging ? Math.min(1, this.charge / CHARGE_MAX) : 0 });
    } else {
      if (this.form === 'choir') this.drawTendrils(ctx, cx, cy);
      drawHuman(ctx, this, this.cx - cx, this.footY - cy, {
        host: 1, gore: 1, ribs: this.ribs, armAng: this.armAng, smear: this.smear, kneel: this.kneel,
        headTilt: 0.9 + Math.sin(this.t * 2) * 0.05 + this.kneel * 0.5, jx,
        flash: this.hurtT > 0.17, bloat: this.form === 'choir',
        extra: this.form === 'choir' ? (c, P, ty) => drawChoirMouths(c, P, ty, this) : null,
      });
    }
    ctx.globalAlpha = 1;
  }

  drawEmissive(ctx, cx, cy) {
    if (this.form === 'choir') {
      // the stone glows through the chest; the mouths' throats glow
      const x = this.cx - cx + this.face * 2, y = this.y - cy + 18;
      ctx.fillStyle = `rgba(190,90,255,${0.5 + 0.3 * Math.sin(this.t * 3)})`; ctx.fillRect(Math.round(x - 1), Math.round(y), 3, 3);
    } else if (this.form === 'abom') {
      drawAbom(ctx, this, this.cx - cx, this.footY - cy, { armAng: this.armAng, kneel: this.kneel, maw: this.maw, veinsOnly: true });
    }
  }

  // Two long tendrils with a mouth at the tip. Idle they sway above and behind; the lash snaps one out.
  drawTendrils(ctx, cx, cy) {
    const t = this.t;
    for (let s = 0; s < 2; s++) {
      const a = this.backAnchor(s);
      let tx, ty, mouth = 0.3 + 0.3 * Math.sin(t * 5 + s * 2);
      const w = this.whip;
      if (w && s === 0) {
        const k = w.t < 0.11 ? easeOut(w.t / 0.11) : Math.max(0, 1 - (w.t - 0.11) / 0.25);
        const tgt = w.target && w.hit ? { x: w.target.x, y: w.target.chestY ?? w.target.y - 30 } : { x: w.tx, y: w.ty };
        tx = lerp(a.x, tgt.x, k); ty = lerp(a.y, tgt.y, k); mouth = 1;
      } else if (this.grip && this.grip[s]) {
        tx = this.grip[s].x; ty = this.grip[s].y; mouth = 1;
      } else if (this.state === 'scream') {
        tx = a.x - this.face * 18 + (s ? 10 : -10); ty = a.y - 30 + Math.sin(t * 40 + s) * 3; mouth = 1;
      } else {
        tx = a.x - this.face * (16 + s * 6) + Math.sin(t * 1.7 + s * 2) * 6;
        ty = a.y - 22 - s * 6 + Math.sin(t * 2.3 + s) * 5;
      }
      drawTendril(ctx, a.x - cx, a.y - cy, tx - cx, ty - cy, t + s * 3, mouth);
    }
  }
}
// Reuse the spore's tile collision.
Host.prototype.overlaps = Player.prototype.overlaps;
Host.prototype.moveX = Player.prototype.moveX;
Host.prototype.moveY = Player.prototype.moveY;
Host.prototype.solid = Player.prototype.solid;
Host.prototype.touching = Player.prototype.touching;

// A fleshy rope from (x0,y0) to (x1,y1) that ripples, ending in a toothed mouth.
function drawTendril(c, x0, y0, x1, y1, t, mouth = 0.4) {
  const dx = x1 - x0, dy = y1 - y0, L = Math.hypot(dx, dy) || 1;
  const nx = -dy / L, ny = dx / L, N = Math.max(6, Math.round(L / 5));
  const pts = [];
  for (let i = 0; i <= N; i++) {
    const k = i / N, wob = Math.sin(k * 7 - t * 9) * Math.min(5, L * 0.06) * Math.sin(k * Math.PI);
    pts.push([x0 + dx * k + nx * wob, y0 + dy * k + ny * wob]);
  }
  for (let pass = 0; pass < 2; pass++) {
    c.strokeStyle = pass ? '#75637f' : '#2f2538'; c.lineWidth = pass ? 1 : 3.2;
    c.beginPath(); c.moveTo(pts[0][0], pts[0][1]);
    for (const [x, y] of pts) c.lineTo(x, y);
    c.stroke();
  }
  // a few suckers / veins
  c.fillStyle = '#5e0a0c';
  for (let i = 2; i < N; i += 3) c.fillRect(Math.round(pts[i][0]), Math.round(pts[i][1]), 1, 1);
  // the mouth at the tip: two jaws with teeth
  const ang = Math.atan2(dy, dx), m = 2 + mouth * 3;
  c.save(); c.translate(x1, y1); c.rotate(ang);
  c.fillStyle = '#2f2538'; c.fillRect(-2, -m - 1, 6, 2); c.fillRect(-2, m - 1, 6, 2);
  c.fillStyle = '#3a0306'; c.fillRect(-1, -m + 1, 4, m * 2 - 2);
  c.fillStyle = '#ece4cc'; for (let k = 0; k < 3; k++) { c.fillRect(k * 2 - 1, -m + 1, 1, 1); c.fillRect(k * 2, m - 2, 1, 1); }
  c.restore();
}

// Choir: extra mouths open along the body, whispering. Body space (inside drawHuman's transform).
function drawChoirMouths(c, P, ty, p) {
  const spots = [[-3, ty + 3], [3, ty + 9], [-2, ty + 13], [2, ty + 18], [-1, ty + 23]];
  spots.forEach(([x, y], i) => {
    const o = Math.max(0, Math.sin(p.t * 3 + i * 1.7)) * (p.state === 'scream' || p.state === 'ihold' ? 2 : 1);
    const h = 1 + Math.round(o * 2);
    P(x, y, 2, h, '#2a0204');
    if (h > 1) { P(x, y, 1, 1, '#ece4cc'); P(x + 1, y + h - 1, 1, 1, '#ece4cc'); }
  });
}

// The Abomination. Feet at (x,y). Designed facing right at 1:1 scale, ~72px tall.
// o: armAng, smear, maw (0..1 chest mouth), kneel, jx, flash, slam (0..1 crouch), veinsOnly (emissive pass), face, halfway (0..1 grow)
function drawAbom(c, p, x, y, o = {}) {
  const face = o.face || p.face, flash = o.flash;
  const P = (px, py, w, h, col) => { c.fillStyle = flash ? '#ffffff' : col; c.fillRect(Math.round(px), Math.round(py), w, h); };
  const t = p.t || 0, sw = p.moving ? Math.sin(p.walk) : 0;
  const crouch = (o.slam || 0) * 6 + (o.kneel || 0) * 10;
  const g = o.grow ?? 1;
  c.save();
  c.translate(Math.round(x + (o.jx || 0)), Math.round(y));
  c.scale(face * (0.55 + 0.45 * g), 0.55 + 0.45 * g);
  const breathe = Math.sin(t * 2.2) * 1;
  const hipY = -30 + crouch, shY = -64 + crouch + breathe;

  if (o.veinsOnly) {
    c.strokeStyle = `rgba(${COL.alienRGB},${0.55 + 0.25 * Math.sin(t * 4)})`; c.lineWidth = 1;
    c.beginPath(); c.moveTo(-4, hipY - 2); c.quadraticCurveTo(4, hipY - 16, 2, shY + 10); c.moveTo(6, hipY - 6); c.quadraticCurveTo(12, hipY - 20, 10, shY + 6); c.stroke();
    if (o.maw > 0.3) { c.fillStyle = `rgba(${COL.alienRGB},${0.4 * o.maw})`; c.fillRect(11, shY + 12, 3, 22); }
    c.restore(); return;
  }
  const skin = '#4e3f58', hi = '#75637f', lo = '#2f2538', bone = '#e6dcc4';
  // back leg, reverse-jointed
  const leg = (ph, col) => {
    const s = Math.sin(ph) * 5;
    c.strokeStyle = flash ? '#fff' : col; c.lineWidth = 5;
    c.beginPath(); c.moveTo(-2, hipY); c.lineTo(-10 + s, -16 + crouch * 0.5); c.lineTo(2 + s, -4); c.stroke();
    c.lineWidth = 3; c.beginPath(); c.moveTo(2 + s, -4); c.lineTo(9 + s, 0); c.stroke();
    P(8 + s, -2, 5, 2, bone);
  };
  leg(p.walk + Math.PI, lo);
  // back arm
  c.save(); c.translate(2, shY + 6); c.rotate(0.15 + sw * 0.25);
  P(-2, 0, 4, 22, lo); P(-2, 22, 3, 16, lo); P(-3, 37, 2, 6, bone); P(0, 37, 2, 7, bone);
  c.restore();
  // torso: hunched mass from hip up to the shoulders
  c.fillStyle = flash ? '#fff' : skin;
  c.beginPath(); c.moveTo(-10, hipY); c.quadraticCurveTo(-16, hipY - 26, -4, shY); c.lineTo(10, shY - 2); c.quadraticCurveTo(20, hipY - 20, 10, hipY + 2); c.closePath(); c.fill();
  c.fillStyle = flash ? '#fff' : hi;
  c.beginPath(); c.moveTo(-8, hipY - 6); c.quadraticCurveTo(-12, hipY - 26, -3, shY + 2); c.lineTo(0, shY + 4); c.quadraticCurveTo(-8, hipY - 20, -5, hipY - 4); c.closePath(); c.fill();
  // exposed spine along the back
  for (let k = 0; k < 8; k++) {
    const q = k / 7, sx = lerp(-11, -4, q) - Math.sin(q * Math.PI) * 4, sy = lerp(hipY - 4, shY + 1, q);
    P(sx - 1, sy, 3, 2, bone); P(sx - 2, sy + 1, 1, 1, '#9a9080');
  }
  // chest maw: a vertical mouth down the whole chest
  const m = (o.maw ?? 0.15) * 4 + 1;
  P(10 - m / 2, shY + 10, m, 26, '#2a0204');
  if (m > 2) { P(10 - m / 2 + 1, shY + 12, m - 2, 22, '#5a0608'); }
  for (let k = 0; k < 7; k++) { P(10 - m / 2 - 1, shY + 11 + k * 3.5, 2, 1, bone); P(10 + m / 2 - 1, shY + 13 + k * 3.5, 2, 1, bone); }
  // tatters of the coat and of Hale
  P(-9, hipY - 2, 7, 6, '#8d9088'); P(-7, hipY + 4, 3, 5, '#8d9088'); P(4, hipY - 1, 5, 4, '#7a7d74');
  // Hale's face, hanging loose off the shoulder like a wet mask
  c.save(); c.translate(-6, shY + 2); c.rotate(0.5 + Math.sin(t * 1.6) * 0.15);
  P(-3, 0, 6, 8, '#b48a70'); P(-3, -1, 6, 2, '#2a1d14'); P(-1, 3, 1, 1, '#1a1a1a'); P(1, 3, 1, 1, '#1a1a1a'); P(-1, 6, 3, 1, '#5a0e0e');
  c.restore();
  // head: small, eyeless, too many teeth
  c.save(); c.translate(10, shY - 2); c.rotate(0.35 + Math.sin(t * 2) * 0.05);
  P(-3, -7, 9, 8, skin); P(-3, -7, 9, 1, hi); P(3, -4, 3, 6, '#2a0204'); P(3, -4, 1, 1, bone); P(5, -2, 1, 1, bone); P(3, 0, 1, 1, bone);
  c.restore();
  // front leg
  leg(p.walk, skin);
  // front arm: the striking arm, long, hooked claws
  if (o.smear && o.smear.a > 0) drawSmear(c, 8, shY + 6, 44, o.smear);
  c.save(); c.translate(8, shY + 6); c.rotate(o.armAng ?? 0.1);
  P(-3, 0, 5, 22, skin); P(-3, 0, 1, 22, hi); P(-2, 22, 4, 16, skin);
  c.strokeStyle = flash ? '#fff' : bone; c.lineWidth = 1.2; c.beginPath();
  for (let k = -1; k <= 1; k++) { c.moveTo(0, 38); c.quadraticCurveTo(k * 5, 44, k * 3 + 2, 50); }
  c.stroke();
  c.restore();
  c.restore();
}

// Afterimage silhouettes, rendered once per form / facing / arm angle and reused.
const GHOSTS = new Map();
function ghostSprite(p, face, armAng) {
  const key = p.form + '|' + face + '|' + Math.round(armAng * 8);
  let sp = GHOSTS.get(key);
  if (sp) return sp;
  const W = 220, H = 180, ox = 110, oy = 150;
  const c = makeCanvas(W, H), g = c.getContext('2d');
  if (p.form === 'abom') drawAbom(g, p, ox, oy, { armAng, flash: true, face });
  else drawHuman(g, { kind: 'agent', face, t: p.t, walk: 0, moving: false, armed: false }, ox, oy, { host: 1, armAng, flash: true });
  sp = { c, ox, oy };
  GHOSTS.set(key, sp);
  return sp;
}
