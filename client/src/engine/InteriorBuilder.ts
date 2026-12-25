import * as THREE from 'three';
import type { CoachDef } from '../shared/types';

export interface WalkableInteriorVisual {
  group: THREE.Group;
  update: (time: number, reservedSeatId: string | null) => void;
}

export interface HumanCharacterVisual {
  group: THREE.Group;
  update: (isMoving: boolean, isRunning: boolean, phase: number) => void;
}

/**
 * Builds a high-detail 2-coach walkable interior (Executive Chair Car + AC Sleeper Berth Car)
 * joined by an inter-coach gangway. Only rendered visible during Passenger Journey interior view.
 */
export function buildWalkableInterior(coaches?: CoachDef[]): WalkableInteriorVisual {
  const group = new THREE.Group();

  const floorMat = new THREE.MeshStandardMaterial({ color: 0x353d47, roughness: 0.78 });
  const wallMat = new THREE.MeshStandardMaterial({ color: 0xd9dce0, roughness: 0.62 });
  const ceilMat = new THREE.MeshStandardMaterial({ color: 0xe6e8eb, roughness: 0.55 });
  const seatMat = new THREE.MeshStandardMaterial({ color: 0x1e4d7b, roughness: 0.75 });
  const reservedMat = new THREE.MeshStandardMaterial({
    color: 0xf4a22c,
    emissive: 0x8a5209,
    emissiveIntensity: 0.5,
    roughness: 0.45,
  });
  const berthMat = new THREE.MeshStandardMaterial({ color: 0x264c43, roughness: 0.8 });
  const rackMat = new THREE.MeshStandardMaterial({ color: 0x9aa4ae, metalness: 0.72, roughness: 0.28 });
  const ledMat = new THREE.MeshBasicMaterial({ color: 0xfff5dc });
  const doorMat = new THREE.MeshStandardMaterial({ color: 0x5c6875, metalness: 0.45, roughness: 0.38 });
  const emergencyMat = new THREE.MeshStandardMaterial({ color: 0xd63d30, roughness: 0.35 });

  // Outer floor spanning Coach 1 (Executive Chair, z: -2..10) + Gangway (-4..-2) + Coach 2 (Sleeper, z: -14..-4)
  const floor = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.2, 25), floorMat);
  floor.position.set(0, -0.1, -2);
  group.add(floor);

  const ceiling = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.16, 25), ceilMat);
  ceiling.position.set(0, 2.75, -2);
  group.add(ceiling);

  // Side walls with wide panoramic window cutouts (open sky/scenery visible outside!)
  for (const side of [-1, 1]) {
    const lowerWall = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.95, 25), wallMat);
    lowerWall.position.set(side * 1.56, 0.47, -2);
    group.add(lowerWall);

    const upperWall = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.45, 25), wallMat);
    upperWall.position.set(side * 1.56, 2.48, -2);
    group.add(upperWall);

    // Window mullions along coach length
    for (let z = -14; z <= 10; z += 2.6) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.16, 1.35, 0.22), wallMat);
      post.position.set(side * 1.56, 1.62, z);
      group.add(post);
    }

    // Overhead luggage racks along both sides
    const rack = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.06, 23), rackMat);
    rack.position.set(side * 1.18, 2.15, -2);
    group.add(rack);
  }

  // LED strip ceiling lighting
  const ledStrip = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.05, 22), ledMat);
  ledStrip.position.set(0, 2.66, -2);
  group.add(ledStrip);

  // Oscillating ceiling fans
  const fans: THREE.Group[] = [];
  for (const fz of [-10, -5, 1, 6]) {
    const pivot = new THREE.Group();
    pivot.position.set(0, 2.52, fz);
    for (let b = 0; b < 3; b++) {
      const blade = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.03, 0.1), rackMat);
      blade.rotation.y = (b / 3) * Math.PI * 2;
      pivot.add(blade);
    }
    group.add(pivot);
    fans.push(pivot);
  }

  // End bulkheads: boarding door + lavatory/toilet module + fire extinguisher & emergency panel
  const frontBulkhead = new THREE.Mesh(new THREE.BoxGeometry(3.2, 2.75, 0.16), wallMat);
  frontBulkhead.position.set(0, 1.37, 10.4);
  group.add(frontBulkhead);

  const rearToilet = new THREE.Mesh(new THREE.BoxGeometry(1.15, 2.65, 1.4), doorMat);
  rearToilet.position.set(-0.98, 1.32, -13.6);
  group.add(rearToilet);

  const extinguisher = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.52, 8), emergencyMat);
  extinguisher.position.set(1.22, 0.85, 9.8);
  group.add(extinguisher);

  // Digital route LED display board hanging above gangway
  const infoBoard = new THREE.Mesh(
    new THREE.BoxGeometry(1.35, 0.28, 0.08),
    new THREE.MeshBasicMaterial({ color: 0x0f172a }),
  );
  infoBoard.position.set(0, 2.38, -2.5);
  group.add(infoBoard);
  const infoGlow = new THREE.Mesh(
    new THREE.BoxGeometry(1.18, 0.1, 0.09),
    new THREE.MeshBasicMaterial({ color: 0xf4a22c }),
  );
  infoGlow.position.set(0, 2.38, -2.49);
  group.add(infoGlow);

  // Inter-coach articulated gangway floor threshold
  const gangwayFrame = new THREE.Mesh(new THREE.BoxGeometry(1.85, 2.3, 0.3), doorMat);
  gangwayFrame.position.set(0, 1.15, -2.8);
  gangwayFrame.visible = false;
  group.add(gangwayFrame);

  // Populate Coach A1 Executive Chair seats (z: 0 to 8.5)
  const seatMeshes = new Map<string, THREE.Mesh[]>();
  const chairRows = 5;
  for (let r = 0; r < chairRows; r++) {
    const z = 8.0 - r * 1.9;
    for (const side of [-1, 1] as const) {
      const seatGroup = new THREE.Group();
      const cushion = new THREE.Mesh(new THREE.BoxGeometry(0.82, 0.18, 0.62), seatMat);
      cushion.position.set(0, 0.48, 0);
      const backrest = new THREE.Mesh(new THREE.BoxGeometry(0.82, 0.78, 0.14), seatMat);
      backrest.position.set(0, 0.88, -0.26);
      seatGroup.add(cushion, backrest);
      seatGroup.position.set(side * 0.98, 0, z);
      group.add(seatGroup);
      const seatKey = `A1-${r + 1}${side === -1 ? 'A' : 'C'}`;
      seatMeshes.set(seatKey, [cushion, backrest]);
    }
  }

  // Populate Coach B1 Sleeper Berths (lower + upper bunks along z: -12 to -4.5)
  for (let r = 0; r < 3; r++) {
    const z = -5.2 - r * 2.5;
    for (const side of [-1, 1] as const) {
      const lowerBerth = new THREE.Mesh(new THREE.BoxGeometry(0.88, 0.18, 1.95), berthMat);
      lowerBerth.position.set(side * 0.96, 0.52, z);
      const upperBerth = new THREE.Mesh(new THREE.BoxGeometry(0.88, 0.14, 1.95), berthMat);
      upperBerth.position.set(side * 0.96, 1.62, z);
      group.add(lowerBerth, upperBerth);
    }
  }

  // Subtle warm interior light
  const interiorLight = new THREE.PointLight(0xfff1d4, 2.8, 22);
  interiorLight.position.set(0, 2.2, 2);
  group.add(interiorLight);

  // Use coaches param to prevent unused warning if caller passes custom catalog
  void coaches;

  const update = (time: number, reservedSeatId: string | null) => {
    for (const f of fans) f.rotation.y = time * 4.8;
    for (const [key, meshes] of seatMeshes.entries()) {
      const isTarget = reservedSeatId !== null && key === reservedSeatId.replace(/[BD]$/, (m) => (m === 'B' ? 'A' : 'C'));
      meshes.forEach((m) => {
        m.material = isTarget ? reservedMat : seatMat;
      });
    }
  };

  return { group, update };
}

/**
 * Articulated 3D human passenger character for Third-Person exploration view.
 */
export function buildHumanCharacter(coatColor = 0x2563eb): HumanCharacterVisual {
  const group = new THREE.Group();
  const skinMat = new THREE.MeshStandardMaterial({ color: 0xe6b89c, roughness: 0.78 });
  const coatMat = new THREE.MeshStandardMaterial({ color: coatColor, roughness: 0.75 });
  const pantMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.85 });

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.18, 10, 10), skinMat);
  head.position.y = 1.62;
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.62, 0.24), coatMat);
  torso.position.y = 1.15;

  const armL = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.52, 0.14), coatMat);
  armL.position.set(-0.3, 1.12, 0);
  const armR = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.52, 0.14), coatMat);
  armR.position.set(0.3, 1.12, 0);

  const legL = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.72, 0.16), pantMat);
  legL.position.set(-0.12, 0.42, 0);
  const legR = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.72, 0.16), pantMat);
  legR.position.set(0.12, 0.42, 0);

  group.add(head, torso, armL, armR, legL, legR);

  const update = (isMoving: boolean, isRunning: boolean, phase: number) => {
    const amp = isMoving ? (isRunning ? 0.65 : 0.38) : 0;
    legL.rotation.x = Math.sin(phase) * amp;
    legR.rotation.x = -Math.sin(phase) * amp;
    armL.rotation.x = -Math.sin(phase) * amp * 0.8;
    armR.rotation.x = Math.sin(phase) * amp * 0.8;
  };

  return { group, update };
}
