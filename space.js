// ╔════════════════════════════════════════════════════════════════════════════╗
// ║ Chute — the space the shaft hangs in: a dark nebula and drifting stars    ║
// ║                                                                            ║
// ║ Rule for everything here: QUIET. If you notice the background while you    ║
// ║ play, it is too loud. The piece, the rim and the layer colours come first. ║
// ╚════════════════════════════════════════════════════════════════════════════╝
import * as THREE from 'three';

const STARS = 700;
const TOP = 10, BOTTOM = -70;   // the stars live between these heights
const DRIFT = 0.5;              // cells per second upwards: the shaft seems to sink

const VERTEX = `varying vec2 uv_; void main() { uv_ = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;

// "fbm": the same soft noise several times on top of itself, each time finer and
// weaker. That is what clouds look like. Then one cloud bends the next one, which
// turns plain clouds into wisps.
const NEBULA = `varying vec2 uv_; uniform float time, aspect, pulse;
  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float noise(vec2 p) {
    vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x),
               mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
  }
  float fbm(vec2 p) {
    float sum = 0.0, weight = 0.5;
    for (int i = 0; i < 4; i++) { sum += noise(p) * weight; p = p * 2.03 + 17.0; weight *= 0.5; }
    return sum;
  }
  void main() {
    vec2 p = (uv_ - 0.5) * vec2(aspect, 1.0) * 2.6;
    float bend = fbm(p + time * 0.02);
    float cloud = fbm(p + bend * 1.8 - vec2(0.0, time * 0.015));
    float other = fbm(p * 0.8 - bend + 40.0);
    vec3 violet = vec3(0.060, 0.014, 0.110), teal = vec3(0.004, 0.055, 0.075);
    vec3 c = vec3(0.0016, 0.0022, 0.0042);
    c += mix(teal, violet, smoothstep(0.35, 0.65, other)) * smoothstep(0.38, 0.85, cloud);
    // Darker in the middle, where the shaft is and where you need to see.
    c *= mix(0.35, 1.0, smoothstep(0.15, 0.75, length(uv_ - 0.5)));
    gl_FragColor = vec4(c * (1.0 + pulse * 2.5), 1.0);
  }`;

export function createSpace(renderer, scene) {
  // WHY such a small picture: the clouds are soft anyway. Painted small and then
  // stretched they look the same, for a hundredth of the work. The Xbox will like it.
  const cloth = new THREE.WebGLRenderTarget(240, 135, { type: THREE.HalfFloatType, depthBuffer: false });
  const uniforms = { time: { value: 0 }, aspect: { value: 16 / 9 }, pulse: { value: 0 } };
  const sheet = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial(
    { vertexShader: VERTEX, fragmentShader: NEBULA, uniforms, depthTest: false }));
  sheet.frustumCulled = false;
  const sheetScene = new THREE.Scene().add(sheet);
  const sheetCamera = new THREE.Camera();
  scene.background = cloth.texture;

  // Stars in a wide ring around the shaft, never inside or right in front of it.
  const pos = new Float32Array(STARS * 3), col = new Float32Array(STARS * 3);
  const tints = [0xffffff, 0xbfd8ff, 0xffe2c0, 0xd9c6ff].map(c => new THREE.Color(c));
  for (let i = 0; i < STARS; i++) {
    const angle = Math.random() * Math.PI * 2, radius = 9 + Math.random() * 45;
    pos.set([Math.cos(angle) * radius, BOTTOM + Math.random() * (TOP - BOTTOM), Math.sin(angle) * radius], i * 3);
    // Cubed: many faint ones, very few bright ones, as in a real sky.
    const tint = tints[i % tints.length].clone().multiplyScalar(0.06 + 0.8 * Math.random() ** 3);
    col.set(tint.toArray(), i * 3);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const stars = new THREE.Points(geo, new THREE.PointsMaterial(
    { size: 0.13, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  stars.frustumCulled = false;
  scene.add(stars);

  return {
    // a layer went: the nebula lights up for a moment
    pulse: (layers = 1) => { uniforms.pulse.value = Math.min(2, uniforms.pulse.value + layers); },

    // once per frame; `turn` = how far the shaft is turned, the sky turns with it
    update(dt, turn) {
      uniforms.time.value += dt;
      uniforms.aspect.value = renderer.domElement.width / renderer.domElement.height;
      uniforms.pulse.value *= Math.exp(-2.2 * dt);
      for (let i = 1; i < pos.length; i += 3) {
        pos[i] += DRIFT * dt;
        if (pos[i] > TOP) pos[i] -= TOP - BOTTOM;
      }
      geo.attributes.position.needsUpdate = true;
      stars.rotation.y = turn;
      renderer.setRenderTarget(cloth);
      renderer.render(sheetScene, sheetCamera);
      renderer.setRenderTarget(null);
    },
  };
}
