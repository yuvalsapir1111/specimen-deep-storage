'use strict';
// Keyboard + mouse input. "hit" = pressed since the last simulation step.
// "take" = pressed within the last few steps (a short buffer so a press made during an animation isn't lost),
// and consumes the press.
const Input = (() => {
  const down = new Set(), pressed = new Set(), age = new Map();
  const map = {
    left: ['KeyA', 'ArrowLeft'], right: ['KeyD', 'ArrowRight'],
    up: ['KeyW', 'ArrowUp'], down: ['KeyS', 'ArrowDown'],
    // v0.4 layout (playtests: the old 4-cluster layout confused every tester):
    //   WASD move, Space leap, left click light, right click heavy, Shift dodge, E take/feed, Q special.
    // J / K / H / L stay as silent aliases for anyone used to them, but no prompt shows them any more.
    jump: ['Space'], hunt: ['KeyE', 'KeyL'], restart: ['KeyR'], controls: ['Tab'],
    light: ['Mouse0', 'KeyJ'], heavy: ['Mouse2', 'KeyK'], dodge: ['ShiftLeft', 'ShiftRight'], ability: ['KeyQ', 'KeyH'],
  };
  const BUFFER = 9; // steps (0.15s)
  // double-tap a direction to dodge that way: second press within TAP steps of the first
  const TAP = 15;
  let step = 0, lastTap = { dir: 0, step: -99 }, dodgeTap = { dir: 0, age: 99 };
  const tapDir = code => map.left.includes(code) ? -1 : map.right.includes(code) ? 1 : 0;
  let any = false;
  const pressT = new Map();   // code -> time of its last press (ms), for prompts that teach once
  const press = code => {
    if (!down.has(code)) {
      pressT.set(code, performance.now());
      pressed.add(code); age.set(code, 0);
      const d = tapDir(code);
      if (d) {
        if (lastTap.dir === d && step - lastTap.step <= TAP) { dodgeTap = { dir: d, age: 0 }; lastTap = { dir: 0, step: -99 }; }
        else lastTap = { dir: d, step };
      }
    }
    down.add(code); any = true;
  };
  addEventListener('keydown', e => {
    if (e.code === 'Space' || e.code === 'Tab' || e.code.startsWith('Arrow')) e.preventDefault();
    press(e.code);
  });
  addEventListener('keyup', e => down.delete(e.code));
  addEventListener('mousedown', e => { if (e.button === 0 || e.button === 2) { e.preventDefault(); press('Mouse' + e.button); } });
  addEventListener('mouseup', e => down.delete('Mouse' + e.button));
  addEventListener('contextmenu', e => e.preventDefault());
  addEventListener('blur', () => down.clear());
  return {
    held: a => map[a].some(c => down.has(c)),
    hit: a => map[a].some(c => pressed.has(c)),
    take(a) {
      if (!map[a].some(c => age.has(c))) return false;
      map[a].forEach(c => { age.delete(c); pressed.delete(c); });
      return true;
    },
    // -1 / 1 if a direction was just double-tapped (buffered briefly), consuming it; 0 otherwise
    takeDodgeTap() { if (!TUNE.doubleTapDodge) return 0; if (dodgeTap.dir && dodgeTap.age <= BUFFER) { const d = dodgeTap.dir; dodgeTap = { dir: 0, age: 99 }; return d; } return 0; },
    anyHit: () => any,
    // was this action pressed in the last `ms` milliseconds? (does not consume anything)
    recent: (a, ms) => map[a].some(c => performance.now() - (pressT.get(c) || -1e9) < ms),
    consume(a) { map[a].forEach(c => { pressed.delete(c); age.delete(c); }); },
    endStep() {
      pressed.clear(); any = false; step++; dodgeTap.age++;
      for (const [c, n] of age) { if (n >= BUFFER) age.delete(c); else age.set(c, n + 1); }
    },
  };
})();
