import {
  DIFFICULTY_CONFIGS,
  MOUNTAIN_EXPRESS_OBSTACLES,
  MOUNTAIN_EXPRESS_ZONES,
  TRACK_CONFIG,
  kmhToMs,
  msToKmh,
} from '../shared/constants';
import type {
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
  return xpp * 10; // scaled signed curvature matching TrackSystem lookahead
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
    throttleNotch: 0,
    brakePressureBar: 5.0,
    headlightsOn: true,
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

  if (mode === 'practice' || mode === 'timetrial') return racers;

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
  collisionPairs: Array<[string, string]>;
  finishedRacers: RacerState[];
  boostStarted: string[];
  signals: SignalState[];
}

export interface SimulationContext {
  junctions: Record<string, JunctionState>;
  stations: Record<string, StationState>;
  crossings: Record<string, RoadCrossingState>;
}

/** Shifts a switch direction one step left (-1) or right (+1) among available junction directions. */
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
    collisionPairs: [],
    finishedRacers: [],
    boostStarted: [],
    signals: [],
  };

  const diffCfg = DIFFICULTY_CONFIGS[difficulty];
  const player = racers.find((r) => r.isPlayer);

  // 1. Evaluate true block occupancy & 4-aspect railway signals
  const signals = evaluateBlockSignals(racers);
  events.signals = signals;

  // 2. Update interlocking locks on physical junction blades
  if (sim) {
    for (const j of JUNCTION_DEFS) {
      const js = sim.junctions[j.id];
      if (!js) continue;
      js.locked = racers.some(
        (r) => r.distance >= j.bladeStart - 6 && r.distance - TRACK_CONFIG.trainLength <= j.switchEnd + 4,
      );
    }
  }

  // 3. Handle player's headlight toggle & REAL junction-only switching request
  if (player && playerInput.toggleLights) {
    player.headlightsOn = !player.headlightsOn;
    events.lightsToggled = true;
  }

  if (player && (playerInput.leftPressed || playerInput.rightPressed) && !player.finished) {
    const upcoming = getUpcomingJunction(player.distance, 260);
    if (!upcoming) {
      // REAL RAILWAY RULE: cannot switch tracks outside a junction!
      events.noJunctionWarning = true;
    } else if (player.distance >= upcoming.bladeStart) {
      events.noJunctionWarning = true;
    } else {
      const available = getAvailableDirections(upcoming, player.targetLane);
      const nextDir = stepSwitchDirection(
        player.pendingJunctionDir,
        available,
        playerInput.leftPressed ? -1 : 1,
      );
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

  // 4. Advance every train
  for (const r of racers) {
    r.bumpTimer = Math.max(0, r.bumpTimer - dt);

    // Signal lookahead & stopping distance
    const nextSig = getNextSignalForRacer(r, signals);
    const prevSigAspect = r.upcomingSignalAspect;
    if (nextSig) {
      r.upcomingSignalAspect = nextSig.aspect;
      r.upcomingSignalDist = Math.max(0, nextSig.distance - r.distance);
    } else {
      r.upcomingSignalAspect = 'green';
      r.upcomingSignalDist = null;
    }

    r.stoppingDistance = calculateStoppingDistance(r.speed, r.trainSpec.stats.braking);
    r.brakeWarning =
      r.upcomingSignalAspect === 'red' &&
      r.upcomingSignalDist !== null &&
      r.stoppingDistance >= r.upcomingSignalDist * 0.88 &&
      r.speed > 8;

    if (
      r.isPlayer &&
      r.upcomingSignalAspect !== 'green' &&
      prevSigAspect === 'green' &&
      (r.upcomingSignalDist ?? 999) < 380
    ) {
      events.restrictiveSignalWarning = true;
    }

    // Check SPAD (Signal Passed At Danger) for player passing a RED signal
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

    // Physical junction traversal: lock route when entering blades & smoothly follow turnout spline!
    const activeJunction = getJunctionAtBlades(r.distance);
    if (activeJunction) {
      if (r.inJunctionId !== activeJunction.id) {
        r.inJunctionId = activeJunction.id;
        // AI chooses greenest / least-hazardous route at diverging junctions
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
              (o) => o.id !== r.id && o.targetLane === rt.toLane && o.distance > r.distance && o.distance - r.distance < 110,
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
          // Missed alternate switch opportunity callout for player
          if (
            r.isPlayer &&
            activeJunction.type === 'diverge' &&
            chosenDir === 'straight' &&
            getAvailableDirections(activeJunction, r.targetLane).length > 1
          ) {
            const obsSame = getNearestObstacleAhead(activeJunction.switchEnd, route.toLane, 320, obstacles);
            if (obsSame) {
              events.missedJunctionWarning = activeJunction.name;
            }
          }
          r.switchFromLane = r.lanePosition;
          r.targetLane = route.toLane;
          r.pendingJunctionDir = 'straight';
        }
      }

      // Continuous position along the exact physical junction turnout geometry!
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
      // Realistic curve cant / banking lean on sweeping curves
      const curveBank = Math.max(-0.065, Math.min(0.065, r.curvature * r.speed * 0.055));
      r.rollAngle += (curveBank - r.rollAngle) * Math.min(1, dt * 6);
    }

    // Input selection (player vs AI respecting signals & speed limits)
    let accel = false;
    let brake = false;
    let wantBoost = false;

    if (r.finished) {
      brake = r.speed > 18;
    } else if (r.isPlayer) {
      accel = playerInput.accelerate;
      brake = playerInput.brake;
      wantBoost = playerInput.boost;
    } else {
      // AI respects RED signals and slows for YELLOW / speed limits realistically
      const mustStopForRed = r.upcomingSignalAspect === 'red' && (r.upcomingSignalDist ?? 999) < r.stoppingDistance + 42;
      const shouldCaution =
        (r.upcomingSignalAspect === 'yellow' && r.speed > kmhToMs(140)) ||
        r.speed > kmhToMs(r.speedLimitKmh + 12);

      if (mustStopForRed) {
        accel = false;
        brake = true;
        wantBoost = false;
      } else if (shouldCaution) {
        accel = false;
        brake = r.speed > kmhToMs(r.speedLimitKmh + 22);
        wantBoost = false;
      } else {
        accel = true;
        brake = false;
        wantBoost =
          r.upcomingSignalAspect === 'green' &&
          !r.inHazard &&
          r.speed > r.trainSpec.stats.maxSpeed * 0.55 &&
          r.boostEnergy >= diffCfg.aiBoostThreshold;
      }
    }

    // Smooth throttle notch & pneumatic brake pipe pressure (drives real cabin gauges!)
    const targetThrottle = accel && !brake ? 1 : 0;
    r.throttleNotch += (targetThrottle - r.throttleNotch) * Math.min(1, dt * 4.5);
    const targetBar = brake ? 3.1 : 5.0;
    r.brakePressureBar += (targetBar - r.brakePressureBar) * Math.min(1, dt * (brake ? 4.2 : 1.9));

    // Slipstream drafting
    let draft = 0;
    if (!r.finished && r.speed > 28) {
      for (const other of racers) {
        if (other.id === r.id) continue;
        if (Math.abs(other.lanePosition - r.lanePosition) < 0.55) {
          const gap = other.distance - r.distance;
          if (gap > TRACK_CONFIG.trainLength * 0.85 && gap < 120) {
            const strength = 1 - (gap - TRACK_CONFIG.trainLength * 0.85) / (120 - TRACK_CONFIG.trainLength * 0.85);
            draft = Math.max(draft, Math.max(0, Math.min(1, strength)));
          }
        }
      }
    }
    r.draftAmount = draft;

    // Obstacle / maintenance check
    const activeObs = getObstacleInLane(r.distance, r.targetLane, obstacles);
    r.inHazard = activeObs !== null;
    const aheadObs = getNearestObstacleAhead(r.distance, r.targetLane, 210, obstacles);
    r.hazardAhead = aheadObs !== null;
    r.hazardAheadDist = aheadObs ? aheadObs.dist : null;

    // Boost logic
    const wasBoosting = r.isBoosting;
    if (!r.finished && wantBoost && r.boostEnergy > (wasBoosting ? 0.5 : 8) && !brake && r.bumpTimer <= 0) {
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

    // Track geometry properties
    r.grade = getTrackGradeAtDistance(r.distance);
    r.curvature = getTrackCurvatureAtDistance(r.distance);
    r.speedLimitKmh = computeSpeedLimitKmh(r.distance, Math.abs(r.curvature));
    r.isOverspeed = msToKmh(r.speed) > r.speedLimitKmh + 10;

    // Compute dynamic top speed
    let maxSpeed = r.trainSpec.stats.maxSpeed;
    if (!r.isPlayer) {
      maxSpeed *= diffCfg.aiSpeedScale;
      if (player && !player.finished) {
        const delta = player.distance - r.distance;
        const normalized = Math.max(-1, Math.min(1, delta / 280));
        maxSpeed *= 1 + normalized * diffCfg.aiRubberBandStrength;
      }
    }
    if (r.isBoosting) maxSpeed *= TRACK_CONFIG.boostSpeedMultiplier;
    if (draft > 0) maxSpeed *= 1 + draft * TRACK_CONFIG.maxDraftBonus;
    if (activeObs) {
      const stabilityRelief = (1 - activeObs.speedFactor) * (r.trainSpec.stats.stability * 0.24);
      maxSpeed *= Math.min(1, activeObs.speedFactor + stabilityRelief);
    }
    if (r.bumpTimer > 0) maxSpeed *= 0.68; // SPAD emergency brake or collision stun

    // Longitudinal acceleration, momentum & braking
    const gradeForce = -r.grade * 46;
    r.isBraking = brake && r.speed > 0.8;
    const baseAccel = r.trainSpec.stats.acceleration * (r.isPlayer ? 1 : diffCfg.aiAccelScale);
    if (accel && !brake) {
      const ratio = Math.min(1, r.speed / Math.max(1, maxSpeed));
      const torqueFactor = r.isBoosting ? 1.52 : Math.max(0.28, 1.05 - ratio * 0.72);
      r.speed += (baseAccel * torqueFactor + gradeForce) * dt;
    } else if (brake) {
      r.speed -= (r.trainSpec.stats.braking - gradeForce * 0.35) * dt;
    } else {
      const drag = 1.4 + r.speed * r.speed * 0.0012;
      r.speed += (-drag + gradeForce * 0.45) * dt;
    }

    if (r.speed > maxSpeed) {
      const decelRate = activeObs || r.bumpTimer > 0 ? 28 : 14;
      r.speed = Math.max(maxSpeed, r.speed - decelRate * dt);
    }
    r.speed = Math.max(0, r.speed);

    // Subtle suspension bounce scaled by speed & track condition
    const speedRatio = Math.min(1.2, r.speed / 85);
    r.suspensionBounce = speedRatio * (r.inHazard ? 1.0 : 0.42);

    // Integrate distance & wheels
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

  // 5. Optional station passenger stop challenges & announcements for player
  if (sim && player && !player.finished) {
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

  // 6. Road level crossing barrier & warning updates
  if (sim) {
    updateRoadCrossings(sim.crossings, racers, dt);
  }

  // 7. Pairwise collision resolution
  for (let i = 0; i < racers.length; i++) {
    for (let j = i + 1; j < racers.length; j++) {
      const a = racers[i];
      const b = racers[j];
      if (a.finished && b.finished) continue;
      const laneDiff = Math.abs(a.lanePosition - b.lanePosition);
      const distDiff = b.distance - a.distance;
      if (laneDiff < 0.72 && Math.abs(distDiff) < TRACK_CONFIG.trainLength * 0.92) {
        events.collisionPairs.push([a.id, b.id]);
        const trailer = distDiff >= 0 ? a : b;
        const leader = distDiff >= 0 ? b : a;
        if (Math.abs(a.lanePosition - b.lanePosition) < 0.55) {
          trailer.distance = Math.max(0, leader.distance - TRACK_CONFIG.trainLength * 0.93);
          if (trailer.speed > leader.speed) trailer.speed = leader.speed * 0.9;
          if (trailer.bumpTimer <= 0) {
            trailer.collisions += 1;
            trailer.bumpTimer = 0.55;
          }
        } else {
          if (trailer.bumpTimer <= 0) {
            trailer.collisions += 1;
            trailer.bumpTimer = 0.35;
          }
          if (leader.bumpTimer <= 0) {
            leader.collisions += 1;
            leader.bumpTimer = 0.35;
          }
        }
      }
    }
  }

  // 8. Race rankings
  const sorted = [...racers].sort((a, b) => {
    if (a.finished && b.finished) return (a.finishTime ?? 0) - (b.finishTime ?? 0);
    if (a.finished) return -1;
    if (b.finished) return 1;
    return b.distance - a.distance;
  });

  sorted.forEach((r, idx) => {
    const newRank = idx + 1;
    if (newRank < r.lastRank && r.distance > 120 && !r.finished) {
      r.overtakes += r.lastRank - newRank;
    }
    r.lastRank = newRank;
    r.rank = newRank;
  });

  return events;
}
