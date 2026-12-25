import {
  DIFFICULTY_CONFIGS,
  MOUNTAIN_EXPRESS_OBSTACLES,
  MOUNTAIN_EXPRESS_ZONES,
  TRACK_CONFIG,
} from '../shared/constants';
import type {
  DifficultyLevel,
  GameModeId,
  InputState,
  RacerState,
  TrackObstacle,
  TrainSpec,
  ZoneType,
} from '../shared/types';

export function getZoneAtDistance(distance: number): ZoneType {
  for (const zone of MOUNTAIN_EXPRESS_ZONES) {
    if (distance >= zone.start && distance <= zone.end) {
      return zone.type;
    }
  }
  return 'normal';
}

export function getTrackGradeAtDistance(distance: number): number {
  const s = Math.max(0, Math.min(TRACK_CONFIG.length, distance));
  // Matches the gentle vertical elevation profile of TrackSystem
  const d1 = (Math.cos(s * 0.0022) * 0.0022 * 14);
  const d2 = (Math.cos(s * 0.0051 + 1.1) * 0.0051 * 5.2);
  return d1 + d2;
}

export function getObstacleInLane(
  distance: number,
  lane: number,
  obstacles: TrackObstacle[] = MOUNTAIN_EXPRESS_OBSTACLES,
): TrackObstacle | null {
  for (const obs of obstacles) {
    if (obs.lane !== lane) continue;
    if (distance >= obs.distance && distance <= obs.distance + obs.length) {
      return obs;
    }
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
      if (!best || clamped < best.dist) {
        best = { obstacle: obs, dist: clamped };
      }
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
  const laneOrder = [1, 2, 0, 3]; // Player starts on strong inner-left track 1

  racers.push({
    id: 'player',
    name: playerName.trim() || 'Express Driver',
    isPlayer: true,
    trainSpec: playerTrain,
    distance: 0,
    speed: 0,
    lanePosition: laneOrder[0],
    targetLane: laneOrder[0],
    switchProgress: 1,
    switchFromLane: laneOrder[0],
    switchDuration: 0.55,
    boostEnergy: 100,
    isBoosting: false,
    boostActiveTime: 0,
    isBraking: false,
    inHazard: false,
    draftAmount: 0,
    grade: 0,
    rollAngle: 0,
    wheelRotation: 0,
    rank: 1,
    finished: false,
    finishTime: null,
    topSpeed: 0,
    overtakes: 0,
    collisions: 0,
    switchCooldown: 0,
    bumpTimer: 0,
    aiDecisionTimer: 0,
    aiThrottle: 1,
    aiBoost: false,
    zone: 'normal',
    lastRank: 1,
    hazardAhead: false,
    hazardAheadDist: null,
  });

  if (mode === 'practice' || mode === 'timetrial') {
    return racers;
  }

  const aiTrains = roster.filter((t) => t.id !== playerTrain.id);
  const count = Math.min(3, aiTrains.length);
  for (let i = 0; i < count; i++) {
    const lane = laneOrder[i + 1];
    racers.push({
      id: `ai-${i + 1}`,
      name: aiNames[i % aiNames.length],
      isPlayer: false,
      trainSpec: aiTrains[i],
      distance: 0,
      speed: 0,
      lanePosition: lane,
      targetLane: lane,
      switchProgress: 1,
      switchFromLane: lane,
      switchDuration: 0.6,
      boostEnergy: 90,
      isBoosting: false,
      boostActiveTime: 0,
      isBraking: false,
      inHazard: false,
      draftAmount: 0,
      grade: 0,
      rollAngle: 0,
      wheelRotation: 0,
      rank: i + 2,
      finished: false,
      finishTime: null,
      topSpeed: 0,
      overtakes: 0,
      collisions: 0,
      switchCooldown: 0,
      bumpTimer: 0,
      aiDecisionTimer: 0.12 + i * 0.08,
      aiThrottle: 1,
      aiBoost: false,
      zone: 'normal',
      lastRank: i + 2,
      hazardAhead: false,
      hazardAheadDist: null,
    });
  }

  return racers;
}

export function requestLaneSwitch(racer: RacerState, direction: -1 | 1): boolean {
  if (racer.finished || racer.switchCooldown > 0) return false;
  const nextLane = racer.targetLane + direction;
  if (nextLane < 0 || nextLane >= TRACK_CONFIG.laneCount) return false;
  racer.switchFromLane = racer.lanePosition;
  racer.targetLane = nextLane;
  racer.switchProgress = 0;
  racer.switchDuration = Math.max(0.38, 0.56 / racer.trainSpec.stats.handling);
  racer.switchCooldown = 0.22;
  return true;
}

function easeInOutCubic(t: number): number {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

function isLaneOccupiedNear(
  self: RacerState,
  lane: number,
  racers: RacerState[],
  forwardMargin = 48,
  rearMargin = 38,
): boolean {
  for (const other of racers) {
    if (other.id === self.id) continue;
    const sameTarget = other.targetLane === lane || Math.abs(other.lanePosition - lane) < 0.65;
    if (!sameTarget) continue;
    const delta = other.distance - self.distance;
    if (delta > -rearMargin && delta < forwardMargin) {
      return true;
    }
  }
  return false;
}

function updateAiDecision(
  racer: RacerState,
  racers: RacerState[],
  difficulty: DifficultyLevel,
  dt: number,
  obstacles: TrackObstacle[],
): void {
  const cfg = DIFFICULTY_CONFIGS[difficulty];
  racer.aiDecisionTimer -= dt;
  if (racer.aiDecisionTimer > 0) return;
  racer.aiDecisionTimer = cfg.aiReactionInterval;

  racer.aiThrottle = 1;

  // Evaluate lane hazards & slower trains ahead
  const currentObstacle = getNearestObstacleAhead(racer.distance, racer.targetLane, 165, obstacles);
  const blockedByTrain = racers.some(
    (other) =>
      other.id !== racer.id &&
      Math.abs(other.lanePosition - racer.targetLane) < 0.5 &&
      other.distance > racer.distance &&
      other.distance - racer.distance < 78 &&
      other.speed < racer.speed + 4,
  );

  const shouldChangeForHazard = currentObstacle !== null && Math.random() < cfg.aiHazardAvoidance;
  if (racer.distance > 65 && (shouldChangeForHazard || blockedByTrain) && racer.switchCooldown <= 0) {
    const candidates = [racer.targetLane - 1, racer.targetLane + 1].filter(
      (l) => l >= 0 && l < TRACK_CONFIG.laneCount,
    );
    // Score each adjacent lane: avoid hazards and occupied slots
    let bestLane: number | null = null;
    let bestScore = -999;
    for (const lane of candidates) {
      let score = 0;
      const obs = getNearestObstacleAhead(racer.distance, lane, 190, obstacles);
      if (!obs) score += 100;
      else score += obs.dist * 0.3;

      if (isLaneOccupiedNear(racer, lane, racers, 62, 42)) {
        score -= 80;
      }
      // Prefer center lanes subtly for more switch options
      if (lane === 1 || lane === 2) score += 8;

      if (score > bestScore) {
        bestScore = score;
        bestLane = lane;
      }
    }

    if (bestLane !== null && bestScore > -20) {
      requestLaneSwitch(racer, bestLane > racer.targetLane ? 1 : -1);
    }
  }

  // Boost decision: clear lane ahead, near finish or trailing
  const player = racers.find((r) => r.isPlayer);
  const trailingPlayer = player ? racer.distance < player.distance - 20 : false;
  const nearFinish = racer.distance > TRACK_CONFIG.length - 520;
  const clearAhead = !currentObstacle && !blockedByTrain;

  if (
    clearAhead &&
    racer.speed > racer.trainSpec.stats.maxSpeed * 0.6 &&
    (racer.boostEnergy >= cfg.aiBoostThreshold || (nearFinish && racer.boostEnergy > 15) || (trailingPlayer && racer.boostEnergy > 45))
  ) {
    racer.aiBoost = true;
  } else if (racer.boostEnergy < 12 || !clearAhead) {
    racer.aiBoost = false;
  }
}

export interface PhysicsEvents {
  laneSwitched: string[];
  collisionPairs: Array<[string, string]>;
  finishedRacers: RacerState[];
  boostStarted: string[];
}

export function stepPhysics(
  racers: RacerState[],
  playerInput: InputState,
  difficulty: DifficultyLevel,
  raceTime: number,
  dt: number,
  obstacles: TrackObstacle[] = MOUNTAIN_EXPRESS_OBSTACLES,
): PhysicsEvents {
  const events: PhysicsEvents = {
    laneSwitched: [],
    collisionPairs: [],
    finishedRacers: [],
    boostStarted: [],
  };

  const diffCfg = DIFFICULTY_CONFIGS[difficulty];
  const player = racers.find((r) => r.isPlayer);

  for (const r of racers) {
    r.switchCooldown = Math.max(0, r.switchCooldown - dt);
    r.bumpTimer = Math.max(0, r.bumpTimer - dt);

    let accel = false;
    let brake = false;
    let wantBoost = false;

    if (r.finished) {
      // Gentle coast-down past finish line
      brake = r.speed > 18;
      accel = false;
      wantBoost = false;
    } else if (r.isPlayer) {
      accel = playerInput.accelerate;
      brake = playerInput.brake;
      wantBoost = playerInput.boost;
      if (playerInput.leftPressed) {
        if (requestLaneSwitch(r, -1)) events.laneSwitched.push(r.id);
      } else if (playerInput.rightPressed) {
        if (requestLaneSwitch(r, 1)) events.laneSwitched.push(r.id);
      }
    } else {
      const prevTarget = r.targetLane;
      updateAiDecision(r, racers, difficulty, dt, obstacles);
      if (r.targetLane !== prevTarget) events.laneSwitched.push(r.id);
      accel = r.aiThrottle > 0.2;
      brake = r.aiThrottle < -0.2;
      wantBoost = r.aiBoost;
    }

    // Track lane transition easing & body roll
    if (r.switchProgress < 1) {
      r.switchProgress = Math.min(1, r.switchProgress + dt / r.switchDuration);
      const eased = easeInOutCubic(r.switchProgress);
      const prevLane = r.lanePosition;
      r.lanePosition = r.switchFromLane + (r.targetLane - r.switchFromLane) * eased;
      const lateralVel = (r.lanePosition - prevLane) / Math.max(dt, 0.001);
      const targetRoll = Math.max(-0.075, Math.min(0.075, -lateralVel * 0.025));
      r.rollAngle += (targetRoll - r.rollAngle) * Math.min(1, dt * 10);
    } else {
      r.lanePosition = r.targetLane;
      r.rollAngle += (0 - r.rollAngle) * Math.min(1, dt * 8);
    }

    // Slipstream draft check (trailing within 14..115m in same lane)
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
    const ahead = getNearestObstacleAhead(r.distance, r.targetLane, 210, obstacles);
    r.hazardAhead = ahead !== null;
    r.hazardAheadDist = ahead ? ahead.dist : null;

    // Boost logic
    const wasBoosting = r.isBoosting;
    if (!r.finished && wantBoost && r.boostEnergy > (wasBoosting ? 0.5 : 8) && !brake) {
      r.isBoosting = true;
      r.boostEnergy = Math.max(0, r.boostEnergy - TRACK_CONFIG.boostDrainPerSecond * dt);
      r.boostActiveTime += dt;
      if (!wasBoosting) events.boostStarted.push(r.id);
    } else {
      r.isBoosting = false;
      r.boostActiveTime = 0;
      const regen =
        TRACK_CONFIG.boostPassiveRegen +
        draft * TRACK_CONFIG.boostDraftRegen +
        (r.speed > 45 ? 1.8 : 0);
      r.boostEnergy = Math.min(100, r.boostEnergy + regen * dt);
    }

    // Slope grade physics
    r.grade = getTrackGradeAtDistance(r.distance);
    const gradeForce = -r.grade * 46; // uphill slows slightly, downhill accelerates

    // Compute effective max speed
    let maxSpeed = r.trainSpec.stats.maxSpeed;
    if (!r.isPlayer) {
      maxSpeed *= diffCfg.aiSpeedScale;
      // Gentle fair rubber-banding so packs remain exciting
      if (player && !player.finished) {
        const delta = player.distance - r.distance;
        const normalized = Math.max(-1, Math.min(1, delta / 260));
        maxSpeed *= 1 + normalized * diffCfg.aiRubberBandStrength;
      }
    }

    if (r.isBoosting) {
      maxSpeed *= TRACK_CONFIG.boostSpeedMultiplier;
    }

    if (draft > 0) {
      maxSpeed *= 1 + draft * TRACK_CONFIG.maxDraftBonus;
    }

    if (activeObs) {
      // Stability mitigates a portion of maintenance penalty
      const stabilityRelief = (1 - activeObs.speedFactor) * (r.trainSpec.stats.stability * 0.24);
      maxSpeed *= Math.min(1, activeObs.speedFactor + stabilityRelief);
    }

    if (r.bumpTimer > 0) {
      maxSpeed *= 0.82;
    }

    // Longitudinal dynamics
    r.isBraking = brake && r.speed > 1;
    const baseAccel = r.trainSpec.stats.acceleration * (r.isPlayer ? 1 : diffCfg.aiAccelScale);
    if (accel && !brake) {
      // Authentic tapering power curve near top speed
      const ratio = Math.min(1, r.speed / Math.max(1, maxSpeed));
      const torqueFactor = r.isBoosting ? 1.55 : Math.max(0.28, 1.05 - ratio * 0.72);
      r.speed += (baseAccel * torqueFactor + gradeForce) * dt;
    } else if (brake) {
      r.speed -= (r.trainSpec.stats.braking - gradeForce * 0.35) * dt;
    } else {
      // Rolling resistance + aero drag
      const drag = 1.65 + r.speed * r.speed * 0.0014;
      r.speed += (-drag + gradeForce * 0.5) * dt;
    }

    // Soft speed ceiling when exiting boost or entering maintenance zone
    if (r.speed > maxSpeed) {
      const decelRate = activeObs ? 26 : 14;
      r.speed = Math.max(maxSpeed, r.speed - decelRate * dt);
    }
    r.speed = Math.max(0, r.speed);

    // Integrate distance & wheel rotation
    r.distance += r.speed * dt;
    r.wheelRotation += (r.speed / 0.52) * dt; // 0.52m wheel radius
    r.topSpeed = Math.max(r.topSpeed, r.speed);
    r.zone = getZoneAtDistance(r.distance);

    // Check finish line crossing
    if (!r.finished && r.distance >= TRACK_CONFIG.length) {
      r.finished = true;
      r.finishTime = raceTime;
      events.finishedRacers.push(r);
    }
  }

  // Pairwise side-swipe / rear-end collision resolution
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
        // Prevent overlap cleanly and impose mild bump penalty
        if (Math.abs(a.lanePosition - b.lanePosition) < 0.55) {
          trailer.distance = Math.max(0, leader.distance - TRACK_CONFIG.trainLength * 0.93);
          if (trailer.speed > leader.speed) {
            trailer.speed = leader.speed * 0.9;
          }
          if (trailer.bumpTimer <= 0) {
            trailer.collisions += 1;
            trailer.bumpTimer = 0.55;
          }
        } else {
          // Side-scrape bounce back subtly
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

  // Rank calculation (finished racers sorted by finishTime, active racers by distance)
  const sorted = [...racers].sort((a, b) => {
    if (a.finished && b.finished) {
      return (a.finishTime ?? 0) - (b.finishTime ?? 0);
    }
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
