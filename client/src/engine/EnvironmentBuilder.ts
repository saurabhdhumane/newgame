import * as THREE from 'three';
import { GRAPHICS_PRESETS, MOUNTAIN_EXPRESS_ZONES, TRACK_CONFIG } from '../shared/constants';
import type { GraphicsQuality } from '../shared/types';
import { computeTrackCenterline, getZoneTypeAt, type TrackSystem } from './TrackSystem';
import type { TextureBundle } from './ProceduralTextures';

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
  private readonly cloudGroup = new THREE.Group();

  constructor(
    scene: THREE.Scene,
    track: TrackSystem,
    textures: TextureBundle,
    quality: GraphicsQuality,
  ) {
    this.setupLightingAndSky(scene, textures, quality);
    this.buildTerrain(track, textures);
    this.buildAlpinePeaks(track);
    this.buildForests(track, quality);
    this.buildClouds();
    this.group.add(this.cloudGroup);
  }

  private setupLightingAndSky(
    scene: THREE.Scene,
    textures: TextureBundle,
    quality: GraphicsQuality,
  ): void {
    const preset = GRAPHICS_PRESETS[quality];

    // Equirectangular procedural sky dome gives realistic sky & metallic reflections
    scene.background = textures.skyCanvasTexture;
    scene.environment = quality === 'low' ? null : textures.skyCanvasTexture;
    scene.fog = new THREE.FogExp2(0xc4ccd2, 0.0011 / preset.fogScale);

    // Warm crisp golden-afternoon sunlight
    const sun = new THREE.DirectionalLight(0xfff1dc, 2.5);
    sun.position.set(160, 210, -450);
    sun.castShadow = preset.shadows;
    if (preset.shadows) {
      sun.shadow.mapSize.set(preset.shadowMapSize, preset.shadowMapSize);
      sun.shadow.camera.near = 20;
      sun.shadow.camera.far = 900;
      const d = 220;
      sun.shadow.camera.left = -d;
      sun.shadow.camera.right = d;
      sun.shadow.camera.top = d;
      sun.shadow.camera.bottom = -d;
      sun.shadow.bias = -0.0005;
    }
    this.group.add(sun);

    // Cool sky / warm earth hemisphere bounce
    const hemi = new THREE.HemisphereLight(0x88b4dc, 0x5c5346, 0.95);
    this.group.add(hemi);

    // Subtle cool rim fill from opposite horizon for crisp PBR bevel readability
    const rim = new THREE.DirectionalLight(0x8db3d8, 0.55);
    rim.position.set(-180, 90, 220);
    this.group.add(rim);
  }

  private computeTerrainHeight(s: number, lat: number): number {
    const absLat = Math.abs(lat);
    const bridgeFactor = isBridgeDistance(s) ? 1 : 0;
    const tunnelFactor = isTunnelDistance(s) ? 1 : 0;

    if (absLat < 22) {
      return bridgeFactor ? -28.0 : -1.5;
    }
    if (absLat < 38) {
      return bridgeFactor ? -27.0 : -2.1;
    }
    const rise = Math.pow((absLat - 30) / 140, 1.45) * 82;
    const wave = Math.sin(s * 0.008 + lat * 0.02) * 14 + Math.cos(s * 0.015 - lat * 0.012) * 9;
    return -2.4 + rise + wave - (bridgeFactor ? 22 : 0) + (tunnelFactor ? 12 : 0);
  }

  private buildTerrain(track: TrackSystem, textures: TextureBundle): void {
    // Wide ribbon terrain following the spline corridor, dipping cleanly beneath bridges
    const sStart = -220;
    const sEnd = TRACK_CONFIG.length + 340;
    const sStep = 22;
    const crossOffsets = [-260, -140, -68, -28, -14.5, 14.5, 28, 68, 140, 260];

    const positions: number[] = [];
    const uvs: number[] = [];
    const colors: number[] = [];
    const indices: number[] = [];

    const colMeadow = new THREE.Color(0x526b3e);
    const colScree = new THREE.Color(0x6e736c);
    const colSnow = new THREE.Color(0xe1e8ed);
    const colTmp = new THREE.Color();

    let rows = 0;
    for (let s = sStart; s <= sEnd; s += sStep) {
      const smp = track.sampleTrack(Math.max(-130, Math.min(TRACK_CONFIG.length + 260, s)));

      for (let c = 0; c < crossOffsets.length; c++) {
        const lat = crossOffsets[c];
        const h = this.computeTerrainHeight(s, lat);

        const p = smp.position
          .clone()
          .addScaledVector(smp.right, lat)
          .add(new THREE.Vector3(0, h, 0));
        // Extrude cleanly along Z beyond spline ends
        if (s < -130) p.z = -s;
        if (s > TRACK_CONFIG.length + 260) p.z = -s;

        positions.push(p.x, p.y, p.z);
        uvs.push(c * 0.4, (s - sStart) * 0.012);

        if (h > 42) {
          colTmp.lerpColors(colScree, colSnow, Math.min(1, (h - 42) / 28));
        } else if (h > 14) {
          colTmp.lerpColors(colMeadow, colScree, Math.min(1, (h - 14) / 28));
        } else {
          colTmp.copy(colMeadow);
        }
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
        // Upward-facing (+Y) CCW winding along -Z spline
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

  private buildAlpinePeaks(track: TrackSystem): void {
    const rand = mulberry32(9001);
    const rockMat = new THREE.MeshStandardMaterial({
      color: 0x5c646b,
      roughness: 0.92,
      flatShading: true,
    });
    const snowMat = new THREE.MeshStandardMaterial({
      color: 0xe6edf2,
      roughness: 0.85,
      flatShading: true,
    });

    const peakCount = 34;
    for (let i = 0; i < peakCount; i++) {
      const s = -150 + (i / peakCount) * (TRACK_CONFIG.length + 520);
      const smp = track.sampleTrack(Math.max(0, Math.min(TRACK_CONFIG.length, s)));
      const side = i % 2 === 0 ? -1 : 1;
      const dist = 200 + rand() * 190;
      const height = 115 + rand() * 115;
      const radius = 85 + rand() * 65;

      const peakGroup = new THREE.Group();
      const basePos = smp.position
        .clone()
        .addScaledVector(smp.right, side * dist);
      peakGroup.position.set(basePos.x, smp.position.y - 24, basePos.z);

      const cone = new THREE.Mesh(new THREE.ConeGeometry(radius, height, 7), rockMat);
      cone.position.y = height * 0.5;
      cone.rotation.y = rand() * Math.PI * 2;
      peakGroup.add(cone);

      // Snow cap cone
      const capHeight = height * 0.38;
      const cap = new THREE.Mesh(new THREE.ConeGeometry(radius * 0.39, capHeight, 7), snowMat);
      cap.position.y = height - capHeight * 0.48;
      cap.rotation.y = cone.rotation.y;
      peakGroup.add(cap);

      this.group.add(peakGroup);
    }
  }

  private buildForests(track: TrackSystem, quality: GraphicsQuality): void {
    const preset = GRAPHICS_PRESETS[quality];
    const rand = mulberry32(314159);
    const treeCount = Math.floor(680 * preset.treeDensity);

    // Multi-tier conifer pine built from two instanced meshes (trunk + foliage cone)
    const trunkGeo = new THREE.CylinderGeometry(0.28, 0.42, 4.4, 5);
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x4b382a, roughness: 0.96 });
    const foliageGeo = new THREE.ConeGeometry(2.8, 9.2, 6);
    const foliageMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.9,
      flatShading: true,
    });

    const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, treeCount);
    const foliages = new THREE.InstancedMesh(foliageGeo, foliageMat, treeCount);
    foliages.castShadow = preset.shadows;
    foliages.receiveShadow = true;

    const dummy = new THREE.Object3D();
    const color = new THREE.Color();
    const pCenter = new THREE.Vector3();
    let placed = 0;

    for (let i = 0; i < treeCount * 2 && placed < treeCount; i++) {
      const s = -60 + rand() * (TRACK_CONFIG.length + 180);
      if (isBridgeDistance(s) || isTunnelDistance(s) || getZoneTypeAt(s) !== 'normal') continue;
      const smp = track.sampleTrack(s);
      computeTrackCenterline(s, pCenter);

      const side = rand() < 0.5 ? -1 : 1;
      const lat = side * (22 + rand() * 88);
      const scale = 0.72 + rand() * 1.15;
      // Sample exact terrain height and embed trunk 0.8m into the ground so nothing floats
      const h = this.computeTerrainHeight(s, lat);
      const basePos = smp.position
        .clone()
        .addScaledVector(smp.right, lat)
        .add(new THREE.Vector3(0, h - 0.8, 0));

      dummy.position.set(basePos.x, basePos.y + 2.2 * scale, basePos.z);
      dummy.rotation.set(0, rand() * Math.PI * 2, 0);
      dummy.scale.set(scale, scale, scale);
      dummy.updateMatrix();
      trunks.setMatrixAt(placed, dummy.matrix);

      dummy.position.set(basePos.x, basePos.y + 7.1 * scale, basePos.z);
      dummy.updateMatrix();
      foliages.setMatrixAt(placed, dummy.matrix);

      // Rich natural pine greens
      const hue = 0.27 + (rand() - 0.5) * 0.06;
      const sat = 0.34 + rand() * 0.16;
      const light = 0.2 + rand() * 0.12;
      color.setHSL(hue, sat, light);
      foliages.setColorAt(placed, color);
      placed++;
    }

    trunks.count = placed;
    foliages.count = placed;
    trunks.instanceMatrix.needsUpdate = true;
    foliages.instanceMatrix.needsUpdate = true;
    if (foliages.instanceColor) foliages.instanceColor.needsUpdate = true;

    this.group.add(trunks, foliages);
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

    for (let i = 0; i < 24; i++) {
      const cluster = new THREE.Group();
      const s = rand() * TRACK_CONFIG.length;
      const center = computeTrackCenterline(s);
      cluster.position.set(
        center.x + (rand() - 0.5) * 700,
        155 + rand() * 75,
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

  public update(dt: number): void {
    // Gentle atmospheric cloud drift
    this.cloudGroup.position.x += dt * 1.4;
    if (this.cloudGroup.position.x > 160) {
      this.cloudGroup.position.x = -160;
    }
  }
}
