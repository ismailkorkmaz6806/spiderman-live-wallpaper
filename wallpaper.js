import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';

// ============================================================
//  SPIDER-MAN 3D CINEMATIC LIVE WALLPAPER (Three.js r160)
//  - Close damped camera, subtle roll, dynamic speed FOV
//  - True pendulum motion + real building-facade web anchors
//  - Low orange sunset sun, blue ambient, soft shadows, ACES, fog
//  - Reflective glass + warm lit interior windows + InstancedMesh props
//  - Half-res subtle Bloom, measured speed feel, clouds & air motes
//  - 60 FPS optimized: DPR <= 1.5, InstancedMesh, pause on hidden tab
// ============================================================

const params = new URLSearchParams(window.location.search);
const initialMode = params.get('mode') || 'startup'; // 'startup' | 'shutdown' | 'loop'
const hideHudParam = params.get('hud') === '0' || params.get('wallpaper') === '1';

const container = document.getElementById('scene-container');
const overlayCanvas = document.getElementById('web-overlay');
const octx = overlayCanvas.getContext('2d');

let W = window.innerWidth;
let H = window.innerHeight;
let DPR = Math.min(window.devicePixelRatio || 1, 1.5);

const rand = (a, b) => a + Math.random() * (b - a);
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const lerp = (a, b, t) => a + (b - a) * t;
const damp = (a, b, lambda, dt) => lerp(a, b, 1 - Math.exp(-lambda * dt));

// --- Cinematic Lighting Presets (Default: Low Orange Sunset + Blue Ambient) ---
const THEMES = [
  {
    name: 'Gün Batımı',
    bg: 0xd98a5b,
    fog: 0xd69066,
    fogDensity: 0.0042,
    skyTop: '#162d59',
    skyMid: '#4f6d9e',
    skyHorizon: '#f09454',
    skyBot: '#f7b97e',
    sunHalo: 'rgba(255, 165, 80, 0.65)',
    hemiSky: 0x5c8de0,     // Cool blue sky ambient
    hemiGround: 0x3b2a24,  // Warm shadowed street bounce
    hemiInt: 1.0,
    dirColor: 0xff9b4a,    // Low orange sunset sun
    dirInt: 3.0,
    dirPos: [105, 48, -120],
    fillColor: 0x5288e0,
    fillInt: 0.85,
    glassColor: 0x162230,
    glassEmissive: 0x0a1018,
    litWinIntensity: 1.65,
    envInt: 0.82,
    bloomStrength: 0.32,
  },
  {
    name: 'Gündüz NYC',
    bg: 0x7cb8e8,
    fog: 0xb6d6f0,
    fogDensity: 0.0032,
    skyTop: '#1d5ca8',
    skyMid: '#5ea0dc',
    skyHorizon: '#c9e3f7',
    skyBot: '#dfeffb',
    sunHalo: 'rgba(255, 248, 225, 0.45)',
    hemiSky: 0xcde4ff,
    hemiGround: 0x4d545e,
    hemiInt: 1.25,
    dirColor: 0xfff6e5,
    dirInt: 2.5,
    dirPos: [85, 105, 60],
    fillColor: 0x8bb8e8,
    fillInt: 0.65,
    glassColor: 0x162436,
    glassEmissive: 0x070d14,
    litWinIntensity: 0.35,
    envInt: 0.9,
    bloomStrength: 0.22,
  },
  {
    name: 'Alacakaranlık',
    bg: 0x16223d,
    fog: 0x1e2e52,
    fogDensity: 0.0046,
    skyTop: '#081024',
    skyMid: '#1a3059',
    skyHorizon: '#4a5a85',
    skyBot: '#243559',
    sunHalo: 'rgba(170, 205, 255, 0.38)',
    hemiSky: 0x628cd4,
    hemiGround: 0x181f33,
    hemiInt: 0.95,
    dirColor: 0xb0d0ff,
    dirInt: 2.0,
    dirPos: [75, 78, -85],
    fillColor: 0xff7755,
    fillInt: 0.5,
    glassColor: 0x142033,
    glassEmissive: 0x1d2d45,
    litWinIntensity: 2.3,
    envInt: 0.58,
    bloomStrength: 0.42,
  },
];

// --- Authentic Spider-Man Suit Palettes ---
const SUITS = [
  {
    name: 'Klasik',
    red: 0xc91222,
    secondary: 0x0d2d75,
    frontLogo: 0x0b0c10,
    backLogo: 0xc91222,
    lens: 0xf7fbff,
    metalness: 0.14,
    roughness: 0.48,
  },
  {
    name: 'Doomsday',
    red: 0xa80d1b,
    secondary: 0x161a24,
    frontLogo: 0x090a0d,
    backLogo: 0xa80d1b,
    lens: 0xf7fbff,
    metalness: 0.22,
    roughness: 0.4,
  },
  {
    name: 'Symbiote',
    red: 0x11131a,
    secondary: 0x090a0f,
    frontLogo: 0xf4f7ff,
    backLogo: 0xf4f7ff,
    lens: 0xffffff,
    metalness: 0.32,
    roughness: 0.26,
  },
];

let themeIdx = 0;
let suitIdx = 0;
let camModeIdx = 0;
let fxEnabled = true;
const CAM_MODES = ['Sinematik', 'Geniş Açı', 'Yakın'];

// ============================================================
//  RENDERER, SOFT SHADOWS, ACES TONE MAPPING & HALF-RES BLOOM
// ============================================================
const renderer = new THREE.WebGLRenderer({
  antialias: true,
  powerPreference: 'high-performance',
  stencil: false,
});
renderer.setPixelRatio(DPR);
renderer.setSize(W, H);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.04;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
container.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(THEMES[0].bg);
scene.fog = new THREE.FogExp2(THEMES[0].fog, THEMES[0].fogDensity);

const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
scene.environmentIntensity = THEMES[0].envInt;

const camera = new THREE.PerspectiveCamera(48, W / H, 0.3, 540);
camera.position.set(0, 32, 22);

// Lightweight half-res UnrealBloomPass (high threshold so ONLY sun, lit windows & highlights bloom!)
const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
const bloomPass = new UnrealBloomPass(
  new THREE.Vector2(Math.floor(W * 0.5), Math.floor(H * 0.5)),
  THEMES[0].bloomStrength,
  0.45,
  0.82
);
composer.addPass(bloomPass);

// --- Low Orange Sunset Sun + Blue Sky Ambient + Soft Shadows ---
const hemiLight = new THREE.HemisphereLight(THEMES[0].hemiSky, THEMES[0].hemiGround, THEMES[0].hemiInt);
scene.add(hemiLight);

const dirLight = new THREE.DirectionalLight(THEMES[0].dirColor, THEMES[0].dirInt);
dirLight.position.set(...THEMES[0].dirPos);
dirLight.castShadow = true;
dirLight.shadow.mapSize.set(1024, 1024);
dirLight.shadow.camera.near = 10;
dirLight.shadow.camera.far = 260;
dirLight.shadow.camera.left = -65;
dirLight.shadow.camera.right = 65;
dirLight.shadow.camera.top = 75;
dirLight.shadow.camera.bottom = -45;
dirLight.shadow.bias = -0.0006;
scene.add(dirLight);
scene.add(dirLight.target);

const fillLight = new THREE.DirectionalLight(THEMES[0].fillColor, THEMES[0].fillInt);
fillLight.position.set(-70, 50, 40);
scene.add(fillLight);

// ============================================================
//  SKY DOME, VOLUMETRIC SUN HALO & SOFT DRIFTING CLOUDS
// ============================================================
function makeSkyTexture(theme) {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 512;
  const g = c.getContext('2d');
  const grad = g.createLinearGradient(0, 0, 0, 512);
  grad.addColorStop(0.0, theme.skyTop);
  grad.addColorStop(0.36, theme.skyMid);
  grad.addColorStop(0.66, theme.skyHorizon);
  grad.addColorStop(1.0, theme.skyBot);
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 512);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

const skyMat = new THREE.MeshBasicMaterial({ map: makeSkyTexture(THEMES[0]), side: THREE.BackSide, fog: false });
const skyDome = new THREE.Mesh(new THREE.SphereGeometry(470, 22, 14), skyMat);
scene.add(skyDome);

function makeSunGlowTexture(haloColor) {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(64, 64, 5, 64, 64, 64);
  grad.addColorStop(0, 'rgba(255, 250, 232, 1)');
  grad.addColorStop(0.24, haloColor);
  grad.addColorStop(1, 'rgba(255, 160, 80, 0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

const sunSpriteMat = new THREE.SpriteMaterial({
  map: makeSunGlowTexture(THEMES[0].sunHalo),
  transparent: true,
  depthWrite: false,
  fog: false,
});
const sunSprite = new THREE.Sprite(sunSpriteMat);
sunSprite.scale.set(150, 150, 1);
scene.add(sunSprite);

// Soft drifting sunset clouds in the sky
function makeCloudTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 128;
  const g = c.getContext('2d');
  const puffs = [
    [90, 70, 52],
    [130, 56, 60],
    [172, 68, 48],
    [128, 76, 56],
  ];
  for (const [x, y, r] of puffs) {
    const grad = g.createRadialGradient(x, y, r * 0.15, x, y, r);
    grad.addColorStop(0, 'rgba(255, 236, 218, 0.55)');
    grad.addColorStop(0.6, 'rgba(255, 210, 185, 0.22)');
    grad.addColorStop(1, 'rgba(255, 200, 170, 0)');
    g.fillStyle = grad;
    g.beginPath();
    g.arc(x, y, r, 0, Math.PI * 2);
    g.fill();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

const cloudMat = new THREE.SpriteMaterial({
  map: makeCloudTexture(),
  transparent: true,
  opacity: 0.65,
  depthWrite: false,
  fog: false,
});
const clouds = [];
for (let i = 0; i < 14; i++) {
  const sp = new THREE.Sprite(cloudMat);
  const w = rand(95, 190);
  sp.scale.set(w, w * 0.45, 1);
  const cx = rand(-240, 240);
  const cy = rand(95, 165);
  const czOff = rand(-340, -140);
  clouds.push({ sprite: sp, x: cx, y: cy, zOff: czOff, speed: rand(1.8, 4.2) });
  scene.add(sp);
}

// Sunlit floating atmospheric dust/mote particles
const MOTE_COUNT = 220;
const moteGeo = new THREE.BufferGeometry();
const motePos = new Float32Array(MOTE_COUNT * 3);
for (let i = 0; i < MOTE_COUNT; i++) {
  motePos[i * 3] = rand(-28, 28);
  motePos[i * 3 + 1] = rand(6, 72);
  motePos[i * 3 + 2] = rand(-140, 30);
}
moteGeo.setAttribute('position', new THREE.BufferAttribute(motePos, 3));
const motePoints = new THREE.Points(
  moteGeo,
  new THREE.PointsMaterial({
    color: 0xffe4c4,
    size: 0.34,
    transparent: true,
    opacity: 0.5,
    depthWrite: false,
  })
);
scene.add(motePoints);

// ============================================================
//  CHAOS CITY WEATHERED ASPHALT ROAD, SIDEWALKS & INSTANCED PROPS
// ============================================================
const CITY_SPAN = 380;
const ROAD_WIDTH = 24;
const ROAD_HALF_W = ROAD_WIDTH * 0.5; // 12
const SIDEWALK_W = 7.0;               // sidewalks +-12..+-19
const BUILDING_CLEAR_X = ROAD_HALF_W + SIDEWALK_W + 1.8; // 20.8

function createChaosCityRoadTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#23262e';
  ctx.fillRect(0, 0, 512, 512);

  const tracks = [68, 128, 178, 224, 288, 334, 384, 444];
  for (const tx of tracks) {
    const g = ctx.createLinearGradient(tx - 16, 0, tx + 16, 0);
    g.addColorStop(0, 'rgba(12,14,18,0)');
    g.addColorStop(0.5, 'rgba(12,14,18,0.28)');
    g.addColorStop(1, 'rgba(12,14,18,0)');
    ctx.fillStyle = g;
    ctx.fillRect(tx - 16, 0, 32, 512);
  }

  for (let i = 0; i < 6000; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const v = 24 + Math.floor(Math.random() * 34);
    ctx.fillStyle = `rgb(${v},${v + 1},${v + 4})`;
    ctx.fillRect(x, y, 2, 2);
  }

  ctx.strokeStyle = 'rgba(14,15,20,0.45)';
  ctx.lineWidth = 2;
  for (let i = 0; i < 4; i++) {
    const sy = Math.floor(Math.random() * 512);
    ctx.beginPath();
    ctx.moveTo(20, sy);
    ctx.lineTo(492, sy + (Math.random() - 0.5) * 14);
    ctx.stroke();
  }

  ctx.fillStyle = '#3d414a';
  ctx.fillRect(0, 0, 14, 512);
  ctx.fillRect(498, 0, 14, 512);

  ctx.fillStyle = 'rgba(242,245,250,0.82)';
  ctx.fillRect(22, 0, 7, 512);
  ctx.fillRect(483, 0, 7, 512);

  ctx.fillStyle = '#f2be35';
  ctx.fillRect(247, 0, 6, 512);
  ctx.fillRect(259, 0, 6, 512);

  ctx.fillStyle = 'rgba(238,242,248,0.72)';
  for (let y = 16; y < 512; y += 96) {
    ctx.fillRect(134, y, 5, 48);
    ctx.fillRect(373, y, 5, 48);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, (CITY_SPAN * 1.6) / 28);
  tex.anisotropy = 8;
  return tex;
}

function createChaosCitySidewalkTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#84878f';
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 1800; i++) {
    const v = 110 + Math.floor(Math.random() * 30);
    ctx.fillStyle = `rgb(${v},${v},${v + 3})`;
    ctx.fillRect(Math.random() * 256, Math.random() * 256, 2, 2);
  }
  ctx.strokeStyle = 'rgba(48,50,58,0.48)';
  ctx.lineWidth = 2;
  for (let p = 0; p < 256; p += 64) {
    ctx.beginPath(); ctx.moveTo(p, 0); ctx.lineTo(p, 256); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, p); ctx.lineTo(256, p); ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(34, 34);
  return tex;
}

const road = new THREE.Mesh(
  new THREE.PlaneGeometry(ROAD_WIDTH, CITY_SPAN * 1.6),
  new THREE.MeshStandardMaterial({ map: createChaosCityRoadTexture(), roughness: 0.7, metalness: 0.14 })
);
road.rotation.x = -Math.PI / 2;
road.position.y = 0.02;
road.receiveShadow = true;
scene.add(road);

const ground = new THREE.Mesh(
  new THREE.PlaneGeometry(650, CITY_SPAN * 1.6),
  new THREE.MeshStandardMaterial({ map: createChaosCitySidewalkTexture(), roughness: 0.9, metalness: 0 })
);
ground.rotation.x = -Math.PI / 2;
ground.receiveShadow = true;
scene.add(ground);

const curbMat = new THREE.MeshStandardMaterial({ color: 0x9ba0aa, roughness: 0.85 });
const leftCurb = new THREE.Mesh(new THREE.BoxGeometry(SIDEWALK_W, 0.36, CITY_SPAN * 1.6), curbMat);
leftCurb.position.set(-(ROAD_HALF_W + SIDEWALK_W * 0.5), 0.18, 0);
leftCurb.receiveShadow = true;
scene.add(leftCurb);

const rightCurb = new THREE.Mesh(new THREE.BoxGeometry(SIDEWALK_W, 0.36, CITY_SPAN * 1.6), curbMat);
rightCurb.position.set(ROAD_HALF_W + SIDEWALK_W * 0.5, 0.18, 0);
rightCurb.receiveShadow = true;
scene.add(rightCurb);

// --- InstancedMesh Streetlamps & Trees (5 draw calls instead of 100+!) ---
const PROP_PAIRS = 10;
const PROP_COUNT = PROP_PAIRS * 2;
const propSlots = [];
for (let i = 0; i < PROP_PAIRS; i++) {
  const z = 40 - i * (CITY_SPAN / PROP_PAIRS);
  propSlots.push({ side: -1, z }, { side: 1, z });
}

const poleInst = new THREE.InstancedMesh(
  new THREE.CylinderGeometry(0.11, 0.17, 8.8, 6),
  new THREE.MeshStandardMaterial({ color: 0x262c36, metalness: 0.75, roughness: 0.35 }),
  PROP_COUNT
);
poleInst.castShadow = true;

const armInst = new THREE.InstancedMesh(
  new THREE.BoxGeometry(2.4, 0.14, 0.14),
  poleInst.material,
  PROP_COUNT
);

const bulbInst = new THREE.InstancedMesh(
  new THREE.BoxGeometry(0.75, 0.18, 0.34),
  new THREE.MeshBasicMaterial({ color: 0xffefc2 }),
  PROP_COUNT
);

const trunkInst = new THREE.InstancedMesh(
  new THREE.CylinderGeometry(0.22, 0.32, 3.2, 6),
  new THREE.MeshStandardMaterial({ color: 0x4a3525, roughness: 0.92 }),
  PROP_COUNT
);
trunkInst.castShadow = true;

const canopyInst = new THREE.InstancedMesh(
  new THREE.DodecahedronGeometry(2.2, 1),
  new THREE.MeshStandardMaterial({ color: 0x2d5a34, roughness: 0.85 }),
  PROP_COUNT
);
canopyInst.castShadow = true;
canopyInst.receiveShadow = true;

scene.add(poleInst, armInst, bulbInst, trunkInst, canopyInst);

const _m4 = new THREE.Matrix4();
function updateInstancedStreetProps(camZ) {
  for (let i = 0; i < PROP_COUNT; i++) {
    const s = propSlots[i];
    if (s.z > camZ + 55) s.z -= CITY_SPAN;
    const lx = s.side * (ROAD_HALF_W + 1.3);
    _m4.makeTranslation(lx, 4.74, s.z);
    poleInst.setMatrixAt(i, _m4);

    _m4.makeTranslation(lx - s.side * 1.1, 9.04, s.z);
    armInst.setMatrixAt(i, _m4);

    _m4.makeTranslation(lx - s.side * 2.1, 8.92, s.z);
    bulbInst.setMatrixAt(i, _m4);

    const tx = s.side * (ROAD_HALF_W + 3.8);
    const tz = s.z - 19;
    _m4.makeTranslation(tx, 1.94, tz);
    trunkInst.setMatrixAt(i, _m4);

    _m4.makeTranslation(tx, 4.64, tz);
    canopyInst.setMatrixAt(i, _m4);
  }
  poleInst.instanceMatrix.needsUpdate = true;
  armInst.instanceMatrix.needsUpdate = true;
  bulbInst.instanceMatrix.needsUpdate = true;
  trunkInst.instanceMatrix.needsUpdate = true;
  canopyInst.instanceMatrix.needsUpdate = true;
}
updateInstancedStreetProps(camera.position.z);

// ============================================================
//  CHAOS CITY REAL 3D CARS (car.glb)
// ============================================================
const loader = new GLTFLoader();
const trafficCars = [];

loader.load(
  './car.glb',
  (gltf) => {
    const carSrc = gltf.scene;
    const cbox = new THREE.Box3().setFromObject(carSrc);
    const csize = new THREE.Vector3();
    const ccenter = new THREE.Vector3();
    cbox.getSize(csize);
    cbox.getCenter(ccenter);

    const maxHoriz = Math.max(csize.x, csize.z);
    const carScale = maxHoriz > 0.001 ? 4.6 / maxHoriz : 1;
    const isXLong = csize.x > csize.z;

    const paintPalette = [0x9e1b24, 0x1e448c, 0xd4a428, 0xdbe0e8, 0x1e222a, 0x265c42, 0x7c3a24];
    const lanes = [-8.6, -3.4, 3.4, 8.6];

    for (let i = 0; i < 16; i++) {
      const laneX = lanes[i % 4];
      const dir = laneX < 0 ? -1 : 1;
      const wrapper = new THREE.Group();
      const clone = carSrc.clone(true);
      clone.scale.setScalar(carScale);
      clone.position.set(-ccenter.x * carScale, -cbox.min.y * carScale, -ccenter.z * carScale);

      const paintHex = paintPalette[i % paintPalette.length];
      clone.traverse((obj) => {
        if (obj.isMesh && obj.material) {
          obj.castShadow = true;
          obj.receiveShadow = true;
          const mn = (obj.material.name || '').toLowerCase();
          if (mn.includes('body') || mn.includes('paint') || mn.includes('car') || mn.includes('metal')) {
            obj.material = obj.material.clone();
            obj.material.color.setHex(paintHex);
            obj.material.roughness = 0.25;
            obj.material.metalness = 0.55;
          }
        }
      });

      wrapper.add(clone);
      let yaw = dir === -1 ? Math.PI : 0;
      if (isXLong) yaw += Math.PI * 0.5;
      wrapper.rotation.y = yaw;
      wrapper.position.set(laneX, 0.04, 45 - i * (CITY_SPAN / 16) + rand(-6, 6));
      scene.add(wrapper);
      trafficCars.push({ mesh: wrapper, dir, speed: rand(12, 22) });
    }
  },
  undefined,
  (err) => console.warn('car.glb load warning:', err)
);

// ============================================================
//  REAL 3D BUILDING TOWERS + REFLECTIVE GLASS + WARM LIT WINDOWS
//  + VARIED HEIGHTS + INSTANCED ROOFTOP DETAILS!
// ============================================================
const buildingClones = [];     // { group, side, isBg, box }
const buildingGlassMats = [];
const litWindowMat = new THREE.MeshStandardMaterial({
  color: 0xffdca8,
  emissive: 0xffb35c,
  emissiveIntensity: THEMES[0].litWinIntensity,
  roughness: 0.25,
  metalness: 0.1,
});
const roofDetailMat = new THREE.MeshStandardMaterial({ color: 0x3a404a, roughness: 0.7, metalness: 0.4 });
const beaconMat = new THREE.MeshBasicMaterial({ color: 0xff2a44 });

loader.load(
  './buildings.glb',
  (gltf) => {
    const src = gltf.scene;
    const box = new THREE.Box3().setFromObject(src);
    const size = new THREE.Vector3();
    const center = new THREE.Vector3();
    box.getSize(size);
    box.getCenter(center);

    const targetH = 80;
    const baseScale = size.y > 0.001 ? targetH / size.y : 1;

    src.traverse((obj) => {
      if (obj.isMesh && obj.material) {
        obj.castShadow = true;
        obj.receiveShadow = true;
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        for (const m of mats) {
          const n = (m.name || '').toLowerCase();
          if (n.includes('glass') || n.includes('pane')) {
            m.color.setHex(THEMES[themeIdx].glassColor);
            m.roughness = 0.08;
            m.metalness = 0.9;
            m.envMapIntensity = 1.75;
            if (m.emissive) m.emissive.setHex(THEMES[themeIdx].glassEmissive);
            if (!buildingGlassMats.includes(m)) buildingGlassMats.push(m);
          } else {
            m.roughness = 0.84;
            m.metalness = 0.06;
          }
        }
      }
    });

    const pairs = 6;
    const zSpacing = CITY_SPAN / pairs;

    for (let i = 0; i < pairs; i++) {
      const zPos = 50 - i * zSpacing;
      for (const side of [-1, 1]) {
        const wrapper = new THREE.Group();
        const clone = src.clone(true);
        // Stronger height & width variety so skyline feels organic & architectural
        const hVar = rand(0.76, 1.34);
        const wVar = rand(0.92, 1.12);
        clone.scale.set(baseScale * wVar, baseScale * hVar, baseScale * wVar);
        clone.position.set(-center.x * baseScale * wVar, -box.min.y * baseScale * hVar, -center.z * baseScale * wVar);
        wrapper.add(clone);

        wrapper.rotation.y = (i % 2 === 0 ? 0 : Math.PI) + (side === 1 ? Math.PI * 0.5 : -Math.PI * 0.5);
        wrapper.position.set(side * 44, 0, zPos);
        wrapper.updateMatrixWorld(true);

        // Snap strictly outside sidewalk!
        const wb = new THREE.Box3().setFromObject(wrapper);
        if (side === -1) wrapper.position.x += (-BUILDING_CLEAR_X - wb.max.x) - rand(0.4, 3.0);
        else wrapper.position.x += (BUILDING_CLEAR_X - wb.min.x) + rand(0.4, 3.0);
        wrapper.updateMatrixWorld(true);
        const finalBox = new THREE.Box3().setFromObject(wrapper);

        // Add warm interior-lit apartment/office windows flush on avenue-facing facade (InstancedMesh!)
        const winCount = 16;
        const winInst = new THREE.InstancedMesh(new THREE.PlaneGeometry(2.2, 2.8), litWindowMat, winCount);
        const faceWorldX = side === -1 ? finalBox.max.x + 0.08 : finalBox.min.x - 0.08;
        const faceLocalPos = new THREE.Vector3();
        const qWin = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), side === -1 ? Math.PI * 0.5 : -Math.PI * 0.5);
        const sWin = new THREE.Vector3(1, 1, 1);

        for (let w = 0; w < winCount; w++) {
          faceLocalPos.set(
            faceWorldX,
            rand(10, finalBox.max.y - 8),
            rand(finalBox.min.z + 3, finalBox.max.z - 3)
          );
          wrapper.worldToLocal(faceLocalPos);
          // Compute local orientation facing the avenue
          const localQ = wrapper.quaternion.clone().invert().multiply(qWin);
          _m4.compose(faceLocalPos, localQ, sWin);
          winInst.setMatrixAt(w, _m4);
        }
        winInst.instanceMatrix.needsUpdate = true;
        wrapper.add(winInst);

        // Rooftop architectural details (tall antenna spire + blinking red beacon + AC unit)
        const roofY = finalBox.max.y;
        const spireH = rand(10, 22);
        const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.35, spireH, 6), roofDetailMat);
        const spireWorld = new THREE.Vector3(
          (finalBox.min.x + finalBox.max.x) * 0.5,
          roofY + spireH * 0.5,
          (finalBox.min.z + finalBox.max.z) * 0.5
        );
        wrapper.worldToLocal(spireWorld);
        spire.position.copy(spireWorld);
        wrapper.add(spire);

        const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.45, 6, 6), beaconMat);
        beacon.position.set(spireWorld.x, spireWorld.y + spireH * 0.5, spireWorld.z);
        wrapper.add(beacon);

        scene.add(wrapper);
        buildingClones.push({ group: wrapper, side, isBg: false, halfW: (finalBox.max.x - finalBox.min.x) * 0.5, topY: finalBox.max.y, innerX: side === -1 ? finalBox.max.x : finalBox.min.x });

        // Second-row background skyscrapers for deep NYC urban skyline
        if (i % 2 === 0) {
          const bgWrap = new THREE.Group();
          const bgClone = src.clone(true);
          const bgH = rand(1.15, 1.5);
          bgClone.scale.set(baseScale * 1.1, baseScale * bgH, baseScale * 1.1);
          bgClone.position.set(-center.x * baseScale * 1.1, -box.min.y * baseScale * bgH, -center.z * baseScale * 1.1);
          bgWrap.add(bgClone);
          bgWrap.rotation.y = side * Math.PI * 0.5;
          bgWrap.position.set(side * 94, 0, zPos - zSpacing * 0.45);
          scene.add(bgWrap);
          buildingClones.push({ group: bgWrap, side, isBg: true });
        }
      }
    }
  },
  undefined,
  (err) => {
    console.error('buildings.glb load error:', err);
    if (window.showBanner) window.showBanner('buildings.glb yüklenemedi: ' + (err.message || err));
  }
);

// ============================================================
//  REAL RIGGED SPIDER-MAN GLB + MIXAMO SKELETON
// ============================================================
const heroRoot = new THREE.Group();
scene.add(heroRoot);

const bones = {};
const restQuats = {};
const suitMats = {};
let glbLoaded = false;

const _tmpEuler = new THREE.Euler();
const _tmpQuat = new THREE.Quaternion();
const _targetQuat = new THREE.Quaternion();

function poseBone(key, rx, ry, rz, speed, dt) {
  const b = bones[key];
  const rq = restQuats[key];
  if (!b || !rq) return;
  _tmpEuler.set(rx, ry, rz, 'XYZ');
  _tmpQuat.setFromEuler(_tmpEuler);
  _targetQuat.copy(rq).multiply(_tmpQuat);
  b.quaternion.slerp(_targetQuat, 1 - Math.exp(-speed * dt));
}

function applySuitPalette(idx) {
  const s = SUITS[idx];
  if (suitMats.red) {
    suitMats.red.color.setHex(s.red);
    suitMats.red.metalness = s.metalness;
    suitMats.red.roughness = s.roughness;
    suitMats.red.emissive?.setHex(0x000000);
  }
  if (suitMats.secondary) {
    suitMats.secondary.color.setHex(s.secondary);
    suitMats.secondary.metalness = s.metalness + 0.04;
    suitMats.secondary.roughness = s.roughness + 0.04;
    suitMats.secondary.emissive?.setHex(0x000000);
  }
  if (suitMats.frontLogo) {
    suitMats.frontLogo.color.setHex(s.frontLogo);
    suitMats.frontLogo.metalness = 0.25;
    suitMats.frontLogo.roughness = 0.35;
  }
  if (suitMats.backLogo) {
    suitMats.backLogo.color.setHex(s.backLogo);
    suitMats.backLogo.metalness = 0.2;
    suitMats.backLogo.roughness = 0.38;
  }
  if (suitMats.lens) {
    suitMats.lens.color.setHex(s.lens);
    suitMats.lens.metalness = 0.08;
    suitMats.lens.roughness = 0.1;
    if (suitMats.lens.emissive) {
      suitMats.lens.emissive.setHex(0xeef6ff);
      suitMats.lens.emissiveIntensity = 0.35;
    }
  }
  if (suitMats.webShooter) {
    suitMats.webShooter.color.setHex(s.red);
    suitMats.webShooter.metalness = 0.45;
    suitMats.webShooter.roughness = 0.3;
  }
}

loader.load(
  './spiderman.glb',
  (gltf) => {
    const model = gltf.scene;
    const box = new THREE.Box3().setFromObject(model);
    const size = new THREE.Vector3();
    const center = new THREE.Vector3();
    box.getSize(size);
    box.getCenter(center);

    const targetHeight = 5.2;
    const scale = size.y > 0.001 ? targetHeight / size.y : 1;
    model.scale.setScalar(scale);
    model.position.set(-center.x * scale, -center.y * scale, -center.z * scale);

    model.traverse((obj) => {
      if (obj.isMesh && obj.material) {
        obj.frustumCulled = false;
        obj.castShadow = true;
        obj.receiveShadow = true;
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        for (const mat of mats) {
          const mn = (mat.name || '').toLowerCase();
          if (mn.includes('redsection')) suitMats.red = mat;
          else if (mn.includes('blacksection')) suitMats.secondary = mat;
          else if (mn.includes('frontlogo')) suitMats.frontLogo = mat;
          else if (mn.includes('backlogo')) suitMats.backLogo = mat;
          else if (mn.includes('lens')) suitMats.lens = mat;
          else if (mn.includes('webshooter')) suitMats.webShooter = mat;
        }
      }

      if (obj.isBone || (obj.name && obj.name.toLowerCase().includes('mixamorig'))) {
        const clean = obj.name.replace(/:/g, '').toLowerCase();
        const isFinger = /thumb|index|middle|ring|pinky|toe/.test(clean);
        if (!isFinger) {
          const rules = [
            ['hips', 'mixamorighips'],
            ['spine2', 'mixamorigspine2'],
            ['spine1', 'mixamorigspine1'],
            ['spine', 'mixamorigspine_'],
            ['neck', 'mixamorigneck'],
            ['head', 'mixamorighead_'],
            ['leftShoulder', 'mixamorigleftshoulder'],
            ['leftArm', 'mixamorigleftarm'],
            ['leftForeArm', 'mixamorigleftforearm'],
            ['leftHand', 'mixamoriglefthand'],
            ['rightShoulder', 'mixamorigrightshoulder'],
            ['rightArm', 'mixamorigrightarm'],
            ['rightForeArm', 'mixamorigrightforearm'],
            ['rightHand', 'mixamorigrighthand'],
            ['leftUpLeg', 'mixamorigleftupleg'],
            ['leftLeg', 'mixamorigleftleg'],
            ['leftFoot', 'mixamorigleftfoot'],
            ['rightUpLeg', 'mixamorigrightupleg'],
            ['rightLeg', 'mixamorigrightleg'],
            ['rightFoot', 'mixamorigrightfoot'],
          ];
          for (const [k, prefix] of rules) {
            if (clean.startsWith(prefix) && !bones[k]) {
              bones[k] = obj;
              restQuats[k] = obj.quaternion.clone();
            }
          }
        }
      }
    });

    heroRoot.add(model);
    glbLoaded = true;
    applySuitPalette(suitIdx);
  },
  undefined,
  (err) => {
    console.error('spiderman.glb load error:', err);
    if (window.showBanner) window.showBanner('spiderman.glb yüklenemedi: ' + (err.message || err));
  }
);

// --- 3D Crisp Silk Swing Web ---
const webGeo = new THREE.CylinderGeometry(0.055, 0.08, 1, 6);
webGeo.translate(0, 0.5, 0);
const swingWebMesh = new THREE.Mesh(webGeo, new THREE.MeshBasicMaterial({ color: 0xf7fbff }));
swingWebMesh.visible = false;
scene.add(swingWebMesh);

const anchorGlowMesh = new THREE.Mesh(
  new THREE.SphereGeometry(0.42, 8, 8),
  new THREE.MeshBasicMaterial({ color: 0xffffff })
);
anchorGlowMesh.visible = false;
scene.add(anchorGlowMesh);

const _handTmp = new THREE.Vector3();
function getHandWorldPos(side, outVec) {
  const handBone = side > 0 ? bones.rightHand : bones.leftHand;
  if (handBone) handBone.getWorldPosition(outVec);
  else outVec.copy(heroRoot.position).add(new THREE.Vector3(side * 1.1, 1.4, 0));
  return outVec;
}

function projectToScreen(worldPos) {
  const v = worldPos.clone().project(camera);
  return { x: (v.x * 0.5 + 0.5) * W, y: (-v.y * 0.5 + 0.5) * H };
}

// Find an ACTUAL foreground building facade point ahead of Spider-Man!
function findRealBuildingAnchor(side, fromPos) {
  let best = null;
  let bestScore = Infinity;

  for (const b of buildingClones) {
    if (b.isBg || b.side !== side) continue;
    const dz = fromPos.z - b.group.position.z; // positive when building is ahead (-Z)
    if (dz > 14 && dz < 75) {
      const score = Math.abs(dz - 34);
      if (score < bestScore) {
        bestScore = score;
        best = b;
      }
    }
  }

  if (best) {
    const anchorY = clamp(fromPos.y + rand(24, 36), 44, Math.max(48, best.topY - 4));
    const anchorZ = best.group.position.z + rand(-5, 5);
    return new THREE.Vector3(best.innerX, anchorY, anchorZ);
  }
  // Fallback before GLB finishes loading
  return new THREE.Vector3(
    side * BUILDING_CLEAR_X,
    clamp(fromPos.y + 30, 50, 78),
    fromPos.z - 32
  );
}

// ============================================================
//  PENDULUM SWING PHYSICS (FAST AT BOTTOM, SLOW AT APEX!)
// ============================================================
const spidey = {
  pos: new THREE.Vector3(-4, 34, 0),
  vel: new THREE.Vector3(4, -2, -24),
  state: 'SWING', // 'SWING' | 'GLIDE' | 'CAMERA_STARTUP' | 'CAMERA_SHUTDOWN'
  stateTimer: 0,
  swingSide: 1,
  swingCount: 0,
  anchor: new THREE.Vector3(BUILDING_CLEAR_X, 66, -32),
  webLen: 40,
  webExtend: 1,
  doFlip: false,
  flipProgress: 0,
  currentPitch: 0,
  currentYaw: Math.PI,
  currentBank: 0,
  currentSpeed: 24,

  shootWebToSide(side) {
    this.swingSide = side;
    const realAnchor = findRealBuildingAnchor(side, this.pos);
    this.anchor.copy(realAnchor);
    this.webLen = clamp(this.pos.distanceTo(this.anchor), 26, 52);
    this.webExtend = 0;
    this.state = 'SWING';
    this.stateTimer = 0;
    this.swingCount++;
  },

  update(dt) {
    this.stateTimer += dt;
    if (this.state === 'CAMERA_STARTUP' || this.state === 'CAMERA_SHUTDOWN') {
      swingWebMesh.visible = false;
      anchorGlowMesh.visible = false;
      return;
    }

    // Authentic pendulum gravity: accelerates naturally into bottom swoop, slows gracefully at apex!
    const gravity = 28;

    if (this.state === 'SWING') {
      this.webExtend = Math.min(1, this.webExtend + dt * 10);
      this.vel.y -= gravity * dt;

      // Gentle forward drive only while diving/bottoming out so pendulum speed feels physically earned
      const belowAnchor = this.pos.y < this.anchor.y - this.webLen * 0.45;
      const targetCruiseZ = belowAnchor ? -34 : -24;
      this.vel.z = damp(this.vel.z, targetCruiseZ, 1.15, dt);
      this.vel.x = damp(this.vel.x, this.swingSide * 7.5, 1.1, dt);
      this.pos.addScaledVector(this.vel, dt);

      // Taut pendulum constraint around the real building facade anchor
      const offset = _handTmp.subVectors(this.pos, this.anchor);
      const dist = offset.length();
      if (dist > this.webLen) {
        offset.normalize();
        this.pos.copy(this.anchor).addScaledVector(offset, this.webLen);
        const radialVel = this.vel.dot(offset);
        if (radialVel > 0) this.vel.addScaledVector(offset, -radialVel);
      }

      if (this.pos.y < 14) {
        this.pos.y = 14;
        this.vel.y = Math.max(this.vel.y, 10);
      }

      // Release cleanly on the upward swing rise (smooth apex transition!)
      if ((this.pos.z < this.anchor.z - 6 && this.vel.y > 4.0 && this.stateTimer > 1.3) || this.stateTimer > 2.3) {
        this.vel.y = clamp(this.vel.y + 7.5, 11, 15.5);
        this.vel.z = clamp(this.vel.z, -32, -24);
        this.vel.x = -this.swingSide * rand(5.0, 8.5);
        this.state = 'GLIDE';
        this.stateTimer = 0;
        this.doFlip = this.swingCount % 3 === 0;
        this.flipProgress = 0;
        this.swingSide *= -1;
      }
    } else if (this.state === 'GLIDE') {
      // Slow, weightless movie hang-time at top of arc!
      this.vel.y -= gravity * 0.68 * dt;
      this.vel.z = damp(this.vel.z, -21, 0.85, dt); // noticeably slower at apex!
      this.pos.addScaledVector(this.vel, dt);
      this.pos.x = clamp(this.pos.x, -(ROAD_HALF_W + 1), ROAD_HALF_W + 1);
      if (this.doFlip) {
        this.flipProgress = Math.min(1, this.stateTimer / 1.15);
      }

      if (this.stateTimer > 1.25 || (this.vel.y < -3.5 && this.stateTimer > 0.72) || this.pos.y < 22) {
        this.shootWebToSide(this.swingSide);
      }
    }

    this.currentSpeed = damp(this.currentSpeed, this.vel.length(), 4.0, dt);

    heroRoot.position.copy(this.pos);
    const targetYaw = Math.PI + clamp(this.vel.x * 0.024, -0.4, 0.4);
    const targetPitch = clamp(this.vel.y * 0.03, -0.42, 0.52) - 0.26;
    const targetBank = clamp(-this.vel.x * 0.036, -0.42, 0.42);

    this.currentYaw = damp(this.currentYaw, targetYaw, 4.5, dt);
    this.currentPitch = damp(this.currentPitch, targetPitch, 4.5, dt);
    this.currentBank = damp(this.currentBank, targetBank, 4.5, dt);

    if (this.state === 'GLIDE' && this.doFlip) {
      const easeFlip = this.flipProgress * this.flipProgress * (3 - 2 * this.flipProgress);
      heroRoot.rotation.set(easeFlip * Math.PI * 2, this.currentYaw, this.currentBank);
    } else {
      heroRoot.rotation.set(this.currentPitch, this.currentYaw, this.currentBank);
    }

    // Smooth Mixamo Skeleton Poses
    if (glbLoaded) {
      const t = performance.now() * 0.0035;
      const isRight = this.swingSide > 0;
      const sShoulder = isRight ? 'rightShoulder' : 'leftShoulder';
      const sArm = isRight ? 'rightArm' : 'leftArm';
      const sFore = isRight ? 'rightForeArm' : 'leftForeArm';
      const fShoulder = isRight ? 'leftShoulder' : 'rightShoulder';
      const fArm = isRight ? 'leftArm' : 'rightArm';
      const fFore = isRight ? 'leftForeArm' : 'rightForeArm';

      if (this.state === 'SWING') {
        poseBone('spine', 0.25, 0, this.swingSide * -0.12, 5.5, dt);
        poseBone('spine1', 0.2, 0, 0, 5.5, dt);
        poseBone('head', -0.3, this.swingSide * 0.18, 0, 5.5, dt);

        poseBone(sShoulder, 0, 0, this.swingSide * -0.35, 7, dt);
        poseBone(sArm, -1.78, 0, this.swingSide * -0.32, 7.5, dt);
        poseBone(sFore, 0, 0, this.swingSide * -0.15, 7.5, dt);

        poseBone(fShoulder, 0, 0, this.swingSide * 0.18, 6, dt);
        poseBone(fArm, 0.42, 0.3 * this.swingSide, this.swingSide * 0.5, 6.5, dt);
        poseBone(fFore, 0, 0, this.swingSide * 0.8, 6.5, dt);

        const leadUp = isRight ? 'rightUpLeg' : 'leftUpLeg';
        const leadKnee = isRight ? 'rightLeg' : 'leftLeg';
        const trailUp = isRight ? 'leftUpLeg' : 'rightUpLeg';
        const trailKnee = isRight ? 'leftLeg' : 'rightLeg';

        poseBone(leadUp, 1.35 + Math.sin(t) * 0.08, 0, this.swingSide * 0.16, 6.5, dt);
        poseBone(leadKnee, -1.8, 0, 0, 6.5, dt);
        poseBone(trailUp, -0.25 + Math.cos(t) * 0.08, 0, this.swingSide * -0.12, 6.5, dt);
        poseBone(trailKnee, -1.05, 0, 0, 6.5, dt);
      } else if (this.doFlip) {
        poseBone('spine', 0.5, 0, 0, 8, dt);
        poseBone('spine1', 0.42, 0, 0, 8, dt);
        poseBone('head', 0.2, 0, 0, 7, dt);
        poseBone('rightShoulder', 0, 0, 0, 7, dt);
        poseBone('leftShoulder', 0, 0, 0, 7, dt);
        poseBone('rightArm', -0.9, 0.35, 0.3, 8, dt);
        poseBone('leftArm', -0.9, -0.35, -0.3, 8, dt);
        poseBone('rightForeArm', 0, 0, -1.25, 8, dt);
        poseBone('leftForeArm', 0, 0, 1.25, 8, dt);
        poseBone('rightUpLeg', 1.6, 0, 0.15, 8, dt);
        poseBone('rightLeg', -2.05, 0, 0, 8, dt);
        poseBone('leftUpLeg', 1.5, 0, -0.15, 8, dt);
        poseBone('leftLeg', -1.95, 0, 0, 8, dt);
      } else {
        poseBone('spine', 0.18, 0, 0, 5.5, dt);
        poseBone('spine1', 0.12, 0, 0, 5.5, dt);
        poseBone('head', -0.22, 0, 0, 5.5, dt);
        poseBone('rightShoulder', 0, 0, -0.1, 6, dt);
        poseBone('leftShoulder', 0, 0, 0.1, 6, dt);
        poseBone('rightArm', -0.55, 0.4, -0.65, 6, dt);
        poseBone('leftArm', -0.55, -0.4, 0.65, 6, dt);
        poseBone('rightForeArm', 0, 0, -0.55, 6, dt);
        poseBone('leftForeArm', 0, 0, 0.55, 6, dt);
        poseBone('rightUpLeg', 1.05, 0, 0.2, 6, dt);
        poseBone('rightLeg', -1.5, 0, 0, 6, dt);
        poseBone('leftUpLeg', 0.35, 0, -0.18, 6, dt);
        poseBone('leftLeg', -0.95, 0, 0, 6, dt);
      }
    }

    if (this.state === 'SWING') {
      const handWorld = getHandWorldPos(this.swingSide, new THREE.Vector3());
      const endPos = new THREE.Vector3().lerpVectors(handWorld, this.anchor, this.webExtend);
      const dir = new THREE.Vector3().subVectors(endPos, handWorld);
      const len = dir.length();
      if (len > 0.1) {
        swingWebMesh.visible = true;
        swingWebMesh.position.copy(handWorld);
        swingWebMesh.scale.set(1, len, 1);
        swingWebMesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
      }
      anchorGlowMesh.visible = this.webExtend > 0.92;
      anchorGlowMesh.position.copy(this.anchor);
    } else {
      swingWebMesh.visible = false;
      anchorGlowMesh.visible = false;
    }
  },
};

// ============================================================
//  2D OVERLAY: SCREEN WEBS + MEASURED SPEED FEEL + SUBTLE VIGNETTE
// ============================================================
let shakeMag = 0;
let fadeOverlay = 0;

class ScreenWeb {
  constructor(x, y, radius, originX, originY, persist = false) {
    this.x = x;
    this.y = y;
    this.radius = radius;
    this.originX = originX;
    this.originY = originY;
    this.persist = persist;
    this.shootProgress = 0;
    this.expandProgress = 0;
    this.alpha = 1;
    this.age = 0;
    this.impacted = false;

    this.spokes = Math.floor(rand(10, 13));
    this.angles = Array.from({ length: this.spokes }, (_, i) => (i / this.spokes) * Math.PI * 2 + rand(-0.14, 0.14));
    this.spokeLens = this.angles.map(() => radius * rand(0.8, 1.15));
    this.rings = Math.floor(rand(5, 7));
    this.rotation = rand(0, Math.PI * 2);
  }

  update(dt) {
    this.age += dt;
    if (this.shootProgress < 1) {
      this.shootProgress = Math.min(1, this.shootProgress + dt * 8.0);
      if (this.shootProgress >= 1 && !this.impacted) {
        this.impacted = true;
        shakeMag = Math.max(shakeMag, 0.4);
      }
    } else {
      this.expandProgress = Math.min(1, this.expandProgress + dt * 6.5);
    }
    if (!this.persist && this.age > 3.0) {
      this.alpha = Math.max(0, this.alpha - dt * 0.65);
    }
    return this.alpha > 0.01;
  }

  draw() {
    octx.save();
    octx.globalAlpha = this.alpha;

    if (this.shootProgress < 1 || this.age < 0.35) {
      const sa = this.shootProgress < 1 ? 0.95 : Math.max(0, 1 - (this.age - 0.12) / 0.23);
      const cx = lerp(this.originX, this.x, this.shootProgress);
      const cy = lerp(this.originY, this.y, this.shootProgress);
      octx.globalAlpha = this.alpha * sa;
      octx.strokeStyle = '#ffffff';
      octx.lineWidth = 3.5;
      octx.beginPath();
      octx.moveTo(this.originX, this.originY);
      octx.lineTo(cx, cy);
      octx.stroke();
      octx.globalAlpha = this.alpha;
    }

    if (this.expandProgress > 0) {
      const ease = 1 - Math.pow(1 - this.expandProgress, 3);
      octx.translate(this.x, this.y);
      octx.rotate(this.rotation);

      octx.strokeStyle = 'rgba(20, 30, 48, 0.24)';
      octx.lineWidth = 4.2;
      for (let i = 0; i < this.spokes; i++) {
        const a = this.angles[i];
        const len = this.spokeLens[i] * ease;
        octx.beginPath();
        octx.moveTo(0, 0);
        octx.lineTo(Math.cos(a) * len, Math.sin(a) * len);
        octx.stroke();
      }

      octx.strokeStyle = 'rgba(255, 255, 255, 0.95)';
      octx.lineWidth = 2.2;
      for (let i = 0; i < this.spokes; i++) {
        const a = this.angles[i];
        const len = this.spokeLens[i] * ease;
        octx.beginPath();
        octx.moveTo(0, 0);
        octx.lineTo(Math.cos(a) * len, Math.sin(a) * len);
        octx.stroke();
      }

      octx.lineWidth = 1.6;
      octx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
      for (let r = 1; r <= this.rings; r++) {
        const frac = (r / (this.rings + 0.5)) * ease;
        octx.beginPath();
        for (let i = 0; i < this.spokes; i++) {
          const a1 = this.angles[i];
          const a2 = this.angles[(i + 1) % this.spokes];
          const l1 = this.spokeLens[i] * frac;
          const l2 = this.spokeLens[(i + 1) % this.spokes] * frac;
          const x1 = Math.cos(a1) * l1;
          const y1 = Math.sin(a1) * l1;
          const x2 = Math.cos(a2) * l2;
          const y2 = Math.sin(a2) * l2;
          if (i === 0) octx.moveTo(x1, y1);
          octx.quadraticCurveTo((x1 + x2) * 0.43, (y1 + y2) * 0.43, x2, y2);
        }
        octx.closePath();
        octx.stroke();
      }

      octx.fillStyle = '#ffffff';
      octx.beginPath();
      octx.arc(0, 0, 5.5 * ease, 0, Math.PI * 2);
      octx.fill();
    }
    octx.restore();
  }
}

let screenWebs = [];

// Measured subtle peripheral speed-streaks during fast bottom-of-swing swoop
const speedStreaks = Array.from({ length: 18 }, () => ({
  angle: rand(0, Math.PI * 2),
  r0: rand(0.36, 0.48),
  len: rand(0.08, 0.16),
  phase: rand(0, 1),
}));

function drawMeasuredSpeedFeel(speedIntensity, dt) {
  if (!fxEnabled || speedIntensity <= 0.02) return;
  const cx = W * 0.5;
  const cy = H * 0.5;
  const maxR = Math.hypot(cx, cy);
  octx.save();
  octx.strokeStyle = `rgba(255, 240, 220, ${speedIntensity * 0.18})`;
  octx.lineWidth = 1.4;
  for (const s of speedStreaks) {
    s.phase = (s.phase + dt * (1.8 + speedIntensity * 2.5)) % 1;
    const rStart = (s.r0 + s.phase * 0.14) * maxR;
    const rEnd = rStart + s.len * maxR * (0.6 + speedIntensity * 0.6);
    const ca = Math.cos(s.angle);
    const sa = Math.sin(s.angle);
    octx.beginPath();
    octx.moveTo(cx + ca * rStart, cy + sa * rStart);
    octx.lineTo(cx + ca * rEnd, cy + sa * rEnd);
    octx.stroke();
  }
  octx.restore();
}

// Subtle filmic edge vignette (creates gentle depth-of-field framing around the hero!)
function drawSubtleVignette() {
  if (!fxEnabled) return;
  const g = octx.createRadialGradient(W * 0.5, H * 0.5, Math.min(W, H) * 0.36, W * 0.5, H * 0.5, Math.max(W, H) * 0.74);
  g.addColorStop(0, 'rgba(0,0,0,0)');
  g.addColorStop(1, 'rgba(10, 14, 24, 0.28)');
  octx.fillStyle = g;
  octx.fillRect(0, 0, W, H);
}

// ============================================================
//  3D STARTUP & SHUTDOWN CAMERA SEQUENCES (?mode=startup preserved!)
// ============================================================
const seq = {
  active: null,
  t: 0,
  shotsFired: 0,
  shotsPlan: [],

  startStartup() {
    this.active = 'startup';
    this.t = 0;
    this.shotsFired = 0;
    screenWebs = [];
    fadeOverlay = 1;
    spidey.state = 'CAMERA_STARTUP';

    this.shotsPlan = [
      { time: 0.55, x: W * 0.25, y: H * 0.28, r: Math.min(W, H) * 0.24, side: -1 },
      { time: 0.98, x: W * 0.75, y: H * 0.34, r: Math.min(W, H) * 0.26, side: 1 },
      { time: 1.42, x: W * 0.48, y: H * 0.64, r: Math.min(W, H) * 0.28, side: 1 },
    ];
  },

  startShutdown() {
    this.active = 'shutdown';
    this.t = 0;
    this.shotsFired = 0;
    screenWebs = [];
    fadeOverlay = 0;
    spidey.state = 'CAMERA_SHUTDOWN';

    const baseR = Math.min(W, H) * 0.32;
    this.shotsPlan = [
      { time: 0.32, x: W * 0.22, y: H * 0.25, r: baseR * 0.95, side: -1 },
      { time: 0.62, x: W * 0.78, y: H * 0.28, r: baseR * 1.0, side: 1 },
      { time: 0.92, x: W * 0.26, y: H * 0.74, r: baseR * 1.05, side: -1 },
      { time: 1.22, x: W * 0.74, y: H * 0.72, r: baseR * 1.05, side: 1 },
      { time: 1.52, x: W * 0.50, y: H * 0.48, r: baseR * 1.38, side: 1 },
      { time: 1.82, x: W * 0.50, y: H * 0.50, r: baseR * 1.72, side: -1 },
    ];
  },

  update(dt) {
    if (!this.active) return;
    this.t += dt;

    const forward = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion);
    const right = new THREE.Vector3(1, 0, 0).applyQuaternion(camera.quaternion);
    const up = new THREE.Vector3(0, 1, 0).applyQuaternion(camera.quaternion);

    if (glbLoaded) {
      poseBone('spine', 0.32, 0, 0, 8, dt);
      poseBone('spine1', 0.22, 0, 0, 8, dt);
      poseBone('head', -0.22, 0, 0, 8, dt);
      poseBone('rightArm', -1.25, 0.55, 0.2, 10, dt);
      poseBone('leftArm', -1.25, -0.55, -0.2, 10, dt);
      poseBone('rightForeArm', 0, 0, -0.35, 10, dt);
      poseBone('leftForeArm', 0, 0, 0.35, 10, dt);
      poseBone('rightUpLeg', 1.45, 0, 0.22, 9, dt);
      poseBone('rightLeg', -1.95, 0, 0, 9, dt);
      poseBone('leftUpLeg', 1.15, 0, -0.22, 9, dt);
      poseBone('leftLeg', -1.65, 0, 0, 9, dt);
    }

    if (this.active === 'startup') {
      fadeOverlay = Math.max(0, 1 - this.t * 1.5);

      if (this.t < 1.85) {
        const p = clamp(this.t / 0.65, 0, 1);
        const ease = 1 - Math.pow(1 - p, 3);
        const dist = lerp(18, 8.6, ease);
        heroRoot.position
          .copy(camera.position)
          .addScaledVector(forward, dist)
          .addScaledVector(right, Math.sin(this.t * 3.5) * 0.45)
          .addScaledVector(up, lerp(-4.5, -0.6, ease) + Math.sin(this.t * 4) * 0.2);
        heroRoot.lookAt(camera.position);

        while (this.shotsFired < this.shotsPlan.length && this.t >= this.shotsPlan[this.shotsFired].time) {
          const s = this.shotsPlan[this.shotsFired];
          const origin = projectToScreen(getHandWorldPos(s.side, new THREE.Vector3()));
          screenWebs.push(new ScreenWeb(s.x, s.y, s.r, origin.x, origin.y, false));
          this.shotsFired++;
        }
      } else if (this.t < 2.65) {
        const p = (this.t - 1.85) / 0.8;
        const ease = p * p * (3 - 2 * p);
        heroRoot.position
          .copy(camera.position)
          .addScaledVector(forward, lerp(8.6, 18, ease))
          .addScaledVector(up, Math.sin(p * Math.PI) * 2.5);
        heroRoot.rotation.set(ease * Math.PI * 2, Math.PI, 0);
      } else {
        this.active = null;
        spidey.pos.copy(heroRoot.position);
        spidey.pos.x = clamp(spidey.pos.x, -6, 6);
        spidey.pos.y = Math.max(spidey.pos.y, 32);
        spidey.vel.set(5, 2, -26);
        spidey.shootWebToSide(1);
      }
    } else if (this.active === 'shutdown') {
      const p = clamp(this.t / 0.5, 0, 1);
      const ease = 1 - Math.pow(1 - p, 3);
      heroRoot.position
        .copy(camera.position)
        .addScaledVector(forward, lerp(16, 8.0, ease))
        .addScaledVector(right, Math.sin(this.t * 5) * 0.35)
        .addScaledVector(up, -0.6 + Math.cos(this.t * 4.5) * 0.2);
      heroRoot.lookAt(camera.position);

      while (this.shotsFired < this.shotsPlan.length && this.t >= this.shotsPlan[this.shotsFired].time) {
        const s = this.shotsPlan[this.shotsFired];
        const origin = projectToScreen(getHandWorldPos(s.side, new THREE.Vector3()));
        screenWebs.push(new ScreenWeb(s.x, s.y, s.r, origin.x, origin.y, true));
        this.shotsFired++;
      }

      if (this.t > 2.2) fadeOverlay = clamp((this.t - 2.2) / 1.15, 0, 1);
      if (this.t > 4.4 && params.get('autoclose') !== '1') this.startStartup();
    }
  },
};

// ============================================================
//  MOUSE PARALLAX & INTERACTIVE CLICK
// ============================================================
let mouseNX = 0;
let mouseNY = 0;

window.addEventListener('pointermove', (e) => {
  mouseNX = (e.clientX / W) * 2 - 1;
  mouseNY = (e.clientY / H) * 2 - 1;
  pokeHud();
});

window.addEventListener('pointerdown', (e) => {
  if (e.target.closest('#hud')) return;
  const side = e.clientX >= W * 0.5 ? 1 : -1;
  const origin = projectToScreen(getHandWorldPos(side, new THREE.Vector3()));
  screenWebs.push(new ScreenWeb(e.clientX, e.clientY, rand(105, 165), origin.x, origin.y, false));
  if (!seq.active) spidey.shootWebToSide(side);
});

// ============================================================
//  RESIZE HANDLER (DPR capped at 1.5!)
// ============================================================
function onResize() {
  W = window.innerWidth;
  H = window.innerHeight;
  DPR = Math.min(window.devicePixelRatio || 1, 1.5);

  camera.aspect = W / H;
  camera.updateProjectionMatrix();
  renderer.setPixelRatio(DPR);
  renderer.setSize(W, H);
  composer.setSize(W, H);
  bloomPass.setSize(Math.floor(W * 0.5), Math.floor(H * 0.5));

  overlayCanvas.width = Math.floor(W * DPR);
  overlayCanvas.height = Math.floor(H * DPR);
  octx.setTransform(DPR, 0, 0, DPR, 0, 0);
}
window.addEventListener('resize', onResize);
onResize();

// ============================================================
//  MAIN 60 FPS RENDER LOOP + TAB VISIBILITY PAUSE!
// ============================================================
let rafId = null;
let lastTime = performance.now();
const camTarget = new THREE.Vector3();
const camLookSmooth = new THREE.Vector3(0, 32, -16);
const camDesiredPos = new THREE.Vector3();

function animate(now) {
  if (document.hidden) {
    rafId = null;
    return;
  }
  rafId = requestAnimationFrame(animate);
  const dt = Math.min((now - lastTime) / 1000, 0.05);
  lastTime = now;

  spidey.update(dt);
  seq.update(dt);

  // 1. Close, smoothly damped cinema camera + subtle bank roll + dynamic speed FOV!
  const speedNorm = clamp((spidey.currentSpeed - 20) / 18, 0, 1);

  if (!seq.active) {
    const targetFov = 46 + speedNorm * 10; // 46 deg at apex -> 56 deg at fast swoop!
    camera.fov = damp(camera.fov, targetFov, 3.2, dt);
    camera.updateProjectionMatrix();

    if (camModeIdx === 0) {
      // Close cinematic over-the-shoulder follow with smooth lag
      camDesiredPos.set(
        spidey.pos.x * 0.45 - spidey.swingSide * 1.8 + mouseNX * 4.0,
        clamp(spidey.pos.y + 1.8 - mouseNY * 2.6, 15, 66),
        spidey.pos.z + 13.8
      );
    } else if (camModeIdx === 1) {
      camDesiredPos.set(
        spidey.pos.x * 0.25 + mouseNX * 5.5,
        clamp(spidey.pos.y + 6.0 - mouseNY * 3.5, 20, 72),
        spidey.pos.z + 23.0
      );
    } else {
      camDesiredPos.set(
        spidey.pos.x * 0.68 - spidey.swingSide * 2.2 + mouseNX * 2.5,
        clamp(spidey.pos.y + 1.2 - mouseNY * 2.0, 14, 65),
        spidey.pos.z + 9.8
      );
    }
    camera.position.lerp(camDesiredPos, 1 - Math.exp(-2.8 * dt));
    camTarget.set(spidey.pos.x * 0.78, spidey.pos.y + 0.6, spidey.pos.z - 15);
    camLookSmooth.lerp(camTarget, 1 - Math.exp(-4.2 * dt));
    camera.lookAt(camLookSmooth);
    camera.rotation.z += clamp(-spidey.vel.x * 0.0042, -0.075, 0.075);
  } else {
    camera.fov = damp(camera.fov, 50, 4.0, dt);
    camera.updateProjectionMatrix();
    camera.position.z -= 14 * dt;
    camera.position.y = damp(camera.position.y, 34, 2.5, dt);
    camera.position.x = damp(camera.position.x, 0, 2.5, dt);
    camera.lookAt(camera.position.x, camera.position.y - 2, camera.position.z - 50);
  }

  if (shakeMag > 0.01) {
    camera.position.x += rand(-shakeMag, shakeMag);
    camera.position.y += rand(-shakeMag, shakeMag);
    shakeMag = Math.max(0, shakeMag - dt * 3.5);
  }

  // Keep directional sun shadow frustum centered around Spider-Man
  const th = THEMES[themeIdx];
  dirLight.position.set(
    camera.position.x + th.dirPos[0],
    th.dirPos[1],
    camera.position.z + th.dirPos[2]
  );
  dirLight.target.position.set(camera.position.x, 18, camera.position.z - 26);
  dirLight.target.updateMatrixWorld();

  // Keep sky, sun, clouds, road & curbs anchored cleanly
  skyDome.position.set(camera.position.x, 0, camera.position.z);
  sunSprite.position.set(
    camera.position.x + th.dirPos[0] * 2.6,
    th.dirPos[1] * 2.1,
    camera.position.z - 330
  );

  for (const cl of clouds) {
    cl.x += cl.speed * dt;
    if (cl.x > 260) cl.x = -260;
    cl.sprite.position.set(camera.position.x + cl.x, cl.y, camera.position.z + cl.zOff);
  }

  // Floating sunlit atmospheric particles
  const mArr = moteGeo.attributes.position.array;
  for (let i = 0; i < MOTE_COUNT; i++) {
    mArr[i * 3 + 1] += Math.sin(now * 0.001 + i) * 0.4 * dt;
    if (mArr[i * 3 + 2] > camera.position.z + 25) {
      mArr[i * 3] = camera.position.x + rand(-28, 28);
      mArr[i * 3 + 1] = rand(6, 72);
      mArr[i * 3 + 2] = camera.position.z - rand(75, 165);
    }
  }
  moteGeo.attributes.position.needsUpdate = true;

  const zAnchor = Math.floor(camera.position.z / 28) * 28;
  road.position.z = zAnchor - 100;
  ground.position.z = zAnchor - 100;
  leftCurb.position.z = zAnchor - 100;
  rightCurb.position.z = zAnchor - 100;

  // Recycle buildings, instanced streetlamps/trees & Chaos City cars
  for (const b of buildingClones) {
    if (b.group.position.z > camera.position.z + 78) b.group.position.z -= CITY_SPAN;
  }
  updateInstancedStreetProps(camera.position.z);

  for (const c of trafficCars) {
    c.mesh.position.z += c.dir * c.speed * dt;
    if (c.mesh.position.z > camera.position.z + 65) c.mesh.position.z -= CITY_SPAN;
    if (c.mesh.position.z < camera.position.z - CITY_SPAN + 65) c.mesh.position.z += CITY_SPAN;
  }

  // Render with lightweight half-res Bloom (or direct render when FX toggled off)
  if (fxEnabled) {
    try {
      composer.render();
    } catch {
      renderer.render(scene, camera);
    }
  } else {
    renderer.render(scene, camera);
  }

  // 2D Overlay: subtle vignette, measured speed feel & screen glass webs
  octx.clearRect(0, 0, W, H);
  drawSubtleVignette();
  if (!seq.active) drawMeasuredSpeedFeel(speedNorm, dt);

  for (let i = screenWebs.length - 1; i >= 0; i--) {
    if (!screenWebs[i].update(dt)) screenWebs.splice(i, 1);
    else screenWebs[i].draw();
  }
  if (fadeOverlay > 0.005) {
    octx.fillStyle = `rgba(5, 8, 16, ${fadeOverlay})`;
    octx.fillRect(0, 0, W, H);
  }
}

// Pause rendering completely when tab is hidden -> 0% GPU/CPU usage in background!
document.addEventListener('visibilitychange', () => {
  if (!document.hidden && rafId === null) {
    lastTime = performance.now();
    rafId = requestAnimationFrame(animate);
  }
});

// ============================================================
//  HUD CONTROLS & THEME SWITCHER
// ============================================================
const hud = document.getElementById('hud');
const btnStartup = document.getElementById('btn-startup');
const btnShutdown = document.getElementById('btn-shutdown');
const btnTheme = document.getElementById('btn-theme');
const btnSuit = document.getElementById('btn-suit');
const btnCam = document.getElementById('btn-cam');
const btnFx = document.getElementById('btn-fx');
const btnFullscreen = document.getElementById('btn-fullscreen');
const btnHide = document.getElementById('btn-hide');

let hudManuallyHidden = hideHudParam;
if (hideHudParam) hud.classList.add('hidden');
btnTheme.textContent = `Tema: ${THEMES[0].name}`;
btnSuit.textContent = `Kostüm: ${SUITS[0].name}`;
btnCam.textContent = `Kamera: ${CAM_MODES[0]}`;
if (btnFx) btnFx.textContent = 'Efekt: Açık';

let idleTimer = null;
function pokeHud() {
  if (hudManuallyHidden) return;
  hud.classList.remove('hidden');
  clearTimeout(idleTimer);
  idleTimer = setTimeout(() => hud.classList.add('hidden'), 4500);
}
pokeHud();

function applyTheme(idx) {
  const th = THEMES[idx];
  scene.background.setHex(th.bg);
  scene.fog.color.setHex(th.fog);
  scene.fog.density = th.fogDensity;
  scene.environmentIntensity = th.envInt;
  skyMat.map?.dispose();
  skyMat.map = makeSkyTexture(th);
  skyMat.needsUpdate = true;
  sunSpriteMat.map?.dispose();
  sunSpriteMat.map = makeSunGlowTexture(th.sunHalo);
  sunSpriteMat.needsUpdate = true;
  hemiLight.color.setHex(th.hemiSky);
  hemiLight.groundColor.setHex(th.hemiGround);
  hemiLight.intensity = th.hemiInt;
  dirLight.color.setHex(th.dirColor);
  dirLight.intensity = th.dirInt;
  fillLight.color.setHex(th.fillColor);
  fillLight.intensity = th.fillInt;
  litWindowMat.emissiveIntensity = th.litWinIntensity;
  bloomPass.strength = th.bloomStrength;
  for (const gm of buildingGlassMats) {
    gm.color.setHex(th.glassColor);
    if (gm.emissive) gm.emissive.setHex(th.glassEmissive);
  }
  btnTheme.textContent = `Tema: ${th.name}`;
}

btnStartup.addEventListener('click', () => seq.startStartup());
btnShutdown.addEventListener('click', () => seq.startShutdown());
btnTheme.addEventListener('click', () => {
  themeIdx = (themeIdx + 1) % THEMES.length;
  applyTheme(themeIdx);
});
btnSuit.addEventListener('click', () => {
  suitIdx = (suitIdx + 1) % SUITS.length;
  applySuitPalette(suitIdx);
  btnSuit.textContent = `Kostüm: ${SUITS[suitIdx].name}`;
});
btnCam.addEventListener('click', () => {
  camModeIdx = (camModeIdx + 1) % CAM_MODES.length;
  btnCam.textContent = `Kamera: ${CAM_MODES[camModeIdx]}`;
});
btnFx?.addEventListener('click', () => {
  fxEnabled = !fxEnabled;
  btnFx.textContent = `Efekt: ${fxEnabled ? 'Açık' : 'Kapalı'}`;
});
btnFullscreen.addEventListener('click', () => {
  if (!document.fullscreenElement) document.documentElement.requestFullscreen?.().catch(() => {});
  else document.exitFullscreen?.().catch(() => {});
});
btnHide.addEventListener('click', () => {
  hudManuallyHidden = true;
  hud.classList.add('hidden');
});

window.addEventListener('keydown', (e) => {
  const k = e.key.toLowerCase();
  if (k === 's') seq.startStartup();
  else if (k === 'e') seq.startShutdown();
  else if (k === 't') btnTheme.click();
  else if (k === 'k') btnSuit.click();
  else if (k === 'v') btnCam.click();
  else if (k === 'b') btnFx?.click();
  else if (k === 'f') btnFullscreen.click();
  else if (k === 'h') {
    hudManuallyHidden = !hudManuallyHidden;
    if (hudManuallyHidden) hud.classList.add('hidden');
    else pokeHud();
  }
});

if (initialMode === 'shutdown') seq.startShutdown();
else if (initialMode === 'loop') spidey.shootWebToSide(1);
else seq.startStartup();

rafId = requestAnimationFrame(animate);
