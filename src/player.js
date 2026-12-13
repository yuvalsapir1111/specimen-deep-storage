'use strict';
// The Spore: stage 0 of the specimen. Crawls on any surface, squeezes through vents.
class Player {
  constructor(x, y) { this.w = 12; this.h = 12; this.reset(x, y); }

  reset(x, y) {
    Object.assign(this, {
      x, y, vx: 0, vy: 0, state: 'floor', side: 1, face: 1, lf: 1,
      hp: 3, maxHp: 3, inv: 0, noStick: 0, t: 0, walk: 0, transit: null,
      passVents: false, visible: true, mouth: 0, stepT: 0, hurtT: 0, scale: 1, ventLeap: false, perch: 0, stillT: 0,
    });
  }

  get cx() { return this.x + this.w / 2; }
  get cy() { return this.y + this.h / 2; }

  solid(x, y) { return Level.solidPx(x, y, this.passVents); }

  overlaps() {
    const x0 = Math.floor(this.x / TILE), x1 = Math.floor((this.x + this.w - 0.001) / TILE);
    const y0 = Math.floor(this.y / TILE), y1 = Math.floor((this.y + this.h - 0.001) / TILE);
    for (let r = y0; r <= y1; r++) for (let c = x0; c <= x1; c++) {
      const t = Level.get(c, r);
      if (t !== T.EMPTY && !(this.passVents && t === T.VENT)) return true;
    }
    return false;
  }

  moveX(dx) {
    if (!dx) return false;
    this.x += dx;
    if (!this.overlaps()) return false;
    this.x = dx > 0 ? Math.floor((this.x + this.w) / TILE) * TILE - this.w : Math.floor(this.x / TILE) * TILE + TILE;
    return true;
  }
  moveY(dy) {
    if (!dy) return false;
    this.y += dy;
    if (!this.overlaps()) return false;
    this.y = dy > 0 ? Math.floor((this.y + this.h) / TILE) * TILE - this.h : Math.floor(this.y / TILE) * TILE + TILE;
    return true;
  }

  // Is there a surface right next to us on the given side?
  touching(dir) {
    const { x, y, w, h } = this;
    if (dir === 'down') return this.solid(x + 1, y + h + 0.5) || this.solid(x + w - 1, y + h + 0.5);
    if (dir === 'up') return this.solid(x + 1, y - 0.5) || this.solid(x + w - 1, y - 0.5);
    const sx = dir === 'right' ? x + w + 0.5 : x - 0.5;
    return this.solid(sx, y + 1) || this.solid(sx, y + h / 2) || this.solid(sx, y + h - 1);
  }

  // Vent column at the given pixel row, forgiving by ~10px either side (-1 if none).
  ventCol(py) {
    const r = Math.floor(py / TILE);
    for (const dx of [0, -10, 10]) {
      const c = Math.floor((this.cx + dx) / TILE);
      if (Level.get(c, r) === T.VENT) return c;
    }
    return -1;
  }
  tileBelowIsVent() { return this.ventCol(this.y + this.h + 1) >= 0; }
  tileAboveIsVent() { return this.ventCol(this.y - 1) >= 0; }
  onVent() { return this.state === 'floor' && this.tileBelowIsVent(); }
  // From the corridor floor: is there a vent in the ceiling straight above?
  ventOverhead() {
    for (let y = this.y - 1; y > this.y - 9 * TILE; y -= TILE) {
      const c = this.ventCol(y);
      if (c >= 0) return c;
      if (Level.solidPx(this.cx, y)) return -1;
    }
    return -1;
  }

  startTransit(dir) {
    const c = this.ventCol(dir < 0 ? this.y - 1 : this.y + this.h + 1);
    const v = Level.ventAt(c);
    if (v) v.open = 1.5;
    Sfx.play('hatch');
    this.passVents = true;
    this.transit = {
      t: 0, dur: 0.32, dir,
      // going down: come out and cling to the ceiling beside the hatch, coiled, ready to drop on whoever walks under
      x0: this.x, y0: this.y, x1: dir < 0 ? c * TILE + 2 : c * TILE + 2 + this.face * 15,
      y1: dir < 0 ? 8 * TILE - this.h : 10 * TILE,
    };
    this.state = 'transit';
    this.vx = this.vy = 0;
  }

  hurt(fromX) {
    if (this.inv > 0) return false;
    this.hp--; this.inv = 0.7; this.hurtT = 0.3;
    FX.shake(0.5); FX.stop(0.09); FX.red = 0.6;
    FX.burst(this.cx, this.cy, { n: 18, col: COL.goo, spd: 3, ang: fromX < this.cx ? 0 : Math.PI, spread: 1.2 });
    Sfx.play('hurt'); Sfx.play('screech');
    if (this.state !== 'transit') {
      this.state = 'air'; this.vx = fromX < this.cx ? 2.5 : -2.5; this.vy = -1.5; this.noStick = 10;
    }
    return true;
  }

  update(dt) {
    this.t += dt;
    this.inv = Math.max(0, this.inv - dt);
    this.hurtT = Math.max(0, this.hurtT - dt);
    this.noStick = Math.max(0, this.noStick - 1);

    if (this.state === 'transit') {
      const tr = this.transit; tr.t += dt;
      const k = Math.min(1, tr.t / tr.dur);
      this.x = lerp(tr.x0, tr.x1, Math.min(1, k * 3));
      this.y = lerp(tr.y0, tr.y1, easeOut(k));
      this.scale = 1 - Math.sin(k * Math.PI) * 0.35;
      if (k >= 1) {
        this.passVents = false; this.scale = 1;
        if (tr.dir < 0) { this.state = 'floor'; } else { this.state = 'ceil'; this.lf = -this.face; this.vy = 0; this.stillT = 0.3; }
        Sfx.play('squish');
      }
      return;
    }
    if (this.state === 'locked') return;

    const ix = (Input.held('right') ? 1 : 0) - (Input.held('left') ? 1 : 0);
    const iy = (Input.held('down') ? 1 : 0) - (Input.held('up') ? 1 : 0);
    const jump = Input.hit('jump');
    const SPD = 1.9, CLIMB = 1.55;
    let moving = 0;

    switch (this.state) {
      case 'floor': {
        this.vy = 0;
        this.vx = approach(this.vx, ix * SPD, 0.35);
        if (ix) { this.face = ix; this.lf = ix; }
        if (jump) { this.state = 'air'; this.vy = -4.4; this.vx = ix * SPD; Sfx.play('squish'); break; }
        if (Input.hit('down') && this.tileBelowIsVent()) { this.startTransit(1); break; }
        if (Input.hit('up')) {
          // W under a ceiling vent: leap straight up into it
          const c = this.ventOverhead();
          if (c >= 0) { this.x = c * TILE + 2; this.state = 'air'; this.vx = 0; this.vy = -8.2; this.ventLeap = true; Sfx.play('squish'); break; }
        }
        if (this.moveX(this.vx) && ix) { this.state = 'wall'; this.side = ix; this.vx = 0; break; }
        if (!this.touching('down')) { this.state = 'air'; this.noStick = 4; }
        moving = Math.abs(this.vx);
        break;
      }
      case 'ceil': {
        this.vy = 0;
        this.vx = approach(this.vx, ix * SPD * 0.85, 0.3);
        if (ix) { this.face = ix; this.lf = -ix; }
        if ((Input.held('up') || this.ventLeap) && this.tileAboveIsVent()) { this.ventLeap = false; this.startTransit(-1); break; }
        this.ventLeap = false;
        if (jump || Input.hit('down')) { this.state = 'air'; this.vy = 0.5; this.noStick = 12; break; }
        if (this.moveX(this.vx) && ix) { this.state = 'wall'; this.side = ix; this.vx = 0; break; }
        if (!this.touching('up')) { this.state = 'air'; this.noStick = 4; }
        moving = Math.abs(this.vx);
        break;
      }
      case 'wall': {
        const s = this.side;
        this.vx = 0;
        this.vy = approach(this.vy, iy * CLIMB, 0.35);
        if (iy) this.lf = s > 0 ? -iy : iy;
        this.face = s;
        if (jump) { this.state = 'air'; this.vx = -s * 2.8; this.vy = -3.2; this.noStick = 10; this.face = -s; Sfx.play('squish'); break; }
        if (ix === -s && !iy) { this.state = 'air'; this.vx = -s * 1.6; this.noStick = 8; break; }
        if (this.moveY(this.vy)) {
          if (this.vy < 0) { this.state = 'ceil'; this.lf = -(-s); this.face = -s; }
          else { this.state = 'floor'; this.face = -s; this.lf = -s; }
          this.vy = 0; break;
        }
        if (!this.touching(s > 0 ? 'right' : 'left')) {
          if (this.vy < 0) { this.state = 'air'; this.vx = s * 1.8; this.vy = -1.6; this.noStick = 6; } // mantle over the top
          else { this.state = 'air'; this.noStick = 6; }
        }
        moving = Math.abs(this.vy);
        break;
      }
      case 'air': {
        this.vy = Math.min(this.vy + 0.24, 6.5);
        this.vx = approach(this.vx, ix * SPD, 0.09);
        if (ix) { this.face = ix; this.lf = ix; }
        if (this.moveX(this.vx) && this.noStick <= 0) { this.state = 'wall'; this.side = Math.sign(this.vx) || this.face; this.vx = 0; this.vy = 0; Sfx.play('squish'); break; }
        if (this.moveY(this.vy)) {
          if (this.vy > 0) {
            if (this.vy > 4) { FX.shake(0.12); }
            this.state = 'floor';
          } else { this.state = 'ceil'; this.lf = -this.face; }
          this.vy = 0; Sfx.play('squish');
        }
        break;
      }
    }

    // perched: still on a ceiling, it coils up, legs gathered, ready to drop
    this.stillT = this.state === 'ceil' && moving < 0.2 ? this.stillT + dt : 0;
    this.perch = approach(this.perch, this.stillT > 0.25 ? 1 : 0, dt * 6);
    this.walk += moving * 0.22;
    if (moving > 0.5) {
      this.stepT -= dt;
      if (this.stepT <= 0) { Sfx.play('squish'); this.stepT = 0.22; }
    }
    this.moving = Math.min(1, moving / SPD);
  }

  rotation() {
    switch (this.state) {
      case 'ceil': return Math.PI;
      case 'wall': return this.side > 0 ? -Math.PI / 2 : Math.PI / 2;
      case 'air': return clamp(this.vx * 0.08, -0.3, 0.3);
      default: return 0;
    }
  }

  draw(ctx, cx, cy, emissive) {
    if (!this.visible) return;
    if (this.inv > 0 && Math.floor(this.inv * 20) % 2 === 0 && !emissive) return;
    ctx.save();
    ctx.translate(Math.round(this.cx - cx), Math.round(this.cy - cy));
    ctx.rotate(this.rotation());
    ctx.translate(0, this.state === 'air' ? 0 : -2.5);   // drawn larger than the hitbox; keep the legs on the surface
    // coiled: squashed against the surface, quivering
    const coil = this.perch, q = coil > 0.5 ? Math.sin(this.t * 40) * 0.4 * coil : 0;
    ctx.translate(q, coil * 1.5);
    ctx.scale(1.4 * this.scale * (1 + 0.15 * coil), 1.4 / this.scale * (1 - 0.25 * coil));
    drawSpore(ctx, this.t, this.moving || 0, this.lf, Math.max(this.mouth, coil * 0.4), this.state === 'air', emissive);
    ctx.restore();
  }
}

// Shared drawing for the spore. Local frame: surface is +y, front is +x (flipped by lf).
function drawSpore(c, t, mv, lf, mouth, airborne, emissive) {
  c.save();
  c.scale(lf, 1);
  if (!emissive) {
    // legs: thin, many-jointed, too many of them
    c.strokeStyle = COL.limb; c.lineWidth = 1.2;
    for (let i = 0; i < 7; i++) {
      const bx = -7 + i * 2.3;
      const ph = t * 16 * (0.3 + mv) + i * 2.1;
      const fx = bx * 1.55 + Math.sin(ph) * 3 * mv;
      const lift = Math.max(0, Math.cos(ph)) * 2.5 * mv;
      const fy = airborne ? 3 + Math.sin(t * 25 + i) * 3 : 6 - lift;
      const kx = (bx + fx) / 2 + (bx < 0 ? -2.5 : 2.5);
      const ky = -4 - lift;
      c.beginPath(); c.moveTo(bx, 1); c.quadraticCurveTo(kx, ky, fx, fy); c.stroke();
    }
    // branching tendrils on the back, always tasting the air
    c.strokeStyle = '#4a3a52'; c.lineWidth = 1;
    for (let i = 0; i < 4; i++) {
      let x = -5 + i * 3, y = -5;
      c.beginPath(); c.moveTo(x, y);
      for (let s = 1; s <= 4; s++) {
        x += Math.sin(t * 3 + i * 2 + s) * 1.5 - 0.7; y -= 2.3;
        c.lineTo(x, y);
        if (s === 2) { c.moveTo(x, y); c.lineTo(x + 3 + Math.sin(t * 4 + i) * 1.4, y - 2.5); c.moveTo(x, y); }
      }
      c.stroke();
    }
  }
  // body: a wobbling sack
  c.beginPath();
  for (let k = 0; k < 18; k++) {
    const a = k / 18 * Math.PI * 2;
    const wob = 1 + 0.1 * Math.sin(t * 5 + k * 1.7) + 0.04 * Math.sin(t * 13 + k);
    const x = Math.cos(a) * 9.5 * wob, y = -1 + Math.sin(a) * 6.2 * wob * (1 + 0.06 * Math.sin(t * 3));
    k ? c.lineTo(x, y) : c.moveTo(x, y);
  }
  c.closePath();
  if (!emissive) {
    c.fillStyle = COL.flesh; c.fill();
    c.save(); c.clip();
    c.fillStyle = COL.fleshLo; c.fillRect(-11, 1.5, 22, 9);
    c.fillStyle = COL.fleshHi; c.fillRect(-7, -7, 11, 2);
    c.fillStyle = '#3a2d44';
    for (let k = 0; k < 5; k++) { c.beginPath(); c.arc(-6 + k * 3, -2 + Math.sin(k * 3) * 2, 1, 0, Math.PI * 2); c.fill(); }
    c.restore();
  }
  // veins (also the emissive pass)
  c.strokeStyle = emissive ? `rgba(${COL.alienRGB},0.55)` : `rgba(${COL.alienRGB},0.9)`;
  c.lineWidth = 0.7;
  c.beginPath();
  c.moveTo(-9, -1); c.quadraticCurveTo(-3, -6, 1, -2); c.quadraticCurveTo(4, 0, 7.5, -3.5);
  c.moveTo(-6, 2.5); c.quadraticCurveTo(-1, -1, 3, 3);
  c.moveTo(-2, -6); c.lineTo(0, -1.5);
  c.stroke();
  // the mouth: a vertical wound full of teeth
  const mo = 1.1 + mouth * 2.6 + Math.sin(t * 7) * 0.3;
  if (!emissive) {
    c.fillStyle = '#1a0306';
    c.beginPath(); c.ellipse(7.5, -1, mo * 0.65 + 0.6, 4, 0, 0, Math.PI * 2); c.fill();
    c.fillStyle = '#5a0a10'; c.fillRect(7.2, -3, 0.8, 4);
    c.fillStyle = '#ece4cc';
    for (let k = -3; k <= 3; k++) {
      c.fillRect(7.5 - mo * 0.65 - 0.3, -1 + k, 1, 0.6);
      c.fillRect(7.5 + mo * 0.65 - 0.5, -1 + k + 0.5, 1, 0.6);
    }
  }
  c.restore();
}
