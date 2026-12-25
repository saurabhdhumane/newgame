export type DifficultyLevel = 'easy' | 'medium' | 'hard' | 'expert';

export type CameraMode = 'close' | 'wide' | 'cabin' | 'front' | 'side' | 'elevated';

export type GraphicsQuality = 'low' | 'medium' | 'high' | 'ultra';

export type RacePhase =
  | 'menu'
  | 'loading'
  | 'countdown'
  | 'racing'
  | 'paused'
  | 'finished';

export type ZoneType = 'normal' | 'tunnel' | 'bridge' | 'station' | 'crossing';

export type GameModeId = 'singleplayer' | 'practice' | 'timetrial' | 'multiplayer';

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
  /** Stability factor reducing overspeed/curve wear & wobble (0..1). */
  stability: number;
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
  /** Active track lane indices (in 0..3 coordinate space so rails align naturally). */
  lanes: number[];
  /** Base speed limit in km/h for this corridor section. */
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
  /** Distance where driver receives approach warning and can pre-select switch direction. */
  approachStart: number;
  /** Physical distance where animated turnout switch blades begin. */
  bladeStart: number;
  /** Physical distance where the turnout finishes joining target track. */
  switchEnd: number;
  type: 'diverge' | 'converge';
  fromLanes: number[];
  toLanes: number[];
  routes: JunctionRoute[];
}

export interface JunctionState {
  id: string;
  /** Currently lined route direction chosen by the player/signaller. */
  selectedDirection: SwitchDirection;
  /** Animated blade interpolation (0 = straight/leftmost, 1 = alternate). */
  bladeAnim: number;
  /** True once a train occupies the physical blades (interlocking prevents mid-train flipping). */
  locked: boolean;
}

export interface SignalBlockDef {
  id: string;
  start: number;
  end: number;
  lane: number;
  /** Distance of the physical signal post guarding entry to this block. */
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
  /** Start of platform. */
  start: number;
  /** End of platform. */
  end: number;
  /** Active lanes at this station. */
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
  /** 0 = open (vertical), 1 = closed (horizontal). */
  barrierProgress: number;
  flashPhase: number;
  bellActive: boolean;
  nearestTrainEta: number | null;
}

export interface TrackObstacle {
  id: string;
  /** Longitudinal distance along track centerline in meters. */
  distance: number;
  /** Track lane index (0..3). */
  lane: number;
  /** Length of the maintenance/hazard zone in meters. */
  length: number;
  type: 'maintenance' | 'speed_limit';
  /** Maximum recommended speed factor (0..1) inside this zone. */
  speedFactor: number;
}

export interface RacerState {
  id: string;
  name: string;
  isPlayer: boolean;
  trainSpec: TrainSpec;
  /** Distance traveled along the spline in meters. */
  distance: number;
  /** Current forward speed in m/s. */
  speed: number;
  /** Current continuous lane coordinate (0..3). */
  lanePosition: number;
  /** Target discrete lane index (0..3). */
  targetLane: number;
  /** Lane switch progress (0..1) when traversing a junction turnout. */
  switchProgress: number;
  switchFromLane: number;
  switchDuration: number;
  /** True while physically traversing a junction turnout. */
  inJunctionId: string | null;
  /** Boost energy reserve (0..100). */
  boostEnergy: number;
  isBoosting: boolean;
  boostActiveTime: number;
  isBraking: boolean;
  /** Smooth throttle notch (0..1) for physics & cabin lever. */
  throttleNotch: number;
  /** Brake pipe pressure in BAR (5.0 = released, ~2.8 = emergency/full). */
  brakePressureBar: number;
  /** Whether headlights are enabled. */
  headlightsOn: boolean;
  /** Whether currently inside an obstacle / maintenance zone. */
  inHazard: boolean;
  /** Slipstream draft strength (0..1). */
  draftAmount: number;
  /** Current track elevation grade (dy/ds). */
  grade: number;
  /** Current spline curvature (signed). */
  curvature: number;
  /** Current effective speed limit (km/h). */
  speedLimitKmh: number;
  /** True if exceeding active speed limit by > 8 km/h. */
  isOverspeed: boolean;
  /** Current lateral roll angle in radians for realistic banking & leaning. */
  rollAngle: number;
  /** Subtle cabin suspension vibration amplitude (0..1). */
  suspensionBounce: number;
  /** Accumulated wheel rotation in radians. */
  wheelRotation: number;
  /** Current race position (1..N). */
  rank: number;
  /** Whether crossed finish line. */
  finished: boolean;
  finishTime: number | null;
  topSpeed: number;
  overtakes: number;
  collisions: number;
  spadCount: number; // Signals Passed At Danger (Red)
  stationStops: number;
  /** Brief speed bump/hit stun timer after clipping another train or SPAD. */
  bumpTimer: number;
  /** Cooldown preventing repeated SPAD triggers for the same signal. */
  lastSpadBlockId: string | null;
  /** AI decision timer. */
  aiDecisionTimer: number;
  aiThrottle: number;
  aiBoost: boolean;
  /** Current track zone. */
  zone: ZoneType;
  lastRank: number;
  hazardAhead: boolean;
  hazardAheadDist: number | null;
  /** Pre-selected junction switch direction requested by this train. */
  pendingJunctionDir: SwitchDirection;
  /** Last signal aspect encountered directly ahead. */
  upcomingSignalAspect: SignalAspect;
  upcomingSignalDist: number | null;
  /** Computed braking stopping distance in meters at current speed. */
  stoppingDistance: number;
  /** True when stopping distance exceeds distance to a RED signal. */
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
  stoppedProgress: number; // 0..1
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
  countdownValue: number;
  raceTime: number;
  speedKmh: number;
  maxSpeedKmh: number;
  speedLimitKmh: number;
  isOverspeed: boolean;
  boostEnergy: number;
  isBoosting: boolean;
  isBraking: boolean;
  throttleNotch: number;
  brakePressureBar: number;
  headlightsOn: boolean;
  trainStatus: 'STOPPED' | 'ACCEL' | 'CRUISE' | 'BRAKING' | 'BOOST' | 'SPAD PENALTY';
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
  cameraMode: CameraMode;
  fps: number;
  racers: RacerHudEntry[];
  minimapRacers: MinimapRacer[];
  checkpointIndex: number;
  totalCheckpoints: number;
  /** Simulation telemetry */
  upcomingSignal: SignalAspect;
  upcomingSignalDist: number | null;
  stoppingDistance: number;
  brakeWarning: boolean;
  spadCount: number;
  stationStops: number;
  upcomingJunction: HudJunctionInfo | null;
  upcomingStation: HudStationInfo | null;
  upcomingCrossing: HudCrossingInfo | null;
  /** Player notification banner (e.g. "OVERTAKE!", "TUNNEL", "STOP BONUS"). */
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
  selectedTrainId: string;
  playerName: string;
  audio: AudioSettings;
}

export interface InputState {
  accelerate: boolean;
  brake: boolean;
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

export interface NetworkRailwaySnapshot {
  tick: number;
  junctions: Record<string, { selectedDirection: SwitchDirection; locked: boolean }>;
  signals: Array<{ blockId: string; aspect: SignalAspect; occupied: boolean }>;
  crossings: Array<{ id: string; warningActive: boolean; barrierProgress: number }>;
}

export interface MultiplayerRoomState {
  roomCode: string;
  trackId: string;
  status: 'lobby' | 'countdown' | 'racing' | 'finished';
  players: MultiplayerPlayerSlot[];
  railwayState?: NetworkRailwaySnapshot;
}
