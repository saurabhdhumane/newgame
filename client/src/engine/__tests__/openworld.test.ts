import { describe, expect, it } from 'vitest';
import { applyRunOutcome, createDefaultCareerProfile, getRankForXp } from '../CareerService';
import {
  CrowdAISystem,
  PassengerController,
  buildCoachCatalog,
  canBoardTrain,
  canExitTrain,
  issueTicket,
} from '../PassengerSystem';
import { TrafficManager } from '../TrafficManager';

describe('Open World AI Traffic, Timetable, Passenger & Career Suite', () => {
  it('spawns 6 persistent bidirectional AI trains across all categories with live timetable entries', () => {
    const tm = new TrafficManager();
    const cats = new Set(tm.trains.map((t) => t.category));
    expect(cats.has('local')).toBe(true);
    expect(cats.has('express')).toBe(true);
    expect(cats.has('superfast')).toBe(true);
    expect(cats.has('long_distance')).toBe(true);
    expect(cats.has('freight')).toBe(true);
    expect(cats.has('service')).toBe(true);

    const hasNB = tm.trains.some((t) => t.direction === 1);
    const hasSB = tm.trains.some((t) => t.direction === -1);
    expect(hasNB && hasSB).toBe(true);

    const entries = tm.getTimetableEntries();
    expect(entries).toHaveLength(6);
    expect(entries.every((e) => e.trainNumber.length > 0)).toBe(true);
  });

  it('advances AI traffic smoothly, arrives at stations, opens doors, and departs cleanly', () => {
    const tm = new TrafficManager();
    const local = tm.getTrainById('ai-local-1')!;
    // Place Alpine Local right before Summit Village stop (~1595m)
    local.currentStopIndex = local.stops.findIndex((s) => s.stationId === 'st-summit-village');
    const stop = local.stops[local.currentStopIndex];
    local.distance = stop.distance - 180;
    local.speed = 25;

    let sawDoorsOpen = false;
    let sawDeparting = false;
    for (let i = 0; i < 60 * 32; i++) {
      const evs = tm.step(1 / 60);
      if (evs.some((e) => e.trainId === local.id && e.type === 'doors_open')) sawDoorsOpen = true;
      if (evs.some((e) => e.trainId === local.id && e.type === 'departing')) sawDeparting = true;
    }
    expect(sawDoorsOpen).toBe(true);
    expect(sawDeparting).toBe(true);
  });

  it('strictly blocks boarding a moving train or closed doors and allows stationary doors-open boarding', () => {
    const tm = new TrafficManager();
    const train = tm.getTrainById('ai-local-1')!;
    const coaches = buildCoachCatalog(train.id);
    const openSeat = coaches[0].seats.find((s) => !s.occupied)!;
    const ticket = issueTicket(train, 'st-pinehurst', 'st-highland-pass', coaches[0], openSeat);

    // Moving train -> MUST NOT allow boarding
    train.speed = 22;
    train.doorsOpen = false;
    expect(canBoardTrain(train, ticket)).toBe(false);

    // Stationary but doors closed -> MUST NOT allow boarding
    train.speed = 0;
    train.doorsOpen = false;
    expect(canBoardTrain(train, ticket)).toBe(false);

    // Stationary + doors open -> boarding allowed!
    train.doorsOpen = true;
    expect(canBoardTrain(train, ticket)).toBe(true);
    expect(canExitTrain(train)).toBe(true);
  });

  it('clamps controllable passenger character safely inside coach aisle bounds', () => {
    const pc = new PassengerController();
    pc.enterInterior();
    pc.yaw = Math.PI / 2; // face left wall
    for (let i = 0; i < 120; i++) {
      pc.update({ forward: true, backward: false, left: false, right: false, run: true, jump: false }, 1 / 60);
    }
    expect(Math.abs(pc.x)).toBeLessThanOrEqual(0.65);
  });

  it('transitions station crowd AI from waiting -> boarding when a scheduled train opens doors', () => {
    const tm = new TrafficManager();
    const crowd = new CrowdAISystem('medium');
    const local = tm.getTrainById('ai-local-1')!;
    const stopIdx = local.stops.findIndex((s) => s.stationId === 'st-pinehurst');
    local.currentStopIndex = stopIdx;
    local.doorsOpen = true;
    local.speed = 0;
    local.status = 'doors_open';

    for (let i = 0; i < 60; i++) {
      crowd.update(tm.trains, 1 / 60);
    }
    const stationCrowd = crowd.passengers.filter((p) => p.stationId === 'st-pinehurst');
    expect(stationCrowd.some((p) => p.state === 'boarding' || p.state === 'seated')).toBe(true);
  });

  it('evaluates Career missions, XP promotions, unlocked trains, and achievements', () => {
    let profile = createDefaultCareerProfile();
    const res1 = applyRunOutcome(profile, {
      mode: 'singleplayer',
      completed: true,
      crashed: false,
      rank: 1,
      finishTimeSec: 94,
      distanceKm: 6.0,
      stationStops: 2,
      spadCount: 0,
      weather: 'storm',
      usedEmergencyBrake: true,
      passengerJourneyCompleted: true,
    });
    profile = res1.profile;
    expect(res1.newlyCompleted.length).toBeGreaterThanOrEqual(5);
    expect(profile.xp).toBeGreaterThan(1000);
    expect(getRankForXp(profile.xp).id).not.toBe('trainee');
    expect(profile.unlockedTrainIds.length).toBeGreaterThan(1);
    expect(profile.achievements).toContain('World Traveller');
    expect(profile.stats.racesWon).toBe(1);
  });
});
