import type {
  CareerMissionDef,
  CareerProfile,
  CareerRankId,
  GameModeId,
  WeatherType,
} from '../shared/types';

const STORAGE_KEY = 'railway_rush_career_v1';

export interface CareerRankDef {
  id: CareerRankId;
  title: string;
  minXp: number;
  unlockTrainId: string | null;
}

export const CAREER_RANKS: CareerRankDef[] = [
  { id: 'trainee', title: 'Trainee Driver', minXp: 0, unlockTrainId: 'shinkansen-v9' },
  { id: 'assistant', title: 'Assistant Driver', minXp: 350, unlockTrainId: 'euro-vectron' },
  { id: 'passenger_driver', title: 'Passenger Train Driver', minXp: 900, unlockTrainId: 'alpine-emerald' },
  { id: 'express_driver', title: 'Express Train Driver', minXp: 1750, unlockTrainId: 'obsidian-gt' },
  { id: 'senior_loco', title: 'Senior Locomotive Driver', minXp: 3000, unlockTrainId: null },
];

export const CAREER_MISSIONS: CareerMissionDef[] = [
  {
    id: 'm-training',
    title: 'Driver Certification',
    description: 'Complete Practice or Free Drive with zero derailments.',
    xpReward: 180,
    creditReward: 150,
    minRank: 'trainee',
  },
  {
    id: 'm-signals',
    title: 'Green Corridor',
    description: 'Finish any race or journey with 0 SPAD red-signal violations.',
    xpReward: 220,
    creditReward: 180,
    minRank: 'trainee',
  },
  {
    id: 'm-station',
    title: 'Precision Platform Stop',
    description: 'Execute a clean scheduled stop at any passenger station.',
    xpReward: 200,
    creditReward: 160,
    minRank: 'trainee',
  },
  {
    id: 'm-passenger',
    title: 'First Class Passenger',
    description: 'Book a ticket, board a stationary train, sit, and arrive at your destination.',
    xpReward: 260,
    creditReward: 220,
    minRank: 'trainee',
  },
  {
    id: 'm-schedule',
    title: 'On-Time Express',
    description: 'Complete a Single Player run in under 1 minute 50 seconds.',
    xpReward: 320,
    creditReward: 280,
    minRank: 'assistant',
  },
  {
    id: 'm-storm',
    title: 'Monsoon Express',
    description: 'Complete a run safely during Rain, Heavy Rain, or Storm weather.',
    xpReward: 350,
    creditReward: 300,
    minRank: 'assistant',
  },
  {
    id: 'm-junction',
    title: 'Switchmaster',
    description: 'Finish P1 or P2 across the 8-junction dynamic network.',
    xpReward: 420,
    creditReward: 350,
    minRank: 'passenger_driver',
  },
  {
    id: 'm-ebrake',
    title: 'Emergency Drill',
    description: 'Trigger Emergency Brake (E) during a run and still reach the finish.',
    xpReward: 280,
    creditReward: 240,
    minRank: 'assistant',
  },
];

export interface RunOutcome {
  mode: GameModeId;
  completed: boolean;
  crashed: boolean;
  rank: number;
  finishTimeSec: number;
  distanceKm: number;
  stationStops: number;
  spadCount: number;
  weather: WeatherType;
  usedEmergencyBrake: boolean;
  passengerJourneyCompleted?: boolean;
}

export function createDefaultCareerProfile(): CareerProfile {
  return {
    xp: 0,
    credits: 300, // starter balance so player can immediately book tickets!
    rankId: 'trainee',
    safetyScore: 100,
    completedMissionIds: [],
    achievements: [],
    unlockedTrainIds: ['shinkansen-v9'],
    stats: {
      totalRaces: 0,
      racesWon: 0,
      totalDistanceKm: 0,
      totalStationStops: 0,
      totalPassengerJourneys: 0,
      totalSpads: 0,
      totalCrashes: 0,
      emergencyBrakesCompleted: 0,
      bestTimeSec: null,
    },
  };
}

export function getRankForXp(xp: number): CareerRankDef {
  let current = CAREER_RANKS[0];
  for (const r of CAREER_RANKS) {
    if (xp >= r.minXp) current = r;
  }
  return current;
}

export function getNextRank(rankId: CareerRankId): CareerRankDef | null {
  const idx = CAREER_RANKS.findIndex((r) => r.id === rankId);
  if (idx < 0 || idx >= CAREER_RANKS.length - 1) return null;
  return CAREER_RANKS[idx + 1];
}

export function loadCareerProfile(): CareerProfile {
  try {
    if (typeof localStorage === 'undefined') return createDefaultCareerProfile();
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return createDefaultCareerProfile();
    const parsed = JSON.parse(raw) as Partial<CareerProfile>;
    return {
      ...createDefaultCareerProfile(),
      ...parsed,
      stats: {
        ...createDefaultCareerProfile().stats,
        ...(parsed.stats ?? {}),
      },
    };
  } catch {
    return createDefaultCareerProfile();
  }
}

export function saveCareerProfile(profile: CareerProfile): void {
  try {
    if (typeof localStorage === 'undefined') return;
    localStorage.setItem(STORAGE_KEY, JSON.stringify(profile));
  } catch {
    // ignore storage quota errors gracefully
  }
}

export function applyRunOutcome(
  profile: CareerProfile,
  outcome: RunOutcome,
): { profile: CareerProfile; newlyCompleted: CareerMissionDef[]; xpEarned: number; creditsEarned: number } {
  const next: CareerProfile = {
    ...profile,
    completedMissionIds: [...profile.completedMissionIds],
    achievements: [...profile.achievements],
    unlockedTrainIds: [...profile.unlockedTrainIds],
    stats: { ...profile.stats },
  };

  next.stats.totalRaces += 1;
  next.stats.totalDistanceKm = Math.round((next.stats.totalDistanceKm + outcome.distanceKm) * 10) / 10;
  next.stats.totalStationStops += outcome.stationStops;
  next.stats.totalSpads += outcome.spadCount;
  if (outcome.crashed) next.stats.totalCrashes += 1;
  if (outcome.completed && outcome.rank === 1 && outcome.mode !== 'practice' && outcome.mode !== 'freedrive') {
    next.stats.racesWon += 1;
  }
  if (outcome.completed && outcome.usedEmergencyBrake) {
    next.stats.emergencyBrakesCompleted += 1;
  }
  if (outcome.passengerJourneyCompleted) {
    next.stats.totalPassengerJourneys += 1;
  }
  if (outcome.completed && (next.stats.bestTimeSec === null || outcome.finishTimeSec < next.stats.bestTimeSec)) {
    next.stats.bestTimeSec = outcome.finishTimeSec;
  }

  // Base rewards
  let xpEarned = outcome.completed ? 120 + (outcome.rank === 1 ? 80 : 30) : 25;
  let creditsEarned = outcome.completed ? 90 + (outcome.rank === 1 ? 75 : 25) : 10;
  xpEarned += outcome.stationStops * 45;
  creditsEarned += outcome.stationStops * 30;

  // Dynamic safety score adjustment
  if (outcome.crashed) next.safetyScore = Math.max(0, next.safetyScore - 15);
  else if (outcome.spadCount > 0) next.safetyScore = Math.max(0, next.safetyScore - outcome.spadCount * 6);
  else if (outcome.completed) next.safetyScore = Math.min(100, next.safetyScore + 4);

  // Evaluate mission completions
  const newlyCompleted: CareerMissionDef[] = [];
  const checkMission = (id: string, condition: boolean) => {
    if (!condition || next.completedMissionIds.includes(id)) return;
    const def = CAREER_MISSIONS.find((m) => m.id === id);
    if (!def) return;
    next.completedMissionIds.push(id);
    newlyCompleted.push(def);
    xpEarned += def.xpReward;
    creditsEarned += def.creditReward;
  };

  checkMission('m-training', outcome.completed && !outcome.crashed && (outcome.mode === 'practice' || outcome.mode === 'freedrive'));
  checkMission('m-signals', outcome.completed && outcome.spadCount === 0);
  checkMission('m-station', outcome.stationStops >= 1);
  checkMission('m-passenger', Boolean(outcome.passengerJourneyCompleted));
  checkMission('m-schedule', outcome.completed && outcome.mode === 'singleplayer' && outcome.finishTimeSec <= 110);
  checkMission('m-storm', outcome.completed && (outcome.weather === 'rain' || outcome.weather === 'heavy_rain' || outcome.weather === 'storm' || outcome.mode === 'weatherchallenge'));
  checkMission('m-junction', outcome.completed && outcome.mode === 'singleplayer' && outcome.rank <= 2);
  checkMission('m-ebrake', outcome.completed && outcome.usedEmergencyBrake);

  next.xp += xpEarned;
  next.credits += creditsEarned;

  const newRank = getRankForXp(next.xp);
  next.rankId = newRank.id;
  for (const r of CAREER_RANKS) {
    if (next.xp >= r.minXp && r.unlockTrainId && !next.unlockedTrainIds.includes(r.unlockTrainId)) {
      next.unlockedTrainIds.push(r.unlockTrainId);
    }
  }

  // Persistent achievements
  const grantAch = (label: string, cond: boolean) => {
    if (cond && !next.achievements.includes(label)) next.achievements.push(label);
  };
  grantAch('First Finish', next.stats.totalRaces >= 1 && outcome.completed);
  grantAch('Clean Operator', next.safetyScore >= 95 && next.stats.totalRaces >= 3);
  grantAch('Station Regular', next.stats.totalStationStops >= 3);
  grantAch('World Traveller', next.stats.totalPassengerJourneys >= 1);
  grantAch('Champion Engineer', next.stats.racesWon >= 3);

  saveCareerProfile(next);
  return { profile: next, newlyCompleted, xpEarned, creditsEarned };
}
