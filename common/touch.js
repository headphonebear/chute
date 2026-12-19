// ╔════════════════════════════════════════════════════════════════════════════╗
// ║ Arcade touch layer — fingers → ACTIONS, the third source next to keyboard  ║
// ║ and gamepad                                                                ║
// ║                                                                            ║
// ║   one finger, dragging    slide, cell by cell; the piece follows the finger║
// ║   two fingers, dragging   look around                                      ║
// ║   a short tap             "go on" (the game decides what that means)       ║
// ║   on-screen buttons       <button data-action="a"> holds action "a"        ║
// ╚════════════════════════════════════════════════════════════════════════════╝

const STEP_AT = 0.7;   // part of a cell the finger has to travel before the piece moves
const TAP_PIXELS = 10, TAP_MS = 300;

// Turns finger movement (pixels) into steps. `right` and `down` say how far and in
// which direction ONE cell lies on the screen. WHY: the shaft is turned and seen at
// an angle, so "one cell to the right" is a slanted line there.
// One direction at a time, the stronger one wins. Otherwise a slightly crooked
// finger would push the piece sideways every few cells.
export function createDrag() {
  let a = 0, b = 0;    // cells travelled to the right / downwards, not yet used up
  return {
    reset() { a = b = 0; },
    feed(dx, dy, right, down) {
      const det = right.x * down.y - down.x * right.y;
      if (Math.abs(det) < 1) return [];
      a += (dx * down.y - dy * down.x) / det;
      b += (right.x * dy - right.y * dx) / det;
      const steps = [];
      while (Math.max(Math.abs(a), Math.abs(b)) >= STEP_AT) {
        if (Math.abs(a) >= Math.abs(b)) { steps.push(a > 0 ? 'right' : 'left'); a -= Math.sign(a); b = 0; }
        else { steps.push(b > 0 ? 'down' : 'up'); b -= Math.sign(b); a = 0; }
      }
      return steps;
    },
  };
}

// field: the element to drag on.  cell(): { right, down } as above, asked anew for
// every movement.  look(dx, dy): pixels two fingers moved.  tap(): a short tap.
export function createTouch(field, input, { cell, look, tap }) {
  const fingers = new Map();   // pointerId → last position
  const drag = createDrag();
  let mode = null, began = 0, travelled = 0;   // mode: null, 'slide' or 'look'

  field.addEventListener('pointerdown', e => {
    if (e.pointerType === 'mouse') return;
    fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (fingers.size === 1) { mode = 'slide'; began = performance.now(); travelled = 0; drag.reset(); }
    else mode = 'look';        // stays that way until all fingers are gone
  });

  field.addEventListener('pointermove', e => {
    const last = fingers.get(e.pointerId);
    if (!last) return;
    const dx = e.clientX - last.x, dy = e.clientY - last.y;
    last.x = e.clientX; last.y = e.clientY;
    travelled += Math.hypot(dx, dy);
    if (mode === 'look') return look(dx / fingers.size, dy / fingers.size);
    const { right, down } = cell();
    for (const step of drag.feed(dx, dy, right, down)) input.step(step);
  });

  const gone = (e) => {
    if (!fingers.delete(e.pointerId) || fingers.size) return;
    if (e.type === 'pointerup' && mode === 'slide' && travelled < TAP_PIXELS
        && performance.now() - began < TAP_MS) tap();
    mode = null;
  };
  // On window: a finger may slide off the field before it is lifted.
  window.addEventListener('pointerup', gone);
  window.addEventListener('pointercancel', gone);

  for (const button of document.querySelectorAll('button[data-action]')) {
    const { action } = button.dataset;
    const hold = (on) => { input.hold(action, on); button.classList.toggle('down', on); };
    button.addEventListener('pointerdown', e => { e.preventDefault(); hold(true); });
    for (const end of ['pointerup', 'pointercancel', 'pointerleave']) button.addEventListener(end, () => hold(false));
  }
  // No "copy image / select text" menu when a finger rests a little longer.
  window.addEventListener('contextmenu', e => { if (e.pointerType !== 'mouse') e.preventDefault(); });
}
