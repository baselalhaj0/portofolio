import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

const body = document.body;
const canvas = document.getElementById('scene');
const enterBtn = document.getElementById('enter');
const flash = document.getElementById('flash');
const typed = document.getElementById('typed');
const backBtn = document.getElementById('back');
const MESSAGE = 'Nothing to see here..';
const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/* ------------------------------------------------------------------ */
/* Renderer                                                            */
/* ------------------------------------------------------------------ */
let renderer;
try {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
} catch (e) {
  body.classList.add('no-webgl');
  typed.textContent = MESSAGE;
  throw e;
}
const DPR = Math.min(window.devicePixelRatio || 1, 2);
renderer.setPixelRatio(DPR);
renderer.setClearColor(0x000000, 1);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(50, 1, 0.05, 200);
const CAM_Z = 6;
camera.position.set(0, 0, CAM_Z);

const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
const bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.55, 0.18, 0.5);
composer.addPass(bloom);
composer.addPass(new OutputPass());

/* ------------------------------------------------------------------ */
/* Glyph atlas: "0" | "1"                                              */
/* ------------------------------------------------------------------ */
await document.fonts.load('700 52px "JetBrains Mono"').catch(() => {});
function makeAtlas() {
  const c = document.createElement('canvas');
  c.width = 128; c.height = 64;
  const g = c.getContext('2d');
  g.fillStyle = '#fff';
  g.font = '700 52px "JetBrains Mono", monospace';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText('0', 32, 35);
  g.fillText('1', 96, 35);
  const tex = new THREE.CanvasTexture(c);
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  return tex;
}
const atlas = makeAtlas();

const GLYPH_FRAG = /* glsl */`
  uniform sampler2D uAtlas;
  varying vec3 vColor;
  varying float vAlpha;
  varying float vGlyph;
  void main() {
    vec2 uv = vec2(gl_PointCoord.x, 1.0 - gl_PointCoord.y);
    uv.x = uv.x * 0.5 + vGlyph * 0.5;
    float a = texture2D(uAtlas, uv).a * vAlpha;
    if (a < 0.02) discard;
    gl_FragColor = vec4(vColor * a, a);
  }
`;

/* ------------------------------------------------------------------ */
/* Portal: spiral of binary digits                                     */
/* ------------------------------------------------------------------ */
const portal = new THREE.Group();
scene.add(portal);
const PORTAL_R = 1.9;

const N = 7000;
const pGeo = new THREE.BufferGeometry();
const aLife = new Float32Array(N);
const aTheta = new Float32Array(N);
const aSpeed = new Float32Array(N);
const aGlyph = new Float32Array(N);
const aSize = new Float32Array(N);
const aSeed = new Float32Array(N);
const ARMS = 3;
for (let i = 0; i < N; i++) {
  aLife[i] = Math.random();
  const arm = (i % ARMS) / ARMS * Math.PI * 2;
  // gaussian-ish spread around each arm
  const spread = (Math.random() + Math.random() + Math.random() - 1.5) * 0.9;
  aTheta[i] = arm + spread;
  aSpeed[i] = 0.7 + Math.random() * 0.6;
  aGlyph[i] = Math.random() < 0.5 ? 0 : 1;
  aSize[i] = 0.55 + Math.random() * 0.9;
  aSeed[i] = Math.random();
}
pGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 3), 3));
pGeo.setAttribute('aLife', new THREE.BufferAttribute(aLife, 1));
pGeo.setAttribute('aTheta', new THREE.BufferAttribute(aTheta, 1));
pGeo.setAttribute('aSpeed', new THREE.BufferAttribute(aSpeed, 1));
pGeo.setAttribute('aGlyph', new THREE.BufferAttribute(aGlyph, 1));
pGeo.setAttribute('aSize', new THREE.BufferAttribute(aSize, 1));
pGeo.setAttribute('aSeed', new THREE.BufferAttribute(aSeed, 1));
pGeo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 10);

const portalUniforms = {
  uTime: { value: 0 },
  uEnter: { value: 0 },
  uRadius: { value: PORTAL_R },
  uAtlas: { value: atlas },
  uPixelRatio: { value: DPR },
  uScale: { value: 1 },
};

const portalMat = new THREE.ShaderMaterial({
  uniforms: portalUniforms,
  transparent: true,
  depthWrite: false,
  blending: THREE.AdditiveBlending,
  vertexShader: /* glsl */`
    uniform float uTime;
    uniform float uEnter;
    uniform float uRadius;
    uniform float uPixelRatio;
    uniform float uScale;
    attribute float aLife;
    attribute float aTheta;
    attribute float aSpeed;
    attribute float aGlyph;
    attribute float aSize;
    attribute float aSeed;
    varying vec3 vColor;
    varying float vAlpha;
    varying float vGlyph;

    void main() {
      float t = uTime;
      float boost = 1.0 + uEnter * 5.0;
      // particles drift inward and respawn at the rim
      float life = fract(aLife + t * 0.045 * aSpeed * boost);
      float r = mix(0.06, 1.0, 1.0 - life);

      // logarithmic spiral arms, spinning faster near the core
      float ang = aTheta - 2.6 * log(r) + t * (0.55 + 0.35 / (r + 0.2)) * aSpeed * boost;

      // wobbly, slime-like rim
      float wob = 1.0 + 0.022 * sin(ang * 3.0 + t * 1.3) + 0.014 * sin(ang * 7.0 - t * 2.1 + aSeed * 6.0);
      float rr = r * wob * uRadius;

      vec3 pos = vec3(cos(ang) * rr, sin(ang) * rr, 0.0);
      // funnel: the core sinks away from the viewer
      pos.z = -pow(1.0 - r, 2.0) * 2.4 + (aSeed - 0.5) * 0.12;

      vec4 mv = modelViewMatrix * vec4(pos, 1.0);
      gl_Position = projectionMatrix * mv;
      gl_PointSize = aSize * 13.0 * uPixelRatio * uScale * (6.0 / -mv.z) * mix(0.55, 1.0, r);

      // flicker digits: occasionally swap 0 <-> 1
      float flick = step(0.93, fract(sin(floor(t * 6.0 + aSeed * 50.0) * 12.9898 + aSeed * 78.233) * 43758.5453));
      vGlyph = abs(aGlyph - flick);

      vec3 rim = vec3(0.10, 0.85, 0.30);
      vec3 core = vec3(0.80, 1.00, 0.45);
      vColor = mix(core, rim, smoothstep(0.1, 0.9, r));
      vColor += vec3(0.5) * step(0.985, aSeed); // a few hot white digits
      float fadeRim = smoothstep(1.0, 0.86, r);
      float fadeCore = smoothstep(0.06, 0.22, r);
      vAlpha = fadeRim * fadeCore * mix(0.3, 0.8, aSeed);
    }
  `,
  fragmentShader: GLYPH_FRAG,
});
const portalPoints = new THREE.Points(pGeo, portalMat);
portal.add(portalPoints);

/* Swirling energy disk + rim glow behind the digits */
const diskUniforms = { uTime: { value: 0 }, uEnter: { value: 0 } };
const disk = new THREE.Mesh(
  new THREE.PlaneGeometry(PORTAL_R * 2.9, PORTAL_R * 2.9),
  new THREE.ShaderMaterial({
    uniforms: diskUniforms,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */`
      varying vec2 vUv;
      void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
    `,
    fragmentShader: /* glsl */`
      uniform float uTime;
      uniform float uEnter;
      varying vec2 vUv;

      float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float noise(vec2 p) {
        vec2 i = floor(p), f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(mix(hash(i), hash(i + vec2(1, 0)), u.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), u.x), u.y);
      }
      float fbm(vec2 p) {
        float v = 0.0, a = 0.5;
        for (int i = 0; i < 5; i++) { v += a * noise(p); p *= 2.03; a *= 0.5; }
        return v;
      }

      void main() {
        vec2 p = (vUv - 0.5) * 2.9;          // portal radius == 1.0
        float r = length(p);
        float a = atan(p.y, p.x);
        float t = uTime * (1.0 + uEnter * 4.0);

        // swirl coordinates
        float sw = a + 2.6 * log(max(r, 0.02)) + t * 0.9;
        vec2 q = vec2(cos(sw), sin(sw)) * (1.5 + r * 2.0);
        float n = fbm(q * 1.4 + vec2(t * 0.15, -t * 0.1));
        float bands = 0.5 + 0.5 * sin(sw * 3.0 + n * 4.0);

        float edge = 1.0 + 0.022 * sin(a * 3.0 + uTime * 1.3) + 0.014 * sin(a * 7.0 - uTime * 2.1) + (fbm(vec2(cos(a), sin(a)) * 1.6 + vec2(uTime * 0.35, -uTime * 0.2)) - 0.5) * 0.1;
        float inside = smoothstep(edge, edge - 0.05, r);
        float rimLine = exp(-pow((r - edge) * 24.0, 2.0));
        float halo = exp(-max(r - edge, 0.0) * 5.0) * (1.0 - inside);

        vec3 deep = vec3(0.0, 0.07, 0.02);
        vec3 mid = vec3(0.05, 0.6, 0.15);
        vec3 bright = vec3(0.65, 1.0, 0.35);

        vec3 col = mix(deep, mid, n * bands) * inside * 0.6;
        col += bright * pow(n * bands, 3.0) * inside * 0.45;
        col += vec3(0.85, 1.0, 0.6) * exp(-r * 6.0) * 0.3;       // hot core
        col += vec3(0.55, 1.0, 0.3) * rimLine * 0.75;              // rim
        col += vec3(0.05, 0.6, 0.2) * halo * 0.15;                 // outer glow
        float alpha = clamp(max(max(inside, rimLine), halo), 0.0, 1.0);
        gl_FragColor = vec4(col, alpha);
      }
    `,
  }),
);
disk.position.z = -0.25;
portal.add(disk);

/* ------------------------------------------------------------------ */
/* Background: stars + distant binary rain                             */
/* ------------------------------------------------------------------ */
const STARS = 1800;
const sGeo = new THREE.BufferGeometry();
const sPos = new Float32Array(STARS * 3);
const sCol = new Float32Array(STARS * 3);
for (let i = 0; i < STARS; i++) {
  const u = Math.random() * 2 - 1, th = Math.random() * Math.PI * 2;
  const rad = 40 + Math.random() * 60;
  const s = Math.sqrt(1 - u * u);
  sPos.set([Math.cos(th) * s * rad, u * rad, Math.sin(th) * s * rad - 20], i * 3);
  const g = 0.55 + Math.random() * 0.45;
  sCol.set(Math.random() < 0.25 ? [0.5 * g, g, 0.6 * g] : [g, g, g], i * 3);
}
sGeo.setAttribute('position', new THREE.BufferAttribute(sPos, 3));
sGeo.setAttribute('color', new THREE.BufferAttribute(sCol, 3));
function makeDot() {
  const c = document.createElement('canvas');
  c.width = c.height = 32;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(16, 16, 0, 16, 16, 16);
  grd.addColorStop(0, 'rgba(255,255,255,1)');
  grd.addColorStop(0.35, 'rgba(255,255,255,0.6)');
  grd.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grd;
  g.fillRect(0, 0, 32, 32);
  return new THREE.CanvasTexture(c);
}
const stars = new THREE.Points(sGeo, new THREE.PointsMaterial({
  map: makeDot(), size: 0.35, vertexColors: true, transparent: true, opacity: 0.75, depthWrite: false, sizeAttenuation: true,
}));
scene.add(stars);

const RAIN = 900;
const rGeo = new THREE.BufferGeometry();
const rBase = new Float32Array(RAIN * 3);
const rSpeed = new Float32Array(RAIN);
const rGlyph = new Float32Array(RAIN);
const rSeed = new Float32Array(RAIN);
for (let i = 0; i < RAIN; i++) {
  rBase.set([(Math.random() - 0.5) * 60, Math.random() * 40, -12 - Math.random() * 30], i * 3);
  rSpeed[i] = 0.8 + Math.random() * 2.2;
  rGlyph[i] = Math.random() < 0.5 ? 0 : 1;
  rSeed[i] = Math.random();
}
rGeo.setAttribute('position', new THREE.BufferAttribute(rBase, 3));
rGeo.setAttribute('aSpeed', new THREE.BufferAttribute(rSpeed, 1));
rGeo.setAttribute('aGlyph', new THREE.BufferAttribute(rGlyph, 1));
rGeo.setAttribute('aSeed', new THREE.BufferAttribute(rSeed, 1));
rGeo.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0, -25), 80);
const rainUniforms = { uTime: { value: 0 }, uAtlas: { value: atlas }, uPixelRatio: { value: DPR }, uBright: { value: 0.35 } };
const rain = new THREE.Points(rGeo, new THREE.ShaderMaterial({
  uniforms: rainUniforms,
  transparent: true,
  depthWrite: false,
  blending: THREE.AdditiveBlending,
  vertexShader: /* glsl */`
    uniform float uTime;
    uniform float uPixelRatio;
    uniform float uBright;
    attribute float aSpeed;
    attribute float aGlyph;
    attribute float aSeed;
    varying vec3 vColor;
    varying float vAlpha;
    varying float vGlyph;
    void main() {
      vec3 p = position;
      p.y = 20.0 - mod(p.y + uTime * aSpeed, 40.0);
      vec4 mv = modelViewMatrix * vec4(p, 1.0);
      gl_Position = projectionMatrix * mv;
      gl_PointSize = 22.0 * uPixelRatio * (6.0 / -mv.z);
      float flick = step(0.9, fract(sin(floor(uTime * 4.0 + aSeed * 30.0) * 91.17) * 4375.5));
      vGlyph = abs(aGlyph - flick);
      vColor = vec3(0.15, 0.95, 0.4);
      vAlpha = uBright * (0.35 + 0.65 * aSeed) * smoothstep(20.0, 14.0, abs(p.y));
    }
  `,
  fragmentShader: GLYPH_FRAG,
}));
scene.add(rain);

/* ------------------------------------------------------------------ */
/* Layout & input                                                      */
/* ------------------------------------------------------------------ */
let baseScale = 1;
function resize() {
  const w = window.innerWidth, h = window.innerHeight;
  renderer.setSize(w, h, false);
  composer.setSize(w, h);
  bloom.setSize(w, h);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  // keep the portal inside the viewport on narrow screens
  const halfH = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * CAM_Z;
  const halfW = halfH * camera.aspect;
  baseScale = Math.min(1, (halfW * 0.86) / (PORTAL_R * 1.12), (halfH * 0.68) / (PORTAL_R * 1.12));
  portal.scale.setScalar(baseScale);
  portalUniforms.uScale.value = baseScale;
  portal.position.y = h > w ? 0.35 : 0.2;
}
window.addEventListener('resize', resize);
resize();

const pointer = new THREE.Vector2();
window.addEventListener('pointermove', (e) => {
  pointer.set((e.clientX / window.innerWidth) * 2 - 1, -(e.clientY / window.innerHeight) * 2 + 1);
});

/* ------------------------------------------------------------------ */
/* Enter / exit sequence                                               */
/* ------------------------------------------------------------------ */
let state = 'idle';           // idle | entering | inside
let enterT0 = 0;
const ENTER_MS = 1900;
let typeToken = 0;
let flashOutT0 = 0;

async function typeMessage() {
  const token = ++typeToken;
  typed.textContent = '';
  backBtn.classList.remove('show');
  await sleep(250);
  for (let i = 1; i <= MESSAGE.length; i++) {
    if (token !== typeToken) return;
    typed.textContent = MESSAGE.slice(0, i);
    await sleep(reduced ? 0 : 60 + Math.random() * 70);
  }
  await sleep(600);
  if (token === typeToken) backBtn.classList.add('show');
}

function enter() {
  if (state !== 'idle') return;
  state = 'entering';
  enterT0 = performance.now();
  body.classList.add('entering');
}

function finishEnter() {
  state = 'inside';
  body.classList.remove('entering');
  body.classList.add('entered');
  portal.visible = false;
  portalUniforms.uEnter.value = 0;
  diskUniforms.uEnter.value = 0;
  camera.position.z = CAM_Z;
  bloom.strength = 0.55;
  rainUniforms.uBright.value = 1.0;
  flashOutT0 = performance.now();
  typeMessage();
}

function goBack() {
  typeToken++;
  state = 'idle';
  body.classList.remove('entered');
  portal.visible = true;
  rainUniforms.uBright.value = 0.35;
  portal.scale.setScalar(0.01);
  backBtn.classList.remove('show');
}

enterBtn.addEventListener('click', (e) => { e.stopPropagation(); enter(); });
canvas.addEventListener('click', enter);
backBtn.addEventListener('click', goBack);
window.addEventListener('keydown', (e) => {
  if ((e.key === 'Enter' || e.key === ' ') && state === 'idle' && document.activeElement !== backBtn) { e.preventDefault(); enter(); }
});

/* ------------------------------------------------------------------ */
/* Loop                                                                */
/* ------------------------------------------------------------------ */
const clock = new THREE.Clock();
const easeIn = (x) => x * x * x;
let readyShown = false;

function frame() {
  const dt = Math.min(clock.getDelta(), 0.05);
  const t = clock.elapsedTime * (reduced ? 0.35 : 1);

  portalUniforms.uTime.value = t;
  diskUniforms.uTime.value = t;
  rainUniforms.uTime.value = t;
  stars.rotation.y += dt * 0.004;
  stars.rotation.x += dt * 0.0015;

  // grow back in after "back to the portal"
  if (state === 'idle' && portal.scale.x < baseScale) {
    portal.scale.setScalar(Math.min(baseScale, portal.scale.x + (baseScale - portal.scale.x) * 0.08 + 0.002));
  }

  if (state === 'entering') {
    const k = Math.min(1, (performance.now() - enterT0) / ENTER_MS);
    const e = easeIn(k);
    portalUniforms.uEnter.value = e;
    diskUniforms.uEnter.value = e;
    camera.position.z = THREE.MathUtils.lerp(CAM_Z, 0.35, e);
    camera.position.y = THREE.MathUtils.lerp(camera.position.y, portal.position.y, 0.08);
    bloom.strength = 0.55 + e * 1.8;
    flash.style.opacity = String(Math.max(0, (k - 0.72) / 0.28));
    if (k >= 1) finishEnter();
  } else {
    // gentle parallax
    camera.position.x += (pointer.x * 0.35 - camera.position.x) * 0.04;
    camera.position.y += (pointer.y * 0.25 - camera.position.y) * 0.04;
  }
  camera.lookAt(0, state === 'entering' ? portal.position.y : 0, 0);

  // fade the warp flash out after arriving
  if (flashOutT0) {
    const f = Math.min(1, (performance.now() - flashOutT0) / 1000);
    flash.style.opacity = String(Math.pow(1 - f, 2));
    if (f >= 1) flashOutT0 = 0;
  }

  // idle breathing
  if (state === 'idle') portal.rotation.z = Math.sin(t * 0.3) * 0.05;

  composer.render();

  if (!readyShown) { readyShown = true; body.classList.add('ready'); }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
