import { describe, expect, it } from 'vitest';
import type { ControlInput, VehicleTelemetry } from '../../types/game';
import { DEFAULT_RALLY_STATS } from '../../storage/rallyStorage';
import { createCourseData } from '../course';
import { RallySessionController } from '../rallySession';

function makeTelemetry(
  x: number,
  y: number,
  z: number,
  overrides: Partial<VehicleTelemetry> = {},
): VehicleTelemetry {
  return {
    speedKmh: 60,
    forwardSpeedMs: 16.7,
    lateralSpeedMs: 0,
    rpmNormalized: 0.6,
    gearLabel: '3',
    driftAngleDeg: 0,
    isDrifting: false,
    isAirborne: false,
    wheelsOnGround: 4,
    slopeDeg: 0,
    position: { x, y, z },
    quaternion: { x: 0, y: 0, z: 0, w: 1 },
    velocity: { x: 0, y: 0, z: 16.7 },
    forward: { x: 0, y: 0, z: 1 },
    wheels: [],
    isBraking: false,
    offTrackFactor: 0,
    ...overrides,
  };
}

const idleInput: ControlInput = { throttle: 0, brake: 0, steer: 0, handbrake: false };
const gasInput: ControlInput = { throttle: 1, brake: 0, steer: 0, handbrake: false };

describe('RallySessionController', () => {
  const course = createCourseData();

  it('keeps timer at zero until first driving input in time-attack mode', () => {
    const session = new RallySessionController(course, 'time-attack');
    const idleTelemetry = makeTelemetry(
      course.spawn.position.x,
      course.spawn.position.y,
      course.spawn.position.z,
      { speedKmh: 0, forwardSpeedMs: 0 },
    );

    let res = session.update(0.5, idleInput, idleTelemetry, DEFAULT_RALLY_STATS);
    expect(res.snapshot.status).toBe('ready');
    expect(res.snapshot.elapsedMs).toBe(0);

    res = session.update(0.5, gasInput, idleTelemetry, DEFAULT_RALLY_STATS);
    expect(res.snapshot.status).toBe('running');
    expect(res.snapshot.elapsedMs).toBeCloseTo(500, 1);
  });

  it('rejects out-of-order checkpoints and accepts sequential gates 1..8', () => {
    const session = new RallySessionController(course, 'time-attack');
    session.update(0.1, gasInput, makeTelemetry(0, 10, 0), DEFAULT_RALLY_STATS);

    // Drive through gate 2 (index 1) first -> should be ignored
    const gate2 = course.checkpoints[1];
    let res = session.update(
      0.1,
      gasInput,
      makeTelemetry(gate2.position.x, gate2.position.y, gate2.position.z),
      DEFAULT_RALLY_STATS,
    );
    expect(res.snapshot.clearedGates).toBe(0);
    expect(res.gateClearedEvent).toBeNull();

    // Now drive through all gates sequentially
    let stats = { ...DEFAULT_RALLY_STATS };
    for (let i = 0; i < course.checkpoints.length; i++) {
      const gate = course.checkpoints[i];
      res = session.update(
        2.5,
        gasInput,
        makeTelemetry(gate.position.x, gate.position.y, gate.position.z),
        stats,
      );
      stats = res.nextStats;
      expect(res.gateClearedEvent).toBe(i);
      expect(res.snapshot.clearedGates).toBe(i + 1);
    }

    expect(res.runFinishedEvent).toBe(true);
    expect(res.snapshot.status).toBe('finished');
    expect(res.snapshot.medal).toBe('gold');
    expect(res.snapshot.isNewBestTime).toBe(true);
    expect(stats.completedRuns).toBe(1);
    expect(stats.bestTimeMs).not.toBeNull();
  });

  it('assigns silver and bronze medals accurately', () => {
    const silverSession = new RallySessionController(course, 'time-attack');
    let stats = { ...DEFAULT_RALLY_STATS };
    const stepSec = (course.goldTimeMs + 3000) / 1000 / course.checkpoints.length;

    let res = silverSession.update(0, gasInput, makeTelemetry(0, 10, 0), stats);
    for (const gate of course.checkpoints) {
      res = silverSession.update(
        stepSec,
        gasInput,
        makeTelemetry(gate.position.x, gate.position.y, gate.position.z),
        stats,
      );
      stats = res.nextStats;
    }
    expect(res.snapshot.medal).toBe('silver');

    const bronzeSession = new RallySessionController(course, 'time-attack');
    const bronzeStepSec = (course.silverTimeMs + 8000) / 1000 / course.checkpoints.length;
    for (const gate of course.checkpoints) {
      res = bronzeSession.update(
        bronzeStepSec,
        gasInput,
        makeTelemetry(gate.position.x, gate.position.y, gate.position.z),
        stats,
      );
      stats = res.nextStats;
    }
    expect(res.snapshot.medal).toBe('bronze');
  });
});
