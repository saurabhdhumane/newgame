import * as THREE from 'three';
import type { TrainSpec } from '../shared/types';
import type { TextureBundle } from './ProceduralTextures';

export interface TrainVisual {
  root: THREE.Group;
  cars: THREE.Group[];
  wheels: THREE.Mesh[];
  boostGlowMeshes: THREE.Mesh[];
  brakeLightMeshes: THREE.Mesh[];
  headlightBeam: THREE.SpotLight | null;
  updateEffects: (wheelRotation: number, isBoosting: boolean, isBraking: boolean, inTunnel: boolean, headlightsOn?: boolean) => void;
}

const CAR_WIDTH = 3.15;
const CAR_HEIGHT = 3.05;
const CAR_BODY_BASE_Y = 1.1;
const LEAD_LENGTH = 13.5;
const COACH_LENGTH = 11.4;
const CAR_GAP = 0.72;

function createWheelset(wheelMat: THREE.Material, axleMat: THREE.Material): { group: THREE.Group; wheels: THREE.Mesh[] } {
  const g = new THREE.Group();
  const axle = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 1.85, 8), axleMat);
  axle.rotation.z = Math.PI / 2;
  g.add(axle);

  const wGeo = new THREE.CylinderGeometry(0.52, 0.52, 0.24, 16);
  wGeo.rotateZ(Math.PI / 2);

  const left = new THREE.Mesh(wGeo, wheelMat);
  left.position.x = -0.78;
  const right = new THREE.Mesh(wGeo, wheelMat);
  right.position.x = 0.78;

  // Subtle spoke indicator stripe so wheel spin is unmistakably visible
  const hubGeo = new THREE.BoxGeometry(0.28, 0.14, 0.68);
  const hubMat = new THREE.MeshStandardMaterial({ color: 0x717d8a, metalness: 0.7, roughness: 0.3 });
  const hubL = new THREE.Mesh(hubGeo, hubMat);
  left.add(hubL);
  const hubR = new THREE.Mesh(hubGeo, hubMat);
  right.add(hubR);

  g.add(left, right);
  return { group: g, wheels: [left, right] };
}

function createBogie(frameMat: THREE.Material, wheelMat: THREE.Material, axleMat: THREE.Material): { group: THREE.Group; wheels: THREE.Mesh[] } {
  const bogie = new THREE.Group();
  const frame = new THREE.Mesh(new THREE.BoxGeometry(2.15, 0.42, 2.8), frameMat);
  frame.position.y = 0.68;
  bogie.add(frame);

  const front = createWheelset(wheelMat, axleMat);
  front.group.position.set(0, 0.52, -0.92);
  const rear = createWheelset(wheelMat, axleMat);
  rear.group.position.set(0, 0.52, 0.92);
  bogie.add(front.group, rear.group);

  return { group: bogie, wheels: [...front.wheels, ...rear.wheels] };
}

function createRoundedBodyGeo(length: number, width: number, height: number): THREE.ExtrudeGeometry {
  const hw = width / 2;
  const shape = new THREE.Shape();
  shape.moveTo(-hw + 0.25, 0);
  shape.lineTo(hw - 0.25, 0);
  shape.quadraticCurveTo(hw, 0, hw, 0.35);
  shape.lineTo(hw, height - 0.68);
  shape.quadraticCurveTo(hw, height, hw - 0.68, height);
  shape.lineTo(-hw + 0.68, height);
  shape.quadraticCurveTo(-hw, height, -hw, height - 0.68);
  shape.lineTo(-hw, 0.35);
  shape.quadraticCurveTo(-hw, 0, -hw + 0.25, 0);

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: length,
    bevelEnabled: true,
    bevelThickness: 0.14,
    bevelSize: 0.08,
    bevelSegments: 2,
  });
  geo.center();
  return geo;
}

function createBulletNoseGeo(width: number, height: number, noseLength: number): THREE.BufferGeometry {
  // Multi-section lofted aerodynamic bullet nose pointing toward -Z
  const slices = 9;
  const ringSegs = 12;
  const positions: number[] = [];
  const indices: number[] = [];

  for (let s = 0; s <= slices; s++) {
    const t = s / slices; // 0 = rear bulkhead flush with cab, 1 = nose tip
    const z = -t * noseLength;
    const wScale = Math.pow(1 - t * t, 0.52);
    const hScale = Math.pow(1 - t, 0.56);
    const hw = (width * 0.5) * wScale;
    const hh = height * hScale;
    const bottomDrop = t * 0.18;

    for (let r = 0; r <= ringSegs; r++) {
      const a = (r / ringSegs) * Math.PI * 2;
      const cos = Math.cos(a);
      const sin = Math.sin(a);
      // Flatten underside nicely for realistic rail aerodynamics
      const x = cos * hw;
      const y = sin >= 0 ? sin * hh * 0.68 + hh * 0.28 : Math.max(-hh * 0.12, sin * 0.35) + bottomDrop * 0.2;
      positions.push(x, y, z);
    }
  }

  const stride = ringSegs + 1;
  for (let s = 0; s < slices; s++) {
    for (let r = 0; r < ringSegs; r++) {
      const a = s * stride + r;
      const b = a + 1;
      const c = (s + 1) * stride + r;
      const d = c + 1;
      indices.push(a, c, b);
      indices.push(b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

export function buildTrainVisual(
  spec: TrainSpec,
  textures: TextureBundle,
  isPlayer: boolean,
): TrainVisual {
  const root = new THREE.Group();
  const cars: THREE.Group[] = [];
  const wheels: THREE.Mesh[] = [];
  const boostGlowMeshes: THREE.Mesh[] = [];
  const brakeLightMeshes: THREE.Mesh[] = [];

  const primaryMat = new THREE.MeshPhysicalMaterial({
    color: spec.livery.primary,
    metalness: 0.42,
    roughness: 0.24,
    clearcoat: 0.85,
    clearcoatRoughness: 0.14,
  });
  const secondaryMat = new THREE.MeshPhysicalMaterial({
    color: spec.livery.secondary,
    metalness: 0.35,
    roughness: 0.28,
    clearcoat: 0.72,
    clearcoatRoughness: 0.18,
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: spec.livery.accent,
    metalness: 0.45,
    roughness: 0.3,
  });
  const roofMat = new THREE.MeshStandardMaterial({
    color: spec.livery.roof,
    metalness: 0.5,
    roughness: 0.42,
  });
  const skirtMat = new THREE.MeshStandardMaterial({
    color: spec.livery.undercarriage,
    metalness: 0.55,
    roughness: 0.55,
  });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x0f1926,
    metalness: 0.15,
    roughness: 0.08,
    clearcoat: 1.0,
    reflectivity: 0.95,
  });
  const wheelMat = new THREE.MeshStandardMaterial({
    color: 0x9aa4ae,
    metalness: 0.9,
    roughness: 0.26,
  });
  const axleMat = new THREE.MeshStandardMaterial({
    color: 0x2a3038,
    metalness: 0.7,
    roughness: 0.5,
  });
  const windowBandMat = new THREE.MeshStandardMaterial({
    map: textures.windowStripMap,
    transparent: true,
    roughness: 0.18,
    metalness: 0.65,
  });

  // Helper to add a full articulated car (carIdx 0 = lead locomotive)
  const carLengths = [LEAD_LENGTH, COACH_LENGTH, COACH_LENGTH];
  for (let c = 0; c < carLengths.length; c++) {
    const car = new THREE.Group();
    const len = carLengths[c];
    const isLead = c === 0;
    const isTail = c === carLengths.length - 1;

    // Aerodynamic lower chassis skirt
    const skirt = new THREE.Mesh(
      new THREE.BoxGeometry(CAR_WIDTH - 0.16, 0.72, len - (isLead ? 1.5 : 0.2)),
      skirtMat,
    );
    skirt.position.set(0, 1.05, isLead ? 0.75 : 0);
    skirt.castShadow = true;
    car.add(skirt);

    // Main sculpted car body
    const body = new THREE.Mesh(
      createRoundedBodyGeo(len, CAR_WIDTH, CAR_HEIGHT),
      primaryMat,
    );
    body.position.set(0, CAR_BODY_BASE_Y + CAR_HEIGHT * 0.5, 0);
    body.castShadow = true;
    body.receiveShadow = true;
    car.add(body);

    // Signature horizontal livery racing stripes along both flanks
    const stripeMain = new THREE.Mesh(new THREE.BoxGeometry(CAR_WIDTH + 0.19, 0.44, len - 0.1), secondaryMat);
    stripeMain.position.set(0, 2.02, 0);
    car.add(stripeMain);

    const stripeThin = new THREE.Mesh(new THREE.BoxGeometry(CAR_WIDTH + 0.2, 0.14, len - 0.2), accentMat);
    stripeThin.position.set(0, 2.34, 0);
    car.add(stripeThin);

    // Roof crown & HVAC pods
    const roofCap = new THREE.Mesh(new THREE.BoxGeometry(CAR_WIDTH - 0.78, 0.22, len - 0.4), roofMat);
    roofCap.position.set(0, CAR_BODY_BASE_Y + CAR_HEIGHT + 0.12, 0);
    car.add(roofCap);

    for (const zOff of [-len * 0.22, len * 0.22]) {
      const hvac = new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.28, 2.1), roofMat);
      hvac.position.set(0, CAR_BODY_BASE_Y + CAR_HEIGHT + 0.28, zOff);
      car.add(hvac);
    }

    // Window bands on both sides
    for (const side of [-1, 1]) {
      const winPlane = new THREE.Mesh(new THREE.PlaneGeometry(len - 1.2, 1.85), windowBandMat);
      winPlane.position.set(side * (CAR_WIDTH * 0.5 + 0.095), 2.86, 0);
      winPlane.rotation.y = side === 1 ? Math.PI / 2 : -Math.PI / 2;
      car.add(winPlane);

      // Passenger sliding doors with recessed frames & vertical grab handrails
      const doorMat = new THREE.MeshStandardMaterial({ color: spec.livery.secondary, metalness: 0.45, roughness: 0.32 });
      const railHandleMat = new THREE.MeshStandardMaterial({ color: 0xd9e2ec, metalness: 0.9, roughness: 0.2 });
      for (const dz of [-len * 0.34, len * 0.34]) {
        const door = new THREE.Mesh(new THREE.BoxGeometry(0.06, 2.05, 1.05), doorMat);
        door.position.set(side * (CAR_WIDTH * 0.5 + 0.08), 2.18, dz);
        car.add(door);
        const doorGlass = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.72, 0.48), glassMat);
        doorGlass.position.set(side * (CAR_WIDTH * 0.5 + 0.09), 2.68, dz);
        car.add(doorGlass);
        const handrail = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.95, 6), railHandleMat);
        handrail.position.set(side * (CAR_WIDTH * 0.5 + 0.14), 1.95, dz + (dz < 0 ? 0.62 : -0.62));
        car.add(handrail);
      }
    }

    // Underbody air compressor tanks & inverter bays
    const tankGeo = new THREE.CylinderGeometry(0.28, 0.28, 1.6, 10);
    tankGeo.rotateX(Math.PI / 2);
    for (const tx of [-0.95, 0.95]) {
      const tank = new THREE.Mesh(tankGeo, skirtMat);
      tank.position.set(tx, 0.88, 0);
      car.add(tank);
    }
    const inverterBox = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.42, 2.4), skirtMat);
    inverterBox.position.set(0, 0.82, 0);
    car.add(inverterBox);

    // Articulated accordion gangway bellows + heavy steel automatic coupler between cars
    if (!isTail) {
      const bellows = new THREE.Mesh(
        new THREE.BoxGeometry(CAR_WIDTH * 0.72, CAR_HEIGHT * 0.82, CAR_GAP + 0.3),
        skirtMat,
      );
      bellows.position.set(0, CAR_BODY_BASE_Y + CAR_HEIGHT * 0.46, len * 0.5 + CAR_GAP * 0.5);
      car.add(bellows);
      const coupler = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.28, CAR_GAP + 0.8), axleMat);
      coupler.position.set(0, 0.96, len * 0.5 + CAR_GAP * 0.5);
      car.add(coupler);
    }

    // Dual bogies with rotating wheelsets
    for (const bz of [-len * 0.31, len * 0.31]) {
      const bogie = createBogie(skirtMat, wheelMat, axleMat);
      bogie.group.position.set(0, 0, bz);
      car.add(bogie.group);
      wheels.push(...bogie.wheels);
    }

    // LEAD LOCOMOTIVE DETAILS (pointing toward -Z)
    if (isLead) {
      const nose = new THREE.Mesh(createBulletNoseGeo(CAR_WIDTH + 0.06, CAR_HEIGHT - 0.1, 4.9), primaryMat);
      nose.position.set(0, CAR_BODY_BASE_Y + 0.18, -len * 0.5 + 0.2);
      nose.castShadow = true;
      car.add(nose);

      // Swept racing stripe over nose
      const noseStripe = new THREE.Mesh(new THREE.BoxGeometry(CAR_WIDTH * 0.78, 0.26, 3.8), secondaryMat);
      noseStripe.position.set(0, 2.02, -len * 0.5 - 1.15);
      noseStripe.rotation.x = 0.22;
      car.add(noseStripe);

      // Panoramic tinted cockpit windshield
      const windshield = new THREE.Mesh(new THREE.BoxGeometry(CAR_WIDTH * 0.74, 0.96, 2.25), glassMat);
      windshield.position.set(0, 3.35, -len * 0.5 - 0.35);
      windshield.rotation.x = 0.52;
      car.add(windshield);

      // Recessed dual glowing LED headlights
      const hlMat = new THREE.MeshBasicMaterial({ color: 0xfff8e6 });
      for (const side of [-1, 1]) {
        const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.22, 0.25), hlMat);
        lamp.position.set(side * 0.95, 2.15, -len * 0.5 - 2.15);
        car.add(lamp);
      }

      // Roof electric pantograph reaching toward the catenary wire
      const pantoGroup = new THREE.Group();
      pantoGroup.position.set(0, CAR_BODY_BASE_Y + CAR_HEIGHT + 0.25, len * 0.18);
      const pantoBase = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.16, 1.3), skirtMat);
      pantoGroup.add(pantoBase);
      const armMat = new THREE.MeshStandardMaterial({ color: 0xd0d6dc, metalness: 0.85, roughness: 0.28 });
      const lowerArm = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.1, 0.12), armMat);
      lowerArm.position.set(0, 0.55, 0.3);
      lowerArm.rotation.x = -0.5;
      pantoGroup.add(lowerArm);
      const upperArm = new THREE.Mesh(new THREE.BoxGeometry(0.1, 1.15, 0.1), armMat);
      upperArm.position.set(0, 1.25, 0.15);
      upperArm.rotation.x = 0.52;
      pantoGroup.add(upperArm);
      const collectorBar = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.08, 0.14), armMat);
      collectorBar.position.set(0, 1.72, -0.18);
      pantoGroup.add(collectorBar);
      car.add(pantoGroup);

      // Side aerodynamic mirrors
      for (const side of [-1, 1]) {
        const mirror = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.42, 0.28), accentMat);
        mirror.position.set(side * (CAR_WIDTH * 0.5 + 0.18), 3.15, -len * 0.5 + 1.1);
        car.add(mirror);
      }
    }

    // TAIL CAR DETAILS (visible in chase camera!)
    if (isTail) {
      const tailCone = new THREE.Mesh(createBulletNoseGeo(CAR_WIDTH + 0.04, CAR_HEIGHT - 0.15, 3.8), primaryMat);
      tailCone.rotation.y = Math.PI;
      tailCone.position.set(0, CAR_BODY_BASE_Y + 0.22, len * 0.5 - 0.2);
      tailCone.castShadow = true;
      car.add(tailCone);

      // Rear panoramic window
      const rearWin = new THREE.Mesh(new THREE.BoxGeometry(CAR_WIDTH * 0.66, 0.85, 1.5), glassMat);
      rearWin.position.set(0, 3.25, len * 0.5 + 0.28);
      rearWin.rotation.x = -0.45;
      car.add(rearWin);

      // Twin crisp LED tail/brake lights
      for (const side of [-1, 1]) {
        const brakeMat = new THREE.MeshBasicMaterial({ color: 0xcc2222 });
        const tl = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.2, 0.24), brakeMat);
        tl.position.set(side * 0.92, 2.08, len * 0.5 + 1.85);
        car.add(tl);
        brakeLightMeshes.push(tl);
      }

      // Boost exhaust diffuser glow bars
      for (const side of [-0.62, 0.62]) {
        const glowMat = new THREE.MeshBasicMaterial({
          color: 0xffaa33,
          transparent: true,
          opacity: 0.0,
        });
        const nozzle = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.34, 0.4, 12), skirtMat);
        nozzle.rotation.x = Math.PI / 2;
        nozzle.position.set(side, 1.25, len * 0.5 + 1.55);
        car.add(nozzle);

        const plume = new THREE.Mesh(new THREE.ConeGeometry(0.32, 3.6, 12), glowMat);
        plume.rotation.x = Math.PI / 2;
        plume.position.set(side, 1.25, len * 0.5 + 3.4);
        car.add(plume);
        boostGlowMeshes.push(plume);
      }
    }

    cars.push(car);
    root.add(car);
  }

  // Real dynamic headlight beam on player train (dramatic in tunnels!)
  let headlightBeam: THREE.SpotLight | null = null;
  if (isPlayer) {
    headlightBeam = new THREE.SpotLight(0xfff1d4, 0, 140, Math.PI / 6.5, 0.55, 1.2);
    headlightBeam.position.set(0, 2.6, -LEAD_LENGTH * 0.5 - 2.4);
    headlightBeam.target.position.set(0, 1.0, -LEAD_LENGTH * 0.5 - 45);
    cars[0].add(headlightBeam);
    cars[0].add(headlightBeam.target);
  }

  const updateEffects = (
    wheelRotation: number,
    isBoosting: boolean,
    isBraking: boolean,
    inTunnel: boolean,
    headlightsOn = true,
  ) => {
    for (const w of wheels) {
      w.rotation.x = -wheelRotation;
    }
    for (const b of boostGlowMeshes) {
      const m = b.material as THREE.MeshBasicMaterial;
      m.opacity = isBoosting ? 0.72 + Math.random() * 0.25 : 0;
      const stretch = isBoosting ? 1.0 + Math.random() * 0.5 : 0.1;
      b.scale.set(1, stretch, 1);
      b.visible = isBoosting;
    }
    for (const tl of brakeLightMeshes) {
      const m = tl.material as THREE.MeshBasicMaterial;
      m.color.setHex(isBraking ? 0xff2a1a : 0x9c1e1e);
    }
    if (headlightBeam) {
      headlightBeam.intensity = !headlightsOn ? 0 : inTunnel ? 32 : 5;
    }
  };

  return {
    root,
    cars,
    wheels,
    boostGlowMeshes,
    brakeLightMeshes,
    headlightBeam,
    updateEffects,
  };
}

/** Spacing offsets (meters behind lead car center) along the spline for articulated placement. */
export const CAR_FOLLOW_OFFSETS = [
  0,
  (LEAD_LENGTH + COACH_LENGTH) * 0.5 + CAR_GAP,
  (LEAD_LENGTH + COACH_LENGTH) * 0.5 + CAR_GAP + COACH_LENGTH + CAR_GAP,
] as const;
