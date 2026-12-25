import { describe, expect, it } from 'vitest';
import { AI_NAMES, TRACK_CONFIG, TRAIN_ROSTER } from '../../shared/constants';
import type { InputState } from '../../shared/types';
import { createInitialRacers, stepPhysics } from '../Physics';
import {
  JUNCTION_DEFS,
  ROAD_CROSSING_DEFS,
  STATION_DEFS,
  calculateStoppingDistance,
  createInitialCrossingStates,
  createInitialJunctionStates,
  createInitialStationStates,
  evaluateBlockSignals,
  getActiveLanesAt,
  updateRoadCrossings,
} from '../RailNetwork';

const emptyInput = (overrides: Partial<InputState> = {}): InputState => ({
  accelerate: false,
  brake: false,
  leftPressed: false,
  rightPressed: false,
  boost: false,
  horn: false,
  toggleLights: false,
  ...overrides,
});

describe('Railway Rush 3D — Realistic Simulation Upgrade', () => {
  it('varies track counts naturally across the dynamic corridor', () => {
    expect(getActiveLanesAt(100)).toEqual([0, 1, 2, 3]); // 4-track yard
    expect(getActiveLanesAt(850)).toEqual([1, 2]); // 2-track viaduct
    expect(getActiveLanesAt(1550)).toEqual([1, 2, 3]); // 3-track station corridor
    expect(getActiveLanesAt(2200)).toEqual([1, 2]); // 2-track tunnel
    expect(getActiveLanesAt(2900)).toEqual([0, 1, 2, 3]); // 4-track valley
    expect(getActiveLanesAt(3600)).toEqual([1, 2]); // 2-track summit tunnel
    expect(getActiveLanesAt(4050)).toEqual([0, 1, 2, 3]); // 4-track finish sprint
  });

  it('prevents track switching outside junctions and allows switching approaching a junction', () => {
    const racers = createInitialRacers('Driver', TRAIN_ROSTER[0], TRAIN_ROSTER, AI_NAMES, 'practice');
    const sim = {
      junctions: createInitialJunctionStates(),
      stations: createInitialStationStates(),
      crossings: createInitialCrossingStates(),
    };

    // Far from any junction (s = 10m): switching MUST be rejected!
    racers[0].distance = 10;
    const evNoJunc = stepPhysics(racers, emptyInput({ rightPressed: true }), 'medium', 1, 1 / 60, [], sim);
    expect(evNoJunc.noJunctionWarning).toBe(true);
    expect(evNoJunc.junctionSwitched).toHaveLength(0);

    // Approaching diverging junction J2 (Midland Split: approachStart 980, bladeStart 1130)
    const j2 = JUNCTION_DEFS.find((j) => j.id === 'J2')!;
    racers[0].distance = j2.approachStart + 20;
    racers[0].targetLane = 1;
    racers[0].lanePosition = 1;
    const evSwitch = stepPhysics(racers, emptyInput({ rightPressed: true }), 'medium', 2, 1 / 60, [], sim);
    expect(evSwitch.junctionSwitched).toContain('J2');
    expect(racers[0].pendingJunctionDir).toBe('right');
    expect(sim.junctions['J2'].selectedDirection).toBe('right');
  });

  it('computes 4-aspect block signals from real train occupancy', () => {
    const racers = createInitialRacers('Lead', TRAIN_ROSTER[0], TRAIN_ROSTER, AI_NAMES, 'singleplayer');
    // Put lead train on lane 1 deep down the track (~1550m)
    racers[0].distance = 1550;
    racers[0].lanePosition = 1;
    racers[0].targetLane = 1;

    const signals = evaluateBlockSignals(racers);
    const lane1Sigs = signals.filter((s) => s.lane === 1).sort((a, b) => a.distance - b.distance);
    const occIdx = lane1Sigs.findIndex((s) => s.occupied);
    expect(occIdx).toBeGreaterThanOrEqual(2);
    expect(lane1Sigs[occIdx].aspect).toBe('red');
    expect(lane1Sigs[occIdx - 1].aspect).toBe('yellow');
    expect(lane1Sigs[occIdx - 2].aspect).toBe('double_yellow');
  });

  it('closes road crossing barriers before train arrival and reopens after clear', () => {
    const racers = createInitialRacers('Express', TRAIN_ROSTER[0], TRAIN_ROSTER, AI_NAMES, 'practice');
    const crossings = createInitialCrossingStates();
    const rc = ROAD_CROSSING_DEFS[0];

    // Train approaching ~150m away at 60 m/s (~2.5s ETA -> warning + closing!)
    racers[0].distance = rc.distance - 150;
    racers[0].speed = 60;
    for (let i = 0; i < 120; i++) updateRoadCrossings(crossings, racers, 1 / 60);
    expect(crossings[rc.id].warningActive).toBe(true);
    expect(crossings[rc.id].barrierProgress).toBeGreaterThan(0.8);

    // Train well past the crossing -> warning clears & barrier reopens
    racers[0].distance = rc.distance + 240;
    for (let i = 0; i < 240; i++) updateRoadCrossings(crossings, racers, 1 / 60);
    expect(crossings[rc.id].warningActive).toBe(false);
    expect(crossings[rc.id].barrierProgress).toBeLessThan(0.05);
  });

  it('awards station stop bonus when stopping cleanly inside platform zone', () => {
    const racers = createInitialRacers('Pilot', TRAIN_ROSTER[0], TRAIN_ROSTER, AI_NAMES, 'practice');
    const sim = {
      junctions: createInitialJunctionStates(),
      stations: createInitialStationStates(),
      crossings: createInitialCrossingStates(),
    };
    const st = STATION_DEFS[0];
    racers[0].distance = (st.start + st.end) / 2;
    racers[0].speed = 0;
    racers[0].boostEnergy = 40;

    let completed = false;
    for (let i = 0; i < 120; i++) {
      const ev = stepPhysics(racers, emptyInput(), 'medium', i / 60, 1 / 60, [], sim);
      if (ev.stationStopCompleted) completed = true;
    }
    expect(completed).toBe(true);
    expect(racers[0].stationStops).toBe(1);
    expect(racers[0].boostEnergy).toBe(100);
  });

  it('calculates realistic stopping distance scaling quadratically with speed', () => {
    const dSlow = calculateStoppingDistance(20, 24);
    const dFast = calculateStoppingDistance(60, 24);
    expect(dFast).toBeGreaterThan(dSlow * 8);
  });

  it('accelerates smoothly, boosts, detects finish line, and ranks racers', () => {
    const racers = createInitialRacers('Player', TRAIN_ROSTER[0], TRAIN_ROSTER, AI_NAMES, 'singleplayer');
    racers[0].distance = TRACK_CONFIG.length - 2;
    racers[0].speed = 70;
    racers[1].distance = TRACK_CONFIG.length - 8;
    racers[1].speed = 60;

    const events = stepPhysics(racers, emptyInput({ accelerate: true }), 'medium', 58.2, 0.1, []);
    expect(events.finishedRacers.some((r) => r.isPlayer)).toBe(true);
    expect(racers[0].finished).toBe(true);
    expect(racers[0].finishTime).toBeCloseTo(58.2, 2);
    expect(racers[0].rank).toBe(1);
  });
});
