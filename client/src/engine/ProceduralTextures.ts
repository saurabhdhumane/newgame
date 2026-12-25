import * as THREE from 'three';

function createCanvas(size = 512): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

function configureTexture(canvas: HTMLCanvasElement, repeatX: number, repeatY: number, isColor = true): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = 4;
  if (isColor) {
    tex.colorSpace = THREE.SRGBColorSpace;
  }
  tex.needsUpdate = true;
  return tex;
}

/** Deterministic fast pseudo-random for reproducible procedural textures. */
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface TextureBundle {
  ballastMap: THREE.CanvasTexture;
  ballastBump: THREE.CanvasTexture;
  concreteMap: THREE.CanvasTexture;
  alpineGroundMap: THREE.CanvasTexture;
  alpineGroundBump: THREE.CanvasTexture;
  sleeperMap: THREE.CanvasTexture;
  hazardStripeMap: THREE.CanvasTexture;
  checkerMap: THREE.CanvasTexture;
  windowStripMap: THREE.CanvasTexture;
  skyCanvasTexture: THREE.CanvasTexture;
  dispose: () => void;
}

export function createTextureBundle(): TextureBundle {
  // 1. Crushed granite ballast gravel
  const [bCanvas, bCtx] = createCanvas(512);
  const [bbCanvas, bbCtx] = createCanvas(512);
  const randB = mulberry32(42);
  bCtx.fillStyle = '#5c5a55';
  bCtx.fillRect(0, 0, 512, 512);
  bbCtx.fillStyle = '#808080';
  bbCtx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 6500; i++) {
    const x = randB() * 512;
    const y = randB() * 512;
    const r = 1.6 + randB() * 4.2;
    const shade = Math.floor(68 + randB() * 68);
    const warm = Math.floor((randB() - 0.5) * 14);
    bCtx.fillStyle = `rgb(${shade + warm},${shade},${shade - Math.floor(warm * 0.4)})`;
    bCtx.beginPath();
    bCtx.ellipse(x, y, r, r * (0.65 + randB() * 0.6), randB() * Math.PI, 0, Math.PI * 2);
    bCtx.fill();

    const bumpShade = Math.floor(40 + randB() * 190);
    bbCtx.fillStyle = `rgb(${bumpShade},${bumpShade},${bumpShade})`;
    bbCtx.beginPath();
    bbCtx.arc(x, y, r * 0.9, 0, Math.PI * 2);
    bbCtx.fill();
  }
  const ballastMap = configureTexture(bCanvas, 6, 420);
  const ballastBump = configureTexture(bbCanvas, 6, 420, false);

  // 2. Weathered architectural concrete for tunnel portals & viaduct piers
  const [cCanvas, cCtx] = createCanvas(512);
  const randC = mulberry32(99);
  cCtx.fillStyle = '#8b8d8a';
  cCtx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 3500; i++) {
    const x = randC() * 512;
    const y = randC() * 512;
    const w = 2 + randC() * 10;
    const h = 2 + randC() * 18;
    const v = 115 + Math.floor((randC() - 0.5) * 48);
    cCtx.fillStyle = `rgba(${v},${v},${v - 2},0.35)`;
    cCtx.fillRect(x, y, w, h);
  }
  // Subtle panel seam lines
  cCtx.strokeStyle = 'rgba(55,58,56,0.38)';
  cCtx.lineWidth = 2;
  for (let y = 0; y < 512; y += 64) {
    cCtx.beginPath();
    cCtx.moveTo(0, y);
    cCtx.lineTo(512, y);
    cCtx.stroke();
  }
  const concreteMap = configureTexture(cCanvas, 2, 2);

  // 3. Alpine meadow & scree ground noise
  const [gCanvas, gCtx] = createCanvas(512);
  const [gbCanvas, gbCtx] = createCanvas(512);
  const randG = mulberry32(777);
  gCtx.fillStyle = '#475c38';
  gCtx.fillRect(0, 0, 512, 512);
  gbCtx.fillStyle = '#777777';
  gbCtx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 5000; i++) {
    const x = randG() * 512;
    const y = randG() * 512;
    const r = 3 + randG() * 16;
    const isRock = randG() > 0.8;
    if (isRock) {
      const s = 92 + Math.floor(randG() * 34);
      gCtx.fillStyle = `rgba(${s},${s - 2},${s - 6},0.28)`;
    } else {
      const rr = 58 + Math.floor(randG() * 38);
      const gg = 78 + Math.floor(randG() * 44);
      const bb = 40 + Math.floor(randG() * 26);
      gCtx.fillStyle = `rgba(${rr},${gg},${bb},0.32)`;
    }
    gCtx.beginPath();
    gCtx.arc(x, y, r, 0, Math.PI * 2);
    gCtx.fill();

    const bv = 80 + Math.floor(randG() * 110);
    gbCtx.fillStyle = `rgba(${bv},${bv},${bv},0.3)`;
    gbCtx.beginPath();
    gbCtx.arc(x, y, r * 0.8, 0, Math.PI * 2);
    gbCtx.fill();
  }
  const alpineGroundMap = configureTexture(gCanvas, 18, 90);
  const alpineGroundBump = configureTexture(gbCanvas, 18, 90, false);

  // 4. Timber/concrete railway sleeper texture
  const [sCanvas, sCtx] = createCanvas(256);
  const randS = mulberry32(123);
  sCtx.fillStyle = '#4a3a2d';
  sCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 400; i++) {
    const y = randS() * 256;
    const h = 1 + randS() * 3;
    const v = 50 + Math.floor(randS() * 38);
    sCtx.fillStyle = `rgba(${v + 18},${v + 5},${v - 8},0.55)`;
    sCtx.fillRect(0, y, 256, h);
  }
  const sleeperMap = configureTexture(sCanvas, 1, 1);

  // 5. Maintenance zone diagonal amber/black chevron stripe
  const [hCanvas, hCtx] = createCanvas(256);
  hCtx.fillStyle = '#1d2026';
  hCtx.fillRect(0, 0, 256, 256);
  hCtx.fillStyle = '#f0a01c';
  for (let i = -256; i < 512; i += 64) {
    hCtx.beginPath();
    hCtx.moveTo(i, 0);
    hCtx.lineTo(i + 32, 0);
    hCtx.lineTo(i + 32 - 256, 256);
    hCtx.lineTo(i - 256, 256);
    hCtx.closePath();
    hCtx.fill();
  }
  const hazardStripeMap = configureTexture(hCanvas, 1, 12);

  // 6. Finish banner checkered flag
  const [chCanvas, chCtx] = createCanvas(256);
  const cells = 8;
  const step = 256 / cells;
  for (let y = 0; y < cells; y++) {
    for (let x = 0; x < cells; x++) {
      chCtx.fillStyle = (x + y) % 2 === 0 ? '#f4f6f8' : '#181c22';
      chCtx.fillRect(x * step, y * step, step, step);
    }
  }
  const checkerMap = configureTexture(chCanvas, 4, 1);

  // 7. Crisp passenger window strip for realistic carriages
  const [wCanvas, wCtx] = createCanvas(512);
  wCtx.fillStyle = 'rgba(0,0,0,0)';
  wCtx.clearRect(0, 0, 512, 512);
  // Dark panoramic glass band
  const winGrad = wCtx.createLinearGradient(0, 180, 0, 310);
  winGrad.addColorStop(0, '#0f1b2b');
  winGrad.addColorStop(0.55, '#1d3247');
  winGrad.addColorStop(1, '#263a4d');
  wCtx.fillStyle = winGrad;
  wCtx.fillRect(0, 185, 512, 120);
  // Individual glass mullions + warm cabin tint
  for (let x = 22; x < 490; x += 68) {
    wCtx.fillStyle = 'rgba(255, 224, 168, 0.22)';
    wCtx.fillRect(x, 200, 50, 90);
    // Diagonal reflection glint
    wCtx.fillStyle = 'rgba(220, 240, 255, 0.18)';
    wCtx.beginPath();
    wCtx.moveTo(x + 8, 290);
    wCtx.lineTo(x + 24, 200);
    wCtx.lineTo(x + 36, 200);
    wCtx.lineTo(x + 20, 290);
    wCtx.closePath();
    wCtx.fill();
  }
  const windowStripMap = new THREE.CanvasTexture(wCanvas);
  windowStripMap.colorSpace = THREE.SRGBColorSpace;
  windowStripMap.needsUpdate = true;

  // 8. Golden-hour crisp alpine sky gradient
  const [skyCanvas, skyCtx] = createCanvas(512);
  const skyGrad = skyCtx.createLinearGradient(0, 0, 0, 512);
  skyGrad.addColorStop(0.0, '#1e4b7a');
  skyGrad.addColorStop(0.28, '#3f7fb2');
  skyGrad.addColorStop(0.47, '#8db9d8');
  skyGrad.addColorStop(0.55, '#e6cfb8');
  skyGrad.addColorStop(0.62, '#c8b8a6');
  skyGrad.addColorStop(1.0, '#6a757d');
  skyCtx.fillStyle = skyGrad;
  skyCtx.fillRect(0, 0, 512, 512);

  // Subtle soft cirrus streaks
  const randSky = mulberry32(555);
  for (let i = 0; i < 45; i++) {
    const cx = randSky() * 512;
    const cy = 90 + randSky() * 145;
    const rw = 28 + randSky() * 82;
    const rh = 4 + randSky() * 10;
    const cloudGrad = skyCtx.createRadialGradient(cx, cy, 1, cx, cy, rw);
    cloudGrad.addColorStop(0, `rgba(255, 246, 232, ${0.08 + randSky() * 0.14})`);
    cloudGrad.addColorStop(1, 'rgba(255, 246, 232, 0)');
    skyCtx.fillStyle = cloudGrad;
    skyCtx.beginPath();
    skyCtx.ellipse(cx, cy, rw, rh, (randSky() - 0.5) * 0.15, 0, Math.PI * 2);
    skyCtx.fill();
  }
  const skyCanvasTexture = new THREE.CanvasTexture(skyCanvas);
  skyCanvasTexture.colorSpace = THREE.SRGBColorSpace;
  skyCanvasTexture.mapping = THREE.EquirectangularReflectionMapping;
  skyCanvasTexture.needsUpdate = true;

  return {
    ballastMap,
    ballastBump,
    concreteMap,
    alpineGroundMap,
    alpineGroundBump,
    sleeperMap,
    hazardStripeMap,
    checkerMap,
    windowStripMap,
    skyCanvasTexture,
    dispose: () => {
      ballastMap.dispose();
      ballastBump.dispose();
      concreteMap.dispose();
      alpineGroundMap.dispose();
      alpineGroundBump.dispose();
      sleeperMap.dispose();
      hazardStripeMap.dispose();
      checkerMap.dispose();
      windowStripMap.dispose();
      skyCanvasTexture.dispose();
    },
  };
}
