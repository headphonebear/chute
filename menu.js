// ╔════════════════════════════════════════════════════════════════════════════╗
// ║ The start screen: how wide, how deep, how fast                             ║
// ║ Works with arrows + Enter, with a controller, with a mouse and with fingers║
// ╚════════════════════════════════════════════════════════════════════════════╝
export const CHOICES = { w: [4, 5, 6, 7], d: [8, 12, 16], speed: ['calm', 'rising'] };
const DEFAULT = { w: 4, d: 12, speed: 'rising' };
const ROWS = Object.keys(CHOICES);   // below the rows sits the START button

// What the address says, else what was chosen last time, else the default.
export function readChoice(search, saved) {
  const address = new URLSearchParams(search);
  return Object.fromEntries(ROWS.map((key) => {
    for (const wish of [address.get(key), saved?.[key]]) {
      const hit = CHOICES[key].find(v => String(v) === String(wish));
      if (hit !== undefined) return [key, hit];
    }
    return [key, DEFAULT[key]];
  }));
}

// The browser may refuse to store anything (private mode); then we just forget.
export function loadChoice() {
  try { return JSON.parse(localStorage.getItem('chute.choice')); } catch { return null; }
}
export function saveChoice(choice) {
  try { localStorage.setItem('chute.choice', JSON.stringify(choice)); } catch { /* fine */ }
}

// onStart(choice): play.  onBack(): close without changing anything.
export function createMenu(input, choice, { onStart, onBack }) {
  const root = document.getElementById('menu');
  const picked = { ...choice };
  let row = ROWS.length;           // START is selected: Enter and you are playing

  function render() {
    ROWS.forEach((key, i) => {
      const line = root.querySelector(`[data-row="${key}"]`);
      line.classList.toggle('focus', i === row);
      for (const b of line.querySelectorAll('button'))
        b.classList.toggle('on', b.dataset.v === String(picked[key]));
    });
    document.getElementById('go').classList.toggle('focus', row === ROWS.length);
  }

  for (const key of ROWS) {
    for (const b of root.querySelectorAll(`[data-row="${key}"] button`))
      b.addEventListener('click', () => {
        picked[key] = CHOICES[key].find(v => String(v) === b.dataset.v);
        render();
      });
  }
  document.getElementById('go').addEventListener('click', () => onStart({ ...picked }));

  return {
    get open() { return document.body.classList.contains('menu'); },
    show(on) {
      document.body.classList.toggle('menu', on);
      if (on) { row = ROWS.length; render(); }
    },
    // Call once per frame while the menu is open.
    update(player) {
      const pulse = (a) => input.pulse(player, a);
      if (pulse('up')) row = Math.max(0, row - 1);
      if (pulse('down')) row = Math.min(ROWS.length, row + 1);
      const side = (pulse('right') ? 1 : 0) - (pulse('left') ? 1 : 0);
      if (side && row < ROWS.length) {
        const key = ROWS[row], list = CHOICES[key];
        picked[key] = list[Math.max(0, Math.min(list.length - 1, list.indexOf(picked[key]) + side))];
      }
      render();
      if (input.pressed(player, 'a')) onStart({ ...picked });
      else if (input.pressed(player, 'start')) onBack();
    },
  };
}
