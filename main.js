// ╔════════════════════════════════════════════════════════════════════════════╗
// ║ Chute — pieces fall, slide, turn, tip over and land; full layers vanish    ║
// ║                                                                            ║
// ║ Three.js in four words: SCENE, CAMERA, LIGHT, RENDERER.                     ║
// ║   - scene:    the "world", a tree of objects (our shaft, the cubes)         ║
// ║   - camera:   where we look from, and how wide (field of view)             ║
// ║   - light:    without it, solid surfaces are black (lines don't need it)    ║
// ║   - renderer: draws scene-through-camera onto the <canvas>, every frame    ║
// ║ And one loop: read input → change the world → draw. ~60 times a second.    ║
// ╚════════════════════════════════════════════════════════════════════════════╝
import * as THREE from 'three';
import { createInput } from './common/input.js';
import { createGlow } from './common/glow.js';
import { createTouch } from './common/touch.js';
import { createGame, PIECES, stepSeconds, speedLevel } from './game.js';
import { createMenu, readChoice, loadChoice, saveChoice } from './menu.js';
import { createSpace } from './space.js';
import { lang, text } from './texts.js';
import { VERSION } from './version.js';

document.documentElement.lang = lang;
for (const [id, words] of Object.entries(
  { help: text.help, err: text.noWebGL, nexttitle: text.next, gaugetitle: text.layers, version: `Chute ${VERSION}` }))
  document.getElementById(id).innerHTML = words;
for (const el of document.querySelectorAll('[data-text]')) el.textContent = text[el.dataset.text];

// ── Settings: the "Stellschrauben" ─────────────────────────────────────────────
// Cells across (x and z), cells deep (y, downwards) and speed come from the start
// screen. The address wins, e.g. ?w=5&d=16
const choice = readChoice(location.search, loadChoice());
const { w: WIDTH, d: DEPTH } = choice;
let rising = choice.speed === 'rising';
const TURN_SPEED = 2.0; // radians per second at full stick
const TILT_SPEED = 0.8;
const TILT_MIN = 0.02, TILT_MAX = 0.75; // 0 = straight down
// Measured from a screenshot of the bear's best round (70 layers).
const TILT_START = 0.61, TURN_START = THREE.MathUtils.degToRad(-26.5);

// ── Renderer ──────────────────────────────────────────────────────────────────
let renderer;
try {
  renderer = new THREE.WebGLRenderer({ antialias: true });
} catch (e) {
  document.getElementById('err').style.display = 'grid';
  throw e;
}
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2)); // cap: Xbox at 4K would melt
document.body.appendChild(renderer.domElement);
// Neon look. ?glow=0 switches it off, in case a device is too slow for it.
const glow = new URLSearchParams(location.search).get('glow') === '0' ? null : createGlow(renderer);

// ── Scene ─────────────────────────────────────────────────────────────────────
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x05070c);
// Nebula and stars. ?space=0 goes back to plain night.
const space = new URLSearchParams(location.search).get('space') === '0' ? null : createSpace(renderer, scene);

// Everything that belongs to the shaft hangs in one group, so turning the group
// turns the whole shaft. WHY turn the shaft, not orbit the camera: looking almost
// straight down, an orbiting camera gets wobbly; spinning the object is calmer.
const shaft = new THREE.Group();
shaft.rotation.y = TURN_START;
scene.add(shaft);
shaft.add(buildShaft(WIDTH, DEPTH));

// ── Cubes ─────────────────────────────────────────────────────────────────────
// Landed cubes are solid. The falling piece is glassy with bright edges, so you
// can look THROUGH it at the place where it will land. The shadow shows that place.
const game = createGame({ width: WIDTH, depth: DEPTH });
const cubeGeo = new THREE.BoxGeometry(0.96, 0.96, 0.96);
const edgeGeo = new THREE.EdgesGeometry(cubeGeo);
const cubeFrame = cubeEdges(0.48);
const floorFrame = [[-1, -1, 1, -1], [1, -1, 1, 1], [1, 1, -1, 1], [-1, 1, -1, -1]]
  .map(([x1, z1, x2, z2]) => [[x1 * 0.42, 0, z1 * 0.42], [x2 * 0.42, 0, z2 * 0.42]]);
const look = {};
for (const [name, { color }] of Object.entries(PIECES)) {
  look[name] = {
    solid: new THREE.MeshStandardMaterial({ color, roughness: 0.5 }),
    glass: new THREE.MeshStandardMaterial({ color, transparent: true, opacity: 0.14, depthWrite: false }),
    tubes: new THREE.MeshBasicMaterial({ color }),
  };
}
// The shadow: a white frame with hardly any filling, so that the colour of the
// layer below (= its height) stays visible.
const shadowLook = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.04, depthWrite: false });
const shadowTubes = new THREE.MeshBasicMaterial({ color: 0xe8e8e8 });

// Landed cubes are coloured by HEIGHT, not by the piece they came from. WHY: from
// above you cannot see how tall a stack is, and where a cube came from no longer
// matters. Neighbouring layers get very different colours, the upper half is paler.
const HUES = [0.62, 0.36, 0.08, 0.80, 0.50, 0.15];
const layerColor = Array.from({ length: DEPTH }, (_, y) => {
  const height = DEPTH - 1 - y;  // 0 = on the floor
  return new THREE.Color().setHSL(HUES[height % 6], 0.75, height < 6 ? 0.5 : 0.75, THREE.SRGBColorSpace);
});
const layerLook = layerColor.map(color => new THREE.MeshStandardMaterial({ color, roughness: 0.5 }));
let colorByHeight = true;

const darkEdge = new THREE.LineBasicMaterial({ color: 0x05070c });
const shadowGeo = new THREE.BoxGeometry(0.96, 0.04, 0.96);

const landedCubes = new THREE.Group(), falling = new THREE.Group(), shadow = new THREE.Group();
shaft.add(landedCubes, falling, shadow);

const place = ({ x, y, z }) => new THREE.Vector3(cellCenter(x), -y - 0.5, cellCenter(z));

function cube(geo, material, cell, edges) {
  const mesh = new THREE.Mesh(geo, material);
  mesh.position.copy(place(cell));
  if (edges) mesh.add(new THREE.LineSegments(edgeGeo, edges));
  return mesh;
}

// Throw the cubes away and build them again from the rules. Only called when
// something changed, and at most 300 cubes, so simple beats clever here.
function redraw() {
  // Tubes own a bit of graphics memory each; hand it back, or long rounds pile it up.
  for (const group of [falling, shadow]) group.traverse(o => { if (o.isInstancedMesh) o.dispose(); });
  landedCubes.clear(); falling.clear(); shadow.clear();
  const landed = game.settled();
  for (const c of landed)
    landedCubes.add(cube(cubeGeo, colorByHeight ? layerLook[c.y] : look[c.name].solid, c, darkEdge));
  drawNext();
  drawGauge(landed);
  const { name, id, cells, centre } = game.current();
  goal.copy(place(centre));
  if (id !== shownId) {        // a new piece: just be there, do not glide in
    shownId = id;
    falling.position.copy(goal);
    falling.quaternion.identity();
  }
  for (const c of cells) {
    const mesh = cube(cubeGeo, look[name].glass, c);
    mesh.add(tubes(cubeFrame, 0.035, look[name].tubes));
    mesh.position.sub(goal);   // relative to the centre, so the group can spin
    falling.add(mesh);
  }
  if (game.over) return;
  const landing = game.landing();
  for (const c of landing) {
    // A tipped piece has cubes above each other: only the lowest one casts a shadow.
    if (landing.some(o => o.x === c.x && o.z === c.z && o.y > c.y)) continue;
    const s = cube(shadowGeo, shadowLook, c);
    s.position.y -= 0.46;  // flat on the ground of that cell
    s.add(tubes(floorFrame, 0.04, shadowTubes));
    shadow.add(s);
  }
}

// ── Smooth moves ──────────────────────────────────────────────────────────────
// The rules JUMP: one key, and the piece is in its new position at once. Only the
// picture glides after it. So the game never feels slower than your fingers, and
// the shadow always shows the truth.
//
// The trick: after a turn, the cubes are built in their NEW position, and the whole
// group is turned back by the same angle. It looks as if nothing had happened.
// Then, frame by frame, that backwards turn is let go until nothing is left of it.
const GLIDE = 16;                    // higher = snappier; 16 is about 0.2 seconds
const goal = new THREE.Vector3();    // where the centre of the piece belongs
const upright = new THREE.Quaternion();
let shownId = 0;

function turnedBy(axis, angle) {
  falling.quaternion.multiply(new THREE.Quaternion().setFromAxisAngle(axis, -angle));
}

function turn(dir) {
  if (!game.turn(dir)) return false;
  turnedBy(new THREE.Vector3(0, 1, 0), -dir * Math.PI / 2);
  return true;
}

function tip(dx, dz) {
  if (!game.tip(dx, dz)) return false;
  turnedBy(new THREE.Vector3(dz, 0, -dx), Math.PI / 2);
  return true;
}

function glide(dt) {
  const part = 1 - Math.exp(-GLIDE * dt);   // same speed at 60 and at 144 pictures a second
  falling.position.lerp(goal, part);
  falling.quaternion.slerp(upright, part);
}

// ── Beside the shaft: next piece and layer gauge (plain HTML, not 3D) ─────────
const nextBox = document.getElementById('next');
const gauge = document.getElementById('gauge');
const css = (color) => `#${new THREE.Color(color).getHexString()}`;

// The next piece from above, the way it will enter the shaft.
function drawNext() {
  const { rows, color } = PIECES[game.next];
  const used = rows.filter(row => row.includes('#'));
  nextBox.style.gridTemplateColumns = `repeat(${used[0].length}, 1fr)`;
  nextBox.innerHTML = used.flatMap(row => [...row])
    .map(c => `<i style="${c === '#' ? `background:${css(color)}` : ''}"></i>`).join('');
}

// One bar per layer, floor at the bottom: its colour and how full it is.
function drawGauge(landed) {
  gauge.innerHTML = layerColor.map((color, y) => {
    const count = landed.filter(c => c.y === y).length;
    const bar = colorByHeight ? css(color) : '#8ab';
    return `<i><b style="width:${100 * count / WIDTH ** 2}%;background:${bar}"></b></i>`;
  }).join('');
}

// ── Light ─────────────────────────────────────────────────────────────────────
// Ambient = soft light from everywhere (nothing is pitch black).
// Directional = a "sun" from above-front, gives the block bright and dark sides.
scene.add(new THREE.AmbientLight(0xffffff, 0.35));
const sun = new THREE.DirectionalLight(0xffffff, 1.6);
sun.position.set(3, 10, 6);
scene.add(sun);

// ── Camera ────────────────────────────────────────────────────────────────────
// 50° field of view, looking down into the shaft from above its opening.
const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 200);
const target = new THREE.Vector3(0, -DEPTH * 0.55, 0); // look at a point inside the shaft
// Wide and shallow shafts need the camera further back, or the opening fills the screen.
const distance = 1.45 * Math.max(DEPTH, WIDTH * 2.6);
let tilt = TILT_START;

function placeCamera() {
  // tilt swings the camera from straight above (0) towards the front (TILT_MAX)
  camera.position.set(0, target.y + Math.cos(tilt) * distance, Math.sin(tilt) * distance);
  camera.lookAt(target);
}

let touchMode = false;

function resize() {
  renderer.setSize(window.innerWidth, window.innerHeight);
  glow?.resize();
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.zoom = 1;
  camera.clearViewOffset();
  if (touchMode) fitIntoField();
  camera.updateProjectionMatrix();
}

// On a phone the buttons need room. #field in index.html is the part of the screen
// that stays free; zoom and shift the picture until the whole shaft sits inside it.
function fitIntoField() {
  const w = window.innerWidth, h = window.innerHeight;
  const field = document.getElementById('field').getBoundingClientRect();
  const tiltNow = tilt;
  tilt = TILT_START;
  placeCamera();
  camera.updateMatrixWorld();
  camera.updateProjectionMatrix();
  const xs = [], ys = [];        // the eight corners of the shaft, in pixels from the middle
  for (const x of [-WIDTH / 2, WIDTH / 2]) for (const z of [-WIDTH / 2, WIDTH / 2]) for (const y of [0, -DEPTH]) {
    const p = new THREE.Vector3(x, y, z).applyAxisAngle(new THREE.Vector3(0, 1, 0), TURN_START).project(camera);
    xs.push(p.x * w / 2); ys.push(-p.y * h / 2);
  }
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  camera.zoom = Math.min(field.width / (x1 - x0), field.height / (y1 - y0));
  camera.setViewOffset(w, h,
    w / 2 + camera.zoom * (x0 + x1) / 2 - (field.left + field.width / 2),
    h / 2 + camera.zoom * (y0 + y1) / 2 - (field.top + field.height / 2), w, h);
  tilt = tiltNow;
  placeCamera();
}
window.addEventListener('resize', resize);
resize();
placeCamera();

// ── The flash when a layer goes ───────────────────────────────────────────────
// The rules remove a full layer at once. Without a flash you would hardly notice
// what just happened, so a bright slab lights up there and fades out.
const FLASH_SECONDS = 0.6;
const slabGeo = new THREE.BoxGeometry(WIDTH, 0.98, WIDTH);
let flashes = [];

function flashLayers(layers) {
  for (const y of layers) {
    const slab = new THREE.Mesh(slabGeo, new THREE.MeshBasicMaterial(
      { color: 0xffffff, transparent: true, depthWrite: false }));
    slab.position.y = -y - 0.5;
    shaft.add(slab);
    flashes.push({ slab, left: FLASH_SECONDS });
  }
}

function fadeFlashes(dt) {
  for (const f of flashes) {
    f.left -= dt;
    f.slab.material.opacity = Math.max(0, f.left / FLASH_SECONDS) * 0.9;
    if (f.left <= 0) { shaft.remove(f.slab); f.slab.material.dispose(); }
  }
  flashes = flashes.filter(f => f.left > 0);
}

// ── Loop: input → rules → draw ────────────────────────────────────────────────
// Right hand slides, left hand turns and tips (the bear's layout). The names on the
// right are controller buttons, so the same actions work on the Xbox:
// X/B turn, LB/RB tip, A drops, Y resets the view.
const input = createInput({
  1: { ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down',
       KeyA: 'x', KeyD: 'b', KeyW: 'lb', KeyS: 'rb',
       Space: 'a', Enter: 'a', KeyT: 'y', KeyM: 'y', KeyC: 'select', Escape: 'start' },
  2: {},
});
const clock = new THREE.Clock();
const showSpeed = new URLSearchParams(location.search).get('fps') === '1';
let times = [], lastFrame = performance.now();
const hud = document.getElementById('hud');
const message = document.getElementById('message');
const DROP_LOCK = 300;  // ms after a drop in which a second one is ignored: "Oooops!"
let lastDrop = -Infinity, overSince = null;
let sinceStep = 0, paused = false, clearedBefore = 0;
const pause = () => { if (!game.over) paused = true; };
window.addEventListener('blur', pause);
document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });  // a phone call

// ── Start screen ──────────────────────────────────────────────────────────────
let running = false;    // has a round been started from the menu yet?
const menu = createMenu(input, choice, {
  onStart(picked) {
    saveChoice(picked);
    // The shaft is built once, when the page loads. Another size = load again.
    if (picked.w !== WIDTH || picked.d !== DEPTH) {
      const address = new URLSearchParams(location.search);
      for (const [key, value] of Object.entries({ ...picked, go: 1 })) address.set(key, value);
      location.search = address;
      return;
    }
    rising = picked.speed === 'rising';
    game.reset();
    sinceStep = 0; clearedBefore = 0; paused = false; running = true;
    lastDrop = performance.now();
    menu.show(false);
    redraw();
  },
  onBack() { if (running) menu.show(false); },
});
const openMenu = () => menu.show(true);
document.getElementById('menubtn').addEventListener('click', openMenu);
// Just reloaded for another size: play at once. The next reload asks again.
const address = new URLSearchParams(location.search);
if (address.get('go') === '1') {
  running = true;
  address.delete('go');
  history.replaceState(null, '', `?${address}`);
} else menu.show(true);

// "Right" must mean right on the SCREEN, even when the shaft has been turned. So
// take the nearest quarter turn of the shaft and turn the direction back by it.
function onScreen(action, dx, dz) {
  const quarter = Math.round(shaft.rotation.y / (Math.PI / 2)) * (Math.PI / 2);
  const c = Math.round(Math.cos(quarter)), s = Math.round(Math.sin(quarter));
  return action(dx * c - dz * s, dx * s + dz * c);
}

// ── Fingers ───────────────────────────────────────────────────────────────────
const LOOK_PER_PIXEL = 0.008;
createTouch(renderer.domElement, input, {
  cell: cellOnScreen,
  look(dx, dy) {
    shaft.rotation.y += dx * LOOK_PER_PIXEL;
    tilt = THREE.MathUtils.clamp(tilt + dy * LOOK_PER_PIXEL / 2, TILT_MIN, TILT_MAX);
  },
  tap() { if (paused || game.over) input.tap('a'); },
});

// How far one step right / down goes on the screen, in pixels, where the piece is now.
// Not less than a thumb can aim at (deep down cells are tiny), and not endlessly far.
function cellOnScreen() {
  const spot = (dx, dz) => onScreen((gx, gz) => {
    const p = shaft.localToWorld(goal.clone().add(new THREE.Vector3(gx, 0, gz))).project(camera);
    return new THREE.Vector2(p.x * window.innerWidth / 2, -p.y * window.innerHeight / 2);
  }, dx, dz);
  const here = spot(0, 0);
  return { right: spot(1, 0).sub(here).clampLength(34, 56), down: spot(0, 1).sub(here).clampLength(34, 56) };
}

// Show the buttons on phones and tablets, or as soon as a finger touches the screen.
// Whoever picks up a keyboard or a controller gets the big picture back.
function setTouchMode(on) {
  if (on === touchMode) return;
  touchMode = on;
  document.body.classList.toggle('touch', on);
  resize();
}
const wishTouch = new URLSearchParams(location.search).get('touch');
setTouchMode(wishTouch ? wishTouch !== '0' : matchMedia('(pointer: coarse) and (hover: none)').matches);
window.addEventListener('pointerdown', e => { if (e.pointerType === 'touch') setTouchMode(true); }, true);
window.addEventListener('keydown', () => setTouchMode(false));
window.addEventListener('gamepadconnected', () => setTouchMode(false));

function play(p) {
  let changed = false;
  if (input.pulse(p, 'left'))  changed = onScreen(game.move, -1, 0) || changed;
  if (input.pulse(p, 'right')) changed = onScreen(game.move, 1, 0) || changed;
  if (input.pulse(p, 'up'))    changed = onScreen(game.move, 0, -1) || changed;
  if (input.pulse(p, 'down'))  changed = onScreen(game.move, 0, 1) || changed;
  if (input.pressed(p, 'b'))   changed = turn(1) || changed;
  if (input.pressed(p, 'x'))   changed = turn(-1) || changed;
  if (input.pressed(p, 'lb'))  changed = onScreen(tip, 0, -1) || changed;  // away from you
  if (input.pressed(p, 'rb'))  changed = onScreen(tip, 0, 1) || changed;   // towards you
  if (input.pressed(p, 'a') && performance.now() - lastDrop > DROP_LOCK) {
    game.drop(); sinceStep = 0; changed = true;
    lastDrop = performance.now();
  }
  return changed;
}

function frame() {
  const dt = Math.min(clock.getDelta(), 0.1); // seconds since last frame (capped after tab-switch)
  input.update();

  // Both players steer the same piece for now; a real two-player mode comes later.
  let changed = false;
  for (const p of [1, 2]) {
    const s = input.look(p);
    shaft.rotation.y += s.x * TURN_SPEED * dt;
    tilt = THREE.MathUtils.clamp(tilt + s.y * TILT_SPEED * dt, TILT_MIN, TILT_MAX);
    if (input.pressed(p, 'y')) { shaft.rotation.y = TURN_START; tilt = TILT_START; }
    if (input.pressed(p, 'select')) { colorByHeight = !colorByHeight; changed = true; }

    if (menu.open) {
      menu.update(p);
    } else if ((paused || game.over) && input.pressed(p, 'y')) {
      openMenu();
    } else if (game.over) {
      // A moment to see what happened, before a hasty Space wipes it all away.
      if (input.pressed(p, 'a') && performance.now() - overSince > 1000) { game.reset(); sinceStep = 0; changed = true; }
    } else if (paused) {
      if (input.pressed(p, 'start') || input.pressed(p, 'a')) paused = false;
    } else if (input.pressed(p, 'start')) {
      paused = true;
    } else {
      changed = play(p) || changed;
    }
  }

  if (!paused && !game.over && !menu.open) {
    sinceStep += dt;
    if (sinceStep >= stepSeconds(game.cleared, rising)) { sinceStep = 0; game.step(); changed = true; }
  }
  if (!game.over) overSince = null; else overSince ??= performance.now();
  if (changed) redraw();
  glide(dt);
  if (game.cleared > clearedBefore) {
    flashLayers(game.lastCleared);
    space?.pulse(game.lastCleared.length);
  }
  clearedBefore = game.cleared;
  fadeFlashes(dt);
  space?.update(dt, shaft.rotation.y);
  placeCamera();
  nextBox.style.transform = `rotate(${-shaft.rotation.y}rad)`;  // turns along with the shaft

  hud.innerHTML = `${text.layers}: <b>${game.cleared}</b><br>${text.pieces}: <b>${game.landed}</b>`
    + (rising ? `<br>${text.speed}: <b>${speedLevel(game.cleared)}</b>` : '');
  document.body.classList.toggle('stopped', !menu.open && (paused || game.over));
  message.innerHTML = menu.open ? ''
    : game.over ? (touchMode ? text.touchOver : text.over)
    : paused ? (touchMode ? text.touchPaused : text.paused) : '';
  document.body.classList.toggle('started', game.landed > 1);  // the hint has done its job
  if (showSpeed) measure();

  if (glow) glow.render(scene, camera); else renderer.render(scene, camera);
  requestAnimationFrame(frame);
}
redraw();
requestAnimationFrame(frame);

// ?fps=1 shows how fast the device draws: the typical and the slow pictures.
function measure() {
  const now = performance.now();
  times.push(now - lastFrame);
  lastFrame = now;
  if (times.length < 120) return;
  times.sort((a, b) => a - b);
  document.getElementById('version').textContent =
    `${VERSION} · ${Math.round(1000 / times[60])} fps · ${Math.round(1000 / times[114])} fps`;
  times = [];
}

// ── Neon tubes ───────────────────────────────────────────────────────────────
// WHY not plain lines: WebGL draws those exactly one pixel thin, near or far. Thin
// bars get thicker the closer they are, and only then is there enough light in
// them to glow evenly. `list` holds [from, to, colour?]; every bar runs along an axis.
// An InstancedMesh draws hundreds of copies of one box in a single go.
function tubes(list, thickness, material) {
  const mesh = new THREE.InstancedMesh(barGeo(), material, list.length);
  const m = new THREE.Matrix4();
  list.forEach(([a, b, color], i) => {
    const size = a.map((v, k) => Math.abs(b[k] - v) + thickness);
    m.makeScale(...size).setPosition(...a.map((v, k) => (v + b[k]) / 2));
    mesh.setMatrixAt(i, m);
    if (color) mesh.setColorAt(i, color);
  });
  return mesh;
}

function barGeo() { return (barGeo.shared ??= new THREE.BoxGeometry(1, 1, 1)); }

// The 12 edges of a cube that reaches h in every direction.
function cubeEdges(h) {
  const list = [];
  for (const u of [-h, h]) for (const v of [-h, h]) {
    list.push([[-h, u, v], [h, u, v]], [[u, -h, v], [u, h, v]], [[u, v, -h], [u, v, h]]);
  }
  return list;
}

// x,z run from -WIDTH/2 to +WIDTH/2; y runs from 0 (the opening) down to -DEPTH.
// Deeper tubes get darker: that's the depth cue that makes a flat picture feel deep.
function buildShaft(w, d) {
  const h = w / 2, list = [];
  const near = new THREE.Color(0x66ddff), far = new THREE.Color(0x0a2a55);
  // Only the rim at the top shines. The rest glimmers, so the piece stays the star.
  const shade = (y) => (y === 0 ? near : near.clone().multiplyScalar(0.3).lerp(far, -y / d));

  // Rings: one square around the walls at every cell depth.
  for (let k = 0; k <= d; k++) {
    const y = -k, c = shade(y);
    for (const s of [-h, h]) list.push([[-h, y, s], [h, y, s], c], [[s, y, -h], [s, y, h], c]);
  }
  // Wall lines running down, in pieces of one cell so that each can have its shade.
  for (let i = 0; i <= w; i++) for (let k = 0; k < d; k++) {
    const t = -h + i, c = shade(-k - 0.5);
    for (const s of [-h, h]) list.push([[t, -k, s], [t, -k - 1, s], c], [[s, -k, t], [s, -k - 1, t], c]);
  }
  // Floor grid.
  for (let i = 0; i <= w; i++) {
    const t = -h + i, c = shade(-d);
    list.push([[t, -d, -h], [t, -d, h], c], [[-h, -d, t], [h, -d, t], c]);
  }
  return tubes(list, 0.02, new THREE.MeshBasicMaterial());
}

function cellCenter(i) { return -WIDTH / 2 + i + 0.5; }
