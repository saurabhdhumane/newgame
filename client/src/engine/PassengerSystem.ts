import type {
  AITrafficTrain,
  CoachDef,
  CoachSeat,
  CrowdPassenger,
  PassengerLocation,
  TicketRecord,
} from '../shared/types';
import { getNetworkStations } from './TrafficManager';

export function buildCoachCatalog(trainId: string): CoachDef[] {
  // Deterministic occupancy seed based on train id so seats look realistically filled
  const seedBase = trainId.split('').reduce((acc, ch) => acc + ch.charCodeAt(0), 0);
  const makeSeats = (coachId: string, rows: number, salt: number): CoachSeat[] => {
    const seats: CoachSeat[] = [];
    for (let r = 1; r <= rows; r++) {
      for (const side of ['left', 'right'] as const) {
        for (const col of side === 'left' ? ['A', 'B'] : ['C', 'D']) {
          const occupied = ((seedBase + salt + r * 7 + col.charCodeAt(0)) % 5) === 0;
          seats.push({
            seatId: `${coachId}-${r}${col}`,
            label: `${r}${col}`,
            row: r,
            side,
            occupied,
            reservedByPlayer: false,
          });
        }
      }
    }
    return seats;
  };

  return [
    { coachId: 'A1', label: 'A1 · Executive Chair Car', type: 'executive_chair', fareMultiplier: 1.6, seats: makeSeats('A1', 5, 3) },
    { coachId: 'B1', label: 'B1 · AC Sleeper Berth', type: 'sleeper', fareMultiplier: 1.25, seats: makeSeats('B1', 5, 11) },
    { coachId: 'C1', label: 'C1 · Second Class Chair', type: 'economy', fareMultiplier: 1.0, seats: makeSeats('C1', 5, 23) },
  ];
}

export function calculateTicketFare(fromStationId: string, toStationId: string, coachMultiplier: number): number {
  const stations = getNetworkStations();
  const a = stations.find((s) => s.id === fromStationId);
  const b = stations.find((s) => s.id === toStationId);
  const distKm = a && b ? Math.max(1, Math.abs(b.distance - a.distance) / 1000) : 2;
  return Math.round((35 + distKm * 18) * coachMultiplier);
}

export function issueTicket(
  train: AITrafficTrain,
  fromStationId: string,
  toStationId: string,
  coach: CoachDef,
  seat: CoachSeat,
): TicketRecord {
  const stations = getNetworkStations();
  const fromSt = stations.find((s) => s.id === fromStationId)!;
  const toSt = stations.find((s) => s.id === toStationId)!;
  const fareCredits = calculateTicketFare(fromStationId, toStationId, coach.fareMultiplier);
  const pnr = `RR${String(Math.floor(100000 + Math.random() * 899999))}`;
  return {
    pnr,
    trainId: train.id,
    trainNumber: train.trainNumber,
    trainName: train.name,
    fromStationId: fromSt.id,
    fromStationName: fromSt.name,
    toStationId: toSt.id,
    toStationName: toSt.name,
    coachId: coach.coachId,
    coachLabel: coach.label,
    seatId: seat.seatId,
    seatLabel: seat.label,
    platformLane: train.lane,
    fareCredits,
    status: 'booked',
  };
}

/**
 * Strict real-world boarding guard: prevents teleporting onto moving trains or closed doors!
 */
export function canBoardTrain(train: AITrafficTrain | null, ticket: TicketRecord | null): boolean {
  if (!train || !ticket) return false;
  if (train.id !== ticket.trainId) return false;
  if (Math.abs(train.speed) > 0.5) return false;
  if (!train.doorsOpen) return false;
  return true;
}

export function canExitTrain(train: AITrafficTrain | null): boolean {
  if (!train) return false;
  return Math.abs(train.speed) <= 0.5 && train.doorsOpen;
}

export interface CharacterInput {
  forward: boolean;
  backward: boolean;
  left: boolean;
  right: boolean;
  run: boolean;
  jump: boolean;
}

/**
 * Collision-aware controllable human passenger state spanning both station platforms
 * and the 2-coach walkable train interior corridor.
 */
export class PassengerController {
  public location: PassengerLocation = 'platform';
  public cameraView: 'first_person' | 'third_person' = 'first_person';
  public x = 0;
  public y = 0;
  public z = 0;
  public yaw = 0;
  public velY = 0;
  public isMoving = false;
  public isRunning = false;
  public walkAnimPhase = 0;

  public resetToPlatform(): void {
    this.location = 'platform';
    this.x = 0;
    this.y = 0;
    this.z = 0;
    this.yaw = 0;
    this.velY = 0;
    this.isMoving = false;
  }

  public enterInterior(): void {
    this.location = 'interior';
    this.x = 0; // aisle centerline
    this.y = 0;
    this.z = 7.5; // near boarding vestibule door
    this.yaw = 0;
    this.velY = 0;
  }

  public sitInSeat(side: 'left' | 'right', z: number): void {
    this.location = 'seated';
    this.x = side === 'left' ? -0.95 : 0.95;
    this.z = z;
    this.y = -0.35;
    this.isMoving = false;
  }

  public standFromSeat(): void {
    this.location = 'interior';
    this.x = 0;
    this.y = 0;
  }

  public update(input: CharacterInput, dt: number): void {
    if (this.location === 'seated') {
      this.isMoving = false;
      return;
    }

    const turnRate = 2.1;
    if (input.left) this.yaw += turnRate * dt;
    if (input.right) this.yaw -= turnRate * dt;

    let move = 0;
    if (input.forward) move += 1;
    if (input.backward) move -= 1;

    this.isRunning = input.run && move !== 0;
    const speed = this.isRunning ? 5.6 : 3.1;
    this.isMoving = move !== 0;

    if (this.isMoving) {
      this.walkAnimPhase += dt * (this.isRunning ? 12 : 7.5);
      this.x -= Math.sin(this.yaw) * move * speed * dt;
      this.z -= Math.cos(this.yaw) * move * speed * dt;
    }

    // Jump & gravity
    if (input.jump && this.y <= 0.01) {
      this.velY = 4.6;
    }
    this.velY -= 12.5 * dt;
    this.y = Math.max(0, this.y + this.velY * dt);
    if (this.y <= 0) this.velY = 0;

    // Collision-aware walkable bounds
    if (this.location === 'interior') {
      // Narrow central aisle between seats across 2 connected coaches + gangway
      this.x = Math.max(-0.62, Math.min(0.62, this.x));
      this.z = Math.max(-13.5, Math.min(9.5, this.z));
    } else {
      // Platform bounds
      this.x = Math.max(-2.2, Math.min(2.2, this.x));
      this.z = Math.max(-32, Math.min(32, this.z));
    }
  }
}

/**
 * Lightweight station & coach crowd AI state machine synced to real train arrivals/doors.
 */
export class CrowdAISystem {
  public readonly passengers: CrowdPassenger[] = [];

  constructor(density: 'low' | 'medium' | 'high' = 'medium') {
    const count = density === 'low' ? 6 : density === 'high' ? 18 : 12;
    const palette = [0x3b82f6, 0xd63d30, 0xf4a22c, 0x10b981, 0x64748b, 0xe8edf2];
    const stations = getNetworkStations();
    for (let i = 0; i < count; i++) {
      const st = stations[i % stations.length];
      this.passengers.push({
        id: `npc-${i}`,
        stationId: st.id,
        state: i % 3 === 0 ? 'entering' : 'waiting',
        x: (i % 2 === 0 ? -1.4 : 1.4),
        z: -16 + (i / count) * 32,
        targetZ: -10 + ((i * 7) % 20),
        colorHex: palette[i % palette.length],
        animPhase: i * 1.1,
      });
    }
  }

  public update(trains: AITrafficTrain[], dt: number): void {
    for (const p of this.passengers) {
      p.animPhase += dt * 4.5;
      const dockedTrain = trains.find(
        (t) => t.doorsOpen && t.stops[t.currentStopIndex]?.stationId === p.stationId,
      );

      if (p.state === 'entering') {
        const dz = p.targetZ - p.z;
        if (Math.abs(dz) < 0.6) p.state = 'waiting';
        else p.z += Math.sign(dz) * 1.6 * dt;
      } else if (p.state === 'waiting') {
        if (dockedTrain) p.state = 'boarding';
      } else if (p.state === 'boarding') {
        if (!dockedTrain) {
          p.state = 'waiting';
        } else {
          // Walk cleanly toward boarding door
          p.z += (0 - p.z) * Math.min(1, dt * 1.5);
          if (Math.abs(p.z) < 1.2) p.state = 'seated';
        }
      } else if (p.state === 'seated') {
        if (!dockedTrain) p.state = 'alighting';
      } else if (p.state === 'alighting') {
        p.z += (p.targetZ - p.z) * Math.min(1, dt * 1.4);
        if (Math.abs(p.z - p.targetZ) < 1.0) p.state = 'waiting';
      }
    }
  }
}
