'use strict';
// Fully synthesized sound: no audio files. Every hit is layered (bass + wet + bone).
const Sfx = (() => {
  let ac = null, master, noiseBuf, droneOn = false;

  function init() {
    if (ac) return;
    ac = new (window.AudioContext || window.webkitAudioContext)();
    const comp = ac.createDynamicsCompressor();
    comp.threshold.value = -14; comp.ratio.value = 6;
    master = ac.createGain(); master.gain.value = 0.8;
    master.connect(comp); comp.connect(ac.destination);
    noiseBuf = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }

  function env(g, t, vol, attack, dur) {
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  }

  function noise(dur, type, freq, q, vol, t0 = 0, attack = 0.003, rate = 1) {
    const t = ac.currentTime + t0;
    const s = ac.createBufferSource(); s.buffer = noiseBuf; s.playbackRate.value = rate;
    const f = ac.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
    const g = ac.createGain(); env(g, t, vol, attack, dur);
    s.connect(f); f.connect(g); g.connect(master);
    s.start(t, Math.random() * 1.5); s.stop(t + dur + 0.05);
    return f;
  }

  function tone(type, f0, f1, dur, vol, t0 = 0, attack = 0.004) {
    const t = ac.currentTime + t0;
    const o = ac.createOscillator(); o.type = type;
    o.frequency.setValueAtTime(f0, t);
    o.frequency.exponentialRampToValueAtTime(Math.max(f1, 1), t + dur);
    const g = ac.createGain(); env(g, t, vol, attack, dur);
    o.connect(g); g.connect(master);
    o.start(t); o.stop(t + dur + 0.05);
    return o;
  }

  const lib = {
    squish() { noise(0.06, 'lowpass', rand(350, 700), 1, 0.05); },
    hatch() { noise(0.1, 'bandpass', 1300, 2, 0.25); [240, 351, 507].forEach(f => tone('square', f, f * 0.96, 0.25, 0.025)); },
    thud() { tone('sine', 120, 32, 0.3, 1); noise(0.14, 'lowpass', 320, 1, 0.6); },
    crunch() {
      for (let i = 0; i < 5; i++) noise(0.035, 'bandpass', rand(1400, 3800), 3, 0.55, i * 0.022);
      tone('sine', 95, 40, 0.16, 0.5);
    },
    wet() {
      const f = noise(0.4, 'lowpass', 900, 7, 0.5);
      f.frequency.setValueAtTime(1100, ac.currentTime);
      f.frequency.exponentialRampToValueAtTime(180, ac.currentTime + 0.4);
    },
    gunshot() {
      noise(0.16, 'highpass', 900, 0.7, 0.9);
      noise(0.3, 'lowpass', 380, 1, 0.8);
      tone('sine', 160, 40, 0.22, 0.7);
    },
    hurt() { noise(0.2, 'bandpass', 800, 2, 0.45); tone('sawtooth', 260, 90, 0.25, 0.18); },
    screech() { // the spore's own shriek
      const o = tone('sawtooth', 900, 2400, 0.25, 0.12);
      tone('square', 1400, 600, 0.3, 0.06, 0.05);
      noise(0.3, 'bandpass', 3000, 5, 0.3);
      return o;
    },
    scream() { // human scream: formant-filtered saw with vibrato
      const t = ac.currentTime;
      const o = ac.createOscillator(); o.type = 'sawtooth';
      o.frequency.setValueAtTime(360, t);
      o.frequency.linearRampToValueAtTime(760, t + 0.15);
      o.frequency.linearRampToValueAtTime(520, t + 0.8);
      o.frequency.linearRampToValueAtTime(260, t + 1.4);
      const vib = ac.createOscillator(); vib.frequency.value = 8;
      const vg = ac.createGain(); vg.gain.value = 30;
      vib.connect(vg); vg.connect(o.frequency);
      const f = ac.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 1150; f.Q.value = 2.5;
      const g = ac.createGain(); env(g, t, 0.4, 0.05, 1.5);
      o.connect(f); f.connect(g); g.connect(master);
      o.start(t); vib.start(t); o.stop(t + 1.6); vib.stop(t + 1.6);
    },
    gurgle() {
      for (let i = 0; i < 6; i++) noise(0.09, 'bandpass', rand(250, 600), 8, 0.35, i * 0.08);
    },
    roar() {
      tone('sawtooth', 95, 42, 1.4, 0.4, 0, 0.08);
      tone('square', 62, 30, 1.4, 0.25, 0, 0.08);
      tone('sawtooth', 190, 130, 1.0, 0.12, 0.05, 0.1);
      noise(1.3, 'lowpass', 700, 3, 0.6, 0, 0.08);
    },
    alarm() {
      for (let i = 0; i < 4; i++) {
        tone('square', 640, 630, 0.22, 0.06, i * 0.5);
        tone('square', 470, 465, 0.22, 0.06, i * 0.5 + 0.25);
      }
    },
    radio() { noise(0.09, 'bandpass', 2600, 4, 0.1); tone('sine', 1750, 1750, 0.05, 0.025, 0.09); },
    heartbeat() { tone('sine', 62, 38, 0.14, 0.8); tone('sine', 56, 36, 0.14, 0.6, 0.2); },
    step() { noise(0.05, 'lowpass', 260, 1, 0.1); },
    drip() { tone('sine', rand(1400, 2200), 600, 0.06, 0.03); },
    crack() { noise(0.05, 'highpass', 2500, 1, 0.5); tone('square', 120, 60, 0.06, 0.15); },
    // --- host combat ---
    whoosh() { const f = noise(0.16, 'bandpass', 600, 1.5, 0.25, 0, 0.03); f.frequency.exponentialRampToValueAtTime(2400, ac.currentTime + 0.14); },
    whooshHeavy() { const f = noise(0.3, 'bandpass', 300, 1.2, 0.45, 0, 0.06); f.frequency.exponentialRampToValueAtTime(1400, ac.currentTime + 0.25); tone('sine', 80, 50, 0.25, 0.3, 0, 0.05); },
    hitLight() { tone('sine', 140, 45, 0.16, 0.9); noise(0.07, 'lowpass', 900, 1, 0.6); noise(0.05, 'bandpass', 2800, 2, 0.35, 0.01); lib.squelch(0.3); },
    hitHeavy() { tone('sine', 110, 30, 0.38, 1); tone('square', 70, 30, 0.2, 0.25); noise(0.2, 'lowpass', 500, 1, 0.8); lib.crunch(); lib.squelch(0.6); },
    squelch(v = 0.4) { const f = noise(0.22, 'lowpass', 1400, 9, v, 0.02); f.frequency.exponentialRampToValueAtTime(200, ac.currentTime + 0.22); },
    splat() { tone('sine', 90, 35, 0.3, 0.9); noise(0.25, 'lowpass', 700, 2, 0.7); lib.squelch(0.5); },
    gush() { for (let i = 0; i < 8; i++) noise(0.12, 'lowpass', rand(500, 1100), 4, 0.3, i * 0.09); },
    bone() { for (let i = 0; i < 3; i++) { noise(0.03, 'highpass', 3000, 1, 0.7, i * 0.03); tone('square', 200, 80, 0.05, 0.12, i * 0.03); } },
    blunt() { tone('sine', 180, 60, 0.15, 0.7); noise(0.08, 'bandpass', 1200, 2, 0.5); },
    bark() { tone('square', 520, 260, 0.09, 0.16, 0, 0.005); noise(0.08, 'bandpass', 900, 2, 0.3); tone('square', 480, 240, 0.09, 0.14, 0.16, 0.005); noise(0.08, 'bandpass', 900, 2, 0.26, 0.16); },
    growl() { tone('sawtooth', 70, 60, 0.6, 0.1, 0, 0.08); noise(0.6, 'lowpass', 260, 4, 0.2, 0, 0.1); },
    grunt() { tone('sawtooth', 110, 70, 0.22, 0.18, 0, 0.02); noise(0.2, 'lowpass', 500, 3, 0.25); },
    feed() { lib.squelch(0.5); lib.gurgle(); for (let i = 0; i < 3; i++) noise(0.04, 'bandpass', rand(1500, 3000), 3, 0.4, 0.15 + i * 0.12); },
    doorOpen() { tone('sawtooth', 55, 70, 1.6, 0.12, 0, 0.2); noise(1.6, 'lowpass', 400, 2, 0.25, 0, 0.2); tone('square', 900, 900, 0.08, 0.04); },
    doorSlam() { tone('sine', 70, 25, 0.6, 1); noise(0.5, 'lowpass', 600, 1, 0.9); [180, 263, 377].forEach(f => tone('square', f, f * 0.97, 0.6, 0.03)); },
    gunDrop() { [900, 1340, 2010].forEach((f, i) => tone('triangle', f, f, 0.12, 0.05, i * 0.07)); },
    charge() { tone('sawtooth', 60, 140, 0.6, 0.08, 0, 0.1); },
    // --- choir / abomination / late game ---
    whip() { noise(0.05, 'highpass', 3000, 1, 0.6); const f = noise(0.18, 'bandpass', 500, 2, 0.4); f.frequency.exponentialRampToValueAtTime(3000, ac.currentTime + 0.12); lib.squelch(0.3); },
    rip() { for (let i = 0; i < 4; i++) noise(0.06, 'bandpass', rand(900, 2200), 4, 0.45, i * 0.04); tone('square', 300, 90, 0.2, 0.12); },
    clang() { [523, 787, 1240, 1890].forEach(f => tone('triangle', f * rand(0.97, 1.03), f * 0.98, 0.35, 0.09)); noise(0.06, 'highpass', 2500, 1, 0.4); },
    choirScream() { // many throats at once
      const t = ac.currentTime;
      [210, 290, 370, 455, 610].forEach((f0, i) => {
        const o = ac.createOscillator(); o.type = 'sawtooth';
        o.frequency.setValueAtTime(f0, t); o.frequency.linearRampToValueAtTime(f0 * 1.6, t + 0.2); o.frequency.linearRampToValueAtTime(f0 * 0.7, t + 1.1);
        const bp = ac.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 900 + i * 350; bp.Q.value = 3;
        const g = ac.createGain(); env(g, t, 0.16, 0.03, 1.2);
        o.connect(bp); bp.connect(g); g.connect(master); o.start(t); o.stop(t + 1.3);
      });
      noise(1.1, 'bandpass', 2400, 1, 0.4, 0, 0.03);
      tone('sine', 70, 30, 0.8, 0.8);
    },
    whisper() { noise(0.6, 'bandpass', rand(2500, 5000), 6, 0.08, 0, 0.2); },
    flame() { noise(0.35, 'lowpass', 900, 0.8, 0.35, 0, 0.02); noise(0.3, 'bandpass', 300, 1, 0.3); },
    ignite() { noise(0.25, 'highpass', 1800, 1, 0.25, 0, 0.05); },
    explode() { tone('sine', 90, 20, 1.0, 1); noise(1.2, 'lowpass', 600, 0.7, 1, 0, 0.005); noise(0.4, 'highpass', 1500, 0.7, 0.5); },
    shred() { for (let i = 0; i < 10; i++) { noise(0.04, 'bandpass', rand(600, 2600), 3, 0.5, i * 0.05); } lib.gush(); tone('sawtooth', 80, 60, 0.6, 0.2); },
    fan() { tone('sawtooth', 48, 48, 0.4, 0.05, 0, 0.1); noise(0.4, 'lowpass', 300, 2, 0.08, 0, 0.1); },
    slam() { tone('sine', 70, 18, 0.9, 1); noise(0.7, 'lowpass', 400, 1, 1, 0, 0.004); lib.crunch(); },
    quake() { noise(2.2, 'lowpass', 120, 1, 0.9, 0, 0.3); tone('sine', 40, 25, 2.2, 0.6, 0, 0.3); },
    glass() { for (let i = 0; i < 7; i++) tone('triangle', rand(2500, 6000), rand(2000, 5000), 0.18, 0.06, i * 0.03); noise(0.3, 'highpass', 4000, 1, 0.4); },
    hum() { tone('sine', 110, 112, 1.2, 0.08, 0, 0.3); tone('sine', 166, 165, 1.2, 0.05, 0, 0.3); },
    heartBig() { tone('sine', 50, 28, 0.25, 1); tone('sine', 46, 26, 0.25, 0.8, 0.22); noise(0.12, 'lowpass', 200, 1, 0.5); },
    saw() { const o = tone('sawtooth', 180, 520, 0.6, 0.12, 0, 0.05); noise(0.6, 'bandpass', 2600, 3, 0.2, 0, 0.05); return o; },
    sawHit() { lib.hitHeavy(); for (let i = 0; i < 6; i++) noise(0.05, 'bandpass', rand(2000, 4000), 4, 0.35, i * 0.04); },
    shotgun() { noise(0.25, 'highpass', 600, 0.7, 1); noise(0.45, 'lowpass', 300, 1, 1); tone('sine', 120, 30, 0.35, 0.9); },
    servo() { tone('square', 140, 90, 0.18, 0.05); noise(0.15, 'bandpass', 1800, 6, 0.08); },
    stomp() { tone('sine', 60, 25, 0.35, 0.8); noise(0.2, 'lowpass', 300, 1, 0.6); [130, 190].forEach(f => tone('square', f, f, 0.15, 0.03)); },
    bang() { noise(0.4, 'highpass', 1000, 0.7, 1); tone('sine', 3800, 3700, 2.4, 0.06, 0.05, 0.01); tone('sine', 80, 30, 0.4, 0.8); },
    tink() { tone('triangle', 2400, 2300, 0.08, 0.08); },
    zip() { const f = noise(0.5, 'bandpass', 800, 3, 0.2); f.frequency.exponentialRampToValueAtTime(2000, ac.currentTime + 0.5); },
    launch() { noise(5, 'lowpass', 300, 0.8, 0.9, 0, 1.2); tone('sawtooth', 40, 90, 5, 0.25, 0, 1.2); tone('sine', 30, 60, 5, 0.6, 0, 1); },
    swallow() { lib.squelch(0.7); lib.gurgle(); tone('sine', 120, 40, 0.5, 0.5, 0.1); },
  };

  function play(name) { if (!ac) return; try { lib[name](); } catch (e) { /* audio is best-effort */ } }

  function startDrone() {
    if (!ac || droneOn) return;
    droneOn = true;
    const f = ac.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 120;
    const g = ac.createGain(); g.gain.value = 0.08;
    [41, 41.7, 61.5].forEach(fr => {
      const o = ac.createOscillator(); o.type = 'sawtooth'; o.frequency.value = fr;
      o.connect(f); o.start();
    });
    f.connect(g); g.connect(master);
    const s = ac.createBufferSource(); s.buffer = noiseBuf; s.loop = true;
    const nf = ac.createBiquadFilter(); nf.type = 'lowpass'; nf.frequency.value = 200;
    const ng = ac.createGain(); ng.gain.value = 0.05;
    s.connect(nf); nf.connect(ng); ng.connect(master); s.start();
  }

  return { init, play, startDrone };
})();
