import * as THREE from 'three';
import type { RacerState } from '../shared/types';
import { msToKmh } from '../shared/constants';

export interface DriverCabin {
  group: THREE.Group;
  update: (racer: RacerState, time: number, visible: boolean) => void;
  dispose: () => void;
}

/**
 * First-person 3D locomotive driver's cabin mounted inside the lead car.
 * Includes contoured control desk, live canvas speedometer/brake pressure gauge,
 * animated throttle lever, cab-signal aspect indicator lamps, headlight indicator,
 * A-pillars, seat armrest, and animated windshield wipers.
 */
export function buildDriverCabin(): DriverCabin {
  const group = new THREE.Group();
  group.visible = false;

  const dashMat = new THREE.MeshStandardMaterial({ color: 0x1b2129, roughness: 0.55, metalness: 0.35 });
  const trimMat = new THREE.MeshStandardMaterial({ color: 0x303945, roughness: 0.42, metalness: 0.55 });
  const glassFrameMat = new THREE.MeshStandardMaterial({ color: 0x12161c, roughness: 0.5, metalness: 0.65 });
  const seatMat = new THREE.MeshStandardMaterial({ color: 0x262c34, roughness: 0.85, metalness: 0.1 });

  // Main angled dashboard console desk sitting across bottom of windshield view
  const desk = new THREE.Mesh(new THREE.BoxGeometry(2.72, 0.58, 1.05), dashMat);
  desk.position.set(0, -0.56, -1.12);
  desk.rotation.x = 0.24;
  group.add(desk);

  const upperHood = new THREE.Mesh(new THREE.BoxGeometry(2.68, 0.14, 0.52), trimMat);
  upperHood.position.set(0, -0.24, -1.48);
  group.add(upperHood);

  // Side windshield A-pillars framing the forward track view cleanly
  for (const side of [-1, 1]) {
    const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.11, 1.55, 0.14), glassFrameMat);
    pillar.position.set(side * 1.24, 0.25, -1.42);
    pillar.rotation.z = side * 0.12;
    pillar.rotation.x = -0.26;
    group.add(pillar);
  }
  const topHeader = new THREE.Mesh(new THREE.BoxGeometry(2.66, 0.18, 0.26), glassFrameMat);
  topHeader.position.set(0, 0.88, -1.18);
  group.add(topHeader);

  // Driver's seat side armrest in lower corner for authentic presence
  const armrest = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.14, 0.68), seatMat);
  armrest.position.set(-0.58, -0.68, -0.35);
  group.add(armrest);

  // Live canvas instrument cluster (Speedometer + Brake pipe pressure + Limit)
  const gaugeCanvas = document.createElement('canvas');
  gaugeCanvas.width = 512;
  gaugeCanvas.height = 192;
  const gCtx = gaugeCanvas.getContext('2d')!;
  const gaugeTex = new THREE.CanvasTexture(gaugeCanvas);
  gaugeTex.colorSpace = THREE.SRGBColorSpace;

  const gaugeScreen = new THREE.Mesh(
    new THREE.PlaneGeometry(0.92, 0.34),
    new THREE.MeshBasicMaterial({ map: gaugeTex }),
  );
  gaugeScreen.position.set(-0.08, -0.26, -1.15);
  gaugeScreen.rotation.x = -0.58;
  group.add(gaugeScreen);

  // Animated Throttle Lever on left side of desk
  const throttlePivot = new THREE.Group();
  throttlePivot.position.set(-0.78, -0.27, -1.04);
  const leverArm = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.032, 0.28, 8), trimMat);
  leverArm.position.set(0, 0.14, 0);
  const leverKnob = new THREE.Mesh(
    new THREE.BoxGeometry(0.16, 0.06, 0.07),
    new THREE.MeshStandardMaterial({ color: 0xf4a22c, roughness: 0.35, metalness: 0.25 }),
  );
  leverKnob.position.set(0, 0.28, 0);
  throttlePivot.add(leverArm, leverKnob);
  group.add(throttlePivot);

  // Horn lever & headlight indicator lamp on right side of console
  const hornBase = new THREE.Mesh(
    new THREE.CylinderGeometry(0.045, 0.05, 0.06, 12),
    new THREE.MeshStandardMaterial({ color: 0xd63d30, roughness: 0.3 }),
  );
  hornBase.position.set(0.66, -0.24, -1.04);
  group.add(hornBase);

  const lightsLampMat = new THREE.MeshBasicMaterial({ color: 0xfff3b0 });
  const lightsLamp = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.05, 0.05), lightsLampMat);
  lightsLamp.position.set(0.84, -0.25, -1.08);
  group.add(lightsLamp);

  // Cab Signal Display (4 real illuminated lamps reflecting upcoming block aspect!)
  const sigBox = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.1, 0.08), glassFrameMat);
  sigBox.position.set(0.56, -0.21, -1.32);
  sigBox.rotation.x = -0.35;
  group.add(sigBox);

  const makeCabLamp = (x: number) => {
    const mat = new THREE.MeshBasicMaterial({ color: 0x1a1f24 });
    const mesh = new THREE.Mesh(new THREE.SphereGeometry(0.025, 8, 8), mat);
    mesh.position.set(x, -0.21, -1.27);
    group.add(mesh);
    return mat;
  };
  const cabRed = makeCabLamp(0.47);
  const cabYellow = makeCabLamp(0.53);
  const cabDoubleYellow = makeCabLamp(0.59);
  const cabGreen = makeCabLamp(0.65);

  // Dual animated windshield wipers
  const wiperMat = new THREE.MeshBasicMaterial({ color: 0x0e1116 });
  const makeWiper = (x: number) => {
    const pivot = new THREE.Group();
    pivot.position.set(x, -0.22, -1.52);
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.72, 0.024), wiperMat);
    blade.position.set(0, 0.36, 0);
    pivot.add(blade);
    group.add(pivot);
    return pivot;
  };
  const wiperL = makeWiper(-0.56);
  const wiperR = makeWiper(0.32);

  let lastDraw = 0;

  const drawGauges = (racer: RacerState) => {
    const kmh = Math.round(msToKmh(racer.speed));
    gCtx.fillStyle = '#0c1117';
    gCtx.fillRect(0, 0, 512, 192);

    // Subtle divider border
    gCtx.strokeStyle = 'rgba(244,162,44,0.35)';
    gCtx.lineWidth = 3;
    gCtx.strokeRect(4, 4, 504, 184);

    // Digital speedometer
    gCtx.fillStyle = racer.isOverspeed ? '#ff594d' : racer.isBoosting ? '#ffc14d' : '#f1f5f9';
    gCtx.font = 'bold 94px monospace';
    gCtx.textAlign = 'left';
    gCtx.fillText(String(kmh).padStart(3, '0'), 28, 118);
    gCtx.font = 'bold 20px monospace';
    gCtx.fillStyle = '#8b98a6';
    gCtx.fillText('KM/H', 32, 152);

    // Speed limit box
    gCtx.fillStyle = racer.isOverspeed ? '#d63d30' : '#242f3b';
    gCtx.fillRect(236, 28, 112, 62);
    gCtx.fillStyle = '#f8fafc';
    gCtx.font = 'bold 34px monospace';
    gCtx.textAlign = 'center';
    gCtx.fillText(`${racer.speedLimitKmh}`, 292, 68);
    gCtx.font = '14px monospace';
    gCtx.fillStyle = '#b4bec9';
    gCtx.fillText('LIMIT', 292, 110);

    // Brake pipe pressure readout (BAR)
    gCtx.textAlign = 'left';
    gCtx.fillStyle = racer.brakePressureBar < 4.0 ? '#ff6b5f' : '#26e878';
    gCtx.font = 'bold 32px monospace';
    gCtx.fillText(`${racer.brakePressureBar.toFixed(1)}`, 378, 72);
    gCtx.font = '15px monospace';
    gCtx.fillStyle = '#8b98a6';
    gCtx.fillText('BAR PIPE', 378, 96);

    // Throttle & boost mini bar
    gCtx.fillStyle = '#1f2933';
    gCtx.fillRect(236, 134, 244, 22);
    gCtx.fillStyle = racer.isBoosting ? '#ffc14d' : '#f4a22c';
    gCtx.fillRect(236, 134, Math.round(2.44 * racer.boostEnergy), 22);

    gaugeTex.needsUpdate = true;
  };

  const update = (racer: RacerState, time: number, visible: boolean) => {
    group.visible = visible;
    if (!visible) return;

    // Throttle lever leans forward on throttle, pulls back on brake
    const targetLever = racer.isBraking ? 0.52 : -0.45 * racer.throttleNotch;
    throttlePivot.rotation.x += (targetLever - throttlePivot.rotation.x) * 0.2;

    // Headlight indicator
    lightsLampMat.color.setHex(racer.headlightsOn ? 0xfff3b0 : 0x262b30);

    // Live cab signal lamps
    const a = racer.upcomingSignalAspect;
    cabRed.color.setHex(a === 'red' ? 0xff2b20 : 0x241212);
    cabYellow.color.setHex(a === 'yellow' || a === 'double_yellow' ? 0xffbe2e : 0x242012);
    cabDoubleYellow.color.setHex(a === 'double_yellow' ? 0xffbe2e : 0x242012);
    cabGreen.color.setHex(a === 'green' ? 0x26e878 : 0x122418);

    // Gentle synchronized windshield wiper sweep
    const wipe = Math.sin(time * 2.2) * 0.52;
    wiperL.rotation.z = wipe;
    wiperR.rotation.z = wipe;

    // Throttle canvas repaint to ~12 Hz for rock-solid FPS
    if (time - lastDraw > 0.08) {
      lastDraw = time;
      drawGauges(racer);
    }
  };

  const dispose = () => {
    gaugeTex.dispose();
  };

  return { group, update, dispose };
}
