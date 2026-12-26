// ╔════════════════════════════════════════════════════════════════════════════╗
// ║ Chute — the RULES. No graphics, no keys, no clock in here.                 ║
// ║                                                                            ║
// ║ WHY separate: main.js draws whatever this file says. So the rules can be   ║
// ║ tested without a screen, and the look can change without breaking them.    ║
// ║                                                                            ║
// ║ The shaft is a box of cells: x = left/right, z = away/towards you,         ║
// ║ y = layer, 0 at the opening, depth-1 on the floor (y grows DOWNWARDS).     ║
// ╚════════════════════════════════════════════════════════════════════════════╝

// The seven classics, lying flat as they enter the shaft. '#' = cube.
// Each one lives in a small box, so turning it is just turning the box around its
// centre. `box` is the box size; by default it is the number of rows. The long I
// gets a box of 3 although it is 4 long: so its centre is one of its own cubes and
// it does not wobble when you roll it along its length.
export const PIECES = {
  I: { color: 0x33ddee, box: 3, rows: ['....', '####', '....', '....'] },
  O: { color: 0xffd633, rows: ['##', '##'] },
  T: { color: 0xbb66ff, rows: ['.#.', '###', '...'] },
  S: { color: 0x55dd55, rows: ['.##', '##.', '...'] },
  Z: { color: 0xff5555, rows: ['##.', '.##', '...'] },
  J: { color: 0x5588ff, rows: ['#..', '###', '...'] },
  L: { color: 0xff9933, rows: ['..#', '###', '...'] },
};

// If a turned piece bumps into something, try nudging it before saying no.
// Nearest first; at the same distance sideways before down before up.
const NUDGES = [];
for (const dy of [0, 1, -1, 2, -2])
  for (const dx of [0, -1, 1, -2, 2])
    for (const dz of [0, -1, 1, -2, 2]) NUDGES.push([dx, dy, dz]);
const distance = ([dx, dy, dz]) => Math.abs(dx) + Math.abs(dy) + Math.abs(dz);
NUDGES.sort((a, b) => distance(a) - distance(b));   // sort keeps the order of equals

export function createGame({ width = 5, depth = 12, random = Math.random } = {}) {
  let spawned = 0;   // counts every piece ever, also across rounds
  let grid, piece, next, bag, landed, cleared, lastCleared, over;

  const emptyLayer = () => Array.from({ length: width }, () => Array(width).fill(null));

  function reset() {
    grid = Array.from({ length: depth }, emptyLayer);
    bag = [];
    landed = 0;
    cleared = 0;
    lastCleared = [];
    over = false;
    next = draw();
    spawn();
  }

  // A shuffled bag of all seven, then the next bag. WHY not pure chance: that
  // can withhold a piece for ages, which feels unfair even when it is not.
  function draw() {
    if (!bag.length) {
      bag = Object.keys(PIECES);
      for (let i = bag.length - 1; i > 0; i--) {
        const j = Math.floor(random() * (i + 1));
        [bag[i], bag[j]] = [bag[j], bag[i]];
      }
    }
    return bag.pop();
  }

  function spawn() {
    const name = next;
    spawned++;
    next = draw();
    const { rows, box = rows.length } = PIECES[name];
    const flat = Math.floor((box - 1) / 2);   // the layer of the box it lies in
    const cells = [];
    rows.forEach((row, z) => [...row].forEach((c, x) => { if (c === '#') cells.push([x, flat, z]); }));
    const middle = Math.floor((width - rows.length) / 2);
    piece = { name, last: box - 1, cells, x: middle, y: -flat, z: middle };
    if (!fits(piece)) over = true;   // the opening is blocked: shaft is full
  }

  const cellsOf = (p) => p.cells.map(([x, y, z]) => ({ x: p.x + x, y: p.y + y, z: p.z + z }));

  function fits(p) {
    return cellsOf(p).every(({ x, y, z }) =>
      x >= 0 && x < width && z >= 0 && z < width && y >= 0 && y < depth && !grid[y][z][x]);
  }

  function attempt(change) {
    const next = { ...piece, ...change };
    if (over || !fits(next)) return false;
    piece = next;
    return true;
  }

  function move(dx, dz) { return attempt({ x: piece.x + dx, z: piece.z + dz }); }

  function rotate(how) {
    const cells = piece.cells.map(how);
    return NUDGES.some(([dx, dy, dz]) =>
      attempt({ cells, x: piece.x + dx, y: piece.y + dy, z: piece.z + dz }));
  }

  // Like a record on its player. +1 = clockwise as seen from above, -1 = the other way
  function turn(dir) {
    const n = piece.last;
    return rotate(([x, y, z]) => (dir > 0 ? [n - z, y, x] : [z, y, n - x]));
  }

  // Tip it over: its top goes towards (dx, dz), one of the four sides. Turning and
  // tipping together reach every position a piece can have, so there is no third one.
  function tip(dx, dz) {
    const n = piece.last;
    if (dx) return rotate(([x, y, z]) => (dx > 0 ? [n - y, x, z] : [y, n - x, z]));
    return rotate(([x, y, z]) => (dz > 0 ? [x, z, n - y] : [x, n - z, y]));
  }

  // One layer down, or land if there is something below. True = it landed.
  function step() {
    if (over || attempt({ y: piece.y + 1 })) return false;
    for (const { x, y, z } of cellsOf(piece)) grid[y][z][x] = piece.name;
    landed++;
    clearFullLayers();
    spawn();
    return true;
  }

  // Take out every full layer and put empty ones on top: all that was above moves
  // down by exactly that many layers. Cubes do NOT fall on into holes below them,
  // as in all the old block games.
  function clearFullLayers() {
    const isFull = (layer) => layer.every(row => row.every(Boolean));
    lastCleared = grid.flatMap((layer, y) => (isFull(layer) ? [y] : []));
    if (!lastCleared.length) return;
    grid = grid.filter(layer => !isFull(layer));
    while (grid.length < depth) grid.unshift(emptyLayer());
    cleared += lastCleared.length;
  }

  function drop() { if (!over) while (!step()); }

  // Where the piece would land right now (for the shadow on the ground).
  function landing() {
    let p = piece;
    while (fits({ ...p, y: p.y + 1 })) p = { ...p, y: p.y + 1 };
    return cellsOf(p);
  }

  function settled() {
    const out = [];
    grid.forEach((layer, y) => layer.forEach((row, z) => row.forEach((name, x) => {
      if (name) out.push({ x, y, z, name });
    })));
    return out;
  }

  reset();
  return {
    reset, move, turn, tip, step, drop, landing, settled,
    // centre: the point it turns around; id: changes when a new piece comes in
    current: () => ({
      name: piece.name, id: spawned, cells: cellsOf(piece),
      centre: { x: piece.x + piece.last / 2, y: piece.y + piece.last / 2, z: piece.z + piece.last / 2 },
    }),
    get next() { return next; },                // name of the piece after this one
    get over() { return over; },
    get landed() { return landed; },
    get cleared() { return cleared; },          // how many layers so far
    get lastCleared() { return lastCleared; },  // which ones the last landing took out
  };
}

// ── Speed ─────────────────────────────────────────────────────────────────────
// How long a piece rests on each layer. "Calm" is always 2 seconds. "Rising" gets
// 0.1 s faster for every 5 layers cleared, down to 0.8 s (reached at layer 60).
export const TOP_LEVEL = 13;
export const speedLevel = (cleared) => Math.min(TOP_LEVEL, 1 + Math.floor(cleared / 5));
export const stepSeconds = (cleared, rising) => (rising ? (21 - speedLevel(cleared)) / 10 : 2);
