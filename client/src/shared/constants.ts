import type {
  CameraMode,
  DifficultyConfig,
  DifficultyLevel,
  GraphicsPreset,
  GraphicsQuality,
  TrackObstacle,
  TrackZone,
  TrainSpec,
} from './types';

export const TRACK_CONFIG = {
  id: 'mountain-express',
  name: 'Mountain Express',
  length: 3400, // meters point-to-point express corridor
  laneCount: 4,
  laneSpacing: 4.9, // meters between track centers (generous for sleek visual clarity)
  railGauge: 1.435, // standard international railway gauge in meters
  railHeight: 0.18,
  ballastHeight: 0.42,
  trainLength: 38, // approximate total articulated consist length (used for collisions)
  carCount: 3, // locomotive + 2 articulated coaches
  checkpointCount: 4,
  boostSpeedMultiplier: 1.28,
  boostDrainPerSecond: 30,
  boostPassiveRegen: 6.5,
  boostDraftRegen: 10,
  maxDraftBonus: 0.085,
  physicsStep: 1 / 60,
  maxFrameDt: 0.05,
} as const;

export const MOUNTAIN_EXPRESS_ZONES: TrackZone[] = [
  { start: 680, end: 940, type: 'bridge', name: 'Eagle Gorge Viaduct' },
  { start: 1320, end: 1620, type: 'tunnel', name: 'Ironspine Tunnel' },
  { start: 2150, end: 2440, type: 'bridge', name: 'Alpine River Crossing' },
  { start: 2740, end: 2990, type: 'tunnel', name: 'Summit Bore Tunnel' },
];

export const MOUNTAIN_EXPRESS_OBSTACLES: TrackObstacle[] = [
  { id: 'obs-1', distance: 520, lane: 1, length: 85, type: 'maintenance', speedFactor: 0.56 },
  { id: 'obs-2', distance: 840, lane: 2, length: 90, type: 'speed_limit', speedFactor: 0.62 },
  { id: 'obs-3', distance: 1120, lane: 0, length: 95, type: 'maintenance', speedFactor: 0.55 },
  { id: 'obs-4', distance: 1160, lane: 3, length: 80, type: 'speed_limit', speedFactor: 0.64 },
  { id: 'obs-5', distance: 1470, lane: 1, length: 100, type: 'maintenance', speedFactor: 0.54 },
  { id: 'obs-6', distance: 1850, lane: 2, length: 95, type: 'maintenance', speedFactor: 0.55 },
  { id: 'obs-7', distance: 1920, lane: 0, length: 85, type: 'speed_limit', speedFactor: 0.63 },
  { id: 'obs-8', distance: 2290, lane: 3, length: 90, type: 'speed_limit', speedFactor: 0.6 },
  { id: 'obs-9', distance: 2580, lane: 1, length: 100, type: 'maintenance', speedFactor: 0.53 },
  { id: 'obs-10', distance: 2870, lane: 2, length: 90, type: 'maintenance', speedFactor: 0.55 },
  { id: 'obs-11', distance: 3120, lane: 0, length: 80, type: 'speed_limit', speedFactor: 0.62 },
];

export const TRAIN_ROSTER: TrainSpec[] = [
  {
    id: 'shinkansen-v9',
    name: 'Hayabusa V9',
    category: 'High-Speed Bullet',
    number: 'E9-01',
    stats: {
      maxSpeed: 88, // ~317 km/h
      acceleration: 15.2,
      braking: 24.0,
      handling: 1.08,
      stability: 0.92,
    },
    livery: {
      primary: '#e8edf2',
      secondary: '#c8342b',
      accent: '#f4a22c',
      roof: '#cfd7df',
      undercarriage: '#1f242c',
      stripe: '#a6261f',
    },
  },
  {
    id: 'euro-vectron',
    name: 'Apex Eurostar',
    category: 'Modern Electric',
    number: 'EV-07',
    stats: {
      maxSpeed: 86,
      acceleration: 15.8,
      braking: 25.0,
      handling: 1.12,
      stability: 0.94,
    },
    livery: {
      primary: '#233245',
      secondary: '#e99824',
      accent: '#f8fafc',
      roof: '#1b2635',
      undercarriage: '#161b22',
      stripe: '#3b82b6',
    },
  },
  {
    id: 'obsidian-gt',
    name: 'Obsidian Rail GT',
    category: 'Futuristic Racing',
    number: 'GT-88',
    stats: {
      maxSpeed: 90,
      acceleration: 14.5,
      braking: 23.0,
      handling: 1.02,
      stability: 0.89,
    },
    livery: {
      primary: '#20242a',
      secondary: '#e85d22',
      accent: '#e2e8f0',
      roof: '#15181c',
      undercarriage: '#0f1215',
      stripe: '#f59e0b',
    },
  },
  {
    id: 'alpine-emerald',
    name: 'Glacier Express',
    category: 'Classic Passenger',
    number: 'GE-14',
    stats: {
      maxSpeed: 85,
      acceleration: 15.4,
      braking: 26.0,
      handling: 1.15,
      stability: 0.96,
    },
    livery: {
      primary: '#1e4d40',
      secondary: '#d9a441',
      accent: '#f5f0e4',
      roof: '#2d3740',
      undercarriage: '#171b1e',
      stripe: '#c48f2e',
    },
  },
];

export const AI_NAMES = [
  'K. Takahashi',
  'M. Lindholm',
  'L. Moretti',
  'A. Deshmukh',
];

export const DIFFICULTY_CONFIGS: Record<DifficultyLevel, DifficultyConfig> = {
  easy: {
    label: 'Easy',
    description: 'Forgiving pace, great for learning lane switches & boost timing.',
    aiSpeedScale: 0.83,
    aiAccelScale: 0.84,
    aiReactionInterval: 0.8,
    aiBoostThreshold: 72,
    aiRubberBandStrength: 0.14,
    aiHazardAvoidance: 0.65,
  },
  medium: {
    label: 'Medium',
    description: 'Balanced express racing with active AI overtaking.',
    aiSpeedScale: 0.92,
    aiAccelScale: 0.94,
    aiReactionInterval: 0.45,
    aiBoostThreshold: 55,
    aiRubberBandStrength: 0.08,
    aiHazardAvoidance: 0.85,
  },
  hard: {
    label: 'Hard',
    description: 'Aggressive high-speed packs that punish missed switches.',
    aiSpeedScale: 0.985,
    aiAccelScale: 1.0,
    aiReactionInterval: 0.25,
    aiBoostThreshold: 38,
    aiRubberBandStrength: 0.04,
    aiHazardAvoidance: 0.96,
  },
  expert: {
    label: 'Expert',
    description: 'Precision apex racing—drafting and boost mastery required.',
    aiSpeedScale: 1.025,
    aiAccelScale: 1.05,
    aiReactionInterval: 0.16,
    aiBoostThreshold: 25,
    aiRubberBandStrength: 0.02,
    aiHazardAvoidance: 1.0,
  },
};

export const GRAPHICS_PRESETS: Record<GraphicsQuality, GraphicsPreset> = {
  low: {
    label: 'Low',
    maxPixelRatio: 1.0,
    shadows: false,
    shadowMapSize: 512,
    treeDensity: 0.35,
    fogScale: 0.85,
    particleScale: 0.4,
    antialias: false,
  },
  medium: {
    label: 'Medium',
    maxPixelRatio: 1.5,
    shadows: true,
    shadowMapSize: 1024,
    treeDensity: 0.65,
    fogScale: 1.0,
    particleScale: 0.75,
    antialias: true,
  },
  high: {
    label: 'High',
    maxPixelRatio: 2.0,
    shadows: true,
    shadowMapSize: 2048,
    treeDensity: 1.0,
    fogScale: 1.15,
    particleScale: 1.0,
    antialias: true,
  },
  ultra: {
    label: 'Ultra',
    maxPixelRatio: 2.0,
    shadows: true,
    shadowMapSize: 4096,
    treeDensity: 1.25,
    fogScale: 1.35,
    particleScale: 1.2,
    antialias: true,
  },
};

export const CAMERA_ORDER: CameraMode[] = ['chase', 'cabin', 'front', 'side', 'cinematic'];

export const CAMERA_LABELS: Record<CameraMode, string> = {
  chase: 'Chase',
  front: 'Nose Cam',
  side: 'Side Track',
  cabin: 'Driver Cabin',
  cinematic: 'Cinematic',
};

export function getLaneOffsetX(lanePosition: number): number {
  const centerIndex = (TRACK_CONFIG.laneCount - 1) / 2;
  return (lanePosition - centerIndex) * TRACK_CONFIG.laneSpacing;
}

export function msToKmh(speedMs: number): number {
  return Math.max(0, speedMs * 3.6);
}
