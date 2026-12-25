import * as THREE from 'three';
import { getLaneOffsetX } from '../shared/constants';
import type { CameraMode, RacerState } from '../shared/types';
import { getUpcomingJunction } from './RailNetwork';
import type { TrackSystem } from './TrackSystem';

export class CameraController {
  private currentPos = new THREE.Vector3(0, 12, 40);
  private currentLook = new THREE.Vector3(0, 3, -30);
  private currentFov = 58;
  private initialized = false;
  private orbitTime = 0;

  public reset(): void {
    this.initialized = false;
  }

  public updateMenuOrbit(camera: THREE.PerspectiveCamera, track: TrackSystem, dt: number): void {
    this.orbitTime += dt;
    const smp = track.sampleTrack(14);
    const sway = Math.sin(this.orbitTime * 0.22);

    const desiredPos = smp.position
      .clone()
      .addScaledVector(smp.right, 19 + sway * 7.5)
      .addScaledVector(smp.tangent, 16 + Math.cos(this.orbitTime * 0.16) * 5)
      .add(new THREE.Vector3(0, 6.2 + Math.sin(this.orbitTime * 0.28) * 1.1, 0));

    const desiredLook = smp.position
      .clone()
      .addScaledVector(smp.right, -1.5)
      .addScaledVector(smp.tangent, -24)
      .add(new THREE.Vector3(0, 3.1, 0));

    if (!this.initialized) {
      this.currentPos.copy(desiredPos);
      this.currentLook.copy(desiredLook);
      this.initialized = true;
    } else {
      this.currentPos.lerp(desiredPos, 1 - Math.exp(-dt * 2.2));
      this.currentLook.lerp(desiredLook, 1 - Math.exp(-dt * 2.6));
    }
    camera.position.copy(this.currentPos);
    camera.lookAt(this.currentLook);
    camera.fov = 50;
    camera.updateProjectionMatrix();
  }

  public updateRaceCamera(
    camera: THREE.PerspectiveCamera,
    track: TrackSystem,
    player: RacerState,
    mode: CameraMode,
    raceTime: number,
    dt: number,
  ): void {
    const smp = track.sampleTrack(player.distance);
    const lat = getLaneOffsetX(player.lanePosition);
    const trainPos = smp.position.clone().addScaledVector(smp.right, lat);

    const speedRatio = Math.min(1.25, player.speed / Math.max(1, player.trainSpec.stats.maxSpeed));
    const inTunnel = player.zone === 'tunnel';
    const onBridge = player.zone === 'bridge';
    const atStation = player.zone === 'station';
    const nearJunction = getUpcomingJunction(player.distance, 180) !== null;
    const curveFactor = Math.min(1, Math.abs(player.curvature) * 70);

    // Contextual smart distance boost (zooms out gracefully on speed, turns, junctions & bridges)
    const contextZoom =
      (nearJunction ? 6 : 0) +
      curveFactor * 5 +
      (onBridge ? 4 : 0) +
      (atStation ? 2.5 : 0);

    let targetPos = new THREE.Vector3();
    let targetLook = new THREE.Vector3();
    let targetFov = 58 + speedRatio * 9 + (player.isBoosting ? 10 : 0);
    let smoothPos = 7.5;
    let smoothLook = 11.0;

    if (mode === 'close') {
      const backDist = inTunnel ? 32 : 41 + speedRatio * 4 + (nearJunction ? 3 : 0);
      const height = inTunnel ? 5.3 : 7.3 + speedRatio * 0.6;
      targetPos = trainPos
        .clone()
        .addScaledVector(smp.tangent, -backDist)
        .addScaledVector(smp.up, height)
        .addScaledVector(smp.right, -player.rollAngle * 14);
      targetLook = trainPos.clone().addScaledVector(smp.tangent, 24).addScaledVector(smp.up, 2.7);
      smoothPos = 8.2;
      smoothLook = 12.0;
    } else if (mode === 'wide') {
      const backDist = inTunnel ? 34 : 52 + speedRatio * 14 + contextZoom;
      const height = inTunnel ? 5.6 : 11.5 + speedRatio * 3.8 + (nearJunction ? 3.5 : 0);
      const lateralOffset = Math.sin(raceTime * 0.35) * 4.5 + (onBridge ? 6 : 0);
      targetPos = trainPos
        .clone()
        .addScaledVector(smp.tangent, -backDist)
        .addScaledVector(smp.up, height)
        .addScaledVector(smp.right, lateralOffset);
      targetLook = trainPos.clone().addScaledVector(smp.tangent, 30).addScaledVector(smp.up, 2.4);
      targetFov = 54 + speedRatio * 11 + (player.isBoosting ? 10 : 0);
      smoothPos = 5.4;
      smoothLook = 8.5;
    } else if (mode === 'cabin') {
      // Driver eye position inside the cockpit looking straight through the windshield
      const vibY = Math.sin(raceTime * 28) * 0.012 * player.suspensionBounce;
      const vibX = Math.cos(raceTime * 19) * 0.009 * player.suspensionBounce;
      targetPos = trainPos
        .clone()
        .addScaledVector(smp.tangent, 4.9)
        .addScaledVector(smp.up, 3.62 + vibY)
        .addScaledVector(smp.right, vibX);
      targetLook = trainPos
        .clone()
        .addScaledVector(smp.tangent, 88)
        .addScaledVector(smp.up, 2.65);
      targetFov = 62 + speedRatio * 8 + (player.isBoosting ? 9 : 0);
      smoothPos = 20;
      smoothLook = 20;
    } else if (mode === 'front') {
      targetPos = trainPos
        .clone()
        .addScaledVector(smp.tangent, 11.4)
        .addScaledVector(smp.up, 1.85);
      targetLook = trainPos
        .clone()
        .addScaledVector(smp.tangent, 62)
        .addScaledVector(smp.up, 1.65);
      targetFov = 66 + speedRatio * 10 + (player.isBoosting ? 9 : 0);
      smoothPos = 24;
      smoothLook = 24;
    } else if (mode === 'side') {
      const sideSign = player.lanePosition >= 2 ? -1 : 1;
      const dist = inTunnel ? 6.2 : 21 + speedRatio * 3.5;
      targetPos = trainPos
        .clone()
        .addScaledVector(smp.right, sideSign * dist)
        .addScaledVector(smp.tangent, -5)
        .addScaledVector(smp.up, inTunnel ? 4.4 : 5.6);
      targetLook = trainPos.clone().addScaledVector(smp.tangent, -6).addScaledVector(smp.up, 2.5);
      targetFov = 54 + (player.isBoosting ? 6 : 0);
      smoothPos = 6.2;
      smoothLook = 9.0;
    } else {
      // Elevated overview: clearly shows track splits, upcoming junctions, signals & road crossings!
      const backDist = inTunnel ? 32 : 48 + speedRatio * 8;
      const height = inTunnel ? 6.0 : 28 + (nearJunction ? 8 : 0);
      targetPos = trainPos
        .clone()
        .addScaledVector(smp.tangent, -backDist)
        .addScaledVector(smp.up, height)
        .addScaledVector(smp.right, 6);
      targetLook = trainPos.clone().addScaledVector(smp.tangent, 46).addScaledVector(smp.up, 1.5);
      targetFov = 52;
      smoothPos = 4.6;
      smoothLook = 7.2;
    }

    // Subtle boost micro-shake outside cabin
    if (player.isBoosting && mode !== 'cabin') {
      const mag = 0.08 * (inTunnel ? 0.5 : 1);
      targetPos.x += (Math.random() - 0.5) * mag;
      targetPos.y += (Math.random() - 0.5) * mag;
    }

    if (!this.initialized) {
      this.currentPos.copy(targetPos);
      this.currentLook.copy(targetLook);
      this.currentFov = targetFov;
      this.initialized = true;
    } else {
      const posAlpha = 1 - Math.exp(-dt * smoothPos);
      const lookAlpha = 1 - Math.exp(-dt * smoothLook);
      this.currentPos.lerp(targetPos, posAlpha);
      this.currentLook.lerp(targetLook, lookAlpha);
      this.currentFov += (targetFov - this.currentFov) * (1 - Math.exp(-dt * 5.5));
    }

    camera.position.copy(this.currentPos);
    camera.lookAt(this.currentLook);
    if (Math.abs(camera.fov - this.currentFov) > 0.05) {
      camera.fov = this.currentFov;
      camera.updateProjectionMatrix();
    }
  }

  public updateCrashCamera(
    camera: THREE.PerspectiveCamera,
    track: TrackSystem,
    player: RacerState,
    crashTime: number,
    dt: number,
  ): void {
    const smp = track.sampleTrack(player.distance);
    const lat = getLaneOffsetX(player.lanePosition);
    const center = smp.position.clone().addScaledVector(smp.right, lat).add(new THREE.Vector3(0, 2.2, 0));

    const angle = 0.7 + crashTime * 0.28;
    const radius = 34;
    const shake = Math.max(0, 1 - crashTime * 1.4) * 0.85;
    const targetPos = center
      .clone()
      .addScaledVector(smp.right, Math.sin(angle) * radius + (Math.random() - 0.5) * shake)
      .addScaledVector(smp.tangent, Math.cos(angle) * 28 + (Math.random() - 0.5) * shake)
      .add(new THREE.Vector3(0, 10.5, 0));

    this.currentPos.lerp(targetPos, 1 - Math.exp(-dt * 4.0));
    this.currentLook.lerp(center, 1 - Math.exp(-dt * 5.0));
    camera.position.copy(this.currentPos);
    camera.lookAt(this.currentLook);
    camera.fov = 52;
    camera.updateProjectionMatrix();
  }
}
