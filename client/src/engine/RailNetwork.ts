import { TRACK_CONFIG, kmhToMs } from '../shared/constants';
import type {
  JunctionDef,
  JunctionState,
  RacerState,
  RoadCrossingDef,
  RoadCrossingState,
  SignalAspect,
  SignalBlockDef,
  SignalState,
  StationDef,
  StationState,
  SwitchDirection,
  TrackSegmentDef,
} from '../shared/types';

/**
 * Dynamic railway corridor segments (smooth natural transitions: 4 -> 2 -> 3 -> 2 -> 4 -> 2 -> 4).
 * Lane coordinates always remain in 0..3 space so parallel main rails align seamlessly!
 */
export const TRACK_SEGMENTS: TrackSegmentDef[] = [
  { id: 'seg-yard', start: -140, end: 480, lanes: [0, 1, 2, 3], speedLimitKmh: 260, label: 'Pinehurst Departure Yard' },
  { id: 'seg-viaduct', start: 480, end: 1180, lanes: [1, 2], speedLimitKmh: 270, label: 'Eagle Gorge Main Line' },
  { id: 'seg-midland', start: 1180, end: 1840, lanes: [1, 2, 3], speedLimitKmh: 240, label: 'Summit Village Corridor' },
  { id: 'seg-tunnel1', start: 1840, end: 2480, lanes: [1, 2], speedLimitKmh: 250, label: 'Ironspine Double Track' },
  { id: 'seg-valley', start: 2480, end: 3300, lanes: [0, 1, 2, 3], speedLimitKmh: 310, label: 'Cascade Express Straight' },
  { id: 'seg-summit', start: 3300, end: 3860, lanes: [1, 2], speedLimitKmh: 260, label: 'Summit Bore Double Track' },
  { id: 'seg-highland', start: 3860, end: 4650, lanes: [0, 1, 2, 3], speedLimitKmh: 300, label: 'Highland Meadow Corridor' },
  { id: 'seg-canyon', start: 4650, end: 5600, lanes: [1, 2], speedLimitKmh: 255, label: 'Highland Canyon Double Track' },
  { id: 'seg-finish', start: 5600, end: 6280, lanes: [0, 1, 2, 3], speedLimitKmh: 325, label: 'Alpine Finish Sprint' },
];

/**
 * Real physical railway junctions connecting segments.
 * Trains can ONLY switch tracks when traversing these junctions!
 */
export const JUNCTION_DEFS: JunctionDef[] = [
  {
    id: 'J1',
    name: 'Gorge Merge',
    approachStart: 280,
    bladeStart: 420,
    switchEnd: 510,
    type: 'converge',
    fromLanes: [0, 1, 2, 3],
    toLanes: [1, 2],
    routes: [
      { fromLane: 0, toLane: 1, direction: 'right', speedLimitKmh: 210 },
      { fromLane: 1, toLane: 1, direction: 'straight', speedLimitKmh: 260 },
      { fromLane: 2, toLane: 2, direction: 'straight', speedLimitKmh: 260 },
      { fromLane: 3, toLane: 2, direction: 'left', speedLimitKmh: 210 },
    ],
  },
  {
    id: 'J2',
    name: 'Midland Split',
    approachStart: 980,
    bladeStart: 1130,
    switchEnd: 1220,
    type: 'diverge',
    fromLanes: [1, 2],
    toLanes: [1, 2, 3],
    routes: [
      { fromLane: 1, toLane: 1, direction: 'straight', speedLimitKmh: 250 },
      { fromLane: 1, toLane: 2, direction: 'right', speedLimitKmh: 215 },
      { fromLane: 2, toLane: 2, direction: 'straight', speedLimitKmh: 250 },
      { fromLane: 2, toLane: 1, direction: 'left', speedLimitKmh: 215 },
      { fromLane: 2, toLane: 3, direction: 'right', speedLimitKmh: 195 },
    ],
  },
  {
    id: 'J3',
    name: 'Village Merge',
    approachStart: 1690,
    bladeStart: 1800,
    switchEnd: 1890,
    type: 'converge',
    fromLanes: [1, 2, 3],
    toLanes: [1, 2],
    routes: [
      { fromLane: 1, toLane: 1, direction: 'straight', speedLimitKmh: 245 },
      { fromLane: 2, toLane: 2, direction: 'straight', speedLimitKmh: 245 },
      { fromLane: 3, toLane: 2, direction: 'left', speedLimitKmh: 205 },
    ],
  },
  {
    id: 'J4',
    name: 'Cascade Split',
    approachStart: 2290,
    bladeStart: 2430,
    switchEnd: 2520,
    type: 'diverge',
    fromLanes: [1, 2],
    toLanes: [0, 1, 2, 3],
    routes: [
      { fromLane: 1, toLane: 0, direction: 'left', speedLimitKmh: 215 },
      { fromLane: 1, toLane: 1, direction: 'straight', speedLimitKmh: 280 },
      { fromLane: 1, toLane: 2, direction: 'right', speedLimitKmh: 230 },
      { fromLane: 2, toLane: 1, direction: 'left', speedLimitKmh: 230 },
      { fromLane: 2, toLane: 2, direction: 'straight', speedLimitKmh: 280 },
      { fromLane: 2, toLane: 3, direction: 'right', speedLimitKmh: 215 },
    ],
  },
  {
    id: 'J5',
    name: 'Summit Merge',
    approachStart: 3140,
    bladeStart: 3255,
    switchEnd: 3345,
    type: 'converge',
    fromLanes: [0, 1, 2, 3],
    toLanes: [1, 2],
    routes: [
      { fromLane: 0, toLane: 1, direction: 'right', speedLimitKmh: 210 },
      { fromLane: 1, toLane: 1, direction: 'straight', speedLimitKmh: 265 },
      { fromLane: 2, toLane: 2, direction: 'straight', speedLimitKmh: 265 },
      { fromLane: 3, toLane: 2, direction: 'left', speedLimitKmh: 210 },
    ],
  },
  {
    id: 'J6',
    name: 'Highland Fanout',
    approachStart: 3690,
    bladeStart: 3815,
    switchEnd: 3905,
    type: 'diverge',
    fromLanes: [1, 2],
    toLanes: [0, 1, 2, 3],
    routes: [
      { fromLane: 1, toLane: 0, direction: 'left', speedLimitKmh: 235 },
      { fromLane: 1, toLane: 1, direction: 'straight', speedLimitKmh: 290 },
      { fromLane: 1, toLane: 2, direction: 'right', speedLimitKmh: 245 },
      { fromLane: 2, toLane: 1, direction: 'left', speedLimitKmh: 245 },
      { fromLane: 2, toLane: 2, direction: 'straight', speedLimitKmh: 290 },
      { fromLane: 2, toLane: 3, direction: 'right', speedLimitKmh: 235 },
    ],
  },
  {
    id: 'J7',
    name: 'Canyon Merge',
    approachStart: 4470,
    bladeStart: 4600,
    switchEnd: 4690,
    type: 'converge',
    fromLanes: [0, 1, 2, 3],
    toLanes: [1, 2],
    routes: [
      { fromLane: 0, toLane: 1, direction: 'right', speedLimitKmh: 205 },
      { fromLane: 1, toLane: 1, direction: 'straight', speedLimitKmh: 255 },
      { fromLane: 2, toLane: 2, direction: 'straight', speedLimitKmh: 255 },
      { fromLane: 3, toLane: 2, direction: 'left', speedLimitKmh: 205 },
    ],
  },
  {
    id: 'J8',
    name: 'Finish Fanout',
    approachStart: 5430,
    bladeStart: 5560,
    switchEnd: 5650,
    type: 'diverge',
    fromLanes: [1, 2],
    toLanes: [0, 1, 2, 3],
    routes: [
      { fromLane: 1, toLane: 0, direction: 'left', speedLimitKmh: 235 },
      { fromLane: 1, toLane: 1, direction: 'straight', speedLimitKmh: 300 },
      { fromLane: 1, toLane: 2, direction: 'right', speedLimitKmh: 245 },
      { fromLane: 2, toLane: 1, direction: 'left', speedLimitKmh: 245 },
      { fromLane: 2, toLane: 2, direction: 'straight', speedLimitKmh: 300 },
      { fromLane: 2, toLane: 3, direction: 'right', speedLimitKmh: 235 },
    ],
  },
];

export const STATION_DEFS: StationDef[] = [
  {
    id: 'st-summit-village',
    name: 'Summit Village',
    start: 1500,
    end: 1690,
    lanes: [1, 2, 3],
    speedLimitKmh: 165,
    isStopChallenge: true,
  },
  {
    id: 'st-cascade-valley',
    name: 'Cascade Valley',
    start: 3010,
    end: 3175,
    lanes: [0, 1, 2, 3],
    speedLimitKmh: 175,
    isStopChallenge: true,
  },
  {
    id: 'st-highland-pass',
    name: 'Highland Pass',
    start: 4320,
    end: 4480,
    lanes: [0, 1, 2, 3],
    speedLimitKmh: 170,
    isStopChallenge: true,
  },
];

export const ROAD_CROSSING_DEFS: RoadCrossingDef[] = [
  { id: 'rc-ironspine', name: 'Ironspine Rd Crossing', distance: 2355, roadWidth: 11, lanes: [1, 2] },
  { id: 'rc-cascade', name: 'Valley Highway Crossing', distance: 2915, roadWidth: 12, lanes: [0, 1, 2, 3] },
  { id: 'rc-highland', name: 'Highland Crossing', distance: 4140, roadWidth: 11, lanes: [0, 1, 2, 3] },
];

/** Generate ordered signalling blocks per active lane across all segments (~320m each). */
export function buildSignalBlocks(): SignalBlockDef[] {
  const blocks: SignalBlockDef[] = [];
  const blockLen = 310;
  for (const seg of TRACK_SEGMENTS) {
    if (seg.start < 0) continue;
    const clampedEnd = Math.min(seg.end, TRACK_CONFIG.length);
    for (let s = seg.start; s < clampedEnd; s += blockLen) {
      const end = Math.min(clampedEnd, s + blockLen);
      for (const lane of seg.lanes) {
        blocks.push({
          id: `${seg.id}-${Math.round(s)}-L${lane}`,
          start: s,
          end,
          lane,
          signalDistance: Math.max(80, s),
        });
      }
    }
  }
  return blocks;
}

export const SIGNAL_BLOCKS: SignalBlockDef[] = buildSignalBlocks();

export function getSegmentAt(distance: number): TrackSegmentDef {
  for (const seg of TRACK_SEGMENTS) {
    if (distance >= seg.start && distance < seg.end) {
      return seg;
    }
  }
  return distance < 0 ? TRACK_SEGMENTS[0] : TRACK_SEGMENTS[TRACK_SEGMENTS.length - 1];
}

export function getActiveLanesAt(distance: number): number[] {
  return getSegmentAt(distance).lanes;
}

export function isLaneActiveAt(distance: number, lane: number): boolean {
  const lanes = getActiveLanesAt(distance);
  return lanes.includes(lane);
}

export function getUpcomingJunction(distance: number, lookAhead = 240): JunctionDef | null {
  for (const j of JUNCTION_DEFS) {
    if (distance >= j.approachStart - lookAhead && distance <= j.switchEnd) {
      return j;
    }
  }
  return null;
}

export function getJunctionAtBlades(distance: number): JunctionDef | null {
  for (const j of JUNCTION_DEFS) {
    if (distance >= j.bladeStart && distance <= j.switchEnd) {
      return j;
    }
  }
  return null;
}

export function getAvailableDirections(junction: JunctionDef, fromLane: number): SwitchDirection[] {
  const dirs = new Set<SwitchDirection>();
  for (const r of junction.routes) {
    if (r.fromLane === fromLane) dirs.add(r.direction);
  }
  const order: SwitchDirection[] = ['left', 'straight', 'right'];
  return order.filter((d) => dirs.has(d));
}

export function resolveJunctionRoute(
  junction: JunctionDef,
  fromLane: number,
  preferred: SwitchDirection,
) {
  const exact = junction.routes.find((r) => r.fromLane === fromLane && r.direction === preferred);
  if (exact) return exact;
  const straight = junction.routes.find((r) => r.fromLane === fromLane && r.direction === 'straight');
  if (straight) return straight;
  return junction.routes.find((r) => r.fromLane === fromLane) ?? null;
}

export function getStationAt(distance: number): StationDef | null {
  for (const st of STATION_DEFS) {
    if (distance >= st.start && distance <= st.end) return st;
  }
  return null;
}

export function getUpcomingStation(distance: number, lookAhead = 460): { station: StationDef; dist: number; isInside: boolean } | null {
  for (const st of STATION_DEFS) {
    if (distance >= st.start && distance <= st.end) {
      return { station: st, dist: 0, isInside: true };
    }
    const d = st.start - distance;
    if (d > 0 && d <= lookAhead) {
      return { station: st, dist: d, isInside: false };
    }
  }
  return null;
}

export function getUpcomingCrossing(distance: number, lookAhead = 360): { crossing: RoadCrossingDef; dist: number } | null {
  for (const c of ROAD_CROSSING_DEFS) {
    const d = c.distance - distance;
    if (d >= -12 && d <= lookAhead) {
      return { crossing: c, dist: Math.max(0, d) };
    }
  }
  return null;
}

/** Realistic railway speed limit combining track section, curve sharpness, station zone & junction turnout. */
export function computeSpeedLimitKmh(distance: number, absCurvature: number): number {
  const seg = getSegmentAt(distance);
  let limit = seg.speedLimitKmh;

  // Curve speed restriction (sharper curves enforce realistic slower limits)
  if (absCurvature > 0.011) {
    limit = Math.min(limit, 210);
  } else if (absCurvature > 0.0075) {
    limit = Math.min(limit, 245);
  }

  // Station platform approach restriction
  const st = getStationAt(distance);
  if (st) {
    limit = Math.min(limit, st.speedLimitKmh);
  }

  // Junction blade restriction
  const j = getJunctionAtBlades(distance);
  if (j) {
    limit = Math.min(limit, 235);
  }

  return limit;
}

export function createInitialJunctionStates(): Record<string, JunctionState> {
  const states: Record<string, JunctionState> = {};
  for (const j of JUNCTION_DEFS) {
    states[j.id] = {
      id: j.id,
      selectedDirection: 'straight',
      bladeAnim: 0,
      locked: false,
    };
  }
  return states;
}

export function createInitialStationStates(): Record<string, StationState> {
  const states: Record<string, StationState> = {};
  for (const st of STATION_DEFS) {
    states[st.id] = {
      id: st.id,
      playerStoppedTime: 0,
      stopCompleted: false,
      announcedArrival: false,
      announcedDeparture: false,
    };
  }
  return states;
}

export function createInitialCrossingStates(): Record<string, RoadCrossingState> {
  const states: Record<string, RoadCrossingState> = {};
  for (const c of ROAD_CROSSING_DEFS) {
    states[c.id] = {
      id: c.id,
      warningActive: false,
      barrierProgress: 0,
      flashPhase: 0,
      bellActive: false,
      nearestTrainEta: null,
    };
  }
  return states;
}

/**
 * Evaluates true block occupancy and computes 4-aspect railway signal states:
 * RED -> occupied immediately ahead
 * YELLOW -> next block occupied (prepare to stop)
 * DOUBLE_YELLOW -> two blocks ahead occupied (preliminary caution)
 * GREEN -> clear for 3+ blocks ahead
 */
export function evaluateBlockSignals(racers: RacerState[]): SignalState[] {
  const occupiedMap = new Map<string, boolean>();
  for (const block of SIGNAL_BLOCKS) {
    let occ = false;
    for (const r of racers) {
      if (r.finished && r.distance > TRACK_CONFIG.length + 120) continue;
      const laneClose = Math.abs(r.lanePosition - block.lane) < 0.65 || r.targetLane === block.lane;
      if (!laneClose) continue;
      const rear = r.distance - TRACK_CONFIG.trainLength;
      if (r.distance >= block.start && rear <= block.end) {
        occ = true;
        break;
      }
    }
    occupiedMap.set(block.id, occ);
  }

  const byLane = new Map<number, SignalBlockDef[]>();
  for (const b of SIGNAL_BLOCKS) {
    const arr = byLane.get(b.lane) ?? [];
    arr.push(b);
    byLane.set(b.lane, arr);
  }

  const results: SignalState[] = [];
  for (const [lane, laneBlocks] of byLane.entries()) {
    laneBlocks.sort((a, b) => a.start - b.start);
    for (let i = 0; i < laneBlocks.length; i++) {
      const b = laneBlocks[i];
      const occSelf = occupiedMap.get(b.id) ?? false;
      const occ1 = i + 1 < laneBlocks.length ? (occupiedMap.get(laneBlocks[i + 1].id) ?? false) : false;
      const occ2 = i + 2 < laneBlocks.length ? (occupiedMap.get(laneBlocks[i + 2].id) ?? false) : false;

      let aspect: SignalAspect = 'green';
      if (occSelf) {
        aspect = 'red';
      } else if (occ1) {
        aspect = 'yellow';
      } else if (occ2) {
        aspect = 'double_yellow';
      }

      results.push({
        blockId: b.id,
        lane,
        distance: b.signalDistance,
        aspect,
        occupied: occSelf,
      });
    }
  }

  return results;
}

export function getNextSignalForRacer(
  racer: RacerState,
  signals: SignalState[],
): SignalState | null {
  let best: SignalState | null = null;
  for (const s of signals) {
    if (s.lane !== racer.targetLane) continue;
    const dist = s.distance - racer.distance;
    if (dist > 0 && dist <= 520) {
      if (!best || dist < best.distance - racer.distance) {
        best = s;
      }
    }
  }
  return best;
}

export function updateRoadCrossings(
  crossings: Record<string, RoadCrossingState>,
  racers: RacerState[],
  dt: number,
): void {
  for (const def of ROAD_CROSSING_DEFS) {
    const state = crossings[def.id];
    let minEta: number | null = null;
    let trainOnCrossing = false;

    for (const r of racers) {
      if (r.distance - TRACK_CONFIG.trainLength <= def.distance + 16 && r.distance >= def.distance - 18) {
        trainOnCrossing = true;
        minEta = 0;
        break;
      }
      if (r.distance < def.distance) {
        const gap = def.distance - r.distance;
        const speed = Math.max(r.speed, kmhToMs(60));
        const eta = gap / speed;
        if (eta < 11 && (minEta === null || eta < minEta)) {
          minEta = eta;
        }
      }
    }

    state.nearestTrainEta = minEta;
    state.warningActive = trainOnCrossing || (minEta !== null && minEta < 9.0);
    state.bellActive = state.warningActive;

    const shouldClose = trainOnCrossing || (minEta !== null && minEta < 6.2);
    const targetBarrier = shouldClose ? 1 : 0;
    const speed = shouldClose ? 0.55 : 0.35;
    if (state.barrierProgress < targetBarrier) {
      state.barrierProgress = Math.min(targetBarrier, state.barrierProgress + dt * speed);
    } else if (state.barrierProgress > targetBarrier) {
      state.barrierProgress = Math.max(targetBarrier, state.barrierProgress - dt * speed);
    }

    if (state.warningActive) {
      state.flashPhase += dt * 7.5;
    } else {
      state.flashPhase = 0;
    }
  }
}

export function calculateStoppingDistance(speedMs: number, brakingDecel: number): number {
  if (speedMs <= 0.1 || brakingDecel <= 0.1) return 0;
  // Slightly conservative factor for realistic railway steel-on-steel braking margin
  return (speedMs * speedMs) / (2 * brakingDecel * 0.85);
}
