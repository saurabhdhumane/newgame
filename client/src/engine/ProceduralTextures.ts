import * as THREE from 'three';

function createCanvas(size = 512): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

function configureTexture(
  canvas: HTMLCanvasElement,
  repeatX: number,
  repeatY: number,
  isColor = true,
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = 4;
  if (isColor) tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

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
  // High-realism nature & architecture textures
  barkMap: THREE.CanvasTexture;
  barkBump: THREE.CanvasTexture;
  pineBoughMap: THREE.CanvasTexture;
  leafCanopyMap: THREE.CanvasTexture;
  rockMap: THREE.CanvasTexture;
  roofTileMap: THREE.CanvasTexture;
  villageFacadeMap: THREE.CanvasTexture;
  fenceWoodMap: THREE.CanvasTexture;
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
  for (let i = 0; i < 7200; i++) {
    const x = randB() * 512;
    const y = randB() * 512;
    const r = 1.4 + randB() * 4.0;
    const shade = Math.floor(64 + randB() * 72);
    const warm = Math.floor((randB() - 0.5) * 16);
    bCtx.fillStyle = `rgb(${shade + warm},${shade},${shade - Math.floor(warm * 0.4)})`;
    bCtx.beginPath();
    bCtx.ellipse(x, y, r, r * (0.65 + randB() * 0.6), randB() * Math.PI, 0, Math.PI * 2);
    bCtx.fill();

    const bumpShade = Math.floor(40 + randB() * 195);
    bbCtx.fillStyle = `rgb(${bumpShade},${bumpShade},${bumpShade})`;
    bbCtx.beginPath();
    bbCtx.arc(x, y, r * 0.85, 0, Math.PI * 2);
    bbCtx.fill();
  }
  const ballastMap = configureTexture(bCanvas, 6, 480);
  const ballastBump = configureTexture(bbCanvas, 6, 480, false);

  // 2. Weathered architectural concrete
  const [cCanvas, cCtx] = createCanvas(512);
  const randC = mulberry32(99);
  cCtx.fillStyle = '#8c8f8b';
  cCtx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 3800; i++) {
    const x = randC() * 512;
    const y = randC() * 512;
    const v = 112 + Math.floor((randC() - 0.5) * 48);
    cCtx.fillStyle = `rgba(${v},${v},${v - 2},0.35)`;
    cCtx.fillRect(x, y, 2 + randC() * 10, 2 + randC() * 18);
  }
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
  gCtx.fillStyle = '#4a6139';
  gCtx.fillRect(0, 0, 512, 512);
  gbCtx.fillStyle = '#777777';
  gbCtx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 5600; i++) {
    const x = randG() * 512;
    const y = randG() * 512;
    const r = 2.5 + randG() * 14;
    if (randG() > 0.82) {
      const s = 92 + Math.floor(randG() * 34);
      gCtx.fillStyle = `rgba(${s},${s - 2},${s - 6},0.26)`;
    } else {
      const rr = 54 + Math.floor(randG() * 44);
      const gg = 78 + Math.floor(randG() * 48);
      const bb = 36 + Math.floor(randG() * 26);
      gCtx.fillStyle = `rgba(${rr},${gg},${bb},0.34)`;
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
  const alpineGroundMap = configureTexture(gCanvas, 22, 140);
  const alpineGroundBump = configureTexture(gbCanvas, 22, 140, false);

  // 4. Timber/concrete railway sleeper texture
  const [sCanvas, sCtx] = createCanvas(256);
  const randS = mulberry32(123);
  sCtx.fillStyle = '#4a3a2d';
  sCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 420; i++) {
    const v = 46 + Math.floor(randS() * 42);
    sCtx.fillStyle = `rgba(${v + 18},${v + 5},${v - 8},0.55)`;
    sCtx.fillRect(0, randS() * 256, 256, 1 + randS() * 3);
  }
  const sleeperMap = configureTexture(sCanvas, 1, 1);

  // 5. Maintenance zone diagonal amber/black stripe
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

  // 6. Checkered finish banner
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

  // 7. Passenger window strip with realistic warm cabin glow & glass mullions
  const [wCanvas, wCtx] = createCanvas(512);
  wCtx.clearRect(0, 0, 512, 512);
  const winGrad = wCtx.createLinearGradient(0, 180, 0, 310);
  winGrad.addColorStop(0, '#0d1928');
  winGrad.addColorStop(0.55, '#1d3247');
  winGrad.addColorStop(1, '#263a4d');
  wCtx.fillStyle = winGrad;
  wCtx.fillRect(0, 185, 512, 120);
  for (let x = 22; x < 490; x += 68) {
    wCtx.fillStyle = 'rgba(255, 224, 168, 0.25)';
    wCtx.fillRect(x, 200, 50, 90);
    wCtx.fillStyle = 'rgba(220, 240, 255, 0.22)';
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

  // 8. Golden-afternoon sky canvas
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
  const skyCanvasTexture = new THREE.CanvasTexture(skyCanvas);
  skyCanvasTexture.colorSpace = THREE.SRGBColorSpace;
  skyCanvasTexture.mapping = THREE.EquirectangularReflectionMapping;

  // 9. Deep vertical tree bark texture + bump map
  const [barkC, barkCtx] = createCanvas(256);
  const [barkBC, barkBCtx] = createCanvas(256);
  const randBark = mulberry32(301);
  barkCtx.fillStyle = '#4f3a2a';
  barkCtx.fillRect(0, 0, 256, 256);
  barkBCtx.fillStyle = '#707070';
  barkBCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 380; i++) {
    const x = randBark() * 256;
    const w = 1.5 + randBark() * 6;
    const v = 35 + Math.floor(randBark() * 48);
    barkCtx.fillStyle = `rgba(${v + 24},${v + 10},${v - 4},0.72)`;
    barkCtx.fillRect(x, 0, w, 256);
    const bv = 30 + Math.floor(randBark() * 190);
    barkBCtx.fillStyle = `rgba(${bv},${bv},${bv},0.65)`;
    barkBCtx.fillRect(x, 0, w, 256);
  }
  const barkMap = configureTexture(barkC, 2, 3);
  const barkBump = configureTexture(barkBC, 2, 3, false);

  // 10. Rich organic conifer needle foliage texture
  const [pineC, pineCtx] = createCanvas(256);
  const randP = mulberry32(414);
  pineCtx.fillStyle = '#244028';
  pineCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 1600; i++) {
    const x = randP() * 256;
    const y = randP() * 256;
    const a = randP() * Math.PI * 2;
    const len = 8 + randP() * 14;
    const g = 55 + Math.floor(randP() * 68);
    pineCtx.strokeStyle = `rgb(${Math.floor(g * 0.55)},${g},${Math.floor(g * 0.48)})`;
    pineCtx.lineWidth = 2;
    pineCtx.beginPath();
    pineCtx.moveTo(x, y);
    pineCtx.lineTo(x + Math.cos(a) * len, y + Math.sin(a) * len);
    pineCtx.stroke();
  }
  const pineBoughMap = configureTexture(pineC, 2, 2);

  // 11. Broadleaf oak/maple foliage canopy texture
  const [leafC, leafCtx] = createCanvas(256);
  const randL = mulberry32(515);
  leafCtx.fillStyle = '#36582c';
  leafCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 950; i++) {
    const x = randL() * 256;
    const y = randL() * 256;
    const r = 4 + randL() * 9;
    const gg = 72 + Math.floor(randL() * 78);
    const rr = Math.floor(gg * (0.58 + randL() * 0.25));
    const bb = Math.floor(gg * 0.36);
    leafCtx.fillStyle = `rgb(${rr},${gg},${bb})`;
    leafCtx.beginPath();
    leafCtx.ellipse(x, y, r, r * 0.65, randL() * Math.PI, 0, Math.PI * 2);
    leafCtx.fill();
  }
  const leafCanopyMap = configureTexture(leafC, 2, 2);

  // 12. Stratified alpine granite rock texture
  const [rockC, rockCtx] = createCanvas(256);
  const randR = mulberry32(616);
  rockCtx.fillStyle = '#686d70';
  rockCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 420; i++) {
    const y = randR() * 256;
    const v = 78 + Math.floor(randR() * 64);
    rockCtx.fillStyle = `rgba(${v},${v + 2},${v + 4},0.42)`;
    rockCtx.fillRect(0, y, 256, 2 + randR() * 8);
  }
  for (let i = 0; i < 120; i++) {
    rockCtx.fillStyle = 'rgba(72,96,54,0.28)';
    rockCtx.beginPath();
    rockCtx.arc(randR() * 256, randR() * 256, 4 + randR() * 14, 0, Math.PI * 2);
    rockCtx.fill();
  }
  const rockMap = configureTexture(rockC, 1, 1);

  // 13. Terracotta alpine roof tiles
  const [rtC, rtCtx] = createCanvas(256);
  rtCtx.fillStyle = '#7c3626';
  rtCtx.fillRect(0, 0, 256, 256);
  const randRt = mulberry32(717);
  for (let y = 0; y < 256; y += 16) {
    for (let x = 0; x < 256; x += 24) {
      const rr = 110 + Math.floor(randRt() * 38);
      rtCtx.fillStyle = `rgb(${rr},${Math.floor(rr * 0.44)},${Math.floor(rr * 0.31)})`;
      rtCtx.fillRect(x + 1, y + 1, 22, 14);
    }
  }
  const roofTileMap = configureTexture(rtC, 2, 2);

  // 14. Alpine chalet timber-framed facade with lit windows
  const [vfC, vfCtx] = createCanvas(256);
  vfCtx.fillStyle = '#e5dfd1';
  vfCtx.fillRect(0, 0, 256, 256);
  // Dark timber lower level & crossbeams
  vfCtx.fillStyle = '#4f3a2a';
  vfCtx.fillRect(0, 178, 256, 78);
  vfCtx.fillRect(0, 86, 256, 10);
  for (let x = 0; x < 256; x += 64) {
    vfCtx.fillRect(x, 0, 8, 256);
  }
  // Windows
  for (let row = 0; row < 2; row++) {
    for (let col = 0; col < 3; col++) {
      const wx = 22 + col * 78;
      const wy = 26 + row * 94;
      vfCtx.fillStyle = '#2d3f52';
      vfCtx.fillRect(wx, wy, 36, 42);
      vfCtx.fillStyle = 'rgba(255, 220, 150, 0.65)';
      vfCtx.fillRect(wx + 4, wy + 4, 28, 34);
    }
  }
  const villageFacadeMap = configureTexture(vfC, 1, 1);

  // 15. Weathered wooden railway fence
  const [fC, fCtx] = createCanvas(128);
  fCtx.fillStyle = '#6b533b';
  fCtx.fillRect(0, 0, 128, 128);
  const randF = mulberry32(818);
  for (let i = 0; i < 120; i++) {
    const v = 70 + Math.floor(randF() * 44);
    fCtx.fillStyle = `rgba(${v + 18},${v + 6},${v - 8},0.5)`;
    fCtx.fillRect(0, randF() * 128, 128, 2);
  }
  const fenceWoodMap = configureTexture(fC, 4, 1);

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
    barkMap,
    barkBump,
    pineBoughMap,
    leafCanopyMap,
    rockMap,
    roofTileMap,
    villageFacadeMap,
    fenceWoodMap,
    dispose: () => {
      [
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
        barkMap,
        barkBump,
        pineBoughMap,
        leafCanopyMap,
        rockMap,
        roofTileMap,
        villageFacadeMap,
        fenceWoodMap,
      ].forEach((t) => t.dispose());
    },
  };
}
