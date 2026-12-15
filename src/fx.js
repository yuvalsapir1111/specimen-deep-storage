'use strict';
// Game feel: hitstop, trauma-based screen shake, flashes, particles that stain the world.
const FX = {
  trauma: 0, hitstop: 0, red: 0, white: 0, ca: 0, zoom: 0, zoomTarget: 0, alarmT: 0, blind: 0,
  rings: [],
  parts: [], flashes: [], tracers: [],

  reset() { this.trauma = this.hitstop = this.red = this.white = this.ca = this.zoom = this.zoomTarget = this.alarmT = this.blind = 0; this.parts.length = 0; this.flashes.length = 0; this.tracers.length = 0; this.emitters.length = 0; this.rings.length = 0; },
  shake(a) { this.trauma = Math.min(1, this.trauma + a); },
  stop(s) { this.hitstop = Math.max(this.hitstop, s); },
  flash(x, y, r, i, col, t) { this.flashes.push({ x, y, r, i, col, t, max: t }); },

  // Spray of particles. ang = direction (radians), spread = cone width.
  burst(x, y, o) {
    const n = o.n || 10;
    for (let k = 0; k < n; k++) {
      const a = (o.ang ?? -Math.PI / 2) + rand(-1, 1) * (o.spread ?? Math.PI);
      const s = rand(0.3, 1) * (o.spd || 3);
      this.parts.push({
        x: x + rand(-2, 2), y: y + rand(-2, 2),
        vx: Math.cos(a) * s, vy: Math.sin(a) * s,
        g: o.g ?? 0.18, life: rand(0.8, 1.6) * (o.life || 1.5),
        col: pick(o.col), size: o.size ? randi(o.size[0], o.size[1]) : 1,
        stain: o.stain !== false, wall: o.wall ?? 0.015, kind: o.kind || 'blood', bounce: o.bounce || 0,
      });
    }
  },

  emitters: [],
  // A continuous spray, e.g. an arterial fountain from a neck. follow = object with x,y getter.
  fountain(follow, dur, ang, rate = 0.6) { this.emitters.push({ follow, t: dur, ang, rate }); },

  // Big directional splat stamped straight onto the wall decals (wall slams, executions).
  splat(x, y, dir, size = 1) {
    const c = Level.dctx;
    for (let i = 0; i < 40 * size; i++) {
      const d = Math.random() ** 1.6 * 26 * size, a = rand(-1.2, 1.2) + (dir > 0 ? 0 : Math.PI);
      c.fillStyle = pick(COL.blood);
      const px = Math.round(x + Math.cos(a) * d * 0.6), py = Math.round(y + Math.sin(a) * d);
      const s = randi(1, 3);
      c.fillRect(px, py, s, s);
      if (Math.random() < 0.25) { c.globalAlpha = 0.8; c.fillRect(px, py, 1, randi(4, 18)); c.globalAlpha = 1; }
    }
  },

  // Fire: rising, short-lived, glows (drawn additively), never stains.
  fire(x, y, o = {}) {
    const n = o.n || 6;
    for (let k = 0; k < n; k++) {
      const a = (o.ang ?? -Math.PI / 2) + rand(-1, 1) * (o.spread ?? 0.6);
      const s = rand(0.5, 1) * (o.spd || 2);
      this.parts.push({ x: x + rand(-2, 2), y: y + rand(-2, 2), vx: Math.cos(a) * s, vy: Math.sin(a) * s, g: -0.05, life: rand(0.25, 0.55) * (o.life || 1), max: 0.55 * (o.life || 1), col: '#ffb040', size: randi(1, 3), stain: false, wall: 0, kind: 'fire', bounce: 0 });
    }
  },
  // Expanding shockwave ring (scream, slam, explosions).
  ring(x, y, r, col, dur = 0.45, w = 3) { this.rings.push({ x, y, r, col, dur, w, t: 0 }); },
  // A flying chunk drawn specially (shield, torso half, armor plate, gun).
  chunk(x, y, vx, vy, hk, o = {}) {
    this.parts.push({ x, y, vx, vy, g: 0.22, life: o.life || 30, col: '#5e0a0c', size: 4, stain: false, wall: 0, kind: 'head', bounce: 3, rot: 0, hk, rest: false, face: o.face || 1 });
  },

  // Severed head: a heavy particle drawn specially.
  head(x, y, vx, vy, kind) {
    this.parts.push({ x, y, vx, vy, g: 0.22, life: 30, col: '#5e0a0c', size: 4, stain: false, wall: 0, kind: 'head', bounce: 3, rot: 0, hk: kind, rest: false });
  },

  update(dt) {
    for (const em of this.emitters) {
      em.t -= dt;
      if (Math.random() < em.rate) this.burst(em.follow.x, em.follow.y, { n: 2, col: COL.blood, spd: rand(2.5, 4.5), ang: em.ang, spread: 0.25, wall: 0.01 });
    }
    this.emitters = this.emitters.filter(e => e.t > 0);
    this.trauma = Math.max(0, this.trauma - dt * 1.4);
    this.red = Math.max(0, this.red - dt * 1.8);
    this.white = Math.max(0, this.white - dt * 4);
    this.ca = Math.max(0, this.ca - dt * 1.5);
    this.zoom = lerp(this.zoom, this.zoomTarget, 0.06);
    this.alarmT = Math.max(0, this.alarmT - dt);
    this.blind = Math.max(0, this.blind - dt * 0.7);
    for (const r of this.rings) r.t += dt;
    this.rings = this.rings.filter(r => r.t < r.dur);
    for (const f of this.flashes) f.t -= dt;
    this.flashes = this.flashes.filter(f => f.t > 0);
    for (const t of this.tracers) t.t -= dt;
    this.tracers = this.tracers.filter(t => t.t > 0);

    const dctx = Level.dctx;
    for (const p of this.parts) {
      if (p.kind === 'head') { this.updateHead(p, dctx); continue; }
      if (p.kind === 'fire') {
        p.vx *= 0.96; p.vy = p.vy * 0.96 + p.g; p.life -= dt;
        p.x += p.vx; p.y += p.vy;
        if (Level.solidPx(p.x, p.y)) { p.vx *= -0.3; p.vy = -Math.abs(p.vy) * 0.5; }
        const k = p.life / p.max;
        p.col = k > 0.75 ? '#fff0b0' : k > 0.5 ? '#ffc050' : k > 0.25 ? '#ff6a20' : '#7a2a14';
        continue;
      }
      p.vy = Math.min(p.vy + p.g, 7);
      const nx = p.x + p.vx, ny = p.y + p.vy;
      p.life -= dt;
      if (Level.solidPx(nx, ny)) {
        if (p.bounce > 0 && Math.abs(p.vy) > 1) { p.vy *= -0.35; p.vx *= 0.6; p.bounce--; continue; }
        if (p.stain) this.stamp(dctx, p, nx, ny, Level.solidPx(nx, p.y));
        p.life = 0; continue;
      }
      p.x = nx; p.y = ny;
      // Some droplets spatter onto the back wall mid-flight.
      if (p.stain && Math.random() < p.wall) { this.stamp(dctx, p, p.x, p.y, false, true); p.life = 0; }
    }
    this.parts = this.parts.filter(p => p.life > 0);
    // caps (TUNE): big fights used to pile up thousands of particles and light flashes
    if (this.parts.length > TUNE.maxParticles) this.parts.splice(0, this.parts.length - TUNE.maxParticles);
    if (this.flashes.length > TUNE.maxLightFlashes) this.flashes.splice(0, this.flashes.length - TUNE.maxLightFlashes);
  },

  updateHead(p, dctx) {
    if (p.rest) return;
    p.vy = Math.min(p.vy + p.g, 7);
    p.rot += p.vx * 0.15;
    if (Math.random() < 0.5) { dctx.fillStyle = pick(COL.blood); dctx.fillRect(Math.round(p.x), Math.round(p.y + 2), 1, 1); }
    if (Level.solidPx(p.x + p.vx, p.y)) { p.vx *= -0.4; Sfx.play('blunt'); this.stamp(dctx, { col: COL.blood[1], size: 3, kind: 'blood' }, p.x, p.y, true); }
    else p.x += p.vx;
    if (Level.solidPx(p.x, p.y + p.vy + 3)) {
      if (Math.abs(p.vy) > 1.2) { p.vy *= -0.4; p.vx *= 0.6; Sfx.play('blunt'); this.stamp(dctx, { col: COL.blood[0], size: 3, kind: 'blood' }, p.x, p.y + 4, false); }
      else { p.vy = 0; p.vx *= 0.7; if (Math.abs(p.vx) < 0.1) p.rest = true; }
    } else p.y += p.vy;
  },

  stamp(c, p, x, y, sideHit, backWall) {
    c.fillStyle = p.col;
    const s = p.size + (backWall ? randi(0, 1) : 0);
    c.fillRect(Math.round(x - s / 2), Math.round(y - s / 2), s, s);
    // Runs: blood that lands on walls or the back wall drips down.
    if ((sideHit || backWall) && Math.random() < 0.5) {
      c.globalAlpha = 0.75;
      c.fillRect(Math.round(x), Math.round(y), 1, randi(2, 9));
      c.globalAlpha = 1;
    }
    if (p.kind === 'gib' && !backWall) { c.fillRect(Math.round(x - 2), Math.round(y), 4, 1); }
  },

  shakeOffset(time) {
    const s = this.trauma * this.trauma * 9;
    return {
      x: s * (Math.sin(time * 71.3) * 0.6 + Math.sin(time * 37.1 + 1) * 0.4),
      y: s * (Math.sin(time * 53.7 + 2) * 0.6 + Math.sin(time * 91.9) * 0.4),
    };
  },

  drawParticles(ctx, cx, cy) {
    for (const p of this.parts) {
      if (p.kind === 'fire') continue; // drawn in the glow pass
      if (p.kind === 'head') {
        ctx.save(); ctx.translate(Math.round(p.x - cx), Math.round(p.y - cy)); ctx.rotate(p.rot);
        if (this.drawChunk(ctx, p)) { ctx.restore(); continue; }
        if (p.hk === 'agent' || p.hk === 'tech') { ctx.fillStyle = '#c9a184'; ctx.fillRect(-3, -3, 6, 6); ctx.fillStyle = p.hk === 'tech' ? '#4f8a86' : '#2a1d14'; ctx.fillRect(-3, -4, 6, 2); }
        else if (p.hk === 'flamer') { ctx.fillStyle = '#b8952a'; ctx.fillRect(-4, -4, 8, 7); ctx.fillStyle = '#1a2a2a'; ctx.fillRect(0, -2, 4, 3); }
        else { ctx.fillStyle = '#33363a'; ctx.fillRect(-3, -3, 6, 6); ctx.fillStyle = '#262b30'; ctx.fillRect(-4, -5, 8, 4); ctx.fillStyle = '#050505'; ctx.fillRect(0, -1, 3, 2); }
        ctx.fillStyle = '#7a0d0d'; ctx.fillRect(-3, 3, 6, 2); ctx.fillStyle = '#e6dcc4'; ctx.fillRect(-1, 3, 2, 1);
        ctx.restore();
        continue;
      }
      ctx.fillStyle = p.col;
      ctx.fillRect(Math.round(p.x - cx - p.size / 2), Math.round(p.y - cy - p.size / 2), p.size, p.size);
    }
  },

  // Non-head chunks. Returns true if it drew something.
  drawChunk(c, p) {
    const R = (x, y, w, h, col) => { c.fillStyle = col; c.fillRect(x, y, w, h); };
    switch (p.hk) {
      case 'shield': R(-5, -14, 10, 28, 'rgba(150,180,200,0.6)'); R(-5, -14, 10, 2, '#111'); R(-5, 12, 10, 2, '#111'); R(-1, -6, 2, 12, 'rgba(255,255,255,0.4)'); return true;
      case 'gun': R(-8, -1, 16, 3, '#0c0d0e'); R(-2, 2, 2, 3, '#0c0d0e'); return true;
      case 'torso': R(-5, -10, 10, 14, p.face === 2 ? '#14161a' : '#2d333a'); R(-4, 4, 8, 3, '#7a0d0d'); R(-2, 5, 4, 2, '#e6dcc4'); R(-3, -16, 6, 6, '#33363a'); return true;
      case 'plate': R(-9, -6, 18, 12, '#4a5058'); R(-9, -6, 18, 2, '#6a727c'); for (let k = -8; k < 8; k += 6) R(k, 2, 3, 3, '#c9a42a'); return true;
      case 'glass': R(-2, -1, 4, 2, 'rgba(190,240,255,0.6)'); return true;
      case 'heart': R(-4, -4, 8, 8, '#7a1418'); R(-2, -5, 3, 2, '#b6ff3a'); return true;
    }
    return false;
  },

  // Additive pass: fire particles and shockwave rings.
  drawGlow(ctx, cx, cy) {
    for (const p of this.parts) {
      if (p.kind !== 'fire') continue;
      const s = p.size + 2;
      ctx.fillStyle = p.col;
      ctx.fillRect(Math.round(p.x - cx - s / 2), Math.round(p.y - cy - s / 2), s, s);
    }
    for (const r of this.rings) {
      const k = r.t / r.dur;
      ctx.strokeStyle = `rgba(${r.col},${0.8 * (1 - k)})`; ctx.lineWidth = r.w * (1 - k) + 0.5;
      ctx.beginPath(); ctx.ellipse(r.x - cx, r.y - cy, r.r * easeOut(k), r.r * easeOut(k) * 0.55, 0, 0, Math.PI * 2); ctx.stroke();
    }
  },
};
