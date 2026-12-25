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
  emergencyBrake: false,
  leftPressed: false,
  rightPressed: false,
  boost: false,
  horn: false,
  toggleLights: false,
  ...overrides,
});

describe('Railway Rush 3D — Ultra Realistic Graphics & Simulation Suite', () => {
  it('varies track counts naturally across the 6.0 km dynamic corridor', () => {
    expect(getActiveLanesAt(100)).toEqual([0, 1, 2, 3]);
    expect(getActiveLanesAt(850)).toEqual([1, 2]);
    expect(getActiveLanesAt(1550)).toEqual([1, 2, 3]);
    expect(getActiveLanesAt(2200)).toEqual([1, 2]);
    expect(getActiveLanesAt(2900)).toEqual([0, 1, 2, 3]);
    expect(getActiveLanesAt(3600)).toEqual([1, 2]);
    expect(getActiveLanesAt(4200)).toEqual([0, 1, 2, 3]);
    expect(getActiveLanesAt(5100)).toEqual([1, 2]);
    expect(getActiveLanesAt(5800)).toEqual([0, 1, 2, 3]);
  });

  it('prevents track switching outside junctions and allows switching approaching a junction', () => {
    const racers = createInitialRacers('Driver', TRAIN_ROSTER[0], TRAIN_ROSTER, AI_NAMES, 'practice');
    const sim = {
      junctions: createInitialJunctionStates(),
      stations: createInitialStationStates(),
      crossings: createInitialCrossingStates(),
    };

    racers[0].distance = 10;
    const evNoJunc = stepPhysics(racers, emptyInput({ rightPressed: true }), 'medium', 1, 1 / 60, [], sim);
    expect(evNoJunc.noJunctionWarning).toBe(true);
    expect(evNoJunc.junctionSwitched).toHaveLength(0);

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

    racers[0].distance = rc.distance - 150;
    racers[0].speed = 60;
    for (let i = 0; i < 120; i++) updateRoadCrossings(crossings, racers, 1 / 60);
    expect(crossings[rc.id].warningActive).toBe(true);
    expect(crossings[rc.id].barrierProgress).toBeGreaterThan(0.8);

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

  it('lengthens braking stopping distance in storm/wet weather vs dry clear rail', () => {
    const dryRacers = createInitialRacers('Dry', TRAIN_ROSTER[0], TRAIN_ROSTER, AI_NAMES, 'practice');
    const stormRacers = createInitialRacers('Storm', TRAIN_ROSTER[0], TRAIN_ROSTER, AI_NAMES, 'practice');
    dryRacers[0].speed = 70;
    stormRacers[0].speed = 70;

    const drySim = { junctions: createInitialJunctionStates(), stations: createInitialStationStates(), crossings: createInitialCrossingStates(), weather: 'clear' as const };
    const stormSim = { junctions: createInitialJunctionStates(), stations: createInitialStationStates(), crossings: createInitialCrossingStates(), weather: 'storm' as const };

    stepPhysics(dryRacers, emptyInput({ brake: true }), 'medium', 1, 1 / 60, [], drySim);
    stepPhysics(stormRacers, emptyInput({ brake: true }), 'medium', 1, 1 / 60, [], stormSim);

    expect(stormRacers[0].stoppingDistance).toBeGreaterThan(dryRacers[0].stoppingDistance * 1.3);
  });

  it('applies stronger deceleration and dumps brake pipe pressure under emergency braking', () => {
    const normal = createInitialRacers('N', TRAIN_ROSTER[0], TRAIN_ROSTER, AI_NAMES, 'practice');
    const emerg = createInitialRacers('E', TRAIN_ROSTER[0], TRAIN_ROSTER, AI_NAMES, 'practice');
    normal[0].speed = 65;
    emerg[0].speed = 65;

    for (let i = 0; i < 30; i++) {
      stepPhysics(normal, emptyInput({ brake: true }), 'medium', i / 60, 1 / 60, []);
      stepPhysics(emerg, emptyInput({ emergencyBrake: true }), 'medium', i / 60, 1 / 60, []);
    }
    expect(emerg[0].speed).toBeLessThan(normal[0].speed - 4);
    expect(emerg[0].brakePressureBar).toBeLessThan(normal[0].brakePressureBar);
  });

  it('triggers physical derailment and CrashReport on high-speed rear collision', () => {
    const racers = createInitialRacers('Player', TRAIN_ROSTER[0], TRAIN_ROSTER, AI_NAMES, 'singleplayer');
    racers[0].lanePosition = 1;
    racers[0].targetLane = 1;
    racers[0].distance = 300;
    racers[0].speed = 82; // ~295 km/h

    racers[1].lanePosition = 1;
    racers[1].targetLane = 1;
    racers[1].distance = 325;
    racers[1].speed = 22; // ~79 km/h (Δ ~216 km/h!)

    const ev = stepPhysics(racers, emptyInput(), 'medium', 14.5, 1 / 60, []);
    expect(racers[0].crashed).toBe(true);
    expect(racers[0].crashSeverity).toBe('critical');
    expect(ev.crashReport).not.toBeNull();
    expect(ev.crashReport?.derailed).toBe(true);
    expect(ev.crashReport?.severity).toBe('critical');
  });

  it('calculates realistic stopping distance scaling quadratically with speed', () => {
    const dSlow = calculateStoppingDistance(20, 24);
    const dFast = calculateStoppingDistance(60, 24);
    expect(dFast).toBeGreaterThan(dSlow * 8);
  });

  it('detects finish line crossing at 6.0 km and ranks finished racers first', () => {
    const racers = createInitialRacers('Player', TRAIN_ROSTER[0], TRAIN_ROSTER, AI_NAMES, 'singleplayer');
    racers[0].distance = TRACK_CONFIG.length - 2;
    racers[0].speed = 70;
    racers[1].distance = TRACK_CONFIG.length - 8;
    racers[1].speed = 60;

    const events = stepPhysics(racers, emptyInput({ accelerate: true }), 'medium', 84.2, 0.1, []);
    expect(events.finishedRacers.some((r) => r.isPlayer)).toBe(true);
    expect(racers[0].finished).toBe(true);
    expect(racers[0].rank).toBe(1);
  });
});

import { getBiomeAt } from '../BiomeSystem';

describe('BiomeSystem & Expanded Modes', () => {
  it('transitions smoothly across all 6 geographical biomes over 6.0 km', () => {
    expect(getBiomeAt(200).id).toBe('alpine');
    expect(getBiomeAt(1600).id).toBe('forest');
    expect(getBiomeAt(2800).id).toBe('farmland');
    expect(getBiomeAt(3900).id).toBe('desert');
    expect(getBiomeAt(4900).id).toBe('city');
    expect(getBiomeAt(5700).id).toBe('coastal');
  });

  it('spawns zero AI opponents in Free Drive solo exploration mode', () => {
    const racers = createInitialRacers('Explorer', TRAIN_ROSTER[0], TRAIN_ROSTER, AI_NAMES, 'freedrive');
    expect(racers).toHaveLength(1);
    expect(racers[0].isPlayer).toBe(true);
  });
});
