import * as THREE from 'three';
import {
  MOUNTAIN_EXPRESS_OBSTACLES,
  MOUNTAIN_EXPRESS_ZONES,
  TRACK_CONFIG,
  getLaneOffsetX,
} from '../shared/constants';
import type {
  JunctionState,
  MinimapPoint,
  RoadCrossingState,
  SignalAspect,
  SignalState,
  TrackObstacle,
  ZoneType,
} from '../shared/types';
import {
  JUNCTION_DEFS,
  ROAD_CROSSING_DEFS,
  SIGNAL_BLOCKS,
  STATION_DEFS,
  TRACK_SEGMENTS,
  getActiveLanesAt,
  getStationAt,
} from './RailNetwork';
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

interface SignalMeshRef {
  blockId: string;
  red: THREE.MeshBasicMaterial;
  yellowTop: THREE.MeshBasicMaterial;
  yellowBot: THREE.MeshBasicMaterial;
  green: THREE.MeshBasicMaterial;
}

interface JunctionMeshRef {
  id: string;
  bladePivot: THREE.Group;
  indicatorLeft: THREE.MeshBasicMaterial;
  indicatorStraight: THREE.MeshBasicMaterial;
  indicatorRight: THREE.MeshBasicMaterial;
}

interface CrossingMeshRef {
  id: string;
  barrierLeft: THREE.Group;
  barrierRight: THREE.Group;
  lightLeft: THREE.MeshBasicMaterial;
  lightRight: THREE.MeshBasicMaterial;
}

const WORLD_UP = new THREE.Vector3(0, 1, 0);

/** Analytic sweeping alpine corridor centerline (shared by TrackSystem & Physics grade/curvature). */
export function computeTrackCenterline(s: number, out = new THREE.Vector3()): THREE.Vector3 {
  const x = Math.sin(s * 0.0017) * 125 + Math.sin(s * 0.0038 + 0.65) * 48;
  const y = Math.sin(s * 0.002) * 13.5 + Math.sin(s * 0.0046 + 1.0) * 4.8;
  const z = -s;
  return out.set(x, y, z);
}

export function getZoneTypeAt(s: number): ZoneType {
  for (const zone of MOUNTAIN_EXPRESS_ZONES) {
    if (s >= zone.start && s <= zone.end) return zone.type;
  }
  if (getStationAt(s)) return 'station';
  for (const c of ROAD_CROSSING_DEFS) {
    if (Math.abs(s - c.distance) < c.roadWidth * 0.9) return 'crossing';
  }
  return 'normal';
}

function easeInOutCubic(t: number): number {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

function makeCanvasLabelTexture(
  title: string,
  subtitle: string,
  bgColor: string,
  textColor: string,
  accentColor: string,
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = bgColor;
  ctx.fillRect(0, 0, 512, 128);
  ctx.fillStyle = accentColor;
  ctx.fillRect(0, 0, 512, 12);
  ctx.fillStyle = textColor;
  ctx.font = 'bold 48px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(title.toUpperCase(), 256, 72);
  ctx.font = '600 22px monospace';
  ctx.fillStyle = accentColor;
  ctx.fillText(subtitle, 256, 108);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export class TrackSystem {
  public readonly group = new THREE.Group();
  public readonly minimapPoints: MinimapPoint[] = [];
  public readonly startSignalLights: THREE.Mesh[] = [];
  public readonly hazardBeacons: THREE.Mesh[] = [];
  public readonly length = TRACK_CONFIG.length;

  private readonly samples: TrackSample[] = [];
  private readonly sampleStep = 4;
  private readonly totalLengthWithRunoff = TRACK_CONFIG.length + 280;
  private readonly runoffStart = -140;

  private readonly signalMeshes: SignalMeshRef[] = [];
  private readonly junctionMeshes: JunctionMeshRef[] = [];
  private readonly crossingMeshes: CrossingMeshRef[] = [];
  private railMaterials: THREE.MeshStandardMaterial[] = [];
  private ballastMaterial: THREE.MeshStandardMaterial | null = null;

  constructor(textures: TextureBundle) {
    this.buildSamples();
    this.buildMinimapPoints();
    this.buildDynamicBallastBed(textures);
    this.buildDynamicRailsAndSleepers(textures);
    this.buildJunctionTurnouts();
    this.buildCatenaryAndWires();
    this.buildBlockSignals();
    this.buildStations(textures);
    this.buildRoadCrossings(textures);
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
      const curvature = tangent.distanceTo(t2) * (right.dot(t2) > 0 ? 1 : -1) * 0.5;
      const grade = (pNext.y - pPrev.y) / (2 * eps);

      this.samples.push({
        distance: s,
        position: pCurr.clone(),
        tangent,
        right,
        up,
        grade,
        curvature,
        zone: getZoneTypeAt(s),
      });
    }
  }

  private buildMinimapPoints(): void {
    for (let s = 0; s <= this.length; s += 90) {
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
    m.makeBasis(right, up, forward.clone().negate());
    return m;
  }

  /** Computes smooth lateral bounds of the ballast bed at any distance s so it tapers naturally at junctions. */
  private getCorridorBounds(s: number): { minX: number; maxX: number } {
    const lanes = getActiveLanesAt(s);
    let minL = Math.min(...lanes);
    let maxL = Math.max(...lanes);

    for (const j of JUNCTION_DEFS) {
      if (s >= j.bladeStart - 20 && s <= j.switchEnd + 20) {
        const fromMin = Math.min(...j.fromLanes);
        const fromMax = Math.max(...j.fromLanes);
        const toMin = Math.min(...j.toLanes);
        const toMax = Math.max(...j.toLanes);
        const t = Math.max(0, Math.min(1, (s - j.bladeStart) / Math.max(1, j.switchEnd - j.bladeStart)));
        const e = easeInOutCubic(t);
        minL = fromMin + (toMin - fromMin) * e;
        maxL = fromMax + (toMax - fromMax) * e;
      }
    }

    return {
      minX: getLaneOffsetX(minL) - 2.6,
      maxX: getLaneOffsetX(maxL) + 2.6,
    };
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
      for (let f = 0; f < 3; f++) {
        const a = base + f;
        const b = base + f + 1;
        const c = next + f;
        const d = next + f + 1;
        // Outward/upward (+Y) CCW winding along -Z spline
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

  private buildCurveRailGeometry(
    sStart: number,
    sEnd: number,
    fromLane: number,
    toLane: number,
    railOffset: number,
    step = 4,
  ): THREE.BufferGeometry {
    const positions: number[] = [];
    const uvs: number[] = [];
    const indices: number[] = [];
    let rows = 0;
    const p = new THREE.Vector3();

    for (let s = sStart; s <= sEnd; s += step) {
      const t = Math.max(0, Math.min(1, (s - sStart) / Math.max(1, sEnd - sStart)));
      const lane = fromLane + (toLane - fromLane) * easeInOutCubic(t);
      const centerX = getLaneOffsetX(lane) + railOffset;
      const smp = this.sampleTrack(s);
      const pts: Array<[number, number, number]> = [
        [centerX - 0.09, 0.0, 0],
        [centerX - 0.065, TRACK_CONFIG.railHeight, 0.25],
        [centerX + 0.065, TRACK_CONFIG.railHeight, 0.75],
        [centerX + 0.09, 0.0, 1.0],
      ];
      for (const [lx, ly, u] of pts) {
        p.copy(smp.position).addScaledVector(smp.right, lx).addScaledVector(smp.up, ly);
        positions.push(p.x, p.y, p.z);
        uvs.push(u, t * 8);
      }
      rows++;
    }

    for (let r = 0; r < rows - 1; r++) {
      const base = r * 4;
      const next = (r + 1) * 4;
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

  private buildDynamicBallastBed(textures: TextureBundle): void {
    const positions: number[] = [];
    const uvs: number[] = [];
    const indices: number[] = [];
    let rows = 0;
    const p = new THREE.Vector3();
    const step = 8;

    for (let s = this.runoffStart; s <= this.totalLengthWithRunoff; s += step) {
      const smp = this.sampleTrack(s);
      const { minX, maxX } = this.getCorridorBounds(s);
      const pts: Array<[number, number, number]> = [
        [minX - 3.6, -2.2, 0],
        [minX, -0.02, 0.2],
        [maxX, -0.02, 0.8],
        [maxX + 3.6, -2.2, 1.0],
      ];
      for (const [lx, ly, u] of pts) {
        p.copy(smp.position).addScaledVector(smp.right, lx).addScaledVector(smp.up, ly);
        positions.push(p.x, p.y, p.z);
        uvs.push(u, (s - this.runoffStart) * 0.015);
      }
      rows++;
    }

    for (let r = 0; r < rows - 1; r++) {
      const base = r * 4;
      const next = (r + 1) * 4;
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

    const mat = new THREE.MeshStandardMaterial({
      map: textures.ballastMap,
      bumpMap: textures.ballastBump,
      bumpScale: 0.12,
      roughness: 0.94,
      metalness: 0.04,
    });
    this.ballastMaterial = mat;
    const mesh = new THREE.Mesh(geo, mat);
    mesh.receiveShadow = true;
    this.group.add(mesh);
  }

  private buildDynamicRailsAndSleepers(textures: TextureBundle): void {
    const railMat = new THREE.MeshStandardMaterial({
      color: 0xc2cbd4,
      metalness: 0.88,
      roughness: 0.24,
    });
    this.railMaterials.push(railMat);
    const halfGauge = TRACK_CONFIG.railGauge / 2;

    // Continuous rails strictly along active lanes of each segment
    for (const seg of TRACK_SEGMENTS) {
      for (const lane of seg.lanes) {
        const laneX = getLaneOffsetX(lane);
        for (const side of [-1, 1]) {
          const geo = this.buildRibbonGeometry(
            0.065,
            0.095,
            TRACK_CONFIG.railHeight,
            0.0,
            seg.start,
            seg.end,
            8,
            1,
            0.1,
            laneX + side * halfGauge,
          );
          const rail = new THREE.Mesh(geo, railMat);
          rail.receiveShadow = true;
          this.group.add(rail);
        }
      }
    }

    // Instanced sleepers strictly under active lanes
    const sleeperStep = 3.4;
    const sleeperPositions: Array<{ s: number; lane: number }> = [];
    for (const seg of TRACK_SEGMENTS) {
      for (let s = seg.start; s < seg.end; s += sleeperStep) {
        for (const lane of seg.lanes) {
          sleeperPositions.push({ s, lane });
        }
      }
    }

    const sleeperGeo = new THREE.BoxGeometry(2.75, 0.14, 0.28);
    const sleeperMat = new THREE.MeshStandardMaterial({
      map: textures.sleeperMap,
      roughness: 0.9,
      metalness: 0.05,
    });
    const instanced = new THREE.InstancedMesh(sleeperGeo, sleeperMat, sleeperPositions.length);
    instanced.receiveShadow = true;
    const dummy = new THREE.Object3D();

    sleeperPositions.forEach((sp, idx) => {
      const smp = this.sampleTrack(sp.s);
      const orient = this.getOrientationMatrix(smp);
      dummy.position
        .copy(smp.position)
        .addScaledVector(smp.right, getLaneOffsetX(sp.lane))
        .addScaledVector(smp.up, 0.045);
      dummy.quaternion.setFromRotationMatrix(orient);
      dummy.updateMatrix();
      instanced.setMatrixAt(idx, dummy.matrix);
    });
    instanced.instanceMatrix.needsUpdate = true;
    this.group.add(instanced);
  }

  /** Renders S-curve turnout rails, animated switch blades, and overhead route indicator boards at junctions. */
  private buildJunctionTurnouts(): void {
    const railMat = new THREE.MeshStandardMaterial({
      color: 0xcbd5df,
      metalness: 0.9,
      roughness: 0.22,
    });
    const bladeMat = new THREE.MeshStandardMaterial({
      color: 0xf4a22c,
      metalness: 0.72,
      roughness: 0.28,
    });
    const frameMat = new THREE.MeshStandardMaterial({
      color: 0x222933,
      metalness: 0.7,
      roughness: 0.35,
    });
    const halfGauge = TRACK_CONFIG.railGauge / 2;

    for (const j of JUNCTION_DEFS) {
      // Smooth S-curve turnout steel rails for every diverging/converging route where fromLane !== toLane
      for (const route of j.routes) {
        if (route.fromLane === route.toLane) continue;
        for (const side of [-1, 1]) {
          const geo = this.buildCurveRailGeometry(
            j.bladeStart,
            j.switchEnd,
            route.fromLane,
            route.toLane,
            side * halfGauge,
            4,
          );
          this.group.add(new THREE.Mesh(geo, railMat));
        }
      }

      // Animated physical switch blade pair & junction indicator gantry right at bladeStart
      const smp = this.sampleTrack(j.bladeStart);
      const jGroup = new THREE.Group();
      jGroup.position.copy(smp.position);
      jGroup.quaternion.setFromRotationMatrix(this.getOrientationMatrix(smp));

      // Animated pivoted orange-steel point blade sitting on lane 1.5 midpoint
      const bladePivot = new THREE.Group();
      bladePivot.position.set(0, 0.22, 0);
      const bladeMesh = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.16, 10.5), bladeMat);
      bladeMesh.position.set(0, 0, -5.2);
      bladePivot.add(bladeMesh);
      jGroup.add(bladePivot);

      // Overhead junction gantry showing Left / Straight / Right lit chevrons
      const span = Math.max(Math.abs(getLaneOffsetX(0)), Math.abs(getLaneOffsetX(3))) + 2.4;
      for (const side of [-1, 1]) {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.42, 7.6, 0.42), frameMat);
        post.position.set(side * span, 3.6, 0);
        jGroup.add(post);
      }
      const beam = new THREE.Mesh(new THREE.BoxGeometry(span * 2 + 0.6, 0.55, 0.42), frameMat);
      beam.position.set(0, 7.4, 0);
      jGroup.add(beam);

      const board = new THREE.Mesh(new THREE.BoxGeometry(5.6, 1.5, 0.35), frameMat);
      board.position.set(0, 7.4, 0.25);
      jGroup.add(board);

      const mkArrow = (xOff: number) => {
        const mat = new THREE.MeshBasicMaterial({ color: 0x38424d });
        const lamp = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.55, 0.14), mat);
        lamp.position.set(xOff, 7.4, 0.46);
        jGroup.add(lamp);
        return mat;
      };

      const indicatorLeft = mkArrow(-1.7);
      const indicatorStraight = mkArrow(0);
      const indicatorRight = mkArrow(1.7);

      this.group.add(jGroup);
      this.junctionMeshes.push({
        id: j.id,
        bladePivot,
        indicatorLeft,
        indicatorStraight,
        indicatorRight,
      });
    }
  }

  private buildCatenaryAndWires(): void {
    const steelMat = new THREE.MeshStandardMaterial({
      color: 0x454f59,
      metalness: 0.72,
      roughness: 0.42,
    });
    const mastHeight = 7.6;
    const positions: Array<{ s: number; minX: number; maxX: number }> = [];

    for (let s = 45; s < this.length; s += 88) {
      if (getZoneTypeAt(s) === 'tunnel' || getZoneTypeAt(s) === 'station') continue;
      const bounds = this.getCorridorBounds(s);
      positions.push({ s, minX: bounds.minX - 0.6, maxX: bounds.maxX + 0.6 });
    }

    const pillarGeo = new THREE.BoxGeometry(0.36, mastHeight, 0.36);
    const beamGeo = new THREE.BoxGeometry(1, 0.3, 0.28);
    const pillars = new THREE.InstancedMesh(pillarGeo, steelMat, positions.length * 2);
    const beams = new THREE.InstancedMesh(beamGeo, steelMat, positions.length);
    const dummy = new THREE.Object3D();

    positions.forEach((entry, i) => {
      const smp = this.sampleTrack(entry.s);
      const orient = this.getOrientationMatrix(smp);
      const midX = (entry.minX + entry.maxX) * 0.5;
      const span = entry.maxX - entry.minX;

      dummy.position.copy(smp.position).addScaledVector(smp.right, entry.minX).addScaledVector(smp.up, mastHeight / 2 - 0.3);
      dummy.quaternion.setFromRotationMatrix(orient);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      pillars.setMatrixAt(i * 2, dummy.matrix);

      dummy.position.copy(smp.position).addScaledVector(smp.right, entry.maxX).addScaledVector(smp.up, mastHeight / 2 - 0.3);
      dummy.updateMatrix();
      pillars.setMatrixAt(i * 2 + 1, dummy.matrix);

      dummy.position.copy(smp.position).addScaledVector(smp.right, midX).addScaledVector(smp.up, mastHeight - 0.5);
      dummy.scale.set(span + 0.4, 1, 1);
      dummy.updateMatrix();
      beams.setMatrixAt(i, dummy.matrix);
    });
    pillars.instanceMatrix.needsUpdate = true;
    beams.instanceMatrix.needsUpdate = true;
    this.group.add(pillars, beams);

    // Overhead contact wire along each active segment track
    const wireMat = new THREE.LineBasicMaterial({ color: 0x222830, transparent: true, opacity: 0.72 });
    for (const seg of TRACK_SEGMENTS) {
      for (const lane of seg.lanes) {
        const lx = getLaneOffsetX(lane);
        const pts: THREE.Vector3[] = [];
        for (let s = seg.start; s <= seg.end; s += 28) {
          const smp = this.sampleTrack(s);
          pts.push(smp.position.clone().addScaledVector(smp.right, lx).addScaledVector(smp.up, 6.2));
        }
        this.group.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), wireMat));
      }
    }
  }

  /** Builds physical 4-aspect vertical railway colour-light signals tied to real block occupancy. */
  private buildBlockSignals(): void {
    const postMat = new THREE.MeshStandardMaterial({ color: 0x2c343d, metalness: 0.7, roughness: 0.42 });
    const housingMat = new THREE.MeshStandardMaterial({ color: 0x15191f, metalness: 0.5, roughness: 0.5 });
    const lampGeo = new THREE.SphereGeometry(0.18, 10, 10);

    for (const block of SIGNAL_BLOCKS) {
      if (block.signalDistance <= 80 || block.signalDistance >= this.length - 40) continue;
      if (getZoneTypeAt(block.signalDistance) === 'tunnel') continue;

      const smp = this.sampleTrack(block.signalDistance);
      const laneX = getLaneOffsetX(block.lane);
      const g = new THREE.Group();
      // Place signal slightly right of its track lane, elevated cleanly
      g.position.copy(smp.position).addScaledVector(smp.right, laneX + 1.85);
      g.quaternion.setFromRotationMatrix(this.getOrientationMatrix(smp));

      const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.11, 5.1, 6), postMat);
      mast.position.set(0, 2.55, 0);
      g.add(mast);

      const box = new THREE.Mesh(new THREE.BoxGeometry(0.62, 1.85, 0.42), housingMat);
      box.position.set(0, 4.95, 0);
      g.add(box);

      const mkLamp = (y: number) => {
        const mat = new THREE.MeshBasicMaterial({ color: 0x1d2329 });
        const lamp = new THREE.Mesh(lampGeo, mat);
        lamp.position.set(0, y, 0.22);
        g.add(lamp);
        return mat;
      };

      const yellowTop = mkLamp(5.55);
      const green = mkLamp(5.15);
      const yellowBot = mkLamp(4.75);
      const red = mkLamp(4.35);

      this.group.add(g);
      this.signalMeshes.push({ blockId: block.id, red, yellowTop, yellowBot, green });
    }
  }

  /** Builds realistic passenger stations with concrete platforms, canopy roofs, digital signs, clocks, benches & waiting figures. */
  private buildStations(textures: TextureBundle): void {
    const platMat = new THREE.MeshStandardMaterial({
      map: textures.concreteMap,
      color: 0xb7bcc0,
      roughness: 0.85,
      metalness: 0.06,
    });
    const edgeYellowMat = new THREE.MeshBasicMaterial({ color: 0xf0b024 });
    const canopyMat = new THREE.MeshStandardMaterial({ color: 0x2a3947, metalness: 0.65, roughness: 0.36 });
    const steelMat = new THREE.MeshStandardMaterial({ color: 0x4b5563, metalness: 0.72, roughness: 0.38 });
    const benchMat = new THREE.MeshStandardMaterial({ color: 0x6e472b, roughness: 0.85 });
    const clockMat = new THREE.MeshBasicMaterial({ color: 0xf5f5f5 });
    const passengerBodyMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.8 });

    for (const st of STATION_DEFS) {
      const len = st.end - st.start;
      const midS = (st.start + st.end) * 0.5;
      const smp = this.sampleTrack(midS);
      const stGroup = new THREE.Group();
      stGroup.position.copy(smp.position);
      stGroup.quaternion.setFromRotationMatrix(this.getOrientationMatrix(smp));

      const minX = getLaneOffsetX(Math.min(...st.lanes)) - 2.2;
      const maxX = getLaneOffsetX(Math.max(...st.lanes)) + 2.2;

      const signTex = makeCanvasLabelTexture(
        st.name,
        `SPEED LIMIT ${st.speedLimitKmh} KM/H`,
        '#14202b',
        '#f1f5f9',
        '#f4a22c',
      );
      const signMat = new THREE.MeshBasicMaterial({ map: signTex });

      // Build side platforms on both outer edges of the active station tracks
      for (const side of [-1, 1]) {
        const edgeX = side === -1 ? minX - 2.6 : maxX + 2.6;
        const deck = new THREE.Mesh(new THREE.BoxGeometry(5.2, 1.35, len), platMat);
        deck.position.set(edgeX, 0.52, 0);
        deck.receiveShadow = true;
        deck.castShadow = true;
        stGroup.add(deck);

        // Tactile yellow safety stripe along platform edge
        const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.06, len), edgeYellowMat);
        stripe.position.set(edgeX + (side === -1 ? 2.25 : -2.25), 1.22, 0);
        stGroup.add(stripe);

        // Sloped steel platform canopy roof
        const roof = new THREE.Mesh(new THREE.BoxGeometry(4.8, 0.25, len * 0.72), canopyMat);
        roof.position.set(edgeX + side * 0.2, 4.9, 0);
        roof.castShadow = true;
        stGroup.add(roof);

        // Canopy support pillars & station benches
        for (let z = -len * 0.3; z <= len * 0.3; z += 22) {
          const post = new THREE.Mesh(new THREE.BoxGeometry(0.28, 3.8, 0.28), steelMat);
          post.position.set(edgeX + side * 0.6, 3.0, z);
          stGroup.add(post);

          const bench = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.45, 2.8), benchMat);
          bench.position.set(edgeX + side * 0.8, 1.45, z + 6);
          stGroup.add(bench);
        }

        // Station name & digital info board facing incoming trains
        const board = new THREE.Mesh(new THREE.BoxGeometry(4.4, 1.15, 0.22), signMat);
        board.position.set(edgeX, 4.1, len * 0.36 + 0.2);
        stGroup.add(board);

        // Hanging circular analog station clock
        const clock = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 0.18, 16), clockMat);
        clock.rotation.x = Math.PI / 2;
        clock.position.set(edgeX - side * 1.1, 4.1, 0);
        stGroup.add(clock);

        // Station waiting building on the left side platform
        if (side === -1) {
          const building = new THREE.Mesh(
            new THREE.BoxGeometry(7.2, 5.4, 34),
            new THREE.MeshStandardMaterial({ color: 0xdad5c9, roughness: 0.88 }),
          );
          building.position.set(edgeX - 6.0, 2.7, 0);
          building.castShadow = true;
          stGroup.add(building);

          const pitchedRoof = new THREE.Mesh(
            new THREE.ConeGeometry(7.4, 3.2, 4),
            new THREE.MeshStandardMaterial({ color: 0x6b2f24, roughness: 0.8 }),
          );
          pitchedRoof.rotation.y = Math.PI / 4;
          pitchedRoof.scale.set(1.0, 1.0, 3.6);
          pitchedRoof.position.set(edgeX - 6.0, 6.8, 0);
          stGroup.add(pitchedRoof);
        }

        // Instanced low-poly waiting passengers
        const pCount = 12;
        const pGeo = new THREE.CapsuleGeometry(0.24, 1.05, 4, 6);
        const passengers = new THREE.InstancedMesh(pGeo, passengerBodyMat, pCount);
        const dummy = new THREE.Object3D();
        const col = new THREE.Color();
        const palette = [0x3b82f6, 0xd63d30, 0xf4a22c, 0x10b981, 0x94a3b8, 0xf8fafc];
        for (let i = 0; i < pCount; i++) {
          const pz = -len * 0.34 + (i / pCount) * len * 0.68;
          dummy.position.set(edgeX + (side === -1 ? 0.5 : -0.5) + ((i % 3) - 1) * 0.5, 2.0, pz);
          dummy.updateMatrix();
          passengers.setMatrixAt(i, dummy.matrix);
          col.setHex(palette[i % palette.length]);
          passengers.setColorAt(i, col);
        }
        passengers.instanceMatrix.needsUpdate = true;
        if (passengers.instanceColor) passengers.instanceColor.needsUpdate = true;
        stGroup.add(passengers);
      }

      this.group.add(stGroup);
    }
  }

  /** Builds active road railway crossings with animated barriers, flashing red lights, crossbucks, and waiting vehicles. */
  private buildRoadCrossings(textures: TextureBundle): void {
    const roadMat = new THREE.MeshStandardMaterial({ color: 0x2c3138, roughness: 0.92 });
    const stripeMat = new THREE.MeshBasicMaterial({ color: 0xf4a22c });
    const postMat = new THREE.MeshStandardMaterial({ color: 0xdbe2e8, metalness: 0.5, roughness: 0.4 });
    const barrierStripeMat = new THREE.MeshStandardMaterial({
      map: textures.hazardStripeMap,
      roughness: 0.5,
    });

    for (const c of ROAD_CROSSING_DEFS) {
      const smp = this.sampleTrack(c.distance);
      const cg = new THREE.Group();
      cg.position.copy(smp.position);
      cg.quaternion.setFromRotationMatrix(this.getOrientationMatrix(smp));

      const minX = getLaneOffsetX(Math.min(...c.lanes)) - 2.6;
      const maxX = getLaneOffsetX(Math.max(...c.lanes)) + 2.6;
      const midX = (minX + maxX) * 0.5;

      // Perpendicular asphalt road running across the tracks
      const road = new THREE.Mesh(new THREE.BoxGeometry(110, 0.22, c.roadWidth), roadMat);
      road.position.set(midX, 0.04, 0);
      road.receiveShadow = true;
      cg.add(road);

      // Yellow warning stripes flanking the tracks
      for (const side of [-1, 1]) {
        const stopLine = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.26, c.roadWidth - 0.8), stripeMat);
        stopLine.position.set(side === -1 ? minX - 2.2 : maxX + 2.2, 0.06, 0);
        cg.add(stopLine);
      }

      // Crossbuck warning posts & animated barrier gates on both sides
      const makeGate = (side: -1 | 1) => {
        const x = side === -1 ? minX - 1.6 : maxX + 1.6;
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.32, 3.8, 0.32), postMat);
        post.position.set(x, 1.9, c.roadWidth * 0.52);
        cg.add(post);

        const lightMat = new THREE.MeshBasicMaterial({ color: 0x3b1212 });
        const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.3, 10, 10), lightMat);
        lamp.position.set(x, 3.35, c.roadWidth * 0.52 + 0.22);
        cg.add(lamp);

        const pivot = new THREE.Group();
        pivot.position.set(x, 1.15, c.roadWidth * 0.52);
        const arm = new THREE.Mesh(new THREE.BoxGeometry(0.22, c.roadWidth * 0.88, 0.22), barrierStripeMat);
        // Vertical when open (progress = 0); swings inward across the road on close
        arm.position.set(0, c.roadWidth * 0.44, 0);
        pivot.add(arm);
        cg.add(pivot);

        return { pivot, lightMat };
      };

      const leftGate = makeGate(-1);
      const rightGate = makeGate(1);

      // Waiting road traffic (cars, bus, truck) safely positioned behind the stop lines
      const vehicleConfigs = [
        { x: minX - 9.5, z: -2.2, w: 4.4, h: 1.5, d: 2.0, col: 0xd63d30 }, // red sedan
        { x: minX - 17.5, z: 2.1, w: 9.2, h: 2.8, d: 2.45, col: 0x3b82f6 }, // blue transit bus
        { x: maxX + 10.2, z: 2.0, w: 5.8, h: 2.4, d: 2.25, col: 0xe8edf2 }, // white box truck
        { x: maxX + 17.8, z: -2.1, w: 4.2, h: 1.45, d: 1.95, col: 0xf4a22c }, // amber compact
      ];
      for (const v of vehicleConfigs) {
        const body = new THREE.Mesh(
          new THREE.BoxGeometry(v.w, v.h, v.d),
          new THREE.MeshStandardMaterial({ color: v.col, roughness: 0.4, metalness: 0.25 }),
        );
        body.position.set(v.x, v.h * 0.5 + 0.3, v.z);
        body.castShadow = true;
        cg.add(body);
      }

      this.group.add(cg);
      this.crossingMeshes.push({
        id: c.id,
        barrierLeft: leftGate.pivot,
        barrierRight: rightGate.pivot,
        lightLeft: leftGate.lightMat,
        lightRight: rightGate.lightMat,
      });
    }
  }

  private buildTunnels(textures: TextureBundle): void {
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
      const halfSpan = 8.4; // sized nicely for double-track tunnel bores
      const archHeight = 8.9;
      const arcSegs = 12;
      const positions: number[] = [];
      const uvs: number[] = [];
      const indices: number[] = [];
      let rows = 0;

      for (let s = zone.start; s <= zone.end; s += 10) {
        const smp = this.sampleTrack(s);
        for (let a = 0; a <= arcSegs; a++) {
          const theta = (a / arcSegs) * Math.PI;
          const lx = Math.cos(theta) * halfSpan;
          const ly = Math.sin(theta) * archHeight - 0.5;
          const p = smp.position.clone().addScaledVector(smp.right, lx).addScaledVector(smp.up, ly);
          positions.push(p.x, p.y, p.z);
          uvs.push(a / arcSegs, (s - zone.start) * 0.04);
        }
        rows++;
      }

      const stride = arcSegs + 1;
      for (let r = 0; r < rows - 1; r++) {
        for (let a = 0; a < arcSegs; a++) {
          const i0 = r * stride + a;
          const i1 = i0 + 1;
          const i2 = (r + 1) * stride + a;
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
      this.group.add(new THREE.Mesh(geo, archMat));

      for (const endS of [zone.start, zone.end]) {
        const smp = this.sampleTrack(endS);
        const portal = new THREE.Group();
        portal.position.copy(smp.position);
        portal.quaternion.setFromRotationMatrix(this.getOrientationMatrix(smp));

        const topBar = new THREE.Mesh(new THREE.BoxGeometry(halfSpan * 2.4, 3.8, 3.2), portalMat);
        topBar.position.set(0, archHeight + 0.5, 0);
        portal.add(topBar);

        for (const side of [-1, 1]) {
          const wing = new THREE.Mesh(new THREE.BoxGeometry(3.8, archHeight + 2.5, 3.4), portalMat);
          wing.position.set(side * (halfSpan + 1.2), archHeight * 0.5, 0);
          portal.add(wing);
        }

        const browLight = new THREE.Mesh(
          new THREE.BoxGeometry(halfSpan * 1.5, 0.25, 0.25),
          new THREE.MeshBasicMaterial({ color: 0xf4a22c }),
        );
        browLight.position.set(0, archHeight - 1.15, endS === zone.start ? 1.62 : -1.62);
        portal.add(browLight);
        this.group.add(portal);
      }

      for (let s = zone.start + 16; s < zone.end - 12; s += 26) {
        const smp = this.sampleTrack(s);
        const orient = this.getOrientationMatrix(smp);
        for (const side of [-0.45, 0.45]) {
          const fixture = new THREE.Mesh(lightGeo, lightMat);
          fixture.position.copy(smp.position).addScaledVector(smp.right, side * halfSpan).addScaledVector(smp.up, archHeight * 0.85);
          fixture.quaternion.setFromRotationMatrix(orient);
          this.group.add(fixture);
        }
      }
    }
  }

  private buildBridges(textures: TextureBundle): void {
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
      const halfSpan = 6.9; // fitted snugly to the double-track viaduct

      for (const side of [-1, 1]) {
        const railGeo = this.buildRibbonGeometry(0.42, 0.52, 1.4, -1.6, zone.start, zone.end, 10, 0.4, 0.03, side * (halfSpan - 0.1));
        this.group.add(new THREE.Mesh(railGeo, concreteMat));
        const topRailGeo = this.buildRibbonGeometry(0.22, 0.22, 6.8, 6.35, zone.start, zone.end, 10, 0.4, 0.03, side * (halfSpan + 0.05));
        this.group.add(new THREE.Mesh(topRailGeo, trussMat));
      }

      for (let s = zone.start + 14; s <= zone.end - 14; s += 32) {
        const smp = this.sampleTrack(s);
        const pierGroup = new THREE.Group();
        pierGroup.position.copy(smp.position);
        pierGroup.quaternion.setFromRotationMatrix(this.getOrientationMatrix(smp));

        const pierCap = new THREE.Mesh(new THREE.BoxGeometry(halfSpan * 2 + 1.2, 2.2, 3.4), concreteMat);
        pierCap.position.set(0, -2.5, 0);
        pierGroup.add(pierCap);

        const pier = new THREE.Mesh(new THREE.BoxGeometry(halfSpan * 1.4, 34, 2.8), concreteMat);
        pier.position.set(0, -19.5, 0);
        pierGroup.add(pier);

        for (const side of [-1, 1]) {
          const post = new THREE.Mesh(new THREE.BoxGeometry(0.32, 6.2, 0.32), trussMat);
          post.position.set(side * (halfSpan + 0.05), 3.6, 0);
          pierGroup.add(post);
        }
        this.group.add(pierGroup);
      }

      const midSmp = this.sampleTrack((zone.start + zone.end) / 2);
      const riverGeo = new THREE.PlaneGeometry(340, Math.max(120, (zone.end - zone.start) * 0.95));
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
    const pylonMat = new THREE.MeshStandardMaterial({ color: 0xe6911e, roughness: 0.45, metalness: 0.2 });
    const beaconGeo = new THREE.SphereGeometry(0.32, 10, 10);

    for (const obs of obstacles) {
      const lx = getLaneOffsetX(obs.lane);
      const beaconMat = new THREE.MeshBasicMaterial({ color: obs.type === 'maintenance' ? 0xff7a18 : 0xf4c430 });

      const ribbon = this.buildRibbonGeometry(1.55, 1.65, 0.13, 0.03, obs.distance, obs.distance + obs.length, 10, 1, 0.06, lx);
      this.group.add(new THREE.Mesh(ribbon, stripeMat));

      const entrySmp = this.sampleTrack(obs.distance);
      const gate = new THREE.Group();
      gate.position.copy(entrySmp.position).addScaledVector(entrySmp.right, lx);
      gate.quaternion.setFromRotationMatrix(this.getOrientationMatrix(entrySmp));

      for (const side of [-1, 1]) {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.24, 3.2, 0.24), pylonMat);
        post.position.set(side * 1.9, 1.6, 0);
        gate.add(post);

        const beacon = new THREE.Mesh(beaconGeo, beaconMat);
        beacon.position.set(side * 1.9, 3.35, 0);
        gate.add(beacon);
        this.hazardBeacons.push(beacon);
      }
      const bar = new THREE.Mesh(new THREE.BoxGeometry(4.1, 0.36, 0.18), stripeMat);
      bar.position.set(0, 5.15, 0);
      gate.add(bar);
      this.group.add(gate);
    }
  }

  private buildStartAndFinishGantries(textures: TextureBundle): void {
    const halfSpan = (TRACK_CONFIG.laneCount * TRACK_CONFIG.laneSpacing) / 2 + 2.4;
    const frameMat = new THREE.MeshStandardMaterial({ color: 0x222933, metalness: 0.72, roughness: 0.34 });

    const startSmp = this.sampleTrack(0);
    const startGroup = new THREE.Group();
    startGroup.position.copy(startSmp.position);
    startGroup.quaternion.setFromRotationMatrix(this.getOrientationMatrix(startSmp));

    for (const side of [-1, 1]) {
      const col = new THREE.Mesh(new THREE.BoxGeometry(0.95, 10.5, 0.95), frameMat);
      col.position.set(side * halfSpan, 5.0, 0);
      startGroup.add(col);
    }
    const header = new THREE.Mesh(new THREE.BoxGeometry(halfSpan * 2 + 1.4, 1.9, 1.2), frameMat);
    header.position.set(0, 9.6, 0);
    startGroup.add(header);

    const lampGeo = new THREE.SphereGeometry(0.45, 14, 14);
    for (let i = -1; i <= 1; i++) {
      const lamp = new THREE.Mesh(lampGeo, new THREE.MeshBasicMaterial({ color: 0x451212 }));
      lamp.position.set(i * 2.2, 9.6, 0.68);
      startGroup.add(lamp);
      this.startSignalLights.push(lamp);
    }
    const startLine = new THREE.Mesh(new THREE.BoxGeometry(halfSpan * 1.9, 0.08, 0.9), new THREE.MeshBasicMaterial({ color: 0xf1f5f9 }));
    startLine.position.set(0, 0.05, 0);
    startGroup.add(startLine);
    this.group.add(startGroup);

    const finSmp = this.sampleTrack(this.length);
    const finGroup = new THREE.Group();
    finGroup.position.copy(finSmp.position);
    finGroup.quaternion.setFromRotationMatrix(this.getOrientationMatrix(finSmp));
    for (const side of [-1, 1]) {
      const col = new THREE.Mesh(new THREE.BoxGeometry(1.1, 12.2, 1.1), frameMat);
      col.position.set(side * halfSpan, 6.0, 0);
      finGroup.add(col);
    }
    const banner = new THREE.Mesh(
      new THREE.BoxGeometry(halfSpan * 2 + 1.6, 2.8, 0.9),
      new THREE.MeshStandardMaterial({ map: textures.checkerMap, roughness: 0.45, metalness: 0.12 }),
    );
    banner.position.set(0, 10.6, 0);
    finGroup.add(banner);
    const glowStrip = new THREE.Mesh(new THREE.BoxGeometry(halfSpan * 2 + 1.0, 0.28, 0.96), new THREE.MeshBasicMaterial({ color: 0xf4a22c }));
    glowStrip.position.set(0, 9.1, 0);
    finGroup.add(glowStrip);
    const finLine = new THREE.Mesh(new THREE.BoxGeometry(halfSpan * 1.9, 0.09, 2.2), new THREE.MeshBasicMaterial({ map: textures.checkerMap }));
    finLine.position.set(0, 0.06, 0);
    finGroup.add(finLine);
    this.group.add(finGroup);
  }

  /** Synchronizes live 4-aspect signal heads, animated junction switch blades, and road crossing barriers/lights. */
  public updateRailwayVisuals(
    signals: SignalState[],
    junctions: Record<string, JunctionState>,
    crossings: Record<string, RoadCrossingState>,
  ): void {
    const aspectMap = new Map<string, SignalAspect>();
    for (const s of signals) aspectMap.set(s.blockId, s.aspect);

    for (const ref of this.signalMeshes) {
      const a = aspectMap.get(ref.blockId) ?? 'green';
      ref.red.color.setHex(a === 'red' ? 0xff2b20 : 0x261212);
      ref.yellowTop.color.setHex(a === 'double_yellow' ? 0xffbe2e : 0x262212);
      ref.yellowBot.color.setHex(a === 'yellow' || a === 'double_yellow' ? 0xffbe2e : 0x262212);
      ref.green.color.setHex(a === 'green' ? 0x26e878 : 0x122618);
    }

    for (const jRef of this.junctionMeshes) {
      const st = junctions[jRef.id];
      if (!st) continue;
      // Rotate physical steel switch blades toward the selected route direction
      const targetAngle = st.selectedDirection === 'left' ? 0.22 : st.selectedDirection === 'right' ? -0.22 : 0;
      jRef.bladePivot.rotation.y += (targetAngle - jRef.bladePivot.rotation.y) * 0.18;

      jRef.indicatorLeft.color.setHex(st.selectedDirection === 'left' ? 0xf4a22c : 0x2c343d);
      jRef.indicatorStraight.color.setHex(st.selectedDirection === 'straight' ? 0x26e878 : 0x2c343d);
      jRef.indicatorRight.color.setHex(st.selectedDirection === 'right' ? 0xf4a22c : 0x2c343d);
    }

    for (const cRef of this.crossingMeshes) {
      const st = crossings[cRef.id];
      if (!st) continue;
      // Swing barriers from vertical open (0) down across the road toward the tracks
      const angle = st.barrierProgress * (Math.PI / 2);
      cRef.barrierLeft.rotation.z = -angle;
      cRef.barrierRight.rotation.z = angle;

      if (st.warningActive) {
        const blink = Math.sin(st.flashPhase) > 0;
        cRef.lightLeft.color.setHex(blink ? 0xff2b20 : 0x3b1212);
        cRef.lightRight.color.setHex(!blink ? 0xff2b20 : 0x3b1212);
      } else {
        cRef.lightLeft.color.setHex(0x281212);
        cRef.lightRight.color.setHex(0x281212);
      }
    }
  }

  /** Adjusts steel rail & ballast roughness/metalness to simulate wet reflective track in rain/storms. */
  public setWetSurface(isWet: boolean): void {
    for (const m of this.railMaterials) {
      m.roughness = isWet ? 0.08 : 0.24;
      m.metalness = isWet ? 0.96 : 0.88;
    }
    if (this.ballastMaterial) {
      this.ballastMaterial.roughness = isWet ? 0.48 : 0.94;
      this.ballastMaterial.color.setHex(isWet ? 0x9aa2aa : 0xffffff);
    }
  }
}
