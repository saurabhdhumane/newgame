import * as THREE from 'three';
import { TRACK_CONFIG } from '../shared/constants';
import type { TextureBundle } from './ProceduralTextures';
import { JUNCTION_DEFS, getSegmentAt } from './RailNetwork';
import { getZoneTypeAt, type TrackSample, type TrackSystem } from './TrackSystem';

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

function makeSpeedSignTexture(limit: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#f8fafc';
  ctx.beginPath();
  ctx.arc(64, 64, 58, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#d63d30';
  ctx.lineWidth = 12;
  ctx.stroke();
  ctx.fillStyle = '#101419';
  ctx.font = 'bold 44px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(String(limit), 64, 80);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

interface BirdAgent {
  mesh: THREE.Group;
  centerS: number;
  lat: number;
  height: number;
  radius: number;
  angle: number;
  speed: number;
  wingL: THREE.Mesh;
  wingR: THREE.Mesh;
}

/**
 * Chunk-based world streaming scenery & railway infrastructure manager.
 * Splits the 6.0 km route into 500m chunks, showing nearby chunks around the train
 * and culling far decorative chunks cleanly for rock-solid Chrome FPS.
 */
export class WorldChunks {
  public readonly group = new THREE.Group();
  private readonly chunks = new Map<number, THREE.Group>();
  private readonly birds: BirdAgent[] = [];
  private readonly track: TrackSystem;

  constructor(
    track: TrackSystem,
    textures: TextureBundle,
    computeTerrainHeight: (s: number, lat: number) => number,
  ) {
    this.track = track;
    this.buildInfrastructureChunks(textures, computeTerrainHeight);
    this.buildSoaringBirds();
  }

  private getChunk(s: number): THREE.Group {
    const idx = Math.floor(Math.max(0, s) / TRACK_CONFIG.chunkSize);
    let g = this.chunks.get(idx);
    if (!g) {
      g = new THREE.Group();
      this.chunks.set(idx, g);
      this.group.add(g);
    }
    return g;
  }

  private placeOnChunk(
    obj: THREE.Object3D,
    smp: TrackSample,
    lat: number,
    yOffset: number,
    s: number,
  ): void {
    obj.position.copy(smp.position).addScaledVector(smp.right, lat).addScaledVector(smp.up, yOffset);
    obj.quaternion.setFromRotationMatrix(this.track.getOrientationMatrix(smp));
    this.getChunk(s).add(obj);
  }

  private buildInfrastructureChunks(
    textures: TextureBundle,
    computeTerrainHeight: (s: number, lat: number) => number,
  ): void {
    const rand = mulberry32(990044);
    const fenceMat = new THREE.MeshStandardMaterial({ map: textures.fenceWoodMap, roughness: 0.92 });
    const poleMat = new THREE.MeshStandardMaterial({ color: 0x4b4640, roughness: 0.88 });
    const hutMat = new THREE.MeshStandardMaterial({ map: textures.concreteMap, color: 0xb7b8b3, roughness: 0.86 });
    const roofMat = new THREE.MeshStandardMaterial({ map: textures.roofTileMap, roughness: 0.78 });
    const chaletMat = new THREE.MeshStandardMaterial({ map: textures.villageFacadeMap, roughness: 0.85 });
    const metalMat = new THREE.MeshStandardMaterial({ color: 0x38414a, metalness: 0.7, roughness: 0.42 });

    // 1. Railway perimeter fencing & electric utility poles along open sections
    const fenceGeo = new THREE.BoxGeometry(0.16, 1.1, 14);
    const postGeo = new THREE.BoxGeometry(0.2, 1.45, 0.2);
    const poleGeo = new THREE.CylinderGeometry(0.14, 0.2, 8.2, 6);
    const crossArmGeo = new THREE.BoxGeometry(2.6, 0.16, 0.16);

    for (let s = 30; s < TRACK_CONFIG.length; s += 16) {
      const zType = getZoneTypeAt(s);
      if (zType !== 'normal') continue;
      const smp = this.track.sampleTrack(s);
      const chunk = this.getChunk(s);

      for (const side of [-1, 1]) {
        const lat = side * 14.2;
        const rail = new THREE.Mesh(fenceGeo, fenceMat);
        rail.position.copy(smp.position).addScaledVector(smp.right, lat).add(new THREE.Vector3(0, 0.35, 0));
        rail.quaternion.setFromRotationMatrix(this.track.getOrientationMatrix(smp));
        chunk.add(rail);

        const post = new THREE.Mesh(postGeo, fenceMat);
        post.position.copy(smp.position).addScaledVector(smp.right, lat).add(new THREE.Vector3(0, 0.25, 0));
        post.quaternion.setFromRotationMatrix(this.track.getOrientationMatrix(smp));
        chunk.add(post);
      }

      // Utility pole every 64m along left side
      if (s % 64 < 16) {
        const pole = new THREE.Group();
        const mast = new THREE.Mesh(poleGeo, poleMat);
        mast.position.y = 4.1;
        const arm = new THREE.Mesh(crossArmGeo, poleMat);
        arm.position.y = 7.4;
        pole.add(mast, arm);
        this.placeOnChunk(pole, smp, -18.5, -0.8, s);
      }
    }

    // 2. Trackside railway speed limit boards at start of every segment
    const cachedSignMats = new Map<number, THREE.MeshBasicMaterial>();
    for (let s = 120; s < TRACK_CONFIG.length - 120; s += 460) {
      if (getZoneTypeAt(s) !== 'normal') continue;
      const seg = getSegmentAt(s);
      let mat = cachedSignMats.get(seg.speedLimitKmh);
      if (!mat) {
        mat = new THREE.MeshBasicMaterial({ map: makeSpeedSignTexture(seg.speedLimitKmh) });
        cachedSignMats.set(seg.speedLimitKmh, mat);
      }
      const smp = this.track.sampleTrack(s);
      const signGroup = new THREE.Group();
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 3.8, 6), metalMat);
      post.position.y = 1.9;
      const plate = new THREE.Mesh(new THREE.CircleGeometry(0.85, 16), mat);
      plate.position.set(0, 3.9, 0.08);
      signGroup.add(post, plate);
      this.placeOnChunk(signGroup, smp, 12.6, 0, s);
    }

    // 3. Signal towers & relay huts near junctions
    for (const j of JUNCTION_DEFS) {
      const smp = this.track.sampleTrack(j.bladeStart + 10);
      const tower = new THREE.Group();
      const base = new THREE.Mesh(new THREE.BoxGeometry(5.6, 5.2, 6.2), hutMat);
      base.position.y = 2.6;
      const cab = new THREE.Mesh(
        new THREE.BoxGeometry(6.4, 2.8, 6.8),
        new THREE.MeshStandardMaterial({ color: 0x2c3b4c, roughness: 0.45, metalness: 0.35 }),
      );
      cab.position.y = 6.6;
      const top = new THREE.Mesh(new THREE.BoxGeometry(7.2, 0.55, 7.6), roofMat);
      top.position.y = 8.2;
      tower.add(base, cab, top);
      this.placeOnChunk(tower, smp, -21.5, -1.0, j.bladeStart);
    }

    // 4. Scenic Alpine Villages (timber-framed chalets with terracotta pitched roofs)
    const villageCenters = [760, 1600, 2980, 4240, 5050];
    for (const centerS of villageCenters) {
      const houseCount = 7 + Math.floor(rand() * 5);
      for (let i = 0; i < houseCount; i++) {
        const s = centerS + (rand() - 0.5) * 280;
        if (getZoneTypeAt(s) === 'bridge' || getZoneTypeAt(s) === 'tunnel') continue;
        const side = rand() < 0.5 ? -1 : 1;
        const lat = side * (34 + rand() * 44);
        const smp = this.track.sampleTrack(s);
        const hGround = computeTerrainHeight(s, lat);

        const w = 7 + rand() * 5;
        const h = 5.5 + rand() * 4.5;
        const d = 8 + rand() * 6;

        const house = new THREE.Group();
        const body = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), chaletMat);
        body.position.y = h * 0.5;
        body.castShadow = true;
        body.receiveShadow = true;

        const roof = new THREE.Mesh(new THREE.ConeGeometry(Math.max(w, d) * 0.72, 3.8, 4), roofMat);
        roof.rotation.y = Math.PI / 4;
        roof.position.y = h + 1.85;
        roof.scale.set(w / Math.max(w, d) * 1.15, 1, d / Math.max(w, d) * 1.15);
        house.add(body, roof);

        const pos = smp.position.clone().addScaledVector(smp.right, lat).add(new THREE.Vector3(0, hGround - 0.8, 0));
        house.position.copy(pos);
        house.rotation.y = rand() * Math.PI * 2;
        this.getChunk(s).add(house);
      }
    }

    // 5. Golden Valley Agricultural Crop Fields & Barns (2250 - 3350m)
    const cropMats = [
      new THREE.MeshStandardMaterial({ color: 0xbfa142, roughness: 0.96 }), // golden wheat
      new THREE.MeshStandardMaterial({ color: 0x4f7d32, roughness: 0.96 }), // emerald corn
      new THREE.MeshStandardMaterial({ color: 0x6b563a, roughness: 0.98 }), // tilled soil
    ];
    for (let s = 2320; s < 3280; s += 95) {
      if (getZoneTypeAt(s) === 'crossing') continue;
      const smp = this.track.sampleTrack(s);
      for (const side of [-1, 1]) {
        const lat = side * 52;
        const hGround = computeTerrainHeight(s, lat);
        const field = new THREE.Mesh(
          new THREE.PlaneGeometry(46, 78),
          cropMats[(Math.floor(s / 95) + (side === 1 ? 1 : 0)) % cropMats.length],
        );
        field.rotation.x = -Math.PI / 2;
        field.position.copy(smp.position).addScaledVector(smp.right, lat).add(new THREE.Vector3(0, hGround + 0.35, 0));
        field.rotation.z = Math.atan2(smp.right.z, smp.right.x);
        this.getChunk(s).add(field);
      }
    }

    // 6. Highland Metropolis Modern City Skyline (4550 - 5350m)
    const glassTowerMat = new THREE.MeshStandardMaterial({
      color: 0x2a3c4f,
      metalness: 0.82,
      roughness: 0.18,
    });
    const litWindowMat = new THREE.MeshBasicMaterial({ color: 0xffe4a8 });
    const concreteAptMat = new THREE.MeshStandardMaterial({
      map: textures.villageFacadeMap,
      color: 0x9aa3ad,
      roughness: 0.72,
    });
    const lampBulbMat = new THREE.MeshBasicMaterial({ color: 0xffefc2 });

    for (let s = 4580; s < 5320; s += 48) {
      if (getZoneTypeAt(s) === 'bridge' || getZoneTypeAt(s) === 'tunnel') continue;
      const smp = this.track.sampleTrack(s);
      for (const side of [-1, 1]) {
        const lat = side * (36 + rand() * 54);
        const hGround = computeTerrainHeight(s, lat);
        const isTower = rand() > 0.42;
        const w = isTower ? 14 + rand() * 12 : 12 + rand() * 8;
        const d = isTower ? 14 + rand() * 12 : 14 + rand() * 10;
        const h = isTower ? 46 + rand() * 72 : 20 + rand() * 24;

        const bldg = new THREE.Group();
        const body = new THREE.Mesh(
          new THREE.BoxGeometry(w, h, d),
          isTower ? glassTowerMat : concreteAptMat,
        );
        body.position.y = h * 0.5;
        body.castShadow = true;
        bldg.add(body);

        // Glowing rooftop beacon & horizontal lit floor bands (pops beautifully at sunset/night!)
        if (isTower) {
          for (let wy = 10; wy < h - 6; wy += 12) {
            const band = new THREE.Mesh(new THREE.BoxGeometry(w + 0.3, 1.3, d + 0.3), litWindowMat);
            band.position.y = wy;
            bldg.add(band);
          }
          const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.55, 10, 6), metalMat);
          spire.position.y = h + 5;
          bldg.add(spire);
        }

        const pos = smp.position.clone().addScaledVector(smp.right, lat).add(new THREE.Vector3(0, hGround - 1.2, 0));
        bldg.position.copy(pos);
        bldg.rotation.y = Math.atan2(smp.right.z, smp.right.x) + Math.PI / 2;
        this.getChunk(s).add(bldg);

        // Urban streetlights flanking the corridor
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.14, 7.2, 6), metalMat);
        post.position.copy(smp.position).addScaledVector(smp.right, side * 16.5).add(new THREE.Vector3(0, 3.2, 0));
        const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.32, 8, 8), lampBulbMat);
        bulb.position.copy(post.position).add(new THREE.Vector3(0, 3.6, 0));
        this.getChunk(s).add(post, bulb);
      }
    }

    // 7. Palm Trees in Desert Oasis (4150-4520m) & Azure Coastal Cove (5420-5960m)
    const palmTrunkMat = new THREE.MeshStandardMaterial({ map: textures.barkMap, color: 0x8d6e4c, roughness: 0.92 });
    const palmFrondMat = new THREE.MeshStandardMaterial({ map: textures.leafCanopyMap, color: 0x457d39, roughness: 0.8 });
    const palmZones = [
      { start: 4160, end: 4510 },
      { start: 5450, end: 5940 },
    ];
    for (const pz of palmZones) {
      for (let i = 0; i < 36; i++) {
        const s = pz.start + rand() * (pz.end - pz.start);
        if (getZoneTypeAt(s) !== 'normal') continue;
        const side = rand() < 0.5 ? -1 : 1;
        const lat = side * (22 + rand() * 38);
        const smp = this.track.sampleTrack(s);
        const hGround = computeTerrainHeight(s, lat);

        const palm = new THREE.Group();
        const th = 7.5 + rand() * 4.5;
        const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.34, th, 6), palmTrunkMat);
        trunk.position.y = th * 0.5;
        trunk.rotation.z = (rand() - 0.5) * 0.22;
        palm.add(trunk);

        for (let f = 0; f < 6; f++) {
          const frond = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.08, 3.8), palmFrondMat);
          const a = (f / 6) * Math.PI * 2;
          frond.position.set(Math.sin(a) * 1.4, th, Math.cos(a) * 1.4);
          frond.rotation.y = a;
          frond.rotation.x = 0.42;
          palm.add(frond);
        }
        palm.position.copy(smp.position).addScaledVector(smp.right, lat).add(new THREE.Vector3(0, hGround - 0.4, 0));
        this.getChunk(s).add(palm);
      }
    }
  }

  private buildSoaringBirds(): void {
    const birdMat = new THREE.MeshBasicMaterial({ color: 0x1c2228, side: THREE.DoubleSide });
    const wingGeo = new THREE.PlaneGeometry(1.5, 0.45);
    const rand = mulberry32(7733);

    for (let i = 0; i < 18; i++) {
      const bird = new THREE.Group();
      const wingL = new THREE.Mesh(wingGeo, birdMat);
      wingL.position.x = -0.75;
      const wingR = new THREE.Mesh(wingGeo, birdMat);
      wingR.position.x = 0.75;
      bird.add(wingL, wingR);
      this.group.add(bird);

      this.birds.push({
        mesh: bird,
        centerS: 300 + rand() * (TRACK_CONFIG.length - 600),
        lat: (rand() - 0.5) * 90,
        height: 44 + rand() * 38,
        radius: 22 + rand() * 28,
        angle: rand() * Math.PI * 2,
        speed: 0.45 + rand() * 0.4,
        wingL,
        wingR,
      });
    }
  }

  /** Streams nearby chunks visible and hides distant ones for sustained 60 FPS across long corridors. */
  public update(playerDistance: number, dt: number): void {
    const keepBehind = 950;
    const keepAhead = 1950;
    for (const [idx, group] of this.chunks.entries()) {
      const chunkStart = idx * TRACK_CONFIG.chunkSize;
      const chunkEnd = chunkStart + TRACK_CONFIG.chunkSize;
      const visible = chunkEnd >= playerDistance - keepBehind && chunkStart <= playerDistance + keepAhead;
      group.visible = visible;
    }

    for (const b of this.birds) {
      if (Math.abs(b.centerS - playerDistance) > 1200) {
        b.mesh.visible = false;
        continue;
      }
      b.mesh.visible = true;
      b.angle += dt * b.speed;
      const smp = this.track.sampleTrack(b.centerS);
      b.mesh.position
        .copy(smp.position)
        .addScaledVector(smp.right, b.lat + Math.cos(b.angle) * b.radius)
        .addScaledVector(smp.tangent, Math.sin(b.angle) * b.radius)
        .add(new THREE.Vector3(0, b.height, 0));
      b.mesh.rotation.y = -b.angle;
      const flap = Math.sin(b.angle * 9) * 0.45;
      b.wingL.rotation.z = flap;
      b.wingR.rotation.z = -flap;
    }
  }
}
