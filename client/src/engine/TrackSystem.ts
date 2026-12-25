import * as THREE from 'three';
import {
  MOUNTAIN_EXPRESS_OBSTACLES,
  MOUNTAIN_EXPRESS_ZONES,
  TRACK_CONFIG,
  getLaneOffsetX,
} from '../shared/constants';
import type { MinimapPoint, TrackObstacle, ZoneType } from '../shared/types';
import { getZoneAtDistance } from './Physics';
import type { TextureBundle } from './ProceduralTextures';

export interface TrackSample {
  distance: number;
  position: THREE.Vector3;
  tangent: THREE.Vector3;
  right: THREE.Vector3;
  up: THREE.Vector3;
  grade: number;
  curvature: number;
  zone: ZoneType;
}

const WORLD_UP = new THREE.Vector3(0, 1, 0);

/** Analytic sweeping alpine corridor centerline (matches Physics grade curve). */
export function computeTrackCenterline(s: number, out = new THREE.Vector3()): THREE.Vector3 {
  const x = Math.sin(s * 0.0019) * 115 + Math.sin(s * 0.0041 + 0.7) * 42;
  const y = Math.sin(s * 0.0022) * 14 + Math.sin(s * 0.0051 + 1.1) * 5.2;
  const z = -s;
  return out.set(x, y, z);
}

export class TrackSystem {
  public readonly group = new THREE.Group();
  public readonly minimapPoints: MinimapPoint[] = [];
  public readonly startSignalLights: THREE.Mesh[] = [];
  public readonly hazardBeacons: THREE.Mesh[] = [];
  public readonly length = TRACK_CONFIG.length;
  private readonly samples: TrackSample[] = [];
  private readonly sampleStep = 4; // meters between LUT entries
  private readonly totalLengthWithRunoff = TRACK_CONFIG.length + 280;
  private readonly runoffStart = -140;

  constructor(textures: TextureBundle) {
    this.buildSamples();
    this.buildMinimapPoints();
    this.buildBallastBed(textures);
    this.buildRailsAndSleepers(textures);
    this.buildCatenaryAndWires();
    this.buildTunnels(textures);
    this.buildBridges(textures);
    this.buildObstacles(textures, MOUNTAIN_EXPRESS_OBSTACLES);
    this.buildStartAndFinishGantries(textures);
  }

  private buildSamples(): void {
    const eps = 1.0;
    const pPrev = new THREE.Vector3();
    const pCurr = new THREE.Vector3();
    const pNext = new THREE.Vector3();
    const pNext2 = new THREE.Vector3();

    for (let s = this.runoffStart; s <= this.totalLengthWithRunoff; s += this.sampleStep) {
      computeTrackCenterline(s - eps, pPrev);
      computeTrackCenterline(s, pCurr);
      computeTrackCenterline(s + eps, pNext);
      computeTrackCenterline(s + eps * 2, pNext2);

      const tangent = new THREE.Vector3().subVectors(pNext, pPrev).normalize();
      const t2 = new THREE.Vector3().subVectors(pNext2, pCurr).normalize();
      const right = new THREE.Vector3().crossVectors(tangent, WORLD_UP).normalize();
      const up = new THREE.Vector3().crossVectors(right, tangent).normalize();
      const curvature = tangent.distanceTo(t2) * (right.dot(t2) > 0 ? 1 : -1);
      const grade = (pNext.y - pPrev.y) / (2 * eps);

      this.samples.push({
        distance: s,
        position: pCurr.clone(),
        tangent,
        right,
        up,
        grade,
        curvature,
        zone: getZoneAtDistance(s),
      });
    }
  }

  private buildMinimapPoints(): void {
    for (let s = 0; s <= this.length; s += 80) {
      const p = computeTrackCenterline(s);
      this.minimapPoints.push({ x: p.x, z: p.z });
    }
  }

  public sampleTrack(s: number, outPos?: THREE.Vector3, outTangent?: THREE.Vector3, outRight?: THREE.Vector3, outUp?: THREE.Vector3): TrackSample {
    const clamped = Math.max(this.runoffStart, Math.min(this.totalLengthWithRunoff, s));
    const idxF = (clamped - this.runoffStart) / this.sampleStep;
    const i0 = Math.floor(idxF);
    const i1 = Math.min(this.samples.length - 1, i0 + 1);
    const t = idxF - i0;

    const a = this.samples[i0];
    const b = this.samples[i1];

    const position = (outPos ?? new THREE.Vector3()).lerpVectors(a.position, b.position, t);
    const tangent = (outTangent ?? new THREE.Vector3()).lerpVectors(a.tangent, b.tangent, t).normalize();
    const right = (outRight ?? new THREE.Vector3()).lerpVectors(a.right, b.right, t).normalize();
    const up = (outUp ?? new THREE.Vector3()).lerpVectors(a.up, b.up, t).normalize();

    return {
      distance: clamped,
      position,
      tangent,
      right,
      up,
      grade: a.grade + (b.grade - a.grade) * t,
      curvature: a.curvature + (b.curvature - a.curvature) * t,
      zone: a.zone,
    };
  }

  public getLaneWorldPoint(s: number, lanePosition: number, heightOffset = 0, out = new THREE.Vector3()): THREE.Vector3 {
    const sample = this.sampleTrack(s);
    const lat = getLaneOffsetX(lanePosition);
    return out
      .copy(sample.position)
      .addScaledVector(sample.right, lat)
      .addScaledVector(sample.up, heightOffset);
  }

  public getOrientationMatrix(sample: TrackSample, roll = 0): THREE.Matrix4 {
    const forward = sample.tangent.clone();
    const right = sample.right.clone();
    const up = sample.up.clone();
    if (Math.abs(roll) > 0.0001) {
      const q = new THREE.Quaternion().setFromAxisAngle(forward, roll);
      right.applyQuaternion(q);
      up.applyQuaternion(q);
    }
    const m = new THREE.Matrix4();
    // Three.js Object3D front convention: align -Z with forward or +Z?
    // Our trains are built pointing toward -Z so basis is (right, up, -forward).
    m.makeBasis(right, up, forward.clone().negate());
    return m;
  }

  private buildRibbonGeometry(
    halfTopWidth: number,
    halfBottomWidth: number,
    topY: number,
    bottomY: number,
    sStart: number,
    sEnd: number,
    step: number,
    uScale = 1,
    vScale = 0.08,
    lateralOffset = 0,
  ): THREE.BufferGeometry {
    const positions: number[] = [];
    const uvs: number[] = [];
    const indices: number[] = [];

    // 4-point trapezoidal cross section per slice: bottom-left, top-left, top-right, bottom-right
    let rows = 0;
    const p = new THREE.Vector3();
    for (let s = sStart; s <= sEnd; s += step) {
      const smp = this.sampleTrack(s);
      const pts: Array<[number, number, number]> = [
        [lateralOffset - halfBottomWidth, bottomY, 0],
        [lateralOffset - halfTopWidth, topY, 0.2],
        [lateralOffset + halfTopWidth, topY, 0.8],
        [lateralOffset + halfBottomWidth, bottomY, 1.0],
      ];
      for (const [lx, ly, u] of pts) {
        p.copy(smp.position).addScaledVector(smp.right, lx).addScaledVector(smp.up, ly);
        positions.push(p.x, p.y, p.z);
        uvs.push(u * uScale, (s - sStart) * vScale);
      }
      rows++;
    }

    for (let r = 0; r < rows - 1; r++) {
      const base = r * 4;
      const next = (r + 1) * 4;
      // 3 visible faces: left slope, top deck, right slope
      for (let f = 0; f < 3; f++) {
        const a = base + f;
        const b = base + f + 1;
        const c = next + f;
        const d = next + f + 1;
        indices.push(a, b, d);
        indices.push(a, d, c);
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    return geo;
  }

  private buildBallastBed(textures: TextureBundle): void {
    const halfSpan = (TRACK_CONFIG.laneCount * TRACK_CONFIG.laneSpacing) / 2;
    const geo = this.buildRibbonGeometry(
      halfSpan + 1.8,
      halfSpan + 5.2,
      -0.02,
      -2.2,
      this.runoffStart,
      this.totalLengthWithRunoff,
      8,
      1,
      0.015,
    );
    const mat = new THREE.MeshStandardMaterial({
      map: textures.ballastMap,
      bumpMap: textures.ballastBump,
      bumpScale: 0.14,
      roughness: 0.94,
      metalness: 0.04,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.receiveShadow = true;
    this.group.add(mesh);

    // Subtle crisp gravel edge curbs for high-speed lane framing
    const curbMat = new THREE.MeshStandardMaterial({
      map: textures.concreteMap,
      color: 0xbabcb8,
      roughness: 0.85,
      metalness: 0.05,
    });
    for (const side of [-1, 1]) {
      const curbGeo = this.buildRibbonGeometry(
        0.38,
        0.48,
        0.24,
        -0.3,
        this.runoffStart,
        this.totalLengthWithRunoff,
        12,
        0.25,
        0.04,
        side * (halfSpan + 1.35),
      );
      const curb = new THREE.Mesh(curbGeo, curbMat);
      curb.receiveShadow = true;
      this.group.add(curb);
    }
  }

  private buildRailsAndSleepers(textures: TextureBundle): void {
    const railMat = new THREE.MeshStandardMaterial({
      color: 0xc2cbd4,
      metalness: 0.88,
      roughness: 0.24,
    });

    const halfGauge = TRACK_CONFIG.railGauge / 2;
    for (let lane = 0; lane < TRACK_CONFIG.laneCount; lane++) {
      const laneX = getLaneOffsetX(lane);
      for (const side of [-1, 1]) {
        const geo = this.buildRibbonGeometry(
          0.065,
          0.095,
          TRACK_CONFIG.railHeight,
          0.0,
          this.runoffStart,
          this.totalLengthWithRunoff,
          8,
          1,
          0.1,
          laneX + side * halfGauge,
        );
        const rail = new THREE.Mesh(geo, railMat);
        rail.castShadow = false;
        rail.receiveShadow = true;
        this.group.add(rail);
      }
    }

    // Instanced railway sleepers (ties) for all 4 tracks
    const sleeperStep = 3.2;
    const sliceCount = Math.floor((this.totalLengthWithRunoff - this.runoffStart) / sleeperStep);
    const totalSleepers = sliceCount * TRACK_CONFIG.laneCount;
    const sleeperGeo = new THREE.BoxGeometry(2.75, 0.14, 0.28);
    const sleeperMat = new THREE.MeshStandardMaterial({
      map: textures.sleeperMap,
      roughness: 0.9,
      metalness: 0.05,
    });
    const instanced = new THREE.InstancedMesh(sleeperGeo, sleeperMat, totalSleepers);
    instanced.receiveShadow = true;

    const dummy = new THREE.Object3D();
    let idx = 0;
    for (let s = this.runoffStart; s < this.totalLengthWithRunoff && idx < totalSleepers; s += sleeperStep) {
      const smp = this.sampleTrack(s);
      const orient = this.getOrientationMatrix(smp);
      for (let lane = 0; lane < TRACK_CONFIG.laneCount; lane++) {
        if (idx >= totalSleepers) break;
        const laneX = getLaneOffsetX(lane);
        dummy.position
          .copy(smp.position)
          .addScaledVector(smp.right, laneX)
          .addScaledVector(smp.up, 0.045);
        dummy.quaternion.setFromRotationMatrix(orient);
        dummy.updateMatrix();
        instanced.setMatrixAt(idx++, dummy.matrix);
      }
    }
    instanced.count = idx;
    instanced.instanceMatrix.needsUpdate = true;
    this.group.add(instanced);

    // Subtle track centerline ballast glow strips to aid high-speed spatial reading
    const markerGeo = new THREE.PlaneGeometry(0.18, 2.0);
    markerGeo.rotateX(-Math.PI / 2);
    const markerMat = new THREE.MeshBasicMaterial({
      color: 0xd9e1e8,
      transparent: true,
      opacity: 0.2,
      depthWrite: false,
    });
    const dashStep = 28;
    const dashCount = Math.floor(this.length / dashStep) * (TRACK_CONFIG.laneCount - 1);
    const dashes = new THREE.InstancedMesh(markerGeo, markerMat, dashCount);
    let dIdx = 0;
    for (let s = 20; s < this.length && dIdx < dashCount; s += dashStep) {
      const smp = this.sampleTrack(s);
      const orient = this.getOrientationMatrix(smp);
      for (let sep = 0; sep < TRACK_CONFIG.laneCount - 1; sep++) {
        const lx = getLaneOffsetX(sep + 0.5);
        dummy.position
          .copy(smp.position)
          .addScaledVector(smp.right, lx)
          .addScaledVector(smp.up, 0.04);
        dummy.quaternion.setFromRotationMatrix(orient);
        dummy.updateMatrix();
        dashes.setMatrixAt(dIdx++, dummy.matrix);
      }
    }
    dashes.count = dIdx;
    dashes.instanceMatrix.needsUpdate = true;
    this.group.add(dashes);
  }

  private buildCatenaryAndWires(): void {
    const halfSpan = (TRACK_CONFIG.laneCount * TRACK_CONFIG.laneSpacing) / 2 + 1.5;
    const mastHeight = 7.4;
    const steelMat = new THREE.MeshStandardMaterial({
      color: 0x454f59,
      metalness: 0.72,
      roughness: 0.42,
    });

    const mastSpacing = 82;
    const positions: number[] = [];
    for (let s = 40; s < this.length; s += mastSpacing) {
      if (getZoneAtDistance(s) === 'tunnel') continue;
      positions.push(s);
    }

    // Two vertical pillars + one top beam per gantry using InstancedMesh
    const pillarGeo = new THREE.BoxGeometry(0.36, mastHeight, 0.36);
    const beamGeo = new THREE.BoxGeometry(halfSpan * 2 + 0.6, 0.32, 0.28);
    const pillars = new THREE.InstancedMesh(pillarGeo, steelMat, positions.length * 2);
    const beams = new THREE.InstancedMesh(beamGeo, steelMat, positions.length);

    const dummy = new THREE.Object3D();
    let pIdx = 0;
    let bIdx = 0;

    for (const s of positions) {
      const smp = this.sampleTrack(s);
      const orient = this.getOrientationMatrix(smp);
      for (const side of [-1, 1]) {
        dummy.position
          .copy(smp.position)
          .addScaledVector(smp.right, side * halfSpan)
          .addScaledVector(smp.up, mastHeight / 2 - 0.3);
        dummy.quaternion.setFromRotationMatrix(orient);
        dummy.updateMatrix();
        pillars.setMatrixAt(pIdx++, dummy.matrix);
      }
      dummy.position.copy(smp.position).addScaledVector(smp.up, mastHeight - 0.5);
      dummy.quaternion.setFromRotationMatrix(orient);
      dummy.updateMatrix();
      beams.setMatrixAt(bIdx++, dummy.matrix);
    }
    pillars.instanceMatrix.needsUpdate = true;
    beams.instanceMatrix.needsUpdate = true;
    pillars.castShadow = true;
    this.group.add(pillars, beams);

    // Overhead power contact wire per lane
    const wireMat = new THREE.LineBasicMaterial({
      color: 0x222830,
      transparent: true,
      opacity: 0.72,
    });
    for (let lane = 0; lane < TRACK_CONFIG.laneCount; lane++) {
      const lx = getLaneOffsetX(lane);
      const wirePts: THREE.Vector3[] = [];
      for (let s = 0; s <= this.length; s += 20) {
        const smp = this.sampleTrack(s);
        wirePts.push(
          smp.position.clone().addScaledVector(smp.right, lx).addScaledVector(smp.up, 6.2),
        );
      }
      const lineGeo = new THREE.BufferGeometry().setFromPoints(wirePts);
      this.group.add(new THREE.Line(lineGeo, wireMat));
    }
  }

  private buildTunnels(textures: TextureBundle): void {
    const halfSpan = (TRACK_CONFIG.laneCount * TRACK_CONFIG.laneSpacing) / 2 + 2.2;
    const archHeight = 9.2;
    const archMat = new THREE.MeshStandardMaterial({
      map: textures.concreteMap,
      color: 0x5d6266,
      roughness: 0.9,
      metalness: 0.08,
      side: THREE.DoubleSide,
    });
    const portalMat = new THREE.MeshStandardMaterial({
      map: textures.concreteMap,
      color: 0x868a88,
      roughness: 0.85,
      metalness: 0.05,
    });
    const lightMat = new THREE.MeshBasicMaterial({ color: 0xffd185 });
    const lightGeo = new THREE.BoxGeometry(0.45, 0.22, 3.2);

    for (const zone of MOUNTAIN_EXPRESS_ZONES) {
      if (zone.type !== 'tunnel') continue;
      // Smooth cylindrical arch tube along tunnel spline
      const arcSegs = 12;
      const positions: number[] = [];
      const uvs: number[] = [];
      const indices: number[] = [];
      const step = 10;
      let rows = 0;

      for (let s = zone.start; s <= zone.end; s += step) {
        const smp = this.sampleTrack(s);
        for (let a = 0; a <= arcSegs; a++) {
          const theta = (a / arcSegs) * Math.PI;
          const lx = Math.cos(theta) * halfSpan;
          const ly = Math.sin(theta) * archHeight - 0.5;
          const p = smp.position
            .clone()
            .addScaledVector(smp.right, lx)
            .addScaledVector(smp.up, ly);
          positions.push(p.x, p.y, p.z);
          uvs.push(a / arcSegs, (s - zone.start) * 0.04);
        }
        rows++;
      }

      const rowStride = arcSegs + 1;
      for (let r = 0; r < rows - 1; r++) {
        for (let a = 0; a < arcSegs; a++) {
          const i0 = r * rowStride + a;
          const i1 = i0 + 1;
          const i2 = (r + 1) * rowStride + a;
          const i3 = i2 + 1;
          indices.push(i0, i2, i1);
          indices.push(i1, i2, i3);
        }
      }

      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
      geo.setIndex(indices);
      geo.computeVertexNormals();
      const tunnelShell = new THREE.Mesh(geo, archMat);
      this.group.add(tunnelShell);

      // Rocky mountain mass hugging outside of tunnel so it feels bored through alpine rock
      const midS = (zone.start + zone.end) / 2;
      const midSmp = this.sampleTrack(midS);
      const hillMat = new THREE.MeshStandardMaterial({
        map: textures.alpineGroundMap,
        color: 0x5c635f,
        roughness: 0.96,
      });
      const hillLength = (zone.end - zone.start) * 0.85;
      const moundGeo = new THREE.DodecahedronGeometry(halfSpan * 2.1, 1);
      moundGeo.scale(1.8, 0.85, hillLength / (halfSpan * 4.2));
      const mound = new THREE.Mesh(moundGeo, hillMat);
      mound.position.copy(midSmp.position).addScaledVector(midSmp.up, archHeight + 6);
      mound.quaternion.setFromRotationMatrix(this.getOrientationMatrix(midSmp));
      this.group.add(mound);

      // Heavy concrete tunnel portals at entry & exit
      for (const endS of [zone.start, zone.end]) {
        const smp = this.sampleTrack(endS);
        const portal = new THREE.Group();
        portal.position.copy(smp.position);
        portal.quaternion.setFromRotationMatrix(this.getOrientationMatrix(smp));

        const topBar = new THREE.Mesh(new THREE.BoxGeometry(halfSpan * 2.4, 3.8, 3.2), portalMat);
        topBar.position.set(0, archHeight + 0.5, 0);
        topBar.castShadow = true;
        portal.add(topBar);

        for (const side of [-1, 1]) {
          const wing = new THREE.Mesh(new THREE.BoxGeometry(4.2, archHeight + 2.5, 3.6), portalMat);
          wing.position.set(side * (halfSpan + 1.4), archHeight * 0.5, 0);
          wing.castShadow = true;
          portal.add(wing);
        }

        // Amber tunnel safety beacon strip on portal brow
        const browLight = new THREE.Mesh(
          new THREE.BoxGeometry(halfSpan * 1.6, 0.25, 0.25),
          new THREE.MeshBasicMaterial({ color: 0xf4a22c }),
        );
        browLight.position.set(0, archHeight - 1.15, endS === zone.start ? 1.62 : -1.62);
        portal.add(browLight);

        this.group.add(portal);
      }

      // Warm ceiling strips inside the tunnel for dramatic speed sense
      for (let s = zone.start + 16; s < zone.end - 12; s += 26) {
        const smp = this.sampleTrack(s);
        const orient = this.getOrientationMatrix(smp);
        for (const side of [-0.45, 0.45]) {
          const fixture = new THREE.Mesh(lightGeo, lightMat);
          fixture.position
            .copy(smp.position)
            .addScaledVector(smp.right, side * halfSpan)
            .addScaledVector(smp.up, archHeight * 0.85);
          fixture.quaternion.setFromRotationMatrix(orient);
          this.group.add(fixture);
        }
      }
    }
  }

  private buildBridges(textures: TextureBundle): void {
    const halfSpan = (TRACK_CONFIG.laneCount * TRACK_CONFIG.laneSpacing) / 2 + 2.0;
    const concreteMat = new THREE.MeshStandardMaterial({
      map: textures.concreteMap,
      color: 0x9aa0a2,
      roughness: 0.86,
      metalness: 0.08,
    });
    const trussMat = new THREE.MeshStandardMaterial({
      color: 0x35434f,
      metalness: 0.78,
      roughness: 0.38,
    });
    const riverMat = new THREE.MeshStandardMaterial({
      color: 0x266583,
      roughness: 0.16,
      metalness: 0.65,
      transparent: true,
      opacity: 0.88,
    });

    for (const zone of MOUNTAIN_EXPRESS_ZONES) {
      if (zone.type !== 'bridge') continue;

      // Side concrete parapets & dark steel bridge deck under viaduct
      for (const side of [-1, 1]) {
        const railGeo = this.buildRibbonGeometry(
          0.42,
          0.52,
          1.4,
          -1.6,
          zone.start,
          zone.end,
          10,
          0.4,
          0.03,
          side * (halfSpan - 0.1),
        );
        const parapet = new THREE.Mesh(railGeo, concreteMat);
        parapet.castShadow = true;
        parapet.receiveShadow = true;
        this.group.add(parapet);

        // Elevated steel truss top chord for dramatic bridge silhouette
        const topRailGeo = this.buildRibbonGeometry(
          0.22,
          0.22,
          6.8,
          6.35,
          zone.start,
          zone.end,
          10,
          0.4,
          0.03,
          side * (halfSpan + 0.05),
        );
        const topChord = new THREE.Mesh(topRailGeo, trussMat);
        this.group.add(topChord);
      }

      // Tall concrete viaduct piers + vertical truss struts
      for (let s = zone.start + 12; s <= zone.end - 12; s += 28) {
        const smp = this.sampleTrack(s);
        const orient = this.getOrientationMatrix(smp);

        const pierGroup = new THREE.Group();
        pierGroup.position.copy(smp.position);
        pierGroup.quaternion.setFromRotationMatrix(orient);

        const pierCap = new THREE.Mesh(new THREE.BoxGeometry(halfSpan * 2 + 1.2, 2.2, 3.4), concreteMat);
        pierCap.position.set(0, -2.5, 0);
        pierGroup.add(pierCap);

        const pier = new THREE.Mesh(new THREE.BoxGeometry(halfSpan * 1.4, 34, 2.8), concreteMat);
        pier.position.set(0, -19.5, 0);
        pier.castShadow = true;
        pierGroup.add(pier);

        // Steel vertical truss posts along sides
        for (const side of [-1, 1]) {
          const post = new THREE.Mesh(new THREE.BoxGeometry(0.32, 6.2, 0.32), trussMat);
          post.position.set(side * (halfSpan + 0.05), 3.6, 0);
          post.castShadow = true;
          pierGroup.add(post);
        }

        this.group.add(pierGroup);
      }

      // Alpine gorge river plane beneath the viaduct
      const midSmp = this.sampleTrack((zone.start + zone.end) / 2);
      const riverGeo = new THREE.PlaneGeometry(340, (zone.end - zone.start) * 0.95);
      riverGeo.rotateX(-Math.PI / 2);
      const river = new THREE.Mesh(riverGeo, riverMat);
      river.position.set(midSmp.position.x, midSmp.position.y - 26, midSmp.position.z);
      river.rotation.y = Math.atan2(midSmp.right.z, midSmp.right.x) + Math.PI / 2;
      this.group.add(river);
    }
  }

  private buildObstacles(textures: TextureBundle, obstacles: TrackObstacle[]): void {
    const stripeMat = new THREE.MeshStandardMaterial({
      map: textures.hazardStripeMap,
      roughness: 0.72,
      metalness: 0.12,
      transparent: true,
      opacity: 0.94,
    });
    const pylonMat = new THREE.MeshStandardMaterial({
      color: 0xe6911e,
      roughness: 0.45,
      metalness: 0.2,
    });
    const beaconGeo = new THREE.SphereGeometry(0.32, 10, 10);

    for (const obs of obstacles) {
      const lx = getLaneOffsetX(obs.lane);
      const isMaint = obs.type === 'maintenance';
      const beaconColor = isMaint ? 0xff7a18 : 0xf4c430;
      const beaconMat = new THREE.MeshBasicMaterial({ color: beaconColor });

      // Hazard deck strip lying inside the affected lane
      const ribbon = this.buildRibbonGeometry(
        1.55,
        1.65,
        0.13,
        0.03,
        obs.distance,
        obs.distance + obs.length,
        10,
        1,
        0.06,
        lx,
      );
      const strip = new THREE.Mesh(ribbon, stripeMat);
      this.group.add(strip);

      // Entry warning barrier pylons on outer shoulders of the lane
      const entrySmp = this.sampleTrack(obs.distance);
      const entryOrient = this.getOrientationMatrix(entrySmp);
      const gate = new THREE.Group();
      gate.position.copy(entrySmp.position).addScaledVector(entrySmp.right, lx);
      gate.quaternion.setFromRotationMatrix(entryOrient);

      for (const side of [-1, 1]) {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.24, 3.2, 0.24), pylonMat);
        post.position.set(side * 1.9, 1.6, 0);
        gate.add(post);

        const beacon = new THREE.Mesh(beaconGeo, beaconMat);
        beacon.position.set(side * 1.9, 3.35, 0);
        gate.add(beacon);
        this.hazardBeacons.push(beacon);
      }

      // Thin overhead caution stripe bar (high enough for train to pass beneath if player hits it)
      const bar = new THREE.Mesh(new THREE.BoxGeometry(4.1, 0.36, 0.18), stripeMat);
      bar.position.set(0, 5.15, 0);
      gate.add(bar);

      this.group.add(gate);
    }
  }

  private buildStartAndFinishGantries(textures: TextureBundle): void {
    const halfSpan = (TRACK_CONFIG.laneCount * TRACK_CONFIG.laneSpacing) / 2 + 2.4;
    const frameMat = new THREE.MeshStandardMaterial({
      color: 0x222933,
      metalness: 0.72,
      roughness: 0.34,
    });

    // START GANTRY with live 3-light signal array
    const startSmp = this.sampleTrack(0);
    const startGroup = new THREE.Group();
    startGroup.position.copy(startSmp.position);
    startGroup.quaternion.setFromRotationMatrix(this.getOrientationMatrix(startSmp));

    for (const side of [-1, 1]) {
      const col = new THREE.Mesh(new THREE.BoxGeometry(0.95, 10.5, 0.95), frameMat);
      col.position.set(side * halfSpan, 5.0, 0);
      col.castShadow = true;
      startGroup.add(col);
    }
    const header = new THREE.Mesh(new THREE.BoxGeometry(halfSpan * 2 + 1.4, 1.9, 1.2), frameMat);
    header.position.set(0, 9.6, 0);
    header.castShadow = true;
    startGroup.add(header);

    // 3 countdown lights facing the drivers (+Z side in local orientation)
    const lampGeo = new THREE.SphereGeometry(0.45, 14, 14);
    for (let i = -1; i <= 1; i++) {
      const lampMat = new THREE.MeshBasicMaterial({ color: 0x451212 });
      const lamp = new THREE.Mesh(lampGeo, lampMat);
      lamp.position.set(i * 2.2, 9.6, 0.68);
      startGroup.add(lamp);
      this.startSignalLights.push(lamp);
    }

    // White painted start line across all tracks
    const lineMat = new THREE.MeshBasicMaterial({ color: 0xf1f5f9 });
    const startLine = new THREE.Mesh(new THREE.BoxGeometry(halfSpan * 1.9, 0.08, 0.9), lineMat);
    startLine.position.set(0, 0.05, 0);
    startGroup.add(startLine);

    this.group.add(startGroup);

    // FINISH CHECKERED ARCH
    const finSmp = this.sampleTrack(this.length);
    const finGroup = new THREE.Group();
    finGroup.position.copy(finSmp.position);
    finGroup.quaternion.setFromRotationMatrix(this.getOrientationMatrix(finSmp));

    for (const side of [-1, 1]) {
      const col = new THREE.Mesh(new THREE.BoxGeometry(1.1, 12.2, 1.1), frameMat);
      col.position.set(side * halfSpan, 6.0, 0);
      col.castShadow = true;
      finGroup.add(col);
    }
    const bannerMat = new THREE.MeshStandardMaterial({
      map: textures.checkerMap,
      roughness: 0.45,
      metalness: 0.12,
    });
    const banner = new THREE.Mesh(new THREE.BoxGeometry(halfSpan * 2 + 1.6, 2.8, 0.9), bannerMat);
    banner.position.set(0, 10.6, 0);
    banner.castShadow = true;
    finGroup.add(banner);

    const glowStrip = new THREE.Mesh(
      new THREE.BoxGeometry(halfSpan * 2 + 1.0, 0.28, 0.96),
      new THREE.MeshBasicMaterial({ color: 0xf4a22c }),
    );
    glowStrip.position.set(0, 9.1, 0);
    finGroup.add(glowStrip);

    const finLine = new THREE.Mesh(
      new THREE.BoxGeometry(halfSpan * 1.9, 0.09, 2.2),
      new THREE.MeshBasicMaterial({ map: textures.checkerMap }),
    );
    finLine.position.set(0, 0.06, 0);
    finGroup.add(finLine);

    this.group.add(finGroup);
  }
}
