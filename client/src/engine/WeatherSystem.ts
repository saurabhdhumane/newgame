import * as THREE from 'three';
import { GRAPHICS_PRESETS } from '../shared/constants';
import type { GraphicsQuality, TimeOfDay, WeatherType } from '../shared/types';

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
  nightFactor: number;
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
    nightFactor: 0.08,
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
    nightFactor: 0.0,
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
    nightFactor: 0.45,
  },
  night: {
    top: '#090e1a',
    mid: '#142038',
    horizon: '#203047',
    fog: 0x162133,
    sunColor: 0x9db8e6,
    sunIntensity: 0.7,
    sunPos: [-120, 190, -340],
    hemiSky: 0x263959,
    hemiGround: 0x14171c,
    hemiIntensity: 0.56,
    exposure: 1.04,
    nightFactor: 1.0,
  },
};

export class WeatherSystem {
  private readonly scene: THREE.Scene;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly sunLight: THREE.DirectionalLight;
  private readonly hemiLight: THREE.HemisphereLight;
  private readonly rainPoints: THREE.Points;
  private readonly snowPoints: THREE.Points;
  private readonly celestialGroup = new THREE.Group();
  private readonly moonMesh: THREE.Mesh;
  private readonly starPoints: THREE.Points;
  private readonly precipGroup = new THREE.Group();
  private skyCanvas: HTMLCanvasElement;
  private skyTexture: THREE.CanvasTexture;
  private quality: GraphicsQuality;
  private weather: WeatherType = 'clear';
  private timeOfDay: TimeOfDay = 'afternoon';
  private autoCycle = false;
  private cycleClock = 0;
  private lightningTimer = 8;
  private lightningFlash = 0;

  public readonly skyColor = new THREE.Color(0x88b8db);
  public readonly sunColor = new THREE.Color(0xfff1d4);
  public readonly sunDir = new THREE.Vector3(0.4, 0.6, -0.6).normalize();
  public nightFactor = 0;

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

    // Celestial Moon + 1,000 sparkling night stars following the viewer horizon
    this.moonMesh = new THREE.Mesh(
      new THREE.SphereGeometry(22, 16, 16),
      new THREE.MeshBasicMaterial({ color: 0xeaf0ff }),
    );
    this.moonMesh.position.set(-220, 290, -780);
    this.celestialGroup.add(this.moonMesh);

    const starPos = new Float32Array(1000 * 3);
    for (let i = 0; i < 1000; i++) {
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.random() * Math.PI * 0.44;
      const r = 920;
      starPos[i * 3] = Math.sin(phi) * Math.cos(theta) * r;
      starPos[i * 3 + 1] = Math.cos(phi) * r + 80;
      starPos[i * 3 + 2] = Math.sin(phi) * Math.sin(theta) * r;
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
    this.starPoints = new THREE.Points(
      starGeo,
      new THREE.PointsMaterial({ color: 0xf8fafc, size: 2.2, transparent: true, opacity: 0, depthWrite: false }),
    );
    this.celestialGroup.add(this.starPoints);
    this.scene.add(this.celestialGroup);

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
    const pts = new THREE.Points(geo, new THREE.PointsMaterial({ color, size, transparent: true, opacity, depthWrite: false }));
    pts.visible = false;
    return pts;
  }

  public setAutoCycle(enabled: boolean): void {
    this.autoCycle = enabled;
  }

  public isNight(): boolean {
    return this.nightFactor > 0.6;
  }

  public isWet(): boolean {
    return this.weather === 'rain' || this.weather === 'heavy_rain' || this.weather === 'storm';
  }

  public getWindIntensity(): number {
    if (this.weather === 'storm' || this.weather === 'heavy_rain') return 2.5;
    if (this.weather === 'rain' || this.weather === 'snow') return 1.65;
    if (this.weather === 'cloudy') return 1.2;
    return 0.85;
  }

  public apply(weather: WeatherType, timeOfDay: TimeOfDay, quality: GraphicsQuality): void {
    this.weather = weather;
    this.timeOfDay = timeOfDay;
    this.quality = quality;

    const pal = TIME_PALETTES[timeOfDay];
    const preset = GRAPHICS_PRESETS[quality];
    this.nightFactor = pal.nightFactor;

    const stormDim = weather === 'storm' ? 0.55 : weather === 'heavy_rain' ? 0.65 : weather === 'rain' || weather === 'cloudy' ? 0.78 : 1.0;
    const fogMult =
      weather === 'fog' ? 2.6 : weather === 'heavy_rain' || weather === 'storm' ? 1.85 : weather === 'snow' ? 1.7 : weather === 'rain' ? 1.45 : 1.0;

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
    this.scene.fog = new THREE.FogExp2(fogColor.getHex(), (0.0009 * fogMult) / preset.fogScale);

    this.skyColor.set(pal.mid);
    this.sunColor.setHex(pal.sunColor);
    this.sunDir.set(pal.sunPos[0], pal.sunPos[1], pal.sunPos[2]).normalize();

    this.sunLight.color.setHex(pal.sunColor);
    this.sunLight.intensity = pal.sunIntensity * stormDim;
    this.sunLight.position.set(pal.sunPos[0], pal.sunPos[1], pal.sunPos[2]);

    this.hemiLight.color.setHex(pal.hemiSky);
    this.hemiLight.groundColor.setHex(pal.hemiGround);
    this.hemiLight.intensity = pal.hemiIntensity * Math.max(0.75, stormDim);

    this.renderer.toneMappingExposure = pal.exposure;

    // Moon & stars visibility tied smoothly to dusk/night
    this.moonMesh.visible = this.nightFactor > 0.35;
    (this.starPoints.material as THREE.PointsMaterial).opacity = Math.max(0, (this.nightFactor - 0.3) * 1.3);

    this.rainPoints.visible = weather === 'rain' || weather === 'heavy_rain' || weather === 'storm';
    (this.rainPoints.material as THREE.PointsMaterial).opacity = weather === 'rain' ? 0.45 : 0.72;
    this.snowPoints.visible = weather === 'snow';
  }

  public update(cameraPos: THREE.Vector3, dt: number): boolean {
    this.precipGroup.position.set(cameraPos.x, Math.max(0, cameraPos.y - 16), cameraPos.z);
    this.celestialGroup.position.set(cameraPos.x, 0, cameraPos.z);

    if (this.autoCycle) {
      this.cycleClock += dt;
      // Smoothly transition across time periods every ~32 seconds in Long Journey / Free Drive
      const order: TimeOfDay[] = ['morning', 'afternoon', 'sunset', 'night'];
      const target = order[Math.floor(this.cycleClock / 32) % order.length];
      if (target !== this.timeOfDay) {
        this.apply(this.weather, target, this.quality);
      }
    }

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
    this.starPoints.geometry.dispose();
  }
}
