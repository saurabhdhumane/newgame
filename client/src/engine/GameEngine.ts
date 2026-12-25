import * as THREE from 'three';
import {
  AI_NAMES,
  CAMERA_LABELS,
  CAMERA_ORDER,
  GRAPHICS_PRESETS,
  MOUNTAIN_EXPRESS_OBSTACLES,
  TRACK_CONFIG,
  TRAIN_ROSTER,
  getLaneOffsetX,
  msToKmh,
} from '../shared/constants';
import type {
  CameraMode,
  CrashReport,
  GameModeId,
  GameSettings,
  HudCrossingInfo,
  HudJunctionInfo,
  HudSnapshot,
  HudStationInfo,
  InputState,
  JunctionState,
  MinimapPoint,
  RacePhase,
  RacerState,
  RoadCrossingState,
  SignalState,
  StationState,
  ZoneType,
} from '../shared/types';
import { AudioEngine } from './AudioEngine';
import { getBiomeAt } from './BiomeSystem';
import { buildDriverCabin, type DriverCabin } from './CabinBuilder';
import { CameraController } from './CameraController';
import { EnvironmentBuilder } from './EnvironmentBuilder';
import { createInitialRacers, stepPhysics } from './Physics';
import { createTextureBundle, type TextureBundle } from './ProceduralTextures';
import {
  createInitialCrossingStates,
  createInitialJunctionStates,
  createInitialStationStates,
  evaluateBlockSignals,
  getActiveLanesAt,
  getAvailableDirections,
  getUpcomingCrossing,
  getUpcomingJunction,
  getUpcomingStation,
} from './RailNetwork';
import { TrackSystem } from './TrackSystem';
import { CAR_FOLLOW_OFFSETS, buildTrainVisual, type TrainVisual } from './TrainBuilder';
import { WeatherSystem } from './WeatherSystem';

interface Particle {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  life: number;
  maxLife: number;
}

export class GameEngine {
  private readonly container: HTMLElement;
  private readonly onHudUpdate: (snapshot: HudSnapshot) => void;
  private renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly camera: THREE.PerspectiveCamera;
  private readonly cabin: DriverCabin;
  private readonly textures: TextureBundle;
  private track: TrackSystem;
  private env: EnvironmentBuilder;
  private weatherSys: WeatherSystem;
  private readonly cameraCtrl = new CameraController();
  private readonly audio: AudioEngine;

  private settings: GameSettings;
  private phase: RacePhase = 'menu';
  private mode: GameModeId = 'singleplayer';
  private cameraMode: CameraMode = 'close';
  private racers: RacerState[] = [];
  private junctions: Record<string, JunctionState> = createInitialJunctionStates();
  private stations: Record<string, StationState> = createInitialStationStates();
  private crossings: Record<string, RoadCrossingState> = createInitialCrossingStates();
  private latestSignals: SignalState[] = [];
  private activeCrashReport: CrashReport | null = null;

  private trainVisuals = new Map<string, TrainVisual>();
  private sparks: Particle[] = [];
  private smoke: Particle[] = [];
  private particleGroup = new THREE.Group();

  private rafId: number | null = null;
  private lastTimestamp = 0;
  private accumulator = 0;
  private raceTime = 0;
  private countdownTimer = 3.2;
  private lastCountdownInt = 4;
  private hudEmitTimer = 0;
  private fpsSamples = 0;
  private fpsAccum = 0;
  private currentFps = 60;
  private beaconPulseTime = 0;
  private lastPlayerZone: ZoneType = 'normal';
  private callout: { text: string; tone: 'neutral' | 'accent' | 'warning'; ttl: number } | null = null;
  private lastPlayerRank = 1;
  private resizeObserver: ResizeObserver;

  private keysDown = new Set<string>();
  private touchInput: Partial<InputState> = {};
  private queuedLeft = false;
  private queuedRight = false;
  private hornQueued = false;
  private lightsToggleQueued = false;

  constructor(
    container: HTMLElement,
    initialSettings: GameSettings,
    onHudUpdate: (snapshot: HudSnapshot) => void,
  ) {
    this.container = container;
    this.settings = initialSettings;
    this.onHudUpdate = onHudUpdate;
    this.audio = new AudioEngine(initialSettings.audio);

    const preset = GRAPHICS_PRESETS[initialSettings.graphics];
    this.renderer = new THREE.WebGLRenderer({
      antialias: preset.antialias,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, preset.maxPixelRatio));
    this.renderer.setSize(container.clientWidth || window.innerWidth, container.clientHeight || window.innerHeight);
    this.renderer.shadowMap.enabled = preset.shadows;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    container.appendChild(this.renderer.domElement);

    const aspect = (container.clientWidth || window.innerWidth) / Math.max(1, container.clientHeight || window.innerHeight);
    this.camera = new THREE.PerspectiveCamera(58, aspect, 0.25, 2200);
    this.cabin = buildDriverCabin();
    this.camera.add(this.cabin.group);
    this.scene.add(this.camera);

    this.textures = createTextureBundle();
    this.track = new TrackSystem(this.textures);
    this.scene.add(this.track.group);

    this.env = new EnvironmentBuilder(this.track, this.textures, initialSettings.graphics);
    this.scene.add(this.env.group);

    this.weatherSys = new WeatherSystem(
      this.scene,
      this.renderer,
      this.env.sunLight,
      this.env.hemiLight,
      initialSettings.graphics,
    );
    this.weatherSys.apply(initialSettings.weather, initialSettings.timeOfDay, initialSettings.graphics);
    this.track.setWetSurface(this.weatherSys.isWet());

    this.scene.add(this.particleGroup);
    this.initParticlePools();

    this.setupRacers('singleplayer');
    this.syncTrainMeshes();

    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(container);
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('blur', this.handleBlur);

    this.lastTimestamp = performance.now();
    this.emitHudSnapshot();
    this.loop(this.lastTimestamp);
  }

  public getMinimapPoints(): MinimapPoint[] {
    return this.track.minimapPoints;
  }

  private initParticlePools(): void {
    const sparkGeo = new THREE.BoxGeometry(0.18, 0.18, 0.78);
    const sparkMat = new THREE.MeshBasicMaterial({ color: 0xffc14d });
    for (let i = 0; i < 64; i++) {
      const mesh = new THREE.Mesh(sparkGeo, sparkMat);
      mesh.visible = false;
      this.particleGroup.add(mesh);
      this.sparks.push({ mesh, vel: new THREE.Vector3(), life: 0, maxLife: 0.45 });
    }

    const smokeGeo = new THREE.DodecahedronGeometry(1.1, 0);
    const smokeMat = new THREE.MeshStandardMaterial({
      color: 0x3b4046,
      roughness: 0.98,
      transparent: true,
      opacity: 0.65,
    });
    for (let i = 0; i < 36; i++) {
      const mesh = new THREE.Mesh(smokeGeo, smokeMat);
      mesh.visible = false;
      this.particleGroup.add(mesh);
      this.smoke.push({ mesh, vel: new THREE.Vector3(), life: 0, maxLife: 1.8 });
    }
  }

  private spawnSparks(worldPos: THREE.Vector3, count = 8): void {
    let n = 0;
    for (const p of this.sparks) {
      if (p.life > 0) continue;
      p.mesh.position.copy(worldPos);
      p.vel.set((Math.random() - 0.5) * 18, 3 + Math.random() * 10, (Math.random() - 0.5) * 18);
      p.maxLife = 0.3 + Math.random() * 0.3;
      p.life = p.maxLife;
      p.mesh.visible = true;
      if (++n >= count) break;
    }
  }

  private spawnSmoke(worldPos: THREE.Vector3, count = 2): void {
    let n = 0;
    for (const p of this.smoke) {
      if (p.life > 0) continue;
      p.mesh.position.copy(worldPos).add(new THREE.Vector3((Math.random() - 0.5) * 2, 0.8, (Math.random() - 0.5) * 2));
      p.vel.set((Math.random() - 0.5) * 2.4, 3.6 + Math.random() * 3.2, (Math.random() - 0.5) * 2.4);
      p.maxLife = 1.4 + Math.random() * 0.9;
      p.life = p.maxLife;
      p.mesh.visible = true;
      p.mesh.scale.setScalar(0.6);
      if (++n >= count) break;
    }
  }

  private updateParticles(dt: number): void {
    for (const p of this.sparks) {
      if (p.life <= 0) continue;
      p.life -= dt;
      if (p.life <= 0) {
        p.mesh.visible = false;
        continue;
      }
      p.vel.y -= 24 * dt;
      p.mesh.position.addScaledVector(p.vel, dt);
      p.mesh.scale.setScalar(p.life / p.maxLife);
    }
    for (const p of this.smoke) {
      if (p.life <= 0) continue;
      p.life -= dt;
      if (p.life <= 0) {
        p.mesh.visible = false;
        continue;
      }
      p.mesh.position.addScaledVector(p.vel, dt);
      const t = 1 - p.life / p.maxLife;
      p.mesh.scale.setScalar(0.6 + t * 2.8);
    }
  }

  private clearTrainMeshes(): void {
    for (const vis of this.trainVisuals.values()) this.scene.remove(vis.root);
    this.trainVisuals.clear();
  }

  private setupRacers(mode: GameModeId): void {
    this.mode = mode;
    this.clearTrainMeshes();
    const playerTrain = TRAIN_ROSTER.find((t) => t.id === this.settings.selectedTrainId) ?? TRAIN_ROSTER[0];
    this.racers = createInitialRacers(this.settings.playerName, playerTrain, TRAIN_ROSTER, AI_NAMES, mode);
    this.junctions = createInitialJunctionStates();
    this.stations = createInitialStationStates();
    this.crossings = createInitialCrossingStates();
    this.latestSignals = evaluateBlockSignals(this.racers);
    this.activeCrashReport = null;

    for (const r of this.racers) {
      const visual = buildTrainVisual(r.trainSpec, this.textures, r.isPlayer);
      this.scene.add(visual.root);
      this.trainVisuals.set(r.id, visual);
    }

    this.raceTime = 0;
    this.countdownTimer = 3.2;
    this.lastCountdownInt = 4;
    this.lastPlayerZone = 'normal';
    this.lastPlayerRank = 1;
    this.callout = null;
    this.queuedLeft = false;
    this.queuedRight = false;
    this.lightsToggleQueued = false;
    this.updateStartSignals(3);
    this.track.updateRailwayVisuals(this.latestSignals, this.junctions, this.crossings);
  }

  public startRace(mode: GameModeId = 'singleplayer'): void {
    this.audio.unlock();
    this.setupRacers(mode);
    if (mode === 'weatherchallenge') {
      this.weatherSys.setAutoCycle(false);
      this.weatherSys.apply('storm', 'night', this.settings.graphics);
      this.track.setWetSurface(true);
    } else if (mode === 'longjourney' || mode === 'freedrive') {
      this.weatherSys.setAutoCycle(true);
      this.weatherSys.apply(this.settings.weather, this.settings.timeOfDay, this.settings.graphics);
      this.track.setWetSurface(this.weatherSys.isWet());
    } else {
      this.weatherSys.setAutoCycle(false);
      this.weatherSys.apply(this.settings.weather, this.settings.timeOfDay, this.settings.graphics);
      this.track.setWetSurface(this.weatherSys.isWet());
    }
    this.phase = 'countdown';
    this.cameraCtrl.reset();
    this.syncTrainMeshes();
    this.emitHudSnapshot();
  }

  public restartRace(): void {
    this.startRace(this.mode);
  }

  public togglePause(): void {
    if (this.phase === 'racing' || this.phase === 'countdown') {
      this.phase = 'paused';
      this.emitHudSnapshot();
    } else if (this.phase === 'paused') {
      this.phase = this.countdownTimer > 0 ? 'countdown' : 'racing';
      this.lastTimestamp = performance.now();
      this.emitHudSnapshot();
    }
  }

  public returnToMenu(): void {
    this.phase = 'menu';
    this.setupRacers('singleplayer');
    this.cameraCtrl.reset();
    this.syncTrainMeshes();
    this.emitHudSnapshot();
  }

  public cycleCamera(): void {
    const idx = CAMERA_ORDER.indexOf(this.cameraMode);
    this.cameraMode = CAMERA_ORDER[(idx + 1) % CAMERA_ORDER.length];
    this.showCallout(`CAMERA · ${CAMERA_LABELS[this.cameraMode].toUpperCase()}`, 'neutral', 1.4);
    this.emitHudSnapshot();
  }

  public setCameraMode(mode: CameraMode): void {
    this.cameraMode = mode;
    this.emitHudSnapshot();
  }

  public triggerHorn(): void {
    this.audio.unlock();
    this.audio.playHorn();
  }

  public toggleLights(): void {
    this.lightsToggleQueued = true;
  }

  public setTouchControl(control: keyof InputState, active: boolean): void {
    this.audio.unlock();
    if (control === 'leftPressed' && active) {
      this.queuedLeft = true;
      return;
    }
    if (control === 'rightPressed' && active) {
      this.queuedRight = true;
      return;
    }
    if (control === 'horn' && active) {
      this.hornQueued = true;
      return;
    }
    if (control === 'toggleLights' && active) {
      this.lightsToggleQueued = true;
      return;
    }
    this.touchInput[control] = active;
  }

  public updateSettings(next: GameSettings): void {
    const graphicsChanged = next.graphics !== this.settings.graphics;
    const weatherChanged = next.weather !== this.settings.weather || next.timeOfDay !== this.settings.timeOfDay;
    const trainChanged = next.selectedTrainId !== this.settings.selectedTrainId;
    this.settings = next;
    this.audio.updateSettings(next.audio);

    if (graphicsChanged) {
      const preset = GRAPHICS_PRESETS[next.graphics];
      this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, preset.maxPixelRatio));
      this.renderer.shadowMap.enabled = preset.shadows;
      this.scene.remove(this.env.group);
      this.env = new EnvironmentBuilder(this.track, this.textures, next.graphics);
      this.scene.add(this.env.group);
      this.weatherSys.dispose();
      this.weatherSys = new WeatherSystem(this.scene, this.renderer, this.env.sunLight, this.env.hemiLight, next.graphics);
      this.weatherSys.apply(next.weather, next.timeOfDay, next.graphics);
      this.track.setWetSurface(this.weatherSys.isWet());
    } else if (weatherChanged) {
      this.weatherSys.apply(next.weather, next.timeOfDay, next.graphics);
      this.track.setWetSurface(this.weatherSys.isWet());
    }

    if (trainChanged && this.phase === 'menu') {
      this.setupRacers(this.mode);
      this.syncTrainMeshes();
    }
    this.emitHudSnapshot();
  }

  private showCallout(text: string, tone: 'neutral' | 'accent' | 'warning', ttl = 2.0): void {
    this.callout = { text, tone, ttl };
  }

  private updateStartSignals(countdownVal: number): void {
    this.track.startSignalLights.forEach((lamp, i) => {
      const mat = lamp.material as THREE.MeshBasicMaterial;
      if (countdownVal <= 0) mat.color.setHex(0x28e070);
      else if (i < 4 - countdownVal) mat.color.setHex(0xff3b2f);
      else mat.color.setHex(0x3a1414);
    });
  }

  private handleResize(): void {
    const w = this.container.clientWidth || window.innerWidth;
    const h = Math.max(1, this.container.clientHeight || window.innerHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  }

  private handleKeyDown = (e: KeyboardEvent): void => {
    const code = e.code;
    if (
      code === 'ArrowUp' ||
      code === 'ArrowDown' ||
      code === 'ArrowLeft' ||
      code === 'ArrowRight' ||
      code === 'Space'
    ) {
      e.preventDefault();
    }
    if (e.repeat) return;
    if (document.activeElement?.tagName === 'INPUT' || document.activeElement?.tagName === 'TEXTAREA') return;
    this.keysDown.add(code);

    if (code === 'Escape' && (this.phase === 'racing' || this.phase === 'countdown' || this.phase === 'paused')) {
      this.togglePause();
      return;
    }
    if (code === 'KeyC' && (this.phase === 'racing' || this.phase === 'countdown')) {
      this.cycleCamera();
      return;
    }
    if (code === 'KeyH' && (this.phase === 'racing' || this.phase === 'countdown')) {
      this.hornQueued = true;
      return;
    }
    if (code === 'KeyL' && (this.phase === 'racing' || this.phase === 'countdown')) {
      this.lightsToggleQueued = true;
      return;
    }
    if ((code === 'KeyA' || code === 'ArrowLeft') && (this.phase === 'racing' || this.phase === 'countdown')) {
      this.queuedLeft = true;
    }
    if ((code === 'KeyD' || code === 'ArrowRight') && (this.phase === 'racing' || this.phase === 'countdown')) {
      this.queuedRight = true;
    }
    if (code === 'KeyR' && (this.phase === 'finished' || this.phase === 'crashed')) {
      this.restartRace();
    }
  };

  private handleKeyUp = (e: KeyboardEvent): void => {
    this.keysDown.delete(e.code);
  };

  private handleBlur = (): void => {
    this.keysDown.clear();
    this.touchInput = {};
  };

  private consumeInputState(): InputState {
    const input: InputState = {
      accelerate: this.keysDown.has('KeyW') || this.keysDown.has('ArrowUp') || Boolean(this.touchInput.accelerate),
      brake: this.keysDown.has('KeyS') || this.keysDown.has('ArrowDown') || Boolean(this.touchInput.brake),
      emergencyBrake: this.keysDown.has('KeyE') || this.keysDown.has('KeyB') || Boolean(this.touchInput.emergencyBrake),
      leftPressed: this.queuedLeft,
      rightPressed: this.queuedRight,
      boost: this.keysDown.has('Space') || Boolean(this.touchInput.boost),
      horn: this.hornQueued,
      toggleLights: this.lightsToggleQueued,
    };
    this.queuedLeft = false;
    this.queuedRight = false;
    this.hornQueued = false;
    this.lightsToggleQueued = false;
    return input;
  }

  private syncTrainMeshes(): void {
    const isNightOrTunnel = (zone: ZoneType) => zone === 'tunnel' || this.weatherSys.isNight();
    for (const r of this.racers) {
      const vis = this.trainVisuals.get(r.id);
      if (!vis) continue;

      const lat = getLaneOffsetX(r.lanePosition);
      const derailScale = r.crashed ? Math.min(1, r.crashTimer * 2.2) : 0;

      vis.cars.forEach((car, carIdx) => {
        const carS = r.distance - CAR_FOLLOW_OFFSETS[carIdx];
        const smp = this.track.sampleTrack(carS);
        const dOff = r.derailOffsets[carIdx];
        const pos = smp.position.clone().addScaledVector(smp.right, lat + dOff.x * derailScale);
        pos.y += dOff.y * derailScale;
        pos.addScaledVector(smp.tangent, dOff.z * derailScale);
        car.position.copy(pos);

        const orient = this.track.getOrientationMatrix(smp, r.rollAngle + dOff.roll * derailScale);
        car.quaternion.setFromRotationMatrix(orient);
        if (derailScale > 0) {
          car.rotateY(dOff.yaw * derailScale);
          car.rotateX(dOff.pitch * derailScale);
        }
      });

      vis.updateEffects(
        r.wheelRotation,
        r.isBoosting,
        r.isBraking || r.emergencyBrake,
        isNightOrTunnel(r.zone),
        r.headlightsOn,
      );
    }
  }

  private isCrossingBellNear(distance: number): boolean {
    const c = getUpcomingCrossing(distance, 180);
    return c ? Boolean(this.crossings[c.crossing.id]?.bellActive) : false;
  }

  private loop = (timestamp: number): void => {
    this.rafId = requestAnimationFrame(this.loop);
    const rawDt = Math.max(0, (timestamp - this.lastTimestamp) / 1000);
    this.lastTimestamp = timestamp;
    const dt = Math.min(rawDt, TRACK_CONFIG.maxFrameDt);

    this.fpsSamples++;
    this.fpsAccum += rawDt;
    if (this.fpsAccum >= 0.5) {
      this.currentFps = Math.round(this.fpsSamples / this.fpsAccum);
      this.fpsSamples = 0;
      this.fpsAccum = 0;
    }

    this.beaconPulseTime += dt;
    const beaconBright = 0.65 + Math.sin(this.beaconPulseTime * 8) * 0.35;
    for (const b of this.track.hazardBeacons) b.scale.setScalar(0.88 + beaconBright * 0.25);
    if (this.callout) {
      this.callout.ttl -= dt;
      if (this.callout.ttl <= 0) this.callout = null;
    }

    const player = this.racers.find((r) => r.isPlayer);
    const playerDist = player?.distance ?? 0;
    const wind = this.weatherSys.getWindIntensity();
    const inCabinView = this.cameraMode === 'cabin' && (this.phase === 'countdown' || this.phase === 'racing');

    // Thunder lightning trigger
    if (this.weatherSys.update(this.camera.position, dt)) {
      this.audio.playThunder();
    }

    // Update dynamic water reflections, moving road traffic, wildlife, clouds & flora
    const updateEnv = (dist: number) =>
      this.env.update(
        dist,
        wind,
        dt,
        this.crossings,
        this.weatherSys.skyColor,
        this.weatherSys.sunColor,
        this.weatherSys.sunDir,
        this.weatherSys.nightFactor,
      );

    if (this.phase === 'menu') {
      updateEnv(0);
      this.cameraCtrl.updateMenuOrbit(this.camera, this.track, dt);
      this.cabin.group.visible = false;
      this.audio.updateRunningAudio(0, false, false, false, 'normal', false, false, dt);
    } else if (this.phase === 'countdown') {
      updateEnv(playerDist);
      this.countdownTimer -= dt;
      const ceilVal = Math.max(0, Math.ceil(this.countdownTimer));
      if (ceilVal < this.lastCountdownInt && ceilVal >= 0) {
        this.lastCountdownInt = ceilVal;
        this.updateStartSignals(ceilVal);
        if (ceilVal >= 1 && ceilVal <= 3) this.audio.playCountdownBeep(false);
        else if (ceilVal === 0) {
          this.audio.playCountdownBeep(true);
          this.showCallout('GREEN SIGNAL · GO!', 'accent', 1.3);
          this.phase = 'racing';
        }
      }
      if (player) {
        this.cameraCtrl.updateRaceCamera(this.camera, this.track, player, this.cameraMode, this.raceTime, dt);
        this.cabin.update(player, this.beaconPulseTime, inCabinView);
      }
      this.audio.updateRunningAudio(8, false, false, true, 'normal', inCabinView, false, dt);
    } else if (this.phase === 'racing') {
      updateEnv(playerDist);
      this.accumulator += dt;
      const sim = {
        junctions: this.junctions,
        stations: this.stations,
        crossings: this.crossings,
        weather: this.settings.weather,
      };

      while (this.accumulator >= TRACK_CONFIG.physicsStep) {
        this.raceTime += TRACK_CONFIG.physicsStep;
        const input = this.consumeInputState();
        if (input.horn) this.audio.playHorn();

        const events = stepPhysics(
          this.racers,
          input,
          this.settings.difficulty,
          this.raceTime,
          TRACK_CONFIG.physicsStep,
          MOUNTAIN_EXPRESS_OBSTACLES,
          sim,
        );
        this.latestSignals = events.signals;

        if (events.junctionSwitched.length > 0 && player) {
          this.audio.playTrackSwitch();
          this.showCallout(`SWITCH LINED · ${player.pendingJunctionDir.toUpperCase()}`, 'accent', 1.5);
        } else if (events.noJunctionWarning) {
          this.audio.playSwitchLockedBuzz();
          this.showCallout('NO SWITCH AHEAD', 'neutral', 1.1);
        }
        if (events.missedJunctionWarning) {
          this.showCallout(`MISSED TURNOUT · ${events.missedJunctionWarning.toUpperCase()}`, 'warning', 2.0);
        }
        if (events.lightsToggled && player) {
          this.showCallout(`HEADLIGHTS ${player.headlightsOn ? 'ON' : 'OFF'}`, 'neutral', 1.2);
        }
        if (events.emergencyBrakeTriggered) {
          this.audio.playEmergencyBrake();
          this.showCallout('EMERGENCY BRAKE!', 'warning', 1.6);
        }
        if (events.restrictiveSignalWarning) this.audio.playSignalWarning();
        if (events.spadTriggered) {
          this.audio.playCollision();
          this.showCallout('SPAD! RED SIGNAL PENALTY', 'warning', 2.4);
        }
        if (events.stationArrived) {
          this.audio.playStationChime();
          this.showCallout(`APPROACHING ${events.stationArrived.toUpperCase()}`, 'neutral', 2.2);
        }
        if (events.stationStopCompleted) {
          this.audio.playStationChime();
          this.showCallout('STATION STOP BONUS · +BOOST', 'accent', 2.4);
        }
        if (events.boostStarted.includes('player')) this.audio.playBoost();

        if (events.minorDamage) {
          this.audio.playCollision();
          this.showCallout('MINOR IMPACT · DAMAGE', 'warning', 1.8);
          if (player) this.spawnSparks(this.track.getLaneWorldPoint(player.distance, player.lanePosition, 1.5), 14);
        }
        if (events.crashReport) {
          this.activeCrashReport = events.crashReport;
          this.phase = 'crashed';
          this.audio.playCatastrophicCrash();
          if (player) {
            const pPos = this.track.getLaneWorldPoint(player.distance, player.lanePosition, 2.0);
            this.spawnSparks(pPos, 32);
            this.spawnSmoke(pPos, 8);
          }
          this.emitHudSnapshot();
        }
        if (events.collisionPairs.some(([a, b]) => a === 'player' || b === 'player') && !events.crashReport && !events.minorDamage) {
          this.audio.playCollision();
          if (player) this.spawnSparks(this.track.getLaneWorldPoint(player.distance, player.lanePosition, 1.5), 10);
        }

        for (const fin of events.finishedRacers) {
          if (fin.isPlayer) {
            this.phase = 'finished';
            this.audio.playFinishFanfare(fin.rank === 1);
          }
        }
        this.accumulator -= TRACK_CONFIG.physicsStep;
      }

      if (player) {
        if (player.zone !== this.lastPlayerZone) {
          if (player.zone === 'tunnel') this.showCallout('TUNNEL AHEAD', 'neutral', 1.5);
          else if (player.zone === 'bridge') this.showCallout('VIADUCT CROSSING', 'neutral', 1.5);
          else if (player.zone === 'crossing') this.showCallout('LEVEL CROSSING', 'warning', 1.3);
          this.lastPlayerZone = player.zone;
        }
        if (player.rank < this.lastPlayerRank && player.distance > 180) {
          this.showCallout(`OVERTAKE · P${player.rank}`, 'accent', 1.5);
        }
        this.lastPlayerRank = player.rank;

        if (player.isBoosting && Math.random() < 0.45) {
          this.spawnSparks(this.track.getLaneWorldPoint(player.distance - 36, player.lanePosition, 1.3), 2);
        }
        if (player.health < 60 && Math.random() < 0.35) {
          this.spawnSmoke(this.track.getLaneWorldPoint(player.distance, player.lanePosition, 2.6), 1);
        }

        this.cameraCtrl.updateRaceCamera(this.camera, this.track, player, this.cameraMode, this.raceTime, dt);
        this.cabin.update(player, this.beaconPulseTime, inCabinView);
        this.audio.updateRunningAudio(
          player.speed,
          player.isBoosting,
          player.isBraking,
          true,
          player.zone,
          inCabinView,
          this.isCrossingBellNear(player.distance),
          dt,
        );
      }

      this.syncTrainMeshes();
      this.track.updateRailwayVisuals(this.latestSignals, this.junctions, this.crossings);
      this.updateParticles(dt);
    } else if (this.phase === 'crashed') {
      updateEnv(playerDist);
      const dummyInput: InputState = {
        accelerate: false,
        brake: false,
        emergencyBrake: true,
        leftPressed: false,
        rightPressed: false,
        boost: false,
        horn: false,
        toggleLights: false,
      };
      stepPhysics(this.racers, dummyInput, this.settings.difficulty, this.raceTime, dt, MOUNTAIN_EXPRESS_OBSTACLES);
      this.syncTrainMeshes();
      this.cabin.group.visible = false;
      if (player) {
        if (Math.random() < 0.4) {
          this.spawnSmoke(this.track.getLaneWorldPoint(player.distance - 4, player.lanePosition, 2.4), 2);
        }
        this.cameraCtrl.updateCrashCamera(this.camera, this.track, player, player.crashTimer, dt);
      }
      this.updateParticles(dt);
      this.audio.updateRunningAudio(0, false, false, false, 'normal', false, false, dt);
    } else if (this.phase === 'finished') {
      updateEnv(playerDist);
      const dummyInput: InputState = {
        accelerate: false,
        brake: false,
        emergencyBrake: false,
        leftPressed: false,
        rightPressed: false,
        boost: false,
        horn: false,
        toggleLights: false,
      };
      stepPhysics(this.racers, dummyInput, this.settings.difficulty, this.raceTime, dt, MOUNTAIN_EXPRESS_OBSTACLES);
      this.syncTrainMeshes();
      this.cabin.group.visible = false;
      this.updateParticles(dt);
      if (player) {
        this.cameraCtrl.updateRaceCamera(this.camera, this.track, player, 'wide', this.raceTime + this.beaconPulseTime, dt);
      }
      this.audio.updateRunningAudio(player?.speed ?? 0, false, false, false, 'normal', false, false, dt);
    } else if (this.phase === 'paused') {
      this.audio.updateRunningAudio(0, false, false, false, 'normal', inCabinView, false, dt);
    }

    this.renderer.render(this.scene, this.camera);

    this.hudEmitTimer += dt;
    if (this.hudEmitTimer >= 0.05) {
      this.hudEmitTimer = 0;
      this.emitHudSnapshot();
    }
  };

  private emitHudSnapshot(): void {
    const player = this.racers.find((r) => r.isPlayer);
    if (!player) return;

    const leaderDist = Math.max(...this.racers.map((r) => r.distance), 0);
    const checkpointSize = this.track.length / TRACK_CONFIG.checkpointCount;
    const checkpointIndex = Math.max(
      1,
      Math.min(TRACK_CONFIG.checkpointCount, Math.floor(Math.max(0, player.distance) / checkpointSize) + 1),
    );

    const activeLanes = getActiveLanesAt(player.distance);
    const upcomingJ = getUpcomingJunction(player.distance, 260);
    let junctionInfo: HudJunctionInfo | null = null;
    if (upcomingJ) {
      const avail = getAvailableDirections(upcomingJ, player.targetLane);
      const locked = Boolean(this.junctions[upcomingJ.id]?.locked || player.distance >= upcomingJ.bladeStart);
      junctionInfo = {
        id: upcomingJ.id,
        name: upcomingJ.name,
        type: upcomingJ.type,
        distance: Math.max(0, Math.round(upcomingJ.bladeStart - player.distance)),
        selectedDirection: player.pendingJunctionDir,
        availableDirections: avail,
        locked,
        canSwitchNow: !locked && avail.length > 1,
      };
    }

    const upSt = getUpcomingStation(player.distance, 460);
    let stationInfo: HudStationInfo | null = null;
    if (upSt) {
      const stState = this.stations[upSt.station.id];
      stationInfo = {
        name: upSt.station.name,
        distance: Math.round(upSt.dist),
        isInside: upSt.isInside,
        stopCompleted: Boolean(stState?.stopCompleted),
        stoppedProgress: Math.min(1, (stState?.playerStoppedTime ?? 0) / 1.6),
        speedLimitKmh: upSt.station.speedLimitKmh,
      };
    }

    const upCross = getUpcomingCrossing(player.distance, 340);
    let crossingInfo: HudCrossingInfo | null = null;
    if (upCross) {
      crossingInfo = {
        name: upCross.crossing.name,
        distance: Math.round(upCross.dist),
        active: Boolean(this.crossings[upCross.crossing.id]?.warningActive),
      };
    }

    const trainStatus: HudSnapshot['trainStatus'] =
      player.crashed
        ? 'DERAILED'
        : player.emergencyBrake
          ? 'EMERG BRAKE'
          : player.bumpTimer > 0 && player.spadCount > 0
            ? 'SPAD PENALTY'
            : player.isBoosting
              ? 'BOOST'
              : player.isBraking
                ? 'BRAKING'
                : player.speed < 0.8
                  ? 'STOPPED'
                  : player.throttleNotch > 0.35
                    ? 'ACCEL'
                    : 'CRUISE';

    const racersSorted = [...this.racers].sort((a, b) => a.rank - b.rank);

    this.onHudUpdate({
      phase: this.phase,
      mode: this.mode,
      difficulty: this.settings.difficulty,
      weather: this.settings.weather,
      timeOfDay: this.settings.timeOfDay,
      countdownValue: Math.max(0, Math.ceil(this.countdownTimer)),
      raceTime: this.raceTime,
      speedKmh: Math.round(msToKmh(player.speed)),
      maxSpeedKmh: Math.round(msToKmh(player.trainSpec.stats.maxSpeed * TRACK_CONFIG.boostSpeedMultiplier)),
      speedLimitKmh: player.speedLimitKmh,
      isOverspeed: player.isOverspeed,
      health: Math.round(player.health),
      crashReport: this.activeCrashReport,
      boostEnergy: Math.round(player.boostEnergy),
      isBoosting: player.isBoosting,
      isBraking: player.isBraking,
      emergencyBrake: player.emergencyBrake,
      throttleNotch: player.throttleNotch,
      brakePressureBar: player.brakePressureBar,
      headlightsOn: player.headlightsOn,
      trainStatus,
      inHazard: player.inHazard,
      hazardAhead: player.hazardAhead,
      hazardAheadDist: player.hazardAheadDist !== null ? Math.round(player.hazardAheadDist) : null,
      draftAmount: player.draftAmount,
      rank: player.rank,
      totalRacers: this.racers.length,
      distance: Math.max(0, Math.min(this.track.length, Math.round(player.distance))),
      trackLength: this.track.length,
      progress: Math.max(0, Math.min(1, player.distance / this.track.length)),
      currentLane: player.targetLane + 1,
      activeLaneCount: activeLanes.length,
      laneCount: TRACK_CONFIG.laneCount,
      zone: player.zone,
      biomeName: getBiomeAt(player.distance).name,
      cameraMode: this.cameraMode,
      fps: this.currentFps,
      checkpointIndex,
      totalCheckpoints: TRACK_CONFIG.checkpointCount,
      upcomingSignal: player.upcomingSignalAspect,
      upcomingSignalDist: player.upcomingSignalDist !== null ? Math.round(player.upcomingSignalDist) : null,
      stoppingDistance: Math.round(player.stoppingDistance),
      brakeWarning: player.brakeWarning,
      spadCount: player.spadCount,
      stationStops: player.stationStops,
      upcomingJunction: junctionInfo,
      upcomingStation: stationInfo,
      upcomingCrossing: crossingInfo,
      callout: this.callout ? { text: this.callout.text, tone: this.callout.tone } : null,
      racers: racersSorted.map((r) => ({
        id: r.id,
        name: r.name,
        trainName: r.trainSpec.name,
        color: r.trainSpec.livery.secondary,
        rank: r.rank,
        isPlayer: r.isPlayer,
        progress: Math.max(0, Math.min(1, r.distance / this.track.length)),
        gapMeters: Math.round(leaderDist - r.distance),
        speedKmh: Math.round(msToKmh(r.speed)),
        finished: r.finished,
        crashed: r.crashed,
        finishTime: r.finishTime,
        topSpeedKmh: Math.round(msToKmh(r.topSpeed)),
        overtakes: r.overtakes,
        collisions: r.collisions,
        spadCount: r.spadCount,
        stationStops: r.stationStops,
      })),
      minimapRacers: this.racers.map((r) => {
        const pt = this.track.sampleTrack(r.distance).position;
        return {
          id: r.id,
          name: r.name,
          color: r.crashed ? '#ff4f42' : r.isPlayer ? '#f4a22c' : r.trainSpec.livery.secondary,
          x: pt.x,
          z: pt.z,
          isPlayer: r.isPlayer,
          rank: r.rank,
          crashed: r.crashed,
        };
      }),
    });
  }

  public dispose(): void {
    if (this.rafId !== null) cancelAnimationFrame(this.rafId);
    this.resizeObserver.disconnect();
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('blur', this.handleBlur);
    this.weatherSys.dispose();
    this.env.dispose();
    this.cabin.dispose();
    this.audio.dispose();
    this.textures.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
