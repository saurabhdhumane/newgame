import * as THREE from 'three';
import { GRAPHICS_PRESETS, MOUNTAIN_EXPRESS_ZONES, TRACK_CONFIG } from '../shared/constants';
import type { GraphicsQuality } from '../shared/types';
import type { TextureBundle } from './ProceduralTextures';
import { getZoneTypeAt, type TrackSystem } from './TrackSystem';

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

function isBridgeOrTunnel(s: number): boolean {
  return MOUNTAIN_EXPRESS_ZONES.some((z) => s >= z.start - 20 && s <= z.end + 20);
}

/**
 * Multi-species, wind-animated vegetation & alpine geology builder.
 * Replaces primitive single-cone pines with:
 *  - Multi-tiered textured Alpine Spruce / Pine trees with tapered bark trunks
 *  - Branching broadleaf Forest Oak / Birch trees with organic multi-lobe crowns
 *  - Tall slender Woodland Cypress trees
 *  - Clustered bushes & embankment shrubs
 *  - Meadow grass & wildflower tufts
 *  - Stratified granite boulders & rock outcrops
 */
export class VegetationBuilder {
  public readonly group = new THREE.Group();
  private readonly swayMeshes: THREE.Object3D[] = [];
  private windTime = 0;

  constructor(
    track: TrackSystem,
    textures: TextureBundle,
    quality: GraphicsQuality,
    computeTerrainHeight: (s: number, lat: number) => number,
  ) {
    const preset = GRAPHICS_PRESETS[quality];
    const rand = mulberry32(842026);

    const barkMat = new THREE.MeshStandardMaterial({
      map: textures.barkMap,
      bumpMap: textures.barkBump,
      bumpScale: 0.14,
      roughness: 0.94,
    });
    const pineMat = new THREE.MeshStandardMaterial({
      map: textures.pineBoughMap,
      roughness: 0.88,
      metalness: 0.02,
    });
    const oakMat = new THREE.MeshStandardMaterial({
      map: textures.leafCanopyMap,
      roughness: 0.84,
      metalness: 0.02,
    });
    const shrubMat = new THREE.MeshStandardMaterial({
      map: textures.leafCanopyMap,
      color: 0x5c7840,
      roughness: 0.9,
    });
    const rockMat = new THREE.MeshStandardMaterial({
      map: textures.rockMap,
      roughness: 0.92,
      flatShading: true,
    });
    const flowerMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.78,
    });

    // Reusable geometries for instanced multi-species realism
    const spruceTrunkGeo = new THREE.CylinderGeometry(0.18, 0.44, 7.2, 7);
    const spruceTier1Geo = new THREE.ConeGeometry(3.4, 5.2, 8);
    const spruceTier2Geo = new THREE.ConeGeometry(2.6, 4.6, 8);
    const spruceTier3Geo = new THREE.ConeGeometry(1.75, 4.0, 7);

    const oakTrunkGeo = new THREE.CylinderGeometry(0.24, 0.48, 5.4, 7);
    const oakLobeGeo = new THREE.IcosahedronGeometry(2.6, 1);

    const cypressTrunkGeo = new THREE.CylinderGeometry(0.14, 0.28, 3.8, 6);
    const cypressCrownGeo = new THREE.CapsuleGeometry(1.25, 6.4, 5, 7);

    const shrubGeo = new THREE.IcosahedronGeometry(1.25, 1);
    const rockGeo = new THREE.DodecahedronGeometry(1.8, 1);
    const grassGeo = new THREE.ConeGeometry(0.45, 1.3, 4);
    const flowerGeo = new THREE.IcosahedronGeometry(0.32, 0);

    const spruceCount = Math.floor(340 * preset.treeDensity);
    const oakCount = Math.floor(170 * preset.treeDensity);
    const cypressCount = Math.floor(140 * preset.treeDensity);
    const shrubCount = Math.floor(260 * preset.treeDensity);
    const rockCount = Math.floor(110 * preset.treeDensity);
    const grassCount = Math.floor(380 * preset.treeDensity);

    // 1. Multi-tiered Alpine Spruce / Pine
    const spTrunks = new THREE.InstancedMesh(spruceTrunkGeo, barkMat, spruceCount);
    const spT1 = new THREE.InstancedMesh(spruceTier1Geo, pineMat, spruceCount);
    const spT2 = new THREE.InstancedMesh(spruceTier2Geo, pineMat, spruceCount);
    const spT3 = new THREE.InstancedMesh(spruceTier3Geo, pineMat, spruceCount);
    spT1.castShadow = preset.shadows;
    spT2.castShadow = preset.shadows;
    spT1.receiveShadow = true;

    // 2. Branching Broadleaf Forest Oaks (2 overlapping offset canopy lobes per tree)
    const oakTrunks = new THREE.InstancedMesh(oakTrunkGeo, barkMat, oakCount);
    const oakCrownsA = new THREE.InstancedMesh(oakLobeGeo, oakMat, oakCount);
    const oakCrownsB = new THREE.InstancedMesh(oakLobeGeo, oakMat, oakCount);
    oakCrownsA.castShadow = preset.shadows;
    oakCrownsA.receiveShadow = true;

    // 3. Slender Tall Cypress / Cedar
    const cypTrunks = new THREE.InstancedMesh(cypressTrunkGeo, barkMat, cypressCount);
    const cypCrowns = new THREE.InstancedMesh(cypressCrownGeo, pineMat, cypressCount);
    cypCrowns.castShadow = preset.shadows;

    // 4. Shrubs & Bushes
    const shrubs = new THREE.InstancedMesh(shrubGeo, shrubMat, shrubCount);
    shrubs.receiveShadow = true;

    // 5. Stratified Granite Boulders
    const rocks = new THREE.InstancedMesh(rockGeo, rockMat, rockCount);
    rocks.castShadow = preset.shadows;
    rocks.receiveShadow = true;

    // 6. Embankment Grass & Wildflowers
    const grasses = new THREE.InstancedMesh(grassGeo, shrubMat, grassCount);
    const flowers = new THREE.InstancedMesh(flowerGeo, flowerMat, Math.floor(grassCount * 0.45));

    const dummy = new THREE.Object3D();
    const color = new THREE.Color();

    const sampleGroundedSpot = (minLat: number, maxLat: number) => {
      for (let attempt = 0; attempt < 8; attempt++) {
        const s = -80 + rand() * (TRACK_CONFIG.length + 240);
        if (isBridgeOrTunnel(s) || getZoneTypeAt(s) !== 'normal') continue;
        const side = rand() < 0.5 ? -1 : 1;
        const lat = side * (minLat + rand() * (maxLat - minLat));
        const smp = track.sampleTrack(s);
        const h = computeTerrainHeight(s, lat);
        const pos = smp.position.clone().addScaledVector(smp.right, lat).add(new THREE.Vector3(0, h - 0.55, 0));
        return { pos, s, lat };
      }
      return null;
    };

    // Place Spruces
    let pSp = 0;
    for (let i = 0; i < spruceCount * 2 && pSp < spruceCount; i++) {
      const spot = sampleGroundedSpot(24, 118);
      if (!spot) continue;
      const sc = 0.78 + rand() * 0.92;
      const rotY = rand() * Math.PI * 2;
      const leanX = (rand() - 0.5) * 0.08;
      const leanZ = (rand() - 0.5) * 0.08;

      dummy.position.set(spot.pos.x, spot.pos.y + 3.4 * sc, spot.pos.z);
      dummy.rotation.set(leanX, rotY, leanZ);
      dummy.scale.set(sc, sc, sc);
      dummy.updateMatrix();
      spTrunks.setMatrixAt(pSp, dummy.matrix);

      dummy.position.set(spot.pos.x, spot.pos.y + 6.0 * sc, spot.pos.z);
      dummy.scale.set(sc * (0.95 + rand() * 0.16), sc, sc * (0.95 + rand() * 0.16));
      dummy.updateMatrix();
      spT1.setMatrixAt(pSp, dummy.matrix);

      dummy.position.set(spot.pos.x, spot.pos.y + 8.6 * sc, spot.pos.z);
      dummy.rotation.y = rotY + 0.8;
      dummy.updateMatrix();
      spT2.setMatrixAt(pSp, dummy.matrix);

      dummy.position.set(spot.pos.x, spot.pos.y + 10.9 * sc, spot.pos.z);
      dummy.rotation.y = rotY + 1.6;
      dummy.updateMatrix();
      spT3.setMatrixAt(pSp, dummy.matrix);

      color.setHSL(0.28 + (rand() - 0.5) * 0.06, 0.36 + rand() * 0.15, 0.25 + rand() * 0.14);
      spT1.setColorAt(pSp, color);
      spT2.setColorAt(pSp, color.clone().offsetHSL(0.01, 0, 0.03));
      spT3.setColorAt(pSp, color.clone().offsetHSL(0.015, 0, 0.05));
      pSp++;
    }
    spTrunks.count = spT1.count = spT2.count = spT3.count = pSp;

    // Place Broadleaf Forest Oaks
    let pOak = 0;
    for (let i = 0; i < oakCount * 2 && pOak < oakCount; i++) {
      const spot = sampleGroundedSpot(23, 96);
      if (!spot) continue;
      const sc = 0.82 + rand() * 0.85;
      const rotY = rand() * Math.PI * 2;
      dummy.position.set(spot.pos.x, spot.pos.y + 2.5 * sc, spot.pos.z);
      dummy.rotation.set((rand() - 0.5) * 0.09, rotY, (rand() - 0.5) * 0.09);
      dummy.scale.set(sc, sc, sc);
      dummy.updateMatrix();
      oakTrunks.setMatrixAt(pOak, dummy.matrix);

      dummy.position.set(spot.pos.x + (rand() - 0.5) * 1.1, spot.pos.y + 6.4 * sc, spot.pos.z + (rand() - 0.5) * 1.1);
      dummy.scale.set(sc * 1.15, sc * 0.92, sc * 1.05);
      dummy.updateMatrix();
      oakCrownsA.setMatrixAt(pOak, dummy.matrix);

      dummy.position.set(spot.pos.x + (rand() - 0.5) * 2.2, spot.pos.y + 5.7 * sc, spot.pos.z + (rand() - 0.5) * 2.2);
      dummy.scale.set(sc * 0.82, sc * 0.78, sc * 0.85);
      dummy.updateMatrix();
      oakCrownsB.setMatrixAt(pOak, dummy.matrix);

      // Rich variation: emerald greens + occasional warm autumn gold/amber accents!
      const isWarm = rand() > 0.78;
      color.setHSL(
        isWarm ? 0.1 + rand() * 0.04 : 0.25 + (rand() - 0.5) * 0.07,
        isWarm ? 0.52 : 0.38,
        0.3 + rand() * 0.14,
      );
      oakCrownsA.setColorAt(pOak, color);
      oakCrownsB.setColorAt(pOak, color.clone().offsetHSL(0, 0, -0.04));
      pOak++;
    }
    oakTrunks.count = oakCrownsA.count = oakCrownsB.count = pOak;

    // Place Slender Cypresses
    let pCy = 0;
    for (let i = 0; i < cypressCount * 2 && pCy < cypressCount; i++) {
      const spot = sampleGroundedSpot(26, 112);
      if (!spot) continue;
      const sc = 0.8 + rand() * 0.85;
      dummy.position.set(spot.pos.x, spot.pos.y + 1.8 * sc, spot.pos.z);
      dummy.rotation.set(0, rand() * Math.PI * 2, 0);
      dummy.scale.set(sc, sc, sc);
      dummy.updateMatrix();
      cypTrunks.setMatrixAt(pCy, dummy.matrix);

      dummy.position.set(spot.pos.x, spot.pos.y + 6.4 * sc, spot.pos.z);
      dummy.scale.set(sc * 0.9, sc * 1.15, sc * 0.9);
      dummy.updateMatrix();
      cypCrowns.setMatrixAt(pCy, dummy.matrix);
      color.setHSL(0.3 + (rand() - 0.5) * 0.05, 0.34, 0.22 + rand() * 0.1);
      cypCrowns.setColorAt(pCy, color);
      pCy++;
    }
    cypTrunks.count = cypCrowns.count = pCy;

    // Place Shrubs & Bushes
    let pSh = 0;
    for (let i = 0; i < shrubCount * 2 && pSh < shrubCount; i++) {
      const spot = sampleGroundedSpot(17, 56);
      if (!spot) continue;
      const sc = 0.6 + rand() * 1.1;
      dummy.position.set(spot.pos.x, spot.pos.y + 0.45 * sc, spot.pos.z);
      dummy.rotation.set(rand() * 0.3, rand() * Math.PI * 2, rand() * 0.3);
      dummy.scale.set(sc * 1.3, sc * 0.72, sc * 1.15);
      dummy.updateMatrix();
      shrubs.setMatrixAt(pSh, dummy.matrix);
      color.setHSL(0.24 + (rand() - 0.5) * 0.07, 0.38, 0.26 + rand() * 0.12);
      shrubs.setColorAt(pSh, color);
      pSh++;
    }
    shrubs.count = pSh;

    // Place Stratified Granite Boulders
    let pRk = 0;
    for (let i = 0; i < rockCount * 2 && pRk < rockCount; i++) {
      const spot = sampleGroundedSpot(18, 92);
      if (!spot) continue;
      const sc = 0.65 + rand() * 1.85;
      dummy.position.set(spot.pos.x, spot.pos.y + 0.35 * sc, spot.pos.z);
      dummy.rotation.set(rand() * 0.6, rand() * Math.PI * 2, rand() * 0.6);
      dummy.scale.set(sc * (0.9 + rand() * 0.6), sc * (0.55 + rand() * 0.4), sc);
      dummy.updateMatrix();
      rocks.setMatrixAt(pRk, dummy.matrix);
      pRk++;
    }
    rocks.count = pRk;

    // Place Grass Tufts & Wildflowers along embankment margins
    let pGr = 0;
    let pFl = 0;
    const maxFl = Math.floor(grassCount * 0.45);
    const flColors = [0xf4e06d, 0xf8fafc, 0xf59e0b, 0x93c5fd];
    for (let i = 0; i < grassCount * 2 && pGr < grassCount; i++) {
      const spot = sampleGroundedSpot(15.5, 34);
      if (!spot) continue;
      const sc = 0.6 + rand() * 0.9;
      dummy.position.set(spot.pos.x, spot.pos.y + 0.45 * sc, spot.pos.z);
      dummy.rotation.set(0, rand() * Math.PI * 2, (rand() - 0.5) * 0.2);
      dummy.scale.set(sc * 1.4, sc, sc * 1.4);
      dummy.updateMatrix();
      grasses.setMatrixAt(pGr, dummy.matrix);
      pGr++;

      if (pFl < maxFl && rand() > 0.55) {
        dummy.position.set(spot.pos.x + (rand() - 0.5) * 1.4, spot.pos.y + 0.72, spot.pos.z + (rand() - 0.5) * 1.4);
        dummy.scale.setScalar(0.75 + rand() * 0.65);
        dummy.updateMatrix();
        flowers.setMatrixAt(pFl, dummy.matrix);
        color.setHex(flColors[Math.floor(rand() * flColors.length)]);
        flowers.setColorAt(pFl, color);
        pFl++;
      }
    }
    grasses.count = pGr;
    flowers.count = pFl;

    const allInstanced = [
      spTrunks,
      spT1,
      spT2,
      spT3,
      oakTrunks,
      oakCrownsA,
      oakCrownsB,
      cypTrunks,
      cypCrowns,
      shrubs,
      rocks,
      grasses,
      flowers,
    ];
    allInstanced.forEach((m) => {
      m.instanceMatrix.needsUpdate = true;
      if (m.instanceColor) m.instanceColor.needsUpdate = true;
      this.group.add(m);
    });

    // Subtle lightweight wind sway on foliage layers
    this.swayMeshes.push(spT2, spT3, oakCrownsA, oakCrownsB, cypCrowns);
  }

  public update(dt: number, windIntensity = 1.0): void {
    this.windTime += dt * (1.2 + windIntensity * 0.8);
    const sway = Math.sin(this.windTime) * 0.012 * windIntensity;
    for (let i = 0; i < this.swayMeshes.length; i++) {
      this.swayMeshes[i].position.x = sway * (i % 2 === 0 ? 1 : -0.75);
    }
  }
}
