import { describe, expect, it } from 'vitest';
import { AI_NAMES, TRACK_CONFIG, TRAIN_ROSTER } from '../../shared/constants';
import type { InputState } from '../../shared/types';
import { createInitialRacers, requestLaneSwitch, stepPhysics } from '../Physics';

const emptyInput = (overrides: Partial<InputState> = {}): InputState => ({
  accelerate: false,
  brake: false,
  leftPressed: false,
  rightPressed: false,
  boost: false,
  horn: false,
  ...overrides,
});

describe('Railway Rush 3D Physics & AI', () => {
  it('creates player and 3 AI opponents in singleplayer mode', () => {
    const racers = createInitialRacers('Saurabh', TRAIN_ROSTER[0], TRAIN_ROSTER, AI_NAMES, 'singleplayer');
    expect(racers).toHaveLength(4);
    expect(racers[0].isPlayer).toBe(true);
    expect(racers[0].name).toBe('Saurabh');
    expect(racers.slice(1).every((r) => !r.isPlayer)).toBe(true);
    // All racers start in distinct tracks
    const lanes = new Set(racers.map((r) => r.targetLane));
    expect(lanes.size).toBe(4);
  });

  it('creates only the player train in practice and time trial modes', () => {
    expect(createInitialRacers('Pilot', TRAIN_ROSTER[0], TRAIN_ROSTER, AI_NAMES, 'practice')).toHaveLength(1);
    expect(createInitialRacers('Pilot', TRAIN_ROSTER[0], TRAIN_ROSTER, AI_NAMES, 'timetrial')).toHaveLength(1);
  });

  it('accelerates smoothly when holding throttle and decelerates when braking', () => {
    const racers = createInitialRacers('Player', TRAIN_ROSTER[0], TRAIN_ROSTER, AI_NAMES, 'practice');
    for (let i = 0; i < 120; i++) {
      stepPhysics(racers, emptyInput({ accelerate: true }), 'medium', i / 60, 1 / 60, []);
    }
    const peakSpeed = racers[0].speed;
    expect(peakSpeed).toBeGreaterThan(24);
    expect(racers[0].distance).toBeGreaterThan(20);

    for (let i = 0; i < 90; i++) {
      stepPhysics(racers, emptyInput({ brake: true }), 'medium', (120 + i) / 60, 1 / 60, []);
    }
    expect(racers[0].speed).toBeLessThan(peakSpeed * 0.4);
  });

  it('switches lanes within bounds and eases smoothly', () => {
    const racers = createInitialRacers('Player', TRAIN_ROSTER[0], TRAIN_ROSTER, AI_NAMES, 'practice');
    const player = racers[0];
    const startLane = player.targetLane; // 1
    expect(requestLaneSwitch(player, -1)).toBe(true);
    expect(player.targetLane).toBe(startLane - 1);

    // Advance past switch duration and verify lane locks at 0
    for (let i = 0; i < 60; i++) {
      stepPhysics(racers, emptyInput({ accelerate: true }), 'medium', i / 60, 1 / 60, []);
    }
    expect(player.lanePosition).toBeCloseTo(0, 3);
    // Cannot switch left past track 0
    expect(requestLaneSwitch(player, -1)).toBe(false);
  });

  it('consumes boost energy while boosting and increases top speed', () => {
    const normalRacers = createInitialRacers('Normal', TRAIN_ROSTER[0], TRAIN_ROSTER, AI_NAMES, 'practice');
    const boostRacers = createInitialRacers('Boost', TRAIN_ROSTER[0], TRAIN_ROSTER, AI_NAMES, 'practice');

    for (let i = 0; i < 180; i++) {
      stepPhysics(normalRacers, emptyInput({ accelerate: true }), 'medium', i / 60, 1 / 60, []);
      stepPhysics(boostRacers, emptyInput({ accelerate: true, boost: true }), 'medium', i / 60, 1 / 60, []);
    }
    expect(boostRacers[0].boostEnergy).toBeLessThan(normalRacers[0].boostEnergy);
    expect(boostRacers[0].distance).toBeGreaterThan(normalRacers[0].distance + 15);
  });

  it('slows trains inside maintenance zones and reports hazard state', () => {
    const racers = createInitialRacers('HazardTest', TRAIN_ROSTER[0], TRAIN_ROSTER, AI_NAMES, 'practice');
    const obs = [{ id: 't-1', distance: 0, lane: racers[0].targetLane, length: 500, type: 'maintenance' as const, speedFactor: 0.5 }];

    for (let i = 0; i < 400; i++) {
      stepPhysics(racers, emptyInput({ accelerate: true }), 'medium', i / 60, 1 / 60, obs);
    }
    expect(racers[0].inHazard).toBe(true);
    expect(racers[0].speed).toBeLessThan(TRAIN_ROSTER[0].stats.maxSpeed * 0.72);
  });

  it('detects finish line crossing and ranks finished racers by finishTime', () => {
    const racers = createInitialRacers('Player', TRAIN_ROSTER[0], TRAIN_ROSTER, AI_NAMES, 'singleplayer');
    racers[0].distance = TRACK_CONFIG.length - 2;
    racers[0].speed = 70;
    racers[1].distance = TRACK_CONFIG.length - 4;
    racers[1].speed = 60;

    const events = stepPhysics(racers, emptyInput({ accelerate: true }), 'medium', 42.5, 0.1, []);
    expect(events.finishedRacers.some((r) => r.isPlayer)).toBe(true);
    expect(racers[0].finished).toBe(true);
    expect(racers[0].finishTime).toBeCloseTo(42.5, 2);
    expect(racers[0].rank).toBe(1);
  });
});
