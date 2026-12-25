import * as THREE from 'three';
import { MOUNTAIN_EXPRESS_ZONES, TRACK_CONFIG } from '../shared/constants';
import type { GraphicsQuality } from '../shared/types';
import { sampleBlendedBiomeColor } from './BiomeSystem';
import type { TextureBundle } from './ProceduralTextures';
import { computeTrackCenterline, type TrackSystem } from './TrackSystem';
import { VegetationBuilder } from './VegetationBuilder';
import { WaterSystem } from './WaterSystem';
import { WildlifeAndTraffic } from './WildlifeAndTraffic';
import { WorldChunks } from './WorldChunks';
import type { RoadCrossingState } from '../shared/types';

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

function isBridgeDistance(s: number): boolean {
  return MOUNTAIN_EXPRESS_ZONES.some((z) => z.type === 'bridge' && s >= z.start - 20 && s <= z.end + 20);
}

function isTunnelDistance(s: number): boolean {
  return MOUNTAIN_EXPRESS_ZONES.some((z) => z.type === 'tunnel' && s >= z.start - 15 && s <= z.end + 15);
}

export class EnvironmentBuilder {
  public readonly group = new THREE.Group();
  public readonly sunLight: THREE.DirectionalLight;
  public readonly hemiLight: THREE.HemisphereLight;
  public readonly waterSystem: WaterSystem;
  public readonly wildlifeAndTraffic: WildlifeAndTraffic;
  private readonly cloudGroup = new THREE.Group();
  private readonly vegetation: VegetationBuilder;
  private readonly worldChunks: WorldChunks;

  constructor(
    track: TrackSystem,
    textures: TextureBundle,
    quality: GraphicsQuality,
  ) {
    // Sun & hemisphere lights driven dynamically by WeatherSystem
    this.sunLight = new THREE.DirectionalLight(0xfff3de, 2.5);
    this.sunLight.position.set(160, 220, -450);
    this.sunLight.castShadow = quality !== 'low';
    if (quality !== 'low') {
      const mapSize = quality === 'ultra' ? 4096 : quality === 'high' ? 2048 : 1024;
      this.sunLight.shadow.mapSize.set(mapSize, mapSize);
      this.sunLight.shadow.camera.near = 20;
      this.sunLight.shadow.camera.far = 960;
      const d = 240;
      this.sunLight.shadow.camera.left = -d;
      this.sunLight.shadow.camera.right = d;
      this.sunLight.shadow.camera.top = d;
      this.sunLight.shadow.camera.bottom = -d;
      this.sunLight.shadow.bias = -0.0005;
    }
    this.group.add(this.sunLight);

    this.hemiLight = new THREE.HemisphereLight(0x8bb6df, 0x5c5346, 0.95);
    this.group.add(this.hemiLight);

    const rim = new THREE.DirectionalLight(0x8db3d8, 0.45);
    rim.position.set(-180, 90, 220);
    this.group.add(rim);

    this.buildTerrain(track, textures);
    this.buildAlpinePeaks(track, textures);
    this.buildClouds();
    this.group.add(this.cloudGroup);

    // Multi-species wind-animated natural vegetation & boulders
    this.vegetation = new VegetationBuilder(track, textures, quality, (s, lat) => this.computeTerrainHeight(s, lat));
    this.group.add(this.vegetation.group);

    // Chunk-based streaming railway infrastructure, villages, farms, city skyline & soaring birds
    this.worldChunks = new WorldChunks(track, textures, (s, lat) => this.computeTerrainHeight(s, lat));
    this.group.add(this.worldChunks.group);

    // GLSL animated rivers, alpine lake, twin waterfall, reservoir & coastal sea
    this.waterSystem = new WaterSystem(track);
    this.group.add(this.waterSystem.group);

    // Living wildlife (deer, cows, butterflies) & moving road traffic obeying crossings
    this.wildlifeAndTraffic = new WildlifeAndTraffic(track, (s, lat) => this.computeTerrainHeight(s, lat));
    this.group.add(this.wildlifeAndTraffic.group);
  }

  public computeTerrainHeight(s: number, lat: number): number {
    const absLat = Math.abs(lat);
    const bridgeFactor = isBridgeDistance(s) ? 1 : 0;
    const tunnelFactor = isTunnelDistance(s) ? 1 : 0;

    if (absLat < 22) {
      return bridgeFactor ? -28.0 : -1.5;
    }
    if (absLat < 38) {
      return bridgeFactor ? -27.0 : -2.1;
    }
    const rise = Math.pow((absLat - 30) / 140, 1.45) * 84;
    const wave = Math.sin(s * 0.008 + lat * 0.02) * 14 + Math.cos(s * 0.015 - lat * 0.012) * 9;
    return -2.4 + rise + wave - (bridgeFactor ? 22 : 0) + (tunnelFactor ? 12 : 0);
  }

  private buildTerrain(track: TrackSystem, textures: TextureBundle): void {
    const sStart = -220;
    const sEnd = TRACK_CONFIG.length + 340;
    const sStep = 24;
    const crossOffsets = [-270, -148, -72, -32, -16, 16, 32, 72, 148, 270];

    const positions: number[] = [];
    const uvs: number[] = [];
    const colors: number[] = [];
    const indices: number[] = [];
    const colTmp = new THREE.Color();

    let rows = 0;
    for (let s = sStart; s <= sEnd; s += sStep) {
      const smp = track.sampleTrack(Math.max(-130, Math.min(TRACK_CONFIG.length + 260, s)));
      for (let c = 0; c < crossOffsets.length; c++) {
        const lat = crossOffsets[c];
        const h = this.computeTerrainHeight(s, lat);
        const p = smp.position.clone().addScaledVector(smp.right, lat).add(new THREE.Vector3(0, h, 0));
        if (s < -130) p.z = -s;
        if (s > TRACK_CONFIG.length + 260) p.z = -s;

        positions.push(p.x, p.y, p.z);
        uvs.push(c * 0.4, (s - sStart) * 0.012);

        sampleBlendedBiomeColor(s, h, colTmp);
        colors.push(colTmp.r, colTmp.g, colTmp.b);
      }
      rows++;
    }

    const stride = crossOffsets.length;
    for (let r = 0; r < rows - 1; r++) {
      for (let c = 0; c < stride - 1; c++) {
        const a = r * stride + c;
        const b = a + 1;
        const d = (r + 1) * stride + c;
        const e = d + 1;
        indices.push(a, b, e);
        indices.push(a, e, d);
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    geo.setIndex(indices);
    geo.computeVertexNormals();

    const mat = new THREE.MeshStandardMaterial({
      map: textures.alpineGroundMap,
      bumpMap: textures.alpineGroundBump,
      bumpScale: 0.3,
      vertexColors: true,
      roughness: 0.94,
      metalness: 0.02,
    });
    const terrain = new THREE.Mesh(geo, mat);
    terrain.receiveShadow = true;
    this.group.add(terrain);
  }

  private buildAlpinePeaks(track: TrackSystem, textures: TextureBundle): void {
    const rand = mulberry32(9001);
    const rockMat = new THREE.MeshStandardMaterial({
      map: textures.rockMap,
      color: 0x70777d,
      roughness: 0.92,
      flatShading: true,
    });
    const snowMat = new THREE.MeshStandardMaterial({
      color: 0xe6edf2,
      roughness: 0.85,
      flatShading: true,
    });

    const peakCount = 46;
    for (let i = 0; i < peakCount; i++) {
      const s = -150 + (i / peakCount) * (TRACK_CONFIG.length + 520);
      const smp = track.sampleTrack(Math.max(0, Math.min(TRACK_CONFIG.length, s)));
      const side = i % 2 === 0 ? -1 : 1;
      const dist = 205 + rand() * 195;
      const height = 115 + rand() * 125;
      const radius = 85 + rand() * 68;

      const peakGroup = new THREE.Group();
      const basePos = smp.position.clone().addScaledVector(smp.right, side * dist);
      peakGroup.position.set(basePos.x, smp.position.y - 24, basePos.z);

      const cone = new THREE.Mesh(new THREE.ConeGeometry(radius, height, 8), rockMat);
      cone.position.y = height * 0.5;
      cone.rotation.y = rand() * Math.PI * 2;
      peakGroup.add(cone);

      const capHeight = height * 0.4;
      const cap = new THREE.Mesh(new THREE.ConeGeometry(radius * 0.41, capHeight, 8), snowMat);
      cap.position.y = height - capHeight * 0.48;
      cap.rotation.y = cone.rotation.y;
      peakGroup.add(cap);

      this.group.add(peakGroup);
    }
  }

  private buildClouds(): void {
    const rand = mulberry32(4242);
    const cloudMat = new THREE.MeshStandardMaterial({
      color: 0xf7f2ea,
      roughness: 0.98,
      metalness: 0.0,
      transparent: true,
      opacity: 0.72,
    });
    const puffGeo = new THREE.DodecahedronGeometry(18, 1);

    for (let i = 0; i < 34; i++) {
      const cluster = new THREE.Group();
      const s = rand() * TRACK_CONFIG.length;
      const center = computeTrackCenterline(s);
      cluster.position.set(
        center.x + (rand() - 0.5) * 760,
        155 + rand() * 80,
        center.z + (rand() - 0.5) * 200,
      );
      const puffs = 3 + Math.floor(rand() * 3);
      for (let p = 0; p < puffs; p++) {
        const puff = new THREE.Mesh(puffGeo, cloudMat);
        puff.position.set((p - 1.5) * 22 + (rand() - 0.5) * 10, (rand() - 0.5) * 8, (rand() - 0.5) * 14);
        puff.scale.set(1.3 + rand() * 0.9, 0.45 + rand() * 0.25, 0.9 + rand() * 0.6);
        cluster.add(puff);
      }
      this.cloudGroup.add(cluster);
    }
  }

  public update(
    playerDistance: number,
    windIntensity: number,
    dt: number,
    crossings?: Record<string, RoadCrossingState>,
    skyColor?: THREE.Color,
    sunColor?: THREE.Color,
    sunDir?: THREE.Vector3,
    nightFactor = 0,
  ): void {
    this.cloudGroup.position.x += dt * (1.2 + windIntensity * 1.4);
    if (this.cloudGroup.position.x > 180) this.cloudGroup.position.x = -180;
    this.vegetation.update(dt, windIntensity);
    this.worldChunks.update(playerDistance, dt);
    if (crossings) this.wildlifeAndTraffic.update(crossings, dt);
    if (skyColor && sunColor && sunDir) {
      this.waterSystem.update(dt, skyColor, sunColor, sunDir, nightFactor);
    }
  }

  public dispose(): void {
    this.waterSystem.dispose();
  }
}
