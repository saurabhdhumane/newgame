import * as THREE from 'three';
import { getLaneOffsetX } from '../shared/constants';
import type { RoadCrossingState } from '../shared/types';
import { ROAD_CROSSING_DEFS } from './RailNetwork';
import type { TrackSystem } from './TrackSystem';

interface TrafficVehicle {
  mesh: THREE.Group;
  crossingId: string;
  /** Lateral position along perpendicular road (0 = track center). */
  pos: number;
  dir: 1 | -1;
  speed: number;
  maxSpeed: number;
  stopPos: number;
  emergencyBeacon?: THREE.MeshBasicMaterial;
}

interface WildlifeAnimal {
  mesh: THREE.Group;
  basePos: THREE.Vector3;
  kind: 'deer' | 'cow' | 'butterfly';
  phase: number;
}

/**
 * Living wildlife safely outside the rails (deer, grazing farm cows, fluttering butterflies)
 * PLUS functional moving road traffic (cars, buses, trucks, motorcycles, flashing emergency vehicles)
 * that smoothly brakes and waits behind closed railway crossing barriers!
 */
export class WildlifeAndTraffic {
  public readonly group = new THREE.Group();
  private readonly vehicles: TrafficVehicle[] = [];
  private readonly animals: WildlifeAnimal[] = [];
  private time = 0;

  constructor(
    track: TrackSystem,
    computeTerrainHeight: (s: number, lat: number) => number,
  ) {
    this.buildCrossingTraffic(track);
    this.buildWildlife(track, computeTerrainHeight);
  }

  private createVehicleMesh(type: 'car' | 'bus' | 'truck' | 'moto' | 'ambulance', colorHex: number): { group: THREE.Group; beacon?: THREE.MeshBasicMaterial } {
    const g = new THREE.Group();
    const bodyMat = new THREE.MeshStandardMaterial({ color: colorHex, roughness: 0.35, metalness: 0.35 });
    const glassMat = new THREE.MeshStandardMaterial({ color: 0x162433, roughness: 0.12, metalness: 0.85 });
    const wheelMat = new THREE.MeshStandardMaterial({ color: 0x171a1f, roughness: 0.85 });

    let beacon: THREE.MeshBasicMaterial | undefined;
    if (type === 'bus') {
      const box = new THREE.Mesh(new THREE.BoxGeometry(8.6, 2.55, 2.35), bodyMat);
      box.position.y = 1.6;
      const win = new THREE.Mesh(new THREE.BoxGeometry(7.9, 0.9, 2.4), glassMat);
      win.position.y = 2.1;
      g.add(box, win);
    } else if (type === 'truck') {
      const cargo = new THREE.Mesh(new THREE.BoxGeometry(5.6, 2.5, 2.25), new THREE.MeshStandardMaterial({ color: 0xe8edf2, roughness: 0.45 }));
      cargo.position.set(-1.1, 1.7, 0);
      const cab = new THREE.Mesh(new THREE.BoxGeometry(2.1, 1.9, 2.15), bodyMat);
      cab.position.set(2.8, 1.3, 0);
      g.add(cargo, cab);
    } else if (type === 'moto') {
      const frame = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.72, 0.55), bodyMat);
      frame.position.y = 0.75;
      const rider = new THREE.Mesh(new THREE.CapsuleGeometry(0.24, 0.75, 4, 6), new THREE.MeshStandardMaterial({ color: 0x28323e }));
      rider.position.set(0, 1.45, 0);
      g.add(frame, rider);
    } else if (type === 'ambulance') {
      const body = new THREE.Mesh(new THREE.BoxGeometry(5.2, 2.15, 2.1), new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.3 }));
      body.position.y = 1.4;
      const stripe = new THREE.Mesh(new THREE.BoxGeometry(5.25, 0.35, 2.14), new THREE.MeshBasicMaterial({ color: 0xd63d30 }));
      stripe.position.y = 1.35;
      beacon = new THREE.MeshBasicMaterial({ color: 0xef4444 });
      const light = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.28, 0.9), beacon);
      light.position.set(1.2, 2.6, 0);
      g.add(body, stripe, light);
    } else {
      const lower = new THREE.Mesh(new THREE.BoxGeometry(4.3, 0.88, 1.92), bodyMat);
      lower.position.y = 0.78;
      const cabin = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.68, 1.72), glassMat);
      cabin.position.set(-0.2, 1.48, 0);
      g.add(lower, cabin);
    }

    // Simple headlights so vehicles stand out crisply at sunset/night
    const hlMat = new THREE.MeshBasicMaterial({ color: 0xfff3c4 });
    const hlX = type === 'moto' ? 1.05 : type === 'bus' ? 4.35 : type === 'truck' ? 3.88 : 2.2;
    const hl = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.22, type === 'moto' ? 0.35 : 1.4), hlMat);
    hl.position.set(hlX, 0.85, 0);
    g.add(hl);

    // Wheels
    const wheelOff = type === 'bus' ? [-2.7, 2.7] : type === 'truck' ? [-2.4, 2.4] : type === 'moto' ? [-0.75, 0.75] : [-1.35, 1.35];
    for (const wx of wheelOff) {
      const w = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.38, type === 'moto' ? 0.25 : 2.02, 8), wheelMat);
      w.rotation.x = Math.PI / 2;
      w.position.set(wx, 0.38, 0);
      g.add(w);
    }

    return { group: g, beacon };
  }

  private buildCrossingTraffic(track: TrackSystem): void {
    const specs: Array<{ type: 'car' | 'bus' | 'truck' | 'moto' | 'ambulance'; col: number; dir: 1 | -1; start: number; speed: number }> = [
      { type: 'car', col: 0xd63d30, dir: 1, start: -42, speed: 12.5 },
      { type: 'bus', col: 0x2563eb, dir: -1, start: 40, speed: 9.5 },
      { type: 'truck', col: 0xf4a22c, dir: 1, start: -24, speed: 10.5 },
      { type: 'ambulance', col: 0xffffff, dir: -1, start: 26, speed: 14.0 },
      { type: 'moto', col: 0x10b981, dir: 1, start: -52, speed: 15.0 },
    ];

    for (const c of ROAD_CROSSING_DEFS) {
      const minX = getLaneOffsetX(Math.min(...c.lanes)) - 2.6;
      const maxX = getLaneOffsetX(Math.max(...c.lanes)) + 2.6;
      const smp = track.sampleTrack(c.distance);

      specs.forEach((sp, i) => {
        const { group: mesh, beacon } = this.createVehicleMesh(sp.type, sp.col);
        const roadWrap = new THREE.Group();
        roadWrap.position.copy(smp.position);
        roadWrap.quaternion.setFromRotationMatrix(track.getOrientationMatrix(smp));
        mesh.position.set(sp.start, 0.14, sp.dir === 1 ? -2.4 : 2.4);
        if (sp.dir === -1) mesh.rotation.y = Math.PI;
        roadWrap.add(mesh);
        this.group.add(roadWrap);

        this.vehicles.push({
          mesh,
          crossingId: c.id,
          pos: sp.start + (i % 2) * 8 * -sp.dir,
          dir: sp.dir,
          speed: sp.speed,
          maxSpeed: sp.speed,
          stopPos: sp.dir === 1 ? minX - 6.8 : maxX + 6.8,
          emergencyBeacon: beacon,
        });
      });
    }
  }

  private buildWildlife(
    track: TrackSystem,
    computeTerrainHeight: (s: number, lat: number) => number,
  ): void {
    // 1. Forest Deer grazing safely outside tracks (Alpine & Forest biomes)
    const deerMat = new THREE.MeshStandardMaterial({ color: 0x8d633b, roughness: 0.9 });
    const deerSpots = [340, 410, 1380, 1490, 1740, 1890, 2010];
    deerSpots.forEach((s, i) => {
      const lat = (i % 2 === 0 ? -1 : 1) * (24 + (i % 3) * 8);
      const smp = track.sampleTrack(s);
      const h = computeTerrainHeight(s, lat);
      const g = new THREE.Group();
      const torso = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.7, 0.6), deerMat);
      torso.position.y = 1.1;
      const head = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.45, 0.4), deerMat);
      head.position.set(0.85, 1.65, 0);
      for (const lx of [-0.55, 0.55]) {
        for (const lz of [-0.2, 0.2]) {
          const leg = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.9, 0.14), deerMat);
          leg.position.set(lx, 0.45, lz);
          g.add(leg);
        }
      }
      g.add(torso, head);
      const pos = smp.position.clone().addScaledVector(smp.right, lat).add(new THREE.Vector3(0, h - 0.1, 0));
      g.position.copy(pos);
      g.rotation.y = i * 1.1;
      this.group.add(g);
      this.animals.push({ mesh: g, basePos: pos, kind: 'deer', phase: i * 1.7 });
    });

    // 2. Farm Cows grazing along Golden Valley agricultural plains
    const cowWhite = new THREE.MeshStandardMaterial({ color: 0xe8e6df, roughness: 0.92 });
    const cowSpot = new THREE.MeshStandardMaterial({ color: 0x3b3129, roughness: 0.92 });
    const cowSpots = [2420, 2540, 2680, 2810, 3190, 3250];
    cowSpots.forEach((s, i) => {
      const lat = (i % 2 === 0 ? -1 : 1) * (27 + (i % 3) * 9);
      const smp = track.sampleTrack(s);
      const h = computeTerrainHeight(s, lat);
      const g = new THREE.Group();
      const torso = new THREE.Mesh(new THREE.BoxGeometry(2.1, 1.0, 0.95), i % 2 === 0 ? cowWhite : cowSpot);
      torso.position.y = 1.2;
      const head = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.65, 0.65), cowSpot);
      head.position.set(1.25, 1.5, 0);
      g.add(torso, head);
      for (const lx of [-0.75, 0.75]) {
        for (const lz of [-0.32, 0.32]) {
          const leg = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.75, 0.2), cowWhite);
          leg.position.set(lx, 0.38, lz);
          g.add(leg);
        }
      }
      const pos = smp.position.clone().addScaledVector(smp.right, lat).add(new THREE.Vector3(0, h - 0.1, 0));
      g.position.copy(pos);
      g.rotation.y = i * 2.1;
      this.group.add(g);
      this.animals.push({ mesh: g, basePos: pos, kind: 'cow', phase: i * 1.3 });
    });

    // 3. Butterflies fluttering gently along wildflower embankments
    const bfColors = [0xfde047, 0xfb923c, 0x93c5fd, 0xf8fafc];
    for (let i = 0; i < 24; i++) {
      const s = 180 + i * 120;
      const lat = (i % 2 === 0 ? -1 : 1) * (16.5 + (i % 5) * 1.8);
      const smp = track.sampleTrack(s);
      const h = computeTerrainHeight(s, lat);
      const g = new THREE.Group();
      const mat = new THREE.MeshBasicMaterial({ color: bfColors[i % bfColors.length], side: THREE.DoubleSide });
      const w = new THREE.Mesh(new THREE.PlaneGeometry(0.32, 0.22), mat);
      g.add(w);
      const pos = smp.position.clone().addScaledVector(smp.right, lat).add(new THREE.Vector3(0, h + 1.8, 0));
      g.position.copy(pos);
      this.group.add(g);
      this.animals.push({ mesh: g, basePos: pos, kind: 'butterfly', phase: i * 0.9 });
    }
  }

  public update(crossings: Record<string, RoadCrossingState>, dt: number): void {
    this.time += dt;

    // Update road traffic obeying crossing barriers & stop lines!
    for (const v of this.vehicles) {
      const st = crossings[v.crossingId];
      const gateClosed = Boolean(st?.warningActive || (st?.barrierProgress ?? 0) > 0.15);

      const approachingStopLine =
        v.dir === 1
          ? v.pos < v.stopPos + 1.5 && v.pos > v.stopPos - 14
          : v.pos > v.stopPos - 1.5 && v.pos < v.stopPos + 14;

      const mustStop = gateClosed && approachingStopLine;
      const targetSpeed = mustStop ? 0 : v.maxSpeed;
      v.speed += (targetSpeed - v.speed) * Math.min(1, dt * (mustStop ? 6.0 : 2.2));
      v.pos += v.dir * v.speed * dt;

      // Wrap cleanly off-screen at ends of perpendicular road
      if (v.dir === 1 && v.pos > 54) v.pos = -54;
      if (v.dir === -1 && v.pos < -54) v.pos = 54;

      v.mesh.position.x = v.pos;
      if (v.emergencyBeacon) {
        const blink = Math.sin(this.time * 12) > 0;
        v.emergencyBeacon.color.setHex(blink ? 0xff2b20 : 0x3b82f6);
      }
    }

    // Gentle living wildlife motion
    for (const a of this.animals) {
      if (a.kind === 'butterfly') {
        a.mesh.position.y = a.basePos.y + Math.sin(this.time * 3.2 + a.phase) * 0.8;
        a.mesh.position.x = a.basePos.x + Math.cos(this.time * 1.4 + a.phase) * 1.1;
        a.mesh.rotation.y = this.time * 2.5 + a.phase;
      } else {
        // Subtle peaceful head/body grazing motion
        a.mesh.rotation.z = Math.sin(this.time * 0.9 + a.phase) * 0.03;
      }
    }
  }
}
