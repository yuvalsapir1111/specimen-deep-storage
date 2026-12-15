'use strict';
// The Juggernaut: the only soldier in the facility who was ready. Armored exosuit, rotary saw, auto-shotgun.
// Phase 1: break three armor plates (hits from behind do double). Phase 2: the man inside is exposed and
// panicking - faster, sloppier. At the end it breaks and has to be taken (L).
class Juggernaut {
  constructor(x) { this.home = x; this.w = 30; this.reset(); }

  reset(entering = false) {
    Object.assign(this, {
      x: this.home, y: 288, face: -1, alive: true, state: entering ? 'enter' : 'idle', t: 0, walk: 0, moving: false,
      armor: TUNE.boss.armor, plates: 3, hp: TUNE.boss.hp, rushHit: false, halfCalled: false, phase: 1, poise: 0, behindT: 0, act: null, actT: 0, cool: 1.2, turnT: 0, stagger: 0, flashT: 0,
      broken: false, speech: null, kind: 'juggernaut', zone: 21, fear: 0, sawSpin: 0, held: false, dead: false, hurtSince: 0,
    });
  }
  get chestY() { return this.y - 40; }
  get eyeY() { return this.y - 62; }
  say(text, dur = 2) { this.speech = { text, t: 0, dur }; }

  update(dt, p) {
    this.t += dt;
    this.flashT = Math.max(0, this.flashT - dt);
    this.sawSpin += dt * (this.act === 'saw' ? 60 : 12);
    if (this.speech) { this.speech.t += dt; if (this.speech.t > this.speech.dur) this.speech = null; }
    if (!this.alive || this.held || this.dead) return;
    if (this.state === 'enter') {
      this.moving = true; this.walk += 0.06; this.x -= 0.7;
      if (Math.floor(this.walk / Math.PI) !== Math.floor((this.walk - 0.06) / Math.PI)) { Sfx.play('stomp'); FX.shake(0.25); }
      if (this.x < this.home) { this.state = 'idle'; this.say('TARGET ACQUIRED.', 1.6); Sfx.play('servo'); }
      return;
    }
    if (this.broken) {
      this.moving = false;
      if (Math.random() < 0.08) FX.burst(this.x, this.y - 50, { n: 3, col: ['#fff6c0', '#ffd060'], spd: 2, stain: false, life: 0.3 });
      return;
    }
    this.poise = Math.max(0, this.poise - dt);
    if (this.stagger > 0) { this.stagger -= dt; this.moving = false; if (this.stagger <= 0) this.poise = 1.6; return; }

    const fast = TUNE.boss.speed[this.phase - 1];
    const dx = p.cx - this.x, d = Math.abs(dx), want = Math.sign(dx) || this.face;
    // turning around is slow: the window to get behind it
    if (want !== this.face && !this.act && !(this.behindT > 0 && d < 80)) {
      this.turnT += dt * fast;
      this.moving = false;
      if (this.turnT > 0.55) { this.face = want; this.turnT = 0; Sfx.play('servo'); }
      return;
    }
    this.turnT = 0;

    if (this.act) { this.updateAct(dt * fast, p); return; }
    this.cool -= dt * fast;
    // it knows where you go: hang around its back too long and it stamps the floor out from under you
    this.behindT = (p.cx - this.x) * this.face < 0 && d < 80 ? this.behindT + dt : Math.max(0, this.behindT - dt);
    if (this.behindT > 1.5) { this.behindT = 0; this.begin('stomp'); return; }
    if (d > 58) { this.moving = true; this.walk += 0.07 * fast; this.step(0.75 * fast * this.face); }
    else this.moving = false;
    if (this.cool <= 0) {
      if (d < 64) this.begin('saw');
      else if (d > 110 && Math.random() < TUNE.boss.rushChance) this.begin('rush');
      else if (d < 230 && Math.random() < 0.6) this.begin('gun');
      else this.cool = 0.4;
    }
    if (Math.floor(this.walk / Math.PI) !== Math.floor((this.walk - 0.07) / Math.PI) && this.moving) { Sfx.play('stomp'); FX.shake(0.12); }
  }

  step(mv) {
    const nx = this.x + mv, edge = nx + Math.sign(mv) * 16;
    if (!Level.solidPx(edge, this.y - 6) && !Level.solidPx(edge, this.y - 60)) this.x = nx;
  }

  begin(act) {
    this.act = act; this.actT = 0;
    if (act === 'saw') { Sfx.play('saw'); this.say(pick(['', 'HOLD STILL.', '']), 0.8); }
    if (act === 'gun') { Sfx.play('servo'); }
    if (act === 'rush') { Sfx.play('servo'); Sfx.play('charge'); this.rushHit = false; this.say(pick(['OUT OF MY WAY-', 'RAMMING SPEED.', '']), 0.9); }
    if (act === 'stomp') { Sfx.play('servo'); Sfx.play('charge'); this.say(pick(['', 'I KNOW you\'re there.', '']), 0.9); }
    this.swings = act === 'saw' && this.phase === 2 ? 2 : 0;
  }

  updateAct(dt, p) {
    this.actT += dt;
    const a = this.act;
    if (a === 'saw') {
      // wind-up 0.7, active 0.7-0.85, recover to 1.4
      if (this.actT > 0.55 && this.actT < 0.75) this.x += this.face * 1.6; // lunges into it
      if (!this.sawHit && this.actT >= 0.7 && this.actT < 0.85) {
        const f = (p.cx - this.x) * this.face;
        if (f > -6 && f < 66 + p.w / 2 && p.hurt(this.x, TUNE.boss.sawDmg, 'saw')) {
          this.sawHit = true; Sfx.play('sawHit');
          FX.burst(p.cx, p.cy, { n: 40, col: COL.blood.concat(COL.goo), spd: 5, ang: this.face > 0 ? -0.2 : Math.PI + 0.2, spread: 0.7, wall: 0.04 });
          FX.stop(0.12); FX.shake(0.7); p.vx = this.face * 5;
        }
        if (Math.random() < 0.6) FX.burst(this.x + this.face * 40, this.y - 34, { n: 3, col: ['#fff6c0', '#ffd060'], spd: 3, stain: false, life: 0.25 });
      }
      // phase 2: the pilot keeps swinging, chaining up to three saw cuts
      if (this.actT >= 1.05 && this.swings > 0 && Math.abs(p.cx - this.x) < 80) { this.swings--; this.actT = 0.45; this.sawHit = false; this.face = Math.sign(p.cx - this.x) || this.face; Sfx.play('saw'); }
      if (this.actT >= 1.4) { this.act = null; this.sawHit = false; this.cool = rand(0.6, 1.1); }
    } else if (a === 'stomp') {
      // 0.55 wind-up (one leg raised), then the floor caves in around it
      if (!this.fired && this.actT >= 0.55) {
        this.fired = true;
        Sfx.play('slam'); FX.shake(0.8); FX.stop(0.08);
        FX.ring(this.x, this.y - 3, 90, '255,200,120', 0.4, 4);
        for (const s of [-1, 1]) FX.burst(this.x + s * 14, this.y - 3, { n: 14, col: ['#3a3d38', '#6a6e66', '#8a8e86'], spd: 4, stain: false, ang: s > 0 ? -0.3 : Math.PI + 0.3, spread: 0.4 });
        if (Math.abs(p.cx - this.x) < 90 && p.dodgeT <= 0 && p.hurt(this.x, TUNE.boss.stompDmg, 'blunt')) p.vx = Math.sign(p.cx - this.x) * 6;
      }
      if (this.actT >= 1.1) { this.act = null; this.fired = false; this.cool = rand(0.3, 0.6); this.face = Math.sign(p.cx - this.x) || this.face; Sfx.play('servo'); }
    } else if (a === 'gun') {
      // aim 0.8 (red sight), blast, recover
      if (!this.fired && this.actT >= 0.8) {
        this.fired = true;
        const m = this.muzzle();
        Sfx.play('shotgun'); FX.flash(m.x, m.y, 140, 1, '255,220,150', 0.1); FX.shake(0.4);
        for (let k = 0; k < 7; k++) {
          const ang = (this.face > 0 ? 0 : Math.PI) + rand(-0.18, 0.18);
          let ex = m.x, ey = m.y;
          for (let i = 0; i < 70; i++) { ex += Math.cos(ang) * 4; ey += Math.sin(ang) * 4; if (Level.solidPx(ex, ey)) break; }
          FX.tracers.push({ x0: m.x, y0: m.y, x1: ex, y1: ey, t: 0.07 });
          for (const c of ACT.cans) if (c.alive && (c.x - m.x) * this.face > 0 && (c.x - m.x) * this.face < Math.abs(ex - m.x) && Math.abs(c.y - 12 - (m.y + (ey - m.y) * (c.x - m.x) / (ex - m.x || 1))) < 30) igniteCan(c, 0.1);
        }
        const f = (p.cx - m.x) * this.face;
        if (f > 0 && f < 260 && Math.abs(p.cy - m.y) < 22 + f * 0.18 && p.dodgeT <= 0) {
          if (p.hurt(this.x, f < 90 ? TUNE.boss.gunNear : TUNE.boss.gunFar, 'shotgun')) p.vx = this.face * 4;
        }
      }
      // phase 2: the pilot pumps a second shell straight after the first
      if (this.fired && this.phase === 2 && !this.second && this.actT >= 1.15) { this.second = true; this.actT = 0.6; this.fired = false; this.face = Math.sign(p.cx - this.x) || this.face; }
      if (this.actT >= 1.35) { this.act = null; this.fired = false; this.second = false; this.cool = rand(0.7, 1.2); }
    } else if (a === 'rush') {
      // 0.55 wind-up (servos scream, it leans in), then it ploughs across the floor until it hits you or a wall
      if (this.actT < 0.55) { this.moving = false; if (Math.random() < 0.3) FX.burst(this.x - this.face * 14, this.y - 4, { n: 2, col: ['#6a6e66', '#8a8e86'], spd: 2, stain: false, life: 0.3 }); }
      else {
        this.moving = true; this.walk += 0.2;
        const x0 = this.x; this.step(this.face * 4.2);
        if (Math.floor(this.walk / Math.PI) !== Math.floor((this.walk - 0.2) / Math.PI)) { Sfx.play('stomp'); FX.shake(0.2); }
        if (!this.rushHit && Math.abs(p.cx - this.x) < 26 && p.dodgeT <= 0 && p.hurt(this.x, TUNE.boss.rushDmg, 'blunt')) {
          this.rushHit = true; p.vx = this.face * 7; FX.shake(0.8); FX.stop(0.1); Sfx.play('slam');
        }
        if (this.x === x0) {                            // hit the wall: it staggers - your opening
          this.act = null; this.stagger = 0.9; this.cool = 0.8; FX.shake(0.9); Sfx.play('clang'); this.say('GHK-', 0.8);
          FX.burst(this.x + this.face * 16, this.y - 40, { n: 16, col: ['#fff6c0', '#ffd060'], spd: 3.5, stain: false, life: 0.4 });
          return;
        }
      }
      if (this.actT >= 1.3) { this.act = null; this.moving = false; this.cool = rand(0.5, 0.9); }
    }
  }

  muzzle() { return { x: this.x + this.face * 30, y: this.y - 44 }; }

  // Caught in a canister blast: a whole plate goes, or a big piece of the man inside.
  blast(fromX) {
    const dir = Math.sign(this.x - fromX) || 1;
    this.act = null; this.fired = false; this.sawHit = false;
    this.stagger = 1.3; this.poise = 0;
    this.say(pick(['FIRE- I\'m ON FIRE-', 'GAAAH-', 'Suit integrity- NO-']), 1.4);
    G.flags.bossBlast = true;
    if (this.phase === 1) this.takeHit(12, dir, 0, { heavy: true, blast: true });
    else this.takeHit(6, dir, 0, { heavy: true, blast: true });
  }

  // Returns true when the hit broke it.
  takeHit(dmg, dir, force, opts) {
    if (!this.alive || this.broken || this.state === 'enter') return false;
    const behind = dir === this.face; // pushed the way it faces = hit in the back
    this.flashT = 0.08;
    if (this.phase === 1) {
      // the front plating shrugs off anything but a full slam; the back is where the seams are
      const d = opts.blast ? dmg : behind ? (opts.light ? 2 : dmg * 2) : opts.heavy ? dmg : 0.5;
      this.armor -= d;
      Sfx.play('clang');
      FX.burst(this.x - dir * 8, this.y - 40, { n: 10, col: ['#fff6c0', '#ffd060', '#ffffff'], spd: 3.5, stain: false, life: 0.35, ang: dir > 0 ? Math.PI + 0.4 : -0.4, spread: 0.9 });
      const platesLeft = Math.ceil(Math.max(0, this.armor) / (TUNE.boss.armor / 3));
      while (this.plates > platesLeft) {
        this.plates--;
        FX.chunk(this.x, this.y - 50, -dir * rand(1, 3), -4, 'plate');
        Sfx.play('rip'); FX.shake(0.4); FX.stop(0.1);
        this.say(pick(['Plate breach!', 'Armor compromised-', 'I\'m OPEN-']), 1.4);
        if (this.poise <= 0) { this.stagger = 0.6; this.act = null; this.fired = false; this.sawHit = false; }
      }
      if (this.armor <= 0) {
        this.phase = 2; this.stagger = 1.4; this.act = null;
        G.onBossPhase();
        FX.burst(this.x, this.y - 44, { n: 30, col: ['#fff6c0', '#ffd060', '#ff8040'], spd: 4, stain: false, life: 0.5 });
        Sfx.play('explode'); FX.shake(0.8);
        return false;
      }
    } else {
      this.hp -= dmg * (behind ? 1.5 : 1);
      Sfx.play(opts.light ? 'hitLight' : 'hitHeavy');
      FX.burst(this.x, this.y - 46, { n: 10 + dmg * 4, col: COL.blood, spd: 3, ang: dir > 0 ? -0.3 : Math.PI + 0.3, spread: 0.8, wall: 0.03 });
      if (Math.random() < 0.4) this.say(pick(['AAGH-', 'Get it OFF-', 'Mom- MOM-', 'no no NO-']), 0.9);
      if (!this.halfCalled && this.hp <= TUNE.boss.hp / 2) { this.halfCalled = true; G.bossAdds(TUNE.boss.addsAtHalf); this.say('BACKUP! I NEED BACKUP-', 1.6); }
      if (this.hp <= 3 && !this.broken) { this.broken = true; this.act = null; this.say('please- PLEASE-', 3); G.onBossBroken(); return true; }
    }
    // super-armored: only a heavy blow during the wind-up interrupts it, and not twice in a row
    if (opts.heavy && this.act && this.actT < 0.6 && this.poise <= 0) { this.stagger = 0.5; this.act = null; this.fired = false; this.sawHit = false; }
    this.x += dir * Math.min(2, force * 0.12);
    return false;
  }

  draw(c, cx, cy) {
    if (this.dead) { this.drawWreck(c, cx, cy); return; }
    const x = Math.round(this.x - cx), y = Math.round(this.y - cy), f = this.face, flash = this.flashT > 0;
    const P = (px, py, w, h, col) => { c.fillStyle = flash ? '#ffffff' : col; c.fillRect(px, py, w, h); };
    const sw = this.moving ? Math.sin(this.walk) : 0;
    const jit = this.stagger > 0 || this.broken ? rand(-1, 1) : 0;
    const kneel = this.broken ? 10 : 0;
    c.save(); c.translate(x + jit, y); c.scale(f * 1.2, 1.2);   // a head taller than anything else in the facility
    const metal = '#3d4248', dk = '#24282c', hi = '#6a727c', haz = '#c9a42a';
    // legs: hydraulic, thick
    for (const s of [-1, 1]) {
      const o = Math.round(sw * 4 * s), lift = this.act === 'stomp' && !this.fired && s > 0 ? Math.round(Math.min(1, this.actT / 0.5) * 12) : 0;
      P(-10 + o + (s > 0 ? 8 : 0), -30 + kneel - lift, 8, 28 - kneel, s > 0 ? metal : dk);
      P(-12 + o + (s > 0 ? 8 : 0), -4 - lift, 12, 4, '#15171a');
      P(-9 + o + (s > 0 ? 8 : 0), -20 + kneel, 6, 2, hi);
    }
    // torso frame
    const ty = -66 + kneel;
    P(-14, ty, 28, 38, dk); P(-14, ty, 28, 2, hi);
    if (this.plates >= 1) { P(-15, ty + 4, 30, 18, metal); P(-15, ty + 4, 30, 2, hi); for (let k = -12; k < 14; k += 7) P(k, ty + 18, 4, 4, haz); }
    if (this.plates >= 2) { P(-16, ty - 2, 10, 10, metal); P(-16, ty - 2, 10, 1, hi); }   // shoulder pauldron
    if (this.phase === 2 || this.plates < 1) {
      // the cockpit is open: the man inside
      P(-6, ty + 4, 14, 20, '#0a0b0c');
      P(-3, ty + 6, 8, 8, '#c9a184'); P(-3, ty + 6, 8, 2, '#2a1d14'); P(2, ty + 9, 2, 1, '#1a1a1a');
      P(-4, ty + 14, 10, 10, '#2d333a'); P(-2, ty + 16, 4, 6, '#5e0a0c');
      if (this.hp < 10) { P(0, ty + 12, 3, 3, '#7a0d0d'); }
    }
    // helmet / sensor head
    if (this.plates >= 3) { P(-6, ty - 12, 14, 12, metal); P(-6, ty - 12, 14, 2, hi); P(2, ty - 8, 6, 3, '#ff3020'); }
    else { P(-5, ty - 10, 12, 10, dk); P(2, ty - 7, 4, 2, '#7a2010'); }
    // gun arm (back)
    P(-18, ty + 8, 6, 22, dk); P(-20, ty + 26, 12, 4, '#15171a');
    // saw arm (front) with spinning disc; raised during the wind-up
    const raise = this.act === 'saw' ? (this.actT < 0.7 ? -1.6 * Math.min(1, this.actT / 0.5) : -1.6 + (this.actT - 0.7) * 6) : this.act === 'gun' ? -1.5 : 0.2;
    c.save(); c.translate(12, ty + 8); c.rotate(clamp(raise, -1.7, 0.4) + (this.broken ? 0.8 : 0));
    P(-3, 0, 7, 22, metal); P(-3, 0, 1, 22, hi);
    if (this.act === 'gun' || this.phase === 2 && false) { }
    // the disc
    c.translate(0, 30);
    c.fillStyle = flash ? '#fff' : '#8a9098'; c.beginPath(); c.arc(0, 0, 10, 0, Math.PI * 2); c.fill();
    c.strokeStyle = '#2a2e32'; c.lineWidth = 1;
    for (let k = 0; k < 6; k++) { const a = this.sawSpin + k * Math.PI / 3; c.beginPath(); c.moveTo(Math.cos(a) * 3, Math.sin(a) * 3); c.lineTo(Math.cos(a) * 10, Math.sin(a) * 10); c.stroke(); }
    c.fillStyle = '#2a2e32'; c.fillRect(-2, -2, 4, 4);
    if (this.act === 'saw' && this.actT > 0.6 && this.actT < 0.9) { c.fillStyle = 'rgba(255,240,180,0.8)'; c.fillRect(8, -2, 4, 4); }
    c.restore();
    c.restore();
    // shotgun sight line while aiming
    if (this.act === 'gun' && !this.fired) {
      const m = this.muzzle(), k = Math.min(1, this.actT / 0.8);
      c.strokeStyle = `rgba(255,40,30,${0.3 + 0.6 * k})`; c.lineWidth = 1; c.setLineDash([4, 3]);
      c.beginPath(); c.moveTo(m.x - cx, m.y - cy); c.lineTo(m.x - cx + f * 240, m.y - cy); c.stroke(); c.setLineDash([]);
      c.fillStyle = `rgba(255,200,120,${k})`; c.fillRect(Math.round(m.x - cx) - 1, Math.round(m.y - cy) - 1, 3, 3);
    }
  }

  drawWreck(c, cx, cy) {
    const x = Math.round(this.x - cx), y = Math.round(this.y - cy);
    c.save(); c.translate(x, y); c.scale(this.face, 1);
    c.fillStyle = '#24282c'; c.fillRect(-18, -22, 36, 22);
    c.fillStyle = '#3d4248'; c.fillRect(-16, -30, 22, 10);
    c.fillStyle = '#0a0b0c'; c.fillRect(-6, -28, 12, 8);
    c.fillStyle = '#5e0a0c'; c.fillRect(-8, -4, 30, 4);
    c.restore();
  }
}
