import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

const body = document.body;
const canvas = document.getElementById('scene');
const enterBtn = document.getElementById('enter');
const flash = document.getElementById('flash');
const backBtn = document.getElementById('back');
const MESSAGE = 'Nothing to see here..';
const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const rand = (a, b) => a + Math.random() * (b - a);
const clamp01 = (x) => Math.min(1, Math.max(0, x));
const lerp = THREE.MathUtils.lerp;
const easeInOut = (x) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);
const easeIn = (x) => x * x * x;

/* ------------------------------------------------------------------ */
/* Renderer                                                            */
/* ------------------------------------------------------------------ */
let renderer;
try {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
} catch (e) {
  body.classList.add('no-webgl');
  throw e;
}
const DPR = Math.min(window.devicePixelRatio || 1, 2);
renderer.setPixelRatio(DPR);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;

const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 400);
const env = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture;

const gateScene = new THREE.Scene();
const fountainScene = new THREE.Scene();
gateScene.environment = fountainScene.environment = env;
gateScene.fog = new THREE.Fog(0xffe0ec, 25, 90);
fountainScene.fog = new THREE.Fog(0xffe4d6, 25, 90);
const tickers = { gate: [], fountain: [] };

/* ------------------------------------------------------------------ */
/* Shared materials & shapes                                           */
/* ------------------------------------------------------------------ */
const marble = new THREE.MeshStandardMaterial({ color: 0xfbf6f0, roughness: 0.38 });
const gold = new THREE.MeshStandardMaterial({ color: 0xf5c766, metalness: 1, roughness: 0.22 });
const pink = new THREE.MeshStandardMaterial({ color: 0xff7aa8, emissive: 0xff3d7f, emissiveIntensity: 0.35, roughness: 0.3 });
const feather = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.6, emissive: 0xfff0f6, emissiveIntensity: 0.2, side: THREE.DoubleSide });
const cloudMat = new THREE.MeshLambertMaterial({ color: 0xffffff, emissive: 0xffe3ef, emissiveIntensity: 0.35 });

// heart: the classic bezier heart, flipped point-down and normalised to ~1 unit
const heartShape = new THREE.Shape()
  .moveTo(5, 5).bezierCurveTo(5, 5, 4, 0, 0, 0).bezierCurveTo(-6, 0, -6, 7, -6, 7)
  .bezierCurveTo(-6, 11, -3, 15.4, 5, 19).bezierCurveTo(12, 15.4, 16, 11, 16, 7)
  .bezierCurveTo(16, 7, 16, 0, 10, 0).bezierCurveTo(7, 0, 5, 5, 5, 5);
const heartGeo = new THREE.ExtrudeGeometry(heartShape, { depth: 4, bevelEnabled: true, bevelSize: 1.5, bevelThickness: 1.5, bevelSegments: 4, curveSegments: 24 })
  .center().rotateZ(Math.PI).scale(0.05, 0.05, 0.05);

// feathered wing, root at the origin, reaching +x / +y
const wingShape = new THREE.Shape()
  .moveTo(0, 0).bezierCurveTo(0.6, 0.9, 1.6, 1.4, 2.4, 1.5)
  .bezierCurveTo(2.0, 1.1, 2.2, 0.9, 2.0, 0.7).bezierCurveTo(1.8, 0.45, 1.9, 0.3, 1.6, 0.1)
  .bezierCurveTo(1.4, -0.15, 1.4, -0.3, 1.1, -0.4).bezierCurveTo(0.8, -0.5, 0.6, -0.6, 0.4, -0.5)
  .bezierCurveTo(0.2, -0.4, 0, -0.2, 0, 0);
const wingGeo = new THREE.ExtrudeGeometry(wingShape, { depth: 0.06, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.03, bevelSegments: 2, curveSegments: 20 });

function glowTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  grd.addColorStop(0, 'rgba(255,255,255,1)');
  grd.addColorStop(0.3, 'rgba(255,255,255,0.5)');
  grd.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grd;
  g.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
const glowTex = glowTexture();

function addSky(scene, top, mid, bottom) {
  scene.add(new THREE.Mesh(new THREE.SphereGeometry(200, 32, 16), new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: { uTop: { value: new THREE.Color(top) }, uMid: { value: new THREE.Color(mid) }, uBot: { value: new THREE.Color(bottom) } },
    vertexShader: /* glsl */`
      varying vec3 vP;
      void main() { vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
    `,
    fragmentShader: /* glsl */`
      uniform vec3 uTop, uMid, uBot;
      varying vec3 vP;
      void main() {
        vec3 c = vP.y > 0.0 ? mix(uMid, uTop, smoothstep(0.0, 0.55, vP.y)) : mix(uMid, uBot, smoothstep(0.0, 0.4, -vP.y));
        gl_FragColor = vec4(c, 1.0);
        #include <colorspace_fragment>
      }
    `,
  })));
}

const cloudGeo = new THREE.SphereGeometry(1, 20, 14);
function makeCloud(s) {
  const g = new THREE.Group();
  const n = 5 + Math.floor(Math.random() * 4);
  for (let i = 0; i < n; i++) {
    const m = new THREE.Mesh(cloudGeo, cloudMat);
    const f = i / (n - 1) - 0.5;
    const r = rand(0.5, 1.0) * (1 - Math.abs(f) * 0.6);
    m.scale.set(r * 1.2, r, r);
    m.position.set(f * 2.6 + rand(-0.2, 0.2), rand(0, 0.3) + (1 - Math.abs(f) * 2) * 0.35, rand(-0.3, 0.3));
    g.add(m);
  }
  g.scale.setScalar(s);
  return g;
}

function addSkyClouds(scene, list, n) {
  const clouds = [];
  for (let i = 0; i < n; i++) {
    const c = makeCloud(rand(1.5, 4));
    c.position.set(rand(-35, 35), rand(-4, 11), rand(-45, -8));
    c.userData.v = rand(0.15, 0.5);
    scene.add(c);
    clouds.push(c);
  }
  list.push((t, dt) => {
    for (const c of clouds) {
      c.position.x += c.userData.v * dt;
      if (c.position.x > 38) c.position.x = -38;
    }
  });
}

function addHearts(scene, list, n) {
  const hearts = [];
  for (let i = 0; i < n; i++) {
    const m = new THREE.Mesh(heartGeo, pink);
    m.position.set(rand(-14, 14), rand(-3, 10), rand(-16, -1.5));
    m.scale.setScalar(rand(0.15, 0.45));
    m.userData = { v: rand(0.2, 0.55), spin: rand(0.4, 1.2), ph: rand(0, 6.28) };
    scene.add(m);
    hearts.push(m);
  }
  list.push((t, dt) => {
    for (const m of hearts) {
      const u = m.userData;
      m.position.y += u.v * dt;
      if (m.position.y > 11) m.position.y = -3;
      m.position.x += Math.sin(t * 0.8 + u.ph) * dt * 0.2;
      m.rotation.y = t * u.spin + u.ph;
    }
  });
}

function addSparkles(scene, list, n, color) {
  const pos = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) pos.set([rand(-16, 16), rand(-2, 12), rand(-14, 4)], i * 3);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const mat = new THREE.PointsMaterial({ map: glowTex, color, size: 0.16, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
  const pts = new THREE.Points(geo, mat);
  scene.add(pts);
  list.push((t) => {
    pts.rotation.y = t * 0.02;
    mat.opacity = 0.6 + 0.4 * Math.sin(t * 2.0);
  });
}

function addLights(scene) {
  scene.add(new THREE.HemisphereLight(0xfff0f8, 0xffc8e0, 1.2));
  const sun = new THREE.DirectionalLight(0xfff2e0, 2.2);
  sun.position.set(4, 8, 6);
  scene.add(sun);
}

/* ------------------------------------------------------------------ */
/* Scene 1: the angel gate                                             */
/* ------------------------------------------------------------------ */
addSky(gateScene, 0x9ec5ff, 0xffd6e8, 0xfff3e6);
addLights(gateScene);
addSkyClouds(gateScene, tickers.gate, 24);
addHearts(gateScene, tickers.gate, 36);
addSparkles(gateScene, tickers.gate, 400, 0xffe9a8);

const gate = new THREE.Group();
gateScene.add(gate);
const PX = 1.5;      // pillar x
const DW = 1.26;     // door leaf width
const DH = 3.2;      // door leaf height
const mesh = (geo, mat, x, y, z, parent) => {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  parent.add(m);
  return m;
};

const gateWings = [];
for (const s of [-1, 1]) {
  mesh(new THREE.BoxGeometry(0.7, 0.3, 0.7), marble, s * PX, 0.15, 0, gate);
  mesh(new THREE.CylinderGeometry(0.22, 0.26, 3.5, 32), marble, s * PX, 2.05, 0, gate);
  mesh(new THREE.BoxGeometry(0.62, 0.2, 0.62), gold, s * PX, 3.9, 0, gate);
  mesh(heartGeo, gold, s * PX, 4.3, 0, gate).scale.setScalar(0.32);
  const w = mesh(wingGeo, feather, s * (PX + 0.2), 2.7, -0.15, gate);
  w.scale.set(s, 1, 1);
  gateWings.push(w);
}
mesh(new THREE.TorusGeometry(PX, 0.1, 16, 64, Math.PI), gold, 0, 3.9, 0, gate);
const topHeart = mesh(heartGeo, pink, 0, 3.9 + PX + 0.1, 0, gate);
topHeart.scale.setScalar(0.65);
const halo = mesh(new THREE.TorusGeometry(0.45, 0.05, 12, 48), gold, 0, 6.25, 0, gate);
halo.rotation.x = Math.PI / 2 - 0.35;

function makeDoor(dir) {
  // dir = +1: hinge on the left, leaf reaches right; -1: the mirror
  const pivot = new THREE.Group();
  pivot.position.set(-dir * 1.28, 0.3, 0);
  const at = (geo, mat, x, y, z = 0) => mesh(geo, mat, dir * x, y, z, pivot);
  for (const y of [0, DH * 0.45, DH]) at(new THREE.BoxGeometry(DW, 0.08, 0.08), gold, DW / 2, y);
  for (const x of [0.04, DW - 0.04]) at(new THREE.BoxGeometry(0.08, DH, 0.08), gold, x, DH / 2);
  const bar = new THREE.CylinderGeometry(0.022, 0.022, DH, 8);
  const tip = new THREE.ConeGeometry(0.04, 0.14, 8);
  for (let x = 0.2; x < DW - 0.1; x += 0.17) {
    at(bar, gold, x, DH / 2);
    at(tip, gold, x, DH + 0.1);
  }
  at(heartGeo, pink, DW * 0.55, DH * 0.68, 0.05).scale.setScalar(0.42);
  at(new THREE.PlaneGeometry(DW, DH), new THREE.MeshStandardMaterial({
    color: 0xffffff, transparent: true, opacity: 0.18, roughness: 0.15, side: THREE.DoubleSide, depthWrite: false,
  }), DW / 2, DH / 2, -0.03);
  gate.add(pivot);
  return pivot;
}
const leftDoor = makeDoor(1);
const rightDoor = makeDoor(-1);

// invisible box the pointer hits instead of the thin bars
const hitBox = mesh(new THREE.BoxGeometry(3.4, 4.6, 0.8), new THREE.MeshBasicMaterial({ visible: false }), 0, 2.2, 0, gate);

// heavenly light behind the doors
const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xfff1c9, transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending }));
glow.position.set(0, 2.0, -0.8);
glow.scale.setScalar(6);
gate.add(glow);

const raysUniforms = { uTime: { value: 0 }, uOpen: { value: 0 } };
mesh(new THREE.PlaneGeometry(16, 16), new THREE.ShaderMaterial({
  uniforms: raysUniforms,
  transparent: true,
  depthWrite: false,
  blending: THREE.AdditiveBlending,
  vertexShader: /* glsl */`
    varying vec2 vUv;
    void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
  `,
  fragmentShader: /* glsl */`
    uniform float uTime, uOpen;
    varying vec2 vUv;
    void main() {
      vec2 p = vUv - 0.5;
      float a = atan(p.y, p.x);
      float rays = pow(0.5 + 0.5 * sin(a * 14.0 + uTime * 0.4), 6.0) + 0.6 * pow(0.5 + 0.5 * sin(a * 9.0 - uTime * 0.3), 8.0);
      vec3 col = vec3(1.0, 0.9, 0.7) * rays * smoothstep(0.5, 0.05, length(p)) * (0.16 + uOpen * 0.9);
      gl_FragColor = vec4(col, 1.0);
      #include <colorspace_fragment>
    }
  `,
}), 0, 2.2, -1.3, gate);

// cloud floor the gate stands on
for (const [x, y, z, s] of [[-2.6, -0.3, 0.6, 1.3], [2.6, -0.3, 0.6, 1.3], [0, -0.7, 1.4, 1.1], [-5, -0.6, -1, 1.6], [5, -0.6, -1, 1.6], [0, -0.9, -1.5, 1.8]]) {
  const c = makeCloud(s);
  c.position.set(x, y, z);
  gateScene.add(c);
}

tickers.gate.push((t) => {
  gate.position.y = Math.sin(t * 0.8) * 0.06;
  topHeart.rotation.y = t * 0.8;
  topHeart.scale.setScalar(0.65 * (1 + 0.06 * Math.pow(Math.abs(Math.sin(t * 2.2)), 8))); // heartbeat
  halo.rotation.z = t * 0.5;
  gateWings.forEach((w, i) => { w.rotation.y = (i ? -1 : 1) * Math.sin(t * 1.6) * 0.18; });
  raysUniforms.uTime.value = t;
});

/* ------------------------------------------------------------------ */
/* Scene 2: statue spitting water on the message                       */
/* ------------------------------------------------------------------ */
addSky(fountainScene, 0xb7a8ff, 0xffd9c7, 0xfff4ea);
addLights(fountainScene);
addSkyClouds(fountainScene, tickers.fountain, 20);
addHearts(fountainScene, tickers.fountain, 18);
addSparkles(fountainScene, tickers.fountain, 250, 0xfff3c4);
const pinkLight = new THREE.PointLight(0xff8fbf, 6, 8);
fountainScene.add(pinkLight);

const MOUTH = new THREE.Vector3(0.36, 3.15, 0);
const statueWings = [];
function buildStatue() {
  const s = new THREE.Group();
  mesh(new THREE.CylinderGeometry(0.95, 1.0, 0.18, 40), marble, 0, 0.09, 0, s);
  mesh(new THREE.CylinderGeometry(0.7, 0.8, 1.0, 40), marble, 0, 0.68, 0, s);
  mesh(new THREE.CylinderGeometry(0.9, 0.85, 0.16, 40), marble, 0, 1.26, 0, s);
  mesh(new THREE.TorusGeometry(0.76, 0.04, 8, 48), gold, 0, 0.7, 0, s).rotation.x = Math.PI / 2;
  const robe = [[0, 0], [0.58, 0], [0.52, 0.35], [0.44, 0.8], [0.38, 1.15], [0.3, 1.4], [0.18, 1.5], [0.12, 1.58], [0, 1.62]];
  mesh(new THREE.LatheGeometry(robe.map(([x, y]) => new THREE.Vector2(x, y)), 40), marble, 0, 1.34, 0, s);
  mesh(new THREE.CylinderGeometry(0.1, 0.12, 0.2, 16), marble, 0, 3.0, 0, s);
  mesh(new THREE.SphereGeometry(0.3, 32, 24), marble, 0.02, 3.25, 0, s);
  for (const z of [-0.15, 0.15]) mesh(new THREE.SphereGeometry(0.12, 16, 12), marble, 0.2, 3.16, z, s); // puffed cheeks
  mesh(new THREE.TorusGeometry(0.05, 0.025, 10, 20), marble, 0.31, 3.15, 0, s).rotation.y = Math.PI / 2;
  const curl = new THREE.SphereGeometry(0.1, 12, 10);
  for (let i = 0; i < 9; i++) {
    const a = -0.3 + (i / 8) * 2.5;
    for (const z of [-0.13, 0, 0.13]) mesh(curl, marble, -Math.cos(a) * 0.25 - 0.03, 3.27 + Math.sin(a) * 0.25, z, s);
  }
  const arm = new THREE.CapsuleGeometry(0.08, 0.7, 6, 12);
  for (const z of [-0.36, 0.36]) mesh(arm, marble, 0.05, 2.45, z, s).rotation.x = Math.sign(z) * 0.15;
  for (const sgn of [-1, 1]) {
    const w = mesh(wingGeo, feather, -0.15, 2.45, sgn * 0.15, s);
    w.rotation.y = Math.PI + sgn * 0.7;
    w.scale.setScalar(0.65);
    statueWings.push(w);
  }
  mesh(new THREE.TorusGeometry(0.24, 0.03, 10, 40), gold, -0.05, 3.75, 0, s).rotation.x = Math.PI / 2;
  return s;
}
const statue = buildStatue();
fountainScene.add(statue);

await document.fonts.load('italic 600 200px "Cormorant Garamond"').catch(() => {});
function messageTexture() {
  const c = document.createElement('canvas');
  c.width = 2048; c.height = 512;
  const g = c.getContext('2d');
  g.font = 'italic 600 220px "Cormorant Garamond", Georgia, serif';
  const size = Math.min(220, (220 * 1900) / g.measureText(MESSAGE).width);
  g.font = `italic 600 ${size}px "Cormorant Garamond", Georgia, serif`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  const grd = g.createLinearGradient(0, 150, 0, 370);
  grd.addColorStop(0, '#fff4d6');
  grd.addColorStop(0.5, '#e9a53a');
  grd.addColorStop(1, '#d94f8a');
  g.shadowColor = 'rgba(255, 255, 255, 0.95)';
  g.shadowBlur = 24;
  g.fillStyle = grd;
  g.fillText(MESSAGE, 1024, 270);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}
const TW = 4.4, TH = 1.1;
const HIT = new THREE.Vector2(0.3, 0.64); // where the stream lands, in text uv
const textUniforms = { uMap: { value: messageTexture() }, uTime: { value: 0 }, uHit: { value: HIT } };
const text = new THREE.Mesh(new THREE.PlaneGeometry(TW, TH), new THREE.ShaderMaterial({
  uniforms: textUniforms,
  transparent: true,
  depthWrite: false,
  vertexShader: /* glsl */`
    varying vec2 vUv;
    void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
  `,
  fragmentShader: /* glsl */`
    uniform sampler2D uMap;
    uniform float uTime;
    uniform vec2 uHit;
    varying vec2 vUv;
    void main() {
      vec2 d = (vUv - uHit) * vec2(4.0, 1.0);
      float dist = length(d);
      float wave = sin(dist * 55.0 - uTime * 9.0) * exp(-dist * 3.5);
      vec2 uv = vUv + d / max(dist, 1e-3) * wave * vec2(0.0025, 0.01);
      vec4 c = texture2D(uMap, uv);
      // wet film around the impact and a trickle running down the letters
      float film = exp(-dist * 6.0) * (0.25 + 0.25 * wave);
      float wob = 0.01 * sin(vUv.y * 30.0 + uTime * 2.0);
      float drip = smoothstep(0.03, 0.0, abs(vUv.x - uHit.x + wob)) * step(vUv.y, uHit.y) * smoothstep(0.1, 0.4, vUv.y) * 0.35;
      vec3 water = vec3(0.7, 0.88, 1.0);
      vec3 col = c.rgb + water * max(wave, 0.0) * 0.4 * c.a;
      float a = max(c.a, film + drip);
      gl_FragColor = vec4(mix(water, col, c.a / max(a, 1e-3)), a);
      #include <colorspace_fragment>
    }
  `,
}));
fountainScene.add(text);

const streamUniforms = { uTime: { value: 0 }, uFrom: { value: new THREE.Vector3() }, uTo: { value: new THREE.Vector3() }, uPR: { value: DPR } };
const splashUniforms = { uTime: { value: 0 }, uHit: { value: new THREE.Vector3() }, uPR: { value: DPR } };
const DOT_FRAG = /* glsl */`
  varying float vA;
  void main() {
    float d = length(gl_PointCoord - 0.5);
    if (d > 0.5) discard;
    gl_FragColor = vec4(mix(vec3(1.0), vec3(0.45, 0.75, 1.0), d * 1.6), vA * smoothstep(0.5, 0.15, d));
    #include <colorspace_fragment>
  }
`;
function waterPoints(n, uniforms, attrs, vertexShader) {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
  for (const [name, size, fill] of attrs) {
    const a = new Float32Array(n * size);
    for (let i = 0; i < n; i++) a.set(fill(i), i * size);
    geo.setAttribute(name, new THREE.BufferAttribute(a, size));
  }
  const pts = new THREE.Points(geo, new THREE.ShaderMaterial({ uniforms, vertexShader, fragmentShader: DOT_FRAG, transparent: true, depthWrite: false }));
  pts.frustumCulled = false; // positions are computed in the shader
  fountainScene.add(pts);
}

waterPoints(1400, streamUniforms, [
  ['aPhase', 1, () => [Math.random()]],
  ['aJit', 3, () => [rand(-1, 1), rand(-1, 1), rand(-1, 1)]],
], /* glsl */`
  uniform float uTime, uPR;
  uniform vec3 uFrom, uTo;
  attribute float aPhase;
  attribute vec3 aJit;
  varying float vA;
  void main() {
    float s = fract(aPhase + uTime * 0.75);
    vec3 p = mix(uFrom, uTo, s);
    p.y += 3.2 * s * (1.0 - s) * (1.0 - 0.3 * s);   // spit up a little, then fall
    p += aJit * (0.015 + s * 0.1);
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * mv;
    gl_PointSize = (4.0 + 4.0 * (1.0 - s)) * uPR * (14.0 / -mv.z);
    vA = 0.85 * smoothstep(0.0, 0.04, s) * smoothstep(1.0, 0.93, s);
  }
`);

waterPoints(350, splashUniforms, [
  ['aPhase', 1, () => [Math.random()]],
  ['aDir', 3, () => new THREE.Vector3(rand(-1, 1), rand(0.5, 1.3), rand(0.2, 1)).normalize().multiplyScalar(rand(0.3, 1)).toArray()],
], /* glsl */`
  uniform float uTime, uPR;
  uniform vec3 uHit;
  attribute float aPhase;
  attribute vec3 aDir;
  varying float vA;
  void main() {
    float s = fract(aPhase + uTime * 1.4);
    vec3 p = uHit + aDir * s * 0.8;
    p.y -= 2.0 * s * s;
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * mv;
    gl_PointSize = 5.0 * uPR * (14.0 / -mv.z);
    vA = 0.8 * (1.0 - s);
  }
`);

const fountainClouds = [[-0.5, 0.2, 1.4], [1.0, 0, 1.2], [2.6, 0.1, 1.3], [-4.5, -0.6, 1.5], [4.5, -0.6, 1.5], [0, -0.8, 1.8]].map(([x, z, s]) => {
  const c = makeCloud(s);
  c.position.z = z;
  c.userData.x = x;
  fountainScene.add(c);
  return c;
});

tickers.fountain.push((t) => {
  streamUniforms.uTime.value = t;
  splashUniforms.uTime.value = t;
  textUniforms.uTime.value = t;
  statueWings.forEach((w, i) => { w.rotation.y = Math.PI + (i ? 0.7 : -0.7) + Math.sin(t * 1.4) * 0.12 * (i ? 1 : -1); });
  text.position.y = text.userData.y + Math.sin(t * 0.9) * 0.03;
});

/* ------------------------------------------------------------------ */
/* Layout                                                              */
/* ------------------------------------------------------------------ */
const gateView = { x: 0, y: 2.9, z: 12 };
const fountainView = { x: 0, y: 2, z: 12 };
const fitDistance = (w, h) => {
  const t = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
  return Math.max(h / 2 / t, w / 2 / (t * camera.aspect));
};

function layoutFountain(portrait) {
  let box;
  if (portrait) {
    statue.position.set(-1.0, 0.9, -0.4);
    text.position.set(0.25, -0.1, 0.8);
    text.scale.setScalar(0.72);
    box = [-2.5, 2.4, -0.7, 4.7];
  } else {
    statue.position.set(-2.6, 0, -0.4);
    text.position.set(1.1, 0.55, 0.6);
    text.scale.setScalar(1);
    box = [-4.1, 3.4, -0.4, 4.0];
  }
  text.rotation.x = -0.18;
  text.userData.y = text.position.y;
  const groundY = Math.min(statue.position.y, text.position.y - 0.6) - 1.9; // cloud tops stay below the text
  for (const c of fountainClouds) c.position.set(c.userData.x * (portrait ? 0.5 : 1), groundY, c.position.z);
  statue.updateMatrixWorld();
  text.updateMatrixWorld();
  streamUniforms.uFrom.value.copy(statue.localToWorld(MOUTH.clone()));
  const hit = text.localToWorld(new THREE.Vector3((HIT.x - 0.5) * TW, (HIT.y - 0.5) * TH, 0.02));
  streamUniforms.uTo.value.copy(hit);
  splashUniforms.uHit.value.copy(hit);
  pinkLight.position.set(hit.x, hit.y + 0.8, hit.z + 1.5);
  const [x0, x1, y0, y1] = box;
  Object.assign(fountainView, { x: (x0 + x1) / 2, y: (y0 + y1) / 2, z: fitDistance(x1 - x0, y1 - y0) * 1.08 });
}

function resize() {
  const w = window.innerWidth, h = window.innerHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  gateView.z = fitDistance(8.8, 7.6) * 1.05;
  layoutFountain(camera.aspect < 0.85);
}
window.addEventListener('resize', resize);
resize();
camera.position.set(gateView.x, gateView.y + 1.5, gateView.z + 6); // drift in on load

/* ------------------------------------------------------------------ */
/* Input & the opening sequence                                        */
/* ------------------------------------------------------------------ */
let state = 'idle'; // idle | opening | inside
let openT0 = 0;
let flashOutT0 = 0;
let doorOpen = 0;
let hover = false;
let backTimer = 0;
const startPos = new THREE.Vector3();
const pointer = new THREE.Vector2();
const ray = new THREE.Raycaster();

function pointAt(e) {
  pointer.set((e.clientX / window.innerWidth) * 2 - 1, -(e.clientY / window.innerHeight) * 2 + 1);
  ray.setFromCamera(pointer, camera);
  return state === 'idle' && ray.intersectObject(hitBox).length > 0;
}

function openGate() {
  if (state !== 'idle') return;
  state = 'opening';
  openT0 = performance.now();
  startPos.copy(camera.position);
  canvas.style.cursor = 'default';
  body.classList.add('opening');
}

function arrive() {
  state = 'inside';
  body.classList.remove('opening');
  body.classList.add('entered');
  camera.position.set(fountainView.x, fountainView.y + 1, fountainView.z + 4);
  flashOutT0 = performance.now();
  backTimer = setTimeout(() => backBtn.classList.add('show'), 2200);
}

function goBack() {
  clearTimeout(backTimer);
  state = 'idle';
  body.classList.remove('entered');
  backBtn.classList.remove('show');
  doorOpen = 0;
  raysUniforms.uOpen.value = 0;
  camera.position.set(gateView.x, gateView.y + 1, gateView.z + 5);
  enterBtn.focus({ preventScroll: true });
}

window.addEventListener('pointermove', (e) => {
  hover = pointAt(e);
  if (state === 'idle') canvas.style.cursor = hover ? 'pointer' : 'default';
});
canvas.addEventListener('click', (e) => { if (pointAt(e)) openGate(); });
enterBtn.addEventListener('click', openGate);
backBtn.addEventListener('click', goBack);
window.addEventListener('keydown', (e) => {
  if ((e.key === 'Enter' || e.key === ' ') && state === 'idle' && document.activeElement !== enterBtn) { e.preventDefault(); openGate(); }
});

/* ------------------------------------------------------------------ */
/* Loop                                                                */
/* ------------------------------------------------------------------ */
const clock = new THREE.Clock();
const DOOR_S = 1.8, FLY_DELAY = 1.3, FLY_S = 1.5;

function frame() {
  const dt = Math.min(clock.getDelta(), 0.05) * (reduced ? 0.4 : 1);
  const t = clock.elapsedTime * (reduced ? 0.4 : 1);
  const inside = state === 'inside';
  for (const f of tickers[inside ? 'fountain' : 'gate']) f(t, dt);

  if (state === 'opening') {
    const el = (performance.now() - openT0) / 1000;
    const d = easeInOut(clamp01(el / DOOR_S));
    doorOpen = Math.max(doorOpen, 1.6 * d);
    raysUniforms.uOpen.value = d;
    glow.material.opacity = 0.55 + 0.45 * d;
    glow.scale.setScalar(6 + 12 * d);
    const m = easeIn(clamp01((el - FLY_DELAY) / FLY_S));
    camera.position.set(lerp(startPos.x, 0, m), lerp(startPos.y, 1.9, m), lerp(startPos.z, -2, m));
    camera.lookAt(0, lerp(gateView.y, 1.9, m), camera.position.z - 8);
    flash.style.opacity = String(clamp01((m - 0.55) / 0.45));
    if (m >= 1) arrive();
  } else {
    if (state === 'idle') {
      doorOpen += ((hover ? 0.12 : 0) - doorOpen) * 0.08; // doors peek open on hover
      glow.material.opacity += ((hover ? 0.8 : 0.55) - glow.material.opacity) * 0.08;
      glow.scale.setScalar(6);
    }
    const v = inside ? fountainView : gateView;
    camera.position.x += (v.x + pointer.x * 0.5 - camera.position.x) * 0.04;
    camera.position.y += (v.y + pointer.y * 0.3 - camera.position.y) * 0.04;
    camera.position.z += (v.z - camera.position.z) * 0.04;
    camera.lookAt(v.x, v.y, 0);
  }
  leftDoor.rotation.y = doorOpen;
  rightDoor.rotation.y = -doorOpen;

  if (flashOutT0) {
    const f = Math.min(1, (performance.now() - flashOutT0) / 1200);
    flash.style.opacity = String(Math.pow(1 - f, 2));
    if (f >= 1) flashOutT0 = 0;
  }

  renderer.render(inside ? fountainScene : gateScene, camera);
  if (!body.classList.contains('ready')) body.classList.add('ready');
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
