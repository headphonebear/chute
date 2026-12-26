// The rules, played thousands of times without a screen.  Run: node --test
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createGame, PIECES, stepSeconds } from '../game.js';
import { CHOICES, readChoice } from '../menu.js';
import { VERSION } from '../version.js';

const DEPTH = 12;

// Same numbers on every run, so a failure can be repeated.
function dice(seed) {
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  return { random, roll: (n) => Math.floor(random() * n) };
}
const key = (c) => [c.x, c.y, c.z].join();
const spot = (g) => g.current().cells.map(key).sort().join('|');

function randomMove(g, roll) {
  const k = roll(8);
  if (k < 4) g.move(...[[1, 0], [-1, 0], [0, 1], [0, -1]][k]);
  else if (k < 6) g.turn(k === 4 ? 1 : -1);
  else g.tip(0, k === 6 ? 1 : -1);
}

test('version.js and package.json agree', () => {
  const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url)));
  assert.equal(pkg.version, VERSION);
});

test('every bag holds all seven pieces, and the preview is right', () => {
  const g = createGame({ width: 7, depth: 40, random: dice(7).random });
  const seen = [g.current().name];
  while (seen.length < 7) {
    const promised = g.next;
    g.drop();
    assert.equal(g.current().name, promised);
    seen.push(promised);
  }
  assert.deepEqual(seen.sort(), Object.keys(PIECES).sort());
});

test('a piece rests once on every layer, then lands', () => {
  const g = createGame({ random: dice(3).random });
  let steps = 0;
  while (!g.step()) steps++;
  assert.equal(steps, DEPTH - 1);
});

test('four equal turns lead back, and turn + tip reach every position', () => {
  const { random, roll } = dice(11);
  const shapes = {};
  for (let i = 0; i < 60; i++) {
    const g = createGame({ width: 9, depth: 20, random });
    for (let k = 0; k < 8; k++) g.step();
    const before = spot(g);
    for (const act of [() => g.turn(1), () => g.turn(-1), () => g.tip(0, -1), () => g.tip(0, 1),
                       () => g.tip(1, 0), () => g.tip(-1, 0)]) {
      for (let k = 0; k < 4; k++) assert(act());
      assert.equal(spot(g), before);
    }
    const set = (shapes[g.current().name] ??= new Set());
    for (let k = 0; k < 400; k++) {
      if (roll(2)) g.turn(roll(2) ? 1 : -1); else g.tip(0, roll(2) ? 1 : -1);
      const cells = g.current().cells;
      const low = (a) => Math.min(...cells.map(c => c[a]));
      set.add(cells.map(c => [c.x - low('x'), c.y - low('y'), c.z - low('z')].join()).sort().join('|'));
    }
  }
  // known from geometry: 24 rotations of a cube, divided by the symmetry of the piece
  const expected = { I: 3, O: 3, T: 12, S: 12, Z: 12, J: 24, L: 24 };
  for (const [name, set] of Object.entries(shapes)) assert.equal(set.size, expected[name], name);
});

// Whole games with a tidy player. After every drop the shaft is compared with a
// second, very naive way of working out what it should look like.
for (const width of [4, 5]) {
  test(`whole games in a ${width}x${width} shaft`, () => {
    const { random, roll } = dice(5);
    let layers = 0;
    for (let round = 0; round < 8; round++) {
      const g = createGame({ width, depth: DEPTH, random });
      while (!g.over && g.landed < 100) {
        const taken = new Set(g.settled().map(key));
        const blocked = (x, y, z) =>
          x < 0 || z < 0 || x >= width || z >= width || y >= DEPTH || taken.has([x, y, z].join());
        const score = () => {
          const cells = g.landing(), own = new Set(cells.map(key));
          let s = 0;
          for (const { x, y, z } of cells) {
            s += y * 8;
            if (!blocked(x, y + 1, z) && !own.has([x, y + 1, z].join())) s -= 14;
            for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (blocked(x + a, y, z + b)) s++;
          }
          return s;
        };
        let best = -Infinity;
        for (let i = 0; i < 300; i++) {
          randomMove(g, roll);
          assert(g.current().cells.every(c => c.y >= 0 && !blocked(c.x, c.y, c.z)));
          best = Math.max(best, score());
        }
        for (let i = 0; i < 600 && score() < best; i++) randomMove(g, roll);

        const name = g.current().name;
        const all = [...g.settled(), ...g.landing().map(c => ({ ...c, name }))];
        const full = [...Array(DEPTH).keys()].filter(y => all.filter(c => c.y === y).length === width ** 2);
        const expected = all.filter(c => !full.includes(c.y))
          .map(c => ({ ...c, y: c.y + full.filter(f => f > c.y).length }));
        g.drop();
        const flat = (cells) => cells.map(c => key(c) + c.name).sort();
        assert.deepEqual(flat(g.settled()), flat(expected));
        assert.deepEqual(g.lastCleared, full);
        layers += full.length;
      }
    }
    assert(layers > 0);
  });
}

test('calm stays at two seconds, rising gets faster and stops at 0.8', () => {
  assert.equal(stepSeconds(500, false), 2);
  assert.deepEqual([0, 4, 5, 10, 59, 60, 500].map(n => stepSeconds(n, true)),
    [2, 2, 1.9, 1.8, 0.9, 0.8, 0.8]);
});

test('every offered shaft size can be played', () => {
  for (const width of CHOICES.w) for (const depth of CHOICES.d) {
    const { random, roll } = dice(width * 100 + depth);
    const g = createGame({ width, depth, random });
    for (let i = 0; i < 2000 && !g.over; i++) { randomMove(g, roll); if (i % 5 === 0) g.step(); }
    for (const c of g.settled()) assert(c.x < width && c.z < width && c.y < depth);
  }
});

test('the address wins over the saved choice, nonsense is ignored', () => {
  assert.deepEqual(readChoice('', null), { w: 4, d: 12, speed: 'rising' });
  assert.deepEqual(readChoice('?w=6', { w: 5, d: 16, speed: 'calm' }), { w: 6, d: 16, speed: 'calm' });
  assert.deepEqual(readChoice('?w=99&d=x', { speed: 'warp' }), { w: 4, d: 12, speed: 'rising' });
});
