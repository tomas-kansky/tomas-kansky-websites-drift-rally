import { describe, expect, it } from 'vitest';
import { CHECKPOINT_COUNT, createCourseData } from '../course';
import { getTrackProximity, sampleTerrainHeight } from '../terrain';

describe('course', () => {
  const course = createCourseData();

  it('creates 8 sequential checkpoints seated on terrain', () => {
    expect(course.checkpoints).toHaveLength(CHECKPOINT_COUNT);
    for (let i = 0; i < course.checkpoints.length; i++) {
      const gate = course.checkpoints[i];
      expect(gate.index).toBe(i);
      const expectedY = sampleTerrainHeight(gate.position.x, gate.position.z);
      expect(gate.position.y).toBeCloseTo(expectedY, 5);
      expect(Math.hypot(gate.forward.x, gate.forward.z)).toBeCloseTo(1, 5);
      if (i > 0) {
        expect(gate.t).toBeGreaterThan(course.checkpoints[i - 1].t);
      }
    }
  });

  it('aligns spawn forward direction toward the first checkpoint along track tangent', () => {
    const { spawn, checkpoints } = course;
    const terrainY = sampleTerrainHeight(spawn.position.x, spawn.position.z);
    expect(spawn.position.y).toBeGreaterThan(terrainY + 0.4);

    // Local +Z rotated by yaw -> (sin(yaw), 0, cos(yaw))
    const fwdX = Math.sin(spawn.yaw);
    const fwdZ = Math.cos(spawn.yaw);
    const dx = checkpoints[0].position.x - spawn.position.x;
    const dz = checkpoints[0].position.z - spawn.position.z;
    const dot = fwdX * dx + fwdZ * dz;
    expect(dot).toBeGreaterThan(0);
  });

  it('keeps all trees and rocks strictly clear of the track road, spawn, and gates', () => {
    const pines = course.scenery.filter((s) => s.kind === 'pine');
    const rocks = course.scenery.filter((s) => s.kind === 'rock');
    expect(pines.length).toBeGreaterThanOrEqual(80);
    expect(rocks.length).toBeGreaterThanOrEqual(15);

    for (const prop of course.scenery) {
      const prox = getTrackProximity(prop.x, prop.z);
      expect(prox.distance).toBeGreaterThan(11.5);
      expect(
        Math.hypot(prop.x - course.spawn.position.x, prop.z - course.spawn.position.z),
      ).toBeGreaterThan(13.0);
      for (const gate of course.checkpoints) {
        expect(
          Math.hypot(prop.x - gate.position.x, prop.z - gate.position.z),
        ).toBeGreaterThan(13.0);
      }
    }
  });

  it('calibrates gold faster than silver medal threshold', () => {
    expect(course.goldTimeMs).toBeGreaterThan(15000);
    expect(course.silverTimeMs).toBeGreaterThan(course.goldTimeMs);
  });
});
