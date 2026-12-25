import * as THREE from 'three';
import type { CameraMode, RacerState } from '../shared/types';
import type { TrackSystem } from './TrackSystem';
import { getLaneOffsetX } from '../shared/constants';

export class CameraController {
  private currentPos = new THREE.Vector3(0, 12, 40);
  private currentLook = new THREE.Vector3(0, 3, -30);
  private currentFov = 60;
  private initialized = false;
  private orbitTime = 0;

  public reset(): void {
    this.initialized = false;
  }

  public updateMenuOrbit(camera: THREE.PerspectiveCamera, track: TrackSystem, dt: number): void {
    this.orbitTime += dt;
    // Frame the gleaming 4-train consist on the starting line with alpine valley & sky behind
    const smp = track.sampleTrack(12);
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

    let targetPos = new THREE.Vector3();
    let targetLook = new THREE.Vector3();
    let targetFov = 60 + speedRatio * 10 + (player.isBoosting ? 11 : 0);
    let smoothPos = 8.5;
    let smoothLook = 12.0;

    if (mode === 'chase') {
      // Positioned cleanly behind the 3-car articulated consist (~35m behind lead)
      const backDist = inTunnel ? 32 : 42 + speedRatio * 4.5;
      const height = inTunnel ? 5.6 : 7.8 + speedRatio * 0.9;
      targetPos = trainPos
        .clone()
        .addScaledVector(smp.tangent, -backDist)
        .addScaledVector(smp.up, height)
        .addScaledVector(smp.right, Math.sin(raceTime * 0.5) * 0.08);
      targetLook = trainPos
        .clone()
        .addScaledVector(smp.tangent, 22)
        .addScaledVector(smp.up, 2.8);
      smoothPos = 8.0;
      smoothLook = 11.5;
    } else if (mode === 'cabin') {
      targetPos = trainPos
        .clone()
        .addScaledVector(smp.tangent, 7.6)
        .addScaledVector(smp.up, 3.65);
      targetLook = trainPos
        .clone()
        .addScaledVector(smp.tangent, 65)
        .addScaledVector(smp.up, 2.5);
      targetFov = 64 + speedRatio * 9 + (player.isBoosting ? 10 : 0);
      smoothPos = 26;
      smoothLook = 26;
    } else if (mode === 'front') {
      targetPos = trainPos
        .clone()
        .addScaledVector(smp.tangent, 11.2)
        .addScaledVector(smp.up, 1.9);
      targetLook = trainPos
        .clone()
        .addScaledVector(smp.tangent, 58)
        .addScaledVector(smp.up, 1.7);
      targetFov = 68 + speedRatio * 10 + (player.isBoosting ? 10 : 0);
      smoothPos = 24;
      smoothLook = 24;
    } else if (mode === 'side') {
      const sideSign = player.lanePosition >= 2 ? -1 : 1;
      targetPos = trainPos
        .clone()
        .addScaledVector(smp.right, sideSign * 22)
        .addScaledVector(smp.tangent, -6)
        .addScaledVector(smp.up, 5.8);
      targetLook = trainPos
        .clone()
        .addScaledVector(smp.tangent, -8)
        .addScaledVector(smp.up, 2.6);
      targetFov = 54 + (player.isBoosting ? 6 : 0);
      smoothPos = 6.5;
      smoothLook = 9.0;
    } else {
      // Cinematic rotating broadcast perspective
      const phase = Math.floor(raceTime / 4.5) % 3;
      if (phase === 0) {
        // Sweeping front-quarter hero shot
        targetPos = trainPos
          .clone()
          .addScaledVector(smp.right, 16)
          .addScaledVector(smp.tangent, 24)
          .addScaledVector(smp.up, 7.5);
        targetLook = trainPos.clone().addScaledVector(smp.tangent, -6).addScaledVector(smp.up, 2.5);
      } else if (phase === 1) {
        // High aerial chase
        targetPos = trainPos
          .clone()
          .addScaledVector(smp.tangent, -36)
          .addScaledVector(smp.right, -14)
          .addScaledVector(smp.up, 18);
        targetLook = trainPos.clone().addScaledVector(smp.tangent, 12).addScaledVector(smp.up, 2.0);
      } else {
        // Low trackside fly-by chase
        targetPos = trainPos
          .clone()
          .addScaledVector(smp.right, -11)
          .addScaledVector(smp.tangent, -44)
          .addScaledVector(smp.up, 4.2);
        targetLook = trainPos.clone().addScaledVector(smp.tangent, 16).addScaledVector(smp.up, 2.6);
      }
      targetFov = 52 + (player.isBoosting ? 7 : 0);
      smoothPos = 4.2;
      smoothLook = 7.0;
    }

    // Gentle high-speed micro-shake only during turbo boost (kept comfortable)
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
}
