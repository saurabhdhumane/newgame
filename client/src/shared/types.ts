export type DifficultyLevel = 'easy' | 'medium' | 'hard' | 'expert';

export type CameraMode = 'chase' | 'front' | 'side' | 'cabin' | 'cinematic';

export type GraphicsQuality = 'low' | 'medium' | 'high' | 'ultra';

export type RacePhase =
  | 'menu'
  | 'loading'
  | 'countdown'
  | 'racing'
  | 'paused'
  | 'finished';

export type ZoneType = 'normal' | 'tunnel' | 'bridge';

export type GameModeId = 'singleplayer' | 'practice' | 'timetrial' | 'multiplayer';

export interface TrainStats {
  /** Top cruising speed in m/s (without boost). */
  maxSpeed: number;
  /** Peak acceleration in m/s². */
  acceleration: number;
  /** Peak braking deceleration in m/s². */
  braking: number;
  /** Lane switch speed multiplier (1.0 = baseline). */
  handling: number;
  /** Stability factor reducing speed loss on curves & maintenance zones (0..1). */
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
  type: Exclude<ZoneType, 'normal'>;
  name: string;
}

export interface TrackObstacle {
  id: string;
  /** Longitudinal distance along track centerline in meters. */
  distance: number;
  /** Track lane index (0 = leftmost, laneCount - 1 = rightmost). */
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
  /** Current continuous lane coordinate (0..laneCount-1). */
  lanePosition: number;
  /** Target discrete lane index (0..laneCount-1). */
  targetLane: number;
  /** Lane switch progress (0..1) when changing lanes. */
  switchProgress: number;
  switchFromLane: number;
  switchDuration: number;
  /** Boost energy reserve (0..100). */
  boostEnergy: number;
  isBoosting: boolean;
  boostActiveTime: number;
  isBraking: boolean;
  /** Whether currently inside an obstacle / maintenance zone. */
  inHazard: boolean;
  /** Slipstream draft strength (0..1). */
  draftAmount: number;
  /** Current track elevation grade (dy/ds). */
  grade: number;
  /** Current lateral roll angle in radians for realistic visual leaning. */
  rollAngle: number;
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
  /** Cooldown to prevent rapid spam lane switches. */
  switchCooldown: number;
  /** Brief speed bump/hit stun timer after clipping another train. */
  bumpTimer: number;
  /** AI decision timer. */
  aiDecisionTimer: number;
  /** AI desired throttle factor (0..1). */
  aiThrottle: number;
  /** AI wants to hold boost. */
  aiBoost: boolean;
  /** Current track zone. */
  zone: ZoneType;
  /** Previous rank for overtakes tracking. */
  lastRank: number;
  /** Brief warning flash when lane is blocked ahead. */
  hazardAhead: boolean;
  /** Distance to nearest obstacle ahead in same lane (meters, null if far). */
  hazardAheadDist: number | null;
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
}

export interface HudSnapshot {
  phase: RacePhase;
  mode: GameModeId;
  difficulty: DifficultyLevel;
  countdownValue: number;
  raceTime: number;
  speedKmh: number;
  maxSpeedKmh: number;
  boostEnergy: number;
  isBoosting: boolean;
  isBraking: boolean;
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
  laneCount: number;
  zone: ZoneType;
  cameraMode: CameraMode;
  fps: number;
  racers: RacerHudEntry[];
  minimapRacers: MinimapRacer[];
  checkpointIndex: number;
  totalCheckpoints: number;
  /** Player notification banner (e.g. "OVERTAKE!", "SLIPSTREAM", "TUNNEL"). */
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

// Future Phase 3 network contract stubs (kept clean so server & client align)
export interface MultiplayerPlayerSlot {
  socketId: string;
  name: string;
  trainId: string;
  ready: boolean;
  isHost: boolean;
}

export interface MultiplayerRoomState {
  roomCode: string;
  trackId: string;
  status: 'lobby' | 'countdown' | 'racing' | 'finished';
  players: MultiplayerPlayerSlot[];
}
