// ╔════════════════════════════════════════════════════════════════════════════╗
// ║ Arcade glow — makes bright things shine like neon ("bloom")                ║
// ║                                                                            ║
// ║ What a camera does when light is too bright: it spills over the edges.     ║
// ║   1. draw the scene, but into a picture in memory instead of the screen    ║
// ║   2. keep only the bright spots of that picture                            ║
// ║   3. blur them, at three sizes: a tight halo, a wider one, a soft haze     ║
// ║   4. add the blur on top of the picture from step 1, that goes on screen   ║
// ║                                                                            ║
// ║ Use:  const glow = createGlow(renderer);                                   ║
// ║       glow.resize();                 after every renderer.setSize()        ║
// ║       glow.render(scene, camera);    instead of renderer.render()          ║
// ╚════════════════════════════════════════════════════════════════════════════╝
import * as THREE from 'three';

const VERTEX = `varying vec2 uv_; void main() { uv_ = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;

// Below `from` nothing glows, above `to` everything does, smooth in between.
const BRIGHT = `varying vec2 uv_; uniform sampler2D map; uniform float from, to;
  void main() {
    vec3 c = texture2D(map, uv_).rgb;
    gl_FragColor = vec4(c * smoothstep(from, to, max(c.r, max(c.g, c.b))), 1.0);
  }`;

// Gaussian blur in ONE direction. WHY two passes (across, then down) and not one:
// 9 + 9 looks into the picture per pixel instead of 9 x 9. Same result, much cheaper.
const BLUR = `varying vec2 uv_; uniform sampler2D map; uniform vec2 stride;
  void main() {
    vec3 c = texture2D(map, uv_).rgb * 0.227027;
    c += (texture2D(map, uv_ + stride).rgb       + texture2D(map, uv_ - stride).rgb)       * 0.194595;
    c += (texture2D(map, uv_ + stride * 2.0).rgb + texture2D(map, uv_ - stride * 2.0).rgb) * 0.121622;
    c += (texture2D(map, uv_ + stride * 3.0).rgb + texture2D(map, uv_ - stride * 3.0).rgb) * 0.054054;
    c += (texture2D(map, uv_ + stride * 4.0).rgb + texture2D(map, uv_ - stride * 4.0).rgb) * 0.016216;
    gl_FragColor = vec4(c, 1.0);
  }`;

// The bit of noise at the end hides the stripes that dark, soft gradients get on
// a screen with only 256 steps per colour.
const MIX = `varying vec2 uv_; uniform sampler2D map, halo, wide, haze; uniform float strength;
  float noise(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
  void main() {
    vec3 light = texture2D(halo, uv_).rgb + texture2D(wide, uv_).rgb + texture2D(haze, uv_).rgb;
    gl_FragColor = vec4(texture2D(map, uv_).rgb + light * strength, 1.0);
    #include <colorspace_fragment>
    gl_FragColor.rgb += (noise(gl_FragCoord.xy) - 0.5) / 255.0;
  }`;

export function createGlow(renderer, { strength = 0.7, from = 0.3, to = 0.85 } = {}) {
  const target = (samples = 0) => new THREE.WebGLRenderTarget(1, 1,
    { type: THREE.HalfFloatType, samples, depthBuffer: samples > 0 });
  const picture = target(4);                       // 4 samples = smooth edges
  const levels = [2, 4, 8].map(shrink => ({ shrink, a: target(), b: target() }));

  const pass = (fragmentShader, uniforms) => new THREE.ShaderMaterial({
    vertexShader: VERTEX, fragmentShader, depthTest: false, depthWrite: false,
    uniforms: Object.fromEntries(Object.entries(uniforms).map(([k, value]) => [k, { value }])),
  });
  const bright = pass(BRIGHT, { map: picture.texture, from, to });
  const blur = pass(BLUR, { map: null, stride: new THREE.Vector2() });
  const mix = pass(MIX, { map: picture.texture, halo: levels[0].a.texture,
                          wide: levels[1].a.texture, haze: levels[2].a.texture, strength });

  // A flat sheet that covers the whole screen; each pass is "paint this sheet".
  const sheet = new THREE.Mesh(new THREE.PlaneGeometry(2, 2));
  sheet.frustumCulled = false;
  const sheetScene = new THREE.Scene().add(sheet);
  const sheetCamera = new THREE.Camera();
  function paint(material, into) {
    sheet.material = material;
    renderer.setRenderTarget(into);
    renderer.render(sheetScene, sheetCamera);
  }
  function blurInto(source, into, x, y) {
    blur.uniforms.map.value = source.texture;
    blur.uniforms.stride.value.set(x / into.width, y / into.height);
    paint(blur, into);
  }

  function resize() {
    const size = renderer.getDrawingBufferSize(new THREE.Vector2());
    picture.setSize(size.x, size.y);
    for (const { shrink, a, b } of levels) {
      const w = Math.max(1, Math.ceil(size.x / shrink)), h = Math.max(1, Math.ceil(size.y / shrink));
      a.setSize(w, h); b.setSize(w, h);
    }
  }

  function render(scene, camera) {
    renderer.setRenderTarget(picture);
    renderer.render(scene, camera);
    paint(bright, levels[0].a);
    levels.forEach((level, i) => {
      // Each size starts from the one before, already blurred. Shrinking the sharp
      // picture straight to 1/8 would skip thin lines, and they would flicker.
      blurInto(i ? levels[i - 1].a : level.a, level.b, 1, 0);
      blurInto(level.b, level.a, 0, 1);
    });
    paint(mix, null);
  }

  resize();
  return { resize, render };
}
