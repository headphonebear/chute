// ╔════════════════════════════════════════════════════════════════════════════╗
// ║ Arcade input layer — keyboard + gamepads → ACTIONS per player             ║
// ║                                                                            ║
// ║ WHY a layer: a game should never ask "is the W key down?" or "is button 0  ║
// ║ pressed?". It asks "does player 1 want LEFT?". This file is the only place ║
// ║ that knows keys and buttons. Benefits:                                     ║
// ║   - the same game runs on the PC (keyboard) and the Xbox (controllers)     ║
// ║   - remapping keys = editing one table here, not every game                ║
// ║   - every Arcade machine gets it for free                                  ║
// ║                                                                            ║
// ║ Actions: left right up down  a b x y  lb rb  start select                  ║
// ║ Per player there is also a smooth stick value (-1..1) for analog moves,    ║
// ║ and a second one, "look", for the camera (right stick).                    ║
// ╚════════════════════════════════════════════════════════════════════════════╝

export const ACTIONS = ['left', 'right', 'up', 'down', 'a', 'b', 'x', 'y', 'lb', 'rb', 'start', 'select'];

// Keyboard: two players share one keyboard, elbow to elbow.
// Uses KeyboardEvent.code (the physical key), so QWERTZ vs QWERTY doesn't matter.
export const KEYMAP = {
  1: { KeyA: 'left', KeyD: 'right', KeyW: 'up', KeyS: 'down',
       KeyF: 'a', Space: 'a', KeyG: 'b', KeyR: 'x', KeyT: 'y', KeyQ: 'lb', KeyE: 'rb',
       Escape: 'start', Tab: 'select' },
  2: { ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down',
       Enter: 'a', ShiftRight: 'b', Period: 'x', Comma: 'y',
       KeyK: 'lb', KeyL: 'rb', Backspace: 'start' },
};

// Keys for the camera, as [x, y] of the look stick. KeyZ is the key labelled Y on a
// German keyboard. One set is enough: both players look into the same screen.
const LOOK_KEYS = { KeyQ: [-1, 0], KeyE: [1, 0], KeyK: [-1, 0], KeyL: [1, 0],
                    KeyZ: [0, -1], KeyX: [0, 1] };

// Gamepad: the browser's "standard" mapping (Xbox layout). Button index → action.
const PAD_BUTTONS = { 0: 'a', 1: 'b', 2: 'x', 3: 'y', 4: 'lb', 5: 'rb',
                      8: 'select', 9: 'start', 12: 'up', 13: 'down', 14: 'left', 15: 'right' };
const DEADZONE = 0.25;   // sticks never rest at exactly 0; ignore small drift
const STICK_AS_DPAD = 0.5; // how far the stick must go to count as left/right/up/down

// Holding a direction: one move at once, then a short wait, then a steady run.
const REPEAT_WAIT = 220, REPEAT_EVERY = 90; // milliseconds

// A game may bring its own keys: createInput({ 1: {...}, 2: {...} })
export function createInput(keymap = KEYMAP) {
  const isMapped = (code) => code in keymap[1] || code in keymap[2] || code in LOOK_KEYS;

  const keysDown = new Set();
  // Keys that went down since the last frame. WHY: a quick tap can go down AND up
  // between two frames. Without this list the game would never see it.
  const tapped = new Set();
  // Fingers (see touch.js), for player 1: buttons held on the screen, buttons tapped
  // since the last frame, and single steps still to be made.
  const touch = { down: new Set(), tapped: new Set(), steps: {} };
  // Player → { held:Set, prev:Set, stick:{x,y}, sources:[] }
  const players = { 1: blank(), 2: blank() };

  window.addEventListener('keydown', e => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;  // Ctrl+R etc. belong to the browser
    if (isMapped(e.code)) e.preventDefault();   // no scrolling/tab-jumping while playing
    keysDown.add(e.code);
    if (!e.repeat) tapped.add(e.code);
  });
  window.addEventListener('keyup', e => keysDown.delete(e.code));
  window.addEventListener('blur', () => { keysDown.clear(); touch.down.clear(); });  // avoid "stuck" keys after alt-tab

  // Call once per frame, BEFORE the game reads anything.
  function update() {
    const now = performance.now();
    for (const n of [1, 2]) {
      const p = players[n];
      p.prev = p.held;
      p.held = new Set();
      p.stick = { x: 0, y: 0 };
      p.look = { x: 0, y: 0 };
      p.sources = [];

      // Keyboard
      let kb = false;
      for (const [code, action] of Object.entries(keymap[n])) {
        if (keysDown.has(code) || tapped.has(code)) { p.held.add(action); kb = true; }
      }
      if (kb) p.sources.push('Tastatur');
      // Keyboard directions also feed the stick, so analog-style games work with keys too.
      p.stick.x += (p.held.has('right') ? 1 : 0) - (p.held.has('left') ? 1 : 0);
      p.stick.y += (p.held.has('down') ? 1 : 0) - (p.held.has('up') ? 1 : 0);
    }

    for (const [code, [x, y]] of Object.entries(LOOK_KEYS)) {
      if (keysDown.has(code)) { players[1].look.x += x; players[1].look.y += y; }
    }
    tapped.clear();
    for (const action of [...touch.down, ...touch.tapped]) players[1].held.add(action);
    touch.tapped.clear();

    // Gamepads: the n-th connected pad belongs to player n.
    const pads = navigator.getGamepads ? Array.from(navigator.getGamepads()).filter(Boolean) : [];
    pads.slice(0, 2).forEach((pad, i) => {
      const p = players[i + 1];
      let used = false;
      for (const [idx, action] of Object.entries(PAD_BUTTONS)) {
        if (pad.buttons[idx]?.pressed) { p.held.add(action); used = true; }
      }
      const sx = dead(pad.axes[0] ?? 0), sy = dead(pad.axes[1] ?? 0);
      if (sx || sy) used = true;
      p.stick.x += sx; p.stick.y += sy;
      p.look.x += dead(pad.axes[2] ?? 0); p.look.y += dead(pad.axes[3] ?? 0);
      if (sx <= -STICK_AS_DPAD) p.held.add('left');
      if (sx >=  STICK_AS_DPAD) p.held.add('right');
      if (sy <= -STICK_AS_DPAD) p.held.add('up');
      if (sy >=  STICK_AS_DPAD) p.held.add('down');
      p.sources.push(`Controller #${pad.index}` + (used ? '' : ' (bereit)'));
    });

    for (const n of [1, 2]) {
      const p = players[n];
      for (const s of [p.stick, p.look]) { s.x = clamp(s.x); s.y = clamp(s.y); }
      // Work out which held actions fire in this frame (see pulse below).
      p.pulses = new Set();
      for (const action of p.held) {
        if (!p.prev.has(action)) { p.pulses.add(action); p.nextPulse[action] = now + REPEAT_WAIT; }
        else if (now >= p.nextPulse[action]) { p.pulses.add(action); p.nextPulse[action] = now + REPEAT_EVERY; }
      }
    }
    for (const [action, count] of Object.entries(touch.steps)) {
      if (count > 0) { players[1].pulses.add(action); touch.steps[action]--; }  // one per frame
    }
  }

  return {
    update,
    // true while the action is held down
    held: (player, action) => players[player].held.has(action),
    // true only in the ONE frame the action went down (menus, rotate-once, etc.)
    pressed: (player, action) => players[player].held.has(action) && !players[player].prev.has(action),
    // like pressed, but keeps firing while held (moving a piece several cells)
    pulse: (player, action) => players[player].pulses.has(action),
    // smooth direction, x/y in -1..1 (keyboard gives -1/0/1, stick anything in between)
    stick: (player) => ({ ...players[player].stick }),
    // the camera stick, same range
    look: (player) => ({ ...players[player].look }),
    // from the touch layer: a button on the screen goes down / up ...
    hold(action, on) {
      if (on) { touch.down.add(action); touch.tapped.add(action); } else touch.down.delete(action);
    },
    // ... a button is tapped once, or the piece shall move by one cell
    tap(action) { touch.tapped.add(action); },
    step(action) { touch.steps[action] = (touch.steps[action] ?? 0) + 1; },
    // for on-screen debugging: what is player n doing, and from where?
    debug: (player) => ({ actions: [...players[player].held], sources: players[player].sources }),
  };
}

function blank() {
  return { held: new Set(), prev: new Set(), pulses: new Set(), nextPulse: {},
           stick: { x: 0, y: 0 }, look: { x: 0, y: 0 }, sources: [] };
}
function dead(v) { return Math.abs(v) < DEADZONE ? 0 : v; }
function clamp(v) { return Math.max(-1, Math.min(1, v)); }
