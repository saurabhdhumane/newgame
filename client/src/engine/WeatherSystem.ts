import * as THREE from 'three';
import type { GraphicsQuality, TimeOfDay, WeatherType } from '../shared/types';
import { GRAPHICS_PRESETS } from '../shared/constants';

interface SkyPalette {
  top: string;
  mid: string;
  horizon: string;
  fog: number;
  sunColor: number;
  sunIntensity: number;
  sunPos: [number, number, number];
  hemiSky: number;
  hemiGround: number;
  hemiIntensity: number;
  exposure: number;
}

const TIME_PALETTES: Record<TimeOfDay, SkyPalette> = {
  morning: {
    top: '#2c6596',
    mid: '#6ca0c9',
    horizon: '#f2d9bf',
    fog: 0xd3ccc2,
    sunColor: 0xffe4c4,
    sunIntensity: 2.25,
    sunPos: [220, 115, -360],
    hemiSky: 0x99c2e6,
    hemiGround: 0x615548,
    hemiIntensity: 0.9,
    exposure: 1.06,
  },
  afternoon: {
    top: '#1e4b7a',
    mid: '#4a85b8',
    horizon: '#d8cfc4',
    fog: 0xc2ccd4,
    sunColor: 0xfff3de,
    sunIntensity: 2.55,
    sunPos: [160, 220, -450],
    hemiSky: 0x8bb6df,
    hemiGround: 0x5c5346,
    hemiIntensity: 0.98,
    exposure: 1.08,
  },
  sunset: {
    top: '#283052',
    mid: '#8f4d57',
    horizon: '#f09f5e',
    fog: 0xc48b6c,
    sunColor: 0xffa666,
    sunIntensity: 2.1,
    sunPos: [-240, 68, -420],
    hemiSky: 0xd18a71,
    hemiGround: 0x3b2c2a,
    hemiIntensity: 0.72,
    exposure: 1.04,
  },
  night: {
    top: '#090e1a',
    mid: '#142038',
    horizon: '#203047',
    fog: 0x162133,
    sunColor: 0x9db8e6,
    sunIntensity: 0.65,
    sunPos: [-120, 190, -340],
    hemiSky: 0x263959,
    hemiGround: 0x14171c,
    hemiIntensity: 0.55,
    exposure: 1.02,
  },
};

export class WeatherSystem {
  private readonly scene: THREE.Scene;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly sunLight: THREE.DirectionalLight;
  private readonly hemiLight: THREE.HemisphereLight;
  private readonly rainPoints: THREE.Points;
  private readonly snowPoints: THREE.Points;
  private readonly precipGroup = new THREE.Group();
  private skyCanvas: HTMLCanvasElement;
  private skyTexture: THREE.CanvasTexture;
  private quality: GraphicsQuality;
  private weather: WeatherType = 'clear';
  private timeOfDay: TimeOfDay = 'afternoon';
  private lightningTimer = 8;
  private lightningFlash = 0;

  constructor(
    scene: THREE.Scene,
    renderer: THREE.WebGLRenderer,
    sunLight: THREE.DirectionalLight,
    hemiLight: THREE.HemisphereLight,
    quality: GraphicsQuality,
  ) {
    this.scene = scene;
    this.renderer = renderer;
    this.sunLight = sunLight;
    this.hemiLight = hemiLight;
    this.quality = quality;

    this.skyCanvas = document.createElement('canvas');
    this.skyCanvas.width = 512;
    this.skyCanvas.height = 512;
    this.skyTexture = new THREE.CanvasTexture(this.skyCanvas);
    this.skyTexture.colorSpace = THREE.SRGBColorSpace;
    this.skyTexture.mapping = THREE.EquirectangularReflectionMapping;

    // GPU-efficient precipitation buffers orbiting around the active camera
    this.rainPoints = this.createPrecipBuffer(1400, 0xbfd8f2, 0.22, 0.55);
    this.snowPoints = this.createPrecipBuffer(900, 0xf1f5f9, 0.45, 0.85);
    this.precipGroup.add(this.rainPoints, this.snowPoints);
    this.scene.add(this.precipGroup);

    this.apply(this.weather, this.timeOfDay, this.quality);
  }

  private createPrecipBuffer(count: number, color: number, size: number, opacity: number): THREE.Points {
    const positions = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      positions[i * 3] = (Math.random() - 0.5) * 140;
      positions[i * 3 + 1] = Math.random() * 68;
      positions[i * 3 + 2] = (Math.random() - 0.5) * 140;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const mat = new THREE.PointsMaterial({
      color,
      size,
      transparent: true,
      opacity,
      depthWrite: false,
    });
    const pts = new THREE.Points(geo, mat);
    pts.visible = false;
    return pts;
  }

  public isNight(): boolean {
    return this.timeOfDay === 'night';
  }

  public isWet(): boolean {
    return this.weather === 'rain' || this.weather === 'heavy_rain' || this.weather === 'storm';
  }

  public getWindIntensity(): number {
    if (this.weather === 'storm' || this.weather === 'heavy_rain') return 2.4;
    if (this.weather === 'rain' || this.weather === 'snow') return 1.6;
    if (this.weather === 'cloudy') return 1.2;
    return 0.85;
  }

  public apply(weather: WeatherType, timeOfDay: TimeOfDay, quality: GraphicsQuality): void {
    this.weather = weather;
    this.timeOfDay = timeOfDay;
    this.quality = quality;

    const pal = TIME_PALETTES[timeOfDay];
    const preset = GRAPHICS_PRESETS[quality];

    const stormDim = weather === 'storm' ? 0.55 : weather === 'heavy_rain' ? 0.65 : weather === 'rain' || weather === 'cloudy' ? 0.78 : 1.0;
    const fogMult =
      weather === 'fog' ? 2.6 : weather === 'heavy_rain' || weather === 'storm' ? 1.85 : weather === 'snow' ? 1.7 : weather === 'rain' ? 1.45 : 1.0;

    // Redraw procedural sky gradient
    const ctx = this.skyCanvas.getContext('2d')!;
    const grad = ctx.createLinearGradient(0, 0, 0, 512);
    grad.addColorStop(0.0, pal.top);
    grad.addColorStop(0.32, weather === 'storm' || weather === 'heavy_rain' ? '#2c3540' : pal.mid);
    grad.addColorStop(0.5, weather === 'fog' ? '#b8c1c8' : pal.horizon);
    grad.addColorStop(0.65, '#6a747c');
    grad.addColorStop(1.0, '#2c343d');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 512, 512);
    this.skyTexture.needsUpdate = true;

    this.scene.background = this.skyTexture;
    this.scene.environment = quality === 'low' ? null : this.skyTexture;

    const fogColor = new THREE.Color(pal.fog);
    if (weather === 'storm' || weather === 'heavy_rain') fogColor.lerp(new THREE.Color(0x47515c), 0.55);
    if (weather === 'fog') fogColor.lerp(new THREE.Color(0xbac4cc), 0.6);
    this.scene.fog = new THREE.FogExp2(fogColor.getHex(), (0.00092 * fogMult) / preset.fogScale);

    this.sunLight.color.setHex(pal.sunColor);
    this.sunLight.intensity = pal.sunIntensity * stormDim;
    this.sunLight.position.set(pal.sunPos[0], pal.sunPos[1], pal.sunPos[2]);

    this.hemiLight.color.setHex(pal.hemiSky);
    this.hemiLight.groundColor.setHex(pal.hemiGround);
    this.hemiLight.intensity = pal.hemiIntensity * Math.max(0.75, stormDim);

    this.renderer.toneMappingExposure = pal.exposure;

    this.rainPoints.visible = weather === 'rain' || weather === 'heavy_rain' || weather === 'storm';
    const rainMat = this.rainPoints.material as THREE.PointsMaterial;
    rainMat.opacity = weather === 'rain' ? 0.45 : 0.72;
    this.snowPoints.visible = weather === 'snow';
  }

  /** Returns true on frames where lightning thunder should trigger. */
  public update(cameraPos: THREE.Vector3, dt: number): boolean {
    this.precipGroup.position.set(cameraPos.x, Math.max(0, cameraPos.y - 16), cameraPos.z);

    if (this.rainPoints.visible) {
      const attr = this.rainPoints.geometry.getAttribute('position') as THREE.BufferAttribute;
      const arr = attr.array as Float32Array;
      const fallSpeed = this.weather === 'rain' ? 42 : 64;
      for (let i = 0; i < arr.length; i += 3) {
        arr[i + 1] -= fallSpeed * dt;
        if (arr[i + 1] < 0) arr[i + 1] = 68;
      }
      attr.needsUpdate = true;
    }

    if (this.snowPoints.visible) {
      const attr = this.snowPoints.geometry.getAttribute('position') as THREE.BufferAttribute;
      const arr = attr.array as Float32Array;
      for (let i = 0; i < arr.length; i += 3) {
        arr[i + 1] -= 9.5 * dt;
        arr[i] += Math.sin(arr[i + 1] * 0.4) * 2.2 * dt;
        if (arr[i + 1] < 0) arr[i + 1] = 68;
      }
      attr.needsUpdate = true;
    }

    let triggeredThunder = false;
    if (this.weather === 'storm') {
      this.lightningTimer -= dt;
      if (this.lightningTimer <= 0) {
        this.lightningFlash = 1.0;
        this.lightningTimer = 7 + Math.random() * 11;
        triggeredThunder = true;
      }
      if (this.lightningFlash > 0) {
        const pal = TIME_PALETTES[this.timeOfDay];
        this.sunLight.intensity = pal.sunIntensity * 0.55 + this.lightningFlash * 5.2;
        this.lightningFlash = Math.max(0, this.lightningFlash - dt * 5.5);
      }
    }

    return triggeredThunder;
  }

  public dispose(): void {
    this.skyTexture.dispose();
    this.rainPoints.geometry.dispose();
    this.snowPoints.geometry.dispose();
  }
}
