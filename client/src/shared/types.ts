export type DifficultyLevel = 'easy' | 'medium' | 'hard' | 'expert';

export type CameraMode = 'close' | 'wide' | 'cabin' | 'front' | 'side' | 'elevated';

export type GraphicsQuality = 'low' | 'medium' | 'high' | 'ultra';

export type WeatherType = 'clear' | 'cloudy' | 'rain' | 'heavy_rain' | 'fog' | 'storm' | 'snow';

export type TimeOfDay = 'morning' | 'afternoon' | 'sunset' | 'night';

export type CrashSeverity = 'none' | 'minor' | 'major' | 'critical';

export type RacePhase =
  | 'menu'
  | 'loading'
  | 'countdown'
  | 'racing'
  | 'paused'
  | 'crashed'
  | 'finished';

export type ZoneType = 'normal' | 'tunnel' | 'bridge' | 'station' | 'crossing';

export type GameModeId =
  | 'singleplayer'
  | 'practice'
  | 'timetrial'
  | 'longjourney'
  | 'freedrive'
  | 'survival'
  | 'weatherchallenge'
  | 'passenger'
  | 'multiplayer';

export type SignalAspect = 'green' | 'double_yellow' | 'yellow' | 'red';

export type SwitchDirection = 'left' | 'straight' | 'right';

export interface TrainStats {
  /** Top cruising speed in m/s (without boost). */
  maxSpeed: number;
  /** Peak acceleration in m/s². */
  acceleration: number;
  /** Peak braking deceleration in m/s². */
  braking: number;
  /** Turnout tracking stability & lateral comfort multiplier (1.0 = baseline). */
  handling: number;
  /** Stability factor reducing overspeed/curve wear & derailment risk (0..1). */
  stability: number;
  /** Total articulated consist mass in metric tons (affects momentum & stopping distance). */
  massTons: number;
}

export interface TrainLivery {
  primary: string;
  secondary: string;
  accent: string;
  roof: string;
  undercarriage: string;
  stripe: string;
}

export interface TrainSpec {
  id: string;
  name: string;
  category: string;
  number: string;
  stats: TrainStats;
  livery: TrainLivery;
}

export interface DerailCarOffset {
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
  roll: number;
}

export interface CrashReport {
  severity: Exclude<CrashSeverity, 'none'>;
  reason: string;
  location: string;
  distanceTravelled: number;
  finalSpeedKmh: number;
  timeSurvived: number;
  rankBeforeCrash: number;
  totalRacers: number;
  derailed: boolean;
}

export interface TrackZone {
  start: number;
  end: number;
  type: 'tunnel' | 'bridge';
  name: string;
}

export interface TrackSegmentDef {
  id: string;
  start: number;
  end: number;
  lanes: number[];
  speedLimitKmh: number;
  label: string;
}

export interface JunctionRoute {
  fromLane: number;
  toLane: number;
  direction: SwitchDirection;
  speedLimitKmh: number;
}

export interface JunctionDef {
  id: string;
  name: string;
  approachStart: number;
  bladeStart: number;
  switchEnd: number;
  type: 'diverge' | 'converge';
  fromLanes: number[];
  toLanes: number[];
  routes: JunctionRoute[];
}

export interface JunctionState {
  id: string;
  selectedDirection: SwitchDirection;
  bladeAnim: number;
  locked: boolean;
}

export interface SignalBlockDef {
  id: string;
  start: number;
  end: number;
  lane: number;
  signalDistance: number;
}

export interface SignalState {
  blockId: string;
  lane: number;
  distance: number;
  aspect: SignalAspect;
  occupied: boolean;
}

export interface StationDef {
  id: string;
  name: string;
  start: number;
  end: number;
  lanes: number[];
  speedLimitKmh: number;
  isStopChallenge: boolean;
}

export interface StationState {
  id: string;
  playerStoppedTime: number;
  stopCompleted: boolean;
  announcedArrival: boolean;
  announcedDeparture: boolean;
}

export interface RoadCrossingDef {
  id: string;
  name: string;
  distance: number;
  roadWidth: number;
  lanes: number[];
}

export interface RoadCrossingState {
  id: string;
  warningActive: boolean;
  barrierProgress: number;
  flashPhase: number;
  bellActive: boolean;
  nearestTrainEta: number | null;
}

export interface TrackObstacle {
  id: string;
  distance: number;
  lane: number;
  length: number;
  type: 'maintenance' | 'speed_limit';
  speedFactor: number;
}

export interface RacerState {
  id: string;
  name: string;
  isPlayer: boolean;
  trainSpec: TrainSpec;
  distance: number;
  speed: number;
  lanePosition: number;
  targetLane: number;
  switchProgress: number;
  switchFromLane: number;
  switchDuration: number;
  inJunctionId: string | null;
  boostEnergy: number;
  isBoosting: boolean;
  boostActiveTime: number;
  isBraking: boolean;
  emergencyBrake: boolean;
  throttleNotch: number;
  brakePressureBar: number;
  headlightsOn: boolean;
  /** Structural health / integrity (0..100). */
  health: number;
  crashed: boolean;
  crashSeverity: CrashSeverity;
  crashTimer: number;
  derailOffsets: DerailCarOffset[];
  inHazard: boolean;
  draftAmount: number;
  grade: number;
  curvature: number;
  speedLimitKmh: number;
  isOverspeed: boolean;
  rollAngle: number;
  suspensionBounce: number;
  wheelRotation: number;
  rank: number;
  finished: boolean;
  finishTime: number | null;
  topSpeed: number;
  overtakes: number;
  collisions: number;
  spadCount: number;
  stationStops: number;
  bumpTimer: number;
  lastSpadBlockId: string | null;
  aiDecisionTimer: number;
  aiThrottle: number;
  aiBoost: boolean;
  zone: ZoneType;
  lastRank: number;
  hazardAhead: boolean;
  hazardAheadDist: number | null;
  pendingJunctionDir: SwitchDirection;
  upcomingSignalAspect: SignalAspect;
  upcomingSignalDist: number | null;
  stoppingDistance: number;
  brakeWarning: boolean;
}

export interface MinimapPoint {
  x: number;
  z: number;
}

export interface MinimapRacer {
  id: string;
  name: string;
  color: string;
  x: number;
  z: number;
  isPlayer: boolean;
  rank: number;
  crashed?: boolean;
}

export interface RacerHudEntry {
  id: string;
  name: string;
  trainName: string;
  color: string;
  rank: number;
  isPlayer: boolean;
  progress: number;
  gapMeters: number;
  speedKmh: number;
  finished: boolean;
  crashed: boolean;
  finishTime: number | null;
  topSpeedKmh: number;
  overtakes: number;
  collisions: number;
  spadCount: number;
  stationStops: number;
}

export interface HudJunctionInfo {
  id: string;
  name: string;
  type: 'diverge' | 'converge';
  distance: number;
  selectedDirection: SwitchDirection;
  availableDirections: SwitchDirection[];
  locked: boolean;
  canSwitchNow: boolean;
}

export interface HudStationInfo {
  name: string;
  distance: number;
  isInside: boolean;
  stopCompleted: boolean;
  stoppedProgress: number;
  speedLimitKmh: number;
}

export interface HudCrossingInfo {
  name: string;
  distance: number;
  active: boolean;
}

export interface HudSnapshot {
  phase: RacePhase;
  mode: GameModeId;
  difficulty: DifficultyLevel;
  weather: WeatherType;
  timeOfDay: TimeOfDay;
  countdownValue: number;
  raceTime: number;
  speedKmh: number;
  maxSpeedKmh: number;
  speedLimitKmh: number;
  isOverspeed: boolean;
  health: number;
  crashReport: CrashReport | null;
  boostEnergy: number;
  isBoosting: boolean;
  isBraking: boolean;
  emergencyBrake: boolean;
  throttleNotch: number;
  brakePressureBar: number;
  headlightsOn: boolean;
  trainStatus: 'STOPPED' | 'ACCEL' | 'CRUISE' | 'BRAKING' | 'EMERG BRAKE' | 'BOOST' | 'SPAD PENALTY' | 'DERAILED';
  inHazard: boolean;
  hazardAhead: boolean;
  hazardAheadDist: number | null;
  draftAmount: number;
  rank: number;
  totalRacers: number;
  distance: number;
  trackLength: number;
  progress: number;
  currentLane: number;
  activeLaneCount: number;
  laneCount: number;
  zone: ZoneType;
  biomeName: string;
  cameraMode: CameraMode;
  fps: number;
  racers: RacerHudEntry[];
  minimapRacers: MinimapRacer[];
  checkpointIndex: number;
  totalCheckpoints: number;
  upcomingSignal: SignalAspect;
  upcomingSignalDist: number | null;
  stoppingDistance: number;
  brakeWarning: boolean;
  spadCount: number;
  stationStops: number;
  upcomingJunction: HudJunctionInfo | null;
  upcomingStation: HudStationInfo | null;
  upcomingCrossing: HudCrossingInfo | null;
  callout: { text: string; tone: 'neutral' | 'accent' | 'warning' } | null;
}

export interface AudioSettings {
  masterVolume: number;
  engineVolume: number;
  sfxVolume: number;
  musicVolume: number;
  muted: boolean;
}

export interface GameSettings {
  graphics: GraphicsQuality;
  difficulty: DifficultyLevel;
  weather: WeatherType;
  timeOfDay: TimeOfDay;
  selectedTrainId: string;
  playerName: string;
  audio: AudioSettings;
}

export interface InputState {
  accelerate: boolean;
  brake: boolean;
  emergencyBrake: boolean;
  leftPressed: boolean;
  rightPressed: boolean;
  boost: boolean;
  horn: boolean;
  toggleLights: boolean;
}

export interface DifficultyConfig {
  label: string;
  description: string;
  aiSpeedScale: number;
  aiAccelScale: number;
  aiReactionInterval: number;
  aiBoostThreshold: number;
  aiRubberBandStrength: number;
  aiHazardAvoidance: number;
}

export interface GraphicsPreset {
  label: string;
  maxPixelRatio: number;
  shadows: boolean;
  shadowMapSize: number;
  treeDensity: number;
  fogScale: number;
  particleScale: number;
  antialias: boolean;
}

// Phase 3 authoritative multiplayer synchronization contracts
export interface MultiplayerPlayerSlot {
  socketId: string;
  name: string;
  trainId: string;
  ready: boolean;
  isHost: boolean;
}

export interface MultiplayerCrashSync {
  socketId: string;
  severity: CrashSeverity;
  distance: number;
  reason: string;
  eliminated: boolean;
}

export interface NetworkRailwaySnapshot {
  tick: number;
  weather: WeatherType;
  timeOfDay: TimeOfDay;
  junctions: Record<string, { selectedDirection: SwitchDirection; locked: boolean }>;
  signals: Array<{ blockId: string; aspect: SignalAspect; occupied: boolean }>;
  crossings: Array<{ id: string; warningActive: boolean; barrierProgress: number }>;
  crashes: MultiplayerCrashSync[];
}

export interface MultiplayerRoomState {
  roomCode: string;
  trackId: string;
  status: 'lobby' | 'countdown' | 'racing' | 'finished';
  players: MultiplayerPlayerSlot[];
  railwayState?: NetworkRailwaySnapshot;
}

// --- Open World AI Traffic, Timetable, Passenger & Career Contracts ---

export type TrafficCategory =
  | 'local'
  | 'express'
  | 'superfast'
  | 'long_distance'
  | 'freight'
  | 'service';

export type TrafficStatus =
  | 'en_route'
  | 'approaching'
  | 'stopped'
  | 'doors_open'
  | 'doors_closing'
  | 'departing'
  | 'holding_signal';

export interface ScheduledStop {
  stationId: string;
  stationName: string;
  distance: number;
  platformLane: number;
  scheduledArrivalSec: number;
  scheduledDepartureSec: number;
  dwellSeconds: number;
}

export interface AITrafficTrain {
  id: string;
  trainNumber: string;
  name: string;
  category: TrafficCategory;
  direction: 1 | -1; // 1 = northbound (0 -> 6000m), -1 = southbound (6000 -> 0m)
  lane: number;
  distance: number;
  speed: number;
  maxSpeed: number;
  status: TrafficStatus;
  doorsOpen: boolean;
  doorTimer: number;
  currentStopIndex: number;
  stops: ScheduledStop[];
  originName: string;
  destinationName: string;
  color: string;
  secondaryColor: string;
  /** Currently reserved platform key (stationId:lane) or null. */
  reservedPlatformKey: string | null;
}

export interface TimetableEntry {
  id: string;
  trainNumber: string;
  name: string;
  category: TrafficCategory;
  direction: 'NB' | 'SB';
  originName: string;
  destinationName: string;
  nextStationName: string;
  platformLabel: string;
  trackLabel: string;
  scheduledTime: string;
  speedKmh: number;
  status: TrafficStatus;
  doorsOpen: boolean;
}

export interface CoachSeat {
  seatId: string;
  label: string;
  row: number;
  side: 'left' | 'right';
  occupied: boolean;
  reservedByPlayer: boolean;
}

export interface CoachDef {
  coachId: string;
  label: string;
  type: 'executive_chair' | 'sleeper' | 'economy';
  fareMultiplier: number;
  seats: CoachSeat[];
}

export interface TicketRecord {
  pnr: string;
  trainId: string;
  trainNumber: string;
  trainName: string;
  fromStationId: string;
  fromStationName: string;
  toStationId: string;
  toStationName: string;
  coachId: string;
  coachLabel: string;
  seatId: string;
  seatLabel: string;
  platformLane: number;
  fareCredits: number;
  status: 'booked' | 'boarded' | 'completed';
}

export type PassengerLocation = 'platform' | 'interior' | 'seated' | 'exited';

export type CrowdState = 'entering' | 'waiting' | 'boarding' | 'seated' | 'alighting' | 'exiting';

export interface CrowdPassenger {
  id: string;
  stationId: string;
  state: CrowdState;
  x: number;
  z: number;
  targetZ: number;
  colorHex: number;
  animPhase: number;
}

export interface PassengerJourneySnapshot {
  active: boolean;
  location: PassengerLocation;
  cameraView: 'first_person' | 'third_person';
  ticket: TicketRecord | null;
  activeStationName: string;
  boardedTrainName: string | null;
  boardedTrainSpeedKmh: number;
  boardedTrainDoorsOpen: boolean;
  boardedTrainStatus: TrafficStatus | null;
  nextStopName: string | null;
  distanceToDestM: number | null;
  nearDoorPrompt: string | null;
  canBoardNow: boolean;
  canSitNow: boolean;
  canExitNow: boolean;
  playerCoachLabel: string;
  announcement: string | null;
  walkPos: { x: number; z: number };
}

export type CareerRankId =
  | 'trainee'
  | 'assistant'
  | 'passenger_driver'
  | 'express_driver'
  | 'senior_loco';

export interface CareerMissionDef {
  id: string;
  title: string;
  description: string;
  xpReward: number;
  creditReward: number;
  minRank: CareerRankId;
}

export interface CareerStats {
  totalRaces: number;
  racesWon: number;
  totalDistanceKm: number;
  totalStationStops: number;
  totalPassengerJourneys: number;
  totalSpads: number;
  totalCrashes: number;
  emergencyBrakesCompleted: number;
  bestTimeSec: number | null;
}

export interface CareerProfile {
  xp: number;
  credits: number;
  rankId: CareerRankId;
  safetyScore: number; // 0..100
  completedMissionIds: string[];
  achievements: string[];
  unlockedTrainIds: string[];
  stats: CareerStats;
}

export interface MultiplayerTrafficSync {
  simTimeSec: number;
  trains: Array<{
    id: string;
    lane: number;
    distance: number;
    speed: number;
    status: TrafficStatus;
    doorsOpen: boolean;
  }>;
  passengers: Array<{
    socketId: string;
    location: PassengerLocation;
    stationId?: string;
    trainId?: string;
    coachId?: string;
    seatId?: string;
  }>;
}
