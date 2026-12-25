import { TRACK_CONFIG, kmhToMs, msToKmh } from '../shared/constants';
import type {
  AITrafficTrain,
  ScheduledStop,
  TimetableEntry,
  TrafficCategory,
} from '../shared/types';
import { STATION_DEFS } from './RailNetwork';

export function formatSimClock(totalSec: number): string {
  const base = 8 * 3600 + Math.floor(totalSec); // starts at 08:00:00
  const hh = Math.floor((base / 3600) % 24);
  const mm = Math.floor((base % 3600) / 60);
  const ss = base % 60;
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}:${String(ss).padStart(2, '0')}`;
}

export interface TrafficEvent {
  type: 'arriving' | 'doors_open' | 'departing';
  trainId: string;
  trainName: string;
  stationId: string;
  stationName: string;
  platformLane: number;
  message: string;
}

const ALL_STATIONS_SORTED = [
  { id: 'st-pinehurst', name: 'Pinehurst Terminal', distance: 120 },
  ...STATION_DEFS.map((st) => ({ id: st.id, name: st.name, distance: (st.start + st.end) * 0.5 })),
];

export function getNetworkStations() {
  return ALL_STATIONS_SORTED;
}

function makeStops(
  stationIds: string[],
  platformLane: number,
  direction: 1 | -1,
  startSec: number,
  cruiseMs: number,
  dwell: number,
): ScheduledStop[] {
  const list = stationIds
    .map((id) => ALL_STATIONS_SORTED.find((s) => s.id === id))
    .filter((s): s is NonNullable<typeof s> => Boolean(s));
  if (direction === -1) list.sort((a, b) => b.distance - a.distance);
  else list.sort((a, b) => a.distance - b.distance);

  const stops: ScheduledStop[] = [];
  let cursor = startSec;
  for (let i = 0; i < list.length; i++) {
    const st = list[i];
    if (i > 0) {
      const dist = Math.abs(st.distance - list[i - 1].distance);
      cursor += Math.round(dist / Math.max(12, cruiseMs * 0.78));
    }
    stops.push({
      stationId: st.id,
      stationName: st.name,
      distance: st.distance,
      platformLane,
      scheduledArrivalSec: cursor,
      scheduledDepartureSec: cursor + dwell,
      dwellSeconds: dwell,
    });
    cursor += dwell;
  }
  return stops;
}

interface TrainSeed {
  id: string;
  trainNumber: string;
  name: string;
  category: TrafficCategory;
  direction: 1 | -1;
  lane: number;
  startDistance: number;
  maxSpeedKmh: number;
  stopIds: string[];
  dwellSec: number;
  color: string;
  secondaryColor: string;
}

const TRAFFIC_SEEDS: TrainSeed[] = [
  {
    id: 'ai-local-1',
    trainNumber: '12011',
    name: 'Alpine Local',
    category: 'local',
    direction: 1,
    lane: 1,
    startDistance: 210,
    maxSpeedKmh: 155,
    stopIds: ['st-pinehurst', 'st-summit-village', 'st-cascade-valley', 'st-highland-pass'],
    dwellSec: 12,
    color: '#e6edf3',
    secondaryColor: '#2563eb',
  },
  {
    id: 'ai-express-1',
    trainNumber: '12240',
    name: 'Mountain Express',
    category: 'express',
    direction: -1,
    lane: 2,
    startDistance: 4950,
    maxSpeedKmh: 215,
    stopIds: ['st-highland-pass', 'st-cascade-valley', 'st-summit-village', 'st-pinehurst'],
    dwellSec: 10,
    color: '#203247',
    secondaryColor: '#f4a22c',
  },
  {
    id: 'ai-superfast-1',
    trainNumber: '20401',
    name: 'Summit Superfast',
    category: 'superfast',
    direction: 1,
    lane: 1,
    startDistance: 1380,
    maxSpeedKmh: 265,
    stopIds: ['st-pinehurst', 'st-cascade-valley', 'st-highland-pass'],
    dwellSec: 8,
    color: '#e8ecf0',
    secondaryColor: '#d63d30',
  },
  {
    id: 'ai-longdist-1',
    trainNumber: '14088',
    name: 'Valley Overnight',
    category: 'long_distance',
    direction: -1,
    lane: 2,
    startDistance: 3550,
    maxSpeedKmh: 185,
    stopIds: ['st-highland-pass', 'st-cascade-valley', 'st-summit-village', 'st-pinehurst'],
    dwellSec: 11,
    color: '#1f4d40',
    secondaryColor: '#d9a441',
  },
  {
    id: 'ai-freight-1',
    trainNumber: '50812',
    name: 'Timber Freight',
    category: 'freight',
    direction: 1,
    lane: 1,
    startDistance: 2740,
    maxSpeedKmh: 115,
    stopIds: [], // runs continuously through stations without stopping
    dwellSec: 0,
    color: '#463f38',
    secondaryColor: '#e08a24',
  },
  {
    id: 'ai-service-1',
    trainNumber: '90001',
    name: 'Rail Inspection Unit',
    category: 'service',
    direction: -1,
    lane: 2,
    startDistance: 1880,
    maxSpeedKmh: 125,
    stopIds: ['st-summit-village', 'st-pinehurst'],
    dwellSec: 9,
    color: '#f4c430',
    secondaryColor: '#1f242c',
  },
];

/**
 * Persistent bidirectional AI railway traffic manager, timetable scheduler,
 * block-headway guard, and platform reservation manager.
 */
export class TrafficManager {
  public readonly trains: AITrafficTrain[] = [];
  public simTimeSec = 0;
  private readonly reservedPlatforms = new Map<string, string>(); // "stationId:lane" -> trainId

  constructor() {
    for (const seed of TRAFFIC_SEEDS) {
      const maxSpeed = kmhToMs(seed.maxSpeedKmh);
      const stops = seed.stopIds.length > 0
        ? makeStops(seed.stopIds, seed.lane, seed.direction, 10, maxSpeed, seed.dwellSec)
        : [];
      const firstIdx = this.findNextStopIndex(seed.startDistance, seed.direction, stops);

      this.trains.push({
        id: seed.id,
        trainNumber: seed.trainNumber,
        name: seed.name,
        category: seed.category,
        direction: seed.direction,
        lane: seed.lane,
        distance: seed.startDistance,
        speed: maxSpeed * 0.5,
        maxSpeed,
        status: 'en_route',
        doorsOpen: false,
        doorTimer: 0,
        currentStopIndex: firstIdx,
        stops,
        originName: stops.length > 0 ? stops[0].stationName : seed.direction === 1 ? 'Pinehurst Yard' : 'Highland Depot',
        destinationName: stops.length > 0 ? stops[stops.length - 1].stationName : seed.direction === 1 ? 'Coastal Terminus' : 'Pinehurst Yard',
        color: seed.color,
        secondaryColor: seed.secondaryColor,
        reservedPlatformKey: null,
      });
    }
  }

  private findNextStopIndex(distance: number, dir: 1 | -1, stops: ScheduledStop[]): number {
    for (let i = 0; i < stops.length; i++) {
      if (dir === 1 && stops[i].distance >= distance - 12) return i;
      if (dir === -1 && stops[i].distance <= distance + 12) return i;
    }
    return 0;
  }

  public isPlatformReservedByOther(stationId: string, lane: number, trainId: string): boolean {
    const key = `${stationId}:${lane}`;
    const owner = this.reservedPlatforms.get(key);
    return owner !== undefined && owner !== trainId;
  }

  private reservePlatform(train: AITrafficTrain, stationId: string): boolean {
    const key = `${stationId}:${train.lane}`;
    if (this.isPlatformReservedByOther(stationId, train.lane, train.id)) return false;
    this.reservedPlatforms.set(key, train.id);
    train.reservedPlatformKey = key;
    return true;
  }

  private releasePlatform(train: AITrafficTrain): void {
    if (!train.reservedPlatformKey) return;
    if (this.reservedPlatforms.get(train.reservedPlatformKey) === train.id) {
      this.reservedPlatforms.delete(train.reservedPlatformKey);
    }
    train.reservedPlatformKey = null;
  }

  /** Safe headway check preventing two AI trains on the same track & direction from colliding. */
  private isAheadBlocked(train: AITrafficTrain, safeGap = 155): boolean {
    for (const other of this.trains) {
      if (other.id === train.id || other.lane !== train.lane || other.direction !== train.direction) continue;
      const ahead = (other.distance - train.distance) * train.direction;
      if (ahead > 0 && ahead < safeGap) return true;
    }
    return false;
  }

  public step(dt: number): TrafficEvent[] {
    this.simTimeSec += dt;
    const events: TrafficEvent[] = [];

    for (const tr of this.trains) {
      const nextStop = tr.stops[tr.currentStopIndex];

      // 1. Hold safely at red signal if train ahead on same lane/direction is too close
      if (tr.status === 'en_route' || tr.status === 'approaching' || tr.status === 'holding_signal') {
        if (this.isAheadBlocked(tr, 165)) {
          tr.status = 'holding_signal';
          tr.speed = Math.max(0, tr.speed - 18 * dt);
          tr.distance += tr.direction * tr.speed * dt;
          continue;
        }
        if (tr.status === 'holding_signal') tr.status = 'en_route';
      }

      // 2. Station arrival / door / departure sequence
      if (tr.status === 'doors_open') {
        tr.speed = 0;
        tr.doorsOpen = true;
        tr.doorTimer -= dt;
        if (tr.doorTimer <= 0) {
          tr.status = 'doors_closing';
          tr.doorTimer = 1.6;
        }
        continue;
      }

      if (tr.status === 'doors_closing') {
        tr.speed = 0;
        tr.doorsOpen = false;
        tr.doorTimer -= dt;
        if (tr.doorTimer <= 0) {
          this.releasePlatform(tr);
          tr.status = 'departing';
          tr.doorTimer = 2.0;
          if (nextStop) {
            events.push({
              type: 'departing',
              trainId: tr.id,
              trainName: tr.name,
              stationId: nextStop.stationId,
              stationName: nextStop.stationName,
              platformLane: tr.lane + 1,
              message: `${tr.trainNumber} ${tr.name} departing Platform ${tr.lane + 1}`,
            });
          }
          tr.currentStopIndex = (tr.currentStopIndex + 1) % Math.max(1, tr.stops.length);
        }
        continue;
      }

      if (tr.status === 'departing') {
        tr.doorTimer -= dt;
        tr.speed = Math.min(tr.maxSpeed, tr.speed + 7.5 * dt);
        tr.distance += tr.direction * tr.speed * dt;
        if (tr.doorTimer <= 0) tr.status = 'en_route';
        continue;
      }

      // 3. Approaching scheduled stop
      if (nextStop) {
        const distToStop = (nextStop.distance - tr.distance) * tr.direction;
        if (distToStop > 0 && distToStop < 260) {
          const gotPlatform = this.reservePlatform(tr, nextStop.stationId);
          if (!gotPlatform) {
            tr.status = 'holding_signal';
            tr.speed = Math.max(0, tr.speed - 14 * dt);
            tr.distance += tr.direction * tr.speed * dt;
            continue;
          }

          if (tr.status !== 'approaching') {
            tr.status = 'approaching';
            events.push({
              type: 'arriving',
              trainId: tr.id,
              trainName: tr.name,
              stationId: nextStop.stationId,
              stationName: nextStop.stationName,
              platformLane: tr.lane + 1,
              message: `${tr.trainNumber} ${tr.name} arriving at ${nextStop.stationName} · Platform ${tr.lane + 1}`,
            });
          }

          // Smooth deceleration profile matching stopping distance
          const targetSpeed = Math.min(tr.maxSpeed, Math.max(3.5, Math.sqrt(distToStop * 2.2)));
          if (tr.speed > targetSpeed) tr.speed = Math.max(targetSpeed, tr.speed - 14 * dt);
          else tr.speed = Math.min(targetSpeed, tr.speed + 6 * dt);

          tr.distance += tr.direction * tr.speed * dt;

          if (distToStop <= 6) {
            tr.distance = nextStop.distance;
            tr.speed = 0;
            tr.status = 'doors_open';
            tr.doorsOpen = true;
            tr.doorTimer = nextStop.dwellSeconds;
            events.push({
              type: 'doors_open',
              trainId: tr.id,
              trainName: tr.name,
              stationId: nextStop.stationId,
              stationName: nextStop.stationName,
              platformLane: tr.lane + 1,
              message: `${tr.trainNumber} ${tr.name} stopped at ${nextStop.stationName} · Doors Open`,
            });
          }
          continue;
        }
      }

      // 4. Normal cruising en route
      tr.status = 'en_route';
      tr.speed = Math.min(tr.maxSpeed, tr.speed + 8.5 * dt);
      tr.distance += tr.direction * tr.speed * dt;

      // Wrap smoothly at corridor terminals so persistent traffic never empties out
      if (tr.direction === 1 && tr.distance > TRACK_CONFIG.length + 60) {
        tr.distance = -40;
        tr.currentStopIndex = 0;
        this.releasePlatform(tr);
      } else if (tr.direction === -1 && tr.distance < -40) {
        tr.distance = TRACK_CONFIG.length + 40;
        tr.currentStopIndex = 0;
        this.releasePlatform(tr);
      }
    }

    return events;
  }

  public getTrainById(id: string): AITrafficTrain | null {
    return this.trains.find((t) => t.id === id) ?? null;
  }

  public getTimetableEntries(): TimetableEntry[] {
    return this.trains.map((tr) => {
      const nextStop = tr.stops[tr.currentStopIndex];
      return {
        id: tr.id,
        trainNumber: tr.trainNumber,
        name: tr.name,
        category: tr.category,
        direction: tr.direction === 1 ? 'NB' : 'SB',
        originName: tr.originName,
        destinationName: tr.destinationName,
        nextStationName: nextStop ? nextStop.stationName : 'Through Line',
        platformLabel: nextStop ? `PF ${tr.lane + 1}` : 'PASS',
        trackLabel: `T${tr.lane + 1}`,
        scheduledTime: nextStop ? formatSimClock(nextStop.scheduledArrivalSec) : 'LIVE',
        speedKmh: Math.round(msToKmh(tr.speed)),
        status: tr.status,
        doorsOpen: tr.doorsOpen,
      };
    });
  }
}
