'use strict';
// Humans. Kinds: guard (rifle / baton), agent (Dr. Hale), tech (unarmed, runs for the alarm),
// riot (shield, blocks from the front), flamer (hazmat + flamethrower, tank explodes), spec (SMG squad, flashbangs).
// They take hits, stagger, fly into walls, lose heads, panic and beg.
const AI = { SIGHT: 260, CONE_R: 175, CONE_HALF: 0.34, SUSPECT: 0.35 };
const HS = 1.45; // human draw scale

const PAIN = ['AAGH!', 'Ngh-!', 'God-!', 'HELP ME!', 'It\'s-!'];
const BEG = ['please- please-', 'no no no no', 'I have kids-', 'don\'t- DON\'T-', 'oh god oh god'];
const DISGUISE = ['Doctor Hale?', 'Hale? You okay?', 'Ma\'am, you\'re bleeding-', 'Doc, the lab is sealed-'];
const UNMASK = ['Her face- HER FACE-', 'That\'s not- that\'s NOT HER!', 'What happened to your-'];
const HORROR = ['WHAT IS THAT', 'Jesus CHRIST-', 'Open fire! OPEN FIRE!', 'It\'s got MOUTHS-', 'Hold the line!'];
const HORROR2 = ['It\'s HUGE-', 'Fall back! FALL BACK!', 'Bullets do nothing!', 'Burn it! BURN IT!'];

const KIND_WEAPON = { dog: 'bite', agent: 'none', tech: 'none', riot: 'shield', flamer: 'flamer', spec: 'smg', guard: 'rifle' };
const WEAPON_HP = { bite: 2, baton: 5, shield: 6, flamer: 5, smg: 8, rifle: 4, none: 2 };

class Enemy {
  constructor(kind, x, o = {}) {
    this.kind = kind; this.name = o.name || kind;
    this.weapon0 = o.weapon || KIND_WEAPON[kind] || 'rifle';
    this.hp0 = o.hp || WEAPON_HP[this.weapon0] || 4;
    this.home = { x, face: o.face || 1, state: o.state || 'patrol' };
    this.a = o.a ?? x; this.b = o.b ?? x; this.follow = o.follow || null;
    this.zone = o.zone || 1; this.noTurn = !!o.noTurn; this.cmdr = !!o.cmdr; this.temp = !!o.temp;
    this.reset();
  }

  reset() {
    Object.assign(this, {
      x: this.home.x, y: 288, face: this.home.face, state: this.home.state,
      sus: 0, t: Math.random() * 10, walk: 0, moving: false, aim: 0, cool: rand(0.3, 0.9), lost: 0,
      last: null, pause: rand(0.5, 2), alive: true, stepT: 0, idleTurn: rand(3, 6),
      pose: {}, seen: 0, hp: this.hp0, weapon: this.weapon0, vx: 0, stagger: 0, flashT: 0,
      fear: 0, speech: null, swingT: 0, deadT: 0, deadRot: 0, deadDir: 1, headless: false,
      devoured: false, fresh: false, greeted: false, cower: false, landed: false, broken: 0,
      poise: 0, guardDown: 0, blocked: false, flameT: 0, flameWind: 0, flameTick: 0,
      rollT: 0, rollCd: rand(0.5, 1.5), burstN: 0, burstT: 0, bangCd: rand(3, 6), pressing: false, panel: null, gone: false, halved: false,
      ropeT: 0, ropeY0: 60, shredT: 0, horror: false,
    });
    if (this.state === 'rappel') this.y = this.ropeY0;
  }

  get armed() { return this.weapon !== 'none'; }
  get flashlight() { return (this.kind === 'guard' && this.weapon === 'rifle' || this.kind === 'spec' && this.weapon === 'smg') && this.alive && this.state !== 'seq' && this.state !== 'wait' && this.state !== 'rappel'; }
  get eyeY() { return this.kind === 'dog' ? this.y - 14 : this.y - 38; }
  get chestY() { return this.kind === 'dog' ? this.y - 10 : this.y - 26; }
  get active() { return this.alive && !['wait', 'held', 'rappel', 'shred', 'seq', 'worn'].includes(this.state); }

  say(text, dur = 2.2) { this.speech = { text, t: 0, dur }; }

  coneAngle() {
    if ((this.state === 'alert' || this.state === 'suspicious') && this.last) {
      return Math.atan2(this.last.y - this.chestY, this.last.x - this.x);
    }
    return this.face > 0 ? 0.12 : Math.PI - 0.12;
  }

  inCone(px, py) {
    if (!this.flashlight) return false;
    const ox = this.x + this.face * 18, oy = this.chestY;
    const d = Math.hypot(px - ox, py - oy);
    if (d > AI.CONE_R) return false;
    let da = Math.atan2(py - oy, px - ox) - this.coneAngle();
    da = Math.atan2(Math.sin(da), Math.cos(da));
    return Math.abs(da) < AI.CONE_HALF && Level.los(ox, oy, px, py);
  }

  // 0..1 how clearly this human sees the player right now.
  perceive(p, game) {
    if (!p.visible || p.state === 'locked') return 0;
    const dx = p.cx - this.x, dy = p.cy - this.eyeY;
    const d = Math.hypot(dx, dy);
    if (d > AI.SIGHT) return 0;
    if (!Level.los(this.x, this.eyeY, p.cx, p.cy)) return 0;
    const front = dx * this.face > -6;
    if (game.form === 'host') return front || d < 40 ? 1 : 0; // the body is in plain sight
    if (game.form !== 'spore') {
      // even the Choir and the Abomination can stalk: in the dark they're only seen up close
      if (this.state === 'alert') return front || d < 90 ? 1 : 0;   // once the fight is on, they track it
      if (!front) return d < 30 ? 1 : 0;
      let lit = Math.max(Level.lightAt(p.cx, p.y + 6), Level.lightAt(p.cx, p.cy));
      for (const e of game.enemies) if (e.inCone(p.cx, p.cy)) lit = 1;
      return lit > 0.22 || d < (game.form === 'abom' ? 100 : 55) ? 1 : 0;
    }
    if (this.kind === 'dog' && Math.abs(dx) < TUNE.mine.smell && Math.abs(dy) < 44) return 1;   // a dog smells you, light or dark, front or back
    if (game.level === 3 && this.state === 'alert' && d < TUNE.mine.track) return 1;   // Level 3: once a fight is on, they keep track of the spore
    if (!front) return d < 26 ? 0.5 : 0;
    let lit = Level.lightAt(p.cx, p.cy);
    for (const e of game.enemies) if (e.inCone(p.cx, p.cy)) lit = 1;
    if (lit > 0.35) return 1;
    return d < 42 ? 0.8 : 0;
  }

  update(dt, p, game) {
    this.t += dt;
    if (this.speech) { this.speech.t += dt; if (this.speech.t > this.speech.dur) this.speech = null; }
    this.flashT = Math.max(0, this.flashT - dt);
    this.broken = Math.max(0, this.broken - dt);
    this.guardDown = Math.max(0, this.guardDown - dt);
    if (this.state === 'rappel') {
      this.ropeT += dt;
      const k = Math.min(1, this.ropeT / 1.4);
      this.y = lerp(this.ropeY0, 288, k * k);
      if (k >= 1) { this.state = 'alert'; this.sus = 1; this.last = { x: p.cx, y: p.cy }; Sfx.play('thud'); FX.burst(this.x, this.y - 2, { n: 6, col: ['#3a3d38', '#55584f'], spd: 1.5, stain: false }); }
      return;
    }
    if (this.state === 'seq' || this.state === 'wait' || this.state === 'held' || this.state === 'shred' || this.state === 'worn') return;
    if (!this.alive) { this.updateCorpse(dt); return; }

    this.cool = Math.max(0, this.cool - dt);
    this.physics();
    this.poise = Math.max(0, this.poise - dt);
    if (this.stagger > 0) {
      this.stagger -= dt; this.aim = 0; this.swingT = 0; this.moving = false; this.flameT = 0; this.flameWind = 0; this.burstN = 0;
      if (this.stagger <= 0) this.poise = 0.65; // a window where light hits don't stagger: they fight back between combos
      return;
    }

    const see = this.perceive(p, game);
    this.seen = see;
    const d = Math.hypot(p.cx - this.x, p.cy - this.eyeY);
    let mv = 0;

    // Shadow (kept from the spore): in the dark, a mutant body takes TUNE.shadowDelay longer to register
    const dark = game.form !== 'spore' && game.exposure < TUNE.darkLevel;
    this.shadowT = see > 0 && dark && this.state !== 'alert' ? (this.shadowT || 0) + dt : 0;
    const shadowed = this.shadowT > 0 && this.shadowT < TUNE.shadowDelay;
    if (see > 0 && shadowed) {
      this.last = { x: p.cx, y: p.cy };
    } else if (see > 0) {
      if (game.form === 'host') {
        // in light they read the disguise from twice as far away
        const dd = dark ? d : d / TUNE.lightSightMult;
        const rate = dd > 110 ? 0.06 : dd > 50 ? 0.18 : 0.45;
        this.sus = Math.min(1, this.sus + dt * rate);
        if (!this.greeted && d < 150 && this.state !== 'alert') { this.greeted = true; this.say(pick(DISGUISE), 2.4); }
      } else if (game.form !== 'spore') {
        // there is no mistaking it any more
        this.sus = this.state === 'alert' ? 1 : Math.min(1, this.sus + dt * 1.8);   // a beat to react before it registers
        if (!this.horror) { this.horror = true; if (Math.random() < 0.6) this.say(pick(game.form === 'abom' ? HORROR2 : HORROR), 1.8); }
        if (game.form === 'abom' && this.state === 'alert') this.fear += dt * (this.kind === 'spec' ? 0.02 : 0.07);
      } else {
        this.sus = Math.min(1, this.sus + dt * see * (0.6 + (1 - d / AI.SIGHT) * 1.7) * (this.state === 'suspicious' ? 0.16 : 0.28));   // slow enough to notice and back off
      }
      this.last = { x: p.cx, y: p.cy };
    } else if (this.state !== 'alert') {
      this.sus = Math.max(0, this.sus - dt * 0.22);
    }

    switch (this.state) {
      case 'patrol':
      case 'idle': {
        if (this.sus > AI.SUSPECT) { this.state = 'suspicious'; game.onSuspicious(this); break; }
        if (this.state === 'idle') {
          this.idleTurn -= dt;
          if (this.idleTurn <= 0 && !this.noTurn) { this.face *= -1; this.idleTurn = rand(3, 7); }
          break;
        }
        if (this.follow && this.follow.alive && this.follow.state === 'patrol') {
          const L = this.follow, tx = L.x - L.face * 24;
          if (Math.abs(tx - this.x) > 2) { mv = clamp(tx - this.x, -1, 1) * 0.85; this.face = L.face; }
          break;
        }
        if (this.pause > 0) { this.pause -= dt; break; }
        mv = this.face * (this.kind === 'agent' ? 0.45 : this.kind === 'dog' ? 0.9 : 0.7);
        if ((this.face > 0 && this.x >= this.b) || (this.face < 0 && this.x <= this.a)) {
          this.face *= -1; this.pause = rand(1.2, 3);
          mv = 0;
        }
        break;
      }
      case 'suspicious': {
        if (this.last) this.face = Math.sign(this.last.x - this.x) || this.face;
        if (game.form === 'host' && see > 0 && d > 60 && d < 200) mv = this.face * 0.35; // walks over to check on "Hale"
        if (this.sus >= 1) {
          if (game.form === 'host') this.say(pick(UNMASK), 2);
          game.alertAround(this); break;
        }
        if (this.sus < 0.1) { this.state = this.home.state === 'idle' ? 'idle' : 'patrol'; }
        break;
      }
      case 'flee': {
        const away = Math.sign(this.x - p.cx) || 1;
        this.face = away;
        const ahead = this.x + away * 12;
        if (Level.solidPx(ahead, this.y - 4) || Level.solidPx(ahead, this.y - 40)) {
          this.cower = true; this.face = -away;
          if (!this.speech && Math.random() < 0.02) this.say(pick(BEG), 1.6);
        } else { this.cower = false; mv = away * 1.35; }
        break;
      }
      case 'alert': {
        if (game.form !== 'spore' && this.fear >= 1 && this.kind !== 'agent') { this.panic(); break; }
        if (this.kind === 'tech') { if (game.level >= 2) { this.panic(); break; } mv = this.techAI(dt, p, game); break; }
        if (this.weapon === 'none') { this.panic(); break; }
        if (this.weapon === 'baton' || this.weapon === 'shield' || this.weapon === 'bite') mv = this.meleeAI(dt, p, see);
        else if (this.weapon === 'flamer') mv = this.flamerAI(dt, p, see, game);
        else if (this.weapon === 'smg') mv = this.smgAI(dt, p, see, game);
        else mv = this.gunAI(dt, p, see, game);
        break;
      }
    }

    if (mv) this.walkBy(mv, p);
    else this.moving = false;
  }

  panic() {
    this.state = 'flee'; this.flameT = 0; this.flameWind = 0; this.pressing = false;
    if (this.weapon !== 'none') this.disarm(false);
    this.say(pick(BEG), 1.8);
  }

  // Lose the weapon (dropped in panic, or torn away by a tendril).
  disarm(torn, dir = 1) {
    const w = this.weapon;
    if (w === 'none') return;
    if (w === 'shield') {
      this.weapon = 'baton';
      FX.chunk(this.x + this.face * 10, this.y - 26, dir * rand(2, 4), -3, 'shield');
      Sfx.play('rip'); Sfx.play('clang');
    } else {
      this.weapon = 'none';
      FX.chunk(this.x + this.face * 10, this.y - 26, (torn ? dir : this.face) * rand(1, 3), -2.5, 'gun');
      Sfx.play('gunDrop');
    }
  }

  meleeAI(dt, p, see) {
    this.face = Math.sign(p.cx - this.x) || this.face;
    const dx = Math.abs(p.cx - this.x), shield = this.weapon === 'shield';
    const dog = this.weapon === 'bite', wind = shield ? 0.5 : dog ? 0.3 : 0.42;
    if (this.swingT > 0) {
      this.swingT += dt;
      if (this.swingT >= wind) {
        this.swingT = 0; this.cool = rand(0.7, 1.1) + (shield ? 0.3 : 0);
        Sfx.play(shield ? 'blunt' : dog ? 'bark' : 'whoosh');
        if (Math.abs(p.cx - this.x) < 32 + p.w / 2 && Math.abs(p.y + p.h - this.y) < 20 && p.hurt) {
          if (p.hurt(this.x, 1, 'blunt') && shield) p.vx = this.face * 3.5;
        }
      }
      return 0;
    }
    if (dx > 20 + p.w / 2) return Math.sign(p.cx - this.x) * (shield ? 0.85 : dog ? TUNE.mine.dogRun : 1.25);
    if (this.cool <= 0 && see > 0) this.swingT = 0.001;
    return 0;
  }

  gunAI(dt, p, see, game) {
    let mv = 0;
    if (see > 0) {
      this.lost = 0;
      this.face = Math.sign(p.cx - this.x) || this.face;
      // against the body, riflemen back away to keep a firing distance
      if (game.form !== 'spore' && Math.abs(p.cx - this.x) < 70) mv = -this.face * 0.9;
      this.aim += dt;
      if (this.aim >= (this.kind === 'agent' ? 0.9 : 0.6) && this.cool <= 0) this.fire(p, game, true);
    } else {
      this.aim = Math.max(0, this.aim - dt * 2);
      this.lost += dt;
      if (this.last && Math.abs(this.last.x - this.x) > 20) { mv = Math.sign(this.last.x - this.x) * 1.1; this.face = Math.sign(mv); }
      else if (this.lost > 1.2 && this.cool <= 0 && this.last && Math.random() < 0.02) this.fire(p, game, false);
      if (this.lost > 5 && game.form === 'spore') { this.state = this.home.state === 'idle' ? 'idle' : 'patrol'; this.sus = 0.3; this.aim = 0; game.onLostTrack(this); }
    }
    return mv;
  }

  // SMG squad: keep a distance, fire in bursts, throw flashbangs.
  smgAI(dt, p, see, game) {
    let mv = 0;
    const dx = Math.abs(p.cx - this.x);
    // Team 6 doesn't trade blows: when the thing closes in, they roll out and keep shooting
    this.rollCd -= dt;
    if (this.rollT > 0) { this.rollT -= dt; this.moving = false; return 0; }
    const threat = p.state === 'attack' || p.state === 'charge' || p.state === 'dash' || dx < 34;
    if (dx < 60 && threat && this.rollCd <= 0 && this.stagger <= 0) {
      this.rollT = 0.4; this.rollCd = rand(1.6, 2.6); this.burstN = 0; this.aim = 0.3;
      this.face = Math.sign(p.cx - this.x) || this.face;
      this.vx = -this.face * 6.5; Sfx.play('whoosh');
      return 0;
    }
    if (this.burstN > 0) {
      this.burstT -= dt;
      if (this.burstT <= 0) { this.burstT = 0.09; this.burstN--; this.fire(p, game, true, 0.42); if (!this.burstN) { this.cool = rand(1.0, 1.5); this.aim = 0; } }
      return 0;
    }
    if (see > 0) {
      this.face = Math.sign(p.cx - this.x) || this.face;
      if (dx < 100) mv = -this.face * 1.15; else if (dx > 200) mv = this.face * 0.9;
      this.aim += dt;
      if (this.aim >= 0.5 && this.cool <= 0) { this.burstN = 3; this.burstT = 0; }
      this.bangCd -= dt;
      if (this.bangCd <= 0 && dx > 60 && dx < 230) { this.bangCd = rand(6, 9); game.throwBang(this, p); this.say(pick(['Flashbang out!', 'Bang out!', 'Eyes!']), 1.2); }
    } else if (this.last) { mv = Math.sign(this.last.x - this.x) * 1.1; this.face = Math.sign(mv) || this.face; this.aim = 0; }
    return mv;
  }

  // Hazmat + flamethrower: walk in close, light it up.
  flamerAI(dt, p, see, game) {
    this.face = Math.sign(p.cx - this.x) || this.face;
    const dx = Math.abs(p.cx - this.x);
    if (this.flameT > 0) {
      this.flameT -= dt; this.flameTick -= dt;
      if (this.flameTick <= 0) { this.flameTick = 0.28; if (this.inFlame(p)) p.hurt(this.x, game.form === 'abom' ? 2 : 1, 'fire'); }
      if (this.flameT <= 0) this.cool = 1.5;
      return 0;
    }
    if (this.flameWind > 0) {
      this.flameWind += dt;
      if (this.flameWind >= 0.55) { this.flameWind = 0; this.flameT = 1.3; this.flameTick = 0.1; Sfx.play('flame'); }
      return 0;
    }
    if (dx > 64) return Math.sign(p.cx - this.x) * 0.85;
    if (this.cool <= 0 && see > 0) { this.flameWind = 0.001; Sfx.play('ignite'); }
    return dx < 30 ? -this.face * 0.6 : 0;
  }
  inFlame(p) {
    const f = (p.cx - this.x) * this.face;
    return f > 4 && f < 96 + p.w / 2 && p.y < this.y - 10 && p.y + p.h > this.y - 42;
  }

  // Technician: runs for the nearest alarm panel and leans on the button.
  techAI(dt, p, game) {
    if (!this.panel || this.panel.used) this.panel = game.alarmFor(this);
    const pn = this.panel;
    if (!pn) { this.panic(); return 0; }
    const dx = pn.x - this.x;
    if (Math.abs(dx) > 5) { this.pressing = false; this.face = Math.sign(dx); return Math.sign(dx) * 1.55; }
    this.pressing = true; this.face = 1;
    pn.press += dt;
    if (!this.speech && Math.random() < 0.03) this.say(pick(['Come on come on-', 'Containment, PICK UP-', 'It\'s loose! IT\'S LOOSE!']), 1.4);
    if (pn.press >= 1.7) { game.triggerAlarm(pn, this); this.pressing = false; this.panel = null; this.panic(); }
    return 0;
  }

  walkBy(mv, p) {
    const nx = this.x + mv;
    const ahead = nx + Math.sign(mv) * 7;
    if (!Level.solidPx(ahead, this.y - 4) && !Level.solidPx(ahead, this.y - 40)) this.x = nx;
    else if (this.state === 'patrol') { this.face *= -1; this.pause = rand(0.5, 1.5); }
    this.walk += Math.abs(mv) * 0.18;
    this.moving = true;
    this.stepT -= DT;
    if (this.stepT <= 0) { this.stepT = 0.42 / Math.abs(mv); if (Math.abs(this.x - p.cx) < 260) Sfx.play('step'); }
  }

  // knockback slide; slamming into a wall hurts and paints it
  physics() {
    if (Math.abs(this.vx) < 0.05) { this.vx = 0; return; }
    const nx = this.x + this.vx, edge = nx + Math.sign(this.vx) * 6;
    if (Level.solidPx(edge, this.y - 6) || Level.solidPx(edge, this.y - 36)) {
      if (Math.abs(this.vx) > 3 && this.rollT <= 0) {
        const wx = Math.floor(edge / TILE) * TILE + (this.vx > 0 ? 0 : TILE);
        FX.splat(wx, this.y - 30, -Math.sign(this.vx), 1.2);
        FX.shake(0.35); if (!(G.time < (G.dashCalm || 0))) FX.stop(0.07); Sfx.play('splat');
        FX.burst(wx, this.y - 30, { n: 16, col: COL.blood, spd: 3, ang: this.vx > 0 ? Math.PI : 0, spread: 1 });
        if (this.alive) { this.hp -= 1; this.stagger = Math.max(this.stagger, 0.6); this.broken = 1.6; if (this.hp <= 0) this.die(-Math.sign(this.vx), 2, {}); }
      }
      this.vx = 0; return;
    }
    this.x = nx;
    this.vx *= 0.84;
  }

  // Returns true if the hit killed. Sets this.blocked when a shield stopped it.
  takeHit(dmg, dir, force, opts, game) {
    this.blocked = false;
    if (!this.alive) return false;
    if (this.rollT > 0 && !opts.unavoidable) { FX.burst(this.x, this.y - 4, { n: 4, col: ['#3a3d38', '#6a6e66'], spd: 1.5, stain: false }); return false; }
    const ambush = game.form !== 'spore' && ['patrol', 'idle', 'suspicious'].includes(this.state);
    // riot shield: stops anything from the front that isn't strong enough to go through it
    if (this.weapon === 'shield' && !ambush && dir === -this.face && !opts.unblockable && this.guardDown <= 0) {
      this.blocked = true;
      this.vx = dir * force * 0.45; this.flashT = 0.05;
      FX.burst(this.x + this.face * 12, this.chestY, { n: 8, col: ['#fff6c0', '#ffd060', '#ffffff'], spd: 3, stain: false, life: 0.3, ang: this.face > 0 ? -0.5 : Math.PI + 0.5, spread: 0.8 });
      Sfx.play('clang');
      if (opts.heavy) { this.stagger = 0.8; this.guardDown = 1.4; this.say('Ngh-!', 0.7); }
      return false;
    }
    if (ambush) dmg = 99;
    this.hp -= dmg;
    this.flashT = 0.09;
    this.vx = dir * force;
    if (!(this.poise > 0) || force >= 5) this.stagger = 0.22 + force * 0.035;
    else this.vx *= 0.4;
    if (force >= 5) this.broken = 1.3; // heavy blows leave them open to being taken
    this.aim = 0; this.swingT = 0; this.flameT = 0; this.flameWind = 0; this.burstN = 0; this.pressing = false;
    this.face = -dir;
    FX.burst(this.x, this.chestY, { n: 8 + Math.min(dmg, 6) * 5, col: COL.blood, spd: 2.5 + force * 0.4, ang: dir > 0 ? -0.35 : Math.PI + 0.35, spread: 0.8, wall: 0.03 });
    if (this.hp <= 0) { this.die(dir, force, { ...opts, ambush }); return true; }
    if (this.state !== 'flee') { this.state = 'alert'; this.last = { x: this.x - dir * 30, y: this.chestY }; }
    if (Math.random() < 0.4) this.say(pick(PAIN), 0.9);
    return false;
  }

  die(dir, force, opts) {
    const hadTank = this.weapon === 'flamer';
    this.alive = false; this.state = 'dead'; this.deadT = 0; this.deadDir = dir; this.fresh = true;
    this.vx = dir * Math.max(force, 1.5) * 1.1; this.speech = null; this.moving = false; this.cower = false; this.pressing = false;
    if (opts.decap) {
      this.headless = true;
      FX.head(this.x, this.y - 40, dir * rand(2, 4), rand(-5, -3), this.kind);
      const e = this;
      FX.fountain({ get x() { return e.x + Math.sin(e.deadRot) * 34; }, get y() { return e.y - Math.cos(e.deadRot) * 34; } }, 1.6, -Math.PI / 2 + dir * 0.5, 0.75);
      Sfx.play('gush'); Sfx.play('bone');
    }
    G.onKill(this, opts);
    if (hadTank) G.explode(this.x - this.face * 6, this.y - 26, 72, this);
  }

  updateCorpse(dt) {
    this.deadT += dt;
    this.deadRot = this.deadDir * Math.PI / 2 * easeOut(Math.min(1, this.deadT / 0.35));
    if (Math.abs(this.vx) > 0.05) this.physics();
    if (this.deadT > 0.35 && !this.landed && !this.gone) { this.landed = true; Sfx.play('thud'); FX.burst(this.x + this.deadDir * 20, this.y - 3, { n: 10, col: COL.blood, spd: 1.5, ang: -Math.PI / 2, spread: 1.4 }); }
    if (this.deadT > 20) this.fresh = false;
  }

  muzzle() { return { x: this.x + this.face * 20, y: this.y - 26 }; }

  fire(p, game, aimed, chance = 0.75) {
    const m = this.muzzle();
    Sfx.play('gunshot');
    FX.flash(m.x, m.y, 90, 0.9, '255,220,150', 0.06);
    FX.shake(0.08);
    this.cool = this.kind === 'agent' ? 0.9 : game.form !== 'spore' ? 0.75 : game.level === 3 ? TUNE.mine.fireCd : 0.42;
    if (game.level === 3) chance *= TUNE.mine.hitMult;
    this.aim = aimed ? 0.15 : 0;
    chance *= 1 - Math.min(0.5, this.fear * 0.5);
    let tx = this.last ? this.last.x : m.x + this.face * 200, ty = this.last ? this.last.y : m.y;
    if (aimed && Level.los(m.x, m.y, p.cx, p.cy)) {
      tx = p.cx; ty = p.cy;
      const dodging = p.dodgeT > 0;
      if (!dodging && Math.random() < chance) p.hurt(this.x, 1, 'bullet'); else ty += rand(-14, 14);
    }
    const ang = Math.atan2(ty - m.y, tx - m.x);
    let ex = m.x, ey = m.y;
    for (let i = 0; i < 120; i++) { ex += Math.cos(ang) * 4; ey += Math.sin(ang) * 4; if (Level.solidPx(ex, ey)) break; }
    FX.tracers.push({ x0: m.x, y0: m.y, x1: ex, y1: ey, t: 0.06 });
    FX.burst(ex, ey, { n: 5, col: ['#c9c2a8', '#8a8470', '#ffd080'], spd: 2, stain: false, life: 0.3 });
    FX.flash(ex, ey, 26, 0.6, '255,200,120', 0.05);
  }

  draw(ctx, cx, cy) {
    if (this.state === 'wait') return;
    if (this.gone && this.state !== 'shred') return;
    let pose = this.pose;
    if (this.state === 'rappel') {
      ctx.strokeStyle = '#8a8a80'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(Math.round(this.x - cx) + 0.5, 34 - cy); ctx.lineTo(Math.round(this.x - cx) + 0.5, this.y - cy - 50); ctx.stroke();
      pose = { armAng: -2.8, jx: 0 };
    } else if (this.state === 'shred') {
      pose = { rot: this.shredT * 14 * this.deadDir, flail: 1, gore: 1, jx: rand(-2, 2) };
      ctx.globalAlpha = Math.max(0, 1 - this.shredT * 2.2);
      (this.kind === 'dog' ? drawDog : drawHuman)(ctx, this, this.x - cx, this.y - cy, pose);
      ctx.globalAlpha = 1;
      return;
    } else if (!this.alive && this.state !== 'seq') {
      if (this.devoured) { if (!this.gone) drawRemains(ctx, this.x - cx + this.deadDir * 16, this.y - cy); return; }
      pose = { rot: this.deadRot, gore: 1, headless: this.headless, halved: this.halved };
    } else if (this.alive && this.rollT > 0) {     // combat roll: tucked, spinning backwards
      const k = 1 - this.rollT / 0.4;
      ctx.save(); ctx.translate(Math.round(this.x - cx), Math.round(this.y - cy) - 14);
      ctx.rotate(-this.face * k * Math.PI * 2);
      drawHuman(ctx, this, 0, 14, { kneel: 1, armAng: 0.3 });
      ctx.restore();
      return;
    } else if (this.state !== 'seq' && this.state !== 'held') {
      pose = {
        flash: this.flashT > 0, jx: this.stagger > 0 ? rand(-1, 1) : 0,
        kneel: this.cower ? 1 : 0, flail: this.cower ? 1 : 0,
        armAng: this.swingT > 0 ? -2.8 + Math.min(1, this.swingT / 0.42) * 0.3 : (this.weapon === 'baton' && this.state === 'alert' ? -0.9 : 0.3),
        gore: this.hp < this.hp0 ? 0.25 * (this.hp0 - this.hp) : 0,
        guardDown: this.guardDown > 0 || this.stagger > 0,
        flame: this.flameT > 0 ? 2 : this.flameWind > 0 ? 1 : 0,
        press: this.pressing,
      };
    }
    (this.kind === 'dog' ? drawDog : drawHuman)(ctx, this, this.x - cx, this.y - cy, pose);
  }
}

function drawRemains(c, x, y) {
  c.save(); c.translate(Math.round(x), Math.round(y));
  c.fillStyle = '#4a0608'; c.fillRect(-14, -3, 28, 3);
  c.fillStyle = '#7a0d0d'; c.fillRect(-10, -5, 18, 3);
  c.fillStyle = '#1b1e22'; c.fillRect(-12, -4, 6, 2); c.fillRect(6, -4, 5, 2);
  c.fillStyle = '#e6dcc4';
  c.fillRect(-6, -6, 1, 4); c.fillRect(-3, -7, 1, 5); c.fillRect(0, -7, 1, 5); c.fillRect(3, -6, 1, 4); c.fillRect(-7, -3, 12, 1);
  c.restore();
}

// Palettes per kind: legs, torso, torso hi, torso lo, sleeve.
const SKIN = '#c9a184';
const PAL = {
  guard: { leg: '#2a2f35', t: '#2d333a', hi: '#4a525b', lo: '#1a1d21', sl: '#30363e' },
  riot: { leg: '#1e2226', t: '#23292e', hi: '#3c454e', lo: '#121518', sl: '#262c31' },
  spec: { leg: '#16181b', t: '#1d2125', hi: '#33393f', lo: '#0c0d0f', sl: '#1a1d21' },
  miner: { leg: '#3a3428', t: '#5a4a34', hi: '#76644a', lo: '#3a3024', sl: '#5a4a34' },
  tech: { leg: '#4f716c', t: '#6f9a96', hi: '#8fbab6', lo: '#4f716c', sl: '#6f9a96' },
  flamer: { leg: '#a8862a', t: '#b8952a', hi: '#d8b440', lo: '#7a6220', sl: '#b8952a' },
  agent: { leg: '#1c1f24', t: '#b9bcb2', hi: '#d6d8cf', lo: '#8d9088', sl: '#a9aca2' },
};

// Pixel-built human. o = pose: rot (around feet), kneel, jx/jy, flail, host, ribs, gore, headTilt,
// armAng (weapon/claw arm angle), smear {a0,a1,a}, flash (white hit frame), headless, halved,
// bloat (choir), back(c,P,ty) / extra(c,P,ty) drawing hooks in body space.
function drawHuman(c, e, x, y, o = {}) {
  const flash = o.flash;
  const P = (px, py, w, h, col) => { c.fillStyle = flash ? '#ffffff' : col; c.fillRect(px, py, w, h); };
  const kind = e.kind, isAgent = kind === 'agent';
  const pal = e.miner ? PAL.miner : PAL[kind] || PAL.guard;
  c.save();
  c.translate(Math.round(x + (o.jx || 0)), Math.round(y + (o.jy || 0)));
  c.rotate(o.rot || 0);
  c.scale(e.face * HS, HS);
  const sw = e.moving ? Math.sin(e.walk) : 0;
  const kneel = o.kneel || 0;
  const hip = Math.round(-14 + kneel * 6);
  const legC = pal.leg, boot = '#0a0b0c', sleeve = pal.sl;
  const ty = hip - 12;
  if (o.back) o.back(c, P, ty, hip);

  // legs
  if (kneel > 0.5) {
    P(-4, hip, 4, 4, legC); P(-6, -3, 7, 3, legC); P(1, hip, 3, -hip - 2, legC); P(1, -2, 4, 2, boot);
  } else {
    P(-3 + Math.round(sw * 2), hip, 3, -hip - 2, legC); P(-3 + Math.round(sw * 2), -2, 4, 2, boot);
    P(1 - Math.round(sw * 2), hip, 3, -hip - 2, legC); P(1 - Math.round(sw * 2), -2, 4, 2, boot);
  }
  if (o.halved) { // torn in half: only the legs and a ragged waist remain
    P(-4, hip - 3, 9, 4, '#7a0d0d'); P(-3, hip - 4, 2, 2, '#e6dcc4'); P(1, hip - 5, 2, 3, '#5e0a0c');
    c.restore(); return;
  }
  // flamer's tank sits behind the body
  if (kind === 'flamer' && e.weapon === 'flamer') { P(-9, ty + 1, 5, 12, '#7a2a22'); P(-9, ty + 1, 5, 1, '#a04030'); P(-8, ty - 1, 3, 2, '#9a9a90'); }
  // torso
  const bw = o.bloat ? 2 : 0;
  if (isAgent) {
    P(-4 - bw, ty, 9 + bw * 2, 14, pal.t); P(-4 - bw, ty, 1, 14, pal.hi); P(4 + bw, ty, 1, 14, pal.lo); P(0, ty, 2, 6, '#2a2d33'); P(0, ty + 1, 1, 4, '#5a0e0e'); // lab coat
    P(-4 - bw, ty, 9 + bw * 2, 1, '#e0e2da'); P(-3, ty + 9, 2, 2, '#9fa298');
    if (o.bloat) { P(-6, ty + 3, 2, 6, '#5e0a0c'); P(5, ty + 6, 2, 5, '#5e0a0c'); P(-2, ty + 11, 6, 3, '#75637f'); } // the coat splitting
  } else if (kind === 'tech') {
    P(-4, ty, 9, 13, pal.t); P(-4, ty, 9, 1, pal.hi); P(4, ty, 1, 13, pal.lo); P(0, ty, 3, 3, '#5f8a86');
  } else if (kind === 'flamer') {
    P(-5, ty, 10, 14, pal.t); P(-5, ty, 10, 1, pal.hi); P(4, ty, 1, 14, pal.lo); P(-5, ty + 7, 10, 1, pal.lo);
  } else {
    P(-4, ty, 9, 12, pal.t); P(-4, ty, 9, 1, pal.hi); P(4, ty, 1, 12, pal.lo);
    P(-3, ty + 4, 3, 3, kind === 'spec' ? '#2a2f35' : '#3a414a'); P(1, ty + 4, 3, 3, kind === 'spec' ? '#2a2f35' : '#3a414a'); P(-4, hip - 1, 9, 2, '#0e0f10');
    if (kind === 'guard') P(-1, ty + 2, 1, 1, '#c9b65a');
    if (kind === 'riot') { P(-5, ty, 3, 4, '#3c454e'); P(3, ty, 3, 4, '#3c454e'); }
    if (e.cmdr) P(-3, ty + 2, 2, 3, '#b02020');
  }
  if (o.gore && !flash) { c.globalAlpha = Math.min(1, o.gore); P(-3, ty + 1, 7, 10, '#5e0a0c'); P(-1, ty + 8, 4, 7, '#4a0608'); c.globalAlpha = 1; }
  // ribcage splitting open
  if (o.ribs) {
    const r = o.ribs;
    P(-1, ty + 2, 4, 8, '#2a0204');
    c.strokeStyle = flash ? '#fff' : '#e6dcc4'; c.lineWidth = 1;
    for (let k = 0; k < 4; k++) {
      c.beginPath(); c.moveTo(1, ty + 3 + k * 2); c.lineTo(1 + 7 * r, ty + 1 + k * 2 - 3 * r); c.stroke();
      c.beginPath(); c.moveTo(1, ty + 3 + k * 2); c.lineTo(1 + 3 * r, ty + 6 + k * 2 + 2 * r); c.stroke();
    }
    c.fillStyle = `rgba(${COL.alienRGB},${0.6 * r})`; c.fillRect(0, ty + 4, 3, 4);
  }
  if (o.extra) o.extra(c, P, ty, hip);
  // arms / weapon
  if (o.flail) {
    P(-2, ty + 1, 2, 7, sleeve);
    c.save(); c.translate(1, ty + 2); c.rotate(-1.6 + Math.sin(e.t * 30) * 0.8); P(0, 0, 2, 8, sleeve); P(0, 8, 2, 2, SKIN); c.restore();
  } else if (o.host) {
    // the possessed arm: too long, split into three hooked fingers
    P(-2, ty + 1, 2, 9, sleeve); P(-2, ty + 10, 2, 2, SKIN);
    const L = 9 + 6 * o.host;
    if (o.smear && o.smear.a > 0) drawSmear(c, 1, ty + 2, L + 6, o.smear);
    c.save(); c.translate(1, ty + 2); c.rotate(o.armAng || 0);
    P(0, 0, 2, L, sleeve); P(0, L, 2, 2, SKIN);
    c.strokeStyle = flash ? '#fff' : '#6a5274'; c.lineWidth = 0.8; c.beginPath();
    for (let k = -1; k <= 1; k++) { c.moveTo(1, L + 1); c.quadraticCurveTo(1 + k * 3, L + 4, 1 + k * 2, L + 7); }
    c.stroke();
    c.restore();
  } else if (e.weapon === 'baton') {
    c.save(); c.translate(1, ty + 2); c.rotate(o.armAng ?? 0.3);
    P(0, 0, 2, 7, sleeve); P(0, 7, 2, 2, SKIN); P(0, 6, 2, 12, '#0c0d0e'); P(0, 17, 2, 1, '#3a3d40');
    c.restore();
    P(-2, ty + 1, 2, 9, sleeve);
  } else if (e.weapon === 'shield') {
    c.save(); c.translate(1, ty + 2); c.rotate(o.armAng ?? 0.3); P(0, 0, 2, 7, sleeve); P(0, 6, 2, 10, '#0c0d0e'); c.restore();
    // the shield: held high, dipped when the guard is broken
    const dip = o.guardDown ? 5 : 0;
    c.fillStyle = flash ? 'rgba(255,255,255,0.8)' : 'rgba(150,180,200,0.45)'; c.fillRect(6, ty - 6 + dip, 4, 26);
    P(6, ty - 6 + dip, 4, 1, '#111'); P(6, ty + 19 + dip, 4, 1, '#111'); P(9, ty - 6 + dip, 1, 26, '#111');
    P(7, ty + 4 + dip, 2, 6, 'rgba(255,255,255,0.5)');
  } else if (e.weapon === 'flamer') {
    P(-1, ty + 2, 3, 6, sleeve); P(2, ty + 5, 11, 2, '#2a2a2a'); P(12, ty + 4, 2, 3, '#4a4a4a');
    if (o.flame) P(14, ty + 5, 1, 1, '#ffb040');
    c.strokeStyle = '#1a1a1a'; c.lineWidth = 1; c.beginPath(); c.moveTo(-6, ty + 10); c.quadraticCurveTo(0, ty + 14, 3, ty + 7); c.stroke();
  } else if (e.weapon === 'smg') {
    P(-1, ty + 2, 3, 6, sleeve); P(1, ty + 4, 11, 2, '#0a0a0b'); P(5, ty + 6, 2, 3, '#0a0a0b'); P(10, ty + 3, 2, 1, '#0a0a0b');
  } else if (e.armed) {
    P(-1, ty + 2, 3, 6, sleeve);
    if (isAgent) { P(2, ty + 4, 6, 2, '#15171b'); P(7, ty + 3, 4, 2, '#0c0d0e'); }
    else {
      P(-3, ty + 4, 16, 2, '#0c0d0e'); P(5, ty + 6, 2, 3, '#0c0d0e'); P(-4, ty + 3, 3, 3, '#0c0d0e');
      P(12, ty + 3, 2, 2, '#d8d8c8');
    }
  } else if (o.press) {
    P(-2, ty + 1, 2, 9, sleeve);
    c.save(); c.translate(1, ty + 2); c.rotate(-1.2 + Math.sin(e.t * 40) * 0.15); P(0, 0, 2, 9, sleeve); P(0, 9, 2, 2, SKIN); c.restore();
  } else {
    P(-2, ty + 1, 2, 9, sleeve); P(-2, ty + 10, 2, 2, SKIN);
  }
  // head
  if (o.headless) {
    P(-1, ty - 2, 4, 3, '#7a0d0d'); P(0, ty - 3, 2, 1, '#e6dcc4');
  } else {
    c.save();
    c.translate(1, ty);
    c.rotate((o.headTilt || 0) + (o.flail ? Math.sin(e.t * 23) * 0.25 : 0));
    if (isAgent) {
      P(-3, -7, 6, 7, SKIN); P(-3, -8, 6, 2, '#2a1d14'); P(-3, -7, 1, 3, '#2a1d14');
      P(1, -5, 1, 1, '#1a1a1a');
    } else if (e.miner) {   // hard hat with a dead headlamp, dust on the face
      P(-3, -7, 6, 7, SKIN); P(-3, -3, 6, 3, '#8a7a66'); P(1, -5, 1, 1, '#1a1a1a');
      P(-4, -10, 8, 3, '#c9a227'); P(-4, -10, 8, 1, '#e8c84a'); P(-5, -8, 10, 1, '#a8861e'); P(3, -9, 2, 2, '#d8d0b0');
    } else if (kind === 'tech') {
      P(-3, -7, 6, 7, SKIN); P(-3, -8, 6, 3, '#4f8a86'); P(0, -3, 3, 3, '#d8e0dc'); P(1, -5, 1, 1, '#1a1a1a');
    } else if (kind === 'flamer') {
      P(-4, -9, 8, 9, '#a8862a'); P(-4, -9, 8, 1, '#d8b440'); P(0, -7, 4, 4, '#1a2a2a'); P(2, -7, 1, 1, '#6a9a9a');
    } else if (kind === 'spec') {
      P(-3, -7, 7, 7, '#0d0e10'); P(-4, -9, 8, 3, '#1a1d21'); P(1, -6, 3, 2, '#1a1a1a'); P(2, -6, 2, 1, flash ? '#fff' : '#3aff7a');
    } else if (kind === 'riot') {
      P(-4, -8, 8, 8, '#1a1d21'); P(-4, -9, 8, 2, '#2a3036'); P(0, -6, 4, 4, '#0f1418'); P(1, -6, 3, 1, '#4a6a80');
    } else {
      P(-3, -7, 7, 7, '#33363a'); P(-4, -9, 8, 4, '#262b30'); P(-4, -9, 8, 1, '#4f5862');
      P(1, -5, 3, 2, '#050505'); P(2, -5, 1, 1, '#33404a');
    }
    if (o.host) {
      P(1, -6, 2, 8 + 3 * o.host, '#2a0204');
      if (!flash) {
        c.fillStyle = '#ece4cc';
        for (let k = 0; k < 4; k++) { c.fillRect(0, -5 + k * 2.2, 1, 1); c.fillRect(3, -4 + k * 2.2, 1, 1); }
      }
      P(2, -6, 1, 1, COL.alien);
      if (o.gore && !flash) { c.globalAlpha = 0.8; P(0, 0, 4, 6, '#5e0a0c'); c.globalAlpha = 1; }
    }
    c.restore();
  }
  c.restore();
}

// Motion smear for claw swings: a bright arc that bleeds to red.
function drawSmear(c, sx, sy, r, s) {
  c.save();
  c.translate(sx, sy);
  const a0 = s.a0 + Math.PI / 2, a1 = s.a1 + Math.PI / 2; // arm angle 0 points down (+y)
  const ccw = a1 < a0;
  for (let k = 0; k < 3; k++) {
    c.strokeStyle = k === 0 ? `rgba(255,255,240,${0.85 * s.a})` : k === 1 ? `rgba(255,120,110,${0.55 * s.a})` : `rgba(140,0,10,${0.4 * s.a})`;
    c.lineWidth = 3 - k;
    c.beginPath(); c.arc(0, 0, r - k * 2.5, a0, a1, ccw); c.stroke();
  }
  c.restore();
}

// A guard dog (Level 3). Low and fast; it smells the specimen, even inside a host. Same pose options as drawHuman.
function drawDog(c, e, x, y, o = {}) {
  const flash = o.flash;
  const P = (px, py, w, h, col) => { c.fillStyle = flash ? '#ffffff' : col; c.fillRect(px, py, w, h); };
  c.save();
  c.translate(Math.round(x + (o.jx || 0)), Math.round(y));
  c.rotate(o.rot || 0);
  c.scale(e.face * 1.3, 1.3);
  const sw = e.moving ? Math.sin(e.walk * 1.6) : 0, fur = '#3a2e22', dark = '#221a12', tan = '#6a5236';
  // legs
  P(-7 + Math.round(sw * 2), -5, 2, 5, dark); P(-4 - Math.round(sw * 2), -5, 2, 5, fur);
  P(4 + Math.round(sw * 2), -5, 2, 5, dark); P(7 - Math.round(sw * 2), -5, 2, 5, fur);
  // body and tail
  P(-8, -10, 17, 6, fur); P(-8, -10, 17, 1, tan); P(-6, -5, 12, 1, dark);
  c.save(); c.translate(-8, -9); c.rotate(-0.6 + (e.state === 'alert' ? 0.4 : Math.sin(e.t * 9) * 0.25)); P(-6, -1, 6, 2, fur); c.restore();
  // head, ears, snout
  const low = e.sniff > 0 && e.state !== 'alert' ? 3 : 0;
  P(8, -14 + low, 6, 6, fur); P(12, -11 + low, 4, 3, tan); P(15, -11 + low, 1, 1, '#0a0a0a');
  P(9, -16 + low, 2, 3, dark); P(11, -12 + low, 1, 1, e.state === 'alert' ? '#ff4030' : '#d8c890');
  if (e.state === 'alert' && e.swingT > 0) { P(12, -8 + low, 4, 1, '#ece4cc'); P(12, -7 + low, 4, 1, '#5a0a10'); }
  P(8, -9, 2, 3, '#5a1a1a');   // collar
  if (o.gore && !flash) { c.globalAlpha = Math.min(1, o.gore); P(-4, -10, 8, 5, '#5e0a0c'); c.globalAlpha = 1; }
  c.restore();
}
