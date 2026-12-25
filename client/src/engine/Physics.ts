import {
  DIFFICULTY_CONFIGS,
  MOUNTAIN_EXPRESS_OBSTACLES,
  MOUNTAIN_EXPRESS_ZONES,
  TRACK_CONFIG,
  WEATHER_ADHESION,
  kmhToMs,
  msToKmh,
} from '../shared/constants';
import type {
  CrashReport,
  CrashSeverity,
  DerailCarOffset,
  DifficultyLevel,
  GameModeId,
  InputState,
  JunctionState,
  RacerState,
  RoadCrossingState,
  SignalState,
  StationState,
  SwitchDirection,
  TrackObstacle,
  TrainSpec,
  WeatherType,
  ZoneType,
} from '../shared/types';
import {
  JUNCTION_DEFS,
  ROAD_CROSSING_DEFS,
  STATION_DEFS,
  calculateStoppingDistance,
  computeSpeedLimitKmh,
  evaluateBlockSignals,
  getAvailableDirections,
  getJunctionAtBlades,
  getNextSignalForRacer,
  getSegmentAt,
  getStationAt,
  getUpcomingJunction,
  resolveJunctionRoute,
  updateRoadCrossings,
} from './RailNetwork';

export function getZoneAtDistance(distance: number): ZoneType {
  for (const zone of MOUNTAIN_EXPRESS_ZONES) {
    if (distance >= zone.start && distance <= zone.end) return zone.type;
  }
  if (getStationAt(distance)) return 'station';
  for (const c of ROAD_CROSSING_DEFS) {
    if (Math.abs(distance - c.distance) < c.roadWidth * 0.9) return 'crossing';
  }
  return 'normal';
}

export function getTrackGradeAtDistance(distance: number): number {
  const s = Math.max(0, Math.min(TRACK_CONFIG.length, distance));
  const d1 = Math.cos(s * 0.002) * 0.002 * 13.5;
  const d2 = Math.cos(s * 0.0046 + 1.0) * 0.0046 * 4.8;
  return d1 + d2;
}

export function getTrackCurvatureAtDistance(distance: number): number {
  const s = Math.max(0, Math.min(TRACK_CONFIG.length, distance));
  const xpp =
    -Math.sin(s * 0.0017) * 0.0017 * 0.0017 * 125 -
    Math.sin(s * 0.0038 + 0.65) * 0.0038 * 0.0038 * 48;
  return xpp * 10;
}

export function getObstacleInLane(
  distance: number,
  lane: number,
  obstacles: TrackObstacle[] = MOUNTAIN_EXPRESS_OBSTACLES,
): TrackObstacle | null {
  for (const obs of obstacles) {
    if (obs.lane !== lane) continue;
    if (distance >= obs.distance && distance <= obs.distance + obs.length) return obs;
  }
  return null;
}

export function getNearestObstacleAhead(
  distance: number,
  lane: number,
  lookAhead = 220,
  obstacles: TrackObstacle[] = MOUNTAIN_EXPRESS_OBSTACLES,
): { obstacle: TrackObstacle; dist: number } | null {
  let best: { obstacle: TrackObstacle; dist: number } | null = null;
  for (const obs of obstacles) {
    if (obs.lane !== lane) continue;
    const dist = obs.distance - distance;
    if (dist > -obs.length && dist <= lookAhead) {
      const clamped = Math.max(0, dist);
      if (!best || clamped < best.dist) best = { obstacle: obs, dist: clamped };
    }
  }
  return best;
}

function emptyDerailOffsets(): DerailCarOffset[] {
  return [
    { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, roll: 0 },
    { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, roll: 0 },
    { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, roll: 0 },
  ];
}

export function triggerDerailment(racer: RacerState, severity: Exclude<CrashSeverity, 'none'>): void {
  racer.crashed = true;
  racer.crashSeverity = severity;
  racer.crashTimer = 0;
  racer.isBoosting = false;
  racer.throttleNotch = 0;
  racer.brakePressureBar = 0;
  racer.emergencyBrake = true;

  const mult = severity === 'critical' ? 1.0 : 0.6;
  // Physical jackknife carriage misalignment offsets (lead twists right, coach 2 tilts left, tail separates slightly)
  racer.derailOffsets = [
    { x: 2.1 * mult, y: -0.25, z: -0.8, yaw: -0.34 * mult, pitch: -0.06 * mult, roll: 0.24 * mult },
    { x: -1.8 * mult, y: -0.18, z: 1.1, yaw: 0.28 * mult, pitch: 0.04 * mult, roll: -0.2 * mult },
    { x: 1.3 * mult, y: -0.12, z: 2.6 * mult, yaw: -0.18 * mult, pitch: -0.03 * mult, roll: 0.14 * mult },
  ];
}

export function createInitialRacers(
  playerName: string,
  playerTrain: TrainSpec,
  roster: TrainSpec[],
  aiNames: string[],
  mode: GameModeId,
): RacerState[] {
  const racers: RacerState[] = [];
  const laneOrder = [1, 2, 0, 3];

  const makeRacer = (
    id: string,
    name: string,
    isPlayer: boolean,
    trainSpec: TrainSpec,
    lane: number,
    rank: number,
  ): RacerState => ({
    id,
    name,
    isPlayer,
    trainSpec,
    distance: 0,
    speed: 0,
    lanePosition: lane,
    targetLane: lane,
    switchProgress: 1,
    switchFromLane: lane,
    switchDuration: 0.6,
    inJunctionId: null,
    boostEnergy: isPlayer ? 100 : 90,
    isBoosting: false,
    boostActiveTime: 0,
    isBraking: false,
    emergencyBrake: false,
    throttleNotch: 0,
    brakePressureBar: 5.0,
    headlightsOn: true,
    health: 100,
    crashed: false,
    crashSeverity: 'none',
    crashTimer: 0,
    derailOffsets: emptyDerailOffsets(),
    inHazard: false,
    draftAmount: 0,
    grade: 0,
    curvature: 0,
    speedLimitKmh: 260,
    isOverspeed: false,
    rollAngle: 0,
    suspensionBounce: 0,
    wheelRotation: 0,
    rank,
    finished: false,
    finishTime: null,
    topSpeed: 0,
    overtakes: 0,
    collisions: 0,
    spadCount: 0,
    stationStops: 0,
    bumpTimer: 0,
    lastSpadBlockId: null,
    aiDecisionTimer: 0.12 + rank * 0.06,
    aiThrottle: 1,
    aiBoost: false,
    zone: 'normal',
    lastRank: rank,
    hazardAhead: false,
    hazardAheadDist: null,
    pendingJunctionDir: 'straight',
    upcomingSignalAspect: 'green',
    upcomingSignalDist: null,
    stoppingDistance: 0,
    brakeWarning: false,
  });

  racers.push(makeRacer('player', playerName.trim() || 'Express Driver', true, playerTrain, laneOrder[0], 1));
  if (mode === 'practice' || mode === 'timetrial' || mode === 'freedrive') return racers;

  const aiTrains = roster.filter((t) => t.id !== playerTrain.id);
  const count = Math.min(3, aiTrains.length);
  for (let i = 0; i < count; i++) {
    racers.push(makeRacer(`ai-${i + 1}`, aiNames[i % aiNames.length], false, aiTrains[i], laneOrder[i + 1], i + 2));
  }
  return racers;
}

function easeInOutCubic(t: number): number {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

export interface PhysicsEvents {
  junctionSwitched: string[];
  noJunctionWarning: boolean;
  missedJunctionWarning: string | null;
  spadTriggered: boolean;
  stationArrived: string | null;
  stationStopCompleted: string | null;
  stationDeparted: string | null;
  restrictiveSignalWarning: boolean;
  lightsToggled: boolean;
  emergencyBrakeTriggered: boolean;
  collisionPairs: Array<[string, string]>;
  minorDamage: boolean;
  crashReport: CrashReport | null;
  finishedRacers: RacerState[];
  boostStarted: string[];
  signals: SignalState[];
}

export interface SimulationContext {
  junctions: Record<string, JunctionState>;
  stations: Record<string, StationState>;
  crossings: Record<string, RoadCrossingState>;
  weather?: WeatherType;
}

function stepSwitchDirection(
  current: SwitchDirection,
  available: SwitchDirection[],
  delta: -1 | 1,
): SwitchDirection | null {
  if (available.length <= 1) return null;
  const idx = available.indexOf(current);
  const baseIdx = idx >= 0 ? idx : Math.max(0, available.indexOf('straight'));
  const nextIdx = Math.max(0, Math.min(available.length - 1, baseIdx + delta));
  if (nextIdx === baseIdx) return null;
  return available[nextIdx];
}

export function stepPhysics(
  racers: RacerState[],
  playerInput: InputState,
  difficulty: DifficultyLevel,
  raceTime: number,
  dt: number,
  obstacles: TrackObstacle[] = MOUNTAIN_EXPRESS_OBSTACLES,
  sim?: SimulationContext,
): PhysicsEvents {
  const events: PhysicsEvents = {
    junctionSwitched: [],
    noJunctionWarning: false,
    missedJunctionWarning: null,
    spadTriggered: false,
    stationArrived: null,
    stationStopCompleted: null,
    stationDeparted: null,
    restrictiveSignalWarning: false,
    lightsToggled: false,
    emergencyBrakeTriggered: false,
    collisionPairs: [],
    minorDamage: false,
    crashReport: null,
    finishedRacers: [],
    boostStarted: [],
    signals: [],
  };

  const diffCfg = DIFFICULTY_CONFIGS[difficulty];
  const player = racers.find((r) => r.isPlayer);
  const weather: WeatherType = sim?.weather ?? 'clear';
  const adhesion = WEATHER_ADHESION[weather];

  const signals = evaluateBlockSignals(racers);
  events.signals = signals;

  if (sim) {
    for (const j of JUNCTION_DEFS) {
      const js = sim.junctions[j.id];
      if (!js) continue;
      js.locked = racers.some(
        (r) => !r.crashed && r.distance >= j.bladeStart - 6 && r.distance - TRACK_CONFIG.trainLength <= j.switchEnd + 4,
      );
    }
  }

  if (player && playerInput.toggleLights) {
    player.headlightsOn = !player.headlightsOn;
    events.lightsToggled = true;
  }

  if (player && !player.crashed && !player.finished && (playerInput.leftPressed || playerInput.rightPressed)) {
    const upcoming = getUpcomingJunction(player.distance, 260);
    if (!upcoming || player.distance >= upcoming.bladeStart) {
      events.noJunctionWarning = true;
    } else {
      const available = getAvailableDirections(upcoming, player.targetLane);
      const nextDir = stepSwitchDirection(player.pendingJunctionDir, available, playerInput.leftPressed ? -1 : 1);
      if (nextDir) {
        player.pendingJunctionDir = nextDir;
        if (sim?.junctions[upcoming.id] && !sim.junctions[upcoming.id].locked) {
          sim.junctions[upcoming.id].selectedDirection = nextDir;
        }
        events.junctionSwitched.push(upcoming.id);
      } else {
        events.noJunctionWarning = true;
      }
    }
  }

  for (const r of racers) {
    r.bumpTimer = Math.max(0, r.bumpTimer - dt);

    if (r.crashed) {
      // Decelerate derailed wreck sharply to a smoking halt!
      r.crashTimer += dt;
      r.speed = Math.max(0, r.speed - 28 * dt);
      r.distance += r.speed * dt;
      continue;
    }

    // Mass factor normalizes acceleration/braking relative to 400t baseline consist
    const massFactor = 400 / Math.max(250, r.trainSpec.stats.massTons);
    const damageGrip = 0.7 + (r.health / 100) * 0.3;

    const nextSig = getNextSignalForRacer(r, signals);
    const prevSigAspect = r.upcomingSignalAspect;
    if (nextSig) {
      r.upcomingSignalAspect = nextSig.aspect;
      r.upcomingSignalDist = Math.max(0, nextSig.distance - r.distance);
    } else {
      r.upcomingSignalAspect = 'green';
      r.upcomingSignalDist = null;
    }

    r.stoppingDistance = calculateStoppingDistance(r.speed, r.trainSpec.stats.braking * adhesion * massFactor);
    r.brakeWarning =
      r.upcomingSignalAspect === 'red' &&
      r.upcomingSignalDist !== null &&
      r.stoppingDistance >= r.upcomingSignalDist * 0.88 &&
      r.speed > 8;

    if (r.isPlayer && r.upcomingSignalAspect !== 'green' && prevSigAspect === 'green' && (r.upcomingSignalDist ?? 999) < 380) {
      events.restrictiveSignalWarning = true;
    }

    if (
      r.isPlayer &&
      !r.finished &&
      nextSig &&
      nextSig.aspect === 'red' &&
      nextSig.distance - r.distance < 8 &&
      r.speed > 6 &&
      r.lastSpadBlockId !== nextSig.blockId
    ) {
      r.spadCount += 1;
      r.bumpTimer = 1.6;
      r.lastSpadBlockId = nextSig.blockId;
      events.spadTriggered = true;
    }

    // Junction traversal & route locking
    const activeJunction = getJunctionAtBlades(r.distance);
    if (activeJunction) {
      if (r.inJunctionId !== activeJunction.id) {
        r.inJunctionId = activeJunction.id;
        let chosenDir: SwitchDirection = r.pendingJunctionDir;
        if (!r.isPlayer) {
          const available = getAvailableDirections(activeJunction, r.targetLane);
          let bestDir = available[0] ?? 'straight';
          let bestScore = -999;
          for (const d of available) {
            const rt = resolveJunctionRoute(activeJunction, r.targetLane, d);
            if (!rt) continue;
            let score = rt.speedLimitKmh * 0.2;
            const obsAhead = getNearestObstacleAhead(activeJunction.switchEnd, rt.toLane, 280, obstacles);
            if (!obsAhead) score += 90;
            const occAhead = racers.some(
              (o) => !o.crashed && o.id !== r.id && o.targetLane === rt.toLane && o.distance > r.distance && o.distance - r.distance < 110,
            );
            if (occAhead) score -= 75;
            if (score > bestScore) {
              bestScore = score;
              bestDir = d;
            }
          }
          chosenDir = bestDir;
        }

        const route = resolveJunctionRoute(activeJunction, r.targetLane, chosenDir);
        if (route) {
          if (
            r.isPlayer &&
            activeJunction.type === 'diverge' &&
            chosenDir === 'straight' &&
            getAvailableDirections(activeJunction, r.targetLane).length > 1
          ) {
            if (getNearestObstacleAhead(activeJunction.switchEnd, route.toLane, 320, obstacles)) {
              events.missedJunctionWarning = activeJunction.name;
            }
          }
          r.switchFromLane = r.lanePosition;
          r.targetLane = route.toLane;
          r.pendingJunctionDir = 'straight';
        }
      }

      const t = Math.max(
        0,
        Math.min(1, (r.distance - activeJunction.bladeStart) / Math.max(1, activeJunction.switchEnd - activeJunction.bladeStart)),
      );
      const prevLane = r.lanePosition;
      r.lanePosition = r.switchFromLane + (r.targetLane - r.switchFromLane) * easeInOutCubic(t);
      const lateralVel = (r.lanePosition - prevLane) / Math.max(dt, 0.001);
      r.rollAngle += (Math.max(-0.08, Math.min(0.08, -lateralVel * 0.028)) - r.rollAngle) * Math.min(1, dt * 10);
    } else {
      if (r.inJunctionId !== null) {
        r.inJunctionId = null;
        r.lanePosition = r.targetLane;
      }
      const curveBank = Math.max(-0.065, Math.min(0.065, r.curvature * r.speed * 0.055));
      r.rollAngle += (curveBank - r.rollAngle) * Math.min(1, dt * 6);
    }

    let accel = false;
    let brake = false;
    let emergBrake = false;
    let wantBoost = false;

    if (r.finished) {
      brake = r.speed > 18;
    } else if (r.isPlayer) {
      accel = playerInput.accelerate;
      brake = playerInput.brake;
      emergBrake = playerInput.emergencyBrake;
      wantBoost = playerInput.boost;
      if (emergBrake && !r.emergencyBrake && r.speed > 4) {
        events.emergencyBrakeTriggered = true;
      }
    } else {
      const mustStopForRed = r.upcomingSignalAspect === 'red' && (r.upcomingSignalDist ?? 999) < r.stoppingDistance + 42;
      const shouldCaution =
        (r.upcomingSignalAspect === 'yellow' && r.speed > kmhToMs(140)) ||
        r.speed > kmhToMs(r.speedLimitKmh + 12);
      if (mustStopForRed) {
        brake = true;
      } else if (shouldCaution) {
        brake = r.speed > kmhToMs(r.speedLimitKmh + 22);
      } else {
        accel = true;
        wantBoost =
          r.upcomingSignalAspect === 'green' &&
          !r.inHazard &&
          r.speed > r.trainSpec.stats.maxSpeed * 0.55 &&
          r.boostEnergy >= diffCfg.aiBoostThreshold;
      }
    }

    r.emergencyBrake = emergBrake;
    const anyBrake = brake || emergBrake;
    const targetThrottle = accel && !anyBrake ? 1 : 0;
    r.throttleNotch += (targetThrottle - r.throttleNotch) * Math.min(1, dt * 4.5);
    const targetBar = emergBrake ? 0.0 : brake ? 3.1 : 5.0;
    r.brakePressureBar += (targetBar - r.brakePressureBar) * Math.min(1, dt * (emergBrake ? 10 : brake ? 4.2 : 1.9));

    let draft = 0;
    if (!r.finished && r.speed > 28) {
      for (const other of racers) {
        if (other.crashed || other.id === r.id) continue;
        if (Math.abs(other.lanePosition - r.lanePosition) < 0.55) {
          const gap = other.distance - r.distance;
          if (gap > TRACK_CONFIG.trainLength * 0.85 && gap < 120) {
            draft = Math.max(draft, Math.max(0, Math.min(1, 1 - (gap - TRACK_CONFIG.trainLength * 0.85) / (120 - TRACK_CONFIG.trainLength * 0.85))));
          }
        }
      }
    }
    r.draftAmount = draft;

    const activeObs = getObstacleInLane(r.distance, r.targetLane, obstacles);
    r.inHazard = activeObs !== null;
    const aheadObs = getNearestObstacleAhead(r.distance, r.targetLane, 210, obstacles);
    r.hazardAhead = aheadObs !== null;
    r.hazardAheadDist = aheadObs ? aheadObs.dist : null;

    const wasBoosting = r.isBoosting;
    if (!r.finished && wantBoost && r.boostEnergy > (wasBoosting ? 0.5 : 8) && !anyBrake && r.bumpTimer <= 0) {
      r.isBoosting = true;
      r.boostEnergy = Math.max(0, r.boostEnergy - TRACK_CONFIG.boostDrainPerSecond * dt);
      r.boostActiveTime += dt;
      if (!wasBoosting) events.boostStarted.push(r.id);
    } else {
      r.isBoosting = false;
      r.boostActiveTime = 0;
      const regen = TRACK_CONFIG.boostPassiveRegen + draft * TRACK_CONFIG.boostDraftRegen + (r.speed > 45 ? 1.8 : 0);
      r.boostEnergy = Math.min(100, r.boostEnergy + regen * dt);
    }

    r.grade = getTrackGradeAtDistance(r.distance);
    r.curvature = getTrackCurvatureAtDistance(r.distance);
    r.speedLimitKmh = computeSpeedLimitKmh(r.distance, Math.abs(r.curvature));
    r.isOverspeed = msToKmh(r.speed) > r.speedLimitKmh + 10;

    let maxSpeed = r.trainSpec.stats.maxSpeed * damageGrip;
    if (!r.isPlayer) {
      maxSpeed *= diffCfg.aiSpeedScale;
      if (player && !player.finished && !player.crashed) {
        const delta = player.distance - r.distance;
        maxSpeed *= 1 + Math.max(-1, Math.min(1, delta / 280)) * diffCfg.aiRubberBandStrength;
      }
    }
    if (r.isBoosting) maxSpeed *= TRACK_CONFIG.boostSpeedMultiplier;
    if (draft > 0) maxSpeed *= 1 + draft * TRACK_CONFIG.maxDraftBonus;
    if (activeObs) {
      const stabilityRelief = (1 - activeObs.speedFactor) * (r.trainSpec.stats.stability * 0.24);
      maxSpeed *= Math.min(1, activeObs.speedFactor + stabilityRelief);
    }
    if (r.bumpTimer > 0) maxSpeed *= 0.68;

    const gradeForce = -r.grade * 46;
    r.isBraking = anyBrake && r.speed > 0.8;
    const baseAccel = r.trainSpec.stats.acceleration * (r.isPlayer ? 1 : diffCfg.aiAccelScale) * massFactor * Math.sqrt(adhesion) * damageGrip;
    const brakeDecel = r.trainSpec.stats.braking * (emergBrake ? 1.62 : 1.0) * massFactor * adhesion;

    if (accel && !anyBrake) {
      const ratio = Math.min(1, r.speed / Math.max(1, maxSpeed));
      const torqueFactor = r.isBoosting ? 1.52 : Math.max(0.28, 1.05 - ratio * 0.72);
      r.speed += (baseAccel * torqueFactor + gradeForce) * dt;
    } else if (anyBrake) {
      r.speed -= (brakeDecel - gradeForce * 0.35) * dt;
    } else {
      const drag = 1.4 + r.speed * r.speed * 0.0012;
      r.speed += (-drag + gradeForce * 0.45) * dt;
    }

    if (r.speed > maxSpeed) {
      r.speed = Math.max(maxSpeed, r.speed - (activeObs || r.bumpTimer > 0 ? 28 : 14) * dt);
    }
    r.speed = Math.max(0, r.speed);

    r.suspensionBounce = Math.min(1.2, r.speed / 85) * (r.inHazard ? 1.0 : 0.42);
    r.distance += r.speed * dt;
    r.wheelRotation += (r.speed / 0.52) * dt;
    r.topSpeed = Math.max(r.topSpeed, r.speed);
    r.zone = getZoneAtDistance(r.distance);

    if (!r.finished && r.distance >= TRACK_CONFIG.length) {
      r.finished = true;
      r.finishTime = raceTime;
      events.finishedRacers.push(r);
    }
  }

  // Station stops & announcements
  if (sim && player && !player.finished && !player.crashed) {
    for (const st of STATION_DEFS) {
      const stState = sim.stations[st.id];
      if (!stState) continue;
      if (player.distance >= st.start - 260 && player.distance < st.start && !stState.announcedArrival) {
        stState.announcedArrival = true;
        events.stationArrived = st.name;
      }
      if (player.distance >= st.start && player.distance <= st.end && !stState.stopCompleted) {
        if (player.speed < 2.2) {
          stState.playerStoppedTime += dt;
          if (stState.playerStoppedTime >= 1.6) {
            stState.stopCompleted = true;
            player.stationStops += 1;
            player.boostEnergy = 100;
            events.stationStopCompleted = st.name;
          }
        }
      }
      if (player.distance > st.end && !stState.announcedDeparture && stState.announcedArrival) {
        stState.announcedDeparture = true;
        events.stationDeparted = st.name;
      }
    }
  }

  if (sim) updateRoadCrossings(sim.crossings, racers, dt);

  // Pairwise realistic collision severity & physical derailment calculation!
  for (let i = 0; i < racers.length; i++) {
    for (let j = i + 1; j < racers.length; j++) {
      const a = racers[i];
      const b = racers[j];
      if ((a.finished && b.finished) || (a.crashed && b.crashed)) continue;
      const laneDiff = Math.abs(a.lanePosition - b.lanePosition);
      const distDiff = b.distance - a.distance;
      if (laneDiff < 0.72 && Math.abs(distDiff) < TRACK_CONFIG.trainLength * 0.92) {
        events.collisionPairs.push([a.id, b.id]);
        const trailer = distDiff >= 0 ? a : b;
        const leader = distDiff >= 0 ? b : a;
        const relSpeedKmh = Math.abs(msToKmh(trailer.speed - leader.speed));

        if (Math.abs(a.lanePosition - b.lanePosition) < 0.55) {
          trailer.distance = Math.max(0, leader.distance - TRACK_CONFIG.trainLength * 0.93);
          if (trailer.speed > leader.speed) trailer.speed = leader.speed * 0.72;
        }

        if (trailer.bumpTimer <= 0) {
          trailer.collisions += 1;
          trailer.bumpTimer = 0.65;

          const dmg = Math.min(100, Math.round(18 + relSpeedKmh * 0.68));
          trailer.health = Math.max(0, trailer.health - dmg);

          if (trailer.isPlayer && !trailer.crashed) {
            const loc = getSegmentAt(trailer.distance).label;
            if (trailer.health <= 0 || relSpeedKmh >= 95) {
              triggerDerailment(trailer, 'critical');
              events.crashReport = {
                severity: 'critical',
                reason: `High-speed rear collision with ${leader.name} (Δ ${Math.round(relSpeedKmh)} km/h)`,
                location: loc,
                distanceTravelled: Math.round(trailer.distance),
                finalSpeedKmh: Math.round(msToKmh(trailer.speed)),
                timeSurvived: raceTime,
                rankBeforeCrash: trailer.rank,
                totalRacers: racers.length,
                derailed: true,
              };
            } else if (relSpeedKmh >= 58 || trailer.health <= 28) {
              triggerDerailment(trailer, 'major');
              events.crashReport = {
                severity: 'major',
                reason: `Major impact & derailment against ${leader.name}`,
                location: loc,
                distanceTravelled: Math.round(trailer.distance),
                finalSpeedKmh: Math.round(msToKmh(trailer.speed)),
                timeSurvived: raceTime,
                rankBeforeCrash: trailer.rank,
                totalRacers: racers.length,
                derailed: true,
              };
            } else {
              events.minorDamage = true;
            }
          }
        }
      }
    }
  }

  // Rank calculation (finished first, then active by distance, then crashed last)
  const sorted = [...racers].sort((a, b) => {
    if (a.finished && b.finished) return (a.finishTime ?? 0) - (b.finishTime ?? 0);
    if (a.finished) return -1;
    if (b.finished) return 1;
    if (a.crashed && !b.crashed) return 1;
    if (!a.crashed && b.crashed) return -1;
    return b.distance - a.distance;
  });

  sorted.forEach((r, idx) => {
    const newRank = idx + 1;
    if (newRank < r.lastRank && r.distance > 120 && !r.finished && !r.crashed) {
      r.overtakes += r.lastRank - newRank;
    }
    r.lastRank = newRank;
    r.rank = newRank;
  });

  return events;
}
